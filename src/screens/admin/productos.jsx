// Catálogo de productos y su formulario (guía 8.7)
import { useEffect, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { colores } from '../../theme';
import { useApp, useDatos } from '../../context/AppContext';
import { cambiarActivoProducto, guardarProducto, listarBodegas, listarProductos, obtenerProducto, proximoCodigo } from '../../data/repo.js';
import { codigoUbicacion, leerUbicacion } from '../../logica/inventario.js';
import { Boton, BotonVolver, Campo, Chip, Chips, EstadoVacio, Eyebrow, FilaLista, Insignia, Pantalla, Stepper, Titulo, tx } from '../../components/ui';

const CATEGORIAS = ['Electrónica', 'Textil', 'Alimentos', 'Suministros'];
const pad2 = (n) => String(n).padStart(2, '0');
const rango = (n) => Array.from({ length: n }, (_, i) => i + 1);

export function ProductosScreen() {
    const { ir, volver } = useApp();
    const bodegas = useDatos(listarBodegas);
    const [texto, setTexto] = useState('');
    const [bodegaId, setBodegaId] = useState(null);
    const productos = useDatos((db) => listarProductos(db, { texto, bodegaId }), [texto, bodegaId]); // ya vienen en orden: activos A–Z y al final los inactivos

    return (
        <Pantalla>
            <BotonVolver texto="Más" onPress={() => volver()} />
            <Titulo texto="Productos" subtitulo="Catálogo que usan el conteo, el escáner y los reportes" />
            <Boton texto="+ Nuevo producto" radio={16} onPress={() => ir('productoForm')} />
            <View style={{ height: 16 }} />
            <Campo placeholder="Buscar por nombre, código o código de barras" value={texto} onChangeText={setTexto} margen={10} />
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ flexGrow: 0, marginBottom: 14 }} contentContainerStyle={{ gap: 8 }}>
                <Chip texto="Todas" activo={bodegaId == null} onPress={() => setBodegaId(null)} />
                {(bodegas ?? []).map((b) => <Chip key={b.id} texto={b.nombre} activo={b.id === bodegaId} onPress={() => setBodegaId(b.id)} />)}
            </ScrollView>

            <View style={{ gap: 10 }}>
                {(productos ?? []).map((p) => (
                    <View key={p.id} style={{ opacity: p.activo ? 1 : 0.4 }}>
                        <FilaLista
                            titulo={p.nombre}
                            subtitulo={`${p.codigo} · ${p.ubicacion ?? 'Sin ubicación'}\n${p.bodega} · ${p.stock} u · mínimo ${p.minimo}${p.activo ? '' : ' · inactivo'}`}
                            derecha={p.stock < p.minimo ? <Insignia texto="Bajo mínimo" /> : undefined}
                            onPress={() => ir('productoForm', { productoId: p.id })}
                        />
                    </View>
                ))}
                {productos && !productos.length ? <EstadoVacio titulo="Sin resultados" texto="Prueba con otro nombre o código." /> : null}
            </View>
        </Pantalla>
    );
}

export function ProductoFormScreen({ params }) {
    const { db, usuario, volver, hacer, avisar, confirmar, alertar, ir } = useApp();
    const id = params.productoId ?? null;
    const bodegas = useDatos(listarBodegas);
    const existente = useDatos((conexion) => (id ? obtenerProducto(conexion, id) : Promise.resolve(null)), [id]);
    const codigoNuevo = useDatos((conexion) => (id ? Promise.resolve(null) : proximoCodigo(conexion)), [id]);

    const [f, setF] = useState({ nombre: '', barras: '', categoria: null, bodegaId: null, p: null, e: null, n: null, stock: 0, minimo: 0 });
    const poner = (cambio) => setF((v) => ({ ...v, ...cambio }));

    useEffect(() => {
        if (!existente) return;
        const u = leerUbicacion(existente.ubicacion);
        setF({ nombre: existente.nombre, barras: existente.barras, categoria: existente.categoria, bodegaId: existente.bodegaId, p: u?.p ?? null, e: u?.e ?? null, n: u?.n ?? null, stock: existente.stock, minimo: existente.minimo });
    }, [existente?.id]);
    // el Escáner devuelve el código leído en `retorno`
    useEffect(() => { if (params.retorno?.barras) poner({ barras: String(params.retorno.barras).replace(/\D/g, '').slice(0, 13) }); }, [params.retorno?.n]);

    const bodega = (bodegas ?? []).find((b) => b.id === f.bodegaId);
    const hayUbicacion = f.p || f.e || f.n;

    async function guardar() {
        const ubicacion = f.p && f.e && f.n ? codigoUbicacion(f.p, f.e, f.n) : null;
        if (hayUbicacion && !ubicacion) { alertar('Ubicación incompleta', 'Elige pasillo, estante y nivel, o quita la ubicación.'); return; }
        const r = await hacer(guardarProducto(db, { id, nombre: f.nombre, barras: f.barras, categoria: f.categoria, bodegaId: f.bodegaId, ubicacion, stock: f.stock ?? 0, minimo: f.minimo ?? 0 }, usuario.id, Date.now()));
        if (!r.ok) return;
        volver();
        avisar('Producto guardado');
    }
    const cambiarActivo = (activo) => async () => {
        const r = await hacer(cambiarActivoProducto(db, id, activo));
        if (r.ok) { volver(); avisar(activo ? 'Producto activado' : 'Producto desactivado'); }
    };

    return (
        <Pantalla>
            <BotonVolver texto="Productos" onPress={() => volver()} />
            <Titulo texto={id ? 'Editar producto' : 'Nuevo producto'} />

            <Campo eyebrow="Nombre" value={f.nombre} onChangeText={(t) => poner({ nombre: t })} placeholder="Nombre del producto" />
            <Campo eyebrow="Código interno" value={existente?.codigo ?? codigoNuevo ?? ''} editable={false} style={estilos.lectura} />

            <Eyebrow>Código de barras</Eyebrow>
            <View style={estilos.barras}>
                <View style={{ flex: 1 }}>
                    <Campo value={f.barras} onChangeText={(t) => poner({ barras: t.replace(/\D/g, '') })} placeholder="13 dígitos" keyboardType="number-pad" maxLength={13} margen={0} />
                </View>
                <Boton variante="oscuro" texto="Escanear" onPress={() => ir('escaner', { modo: 'leer' })} style={estilos.escanear} />
            </View>

            <Eyebrow>Categoría</Eyebrow>
            <Chips>{CATEGORIAS.map((c) => <Chip key={c} texto={c} activo={c === f.categoria} onPress={() => poner({ categoria: c })} />)}</Chips>

            <Eyebrow>Bodega</Eyebrow>
            {id ? (
                <Text style={[tx.cuerpo, { marginBottom: 18 }]}>{bodega?.nombre ?? '—'} · la bodega no cambia después de crear el producto.</Text>
            ) : (
                <Chips>{(bodegas ?? []).map((b) => <Chip key={b.id} texto={b.nombre} activo={b.id === f.bodegaId} onPress={() => poner({ bodegaId: b.id, p: null, e: null, n: null })} />)}</Chips>
            )}

            <Eyebrow>Ubicación (opcional)</Eyebrow>
            {bodega ? (
                <>
                    <Text style={[tx.pequeno, { marginBottom: 6 }]}>Pasillo</Text>
                    <Chips>{rango(bodega.pasillos).map((p) => <Chip key={p} texto={`P${p}`} activo={p === f.p} onPress={() => poner({ p })} />)}</Chips>
                    <Text style={[tx.pequeno, { marginBottom: 6 }]}>Estante</Text>
                    <Chips>{rango(bodega.estantes).map((e) => <Chip key={e} texto={`E${pad2(e)}`} activo={e === f.e} onPress={() => poner({ e })} />)}</Chips>
                    <Text style={[tx.pequeno, { marginBottom: 6 }]}>Nivel</Text>
                    <Chips>{rango(bodega.niveles).map((n) => <Chip key={n} texto={`N${n}`} activo={n === f.n} onPress={() => poner({ n })} />)}</Chips>
                    <Text style={[tx.etiqueta, { marginBottom: hayUbicacion ? 4 : 18 }]}>
                        {f.p && f.e && f.n ? codigoUbicacion(f.p, f.e, f.n) : 'Sin ubicación'}
                    </Text>
                    {hayUbicacion ? <View style={{ alignSelf: 'flex-start', marginBottom: 14 }}><Boton variante="texto" texto="Quitar ubicación" style={{ paddingHorizontal: 0 }} onPress={() => poner({ p: null, e: null, n: null })} /></View> : null}
                </>
            ) : (
                <Text style={[tx.pequeno, { marginBottom: 18 }]}>Elige primero la bodega.</Text>
            )}

            <Eyebrow>Stock en sistema</Eyebrow>
            {id ? (
                <>
                    <Campo value={`${f.stock} u`} editable={false} style={estilos.lectura} margen={4} />
                    <Text style={[estilos.nota, { marginBottom: 18 }]}>Después de crear el producto, el stock solo cambia con ajustes de conteo o con bajas por reportes aprobados.</Text>
                </>
            ) : (
                <View style={{ marginBottom: 18 }}><Stepper valor={f.stock} onChange={(v) => poner({ stock: v })} min={0} /></View>
            )}

            <Eyebrow>Stock mínimo</Eyebrow>
            <View style={{ marginBottom: 22 }}><Stepper valor={f.minimo} onChange={(v) => poner({ minimo: v })} min={0} /></View>

            <Boton texto="Guardar" radio={16} onPress={guardar} />
            {id && existente ? (
                <View style={{ marginTop: 6 }}>
                    {existente.activo ? (
                        <Boton variante="textoRojo" texto="Desactivar producto" onPress={() => confirmar('Desactivar producto', 'No aparecerá en conteos nuevos ni en el escáner.', 'Desactivar', cambiarActivo(false))} />
                    ) : (
                        <Boton variante="texto" texto="Activar producto" onPress={cambiarActivo(true)} />
                    )}
                </View>
            ) : null}
        </Pantalla>
    );
}

const estilos = StyleSheet.create({
    lectura: { color: colores.gris, backgroundColor: 'rgba(228, 228, 231, 0.5)' },
    barras: { flexDirection: 'row', alignItems: 'stretch', gap: 10, marginBottom: 14 },
    escanear: { paddingVertical: 12, borderRadius: 14 },
    nota: { fontSize: 11, color: colores.gris, lineHeight: 15 },
});
