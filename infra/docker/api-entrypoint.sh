#!/bin/sh
set -e

cd /var/www/html

# Ensure writable Laravel directories exist
mkdir -p storage/framework/cache/data \
         storage/framework/sessions \
         storage/framework/views \
         storage/logs \
         storage/app/public \
         bootstrap/cache

chown -R www-data:www-data storage bootstrap/cache || true
chmod -R ug+rwx storage bootstrap/cache || true

# Sync public/ into shared Caddy volume when running as primary api container
if [ "$1" = "php-fpm" ]; then
    if [ ! -L public/storage ]; then
        php artisan storage:link --force || true
    fi
    if [ -d /var/www/public-shared ]; then
        rm -rf /var/www/public-shared/*
        cp -a /var/www/html/public/. /var/www/public-shared/
    fi
fi

exec "$@"
