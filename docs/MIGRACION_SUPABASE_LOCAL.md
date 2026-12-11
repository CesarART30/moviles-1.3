# Migrar Inventrex a Supabase local

Cómo pasar la app de SQLite (dentro del celular) a un Supabase que corre en tu PC con Docker. La idea es que las pantallas casi no se enteren: `repo.js` conserva los mismos nombres y las mismas respuestas `{ ok, titulo, mensaje }`.

> **Estado (10 dic 2026): este plan NO se siguió.** En su lugar se escribió un backend propio en
> Python (FastAPI + PostgreSQL), que está en [`../backend/`](../backend/README.md) y ya funciona.
> La idea de fondo es la misma —`repo.js` conserva los nombres y las respuestas `{ ok, titulo, mensaje }`,
> las reglas se van al servidor y las contraseñas pasan a tener hash— pero la ejecución cambió:
> en vez de funciones SQL (RPC) en Supabase, las reglas son servicios de Python con sus pruebas.
> El documento queda como referencia de la alternativa que se evaluó. El SQL de esta guía nunca se
> corrió contra un Postgres real.

## 1. En corto

| Pieza | Hoy | Después |
|---|---|---|
| Datos | `solicitudes.db` en el celular (expo-sqlite) | Postgres de Supabase, en tu PC |
| Reglas (RN-xx) | `repo.js`, dentro del celular | Funciones SQL (RPC) en el servidor. `inventario.js` se queda para avisar rápido en pantalla |
| Login | Tabla `usuarios` con la clave en texto plano (RN-66) | Supabase Auth: la clave se guarda con hash |
| Fotos de reportes | Ruta local del celular | Storage, en un bucket privado |
| Cerrar conteos vencidos (RN-64) | `setInterval` de 15 s en la app | Igual por ahora, llamando a la función `sincronizar` |
| Restablecer datos de ejemplo | Botón del Panel | `supabase db reset` |
| Pantallas y navegación | — | No se tocan, salvo 3 (sección 8) |

Cómo viaja una acción después de migrar:

```
pantalla → hacer(aprobarAjuste(db, id)) → db.rpc('aprobar_ajuste')
        → Postgres revisa las reglas y guarda todo o nada
        ← { ok, titulo, mensaje } ← la misma alerta de siempre
```

Decisiones de arranque (se cambian después si hace falta):

- **Solo con conexión.** Hoy la app funciona sin internet; con Supabase necesita ver tu PC en la red. El modo sin conexión queda fuera.
- **`usuarios.id` sigue siendo un número.** El `uuid` de Auth vive aparte, en `usuarios.auth_id`. Así ninguna pantalla se entera.
- **Las fechas siguen en milisegundos** (`bigint`), como hoy, y `inventario.js` no cambia. Manda el reloj del servidor.
- **Nombres en `snake_case`** en la base (`bodega_id`) y un conversor a `camelCase` en la app (`bodegaId`).
- **Nadie escribe directo en las tablas.** Todo cambio pasa por una función con sus reglas.

## 2. Antes de empezar

1. **Docker Desktop** instalado y abierto (Supabase local corre en contenedores).
2. **Node 20 o más** (ya lo tienes por Expo).
3. **CLI de Supabase.** Lo más simple es `npx supabase …` (no instala nada global). Alternativa en Windows con Scoop:

   ```powershell
   scoop bucket add supabase https://github.com/supabase/scoop-bucket.git
   scoop install supabase
   ```

4. PC y celular en la **misma red Wi-Fi**.

Primer arranque, desde la raíz del proyecto:

```bash
npx supabase init     # crea la carpeta supabase/ con config.toml
npx supabase start    # la primera vez baja varias imágenes y tarda
npx supabase status   # vuelve a mostrar las URLs y las llaves cuando las necesites
```

`start` imprime, entre otras cosas, Studio (`http://127.0.0.1:54323`), la API (`http://127.0.0.1:54321`), la base (`postgresql://postgres:postgres@127.0.0.1:54322/postgres`) y las llaves **Publishable** (`sb_publishable_…`) y **Secret** (`sb_secret_…`).

> La llave *Publishable* es la que usa la app. La *Secret* y la clave de la base **nunca** van en la app ni en git.

Un cambio en `supabase/config.toml` (después: `npx supabase stop` y `npx supabase start`):

```toml
[auth]
enable_signup = false      # nadie se registra solo; los crea el administrador (RN-65)
```

## 3. Orden de trabajo

| Fase | Qué se hace | Listo cuando… |
|---|---|---|
| 0 | Docker, `supabase init`, `supabase start` | Studio abre en `http://127.0.0.1:54323` |
| 1 | Migración 1: tablas, ayudas y vistas (sección 4) | `npx supabase db reset` termina sin errores y Studio muestra las 8 tablas y las 6 vistas |
| 2 | Migración 2: seguridad (sección 5) | `db reset` sigue sin errores y, ya con los usuarios de la Fase 4, el operador no ve reportes ajenos ni puede escribir directo en una tabla |
| 3 | Migración 3: reglas como funciones (sección 6) | Cada comando de la tabla de la sección 6 existe y devuelve `{ ok, titulo, mensaje }` |
| 4 | `seed.sql`: usuarios, bodegas, productos, conteos… (sección 7) | Tras un `db reset`, el Panel muestra lo de siempre: 41 productos en Bodega A y un conteo en curso con 15 % |
| 5 | Cliente: `supabase.js`, `repo.js` y `AppContext` (sección 8) | Entras con el admin y las pantallas cargan |
| 6 | Fotos y crear usuarios (sección 9) | Un reporte con foto se ve desde el admin y un usuario nuevo puede iniciar sesión |
| 7 | Celular real y pruebas (secciones 10 y 11) | El APK de desarrollo abre la app contra tu PC y pasan las pruebas |

Cada migración se crea con `npx supabase migration new <nombre>` (genera `supabase/migrations/<fecha>_<nombre>.sql`) y se aplica con `npx supabase db reset`.

## 4. Migración 1: esquema

Las mismas tablas de `esquema.js`, con los mismos nombres pero en `snake_case`. Lo nuevo: `auth_id`, `boolean` en vez de 0/1, y algunas reglas que ya eran validaciones de `repo.js` ahora son restricciones de la base.

```sql
-- ============ Tablas ============
create table public.bodegas (
  id        bigint generated by default as identity primary key,
  nombre    text not null,
  categoria text not null,
  jefe_id   bigint,                       -- la FK se agrega abajo (bodegas y usuarios se apuntan entre sí)
  pasillos  int not null check (pasillos between 1 and 8),
  estantes  int not null check (estantes between 1 and 10),
  niveles   int not null check (niveles  between 1 and 5)
);
create unique index bodegas_nombre_uq on public.bodegas (lower(nombre));

create table public.usuarios (
  id        bigint generated by default as identity primary key,
  auth_id   uuid unique references auth.users (id) on delete cascade,   -- el login vive en Auth; aquí ya no hay clave
  nombre    text not null,
  correo    text not null,
  rol       text not null check (rol in ('Operador', 'Administrador')),
  bodega_id bigint references public.bodegas (id) on delete set null,
  activo    boolean not null default true
);
create unique index usuarios_correo_uq on public.usuarios (lower(correo));
alter table public.bodegas
  add constraint bodegas_jefe_fk foreign key (jefe_id) references public.usuarios (id) on delete set null;

create table public.productos (
  id        bigint generated by default as identity primary key,
  codigo    text not null unique,                                          -- PRD-001… (RN-13)
  sku       text,
  barras    text not null unique check (barras ~ '^[0-9]{13}$'),           -- RN-42
  nombre    text not null,
  categoria text not null,
  bodega_id bigint not null references public.bodegas (id),
  ubicacion text check (ubicacion ~ '^P[0-9]+-E[0-9]+-N[0-9]+$'),          -- P1-E01-N1
  stock     int not null default 0 check (stock >= 0),
  minimo    int not null default 0,
  activo    boolean not null default true
);
create index on public.productos (bodega_id);

create table public.asignaciones (
  id          bigint generated by default as identity primary key,
  producto_id bigint not null references public.productos (id) on delete cascade,
  desde       text,
  hasta       text not null,
  usuario_id  bigint not null references public.usuarios (id),
  creado_en   bigint not null
);
create index on public.asignaciones (usuario_id, creado_en desc);

create table public.conteos (
  id              bigint generated by default as identity primary key,
  bodega_id       bigint not null references public.bodegas (id),
  responsable_id  bigint not null references public.usuarios (id),
  inicio          bigint not null,
  fin             bigint not null,
  alcance         text not null check (alcance in ('toda', 'categoria', 'seleccion')),
  categoria       text,
  ciego           boolean not null default false,
  estado          text not null check (estado in ('Programado', 'En curso', 'Por revisar', 'Revisado')),
  iniciado_en     bigint,
  finalizado_en   bigint,
  cierre          text check (cierre in ('operador', 'tiempo')),
  motivo_reconteo text,
  reabierto_desde bigint,
  reabierto_hasta bigint,
  aprobado_por    bigint references public.usuarios (id),
  aprobado_en     bigint,
  check (fin > inicio and fin - inicio <= 8 * 3600 * 1000)                 -- RN-33: máximo 8 h
);
create index on public.conteos (bodega_id, estado);
create index on public.conteos (responsable_id, estado);

create table public.lineas (
  id          bigint generated by default as identity primary key,
  conteo_id   bigint not null references public.conteos (id) on delete cascade,
  producto_id bigint not null references public.productos (id),
  sistema     int not null,
  contado     int check (contado >= 0),
  previo      int,
  observacion text,
  automatico  boolean not null default false,
  marcado     boolean not null default false,
  unique (conteo_id, producto_id)
);

create table public.reportes (
  id           bigint generated by default as identity primary key,
  producto_id  bigint not null references public.productos (id),
  tipo         text not null,
  unidades     int not null check (unidades >= 1),
  descripcion  text not null,
  conteo_id    bigint references public.conteos (id) on delete set null,
  foto         text,                                  -- ruta dentro del bucket fotos-reportes (sección 9)
  latitud      double precision,
  longitud     double precision,
  usuario_id   bigint not null references public.usuarios (id),
  creado_en    bigint not null,
  estado       text not null default 'En revisión' check (estado in ('En revisión', 'Aprobado', 'Rechazado')),
  motivo       text,
  decidido_por bigint references public.usuarios (id),
  decidido_en  bigint
);

create table public.actividad (
  id        bigint generated by default as identity primary key,
  texto     text not null,
  creado_en bigint not null
);

-- ============ Ayudas ============
-- hora del servidor en ms (la app guarda todo en ms)
create function public.ahora_ms() returns bigint language sql stable
as $$ select (extract(epoch from now()) * 1000)::bigint $$;

-- "Dic 10", igual que fechaCorta() de inventario.js
create function public.fecha_corta(p_ms bigint) returns text language sql stable
as $$ select (array['Ene','Feb','Mar','Abr','May','Jun','Jul','Ago','Sep','Oct','Nov','Dic'])[extract(month from t)::int]
             || ' ' || extract(day from t)::int
      from (select to_timestamp(p_ms / 1000.0) at time zone 'America/Guayaquil' as t) x $$;

-- la respuesta de siempre: { ok, titulo, mensaje }
create function public.falla(p_titulo text, p_mensaje text) returns jsonb language sql immutable
as $$ select jsonb_build_object('ok', false, 'titulo', p_titulo, 'mensaje', p_mensaje) $$;

create function public.ok(p_extra jsonb default '{}') returns jsonb language sql immutable
as $$ select jsonb_build_object('ok', true) || p_extra $$;

-- quién llama y si es admin (security definer para no caer en un bucle con RLS)
create function public.mi_id() returns bigint language sql stable security definer set search_path = ''
as $$ select id from public.usuarios where auth_id = (select auth.uid()) and activo $$;

create function public.es_admin() returns boolean language sql stable security definer set search_path = ''
as $$ select exists (select 1 from public.usuarios
                     where auth_id = (select auth.uid()) and activo and rol = 'Administrador') $$;

-- ============ Vistas: los mismos SELECT_* de repo.js ============
-- security_invoker: cada quien ve solo lo que le permite su RLS.
-- Si luego agregas una columna a una tabla, hay que recrear su vista (create or replace view).
create view public.v_usuarios with (security_invoker = true) as
  select u.id, u.auth_id, u.nombre, u.correo, u.rol, u.bodega_id, u.activo, b.nombre as bodega
  from public.usuarios u left join public.bodegas b on b.id = u.bodega_id;

create view public.v_bodegas with (security_invoker = true) as
  select b.*, u.nombre as jefe
  from public.bodegas b left join public.usuarios u on u.id = b.jefe_id;

create view public.v_productos with (security_invoker = true) as
  select p.*, b.nombre as bodega
  from public.productos p join public.bodegas b on b.id = p.bodega_id;

create view public.v_conteos with (security_invoker = true) as
  select c.*, b.nombre as bodega, b.categoria as categoria_bodega, b.pasillos, b.estantes, b.niveles,
         u.nombre as responsable
  from public.conteos c
  join public.bodegas b on b.id = c.bodega_id
  join public.usuarios u on u.id = c.responsable_id;

create view public.v_lineas with (security_invoker = true) as
  select l.*, p.codigo, p.nombre, p.ubicacion, p.barras, p.activo,
         c.bodega_id, c.inicio, c.estado, c.ciego, u.nombre as responsable
  from public.lineas l
  join public.productos p on p.id = l.producto_id
  join public.conteos c on c.id = l.conteo_id
  join public.usuarios u on u.id = c.responsable_id;

create view public.v_reportes with (security_invoker = true) as
  select r.*, p.nombre as producto, p.codigo as codigo_producto, p.ubicacion, p.stock,
         b.nombre as bodega, u.nombre as reportado_por
  from public.reportes r
  join public.productos p on p.id = r.producto_id
  join public.bodegas b on b.id = p.bodega_id
  join public.usuarios u on u.id = r.usuario_id;
```

## 5. Migración 2: seguridad

Regla simple: **leer** lo permite RLS; **escribir** solo se hace a través de las funciones de la sección 6.

```sql
-- lectura: cualquier usuario activo ve estas tablas (el "select" hace que se evalúe una sola vez por consulta)
do $$
declare t text;
begin
  foreach t in array array['usuarios', 'bodegas', 'productos', 'asignaciones', 'conteos', 'lineas'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('create policy leer on public.%I for select to authenticated using ((select public.mi_id()) is not null)', t);
  end loop;
end $$;

alter table public.reportes enable row level security;     -- RN-58: el operador solo ve los suyos
create policy leer on public.reportes for select to authenticated
  using (public.es_admin() or usuario_id = (select public.mi_id()));

alter table public.actividad enable row level security;    -- la actividad reciente es del Panel (admin)
create policy leer on public.actividad for select to authenticated using (public.es_admin());

-- sin políticas de escritura nadie inserta, edita ni borra; además se quitan los permisos por si acaso
revoke insert, update, delete, truncate on all tables in schema public from anon, authenticated;
revoke all on all tables in schema public from anon;
```

Al final de la migración 3 (y de cada migración que cree funciones):

```sql
revoke execute on all functions in schema public from public, anon;
grant  execute on all functions in schema public to authenticated;
revoke execute on function public.cerrar_conteo(bigint, text) from authenticated;   -- interna: solo la llaman otras funciones
```

## 6. Migración 3: reglas como funciones

Cada comando de `repo.js` pasa a una función SQL. Siempre igual: revisa quién llama (`mi_id()` / `es_admin()`), revisa las reglas **antes** de escribir, y devuelve `falla(...)` con el **texto exacto** que hoy sale en `repo.js` (también están en `LOGICA_DE_NEGOCIO.md`). Así la app muestra las mismas alertas. Ya no se recibe el id del usuario ni la hora desde la app: la función usa `mi_id()` y `ahora_ms()`.

### Qué función reemplaza a qué

**Comandos** (escriben):

| `repo.js` | Función | Reglas que cuida |
|---|---|---|
| `iniciarSesion` | Auth `signInWithPassword` y luego leer `v_usuarios` | «Credenciales incorrectas», «Usuario inactivo» |
| `guardarUsuario` | Edge Function `usuarios` (sección 9) + SQL `validar_usuario` y `guardar_usuario` | RN-50, RN-65 (6+ caracteres), correo `@uleam.edu.ec`, correo duplicado, siempre un admin activo |
| `cambiarActivoUsuario` | `cambiar_activo_usuario(p_id, p_activo)` | RN-50, no desactivarse a sí mismo, último admin |
| `guardarBodega` | `guardar_bodega(p_datos)` | Nombre único, 1–8 / 1–10 / 1–5, RN-45 |
| `guardarProducto` | `guardar_producto(p_datos)` | RN-13 (código correlativo, con `pg_advisory_xact_lock`), RN-41, RN-42, RN-63, ubicación válida |
| `cambiarActivoProducto` | `cambiar_activo_producto(p_id, p_activo)` | RN-43 |
| `asignarUbicacion` | `asignar_ubicacion(p_datos)` | RN-28, RN-30; guarda producto, historial y actividad |
| `programarConteo` | `programar_conteo(p_datos, p_editando)` | RN-33, RN-46, RN-48, bodega y responsable ocupados, congela el alcance en `lineas` |
| `cancelarConteo` | `cancelar_conteo(p_id)` | RN-48 (las líneas se borran en cascada) |
| `iniciarConteo` | `iniciar_conteo(p_id)` | RN-47 (stock del momento, quita inactivos, suma nuevos) |
| `guardarLinea` | `guardar_linea(p_datos)` | RN-51, RN-23 (observación desde 20 %), en reconteo solo los marcados |
| `finalizarConteo` | `finalizar_conteo(p_id)` — **ejemplo abajo** | RN-25, RN-26 |
| `sincronizar` | `sincronizar()` — **ejemplo abajo** | RN-26, RN-53, RN-64 |
| `aprobarAjuste` | `aprobar_ajuste(p_id)` — **ejemplo abajo** | RN-53, RN-54 |
| `pedirReconteo` | `pedir_reconteo(p_id, p_productos, p_motivo)` | RN-55 |
| `crearReporte` | `crear_reporte(p_datos)` | RN-52 (sin tope en conteo ciego), RN-57, RN-59; la foto debe estar en la carpeta del usuario |
| `aprobarReporte` / `rechazarReporte` | `aprobar_reporte(p_id)` / `rechazar_reporte(p_id, p_motivo)` | RN-56; la baja descuenta stock |
| `restablecerEjemplo` | Se elimina (`supabase db reset`) | Se quita el botón de `admin/panel.jsx` |

**Lecturas** (se quedan casi iguales, sobre las vistas):

| `repo.js` | Cómo queda |
|---|---|
| `listarUsuarios`, `obtenerUsuario` | `v_usuarios` |
| `listarBodegas`, `obtenerBodega`, `totalesAdmin` | `v_bodegas` y `v_productos`; los totales se siguen sumando en JS |
| `obtenerProducto`, `buscarPorBarras`, `listarProductos`, `validarEscaneo` | `v_productos` (filtro y orden como hoy, en JS) |
| `proximoCodigo` | función `proximo_codigo()` (la misma que usa `guardar_producto`) |
| `ultimasAsignaciones` | `asignaciones` con el producto incluido; se aplana en JS |
| `listarConteos`, `obtenerConteo`, `contarAlcance` | `v_conteos`, `v_lineas` y `v_productos` |
| `listarReportes`, `obtenerReporte` | `v_reportes` (el `codigo` REP-001 se sigue armando en JS) |
| `ultimosPorBodega`, `datosPanel`, `datosMapa`, `datosInicio` | Igual que hoy: se arman en JS con las lecturas de arriba |

### Cuatro funciones de ejemplo (el molde de las demás)

```sql
-- RN-25 / RN-26: lo que no se contó queda en 0 (o conserva su valor anterior si era un reconteo)
create function public.cerrar_conteo(p_id bigint, p_cierre text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  c     public.conteos%rowtype;
  ahora bigint := public.ahora_ms();
begin
  select * into c from public.conteos where id = p_id;
  if c.estado = 'Programado' then
    update public.lineas l set sistema = p.stock
      from public.productos p where l.conteo_id = p_id and p.id = l.producto_id;
  end if;
  update public.lineas
     set contado = coalesce(previo, 0), automatico = case when previo is null then true else automatico end
   where conteo_id = p_id and contado is null;
  update public.lineas set marcado = false, previo = null where conteo_id = p_id;
  update public.conteos
     set estado = 'Por revisar', finalizado_en = least(ahora, coalesce(c.reabierto_hasta, c.fin)), cierre = p_cierre
   where id = p_id;
end $$;

create function public.finalizar_conteo(p_id bigint) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  c        public.conteos%rowtype;
  v_bodega text;
  v_resp   text;
begin
  select * into c from public.conteos where id = p_id for update;        -- candado: nadie más lo cambia a la vez
  if c.estado is distinct from 'En curso' or c.responsable_id is distinct from public.mi_id() then
    return public.falla('Acción no permitida', 'Este conteo ya no se puede finalizar.');
  end if;
  select nombre into v_bodega from public.bodegas  where id = c.bodega_id;
  select nombre into v_resp   from public.usuarios where id = c.responsable_id;
  perform public.cerrar_conteo(p_id, 'operador');
  insert into public.actividad (texto, creado_en)
    values (v_resp || ' finalizó el conteo de ' || v_bodega, public.ahora_ms());
  return public.ok();
end $$;

-- cierra solos los conteos cuyo tiempo se agotó, hayan empezado o no (RN-26, RN-53, RN-64). Devuelve cuántos cerró.
create function public.sincronizar() returns int
language plpgsql security definer set search_path = '' as $$
declare
  c     record;
  n     int := 0;
  ahora bigint := public.ahora_ms();
begin
  for c in
    select co.id, b.nombre as bodega
    from public.conteos co join public.bodegas b on b.id = co.bodega_id
    where (co.estado = 'En curso'   and coalesce(co.reabierto_hasta, co.fin) <= ahora)
       or (co.estado = 'Programado' and co.fin <= ahora)
    for update of co
  loop
    perform public.cerrar_conteo(c.id, 'tiempo');
    insert into public.actividad (texto, creado_en) values ('Se agotó el tiempo del conteo de ' || c.bodega, ahora);
    n := n + 1;
  end loop;
  return n;
end $$;

create function public.aprobar_ajuste(p_id bigint) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  c        public.conteos%rowtype;
  v_bodega text;
  anterior bigint;
begin
  if not public.es_admin() then
    return public.falla('Acción no permitida', 'Solo el administrador puede aprobar ajustes.');
  end if;
  select * into c from public.conteos where id = p_id for update;        -- dos admins a la vez: el segundo ve el estado ya cambiado
  if c.estado is distinct from 'Por revisar' then
    return public.falla('Acción no permitida', 'Este conteo no está esperando revisión.');
  end if;
  select nombre into v_bodega from public.bodegas where id = c.bodega_id;

  select min(inicio) into anterior from public.conteos                    -- RN-54
   where bodega_id = c.bodega_id and estado = 'Por revisar' and inicio < c.inicio;
  if anterior is not null then
    return public.falla('Hay un conteo anterior sin revisar',
      'Revisa primero el conteo de ' || v_bodega || ' del ' || public.fecha_corta(anterior) || '.');
  end if;
  if not exists (select 1 from public.lineas where conteo_id = p_id and not automatico) then   -- RN-53
    return public.falla('Conteo sin productos contados', 'Nadie contó ningún producto. Solicita un reconteo.');
  end if;

  update public.productos p set stock = l.contado
    from public.lineas l where l.conteo_id = p_id and l.producto_id = p.id;
  update public.conteos
     set estado = 'Revisado', aprobado_por = public.mi_id(), aprobado_en = public.ahora_ms()
   where id = p_id;
  insert into public.actividad (texto, creado_en) values ('Ajuste aprobado en ' || v_bodega, public.ahora_ms());
  return public.ok();
end $$;
```

Para pasar un formulario completo (por ejemplo `programar_conteo`) se manda **un solo `jsonb`** con las mismas llaves que ya arma la pantalla (`bodegaId`, `responsableId`, `inicio`, `fin`, `alcance`, `seleccion`…), y la función lo lee con `(p_datos->>'bodegaId')::bigint`.

Más adelante, para no depender de la app abierta, `sincronizar` puede correr sola cada minuto con la extensión `pg_cron` (`create extension pg_cron;` y luego `select cron.schedule('sincronizar', '* * * * *', 'select public.sincronizar()');`).

## 7. Datos de ejemplo (`supabase/seed.sql`)

`supabase db reset` borra la base, aplica las migraciones y corre `seed.sql`: queda en un solo comando lo que hoy hace el botón «Restablecer datos de ejemplo». Es una traducción de `src/data/seed.js`, con las fechas relativas a `now()` para que siempre haya un conteo en curso con tiempo.

Los usuarios se crean directo en Auth. Orden: bodegas (sin jefe) → usuarios → jefes → productos → conteos y líneas → reportes → asignaciones → actividad.

```sql
-- ayudas que viven solo mientras corre el seed
create function pg_temp.en(dias int, h int, m int default 0) returns bigint language sql as $$
  select (extract(epoch from (date_trunc('day', now() at time zone 'America/Guayaquil')
          + make_interval(days => dias, hours => h, mins => m)) at time zone 'America/Guayaquil') * 1000)::bigint $$;

create function pg_temp.demo_usuario(p_nombre text, p_correo text, p_clave text, p_rol text, p_bodega bigint, p_activo boolean)
returns void language plpgsql as $$
declare uid uuid := gen_random_uuid();
begin
  insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
                          raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
                          confirmation_token, recovery_token, email_change, email_change_token_new)
  values ('00000000-0000-0000-0000-000000000000', uid, 'authenticated', 'authenticated', p_correo,
          extensions.crypt(p_clave, extensions.gen_salt('bf')), now(),
          '{"provider":"email","providers":["email"]}', '{}', now(), now(), '', '', '', '');   -- vacíos, no NULL
  insert into auth.identities (id, user_id, provider_id, provider, identity_data, last_sign_in_at, created_at, updated_at)
  values (gen_random_uuid(), uid, uid::text, 'email',
          jsonb_build_object('sub', uid::text, 'email', p_correo, 'email_verified', true), now(), now(), now());
  insert into public.usuarios (auth_id, nombre, correo, rol, bodega_id, activo)
  values (uid, p_nombre, p_correo, p_rol, p_bodega, p_activo);
end $$;

-- bodegas (ids 1..4) y usuarios (ids 1..6), en el mismo orden que seed.js
insert into public.bodegas (nombre, categoria, pasillos, estantes, niveles) values
  ('Bodega A', 'Electrónica', 4, 6, 4), ('Bodega B', 'Textil', 3, 6, 4),
  ('Almacén C', 'Alimentos', 5, 6, 4),  ('Oficina D', 'Suministros', 2, 4, 3);

select pg_temp.demo_usuario('Administrador',      'admin@uleam.edu.ec',      '<clave>', 'Administrador', null, true);
select pg_temp.demo_usuario('Jose David Pacheco', 'estudiante@uleam.edu.ec', '<clave>', 'Operador',      1,    true);
-- … los otros 4 igual. Nombres, correos, bodegas y las claves de ejemplo están en src/data/seed.js

update public.bodegas set jefe_id = 3 where id = 1;     -- jefes de seed.js: 3, 4, 5 y 6
update public.bodegas set jefe_id = 4 where id = 2;
update public.bodegas set jefe_id = 5 where id = 3;
update public.bodegas set jefe_id = 6 where id = 4;

-- productos: los 19 con nombre (NOMBRADOS en seed.js) + 35 de la Bodega A (ids 20…54).
-- El EAN-13 con dígito de control (función ean() de seed.js) se pasa a una función SQL; el Mouse usa '7861234500064'.

-- conteos: uno por bloque. Ejemplo, el que está en curso (15 %):
do $$
declare
  v_fin bigint := (ceil((public.ahora_ms() + 120 * 60000) / 3600000.0) * 3600000)::bigint;   -- hora redonda, 2 a 3 h desde ahora
  v_id  bigint;
begin
  insert into public.conteos (bodega_id, responsable_id, inicio, fin, alcance, estado, iniciado_en)
  values (1, 2, v_fin - 360 * 60000, v_fin, 'seleccion', 'En curso', v_fin - 355 * 60000) returning id into v_id;
  insert into public.lineas (conteo_id, producto_id, sistema, contado, observacion) values
    (v_id, 1, 40, 34, null), (v_id, 5, 60, 60, null),
    (v_id, 6, 50, 38, 'Hay 12 unidades en tránsito a Bodega B.'),
    (v_id, 7, 30, 39, 'Llegó un lote sin registrar.'), (v_id, 8, 20, null, null);
end $$;

-- reportes, asignaciones y actividad: un insert por cada run(...) de seed.js (usando pg_temp.en(...) y ahora_ms())

-- al final, que los contadores sigan después de los ids puestos a mano
select setval(pg_get_serial_sequence('public.productos', 'id'), (select max(id) from public.productos));
```

Si algún día el inicio de sesión de los usuarios del seed falla (Auth cambia por dentro entre versiones), el plan B es crearlos con la API de administración (`auth.admin.createUser`, con `email_confirm: true`) en un script de Node que corra después del `db reset`.

## 8. Cliente en la app

Lo único nuevo que se instala: `npx expo install @supabase/supabase-js` (ya tienes `expo-sqlite`, que guarda la sesión). Si al arrancar sale un error de `URL`, instala también `react-native-url-polyfill` e impórtalo en la primera línea de `supabase.js`.

`.env.local` (ya está en `.gitignore`; después de cambiarlo reinicia con `npx expo start -c`):

```
EXPO_PUBLIC_SUPABASE_URL=http://192.168.1.50:54321            # la IP de tu PC (sección 10), no 127.0.0.1
EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY=sb_publishable_xxxxxxxx   # la llave Publishable de `supabase status`
```

`src/data/supabase.js` (nuevo):

```js
import 'expo-sqlite/localStorage/install';          // localStorage sobre SQLite: ahí queda la sesión
import { AppState } from 'react-native';
import { createClient } from '@supabase/supabase-js';

export const supabase = createClient(
    process.env.EXPO_PUBLIC_SUPABASE_URL,
    process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
    { auth: { storage: localStorage, autoRefreshToken: true, persistSession: true, detectSessionInUrl: false } },
);
// la sesión se renueva solo con la app a la vista
AppState.addEventListener('change', (s) => (s === 'active' ? supabase.auth.startAutoRefresh() : supabase.auth.stopAutoRefresh()));

// bodega_id → bodegaId, en todo lo que llega: así las pantallas no notan el cambio
const aCamel = (k) => k.replace(/_([a-z])/g, (_, c) => c.toUpperCase());
export const camel = (v) =>
    Array.isArray(v) ? v.map(camel)
    : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([k, x]) => [aCamel(k), camel(x)]))
    : v;

export const leer = async (consulta) => {              // lecturas: lanza si falla (useDatos ya lo maneja)
    const { data, error } = await consulta;
    if (error) throw error;
    return camel(data);
};
export const comando = async (llamada) => {           // escrituras: siempre { ok, titulo, mensaje }
    const { data, error } = await llamada;
    return error
        ? { ok: false, titulo: 'Sin conexión', mensaje: 'No se pudo completar la acción. Revisa tu conexión e inténtalo de nuevo.' }
        : camel(data);
};
```

`src/data/repo.js`: se reescribe función por función **con la misma firma** (importa `leer`, `comando` y `camel` de `supabase.js`). Los parámetros de más (`usuarioId`, `adminId`, `ahora`) se siguen recibiendo y se ignoran. El `db` que reciben es ahora el cliente de Supabase:

```js
export const listarUsuarios  = (db) => leer(db.from('v_usuarios').select('*').order('id'));
export const obtenerUsuario  = (db, id) => leer(db.from('v_usuarios').select('*').eq('id', id).maybeSingle());
export const aprobarAjuste   = (db, id) => comando(db.rpc('aprobar_ajuste', { p_id: id }));
export const programarConteo = (db, d, _ahora, editandoId = null) =>
    comando(db.rpc('programar_conteo', { p_datos: d, p_editando: editandoId }));
export const sincronizar     = async (db) => (await db.rpc('sincronizar')).data ?? 0;   // devuelve cuántos cerró

export async function iniciarSesion(db, correo, clave) {
    if (!correo?.trim() || !clave?.trim()) return falla('Datos incompletos', 'Por favor ingresa correo y contraseña.');
    const { data, error } = await db.auth.signInWithPassword({ email: correo.trim(), password: clave });
    if (error) return falla('Credenciales incorrectas', 'El correo o la contraseña son incorrectos.');
    const usuario = await leer(db.from('v_usuarios').select('*').eq('auth_id', data.user.id).maybeSingle());
    if (!usuario?.activo) {                              // inactivo: el RLS ni siquiera le deja leer su fila
        await db.auth.signOut();
        return falla('Usuario inactivo', 'Comunícate con el administrador.');
    }
    return ok({ usuario });
}
```

Se borran de `repo.js`: la cola `enFila`, `comando`/`transaccion` y `restablecerEjemplo` (cada función SQL ya es su propia transacción).

Otros archivos:

- **`AppContext.jsx`**: en vez de `abrirBaseLocal()`, `setDb(supabase)`; `salir` también llama `supabase.auth.signOut()`. La app sigue pidiendo login al abrir, como hoy.
- **`baseLocal.js`**: se queda **solo** para la tabla `solicitudes` de la práctica (la usa `SolicitudesContext.jsx`). Quítale la llamada a `migrar(...)` y el import de `esquema.js`.
- **`admin/panel.jsx`**: se quita el botón «Restablecer datos» (y su import de `restablecerEjemplo`).
- **`reporteScreen.jsx` y `admin/reportes.jsx`**: fotos (sección 9). Son las únicas pantallas que cambian de verdad.

## 9. Fotos y usuarios

### Fotos (Storage)

En `supabase/config.toml`:

```toml
[storage.buckets.fotos-reportes]
public = false
file_size_limit = "5MiB"
allowed_mime_types = ["image/jpeg", "image/png"]
```

Permisos (van en una migración; cada usuario tiene su carpeta `<usuario_id>/…`):

```sql
create policy "subir fotos propias" on storage.objects for insert to authenticated
  with check (bucket_id = 'fotos-reportes' and (storage.foldername(name))[1] = (select public.mi_id())::text);

create policy "ver fotos" on storage.objects for select to authenticated
  using (bucket_id = 'fotos-reportes'
         and (public.es_admin() or (storage.foldername(name))[1] = (select public.mi_id())::text));
```

En `reporteScreen.jsx`, antes de `crearReporte`, se sube la foto y se guarda **la ruta**, no la URI del celular:

```js
const bytes = await (await fetch(imagen)).arrayBuffer();          // imagen = uri local que ya existe hoy
const ruta = `${usuario.id}/${Date.now()}.jpg`;
const { error } = await supabase.storage.from('fotos-reportes').upload(ruta, bytes, { contentType: 'image/jpeg' });
if (error) return alertar('No se pudo subir la foto', 'Revisa tu conexión e inténtalo de nuevo.');
// … crearReporte(db, { …, foto: ruta })
```

Para **mostrar** una foto (miniatura del operador y detalle del admin) se pide una URL temporal:

```js
export const urlFoto = async (ruta) =>
    ruta ? (await supabase.storage.from('fotos-reportes').createSignedUrl(ruta, 3600)).data?.signedUrl ?? null : null;
// en el componente <Foto>:  useEffect(() => { urlFoto(r.foto).then(setUrl); }, [r.foto]);
```

> `fetch(uri).arrayBuffer()` es la forma que se usa en Expo, pero hay que **probarla en el celular** (Fase 7).

### Crear usuarios (RN-65)

Crear un usuario en Auth necesita la llave Secret, que **no puede estar en la app**. Por eso va en una Edge Function que corre en el servidor. La función solo toca Auth; las reglas (RN-50, correo, clave, duplicado, último admin) siguen en SQL (`validar_usuario` y `guardar_usuario`).

```bash
npx supabase functions new usuarios     # crea supabase/functions/usuarios/index.ts
npx supabase functions serve            # en otra terminal, déjala abierta mientras pruebas
```

```ts
import { createClient } from 'npm:@supabase/supabase-js@2';

const url = Deno.env.get('SUPABASE_URL')!;
const publica = Deno.env.get('SUPABASE_ANON_KEY') ?? JSON.parse(Deno.env.get('SUPABASE_PUBLISHABLE_KEYS') ?? '{}').default;
const secreta = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? JSON.parse(Deno.env.get('SUPABASE_SECRET_KEYS') ?? '{}').default;
const json = (b: unknown) => new Response(JSON.stringify(b), { headers: { 'Content-Type': 'application/json' } });

Deno.serve(async (req) => {
  // con el token de quien llama; así la base decide quién es y si es admin
  const yo = createClient(url, publica, { global: { headers: { Authorization: req.headers.get('Authorization') ?? '' } } });
  const admin = createClient(url, secreta);
  if (!(await yo.rpc('es_admin')).data) return json({ ok: false, titulo: 'Acción no permitida', mensaje: 'Solo el administrador puede hacer esto.' });

  const d = await req.json();                                         // { id?, nombre, correo, clave?, rol, bodegaId }
  const previa = (await yo.rpc('validar_usuario', { p_datos: d })).data;   // las reglas de guardarUsuario, sin escribir
  if (!previa?.ok) return json(previa);

  if (!d.id) {                                                        // crear
    const { data: nuevo, error } = await admin.auth.admin.createUser({ email: d.correo, password: d.clave, email_confirm: true });
    if (error) return json({ ok: false, titulo: 'No se pudo crear', mensaje: error.message });
    const r = (await yo.rpc('guardar_usuario', { p_datos: d, p_auth_id: nuevo.user.id })).data;
    if (!r?.ok) await admin.auth.admin.deleteUser(nuevo.user.id);     // deshacer si la base lo rechazó
    return json(r ?? { ok: false, titulo: 'No se pudo crear', mensaje: 'Inténtalo de nuevo.' });
  }
  // editar: guardar_usuario(p_datos, null) actualiza la fila; si cambió correo o clave, además
  // admin.auth.admin.updateUserById(auth_id, { email, password }) con el auth_id de esa fila
  return json((await yo.rpc('guardar_usuario', { p_datos: d, p_auth_id: null })).data);
});
```

Desde la app, `guardarUsuario` queda como `comando(db.functions.invoke('usuarios', { body: d }))` y `usuarios.jsx` no cambia.

## 10. Probar en el celular

1. Saca la IP de tu PC (`ipconfig`, la IPv4 del Wi-Fi) y ponla en `EXPO_PUBLIC_SUPABASE_URL`: `http://<IP>:54321`.
2. Si el celular no conecta, abre el puerto 54321 en el Firewall de Windows (red privada). Prueba rápida: la misma IP con el puerto 54323 en el navegador del celular debe abrir Studio.
3. En el emulador de Android, la PC se ve como `http://10.0.2.2:54321`.
4. Android bloquea `http://` en las apps de producción. En el APK de desarrollo que ya usan debería funcionar; si no, hay que permitir tráfico sin cifrar con el plugin `expo-build-properties` (`usesCleartextTraffic`) — **verificar en el celular**.

## 11. Pruebas

- Los 10 casos de `repo.test.js` (datos de ejemplo, conteo en curso, tiempo agotado, aprobar y reconteo, programar/editar/cancelar, reportes, catálogo, usuarios y bodegas, mapa, comandos a la vez) son la lista de lo que hay que repetir: mismos pasos y mismas expectativas, pero contra el Supabase local, iniciando sesión como admin y como operador del seed.
- Mientras tanto `npm test` (SQLite) se queda; se retira cuando las nuevas pasen.
- **El reloj ya no se puede mover desde la prueba** (manda el del servidor). Los casos de tiempo (tiempo agotado, iniciar antes de la hora) se arman editando las fechas del conteo con la llave Secret, solo en la prueba y desde una variable de entorno, nunca escrita en un archivo.
- «Comandos a la vez» cambia: ahora lo garantiza Postgres (`for update`). La prueba lanza dos `aprobar_ajuste` juntos y espera que solo uno devuelva `ok`.
- Opcional: `npx supabase test db` corre pruebas pgTAP directo sobre las funciones SQL.

## 12. Riesgos y decisiones abiertas

| Tema | Cómo arranca | Cuándo conviene cambiarlo |
|---|---|---|
| Sin conexión | La app deja de funcionar sin red | Si el negocio pide trabajar sin internet: cola de acciones pendientes |
| Reloj | Manda el del servidor; el cronómetro de la app usa el del celular. Si difieren, la app puede ofrecer «Iniciar» y el servidor decir «Aún no empieza» | Pedir la hora al servidor al abrir y corregir la diferencia |
| Zona horaria | `America/Guayaquil` fija en `fecha_corta` y en el chequeo de «fecha pasada» | — |
| Conteo ciego (RN-52) | Solo se oculta en pantalla: `v_lineas` sí entrega `sistema` | Función que devuelva `sistema` en `null` mientras el conteo ciego esté en curso |
| Correos | Cualquier usuario activo puede leer la tabla `usuarios` | Vista pública sin correo |
| Mucha data | PostgREST corta en 1000 filas por consulta. Hoy sobra (~100 líneas), pero `listarConteos` y `datosMapa` traen todas las líneas | Resumir en SQL (`sum`/`count` por conteo) |
| Códigos PRD / REP | `proximo_codigo()` con candado (`pg_advisory_xact_lock`); `REP-001` sale del id | — |
| Contraseñas | Con Supabase Auth se acaba el límite RN-66 (texto plano) | — |
| Cerrar conteos vencidos | La app llama `sincronizar` cada 15 s | `pg_cron` cada minuto |
| Fechas | `bigint` en ms | `timestamptz`, si algún día se hacen reportes directo en SQL |

## 13. Limpieza y comandos

Al terminar la migración:

- Se pueden borrar `src/data/esquema.js`, `seed.js` y `repo.test.js` (cuando las pruebas nuevas ya pasen) y `src/data/inventarios.js` (hoy ya no lo importa nadie).
- Hay que poner al día las docs: `LOGICA_DE_NEGOCIO.md` (RN-66 deja de ser un límite) y `CONTEXTO_PROYECTO.md` / `README.md` (hablan de SQLite en el celular).

```bash
npx supabase start              # prender
npx supabase stop               # apagar (conserva los datos; --no-backup los borra)
npx supabase status             # URLs y llaves
npx supabase db reset           # borra todo y vuelve a cargar migraciones + seed
npx supabase migration new x    # migración nueva
npx supabase db diff -f x       # migración con lo que cambiaste a mano en Studio
npx supabase functions serve    # Edge Functions en local
```

Para llevarlo a un proyecto en la nube más adelante:

```bash
npx supabase login
npx supabase link --project-ref <ref>
npx supabase db push            # sube las migraciones. Nunca con --include-seed en producción
```
