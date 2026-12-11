"""Estado del servidor, cierre automático de conteos y restablecer los datos de ejemplo."""
from fastapi import APIRouter
from sqlalchemy import text

from ..deps import Admin, Ahora, Con, Usuario
from ..seed import restablecer
from ..servicios import conteos

router = APIRouter(tags=["sistema"])


@router.get("/salud", summary="Comprobar que la API y la base responden")
async def salud(con: Con, ahora: Ahora) -> dict:
    """No pide token: sirve para probar desde el navegador o el celular que el servidor se alcanza."""
    await con.execute(text("SELECT 1"))
    return {"ok": True, "servicio": "inventrex", "ahora": ahora}


@router.post("/sincronizar", summary="Cerrar los conteos cuyo tiempo se agotó (RN-26, RN-64)")
async def sincronizar(con: Con, usuario: Usuario, ahora: Ahora) -> dict:
    """Devuelve cuántos cerró: la app refresca las pantallas solo si fue más de cero."""
    try:
        cerrados = await conteos.sincronizar(con, ahora)
    except Exception:
        await con.rollback()
        raise
    await con.commit()
    return {"ok": True, "cerrados": cerrados}


@router.post("/restablecer", summary="Volver a los datos de ejemplo (botón del Panel)")
async def restablecer_ejemplo(con: Con, admin: Admin, ahora: Ahora) -> dict:
    try:
        await restablecer(con, ahora)
    except Exception:
        await con.rollback()
        raise
    await con.commit()
    return {"ok": True}
