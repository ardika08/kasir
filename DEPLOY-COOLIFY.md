# Deploy KasirFlow di Coolify

Panduan ini untuk server yang **sudah memakai Coolify 4** (Traefik `coolify-proxy`
memegang port 80/443 dan ada aplikasi lain di server yang sama). Ikuti urut dari
atas ke bawah dan centang tiap kotak.

> **PENTING — jangan jalankan kit VPS biasa di server Coolify.**
> `deploy/scripts/setup-server.sh`, `install-config.sh`, `deploy.sh`, Nginx host,
> systemd, cron, dan ufw dari [DEPLOY.md](DEPLOY.md) **tidak dipakai** di sini dan bisa
> merusak Coolify/aplikasi lain (bentrok port 80/443, mengubah firewall). Semua yang
> dibutuhkan sudah ada di dalam image Docker.

**Susunan akhirnya:**

```
Pengguna (browser/tablet kasir)
        │ HTTPS
        ▼
Cloudflare (DNS proxied, SSL Full (strict), Turnstile, R2 foto)
        │ HTTPS
        ▼
Server Coolify ── Traefik (coolify-proxy, sertifikat Let's Encrypt)
                        │ HTTP biasa, jaringan Docker internal
                        ▼
   Container KasirFlow (port 8080, user non-root)
     ├── Nginx: /  → frontend PWA (dist/) · /api, /up → Laravel
     ├── PHP-FPM 8.3 (Laravel 12)
     └── scheduler Laravel (schedule:work)
                        │
                        ▼
   Resource MariaDB 11.4 di Coolify (jaringan internal, tidak dibuka ke internet)
Email: Resend (SMTP)       Foto produk: Cloudflare R2 (https://foto.kasirflow.web.id)
```

> **Catatan label menu.** Nama tombol di bawah ditulis sesuai Coolify 4 sejauh yang
> kami ketahui. Coolify sering mengganti label antarversi (mis. kotak centang
> *Build Variable?* di versi baru menjadi *Available at Buildtime*). Bila tulisannya
> sedikit berbeda, cari yang maknanya sama.

---

## Daftar isi

0. [Yang perlu disiapkan dulu](#0-yang-perlu-disiapkan-dulu)
1. [Buat Project](#1-buat-project)
2. [Tambah database MariaDB](#2-tambah-database-mariadb)
3. [Tambah aplikasi dari GitHub](#3-tambah-aplikasi-dari-github)
4. [Buat APP_KEY](#4-buat-app_key)
5. [Isi Environment Variables](#5-isi-environment-variables)
6. [Healthcheck, batas memori, lalu Deploy](#6-healthcheck-batas-memori-lalu-deploy)
7. [Scheduler (tugas terjadwal)](#7-scheduler-tugas-terjadwal)
8. [Pengaturan Cloudflare](#8-pengaturan-cloudflare)
9. [Buat toko pertama](#9-buat-toko-pertama)
10. [Uji coba (smoke test)](#10-uji-coba-smoke-test)
11. [Memperbarui aplikasi](#11-memperbarui-aplikasi)
12. [RAM & tuning MariaDB](#12-ram--tuning-mariadb)
13. [IP asli pengunjung & keamanan origin](#13-ip-asli-pengunjung--keamanan-origin)
14. [Pemecahan masalah](#14-pemecahan-masalah)
15. [Lampiran: isi image Docker](#15-lampiran-isi-image-docker)

---

## 0. Yang perlu disiapkan dulu

- [ ] Akses dashboard Coolify sebagai admin.
- [ ] Repo GitHub `ardika08/kasir` sudah berisi file `Dockerfile`, `.dockerignore`,
  dan folder `docker/` (dari commit ini) di branch `main`.
- [ ] Tiga layanan pihak ketiga dari [DEPLOY.md langkah 4](DEPLOY.md#4-siapkan-layanan-pihak-ketiga):
  **Resend** (4A), **Turnstile** (4B), **R2** (4C, termasuk bucket privat
  `kasirpro-backup` untuk backup database). Catat semua kunci di password manager.
- [ ] Cek CI: tab **Actions** di GitHub → workflow **Docker image** hijau untuk commit
  terbaru. Workflow ini membangun image yang sama persis dengan yang akan dibangun
  Coolify dan mengujinya (lihat [lampiran](#15-lampiran-isi-image-docker)).

## 1. Buat Project

- [ ] Coolify → **Projects** → **+ Add** → Name: `KasirFlow` → **Continue**.
- [ ] Buka project itu → environment **production** (dibuat otomatis).

Semua resource di bawah dibuat di environment ini dan di server yang sama, sehingga
otomatis berada di jaringan Docker Coolify yang sama (aplikasi bisa memanggil
database lewat nama host internal).

## 2. Tambah database MariaDB

- [ ] Di environment **production** → **+ New** (atau **+ Add New Resource**) →
  bagian **Databases** → **MariaDB**. Pilih server Anda bila ditanya.
- [ ] Di halaman konfigurasi MariaDB (tab **General**), **sebelum** menekan Start:
  | Kolom | Isi |
  | --- | --- |
  | Name | `kasirpro-db` |
  | Image | `mariadb:11.4` (versi LTS; boleh `mariadb:11`) |
  | Normal User | `kasirpro` |
  | Normal User Password | kata sandi acak panjang (huruf+angka saja, **hindari `$`**) |
  | Root Password | kata sandi acak lain |
  | Initial Database | `kasirpro` |

  Nilai user/sandi/database hanya dipakai saat database pertama kali dibuat. Kalau
  diubah setelah Start, database lama tidak ikut berubah.
- [ ] **Make it publicly available**: biarkan **mati**. Database cukup diakses dari
  jaringan internal.
- [ ] Isi **Custom MariaDB Configuration** (bila kolom ini ada) dengan tuning RAM kecil
  dari [langkah 12](#12-ram--tuning-mariadb).
- [ ] **Save** → **Start**. Tunggu status *Running (healthy)*.
- [ ] Catat **MariaDB URL (internal)**, bentuknya kira-kira:
  `mysql://kasirpro:SANDI@k0abc123xyz:3306/kasirpro`
  Bagian setelah `@` dan sebelum `:3306` (contoh: `k0abc123xyz`) adalah **nama host
  internal** → nanti menjadi `DB_HOST`.

### Backup terjadwal (wajib)

- [ ] Sekali saja: menu kiri Coolify → **S3 Storages** (kadang di **Storages**) →
  **+ Add**:
  | Kolom | Isi |
  | --- | --- |
  | Name | `r2-backup` |
  | Endpoint | `https://<ACCOUNT_ID>.r2.cloudflarestorage.com` |
  | Bucket | `kasirpro-backup` (**bucket privat**, BUKAN bucket foto publik) |
  | Region | `auto` |
  | Access Key / Secret Key | token R2 khusus bucket backup |

  Tekan **Validate Connection** lalu **Save**.
- [ ] MariaDB `kasirpro-db` → tab **Backups** → **+ Add** (scheduled backup):
  - Frequency: `0 19 * * *` (= 02:00 WIB bila jam server UTC) atau `daily`.
  - Databases: `kasirpro`.
  - Nyalakan **Save to S3** → pilih `r2-backup`.
  - Simpan beberapa salinan lokal (mis. 3) dan di S3 (mis. 30).
- [ ] Tekan **Backup Now** sekali, pastikan berhasil dan file muncul di bucket R2.
- [ ] Latihan restore sebulan sekali (lihat [DEPLOY.md langkah 11](DEPLOY.md#11-backup--latihan-restore)
  untuk konsepnya); di Coolify file backup bisa diunduh dari tab **Backups** dan
  dipulihkan lewat **Import Backup** (bila tersedia di versi Anda) atau terminal
  database.

## 3. Tambah aplikasi dari GitHub

- [ ] Environment **production** → **+ New** → pilih salah satu:
  - **Private Repository (with GitHub App)** bila repo privat (disarankan; GitHub App
    juga memungkinkan auto-deploy setiap push). Ikuti wizard Coolify untuk memasang
    GitHub App ke akun `ardika08` dan beri akses ke repo `kasir`.
  - **Public Repository** bila repo publik: isi URL `https://github.com/ardika08/kasir`.
- [ ] Pilih repo `ardika08/kasir`, branch **`main`**.
- [ ] **Build Pack**: **Dockerfile** (bukan Nixpacks). Base directory `/`,
  Dockerfile location `/Dockerfile`.
- [ ] **Ports Exposes**: `8080`.
- [ ] **Continue** / **Save**. Coolify membuka halaman konfigurasi aplikasi.
- [ ] Tab **General**:
  - Name: `kasirpro`
  - **Domains**: `https://kasirflow.web.id` (pakai `https://` agar Coolify meminta
    sertifikat Let's Encrypt dan mengalihkan http → https).
  - **Ports Mappings**: biarkan **kosong** (jangan publikasikan port ke host; Traefik
    yang meneruskan trafik).
- [ ] Jangan tekan **Deploy** dulu; isi environment variables di langkah 5.

## 4. Buat APP_KEY

`APP_KEY` adalah kunci enkripsi Laravel. Dibuat **sekali** dan **jangan diganti**
setelah ada data/pengguna.

Pilih salah satu cara:

- **Di laptop (ada PHP)** — PowerShell di folder repo:
  ```powershell
  cd backend
  php artisan key:generate --show
  ```
  `--show` hanya **menampilkan** kunci baru; file `backend/.env` Anda tidak diubah.
- **Di laptop tanpa PHP** — PowerShell:
  ```powershell
  $b = New-Object byte[] 32
  [Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($b)
  "base64:" + [Convert]::ToBase64String($b)
  ```

Hasilnya seperti `base64:AbCd...=` (lengkap dengan awalan `base64:`). Simpan di
password manager. Container **menolak start** bila `APP_KEY` kosong.

## 5. Isi Environment Variables

Aplikasi → tab **Environment Variables**. Cara tercepat: klik **Developer view**
(tampilan teks), tempel blok di bawah, ganti semua `<...>`, lalu **Save**.

> **Runtime vs Build.** Di Coolify setiap variabel punya kotak centang
> *Build Variable?* (versi baru: *Available at Buildtime* / *Available at Runtime*).
> - Variabel **runtime** (tabel A) dibaca saat container berjalan. **Jangan** centang
>   build untuk variabel rahasia agar tidak ikut tercatat di proses build.
> - Variabel **build** (tabel B, `VITE_*`) ditanam ke JavaScript saat image dibangun.
>   Centang *Build Variable* / *Available at Buildtime*. Mengubahnya butuh **Redeploy**
>   (build ulang), bukan sekadar restart.
>
> **Tanda `$` dan `${...}`.** Coolify/Docker Compose bisa mengartikan `$` sebagai
> variabel. Hindari `$` di kata sandi, atau centang **Is Literal?** pada variabel itu.
> `MAIL_FROM_NAME="${APP_NAME}"` dari contoh `.env` **tidak** berlaku di container
> (tidak ada file `.env`), jadi tulis langsung `KasirFlow`.

### A. Variabel runtime

> **Mengganti `APP_NAME` tidak mereset sesi/rate-limit.** Default
> `SESSION_COOKIE` dan `CACHE_PREFIX` di config sudah dikunci ke nilai lama
> (`kasirpro-session` / `kasirpro-cache-`, dari `APP_NAME=KasirPro`). Tetap
> tulis keduanya di bawah agar jelas. Bila server lama ternyata memakai
> `APP_NAME=Laravel` (default Laravel), ganti ke nilai lama
> `laravel-session` / `laravel-cache-` supaya sesi tidak terputus.

```dotenv
APP_NAME=KasirFlow
APP_ENV=production
APP_KEY=<base64:...dari langkah 4>
APP_DEBUG=false
APP_URL=https://kasirflow.web.id
APP_LOCALE=id
APP_FALLBACK_LOCALE=en
APP_FAKER_LOCALE=id_ID
APP_MAINTENANCE_DRIVER=file
BCRYPT_ROUNDS=12

LOG_CHANNEL=stderr
LOG_LEVEL=warning
LOG_DEPRECATIONS_CHANNEL=null

DB_CONNECTION=mysql
DB_HOST=<nama-host-internal-mariadb, mis. k0abc123xyz>
DB_PORT=3306
DB_DATABASE=kasirpro
DB_USERNAME=kasirpro
DB_PASSWORD=<Normal User Password MariaDB>
DB_TIMEZONE=+00:00

SESSION_DRIVER=database
SESSION_LIFETIME=120
SESSION_ENCRYPT=false
SESSION_PATH=/
SESSION_DOMAIN=null
SESSION_SECURE_COOKIE=true
# Kunci nama cookie sesi & prefix cache ke nilai lama (APP_NAME lama: KasirPro)
# agar rebrand ke KasirFlow tidak mereset sesi aktif, cache, atau rate-limit.
# Bila server lama memakai APP_NAME lain (mis. Laravel), isi nilai lama
# (laravel-session / laravel-cache-).
SESSION_COOKIE=kasirpro-session
CACHE_PREFIX=kasirpro-cache-
CACHE_STORE=database
QUEUE_CONNECTION=database
BROADCAST_CONNECTION=log
FILESYSTEM_DISK=local

MAIL_MAILER=smtp
MAIL_SCHEME=smtps
MAIL_HOST=smtp.resend.com
MAIL_PORT=465
MAIL_USERNAME=resend
MAIL_PASSWORD=<api-key-resend-re_...>
MAIL_FROM_ADDRESS=no-reply@kasirflow.web.id
MAIL_FROM_NAME=KasirFlow
MAIL_TIMEOUT=10

FRONTEND_URL=https://kasirflow.web.id

PRODUCT_PHOTO_DISK=r2
R2_ACCESS_KEY_ID=<r2-access-key-id>
R2_SECRET_ACCESS_KEY=<r2-secret-access-key>
R2_BUCKET=kasirpro-foto
R2_ENDPOINT=https://<ACCOUNT_ID>.r2.cloudflarestorage.com
R2_URL=https://foto.kasirflow.web.id
R2_REGION=auto
R2_USE_PATH_STYLE_ENDPOINT=true

TURNSTILE_SITE_KEY=<site-key>
TURNSTILE_SECRET_KEY=<secret-key>

PHOTO_ORIGIN=https://foto.kasirflow.web.id
RUN_MIGRATIONS=true
RUN_SCHEDULER=true
CF_STRICT_ORIGIN=false
```

Penjelasan variabel yang khusus container:

| Variabel | Nilai | Kenapa |
| --- | --- | --- |
| `LOG_CHANNEL` | `stderr` | Log Laravel tampil di Coolify (tab **Logs**). Jangan `daily`: file log di dalam container hilang saat deploy ulang dan memenuhi disk. |
| `DB_HOST` | nama host internal MariaDB | Dari *MariaDB URL (internal)* langkah 2. Bukan `127.0.0.1`/`localhost`. |
| `TRUSTED_PROXIES` | **jangan diisi** (kosong) | Lihat [langkah 13](#13-ip-asli-pengunjung--keamanan-origin). Nginx di container sudah menulis IP asli ke `REMOTE_ADDR` dan meneruskan status https ke PHP, jadi Laravel tidak perlu memercayai proxy apa pun. **Jangan** isi `*`: itu membuat IP bisa dipalsukan lewat header `X-Forwarded-For`. |
| `API_PUBLIC_URL` | **jangan diisi** | `/api` dilayani di domain yang sama. |
| `PHOTO_ORIGIN` | `https://foto.kasirflow.web.id` | Dimasukkan ke header CSP Nginx (`img-src`, `connect-src`) saat container start. Bila kosong, dipakai nilai `R2_URL`. Harus origin `https://` saja, tanpa garis miring/path. |
| `RUN_MIGRATIONS` | `true` | Container menjalankan `php artisan migrate --force` setiap start (aman: migrasi yang sudah jalan dilewati). |
| `RUN_SCHEDULER` | `true` | Menjalankan scheduler Laravel di dalam container ([langkah 7](#7-scheduler-tugas-terjadwal)). |
| `CF_STRICT_ORIGIN` | `false` dulu | Setelah situs jalan, boleh diubah ke `true` ([langkah 13](#13-ip-asli-pengunjung--keamanan-origin)). |

Opsional (default sudah aman, isi hanya bila ingin mengubah): `SANCTUM_TOKEN_EXPIRATION_DAYS`,
`EMAIL_VERIFY_EXPIRE_HOURS`, `API_RATE_LIMIT_PER_MINUTE`, `API_SYNC_RATE_LIMIT_PER_MINUTE`,
`API_HEAVY_RATE_LIMIT_PER_MINUTE`, `PASSWORD_CHANGE_RATE_LIMIT_PER_MINUTE`,
`REGISTER_RATE_LIMIT_PER_HOUR`, `FORGOT_PASSWORD_RATE_LIMIT_PER_HOUR`,
`FORGOT_PASSWORD_PER_EMAIL_RATE_LIMIT_PER_HOUR`, `RESET_PASSWORD_RATE_LIMIT_PER_HOUR`,
`EMAIL_VERIFY_RESEND_RATE_LIMIT_PER_HOUR`, `EMAIL_VERIFY_RATE_LIMIT_PER_MINUTE`,
`DB_WAIT_TRIES` (default 30 × 2 detik menunggu database saat start).

### B. Build Variables (centang *Build Variable* / *Available at Buildtime*)

```dotenv
VITE_API_URL=/api
VITE_TURNSTILE_SITE_KEY=<site-key Turnstile, SAMA dengan TURNSTILE_SITE_KEY>
VITE_PHOTO_ORIGIN=https://foto.kasirflow.web.id
```

| Variabel | Catatan |
| --- | --- |
| `VITE_API_URL` | Biarkan `/api` (default di Dockerfile, boleh tidak diisi). |
| `VITE_TURNSTILE_SITE_KEY` | **Wajib** bila `TURNSTILE_SECRET_KEY` diisi; kalau kosong, form Daftar & Lupa sandi selalu ditolak server. Ini site key **publik**, bukan secret. |
| `VITE_PHOTO_ORIGIN` | Service worker meng-cache foto dari origin ini untuk mode offline. |

Semua `VITE_*` terbaca publik di browser: **jangan pernah** taruh rahasia di sini.

## 6. Healthcheck, batas memori, lalu Deploy

- [ ] Aplikasi → tab **Healthcheck** (kadang di **Advanced**):
  | Kolom | Isi |
  | --- | --- |
  | Enabled | ya |
  | Method / Scheme | `GET` / `http` |
  | Host | `localhost` |
  | Port | `8080` |
  | Path | `/up` |
  | Return Code | `200` |
  | Start Period | `120` detik (start pertama menjalankan migrasi) |

  Image juga punya `HEALTHCHECK` sendiri ke `/up` (dipakai bila healthcheck Coolify
  dimatikan). Dengan healthcheck aktif, Coolify baru mengalihkan trafik ke container
  baru setelah sehat, jadi deploy ulang tanpa downtime.
- [ ] Aplikasi → tab **Resource Limits**:
  - Maximum Memory Limit: `768m` (minimal `512m`).
  - Memory Reservation (soft): `256m`.
  - CPU: biarkan default.
- [ ] Tekan **Deploy**. Buka **Deployments** → log terbaru. Build pertama butuh
  ±5–10 menit (unduh image, `npm ci`, build frontend, `composer install`).
- [ ] Setelah selesai, tab **Logs** harus memuat baris seperti:
  ```
  [entrypoint] CSP: foto diizinkan dari https://foto.kasirflow.web.id
  [entrypoint] Database siap.
  [entrypoint] Menjalankan migrasi...
     INFO  Running migrations.
  [entrypoint] Scheduler aktif (schedule:work).
  [entrypoint] KasirFlow berjalan di port 8080 (...)
  ```
  Bila ada baris `[entrypoint] GAGAL: ...`, baca pesannya (lihat [langkah 14](#14-pemecahan-masalah)).

> **Build memakan RAM.** Build frontend (`tsc` + `vite build`) berjalan di server yang
> sama dan bisa memakai ±1 GB RAM sesaat. Dengan ±1,7 GB RAM bebas biasanya cukup;
> bila build gagal *Killed* / *exit code 137*, cek swap server (`free -h`) atau
> deploy saat aplikasi lain sepi.

## 7. Scheduler (tugas terjadwal)

Laravel punya tugas harian (hapus token kedaluwarsa, token reset sandi lama, catatan
job gagal) di `backend/routes/console.php`.

**Pendekatan yang dipakai: `schedule:work` di dalam container** (`RUN_SCHEDULER=true`,
default). Entrypoint menjalankan `php artisan schedule:work` sebagai proses ketiga
di samping Nginx & PHP-FPM, diawasi bersama: bila mati, container keluar dan Docker
me-restart-nya. Alasan memilih ini:

- Tidak bergantung pada fitur *Scheduled Tasks* Coolify (yang menjalankan `docker exec`
  tiap menit dan bisa terlewat bila container sedang di-deploy ulang).
- Ikut diuji otomatis di CI (proses harus berjalan), dan konfigurasinya ikut versi kode.
- Biayanya kecil: satu proses PHP ±30–40 MB RAM.

**Jangan** menambah Scheduled Task `php artisan schedule:run` di Coolify selama
`RUN_SCHEDULER=true` (tugas bisa berjalan dua kali; walau aman karena
`withoutOverlapping`, tidak perlu).

<details>
<summary>Alternatif: pakai Scheduled Task Coolify</summary>

Bila suatu saat ingin scheduler dikelola Coolify: set `RUN_SCHEDULER=false`, lalu
aplikasi → tab **Scheduled Tasks** → **+ Add**: Name `laravel-scheduler`,
Command `php artisan schedule:run`, Frequency `* * * * *`. Redeploy.
</details>

Catatan: jam di jadwal memakai zona waktu aplikasi (UTC), jadi `03:10` = 10:10 WIB.

## 8. Pengaturan Cloudflare

- [ ] **DNS → Records**: `A` · Name `@` · Content **IP server Coolify** · **Proxied**
  (awan oranye). (`AAAA` hanya bila server punya IPv6 dan Coolify/Traefik melayaninya.)
- [ ] **SSL/TLS → Overview**: **Full (strict)**.
- [ ] **SSL/TLS → Edge Certificates**: Always Use HTTPS **On**, Minimum TLS **1.2**.
- [ ] **Speed → Optimization → Rocket Loader**: **Off**.
- [ ] **Scrape Shield → Email Address Obfuscation**: **Off**.
- [ ] **Security → Bots → Bot Fight Mode**: **Off** (bisa menantang sinkronisasi
  tablet kasir; pendaftaran sudah dilindungi Turnstile + rate limit).
- [ ] Web Analytics: jangan pakai mode *automatic injection* (melanggar CSP).

**Sertifikat origin.** Traefik Coolify meminta sertifikat Let's Encrypt untuk
`kasirflow.web.id` (tantangan HTTP-01). Pada mode Full/Full (strict), Cloudflare
meneruskan permintaan `http://` ke port 80 server dengan skema yang sama, sehingga
tantangan ini umumnya lolos walau DNS di-proxy (aplikasi lain di server ini
kemungkinan sudah berjalan dengan pola yang sama). Kami tidak bisa mengujinya dari
sini, jadi bila situs menampilkan **Error 526** lebih dari ±10 menit setelah deploy
pertama:

1. Lihat log proxy Coolify (**Servers → server → Proxy → Logs**, cari `acme` /
   `kasirflow`). Bila tantangan gagal, matikan sementara **Always Use HTTPS** dan
   ubah SSL ke **Full** (bukan strict), **Redeploy** aplikasi agar Traefik mencoba
   lagi, tunggu beberapa menit, lalu kembalikan **Always Use HTTPS On** dan
   **Full (strict)**; atau
2. Pakai **Cloudflare Origin Certificate** yang sudah ada (`/etc/nginx/ssl` di host):
   salin berkas `.pem`/`.key` ke `/data/coolify/proxy/certs/` lalu di Coolify
   **Servers → server → Proxy → Dynamic Configurations** tambahkan berkas yaml:
   ```yaml
   tls:
     certificates:
       - certFile: /traefik/certs/kasirpro-origin.pem
         keyFile: /traefik/certs/kasirpro-origin.key
   ```
   (Path di dalam container proxy Coolify biasanya `/traefik/certs/`; periksa
   dokumentasi Coolify versi Anda.) Langkah ini menyentuh konfigurasi proxy bersama,
   jadi lakukan hanya bila cara 1 gagal.

## 9. Buat toko pertama

Seeder demo sengaja ditolak di production. Toko dibuat lewat aplikasi:

- [ ] Buka `https://kasirflow.web.id/daftar`, isi data pemilik & toko, selesaikan Turnstile.
- [ ] Buka email → klik tautan verifikasi → diarahkan ke `/verifikasi-email`.
- [ ] Login sebagai pemilik, lengkapi produk, tambah kasir di **Pengaturan → Pengguna**.

## 10. Uji coba (smoke test)

Pemeriksaan cepat dari laptop (PowerShell):

```powershell
curl.exe -sI https://kasirflow.web.id/          # 200, Cache-Control: no-cache, Content-Security-Policy ...
curl.exe -sI https://kasirflow.web.id/sw.js     # Cache-Control: no-cache
curl.exe -s  https://kasirflow.web.id/up        # halaman "Application up"
curl.exe -s -H "Accept: application/json" https://kasirflow.web.id/api/auth/me   # {"message":...} (401)
```

Lalu di perangkat yang benar-benar dipakai (tablet kasir + ponsel):

- [ ] **Login** pemilik berhasil; logout & login lagi berhasil.
- [ ] **Turnstile** tampil di **Daftar** dan **Lupa sandi**; tanpa menyelesaikannya, permintaan ditolak.
- [ ] **Email verifikasi** sampai (cek folder spam).
- [ ] **Lupa sandi**: email tiba, tautan membuka form sandi baru, login dengan sandi baru berhasil.
- [ ] **Penjualan online**: tambah produk → bayar → transaksi muncul di Riwayat & Laporan.
- [ ] **Penjualan offline**: matikan Wi-Fi/data → 2 transaksi → nyalakan lagi → tersinkron dalam beberapa detik.
- [ ] **Pemindai barcode kamera**: izin kamera diminta dan kamera menyala.
- [ ] **Unggah foto produk** (≤ 2 MB): foto tampil, alamatnya diawali `https://foto.kasirflow.web.id/`.
- [ ] **Install PWA**, tutup, matikan internet, buka lagi → tetap terbuka.
- [ ] **Katalog publik / WA Order** dari perangkat lain → pesanan masuk ke kasir.
- [ ] [securityheaders.com](https://securityheaders.com) → nilai A atau lebih.
- [ ] Konsol browser (F12) bersih dari error `Content Security Policy`.
- [ ] Tab **Logs** Coolify: baris akses Nginx diawali **IP asli pengunjung**
  (mis. IP ponsel Anda), bukan `172.x.x.x`/`10.x.x.x` atau IP Cloudflare.
- [ ] Pasang monitor uptime gratis (UptimeRobot/Better Stack) ke `https://kasirflow.web.id/up`.

## 11. Memperbarui aplikasi

- **Otomatis**: dengan GitHub App, aplikasi → **Advanced** / **General** → nyalakan
  **Auto Deploy**. Setiap push ke `main` memicu build & deploy. (Repo publik tanpa
  GitHub App: pakai **Webhooks** → salin URL deploy webhook Coolify ke GitHub repo
  → Settings → Webhooks.)
- **Manual**: tombol **Redeploy**.
- Alur: Coolify membangun image baru → container baru start (menjalankan migrasi) →
  setelah healthcheck `/up` sehat, Traefik dialihkan → container lama dihentikan.
  Selama beberapa detik versi lama masih melayani dengan skema database baru, jadi
  tulis migrasi yang kompatibel ke belakang (tambah kolom nullable dulu, hapus
  belakangan).
- Pengguna PWA mendapat tawaran "versi baru" otomatis (sw.js tidak di-cache).
- Mengubah env **runtime** cukup **Restart**; mengubah **Build Variable** (`VITE_*`)
  perlu **Redeploy**.
- Biarkan CI hijau dulu sebelum deploy: bila workflow **Docker image** merah, jangan deploy commit itu.
- Disk: Coolify menyimpan image lama & cache build. Atur pembersihan otomatis di
  **Servers → server → Configuration → Docker Cleanup** (nama bisa berbeda) bila disk
  tersisa < 20%.

## 12. RAM & tuning MariaDB

Server: 2 vCPU, 3,6 GiB RAM, ±1,7 GiB bebas sebelum KasirFlow.

| Komponen | Saat sepi | Saat ramai |
| --- | --- | --- |
| Nginx (2 worker) | ±10 MB | ±15 MB |
| PHP-FPM master + worker (`ondemand`, maks. 6) | ±25 MB | ±250–350 MB |
| Scheduler (`schedule:work`) | ±35 MB | ±60 MB sesaat |
| **Container aplikasi** | **±70 MB** | **±400 MB** (batas 768 MB) |
| MariaDB (buffer pool 192 MB) | ±250 MB | ±350 MB |
| **Total KasirFlow** | **±0,35 GB** | **±0,75 GB** |

Masih menyisakan ruang dari ±1,7 GB untuk lonjakan dan build. Bila server mulai
kehabisan RAM, turunkan `pm.max_children` (file `docker/php/fpm-pool.conf`) ke 4.

Isi **Custom MariaDB Configuration** (resource MariaDB → General; bila kolomnya tidak
ada, lewati — default MariaDB tetap jalan, hanya memakai RAM lebih banyak):

```ini
[mysqld]
innodb_buffer_pool_size = 192M
innodb_log_file_size = 48M
innodb_flush_log_at_trx_commit = 1
max_connections = 40
performance_schema = OFF
skip-name-resolve
character-set-server = utf8mb4
collation-server = utf8mb4_unicode_ci
```

Lalu **Restart** database. Batas memori MariaDB di tab **Resource Limits**: `512m`.

## 13. IP asli pengunjung & keamanan origin

**Bagaimana IP asli sampai ke Laravel:**

1. Cloudflare menulis IP pengunjung di header `CF-Connecting-IP`.
2. Traefik meneruskan header itu apa adanya ke container.
3. Nginx di container (`real_ip_header CF-Connecting-IP`) memercayai header itu hanya
   bila koneksi datang dari jaringan privat Docker (10.0.0.0/8, 172.16.0.0/12,
   192.168.0.0/16) — yaitu Traefik. `$remote_addr` menjadi IP pengunjung.
4. Nginx meneruskannya ke PHP sebagai `REMOTE_ADDR` (FastCGI), plus `HTTPS=on` bila
   Traefik melaporkan `X-Forwarded-Proto: https`.
5. Karena itu **`TRUSTED_PROXIES` dikosongkan**: dari sudut Laravel, `REMOTE_ADDR`
   sudah IP pengunjung dan https sudah terdeteksi, sehingga `$request->ip()` dan
   semua rate limiter (login, daftar, lupa sandi, katalog) memakai IP asli.
   - `TRUSTED_PROXIES=cloudflare` (nilai kit VPS) tidak berguna di sini (yang
     menyambung ke PHP adalah Nginx lokal, bukan Cloudflare) tetapi juga tidak
     berbahaya.
   - `TRUSTED_PROXIES=*` **berbahaya**: Laravel akan memercayai `X-Forwarded-For`
     kiriman pengunjung, sehingga IP bisa dipalsukan.
   - `127.0.0.1` tidak perlu: Nginx memakai FastCGI, bukan `proxy_pass`.

**Risiko sisa.** Nginx memercayai `CF-Connecting-IP` dari Traefik, dan Traefik
menerima trafik dari siapa saja yang tahu IP server. Penyerang yang menembak IP server
langsung (melewati Cloudflare) dengan header `Host: kasirflow.web.id` dan
`CF-Connecting-IP` palsu bisa **memalsukan IP**-nya: mengakali batas per-IP (login,
pendaftaran, lupa sandi) dan mengotori log. Ini **bukan** celah login/otorisasi
(token & kata sandi tetap diperiksa), tetapi melemahkan perlindungan brute force.

**Mitigasi (urut dari yang paling mudah):**

1. **Aktifkan `CF_STRICT_ORIGIN=true`** (disarankan, setelah situs terbukti jalan).
   Traefik selalu menambahkan alamat yang menyambung kepadanya di akhir
   `X-Forwarded-For`. Dengan opsi ini Nginx menolak (403) setiap permintaan yang
   entri terakhirnya **bukan** IP Cloudflare — artinya hanya trafik lewat Cloudflare
   yang dilayani. Healthcheck dari dalam container tetap lolos. Cara: ubah env
   `CF_STRICT_ORIGIN=true` → **Restart**, lalu buka situs: harus normal. Bila semua
   pengunjung tiba-tiba mendapat 403, kembalikan ke `false` (artinya proxy tidak
   menambahkan `X-Forwarded-For` seperti yang diharapkan) dan laporkan.
   Daftar IP Cloudflare ada di `docker/nginx/cloudflare-ips.conf` (jarang berubah;
   perbarui bila Cloudflare mengumumkan rentang baru).
2. **Rahasiakan IP server**: semua record DNS yang mengarah ke server ini sebaiknya
   *Proxied*. Record *DNS only* (mis. subdomain lain, `mail`) membocorkan IP origin.
3. Lanjutan (menyentuh proxy/server bersama, hanya bila paham): middleware Traefik
   `ipAllowList` berisi rentang Cloudflare lewat *Container Labels* Coolify, atau
   Cloudflare *Authenticated Origin Pulls*. Membatasi port 80/443 di firewall host
   **tidak** disarankan di server ini karena memengaruhi aplikasi lain dan bisa
   menggagalkan perpanjangan sertifikat.

## 14. Pemecahan masalah

Log ada di Coolify: aplikasi → **Logs** (runtime) dan **Deployments** (build).
Perintah Laravel bisa dijalankan di aplikasi → **Terminal** (berjalan sebagai user
`www-data`), mis. `php artisan migrate:status`, `php artisan about`.

| Gejala | Kemungkinan penyebab & solusi |
| --- | --- |
| Log: `[entrypoint] GAGAL: APP_KEY kosong` | Isi `APP_KEY` (langkah 4), pastikan **tidak** dicentang build-only / tersedia di runtime. |
| Log: `APP_ENV=production tetapi APP_DEBUG=true` | Set `APP_DEBUG=false`. |
| Log: `Database tidak bisa dihubungi setelah 30 percobaan` | `DB_HOST` harus nama host internal dari *MariaDB URL (internal)*; cek user/sandi/nama DB; MariaDB harus *Running*; keduanya di server & jaringan Docker yang sama (bila beda destination, aktifkan *Connect to Predefined Network*). |
| Log: `PHOTO_ORIGIN ... tidak sah` | Isi persis `https://foto.kasirflow.web.id` (tanpa `/` di akhir, tanpa path). |
| Log: `php-fpm (pid ...) berhenti; container keluar` | Container di-restart otomatis. Lihat baris sebelumnya untuk penyebab (sering: kehabisan memori → naikkan batas memori atau turunkan `pm.max_children`). |
| Build gagal `Killed` / `exit code 137` | RAM habis saat build frontend. Cek swap (`free -h`), deploy saat sepi. |
| Build gagal di `npm run build` | Error TypeScript/Vite — sama dengan job **Frontend** di CI; perbaiki di kode. |
| Cloudflare **Error 526** | Sertifikat Let's Encrypt belum terbit — lihat langkah 8. |
| Cloudflare **Error 521/522** / Coolify "no available server" | Container belum sehat atau berhenti. Lihat **Logs**; cek healthcheck port `8080`, path `/up`. |
| **502 Bad Gateway** | PHP-FPM belum siap / mati; lihat **Logs**. |
| **500** di `/api` | Lihat **Logs** (Laravel menulis ke stderr). Sering: env salah. Setelah mengubah env: **Restart** (cache config dibuat ulang saat start). |
| Semua pengunjung **403** | `CF_STRICT_ORIGIN=true` tetapi proxy tidak menambahkan `X-Forwarded-For` → set `false`, restart. |
| Semua permintaan tercatat dari IP `172.x`/`10.x` | Header `CF-Connecting-IP` tidak sampai: DNS belum *Proxied* (awan oranye). |
| Email tidak terkirim | **Logs**; domain *Verified* di Resend; port 465 diblokir → `MAIL_PORT=2465`. |
| Foto tidak muncul (CSP) | `PHOTO_ORIGIN` ≠ `R2_URL`. Samakan, restart. Upload gagal → cek `R2_*`. |
| Turnstile tidak muncul / error 110200 | Hostname widget tidak cocok, atau `VITE_TURNSTILE_SITE_KEY` kosong saat build → isi sebagai Build Variable lalu **Redeploy**. |
| Pengguna tidak dapat versi baru | `curl.exe -sI https://kasirflow.web.id/sw.js` harus `Cache-Control: no-cache`. Tutup semua tab aplikasi lalu buka lagi. |
| Mengubah `php artisan config:cache` manual tidak berefek | OPcache tidak memeriksa ulang file; **Restart** container. |
| Disk penuh | Docker Cleanup di Coolify; image & cache build lama menumpuk. |

## 15. Lampiran: isi image Docker

| File | Fungsi |
| --- | --- |
| `Dockerfile` | Multi-stage: Node 22 (build PWA) → Composer (vendor tanpa dev) → runtime `php:8.3-fpm-alpine` + Nginx + tini. Berjalan sebagai `www-data`, port 8080. |
| `.dockerignore` | Mengecualikan `node_modules`, `vendor`, `dist`, `.git`, `backend/.env`, `*.sqlite`, log, dokumen, kit `deploy/`. |
| `docker/nginx/nginx.conf` | Rute SPA/API, cache header (index.html/sw.js/manifest no-cache, `/assets/*` cache selamanya), header keamanan, IP asli dari `CF-Connecting-IP`. |
| `docker/nginx/cloudflare-ips.conf` | Rentang IP Cloudflare untuk `CF_STRICT_ORIGIN`. |
| `docker/php/kasirpro.ini` | `memory_limit 256M`, unggah 8M/10M, `expose_php Off`, OPcache tanpa cek timestamp. |
| `docker/php/fpm-pool.conf` | PHP-FPM `ondemand`, maks. 6 worker, hanya di 127.0.0.1:9000. |
| `docker/entrypoint.sh` | Validasi env → CSP → `config:cache` → tunggu DB → migrasi → cache route/view/event → jalankan & awasi php-fpm, nginx, scheduler. |
| `docker/ci-smoke-test.sh` | Smoke test yang dijalankan CI terhadap container. |
| `.github/workflows/docker-image.yml` | CI: build image (cache GitHub Actions) + MariaDB 11.4 + smoke test. |

**Yang diuji CI setiap push/PR:** container sehat; berjalan non-root; ekstensi PHP
lengkap (gd jpeg/webp, intl, pdo_mysql, zip, bcmath, OPcache); tanpa `.env`/SQLite di
image; scheduler berjalan; `/up` 200; `/`, `/riwayat` → index.html `no-cache`;
`/sw.js` & manifest `no-cache`; aset `/assets/*.js` cache lama; aset hilang 404; header
keamanan + CSP berisi origin foto; dotfile/`.php`/lock tertutup; `/api/auth/me` 401
JSON tanpa `X-Powered-By`; error tanpa stack trace; daftar toko → login →
`/api/sync/pull` 200; IP dari `CF-Connecting-IP` tercatat; restart bersih tanpa
migrasi ulang; php-fpm mati → container di-restart otomatis; `CF_STRICT_ORIGIN`
menolak trafik non-Cloudflare.
