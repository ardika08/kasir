# Riwayat Transaksi

Semua penjualan tersimpan rapi dan bisa dicari lagi kapan pun dibutuhkan.

## Spesifikasi

### Tujuan
Menyediakan tempat penyimpanan rapi untuk semua penjualan yang pernah terjadi, sehingga pemilik dan kasir bisa menelusuri kembali transaksi lama kapan pun dibutuhkan.
### Selesai bila
- Pemilik bisa membuka satu halaman daftar berisi seluruh transaksi yang pernah tercatat, termasuk transaksi yang dibuat saat perangkat sedang offline.
- Setiap transaksi bisa dicari dengan cepat lewat tanggal, nomor transaksi, atau nama pembeli, dan hasilnya bisa dipersempit dengan filter periode.
- Dari daftar, satu transaksi bisa dibuka untuk melihat rincian barang yang dibeli beserta total pembayarannya.
- Struk bisa dikirim atau dicetak ulang dalam bentuk digital dari transaksi mana pun, tanpa watermark.
- Transaksi contoh (mode data contoh) tidak tercampur dengan transaksi sungguhan di daftar maupun laporan.

## Sub-fitur: Daftar Transaksi

Melihat semua transaksi yang pernah terjadi dalam satu daftar yang mudah ditelusuri.

### Tujuan
Menampilkan semua transaksi yang pernah terjadi dalam satu daftar yang mudah dibaca dan ditelusuri.
### Selesai bila
- Halaman daftar menampilkan transaksi terbaru di paling atas, tiap baris memuat nomor transaksi, tanggal & jam, nama pembeli (bila ada), dan total dalam format Rupiah (mis. Rp1.000).
- Daftar bisa digulir terus sampai transaksi paling lama, dan tetap menampilkan transaksi yang dibuat saat perangkat offline.
- Bila belum ada transaksi, tampil pesan kosong yang menjelaskan bahwa transaksi akan muncul di sini setelah penjualan pertama.

## Sub-fitur: Cari & Filter

Temukan transaksi tertentu lewat tanggal, nomor transaksi, atau nama pembeli.

### Tujuan
Memudahkan pengguna menemukan satu transaksi tertentu tanpa harus menggulir seluruh daftar.
### Selesai bila
- Tersedia kolom pencarian yang menemukan transaksi lewat nomor transaksi atau nama pembeli, dan hasilnya muncul saat pengguna mengetik.
- Tersedia filter periode (mis. hari ini, 7 hari terakhir, bulan ini, atau rentang tanggal pilihan pengguna) serta tombol untuk mengosongkan filter kembali ke semua transaksi.
- Bila tidak ada hasil yang cocok, muncul pesan jelas beserta saran mengubah kata kunci atau periode.

## Sub-fitur: Detail Transaksi

Buka satu transaksi untuk melihat barang apa saja yang dibeli dan berapa dibayar.

### Tujuan
Memperlihatkan isi lengkap satu transaksi agar pengguna tahu barang apa saja yang dibeli dan berapa yang dibayar.
### Selesai bila
- Halaman detail menampilkan daftar barang yang dibeli beserta jumlah, harga satuan, diskon per barang (bila ada), dan subtotalnya.
- Ringkasan pembayaran ditampilkan jelas: subtotal, diskon total, total akhir, metode bayar, nominal dibayar, dan kembalian bila ada — semuanya dalam format Rupiah.
- Detail juga menampilkan nomor transaksi, tanggal & jam, nama kasir yang memproses, dan nama pembeli bila dicatat; tersedia tombol kembali ke daftar.

## Sub-fitur: Struk Digital

Kirim atau cetak ulang struk digital tanpa kertas, memakai identitas toko terbaru dan branding KasirPro (watermark nama + slogan hanya di versi gratis).

### Tujuan
Memungkinkan pengguna mengirim atau mencetak ulang bukti pembayaran digital dari transaksi lama tanpa kertas, dengan identitas toko sebagai fokus utama dan branding **KasirPro** yang mengikuti paket langganan.

### Aturan Branding Struk
- **Versi gratis:** struk menampilkan watermark **KasirPro** + slogan "Lebih dari Sekadar Kasir." di bagian bawah struk, ukuran kecil dan tidak menutupi isi transaksi.
- **Versi berbayar:** struk tampil **tanpa watermark** (sesuai model bisnis di PRD).
- Watermark hanya berupa teks/logo monokrom — saat dicetak ke printer thermal 58mm/80mm tetap terbaca (tidak mengandalkan warna biru `#1F41BB`).
- Pada tampilan struk digital di layar/aplikasi pesan, aksen biru `#1F41BB` boleh dipakai untuk tombol aksi, bukan untuk mewarnai teks isi struk.
- Nama toko (identitas toko) tetap elemen paling menonjol; branding KasirPro bersifat sekunder.

### Selesai bila
- Dari detail transaksi, pengguna bisa membuka tampilan struk digital yang memuat identitas toko (nama, alamat, telepon), daftar barang, total, metode bayar, dan tanggal transaksi.
- Tersedia aksi untuk membagikan struk (mis. sebagai teks/gambar ke aplikasi pesan) dan mencetak ulang, dengan struk yang sama persis seperti saat transaksi pertama.
- Struk versi gratis menampilkan watermark KasirPro + slogan di bagian bawah; setelah pengguna berlangganan, struk yang sama tampil tanpa watermark.
- Watermark tetap terbaca pada cetakan thermal 58mm maupun 80mm dan tidak menutupi baris total maupun identitas toko.
- Bila nama atau alamat toko diubah, struk yang dicetak ulang memakai data toko terbaru, dan pengguna mendapat konfirmasi setelah struk berhasil dibagikan atau dicetak.

## Task

### 1. Bangun halaman daftar transaksi dengan mock

### 2. Tambah pencarian dan filter periode daftar

### 3. Buat halaman detail transaksi dengan mock

### 4. Buat tampilan struk digital dan aksi bagikan

### 5. Buat skema tabel transaksi dan item transaksi

### 6. Buat endpoint daftar transaksi berpaginasi

### 7. Buat endpoint pencarian dan filter periode transaksi

### 8. Pisahkan transaksi contoh dari transaksi sungguhan

### 9. Buat endpoint detail transaksi lengkap

### 10. Buat service struk digital dengan data toko terbaru

### 11. Terapkan watermark KasirPro + slogan di struk versi gratis

Tambahkan footer watermark "KasirPro — Lebih dari Sekadar Kasir." pada struk versi gratis, monokrom agar terbaca di printer thermal 58mm/80mm, dan hilangkan saat pengguna berlangganan. Nama toko tetap elemen paling menonjol.

**Prompt:**

```
Tambahkan komponen footer struk yang menampilkan nama KasirPro + slogan "Lebih dari Sekadar Kasir." bila paket pengguna adalah gratis (cek flag langganan store). Watermark berupa teks/logo monokrom, ukuran kecil, di bawah total, tidak menutupi isi. Saat flag berbayar aktif, footer tidak dirender. Uji pada lebar 58mm dan 80mm serta pada struk digital di layar.
```
