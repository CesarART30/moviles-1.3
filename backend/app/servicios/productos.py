"""Productos, escáner y ubicaciones: puerto de la sección «Productos» de `frontend/src/data/repo.js`."""
from sqlalchemy.ext.asyncio import AsyncConnection

from ..logica.inventario import (
    MAX_CANTIDAD, cantidad_valida, codigo_estante, codigo_producto, es_barras, leer_ubicacion, norm,
    ubicacion_existe,
)
from . import bodegas
from .base import SELECT_PRODUCTO, escalar, evento, falla, ok, run, todas, una


async def obtener(con: AsyncConnection, id_: int) -> dict | None:
    return await una(con, f"{SELECT_PRODUCTO} WHERE p.id = :id", {"id": id_})


async def buscar_por_barras(con: AsyncConnection, barras: str) -> dict | None:
    return await una(con, f"{SELECT_PRODUCTO} WHERE p.barras = :barras", {"barras": barras})


async def listar(
    con: AsyncConnection, texto: str = "", bodega_id: int | None = None, solo_activos: bool = False
) -> list[dict]:
    filas = await todas(con, f"{SELECT_PRODUCTO}{' WHERE p.activo' if solo_activos else ''}")
    t = norm(texto)
    # El filtro de texto va en Python para que "algodon" encuentre "algodón", igual que en la app.
    elegidos = [
        p for p in filas
        if (not bodega_id or p["bodegaId"] == bodega_id)
        and (not t or t in norm(f"{p['nombre']} {p['codigo']} {p['barras']}"))
    ]
    return sorted(elegidos, key=lambda p: (-p["activo"], norm(p["nombre"])))


async def _registrar_asignacion(
    con: AsyncConnection, producto_id: int, desde: str | None, hasta_ubi: str, usuario_id: int, ahora: int
) -> None:
    await run(
        con,
        "INSERT INTO asignaciones (producto_id, desde, hasta, usuario_id, creado_en)"
        " VALUES (:producto_id, :desde, :hasta, :usuario_id, :ahora)",
        {"producto_id": producto_id, "desde": desde, "hasta": hasta_ubi, "usuario_id": usuario_id, "ahora": ahora},
    )


async def proximo_codigo(con: AsyncConnection) -> str:
    """El formulario de producto muestra el código que va a recibir (correlativo, RN-13)."""
    n = await escalar(
        con,
        "SELECT COALESCE(MAX(NULLIF(substring(codigo from 5), '')::int), 0) + 1 FROM productos",
    )
    return codigo_producto(n)


async def guardar(con: AsyncConnection, d: dict, usuario_id: int, ahora: int) -> dict:
    nombre = (d.get("nombre") or "").strip()
    id_ = d.get("id")
    if not nombre or not d.get("barras") or not d.get("categoria") or not d.get("bodegaId"):
        return falla("Campos incompletos", "Completa nombre, código de barras, categoría y bodega.")
    if not es_barras(d["barras"]):
        return falla("Código no válido", "El código de barras debe tener 13 dígitos.")
    if await una(con, "SELECT id FROM productos WHERE barras = :barras AND id <> :id",
                 {"barras": d["barras"], "id": id_ or 0}):
        return falla("Código duplicado", "Ya existe un producto con ese código de barras.")

    stock, minimo = d.get("stock") or 0, d.get("minimo") or 0
    if not cantidad_valida(stock) or not cantidad_valida(minimo):
        return falla("Cantidad no válida", f"El stock y el mínimo deben estar entre 0 y {MAX_CANTIDAD}.")

    ubicacion = d.get("ubicacion") or None
    bodega = await bodegas.obtener(con, d["bodegaId"])
    if not bodega:
        return falla("Bodega no válida", "La bodega indicada no existe.")
    if ubicacion and not ubicacion_existe(leer_ubicacion(ubicacion), bodega):
        return falla("Ubicación no válida", "La bodega no tiene esa ubicación.")

    if id_:
        # RN-41 y RN-63: aquí no cambian ni el stock ni la bodega
        antes = await una(con, "SELECT ubicacion FROM productos WHERE id = :id FOR UPDATE", {"id": id_})
        if not antes:
            return falla("Producto no encontrado", "El producto ya no existe.")
        await run(
            con,
            "UPDATE productos SET nombre = :nombre, barras = :barras, categoria = :categoria,"
            " ubicacion = :ubicacion, minimo = :minimo WHERE id = :id",
            {"nombre": nombre, "barras": d["barras"], "categoria": d["categoria"], "ubicacion": ubicacion,
             "minimo": minimo, "id": id_},
        )
        if ubicacion and antes["ubicacion"] != ubicacion:
            await _registrar_asignacion(con, id_, antes["ubicacion"], ubicacion, usuario_id, ahora)
        return ok(id=id_)

    nuevo = await escalar(
        con,
        "INSERT INTO productos (codigo, barras, nombre, categoria, bodega_id, ubicacion, stock, minimo)"
        " VALUES (:codigo, :barras, :nombre, :categoria, :bodega_id, :ubicacion, :stock, :minimo) RETURNING id",
        {"codigo": await proximo_codigo(con), "barras": d["barras"], "nombre": nombre, "categoria": d["categoria"],
         "bodega_id": d["bodegaId"], "ubicacion": ubicacion, "stock": stock, "minimo": minimo},
    )
    if ubicacion:
        await _registrar_asignacion(con, nuevo, None, ubicacion, usuario_id, ahora)
    return ok(id=nuevo)


async def cambiar_activo(con: AsyncConnection, id_: int, activo: bool) -> dict:
    if not activo:  # RN-43
        en_curso = await una(
            con,
            "SELECT 1 FROM lineas l JOIN conteos c ON c.id = l.conteo_id"
            " WHERE l.producto_id = :id AND c.estado = 'En curso'",
            {"id": id_},
        )
        if en_curso:
            return falla("No se puede desactivar", "El producto está en un conteo en curso.")
    if not await una(con, "SELECT id FROM productos WHERE id = :id", {"id": id_}):
        return falla("Producto no encontrado", "El producto ya no existe.")
    await run(con, "UPDATE productos SET activo = :activo WHERE id = :id", {"activo": bool(activo), "id": id_})
    return ok()


async def validar_escaneo(con: AsyncConnection, barras: str, usuario: dict) -> dict:
    """RN-28: el escáner solo asigna productos registrados, de la bodega del operador y activos."""
    p = await buscar_por_barras(con, barras)
    if not p:
        return falla("Código no registrado", "Pide al administrador que registre el producto en el catálogo.")
    if p["bodegaId"] != usuario.get("bodegaId"):
        return falla("Producto de otra bodega", f"Este producto pertenece a {p['bodega']}.")
    if not p["activo"]:
        return falla("Producto inactivo", "Este producto fue desactivado por el administrador.")
    return ok(producto=p)


async def asignar_ubicacion(con: AsyncConnection, d: dict, ahora: int) -> dict:
    producto_id, ubicacion, usuario_id = d["productoId"], d["ubicacion"], d["usuarioId"]
    await run(con, "SELECT id FROM productos WHERE id = :id FOR UPDATE", {"id": producto_id})
    p = await obtener(con, producto_id)
    if not p:
        return falla("Producto no encontrado", "El producto ya no existe.")
    bodega = await bodegas.obtener(con, p["bodegaId"])
    if not ubicacion_existe(leer_ubicacion(ubicacion), bodega):
        return falla("Ubicación no válida", "La bodega no tiene esa ubicación.")
    if p["ubicacion"] == ubicacion:  # RN-30
        return falla("Sin cambios", "El producto ya está en esa ubicación.")

    await run(con, "UPDATE productos SET ubicacion = :ubicacion WHERE id = :id",
              {"ubicacion": ubicacion, "id": producto_id})
    await _registrar_asignacion(con, producto_id, p["ubicacion"], ubicacion, usuario_id, ahora)
    nombre = await escalar(con, "SELECT nombre FROM usuarios WHERE id = :id", {"id": usuario_id})
    await evento(con, f"{nombre} asignó {ubicacion} a {p['nombre']}", ahora)
    return ok(producto=p, desde=p["ubicacion"])


async def ultimas_asignaciones(con: AsyncConnection, usuario_id: int) -> list[dict]:
    """Las 3 asignaciones más recientes del usuario (pie de la hoja del escáner)."""
    return await todas(
        con,
        'SELECT a.creado_en AS "creadoEn", a.desde, a.hasta, p.nombre'
        " FROM asignaciones a JOIN productos p ON p.id = a.producto_id"
        " WHERE a.usuario_id = :id ORDER BY a.creado_en DESC, a.id DESC LIMIT 3",
        {"id": usuario_id},
    )


def estantes_de(productos: list[dict]) -> set[str]:
    """Los estantes distintos que ocupa una lista de productos."""
    ubicaciones = (leer_ubicacion(p.get("ubicacion")) for p in productos)
    return {codigo_estante(u["p"], u["e"]) for u in ubicaciones if u}
