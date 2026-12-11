// Pruebas de la función agregarSolicitud() del contexto de solicitudes.
// Ejecutar desde la raíz del proyecto:  node --test informe/pruebas/
import { test } from 'node:test';
import assert from 'node:assert/strict';

import { agregarSolicitud } from '../../src/context/solicitudesLogica.js';
import { abrirBaseDePrueba, crearAvisador, crearListaReactiva } from './baseDePrueba.mjs';

function montarEscenario({ conBase = true, solicitudesIniciales = [] } = {}) {
    const { avisos, avisar } = crearAvisador();
    const { estado, actualizarLista } = crearListaReactiva(solicitudesIniciales);
    const db = conBase ? abrirBaseDePrueba() : null;
    return { dependencias: { db, avisar, actualizarLista }, avisos, estado, db };
}

test('CP-01 · guarda una solicitud válida y la deja primera en la lista', async () => {
    const { dependencias, avisos, estado, db } = montarEscenario();

    const guardada = await agregarSolicitud(dependencias, 'Cambio de bodega', 'Mover el stock a la bodega 2.');

    assert.equal(guardada, true, 'debe devolver true');
    assert.equal(estado.solicitudes.length, 1, 'el total debe pasar a 1');
    assert.equal(estado.solicitudes[0].asunto, 'Cambio de bodega');
    assert.equal(estado.solicitudes[0].sincronizado, 0, 'nace sin sincronizar');
    assert.deepEqual(avisos, [], 'no debe avisar nada al usuario');

    const filas = await db.getAllAsync('SELECT * FROM solicitudes');
    assert.equal(filas.length, 1, 'debe quedar persistida en SQLite');
    assert.equal(filas[0].descripcion, 'Mover el stock a la bodega 2.');
});

test('CP-02 · rechaza campos vacíos, avisa al usuario y no toca la base', async () => {
    const { dependencias, avisos, estado, db } = montarEscenario();

    const guardada = await agregarSolicitud(dependencias, '', 'Solo descripción.');

    assert.equal(guardada, false, 'debe devolver false');
    assert.equal(estado.solicitudes.length, 0, 'el total se queda en 0');
    assert.deepEqual(avisos, [{ titulo: 'Validación', mensaje: 'Complete asunto y descripción.' }]);

    const filas = await db.getAllAsync('SELECT * FROM solicitudes');
    assert.equal(filas.length, 0, 'no debe insertar nada');
});

test('CP-03 · rechaza entradas de solo espacios (no son datos válidos)', async () => {
    const { dependencias, avisos, estado } = montarEscenario();

    const guardada = await agregarSolicitud(dependencias, '    ', '\n\t  ');

    assert.equal(guardada, false);
    assert.equal(estado.solicitudes.length, 0);
    assert.equal(avisos.length, 1);
    assert.equal(avisos[0].titulo, 'Validación');
});

test('CP-04 · recorta espacios sobrantes antes de guardar', async () => {
    const { dependencias, estado, db } = montarEscenario();

    await agregarSolicitud(dependencias, '   Reposición urgente   ', '  Faltan 12 cajas.  ');

    assert.equal(estado.solicitudes[0].asunto, 'Reposición urgente');
    const filas = await db.getAllAsync('SELECT asunto, descripcion FROM solicitudes');
    assert.equal(filas[0].asunto, 'Reposición urgente');
    assert.equal(filas[0].descripcion, 'Faltan 12 cajas.');
});

test('CP-05 · acumula varias solicitudes en orden inverso de ingreso', async () => {
    const { dependencias, estado } = montarEscenario();

    await agregarSolicitud(dependencias, 'Primera', 'Descripción uno.');
    await agregarSolicitud(dependencias, 'Segunda', 'Descripción dos.');
    await agregarSolicitud(dependencias, 'Tercera', 'Descripción tres.');

    assert.equal(estado.solicitudes.length, 3, 'el total debe ser 3');
    assert.deepEqual(
        estado.solicitudes.map((s) => s.asunto),
        ['Tercera', 'Segunda', 'Primera'],
        'la más reciente va primero'
    );
    const ids = estado.solicitudes.map((s) => s.id);
    assert.equal(new Set(ids).size, 3, 'cada solicitud recibe un id propio');
});

test('CP-06 · sin base abierta no guarda y devuelve false', async () => {
    const { dependencias, estado } = montarEscenario({ conBase: false });

    const guardada = await agregarSolicitud(dependencias, 'Asunto', 'Descripción.');

    assert.equal(guardada, false);
    assert.equal(estado.solicitudes.length, 0, 'la lista no debe cambiar');
});

test('CP-07 · si SQLite falla, avisa el error y no altera la lista', async () => {
    const { avisos, avisar } = crearAvisador();
    const { estado, actualizarLista } = crearListaReactiva();
    const db = {
        async runAsync() {
            throw new Error('disco lleno');
        },
    };

    const errorOriginal = console.error;
    console.error = () => {};
    const guardada = await agregarSolicitud({ db, avisar, actualizarLista }, 'Asunto', 'Descripción.');
    console.error = errorOriginal;

    assert.equal(guardada, false);
    assert.equal(estado.solicitudes.length, 0, 'no debe quedar una solicitud fantasma');
    assert.deepEqual(avisos, [{ titulo: 'Error', mensaje: 'No se pudo guardar la solicitud.' }]);
});
