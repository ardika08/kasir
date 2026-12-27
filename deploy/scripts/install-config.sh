#!/usr/bin/env bash
# =============================================================================
# KasirFlow — pasang konfigurasi server dari repo (Nginx, systemd, cron, logrotate)
# =============================================================================
# Jalankan sebagai root SETELAH repo di-clone ke /var/www/kasirpro dan
# Cloudflare Origin Certificate disimpan di /etc/nginx/ssl/:
#
#   sudo bash /var/www/kasirpro/deploy/scripts/install-config.sh kasir.tokoku.id https://foto.tokoku.id
#
# Argumen:
#   1. domain aplikasi (tanpa https://), mis. kasir.tokoku.id
#   2. origin publik foto R2 (dengan https://, tanpa garis miring di akhir),
#      mis. https://foto.tokoku.id atau https://pub-xxxx.r2.dev
#      (opsional; bila kosong, foto R2 akan DIBLOKIR oleh CSP — isi nanti dengan
#      menjalankan ulang skrip ini).
#
# Aman dijalankan ulang kapan saja (mis. setelah mengubah file di deploy/).
# =============================================================================
set -euo pipefail

APP_DIR="${APP_DIR:-/var/www/kasirpro}"
PHP_VERSION="8.3"
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
DEPLOY_DIR="$(cd "${SCRIPT_DIR}/.." && pwd)"

die() { printf '\033[1;31m[GAGAL]\033[0m %s\n' "$*" >&2; exit 1; }
log() { printf '\n\033[1;34m==> %s\033[0m\n' "$*"; }

[[ "${EUID}" -eq 0 ]] || die "Jalankan sebagai root: sudo bash $0 <domain> [origin-foto-R2]"

DOMAIN="${1:-}"
R2_ORIGIN="${2:-}"
[[ -n "${DOMAIN}" ]] || die "Domain wajib diisi. Contoh: sudo bash $0 kasir.tokoku.id https://foto.tokoku.id"
[[ "${DOMAIN}" =~ ^[A-Za-z0-9.-]+\.[A-Za-z]{2,}$ ]] || die "Domain tidak valid: ${DOMAIN} (tulis tanpa https:// dan tanpa /)"
if [[ -n "${R2_ORIGIN}" ]]; then
  R2_ORIGIN="${R2_ORIGIN%/}"
  [[ "${R2_ORIGIN}" =~ ^https://[A-Za-z0-9.-]+\.[A-Za-z]{2,}$ ]] || die "Origin foto R2 harus seperti https://foto.tokoku.id (tanpa path)."
fi

# ---------- Sertifikat ----------
for f in /etc/nginx/ssl/kasirpro-origin.pem /etc/nginx/ssl/kasirpro-origin.key; do
  [[ -s "${f}" ]] || die "File ${f} belum ada. Buat Origin Certificate di Cloudflare dulu (DEPLOY.md langkah 3)."
done
chmod 600 /etc/nginx/ssl/kasirpro-origin.key
chmod 644 /etc/nginx/ssl/kasirpro-origin.pem

# ---------- Skrip root-only ----------
log "Menyalin skrip pemeliharaan ke /usr/local/sbin (milik root)"
install -m 0755 -o root -g root "${SCRIPT_DIR}/backup-db.sh"            /usr/local/sbin/kasirpro-backup-db
install -m 0755 -o root -g root "${SCRIPT_DIR}/update-cloudflare-ips.sh" /usr/local/sbin/kasirpro-update-cloudflare-ips

# ---------- Nginx ----------
log "Memasang konfigurasi Nginx untuk ${DOMAIN}"
install -d -m 0755 /etc/nginx/snippets
# Snapshot awal IP Cloudflare (langsung diperbarui dari internet di bawah).
if [[ ! -f /etc/nginx/snippets/cloudflare-realip.conf ]]; then
  install -m 0644 "${DEPLOY_DIR}/nginx/cloudflare-realip.conf" /etc/nginx/snippets/cloudflare-realip.conf
fi

conf_tmp="$(mktemp)"
trap 'rm -f "${conf_tmp}"' EXIT
sed -e "s/kasir\.example\.com/${DOMAIN}/g" "${DEPLOY_DIR}/nginx/kasirpro.conf" > "${conf_tmp}"
if [[ -n "${R2_ORIGIN}" ]]; then
  sed -i -e "s#https://foto\.example\.com#${R2_ORIGIN}#g" "${conf_tmp}"
else
  # Tanpa origin R2: hapus placeholder agar CSP tetap valid.
  sed -i -e "s# https://foto\.example\.com##g" "${conf_tmp}"
  printf '\033[1;33m[PERINGATAN]\033[0m Origin foto R2 kosong: gambar dari R2 akan diblokir CSP sampai skrip ini dijalankan ulang dengan argumen kedua.\n'
fi
[[ -d "${APP_DIR}" ]] || die "Folder ${APP_DIR} tidak ada."
if [[ "${APP_DIR}" != "/var/www/kasirpro" ]]; then
  sed -i -e "s#/var/www/kasirpro#${APP_DIR}#g" "${conf_tmp}"
fi

site="/etc/nginx/sites-available/kasirpro.conf"
[[ -f "${site}" ]] && cp -p "${site}" "${site}.bak"
install -m 0644 "${conf_tmp}" "${site}"
ln -sfn "${site}" /etc/nginx/sites-enabled/kasirpro.conf
rm -f /etc/nginx/sites-enabled/default

if ! nginx -t; then
  echo "Konfigurasi Nginx tidak valid — mengembalikan versi sebelumnya." >&2
  if [[ -f "${site}.bak" ]]; then install -m 0644 "${site}.bak" "${site}"; else rm -f /etc/nginx/sites-enabled/kasirpro.conf; fi
  exit 1
fi
systemctl reload nginx

# Ambil daftar IP Cloudflare terbaru (tidak fatal bila internet sedang bermasalah).
/usr/local/sbin/kasirpro-update-cloudflare-ips || echo "Peringatan: gagal memperbarui IP Cloudflare, memakai snapshot." >&2

# ---------- systemd ----------
log "Memasang layanan systemd (queue worker + scheduler)"
for unit in kasirpro-queue.service kasirpro-scheduler.service kasirpro-scheduler.timer; do
  src="${DEPLOY_DIR}/systemd/${unit}"
  if [[ "${APP_DIR}" != "/var/www/kasirpro" ]]; then
    sed -e "s#/var/www/kasirpro#${APP_DIR}#g" "${src}" > "/etc/systemd/system/${unit}"
    chmod 0644 "/etc/systemd/system/${unit}"
  else
    install -m 0644 "${src}" "/etc/systemd/system/${unit}"
  fi
done
systemctl daemon-reload
systemctl enable kasirpro-scheduler.timer kasirpro-queue.service >/dev/null
systemctl start kasirpro-scheduler.timer
# Worker baru dinyalakan bila backend sudah siap (vendor + .env ada).
if [[ -f "${APP_DIR}/backend/vendor/autoload.php" && -f "${APP_DIR}/backend/.env" ]]; then
  systemctl restart kasirpro-queue.service
else
  echo "    Worker antrean akan aktif setelah deploy pertama (deploy.sh)."
fi

# ---------- cron & logrotate ----------
log "Memasang cron (backup harian, IP Cloudflare mingguan) & logrotate"
install -m 0644 -o root -g root "${DEPLOY_DIR}/cron/kasirpro"      /etc/cron.d/kasirpro
install -m 0644 -o root -g root "${DEPLOY_DIR}/logrotate/kasirpro" /etc/logrotate.d/kasirpro

# ---------- PHP-FPM ----------
systemctl reload "php${PHP_VERSION}-fpm" || true

log "Selesai."
cat <<EOF
    Nginx    : ${site}
    Domain   : https://${DOMAIN}
    Foto R2  : ${R2_ORIGIN:-(belum diisi)}
    Worker   : systemctl status kasirpro-queue
    Scheduler: systemctl list-timers kasirpro-scheduler.timer
    Cron     : /etc/cron.d/kasirpro
EOF
