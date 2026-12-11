# Documentación de Inventrex

Inventrex es una app móvil híbrida (React Native + Expo) para el control de inventario físico en bodegas, desarrollada para la asignatura *Aplicaciones Móviles Híbridas* de la ULEAM.

Esta carpeta reúne toda la documentación del proyecto.

## Documentos

| Documento | Qué contiene | Para quién |
|---|---|---|
| [`LOGICA_DE_NEGOCIO.md`](./LOGICA_DE_NEGOCIO.md) | Las reglas del negocio y cómo funcionan en el código: actores y permisos, datos, procesos, fórmulas, estados, catálogo de reglas `RN-01` a `RN-66`, la auditoría de huecos entre flujos, mensajes y límites conocidos | Quien vaya a programar, revisar o presentar el proyecto |
| [`CONTEXTO_PROYECTO.md`](./CONTEXTO_PROYECTO.md) | Recorrido técnico: estructura de carpetas, arranque, navegación, qué hace cada pantalla y cómo ejecutar la app | Quien llega al proyecto por primera vez |
| [`GUIA_DISENO_FIGMA.md`](./GUIA_DISENO_FIGMA.md) | Especificación de diseño: paleta 60-30-10, glassmorphism, componentes y las pantallas de los dos roles con sus textos | El modelo o diseñador que trabaje en Figma |
| [`../backend/README.md`](../backend/README.md) | El backend en Python: cómo levantarlo, las rutas, el contrato de las respuestas y sus pruebas | Quien toque el servidor o la capa de datos |
| [`MIGRACION_SUPABASE_LOCAL.md`](./MIGRACION_SUPABASE_LOCAL.md) | Plan que no se siguió: la alternativa de migrar a Supabase en lugar de escribir un backend propio | Referencia histórica |

**Orden de lectura sugerido:** `CONTEXTO_PROYECTO.md` → `LOGICA_DE_NEGOCIO.md` → `../backend/README.md` → `GUIA_DISENO_FIGMA.md`.

## Estado del proyecto

| Área | Estado |
|---|---|
| Operador: Login, Inicio, Inventarios, Conteo, Escáner, Mapa, Reportar defecto y Gestión | Implementado, contra el backend |
| Administrador: Panel, Conteos, Programar, Revisión, Aprobar, Productos, Usuarios y Bodegas | Implementado, contra el backend |
| Reglas de negocio `RN-01` a `RN-66` | Implementadas en el servidor y probadas (44 pruebas con `pytest`) |
| Servidor y datos compartidos entre teléfonos | **Implementado:** FastAPI + PostgreSQL en `backend/` |
| Contraseñas | **Resuelto (RN-66):** se guardan con hash de bcrypt y la sesión va con JWT |
| Cámara del escáner, GPS y acelerómetro | Escritos; falta probarlos en un teléfono |
| Modo sin conexión para las pantallas del negocio | Pendiente: necesitan ver el servidor |
| Recordar la sesión al cerrar la app | Pendiente: el token vive en memoria |

Los límites y decisiones pendientes están en `LOGICA_DE_NEGOCIO.md`, sección 11.2, y en
`../backend/README.md`, sección 8.

## Cómo ejecutar

Hacen falta dos cosas a la vez: el backend y la app.

El repositorio tiene dos mitades: `backend/` (la API en Python) y `frontend/` (la app de Expo).
Hacen falta las dos a la vez.

```bash
# 1) el servidor, desde la raíz del repositorio (necesita Docker)
cd backend && docker compose up -d
curl http://localhost:8000/salud        # debe responder {"ok":true,...}

# 2) la app, en otra terminal
cd frontend && npm install && npx expo start -c

# pruebas
cd frontend && npm test                      # reglas puras y la práctica de solicitudes (17)
cd backend && .venv/bin/python -m pytest -q  # las reglas del negocio y la API (44)
```

La app toma la IP de la PC desde Expo, así que no hace falta configurar la URL. Detalles del
servidor en [`../backend/README.md`](../backend/README.md).

Abre la app en **Expo Go** o en la app de desarrollo e inicia sesión con `estudiante@uleam.edu.ec` / `123456` (operador) o `admin@uleam.edu.ec` / `admin123` (administrador). La cámara, la ubicación y el acelerómetro funcionan en un teléfono físico; en el navegador (`npm run web`) el escáner usa la entrada manual y el acelerómetro no está disponible. `expo-camera` es una dependencia nueva: la app de desarrollo hay que generarla otra vez.

## Convenciones de la documentación

- **Estados:** *Implementada* (funciona y está probada), *Parcial* (existe pero no influye en el resto) y *Límite conocido* (se dejó así en el prototipo).
- **Reglas:** se citan por su identificador (`RN-17`) en los documentos, el código y las pruebas.
- **Nombres:** las pantallas se nombran como en el código. Ojo: `solicitudScreen.jsx` contiene **Inventarios** y `perfilScreen.jsx` contiene **Gestión**.
- **Rutas:** el repositorio tiene dos mitades. Las rutas que empiezan por `src/`, `assets/` o `informe/` son relativas a **`frontend/`**; las que empiezan por `backend/`, `docs/` o `practica-api-laravel/`, a la raíz del repositorio.

*Última actualización: 10 de diciembre de 2026 (se agregó el backend en Python).*
