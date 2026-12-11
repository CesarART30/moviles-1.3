// NOTA (dic 2026): estas pruebas comprobaban `repo.js` cuando era la capa de datos sobre
// SQLite. `repo.js` ahora habla con el backend, así que estas 10 pruebas se portaron a
// `backend/tests/test_servicios.py` (en la raíz del repo), caso por caso, y corren con pytest.
// Este archivo queda como referencia y ya no entra en `npm test`.
// Prueba la capa de datos con SQLite real en memoria (node:sqlite). Corre con `npm test`.
import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { migrar } from './esquema.js';
import * as repo from './repo.js';
import { botonConteo, formatoPct } from '../logica/inventario.js';

const MIN = 60e3;
const AHORA = new Date(2026, 11, 10, 10, 0).getTime(); // jueves 10:00
const en = (dias, h, m = 0) => new Date(2026, 11, 10 + dias, h, m).getTime();

// Misma forma que expo-sqlite, para probar las mismas consultas
function memoria() {
    const raw = new DatabaseSync(':memory:');
    return {
        execAsync: async (sql) => raw.exec(sql),
        runAsync: async (sql, p = []) => {
            const r = raw.prepare(sql).run(...p);
            return { lastInsertRowId: Number(r.lastInsertRowid), changes: r.changes };
        },
        getFirstAsync: async (sql, p = []) => raw.prepare(sql).get(...p) ?? null,
        getAllAsync: async (sql, p = []) => raw.prepare(sql).all(...p),
        withTransactionAsync: async (fn) => {
            raw.exec('BEGIN');
            try { await fn(); raw.exec('COMMIT'); } catch (e) { raw.exec('ROLLBACK'); throw e; }
        },
    };
}
async function nueva() {
    const db = memoria();
    await migrar(db, AHORA);
    return db;
}
const mal = (r, titulo, mensaje) => {
    assert.equal(r.ok, false, `se esperaba un error "${titulo}" y salió ${JSON.stringify(r)}`);
    assert.equal(r.titulo, titulo);
    if (mensaje) assert.equal(r.mensaje, mensaje);
};
const bien = (r) => assert.equal(r.ok, true, JSON.stringify(r));
const uno = (db, sql, p = []) => db.getFirstAsync(sql, p);
const ADMIN = 1, JOSE = 2, CARLOS = 3, MARIA = 4, JUAN = 5;
const [A, B, C, D] = [1, 2, 3, 4];
// ids del seed: productos
const MONITOR = 1, TECLADO = 5, MOUSE = 6, CABLE = 7, AUDIFONOS = 8, CEREAL = 3, CAMISETA = 2, CHOMPA = 10, BOLIGRAFOS = 18;

test('datos de ejemplo, sesión y panel', async () => {
    const db = await nueva();
    assert.equal((await uno(db, 'PRAGMA user_version')).user_version, 1);
    await migrar(db, AHORA + 1); // no vuelve a sembrar
    assert.equal((await uno(db, 'SELECT COUNT(*) AS n FROM conteos')).n, 6);

    const op = await repo.iniciarSesion(db, 'estudiante@uleam.edu.ec', '123456');
    bien(op);
    assert.deepEqual([op.usuario.rol, op.usuario.bodega, op.usuario.clave], ['Operador', 'Bodega A', undefined]);
    assert.equal((await repo.iniciarSesion(db, 'ADMIN@uleam.edu.ec', 'admin123')).usuario.rol, 'Administrador');
    mal(await repo.iniciarSesion(db, '', ''), 'Datos incompletos');
    mal(await repo.iniciarSesion(db, 'estudiante@uleam.edu.ec', 'otra'), 'Credenciales incorrectas');
    mal(await repo.iniciarSesion(db, 'amartinez@uleam.edu.ec', '123456'), 'Usuario inactivo', 'Comunícate con el administrador.');

    const p = await repo.datosPanel(db);
    assert.deepEqual([p.enCurso, p.porRevisar, p.reportesPorAprobar], [1, 1, 1]);
    assert.equal(formatoPct(p.promedio), '12,5');
    assert.deepEqual(p.atencion.map((x) => x.nombre), ['Almacén C', 'Bodega A']);
    assert.equal(p.actividad.length, 4);

    const t = await repo.totalesAdmin(db);
    assert.deepEqual([t.productos, t.bodegas, t.ubicaciones, t.usuarios, t.inactivos], [54, 4, 96 + 72 + 120 + 24, 6, 1]);
    assert.equal(t.bajoMinimo, 4); // Audífonos, Caja de cereal, Manzanas, Pollo

    const inicio = await repo.datosInicio(db);
    assert.deepEqual([inicio.seguidos, inicio.normales, inicio.concretados], [2, 1, 3]); // en curso + por revisar, programados, revisados
    assert.equal(botonConteo(inicio.conteos, JOSE, AHORA).tipo, 'continuar');
});

test('conteo en curso: líneas, observación obligatoria y cierre por el operador', async () => {
    const db = await nueva();
    const { conteo, lineas } = await repo.obtenerConteo(db, 2);
    assert.equal(lineas.length, 5);
    const linea = (producto, contado, observacion) => ({ conteoId: 2, productoId: producto, contado, observacion });

    mal(await repo.guardarLinea(db, linea(AUDIFONOS, 12), JOSE, AHORA), 'Falta la observación', 'Explica la diferencia: la discrepancia supera el 20 %.');
    mal(await repo.guardarLinea(db, linea(AUDIFONOS, -1, 'x'), JOSE, AHORA), 'Campos incompletos.');
    mal(await repo.guardarLinea(db, linea(CEREAL, 5, 'x'), JOSE, AHORA), 'Producto fuera del conteo', 'Este producto no está incluido en el conteo de hoy.');
    mal(await repo.guardarLinea(db, linea(AUDIFONOS, 20), CARLOS, AHORA), 'Acción no permitida'); // solo el responsable (RN-51)
    mal(await repo.guardarLinea(db, linea(AUDIFONOS, 20), JOSE, conteo.fin), 'Acción no permitida'); // ya venció
    bien(await repo.guardarLinea(db, linea(AUDIFONOS, 12, 'Se dañaron en la bodega.'), JOSE, AHORA));
    bien(await repo.guardarLinea(db, linea(AUDIFONOS, 19), JOSE, AHORA)); // corregir un conteo: 5 % y sin nota
    assert.equal((await uno(db, 'SELECT observacion FROM lineas WHERE conteoId = 2 AND productoId = ?', [AUDIFONOS])).observacion, null);

    mal(await repo.finalizarConteo(db, 2, CARLOS, AHORA), 'Acción no permitida');
    bien(await repo.finalizarConteo(db, 2, JOSE, AHORA));
    const c = (await repo.obtenerConteo(db, 2)).conteo;
    assert.deepEqual([c.estado, c.cierre, c.finalizadoEn], ['Por revisar', 'operador', AHORA]);
    mal(await repo.finalizarConteo(db, 2, JOSE, AHORA), 'Acción no permitida');
});

test('se agota el tiempo: lo no contado queda en 0 y no se puede aprobar un conteo vacío', async () => {
    const db = await nueva();
    assert.equal(await repo.sincronizar(db, AHORA + MIN), 0);
    const { conteo } = await repo.obtenerConteo(db, 2);
    assert.equal(await repo.sincronizar(db, conteo.fin + MIN), 1);
    const r = await repo.obtenerConteo(db, 2);
    assert.deepEqual([r.conteo.estado, r.conteo.cierre, r.conteo.finalizadoEn], ['Por revisar', 'tiempo', conteo.fin]);
    const audifonos = r.lineas.find((l) => l.productoId === AUDIFONOS);
    assert.deepEqual([audifonos.contado, audifonos.automatico], [0, 1]);

    // RN-54: el conteo de A de la semana pasada ya está revisado; el siguiente de A sin empezar se cierra en 0
    bien(await repo.programarConteo(db, { bodegaId: A, responsableId: JOSE, inicio: en(0, 13), fin: en(0, 14), alcance: 'seleccion', seleccion: [MONITOR], ciego: false }, AHORA + MIN));
    assert.equal(await repo.sincronizar(db, en(0, 15)), 1);
    const vacio = (await repo.listarConteos(db)).find((c) => c.inicio === en(0, 13));
    assert.equal(vacio.estado, 'Por revisar');
    mal(await repo.aprobarAjuste(db, vacio.id, ADMIN, en(0, 15)), 'Hay un conteo anterior sin revisar', 'Revisa primero el conteo de Bodega A del Dic 10.');
    bien(await repo.aprobarAjuste(db, 2, ADMIN, en(0, 15))); // el anterior sí
    mal(await repo.aprobarAjuste(db, vacio.id, ADMIN, en(0, 15)), 'Conteo sin productos contados', 'Nadie contó ningún producto. Solicita un reconteo.');
    // Audífonos se contó en 0 por tiempo y, aun así, ese ajuste ya cambió el stock: es lo que dice la regla
    assert.equal((await repo.obtenerProducto(db, AUDIFONOS)).stock, 0);
});

test('aprobar ajuste y pedir reconteo', async () => {
    const db = await nueva();
    mal(await repo.aprobarAjuste(db, 6, ADMIN, AHORA), 'Acción no permitida'); // ya revisado
    mal(await repo.pedirReconteo(db, 4, [], 'x', AHORA), 'Selecciona al menos un producto');
    mal(await repo.pedirReconteo(db, 4, [CHOMPA], '  ', AHORA), 'Falta el motivo');

    bien(await repo.pedirReconteo(db, 4, [CHOMPA], 'Verificar la devolución', AHORA));
    let r = await repo.obtenerConteo(db, 4);
    assert.deepEqual([r.conteo.estado, r.conteo.reabiertoDesde, r.conteo.reabiertoHasta], ['En curso', AHORA, AHORA + 6 * 60 * MIN]);
    const chompa = r.lineas.find((l) => l.productoId === CHOMPA);
    assert.deepEqual([chompa.contado, chompa.previo, chompa.marcado], [null, 35, 1]);
    const lista = (await repo.listarConteos(db)).find((c) => c.id === 4);
    assert.deepEqual(lista.avance, { hechos: 0, total: 1 });
    mal(await repo.guardarLinea(db, { conteoId: 4, productoId: CAMISETA, contado: 70 }, MARIA, AHORA), 'Producto fuera del conteo'); // no está marcado
    mal(await repo.programarConteo(db, { bodegaId: B, responsableId: MARIA, inicio: en(0, 11), fin: en(0, 12), alcance: 'toda' }, AHORA), 'Bodega ocupada');

    // si no recuenta y se acaba el tiempo, vuelve su valor anterior, no 0 (también se cierra el conteo en curso de A)
    assert.equal(await repo.sincronizar(db, AHORA + 7 * 60 * MIN), 2);
    r = await repo.obtenerConteo(db, 4);
    const igual = r.lineas.find((l) => l.productoId === CHOMPA);
    assert.deepEqual([r.conteo.estado, igual.contado, igual.automatico, igual.marcado, igual.previo], ['Por revisar', 35, 0, 0, null]);

    // segundo intento: ahora sí recuenta
    bien(await repo.pedirReconteo(db, 4, [CHOMPA], 'Otra vez', AHORA + 8 * 60 * MIN));
    bien(await repo.guardarLinea(db, { conteoId: 4, productoId: CHOMPA, contado: 33, observacion: 'Se devolvieron 2.' }, MARIA, AHORA + 8 * 60 * MIN));
    bien(await repo.finalizarConteo(db, 4, MARIA, AHORA + 8 * 60 * MIN));
    bien(await repo.aprobarAjuste(db, 4, ADMIN, AHORA + 9 * 60 * MIN));
    assert.deepEqual((await repo.listarProductos(db, { bodegaId: B })).map((p) => [p.nombre, p.stock]).sort(),
        [['Camiseta algodón', 72], ['Chompa polar', 33], ['Medias (paquete x3)', 30], ['Pantalón jean', 45]]);
    const c = await uno(db, 'SELECT estado, aprobadoPor FROM conteos WHERE id = 4');
    assert.deepEqual([c.estado, c.aprobadoPor], ['Revisado', ADMIN]);
});

test('programar, editar, cancelar e iniciar un conteo', async () => {
    const db = await nueva();
    const base = { bodegaId: C, responsableId: JUAN, inicio: en(0, 9), fin: en(0, 15), alcance: 'toda', ciego: true };
    mal(await repo.programarConteo(db, { ...base, responsableId: null }, AHORA), 'Campos incompletos');
    mal(await repo.programarConteo(db, { ...base, inicio: en(-1, 9), fin: en(-1, 15) }, AHORA), 'Fecha no válida');
    mal(await repo.programarConteo(db, { ...base, fin: en(0, 18) }, AHORA), 'Horario no válido');
    mal(await repo.programarConteo(db, { ...base, inicio: en(0, 7), fin: en(0, 9, 30) }, AHORA), 'Horario no válido', 'La hora de fin ya pasó. Elige una hora posterior a la actual.');
    mal(await repo.programarConteo(db, { ...base, alcance: 'seleccion', seleccion: [] }, AHORA), 'Sin productos');
    mal(await repo.programarConteo(db, { ...base, responsableId: JOSE, inicio: en(0, 13) }, AHORA), 'Responsable no válido'); // Jose es de la bodega A
    mal(await repo.programarConteo(db, { bodegaId: A, responsableId: CARLOS, inicio: en(7, 10), fin: en(7, 12), alcance: 'toda' }, AHORA), 'Bodega ocupada'); // el de la próxima semana

    assert.deepEqual(await repo.contarAlcance(db, base), { productos: 6, estantes: 6 });
    const hecho = await repo.programarConteo(db, base, AHORA);
    bien(hecho);
    assert.equal(hecho.productos, 6);
    const nuevo = (await repo.listarConteos(db)).find((c) => c.id === hecho.id);
    assert.deepEqual([nuevo.estado, nuevo.resumen.total, nuevo.resumen.contados], ['Programado', 6, 0]);

    // RN-48: se puede editar mientras no empiece (aquí, solo una categoría) y se reconstruyen las líneas
    bien(await repo.programarConteo(db, { ...base, alcance: 'categoria', categoria: 'Alimentos' }, AHORA, hecho.id));
    assert.equal((await uno(db, 'SELECT COUNT(*) AS n FROM lineas WHERE conteoId = ?', [hecho.id])).n, 6);

    // RN-47: al empezar se toma el stock de ese momento, se quitan los inactivos y se suman los nuevos
    await repo.cambiarActivoProducto(db, 14, false); // Carne de res
    bien(await repo.guardarProducto(db, { nombre: 'Leche', barras: '7861234599990', categoria: 'Alimentos', bodegaId: C, minimo: 5, stock: 7 }, ADMIN, AHORA));
    mal(await repo.iniciarConteo(db, hecho.id, JOSE, AHORA), 'Acción no permitida');
    mal(await repo.iniciarConteo(db, hecho.id, JUAN, en(0, 8)), 'Aún no empieza', 'El conteo empieza a las 9:00 AM.');
    mal(await repo.cancelarConteo(db, hecho.id, en(0, 9, 1)), 'Acción no permitida'); // ya llegó su hora
    bien(await repo.iniciarConteo(db, hecho.id, JUAN, AHORA));
    const r = await repo.obtenerConteo(db, hecho.id);
    assert.equal(r.conteo.estado, 'En curso');
    assert.equal(r.lineas.length, 6); // 6 − Carne de res + Leche
    assert.ok(r.lineas.some((l) => l.nombre === 'Leche' && l.sistema === 7));
    assert.ok(!r.lineas.some((l) => l.productoId === 14));
    mal(await repo.cambiarActivoProducto(db, CEREAL, false), 'No se puede desactivar', 'El producto está en un conteo en curso.');

    // conteo ciego: el mapa no muestra lo contado hasta que cierre (RN-52)
    bien(await repo.guardarLinea(db, { conteoId: hecho.id, productoId: CEREAL, contado: 1 }, JUAN, AHORA)); // sin nota aunque sea 92 %
    const visto = (oculto) => repo.datosMapa(db, C, oculto).then((m) => m.productos.find((p) => p.id === CEREAL).linea.contado);
    assert.equal(await visto(true), 12); // la línea del conteo anterior
    assert.equal(await visto(false), 1);

    // otro conteo programado se puede cancelar antes de su hora
    const otro = await repo.programarConteo(db, { bodegaId: D, responsableId: 6, inicio: en(2, 9), fin: en(2, 11), alcance: 'toda' }, AHORA);
    mal(otro, 'Responsable no válido'); // Ana está inactiva
    const b = await repo.programarConteo(db, { bodegaId: A, responsableId: CARLOS, inicio: en(3, 9), fin: en(3, 11), alcance: 'categoria', categoria: 'Electrónica' }, AHORA);
    bien(b);
    bien(await repo.cancelarConteo(db, b.id, AHORA));
    assert.equal(await uno(db, 'SELECT id FROM conteos WHERE id = ?', [b.id]), null);
    assert.equal((await uno(db, 'SELECT COUNT(*) AS n FROM lineas WHERE conteoId = ?', [b.id])).n, 0);
});

test('reportes de defecto: crear, aprobar con baja y rechazar', async () => {
    const db = await nueva();
    const r = { productoId: BOLIGRAFOS, tipo: 'Dañado', unidades: 2, descripcion: 'Cajas rotas', foto: 'file:///foto.jpg', usuarioId: JOSE };
    mal(await repo.crearReporte(db, { ...r, descripcion: '' }, AHORA), 'Campos incompletos.');
    mal(await repo.crearReporte(db, { ...r, foto: null }, AHORA), 'Falta la evidencia.');
    mal(await repo.crearReporte(db, { ...r, unidades: 0 }, AHORA), 'Unidades no válidas');
    mal(await repo.crearReporte(db, { ...r, unidades: 99 }, AHORA), 'Unidades de más');
    const nuevo = await repo.crearReporte(db, { ...r, latitud: -0.95, longitud: -80.7 }, AHORA);
    bien(nuevo);
    assert.equal(nuevo.codigo, 'REP-003');
    const propios = await repo.listarReportes(db, { usuarioId: JOSE });
    assert.deepEqual(propios.map((x) => x.codigo), ['REP-003', 'REP-002', 'REP-001']);
    assert.equal(propios[0].latitud, -0.95);

    bien(await repo.aprobarReporte(db, nuevo.id, ADMIN, AHORA));
    assert.equal((await repo.obtenerProducto(db, BOLIGRAFOS)).stock, 46);
    mal(await repo.aprobarReporte(db, nuevo.id, ADMIN, AHORA), 'Acción no permitida');

    // RN-56: el Monitor está en un conteo en curso
    const monitor = await repo.crearReporte(db, { ...r, productoId: MONITOR, unidades: 1 }, AHORA);
    mal(await repo.aprobarReporte(db, monitor.id, ADMIN, AHORA), 'Producto en conteo');
    mal(await repo.rechazarReporte(db, monitor.id, ' ', ADMIN, AHORA), 'Falta el motivo');
    bien(await repo.rechazarReporte(db, monitor.id, 'La foto no se ve.', ADMIN, AHORA));
    assert.equal((await repo.obtenerReporte(db, monitor.id)).motivo, 'La foto no se ve.');

    // el reporte del cereal (REP-002) baja 3 unidades
    bien(await repo.aprobarReporte(db, 2, ADMIN, AHORA));
    assert.equal((await repo.obtenerProducto(db, CEREAL)).stock, 9);

    // reporte hecho desde un conteo ciego: sin tope al enviarlo, se valida al aprobar
    const ciego = await repo.crearReporte(db, { ...r, unidades: 500, sinTope: true }, AHORA);
    bien(ciego);
    mal(await repo.aprobarReporte(db, ciego.id, ADMIN, AHORA), 'Stock insuficiente');
    await repo.rechazarReporte(db, ciego.id, 'Cantidad imposible.', ADMIN, AHORA);

    // sin stock no se reporta
    await repo.crearReporte(db, { ...r, unidades: 46 }, AHORA).then((x) => repo.aprobarReporte(db, x.id, ADMIN, AHORA));
    mal(await repo.crearReporte(db, r, AHORA), 'Sin stock');
});

test('catálogo: productos, escáner y ubicaciones', async () => {
    const db = await nueva();
    const p = { nombre: 'Lápiz', barras: '7861234500064', categoria: 'Suministros', bodegaId: D, minimo: 3 };
    mal(await repo.guardarProducto(db, { ...p, nombre: '' }, ADMIN, AHORA), 'Campos incompletos');
    mal(await repo.guardarProducto(db, { ...p, barras: '123' }, ADMIN, AHORA), 'Código no válido', 'El código de barras debe tener 13 dígitos.');
    mal(await repo.guardarProducto(db, p, ADMIN, AHORA), 'Código duplicado', 'Ya existe un producto con ese código de barras.'); // es el del Mouse
    mal(await repo.guardarProducto(db, { ...p, barras: '7861234500071', ubicacion: 'P9-E01-N1' }, ADMIN, AHORA), 'Ubicación no válida');
    const nuevo = await repo.guardarProducto(db, { ...p, barras: '7861234500071', ubicacion: 'P1-E03-N2' }, ADMIN, AHORA);
    bien(nuevo);
    assert.equal((await repo.obtenerProducto(db, nuevo.id)).codigo, 'PRD-055');

    // editar: el stock no se toca; cambiar de ubicación deja historial
    bien(await repo.guardarProducto(db, { id: nuevo.id, ...p, barras: '7861234500071', ubicacion: 'P2-E01-N1', stock: 999 }, ADMIN, AHORA));
    const e = await repo.obtenerProducto(db, nuevo.id);
    assert.deepEqual([e.stock, e.ubicacion], [0, 'P2-E01-N1']);
    assert.equal((await uno(db, 'SELECT COUNT(*) AS n FROM asignaciones WHERE productoId = ?', [nuevo.id])).n, 2);

    // escáner del operador de la bodega A
    const jose = (await repo.iniciarSesion(db, 'estudiante@uleam.edu.ec', '123456')).usuario;
    mal(await repo.validarEscaneo(db, '0000000000000', jose), 'Código no registrado', 'Pide al administrador que registre el producto en el catálogo.');
    mal(await repo.validarEscaneo(db, '7861234500071', jose), 'Producto de otra bodega', 'Este producto pertenece a Oficina D.');
    await repo.cambiarActivoProducto(db, MOUSE, false).then((x) => assert.equal(x.titulo, 'No se puede desactivar')); // está en el conteo en curso
    await repo.cambiarActivoProducto(db, 12, false); // Mouse pad
    mal(await repo.validarEscaneo(db, (await repo.obtenerProducto(db, 12)).barras, jose), 'Producto inactivo', 'Este producto fue desactivado por el administrador.');
    const ok = await repo.validarEscaneo(db, '7861234500064', jose);
    bien(ok);
    assert.equal(ok.producto.id, MOUSE);

    mal(await repo.asignarUbicacion(db, { productoId: MOUSE, ubicacion: 'P2-E03-N1', usuarioId: JOSE }, AHORA), 'Sin cambios', 'El producto ya está en esa ubicación.');
    mal(await repo.asignarUbicacion(db, { productoId: MOUSE, ubicacion: 'P5-E01-N1', usuarioId: JOSE }, AHORA), 'Ubicación no válida');
    bien(await repo.asignarUbicacion(db, { productoId: MOUSE, ubicacion: 'P3-E02-N1', usuarioId: JOSE }, AHORA));
    assert.equal((await repo.obtenerProducto(db, MOUSE)).ubicacion, 'P3-E02-N1');
    assert.equal((await repo.datosPanel(db)).actividad[0].texto, 'Jose David Pacheco asignó P3-E02-N1 a Mouse inalámbrico');

    // buscador: sin acentos ni mayúsculas
    assert.deepEqual((await repo.listarProductos(db, { texto: 'LAPIZ' })).map((x) => x.nombre), ['Lápiz']);
});

test('usuarios y bodegas', async () => {
    const db = await nueva();
    const u = { nombre: 'Pedro Gil', correo: 'pgil@uleam.edu.ec', clave: 'abc123', rol: 'Operador', bodegaId: B };
    mal(await repo.guardarUsuario(db, { ...u, nombre: '' }), 'Campos incompletos');
    mal(await repo.guardarUsuario(db, { ...u, correo: 'pgil@gmail.com' }), 'Correo no válido');
    mal(await repo.guardarUsuario(db, { ...u, correo: 'MGARCIA@uleam.edu.ec' }), 'Correo duplicado');
    mal(await repo.guardarUsuario(db, { ...u, clave: '123' }), 'Contraseña corta');
    const nuevo = await repo.guardarUsuario(db, u);
    bien(nuevo);
    bien(await repo.guardarUsuario(db, { ...u, id: nuevo.id, clave: '' })); // editar sin tocar la clave
    assert.equal((await repo.iniciarSesion(db, 'pgil@uleam.edu.ec', 'abc123')).ok, true);

    // RN-50 y administrador único
    mal(await repo.cambiarActivoUsuario(db, JOSE, false, ADMIN), 'Conteo asignado', 'Reasigna su conteo antes de desactivarlo.');
    mal(await repo.guardarUsuario(db, { ...u, id: JOSE, nombre: 'Jose', correo: 'estudiante@uleam.edu.ec', bodegaId: B }), 'Conteo asignado', 'Reasigna sus conteos antes de cambiar su rol o su bodega.');
    mal(await repo.cambiarActivoUsuario(db, ADMIN, false, ADMIN), 'Acción no permitida', 'No puedes desactivarte a ti mismo. Siempre debe quedar un administrador activo.');
    bien(await repo.cambiarActivoUsuario(db, nuevo.id, false, ADMIN));
    assert.equal((await repo.iniciarSesion(db, 'pgil@uleam.edu.ec', 'abc123')).titulo, 'Usuario inactivo');
    bien(await repo.cambiarActivoUsuario(db, 6, true, ADMIN)); // reactivar a Ana

    // bodegas: no se quitan ubicaciones con productos (RN-45)
    const a = await repo.obtenerBodega(db, A);
    const datos = { id: A, nombre: a.nombre, categoria: a.categoria, jefeId: a.jefeId, pasillos: 3, estantes: a.estantes, niveles: a.niveles };
    const r = await repo.guardarBodega(db, datos);
    assert.equal(r.titulo, 'Ubicaciones en uso');
    assert.match(r.mensaje, /^Hay \d+ productos en ubicaciones que se eliminarían\. Reubícalos primero con el Escáner\.$/);
    bien(await repo.guardarBodega(db, { ...datos, pasillos: 5 }));
    mal(await repo.guardarBodega(db, { ...datos, nombre: 'almacén c' }), 'Nombre duplicado');
    mal(await repo.guardarBodega(db, { ...datos, niveles: 9 }), 'Distribución no válida');
    const nueva2 = await repo.guardarBodega(db, { nombre: 'Bodega E', categoria: 'Herramientas', pasillos: 2, estantes: 3, niveles: 2 });
    bien(nueva2);
    assert.equal((await repo.totalesAdmin(db)).bodegas, 5);
});

test('mapa de la bodega A según la guía', async () => {
    const db = await nueva();
    const { mapa } = await repo.datosMapa(db, A, false);
    assert.equal(mapa.resumen.total, 24);
    assert.equal(mapa.estantes['P4-E06'].estado, 'Vacio');
    assert.equal(mapa.estantes['P2-E03'].estado, 'Critica'); // Mouse (24 %) y Mouse pad
    assert.equal(mapa.estantes['P1-E01'].estado, 'Media'); // Monitor 15 %
    assert.equal(mapa.estantes['P3-E01'].estado, 'SinContar'); // Audífonos sin contar
    assert.equal(mapa.estantes['P1-E02'].estado, 'SinNovedad');
});

test('comandos a la vez: van en fila y ninguno se pisa', async () => {
    const db = await nueva();
    const fin = (await repo.obtenerConteo(db, 2)).conteo.fin + MIN;
    // sin la cola, la segunda transacción falla con "cannot start a transaction within a transaction"
    const r = await Promise.all([
        repo.sincronizar(db, fin),
        repo.sincronizar(db, fin),
        repo.guardarLinea(db, { conteoId: 2, productoId: AUDIFONOS, contado: 18 }, JOSE, AHORA + MIN),
        repo.asignarUbicacion(db, { productoId: MOUSE, ubicacion: 'P2-E05-N2', usuarioId: JOSE }, AHORA + MIN),
    ]);
    assert.deepEqual([r[0], r[1]], [1, 0]); // el primero cierra el conteo, el segundo ya no encuentra nada
    mal(r[2], 'Acción no permitida'); // cuando le toca, el conteo ya está cerrado
    bien(r[3]);
});
