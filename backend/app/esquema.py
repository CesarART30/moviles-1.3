"""Tablas de Inventrex en PostgreSQL: el mismo esquema de `frontend/src/data/esquema.js`.

Diferencias con la versión de SQLite del celular:
  · `clave` guarda un hash de bcrypt, no el texto plano (RN-66 resuelto).
  · los 0/1 son `boolean` y las llaves foráneas sí están declaradas.
  · los únicos sin distinguir mayúsculas (`COLLATE NOCASE`) son índices sobre `lower(...)`.
Las fechas siguen siendo milisegundos (`bigint`), así `logica/inventario.py` y la app no cambian.
La tabla `solicitudes` no está aquí: es de la práctica sin conexión y se queda en el celular.
"""
from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncConnection

VERSION = 1

# En orden de borrado: primero las que apuntan a otras.
TABLAS = ["actividad", "reportes", "lineas", "conteos", "asignaciones", "productos", "bodegas", "usuarios", "esquema_version"]

ESQUEMA = """
CREATE TABLE usuarios (
    id        bigserial PRIMARY KEY,
    nombre    text NOT NULL,
    correo    text NOT NULL,
    clave     text NOT NULL, -- hash de bcrypt
    rol       text NOT NULL CHECK (rol IN ('Operador', 'Administrador')),
    bodega_id bigint,
    activo    boolean NOT NULL DEFAULT true
);
CREATE UNIQUE INDEX usuarios_correo_uq ON usuarios (lower(correo));

CREATE TABLE bodegas (
    id        bigserial PRIMARY KEY,
    nombre    text NOT NULL,
    categoria text NOT NULL,
    -- diferida: usuarios y bodegas se apuntan entre sí, así el orden de inserción da igual
    jefe_id   bigint REFERENCES usuarios (id) DEFERRABLE INITIALLY DEFERRED,
    pasillos  integer NOT NULL CHECK (pasillos BETWEEN 1 AND 8),
    estantes  integer NOT NULL CHECK (estantes BETWEEN 1 AND 10),
    niveles   integer NOT NULL CHECK (niveles BETWEEN 1 AND 5)
);
CREATE UNIQUE INDEX bodegas_nombre_uq ON bodegas (lower(nombre));

-- La otra mitad del par: se agrega cuando las dos tablas existen y también es diferida
ALTER TABLE usuarios ADD CONSTRAINT usuarios_bodega_fk FOREIGN KEY (bodega_id)
    REFERENCES bodegas (id) DEFERRABLE INITIALLY DEFERRED;

CREATE TABLE productos (
    id        bigserial PRIMARY KEY,
    codigo    text NOT NULL UNIQUE,
    sku       text,
    barras    text NOT NULL UNIQUE,
    nombre    text NOT NULL,
    categoria text NOT NULL,
    bodega_id bigint NOT NULL REFERENCES bodegas (id),
    ubicacion text,
    stock     integer NOT NULL DEFAULT 0 CHECK (stock >= 0),
    minimo    integer NOT NULL DEFAULT 0,
    activo    boolean NOT NULL DEFAULT true
);
CREATE INDEX productos_bodega_ix ON productos (bodega_id);

CREATE TABLE asignaciones (
    id          bigserial PRIMARY KEY,
    producto_id bigint NOT NULL REFERENCES productos (id),
    desde       text,
    hasta       text NOT NULL,
    usuario_id  bigint NOT NULL REFERENCES usuarios (id),
    creado_en   bigint NOT NULL
);
CREATE INDEX asignaciones_usuario_ix ON asignaciones (usuario_id, creado_en DESC);

CREATE TABLE conteos (
    id              bigserial PRIMARY KEY,
    bodega_id       bigint NOT NULL REFERENCES bodegas (id),
    responsable_id  bigint NOT NULL REFERENCES usuarios (id),
    inicio          bigint NOT NULL,
    fin             bigint NOT NULL,
    alcance         text NOT NULL CHECK (alcance IN ('toda', 'categoria', 'seleccion')),
    categoria       text,
    ciego           boolean NOT NULL DEFAULT false,
    estado          text NOT NULL CHECK (estado IN ('Programado', 'En curso', 'Por revisar', 'Revisado')),
    iniciado_en     bigint,
    finalizado_en   bigint,
    cierre          text,
    motivo_reconteo text,
    reabierto_desde bigint,
    reabierto_hasta bigint,
    aprobado_por    bigint REFERENCES usuarios (id),
    aprobado_en     bigint,
    CHECK (fin > inicio)
);
CREATE INDEX conteos_estado_ix ON conteos (estado);

CREATE TABLE lineas (
    id           bigserial PRIMARY KEY,
    conteo_id    bigint NOT NULL REFERENCES conteos (id) ON DELETE CASCADE,
    producto_id  bigint NOT NULL REFERENCES productos (id),
    sistema      integer NOT NULL,
    contado      integer,
    previo       integer,
    observacion  text,
    automatico   boolean NOT NULL DEFAULT false,
    marcado      boolean NOT NULL DEFAULT false,
    UNIQUE (conteo_id, producto_id)
);

CREATE TABLE reportes (
    id           bigserial PRIMARY KEY,
    producto_id  bigint NOT NULL REFERENCES productos (id),
    tipo         text NOT NULL,
    unidades     integer NOT NULL CHECK (unidades >= 1),
    descripcion  text NOT NULL,
    conteo_id    bigint REFERENCES conteos (id) ON DELETE SET NULL, -- conteo desde el que se reportó
    foto         text,
    latitud      double precision,
    longitud     double precision,
    usuario_id   bigint NOT NULL REFERENCES usuarios (id),
    creado_en    bigint NOT NULL,
    estado       text NOT NULL DEFAULT 'En revisión' CHECK (estado IN ('En revisión', 'Aprobado', 'Rechazado')),
    motivo       text,
    decidido_por bigint REFERENCES usuarios (id),
    decidido_en  bigint
);
CREATE INDEX reportes_estado_ix ON reportes (estado);

CREATE TABLE actividad (
    id        bigserial PRIMARY KEY,
    texto     text NOT NULL,
    creado_en bigint NOT NULL
);

-- Reemplaza al PRAGMA user_version de SQLite
CREATE TABLE esquema_version (version integer NOT NULL);
"""


def sentencias(sql: str) -> list[str]:
    """Separa un guion SQL en sentencias.

    asyncpg no acepta varias sentencias en una misma consulta preparada, así que el DDL
    se ejecuta de una en una. Ninguna sentencia de este archivo lleva `;` dentro de un
    texto, por eso partir por `;` alcanza.
    """
    return [s.strip() for s in sql.split(";") if s.strip()]


async def crear(con: AsyncConnection) -> None:
    """Borra las tablas del negocio y las vuelve a crear vacías."""
    for tabla in TABLAS:
        await con.execute(text(f"DROP TABLE IF EXISTS {tabla} CASCADE"))
    for sentencia in sentencias(ESQUEMA):
        await con.execute(text(sentencia))
    await con.execute(text("INSERT INTO esquema_version (version) VALUES (:v)"), {"v": VERSION})


async def version_actual(con: AsyncConnection) -> int:
    """0 si la base todavía no tiene el esquema."""
    existe = await con.scalar(text("SELECT to_regclass('public.esquema_version') IS NOT NULL"))
    if not existe:
        return 0
    return await con.scalar(text("SELECT version FROM esquema_version LIMIT 1")) or 0
