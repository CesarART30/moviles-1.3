<?php

namespace App\Http\Requests;

use App\Rules\Entero;

class UsuarioRequest extends Entrada
{
    public function rules(): array
    {
        return [
            'id' => ['nullable', Entero::id()],
            'nombre' => ['nullable', 'string'],
            'correo' => ['nullable', 'string'],
            'rol' => ['nullable', 'in:Operador,Administrador'],
            'bodegaId' => ['nullable', Entero::id()],
            // Al crear es obligatoria; al editar, vacía significa "no la cambies".
            'clave' => ['nullable', 'string'],
        ];
    }

    public function datos(): array
    {
        return [
            'id' => $this->entero('id'), 'nombre' => $this->texto('nombre', ''), 'correo' => $this->texto('correo', ''),
            'rol' => $this->texto('rol'), 'bodegaId' => $this->entero('bodegaId'), 'clave' => $this->texto('clave'),
        ];
    }
}
