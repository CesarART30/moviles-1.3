import { StyleSheet, Text, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import Constants, { ExecutionEnvironment } from 'expo-constants';

import { AppProvider, PESTANAS, useApp } from './src/context/AppContext';
import { SolicitudesProvider } from './src/context/SolicitudesContext';
import Fondo from './src/components/fondo';
import MenuInferior from './src/components/menuInferior';
import FormularioSolicitud from './src/components/FormularioSolicitud';
import ListaSolicitudes from './src/components/ListaSolicitudes';
import { BotonVolver, Pantalla, Titulo } from './src/components/ui';
import LoginScreen from './src/screens/loginScreen';
import InicioScreen from './src/screens/inicioScreen';
import InventarioScreen from './src/screens/solicitudScreen';
import ConteoScreen from './src/screens/conteoScreen';
import EscanerScreen from './src/screens/escanerScreen';
import MapaScreen from './src/screens/mapaScreen';
import ReporteScreen from './src/screens/reporteScreen';
import GestionScreen from './src/screens/perfilScreen';
import { MasScreen, PanelScreen } from './src/screens/admin/panel';
import ConteosScreen from './src/screens/admin/conteos';
import ProgramarScreen from './src/screens/admin/programar';
import RevisionScreen from './src/screens/admin/revision';
import { AprobarScreen, DetalleReporteScreen } from './src/screens/admin/reportes';
import { ProductoFormScreen, ProductosScreen } from './src/screens/admin/productos';
import { UsuarioFormScreen, UsuariosScreen } from './src/screens/admin/usuarios';
import { BodegaFormScreen, BodegasScreen } from './src/screens/admin/bodegas';
import PublicacionesAPI from './src/screens/PublicacionesAPI';
import AutenticacionToken from './src/screens/AutenticacionToken';

// Expo Go (Android) no trae los módulos nativos de push y expo-notifications se cae al importarse.
// Por eso la pantalla de avisos solo se carga en la app de desarrollo (APK de EAS).
const enExpoGo = Constants.executionEnvironment === ExecutionEnvironment.StoreClient;
const NotificacionesPush = enExpoGo ? null : require('./src/screens/NotificacionesPush').default;

// Prácticas de la materia: se abren desde Inicio y llevan "← Inicio" en lugar del menú
function Consulta() {
    const { volver } = useApp();
    return <PublicacionesAPI volver={() => volver()} />;
}
function Token() {
    const { volver } = useApp();
    return <AutenticacionToken volver={() => volver()} />;
}
function Solicitudes() {
    const { volver } = useApp();
    return (
        <Pantalla>
            <BotonVolver texto="Inicio" onPress={() => volver()} />
            <Titulo texto="Solicitudes sin conexión" subtitulo="Se guardan en el teléfono, sin internet" />
            <FormularioSolicitud />
            <ListaSolicitudes />
        </Pantalla>
    );
}
function Avisos() {
    const { volver } = useApp();
    return NotificacionesPush ? (
        <NotificacionesPush />
    ) : (
        <Pantalla>
            <BotonVolver texto="Inicio" onPress={() => volver()} />
            <Titulo texto="Avisos" subtitulo="No disponibles en Expo Go: ábrelos en la app de desarrollo (APK)." />
        </Pantalla>
    );
}

const PANTALLAS = {
    inicio: InicioScreen,
    inventario: InventarioScreen,
    conteo: ConteoScreen,
    escaner: EscanerScreen,
    mapa: MapaScreen,
    reporte: ReporteScreen,
    gestion: GestionScreen,
    // administrador
    panel: PanelScreen,
    conteos: ConteosScreen,
    programar: ProgramarScreen,
    revision: RevisionScreen,
    aprobar: AprobarScreen,
    detalleReporte: DetalleReporteScreen,
    mas: MasScreen,
    productos: ProductosScreen,
    productoForm: ProductoFormScreen,
    usuarios: UsuariosScreen,
    usuarioForm: UsuarioFormScreen,
    bodegas: BodegasScreen,
    bodegaForm: BodegaFormScreen,
    consulta: Consulta,
    token: Token,
    solicitudes: Solicitudes,
    avisos: Avisos,
};

function Raiz() {
    const { db, fallo, usuario, pila, pestana, enPestana } = useApp();

    if (fallo || !db) {
        return (
            <View style={estilos.centro}>
                <Text style={estilos.mensaje}>
                    {fallo ? 'No se pudo abrir la base de datos.' : 'Abriendo la base de datos…'}
                </Text>
            </View>
        );
    }
    if (!usuario) return <LoginScreen />;

    return (
        <>
            {pila.map((entrada, i) => {
                const Pantalla = PANTALLAS[entrada.clave];
                const arriba = i === pila.length - 1;
                // las pantallas de abajo siguen montadas (conservan lo que se escribió) pero ocultas.
                // El menú va dentro de la de arriba: así las hojas (zIndex 50) quedan por encima de él.
                return (
                    <View key={entrada.id} style={[StyleSheet.absoluteFill, !arriba && { display: 'none' }]}>
                        <Pantalla params={entrada.params} />
                        {arriba && enPestana ? (
                            <MenuInferior opciones={PESTANAS[usuario.rol]} pantallaActual={pila[0].clave} cambiarPantalla={pestana} />
                        ) : null}
                    </View>
                );
            })}
        </>
    );
}

export default function App() {
    return (
        <View style={estilos.contenedor}>
            <StatusBar style="dark" />
            <Fondo />
            <SolicitudesProvider>
                <AppProvider>
                    <Raiz />
                </AppProvider>
            </SolicitudesProvider>
        </View>
    );
}

const estilos = StyleSheet.create({
    contenedor: { flex: 1 },
    centro: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24 },
    mensaje: { fontSize: 14, color: '#71717a' },
});
