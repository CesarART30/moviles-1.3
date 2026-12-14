<?php

namespace App\Servicios;

use App\Logica\Inventario as L;

/** Productos, escáner y ubicaciones: puerto de la sección «Productos» de `frontend/src/data/repo.js`. */
final class Productos
{
    public static function obtener(int $id): ?array
    {
        return Bd::una(Bd::SELECT_PRODUCTO.' WHERE p.id = :id', ['id' => $id]);
    }

    public static function buscarPorBarras(string $barras): ?array
    {
        return Bd::una(Bd::SELECT_PRODUCTO.' WHERE p.barras = :barras', ['barras' => $barras]);
    }

    public static function listar(string $texto = '', ?int $bodegaId = null, bool $soloActivos = false): array
    {
        $filas = Bd::todas(Bd::SELECT_PRODUCTO.($soloActivos ? ' WHERE p.activo' : ''));
        $t = L::norm($texto);
        // El filtro de texto va en PHP para que "algodon" encuentre "algodón", igual que en la app.
        $elegidos = array_values(array_filter($filas, fn ($p) => (! $bodegaId || $p['bodegaId'] === $bodegaId)
            && ($t === '' || str_contains(L::norm("{$p['nombre']} {$p['codigo']} {$p['barras']}"), $t))));
        // Primero los activos y luego por nombre (usort es estable desde PHP 8)
        usort($elegidos, fn ($a, $b) => ($b['activo'] <=> $a['activo']) ?: strcmp(L::norm($a['nombre']), L::norm($b['nombre'])));

        return $elegidos;
    }

    private static function registrarAsignacion(int $productoId, ?string $desde, string $hasta, int $usuarioId, int $ahora): void
    {
        Bd::run(
            'INSERT INTO asignaciones (producto_id, desde, hasta, usuario_id, creado_en)
             VALUES (:producto_id, :desde, :hasta, :usuario_id, :ahora)',
            ['producto_id' => $productoId, 'desde' => $desde, 'hasta' => $hasta, 'usuario_id' => $usuarioId, 'ahora' => $ahora],
        );
    }

    /** El formulario de producto muestra el código que va a recibir (correlativo, RN-13). */
    public static function proximoCodigo(): string
    {
        $n = Bd::escalar("SELECT COALESCE(MAX(NULLIF(substring(codigo from 5), '')::int), 0) + 1 FROM productos");

        return L::codigoProducto($n);
    }

    public static function guardar(array $d, int $usuarioId, int $ahora): array
    {
        $nombre = L::limpiar($d['nombre'] ?? '');
        $id = $d['id'] ?? null;
        if ($nombre === '' || empty($d['barras']) || empty($d['categoria']) || empty($d['bodegaId'])) {
            return Bd::falla('Campos incompletos', 'Completa nombre, código de barras, categoría y bodega.');
        }
        if (! L::esBarras($d['barras'])) {
            return Bd::falla('Código no válido', 'El código de barras debe tener 13 dígitos.');
        }
        if (Bd::una('SELECT id FROM productos WHERE barras = :barras AND id <> :id', ['barras' => $d['barras'], 'id' => $id ?: 0])) {
            return Bd::falla('Código duplicado', 'Ya existe un producto con ese código de barras.');
        }

        $stock = ($d['stock'] ?? null) ?: 0;
        $minimo = ($d['minimo'] ?? null) ?: 0;
        if (! L::cantidadValida($stock) || ! L::cantidadValida($minimo)) {
            return Bd::falla('Cantidad no válida', 'El stock y el mínimo deben estar entre 0 y '.L::MAX_CANTIDAD.'.');
        }

        $ubicacion = ($d['ubicacion'] ?? null) ?: null;
        $bodega = Bodegas::obtener($d['bodegaId']);
        if (! $bodega) {
            return Bd::falla('Bodega no válida', 'La bodega indicada no existe.');
        }
        if ($ubicacion && ! L::ubicacionExiste(L::leerUbicacion($ubicacion), $bodega)) {
            return Bd::falla('Ubicación no válida', 'La bodega no tiene esa ubicación.');
        }

        if ($id) {
            // RN-41 y RN-63: aquí no cambian ni el stock ni la bodega
            $antes = Bd::una('SELECT ubicacion FROM productos WHERE id = :id FOR UPDATE', ['id' => $id]);
            if (! $antes) {
                return Bd::falla('Producto no encontrado', 'El producto ya no existe.');
            }
            Bd::run(
                'UPDATE productos SET nombre = :nombre, barras = :barras, categoria = :categoria,
                        ubicacion = :ubicacion, minimo = :minimo WHERE id = :id',
                ['nombre' => $nombre, 'barras' => $d['barras'], 'categoria' => $d['categoria'], 'ubicacion' => $ubicacion,
                    'minimo' => $minimo, 'id' => $id],
            );
            if ($ubicacion && $antes['ubicacion'] !== $ubicacion) {
                self::registrarAsignacion($id, $antes['ubicacion'], $ubicacion, $usuarioId, $ahora);
            }

            return Bd::ok(['id' => $id]);
        }

        $nuevo = Bd::escalar(
            'INSERT INTO productos (codigo, barras, nombre, categoria, bodega_id, ubicacion, stock, minimo)
             VALUES (:codigo, :barras, :nombre, :categoria, :bodega_id, :ubicacion, :stock, :minimo) RETURNING id',
            ['codigo' => self::proximoCodigo(), 'barras' => $d['barras'], 'nombre' => $nombre, 'categoria' => $d['categoria'],
                'bodega_id' => $d['bodegaId'], 'ubicacion' => $ubicacion, 'stock' => $stock, 'minimo' => $minimo],
        );
        if ($ubicacion) {
            self::registrarAsignacion($nuevo, null, $ubicacion, $usuarioId, $ahora);
        }

        return Bd::ok(['id' => $nuevo]);
    }

    public static function cambiarActivo(int $id, bool $activo): array
    {
        if (! $activo) { // RN-43
            $enCurso = Bd::una(
                "SELECT 1 FROM lineas l JOIN conteos c ON c.id = l.conteo_id
                  WHERE l.producto_id = :id AND c.estado = 'En curso'",
                ['id' => $id],
            );
            if ($enCurso) {
                return Bd::falla('No se puede desactivar', 'El producto está en un conteo en curso.');
            }
        }
        if (! Bd::una('SELECT id FROM productos WHERE id = :id', ['id' => $id])) {
            return Bd::falla('Producto no encontrado', 'El producto ya no existe.');
        }
        Bd::run('UPDATE productos SET activo = :activo WHERE id = :id', ['activo' => $activo, 'id' => $id]);

        return Bd::ok();
    }

    /** RN-28: el escáner solo asigna productos registrados, de la bodega del operador y activos. */
    public static function validarEscaneo(string $barras, array $usuario): array
    {
        $p = self::buscarPorBarras($barras);
        if (! $p) {
            return Bd::falla('Código no registrado', 'Pide al administrador que registre el producto en el catálogo.');
        }
        if ($p['bodegaId'] !== ($usuario['bodegaId'] ?? null)) {
            return Bd::falla('Producto de otra bodega', "Este producto pertenece a {$p['bodega']}.");
        }
        if (! $p['activo']) {
            return Bd::falla('Producto inactivo', 'Este producto fue desactivado por el administrador.');
        }

        return Bd::ok(['producto' => $p]);
    }

    public static function asignarUbicacion(array $d, int $ahora): array
    {
        $productoId = $d['productoId'];
        $ubicacion = $d['ubicacion'];
        $usuarioId = $d['usuarioId'];
        Bd::run('SELECT id FROM productos WHERE id = :id FOR UPDATE', ['id' => $productoId]);
        $p = self::obtener($productoId);
        if (! $p) {
            return Bd::falla('Producto no encontrado', 'El producto ya no existe.');
        }
        $bodega = Bodegas::obtener($p['bodegaId']);
        if (! L::ubicacionExiste(L::leerUbicacion($ubicacion), $bodega)) {
            return Bd::falla('Ubicación no válida', 'La bodega no tiene esa ubicación.');
        }
        if ($p['ubicacion'] === $ubicacion) { // RN-30
            return Bd::falla('Sin cambios', 'El producto ya está en esa ubicación.');
        }

        Bd::run('UPDATE productos SET ubicacion = :ubicacion WHERE id = :id', ['ubicacion' => $ubicacion, 'id' => $productoId]);
        self::registrarAsignacion($productoId, $p['ubicacion'], $ubicacion, $usuarioId, $ahora);
        $nombre = Bd::escalar('SELECT nombre FROM usuarios WHERE id = :id', ['id' => $usuarioId]);
        Bd::evento("{$nombre} asignó {$ubicacion} a {$p['nombre']}", $ahora);

        return Bd::ok(['producto' => $p, 'desde' => $p['ubicacion']]);
    }

    /** Las 3 asignaciones más recientes del usuario (pie de la hoja del escáner). */
    public static function ultimasAsignaciones(int $usuarioId): array
    {
        return Bd::todas(
            'SELECT a.creado_en AS "creadoEn", a.desde, a.hasta, p.nombre
               FROM asignaciones a JOIN productos p ON p.id = a.producto_id
              WHERE a.usuario_id = :id ORDER BY a.creado_en DESC, a.id DESC LIMIT 3',
            ['id' => $usuarioId],
        );
    }

    /** Los estantes distintos que ocupa una lista de productos. */
    public static function estantesDe(array $productos): array
    {
        $estantes = [];
        foreach ($productos as $p) {
            $u = L::leerUbicacion($p['ubicacion'] ?? null);
            if ($u) {
                $estantes[L::codigoEstante($u['p'], $u['e'])] = true;
            }
        }

        return array_keys($estantes);
    }
}
