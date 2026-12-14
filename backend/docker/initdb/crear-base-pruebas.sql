-- Base aparte para `php artisan test` (las pruebas la vacían y la siembran en cada corrida).
-- Postgres corre este archivo solo la primera vez que crea el volumen.
CREATE DATABASE inventrex_test OWNER inventrex;
