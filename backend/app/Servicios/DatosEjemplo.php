<?php

namespace App\Servicios;

use App\Logica\Inventario as L;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;

/**
 * Datos de ejemplo: el mismo contenido de `frontend/src/data/seed.js`.
 *
 * Las fechas salen de "ahora", así la demo siempre tiene un conteo en curso con tiempo
 * disponible, y los números (15 %, 8 %, 22 %, 5 %…) son los de la guía de diseño.
 * Las contraseñas se guardan hasheadas; las de aquí son las que se escriben en el Login.
 */
final class DatosEjemplo
{
    private const MIN = 60_000;

    /** En orden de borrado: primero las que apuntan a otras. */
    public const TABLAS = ['actividad', 'reportes', 'lineas', 'conteos', 'asignaciones', 'productos', 'bodegas', 'usuarios'];

    // nombre, correo, clave, rol, bodega, activo
    private const USUARIOS = [
        ['Administrador', 'admin@uleam.edu.ec', 'admin123', 'Administrador', null, true],
        ['Jose David Pacheco', 'estudiante@uleam.edu.ec', '123456', 'Operador', 1, true],
        ['Carlos López', 'clopez@uleam.edu.ec', '123456', 'Operador', 1, true],
        ['María García', 'mgarcia@uleam.edu.ec', '123456', 'Operador', 2, true],
        ['Juan Pérez', 'jperez@uleam.edu.ec', '123456', 'Operador', 3, true],
        ['Ana Martínez', 'amartinez@uleam.edu.ec', '123456', 'Operador', 4, false],
    ];

    // nombre, categoría, jefe, pasillos, estantes, niveles
    private const BODEGAS = [
        ['Bodega A', 'Electrónica', 3, 4, 6, 4],
        ['Bodega B', 'Textil', 4, 3, 6, 4],
        ['Almacén C', 'Alimentos', 5, 5, 6, 4],
        ['Oficina D', 'Suministros', 6, 2, 4, 3],
    ];

    // n (PRD-0nn), nombre, bodega, categoría, ubicación, stock, mínimo, sku del proveedor
    private const NOMBRADOS = [
        [1, 'Monitor LED 24"', 1, 'Electrónica', 'P1-E01-N1', 40, 10, null],
        [2, 'Camiseta algodón', 2, 'Textil', 'P1-E02-N1', 80, 30, null],
        [3, 'Caja de cereal', 3, 'Alimentos', 'P3-E02-N1', 12, 20, null],
        [4, 'Resma de papel', 4, 'Suministros', null, 25, 10, null],
        [5, 'Teclado USB', 1, 'Electrónica', 'P1-E02-N2', 60, 20, null],
        [6, 'Mouse inalámbrico', 1, 'Electrónica', 'P2-E03-N1', 50, 15, null],
        [7, 'Cable HDMI 2 m', 1, 'Electrónica', 'P2-E04-N3', 30, 10, null],
        [8, 'Audífonos Bluetooth', 1, 'Electrónica', 'P3-E01-N2', 20, 25, null],
        [9, 'Pantalón jean', 2, 'Textil', 'P1-E03-N2', 45, 15, null],
        [10, 'Chompa polar', 2, 'Textil', 'P2-E01-N1', 30, 10, null],
        [11, 'Medias (paquete x3)', 2, 'Textil', 'P2-E05-N3', 32, 10, null],
        [12, 'Mouse pad', 1, 'Electrónica', 'P2-E03-N3', 25, 10, null],
        // Almacén C: los SKU son los de DummyJSON (consulta de stock del proveedor)
        [13, 'Manzanas', 3, 'Alimentos', 'P1-E01-N1', 5, 15, 'GRO-BRD-APP-016'],
        [14, 'Carne de res', 3, 'Alimentos', 'P1-E02-N1', 40, 15, 'GRO-BRD-BEE-017'],
        [15, 'Comida para gatos', 3, 'Alimentos', 'P2-E01-N1', 22, 15, 'GRO-BRD-FOO-018'],
        [16, 'Pollo', 3, 'Alimentos', 'P2-E02-N2', 12, 15, 'GRO-BRD-CHI-019'],
        [17, 'Aceite de cocina', 3, 'Alimentos', 'P4-E03-N1', 30, 15, 'GRO-BRD-COO-020'],
        [18, 'Bolígrafos (caja x12)', 4, 'Suministros', 'P1-E01-N1', 48, 15, null],
        [19, 'Carpeta A4', 4, 'Suministros', 'P1-E02-N1', 66, 20, null],
    ];

    // Hasta 41 productos en la Bodega A y 23 estantes con producto, como en la guía (P4-E06 queda vacío)
    private const EXTRAS_A = [
        'Cargador USB-C 20 W', 'Cable USB-C 1 m', 'Cable Lightning 1 m', 'Adaptador HDMI a VGA', 'Hub USB 4 puertos',
        'Webcam HD 1080p', 'Micrófono de escritorio', 'Parlante Bluetooth', 'Batería externa 10000 mAh', 'Memoria USB 64 GB',
        'Memoria USB 128 GB', 'Tarjeta microSD 64 GB', 'Disco SSD 480 GB', 'Disco externo 1 TB', 'Router Wi-Fi',
        'Switch de red 8 puertos', 'Cable de red 3 m', 'Regleta con protector', 'Mouse gamer', 'Teclado inalámbrico',
        'Monitor LED 27"', 'Soporte para monitor', 'Base para laptop', 'Lámpara LED de escritorio', 'Auriculares con cable',
        'Control remoto universal', 'Pilas AA (paquete x4)', 'Pilas AAA (paquete x4)', 'Cargador de auto', 'Cámara de seguridad',
        'Impresora de etiquetas', 'Lector de códigos de barras', 'Teclado numérico USB', 'Tablet 10"', 'Funda para laptop 15"',
    ];

    private const OCUPADOS_A = ['P1-E01', 'P1-E02', 'P2-E03', 'P2-E04', 'P3-E01', 'P4-E06'];

    /** EAN-13 con dígito de control correcto. */
    public static function ean(int $n): string
    {
        $base = '78612345'.sprintf('%04d', $n);
        $suma = 0;
        foreach (str_split($base) as $i => $d) {
            $suma += (int) $d * ($i % 2 ? 3 : 1);
        }

        return $base.((10 - ($suma % 10)) % 10);
    }

    public static function productos(): array
    {
        $lista = [];
        foreach (self::NOMBRADOS as [$n, $nombre, $bodegaId, $categoria, $ubicacion, $stock, $minimo, $sku]) {
            $lista[] = [
                'n' => $n, 'nombre' => $nombre, 'bodegaId' => $bodegaId, 'categoria' => $categoria, 'ubicacion' => $ubicacion,
                'stock' => $stock, 'minimo' => $minimo, 'sku' => $sku,
                // El Mouse usa el código de ejemplo de la guía.
                'barras' => $n === 6 ? '7861234500064' : self::ean($n),
            ];
        }
        $estantes = [];
        for ($p = 1; $p <= 4; $p++) {
            for ($e = 1; $e <= 6; $e++) {
                $estantes[] = "P{$p}-E0{$e}";
            }
        }
        $libres = array_values(array_diff($estantes, self::OCUPADOS_A));
        foreach (self::EXTRAS_A as $k => $nombre) {
            $n = 20 + $k;
            $lista[] = [
                'n' => $n, 'nombre' => $nombre, 'bodegaId' => 1, 'categoria' => 'Electrónica', 'sku' => null, 'barras' => self::ean($n),
                'ubicacion' => $libres[intdiv($k, 2)].'-N'.(($k % 2) + 1),
                'stock' => 20 + (($k * 7) % 41), 'minimo' => 10,
            ];
        }

        return $lista;
    }

    /** Borra los datos del negocio (los ids vuelven a empezar en 1) y siembra los de ejemplo. */
    public static function restablecer(int $ahora): void
    {
        // Las llaves entre usuarios y bodegas son diferidas: todo va en una sola transacción.
        DB::transaction(function () use ($ahora) {
            // TRUNCATE no corre con chequeos diferidos pendientes (si en esta misma transacción
            // ya se insertó algo): se resuelven antes y se vuelven a diferir para la siembra.
            DB::statement('SET CONSTRAINTS ALL IMMEDIATE');
            DB::statement('TRUNCATE '.implode(', ', self::TABLAS).' RESTART IDENTITY CASCADE');
            DB::statement('SET CONSTRAINTS ALL DEFERRED');
            self::sembrar($ahora);
        });
    }

    public static function sembrar(int $ahora): void
    {
        // Fecha local relativa a hoy, en milisegundos
        $en = fn (int $dias, int $h, int $m = 0) => (int) L::fecha($ahora)->setTime($h, $m)->getTimestampMs() + $dias * 86_400_000;
        $min = self::MIN;

        foreach (self::USUARIOS as [$nombre, $correo, $clave, $rol, $bodegaId, $activo]) {
            Bd::run(
                'INSERT INTO usuarios (nombre, correo, clave, rol, bodega_id, activo) VALUES (:nombre, :correo, :clave, :rol, :bodega_id, :activo)',
                ['nombre' => $nombre, 'correo' => $correo, 'clave' => Hash::make($clave), 'rol' => $rol, 'bodega_id' => $bodegaId, 'activo' => $activo],
            );
        }
        foreach (self::BODEGAS as [$nombre, $categoria, $jefeId, $pasillos, $estantes, $niveles]) {
            Bd::run(
                'INSERT INTO bodegas (nombre, categoria, jefe_id, pasillos, estantes, niveles) VALUES (:nombre, :categoria, :jefe_id, :pasillos, :estantes, :niveles)',
                ['nombre' => $nombre, 'categoria' => $categoria, 'jefe_id' => $jefeId, 'pasillos' => $pasillos, 'estantes' => $estantes, 'niveles' => $niveles],
            );
        }

        $prods = self::productos();
        foreach ($prods as $p) {
            Bd::run(
                'INSERT INTO productos (id, codigo, sku, barras, nombre, categoria, bodega_id, ubicacion, stock, minimo)
                 VALUES (:id, :codigo, :sku, :barras, :nombre, :categoria, :bodega_id, :ubicacion, :stock, :minimo)',
                ['id' => $p['n'], 'codigo' => L::codigoProducto($p['n']), 'sku' => $p['sku'], 'barras' => $p['barras'],
                    'nombre' => $p['nombre'], 'categoria' => $p['categoria'], 'bodega_id' => $p['bodegaId'],
                    'ubicacion' => $p['ubicacion'], 'stock' => $p['stock'], 'minimo' => $p['minimo']],
            );
        }
        // Los ids se insertaron a mano: la secuencia tiene que seguir desde el último.
        Bd::run("SELECT setval('productos_id_seq', (SELECT MAX(id) FROM productos))");

        $stockDe = array_column($prods, 'stock', 'n');
        $deBodegaA = array_column(array_filter($prods, fn ($p) => $p['bodegaId'] === 1), 'n');

        $conteo = function (array $c) {
            $id = Bd::escalar(
                'INSERT INTO conteos (bodega_id, responsable_id, inicio, fin, alcance, ciego, estado,
                                      iniciado_en, finalizado_en, cierre, aprobado_por, aprobado_en)
                 VALUES (:bodega_id, :responsable_id, :inicio, :fin, :alcance, :ciego, :estado,
                         :iniciado_en, :finalizado_en, :cierre, :aprobado_por, :aprobado_en) RETURNING id',
                [
                    'bodega_id' => $c['bodegaId'], 'responsable_id' => $c['responsableId'], 'inicio' => $c['inicio'], 'fin' => $c['fin'],
                    'alcance' => $c['alcance'] ?? 'toda', 'ciego' => (bool) ($c['ciego'] ?? false), 'estado' => $c['estado'],
                    'iniciado_en' => $c['iniciadoEn'] ?? null, 'finalizado_en' => $c['finalizadoEn'] ?? null, 'cierre' => $c['cierre'] ?? null,
                    'aprobado_por' => $c['aprobadoPor'] ?? null, 'aprobado_en' => $c['aprobadoEn'] ?? null,
                ],
            );
            foreach ($c['lineas'] as $linea) {
                Bd::run(
                    'INSERT INTO lineas (conteo_id, producto_id, sistema, contado, observacion) VALUES (:conteo_id, :producto_id, :sistema, :contado, :observacion)',
                    ['conteo_id' => $id, 'producto_id' => $linea[0], 'sistema' => $linea[1], 'contado' => $linea[2], 'observacion' => $linea[3] ?? null],
                );
            }
        };

        // Bodega A, conteo anterior ya revisado: de él salen los estados "sin novedad" del mapa
        $lineaPrevia = function (int $n) use ($stockDe) {
            $s = $stockDe[$n];
            $k = $n - 20;
            $sistema = match (true) {
                $k >= 0 && $k % 9 === 0 => $s + 1,
                $k >= 0 && $k % 13 === 5 => $s - 1,
                default => $s,
            };

            return [$n, $sistema, $s, null];
        };
        $conteo([
            'bodegaId' => 1, 'responsableId' => 3, 'inicio' => $en(-8, 8), 'fin' => $en(-8, 14), 'estado' => 'Revisado',
            'iniciadoEn' => $en(-8, 8, 5), 'finalizadoEn' => $en(-8, 13, 40), 'cierre' => 'operador',
            'aprobadoPor' => 1, 'aprobadoEn' => $en(-8, 15, 20),
            'lineas' => array_map($lineaPrevia, $deBodegaA),
        ]);
        // Bodega A, conteo cíclico en curso: 4 de 5 productos, 15 % de discrepancia. La jornada de 6 h termina
        // en una hora redonda (entre 2 y 3 h desde ahora), como el 8:00 AM - 2:00 PM de la guía.
        $hora = 60 * $min;
        $finEnCurso = intdiv($ahora + 120 * $min + $hora - 1, $hora) * $hora;
        $conteo([
            'bodegaId' => 1, 'responsableId' => 2, 'inicio' => $finEnCurso - 360 * $min, 'fin' => $finEnCurso,
            'alcance' => 'seleccion', 'estado' => 'En curso', 'iniciadoEn' => $finEnCurso - 355 * $min,
            'lineas' => [
                [1, 40, 34], [5, 60, 60], [6, 50, 38, 'Hay 12 unidades en tránsito a Bodega B.'],
                [7, 30, 39, 'Llegó un lote sin registrar.'], [8, 20, null],
            ],
        ]);
        // Bodega A, próxima semana, conteo ciego de toda la bodega
        $conteo([
            'bodegaId' => 1, 'responsableId' => 2, 'inicio' => $en(7, 8), 'fin' => $en(7, 14), 'estado' => 'Programado',
            'ciego' => true, 'lineas' => array_map(fn ($n) => [$n, $stockDe[$n], null], $deBodegaA),
        ]);
        // Bodega B, finalizado ayer y esperando al administrador (8 %)
        $conteo([
            'bodegaId' => 2, 'responsableId' => 4, 'inicio' => $en(-1, 8), 'fin' => $en(-1, 14), 'estado' => 'Por revisar',
            'iniciadoEn' => $en(-1, 8, 5), 'finalizadoEn' => $en(-1, 13, 48), 'cierre' => 'operador',
            'lineas' => [[2, 80, 72], [9, 45, 45], [10, 30, 35, 'Llegaron 5 unidades de una devolución sin registrar.'], [11, 32, 30]],
        ]);
        // Almacén C, revisado (22 %): el stock actual ya es lo contado
        $conteo([
            'bodegaId' => 3, 'responsableId' => 5, 'inicio' => $en(-2, 8), 'fin' => $en(-2, 14), 'estado' => 'Revisado',
            'iniciadoEn' => $en(-2, 8, 5), 'finalizadoEn' => $en(-2, 13, 30), 'cierre' => 'operador',
            'aprobadoPor' => 1, 'aprobadoEn' => $en(-2, 15, 20),
            'lineas' => [[3, 14, 12], [13, 3, 5], [14, 44, 40], [15, 30, 22], [16, 22, 12], [17, 37, 30]],
        ]);
        // Oficina D, revisado (5 %)
        $conteo([
            'bodegaId' => 4, 'responsableId' => 6, 'inicio' => $en(-3, 9), 'fin' => $en(-3, 13), 'estado' => 'Revisado',
            'iniciadoEn' => $en(-3, 9, 5), 'finalizadoEn' => $en(-3, 12, 40), 'cierre' => 'operador',
            'aprobadoPor' => 1, 'aprobadoEn' => $en(-3, 14),
            'lineas' => [[4, 29, 25], [18, 45, 48], [19, 66, 66]],
        ]);

        $reporte = function (int $p, string $tipo, int $unidades, string $descripcion, int $usuarioId, int $creadoEn, string $estado, ?int $decidido = null) {
            Bd::run(
                'INSERT INTO reportes (producto_id, tipo, unidades, descripcion, usuario_id, creado_en, estado, decidido_por, decidido_en)
                 VALUES (:p, :tipo, :unidades, :descripcion, :usuario_id, :creado_en, :estado, :por, :en)',
                ['p' => $p, 'tipo' => $tipo, 'unidades' => $unidades, 'descripcion' => $descripcion, 'usuario_id' => $usuarioId,
                    'creado_en' => $creadoEn, 'estado' => $estado, 'por' => $decidido ? 1 : null, 'en' => $decidido],
            );
        };
        $reporte(1, 'Dañado', 1, 'Pantalla con rayones en la esquina inferior.', 2, $en(-1, 10), 'Aprobado', $en(-1, 12));
        $reporte(3, 'Vencido', 3, 'Lote con fecha de caducidad pasada.', 2, $ahora - 150 * $min, 'En revisión');

        // últimas asignaciones del Escáner: Cable HDMI y Teclado USB (la guía)
        $ubica = fn (int $p, ?string $desde, string $hasta, int $creadoEn) => Bd::run(
            'INSERT INTO asignaciones (producto_id, desde, hasta, usuario_id, creado_en) VALUES (:p, :desde, :hasta, 2, :creado_en)',
            ['p' => $p, 'desde' => $desde, 'hasta' => $hasta, 'creado_en' => $creadoEn],
        );
        $ubica(5, null, 'P1-E02-N2', $ahora - 133 * $min);
        $ubica(7, 'P2-E01-N3', 'P2-E04-N3', $ahora - 120 * $min);

        Bd::evento('Ajuste aprobado en Almacén C', $en(-2, 15, 20));
        Bd::evento('María García finalizó el conteo de Bodega B', $en(-1, 13, 48));
        Bd::evento('Nuevo reporte REP-002 · Caja de cereal (Vencido)', $ahora - 150 * $min);
        Bd::evento('Jose David Pacheco asignó P2-E04-N3 a Cable HDMI 2 m', $ahora - 120 * $min);
    }
}
