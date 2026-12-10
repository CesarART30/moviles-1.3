// Programar un conteo, o editarlo mientras siga Programado (guía 8.3)
import { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useApp, useDatos } from '../../context/AppContext';
import { cancelarConteo, contarAlcance, listarBodegas, listarProductos, listarUsuarios, obtenerConteo, programarConteo } from '../../data/repo.js';
import { diaSemana, enDia, fechaCorta, fechaLarga, hora12, horasDe, inicioDelDia, minutosDelDia, norm, plural } from '../../logica/inventario.js';
import {
    Boton, BotonVolver, Campo, CampoSelector, Casilla, Chip, Chips, Eyebrow, FilaLista, Hoja, Interruptor, Pantalla, Segmentado, Tarjeta, Titulo, tx,
} from '../../components/ui';

const ALCANCES = [{ clave: 'toda', texto: 'Toda la bodega' }, { clave: 'categoria', texto: 'Por categoría' }, { clave: 'seleccion', texto: 'Seleccionados' }];
const HORARIOS = Array.from({ length: 33 }, (_, i) => 360 + i * 30); // de 6:00 AM a 10:00 PM, cada media hora
// ponytail: fecha y hora se eligen en una hoja con opciones (sin librería de calendario); el repositorio igual rechaza fechas pasadas
const DIAS = 21;

export default function ProgramarScreen({ params }) {
    const { db, volver, hacer, avisar, confirmar } = useApp();
    const editandoId = params.conteoId ?? null;
    const bodegas = useDatos(listarBodegas);
    const usuarios = useDatos(listarUsuarios);
    const actual = useDatos((conexion) => (editandoId ? obtenerConteo(conexion, editandoId) : Promise.resolve(null)), [editandoId]);

    const [bodegaId, setBodegaId] = useState(null);
    const [responsableId, setResponsableId] = useState(null);
    const [dia, setDia] = useState(inicioDelDia(Date.now()));
    const [desdeMin, setDesdeMin] = useState(8 * 60);
    const [hastaMin, setHastaMin] = useState(14 * 60);
    const [alcance, setAlcance] = useState('toda');
    const [categoria, setCategoria] = useState(null);
    const [seleccion, setSeleccion] = useState([]);
    const [ciego, setCiego] = useState(false);
    const [buscar, setBuscar] = useState('');
    const [hoja, setHoja] = useState(null); // 'fecha' | 'desde' | 'hasta'

    // al editar, el formulario arranca con lo programado (solo la primera vez que llega el conteo)
    useEffect(() => {
        if (!actual) return;
        const c = actual.conteo;
        setBodegaId(c.bodegaId); setResponsableId(c.responsableId); setDia(inicioDelDia(c.inicio));
        setDesdeMin(minutosDelDia(c.inicio)); setHastaMin(minutosDelDia(c.fin));
        setAlcance(c.alcance); setCategoria(c.categoria); setCiego(!!c.ciego);
        setSeleccion(c.alcance === 'seleccion' ? actual.lineas.map((l) => l.productoId) : []);
    }, [actual?.conteo?.id]);

    const productos = useDatos((conexion) => (bodegaId ? listarProductos(conexion, { bodegaId, soloActivos: true }) : Promise.resolve([])), [bodegaId]);
    const categorias = [...new Set((productos ?? []).map((p) => p.categoria))].sort();
    const operadores = (usuarios ?? []).filter((u) => u.rol === 'Operador' && u.activo && u.bodegaId === bodegaId);
    const inicio = enDia(dia, desdeMin);
    const fin = enDia(dia, hastaMin);
    const alcanzados = useDatos((conexion) => contarAlcance(conexion, { bodegaId, alcance, categoria, seleccion }), [bodegaId, alcance, categoria, seleccion.join(',')]);

    const elegirBodega = (id) => {
        if (id === bodegaId) return;
        setBodegaId(id); setResponsableId(null); setCategoria(null); setSeleccion([]); setBuscar('');
    };
    const alternar = (id) => setSeleccion((s) => (s.includes(id) ? s.filter((x) => x !== id) : [...s, id]));
    const texto = norm(buscar.trim());
    const visibles = (productos ?? []).filter((p) => !texto || norm(`${p.nombre} ${p.codigo} ${p.barras}`).includes(texto));
    const hoy = inicioDelDia(Date.now());
    const dias = Array.from({ length: DIAS }, (_, i) => inicioDelDia(hoy + i * 864e5 + 12 * 3600e3));

    async function guardar() {
        const r = await hacer(programarConteo(db, { bodegaId, responsableId, inicio, fin, alcance, categoria, seleccion, ciego }, Date.now(), editandoId));
        if (!r.ok) return;
        volver();
        avisar(editandoId ? 'Conteo actualizado' : 'Conteo programado');
    }

    const puedeCancelar = actual && Date.now() < actual.conteo.inicio;
    const cancelar = () => confirmar(
        'Cancelar conteo',
        `Se eliminará el conteo de ${actual.conteo.bodega} del ${fechaCorta(actual.conteo.inicio)} y ${actual.conteo.responsable} dejará de verlo.`,
        'Sí, cancelar',
        async () => {
            const r = await hacer(cancelarConteo(db, editandoId, Date.now()));
            if (r.ok) { volver(); avisar('Conteo cancelado'); }
        },
    );

    const n = alcanzados?.productos ?? 0;
    const e = alcanzados?.estantes ?? 0;
    const resumen = bodegaId && alcanzados
        ? `Se contarán ${n} ${plural(n, 'producto', 'productos')} en ${e} ${plural(e, 'estante', 'estantes')}${fin > inicio ? ` · ${horasDe(fin - inicio)}` : ''}`
        : null;

    return (
        <>
            <Pantalla>
                <BotonVolver texto="Conteos" onPress={() => volver()} />
                <Titulo texto={editandoId ? 'Editar conteo' : 'Programar conteo'} subtitulo="Define quién, cuándo y qué se cuenta" />

                <Eyebrow>Bodega</Eyebrow>
                <Chips>{(bodegas ?? []).map((b) => <Chip key={b.id} texto={b.nombre} activo={b.id === bodegaId} onPress={() => elegirBodega(b.id)} />)}</Chips>

                <Eyebrow>Responsable</Eyebrow>
                {bodegaId && operadores.length ? (
                    <Chips>{operadores.map((u) => <Chip key={u.id} texto={u.nombre} activo={u.id === responsableId} onPress={() => setResponsableId(u.id)} />)}</Chips>
                ) : (
                    <Text style={[tx.pequeno, { marginBottom: 18 }]}>{bodegaId ? 'Esta bodega no tiene operadores activos.' : 'Elige primero la bodega.'}</Text>
                )}

                <Eyebrow>Fecha</Eyebrow>
                <CampoSelector valor={fechaLarga(dia)} onPress={() => setHoja('fecha')} />
                <Eyebrow>Horario</Eyebrow>
                <View style={{ flexDirection: 'row', gap: 10 }}>
                    <CampoSelector valor={hora12(inicio)} onPress={() => setHoja('desde')} />
                    <CampoSelector valor={hora12(fin)} onPress={() => setHoja('hasta')} />
                </View>

                <Eyebrow>Alcance</Eyebrow>
                <Segmentado opciones={ALCANCES} valor={alcance} onChange={setAlcance} />
                {alcance === 'categoria' ? (
                    bodegaId && categorias.length ? (
                        <Chips>{categorias.map((c) => <Chip key={c} texto={c} activo={c === categoria} onPress={() => setCategoria(c)} />)}</Chips>
                    ) : (
                        <Text style={[tx.pequeno, { marginBottom: 14 }]}>{bodegaId ? 'Esta bodega no tiene productos activos.' : 'Elige primero la bodega.'}</Text>
                    )
                ) : null}
                {alcance === 'seleccion' ? (
                    <>
                        <Campo placeholder="Buscar producto" value={buscar} onChangeText={setBuscar} margen={10} />
                        <Tarjeta style={estilos.lista}>
                            {visibles.map((p, i) => (
                                <FilaLista
                                    key={p.id}
                                    compacta
                                    sinFlecha
                                    ultima={i === visibles.length - 1}
                                    onPress={() => alternar(p.id)}
                                    izquierda={<Casilla marcada={seleccion.includes(p.id)} onPress={() => alternar(p.id)} />}
                                    titulo={p.nombre}
                                    subtitulo={`${p.codigo} · ${p.ubicacion ?? 'Sin ubicación'}`}
                                />
                            ))}
                            {!visibles.length ? <Text style={[tx.pequeno, { paddingVertical: 12 }]}>{bodegaId ? 'Sin resultados.' : 'Elige primero la bodega.'}</Text> : null}
                        </Tarjeta>
                    </>
                ) : null}

                <Tarjeta style={estilos.ciego}>
                    <View style={{ flex: 1 }}>
                        <Text style={tx.fuerte}>Conteo ciego</Text>
                        <Text style={tx.pequeno}>El operador no verá el stock</Text>
                    </View>
                    <Interruptor valor={ciego} onChange={setCiego} etiqueta="Conteo ciego" />
                </Tarjeta>

                {resumen ? <Text style={[tx.etiqueta, { marginVertical: 14 }]}>{resumen}</Text> : <View style={{ height: 14 }} />}
                <Boton texto={editandoId ? 'Guardar cambios' : 'Programar conteo'} radio={16} onPress={guardar} />
                {puedeCancelar ? <View style={{ marginTop: 6 }}><Boton variante="textoRojo" texto="Cancelar conteo" onPress={cancelar} /></View> : null}
            </Pantalla>

            <Hoja visible={hoja === 'fecha'} onClose={() => setHoja(null)}>
                <Text style={[tx.destacado, { marginBottom: 12 }]}>Fecha del conteo</Text>
                <Chips>
                    {dias.map((d, i) => (
                        <Chip key={d} texto={fechaCorta(d)} subtitulo={i === 0 ? 'Hoy' : i === 1 ? 'Mañana' : diaSemana(d)} activo={d === dia} onPress={() => { setDia(d); setHoja(null); }} />
                    ))}
                </Chips>
            </Hoja>
            <Hoja visible={hoja === 'desde' || hoja === 'hasta'} onClose={() => setHoja(null)}>
                <Text style={[tx.destacado, { marginBottom: 12 }]}>{hoja === 'desde' ? 'Hora de inicio' : 'Hora de fin'}</Text>
                <Chips>
                    {HORARIOS.map((m) => (
                        <Chip
                            key={m}
                            texto={hora12(enDia(dia, m))}
                            activo={m === (hoja === 'desde' ? desdeMin : hastaMin)}
                            onPress={() => { (hoja === 'desde' ? setDesdeMin : setHastaMin)(m); setHoja(null); }}
                        />
                    ))}
                </Chips>
            </Hoja>
        </>
    );
}

const estilos = StyleSheet.create({
    lista: { paddingVertical: 4, paddingHorizontal: 14, marginBottom: 14 },
    ciego: { flexDirection: 'row', alignItems: 'center', gap: 12 },
});
