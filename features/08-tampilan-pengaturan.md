# Tampilan & Pengaturan

Aplikasi terasa nyaman di berbagai perangkat dengan identitas visual KasirFlow yang konsisten (biru #2563EB, putih, abu-abu netral), lengkap dengan panduan awal untuk pengguna baru.

## Spesifikasi

### Tujuan
Membuat aplikasi terasa nyaman dan konsisten dipakai di berbagai perangkat (ponsel & tablet), dengan identitas visual **KasirFlow** yang seragam di semua layar, serta panduan singkat bagi pengguna baru agar cepat paham cara memakai aplikasi.

### Identitas Visual (Brand KasirFlow)
- **Nama:** KasirFlow (tanpa slogan); logo mengikuti kit di `docs/brand/PANDUAN-LOGO.md` (horizontal, tumpuk, simbol; wordmark huruf kecil "kasirflow").
- **Warna utama:** biru `#2563EB` (mode gelap `#60A5FA`) — satu-satunya warna aksen brand. Dipakai untuk tombol aksi utama (Bayar, Simpan), ikon aktif, tautan, grafik utama, dan logo. Tidak dipakai sebagai latar area luas agar tampilan tetap clean.
- **Warna pendukung:** putih `#FFFFFF` (latar utama & kartu mode terang) dan abu-abu netral (latar sekunder, garis pemisah, teks sekunder, status non-aktif). Teks utama abu-gelap mendekati hitam.
- **Warna status** (hijau lunas/berhasil, merah gagal/stok habis, kuning peringatan) hanya untuk makna status, bukan hiasan, agar tidak bersaing dengan biru brand.
- **Kontras:** teks di atas biru `#2563EB` (mode terang) wajib putih (5,17:1); di mode gelap teks di atas `#60A5FA` wajib gelap `#0F172A` (7,02:1); hindari teks abu di atas biru.
- **Design token wajib:** semua warna, radius, spacing, dan tipografi dikunci sekali di satu sumber token (mis. CSS variable/tema), **bukan** ditulis ulang per komponen. Tona abu-abu spesifik dan varian biru mode gelap ditentukan di tahap token ini.
- **Mode gelap:** memakai varian biru lebih terang `#60A5FA`; biru `#2563EB` tidak dipakai untuk teks kecil di latar gelap.
- **Pemakaian nama & slogan konsisten** di layar sambutan, Setup Toko, header laporan, halaman katalog WA Order, dan struk.

### Selesai bila
- Semua warna, tipografi, dan jarak antar elemen bersumber dari satu set design token brand KasirFlow (biru `#2563EB`, putih, abu-abu netral), sehingga tidak ada komponen yang memakai warna biru/abu hardcoded berbeda.
- Tombol aksi utama, ikon aktif, tautan, dan grafik memakai biru `#2563EB`; latar area luas tetap putih/abu netral; warna status hanya muncul untuk makna status.
- Nama **KasirFlow** dan logo aplikasi tampil konsisten di layar sambutan, Setup Toko, header laporan, serta struk.
- Pengguna baru saat pertama membuka aplikasi otomatis melihat panduan singkat yang mengenalkan menu Kasir, Produk, dan Laporan, dan panduan ini bisa dibuka ulang dari Pengaturan.
- Tersedia pilihan tampilan gelap dengan varian biru yang lebih terang (kontras teks lolos aksesibilitas), bisa dinyalakan/dimatikan, dan pilihannya tetap tersimpan saat aplikasi dibuka lagi.
- Tampilan menyesuaikan otomatis saat dipakai di tablet atau posisi mendatar, tanpa elemen terpotong atau sulit ditekan.
- Tersedia tombol/cara memasang aplikasi ke layar utama perangkat, dengan petunjuk singkat yang jelas bagi pengguna awam.
- Semua pengaturan tampilan bisa diakses dari satu halaman Pengaturan yang mudah ditemukan.

## Sub-fitur: Panduan Awal

Tour interaktif singkat saat pertama membuka aplikasi yang mengenalkan menu Kasir, Produk, dan Laporan lewat tooltip bertahap, dan bisa dibuka ulang dari Pengaturan.

### Tujuan
Mengenalkan tiga menu utama (Kasir, Produk, Laporan) kepada pengguna baru lewat tur singkat berisi tooltip bertahap, agar pengguna langsung paham cara mulai memakai aplikasi.
### Selesai bila
- Saat pertama kali membuka aplikasi setelah Setup Toko, muncul tur singkat berupa tooltip bertahap yang menunjuk menu Kasir, Produk, dan Laporan secara berurutan.
- Setiap langkah tur punya tombol Lanjut dan Selesai, serta bisa dilewati kapan saja.
- Tur bisa dibuka ulang kapan pun dari Pengaturan → Panduan Awal.

## Sub-fitur: Mode Gelap

Tampilan gelap yang nyaman di mata saat berjualan di tempat minim cahaya.

### Tujuan
Menyediakan tampilan gelap yang nyaman di mata agar pengguna tetap nyaman berjualan di tempat minim cahaya.
### Selesai bila
- Ada pilihan Mode Gelap di Pengaturan yang bisa dinyalakan dan dimatikan dengan sekali sentuh.
- Saat mode gelap aktif, seluruh halaman (kasir, produk, laporan, pengaturan) ikut berubah menjadi gelap dengan teks tetap mudah dibaca.
- Pilihan mode gelap tersimpan otomatis dan tetap berlaku saat aplikasi dibuka kembali.

## Sub-fitur: Mode Tablet & Landscape

Tata letak menyesuaikan layar tablet dan posisi mendatar supaya lebih lega dipakai.

### Tujuan
Menyesuaikan tata letak aplikasi agar lebih lega dan nyaman dipakai di layar tablet maupun posisi mendatar.
### Selesai bila
- Saat dibuka di tablet atau posisi mendatar, tata letak menyesuaikan otomatis tanpa ada elemen yang terpotong atau bertumpuk.
- Di layar lebar, area kasir menampilkan produk dan keranjang secara berdampingan sehingga lebih mudah dipakai.
- Tombol dan teks tetap berukuran nyaman disentuh di layar tablet maupun ponsel.

## Sub-fitur: Pasang di Layar Utama

Aplikasi bisa dipasang seperti aplikasi biasa tanpa perlu unduh dari toko aplikasi.

### Tujuan
Memungkinkan pengguna memasang aplikasi ke layar utama perangkat seperti aplikasi biasa, tanpa perlu mengunduh dari toko aplikasi.
### Selesai bila
- Tersedia tombol atau ajakan "Pasang di Layar Utama" yang mudah ditemukan pengguna.
- Tersedia petunjuk singkat berbahasa awam tentang cara memasang, menyesuaikan dengan perangkat yang dipakai.
- Setelah dipasang, aplikasi muncul di layar utama dengan ikon dan nama toko/aplikasi, dan terbuka tanpa bilah alamat browser.

## Task

### 1. Bangun halaman Pengaturan dengan data tiruan

### 2. Terapkan tema gelap global di seluruh halaman

### 3. Tambahkan saklar Mode Gelap di Pengaturan

### 4. Buat komponen tur panduan awal dengan tooltip bertahap

### 5. Luncurkan tur otomatis & tombol buka ulang dari Pengaturan

### 6. Sesuaikan tata letak kasir untuk tablet & landscape

### 7. Buat ajakan Pasang di Layar Utama dengan petunjuk perangkat

### 8. Daftarkan service worker & manifest PWA

### 9. Sesuaikan ukuran tombol & tipografi agar nyaman disentuh

### 10. Buat tabel & migrasi preferensi pengguna

### 11. Buat endpoint API simpan & ambil preferensi tampilan

### 12. Kunci design token brand KasirFlow (biru #2563EB, putih, abu netral, varian dark mode)

Definisikan satu sumber token warna/tipografi/spacing: primary #2563EB, putih #FFFFFF, skala abu netral, warna status (hijau/merah/kuning), serta varian biru lebih terang untuk mode gelap. Ganti semua warna hardcoded di komponen dengan token ini.

**Prompt:**

```
Buat file design token (mis. src/styles/tokens.css + konfigurasi tema) berisi: primary-500 #2563EB, skala netral (50–900), warna status success/danger/warning, radius, spacing, dan tipografi. Sertakan blok tema gelap dengan varian biru lebih terang yang lolos kontras teks. Refactor komponen agar memakai token (tidak ada hex hardcoded untuk brand). Pastikan teks di atas primary selalu putih.
```
