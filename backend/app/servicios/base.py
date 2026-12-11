"""Ayudas comunes de los servicios: el equivalente a la cabecera de `frontend/src/data/repo.js`.

Cada servicio recibe la conexión (`con`) y devuelve datos simples. Los comandos devuelven
`{"ok": True, ...}` o `{"ok": False, "titulo": ..., "mensaje": ...}` con el texto exacto de
la alerta que debe ver el usuario, igual que en el prototipo.

Las consultas alias los nombres de las columnas a camelCase (`bodega_id` → `bodegaId`) y los
`boolean` a 0/1, así las pantallas reciben los mismos objetos que les daba SQLite.
"""
from __future__ import annotations

from typing import Any

from sqlalchemy import text
from sqlalchemy.engine import Row
from sqlalchemy.ext.asyncio import AsyncConnection


# ---------- Respuestas ----------
def falla(titulo: str, mensaje: str) -> dict:
    return {"ok": False, "titulo": titulo, "mensaje": mensaje}


def ok(**extra: Any) -> dict:
    return {"ok": True, **extra}


# ---------- Consultas ----------
def _fila(row: Row | None) -> dict | None:
    return dict(row._mapping) if row is not None else None


async def una(con: AsyncConnection, sql: str, p: dict | None = None) -> dict | None:
    return _fila((await con.execute(text(sql), p or {})).first())


async def todas(con: AsyncConnection, sql: str, p: dict | None = None) -> list[dict]:
    return [dict(r._mapping) for r in (await con.execute(text(sql), p or {})).all()]


async def run(con: AsyncConnection, sql: str, p: dict | None = None):
    return await con.execute(text(sql), p or {})


async def escalar(con: AsyncConnection, sql: str, p: dict | None = None) -> Any:
    return await con.scalar(text(sql), p or {})


async def evento(con: AsyncConnection, texto: str, ahora: int) -> None:
    await run(con, "INSERT INTO actividad (texto, creado_en) VALUES (:texto, :ahora)",
              {"texto": texto, "ahora": ahora})


def lista_param(nombre: str, valores: list[int]) -> tuple[str, dict]:
    """`IN (:ids_0, :ids_1, …)` con sus parámetros. Reemplaza al `marcas(n)` de repo.js.

    asyncpg no acepta expandir una lista en un `IN`, así que se numeran los parámetros.
    """
    claves = [f"{nombre}_{i}" for i in range(len(valores))]
    marcas = ", ".join(f":{c}" for c in claves)
    return marcas, dict(zip(claves, valores))


async def bloquear_conteo(con: AsyncConnection, id_: int) -> None:
    """Toma el candado de la fila del conteo hasta el final de la transacción.

    En el prototipo las escrituras iban en cola porque había un solo celular. Con un servidor
    hay varios a la vez: sin este candado dos administradores podrían aprobar el mismo ajuste.
    """
    await run(con, "SELECT id FROM conteos WHERE id = :id FOR UPDATE", {"id": id_})


# ---------- Trozos de SELECT reutilizados ----------
SELECT_USUARIO = """
SELECT u.id, u.nombre, u.correo, u.rol, u.bodega_id AS "bodegaId", u.activo::int AS activo,
       b.nombre AS bodega
  FROM usuarios u LEFT JOIN bodegas b ON b.id = u.bodega_id
"""

SELECT_BODEGA = """
SELECT b.id, b.nombre, b.categoria, b.jefe_id AS "jefeId", b.pasillos, b.estantes, b.niveles,
       u.nombre AS jefe
  FROM bodegas b LEFT JOIN usuarios u ON u.id = b.jefe_id
"""

SELECT_PRODUCTO = """
SELECT p.id, p.codigo, p.sku, p.barras, p.nombre, p.categoria, p.bodega_id AS "bodegaId",
       p.ubicacion, p.stock, p.minimo, p.activo::int AS activo, b.nombre AS bodega
  FROM productos p JOIN bodegas b ON b.id = p.bodega_id
"""

SELECT_CONTEO = """
SELECT c.id, c.bodega_id AS "bodegaId", c.responsable_id AS "responsableId", c.inicio, c.fin,
       c.alcance, c.categoria, c.ciego::int AS ciego, c.estado,
       c.iniciado_en AS "iniciadoEn", c.finalizado_en AS "finalizadoEn", c.cierre,
       c.motivo_reconteo AS "motivoReconteo", c.reabierto_desde AS "reabiertoDesde",
       c.reabierto_hasta AS "reabiertoHasta", c.aprobado_por AS "aprobadoPor",
       c.aprobado_en AS "aprobadoEn",
       b.nombre AS bodega, b.categoria AS "categoriaBodega", b.pasillos, b.estantes, b.niveles,
       u.nombre AS responsable
  FROM conteos c JOIN bodegas b ON b.id = c.bodega_id JOIN usuarios u ON u.id = c.responsable_id
"""

SELECT_REPORTE = """
SELECT r.id, r.producto_id AS "productoId", r.tipo, r.unidades, r.descripcion,
       r.conteo_id AS "conteoId", r.foto, r.latitud, r.longitud, r.usuario_id AS "usuarioId",
       r.creado_en AS "creadoEn", r.estado, r.motivo, r.decidido_por AS "decididoPor",
       r.decidido_en AS "decididoEn",
       p.nombre AS producto, p.codigo AS "codigoProducto", p.ubicacion, p.stock,
       b.nombre AS bodega, u.nombre AS "reportadoPor"
  FROM reportes r
       JOIN productos p ON p.id = r.producto_id
       JOIN bodegas b ON b.id = p.bodega_id
       JOIN usuarios u ON u.id = r.usuario_id
"""

SELECT_LINEA = """
SELECT l.id, l.conteo_id AS "conteoId", l.producto_id AS "productoId", l.sistema, l.contado,
       l.previo, l.observacion, l.automatico::int AS automatico, l.marcado::int AS marcado,
       p.codigo, p.nombre, p.ubicacion, p.barras, p.activo::int AS activo
  FROM lineas l JOIN productos p ON p.id = l.producto_id
"""
