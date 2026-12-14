<?php

namespace App\Http\Controllers;

use App\Http\Requests\MotivoRequest;
use App\Http\Requests\ReporteRequest;
use App\Servicios\Reportes;
use App\Support\Reloj;
use App\Support\Respuesta;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\File;

/** Reportes de defecto, con la foto de evidencia guardada en el servidor. */
class ReporteController extends Controller
{
    // La foto llega desde expo-image-picker. El tipo se lee del contenido, no del nombre.
    private const TIPOS = ['image/jpeg' => '.jpg', 'image/png' => '.png', 'image/webp' => '.webp'];

    private const MAX_BYTES = 8 * 1024 * 1024;

    private function ver(Request $request, array $r): array
    {
        return array_merge($r, ['foto' => Respuesta::urlFoto($request, $r['foto'])]);
    }

    /** El operador solo ve los suyos; `mios` deja al administrador pedir los propios. */
    public function index(Request $request): JsonResponse
    {
        $usuario = $this->usuario($request);
        $soloDe = ($request->boolean('mios') || $usuario['rol'] !== 'Administrador') ? $usuario['id'] : null;
        $filas = Reportes::listar($soloDe, $request->query('estado') ?: null, $this->idConsulta($request, 'conteoId'));

        return Respuesta::json(array_map(fn ($r) => $this->ver($request, $r), $filas));
    }

    /** Sube la foto de evidencia y devuelve su ruta (para POST /reportes) y su URL (para mostrarla). */
    public function foto(Request $request): JsonResponse
    {
        $archivo = $request->file('archivo');
        if (! $archivo) {
            return Respuesta::falla(422, 'Datos no válidos', 'Falta el archivo de la foto.');
        }
        if (! $archivo->isValid()) {
            return in_array($archivo->getError(), [UPLOAD_ERR_INI_SIZE, UPLOAD_ERR_FORM_SIZE], true)
                ? Respuesta::falla(413, 'Foto muy pesada', 'La foto no puede pasar de 8 MB.')
                : Respuesta::falla(400, 'Foto no recibida', 'El archivo no llegó completo. Vuelve a intentarlo.');
        }
        if ($archivo->getSize() === 0) {
            return Respuesta::falla(400, 'Foto vacía', 'El archivo llegó vacío.');
        }
        $extension = self::TIPOS[$archivo->getMimeType()] ?? null;
        if (! $extension) {
            return Respuesta::falla(415, 'Formato no válido', 'La evidencia debe ser JPEG, PNG o WebP.');
        }
        if ($archivo->getSize() > self::MAX_BYTES) {
            return Respuesta::falla(413, 'Foto muy pesada', 'La foto no puede pasar de 8 MB.');
        }

        $carpeta = config('inventrex.fotos_dir');
        File::ensureDirectoryExists($carpeta);
        $nombre = bin2hex(random_bytes(16)).$extension;
        $archivo->move($carpeta, $nombre);
        $ruta = "/fotos/{$nombre}";

        return Respuesta::json(['ok' => true, 'ruta' => $ruta, 'url' => Respuesta::urlFoto($request, $ruta)]);
    }

    public function show(Request $request, string $id): JsonResponse
    {
        $r = Reportes::obtener($this->idRuta($id));
        if (! $r) {
            return Respuesta::noEncontrado('El reporte no existe.');
        }
        $usuario = $this->usuario($request);
        if ($usuario['rol'] !== 'Administrador' && $r['usuarioId'] !== $usuario['id']) {
            return Respuesta::falla(403, 'Acción no permitida', 'Solo puedes ver tus propios reportes.');
        }

        return Respuesta::json($this->ver($request, $r));
    }

    /** Reportar un producto defectuoso. */
    public function store(ReporteRequest $request): JsonResponse
    {
        $d = $request->datos() + ['usuarioId' => $this->usuario($request)['id']];

        return Respuesta::ejecutar(fn () => Reportes::crear($d, Reloj::ahora()));
    }

    /** Aprobar el reporte y dar de baja las unidades (RN-56). */
    public function aprobar(Request $request, string $id): JsonResponse
    {
        $id = $this->idRuta($id);
        $admin = $this->usuario($request)['id'];

        return Respuesta::ejecutar(fn () => Reportes::aprobar($id, $admin, Reloj::ahora()));
    }

    /** Rechazar el reporte con un motivo. */
    public function rechazar(MotivoRequest $request, string $id): JsonResponse
    {
        $id = $this->idRuta($id);
        $admin = $this->usuario($request)['id'];
        $motivo = $request->datos()['motivo'];

        return Respuesta::ejecutar(fn () => Reportes::rechazar($id, $motivo, $admin, Reloj::ahora()));
    }
}
