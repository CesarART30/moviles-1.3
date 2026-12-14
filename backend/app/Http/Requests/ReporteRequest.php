<?php

namespace App\Http\Requests;

use App\Rules\Entero;

class ReporteRequest extends Entrada
{
    public function rules(): array
    {
        return [
            'productoId' => ['nullable', Entero::id()],
            'tipo' => ['nullable', 'string'],
            'unidades' => ['nullable', new Entero],
            'descripcion' => ['nullable', 'string'],
            'conteoId' => ['nullable', Entero::id()],
            // Ruta devuelta por POST /reportes/foto
            'foto' => ['nullable', 'string'],
            'latitud' => ['nullable', 'numeric'],
            'longitud' => ['nullable', 'numeric'],
            // RN-52: viene de un conteo ciego, el tope de unidades se valida al aprobar
            'sinTope' => ['sometimes', 'boolean'],
        ];
    }

    public function datos(): array
    {
        return [
            'productoId' => $this->entero('productoId'), 'tipo' => $this->texto('tipo'), 'unidades' => $this->entero('unidades'),
            'descripcion' => $this->texto('descripcion', ''), 'conteoId' => $this->entero('conteoId'),
            'foto' => $this->texto('foto'), 'latitud' => $this->numero('latitud'), 'longitud' => $this->numero('longitud'),
            'sinTope' => $this->si('sinTope'),
        ];
    }
}
