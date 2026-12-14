<?php

namespace App\Servicios;

use App\Logica\Inventario as L;

/**
 * Panel, mapa, gestión e inicio: puerto de la última sección de `frontend/src/data/repo.js`.
 * Son solo lecturas: arman los mismos objetos que ya consumen las pantallas.
 */
final class Tablero
{
    public static function ultimosPorBodega(): array
    {
        $conteos = Conteos::listar();

        return array_map(function ($b) use ($conteos) {
            $conteo = null;
            foreach ($conteos as $c) {
                if ($c['bodegaId'] === $b['id'] && $c['estado'] !== 'Programado') {
                    $conteo = $c;
                    break;
                }
            }

            return ['bodega' => $b, 'conteo' => $conteo];
        }, Bodegas::listar());
    }

    public static function panel(): array
    {
        $conteos = Conteos::listar();
        $porBodega = self::ultimosPorBodega();
        $reportes = Reportes::listar();
        $actividad = Bd::todas('SELECT texto, creado_en AS "creadoEn" FROM actividad ORDER BY creado_en DESC, id DESC LIMIT 4');

        $pcts = [];
        foreach ($porBodega as $x) {
            if ($x['conteo']) {
                $pcts[] = ['id' => $x['bodega']['id'], 'nombre' => $x['bodega']['nombre'], 'pct' => $x['conteo']['resumen']['pct']];
            }
        }
        $atencion = array_values(array_filter($pcts, fn ($p) => $p['pct'] >= 10));
        usort($atencion, fn ($a, $b) => $b['pct'] <=> $a['pct']);

        return [
            'enCurso' => count(array_filter($conteos, fn ($c) => $c['estado'] === 'En curso')),
            'porRevisar' => count(array_filter($conteos, fn ($c) => $c['estado'] === 'Por revisar')),
            'reportesPorAprobar' => count(array_filter($reportes, fn ($r) => $r['estado'] === 'En revisión')),
            'promedio' => $pcts ? array_sum(array_column($pcts, 'pct')) / count($pcts) : 0,
            'atencion' => $atencion,
            'actividad' => $actividad,
        ];
    }

    public static function mapa(int $bodegaId, bool $ocultarCiego): ?array
    {
        $bodega = Bodegas::obtener($bodegaId);
        if (! $bodega) {
            return null;
        }
        $prods = Bd::todas('SELECT id, codigo, nombre, ubicacion, stock FROM productos WHERE bodega_id = :id AND activo', ['id' => $bodegaId]);
        $lineas = Bd::todas(
            "SELECT l.producto_id AS \"productoId\", l.sistema, l.contado, c.inicio, c.estado, c.ciego::int AS ciego,
                    u.nombre AS responsable
               FROM lineas l JOIN conteos c ON c.id = l.conteo_id JOIN usuarios u ON u.id = c.responsable_id
              WHERE c.bodega_id = :id AND c.estado <> 'Programado' ORDER BY c.inicio DESC, c.id DESC",
            ['id' => $bodegaId],
        );
        $ultimas = [];
        foreach ($lineas as $l) {
            if ($ocultarCiego && $l['ciego'] && $l['estado'] === 'En curso') { // RN-52
                continue;
            }
            $ultimas[$l['productoId']] ??= $l;
        }

        $enRevision = array_flip(array_column(
            Bd::todas("SELECT producto_id AS \"productoId\" FROM reportes WHERE estado = 'En revisión'"),
            'productoId',
        ));
        $productos = array_map(fn ($p) => $p + [
            'enRevision' => isset($enRevision[$p['id']]),
            'linea' => $ultimas[$p['id']] ?? null,
        ], $prods);

        return ['bodega' => $bodega, 'productos' => $productos, 'mapa' => L::armarMapa($bodega, $productos)];
    }

    /** Los tres contadores de Inicio cuentan todas las bodegas, igual que la lista de Inventarios (RN-60). */
    public static function inicio(): array
    {
        $lista = Conteos::listar();
        $cuenta = fn (string ...$estados) => count(array_filter($lista, fn ($c) => in_array($c['estado'], $estados, true)));

        return [
            'seguidos' => $cuenta('En curso', 'Por revisar'),
            'normales' => $cuenta('Programado'),
            'concretados' => $cuenta('Revisado'),
            'conteos' => $lista,
        ];
    }

    public static function totalesAdmin(): array
    {
        $prods = Bd::todas('SELECT stock, minimo FROM productos WHERE activo');
        $usuarios = Usuarios::listar();
        $bodegas = Bodegas::listar();

        return [
            'productos' => count($prods),
            'bajoMinimo' => count(array_filter($prods, fn ($p) => $p['stock'] < $p['minimo'])),
            'usuarios' => count($usuarios),
            'inactivos' => count(array_filter($usuarios, fn ($u) => ! $u['activo'])),
            'bodegas' => count($bodegas),
            'ubicaciones' => array_sum(array_map(fn ($b) => $b['pasillos'] * $b['estantes'] * $b['niveles'], $bodegas)),
        ];
    }
}
