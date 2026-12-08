const { validarSolicitud } = require('./validarSolicitud');

describe('validarSolicitud', () => {
    test('acepta texto con exactamente cinco caracteres útiles', () => {
        expect(validarSolicitud('Stock')).toBe(true);
    });

    test('rechaza texto vacío', () => {
        expect(validarSolicitud('')).toBe(false);
    });

    test('rechaza texto demasiado corto', () => {
        expect(validarSolicitud('Lote')).toBe(false);
    });

    test('rechaza texto compuesto solo por espacios en blanco', () => {
        expect(validarSolicitud('   \t\n')).toBe(false);
    });

    test('ignora espacios internos y acepta más de cinco caracteres útiles', () => {
        expect(validarSolicitud('  Falta stock  ')).toBe(true);
    });

    test('rechaza cuatro caracteres útiles aunque haya espacios internos', () => {
        expect(validarSolicitud(' Lo te ')).toBe(false);
    });
});
