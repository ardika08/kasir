// Membuat ikon PWA (PNG) dari public/favicon.svg.
// Jalankan ulang setelah mengubah ikon:  node scripts/generate-pwa-icons.mjs
// Hasil PNG disimpan di public/ dan ikut di-commit, jadi build biasa tidak butuh sharp.
import { readFile, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import sharp from "sharp";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const publicDir = join(root, "public");
const source = await readFile(join(publicDir, "favicon.svg"), "utf8");

// Ikon "any": sudut membulat seperti favicon.
const rounded = source;
// Ikon penuh tanpa sudut (maskable & apple-touch): OS yang memotong bentuknya.
// Tanda struk sudah berada di dalam zona aman maskable (lingkaran 80%).
const square = source.replace('rx="96" ', "");

const targets = [
  { file: "pwa-64x64.png", svg: rounded, size: 64 },
  { file: "pwa-192x192.png", svg: rounded, size: 192 },
  { file: "pwa-512x512.png", svg: rounded, size: 512 },
  { file: "maskable-icon-512x512.png", svg: square, size: 512 },
  { file: "apple-touch-icon-180x180.png", svg: square, size: 180 },
  { file: "favicon-32x32.png", svg: rounded, size: 32 },
];

for (const target of targets) {
  const png = await sharp(Buffer.from(target.svg), { density: 384 })
    .resize(target.size, target.size)
    .png({ compressionLevel: 9 })
    .toBuffer();
  await writeFile(join(publicDir, target.file), png);
  console.log(`public/${target.file} (${target.size}px, ${png.length} B)`);
}
