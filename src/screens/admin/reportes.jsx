// Aprobar reportes de defecto y su detalle (guía 8.5)
import { useState } from 'react';
import { Image, StyleSheet, Text, View } from 'react-native';
import { colores } from '../../theme';
import { useApp, useDatos } from '../../context/AppContext';
import { aprobarReporte, listarReportes, obtenerReporte, obtenerUsuario, rechazarReporte } from '../../data/repo.js';
import { fechaCorta, hora24, plural } from '../../logica/inventario.js';
import { Boton, BotonVolver, Campo, EstadoVacio, Eyebrow, FilaLista, Hoja, Insignia, Pantalla, Segmentado, Tarjeta, Titulo, tx } from '../../components/ui';

const FILTROS = [{ clave: 'En revisión', texto: 'Por aprobar' }, { clave: 'Aprobado', texto: 'Aprobados' }, { clave: 'Rechazado', texto: 'Rechazados' }];
const VACIO = {
    'En revisión': ['No hay reportes por aprobar', 'Aquí aparecerán los reportes que envíen los operadores.'],
    Aprobado: ['No hay reportes aprobados', 'Aquí aparecerán los reportes que apruebes.'],
    Rechazado: ['No hay reportes rechazados', 'Aquí aparecerán los reportes que rechaces, con su motivo.'],
};

// La foto del reporte (4:3). Los reportes de ejemplo no traen foto.
function Foto({ uri, estilo }) {
    return uri ? <Image source={{ uri }} style={estilo} /> : (
        <View style={[estilo, estilos.sinFoto]}><Text style={tx.pequeno}>Sin foto</Text></View>
    );
}

export function AprobarScreen() {
    const { ir } = useApp();
    const reportes = useDatos(listarReportes);
    const [estado, setEstado] = useState('En revisión');
    const lista = (reportes ?? []).filter((r) => r.estado === estado);

    return (
        <Pantalla menu>
            <Titulo texto="Aprobar reportes" subtitulo="Decide si se dan de baja los productos reportados" />
            <Segmentado opciones={FILTROS} valor={estado} onChange={setEstado} />
            <View style={{ gap: 10 }}>
                {lista.map((r) => (
                    <FilaLista
                        key={r.id}
                        izquierda={<Foto uri={r.foto} estilo={estilos.miniatura} />}
                        titulo={`${r.codigo} · ${r.producto}`}
                        subtitulo={`${r.tipo} · ${r.unidades} u · ${r.bodega}\n${r.reportadoPor} · ${fechaCorta(r.creadoEn)}`}
                        derecha={<Insignia texto={r.estado} />}
                        onPress={() => ir('detalleReporte', { reporteId: r.id })}
                    />
                ))}
                {reportes && !lista.length ? <EstadoVacio titulo={VACIO[estado][0]} texto={VACIO[estado][1]} /> : null}
            </View>
        </Pantalla>
    );
}

export function DetalleReporteScreen({ params }) {
    const { db, usuario, volver, confirmar, hacer, avisar } = useApp();
    const datos = useDatos(async (conexion) => {
        const r = await obtenerReporte(conexion, params.reporteId);
        return r && { r, decidio: r.decididoPor ? await obtenerUsuario(conexion, r.decididoPor) : null };
    }, [params.reporteId]);
    const [hoja, setHoja] = useState(false);
    const [motivo, setMotivo] = useState('');

    if (!datos) {
        return (
            <Pantalla>
                <BotonVolver texto="Aprobar" onPress={() => volver()} />
                <Titulo texto="Reporte" subtitulo="Cargando…" />
            </Pantalla>
        );
    }
    const { r, decidio } = datos;
    const abierto = r.estado === 'En revisión';
    const filas = [
        ['Código', r.codigoProducto],
        ['Ubicación', `${r.bodega} · ${r.ubicacion ?? 'Sin ubicación'}`],
        ['Tipo', r.tipo],
        ['Unidades afectadas', String(r.unidades)],
        ['Reportado por', `${r.reportadoPor} · ${fechaCorta(r.creadoEn)}`],
    ];

    const aprobar = () => confirmar(
        'Aprobar reporte',
        `Se darán de baja ${r.unidades} ${plural(r.unidades, 'unidad', 'unidades')} de ${r.producto} del stock del sistema.`,
        'Aprobar',
        async () => {
            const res = await hacer(aprobarReporte(db, r.id, usuario.id, Date.now()));
            if (res.ok) { volver(); avisar('Reporte aprobado'); }
        },
    );
    async function rechazar() {
        const res = await hacer(rechazarReporte(db, r.id, motivo, usuario.id, Date.now()));
        if (!res.ok) return;
        setHoja(false);
        volver();
        avisar('Reporte rechazado');
    }

    return (
        <>
            <Pantalla>
                <BotonVolver texto="Aprobar" onPress={() => volver()} />
                <Foto uri={r.foto} estilo={estilos.foto} />
                <View style={estilos.cabecera}>
                    <Text style={estilos.codigo}>{r.codigo}</Text>
                    <Insignia texto={r.estado} />
                </View>
                <Text style={[tx.h2, { marginBottom: 14 }]}>{r.producto}</Text>

                <Tarjeta style={{ paddingVertical: 4, paddingHorizontal: 14, marginBottom: 18 }}>
                    {filas.map(([etiqueta, valor], i) => (
                        <View key={etiqueta} style={[estilos.dato, i < filas.length - 1 && estilos.datoBorde]}>
                            <Text style={tx.pequeno}>{etiqueta}</Text>
                            <Text style={[tx.fuerte, { flexShrink: 1, textAlign: 'right' }]}>{valor}</Text>
                        </View>
                    ))}
                </Tarjeta>

                <Eyebrow>Descripción</Eyebrow>
                <Text style={[tx.cuerpo, { marginBottom: 20 }]}>{r.descripcion}</Text>

                {abierto ? (
                    <View style={{ gap: 10 }}>
                        <Boton texto="Aprobar" radio={16} onPress={aprobar} />
                        <Boton variante="contorno" texto="Rechazar" radio={16} onPress={() => setHoja(true)} />
                    </View>
                ) : r.estado === 'Aprobado' ? (
                    <Text style={tx.cuerpo}>Aprobado por {decidio?.nombre ?? 'Administrador'} · {fechaCorta(r.decididoEn)}, {hora24(r.decididoEn)}</Text>
                ) : (
                    <>
                        <Text style={tx.cuerpo}>Rechazado por {decidio?.nombre ?? 'Administrador'} · {fechaCorta(r.decididoEn)}, {hora24(r.decididoEn)}</Text>
                        <Text style={[tx.cuerpo, { marginTop: 6 }]}>Motivo: {r.motivo}</Text>
                    </>
                )}
            </Pantalla>

            <Hoja visible={hoja} onClose={() => setHoja(false)}>
                <Text style={[tx.destacado, { marginBottom: 14 }]}>Rechazar {r.codigo}</Text>
                <Campo eyebrow="Motivo del rechazo" value={motivo} onChangeText={setMotivo} multilinea />
                <Boton variante="oscuro" texto="Rechazar reporte" radio={16} onPress={rechazar} />
            </Hoja>
        </>
    );
}

const estilos = StyleSheet.create({
    miniatura: { width: 56, height: 56, borderRadius: 10 },
    foto: { width: '100%', aspectRatio: 4 / 3, borderRadius: 16, marginBottom: 16 },
    sinFoto: { backgroundColor: colores.grisClaro, alignItems: 'center', justifyContent: 'center' },
    cabecera: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 },
    codigo: { fontSize: 12, fontWeight: '700', letterSpacing: 0.5, color: colores.gris },
    dato: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 12, paddingVertical: 12 },
    datoBorde: { borderBottomWidth: 1, borderBottomColor: 'rgba(10, 10, 10, 0.06)' },
});
