<?php

namespace App\Servicios;

use App\Logica\Inventario as L;

/** Bodegas: puerto de la sección «Bodegas» de `frontend/src/data/repo.js`. */
final class Bodegas
{
    public static function listar(): array
    {
        return Bd::todas(Bd::SELECT_BODEGA.' ORDER BY b.id');
    }

    public static function obtener(int $id): ?array
    {
        return Bd::una(Bd::SELECT_BODEGA.' WHERE b.id = :id', ['id' => $id]);
    }

    public static function guardar(array $d): array
    {
        $nombre = L::limpiar($d['nombre'] ?? '');
        $id = $d['id'] ?? null;
        if ($nombre === '' || empty($d['categoria'])) {
            return Bd::falla('Campos incompletos', 'Completa el nombre y la categoría.');
        }
        if (Bd::una('SELECT id FROM bodegas WHERE lower(nombre) = lower(:nombre) AND id <> :id', ['nombre' => $nombre, 'id' => $id ?: 0])) {
            return Bd::falla('Nombre duplicado', 'Ya existe una bodega con ese nombre.');
        }

        $dentro = fn ($v, int $maximo) => is_int($v) && $v >= 1 && $v <= $maximo;
        if (! $dentro($d['pasillos'] ?? null, 8) || ! $dentro($d['estantes'] ?? null, 10) || ! $dentro($d['niveles'] ?? null, 5)) {
            return Bd::falla('Distribución no válida', 'Usa de 1 a 8 pasillos, de 1 a 10 estantes y de 1 a 5 niveles.');
        }
        if (! empty($d['jefeId']) && ! Bd::una('SELECT id FROM usuarios WHERE id = :id', ['id' => $d['jefeId']])) {
            return Bd::falla('Jefe no válido', 'El usuario indicado no existe.');
        }

        $valores = [
            'nombre' => $nombre, 'categoria' => $d['categoria'], 'jefe_id' => $d['jefeId'] ?? null,
            'pasillos' => $d['pasillos'], 'estantes' => $d['estantes'], 'niveles' => $d['niveles'],
        ];
        if (! $id) {
            $nuevo = Bd::escalar(
                'INSERT INTO bodegas (nombre, categoria, jefe_id, pasillos, estantes, niveles)
                 VALUES (:nombre, :categoria, :jefe_id, :pasillos, :estantes, :niveles) RETURNING id',
                $valores,
            );

            return Bd::ok(['id' => $nuevo]);
        }

        // RN-45: no se quitan ubicaciones que tienen productos
        $ubicados = Bd::todas('SELECT ubicacion FROM productos WHERE bodega_id = :id AND ubicacion IS NOT NULL', ['id' => $id]);
        $enUso = count(array_filter($ubicados, fn ($p) => ! L::ubicacionExiste(L::leerUbicacion($p['ubicacion']), $d)));
        if ($enUso) {
            return Bd::falla('Ubicaciones en uso', $enUso === 1
                ? 'Hay 1 producto en una ubicación que se eliminaría. Reubícalo primero con el Escáner.'
                : "Hay {$enUso} productos en ubicaciones que se eliminarían. Reubícalos primero con el Escáner.");
        }

        Bd::run(
            'UPDATE bodegas SET nombre = :nombre, categoria = :categoria, jefe_id = :jefe_id,
                    pasillos = :pasillos, estantes = :estantes, niveles = :niveles WHERE id = :id',
            $valores + ['id' => $id],
        );

        return Bd::ok(['id' => $id]);
    }
}
