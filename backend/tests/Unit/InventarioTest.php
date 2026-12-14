<?php

namespace Tests\Unit;

use App\Logica\Inventario as L;
use Tests\TestCase;

/**
 * Las mismas pruebas de `frontend/src/logica/inventario.test.js`, caso por caso.
 * Comprueban que el puerto a PHP no cambió ninguna regla. No tocan la base.
 */
class InventarioTest extends TestCase
{
    private static function h(int $hh, int $mm = 0, int $dias = 0): int
    {
        return self::ms(2026, 10, 2 + $dias, $hh, $mm);
    }

    private static function hoy(): int
    {
        return self::h(10); // Oct 2, 2026 10:00
    }

    public function test_discrepancia_ejemplos_de_la_guia(): void
    {
        $parcial = [
            ['sistema' => 40, 'contado' => 34], ['sistema' => 60, 'contado' => 60], ['sistema' => 50, 'contado' => 38],
            ['sistema' => 30, 'contado' => 39], ['sistema' => 20, 'contado' => null],
        ];
        $r = L::resumen($parcial);
        $this->assertSame([4, 18, 9, '15'], [$r['contados'], $r['faltantes'], $r['sobrantes'], L::formatoPct($r['pct'])]);

        $parcial[4]['contado'] = 0; // finalizar sin contar los audífonos (RN-25)
        $this->assertSame('23,5', L::formatoPct(L::resumen($parcial)['pct']));

        $textil = L::resumen([
            ['sistema' => 80, 'contado' => 72], ['sistema' => 45, 'contado' => 45],
            ['sistema' => 30, 'contado' => 35], ['sistema' => 32, 'contado' => 30],
        ]);
        $this->assertSame([10, 5, '8'], [$textil['faltantes'], $textil['sobrantes'], L::formatoPct($textil['pct'])]);
        $this->assertSame('16,7', L::formatoPct(L::pctProducto(30, 35)));
        $this->assertEquals(100, L::pctProducto(0, 3));
    }

    public function test_umbrales_y_resultado_por_producto(): void
    {
        $this->assertSame(['ok', 'revisar', 'revisar', 'critica'], array_map(L::nivel(...), [9.9, 10, 19.9, 20]));
        $this->assertSame(['tipo' => 'Faltante', 'n' => 2], L::resultado(20, 18));
        $this->assertSame('Cuadra', L::resultado(20, 20)['tipo']);
        $this->assertSame('SinContar', L::resultado(20, null)['tipo']);
        $this->assertTrue(L::exigeObservacion(50, 38, false));   // 24 %
        $this->assertFalse(L::exigeObservacion(50, 38, true));   // conteo ciego
        $this->assertFalse(L::exigeObservacion(40, 34, false));  // 15 %
    }

    public function test_programar_conteo_validaciones_en_el_orden_de_la_guia(): void
    {
        $hoy = self::hoy();
        $base = ['bodegaId' => 1, 'responsableId' => 2, 'inicio' => self::h(8, 0, 7), 'fin' => self::h(14, 0, 7), 'alcance' => 'toda'];
        $this->assertNull(L::validarProgramacion($base, $hoy));
        $this->assertSame('Campos incompletos', L::validarProgramacion(['responsableId' => null] + $base, $hoy)['titulo']);
        $this->assertSame('Fecha no válida', L::validarProgramacion(['inicio' => self::h(8, 0, -1), 'fin' => self::h(14, 0, -1)] + $base, $hoy)['titulo']);
        $this->assertSame('Horario no válido', L::validarProgramacion(['fin' => self::h(8, 0, 7)] + $base, $hoy)['titulo']);
        $this->assertSame('Horario no válido', L::validarProgramacion(['fin' => self::h(17, 0, 7)] + $base, $hoy)['titulo']); // 9 h
        // hoy con la hora de fin ya pasada (RN-46)
        $this->assertStringContainsString('ya pasó', L::validarProgramacion(['inicio' => self::h(7), 'fin' => self::h(9)] + $base, $hoy)['mensaje']);
        $this->assertSame('Sin productos', L::validarProgramacion(['alcance' => 'seleccion', 'seleccion' => []] + $base, $hoy)['titulo']);

        $ocupados = [['id' => 9, 'bodegaId' => 1, 'responsableId' => 3, 'desde' => self::h(10, 0, 7), 'hasta' => self::h(12, 0, 7)]];
        $this->assertSame('Bodega ocupada', L::validarProgramacion($base, $hoy, $ocupados)['titulo']);
        $otro = [['responsableId' => 2] + $ocupados[0]];
        $this->assertSame('Responsable ocupado', L::validarProgramacion(['bodegaId' => 2] + $base, $hoy, $otro)['titulo']);
        $this->assertNull(L::validarProgramacion($base, $hoy, $ocupados, 9)); // editando el mismo conteo
    }

    public function test_boton_de_inventarios_rn49(): void
    {
        $hoy = self::hoy();
        $c = fn (array $extra = []) => $extra + ['id' => 1, 'responsableId' => 2, 'estado' => 'Programado', 'inicio' => self::h(8), 'fin' => self::h(14)];

        $this->assertSame('iniciar', L::botonConteo([$c()], 2, $hoy)['tipo']);
        $this->assertSame('Tu conteo de hoy empieza a las 11:00 AM', L::botonConteo([$c(['inicio' => self::h(11)])], 2, $hoy)['texto']);
        $this->assertSame('continuar', L::botonConteo([$c(['estado' => 'En curso'])], 2, $hoy)['tipo']);
        $this->assertSame('ninguno', L::botonConteo([$c(['inicio' => self::h(8, 0, 7), 'fin' => self::h(14, 0, 7)])], 2, $hoy)['tipo']);
        $this->assertSame('ninguno', L::botonConteo([$c()], 3, $hoy)['tipo']);                      // no es su conteo
        $this->assertSame('ninguno', L::botonConteo([$c(['fin' => self::h(9)])], 2, $hoy)['tipo']); // ya terminó
    }

    public function test_ubicaciones_y_codigos(): void
    {
        $b = ['pasillos' => 4, 'estantes' => 6, 'niveles' => 4];
        $this->assertSame('P2-E03-N1', L::codigoUbicacion(2, 3, 1));
        $this->assertSame(['p' => 2, 'e' => 3, 'n' => 1], L::leerUbicacion('p2-e03-n1'));
        $this->assertNull(L::leerUbicacion('P2-E03'));
        $this->assertTrue(L::ubicacionExiste(L::leerUbicacion('P4-E06-N4'), $b));
        $this->assertFalse(L::ubicacionExiste(L::leerUbicacion('P5-E01-N1'), $b));
        $this->assertSame('96 ubicaciones · de P1-E01-N1 a P4-E06-N4', L::rangoUbicaciones($b));
        $this->assertTrue(L::esBarras('7861234500064'));
        $this->assertFalse(L::esBarras('12345'));
        $this->assertFalse(L::esBarras("7861234500064\n"));
        $this->assertTrue(L::correoInstitucional('Ana@ULEAM.edu.ec'));
        $this->assertFalse(L::correoInstitucional('@uleam.edu.ec'));
        $this->assertSame('REP-003', L::codigoReporte(3));
        $this->assertSame('JP', L::iniciales('Jose David Pacheco'));
        $this->assertSame('AD', L::iniciales('Administrador'));
    }

    public function test_mapa_el_estante_toma_el_peor_estado_de_sus_productos_rn31(): void
    {
        $b = ['pasillos' => 4, 'estantes' => 6, 'niveles' => 4];
        $lin = fn (int $s, ?int $c) => ['sistema' => $s, 'contado' => $c, 'inicio' => 1, 'responsable' => 'X'];

        $m = L::armarMapa($b, [
            ['ubicacion' => 'P1-E01-N1', 'linea' => $lin(40, 34)],                       // 15 % media
            ['ubicacion' => 'P2-E03-N1', 'linea' => $lin(50, 38)],                       // 24 % crítica
            ['ubicacion' => 'P2-E03-N3', 'linea' => $lin(25, 25)],                       // cuadra, comparte estante
            ['ubicacion' => 'P3-E01-N2', 'linea' => $lin(20, null)],                     // sin contar
            ['ubicacion' => 'P1-E02-N2', 'linea' => $lin(60, 60), 'enRevision' => true], // reporte en revisión → crítica
            ['ubicacion' => 'P3-E03-N1', 'linea' => $lin(10, 10)],
        ]);
        $e = $m['estantes'];
        $estados = array_map(fn ($k) => $e[$k]['estado'], ['P1-E01', 'P2-E03', 'P3-E01', 'P1-E02', 'P3-E03', 'P4-E06']);
        $this->assertSame(['Media', 'Critica', 'SinContar', 'Critica', 'SinNovedad', 'Vacio'], $estados);
        $this->assertSame(['total' => 24, 'contados' => 4, 'conDiferencias' => 3], $m['resumen']);
    }

    public function test_formatos(): void
    {
        $this->assertSame('2h 15m', L::restante((2 * 60 + 15) * 60_000));
        $this->assertSame('0m 42s', L::restante(42_000));
        $this->assertSame('Oct 2', L::fechaCorta(self::h(9)));
        $this->assertSame('Oct 2, 2026', L::fechaLarga(self::h(9)));
        $this->assertSame('8:00–14:00', L::rangoHoras(self::h(8), self::h(14)));
        $this->assertSame('09:30', L::cuandoFue(self::h(9, 30), self::hoy()));
        $this->assertSame('Ayer', L::cuandoFue(self::h(9, 30, -1), self::hoy()));
        $this->assertSame('6 h', L::horasDe(6 * L::HORA));
        $this->assertSame('1,5 h', L::horasDe(90 * 60_000));
        // día + minutos del día, ida y vuelta
        $this->assertSame(self::h(8), L::enDia(self::h(23, 59), 8 * 60));
        $this->assertSame(self::h(14, 30), L::enDia(self::h(3), 14 * 60 + 30));
        $this->assertSame(14 * 60 + 30, L::minutosDelDia(self::h(14, 30)));
        $this->assertSame('Vie', L::diaSemana(self::h(9))); // 2 de octubre de 2026
        $this->assertSame('2:05 PM', L::hora12(self::h(14, 5)));
        $this->assertSame('12:00 AM', L::hora12(self::h(0)));
        $this->assertSame(
            'Esperando revisión del administrador. Discrepancia 15 %.',
            L::observaciones(['estado' => 'Por revisar', 'ciego' => 0], ['contados' => 4, 'total' => 5, 'faltantes' => 18, 'sobrantes' => 9, 'pct' => 15.0]),
        );
        $this->assertSame('algodon cafe', L::norm('ALGODÓN Café'));
    }

    /** `MAX_CANTIDAD` es lo que aguanta una columna `integer` de PostgreSQL. */
    public function test_tope_de_las_cantidades(): void
    {
        $this->assertSame(2_147_483_647, L::MAX_CANTIDAD);
        $this->assertTrue(L::cantidadValida(0));
        $this->assertTrue(L::cantidadValida(L::MAX_CANTIDAD));
        $this->assertFalse(L::cantidadValida(L::MAX_CANTIDAD + 1));
        $this->assertFalse(L::cantidadValida(-1));
        $this->assertFalse(L::cantidadValida(0, 1));   // unidades de un reporte: al menos 1
        $this->assertTrue(L::cantidadValida(1, 1));
        $this->assertFalse(L::cantidadValida(1.5));     // no es entero
        $this->assertFalse(L::cantidadValida(true));    // un booleano no es una cantidad
        $this->assertFalse(L::cantidadValida(null));
        $this->assertFalse(L::cantidadValida(1e21));    // entero enorme que llega de JSON como float
    }
}
