// Lista de conteos del administrador (guía 8.2)
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { colores } from '../../theme';
import { useApp, useDatos } from '../../context/AppContext';
import { listarConteos } from '../../data/repo.js';
import { fechaCorta, formatoPct, rangoHoras } from '../../logica/inventario.js';
import { Barra, Boton, Chip, EstadoVacio, Insignia, Pantalla, Tarjeta, Titulo, colorNivel, tx } from '../../components/ui';

const VACIO = { 'En curso': 'en curso', 'Por revisar': 'por revisar', Programado: 'programados', Revisado: 'revisados' };
const FILTROS = [['Todos', null], ['En curso', 'En curso'], ['Por revisar', 'Por revisar'], ['Programados', 'Programado'], ['Revisados', 'Revisado']];
const ORDEN = { 'Por revisar': 0, 'En curso': 1, Programado: 2, Revisado: 3 };

// Primero Por revisar, luego En curso, Programados (el más próximo primero) y al final Revisados (el más reciente primero)
export const ordenarConteos = (conteos) => [...conteos].sort((a, b) =>
    ORDEN[a.estado] - ORDEN[b.estado] || (a.estado === 'Programado' ? a.inicio - b.inicio : b.inicio - a.inicio));

export default function ConteosScreen({ params }) {
    const { ir } = useApp();
    const conteos = useDatos(listarConteos);
    const [filtro, setFiltro] = useState(params.filtro ?? null);

    const lista = ordenarConteos((conteos ?? []).filter((c) => !filtro || c.estado === filtro));
    // Programado se edita; el resto se revisa (En curso, en modo seguimiento)
    const abrir = (c) => (c.estado === 'Programado' ? ir('programar', { conteoId: c.id }) : ir('revision', { conteoId: c.id }));

    return (
        <Pantalla menu>
            <Titulo texto="Conteos" subtitulo="Programa y revisa los conteos" />
            <Boton texto="+ Programar conteo" radio={16} onPress={() => ir('programar')} />
            <View style={{ height: 16 }} />
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ flexGrow: 0, marginBottom: 14 }} contentContainerStyle={{ gap: 8 }}>
                {FILTROS.map(([texto, estado]) => <Chip key={texto} texto={texto} activo={filtro === estado} onPress={() => setFiltro(estado)} />)}
            </ScrollView>

            <View style={{ gap: 12 }}>
                {lista.map((c) => {
                    const programado = c.estado === 'Programado';
                    const pct = c.avance.total ? (c.avance.hechos / c.avance.total) * 100 : 0;
                    return (
                        <Pressable key={c.id} onPress={() => abrir(c)} accessibilityRole="button">
                            <Tarjeta>
                                <View style={estilos.cabecera}>
                                    <Text style={tx.tituloTarjeta}>{c.bodega}</Text>
                                    <Insignia texto={c.estado} />
                                </View>
                                <Text style={[tx.pequeno, { marginTop: 2 }]}>{fechaCorta(c.inicio)} · {rangoHoras(c.inicio, c.fin)} · {c.responsable}</Text>
                                <View style={estilos.avance}>
                                    <View style={{ flex: 1 }}><Barra pct={pct} /></View>
                                    <Text style={tx.etiqueta}>{c.avance.hechos} de {c.avance.total}</Text>
                                </View>
                                {programado ? (
                                    <Text style={tx.pequeno}>Discrepancia —</Text>
                                ) : (
                                    <Text style={[estilos.pct, { color: colorNivel(c.resumen.pct) }]}>Discrepancia {formatoPct(c.resumen.pct)} %</Text>
                                )}
                            </Tarjeta>
                        </Pressable>
                    );
                })}
                {conteos && !lista.length ? (
                    filtro
                        ? <EstadoVacio titulo={`No hay conteos ${VACIO[filtro]}`} texto="Cuando haya uno, aparecerá aquí." />
                        : <EstadoVacio titulo="No hay conteos" texto="Programa uno con el botón de arriba." />
                ) : null}
            </View>
        </Pantalla>
    );
}

const estilos = StyleSheet.create({
    cabecera: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
    avance: { flexDirection: 'row', alignItems: 'center', gap: 10, marginVertical: 12 },
    pct: { fontSize: 13, fontWeight: '700', color: colores.negro },
});
