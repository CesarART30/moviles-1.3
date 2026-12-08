# Taller · Autenticación básica por tokens

Práctica que integra una pantalla Expo con inicio de sesión contra una API de laboratorio ([DummyJSON Auth](https://dummyjson.com/docs/auth)), manejo del token de acceso, consulta de un recurso protegido y cierre de sesión.

| Archivo | Para qué sirve |
|---|---|
| `AutenticacionToken_taller.jsx` | La pantalla completa en un solo archivo. No depende de nada de Inventrex: se copia a un proyecto Expo vacío. |
| `README_AutenticacionToken.md` | Estas instrucciones. |

---

## Antes de empezar

- Node.js LTS y Google Chrome instalados.
- Proyecto de práctica creado con anticipación (paso 1).

## Paso 1 · Crear el proyecto de práctica

```bash
npx create-expo-app@latest taller-auth --template blank
cd taller-auth
npx expo install react-dom react-native-web
```

## Paso 2 · Copiar el archivo y conectar `App.js`

1. Copien `AutenticacionToken_taller.jsx` en la carpeta `taller-auth`, junto a `App.js`.
2. Reemplacen **todo** el contenido de `App.js` por:

```js
export { default } from './AutenticacionToken_taller';
```

## Paso 3 · Arrancar

```bash
npx expo start --web
```

## Paso 4 · Iniciar sesión

1. En el formulario, usen las credenciales de prueba de la API: usuario `emilys`, contraseña `emilyspass`.
2. Al enviar, la app hace `POST` a `https://dummyjson.com/auth/login` y recibe un `accessToken`.
3. La pantalla muestra solo un fragmento del token (nunca el valor completo), para no exponerlo en capturas ni registros.

## Paso 5 · Consultar el recurso protegido

1. Con sesión iniciada, pulsen **Consultar recurso protegido**.
2. La app hace `GET` a `https://dummyjson.com/auth/me` enviando el token en el encabezado:

```
Authorization: Bearer <token>
```

3. Si el token es válido, se muestra el nombre y el correo del usuario autenticado.

## Paso 6 · Provocar un 401

1. Pulsen **Probar con token inválido (401)**: la app envía el mismo encabezado pero con el token alterado.
2. El servidor responde `401 Unauthorized`; la pantalla debe mostrar el aviso de sesión no autorizada y cerrar la sesión local automáticamente.
3. Tomen la captura del error controlado.

> Alternativa manual: en DevTools → Network, bloqueen la petición a `auth/me` para ver el manejo de errores de red (en vez del 401 propiamente dicho).

## Paso 7 · Cerrar sesión

Pulsen **Cerrar sesión** con un token válido: el token y los datos del perfil se eliminan del estado y vuelve a aparecer el formulario de login.

## Qué revisar en el código

| Línea / función | Qué hace |
|---|---|
| `URL_LOGIN`, `URL_PERFIL` | Endpoints de la API de laboratorio: autenticación y recurso protegido. |
| `iniciarSesion()` | Envía usuario y contraseña por `POST`, guarda `accessToken` en estado y limpia la contraseña del estado. |
| `tokenCorto(token)` | Recorta el token para mostrarlo sin exponerlo completo. |
| `consultarRecursoProtegido()` | Envía el token en `Authorization: Bearer …`; distingue `401` de otros errores HTTP. |
| `probarTokenInvalido()` | Repite la consulta con un token alterado para demostrar el flujo de rechazo. |
| `cerrarSesion()` | Limpia token, perfil y campos; no persiste nada en disco. |

## Evidencias para Moodle

- Captura del login exitoso con el token enmascarado.
- Captura del recurso protegido con los datos del usuario.
- Captura del error 401 controlado.
- Captura tras cerrar sesión (formulario de login de nuevo).

Usen solo las credenciales de prueba de la API. No compartan tokens completos ni contraseñas reales en las capturas.

## Si algo falla

| Síntoma | Revisen |
|---|---|
| `HTTP 400` al iniciar sesión | Usuario o contraseña mal escritos. Deben ser exactamente `emilys` / `emilyspass`. |
| Nunca aparece el 401 | El token no se alteró correctamente en `probarTokenInvalido`, o la API cambió su contrato. |
| Pantalla en blanco | El archivo se llama exactamente `AutenticacionToken_taller.jsx` y está junto a `App.js`. |
| No carga nada | Revisen la conexión a internet; `dummyjson.com` debe ser alcanzable. |

## Relación con Inventrex

En Inventrex la misma pantalla vive en `src/screens/AutenticacionToken.jsx` y se abre desde **Inicio → Autenticación por token** (`App.js`, pantalla `autenticacionToken`). El archivo del taller es una versión reducida para practicar sin el login ni el menú de la app completa.
