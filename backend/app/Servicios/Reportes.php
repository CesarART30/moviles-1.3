<?php

namespace App\Servicios;

use App\Logica\Inventario as L;

/** Reportes de defecto: puerto de la sección «Reportes de defecto» de `frontend/src/data/repo.js`. */
final class Reportes
{
    private static function conCodigo(array $r): array
    {
        // PDO entrega `double precision` como texto: se devuelve como número, igual que antes.
        foreach (['latitud', 'longitud'] as $k) {
            if ($r[$k] !== null) {
                $r[$k] = (float) $r[$k];
            }
        }

        return $r + ['codigo' => L::codigoReporte($r['id'])];
    }

    public static function listar(?int $usuarioId = null, ?string $estado = null, ?int $conteoId = null): array
    {
        $condiciones = [];
        $params = [];
        if ($usuarioId) {
            $condiciones[] = 'r.usuario_id = :usuario_id';
            $params['usuario_id'] = $usuarioId;
        }
        if ($estado) {
            $condiciones[] = 'r.estado = :estado';
            $params['estado'] = $estado;
        }
        if ($conteoId) {
            $condiciones[] = 'r.conteo_id = :conteo_id';
            $params['conteo_id'] = $conteoId;
        }
        $where = $condiciones ? ' WHERE '.implode(' AND ', $condiciones) : '';
        $filas = Bd::todas(Bd::SELECT_REPORTE."{$where} ORDER BY r.creado_en DESC, r.id DESC", $params);

        return array_map(self::conCodigo(...), $filas);
    }

    public static function obtener(int $id): ?array
    {
        $r = Bd::una(Bd::SELECT_REPORTE.' WHERE r.id = :id', ['id' => $id]);

        return $r ? self::conCodigo($r) : null;
    }

    /** `sinTope`: el reporte sale de un conteo ciego; el tope de unidades se valida al aprobar (RN-52). */
    public static function crear(array $d, int $ahora): array
    {
        $p = Bd::una('SELECT * FROM productos WHERE id = :id AND activo', ['id' => $d['productoId'] ?? null]);
        if (! $p || empty($d['tipo']) || L::limpiar($d['descripcion'] ?? '') === '') {
            return Bd::falla('Campos incompletos.', 'Selecciona el producto, el tipo de defecto y escribe una descripción.');
        }
        if (empty($d['foto'])) {
            return Bd::falla('Falta la evidencia.', 'Toma o selecciona una foto del producto defectuoso.');
        }
        $unidades = $d['unidades'] ?? null;
        if (! L::cantidadValida($unidades, 1)) {
            return Bd::falla('Unidades no válidas', 'Indica entre 1 y '.L::MAX_CANTIDAD.' unidades afectadas.');
        }
        $unidades = (int) $unidades;
        if (empty($d['sinTope'])) {
            if ($p['stock'] < 1) {
                return Bd::falla('Sin stock', 'El sistema marca 0 unidades de este producto.');
            }
            if ($unidades > $p['stock']) {
                return Bd::falla('Unidades de más', "El sistema solo tiene {$p['stock']} unidades de este producto.");
            }
        }

        $nuevo = Bd::escalar(
            'INSERT INTO reportes (producto_id, tipo, unidades, descripcion, conteo_id, foto, latitud, longitud, usuario_id, creado_en)
             VALUES (:producto_id, :tipo, :unidades, :descripcion, :conteo_id, :foto, :latitud, :longitud, :usuario_id, :ahora)
             RETURNING id',
            [
                'producto_id' => $d['productoId'], 'tipo' => $d['tipo'], 'unidades' => $unidades,
                'descripcion' => L::limpiar($d['descripcion']), 'conteo_id' => $d['conteoId'] ?? null, 'foto' => $d['foto'],
                'latitud' => $d['latitud'] ?? null, 'longitud' => $d['longitud'] ?? null, 'usuario_id' => $d['usuarioId'], 'ahora' => $ahora,
            ],
        );
        $codigo = L::codigoReporte($nuevo);
        Bd::evento("Nuevo reporte {$codigo} · {$p['nombre']} ({$d['tipo']})", $ahora);

        return Bd::ok(['id' => $nuevo, 'codigo' => $codigo]);
    }

    public static function aprobar(int $id, int $adminId, int $ahora): array
    {
        Bd::run('SELECT id FROM reportes WHERE id = :id FOR UPDATE', ['id' => $id]);
        $r = self::obtener($id);
        if (! $r || $r['estado'] !== 'En revisión') {
            return Bd::falla('Acción no permitida', 'Este reporte ya fue decidido.');
        }
        $abierto = Bd::una(
            "SELECT 1 FROM lineas l JOIN conteos c ON c.id = l.conteo_id
              WHERE l.producto_id = :producto_id AND c.estado IN ('En curso', 'Por revisar')",
            ['producto_id' => $r['productoId']],
        );
        if ($abierto) { // RN-56
            return Bd::falla('Producto en conteo', 'El producto está en un conteo sin cerrar. Aprueba primero el ajuste de ese conteo.');
        }
        // Se vuelve a leer el stock con la fila bloqueada: entre el listado y el toque pudo bajar.
        $stock = Bd::escalar('SELECT stock FROM productos WHERE id = :id FOR UPDATE', ['id' => $r['productoId']]);
        if ($stock < $r['unidades']) {
            return Bd::falla('Stock insuficiente', "El sistema solo tiene {$stock} unidades de {$r['producto']}.");
        }

        Bd::run('UPDATE productos SET stock = stock - :unidades WHERE id = :id', ['unidades' => $r['unidades'], 'id' => $r['productoId']]);
        Bd::run(
            "UPDATE reportes SET estado = 'Aprobado', decidido_por = :admin, decidido_en = :ahora WHERE id = :id",
            ['admin' => $adminId, 'ahora' => $ahora, 'id' => $id],
        );
        Bd::evento("Reporte {$r['codigo']} aprobado: baja de {$r['unidades']} u de {$r['producto']}", $ahora);

        return Bd::ok();
    }

    public static function rechazar(int $id, ?string $motivo, int $adminId, int $ahora): array
    {
        Bd::run('SELECT id FROM reportes WHERE id = :id FOR UPDATE', ['id' => $id]);
        $r = self::obtener($id);
        if (! $r || $r['estado'] !== 'En revisión') {
            return Bd::falla('Acción no permitida', 'Este reporte ya fue decidido.');
        }
        if (L::limpiar($motivo) === '') {
            return Bd::falla('Falta el motivo', 'Escribe el motivo del rechazo.');
        }
        Bd::run(
            "UPDATE reportes SET estado = 'Rechazado', motivo = :motivo, decidido_por = :admin, decidido_en = :ahora WHERE id = :id",
            ['motivo' => L::limpiar($motivo), 'admin' => $adminId, 'ahora' => $ahora, 'id' => $id],
        );
        Bd::evento("Reporte {$r['codigo']} rechazado", $ahora);

        return Bd::ok();
    }
}
