<?php

namespace App\Http\Controllers;

use App\Http\Requests\BodegaRequest;
use App\Servicios\Bodegas;
use App\Support\Respuesta;
use Illuminate\Http\JsonResponse;

/** Bodegas. Las lee cualquier sesión; solo el administrador las crea o edita. */
class BodegaController extends Controller
{
    public function index(): JsonResponse
    {
        return Respuesta::json(Bodegas::listar());
    }

    public function show(string $id): JsonResponse
    {
        $b = Bodegas::obtener($this->idRuta($id));

        return $b ? Respuesta::json($b) : Respuesta::noEncontrado('La bodega no existe.');
    }

    public function store(BodegaRequest $request): JsonResponse
    {
        return Respuesta::ejecutar(fn () => Bodegas::guardar($request->datos()));
    }
}
