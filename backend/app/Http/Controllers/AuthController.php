<?php

namespace App\Http\Controllers;

use App\Http\Requests\CredencialesRequest;
use App\Models\Usuario;
use App\Servicios\Usuarios;
use App\Support\Respuesta;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

/** Sesión: login, datos del usuario del token y cierre de sesión (tokens de Sanctum). */
class AuthController extends Controller
{
    public function login(CredencialesRequest $request): JsonResponse
    {
        $d = $request->datos();
        $r = Usuarios::iniciarSesion($d['correo'], $d['clave']);
        if (! $r['ok']) {
            return Respuesta::json($r, 401);
        }
        $token = Usuario::findOrFail($r['usuario']['id'])
            ->createToken('app', ['*'], now()->addHours(config('inventrex.token_horas')))
            ->plainTextToken;

        return Respuesta::json($r + ['token' => $token]);
    }

    /** Permite a la app comprobar que el token guardado sigue sirviendo al arrancar. */
    public function yo(Request $request): JsonResponse
    {
        return Respuesta::json(['ok' => true, 'usuario' => $this->usuario($request)]);
    }

    /** Invalida el token de esta sesión en el servidor (los de otros dispositivos siguen). */
    public function logout(Request $request): JsonResponse
    {
        $request->user()?->currentAccessToken()?->delete();

        return Respuesta::json(['ok' => true]);
    }
}
