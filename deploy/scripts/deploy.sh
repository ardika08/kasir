#!/usr/bin/env bash
# =============================================================================
# KasirFlow — deploy / update aplikasi (bisa diulang kapan saja)
# =============================================================================
# Jalankan sebagai user deploy (BUKAN root):
#
#   ssh kasirpro@IP-SERVER
#   bash /var/www/kasirpro/deploy/scripts/deploy.sh
#
# Strategi: "update di tempat" + build frontend ke folder terpisah lalu ditukar.
#   - Kode diambil dengan git pull (cabang main) di /var/www/kasirpro.
#   - Frontend di-build ke dist-next/ sementara dist/ lama tetap melayani
#     pengguna, lalu ditukar dalam sekejap (dist -> dist-prev, dist-next -> dist).
#   - Mode maintenance Laravel HANYA dinyalakan sebentar saat migrasi database.
#     Selama itu aplikasi kasir tetap jalan offline (transaksi masuk antrean
#     dan tersinkron otomatis setelahnya).
#   Pendekatan ini dipilih karena sederhana untuk satu VPS. Pendekatan folder
#   releases/ + symlink memang lebih "zero-downtime", tetapi menambah banyak
#   langkah (storage bersama, .env bersama, pembersihan rilis lama).
#
# Variabel opsional:
#   BRANCH=main        cabang yang di-deploy
#   SKIP_PULL=1        lewati git pull (deploy ulang kode yang sudah ada)
#   SKIP_FRONTEND=1    lewati build frontend
#
# Cara rollback: lihat bagian akhir output skrip ini atau DEPLOY.md.
# =============================================================================
set -euo pipefail

APP_DIR="${APP_DIR:-/var/www/kasirpro}"
BRANCH="${BRANCH:-main}"
PHP_VERSION="8.3"
BACKEND="${APP_DIR}/backend"
FRONTEND_ENV="${APP_DIR}/deploy/.env.frontend"

log()  { printf '\n\033[1;34m==> %s\033[0m\n' "$*"; }
info() { printf '    %s\n' "$*"; }
warn() { printf '\033[1;33m[PERINGATAN]\033[0m %s\n' "$*" >&2; }
die()  { printf '\033[1;31m[GAGAL]\033[0m %s\n' "$*" >&2; exit 1; }

[[ "${EUID}" -ne 0 ]] || die "Jangan jalankan sebagai root. Login sebagai user deploy (mis. kasirpro)."
[[ -d "${APP_DIR}/.git" ]] || die "${APP_DIR} belum berisi repo git. Clone repo dulu (DEPLOY.md langkah 5)."
cd "${APP_DIR}"

# Baca satu nilai dari backend/.env (tanpa menjalankan file itu sebagai skrip).
env_value() {
  local key="$1" line
  line="$(grep -E "^${key}=" "${BACKEND}/.env" | tail -n1 || true)"
  line="${line#*=}"
  line="${line%\"}"; line="${line#\"}"
  printf '%s' "${line}"
}

# ---------- 0. Pemeriksaan keamanan ----------
log "Memeriksa konfigurasi"
[[ -f "${BACKEND}/.env" ]] || die "backend/.env belum ada. Salin dari backend/.env.production.example lalu isi (DEPLOY.md langkah 6)."
[[ "$(env_value APP_ENV)" == "production" ]] || die "APP_ENV di backend/.env harus 'production'."
[[ "$(env_value APP_DEBUG)" == "false" ]]     || die "APP_DEBUG di backend/.env harus 'false' (kalau true, rahasia bisa bocor di halaman error)."
[[ -n "$(env_value APP_KEY)" ]]               || die "APP_KEY kosong. Jalankan: cd ${BACKEND} && php artisan key:generate"
APP_URL="$(env_value APP_URL)"
[[ "${APP_URL}" == https://* ]]               || die "APP_URL harus diawali https:// (sekarang: '${APP_URL}')."
DOMAIN="${APP_URL#https://}"; DOMAIN="${DOMAIN%%/*}"
info "Domain: ${DOMAIN}"

# ---------- 1. Ambil kode terbaru ----------
PREV_COMMIT="$(git rev-parse HEAD)"
if [[ "${SKIP_PULL:-0}" != "1" ]]; then
  log "Mengambil kode terbaru (cabang ${BRANCH})"
  if [[ -n "$(git status --porcelain --untracked-files=no)" ]]; then
    git status --short --untracked-files=no
    die "Ada file yang diubah langsung di server. Jangan edit kode di server; batalkan dengan 'git checkout -- <file>' lalu ulangi."
  fi
  git fetch --prune origin "${BRANCH}"
  git checkout -q "${BRANCH}"
  git merge --ff-only "origin/${BRANCH}"
fi
NEW_COMMIT="$(git rev-parse HEAD)"
info "Sebelum: ${PREV_COMMIT:0:10}  ->  Sekarang: ${NEW_COMMIT:0:10}"
echo "${PREV_COMMIT}" > "${APP_DIR}/.deploy-prev-commit"

# ---------- 2. Backend: dependensi PHP ----------
log "composer install (tanpa paket dev)"
cd "${BACKEND}"
composer install --no-dev --optimize-autoloader --no-interaction --prefer-dist --no-progress

# Izin tulis storage/ & bootstrap/cache untuk PHP-FPM (www-data) dan user deploy.
# ACL default membuat file baru otomatis bisa ditulis keduanya.
mkdir -p storage/framework/{cache/data,sessions,views} storage/logs storage/app/public bootstrap/cache
if ! getfacl -p storage 2>/dev/null | grep -q '^default:user:www-data:rwx'; then
  info "Menyetel ACL storage/ & bootstrap/cache (sekali saja)"
  setfacl -R  -m u:www-data:rwX -m "u:$(id -un):rwX" storage bootstrap/cache 2>/dev/null || warn "Sebagian file tidak bisa di-ACL (milik www-data); biasanya aman."
  setfacl -dR -m u:www-data:rwX -m "u:$(id -un):rwX" storage bootstrap/cache 2>/dev/null || true
fi
# .env hanya boleh dibaca pemilik & grup www-data.
chmod 640 .env
chgrp www-data .env 2>/dev/null || warn "Tidak bisa mengubah grup .env ke www-data (pastikan user ini anggota grup www-data, lalu login ulang)."

# ---------- 3. Frontend: build ke dist-next (dist lama tetap melayani) ----------
cd "${APP_DIR}"
if [[ "${SKIP_FRONTEND:-0}" != "1" ]]; then
  log "Build frontend"
  if [[ -f "${FRONTEND_ENV}" ]]; then
    # Variabel VITE_* diekspor ke lingkungan; Vite membacanya saat build.
    set -a
    # shellcheck disable=SC1090
    . "${FRONTEND_ENV}"
    set +a
  else
    warn "deploy/.env.frontend tidak ada — memakai nilai default build."
  fi
  if [[ -z "${VITE_TURNSTILE_SITE_KEY:-}" ]]; then
    die "VITE_TURNSTILE_SITE_KEY kosong. Isi di deploy/.env.frontend (site key Turnstile, BUKAN secret key)."
  fi
  backend_site_key="$(env_value TURNSTILE_SITE_KEY)"
  if [[ -n "${backend_site_key}" && "${backend_site_key}" != "${VITE_TURNSTILE_SITE_KEY}" ]]; then
    warn "VITE_TURNSTILE_SITE_KEY berbeda dengan TURNSTILE_SITE_KEY di backend/.env — biasanya keduanya sama."
  fi
  r2_url="$(env_value R2_URL)"; r2_url="${r2_url%/}"
  if [[ "$(env_value PRODUCT_PHOTO_DISK)" == "r2" && "${VITE_PHOTO_ORIGIN:-}" != "${r2_url}" ]]; then
    warn "VITE_PHOTO_ORIGIN ('${VITE_PHOTO_ORIGIN:-}') berbeda dengan R2_URL ('${r2_url}'). Foto mungkin tidak ter-cache untuk offline."
  fi

  npm ci --no-audit --no-fund
  rm -rf dist-next
  # "npm run build" = tsc -b && vite build; argumen setelah -- diteruskan ke vite build.
  npm run build -- --outDir dist-next --emptyOutDir
  [[ -s dist-next/index.html ]] || die "Build gagal: dist-next/index.html tidak ada."

  # Simpan aset lama (≤14 hari) agar tab yang masih membuka versi lama tidak
  # gagal memuat potongan JS yang di-lazy-load. File lama tidak menimpa yang baru.
  if [[ -d dist/assets ]]; then
    find dist/assets -maxdepth 1 -type f -mtime -14 -exec cp -p -n {} dist-next/assets/ \; 2>/dev/null || true
  fi
  FRONTEND_READY=1
else
  FRONTEND_READY=0
fi

# ---------- 4. Cache konfigurasi Laravel ----------
# Dibangun SEBELUM migrasi supaya migrasi memakai konfigurasi terbaru.
# (Sengaja tidak memakai optimize:clear karena itu juga mengosongkan cache
# aplikasi, termasuk hitungan rate limit.)
cd "${BACKEND}"
log "Membangun cache Laravel"
php artisan config:cache
php artisan route:cache
php artisan view:cache
php artisan event:cache
if [[ ! -L public/storage ]]; then
  php artisan storage:link
fi
# opcache.validate_timestamps=0 -> PHP-FPM baru memakai kode baru setelah reload.
sudo -n /usr/bin/systemctl reload "php${PHP_VERSION}-fpm"

# ---------- 5. Migrasi database (maintenance mode singkat) ----------
log "Migrasi database"
php artisan down --retry=15 || true
if ! php artisan migrate --force --no-interaction; then
  cat >&2 <<EOF

[GAGAL] Migrasi database gagal. Aplikasi SENGAJA dibiarkan dalam mode maintenance
agar data tidak rusak. Kasir tetap bisa transaksi offline.
  1. Baca pesan error di atas & storage/logs/laravel-*.log
  2. Perbaiki, lalu jalankan deploy.sh lagi; ATAU kembalikan versi lama:
       cd ${APP_DIR} && git checkout ${PREV_COMMIT} && SKIP_PULL=1 bash deploy/scripts/deploy.sh
  3. Untuk membuka aplikasi tanpa memperbaiki (tidak disarankan):
       cd ${BACKEND} && php artisan up
EOF
  exit 1
fi

php artisan up

# ---------- 6. Tukar frontend (setelah API baru siap) ----------
cd "${APP_DIR}"
if [[ "${FRONTEND_READY}" == "1" ]]; then
  log "Mengaktifkan frontend baru"
  rm -rf dist-prev
  [[ -d dist ]] && mv dist dist-prev
  mv dist-next dist
  info "dist/ = versi baru, dist-prev/ = versi sebelumnya (untuk rollback cepat)."
fi

# ---------- 7. Restart layanan ----------
log "Me-reload PHP-FPM & worker antrean"
sudo -n /usr/bin/systemctl reload "php${PHP_VERSION}-fpm"   # membersihkan opcache
# Worker menyelesaikan job yang sedang jalan, keluar, lalu dinyalakan ulang systemd.
(cd "${BACKEND}" && php artisan queue:restart)
if ! systemctl is-active --quiet kasirpro-queue; then
  sudo -n /usr/bin/systemctl restart kasirpro-queue 2>/dev/null \
    || warn "kasirpro-queue belum terpasang/aktif (jalankan install-config.sh)."
fi

# ---------- 8. Cek kesehatan ----------
log "Cek kesehatan"
# Origin Certificate tidak dipercaya browser/curl secara langsung (hanya oleh
# Cloudflare), jadi pemeriksaan lokal memakai -k + --resolve ke 127.0.0.1.
curl_local() { curl -fsS -k --max-time 15 --resolve "${DOMAIN}:443:127.0.0.1" "$@"; }
ok=1
for i in 1 2 3 4 5; do
  if curl_local -o /dev/null "https://${DOMAIN}/up"; then ok=0; break; fi
  sleep 2
done
if (( ok != 0 )); then
  warn "/up TIDAK merespons 200. Cek: sudo tail -n 50 /var/log/nginx/kasirpro.error.log dan ${BACKEND}/storage/logs/"
else
  info "/up            : OK"
fi
if curl_local "https://${DOMAIN}/" | grep -q '<div id="root">'; then
  info "halaman utama  : OK"
else
  warn "Halaman utama tidak mengembalikan index.html yang benar."
  ok=1
fi

cat <<EOF

------------------------------------------------------------------------
Deploy selesai: ${NEW_COMMIT:0:10}  ($(git log -1 --format=%s))

ROLLBACK bila ada masalah:
  • Frontend saja (cepat):  cd ${APP_DIR} && rm -rf dist-bad && mv dist dist-bad && mv dist-prev dist
  • Kode penuh:             cd ${APP_DIR} && git checkout ${PREV_COMMIT:0:10} && SKIP_PULL=1 bash deploy/scripts/deploy.sh
    (kembali ke main nanti: git checkout main lalu deploy.sh seperti biasa)
  • Migrasi yang baru jalan TIDAK otomatis dibatalkan. Bila memang perlu:
      cd ${BACKEND} && php artisan migrate:rollback --step=1 --force
    Lakukan backup dulu: sudo /usr/local/sbin/kasirpro-backup-db
------------------------------------------------------------------------
EOF
exit "${ok}"
