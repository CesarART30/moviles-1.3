<?php

namespace App\Servicios;

use App\Logica\Inventario as L;

/** Conteos, líneas, reconteos y cierre automático: puerto de la sección «Conteos» de `frontend/src/data/repo.js`. */
final class Conteos
{
    /** Cada conteo con su resumen de discrepancia y su avance (lo que muestran las tarjetas). */
    public static function listar(): array
    {
        $conteos = Bd::todas(Bd::SELECT_CONTEO.' ORDER BY c.inicio DESC, c.id DESC');
        $por = [];
        foreach (Bd::todas('SELECT conteo_id AS "conteoId", sistema, contado, marcado FROM lineas') as $l) {
            $por[$l['conteoId']][] = $l;
        }

        $salida = [];
        foreach ($conteos as $c) {
            $ls = $por[$c['id']] ?? [];
            $r = L::resumen($ls);
            if (L::esReconteo($c)) {
                $marcadas = array_filter($ls, fn ($l) => $l['marcado']);
                $avance = [
                    'hechos' => count(array_filter($marcadas, fn ($l) => $l['contado'] !== null)),
                    'total' => count($marcadas),
                ];
            } else {
                $avance = ['hechos' => $r['contados'], 'total' => $r['total']];
            }
            $salida[] = $c + ['resumen' => $r, 'avance' => $avance];
        }

        return $salida;
    }

    public static function obtener(int $id): ?array
    {
        $conteo = Bd::una(Bd::SELECT_CONTEO.' WHERE c.id = :id', ['id' => $id]);
        if (! $conteo) {
            return null;
        }
        $lineas = Bd::todas(Bd::SELECT_LINEA.' WHERE l.conteo_id = :id ORDER BY p.codigo', ['id' => $id]);

        return ['conteo' => $conteo, 'lineas' => $lineas];
    }

    /** Conteos Programado / En curso con su ventana efectiva, para detectar choques de horario. */
    private static function ocupados(int $ahora): array
    {
        return Bd::todas(
            "SELECT id, bodega_id AS \"bodegaId\", responsable_id AS \"responsableId\",
                    COALESCE(reabierto_desde, inicio) AS desde, COALESCE(reabierto_hasta, fin) AS hasta
               FROM conteos WHERE estado IN ('Programado', 'En curso') AND COALESCE(reabierto_hasta, fin) > :ahora",
            ['ahora' => $ahora],
        );
    }

    private static function productosDelAlcance(array $d): array
    {
        $alcance = ($d['alcance'] ?? null) ?: 'toda';
        if ($alcance === 'seleccion') {
            [$marcas, $params] = Bd::lista('sel', $d['seleccion']);

            return Bd::todas(
                "SELECT id, stock, ubicacion FROM productos WHERE activo AND bodega_id = :bodega_id AND id IN ({$marcas})",
                ['bodega_id' => $d['bodegaId']] + $params,
            );
        }
        if ($alcance === 'categoria') {
            return Bd::todas(
                'SELECT id, stock, ubicacion FROM productos WHERE activo AND bodega_id = :bodega_id AND categoria = :categoria',
                ['bodega_id' => $d['bodegaId'], 'categoria' => $d['categoria'] ?? null],
            );
        }

        return Bd::todas('SELECT id, stock, ubicacion FROM productos WHERE activo AND bodega_id = :bodega_id', ['bodega_id' => $d['bodegaId']]);
    }

    /** "Se contarán 41 productos en 23 estantes · 6 h". */
    public static function contarAlcance(array $d): array
    {
        $alcance = $d['alcance'] ?? null;
        $sinDatos = empty($d['bodegaId'])
            || ($alcance === 'seleccion' && empty($d['seleccion']))
            || ($alcance === 'categoria' && empty($d['categoria']));
        if ($sinDatos) {
            return ['productos' => 0, 'estantes' => 0];
        }
        $prods = self::productosDelAlcance($d);

        return ['productos' => count($prods), 'estantes' => count(Productos::estantesDe($prods))];
    }

    /** `$editandoId`: reprograma un conteo que sigue en estado Programado (RN-48). */
    public static function programar(array $d, int $ahora, ?int $editandoId = null): array
    {
        $error = L::validarProgramacion($d, $ahora, self::ocupados($ahora), $editandoId);
        if ($error) {
            return ['ok' => false] + $error;
        }
        $resp = Bd::una(
            "SELECT 1 FROM usuarios WHERE id = :id AND rol = 'Operador' AND activo AND bodega_id = :bodega_id",
            ['id' => $d['responsableId'], 'bodega_id' => $d['bodegaId']],
        );
        if (! $resp) {
            return Bd::falla('Responsable no válido', 'Elige un operador activo de esa bodega.');
        }
        $alcance = ($d['alcance'] ?? null) ?: 'toda';
        if ($alcance === 'categoria' && empty($d['categoria'])) {
            return Bd::falla('Sin productos', 'Elige una categoría.');
        }
        $prods = self::productosDelAlcance($d);
        if (! $prods) {
            return Bd::falla('Sin productos', 'No hay productos activos para contar con ese alcance.');
        }

        $valores = [
            'bodega_id' => $d['bodegaId'], 'responsable_id' => $d['responsableId'], 'inicio' => $d['inicio'], 'fin' => $d['fin'],
            'alcance' => $alcance, 'categoria' => $alcance === 'categoria' ? $d['categoria'] : null,
            'ciego' => (bool) ($d['ciego'] ?? false),
        ];
        $id = $editandoId;
        if ($id) {
            Bd::bloquearConteo($id);
            $actual = Bd::escalar('SELECT estado FROM conteos WHERE id = :id', ['id' => $id]);
            if ($actual !== 'Programado') {
                return Bd::falla('Acción no permitida', 'Este conteo ya empezó y no se puede editar.');
            }
            Bd::run(
                'UPDATE conteos SET bodega_id = :bodega_id, responsable_id = :responsable_id, inicio = :inicio,
                        fin = :fin, alcance = :alcance, categoria = :categoria, ciego = :ciego WHERE id = :id',
                $valores + ['id' => $id],
            );
            Bd::run('DELETE FROM lineas WHERE conteo_id = :id', ['id' => $id]);
        } else {
            $id = Bd::escalar(
                "INSERT INTO conteos (bodega_id, responsable_id, inicio, fin, alcance, categoria, ciego, estado)
                 VALUES (:bodega_id, :responsable_id, :inicio, :fin, :alcance, :categoria, :ciego, 'Programado')
                 RETURNING id",
                $valores,
            );
        }

        foreach ($prods as $p) {
            Bd::run(
                'INSERT INTO lineas (conteo_id, producto_id, sistema) VALUES (:conteo_id, :producto_id, :sistema)',
                ['conteo_id' => $id, 'producto_id' => $p['id'], 'sistema' => $p['stock']],
            );
        }
        $b = Bodegas::obtener($d['bodegaId']);
        $verbo = $editandoId ? 'reprogramado' : 'programado';
        Bd::evento("Conteo {$verbo} en {$b['nombre']} para ".L::fechaCorta($d['inicio']), $ahora);

        return Bd::ok(['id' => $id, 'productos' => count($prods)]);
    }

    public static function cancelar(int $id, int $ahora): array
    {
        Bd::bloquearConteo($id);
        $c = Bd::una(Bd::SELECT_CONTEO.' WHERE c.id = :id', ['id' => $id]);
        if (! $c || $c['estado'] !== 'Programado') {
            return Bd::falla('Acción no permitida', 'Solo se pueden cancelar conteos programados.');
        }
        if ($ahora >= $c['inicio']) {
            return Bd::falla('Acción no permitida', 'El conteo ya llegó a su hora de inicio y no se puede cancelar.');
        }
        Bd::run('DELETE FROM lineas WHERE conteo_id = :id', ['id' => $id]);
        // Los reportes que salieron de este conteo quedan con conteo_id NULL (lo hace la llave foránea).
        Bd::run('DELETE FROM conteos WHERE id = :id', ['id' => $id]);
        Bd::evento("Conteo cancelado en {$c['bodega']} (".L::fechaCorta($c['inicio']).')', $ahora);

        return Bd::ok();
    }

    public static function iniciar(int $id, int $usuarioId, int $ahora): array
    {
        Bd::bloquearConteo($id);
        $c = Bd::una(Bd::SELECT_CONTEO.' WHERE c.id = :id', ['id' => $id]);
        if (! $c || $c['estado'] !== 'Programado' || $c['responsableId'] !== $usuarioId) {
            return Bd::falla('Acción no permitida', 'Este conteo no está disponible para ti.');
        }
        if ($ahora < $c['inicio']) {
            return Bd::falla('Aún no empieza', 'El conteo empieza a las '.L::hora12($c['inicio']).'.');
        }
        if ($ahora >= $c['fin']) {
            return Bd::falla('Tiempo agotado', 'La ventana de este conteo ya terminó.');
        }

        // RN-47: al empezar se toma el stock de ese momento, se quitan los productos inactivos y, si el alcance es
        // toda la bodega o una categoría, se suman los productos nuevos
        Bd::run(
            'DELETE FROM lineas WHERE conteo_id = :id AND producto_id IN (SELECT id FROM productos WHERE NOT activo)',
            ['id' => $id],
        );
        if ($c['alcance'] !== 'seleccion') {
            $porCategoria = $c['alcance'] === 'categoria';
            Bd::run(
                'INSERT INTO lineas (conteo_id, producto_id, sistema)
                 SELECT :id, id, stock FROM productos WHERE bodega_id = :bodega_id AND activo'
                .($porCategoria ? ' AND categoria = :categoria' : '')
                .' ON CONFLICT (conteo_id, producto_id) DO NOTHING',
                ['id' => $id, 'bodega_id' => $c['bodegaId']] + ($porCategoria ? ['categoria' => $c['categoria']] : []),
            );
        }
        Bd::run(
            'UPDATE lineas SET sistema = (SELECT stock FROM productos WHERE id = lineas.producto_id), contado = NULL
              WHERE conteo_id = :id',
            ['id' => $id],
        );
        if (! Bd::escalar('SELECT COUNT(*) FROM lineas WHERE conteo_id = :id', ['id' => $id])) {
            return Bd::falla('Sin productos', 'No hay productos activos para contar.');
        }

        Bd::run("UPDATE conteos SET estado = 'En curso', iniciado_en = :ahora WHERE id = :id", ['ahora' => $ahora, 'id' => $id]);
        Bd::evento("{$c['responsable']} inició el conteo de {$c['bodega']}", $ahora);

        return Bd::ok();
    }

    public static function guardarLinea(array $d, int $usuarioId, int $ahora): array
    {
        $conteoId = $d['conteoId'];
        $productoId = $d['productoId'];
        $contado = $d['contado'] ?? null;

        Bd::bloquearConteo($conteoId);
        $c = Bd::una(Bd::SELECT_CONTEO.' WHERE c.id = :id', ['id' => $conteoId]);
        if (! $c || $c['estado'] !== 'En curso' || $c['responsableId'] !== $usuarioId || $ahora >= L::hasta($c)) {
            return Bd::falla('Acción no permitida', 'Este conteo ya no se puede editar.');
        }
        $l = Bd::una(
            'SELECT * FROM lineas WHERE conteo_id = :conteo_id AND producto_id = :producto_id',
            ['conteo_id' => $conteoId, 'producto_id' => $productoId],
        );
        if (! $l || (L::esReconteo($c) && ! $l['marcado'])) {
            return Bd::falla('Producto fuera del conteo', 'Este producto no está incluido en el conteo de hoy.');
        }
        if (! L::esEntero($contado) || $contado < 0) {
            return Bd::falla('Campos incompletos.', 'Selecciona un producto e ingresa la cantidad contada.');
        }
        if ($contado > L::MAX_CANTIDAD) {
            return Bd::falla('Cantidad no válida', 'La cantidad contada no puede pasar de '.L::MAX_CANTIDAD.' unidades.');
        }
        $contado = (int) $contado;

        $obs = L::limpiar($d['observacion'] ?? null) ?: null;
        if (! $obs && L::exigeObservacion($l['sistema'], $contado, $c['ciego'])) {
            return Bd::falla('Falta la observación', 'Explica la diferencia: la discrepancia supera el 20 %.');
        }

        Bd::run(
            'UPDATE lineas SET contado = :contado, observacion = :obs, automatico = false, previo = NULL WHERE id = :id',
            ['contado' => $contado, 'obs' => $obs, 'id' => $l['id']],
        );

        return Bd::ok();
    }

    /** RN-25 / RN-26: lo que no se contó queda en 0 (o conserva su valor anterior si era un reconteo). */
    private static function cerrar(array $c, int $ahora, string $cierre): void
    {
        if ($c['estado'] === 'Programado') {
            Bd::run(
                'UPDATE lineas SET sistema = (SELECT stock FROM productos WHERE id = lineas.producto_id) WHERE conteo_id = :id',
                ['id' => $c['id']],
            );
        }
        Bd::run(
            'UPDATE lineas SET contado = COALESCE(previo, 0),
                    automatico = CASE WHEN previo IS NULL THEN true ELSE automatico END
              WHERE conteo_id = :id AND contado IS NULL',
            ['id' => $c['id']],
        );
        Bd::run('UPDATE lineas SET marcado = false, previo = NULL WHERE conteo_id = :id', ['id' => $c['id']]);
        Bd::run(
            "UPDATE conteos SET estado = 'Por revisar', finalizado_en = :fin, cierre = :cierre WHERE id = :id",
            ['fin' => min($ahora, L::hasta($c)), 'cierre' => $cierre, 'id' => $c['id']],
        );
    }

    public static function finalizar(int $id, int $usuarioId, int $ahora): array
    {
        Bd::bloquearConteo($id);
        $c = Bd::una(Bd::SELECT_CONTEO.' WHERE c.id = :id', ['id' => $id]);
        if (! $c || $c['estado'] !== 'En curso' || $c['responsableId'] !== $usuarioId) {
            return Bd::falla('Acción no permitida', 'Este conteo ya no se puede finalizar.');
        }
        self::cerrar($c, $ahora, 'operador');
        Bd::evento("{$c['responsable']} finalizó el conteo de {$c['bodega']}", $ahora);

        return Bd::ok();
    }

    /**
     * Cierra solos los conteos cuyo tiempo se agotó, hayan empezado o no (RN-26, RN-53).
     *
     * Devuelve cuántos cerró. `FOR UPDATE SKIP LOCKED` evita que dos peticiones simultáneas
     * cierren el mismo conteo dos veces. Debe correr dentro de una transacción.
     */
    public static function sincronizar(int $ahora): int
    {
        $candidatos = Bd::todas(
            "SELECT id FROM conteos
              WHERE (estado = 'En curso' AND COALESCE(reabierto_hasta, fin) <= :ahora)
                 OR (estado = 'Programado' AND fin <= :ahora)
              FOR UPDATE SKIP LOCKED",
            ['ahora' => $ahora],
        );
        if (! $candidatos) {
            return 0;
        }
        [$marcas, $params] = Bd::lista('id', array_column($candidatos, 'id'));
        $vencidos = Bd::todas(Bd::SELECT_CONTEO." WHERE c.id IN ({$marcas})", $params);
        foreach ($vencidos as $c) {
            self::cerrar($c, $ahora, 'tiempo');
            Bd::evento("Se agotó el tiempo del conteo de {$c['bodega']}", $ahora);
        }

        return count($vencidos);
    }

    public static function aprobarAjuste(int $id, int $adminId, int $ahora): array
    {
        Bd::bloquearConteo($id);
        $c = Bd::una(Bd::SELECT_CONTEO.' WHERE c.id = :id', ['id' => $id]);
        if (! $c || $c['estado'] !== 'Por revisar') {
            return Bd::falla('Acción no permitida', 'Este conteo no está esperando revisión.');
        }
        $anterior = Bd::escalar(
            "SELECT inicio FROM conteos WHERE bodega_id = :bodega_id AND estado = 'Por revisar' AND inicio < :inicio
              ORDER BY inicio LIMIT 1",
            ['bodega_id' => $c['bodegaId'], 'inicio' => $c['inicio']],
        );
        if ($anterior) { // RN-54
            return Bd::falla('Hay un conteo anterior sin revisar', "Revisa primero el conteo de {$c['bodega']} del ".L::fechaCorta($anterior).'.');
        }
        if (! Bd::escalar('SELECT COUNT(*) FROM lineas WHERE conteo_id = :id AND NOT automatico', ['id' => $id])) { // RN-53
            return Bd::falla('Conteo sin productos contados', 'Nadie contó ningún producto. Solicita un reconteo.');
        }

        Bd::run(
            'UPDATE productos SET stock = l.contado FROM lineas l WHERE l.conteo_id = :id AND l.producto_id = productos.id',
            ['id' => $id],
        );
        Bd::run(
            "UPDATE conteos SET estado = 'Revisado', aprobado_por = :admin, aprobado_en = :ahora WHERE id = :id",
            ['admin' => $adminId, 'ahora' => $ahora, 'id' => $id],
        );
        Bd::evento("Ajuste aprobado en {$c['bodega']}", $ahora);

        return Bd::ok();
    }

    public static function pedirReconteo(int $id, array $productoIds, ?string $motivo, int $ahora): array
    {
        Bd::bloquearConteo($id);
        $c = Bd::una(Bd::SELECT_CONTEO.' WHERE c.id = :id', ['id' => $id]);
        if (! $c || $c['estado'] !== 'Por revisar') {
            return Bd::falla('Acción no permitida', 'Este conteo no está esperando revisión.');
        }
        if (! $productoIds) {
            return Bd::falla('Selecciona al menos un producto', 'Marca los productos que se deben volver a contar.');
        }
        if (L::limpiar($motivo) === '') {
            return Bd::falla('Falta el motivo', 'Escribe el motivo del reconteo.');
        }

        $v = L::ventanaReconteo($c, $ahora);
        $choques = array_filter(self::ocupados($ahora), fn ($o) => $o['id'] !== $id && $o['desde'] < $v['hasta'] && $v['desde'] < $o['hasta']);
        foreach ($choques as $o) {
            if ($o['bodegaId'] === $c['bodegaId']) {
                return Bd::falla('Bodega ocupada', 'La bodega ya tiene un conteo programado o en curso en ese horario.');
            }
        }
        foreach ($choques as $o) {
            if ($o['responsableId'] === $c['responsableId']) {
                return Bd::falla('Responsable ocupado', 'El responsable ya tiene otro conteo en ese horario.');
            }
        }
        if (! Bd::escalar('SELECT activo FROM usuarios WHERE id = :id', ['id' => $c['responsableId']])) {
            return Bd::falla('Responsable inactivo', 'Activa de nuevo al responsable antes de pedir el reconteo.');
        }

        [$marcas, $params] = Bd::lista('prod', $productoIds);
        Bd::run(
            "UPDATE lineas SET previo = contado, contado = NULL, marcado = true
              WHERE conteo_id = :id AND producto_id IN ({$marcas})",
            ['id' => $id] + $params,
        );
        Bd::run(
            'UPDATE conteos SET estado = \'En curso\', motivo_reconteo = :motivo, reabierto_desde = :desde,
                    reabierto_hasta = :hasta, finalizado_en = NULL, cierre = NULL WHERE id = :id',
            ['motivo' => L::limpiar($motivo), 'desde' => $v['desde'], 'hasta' => $v['hasta'], 'id' => $id],
        );
        Bd::evento("Reconteo pedido en {$c['bodega']}", $ahora);

        return Bd::ok();
    }
}
