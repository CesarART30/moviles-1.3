// Todas las consultas y comandos de Inventrex contra el backend en Laravel (API REST + PostgreSQL).
//
// Los nombres y las respuestas son los mismos que cuando los datos vivían en SQLite dentro
// del celular: las lecturas devuelven datos simples y los comandos devuelven { ok: true, ... }
// o { ok: false, titulo, mensaje } con el texto exacto de la alerta que debe ver el usuario.
// Lo que cambió: ya no se pasa la conexión (`db`) y las reglas de negocio (RN-01 a RN-66) las
// decide el servidor, que también pone la hora y conoce al usuario por su token.
//
// El contrato de cada ruta está en backend/README.md (y en backend/routes/api.php).
import { consulta, guardarToken, leer, mandar, olvidarToken, subirFoto } from './api.js';

// ---------- Sesión y usuarios ----------
export async function iniciarSesion(correo, clave) {
    const r = await mandar('POST', '/auth/login', { correo: correo ?? '', clave: clave ?? '' });
    if (r.ok) guardarToken(r.token);
    return r;
}
// Avisa al servidor para que invalide el token (Sanctum) y lo olvida aquí. La cabecera con el
// token se arma al llamar a `mandar`, antes de olvidarlo, así que no hace falta esperar la respuesta.
export const cerrarSesion = () => {
    mandar('POST', '/auth/logout');
    olvidarToken();
};

export const listarUsuarios = () => leer('/usuarios', []);
export const obtenerUsuario = (id) => leer(`/usuarios/${id}`);
export const guardarUsuario = (d) => mandar('POST', '/usuarios', d);
// `yoId` ya no se manda: el servidor sabe quién pide por el token (así nadie se desactiva solo)
export const cambiarActivoUsuario = (id, activo) => mandar('PATCH', `/usuarios/${id}/activo`, { activo: !!activo });

// ---------- Bodegas ----------
export const listarBodegas = () => leer('/bodegas', []);
export const obtenerBodega = (id) => leer(`/bodegas/${id}`);
export const guardarBodega = (d) => mandar('POST', '/bodegas', d);

// ---------- Productos ----------
export const obtenerProducto = (id) => leer(`/productos/${id}`);
export const buscarPorBarras = (barras) => leer(`/productos/barras/${encodeURIComponent(barras)}`);
export const listarProductos = ({ texto = '', bodegaId = null, soloActivos = false } = {}) =>
    leer(`/productos${consulta({ texto, bodegaId, soloActivos })}`, []);

// El formulario de producto muestra el código que va a recibir (correlativo, RN-13)
export const proximoCodigo = async () => (await leer('/productos/proximo-codigo'))?.codigo ?? null;

export const guardarProducto = (d) => mandar('POST', '/productos', d);
export const cambiarActivoProducto = (id, activo) =>
    mandar('PATCH', `/productos/${id}/activo`, { activo: !!activo });

// RN-28: el escáner solo asigna productos registrados, de la bodega del operador y activos.
// La bodega del operador la toma el servidor del token, no hace falta mandarla.
export const validarEscaneo = (barras) => mandar('GET', `/productos/escaneo/${encodeURIComponent(barras)}`);

export const asignarUbicacion = ({ productoId, ubicacion }) =>
    mandar('POST', '/productos/ubicacion', { productoId, ubicacion });

// Las 3 asignaciones más recientes del usuario (pie de la hoja del escáner)
export const ultimasAsignaciones = () => leer('/productos/ubicacion/ultimas', []);

// ---------- Conteos ----------
export const listarConteos = () => leer('/conteos', []);
export const obtenerConteo = (id) => leer(`/conteos/${id}`);

// Lectura que manda un cuerpo: el alcance "seleccion" puede traer una lista larga de productos
async function leerConCuerpo(ruta, cuerpo, respaldo) {
    const r = await mandar('POST', ruta, cuerpo);
    return r.ok === false ? respaldo : r;
}

// "Se contarán 41 productos en 23 estantes · 6 h"
export const contarAlcance = (d) => leerConCuerpo('/conteos/alcance', d, { productos: 0, estantes: 0 });

// `editandoId`: reprograma un conteo que sigue en estado Programado (RN-48)
export const programarConteo = (d, editandoId = null) =>
    editandoId ? mandar('PUT', `/conteos/${editandoId}`, d) : mandar('POST', '/conteos', d);

export const cancelarConteo = (id) => mandar('DELETE', `/conteos/${id}`);
export const iniciarConteo = (id) => mandar('POST', `/conteos/${id}/iniciar`);

export const guardarLinea = ({ conteoId, productoId, contado, observacion }) =>
    mandar('POST', `/conteos/${conteoId}/lineas`, { productoId, contado, observacion });

export const finalizarConteo = (id) => mandar('POST', `/conteos/${id}/finalizar`);

// Cierra los conteos cuyo tiempo se agotó (RN-26, RN-53). Devuelve cuántos cerró.
export async function sincronizar() {
    const r = await mandar('POST', '/sincronizar');
    return r.ok ? r.cerrados : 0;
}

export const aprobarAjuste = (id) => mandar('POST', `/conteos/${id}/aprobar`);
export const pedirReconteo = (id, productoIds, motivo) =>
    mandar('POST', `/conteos/${id}/reconteo`, { productoIds: productoIds ?? [], motivo: motivo ?? '' });

// ---------- Reportes de defecto ----------
// `usuarioId` solo dice "quiero los míos": el servidor nunca entrega los reportes de otro
// operador, aunque se le pida (RN-58).
export const listarReportes = ({ usuarioId = null, estado = null, conteoId = null } = {}) =>
    leer(`/reportes${consulta({ mios: !!usuarioId, estado, conteoId })}`, []);

export const obtenerReporte = (id) => leer(`/reportes/${id}`);

// La foto llega como un file:// del teléfono: primero se sube y luego se manda su ruta.
export async function crearReporte({ foto, ...d }) {
    if (!foto) return mandar('POST', '/reportes', { ...d, foto: null });
    const subida = await subirFoto(foto);
    if (!subida.ok) return subida;
    return mandar('POST', '/reportes', { ...d, foto: subida.ruta });
}

export const aprobarReporte = (id) => mandar('POST', `/reportes/${id}/aprobar`);
export const rechazarReporte = (id, motivo) =>
    mandar('POST', `/reportes/${id}/rechazar`, { motivo: motivo ?? '' });

// ---------- Panel, mapa, gestión, inicio ----------
export const ultimosPorBodega = () => leer('/tablero/bodegas', []);
export const datosPanel = () => leer('/tablero/panel');
export const datosMapa = (bodegaId, ocultarCiego) =>
    leer(`/tablero/mapa/${bodegaId}${consulta({ ocultarCiego })}`);
export const datosInicio = () => leer('/tablero/inicio');
export const totalesAdmin = () => leer('/tablero/totales');

// Botón "Restablecer datos de ejemplo" del Panel: vuelve a sembrar la base del servidor
export const restablecerEjemplo = () => mandar('POST', '/restablecer');
