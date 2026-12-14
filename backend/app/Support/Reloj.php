<?php

namespace App\Support;

/**
 * La hora la manda el servidor, no el celular: así nadie adelanta su reloj para contar fuera de hora.
 * Milisegundos desde 1970, igual que `Date.now()` en la app.
 */
final class Reloj
{
    public static function ahora(): int
    {
        return (int) floor(microtime(true) * 1000);
    }
}
