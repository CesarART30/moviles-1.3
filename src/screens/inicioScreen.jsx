import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { colores, textoAjustable } from '../theme';
import { useApp, useAhora, useDatos } from '../context/AppContext';
import { datosInicio } from '../data/repo.js';
import { botonConteo, desde, hasta, hora12 } from '../logica/inventario.js';
import { Avatar, Boton, Divisor, Eyebrow, FilaLista, Hoja, Pantalla, Tarjeta, tx } from '../components/ui';

export default function InicioScreen() {
    const { usuario, salir, confirmar, ir } = useApp();
    const datos = useDatos(datosInicio);
    const ahora = useAhora(30000);
    const [perfil, setPerfil] = useState(false);

    // "A cargo hoy" y la ventana horaria salen del conteo de hoy del operador (RN-60)
    const hoy = datos ? botonConteo(datos.conteos, usuario.id, ahora).conteo : null;
    const contadores = [
        [datos?.seguidos, 'Inventarios seguidos'],
        [datos?.normales, 'Inventarios normales'],
        [datos?.concretados, 'Inventarios concretados'],
    ];

    function pedirCerrarSesion() {
        setPerfil(false);
        confirmar('¿Cerrar sesión?', 'Tendrás que volver a ingresar tu correo y contraseña.', 'Cerrar sesión', salir);
    }

    return (
        <>
            <Pantalla menu>
                <View style={estilos.encabezado}>
                    <View style={{ flex: 1 }}>
                        <Text style={estilos.titulo} {...textoAjustable}>Pantalla de Inicio</Text>
                        <Text style={estilos.subtitulo}>Bienvenido al sistema de solicitudes</Text>
                    </View>
                    <View style={{ marginLeft: 12 }}>
                        <Avatar nombre={usuario.nombre} onPress={() => setPerfil(true)} />
                    </View>
                </View>

                <View style={estilos.grilla}>
                    {contadores.map(([numero, texto]) => (
                        <Tarjeta key={texto} style={estilos.celda}>
                            <Text style={estilos.numero} {...textoAjustable}>{numero ?? '—'}</Text>
                            <Text style={estilos.textoCelda}>{texto}</Text>
                        </Tarjeta>
                    ))}
                    {/* Sin acción: es la única tarjeta de la guía que todavía no hace nada */}
                    <Tarjeta oscuro style={estilos.celda}>
                        <View style={estilos.circulo}><Text style={{ fontSize: 22, fontWeight: '700', color: colores.blanco }}>+</Text></View>
                        <Text style={[estilos.textoCelda, { color: colores.blanco, fontWeight: '600' }]}>Más información</Text>
                    </Tarjeta>
                </View>

                <Eyebrow style={{ fontSize: 12, letterSpacing: 1.5 }}>Información hoy</Eyebrow>
                <Tarjeta style={{ padding: 18, marginBottom: 28 }}>
                    <Text style={tx.destacado}>{hoy ? hoy.responsable : '—'}</Text>
                    <Text style={estilos.nota}>a cargo hoy</Text>
                    <Divisor style={{ marginVertical: 14 }} />
                    <Text style={tx.destacado}>{hoy ? `${hora12(desde(hoy))} - ${hora12(hasta(hoy))}` : '—'}</Text>
                    <Text style={estilos.nota}>Ventana Horaria</Text>
                </Tarjeta>

                <Eyebrow>Prácticas de la materia</Eyebrow>
                <View style={{ gap: 10 }}>
                    <FilaLista titulo="Consulta externa" subtitulo="Publicaciones de una API pública" onPress={() => ir('consulta')} />
                    <FilaLista titulo="Autenticación por token" subtitulo="Login, token y recurso protegido" onPress={() => ir('token')} />
                    <FilaLista titulo="Solicitudes sin conexión" subtitulo="Se guardan en SQLite, sin internet" onPress={() => ir('solicitudes')} />
                    <FilaLista titulo="Avisos" subtitulo="Notificaciones push" onPress={() => ir('avisos')} />
                </View>
            </Pantalla>

            <Hoja visible={perfil} onClose={() => setPerfil(false)}>
                <View style={{ alignItems: 'center', gap: 4 }}>
                    <Avatar nombre={usuario.nombre} tamano={56} />
                    <Text style={[tx.destacado, { marginTop: 8 }]}>{usuario.nombre}</Text>
                    <Text style={estilos.dato}>{usuario.rol} · {usuario.bodega}</Text>
                    <Text style={estilos.dato}>{usuario.correo}</Text>
                </View>
                <Divisor style={{ marginVertical: 16 }} />
                <Boton variante="textoRojo" texto="Cerrar sesión" onPress={pedirCerrarSesion} />
            </Hoja>
        </>
    );
}

const estilos = StyleSheet.create({
    encabezado: { flexDirection: 'row', alignItems: 'center', marginBottom: 24 },
    titulo: { fontSize: 30, fontWeight: '800', letterSpacing: -0.5, color: colores.negro },
    subtitulo: { fontSize: 14, color: colores.gris, marginTop: 4 },
    grilla: { flexDirection: 'row', flexWrap: 'wrap', gap: 12, marginBottom: 28 },
    celda: { flexGrow: 1, flexBasis: '45%', minHeight: 120, padding: 18, justifyContent: 'space-between' },
    numero: { fontSize: 36, fontWeight: '800', letterSpacing: -1, color: colores.negro },
    textoCelda: { fontSize: 13, fontWeight: '500', color: colores.grisOscuro },
    circulo: { width: 36, height: 36, borderRadius: 18, backgroundColor: colores.rojo, alignItems: 'center', justifyContent: 'center' },
    nota: { fontSize: 12, fontWeight: '500', color: colores.gris, marginTop: 2 },
    dato: { fontSize: 13, color: colores.gris },
});
