"""Base de pruebas: un Postgres aparte (`inventrex_test`) sembrado de cero en cada prueba.

Si no hay servidor Postgres a la vista, las pruebas que lo necesitan se saltan y quedan
solo las de `logica/inventario.py`, que no tocan la base.

Hay dos relojes:
  · `con` siembra con `AHORA` fijo (jueves 10 dic 2026, 10:00), como `frontend/src/data/repo.test.js`,
    y las pruebas de servicios le pasan la hora a mano.
  · `cliente` siembra con la hora real, porque por HTTP el reloj lo pone el servidor.
"""
import os
from datetime import datetime

import pytest
import pytest_asyncio
from httpx import ASGITransport, AsyncClient
from sqlalchemy import text
from sqlalchemy.ext.asyncio import create_async_engine

BASE_PRUEBAS = os.environ.get(
    "TEST_DATABASE_URL", "postgresql+asyncpg://inventrex:inventrex@localhost:5432/inventrex_test"
)

AHORA = int(datetime(2026, 12, 10, 10, 0).timestamp() * 1000)  # jueves 10:00
MIN = 60_000

ADMIN, JOSE, CARLOS, MARIA, JUAN, ANA = 1, 2, 3, 4, 5, 6
A, B, C, D = 1, 2, 3, 4
# ids del seed: productos
MONITOR, CAMISETA, CEREAL, TECLADO, MOUSE = 1, 2, 3, 5, 6
CABLE, AUDIFONOS, CHOMPA, BOLIGRAFOS = 7, 8, 10, 18

CUENTA_ADMIN = ("admin@uleam.edu.ec", "admin123")
CUENTA_OPERADOR = ("estudiante@uleam.edu.ec", "123456")


def en(dias: int, h: int, m: int = 0) -> int:
    """Fecha relativa al `AHORA` de las pruebas, igual que el ayudante de repo.test.js."""
    return int(datetime(2026, 12, 10 + dias, h, m).timestamp() * 1000)


# ---------- Ayudantes de aserción (los `mal` / `bien` de repo.test.js) ----------
def mal(r: dict, titulo: str, mensaje: str | None = None) -> None:
    assert r.get("ok") is False, f'se esperaba un error "{titulo}" y salió {r}'
    assert r["titulo"] == titulo, f'se esperaba "{titulo}" y salió "{r["titulo"]}"'
    if mensaje:
        assert r["mensaje"] == mensaje


def bien(r: dict) -> dict:
    assert r.get("ok") is True, str(r)
    return r


# ---------- Montaje de la base ----------
def _configurar_entorno() -> None:
    os.environ["DATABASE_URL"] = BASE_PRUEBAS
    os.environ["SEMBRAR_AL_INICIAR"] = "false"
    os.environ["JWT_SECRETO"] = "llave-de-pruebas-con-mas-de-32-caracteres"
    os.environ["URL_PUBLICA"] = ""


async def _crear_base_si_falta() -> None:
    """`CREATE DATABASE` no corre dentro de una transacción ni sobre la propia base."""
    sin_base = BASE_PRUEBAS.rsplit("/", 1)[0] + "/postgres"
    nombre = BASE_PRUEBAS.rsplit("/", 1)[1]
    motor = create_async_engine(sin_base, isolation_level="AUTOCOMMIT")
    try:
        async with motor.connect() as c:
            if not await c.scalar(text("SELECT 1 FROM pg_database WHERE datname = :n"), {"n": nombre}):
                await c.execute(text(f'CREATE DATABASE "{nombre}"'))
    finally:
        await motor.dispose()


async def _sembrada(ahora: int):
    """Deja la base de pruebas con el esquema y los datos de ejemplo recién creados."""
    _configurar_entorno()
    try:
        await _crear_base_si_falta()
    except Exception as error:  # noqa: BLE001 - red, credenciales o servidor apagado
        pytest.skip(f"Sin PostgreSQL en {BASE_PRUEBAS}: {error}")

    from app.config import ajustes
    from app.db import cerrar_engine, engine
    from app.seed import restablecer

    ajustes.cache_clear()
    await cerrar_engine()
    async with engine().begin() as c:
        await restablecer(c, ahora)
    return engine()


@pytest_asyncio.fixture
async def con():
    """Conexión para probar los servicios directamente, con el reloj fijo en `AHORA`."""
    from app.db import cerrar_engine

    motor = await _sembrada(AHORA)
    async with motor.connect() as c:
        yield c
    await cerrar_engine()


@pytest_asyncio.fixture
async def cliente():
    """Cliente HTTP sobre la app, con la base sembrada a la hora real del servidor."""
    import time

    from app.db import cerrar_engine

    await _sembrada(int(time.time() * 1000))
    from app.main import app

    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://pruebas") as c:
        yield c
    await cerrar_engine()


async def sesion(cliente: AsyncClient, correo: str, clave: str) -> dict:
    """Entra y devuelve `{usuario, cabeceras}` para las siguientes peticiones."""
    r = await cliente.post("/auth/login", json={"correo": correo, "clave": clave})
    assert r.status_code == 200, r.text
    cuerpo = r.json()
    return {"usuario": cuerpo["usuario"], "cabeceras": {"Authorization": f"Bearer {cuerpo['token']}"}}


@pytest_asyncio.fixture
async def admin(cliente):
    return await sesion(cliente, *CUENTA_ADMIN)


@pytest_asyncio.fixture
async def operador(cliente):
    return await sesion(cliente, *CUENTA_OPERADOR)
