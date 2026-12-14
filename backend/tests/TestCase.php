<?php

namespace Tests;

use Carbon\CarbonImmutable;
use Illuminate\Foundation\Testing\TestCase as BaseTestCase;

abstract class TestCase extends BaseTestCase
{
    /** Instante local (zona de la app) en milisegundos. */
    protected static function ms(int $anio, int $mes, int $dia, int $h, int $m = 0): int
    {
        return (int) CarbonImmutable::create($anio, $mes, $dia, $h, $m, 0, config('app.timezone'))->getTimestampMs();
    }

    protected function setUp(): void
    {
        parent::setUp();
        // Las pruebas no deben tocar la base de desarrollo: RefreshDatabase la vacía.
        $base = config('database.connections.pgsql.database');
        if (config('database.default') === 'pgsql' && ! str_ends_with($base, '_test')) {
            $this->fail("Las pruebas solo corren contra una base *_test (configurada: {$base}).");
        }
        // Las fotos de las pruebas van a una carpeta temporal
        config(['inventrex.fotos_dir' => sys_get_temp_dir().'/inventrex-fotos-pruebas']);
    }
}
