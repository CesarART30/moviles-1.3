<?php

namespace App\Http\Requests;

class CredencialesRequest extends Entrada
{
    public function rules(): array
    {
        return ['correo' => ['nullable', 'string'], 'clave' => ['nullable', 'string']];
    }

    public function datos(): array
    {
        return ['correo' => $this->texto('correo', ''), 'clave' => $this->texto('clave', '')];
    }
}
