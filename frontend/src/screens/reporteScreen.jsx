import { useEffect, useRef, useState } from 'react';
import { Image, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import * as Location from 'expo-location';
import { Accelerometer } from 'expo-sensors';
import { colores } from '../theme';
import { useApp, useDatos } from '../context/AppContext';
import { crearReporte, listarProductos, listarReportes } from '../data/repo.js';
import { fechaCorta, norm } from '../logica/inventario.js';
import { Boton, BotonVolver, Campo, Chip, Chips, Eyebrow, Insignia, Pantalla, Stepper, Tarjeta, Titulo, tx } from '../components/ui';

const TIPOS = ['Dañado', 'Vencido', 'Incompleto', 'Otro'];
const MAX_CHIPS = 8;

export default function ReporteScreen({ params }) {
    const { usuario, volver, alertar, hacer } = useApp();
    const desdeConteo = params.desdeConteo ?? null;
    const productos = useDatos(() => listarProductos({ soloActivos: true }));
    const reportes = useDatos(() => listarReportes({ usuarioId: usuario.id })); // RN-58

    const [productoId, setProductoId] = useState(params.productoId ?? null);
    const [buscar, setBuscar] = useState('');
    const [tipo, setTipo] = useState('');
    const [unidades, setUnidades] = useState(1);
    const [descripcion, setDescripcion] = useState('');
    const [imagen, setImagen] = useState(null);
    const [ubicacion, setUbicacion] = useState(null);
    const [consultando, setConsultando] = useState(false);
    const [aceleracion, setAceleracion] = useState({ x: 0, y: 0, z: 0 });
    const [movimiento, setMovimiento] = useState(false);
    const magnitudAnterior = useRef(null);

    // Detector de movimiento brusco: cambio de más de 0.35 g entre una lectura y la siguiente
    useEffect(() => {
        if (Platform.OS === 'web') return undefined;
        Accelerometer.setUpdateInterval(500);
        const suscripcion = Accelerometer.addListener((datos) => {
            const magnitud = Math.sqrt(datos.x ** 2 + datos.y ** 2 + datos.z ** 2);
            setMovimiento(magnitudAnterior.current !== null && Math.abs(magnitud - magnitudAnterior.current) > 0.35);
            setAceleracion(datos);
            magnitudAnterior.current = magnitud;
        });
        return () => suscripcion.remove();
    }, []);

    const elegido = productos?.find((p) => p.id === productoId) ?? null;
    const sinTope = !!desdeConteo?.ciego; // en un conteo ciego no se conoce el stock (RN-52)
    const t = norm(buscar.trim());
    // chips: el elegido primero, luego los de la bodega del operador, y el buscador llega a los demás
    const visibles = (productos ?? [])
        .filter((p) => p.id !== productoId && (!t || norm(`${p.nombre} ${p.codigo}`).includes(t)))
        .sort((a, b) => (a.bodegaId === usuario.bodegaId ? 0 : 1) - (b.bodegaId === usuario.bodegaId ? 0 : 1))
        .slice(0, MAX_CHIPS - (elegido ? 1 : 0));
    const chips = elegido ? [elegido, ...visibles] : visibles;

    function elegir(p) {
        setProductoId(p.id);
        setUnidades(1);
    }

    async function tomarFoto() {
        try {
            const permiso = await ImagePicker.requestCameraPermissionsAsync();
            if (!permiso.granted) return alertar('Permiso denegado para acceder a la cámara.', 'No se puede acceder a la cámara.');
            const r = await ImagePicker.launchCameraAsync({ allowsEditing: true, aspect: [4, 3], quality: 0.8 });
            if (!r.canceled) setImagen(r.assets[0].uri);
        } catch (error) {
            console.error('Error al tomar la foto:', error);
            alertar('Error al tomar la foto.', 'Ocurrió un error al intentar tomar la foto.');
        }
    }
    async function elegirDeGaleria() {
        try {
            const permiso = await ImagePicker.requestMediaLibraryPermissionsAsync();
            if (!permiso.granted) return alertar('Permiso denegado para acceder a la galería.', 'No se puede acceder a la galería de imágenes.');
            const r = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], allowsEditing: true, aspect: [4, 3], quality: 0.8 });
            if (!r.canceled) setImagen(r.assets[0].uri);
        } catch (error) {
            console.error('Error al seleccionar la imagen:', error);
            alertar('Error al seleccionar la imagen.', 'Ocurrió un error al intentar seleccionar la imagen.');
        }
    }
    async function obtenerUbicacion() {
        try {
            setConsultando(true);
            const permiso = await Location.requestForegroundPermissionsAsync();
            if (permiso.status !== 'granted') return alertar('Permiso requerido', 'Autoriza el acceso a tu ubicación para continuar.');
            const p = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
            setUbicacion({ latitud: p.coords.latitude, longitud: p.coords.longitude, precision: p.coords.accuracy });
        } catch {
            alertar('Ubicación no disponible', 'No se pudo obtener la ubicación actual.');
        } finally {
            setConsultando(false);
        }
    }

    async function enviar() {
        // `usuarioId` y la hora las pone el servidor con el token de la sesión
        const r = await hacer(crearReporte({
            productoId, tipo, unidades, descripcion, foto: imagen, sinTope, conteoId: desdeConteo?.conteoId,
            latitud: ubicacion?.latitud, longitud: ubicacion?.longitud, // RN-59
        }));
        if (!r.ok) return;
        setProductoId(null); setTipo(''); setDescripcion(''); setImagen(null); setUbicacion(null); setUnidades(1); setBuscar('');
        if (desdeConteo) {
            alertar('Reporte enviado.', 'El reporte quedó en revisión.', () => volver());
        } else {
            alertar('Reporte enviado.', 'El reporte quedó en revisión.');
        }
    }

    return (
        <Pantalla menu={!desdeConteo}>
            {desdeConteo ? <BotonVolver texto="Conteo" onPress={() => volver()} /> : null}
            <Titulo texto="Reportar defecto" subtitulo="Registra productos defectuosos con evidencia" />

            <Eyebrow>Producto</Eyebrow>
            <Campo placeholder="Buscar por nombre o código" value={buscar} onChangeText={setBuscar} margen={10} />
            <Chips>
                {chips.map((p) => <Chip key={p.id} texto={p.nombre} subtitulo={`${p.codigo} · ${p.bodega}`} activo={p.id === productoId} onPress={() => elegir(p)} />)}
                {!chips.length ? <Text style={tx.pequeno}>Sin productos con ese nombre.</Text> : null}
            </Chips>

            <Eyebrow>Tipo de defecto</Eyebrow>
            <Chips>{TIPOS.map((x) => <Chip key={x} texto={x} activo={tipo === x} onPress={() => setTipo(x)} />)}</Chips>

            <Eyebrow>Unidades afectadas</Eyebrow>
            <Tarjeta style={{ marginBottom: 18, alignItems: 'center' }}>
                <Stepper valor={unidades} onChange={setUnidades} min={1} max={sinTope || !elegido ? 99999 : Math.max(1, elegido.stock)} />
                <Text style={[tx.pequeno, { marginTop: 6 }]}>{sinTope ? 'El máximo se valida al aprobar' : elegido ? `Máximo ${elegido.stock} u (stock del sistema)` : 'Elige primero el producto'}</Text>
            </Tarjeta>

            <Eyebrow>Descripción</Eyebrow>
            <Campo placeholder="Describe el defecto encontrado" value={descripcion} onChangeText={setDescripcion} multilinea margen={18} />

            <Eyebrow>Evidencia fotográfica</Eyebrow>
            <View style={estilos.fila}>
                <View style={{ flex: 1 }}><Boton variante="contorno" texto="Tomar foto" onPress={tomarFoto} /></View>
                <View style={{ flex: 1 }}><Boton variante="contorno" texto="Galería" onPress={elegirDeGaleria} /></View>
            </View>
            {imagen ? (
                <Tarjeta style={{ padding: 12, marginTop: 12 }}>
                    <Text style={[tx.pequeno, { marginBottom: 8 }]}>Imagen seleccionada</Text>
                    <Image source={{ uri: imagen }} style={estilos.vista} />
                    <Pressable onPress={() => setImagen(null)} accessibilityRole="button" style={{ marginTop: 10 }}>
                        <Text style={estilos.quitar}>✕ Quitar imagen</Text>
                    </Pressable>
                </Tarjeta>
            ) : null}

            <View style={{ height: 12 }} />
            <Boton variante="contorno" texto={consultando ? 'Obteniendo ubicación...' : 'Obtener ubicación'} onPress={obtenerUbicacion} disabled={consultando} />
            {ubicacion ? (
                <Tarjeta style={{ marginTop: 10, padding: 12 }}>
                    <Text style={tx.fuerte}>Latitud: {ubicacion.latitud.toFixed(6)}</Text>
                    <Text style={tx.fuerte}>Longitud: {ubicacion.longitud.toFixed(6)}</Text>
                    <Text style={tx.pequeno}>Precisión aproximada: {ubicacion.precision == null ? 'Desconocida' : `${Math.round(ubicacion.precision)} metros`}</Text>
                </Tarjeta>
            ) : null}

            <Tarjeta style={{ marginTop: 10, padding: 12 }}>
                <Text style={tx.fuerte}>Detector de movimiento</Text>
                <Text style={tx.pequeno}>{Platform.OS === 'web' ? 'No disponible en navegador' : movimiento ? 'Movimiento detectado' : 'Sin movimiento brusco'}</Text>
                {Platform.OS !== 'web' ? (
                    <Text style={tx.pequeno}>X: {aceleracion.x.toFixed(2)} · Y: {aceleracion.y.toFixed(2)} · Z: {aceleracion.z.toFixed(2)} g</Text>
                ) : null}
            </Tarjeta>

            <View style={{ height: 8 }} />
            <Boton texto="Enviar reporte" radio={16} onPress={enviar} />

            <Text style={[tx.h2, { marginTop: 28, marginBottom: 12 }]}>Reportes enviados</Text>
            <View style={{ gap: 12 }}>
                {(reportes ?? []).map((r) => (
                    <Tarjeta key={r.id}>
                        <View style={estilos.cabecera}>
                            <Text style={estilos.codigo}>{r.codigo}</Text>
                            <Insignia texto={r.estado} estado={r.estado === 'Aprobado' || r.estado === 'Rechazado' || r.estado === 'En revisión' ? r.estado : 'Defecto'} />
                        </View>
                        <Text style={[tx.tituloTarjeta, { marginTop: 8 }]}>{r.producto} · {r.tipo} · {r.unidades} u</Text>
                        <Text style={[tx.cuerpo, { marginTop: 4 }]}>{r.descripcion}</Text>
                        {r.estado === 'Rechazado' && r.motivo ? <Text style={[tx.pequeno, { color: colores.grisOscuro, marginTop: 6 }]}>Motivo: {r.motivo}</Text> : null}
                        {r.foto ? <Image source={{ uri: r.foto }} style={estilos.miniatura} /> : null}
                        <Text style={[tx.pequeno, { marginTop: 8 }]}>{fechaCorta(r.creadoEn)}</Text>
                    </Tarjeta>
                ))}
                {reportes && !reportes.length ? <Text style={tx.pequeno}>Todavía no has enviado reportes.</Text> : null}
            </View>
        </Pantalla>
    );
}

const estilos = StyleSheet.create({
    fila: { flexDirection: 'row', gap: 10 },
    vista: { width: '100%', aspectRatio: 4 / 3, borderRadius: 12 },
    quitar: { fontSize: 13, fontWeight: '700', color: colores.rojo, textAlign: 'center' },
    cabecera: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
    codigo: { fontSize: 12, fontWeight: '700', letterSpacing: 0.5, color: colores.gris },
    miniatura: { width: '100%', height: 140, borderRadius: 12, marginTop: 10 },
});
