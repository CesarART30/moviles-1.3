// NOTA (dic 2026): datos de ejemplo del prototipo anterior. Ahora los siembra el servidor:
// `backend/app/seed.py` (mismo contenido, mismas cifras). La app ya no lo importa.
// Datos de ejemplo de la guía de diseño. Las fechas salen de "ahora", así la demo siempre tiene
// un conteo en curso con tiempo disponible. Los números (15 %, 8 %, 22 %, 5 %…) son los de la guía.
const MIN = 60e3;

const USUARIOS = [
    ['Administrador', 'admin@uleam.edu.ec', 'admin123', 'Administrador', null, 1],
    ['Jose David Pacheco', 'estudiante@uleam.edu.ec', '123456', 'Operador', 1, 1],
    ['Carlos López', 'clopez@uleam.edu.ec', '123456', 'Operador', 1, 1],
    ['María García', 'mgarcia@uleam.edu.ec', '123456', 'Operador', 2, 1],
    ['Juan Pérez', 'jperez@uleam.edu.ec', '123456', 'Operador', 3, 1],
    ['Ana Martínez', 'amartinez@uleam.edu.ec', '123456', 'Operador', 4, 0],
];

// nombre, categoría, jefe, pasillos, estantes, niveles
const BODEGAS = [
    ['Bodega A', 'Electrónica', 3, 4, 6, 4],
    ['Bodega B', 'Textil', 4, 3, 6, 4],
    ['Almacén C', 'Alimentos', 5, 5, 6, 4],
    ['Oficina D', 'Suministros', 6, 2, 4, 3],
];

// n (PRD-0nn), nombre, bodega, categoría, ubicación, stock, mínimo, sku del proveedor
const NOMBRADOS = [
    [1, 'Monitor LED 24"', 1, 'Electrónica', 'P1-E01-N1', 40, 10],
    [2, 'Camiseta algodón', 2, 'Textil', 'P1-E02-N1', 80, 30],
    [3, 'Caja de cereal', 3, 'Alimentos', 'P3-E02-N1', 12, 20],
    [4, 'Resma de papel', 4, 'Suministros', null, 25, 10],
    [5, 'Teclado USB', 1, 'Electrónica', 'P1-E02-N2', 60, 20],
    [6, 'Mouse inalámbrico', 1, 'Electrónica', 'P2-E03-N1', 50, 15],
    [7, 'Cable HDMI 2 m', 1, 'Electrónica', 'P2-E04-N3', 30, 10],
    [8, 'Audífonos Bluetooth', 1, 'Electrónica', 'P3-E01-N2', 20, 25],
    [9, 'Pantalón jean', 2, 'Textil', 'P1-E03-N2', 45, 15],
    [10, 'Chompa polar', 2, 'Textil', 'P2-E01-N1', 30, 10],
    [11, 'Medias (paquete x3)', 2, 'Textil', 'P2-E05-N3', 32, 10],
    [12, 'Mouse pad', 1, 'Electrónica', 'P2-E03-N3', 25, 10],
    // Almacén C: los SKU son los de DummyJSON (consulta de stock del proveedor)
    [13, 'Manzanas', 3, 'Alimentos', 'P1-E01-N1', 5, 15, 'GRO-BRD-APP-016'],
    [14, 'Carne de res', 3, 'Alimentos', 'P1-E02-N1', 40, 15, 'GRO-BRD-BEE-017'],
    [15, 'Comida para gatos', 3, 'Alimentos', 'P2-E01-N1', 22, 15, 'GRO-BRD-FOO-018'],
    [16, 'Pollo', 3, 'Alimentos', 'P2-E02-N2', 12, 15, 'GRO-BRD-CHI-019'],
    [17, 'Aceite de cocina', 3, 'Alimentos', 'P4-E03-N1', 30, 15, 'GRO-BRD-COO-020'],
    [18, 'Bolígrafos (caja x12)', 4, 'Suministros', 'P1-E01-N1', 48, 15],
    [19, 'Carpeta A4', 4, 'Suministros', 'P1-E02-N1', 66, 20],
];

// Hasta 41 productos en la Bodega A y 23 estantes con producto, como en la guía (P4-E06 queda vacío)
const EXTRAS_A = [
    'Cargador USB-C 20 W', 'Cable USB-C 1 m', 'Cable Lightning 1 m', 'Adaptador HDMI a VGA', 'Hub USB 4 puertos',
    'Webcam HD 1080p', 'Micrófono de escritorio', 'Parlante Bluetooth', 'Batería externa 10000 mAh', 'Memoria USB 64 GB',
    'Memoria USB 128 GB', 'Tarjeta microSD 64 GB', 'Disco SSD 480 GB', 'Disco externo 1 TB', 'Router Wi-Fi',
    'Switch de red 8 puertos', 'Cable de red 3 m', 'Regleta con protector', 'Mouse gamer', 'Teclado inalámbrico',
    'Monitor LED 27"', 'Soporte para monitor', 'Base para laptop', 'Lámpara LED de escritorio', 'Auriculares con cable',
    'Control remoto universal', 'Pilas AA (paquete x4)', 'Pilas AAA (paquete x4)', 'Cargador de auto', 'Cámara de seguridad',
    'Impresora de etiquetas', 'Lector de códigos de barras', 'Teclado numérico USB', 'Tablet 10"', 'Funda para laptop 15"',
];
const OCUPADOS_A = ['P1-E01', 'P1-E02', 'P2-E03', 'P2-E04', 'P3-E01', 'P4-E06'];

// EAN-13 con dígito de control correcto. El Mouse usa el código de ejemplo de la guía.
function ean(n) {
    const base = `78612345${String(n).padStart(4, '0')}`;
    const suma = [...base].reduce((s, d, i) => s + Number(d) * (i % 2 ? 3 : 1), 0);
    return base + ((10 - (suma % 10)) % 10);
}

function productos() {
    const lista = NOMBRADOS.map(([n, nombre, bodegaId, categoria, ubicacion, stock, minimo, sku]) => ({
        n, nombre, bodegaId, categoria, ubicacion, stock, minimo, sku: sku ?? null,
        barras: n === 6 ? '7861234500064' : ean(n),
    }));
    const estantes = [];
    for (let p = 1; p <= 4; p++) for (let e = 1; e <= 6; e++) estantes.push(`P${p}-E0${e}`);
    const libres = estantes.filter((s) => !OCUPADOS_A.includes(s));
    EXTRAS_A.forEach((nombre, k) => {
        const n = 20 + k;
        lista.push({
            n, nombre, bodegaId: 1, categoria: 'Electrónica', sku: null, barras: ean(n),
            ubicacion: `${libres[Math.floor(k / 2)]}-N${(k % 2) + 1}`,
            stock: 20 + ((k * 7) % 41), minimo: 10,
        });
    });
    return lista;
}

export async function sembrar(db, ahora) {
    const hoy = new Date(ahora);
    // en(dias, hora, min): fecha local relativa a hoy
    const en = (dias, h, m = 0) => new Date(hoy.getFullYear(), hoy.getMonth(), hoy.getDate() + dias, h, m).getTime();
    const run = (sql, p = []) => db.runAsync(sql, p);

    for (const u of USUARIOS) {
        await run('INSERT INTO usuarios (nombre, correo, clave, rol, bodegaId, activo) VALUES (?, ?, ?, ?, ?, ?)', u);
    }
    for (const b of BODEGAS) {
        await run('INSERT INTO bodegas (nombre, categoria, jefeId, pasillos, estantes, niveles) VALUES (?, ?, ?, ?, ?, ?)', b);
    }
    const prods = productos();
    for (const p of prods) {
        await run(
            'INSERT INTO productos (id, codigo, sku, barras, nombre, categoria, bodegaId, ubicacion, stock, minimo) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
            [p.n, `PRD-${String(p.n).padStart(3, '0')}`, p.sku, p.barras, p.nombre, p.categoria, p.bodegaId, p.ubicacion, p.stock, p.minimo],
        );
    }
    const stockDe = Object.fromEntries(prods.map((p) => [p.n, p.stock]));
    const deBodegaA = prods.filter((p) => p.bodegaId === 1).map((p) => p.n);

    async function conteo(c) {
        const r = await run(
            `INSERT INTO conteos (bodegaId, responsableId, inicio, fin, alcance, ciego, estado, iniciadoEn, finalizadoEn, cierre, aprobadoPor, aprobadoEn)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            [c.bodegaId, c.responsableId, c.inicio, c.fin, c.alcance ?? 'toda', c.ciego ? 1 : 0, c.estado,
                c.iniciadoEn ?? null, c.finalizadoEn ?? null, c.cierre ?? null, c.aprobadoPor ?? null, c.aprobadoEn ?? null],
        );
        for (const [productoId, sistema, contado, observacion] of c.lineas) {
            await run('INSERT INTO lineas (conteoId, productoId, sistema, contado, observacion) VALUES (?, ?, ?, ?, ?)',
                [r.lastInsertRowId, productoId, sistema, contado ?? null, observacion ?? null]);
        }
    }

    // Bodega A, conteo anterior ya revisado: de él salen los estados "sin novedad" del mapa
    await conteo({
        bodegaId: 1, responsableId: 3, inicio: en(-8, 8), fin: en(-8, 14), estado: 'Revisado', iniciadoEn: en(-8, 8, 5),
        finalizadoEn: en(-8, 13, 40), cierre: 'operador', aprobadoPor: 1, aprobadoEn: en(-8, 15, 20),
        lineas: deBodegaA.map((n) => {
            const s = stockDe[n];
            const k = n - 20;
            return [n, k >= 0 && k % 9 === 0 ? s + 1 : k >= 0 && k % 13 === 5 ? s - 1 : s, s, null];
        }),
    });
    // Bodega A, conteo cíclico en curso: 4 de 5 productos, 15 % de discrepancia. La jornada de 6 h termina en una hora
    // redonda (entre 2 y 3 h desde ahora), como el 8:00 AM - 2:00 PM de la guía.
    const finEnCurso = Math.ceil((ahora + 120 * MIN) / (60 * MIN)) * 60 * MIN;
    await conteo({
        bodegaId: 1, responsableId: 2, inicio: finEnCurso - 360 * MIN, fin: finEnCurso, alcance: 'seleccion',
        estado: 'En curso', iniciadoEn: finEnCurso - 355 * MIN,
        lineas: [
            [1, 40, 34], [5, 60, 60], [6, 50, 38, 'Hay 12 unidades en tránsito a Bodega B.'],
            [7, 30, 39, 'Llegó un lote sin registrar.'], [8, 20, null],
        ],
    });
    // Bodega A, próxima semana, conteo ciego de toda la bodega
    await conteo({
        bodegaId: 1, responsableId: 2, inicio: en(7, 8), fin: en(7, 14), estado: 'Programado', ciego: true,
        lineas: deBodegaA.map((n) => [n, stockDe[n], null]),
    });
    // Bodega B, finalizado ayer y esperando al administrador (8 %)
    await conteo({
        bodegaId: 2, responsableId: 4, inicio: en(-1, 8), fin: en(-1, 14), estado: 'Por revisar', iniciadoEn: en(-1, 8, 5),
        finalizadoEn: en(-1, 13, 48), cierre: 'operador',
        lineas: [[2, 80, 72], [9, 45, 45], [10, 30, 35, 'Llegaron 5 unidades de una devolución sin registrar.'], [11, 32, 30]],
    });
    // Almacén C, revisado (22 %): el stock actual ya es lo contado
    await conteo({
        bodegaId: 3, responsableId: 5, inicio: en(-2, 8), fin: en(-2, 14), estado: 'Revisado', iniciadoEn: en(-2, 8, 5),
        finalizadoEn: en(-2, 13, 30), cierre: 'operador', aprobadoPor: 1, aprobadoEn: en(-2, 15, 20),
        lineas: [[3, 14, 12], [13, 3, 5], [14, 44, 40], [15, 30, 22], [16, 22, 12], [17, 37, 30]],
    });
    // Oficina D, revisado (5 %)
    await conteo({
        bodegaId: 4, responsableId: 6, inicio: en(-3, 9), fin: en(-3, 13), estado: 'Revisado', iniciadoEn: en(-3, 9, 5),
        finalizadoEn: en(-3, 12, 40), cierre: 'operador', aprobadoPor: 1, aprobadoEn: en(-3, 14),
        lineas: [[4, 29, 25], [18, 45, 48], [19, 66, 66]],
    });

    const reporte = (p, tipo, unidades, descripcion, usuarioId, creadoEn, estado, decidido) => run(
        'INSERT INTO reportes (productoId, tipo, unidades, descripcion, usuarioId, creadoEn, estado, decididoPor, decididoEn) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
        [p, tipo, unidades, descripcion, usuarioId, creadoEn, estado, decidido ? 1 : null, decidido ?? null],
    );
    await reporte(1, 'Dañado', 1, 'Pantalla con rayones en la esquina inferior.', 2, en(-1, 10), 'Aprobado', en(-1, 12));
    await reporte(3, 'Vencido', 3, 'Lote con fecha de caducidad pasada.', 2, ahora - 150 * MIN, 'En revisión');

    // últimas asignaciones del Escáner: Cable HDMI y Teclado USB (la guía)
    const ubica = (p, desde, hastaUbi, creadoEn) =>
        run('INSERT INTO asignaciones (productoId, desde, hasta, usuarioId, creadoEn) VALUES (?, ?, ?, 2, ?)', [p, desde, hastaUbi, creadoEn]);
    await ubica(5, null, 'P1-E02-N2', ahora - 133 * MIN);
    await ubica(7, 'P2-E01-N3', 'P2-E04-N3', ahora - 120 * MIN);

    const evento = (texto, creadoEn) => run('INSERT INTO actividad (texto, creadoEn) VALUES (?, ?)', [texto, creadoEn]);
    await evento('Ajuste aprobado en Almacén C', en(-2, 15, 20));
    await evento('María García finalizó el conteo de Bodega B', en(-1, 13, 48));
    await evento('Nuevo reporte REP-002 · Caja de cereal (Vencido)', ahora - 150 * MIN);
    await evento('Jose David Pacheco asignó P2-E04-N3 a Cable HDMI 2 m', ahora - 120 * MIN);
}
