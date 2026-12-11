"""Dependencias de FastAPI: reloj del servidor, usuario de la petición y control de rol."""
import time
from typing import Annotated

from fastapi import Depends, HTTPException, Path, Request, status
from fastapi.responses import JSONResponse
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy.ext.asyncio import AsyncConnection

from .config import ajustes
from .db import conexion
from .security import leer_token
from .servicios import usuarios

esquema_bearer = HTTPBearer(auto_error=False, description="Token devuelto por POST /auth/login")

Con = Annotated[AsyncConnection, Depends(conexion)]

# Id que llega en la ruta (`/conteos/{id}`). Acotarlo al rango de un `bigint` hace que un
# número absurdo responda 422 en vez de llegar al driver de la base.
IdRuta = Annotated[int, Path(ge=1, le=2**63 - 1)]


def ahora_ms() -> int:
    """La hora manda el servidor, no el celular: así nadie adelanta su reloj para contar fuera de hora."""
    return int(time.time() * 1000)


Ahora = Annotated[int, Depends(ahora_ms)]


async def usuario_actual(
    con: Con,
    credencial: Annotated[HTTPAuthorizationCredentials | None, Depends(esquema_bearer)] = None,
) -> dict:
    if credencial is None:
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Falta el token de la sesión.",
                            headers={"WWW-Authenticate": "Bearer"})
    cuerpo = leer_token(credencial.credentials)
    if not cuerpo:
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "La sesión expiró. Vuelve a iniciar sesión.",
                            headers={"WWW-Authenticate": "Bearer"})
    u = await usuarios.obtener(con, int(cuerpo["sub"]))
    if not u or not u["activo"]:
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "La cuenta ya no está activa.")
    return u


Usuario = Annotated[dict, Depends(usuario_actual)]


async def solo_admin(usuario: Usuario) -> dict:
    if usuario["rol"] != "Administrador":
        raise HTTPException(status.HTTP_403_FORBIDDEN, "Esta acción es solo del administrador.")
    return usuario


Admin = Annotated[dict, Depends(solo_admin)]


def responder(resultado: dict) -> JSONResponse:
    """Devuelve el `{ ok, titulo, mensaje }` de los servicios.

    Las reglas de negocio que rechazan la acción salen con 409: no son errores de protocolo,
    son la alerta que el usuario tiene que leer. La app mira `ok` en el cuerpo, no el código.
    """
    if resultado.get("ok"):
        return JSONResponse(resultado)
    return JSONResponse(resultado, status_code=status.HTTP_409_CONFLICT)


async def ejecutar(con: AsyncConnection, comando) -> JSONResponse:
    """Corre un comando y cierra su transacción: confirma si salió bien, deshace si no.

    No se usa `con.begin()` porque la conexión ya tiene una transacción abierta: la empezó
    la consulta que leyó el usuario del token. Deshacer cuando una regla rechaza la acción
    evita dejar a medias los comandos que escriben antes de llegar a su última validación.
    """
    try:
        resultado = await comando
    except Exception:
        await con.rollback()
        raise
    if resultado.get("ok"):
        await con.commit()
    else:
        await con.rollback()
    return responder(resultado)


def url_foto(request: Request, guardada: str | None) -> str | None:
    """Convierte la ruta guardada ("/fotos/x.jpg") en una URL que el celular pueda abrir.

    Si `URL_PUBLICA` está vacía se usa el host de la petición, así el teléfono recibe la IP
    de la PC sin configurar nada.
    """
    if not guardada or not guardada.startswith("/fotos/"):
        return guardada
    base = ajustes().url_publica or str(request.base_url).rstrip("/")
    return f"{base.rstrip('/')}{guardada}"
