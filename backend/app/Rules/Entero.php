<?php

namespace App\Rules;

use Closure;
use Illuminate\Contracts\Validation\ValidationRule;

/**
 * Un número entero (también "12" o 12.0, como hacía Pydantic).
 *
 * Las cantidades que escribe el usuario NO se acotan aquí a propósito: las validan los
 * servicios, que devuelven la alerta con su texto exacto en vez de un 422 que la app no
 * sabría explicar. Los ids sí se acotan al rango de un `bigint` para que un número absurdo
 * responda 422 y no llegue a la base.
 */
class Entero implements ValidationRule
{
    public function __construct(private ?int $min = null, private bool $bigint = false) {}

    /** Id de la base: entero de 1 a 2^63 − 1. */
    public static function id(): self
    {
        return new self(1, true);
    }

    /** Instante en milisegundos: entero de 0 a 2^63 − 1. */
    public static function instante(): self
    {
        return new self(0, true);
    }

    public function validate(string $attribute, mixed $value, Closure $fail): void
    {
        $n = self::valor($value);
        if ($n === null) {
            $fail('El campo :attribute debe ser un número entero.');
        } elseif (($this->bigint && ! is_int($n)) || ($this->min !== null && $n < $this->min)) {
            $fail('El campo :attribute está fuera de rango.');
        }
    }

    /**
     * El entero que representa `$v`, o null si no es un entero. Un número más grande que
     * PHP_INT_MAX llega de JSON como float y se devuelve así: los servicios lo rechazan con
     * su alerta ("Cantidad no válida").
     */
    public static function valor(mixed $v): int|float|null
    {
        if (is_int($v)) {
            return $v;
        }
        if (is_float($v)) {
            if (! is_finite($v) || floor($v) !== $v) {
                return null;
            }

            return abs($v) < 2 ** 63 ? (int) $v : $v;
        }
        if (is_string($v) && preg_match('/^-?\d+\z/', $v)) {
            $i = filter_var($v, FILTER_VALIDATE_INT);

            return $i !== false ? $i : (float) $v;
        }

        return null;
    }
}
