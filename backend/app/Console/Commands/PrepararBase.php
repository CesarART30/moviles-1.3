<?php

namespace App\Console\Commands;

use App\Servicios\DatosEjemplo;
use App\Support\Reloj;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/**
 * Deja la base lista al arrancar el servidor (lo corre el contenedor antes de `serve`):
 *
 *  1. Si la base la creó la versión anterior en Python (tiene `esquema_version` y no la tabla
 *     `migrations`), la adopta: el esquema es el mismo, así que marca esas migraciones como
 *     hechas y conserva los datos. Las contraseñas en bcrypt siguen sirviendo.
 *  2. Corre las migraciones pendientes.
 *  3. Si no hay usuarios y SEMBRAR_AL_INICIAR está activo, siembra los datos de ejemplo.
 */
class PrepararBase extends Command
{
    protected $signature = 'inventrex:preparar';

    protected $description = 'Migra la base (adoptando la de la versión en Python si hace falta) y siembra los datos de ejemplo';

    /** Migraciones cuyo esquema ya creaba la versión en Python. */
    private const DEL_ESQUEMA_ANTERIOR = [
        '2026_01_01_000001_create_usuarios_y_bodegas_tables',
        '2026_01_01_000002_create_productos_y_asignaciones_tables',
        '2026_01_01_000003_create_conteos_y_lineas_tables',
        '2026_01_01_000004_create_reportes_y_actividad_tables',
    ];

    public function handle(): int
    {
        if (! Schema::hasTable('migrations') && Schema::hasTable('esquema_version')) {
            $this->warn('Base creada por la versión en Python: se adopta su esquema y se conservan los datos.');
            DB::transaction(function () {
                $this->call('migrate:install');
                foreach (self::DEL_ESQUEMA_ANTERIOR as $migracion) {
                    DB::table('migrations')->insert(['migration' => $migracion, 'batch' => 1]);
                }
                Schema::drop('esquema_version');
            });
        }

        $this->call('migrate', ['--force' => true]);

        if (DB::table('usuarios')->count() === 0) {
            if (config('inventrex.sembrar_al_iniciar')) {
                $this->warn('Base vacía: sembrando los datos de ejemplo.');
                DatosEjemplo::restablecer(Reloj::ahora());
            } else {
                $this->error('La base no tiene usuarios y SEMBRAR_AL_INICIAR está en false.');
            }
        }

        return self::SUCCESS;
    }
}
