// Adaptador que expone la misma interfaz que `expo-sqlite` (runAsync /
// getAllAsync) sobre el SQLite que trae Node. Permite ejecutar la función real
// contra una base de verdad, en memoria, sin emulador.
import { DatabaseSync } from 'node:sqlite';

export function abrirBaseDePrueba() {
    const db = new DatabaseSync(':memory:');
    db.exec(`
        CREATE TABLE solicitudes (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            asunto TEXT NOT NULL,
            descripcion TEXT NOT NULL,
            sincronizado INTEGER NOT NULL DEFAULT 0
        );
    `);

    return {
        async runAsync(sql, ...parametros) {
            const resultado = db.prepare(sql).run(...parametros);
            return { lastInsertRowId: Number(resultado.lastInsertRowid) };
        },
        async getAllAsync(sql, ...parametros) {
            return db.prepare(sql).all(...parametros);
        },
    };
}

// Doble del `Alert.alert` de React Native: en lugar de abrir un diálogo,
// guarda los avisos para poder afirmar sobre ellos.
export function crearAvisador() {
    const avisos = [];
    const avisar = (titulo, mensaje) => avisos.push({ titulo, mensaje });
    return { avisos, avisar };
}

// Doble del `setSolicitudes` de useState: aplica el actualizador y conserva el
// arreglo resultante, igual que React al volver a dibujar.
export function crearListaReactiva(inicial = []) {
    const estado = { solicitudes: inicial };
    const actualizarLista = (actualizador) => {
        estado.solicitudes = actualizador(estado.solicitudes);
    };
    return { estado, actualizarLista };
}
