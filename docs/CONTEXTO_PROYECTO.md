# Inventrex — Contexto del proyecto

**Inventrex** es una aplicación móvil híbrida para gestionar inventarios de bodega, desarrollada con React Native y Expo para la asignatura *Aplicaciones Móviles Híbridas* (ULEAM, Facultad de Ciencias de la Vida y Tecnología), con el Ing. Jr Zamora como docente.

Este documento explica para qué sirve la app, cómo está organizada, cómo fluye la navegación y qué hace cada pantalla por dentro. Las reglas de negocio en detalle están en [`LOGICA_DE_NEGOCIO.md`](./LOGICA_DE_NEGOCIO.md).

---

## 1. Finalidad

La app es para el personal que hace conteos físicos de inventario en bodegas y para quien los supervisa. En un conteo hay tres cosas que normalmente se pierden en papel: el tiempo para terminar, las diferencias entre lo que hay y lo que dice el sistema (discrepancias) y los productos dañados o vencidos. Inventrex reúne todo eso en el teléfono.

Hay **dos roles**:

- **Operador:** ve su conteo del día, cuenta productos (con el escáner si quiere), asigna ubicaciones, reporta defectos con foto y consulta el estado de las revisiones.
- **Administrador:** programa conteos, revisa y aprueba los ajustes (o pide un reconteo), aprueba o rechaza reportes y mantiene el catálogo, los usuarios y las bodegas.

Hoy es un **prototipo completo de frontend con datos locales**: todo funciona de punta a punta y se guarda en una base SQLite dentro del teléfono. No hay servidor: lo que hace un usuario no se ve desde otro teléfono (ver sección 11).

---

## 2. Tecnologías

| Tecnología | Versión | Para qué se usa |
|---|---|---|
| Expo | ~57.0 | Entorno de desarrollo, ejecución y empaquetado |
| React Native | 0.86.3 | Componentes nativos |
| React | 19.2.3 | Componentes funcionales y Hooks |
| expo-sqlite | ~57.0 | Base de datos local (`solicitudes.db`) |
| expo-camera | ~57.0 | Leer códigos de barras (EAN-13, QR, Code 128) en el Escáner |
| expo-image-picker | ~57.0 | Tomar fotos o elegirlas de la galería (reportes) |
| expo-location | ~57.0 | Ubicación GPS del reporte |
| expo-sensors | ~57.0 | Acelerómetro (detector de movimiento) |
| expo-notifications, expo-device, expo-constants, expo-dev-client | ~57.0 | Práctica de avisos push y app de desarrollo |
| react-native-web | ^0.21 | Abrir la app en el navegador (`npm run web`) |

El lenguaje es JavaScript con JSX. No se usa TypeScript ni librerías de navegación: la pila de pantallas es propia (sección 5).

---

## 3. Estructura de carpetas

```
inventrex/
├── index.js                  Punto de entrada: registra App en Expo
├── App.js                    Raíz: abre la base, muestra Login o la pila de pantallas y el menú
├── app.json · eas.json       Configuración de Expo y de los builds
├── metro.config.js           Habilita SQLite en la versión web
├── package.json              Dependencias y scripts (incluye `npm test`)
├── docs/                     Documentación
├── assets/                   Íconos y splash
└── src/
    ├── theme.js              Paleta y estilos de vidrio
    ├── context/
    │   ├── AppContext.jsx    Sesión, pila de pantallas, alertas, avisos y sincronización
    │   └── SolicitudesContext.jsx   Práctica «Solicitudes sin conexión»
    ├── data/
    │   ├── esquema.js        Tablas, versión y restablecer
    │   ├── seed.js           Datos de ejemplo (se calculan desde la hora actual)
    │   ├── baseLocal.js      Abre solicitudes.db con expo-sqlite
    │   ├── repo.js           Todas las consultas y comandos
    │   └── repo.test.js      Pruebas contra SQLite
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

Ojo con los nombres: `solicitudScreen.jsx` contiene **Inventarios** y `perfilScreen.jsx` contiene **Gestión**. Vienen de una versión anterior y no se renombraron.

---

## 4. Cómo arranca la app

```
index.js ─▶ App.js
             └─ SolicitudesProvider ─▶ AppProvider ─▶ Raiz
                                                        ├─ sin base lista:   «Abriendo la base de datos…» (o el error si falla)
                                                        ├─ sin usuario:      Login
                                                        └─ con usuario:      pila de pantallas + menú inferior
```

1. `AppProvider` abre `solicitudes.db`, crea las tablas con los datos de ejemplo la primera vez y **cierra los conteos que vencieron** mientras la app estaba cerrada (RN-64).
2. Con la base lista, `Raiz` muestra el Login o la pila de pantallas del rol.
3. El estado que comparten todas las pantallas (`db`, `usuario`, `pila`, `version`, alertas y avisos) vive en `AppContext.jsx`.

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

Los datos se leen con `useDatos(consulta)`: la pantalla vuelve a consultar sola cuando algo cambia (`version`). Los cronómetros usan `useAhora` y `useRestante`.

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

Todo se guarda en SQLite (`solicitudes.db`), con una sola conexión para toda la app.

| Archivo | Responsabilidad |
|---|---|
| `esquema.js` | Define las tablas y la versión (`PRAGMA user_version`). Si la versión es menor, borra y vuelve a sembrar los datos del negocio |
| `seed.js` | Datos de ejemplo: usuarios, 4 bodegas, 54 productos, 6 conteos y 2 reportes. Las fechas salen de «ahora», así la demo siempre tiene un conteo en curso |
| `repo.js` | Consultas y comandos. Cada comando devuelve `{ ok: true }` o `{ ok: false, titulo, mensaje }` con el texto exacto de la alerta |
| `inventario.js` | Reglas puras sin base de datos |

Las escrituras van en cola, de una en una, y las que tocan varias tablas van en una transacción. Las reglas se prueban con `npm test` (17 pruebas: las puras y las de SQLite en memoria con `node:sqlite`).

Todas las pantallas leen de la misma base, por eso un cambio se ve en todas: un conteo finalizado aparece en el Panel, un reporte aprobado baja el stock del catálogo y una ubicación asignada pinta el mapa.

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

```bash
npm install
npx expo start -c        # Expo Go o app de desarrollo
npm run web              # navegador (SQLite funciona gracias a metro.config.js)
npm test                 # reglas y base de datos
```

Cuentas de ejemplo:

| Rol | Correo | Contraseña |
|---|---|---|
| Operador | `estudiante@uleam.edu.ec` | `123456` |
| Administrador | `admin@uleam.edu.ec` | `admin123` |

Más cuentas de operador están en `seed.js`. Para volver al estado inicial: *Más → Restablecer datos de ejemplo* (administrador).

Notas:

- La cámara, la ubicación y el acelerómetro se prueban en un teléfono físico. En el navegador el escáner queda con la entrada manual y el acelerómetro no está disponible.
- `expo-camera` es una dependencia nueva: la app de desarrollo (APK de EAS) hay que generarla otra vez para que traiga el módulo. Sin él, el Escáner sigue funcionando con *Ingresar código*.
- En el navegador, `Alert.alert` no muestra nada; por eso la app usa sus propias alertas.

---

## 11. Estado actual y pendientes

| Elemento | Situación |
|---|---|
| Pantallas del operador y del administrador | Funcionando, con datos en SQLite |
| Reglas de negocio `RN-01` a `RN-66` | Implementadas, con pruebas para las que tocan datos y horarios |
| Escáner con cámara, GPS y acelerómetro | Escritos; falta probarlos en un teléfono |
| Servidor y sincronización entre teléfonos | No existe: cada teléfono tiene su propia base |
| Contraseñas | Se guardan en texto plano (límite del prototipo) |
| *Más información* en Inicio | Tarjeta sin acción: la guía no la define |
| `CreateProfile.jsx` | No conectada y con errores |
| Nombres de archivo que no coinciden con la pantalla | `solicitudScreen` → Inventarios, `perfilScreen` → Gestión |

El detalle de los límites está en `LOGICA_DE_NEGOCIO.md` (sección 11.2) y la auditoría de huecos que dio origen a las reglas `RN-46` a `RN-66`, en la sección 9.

Siguientes pasos naturales: un backend con autenticación (contraseñas cifradas y datos compartidos), probar el escáner en un teléfono y migrar la navegación a React Navigation si hacen falta transiciones.
