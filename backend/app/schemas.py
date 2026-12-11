"""Cuerpos de las peticiones. Los nombres son los mismos que usa la app (camelCase)."""
from typing import Annotated, Literal

from pydantic import BaseModel, Field

# Un id de la base: `bigint` de PostgreSQL. Acotarlo evita que un número fuera de rango
# llegue al driver y rompa la petición en vez de responder un 422 claro.
Id = Annotated[int, Field(ge=1, le=2**63 - 1)]
# Las cantidades que el usuario escribe (contado, unidades, stock, mínimo) NO se acotan aquí
# a propósito: las validan los servicios, que devuelven la alerta con su texto exacto en vez
# de un 422 que la app no sabría explicar. Ver `cantidad_valida` en logica/inventario.py.


class Credenciales(BaseModel):
    correo: str = ""
    clave: str = ""


class UsuarioEntrada(BaseModel):
    id: Id | None = None
    nombre: str = ""
    correo: str = ""
    rol: Literal["Operador", "Administrador"] | None = None
    bodegaId: Id | None = None
    # Al crear es obligatoria; al editar, vacía significa "no la cambies".
    clave: str | None = None


class ActivoEntrada(BaseModel):
    activo: bool


class BodegaEntrada(BaseModel):
    id: Id | None = None
    nombre: str = ""
    categoria: str | None = None
    jefeId: Id | None = None
    pasillos: int | None = None
    estantes: int | None = None
    niveles: int | None = None


class ProductoEntrada(BaseModel):
    id: Id | None = None
    nombre: str = ""
    barras: str | None = None
    categoria: str | None = None
    bodegaId: Id | None = None
    ubicacion: str | None = None
    stock: int | None = None
    minimo: int | None = None


class UbicacionEntrada(BaseModel):
    productoId: Id
    ubicacion: str


class AlcanceEntrada(BaseModel):
    bodegaId: Id | None = None
    alcance: Literal["toda", "categoria", "seleccion"] = "toda"
    categoria: str | None = None
    seleccion: list[Id] = Field(default_factory=list)


class ConteoEntrada(AlcanceEntrada):
    responsableId: Id | None = None
    inicio: int | None = Field(default=None, ge=0, le=2**63 - 1)
    fin: int | None = Field(default=None, ge=0, le=2**63 - 1)
    ciego: bool = False


class LineaEntrada(BaseModel):
    productoId: Id
    # `None` es "sin contar"; el servicio exige un entero >= 0 para guardar.
    contado: int | None = None
    observacion: str | None = None


class ReconteoEntrada(BaseModel):
    productoIds: list[Id] = Field(default_factory=list)
    motivo: str = ""


class ReporteEntrada(BaseModel):
    productoId: Id | None = None
    tipo: str | None = None
    unidades: int | None = None
    descripcion: str = ""
    conteoId: Id | None = None
    # Ruta devuelta por POST /reportes/foto
    foto: str | None = None
    latitud: float | None = None
    longitud: float | None = None
    # RN-52: viene de un conteo ciego, el tope de unidades se valida al aprobar
    sinTope: bool = False


class MotivoEntrada(BaseModel):
    motivo: str = ""
