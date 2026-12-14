<?php

use App\Http\Middleware\SesionActiva;
use App\Http\Middleware\SoloAdministrador;
use Illuminate\Foundation\Application;
use Illuminate\Foundation\Configuration\Exceptions;
use Illuminate\Foundation\Configuration\Middleware;
use Illuminate\Foundation\Http\Middleware\ConvertEmptyStringsToNull;
use Illuminate\Foundation\Http\Middleware\TrimStrings;
use Illuminate\Http\Exceptions\HttpResponseException;
use Illuminate\Http\Request;
use Illuminate\Validation\ValidationException;
use Symfony\Component\HttpKernel\Exception\HttpExceptionInterface;

return Application::configure(basePath: dirname(__DIR__))
    ->withRouting(
        // Sin prefijo "/api": la app de Expo llama a /auth/login, /conteos, etc.
        api: __DIR__.'/../routes/api.php',
        commands: __DIR__.'/../routes/console.php',
        apiPrefix: '',
    )
    ->withMiddleware(function (Middleware $middleware): void {
        // Los servicios reciben el texto tal cual llega: "" no se vuelve null (las alertas de
        // "Campos incompletos" dependen de eso) y la contraseña no se recorta.
        $middleware->remove([ConvertEmptyStringsToNull::class, TrimStrings::class]);
        // Render y otros proveedores ponen un proxy delante: así la URL de las fotos sale con https.
        $middleware->trustProxies(at: '*');
        $middleware->alias([
            'sesion' => SesionActiva::class,
            'admin' => SoloAdministrador::class,
        ]);
    })
    ->withExceptions(function (Exceptions $exceptions): void {
        // Es una API: todo error sale en JSON, con la misma forma que las alertas del negocio.
        $exceptions->shouldRenderJsonWhen(fn () => true);

        $exceptions->render(function (ValidationException $e) {
            return response()->json([
                'ok' => false,
                'titulo' => 'Datos no válidos',
                'mensaje' => $e->validator->errors()->first(),
                'errores' => $e->errors(),
            ], 422, [], JSON_UNESCAPED_UNICODE);
        });

        $exceptions->render(function (HttpExceptionInterface $e) {
            $estado = $e->getStatusCode();
            [$titulo, $mensaje] = match ($estado) {
                404 => ['No encontrado', 'La ruta no existe.'],
                405 => ['Método no permitido', 'La ruta no acepta ese método.'],
                429 => ['Demasiados intentos', 'Espera un minuto antes de volver a intentarlo.'],
                default => ['Error', 'No se pudo completar la acción.'],
            };

            return response()->json(
                ['ok' => false, 'titulo' => $titulo, 'mensaje' => $e->getMessage() ?: $mensaje],
                $estado,
                $e->getHeaders(),
                JSON_UNESCAPED_UNICODE,
            );
        });

        // Red de seguridad: un fallo no previsto llega a la app como alerta, no como un 500 crudo.
        // El detalle queda en el log del servidor (Laravel lo reporta igual).
        $exceptions->render(function (Throwable $e, Request $request) {
            if ($e instanceof HttpResponseException) {
                return $e->getResponse();
            }
            if ($e instanceof \Illuminate\Auth\AuthenticationException) {
                return null;
            }

            return response()->json([
                'ok' => false,
                'titulo' => 'Error del servidor',
                'mensaje' => 'No se pudo completar la acción. Vuelve a intentarlo; si sigue igual, avisa al administrador.',
            ], 500, [], JSON_UNESCAPED_UNICODE);
        });
    })->create();
