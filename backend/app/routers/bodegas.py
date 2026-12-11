"""Bodegas. Las lee cualquier sesión; solo el administrador las crea o edita."""
from fastapi import APIRouter, HTTPException, status
from fastapi.responses import JSONResponse

from ..deps import Admin, Con, IdRuta, Usuario, ejecutar
from ..schemas import BodegaEntrada
from ..servicios import bodegas

router = APIRouter(prefix="/bodegas", tags=["bodegas"])


@router.get("", summary="Listar bodegas")
async def listar(con: Con, usuario: Usuario) -> list[dict]:
    return await bodegas.listar(con)


@router.get("/{id_}", summary="Ver una bodega")
async def obtener(id_: IdRuta, con: Con, usuario: Usuario) -> dict:
    b = await bodegas.obtener(con, id_)
    if not b:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "La bodega no existe.")
    return b


@router.post("", summary="Crear o editar una bodega")
async def guardar(datos: BodegaEntrada, con: Con, admin: Admin) -> JSONResponse:
    return await ejecutar(con, bodegas.guardar(con, datos.model_dump()))
