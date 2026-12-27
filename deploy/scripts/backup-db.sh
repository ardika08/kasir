#!/usr/bin/env bash
# =============================================================================
# KasirFlow — backup database harian (mysqldump + gzip, simpan 14 hari)
# =============================================================================
# Dijalankan otomatis tiap malam oleh /etc/cron.d/kasirpro sebagai root lewat
# salinan /usr/local/sbin/kasirpro-backup-db. Bisa juga manual kapan saja:
#
#   sudo /usr/local/sbin/kasirpro-backup-db
#
# Sumber pengaturan (dibuat oleh setup-server.sh, TIDAK ada rahasia di skrip ini):
#   /etc/kasirpro/backup.env          DB_NAME, BACKUP_DIR, RETENTION_DAYS, RCLONE_REMOTE
#   /etc/kasirpro/mysql-backup.cnf    user & sandi database khusus backup (chmod 600)
#
# Salinan di luar server (SANGAT disarankan): isi RCLONE_REMOTE di backup.env,
# mis. "r2backup:kasirpro-backups/db", setelah mengatur rclone (lihat DEPLOY.md).
#
# --- CARA RESTORE (ringkas; versi lengkap di DEPLOY.md) ---
#   1. Pilih file:   ls -lh /var/backups/kasirpro/
#   2. Maintenance:  cd /var/www/kasirpro/backend && sudo -u kasirpro php artisan down
#   3. Pulihkan:     gunzip -c /var/backups/kasirpro/kasirpro-YYYYmmdd-HHMMSS.sql.gz | sudo mysql kasirpro
#   4. Buka lagi:    sudo -u kasirpro php artisan up
# =============================================================================
set -euo pipefail

CONFIG_FILE="${CONFIG_FILE:-/etc/kasirpro/backup.env}"
CNF_FILE="${CNF_FILE:-/etc/kasirpro/mysql-backup.cnf}"

[[ "${EUID}" -eq 0 ]] || { echo "Jalankan sebagai root (sudo)." >&2; exit 1; }
[[ -r "${CONFIG_FILE}" ]] || { echo "File pengaturan ${CONFIG_FILE} tidak ada (jalankan setup-server.sh)." >&2; exit 1; }
[[ -r "${CNF_FILE}" ]]    || { echo "File kredensial ${CNF_FILE} tidak ada (jalankan setup-server.sh)." >&2; exit 1; }

# Nilai default, lalu ditimpa backup.env.
DB_NAME="kasirpro"
BACKUP_DIR="/var/backups/kasirpro"
RETENTION_DAYS=14
RCLONE_REMOTE=""
# shellcheck disable=SC1090
. "${CONFIG_FILE}"

umask 077
install -d -m 0750 "${BACKUP_DIR}"

stamp="$(date -u '+%Y%m%d-%H%M%S')"
target="${BACKUP_DIR}/${DB_NAME}-${stamp}.sql.gz"
partial="${target}.partial"

echo "[$(date -u '+%F %T UTC')] Backup ${DB_NAME} -> ${target}"

# --single-transaction : snapshot konsisten tanpa mengunci tabel (InnoDB)
# --quick              : streaming baris, hemat RAM
# --no-tablespaces     : tidak butuh hak PROCESS
# pipefail memastikan kegagalan mysqldump membuat skrip gagal (bukan file kosong).
dump_opts=(--single-transaction --quick --no-tablespaces --triggers --default-character-set=utf8mb4)
# --set-gtid-purged hanya dikenal mysqldump MySQL (bukan MariaDB).
if ! mysqldump --version 2>/dev/null | grep -qi mariadb; then
  dump_opts+=(--set-gtid-purged=OFF)
fi

if ! mysqldump --defaults-extra-file="${CNF_FILE}" "${dump_opts[@]}" "${DB_NAME}" | gzip -6 > "${partial}"; then
  rm -f "${partial}"
  echo "Backup GAGAL (mysqldump error, lihat pesan di atas)." >&2
  exit 1
fi

# Verifikasi: arsip gzip utuh & berisi akhir dump.
gzip -t "${partial}"
if ! gunzip -c "${partial}" | tail -n 3 | grep -q "Dump completed"; then
  rm -f "${partial}"
  echo "Backup GAGAL: dump tidak lengkap." >&2
  exit 1
fi
mv "${partial}" "${target}"
echo "Ukuran: $(du -h "${target}" | cut -f1)"

# Hapus backup lokal yang lebih tua dari RETENTION_DAYS hari.
find "${BACKUP_DIR}" -maxdepth 1 -type f -name "${DB_NAME}-*.sql.gz" -mtime "+${RETENTION_DAYS}" -print -delete

# Salin ke luar server (opsional).
if [[ -n "${RCLONE_REMOTE}" ]]; then
  if command -v rclone >/dev/null 2>&1; then
    echo "Mengunggah ke ${RCLONE_REMOTE} ..."
    # --s3-no-check-bucket: token R2 cukup hak Object Read & Write (tanpa membuat bucket).
    rclone copy "${target}" "${RCLONE_REMOTE}" --s3-no-check-bucket --retries 3
    echo "Unggah selesai. (Atur Lifecycle rule di bucket R2 untuk menghapus file lama.)"
  else
    echo "PERINGATAN: RCLONE_REMOTE diisi tetapi rclone tidak terpasang." >&2
  fi
fi

echo "[$(date -u '+%F %T UTC')] Backup selesai."
