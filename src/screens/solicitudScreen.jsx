import { StyleSheet, Text, View, Pressable } from 'react-native';
import { colores } from '../theme';
import { useApp, useAhora, useDatos, useRestante } from '../context/AppContext';
import { iniciarConteo, listarBodegas, listarConteos } from '../data/repo.js';
import { botonConteo, desde, fechaCorta, formatoPct, hasta, horasDe, restante } from '../logica/inventario.js';
import { Barra, Boton, Pantalla, Tarjeta, Titulo, colorNivel } from '../components/ui';

// Cronómetro de la jornada: el tiempo que falta para la hora de fin del conteo de hoy (RN-60)
function Tiempo({ conteo }) {
    const resta = useRestante(conteo ? hasta(conteo) : null);
    const total = conteo ? hasta(conteo) - desde(conteo) : 0;
    return (
        <Tarjeta oscuro style={{ padding: 18, marginBottom: 14 }}>
            <View style={estilos.filaTiempo}>
                <View>
                    <Text style={estilos.etiquetaTiempo}>TIEMPO DISPONIBLE</Text>
                    <Text style={estilos.cronometro}>{resta == null ? '—' : restante(resta)}</Text>
                </View>
                <Text style={estilos.deTotal}>{total ? `de ${horasDe(total)}` : 'sin conteo activo'}</Text>
            </View>
            <View style={{ marginTop: 14 }}>
                <Barra oscuro pct={total && resta != null ? (resta / total) * 100 : 0} />
            </View>
        </Tarjeta>
    );
}

export default function InventarioScreen() {
    const { db, usuario, ir, hacer } = useApp();
    const datos = useDatos(async (conexion) => ({ conteos: await listarConteos(conexion), bodegas: await listarBodegas(conexion) }));
    const ahora = useAhora(15000); // el botón cambia solo cuando llega la hora de inicio
    if (!datos) return <Pantalla menu><Titulo texto="Inventarios" subtitulo="Gestiona y monitorea tus procesos" /></Pantalla>;

    const boton = botonConteo(datos.conteos, usuario.id, ahora);
    const activo = boton.tipo === 'continuar' || boton.tipo === 'iniciar' ? boton.conteo : null;
    const habilitado = !!activo;

    async function abrirConteo() {
        if (boton.tipo === 'iniciar') {
            const r = await hacer(iniciarConteo(db, boton.conteo.id, usuario.id, Date.now()));
            if (!r.ok) return;
        }
        ir('conteo', { conteoId: boton.conteo.id });
    }

    return (
        <Pantalla menu>
            <Titulo texto="Inventarios" subtitulo="Gestiona y monitorea tus procesos" />
            <Tiempo conteo={activo} />

            <Boton variante={habilitado ? 'primario' : 'deshabilitado'} texto={boton.texto} radio={16} onPress={abrirConteo} />
            <View style={{ height: 10 }} />
            <Boton variante="oscuro" texto="Escanear código" radio={16} onPress={() => ir('escaner', { modo: 'asignar' })} />
            <View style={{ height: 24 }} />

            <View style={estilos.grilla}>
                {datos.bodegas.map((bodega) => {
                    // la tarjeta muestra el conteo más reciente de la bodega, sin contar los programados
                    const conteo = datos.conteos.find((c) => c.bodegaId === bodega.id && c.estado !== 'Programado');
                    if (!conteo) return null;
                    const oculto = !!conteo.ciego && conteo.estado === 'En curso'; // RN-52
                    const pct = conteo.resumen.pct;
                    return (
                        <Tarjeta key={bodega.id} style={estilos.bodega}>
                            <Text style={estilos.nombre}>{bodega.nombre}</Text>
                            <Text style={estilos.fecha}>{fechaCorta(conteo.inicio)}</Text>
                            <View style={estilos.filaPct}>
                                <Text style={estilos.pct}>{oculto ? '—' : `${formatoPct(pct)}%`}</Text>
                                <Text style={estilos.fecha}>{oculto ? 'conteo ciego' : 'discrepancia'}</Text>
                            </View>
                            <View style={{ marginBottom: 12 }}>
                                <Barra pct={oculto ? 0 : pct} color={colorNivel(pct)} />
                            </View>
                            <View style={estilos.stats}>
                                <View>
                                    <Text style={estilos.statValor}>{conteo.resumen.contados}</Text>
                                    <Text style={estilos.statEtiqueta}>Productos</Text>
                                </View>
                                <View style={estilos.separador} />
                                <Text style={[estilos.statEtiqueta, { flex: 1 }]}>{bodega.categoria}</Text>
                            </View>
                            <Pressable
                                accessibilityRole="button"
                                accessibilityLabel={`Ver detalles de ${bodega.nombre}`}
                                onPress={() => ir('conteo', { conteoId: conteo.id })}
                            >
                                <Text style={estilos.detalles}>Ver detalles →</Text>
                            </Pressable>
                        </Tarjeta>
                    );
                })}
            </View>
        </Pantalla>
    );
}

const estilos = StyleSheet.create({
    filaTiempo: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-end' },
    etiquetaTiempo: { fontSize: 11, fontWeight: '600', letterSpacing: 1, color: 'rgba(255, 255, 255, 0.6)' },
    cronometro: { fontSize: 28, fontWeight: '800', letterSpacing: -0.5, color: colores.blanco },
    deTotal: { fontSize: 12, fontWeight: '600', color: 'rgba(255, 255, 255, 0.5)' },
    grilla: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
    bodega: { flexGrow: 1, flexBasis: '45%', borderRadius: 18, padding: 14 },
    nombre: { fontSize: 14, fontWeight: '700', color: colores.negro },
    fecha: { fontSize: 12, color: colores.gris },
    filaPct: { flexDirection: 'row', alignItems: 'baseline', gap: 6, marginTop: 12, marginBottom: 6 },
    pct: { fontSize: 22, fontWeight: '800', letterSpacing: -0.5, color: colores.negro },
    stats: { flexDirection: 'row', alignItems: 'center', gap: 12, borderTopWidth: 1, borderBottomWidth: 1, borderColor: 'rgba(10, 10, 10, 0.06)', paddingVertical: 10, marginBottom: 10 },
    statValor: { fontSize: 14, fontWeight: '700', color: colores.negro },
    statEtiqueta: { fontSize: 10, color: colores.gris },
    separador: { width: 1, height: 22, backgroundColor: 'rgba(10, 10, 10, 0.06)' },
    detalles: { fontSize: 12, fontWeight: '700', color: colores.negro },
});
