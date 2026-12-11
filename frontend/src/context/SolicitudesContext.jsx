import { createContext, useContext, useEffect, useState } from 'react';
import { Alert } from 'react-native';
import { abrirBaseLocal } from '../data/baseLocal';
import * as logica from './solicitudesLogica';

// Un solo arreglo de solicitudes para toda la funcionalidad.
// FormularioSolicitud y ListaSolicitudes lo leen desde aquí, sin pasarse props.
const SolicitudesContext = createContext(null);

export function SolicitudesProvider({ children }) {
    const [db, setDb] = useState(null);
    const [solicitudes, setSolicitudes] = useState([]);

    useEffect(() => {
        let activo = true;

        async function iniciar() {
            try {
                const conexion = await abrirBaseLocal();
                const filas = await conexion.getAllAsync(
                    'SELECT * FROM solicitudes ORDER BY id DESC'
                );
                if (!activo) return;
                setDb(conexion);
                setSolicitudes(filas);
            } catch (error) {
                console.error(error);
                Alert.alert('Error', 'No se pudo abrir la base de datos de solicitudes.');
            }
        }

        iniciar();
        return () => {
            activo = false;
        };
    }, []);

    // Dependencias que la lógica necesita: base abierta, aviso al usuario y
    // actualizador del arreglo compartido.
    const dependencias = { db, avisar: Alert.alert, actualizarLista: setSolicitudes };

    // Agrega al arreglo compartido. Quien consuma el contexto se vuelve a dibujar solo.
    function agregarSolicitud(asunto, descripcion) {
        return logica.agregarSolicitud(dependencias, asunto, descripcion);
    }

    // Quita la solicitud del arreglo. La lista y el total cambian en el mismo render.
    function eliminarSolicitud(id) {
        return logica.eliminarSolicitud(dependencias, id);
    }

    const total = solicitudes.length;

    return (
        <SolicitudesContext.Provider value={{ solicitudes, total, dbLista: db !== null, agregarSolicitud, eliminarSolicitud }}>
            {children}
        </SolicitudesContext.Provider>
    );
}

export function useSolicitudes() {
    const contexto = useContext(SolicitudesContext);
    if (!contexto) {
        throw new Error('useSolicitudes debe usarse dentro de SolicitudesProvider.');
    }
    return contexto;
}
