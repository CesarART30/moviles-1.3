# Inventrex — Guía de lógica de negocio

Esta guía explica **qué reglas sigue Inventrex, por qué existen y cómo funcionan en el código**. Sirve para entender el sistema antes de tocarlo, para presentarlo y para revisar que una pantalla nueva respete las reglas.

**Cómo leerla**

- Cada regla tiene un identificador (`RN-01`, `RN-02`, …) que se cita en el código, en las pruebas y en toda la documentación.
- Cada regla indica su estado:
  - **Implementada**: funciona hoy y tiene prueba o se comprobó en pantalla.
  - **Parcial**: existe, pero no influye en el resto del sistema.
  - **Límite conocido**: se decidió dejarla así en el prototipo (sección 11.2).
- Describe el código de este repositorio al 10 de diciembre de 2026.

---

## 1. Para qué sirve

Inventrex apoya el **control de inventario físico en bodegas**. En un conteo hay que comparar lo que existe con lo que dice el sistema, registrar las diferencias, documentar los productos dañados y cerrar todo dentro de un horario.

| Necesidad | Cómo la atiende | Estado |
|---|---|---|
| Saber qué bodegas tienen diferencias y cuánto tiempo queda | Inventarios y Panel: discrepancia por bodega con semáforo y cronómetro | Implementada |
| Contar productos y calcular faltantes y sobrantes | Conteo del operador, con conteo ciego y reconteo | Implementada |
| Ubicar productos dentro de la bodega | Escáner de códigos y Mapa de bodega | Implementada |
| Documentar productos defectuosos con evidencia | Reportar defecto: foto obligatoria, unidades, ubicación GPS | Implementada |
| Supervisar las revisiones de cada bodega | Gestión (operador) y Revisión (administrador) | Implementada |
| Controlar el proceso desde la administración | Rol administrador: programar, revisar, aprobar y administrar catálogo, usuarios y bodegas | Implementada |

El indicador central es la **discrepancia**: el porcentaje de diferencia entre lo contado y lo registrado. Todas las alertas visuales se basan en ella (sección 6).

---

## 2. Actores y permisos

| Actor | Descripción |
|---|---|
| **Operador** | Personal de bodega: cuenta, escanea, reporta defectos y consulta revisiones. Pertenece a una bodega |
| **Administrador** | Programa conteos, aprueba ajustes y reportes, y administra productos, usuarios y bodegas. No pertenece a una bodega |
| **Jefe de bodega** | No es un rol: es el operador que el administrador marca como jefe de una bodega. Aparece en Gestión |

| Acción | Operador | Administrador |
|---|---|---|
| Iniciar y cerrar sesión | Sí | Sí |
| Ver Inicio, Inventarios y Gestión | Sí | — |
| Ver el mapa de bodega | Sí | Sí (desde el Panel y *Más*) |
| Contar productos y finalizar su conteo | Sí (solo el suyo) | No |
| Escanear y asignar ubicaciones | Sí (productos de su bodega) | No |
| Crear reportes de defecto | Sí | No |
| Programar, editar y cancelar conteos | No | Sí |
| Aprobar un ajuste o pedir reconteo | No | Sí |
| Aprobar o rechazar reportes | No | Sí |
| Administrar productos, usuarios y bodegas | No | Sí |

---

## 3. Datos

### 3.1 Entidades y tablas

Todo vive en PostgreSQL, en el servidor, y se define en `backend/app/esquema.py`. La única tabla
que sigue en el teléfono es `solicitudes`, de la práctica sin conexión (`src/data/baseLocal.js`).

| Entidad | Tabla | Qué guarda |
|---|---|---|
| **Usuario** | `usuarios` | nombre, correo, contraseña, rol, bodega, activo |
| **Bodega** | `bodegas` | nombre, categoría, jefe, pasillos, estantes y niveles |
| **Producto** | `productos` | código `PRD-0NN`, código de barras EAN-13, nombre, categoría, bodega, ubicación, stock, mínimo, activo |
| **Ubicación interna** | — | No tiene tabla: la bodega dice cuántos pasillos, estantes y niveles tiene y el producto guarda su código (`P2-E03-N1`) |
| **Asignación** | `asignaciones` | Historial de cambios de ubicación: de dónde, a dónde, quién y cuándo |
| **Conteo** | `conteos` | bodega, responsable, ventana (inicio y fin), alcance, ciego, estado, cómo se cerró, reconteo, aprobación |
| **Línea de conteo** | `lineas` | producto, cantidad del sistema, contada, valor previo, observación, si quedó en 0 automáticamente |
| **Reporte de defecto** | `reportes` | producto, tipo, unidades, descripción, foto, latitud y longitud, conteo de origen, estado, motivo, quién decidió |
| **Actividad** | `actividad` | Texto y hora de cada evento; alimenta la actividad reciente del Panel |

La tabla `solicitudes` es de otra práctica de la materia: comparte la conexión, pero el botón de restablecer datos no la toca.

### 3.2 Relaciones

```
Bodega 1 ──── N Producto ──── 0..1 Ubicación interna (P-E-N)
Bodega 1 ──── N Conteo ──── N Línea de conteo ──── 1 Producto
Operador 1 ──── N Conteo (responsable)
Producto 1 ──── N Reporte de defecto ──── 0..1 Conteo (de dónde se reportó)
Usuario 1 ──── N Reporte (quién reportó / quién decidió)
Producto 1 ──── N Asignación (historial de ubicaciones)
```

---

## 4. Cómo funciona en el código

### 4.1 Capas

```
index.js ──▶ App.js ──▶ AppProvider (context/AppContext.jsx)
                          ├─ db          conexión SQLite
                          ├─ usuario     sesión (null = pantalla de Login)
                          ├─ pila        pantallas apiladas; se ve la de arriba
                          ├─ version     sube con cada cambio: las pantallas vuelven a consultar
                          └─ alertas, avisos y sincronizar()

pantallas ──▶ data/repo.js (consultas y comandos SQL) ──▶ logica/inventario.js (reglas puras)
                              └─ data/esquema.js · seed.js · baseLocal.js
```

Cómo se reparten el trabajo:

1. **Las reglas puras** (cálculos, validaciones de horario, formato de ubicaciones) están en `logica/inventario.js`, sin base de datos ni pantallas, para probarlas con `node --test`.
2. **Los comandos** (todo lo que escribe) están en `data/repo.js`. Cada uno devuelve `{ ok: true }` o `{ ok: false, titulo, mensaje }` con el texto exacto de la alerta. La pantalla solo lo muestra (`hacer`), así cada regla vive en un solo lugar.
3. **Las escrituras van en cola**, una a la vez, y las que tocan varias tablas van en una transacción: o se guarda todo o nada.
4. **Las pantallas leen con `useDatos(consulta)`** y se actualizan solas cuando `version` cambia.
5. **El tiempo** lo llevan `useAhora` y `useRestante`. `sincronizar` cierra los conteos vencidos al abrir la app, cada 15 segundos y cuando un cronómetro llega a cero (RN-64).
6. **La navegación es propia** (`ir`, `volver`, `pestana`): una pila de pantallas. El menú inferior solo aparece en las pestañas y va dentro de la pantalla de arriba, para que las hojas queden por encima.

### 4.2 Dónde agregar una regla nueva

| Si la regla… | Va en… |
|---|---|
| Es un cálculo o una validación sin base de datos | `logica/inventario.js` + una prueba en `inventario.test.js` |
| Lee o escribe datos | Una función de `data/repo.js` que devuelva `falla(título, mensaje)` + una prueba en `repo.test.js` |
| Cambia las tablas | `data/esquema.js` (subir `VERSION` borra y vuelve a sembrar los datos del negocio) |
| Es una pantalla nueva | `PANTALLAS` en `App.js` y, si va en el menú, `PESTANAS` en `AppContext.jsx` |
| Es un color o un estilo | `src/theme.js` y `components/ui.jsx` |

---

## 5. Procesos

### 5.1 Sesión

**Archivos:** `loginScreen.jsx` y `iniciarSesion` en `repo.js`.

1. Si falta el correo o la contraseña (los espacios no cuentan): *Datos incompletos* (RN-01).
2. Si no coinciden con un usuario: *Credenciales incorrectas* (RN-02).
3. Si el usuario está desactivado: *Usuario inactivo* (RN-04).
4. Si todo está bien, el rol decide la pantalla: operador → Inicio, administrador → Panel (RN-03, RN-06).

El operador cierra sesión desde el avatar de Inicio; el administrador, desde *Más*. En los dos casos hay una confirmación y se limpia la pila de pantallas (RN-05).

### 5.2 Navegación

- Operador: Inicio · Inventario · Reportes · Gestión. Administrador: Panel · Conteos · Aprobar · Más (RN-07).
- Las demás pantallas se abren encima con un botón ← y sin menú. El botón *atrás* de Android vuelve a la pantalla anterior y, desde una pestaña, a la de inicio.

### 5.3 Inicio (operador)

- Tres contadores sobre **todas las bodegas** (RN-60): *Inventarios seguidos* (En curso + Por revisar), *normales* (Programados) y *concretados* (Revisados).
- *A cargo hoy* y *Ventana Horaria* salen del conteo de hoy del operador. Sin conteo hoy aparece «—».
- *Más información* todavía no tiene acción (la guía no la define).
- «Prácticas de la materia» abre las pantallas de las otras prácticas.

### 5.4 Inventarios (operador)

- **Tiempo disponible:** lo que falta para la hora de fin del conteo activo, con una barra sobre la duración de esa ventana (RN-09).
- **Botón principal** (RN-49): *Continuar conteo* si tiene uno en curso con tiempo; *Iniciar conteo de hoy* si ya llegó la hora; *Tu conteo de hoy empieza a las …* si todavía falta (deshabilitado); *No tienes conteos programados hoy*.
- *Escanear código* abre el Escáner para asignar ubicaciones.
- Una tarjeta por bodega con su conteo más reciente que ya empezó: discrepancia con semáforo (RN-08), productos contados y categoría. Si el conteo es ciego y sigue en curso, muestra «—» y *conteo ciego* (RN-52).

### 5.5 Conteo (operador)

```
Iniciar ─▶ elegir producto (lista, búsqueda o escáner) ─▶ cantidad contada ─▶ Guardar ─▶ siguiente
                                                                  │
                                       ¿diferencia de 20 % o más? ── sí ──▶ observación obligatoria
                                                                  │
   Finalizar ─▶ ¿quedan sin contar? ── sí ──▶ aviso: se registran con 0 ─▶ Por revisar
```

- Al iniciar, el stock «en sistema» se toma en ese momento (RN-47).
- Solo el responsable cuenta y solo mientras hay tiempo (RN-51). Los demás ven el conteo en lectura.
- Recontar un producto reemplaza el valor anterior (RN-24).
- En un conteo **ciego** no se ve el stock, ni la diferencia, ni se pide observación (RN-52).
- Un producto de otra bodega o fuera del conteo no se puede contar: *Producto fuera del conteo*.
- *Reportar defecto* abre el formulario con el producto y el conteo ya elegidos (RN-57).
- La tarjeta oscura resume discrepancia, faltantes, sobrantes y productos contados.
- *Consultar stock del proveedor* muestra el stock que publica el proveedor (API de demostración) junto al de la bodega y permite guardar una solicitud de reposición de lo que está bajo el mínimo. No cambia el stock del sistema.
- Si se agota el tiempo, el conteo se cierra solo y el operador ve *Tiempo agotado* (RN-26).
- En un **reconteo** solo aparecen los productos marcados por el administrador, con el motivo arriba; los demás conservan lo contado (RN-55).

### 5.6 Escáner y ubicaciones

**Archivo:** `escanerScreen.jsx`. Tiene dos modos: *asignar* (desde Inventarios) y *buscar* (desde el Conteo).

1. Se lee el EAN-13 con la cámara o con *Ingresar código*. Si no hay permiso o el módulo de cámara no está instalado, queda la entrada manual.
2. Se valida el producto (RN-28): *Código no registrado*, *Producto de otra bodega* o *Producto inactivo*.
3. En modo asignar se abre una hoja con el producto, su ubicación actual y las opciones de pasillo, estante y nivel de **esa bodega** (RN-29), o se escanea la etiqueta del estante.
4. *Asignar ubicación* guarda el cambio, lo anota en el historial y en la actividad (RN-30). Si no cambia nada: *Sin cambios*.
5. Al pie quedan las últimas 3 asignaciones del operador.

### 5.7 Mapa de bodega

- Un plano de pasillos y estantes. Cada estante toma el **peor estado de sus productos**: crítica > media > sin contar > sin novedad > vacío (RN-31). Un producto con un reporte *En revisión* cuenta como crítico.
- Al tocar un estante se ven sus productos, el nivel y el último conteo.
- El operador no ve lo contado en un conteo ciego que sigue en curso (RN-52).
- El operador lo abre desde Gestión («Ver todas las bodegas», «Ver ubicación en mapa →»). El administrador, desde el Panel (bodegas que requieren atención) y desde *Más → Mapa de bodegas*.

### 5.8 Reportar defecto (operador)

```
Producto ─▶ Tipo ─▶ Unidades ─▶ Descripción ─▶ Foto ─▶ (opcional: ubicación GPS) ─▶ Enviar
                                                                                       │
   ¿completo? ─ no ─▶ "Campos incompletos."   ¿foto? ─ no ─▶ "Falta la evidencia."     │
   ¿unidades entre 1 y el stock? ─ no ─▶ "Unidades de más" / "Sin stock"                │
                                                                                       ▼
                                       REP-00N · En revisión · queda en SQLite · "Reporte enviado."
```

| Paso | Regla |
|---|---|
| Producto, tipo (Dañado, Vencido, Incompleto, Otro) y descripción | Obligatorios; los espacios no cuentan (RN-10) |
| Foto | Obligatoria; cámara o galería con permiso previo, recorte 4:3 y calidad 0,8 (RN-11, RN-12) |
| Unidades afectadas | Mínimo 1 y máximo el stock del sistema (RN-38). En conteo ciego no se conoce el stock: el tope se valida al aprobar (RN-52) |
| Ubicación GPS | Opcional. Si se consultó, el reporte guarda latitud y longitud (RN-17, RN-59) |
| Detector de movimiento | Solo informativo (RN-18) |
| Origen | Si viene de un conteo, queda ligado a él (RN-57) |
| Lista | El operador ve solo sus reportes, del más reciente al más antiguo, con su estado y el motivo si fue rechazado (RN-14, RN-15, RN-58) |

### 5.9 Gestión (operador)

- Una revisión por bodega: su conteo más reciente que ya empezó (RN-61).
- Badge **Revisado** solo si el conteo está *Revisado*; cualquier otro estado se ve como **Pendiente** (RN-19).
- Jefe de bodega («Sin asignar» si no hay) y observaciones calculadas con el conteo.

### 5.10 Administrador

| Pantalla | Qué hace | Reglas |
|---|---|---|
| **Panel** | Conteos en curso, por revisar y reportes por aprobar; discrepancia promedio; bodegas que requieren atención (10 % o más, abren su mapa); actividad reciente | RN-62 |
| **Conteos** | Lista con filtro por estado; abre la Revisión o el formulario de programar | RN-48 |
| **Programar conteo** | Bodega, responsable (operador activo de esa bodega), fecha, horario, alcance (toda la bodega, categoría o productos) y conteo ciego. Muestra «Se contarán N productos en N estantes · N h». Se puede editar o cancelar mientras siga *Programado* | RN-32 a RN-35, RN-46 a RN-48 |
| **Revisión** | Productos con sistema, contado y diferencia; observaciones; reportes de ese conteo. *Aprobar ajuste* o *Solicitar reconteo* (productos + motivo) | RN-36, RN-37, RN-53 a RN-55 |
| **Aprobar** | Reportes por filtro (Por aprobar, Aprobados, Rechazados) y detalle con foto y ubicación. Aprobar da de baja las unidades; rechazar pide motivo | RN-39, RN-40, RN-56 |
| **Más** | Entradas a Productos, Usuarios, Bodegas y Mapa de bodegas con sus totales, cierre de sesión y *Restablecer datos de ejemplo* | RN-05 |
| **Productos** | Catálogo con búsqueda y filtro por bodega; alta, edición, activar y desactivar | RN-41 a RN-43, RN-63 |
| **Usuarios** | Alta con contraseña temporal, edición, activar y desactivar | RN-44, RN-50, RN-65 |
| **Bodegas** | Alta y configuración de pasillos, estantes y niveles con vista previa | RN-45 |

---

## 6. Cálculos y fórmulas

**Diferencia y discrepancia de un producto** (RN-21)

```
diferencia = contado − sistema          (< 0 faltante · = 0 cuadra · > 0 sobrante)
discrepancia = abs(diferencia) / sistema × 100     (si sistema = 0 y contado > 0 → 100 %)
```

**Discrepancia de un conteo o de una bodega** (RN-22): solo con los productos contados.

```
discrepancia = Σ abs(diferencias) / Σ sistema × 100
```

**Ejemplo (Bodega A, conteo de 5 productos):**

| Producto | Sistema | Contado | Diferencia |
|---|---|---|---|
| Monitor LED 24" | 40 | 34 | −6 |
| Teclado USB | 60 | 60 | 0 |
| Mouse inalámbrico | 50 | 38 | −12 |
| Cable HDMI 2 m | 30 | 39 | +9 |
| Audífonos Bluetooth | 20 | sin contar | — |

- **Parcial:** (6 + 0 + 12 + 9) / (40 + 60 + 50 + 30) = 27 / 180 = **15 %** → revisar.
- **Al finalizar sin contar los audífonos** (pasan a 0, RN-25): (27 + 20) / (180 + 20) = 47 / 200 = **23,5 %** → crítica.

**Semáforo** (RN-08)

| Discrepancia | Color | Significado |
|---|---|---|
| Menos de 10 % | Negro | Aceptable |
| De 10 % a 19 % | Rojo claro | Revisar |
| 20 % o más | Rojo | Crítica |

**Tiempo disponible** (RN-09)

```
porcentaje = tiempo que falta / duración de la ventana × 100
Ventana 8:00–14:00 (6 h) a las 11:45 → quedan 2 h 15 min → 135 / 360 = 37,5 %
```

**Ventana de un reconteo** (RN-55)

```
desde = ahora          hasta = ahora + mínimo(8 h, duración de la ventana original)
```

**Estado de un producto en el mapa** (RN-31): con un reporte *En revisión* → crítica; sin conteo o sin contar → sin contar; 20 % o más → crítica; de 10 % a 19 % → media; menos de 10 % → sin novedad.

**Discrepancia promedio del Panel** (RN-62): promedio de la última discrepancia de cada bodega → (15 + 8 + 22 + 5) / 4 = **12,5 %**.

**Códigos** (RN-13): `REP-` y `PRD-` más el número con tres dígitos (`REP-003`, `PRD-055`).

**Detector de movimiento** (RN-18)

```
magnitud = √(x² + y² + z²)                    (en g, cada 500 ms)
movimiento = abs(magnitud_actual − magnitud_anterior) > 0,35
```

---

## 7. Estados y ciclos de vida

### 7.1 Reporte de defecto

```
   [nuevo] ──▶ En revisión ──┬──▶ Aprobado   → se dan de baja las unidades afectadas
                             └──▶ Rechazado  → con motivo visible para el operador
```

Un reporte decidido no se vuelve a decidir (RN-40).

### 7.2 Conteo

```
Programado ──▶ En curso ──▶ Por revisar ──▶ Revisado
                  ▲              │
                  └── reconteo ──┘

Programado ──▶ Por revisar    si pasa su hora de fin y nadie lo inició (todo en 0)
Programado ──▶ (se elimina)   si el administrador lo cancela antes de su hora de inicio
```

| Transición | Disparador | Regla |
|---|---|---|
| Programado → En curso | El responsable toca *Iniciar conteo de hoy* entre la hora de inicio y la de fin | RN-32, RN-47, RN-49 |
| En curso → Por revisar | El operador finaliza, o se agota el tiempo | RN-25, RN-26, RN-64 |
| Programado → Por revisar | Pasa la hora de fin y nadie lo inició: se cierra solo con todo en 0 | RN-26, RN-53, RN-64 |
| Por revisar → Revisado | El administrador aprueba el ajuste | RN-36, RN-53, RN-54 |
| Por revisar → En curso | El administrador pide reconteo con motivo | RN-37, RN-55 |
| Programado → (se elimina) | El administrador lo cancela antes de la hora de inicio | RN-48 |

---

## 8. Catálogo de reglas de negocio

| ID | Regla | Estado | Dónde |
|---|---|---|---|
| RN-01 | No se puede iniciar sesión con correo o contraseña vacíos (los espacios no cuentan) | Implementada | `repo.js` · `iniciarSesion` |
| RN-02 | Entra quien tenga un correo y una contraseña registrados. Cuentas de ejemplo: `estudiante@uleam.edu.ec` / `123456` (operador) y `admin@uleam.edu.ec` / `admin123` (administrador) | Implementada | `iniciarSesion`, `seed.js` |
| RN-03 | El rol lo define la cuenta: operador → Inicio; administrador → Panel | Implementada | `AppContext.jsx` · `INICIO` |
| RN-04 | Un usuario inactivo no puede iniciar sesión | Implementada | `iniciarSesion` |
| RN-05 | Se puede cerrar sesión desde el perfil (operador) o desde *Más* (administrador), con confirmación | Implementada | `inicioScreen.jsx`, `admin/panel.jsx` |
| RN-06 | Después del login se abre Inicio (operador) o Panel (administrador) | Implementada | `AppContext.jsx` · `entrar` |
| RN-07 | Se navega con el menú inferior de cada rol y con una pila de pantallas; el menú se oculta en las subpantallas | Implementada | `App.js`, `menuInferior.jsx` |
| RN-08 | Semáforo de discrepancia: menos de 10 % negro, de 10 % a 19 % rojo claro, 20 % o más rojo | Implementada | `inventario.js` · `nivel`, `ui.jsx` · `colorNivel` |
| RN-09 | El tiempo disponible es lo que falta para la hora de fin del conteo activo, sobre la duración de su ventana | Implementada | `solicitudScreen.jsx` · `Tiempo` |
| RN-10 | Un reporte necesita producto, tipo de defecto y descripción no vacía | Implementada | `repo.js` · `crearReporte` |
| RN-11 | Un reporte necesita una foto como evidencia | Implementada | `crearReporte` |
| RN-12 | Para usar la cámara o la galería se pide permiso. La foto se recorta en 4:3 con calidad 0,8. Si se cancela, no cambia nada | Implementada | `reporteScreen.jsx` |
| RN-13 | Los códigos son correlativos: `REP-001`… para reportes y `PRD-001`… para productos | Implementada | `codigoReporte`, `proximoCodigo` |
| RN-14 | Todo reporte nuevo nace *En revisión* | Implementada | `crearReporte` |
| RN-15 | Los reportes se listan del más reciente al más antiguo | Implementada | `listarReportes` |
| RN-16 | Los datos se guardan en SQLite y sobreviven al cierre de la app. El formulario a medio llenar se pierde al salir | Implementada | `baseLocal.js` |
| RN-17 | Se puede consultar la ubicación GPS con permiso; se muestran latitud, longitud y precisión | Implementada | `reporteScreen.jsx` |
| RN-18 | Se detecta movimiento brusco si la magnitud de la aceleración cambia más de 0,35 g entre lecturas de 500 ms | Parcial: solo informativo | `reporteScreen.jsx` |
| RN-19 | Una revisión es *Revisado* o *Pendiente*; cualquier estado distinto de Revisado se muestra como Pendiente | Implementada | `perfilScreen.jsx` |
| RN-20 | La cantidad en sistema es de solo lectura para el operador; en conteo ciego no se muestra | Implementada | `conteoScreen.jsx` |
| RN-21 | Diferencia = contado − sistema; faltante, cuadra o sobrante; discrepancia del producto en % | Implementada | `inventario.js` · `resultado`, `pctProducto` |
| RN-22 | Discrepancia de un conteo o bodega = Σ abs(diferencias) / Σ sistema, con los productos contados | Implementada | `inventario.js` · `resumen` |
| RN-23 | La observación es obligatoria si la discrepancia del producto es de 20 % o más (no en conteo ciego) | Implementada | `exigeObservacion`, `guardarLinea` |
| RN-24 | Recontar un producto reemplaza el valor anterior | Implementada | `guardarLinea` |
| RN-25 | Al finalizar, los productos sin contar se registran con 0 (faltante total); en un reconteo conservan su valor anterior | Implementada | `repo.js` · `cerrar` |
| RN-26 | Si se agota el tiempo, el conteo se cierra solo con la regla RN-25 | Implementada | `sincronizar` |
| RN-27 | Las unidades defectuosas se cuentan igual; el reporte sirve para darlas de baja (RN-56 evita descontarlas dos veces) | Implementada | `aprobarReporte` |
| RN-28 | Un producto se identifica por su código de barras EAN-13; si no existe, es de otra bodega o está inactivo, no se puede asignar | Implementada | `validarEscaneo` |
| RN-29 | Una ubicación tiene el formato `P{pasillo}-E{estante}-N{nivel}` y solo existe si la bodega la tiene configurada | Implementada | `inventario.js` · `ubicacionExiste` |
| RN-30 | Asignar la misma ubicación que ya tiene el producto no genera cambios. Cada asignación queda en el historial | Implementada | `asignarUbicacion` |
| RN-31 | En el mapa, cada estante toma el peor estado de sus productos: crítica > media > sin contar > sin novedad > vacío | Implementada | `inventario.js` · `armarMapa` |
| RN-32 | Un conteo programado se puede iniciar desde su hora de inicio y su cronómetro corre hasta la hora de fin | Implementada | `iniciarConteo` |
| RN-33 | Un conteo dura como máximo 8 h y no puede programarse en una fecha pasada | Implementada | `validarProgramacion` |
| RN-34 | Una bodega o un responsable no pueden tener dos conteos en el mismo horario | Implementada | `validarProgramacion` |
| RN-35 | El alcance puede ser toda la bodega, una categoría o productos seleccionados (conteo cíclico) | Implementada | `programarConteo` |
| RN-36 | Aprobar un ajuste reemplaza el stock del sistema por lo contado, no se puede deshacer y queda registrado quién lo hizo y cuándo | Implementada | `aprobarAjuste` |
| RN-37 | Un reconteo exige al menos un producto y un motivo; el conteo vuelve a *En curso* solo con esos productos | Implementada | `pedirReconteo` |
| RN-38 | Un reporte indica las unidades afectadas: mínimo 1 y máximo el stock del producto | Implementada | `crearReporte` |
| RN-39 | Aprobar un reporte da de baja sus unidades; si el stock no alcanza, no se aprueba | Implementada | `aprobarReporte` |
| RN-40 | Rechazar un reporte exige motivo; un reporte decidido no se modifica | Implementada | `rechazarReporte` |
| RN-41 | El stock de un producto solo se fija al crearlo; después cambia únicamente por ajustes de conteo o bajas aprobadas | Implementada | `guardarProducto` |
| RN-42 | El código de barras es obligatorio, de 13 dígitos y único (no se valida el dígito de control) | Implementada | `esBarras`, `guardarProducto` |
| RN-43 | Un producto en un conteo en curso no se puede desactivar; uno inactivo no aparece en conteos ni en el escáner | Implementada | `cambiarActivoProducto` |
| RN-44 | El correo de un usuario debe ser `@uleam.edu.ec` y único. Nadie puede desactivarse a sí mismo y siempre debe quedar un administrador activo | Implementada | `guardarUsuario`, `cambiarActivoUsuario` |
| RN-45 | No se puede reducir la distribución de una bodega si elimina ubicaciones con productos | Implementada | `guardarBodega` |
| RN-46 | Un conteo no se programa con la hora de fin ya pasada | Implementada | `validarProgramacion` |
| RN-47 | Al iniciar un conteo, el stock «en sistema» se toma en ese momento, se quitan los productos desactivados y, si el alcance es toda la bodega o una categoría, se suman los productos nuevos | Implementada | `iniciarConteo` |
| RN-48 | Un conteo se edita o se cancela solo mientras esté *Programado*; cancelar, además, solo antes de su hora de inicio | Implementada | `programarConteo`, `cancelarConteo` |
| RN-49 | El botón de Inventarios depende de la hora y del estado: continuar, iniciar, esperar o ninguno | Implementada | `inventario.js` · `botonConteo` |
| RN-50 | Un operador con conteos programados o en curso no cambia de rol ni de bodega, ni se desactiva | Implementada | `guardarUsuario`, `cambiarActivoUsuario` |
| RN-51 | Solo el responsable cuenta, y solo mientras el conteo está *En curso* y queda tiempo | Implementada | `guardarLinea`, `conteoScreen.jsx` |
| RN-52 | En un conteo ciego en curso el operador no ve el stock, las diferencias ni el resultado en el mapa y las tarjetas; un reporte hecho desde ahí no tiene tope de unidades hasta que se aprueba | Implementada | `conteoScreen.jsx`, `datosMapa`, `crearReporte` |
| RN-53 | Un conteo donde nadie contó nada no se aprueba (dejaría el stock en cero): se pide reconteo | Implementada | `aprobarAjuste` |
| RN-54 | No se aprueba un ajuste si la misma bodega tiene un conteo anterior por revisar | Implementada | `aprobarAjuste` |
| RN-55 | Un reconteo dura lo mismo que la ventana original (máximo 8 h) desde que se pide; no se pide si la bodega o el responsable están ocupados, o si el responsable está inactivo | Implementada | `pedirReconteo`, `ventanaReconteo` |
| RN-56 | No se aprueba un reporte de un producto que está en un conteo en curso o por revisar: primero se aprueba ese ajuste | Implementada | `aprobarReporte` |
| RN-57 | Un reporte hecho desde un conteo queda ligado a él y aparece en su revisión | Implementada | `crearReporte`, `revision.jsx` |
| RN-58 | El operador ve solo sus propios reportes | Implementada | `reporteScreen.jsx` |
| RN-59 | Si el operador consultó su ubicación, el reporte guarda latitud y longitud | Implementada | `crearReporte` |
| RN-60 | Inicio e Inventarios salen de los conteos reales: los contadores suman todas las bodegas; *A cargo hoy* y la ventana salen del conteo de hoy del operador, y el cronómetro del que puede iniciar o continuar | Implementada | `datosInicio`, `inicioScreen.jsx` |
| RN-61 | Gestión muestra una revisión por bodega: su conteo más reciente que ya empezó | Implementada | `perfilScreen.jsx` |
| RN-62 | El Panel cuenta conteos en curso, por revisar y reportes por aprobar; el promedio usa la última discrepancia de cada bodega; «requieren atención» son las de 10 % o más | Implementada | `datosPanel` |
| RN-63 | La bodega de un producto no cambia después de crearlo | Implementada | `guardarProducto` |
| RN-64 | Los conteos vencidos se cierran solos al abrir la app, cada 15 s y cuando un cronómetro llega a cero | Implementada | `sincronizar`, `AppContext.jsx` |
| RN-65 | La contraseña temporal tiene al menos 6 caracteres y se muestra una sola vez, al crear el usuario | Implementada | `guardarUsuario`, `usuarios.jsx` |
| RN-66 | Las contraseñas se guardan con hash de bcrypt y la sesión va con un token JWT | Implementada (era límite del prototipo) | `backend/app/security.py` |

---

## 9. Auditoría de huecos entre flujos

Antes de programar se recorrió cada flujo contra los demás (programar → contar → revisar → ajustar → reportar → administrar) buscando situaciones que la guía no resolvía. Estos fueron los huecos y cómo se cerraron.

| Hueco | Riesgo | Cómo quedó |
|---|---|---|
| Programar «hacia atrás» | Un conteo que nace ya vencido | Se rechaza (RN-46) |
| Cambios entre programar y empezar | Contar con un stock y una lista de productos viejos | El stock se toma al empezar; se quitan inactivos; se suman nuevos si el alcance no es una selección (RN-47) |
| Editar o cancelar un conteo | Cambiar algo que el operador ya está usando | Solo mientras esté *Programado*; cancelar, antes de la hora de inicio (RN-48) |
| Qué ve el operador | Un botón que no sabe qué hacer según la hora | Continuar, iniciar, esperar o ninguno (RN-49) |
| Usuario con conteos | Conteos sin dueño o con un dueño de otra bodega | Se bloquea hasta reasignar (RN-50) |
| Quién cuenta | Que otro usuario edite un conteo ajeno o ya cerrado | Solo el responsable y solo con tiempo (RN-51) |
| Conteo ciego | Que el stock se vea por el mapa, las tarjetas o los reportes | Todo se oculta mientras está en curso; los reportes validan al aprobar (RN-52) |
| Conteo que se cierra vacío | Aprobarlo dejaría todo el stock en cero | No se aprueba; se pide reconteo (RN-53) |
| Conteos pendientes en una bodega | Aprobar uno nuevo antes que el anterior | Se aprueban en orden (RN-54) |
| Reconteo | Sin duración, sin choques de horario y sin saber qué pasa con lo no recontado | Ventana nueva desde que se pide; revisa choques; lo no recontado se conserva (RN-55) |
| Reporte contra conteo abierto | Descontar dos veces: por la baja y por el ajuste | Se aprueba primero el ajuste (RN-56) |
| Reporte sin conteo | No se sabe de dónde salió | Queda ligado y aparece en la Revisión (RN-57) |
| Reportes de otros | Un operador viendo los reportes de todos | Ve solo los suyos (RN-58) |
| GPS | La ubicación se muestra pero se pierde | Se guarda con el reporte (RN-59) |
| Datos fijos en Inicio e Inventarios | Números que no salen de ningún conteo; jornada de 8 h aunque la ventana sea de 6 | Salen de los conteos; el cronómetro usa la ventana real (RN-09, RN-60) |
| Gestión desconectada | Revisiones que no vienen de los conteos | Salen del conteo más reciente (RN-61) |
| Panel | Promedio, «atención» y actividad sin definir | Definidos (RN-62) |
| Editar un producto | Mover un producto de bodega o cambiar su stock a mano | Solo cambia al crearlo o por ajustes y bajas (RN-41, RN-63) |
| App cerrada con un conteo vencido | El conteo seguiría «en curso» al volver | Se cierra al abrir, cada 15 s y al llegar a cero (RN-64) |
| Alta de usuarios | Sin contraseña inicial definida | Temporal, de 6 o más caracteres, visible una vez (RN-65) |
| Seguridad del prototipo | Contraseñas sin cifrar | Resuelto con el backend: hash de bcrypt (RN-66) |

---|---|---|
| Programar «hacia atrás» | Se podía programar un conteo cuya hora de fin ya pasó | Se rechaza (RN-46) |
| Cambios entre programar y empezar | El stock, los productos nuevos o los desactivados cambian mientras el conteo espera | El stock se toma al empezar; se quitan inactivos; se suman nuevos si el alcance no es una selección (RN-47) |
| Editar o cancelar un conteo | No estaba claro hasta cuándo | Solo mientras esté *Programado*; cancelar, antes de la hora de inicio (RN-48) |
| Qué ve el operador | Faltaba definir el botón según hora y estado | Continuar, iniciar, esperar o ninguno (RN-49) |
| Usuario con conteos | Cambiar de rol, de bodega o desactivar a un operador dejaba conteos huérfanos | Se bloquea hasta reasignar (RN-50) |
| Quién cuenta | Otro usuario podía editar un conteo ajeno o ya cerrado | Solo el responsable y solo con tiempo (RN-51) |
| Conteo ciego | Se escapaba información por el mapa, las tarjetas y los reportes | Todo se oculta mientras está en curso; los reportes validan al aprobar (RN-52) |
| Conteo que se cierra vacío | Aprobarlo dejaba todo el stock en cero | No se aprueba; se pide reconteo (RN-53) |
| Conteos pendientes en una bodega | Se podía aprobar uno nuevo antes que el anterior | Se aprueban en orden (RN-54) |
| Reconteo | Faltaba su duración, los choques de horario y qué pasa con lo no recontado | Ventana nueva desde que se pide; revisa choques; lo no recontado se conserva (RN-55) |
| Reporte contra conteo abierto | Aprobar una baja y luego un ajuste descontaba dos veces | Se aprueba primero el ajuste (RN-56) |
| Reporte sin conteo | El reporte no se podía rastrear hasta el conteo | Queda ligado y aparece en la Revisión (RN-57) |
| Reportes de otros | Un operador veía los reportes de todos | Ve solo los suyos (RN-58) |
| GPS que no se guardaba | La ubicación solo se mostraba | Se guarda con el reporte (RN-59) |
| Datos fijos en Inicio e Inventarios | Contadores, responsable y ventana eran texto fijo; la jornada tenía 8 h aunque la ventana fuera de 6 | Salen de los conteos; el cronómetro usa la ventana real (RN-09, RN-60) |
| Gestión desconectada | Las revisiones no venían de los conteos | Salen de su conteo más reciente (RN-61) |
| Panel | Faltaba definir promedio, «atención» y actividad | Definidos (RN-62) |
| Editar un producto | Se podía mover de bodega o cambiar el stock a mano | Solo cambia al crearlo o por ajustes y bajas (RN-41, RN-63) |
| App cerrada con un conteo vencido | El conteo seguía «en curso» al volver a abrir | Se cierra al abrir, cada 15 s y al llegar a cero (RN-64) |
| Alta de usuarios | Faltaba definir la contraseña inicial | Temporal, de 6 o más caracteres, visible una vez (RN-65) |
| Seguridad del prototipo | Las contraseñas no estaban cifradas | Resuelto con el backend: hash de bcrypt y sesión con JWT (RN-66) |

---

## 10. Validaciones y mensajes

Los textos de cada pantalla están en [`GUIA_DISENO_FIGMA.md`](./GUIA_DISENO_FIGMA.md). Los de abajo son los que salen de las reglas (`repo.js` y `inventario.js`); `{…}` marca un dato que se completa solo.

| Pantalla | Título | Mensaje |
|---|---|---|
| Login | Datos incompletos | Por favor ingresa correo y contraseña. |
| Login | Credenciales incorrectas | El correo o la contraseña son incorrectos. |
| Login | Usuario inactivo | Comunícate con el administrador. |
| Usuarios | Campos incompletos | Completa nombre, correo, rol, bodega y contraseña temporal. |
| Usuarios | Correo no válido | Usa un correo que termine en @uleam.edu.ec. |
| Usuarios | Correo duplicado | Ya existe un usuario con ese correo. |
| Usuarios | Contraseña corta | La contraseña debe tener al menos 6 caracteres. |
| Usuarios | Conteo asignado | Reasigna sus conteos antes de cambiar su rol o su bodega. |
| Usuarios | Acción no permitida | Siempre debe quedar un administrador activo. |
| Usuarios | Acción no permitida | No puedes desactivarte a ti mismo. Siempre debe quedar un administrador activo. |
| Usuarios | Conteo asignado | Reasigna su conteo antes de desactivarlo. |
| Bodegas | Campos incompletos | Completa el nombre y la categoría. |
| Bodegas | Nombre duplicado | Ya existe una bodega con ese nombre. |
| Bodegas | Distribución no válida | Usa de 1 a 8 pasillos, de 1 a 10 estantes y de 1 a 5 niveles. |
| Productos | Campos incompletos | Completa nombre, código de barras, categoría y bodega. |
| Productos | Código no válido | El código de barras debe tener 13 dígitos. |
| Productos | Código duplicado | Ya existe un producto con ese código de barras. |
| Productos | Ubicación no válida | La bodega no tiene esa ubicación. |
| Productos | No se puede desactivar | El producto está en un conteo en curso. |
| Escáner y Conteo | Código no registrado | Pide al administrador que registre el producto en el catálogo. |
| Escáner y Conteo | Producto de otra bodega | Este producto pertenece a {bodega}. |
| Escáner y Conteo | Producto inactivo | Este producto fue desactivado por el administrador. |
| Escáner | Ubicación no válida | La bodega no tiene esa ubicación. |
| Escáner | Sin cambios | El producto ya está en esa ubicación. |
| Programar conteo | Responsable no válido | Elige un operador activo de esa bodega. |
| Programar conteo | Sin productos | Elige una categoría. |
| Programar conteo | Sin productos | No hay productos activos para contar con ese alcance. |
| Programar conteo | Acción no permitida | Este conteo ya empezó y no se puede editar. |
| Programar conteo | Acción no permitida | Solo se pueden cancelar conteos programados. |
| Programar conteo | Acción no permitida | El conteo ya llegó a su hora de inicio y no se puede cancelar. |
| Inventarios | Acción no permitida | Este conteo no está disponible para ti. |
| Inventarios | Aún no empieza | El conteo empieza a las {hora}. |
| Inventarios | Tiempo agotado | La ventana de este conteo ya terminó. |
| Inventarios | Sin productos | No hay productos activos para contar. |
| Conteo | Acción no permitida | Este conteo ya no se puede editar. |
| Conteo | Producto fuera del conteo | Este producto no está incluido en el conteo de hoy. |
| Conteo | Campos incompletos. | Selecciona un producto e ingresa la cantidad contada. |
| Conteo | Falta la observación | Explica la diferencia: la discrepancia supera el 20 %. |
| Conteo | Acción no permitida | Este conteo ya no se puede finalizar. |
| Revisión | Acción no permitida | Este conteo no está esperando revisión. |
| Revisión | Hay un conteo anterior sin revisar | Revisa primero el conteo de {bodega} del {fecha}. |
| Revisión | Conteo sin productos contados | Nadie contó ningún producto. Solicita un reconteo. |
| Revisión | Selecciona al menos un producto | Marca los productos que se deben volver a contar. |
| Revisión | Falta el motivo | Escribe el motivo del reconteo. |
| Revisión | Bodega ocupada | La bodega ya tiene un conteo programado o en curso en ese horario. |
| Revisión | Responsable ocupado | El responsable ya tiene otro conteo en ese horario. |
| Revisión | Responsable inactivo | Activa de nuevo al responsable antes de pedir el reconteo. |
| Reportar defecto | Campos incompletos. | Selecciona el producto, el tipo de defecto y escribe una descripción. |
| Reportar defecto | Falta la evidencia. | Toma o selecciona una foto del producto defectuoso. |
| Reportar defecto | Unidades no válidas | Indica al menos 1 unidad afectada. |
| Reportar defecto | Sin stock | El sistema marca 0 unidades de este producto. |
| Reportar defecto | Unidades de más | El sistema solo tiene {N} unidades de este producto. |
| Aprobar reportes | Acción no permitida | Este reporte ya fue decidido. |
| Aprobar reportes | Producto en conteo | El producto está en un conteo sin cerrar. Aprueba primero el ajuste de ese conteo. |
| Aprobar reportes | Stock insuficiente | El sistema solo tiene {N} unidades de {producto}. |
| Aprobar reportes | Falta el motivo | Escribe el motivo del rechazo. |
| Programar conteo | Campos incompletos | Completa bodega, responsable, fecha y horario. |
| Programar conteo | Fecha no válida | El conteo no puede programarse en una fecha pasada. |
| Programar conteo | Horario no válido | La hora de fin debe ser posterior a la de inicio y el conteo no puede durar más de 8 horas. |
| Programar conteo | Horario no válido | La hora de fin ya pasó. Elige una hora posterior a la actual. |
| Programar conteo | Sin productos | Selecciona al menos un producto. |
| Programar conteo | Bodega ocupada | La bodega ya tiene un conteo programado o en curso en ese horario. |
| Programar conteo | Responsable ocupado | El responsable ya tiene otro conteo en ese horario. |

**Alertas propias de las pantallas**

| Pantalla | Título | Mensaje |
|---|---|---|
| Reportar defecto | Permiso denegado para acceder a la cámara. | No se puede acceder a la cámara. |
| Reportar defecto | Permiso denegado para acceder a la galería. | No se puede acceder a la galería de imágenes. |
| Reportar defecto | Error al seleccionar la imagen. | Ocurrió un error al intentar seleccionar la imagen. |
| Reportar defecto | Error al tomar la foto. | Ocurrió un error al intentar tomar la foto. |
| Reportar defecto | Permiso requerido | Autoriza el acceso a tu ubicación para continuar. |
| Reportar defecto | Ubicación no disponible | No se pudo obtener la ubicación actual. |
| Reportar defecto | Reporte enviado. | El reporte quedó en revisión. |
| Conteo | Quedan productos sin contar | {N} productos se registrarán con cantidad 0 (faltante total). ¿Finalizar igual? |
| Conteo | Tiempo agotado | El conteo se cerró. Los productos sin contar se registraron como faltantes. |
| Escáner | Campos incompletos. | Selecciona el pasillo, el estante y el nivel. |
| Producto | Ubicación incompleta | Elige pasillo, estante y nivel, o quita la ubicación. |
| Usuario | Usuario creado | Contraseña temporal: {clave}. Entrégasela ahora: no se volverá a mostrar. |

**Confirmaciones:** ¿Cerrar sesión?, ¿Finalizar conteo?, Aprobar ajuste, Aprobar reporte, Cancelar conteo, Desactivar producto y Restablecer datos de ejemplo.
**Avisos breves:** Ubicación asignada, Conteo programado / actualizado / cancelado, Ajuste aprobado, Reconteo solicitado, Reporte aprobado / rechazado, Producto guardado / activado / desactivado, Usuario guardado, Bodega guardada y Datos restablecidos.

---

## 11. Datos de ejemplo y límites conocidos

### 11.1 Datos de ejemplo

Salen de `src/data/seed.js` y se calculan **a partir de la hora actual**, así la demo siempre tiene un conteo en curso con tiempo.

| Dato | Detalle |
|---|---|
| Usuarios | 1 administrador y 5 operadores (uno inactivo) |
| Bodegas | Bodega A (Electrónica), Bodega B (Textil), Almacén C (Alimentos) y Oficina D (Suministros), con 312 ubicaciones en total |
| Productos | 54, 4 de ellos bajo el mínimo |
| Conteos | 6: tres revisados (Bodega A, Almacén C y Oficina D), uno por revisar (Bodega B), uno en curso y uno programado (Bodega A). Discrepancias de 15 %, 8 %, 22 % y 5 %: promedio 12,5 % |
| Reportes | `REP-001` aprobado y `REP-002` en revisión |

Desde *Más → Restablecer datos de ejemplo* se borra todo y se vuelve a sembrar.

### 11.2 Límites conocidos

Los dos primeros límites del prototipo ya no están: desde diciembre de 2026 hay un backend en
Python (`backend/`) con los datos en PostgreSQL y las contraseñas con hash. En su lugar aparecen
los límites propios de tener servidor (filas 1 a 3).

| # | Límite | Qué significa | Para producción |
|---|---|---|---|
| 1 | Las pantallas del negocio necesitan conexión | Sin ver el servidor no se puede contar ni consultar (la práctica «Solicitudes sin conexión» sí funciona offline) | Cola local de cambios y sincronización |
| 2 | La sesión no se recuerda | El token vive en memoria: al cerrar la app hay que volver a entrar | Guardarlo con `expo-secure-store` |
| 3 | HTTP en la red local, sin HTTPS | Pensado para la Wi-Fi de la PC de desarrollo | Proxy con TLS y un `JWT_SECRETO` propio |
| 4 | Navegación propia sin animaciones | Funciona igual, pero sin transiciones | React Navigation si se necesitan |
| 5 | Escáner con cámara | Se prueba en un teléfono; en el navegador o sin el módulo nativo queda la entrada manual. `expo-camera` es una dependencia nueva: un build de desarrollo propio hay que generarlo otra vez | — |
| 6 | Fecha y hora al programar | Se eligen con chips, sin librería de calendario | Un selector nativo si hace falta |
| 7 | Dígito de control del EAN-13 | No se valida; solo largo y dígitos (RN-42) | Validarlo cuando haya códigos reales |
| 8 | Detector de movimiento | Solo informativo (RN-18) | Avisar «mantén el teléfono quieto» antes de la foto |
| 9 | *Más información* en Inicio | La tarjeta no tiene acción: la guía no la define | Definirla o quitarla |
| 10 | `CreateProfile.jsx` | No está conectada y tiene errores (falta importar `TextInput`, usa `result.cancelled`) | Eliminarla o corregirla |

---

## 12. Glosario

| Término | Significado |
|---|---|
| **Ajuste** | Reemplazar el stock del sistema por la cantidad contada, después de que el administrador lo aprueba |
| **Baja** | Restar del stock las unidades de un reporte de defecto aprobado |
| **Conteo** | Contar físicamente los productos de una bodega dentro de una ventana horaria |
| **Conteo ciego** | El operador no ve la cantidad del sistema, para no influir en lo que cuenta |
| **Conteo cíclico** | Conteo de un grupo de productos seleccionados en lugar de toda la bodega |
| **Cuadra** | Lo contado es igual a lo que marca el sistema |
| **Discrepancia** | Porcentaje de diferencia entre lo contado y lo registrado |
| **EAN-13** | Código de barras de 13 dígitos que identifica un producto |
| **Faltante** | Lo contado es menor que lo que marca el sistema |
| **Reconteo** | Volver a contar productos puntuales por pedido del administrador |
| **Sobrante** | Lo contado es mayor que lo que marca el sistema |
| **Ubicación interna** | Lugar dentro de la bodega: pasillo, estante y nivel (`P2-E03-N1`) |
| **Ventana horaria** | Hora de inicio y de fin en que se puede hacer un conteo |
