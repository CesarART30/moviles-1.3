<?php

namespace App\Http\Requests;

class ActivoRequest extends Entrada
{
    public function rules(): array
    {
        return ['activo' => ['required', 'boolean']];
    }

    public function datos(): array
    {
        return ['activo' => $this->si('activo')];
    }
}
