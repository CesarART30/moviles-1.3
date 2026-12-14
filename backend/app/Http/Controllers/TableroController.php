<?php

namespace App\Http\Controllers;

use App\Servicios\Tablero;
use App\Support\Respuesta;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

/** Lecturas que arman una pantalla completa: Panel, Inicio, Gestión y el mapa de bodega. */
class TableroController extends Controller
{
    /** Contadores y conteos de la pantalla Inicio (RN-60). */
    public function inicio(): JsonResponse
    {
        return Respuesta::json(Tablero::inicio());
    }

    /** Panel del administrador. */
    public function panel(): JsonResponse
    {
        return Respuesta::json(Tablero::panel());
    }

    /** Totales de catálogo, usuarios y bodegas (pantalla Más). */
    public function totales(): JsonResponse
    {
        return Respuesta::json(Tablero::totalesAdmin());
    }

    /** Último conteo no programado de cada bodega (pantalla Gestión). */
    public function bodegas(): JsonResponse
    {
        return Respuesta::json(Tablero::ultimosPorBodega());
    }

    /** Plano de la bodega con el estado de cada estante (RN-31). `ocultarCiego` aplica RN-52. */
    public function mapa(Request $request, string $bodegaId): JsonResponse
    {
        $datos = Tablero::mapa($this->idRuta($bodegaId), $request->boolean('ocultarCiego'));

        return $datos ? Respuesta::json($datos) : Respuesta::noEncontrado('La bodega no existe.');
    }
}
