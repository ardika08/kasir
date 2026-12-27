#!/usr/bin/env bash
# =============================================================================
# KasirFlow — smoke test image Docker (dipakai .github/workflows/docker-image.yml)
# =============================================================================
# Pemakaian: docker/ci-smoke-test.sh <nama-container> <base-url> [photo-origin]
#   mis.     docker/ci-smoke-test.sh app http://127.0.0.1:8080 https://foto.example.com
#
# Container harus sudah dijalankan dengan env produksi (APP_ENV=production,
# APP_DEBUG=false) dan --restart unless-stopped. Skrip ini MENDAFTARKAN toko
# uji, jadi hanya untuk lingkungan CI/uji, bukan server produksi.
# Butuh: docker, curl, jq.
# =============================================================================
set -euo pipefail

C="${1:?nama container wajib}"
BASE="${2:?base url wajib}"
PHOTO="${3:-}"

TMP="$(mktemp -d)"
trap 'rm -rf "$TMP"' EXIT
H="$TMP/headers"
B="$TMP/body"

fail() {
    echo "::error::$*"
    echo "----- header terakhir -----"; cat "$H" 2>/dev/null || true
    echo "----- body terakhir (2 KB) -----"; head -c 2048 "$B" 2>/dev/null || true; echo
    echo "----- docker logs $C (300 baris) -----"
    docker logs --tail 300 "$C" 2>&1 || true
    exit 1
}
ok() { echo "OK   $*"; }

# wait_log <pesan-gagal> <pola-ERE> [opsi docker logs ...]
# Membaca `docker logs` berulang (maks 10 detik, interval 1 detik) sampai pola
# muncul. Output ditampung ke file lalu di-grep — JANGAN pipe `docker logs` ke
# `grep -q`: dengan `set -o pipefail`, grep -q berhenti setelah menemukan pola,
# docker logs menerima SIGPIPE (exit 141), dan pipeline dianggap gagal padahal
# polanya ada di log.
wait_log() {
    local msg="$1" pattern="$2"
    shift 2
    local log="$TMP/wait.log" i
    for i in $(seq 1 10); do
        docker logs "$@" "$C" >"$log" 2>&1 || true
        if grep -qiE -- "$pattern" "$log"; then
            return 0
        fi
        if [ "$i" -lt 10 ]; then sleep 1; fi
    done
    echo "----- cuplikan log relevan (pola: $pattern) -----"
    grep -iE -- "$pattern|migrat|error|entrypoint|\"(GET|POST|PUT|PATCH|DELETE|HEAD|OPTIONS) |client: " "$log" 2>/dev/null | tail -n 60 || true
    echo "----- akhir docker logs (40 baris) -----"
    tail -n 40 "$log" 2>/dev/null || true
    fail "$msg"
}

# req <curl-args...> -> mencetak kode HTTP; header di $H, body di $B.
req() { curl -sS -o "$B" -D "$H" -w '%{http_code}' --max-time 20 "$@"; }
has_header() { grep -qiE "^$1" "$H"; }
expect_code() { [ "$1" = "$2" ] || fail "$3: diharapkan HTTP $2, didapat $1"; }
no_trace() {
    if grep -qiE '"trace"|"exception"|Stack trace|/vendor/laravel|#0 /var/www' "$B"; then
        fail "$1: respons memuat stack trace / detail exception"
    fi
}

wait_healthy() {
    local s
    for _ in $(seq 1 90); do
        s="$(docker inspect -f '{{if .State.Health}}{{.State.Health.Status}}{{else}}none{{end}}' "$C" 2>/dev/null || echo missing)"
        case "$s" in
            healthy) ok "container healthy"; return 0 ;;
            unhealthy) fail "container unhealthy" ;;
        esac
        sleep 2
    done
    fail "container tidak healthy dalam 180 detik (status terakhir: $s)"
}

restart_count() { docker inspect -f '{{.RestartCount}}' "$C"; }

echo "== 1. Start & healthcheck"
wait_healthy
wait_log "log start pertama tidak memuat 'Running migrations'" 'Running migrations'
ok "migrasi dijalankan saat start pertama"

echo "== 2. Isi container"
uid="$(docker exec "$C" id -u)"
[ "$uid" != "0" ] || fail "container berjalan sebagai root"
ok "berjalan sebagai uid $uid (non-root)"
mods="$(docker exec "$C" php -m)"
for m in pdo_mysql gd intl zip bcmath mbstring pcntl "Zend OPcache"; do
    grep -qx "$m" <<<"$mods" || fail "ekstensi PHP '$m' tidak ada"
done
ok "ekstensi PHP lengkap"
docker exec "$C" php -r 'exit(function_exists("imagewebp") && function_exists("imagecreatefromjpeg") ? 0 : 1);' \
    || fail "gd tanpa dukungan jpeg/webp"
ok "gd mendukung jpeg + webp"
[ "$(docker exec "$C" php -r 'echo ini_get("upload_max_filesize");')" = "8M" ] || fail "upload_max_filesize bukan 8M"
[ "$(docker exec "$C" php -r 'echo ini_get("post_max_size");')" = "10M" ] || fail "post_max_size bukan 10M"
ok "batas unggah PHP 8M/10M"
docker exec "$C" sh -c 'test ! -e /var/www/kasirpro/backend/.env' || fail "file .env ikut masuk image"
docker exec "$C" sh -c 'ls /var/www/kasirpro/backend/database/*.sqlite >/dev/null 2>&1' && fail "file SQLite ikut masuk image"
ok "tanpa .env / SQLite di image"
docker exec "$C" pgrep -f 'schedule:work' >/dev/null || fail "scheduler (schedule:work) tidak berjalan"
docker exec "$C" php artisan schedule:list >/dev/null || fail "php artisan schedule:list gagal"
ok "scheduler berjalan"

echo "== 3. Laravel /up"
code="$(req "$BASE/up")"; expect_code "$code" 200 "/up"
ok "/up 200"

echo "== 4. SPA & cache header"
code="$(req -H 'CF-Connecting-IP: 203.0.113.77' "$BASE/")"; expect_code "$code" 200 "/"
grep -q 'id="root"' "$B" || fail "/ bukan index.html"
has_header 'cache-control: no-cache' || fail "/ tanpa Cache-Control: no-cache"
has_header 'strict-transport-security: max-age=' || fail "/ tanpa HSTS"
has_header 'x-content-type-options: nosniff' || fail "/ tanpa X-Content-Type-Options"
has_header 'x-frame-options: deny' || fail "/ tanpa X-Frame-Options"
has_header 'permissions-policy: camera=\(self\)' || fail "/ tanpa Permissions-Policy"
has_header "content-security-policy: default-src 'self'" || fail "/ tanpa CSP"
if [ -n "$PHOTO" ]; then
    grep -iE '^content-security-policy:' "$H" | grep -qF "img-src 'self' data: blob: $PHOTO" \
        || fail "CSP img-src tidak memuat $PHOTO"
    grep -iE '^content-security-policy:' "$H" | grep -qF "https://challenges.cloudflare.com $PHOTO" \
        || fail "CSP connect-src tidak memuat $PHOTO"
fi
if grep -iE '^server:' "$H" | grep -qiE 'nginx/[0-9]'; then fail "header Server membocorkan versi nginx"; fi
ok "/ = index.html, no-cache, header keamanan + CSP"

asset="$(grep -oE '/assets/[^"]+\.js' "$B" | head -n1 || true)"
[ -n "$asset" ] || fail "tidak menemukan aset /assets/*.js di index.html"
code="$(req "$BASE$asset")"; expect_code "$code" 200 "$asset"
has_header 'cache-control: max-age=315360000' || fail "$asset tidak di-cache lama"
ok "$asset cache lama"

code="$(req "$BASE/assets/tidak-ada-123.js")"; expect_code "$code" 404 "aset hilang"
ok "aset hilang = 404 (bukan index.html)"

code="$(req "$BASE/sw.js")"; expect_code "$code" 200 "/sw.js"
has_header 'cache-control: no-cache' || fail "/sw.js tanpa no-cache"
ok "/sw.js no-cache"

code="$(req "$BASE/manifest.webmanifest")"; expect_code "$code" 200 "/manifest.webmanifest"
has_header 'content-type: application/manifest\+json' || fail "manifest content-type salah"
has_header 'cache-control: no-cache' || fail "manifest tanpa no-cache"
ok "/manifest.webmanifest benar"

code="$(req "$BASE/riwayat")"; expect_code "$code" 200 "/riwayat"
grep -q 'id="root"' "$B" || fail "/riwayat bukan index.html"
has_header 'cache-control: no-cache' || fail "/riwayat tanpa no-cache"
ok "rute SPA /riwayat -> index.html"

echo "== 5. File terlarang"
for p in /.env /backend/.env /.git/config /index.php /composer.lock; do
    code="$(req "$BASE$p")"
    [ "$code" = "403" ] || [ "$code" = "404" ] || fail "$p seharusnya 403/404, didapat $code"
done
code="$(req "$BASE/storage/tidak-ada.png")"; expect_code "$code" 404 "/storage miss"
ok "dotfile/php/lock tertutup, /storage miss = 404"

echo "== 6. API tanpa login"
code="$(req -H 'Accept: application/json' "$BASE/api/auth/me")"; expect_code "$code" 401 "/api/auth/me"
has_header 'content-type: application/json' || fail "/api/auth/me bukan JSON"
jq -e '.message' "$B" >/dev/null || fail "/api/auth/me tanpa message JSON"
no_trace "/api/auth/me"
if has_header 'x-powered-by'; then fail "header X-Powered-By masih ada"; fi
ok "/api/auth/me 401 JSON, tanpa X-Powered-By"

code="$(req "$BASE/api/auth/me")"
[ "$code" != "200" ] || fail "/api/auth/me tanpa Accept malah 200"
no_trace "/api/auth/me tanpa Accept"
ok "/api/auth/me tanpa header Accept -> $code, tanpa stack trace"

code="$(req -H 'Accept: application/json' "$BASE/api/tidak-ada")"; expect_code "$code" 404 "/api/tidak-ada"
no_trace "/api/tidak-ada"
ok "/api/tidak-ada 404 tanpa stack trace"

code="$(req -X POST -H 'Accept: application/json' -H 'Content-Type: application/json' --data '{"email":"bukan-email"}' "$BASE/api/auth/login")"
expect_code "$code" 422 "login tidak valid"
no_trace "login tidak valid"
ok "validasi 422 tanpa stack trace"

echo "== 7. Daftar toko, login, sync pull"
DEVICE_ID="$(cat /proc/sys/kernel/random/uuid)"
EMAIL="ci-$(date +%s)@example.com"
PASS="rahasia-ci-12345"
payload="$(jq -n --arg e "$EMAIL" --arg p "$PASS" --arg d "$DEVICE_ID" \
    '{name:"Pemilik CI", store_name:"Toko CI", email:$e, password:$p, password_confirmation:$p,
      device_id:$d, device_name:"CI Runner", device_type:"desktop", device_os:"Linux", device_browser:"curl"}')"
code="$(req -X POST -H 'Accept: application/json' -H 'Content-Type: application/json' \
    -H "X-Device-Id: $DEVICE_ID" --data "$payload" "$BASE/api/auth/register")"
expect_code "$code" 201 "register"
jq -e '.data.token | length > 0' "$B" >/dev/null || fail "register tanpa token"
ok "register 201"

login() {
    local body
    body="$(jq -n --arg e "$EMAIL" --arg p "$PASS" --arg d "$DEVICE_ID" \
        '{email:$e, password:$p, device_id:$d, device_name:"CI Runner", device_type:"desktop"}')"
    code="$(req -X POST -H 'Accept: application/json' -H 'Content-Type: application/json' \
        -H "X-Device-Id: $DEVICE_ID" --data "$body" "$BASE/api/auth/login")"
    expect_code "$code" 200 "login"
    TOKEN="$(jq -r '.data.token' "$B")"
    [ -n "$TOKEN" ] && [ "$TOKEN" != "null" ] || fail "login tanpa token"
}
login
ok "login 200"

auth_checks() {
    code="$(req -H 'Accept: application/json' -H "Authorization: Bearer $TOKEN" -H "X-Device-Id: $DEVICE_ID" "$BASE/api/auth/me")"
    expect_code "$code" 200 "/api/auth/me (login)"
    jq -e '.data.store.name == "Toko CI"' "$B" >/dev/null || fail "/api/auth/me bukan Toko CI"
    code="$(req -H 'Accept: application/json' -H "Authorization: Bearer $TOKEN" -H "X-Device-Id: $DEVICE_ID" "$BASE/api/sync/pull")"
    expect_code "$code" 200 "/api/sync/pull"
    jq -e . "$B" >/dev/null || fail "/api/sync/pull bukan JSON"
    if has_header 'x-powered-by'; then fail "X-Powered-By ada di respons API"; fi
}
auth_checks
ok "/api/auth/me + /api/sync/pull 200 (terautentikasi)"

echo "== 8. IP asli dari CF-Connecting-IP"
wait_log "access log tidak memakai IP dari CF-Connecting-IP" '^203\.0\.113\.77 '
ok "Nginx memakai CF-Connecting-IP sebagai IP klien"

echo "== 9. Restart bersih (migrasi tidak diulang, data tetap)"
since="$(date -u +%Y-%m-%dT%H:%M:%SZ)"
docker restart "$C" >/dev/null
sleep 3
wait_healthy
wait_log "setelah restart, migrasi tidak melaporkan 'Nothing to migrate'" 'Nothing to migrate' --since "$since"
code="$(req "$BASE/up")"; expect_code "$code" 200 "/up setelah restart"
auth_checks
ok "restart bersih, token & data tetap"

echo "== 10. Proses mati -> container keluar & di-restart"
before="$(restart_count)"
docker exec "$C" sh -c 'kill -TERM "$(pgrep -o php-fpm)"'
for _ in $(seq 1 30); do
    [ "$(restart_count)" -gt "$before" ] && break
    sleep 1
done
[ "$(restart_count)" -gt "$before" ] || fail "container tidak di-restart setelah php-fpm mati"
sleep 3
wait_healthy
code="$(req "$BASE/up")"; expect_code "$code" 200 "/up setelah php-fpm mati"
ok "php-fpm mati -> container di-restart otomatis dan sehat lagi"

echo
echo "SEMUA SMOKE TEST LULUS"
