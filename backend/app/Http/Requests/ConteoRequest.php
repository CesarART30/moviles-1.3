<?php

namespace App\Http\Requests;

use App\Rules\Entero;

class ConteoRequest extends AlcanceRequest
{
    public function rules(): array
    {
        return parent::rules() + [
            'responsableId' => ['nullable', Entero::id()],
            'inicio' => ['nullable', Entero::instante()],
            'fin' => ['nullable', Entero::instante()],
            'ciego' => ['sometimes', 'boolean'],
        ];
    }

    public function datos(): array
    {
        return parent::datos() + [
            'responsableId' => $this->entero('responsableId'), 'inicio' => $this->entero('inicio'),
            'fin' => $this->entero('fin'), 'ciego' => $this->si('ciego'),
        ];
    }
}
