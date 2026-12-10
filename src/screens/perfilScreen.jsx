import { StyleSheet, Text, View } from 'react-native';
import { colores } from '../theme';
import { useApp, useDatos } from '../context/AppContext';
import { listarBodegas, listarConteos } from '../data/repo.js';
import { fechaCorta, fechaLarga, observaciones } from '../logica/inventario.js';
import { Boton, Eyebrow, Insignia, Pantalla, Tarjeta, Titulo, tx } from '../components/ui';

// Una revisión por bodega: su conteo más reciente que ya empezó (RN-61)
export default function GestionScreen() {
    const { ir } = useApp();
    const datos = useDatos(async (db) => ({ conteos: await listarConteos(db), bodegas: await listarBodegas(db) }));
    const revisiones = (datos?.bodegas ?? [])
        .map((b) => ({ bodega: b, conteo: datos.conteos.find((c) => c.bodegaId === b.id && c.estado !== 'Programado') }))
        .filter((x) => x.conteo);

    return (
        <Pantalla menu>
            <Titulo texto="Gestión" subtitulo="Monitorea revisiones de bodegas" />
            <Boton variante="oscuro" texto="Ver todas las bodegas" radio={16} onPress={() => ir('mapa', { volverA: 'Gestión' })} />
            <View style={{ height: 20 }} />
            <View style={{ gap: 12 }}>
                {revisiones.map(({ bodega, conteo }) => (
                    <Tarjeta key={bodega.id}>
                        <View style={estilos.cabecera}>
                            <View style={{ flex: 1 }}>
                                <Text style={tx.fuerte}>{bodega.nombre} - Inventario {fechaCorta(conteo.inicio)}</Text>
                                <Text style={tx.pequeno}>{fechaLarga(conteo.inicio)}</Text>
                            </View>
                            <Insignia texto={conteo.estado === 'Revisado' ? 'Revisado' : 'Pendiente'} />
                        </View>
                        <View style={estilos.bloque}>
                            <Eyebrow>Jefe de bodega</Eyebrow>
                            <Text style={estilos.jefe}>{bodega.jefe ?? 'Sin asignar'}</Text>
                        </View>
                        <View style={estilos.bloque}>
                            <Eyebrow>Observaciones</Eyebrow>
                            <Text style={estilos.observaciones}>{observaciones(conteo, conteo.resumen)}</Text>
                        </View>
                        <Boton
                            variante="contorno"
                            texto="Ver ubicación en mapa →"
                            radio={12}
                            tamano={13}
                            style={{ paddingVertical: 11 }}
                            onPress={() => ir('mapa', { bodegaId: bodega.id, volverA: 'Gestión' })}
                        />
                    </Tarjeta>
                ))}
            </View>
        </Pantalla>
    );
}

const estilos = StyleSheet.create({
    cabecera: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', gap: 10, marginBottom: 12 },
    bloque: { borderBottomWidth: 1, borderBottomColor: 'rgba(10, 10, 10, 0.06)', paddingBottom: 12, marginBottom: 12 },
    jefe: { fontSize: 13, fontWeight: '600', color: colores.negro },
    observaciones: { fontSize: 13, lineHeight: 19, color: colores.grisOscuro },
});
