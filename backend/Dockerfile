# API de Inventrex en Laravel 12 (PHP 8.3) para Docker y Render.
# Etapas: `base` (PHP + extensiones), `pruebas` (con PHPUnit) y la final, de producción.

FROM php:8.3-cli AS base
RUN apt-get update \
 && apt-get install -y --no-install-recommends libpq-dev libicu-dev libzip-dev unzip \
 && docker-php-ext-install pdo_pgsql intl zip opcache \
 && rm -rf /var/lib/apt/lists/*
COPY --from=composer:2 /usr/bin/composer /usr/bin/composer
COPY docker/php.ini /usr/local/etc/php/conf.d/inventrex.ini
WORKDIR /app

# docker compose run --rm pruebas
FROM base AS pruebas
COPY . .
# .env vacío: `artisan test` lo lee; la configuración llega por phpunit.xml y el entorno
RUN composer install --no-interaction --prefer-dist && touch .env
CMD ["php", "artisan", "test"]

FROM base
# Dependencias primero: se cachean mientras composer.lock no cambie
COPY composer.json composer.lock ./
RUN composer install --no-dev --no-scripts --no-autoloader --no-interaction --prefer-dist

COPY . .
RUN composer dump-autoload --optimize --no-dev \
 && rm -rf tests \
 && mkdir -p storage/app/fotos storage/framework/cache storage/framework/views storage/logs bootstrap/cache \
 && chown -R www-data:www-data storage bootstrap/cache

ENV APP_ENV=production APP_DEBUG=false LOG_CHANNEL=stderr \
    SESSION_DRIVER=array CACHE_STORE=file QUEUE_CONNECTION=sync \
    PHP_CLI_SERVER_WORKERS=4

USER www-data
EXPOSE 8000
CMD ["sh", "docker/iniciar.sh"]
