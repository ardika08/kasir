# Masuk & Sinkron Cloud

Sekali masuk, kasir langsung jalan tanpa sinyal, dan data diam-diam tersalin aman ke cloud.

## Spesifikasi

### Tujuan
Memastikan pemilik usaha bisa langsung memakai kasir tanpa hambatan sinyal, sementara datanya tetap tersalin aman ke cloud secara otomatis tanpa usaha tambahan.
### Selesai bila
- Pengguna hanya perlu masuk sekali di awal; setelah itu aplikasi bisa dibuka dan dipakai tanpa diminta login ulang.
- Kasir tetap bisa mencatat transaksi penuh saat perangkat sedang tanpa internet, tanpa pesan error yang mengganggu.
- Begitu internet tersedia, data penjualan tersalin ke cloud sendiri di latar belakang tanpa tombol yang harus ditekan.
- Ada indikator status sederhana (mis. "Tersinkron" / "Menunggu sinyal") agar pengguna tahu kondisi datanya.
- Data tetap tersimpan aman di cloud sehingga tidak hilang walau perangkat hilang atau rusak.

## Sub-fitur: Login Pertama

Cukup masuk sekali di awal, setelah itu aplikasi siap dipakai kapan saja.

### Tujuan
Membuat pengguna cukup masuk satu kali di awal agar aplikasi langsung siap dipakai kapan saja tanpa repot login berulang.
### Selesai bila
- Pengguna dapat masuk pertama kali dengan akunnya saat ada internet, lalu langsung diarahkan ke aplikasi.
- Setelah berhasil masuk, membuka aplikasi lagi tidak meminta login ulang dan langsung siap dipakai.
- Bila login gagal (mis. salah kata sandi atau tanpa sinyal), muncul pesan jelas berbahasa Indonesia yang memberi tahu penyebabnya.

## Sub-fitur: Mode Tanpa Sinyal

Transaksi tetap tercatat di perangkat walaupun internet sedang mati.

### Tujuan
Memastikan kasir tetap bisa mencatat penjualan penuh walaupun internet sedang mati, tanpa mengganggu jalannya transaksi.
### Selesai bila
- Saat tanpa sinyal, pengguna tetap bisa menyelesaikan transaksi dari pilih produk sampai bayar tanpa terhenti.
- Muncul tanda sederhana bahwa perangkat sedang offline dan transaksi tetap tersimpan.
- Transaksi yang dibuat saat offline tetap muncul di laporan hari ini di perangkat.

## Sub-fitur: Sinkron Otomatis

Begitu ada internet, data penjualan menyusul ke cloud sendiri di latar belakang.

### Tujuan
Membuat data penjualan otomatis menyusul ke cloud sendiri di latar belakang begitu internet tersedia, tanpa campur tangan pengguna.
### Selesai bila
- Begitu internet kembali, data transaksi yang tertunda terkirim ke cloud tanpa pengguna menekan tombol apa pun.
- Status sinkron berubah dari "Menunggu sinyal" menjadi "Tersinkron" setelah data berhasil terkirim.
- Bila pengiriman gagal, aplikasi mencoba lagi sendiri dan menampilkan status yang mudah dipahami.

## Sub-fitur: Data Aman di Cloud

Cadangan data tersimpan di cloud sehingga aman walau perangkat hilang atau rusak.

### Tujuan
Menjamin data usaha punya cadangan aman di cloud sehingga tetap bisa dipulihkan walau perangkat hilang atau rusak.
### Selesai bila
- Data penjualan, produk, dan stok yang sudah tersinkron tersimpan sebagai cadangan di cloud.
- Pengguna bisa melihat konfirmasi sederhana bahwa datanya sudah tercadang di cloud (mis. waktu terakhir tersalin).
- Saat masuk di perangkat baru, data usaha milik pengguna muncul kembali lengkap dari cloud.

## Task

### 1. Bangun halaman login pertama dengan data tiruan

### 2. Buat pesan error login berbahasa Indonesia

### 3. Tambahkan indikator mode offline di layout kasir

### 4. Tampilkan transaksi offline di laporan hari ini

### 5. Buat komponen indikator status sinkron cloud

### 6. Buat tampilan status gagal dan coba ulang sinkron

### 7. Bangun halaman konfirmasi cadangan data cloud

### 8. Buat tampilan pemulihan data di perangkat baru

### 9. Buat skema dan migrasi tabel auth serta sesi

### 10. Buat endpoint login dan penerbitan token

### 11. Buat mekanisme sesi persisten lewat refresh token

### 12. Buat skema dan migrasi tabel antrean sinkron

### 13. Buat endpoint unggah data transaksi ke cloud

### 14. Buat service sinkron otomatis dengan retry

### 15. Integrasi penyimpanan R2 untuk cadangan cloud

### 16. Buat endpoint pulihkan data untuk perangkat baru
