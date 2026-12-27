# Setup Toko & Data Contoh

Menyiapkan identitas toko dan preferensi dasar sebelum transaksi pertama, sekaligus bisa memuat atau menghapus data contoh untuk mencoba aplikasi.

## Spesifikasi

### Tujuan
Memungkinkan pemilik baru menyiapkan identitas toko dan preferensi dasar sebelum transaksi pertama, sekaligus bisa memuat atau menghapus data contoh supaya aplikasi bisa langsung dicoba tanpa menyiapkan data sendiri.

### Selesai bila
- Setelah login pertama, pengguna diarahkan ke Setup Toko dan tidak bisa membuat transaksi sebelum setup identitas toko diselesaikan.
- Identitas toko (nama ≤60 karakter, alamat, logo, nomor telepon/WA) dan preferensi (Rupiah, zona waktu, lebar struk 58mm/80mm) tersimpan dan langsung terpakai di struk, katalog WA Order, serta laporan.
- Tombol "Muat Data Contoh" mengisi produk, satuan, supplier, kategori, dan transaksi contoh, lalu muncul banner "Mode Data Contoh" di header.
- Tombol "Hapus Data Contoh" membersihkan semua data contoh dalam satu aksi, banner hilang, dan laporan/omzet nyata tetap bersih (data contoh tidak pernah dihitung).
- Setup Toko bisa dibuka ulang kapan saja lewat Pengaturan → Setup Toko tanpa menghapus data produk atau transaksi yang sudah ada.

## Sub-fitur: Identitas Toko

Isi nama toko (maks 60 karakter), alamat, logo, dan nomor telepon/WA yang dipakai di struk, katalog, dan laporan.

### Tujuan
Mengisi identitas toko (nama, alamat, logo, nomor telepon/WA) agar struk, katalog WA Order, dan laporan menampilkan identitas yang benar.

### Selesai bila
- Kolom nama toko wajib diisi, maksimal 60 karakter, dan menampilkan pesan jelas bila kosong atau melebihi batas.
- Alamat, logo, dan nomor telepon/WA tersimpan dan langsung tampil di struk, halaman katalog WA Order, serta header laporan.
- Ada pratinjau struk/katalog yang memperlihatkan identitas toko sesuai isian terbaru.

### Aturan Logo Toko (Brand KasirFlow)
Identitas toko milik pengguna adalah elemen paling menonjol; brand KasirFlow tidak boleh menimpanya.

- **Rasio wajib 1:1 (persegi).** Saat unggah, gambar di-crop tengah ke persegi. Pratinjau crop ditampilkan sebelum disimpan, dan pengguna bisa menggeser area crop.
- **Ukuran minimal 200×200 px**, disarankan 512×512 px. Di bawah 200 px ditolak dengan pesan "Logo terlalu kecil, minimal 200×200 piksel."
- **Format:** PNG, JPG/JPEG, atau WEBP. **Maksimal 2 MB** sebelum kompresi; file lebih besar ditolak dengan pesan jelas.
- **Kompresi otomatis** di sisi klien ke maksimal 512×512 px (target < 150 KB) sebelum disimpan ke IndexedDB dan disinkronkan ke tabel `stores` di D1, agar hemat kuota offline dan cepat dimuat di katalog.
- **Latar transparan dipertahankan** untuk PNG/WEBP. Bila pengguna mengunggah logo berlatarbelakang putih, aplikasi boleh menawarkan opsi "jadikan transparan" sebagai saran, bukan paksaan.
- **Dilarang mendistorsi logo:** selalu skala proporsional (`object-fit: contain`), tidak pernah diregangkan.
- **Versi monokrom otomatis untuk struk thermal:** saat dicetak ke printer 58/80mm, logo dikonversi ke hitam-putih (grayscale/threshold) dan dibatasi tinggi maksimal 8mm agar tidak menghabiskan kertas.
- **Fallback wajib:** bila logo belum diunggah atau gagal dimuat, tampilkan blok inisial nama toko (maks 2 huruf) dengan latar biru `#2563EB` dan teks putih — layout struk/katalog tidak boleh berubah bentuk.
- **Aksesibilitas:** logo selalu punya `alt` berisi nama toko.
- **Posisi:** logo toko di header struk, header katalog, dan header laporan. Branding KasirFlow hanya muncul di footer (lihat spec Struk Digital & Katalog Online), tidak pernah di area logo toko.
- Batas ukuran file, rasio, dan pesan galat harus muncul di UI sebagai teks bantuan, bukan hanya saat error.

## Sub-fitur: Preferensi Dasar

Atur mata uang Rupiah, zona waktu mengikuti perangkat, dan lebar struk 58mm atau 80mm.

### Tujuan
Mengatur preferensi dasar supaya semua harga, waktu, dan tampilan struk konsisten sejak transaksi pertama.

### Selesai bila
- Semua harga di aplikasi tampil dalam format Rupiah tanpa desimal, contoh "Rp1.000".
- Zona waktu otomatis mengikuti perangkat, bisa diubah manual, dan jam pada transaksi serta laporan mengikuti pilihan tersebut.
- Pilihan lebar struk 58mm atau 80mm tersimpan, dan tata letak struk menyesuaikan pilihan itu.

## Sub-fitur: Muat Data Contoh

Isi otomatis contoh produk, supplier, kategori, dan transaksi supaya pemilik bisa langsung mencoba alur kasir sampai laporan.

### Tujuan
Mengisi aplikasi dengan data contoh sekali klik agar pemilik bisa langsung mencoba alur kasir sampai laporan tanpa menyiapkan data sendiri.

### Selesai bila
- Satu aksi "Muat Data Contoh" mengisi sekitar 8 produk dengan satuan, 1 supplier, beberapa kategori, dan sekitar 5 transaksi contoh.
- Setelah data contoh dimuat, pengguna bisa langsung membuka Kasir, memasukkan produk contoh ke keranjang, membayar, lalu melihat transaksi itu di Riwayat dan Laporan.
- Setiap data contoh diberi tanda sebagai data contoh sehingga mudah dibedakan dari data nyata.

## Sub-fitur: Hapus Data Contoh & Mode Data Contoh

Bersihkan semua data contoh dengan sekali aksi, lengkap dengan penanda 'Mode Data Contoh' di header dan jaminan data contoh tidak masuk laporan nyata.

### Tujuan
Membersihkan seluruh data contoh dengan sekali aksi dan menandai dengan jelas saat aplikasi masih dalam kondisi berisi data contoh.

### Selesai bila
- Banner "Mode Data Contoh" tampil di header selama data contoh masih ada di aplikasi.
- Aksi "Hapus Data Contoh" menghapus semua produk, supplier, kategori, dan transaksi contoh sekaligus, dengan konfirmasi sebelum menghapus, lalu banner hilang.
- Laporan dan omzet nyata tidak pernah menghitung data contoh; angka laporan kembali seperti sebelum data contoh dimuat.

## Sub-fitur: Buka Ulang Setup Toko

Masuk kembali ke pengaturan setup toko kapan saja lewat Pengaturan → Setup Toko.

### Tujuan
Memungkinkan pemilik membuka kembali pengaturan setup toko kapan saja untuk memperbarui identitas atau preferensi tanpa mengulang dari awal.

### Selesai bila
- Menu Pengaturan → Setup Toko membuka form setup yang sama seperti saat pertama kali, dengan isian sebelumnya sudah terisi.
- Perubahan yang disimpan langsung memperbarui tampilan identitas dan preferensi di struk, katalog, dan laporan.
- Membuka ulang Setup Toko tidak menghapus atau mengubah data produk, stok, maupun transaksi yang sudah ada.

## Task

### 1. Unggah, crop persegi & kompres logo toko

Implementasi input logo toko di form Identitas Toko.

Kebutuhan:
- Terima PNG/JPG/WEBP, tolak file > 2 MB dengan pesan jelas.
- Validasi dimensi minimal 200x200 px; tolak di bawah itu.
- UI crop tengah rasio 1:1 dengan pratinjau sebelum simpan; pengguna bisa menggeser area crop.
- Kompres di sisi klien ke maks 512x512 px (target < 150 KB), pertahankan transparansi PNG/WEBP.
- Simpan ke IndexedDB lalu sinkron ke kolom logo pada tabel `stores` di D1.
- Tampilkan teks bantuan (format, rasio 1:1, min 200x200, maks 2 MB) di UI, bukan hanya saat error.
- Field `alt` logo diisi nama toko.

Acceptance: logo persegi tersimpan, ukuran file turun setelah kompresi, pesan galat muncul untuk file terlalu besar/terlalu kecil.

### 2. Render logo toko di struk, katalog & fallback inisial

Tampilkan logo toko secara konsisten di tiga tempat: struk, katalog WA Order, header laporan.

Kebutuhan:
- Skala proporsional (`object-fit: contain`), tidak pernah diregangkan/distorsi.
- Untuk struk thermal 58mm/80mm: konversi logo ke monokrom (grayscale/threshold) dan batasi tinggi maks 8mm.
- Fallback bila logo kosong atau gagal dimuat: blok inisial nama toko (maks 2 huruf) latar biru #2563EB, teks putih, ukuran sama dengan area logo agar layout tidak bergeser.
- Logo toko menempati header; branding KasirFlow tidak boleh berada di area logo toko.
- Sertakan `alt` berisi nama toko.

Acceptance: uji dengan logo berwarna, logo transparan, logo kosong, dan URL logo gagal — layout struk/katalog tetap rapi di ketiga kondisi.

### 3. Bangun halaman wizard Setup Toko dengan data tiruan

### 4. Buat form Identitas Toko dengan validasi nama maks 60 karakter

### 5. Buat form Preferensi Dasar mata uang, zona waktu, dan lebar struk

### 6. Buat komponen pratinjau struk dan katalog WA Order dari identitas toko

### 7. Terapkan formatter Rupiah dan zona waktu mengikuti preferensi

### 8. Buat tata letak struk yang menyesuaikan lebar 58mm dan 80mm

### 9. Buat panel Muat Data Contoh beserta data tiruan produk dan transaksi

### 10. Tampilkan banner Mode Data Contoh di header aplikasi

### 11. Buat aksi Hapus Data Contoh dengan modal konfirmasi

### 12. Tambah menu Pengaturan menuju Setup Toko dengan isian tersimpan

### 13. Buat migrasi tabel pengaturan toko untuk identitas dan preferensi

### 14. Buat endpoint GET dan PUT setup toko dengan validasi nama maks 60 karakter

### 15. Tambah kolom penanda data contoh pada produk, kategori, supplier, dan transaksi

### 16. Buat service seeder Muat Data Contoh: produk, satuan, supplier, kategori, transaksi

### 17. Buat endpoint unggah logo toko ke penyimpanan R2

### 18. Buat endpoint POST untuk memuat data contoh

### 19. Buat endpoint DELETE dan GET status Mode Data Contoh

### 20. Kecualikan data contoh dari query laporan dan omzet

### 21. Buat guard yang memblokir transaksi sebelum setup toko selesai
