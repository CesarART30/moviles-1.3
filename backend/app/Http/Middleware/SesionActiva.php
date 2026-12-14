<?php

namespace App\Http\Middleware;

use App\Servicios\Usuarios;
use App\Support\Respuesta;
use Closure;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Symfony\Component\HttpFoundation\Response;

/**
 * Ruta protegida: exige un token de Sanctum válido (no vencido) de una cuenta activa.
 *
 * Deja en `$request->attributes['usuario']` el usuario de la sesión, con la misma forma que
 * devuelve GET /usuarios/{id} (camelCase, `activo` en 0/1 y el nombre de su bodega).
 */
class SesionActiva
{
    public function handle(Request $request, Closure $next): Response
    {
        // Cada petición resuelve su propio token (en las pruebas la app se reutiliza entre peticiones).
        Auth::forgetGuards();

        if (! $request->bearerToken()) {
            return Respuesta::falla(401, 'Sesión terminada', 'Falta el token de la sesión.')
                ->header('WWW-Authenticate', 'Bearer');
        }
        $cuenta = Auth::guard('sanctum')->user();
        if (! $cuenta) {
            return Respuesta::falla(401, 'Sesión terminada', 'La sesión expiró. Vuelve a iniciar sesión.')
                ->header('WWW-Authenticate', 'Bearer');
        }
        $usuario = Usuarios::obtener($cuenta->id);
        if (! $usuario || ! $usuario['activo']) {
            return Respuesta::falla(401, 'Sesión terminada', 'La cuenta ya no está activa.');
        }

        Auth::setUser($cuenta);
        $request->attributes->set('usuario', $usuario);

        return $next($request);
    }
}
