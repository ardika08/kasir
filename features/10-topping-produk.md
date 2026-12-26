# Topping / Pilihan Produk

Produk bisa punya grup pilihan (mis. "Level Pedas" wajib pilih 1, "Topping" opsional maks 3). Tiap opsi punya harga tambahan (boleh Rp0) dan status tersedia/habis. Grup dibuat sekali per toko lalu ditempel ke banyak produk. Pilihan ikut tercatat di kasir, open bill, struk/riwayat, sinkron offline, katalog publik WA Order, dan pesan WhatsApp.

> Dokumen ini adalah **kontrak API final** untuk tim frontend (tahap 2). Semua contoh JSON diambil dari respons implementasi backend (`backend/`), id disingkat agar mudah dibaca.

## Spesifikasi

### Tujuan
Memungkinkan UMKM kuliner/minuman menjual satu produk dengan variasi (level gula, level pedas, extra shot, boba, dll.) tanpa membuat produk duplikat, dengan harga tambahan yang otomatis masuk ke total, diskon, struk, laporan, dan pesanan WA.

### Selesai bila
- Pemilik/admin/gudang bisa membuat grup pilihan per toko beserta opsinya (nama, harga tambahan, tersedia/habis, urutan) dan menempelkannya ke banyak produk.
- Tiap grup punya `min_select` dan `max_select` (`0 ≤ min ≤ max`, `max ≥ 1`); grup wajib = `min_select ≥ 1`.
- Kasir memilih opsi saat menambah produk ke keranjang; harga item = harga dasar + jumlah harga opsi; diskon item berlaku atas harga efektif.
- Kasir bisa menandai opsi "Habis" saat jualan (dan menandai tersedia lagi).
- Struk, riwayat transaksi, open bill, dan pesanan WA menampilkan opsi di bawah nama item.
- Transaksi offline dengan opsi tetap tersinkron walau opsi/grup sudah dihapus atau ditandai habis setelahnya.
- Produk tanpa grup bekerja persis seperti sebelumnya; payload lama tanpa `modifiers` tetap valid.
- Stok opsi tidak dilacak; stok produk utama tetap berkurang sesuai qty.

### Aturan inti
- **Grup dipakai ulang**: relasi many-to-many grup ↔ produk (tabel `product_modifier_groups`, urutan per produk lewat `sort_order` pivot).
- **Batas**: maks **20 grup per produk**, maks **30 opsi per grup** (konstanta `ModifierGroup::MAX_GROUPS_PER_PRODUCT` dan `MAX_OPTIONS_PER_GROUP`). Satu item maks 30 pilihan.
- Nama grup unik per toko (tanpa beda huruf besar/kecil). Nama grup yang sudah dihapus boleh dipakai lagi. Nama opsi unik dalam satu grup.
- `max_select` **boleh** lebih besar dari jumlah opsi saat disimpan; saat checkout online batas efektifnya `min(max_select, jumlah opsi)`.
- **Batas `min_select`**: `min_select` ≤ `max_select`. Via REST, bila `options` dikirim, `min_select` tidak boleh melebihi jumlah opsi (422: 'Minimal pilihan (X) tidak boleh lebih dari jumlah opsi (Y).'). Sync push tidak menolak. Saat transaksi ketat, opsi tersedia < `min_select` → item ditolak 'Pilihan "<grup>" untuk <produk> sedang tidak tersedia.'
- **Touch grup**: Setiap perubahan keanggotaan produk sebuah grup (REST, sync push `product_ids`, atau `modifier_group_ids` produk) memperbarui `updated_at` grup sehingga terkirim lagi di `/sync/pull` incremental. Toggle tersedia/habis opsi juga memperbarui grup.
- **Kontrak harga**: `unit_price` yang dikirim klien pada item transaksi/open bill = **harga DASAR** per unit (tanpa opsi). Server menghitung `unit_price` tersimpan = harga dasar + `modifiers_total`. Jangan pernah mengirim harga yang sudah termasuk opsi (akan terhitung ganda).
- Snapshot opsi per item: `[{group_id, group_name, option_id, option_name, price}]` disimpan di item (JSON) bersama `modifiers_total` dan `base_unit_price`. Laporan omzet/top produk tidak berubah karena `unit_price`, `gross_amount`, dan `subtotal` sudah memuat harga opsi.
- Pembulatan Rupiah sama seperti sebelumnya: `gross = round(qty × (harga dasar + modifiers_total))`.

### Mode validasi
| Jalur | Kepemilikan toko | Opsi harus tertempel ke produk | min/max | Opsi habis | Nama & harga opsi |
|---|---|---|---|---|---|
| `POST /transactions`, `POST/PUT /open-bills` (online) | ✅ | ✅ | ✅ ditolak | ✅ ditolak | **server** |
| `POST /catalog/{slug}/orders` (publik) | ✅ | ✅ | ✅ ditolak | ✅ ditolak | **server** (harga klien diabaikan) |
| `POST /sync/push` (`transactions`, `open_bills`) | ✅ (termasuk opsi/grup yang sudah dihapus) | ❌ | ❌ tidak menolak | ❌ tidak menolak | **klien** (fallback server bila tidak dikirim) |

Untuk sinkron offline, data di perangkat adalah sumber kebenaran (konsisten dengan perlakuan `unit_price`). Hanya id opsi yang tidak dikenal di toko itu (atau milik toko lain) yang ditolak (422).

## Sub-fitur: Kelola Grup Pilihan

Membuat, mengubah, menghapus grup pilihan beserta opsinya dan menempelkannya ke produk.

### Tujuan
Pemilik/admin/gudang mengelola master data pilihan sekali per toko, lalu memakainya di banyak produk.

### Selesai bila
- CRUD grup tersedia untuk peran katalog (owner, admin, warehouse); kasir hanya bisa membaca dan menandai opsi habis/tersedia.
- Opsi disinkron penuh saat simpan grup: opsi yang tidak dikirim dihapus (soft delete).
- Grup/opsi/produk toko lain tidak pernah terlihat atau bisa dipakai (404/422).
- Menghapus grup melepasnya dari semua produk; transaksi lama tetap menyimpan snapshot.

### API

Semua endpoint di bawah prefix `/api`, butuh token (`auth:sanctum`) dan mengikuti isolasi toko.

| Metode | Endpoint | Peran |
|---|---|---|
| GET | `/modifier-groups` | owner, admin, cashier, warehouse |
| POST | `/modifier-groups` | owner, admin, warehouse |
| PATCH/PUT | `/modifier-groups/{group}` | owner, admin, warehouse |
| DELETE | `/modifier-groups/{group}` | owner, admin, warehouse |
| PATCH | `/modifier-options/{option}/availability` | owner, admin, cashier, warehouse |

#### `GET /modifier-groups`
Grup aktif toko (urut `sort_order`, lalu nama) + opsi aktif (urut `sort_order`) + `product_ids`.

```json
{
  "data": [
    {
      "id": "d0000000-…-0001",
      "store_id": "a0000000-…-0000",
      "name": "Level Gula",
      "min_select": 1,
      "max_select": 1,
      "sort_order": 1,
      "is_sample": false,
      "options": [
        {
          "id": "e0000000-…-0001",
          "modifier_group_id": "d0000000-…-0001",
          "name": "Normal",
          "price": 0,
          "is_available": true,
          "sort_order": 1,
          "updated_at": "2026-12-26T03:20:45+00:00"
        },
        {
          "id": "e0000000-…-0002",
          "modifier_group_id": "d0000000-…-0001",
          "name": "Less Sugar",
          "price": 0,
          "is_available": true,
          "sort_order": 2,
          "updated_at": "2026-12-26T03:20:45+00:00"
        }
      ],
      "product_ids": ["c0000000-…-0001"],
      "created_at": "2026-12-26T03:20:45+00:00",
      "updated_at": "2026-12-26T03:20:45+00:00",
      "deleted_at": null
    }
  ],
  "meta": { "count": 1 }
}
```

#### `POST /modifier-groups` (201) dan `PATCH /modifier-groups/{group}` (200)
Respons: satu objek grup seperti di atas dalam `data`.

```json
{
  "name": "Extra",
  "min_select": 0,
  "max_select": 2,
  "sort_order": 2,
  "options": [
    { "id": "e0000000-…-0003", "name": "Extra Shot", "price": 5000, "is_available": true, "sort_order": 1 },
    { "name": "Boba", "price": 4000 }
  ],
  "product_ids": ["c0000000-…-0001"]
}
```

| Field | Aturan |
|---|---|
| `name` | wajib saat create, ≤ 80 karakter, unik per toko (pesan: "Nama grup pilihan sudah digunakan.") |
| `min_select` | opsional, integer 0–30, default 0; tidak boleh > `max_select`; bila `options` dikirim, tidak boleh > jumlah opsi ("Minimal pilihan (X) tidak boleh lebih dari jumlah opsi (Y).") |
| `max_select` | opsional, integer 1–30, default 1 |
| `sort_order` | opsional, integer ≥ 0; default urutan terakhir saat create |
| `options` | opsional; bila **dikirim**, daftar opsi disinkron penuh (yang tidak dikirim → dihapus). Bila **absen** saat PATCH, opsi tidak diubah. Maks 30. |
| `options[].id` | opsional (uuid). Id yang ada di grup → diperbarui; id baru → dibuat dengan id itu (berguna untuk id buatan klien); id milik grup/toko lain → 422 `options.N.id`. |
| `options[].name` | wajib, ≤ 80, unik dalam grup |
| `options[].price` | opsional, ≥ 0, default 0 |
| `options[].is_available` | opsional, default `true` untuk opsi baru (opsi lama tidak berubah bila tidak dikirim) |
| `options[].sort_order` | opsional; default posisi di array (1..n) |
| `product_ids` | opsional. Bila dikirim (termasuk `[]`), daftar produk yang memakai grup disamakan. Produk baru ditaruh paling akhir di urutan grup produk tsb. Semua id harus produk toko ini (422 `product_ids`). |

#### `DELETE /modifier-groups/{group}`
Soft delete grup + opsinya, lepas dari semua produk (produk ikut ter-`touch` agar tersinkron).

```json
{ "data": { "id": "d0000000-…-0002", "status": "deleted" } }
```

#### `PATCH /modifier-options/{option}/availability`
```json
{ "is_available": false }
```
Respons (200): objek opsi (`id`, `modifier_group_id`, `name`, `price`, `is_available`, `sort_order`, `updated_at`). Perubahan opsi ikut memperbarui `updated_at` grup sehingga `/sync/pull` mengirim ulang grupnya.

### Produk
- `ProductResource` (GET/POST/PATCH `/products`, `/products/search`, `/sync/pull`) memuat `modifier_group_ids`: array id grup yang tertempel, **urut sesuai urutan di produk**.
- `POST /products` dan `PATCH/PUT/POST /products/{id}` menerima `modifier_group_ids[]` opsional:
  - absen atau `null` → tidak diubah; `[]` → lepas semua; array → disamakan dan urutannya dipakai.
  - maks 20, tidak boleh duplikat, semua harus grup aktif milik toko ini (422 `modifier_group_ids`: "Grup pilihan tidak ditemukan pada toko ini.").
  - Catatan multipart (unggah foto): array kosong tidak bisa dikirim lewat FormData; untuk melepas semua grup gunakan request JSON.

## Sub-fitur: Pilihan di Kasir & Open Bill

Memilih opsi per item di keranjang, termasuk open bill, lalu tersimpan sebagai snapshot di transaksi.

### Tujuan
Kasir mencatat variasi pesanan dengan harga benar dan tervalidasi, online maupun offline.

### Selesai bila
- Item `POST /transactions`, `POST /open-bills`, `PUT/PATCH /open-bills/{id}` menerima `modifiers` opsional.
- Open bill yang diselesaikan (`POST /open-bills/{id}/complete`) membawa snapshot opsi dari item open bill ke transaksi (endpoint ini tidak menerima item).
- Respons item transaksi/open bill memuat `base_unit_price`, `modifiers` (selalu array, `[]` bila tanpa opsi), dan `modifiers_total`.
- **Edit open bill**: Saat open bill diedit (REST maupun sync), baris yang sama dengan baris lama (produk + kumpulan option_id sama, urutan bebas, qty boleh beda) memakai snapshot lama (`modifiers`, `modifiers_total`, `base_unit_price`) tanpa validasi ulang. `unit_price` klien tetap diutamakan bila dikirim. Baris baru/berubah divalidasi penuh (ketat di REST, longgar di sync).

### Request item
```json
{
  "items": [
    {
      "product_id": "c0000000-…-0001",
      "qty": 2,
      "unit_price": 18000,
      "discount": { "type": "percent", "value": 10 },
      "modifiers": [
        { "option_id": "e0000000-…-0002", "group_id": "d0000000-…-0001" },
        { "option_id": "e0000000-…-0003", "group_id": "d0000000-…-0002", "option_name": "Extra Shot", "group_name": "Extra", "price": 5000 }
      ]
    }
  ],
  "payments": [{ "method": "cash", "amount": 41400 }]
}
```

| Field `modifiers[]` | Aturan |
|---|---|
| `option_id` | wajib, uuid |
| `group_id` | wajib, uuid; harus grup pemilik opsi (422 `items.N.modifiers.M.group_id`) |
| `option_name`, `group_name` | opsional, ≤ 80 — **hanya dipakai pada sinkron offline** (snapshot dari perangkat) |
| `price` | opsional, ≥ 0 — **hanya dipakai pada sinkron offline**; online selalu harga server |
| array | maks 30 entri; opsi yang sama tidak boleh dua kali |

`unit_price` opsional = harga **dasar** (default harga produk di server).

### Respons item (`TransactionItemResource` / `OpenBillItemResource`)
```json
{
  "id": "…",
  "product_id": "c0000000-…-0001",
  "product_name": "Kopi Susu Gula Aren",
  "sku": "KOP-001",
  "unit_name": null,
  "qty": 2,
  "unit_price": 23000,
  "gross_amount": 46000,
  "discount_type": null,
  "discount_value": null,
  "discount_amount": 0,
  "subtotal": 46000,
  "base_unit_price": 18000,
  "modifiers": [
    { "group_id": "d0000000-…-0001", "group_name": "Level Gula", "option_id": "e0000000-…-0002", "option_name": "Less Sugar", "price": 0 },
    { "group_id": "d0000000-…-0002", "group_name": "Extra", "option_id": "e0000000-…-0003", "option_name": "Extra Shot", "price": 5000 }
  ],
  "modifiers_total": 5000
}
```
- Online: snapshot diurutkan sesuai urutan grup di produk lalu urutan opsi di grup. Offline: urutan dari perangkat dipertahankan.
- Item lama (sebelum fitur ini) memiliki `base_unit_price: null`, `modifiers: []`, `modifiers_total: 0`.

### Pesan galat checkout online (422)
| Kondisi | Key | Pesan |
|---|---|---|
| Grup wajib tidak dipilih | `items.N.modifiers` | `Pilih minimal 1 untuk "Level Gula".` |
| Grup wajib tetapi semua opsinya habis | `items.N.modifiers` | `Pilihan "Level Gula" untuk Kopi Susu sedang tidak tersedia.` |
| Melebihi maksimal | `items.N.modifiers` | `Maksimal 2 pilihan untuk "Extra".` |
| Opsi habis | `items.N.modifiers.M.option_id` | `Pilihan "Keju" sedang habis.` |
| Opsi bukan milik produk/toko | `items.N.modifiers.M.option_id` | `Pilihan tidak tersedia untuk produk Kopi Susu.` |
| Opsi ganda | `items.N.modifiers.M.option_id` | `Pilihan yang sama tidak boleh dipilih dua kali.` |
| Produk tanpa grup diberi pilihan | `items.N.modifiers` | `Produk Es Teh tidak memiliki pilihan.` |

Contoh:
```json
{ "message": "Pilih minimal 1 untuk \"Level Gula\".", "errors": { "items.0.modifiers": ["Pilih minimal 1 untuk \"Level Gula\"."] } }
```

## Sub-fitur: Struk & Riwayat

Opsi tampil di bawah item pada struk dan detail riwayat.

### Tujuan
Pelanggan dan kasir melihat variasi pesanan yang dibayar.

### Selesai bila
- `GET /transactions/{id}` dan `GET /open-bills/{id}` memuat snapshot opsi per item (format respons item di atas).
- `GET /transactions/{id}/receipt` → `data.items[]` memuat `base_unit_price`, `modifiers`, `modifiers_total`, dan `modifiers_label` (teks siap cetak; harga hanya ditampilkan bila > Rp0). `data.text` mencetak baris `  + …` di bawah nama produk.

```json
{
  "product_name": "Kopi Susu Gula Aren",
  "qty": 2,
  "unit_price": 23000,
  "gross_amount": 46000,
  "subtotal": 46000,
  "base_unit_price": 18000,
  "modifiers": [ { "group_id": "…", "group_name": "Level Gula", "option_id": "…", "option_name": "Less Sugar", "price": 0 }, { "group_id": "…", "group_name": "Extra", "option_id": "…", "option_name": "Extra Shot", "price": 5000 } ],
  "modifiers_total": 5000,
  "modifiers_label": "Less Sugar, Extra Shot (Rp5.000)"
}
```
Potongan `data.text`:
```
Kopi Susu Gula Aren
  + Less Sugar, Extra Shot (Rp5.000)
2 x Rp23.000 = Rp46.000
```
- Ekspor CSV laporan (`/reports/export`) hanya berisi ringkasan agregat tanpa baris per item, jadi tidak ada kolom pilihan yang ditambahkan.

## Sub-fitur: Sinkron Offline

Grup pilihan ikut ditarik ke perangkat, dan transaksi offline dengan opsi tersinkron.

### Tujuan
Kasir bisa menjual produk berpilihan tanpa internet dan datanya tetap konsisten saat online.

### Selesai bila
- `/sync/pull` mengirim `modifier_groups` dan `deleted_modifier_groups` untuk **semua peran** (kasir butuh untuk transaksi offline).
- `/sync/push` menerima `modifier_groups` dan `deleted_modifier_groups` hanya dari peran katalog (owner, admin, warehouse); kasir → 403 "Peran Anda tidak memiliki izin untuk sinkronisasi data grup pilihan."
- Payload produk di push/pull membawa `modifier_group_ids`.
- Push transaksi/open bill dengan opsi idempoten seperti sebelumnya.

### `GET /sync/pull`
Grup diurutkan bersama jenis data lain dengan kursor `updated_at|id` yang sama. Grup terhapus tetap dikirim (dengan `deleted_at`, `options: []`, `product_ids: []`) dan id-nya juga tercantum di `deleted_modifier_groups` → perangkat harus menghapus grup tsb.

```json
{
  "data": {
    "categories": [],
    "units": [],
    "suppliers": [],
    "products": [
      { "id": "c0000000-…-0001", "name": "Kopi Susu Gula Aren", "price": 18000, "modifier_group_ids": ["d0000000-…-0001", "d0000000-…-0002"], "…": "…" }
    ],
    "modifier_groups": [
      { "id": "d0000000-…-0001", "name": "Level Gula", "min_select": 1, "max_select": 1, "sort_order": 1, "is_sample": false, "options": [ { "id": "e0000000-…-0001", "modifier_group_id": "d0000000-…-0001", "name": "Normal", "price": 0, "is_available": true, "sort_order": 1, "updated_at": "…" } ], "product_ids": ["c0000000-…-0001"], "created_at": "…", "updated_at": "…", "deleted_at": null },
      { "id": "d0000000-…-0009", "name": "Topping Lama", "options": [], "product_ids": [], "deleted_at": "2026-12-26T04:00:00+00:00", "…": "…" }
    ],
    "deleted_modifier_groups": ["d0000000-…-0009"],
    "stock_movements": [],
    "open_bills": [],
    "transactions": []
  },
  "meta": {
    "next_cursor": "2026-12-26T04:00:00.000000+00:00|d0000000-…-0009",
    "has_more": false,
    "counts": { "categories": 0, "units": 0, "suppliers": 0, "products": 1, "modifier_groups": 2, "stock_movements": 0, "open_bills": 0, "transactions": 0 },
    "…": "…"
  }
}
```
Kapan grup/produk dikirim ulang: perubahan grup, perubahan/penandaan habis opsi (grup ter-`touch`), tempel/lepas produk (produk dan grup ter-`touch`), hapus grup (produk yang terlepas ter-`touch`).

### `POST /sync/push` — master data (peran katalog)
```json
{
  "modifier_groups": [
    {
      "id": "d0000000-…-0005",
      "name": "Ukuran",
      "min_select": 1,
      "max_select": 1,
      "sort_order": 3,
      "options": [ { "id": "e0000000-…-0010", "name": "Besar", "price": 3000, "is_available": true, "sort_order": 1 } ],
      "product_ids": ["c0000000-…-0002"]
    }
  ],
  "products": [
    { "id": "c0000000-…-0002", "name": "Es Teh Manis", "price": 8000, "modifier_group_ids": ["d0000000-…-0005"] }
  ],
  "deleted_modifier_groups": ["d0000000-…-0009"]
}
```
- `modifier_groups[].id` dan `options[].id` **wajib** (uuid buatan perangkat). Aturan field lain sama dengan REST. Id grup milik toko lain → 422 `modifier_groups.N.id` "ID grup pilihan sudah digunakan."
- **Aturan deteksi upsert khusus urutan**: payload `modifier_groups[]` dianggap khusus urutan **hanya bila** tidak membawa key `name`, `options`, `min_select`, `max_select`, `product_ids`, maupun `is_sample` (praktisnya hanya `id` dan `sort_order`). Kehadiran salah satu key itu — termasuk `is_sample` — membuat payload diperlakukan sebagai **upsert penuh**; grup baru tetap butuh `name` (422 `modifier_groups.N.name` "Nama grup pilihan wajib diisi.").
- `modifier_groups[].name`: opsional hanya untuk **upsert khusus urutan** (payload hanya `id` dan `sort_order`, tanpa `name`, `options`, `min_select`, `max_select`, `product_ids`, `is_sample`). Untuk upsert penuh grup baru, `name` tetap wajib (422 `modifier_groups.N.name` "Nama grup pilihan wajib diisi.").
- **Upsert khusus urutan** (`id` + `sort_order` saja): hanya memperbarui `sort_order` grup yang masih aktif; `name`, opsi, min/max, dan keanggotaan produk tidak disentuh. Bila grup tidak ada atau sudah dihapus di server → tidak dibuat/dipulihkan, respons `status: "missing"` (klien membuang item urutan dari antrean, bukan dianggap gagal).
- Urutan proses di server: grup (tanpa `product_ids`) → produk (dengan `modifier_group_ids`) → `product_ids` grup → transaksi → penghapusan. Jadi grup dan produk baru boleh saling menunjuk dalam satu push.
- `options` dikirim = sinkron penuh opsi; absen = opsi tidak diubah. `product_ids` absen = tidak diubah.
- `products[].modifier_group_ids`: absen/null = tidak diubah. Id grup milik toko ini yang sudah dihapus di server **dilewati** (bukan ditolak) agar antrean tidak macet; id asing → 422 `products.N.modifier_group_ids`.
- Grup yang dihapus lalu di-push lagi dengan id yang sama lewat **upsert penuh** akan dipulihkan (pola sama dengan supplier). Upsert khusus urutan tidak memulihkannya.
- **Produk terhapus**: Pada sync push, `product_ids` grup yang menunjuk produk toko sendiri yang sudah dihapus dilewati tanpa error (relasi lama tidak diubah); id bukan milik toko → 422. REST tetap menolak produk terhapus.
- Respons: `data.modifier_groups[] = {id, status}` dengan status `created` | `updated` | `existing` (tidak ada perubahan) | `missing` (khusus upsert urutan untuk grup yang tidak ada/terhapus); `data.deleted_modifier_groups[] = {id, status}` dengan status `deleted` | `existing` (sudah terhapus) | `missing`.

### `POST /sync/push` — transaksi & open bill offline (peran transaksi)
`transactions.*.items.*.modifiers` dan `open_bills.*.items.*.modifiers` memakai format item yang sama. **Kirim snapshot lengkap** (`option_name`, `group_name`, `price`) seperti yang tercetak di perangkat.

```json
{
  "transactions": [
    {
      "id": "f0000000-…-0001",
      "occurred_at": "2026-12-26T02:00:00+07:00",
      "items": [
        {
          "product_id": "c0000000-…-0001",
          "qty": 2,
          "unit_price": 18000,
          "modifiers": [
            { "option_id": "e0000000-…-0004", "group_id": "d0000000-…-0002", "option_name": "Boba", "group_name": "Extra", "price": 4000 }
          ]
        }
      ],
      "payments": [{ "method": "cash", "amount": 44000 }]
    }
  ]
}
```
- Diterima walau opsi/grup sudah dihapus, opsi ditandai habis, atau min/max tidak terpenuhi.
- `price` tidak dikirim → harga opsi server; `option_name`/`group_name` tidak dikirim → nama server.
- Ditolak (422 `transactions.N.items.M.modifiers.K.option_id`: "Pilihan produk tidak ditemukan pada toko ini.") bila id opsi tidak pernah ada di toko ini.
- Idempotensi tetap: transaksi dengan `id` sama → `existing`. Open bill dibandingkan termasuk daftar `option_id` per item; perubahan opsi → `updated`.
- **Klien lama**: Di sync push, item tanpa key `modifiers` dianggap klien lama: snapshot opsi baris lama pertama dengan product_id sama dipertahankan. `modifiers: []` = tanpa opsi. Klien baru WAJIB selalu mengirim key `modifiers`.

## Sub-fitur: Katalog Publik & WA Order

Pembeli memilih opsi di katalog publik; pesanan menyimpan snapshot dan pesan WhatsApp menampilkannya.

### Tujuan
Pesanan WA berisi variasi yang jelas dengan harga yang ditentukan server.

### Selesai bila
- `GET /catalog/{slug}` menyertakan `modifier_groups` per produk (hanya field publik).
- `POST /catalog/{slug}/orders` menerima `modifiers: [{option_id}]`, harga & nama selalu dari server, min/max dan status habis divalidasi ketat.
- Konversi pesanan → transaksi membawa snapshot opsi.
- Pesan WhatsApp menampilkan opsi di bawah item.

### `GET /catalog/{slug}`
`modifier_groups[].sort_order` = urutan grup **pada produk itu** (pivot). Opsi habis tetap dikirim dengan `is_available: false` agar bisa ditampilkan non-aktif.

```json
{
  "id": "c0000000-…-0001",
  "name": "Kopi Susu Gula Aren",
  "sku": "KOP-001",
  "price": 18000,
  "available": true,
  "unit_name": "Pieces",
  "unit_abbreviation": "pcs",
  "image_url": null,
  "description": null,
  "is_featured": false,
  "sort_order": 0,
  "modifier_groups": [
    {
      "id": "d0000000-…-0001",
      "name": "Level Gula",
      "min_select": 1,
      "max_select": 1,
      "sort_order": 1,
      "options": [
        { "id": "e0000000-…-0001", "name": "Normal", "price": 0, "is_available": true, "sort_order": 1 },
        { "id": "e0000000-…-0002", "name": "Less Sugar", "price": 0, "is_available": true, "sort_order": 2 }
      ]
    },
    {
      "id": "d0000000-…-0002",
      "name": "Extra",
      "min_select": 0,
      "max_select": 2,
      "sort_order": 2,
      "options": [
        { "id": "e0000000-…-0003", "name": "Extra Shot", "price": 5000, "is_available": true, "sort_order": 1 },
        { "id": "e0000000-…-0004", "name": "Boba", "price": 4000, "is_available": true, "sort_order": 2 }
      ]
    }
  ]
}
```

### `POST /catalog/{slug}/orders`
```json
{
  "buyer_name": "Bu Sari",
  "buyer_phone": "081234567890",
  "items": [
    {
      "product_id": "c0000000-…-0001",
      "qty": 1,
      "modifiers": [ { "option_id": "e0000000-…-0001" }, { "option_id": "e0000000-…-0004" } ]
    },
    {
      "product_id": "c0000000-…-0001",
      "qty": 1,
      "modifiers": [ { "option_id": "e0000000-…-0002" } ]
    }
  ]
}
```
- `modifiers[]` hanya `option_id` (wajib, uuid); field lain diabaikan. Maks 30.
- Produk yang sama **boleh** muncul di beberapa baris asal kombinasi pilihannya berbeda. Baris dengan produk + pilihan yang sama persis → 422 `items.N.product_id` "Produk tidak boleh dipilih lebih dari sekali." (perilaku lama untuk produk tanpa pilihan tetap).
- Stok dicek terhadap total qty produk di semua baris.
- Galat validasi pilihan sama dengan checkout online (key `items.N.modifiers…`).

Respons item pesanan (`OrderItemResource`). `price` = harga **efektif** per unit (harga dasar + opsi), `subtotal = round(price × qty)`:
```json
{
  "id": "…",
  "product_id": "c0000000-…-0001",
  "name": "Kopi Susu Gula Aren",
  "sku": "KOP-001",
  "unit": "pcs",
  "image_url": null,
  "price": 22000,
  "qty": 1,
  "subtotal": 22000,
  "base_unit_price": 18000,
  "modifiers": [
    { "group_id": "d0000000-…-0001", "group_name": "Level Gula", "option_id": "e0000000-…-0001", "option_name": "Normal", "price": 0 },
    { "group_id": "d0000000-…-0002", "group_name": "Extra", "option_id": "e0000000-…-0004", "option_name": "Boba", "price": 4000 }
  ],
  "modifiers_total": 4000
}
```
`GET /orders` dan `GET /orders/{id}` (staf) memakai format item yang sama.

### Konversi pesanan & pesan WhatsApp
- Konversi pesanan → transaksi (lewat `/sync/push` dengan `transactions[].order_id`, `OrderConversionService`) menyalin `base_unit_price`, `modifiers`, `modifiers_total`; `unit_price` transaksi = `price` pesanan.
- `OrderWhatsAppMessageService` menambahkan baris opsi di bawah item (format baris item lama dipertahankan):
```
- Kopi Susu x2 — Rp42.000
   + Less Sugar, Extra Shot (Rp3.000)
*Total: Rp42.000*
```

## UI (Frontend, tahap 2)

Implementasi di `src/`. Prinsip: produk tanpa grup bekerja persis seperti sebelumnya (satu ketuk → masuk keranjang); hanya produk bergrup yang membuka panel.

### Panel "Pilih Topping" (`src/components/pos/ModifierPicker.tsx`)
- **Tata letak**: popover menempel ke kartu produk di layar ≥ 768px (tanpa scrim, bayangan overlay `0 12px 32px -12px`); bila tidak muat utuh di bawah/atas kartu, panel bergeser naik menutupi kartu agar seluruhnya terlihat. Di HP: lembar bawah (radius atas 10px, scrim `bg-black/45`, maks 88dvh). Dibuka dari pencarian/scan (tanpa kartu) → dialog tengah. Katalog publik memakai komponen yang sama (`variant="buyer"`).
- **Header**: nama produk + "Harga dasar Rp…". Tombol ikon (kasir saja) untuk mode **Tandai habis/tersedia**.
- **Grup** urut sesuai urutan grup di produk. Judul grup + aturan di kanan: "Wajib · Pilih 1", "Pilih maks N", "Pilih min A, maks B". `max = 1` → radio (`role="radiogroup"`, grup opsional bisa dilepas dengan ketuk ulang); `max > 1` → checkbox, saat batas tercapai opsi lain nonaktif + catatan "Maksimal N dipilih. Lepas satu untuk mengganti."
- **Opsi**: baris ≥ 44px, harga `+Rp3.000` di kanan (kosong bila Rp0); opsi habis abu-abu dengan label "Habis" dan tidak bisa dipilih. Grup wajib pilih-1 tidak dipilih otomatis kecuali hanya satu opsi tersedia.
- **Footer**: stepper qty (mengikuti stok tersisa setelah baris lain produk yang sama, mendukung satuan pecahan kg/liter; qty pengali yang dipotong stok langsung diberi catatan "Stok tersisa …"), rincian "Rp23.000 × 2 pcs", baris "Belum dipilih: Level Gula" (aria-live), tombol utama "Tambah ke Pesanan · Rp…" (total = (dasar + topping) × qty) yang `aria-disabled` sampai grup wajib terpenuhi; menekannya saat belum valid menampilkan pesan galat per grup dan memfokuskan grup pertama yang kurang.
- **Keyboard**: Esc menutup (atau keluar dari mode tandai habis), Enter menambah bila valid, angka 1–9 memilih opsi ke-n di grup yang sedang difokus. Tombol yang ditahan (auto-repeat) tidak memilih/menambah berulang.
- **Scanner USB saat panel terbuka**: ketikan beruntun (jeda antar tombol < 40 ms) dianggap scan dan diabaikan selama 150 ms setelah tombol terakhir: pilihan tidak berubah, Enter tidak menekan tombol utama (tidak ada barang yang ditambahkan), dan tampil petunjuk "Selesaikan pilihan topping dulu. Hasil scan diabaikan." Angka dari kasir diproses dengan tunda ±50 ms agar karakter pertama sebuah scan bisa dibatalkan. Fokus terkunci (`useFocusTrap`), scroll halaman dikunci, `aria-modal="true"` sehingga pintasan F2/F3/F9/? kasir berhenti selama panel terbuka. Pintasan panel tercantum di dialog Pintasan.
- **Tandai habis/tersedia**: hanya online (`PATCH /modifier-options/{id}/availability`); saat offline tampil "Sedang offline. Menandai habis/tersedia perlu internet." Galat server ditampilkan apa adanya (pesan `ApiError`); galat jaringan → "Periksa koneksi". Opsi yang baru ditandai habis otomatis dilepas dari pilihan panel yang sedang terbuka.
- **Validasi** sama dengan server: grup wajib dengan opsi tersedia < `min_select` → "Pilihan "<grup>" untuk <produk> sedang tidak tersedia." Snapshot lama ("Pilihan sebelumnya") ikut dihitung terhadap batas grup; di grup pilih-1, memilih opsi baru menggantikan snapshot lama di grup itu.

### Kasir & keranjang
- Kartu produk bergrup menampilkan "Ada pilihan" dan `aria-haspopup="dialog"`. Status bergrup dihitung sekali per perubahan data (Set id produk yang punya grup sah), kartu di-`memo` dengan `onAdd` stabil; alur panel ada di hook `useModifierPickerFlow`. Pencarian dengan pengali (`24*kopi`), Enter di pencarian, dan scan barcode membuka panel yang sama dengan qty terisi (scanner ditutup dulu).
- Identitas baris keranjang = `productId` + tanda tangan `option_id` terurut (`cartLineKey`). Kombinasi sama digabung, kombinasi berbeda jadi baris baru. Semua aksi baris (qty, hapus, diskon, urungkan) memakai lineKey; badge kartu & cek stok memakai total qty semua baris produk itu.
- Baris menampilkan topping di bawah nama ("Less Sugar, + Extra Shot Rp5.000") dengan tombol **Ubah** yang membuka panel dalam mode ubah ("Simpan Perubahan"). Produk bergrup yang barisnya belum punya pilihan (mis. hanya grup opsional) menampilkan tombol **Pilih topping**. Seluruh baris topping adalah target sentuh ≥ 44px.
- **Gabung baris saat ubah**: bila hasil ubah sama dengan baris lain, qty dipindah ke baris tujuan. Diskon & harga dasar (termasuk harga snapshot Open Bill) baris tujuan dipertahankan; diskon baris yang diubah dilepas. Kasir diberi toast: "<produk> digabung dengan baris yang pilihannya sama; diskon baris yang diubah dilepas, harga mengikuti baris tujuan" (bagian setelah titik koma hanya bila berlaku). Harga per unit di baris dan dialog diskon = harga efektif; `lineGross = round((dasar + topping) × qty)`.
- Keranjang tersimpan di `kasirpro:cart:v2` (migrasi otomatis dari v1). Snapshot topping dipertahankan walau opsinya sudah dihapus/habis; di panel ubah, opsi yang sudah tidak ada tampil di "Pilihan sebelumnya" dan bisa dilepas.
- Payload: item transaksi (antrean sync) dan open bill **selalu** membawa key `modifiers` (`[]` bila tanpa opsi) dengan snapshot lengkap; `unit_price` = harga dasar. Open bill yang dibuka ulang mempertahankan harga dasar snapshot bill (bukan harga katalog terkini) dan mengirimnya kembali sebagai `unit_price`, sehingga total lokal = total server.

### Offline
- Grup disimpan per toko (`kasirpro:modifier-groups:v1`) dan diperbarui dari `/sync/pull` (`modifier_groups`, `deleted_modifier_groups`); produk membawa `modifier_group_ids`. Pemilihan topping dan transaksi berjalan penuh tanpa internet.
- Perangkat selalu melakukan **pull penuh** (tanpa `since`) di awal setiap siklus sinkron, lalu push; perubahan lokal yang masih di antrean dilindungi dari pull.
- Perubahan grup dari perangkat masuk antrean `modifier_group_upsert` / `modifier_group_delete` dan dikirim lewat `/sync/push` secara berurutan (FIFO, satu item per request, tanpa penggabungan); upsert grup yang dibuat sebelum transaksi selalu terkirim lebih dulu dalam siklus yang sama.
- **Naik/turun urutan = upsert urutan saja** (`orderOnly`): payload hanya `id` dan `sort_order`, TANPA `name`, `options`, `product_ids`, `min_select`, `max_select`, `is_sample` → server hanya mengubah `sort_order` grup yang masih ada, tidak menyentuh nama/opsi/keanggotaan, dan tidak menghidupkan grup yang sudah dihapus. Bila salah satu key tersebut ada (termasuk `is_sample`), payload dianggap upsert penuh (grup baru tetap wajib `name`). Respons `missing` (grup sudah dihapus/tidak ada) membuang item urutan dari antrean tanpa dianggap gagal. Selama belum terkirim, pull tetap memperbarui opsi grup itu tetapi mempertahankan urutan lokal (item urutan yang gagal diabaikan).
- **Simpan grup dari pengelola** mengirim `options` lengkap (sinkron penuh), tetapi `is_available` hanya untuk opsi baru atau yang statusnya diubah di editor; opsi lain tanpa `is_available` sehingga server mempertahankan status terkini.
- **Formulir produk** mengirim `modifier_group_ids` hanya bila centang grup diubah; edit harga/stok/nama tanpa menyentuh grup tidak mengirim key itu (server: tidak diubah).
- **Upsert grup gagal (ditolak server)**: transaksi/Open Bill di antrean yang memakai opsi grup itu **ditahan** (tetap pending, tidak dikirim) karena server akan menolak opsi yang belum pernah ada. Penahanan mengikuti FIFO per Open Bill: setelah satu item Open Bill ditahan, semua item sesudahnya untuk bill yang sama (`open_bill_upsert`/`open_bill_delete` dengan `id` sama, atau transaksi dengan `openBillId` sama) ikut ditahan; sebaliknya bila transaksi pembayar bill ditahan, item sesudahnya untuk bill itu ikut ditahan (dialog menampilkan alasan "Menunggu Open Bill X"). Dialog "gagal terkirim" menampilkan bagian "Ditahan, belum dikirim" ("Transaksi/Open Bill ini memakai grup topping X yang gagal disimpan: <alasan>…") dan kartu grup yang gagal menyebut jumlah transaksi/Open Bill yang ditahan. Saat upsert **penuh** grup yang sama berhasil terkirim, item `modifier_group_upsert` gagal yang lebih lama otomatis dihapus sehingga item tertahan dilepas pada siklus berikutnya; bila sudah ada versi grup lebih baru di antrean, tombol "Kirim ulang" versi lama tidak ditampilkan. Menghapus grup yang menahan dari antrean memperingatkan bahwa transaksi/Open Bill yang memakainya akan ditolak server dan penjualannya tidak masuk cloud.

### Kelola grup (`src/components/products/ModifierGroupManagerModal.tsx`)
- Tombol **Grup Topping** di halaman Produk (pemilik/admin/gudang). Daftar grup dengan ringkasan (Wajib/Opsional · aturan · jumlah opsi · jumlah produk · jumlah habis), naik/turun (upsert urutan saja), ubah, hapus (dengan konfirmasi yang menyebut jumlah produk terdampak).
- Editor: nama, sakelar **Wajib dipilih**, maksimal/minimal pilihan, pratinjau aturan seperti tampil di kasir, daftar opsi (nama, `+Rp` harga, tersedia/habis, urutan), dan daftar produk yang memakai grup (dengan pencarian). Validasi klien sama dengan server, termasuk "Nama grup pilihan sudah digunakan.", "Nama opsi dalam satu grup tidak boleh sama.", "Minimal pilihan tidak boleh lebih dari maksimal pilihan.", dan "Minimal pilihan (X) tidak boleh lebih dari jumlah opsi (Y)."; batas 30 opsi per grup dan 20 grup per produk.
- Grup baru ditaruh di **urutan terakhir** (`sort_order` = urutan tertinggi + 1, sama dengan server).
- Pesan galat diperbarui langsung saat isian dibetulkan (setelah percobaan simpan pertama).
- Formulir produk punya bagian **Pilihan / topping** (centang grup; urutan centang = urutan di kasir).

### Struk, riwayat, open bill, WA Order
- Struk thermal 58/80mm (layar bayar & halaman struk): baris per opsi di bawah item, `+ Extra Shot` dengan harga di kanan bila > 0 (`5.000`). Struk teks/WA: `  + Less Sugar, Extra Shot (Rp5.000)` (format label sama dengan server).
- Detail transaksi, daftar Open Bill (ringkasan isi bill), dan detail WA Order menampilkan topping di bawah nama item. Memproses WA Order memakai harga dasar (`base_unit_price` server bila ada, selain itu harga − total pilihan) + snapshot pilihan pesanan.
- Snapshot tanpa `group_id` diabaikan baik saat menghitung total lokal maupun saat dikirim (satu filter `isValidModifier`), sehingga total perangkat = total server.

### Katalog publik
- Kartu produk bergrup menampilkan tombol **Pilih** / **Tambah lagi** (bukan stepper); panel pilihan tampil sebagai lembar bawah (mobile-first). Keranjang publik per kombinasi; baris yang opsinya sudah habis/hilang dipindah ke "tidak tersedia" dengan pesan "Pilihan topping ini sudah habis…".
- Checkout mengirim `modifiers: [{option_id}]` (selalu ada, `[]` bila tanpa opsi). Pratinjau dan pesan WA memakai format server (`   + label` di bawah item).

## Sub-fitur: Data Contoh & Skema

### Selesai bila
- Seeder lokal (`DatabaseSeeder`, hanya local/testing) membuat "Level Gula" (wajib 1: Normal Rp0, Less Sugar Rp0) dan "Extra" (opsional maks 2: Extra Shot Rp5.000, Boba Rp4.000) pada "Kopi Susu Gula Aren", serta "Level Pedas" (wajib 1: Level 1/2/3 Rp0) pada "Ayam Geprek Sambal Ijo". Id tetap (`d0000000-…` grup, `e0000000-…` opsi) sehingga seeder idempoten.
- Factory `ModifierGroupFactory` dan `ModifierOptionFactory` tersedia untuk test.
- Seeder mengisi `catalog_slug` toko demo (`warung-sinar-jaya`) memakai `Store::uniqueCatalogSlug` (seeder berjalan `WithoutModelEvents`, jadi hook `creating` tidak jalan). Idempoten: slug yang sudah ada dipertahankan. Katalog publik demo langsung bisa dibuka di `/katalog/warung-sinar-jaya`.

### Skema
- `modifier_groups`: `id` uuid, `store_id`, `name` (80), `normalized_name` (80, null saat dihapus; unik per toko), `min_select`, `max_select`, `sort_order`, `is_sample`, timestamps, soft delete.
- `modifier_options`: `id` uuid, `store_id`, `modifier_group_id` (FK cascade), `name` (80), `price` decimal(15,2), `is_available`, `sort_order`, timestamps, soft delete.
- `product_modifier_groups`: PK (`product_id`, `modifier_group_id`), `sort_order`, timestamps.
- `transaction_items`, `open_bill_items`, `order_items`: + `modifiers` JSON null, `modifiers_total` decimal(15,2) default 0, `base_unit_price` decimal(15,2) null.
