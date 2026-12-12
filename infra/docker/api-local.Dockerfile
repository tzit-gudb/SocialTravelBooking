# syntax=docker/dockerfile:1
# High-performance PHP 8.4 CLI runtime for local All-in-One Docker Backend
# - Installs Composer vendor/ inside native Linux ext4 filesystem (eliminates slow Windows NTFS 9P reads)
# - Enables Zend OPcache for CLI built-in server (50x faster response times)
# - Still mounts apps/api source files so code edits take effect within 2s without rebuild

FROM composer:2 AS composer_bin

FROM php:8.4-cli-alpine

RUN apk add --no-cache \
    postgresql-dev \
    icu-dev \
    libzip-dev \
    libpng-dev \
    libjpeg-turbo-dev \
    freetype-dev \
    oniguruma-dev \
    curl \
    tzdata \
    && docker-php-ext-configure gd --with-freetype --with-jpeg \
    && docker-php-ext-install -j$(nproc) \
        pdo_pgsql \
        pgsql \
        intl \
        zip \
        bcmath \
        pcntl \
        opcache \
        gd \
    && rm -rf /var/cache/apk/*

COPY --from=composer_bin /usr/bin/composer /usr/bin/composer

# Enable OPcache for PHP CLI built-in server + fast 2s dev timestamp revalidation
RUN { \
    echo "memory_limit=512M"; \
    echo "upload_max_filesize=50M"; \
    echo "post_max_size=50M"; \
    echo "realpath_cache_size=4096K"; \
    echo "realpath_cache_ttl=600"; \
    echo "opcache.enable=1"; \
    echo "opcache.enable_cli=1"; \
    echo "opcache.memory_consumption=256"; \
    echo "opcache.interned_strings_buffer=32"; \
    echo "opcache.max_accelerated_files=20000"; \
    echo "opcache.validate_timestamps=1"; \
    echo "opcache.revalidate_freq=2"; \
    echo "opcache.fast_shutdown=1"; \
} > /usr/local/etc/php/conf.d/99-stb-local.ini

ENV TZ=Asia/Ho_Chi_Minh

WORKDIR /var/www/html

# Pre-install vendor inside native Linux filesystem (mounted as named volume at runtime)
COPY apps/api/composer.json apps/api/composer.lock ./
RUN composer install \
    --no-interaction \
    --prefer-dist \
    --optimize-autoloader \
    --no-scripts

EXPOSE 8000 8080
