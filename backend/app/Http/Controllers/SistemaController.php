<?php

namespace App\Http\Controllers;

use App\Servicios\Conteos;
use App\Servicios\DatosEjemplo;
use App\Support\Reloj;
use App\Support\Respuesta;
use Illuminate\Http\JsonResponse;
use Illuminate\Support\Facades\DB;

/** Estado del servidor, cierre automático de conteos y restablecer los datos de ejemplo. */
class SistemaController extends Controller
{
    /** No pide token: sirve para probar desde el navegador o el celular que el servidor se alcanza. */
    public function salud(): JsonResponse
    {
        DB::select('SELECT 1');

        return Respuesta::json(['ok' => true, 'servicio' => 'inventrex', 'ahora' => Reloj::ahora()]);
    }

    /** Cierra los conteos cuyo tiempo se agotó (RN-26, RN-64). La app refresca solo si cerró alguno. */
    public function sincronizar(): JsonResponse
    {
        $cerrados = DB::transaction(fn () => Conteos::sincronizar(Reloj::ahora()));

        return Respuesta::json(['ok' => true, 'cerrados' => $cerrados]);
    }

    /** Vuelve a los datos de ejemplo (botón del Panel). */
    public function restablecer(): JsonResponse
    {
        DatosEjemplo::restablecer(Reloj::ahora());

        return Respuesta::json(['ok' => true]);
    }
}
