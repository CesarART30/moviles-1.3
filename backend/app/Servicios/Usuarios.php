<?php

namespace App\Servicios;

use App\Logica\Inventario as L;
use Illuminate\Support\Facades\Hash;

/** Sesión y usuarios: puerto de la sección «Sesión y usuarios» de `frontend/src/data/repo.js`. */
final class Usuarios
{
    public static function iniciarSesion(?string $correo, ?string $clave): array
    {
        if (L::limpiar($correo) === '' || L::limpiar($clave) === '') {
            return Bd::falla('Datos incompletos', 'Por favor ingresa correo y contraseña.');
        }
        $fila = Bd::una('SELECT * FROM usuarios WHERE lower(correo) = lower(:correo)', ['correo' => L::limpiar($correo)]);
        // El mensaje es el mismo si el correo no existe o si la clave está mal: no se filtra
        // qué correos están registrados.
        if (! $fila || ! self::verificar($clave, $fila['clave'])) {
            return Bd::falla('Credenciales incorrectas', 'El correo o la contraseña son incorrectos.');
        }
        if (! $fila['activo']) {
            return Bd::falla('Usuario inactivo', 'Comunícate con el administrador.');
        }

        return Bd::ok(['usuario' => self::obtener($fila['id'])]);
    }

    /**
     * bcrypt. `password_verify` acepta también los hashes `$2b$` que dejó la versión en Python,
     * así una base que ya estaba en uso sigue funcionando sin pedir contraseñas nuevas.
     */
    public static function verificar(string $clave, string $hash): bool
    {
        return password_verify($clave, $hash);
    }

    public static function listar(): array
    {
        return Bd::todas(Bd::SELECT_USUARIO.' ORDER BY u.id');
    }

    public static function obtener(int $id): ?array
    {
        return Bd::una(Bd::SELECT_USUARIO.' WHERE u.id = :id', ['id' => $id]);
    }

    private static function conteosAbiertos(int $id): int
    {
        return Bd::escalar(
            "SELECT COUNT(*) FROM conteos WHERE responsable_id = :id AND estado IN ('Programado', 'En curso')",
            ['id' => $id],
        );
    }

    private static function hayOtroAdmin(int $id): bool
    {
        return Bd::escalar(
            "SELECT COUNT(*) FROM usuarios WHERE rol = 'Administrador' AND activo AND id <> :id",
            ['id' => $id],
        ) > 0;
    }

    public static function guardar(array $d): array
    {
        $nombre = L::limpiar($d['nombre'] ?? '');
        $correo = L::limpiar($d['correo'] ?? '');
        $rol = $d['rol'] ?? null;
        $clave = $d['clave'] ?? null;
        $id = $d['id'] ?? null;
        $bodegaIdPedida = $d['bodegaId'] ?? null;

        if ($nombre === '' || $correo === '' || ! $rol || ($rol === 'Operador' && ! $bodegaIdPedida) || (! $id && ! $clave)) {
            return Bd::falla('Campos incompletos', 'Completa nombre, correo, rol, bodega y contraseña temporal.');
        }
        if (! L::correoInstitucional($correo)) {
            return Bd::falla('Correo no válido', 'Usa un correo que termine en @uleam.edu.ec.');
        }
        if (Bd::una('SELECT id FROM usuarios WHERE lower(correo) = lower(:correo) AND id <> :id', ['correo' => $correo, 'id' => $id ?: 0])) {
            return Bd::falla('Correo duplicado', 'Ya existe un usuario con ese correo.');
        }
        if ($clave && mb_strlen($clave) < 6) {
            return Bd::falla('Contraseña corta', 'La contraseña debe tener al menos 6 caracteres.');
        }

        $bodegaId = $rol === 'Operador' ? $bodegaIdPedida : null;
        if ($bodegaId && ! Bd::una('SELECT id FROM bodegas WHERE id = :id', ['id' => $bodegaId])) {
            return Bd::falla('Bodega no válida', 'La bodega indicada no existe.');
        }

        if (! $id) {
            $nuevo = Bd::escalar(
                'INSERT INTO usuarios (nombre, correo, clave, rol, bodega_id)
                 VALUES (:nombre, :correo, :clave, :rol, :bodega_id) RETURNING id',
                ['nombre' => $nombre, 'correo' => $correo, 'clave' => Hash::make($clave), 'rol' => $rol, 'bodega_id' => $bodegaId],
            );

            return Bd::ok(['id' => $nuevo]);
        }

        $antes = Bd::una('SELECT * FROM usuarios WHERE id = :id FOR UPDATE', ['id' => $id]);
        if (! $antes) {
            return Bd::falla('Usuario no encontrado', 'El usuario ya no existe.');
        }
        if (($antes['rol'] !== $rol || $antes['bodega_id'] !== $bodegaId) && self::conteosAbiertos($id)) { // RN-50
            return Bd::falla('Conteo asignado', 'Reasigna sus conteos antes de cambiar su rol o su bodega.');
        }
        if ($antes['rol'] === 'Administrador' && $rol !== 'Administrador' && $antes['activo'] && ! self::hayOtroAdmin($id)) {
            return Bd::falla('Acción no permitida', 'Siempre debe quedar un administrador activo.');
        }

        Bd::run(
            'UPDATE usuarios SET nombre = :nombre, correo = :correo, rol = :rol, bodega_id = :bodega_id,
                    clave = COALESCE(:clave, clave) WHERE id = :id',
            ['nombre' => $nombre, 'correo' => $correo, 'rol' => $rol, 'bodega_id' => $bodegaId,
                'clave' => $clave ? Hash::make($clave) : null, 'id' => $id],
        );

        return Bd::ok(['id' => $id]);
    }

    public static function cambiarActivo(int $id, bool $activo, int $yoId): array
    {
        $u = Bd::una('SELECT id, rol FROM usuarios WHERE id = :id FOR UPDATE', ['id' => $id]);
        if (! $u) {
            return Bd::falla('Usuario no encontrado', 'El usuario ya no existe.');
        }
        if (! $activo) {
            if ($id === $yoId || ($u['rol'] === 'Administrador' && ! self::hayOtroAdmin($id))) {
                return Bd::falla('Acción no permitida', 'No puedes desactivarte a ti mismo. Siempre debe quedar un administrador activo.');
            }
            if (self::conteosAbiertos($id)) {
                return Bd::falla('Conteo asignado', 'Reasigna su conteo antes de desactivarlo.');
            }
        }
        Bd::run('UPDATE usuarios SET activo = :activo WHERE id = :id', ['activo' => $activo, 'id' => $id]);

        return Bd::ok();
    }
}
