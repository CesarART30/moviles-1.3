<?php

namespace App\Http\Controllers;

use App\Http\Requests\AlcanceRequest;
use App\Http\Requests\ConteoRequest;
use App\Http\Requests\LineaRequest;
use App\Http\Requests\ReconteoRequest;
use App\Servicios\Conteos;
use App\Support\Reloj;
use App\Support\Respuesta;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

/** Conteos: programación del administrador y la jornada del operador. */
class ConteoController extends Controller
{
    /** Conteos con su resumen de discrepancia y su avance. */
    public function index(): JsonResponse
    {
        return Respuesta::json(Conteos::listar());
    }

    /** "41 productos en 23 estantes". */
    public function alcance(AlcanceRequest $request): JsonResponse
    {
        return Respuesta::json(Conteos::contarAlcance($request->datos()));
    }

    /** Un conteo con sus líneas. */
    public function show(string $id): JsonResponse
    {
        $c = Conteos::obtener($this->idRuta($id));

        return $c ? Respuesta::json($c) : Respuesta::noEncontrado('El conteo no existe.');
    }

    public function store(ConteoRequest $request): JsonResponse
    {
        return Respuesta::ejecutar(fn () => Conteos::programar($request->datos(), Reloj::ahora()));
    }

    /** Reprogramar un conteo que sigue en Programado (RN-48). */
    public function update(ConteoRequest $request, string $id): JsonResponse
    {
        $id = $this->idRuta($id);

        return Respuesta::ejecutar(fn () => Conteos::programar($request->datos(), Reloj::ahora(), $id));
    }

    /** Cancelar un conteo programado. */
    public function destroy(string $id): JsonResponse
    {
        $id = $this->idRuta($id);

        return Respuesta::ejecutar(fn () => Conteos::cancelar($id, Reloj::ahora()));
    }

    /** Iniciar el conteo del día (RN-47, solo su responsable). */
    public function iniciar(Request $request, string $id): JsonResponse
    {
        $id = $this->idRuta($id);
        $yo = $this->usuario($request)['id'];

        return Respuesta::ejecutar(fn () => Conteos::iniciar($id, $yo, Reloj::ahora()));
    }

    /** Guardar lo contado de un producto (RN-21 a RN-23). */
    public function linea(LineaRequest $request, string $id): JsonResponse
    {
        $d = $request->datos() + ['conteoId' => $this->idRuta($id)];
        $yo = $this->usuario($request)['id'];

        return Respuesta::ejecutar(fn () => Conteos::guardarLinea($d, $yo, Reloj::ahora()));
    }

    /** Finalizar el conteo (RN-25). */
    public function finalizar(Request $request, string $id): JsonResponse
    {
        $id = $this->idRuta($id);
        $yo = $this->usuario($request)['id'];

        return Respuesta::ejecutar(fn () => Conteos::finalizar($id, $yo, Reloj::ahora()));
    }

    /** Aprobar el ajuste de inventario (RN-53, RN-54). */
    public function aprobar(Request $request, string $id): JsonResponse
    {
        $id = $this->idRuta($id);
        $admin = $this->usuario($request)['id'];

        return Respuesta::ejecutar(fn () => Conteos::aprobarAjuste($id, $admin, Reloj::ahora()));
    }

    /** Pedir un reconteo de los productos marcados (RN-55). */
    public function reconteo(ReconteoRequest $request, string $id): JsonResponse
    {
        $id = $this->idRuta($id);
        $d = $request->datos();

        return Respuesta::ejecutar(fn () => Conteos::pedirReconteo($id, $d['productoIds'], $d['motivo'], Reloj::ahora()));
    }
}
