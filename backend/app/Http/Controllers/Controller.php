<?php

namespace App\Http\Controllers;

use App\Rules\Entero;
use Illuminate\Http\Request;
use Illuminate\Validation\ValidationException;

abstract class Controller
{
    /**
     * Id que llega en la ruta (`/conteos/{id}`). Acotarlo al rango de un `bigint` hace que un
     * número absurdo o un texto respondan 422 en vez de llegar a la base.
     */
    protected function idRuta(string $valor): int
    {
        $n = Entero::valor($valor);
        if (! is_int($n) || $n < 1) {
            throw ValidationException::withMessages(['id' => 'El id de la ruta debe ser un entero positivo.']);
        }

        return $n;
    }

    /** El usuario de la sesión, que deja el middleware `sesion`. */
    protected function usuario(Request $request): array
    {
        return $request->attributes->get('usuario');
    }

    /** Un id opcional en la query (?bodegaId=2). */
    protected function idConsulta(Request $request, string $clave): ?int
    {
        $v = $request->query($clave);
        if ($v === null || $v === '') {
            return null;
        }

        return $this->idRuta((string) $v);
    }
}
