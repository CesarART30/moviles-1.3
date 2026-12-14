<?php

namespace App\Support;

use Closure;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Throwable;

/** Cómo salen las respuestas hacia la app. */
final class Respuesta
{
    public static function json(mixed $datos, int $estado = 200): JsonResponse
    {
        return new JsonResponse($datos, $estado, [], JSON_UNESCAPED_UNICODE | JSON_PRESERVE_ZERO_FRACTION);
    }

    /**
     * Devuelve el `{ ok, titulo, mensaje }` de los servicios.
     *
     * Las reglas de negocio que rechazan la acción salen con 409: no son errores de protocolo,
     * son la alerta que el usuario tiene que leer. La app mira `ok` en el cuerpo, no el código.
     */
    public static function comando(array $resultado): JsonResponse
    {
        return self::json($resultado, $resultado['ok'] ? 200 : 409);
    }

    /**
     * Corre un comando en una transacción: confirma si salió bien y deshace si una regla lo
     * rechazó, así no quedan a medias los comandos que escriben antes de su última validación.
     */
    public static function ejecutar(Closure $comando): JsonResponse
    {
        DB::beginTransaction();
        try {
            $resultado = $comando();
        } catch (Throwable $e) {
            DB::rollBack();
            throw $e;
        }
        $resultado['ok'] ? DB::commit() : DB::rollBack();

        return self::comando($resultado);
    }

    public static function falla(int $estado, string $titulo, string $mensaje): JsonResponse
    {
        return self::json(['ok' => false, 'titulo' => $titulo, 'mensaje' => $mensaje], $estado);
    }

    public static function noEncontrado(string $mensaje): JsonResponse
    {
        return self::falla(404, 'No encontrado', $mensaje);
    }

    /**
     * Convierte la ruta guardada ("/fotos/x.jpg") en una URL que el celular pueda abrir.
     * Si URL_PUBLICA está vacía se usa el host de la petición, así el teléfono recibe la IP de la PC.
     */
    public static function urlFoto(Request $request, ?string $guardada): ?string
    {
        if (! $guardada || ! str_starts_with($guardada, '/fotos/')) {
            return $guardada;
        }
        $base = config('inventrex.url_publica') ?: $request->root();

        return rtrim($base, '/').$guardada;
    }
}
