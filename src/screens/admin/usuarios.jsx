// Usuarios y su formulario (guía 8.8)
import { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { colores } from '../../theme';
import { useApp, useDatos } from '../../context/AppContext';
import { cambiarActivoUsuario, guardarUsuario, listarBodegas, listarUsuarios, obtenerUsuario } from '../../data/repo.js';
import { norm } from '../../logica/inventario.js';
import { Boton, BotonVolver, Campo, Chip, Chips, EstadoVacio, Eyebrow, FilaLista, Insignia, Interruptor, Pantalla, Segmentado, Titulo, tx } from '../../components/ui';

const ROLES = ['Operador', 'Administrador'];
// ponytail: contraseña temporal con Math.random y sin caracteres confusos; sirve para entregarla una vez y que el usuario la cambie
const generarClave = () => Array.from({ length: 8 }, () => 'abcdefghjkmnpqrstuvwxyz23456789'[Math.floor(Math.random() * 31)]).join('');

export function UsuariosScreen() {
    const { db, usuario, ir, volver, hacer } = useApp();
    const usuarios = useDatos(listarUsuarios);
    const [texto, setTexto] = useState('');
    const t = norm(texto.trim());
    const lista = (usuarios ?? []).filter((u) => !t || norm(`${u.nombre} ${u.correo}`).includes(t));

    return (
        <Pantalla>
            <BotonVolver texto="Más" onPress={() => volver()} />
            <Titulo texto="Usuarios" subtitulo="Cuentas, roles y acceso" />
            <Boton texto="+ Nuevo usuario" radio={16} onPress={() => ir('usuarioForm')} />
            <View style={{ height: 16 }} />
            <Campo placeholder="Buscar por nombre o correo" value={texto} onChangeText={setTexto} margen={14} />
            <View style={{ gap: 10 }}>
                {lista.map((u) => (
                    <FilaLista
                        key={u.id}
                        titulo={u.nombre}
                        subtitulo={`${u.correo}\n${u.bodega ?? 'Todas las bodegas'}`}
                        sinFlecha
                        derecha={
                            <View style={{ alignItems: 'flex-end', gap: 8 }}>
                                <Insignia texto={u.rol} />
                                <Interruptor valor={!!u.activo} etiqueta={`Activo: ${u.nombre}`} onChange={(v) => hacer(cambiarActivoUsuario(db, u.id, v, usuario.id))} />
                            </View>
                        }
                        onPress={() => ir('usuarioForm', { usuarioId: u.id })}
                    />
                ))}
                {usuarios && !lista.length ? <EstadoVacio titulo="Sin resultados" texto="Prueba con otro nombre o correo." /> : null}
            </View>
        </Pantalla>
    );
}

export function UsuarioFormScreen({ params }) {
    const { db, volver, hacer, avisar, alertar } = useApp();
    const id = params.usuarioId ?? null;
    const bodegas = useDatos(listarBodegas);
    const existente = useDatos((conexion) => (id ? obtenerUsuario(conexion, id) : Promise.resolve(null)), [id]);
    const [f, setF] = useState({ nombre: '', correo: '', rol: 'Operador', bodegaId: null, clave: '' });
    const poner = (cambio) => setF((v) => ({ ...v, ...cambio }));

    useEffect(() => {
        if (existente) setF({ nombre: existente.nombre, correo: existente.correo, rol: existente.rol, bodegaId: existente.bodegaId, clave: '' });
    }, [existente?.id]);

    async function guardar() {
        const r = await hacer(guardarUsuario(db, { id, ...f, bodegaId: f.rol === 'Operador' ? f.bodegaId : null }));
        if (!r.ok) return;
        avisar('Usuario guardado');
        // la contraseña temporal se muestra una sola vez, para entregarla
        if (!id) alertar('Usuario creado', `Contraseña temporal: ${f.clave}. Entrégasela ahora: no se volverá a mostrar.`, () => volver());
        else volver();
    }

    return (
        <Pantalla>
            <BotonVolver texto="Usuarios" onPress={() => volver()} />
            <Titulo texto={id ? 'Editar usuario' : 'Nuevo usuario'} />

            <Campo eyebrow="Nombre completo" value={f.nombre} onChangeText={(t) => poner({ nombre: t })} placeholder="Nombre y apellido" />
            <Campo eyebrow="Correo institucional" value={f.correo} onChangeText={(t) => poner({ correo: t })} placeholder="usuario@uleam.edu.ec" keyboardType="email-address" autoCapitalize="none" autoCorrect={false} />

            <Eyebrow>Rol</Eyebrow>
            <Segmentado opciones={ROLES} valor={f.rol} onChange={(rol) => poner({ rol })} />

            {f.rol === 'Operador' ? (
                <>
                    <Eyebrow>Bodega asignada</Eyebrow>
                    <Chips>{(bodegas ?? []).map((b) => <Chip key={b.id} texto={b.nombre} activo={b.id === f.bodegaId} onPress={() => poner({ bodegaId: b.id })} />)}</Chips>
                </>
            ) : null}

            <View style={estilos.claveTitulo}>
                <Eyebrow style={{ marginBottom: 0 }}>Contraseña temporal</Eyebrow>
                <Boton variante="texto" texto="Generar" onPress={() => poner({ clave: generarClave() })} style={{ paddingVertical: 0 }} />
            </View>
            <Campo value={f.clave} onChangeText={(t) => poner({ clave: t })} placeholder={id ? 'Déjala vacía para no cambiarla' : 'Mínimo 6 caracteres'} autoCapitalize="none" autoCorrect={false} margen={4} />
            <Text style={[estilos.nota, { marginBottom: 22 }]}>{id ? 'Solo se cambia si escribes una nueva.' : 'Se muestra una sola vez, al guardar, para entregársela al usuario.'}</Text>

            <Boton texto="Guardar" radio={16} onPress={guardar} />
        </Pantalla>
    );
}

const estilos = StyleSheet.create({
    claveTitulo: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 4 },
    nota: { fontSize: 11, color: colores.gris, lineHeight: 15 },
});
