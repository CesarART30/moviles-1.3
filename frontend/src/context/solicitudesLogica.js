// Lógica de solicitudes sin dependencias de React Native ni de Expo.
// El provider le inyecta la base (`db`), el aviso al usuario (`avisar`) y el
// actualizador del arreglo (`actualizarLista`). Así la misma función que corre
// en el teléfono se puede ejecutar en pruebas automatizadas.

export async function agregarSolicitud({ db, avisar, actualizarLista }, asunto, descripcion) {
    const asuntoLimpio = String(asunto ?? '').trim();
    const descripcionLimpia = String(descripcion ?? '').trim();

    if (!asuntoLimpio || !descripcionLimpia) {
        avisar('Validación', 'Complete asunto y descripción.');
        return false;
    }
    if (!db) return false;

    try {
        const resultado = await db.runAsync(
            'INSERT INTO solicitudes (asunto, descripcion, sincronizado) VALUES (?, ?, 0)',
            asuntoLimpio,
            descripcionLimpia
        );
        const nueva = {
            id: resultado.lastInsertRowId,
            asunto: asuntoLimpio,
            descripcion: descripcionLimpia,
            sincronizado: 0,
        };
        actualizarLista((actuales) => [nueva, ...actuales]);
        return true;
    } catch (error) {
        console.error(error);
        avisar('Error', 'No se pudo guardar la solicitud.');
        return false;
    }
}

export async function eliminarSolicitud({ db, avisar, actualizarLista }, id) {
    if (!db) return false;

    try {
        await db.runAsync('DELETE FROM solicitudes WHERE id = ?', id);
        actualizarLista((actuales) => actuales.filter((item) => item.id !== id));
        return true;
    } catch (error) {
        console.error(error);
        avisar('Error', 'No se pudo eliminar la solicitud.');
        return false;
    }
}
