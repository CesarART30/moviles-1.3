<?php

namespace App\Http\Requests;

class MotivoRequest extends Entrada
{
    public function rules(): array
    {
        return ['motivo' => ['nullable', 'string']];
    }

    public function datos(): array
    {
        return ['motivo' => $this->texto('motivo', '')];
    }
}
