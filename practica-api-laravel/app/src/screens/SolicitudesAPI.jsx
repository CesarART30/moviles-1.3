import { useEffect, useState } from 'react';
import { ActivityIndicator, FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import Constants from 'expo-constants';

// Laravel corre en la misma PC que Expo: se usa su IP para que el celular la encuentre.
// En el navegador no hay hostUri y se usa localhost.
const HOST = Constants.expoConfig?.hostUri?.split(':')[0] ?? 'localhost';
const URL = `http://${HOST}:8000/api/solicitudes`;

const COLORES = {
  Pendiente: { fondo: '#FEF3C7', texto: '#92400E' },
  'En revisión': { fondo: '#DBEAFE', texto: '#1E40AF' },
  Aprobada: { fondo: '#DCFCE7', texto: '#166534' },
  Rechazada: { fondo: '#FEE2E2', texto: '#991B1B' },
  Completada: { fondo: '#E4E4E7', texto: '#3F3F46' },
};

export default function SolicitudesAPI() {
  const [solicitudes, setSolicitudes] = useState([]);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState('');
  const [intento, setIntento] = useState(0);

  // Se ejecuta al abrir la pantalla y cada vez que cambia intento.
  useEffect(() => {
    async function cargarSolicitudes() {
      try {
        const respuesta = await fetch(URL);
        if (!respuesta.ok) {
          setError(`El servidor respondió con un error (HTTP ${respuesta.status}).`);
          return;
        }
        const datos = await respuesta.json();
        setSolicitudes(datos);
      } catch {
        setError('No se pudo conectar con el servidor. Revisa que Laravel esté encendido e inténtalo de nuevo.');
      } finally {
        setCargando(false);
      }
    }

    cargarSolicitudes();
  }, [intento]);

  function reintentar() {
    setError('');
    setCargando(true);
    setIntento((actual) => actual + 1);
  }

  return (
    <View style={styles.pantalla}>
      <Text style={styles.titulo}>Solicitudes</Text>
      <Text style={styles.subtitulo}>API REST en Laravel · GET /api/solicitudes</Text>

      {cargando ? (
        <View style={[styles.aviso, styles.avisoFila]}>
          <ActivityIndicator color="#DC2626" />
          <Text style={styles.avisoTexto}>Cargando solicitudes…</Text>
        </View>
      ) : error ? (
        <View style={styles.aviso}>
          <Text style={styles.error}>{error}</Text>
          <Pressable accessibilityRole="button" style={styles.boton} onPress={reintentar}>
            <Text style={styles.botonTexto}>Reintentar</Text>
          </Pressable>
        </View>
      ) : (
        <FlatList
          data={solicitudes}
          keyExtractor={(item) => String(item.id)}
          contentContainerStyle={styles.lista}
          ListHeaderComponent={
            <View style={styles.cabecera}>
              <Text style={styles.conteo}>{solicitudes.length} solicitudes</Text>
              <Pressable accessibilityRole="button" style={styles.actualizar} onPress={reintentar}>
                <Text style={styles.actualizarTexto}>Actualizar</Text>
              </Pressable>
            </View>
          }
          renderItem={({ item }) => {
            const color = COLORES[item.estado] ?? COLORES.Completada;
            return (
              <View style={styles.tarjeta}>
                <View style={styles.fila}>
                  <Text style={styles.id}>#{item.id}</Text>
                  <Text style={[styles.estado, { backgroundColor: color.fondo, color: color.texto }]}>
                    {item.estado}
                  </Text>
                </View>
                <Text style={styles.asunto}>{item.asunto}</Text>
              </View>
            );
          }}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  pantalla: { flex: 1, backgroundColor: '#F4F4F5', paddingTop: 64, paddingHorizontal: 20 },
  titulo: { fontSize: 30, fontWeight: '700', color: '#18181B' },
  subtitulo: { fontSize: 14, color: '#71717A', marginTop: 4, marginBottom: 20 },
  aviso: { backgroundColor: '#FFFFFF', borderRadius: 16, padding: 20, gap: 14, alignItems: 'flex-start' },
  avisoFila: { flexDirection: 'row', alignItems: 'center' },
  avisoTexto: { fontSize: 15, color: '#3F3F46' },
  error: { fontSize: 15, lineHeight: 21, color: '#991B1B' },
  boton: { backgroundColor: '#DC2626', borderRadius: 10, paddingVertical: 10, paddingHorizontal: 18 },
  botonTexto: { fontSize: 15, fontWeight: '600', color: '#FFFFFF' },
  lista: { paddingBottom: 24 },
  cabecera: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 },
  conteo: { fontSize: 14, color: '#52525B' },
  actualizar: { backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: '#D4D4D8', borderRadius: 10, paddingVertical: 6, paddingHorizontal: 12 },
  actualizarTexto: { fontSize: 14, fontWeight: '600', color: '#18181B' },
  tarjeta: { backgroundColor: '#FFFFFF', borderRadius: 16, padding: 16, marginBottom: 10, gap: 8 },
  fila: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  id: { fontSize: 13, fontWeight: '600', color: '#A1A1AA' },
  estado: { fontSize: 12, fontWeight: '700', paddingVertical: 4, paddingHorizontal: 10, borderRadius: 999, overflow: 'hidden' },
  asunto: { fontSize: 16, fontWeight: '600', lineHeight: 22, color: '#18181B' },
});
