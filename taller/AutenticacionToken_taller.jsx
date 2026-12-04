import { useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';

// API de laboratorio: https://dummyjson.com/docs/auth
// /auth/login (POST) entrega un accessToken; /auth/me (GET) es el recurso protegido.
const URL_LOGIN = 'https://dummyjson.com/auth/login';
const URL_PERFIL = 'https://dummyjson.com/auth/me';

// Nunca se muestra ni se registra el token completo: solo un fragmento para identificarlo en pantalla
function tokenCorto(token) {
  return `${token.slice(0, 10)}…${token.slice(-6)}`;
}

export default function AutenticacionToken_taller() {
  const [usuario, setUsuario] = useState('emilys');
  const [clave, setClave] = useState('');
  const [token, setToken] = useState(null);
  const [perfil, setPerfil] = useState(null);
  const [cargando, setCargando] = useState(false);
  const [error, setError] = useState('');

  async function iniciarSesion() {
    if (!usuario.trim() || !clave.trim()) {
      setError('Ingresa usuario y contraseña.');
      return;
    }

    setCargando(true);
    setError('');
    try {
      const respuesta = await fetch(URL_LOGIN, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username: usuario.trim(), password: clave, expiresInMins: 5 }),
      });

      if (!respuesta.ok) {
        setError(`No se pudo iniciar sesión (HTTP ${respuesta.status}).`);
        return;
      }

      const datos = await respuesta.json();
      setToken(datos.accessToken);
      setPerfil(null);
      setClave('');
    } catch {
      setError('No se pudo contactar el servidor de autenticación.');
    } finally {
      setCargando(false);
    }
  }

  async function consultarRecursoProtegido(tokenAUsar = token) {
    setCargando(true);
    setError('');
    try {
      const respuesta = await fetch(URL_PERFIL, {
        headers: { Authorization: `Bearer ${tokenAUsar}` },
      });

      if (respuesta.status === 401) {
        setError('Sesión no autorizada (HTTP 401). El token es inválido o expiró.');
        setPerfil(null);
        setToken(null);
        return;
      }

      if (!respuesta.ok) {
        setError(`El recurso protegido respondió con un error (HTTP ${respuesta.status}).`);
        return;
      }

      setPerfil(await respuesta.json());
    } catch {
      setError('No se pudo consultar el recurso protegido.');
    } finally {
      setCargando(false);
    }
  }

  function probarTokenInvalido() {
    // Token con formato no válido (no el JWT real alterado): así la API responde 401.
    // Si se corrompe el JWT real, dummyjson devuelve 500 en vez de 401.
    consultarRecursoProtegido('token-de-prueba-invalido');
  }

  function cerrarSesion() {
    setToken(null);
    setPerfil(null);
    setError('');
    setClave('');
  }

  return (
    <ScrollView contentContainerStyle={styles.contenido} keyboardShouldPersistTaps="handled">
      <Text style={styles.titulo}>Autenticación por token</Text>
      <Text style={styles.subtitulo}>API de laboratorio: dummyjson.com</Text>

      {!token ? (
        <View style={styles.tarjeta}>
          <Text style={styles.label}>Usuario</Text>
          <TextInput style={styles.input} value={usuario} onChangeText={setUsuario} autoCapitalize="none" />
          <Text style={styles.label}>Contraseña</Text>
          <TextInput style={styles.input} value={clave} onChangeText={setClave} secureTextEntry />
          <Text style={styles.ayuda}>
            Usa el usuario de prueba de DummyJSON. La contraseña no se escribe en pantalla
            y se borra del estado en cuanto el servidor responde.
          </Text>

          <Pressable style={styles.boton} onPress={iniciarSesion} disabled={cargando} accessibilityRole="button">
            {cargando ? <ActivityIndicator color="#fff" /> : <Text style={styles.botonTexto}>Iniciar sesión</Text>}
          </Pressable>

          {!!error && <Text style={styles.error}>{error}</Text>}
        </View>
      ) : (
        <View style={styles.tarjeta}>
          <Text style={styles.label}>Token de acceso</Text>
          <View style={styles.tokenCaja}>
            <Text style={styles.tokenTexto}>{tokenCorto(token)}</Text>
          </View>

          <Pressable style={styles.boton} onPress={() => consultarRecursoProtegido()} disabled={cargando} accessibilityRole="button">
            {cargando ? <ActivityIndicator color="#fff" /> : <Text style={styles.botonTexto}>Consultar recurso protegido</Text>}
          </Pressable>

          <Pressable style={styles.botonSecundario} onPress={probarTokenInvalido} disabled={cargando} accessibilityRole="button">
            <Text style={styles.botonSecundarioTexto}>Probar con token inválido (401)</Text>
          </Pressable>

          {!!error && <Text style={styles.error}>{error}</Text>}

          {perfil && (
            <View style={styles.perfilCaja}>
              <Text style={styles.perfilNombre}>{perfil.firstName} {perfil.lastName}</Text>
              <Text style={styles.perfilDato}>{perfil.email}</Text>
            </View>
          )}

          <Pressable style={styles.botonCerrar} onPress={cerrarSesion} accessibilityRole="button">
            <Text style={styles.botonTexto}>Cerrar sesión</Text>
          </Pressable>
        </View>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  contenido: { padding: 20, paddingTop: 56, gap: 10, backgroundColor: '#f4f4f5', flexGrow: 1 },
  titulo: { fontSize: 28, fontWeight: '800', color: '#0a0a0a' },
  subtitulo: { fontSize: 14, color: '#71717a', marginBottom: 10 },
  tarjeta: { backgroundColor: '#ffffff', borderRadius: 16, padding: 16, gap: 10 },
  label: { fontSize: 12, fontWeight: '600', color: '#3f3f46' },
  input: { borderWidth: 1, borderColor: '#e4e4e7', borderRadius: 12, paddingHorizontal: 12, paddingVertical: 10, fontSize: 15 },
  ayuda: { fontSize: 12, color: '#71717a' },
  boton: { backgroundColor: '#dc2626', padding: 14, borderRadius: 12, alignItems: 'center' },
  botonSecundario: { backgroundColor: '#e4e4e7', padding: 12, borderRadius: 12, alignItems: 'center' },
  botonCerrar: { backgroundColor: '#0a0a0a', padding: 14, borderRadius: 12, alignItems: 'center' },
  botonTexto: { color: '#ffffff', fontWeight: '700' },
  botonSecundarioTexto: { color: '#3f3f46', fontWeight: '700' },
  error: { color: '#dc2626', fontWeight: '600' },
  tokenCaja: { backgroundColor: '#f4f4f5', borderRadius: 10, padding: 12 },
  tokenTexto: { fontFamily: 'monospace', color: '#3f3f46' },
  perfilCaja: { backgroundColor: '#f4f4f5', borderRadius: 12, padding: 12 },
  perfilNombre: { fontWeight: '700', color: '#0a0a0a' },
  perfilDato: { color: '#3f3f46' },
});
