import { openDatabaseAsync } from 'expo-sqlite';
import { migrar } from './esquema.js';

let apertura;

// Una sola conexión para toda la app: `solicitudes` (práctica sin conexión) y las tablas de Inventrex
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
            await migrar(db, Date.now());
            return db;
        }).catch((error) => {
            apertura = undefined;
            throw error;
        });
    }
    return apertura;
}
