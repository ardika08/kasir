# PRD — Project Requirements Document

## 1. Overview

**Identitas Produk**

| Atribut | Nilai |
|---|---|
| **Nama aplikasi** | **KasirFlow** |
| **Warna utama** | Biru `#2563EB` (mode gelap `#60A5FA`) |
| **Warna pendukung** | Putih `#FFFFFF` dan abu-abu netral |

**Aturan Pemakaian Warna**

- **Biru `#2563EB`** — satu-satunya warna aksen/brand. Dipakai untuk aksi utama (tombol "Bayar", "Simpan"), ikon aktif, tautan, grafik utama, dan logo. Tidak dipakai sebagai latar area luas agar tampilan tetap clean.
- **Putih `#FFFFFF`** — latar utama mode terang dan latar kartu/panel.
- **Abu-abu netral** — latar sekunder, garis pemisah, teks sekunder, dan status non-aktif. Teks utama memakai abu-gelap mendekati hitam; teks sekunder abu-menengah.
- **Warna status** (hijau untuk lunas/berhasil, merah untuk gagal/stok habis, kuning untuk peringatan) dipakai **hanya** untuk makna status, bukan hiasan, agar tidak bersaing dengan biru brand.
- **Mode gelap** memakai biru brand `#60A5FA`; teks di atas biru terang wajib gelap (`#0F172A`), bukan putih, agar kontras lolos AA.
- **Kontras:** teks di atas biru `#2563EB` (mode terang) wajib putih; hindari teks abu di atas biru. Rasio utama: putih di atas `#2563EB` 5,17:1; `#0F172A` di atas `#60A5FA` 7,02:1.
- **Watermark struk:** struk versi gratis menampilkan nama **KasirFlow** (tanpa slogan); struk berbayar tampil tanpa watermark.
- Nama **KasirFlow** dipakai konsisten di layar sambutan, Setup Toko, header laporan, halaman katalog WA Order, dan struk.
- **Logo:** memakai kit logo KasirFlow (varian horizontal, tumpuk, simbol) sesuai `docs/brand/PANDUAN-LOGO.md`; wordmark tetap huruf kecil "kasirflow".

*(Catatan: nilai tona abu-abu dan varian biru mode gelap di atas adalah arahan peran warna, bukan palet final bertoken — saat implementasi, kunci ke design token agar konsisten.)*

**Masalah yang Diselesaikan**

Banyak pelaku UMKM di Indonesia masih mencatat penjualan secara manual di buku tulis. Cara ini membuat pemilik usaha sulit mengetahui kondisi bisnis secara cepat, rawan salah hitung, dan data mudah hilang atau rusak. Selain itu, mencatat stok dan keuangan secara terpisah menyita waktu dan tenaga yang seharusnya bisa dipakai untuk melayani pembeli.

**Tujuan Utama Aplikasi**

Membuat aplikasi kasir & POS digital yang **gratis selamanya untuk pemakaian dasar di satu perangkat**, dengan desain UI/UX yang clean dan modern, agar UMKM bisa:

1. Mencatat penjualan dalam hitungan detik, bahkan tanpa koneksi internet.
2. Mengetahui laporan penjualan hari ini hanya dengan sekali buka.
3. Mengelola produk, stok, dan keuangan secara otomatis dan akurat.
4. Merasa aman karena data otomatis tersalin ke cloud (tanpa perlu langganan).

**Kemenangan Pertama Pengguna**

Setelah membuka aplikasi, pemilik langsung bisa melihat **laporan penjualan hari ini** (jumlah transaksi, omzet, uang masuk) — pengalaman "aha" pertama yang menggantikan buku tulis.

**Model Bisnis Ringkas**

- **Gratis selamanya:** transaksi, produk, stok, laporan dasar, sinkron cloud, tanpa batas transaksi/produk, tanpa iklan.
- **Berbayar:** dashboard web, katalog WA Order, struk tanpa watermark, dan tambahan perangkat kasir.

---

## 2. Requirements

**Persyaratan Fungsional Utama**

- Aplikasi harus berjalan **offline-first**: semua transaksi tercatat langsung di perangkat tanpa sinyal.
- Internet hanya dibutuhkan untuk **login pertama** dan **sinkronisasi latar belakang** ke cloud.
- Data harus otomatis tersalin ke cloud (cadangan aman meski perangkat hilang/rusak).
- Wajib mendukung **multi-user** dengan pembatasan hak akses (pemilik vs kasir).
- Harus bisa dipasang di layar utama (PWA) tanpa melalui toko aplikasi.
- Mendukung tampilan tablet dan mode gelap.

**Persyaratan Non-Fungsional**

- **Performa:** mencatat satu transaksi harus selesai dalam hitungan detik (target < 5 detik dari pilih produk sampai selesai bayar).
- **Keandalan:** aplikasi tetap berfungsi penuh saat offline; tidak boleh ada data transaksi yang hilang.
- **Keamanan:** data antar pengguna dan antar perangkat terpisah dengan aman; akses berbasis peran.
- **Kenyamanan:** antarmuka bersih, mudah dipahami pengguna non-teknis, dengan panduan awal.
- **Portabilitas:** penyimpanan file/media memakai Cloudflare R2; database memakai Cloudflare D1; backend Laravel di-deploy di VPS.

---

## 3. Core Features

*(Selaras dengan roadmap 5 fase — semua fitur roadmap tercakup, dikelompokkan per fase.)*

### Fase 1 — Setup Toko, Inti Kasir & Insight Awal
- **Setup Toko & Data Contoh** *(dibutuhkan sebelum transaksi pertama)*
  - Identitas Toko (nama toko wajib ≤60 karakter, alamat, logo, no. telepon/WA) — dipakai di struk, katalog WA Order, dan laporan
  - Preferensi Dasar (Rupiah default `Rp1.000`, zona waktu mengikuti perangkat, lebar struk 58mm/80mm)
  - Muat Data Contoh (±8 produk dengan satuan, 1 supplier, beberapa kategori, ±5 transaksi contoh ber-flag `is_sample`)
  - Hapus Data Contoh + banner "Mode Data Contoh" (data contoh tidak dihitung di laporan/omzet nyata)
  - Setup Toko bisa dibuka ulang kapan saja dari Pengaturan → Setup Toko
- **Kasir & POS Cepat**
  - Pilih Produk & Scan (cari lewat ketikan atau scan barcode)
  - Keranjang & Total otomatis
  - Diskon Fleksibel (per barang / total, nominal / persen)
  - Bayar Multi Metode (tunai, QRIS, transfer, kartu)
  - Open Bill (simpan & lanjutkan tagihan kapan saja)
- **Laporan & Grafik**
  - Ringkasan Hari Ini (jumlah transaksi, omzet, uang masuk)
  - Grafik Tren Penjualan (harian & bulanan)
  - Produk Terlaris
  - Filter Periode
  - Ekspor Laporan

### Fase 2 — Riwayat & Manajemen Barang
- **Riwayat Transaksi**
  - Daftar Transaksi
  - Cari & Filter (tanggal, nomor transaksi, nama pembeli)
  - Detail Transaksi
  - Struk Digital — Kirim atau cetak ulang struk digital tanpa kertas, memakai identitas toko terbaru dan branding KasirFlow (watermark nama saja, hanya di versi gratis).
- **Produk & Stok**
  - Daftar Produk (tambah/ubah/hapus, foto & harga jual)
  - Master Satuan (pcs, kg, liter, dll.)
  - Stok Otomatis (berkurang saat transaksi, peringatan stok menipis)
  - Data Supplier (kontak & catatan pemasok)

### Fase 3 — Kanal Pesanan & Kontrol Akses
- **WA Order**
  - Katalog Online (produk otomatis jadi halaman katalog)
  - Pesan Sendiri (pembeli memilih barang & jumlah)
  - Pesanan Masuk Kasir (langsung siap diproses)
  - Kirim ke WhatsApp (satu pesan rapi)
- **Multi-User & Hak Akses**
  - Tambah Pengguna (undang karyawan/keluarga)
  - Peran & Izin (kasir vs pemilik)
  - Kelola Perangkat Kasir (atur perangkat & siapa yang memakai)

### Fase 4 — Akun & Sinkronisasi Aman
- **Masuk & Sinkron Cloud**
  - Login Pertama (sekali masuk, siap pakai kapan saja)
  - Mode Tanpa Sinyal
  - Sinkron Otomatis di latar belakang
  - Data Aman di Cloud (cadangan meski perangkat hilang/rusak)

### Fase 5 — Kenyamanan Tampilan
- **Tampilan & Pengaturan**
  - Panduan Awal — Tour interaktif singkat saat pertama membuka aplikasi (setelah Setup Toko di Fase 1): mengenalkan 3 menu utama (Kasir, Produk, Laporan) lewat tooltip bertahap, dan bisa dibuka ulang dari Pengaturan → Panduan Awal. Tidak lagi mengisi data toko.
  - Mode Gelap
  - Mode Tablet & Landscape
  - Pasang di Layar Utama (PWA)

## 4. User Flow

**A. Alur Pemilik Baru (Onboarding)**

1. Unduh/pasang aplikasi ke layar utama.
2. Login pertama kali (butuh internet, cukup sekali).
3. **Setup Toko** (fitur Fase 1, dijalankan sebelum transaksi pertama):
   - Isi **nama toko** dan **alamat toko** — dipakai sebagai identitas yang tampil di struk, katalog WA Order, dan laporan.
   - Pilih **mata uang/format harga default** (Rupiah) dan **zona waktu** (mengikuti perangkat, bisa diubah).
   - Opsi **"Muat Data Contoh"**: aplikasi langsung mengisi beberapa produk, satuan, supplier, dan transaksi contoh supaya pemilik bisa mencoba alur kasir → struk → laporan tanpa menyiapkan data dulu (`coba-coba`).
   - Data contoh **mudah dibersihkan** (satu aksi "Hapus Data Contoh") sebelum mulai mencatat penjualan sungguhan; status pemakaian data contoh ditandai agar tidak tercampur laporan nyata.
4. Tambah produk & satuan dasar (bisa dilewati bila memakai data contoh).
5. Langsung melihat **Ringkasan Hari Ini** → pengalaman "aha".

**B. Alur Transaksi Harian (Kasir)**

1. Buka aplikasi (mode offline siap jalan).
2. Pilih produk lewat ketikan atau scan barcode → masuk keranjang.
3. Atur jumlah, terapkan diskon bila perlu.
4. Pilih metode bayar (tunai/QRIS/transfer/kartu).
5. Selesaikan pembayaran → stok otomatis berkurang.
6. Kirim/cetak struk digital.
7. (Opsional) Simpan sebagai Open Bill jika belum dibayar.

**C. Alur Pesanan dari Katalog WA Order**

1. Pembeli membuka katalog online (link dibagikan pemilik).
2. Pembeli memilih barang & jumlah sendiri.
3. Pesanan masuk ke aplikasi kasir **atau** ke WhatsApp sebagai satu pesan rapi.
4. Kasir memproses pesanan → transaksi selesai → struk dikirim.

**D. Alur Sinkronisasi Latar Belakang**

1. Transaksi tercatat di perangkat (offline).
2. Internet tersedia → data menyusul ke cloud otomatis di latar belakang.
3. Pemilik membuka laporan → data hari ini lengkap dan aman.

---

## 5. Architecture

**Gambaran Sistem**

- **Frontend (React + PWA):** berjalan di perangkat kasir/tablet, menyimpan data lokal (IndexedDB) agar bisa offline-first. Melayani UI kasir, laporan, produk, dan katalog WA Order.
- **Backend (Laravel di VPS):** melayani autentikasi, sinkronisasi data, pembuatan katalog publik, dan integrasi WhatsApp. Menjadi jembatan antara perangkat dan database.
- **Database (Cloudflare D1):** menyimpan data master (produk, pengguna, transaksi) yang tersinkron dari perangkat.
- **Storage (Cloudflare R2):** menyimpan file/media seperti foto produk dan arsip ekspor laporan.
- **Katalog WA Order:** halaman publik yang membaca data produk dari backend untuk ditampilkan ke pembeli.
- **Sinkronisasi:** antrian lokal (offline queue) mengirim transaksi ke backend saat koneksi tersedia.

```mermaid
sequenceDiagram
    participant Kasir as Perangkat Kasir (PWA/React)
    participant Lokal as Penyimpanan Lokal (IndexedDB)
    participant API as Backend Laravel (VPS)
    participant D1 as Cloudflare D1
    participant R2 as Cloudflare R2
    participant WA as Katalog / WhatsApp

    Kasir->>Lokal: Simpan transaksi (mode offline)
    Lokal-->>Kasir: Tampilkan laporan hari ini (dari lokal)
    Note over Kasir,API: Saat internet tersedia
    Kasir->>API: Kirim antrian transaksi (sync)
    API->>D1: Simpan/update data transaksi & master
    API-->>Kasir: Konfirmasi sinkron berhasil
    Kasir->>R2: Unggah foto produk / ekspor laporan
    Pembeli->>WA: Buka katalog & pilih produk
    WA->>API: Kirim pesanan
    API->>D1: Catat pesanan masuk
    API-->>Kasir: Pesanan muncul siap diproses
```

---

## 6. Database Schema

Berikut tabel utama yang dibutuhkan. Karena aplikasi offline-first, sebagian data disimpan juga di perangkat dan disinkronkan ke Cloudflare D1.

**Tabel Utama**

- **users** — Akun pengguna aplikasi (pemilik/kasir).
- **roles / permissions** — Peran & hak akses per pengguna.
- **stores / outlets** — Data toko/outlet (untuk multi-perangkat).
- **products** — Daftar produk yang dijual.
- **units** — Master satuan (pcs, kg, liter).
- **categories** — Kategori produk (opsional).
- **suppliers** — Data pemasok.
- **stock_movements** — Riwayat keluar/masuk stok.
- **transactions** — Header transaksi penjualan.
- **transaction_items** — Detail barang per transaksi.
- **payments** — Metode & nominal pembayaran.
- **open_bills** — Tagihan belum dibayar.
- **devices** — Perangkat kasir terdaftar.
- **orders** — Pesanan dari katalog WA Order.
- **sync_logs** — Catatan sinkronisasi perangkat ↔ cloud.

```mermaid
erDiagram
    STORES ||--o{ USERS : "memiliki"
    STORES ||--o{ PRODUCTS : "menjual"
    STORES ||--o{ TRANSACTIONS : "mencatat"
    STORES ||--o{ DEVICES : "mendaftarkan"
    STORES ||--o{ ORDERS : "menerima"

    ROLES ||--o{ USERS : "memberi peran"
    USERS ||--o{ TRANSACTIONS : "memproses"

    UNITS ||--o{ PRODUCTS : "satuan"
    CATEGORIES ||--o{ PRODUCTS : "kategori"
    SUPPLIERS ||--o{ PRODUCTS : "pemasok"

    PRODUCTS ||--o{ STOCK_MOVEMENTS : "pergerakan stok"
    PRODUCTS ||--o{ TRANSACTION_ITEMS : "terjual"

    TRANSACTIONS ||--o{ TRANSACTION_ITEMS : "berisi"
    TRANSACTIONS ||--o{ PAYMENTS : "dibayar"
    TRANSACTIONS ||--o| OPEN_BILLS : "ditunda"
    ORDERS ||--o{ TRANSACTION_ITEMS : "jadi transaksi"

    DEVICES ||--o{ SYNC_LOGS : "menghasilkan"

    STORES {
        string id PK
        string nama
        string alamat
        datetime dibuat_pada
    }
    USERS {
        string id PK
        string store_id FK
        string role_id FK
        string nama
        string email
        string password_hash
        boolean aktif
    }
    ROLES {
        string id PK
        string nama_peran
        string daftar_izin
    }
    PRODUCTS {
        string id PK
        string store_id FK
        string unit_id FK
        string category_id FK
        string supplier_id FK
        string nama
        decimal harga_jual
        decimal harga_beli
        int stok
        string foto_url
        boolean aktif
    }
    UNITS {
        string id PK
        string nama_satuan
        string singkatan
    }
    CATEGORIES {
        string id PK
        string nama_kategori
    }
    SUPPLIERS {
        string id PK
        string nama
        string kontak
        string catatan
    }
    STOCK_MOVEMENTS {
        string id PK
        string product_id FK
        int jumlah
        string tipe
        datetime waktu
    }
    TRANSACTIONS {
        string id PK
        string store_id FK
        string user_id FK
        string nomor_transaksi
        decimal total
        decimal diskon
        string status
        datetime waktu
    }
    TRANSACTION_ITEMS {
        string id PK
        string transaction_id FK
        string product_id FK
        int jumlah
        decimal harga_satuan
        decimal subtotal
        decimal diskon_item
    }
    PAYMENTS {
        string id PK
        string transaction_id FK
        string metode
        decimal nominal
        datetime waktu
    }
    OPEN_BILLS {
        string id PK
        string transaction_id FK
        string nama_pelanggan
        string status
        datetime dibuat_pada
    }
    DEVICES {
        string id PK
        string store_id FK
        string nama_perangkat
        string user_aktif
        datetime terakhir_aktif
    }
    ORDERS {
        string id PK
        string store_id FK
        string nama_pembeli
        string nomor_whatsapp
        string status
        datetime dibuat_pada
    }
    SYNC_LOGS {
        string id PK
        string device_id FK
        string status_sinkron
        int jumlah_data
        datetime waktu
    }
```

---

## 7. Tech Stack

**Rekomendasi Teknologi (sesuai input pengguna)**

| Lapisan | Teknologi | Keterangan |
|---|---|---|
| Frontend | **React** (dengan PWA / Service Worker + IndexedDB) | Antarmuka kasir, laporan, katalog; mendukung offline-first, mode tablet/landscape, dark mode. |
| Backend | **Laravel** | API autentikasi, sinkronisasi, katalog WA Order, integrasi WhatsApp. |
| Database | **Cloudflare D1** | Database cloud untuk data master & transaksi tersinkron. |
| Object Storage | **Cloudflare R2** | Penyimpanan foto produk, ekspor laporan, dan berkas lampiran. |
| Deployment | **VPS** | Hosting backend Laravel & layanan sinkronisasi. |
| PWA | Manifest + Service Worker | Memungkinkan pemasangan di layar utama tanpa toko aplikasi. |

**Pertimbangan Tambahan**

- **Antrian sinkronisasi (offline queue)** di sisi frontend agar transaksi tidak hilang saat koneksi terputus.
- **Akses berbasis peran (RBAC)** di Laravel untuk mendukung multi-user dan hak akses pemilik vs kasir.
- **Penyimpanan lokal (IndexedDB)** sebagai sumber utama saat offline; sinkron ke D1 secara otomatis di latar belakang.
- **Desain UI/UX** menggunakan pendekatan komponen modern (mis. utility-first CSS + komponen siap pakai) untuk tampilan clean, konsisten, dan nyaman di tablet maupun ponsel.