// Estado compartido de Inventrex: base de datos, sesión, navegación con pila, alertas y avisos.
// La app no usa React Navigation: una pila de pantallas alcanza (ponytail: sin animaciones de transición).
import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { BackHandler, StyleSheet, View } from 'react-native';
import { abrirBaseLocal } from '../data/baseLocal';
import { sincronizar } from '../data/repo.js';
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
    const [db, setDb] = useState(null);
    const [fallo, setFallo] = useState(false);
    const [usuario, setUsuario] = useState(null);
    const [pila, setPila] = useState([]);
    const [version, setVersion] = useState(0);
    const [alerta, setAlerta] = useState(null);
    const [aviso, setAviso] = useState(null);
    const ids = useRef(0);
    const temporizadorAviso = useRef(null);

    // Cada cambio en la base sube la versión y las pantallas vuelven a consultar
    const refrescar = useCallback(() => setVersion((v) => v + 1), []);

    useEffect(() => {
        let vivo = true;
        abrirBaseLocal()
            .then(async (conexion) => {
                await sincronizar(conexion, Date.now()); // cierra lo que venció mientras la app estaba cerrada (RN-64)
                if (vivo) setDb(conexion);
            })
            .catch((error) => {
                console.error(error);
                if (vivo) setFallo(true);
            });
        return () => { vivo = false; };
    }, []);

    const sincronizarYa = useCallback(async () => {
        if (db && (await sincronizar(db, Date.now())) > 0) refrescar();
    }, [db, refrescar]);

    useEffect(() => {
        if (!db) return undefined;
        const id = setInterval(sincronizarYa, 15000);
        return () => clearInterval(id);
    }, [db, sincronizarYa]);

    // ---------- Navegación ----------
    const entrar = (u) => {
        setUsuario(u);
        setPila([{ id: ++ids.current, clave: INICIO[u.rol], params: {} }]);
    };
    const salir = () => { setUsuario(null); setPila([]); setAviso(null); };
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
    // Ejecuta un comando de repo.js: si falla muestra su alerta, si sale bien refresca las pantallas
    const hacer = async (promesa) => {
        const r = await promesa;
        if (r.ok) refrescar(); else alertar(r.titulo, r.mensaje);
        return r;
    };

    const enPestana = !!usuario && pila.length === 1 && PESTANAS[usuario.rol].some((p) => p.ruta === pila[0].clave);

    const valor = {
        db, fallo, usuario, pila, version, refrescar, sincronizarYa,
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

// Consulta a la base que se repite cuando algo cambia. Devuelve null mientras llega el primer resultado.
export function useDatos(consulta, deps = []) {
    const { db, version } = useApp();
    const [datos, setDatos] = useState(null);
    const ultima = useRef(consulta);
    ultima.current = consulta;
    useEffect(() => {
        let vivo = true;
        ultima.current(db)
            .then((d) => { if (vivo) setDatos(d); })
            .catch((error) => console.error(error));
        return () => { vivo = false; };
    }, [db, version, ...deps]);
    return datos;
}

const estilos = StyleSheet.create({ raiz: { flex: 1 } });
