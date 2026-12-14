<?php

namespace App\Http\Requests;

use App\Rules\Entero;

class ReconteoRequest extends Entrada
{
    public function rules(): array
    {
        return [
            'productoIds' => ['sometimes', 'array'],
            'productoIds.*' => [Entero::id()],
            'motivo' => ['nullable', 'string'],
        ];
    }

    public function datos(): array
    {
        return ['productoIds' => $this->ids('productoIds'), 'motivo' => $this->texto('motivo', '')];
    }
}
