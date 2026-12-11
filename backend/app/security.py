"""Contraseñas con bcrypt y sesión con JWT.

Reemplaza a RN-66 (texto plano): la base guarda el hash y nunca la contraseña.
"""
from datetime import datetime, timedelta, timezone

import bcrypt
import jwt

from .config import ajustes

ALGORITMO = "HS256"


def hashear(clave: str) -> str:
    return bcrypt.hashpw(clave.encode("utf-8"), bcrypt.gensalt()).decode("utf-8")


def verificar(clave: str, hash_guardado: str) -> bool:
    try:
        return bcrypt.checkpw(clave.encode("utf-8"), hash_guardado.encode("utf-8"))
    except ValueError:
        return False  # hash con formato inválido (p. ej. una base sembrada a mano)


def crear_token(usuario_id: int, rol: str) -> str:
    cfg = ajustes()
    ahora = datetime.now(timezone.utc)
    cuerpo = {
        "sub": str(usuario_id),
        "rol": rol,
        "iat": ahora,
        "exp": ahora + timedelta(hours=cfg.jwt_horas),
    }
    return jwt.encode(cuerpo, cfg.jwt_secreto, algorithm=ALGORITMO)


def leer_token(token: str) -> dict | None:
    """None si el token está vencido, mal firmado o no se entiende."""
    try:
        return jwt.decode(token, ajustes().jwt_secreto, algorithms=[ALGORITMO])
    except jwt.PyJWTError:
        return None
