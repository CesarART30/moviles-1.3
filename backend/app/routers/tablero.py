"""Lecturas que arman una pantalla completa: Panel, Inicio, Gestión y el mapa de bodega."""
from fastapi import APIRouter, HTTPException, status

from ..deps import Admin, Con, IdRuta, Usuario
from ..servicios import tablero

router = APIRouter(prefix="/tablero", tags=["tablero"])


@router.get("/inicio", summary="Contadores y conteos de la pantalla Inicio (RN-60)")
async def inicio(con: Con, usuario: Usuario) -> dict:
    return await tablero.inicio(con)


@router.get("/panel", summary="Panel del administrador")
async def panel(con: Con, admin: Admin) -> dict:
    return await tablero.panel(con)


@router.get("/totales", summary="Totales de catálogo, usuarios y bodegas (pantalla Más)")
async def totales(con: Con, admin: Admin) -> dict:
    return await tablero.totales_admin(con)


@router.get("/bodegas", summary="Último conteo no programado de cada bodega (pantalla Gestión)")
async def por_bodega(con: Con, usuario: Usuario) -> list[dict]:
    return await tablero.ultimos_por_bodega(con)


@router.get("/mapa/{bodega_id}", summary="Plano de la bodega con el estado de cada estante (RN-31)")
async def mapa(bodega_id: IdRuta, con: Con, usuario: Usuario, ocultarCiego: bool = False) -> dict:
    """`ocultarCiego` esconde lo contado en un conteo ciego que sigue en curso (RN-52)."""
    datos = await tablero.mapa(con, bodega_id, ocultarCiego)
    if not datos:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "La bodega no existe.")
    return datos
