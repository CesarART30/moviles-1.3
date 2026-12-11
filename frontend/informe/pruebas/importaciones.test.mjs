// Prueba estática: ningún componente debe usar un identificador que no haya
// importado ni declarado. Un import mal escrito no rompe el empaquetado: el
// error aparece recién cuando el usuario abre la pantalla.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join, relative } from 'node:path';
import babel from '@babel/core';

const raiz = join(dirname(fileURLToPath(import.meta.url)), '..', '..');

// Nombres que el entorno de React Native / Expo provee sin importar.
const DEL_ENTORNO = new Set([
    'console', 'fetch', 'setTimeout', 'clearTimeout', 'setInterval', 'clearInterval',
    'AbortController', 'Promise', 'JSON', 'Math', 'Date', 'String', 'Number',
    'Boolean', 'Object', 'Array', 'Error', 'Set', 'Map', 'require', 'process', 'alert',
    'arguments', 'globalThis',
]);

function identificadoresSinDefinir(rutaRelativa) {
    const codigo = readFileSync(join(raiz, rutaRelativa), 'utf8');
    let encontrados = [];

    babel.transformSync(codigo, {
        filename: rutaRelativa,
        babelrc: false,
        configFile: false,
        plugins: [
            '@babel/plugin-syntax-jsx', // solo habilita la sintaxis: no transforma nada
            () => ({
                visitor: {
                    Program: {
                        exit(path) {
                            encontrados = Object.keys(path.scope.globals)
                                .filter((nombre) => !DEL_ENTORNO.has(nombre));
                        },
                    },
                },
            }),
        ],
    });

    return encontrados;
}

const ARCHIVOS = [
    'src/components/FormularioSolicitud.jsx',
    'src/components/ListaSolicitudes.jsx',
    'src/context/SolicitudesContext.jsx',
];

for (const archivo of ARCHIVOS) {
    test(`CP-08 · ${relative('', archivo)} no referencia identificadores sin importar`, () => {
        const sueltos = identificadoresSinDefinir(archivo);
        assert.deepEqual(
            sueltos,
            [],
            `identificadores usados pero nunca importados ni declarados: ${sueltos.join(', ')}`
        );
    });
}
