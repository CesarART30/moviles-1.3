// Revisión de un conteo: aprobar el ajuste o pedir un reconteo (guía 8.4). En curso queda en modo seguimiento.
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { colores } from '../../theme';
import { useApp, useDatos } from '../../context/AppContext';
import { aprobarAjuste, listarReportes, obtenerConteo, obtenerUsuario, pedirReconteo } from '../../data/repo.js';
import { fechaCorta, formatoPct, hasta, hora12, hora24, horaCorta, pctProducto, plural, rangoHoras, resultado, resumen } from '../../logica/inventario.js';
import { Boton, BotonVolver, Campo, Casilla, EstadoVacio, Eyebrow, FilaLista, Hoja, Insignia, Pantalla, ResumenConteo, Tarjeta, Titulo, colorNivel, tx } from '../../components/ui';

export default function RevisionScreen({ params }) {
    const { db, usuario, volver, ir, confirmar, hacer, avisar } = useApp();
    const datos = useDatos(async (conexion) => {
        const d = await obtenerConteo(conexion, params.conteoId);
        if (!d) return null;
        return {
            ...d,
            reportes: await listarReportes(conexion, { conteoId: params.conteoId }),
            aprobador: d.conteo.aprobadoPor ? await obtenerUsuario(conexion, d.conteo.aprobadoPor) : null,
        };
    }, [params.conteoId]);

    const [recontando, setRecontando] = useState(false); // con casillas para marcar productos
    const [marcados, setMarcados] = useState([]);
    const [hoja, setHoja] = useState(false);
    const [motivo, setMotivo] = useState('');

    if (!datos) {
        return (
            <Pantalla>
                <BotonVolver texto="Conteos" onPress={() => volver()} />
                <Titulo texto="Revisión" subtitulo={datos === null ? 'Cargando…' : undefined} />
            </Pantalla>
        );
    }
    const { conteo: c, lineas, reportes, aprobador } = datos;
    const r = resumen(lineas);
    const porRevisar = c.estado === 'Por revisar';
    const alternar = (id) => setMarcados((m) => (m.includes(id) ? m.filter((x) => x !== id) : [...m, id]));

    const cierre = c.estado === 'Por revisar' || c.estado === 'Revisado'
        ? (c.cierre === 'tiempo' ? `Se cerró por tiempo agotado a las ${hora12(c.finalizadoEn)}` : `Finalizado a las ${horaCorta(c.finalizadoEn)}`)
        : c.estado === 'En curso' ? `En curso · termina a las ${hora12(hasta(c))}` : null;

    function aprobar() {
        const cambian = lineas.filter((l) => l.contado !== l.sistema).length;
        confirmar(
            'Aprobar ajuste',
            cambian
                ? `El stock del sistema se reemplazará por las cantidades contadas en ${cambian} ${plural(cambian, 'producto', 'productos')}. Esta acción no se puede deshacer.`
                : 'Todos los productos cuadran, así que el stock del sistema no cambia. Esta acción no se puede deshacer.',
            'Aprobar',
            async () => {
                const res = await hacer(aprobarAjuste(db, c.id, usuario.id, Date.now()));
                if (res.ok) { volver(); avisar('Ajuste aprobado'); }
            },
        );
    }
    // el primer toque activa las casillas; el segundo (con productos marcados) abre la hoja del motivo
    async function solicitarReconteo() {
        if (!recontando) { setRecontando(true); return; }
        if (!marcados.length) { await hacer(pedirReconteo(db, c.id, [], '', Date.now())); return; } // "Selecciona al menos un producto"
        setHoja(true);
    }
    async function enviarReconteo() {
        const res = await hacer(pedirReconteo(db, c.id, marcados, motivo, Date.now()));
        if (!res.ok) return;
        setHoja(false);
        volver();
        avisar('Reconteo solicitado');
    }
    const salirDeReconteo = () => { setRecontando(false); setMarcados([]); };

    return (
        <>
            <Pantalla>
                <BotonVolver texto="Conteos" onPress={() => volver()} />
                <Titulo texto={`Revisión · ${c.bodega}`} />
                <View style={estilos.meta}>
                    <Insignia texto={c.estado} />
                    <Text style={[tx.etiqueta, { flex: 1 }]}>{c.responsable} · {fechaCorta(c.inicio)} · {rangoHoras(c.inicio, c.fin)}</Text>
                </View>
                {cierre ? <Text style={[tx.pequeno, { marginBottom: 14 }]}>{cierre}</Text> : null}
                {c.estado === 'En curso' && c.motivoReconteo ? <Text style={[tx.pequeno, { marginBottom: 14 }]}>Reconteo: {c.motivoReconteo}</Text> : null}
                {c.ciego ? <Text style={[tx.pequeno, { marginBottom: 14 }]}>Conteo ciego: el operador no ve el stock del sistema hasta finalizar.</Text> : null}

                <ResumenConteo r={r} conProductos style={{ marginBottom: 18 }} />

                <Eyebrow>Productos</Eyebrow>
                <Tarjeta style={{ paddingVertical: 4, paddingHorizontal: 14, marginBottom: 18 }}>
                    {lineas.map((l, i) => {
                        const res = resultado(l.sistema, l.contado);
                        const pct = l.contado == null ? 0 : pctProducto(l.sistema, l.contado);
                        const marcado = marcados.includes(l.productoId);
                        return (
                            <Pressable
                                key={l.productoId}
                                onPress={recontando ? () => alternar(l.productoId) : undefined}
                                disabled={!recontando}
                                style={[estilos.linea, i < lineas.length - 1 && estilos.lineaBorde]}
                            >
                                <View style={estilos.lineaFila}>
                                    {recontando ? <Casilla marcada={marcado} onPress={() => alternar(l.productoId)} /> : null}
                                    <View style={{ flex: 1 }}>
                                        <Text style={tx.fuerte}>{l.nombre}</Text>
                                        <Text style={[tx.pequeno, { marginTop: 2 }]}>
                                            {l.codigo} · {l.ubicacion ?? 'Sin ubicación'}
                                            {l.contado != null ? <Text style={{ color: pct >= 10 ? colorNivel(pct) : colores.gris }}> · {formatoPct(pct)} %</Text> : null}
                                        </Text>
                                    </View>
                                    <View style={{ alignItems: 'flex-end', gap: 4 }}>
                                        <Text style={tx.fuerte}>{l.sistema} → {l.contado == null ? '—' : l.contado}</Text>
                                        <Insignia texto={res.tipo === 'SinContar' ? 'Sin contar' : res.tipo === 'Cuadra' ? 'Cuadra' : `${res.tipo} ${res.n}`} estado={res.tipo === 'SinContar' ? 'Sin contar' : res.tipo} />
                                    </View>
                                </View>
                                {l.observacion ? <Text style={estilos.observacion}>“{l.observacion}”</Text> : null}
                                {l.automatico ? <Text style={estilos.observacion}>No se contó: quedó en 0 al cerrarse el conteo.</Text> : null}
                            </Pressable>
                        );
                    })}
                </Tarjeta>

                {reportes.length ? (
                    <>
                        <Eyebrow>Reportes de defecto</Eyebrow>
                        <View style={{ gap: 10, marginBottom: 18 }}>
                            {reportes.map((rep) => (
                                <FilaLista
                                    key={rep.id}
                                    titulo={`${rep.codigo} · ${rep.producto}`}
                                    subtitulo={`${rep.tipo} · ${rep.unidades} u`}
                                    derecha={<Insignia texto={rep.estado} />}
                                    onPress={() => ir('detalleReporte', { reporteId: rep.id })}
                                />
                            ))}
                        </View>
                    </>
                ) : null}

                {c.estado === 'Revisado' ? (
                    <Text style={tx.cuerpo}>Aprobado por {aprobador?.nombre ?? 'Administrador'} · {fechaCorta(c.aprobadoEn)}, {hora24(c.aprobadoEn)}</Text>
                ) : null}
                {c.estado === 'En curso' && !lineas.length ? <EstadoVacio titulo="Sin productos" texto="Este conteo no tiene productos." /> : null}

                {porRevisar ? (
                    <View style={{ gap: 10 }}>
                        {recontando ? <Text style={tx.cuerpo}>Marca los productos que se deben volver a contar y toca Solicitar reconteo.</Text> : null}
                        {!recontando ? <Boton texto="Aprobar ajuste" radio={16} onPress={aprobar} /> : null}
                        <Boton variante="contorno" texto="Solicitar reconteo" radio={16} onPress={solicitarReconteo} />
                        {recontando ? <Boton variante="texto" texto="Cancelar" onPress={salirDeReconteo} /> : null}
                    </View>
                ) : null}
            </Pantalla>

            <Hoja visible={hoja} onClose={() => setHoja(false)}>
                <Text style={[tx.destacado, { marginBottom: 4 }]}>Reconteo de {marcados.length} {plural(marcados.length, 'producto', 'productos')}</Text>
                <Text style={[tx.pequeno, { marginBottom: 14 }]}>El operador verá el motivo y solo recontará esos productos.</Text>
                <Campo eyebrow="Motivo del reconteo" value={motivo} onChangeText={setMotivo} multilinea />
                <Boton texto="Enviar a reconteo" radio={16} onPress={enviarReconteo} />
            </Hoja>
        </>
    );
}

const estilos = StyleSheet.create({
    meta: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 8, flexWrap: 'wrap' },
    linea: { paddingVertical: 12 },
    lineaBorde: { borderBottomWidth: 1, borderBottomColor: 'rgba(10, 10, 10, 0.06)' },
    lineaFila: { flexDirection: 'row', alignItems: 'center', gap: 12 },
    observacion: { fontSize: 12, color: colores.grisOscuro, marginTop: 8, lineHeight: 17 },
});
