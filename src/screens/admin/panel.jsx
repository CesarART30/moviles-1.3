// Panel y Más del administrador (guía 8.1 y 8.6)
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { colores, textoAjustable } from '../../theme';
import { useApp, useAhora, useDatos } from '../../context/AppContext';
import { datosPanel, restablecerEjemplo, totalesAdmin } from '../../data/repo.js';
import { cuandoFue, formatoPct, nivel, palabraNivel, plural } from '../../logica/inventario.js';
import { Avatar, Barra, Boton, Eyebrow, FilaLista, Insignia, Pantalla, Tarjeta, Titulo, colorNivel, tx } from '../../components/ui';

function Kpi({ numero, texto, punto, onPress }) {
    return (
        <Pressable onPress={onPress} disabled={!onPress} accessibilityRole="button" style={estilos.kpi}>
            <Tarjeta style={estilos.celda}>
                <View style={estilos.numeroFila}>
                    <Text style={estilos.numero} {...textoAjustable}>{numero ?? '—'}</Text>
                    {punto ? <View style={estilos.punto} /> : null}
                </View>
                <Text style={estilos.textoCelda}>{texto}</Text>
            </Tarjeta>
        </Pressable>
    );
}

export function PanelScreen() {
    const { usuario, ir, pestana } = useApp();
    const datos = useDatos(datosPanel);
    const ahora = useAhora(60000);

    return (
        <Pantalla menu>
            <View style={estilos.encabezado}>
                <View style={{ flex: 1 }}>
                    <Text style={estilos.titulo} {...textoAjustable}>Panel</Text>
                    <Text style={estilos.subtitulo}>Resumen de hoy</Text>
                </View>
                <Avatar nombre={usuario.nombre} iniciales="AD" />
            </View>

            <View style={estilos.grilla}>
                <Kpi numero={datos?.enCurso} texto="Conteos en curso" onPress={() => pestana('conteos', { filtro: 'En curso' })} />
                <Kpi numero={datos?.porRevisar} texto="Por revisar" punto={datos?.porRevisar > 0} onPress={() => pestana('conteos', { filtro: 'Por revisar' })} />
                <Kpi numero={datos?.reportesPorAprobar} texto="Reportes por aprobar" punto={datos?.reportesPorAprobar > 0} onPress={() => pestana('aprobar')} />
                <View style={estilos.kpi}>
                    <Tarjeta oscuro style={estilos.celda}>
                        <Text style={[estilos.numero, { color: colores.blanco }]} {...textoAjustable}>{datos ? `${formatoPct(datos.promedio)} %` : '—'}</Text>
                        <View>
                            <Text style={[estilos.textoCelda, { color: colores.blanco }]}>Discrepancia promedio</Text>
                            {datos ? <Text style={[estilos.palabra, nivel(datos.promedio) === 'ok' && { color: 'rgba(255, 255, 255, 0.6)' }]}>{palabraNivel[nivel(datos.promedio)]}</Text> : null}
                        </View>
                    </Tarjeta>
                </View>
            </View>

            <Boton texto="+ Programar conteo" radio={16} onPress={() => ir('programar')} />

            <View style={{ height: 24 }} />
            <Eyebrow>Bodegas que requieren atención</Eyebrow>
            <View style={{ gap: 10, marginBottom: 24 }}>
                {(datos?.atencion ?? []).map((b) => (
                    <Pressable key={b.id} onPress={() => ir('mapa', { bodegaId: b.id, volverA: 'Panel' })} accessibilityRole="button">
                        <Tarjeta style={{ padding: 14 }}>
                            <View style={estilos.bodegaFila}>
                                <Text style={tx.fuerte}>{b.nombre}</Text>
                                <Text style={[estilos.pct, { color: colorNivel(b.pct) }]}>{formatoPct(b.pct)} %</Text>
                            </View>
                            <View style={{ marginTop: 10 }}><Barra pct={b.pct} color={colorNivel(b.pct)} /></View>
                        </Tarjeta>
                    </Pressable>
                ))}
                {datos && !datos.atencion.length ? <Text style={tx.pequeno}>Ninguna bodega llega al 10 % de discrepancia.</Text> : null}
            </View>

            <Eyebrow>Actividad reciente</Eyebrow>
            <Tarjeta style={{ paddingVertical: 4, paddingHorizontal: 14 }}>
                {(datos?.actividad ?? []).map((a, i, todas) => (
                    <View key={`${a.creadoEn}-${i}`} style={[estilos.evento, i < todas.length - 1 && estilos.eventoBorde]}>
                        <Text style={estilos.hora}>{cuandoFue(a.creadoEn, ahora)}</Text>
                        <Text style={estilos.eventoTexto}>{a.texto}</Text>
                    </View>
                ))}
                {datos && !datos.actividad.length ? <Text style={[tx.pequeno, { paddingVertical: 12 }]}>Todavía no hay actividad.</Text> : null}
            </Tarjeta>
        </Pantalla>
    );
}

export function MasScreen() {
    const { db, usuario, ir, salir, confirmar, avisar, refrescar } = useApp();
    const t = useDatos(totalesAdmin);

    const cerrarSesion = () => confirmar('¿Cerrar sesión?', 'Tendrás que volver a ingresar tu correo y contraseña.', 'Cerrar sesión', salir);
    // ponytail: restablecer es una herramienta del prototipo; con servidor real no existiría
    const restablecer = () => confirmar(
        'Restablecer datos de ejemplo',
        'Se borrarán los conteos, reportes y cambios del catálogo, y volverán los datos de ejemplo. Esta acción no se puede deshacer.',
        'Restablecer',
        async () => { await restablecerEjemplo(db, Date.now()); refrescar(); avisar('Datos restablecidos'); },
    );

    return (
        <Pantalla menu>
            <Titulo texto="Más" />
            <Tarjeta style={estilos.perfil}>
                <Avatar nombre={usuario.nombre} iniciales="AD" tamano={56} />
                <View style={{ flex: 1 }}>
                    <Text style={tx.destacado}>{usuario.nombre}</Text>
                    <Text style={estilos.correo}>{usuario.correo}</Text>
                </View>
                <Insignia texto="Administrador" />
            </Tarjeta>

            <Eyebrow>Administración</Eyebrow>
            <View style={{ gap: 10 }}>
                <FilaLista titulo="Productos" subtitulo={t ? `${t.productos} ${plural(t.productos, 'producto', 'productos')} · ${t.bajoMinimo} bajo mínimo` : ' '} onPress={() => ir('productos')} />
                <FilaLista titulo="Usuarios" subtitulo={t ? `${t.usuarios} ${plural(t.usuarios, 'usuario', 'usuarios')} · ${t.inactivos} ${plural(t.inactivos, 'inactivo', 'inactivos')}` : ' '} onPress={() => ir('usuarios')} />
                <FilaLista titulo="Bodegas y ubicaciones" subtitulo={t ? `${t.bodegas} ${plural(t.bodegas, 'bodega', 'bodegas')} · ${t.ubicaciones} ubicaciones` : ' '} onPress={() => ir('bodegas')} />
                <FilaLista titulo="Mapa de bodegas" subtitulo="Estado por estante" onPress={() => ir('mapa', { volverA: 'Más' })} />
            </View>

            <View style={{ height: 20 }} />
            <Boton variante="texto" texto="Restablecer datos de ejemplo" onPress={restablecer} />
            <Boton variante="textoRojo" texto="Cerrar sesión" onPress={cerrarSesion} />
        </Pantalla>
    );
}

const estilos = StyleSheet.create({
    encabezado: { flexDirection: 'row', alignItems: 'center', marginBottom: 24 },
    titulo: { fontSize: 30, fontWeight: '800', letterSpacing: -0.5, color: colores.negro },
    subtitulo: { fontSize: 14, color: colores.gris, marginTop: 4 },
    grilla: { flexDirection: 'row', flexWrap: 'wrap', gap: 12, marginBottom: 16 },
    kpi: { flexGrow: 1, flexBasis: '45%' },
    celda: { minHeight: 110, padding: 16, justifyContent: 'space-between' },
    numeroFila: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' },
    numero: { fontSize: 34, fontWeight: '800', letterSpacing: -1, color: colores.negro },
    textoCelda: { fontSize: 13, fontWeight: '500', color: colores.grisOscuro },
    punto: { width: 8, height: 8, borderRadius: 4, backgroundColor: colores.rojo, marginTop: 8 },
    palabra: { fontSize: 11, fontWeight: '700', color: colores.rojoClaro },
    bodegaFila: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
    pct: { fontSize: 14, fontWeight: '700' },
    evento: { flexDirection: 'row', alignItems: 'flex-start', gap: 8, paddingVertical: 12 },
    eventoBorde: { borderBottomWidth: 1, borderBottomColor: 'rgba(10, 10, 10, 0.06)' },
    hora: { width: 48, fontSize: 12, fontWeight: '700', color: colores.gris },
    eventoTexto: { flex: 1, fontSize: 13, color: colores.negro },
    perfil: { flexDirection: 'row', alignItems: 'center', gap: 14, marginBottom: 24 },
    correo: { fontSize: 13, color: colores.gris, marginTop: 2 },
});
