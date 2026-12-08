import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

// Proveedor externo: cinco productos de la categoría Alimentos (método GET).
// select pide solo los campos que usa la pantalla.
const URL = 'https://dummyjson.com/products/category/groceries?limit=5&select=title,sku,stock';
const STOCK_MINIMO = 15;

export default function StockProveedor() {
  const [productos, setProductos] = useState([]);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState('');
  const [intento, setIntento] = useState(0);

  // Se ejecuta al abrir la pantalla y cada vez que cambia "intento"
  useEffect(() => {
    async function cargarProductos() {
      try {
        const respuesta = await fetch(URL);

        // fetch no falla con 404 o 503: hay que revisar el código nosotros
        if (!respuesta.ok) {
          setError(`El proveedor respondió con un error (HTTP ${respuesta.status}).`);
          return;
        }

        const datos = await respuesta.json();
        setProductos(datos.products); // la lista viene dentro de "products"
      } catch {
        // Sin conexión no llega ninguna respuesta HTTP
        setError('No se pudo consultar al proveedor. Revisa tu conexión e inténtalo de nuevo.');
      } finally {
        setCargando(false);
      }
    }

    cargarProductos();
  }, [intento]);

  function reintentar() {
    setError('');
    setCargando(true);
    setIntento((actual) => actual + 1);
  }

  return (
    <ScrollView contentContainerStyle={styles.contenido}>
      <Text style={styles.titulo}>Stock del proveedor</Text>
      <Text style={styles.subtitulo}>Alimentos de DummyJSON</Text>

      {cargando ? (
        <View style={styles.tarjeta}>
          <ActivityIndicator color="#dc2626" />
          <Text style={styles.texto}>Consultando al proveedor…</Text>
        </View>
      ) : error ? (
        <View style={styles.tarjeta}>
          <Text style={styles.texto}>{error}</Text>
          <Pressable style={styles.boton} onPress={reintentar} accessibilityRole="button">
            <Text style={styles.botonTexto}>Reintentar</Text>
          </Pressable>
        </View>
      ) : (
        productos.map((producto) => (
          <View key={producto.id} style={[styles.tarjeta, producto.stock < STOCK_MINIMO && styles.bajo]}>
            <Text style={styles.nombre}>{producto.title}</Text>
            <Text style={styles.texto}>SKU {producto.sku}</Text>
            <Text style={styles.texto}>{producto.stock} unidades</Text>
            {producto.stock < STOCK_MINIMO && <Text style={styles.alerta}>Stock bajo: pedir reposición</Text>}
          </View>
        ))
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  contenido: { padding: 20, paddingTop: 56, gap: 10, backgroundColor: '#f4f4f5', flexGrow: 1 },
  titulo: { fontSize: 28, fontWeight: '800', color: '#0a0a0a' },
  subtitulo: { fontSize: 14, color: '#71717a', marginBottom: 10 },
  tarjeta: { backgroundColor: '#ffffff', borderRadius: 16, padding: 16, gap: 4, borderWidth: 1, borderColor: '#ffffff' },
  bajo: { borderColor: '#dc2626', backgroundColor: '#fef2f2' },
  nombre: { fontSize: 16, fontWeight: '700', color: '#0a0a0a' },
  texto: { fontSize: 15, lineHeight: 22, color: '#3f3f46' },
  alerta: { fontSize: 14, fontWeight: '700', color: '#b91c1c', marginTop: 4 },
  boton: { alignSelf: 'flex-start', backgroundColor: '#dc2626', padding: 12, borderRadius: 12, marginTop: 8 },
  botonTexto: { color: '#ffffff', fontWeight: '700' },
});
