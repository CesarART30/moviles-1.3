function validarSolicitud(texto) {
    if (typeof texto !== 'string') return false;

    const caracteresUtiles = Array.from(texto.replace(/\s/g, ''));
    return caracteresUtiles.length >= 5;
}

exports.validarSolicitud = validarSolicitud;
