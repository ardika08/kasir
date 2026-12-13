# Multi-User & Hak Akses

Beberapa orang bisa memakai aplikasi dengan batasan wewenang yang jelas, misalnya kasir dan pemilik.

## Spesifikasi

### Tujuan
Agar beberapa orang (pemilik dan kasir) bisa memakai satu aplikasi kasir dengan batas wewenang yang jelas, sehingga pemilik tetap memegang kendali penuh atas laporan, produk, dan pengaturan.

### Selesai bila
- Pemilik bisa menambah, mengubah, dan menonaktifkan pengguna; setiap pengguna hanya melihat menu yang sesuai dengan perannya.
- Pengguna dengan peran kasir tidak bisa membuka laporan keuangan, mengubah produk/stok, atau mengatur pengguna dan perangkat.
- Setiap transaksi tercatat atas nama pengguna yang sedang memakai aplikasi dan nama itu terlihat di riwayat transaksi.
- Perubahan peran atau status pengguna langsung terasa saat pengguna berikutnya memakai aplikasi, tanpa menghilangkan data transaksi yang sudah ada.
- Saat hak akses tidak mencukupi, aplikasi menampilkan pesan jelas, misalnya “Hanya pemilik yang bisa membuka laporan ini”.

## Sub-fitur: Tambah Pengguna

Undang karyawan atau keluarga agar bisa ikut memakai aplikasi kasir.

### Tujuan
Memudahkan pemilik mengundang karyawan atau keluarga agar bisa ikut memakai aplikasi kasir dengan akun masing-masing.

### Selesai bila
- Pemilik dapat mengisi nama pengguna baru, kontak (email/WhatsApp), dan memilih peran kasir atau pemilik, lalu menyimpannya sampai pengguna muncul di daftar pengguna.
- Daftar pengguna menampilkan nama, peran, dan status aktif/nonaktif, dengan tombol untuk mengubah atau menonaktifkan pengguna.
- Setelah ditambahkan, aplikasi menampilkan petunjuk jelas tentang cara pengguna baru masuk, termasuk status “menunggu masuk pertama” bila belum pernah login.

## Sub-fitur: Peran & Izin

Tentukan siapa yang boleh bertransaksi saja dan siapa yang boleh melihat laporan serta mengubah produk.

### Tujuan
Menentukan dengan jelas siapa yang hanya boleh bertransaksi dan siapa yang boleh melihat laporan serta mengubah produk.

### Selesai bila
- Peran “Kasir” hanya bisa membuat transaksi, mengelola open bill miliknya, dan melihat daftar produk; menu laporan keuangan, pengaturan, serta ubah produk terkunci atau tidak tampil.
- Peran “Pemilik” bisa membuka semua menu, termasuk laporan, produk, stok, pengguna, dan perangkat.
- Perubahan peran atau izin tersimpan dan langsung berlaku saat pengguna berganti akun; percobaan membuka menu terlarang ditolak dengan pesan yang mudah dipahami.

## Sub-fitur: Kelola Perangkat Kasir

Atur perangkat mana saja yang dipakai berjualan dan siapa yang sedang memakainya.

### Tujuan
Mengatur perangkat mana saja yang dipakai berjualan dan siapa yang sedang memakainya, agar pemilik tahu dan bisa mengendalikan tiap perangkat kasir.

### Selesai bila
- Daftar perangkat menampilkan nama perangkat, pengguna yang sedang aktif, waktu terakhir aktif, dan status aktif/nonaktif.
- Pemilik bisa mengganti nama perangkat, menetapkan atau mengganti pengguna aktif, dan menonaktifkan perangkat yang tidak dipakai.
- Perangkat yang dinonaktifkan tidak bisa memproses transaksi baru dan menampilkan pesan “Perangkat dinonaktifkan, hubungi pemilik”; transaksi lama di perangkat itu tetap tersimpan.

## Task

### 1. Buat halaman kelola pengguna & daftar pengguna

### 2. Buat form tambah pengguna baru

### 3. Terapkan tampilan menu sesuai peran

### 4. Buat petunjuk cara pengguna baru masuk

### 5. Buat pesan akses tidak mencukupi

### 6. Buat halaman kelola perangkat kasir

### 7. Buat form ubah nama & penetapan pengguna perangkat

### 8. Buat skema tabel pengguna, peran & izin

### 9. Buat endpoint autentikasi & sesi login

### 10. Buat endpoint CRUD pengguna

### 11. Buat service penegakan izin per peran

### 12. Buat skema & endpoint kelola perangkat

### 13. Sambungkan transaksi dengan pengguna aktif

### 14. Sinkronkan perubahan peran & status ke perangkat
