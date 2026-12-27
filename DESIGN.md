---
name: KasirFlow
description: Kasir UMKM yang ditulis seperti buku kas — baris bertinta biru, ditutup garis dua.
colors:
  folio: "#f3f6f1"
  folio-sheet: "#fbfcfa"
  folio-muted: "#eaf0ea"
  ledger-line: "#c5d9c9"
  ink-black: "#15191f"
  ink-faded: "#56625a"
  ink-blue: "#2563eb"
  ink-blue-deep: "#1d4ed8"
  ink-blue-wash: "#eff6ff"
  on-ink-blue: "#ffffff"
  logo-text: "#0f172a"
  paid-green: "#067647"
  paid-green-wash: "#e3f3ea"
  caution-amber: "#b54708"
  caution-amber-wash: "#fdf1e0"
  void-red: "#b42318"
  void-red-wash: "#fbe9e7"
typography:
  closing-figure:
    fontFamily: "Atkinson Hyperlegible Next Variable, Atkinson Hyperlegible Next, ui-sans-serif, system-ui, sans-serif"
    fontSize: "3.25rem"
    fontWeight: 700
    lineHeight: 1
    fontFeature: "tnum"
  total:
    fontFamily: "Atkinson Hyperlegible Next Variable, Atkinson Hyperlegible Next, ui-sans-serif, system-ui, sans-serif"
    fontSize: "2.5rem"
    fontWeight: 700
    lineHeight: 1
    fontFeature: "tnum"
  amount-bar:
    fontFamily: "Atkinson Hyperlegible Next Variable, Atkinson Hyperlegible Next, ui-sans-serif, system-ui, sans-serif"
    fontSize: "22px"
    fontWeight: 700
    lineHeight: 1.25
    fontFeature: "tnum"
  title:
    fontFamily: "Atkinson Hyperlegible Next Variable, Atkinson Hyperlegible Next, ui-sans-serif, system-ui, sans-serif"
    fontSize: "18px"
    fontWeight: 700
    lineHeight: 1.25
    letterSpacing: "-0.01em"
  body:
    fontFamily: "Atkinson Hyperlegible Next Variable, Atkinson Hyperlegible Next, ui-sans-serif, system-ui, sans-serif"
    fontSize: "16px"
    fontWeight: 400
    lineHeight: 1.5
  row-name:
    fontFamily: "Atkinson Hyperlegible Next Variable, Atkinson Hyperlegible Next, ui-sans-serif, system-ui, sans-serif"
    fontSize: "15px"
    fontWeight: 600
    lineHeight: 1.375
  price:
    fontFamily: "Atkinson Hyperlegible Next Variable, Atkinson Hyperlegible Next, ui-sans-serif, system-ui, sans-serif"
    fontSize: "16px"
    fontWeight: 700
    lineHeight: 1.5
    fontFeature: "tnum"
  small:
    fontFamily: "Atkinson Hyperlegible Next Variable, Atkinson Hyperlegible Next, ui-sans-serif, system-ui, sans-serif"
    fontSize: "14px"
    fontWeight: 600
    lineHeight: 1.4
  meta:
    fontFamily: "Atkinson Hyperlegible Next Variable, Atkinson Hyperlegible Next, ui-sans-serif, system-ui, sans-serif"
    fontSize: "13px"
    fontWeight: 400
    lineHeight: 1.4
  label:
    fontFamily: "Atkinson Hyperlegible Next Variable, Atkinson Hyperlegible Next, ui-sans-serif, system-ui, sans-serif"
    fontSize: "12px"
    fontWeight: 600
    lineHeight: 1
rounded:
  key: "4px"
  control: "6px"
  dialog: "8px"
  sheet-top: "10px"
spacing:
  hairline: "1px"
  cell-x: "12px"
  row-x: "16px"
  dialog-x: "20px"
  target: "44px"
  search: "48px"
  pay: "56px"
components:
  button-pay:
    backgroundColor: "{colors.ink-blue}"
    textColor: "{colors.on-ink-blue}"
    rounded: "{rounded.control}"
    height: "{spacing.pay}"
    padding: "0 20px"
  button-pay-hover:
    backgroundColor: "{colors.ink-blue-deep}"
  button-exact-cash:
    backgroundColor: "{colors.folio-sheet}"
    textColor: "{colors.ink-blue}"
    rounded: "{rounded.control}"
    height: "{spacing.pay}"
    padding: "0 16px"
  button-exact-cash-hover:
    backgroundColor: "{colors.ink-blue-wash}"
  button-secondary:
    backgroundColor: "{colors.folio-sheet}"
    textColor: "{colors.ink-black}"
    rounded: "{rounded.control}"
    height: "{spacing.target}"
  button-secondary-hover:
    backgroundColor: "{colors.folio-muted}"
  button-icon:
    textColor: "{colors.ink-faded}"
    rounded: "{rounded.control}"
    size: "{spacing.target}"
  input-search:
    backgroundColor: "{colors.folio-sheet}"
    textColor: "{colors.ink-black}"
    rounded: "{rounded.control}"
    height: "{spacing.search}"
  input-cash:
    backgroundColor: "{colors.folio-sheet}"
    textColor: "{colors.ink-black}"
    typography: "{typography.total}"
    rounded: "{rounded.control}"
    height: "{spacing.pay}"
  ledger-cell:
    backgroundColor: "{colors.folio-sheet}"
    textColor: "{colors.ink-black}"
    padding: "10px 12px"
    height: "96px"
  ledger-cell-in-order:
    backgroundColor: "{colors.ink-blue-wash}"
  category-tab:
    textColor: "{colors.ink-faded}"
    height: "{spacing.target}"
    padding: "0 12px"
  category-tab-active:
    textColor: "{colors.ink-blue}"
  nav-item:
    textColor: "{colors.ink-faded}"
    rounded: "{rounded.control}"
    height: "{spacing.target}"
  nav-item-active:
    backgroundColor: "{colors.ink-blue-wash}"
    textColor: "{colors.ink-blue}"
  payment-sheet:
    backgroundColor: "{colors.folio-sheet}"
    rounded: "{rounded.dialog}"
    width: "448px"
---

# Design System: KasirFlow

## Overview
**Creative North Star: "Buku Kas yang Hidup"**

Setiap penjualan ditulis sebagai satu baris di buku kas: nama barang bertinta hitam, harga bertinta biru, dan baris-baris dipisah garis rambut hijau seperti kolom buku folio. Ketika angka sudah final, kolomnya ditutup dengan **garis dua**, penutup yang dipakai pemegang buku sejak lama untuk menandai "ini sudah dijumlah". Dunia ini meminjam cara kerja buku kas (garis pembatas, tinta, penutup kolom), bukan kostum kertas bergaris.

Sistem ini sengaja menolak bentuk bawaan kategori aplikasi kasir: kartu produk berfoto dengan sudut besar dan bayangan, satu aksen biru di atas abu-abu, ikon dalam kotak berwarna, dan kesan dashboard kantor. Yang dikejar adalah keterbacaan dari jarak lengan di HP murah, di bawah lampu warung, dengan satu tangan: angka besar, target sentuh lebar, dan warna yang hanya muncul bila bermakna.

Mode gelap adalah "warung malam hari": kertas gelap kehijauan dengan tinta terang, bukan inversi mekanis. Tinta biru menjadi biru pucat dan teks di atasnya berubah menjadi biru tua gelap, sehingga tombol Bayar tetap menjadi benda paling terang di layar.

**Key Characteristics:**
- Latar folio putih kehijauan; satu-satunya pembatas adalah garis rambut hijau buku kas (1px).
- Tinta hitam untuk teks, tinta biru untuk harga, pilihan aktif, dan Bayar.
- Satu keluarga huruf (Atkinson Hyperlegible Next) dengan angka tabular di semua nominal.
- Sudut kecil (6px kontrol), tanpa bayangan dekoratif.
- Garis dua hanya untuk angka penutup: total pesanan, kembalian, total dibayar.
- Target sentuh minimal 44px; aksi bayar 56px.

## Colors
Palet tinta di atas kertas: satu kertas, dua tinta, tiga warna status yang hanya bicara bila ada makna.

### Primary
- **Tinta Biru** (#2563eb, sama dengan simbol logo): harga produk, tab kategori aktif, item navigasi aktif, angka "di pesanan", tombol Bayar, garis fokus, seleksi teks, dan caret. Mode gelap: #60a5fa.
- **Tinta Biru Tua** (#1d4ed8): hover tombol Bayar dan tombol berisi tinta biru. Mode gelap: #93c5fd.
- **Basuhan Biru** (#eff6ff): latar sel produk yang sudah masuk pesanan, opsi pencarian aktif, item navigasi aktif, pita Open Bill. Mode gelap: #172554.
- **Teks di Atas Tinta Biru** (#ffffff): label di atas tombol tinta biru; kontras 5,17:1. Mode gelap: #0f172a (gelap di atas biru terang #60a5fa, kontras 7,02:1).
- **Teks Logo** (#0f172a): tulisan pada logo horizontal/tumpuk. Mode gelap: #f8fafc.

### Neutral
- **Folio** (#f3f6f1): latar halaman. Mode gelap: #0b100d.
- **Lembar Folio** (#fbfcfa): permukaan panel, sel, dialog, bar atas, sidebar. Mode gelap: #111813.
- **Folio Pudar** (#eaf0ea): hover baris dan tombol netral. Mode gelap: #18211b.
- **Garis Buku Kas** (#c5d9c9): semua garis pembatas dan border kontrol sekunder; juga warna bawaan `border-color` global. Mode gelap: #2a3d30.
- **Tinta Hitam** (#15191f): teks utama, angka total, tombol Scan (dibalik: latar tinta hitam, teks folio). Mode gelap: #e4ece6.
- **Tinta Pudar** (#56625a): teks sekunder, kode SKU, jumlah barang, ikon diam. Mode gelap: #9aaea1.

### Status
- **Hijau Lunas** (#067647 / basuhan #e3f3ea): potongan diskon, "Transaksi tercatat", ikon tersinkron. Mode gelap: #4ade95 / #0f2a1d.
- **Kuning Waspada** (#b54708 / basuhan #fdf1e0): stok menipis, "Maks. stok", offline. Mode gelap: #fbbf4d / #2b2110.
- **Merah Batal** (#b42318 / basuhan #fbe9e7): stok habis, uang kurang, hover hapus. Mode gelap: #ff8a7f / #2d1418.

### Named Rules
**The Two Inks Rule.** Teks bertinta hitam; tinta biru hanya untuk harga, pilihan aktif, aksi (Bayar, Uang pas, Tambah diskon), dan tanda identitas (logo huruf, inisial pengguna). Elemen biru di luar itu adalah kesalahan.

**The Dark-Text Status Rule.** Warna status memakai versi gelap (#067647, #b54708, #b42318) agar teks kecil 13px tetap lolos kontras di atas folio; warna status tidak pernah dipakai sebagai hiasan.

**The Night Warung Rule.** Di mode gelap, tinta biru menjadi terang (#60a5fa) dan teks di atasnya menjadi gelap (#0f172a), bukan putih.

### Logo
Logo KasirFlow memakai kit di `docs/brand/` (panduan lengkap: `docs/brand/PANDUAN-LOGO.md`). Komponen aplikasi: `src/components/brand/BrandLogo.tsx` (inline SVG, ikut tema lewat token `--brand` dan `--logo-text`).

| Pakai | Simbol | Tulisan | Latar |
|---|---|---|---|
| Light mode | #2563EB | #0F172A | #FFFFFF |
| Dark mode | #60A5FA | #F8FAFC | #0F172A |
| Satu warna | #000000 atau #FFFFFF | sama | kontras |

- Varian: **horizontal** (sidebar lebar, header masuk/daftar), **stacked** (tumpuk), **mark** (simbol saja; sidebar menciut, watermark struk, footer katalog).
- Tinggi minimum: horizontal 24px, simbol 20px. Lebih kecil dari itu pakai favicon kotak biru.
- Ruang kosong di sekeliling logo minimal setebal 2× garis huruf K.
- Jangan menarik, memutar, memberi bayangan, atau mengganti warna di luar tabel.
- Wordmark logo tetap huruf kecil "kasirflow" (bagian dari gambar); nama brand yang tampil di teks UI adalah **KasirFlow**.

## Typography
**Font Tunggal:** Atkinson Hyperlegible Next (variabel, di-bundle lewat `@fontsource-variable/atkinson-hyperlegible-next` agar jalan offline), cadangan ui-sans-serif, system-ui, Segoe UI, Roboto, Arial. Huruf yang dirancang untuk pembaca berpenglihatan rendah: bentuk 1/l/I dan 0/O jelas berbeda, cocok untuk nominal Rupiah yang dibaca cepat.

Semua nominal memakai angka tabular (`.tabular`, `font-variant-numeric: tabular-nums`) agar kolom angka lurus seperti di buku kas. Judul h1–h4 dirapatkan sedikit (-0.01em).

### Hierarchy
- **Angka Penutup** (700, 3.25rem, line-height 1, tabular): kembalian setelah lunas; total dibayar non-tunai memakai 2.75rem.
- **Total** (700, 2.5rem, line-height 1, tabular): total di panel Pesanan (`clamp(2rem, 3.4vw, 2.5rem)`) dan kembalian langsung saat uang diketik; total belanja di sheet bayar 2rem.
- **Nominal Bar** (700, 22px): total di bar bawah HP.
- **Judul** (700, 18px, -0.01em): judul panel "Pesanan", judul dialog, label tombol Bayar.
- **Body** (400, 16px, 1.5): teks dasar, input pencarian (16px agar iOS tidak zoom).
- **Nama Baris** (600, 15px, snug): nama produk di sel dan baris pesanan, maksimal 2 baris.
- **Harga** (700, 16px, tabular, tinta biru): harga di sel produk; 15px di hasil pencarian.
- **Kecil** (600, 14px): label & tombol sekunder, baris ringkasan, status sync, petunjuk di bawah input.
- **Meta** (400, 13px): SKU, "harga × qty", jumlah barang, peringatan stok (600).
- **Label Kunci** (600, 12px): tombol `kbd` pintasan (F2, F9, Enter) dan label navigasi bawah.

## Layout
- **Shell:** sidebar 76px (ikon saja) di ≥768px, melebar ke 228px di ≥1024px dan dapat diperkecil; bar atas 64px tetap; navigasi bawah 62px + safe-area di bawah 768px.
- **Halaman Kasir ≥1024px:** dua kolom `minmax(0,1fr) 360px` (400px di ≥1280px), jarak 20px. Panel Pesanan lengket di atas (top 84px = bar atas 64px + padding utama 20px, tinggi `100dvh − 108px`), selalu terlihat.
- **Halaman Kasir <1024px:** satu kolom; bar bayar tetap di bawah (di atas navigasi HP), lembar Pesanan terbuka dari bawah setinggi 88dvh.
- **Grid sel produk:** kolom mengikuti lebar area produk (container query), bukan breakpoint viewport: 2 kolom default, 3 di ≥500px, 4 di ≥680px; sel minimal 96px tinggi, padding 10px × 12px.
- **Ritme:** baris pesanan padding 10px vertikal, 16px kiri; dialog padding 20px; jarak antar tombol bertumpuk 8px.
- **Target:** setiap kontrol yang bisa diketuk minimal 44px (stepper, ikon, tab, navigasi, diskon); pencarian 48px; aksi bayar dan input uang 56px.

## Elevation & Depth
Rata. Kedalaman diwujudkan oleh garis rambut dan basuhan warna, bukan bayangan. Utilitas lama `.card-shadow` sengaja dinetralkan menjadi `box-shadow: none`.

**Shadow Vocabulary:**
- **Overlay mengambang** (`0 12px 32px -12px rgb(0 0 0 / 0.25)`): hanya untuk panel yang benar-benar melayang di atas konten tanpa scrim, yaitu daftar hasil pencarian; menu pengguna memakai `0 16px 40px -16px rgb(0 0 0 / 0.3)`.
- **Scrim** (`rgb(0 0 0 / 0.45)`): di belakang lembar Pesanan dan sheet Pembayaran; dialog di atas scrim tidak memakai bayangan.

**The Hairline Rule.** Pembatas di dunia ini adalah garis buku kas 1px (#c5d9c9). Bila sebuah permukaan butuh pemisahan, beri garis rambut, bukan bayangan atau kartu.

## Shapes
- **Kunci** (4px): `kbd` pintasan, segmen terpilih di dalam grup metode bayar, tombol Scan di dalam bilah cari, kotak centang "Ada stok".
- **Kontrol** (6px): semua tombol, input, stepper, item navigasi, badge qty, logo huruf.
- **Dialog** (8px): sheet Pembayaran di ≥640px, menu pengguna.
- **Lembar** (10px, sudut atas saja): lembar dari bawah di HP (Pesanan, Pembayaran).
- Sel produk tidak bersudut: grid sel adalah tabel, dibatasi garis kanan dan bawah, dengan garis kiri pada pembungkus.
- Garis bawah 3px tinta biru menandai tab aktif; garis atas 3px menandai item navigasi bawah aktif; bar bayar HP memakai garis atas 2px tinta hitam.

## Components

### Garis Dua (Signature)
*Penutup kolom buku kas.* Dua garis 1.5px `currentColor` dengan jarak di antaranya (total tinggi 5px), di bawah angka, dengan `padding-bottom: 7px` (`.garis-dua`). Varian `.garis-dua--draw` menggambarnya sekali dari kiri (scaleX 0→1, 520ms, `cubic-bezier(0.16, 1, 0.3, 1)`, jeda 120ms) saat transaksi lunas; tanpa animasi bila `prefers-reduced-motion`.
- Dipakai **hanya** untuk angka penutup: Total di panel Pesanan, Kembalian (saat diketik dan setelah lunas, termasuk kembalian bagian tunai pada pembayaran terbagi), Total dibayar non-tunai atau terbagi tanpa kembalian.

**The Closing Figure Rule.** Garis dua berarti "sudah dijumlah". Subtotal, harga satuan, saran nominal, dan angka lain yang belum final tidak pernah mendapatkannya.

### Sel Buku Kas (Grid Produk)
*Satu baris buku kas per produk.* Tombol penuh, latar lembar folio, nama 15px/600 di kiri atas, SKU 13px tinta pudar di kiri bawah, harga 16px/700 tinta biru di kanan bawah. Garis rambut dari grid induk. Hover: folio pudar; aktif: basuhan biru. Sudah di pesanan: latar basuhan biru + badge qty tinta biru 24px. Stok menipis/habis: teks status 13px/600 kuning/merah; habis juga memudarkan harga (tanpa coretan, agar tidak tertukar dengan tanda diskon) dan menonaktifkan sel. Fokus keyboard (`:focus-visible` saja, klik mouse tidak berubah): outline 3px tinta biru ke dalam (offset −3px) + cincin inset 3px tinta biru (`box-shadow: inset 0 0 0 3px`) + latar basuhan biru. Cincin inset diperlukan karena Chrome membulatkan lebar outline ke piksel perangkat (di zoom 90% outline 2px tinggal 1 piksel dan tenggelam di garis rambut, terutama di mode gelap); ini penanda fokus, bukan bayangan dekoratif.

### Bilah Cari + Scan
Tinggi 48px, border 1.5px tinta hitam 80%, berubah tinta biru saat fokus. Ikon cari di kiri, `kbd` F2 di kanan, lalu tombol pintasan keyboard 44px berisi `kbd` "?" (≥768px; selalu ada, tidak bergantung pada bilah kategori), tombol **Scan** outlined 44px dengan `kbd` F3 di dalam bilah. Hasil pencarian: daftar bergaris rambut, opsi aktif berbasuh biru, harga tinta biru, catatan papan ketik di kaki.

### Tab Kategori
Tinggi 44px, teks 15px, jumlah 13px tinta pudar. Aktif: tebal, tinta biru, garis bawah 3px tinta biru. Bergaris bawah di atas grid, bukan pil. Panah kategori hanya muncul saat tab meluap dan diletakkan di luar scroller agar tidak menimpa tab. Sakelar "Ada stok" mengikuti pola yang sama dengan kotak centang 18px dan hanya tampil bila ada produk yang bisa dijual dengan stok 0. Bila area produk <600px di ≥768px (mis. tablet landscape 1024px dengan panel Pesanan), sakelar menciut menjadi ikon 44px (`PackageCheck`) dengan `title`/`aria-label` "Hanya yang ada stok"; aktif = tinta biru + basuhan biru + garis bawah 3px. Di HP tetap kotak centang + "Stok".

### Baris Pesanan
Daftar bergaris rambut. Nama 15px/600, "harga × qty satuan" 13px tabular, potongan dalam hijau lunas; nominal bersih 16px/700 di kanan (kotor dicoret bila ada diskon). Di bawahnya: **stepper 44px** (− / qty 16px bold / +) dalam border garis buku kas 6px; qty bisa diketik langsung dan menerima koma atau titik untuk satuan pecahan. Untuk satuan desimal (kg/liter/ons/gram), tombol − mengurangi 1 bila qty > 1 dan 0,5 bila qty ≤ 1. Tombol − berubah menjadi ikon tempat sampah dengan hover merah di langkah minimum (satuan bulat: qty 1; satuan desimal: qty ≤ 0,5). Pecahan yang diketik untuk satuan bulat ditolak: qty kembali ke nilai semula, input ditandai `aria-invalid` dengan border merah, dan tanda inline merah "Barang {satuan} tidak bisa pecahan." muncul di baris itu (hilang saat diedit atau setelah 3 detik). Tombol Diskon 44px teks, hijau bila aktif.

### Panel Pesanan
Header (Pesanan 18px + ringkasan barang/produk; di kanan tautan tenang "N Open Bill" 13px tinta pudar 44px ke halaman Open Bill, hanya bila N > 0), pita Open Bill berbasuh biru bila sedang melanjutkan bill, daftar baris, lalu kaki: Subtotal dan "Diskon barang" bila ada, tombol baris "Diskon pesanan" 44px (nominal hijau hanya diskon pesanan, atau "Tambah" tinta biru bila belum ada), **Total bergaris dua**, tombol Bayar 56px selebar panel dengan nominal dan `kbd` F9, tombol sekunder "Simpan Open Bill" 44px. Kaki ringkas (tinggi ≤820px) memakai baris dan label yang sama, hanya lebih rapat (13px, baris 20px), agar Subtotal − diskon = Total tetap terbaca.

Dialog diskon: bila nominal 1–100 bisa berarti persen, tombol yang dijalankan Enter berikutnya yang diberi basuhan biru (dan `kbd` Enter setelah Enter pertama: "Tetap Rp50"); pilihan lain netral bergaris.

### Tombol Bayar
Latar tinta biru, teks putih 18px/700, tinggi 56px, sudut 6px, label kiri dan `kbd` pintasan kanan (F9 / Enter) dengan border `currentColor` 40%. Hover tinta biru tua. Nonaktif: opasitas 45%, kursor not-allowed.

### Bar Bayar Bawah (<1024px)
Tetap di atas navigasi HP (atau di dasar layar pada 768–1023px), garis atas 2px tinta hitam, latar lembar folio. Kiri: tombol ringkasan "N barang" + total 22px tabular yang membuka lembar Pesanan; kanan: tombol Bayar 56px.

### Sheet Pembayaran
Terbuka langsung di langkah **Tunai**, input uang sudah difokus. Dari bawah di HP (sudut atas 10px), dialog tengah 448px sudut 8px di ≥640px. Urutan: Total belanja 2rem → input "Uang diterima" 56px, 24px bold, prefiks Rp → saran Rp50.000/Rp100.000 dan chip `000` 44px → area kembalian (garis dua) atau "Uang kurang" → satu tombol **Bayar uang pas · Rp…** 56px dengan `kbd` Enter → "Bayar non-tunai" membuka metode QRIS, Transfer, Kartu. Enter tanpa angka = uang pas; petunjuk dan `kbd` disembunyikan di bawah `sm`. Esc pertama menghapus uang yang diketik. Setelah lunas: "Transaksi tercatat" hijau, **Uang pas + nominal diterima** atau **Kembalian 3.25rem bergaris dua yang tergambar sekali**, rincian bergaris rambut (uang pas tidak mengulang baris "Uang diterima"; angka penutup sudah menyebutnya), Cetak struk / Kirim WA (48px, bergaris), lalu "Transaksi baru" 56px tinta biru dengan fokus otomatis. **Kirim WA** membuka panel kecil bergaris di bawahnya: isian "Nomor WA pembeli (opsional)" (sudah terisi bila pesanan membawa nomor, mis. WA Order) dan tombol **Kirim**; nomor dinormalkan ke 62… (08…, spasi, strip, + dibuang), kosong = WhatsApp tanpa nomor (pilih kontak di sana), nomor tidak sah = teks merah 13px dan Kirim tidak jalan.

#### Bayar Terbagi (split)
Jalur sekunder: tunai tetap terbuka pertama dan tidak bertambah satu klik pun. Di bawah tombol Bayar, **"Bayar non-tunai"** dan **"Bagi pembayaran"** berdampingan (dua kolom, 44px, bergaris). Tersedia di Kasir dan Open Bill; WA Order tetap satu metode.
- **Model:** kasir mengisi baris **non-tunai**; sisanya otomatis menjadi **tunai**. Baris pertama QRIS terbuka dan difokus. Tiap baris: ikon + nama metode, input nominal 44px berprefiks Rp (keyboard angka), tombol **Sisa** 44px yang mengisi sisa tagihan (atau selisih dengan tunai yang sudah diketik), dan ikon hapus 44px. Tombol "+ Transfer" / "+ Kartu" hanya untuk metode yang belum dipakai; tiap metode muncul sekali.
- **Bagian tunai:** label "Tunai diterima" dengan "Sisa tunai Rp…" di kanan, input 56px seperti langkah tunai, saran uang dan chip `000` yang sama (dihitung dari sisa tunai, hanya bila sisa > 0), lalu **Kembalian bergaris dua**. Kembalian hanya lahir dari tunai; QRIS, Transfer, dan Kartu tidak pernah memberi kembalian.
- **Validasi per baris**, teks 13px merah di bawah baris: "Maksimal Rp…. QRIS tidak memberi kembalian." dan "Isi nominal …, atau hapus baris ini." Tombol Bayar tetap terlihat dengan `aria-disabled` dan label alasan ("Kurang Rp…", "Non-tunai melebihi total", "Lengkapi nominal"); menekannya memfokuskan isian pertama yang salah.
- **Pengingat** 13px tinta pudar di atas Bayar: "Pastikan QRIS dan Transfer sudah masuk sebelum menekan Bayar."
- **Keyboard:** Enter di baris non-tunai pindah ke isian berikutnya lalu ke tunai (tidak menyelesaikan); Enter di tunai = Bayar, tunai kosong = uang pas. Menambah baris memfokuskan isiannya; menghapus baris memindah fokus ke tetangga; menghapus baris non-tunai terakhir kembali ke langkah tunai tanpa membuang uang yang diketik.
- **Keluar:** tautan "Kembali ke satu metode" di kaki. Bila split sudah berisi, Esc dan X membuka konfirmasi dengan fokus di "Lanjut membagi"; klik scrim tidak menutup.
- **Setelah lunas:** "Transaksi tercatat · Tunai + QRIS", angka penutup = **Kembalian** bila ada, selain itu **Total dibayar**; rincian bergaris rambut per metode dengan "Uang diterima" tepat di bawah Tunai. Struk dan teks WA memuat semua bagian. Urutan metode selalu Tunai, QRIS, Transfer, Kartu.

### Navigasi
- **Sidebar:** lembar folio, garis kanan, logo huruf "K" dalam kotak tinta biru 36px, item 44px sudut 6px; aktif = basuhan biru + tinta biru tebal, ikon stroke 2.3 (diam 1.8).
- **Navigasi bawah HP:** 62px, label 12px di bawah ikon, aktif = tinta biru tebal + garis atas 3px tinta biru.
- **Jumlah Open Bill:** item Open Bill menampilkan jumlah bill tersimpan bila ada: di sidebar penuh angka 13px tinta pudar rata kanan; di sidebar ciut dan navigasi bawah badge netral 18px (lembar folio, garis rambut, 12px/600 tinta hitam, sudut 4px) di pojok ikon. Bukan alarm: tanpa warna status. `aria-label` "Open Bill, N tersimpan".
- **Bar atas:** 64px, nama toko 16px bold + alamat 13px, satu indikator sync berlabel (Offline kuning / N belum terkirim biru / Tersinkron dengan ikon hijau), sakelar tema 44px, inisial pengguna 40px tinta biru.

### Fokus dan Dialog
Fokus global: outline 2px tinta biru, offset 2px. Input besar mengganti outline dengan border tinta biru; dialog memakai fokus border-only tanpa halo `ring-3`. Semua dialog dan lembar mengunci fokus (`useFocusTrap`, bertumpuk: hanya yang teratas yang mengunci), fokus awal jatuh ke pilihan aman, lalu kembali ke pembuka. Pengecualian: setelah pembayaran selesai (layar Lunas ditutup lewat "Transaksi baru", Enter, Esc, atau ketikan pembeli berikutnya), fokus berpindah ke kolom pencarian, bukan ke tombol pembuka. Header dialog tanpa ikon dekoratif biru atau ikon dalam tile; meta minimal 13px dan ikon peringatan netral kecuali aksi destruktif.

Dialog **Scan Barcode** sengaja menempel di atas (`items-start`, `pt-[4dvh]`) alih-alih di tengah seperti dialog lain: umpan balik pemindaian (berhasil/gagal) muncul dan hilang di bawah form, jadi dengan jangkar atas header dialog tidak melompat-lompat saat umpan balik berubah.

Dialog dan lembar mengunci scroll halaman hanya lewat `lockBodyScroll()` (`src/lib/scroll-lock.ts`, dihitung bertumpuk): jangan menulis `document.body.style.overflow` langsung, karena lembar yang ditutup tidak berurutan (mis. lembar Pesanan sebelum modal Open Bill) akan mengembalikan nilai "hidden" yang basi.

### Toast Urungkan
Bar tinta hitam di bawah (di atas bar bayar HP). Toast biasa hilang setelah 3,2 detik; toast dengan **Urungkan** memberi jendela 8 detik dengan garis sisa waktu 3px di dasar toast yang memendek. Hitungan berhenti selama toast disorot, difokus, atau ditekan (sentuhan), jadi ketukan terlambat tidak jatuh tepat saat toast menghilang. Reduced motion: garis memendek per detik, bukan halus. Bila pemulihan sudah tidak sah, toast dan tombolnya hilang, bukan klik mati.

### Pemberitahuan Versi Baru (PWA)
Bar tinta hitam yang sama dengan Toast, tetapi menetap sampai ditindak: ikon `RefreshCw`, "Versi baru tersedia", tombol **Muat ulang** (latar `background/15`, 44px) dan ikon tutup 44px ("Nanti saja", muncul lagi setelah 1 jam). Posisi: HP di atas bar bayar seperti Toast; ≥768px di pojok kiri bawah area konten (sesudah sidebar) agar tidak menutup panel Pesanan. Tidak pernah memuat ulang sendiri, dan disembunyikan selama ada dialog/lembar terbuka (sheet Pembayaran, dll.) atau keranjang Kasir masih berisi; muncul sendiri begitu kasir senggang. "Siap dipakai tanpa internet" hanya tampil sekali per perangkat, 4 detik, tanpa tombol.

### Verifikasi Keamanan (Turnstile)
Hanya di Daftar dan Lupa sandi, tepat di atas tombol kirim, tanpa bingkai tambahan (widget Cloudflare `size: flexible`, `compact` bila wadah <300px; tema mengikuti kelas `dark`, bahasa `id`). Selama token belum ada, tombol kirim nonaktif (`cursor-not-allowed`, opasitas 70%) dan di bawah widget ada teks bantuan 13px tinta pudar, bukan galat ("Selesaikan verifikasi keamanan di atas untuk melanjutkan."). Galat 422 `cf_turnstile_token` dari server tampil inline 13px merah di bawah widget; widget di-reset setiap kali submit gagal. Bila skrip tidak bisa dimuat (offline/diblokir): kotak kuning waspada 13px dengan penjelasan dan tombol teks "Coba muat lagi" 44px. Site key kosong = tidak ada apa pun yang dirender.

### Struk Cetak
`window.print` dengan CSS khusus: halaman 80mm (atau 58mm), margin 4mm, hitam di atas putih, 11px, pemisah garis putus-putus; semua selain `.print-receipt` disembunyikan.

## Do's and Don'ts

### Do:
- **Do** memisahkan baris, sel, dan panel dengan garis buku kas 1px (#c5d9c9).
- **Do** menulis setiap nominal dengan angka tabular, dan harga produk dengan tinta biru (#2563eb).
- **Do** menutup angka final (total pesanan, kembalian, total dibayar) dengan garis dua, dan menggambarnya sekali hanya saat transaksi lunas.
- **Do** membuat setiap target sentuh minimal 44px dan setiap aksi bayar 56px.
- **Do** memakai sudut 6px untuk kontrol, 8px untuk dialog, dan 10px untuk sudut atas lembar bawah.
- **Do** memakai versi gelap warna status untuk teks dan memberi setiap status label teks, bukan hanya warna.
- **Do** membalik tinta di mode gelap: biru terang (#60a5fa) dengan teks gelap (#0f172a).

### Don't:
- **Don't** memakai bayangan dekoratif atau glow pada kartu, tombol, atau sel; bayangan hanya untuk overlay yang melayang tanpa scrim.
- **Don't** menaruh ikon di dalam kotak atau lingkaran berwarna tint.
- **Don't** memakai kartu `rounded-2xl` (16px) atau sudut di atas 10px.
- **Don't** memakai emoji sebagai ikon; ikon dari lucide, stroke 1.8–2.4.
- **Don't** mengenakan kostum kertas bergaris (garis horizontal berulang di latar, tekstur kertas, margin merah); dunia ini meminjam struktur buku kas, bukan gambarnya.
- **Don't** memberi garis dua pada subtotal, harga satuan, atau saran nominal.
- **Don't** memakai tinta biru untuk teks biasa atau hiasan; biru berarti harga, pilihan, aksi, atau identitas.
