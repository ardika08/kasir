# =============================================================================
# KasirFlow — image produksi untuk Coolify (build pack "Dockerfile")
# =============================================================================
# Satu container berisi:
#   - frontend React/Vite PWA (hasil build di /var/www/kasirpro/dist)
#   - backend Laravel 12 (/var/www/kasirpro/backend) via PHP-FPM 8.3
#   - Nginx (port 8080, tanpa TLS; Traefik/Coolify yang memegang HTTPS)
#   - scheduler Laravel (php artisan schedule:work, bisa dimatikan RUN_SCHEDULER=false)
# Semua proses berjalan sebagai user www-data (bukan root), diawasi
# docker/entrypoint.sh dengan tini sebagai PID 1.
#
# Build Variables (Coolify -> Environment Variables, centang "Build Variable"):
#   VITE_TURNSTILE_SITE_KEY, VITE_PHOTO_ORIGIN, VITE_API_URL (default /api)
# Semua variabel lain (APP_KEY, DB_*, MAIL_*, R2_*, ...) dibaca saat RUNTIME.
# Panduan lengkap: DEPLOY-COOLIFY.md
# =============================================================================

# -----------------------------------------------------------------------------
# Tahap 1: build frontend (Node 22)
# -----------------------------------------------------------------------------
FROM node:22-bookworm-slim AS frontend
WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund

COPY index.html vite.config.ts tsconfig.json tsconfig.app.json tsconfig.node.json ./
COPY public ./public
COPY src ./src

# Nilai VITE_* ditanam ke JavaScript yang diunduh browser: JANGAN isi rahasia.
ARG VITE_API_URL=/api
ARG VITE_TURNSTILE_SITE_KEY=
ARG VITE_PHOTO_ORIGIN=
ENV VITE_API_URL=${VITE_API_URL} \
    VITE_TURNSTILE_SITE_KEY=${VITE_TURNSTILE_SITE_KEY} \
    VITE_PHOTO_ORIGIN=${VITE_PHOTO_ORIGIN}

RUN npm run build \
    && test -f dist/index.html \
    && test -f dist/sw.js

# -----------------------------------------------------------------------------
# Tahap 2: dasar PHP 8.3-FPM + ekstensi + nginx (dipakai vendor & runtime)
# -----------------------------------------------------------------------------
FROM php:8.3-fpm-alpine AS php-base

# install-php-extensions memasang ekstensi beserta library sistemnya.
# gd (jpeg/png/webp/freetype): ProductPhotoService mengecilkan foto produk.
# mbstring, ctype, fileinfo, tokenizer, xml, dom, pdo sudah bawaan image.
COPY --from=mlocati/php-extension-installer:2 /usr/bin/install-php-extensions /usr/local/bin/
RUN install-php-extensions pdo_mysql intl bcmath zip gd opcache pcntl \
    && apk add --no-cache nginx curl tini \
    && mv "$PHP_INI_DIR/php.ini-production" "$PHP_INI_DIR/php.ini"

# -----------------------------------------------------------------------------
# Tahap 3: dependensi Composer (tanpa paket dev)
# -----------------------------------------------------------------------------
FROM php-base AS vendor
COPY --from=composer:2 /usr/bin/composer /usr/bin/composer
ENV COMPOSER_ALLOW_SUPERUSER=1
WORKDIR /var/www/kasirpro/backend

# Lapisan terpisah: vendor hanya dibangun ulang bila composer.json/lock berubah.
COPY backend/composer.json backend/composer.lock ./
RUN composer install --no-dev --no-interaction --no-progress --prefer-dist \
        --no-scripts --no-autoloader

COPY backend/ ./
# dump-autoload menjalankan script post-autoload-dump (package:discover).
RUN composer dump-autoload --no-dev --optimize --no-interaction \
    && rm -f bootstrap/cache/config.php bootstrap/cache/routes-v7.php bootstrap/cache/events.php

# -----------------------------------------------------------------------------
# Tahap 4: runtime
# -----------------------------------------------------------------------------
FROM php-base AS runtime

ENV APP_ENV=production \
    APP_DEBUG=false \
    LOG_CHANNEL=stderr \
    RUN_MIGRATIONS=true \
    RUN_SCHEDULER=true

COPY docker/php/kasirpro.ini "$PHP_INI_DIR/conf.d/zz-kasirpro.ini"
COPY docker/php/fpm-pool.conf /usr/local/etc/php-fpm.d/zz-kasirpro.conf
COPY docker/nginx/nginx.conf /etc/nginx/nginx.conf
COPY docker/nginx/cloudflare-ips.conf /etc/nginx/kasirpro-cloudflare-ips.conf
COPY docker/entrypoint.sh /usr/local/bin/kasirpro-entrypoint

# Kode milik root (tidak bisa diubah proses aplikasi); hanya storage/ dan
# bootstrap/cache/ yang bisa ditulis www-data.
COPY --from=vendor /var/www/kasirpro/backend /var/www/kasirpro/backend
COPY --from=frontend /app/dist /var/www/kasirpro/dist

RUN set -eux; \
    sed -i 's/\r$//' /usr/local/bin/kasirpro-entrypoint /etc/nginx/nginx.conf \
        /etc/nginx/kasirpro-cloudflare-ips.conf \
        "$PHP_INI_DIR/conf.d/zz-kasirpro.ini" /usr/local/etc/php-fpm.d/zz-kasirpro.conf; \
    chmod 0755 /usr/local/bin/kasirpro-entrypoint; \
    rm -f /etc/nginx/http.d/default.conf; \
    cd /var/www/kasirpro/backend; \
    rm -f .env; \
    mkdir -p storage/app/public storage/app/private storage/framework/cache/data \
        storage/framework/sessions storage/framework/views storage/logs bootstrap/cache; \
    ln -sfn ../storage/app/public public/storage; \
    chown -R www-data:www-data storage bootstrap/cache; \
    mkdir -p /etc/nginx/kasirpro; \
    touch /etc/nginx/kasirpro/csp.conf /etc/nginx/kasirpro/origin-guard.conf; \
    chown -R www-data:www-data /etc/nginx/kasirpro

WORKDIR /var/www/kasirpro/backend
USER www-data

EXPOSE 8080

HEALTHCHECK --interval=15s --timeout=5s --start-period=90s --retries=5 \
    CMD curl -fsS -o /dev/null http://127.0.0.1:8080/up || exit 1

ENTRYPOINT ["/sbin/tini", "--", "/usr/local/bin/kasirpro-entrypoint"]
