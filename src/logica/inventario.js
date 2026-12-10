// Reglas puras de Inventrex (sin base de datos ni pantallas): así se pueden probar con `node --test`.
// Las imports llevan extensión para que Node y Metro las resuelvan igual.

export const HORA = 3600e3;
export const MAX_VENTANA = 8 * HORA; // RN-33
export const SUFIJO_CORREO = '@uleam.edu.ec';

const MESES = ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic'];
const DIAS = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'];
const pad = (n, d = 2) => String(n).padStart(d, '0');

// ---------- Texto y fechas ----------
export const norm = (s) => String(s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
export const plural = (n, uno, varios) => (n === 1 ? uno : varios);
export function iniciales(nombre) {
    const p = String(nombre).trim().split(/\s+/);
    return (p.length > 1 ? p[0][0] + p[p.length - 1][0] : p[0].slice(0, 2)).toUpperCase();
}
export const inicioDelDia = (ms) => { const d = new Date(ms); d.setHours(0, 0, 0, 0); return d.getTime(); };
export const fechaCorta = (ms) => { const d = new Date(ms); return `${MESES[d.getMonth()]} ${d.getDate()}`; };
export const fechaLarga = (ms) => `${fechaCorta(ms)}, ${new Date(ms).getFullYear()}`;
export const diaSemana = (ms) => DIAS[new Date(ms).getDay()];
export const hora12 = (ms) => { const d = new Date(ms); const h = d.getHours(); return `${h % 12 || 12}:${pad(d.getMinutes())} ${h < 12 ? 'AM' : 'PM'}`; };
export const hora24 = (ms) => { const d = new Date(ms); return `${pad(d.getHours())}:${pad(d.getMinutes())}`; };
export const horaCorta = (ms) => { const d = new Date(ms); return `${d.getHours()}:${pad(d.getMinutes())}`; };
export const rangoHoras = (a, b) => `${horaCorta(a)}–${horaCorta(b)}`;
// "Hoy" / "Ayer" / "Oct 2": para la actividad reciente
export function cuandoFue(ms, ahora) {
    const dias = Math.round((inicioDelDia(ahora) - inicioDelDia(ms)) / 864e5);
    return dias === 0 ? hora24(ms) : dias === 1 ? 'Ayer' : fechaCorta(ms);
}
export function restante(ms) {
    const s = Math.max(0, Math.floor(ms / 1000));
    const h = Math.floor(s / 3600);
    const m = Math.floor((s % 3600) / 60);
    return h > 0 ? `${h}h ${m}m` : `${m}m ${pad(s % 60)}s`;
}
// Día (cualquier instante de ese día) + minutos desde la medianoche → instante; y la operación inversa
export const enDia = (dia, minutos) => { const d = new Date(dia); d.setHours(0, minutos, 0, 0); return d.getTime(); };
export const minutosDelDia = (ms) => { const d = new Date(ms); return d.getHours() * 60 + d.getMinutes(); };
export const horasDe = (ms) => { const h = ms / HORA; return Number.isInteger(h) ? `${h} h` : `${h.toFixed(1).replace('.', ',')} h`; };
export function formatoPct(n) {
    const t = (Math.round(n * 10) / 10).toFixed(1).replace('.', ',');
    return t.endsWith(',0') ? t.slice(0, -2) : t;
}
export const codigoReporte = (id) => `REP-${pad(id, 3)}`;
export const codigoProducto = (n) => `PRD-${pad(n, 3)}`;

// ---------- Diferencia y discrepancia (RN-21, RN-22) ----------
export function resultado(sistema, contado) {
    if (contado == null) return { tipo: 'SinContar', n: 0 };
    const d = contado - sistema;
    return { tipo: d < 0 ? 'Faltante' : d > 0 ? 'Sobrante' : 'Cuadra', n: Math.abs(d) };
}
export function pctProducto(sistema, contado) {
    const dif = Math.abs(contado - sistema);
    return sistema === 0 ? (dif > 0 ? 100 : 0) : (dif / sistema) * 100;
}
// RN-08: menos de 10 % aceptable, 10 a 19 % revisar, 20 % o más crítica
export const nivel = (pct) => (pct < 10 ? 'ok' : pct < 20 ? 'revisar' : 'critica');
export const palabraNivel = { ok: 'aceptable', revisar: 'revisar', critica: 'crítica' };
export function resumen(lineas) {
    let contados = 0, faltantes = 0, sobrantes = 0, base = 0;
    for (const l of lineas) {
        if (l.contado == null) continue;
        contados++;
        base += l.sistema;
        const d = l.contado - l.sistema;
        if (d < 0) faltantes -= d; else sobrantes += d;
    }
    const dif = faltantes + sobrantes;
    const pct = base === 0 ? (dif > 0 ? 100 : 0) : (dif / base) * 100;
    return { contados, total: lineas.length, faltantes, sobrantes, pct };
}
// RN-23: con 20 % o más hay que explicar la diferencia (no aplica en conteo ciego, RN-52)
export const exigeObservacion = (sistema, contado, ciego) => !ciego && pctProducto(sistema, contado) >= 20;

// ---------- Ventana de un conteo ----------
export const hasta = (c) => c.reabiertoHasta ?? c.fin;
export const desde = (c) => c.reabiertoDesde ?? c.inicio;
export const esReconteo = (c) => c.estado === 'En curso' && c.reabiertoHasta != null;
export const solapan = (a, b) => a.inicio < b.fin && b.inicio < a.fin;
// RN-55: el reconteo dura lo mismo que la ventana original (máximo 8 h) desde que se pide
export const ventanaReconteo = (c, ahora) => ({ desde: ahora, hasta: ahora + Math.min(MAX_VENTANA, c.fin - c.inicio) });

// ocupados: conteos Programado / En curso con su ventana efectiva {id, bodegaId, responsableId, desde, hasta}
export function validarProgramacion(p, ahora, ocupados = [], editandoId = null) {
    const { bodegaId, responsableId, inicio, fin, alcance, seleccion } = p;
    if (!bodegaId || !responsableId || !inicio || !fin) {
        return { titulo: 'Campos incompletos', mensaje: 'Completa bodega, responsable, fecha y horario.' };
    }
    if (inicioDelDia(inicio) < inicioDelDia(ahora)) {
        return { titulo: 'Fecha no válida', mensaje: 'El conteo no puede programarse en una fecha pasada.' };
    }
    if (fin <= inicio || fin - inicio > MAX_VENTANA) {
        return { titulo: 'Horario no válido', mensaje: 'La hora de fin debe ser posterior a la de inicio y el conteo no puede durar más de 8 horas.' };
    }
    if (fin <= ahora) { // RN-46
        return { titulo: 'Horario no válido', mensaje: 'La hora de fin ya pasó. Elige una hora posterior a la actual.' };
    }
    if (alcance === 'seleccion' && !seleccion?.length) {
        return { titulo: 'Sin productos', mensaje: 'Selecciona al menos un producto.' };
    }
    const choques = ocupados.filter((o) => o.id !== editandoId && solapan({ inicio, fin }, { inicio: o.desde, fin: o.hasta }));
    if (choques.some((o) => o.bodegaId === bodegaId)) {
        return { titulo: 'Bodega ocupada', mensaje: 'La bodega ya tiene un conteo programado o en curso en ese horario.' };
    }
    if (choques.some((o) => o.responsableId === responsableId)) {
        return { titulo: 'Responsable ocupado', mensaje: 'El responsable ya tiene otro conteo en ese horario.' };
    }
    return null;
}

// Qué botón ve el operador en Inventarios (RN-49)
export function botonConteo(conteos, usuarioId, ahora) {
    const mios = conteos.filter((c) => c.responsableId === usuarioId);
    const enCurso = mios.find((c) => c.estado === 'En curso' && hasta(c) > ahora);
    if (enCurso) return { tipo: 'continuar', conteo: enCurso, texto: 'Continuar conteo' };
    const hoy = mios
        .filter((c) => c.estado === 'Programado' && c.fin > ahora && inicioDelDia(c.inicio) === inicioDelDia(ahora))
        .sort((a, b) => a.inicio - b.inicio);
    const abierto = hoy.find((c) => c.inicio <= ahora);
    if (abierto) return { tipo: 'iniciar', conteo: abierto, texto: 'Iniciar conteo de hoy' };
    if (hoy[0]) return { tipo: 'espera', conteo: hoy[0], texto: `Tu conteo de hoy empieza a las ${hora12(hoy[0].inicio)}` };
    return { tipo: 'ninguno', conteo: null, texto: 'No tienes conteos programados hoy' };
}

// ---------- Ubicaciones (RN-29) ----------
export const codigoEstante = (p, e) => `P${p}-E${pad(e)}`;
export const codigoUbicacion = (p, e, n) => `${codigoEstante(p, e)}-N${n}`;
export function leerUbicacion(texto) {
    const m = /^P(\d+)-E(\d+)-N(\d+)$/i.exec(String(texto ?? '').trim());
    return m ? { p: +m[1], e: +m[2], n: +m[3] } : null;
}
export const ubicacionExiste = (u, b) =>
    !!u && u.p >= 1 && u.p <= b.pasillos && u.e >= 1 && u.e <= b.estantes && u.n >= 1 && u.n <= b.niveles;
export const totalUbicaciones = (b) => b.pasillos * b.estantes * b.niveles;
export const rangoUbicaciones = (b) =>
    `${totalUbicaciones(b)} ubicaciones · de ${codigoUbicacion(1, 1, 1)} a ${codigoUbicacion(b.pasillos, b.estantes, b.niveles)}`;
export const esBarras = (t) => /^\d{13}$/.test(String(t ?? '')); // RN-42: solo largo y dígitos (el EAN de ejemplo no cierra su dígito de control)
export const correoInstitucional = (c) => String(c ?? '').trim().toLowerCase().endsWith(SUFIJO_CORREO) && String(c).trim().length > SUFIJO_CORREO.length;

// ---------- Mapa de bodega (RN-31) ----------
const PEOR_A_MEJOR = ['Critica', 'Media', 'SinContar', 'SinNovedad'];
export const peorEstado = (estados) => (estados.length ? PEOR_A_MEJOR.find((e) => estados.includes(e)) : 'Vacio');
export function estadoPorLinea(linea, enRevision) {
    if (enRevision) return 'Critica';
    if (!linea || linea.contado == null) return 'SinContar';
    const p = pctProducto(linea.sistema, linea.contado);
    return p >= 20 ? 'Critica' : p >= 10 ? 'Media' : 'SinNovedad';
}
// productos: [{ubicacion, enRevision, linea: {sistema, contado, inicio, responsable} | null, ...}]
export function armarMapa(bodega, productos) {
    const estantes = {};
    for (let p = 1; p <= bodega.pasillos; p++) {
        for (let e = 1; e <= bodega.estantes; e++) estantes[codigoEstante(p, e)] = { p, e, items: [] };
    }
    for (const pr of productos) {
        const u = leerUbicacion(pr.ubicacion);
        const est = u && estantes[codigoEstante(u.p, u.e)];
        if (est && u.n <= bodega.niveles) est.items.push({ ...pr, nivel: u.n, estado: estadoPorLinea(pr.linea, pr.enRevision) });
    }
    let contados = 0, conDiferencias = 0;
    for (const est of Object.values(estantes)) {
        est.estado = peorEstado(est.items.map((i) => i.estado));
        est.ultimo = est.items.map((i) => i.linea).filter(Boolean).sort((a, b) => b.inicio - a.inicio)[0] ?? null;
        if (est.estado !== 'Vacio' && est.estado !== 'SinContar') contados++;
        if (est.estado === 'Media' || est.estado === 'Critica') conDiferencias++;
    }
    return { estantes, resumen: { total: Object.keys(estantes).length, contados, conDiferencias } };
}

// ---------- Gestión (RN-61) ----------
export function observaciones(c, r) {
    if (c.estado === 'En curso') {
        return c.ciego ? 'Conteo ciego en curso.' : `Conteo en curso: ${r.contados} de ${r.total} productos contados.`;
    }
    if (c.estado === 'Por revisar') return `Esperando revisión del administrador. Discrepancia ${formatoPct(r.pct)} %.`;
    return `Discrepancia ${formatoPct(r.pct)} %: ${r.faltantes} u faltantes y ${r.sobrantes} u sobrantes.`;
}
