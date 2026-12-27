# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

Pengguna primer (dikonfirmasi lewat wawancara):
- **Pemilik & kasir UMKM Indonesia** — pemilik tetap (mengelola toko, produk, laporan, hak akses) dan kasir harian (memproses transaksi di meja kasir). Bukan dikunci ke satu sektor: campuran UMKM umum (warung kelontong/ritel kecil, kafe/F&B, dan toko serupa yang melayani pembeli datang langsung).
- Pengguna non-teknis: pemilik yang kini mencatat penjualan di buku tulis; aplikasi harus "langsung bisa" tanpa pelatihan.

Peran dalam aplikasi (dikonfirmasi di `src/data/users.ts` & `src/lib/role-access.ts`):
- **Pemilik (owner)** — akses penuh, semua fitur & pengaturan toko.
- **Admin** — kelola produk, transaksi, laporan, pesanan.
- **Kasir (cashier)** — proses transaksi, open bill, dan pesanan masuk.
- **Gudang (warehouse)** — kelola stok, produk, satuan, supplier.

## Product Purpose

KasirFlow adalah aplikasi kasir & POS *offline-first* untuk UMKM Indonesia: mencatat satu penjualan dalam hitungan detik (target < 5 detik dari pilih produk sampai bayar selesai), mengelola produk/stok/laporan secara otomatis, dan menjaga data tetap aman lewat cadangan cloud tanpa langganan. Tujuan utamanya menggantikan pencatatan manual di buku tulis.

Sukses = pemilik langsung memahami kondisi bisnis ("laporan hari ini" hanya dengan sekali buka) dan kasir bisa menuntaskan transaksi cepat, bahkan tanpa sinyal. Kemenangan pertama pengguna: setelah buka aplikasi, pemilik langsung melihat ringkasan penjualan hari ini (jumlah transaksi, omzet, uang masuk).

## Positioning

Gratis-selamanya untuk pemakaian dasar di satu perangkat, tetap berfungsi penuh saat offline, dan data otomatis tersalin ke cloud tanpa perlu langganan/cadangan manual — mekanisme yang membedakan KasirFlow dari aplikasi kasir berlangganan lain.

## Operating Context

Situasi & peralatan nyata di meja kasir (dikonfirmasi lewat wawancara + bukti kode):
- **Mode tablet (landscape)** — perangkat utama dipakai berdiri di meja kasir, bukan hanya ponsel.
- **Scanner barcode + keyboard kasir** — kasir bekerja cepat lewat quick-scan (input scanner manual dan/atau kamera perangkat, `src/components/pos/BarcodeScanner.tsx`) dan entri keyboard; tunai adalah metode bayar paling umum.
- **Struk thermal 58mm/80mm** — struk diracik untuk printer thermal; watermark KasirFlow di struk gratis, hilang di versi berbayar (`src/index.css` print, `ReceiptWatermark.tsx`).
- Metode bayar lain: QRIS, transfer bank, kartu/EDC — semua dari satu layar pembayaran.
- Transaksi berjalan **offline penuh**; sinkronisasi ke backend terjadi otomatis di latar belakang begitu koneksi tersedia (`src/lib/sync-queue.ts`).

Alur harian kasir (dari PRD): buka aplikasi (siap offline) → pilih/scan produk → atur jumlah & diskon → pilih metode bayar → selesaikan → kirim/cetak struk → (opsional) simpan Open Bill bila belum dibayar.

## Capabilities and Constraints

**Peta rute/layar saat ini** (`src/App.tsx`): Kasir di "/", produk (+satuan, supplier), riwayat (+detail, struk), open-bill, laporan, wa-order (+detail), katalog publik (katalog, keranjang, checkout), pengaturan/pengguna, pengaturan/perangkat. Kategori pengaturan lain (setup toko, mode gelap/tablet, panduan awal) kini berbentuk placeholder yang tercatat sebagai "upcoming".

**Fitur inti (dikonfirmasi di PRD & features/\*.md):**
- Kasir cepat: cari/scan produk, keranjang + total otomatis, diskon fleksibel (per barang/total; nominal/persen), bayar multi metode, Open Bill.
- Manajemen produk & stok: CRUD produk, master satuan (pcs/kg/liter), stok otomatis berkurang saat transaksi + peringatan menipis, supplier.
- Laporan & grafik: ringkasan hari ini, tren penjualan, produk terlaris, filter periode, ekspor.
- Riwayat: daftar, cari/filter, detail, struk digital (kirim/cetak ulang).
- WA Order: katalog online dari produk, pesan sendiri oleh pembeli, pesanan masuk kasir, kirim satu pesan rapi ke WhatsApp.
- Multi-user & hak akses: tambah pengguna, peran/izin, kelola perangkat kasir.
- Masuk & sinkron: login pertama (butuh internet sekali), mode tanpa sinyal, sinkron otomatis latar belakang, cadangan cloud.

**Kendala & fakta teknis (bukti repo):**
- Frontend **web (React 19 + Vite + Tailwind v4)** sebagai PWA-target — instalasi ke layar utama tanpa toko aplikasi adalah persyaratan PRD; manifest/service worker belum terpasang di repo (tidak ada `manifest.*`/PWA plugin).
- Backend **Laravel** (folder `backend/`) menyediakan API: pencarian produk, katalog publik + pesanan, produk/unit/supplier CRUD, checkout transaksi, daftar/detail/struk transaksi, open bills, sync push/pull, laporan + ekspor CSV.
- Penyimpanan lokal **IndexedDB/localStorage** untuk offline-first; antrian sinkronisasi menyimpan transaksi yang tertunda.
- Database cloud: Cloudflare D1; storage objek: Cloudflare R2 (foto produk, ekspor laporan). *(dari PRD — ini arahan arsitektur yang direncanakan)*.
- Bahasa UI & pesan: **Indonesia**; format angka/mata uang default Rupiah (`Rp1.000`, bukan `Rp 1.000`).
- Nama toko dibatasi ≤60 karakter pada setup.

**Fakta yang belum diputuskan (tidak ditemukan kuat di repo, perlu keputusan lanjut):**
- PWA (manifest + service worker) belum dipasang — status "bisa dipasang di layar utama" belum terealisasi di kode.
- Login/autentikasi nyata: `src/data/users.ts` bersifat mock; alur login pertama & peran terpasang belum sungguh terhubung ke backend auth.
- Setup Toko & data contoh: fitur tercantum di PRD (Fase 1) dan tersedia sebagai placeholder/upcoming — implementasinya belum ada di kode.
- Integrasi WhatsApp nyata masih berbentuk template teks `wa.me` (bukan API WhatsApp terdokumentasi).
- Ekspor laporan & unggah media: ada layanan backend (CSV exporter, ProductPhotoService), tetapi alur frontend penuh belum jelas.
- **Versi berbayar belum terdefinisi**: PRD menyebut fitur berbayar (dashboard web, katalog tanpa watermark, tambahan perangkat) tanpa spesifikasi pembelian/langganan; gratis-selamanya untuk pemakaian dasar di 1 perangkat adalah batas yang jelas.

## Brand Commitments

- Nama produk: **KasirFlow** (tanpa slogan), dipakai konsisten di layar sambutan, setup toko, header laporan, katalog WA Order, dan struk. Logo mengikuti kit KasirFlow (`docs/brand/PANDUAN-LOGO.md`); wordmark tetap huruf kecil "kasirflow".
- Warna utama biru **#2563EB** (mode gelap **#60A5FA**) sebagai satu-satunya aksen/brand; putih & abu netral sebagai latar; warna status (hijau/merah/kuning) hanya untuk makna status. Token warna ada di `src/index.css` dan `.impeccable/design.json`.
- Mode gelap memakai biru brand lebih terang `#60A5FA` dengan teks gelap `#0F172A` di atasnya agar kontras lolos AA.
- Watermark struk: gratis menampilkan **KasirFlow** (simbol + teks, monokrom, tanpa slogan); berbayar tampil tanpa watermark. Katalog/pesan WhatsApp memakai branding KasirFlow yang halus dan tidak boleh mengalahkan identitas toko.
- Bahasa Indonesia sebagai bahasa produk (teks UI, pesan, laporan, struk).
- *Tidak ada kewajiban brand eksternal lain yang ditemukan di repo.*

## Evidence on Hand

- `PRD.md` — kebutuhan fungsional, non-fungsional, user flow, arsitektur, skema database, tech stack (sumber fakta fungsional).
- `features/01…09-*.md` — spesifikasi per fitur ("Tujuan", "Selesai bila") untuk kasir, laporan, riwayat, produk-stok, wa-order, multi-user, sinkron cloud, tampilan, setup toko.
- `src/App.tsx` — peta rute nyata aplikasi; `src/data/users.ts`, `src/lib/role-access.ts` — peran & hak akses; `src/components/pos/BarcodeScanner.tsx`, `src/lib/sync-queue.ts`, `src/lib/storage.ts` — bukti offline/sync/scan/stok; `src/components/receipt/ReceiptWatermark.tsx` & `src/index.css` — bukti struk thermal 58/80mm.
- `backend/routes/api.php`, `backend/app/Models/`, `backend/app/Services/`, `backend/tests/Feature/` — API & logika backend (checkout, open bill, sync, laporan, katalog, struk).
- `index.html` — `lang="id"`, meta theme-color `#2563EB` (terang) / `#0b100d` (gelap), judul "KasirFlow".
- Absensi yang tidak boleh dibuat-buat: tidak ada testimoni, studi kasus pelanggan nyata, atau data pemakaian nyata di repo; data "Warung Sinar Jaya" adalah data tiruan (`mock`/sample), bukan pelanggan sungguhan. Belum ada analitik/laporan metrik pemakaian.

## Product Principles

1. **Kecepatan transaksi adalah janji inti** — satu transaksi harus tuntas dalam < 5 detik dari pilih produk sampai bayar; semua keputusan produk/kasir berangkat dari kecepatan arus kasir.
2. **Offline-first, bukan sekadar toleransi offline** — aplikasi adalah sumber utama pencatatan di perangkat; transaksi tidak boleh hilang dan mustahil dicekal saat sinyal mati.
3. **Gratis-selamanya untuk pemakaian dasar** — pintu masuk tanpa langganan; model berbayar tidak boleh mengurangi/merusak alur dasar kasir.
4. **Data aman tanpa beban pengguna** — cadangan cloud otomatis di latar belakang, tanpa tombol, tanpa langganan, sehingga kehilangan perangkat bukan kehilangan data.
5. **Kasir & pemilik butuh hal yang berbeda** — kasir butuh alat cepat & satu layar; pemilik butuh ringkasan bisnis sekali buka; kedua hasil harus kuat pada perangkat yang sama.

## Accessibility & Inclusion

- Bahasa produk Indonesia; istilah ramah pengguna non-teknis, bukan jargon.
- Mode gelap wajib mempertahankan kontras aksesibilitas (khususnya biru brand `#2563EB`/`#60A5FA` dan teks di atasnya).
- Bukti kode awal: label/role ARIA pada modal & tombol ikon (`aria-label`, `role="radiogroup"`, `aria-live` di komponen POS).
- *Standar aksesibilitas / WCAG yang disepakati tidak ditemukan di repo* — belum ditetapkan lapisan mana yang jadi target.
