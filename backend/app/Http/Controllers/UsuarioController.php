<?php

namespace App\Http\Controllers;

use App\Http\Requests\ActivoRequest;
use App\Http\Requests\UsuarioRequest;
use App\Servicios\Usuarios;
use App\Support\Respuesta;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

/** Usuarios. Todo es del administrador (RN-65). */
class UsuarioController extends Controller
{
    public function index(): JsonResponse
    {
        return Respuesta::json(Usuarios::listar());
    }

    public function show(string $id): JsonResponse
    {
        $u = Usuarios::obtener($this->idRuta($id));

        return $u ? Respuesta::json($u) : Respuesta::noEncontrado('El usuario no existe.');
    }

    /** Crear (sin id) o editar (con id). */
    public function store(UsuarioRequest $request): JsonResponse
    {
        return Respuesta::ejecutar(fn () => Usuarios::guardar($request->datos()));
    }

    public function activo(ActivoRequest $request, string $id): JsonResponse
    {
        $id = $this->idRuta($id);
        $yo = $this->usuario($request)['id'];

        return Respuesta::ejecutar(fn () => Usuarios::cambiarActivo($id, $request->datos()['activo'], $yo));
    }
}
