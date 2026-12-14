<?php

namespace Tests;

use App\Servicios\DatosEjemplo;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Schema;

/**
 * Base de las pruebas que usan PostgreSQL (`inventrex_test`). Cada prueba corre dentro de una
 * transacción que se deshace al terminar, sobre los datos de ejemplo recién sembrados.
 *
 * Hay dos relojes, como en la versión en Python:
 *   · las pruebas de servicios siembran con AHORA fijo (jueves 10 dic 2026, 10:00) y le pasan
 *     la hora a mano a cada servicio;
 *   · las pruebas HTTP siembran con la hora real, porque por HTTP el reloj lo pone el servidor.
 */
abstract class ConBase extends TestCase
{
    use RefreshDatabase;

    public const MIN = 60_000;

    // ids del seed: usuarios
    public const ADMIN = 1, JOSE = 2, CARLOS = 3, MARIA = 4, JUAN = 5, ANA = 6;

    // bodegas
    public const A = 1, B = 2, C = 3, D = 4;

    // productos
    public const MONITOR = 1, CAMISETA = 2, CEREAL = 3, TECLADO = 5, MOUSE = 6;

    public const CABLE = 7, AUDIFONOS = 8, CHOMPA = 10, BOLIGRAFOS = 18;

    public const EN_CURSO = 2; // conteo de Bodega A que el seed deja en curso

    public const TEXTIL = 4;   // conteo de Bodega B que el seed deja Por revisar

    protected int $ahora;

    /** Hora con la que se siembra; las pruebas HTTP la cambian por la real. */
    protected function horaDeSiembra(): int
    {
        return self::ahoraFijo();
    }

    /**
     * `migrate:fresh` no borra nada si falta la tabla `migrations` (Laravel 11+). Una base de
     * pruebas que dejó la versión en Python se limpia a mano antes de migrar.
     */
    protected function beforeRefreshingDatabase(): void
    {
        if (Schema::hasTable('esquema_version')) {
            $this->artisan('db:wipe', ['--force' => true]);
        }
    }

    protected function setUp(): void
    {
        parent::setUp();
        $this->ahora = $this->horaDeSiembra();
        DatosEjemplo::restablecer($this->ahora);
    }

    /** Jueves 10 de diciembre de 2026, 10:00. */
    public static function ahoraFijo(): int
    {
        return self::ms(2026, 12, 10, 10);
    }

    /** Fecha relativa al AHORA de las pruebas: en(0, 9) = hoy 9:00, en(-1, 8) = ayer 8:00. */
    public static function en(int $dias, int $h, int $m = 0): int
    {
        return self::ms(2026, 12, 10 + $dias, $h, $m);
    }

    // ---------- Ayudantes de aserción (los `mal` / `bien` de repo.test.js) ----------

    protected function mal(array $r, string $titulo, ?string $mensaje = null): void
    {
        $this->assertFalse($r['ok'] ?? null, "se esperaba un error \"{$titulo}\" y salió ".json_encode($r, JSON_UNESCAPED_UNICODE));
        $this->assertSame($titulo, $r['titulo']);
        if ($mensaje !== null) {
            $this->assertSame($mensaje, $r['mensaje']);
        }
    }

    protected function bien(array $r): array
    {
        $this->assertTrue($r['ok'] ?? null, json_encode($r, JSON_UNESCAPED_UNICODE));

        return $r;
    }
}
