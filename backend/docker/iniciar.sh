#!/bin/sh
# Arranque del contenedor: prepara la base y levanta la API.
set -e

# La llave solo cifra datos internos de Laravel (la API no usa cookies); si no viene por entorno se genera.
if [ -z "$APP_KEY" ]; then
    export APP_KEY="base64:$(head -c 32 /dev/urandom | base64)"
fi

php artisan config:cache
php artisan route:cache
# Migra (y adopta una base creada por la versión en Python) y siembra la demo si está vacía.
php artisan inventrex:preparar

exec php artisan serve --host=0.0.0.0 --port="${PORT:-8000}" --no-reload
