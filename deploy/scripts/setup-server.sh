#!/usr/bin/env bash
# =============================================================================
# KasirFlow — persiapan server PERTAMA KALI (Ubuntu 24.04 LTS)
# =============================================================================
# Jalankan sebagai root di VPS baru:
#
#   sudo bash setup-server.sh
#
# Aman dijalankan ulang (idempotent): langkah yang sudah selesai dilewati.
#
# Yang dikerjakan:
#   1. Paket sistem: nginx, PHP 8.3-FPM + ekstensi Laravel, MySQL 8 (atau
#      MariaDB), Composer, Node.js LTS, git, acl, ufw, fail2ban, rclone.
#   2. Swap 2 GB bila RAM kecil dan belum ada swap (build frontend butuh memori).
#   3. User deploy (default "kasirpro") + folder aplikasi /var/www/kasirpro.
#   4. Database + user database (kata sandi dibuat acak & DITAMPILKAN SEKALI).
#   5. Firewall ufw (SSH, 80, 443), fail2ban untuk SSH, update keamanan otomatis.
#   6. Tuning PHP-FPM & MySQL untuk VPS 1–2 vCPU / 2 GB RAM.
#
# Pengaturan lewat variabel lingkungan (opsional), contoh:
#   sudo DB_ENGINE=mariadb CF_ONLY_FIREWALL=1 bash setup-server.sh
#
# Skrip ini TIDAK berisi rahasia apa pun.
# =============================================================================
set -euo pipefail

# ---------- Pengaturan (boleh diubah lewat env) ----------
DEPLOY_USER="${DEPLOY_USER:-kasirpro}"        # user Linux pemilik kode aplikasi
APP_DIR="${APP_DIR:-/var/www/kasirpro}"       # lokasi repo di server
DB_ENGINE="${DB_ENGINE:-mysql}"               # mysql (MySQL 8.0) atau mariadb (10.11)
DB_NAME="${DB_NAME:-kasirpro}"
DB_USER="${DB_USER:-kasirpro}"
DB_BACKUP_USER="${DB_BACKUP_USER:-kasirpro_backup}"
# Node 20 sudah end-of-life sejak April 2026, jadi default ke Node 22 LTS.
# Vite 6 mendukung Node 20.19+/22.12+. Ganti ke 24 bila ingin LTS terbaru.
NODE_MAJOR="${NODE_MAJOR:-22}"
SSH_PORT="${SSH_PORT:-22}"
# 1 = port 80/443 hanya menerima koneksi dari IP Cloudflare (disarankan setelah
#     situs berjalan normal lewat Cloudflare). 0 = terbuka untuk semua.
CF_ONLY_FIREWALL="${CF_ONLY_FIREWALL:-0}"
SWAP_SIZE="${SWAP_SIZE:-2G}"

PHP_VERSION="8.3"
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"

log()  { printf '\n\033[1;34m==> %s\033[0m\n' "$*"; }
info() { printf '    %s\n' "$*"; }
warn() { printf '\033[1;33m[PERINGATAN]\033[0m %s\n' "$*" >&2; }
die()  { printf '\033[1;31m[GAGAL]\033[0m %s\n' "$*" >&2; exit 1; }

# ---------- Pemeriksaan awal ----------
[[ "${EUID}" -eq 0 ]] || die "Jalankan sebagai root: sudo bash $0"

if [[ -r /etc/os-release ]]; then
  # shellcheck disable=SC1091
  . /etc/os-release
  if [[ "${ID:-}" != "ubuntu" || "${VERSION_ID:-}" != "24.04" ]]; then
    warn "Skrip ini diuji untuk Ubuntu 24.04, server ini: ${PRETTY_NAME:-tidak diketahui}. Lanjut dengan risiko sendiri."
  fi
fi

case "${DB_ENGINE}" in
  mysql|mariadb) ;;
  *) die "DB_ENGINE harus 'mysql' atau 'mariadb' (sekarang: ${DB_ENGINE})" ;;
esac

export DEBIAN_FRONTEND=noninteractive

# ---------- 1. Paket sistem ----------
log "Memperbarui daftar paket & memasang paket dasar"
apt-get update -y
apt-get upgrade -y
apt-get install -y \
  ca-certificates curl gnupg unzip zip git acl jq \
  ufw fail2ban unattended-upgrades \
  nginx rclone

log "Memasang PHP ${PHP_VERSION}-FPM + ekstensi"
# mbstring/xml/curl/zip/intl/bcmath: kebutuhan umum Laravel & Composer
# mysql: koneksi MySQL/MariaDB (PDO)
# gd: ProductPhotoService memperkecil & mengonversi foto produk (JPEG/PNG/WEBP)
# opcache: performa
apt-get install -y \
  "php${PHP_VERSION}-fpm" "php${PHP_VERSION}-cli" "php${PHP_VERSION}-common" \
  "php${PHP_VERSION}-mbstring" "php${PHP_VERSION}-xml" "php${PHP_VERSION}-curl" \
  "php${PHP_VERSION}-zip" "php${PHP_VERSION}-intl" "php${PHP_VERSION}-bcmath" \
  "php${PHP_VERSION}-mysql" "php${PHP_VERSION}-gd" "php${PHP_VERSION}-opcache" \
  "php${PHP_VERSION}-readline"

log "Memasang server database (${DB_ENGINE})"
if [[ "${DB_ENGINE}" == "mysql" ]]; then
  apt-get install -y mysql-server
  DB_SERVICE="mysql"
  DB_CONF_DIR="/etc/mysql/mysql.conf.d"
else
  apt-get install -y mariadb-server
  DB_SERVICE="mariadb"
  DB_CONF_DIR="/etc/mysql/mariadb.conf.d"
fi
systemctl enable --now "${DB_SERVICE}"

log "Memasang Composer"
if ! command -v composer >/dev/null 2>&1; then
  tmp_dir="$(mktemp -d)"
  expected_sig="$(curl -fsSL https://composer.github.io/installer.sig)"
  curl -fsSL https://getcomposer.org/installer -o "${tmp_dir}/composer-setup.php"
  actual_sig="$(php -r "echo hash_file('sha384', '${tmp_dir}/composer-setup.php');")"
  [[ "${expected_sig}" == "${actual_sig}" ]] || die "Tanda tangan installer Composer tidak cocok, dibatalkan."
  php "${tmp_dir}/composer-setup.php" --quiet --install-dir=/usr/local/bin --filename=composer
  rm -rf "${tmp_dir}"
else
  info "Composer sudah ada: $(composer --version 2>/dev/null | head -n1)"
fi

log "Memasang Node.js ${NODE_MAJOR}.x (NodeSource)"
current_node_major=""
if command -v node >/dev/null 2>&1; then
  current_node_major="$(node -p 'process.versions.node.split(".")[0]')"
fi
if [[ "${current_node_major}" != "${NODE_MAJOR}" ]]; then
  install -d -m 0755 /etc/apt/keyrings
  curl -fsSL https://deb.nodesource.com/gpgkey/nodesource-repo.gpg.key \
    | gpg --dearmor --yes -o /etc/apt/keyrings/nodesource.gpg
  echo "deb [signed-by=/etc/apt/keyrings/nodesource.gpg] https://deb.nodesource.com/node_${NODE_MAJOR}.x nodistro main" \
    > /etc/apt/sources.list.d/nodesource.list
  apt-get update -y
  apt-get install -y nodejs
else
  info "Node.js $(node --version) sudah terpasang."
fi

# ---------- 2. Swap ----------
log "Memeriksa swap"
mem_kb="$(awk '/^MemTotal:/ {print $2}' /proc/meminfo)"
# VPS "2 GB" biasanya terbaca ~1,9 GiB. Di bawah 3 GiB kita tambah swap supaya
# "npm run build" (TypeScript + Vite) tidak dibunuh karena kehabisan memori.
if [[ -z "$(swapon --show --noheadings)" ]] && (( mem_kb < 3 * 1024 * 1024 )); then
  if [[ ! -f /swapfile ]]; then
    fallocate -l "${SWAP_SIZE}" /swapfile || dd if=/dev/zero of=/swapfile bs=1M count=2048
    chmod 600 /swapfile
    mkswap /swapfile
  fi
  swapon /swapfile
  grep -q '^/swapfile ' /etc/fstab || echo '/swapfile none swap sw 0 0' >> /etc/fstab
  echo 'vm.swappiness=10' > /etc/sysctl.d/99-kasirpro-swap.conf
  sysctl -p /etc/sysctl.d/99-kasirpro-swap.conf >/dev/null
  info "Swap ${SWAP_SIZE} aktif."
else
  info "Swap sudah ada atau RAM cukup besar, dilewati."
fi

# ---------- 3. User deploy & folder aplikasi ----------
log "Menyiapkan user deploy '${DEPLOY_USER}' dan folder ${APP_DIR}"
if ! id "${DEPLOY_USER}" >/dev/null 2>&1; then
  adduser --disabled-password --gecos "KasirFlow deploy" "${DEPLOY_USER}"
fi
# Masuk grup www-data supaya bisa berbagi akses ke storage/ & bootstrap/cache.
usermod -aG www-data "${DEPLOY_USER}"

# Salin kunci SSH root ke user deploy (bila user deploy belum punya), agar
# Anda bisa login langsung: ssh kasirpro@IP-SERVER
deploy_home="$(getent passwd "${DEPLOY_USER}" | cut -d: -f6)"
if [[ -s /root/.ssh/authorized_keys && ! -s "${deploy_home}/.ssh/authorized_keys" ]]; then
  install -d -m 700 -o "${DEPLOY_USER}" -g "${DEPLOY_USER}" "${deploy_home}/.ssh"
  install -m 600 -o "${DEPLOY_USER}" -g "${DEPLOY_USER}" /root/.ssh/authorized_keys "${deploy_home}/.ssh/authorized_keys"
  info "Kunci SSH root disalin ke ${DEPLOY_USER}."
fi

install -d -m 0755 /var/www
if [[ ! -d "${APP_DIR}" ]]; then
  install -d -m 0755 -o "${DEPLOY_USER}" -g "${DEPLOY_USER}" "${APP_DIR}"
fi
install -d -m 0750 /etc/kasirpro
install -d -m 0700 /etc/nginx/ssl
install -d -m 0750 /var/backups/kasirpro

# Izin sudo TERBATAS untuk deploy.sh (tanpa kata sandi, hanya perintah ini).
sudoers_file="/etc/sudoers.d/kasirpro-deploy"
cat > "${sudoers_file}.tmp" <<EOF
# Dibuat oleh setup-server.sh — user deploy boleh me-reload layanan KasirFlow saja.
${DEPLOY_USER} ALL=(root) NOPASSWD: /usr/bin/systemctl reload php${PHP_VERSION}-fpm, /usr/bin/systemctl restart php${PHP_VERSION}-fpm, /usr/bin/systemctl reload nginx, /usr/bin/systemctl restart kasirpro-queue, /usr/bin/systemctl status kasirpro-queue
EOF
visudo -cf "${sudoers_file}.tmp" >/dev/null || die "File sudoers tidak valid."
install -m 0440 "${sudoers_file}.tmp" "${sudoers_file}"
rm -f "${sudoers_file}.tmp"

# ---------- 4. PHP tuning ----------
log "Mengatur PHP-FPM"
cat > "/etc/php/${PHP_VERSION}/fpm/conf.d/99-kasirpro.ini" <<'EOF'
; KasirFlow — dibuat oleh setup-server.sh
; Foto produk maks 2 MB (validasi Laravel); beri ruang untuk multipart & JSON sync.
upload_max_filesize = 8M
post_max_size = 10M
; GD perlu memori saat memperkecil foto beresolusi besar.
memory_limit = 256M
max_execution_time = 60
expose_php = Off
opcache.enable = 1
opcache.memory_consumption = 128
opcache.interned_strings_buffer = 16
opcache.max_accelerated_files = 20000
; Kode hanya berubah saat deploy; deploy.sh me-reload PHP-FPM untuk membersihkan opcache.
opcache.validate_timestamps = 0
EOF

pool_conf="/etc/php/${PHP_VERSION}/fpm/pool.d/www.conf"
# Proses PHP-FPM ~40–60 MB/proses -> 10 proses cukup untuk RAM 2 GB.
sed -i \
  -e 's/^pm = .*/pm = dynamic/' \
  -e 's/^pm.max_children = .*/pm.max_children = 10/' \
  -e 's/^pm.start_servers = .*/pm.start_servers = 3/' \
  -e 's/^pm.min_spare_servers = .*/pm.min_spare_servers = 2/' \
  -e 's/^pm.max_spare_servers = .*/pm.max_spare_servers = 5/' \
  -e 's/^;\?pm.max_requests = .*/pm.max_requests = 500/' \
  "${pool_conf}"
systemctl enable "php${PHP_VERSION}-fpm"
systemctl restart "php${PHP_VERSION}-fpm"

# ---------- 5. Database ----------
log "Mengatur ${DB_ENGINE} untuk RAM kecil"
if [[ "${DB_ENGINE}" == "mysql" ]]; then
  cat > "${DB_CONF_DIR}/99-kasirpro.cnf" <<'EOF'
# KasirFlow — dibuat oleh setup-server.sh (VPS 2 GB RAM)
[mysqld]
bind-address = 127.0.0.1
mysqlx = OFF
innodb_buffer_pool_size = 256M
max_connections = 60
performance_schema = OFF
character-set-server = utf8mb4
collation-server = utf8mb4_unicode_ci
EOF
else
  cat > "${DB_CONF_DIR}/99-kasirpro.cnf" <<'EOF'
# KasirFlow — dibuat oleh setup-server.sh (VPS 2 GB RAM)
[mysqld]
bind-address = 127.0.0.1
innodb_buffer_pool_size = 256M
max_connections = 60
performance_schema = OFF
character-set-server = utf8mb4
collation-server = utf8mb4_unicode_ci
EOF
fi
systemctl restart "${DB_SERVICE}"

log "Membuat database '${DB_NAME}' dan user '${DB_USER}'"
mysql_root() { mysql --protocol=socket -uroot "$@"; }   # root lewat auth_socket

mysql_root -e "CREATE DATABASE IF NOT EXISTS \`${DB_NAME}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;"

app_user_exists="$(mysql_root -N -B -e "SELECT COUNT(*) FROM mysql.user WHERE user='${DB_USER}' AND host='localhost';")"
DB_PASSWORD_NEW=""
if [[ "${app_user_exists}" == "0" ]]; then
  DB_PASSWORD_NEW="$(openssl rand -hex 24)"
  mysql_root -e "CREATE USER '${DB_USER}'@'localhost' IDENTIFIED BY '${DB_PASSWORD_NEW}';"
fi
# Hak akses penuh hanya pada database aplikasi (perlu untuk migrasi).
mysql_root -e "GRANT ALL PRIVILEGES ON \`${DB_NAME}\`.* TO '${DB_USER}'@'localhost';"

# User khusus backup (hanya baca). Kata sandinya disimpan di file milik root
# yang dipakai backup-db.sh, jadi Anda tidak perlu mencatatnya.
backup_cnf="/etc/kasirpro/mysql-backup.cnf"
backup_user_exists="$(mysql_root -N -B -e "SELECT COUNT(*) FROM mysql.user WHERE user='${DB_BACKUP_USER}' AND host='localhost';")"
if [[ "${backup_user_exists}" == "0" || ! -s "${backup_cnf}" ]]; then
  backup_pw="$(openssl rand -hex 24)"
  if [[ "${backup_user_exists}" == "0" ]]; then
    mysql_root -e "CREATE USER '${DB_BACKUP_USER}'@'localhost' IDENTIFIED BY '${backup_pw}';"
  else
    mysql_root -e "ALTER USER '${DB_BACKUP_USER}'@'localhost' IDENTIFIED BY '${backup_pw}';"
  fi
  umask 077
  cat > "${backup_cnf}" <<EOF
# Dibuat oleh setup-server.sh — kredensial user backup (hanya-baca). Jangan dibagikan.
[client]
user=${DB_BACKUP_USER}
password=${backup_pw}
host=localhost
EOF
  umask 022
  chmod 600 "${backup_cnf}"
  unset backup_pw
fi
mysql_root -e "GRANT SELECT, SHOW VIEW, TRIGGER, LOCK TABLES, EVENT ON \`${DB_NAME}\`.* TO '${DB_BACKUP_USER}'@'localhost';"
mysql_root -e "FLUSH PRIVILEGES;"

# Nama database untuk backup-db.sh (bukan rahasia).
if [[ ! -f /etc/kasirpro/backup.env ]]; then
  cat > /etc/kasirpro/backup.env <<EOF
# Pengaturan backup-db.sh. Lihat DEPLOY.md bagian "Backup".
DB_NAME=${DB_NAME}
BACKUP_DIR=/var/backups/kasirpro
RETENTION_DAYS=14
# Isi untuk menyalin backup ke Cloudflare R2 lewat rclone, contoh:
# RCLONE_REMOTE=r2backup:kasirpro-backups/db
RCLONE_REMOTE=
EOF
  chmod 640 /etc/kasirpro/backup.env
fi

# ---------- 6. Nginx dasar ----------
log "Menyiapkan Nginx"
rm -f /etc/nginx/sites-enabled/default
systemctl enable nginx
# Konfigurasi situs dipasang nanti oleh install-config.sh (butuh sertifikat & domain).

# ---------- 7. Firewall, fail2ban, update otomatis ----------
log "Mengatur firewall (ufw)"
ufw default deny incoming >/dev/null
ufw default allow outgoing >/dev/null
ufw allow "${SSH_PORT}/tcp" comment 'ssh' >/dev/null
if [[ "${CF_ONLY_FIREWALL}" == "1" ]]; then
  touch /etc/kasirpro/cf-only-firewall
  if [[ -x "${SCRIPT_DIR}/update-cloudflare-ips.sh" || -f "${SCRIPT_DIR}/update-cloudflare-ips.sh" ]]; then
    bash "${SCRIPT_DIR}/update-cloudflare-ips.sh" --ufw-only
  else
    warn "update-cloudflare-ips.sh tidak ditemukan di sebelah skrip ini; port 80/443 dibuka untuk semua."
    ufw allow 80/tcp >/dev/null; ufw allow 443/tcp >/dev/null
  fi
else
  ufw allow 80/tcp comment 'http' >/dev/null
  ufw allow 443/tcp comment 'https' >/dev/null
fi
ufw --force enable >/dev/null
ufw status verbose | sed 's/^/    /'

log "Mengatur fail2ban (proteksi brute-force SSH)"
# Catatan: lalu lintas web lewat Cloudflare, jadi fail2ban TIDAK dipakai untuk
# Nginx (yang terlihat di firewall hanyalah IP Cloudflare). Perlindungan web
# memakai rate limit Laravel + Turnstile + fitur keamanan Cloudflare.
cat > /etc/fail2ban/jail.d/kasirpro.local <<EOF
[sshd]
enabled  = true
port     = ${SSH_PORT}
backend  = systemd
maxretry = 5
findtime = 10m
bantime  = 1h
EOF
systemctl enable --now fail2ban
systemctl restart fail2ban

log "Mengaktifkan update keamanan otomatis"
cat > /etc/apt/apt.conf.d/20auto-upgrades <<'EOF'
APT::Periodic::Update-Package-Lists "1";
APT::Periodic::Unattended-Upgrade "1";
APT::Periodic::AutocleanInterval "7";
EOF
systemctl enable --now unattended-upgrades

# ---------- Ringkasan ----------
log "Selesai. Ringkasan:"
info "PHP     : $(php -r 'echo PHP_VERSION;')"
info "Node    : $(node --version)   npm: $(npm --version)"
info "Composer: $(composer --version 2>/dev/null | awk '{print $3}')"
info "DB      : ${DB_ENGINE} — database '${DB_NAME}', user '${DB_USER}'"
info "Folder  : ${APP_DIR} (milik ${DEPLOY_USER})"

if [[ -n "${DB_PASSWORD_NEW}" ]]; then
  printf '\n\033[1;32m************************************************************\033[0m\n'
  printf '\033[1;32m  KATA SANDI DATABASE (HANYA DITAMPILKAN SEKALI INI):\033[0m\n\n'
  printf '    DB_DATABASE=%s\n' "${DB_NAME}"
  printf '    DB_USERNAME=%s\n' "${DB_USER}"
  printf '    DB_PASSWORD=%s\n\n' "${DB_PASSWORD_NEW}"
  printf '  Salin ke password manager SEKARANG, lalu ke backend/.env.\n'
  printf '\033[1;32m************************************************************\033[0m\n'
else
  info "User database '${DB_USER}' sudah ada sebelumnya — kata sandinya tidak diubah/ditampilkan."
  info "Lupa? Ganti dengan: sudo mysql -e \"ALTER USER '${DB_USER}'@'localhost' IDENTIFIED BY 'sandi-baru';\""
fi

cat <<EOF

Langkah berikutnya (lihat DEPLOY.md):
  1. Simpan Cloudflare Origin Certificate ke /etc/nginx/ssl/kasirpro-origin.pem dan .key
  2. Login sebagai ${DEPLOY_USER}, clone repo ke ${APP_DIR}
  3. Isi ${APP_DIR}/backend/.env dan ${APP_DIR}/deploy/.env.frontend
  4. sudo bash ${APP_DIR}/deploy/scripts/install-config.sh <domain> <origin-foto-R2>
  5. bash ${APP_DIR}/deploy/scripts/deploy.sh   (sebagai ${DEPLOY_USER})
EOF
