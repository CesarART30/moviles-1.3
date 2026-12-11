"""Bodegas: puerto de la sección «Bodegas» de `frontend/src/data/repo.js`."""
from sqlalchemy.ext.asyncio import AsyncConnection

from ..logica.inventario import leer_ubicacion, ubicacion_existe
from .base import SELECT_BODEGA, escalar, falla, ok, run, todas, una


async def listar(con: AsyncConnection) -> list[dict]:
    return await todas(con, f"{SELECT_BODEGA} ORDER BY b.id")


async def obtener(con: AsyncConnection, id_: int) -> dict | None:
    return await una(con, f"{SELECT_BODEGA} WHERE b.id = :id", {"id": id_})


async def guardar(con: AsyncConnection, d: dict) -> dict:
    nombre = (d.get("nombre") or "").strip()
    id_ = d.get("id")
    if not nombre or not d.get("categoria"):
        return falla("Campos incompletos", "Completa el nombre y la categoría.")
    if await una(con, "SELECT id FROM bodegas WHERE lower(nombre) = lower(:nombre) AND id <> :id",
                 {"nombre": nombre, "id": id_ or 0}):
        return falla("Nombre duplicado", "Ya existe una bodega con ese nombre.")

    def dentro(v, maximo: int) -> bool:
        return isinstance(v, int) and not isinstance(v, bool) and 1 <= v <= maximo

    if not dentro(d.get("pasillos"), 8) or not dentro(d.get("estantes"), 10) or not dentro(d.get("niveles"), 5):
        return falla("Distribución no válida", "Usa de 1 a 8 pasillos, de 1 a 10 estantes y de 1 a 5 niveles.")
    if d.get("jefeId") and not await una(con, "SELECT id FROM usuarios WHERE id = :id", {"id": d["jefeId"]}):
        return falla("Jefe no válido", "El usuario indicado no existe.")

    valores = {
        "nombre": nombre, "categoria": d["categoria"], "jefe_id": d.get("jefeId"),
        "pasillos": d["pasillos"], "estantes": d["estantes"], "niveles": d["niveles"],
    }
    if not id_:
        nuevo = await escalar(
            con,
            "INSERT INTO bodegas (nombre, categoria, jefe_id, pasillos, estantes, niveles)"
            " VALUES (:nombre, :categoria, :jefe_id, :pasillos, :estantes, :niveles) RETURNING id",
            valores,
        )
        return ok(id=nuevo)

    # RN-45: no se quitan ubicaciones que tienen productos
    ubicados = await todas(
        con, "SELECT ubicacion FROM productos WHERE bodega_id = :id AND ubicacion IS NOT NULL", {"id": id_}
    )
    en_uso = sum(1 for p in ubicados if not ubicacion_existe(leer_ubicacion(p["ubicacion"]), d))
    if en_uso:
        mensaje = (
            "Hay 1 producto en una ubicación que se eliminaría. Reubícalo primero con el Escáner."
            if en_uso == 1 else
            f"Hay {en_uso} productos en ubicaciones que se eliminarían. Reubícalos primero con el Escáner."
        )
        return falla("Ubicaciones en uso", mensaje)

    await run(
        con,
        "UPDATE bodegas SET nombre = :nombre, categoria = :categoria, jefe_id = :jefe_id,"
        " pasillos = :pasillos, estantes = :estantes, niveles = :niveles WHERE id = :id",
        {**valores, "id": id_},
    )
    return ok(id=id_)
