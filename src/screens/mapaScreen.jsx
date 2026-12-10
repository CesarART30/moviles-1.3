import { useEffect, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { colores, vidrioOscuro } from '../theme';
import { useApp, useDatos } from '../context/AppContext';
import { datosMapa, listarBodegas } from '../data/repo.js';
import { codigoEstante, fechaCorta, norm, resultado } from '../logica/inventario.js';
import { BotonVolver, Campo, Chip, Estante, EstadoVacio, FilaLista, Hoja, Insignia, Pantalla, Segmentado, Tarjeta, Titulo, tx } from '../components/ui';

const FILTROS = ['Todos', 'Con diferencias', 'Sin contar'];
const DIFERENCIAS = ['Media', 'Critica'];
// ponytail: leyenda fija, igual que en la guía; el estado "Vacío" va aparte porque su celda es punteada
const LEYENDA = [['SinNovedad', 'Sin novedad'], ['Media', 'Media'], ['Critica', 'Crítica'], ['SinContar', 'Sin contar'], ['Vacio', 'Vacío']];
const COLOR_LEYENDA = {
    SinNovedad: { backgroundColor: colores.negro },
    Media: { backgroundColor: colores.rojoClaro },
    Critica: { backgroundColor: colores.rojo },
    SinContar: { backgroundColor: 'rgba(255, 255, 255, 0.55)', borderWidth: 1, borderColor: 'rgba(10, 10, 10, 0.25)' },
    Vacio: { borderWidth: 1, borderColor: 'rgba(10, 10, 10, 0.25)', borderStyle: 'dashed' },
};

export default function MapaScreen({ params }) {
    const { usuario, volver } = useApp();
    const bodegas = useDatos(listarBodegas);
    const [bodegaId, setBodegaId] = useState(params.bodegaId ?? null);
    const [filtro, setFiltro] = useState('Todos');
    const [busqueda, setBusqueda] = useState('');
    const [abierto, setAbierto] = useState(null); // código del estante cuya hoja está abierta

    const id = bodegaId ?? bodegas?.[0]?.id ?? null;
    const datos = useDatos(async (conexion) => (id == null ? null : datosMapa(conexion, id, usuario.rol === 'Operador')), [id]);
    useEffect(() => { setAbierto(null); setBusqueda(''); }, [id]);

    const mapa = datos?.mapa;
    const productos = datos?.productos ?? [];
    const texto = norm(busqueda.trim());
    const hallado = texto ? productos.find((p) => norm(`${p.nombre} ${p.codigo}`).includes(texto)) : null;
    const estanteHallado = hallado?.ubicacion ? hallado.ubicacion.slice(0, hallado.ubicacion.lastIndexOf('-')) : null;
    const abrirHallado = () => { if (estanteHallado && mapa?.estantes[estanteHallado]) setAbierto(estanteHallado); };

    const atenuado = (estado) => (filtro === 'Con diferencias' ? !DIFERENCIAS.includes(estado) : filtro === 'Sin contar' ? estado !== 'SinContar' : false);
    const estante = abierto && mapa ? mapa.estantes[abierto] : null;
    const pasillos = datos ? Array.from({ length: datos.bodega.pasillos }, (_, i) => i + 1) : [];
    const filas = datos ? Array.from({ length: datos.bodega.estantes }, (_, i) => i + 1) : [];

    return (
        <>
            <Pantalla>
                <BotonVolver texto={params.volverA ?? 'Gestión'} onPress={() => volver()} />
                <Titulo texto="Mapa de bodega" subtitulo="Estado por estante del último conteo" />

                <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: 14, flexGrow: 0 }} contentContainerStyle={{ gap: 8 }}>
                    {(bodegas ?? []).map((b) => <Chip key={b.id} texto={b.nombre} activo={b.id === id} onPress={() => setBodegaId(b.id)} />)}
                </ScrollView>
                <Campo
                    placeholder="Buscar producto en el mapa"
                    value={busqueda}
                    onChangeText={setBusqueda}
                    onSubmitEditing={abrirHallado}
                    returnKeyType="search"
                    margen={10}
                />
                <Segmentado opciones={FILTROS} valor={filtro} onChange={setFiltro} />

                {!mapa ? null : (
                    <>
                        <Text style={[tx.etiqueta, { marginBottom: 10 }]}>
                            {mapa.resumen.total} estantes · {mapa.resumen.contados} contados · {mapa.resumen.conDiferencias} con diferencias
                        </Text>
                        {texto && !hallado ? <Text style={[tx.pequeno, { marginBottom: 10 }]}>Sin resultados en esta bodega.</Text> : null}

                        <Tarjeta style={{ marginBottom: 14 }}>
                            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ flexGrow: 1, justifyContent: 'center' }}>
                                <View>
                                    <View style={estilos.plano}>
                                        {pasillos.map((p) => (
                                            <View key={p} style={{ alignItems: 'center', gap: 8 }}>
                                                <Text style={estilos.pasillo}>P{p}</Text>
                                                {filas.map((e) => {
                                                    const codigo = codigoEstante(p, e);
                                                    const est = mapa.estantes[codigo];
                                                    return (
                                                        <Estante
                                                            key={codigo}
                                                            etiqueta={`E${String(e).padStart(2, '0')}`}
                                                            estado={est.estado}
                                                            seleccionado={codigo === abierto || codigo === estanteHallado}
                                                            atenuado={atenuado(est.estado)}
                                                            onPress={() => setAbierto(codigo)}
                                                        />
                                                    );
                                                })}
                                            </View>
                                        ))}
                                    </View>
                                    <View style={estilos.salas}>
                                        <View style={[vidrioOscuro, estilos.sala]}><Text style={estilos.salaTexto}>Recepción</Text></View>
                                        <View style={[vidrioOscuro, estilos.sala]}><Text style={estilos.salaTexto}>Oficina</Text></View>
                                    </View>
                                    <View style={estilos.entrada}>
                                        <View style={estilos.lineaEntrada} />
                                        <Text style={estilos.entradaTexto}>ENTRADA</Text>
                                        <View style={estilos.lineaEntrada} />
                                    </View>
                                </View>
                            </ScrollView>
                        </Tarjeta>

                        <View style={estilos.leyenda}>
                            {LEYENDA.map(([estado, nombre]) => (
                                <View key={estado} style={estilos.leyendaItem}>
                                    <View style={[estilos.mini, COLOR_LEYENDA[estado]]} />
                                    <Text style={tx.pequeno}>{nombre}</Text>
                                </View>
                            ))}
                        </View>
                    </>
                )}
                {datos && !datos.productos.length ? <EstadoVacio titulo="Sin productos" texto="Esta bodega todavía no tiene productos activos." /> : null}
            </Pantalla>

            <Hoja visible={!!estante} onClose={() => setAbierto(null)}>
                {estante ? (
                    <>
                        <Text style={tx.destacado}>Estante {abierto}</Text>
                        <Text style={[tx.pequeno, { marginBottom: 12 }]}>
                            {estante.ultimo ? `Último conteo: ${fechaCorta(estante.ultimo.inicio)} · ${estante.ultimo.responsable}` : 'Sin conteos todavía'}
                        </Text>
                        {Array.from({ length: datos.bodega.niveles }, (_, i) => i + 1).map((n) => {
                            const items = estante.items.filter((it) => it.nivel === n);
                            return items.length ? items.map((it, i) => <NivelFila key={it.id} n={n} item={it} ultima={n === datos.bodega.niveles && i === items.length - 1} />) : (
                                <FilaLista key={`v${n}`} compacta ultima={n === datos.bodega.niveles} sinFlecha izquierda={<Text style={[tx.pequeno, { width: 24 }]}>N{n}</Text>} titulo="Vacío" />
                            );
                        })}
                    </>
                ) : null}
            </Hoja>
        </>
    );
}

// Un producto en un nivel: "contado / sistema" y su resultado
function NivelFila({ n, item, ultima }) {
    const l = item.linea;
    const contado = l && l.contado != null;
    const r = contado ? resultado(l.sistema, l.contado) : null;
    return (
        <FilaLista
            compacta
            ultima={ultima}
            sinFlecha
            izquierda={<Text style={[tx.pequeno, { width: 24 }]}>N{n}</Text>}
            titulo={item.nombre}
            subtitulo={item.enRevision ? 'Reporte en revisión' : item.codigo}
            derecha={
                <View style={{ alignItems: 'flex-end', gap: 4 }}>
                    <Text style={tx.fuerte}>{contado ? l.contado : '—'} / {l ? l.sistema : item.stock}</Text>
                    {r ? <Insignia texto={r.tipo === 'Cuadra' ? 'Cuadra' : `${r.tipo} ${r.n}`} estado={r.tipo} /> : <Insignia texto="Sin contar" />}
                </View>
            }
        />
    );
}

const estilos = StyleSheet.create({
    plano: { flexDirection: 'row', gap: 18 },
    pasillo: { fontSize: 11, fontWeight: '700', color: colores.gris },
    salas: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 16, marginBottom: 12 },
    sala: { borderRadius: 10, paddingHorizontal: 14, paddingVertical: 8 },
    salaTexto: { fontSize: 10, fontWeight: '700', color: colores.blanco },
    entrada: { flexDirection: 'row', alignItems: 'center', gap: 8 },
    lineaEntrada: { flex: 1, height: 3, backgroundColor: colores.negro },
    entradaTexto: { fontSize: 10, fontWeight: '700', letterSpacing: 2, color: colores.gris },
    leyenda: { flexDirection: 'row', flexWrap: 'wrap', gap: 14, marginBottom: 8 },
    leyendaItem: { flexDirection: 'row', alignItems: 'center', gap: 6 },
    mini: { width: 14, height: 10, borderRadius: 3 },
});
