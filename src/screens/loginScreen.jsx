import { useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, View } from 'react-native';
import { colores, textoAjustable, vidrio } from '../theme';
import { useApp } from '../context/AppContext';
import { iniciarSesion } from '../data/repo.js';
import { Boton, Campo, PillMarca } from '../components/ui';

// El rol lo define la cuenta: no hay selector de rol, registro ni recuperación de contraseña
export default function LoginScreen() {
    const { db, entrar, alertar } = useApp();
    const [correo, setCorreo] = useState('');
    const [clave, setClave] = useState('');

    async function ingresar() {
        const r = await iniciarSesion(db, correo, clave);
        if (!r.ok) return alertar(r.titulo, r.mensaje);
        setClave('');
        entrar(r.usuario);
    }

    return (
        <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
            <ScrollView contentContainerStyle={estilos.contenido} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
                <PillMarca />
                <Text style={estilos.logo} {...textoAjustable}>
                    Inventrex<Text style={{ color: colores.rojo }}>.</Text>
                </Text>
                <Text style={estilos.lema}>
                    Gestiona tu inventario <Text style={{ color: colores.rojo, fontWeight: '800' }}>de forma eficiente</Text>
                </Text>

                <View style={[vidrio, estilos.formulario]}>
                    <Campo
                        etiqueta="Correo electrónico"
                        placeholder="Correo Electrónico"
                        value={correo}
                        onChangeText={setCorreo}
                        autoCapitalize="none"
                        autoCorrect={false}
                        keyboardType="email-address"
                        style={estilos.entrada}
                    />
                    <Campo
                        etiqueta="Contraseña"
                        placeholder="Contraseña"
                        value={clave}
                        onChangeText={setClave}
                        secureTextEntry
                        autoCapitalize="none"
                        onSubmitEditing={ingresar}
                        style={estilos.entrada}
                    />
                    <Boton texto="Iniciar Sesión" onPress={ingresar} tamano={16} />
                </View>
            </ScrollView>
        </KeyboardAvoidingView>
    );
}

const estilos = StyleSheet.create({
    contenido: { flexGrow: 1, alignItems: 'center', justifyContent: 'center', padding: 24 },
    logo: { fontSize: 44, fontWeight: '800', letterSpacing: -1.5, color: colores.negro, marginBottom: 8 },
    lema: { fontSize: 20, lineHeight: 28, fontWeight: '600', color: colores.grisOscuro, textAlign: 'center', marginBottom: 28 },
    formulario: { width: '100%', maxWidth: 360, padding: 20, borderRadius: 24 },
    entrada: { fontSize: 16 },
});
