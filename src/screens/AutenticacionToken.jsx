import { useState } from 'react';
import { View, Text, TextInput, Pressable, ScrollView, ActivityIndicator, StyleSheet } from 'react-native';
import { colores, vidrio, textoAjustable } from '../theme';

// API de laboratorio pública: https://dummyjson.com/docs/auth
// /auth/login devuelve un accessToken; /auth/me es el recurso protegido (exige Authorization: Bearer).
const URL_LOGIN = 'https://dummyjson.com/auth/login';
const URL_PERFIL = 'https://dummyjson.com/auth/me';

// Acorta el token para mostrarlo en pantalla sin exponerlo completo (ni en capturas ni en logs)
function tokenCorto(token) {
    if (!token) return '';
    return `${token.slice(0, 10)}…${token.slice(-6)}`;
}

export default function AutenticacionToken({ volver }) {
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
                // La API de laboratorio responde 400 con credenciales inválidas
                setError(`No se pudo iniciar sesión (HTTP ${respuesta.status}). Revisa usuario y contraseña.`);
                return;
            }

            const datos = await respuesta.json();
            setToken(datos.accessToken);
            setPerfil(null);
            setClave(''); // la contraseña ya cumplió su propósito: no se conserva en estado
        } catch {
            setError('No se pudo contactar el servidor de autenticación. Revisa tu conexión.');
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
                // Token inválido, alterado o expirado: el servidor lo rechaza aunque exista
                setError('Sesión no autorizada (HTTP 401). El token es inválido o expiró; vuelve a iniciar sesión.');
                setPerfil(null);
                setToken(null);
                return;
            }

            if (!respuesta.ok) {
                setError(`El recurso protegido respondió con un error (HTTP ${respuesta.status}).`);
                return;
            }

            const datos = await respuesta.json();
            setPerfil(datos);
        } catch {
            setError('No se pudo consultar el recurso protegido. Revisa tu conexión.');
        } finally {
            setCargando(false);
        }
    }

    function probarTokenInvalido() {
        // Token con formato no válido (no un JWT alterado): la API responde 401.
        // Si en vez de esto se corrompe el JWT real, dummyjson devuelve 500 al fallar
        // su propia validación interna, no un 401 — por eso se usa un valor fijo.
        consultarRecursoProtegido('token-de-prueba-invalido');
    }

    function cerrarSesion() {
        setToken(null);
        setPerfil(null);
        setError('');
        setUsuario('emilys');
        setClave('');
    }

    return (
        <ScrollView contentContainerStyle={styles.contenido} keyboardShouldPersistTaps="handled">
            <View style={styles.header}>
                <Pressable onPress={volver} accessibilityRole="button" hitSlop={10}>
                    <Text style={styles.volver}>← Volver</Text>
                </Pressable>
                <Text style={styles.titulo} {...textoAjustable}>Autenticación por token</Text>
                <Text style={styles.subtitulo}>API de laboratorio (dummyjson.com)</Text>
            </View>

            {!token ? (
                <View style={styles.tarjeta}>
                    <Text style={styles.label}>Usuario</Text>
                    <TextInput
                        style={styles.input}
                        value={usuario}
                        onChangeText={setUsuario}
                        placeholder="Usuario de prueba"
                        placeholderTextColor={colores.gris}
                        autoCapitalize="none"
                    />
                    <Text style={styles.label}>Contraseña</Text>
                    <TextInput
                        style={styles.input}
                        value={clave}
                        onChangeText={setClave}
                        placeholder="Contraseña de prueba"
                        placeholderTextColor={colores.gris}
                        secureTextEntry
                    />
                    <Text style={styles.ayuda}>
                        Usa el usuario de prueba de DummyJSON. La contraseña no se muestra en pantalla
                        y se borra del estado en cuanto el servidor responde.
                    </Text>

                    <Pressable
                        style={({ pressed }) => [styles.boton, pressed && styles.presionado]}
                        onPress={iniciarSesion}
                        disabled={cargando}
                    >
                        {cargando ? (
                            <ActivityIndicator color={colores.blanco} />
                        ) : (
                            <Text style={styles.textoBoton}>Iniciar sesión</Text>
                        )}
                    </Pressable>

                    {!!error && <Text style={styles.error}>{error}</Text>}
                </View>
            ) : (
                <View style={styles.tarjeta}>
                    <Text style={styles.label}>Token de acceso</Text>
                    <View style={styles.tokenCaja}>
                        <Text style={styles.tokenTexto}>{tokenCorto(token)}</Text>
                    </View>
                    <Text style={styles.ayuda}>
                        El token completo nunca se muestra en pantalla ni se registra en consola.
                    </Text>

                    <Pressable
                        style={({ pressed }) => [styles.boton, pressed && styles.presionado]}
                        onPress={() => consultarRecursoProtegido()}
                        disabled={cargando}
                    >
                        {cargando ? (
                            <ActivityIndicator color={colores.blanco} />
                        ) : (
                            <Text style={styles.textoBoton}>Consultar recurso protegido</Text>
                        )}
                    </Pressable>

                    <Pressable
                        style={({ pressed }) => [styles.botonSecundario, pressed && styles.presionado]}
                        onPress={probarTokenInvalido}
                        disabled={cargando}
                    >
                        <Text style={styles.textoBotonSecundario}>Probar con token inválido (401)</Text>
                    </Pressable>

                    {!!error && <Text style={styles.error}>{error}</Text>}

                    {perfil && (
                        <View style={styles.perfilCaja}>
                            <Text style={styles.perfilNombre}>{perfil.firstName} {perfil.lastName}</Text>
                            <Text style={styles.perfilDato}>{perfil.email}</Text>
                            <Text style={styles.perfilDato}>Usuario: {perfil.username}</Text>
                        </View>
                    )}

                    <Pressable
                        style={({ pressed }) => [styles.botonCerrar, pressed && styles.presionado]}
                        onPress={cerrarSesion}
                    >
                        <Text style={styles.textoBotonCerrar}>Cerrar sesión</Text>
                    </Pressable>
                </View>
            )}
        </ScrollView>
    );
}

const styles = StyleSheet.create({
    contenido: { padding: 20, paddingTop: 56, paddingBottom: 120, flexGrow: 1 },
    header: { marginBottom: 20 },
    volver: { fontSize: 14, fontWeight: '600', color: colores.rojo, marginBottom: 12 },
    titulo: { fontSize: 26, fontWeight: '800', color: colores.negro },
    subtitulo: { fontSize: 13, color: colores.gris, marginTop: 4 },
    tarjeta: { ...vidrio, padding: 20 },
    label: { fontSize: 12, fontWeight: '600', color: colores.grisOscuro, marginBottom: 6 },
    input: {
        backgroundColor: 'rgba(255, 255, 255, 0.75)',
        borderWidth: 1,
        borderColor: colores.grisClaro,
        borderRadius: 14,
        paddingHorizontal: 14,
        paddingVertical: 12,
        marginBottom: 14,
        fontSize: 16,
        color: colores.negro,
    },
    ayuda: { fontSize: 12, color: colores.gris, marginBottom: 16, lineHeight: 17 },
    boton: {
        backgroundColor: colores.rojo,
        paddingVertical: 14,
        borderRadius: 14,
        alignItems: 'center',
        marginBottom: 10,
    },
    botonSecundario: {
        backgroundColor: 'rgba(10, 10, 10, 0.06)',
        paddingVertical: 12,
        borderRadius: 14,
        alignItems: 'center',
        marginBottom: 14,
    },
    botonCerrar: {
        backgroundColor: colores.negro,
        paddingVertical: 14,
        borderRadius: 14,
        alignItems: 'center',
        marginTop: 6,
    },
    presionado: { opacity: 0.85, transform: [{ scale: 0.98 }] },
    textoBoton: { color: colores.blanco, fontSize: 15, fontWeight: '700' },
    textoBotonSecundario: { color: colores.grisOscuro, fontSize: 13, fontWeight: '700' },
    textoBotonCerrar: { color: colores.blanco, fontSize: 15, fontWeight: '700' },
    error: { color: colores.rojo, fontSize: 13, fontWeight: '600', marginBottom: 10 },
    tokenCaja: {
        backgroundColor: 'rgba(10, 10, 10, 0.06)',
        borderRadius: 12,
        paddingHorizontal: 14,
        paddingVertical: 12,
        marginBottom: 8,
    },
    tokenTexto: { fontSize: 13, fontWeight: '600', color: colores.grisOscuro, fontFamily: 'monospace' },
    perfilCaja: {
        backgroundColor: 'rgba(255, 255, 255, 0.6)',
        borderRadius: 14,
        padding: 14,
        marginBottom: 6,
    },
    perfilNombre: { fontSize: 16, fontWeight: '700', color: colores.negro, marginBottom: 2 },
    perfilDato: { fontSize: 13, color: colores.grisOscuro },
});
