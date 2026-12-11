"""Sesión y usuarios: puerto de la sección «Sesión y usuarios» de `frontend/src/data/repo.js`."""
from sqlalchemy.ext.asyncio import AsyncConnection

from ..logica.inventario import correo_institucional
from ..security import hashear, verificar
from .base import SELECT_USUARIO, escalar, falla, ok, run, todas, una


async def iniciar_sesion(con: AsyncConnection, correo: str | None, clave: str | None) -> dict:
    if not (correo or "").strip() or not (clave or "").strip():
        return falla("Datos incompletos", "Por favor ingresa correo y contraseña.")
    fila = await una(con, "SELECT * FROM usuarios WHERE lower(correo) = lower(:correo)",
                     {"correo": correo.strip()})
    # El mensaje es el mismo si el correo no existe o si la clave está mal: no se filtra
    # qué correos están registrados.
    if not fila or not verificar(clave, fila["clave"]):
        return falla("Credenciales incorrectas", "El correo o la contraseña son incorrectos.")
    if not fila["activo"]:
        return falla("Usuario inactivo", "Comunícate con el administrador.")
    usuario = await una(con, f"{SELECT_USUARIO} WHERE u.id = :id", {"id": fila["id"]})
    return ok(usuario=usuario)


async def listar(con: AsyncConnection) -> list[dict]:
    return await todas(con, f"{SELECT_USUARIO} ORDER BY u.id")


async def obtener(con: AsyncConnection, id_: int) -> dict | None:
    return await una(con, f"{SELECT_USUARIO} WHERE u.id = :id", {"id": id_})


async def _conteos_abiertos(con: AsyncConnection, id_: int) -> int:
    return await escalar(
        con,
        "SELECT COUNT(*) FROM conteos WHERE responsable_id = :id AND estado IN ('Programado', 'En curso')",
        {"id": id_},
    )


async def _hay_otro_admin(con: AsyncConnection, id_: int) -> bool:
    n = await escalar(
        con,
        "SELECT COUNT(*) FROM usuarios WHERE rol = 'Administrador' AND activo AND id <> :id",
        {"id": id_},
    )
    return n > 0


async def guardar(con: AsyncConnection, d: dict) -> dict:
    nombre = (d.get("nombre") or "").strip()
    correo = (d.get("correo") or "").strip()
    rol, clave, id_ = d.get("rol"), d.get("clave"), d.get("id")
    bodega_id_pedida = d.get("bodegaId")

    if not nombre or not correo or not rol or (rol == "Operador" and not bodega_id_pedida) or (not id_ and not clave):
        return falla("Campos incompletos", "Completa nombre, correo, rol, bodega y contraseña temporal.")
    if not correo_institucional(correo):
        return falla("Correo no válido", "Usa un correo que termine en @uleam.edu.ec.")
    if await una(con, "SELECT id FROM usuarios WHERE lower(correo) = lower(:correo) AND id <> :id",
                 {"correo": correo, "id": id_ or 0}):
        return falla("Correo duplicado", "Ya existe un usuario con ese correo.")
    if clave and len(clave) < 6:
        return falla("Contraseña corta", "La contraseña debe tener al menos 6 caracteres.")

    bodega_id = bodega_id_pedida if rol == "Operador" else None
    if bodega_id and not await una(con, "SELECT id FROM bodegas WHERE id = :id", {"id": bodega_id}):
        return falla("Bodega no válida", "La bodega indicada no existe.")

    if not id_:
        nuevo = await escalar(
            con,
            "INSERT INTO usuarios (nombre, correo, clave, rol, bodega_id)"
            " VALUES (:nombre, :correo, :clave, :rol, :bodega_id) RETURNING id",
            {"nombre": nombre, "correo": correo, "clave": hashear(clave), "rol": rol, "bodega_id": bodega_id},
        )
        return ok(id=nuevo)

    antes = await una(con, "SELECT * FROM usuarios WHERE id = :id FOR UPDATE", {"id": id_})
    if not antes:
        return falla("Usuario no encontrado", "El usuario ya no existe.")
    if (antes["rol"] != rol or antes["bodega_id"] != bodega_id) and await _conteos_abiertos(con, id_):  # RN-50
        return falla("Conteo asignado", "Reasigna sus conteos antes de cambiar su rol o su bodega.")
    if antes["rol"] == "Administrador" and rol != "Administrador" and antes["activo"] \
            and not await _hay_otro_admin(con, id_):
        return falla("Acción no permitida", "Siempre debe quedar un administrador activo.")

    await run(
        con,
        "UPDATE usuarios SET nombre = :nombre, correo = :correo, rol = :rol, bodega_id = :bodega_id,"
        " clave = COALESCE(:clave, clave) WHERE id = :id",
        {"nombre": nombre, "correo": correo, "rol": rol, "bodega_id": bodega_id,
         "clave": hashear(clave) if clave else None, "id": id_},
    )
    return ok(id=id_)


async def cambiar_activo(con: AsyncConnection, id_: int, activo: bool, yo_id: int) -> dict:
    u = await una(con, "SELECT id, rol FROM usuarios WHERE id = :id FOR UPDATE", {"id": id_})
    if not u:
        return falla("Usuario no encontrado", "El usuario ya no existe.")
    if not activo:
        if id_ == yo_id or (u["rol"] == "Administrador" and not await _hay_otro_admin(con, id_)):
            return falla("Acción no permitida",
                         "No puedes desactivarte a ti mismo. Siempre debe quedar un administrador activo.")
        if await _conteos_abiertos(con, id_):
            return falla("Conteo asignado", "Reasigna su conteo antes de desactivarlo.")
    await run(con, "UPDATE usuarios SET activo = :activo WHERE id = :id", {"activo": bool(activo), "id": id_})
    return ok()
