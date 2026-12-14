<?php

namespace App\Http\Requests;

use App\Rules\Entero;
use Illuminate\Foundation\Http\FormRequest;

/**
 * Base de los cuerpos de las peticiones. Los nombres son los que usa la app (camelCase).
 * Cada hija declara sus reglas y arma `datos()` con los valores por defecto, igual que
 * hacían los modelos de Pydantic en la versión anterior.
 */
abstract class Entrada extends FormRequest
{
    public function authorize(): bool
    {
        return true; // el permiso lo deciden los middleware `sesion` y `admin`
    }

    abstract public function datos(): array;

    public function messages(): array
    {
        return [
            'required' => 'Falta el campo :attribute.',
            'present' => 'Falta el campo :attribute.',
            'string' => 'El campo :attribute debe ser texto.',
            'boolean' => 'El campo :attribute debe ser verdadero o falso.',
            'array' => 'El campo :attribute debe ser una lista.',
            'in' => 'El valor de :attribute no es válido.',
            'numeric' => 'El campo :attribute debe ser un número.',
        ];
    }

    protected function entero(string $clave): int|float|null
    {
        return Entero::valor($this->input($clave));
    }

    protected function texto(string $clave, ?string $porDefecto = null): ?string
    {
        return $this->input($clave) ?? $porDefecto;
    }

    protected function si(string $clave): bool
    {
        return filter_var($this->input($clave, false), FILTER_VALIDATE_BOOLEAN);
    }

    protected function numero(string $clave): ?float
    {
        $v = $this->input($clave);

        return $v === null ? null : (float) $v;
    }

    /** @return list<int> */
    protected function ids(string $clave): array
    {
        return array_map(fn ($v) => Entero::valor($v), array_values($this->input($clave, [])));
    }
}
