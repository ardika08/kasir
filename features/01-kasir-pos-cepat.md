# Kasir & POS Cepat

Layar utama untuk mencatat penjualan dalam hitungan detik, dari pilih barang sampai pembayaran selesai.

## Spesifikasi

### Tujuan
Layar kasir utama yang membuat pemilik UMKM bisa mencatat satu penjualan dalam hitungan detik, dari memilih barang sampai pembayaran selesai, bahkan tanpa sinyal.
### Selesai bila
- Kasir bisa membuka layar kasir, menambahkan barang, dan menyelesaikan satu transaksi dalam waktu kurang dari 5 detik sejak barang dipilih sampai pembayaran selesai.
- Keranjang menampilkan daftar barang, jumlah, harga satuan, dan total belanja yang terhitung otomatis tanpa perlu kalkulator.
- Tersedia diskon per barang maupun untuk total belanja, dalam bentuk nominal maupun persen, dan hasilnya langsung terlihat di total.
- Pembayaran bisa diselesaikan lewat tunai, QRIS, transfer, atau kartu dari satu layar yang sama.
- Tagihan yang belum dibayar bisa disimpan sebagai Open Bill lalu dilanjutkan kapan saja tanpa mengetik ulang.
- Seluruh alur di atas tetap berjalan penuh saat perangkat offline, dan transaksi langsung tercatat di perangkat.

## Sub-fitur: Pilih Produk & Scan

Cari produk lewat ketikan atau scan barcode supaya barang masuk keranjang lebih cepat.

### Tujuan
Mempercepat pemilihan barang dengan mencari produk lewat ketikan atau memindai barcode, supaya barang masuk keranjang tanpa mencari manual.
### Selesai bila
- Kasir bisa mengetik nama atau kode produk dan daftar hasil muncul langsung, lalu barang masuk keranjang dengan sekali pilih.
- Kasir bisa memindai barcode produk dan barang yang cocok langsung masuk keranjang.
- Bila produk tidak ditemukan, muncul pesan jelas bahwa produk tidak ada beserta saran untuk menambahkannya.
- Pencarian dan scan tetap berfungsi saat perangkat offline.

## Sub-fitur: Keranjang & Total

Atur jumlah barang dan lihat total belanja terhitung otomatis tanpa kalkulator.

### Tujuan
Memberi tempat mengatur jumlah barang dan melihat total belanja terhitung otomatis, agar kasir tidak perlu menghitung manual.
### Selesai bila
- Keranjang menampilkan setiap barang beserta jumlah, harga satuan, dan subtotalnya.
- Kasir bisa menambah, mengurangi, atau menghapus barang, dan total belanja langsung berubah otomatis.
- Total belanja ditampilkan dengan format Rupiah yang konsisten (contoh: Rp1.000) di bagian bawah keranjang.
- Bila keranjang kosong, muncul tampilan kosong yang menjelaskan cara menambah barang.

## Sub-fitur: Diskon Fleksibel

Beri potongan harga per barang atau sekaligus untuk total belanja, dalam nominal maupun persen.

### Tujuan
Memberi potongan harga secara fleksibel per barang atau untuk total belanja, dalam nominal maupun persen, agar harga akhir sesuai kesepakatan dengan pembeli.
### Selesai bila
- Kasir bisa memberi diskon pada satu barang tertentu dan/atau pada total belanja dalam transaksi yang sama.
- Setiap diskon bisa diisi dalam bentuk nominal (contoh: Rp5.000) atau persen (contoh: 10%), dan hasil potongannya langsung terlihat.
- Total belanja menampilkan nilai potongan dan harga akhir setelah diskon secara jelas.
- Diskon yang melebihi harga barang atau total belanja ditolak dengan pesan yang mudah dipahami.

## Sub-fitur: Bayar Multi Metode

Terima pembayaran tunai, QRIS, transfer, atau kartu dari satu layar yang sama.

### Tujuan
Menerima pembayaran tunai, QRIS, transfer, atau kartu dari satu layar yang sama, supaya kasir bisa melayani pembeli dengan berbagai cara bayar tanpa berpindah layar.
### Selesai bila
- Kasir bisa memilih salah satu metode bayar (tunai, QRIS, transfer, atau kartu) dalam satu layar pembayaran.
- Untuk tunai, kasir bisa memasukkan uang yang diterima dan aplikasi langsung menampilkan kembalian.
- Untuk QRIS, transfer, dan kartu, kasir bisa menandai pembayaran sudah diterima dan transaksi langsung selesai.
- Setelah pembayaran diselesaikan, transaksi tercatat dan keranjang kembali kosong, siap untuk transaksi berikutnya.
- Proses pembayaran tetap berjalan saat perangkat offline.

## Sub-fitur: Open Bill

Simpan tagihan yang belum dibayar dan lanjutkan kapan saja tanpa mengetik ulang.

### Tujuan
Menyimpan tagihan yang belum dibayar sebagai Open Bill dan bisa dilanjutkan kapan saja, supaya pesanan yang tertunda tidak perlu diketik ulang.
### Selesai bila
- Kasir bisa menyimpan keranjang yang belum dibayar sebagai Open Bill, lengkap dengan nama pelanggan bila diisi.
- Daftar Open Bill menampilkan tagihan tersimpan beserta nama pelanggan, jumlah barang, total, dan waktu disimpan.
- Kasir bisa membuka kembali Open Bill dan melanjutkannya sampai pembayaran selesai, tanpa mengetik ulang barang.
- Setelah Open Bill dibayar, tagihan hilang dari daftar dan tercatat sebagai transaksi selesai.
- Open Bill tetap tersimpan dan bisa dibuka kembali meski perangkat offline atau ditutup.

## Task

### 1. Bangun halaman utama kasir dengan layout POS dan data tiruan

### 2. Buat panel pencarian produk dan daftar hasil dengan mock lokal

### 3. Tambah mode pemindaian barcode dan pesan produk tidak ditemukan

### 4. Bangun komponen keranjang dengan kontrol jumlah, hapus, dan empty state

### 5. Tampilkan total belanja format Rupiah otomatis di bawah keranjang

### 6. Simpan state keranjang dan open bill ke penyimpanan lokal perangkat

### 7. Buat modal diskon per barang nominal/persen dengan validasi batas harga

### 8. Buat input diskon total belanja dan ringkasan nilai potongan serta harga akhir

### 9. Buat layar pilih metode pembayaran tunai, QRIS, transfer, dan kartu

### 10. Buat input uang tunai diterima dengan kembalian otomatis

### 11. Buat konfirmasi bayar non-tunai dan reset keranjang setelah selesai

### 12. Buat aksi simpan Open Bill beserta input nama pelanggan

### 13. Bangun halaman daftar Open Bill dengan nama, jumlah barang, total, dan waktu

### 14. Wire buka kembali Open Bill ke keranjang dan tandai selesai saat dibayar

### 15. Tampilkan indikator status offline dan antrean sinkronisasi

### 16. Buat skema dan migrasi tabel produk untuk katalog pencarian offline

### 17. Buat skema dan migrasi tabel transaksi beserta item transaksi

### 18. Buat skema dan migrasi tabel open bill beserta item open bill

### 19. Buat skema dan migrasi tabel pembayaran multi metode

### 20. Buat service kalkulasi total, diskon per item, dan validasi batas diskon

### 21. Buat endpoint pencarian produk berdasarkan nama dan barcode

### 22. Buat endpoint checkout yang menyimpan transaksi dan itemnya

### 23. Buat endpoint simpan, daftar, ambil, dan selesaikan open bill

### 24. Buat endpoint sinkronisasi push dan pull data offline ke cloud
