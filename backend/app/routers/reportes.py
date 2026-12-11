"""Reportes de defecto, con la foto de evidencia guardada en el servidor."""
import secrets
from pathlib import Path

from fastapi import APIRouter, File, HTTPException, Request, UploadFile, status
from fastapi.responses import JSONResponse

from ..config import ajustes
from ..deps import Admin, Ahora, Con, IdRuta, Usuario, ejecutar, url_foto
from ..schemas import MotivoEntrada, ReporteEntrada
from ..servicios import reportes

router = APIRouter(prefix="/reportes", tags=["reportes"])

# La foto llega desde expo-image-picker, que entrega JPEG o PNG.
TIPOS = {"image/jpeg": ".jpg", "image/png": ".png", "image/webp": ".webp"}
MAX_BYTES = 8 * 1024 * 1024


def _ver(request: Request, r: dict) -> dict:
    return {**r, "foto": url_foto(request, r.get("foto"))}


@router.get("", summary="Listar reportes")
async def listar(
    request: Request,
    con: Con,
    usuario: Usuario,
    estado: str | None = None,
    conteoId: int | None = None,
    mios: bool = False,
) -> list[dict]:
    """El operador solo ve los suyos; `mios` deja al administrador pedir los propios."""
    solo_de = usuario["id"] if (mios or usuario["rol"] != "Administrador") else None
    filas = await reportes.listar(con, usuario_id=solo_de, estado=estado, conteo_id=conteoId)
    return [_ver(request, r) for r in filas]


@router.post("/foto", summary="Subir la foto de evidencia y recibir su ruta")
async def subir_foto(request: Request, usuario: Usuario, archivo: UploadFile = File(...)) -> dict:
    extension = TIPOS.get(archivo.content_type or "")
    if not extension:
        raise HTTPException(status.HTTP_415_UNSUPPORTED_MEDIA_TYPE, "La evidencia debe ser JPEG, PNG o WebP.")
    datos = await archivo.read(MAX_BYTES + 1)
    if len(datos) > MAX_BYTES:
        raise HTTPException(status.HTTP_413_REQUEST_ENTITY_TOO_LARGE, "La foto no puede pasar de 8 MB.")
    if not datos:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "El archivo llegó vacío.")

    carpeta: Path = ajustes().fotos_dir
    carpeta.mkdir(parents=True, exist_ok=True)
    nombre = f"{secrets.token_hex(16)}{extension}"
    (carpeta / nombre).write_bytes(datos)
    ruta = f"/fotos/{nombre}"
    # `ruta` es lo que se manda en POST /reportes; `url` es para mostrarla de una vez.
    return {"ok": True, "ruta": ruta, "url": url_foto(request, ruta)}


@router.get("/{id_}", summary="Ver un reporte")
async def obtener(id_: IdRuta, request: Request, con: Con, usuario: Usuario) -> dict:
    r = await reportes.obtener(con, id_)
    if not r:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "El reporte no existe.")
    if usuario["rol"] != "Administrador" and r["usuarioId"] != usuario["id"]:
        raise HTTPException(status.HTTP_403_FORBIDDEN, "Solo puedes ver tus propios reportes.")
    return _ver(request, r)


@router.post("", summary="Reportar un producto defectuoso")
async def crear(datos: ReporteEntrada, con: Con, usuario: Usuario, ahora: Ahora) -> JSONResponse:
    d = {**datos.model_dump(), "usuarioId": usuario["id"]}
    return await ejecutar(con, reportes.crear(con, d, ahora))


@router.post("/{id_}/aprobar", summary="Aprobar el reporte y dar de baja las unidades (RN-56)")
async def aprobar(id_: IdRuta, con: Con, admin: Admin, ahora: Ahora) -> JSONResponse:
    return await ejecutar(con, reportes.aprobar(con, id_, admin["id"], ahora))


@router.post("/{id_}/rechazar", summary="Rechazar el reporte con un motivo")
async def rechazar(id_: IdRuta, datos: MotivoEntrada, con: Con, admin: Admin, ahora: Ahora) -> JSONResponse:
    return await ejecutar(con, reportes.rechazar(con, id_, datos.motivo, admin["id"], ahora))
