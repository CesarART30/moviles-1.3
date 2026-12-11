"""Configuración por variables de entorno (archivo `.env` en la raíz de `backend/`)."""
from functools import lru_cache
from pathlib import Path

from pydantic_settings import BaseSettings, SettingsConfigDict

RAIZ = Path(__file__).resolve().parent.parent

# Relleno para desarrollo: `main.py` avisa por consola si sigue puesto.
PLACEHOLDER_SECRETO = "inventrex-desarrollo-cambia-esta-llave-en-produccion"


class Ajustes(BaseSettings):
    model_config = SettingsConfigDict(env_file=RAIZ / ".env", env_file_encoding="utf-8", extra="ignore")

    # postgresql+asyncpg://usuario:clave@host:puerto/base
    database_url: str = "postgresql+asyncpg://inventrex:inventrex@localhost:5432/inventrex"
    # Firma de los JWT. En producción se pasa por entorno y nunca se sube a git.
    # HS256 pide 32 caracteres o más.
    jwt_secreto: str = PLACEHOLDER_SECRETO
    jwt_horas: int = 12
    # Carpeta donde se guardan las fotos de los reportes y URL pública para servirlas.
    fotos_dir: Path = RAIZ / "fotos"
    # Si está vacío, cada respuesta arma la URL con el host de la petición (útil con la IP de la PC).
    url_publica: str = ""
    # Siembra los datos de ejemplo cuando la base está vacía.
    sembrar_al_iniciar: bool = True
    # Orígenes permitidos por CORS. "*" sirve para Expo Web en desarrollo.
    cors_origenes: str = "*"


@lru_cache
def ajustes() -> Ajustes:
    cfg = Ajustes()
    # Render (y otros proveedores) entregan DATABASE_URL como "postgresql://"; SQLAlchemy
    # async necesita el driver asyncpg explícito en el esquema.
    if cfg.database_url.startswith("postgresql://"):
        cfg.database_url = "postgresql+asyncpg://" + cfg.database_url.removeprefix("postgresql://")
    return cfg
