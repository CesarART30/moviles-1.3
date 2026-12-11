"""Sesión: login y datos del usuario del token."""
from fastapi import APIRouter, status
from fastapi.responses import JSONResponse

from ..deps import Con, Usuario
from ..schemas import Credenciales
from ..security import crear_token
from ..servicios import usuarios

router = APIRouter(prefix="/auth", tags=["sesión"])


@router.post("/login", summary="Iniciar sesión")
async def login(datos: Credenciales, con: Con) -> JSONResponse:
    r = await usuarios.iniciar_sesion(con, datos.correo, datos.clave)
    if not r["ok"]:
        return JSONResponse(r, status_code=status.HTTP_401_UNAUTHORIZED)
    u = r["usuario"]
    return JSONResponse({**r, "token": crear_token(u["id"], u["rol"])})


@router.get("/yo", summary="Usuario de la sesión actual")
async def yo(usuario: Usuario) -> dict:
    """Permite a la app comprobar que el token guardado sigue sirviendo al arrancar."""
    return {"ok": True, "usuario": usuario}
