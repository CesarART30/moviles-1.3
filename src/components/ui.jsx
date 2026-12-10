// Piezas de interfaz de Inventrex (sección 4 de la guía de diseño): solo texto, sin íconos ni emojis.
// Las capas flotantes (Hoja, Alerta, Aviso) son vistas normales y no un Modal: así dos capas a la vez
// (por ejemplo la hoja del escáner y una alerta encima) se ven igual en iOS, Android y web.
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { colores, textoAjustable, vidrio, vidrioOscuro } from '../theme';
import { formatoPct, iniciales as sacarIniciales, nivel } from '../logica/inventario.js';

export { default as Titulo } from './titulo';

const LINEA = 'rgba(10, 10, 10, 0.06)';

// Color de una discrepancia (RN-08): menos de 10 % negro, de 10 a 19 % rojo claro, 20 % o más rojo
export const colorNivel = (pct) => ({ ok: colores.negro, revisar: colores.rojoClaro, critica: colores.rojo })[nivel(pct)];

// Estilos de texto que se repiten en casi todas las pantallas
export const tx = StyleSheet.create({
    h2: { fontSize: 20, fontWeight: '800', letterSpacing: -0.3, color: colores.negro },
    destacado: { fontSize: 17, fontWeight: '700', color: colores.negro },
    tituloTarjeta: { fontSize: 16, fontWeight: '700', color: colores.negro },
    cuerpo: { fontSize: 14, lineHeight: 20, color: colores.grisOscuro },
    fuerte: { fontSize: 14, fontWeight: '700', color: colores.negro },
    pequeno: { fontSize: 12, color: colores.gris },
    etiqueta: { fontSize: 13, fontWeight: '600', color: colores.grisOscuro },
});

// ---------- Estructura ----------
export function Pantalla({ children, menu = false, style }) {
    return (
        <ScrollView
            style={s.pantalla}
            contentContainerStyle={[s.contenido, { paddingBottom: menu ? 120 : 40 }, style]}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
        >
            {children}
        </ScrollView>
    );
}

export const Tarjeta = ({ oscuro, style, children, ...resto }) => (
    <View {...resto} style={[oscuro ? vidrioOscuro : vidrio, s.tarjeta, style]}>{children}</View>
);

// Tarjeta oscura con discrepancia, unidades faltantes y sobrantes (y, si se pide, los productos contados)
export function ResumenConteo({ r, conProductos, style }) {
    const celdas = [
        [`${formatoPct(r.pct)} %`, 'discrep.', r.pct >= 10 ? colorNivel(r.pct) : colores.blanco],
        [`${r.faltantes} u`, 'faltantes', colores.blanco],
        [`${r.sobrantes} u`, 'sobrantes', colores.blanco],
        ...(conProductos ? [[`${r.contados}/${r.total}`, 'prod.', colores.blanco]] : []),
    ];
    return (
        <Tarjeta oscuro style={[{ flexDirection: 'row', padding: 16, gap: 8 }, style]}>
            {celdas.map(([valor, etiqueta, color]) => (
                <View key={etiqueta} style={{ flex: 1, minWidth: 0 }}>
                    <Text style={{ fontSize: 20, fontWeight: '800', color }} {...textoAjustable}>{valor}</Text>
                    <Text style={{ fontSize: 11, color: 'rgba(255, 255, 255, 0.6)' }}>{etiqueta}</Text>
                </View>
            ))}
        </Tarjeta>
    );
}

export const Divisor = ({ style }) => <View style={[{ height: 1, backgroundColor: LINEA }, style]} />;

export const Eyebrow = ({ children, style }) => <Text style={[s.eyebrow, style]}>{String(children).toUpperCase()}</Text>;

export function EstadoVacio({ titulo, texto }) {
    return (
        <Tarjeta style={{ padding: 24, alignItems: 'center' }}>
            <Text style={[tx.fuerte, { fontSize: 15, textAlign: 'center' }]}>{titulo}</Text>
            <Text style={[tx.etiqueta, { fontWeight: '400', color: colores.gris, textAlign: 'center', marginTop: 4 }]}>{texto}</Text>
        </Tarjeta>
    );
}

export function Avatar({ iniciales, nombre, tamano = 48, onPress }) {
    const texto = iniciales ?? sacarIniciales(nombre ?? '');
    return (
        <Pressable
            onPress={onPress}
            disabled={!onPress}
            accessibilityRole="button"
            accessibilityLabel={`Perfil de ${nombre ?? texto}`}
            style={[s.avatar, { width: tamano, height: tamano, borderRadius: tamano / 2 }]}
        >
            <Text style={s.avatarTexto}>{texto}</Text>
        </Pressable>
    );
}

export const PillMarca = () => (
    <View style={[vidrio, { borderRadius: 999, paddingHorizontal: 12, paddingVertical: 5, marginBottom: 18 }]}>
        <Text style={{ fontSize: 10, fontWeight: '700', letterSpacing: 2, color: colores.grisOscuro }}>ULEAM · INVENTARIOS</Text>
    </View>
);

// ---------- Botones ----------
export function Boton({ texto, onPress, variante = 'primario', radio = 14, disabled, style, tamano }) {
    const apagado = disabled || variante === 'deshabilitado';
    const v = apagado ? 'deshabilitado' : variante;
    return (
        <Pressable
            onPress={onPress}
            disabled={apagado}
            accessibilityRole="button"
            aria-disabled={apagado}
            style={({ pressed }) => [s.boton, { borderRadius: radio }, fondoBoton[v], pressed && s.presionado, style]}
        >
            <Text style={[s.botonTexto, colorTextoBoton[v], tamano && { fontSize: tamano }]}>{texto}</Text>
        </Pressable>
    );
}
const fondoBoton = StyleSheet.create({
    primario: { backgroundColor: colores.rojo, shadowColor: colores.rojo, shadowOffset: { width: 0, height: 8 }, shadowOpacity: 0.3, shadowRadius: 16 },
    oscuro: { backgroundColor: colores.negro },
    contorno: { backgroundColor: 'rgba(255, 255, 255, 0.55)', borderWidth: 1.5, borderColor: colores.negro, paddingVertical: 13 },
    deshabilitado: { backgroundColor: colores.grisClaro },
    texto: { paddingVertical: 8 },
    textoRojo: { paddingVertical: 8 },
    blanco: { backgroundColor: 'transparent', borderWidth: 1.5, borderColor: colores.blanco, paddingVertical: 13 },
});
const colorTextoBoton = StyleSheet.create({
    primario: { color: colores.blanco },
    oscuro: { color: colores.blanco },
    contorno: { color: colores.negro },
    deshabilitado: { color: colores.gris },
    texto: { color: colores.negro },
    textoRojo: { color: colores.rojo },
    blanco: { color: colores.blanco },
});

export function BotonVolver({ texto, onPress, oscuro }) {
    return (
        <Pressable onPress={onPress} accessibilityRole="button" style={[oscuro ? vidrioOscuro : vidrio, s.volver]}>
            <Text style={{ fontSize: 13, fontWeight: '700', color: oscuro ? colores.blanco : colores.negro }}>← {texto}</Text>
        </Pressable>
    );
}

// ---------- Entradas ----------
export function Campo({ etiqueta, eyebrow, error, multilinea, style, margen = 14, ...resto }) {
    return (
        <View style={{ marginBottom: margen }}>
            {eyebrow ? <Eyebrow>{eyebrow}</Eyebrow> : null}
            {etiqueta ? <Text style={[tx.etiqueta, { marginBottom: 6 }]}>{etiqueta}</Text> : null}
            <TextInput
                placeholderTextColor={colores.gris}
                multiline={multilinea}
                {...resto}
                style={[s.input, multilinea && s.multilinea, error && s.inputError, style]}
            />
        </View>
    );
}

// Campo que se abre con un toque y muestra "▾" (fecha, hora, listas)
export function CampoSelector({ etiqueta, valor, placeholder, onPress, error }) {
    return (
        <View style={{ marginBottom: 14, flex: 1 }}>
            {etiqueta ? <Text style={[tx.etiqueta, { marginBottom: 6 }]}>{etiqueta}</Text> : null}
            <Pressable onPress={onPress} accessibilityRole="button" style={[s.input, s.selector, error && s.inputError]}>
                <Text style={{ fontSize: 14, color: valor ? colores.negro : colores.gris }}>{valor || placeholder}</Text>
                <Text style={{ fontSize: 14, color: colores.gris }}>▾</Text>
            </Pressable>
        </View>
    );
}

export function Chip({ texto, subtitulo, activo, onPress, style }) {
    return (
        <Pressable
            onPress={onPress}
            accessibilityRole="button"
            aria-selected={!!activo}
            style={[vidrio, s.chip, activo && s.chipActivo, style]}
        >
            <Text style={[tx.fuerte, activo && { color: colores.blanco }]}>{texto}</Text>
            {subtitulo ? <Text style={[tx.pequeno, activo && { color: 'rgba(255, 255, 255, 0.6)' }]}>{subtitulo}</Text> : null}
        </Pressable>
    );
}

export const Chips = ({ children }) => <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 18 }}>{children}</View>;

export function Segmentado({ opciones, valor, onChange }) {
    return (
        <View style={[vidrio, { borderRadius: 14, padding: 4, flexDirection: 'row', marginBottom: 14 }]}>
            {opciones.map((o) => {
                const clave = o.clave ?? o;
                const activo = clave === valor;
                return (
                    <Pressable
                        key={clave}
                        onPress={() => onChange(clave)}
                        accessibilityRole="button"
                        aria-selected={activo}
                        style={[{ flex: 1, alignItems: 'center', paddingVertical: 8, borderRadius: 10 }, activo && { backgroundColor: colores.negro }]}
                    >
                        <Text style={{ fontSize: 13, fontWeight: '600', color: activo ? colores.blanco : colores.grisOscuro }}>{o.texto ?? o}</Text>
                    </Pressable>
                );
            })}
        </View>
    );
}

// valor: número o null (sin cantidad todavía). "+" desde vacío empieza en 1 y "−" en 0.
export function Stepper({ valor, onChange, min = 0, max = 99999, compacto }) {
    const hay = valor != null && valor !== '';
    const n = hay ? Number(valor) : null;
    const enMinimo = hay && n <= min;
    return (
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center' }}>
            <Pressable
                onPress={() => onChange(hay ? Math.max(min, n - 1) : min)}
                accessibilityRole="button"
                accessibilityLabel="Restar una unidad"
                style={[vidrio, s.circulo, compacto && s.circuloChico, enMinimo && { opacity: 0.4 }]}
            >
                <Text style={s.circuloTexto}>−</Text>
            </Pressable>
            <TextInput
                value={hay ? String(n) : ''}
                placeholder="—"
                placeholderTextColor={colores.gris}
                keyboardType="number-pad"
                accessibilityLabel="Cantidad"
                onChangeText={(t) => {
                    const limpio = t.replace(/\D/g, '');
                    onChange(limpio === '' ? null : Math.min(max, Number(limpio)));
                }}
                style={[s.stepperValor, compacto && s.valorChico]}
            />
            <Pressable
                onPress={() => onChange(hay ? Math.min(max, n + 1) : Math.max(min, 1))}
                accessibilityRole="button"
                accessibilityLabel="Sumar una unidad"
                style={[vidrio, s.circulo, compacto && s.circuloChico]}
            >
                <Text style={s.circuloTexto}>+</Text>
            </Pressable>
        </View>
    );
}

export function CampoLectura({ eyebrow, valor, oculto }) {
    return (
        <Tarjeta style={{ flex: 1, borderRadius: 16, padding: 14 }}>
            <Eyebrow>{eyebrow}</Eyebrow>
            <Text style={{ fontSize: 28, fontWeight: '800', color: colores.gris }} {...textoAjustable}>{oculto ? '••' : valor}</Text>
            <Text style={{ fontSize: 11, color: colores.gris }}>{oculto ? 'Conteo ciego' : 'Del sistema'}</Text>
        </Tarjeta>
    );
}

export function Interruptor({ valor, onChange, etiqueta }) {
    return (
        <Pressable
            onPress={() => onChange(!valor)}
            accessibilityRole="switch"
            accessibilityLabel={etiqueta}
            aria-checked={!!valor}
            style={[s.pista, { backgroundColor: valor ? colores.negro : colores.grisClaro, alignItems: valor ? 'flex-end' : 'flex-start' }]}
        >
            <View style={s.perilla} />
        </Pressable>
    );
}

export function Casilla({ marcada, onPress }) {
    return (
        <Pressable
            onPress={onPress}
            accessibilityRole="checkbox"
            aria-checked={!!marcada}
            style={[s.casilla, marcada && { backgroundColor: colores.negro }]}
        >
            {marcada ? <Text style={{ fontSize: 14, fontWeight: '700', color: colores.blanco }}>✓</Text> : null}
        </Pressable>
    );
}

// ---------- Listas y estados ----------
export function FilaLista({ titulo, subtitulo, derecha, izquierda, onPress, compacta, ultima, sinFlecha }) {
    const contenido = (
        <>
            {izquierda}
            <View style={{ flex: 1 }}>
                <Text style={tx.fuerte}>{titulo}</Text>
                {subtitulo ? <Text style={[tx.pequeno, { marginTop: 2 }]}>{subtitulo}</Text> : null}
            </View>
            {derecha ?? (onPress && !sinFlecha ? <Text style={{ fontSize: 16, fontWeight: '700', color: colores.negro }}>→</Text> : null)}
        </>
    );
    const fila = [s.fila, compacta && { paddingVertical: 12, borderBottomWidth: ultima ? 0 : 1, borderBottomColor: LINEA }];
    const envoltura = compacta ? fila : [vidrio, s.fila, s.filaTarjeta];
    return onPress ? (
        <Pressable onPress={onPress} accessibilityRole="button" style={envoltura}>{contenido}</Pressable>
    ) : (
        <View style={envoltura}>{contenido}</View>
    );
}

const TIPO = {
    Aprobado: 'negro', Revisado: 'negro', Cuadra: 'negro', Administrador: 'negro',
    'En revisión': 'rojo', Pendiente: 'rojo', 'Por revisar': 'rojo', Faltante: 'rojo', 'Bajo mínimo': 'rojo',
    Defecto: 'gris', Sobrante: 'gris', Programado: 'gris', Operador: 'gris',
    'Sin contar': 'tenue', 'En curso': 'borde', Rechazado: 'borde',
};
const ESTILO_INSIGNIA = {
    negro: [{ backgroundColor: colores.negro }, colores.blanco],
    rojo: [{ backgroundColor: colores.rojoSuave }, colores.rojo],
    gris: [{ backgroundColor: colores.grisClaro }, colores.negro],
    tenue: [{ borderWidth: 1, borderColor: 'rgba(10, 10, 10, 0.15)' }, colores.gris],
    borde: [{ borderWidth: 1, borderColor: colores.negro }, colores.negro],
};
// estado: la variante (por defecto, el mismo texto: "Revisado"); texto: lo que se lee ("Faltante 6")
export function Insignia({ texto, estado }) {
    const [fondo, color] = ESTILO_INSIGNIA[TIPO[estado ?? texto] ?? 'gris'];
    return (
        <View style={[s.insignia, fondo]}>
            <Text style={{ fontSize: 11, fontWeight: '700', color }}>{texto}</Text>
        </View>
    );
}

export function Barra({ pct, color = colores.negro, oscuro, alto = 6 }) {
    return (
        <View style={{ height: alto, borderRadius: 3, overflow: 'hidden', backgroundColor: oscuro ? 'rgba(255, 255, 255, 0.12)' : 'rgba(10, 10, 10, 0.08)' }}>
            <View style={{ width: `${Math.min(100, Math.max(0, pct))}%`, height: '100%', backgroundColor: oscuro ? colores.rojo : color }} />
        </View>
    );
}

// Celda del mapa de bodega
const ESTANTE = {
    SinNovedad: [{ backgroundColor: colores.negro }, colores.blanco],
    Media: [{ backgroundColor: colores.rojoClaro }, colores.blanco],
    Critica: [{ backgroundColor: colores.rojo }, colores.blanco],
    SinContar: [{ backgroundColor: 'rgba(255, 255, 255, 0.55)', borderWidth: 1, borderColor: 'rgba(10, 10, 10, 0.15)' }, colores.negro],
    Vacio: [{ borderWidth: 1, borderColor: 'rgba(10, 10, 10, 0.15)', borderStyle: 'dashed' }, colores.gris],
};
export function Estante({ etiqueta, estado, seleccionado, atenuado, onPress }) {
    const [fondo, color] = ESTANTE[estado];
    return (
        <Pressable
            onPress={onPress}
            accessibilityRole="button"
            accessibilityLabel={`Estante ${etiqueta}`}
            style={[{ padding: 2, borderRadius: 10, borderWidth: 2, borderColor: seleccionado ? colores.negro : 'transparent' }, atenuado && { opacity: 0.25 }]}
        >
            <View style={[{ width: 44, height: 30, borderRadius: 8, alignItems: 'center', justifyContent: 'center' }, fondo]}>
                <Text style={{ fontSize: 10, fontWeight: '700', color }}>{etiqueta}</Text>
            </View>
        </Pressable>
    );
}

// ---------- Capas flotantes ----------
export function Hoja({ visible, onClose, children }) {
    if (!visible) return null;
    return (
        <View style={s.capa}>
            <Pressable style={StyleSheet.absoluteFill} onPress={onClose} accessibilityLabel="Cerrar" />
            {/* el tope de altura va aquí y no en la hoja: en web un porcentaje dentro de un contenedor sin alto fijo se mide contra sí mismo */}
            <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ maxHeight: '85%' }}>
                <View style={s.hoja}>
                    <View style={s.agarradera} />
                    <ScrollView keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>{children}</ScrollView>
                </View>
            </KeyboardAvoidingView>
        </View>
    );
}

// alerta: { titulo, mensaje, accion?, peligro?, onAceptar? }. Con `accion` lleva dos botones (Cancelar y la acción).
export function AlertaVista({ alerta, cerrar }) {
    if (!alerta) return null;
    const dos = !!alerta.accion;
    const aceptar = () => { cerrar(); alerta.onAceptar?.(); };
    return (
        <View style={[s.capa, { justifyContent: 'center', alignItems: 'center', zIndex: 100 }]}>
            <View style={s.alerta} accessibilityRole="alert">
                <Text style={s.alertaTitulo}>{alerta.titulo}</Text>
                {alerta.mensaje ? <Text style={s.alertaMensaje}>{alerta.mensaje}</Text> : null}
                <View style={s.alertaBotones}>
                    {dos ? (
                        <Pressable onPress={cerrar} accessibilityRole="button" style={[s.alertaBoton, { borderRightWidth: 1, borderRightColor: LINEA }]}>
                            <Text style={{ fontSize: 17, color: colores.negro }}>Cancelar</Text>
                        </Pressable>
                    ) : null}
                    <Pressable onPress={aceptar} accessibilityRole="button" style={s.alertaBoton}>
                        <Text style={{ fontSize: 17, fontWeight: '700', color: alerta.peligro ? colores.rojo : colores.negro }}>{dos ? alerta.accion : 'OK'}</Text>
                    </Pressable>
                </View>
            </View>
        </View>
    );
}

export function AvisoVista({ aviso, conMenu }) {
    if (!aviso) return null;
    return (
        <View pointerEvents="none" style={[s.avisoCaja, { bottom: conMenu ? 100 : 36 }]}>
            <View style={s.aviso}><Text style={{ fontSize: 13, fontWeight: '600', color: colores.blanco }}>{aviso}</Text></View>
        </View>
    );
}

const s = StyleSheet.create({
    pantalla: { flex: 1 },
    contenido: { paddingHorizontal: 20, paddingTop: 56 },
    tarjeta: { padding: 16 },
    eyebrow: { fontSize: 11, fontWeight: '700', letterSpacing: 1, color: colores.gris, marginBottom: 8 },
    avatar: { backgroundColor: colores.negro, borderWidth: 2, borderColor: 'rgba(255, 255, 255, 0.9)', alignItems: 'center', justifyContent: 'center' },
    avatarTexto: { fontSize: 15, fontWeight: '700', color: colores.blanco },
    boton: { paddingVertical: 15, paddingHorizontal: 16, alignItems: 'center', justifyContent: 'center' },
    botonTexto: { fontSize: 15, fontWeight: '700' },
    presionado: { opacity: 0.85, transform: [{ scale: 0.98 }] },
    volver: { alignSelf: 'flex-start', borderRadius: 999, paddingHorizontal: 12, paddingVertical: 6, marginBottom: 12 },
    input: { backgroundColor: 'rgba(255, 255, 255, 0.72)', borderWidth: 1, borderColor: colores.grisClaro, borderRadius: 14, paddingHorizontal: 14, paddingVertical: 12, fontSize: 14, color: colores.negro },
    multilinea: { height: 100, textAlignVertical: 'top' },
    inputError: { borderWidth: 1.5, borderColor: colores.rojo },
    selector: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
    chip: { borderRadius: 14, paddingHorizontal: 12, paddingVertical: 9 },
    chipActivo: { backgroundColor: colores.negro, borderColor: colores.negro },
    circulo: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
    circuloTexto: { fontSize: 22, fontWeight: '700', color: colores.negro },
    circuloChico: { width: 38, height: 38, borderRadius: 19 },
    valorChico: { minWidth: 44, fontSize: 24 },
    stepperValor: { minWidth: 72, textAlign: 'center', fontSize: 28, fontWeight: '800', color: colores.negro, padding: 0 },
    pista: { width: 44, height: 26, borderRadius: 13, padding: 2, justifyContent: 'center' },
    perilla: { width: 22, height: 22, borderRadius: 11, backgroundColor: colores.blanco, shadowColor: colores.negro, shadowOffset: { width: 0, height: 1 }, shadowOpacity: 0.2, shadowRadius: 2 },
    casilla: { width: 22, height: 22, borderRadius: 6, borderWidth: 1.5, borderColor: colores.negro, alignItems: 'center', justifyContent: 'center' },
    fila: { flexDirection: 'row', alignItems: 'center', gap: 12 },
    filaTarjeta: { borderRadius: 16, padding: 14 },
    insignia: { alignSelf: 'flex-start', borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4 },
    capa: { ...StyleSheet.absoluteFillObject, justifyContent: 'flex-end', backgroundColor: 'rgba(10, 10, 10, 0.2)', zIndex: 50 },
    hoja: { flexShrink: 1, backgroundColor: 'rgba(255, 255, 255, 0.96)', borderTopLeftRadius: 28, borderTopRightRadius: 28, paddingHorizontal: 20, paddingTop: 12, paddingBottom: 24 },
    agarradera: { alignSelf: 'center', width: 36, height: 4, borderRadius: 2, backgroundColor: 'rgba(10, 10, 10, 0.15)', marginBottom: 14 },
    alerta: { width: 280, backgroundColor: 'rgba(255, 255, 255, 0.97)', borderRadius: 14, paddingTop: 18, overflow: 'hidden' },
    alertaTitulo: { fontSize: 17, fontWeight: '600', color: colores.negro, textAlign: 'center', paddingHorizontal: 18 },
    alertaMensaje: { fontSize: 13, color: colores.negro, textAlign: 'center', marginTop: 4, paddingHorizontal: 18 },
    alertaBotones: { flexDirection: 'row', marginTop: 16, borderTopWidth: 1, borderTopColor: LINEA },
    alertaBoton: { flex: 1, alignItems: 'center', paddingVertical: 13 },
    avisoCaja: { position: 'absolute', left: 0, right: 0, alignItems: 'center', zIndex: 120 },
    aviso: { backgroundColor: colores.negro, borderRadius: 999, paddingHorizontal: 16, paddingVertical: 10 },
});
