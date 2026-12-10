// Bodegas y su configuración física (guía 8.9)
import { useEffect, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { colores } from '../../theme';
import { useApp, useDatos } from '../../context/AppContext';
import { guardarBodega, listarBodegas, listarUsuarios, obtenerBodega } from '../../data/repo.js';
import { rangoUbicaciones, totalUbicaciones } from '../../logica/inventario.js';
import { Boton, BotonVolver, Campo, Chip, Chips, Estante, Eyebrow, Pantalla, Stepper, Tarjeta, Titulo, tx } from '../../components/ui';

const CATEGORIAS = ['Electrónica', 'Textil', 'Alimentos', 'Suministros'];
const rango = (n) => Array.from({ length: n }, (_, i) => i + 1);

// Mini plano: un cuadrito por estante, una columna por pasillo
function MiniPlano({ b }) {
    return (
        <View style={estilos.mini}>
            {rango(b.pasillos).map((p) => (
                <View key={p} style={{ gap: 2 }}>
                    {rango(b.estantes).map((e) => <View key={e} style={estilos.cuadro} />)}
                </View>
            ))}
        </View>
    );
}

export function BodegasScreen() {
    const { ir, volver } = useApp();
    const bodegas = useDatos(listarBodegas);
    return (
        <Pantalla>
            <BotonVolver texto="Más" onPress={() => volver()} />
            <Titulo texto="Bodegas y ubicaciones" subtitulo="De aquí salen los códigos, el escáner y el mapa" />
            <Boton texto="+ Nueva bodega" radio={16} onPress={() => ir('bodegaForm')} />
            <View style={{ height: 16 }} />
            <View style={{ gap: 12 }}>
                {(bodegas ?? []).map((b) => (
                    <Tarjeta key={b.id}>
                        <View style={estilos.cabecera}>
                            <View style={{ flex: 1 }}>
                                <Text style={tx.tituloTarjeta}>{b.nombre}</Text>
                                <Text style={tx.pequeno}>{b.categoria} · Jefe de bodega: {b.jefe ?? 'sin asignar'}</Text>
                            </View>
                            <MiniPlano b={b} />
                        </View>
                        <Text style={[tx.cuerpo, { marginTop: 10 }]}>{b.pasillos} pasillos × {b.estantes} estantes × {b.niveles} niveles</Text>
                        <Text style={tx.pequeno}>{totalUbicaciones(b)} ubicaciones</Text>
                        <View style={{ marginTop: 12 }}>
                            <Boton variante="contorno" texto="Configurar" radio={12} tamano={13} style={{ paddingVertical: 11 }} onPress={() => ir('bodegaForm', { bodegaId: b.id })} />
                        </View>
                    </Tarjeta>
                ))}
            </View>
        </Pantalla>
    );
}

export function BodegaFormScreen({ params }) {
    const { db, volver, hacer, avisar } = useApp();
    const id = params.bodegaId ?? null;
    const existente = useDatos((conexion) => (id ? obtenerBodega(conexion, id) : Promise.resolve(null)), [id]);
    const usuarios = useDatos(listarUsuarios);
    const [f, setF] = useState({ nombre: '', categoria: null, jefeId: null, pasillos: 2, estantes: 4, niveles: 3 });
    const poner = (cambio) => setF((v) => ({ ...v, ...cambio }));

    useEffect(() => {
        if (existente) setF({ nombre: existente.nombre, categoria: existente.categoria, jefeId: existente.jefeId, pasillos: existente.pasillos, estantes: existente.estantes, niveles: existente.niveles });
    }, [existente?.id]);

    const jefes = (usuarios ?? []).filter((u) => u.rol === 'Operador' && (u.activo || u.id === f.jefeId));
    // vista previa con lo que hay escrito (si un Stepper está vacío, cuenta como 1)
    const vista = { pasillos: f.pasillos || 1, estantes: f.estantes || 1, niveles: f.niveles || 1 };

    async function guardar() {
        const r = await hacer(guardarBodega(db, { id, ...f }));
        if (!r.ok) return;
        volver();
        avisar('Bodega guardada');
    }

    return (
        <Pantalla>
            <BotonVolver texto="Bodegas" onPress={() => volver()} />
            <Titulo texto={id ? 'Configurar bodega' : 'Nueva bodega'} />

            <Campo eyebrow="Nombre" value={f.nombre} onChangeText={(t) => poner({ nombre: t })} placeholder="Nombre de la bodega" />
            <Eyebrow>Categoría principal</Eyebrow>
            <Chips>{CATEGORIAS.map((c) => <Chip key={c} texto={c} activo={c === f.categoria} onPress={() => poner({ categoria: c })} />)}</Chips>
            <Eyebrow>Jefe de bodega</Eyebrow>
            <Chips>{jefes.map((u) => <Chip key={u.id} texto={u.nombre} activo={u.id === f.jefeId} onPress={() => poner({ jefeId: u.id === f.jefeId ? null : u.id })} />)}</Chips>

            {[['Pasillos', 'pasillos', 8], ['Estantes por pasillo', 'estantes', 10], ['Niveles por estante', 'niveles', 5]].map(([titulo, clave, max]) => (
                <View key={clave} style={{ marginBottom: 14 }}>
                    <Eyebrow>{`${titulo} (1 a ${max})`}</Eyebrow>
                    <Stepper valor={f[clave]} onChange={(v) => poner({ [clave]: v })} min={1} max={max} compacto />
                </View>
            ))}

            <Eyebrow>Vista previa</Eyebrow>
            <Tarjeta style={{ marginBottom: 10 }}>
                <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ flexGrow: 1, justifyContent: 'center' }}>
                    <View style={{ flexDirection: 'row', gap: 14 }}>
                        {rango(vista.pasillos).map((p) => (
                            <View key={p} style={{ alignItems: 'center', gap: 6 }}>
                                <Text style={estilos.pasillo}>P{p}</Text>
                                {rango(vista.estantes).map((e) => <Estante key={e} etiqueta={`E${String(e).padStart(2, '0')}`} estado="Vacio" />)}
                            </View>
                        ))}
                    </View>
                </ScrollView>
            </Tarjeta>
            <Text style={[tx.etiqueta, { marginBottom: 22 }]}>{rangoUbicaciones(vista)}</Text>

            <Boton texto="Guardar" radio={16} onPress={guardar} />
        </Pantalla>
    );
}

const estilos = StyleSheet.create({
    cabecera: { flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
    mini: { flexDirection: 'row', gap: 2, alignItems: 'flex-start' },
    cuadro: { width: 6, height: 6, borderRadius: 1.5, backgroundColor: colores.grisClaro },
    pasillo: { fontSize: 11, fontWeight: '700', color: colores.gris },
});
