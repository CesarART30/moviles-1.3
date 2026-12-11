# Inventrex — backend

API REST en **Python (FastAPI)** con **PostgreSQL** para la app móvil Inventrex. Aquí viven
las reglas de negocio `RN-01` a `RN-66` y los datos que antes estaban en el SQLite de cada
teléfono, así que ahora **lo que hace un usuario sí se ve desde otro celular**.

Es una de las dos mitades del repositorio; la otra es [`../frontend/`](../frontend), la app de
Expo. Cada una tiene sus dependencias y sus pruebas, y se levantan por separado.

| Pieza | Antes (prototipo) | Ahora |
|---|---|---|
| Datos | `solicitudes.db` en el teléfono | PostgreSQL, en el servidor |
| Reglas (`RN-xx`) | `frontend/src/data/repo.js`, dentro del celular | `backend/app/servicios/` + `backend/app/logica/inventario.py` |
| Contraseñas | texto plano (RN-66) | hash de **bcrypt** |
| Sesión | el objeto `usuario` en memoria | **JWT** en la cabecera `Authorization` |
| Hora | `Date.now()` de cada teléfono | el reloj del servidor, igual para todos |
| Fotos de reportes | ruta local del teléfono | archivo en el servidor, servido en `/fotos/…` |
| Datos de ejemplo | botón del Panel | el mismo botón, ahora `POST /restablecer` |

La app no cambió de pantallas: `frontend/src/data/repo.js` conserva los mismos nombres y sigue
devolviendo `{ ok, titulo, mensaje }`, solo que ahora por HTTP.

---

## 1. Levantar todo con Docker (recomendado)

Necesitas **Docker** con el plugin `compose`. Desde esta carpeta (`backend/`, donde está el
`docker-compose.yml`):

```bash
cd backend
docker compose up -d --build   # la primera vez, para construir la imagen
docker compose up -d           # las siguientes
```

Eso levanta dos contenedores: `db` (PostgreSQL 16) y `api` (FastAPI en el puerto 8000).
La primera vez la API crea las tablas y siembra los datos de ejemplo sola.

Comprueba que responde:

```bash
curl http://localhost:8000/salud
# {"ok":true,"servicio":"inventrex","ahora":1796941674658}
```

La documentación interactiva (todas las rutas, con botón para probarlas) queda en
<http://localhost:8000/docs>.

| Comando | Para qué |
|---|---|
| `docker compose logs -f api` | ver lo que hace el servidor |
| `docker compose restart api` | reiniciarlo |
| `docker compose down` | apagar (los datos sobreviven) |
| `docker compose down -v` | apagar **y borrar la base** |

> `--host 0.0.0.0` ya está puesto en el `compose`: es lo que permite que el celular llegue
> a tu PC. Si el firewall pregunta, permite el acceso en redes privadas.

## 2. Levantar sin Docker

Hace falta Python 3.11 o más y un PostgreSQL ya instalado.

```bash
python3 -m venv .venv
.venv/bin/pip install -r requirements-dev.txt
cp .env.example .env          # en Windows: copy .env.example .env
# edita DATABASE_URL con tu usuario, clave y base
.venv/bin/uvicorn app.main:app --reload --host 0.0.0.0 --port 8000
```

## 3. Conectar la app

La app toma la IP de la PC desde Expo, así que **no hay que escribir nada**: levanta el
backend, levanta Expo desde la otra mitad del repositorio y entra con las cuentas de ejemplo.

```bash
cd ../frontend
npx expo start
```

| Rol | Correo | Contraseña |
|---|---|---|
| Operador | `estudiante@uleam.edu.ec` | `123456` |
| Administrador | `admin@uleam.edu.ec` | `admin123` |

Más cuentas de operador están en `app/seed.py`. Si necesitas apuntar a otra máquina (por
ejemplo con `expo start --tunnel`), pon la URL en un `.env` dentro de `frontend/`:

```
EXPO_PUBLIC_API_URL=http://192.168.1.50:8000
```

Si el servidor no se alcanza, la app muestra la alerta «Sin conexión con el servidor» con
la URL que intentó, en lugar de quedarse en blanco.

## 4. Configuración

Todo sale de variables de entorno (ver `.env.example`):

| Variable | Por omisión | Para qué |
|---|---|---|
| `DATABASE_URL` | `postgresql+asyncpg://inventrex:inventrex@localhost:5432/inventrex` | Conexión a PostgreSQL |
| `JWT_SECRETO` | valor de ejemplo (el servidor avisa por consola) | Firma de los tokens. **Cámbialo**: 32 caracteres o más |
| `JWT_HORAS` | `12` | Cuánto dura la sesión |
| `URL_PUBLICA` | vacío | URL base de las fotos. Vacío = el host de cada petición (así el celular recibe la IP de tu PC) |
| `SEMBRAR_AL_INICIAR` | `true` | Crear tablas y datos de ejemplo si la base está vacía |
| `CORS_ORIGENES` | `*` | Orígenes permitidos (`*` sirve para `npm run web` en desarrollo) |

`.env` y la carpeta `fotos/` no van a git.

## 5. Cómo está organizado

```
backend/
├── docker-compose.yml · Dockerfile · requirements*.txt · .env.example
├── app/
│   ├── main.py          Arma la aplicación, CORS, /fotos y el arranque (crea y siembra)
│   ├── config.py        Variables de entorno
│   ├── db.py            Motor y una conexión por petición
│   ├── esquema.py       Las 8 tablas en PostgreSQL (puerto de frontend/src/data/esquema.js)
│   ├── seed.py          Datos de ejemplo (puerto de frontend/src/data/seed.js)
│   ├── security.py      bcrypt y JWT
│   ├── deps.py          Reloj, usuario del token, control de rol, respuestas
│   ├── schemas.py       Cuerpos de las peticiones (Pydantic)
│   ├── logica/
│   │   └── inventario.py   Reglas puras, sin base ni HTTP (puerto de frontend/src/logica/inventario.js)
│   ├── servicios/       Las reglas con base de datos (puerto de frontend/src/data/repo.js)
│   │   ├── usuarios.py · bodegas.py · productos.py
│   │   └── conteos.py · reportes.py · tablero.py · base.py
│   └── routers/         Las rutas HTTP
│       ├── auth.py · usuarios.py · bodegas.py · productos.py
│       └── conteos.py · reportes.py · tablero.py · sistema.py
├── fotos/               Evidencias de los reportes
└── tests/               44 pruebas (ver sección 7)
```

Cada petición sigue el mismo camino:

```
pantalla → repo.js → HTTP → router (¿token? ¿rol?) → servicio (reglas RN-xx) → PostgreSQL
                                                   ← { ok, titulo, mensaje } ← la misma alerta de siempre
```

### Contrato de las respuestas

| Código | Qué significa | Cuerpo |
|---|---|---|
| `200` | Salió bien | `{ "ok": true, … }` |
| `409` | Una **regla de negocio** rechazó la acción | `{ "ok": false, "titulo": …, "mensaje": … }` |
| `401` | Sin token, token vencido o credenciales malas | `{ "ok": false, … }` o `{ "detail": … }` |
| `403` | El rol no alcanza (p. ej. un operador pidiendo el Panel) | `{ "detail": … }` |
| `404` | No existe | `{ "detail": … }` |
| `422` | El cuerpo no tiene la forma esperada | detalle de Pydantic |

El `409` es a propósito: `titulo` y `mensaje` son el **texto exacto** de la alerta que ve
el usuario en el celular, igual que devolvía `repo.js`. La app mira `ok` en el cuerpo, no
el código. Cuando una regla rechaza la acción, la transacción se deshace completa.

### Detalles del diseño

- **Nombres**: las columnas son `snake_case` en PostgreSQL y las respuestas salen en
  `camelCase` (`bodega_id` → `bodegaId`), así las pantallas reciben los mismos objetos que
  les daba SQLite. Los `boolean` salen como `0`/`1` por lo mismo.
- **Fechas**: siguen siendo milisegundos (`bigint`), como en la app, y las pone el servidor.
- **Nadie manda su propio id**: el usuario sale del token. Un operador no puede guardar el
  conteo de otro ni ver los reportes ajenos (RN-51, RN-58) aunque lo pida.
- **Varios celulares a la vez**: los comandos que leen y luego escriben toman el candado de
  la fila (`SELECT … FOR UPDATE`), y el cierre automático de conteos usa
  `FOR UPDATE SKIP LOCKED`. En el prototipo bastaba una cola porque había un solo teléfono.
- **Fotos**: `POST /reportes/foto` guarda el archivo con un nombre aleatorio y devuelve su
  ruta; al leer un reporte, `foto` vuelve como URL absoluta, lista para `<Image>`.
- **Tope de las cantidades** (`MAX_CANTIDAD` en `logica/inventario.py`): lo contado, las
  unidades de un reporte, el stock y el mínimo no pasan de 2 147 483 647, que es lo que
  aguanta una columna `integer`. El prototipo guardaba en SQLite, cuyos enteros son de 64
  bits, así que este límite es nuevo. Lo valida el servicio —no Pydantic— para que la app
  reciba la alerta con su texto en vez de un 422 que no sabría explicar. Los **ids**, en
  cambio, sí se acotan en el esquema y en la ruta (`IdRuta` en `deps.py`): no los escribe
  nadie a mano, así que un 422 está bien.
- **Red de seguridad**: cualquier fallo no previsto se registra completo en el log del
  servidor y sale como `{ ok: false, "Error del servidor", … }` con código 500, para que la
  app muestre una alerta legible en lugar de un código HTTP suelto.

## 6. Las rutas

Están todas en <http://localhost:8000/docs>. Resumen:

| Método y ruta | Rol | Qué hace |
|---|---|---|
| `GET /salud` | — | Comprobar que la API y la base responden |
| `POST /auth/login` | — | Iniciar sesión; devuelve `usuario` y `token` |
| `GET /auth/yo` | cualquiera | El usuario del token |
| `POST /sincronizar` | cualquiera | Cerrar los conteos vencidos (RN-26, RN-64) |
| `POST /restablecer` | admin | Volver a los datos de ejemplo |
| `GET /usuarios` · `GET /usuarios/{id}` | admin | Listar y ver usuarios |
| `POST /usuarios` · `PATCH /usuarios/{id}/activo` | admin | Crear, editar, activar o desactivar |
| `GET /bodegas` · `GET /bodegas/{id}` | cualquiera | Listar y ver bodegas |
| `POST /bodegas` | admin | Crear o editar (RN-45) |
| `GET /productos` | cualquiera | Buscar por nombre, código o barras (sin tildes) |
| `GET /productos/{id}` · `GET /productos/barras/{barras}` | cualquiera | Ver un producto |
| `GET /productos/proximo-codigo` | admin | El código correlativo siguiente (RN-13) |
| `POST /productos` · `PATCH /productos/{id}/activo` | admin | Alta, edición y baja (RN-41, RN-43, RN-63) |
| `GET /productos/escaneo/{barras}` | cualquiera | Validar un código para la bodega del operador (RN-28) |
| `POST /productos/ubicacion` | cualquiera | Asignar ubicación desde el Escáner (RN-29, RN-30) |
| `GET /productos/ubicacion/ultimas` | cualquiera | Las 3 últimas asignaciones del usuario |
| `GET /conteos` · `GET /conteos/{id}` | cualquiera | Listar con resumen y avance; ver con líneas |
| `POST /conteos/alcance` | admin | «41 productos en 23 estantes» |
| `POST /conteos` · `PUT /conteos/{id}` · `DELETE /conteos/{id}` | admin | Programar, reprogramar (RN-48) y cancelar |
| `POST /conteos/{id}/iniciar` | responsable | Iniciar el conteo del día (RN-47) |
| `POST /conteos/{id}/lineas` | responsable | Guardar lo contado (RN-21 a RN-23) |
| `POST /conteos/{id}/finalizar` | responsable | Finalizar (RN-25) |
| `POST /conteos/{id}/aprobar` | admin | Aprobar el ajuste (RN-53, RN-54) |
| `POST /conteos/{id}/reconteo` | admin | Pedir reconteo (RN-55) |
| `GET /reportes` · `GET /reportes/{id}` | cualquiera | El operador solo ve los suyos (RN-58) |
| `POST /reportes/foto` | cualquiera | Subir la evidencia (JPEG, PNG o WebP, hasta 8 MB) |
| `POST /reportes` | cualquiera | Reportar un defecto (RN-52, RN-59) |
| `POST /reportes/{id}/aprobar` · `POST /reportes/{id}/rechazar` | admin | Decidir (RN-56) |
| `GET /tablero/inicio` | cualquiera | Contadores de Inicio (RN-60) |
| `GET /tablero/bodegas` | cualquiera | Último conteo por bodega (pantalla Gestión) |
| `GET /tablero/mapa/{bodegaId}` | cualquiera | Plano con el estado de cada estante (RN-31, RN-52) |
| `GET /tablero/panel` · `GET /tablero/totales` | admin | Panel y pantalla Más |

Ejemplo completo con `curl`:

```bash
TOKEN=$(curl -s -X POST http://localhost:8000/auth/login \
  -H 'Content-Type: application/json' \
  -d '{"correo":"admin@uleam.edu.ec","clave":"admin123"}' | jq -r .token)

curl -s -H "Authorization: Bearer $TOKEN" http://localhost:8000/tablero/panel | jq
```

## 7. Pruebas

```bash
.venv/bin/python -m pytest -q          # las 44
.venv/bin/python -m pytest tests/test_inventario.py -q   # solo las que no tocan la base
```

| Archivo | Qué prueba |
|---|---|
| `tests/test_inventario.py` | Las 7 pruebas de `frontend/src/logica/inventario.test.js`, caso por caso, más el tope de las cantidades. No tocan la base |
| `tests/test_servicios.py` | Las 10 pruebas de `frontend/src/data/repo.test.js`, contra PostgreSQL real |
| `tests/test_api.py` | 26 pruebas de la capa HTTP: sesión, permisos por rol, contrato de errores, foto de evidencia y cantidades fuera de rango |

Las dos primeras son el **puerto literal** de las pruebas que tenía la app en JavaScript:
mismos números de la guía (15 %, 8 %, 22 %, 12,5 % de promedio, 54 productos, 41 en la
Bodega A, 23 estantes con producto) y los mismos textos de alerta. Si el puerto a Python
hubiera cambiado una regla, estas pruebas fallarían.

Las que tocan la base usan una base aparte, `inventrex_test`, que crean y siembran de cero
en cada prueba. Si no hay PostgreSQL a la vista, esas pruebas se **saltan** y quedan las
puras. Para apuntar a otro servidor:

```bash
TEST_DATABASE_URL=postgresql+asyncpg://usuario:clave@host:5432/inventrex_test \
  .venv/bin/python -m pytest -q
```

## 8. Pendientes conocidos

- **Solo con conexión.** Las pantallas del negocio necesitan ver el servidor. El modo sin
  conexión quedó fuera (la práctica «Solicitudes sin conexión» sigue guardando en el
  teléfono y no depende del backend).
- **La sesión no se recuerda.** El token vive en memoria: al cerrar la app hay que volver a
  entrar, igual que en el prototipo. Guardarlo pide `expo-secure-store`.
- **Sin HTTPS.** Pensado para la red local de desarrollo. Para salir de ahí hace falta un
  proxy con TLS y un `JWT_SECRETO` de verdad.
- **Sin migraciones incrementales.** `esquema_version` reemplaza al `PRAGMA user_version`: si
  sube la versión, se recrea y se vuelve a sembrar. Para datos reales toca Alembic.
- **Las fotos se guardan en el disco del servidor**, no en un almacenamiento aparte.
- **Fotos huérfanas.** La evidencia se sube antes de crear el reporte (`POST /reportes/foto` y
  luego `POST /reportes`). Si una regla rechaza el reporte, el archivo ya subido queda sin dueño
  en `fotos/`. No molesta a nadie, pero conviene una limpieza periódica si se usa en serio.
