<?php

namespace App\Http\Controllers;

use Illuminate\Http\JsonResponse;

class SolicitudController extends Controller
{
    // ponytail: datos fijos en memoria; usar una tabla con migración cuando haya que guardar solicitudes nuevas.
    private const SOLICITUDES = [
        ['id' => 1, 'asunto' => 'Reposición de guantes de nitrilo en Bodega A', 'estado' => 'Pendiente'],
        ['id' => 2, 'asunto' => 'Conteo cíclico de la Bodega B', 'estado' => 'En revisión'],
        ['id' => 3, 'asunto' => 'Ajuste por discrepancia en Almacén C', 'estado' => 'Aprobada'],
        ['id' => 4, 'asunto' => 'Traslado de laptops a Oficina D', 'estado' => 'Rechazada'],
        ['id' => 5, 'asunto' => 'Baja de equipos dañados en Bodega A', 'estado' => 'Completada'],
        ['id' => 6, 'asunto' => 'Reposición de cajas de embalaje', 'estado' => 'Pendiente'],
    ];

    // GET /api/solicitudes
    public function index(): JsonResponse
    {
        return response()->json(self::SOLICITUDES, 200, [], JSON_UNESCAPED_UNICODE | JSON_PRETTY_PRINT);
    }
}
