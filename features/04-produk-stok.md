# Produk & Stok

Mengelola daftar barang, satuan, dan jumlah stok supaya catatan dagangan selalu akurat.

## Spesifikasi

### Tujuan
Memudahkan pemilik UMKM mengelola daftar barang dagangan beserta satuan, stok, dan pemasoknya supaya catatan dagangan selalu akurat tanpa buku tulis.

### Selesai bila
- Pemilik bisa menambah, mengubah, dan menghapus produk beserta foto dan harga jualnya, lalu melihat semuanya dalam satu daftar produk yang bisa dicari.
- Pemilik bisa menentukan satuan tiap produk (mis. pcs, kg, liter) sehingga jumlah dan harga jual terbaca sesuai cara dagang sehari-hari.
- Jumlah stok tiap produk tampil di daftar produk, berkurang otomatis setiap ada transaksi, dan diberi penanda jelas saat stok menipis atau habis.
- Pemilik bisa menyimpan data pemasok (nama, kontak, catatan) dan menautkannya ke produk agar tahu harus kulakan ke mana.
- Semua perubahan produk, satuan, stok, dan pemasok tetap bisa dilakukan saat offline dan tersimpan di perangkat.

## Sub-fitur: Daftar Produk

Tambah, ubah, dan hapus produk lengkap dengan foto dan harga jualnya.

### Tujuan
Memberi pemilik cara mudah mencatat barang dagangannya — lengkap dengan foto dan harga jual — supaya daftar produk selalu rapi dan siap dipakai di kasir.

### Selesai bila
- Pemilik bisa menambah produk baru dengan nama, foto, satuan, harga jual, dan stok awal, serta mengubah atau menghapus produk yang sudah ada.
- Daftar produk menampilkan foto, nama, harga jual (format Rupiah, mis. Rp1.000), dan sisa stok tiap barang, dengan kolom pencarian agar cepat ditemukan.
- Produk yang dihapus atau dinonaktifkan tidak lagi muncul sebagai pilihan di kasir, dan perubahan tersimpan meski perangkat sedang offline.

## Sub-fitur: Master Satuan

Atur satuan seperti pcs, kg, atau liter agar hitungan jual sesuai cara dagang sehari-hari.

### Tujuan
Menyediakan daftar satuan yang bisa dipakai berulang di banyak produk, agar hitungan jual sesuai kebiasaan dagang (pcs, kg, liter, dan sebagainya).

### Selesai bila
- Pemilik bisa menambah, mengubah, dan menghapus satuan dengan nama dan singkatannya (mis. "kilogram" / "kg"), dan satuan bawaan seperti pcs, kg, liter sudah tersedia.
- Saat menambah atau mengubah produk, pemilik bisa memilih satuan dari daftar yang ada, dan satuan yang dipakai tampil di daftar produk serta di struk.
- Satuan yang masih dipakai produk tidak bisa dihapus begitu saja — muncul pesan yang menjelaskan alasannya.

## Sub-fitur: Stok Otomatis

Stok berkurang sendiri setiap ada transaksi dan muncul peringatan saat barang hampir habis.

### Tujuan
Membuat jumlah stok menyesuaikan diri sendiri setiap ada penjualan, sekaligus memberi peringatan dini saat barang hampir habis supaya pemilik tidak kehabisan.

### Selesai bila
- Setiap transaksi yang selesai otomatis mengurangi stok produk yang terjual sesuai jumlahnya, tanpa pemilik perlu menghitung manual.
- Daftar produk menampilkan sisa stok tiap barang, dengan penanda warna/label jelas untuk status "stok menipis" dan "stok habis".
- Pemilik bisa menetapkan batas stok minimum per produk, dan ada ringkasan/tanda di tampilan yang menunjukkan barang mana saja yang perlu segera kulakan.
- Pemilik bisa mencatat penambahan stok (mis. barang datang dari supplier) sehingga sisa stok kembali bertambah dan tercatat.

## Sub-fitur: Data Supplier

Simpan kontak dan catatan pemasok supaya mudah tahu harus kulakan ke mana.

### Tujuan
Menyimpan data pemasok beserta kontaknya agar pemilik tahu harus kulakan ke mana dan mudah menghubunginya saat stok perlu ditambah.

### Selesai bila
- Pemilik bisa menambah, mengubah, dan menghapus data pemasok berisi nama, kontak (telepon/WA), dan catatan bebas.
- Daftar pemasok bisa dicari berdasarkan nama, dan tiap pemasok menampilkan kontak serta catatannya dengan rapi.
- Pemilik bisa menautkan satu produk ke pemasoknya, sehingga dari halaman produk terlihat harus kulakan ke siapa.

## Task

### 1. Bangun halaman daftar produk dengan data tiruan

### 2. Buat form tambah dan ubah produk

### 3. Buat halaman master satuan

### 4. Buat tampilan penanda stok menipis

### 5. Buat halaman data supplier

### 6. Tautkan produk ke pemasok di halaman produk

### 7. Poles UI pencarian dan status offline

### 8. Buat skema dan migrasi produk, satuan, supplier

### 9. Buat API CRUD produk dan unggah foto R2

### 10. Buat service stok otomatis dan riwayat stok

### 11. Buat API CRUD satuan dengan validasi pemakaian

### 12. Buat API CRUD supplier dan relasi produk

### 13. Buat endpoint sinkronisasi offline-first
