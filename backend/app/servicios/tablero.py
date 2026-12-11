"""Panel, mapa, gestión e inicio: puerto de la última sección de `frontend/src/data/repo.js`.

Son solo lecturas: arman los mismos objetos que ya consumen las pantallas.
"""
from sqlalchemy.ext.asyncio import AsyncConnection

from ..logica.inventario import armar_mapa
from . import bodegas, conteos, reportes, usuarios
from .base import todas


async def ultimos_por_bodega(con: AsyncConnection) -> list[dict]:
    lista_bodegas = await bodegas.listar(con)
    lista_conteos = await conteos.listar(con)
    return [
        {
            "bodega": b,
            "conteo": next(
                (c for c in lista_conteos if c["bodegaId"] == b["id"] and c["estado"] != "Programado"), None
            ),
        }
        for b in lista_bodegas
    ]


async def panel(con: AsyncConnection) -> dict:
    lista_conteos = await conteos.listar(con)
    por_bodega = await ultimos_por_bodega(con)
    lista_reportes = await reportes.listar(con)
    actividad = await todas(
        con, 'SELECT texto, creado_en AS "creadoEn" FROM actividad ORDER BY creado_en DESC, id DESC LIMIT 4'
    )

    pcts = [
        {"id": x["bodega"]["id"], "nombre": x["bodega"]["nombre"], "pct": x["conteo"]["resumen"]["pct"]}
        for x in por_bodega if x["conteo"]
    ]
    return {
        "enCurso": sum(1 for c in lista_conteos if c["estado"] == "En curso"),
        "porRevisar": sum(1 for c in lista_conteos if c["estado"] == "Por revisar"),
        "reportesPorAprobar": sum(1 for r in lista_reportes if r["estado"] == "En revisión"),
        "promedio": (sum(p["pct"] for p in pcts) / len(pcts)) if pcts else 0,
        "atencion": sorted([p for p in pcts if p["pct"] >= 10], key=lambda p: -p["pct"]),
        "actividad": actividad,
    }


async def mapa(con: AsyncConnection, bodega_id: int, ocultar_ciego: bool) -> dict | None:
    bodega = await bodegas.obtener(con, bodega_id)
    if not bodega:
        return None
    prods = await todas(
        con,
        "SELECT id, codigo, nombre, ubicacion, stock FROM productos WHERE bodega_id = :id AND activo",
        {"id": bodega_id},
    )
    lineas = await todas(
        con,
        'SELECT l.producto_id AS "productoId", l.sistema, l.contado, c.inicio, c.estado, c.ciego::int AS ciego,'
        " u.nombre AS responsable"
        " FROM lineas l JOIN conteos c ON c.id = l.conteo_id JOIN usuarios u ON u.id = c.responsable_id"
        " WHERE c.bodega_id = :id AND c.estado <> 'Programado' ORDER BY c.inicio DESC, c.id DESC",
        {"id": bodega_id},
    )
    ultimas: dict[int, dict] = {}
    for l in lineas:
        if ocultar_ciego and l["ciego"] and l["estado"] == "En curso":  # RN-52
            continue
        ultimas.setdefault(l["productoId"], l)

    en_revision = {
        r["productoId"] for r in await todas(
            con, 'SELECT producto_id AS "productoId" FROM reportes WHERE estado = \'En revisión\''
        )
    }
    productos = [
        {**p, "enRevision": p["id"] in en_revision, "linea": ultimas.get(p["id"])} for p in prods
    ]
    return {"bodega": bodega, "productos": productos, "mapa": armar_mapa(bodega, productos)}


async def inicio(con: AsyncConnection) -> dict:
    """Los tres contadores de Inicio cuentan todas las bodegas, igual que la lista de Inventarios (RN-60)."""
    lista = await conteos.listar(con)

    def cuenta(*estados: str) -> int:
        return sum(1 for c in lista if c["estado"] in estados)

    return {
        "seguidos": cuenta("En curso", "Por revisar"),
        "normales": cuenta("Programado"),
        "concretados": cuenta("Revisado"),
        "conteos": lista,
    }


async def totales_admin(con: AsyncConnection) -> dict:
    prods = await todas(con, "SELECT stock, minimo FROM productos WHERE activo")
    lista_usuarios = await usuarios.listar(con)
    lista_bodegas = await bodegas.listar(con)
    return {
        "productos": len(prods),
        "bajoMinimo": sum(1 for p in prods if p["stock"] < p["minimo"]),
        "usuarios": len(lista_usuarios),
        "inactivos": sum(1 for u in lista_usuarios if not u["activo"]),
        "bodegas": len(lista_bodegas),
        "ubicaciones": sum(b["pasillos"] * b["estantes"] * b["niveles"] for b in lista_bodegas),
    }
