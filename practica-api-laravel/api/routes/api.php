<?php

use App\Http\Controllers\SolicitudController;
use Illuminate\Support\Facades\Route;

// Laravel agrega el prefijo /api a todas las rutas de este archivo.
Route::get('/solicitudes', [SolicitudController::class, 'index']);
