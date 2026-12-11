// Ejecutar con: node --test src/logica
import test from 'node:test';
import assert from 'node:assert/strict';
import * as L from './inventario.js';

const hoy = new Date(2026, 9, 2, 10, 0).getTime(); // Oct 2, 2026 10:00
const h = (hh, mm = 0, dias = 0) => new Date(2026, 9, 2 + dias, hh, mm).getTime();

test('discrepancia: ejemplos de la guía', () => {
    const parcial = [
        { sistema: 40, contado: 34 }, { sistema: 60, contado: 60 }, { sistema: 50, contado: 38 },
        { sistema: 30, contado: 39 }, { sistema: 20, contado: null },
    ];
    const r = L.resumen(parcial);
    assert.deepEqual([r.contados, r.faltantes, r.sobrantes, L.formatoPct(r.pct)], [4, 18, 9, '15']);
    parcial[4].contado = 0; // finalizar sin contar los audífonos (RN-25)
    assert.equal(L.formatoPct(L.resumen(parcial).pct), '23,5');
    const textil = L.resumen([
        { sistema: 80, contado: 72 }, { sistema: 45, contado: 45 }, { sistema: 30, contado: 35 }, { sistema: 32, contado: 30 },
    ]);
    assert.deepEqual([textil.faltantes, textil.sobrantes, L.formatoPct(textil.pct)], [10, 5, '8']);
    assert.equal(L.formatoPct(L.pctProducto(30, 35)), '16,7');
    assert.equal(L.pctProducto(0, 3), 100);
});

test('umbrales y resultado por producto', () => {
    assert.deepEqual([9.9, 10, 19.9, 20].map(L.nivel), ['ok', 'revisar', 'revisar', 'critica']);
    assert.deepEqual(L.resultado(20, 18), { tipo: 'Faltante', n: 2 });
    assert.equal(L.resultado(20, 20).tipo, 'Cuadra');
    assert.equal(L.resultado(20, null).tipo, 'SinContar');
    assert.equal(L.exigeObservacion(50, 38, false), true); // 24 %
    assert.equal(L.exigeObservacion(50, 38, true), false); // conteo ciego
    assert.equal(L.exigeObservacion(40, 34, false), false); // 15 %
});

test('programar conteo: validaciones en el orden de la guía', () => {
    const base = { bodegaId: 1, responsableId: 2, inicio: h(8, 0, 7), fin: h(14, 0, 7), alcance: 'toda' };
    assert.equal(L.validarProgramacion(base, hoy), null);
    assert.equal(L.validarProgramacion({ ...base, responsableId: null }, hoy).titulo, 'Campos incompletos');
    assert.equal(L.validarProgramacion({ ...base, inicio: h(8, 0, -1), fin: h(14, 0, -1) }, hoy).titulo, 'Fecha no válida');
    assert.equal(L.validarProgramacion({ ...base, fin: h(8, 0, 7) }, hoy).titulo, 'Horario no válido');
    assert.equal(L.validarProgramacion({ ...base, fin: h(17, 0, 7) }, hoy).titulo, 'Horario no válido'); // 9 h
    // hoy con la hora de fin ya pasada (RN-46)
    assert.match(L.validarProgramacion({ ...base, inicio: h(7), fin: h(9) }, hoy).mensaje, /ya pasó/);
    assert.equal(L.validarProgramacion({ ...base, alcance: 'seleccion', seleccion: [] }, hoy).titulo, 'Sin productos');
    const ocupados = [{ id: 9, bodegaId: 1, responsableId: 3, desde: h(10, 0, 7), hasta: h(12, 0, 7) }];
    assert.equal(L.validarProgramacion(base, hoy, ocupados).titulo, 'Bodega ocupada');
    assert.equal(L.validarProgramacion({ ...base, bodegaId: 2 }, hoy, [{ ...ocupados[0], bodegaId: 1, responsableId: 2 }]).titulo, 'Responsable ocupado');
    assert.equal(L.validarProgramacion(base, hoy, ocupados, 9), null); // editando el mismo conteo
});

test('botón de Inventarios (RN-49)', () => {
    const c = (o) => ({ id: 1, responsableId: 2, estado: 'Programado', inicio: h(8), fin: h(14), ...o });
    assert.equal(L.botonConteo([c({})], 2, hoy).tipo, 'iniciar');
    assert.equal(L.botonConteo([c({ inicio: h(11) })], 2, hoy).texto, 'Tu conteo de hoy empieza a las 11:00 AM');
    assert.equal(L.botonConteo([c({ estado: 'En curso' })], 2, hoy).tipo, 'continuar');
    assert.equal(L.botonConteo([c({ inicio: h(8, 0, 7), fin: h(14, 0, 7) })], 2, hoy).tipo, 'ninguno');
    assert.equal(L.botonConteo([c({})], 3, hoy).tipo, 'ninguno'); // no es su conteo
    assert.equal(L.botonConteo([c({ fin: h(9) })], 2, hoy).tipo, 'ninguno'); // ya terminó
});

test('ubicaciones y códigos', () => {
    const b = { pasillos: 4, estantes: 6, niveles: 4 };
    assert.equal(L.codigoUbicacion(2, 3, 1), 'P2-E03-N1');
    assert.deepEqual(L.leerUbicacion('p2-e03-n1'), { p: 2, e: 3, n: 1 });
    assert.equal(L.leerUbicacion('P2-E03'), null);
    assert.equal(L.ubicacionExiste(L.leerUbicacion('P4-E06-N4'), b), true);
    assert.equal(L.ubicacionExiste(L.leerUbicacion('P5-E01-N1'), b), false);
    assert.equal(L.rangoUbicaciones(b), '96 ubicaciones · de P1-E01-N1 a P4-E06-N4');
    assert.equal(L.esBarras('7861234500064'), true);
    assert.equal(L.esBarras('12345'), false);
    assert.equal(L.correoInstitucional('Ana@ULEAM.edu.ec'), true);
    assert.equal(L.correoInstitucional('@uleam.edu.ec'), false);
    assert.equal(L.codigoReporte(3), 'REP-003');
    assert.equal(L.iniciales('Jose David Pacheco'), 'JP');
    assert.equal(L.iniciales('Administrador'), 'AD');
});

test('mapa: el estante toma el peor estado de sus productos (RN-31)', () => {
    const b = { pasillos: 4, estantes: 6, niveles: 4 };
    const lin = (s, c) => ({ sistema: s, contado: c, inicio: 1, responsable: 'X' });
    const m = L.armarMapa(b, [
        { ubicacion: 'P1-E01-N1', linea: lin(40, 34) },           // 15 % media
        { ubicacion: 'P2-E03-N1', linea: lin(50, 38) },           // 24 % crítica
        { ubicacion: 'P2-E03-N3', linea: lin(25, 25) },           // cuadra, comparte estante
        { ubicacion: 'P3-E01-N2', linea: lin(20, null) },         // sin contar
        { ubicacion: 'P1-E02-N2', linea: lin(60, 60), enRevision: true }, // reporte en revisión → crítica
        { ubicacion: 'P3-E03-N1', linea: lin(10, 10) },
    ]);
    const e = m.estantes;
    assert.deepEqual(
        [e['P1-E01'].estado, e['P2-E03'].estado, e['P3-E01'].estado, e['P1-E02'].estado, e['P3-E03'].estado, e['P4-E06'].estado],
        ['Media', 'Critica', 'SinContar', 'Critica', 'SinNovedad', 'Vacio'],
    );
    assert.deepEqual(m.resumen, { total: 24, contados: 4, conDiferencias: 3 });
});

test('formatos', () => {
    assert.equal(L.restante((2 * 60 + 15) * 60000), '2h 15m');
    assert.equal(L.restante(42000), '0m 42s');
    assert.equal(L.fechaCorta(h(9)), 'Oct 2');
    assert.equal(L.rangoHoras(h(8), h(14)), '8:00–14:00');
    assert.equal(L.cuandoFue(h(9, 30), hoy), '09:30');
    assert.equal(L.cuandoFue(h(9, 30, -1), hoy), 'Ayer');
    assert.equal(L.horasDe(6 * L.HORA), '6 h');
    // día + minutos del día, ida y vuelta
    assert.equal(L.enDia(h(23, 59), 8 * 60), h(8));
    assert.equal(L.enDia(h(3), 14 * 60 + 30), h(14, 30));
    assert.equal(L.minutosDelDia(h(14, 30)), 14 * 60 + 30);
});
