<?php

namespace App\Http\Middleware;

use App\Support\Respuesta;
use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

/** Ruta solo del administrador (RN-65). Va después de `sesion`. */
class SoloAdministrador
{
    public function handle(Request $request, Closure $next): Response
    {
        if (($request->attributes->get('usuario')['rol'] ?? null) !== 'Administrador') {
            return Respuesta::falla(403, 'Acción no permitida', 'Esta acción es solo del administrador.');
        }

        return $next($request);
    }
}
