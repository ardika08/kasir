# Laporan & Grafik

Melihat kondisi penjualan hari ini dan perkembangannya supaya pemilik tahu usahanya sehat atau tidak.

## Spesifikasi

### Tujuan
Memberi pemilik usaha gambaran cepat dan jelas tentang kondisi penjualan — hari ini maupun perkembangannya — supaya ia tahu usahanya sehat atau tidak tanpa menghitung manual.

### Selesai bila
- Saat aplikasi dibuka, halaman Laporan langsung menampilkan ringkasan penjualan hari ini (jumlah transaksi, omzet, uang masuk) dalam format Rupiah, tanpa perlu memilih apa pun.
- Tersedia grafik tren penjualan harian dan bulanan, serta daftar produk terlaris, yang bisa dibaca dengan jelas di ponsel maupun tablet.
- Pengguna bisa memilih rentang tanggal tertentu, dan semua angka di halaman laporan ikut menyesuaikan pilihan periode tersebut.
- Laporan bisa diunduh sebagai berkas untuk diarsipkan atau dibagikan, dan berkas hasil unduhan berisi data yang sama dengan yang tampil di layar.
- Transaksi berstatus data contoh tidak ikut dihitung di laporan dan omzet nyata.
- Saat perangkat offline, laporan tetap tampil lengkap dari data di perangkat, dengan penanda status koneksi yang jelas.

## Sub-fitur: Ringkasan Hari Ini

Sekali buka langsung terlihat jumlah transaksi, omzet, dan uang masuk hari ini.

### Tujuan
Memberi pengalaman "aha" pertama: sekali buka, pemilik langsung tahu penjualan hari ini tanpa menghitung manual.

### Selesai bila
- Halaman Laporan menampilkan tiga angka utama hari ini: jumlah transaksi, omzet, dan uang masuk.
- Semua nominal tampil dalam format Rupiah (contoh: Rp1.250.000) dan angka nol ditampilkan wajar bila belum ada transaksi.
- Angka diperbarui otomatis setiap kali ada transaksi baru selesai, tanpa perlu memuat ulang halaman.
- Data contoh tidak ikut dihitung, dan bila mode data contoh aktif muncul penanda yang jelas.

## Sub-fitur: Grafik Tren Penjualan

Lihat naik-turun penjualan per hari dan per bulan dalam bentuk grafik yang mudah dibaca.

### Tujuan
Memperlihatkan naik-turun penjualan per hari dan per bulan dalam bentuk grafik yang mudah dibaca sekilas.

### Selesai bila
- Tersedia pilihan tampilan grafik harian dan bulanan.
- Grafik menampilkan nilai penjualan per titik waktu dengan label nominal Rupiah yang terbaca saat titik disentuh/diarahkan.
- Grafik menyesuaikan lebar layar dengan rapi di ponsel maupun tablet, termasuk mode gelap.
- Bila belum ada data pada periode tersebut, muncul pesan kosong yang jelas, bukan grafik kosong membingungkan.

## Sub-fitur: Produk Terlaris

Tahu barang mana yang paling laku dan mana yang perlu diistirahatkan.

### Tujuan
Menunjukkan barang mana yang paling laku dan mana yang perlu diistirahatkan supaya pemilik bisa mengambil keputusan stok dan penjualan.

### Selesai bila
- Menampilkan daftar produk terlaris untuk periode yang sedang dilihat, diurutkan dari yang paling laku.
- Tiap baris menampilkan nama produk dan jumlah terjual (serta omzet produk bila relevan).
- Daftar mengikuti pilihan periode dan hanya menghitung transaksi nyata (bukan data contoh).
- Bila belum ada penjualan, muncul pesan kosong yang jelas.

## Sub-fitur: Filter Periode

Pilih rentang tanggal tertentu untuk membandingkan penjualan antar periode.

### Tujuan
Memungkinkan pemilik memilih rentang tanggal tertentu untuk membandingkan penjualan antar periode.

### Selesai bila
- Tersedia pemilih rentang tanggal (tanggal mulai dan tanggal akhir) dengan pilihan cepat seperti hari ini, 7 hari terakhir, dan bulan ini.
- Semua bagian laporan — ringkasan, grafik, dan produk terlaris — ikut menyesuaikan periode terpilih.
- Periode yang sedang aktif selalu terlihat jelas di halaman laporan.
- Bila tanggal akhir lebih awal dari tanggal mulai, pengguna mendapat pesan yang mudah dipahami dan laporan tidak menampilkan angka menyesatkan.

## Sub-fitur: Ekspor Laporan

Unduh laporan untuk diarsipkan atau dibagikan ke mitra dan keluarga.

### Tujuan
Memungkinkan pemilik mengunduh laporan agar bisa diarsipkan atau dibagikan ke mitra dan keluarga.

### Selesai bila
- Tersedia tombol ekspor laporan yang menghasilkan berkas sesuai periode yang sedang dilihat.
- Berkas hasil ekspor berisi ringkasan, rincian tren, dan produk terlaris yang sama dengan tampilan di layar.
- Setelah diekspor, pengguna mendapat konfirmasi jelas (misalnya nama berkas dan lokasi unduhan).
- Bila ekspor gagal (misalnya tidak ada koneksi saat dibutuhkan), muncul pesan yang menjelaskan dan pengguna bisa mencoba lagi.

## Task

### 1. Buat halaman Laporan dengan layout utama & data tiruan

### 2. Buat kartu Ringkasan Hari Ini format Rupiah

### 3. Buat pemilih rentang tanggal dengan pilihan cepat

### 4. Buat grafik tren harian dan bulanan responsif

### 5. Buat daftar produk terlaris dengan urutan & empty state

### 6. Buat tombol ekspor dengan konfirmasi sukses & gagal

### 7. Sempurnakan mode gelap, responsif, penanda offline & data contoh

### 8. Buat skema & migrasi tabel agregasi laporan

### 9. Buat service kalkulasi ringkasan & agregasi periode

### 10. Buat endpoint API ringkasan dan tren penjualan

### 11. Buat endpoint API produk terlaris

### 12. Buat endpoint ekspor berkas laporan periode terpilih

### 13. Terapkan filter data contoh & validasi rentang tanggal di API
