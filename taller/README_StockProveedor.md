# Taller · Stock del proveedor (API de terceros)

**Práctica 3.3 · Grupo 03 · 7 minutos por equipo**

Cada equipo integra una pantalla Expo que consulta al proveedor el stock de cinco productos de la categoría Alimentos ([DummyJSON](https://dummyjson.com/docs/products)), muestra un estado de carga, marca los productos con stock bajo y, si se pierde la conexión, deja reintentar la consulta.

Es la misma consulta que Inventrex hace en su flujo real: **Inventarios → Almacén C → Ver detalles → Consultar stock del proveedor** (ver [Relación con Inventrex](#relación-con-inventrex)).

| Archivo | Para qué sirve |
|---|---|
| `StockProveedor_taller.jsx` | La pantalla completa en un solo archivo. No depende de nada de Inventrex: se copia a un proyecto Expo vacío. |
| `README_StockProveedor.md` | Estas instrucciones. |

Por equipo: una persona maneja el editor y otra verifica el resultado y toma las capturas.

---

## Antes de clase

- Node.js LTS y Google Chrome instalados.
- Crear el proyecto de práctica con anticipación (paso 1). La instalación descarga paquetes y no debe hacerse en los 7 minutos del taller.

## Paso 1 · Crear el proyecto de práctica

```bash
npx create-expo-app@latest taller-api --template blank
cd taller-api
npx expo install react-dom react-native-web
```

La plantilla `blank` no trae los paquetes para la web; la tercera línea los agrega.

## Paso 2 · Copiar el archivo y conectar `App.js`

1. Copien `StockProveedor_taller.jsx` en la carpeta `taller-api`, junto a `App.js`.
2. Reemplacen **todo** el contenido de `App.js` por esta línea:

```js
export { default } from './StockProveedor_taller';
```

## Paso 3 · Arrancar

```bash
npx expo start --web
```

Deben ver **Consultando al proveedor…** y después **cinco productos** con su SKU y sus unidades. Los que tienen menos de 15 unidades aparecen en rojo con **Stock bajo: pedir reposición**.

## Paso 4 · Leer el código

| Línea | Qué hace |
|---|---|
| `const URL = '…/products/category/groceries?limit=5&select=title,sku,stock'` | Dirección del proveedor: productos de Alimentos, cinco registros y solo los campos que usamos. |
| `useEffect(() => { … }, [intento])` | Ejecuta la consulta al abrir la pantalla y cada vez que cambia `intento`. |
| `await fetch(URL)` | Hace la petición GET. |
| `if (!respuesta.ok)` | `fetch` no falla con 404 o 503; aquí revisamos el código y lo mostramos. |
| `await respuesta.json()` | Convierte la respuesta en datos. |
| `setProductos(datos.products)` | La lista viene dentro de `products`; la guardamos en el estado. |
| `catch` | Sin conexión no llega respuesta HTTP: mostramos el aviso de conexión. |
| `finally { setCargando(false) }` | Termina la carga, haya salido bien o mal. |
| `productos.map((producto) => …)` | Dibuja una tarjeta por producto: `title`, `sku` y `stock`; usa `id` como `key`. |
| `producto.stock < STOCK_MINIMO` | Regla de Inventrex: menos de 15 unidades es stock bajo. |
| `reintentar()` | Limpia el error, vuelve a cargar y suma 1 a `intento`, lo que dispara otra consulta. |

### Cómo fluye la lógica

```mermaid
flowchart TD
    A[Se abre la pantalla] --> B[useEffect con intento]
    B --> C[cargarProductos: cargando = true]
    C --> D{fetch URL}
    D -- sin conexión --> E[catch: aviso de conexión]
    D -- respuesta --> F{respuesta.ok?}
    F -- no: 404 / 503 --> G[error con el código HTTP]
    F -- sí: 200 --> H[respuesta.json → datos.products]
    E --> I[finally: cargando = false]
    G --> I
    H --> I
    I --> J{¿hay error?}
    J -- sí --> K[Mensaje + botón Reintentar]
    J -- no --> L[productos.map → SKU y stock, stock bajo en rojo]
    K -- clic --> M[intento + 1]
    M --> B
```

## Paso 5 · Provocar el fallo

1. En Chrome abran DevTools (`F12`) → pestaña **Network** y recarguen la página.
2. Busquen la solicitud `groceries?limit=5…`, hagan clic derecho → **Block request URL**.
3. Recarguen la página: debe aparecer *No se pudo consultar al proveedor…* y el botón **Reintentar**.
4. Tomen la captura del error controlado.

> Alternativa: en **Network** cambien *No throttling* por **Offline**. Recuerden volver a *No throttling* al terminar.

Guía oficial: [bloquear peticiones en Chrome DevTools](https://developer.chrome.com/docs/devtools/request-conditions).

## Paso 6 · Recuperar la consulta

1. Desactiven el bloqueo en **Request conditions**.
2. Pulsen **Reintentar** en la pantalla, **sin recargar**.
3. Deben volver los cinco productos. Tomen la captura.

## Evidencias para Moodle

- Captura con los cinco productos y el stock bajo marcado.
- Captura del error controlado con el botón Reintentar.
- Una explicación breve de lo que cambiaron y los nombres reales del equipo.

## Si algo falla

| Síntoma | Revisen |
|---|---|
| Pantalla en blanco o error de importación | El archivo se llama exactamente `StockProveedor_taller.jsx` y está junto a `App.js`. |
| `expo start --web` pide instalar paquetes | Falta `npx expo install react-dom react-native-web` (paso 1). |
| Siempre aparece el error | El bloqueo sigue activo o dejaron **Offline** en Network. |
| Error con HTTP 404 | La `URL` está mal escrita. |
| `Cannot read properties of undefined (reading 'map')` | Usaron `datos` en lugar de `datos.products`. |

## Relación con Inventrex

En Inventrex la misma consulta vive en `src/components/StockProveedor.jsx` y forma parte de un flujo real:

1. **Inventarios** → tarjeta **Almacén C** (Alimentos, discrepancia crítica) → **Ver detalles**.
2. **Consultar stock del proveedor**: la app pide al proveedor los productos de la categoría de la bodega (`Alimentos` → `groceries`).
3. Los productos con menos de 15 unidades muestran **Stock bajo: solicitar reposición**.
4. Al pulsarlo, la solicitud se guarda en SQLite y aparece en **Lista de solicitudes** de la misma pantalla.

| | Inventrex | Taller |
|---|---|---|
| Dirección | se arma con la categoría de la bodega | constante `URL` (Alimentos) |
| Campos | `title`, `sku`, `stock` y `meta` (fecha de actualización) | `title`, `sku`, `stock` |
| Después del éxito | **Volver a consultar** y **Solicitar reposición** | solo la lista |
| Extras | límite de 10 s y validación de `products` | ninguno |
