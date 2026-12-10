import { useEffect, useRef, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { colores, textoAjustable, vidrioOscuro } from '../theme';
import { useApp, useDatos, useRestante } from '../context/AppContext';
import { buscarPorBarras, finalizarConteo, guardarLinea, listarProductos, obtenerConteo } from '../data/repo.js';
import {
    esBarras, esReconteo, exigeObservacion, formatoPct, hasta, nivel, norm, palabraNivel, pctProducto, resultado, resumen, restante,
} from '../logica/inventario.js';
import StockProveedor from '../components/StockProveedor';
import {
    Barra, Boton, BotonVolver, Campo, CampoLectura, Divisor, Eyebrow, FilaLista, Insignia, Pantalla, ResumenConteo, Stepper, Tarjeta, colorNivel, tx,
} from '../components/ui';

// "Faltante 6" / "Sobrante 9" / "Cuadra" con la variante de color que le toca
function resultadoInsignia(sistema, contado) {
    const r = resultado(sistema, contado);
    return <Insignia texto={r.tipo === 'Cuadra' ? 'Cuadra' : `${r.tipo} ${r.n}`} estado={r.tipo} />;
}

export default function ConteoScreen({ params }) {
    const { db, usuario, volver, ir, alertar, confirmar, hacer } = useApp();
    const datos = useDatos((conexion) => obtenerConteo(conexion, params.conteoId), [params.conteoId]);
    const bodegaId = datos?.conteo.bodegaId ?? -1;
    const productos = useDatos((conexion) => listarProductos(conexion, { bodegaId }), [bodegaId]);

    const [sel, setSel] = useState(null); // producto elegido en el formulario
    const [cantidad, setCantidad] = useState(null);
    const [observacion, setObservacion] = useState('');
    const [busqueda, setBusqueda] = useState('');
    const [proveedor, setProveedor] = useState(false);
    const inicial = useRef(false);
    const estadoAntes = useRef(null);

    const conteo = datos?.conteo;
    const resta = useRestante(conteo?.estado === 'En curso' ? hasta(conteo) : null);

    const lineas = datos?.lineas ?? [];
    const reconteo = !!conteo && esReconteo(conteo);
    const visibles = reconteo ? lineas.filter((l) => l.marcado) : lineas;
    const esMio = !!conteo && conteo.responsableId === usuario.id;
    const editable = !!conteo && esMio && conteo.estado === 'En curso' && resta !== 0; // RN-51
    const oculto = !!conteo?.ciego && conteo?.estado === 'En curso'; // RN-52: nada del sistema mientras se cuenta
    const actual = lineas.find((l) => l.productoId === sel);

    function elegir(l) {
        setSel(l.productoId);
        setCantidad(l.contado);
        setObservacion(l.observacion ?? '');
        setBusqueda('');
    }
    // el siguiente producto sin contar, a partir del que se acaba de guardar
    function siguiente(excluir) {
        const desde = visibles.findIndex((l) => l.productoId === excluir);
        const pendientes = visibles.filter((l) => l.contado == null && l.productoId !== excluir);
        const proximo = pendientes.find((l) => visibles.indexOf(l) > desde) ?? pendientes[0];
        if (proximo) return elegir(proximo);
        setSel(null);
        setCantidad(null);
        setObservacion('');
    }

    useEffect(() => {
        if (datos && editable && !inicial.current) {
            inicial.current = true;
            siguiente(null);
        }
    }, [datos, editable]);

    // Al agotarse el tiempo el conteo se cierra solo (RN-26): avisar una vez
    useEffect(() => {
        if (!conteo) return;
        if (estadoAntes.current === 'En curso' && conteo.estado === 'Por revisar' && conteo.cierre === 'tiempo' && esMio) {
            alertar('Tiempo agotado', conteo.reabiertoHasta
                ? 'El reconteo se cerró. Los productos sin recontar conservaron su cantidad anterior.'
                : 'El conteo se cerró. Los productos sin contar se registraron como faltantes.');
        }
        estadoAntes.current = conteo.estado;
    }, [conteo?.estado, conteo?.cierre]);

    function fuera(p) {
        alertar('Producto fuera del conteo', p.bodegaId !== conteo.bodegaId
            ? `Este producto pertenece a ${p.bodega}.`
            : 'Este producto no está incluido en el conteo de hoy.');
    }
    async function procesarCodigo(barras) {
        const p = await buscarPorBarras(db, barras);
        if (!p) return alertar('Código no registrado', 'Pide al administrador que registre el producto en el catálogo.');
        const l = visibles.find((x) => x.productoId === p.id);
        if (l) elegir(l); else fuera(p);
    }
    // el Escáner (modo buscar) vuelve con el código leído
    useEffect(() => {
        if (params.retorno?.barras && datos) procesarCodigo(params.retorno.barras);
    }, [params.retorno?.n]);

    const texto = norm(busqueda.trim());
    const coincidencias = texto ? visibles.filter((l) => norm(`${l.nombre} ${l.codigo} ${l.barras}`).includes(texto)).slice(0, 5) : [];
    async function buscar() {
        const t = busqueda.trim();
        if (!t) return;
        if (esBarras(t)) return procesarCodigo(t);
        if (coincidencias.length) return elegir(coincidencias[0]);
        const p = (await listarProductos(db, { texto: t }))[0];
        if (p) fuera(p);
    }

    async function guardar() {
        if (!sel || cantidad == null) return alertar('Campos incompletos.', 'Selecciona un producto e ingresa la cantidad contada.');
        const r = await hacer(guardarLinea(db, { conteoId: conteo.id, productoId: sel, contado: cantidad, observacion }, usuario.id, Date.now()));
        if (r.ok) siguiente(sel);
    }
    function reportar() {
        if (!sel) return alertar('Selecciona un producto', 'Elige el producto que quieres reportar.');
        ir('reporte', { productoId: sel, desdeConteo: { conteoId: conteo.id, ciego: !!conteo.ciego } });
    }
    function finalizar() {
        const faltan = visibles.filter((l) => l.contado == null).length;
        const ejecutar = async () => {
            const r = await hacer(finalizarConteo(db, conteo.id, usuario.id, Date.now()));
            if (r.ok) volver();
        };
        if (!faltan) return confirmar('¿Finalizar conteo?', 'Ya no podrás editarlo. Pasará a revisión del administrador.', 'Finalizar', ejecutar);
        const uno = faltan === 1;
        confirmar(
            'Quedan productos sin contar',
            reconteo
                ? `${faltan} ${uno ? 'producto conservará' : 'productos conservarán'} su cantidad anterior. ¿Finalizar igual?`
                : `${faltan} ${uno ? 'producto se registrará' : 'productos se registrarán'} con cantidad 0 (faltante total). ¿Finalizar igual?`,
            'Finalizar',
            ejecutar,
        );
    }

    if (!conteo) return <Pantalla><BotonVolver texto="Inventarios" onPress={() => volver()} /></Pantalla>;

    const hechos = visibles.filter((l) => l.contado != null).length;
    const r = resumen(visibles);
    const conCantidad = actual && cantidad != null;
    const pct = conCantidad ? pctProducto(actual.sistema, cantidad) : 0;
    const exige = conCantidad && exigeObservacion(actual.sistema, cantidad, !!conteo.ciego);
    const inventario = {
        nombre: conteo.bodega,
        categoria: conteo.categoriaBodega,
        stock: Object.fromEntries((productos ?? []).filter((p) => p.sku && p.activo).map((p) => [p.sku, p.stock])),
        minimos: Object.fromEntries((productos ?? []).filter((p) => p.sku && p.activo).map((p) => [p.sku, p.minimo])),
    };

    return (
        <Pantalla>
            <BotonVolver texto="Inventarios" onPress={() => volver()} />
            <View style={estilos.titulo}>
                <Text style={estilos.h1} {...textoAjustable}>Conteo · {conteo.bodega}</Text>
                {conteo.estado === 'En curso' ? <View style={estilos.pill}><Text style={estilos.pillTexto}>{restante(resta ?? 0)}</Text></View> : null}
            </View>
            <Text style={estilos.subtitulo}>{conteo.categoriaBodega} · {hechos} de {visibles.length} productos contados</Text>
            {conteo.estado !== 'En curso' ? <View style={{ marginTop: 8 }}><Insignia texto={conteo.estado} /></View> : null}
            <View style={{ marginTop: 10, marginBottom: 18 }}><Barra pct={visibles.length ? (hechos / visibles.length) * 100 : 0} /></View>

            {conteo.estado === 'En curso' && !esMio ? (
                <Text style={[tx.pequeno, { marginBottom: 14 }]}>Solo lectura · {conteo.responsable} está a cargo de este conteo.</Text>
            ) : null}
            {reconteo && conteo.estado === 'En curso' ? (
                <Tarjeta style={{ marginBottom: 18 }}><Text style={tx.fuerte}>Reconteo solicitado: {conteo.motivoReconteo}</Text></Tarjeta>
            ) : null}

            {editable ? (
                <>
                    <Eyebrow>Producto</Eyebrow>
                    <View style={[estilos.fila, { marginBottom: 10 }]}>
                        <View style={{ flex: 1 }}>
                            <Campo
                                placeholder="Buscar nombre o código"
                                value={busqueda}
                                onChangeText={setBusqueda}
                                onSubmitEditing={buscar}
                                returnKeyType="search"
                                margen={0}
                            />
                        </View>
                        <Boton variante="oscuro" texto="Escanear" onPress={() => ir('escaner', { modo: 'buscar' })} style={{ paddingVertical: 12 }} />
                    </View>
                    {texto ? (
                        coincidencias.length ? (
                            <View style={{ gap: 8, marginBottom: 10 }}>
                                {coincidencias.map((l) => (
                                    <FilaLista key={l.productoId} titulo={l.nombre} subtitulo={`${l.codigo} · ${l.ubicacion ?? 'Sin ubicación'}`} onPress={() => elegir(l)} />
                                ))}
                            </View>
                        ) : (
                            <Text style={[tx.pequeno, { marginBottom: 10 }]}>Sin resultados en este conteo. Pulsa buscar para revisar el catálogo.</Text>
                        )
                    ) : null}
                    <Tarjeta style={{ marginBottom: 10, padding: 14 }}>
                        {actual ? (
                            <>
                                <Text style={tx.fuerte}>{actual.nombre}</Text>
                                <Text style={tx.pequeno}>{actual.codigo} · {actual.ubicacion ?? 'Sin ubicación'}</Text>
                            </>
                        ) : (
                            <Text style={tx.cuerpo}>{hechos === visibles.length ? 'Ya contaste todos los productos.' : 'Elige un producto de la lista.'}</Text>
                        )}
                    </Tarjeta>

                    <View style={[estilos.fila, { marginBottom: 10, alignItems: 'stretch' }]}>
                        <CampoLectura eyebrow="En sistema" valor={actual?.sistema ?? '—'} oculto={!!conteo.ciego} />
                        <Tarjeta style={{ flex: 1, borderRadius: 16, padding: 14 }}>
                            <Eyebrow>Contado</Eyebrow>
                            <Stepper compacto valor={cantidad} onChange={setCantidad} />
                        </Tarjeta>
                    </View>

                    <Tarjeta style={[estilos.fila, { justifyContent: 'space-between', padding: 14, marginBottom: 14 }]}>
                        {conteo.ciego ? (
                            <Text style={tx.etiqueta}>Se calculará al finalizar</Text>
                        ) : conCantidad ? (
                            <>
                                {resultadoInsignia(actual.sistema, cantidad)}
                                <Text style={{ fontSize: 14, fontWeight: '700', color: colorNivel(pct) }}>
                                    {formatoPct(pct)} % · {palabraNivel[nivel(pct)]}
                                </Text>
                            </>
                        ) : (
                            <Text style={tx.etiqueta}>Ingresa la cantidad contada</Text>
                        )}
                    </Tarjeta>

                    <Campo
                        eyebrow={exige ? 'Observación (obligatoria)' : 'Observación (opcional)'}
                        value={observacion}
                        onChangeText={setObservacion}
                        error={exige && !observacion.trim()}
                        multilinea
                        style={{ height: 72 }}
                    />
                    <Boton texto="Guardar conteo" radio={16} onPress={guardar} />
                    <View style={{ height: 10 }} />
                    <Boton variante="contorno" texto="Reportar defecto" radio={16} onPress={reportar} />
                    <View style={{ height: 24 }} />
                </>
            ) : null}

            {!oculto ? (
                <ResumenConteo r={r} style={{ marginBottom: 18 }} />
            ) : null}

            <Eyebrow>Productos del conteo</Eyebrow>
            <View style={{ gap: 10 }}>
                {visibles.map((l) => (
                    <FilaLista
                        key={l.productoId}
                        titulo={l.nombre}
                        subtitulo={`${l.codigo} · ${l.ubicacion ?? 'Sin ubicación'}`}
                        onPress={editable ? () => elegir(l) : undefined}
                        derecha={
                            <View style={{ alignItems: 'flex-end', gap: 4 }}>
                                <Text style={tx.fuerte}>{l.contado == null ? '—' : l.contado}{oculto ? '' : ` / ${l.sistema}`}</Text>
                                {l.contado == null ? <Insignia texto="Sin contar" /> : oculto ? null : resultadoInsignia(l.sistema, l.contado)}
                            </View>
                        }
                    />
                ))}
            </View>

            {editable ? <View style={{ marginTop: 18 }}><Boton variante="oscuro" texto="Finalizar conteo" radio={16} onPress={finalizar} /></View> : null}

            <Divisor style={{ marginVertical: 24 }} />
            <Boton variante="contorno" texto={proveedor ? 'Ocultar stock del proveedor' : 'Consultar stock del proveedor'} onPress={() => setProveedor(!proveedor)} />
            {proveedor ? <Tarjeta style={{ marginTop: 12 }}><StockProveedor inventario={inventario} /></Tarjeta> : null}
        </Pantalla>
    );
}

const estilos = StyleSheet.create({
    titulo: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
    h1: { flex: 1, fontSize: 30, fontWeight: '800', letterSpacing: -0.5, color: colores.negro },
    pill: { ...vidrioOscuro, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 5 },
    pillTexto: { fontSize: 13, fontWeight: '700', color: colores.blanco },
    subtitulo: { fontSize: 14, fontWeight: '500', color: colores.gris, marginTop: 4 },
    fila: { flexDirection: 'row', alignItems: 'center', gap: 10 },
});
