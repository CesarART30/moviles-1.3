import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { colores } from '../theme';
import { useSolicitudes } from '../context/SolicitudesContext';

// Proveedor de demostración: DummyJSON publica productos con SKU, stock y fecha de actualización.
// https://dummyjson.com/docs/products
const CATEGORIA_PROVEEDOR = {
    Alimentos: 'groceries',
    'Electrónica': 'smartphones',
    Textil: 'tops',
    Suministros: 'kitchen-accessories',
};
// Mínimo de unidades de cada producto en la bodega: por debajo hay que reponer.
// ponytail: umbral único para todas las bodegas; pasarlo a la bodega cuando ese dato exista.
const STOCK_MINIMO = 15;

function fechaCorta(iso) {
    return iso ? new Date(iso).toLocaleDateString('es-EC') : 'sin fecha';
}

// El stock del proveedor no decide si hay que reponer: solo dice cuánto puede enviar.
function cobertura(faltan, disponibles) {
    if (disponibles >= faltan) return 'El proveedor puede enviarlas.';
    if (disponibles > 0) return `El proveedor solo puede enviar ${disponibles}.`;
    return 'El proveedor no tiene unidades.';
}

export default function StockProveedor({ inventario }) {
    const { agregarSolicitud, dbLista } = useSolicitudes();
    const categoria = CATEGORIA_PROVEEDOR[inventario.categoria];
    const [intento, setIntento] = useState(0);
    const [{ cargando, error, productos }, setConsulta] = useState({ cargando: true, error: '', productos: [] });
    const [solicitados, setSolicitados] = useState([]);

    useEffect(() => {
        if (!categoria) return undefined;
        const controlador = new AbortController();
        const limite = setTimeout(() => controlador.abort(), 10000);
        let activa = true;

        async function cargarStock() {
            try {
                // Solo pedimos los campos que usa la pantalla (select)
                const url = `https://dummyjson.com/products/category/${categoria}?limit=5&select=title,sku,stock,meta`;
                const respuesta = await fetch(url, { signal: controlador.signal });
                if (!respuesta.ok) {
                    if (activa) {
                        setConsulta({ cargando: false, error: `El proveedor respondió con un error (HTTP ${respuesta.status}).`, productos: [] });
                    }
                    return;
                }
                const datos = await respuesta.json();
                if (!Array.isArray(datos?.products)) throw new Error('Formato de productos inválido');
                if (activa) setConsulta({ cargando: false, error: '', productos: datos.products });
            } catch {
                if (activa) {
                    const mensaje = controlador.signal.aborted
                        ? 'El proveedor tardó demasiado en responder.'
                        : 'No se pudo consultar al proveedor. Revisa tu conexión e inténtalo de nuevo.';
                    setConsulta({ cargando: false, error: mensaje, productos: [] });
                }
            } finally {
                clearTimeout(limite);
            }
        }

        cargarStock();
        return () => {
            activa = false;
            clearTimeout(limite);
            controlador.abort();
        };
    }, [categoria, intento]);

    function consultarDeNuevo() {
        setConsulta({ cargando: true, error: '', productos: [] });
        setIntento((actual) => actual + 1);
    }

    // La necesidad sale del stock de la bodega; la solicitud se guarda en SQLite con lo que ofrece el proveedor
    async function solicitarReposicion(producto, enBodega, faltan) {
        const guardada = await agregarSolicitud(
            `Reposición ${producto.sku}`,
            `${producto.title} (${inventario.nombre}): hay ${enBodega} unidades y el mínimo es ${STOCK_MINIMO}. Se piden ${faltan}; el proveedor tiene ${producto.stock} disponibles (actualizado el ${fechaCorta(producto.meta?.updatedAt)}).`
        );
        if (guardada) setSolicitados((actuales) => [...actuales, producto.sku]);
    }

    if (!categoria) {
        return <Text style={styles.texto}>El proveedor no maneja la categoría {inventario.categoria}.</Text>;
    }

    return (
        <View style={styles.contenedor}>
            <Text style={styles.titulo}>Stock del proveedor</Text>
            {cargando ? (
                <View style={styles.fila} accessibilityLiveRegion="polite">
                    <ActivityIndicator color={colores.rojo} />
                    <Text style={styles.texto}>Consultando al proveedor…</Text>
                </View>
            ) : error ? (
                <>
                    <Text style={styles.error} accessibilityRole="alert">{error}</Text>
                    <Pressable style={styles.boton} onPress={consultarDeNuevo} accessibilityRole="button">
                        <Text style={styles.botonTexto}>Reintentar</Text>
                    </Pressable>
                </>
            ) : (
                <>
                    {productos.map((producto) => {
                        const enBodega = inventario.stock?.[producto.sku];
                        // ponytail: se repone hasta el mínimo; usar un stock máximo cuando la bodega lo defina
                        const faltan = enBodega === undefined ? 0 : STOCK_MINIMO - enBodega;
                        const bajo = faltan > 0;
                        return (
                            <View key={producto.id} style={[styles.producto, bajo && styles.productoBajo]}>
                                <Text style={styles.nombre}>{producto.title}</Text>
                                <Text style={styles.texto}>SKU {producto.sku}</Text>
                                <Text style={styles.texto}>
                                    {enBodega === undefined
                                        ? 'Sin stock registrado en esta bodega'
                                        : `En bodega: ${enBodega} · mínimo ${STOCK_MINIMO}`}
                                </Text>
                                <Text style={styles.texto}>
                                    Proveedor: {producto.stock} disponibles, actualizado el {fechaCorta(producto.meta?.updatedAt)}
                                </Text>
                                {bajo && (solicitados.includes(producto.sku) ? (
                                    <Text style={styles.guardada}>Solicitud de reposición guardada</Text>
                                ) : (
                                    <>
                                        <Text style={styles.aviso}>
                                            Faltan {faltan} para el mínimo. {cobertura(faltan, producto.stock)}
                                        </Text>
                                        <Pressable
                                            style={[styles.boton, !dbLista && styles.deshabilitado]}
                                            onPress={() => solicitarReposicion(producto, enBodega, faltan)}
                                            disabled={!dbLista}
                                            accessibilityRole="button"
                                            accessibilityLabel={`Solicitar reposición de ${producto.title}`}
                                        >
                                            <Text style={styles.botonTexto}>Stock bajo: solicitar {faltan} unidades</Text>
                                        </Pressable>
                                    </>
                                ))}
                            </View>
                        );
                    })}
                    <Pressable style={styles.botonSecundario} onPress={consultarDeNuevo} accessibilityRole="button">
                        <Text style={styles.botonTexto}>Volver a consultar</Text>
                    </Pressable>
                </>
            )}
        </View>
    );
}

const styles = StyleSheet.create({
    contenedor: { gap: 10, marginTop: 8 },
    titulo: { fontSize: 18, fontWeight: '800', color: colores.negro },
    fila: { flexDirection: 'row', alignItems: 'center', gap: 10 },
    texto: { fontSize: 14, lineHeight: 20, color: colores.grisOscuro },
    error: { fontSize: 14, lineHeight: 20, color: colores.rojo },
    producto: { borderWidth: 1, borderColor: colores.grisClaro, borderRadius: 14, padding: 12, gap: 2 },
    productoBajo: { borderColor: colores.rojo, backgroundColor: colores.rojoSuave },
    nombre: { fontSize: 15, fontWeight: '700', color: colores.negro },
    guardada: { marginTop: 6, fontSize: 13, fontWeight: '700', color: colores.negro },
    aviso: { marginTop: 6, fontSize: 14, lineHeight: 20, fontWeight: '700', color: colores.negro },
    boton: { alignSelf: 'flex-start', backgroundColor: colores.rojo, borderRadius: 12, padding: 10, marginTop: 6 },
    botonSecundario: { alignSelf: 'flex-start', backgroundColor: colores.negro, borderRadius: 12, padding: 12 },
    botonTexto: { color: colores.blanco, fontWeight: '700', fontSize: 14 },
    deshabilitado: { opacity: 0.5 },
});
