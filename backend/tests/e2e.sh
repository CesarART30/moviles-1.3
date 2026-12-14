#!/usr/bin/env bash
# Pruebas end-to-end: recorre por HTTP lo que hacen el operador y el administrador en la app,
# contra un servidor ya levantado (con su PostgreSQL). Necesita curl y jq.
#
#   bash tests/e2e.sh                         # contra http://localhost:8000
#   bash tests/e2e.sh http://192.168.1.20:8000
#
# OJO: empieza con POST /restablecer, así que deja la base con los datos de ejemplo.
set -uo pipefail

BASE="${1:-http://localhost:8000}"
TMP="$(mktemp -d)"
trap 'rm -rf "$TMP"' EXIT
pasaron=0
fallaron=0

# pedir MÉTODO RUTA [TOKEN] [JSON] → deja el código en $CODIGO y el cuerpo en $CUERPO
pedir() {
    local metodo="$1" ruta="$2" token="${3:-}" json="${4:-}"
    local args=(-s -o "$TMP/cuerpo" -w '%{http_code}' -X "$metodo" "$BASE$ruta" -H 'Accept: application/json')
    [ -n "$token" ] && args+=(-H "Authorization: Bearer $token")
    [ -n "$json" ] && args+=(-H 'Content-Type: application/json' --data "$json")
    CODIGO="$(curl "${args[@]}")"
    CUERPO="$(cat "$TMP/cuerpo")"
}

# esperar DESCRIPCIÓN CÓDIGO [FILTRO_JQ VALOR]
esperar() {
    local desc="$1" codigo="$2" filtro="${3:-}" valor="${4:-}"
    local obtenido=""
    [ -n "$filtro" ] && obtenido="$(jq -r "$filtro" <<<"$CUERPO" 2>/dev/null)"
    if [ "$CODIGO" = "$codigo" ] && { [ -z "$filtro" ] || [ "$obtenido" = "$valor" ]; }; then
        pasaron=$((pasaron + 1)); printf '  \033[32m✓\033[0m %s\n' "$desc"
    else
        fallaron=$((fallaron + 1)); printf '  \033[31m✗\033[0m %s\n      HTTP %s (esperaba %s)%s\n      %s\n' \
            "$desc" "$CODIGO" "$codigo" "${filtro:+ · $filtro = '$obtenido' (esperaba '$valor')}" "${CUERPO:0:300}"
    fi
}

entrar() { # entrar CORREO CLAVE → deja el token en $TOKEN (y la respuesta en $CUERPO)
    pedir POST /auth/login "" "{\"correo\":\"$1\",\"clave\":\"$2\"}"
    TOKEN="$(jq -r '.token // empty' <<<"$CUERPO")"
}

echo "Inventrex · pruebas end-to-end contra $BASE"

echo "── Servidor y sesión"
pedir GET /salud
esperar "GET /salud responde sin token" 200 .ok true
entrar admin@uleam.edu.ec admin123; ADMIN="$TOKEN"
esperar "el administrador inicia sesión y recibe un token" 200 .usuario.rol Administrador
pedir POST /restablecer "$ADMIN"
esperar "POST /restablecer deja los datos de ejemplo" 200 .ok true
entrar estudiante@uleam.edu.ec 123456; OP="$TOKEN"
esperar "el operador inicia sesión" 200 .usuario.bodega "Bodega A"
pedir POST /auth/login "" '{"correo":"estudiante@uleam.edu.ec","clave":"mala"}'
esperar "contraseña incorrecta → 401 con la alerta" 401 .titulo "Credenciales incorrectas"
pedir GET /auth/yo "$OP"
esperar "GET /auth/yo con el token del operador" 200 .usuario.correo estudiante@uleam.edu.ec
pedir GET /conteos
esperar "sin token → 401" 401 .mensaje "Falta el token de la sesión."
pedir GET /usuarios "$OP"
esperar "el operador no entra a /usuarios → 403" 403 .titulo "Acción no permitida"
CORS="$(curl -s -o /dev/null -D - -X OPTIONS "$BASE/conteos" -H 'Origin: http://localhost:8081' \
    -H 'Access-Control-Request-Method: POST' -H 'Access-Control-Request-Headers: authorization,content-type')"
CODIGO="$(head -1 <<<"$CORS" | awk '{print $2}')"; CUERPO="$CORS"
grep -qi '^access-control-allow-origin: \*' <<<"$CORS" && esperar "preflight CORS para Expo Web" 204 || esperar "preflight CORS para Expo Web" "204+cabecera"

echo "── Jornada del operador"
pedir GET /tablero/inicio "$OP"
esperar "Inicio: 2 seguidos, 1 programado, 3 revisados" 200 '[.seguidos,.normales,.concretados]|join(",")' "2,1,3"
CONTEO="$(jq -r '[.conteos[]|select(.estado=="En curso" and .responsableId==2)][0].id' <<<"$CUERPO")"
pedir GET "/conteos/$CONTEO" "$OP"
esperar "ve su conteo en curso con 5 productos" 200 '.lineas|length' 5
pedir POST "/conteos/$CONTEO/lineas" "$OP" '{"productoId":8,"contado":12}'
esperar "RN-23: diferencia de 40 % sin observación → 409" 409 .titulo "Falta la observación"
pedir POST "/conteos/$CONTEO/lineas" "$OP" '{"productoId":8,"contado":12,"observacion":"Se dañaron en la bodega."}'
esperar "guarda lo contado con observación" 200 .ok true
pedir POST "/conteos/$CONTEO/lineas" "$OP" '{"productoId":"ocho","contado":1}'
esperar "un cuerpo mal formado → 422 con alerta" 422 .titulo "Datos no válidos"
pedir GET /productos/escaneo/7861234500064 "$OP"
esperar "escáner: Mouse inalámbrico es de su bodega" 200 .producto.nombre "Mouse inalámbrico"
pedir GET /productos/2 "$OP"; CAMISETA="$(jq -r .barras <<<"$CUERPO")"
pedir GET "/productos/escaneo/$CAMISETA" "$OP"
esperar "escáner: un producto de otra bodega → 409" 409 .titulo "Producto de otra bodega"
pedir POST /productos/ubicacion "$OP" '{"productoId":6,"ubicacion":"P3-E02-N1"}'
esperar "asigna una ubicación nueva al Mouse" 200 .desde "P2-E03-N1"
pedir GET /productos/ubicacion/ultimas "$OP"
esperar "la última asignación aparece primero" 200 '.[0].hasta' "P3-E02-N1"
pedir GET "/tablero/mapa/1?ocultarCiego=true" "$OP"
esperar "mapa de la Bodega A con 24 estantes" 200 .mapa.resumen.total 24

echo "── Reporte con foto y GPS"
# JPEG real de 1×1 (el servidor mira el contenido, no la extensión)
base64 -d > "$TMP/evidencia.jpg" <<'EOF'
/9j/4AAQSkZJRgABAQEASABIAAD/2wBDAP//////////////////////////////////////////////////////////////////////////////////////wgALCAABAAEBAREA/8QAFBABAAAAAAAAAAAAAAAAAAAAAP/aAAgBAQABPxA=
EOF
CODIGO="$(curl -s -o "$TMP/cuerpo" -w '%{http_code}' -X POST "$BASE/reportes/foto" -H "Authorization: Bearer $OP" \
    -H 'Accept: application/json' -F "archivo=@$TMP/evidencia.jpg;type=image/jpeg")"; CUERPO="$(cat "$TMP/cuerpo")"
esperar "sube la foto de evidencia" 200 .ok true
RUTA="$(jq -r .ruta <<<"$CUERPO")"; URL="$(jq -r .url <<<"$CUERPO")"
CODIGO="$(curl -s -o /dev/null -w '%{http_code} %{content_type}' "$URL")"; CUERPO=""
esperar "la foto se descarga desde su URL como image/jpeg" "200 image/jpeg"
printf 'MZ esto no es una imagen' > "$TMP/virus.jpg"
CODIGO="$(curl -s -o "$TMP/cuerpo" -w '%{http_code}' -X POST "$BASE/reportes/foto" -H "Authorization: Bearer $OP" \
    -H 'Accept: application/json' -F "archivo=@$TMP/virus.jpg;type=image/jpeg")"; CUERPO="$(cat "$TMP/cuerpo")"
esperar "un archivo que dice ser JPEG pero no lo es → 415" 415
{ cat "$TMP/evidencia.jpg"; head -c $((9 * 1024 * 1024)) /dev/zero; } > "$TMP/enorme.jpg"
CODIGO="$(curl -s -o "$TMP/cuerpo" -w '%{http_code}' -X POST "$BASE/reportes/foto" -H "Authorization: Bearer $OP" \
    -H 'Accept: application/json' -F "archivo=@$TMP/enorme.jpg;type=image/jpeg")"; CUERPO="$(cat "$TMP/cuerpo")"
esperar "una foto de 9 MB → 413" 413 .titulo "Foto muy pesada"
pedir POST /reportes "$OP" "{\"productoId\":21,\"tipo\":\"Dañado\",\"unidades\":2,\"descripcion\":\"Caja abollada\",\"foto\":\"$RUTA\",\"latitud\":-0.9536,\"longitud\":-80.7462}"
esperar "crea el reporte REP-003 con GPS" 200 .codigo REP-003
REPORTE="$(jq -r .id <<<"$CUERPO")"
pedir GET "/reportes/$REPORTE" "$OP"
esperar "el reporte trae la URL absoluta de la foto" 200 .foto "$URL"
pedir POST "/conteos/$CONTEO/finalizar" "$OP"
esperar "finaliza el conteo (RN-25)" 200 .ok true

echo "── Revisión del administrador"
pedir GET /tablero/panel "$ADMIN"
esperar "Panel: 2 conteos por revisar y 2 reportes por aprobar" 200 '[.porRevisar,.reportesPorAprobar]|join(",")' "2,2"
pedir GET "/productos/21" "$ADMIN"; STOCK="$(jq -r .stock <<<"$CUERPO")"
pedir POST "/reportes/$REPORTE/aprobar" "$ADMIN"
esperar "aprueba el reporte" 200 .ok true
pedir GET "/productos/21" "$ADMIN"
esperar "RN-56: el stock bajó 2 unidades" 200 .stock "$((STOCK - 2))"
pedir POST "/reportes/$REPORTE/aprobar" "$ADMIN"
esperar "no se aprueba dos veces → 409" 409 .titulo "Acción no permitida"
pedir POST "/conteos/$CONTEO/aprobar" "$ADMIN"
esperar "aprueba el ajuste del conteo (RN-53)" 200 .ok true
pedir GET /productos/8 "$ADMIN"
esperar "el stock de Audífonos quedó en lo contado (12)" 200 .stock 12

echo "── CRUD del administrador"
pedir POST /bodegas "$ADMIN" '{"nombre":"Bodega E","categoria":"Herramientas","pasillos":2,"estantes":3,"niveles":2}'
esperar "crea una bodega" 200 .ok true
BODEGA="$(jq -r .id <<<"$CUERPO")"
pedir POST /bodegas "$ADMIN" "{\"id\":$BODEGA,\"nombre\":\"Bodega E\",\"categoria\":\"Herramientas\",\"pasillos\":3,\"estantes\":3,\"niveles\":2}"
esperar "edita la bodega" 200 .ok true
pedir POST /bodegas "$ADMIN" '{"nombre":"bodega e","categoria":"X","pasillos":1,"estantes":1,"niveles":1}'
esperar "nombre duplicado (sin distinguir mayúsculas) → 409" 409 .titulo "Nombre duplicado"
pedir GET /productos/proximo-codigo "$ADMIN"
esperar "próximo código correlativo" 200 .codigo PRD-055
pedir POST /productos "$ADMIN" "{\"nombre\":\"Martillo\",\"barras\":\"7861234599006\",\"categoria\":\"Herramientas\",\"bodegaId\":$BODEGA,\"ubicacion\":\"P1-E01-N1\",\"stock\":10,\"minimo\":2}"
esperar "crea un producto" 200 .ok true
PRODUCTO="$(jq -r .id <<<"$CUERPO")"
pedir POST /productos "$ADMIN" "{\"id\":$PRODUCTO,\"nombre\":\"Martillo de uña\",\"barras\":\"7861234599006\",\"categoria\":\"Herramientas\",\"bodegaId\":$BODEGA,\"ubicacion\":\"P2-E01-N1\",\"stock\":999,\"minimo\":3}"
esperar "edita el producto" 200 .ok true
pedir GET "/productos/$PRODUCTO" "$ADMIN"
esperar "RN-41: editar no cambia el stock" 200 '[.nombre,.stock,.ubicacion]|join(",")' "Martillo de uña,10,P2-E01-N1"
pedir PATCH "/productos/$PRODUCTO/activo" "$ADMIN" '{"activo":false}'
esperar "desactiva el producto" 200 .ok true
pedir GET "/productos?texto=MARTILLO" "$ADMIN"
esperar "el buscador lo encuentra sin tildes ni mayúsculas, inactivo" 200 '.[0].activo' 0
pedir POST /usuarios "$ADMIN" "{\"nombre\":\"Pedro Gil\",\"correo\":\"pgil@uleam.edu.ec\",\"clave\":\"abc123\",\"rol\":\"Operador\",\"bodegaId\":$BODEGA}"
esperar "crea un usuario operador" 200 .ok true
USUARIO="$(jq -r .id <<<"$CUERPO")"
entrar pgil@uleam.edu.ec abc123; PEDRO="$TOKEN"
esperar "el usuario nuevo inicia sesión" 200 .usuario.bodega "Bodega E"
pedir PATCH "/usuarios/$USUARIO/activo" "$ADMIN" '{"activo":false}'
esperar "lo desactiva" 200 .ok true
pedir GET /auth/yo "$PEDRO"
esperar "su token deja de servir" 401 .mensaje "La cuenta ya no está activa."
pedir PATCH /usuarios/1/activo "$ADMIN" '{"activo":false}'
esperar "el administrador no puede desactivarse a sí mismo" 409 .titulo "Acción no permitida"

echo "── Programar, reprogramar y cancelar un conteo"
MANANA="$(( ( $(date +%s) / 86400 + 1 ) * 86400 * 1000 + 14 * 3600 * 1000 ))" # mañana 14:00 UTC
pedir POST /conteos/alcance "$ADMIN" '{"bodegaId":3,"alcance":"categoria","categoria":"Alimentos"}'
esperar "cuenta el alcance: 6 productos en 6 estantes" 200 '[.productos,.estantes]|join(",")' "6,6"
pedir POST /conteos "$ADMIN" "{\"bodegaId\":3,\"responsableId\":5,\"inicio\":$MANANA,\"fin\":$((MANANA + 2 * 3600000)),\"alcance\":\"toda\"}"
esperar "programa un conteo para mañana" 200 .productos 6
NUEVO="$(jq -r .id <<<"$CUERPO")"
pedir PUT "/conteos/$NUEVO" "$ADMIN" "{\"bodegaId\":3,\"responsableId\":5,\"inicio\":$MANANA,\"fin\":$((MANANA + 3 * 3600000)),\"alcance\":\"categoria\",\"categoria\":\"Alimentos\",\"ciego\":true}"
esperar "lo reprograma (RN-48)" 200 .ok true
pedir POST /conteos "$ADMIN" "{\"bodegaId\":3,\"responsableId\":5,\"inicio\":$((MANANA + 3600000)),\"fin\":$((MANANA + 2 * 3600000)),\"alcance\":\"toda\"}"
esperar "otro conteo en el mismo horario → Bodega ocupada" 409 .titulo "Bodega ocupada"
pedir DELETE "/conteos/$NUEVO" "$ADMIN"
esperar "lo cancela" 200 .ok true
pedir GET "/conteos/$NUEVO" "$ADMIN"
esperar "ya no existe → 404" 404 .titulo "No encontrado"
pedir POST /sincronizar "$OP"
esperar "sincronizar no encuentra conteos vencidos" 200 .cerrados 0

echo "── Cierre de sesión"
pedir POST /auth/logout "$OP"
esperar "el operador cierra sesión" 200 .ok true
pedir GET /auth/yo "$OP"
esperar "su token quedó invalidado en el servidor" 401

echo
echo "Resultado: $pasaron pasaron, $fallaron fallaron"
[ "$fallaron" -eq 0 ]
