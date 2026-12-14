<?php

namespace App\Http\Controllers;

use App\Support\Respuesta;
use Symfony\Component\HttpFoundation\BinaryFileResponse;
use Symfony\Component\HttpFoundation\Response;

/** Sirve las fotos de evidencia guardadas por POST /reportes/foto. */
class FotoController extends Controller
{
    public function show(string $nombre): Response
    {
        $ruta = config('inventrex.fotos_dir').'/'.$nombre;
        if (! is_file($ruta)) {
            return Respuesta::noEncontrado('La foto no existe.');
        }

        return (new BinaryFileResponse($ruta))->setMaxAge(86400)->setPublic();
    }
}
