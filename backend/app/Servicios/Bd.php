<?php

namespace App\Servicios;

use Illuminate\Support\Facades\DB;

/**
 * Ayudas comunes de los servicios: el equivalente a la cabecera de `frontend/src/data/repo.js`.
 *
 * Los comandos devuelven `['ok' => true, ...]` o `['ok' => false, 'titulo' => ..., 'mensaje' => ...]`
 * con el texto exacto de la alerta que debe ver el usuario.
 *
 * Las consultas alias los nombres de las columnas a camelCase (`bodega_id` → `bodegaId`) y los
 * `boolean` a 0/1, así las pantallas reciben los mismos objetos que les daba SQLite.
 */
final class Bd
{
    // ---------- Respuestas ----------

    public static function falla(string $titulo, string $mensaje): array
    {
        return ['ok' => false, 'titulo' => $titulo, 'mensaje' => $mensaje];
    }

    public static function ok(array $extra = []): array
    {
        return ['ok' => true] + $extra;
    }

    // ---------- Consultas (parámetros con nombre: `:id`) ----------

    public static function una(string $sql, array $p = []): ?array
    {
        $fila = DB::selectOne($sql, $p);

        return $fila === null ? null : (array) $fila;
    }

    /** @return list<array<string, mixed>> */
    public static function todas(string $sql, array $p = []): array
    {
        return array_map(fn ($f) => (array) $f, DB::select($sql, $p));
    }

    public static function run(string $sql, array $p = []): void
    {
        DB::statement($sql, $p);
    }

    public static function escalar(string $sql, array $p = []): mixed
    {
        $fila = self::una($sql, $p);

        return $fila === null ? null : array_values($fila)[0];
    }

    public static function evento(string $texto, int $ahora): void
    {
        self::run('INSERT INTO actividad (texto, creado_en) VALUES (:texto, :ahora)', ['texto' => $texto, 'ahora' => $ahora]);
    }

    /**
     * `IN (:ids_0, :ids_1, …)` con sus parámetros.
     *
     * @return array{0: string, 1: array<string, mixed>}
     */
    public static function lista(string $nombre, array $valores): array
    {
        $params = [];
        foreach (array_values($valores) as $i => $v) {
            $params["{$nombre}_{$i}"] = $v;
        }
        $marcas = implode(', ', array_map(fn ($k) => ":{$k}", array_keys($params)));

        return [$marcas, $params];
    }

    /**
     * Toma el candado de la fila del conteo hasta el final de la transacción.
     *
     * Con un servidor hay varios celulares a la vez: sin este candado dos administradores
     * podrían aprobar el mismo ajuste.
     */
    public static function bloquearConteo(int $id): void
    {
        self::run('SELECT id FROM conteos WHERE id = :id FOR UPDATE', ['id' => $id]);
    }

    // ---------- Trozos de SELECT reutilizados ----------

    public const SELECT_USUARIO = <<<'SQL'
        SELECT u.id, u.nombre, u.correo, u.rol, u.bodega_id AS "bodegaId", u.activo::int AS activo,
               b.nombre AS bodega
          FROM usuarios u LEFT JOIN bodegas b ON b.id = u.bodega_id
        SQL;

    public const SELECT_BODEGA = <<<'SQL'
        SELECT b.id, b.nombre, b.categoria, b.jefe_id AS "jefeId", b.pasillos, b.estantes, b.niveles,
               u.nombre AS jefe
          FROM bodegas b LEFT JOIN usuarios u ON u.id = b.jefe_id
        SQL;

    public const SELECT_PRODUCTO = <<<'SQL'
        SELECT p.id, p.codigo, p.sku, p.barras, p.nombre, p.categoria, p.bodega_id AS "bodegaId",
               p.ubicacion, p.stock, p.minimo, p.activo::int AS activo, b.nombre AS bodega
          FROM productos p JOIN bodegas b ON b.id = p.bodega_id
        SQL;

    public const SELECT_CONTEO = <<<'SQL'
        SELECT c.id, c.bodega_id AS "bodegaId", c.responsable_id AS "responsableId", c.inicio, c.fin,
               c.alcance, c.categoria, c.ciego::int AS ciego, c.estado,
               c.iniciado_en AS "iniciadoEn", c.finalizado_en AS "finalizadoEn", c.cierre,
               c.motivo_reconteo AS "motivoReconteo", c.reabierto_desde AS "reabiertoDesde",
               c.reabierto_hasta AS "reabiertoHasta", c.aprobado_por AS "aprobadoPor",
               c.aprobado_en AS "aprobadoEn",
               b.nombre AS bodega, b.categoria AS "categoriaBodega", b.pasillos, b.estantes, b.niveles,
               u.nombre AS responsable
          FROM conteos c JOIN bodegas b ON b.id = c.bodega_id JOIN usuarios u ON u.id = c.responsable_id
        SQL;

    public const SELECT_REPORTE = <<<'SQL'
        SELECT r.id, r.producto_id AS "productoId", r.tipo, r.unidades, r.descripcion,
               r.conteo_id AS "conteoId", r.foto, r.latitud, r.longitud, r.usuario_id AS "usuarioId",
               r.creado_en AS "creadoEn", r.estado, r.motivo, r.decidido_por AS "decididoPor",
               r.decidido_en AS "decididoEn",
               p.nombre AS producto, p.codigo AS "codigoProducto", p.ubicacion, p.stock,
               b.nombre AS bodega, u.nombre AS "reportadoPor"
          FROM reportes r
               JOIN productos p ON p.id = r.producto_id
               JOIN bodegas b ON b.id = p.bodega_id
               JOIN usuarios u ON u.id = r.usuario_id
        SQL;

    public const SELECT_LINEA = <<<'SQL'
        SELECT l.id, l.conteo_id AS "conteoId", l.producto_id AS "productoId", l.sistema, l.contado,
               l.previo, l.observacion, l.automatico::int AS automatico, l.marcado::int AS marcado,
               p.codigo, p.nombre, p.ubicacion, p.barras, p.activo::int AS activo
          FROM lineas l JOIN productos p ON p.id = l.producto_id
        SQL;
}
