// Cliente HTTP del backend de Inventrex (FastAPI). Es lo único que sabe de red:
// `repo.js` lo usa y las pantallas no se enteran de que los datos vienen de un servidor.
import Constants from 'expo-constants';

// El backend corre en la misma PC que Expo, así que se usa su IP para que el celular la
// encuentre. En el navegador no hay hostUri y se usa localhost.
// Para apuntar a otra máquina: pon EXPO_PUBLIC_API_URL en .env (o en app.json → extra).
const HOST = Constants.expoConfig?.hostUri?.split(':')[0] ?? 'localhost';
const PUERTO = 8000;

export const BASE =
    process.env.EXPO_PUBLIC_API_URL ??
    Constants.expoConfig?.extra?.apiUrl ??
    `http://${HOST}:${PUERTO}`;

const TIEMPO_LIMITE = 15000;

// Token de la sesión. Vive en memoria: al cerrar la app se vuelve a iniciar sesión,
// igual que antes (el prototipo tampoco recordaba la sesión).
let token = null;
export const guardarToken = (nuevo) => { token = nuevo; };
export const olvidarToken = () => { token = null; };

// Alerta que ven las pantallas cuando el servidor no se alcanza. Tiene la misma forma
// que los rechazos del backend: { ok: false, titulo, mensaje }.
const SIN_RED = {
    ok: false,
    titulo: 'Sin conexión con el servidor',
    mensaje: `No se pudo contactar a ${BASE}. Revisa que el backend esté levantado y que el celular esté en la misma red Wi-Fi.`,
};
const SESION_VENCIDA = {
    ok: false,
    titulo: 'Sesión terminada',
    mensaje: 'Vuelve a iniciar sesión.',
};

// Avisa a AppContext cuando el servidor rechaza el token, para volver al Login.
let alCaducar = () => {};
export const avisarSiCaduca = (fn) => { alCaducar = fn; };

function cabeceras(conCuerpo) {
    const h = {};
    if (conCuerpo) h['Content-Type'] = 'application/json';
    if (token) h.Authorization = `Bearer ${token}`;
    return h;
}

async function leerCuerpo(respuesta) {
    try {
        return await respuesta.json();
    } catch {
        return null;
    }
}

// Petición cruda. Devuelve { estado, cuerpo } o lanza el error de red.
async function pedir(metodo, ruta, cuerpo, opciones = {}) {
    const controlador = new AbortController();
    const limite = setTimeout(() => controlador.abort(), TIEMPO_LIMITE);
    try {
        const respuesta = await fetch(`${BASE}${ruta}`, {
            method: metodo,
            headers: opciones.formData ? cabeceras(false) : cabeceras(cuerpo !== undefined),
            body: opciones.formData ? cuerpo : cuerpo !== undefined ? JSON.stringify(cuerpo) : undefined,
            signal: controlador.signal,
        });
        return { estado: respuesta.status, cuerpo: await leerCuerpo(respuesta) };
    } finally {
        clearTimeout(limite);
    }
}

// ---------- Lecturas ----------
// Devuelven los datos tal cual. Si algo falla devuelven `respaldo` (lo que esperaba la
// pantalla cuando no había nada) y dejan el error en la consola: una lectura no debe
// tumbar la pantalla, y `useDatos` ya muestra el estado de carga.
export async function leer(ruta, respaldo = null) {
    try {
        const { estado, cuerpo } = await pedir('GET', ruta);
        if (estado === 401) {
            alCaducar();
            return respaldo;
        }
        if (estado === 404) return respaldo;
        if (estado >= 400) {
            console.error(`GET ${ruta} → ${estado}`, cuerpo);
            return respaldo;
        }
        return cuerpo;
    } catch (error) {
        console.error(`GET ${ruta}`, error);
        return respaldo;
    }
}

// ---------- Comandos ----------
// Devuelven siempre { ok: true, ... } o { ok: false, titulo, mensaje }, la misma forma
// que tenían los comandos de repo.js cuando los datos estaban en el celular.
export async function mandar(metodo, ruta, cuerpo, opciones = {}) {
    try {
        const { estado, cuerpo: datos } = await pedir(metodo, ruta, cuerpo, opciones);
        if (estado === 401) {
            // En el login un 401 es "credenciales incorrectas", no una sesión caducada:
            // su cuerpo ya trae el título y el mensaje que debe ver quien intenta entrar.
            if (ruta !== '/auth/login') alCaducar();
            return datos?.titulo ? datos : SESION_VENCIDA;
        }
        // 409 es una regla de negocio: el cuerpo ya trae el título y el mensaje exactos.
        if (datos && typeof datos.ok === 'boolean') return datos;
        if (estado >= 400) {
            console.error(`${metodo} ${ruta} → ${estado}`, datos);
            return {
                ok: false,
                titulo: 'No se pudo completar la acción',
                mensaje: `El servidor respondió con un error (HTTP ${estado}).`,
            };
        }
        return { ok: true, ...(datos ?? {}) };
    } catch (error) {
        console.error(`${metodo} ${ruta}`, error);
        return SIN_RED;
    }
}

// ---------- Subir la foto de un reporte ----------
// La foto viene de expo-image-picker como un file:// del teléfono: se sube aparte y el
// servidor devuelve la ruta que se manda luego en el reporte.
export async function subirFoto(uri) {
    const formulario = new FormData();
    // En web el uri es un blob y hay que leerlo; el tipo viene en el propio blob.
    if (uri.startsWith('blob:') || uri.startsWith('data:')) {
        const blob = await (await fetch(uri)).blob();
        const extension = (blob.type.split('/')[1] ?? 'jpeg').replace('jpeg', 'jpg');
        formulario.append('archivo', blob, `evidencia.${extension}`);
    } else {
        // En el celular basta con { uri, name, type }; la extensión sale del archivo.
        const extension = (uri.split('?')[0].split('.').pop() ?? 'jpg').toLowerCase();
        const tipo = extension === 'png' ? 'image/png' : extension === 'webp' ? 'image/webp' : 'image/jpeg';
        formulario.append('archivo', { uri, name: `evidencia.${extension}`, type: tipo });
    }
    return mandar('POST', '/reportes/foto', formulario, { formData: true });
}

// Arma "?texto=x&bodegaId=2" descartando lo que no se envía
export function consulta(params) {
    const partes = Object.entries(params)
        .filter(([, v]) => v !== undefined && v !== null && v !== '' && v !== false)
        .map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(v)}`);
    return partes.length ? `?${partes.join('&')}` : '';
}
