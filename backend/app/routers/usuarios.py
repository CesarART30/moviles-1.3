"""Usuarios. Todo es del administrador (RN-65)."""
from fastapi import APIRouter, HTTPException, status
from fastapi.responses import JSONResponse

from ..deps import Admin, Con, IdRuta, ejecutar
from ..schemas import ActivoEntrada, UsuarioEntrada
from ..servicios import usuarios

router = APIRouter(prefix="/usuarios", tags=["usuarios"])


@router.get("", summary="Listar usuarios")
async def listar(con: Con, admin: Admin) -> list[dict]:
    return await usuarios.listar(con)


@router.get("/{id_}", summary="Ver un usuario")
async def obtener(id_: IdRuta, con: Con, admin: Admin) -> dict:
    u = await usuarios.obtener(con, id_)
    if not u:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "El usuario no existe.")
    return u


@router.post("", summary="Crear o editar un usuario")
async def guardar(datos: UsuarioEntrada, con: Con, admin: Admin) -> JSONResponse:
    return await ejecutar(con, usuarios.guardar(con, datos.model_dump()))


@router.patch("/{id_}/activo", summary="Activar o desactivar un usuario")
async def cambiar_activo(id_: IdRuta, datos: ActivoEntrada, con: Con, admin: Admin) -> JSONResponse:
    return await ejecutar(con, usuarios.cambiar_activo(con, id_, datos.activo, admin["id"]))
