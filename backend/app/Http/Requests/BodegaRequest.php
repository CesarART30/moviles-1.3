<?php

namespace App\Http\Requests;

use App\Rules\Entero;

class BodegaRequest extends Entrada
{
    public function rules(): array
    {
        return [
            'id' => ['nullable', Entero::id()],
            'nombre' => ['nullable', 'string'],
            'categoria' => ['nullable', 'string'],
            'jefeId' => ['nullable', Entero::id()],
            'pasillos' => ['nullable', new Entero],
            'estantes' => ['nullable', new Entero],
            'niveles' => ['nullable', new Entero],
        ];
    }

    public function datos(): array
    {
        return [
            'id' => $this->entero('id'), 'nombre' => $this->texto('nombre', ''), 'categoria' => $this->texto('categoria'),
            'jefeId' => $this->entero('jefeId'), 'pasillos' => $this->entero('pasillos'),
            'estantes' => $this->entero('estantes'), 'niveles' => $this->entero('niveles'),
        ];
    }
}
