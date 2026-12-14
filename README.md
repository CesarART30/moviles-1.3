# Inventrex

Aplicación móvil híbrida para el control de inventario físico en bodegas, desarrollada para la
asignatura *Aplicaciones Móviles Híbridas* (ULEAM, Facultad de Ciencias de la Vida y Tecnología).

El repositorio tiene **dos mitades independientes**:

| Carpeta | Qué es | Cómo se levanta |
|---|---|---|
| [`backend/`](./backend) | API REST en Laravel 12 (PHP) con PostgreSQL. Aquí viven las reglas de negocio y los datos | `docker compose up -d` |
| [`frontend/`](./frontend) | La app móvil en React Native + Expo | `npx expo start` |

Además:

| Carpeta | Qué contiene |
|---|---|
| [`docs/`](./docs) | Documentación de todo el sistema: contexto, reglas de negocio y guía de diseño |
| [`practica-api-laravel/`](./practica-api-laravel) | Práctica aparte: una API en Laravel con su propia app de Expo |

---

## Cómo ejecutarlo

Hacen falta **las dos mitades a la vez**, cada una en su terminal.

**1. El servidor** (necesita Docker con el plugin `compose`):

```bash
cd backend
docker compose up -d --build   # la primera vez; después basta `docker compose up -d`
curl http://localhost:8000/salud
# {"ok":true,"servicio":"inventrex","ahora":...}
```

La lista de rutas sale con `docker compose exec api php artisan route:list` y está explicada en
[`backend/README.md`](./backend/README.md).

**2. La app:**

```bash
cd frontend
npm install
npx expo start
```

Escanea el QR con **Expo Go** o pulsa `w` para abrirla en el navegador. La app toma la IP de la
PC desde Expo, así que **no hay que configurar ninguna URL**; el celular y la PC solo tienen que
estar en la misma red Wi-Fi.

**3. Entrar:**

| Rol | Correo | Contraseña |
|---|---|---|
| Operador | `estudiante@uleam.edu.ec` | `123456` |
| Administrador | `admin@uleam.edu.ec` | `admin123` |

Para volver al estado inicial: *Más → Restablecer datos de ejemplo* (como administrador).

## Pruebas

Cada mitad tiene las suyas:

```bash
cd backend  && docker compose run --rm pruebas  # 51 (PHPUnit): reglas de negocio y API
cd backend  && bash tests/e2e.sh                # 55: recorrido end-to-end por HTTP
cd frontend && npm test                         # 17: reglas puras y práctica de solicitudes
```

## Por dónde empezar a leer

1. [`docs/CONTEXTO_PROYECTO.md`](./docs/CONTEXTO_PROYECTO.md) — qué hace la app, cómo está organizada y qué hace cada pantalla.
2. [`docs/LOGICA_DE_NEGOCIO.md`](./docs/LOGICA_DE_NEGOCIO.md) — las reglas `RN-01` a `RN-66` en detalle.
3. [`backend/README.md`](./backend/README.md) — el servidor: rutas, contrato de las respuestas y configuración.
4. [`docs/GUIA_DISENO_FIGMA.md`](./docs/GUIA_DISENO_FIGMA.md) — el sistema visual.

> **Convención de rutas en la documentación:** las que empiezan por `src/`, `assets/` o
> `informe/` son relativas a `frontend/`; las que empiezan por `backend/`, `docs/` o
> `practica-api-laravel/`, a la raíz del repositorio.
