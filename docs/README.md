# Documentación de Inventrex

Inventrex es una app móvil híbrida (React Native + Expo) para el control de inventario físico en bodegas, desarrollada para la asignatura *Aplicaciones Móviles Híbridas* de la ULEAM.

Esta carpeta reúne toda la documentación del proyecto.

## Documentos

| Documento | Qué contiene | Para quién |
|---|---|---|
| [`LOGICA_DE_NEGOCIO.md`](./LOGICA_DE_NEGOCIO.md) | Las reglas del negocio y cómo funcionan en el código: actores y permisos, datos, procesos, fórmulas, estados, catálogo de reglas `RN-01` a `RN-66`, la auditoría de huecos entre flujos, mensajes y límites conocidos | Quien vaya a programar, revisar o presentar el proyecto |
| [`CONTEXTO_PROYECTO.md`](./CONTEXTO_PROYECTO.md) | Recorrido técnico: estructura de carpetas, arranque, navegación, qué hace cada pantalla y cómo ejecutar la app | Quien llega al proyecto por primera vez |
| [`GUIA_DISENO_FIGMA.md`](./GUIA_DISENO_FIGMA.md) | Especificación de diseño: paleta 60-30-10, glassmorphism, componentes y las pantallas de los dos roles con sus textos | El modelo o diseñador que trabaje en Figma |

**Orden de lectura sugerido:** `CONTEXTO_PROYECTO.md` → `LOGICA_DE_NEGOCIO.md` → `GUIA_DISENO_FIGMA.md`.

## Estado del proyecto

| Área | Estado |
|---|---|
| Operador: Login, Inicio, Inventarios, Conteo, Escáner, Mapa, Reportar defecto y Gestión | Implementado, con datos en SQLite |
| Administrador: Panel, Conteos, Programar, Revisión, Aprobar, Productos, Usuarios y Bodegas | Implementado, con datos en SQLite |
| Reglas de negocio `RN-01` a `RN-66` | Implementadas y probadas (`npm test`) |
| Cámara del escáner, GPS y acelerómetro | Escritos; falta probarlos en un teléfono |
| Servidor y datos compartidos entre teléfonos | Pendiente: hoy cada teléfono tiene su propia base |

Los límites y decisiones pendientes están en `LOGICA_DE_NEGOCIO.md`, sección 11.2.

## Cómo ejecutar

```bash
npm install
npx expo start -c
npm test
```

Abre la app en **Expo Go** o en la app de desarrollo e inicia sesión con `estudiante@uleam.edu.ec` / `123456` (operador) o `admin@uleam.edu.ec` / `admin123` (administrador). La cámara, la ubicación y el acelerómetro funcionan en un teléfono físico; en el navegador (`npm run web`) el escáner usa la entrada manual y el acelerómetro no está disponible. `expo-camera` es una dependencia nueva: la app de desarrollo hay que generarla otra vez.

## Convenciones de la documentación

- **Estados:** *Implementada* (funciona y está probada), *Parcial* (existe pero no influye en el resto) y *Límite conocido* (se dejó así en el prototipo).
- **Reglas:** se citan por su identificador (`RN-17`) en los documentos, el código y las pruebas.
- **Nombres:** las pantallas se nombran como en el código. Ojo: `solicitudScreen.jsx` contiene **Inventarios** y `perfilScreen.jsx` contiene **Gestión**.

*Última actualización: 10 de diciembre de 2026.*
