"""Catálogo de productos y el escáner del operador."""
from fastapi import APIRouter, HTTPException, Query, status
from fastapi.responses import JSONResponse

from ..deps import Admin, Ahora, Con, IdRuta, Usuario, ejecutar, responder
from ..schemas import ActivoEntrada, ProductoEntrada, UbicacionEntrada
from ..servicios import productos

router = APIRouter(prefix="/productos", tags=["productos"])


@router.get("", summary="Listar o buscar productos")
async def listar(
    con: Con,
    usuario: Usuario,
    texto: str = Query("", description="Busca en nombre, código y código de barras, sin distinguir tildes"),
    bodegaId: int | None = None,
    soloActivos: bool = False,
) -> list[dict]:
    return await productos.listar(con, texto=texto, bodega_id=bodegaId, solo_activos=soloActivos)


@router.get("/proximo-codigo", summary="Código correlativo del próximo producto (RN-13)")
async def proximo_codigo(con: Con, admin: Admin) -> dict:
    return {"codigo": await productos.proximo_codigo(con)}


@router.get("/barras/{barras}", summary="Buscar un producto por su código de barras")
async def por_barras(barras: str, con: Con, usuario: Usuario) -> dict | None:
    return await productos.buscar_por_barras(con, barras)


@router.get("/escaneo/{barras}", summary="Validar un código escaneado para la bodega del operador (RN-28)")
async def escaneo(barras: str, con: Con, usuario: Usuario) -> JSONResponse:
    return responder(await productos.validar_escaneo(con, barras, usuario))


@router.get("/{id_}", summary="Ver un producto")
async def obtener(id_: IdRuta, con: Con, usuario: Usuario) -> dict:
    p = await productos.obtener(con, id_)
    if not p:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "El producto no existe.")
    return p


@router.post("", summary="Crear o editar un producto")
async def guardar(datos: ProductoEntrada, con: Con, admin: Admin, ahora: Ahora) -> JSONResponse:
    return await ejecutar(con, productos.guardar(con, datos.model_dump(), admin["id"], ahora))


@router.patch("/{id_}/activo", summary="Activar o desactivar un producto (RN-43)")
async def cambiar_activo(id_: IdRuta, datos: ActivoEntrada, con: Con, admin: Admin) -> JSONResponse:
    return await ejecutar(con, productos.cambiar_activo(con, id_, datos.activo))


@router.post("/ubicacion", summary="Asignar la ubicación de un producto desde el Escáner (RN-29, RN-30)")
async def asignar_ubicacion(datos: UbicacionEntrada, con: Con, usuario: Usuario, ahora: Ahora) -> JSONResponse:
    d = {**datos.model_dump(), "usuarioId": usuario["id"]}
    return await ejecutar(con, productos.asignar_ubicacion(con, d, ahora))


@router.get("/ubicacion/ultimas", summary="Las 3 últimas asignaciones del usuario de la sesión")
async def ultimas_asignaciones(con: Con, usuario: Usuario) -> list[dict]:
    return await productos.ultimas_asignaciones(con, usuario["id"])
