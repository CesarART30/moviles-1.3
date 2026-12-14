<?php

/*
| API REST de Inventrex. Sin prefijo: la app llama directamente a /auth/login, /conteos, etc.
|
| Contrato de los comandos (POST/PUT/PATCH/DELETE):
|   200 { ok: true, ... }              la acción se hizo
|   409 { ok: false, titulo, mensaje } una regla de negocio la rechazó; `titulo` y `mensaje`
|                                      son el texto exacto de la alerta que ve el usuario
|   401 sesión ausente, vencida o de una cuenta desactivada · 403 no es del administrador
|   404 no existe · 422 el cuerpo no tiene la forma esperada
*/

use App\Http\Controllers\AuthController;
use App\Http\Controllers\BodegaController;
use App\Http\Controllers\ConteoController;
use App\Http\Controllers\FotoController;
use App\Http\Controllers\ProductoController;
use App\Http\Controllers\ReporteController;
use App\Http\Controllers\SistemaController;
use App\Http\Controllers\TableroController;
use App\Http\Controllers\UsuarioController;
use Illuminate\Support\Facades\Route;

// ---------- Públicas ----------
Route::get('/salud', [SistemaController::class, 'salud']);
Route::post('/auth/login', [AuthController::class, 'login'])->middleware('throttle:login');
Route::get('/fotos/{nombre}', [FotoController::class, 'show'])->where('nombre', '[A-Za-z0-9]+\.(jpg|png|webp)');

// ---------- Con sesión (operador o administrador) ----------
Route::middleware('sesion')->group(function () {
    Route::get('/auth/yo', [AuthController::class, 'yo']);
    Route::post('/auth/logout', [AuthController::class, 'logout']);
    Route::post('/sincronizar', [SistemaController::class, 'sincronizar']);

    Route::get('/bodegas', [BodegaController::class, 'index']);
    Route::get('/bodegas/{id}', [BodegaController::class, 'show']);

    Route::get('/productos', [ProductoController::class, 'index']);
    Route::get('/productos/barras/{barras}', [ProductoController::class, 'porBarras']);
    Route::get('/productos/escaneo/{barras}', [ProductoController::class, 'escaneo']);
    Route::post('/productos/ubicacion', [ProductoController::class, 'ubicacion']);
    Route::get('/productos/ubicacion/ultimas', [ProductoController::class, 'ultimas']);

    Route::get('/conteos', [ConteoController::class, 'index']);
    Route::get('/conteos/{id}', [ConteoController::class, 'show']);
    Route::post('/conteos/{id}/iniciar', [ConteoController::class, 'iniciar']);
    Route::post('/conteos/{id}/lineas', [ConteoController::class, 'linea']);
    Route::post('/conteos/{id}/finalizar', [ConteoController::class, 'finalizar']);

    Route::get('/reportes', [ReporteController::class, 'index']);
    Route::post('/reportes/foto', [ReporteController::class, 'foto']);
    Route::get('/reportes/{id}', [ReporteController::class, 'show']);
    Route::post('/reportes', [ReporteController::class, 'store']);

    Route::get('/tablero/inicio', [TableroController::class, 'inicio']);
    Route::get('/tablero/bodegas', [TableroController::class, 'bodegas']);
    Route::get('/tablero/mapa/{bodegaId}', [TableroController::class, 'mapa']);

    // ---------- Solo administrador ----------
    Route::middleware('admin')->group(function () {
        Route::post('/restablecer', [SistemaController::class, 'restablecer']);

        Route::get('/usuarios', [UsuarioController::class, 'index']);
        Route::get('/usuarios/{id}', [UsuarioController::class, 'show']);
        Route::post('/usuarios', [UsuarioController::class, 'store']);
        Route::patch('/usuarios/{id}/activo', [UsuarioController::class, 'activo']);

        Route::post('/bodegas', [BodegaController::class, 'store']);

        Route::get('/productos/proximo-codigo', [ProductoController::class, 'proximoCodigo']);
        Route::post('/productos', [ProductoController::class, 'store']);
        Route::patch('/productos/{id}/activo', [ProductoController::class, 'activo']);

        Route::post('/conteos', [ConteoController::class, 'store']);
        Route::post('/conteos/alcance', [ConteoController::class, 'alcance']);
        Route::put('/conteos/{id}', [ConteoController::class, 'update']);
        Route::delete('/conteos/{id}', [ConteoController::class, 'destroy']);
        Route::post('/conteos/{id}/aprobar', [ConteoController::class, 'aprobar']);
        Route::post('/conteos/{id}/reconteo', [ConteoController::class, 'reconteo']);

        Route::post('/reportes/{id}/aprobar', [ReporteController::class, 'aprobar']);
        Route::post('/reportes/{id}/rechazar', [ReporteController::class, 'rechazar']);

        Route::get('/tablero/panel', [TableroController::class, 'panel']);
        Route::get('/tablero/totales', [TableroController::class, 'totales']);
    });

    // Va al final para que /productos/proximo-codigo no la tome como un id
    Route::get('/productos/{id}', [ProductoController::class, 'show']);
});
