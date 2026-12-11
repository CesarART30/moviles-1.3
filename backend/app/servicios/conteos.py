"""Conteos, líneas, reconteos y cierre automático: puerto de la sección «Conteos» de `frontend/src/data/repo.js`."""
from sqlalchemy.ext.asyncio import AsyncConnection

from ..logica.inventario import (
    MAX_CANTIDAD, es_reconteo, exige_observacion, fecha_corta, hasta, hora12, resumen, validar_programacion,
    ventana_reconteo,
)
from . import bodegas, productos as serv_productos
from .base import (
    SELECT_CONTEO, SELECT_LINEA, bloquear_conteo, escalar, evento, falla, lista_param, ok, run, todas, una,
)


async def listar(con: AsyncConnection) -> list[dict]:
    """Cada conteo con su resumen de discrepancia y su avance (lo que muestran las tarjetas)."""
    conteos = await todas(con, f"{SELECT_CONTEO} ORDER BY c.inicio DESC, c.id DESC")
    lineas = await todas(con, 'SELECT conteo_id AS "conteoId", sistema, contado, marcado FROM lineas')
    por: dict[int, list[dict]] = {}
    for l in lineas:
        por.setdefault(l["conteoId"], []).append(l)

    salida = []
    for c in conteos:
        ls = por.get(c["id"], [])
        r = resumen(ls)
        marcadas = [l for l in ls if l["marcado"]]
        if es_reconteo(c):
            avance = {"hechos": sum(1 for l in marcadas if l["contado"] is not None), "total": len(marcadas)}
        else:
            avance = {"hechos": r["contados"], "total": r["total"]}
        salida.append({**c, "resumen": r, "avance": avance})
    return salida


async def obtener(con: AsyncConnection, id_: int) -> dict | None:
    conteo = await una(con, f"{SELECT_CONTEO} WHERE c.id = :id", {"id": id_})
    if not conteo:
        return None
    lineas = await todas(con, f"{SELECT_LINEA} WHERE l.conteo_id = :id ORDER BY p.codigo", {"id": id_})
    return {"conteo": conteo, "lineas": lineas}


async def _ocupados(con: AsyncConnection, ahora: int) -> list[dict]:
    """Conteos Programado / En curso con su ventana efectiva, para detectar choques de horario."""
    return await todas(
        con,
        'SELECT id, bodega_id AS "bodegaId", responsable_id AS "responsableId",'
        ' COALESCE(reabierto_desde, inicio) AS desde, COALESCE(reabierto_hasta, fin) AS hasta'
        " FROM conteos WHERE estado IN ('Programado', 'En curso') AND COALESCE(reabierto_hasta, fin) > :ahora",
        {"ahora": ahora},
    )


async def _productos_del_alcance(con: AsyncConnection, d: dict) -> list[dict]:
    alcance = d.get("alcance") or "toda"
    if alcance == "seleccion":
        marcas, params = lista_param("sel", list(d["seleccion"]))
        return await todas(
            con,
            f"SELECT id, stock, ubicacion FROM productos"
            f" WHERE activo AND bodega_id = :bodega_id AND id IN ({marcas})",
            {"bodega_id": d["bodegaId"], **params},
        )
    por_categoria = alcance == "categoria"
    return await todas(
        con,
        "SELECT id, stock, ubicacion FROM productos WHERE activo AND bodega_id = :bodega_id"
        + (" AND categoria = :categoria" if por_categoria else ""),
        {"bodega_id": d["bodegaId"], **({"categoria": d.get("categoria")} if por_categoria else {})},
    )


async def contar_alcance(con: AsyncConnection, d: dict) -> dict:
    """"Se contarán 41 productos en 23 estantes · 6 h"."""
    sin_datos = (
        not d.get("bodegaId")
        or (d.get("alcance") == "seleccion" and not d.get("seleccion"))
        or (d.get("alcance") == "categoria" and not d.get("categoria"))
    )
    if sin_datos:
        return {"productos": 0, "estantes": 0}
    prods = await _productos_del_alcance(con, d)
    return {"productos": len(prods), "estantes": len(serv_productos.estantes_de(prods))}


async def programar(con: AsyncConnection, d: dict, ahora: int, editando_id: int | None = None) -> dict:
    """`editando_id`: reprograma un conteo que sigue en estado Programado (RN-48)."""
    error = validar_programacion(d, ahora, await _ocupados(con, ahora), editando_id)
    if error:
        return {"ok": False, **error}
    resp = await una(
        con,
        "SELECT 1 FROM usuarios WHERE id = :id AND rol = 'Operador' AND activo AND bodega_id = :bodega_id",
        {"id": d["responsableId"], "bodega_id": d["bodegaId"]},
    )
    if not resp:
        return falla("Responsable no válido", "Elige un operador activo de esa bodega.")
    alcance = d.get("alcance") or "toda"
    if alcance == "categoria" and not d.get("categoria"):
        return falla("Sin productos", "Elige una categoría.")
    prods = await _productos_del_alcance(con, d)
    if not prods:
        return falla("Sin productos", "No hay productos activos para contar con ese alcance.")

    valores = {
        "bodega_id": d["bodegaId"], "responsable_id": d["responsableId"], "inicio": d["inicio"], "fin": d["fin"],
        "alcance": alcance, "categoria": d.get("categoria") if alcance == "categoria" else None,
        "ciego": bool(d.get("ciego")),
    }
    id_ = editando_id
    if id_:
        await bloquear_conteo(con, id_)
        actual = await escalar(con, "SELECT estado FROM conteos WHERE id = :id", {"id": id_})
        if actual != "Programado":
            return falla("Acción no permitida", "Este conteo ya empezó y no se puede editar.")
        await run(
            con,
            "UPDATE conteos SET bodega_id = :bodega_id, responsable_id = :responsable_id, inicio = :inicio,"
            " fin = :fin, alcance = :alcance, categoria = :categoria, ciego = :ciego WHERE id = :id",
            {**valores, "id": id_},
        )
        await run(con, "DELETE FROM lineas WHERE conteo_id = :id", {"id": id_})
    else:
        id_ = await escalar(
            con,
            "INSERT INTO conteos (bodega_id, responsable_id, inicio, fin, alcance, categoria, ciego, estado)"
            " VALUES (:bodega_id, :responsable_id, :inicio, :fin, :alcance, :categoria, :ciego, 'Programado')"
            " RETURNING id",
            valores,
        )

    for p in prods:
        await run(
            con,
            "INSERT INTO lineas (conteo_id, producto_id, sistema) VALUES (:conteo_id, :producto_id, :sistema)",
            {"conteo_id": id_, "producto_id": p["id"], "sistema": p["stock"]},
        )
    b = await bodegas.obtener(con, d["bodegaId"])
    verbo = "reprogramado" if editando_id else "programado"
    await evento(con, f"Conteo {verbo} en {b['nombre']} para {fecha_corta(d['inicio'])}", ahora)
    return ok(id=id_, productos=len(prods))


async def cancelar(con: AsyncConnection, id_: int, ahora: int) -> dict:
    await bloquear_conteo(con, id_)
    c = await una(con, f"{SELECT_CONTEO} WHERE c.id = :id", {"id": id_})
    if not c or c["estado"] != "Programado":
        return falla("Acción no permitida", "Solo se pueden cancelar conteos programados.")
    if ahora >= c["inicio"]:
        return falla("Acción no permitida", "El conteo ya llegó a su hora de inicio y no se puede cancelar.")
    await run(con, "DELETE FROM lineas WHERE conteo_id = :id", {"id": id_})
    # Los reportes que salieron de este conteo quedan con conteo_id NULL (lo hace la llave foránea).
    await run(con, "DELETE FROM conteos WHERE id = :id", {"id": id_})
    await evento(con, f"Conteo cancelado en {c['bodega']} ({fecha_corta(c['inicio'])})", ahora)
    return ok()


async def iniciar(con: AsyncConnection, id_: int, usuario_id: int, ahora: int) -> dict:
    await bloquear_conteo(con, id_)
    c = await una(con, f"{SELECT_CONTEO} WHERE c.id = :id", {"id": id_})
    if not c or c["estado"] != "Programado" or c["responsableId"] != usuario_id:
        return falla("Acción no permitida", "Este conteo no está disponible para ti.")
    if ahora < c["inicio"]:
        return falla("Aún no empieza", f"El conteo empieza a las {hora12(c['inicio'])}.")
    if ahora >= c["fin"]:
        return falla("Tiempo agotado", "La ventana de este conteo ya terminó.")

    # RN-47: al empezar se toma el stock de ese momento, se quitan los productos inactivos y, si el alcance es
    # toda la bodega o una categoría, se suman los productos nuevos
    await run(
        con,
        "DELETE FROM lineas WHERE conteo_id = :id"
        " AND producto_id IN (SELECT id FROM productos WHERE NOT activo)",
        {"id": id_},
    )
    if c["alcance"] != "seleccion":
        por_categoria = c["alcance"] == "categoria"
        await run(
            con,
            "INSERT INTO lineas (conteo_id, producto_id, sistema)"
            " SELECT :id, id, stock FROM productos WHERE bodega_id = :bodega_id AND activo"
            + (" AND categoria = :categoria" if por_categoria else "")
            + " ON CONFLICT (conteo_id, producto_id) DO NOTHING",
            {"id": id_, "bodega_id": c["bodegaId"],
             **({"categoria": c["categoria"]} if por_categoria else {})},
        )
    await run(
        con,
        "UPDATE lineas SET sistema = (SELECT stock FROM productos WHERE id = lineas.producto_id), contado = NULL"
        " WHERE conteo_id = :id",
        {"id": id_},
    )
    if not await escalar(con, "SELECT COUNT(*) FROM lineas WHERE conteo_id = :id", {"id": id_}):
        return falla("Sin productos", "No hay productos activos para contar.")

    await run(con, "UPDATE conteos SET estado = 'En curso', iniciado_en = :ahora WHERE id = :id",
              {"ahora": ahora, "id": id_})
    await evento(con, f"{c['responsable']} inició el conteo de {c['bodega']}", ahora)
    return ok()


async def guardar_linea(con: AsyncConnection, d: dict, usuario_id: int, ahora: int) -> dict:
    conteo_id, producto_id = d["conteoId"], d["productoId"]
    contado, observacion = d.get("contado"), d.get("observacion")

    await bloquear_conteo(con, conteo_id)
    c = await una(con, f"{SELECT_CONTEO} WHERE c.id = :id", {"id": conteo_id})
    if not c or c["estado"] != "En curso" or c["responsableId"] != usuario_id or ahora >= hasta(c):
        return falla("Acción no permitida", "Este conteo ya no se puede editar.")
    l = await una(
        con, "SELECT * FROM lineas WHERE conteo_id = :conteo_id AND producto_id = :producto_id",
        {"conteo_id": conteo_id, "producto_id": producto_id},
    )
    if not l or (es_reconteo(c) and not l["marcado"]):
        return falla("Producto fuera del conteo", "Este producto no está incluido en el conteo de hoy.")
    if not isinstance(contado, int) or isinstance(contado, bool) or contado < 0:
        return falla("Campos incompletos.", "Selecciona un producto e ingresa la cantidad contada.")
    if contado > MAX_CANTIDAD:
        return falla("Cantidad no válida", f"La cantidad contada no puede pasar de {MAX_CANTIDAD} unidades.")

    obs = (observacion or "").strip() or None
    if not obs and exige_observacion(l["sistema"], contado, c["ciego"]):
        return falla("Falta la observación", "Explica la diferencia: la discrepancia supera el 20 %.")

    await run(
        con,
        "UPDATE lineas SET contado = :contado, observacion = :obs, automatico = false, previo = NULL"
        " WHERE id = :id",
        {"contado": contado, "obs": obs, "id": l["id"]},
    )
    return ok()


async def _cerrar(con: AsyncConnection, c: dict, ahora: int, cierre: str) -> None:
    """RN-25 / RN-26: lo que no se contó queda en 0 (o conserva su valor anterior si era un reconteo)."""
    if c["estado"] == "Programado":
        await run(
            con,
            "UPDATE lineas SET sistema = (SELECT stock FROM productos WHERE id = lineas.producto_id)"
            " WHERE conteo_id = :id",
            {"id": c["id"]},
        )
    await run(
        con,
        "UPDATE lineas SET contado = COALESCE(previo, 0),"
        " automatico = CASE WHEN previo IS NULL THEN true ELSE automatico END"
        " WHERE conteo_id = :id AND contado IS NULL",
        {"id": c["id"]},
    )
    await run(con, "UPDATE lineas SET marcado = false, previo = NULL WHERE conteo_id = :id", {"id": c["id"]})
    await run(
        con,
        "UPDATE conteos SET estado = 'Por revisar', finalizado_en = :fin, cierre = :cierre WHERE id = :id",
        {"fin": min(ahora, hasta(c)), "cierre": cierre, "id": c["id"]},
    )


async def finalizar(con: AsyncConnection, id_: int, usuario_id: int, ahora: int) -> dict:
    await bloquear_conteo(con, id_)
    c = await una(con, f"{SELECT_CONTEO} WHERE c.id = :id", {"id": id_})
    if not c or c["estado"] != "En curso" or c["responsableId"] != usuario_id:
        return falla("Acción no permitida", "Este conteo ya no se puede finalizar.")
    await _cerrar(con, c, ahora, "operador")
    await evento(con, f"{c['responsable']} finalizó el conteo de {c['bodega']}", ahora)
    return ok()


async def sincronizar(con: AsyncConnection, ahora: int) -> int:
    """Cierra solos los conteos cuyo tiempo se agotó, hayan empezado o no (RN-26, RN-53).

    Devuelve cuántos cerró. `FOR UPDATE SKIP LOCKED` evita que dos peticiones simultáneas
    cierren el mismo conteo dos veces.
    """
    candidatos = await todas(
        con,
        "SELECT id FROM conteos"
        " WHERE (estado = 'En curso' AND COALESCE(reabierto_hasta, fin) <= :ahora)"
        "    OR (estado = 'Programado' AND fin <= :ahora)"
        " FOR UPDATE SKIP LOCKED",
        {"ahora": ahora},
    )
    if not candidatos:
        return 0
    marcas, params = lista_param("id", [c["id"] for c in candidatos])
    vencidos = await todas(con, f"{SELECT_CONTEO} WHERE c.id IN ({marcas})", params)
    for c in vencidos:
        await _cerrar(con, c, ahora, "tiempo")
        await evento(con, f"Se agotó el tiempo del conteo de {c['bodega']}", ahora)
    return len(vencidos)


async def aprobar_ajuste(con: AsyncConnection, id_: int, admin_id: int, ahora: int) -> dict:
    await bloquear_conteo(con, id_)
    c = await una(con, f"{SELECT_CONTEO} WHERE c.id = :id", {"id": id_})
    if not c or c["estado"] != "Por revisar":
        return falla("Acción no permitida", "Este conteo no está esperando revisión.")
    anterior = await escalar(
        con,
        "SELECT inicio FROM conteos WHERE bodega_id = :bodega_id AND estado = 'Por revisar' AND inicio < :inicio"
        " ORDER BY inicio LIMIT 1",
        {"bodega_id": c["bodegaId"], "inicio": c["inicio"]},
    )
    if anterior:  # RN-54
        return falla("Hay un conteo anterior sin revisar",
                     f"Revisa primero el conteo de {c['bodega']} del {fecha_corta(anterior)}.")
    if not await escalar(con, "SELECT COUNT(*) FROM lineas WHERE conteo_id = :id AND NOT automatico", {"id": id_}):
        # RN-53
        return falla("Conteo sin productos contados", "Nadie contó ningún producto. Solicita un reconteo.")

    await run(
        con,
        "UPDATE productos SET stock = l.contado FROM lineas l"
        " WHERE l.conteo_id = :id AND l.producto_id = productos.id",
        {"id": id_},
    )
    await run(
        con,
        "UPDATE conteos SET estado = 'Revisado', aprobado_por = :admin, aprobado_en = :ahora WHERE id = :id",
        {"admin": admin_id, "ahora": ahora, "id": id_},
    )
    await evento(con, f"Ajuste aprobado en {c['bodega']}", ahora)
    return ok()


async def pedir_reconteo(
    con: AsyncConnection, id_: int, producto_ids: list[int], motivo: str | None, ahora: int
) -> dict:
    await bloquear_conteo(con, id_)
    c = await una(con, f"{SELECT_CONTEO} WHERE c.id = :id", {"id": id_})
    if not c or c["estado"] != "Por revisar":
        return falla("Acción no permitida", "Este conteo no está esperando revisión.")
    if not producto_ids:
        return falla("Selecciona al menos un producto", "Marca los productos que se deben volver a contar.")
    if not (motivo or "").strip():
        return falla("Falta el motivo", "Escribe el motivo del reconteo.")

    v = ventana_reconteo(c, ahora)
    choques = [
        o for o in await _ocupados(con, ahora)
        if o["id"] != id_ and o["desde"] < v["hasta"] and v["desde"] < o["hasta"]
    ]
    if any(o["bodegaId"] == c["bodegaId"] for o in choques):
        return falla("Bodega ocupada", "La bodega ya tiene un conteo programado o en curso en ese horario.")
    if any(o["responsableId"] == c["responsableId"] for o in choques):
        return falla("Responsable ocupado", "El responsable ya tiene otro conteo en ese horario.")
    if not await escalar(con, "SELECT activo FROM usuarios WHERE id = :id", {"id": c["responsableId"]}):
        return falla("Responsable inactivo", "Activa de nuevo al responsable antes de pedir el reconteo.")

    marcas, params = lista_param("prod", list(producto_ids))
    await run(
        con,
        f"UPDATE lineas SET previo = contado, contado = NULL, marcado = true"
        f" WHERE conteo_id = :id AND producto_id IN ({marcas})",
        {"id": id_, **params},
    )
    await run(
        con,
        "UPDATE conteos SET estado = 'En curso', motivo_reconteo = :motivo, reabierto_desde = :desde,"
        " reabierto_hasta = :hasta, finalizado_en = NULL, cierre = NULL WHERE id = :id",
        {"motivo": motivo.strip(), "desde": v["desde"], "hasta": v["hasta"], "id": id_},
    )
    await evento(con, f"Reconteo pedido en {c['bodega']}", ahora)
    return ok()
