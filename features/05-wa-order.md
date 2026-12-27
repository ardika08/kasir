# WA Order

Produk yang sudah ada di aplikasi otomatis jadi katalog online yang bisa dipesan pembeli lewat WhatsApp.

## Spesifikasi

### Tujuan
Mengubah produk yang sudah tercatat di aplikasi menjadi katalog online yang bisa dibagikan ke pembeli, supaya pesanan masuk sendiri tanpa pemilik harus mencatat manual dari chat.

### Selesai bila
- Pemilik bisa membuka satu halaman katalog berisi produk yang dijual dan membagikan tautannya ke pembeli lewat WhatsApp atau media lain.
- Pembeli bisa memilih barang dan jumlah lalu mengirim pesanannya tanpa perlu bertanya satu per satu ke pemilik.
- Pesanan yang dikirim pembeli langsung terlihat di aplikasi kasir sebagai pesanan baru yang siap diproses.
- Pesanan juga bisa diterima pemilik sebagai satu pesan WhatsApp yang rapi dan mudah dibaca.
- Pemilik bisa menyalakan atau mematikan katalog kapan saja, dan saat dimatikan tautan katalog tidak lagi menampilkan produk.

## Sub-fitur: Katalog Online

Daftar produk berubah jadi halaman katalog rapi yang bisa dibagikan ke pembeli, dengan identitas toko sebagai fokus dan branding KasirFlow yang halus.

### Tujuan
Menyulap daftar produk yang sudah ada di aplikasi menjadi halaman katalog online yang rapi, sehingga pembeli bisa melihat barang dan harga tanpa perlu aplikasi.

### Aturan Branding Katalog
- **Identitas toko adalah fokus utama:** nama toko, logo, dan alamat tampil di header katalog.
- **Branding KasirFlow bersifat sekunder:** cukup satu baris footer halus "Dibuat dengan KasirFlow" (tanpa slogan), tidak boleh mengalahkan identitas toko.
- Tombol aksi di katalog (mis. "Pesan via WhatsApp") memakai biru `#2563EB` dengan teks putih; latar halaman tetap putih/abu-abu netral agar clean.
- Warna status (mis. "Stok habis") memakai warna status, bukan biru brand.

### Selesai bila
- Halaman katalog menampilkan produk yang dijual lengkap dengan nama, foto (bila ada), satuan, dan harga dalam format Rupiah sesuai preferensi toko.
- Header katalog menampilkan identitas toko (nama, logo, alamat) sebagai elemen paling menonjol, dan footer memuat satu baris "Dibuat dengan KasirFlow".
- Tampilan katalog rapi dan nyaman dibuka di ponsel; tombol aksi utama memakai biru `#2563EB` dengan teks putih, latar tetap putih/abu netral.
- Pemilik bisa menyalin dan membagikan tautan katalog dengan satu tombol.
- Produk yang disembunyikan atau stoknya habis tidak ikut tampil sebagai barang yang bisa dipesan.

## Sub-fitur: Pesan Sendiri

Pembeli memilih barang dan jumlahnya sendiri tanpa perlu bertanya satu per satu.

### Tujuan
Memberi pembeli kebebasan memilih barang dan jumlah sendiri di katalog, sehingga pesanan yang masuk sudah jelas dan tidak perlu ditanyakan ulang.

### Selesai bila
- Pembeli bisa menambahkan barang ke daftar pesanan dan mengatur jumlahnya naik atau turun.
- Total harga pesanan dihitung otomatis dan terlihat jelas sebelum pembeli mengirim.
- Pembeli mengisi nama dan nomor WhatsApp sebelum mengirim, dan pesanan tidak bisa terkirim bila data itu kosong.
- Pembeli mendapat konfirmasi bahwa pesanannya sudah terkirim.

## Sub-fitur: Pesanan Masuk Kasir

Pesanan dari katalog langsung muncul di aplikasi kasir, siap diproses.

### Tujuan
Membuat pesanan dari katalog langsung muncul di aplikasi kasir sebagai daftar pesanan baru, supaya kasir bisa memprosesnya tanpa menyalin ulang dari chat.

### Selesai bila
- Ada daftar pesanan masuk di aplikasi kasir yang menampilkan nama pembeli, waktu pesanan, daftar barang, dan totalnya.
- Pesanan baru ditandai jelas (misalnya label "Baru") sehingga kasir tidak melewatkannya.
- Kasir bisa membuka detail pesanan lalu memprosesnya menjadi transaksi, dan status pesanan berubah dari baru menjadi selesai.
- Pesanan yang sudah selesai tidak lagi muncul sebagai pesanan baru.

## Sub-fitur: Kirim ke WhatsApp

Pesanan juga bisa datang ke WhatsApp sebagai satu pesan rapi yang mudah dibaca.

### Tujuan
Mengirim pesanan pembeli ke WhatsApp pemilik sebagai satu pesan rapi, supaya pemilik yang belum membuka aplikasi tetap bisa menerima pesanan.

### Selesai bila
- Pesanan yang dikirim pembeli sampai ke WhatsApp pemilik sebagai satu pesan berisi nama pembeli, daftar barang dengan jumlah, dan total harga.
- Isi pesan mudah dibaca: tiap barang di baris sendiri dan ada baris total di akhir.
- Pemilik bisa memilih nomor WhatsApp tujuan yang menerima pesanan.

### Aturan Branding Pesan WhatsApp (Brand KasirFlow)
Pesan dikirim lewat skema `wa.me`, jadi seluruh isi adalah teks biasa — tidak ada gambar, logo, atau CSS. Karena itu branding dilakukan lewat susunan teks yang konsisten.

- **Nama toko wajib jadi baris pertama** dan ditulis tebal dengan `*Nama Toko*` (sintaks bold WhatsApp). Ini identitas utama, bukan KasirFlow.
- **Struktur pesan baku** (urutan tetap, tiap elemen dipisah satu baris kosong agar enak dibaca di layar ponsel):
  1. `*Nama Toko*`
  2. `Pesanan Baru` + tanggal & jam pesanan
  3. Nama pembeli
  4. Daftar barang — satu barang per baris, format `- Nama Barang x2 — Rp30.000`
  5. `Total: Rp45.000` (tebal, di baris terakhir daftar)
  6. Catatan pembeli, hanya bila ada, diawali `Catatan:`
  7. Alamat/ambil sendiri, hanya bila fitur pengiriman aktif
  8. Footer halus: `Dibuat dengan KasirFlow` (satu baris, tanpa slogan) + tautan katalog bila fitur Katalog Online aktif
- **Footer KasirFlow bersifat halus:** satu baris, ukuran teks sama dengan isi pesan, tanpa emoji, tanpa slogan panjang, dan tidak pernah di atas nama toko.
- **Tanpa watermark untuk pelanggan akhir:** pesan tidak boleh menyertakan branding KasirFlow yang mengganggu pembeli; cukup satu baris footer seperti di atas.
- **Netral terhadap bahasa:** label memakai istilah Indonesia baku (`Pesanan Baru`, `Total`, `Catatan`, `Dibuat dengan KasirFlow`) agar konsisten dengan bahasa UI.
- **Emoji:** maksimal satu per pesan dan hanya pada baris judul, atau tidak sama sekali. Jangan memakai emoji sebagai pengganti label.
- **Format angka & mata uang** mengikuti preferensi toko: `Rp` tanpa desimal untuk Rupiah, pemisah ribuan titik (mis. `Rp1.250.000`).
- **Pemotongan aman:** bila pesan melebihi batas panjang URL `wa.me`, pesan dipecah menjadi beberapa bagian berurutan yang masing-masing tetap memuat `*Nama Toko*` di baris pertama dan ditandai `(1/2)`, `(2/2)` di judul. Jangan pernah memotong di tengah nama barang atau angka harga.
- **Fallback:** bila `wa.me` gagal dibuka (WhatsApp tidak terpasang di perangkat), sediakan tombol "Salin pesan" yang menyalin teks yang sama persis, plus opsi bagikan lewat Share API.
- Teks pesan dibangun dari satu fungsi pembentuk template bersama, sehingga format yang sama dipakai untuk notifikasi ke pemilik maupun tautan katalog — tidak diduplikasi di beberapa komponen.

## Task

### 1. Terapkan branding KasirFlow pada header/footer halaman katalog

Header katalog menonjolkan identitas toko (nama, logo, alamat); footer menampilkan satu baris halus "Dibuat dengan KasirFlow". Tombol aksi memakai biru #2563EB dengan teks putih, latar tetap putih/abu netral. Di dark mode tombol brand memakai teks gelap (`--on-brand` #0F172A) di atas #60A5FA.

**Prompt:**

```
Update halaman katalog publik: header menampilkan nama toko, logo, dan alamat dari data identitas toko; footer menampilkan teks halus "Dibuat dengan KasirFlow" (tanpa slogan). Tombol aksi utama pakai token primary #2563EB dengan teks putih; latar halaman pakai token netral. Di dark mode tombol brand memakai teks gelap (`--on-brand` #0F172A) di atas #60A5FA. Pastikan responsif di ponsel dan branding KasirFlow tidak mengalahkan identitas toko.
```

### 2. Template pesan WhatsApp pesanan + footer KasirFlow

Bangun satu fungsi pembentuk template pesan yang dipakai bersama (pesanan ke pemilik dan tautan katalog), bukan diduplikasi per komponen.

Struktur baku, urutan tetap, dipisah baris kosong:
1. *Nama Toko* (bold WhatsApp, baris pertama)
2. "Pesanan Baru" + tanggal & jam
3. Nama pembeli
4. Daftar barang: satu per baris, format "- Nama Barang x2 — Rp30.000"
5. "Total: Rp45.000" tebal di akhir daftar
6. Catatan pembeli (hanya bila ada)
7. Alamat/ambil sendiri (hanya bila pengiriman aktif)
8. Footer halus: "Dibuat dengan KasirFlow" + tautan katalog bila Katalog Online aktif

Aturan:
- Footer satu baris, tanpa emoji, tanpa slogan panjang, tidak pernah di atas nama toko.
- Format mata uang mengikuti preferensi toko (Rp tanpa desimal, pemisah ribuan titik).
- Emoji maksimal satu per pesan, hanya di baris judul.
- Encode teks dengan `encodeURIComponent` sebelum dirangkai ke `wa.me`.

Acceptance: pesan terbuka di WhatsApp dengan bold dan baris rapi di layar ponsel; nama toko selalu baris pertama.

### 3. Pemecahan pesan panjang & fallback salin pesan

Tangani dua kondisi gagal pada pengiriman WhatsApp.

Kebutuhan:
- Bila teks pesan membuat URL `wa.me` melebihi batas aman, pecah menjadi beberapa bagian berurutan. Tiap bagian tetap memuat *Nama Toko* di baris pertama dan ditandai "(1/2)", "(2/2)" di judul.
- Jangan pernah memotong di tengah nama barang atau angka harga — potong hanya di batas baris barang.
- Fallback bila `wa.me` gagal dibuka (WhatsApp tidak terpasang): sediakan tombol "Salin pesan" yang menyalin teks identik, plus opsi Web Share API bila tersedia.
- Beri umpan balik visual setelah teks tersalin.

Acceptance: pesanan 60+ item tetap terkirim tanpa terpotong di tengah nama barang; tombol salin menghasilkan teks yang sama persis dengan yang dikirim.

### 4. Bangun halaman katalog publik dengan data produk tiruan

### 5. Buat komponen kartu produk katalog dengan harga Rupiah dan satuan

### 6. Tambahkan header identitas toko dan tombol salin tautan katalog

### 7. Sembunyikan produk tersembunyi dan stok habis dari daftar katalog

### 8. Buat halaman keranjang pesanan dengan atur jumlah naik turun

### 9. Hitung total harga pesanan otomatis dan tampilkan sebelum kirim

### 10. Buat form nama dan nomor WhatsApp pembeli dengan validasi kosong

### 11. Tampilkan konfirmasi pesanan berhasil terkirim ke pembeli

### 12. Buat halaman pesanan masuk kasir dengan label Baru dan waktu

### 13. Buat halaman detail pesanan kasir dan aksi proses ke transaksi

### 14. Buat pengaturan toggle katalog dan pilihan nomor WhatsApp tujuan

### 15. Buat pratinjau pesan WhatsApp rapi dengan baris barang dan total

### 16. Rapikan UI/UX katalog responsif ponsel dengan dark mode

### 17. Buat migrasi tabel katalog produk, pesanan masuk, dan item pesanan

### 18. Buat skema pengaturan toko untuk slug katalog dan nomor WhatsApp tujuan

### 19. Buat endpoint publik katalog berisi produk yang dijual

### 20. Buat endpoint penerimaan pesanan dari katalog publik

### 21. Buat endpoint daftar dan detail pesanan masuk untuk kasir

### 22. Buat endpoint ubah status pesanan dari baru menjadi selesai

### 23. Buat service konversi pesanan masuk menjadi transaksi kasir

### 24. Buat service pembentukan pesan WhatsApp rapi dari pesanan

### 25. Buat endpoint toggle aktif katalog dan blokir tautan saat mati
