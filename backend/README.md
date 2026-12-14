# Inventrex — backend

API REST en **Laravel 12 (PHP 8.3)** con **PostgreSQL** para la app móvil Inventrex. Aquí viven
las reglas de negocio `RN-01` a `RN-66` y los datos que antes estaban en el SQLite de cada
teléfono, así que **lo que hace un usuario sí se ve desde otro celular**.

Es una de las dos mitades del repositorio; la otra es [`../frontend/`](../frontend), la app de
Expo. Cada una tiene sus dependencias y sus pruebas, y se levantan por separado.

> **De dónde viene.** La primera versión del servidor estaba en Python (FastAPI). Se migró a
> Laravel porque la asignatura pide ese framework. Las rutas, los cuerpos, los textos de las
> alertas y el esquema de la base son **los mismos**, así que la app no cambió. La versión en
> Python sigue en el historial de git (commit `cad7305`).

| Pieza | Antes (prototipo) | Ahora |
|---|---|---|
| Datos | `solicitudes.db` en el teléfono | PostgreSQL, en el servidor (migraciones de Laravel) |
| Reglas (`RN-xx`) | `frontend/src/data/repo.js`, dentro del celular | `app/Servicios/` + `app/Logica/Inventario.php` |
| Contraseñas | texto plano (RN-66) | hash de **bcrypt** |
| Sesión | el objeto `usuario` en memoria | token de **Laravel Sanctum** en la cabecera `Authorization` |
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
docker compose up -d --build   # la primera vez, para construir la imagen
docker compose up -d           # las siguientes
```

Eso levanta dos contenedores: `db` (PostgreSQL 16) y `api` (Laravel en el puerto 8000).
Al arrancar, la API corre `php artisan inventrex:preparar`: aplica las migraciones y, si la
base está vacía, siembra los datos de ejemplo.

Comprueba que responde:

```bash
curl http://localhost:8000/salud
# {"ok":true,"servicio":"inventrex","ahora":1797207012830}
```

| Comando | Para qué |
|---|---|
| `docker compose logs -f api` | ver lo que hace el servidor |
| `docker compose restart api` | reiniciarlo |
| `docker compose exec api php artisan route:list` | ver todas las rutas |
| `docker compose down` | apagar (los datos y las fotos sobreviven) |
| `docker compose down -v` | apagar **y borrar la base y las fotos** |

> El servidor escucha en `0.0.0.0`: es lo que permite que el celular llegue a tu PC. Si el
> firewall pregunta, permite el acceso en redes privadas.

### Si ya tenías la base de la versión en Python

No hace falta borrarla. `inventrex:preparar` reconoce el esquema anterior (la tabla
`esquema_version`), registra las cuatro migraciones de las tablas como ya aplicadas, borra
`esquema_version` y solo crea la tabla nueva de los tokens. **Los datos se conservan**, y las
contraseñas guardadas por Python (`$2b$…`) siguen sirviendo para entrar.

## 2. Levantar sin Docker

Hace falta **PHP 8.2 o más** con las extensiones `pdo_pgsql`, `intl` y `zip`, **Composer** y un
PostgreSQL ya instalado con una base vacía.

```bash
composer install
cp .env.example .env          # en Windows: copy .env.example .env
php artisan key:generate
# edita DB_HOST, DB_DATABASE, DB_USERNAME y DB_PASSWORD
php artisan inventrex:preparar   # migraciones + datos de ejemplo
php artisan serve --host=0.0.0.0 --port=8000
```

`php artisan migrate:fresh --seed` también sirve para volver a empezar de cero.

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

Más cuentas de operador están en `app/Servicios/DatosEjemplo.php`. Si necesitas apuntar a otra
máquina (por ejemplo con `expo start --tunnel` o el servidor de Render), pon la URL en un
`.env` dentro de `frontend/`:

```
EXPO_PUBLIC_API_URL=http://192.168.1.50:8000
```

Si el servidor no se alcanza, la app muestra la alerta «Sin conexión con el servidor» con
la URL que intentó, en lugar de quedarse en blanco.

## 4. Configuración

Todo sale de variables de entorno (ver `.env.example`). Las propias de Inventrex están en
`config/inventrex.php`:

| Variable | Por omisión | Para qué |
|---|---|---|
| `APP_KEY` | vacío | Llave de Laravel. `php artisan key:generate`; el contenedor la genera si falta |
| `DB_URL` | vacío | Conexión completa a PostgreSQL (la que da Render). Si está, manda sobre las `DB_*` |
| `DB_HOST` · `DB_PORT` · `DB_DATABASE` · `DB_USERNAME` · `DB_PASSWORD` | `127.0.0.1` · `5432` · `inventrex` · `inventrex` · `inventrex` | Conexión a PostgreSQL por partes |
| `TOKEN_HORAS` | `12` | Cuánto dura la sesión; al vencer, la app vuelve al login |
| `URL_PUBLICA` | vacío | URL base de las fotos. Vacío = el host de cada petición (así el celular recibe la IP de tu PC) |
| `SEMBRAR_AL_INICIAR` | `true` | Sembrar los datos de ejemplo si la base está vacía |
| `CORS_ORIGENES` | `*` | Orígenes permitidos, separados por coma (`*` sirve para `npm run web`) |
| `APP_TIMEZONE` | `America/Guayaquil` | Zona horaria de «hoy» para los conteos programados |
| `FOTOS_DIR` | `storage/app/fotos` | Carpeta de las evidencias |

`.env` y las fotos no van a git.

## 5. Cómo está organizado

```
backend/
├── docker-compose.yml · Dockerfile · docker/ · .env.example · phpunit.xml
├── routes/api.php           Todas las rutas, con sus middlewares de sesión y de rol
├── bootstrap/app.php        Rutas sin prefijo /api, middlewares y el formato de los errores
├── config/inventrex.php     Variables propias del proyecto
├── database/
│   ├── migrations/          Las 8 tablas (puerto de frontend/src/data/esquema.js) y los tokens
│   └── seeders/             Llama a DatosEjemplo
├── app/
│   ├── Logica/Inventario.php   Reglas puras, sin base ni HTTP (puerto de frontend/src/logica/inventario.js)
│   ├── Servicios/           Las reglas con base de datos (puerto de frontend/src/data/repo.js)
│   │   ├── Usuarios · Bodegas · Productos · Conteos · Reportes · Tablero
│   │   ├── Bd.php           Consultas comunes, candados y forma de las respuestas
│   │   └── DatosEjemplo.php Datos de ejemplo (puerto de frontend/src/data/seed.js)
│   ├── Models/              Modelos Eloquent de las 8 tablas, con sus relaciones
│   ├── Http/
│   │   ├── Controllers/     Las rutas HTTP: reciben, llaman al servicio y responden
│   │   ├── Requests/        Validación de los cuerpos (Form Requests, mensajes en español)
│   │   └── Middleware/      SesionActiva (token + cuenta activa) y SoloAdministrador
│   ├── Rules/Entero.php     Enteros y ids dentro del rango de PostgreSQL
│   ├── Support/             Reloj del servidor y armado de las respuestas
│   └── Console/Commands/    inventrex:preparar (migrar + sembrar al arrancar)
├── storage/app/fotos/       Evidencias de los reportes
└── tests/                   51 pruebas de PHPUnit + el recorrido end-to-end (ver sección 7)
```

Cada petición sigue el mismo camino:

```
pantalla → repo.js → HTTP → ruta (¿token? ¿rol?) → Form Request (¿forma?) → servicio (reglas RN-xx) → PostgreSQL
                                                                        ← { ok, titulo, mensaje } ← la misma alerta de siempre
```

### Contrato de las respuestas

**Todas** las respuestas de error tienen la misma forma `{ ok: false, titulo, mensaje }`, así
la app siempre puede mostrar una alerta legible:

| Código | Qué significa | Ejemplo de `titulo` |
|---|---|---|
| `200` | Salió bien: `{ "ok": true, … }` | — |
| `409` | Una **regla de negocio** rechazó la acción | el texto exacto de la alerta, p. ej. «Conteo cerrado» |
| `401` | Sin token, token vencido o revocado, cuenta desactivada o credenciales malas | «Sesión terminada» |
| `403` | El rol no alcanza (un operador pidiendo el Panel) | «Acción no permitida» |
| `404` | No existe el registro o la ruta | «No encontrado» |
| `413` · `415` | Foto de más de 8 MB, o que no es JPEG, PNG ni WebP | «Foto muy pesada», «Formato no válido» |
| `422` | El cuerpo no tiene la forma esperada (además trae `errores` por campo) | «Datos no válidos» |
| `429` | Demasiados intentos de inicio de sesión (10 por minuto) | «Demasiados intentos» |
| `500` | Fallo no previsto (queda completo en el log del servidor) | «Error del servidor» |

El `409` es a propósito: `titulo` y `mensaje` son el **texto exacto** de la alerta que ve
el usuario en el celular, igual que devolvía `repo.js`. La app mira `ok` en el cuerpo, no
el código. Cuando una regla rechaza la acción, la transacción se deshace completa.

### Detalles del diseño

- **Sesión con Sanctum.** `POST /auth/login` crea un *personal access token* con fecha de
  vencimiento (`TOKEN_HORAS`); en la base se guarda solo su hash. `POST /auth/logout` lo borra,
  así que deja de servir aunque alguien lo haya copiado. El middleware `SesionActiva` además
  rechaza a una cuenta que el administrador desactivó, aunque su token siga vigente.
- **Seguridad de las credenciales.** Las claves se guardan con bcrypt y nunca salen en las
  respuestas (`clave` está oculta en el modelo). El login tiene límite de intentos por correo
  e IP.
- **Validación en dos capas.** Los Form Requests rechazan lo que no tiene forma (un texto donde
  va un número, un id fuera de rango) con 422. Las reglas del negocio las decide el servicio y
  responden 409 con el texto de la alerta, para que el usuario entienda qué pasó.
- **Nombres**: las columnas son `snake_case` en PostgreSQL y las respuestas salen en
  `camelCase` (`bodega_id` → `bodegaId`), así las pantallas reciben los mismos objetos que
  les daba SQLite. Los `boolean` salen como `0`/`1` por lo mismo.
- **Fechas**: siguen siendo milisegundos (`bigint`), como en la app, y las pone el servidor.
- **Nadie manda su propio id**: el usuario sale del token. Un operador no puede guardar el
  conteo de otro ni ver los reportes ajenos (RN-51, RN-58) aunque lo pida.
- **Varios celulares a la vez**: los comandos que leen y luego escriben toman el candado de
  la fila (`SELECT … FOR UPDATE`), y el cierre automático de conteos usa
  `FOR UPDATE SKIP LOCKED`. Hay una prueba con dos conexiones reales que lo comprueba.
- **Fotos**: `POST /reportes/foto` revisa el contenido real del archivo (no la extensión),
  lo guarda con un nombre aleatorio y devuelve su ruta; al leer un reporte, `foto` vuelve
  como URL absoluta, lista para `<Image>`.
- **Tope de las cantidades** (`MAX_CANTIDAD` en `Logica/Inventario.php`): lo contado, las
  unidades de un reporte, el stock y el mínimo no pasan de 2 147 483 647, que es lo que
  aguanta una columna `integer`. Lo valida el servicio para que la app reciba la alerta con
  su texto en vez de un 422 que no sabría explicar.

## 6. Las rutas

`php artisan route:list` las muestra todas. Resumen:

| Método y ruta | Rol | Qué hace |
|---|---|---|
| `GET /salud` | — | Comprobar que la API y la base responden |
| `POST /auth/login` | — | Iniciar sesión; devuelve `usuario` y `token` |
| `GET /auth/yo` | cualquiera | El usuario del token |
| `POST /auth/logout` | cualquiera | Cerrar sesión: el token queda invalidado |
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
| `GET /fotos/{nombre}` | — | Descargar una evidencia |

Ejemplo completo con `curl`:

```bash
TOKEN=$(curl -s -X POST http://localhost:8000/auth/login \
  -H 'Content-Type: application/json' \
  -d '{"correo":"admin@uleam.edu.ec","clave":"admin123"}' | jq -r .token)

curl -s -H "Authorization: Bearer $TOKEN" http://localhost:8000/tablero/panel | jq
```

## 7. Pruebas

### PHPUnit (51 pruebas)

Con Docker no hace falta tener PHP instalado:

```bash
docker compose run --rm pruebas     # construye la imagen de pruebas y corre las 51
```

Sin Docker (con PHP, Composer y PostgreSQL locales):

```bash
php artisan test
php artisan test --testsuite=Unit    # solo las que no tocan la base
```

| Archivo | Qué prueba |
|---|---|
| `tests/Unit/InventarioTest.php` | Las 7 pruebas de `frontend/src/logica/inventario.test.js`, caso por caso, más el tope de las cantidades. No tocan la base |
| `tests/Feature/ServiciosTest.php` | Las pruebas de `frontend/src/data/repo.test.js`, contra PostgreSQL real |
| `tests/Feature/ConcurrenciaTest.php` | Dos conexiones a la vez: el cierre automático salta las filas que otra tiene tomadas |
| `tests/Feature/ApiTest.php` | 33 pruebas de la capa HTTP: inicio y cierre de sesión, token vencido, límite de intentos, permisos por rol, contrato de errores, foto de evidencia y cantidades fuera de rango |

Las de lógica y servicios son el **puerto literal** de las pruebas que tenía la app en
JavaScript: mismos números de la guía (15 %, 8 %, 22 %, 12,5 % de promedio, 54 productos, 41
en la Bodega A, 23 estantes con producto) y los mismos textos de alerta. Si el puerto a PHP
hubiera cambiado una regla, estas pruebas fallarían.

Las que tocan la base usan una base aparte, **`inventrex_test`** (el contenedor `db` la crea
sola la primera vez; sin Docker, créala a mano). Las pruebas se niegan a correr contra una
base cuyo nombre no termine en `_test` (`tests/TestCase.php`), para no borrar datos reales.

### End-to-end (55 comprobaciones)

`tests/e2e.sh` recorre por HTTP, contra el servidor levantado, lo que hacen el operador y el
administrador en la app: sesión, CORS, escaneo y ubicación, conteo completo, foto de
evidencia, reportes, aprobaciones, CRUD de bodegas, productos y usuarios, programación de
conteos y cierre de sesión. Necesita `curl` y `jq`.

```bash
bash tests/e2e.sh                          # contra http://localhost:8000
bash tests/e2e.sh http://192.168.1.20:8000
```

> Empieza con `POST /restablecer`: deja la base con los datos de ejemplo.

## 8. Despliegue en Render

`../render.yaml` describe el servicio (Docker, carpeta `backend/`) y su base PostgreSQL.
Render pasa `DB_URL` desde la base. `APP_KEY` se genera en el arranque si no la defines (la API
no guarda nada cifrado, así que no importa que cambie); si prefieres fijarla, usa
`php artisan key:generate --show`. La comprobación de salud usa `GET /salud`.

## 9. Pendientes conocidos

- **Solo con conexión.** Las pantallas del negocio necesitan ver el servidor. El modo sin
  conexión quedó fuera (la práctica «Solicitudes sin conexión» sigue guardando en el
  teléfono y no depende del backend).
- **La sesión no se recuerda.** El token vive en memoria en la app: al cerrarla hay que volver
  a entrar. Guardarlo pide `expo-secure-store`.
- **Sin HTTPS en local.** Pensado para la red de desarrollo. En Render el HTTPS lo pone la
  plataforma.
- **Las fotos se guardan en el disco del servidor**, no en un almacenamiento aparte (en Render
  sin disco persistente se pierden al redesplegar).
- **Fotos huérfanas.** La evidencia se sube antes de crear el reporte (`POST /reportes/foto` y
  luego `POST /reportes`). Si una regla rechaza el reporte, el archivo ya subido queda sin dueño.
  No molesta a nadie, pero conviene una limpieza periódica si se usa en serio.
