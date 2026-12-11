"""Aplicación FastAPI de Inventrex.

Levantar en desarrollo (desde `backend/`):
    .venv/bin/uvicorn app.main:app --reload --host 0.0.0.0 --port 8000

`--host 0.0.0.0` es lo que permite que el celular llegue a la PC. La documentación
interactiva queda en http://localhost:8000/docs
"""
import logging
from contextlib import asynccontextmanager

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from fastapi.staticfiles import StaticFiles

from .config import PLACEHOLDER_SECRETO, ajustes
from .db import cerrar_engine, engine
from .deps import ahora_ms
from .esquema import VERSION, version_actual
from .routers import auth, bodegas, conteos, productos, reportes, sistema, tablero, usuarios
from .seed import restablecer

import utils.transport
import utils.session
log = logging.getLogger("inventrex")


@asynccontextmanager
async def ciclo(app: FastAPI):
    cfg = ajustes()
    if cfg.jwt_secreto == PLACEHOLDER_SECRETO:
        log.warning("JWT_SECRETO sigue en el valor de ejemplo: cámbialo antes de usar esto fuera de tu red.")
    cfg.fotos_dir.mkdir(parents=True, exist_ok=True)

    # Crea el esquema y siembra los datos de ejemplo la primera vez (como `migrar` en el celular).
    async with engine().begin() as con:
        if await version_actual(con) < VERSION:
            if cfg.sembrar_al_iniciar:
                log.warning("Base sin esquema v%s: creando tablas y datos de ejemplo.", VERSION)
                await restablecer(con, ahora_ms())
            else:
                log.error("La base no tiene el esquema v%s y SEMBRAR_AL_INICIAR está en false.", VERSION)
    yield
    await cerrar_engine()


app = FastAPI(
    title="Inventrex API",
    version="1.0.0",
    summary="Backend de la app de inventarios Inventrex (ULEAM, Aplicaciones Móviles Híbridas).",
    description=(
        "Las reglas de negocio RN-01 a RN-66 viven aquí. Los comandos responden\n"
        "`{ ok: true, … }` con código 200 o `{ ok: false, titulo, mensaje }` con código 409:\n"
        "`titulo` y `mensaje` son el texto exacto de la alerta que ve el usuario en el celular."
    ),
    lifespan=ciclo,
)

_origenes = [o.strip() for o in ajustes().cors_origenes.split(",") if o.strip()]
app.add_middleware(
    CORSMiddleware,
    allow_origins=_origenes,
    # Con "*" no se pueden permitir credenciales; la app manda el token en la cabecera, no cookies.
    allow_credentials="*" not in _origenes,
    allow_methods=["*"],
    allow_headers=["*"],
)

@app.exception_handler(Exception)
async def error_inesperado(request: Request, error: Exception) -> JSONResponse:
    """Red de seguridad: un fallo no previsto llega a la app como alerta, no como 500 crudo.

    El detalle queda en el log del servidor; al usuario se le dice qué hacer. Sin esto la app
    solo podía mostrar "El servidor respondió con un error (HTTP 500)".
    """
    log.exception("Error no previsto en %s %s", request.method, request.url.path)
    return JSONResponse(
        {
            "ok": False,
            "titulo": "Error del servidor",
            "mensaje": "No se pudo completar la acción. Vuelve a intentarlo; si sigue igual, avisa al administrador.",
        },
        status_code=500,
    )


# Las fotos de los reportes se sirven como archivos estáticos.
app.mount("/fotos", StaticFiles(directory=ajustes().fotos_dir, check_dir=False), name="fotos")

for modulo in (sistema, auth, usuarios, bodegas, productos, conteos, reportes, tablero):
    app.include_router(modulo.router)
