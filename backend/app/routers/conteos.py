"""Conteos: programación del administrador y la jornada del operador."""
from fastapi import APIRouter, HTTPException, status
from fastapi.responses import JSONResponse

from ..deps import Admin, Ahora, Con, IdRuta, Usuario, ejecutar
from ..schemas import AlcanceEntrada, ConteoEntrada, LineaEntrada, ReconteoEntrada
from ..servicios import conteos

router = APIRouter(prefix="/conteos", tags=["conteos"])


@router.get("", summary="Listar conteos con su resumen y avance")
async def listar(con: Con, usuario: Usuario) -> list[dict]:
    return await conteos.listar(con)


@router.post("/alcance", summary='Contar el alcance: "41 productos en 23 estantes"')
async def contar_alcance(datos: AlcanceEntrada, con: Con, admin: Admin) -> dict:
    return await conteos.contar_alcance(con, datos.model_dump())


@router.get("/{id_}", summary="Ver un conteo con sus líneas")
async def obtener(id_: IdRuta, con: Con, usuario: Usuario) -> dict:
    c = await conteos.obtener(con, id_)
    if not c:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "El conteo no existe.")
    return c


@router.post("", summary="Programar un conteo")
async def programar(datos: ConteoEntrada, con: Con, admin: Admin, ahora: Ahora) -> JSONResponse:
    return await ejecutar(con, conteos.programar(con, datos.model_dump(), ahora))


@router.put("/{id_}", summary="Reprogramar un conteo que sigue en Programado (RN-48)")
async def reprogramar(id_: IdRuta, datos: ConteoEntrada, con: Con, admin: Admin, ahora: Ahora) -> JSONResponse:
    return await ejecutar(con, conteos.programar(con, datos.model_dump(), ahora, editando_id=id_))


@router.delete("/{id_}", summary="Cancelar un conteo programado")
async def cancelar(id_: IdRuta, con: Con, admin: Admin, ahora: Ahora) -> JSONResponse:
    return await ejecutar(con, conteos.cancelar(con, id_, ahora))


@router.post("/{id_}/iniciar", summary="Iniciar el conteo del día (RN-47, solo su responsable)")
async def iniciar(id_: IdRuta, con: Con, usuario: Usuario, ahora: Ahora) -> JSONResponse:
    return await ejecutar(con, conteos.iniciar(con, id_, usuario["id"], ahora))


@router.post("/{id_}/lineas", summary="Guardar lo contado de un producto (RN-21 a RN-23)")
async def guardar_linea(id_: IdRuta, datos: LineaEntrada, con: Con, usuario: Usuario, ahora: Ahora) -> JSONResponse:
    d = {**datos.model_dump(), "conteoId": id_}
    return await ejecutar(con, conteos.guardar_linea(con, d, usuario["id"], ahora))


@router.post("/{id_}/finalizar", summary="Finalizar el conteo (RN-25)")
async def finalizar(id_: IdRuta, con: Con, usuario: Usuario, ahora: Ahora) -> JSONResponse:
    return await ejecutar(con, conteos.finalizar(con, id_, usuario["id"], ahora))


@router.post("/{id_}/aprobar", summary="Aprobar el ajuste de inventario (RN-53, RN-54)")
async def aprobar_ajuste(id_: IdRuta, con: Con, admin: Admin, ahora: Ahora) -> JSONResponse:
    return await ejecutar(con, conteos.aprobar_ajuste(con, id_, admin["id"], ahora))


@router.post("/{id_}/reconteo", summary="Pedir un reconteo de los productos marcados (RN-55)")
async def pedir_reconteo(id_: IdRuta, datos: ReconteoEntrada, con: Con, admin: Admin, ahora: Ahora) -> JSONResponse:
    return await ejecutar(con, conteos.pedir_reconteo(con, id_, datos.productoIds, datos.motivo, ahora))
