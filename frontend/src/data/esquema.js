// NOTA (dic 2026): este esquema es del prototipo anterior, cuando las tablas del negocio
// vivían en el teléfono. Desde que hay backend las define `backend/app/esquema.py` sobre
// PostgreSQL. Se conserva como referencia del informe; la app ya no lo importa.
// Tablas de Inventrex y migración. No importa expo-sqlite: recibe la conexión, así
// las mismas sentencias se prueban en Node (src/data/repo.test.js).
import { sembrar } from './seed.js';

export const VERSION = 1; // PRAGMA user_version

const TABLAS = ['actividad', 'reportes', 'lineas', 'conteos', 'asignaciones', 'productos', 'bodegas', 'usuarios'];

const ESQUEMA = `
CREATE TABLE usuarios (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    nombre TEXT NOT NULL,
    correo TEXT NOT NULL UNIQUE COLLATE NOCASE,
    clave TEXT NOT NULL, -- ponytail: texto plano en el prototipo; con servidor va un hash
    rol TEXT NOT NULL CHECK (rol IN ('Operador', 'Administrador')),
    bodegaId INTEGER,
    activo INTEGER NOT NULL DEFAULT 1
);
CREATE TABLE bodegas (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    nombre TEXT NOT NULL UNIQUE COLLATE NOCASE,
    categoria TEXT NOT NULL,
    jefeId INTEGER,
    pasillos INTEGER NOT NULL,
    estantes INTEGER NOT NULL,
    niveles INTEGER NOT NULL
);
CREATE TABLE productos (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    codigo TEXT NOT NULL UNIQUE,
    sku TEXT,
    barras TEXT NOT NULL UNIQUE,
    nombre TEXT NOT NULL,
    categoria TEXT NOT NULL,
    bodegaId INTEGER NOT NULL,
    ubicacion TEXT,
    stock INTEGER NOT NULL DEFAULT 0 CHECK (stock >= 0),
    minimo INTEGER NOT NULL DEFAULT 0,
    activo INTEGER NOT NULL DEFAULT 1
);
CREATE TABLE asignaciones (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    productoId INTEGER NOT NULL,
    desde TEXT,
    hasta TEXT NOT NULL,
    usuarioId INTEGER NOT NULL,
    creadoEn INTEGER NOT NULL
);
CREATE TABLE conteos (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    bodegaId INTEGER NOT NULL,
    responsableId INTEGER NOT NULL,
    inicio INTEGER NOT NULL,
    fin INTEGER NOT NULL,
    alcance TEXT NOT NULL CHECK (alcance IN ('toda', 'categoria', 'seleccion')),
    categoria TEXT,
    ciego INTEGER NOT NULL DEFAULT 0,
    estado TEXT NOT NULL CHECK (estado IN ('Programado', 'En curso', 'Por revisar', 'Revisado')),
    iniciadoEn INTEGER,
    finalizadoEn INTEGER,
    cierre TEXT,
    motivoReconteo TEXT,
    reabiertoDesde INTEGER,
    reabiertoHasta INTEGER,
    aprobadoPor INTEGER,
    aprobadoEn INTEGER
);
CREATE TABLE lineas (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    conteoId INTEGER NOT NULL,
    productoId INTEGER NOT NULL,
    sistema INTEGER NOT NULL,
    contado INTEGER,
    previo INTEGER,
    observacion TEXT,
    automatico INTEGER NOT NULL DEFAULT 0,
    marcado INTEGER NOT NULL DEFAULT 0,
    UNIQUE (conteoId, productoId)
);
CREATE TABLE reportes (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    productoId INTEGER NOT NULL,
    tipo TEXT NOT NULL,
    unidades INTEGER NOT NULL,
    descripcion TEXT NOT NULL,
    conteoId INTEGER, -- conteo desde el que se reportó (para verlo en la revisión)
    foto TEXT,
    latitud REAL,
    longitud REAL,
    usuarioId INTEGER NOT NULL,
    creadoEn INTEGER NOT NULL,
    estado TEXT NOT NULL DEFAULT 'En revisión',
    motivo TEXT,
    decididoPor INTEGER,
    decididoEn INTEGER
);
CREATE TABLE actividad (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    texto TEXT NOT NULL,
    creadoEn INTEGER NOT NULL
);
`;

// Borra las tablas del negocio y las vuelve a crear con los datos de ejemplo (la tabla `solicitudes` no se toca)
export async function restablecer(db, ahora) {
    await db.execAsync(TABLAS.map((t) => `DROP TABLE IF EXISTS ${t};`).join('\n') + ESQUEMA);
    await db.withTransactionAsync(() => sembrar(db, ahora));
    await db.execAsync(`PRAGMA user_version = ${VERSION}`);
}

export async function migrar(db, ahora) {
    const { user_version: version } = await db.getFirstAsync('PRAGMA user_version');
    if (version < VERSION) await restablecer(db, ahora);
}
