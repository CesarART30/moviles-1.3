<?php

namespace App\Http\Requests;

use App\Rules\Entero;

/** Bodega y alcance de un conteo: toda la bodega, una categoría o una selección de productos. */
class AlcanceRequest extends Entrada
{
    public function rules(): array
    {
        return [
            'bodegaId' => ['nullable', Entero::id()],
            'alcance' => ['sometimes', 'in:toda,categoria,seleccion'],
            'categoria' => ['nullable', 'string'],
            'seleccion' => ['sometimes', 'array'],
            'seleccion.*' => [Entero::id()],
        ];
    }

    public function datos(): array
    {
        return [
            'bodegaId' => $this->entero('bodegaId'), 'alcance' => $this->input('alcance', 'toda'),
            'categoria' => $this->texto('categoria'), 'seleccion' => $this->ids('seleccion'),
        ];
    }
}
