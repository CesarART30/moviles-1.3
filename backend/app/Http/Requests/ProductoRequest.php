<?php

namespace App\Http\Requests;

use App\Rules\Entero;

class ProductoRequest extends Entrada
{
    public function rules(): array
    {
        return [
            'id' => ['nullable', Entero::id()],
            'nombre' => ['nullable', 'string'],
            'barras' => ['nullable', 'string'],
            'categoria' => ['nullable', 'string'],
            'bodegaId' => ['nullable', Entero::id()],
            'ubicacion' => ['nullable', 'string'],
            'stock' => ['nullable', new Entero],
            'minimo' => ['nullable', new Entero],
        ];
    }

    public function datos(): array
    {
        return [
            'id' => $this->entero('id'), 'nombre' => $this->texto('nombre', ''), 'barras' => $this->texto('barras'),
            'categoria' => $this->texto('categoria'), 'bodegaId' => $this->entero('bodegaId'),
            'ubicacion' => $this->texto('ubicacion'), 'stock' => $this->entero('stock'), 'minimo' => $this->entero('minimo'),
        ];
    }
}
