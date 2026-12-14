<?php

namespace App\Logica;

use Carbon\CarbonImmutable;

/**
 * Reglas puras de Inventrex: el mismo contenido de `frontend/src/logica/inventario.js`.
 *
 * No toca la base de datos ni HTTP, así que se prueba con `tests/Unit/InventarioTest.php`.
 * Las fechas son enteros en milisegundos (como en la app) y se interpretan en la zona
 * horaria de la aplicación (APP_TIMEZONE), igual que `new Date(ms)` en el celular.
 */
final class Inventario
{
    public const HORA = 3_600_000;

    public const MAX_VENTANA = 8 * self::HORA; // RN-33

    public const SUFIJO_CORREO = '@uleam.edu.ec';

    // Tope de cualquier cantidad de unidades: lo que aguanta una columna `integer` de PostgreSQL.
    // Sin este límite un número absurdo escrito a mano llegaba a la base y reventaba la petición.
    public const MAX_CANTIDAD = 2_147_483_647;

    public const MESES = ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic'];

    public const DIAS = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'];

    public const PALABRA_NIVEL = ['ok' => 'aceptable', 'revisar' => 'revisar', 'critica' => 'crítica'];

    private const PEOR_A_MEJOR = ['Critica', 'Media', 'SinContar', 'SinNovedad'];

    public static function fecha(int|float $ms): CarbonImmutable
    {
        return CarbonImmutable::createFromTimestampMs($ms, config('app.timezone'));
    }

    private static function ms(CarbonImmutable $d): int
    {
        return (int) $d->getTimestampMs();
    }

    // ---------- Texto y fechas ----------

    /** Minúsculas y sin tildes: "Algodón" → "algodon". */
    public static function norm(mixed $s): string
    {
        $texto = $s === null ? '' : (string) $s;
        $descompuesto = \Normalizer::normalize($texto, \Normalizer::FORM_D);
        $sinTildes = preg_replace('/\p{Mn}+/u', '', $descompuesto === false ? $texto : $descompuesto);

        return mb_strtolower($sinTildes);
    }

    /** `str.strip()` de Python: quita los espacios (también los de Unicode) de los extremos. */
    public static function limpiar(mixed $s): string
    {
        return preg_replace('/^\s+|\s+$/u', '', $s === null ? '' : (string) $s);
    }

    public static function plural(int $n, string $uno, string $varios): string
    {
        return $n === 1 ? $uno : $varios;
    }

    public static function iniciales(string $nombre): string
    {
        $p = preg_split('/\s+/u', self::limpiar($nombre), -1, PREG_SPLIT_NO_EMPTY);
        $letras = count($p) > 1
            ? mb_substr($p[0], 0, 1).mb_substr($p[count($p) - 1], 0, 1)
            : mb_substr($p[0] ?? '', 0, 2);

        return mb_strtoupper($letras);
    }

    public static function inicioDelDia(int $ms): int
    {
        return self::ms(self::fecha($ms)->startOfDay());
    }

    public static function fechaCorta(int $ms): string
    {
        $d = self::fecha($ms);

        return self::MESES[$d->month - 1].' '.$d->day;
    }

    public static function fechaLarga(int $ms): string
    {
        return self::fechaCorta($ms).', '.self::fecha($ms)->year;
    }

    public static function diaSemana(int $ms): string
    {
        return self::DIAS[self::fecha($ms)->dayOfWeek]; // 0 = domingo, como getDay() en JS
    }

    public static function hora12(int $ms): string
    {
        $d = self::fecha($ms);

        return sprintf('%d:%02d %s', $d->hour % 12 ?: 12, $d->minute, $d->hour < 12 ? 'AM' : 'PM');
    }

    public static function hora24(int $ms): string
    {
        $d = self::fecha($ms);

        return sprintf('%02d:%02d', $d->hour, $d->minute);
    }

    public static function horaCorta(int $ms): string
    {
        $d = self::fecha($ms);

        return sprintf('%d:%02d', $d->hour, $d->minute);
    }

    public static function rangoHoras(int $a, int $b): string
    {
        return self::horaCorta($a).'–'.self::horaCorta($b);
    }

    /** "09:30" / "Ayer" / "Oct 2": para la actividad reciente. */
    public static function cuandoFue(int $ms, int $ahora): string
    {
        $dias = (int) round((self::inicioDelDia($ahora) - self::inicioDelDia($ms)) / 86_400_000, 0, PHP_ROUND_HALF_EVEN);
        if ($dias === 0) {
            return self::hora24($ms);
        }

        return $dias === 1 ? 'Ayer' : self::fechaCorta($ms);
    }

    public static function restante(int $ms): string
    {
        $s = max(0, intdiv($ms, 1000));
        $h = intdiv($s, 3600);
        $m = intdiv($s % 3600, 60);

        return $h > 0 ? "{$h}h {$m}m" : sprintf('%dm %02ds', $m, $s % 60);
    }

    /** Día (cualquier instante de ese día) + minutos desde la medianoche → instante. */
    public static function enDia(int $dia, int $minutos): int
    {
        return self::ms(self::fecha($dia)->startOfDay()->addMinutes($minutos));
    }

    public static function minutosDelDia(int $ms): int
    {
        $d = self::fecha($ms);

        return $d->hour * 60 + $d->minute;
    }

    public static function horasDe(int $ms): string
    {
        if ($ms % self::HORA === 0) {
            return intdiv($ms, self::HORA).' h';
        }

        return str_replace('.', ',', sprintf('%.1f', $ms / self::HORA)).' h';
    }

    /** 15.0 → "15", 12.5 → "12,5", 16.666 → "16,7". */
    public static function formatoPct(float|int $n): string
    {
        $texto = str_replace('.', ',', sprintf('%.1f', round($n * 10, 0, PHP_ROUND_HALF_EVEN) / 10));

        return str_ends_with($texto, ',0') ? substr($texto, 0, -2) : $texto;
    }

    /** Un número entero, aunque venga como float por ser enorme (JSON no distingue). */
    public static function esEntero(mixed $n): bool
    {
        return is_int($n) || (is_float($n) && is_finite($n) && floor($n) === $n);
    }

    /** Un entero de unidades dentro de lo que se puede guardar (`minimo` … MAX_CANTIDAD). */
    public static function cantidadValida(mixed $n, int $minimo = 0): bool
    {
        return self::esEntero($n) && $n >= $minimo && $n <= self::MAX_CANTIDAD;
    }

    public static function codigoReporte(int $id): string
    {
        return sprintf('REP-%03d', $id);
    }

    public static function codigoProducto(int $n): string
    {
        return sprintf('PRD-%03d', $n);
    }

    // ---------- Diferencia y discrepancia (RN-21, RN-22) ----------

    public static function resultado(int $sistema, ?int $contado): array
    {
        if ($contado === null) {
            return ['tipo' => 'SinContar', 'n' => 0];
        }
        $d = $contado - $sistema;
        $tipo = $d < 0 ? 'Faltante' : ($d > 0 ? 'Sobrante' : 'Cuadra');

        return ['tipo' => $tipo, 'n' => abs($d)];
    }

    public static function pctProducto(int $sistema, int $contado): float
    {
        $dif = abs($contado - $sistema);
        if ($sistema === 0) {
            return $dif > 0 ? 100.0 : 0.0;
        }

        return ($dif / $sistema) * 100;
    }

    /** RN-08: menos de 10 % aceptable, 10 a 19 % revisar, 20 % o más crítica. */
    public static function nivel(float|int $pct): string
    {
        return $pct < 10 ? 'ok' : ($pct < 20 ? 'revisar' : 'critica');
    }

    /** @param  iterable<array{sistema:int, contado:?int}>  $lineas */
    public static function resumen(iterable $lineas): array
    {
        $contados = $faltantes = $sobrantes = $base = $total = 0;
        foreach ($lineas as $l) {
            $total++;
            if (($l['contado'] ?? null) === null) {
                continue;
            }
            $contados++;
            $base += $l['sistema'];
            $d = $l['contado'] - $l['sistema'];
            if ($d < 0) {
                $faltantes -= $d;
            } else {
                $sobrantes += $d;
            }
        }
        $dif = $faltantes + $sobrantes;
        $pct = $base === 0 ? ($dif > 0 ? 100.0 : 0.0) : ($dif / $base) * 100;

        return ['contados' => $contados, 'total' => $total, 'faltantes' => $faltantes, 'sobrantes' => $sobrantes, 'pct' => (float) $pct];
    }

    /** RN-23: con 20 % o más hay que explicar la diferencia (no aplica en conteo ciego, RN-52). */
    public static function exigeObservacion(int $sistema, int $contado, mixed $ciego): bool
    {
        return ! $ciego && self::pctProducto($sistema, $contado) >= 20;
    }

    // ---------- Ventana de un conteo ----------

    public static function hasta(array $c): int
    {
        return $c['reabiertoHasta'] ?? $c['fin'];
    }

    public static function desde(array $c): int
    {
        return $c['reabiertoDesde'] ?? $c['inicio'];
    }

    public static function esReconteo(array $c): bool
    {
        return $c['estado'] === 'En curso' && ($c['reabiertoHasta'] ?? null) !== null;
    }

    public static function solapan(array $a, array $b): bool
    {
        return $a['inicio'] < $b['fin'] && $b['inicio'] < $a['fin'];
    }

    /** RN-55: el reconteo dura lo mismo que la ventana original (máximo 8 h) desde que se pide. */
    public static function ventanaReconteo(array $c, int $ahora): array
    {
        return ['desde' => $ahora, 'hasta' => $ahora + min(self::MAX_VENTANA, $c['fin'] - $c['inicio'])];
    }

    /**
     * `$ocupados`: conteos Programado / En curso con su ventana efectiva
     * {id, bodegaId, responsableId, desde, hasta}. Devuelve null si todo está bien.
     */
    public static function validarProgramacion(array $p, int $ahora, array $ocupados = [], ?int $editandoId = null): ?array
    {
        $bodegaId = $p['bodegaId'] ?? null;
        $responsableId = $p['responsableId'] ?? null;
        $inicio = $p['inicio'] ?? null;
        $fin = $p['fin'] ?? null;
        $alcance = $p['alcance'] ?? null;
        $seleccion = $p['seleccion'] ?? null;

        if (! $bodegaId || ! $responsableId || ! $inicio || ! $fin) {
            return ['titulo' => 'Campos incompletos', 'mensaje' => 'Completa bodega, responsable, fecha y horario.'];
        }
        if (self::inicioDelDia($inicio) < self::inicioDelDia($ahora)) {
            return ['titulo' => 'Fecha no válida', 'mensaje' => 'El conteo no puede programarse en una fecha pasada.'];
        }
        if ($fin <= $inicio || $fin - $inicio > self::MAX_VENTANA) {
            return [
                'titulo' => 'Horario no válido',
                'mensaje' => 'La hora de fin debe ser posterior a la de inicio y el conteo no puede durar más de 8 horas.',
            ];
        }
        if ($fin <= $ahora) { // RN-46
            return ['titulo' => 'Horario no válido', 'mensaje' => 'La hora de fin ya pasó. Elige una hora posterior a la actual.'];
        }
        if ($alcance === 'seleccion' && ! $seleccion) {
            return ['titulo' => 'Sin productos', 'mensaje' => 'Selecciona al menos un producto.'];
        }

        $choques = array_filter($ocupados, fn ($o) => $o['id'] !== $editandoId
            && self::solapan(['inicio' => $inicio, 'fin' => $fin], ['inicio' => $o['desde'], 'fin' => $o['hasta']]));
        foreach ($choques as $o) {
            if ($o['bodegaId'] === $bodegaId) {
                return ['titulo' => 'Bodega ocupada', 'mensaje' => 'La bodega ya tiene un conteo programado o en curso en ese horario.'];
            }
        }
        foreach ($choques as $o) {
            if ($o['responsableId'] === $responsableId) {
                return ['titulo' => 'Responsable ocupado', 'mensaje' => 'El responsable ya tiene otro conteo en ese horario.'];
            }
        }

        return null;
    }

    /** Qué botón ve el operador en Inventarios (RN-49). */
    public static function botonConteo(array $conteos, int $usuarioId, int $ahora): array
    {
        $mios = array_values(array_filter($conteos, fn ($c) => $c['responsableId'] === $usuarioId));
        foreach ($mios as $c) {
            if ($c['estado'] === 'En curso' && self::hasta($c) > $ahora) {
                return ['tipo' => 'continuar', 'conteo' => $c, 'texto' => 'Continuar conteo'];
            }
        }
        $hoy = array_values(array_filter($mios, fn ($c) => $c['estado'] === 'Programado' && $c['fin'] > $ahora
            && self::inicioDelDia($c['inicio']) === self::inicioDelDia($ahora)));
        usort($hoy, fn ($a, $b) => $a['inicio'] <=> $b['inicio']);
        foreach ($hoy as $c) {
            if ($c['inicio'] <= $ahora) {
                return ['tipo' => 'iniciar', 'conteo' => $c, 'texto' => 'Iniciar conteo de hoy'];
            }
        }
        if ($hoy) {
            return ['tipo' => 'espera', 'conteo' => $hoy[0], 'texto' => 'Tu conteo de hoy empieza a las '.self::hora12($hoy[0]['inicio'])];
        }

        return ['tipo' => 'ninguno', 'conteo' => null, 'texto' => 'No tienes conteos programados hoy'];
    }

    // ---------- Ubicaciones (RN-29) ----------

    public static function codigoEstante(int $p, int $e): string
    {
        return sprintf('P%d-E%02d', $p, $e);
    }

    public static function codigoUbicacion(int $p, int $e, int $n): string
    {
        return self::codigoEstante($p, $e)."-N{$n}";
    }

    /** "P2-E03-N1" → {p: 2, e: 3, n: 1}; null si no tiene ese formato. */
    public static function leerUbicacion(mixed $texto): ?array
    {
        if (! preg_match('/^P(\d+)-E(\d+)-N(\d+)\z/i', self::limpiar($texto), $m)) {
            return null;
        }

        return ['p' => (int) $m[1], 'e' => (int) $m[2], 'n' => (int) $m[3]];
    }

    public static function ubicacionExiste(?array $u, array $b): bool
    {
        return $u !== null
            && $u['p'] >= 1 && $u['p'] <= $b['pasillos']
            && $u['e'] >= 1 && $u['e'] <= $b['estantes']
            && $u['n'] >= 1 && $u['n'] <= $b['niveles'];
    }

    public static function totalUbicaciones(array $b): int
    {
        return $b['pasillos'] * $b['estantes'] * $b['niveles'];
    }

    public static function rangoUbicaciones(array $b): string
    {
        return self::totalUbicaciones($b).' ubicaciones · de '.self::codigoUbicacion(1, 1, 1)
            .' a '.self::codigoUbicacion($b['pasillos'], $b['estantes'], $b['niveles']);
    }

    /** RN-42: solo largo y dígitos (el EAN de ejemplo no cierra su dígito de control). */
    public static function esBarras(mixed $t): bool
    {
        return is_string($t) || is_int($t) ? (bool) preg_match('/^\d{13}\z/', (string) $t) : false;
    }

    public static function correoInstitucional(mixed $c): bool
    {
        $texto = self::limpiar($c);

        return str_ends_with(mb_strtolower($texto), self::SUFIJO_CORREO) && mb_strlen($texto) > mb_strlen(self::SUFIJO_CORREO);
    }

    // ---------- Mapa de bodega (RN-31) ----------

    public static function peorEstado(array $estados): string
    {
        foreach (self::PEOR_A_MEJOR as $e) {
            if (in_array($e, $estados, true)) {
                return $e;
            }
        }

        return 'Vacio';
    }

    public static function estadoPorLinea(?array $linea, bool $enRevision): string
    {
        if ($enRevision) {
            return 'Critica';
        }
        if (! $linea || ($linea['contado'] ?? null) === null) {
            return 'SinContar';
        }
        $p = self::pctProducto($linea['sistema'], $linea['contado']);

        return $p >= 20 ? 'Critica' : ($p >= 10 ? 'Media' : 'SinNovedad');
    }

    /** `$productos`: [{ubicacion, enRevision, linea: {sistema, contado, inicio, responsable} | null, ...}] */
    public static function armarMapa(array $bodega, iterable $productos): array
    {
        $estantes = [];
        for ($p = 1; $p <= $bodega['pasillos']; $p++) {
            for ($e = 1; $e <= $bodega['estantes']; $e++) {
                $estantes[self::codigoEstante($p, $e)] = ['p' => $p, 'e' => $e, 'items' => []];
            }
        }

        foreach ($productos as $pr) {
            $u = self::leerUbicacion($pr['ubicacion'] ?? null);
            $clave = $u ? self::codigoEstante($u['p'], $u['e']) : null;
            if ($clave !== null && isset($estantes[$clave]) && $u['n'] <= $bodega['niveles']) {
                $estantes[$clave]['items'][] = array_merge($pr, [
                    'nivel' => $u['n'],
                    'estado' => self::estadoPorLinea($pr['linea'] ?? null, (bool) ($pr['enRevision'] ?? false)),
                ]);
            }
        }

        $contados = $conDiferencias = 0;
        foreach ($estantes as &$est) {
            $est['estado'] = self::peorEstado(array_column($est['items'], 'estado'));
            $ultimo = null;
            foreach ($est['items'] as $i) {
                if (! empty($i['linea']) && ($ultimo === null || $i['linea']['inicio'] > $ultimo['inicio'])) {
                    $ultimo = $i['linea'];
                }
            }
            $est['ultimo'] = $ultimo;
            if (! in_array($est['estado'], ['Vacio', 'SinContar'], true)) {
                $contados++;
            }
            if (in_array($est['estado'], ['Media', 'Critica'], true)) {
                $conDiferencias++;
            }
        }
        unset($est);

        return [
            'estantes' => $estantes,
            'resumen' => ['total' => count($estantes), 'contados' => $contados, 'conDiferencias' => $conDiferencias],
        ];
    }

    // ---------- Gestión (RN-61) ----------

    public static function observaciones(array $c, array $r): string
    {
        if ($c['estado'] === 'En curso') {
            if ($c['ciego']) {
                return 'Conteo ciego en curso.';
            }

            return "Conteo en curso: {$r['contados']} de {$r['total']} productos contados.";
        }
        if ($c['estado'] === 'Por revisar') {
            return 'Esperando revisión del administrador. Discrepancia '.self::formatoPct($r['pct']).' %.';
        }

        return 'Discrepancia '.self::formatoPct($r['pct'])." %: {$r['faltantes']} u faltantes y {$r['sobrantes']} u sobrantes.";
    }
}
