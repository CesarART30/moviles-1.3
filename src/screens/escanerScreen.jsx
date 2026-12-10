import { useEffect, useRef, useState } from 'react';
import { StyleSheet, Pressable, Text, View } from 'react-native';
import { colores, vidrioOscuro } from '../theme';
import { useApp, useDatos } from '../context/AppContext';
import { asignarUbicacion, obtenerBodega, ultimasAsignaciones, validarEscaneo } from '../data/repo.js';
import { codigoUbicacion, esBarras, hora24, leerUbicacion, ubicacionExiste } from '../logica/inventario.js';
import { Boton, BotonVolver, Campo, Chip, Eyebrow, Hoja, tx } from '../components/ui';

// expo-camera se pide aquí y no arriba: si la app instalada no trae el módulo nativo, queda la entrada manual.
let camara = null;
try {
    camara = require('expo-camera');
} catch {
    camara = null;
}

// Pide el permiso al abrirse y lee EAN-13, QR y Code 128. Avisa si la cámara quedó lista o denegada.
function Visor({ onCodigo, onEstado }) {
    const { CameraView, useCameraPermissions } = camara;
    const [permiso, pedir] = useCameraPermissions();
    const [pedido, setPedido] = useState(false);
    const ultimo = useRef({ dato: null, hora: 0 });

    useEffect(() => {
        if (!permiso) return;
        if (permiso.granted) return onEstado('concedido');
        if (pedido) return onEstado('denegado');
        setPedido(true);
        pedir().then((r) => { if (!r.granted) onEstado('denegado'); });
    }, [permiso]);

    if (!permiso?.granted) return null;
    return (
        <CameraView
            style={StyleSheet.absoluteFill}
            facing="back"
            barcodeScannerSettings={{ barcodeTypes: ['ean13', 'qr', 'code128'] }}
            onBarcodeScanned={({ data }) => {
                // la cámara repite la misma lectura varias veces por segundo
                const ahora = Date.now();
                if (data === ultimo.current.dato && ahora - ultimo.current.hora < 2000) return;
                ultimo.current = { dato: data, hora: ahora };
                onCodigo(data);
            }}
        />
    );
}

const PASILLOS = (b) => Array.from({ length: b.pasillos }, (_, i) => i + 1);
const ESTANTES = (b) => Array.from({ length: b.estantes }, (_, i) => i + 1);
const NIVELES = (b) => Array.from({ length: b.niveles }, (_, i) => i + 1);

function FilaChips({ etiqueta, valores, activo, texto, onElegir }) {
    return (
        <View style={estilos.filaChips}>
            <Text style={[tx.etiqueta, { width: 62, paddingTop: 9 }]}>{etiqueta}</Text>
            <View style={estilos.chips}>
                {valores.map((v) => (
                    <Chip key={v} texto={texto(v)} activo={activo === v} onPress={() => onElegir(v)} style={{ paddingHorizontal: 10, paddingVertical: 7 }} />
                ))}
            </View>
        </View>
    );
}

export default function EscanerScreen({ params }) {
    const { db, usuario, volver, alertar, avisar, hacer } = useApp();
    const modo = params.modo ?? 'asignar'; // asignar (ubicación) · buscar (producto del conteo) · leer (código para el formulario)
    const [estado, setEstado] = useState(camara ? 'pendiente' : 'denegado');
    const [manual, setManual] = useState(false);
    const [texto, setTexto] = useState('');
    const [producto, setProducto] = useState(null);
    const [bodega, setBodega] = useState(null);
    const [elegida, setElegida] = useState({ p: null, e: null, n: null });
    const ocupado = useRef(false);
    const recientes = useDatos((conexion) => ultimasAsignaciones(conexion, usuario.id));

    const aviso = (titulo, mensaje) => {
        ocupado.current = true;
        alertar(titulo, mensaje, () => { ocupado.current = false; });
    };

    async function procesar(codigo) {
        const t = String(codigo).trim();
        if (producto) {
            // con la hoja abierta, la etiqueta de un estante rellena los chips
            const u = leerUbicacion(t);
            if (!u) return;
            if (!ubicacionExiste(u, bodega)) return aviso('Ubicación no válida', 'La bodega no tiene esa ubicación.');
            return setElegida(u);
        }
        if (ocupado.current) return;
        if (!esBarras(t)) return aviso('Código no válido', 'El código de barras debe tener 13 dígitos.');
        if (modo !== 'asignar') return volver({ barras: t }); // el Conteo o el formulario saben qué hacer con el código
        const r = await validarEscaneo(db, t, usuario);
        if (!r.ok) return aviso(r.titulo, r.mensaje);
        setBodega(await obtenerBodega(db, r.producto.bodegaId));
        setElegida({ p: null, e: null, n: null });
        setProducto(r.producto);
    }

    async function asignar() {
        if (!elegida.p || !elegida.e || !elegida.n) return alertar('Campos incompletos.', 'Selecciona el pasillo, el estante y el nivel.');
        const ubicacion = codigoUbicacion(elegida.p, elegida.e, elegida.n);
        const r = await hacer(asignarUbicacion(db, { productoId: producto.id, ubicacion, usuarioId: usuario.id }, Date.now()));
        if (!r.ok) return;
        setProducto(null); // vuelve al paso 1 para el siguiente producto
        avisar('Ubicación asignada');
    }

    function enviarManual() {
        const t = texto.trim();
        setManual(false);
        setTexto('');
        procesar(t);
    }

    const sinCamara = estado === 'denegado';
    const pastilla = modo === 'asignar' ? 'Paso 1 de 2 · Producto' : modo === 'buscar' ? 'Buscar producto para el conteo' : 'Leer código del producto';
    const volverA = modo === 'asignar' ? 'Inventarios' : modo === 'buscar' ? 'Conteo' : 'Producto';

    return (
        <View style={estilos.raiz}>
            {camara ? <Visor onCodigo={procesar} onEstado={setEstado} /> : null}

            <View style={estilos.superior}>
                <BotonVolver oscuro texto={volverA} onPress={() => volver()} />
                {!sinCamara ? (
                    <Pressable onPress={() => setManual(true)} accessibilityRole="button" style={[vidrioOscuro, estilos.pill]}>
                        <Text style={estilos.pillTexto}>Ingresar código</Text>
                    </Pressable>
                ) : null}
            </View>

            {sinCamara ? (
                <View style={estilos.centro}>
                    <Text style={estilos.denegado}>
                        {camara ? 'Permiso denegado para acceder a la cámara.' : 'La cámara no está disponible en esta versión de la app.'}
                    </Text>
                    <View style={{ height: 16 }} />
                    <Boton variante="blanco" texto="Ingresar código" radio={14} onPress={() => setManual(true)} style={{ paddingHorizontal: 28 }} />
                </View>
            ) : (
                <View style={estilos.centro} pointerEvents="none">
                    <View style={estilos.visor}>
                        {['arribaIzq', 'arribaDer', 'abajoIzq', 'abajoDer'].map((esquina) => <View key={esquina} style={[estilos.esquina, estilos[esquina]]} />)}
                        <View style={estilos.linea} />
                    </View>
                    <Text style={estilos.indicacion}>Apunta al código de barras</Text>
                </View>
            )}

            {!producto ? (
                <View style={estilos.inferior} pointerEvents="none">
                    <View style={[vidrioOscuro, estilos.pill]}><Text style={estilos.pillTexto}>{pastilla}</Text></View>
                </View>
            ) : null}

            {/* Entrada manual de los 13 dígitos */}
            <Hoja visible={manual} onClose={() => setManual(false)}>
                <Text style={tx.destacado}>Ingresar código</Text>
                <Text style={[tx.pequeno, { marginBottom: 14 }]}>Escribe los 13 dígitos del código de barras.</Text>
                <Campo
                    placeholder="7861234500064"
                    value={texto}
                    onChangeText={setTexto}
                    keyboardType="number-pad"
                    maxLength={13}
                    autoFocus
                    onSubmitEditing={enviarManual}
                    accessibilityLabel="Código de barras"
                />
                <Boton texto="Buscar producto" radio={16} onPress={enviarManual} />
            </Hoja>

            {/* Paso 2: ubicación nueva del producto */}
            <Hoja visible={!!producto && !!bodega} onClose={() => setProducto(null)}>
                {producto && bodega ? (
                    <>
                        <Text style={tx.destacado}>{producto.nombre}</Text>
                        <Text style={[tx.pequeno, { marginBottom: 14 }]}>{producto.codigo} · {producto.barras}</Text>
                        <View style={estilos.actual}>
                            <Text style={tx.etiqueta}>Ubicación actual</Text>
                            <Text style={tx.fuerte}>{producto.ubicacion ?? 'Sin ubicación'}</Text>
                        </View>

                        <Eyebrow>Nueva ubicación</Eyebrow>
                        <FilaChips etiqueta="Pasillo" valores={PASILLOS(bodega)} activo={elegida.p} texto={(v) => `P${v}`} onElegir={(p) => setElegida({ ...elegida, p })} />
                        <FilaChips etiqueta="Estante" valores={ESTANTES(bodega)} activo={elegida.e} texto={(v) => `E${String(v).padStart(2, '0')}`} onElegir={(e) => setElegida({ ...elegida, e })} />
                        <FilaChips etiqueta="Nivel" valores={NIVELES(bodega)} activo={elegida.n} texto={(v) => `N${v}`} onElegir={(n) => setElegida({ ...elegida, n })} />
                        <Text style={[tx.pequeno, { marginBottom: 14 }]}>o escanea la etiqueta del estante</Text>

                        <Boton texto="Asignar ubicación" radio={16} onPress={asignar} />

                        {recientes?.length ? (
                            <View style={{ marginTop: 20 }}>
                                <Eyebrow>Últimas asignaciones</Eyebrow>
                                {recientes.map((r) => (
                                    <View key={`${r.creadoEn}-${r.nombre}`} style={estilos.reciente}>
                                        <Text style={[tx.pequeno, { width: 44 }]}>{hora24(r.creadoEn)}</Text>
                                        <Text style={[tx.cuerpo, { flex: 1 }]}>{r.nombre}</Text>
                                        <Text style={tx.fuerte}>→ {r.hasta}</Text>
                                    </View>
                                ))}
                            </View>
                        ) : null}
                    </>
                ) : null}
            </Hoja>
        </View>
    );
}

const ESQUINA = { position: 'absolute', width: 28, height: 28, borderColor: colores.blanco };
const estilos = StyleSheet.create({
    raiz: { flex: 1, backgroundColor: colores.negro },
    superior: { position: 'absolute', top: 0, left: 0, right: 0, paddingTop: 56, paddingHorizontal: 20, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', zIndex: 10 },
    pill: { borderRadius: 999, paddingHorizontal: 12, paddingVertical: 6 },
    pillTexto: { fontSize: 13, fontWeight: '700', color: colores.blanco },
    centro: { flex: 1, alignItems: 'center', justifyContent: 'center' },
    visor: { width: 260, height: 160 },
    esquina: ESQUINA,
    arribaIzq: { top: 0, left: 0, borderTopWidth: 3, borderLeftWidth: 3, borderTopLeftRadius: 8 },
    arribaDer: { top: 0, right: 0, borderTopWidth: 3, borderRightWidth: 3, borderTopRightRadius: 8 },
    abajoIzq: { bottom: 0, left: 0, borderBottomWidth: 3, borderLeftWidth: 3, borderBottomLeftRadius: 8 },
    abajoDer: { bottom: 0, right: 0, borderBottomWidth: 3, borderRightWidth: 3, borderBottomRightRadius: 8 },
    linea: { position: 'absolute', left: 12, right: 12, top: 78, height: 3, backgroundColor: colores.rojo, borderRadius: 2 },
    indicacion: { marginTop: 22, fontSize: 14, fontWeight: '600', color: colores.blanco },
    denegado: { fontSize: 15, fontWeight: '600', color: colores.blanco, textAlign: 'center', paddingHorizontal: 40 },
    inferior: { position: 'absolute', bottom: 40, left: 0, right: 0, alignItems: 'center' },
    actual: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 },
    filaChips: { flexDirection: 'row', alignItems: 'flex-start', marginBottom: 10 },
    chips: { flex: 1, flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
    reciente: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 6 },
});
