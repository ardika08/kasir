---
version: 1
slug: "src-pages-kasirpage-tsx"
primary_target: "src/pages/KasirPage.tsx"
related_targets: ["src/components/pos","src/components/layout"]
---

# Surface brief — Halaman Kasir (`/`)

- **Mode:** Operate. Kasir UMKM (warung, kafe, toko kecil) menuntaskan satu penjualan < 5 detik. Semua perangkat, HP diutamakan; tablet landscape & PC + scanner/keyboard harus lancar.
- **Scope:** rombak `KasirPage`, `components/pos/*`, shell (`Sidebar`, `TopBar`, `TopBarStore`, `MobileNav`, `AppShell`) dan token global di `index.css`. Pertahankan semua rute, data, logika harden (Urungkan, open bill, stok, diskon dua arah, focus trap).
- **Selesaikan:** F1, F2 (layout tablet/HP), F3, F4–F7 (bayar tunai langsung, Enter, kembalian besar, cetak/kirim struk), F8 (istilah), F15 (target 44px), kontras F30–F33/F47 + mode gelap, plus P2 murah di file yang disentuh.
- **Keputusan terkunci:** struk lewat `window.print` + CSS 58/80mm dan Kirim WA (`wa.me`); sidebar & shell ikut dunia Buku kas; font di-bundle (offline).
- **Anti-goal:** ramai/warna-warni, tombol kecil, angka sulit dibaca dari jauh, kesan dashboard kantor, kertas bergaris sebagai kostum tabel.
- **Istilah:** "Pesanan" (keranjang), "Open Bill" (fitur tagihan tersimpan), "Bayar", "Kembalian", "Uang pas".

## Direction contract

- **THESIS:** Kasir adalah buku kas yang hidup: setiap penjualan ditulis sebagai baris bertinta biru dan ditutup dengan garis dua. Menolak default kategori: kartu produk berfoto rounded-2xl berbayang dengan satu aksen biru di atas abu-abu.
- **OWN-WORLD:** Latar putih kehijauan buku folio (`#F3F6F1`), garis rambut hijau buku kas (`#C5D9C9`) sebagai satu-satunya pembatas, tinta hitam `#15191F` untuk teks, tinta biru `#1F41BB` untuk harga, pilihan aktif, dan Bayar; hijau/kuning/merah status hanya untuk makna dengan versi teks gelap. Huruf Atkinson Hyperlegible Next dengan angka tabular; sudut kecil (6px), tanpa bayangan dekoratif, tanpa kotak ikon ber-tint.
- **STORY:** Kasir melihat daftar produk bergaris, mengetuk/scan, melihat baris pesanan bertambah di kanan (desktop/tablet) atau di bar bawah (HP), menekan Bayar, langsung di langkah tunai, Uang pas atau ketik lalu Enter, membaca kembalian besar, mencetak/kirim struk, Enter untuk transaksi berikutnya.
- **FIRST VIEWPORT:** HP 390px: top bar toko + status sync; bilah cari 48px dengan tombol Scan di dalamnya; tab kategori bergaris bawah; grid sel produk bergaris rambut (nama, kode, harga biru); bar bawah tetap di atas navigasi: "N barang · Rp total" dan tombol Bayar selebar setengah layar, 56px. Tablet/desktop ≥1024px: dua kolom, panel Pesanan selalu terlihat di kanan dengan total 40px bergaris dua dan Bayar selebar panel 56px.
- **FORM:** Buku kas (assigned direction, posisi 6 dari daftar grounded), seed:330cfa13624f86da. Signature move: "garis dua" — total pesanan dan kembalian ditutup garis ganda seperti penutup kolom buku kas; saat transaksi lunas garis dua digambar sekali.
- **FINISH:** "unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance"

## Open decisions
- Navigasi HP tetap 6 item untuk sekarang (WA Order butuh pintu masuk); evaluasi di critique berikutnya.
