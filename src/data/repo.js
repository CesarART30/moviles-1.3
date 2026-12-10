// Todas las consultas y comandos de Inventrex sobre SQLite. Cada función recibe la conexión (`db`)
// y devuelve datos simples; los comandos devuelven { ok: true, ... } o { ok: false, titulo, mensaje }
// con el texto exacto de la alerta que debe ver el usuario.
import {
    armarMapa, codigoProducto, codigoReporte, correoInstitucional, esBarras, esReconteo, exigeObservacion, fechaCorta, hasta,
    hora12, inicioDelDia, leerUbicacion, norm, resumen, ubicacionExiste, validarProgramacion, ventanaReconteo, codigoEstante,
} from '../logica/inventario.js';
import { restablecer } from './esquema.js';

const una = (db, sql, p = []) => db.getFirstAsync(sql, p);
const todas = (db, sql, p = []) => db.getAllAsync(sql, p);
const run = (db, sql, p = []) => db.runAsync(sql, p);
const falla = (titulo, mensaje) => ({ ok: false, titulo, mensaje });
const ok = (extra = {}) => ({ ok: true, ...extra });
const evento = (db, texto, ahora) => run(db, 'INSERT INTO actividad (texto, creadoEn) VALUES (?, ?)', [texto, ahora]);
const marcas = (n) => Array(n).fill('?').join(', ');
// Los comandos (todo lo que escribe) se ejecutan de uno en uno sobre la conexión: dos transacciones a la vez fallan con
// "cannot start a transaction within a transaction", y una escritura suelta en medio de otra transacción se anularía con ella.
const colas = new WeakMap();
const enFila = (db, tarea) => {
    const siguiente = (colas.get(db) ?? Promise.resolve()).then(tarea);
    colas.set(db, siguiente.catch(() => {}));
    return siguiente;
};
const comando = (fn) => (db, ...args) => enFila(db, () => fn(db, ...args));
// Varias sentencias que deben quedar juntas o no quedar
const transaccion = (fn) => comando(async (db, ...args) => {
    let resultado;
    await db.withTransactionAsync(async () => { resultado = await fn(db, ...args); });
    return resultado;
});
export const restablecerEjemplo = (db, ahora) => enFila(db, () => restablecer(db, ahora));

// ---------- Sesión y usuarios ----------
export async function iniciarSesion(db, correo, clave) {
    if (!correo?.trim() || !clave?.trim()) return falla('Datos incompletos', 'Por favor ingresa correo y contraseña.');
    const u = await una(db, 'SELECT * FROM usuarios WHERE correo = ? AND clave = ?', [correo.trim(), clave]);
    if (!u) return falla('Credenciales incorrectas', 'El correo o la contraseña son incorrectos.');
    if (!u.activo) return falla('Usuario inactivo', 'Comunícate con el administrador.');
    const { clave: _oculta, ...usuario } = u;
    const b = u.bodegaId ? await una(db, 'SELECT nombre FROM bodegas WHERE id = ?', [u.bodegaId]) : null;
    return ok({ usuario: { ...usuario, bodega: b?.nombre ?? null } });
}

const SELECT_USUARIO = 'SELECT u.id, u.nombre, u.correo, u.rol, u.bodegaId, u.activo, b.nombre AS bodega FROM usuarios u LEFT JOIN bodegas b ON b.id = u.bodegaId';
export const listarUsuarios = (db) => todas(db, `${SELECT_USUARIO} ORDER BY u.id`);
export const obtenerUsuario = (db, id) => una(db, `${SELECT_USUARIO} WHERE u.id = ?`, [id]);

const conteosAbiertos = async (db, id) =>
    (await una(db, `SELECT COUNT(*) AS n FROM conteos WHERE responsableId = ? AND estado IN ('Programado', 'En curso')`, [id])).n;
const hayOtroAdmin = async (db, id) =>
    (await una(db, `SELECT COUNT(*) AS n FROM usuarios WHERE rol = 'Administrador' AND activo = 1 AND id <> ?`, [id])).n > 0;

export const guardarUsuario = comando(async (db, d) => {
    const nombre = d.nombre?.trim();
    const correo = d.correo?.trim();
    if (!nombre || !correo || !d.rol || (d.rol === 'Operador' && !d.bodegaId) || (!d.id && !d.clave)) {
        return falla('Campos incompletos', 'Completa nombre, correo, rol, bodega y contraseña temporal.');
    }
    if (!correoInstitucional(correo)) return falla('Correo no válido', 'Usa un correo que termine en @uleam.edu.ec.');
    if (await una(db, 'SELECT id FROM usuarios WHERE correo = ? AND id <> ?', [correo, d.id ?? 0])) {
        return falla('Correo duplicado', 'Ya existe un usuario con ese correo.');
    }
    if (d.clave && d.clave.length < 6) return falla('Contraseña corta', 'La contraseña debe tener al menos 6 caracteres.');
    const bodegaId = d.rol === 'Operador' ? d.bodegaId : null;
    if (!d.id) {
        const r = await run(db, 'INSERT INTO usuarios (nombre, correo, clave, rol, bodegaId) VALUES (?, ?, ?, ?, ?)', [nombre, correo, d.clave, d.rol, bodegaId]);
        return ok({ id: r.lastInsertRowId });
    }
    const antes = await una(db, 'SELECT * FROM usuarios WHERE id = ?', [d.id]);
    if ((antes.rol !== d.rol || antes.bodegaId !== bodegaId) && (await conteosAbiertos(db, d.id))) { // RN-50
        return falla('Conteo asignado', 'Reasigna sus conteos antes de cambiar su rol o su bodega.');
    }
    if (antes.rol === 'Administrador' && d.rol !== 'Administrador' && antes.activo && !(await hayOtroAdmin(db, d.id))) {
        return falla('Acción no permitida', 'Siempre debe quedar un administrador activo.');
    }
    await run(db, 'UPDATE usuarios SET nombre = ?, correo = ?, rol = ?, bodegaId = ?, clave = COALESCE(?, clave) WHERE id = ?', [nombre, correo, d.rol, bodegaId, d.clave || null, d.id]);
    return ok({ id: d.id });
});

export const cambiarActivoUsuario = comando(async (db, id, activo, yoId) => {
    if (!activo) {
        const u = await una(db, 'SELECT rol FROM usuarios WHERE id = ?', [id]);
        if (id === yoId || (u.rol === 'Administrador' && !(await hayOtroAdmin(db, id)))) {
            return falla('Acción no permitida', 'No puedes desactivarte a ti mismo. Siempre debe quedar un administrador activo.');
        }
        if (await conteosAbiertos(db, id)) return falla('Conteo asignado', 'Reasigna su conteo antes de desactivarlo.');
    }
    await run(db, 'UPDATE usuarios SET activo = ? WHERE id = ?', [activo ? 1 : 0, id]);
    return ok();
});

// ---------- Bodegas ----------
export const listarBodegas = (db) =>
    todas(db, 'SELECT b.*, u.nombre AS jefe FROM bodegas b LEFT JOIN usuarios u ON u.id = b.jefeId ORDER BY b.id');
export const obtenerBodega = (db, id) => una(db, 'SELECT b.*, u.nombre AS jefe FROM bodegas b LEFT JOIN usuarios u ON u.id = b.jefeId WHERE b.id = ?', [id]);

export const guardarBodega = comando(async (db, d) => {
    const nombre = d.nombre?.trim();
    if (!nombre || !d.categoria) return falla('Campos incompletos', 'Completa el nombre y la categoría.');
    if (await una(db, 'SELECT id FROM bodegas WHERE nombre = ? AND id <> ?', [nombre, d.id ?? 0])) {
        return falla('Nombre duplicado', 'Ya existe una bodega con ese nombre.');
    }
    const dentro = (v, max) => Number.isInteger(v) && v >= 1 && v <= max;
    if (!dentro(d.pasillos, 8) || !dentro(d.estantes, 10) || !dentro(d.niveles, 5)) {
        return falla('Distribución no válida', 'Usa de 1 a 8 pasillos, de 1 a 10 estantes y de 1 a 5 niveles.');
    }
    const valores = [nombre, d.categoria, d.jefeId ?? null, d.pasillos, d.estantes, d.niveles];
    if (!d.id) {
        const r = await run(db, 'INSERT INTO bodegas (nombre, categoria, jefeId, pasillos, estantes, niveles) VALUES (?, ?, ?, ?, ?, ?)', valores);
        return ok({ id: r.lastInsertRowId });
    }
    // RN-45: no se quitan ubicaciones que tienen productos
    const ubicados = await todas(db, 'SELECT ubicacion FROM productos WHERE bodegaId = ? AND ubicacion IS NOT NULL', [d.id]);
    const enUso = ubicados.filter((p) => !ubicacionExiste(leerUbicacion(p.ubicacion), d)).length;
    if (enUso) {
        return falla('Ubicaciones en uso', enUso === 1
            ? 'Hay 1 producto en una ubicación que se eliminaría. Reubícalo primero con el Escáner.'
            : `Hay ${enUso} productos en ubicaciones que se eliminarían. Reubícalos primero con el Escáner.`);
    }
    await run(db, 'UPDATE bodegas SET nombre = ?, categoria = ?, jefeId = ?, pasillos = ?, estantes = ?, niveles = ? WHERE id = ?', [...valores, d.id]);
    return ok({ id: d.id });
});

// ---------- Productos ----------
const SELECT_PRODUCTO = 'SELECT p.*, b.nombre AS bodega FROM productos p JOIN bodegas b ON b.id = p.bodegaId';
export const obtenerProducto = (db, id) => una(db, `${SELECT_PRODUCTO} WHERE p.id = ?`, [id]);
export const buscarPorBarras = (db, barras) => una(db, `${SELECT_PRODUCTO} WHERE p.barras = ?`, [barras]);

export async function listarProductos(db, { texto = '', bodegaId = null, soloActivos = false } = {}) {
    const filas = await todas(db, `${SELECT_PRODUCTO} ${soloActivos ? 'WHERE p.activo = 1' : ''}`);
    const t = norm(texto);
    return filas
        .filter((p) => (!bodegaId || p.bodegaId === bodegaId) && (!t || norm(`${p.nombre} ${p.codigo} ${p.barras}`).includes(t)))
        .sort((a, b) => b.activo - a.activo || norm(a.nombre).localeCompare(norm(b.nombre)));
}

async function registrarAsignacion(db, productoId, desde, hastaUbi, usuarioId, ahora) {
    await run(db, 'INSERT INTO asignaciones (productoId, desde, hasta, usuarioId, creadoEn) VALUES (?, ?, ?, ?, ?)', [productoId, desde, hastaUbi, usuarioId, ahora]);
}

// El formulario de producto muestra el código que va a recibir (correlativo, RN-13)
export const proximoCodigo = async (db) =>
    codigoProducto((await una(db, `SELECT COALESCE(MAX(CAST(SUBSTR(codigo, 5) AS INTEGER)), 0) + 1 AS n FROM productos`)).n);

export const guardarProducto = comando(async (db, d, usuarioId, ahora) => {
    const nombre = d.nombre?.trim();
    if (!nombre || !d.barras || !d.categoria || !d.bodegaId) return falla('Campos incompletos', 'Completa nombre, código de barras, categoría y bodega.');
    if (!esBarras(d.barras)) return falla('Código no válido', 'El código de barras debe tener 13 dígitos.');
    if (await una(db, 'SELECT id FROM productos WHERE barras = ? AND id <> ?', [d.barras, d.id ?? 0])) {
        return falla('Código duplicado', 'Ya existe un producto con ese código de barras.');
    }
    const ubicacion = d.ubicacion || null;
    const bodega = await obtenerBodega(db, d.bodegaId);
    if (ubicacion && !ubicacionExiste(leerUbicacion(ubicacion), bodega)) return falla('Ubicación no válida', 'La bodega no tiene esa ubicación.');
    if (d.id) {
        // RN-41 y RN-63: aquí no cambian ni el stock ni la bodega
        const antes = await una(db, 'SELECT ubicacion FROM productos WHERE id = ?', [d.id]);
        await run(db, 'UPDATE productos SET nombre = ?, barras = ?, categoria = ?, ubicacion = ?, minimo = ? WHERE id = ?', [nombre, d.barras, d.categoria, ubicacion, d.minimo ?? 0, d.id]);
        if (ubicacion && antes.ubicacion !== ubicacion) await registrarAsignacion(db, d.id, antes.ubicacion, ubicacion, usuarioId, ahora);
        return ok({ id: d.id });
    }
    const r = await run(db, 'INSERT INTO productos (codigo, barras, nombre, categoria, bodegaId, ubicacion, stock, minimo) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
        [await proximoCodigo(db), d.barras, nombre, d.categoria, d.bodegaId, ubicacion, Math.max(0, d.stock ?? 0), d.minimo ?? 0]);
    if (ubicacion) await registrarAsignacion(db, r.lastInsertRowId, null, ubicacion, usuarioId, ahora);
    return ok({ id: r.lastInsertRowId });
});

export const cambiarActivoProducto = comando(async (db, id, activo) => {
    if (!activo) { // RN-43
        const enCurso = await una(db, `SELECT 1 AS x FROM lineas l JOIN conteos c ON c.id = l.conteoId WHERE l.productoId = ? AND c.estado = 'En curso'`, [id]);
        if (enCurso) return falla('No se puede desactivar', 'El producto está en un conteo en curso.');
    }
    await run(db, 'UPDATE productos SET activo = ? WHERE id = ?', [activo ? 1 : 0, id]);
    return ok();
});

// RN-28: el escáner solo asigna productos registrados, de la bodega del operador y activos
export async function validarEscaneo(db, barras, usuario) {
    const p = await buscarPorBarras(db, barras);
    if (!p) return falla('Código no registrado', 'Pide al administrador que registre el producto en el catálogo.');
    if (p.bodegaId !== usuario.bodegaId) return falla('Producto de otra bodega', `Este producto pertenece a ${p.bodega}.`);
    if (!p.activo) return falla('Producto inactivo', 'Este producto fue desactivado por el administrador.');
    return ok({ producto: p });
}

export const asignarUbicacion = transaccion(async (db, { productoId, ubicacion, usuarioId }, ahora) => {
    const p = await obtenerProducto(db, productoId);
    const bodega = await obtenerBodega(db, p.bodegaId);
    if (!ubicacionExiste(leerUbicacion(ubicacion), bodega)) return falla('Ubicación no válida', 'La bodega no tiene esa ubicación.');
    if (p.ubicacion === ubicacion) return falla('Sin cambios', 'El producto ya está en esa ubicación.'); // RN-30
    await run(db, 'UPDATE productos SET ubicacion = ? WHERE id = ?', [ubicacion, productoId]);
    await registrarAsignacion(db, productoId, p.ubicacion, ubicacion, usuarioId, ahora);
    const u = await una(db, 'SELECT nombre FROM usuarios WHERE id = ?', [usuarioId]);
    await evento(db, `${u.nombre} asignó ${ubicacion} a ${p.nombre}`, ahora);
    return ok({ producto: p, desde: p.ubicacion });
});

// Las 3 asignaciones más recientes del usuario (pie de la hoja del escáner)
export const ultimasAsignaciones = (db, usuarioId) => todas(db,
    `SELECT a.creadoEn, a.desde, a.hasta, p.nombre FROM asignaciones a JOIN productos p ON p.id = a.productoId
     WHERE a.usuarioId = ? ORDER BY a.creadoEn DESC, a.id DESC LIMIT 3`, [usuarioId]);

// ---------- Conteos ----------
const SELECT_CONTEO = `SELECT c.*, b.nombre AS bodega, b.categoria AS categoriaBodega, b.pasillos, b.estantes, b.niveles, u.nombre AS responsable
    FROM conteos c JOIN bodegas b ON b.id = c.bodegaId JOIN usuarios u ON u.id = c.responsableId`;

// ponytail: trae todas las líneas y agrupa en JS; alcanza para cientos de productos, con más se agrupa en SQL
export async function listarConteos(db) {
    const conteos = await todas(db, `${SELECT_CONTEO} ORDER BY c.inicio DESC, c.id DESC`);
    const lineas = await todas(db, 'SELECT conteoId, sistema, contado, marcado FROM lineas');
    const por = new Map();
    for (const l of lineas) {
        if (!por.has(l.conteoId)) por.set(l.conteoId, []);
        por.get(l.conteoId).push(l);
    }
    return conteos.map((c) => {
        const ls = por.get(c.id) ?? [];
        const r = resumen(ls);
        const marcadas = ls.filter((l) => l.marcado);
        const avance = esReconteo(c)
            ? { hechos: marcadas.filter((l) => l.contado != null).length, total: marcadas.length }
            : { hechos: r.contados, total: r.total };
        return { ...c, resumen: r, avance };
    });
}

export async function obtenerConteo(db, id) {
    const conteo = await una(db, `${SELECT_CONTEO} WHERE c.id = ?`, [id]);
    if (!conteo) return null;
    const lineas = await todas(db, `SELECT l.*, p.codigo, p.nombre, p.ubicacion, p.barras, p.activo FROM lineas l JOIN productos p ON p.id = l.productoId WHERE l.conteoId = ? ORDER BY p.codigo`, [id]);
    return { conteo, lineas };
}

const ocupados = (db, ahora) => todas(db, `SELECT id, bodegaId, responsableId, COALESCE(reabiertoDesde, inicio) AS desde, COALESCE(reabiertoHasta, fin) AS hasta
    FROM conteos WHERE estado IN ('Programado', 'En curso') AND COALESCE(reabiertoHasta, fin) > ?`, [ahora]);

function productosDelAlcance(db, d) {
    if (d.alcance === 'seleccion') {
        return todas(db, `SELECT id, stock, ubicacion FROM productos WHERE activo = 1 AND bodegaId = ? AND id IN (${marcas(d.seleccion.length)})`, [d.bodegaId, ...d.seleccion]);
    }
    const porCategoria = d.alcance === 'categoria';
    return todas(db, `SELECT id, stock, ubicacion FROM productos WHERE activo = 1 AND bodegaId = ?${porCategoria ? ' AND categoria = ?' : ''}`,
        porCategoria ? [d.bodegaId, d.categoria] : [d.bodegaId]);
}

// "Se contarán 41 productos en 23 estantes · 6 h"
export async function contarAlcance(db, d) {
    if (!d.bodegaId || (d.alcance === 'seleccion' && !d.seleccion?.length) || (d.alcance === 'categoria' && !d.categoria)) return { productos: 0, estantes: 0 };
    const prods = await productosDelAlcance(db, d);
    const estantes = new Set(prods.map((p) => leerUbicacion(p.ubicacion)).filter(Boolean).map((u) => codigoEstante(u.p, u.e)));
    return { productos: prods.length, estantes: estantes.size };
}

// editandoId: reprograma un conteo que sigue en estado Programado (RN-48)
export const programarConteo = transaccion(async (db, d, ahora, editandoId = null) => {
    const error = validarProgramacion(d, ahora, await ocupados(db, ahora), editandoId);
    if (error) return { ok: false, ...error };
    const resp = await una(db, `SELECT 1 AS x FROM usuarios WHERE id = ? AND rol = 'Operador' AND activo = 1 AND bodegaId = ?`, [d.responsableId, d.bodegaId]);
    if (!resp) return falla('Responsable no válido', 'Elige un operador activo de esa bodega.');
    if (d.alcance === 'categoria' && !d.categoria) return falla('Sin productos', 'Elige una categoría.');
    const prods = await productosDelAlcance(db, d);
    if (!prods.length) return falla('Sin productos', 'No hay productos activos para contar con ese alcance.');
    const valores = [d.bodegaId, d.responsableId, d.inicio, d.fin, d.alcance, d.alcance === 'categoria' ? d.categoria : null, d.ciego ? 1 : 0];
    let id = editandoId;
    if (id) {
        const actual = await una(db, 'SELECT estado FROM conteos WHERE id = ?', [id]);
        if (actual?.estado !== 'Programado') return falla('Acción no permitida', 'Este conteo ya empezó y no se puede editar.');
        await run(db, 'UPDATE conteos SET bodegaId = ?, responsableId = ?, inicio = ?, fin = ?, alcance = ?, categoria = ?, ciego = ? WHERE id = ?', [...valores, id]);
        await run(db, 'DELETE FROM lineas WHERE conteoId = ?', [id]);
    } else {
        const r = await run(db, `INSERT INTO conteos (bodegaId, responsableId, inicio, fin, alcance, categoria, ciego, estado) VALUES (?, ?, ?, ?, ?, ?, ?, 'Programado')`, valores);
        id = r.lastInsertRowId;
    }
    for (const p of prods) await run(db, 'INSERT INTO lineas (conteoId, productoId, sistema) VALUES (?, ?, ?)', [id, p.id, p.stock]);
    const b = await obtenerBodega(db, d.bodegaId);
    await evento(db, `Conteo ${editandoId ? 'reprogramado' : 'programado'} en ${b.nombre} para ${fechaCorta(d.inicio)}`, ahora);
    return ok({ id, productos: prods.length });
});

export const cancelarConteo = transaccion(async (db, id, ahora) => {
    const c = await una(db, `${SELECT_CONTEO} WHERE c.id = ?`, [id]);
    if (c?.estado !== 'Programado') return falla('Acción no permitida', 'Solo se pueden cancelar conteos programados.');
    if (ahora >= c.inicio) return falla('Acción no permitida', 'El conteo ya llegó a su hora de inicio y no se puede cancelar.');
    await run(db, 'DELETE FROM lineas WHERE conteoId = ?', [id]);
    await run(db, 'DELETE FROM conteos WHERE id = ?', [id]);
    await evento(db, `Conteo cancelado en ${c.bodega} (${fechaCorta(c.inicio)})`, ahora);
    return ok();
});

export const iniciarConteo = transaccion(async (db, id, usuarioId, ahora) => {
    const c = await una(db, `${SELECT_CONTEO} WHERE c.id = ?`, [id]);
    if (c?.estado !== 'Programado' || c.responsableId !== usuarioId) return falla('Acción no permitida', 'Este conteo no está disponible para ti.');
    if (ahora < c.inicio) return falla('Aún no empieza', `El conteo empieza a las ${hora12(c.inicio)}.`);
    if (ahora >= c.fin) return falla('Tiempo agotado', 'La ventana de este conteo ya terminó.');
    // RN-47: al empezar se toma el stock de ese momento, se quitan los productos inactivos y, si el alcance es
    // toda la bodega o una categoría, se suman los productos nuevos
    await run(db, 'DELETE FROM lineas WHERE conteoId = ? AND productoId IN (SELECT id FROM productos WHERE activo = 0)', [id]);
    if (c.alcance !== 'seleccion') {
        const porCategoria = c.alcance === 'categoria';
        await run(db, `INSERT OR IGNORE INTO lineas (conteoId, productoId, sistema) SELECT ?, id, stock FROM productos WHERE bodegaId = ? AND activo = 1${porCategoria ? ' AND categoria = ?' : ''}`,
            porCategoria ? [id, c.bodegaId, c.categoria] : [id, c.bodegaId]);
    }
    await run(db, 'UPDATE lineas SET sistema = (SELECT stock FROM productos WHERE id = lineas.productoId), contado = NULL WHERE conteoId = ?', [id]);
    if (!(await una(db, 'SELECT COUNT(*) AS n FROM lineas WHERE conteoId = ?', [id])).n) return falla('Sin productos', 'No hay productos activos para contar.');
    await run(db, `UPDATE conteos SET estado = 'En curso', iniciadoEn = ? WHERE id = ?`, [ahora, id]);
    await evento(db, `${c.responsable} inició el conteo de ${c.bodega}`, ahora);
    return ok();
});

export const guardarLinea = comando(async (db, { conteoId, productoId, contado, observacion }, usuarioId, ahora) => {
    const c = await una(db, 'SELECT * FROM conteos WHERE id = ?', [conteoId]);
    if (c?.estado !== 'En curso' || c.responsableId !== usuarioId || ahora >= hasta(c)) return falla('Acción no permitida', 'Este conteo ya no se puede editar.');
    const l = await una(db, 'SELECT * FROM lineas WHERE conteoId = ? AND productoId = ?', [conteoId, productoId]);
    if (!l || (esReconteo(c) && !l.marcado)) return falla('Producto fuera del conteo', 'Este producto no está incluido en el conteo de hoy.');
    if (!Number.isInteger(contado) || contado < 0) return falla('Campos incompletos.', 'Selecciona un producto e ingresa la cantidad contada.');
    const obs = observacion?.trim() || null;
    if (!obs && exigeObservacion(l.sistema, contado, c.ciego)) return falla('Falta la observación', 'Explica la diferencia: la discrepancia supera el 20 %.');
    await run(db, 'UPDATE lineas SET contado = ?, observacion = ?, automatico = 0, previo = NULL WHERE id = ?', [contado, obs, l.id]);
    return ok();
});

// RN-25 / RN-26: lo que no se contó queda en 0 (o conserva su valor anterior si era un reconteo)
async function cerrar(db, c, ahora, cierre) {
    if (c.estado === 'Programado') await run(db, 'UPDATE lineas SET sistema = (SELECT stock FROM productos WHERE id = lineas.productoId) WHERE conteoId = ?', [c.id]);
    await run(db, `UPDATE lineas SET contado = COALESCE(previo, 0), automatico = CASE WHEN previo IS NULL THEN 1 ELSE automatico END WHERE conteoId = ? AND contado IS NULL`, [c.id]);
    await run(db, 'UPDATE lineas SET marcado = 0, previo = NULL WHERE conteoId = ?', [c.id]);
    await run(db, `UPDATE conteos SET estado = 'Por revisar', finalizadoEn = ?, cierre = ? WHERE id = ?`, [Math.min(ahora, hasta(c)), cierre, c.id]);
}

export const finalizarConteo = transaccion(async (db, id, usuarioId, ahora) => {
    const c = await una(db, `${SELECT_CONTEO} WHERE c.id = ?`, [id]);
    if (c?.estado !== 'En curso' || c.responsableId !== usuarioId) return falla('Acción no permitida', 'Este conteo ya no se puede finalizar.');
    await cerrar(db, c, ahora, 'operador');
    await evento(db, `${c.responsable} finalizó el conteo de ${c.bodega}`, ahora);
    return ok();
});

// Cierra solos los conteos cuyo tiempo se agotó, hayan empezado o no (RN-26, RN-53). Devuelve cuántos cerró.
export const sincronizar = transaccion(async (db, ahora) => {
    const vencidos = await todas(db, `${SELECT_CONTEO} WHERE (c.estado = 'En curso' AND COALESCE(c.reabiertoHasta, c.fin) <= ?) OR (c.estado = 'Programado' AND c.fin <= ?)`, [ahora, ahora]);
    for (const c of vencidos) {
        await cerrar(db, c, ahora, 'tiempo');
        await evento(db, `Se agotó el tiempo del conteo de ${c.bodega}`, ahora);
    }
    return vencidos.length;
});

export const aprobarAjuste = transaccion(async (db, id, adminId, ahora) => {
    const c = await una(db, `${SELECT_CONTEO} WHERE c.id = ?`, [id]);
    if (c?.estado !== 'Por revisar') return falla('Acción no permitida', 'Este conteo no está esperando revisión.');
    const anterior = await una(db, `SELECT inicio FROM conteos WHERE bodegaId = ? AND estado = 'Por revisar' AND inicio < ? ORDER BY inicio LIMIT 1`, [c.bodegaId, c.inicio]);
    if (anterior) return falla('Hay un conteo anterior sin revisar', `Revisa primero el conteo de ${c.bodega} del ${fechaCorta(anterior.inicio)}.`); // RN-54
    if (!(await una(db, 'SELECT COUNT(*) AS n FROM lineas WHERE conteoId = ? AND automatico = 0', [id])).n) {
        return falla('Conteo sin productos contados', 'Nadie contó ningún producto. Solicita un reconteo.'); // RN-53
    }
    await run(db, 'UPDATE productos SET stock = (SELECT contado FROM lineas WHERE conteoId = ? AND productoId = productos.id) WHERE id IN (SELECT productoId FROM lineas WHERE conteoId = ?)', [id, id]);
    await run(db, `UPDATE conteos SET estado = 'Revisado', aprobadoPor = ?, aprobadoEn = ? WHERE id = ?`, [adminId, ahora, id]);
    await evento(db, `Ajuste aprobado en ${c.bodega}`, ahora);
    return ok();
});

export const pedirReconteo = transaccion(async (db, id, productoIds, motivo, ahora) => {
    const c = await una(db, `${SELECT_CONTEO} WHERE c.id = ?`, [id]);
    if (c?.estado !== 'Por revisar') return falla('Acción no permitida', 'Este conteo no está esperando revisión.');
    if (!productoIds?.length) return falla('Selecciona al menos un producto', 'Marca los productos que se deben volver a contar.');
    if (!motivo?.trim()) return falla('Falta el motivo', 'Escribe el motivo del reconteo.');
    const v = ventanaReconteo(c, ahora);
    const choques = (await ocupados(db, ahora)).filter((o) => o.id !== id && o.desde < v.hasta && v.desde < o.hasta);
    if (choques.some((o) => o.bodegaId === c.bodegaId)) return falla('Bodega ocupada', 'La bodega ya tiene un conteo programado o en curso en ese horario.');
    if (choques.some((o) => o.responsableId === c.responsableId)) return falla('Responsable ocupado', 'El responsable ya tiene otro conteo en ese horario.');
    if (!(await una(db, 'SELECT activo FROM usuarios WHERE id = ?', [c.responsableId])).activo) return falla('Responsable inactivo', 'Activa de nuevo al responsable antes de pedir el reconteo.');
    await run(db, `UPDATE lineas SET previo = contado, contado = NULL, marcado = 1 WHERE conteoId = ? AND productoId IN (${marcas(productoIds.length)})`, [id, ...productoIds]);
    await run(db, `UPDATE conteos SET estado = 'En curso', motivoReconteo = ?, reabiertoDesde = ?, reabiertoHasta = ?, finalizadoEn = NULL, cierre = NULL WHERE id = ?`, [motivo.trim(), v.desde, v.hasta, id]);
    await evento(db, `Reconteo pedido en ${c.bodega}`, ahora);
    return ok();
});

// ---------- Reportes de defecto ----------
const SELECT_REPORTE = `SELECT r.*, p.nombre AS producto, p.codigo AS codigoProducto, p.ubicacion, p.stock, b.nombre AS bodega, u.nombre AS reportadoPor
    FROM reportes r JOIN productos p ON p.id = r.productoId JOIN bodegas b ON b.id = p.bodegaId JOIN usuarios u ON u.id = r.usuarioId`;

export async function listarReportes(db, { usuarioId = null, estado = null, conteoId = null } = {}) {
    const filas = await todas(db, `${SELECT_REPORTE} ORDER BY r.creadoEn DESC, r.id DESC`);
    return filas
        .filter((r) => (!usuarioId || r.usuarioId === usuarioId) && (!estado || r.estado === estado) && (!conteoId || r.conteoId === conteoId))
        .map((r) => ({ ...r, codigo: codigoReporte(r.id) }));
}
export async function obtenerReporte(db, id) {
    const r = await una(db, `${SELECT_REPORTE} WHERE r.id = ?`, [id]);
    return r && { ...r, codigo: codigoReporte(r.id) };
}

// sinTope: el reporte sale de un conteo ciego; el tope de unidades se valida al aprobar (RN-52)
export const crearReporte = comando(async (db, d, ahora) => {
    const p = await una(db, 'SELECT * FROM productos WHERE id = ? AND activo = 1', [d.productoId]);
    if (!p || !d.tipo || !d.descripcion?.trim()) return falla('Campos incompletos.', 'Selecciona el producto, el tipo de defecto y escribe una descripción.');
    if (!d.foto) return falla('Falta la evidencia.', 'Toma o selecciona una foto del producto defectuoso.');
    if (!Number.isInteger(d.unidades) || d.unidades < 1) return falla('Unidades no válidas', 'Indica al menos 1 unidad afectada.');
    if (!d.sinTope) {
        if (p.stock < 1) return falla('Sin stock', 'El sistema marca 0 unidades de este producto.');
        if (d.unidades > p.stock) return falla('Unidades de más', `El sistema solo tiene ${p.stock} unidades de este producto.`);
    }
    const r = await run(db, 'INSERT INTO reportes (productoId, tipo, unidades, descripcion, conteoId, foto, latitud, longitud, usuarioId, creadoEn) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
        [d.productoId, d.tipo, d.unidades, d.descripcion.trim(), d.conteoId ?? null, d.foto, d.latitud ?? null, d.longitud ?? null, d.usuarioId, ahora]);
    const codigo = codigoReporte(r.lastInsertRowId);
    await evento(db, `Nuevo reporte ${codigo} · ${p.nombre} (${d.tipo})`, ahora);
    return ok({ id: r.lastInsertRowId, codigo });
});

export const aprobarReporte = transaccion(async (db, id, adminId, ahora) => {
    const r = await obtenerReporte(db, id);
    if (r?.estado !== 'En revisión') return falla('Acción no permitida', 'Este reporte ya fue decidido.');
    const abierto = await una(db, `SELECT 1 AS x FROM lineas l JOIN conteos c ON c.id = l.conteoId WHERE l.productoId = ? AND c.estado IN ('En curso', 'Por revisar')`, [r.productoId]);
    if (abierto) return falla('Producto en conteo', 'El producto está en un conteo sin cerrar. Aprueba primero el ajuste de ese conteo.'); // RN-56
    if (r.stock < r.unidades) return falla('Stock insuficiente', `El sistema solo tiene ${r.stock} unidades de ${r.producto}.`);
    await run(db, 'UPDATE productos SET stock = stock - ? WHERE id = ?', [r.unidades, r.productoId]);
    await run(db, `UPDATE reportes SET estado = 'Aprobado', decididoPor = ?, decididoEn = ? WHERE id = ?`, [adminId, ahora, id]);
    await evento(db, `Reporte ${r.codigo} aprobado: baja de ${r.unidades} u de ${r.producto}`, ahora);
    return ok();
});

export const rechazarReporte = transaccion(async (db, id, motivo, adminId, ahora) => {
    const r = await obtenerReporte(db, id);
    if (r?.estado !== 'En revisión') return falla('Acción no permitida', 'Este reporte ya fue decidido.');
    if (!motivo?.trim()) return falla('Falta el motivo', 'Escribe el motivo del rechazo.');
    await run(db, `UPDATE reportes SET estado = 'Rechazado', motivo = ?, decididoPor = ?, decididoEn = ? WHERE id = ?`, [motivo.trim(), adminId, ahora, id]);
    await evento(db, `Reporte ${r.codigo} rechazado`, ahora);
    return ok();
});

// ---------- Panel, mapa, gestión, inicio ----------
export async function ultimosPorBodega(db) {
    const [bodegas, conteos] = await Promise.all([listarBodegas(db), listarConteos(db)]);
    return bodegas.map((b) => ({ bodega: b, conteo: conteos.find((c) => c.bodegaId === b.id && c.estado !== 'Programado') ?? null }));
}

export async function datosPanel(db) {
    const [conteos, porBodega, reportes, actividad] = await Promise.all([
        listarConteos(db), ultimosPorBodega(db), listarReportes(db),
        todas(db, 'SELECT texto, creadoEn FROM actividad ORDER BY creadoEn DESC, id DESC LIMIT 4'),
    ]);
    const pcts = porBodega.filter((x) => x.conteo).map((x) => ({ id: x.bodega.id, nombre: x.bodega.nombre, pct: x.conteo.resumen.pct }));
    return {
        enCurso: conteos.filter((c) => c.estado === 'En curso').length,
        porRevisar: conteos.filter((c) => c.estado === 'Por revisar').length,
        reportesPorAprobar: reportes.filter((r) => r.estado === 'En revisión').length,
        promedio: pcts.length ? pcts.reduce((s, p) => s + p.pct, 0) / pcts.length : 0,
        atencion: pcts.filter((p) => p.pct >= 10).sort((a, b) => b.pct - a.pct),
        actividad,
    };
}

export async function datosMapa(db, bodegaId, ocultarCiego) {
    const bodega = await obtenerBodega(db, bodegaId);
    const prods = await todas(db, 'SELECT id, codigo, nombre, ubicacion, stock FROM productos WHERE bodegaId = ? AND activo = 1', [bodegaId]);
    const lineas = await todas(db, `SELECT l.productoId, l.sistema, l.contado, c.inicio, c.estado, c.ciego, u.nombre AS responsable
        FROM lineas l JOIN conteos c ON c.id = l.conteoId JOIN usuarios u ON u.id = c.responsableId
        WHERE c.bodegaId = ? AND c.estado <> 'Programado' ORDER BY c.inicio DESC, c.id DESC`, [bodegaId]);
    const ultimas = new Map();
    for (const l of lineas) {
        if (ocultarCiego && l.ciego && l.estado === 'En curso') continue; // RN-52
        if (!ultimas.has(l.productoId)) ultimas.set(l.productoId, l);
    }
    const enRevision = new Set((await todas(db, `SELECT productoId FROM reportes WHERE estado = 'En revisión'`)).map((r) => r.productoId));
    const productos = prods.map((p) => ({ ...p, enRevision: enRevision.has(p.id), linea: ultimas.get(p.id) ?? null }));
    return { bodega, productos, mapa: armarMapa(bodega, productos) };
}

// Los tres contadores de Inicio cuentan todas las bodegas, igual que la lista de Inventarios (RN-60)
export async function datosInicio(db) {
    const conteos = await listarConteos(db);
    const cuenta = (...estados) => conteos.filter((c) => estados.includes(c.estado)).length;
    return { seguidos: cuenta('En curso', 'Por revisar'), normales: cuenta('Programado'), concretados: cuenta('Revisado'), conteos };
}

export async function totalesAdmin(db) {
    const [prods, usuarios, bodegas] = await Promise.all([todas(db, 'SELECT stock, minimo FROM productos WHERE activo = 1'), listarUsuarios(db), listarBodegas(db)]);
    return {
        productos: prods.length,
        bajoMinimo: prods.filter((p) => p.stock < p.minimo).length,
        usuarios: usuarios.length,
        inactivos: usuarios.filter((u) => !u.activo).length,
        bodegas: bodegas.length,
        ubicaciones: bodegas.reduce((s, b) => s + b.pasillos * b.estantes * b.niveles, 0),
    };
}

export { inicioDelDia };
