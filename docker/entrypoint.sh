#!/bin/sh
# =============================================================================
# KasirFlow — entrypoint container (Coolify)
# =============================================================================
# Dijalankan oleh tini (PID 1) sebagai user www-data. Urutan:
#   1. Validasi env wajib (APP_KEY, APP_DEBUG di production, PHOTO_ORIGIN).
#   2. Tulis header CSP Nginx dari PHOTO_ORIGIN.
#   3. php artisan config:cache (env dibaca saat runtime, bukan saat build).
#   4. Tunggu database siap (percobaan terbatas).
#   5. php artisan migrate --force   (bila RUN_MIGRATIONS=true, default).
#   6. route:cache, view:cache, event:cache.
#   7. Jalankan & awasi: php-fpm, nginx, dan (bila RUN_SCHEDULER=true, default)
#      php artisan schedule:work. Bila salah satu mati, container keluar dengan
#      kode 1 agar Docker/Coolify me-restart-nya.
#
# Env opsional:
#   RUN_MIGRATIONS=true|false   (default true)
#   RUN_SCHEDULER=true|false    (default true)
#   DB_WAIT_TRIES=30            (x 2 detik)
#   PHOTO_ORIGIN=https://foto.kasirflow.web.id  (default: nilai R2_URL, atau kosong)
#   CF_STRICT_ORIGIN=true|false (default false) tolak trafik yang tidak lewat Cloudflare
# =============================================================================
set -eu

APP_DIR=/var/www/kasirpro/backend
CSP_FILE=/etc/nginx/kasirpro/csp.conf

log() { printf '[entrypoint] %s\n' "$*"; }
die() { printf '[entrypoint] GAGAL: %s\n' "$*" >&2; exit 1; }
lower() { printf '%s' "$1" | tr '[:upper:]' '[:lower:]'; }
is_true() {
    case "$(lower "${1:-}")" in
        1|true|yes|on) return 0 ;;
        *) return 1 ;;
    esac
}

cd "$APP_DIR"

# --- 1. Validasi -------------------------------------------------------------
[ -n "${APP_KEY:-}" ] || die "APP_KEY kosong. Isi env APP_KEY di Coolify (lihat DEPLOY-COOLIFY.md, langkah APP_KEY)."
case "$APP_KEY" in
    base64:*) ;;
    *) log "PERINGATAN: APP_KEY tidak diawali 'base64:'. Pastikan nilainya hasil 'php artisan key:generate --show'." ;;
esac

APP_ENV_VALUE="$(lower "${APP_ENV:-production}")"
if [ "$APP_ENV_VALUE" = "production" ] && is_true "${APP_DEBUG:-false}"; then
    die "APP_ENV=production tetapi APP_DEBUG=true. Ini membocorkan stack trace & rahasia. Set APP_DEBUG=false."
fi

if [ -f "$APP_DIR/.env" ]; then
    log "PERINGATAN: ada file backend/.env di dalam image; nilainya bisa menimpa env Coolify."
fi

# --- 2. CSP Nginx dari PHOTO_ORIGIN -------------------------------------------
PHOTO_ORIGIN="${PHOTO_ORIGIN:-${R2_URL:-}}"
PHOTO_ORIGIN="${PHOTO_ORIGIN%/}"
PHOTO_SRC=""
if [ -n "$PHOTO_ORIGIN" ]; then
    # Hanya origin https polos (tanpa path, spasi, kutip, atau baris baru) agar
    # nilainya aman ditanam ke header Nginx.
    case "$PHOTO_ORIGIN" in
        *[!A-Za-z0-9.:/-]*) die "PHOTO_ORIGIN berisi karakter tidak sah: harus seperti https://foto.kasirflow.web.id" ;;
        https://*/*) die "PHOTO_ORIGIN harus origin saja tanpa path, mis. https://foto.kasirflow.web.id" ;;
        https://?*) PHOTO_SRC=" $PHOTO_ORIGIN" ;;
        *) die "PHOTO_ORIGIN harus diawali https://, mis. https://foto.kasirflow.web.id" ;;
    esac
fi

cat > "$CSP_FILE" <<EOF
# Dibuat otomatis oleh docker/entrypoint.sh saat container start. Jangan diedit.
add_header Content-Security-Policy "default-src 'self'; script-src 'self' https://challenges.cloudflare.com; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:${PHOTO_SRC}; font-src 'self' data:; connect-src 'self' https://challenges.cloudflare.com${PHOTO_SRC}; frame-src https://challenges.cloudflare.com; worker-src 'self'; manifest-src 'self'; media-src 'self' blob:; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'; upgrade-insecure-requests" always;
EOF
if [ -n "$PHOTO_SRC" ]; then
    log "CSP: foto diizinkan dari$PHOTO_SRC"
else
    log "CSP: PHOTO_ORIGIN kosong, foto lintas domain tidak diizinkan."
fi

GUARD_FILE=/etc/nginx/kasirpro/origin-guard.conf
if is_true "${CF_STRICT_ORIGIN:-false}"; then
    # Tolak permintaan yang tidak datang lewat Cloudflare (mis. penyerang yang
    # menembak IP server langsung sambil memalsukan CF-Connecting-IP).
    # Healthcheck dari dalam container (127.0.0.1) tetap diizinkan.
    cat > "$GUARD_FILE" <<'EOF'
# Dibuat otomatis oleh docker/entrypoint.sh (CF_STRICT_ORIGIN=true). Jangan diedit.
set $kasirpro_allow $kasirpro_edge_is_cf;
if ($realip_remote_addr = "127.0.0.1") { set $kasirpro_allow 1; }
if ($kasirpro_allow = 0) { return 403; }
EOF
    log "CF_STRICT_ORIGIN=true: hanya trafik lewat Cloudflare yang dilayani."
else
    printf '# CF_STRICT_ORIGIN tidak aktif.\n' > "$GUARD_FILE"
fi

nginx -e /dev/stderr -t -q || die "Konfigurasi Nginx tidak valid."

# --- 3. Folder tulis & cache konfigurasi -------------------------------------
# (Bila storage dipasang sebagai volume kosong, struktur folder dibuat ulang.)
mkdir -p storage/app/public storage/app/private storage/framework/cache/data \
    storage/framework/sessions storage/framework/views storage/logs bootstrap/cache

php artisan config:cache --no-interaction

# --- 4. Tunggu database ------------------------------------------------------
tries="${DB_WAIT_TRIES:-30}"
i=1
until timeout 10 php -r '
    require "vendor/autoload.php";
    $app = require "bootstrap/app.php";
    $app->make(Illuminate\Contracts\Console\Kernel::class)->bootstrap();
    try {
        Illuminate\Support\Facades\DB::connection()->getPdo();
    } catch (Throwable $e) {
        fwrite(STDERR, "  ".get_class($e).": ".$e->getMessage().PHP_EOL);
        exit(1);
    }
' ; do
    if [ "$i" -ge "$tries" ]; then
        die "Database tidak bisa dihubungi setelah $tries percobaan. Periksa DB_HOST/DB_PORT/DB_DATABASE/DB_USERNAME/DB_PASSWORD dan apakah resource MariaDB berjalan."
    fi
    log "Menunggu database ($i/$tries)..."
    i=$((i + 1))
    sleep 2
done
log "Database siap."

# --- 5. Migrasi --------------------------------------------------------------
if is_true "${RUN_MIGRATIONS:-true}"; then
    log "Menjalankan migrasi..."
    php artisan migrate --force --no-interaction
else
    log "RUN_MIGRATIONS=false: migrasi dilewati."
fi

# --- 6. Cache lain -----------------------------------------------------------
php artisan route:cache --no-interaction
php artisan view:cache --no-interaction
php artisan event:cache --no-interaction

if [ ! -e public/storage ]; then
    php artisan storage:link --no-interaction || log "PERINGATAN: storage:link gagal (hanya berpengaruh bila PRODUCT_PHOTO_DISK=public)."
fi

# --- 7. Jalankan & awasi proses ----------------------------------------------
PIDS=""
FPM_PID=""
NGINX_PID=""
SCHED_PID=""

php-fpm -F &
FPM_PID=$!
PIDS="$PIDS $FPM_PID"

nginx -e /dev/stderr -g 'daemon off;' &
NGINX_PID=$!
PIDS="$PIDS $NGINX_PID"

if is_true "${RUN_SCHEDULER:-true}"; then
    # Output tiap menit ("No scheduled commands are ready to run") dibuang agar
    # log tidak banjir; error tugas tetap tercatat lewat log Laravel (stderr).
    php artisan schedule:work --no-interaction >/dev/null &
    SCHED_PID=$!
    PIDS="$PIDS $SCHED_PID"
    log "Scheduler aktif (schedule:work)."
else
    log "RUN_SCHEDULER=false: scheduler tidak dijalankan di container ini."
fi

log "KasirFlow berjalan di port 8080 (php-fpm=$FPM_PID nginx=$NGINX_PID${SCHED_PID:+ scheduler=$SCHED_PID})."

stop_all() {
    # QUIT = berhenti dengan anggun untuk nginx & php-fpm; TERM untuk scheduler.
    [ -n "$NGINX_PID" ] && kill -QUIT "$NGINX_PID" 2>/dev/null || true
    [ -n "$FPM_PID" ] && kill -QUIT "$FPM_PID" 2>/dev/null || true
    [ -n "$SCHED_PID" ] && kill -TERM "$SCHED_PID" 2>/dev/null || true
    wait 2>/dev/null || true
}

on_signal() {
    log "Sinyal berhenti diterima, mematikan proses..."
    stop_all
    exit 0
}
trap on_signal TERM INT QUIT

# Proses dianggap hidup bila /proc/<pid> ada dan statusnya bukan zombie (Z).
alive() {
    [ -r "/proc/$1/status" ] || return 1
    state="$(sed -n 's/^State:[[:space:]]*\([A-Z]\).*/\1/p' "/proc/$1/status" 2>/dev/null || true)"
    [ -n "$state" ] && [ "$state" != "Z" ]
}

while :; do
    for pid in $PIDS; do
        if ! alive "$pid"; then
            name="proses"
            [ "$pid" = "$FPM_PID" ] && name="php-fpm"
            [ "$pid" = "$NGINX_PID" ] && name="nginx"
            [ "$pid" = "$SCHED_PID" ] && name="scheduler"
            printf '[entrypoint] GAGAL: %s (pid %s) berhenti; container keluar agar di-restart.\n' "$name" "$pid" >&2
            stop_all
            exit 1
        fi
    done
    sleep 3 &
    wait $! 2>/dev/null || true
done
