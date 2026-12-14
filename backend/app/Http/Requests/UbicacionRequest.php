<?php

namespace App\Http\Requests;

use App\Rules\Entero;

class UbicacionRequest extends Entrada
{
    public function rules(): array
    {
        return ['productoId' => ['required', Entero::id()], 'ubicacion' => ['present', 'string']];
    }

    public function datos(): array
    {
        return ['productoId' => $this->entero('productoId'), 'ubicacion' => $this->texto('ubicacion', '')];
    }
}
