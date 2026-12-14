# Inventrex — Contexto del proyecto

**Inventrex** es una aplicación móvil híbrida para gestionar inventarios de bodega, desarrollada con React Native y Expo para la asignatura *Aplicaciones Móviles Híbridas* (ULEAM, Facultad de Ciencias de la Vida y Tecnología), con el Ing. Jr Zamora como docente.

Este documento explica para qué sirve la app, cómo está organizada, cómo fluye la navegación y qué hace cada pantalla por dentro. Las reglas de negocio en detalle están en [`LOGICA_DE_NEGOCIO.md`](./LOGICA_DE_NEGOCIO.md).

---

## 1. Finalidad

La app es para el personal que hace conteos físicos de inventario en bodegas y para quien los supervisa. En un conteo hay tres cosas que normalmente se pierden en papel: el tiempo para terminar, las diferencias entre lo que hay y lo que dice el sistema (discrepancias) y los productos dañados o vencidos. Inventrex reúne todo eso en el teléfono.

Hay **dos roles**:

- **Operador:** ve su conteo del día, cuenta productos (con el escáner si quiere), asigna ubicaciones, reporta defectos con foto y consulta el estado de las revisiones.
- **Administrador:** programa conteos, revisa y aprueba los ajustes (o pide un reconteo), aprueba o rechaza reportes y mantiene el catálogo, los usuarios y las bodegas.

La app tiene **dos partes**: las pantallas en React Native y un **backend en Laravel** (PHP + PostgreSQL) que guarda los datos y decide las reglas. Como los datos están en el servidor, lo que hace un usuario **sí se ve desde otro teléfono**. El backend está en [`../backend/`](../backend/README.md).

---

## 2. Tecnologías

| Tecnología | Versión | Para qué se usa |
|---|---|---|
| Expo | ~57.0 | Entorno de desarrollo, ejecución y empaquetado |
| React Native | 0.86.3 | Componentes nativos |
| React | 19.2.3 | Componentes funcionales y Hooks |
| expo-sqlite | ~57.0 | Base local, solo para la práctica «Solicitudes sin conexión» |
| expo-camera | ~57.0 | Leer códigos de barras (EAN-13, QR, Code 128) en el Escáner |
| expo-image-picker | ~57.0 | Tomar fotos o elegirlas de la galería (reportes) |
| expo-location | ~57.0 | Ubicación GPS del reporte |
| expo-sensors | ~57.0 | Acelerómetro (detector de movimiento) |
| expo-notifications, expo-device, expo-constants, expo-dev-client | ~57.0 | Práctica de avisos push y app de desarrollo |
| react-native-web | ^0.21 | Abrir la app en el navegador (`npm run web`) |

Del lado del servidor (`backend/`):

| Tecnología | Para qué se usa |
|---|---|
| PHP 8.3 con Laravel 12 | La API REST: rutas, Form Requests para validar, middlewares de sesión y rol |
| PostgreSQL 16 | Los datos del negocio, con migraciones de Laravel |
| Eloquent y el Query Builder (`DB`) | Los modelos y las consultas |
| bcrypt y Laravel Sanctum | Contraseñas con hash y sesión con token que vence y se revoca |
| Docker Compose | Levantar base y API con un comando |
| PHPUnit | Las 51 pruebas del servidor, más `tests/e2e.sh` (55 comprobaciones end-to-end) |

El lenguaje de la app es JavaScript con JSX. No se usa TypeScript ni librerías de navegación: la pila de pantallas es propia (sección 5).

---

## 3. Estructura de carpetas

El proyecto tiene **dos mitades independientes**, cada una con sus dependencias y sus pruebas:

```
inventrex/
├── docs/                     Documentación de todo el sistema (esta carpeta)
├── backend/                  El servidor en Laravel (ver backend/README.md)
├── practica-api-laravel/     Práctica aparte: API en Laravel + su propia app de Expo
└── frontend/                 La app de Expo
    ├── index.js              Punto de entrada: registra App en Expo
    ├── App.js                Raíz: muestra Login o la pila de pantallas y el menú
    ├── app.json · eas.json   Configuración de Expo y de los builds
    ├── metro.config.js       Habilita SQLite en la versión web
    ├── package.json          Dependencias y scripts (incluye `npm test`)
    ├── assets/               Íconos y splash
    ├── informe/              Informe de pruebas de «Solicitudes sin conexión» y sus pruebas
    ├── entregable/ · taller/ · Claude outputs/   Entregables de las prácticas
    └── src/
        ├── theme.js          Paleta y estilos de vidrio
        ├── context/
        │   ├── AppContext.jsx    Sesión, pila de pantallas, alertas, avisos y sincronización
        │   └── SolicitudesContext.jsx   Práctica «Solicitudes sin conexión»
        ├── data/
        │   ├── api.js            Cliente HTTP: URL del servidor, token y manejo de errores
        │   ├── repo.js           Todas las consultas y comandos, contra el backend
        │   ├── baseLocal.js      Abre solicitudes.db (solo la tabla de la práctica)
        │   └── esquema.js · seed.js · repo.test.js   Capa local del prototipo anterior (ya no se usa)
        ├── logica/
        │   ├── inventario.js     Reglas puras (cálculos, horarios, ubicaciones, mapa)
        │   └── inventario.test.js
        ├── components/
        │   ├── ui.jsx            Piezas de interfaz (botones, tarjetas, hojas, alertas…)
        │   ├── menuInferior.jsx · fondo.jsx · titulo.jsx
        │   └── StockProveedor.jsx · FormularioSolicitud.jsx · ListaSolicitudes.jsx   (prácticas)
        └── screens/
            ├── loginScreen.jsx · inicioScreen.jsx · solicitudScreen.jsx (Inventarios)
            ├── conteoScreen.jsx · escanerScreen.jsx · mapaScreen.jsx
            ├── reporteScreen.jsx · perfilScreen.jsx (Gestión)
            ├── admin/            panel · conteos · programar · revision · reportes · productos · usuarios · bodegas
            └── PublicacionesAPI · AutenticacionToken · NotificacionesPush   (prácticas) · CreateProfile (sin conectar)
```

Dentro de este documento, las rutas que empiezan por `src/`, `informe/` o `assets/` son relativas
a `frontend/`; las que empiezan por `backend/` o `docs/`, a la raíz del repositorio.

Ojo con los nombres: `solicitudScreen.jsx` contiene **Inventarios** y `perfilScreen.jsx` contiene **Gestión**. Vienen de una versión anterior y no se renombraron.

---

## 4. Cómo arranca la app

```
index.js ─▶ App.js
             └─ SolicitudesProvider ─▶ AppProvider ─▶ Raiz
                                                        ├─ sin usuario:  Login
                                                        └─ con usuario:  pila de pantallas + menú inferior
```

1. `Raiz` muestra el Login hasta que alguien entra: ya no hay que esperar a que se abra una base en el teléfono.
2. El Login llama a `iniciarSesion`, que pide `POST /auth/login`. El servidor devuelve el usuario y un **token**; `api.js` lo guarda y lo manda en cada petición siguiente.
3. Con la sesión abierta, `AppProvider` pide cada 15 s al servidor **cerrar los conteos que vencieron** (RN-64), ahora con el reloj del servidor y no con el del teléfono.
4. El estado que comparten todas las pantallas (`usuario`, `pila`, `version`, alertas y avisos) vive en `AppContext.jsx`.
5. Si el servidor rechaza el token (expiró o el administrador desactivó la cuenta), la app vuelve al Login con la alerta «Sesión terminada».

---

## 5. Navegación

La app **no usa React Navigation**. `AppContext` guarda una **pila de pantallas** y `App.js` dibuja todas las de la pila; solo se ve la de arriba y las de abajo se quedan montadas pero ocultas (conservan lo que se escribió).

| Función | Qué hace |
|---|---|
| `ir(clave, params)` | Abre una pantalla encima (con su botón ← y sin menú) |
| `volver(retorno)` | Cierra la de arriba; `retorno` le entrega un dato a la de abajo (así el Escáner devuelve el código leído) |
| `pestana(clave)` | Cambia de pestaña: reemplaza toda la pila |

El menú inferior solo aparece en las pestañas y va **dentro** de la pantalla de arriba, así las hojas (que se abren desde abajo) quedan por encima de él. El botón *atrás* de Android hace `volver()` y, desde una pestaña, lleva a la pantalla de inicio del rol.

| Rol | Pestañas |
|---|---|
| Operador | Inicio · Inventario · Reportes · Gestión |
| Administrador | Panel · Conteos · Aprobar · Más |

Los datos se leen con `useDatos(consulta)`: la pantalla vuelve a consultar al servidor sola cuando algo cambia (`version`) y muestra su estado de carga mientras llega la primera respuesta. Los cronómetros usan `useAhora` y `useRestante`.

---

## 6. Pantallas

### 6.1 Operador

| Pantalla | Archivo | Qué hace |
|---|---|---|
| **Login** | `loginScreen.jsx` | Correo y contraseña; el rol del usuario decide a dónde entra |
| **Inicio** | `inicioScreen.jsx` | Contadores de inventarios (seguidos, normales, concretados), quién está a cargo hoy y su ventana horaria, perfil con cierre de sesión y acceso a las prácticas de la materia |
| **Inventarios** | `solicitudScreen.jsx` | Tiempo disponible, botón del conteo (continuar, iniciar o esperar), *Escanear código* y una tarjeta por bodega con su discrepancia |
| **Conteo** | `conteoScreen.jsx` | Buscar o escanear un producto, ingresar lo contado y la observación, resumen en vivo, reportar defecto, finalizar y consultar el stock del proveedor. Muestra el modo ciego y los reconteos |
| **Escáner** | `escanerScreen.jsx` | Lee el código del producto y asigna su ubicación (pasillo, estante y nivel). También sirve para buscar un producto desde el Conteo |
| **Mapa** | `mapaScreen.jsx` | Plano de la bodega con el estado de cada estante |
| **Reportar defecto** | `reporteScreen.jsx` | Formulario con producto, tipo, unidades, descripción, foto y ubicación GPS, y la lista de sus reportes |
| **Gestión** | `perfilScreen.jsx` | Una revisión por bodega con su jefe, observaciones y acceso al mapa |

### 6.2 Administrador (`src/screens/admin/`)

| Pantalla | Archivo | Qué hace |
|---|---|---|
| **Panel** | `panel.jsx` | Conteos en curso y por revisar, reportes por aprobar, discrepancia promedio, bodegas que requieren atención y actividad reciente |
| **Más** | `panel.jsx` | Entradas a Productos, Usuarios, Bodegas y Mapa, cierre de sesión y *Restablecer datos de ejemplo* |
| **Conteos** | `conteos.jsx` | Lista de conteos con filtro por estado |
| **Programar** | `programar.jsx` | Crea, edita o cancela un conteo: bodega, responsable, fecha, horario, alcance y conteo ciego |
| **Revisión** | `revision.jsx` | Compara sistema contra contado; aprueba el ajuste o solicita un reconteo; muestra los reportes de ese conteo |
| **Aprobar** y **Detalle de reporte** | `reportes.jsx` | Filtra reportes (por aprobar, aprobados, rechazados) y los aprueba o rechaza con motivo |
| **Productos** y su formulario | `productos.jsx` | Catálogo con alta, edición, activar y desactivar |
| **Usuarios** y su formulario | `usuarios.jsx` | Alta con contraseña temporal, edición, activar y desactivar |
| **Bodegas** y su formulario | `bodegas.jsx` | Alta y distribución de pasillos, estantes y niveles, con vista previa |

### 6.3 Prácticas de la materia

Se abren desde Inicio y llevan «← Inicio» en lugar del menú: **Consulta externa** (API pública de publicaciones), **Autenticación por token**, **Solicitudes sin conexión** (guardadas en SQLite) y **Avisos** (notificaciones push; solo en la app de desarrollo, no en Expo Go).

El **stock del proveedor** que aparece en el Conteo usa la API de demostración DummyJSON y guarda las solicitudes de reposición en la tabla `solicitudes`. No cambia el stock del sistema.

### 6.4 CreateProfile — `CreateProfile.jsx` (sin conectar)

Prototipo de perfil que no está importado en `App.js`. Tiene errores que impedirían usarlo (falta importar `TextInput`, usa `result.cancelled` y `result.uri`).

---

## 7. Componentes reutilizables

| Componente | Archivo | Uso |
|---|---|---|
| `Pantalla`, `Titulo`, `BotonVolver` | `ui.jsx`, `titulo.jsx` | Estructura de cada pantalla (con o sin menú) y su encabezado |
| `Tarjeta`, `ResumenConteo`, `Insignia`, `Barra`, `Estante` | `ui.jsx` | Contenedores de vidrio, resumen oscuro de un conteo, badges de estado, barras de progreso y estantes del mapa |
| `Boton`, `Chip`, `Chips`, `Segmentado`, `Stepper`, `Interruptor`, `Casilla` | `ui.jsx` | Controles |
| `Campo`, `CampoSelector`, `CampoLectura` | `ui.jsx` | Entradas de texto, selectores y datos de solo lectura |
| `FilaLista`, `EstadoVacio`, `Avatar`, `Divisor`, `Eyebrow` | `ui.jsx` | Listas, estados vacíos, iniciales del usuario y rótulos |
| `Hoja`, `AlertaVista`, `AvisoVista` | `ui.jsx` | Capas flotantes: hoja inferior, alerta o confirmación y aviso breve |
| `MenuInferior` | `menuInferior.jsx` | Barra de navegación del rol |
| `Fondo` | `fondo.jsx` | Manchas de color detrás del vidrio |

Las capas flotantes son vistas normales y no el `Modal` de React Native: así dos capas a la vez (la hoja del escáner y una alerta encima) se ven igual en iOS, Android y web.

---

## 8. Manejo de datos

Los datos del negocio están en **PostgreSQL, en el servidor**. La app los pide por HTTP:

```
pantalla → repo.js → api.js → HTTP → backend (¿token? ¿rol? ¿reglas RN-xx?) → PostgreSQL
                                   ← { ok, titulo, mensaje } ← la misma alerta de siempre
```

| Archivo | Responsabilidad |
|---|---|
| `src/data/api.js` | Lo único que sabe de red: arma la URL del servidor (toma la IP de la PC desde Expo), guarda el token, sube las fotos y convierte los errores en la alerta `{ ok: false, titulo, mensaje }` |
| `src/data/repo.js` | Las consultas y comandos que usan las pantallas. Mismos nombres que antes; cada comando devuelve `{ ok: true }` o `{ ok: false, titulo, mensaje }` |
| `src/logica/inventario.js` | Reglas puras que la app sigue usando para dar formato en pantalla (fechas, porcentajes, el botón de Inventarios) |
| `backend/app/Servicios/` | Las reglas con base de datos: el puerto de lo que antes hacía `repo.js` dentro del celular |
| `backend/app/Logica/Inventario.php` | Las mismas reglas puras, en PHP, para que el servidor valide con ellas |
| `backend/database/migrations/` · `app/Servicios/DatosEjemplo.php` | Las 8 tablas y los datos de ejemplo: usuarios, 4 bodegas, 54 productos, 6 conteos y 2 reportes |

Qué cambió al pasar los datos al servidor:

- **La hora la pone el servidor.** Antes cada teléfono mandaba su `Date.now()`; ahora nadie adelanta su reloj para contar fuera de hora.
- **Nadie manda su propio id.** El usuario sale del token: un operador no puede guardar el conteo de otro (RN-51) ni ver reportes ajenos (RN-58) aunque lo pida.
- **Las contraseñas tienen hash** (bcrypt). Era el límite RN-66 del prototipo.
- **Varios teléfonos a la vez.** Los comandos que leen y luego escriben toman el candado de la fila en PostgreSQL. Antes bastaba una cola porque había un solo celular.
- **Las fotos de los reportes viven en el servidor** y se ven desde cualquier teléfono.

Lo único que sigue en el teléfono es la tabla `solicitudes`, de la práctica «Solicitudes sin conexión»: es la parte que debe funcionar sin internet.

Las reglas se prueban con PHPUnit en `backend/` (51 pruebas, más 55 comprobaciones end-to-end en `tests/e2e.sh`) y con `npm test` en la app (17: las reglas puras y la práctica de solicitudes). Las pruebas de la capa de datos se portaron de `src/data/repo.test.js` a `backend/tests/Feature/ServiciosTest.php`, caso por caso.

Todas las pantallas leen del mismo servidor, por eso un cambio se ve en todas —y ahora también en los demás teléfonos—: un conteo finalizado aparece en el Panel, un reporte aprobado baja el stock del catálogo y una ubicación asignada pinta el mapa.

---

## 9. Sistema visual

La interfaz sigue la regla **60-30-10** con tres colores, blanco, negro y rojo, y un estilo **glassmorphism** (superficies de vidrio translúcido).

| Proporción | Color | Dónde se usa |
|---|---|---|
| 60 % | Blanco (`#ffffff`, fondo `#f4f4f5`) | Fondo de la app, tarjetas de vidrio y campos de texto |
| 30 % | Negro (`#0a0a0a`) y sus grises (`#3f3f46`, `#71717a`, `#e4e4e7`) | Texto, menú inferior, cronómetro, chips seleccionados, botones secundarios y badges *Aprobado* / *Revisado* |
| 10 % | Rojo (`#dc2626`, con `#f87171` y rojo al 10 % como variantes) | Botón de acción principal, opción activa del menú, discrepancias altas y estados *En revisión* / *Pendiente* |

El rojo se reserva para lo que pide acción o atención. La app **no usa emojis ni íconos**: solo texto, flechas (← →), símbolos simples (✕ ✓ + − ▾ •) y las iniciales del usuario.

El efecto de vidrio sale de `src/theme.js` y `src/components/fondo.jsx`. Las tarjetas son blanco semitransparente con un borde blanco de 1 px y una sombra suave; el cronómetro, el resumen de conteo y la tarjeta *Más información* usan una variante oscura. React Native no tiene desenfoque de fondo nativo, así que cada mancha se dibuja con siete círculos concéntricos de baja opacidad.

Los títulos largos se encogen en el teléfono (`adjustsFontSizeToFit`); en la versión web se cortan con puntos suspensivos.

---

## 10. Cómo ejecutar

Hacen falta **dos cosas a la vez**: el servidor y la app.

```bash
# 1) el backend (necesita Docker), desde la raíz del repositorio
cd backend
docker compose up -d
curl http://localhost:8000/salud     # debe responder {"ok":true,...}

# 2) la app, en otra terminal
cd frontend
npm install
npx expo start -c        # Expo Go o app de desarrollo
npm run web              # navegador

# pruebas (cada mitad tiene las suyas)
cd frontend && npm test                      # reglas puras y práctica de solicitudes (17)
cd backend && docker compose run --rm pruebas  # reglas del negocio y API (51, PHPUnit)
cd backend && bash tests/e2e.sh               # recorrido end-to-end contra el servidor (55)
```

La app toma la IP de la PC desde Expo, así que no hace falta configurar la URL del servidor.
Si usas `expo start --tunnel` o quieres apuntar a otra máquina, pon `EXPO_PUBLIC_API_URL` en
un `.env`. Las instrucciones completas del servidor están en
[`../backend/README.md`](../backend/README.md).

Cuentas de ejemplo:

| Rol | Correo | Contraseña |
|---|---|---|
| Operador | `estudiante@uleam.edu.ec` | `123456` |
| Administrador | `admin@uleam.edu.ec` | `admin123` |

Más cuentas de operador están en `backend/app/Servicios/DatosEjemplo.php`. Para volver al estado inicial: *Más → Restablecer datos de ejemplo* (administrador), que vuelve a sembrar la base del servidor.

Notas:

- La cámara, la ubicación y el acelerómetro se prueban en un teléfono físico. En el navegador el escáner queda con la entrada manual y el acelerómetro no está disponible.
- `expo-camera` es una dependencia nueva: la app de desarrollo (APK de EAS) hay que generarla otra vez para que traiga el módulo. Sin él, el Escáner sigue funcionando con *Ingresar código*.
- En el navegador, `Alert.alert` no muestra nada; por eso la app usa sus propias alertas.
- El celular y la PC tienen que estar en la **misma red Wi-Fi**. Si el firewall pregunta, permite el acceso en redes privadas. Cuando el servidor no se alcanza, la app muestra «Sin conexión con el servidor» con la URL que intentó.

---

## 11. Estado actual y pendientes

| Elemento | Situación |
|---|---|
| Pantallas del operador y del administrador | Funcionando, contra el backend |
| Reglas de negocio `RN-01` a `RN-66` | Implementadas en el servidor, con 51 pruebas |
| Servidor y datos compartidos entre teléfonos | **Hecho:** Laravel + PostgreSQL en `backend/` |
| Contraseñas | **Hecho:** hash de bcrypt y sesión con token de Sanctum (cierra el límite RN-66) |
| Escáner con cámara, GPS y acelerómetro | Escritos; falta probarlos en un teléfono |
| Modo sin conexión para las pantallas del negocio | Fuera de alcance: necesitan ver el servidor |
| Recordar la sesión al cerrar la app | Pendiente: el token vive en memoria (pide `expo-secure-store`) |
| HTTPS y despliegue fuera de la red local | Pendiente: hoy es HTTP en la Wi-Fi de la PC |
| `src/data/esquema.js`, `seed.js`, `repo.test.js` | Capa local del prototipo anterior. Ya no se usan; se conservan como referencia del informe |
| *Más información* en Inicio | Tarjeta sin acción: la guía no la define |
| `CreateProfile.jsx` | No conectada y con errores |
| Nombres de archivo que no coinciden con la pantalla | `solicitudScreen` → Inventarios, `perfilScreen` → Gestión |

El detalle de los límites está en `LOGICA_DE_NEGOCIO.md` (sección 11.2), la auditoría de huecos que dio origen a las reglas `RN-46` a `RN-66` en la sección 9, y los pendientes del servidor en `../backend/README.md` (sección 8).

Siguientes pasos naturales: probar el escáner, el GPS y el acelerómetro en un teléfono físico; guardar el token con `expo-secure-store` para no volver a entrar en cada arranque; y migrar la navegación a React Navigation si hacen falta transiciones.
