<?php

namespace App\Http\Controllers;

use App\Http\Requests\ActivoRequest;
use App\Http\Requests\ProductoRequest;
use App\Http\Requests\UbicacionRequest;
use App\Servicios\Productos;
use App\Support\Reloj;
use App\Support\Respuesta;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

/** Catálogo de productos y el escáner del operador. */
class ProductoController extends Controller
{
    /** ?texto= busca en nombre, código y código de barras, sin distinguir tildes. */
    public function index(Request $request): JsonResponse
    {
        return Respuesta::json(Productos::listar(
            (string) $request->query('texto', ''),
            $this->idConsulta($request, 'bodegaId'),
            $request->boolean('soloActivos'),
        ));
    }

    /** Código correlativo del próximo producto (RN-13). */
    public function proximoCodigo(): JsonResponse
    {
        return Respuesta::json(['codigo' => Productos::proximoCodigo()]);
    }

    /** Producto por código de barras, o `null` si no existe. */
    public function porBarras(string $barras): JsonResponse
    {
        $p = Productos::buscarPorBarras($barras);

        // JsonResponse convierte null en {}: la app espera `null` literal cuando no hay producto.
        return $p ? Respuesta::json($p) : (new JsonResponse)->setJson('null');
    }

    /** Valida un código escaneado para la bodega del operador (RN-28). */
    public function escaneo(Request $request, string $barras): JsonResponse
    {
        return Respuesta::comando(Productos::validarEscaneo($barras, $this->usuario($request)));
    }

    public function show(string $id): JsonResponse
    {
        $p = Productos::obtener($this->idRuta($id));

        return $p ? Respuesta::json($p) : Respuesta::noEncontrado('El producto no existe.');
    }

    public function store(ProductoRequest $request): JsonResponse
    {
        $adminId = $this->usuario($request)['id'];

        return Respuesta::ejecutar(fn () => Productos::guardar($request->datos(), $adminId, Reloj::ahora()));
    }

    /** Activar o desactivar (RN-43). */
    public function activo(ActivoRequest $request, string $id): JsonResponse
    {
        $id = $this->idRuta($id);

        return Respuesta::ejecutar(fn () => Productos::cambiarActivo($id, $request->datos()['activo']));
    }

    /** Asignar la ubicación desde el Escáner (RN-29, RN-30). */
    public function ubicacion(UbicacionRequest $request): JsonResponse
    {
        $d = $request->datos() + ['usuarioId' => $this->usuario($request)['id']];

        return Respuesta::ejecutar(fn () => Productos::asignarUbicacion($d, Reloj::ahora()));
    }

    /** Las 3 últimas asignaciones del usuario de la sesión. */
    public function ultimas(Request $request): JsonResponse
    {
        return Respuesta::json(Productos::ultimasAsignaciones($this->usuario($request)['id']));
    }
}
