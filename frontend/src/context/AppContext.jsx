// Estado compartido de Inventrex: sesión, navegación con pila, alertas y avisos.
// Los datos viven en el backend (ver `src/data/api.js`); aquí solo se guarda quién entró.
// La app no usa React Navigation: una pila de pantallas alcanza (ponytail: sin animaciones de transición).
import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { BackHandler, StyleSheet, View } from 'react-native';
import { avisarSiCaduca } from '../data/api.js';
import { cerrarSesion, sincronizar } from '../data/repo.js';
import { AlertaVista, AvisoVista } from '../components/ui';

const Ctx = createContext(null);

export function useApp() {
    const contexto = useContext(Ctx);
    if (!contexto) throw new Error('useApp debe usarse dentro de AppProvider.');
    return contexto;
}

export const INICIO = { Operador: 'inicio', Administrador: 'panel' };
// Pestañas del menú inferior de cada rol (sección 5.3 de la guía)
export const PESTANAS = {
    Operador: [
        { ruta: 'inicio', texto: 'Inicio' },
        { ruta: 'inventario', texto: 'Inventario' },
        { ruta: 'reporte', texto: 'Reportes' },
        { ruta: 'gestion', texto: 'Gestión' },
    ],
    Administrador: [
        { ruta: 'panel', texto: 'Panel' },
        { ruta: 'conteos', texto: 'Conteos' },
        { ruta: 'aprobar', texto: 'Aprobar' },
        { ruta: 'mas', texto: 'Más' },
    ],
};

export function AppProvider({ children }) {
    const [usuario, setUsuario] = useState(null);
    const [pila, setPila] = useState([]);
    const [version, setVersion] = useState(0);
    const [alerta, setAlerta] = useState(null);
    const [aviso, setAviso] = useState(null);
    const ids = useRef(0);
    const temporizadorAviso = useRef(null);
    const usuarioRef = useRef(null);
    usuarioRef.current = usuario;

    // Cada cambio en los datos sube la versión y las pantallas vuelven a consultar
    const refrescar = useCallback(() => setVersion((v) => v + 1), []);

    const sincronizarYa = useCallback(async () => {
        if ((await sincronizar()) > 0) refrescar();
    }, [refrescar]);

    // Pide al servidor cerrar lo que venció (RN-64). Antes lo hacía el celular con su propio
    // reloj; ahora manda el del servidor, que es el mismo para todos los teléfonos.
    useEffect(() => {
        if (!usuario) return undefined;
        sincronizarYa();
        const id = setInterval(sincronizarYa, 15000);
        return () => clearInterval(id);
    }, [usuario, sincronizarYa]);

    // ---------- Navegación ----------
    const entrar = (u) => {
        setUsuario(u);
        setPila([{ id: ++ids.current, clave: INICIO[u.rol], params: {} }]);
    };
    const salir = () => {
        cerrarSesion(); // olvida el token: la próxima petición vuelve a pedir Login
        setUsuario(null);
        setPila([]);
        setAviso(null);
    };
    const ir = (clave, params = {}) => setPila((p) => [...p, { id: ++ids.current, clave, params }]);
    // `retorno` queda en los params de la pantalla a la que se vuelve (así el Escáner le entrega el código leído)
    const volver = (retorno) => setPila((p) => {
        if (p.length < 2) return p;
        const resto = p.slice(0, -1);
        if (retorno) {
            const tope = resto[resto.length - 1];
            resto[resto.length - 1] = { ...tope, params: { ...tope.params, retorno: { ...retorno, n: ++ids.current } } };
        }
        return resto;
    });
    const pestana = (clave, params = {}) => setPila([{ id: ++ids.current, clave, params }]);

    useEffect(() => {
        const sub = BackHandler.addEventListener('hardwareBackPress', () => {
            if (!usuario) return false;
            if (pila.length > 1) { volver(); return true; }
            if (pila[0]?.clave !== INICIO[usuario.rol]) { pestana(INICIO[usuario.rol]); return true; }
            return false;
        });
        return () => sub.remove();
    }, [usuario, pila]);

    // ---------- Alertas y avisos ----------
    const alertar = (titulo, mensaje, onAceptar) => setAlerta({ titulo, mensaje, onAceptar });
    const confirmar = (titulo, mensaje, accion, onAceptar, peligro = true) => setAlerta({ titulo, mensaje, accion, peligro, onAceptar });
    const avisar = (texto) => {
        setAviso(texto);
        clearTimeout(temporizadorAviso.current);
        temporizadorAviso.current = setTimeout(() => setAviso(null), 1500);
    };
    // Si el servidor rechaza el token (expiró o el administrador desactivó la cuenta),
    // se cierra la sesión y la app vuelve al Login en lugar de quedarse con pantallas vacías.
    useEffect(() => {
        avisarSiCaduca(() => {
            if (!usuarioRef.current) return;
            salir();
            alertar('Sesión terminada', 'Vuelve a iniciar sesión.');
        });
    }, []);

    // Ejecuta un comando de repo.js: si falla muestra su alerta, si sale bien refresca las pantallas
    const hacer = async (promesa) => {
        const r = await promesa;
        if (r.ok) refrescar(); else alertar(r.titulo, r.mensaje);
        return r;
    };

    const enPestana = !!usuario && pila.length === 1 && PESTANAS[usuario.rol].some((p) => p.ruta === pila[0].clave);

    const valor = {
        usuario, pila, version, refrescar, sincronizarYa,
        entrar, salir, ir, volver, pestana, alertar, confirmar, avisar, hacer, enPestana,
    };
    return (
        <Ctx.Provider value={valor}>
            <View style={estilos.raiz}>
                {children}
                <AlertaVista alerta={alerta} cerrar={() => setAlerta(null)} />
                <AvisoVista aviso={aviso} conMenu={enPestana} />
            </View>
        </Ctx.Provider>
    );
}

// Hora actual que se actualiza sola (para los cronómetros)
export function useAhora(ms = 1000) {
    const [ahora, setAhora] = useState(Date.now());
    useEffect(() => {
        const id = setInterval(() => setAhora(Date.now()), ms);
        return () => clearInterval(id);
    }, [ms]);
    return ahora;
}

// Milisegundos que faltan para `fin` (null si no hay). Al llegar a cero pide cerrar lo vencido (RN-64).
export function useRestante(fin) {
    const { sincronizarYa } = useApp();
    const ahora = useAhora(1000);
    const resta = fin == null ? null : Math.max(0, fin - ahora);
    const avisado = useRef(false);
    useEffect(() => { avisado.current = false; }, [fin]);
    useEffect(() => {
        if (resta === 0 && !avisado.current) {
            avisado.current = true;
            sincronizarYa();
        }
    }, [resta, sincronizarYa]);
    return resta;
}

// Consulta al backend que se repite cuando algo cambia. Devuelve null mientras llega el
// primer resultado, así las pantallas siguen mostrando su estado de carga como antes.
export function useDatos(consulta, deps = []) {
    const { version } = useApp();
    const [datos, setDatos] = useState(null);
    const ultima = useRef(consulta);
    ultima.current = consulta;
    useEffect(() => {
        let vivo = true;
        Promise.resolve(ultima.current())
            .then((d) => { if (vivo) setDatos(d); })
            .catch((error) => console.error(error));
        return () => { vivo = false; };
    }, [version, ...deps]);
    return datos;
}

const estilos = StyleSheet.create({ raiz: { flex: 1 } });
