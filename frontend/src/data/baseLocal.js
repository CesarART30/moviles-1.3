import { openDatabaseAsync } from 'expo-sqlite';

let apertura;

// Base del teléfono. Desde que hay backend solo guarda la tabla `solicitudes`, de la práctica
// «Solicitudes sin conexión»: es la única parte de la app que debe funcionar sin internet.
// Las tablas del negocio (usuarios, bodegas, productos, conteos…) viven en PostgreSQL,
// en el servidor; ver `backend/app/esquema.py` (en la raíz del repo) y `repo.js`, aquí al lado.
export function abrirBaseLocal() {
    if (!apertura) {
        apertura = openDatabaseAsync('solicitudes.db').then(async (db) => {
            await db.execAsync(`
                CREATE TABLE IF NOT EXISTS solicitudes (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    asunto TEXT NOT NULL,
                    descripcion TEXT NOT NULL,
                    sincronizado INTEGER NOT NULL DEFAULT 0
                );
            `);
            return db;
        }).catch((error) => {
            apertura = undefined;
            throw error;
        });
    }
    return apertura;
}
