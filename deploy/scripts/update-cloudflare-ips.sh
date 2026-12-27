#!/usr/bin/env bash
# =============================================================================
# KasirFlow — perbarui daftar IP Cloudflare
# =============================================================================
# Cloudflare sesekali menambah rentang IP. Skrip ini mengambil daftar resmi
# (https://www.cloudflare.com/ips-v4 dan /ips-v6) lalu:
#   a. menulis ulang /etc/nginx/snippets/cloudflare-realip.conf
#      (agar Nginx & Laravel melihat IP asli pengunjung), lalu reload Nginx;
#   b. (opsional) menyetel ufw agar port 80/443 HANYA menerima koneksi dari
#      Cloudflare — aktif bila memakai --ufw atau file /etc/kasirpro/cf-only-firewall ada.
#
# Pemakaian (sebagai root):
#   sudo bash update-cloudflare-ips.sh            # Nginx (+ ufw bila flag ada)
#   sudo bash update-cloudflare-ips.sh --ufw      # Nginx + paksa ufw khusus Cloudflare
#   sudo bash update-cloudflare-ips.sh --ufw-only # hanya ufw (dipakai setup-server.sh)
#
# Dijalankan otomatis tiap minggu lewat /etc/cron.d/kasirpro
# (sebagai salinan root-only: /usr/local/sbin/kasirpro-update-cloudflare-ips).
# =============================================================================
set -euo pipefail

SNIPPET="/etc/nginx/snippets/cloudflare-realip.conf"
CF_FLAG="/etc/kasirpro/cf-only-firewall"
UFW_COMMENT="cloudflare"

do_nginx=1
do_ufw=0
case "${1:-}" in
  "")          [[ -f "${CF_FLAG}" ]] && do_ufw=1 ;;
  --ufw)       do_ufw=1 ;;
  --ufw-only)  do_nginx=0; do_ufw=1 ;;
  -h|--help)   sed -n '2,22p' "$0"; exit 0 ;;
  *) echo "Opsi tidak dikenal: $1 (pakai --ufw, --ufw-only, atau tanpa opsi)" >&2; exit 2 ;;
esac

[[ "${EUID}" -eq 0 ]] || { echo "Jalankan sebagai root (sudo)." >&2; exit 1; }

echo "[$(date -u '+%Y-%m-%d %H:%M:%S UTC')] Mengambil daftar IP Cloudflare..."

tmp="$(mktemp -d)"
trap 'rm -rf "${tmp}"' EXIT

curl -fsS --retry 3 --max-time 20 https://www.cloudflare.com/ips-v4 -o "${tmp}/v4"
curl -fsS --retry 3 --max-time 20 https://www.cloudflare.com/ips-v6 -o "${tmp}/v6"

# Validasi ketat: setiap baris harus berbentuk CIDR. Bila jawaban aneh
# (mis. halaman error), JANGAN ubah apa pun.
v4_re='^([0-9]{1,3}\.){3}[0-9]{1,3}/[0-9]{1,2}$'
v6_re='^[0-9a-fA-F:]+/[0-9]{1,3}$'
mapfile -t V4 < <(tr -d '\r' < "${tmp}/v4" | sed '/^[[:space:]]*$/d')
mapfile -t V6 < <(tr -d '\r' < "${tmp}/v6" | sed '/^[[:space:]]*$/d')

for c in "${V4[@]}"; do [[ "${c}" =~ ${v4_re} ]] || { echo "Baris IPv4 tidak valid: ${c}" >&2; exit 1; }; done
for c in "${V6[@]}"; do [[ "${c}" =~ ${v6_re} ]] || { echo "Baris IPv6 tidak valid: ${c}" >&2; exit 1; }; done
(( ${#V4[@]} >= 10 && ${#V6[@]} >= 5 )) || { echo "Daftar IP terlalu pendek (v4=${#V4[@]}, v6=${#V6[@]}), dibatalkan." >&2; exit 1; }

echo "Diterima ${#V4[@]} rentang IPv4 dan ${#V6[@]} rentang IPv6."

# ---------- a. Nginx ----------
if (( do_nginx )); then
  {
    echo "# Dibuat otomatis oleh update-cloudflare-ips.sh pada $(date -u '+%Y-%m-%d %H:%M UTC'). Jangan diedit manual."
    echo "# IPv4"
    for c in "${V4[@]}"; do echo "set_real_ip_from ${c};"; done
    echo "# IPv6"
    for c in "${V6[@]}"; do echo "set_real_ip_from ${c};"; done
    echo
    echo "real_ip_header CF-Connecting-IP;"
  } > "${tmp}/snippet"

  install -d -m 0755 "$(dirname "${SNIPPET}")"
  # Bandingkan isi tanpa baris komentar bertanggal.
  if [[ -f "${SNIPPET}" ]] && cmp -s <(grep -v '^# Dibuat otomatis' "${tmp}/snippet") <(grep -v '^# Dibuat otomatis' "${SNIPPET}"); then
    echo "Nginx: daftar IP tidak berubah."
  else
    [[ -f "${SNIPPET}" ]] && cp -p "${SNIPPET}" "${tmp}/snippet.bak"
    install -m 0644 "${tmp}/snippet" "${SNIPPET}"
    if nginx -t >/dev/null 2>&1; then
      systemctl reload nginx 2>/dev/null || true
      echo "Nginx: ${SNIPPET} diperbarui & Nginx di-reload."
    else
      echo "Nginx -t GAGAL setelah pembaruan, mengembalikan file lama." >&2
      if [[ -f "${tmp}/snippet.bak" ]]; then install -m 0644 "${tmp}/snippet.bak" "${SNIPPET}"; fi
      nginx -t || true
      exit 1
    fi
  fi
fi

# ---------- b. ufw ----------
if (( do_ufw )); then
  command -v ufw >/dev/null || { echo "ufw tidak terpasang." >&2; exit 1; }

  # Hapus aturan Cloudflare lama (ditandai komentar) dari nomor terbesar ke terkecil.
  delete_rules_matching() {
    local pattern="$1" nums n
    nums="$(ufw status numbered | grep -E "${pattern}" | sed -E 's/^\[ *([0-9]+)\].*/\1/' | sort -rn || true)"
    for n in ${nums}; do
      ufw --force delete "${n}" >/dev/null
    done
  }

  # Tambah aturan baru DULU (ufw mengabaikan duplikat), baru hapus yang tidak
  # ada lagi di daftar — supaya situs tidak sempat terputus.
  for c in "${V4[@]}" "${V6[@]}"; do
    ufw allow proto tcp from "${c}" to any port 80,443 comment "${UFW_COMMENT}" >/dev/null
  done

  # Hapus rentang yang sudah tidak dipakai Cloudflare.
  current="$(printf '%s\n' "${V4[@]}" "${V6[@]}")"
  while read -r line; do
    # Contoh baris: "80,443/tcp (v6)   ALLOW   2400:cb00::/32   # cloudflare"
    # -> ambil kolom setelah "ALLOW" (alamat sumber).
    src="$(awk '{for(i=1;i<NF;i++) if($i=="ALLOW") {print $(i+1); exit}}' <<<"${line}")"
    [[ -z "${src}" ]] && continue
    if ! grep -qxF "${src}" <<<"${current}"; then
      delete_rules_matching "ALLOW IN +${src//./\\.} +# ${UFW_COMMENT}"
      echo "ufw: rentang usang dihapus: ${src}"
    fi
  done < <(ufw status | grep "# ${UFW_COMMENT}" || true)

  # Tutup akses umum 80/443 (aturan yang dibuat setup-server.sh saat mode terbuka).
  ufw --force delete allow 80/tcp >/dev/null 2>&1 || true
  ufw --force delete allow 443/tcp >/dev/null 2>&1 || true

  touch "${CF_FLAG}" 2>/dev/null || true
  echo "ufw: port 80/443 kini hanya untuk IP Cloudflare."
fi

echo "Selesai."
