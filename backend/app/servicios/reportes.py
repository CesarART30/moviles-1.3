"""Reportes de defecto: puerto de la sección «Reportes de defecto» de `frontend/src/data/repo.js`."""
from sqlalchemy.ext.asyncio import AsyncConnection

from ..logica.inventario import MAX_CANTIDAD, cantidad_valida, codigo_reporte
from .base import SELECT_REPORTE, escalar, evento, falla, ok, run, todas, una


def _con_codigo(r: dict) -> dict:
    return {**r, "codigo": codigo_reporte(r["id"])}


async def listar(
    con: AsyncConnection, usuario_id: int | None = None, estado: str | None = None, conteo_id: int | None = None
) -> list[dict]:
    condiciones, params = [], {}
    if usuario_id:
        condiciones.append("r.usuario_id = :usuario_id")
        params["usuario_id"] = usuario_id
    if estado:
        condiciones.append("r.estado = :estado")
        params["estado"] = estado
    if conteo_id:
        condiciones.append("r.conteo_id = :conteo_id")
        params["conteo_id"] = conteo_id
    where = f" WHERE {' AND '.join(condiciones)}" if condiciones else ""
    filas = await todas(con, f"{SELECT_REPORTE}{where} ORDER BY r.creado_en DESC, r.id DESC", params)
    return [_con_codigo(r) for r in filas]


async def obtener(con: AsyncConnection, id_: int) -> dict | None:
    r = await una(con, f"{SELECT_REPORTE} WHERE r.id = :id", {"id": id_})
    return _con_codigo(r) if r else None


async def crear(con: AsyncConnection, d: dict, ahora: int) -> dict:
    """`sinTope`: el reporte sale de un conteo ciego; el tope de unidades se valida al aprobar (RN-52)."""
    p = await una(con, "SELECT * FROM productos WHERE id = :id AND activo", {"id": d.get("productoId")})
    if not p or not d.get("tipo") or not (d.get("descripcion") or "").strip():
        return falla("Campos incompletos.", "Selecciona el producto, el tipo de defecto y escribe una descripción.")
    if not d.get("foto"):
        return falla("Falta la evidencia.", "Toma o selecciona una foto del producto defectuoso.")
    unidades = d.get("unidades")
    if not cantidad_valida(unidades, minimo=1):
        return falla("Unidades no válidas",
                     f"Indica entre 1 y {MAX_CANTIDAD} unidades afectadas.")
    if not d.get("sinTope"):
        if p["stock"] < 1:
            return falla("Sin stock", "El sistema marca 0 unidades de este producto.")
        if unidades > p["stock"]:
            return falla("Unidades de más", f"El sistema solo tiene {p['stock']} unidades de este producto.")

    nuevo = await escalar(
        con,
        "INSERT INTO reportes (producto_id, tipo, unidades, descripcion, conteo_id, foto, latitud, longitud,"
        " usuario_id, creado_en)"
        " VALUES (:producto_id, :tipo, :unidades, :descripcion, :conteo_id, :foto, :latitud, :longitud,"
        " :usuario_id, :ahora) RETURNING id",
        {"producto_id": d["productoId"], "tipo": d["tipo"], "unidades": unidades,
         "descripcion": d["descripcion"].strip(), "conteo_id": d.get("conteoId"), "foto": d["foto"],
         "latitud": d.get("latitud"), "longitud": d.get("longitud"), "usuario_id": d["usuarioId"], "ahora": ahora},
    )
    codigo = codigo_reporte(nuevo)
    await evento(con, f"Nuevo reporte {codigo} · {p['nombre']} ({d['tipo']})", ahora)
    return ok(id=nuevo, codigo=codigo)


async def aprobar(con: AsyncConnection, id_: int, admin_id: int, ahora: int) -> dict:
    await run(con, "SELECT id FROM reportes WHERE id = :id FOR UPDATE", {"id": id_})
    r = await obtener(con, id_)
    if not r or r["estado"] != "En revisión":
        return falla("Acción no permitida", "Este reporte ya fue decidido.")
    abierto = await una(
        con,
        "SELECT 1 FROM lineas l JOIN conteos c ON c.id = l.conteo_id"
        " WHERE l.producto_id = :producto_id AND c.estado IN ('En curso', 'Por revisar')",
        {"producto_id": r["productoId"]},
    )
    if abierto:  # RN-56
        return falla("Producto en conteo",
                     "El producto está en un conteo sin cerrar. Aprueba primero el ajuste de ese conteo.")
    # Se vuelve a leer el stock con la fila bloqueada: entre el listado y el toque pudo bajar.
    stock = await escalar(con, "SELECT stock FROM productos WHERE id = :id FOR UPDATE", {"id": r["productoId"]})
    if stock < r["unidades"]:
        return falla("Stock insuficiente", f"El sistema solo tiene {stock} unidades de {r['producto']}.")

    await run(con, "UPDATE productos SET stock = stock - :unidades WHERE id = :id",
              {"unidades": r["unidades"], "id": r["productoId"]})
    await run(
        con,
        "UPDATE reportes SET estado = 'Aprobado', decidido_por = :admin, decidido_en = :ahora WHERE id = :id",
        {"admin": admin_id, "ahora": ahora, "id": id_},
    )
    await evento(con, f"Reporte {r['codigo']} aprobado: baja de {r['unidades']} u de {r['producto']}", ahora)
    return ok()


async def rechazar(con: AsyncConnection, id_: int, motivo: str | None, admin_id: int, ahora: int) -> dict:
    await run(con, "SELECT id FROM reportes WHERE id = :id FOR UPDATE", {"id": id_})
    r = await obtener(con, id_)
    if not r or r["estado"] != "En revisión":
        return falla("Acción no permitida", "Este reporte ya fue decidido.")
    if not (motivo or "").strip():
        return falla("Falta el motivo", "Escribe el motivo del rechazo.")
    await run(
        con,
        "UPDATE reportes SET estado = 'Rechazado', motivo = :motivo, decidido_por = :admin, decidido_en = :ahora"
        " WHERE id = :id",
        {"motivo": motivo.strip(), "admin": admin_id, "ahora": ahora, "id": id_},
    )
    await evento(con, f"Reporte {r['codigo']} rechazado", ahora)
    return ok()
