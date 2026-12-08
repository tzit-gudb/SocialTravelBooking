# syntax=docker/dockerfile:1

FROM composer:2 AS vendor
WORKDIR /app
COPY apps/api/composer.json apps/api/composer.lock ./
RUN composer install \
    --no-dev \
    --no-interaction \
    --prefer-dist \
    --optimize-autoloader \
    --no-scripts

FROM php:8.4-fpm-alpine AS runtime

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

ENV TZ=Asia/Ho_Chi_Minh

COPY infra/docker/php-prod.ini /usr/local/etc/php/conf.d/99-stb-prod.ini
COPY infra/docker/api-entrypoint.sh /usr/local/bin/api-entrypoint.sh
RUN chmod +x /usr/local/bin/api-entrypoint.sh

WORKDIR /var/www/html

COPY apps/api/ /var/www/html/
COPY --from=vendor /app/vendor /var/www/html/vendor

RUN php artisan package:discover --ansi || true

EXPOSE 9000

ENTRYPOINT ["/usr/local/bin/api-entrypoint.sh"]
CMD ["php-fpm"]
