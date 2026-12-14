<?php

namespace Tests\Feature;

use App\Servicios\Bd;
use App\Servicios\Conteos;
use App\Servicios\DatosEjemplo;
use Illuminate\Support\Facades\DB;
use Tests\ConBase;

/**
 * Dos peticiones a la vez no cierran el mismo conteo dos veces.
 *
 * Cada petición trae su propia conexión, así que el candado de la fila
 * (`FOR UPDATE SKIP LOCKED`) es lo que evita que dos servidores cierren el mismo conteo y
 * dupliquen la actividad. Aquí se usan dos conexiones reales: la primera cierra el conteo y
 * deja su transacción abierta mientras la segunda intenta lo mismo.
 */
class ConcurrenciaTest extends ConBase
{
    // Sin la transacción envolvente de RefreshDatabase: la otra conexión tiene que ver los datos.
    protected array $connectionsToTransact = [];

    protected function tearDown(): void
    {
        DB::setDefaultConnection('pgsql');
        DatosEjemplo::restablecer(self::ahoraFijo()); // deja la base como la encontró
        parent::tearDown();
    }

    public function test_dos_peticiones_a_la_vez_no_cierran_el_mismo_conteo_dos_veces(): void
    {
        config(['database.connections.otra' => config('database.connections.pgsql')]);
        $fin = Conteos::obtener(self::EN_CURSO)['conteo']['fin'] + self::MIN;

        DB::beginTransaction();
        $primero = Conteos::sincronizar($fin);       // toma el candado del conteo vencido

        DB::setDefaultConnection('otra');            // "otra petición", con su propia conexión
        DB::beginTransaction();
        $segundo = Conteos::sincronizar($fin);       // la fila está bloqueada: la salta
        DB::commit();

        DB::setDefaultConnection('pgsql');
        DB::commit();

        // uno cierra el conteo vencido y el otro no encuentra nada que cerrar
        $this->assertSame([0, 1], [min($primero, $segundo), max($primero, $segundo)]);
        $this->assertSame(1, Bd::escalar("SELECT COUNT(*) FROM actividad WHERE texto LIKE 'Se agotó el tiempo%'"));
    }
}
