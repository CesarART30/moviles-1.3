"""Motor y sesiones de SQLAlchemy. Un solo engine para toda la aplicación."""
from collections.abc import AsyncIterator

from sqlalchemy.ext.asyncio import AsyncConnection, AsyncEngine, create_async_engine

from .config import ajustes

_engine: AsyncEngine | None = None


def engine() -> AsyncEngine:
    global _engine
    if _engine is None:
        _engine = create_async_engine(ajustes().database_url, pool_pre_ping=True)
    return _engine


async def cerrar_engine() -> None:
    global _engine
    if _engine is not None:
        await _engine.dispose()
        _engine = None


async def conexion() -> AsyncIterator[AsyncConnection]:
    """Dependencia de FastAPI: una conexión por petición.

    Las lecturas no abren transacción explícita; los comandos usan `async with con.begin()`
    para que varias sentencias queden juntas o no queden (igual que `transaccion` en repo.js).
    """
    async with engine().connect() as con:
        yield con
