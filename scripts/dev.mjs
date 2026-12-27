import { spawn, spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import http from "node:http";
import net from "node:net";
import path from "node:path";
import process from "node:process";
import { fileURLToPath } from "node:url";

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const backendDir = path.join(rootDir, "backend");
const apiPort = Number.parseInt(process.env.KASIRPRO_API_PORT ?? "8000", 10);

const children = new Set();
let shuttingDown = false;

function failWith(lines) {
  for (const line of lines) console.error(line);
  process.exit(1);
}

function canConnect(port) {
  return new Promise((resolve) => {
    const socket = net.connect({ host: "127.0.0.1", port });
    const done = (result) => {
      socket.destroy();
      resolve(result);
    };
    socket.setTimeout(1000, () => done(false));
    socket.once("connect", () => done(true));
    socket.once("error", () => done(false));
  });
}

function httpProbe(url, readBody = false) {
  return new Promise((resolve) => {
    let settled = false;
    const finish = (result) => {
      if (settled) return;
      settled = true;
      resolve(result);
    };

    const request = http.get(
      url,
      { agent: false, timeout: 2500, headers: { Connection: "close" } },
      (response) => {
        let body = "";
        if (readBody) {
          response.setEncoding("utf8");
          response.on("data", (chunk) => {
            body += chunk;
          });
        } else {
          response.resume();
        }
        response.on("end", () => {
          finish({
            ok: true,
            status: response.statusCode ?? 0,
            allow: response.headers.allow ?? "",
            body,
          });
        });
        response.on("error", () => {
          finish({ ok: false, status: 0, allow: "", body: "" });
        });
      },
    );

    request.on("timeout", () => {
      request.destroy();
      finish({ ok: false, status: 0, allow: "", body: "" });
    });
    request.on("error", () => {
      finish({ ok: false, status: 0, allow: "", body: "" });
    });
  });
}

async function probeApi(port) {
  const occupied = await canConnect(port);
  if (!occupied) return "free";

  const base = `http://127.0.0.1:${port}`;
  const [up, login] = await Promise.all([
    httpProbe(`${base}/up`, true),
    httpProbe(`${base}/api/auth/login`),
  ]);

  const kasirPro =
    up.status === 200 &&
    /Application up/i.test(up.body) &&
    login.status === 405 &&
    /\bPOST\b/i.test(login.allow);

  return kasirPro ? "kasirpro" : "other";
}

function validateBackend() {
  if (!existsSync(path.join(backendDir, "vendor"))) {
    failWith([
      "[dev] Folder backend/vendor belum ditemukan.",
      "Langkah perbaikan:",
      "  1. Buka terminal di folder backend.",
      "  2. Jalankan: composer install",
      "  3. Jalankan lagi dari folder proyek: npm run dev",
    ]);
  }

  if (!existsSync(path.join(backendDir, ".env"))) {
    failWith([
      "[dev] File backend/.env belum ditemukan.",
      "Langkah perbaikan:",
      "  1. Salin backend/.env.example menjadi backend/.env.",
      "  2. Sesuaikan pengaturan database di backend/.env.",
      "  3. Jalankan lagi dari folder proyek: npm run dev",
    ]);
  }

  const phpCheck = spawnSync("php", ["-v"], { stdio: "ignore", windowsHide: true });
  if (phpCheck.error || phpCheck.status !== 0) {
    failWith([
      "[dev] Perintah \"php\" tidak ditemukan atau tidak bisa dijalankan.",
      "Langkah perbaikan:",
      "  1. Pasang PHP 8.3 (mis. lewat installer resmi PHP atau winget).",
      "  2. Pastikan folder PHP ada di variabel PATH Windows.",
      "  3. Tutup dan buka ulang terminal, lalu cek dengan: php -v",
      "  4. Jalankan lagi dari folder proyek: npm run dev",
    ]);
  }
}

function pipeLabeled(stream, label, output) {
  let buffer = "";
  stream.setEncoding("utf8");
  stream.on("data", (chunk) => {
    buffer += chunk;
    const lines = buffer.split(/\r?\n/);
    buffer = lines.pop() ?? "";
    for (const line of lines) output.write(`${label} ${line}\n`);
  });
  stream.on("end", () => {
    if (buffer) output.write(`${label} ${buffer}\n`);
  });
}

function killTrees(pids) {
  const uniquePids = [...new Set(pids.filter((pid) => Number.isInteger(pid) && pid > 0))];
  if (uniquePids.length === 0) return;

  if (process.platform === "win32") {
    const psScript = [
      `$roots = @(${uniquePids.join(",")})`,
      "$all = Get-CimInstance Win32_Process | Select-Object ProcessId,ParentProcessId",
      "$set = New-Object 'System.Collections.Generic.HashSet[int]'",
      "$queue = New-Object 'System.Collections.Generic.Queue[int]'",
      "foreach ($r in $roots) { if ($set.Add([int]$r)) { $queue.Enqueue([int]$r) } }",
      "while ($queue.Count -gt 0) {",
      "  $p = $queue.Dequeue()",
      "  foreach ($c in $all) {",
      "    if ([int]$c.ParentProcessId -eq $p -and $set.Add([int]$c.ProcessId)) { $queue.Enqueue([int]$c.ProcessId) }",
      "  }",
      "}",
      "$set | ForEach-Object { $_ }",
    ].join("; ");

    const result = spawnSync(
      "powershell.exe",
      ["-NoProfile", "-NonInteractive", "-Command", psScript],
      { encoding: "utf8", windowsHide: true, timeout: 5000 },
    );

    const allPids = new Set(uniquePids);
    if (result.stdout) {
      for (const line of result.stdout.split(/\r?\n/)) {
        const value = Number(line.trim());
        if (Number.isInteger(value) && value > 0) allPids.add(value);
      }
    }

    for (const pid of allPids) {
      spawnSync("taskkill", ["/PID", String(pid), "/T", "/F"], {
        stdio: "ignore",
        windowsHide: true,
      });
    }
    return;
  }

  for (const pid of uniquePids) {
    try {
      process.kill(pid, "SIGTERM");
    } catch {
      // Proses sudah berhenti.
    }
  }
}

function shutdown(code = 0) {
  if (shuttingDown) return;
  shuttingDown = true;
  const pids = [...children].map((child) => child.pid).filter(Boolean);
  children.clear();
  killTrees(pids);
  process.exit(code);
}

function startChild(label, command, args, cwd) {
  const child = spawn(command, args, {
    cwd,
    env: process.env,
    stdio: ["ignore", "pipe", "pipe"],
    windowsHide: true,
  });

  children.add(child);
  pipeLabeled(child.stdout, `[${label}]`, process.stdout);
  pipeLabeled(child.stderr, `[${label}]`, process.stderr);

  let handled = false;
  const onStop = (exitCode, reason) => {
    if (handled) return;
    handled = true;
    children.delete(child);
    if (shuttingDown) {
      if (children.size === 0) shutdown();
      return;
    }
    console.error(`[dev] ${label} berhenti (${reason}). Menghentikan proses lain...`);
    shutdown(exitCode || 0);
  };

  child.on("error", (error) => {
    console.error(`[dev] Gagal menjalankan ${label}: ${error.message}`);
    onStop(1, error.message);
  });
  child.on("exit", (code, signal) => {
    onStop(code ?? 1, signal ? `sinyal ${signal}` : `kode ${code ?? 1}`);
  });

  return child;
}

async function main() {
  if (!Number.isInteger(apiPort) || apiPort < 1 || apiPort > 65535) {
    failWith([`[dev] Port backend tidak valid: ${process.env.KASIRPRO_API_PORT ?? ""}`]);
  }

  const state = await probeApi(apiPort);

  if (state === "other") {
    failWith([
      `[dev] Port ${apiPort} sudah dipakai program lain, bukan backend KasirFlow.`,
      "Backend tidak dipindah otomatis ke port lain karena proxy Vite tetap mengarah ke port tersebut.",
      "Langkah perbaikan:",
      `  1. Tutup program yang memakai port ${apiPort}.`,
      "  2. Jalankan lagi dari folder proyek: npm run dev",
    ]);
  }

  if (state === "kasirpro") {
    console.log(
      `[dev] Backend KasirFlow sudah berjalan di http://127.0.0.1:${apiPort}; memakai ulang backend yang ada.`,
    );
  } else {
    validateBackend();
    startChild(
      "api",
      "php",
      [
        "artisan",
        "serve",
        "--host=127.0.0.1",
        `--port=${apiPort}`,
        "--tries=0",
      ],
      backendDir,
    );
  }

  const viteBin = path.join(rootDir, "node_modules", "vite", "bin", "vite.js");
  startChild("web", process.execPath, [viteBin, ...process.argv.slice(2)], rootDir);
  console.log("[dev] Tekan Ctrl+C untuk menghentikan semua proses yang dijalankan skrip ini.");
}

for (const signal of ["SIGINT", "SIGTERM", "SIGHUP", "SIGBREAK"]) {
  try {
    process.on(signal, () => {
      if (!shuttingDown) process.stdout.write("\n[dev] Menghentikan server...\n");
      shutdown(0);
    });
  } catch {
    // Sinyal tidak didukung di platform ini.
  }
}

process.on("exit", () => {
  if (!shuttingDown) {
    shuttingDown = true;
    const pids = [...children].map((child) => child.pid).filter(Boolean);
    children.clear();
    killTrees(pids);
  }
});

main().catch((error) => {
  console.error(`[dev] Gagal memulai: ${error.message}`);
  shutdown(1);
});
