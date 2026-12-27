// Membuat ikon PWA (PNG) dari public/favicon.svg (kit logo KasirFlow).
// Jalankan ulang setelah mengubah ikon:  node scripts/generate-pwa-icons.mjs
// Hasil PNG disimpan di public/ dan ikut di-commit, jadi build biasa tidak butuh sharp.
import { copyFile, readFile, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import sharp from "sharp";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const publicDir = join(root, "public");
const brandWebDir = join(root, "docs", "brand", "web");
const source = await readFile(join(publicDir, "favicon.svg"), "utf8");

// Ikon "any": sudut membulat seperti favicon (kotak biru rx=56, viewBox 256).
const rounded = source;

// Ikon opaque dari kit: maskable memakai zona aman lebih kecil, apple-touch
// penuh tanpa transparansi. Keduanya disalin langsung dari aset master kit.
const opaqueCopies = [
  {
    file: "maskable-icon-512x512.png",
    source: join(brandWebDir, "icon-maskable-512.png"),
  },
  {
    file: "apple-touch-icon-180x180.png",
    source: join(brandWebDir, "apple-touch-icon.png"),
  },
];

const targets = [
  { file: "pwa-64x64.png", svg: rounded, size: 64 },
  { file: "pwa-192x192.png", svg: rounded, size: 192 },
  { file: "pwa-512x512.png", svg: rounded, size: 512 },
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

for (const target of opaqueCopies) {
  await copyFile(target.source, join(publicDir, target.file));
  console.log(`public/${target.file} (salinan kit opaque)`);
}
