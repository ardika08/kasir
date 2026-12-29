# Panduan Deploy Produksi KasirFlow

> **Server sudah memakai Coolify? Ikuti [DEPLOY-COOLIFY.md](DEPLOY-COOLIFY.md).**
> Jangan jalankan skrip `deploy/scripts/*` (setup-server, Nginx host, ufw) di server
> Coolify — bisa bentrok dengan Coolify dan aplikasi lain.

Panduan ini membawa KasirFlow dari laptop Anda ke internet, langkah demi langkah.
Ikuti **urut dari atas ke bawah** dan centang tiap kotak setelah selesai.
Perkiraan waktu pertama kali: 2–4 jam (sebagian besar menunggu DNS & membaca).

**Susunan akhirnya:**

```
Pengguna (browser/tablet kasir)
        │  HTTPS
        ▼
Cloudflare (DNS + proxy oranye, SSL Full strict, Turnstile, R2 foto)
        │  HTTPS (Cloudflare Origin Certificate)
        ▼
1 VPS Ubuntu 24.04 ── Nginx ──┬── /            → frontend React (folder dist/)
                              ├── /api, /up    → Laravel (PHP 8.3-FPM)
                              └── /storage     → file publik Laravel
                    MySQL 8 (di VPS yang sama) · worker antrean · backup harian
Email: Resend (SMTP)       Foto produk: Cloudflare R2
```

> ### Domain: `kasirflow.web.id`
> Aplikasi dibuka langsung di **`https://kasirflow.web.id`** (domain utama, tanpa
> subdomain). Domain ini dipakai di:
> 1. Perintah-perintah di panduan ini.
> 2. `backend/.env` → `APP_URL`, `FRONTEND_URL`, `MAIL_FROM_ADDRESS`.
> 3. Argumen pertama `install-config.sh` (skrip ini yang mengganti domain di
>    konfigurasi Nginx secara otomatis — **jangan** edit `deploy/nginx/kasirpro.conf` di repo;
>    di template itu domainnya sengaja masih `kasir.example.com`).
> 4. Pengaturan Turnstile (hostname), Resend (domain pengirim), CORS bucket R2.
>
> **`foto.kasirflow.web.id`** = alamat publik foto di R2 (langkah 4C).

Istilah singkat: **VPS** = komputer sewaan di internet. **SSH** = cara masuk ke
VPS lewat terminal. **`.env`** = file berisi pengaturan & rahasia aplikasi
(tidak pernah masuk git).

---

## Daftar isi

1. [Sewa VPS](#1-sewa-vps)
2. [Domain & DNS di Cloudflare](#2-domain--dns-di-cloudflare)
3. [Sertifikat Origin Cloudflare](#3-sertifikat-origin-cloudflare)
4. [Siapkan layanan pihak ketiga (Resend, R2, Turnstile)](#4-siapkan-layanan-pihak-ketiga)
5. [Persiapan server (setup-server.sh)](#5-persiapan-server)
6. [Isi `backend/.env` & `deploy/.env.frontend`](#6-isi-file-pengaturan)
7. [Pasang konfigurasi server & deploy pertama](#7-pasang-konfigurasi--deploy-pertama)
8. [Buat toko pertama](#8-buat-toko-pertama)
9. [Uji coba (smoke test)](#9-uji-coba-smoke-test)
10. [Pemantauan](#10-pemantauan)
11. [Backup & latihan restore](#11-backup--latihan-restore)
12. [Memperbarui aplikasi](#12-memperbarui-aplikasi)
13. [Catatan keamanan](#13-catatan-keamanan)
14. [Perkiraan biaya](#14-perkiraan-biaya)
15. [Pemecahan masalah](#15-pemecahan-masalah)

Isi folder `deploy/`:

| File | Fungsi |
| --- | --- |
| `deploy/scripts/setup-server.sh` | Persiapan VPS pertama kali (paket, database, firewall, swap). |
| `deploy/scripts/install-config.sh` | Memasang Nginx, systemd, cron, logrotate dari repo ke server. |
| `deploy/scripts/deploy.sh` | Deploy & update aplikasi (diulang setiap rilis). |
| `deploy/scripts/backup-db.sh` | Backup database harian (+ opsi salin ke R2). |
| `deploy/scripts/update-cloudflare-ips.sh` | Memperbarui daftar IP Cloudflare (otomatis mingguan). |
| `deploy/nginx/kasirpro.conf` | Konfigurasi Nginx (template; domain diganti otomatis). |
| `deploy/nginx/cloudflare-realip.conf` | Snapshot awal IP Cloudflare. |
| `deploy/systemd/*` | Worker antrean & scheduler Laravel. |
| `deploy/cron/kasirpro`, `deploy/logrotate/kasirpro` | Jadwal backup/IP & rotasi log. |
| `deploy/.env.frontend.example` | Contoh variabel build frontend. |

---

## 1. Sewa VPS

- [ ] Sewa VPS dengan spesifikasi minimal:
  - **Ubuntu 24.04 LTS** (64-bit)
  - 1–2 vCPU, **2 GB RAM**, 40 GB SSD atau lebih
  - Lokasi **Singapura atau Indonesia** (dekat pengguna = lebih cepat)
  - Contoh penyedia: penyedia lokal Indonesia, atau penyedia global yang punya region Singapura.
- [ ] Saat membuat VPS, pilih login dengan **SSH key** (lebih aman dari sandi).
  Belum punya SSH key? Di laptop Windows, buka PowerShell:
  ```powershell
  ssh-keygen -t ed25519 -C "laptop-saya"
  type $env:USERPROFILE\.ssh\id_ed25519.pub
  ```
  Salin baris yang muncul (diawali `ssh-ed25519`) ke kolom SSH key di penyedia VPS.
- [ ] Catat **alamat IP publik** VPS (mis. `203.0.113.10`). Selanjutnya disebut `IP-SERVER`.
- [ ] Coba masuk: `ssh root@IP-SERVER` (ketik `yes` saat ditanya fingerprint).

> Catatan: beberapa penyedia memblokir port email keluar (25/465/587) untuk akun
> baru. Resend juga menerima port **2465** dan **2587**; lihat langkah 6.

## 2. Domain & DNS di Cloudflare

- [ ] Punya domain (beli di registrar mana pun). Daftar akun gratis di
  [dash.cloudflare.com](https://dash.cloudflare.com) → **Add a domain** → pilih paket **Free**.
- [ ] Di registrar domain, ganti **nameserver** ke dua nameserver yang diberikan Cloudflare.
  Tunggu sampai status domain di Cloudflare **Active** (beberapa menit s.d. 24 jam).
- [ ] Cloudflare → domain Anda → **DNS → Records → Add record**:
  | Type | Name | Content | Proxy status |
  | --- | --- | --- | --- |
  | A | `@` (= `kasirflow.web.id`) | `IP-SERVER` | **Proxied** (awan oranye) |
  | AAAA *(hanya bila VPS punya IPv6)* | `@` | IPv6 VPS | **Proxied** |
- [ ] **SSL/TLS → Overview**: pilih **Full (strict)** — sebaiknya **setelah** sertifikat
  origin terpasang dan Nginx jalan (langkah 7). Bila diaktifkan lebih dulu, situs
  menampilkan Error 526 sampai sertifikat terpasang.
- [ ] **SSL/TLS → Edge Certificates**: nyalakan **Always Use HTTPS**; Minimum TLS Version **1.2**.
- [ ] Matikan fitur yang menyisipkan script dan bisa merusak aplikasi/CSP:
  - **Speed → Optimization → Rocket Loader**: **Off**.
  - **Scrape Shield → Email Address Obfuscation**: **Off**.
  - **Web Analytics** (bila diaktifkan): jangan pakai mode *automatic injection*.
- [ ] **Security → Bots → Bot Fight Mode**: biarkan **Off** dulu. Mode ini bisa
  menantang permintaan sinkronisasi dari tablet kasir. Perlindungan pendaftaran
  sudah ditangani Turnstile + rate limit Laravel.

## 3. Sertifikat Origin Cloudflare

Sertifikat ini membuat koneksi Cloudflare → VPS terenkripsi dan dipercaya
Cloudflare (mode Full strict). Berlaku hingga 15 tahun.

- [ ] Cloudflare → **SSL/TLS → Origin Server → Create Certificate**.
  - *Generate private key and CSR with Cloudflare*, key type **RSA (2048)**.
  - Hostnames: `kasirflow.web.id` dan `*.kasirflow.web.id` (biasanya sudah terisi otomatis).
  - Validity: **15 years**. Format: **PEM**. Klik **Create**.
- [ ] **Jangan tutup halaman itu dulu.** Private key hanya ditampilkan sekali.
  Simpan dua isi teks (Origin Certificate & Private Key) di password manager.
- [ ] Simpan ke server (akan dilakukan setelah langkah 5 membuat foldernya):
  ```bash
  sudo nano /etc/nginx/ssl/kasirpro-origin.pem   # tempel "Origin Certificate", simpan: Ctrl+O, Enter, Ctrl+X
  sudo nano /etc/nginx/ssl/kasirpro-origin.key   # tempel "Private Key"
  sudo chmod 600 /etc/nginx/ssl/kasirpro-origin.key
  ```
  Pastikan baris pertama/terakhir `-----BEGIN ...-----` / `-----END ...-----` ikut tersalin.

## 4. Siapkan layanan pihak ketiga

Catat semua nilai di bawah di password manager — semuanya akan dipakai di langkah 6.

### 4A. Resend (email verifikasi & lupa sandi)

- [ ] Daftar di [resend.com](https://resend.com) (paket gratis cukup untuk awal).
- [ ] **Domains → Add Domain** → isi `kasirflow.web.id`.
- [ ] Resend menampilkan beberapa record DNS (MX & TXT untuk SPF di subdomain
  `send`, TXT DKIM `resend._domainkey`). Tambahkan **persis** di Cloudflare
  → DNS → Records (record TXT/MX memang tidak bisa di-proxy; biarkan *DNS only*).
  Resend juga menawarkan tombol konfigurasi otomatis untuk Cloudflare — boleh dipakai.
- [ ] (Disarankan) Tambah record DMARC: Type `TXT`, Name `_dmarc`, Content `v=DMARC1; p=none;`.
- [ ] Tunggu status domain di Resend **Verified**.
- [ ] **API Keys → Create API Key**, permission **Sending access**, domain Anda.
  Simpan kuncinya (diawali `re_`) → nanti menjadi `MAIL_PASSWORD`.

### 4B. Cloudflare Turnstile (anti-bot di pendaftaran/login)

- [ ] Cloudflare dashboard → **Turnstile → Add widget**.
  - Widget name: `KasirFlow produksi`
  - Hostname: `kasirflow.web.id`
  - Widget mode: **Managed**
- [ ] Simpan **Site Key** (publik) dan **Secret Key** (rahasia).
  - Site Key → `TURNSTILE_SITE_KEY` (backend) **dan** `VITE_TURNSTILE_SITE_KEY` (frontend).
  - Secret Key → `TURNSTILE_SECRET_KEY` (backend saja, jangan pernah di frontend).
- Untuk pengembangan lokal, buat widget **terpisah** dengan hostname `localhost`,
  jangan campur dengan widget produksi.

### 4C. Cloudflare R2 (foto produk)

- [ ] Cloudflare → **R2 Object Storage** → aktifkan (perlu kartu/metode bayar
  terdaftar meski pemakaian dalam batas gratis).
- [ ] **Create bucket**: nama mis. `kasirpro-foto`, location *Automatic*.
- [ ] Bucket → **Settings → Public access → Custom Domains → Connect Domain**:
  `foto.kasirflow.web.id` (subdomain dari domain yang sama di Cloudflare). DNS-nya
  dibuat otomatis. Ini **origin foto R2** Anda: `https://foto.kasirflow.web.id`.
  (Alternatif `r2.dev` hanya untuk uji coba — dibatasi kecepatannya, jangan untuk produksi.)
- [ ] Bucket → **Settings → CORS Policy → Add CORS policy**, tempel:
  ```json
  [
    {
      "AllowedOrigins": ["https://kasirflow.web.id"],
      "AllowedMethods": ["GET", "HEAD"],
      "AllowedHeaders": ["*"],
      "MaxAgeSeconds": 86400
    }
  ]
  ```
  (Unggah foto dilakukan oleh server Laravel, bukan browser, jadi cukup GET/HEAD.
  CORS ini diperlukan bila PWA meng-cache foto untuk mode offline.)
- [ ] R2 → **Manage R2 API Tokens → Create API Token**:
  - Permission **Object Read & Write**, *Apply to specific buckets only* → `kasirpro-foto`.
  - Simpan **Access Key ID**, **Secret Access Key**, dan endpoint
    **`https://<ACCOUNT_ID>.r2.cloudflarestorage.com`** (ditampilkan di halaman yang sama).
- [ ] (Untuk backup, langkah 11) Buat bucket **kedua yang privat**, mis. `kasirpro-backup`
  (tanpa public access), dan token **terpisah** khusus bucket itu.

## 5. Persiapan server

### 5A. Kirim skrip ke server & jalankan

Dari laptop (PowerShell, di folder proyek `kasirpro`):

```powershell
scp deploy/scripts/setup-server.sh deploy/scripts/update-cloudflare-ips.sh root@IP-SERVER:/root/
```

Lalu di server:

```bash
ssh root@IP-SERVER
bash /root/setup-server.sh
```

- [ ] Skrip berjalan ±5–15 menit. Di akhir muncul kotak hijau **KATA SANDI DATABASE**.
  **Salin `DB_PASSWORD` sekarang** ke password manager — hanya tampil sekali.
- [ ] Simpan Origin Certificate ke `/etc/nginx/ssl/` (perintah di langkah 3).

Pilihan (opsional) saat menjalankan skrip:

| Variabel | Default | Arti |
| --- | --- | --- |
| `DB_ENGINE=mariadb` | `mysql` | Pakai MariaDB 10.11 alih-alih MySQL 8.0. |
| `CF_ONLY_FIREWALL=1` | `0` | Port 80/443 hanya menerima IP Cloudflare. Disarankan **setelah** situs berjalan normal (bisa diaktifkan nanti: `sudo /usr/local/sbin/kasirpro-update-cloudflare-ips --ufw`). |
| `NODE_MAJOR=24` | `22` | Versi Node.js LTS untuk build frontend. |
| `DEPLOY_USER=...` | `kasirpro` | Nama user Linux pemilik aplikasi. |

Contoh: `DB_ENGINE=mariadb bash /root/setup-server.sh`. Skrip aman dijalankan ulang.

### 5B. Ambil kode aplikasi (clone repo)

Masuk sebagai user deploy (bukan root) — logout dulu supaya keanggotaan grup baru aktif:

```bash
exit
ssh kasirpro@IP-SERVER
```

Repo GitHub privat? Buat **deploy key** (kunci baca-saja khusus server ini):

```bash
ssh-keygen -t ed25519 -C "kasirpro-server" -f ~/.ssh/id_ed25519 -N ""
cat ~/.ssh/id_ed25519.pub
```

- [ ] GitHub → repo Anda → **Settings → Deploy keys → Add deploy key** → tempel,
  **jangan** centang *Allow write access*.
- [ ] Clone (ganti `<akun>/<repo>` dengan repo Anda):
  ```bash
  git clone git@github.com:<akun>/<repo>.git /var/www/kasirpro
  cd /var/www/kasirpro
  ```

## 6. Isi file pengaturan

### 6A. `backend/.env`

```bash
cd /var/www/kasirpro/backend
cp .env.production.example .env
composer install --no-dev --optimize-autoloader --no-interaction
php artisan key:generate          # mengisi APP_KEY otomatis
nano .env                         # isi sisanya sesuai tabel di bawah
```

Ikuti komentar di `backend/.env.production.example` (file itu sumber kebenaran).
Tabel ini menjelaskan **dari mana** setiap nilai didapat:

| Variabel | Isi | Sumber |
| --- | --- | --- |
| `APP_NAME` | `KasirFlow` | Tampil di email. Mengganti nama ini tidak mengubah nama cookie sesi/prefix cache karena default config dikunci ke nilai lama (`kasirpro-session` / `kasirpro-cache-`). |
| `APP_ENV` | `production` | Wajib. `deploy.sh` menolak nilai lain. Seeder demo diblokir di production. |
| `APP_KEY` | (otomatis) | `php artisan key:generate`. **Jangan diganti** setelah aplikasi dipakai. |
| `APP_DEBUG` | `false` | Wajib `false`. `deploy.sh` menolak `true`. |
| `APP_URL` | `https://kasirflow.web.id` | Domain Anda, pakai `https://`, tanpa `/` di akhir. |
| `APP_LOCALE` | `id` | Bahasa pesan bawaan Laravel. |
| `LOG_CHANNEL` / `LOG_DAILY_DAYS` | `daily` / `14` | Log harian `laravel-YYYY-MM-DD.log`, dihapus otomatis setelah 14 hari. |
| `LOG_LEVEL` | `warning` | Cukup untuk produksi (pakai `debug` hanya sementara saat mencari masalah). |
| `DB_CONNECTION` | `mysql` (atau `mariadb`) | Sesuai `DB_ENGINE` di langkah 5. |
| `DB_HOST` / `DB_PORT` | `127.0.0.1` / `3306` | Database di VPS yang sama. |
| `DB_DATABASE` / `DB_USERNAME` / `DB_PASSWORD` | `kasirpro` / `kasirpro` / … | Output kotak hijau `setup-server.sh`. |
| `DB_TIMEZONE` | `+00:00` | Biarkan (sesi database UTC, sama dengan aplikasi). |
| `SESSION_SECURE_COOKIE` | `true` | Cookie hanya lewat HTTPS. |
| `SESSION_COOKIE` | `kasirpro-session` | Nama cookie sesi dikunci ke nilai lama agar rebrand tidak mereset sesi. Bila server lama memakai `APP_NAME=Laravel`, isi `laravel-session`. |
| `CACHE_PREFIX` | `kasirpro-cache-` | Prefix cache/rate-limit dikunci ke nilai lama. Bila server lama memakai `APP_NAME=Laravel`, isi `laravel-cache-`. |
| `QUEUE_CONNECTION` / `CACHE_STORE` / `SESSION_DRIVER` | `database` | Biarkan (worker antrean sudah disiapkan). |
| `FRONTEND_URL` | `https://kasirflow.web.id` | Sama dengan `APP_URL` (frontend & API satu domain). Dipakai untuk tautan email & CORS. |
| `API_PUBLIC_URL` | *(kosong)* | Kosongkan: `/api` dilayani dari domain yang sama. |
| `MAIL_MAILER` | `smtp` | Resend lewat SMTP (tidak perlu paket PHP tambahan). |
| `MAIL_SCHEME` | `smtps` | TLS langsung (port 465). |
| `MAIL_HOST` | `smtp.resend.com` | — |
| `MAIL_PORT` | `465` | Bila diblokir penyedia VPS, pakai `2465` (tetap `smtps`). |
| `MAIL_USERNAME` | `resend` | Memang tulisan `resend`, bukan email Anda. |
| `MAIL_PASSWORD` | `re_...` | API key Resend (langkah 4A). |
| `MAIL_FROM_ADDRESS` | `no-reply@kasirflow.web.id` | **Harus** di domain yang sudah *Verified* di Resend. |
| `MAIL_FROM_NAME` | `"${APP_NAME}"` | Biarkan. |
| `MAIL_TIMEOUT` | `10` | Batas tunggu SMTP (detik). Biarkan. |
| `PRODUCT_PHOTO_DISK` | `r2` | Foto produk ke Cloudflare R2. |
| `R2_ACCESS_KEY_ID` / `R2_SECRET_ACCESS_KEY` | … | Token R2 (langkah 4C). |
| `R2_BUCKET` | `kasirpro-foto` | Nama bucket foto. |
| `R2_ENDPOINT` | `https://<ACCOUNT_ID>.r2.cloudflarestorage.com` | Halaman token R2. |
| `R2_URL` | `https://foto.kasirflow.web.id` | Origin publik bucket (custom domain). Tanpa `/` di akhir. |
| `R2_REGION` / `R2_USE_PATH_STYLE_ENDPOINT` | `auto` / `true` | Biarkan. |
| `TURNSTILE_SITE_KEY` | `0x4AAAA...` | Site Key Turnstile (langkah 4B). |
| `TURNSTILE_SECRET_KEY` | `0x4AAAA...` | Secret Key Turnstile (rahasia). |
| `TRUSTED_PROXIES` | `cloudflare` | Nilai dari file contoh. Aman dipadukan dengan Nginx ini: Nginx sudah memulihkan IP asli dari header Cloudflare (`real_ip`), jadi Laravel menerima IP pengunjung secara langsung. Jangan tambahkan `127.0.0.1` (Nginx memakai FastCGI, bukan `proxy_pass`). |
| `SANCTUM_TOKEN_EXPIRATION_DAYS` | `30` | Lama sesi login perangkat (hari); diperpanjang otomatis saat aktif. |
| `EMAIL_VERIFY_EXPIRE_HOURS` | `24` | Masa berlaku tautan verifikasi email. |
| `API_RATE_LIMIT_PER_MINUTE`, `API_SYNC_RATE_LIMIT_PER_MINUTE`, `API_HEAVY_RATE_LIMIT_PER_MINUTE`, `PASSWORD_CHANGE_RATE_LIMIT_PER_MINUTE`, `REGISTER_RATE_LIMIT_PER_HOUR`, `FORGOT_PASSWORD_RATE_LIMIT_PER_HOUR`, `FORGOT_PASSWORD_PER_EMAIL_RATE_LIMIT_PER_HOUR`, `RESET_PASSWORD_RATE_LIMIT_PER_HOUR`, `EMAIL_VERIFY_RESEND_RATE_LIMIT_PER_HOUR`, `EMAIL_VERIFY_RATE_LIMIT_PER_MINUTE` | default | Biarkan nilai default kecuali ada alasan. |

Setelah selesai:

```bash
chmod 640 .env
```

> Jangan menampilkan isi `.env` saat berbagi layar atau mengirim tangkapan layar ke orang lain.

### 6B. `deploy/.env.frontend`

```bash
cd /var/www/kasirpro
cp deploy/.env.frontend.example deploy/.env.frontend
nano deploy/.env.frontend
```

| Variabel | Isi |
| --- | --- |
| `VITE_API_URL` | `/api` (biarkan) |
| `VITE_TURNSTILE_SITE_KEY` | Site Key Turnstile (sama dengan `TURNSTILE_SITE_KEY`). Wajib — bila kosong, server menolak semua pendaftaran & lupa sandi. |
| `VITE_PHOTO_ORIGIN` | `https://foto.kasirflow.web.id` — sama dengan `R2_URL` (agar foto ter-cache untuk offline). |

> Semua `VITE_*` ikut tertanam di JavaScript publik. **Jangan** taruh rahasia di file ini.

## 7. Pasang konfigurasi & deploy pertama

- [ ] Pasang Nginx, worker antrean, scheduler, cron backup (butuh sudo — login sebagai root
  atau user dengan sudo; argumen kedua = origin foto R2 dari langkah 4C):
  ```bash
  ssh root@IP-SERVER
  bash /var/www/kasirpro/deploy/scripts/install-config.sh kasirflow.web.id https://foto.kasirflow.web.id
  ```
  Skrip memeriksa `nginx -t`; bila gagal, konfigurasi lama dikembalikan.
- [ ] Deploy pertama, sebagai user deploy:
  ```bash
  ssh kasirpro@IP-SERVER
  bash /var/www/kasirpro/deploy/scripts/deploy.sh
  ```
  Yang dilakukan: `git pull` → `composer install` → `npm ci` + build frontend →
  cache Laravel → migrasi database → tukar frontend → reload PHP-FPM & worker → cek `/up`.
  Build pertama bisa makan 3–8 menit di VPS 2 GB.
- [ ] Output diakhiri `/up : OK` dan `halaman utama : OK`.
- [ ] Buka `https://kasirflow.web.id` di browser → muncul halaman login KasirFlow, gembok HTTPS valid.

## 8. Buat toko pertama

Seeder demo (`php artisan db:seed`) **sengaja ditolak** di production. Toko dibuat lewat aplikasi:

- [ ] Buka `https://kasirflow.web.id/daftar`, isi data pemilik & toko, selesaikan Turnstile.
- [ ] Buka email → klik tautan verifikasi → diarahkan ke halaman `/verifikasi-email`.
- [ ] Login sebagai pemilik, lengkapi produk, lalu tambah kasir di **Pengaturan → Pengguna**.

## 9. Uji coba (smoke test)

Lakukan di perangkat yang benar-benar dipakai (tablet kasir + ponsel). Centang semuanya:

- [ ] **Login** pemilik berhasil; logout & login lagi berhasil.
- [ ] **Turnstile** tampil di halaman **Daftar** dan **Lupa sandi**; tanpa menyelesaikannya, permintaan ditolak.
- [ ] **Email verifikasi** sampai (cek juga folder spam). Bila tidak: lihat langkah 15.
- [ ] **Lupa sandi** (`/lupa-sandi`): email tiba, tautan membuka form sandi baru, login dengan sandi baru berhasil.
- [ ] **Penjualan online**: tambah produk ke keranjang → bayar → transaksi muncul di Riwayat & Laporan.
- [ ] **Penjualan offline**: matikan Wi-Fi/data → lakukan 2 transaksi → nyalakan lagi →
  dalam beberapa detik transaksi tersinkron (muncul di perangkat lain/riwayat server).
- [ ] **Pemindai barcode kamera**: browser meminta izin kamera dan kamera menyala.
- [ ] **Unggah foto produk** (≤ 2 MB, JPG/PNG/WEBP): foto tampil; klik kanan → *Open image in new tab* →
  alamatnya diawali `https://foto.kasirflow.web.id/`.
- [ ] **Install PWA**: Chrome/Edge → ikon *Install* di address bar (Android: menu → *Add to Home screen*);
  aplikasi terbuka sebagai jendela sendiri. Tutup aplikasi, matikan internet, buka lagi → tetap terbuka.
- [ ] **Katalog publik / WA Order**: buka tautan katalog toko dari perangkat lain, buat pesanan → masuk ke kasir.
- [ ] **Header keamanan**: buka [securityheaders.com](https://securityheaders.com) → masukkan domain → nilai A atau lebih.
- [ ] **Konsol browser** (F12 → Console) bersih dari error `Content Security Policy`.
  Bila ada, catat domain yang diblokir (lihat langkah 15).

## 10. Pemantauan

**Lokasi log**

| Apa | Di mana |
| --- | --- |
| Error Laravel | `/var/www/kasirpro/backend/storage/logs/laravel-YYYY-MM-DD.log` |
| Akses & error Nginx | `/var/log/nginx/kasirpro.access.log`, `/var/log/nginx/kasirpro.error.log` |
| PHP-FPM | `/var/log/php8.3-fpm.log` |
| Worker antrean | `sudo journalctl -u kasirpro-queue -n 100 --no-pager` |
| Scheduler | `sudo journalctl -u kasirpro-scheduler -n 50 --no-pager` |
| Backup | `/var/log/kasirpro-backup.log` |
| MySQL | `/var/log/mysql/error.log` |

Perintah berguna: `tail -f /var/www/kasirpro/backend/storage/logs/laravel-$(date +%F).log`

**Monitor uptime (gratis)**

- [ ] Daftar di UptimeRobot atau Better Stack → buat monitor **HTTP(s)**:
  - URL: `https://kasirflow.web.id/up` — interval 5 menit
  - Notifikasi ke email/Telegram Anda.
  `/up` adalah health check bawaan Laravel: mengembalikan 200 bila aplikasi & konfigurasi sehat.

**Ruang disk & memori** (cek seminggu sekali, atau setelah ada keluhan lambat):

```bash
df -h /            # ruang disk; waspada bila "Use%" > 80%
free -h            # memori & swap
du -sh /var/backups/kasirpro /var/www/kasirpro/backend/storage/logs
sudo systemctl --failed   # layanan yang gagal
```

## 11. Backup & latihan restore

**Otomatis:** setiap malam pukul 02:30 WIB, `/usr/local/sbin/kasirpro-backup-db` membuat
`/var/backups/kasirpro/kasirpro-YYYYmmdd-HHMMSS.sql.gz` dan menghapus yang lebih tua dari 14 hari.
Backup manual kapan saja: `sudo /usr/local/sbin/kasirpro-backup-db`.

> Backup yang hanya ada di server yang sama **ikut hilang** bila VPS rusak/terhapus.
> Aktifkan salinan ke R2 di bawah. Simpan juga isi `backend/.env` di password manager —
> tanpa `APP_KEY` dan kredensial lain, backup sulit dipakai.

### Salin backup ke Cloudflare R2 (disarankan)

1. Pakai bucket privat `kasirpro-backup` + token khusus dari langkah 4C.
2. Di server sebagai root, buat konfigurasi rclone:
   ```bash
   sudo mkdir -p /root/.config/rclone
   sudo nano /root/.config/rclone/rclone.conf
   ```
   Isi (ganti nilai dalam `<...>`):
   ```ini
   [r2backup]
   type = s3
   provider = Cloudflare
   access_key_id = <ACCESS_KEY_ID token backup>
   secret_access_key = <SECRET_ACCESS_KEY token backup>
   endpoint = https://<ACCOUNT_ID>.r2.cloudflarestorage.com
   acl = private
   no_check_bucket = true
   ```
   ```bash
   sudo chmod 600 /root/.config/rclone/rclone.conf
   sudo rclone lsd r2backup:            # tes koneksi (boleh kosong, asal tidak error)
   ```
3. `sudo nano /etc/kasirpro/backup.env` → isi `RCLONE_REMOTE=r2backup:kasirpro-backup/db`.
4. Tes: `sudo /usr/local/sbin/kasirpro-backup-db` → harus muncul "Unggah selesai".
5. R2 → bucket `kasirpro-backup` → **Settings → Object lifecycle rules** → hapus objek
   setelah 30–90 hari (agar biaya tidak terus naik).

### Restore (bila data perlu dipulihkan)

```bash
ls -lh /var/backups/kasirpro/                      # pilih file
# (dari R2: sudo rclone copy r2backup:kasirpro-backup/db/<nama-file> /var/backups/kasirpro/)
sudo /usr/local/sbin/kasirpro-backup-db            # backup kondisi SEKARANG dulu, jaga-jaga
cd /var/www/kasirpro/backend
sudo -u kasirpro php artisan down
gunzip -c /var/backups/kasirpro/<nama-file>.sql.gz | sudo mysql kasirpro
sudo -u kasirpro php artisan up
```

Data yang belum tersinkron di tablet kasir (antrean offline) akan dikirim ulang otomatis.

### Latihan restore (sebulan sekali, ±5 menit)

Membuktikan backup benar-benar bisa dipakai, **tanpa** menyentuh database produksi:

```bash
F=$(ls -t /var/backups/kasirpro/*.sql.gz | head -n1); echo "$F"
sudo mysql -e "CREATE DATABASE kasirpro_restore_test"
gunzip -c "$F" | sudo mysql kasirpro_restore_test
sudo mysql -e "SELECT COUNT(*) AS toko FROM kasirpro_restore_test.stores; SELECT COUNT(*) AS transaksi FROM kasirpro_restore_test.transactions;"
sudo mysql -e "DROP DATABASE kasirpro_restore_test"
```

- [ ] Jumlahnya masuk akal (mendekati data di aplikasi) → backup sehat.

## 12. Memperbarui aplikasi

Alur rilis: kerjakan & uji di laptop → `git push` ke cabang `main` → di server:

```bash
ssh kasirpro@IP-SERVER
bash /var/www/kasirpro/deploy/scripts/deploy.sh
```

- Selama migrasi (beberapa detik) API menjawab *maintenance*; kasir tetap bisa transaksi offline.
- PWA di perangkat pengguna akan mendapat versi baru otomatis (file `index.html`, `sw.js`,
  `manifest.webmanifest` sengaja tidak di-cache oleh Nginx/Cloudflare).
- Tidak perlu *purge cache* Cloudflare setelah deploy.
- Mengubah `deploy/nginx/*`, `deploy/systemd/*`, atau `deploy/cron/*`? Jalankan ulang
  `install-config.sh` (langkah 7) sebagai root.
- Mengubah `backend/.env`? Jalankan `deploy.sh` lagi (atau minimal
  `cd backend && php artisan config:cache && sudo systemctl reload php8.3-fpm && php artisan queue:restart`).

**Rollback** (bila versi baru bermasalah) — `deploy.sh` mencetak perintah persisnya di akhir:

- Frontend saja, instan: `cd /var/www/kasirpro && mv dist dist-bad && mv dist-prev dist`
- Kode penuh: `cd /var/www/kasirpro && git checkout <commit-lama> && SKIP_PULL=1 bash deploy/scripts/deploy.sh`
  (commit sebelumnya tersimpan di `/var/www/kasirpro/.deploy-prev-commit`). Kembali normal
  dengan `git checkout main` lalu `deploy.sh`.
- Migrasi **tidak** dibatalkan otomatis. Bila perlu: backup dulu, lalu
  `php artisan migrate:rollback --step=1 --force`. Bila ragu, restore dari backup.

## 13. Catatan keamanan

- **`APP_DEBUG=false`** selalu di production (halaman error debug membocorkan rahasia). `deploy.sh` memeriksanya.
- **Jangan pernah commit `.env`** (`backend/.env`, `deploy/.env.frontend`). Keduanya sudah di-`.gitignore`.
  Simpan salinannya di password manager.
- **Jangan mengedit kode langsung di server**; `deploy.sh` akan menolak bila ada perubahan lokal.
- **Rotasi kunci** bila ada yang bocor atau anggota tim keluar:
  - Resend API key, token R2, Turnstile secret: buat baru di dashboard → ganti di `.env` → `deploy.sh` → hapus yang lama.
  - Sandi database: `sudo mysql -e "ALTER USER 'kasirpro'@'localhost' IDENTIFIED BY '<baru>';"` → `.env` → `deploy.sh`.
  - **`APP_KEY` jangan dirotasi sembarangan** — data terenkripsi & sesi lama jadi tidak terbaca.
- Login SSH hanya dengan SSH key. Setelah yakin bisa masuk sebagai `kasirpro` dengan key, Anda boleh
  mematikan login sandi: set `PasswordAuthentication no` di `/etc/ssh/sshd_config.d/99-kasirpro.conf`
  lalu `sudo systemctl reload ssh` (uji di jendela terminal baru sebelum menutup yang lama!).
- Firewall: setelah situs berjalan, batasi port 80/443 hanya untuk Cloudflare:
  `sudo /usr/local/sbin/kasirpro-update-cloudflare-ips --ufw`. Setelah itu IP VPS tidak bisa
  diakses langsung lewat web; semua harus lewat Cloudflare.
- Update keamanan Ubuntu berjalan otomatis (unattended-upgrades). Sesekali login dan jalankan
  `sudo apt update && sudo apt upgrade` lalu reboot bila diminta (`/var/run/reboot-required`).
- fail2ban melindungi SSH dari tebak-sandi. Serangan ke web ditahan Cloudflare + rate limit Laravel + Turnstile.
- Opsional lanjutan: Cloudflare **Authenticated Origin Pulls** (mTLS) dan aturan WAF rate limiting untuk `/api/auth/*`.

## 14. Perkiraan biaya

> **Perkiraan kasar, Desember 2026** — harga berubah, cek situs masing-masing.

| Komponen | Paket | Perkiraan biaya |
| --- | --- | --- |
| VPS 1–2 vCPU / 2 GB RAM (Singapura/Indonesia) | Bulanan | ± Rp80.000–Rp200.000/bulan (≈ US$5–12) |
| Domain | `.com` / `.id` / `.my.id` | ± Rp150.000–Rp400.000/tahun (`.my.id` jauh lebih murah) |
| Cloudflare (DNS, proxy, SSL, Turnstile) | Free | Rp0 |
| Cloudflare R2 | Gratis s.d. ±10 GB penyimpanan + jutaan operasi/bulan; tanpa biaya bandwidth keluar | Rp0 untuk awal; lewat batas ± US$0,015/GB/bulan |
| Resend | Free (±3.000 email/bulan, ±100/hari) | Rp0; paket berbayar bila volume naik |
| Monitor uptime (UptimeRobot/Better Stack) | Free | Rp0 |
| **Total awal** | | **± Rp100.000–Rp250.000/bulan** |

## 15. Pemecahan masalah

| Gejala | Kemungkinan penyebab & solusi |
| --- | --- |
| Cloudflare **Error 526** (invalid SSL) | Origin certificate salah/tidak terpasang, atau mode SSL bukan Full (strict). Cek `/etc/nginx/ssl/` lalu `sudo nginx -t`. |
| Cloudflare **Error 521/522** | Nginx mati atau firewall memblokir. `sudo systemctl status nginx`, `sudo ufw status`. |
| **502 Bad Gateway** di `/api` | PHP-FPM mati: `sudo systemctl status php8.3-fpm`; lihat `/var/log/nginx/kasirpro.error.log`. |
| **500** di `/api` | Lihat log Laravel. Sering: izin `storage/` (`deploy.sh` mengatur ulang), `.env` salah, cache config usang (`php artisan config:cache`). |
| Email tidak terkirim | Lihat log Laravel. Cek domain *Verified* di Resend, `MAIL_FROM_ADDRESS` memakai domain itu, port 465 diblokir → pakai `MAIL_PORT=2465`. |
| Foto tidak muncul | Konsol browser: diblokir CSP → origin foto di `install-config.sh` berbeda dengan `R2_URL`; jalankan ulang `install-config.sh` dengan origin yang benar. Upload gagal → cek `R2_*` di `.env`. |
| Turnstile tidak muncul / error 110200 | Hostname widget tidak cocok dengan domain, atau `VITE_TURNSTILE_SITE_KEY` kosong saat build (isi lalu `deploy.sh`). |
| Error `Content Security Policy` lain di konsol | Fitur Cloudflare yang menyisipkan script (Rocket Loader, Email Obfuscation, Web Analytics) — matikan (langkah 2). |
| Pengguna tidak dapat versi baru | Pastikan `curl -sI https://kasirflow.web.id/sw.js` menunjukkan `Cache-Control: no-cache`. Tutup semua tab aplikasi lalu buka lagi. |
| Build frontend gagal "Killed"/kehabisan memori | Swap belum aktif: `free -h`. Jalankan ulang `setup-server.sh`. |
| `deploy.sh`: "Tidak bisa mengubah grup .env" | Logout lalu login lagi sebagai `kasirpro` (keanggotaan grup `www-data` baru aktif setelah login ulang). |
| Semua permintaan tercatat dari IP Cloudflare | `/etc/nginx/snippets/cloudflare-realip.conf` hilang/usang: `sudo /usr/local/sbin/kasirpro-update-cloudflare-ips`. |
