<?php

namespace App\Http\Requests;

use App\Rules\Entero;

class LineaRequest extends Entrada
{
    public function rules(): array
    {
        return [
            'productoId' => ['required', Entero::id()],
            // null es "sin contar"; el servicio exige un entero >= 0 para guardar.
            'contado' => ['nullable', new Entero],
            'observacion' => ['nullable', 'string'],
        ];
    }

    public function datos(): array
    {
        return [
            'productoId' => $this->entero('productoId'), 'contado' => $this->entero('contado'),
            'observacion' => $this->texto('observacion'),
        ];
    }
}
