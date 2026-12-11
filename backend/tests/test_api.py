"""Pruebas de la capa HTTP: sesión, permisos por rol, contrato de errores y foto de evidencia.

Las reglas de negocio ya están cubiertas en `test_servicios.py`; aquí se comprueba que la
API las expone bien y que nadie entra ni ve lo que no le toca.
"""
import io

from .conftest import A, AUDIFONOS, B, CEREAL, CUENTA_OPERADOR, MONITOR, sesion

PNG = bytes.fromhex(
    "89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c489"
    "0000000a49444154789c6300010000050001"
    "0d0a2db40000000049454e44ae426082"
)


# ---------- Sesión ----------
async def test_salud_responde_sin_token(cliente):
    r = await cliente.get("/salud")
    assert r.status_code == 200
    assert r.json()["ok"] is True


async def test_login_devuelve_token_y_usuario_sin_clave(cliente):
    r = await cliente.post("/auth/login", json={"correo": "admin@uleam.edu.ec", "clave": "admin123"})
    assert r.status_code == 200
    cuerpo = r.json()
    assert cuerpo["ok"] is True
    assert cuerpo["token"]
    assert cuerpo["usuario"]["rol"] == "Administrador"
    assert "clave" not in cuerpo["usuario"]


async def test_login_malo_da_401_con_el_texto_de_la_alerta(cliente):
    r = await cliente.post("/auth/login", json={"correo": "admin@uleam.edu.ec", "clave": "nope"})
    assert r.status_code == 401
    assert r.json() == {
        "ok": False,
        "titulo": "Credenciales incorrectas",
        "mensaje": "El correo o la contraseña son incorrectos.",
    }


async def test_sin_token_o_con_token_falso_no_se_entra(cliente):
    assert (await cliente.get("/conteos")).status_code == 401
    r = await cliente.get("/conteos", headers={"Authorization": "Bearer no-es-un-token"})
    assert r.status_code == 401


async def test_yo_devuelve_el_usuario_del_token(cliente, operador):
    r = await cliente.get("/auth/yo", headers=operador["cabeceras"])
    assert r.status_code == 200
    assert r.json()["usuario"]["correo"] == CUENTA_OPERADOR[0]


async def test_un_usuario_desactivado_pierde_la_sesion(cliente, admin, operador):
    """El token sigue firmado, pero la cuenta ya no está activa."""
    # Carlos (id 3) no tiene conteos abiertos, así que se puede desactivar
    carlos = await sesion(cliente, "clopez@uleam.edu.ec", "123456")
    r = await cliente.patch("/usuarios/3/activo", json={"activo": False}, headers=admin["cabeceras"])
    assert r.status_code == 200, r.text
    assert (await cliente.get("/auth/yo", headers=carlos["cabeceras"])).status_code == 401


# ---------- Permisos por rol ----------
async def test_el_operador_no_entra_a_lo_del_administrador(cliente, operador):
    cab = operador["cabeceras"]
    assert (await cliente.get("/usuarios", headers=cab)).status_code == 403
    assert (await cliente.get("/tablero/panel", headers=cab)).status_code == 403
    assert (await cliente.get("/tablero/totales", headers=cab)).status_code == 403
    assert (await cliente.post("/restablecer", headers=cab)).status_code == 403
    assert (await cliente.post("/conteos/1/aprobar", headers=cab)).status_code == 403
    assert (await cliente.post(f"/reportes/1/aprobar", headers=cab)).status_code == 403
    assert (await cliente.post("/bodegas", json={"nombre": "X", "categoria": "Y"}, headers=cab)).status_code == 403


async def test_el_operador_solo_ve_sus_propios_reportes(cliente, operador):
    """María (REP-001 y REP-002 son de Jose) no debe ver los de otros."""
    maria = await sesion(cliente, "mgarcia@uleam.edu.ec", "123456")
    mios = await cliente.get("/reportes", headers=maria["cabeceras"])
    assert mios.status_code == 200
    assert mios.json() == []

    jose = await cliente.get("/reportes", headers=operador["cabeceras"])
    assert [r["codigo"] for r in jose.json()] == ["REP-002", "REP-001"]

    # tampoco por id directo
    ajeno = await cliente.get("/reportes/1", headers=maria["cabeceras"])
    assert ajeno.status_code == 403


async def test_el_administrador_ve_todos_los_reportes_y_puede_filtrar(cliente, admin):
    todos = await cliente.get("/reportes", headers=admin["cabeceras"])
    assert [r["codigo"] for r in todos.json()] == ["REP-002", "REP-001"]
    pendientes = await cliente.get("/reportes", params={"estado": "En revisión"}, headers=admin["cabeceras"])
    assert [r["codigo"] for r in pendientes.json()] == ["REP-002"]


# ---------- Contrato de los errores de negocio ----------
async def test_una_regla_de_negocio_sale_con_409_y_su_alerta(cliente, operador):
    """Guardar una línea con una diferencia del 40 % sin explicarla (RN-23)."""
    cab = operador["cabeceras"]
    r = await cliente.post("/conteos/2/lineas", json={"productoId": AUDIFONOS, "contado": 12}, headers=cab)
    assert r.status_code == 409
    assert r.json() == {
        "ok": False,
        "titulo": "Falta la observación",
        "mensaje": "Explica la diferencia: la discrepancia supera el 20 %.",
    }

    bien = await cliente.post(
        "/conteos/2/lineas",
        json={"productoId": AUDIFONOS, "contado": 12, "observacion": "Se dañaron en la bodega."},
        headers=cab,
    )
    assert bien.status_code == 200
    assert bien.json()["ok"] is True


async def test_un_cuerpo_con_el_tipo_equivocado_sale_con_422(cliente, operador):
    r = await cliente.post(
        "/conteos/2/lineas", json={"productoId": "no soy un número", "contado": 1}, headers=operador["cabeceras"]
    )
    assert r.status_code == 422


async def test_lo_que_no_existe_sale_con_404(cliente, admin):
    assert (await cliente.get("/conteos/9999", headers=admin["cabeceras"])).status_code == 404
    assert (await cliente.get("/productos/9999", headers=admin["cabeceras"])).status_code == 404
    assert (await cliente.get("/tablero/mapa/9999", headers=admin["cabeceras"])).status_code == 404


# ---------- Lecturas que arman pantallas ----------
async def test_las_pantallas_reciben_los_mismos_objetos_que_daba_sqlite(cliente, admin):
    cab = admin["cabeceras"]

    inicio = (await cliente.get("/tablero/inicio", headers=cab)).json()
    assert [inicio["seguidos"], inicio["normales"], inicio["concretados"]] == [2, 1, 3]
    primero = inicio["conteos"][0]
    # camelCase y 0/1 igual que antes, para que las pantallas no cambien
    assert {"bodegaId", "responsableId", "iniciadoEn", "reabiertoHasta", "resumen", "avance"} <= set(primero)
    assert primero["ciego"] in (0, 1)

    panel = (await cliente.get("/tablero/panel", headers=cab)).json()
    assert [panel["enCurso"], panel["porRevisar"], panel["reportesPorAprobar"]] == [1, 1, 1]
    assert len(panel["actividad"]) == 4

    mapa = (await cliente.get(f"/tablero/mapa/{A}", headers=cab)).json()
    assert mapa["mapa"]["resumen"]["total"] == 24
    assert mapa["mapa"]["estantes"]["P4-E06"]["estado"] == "Vacio"

    gestion = (await cliente.get("/tablero/bodegas", headers=cab)).json()
    assert [x["bodega"]["nombre"] for x in gestion] == ["Bodega A", "Bodega B", "Almacén C", "Oficina D"]


async def test_el_buscador_de_productos_ignora_tildes_y_mayusculas(cliente, operador):
    r = await cliente.get("/productos", params={"texto": "ALGODON"}, headers=operador["cabeceras"])
    assert [p["nombre"] for p in r.json()] == ["Camiseta algodón"]


async def test_el_escaner_valida_contra_la_bodega_del_operador(cliente, operador):
    cab = operador["cabeceras"]
    ok = await cliente.get("/productos/escaneo/7861234500064", headers=cab)
    assert ok.status_code == 200
    assert ok.json()["producto"]["id"] == 6  # Mouse inalámbrico, Bodega A

    # Camiseta algodón es de Bodega B
    camiseta = (await cliente.get("/productos/2", headers=cab)).json()
    ajeno = await cliente.get(f"/productos/escaneo/{camiseta['barras']}", headers=cab)
    assert ajeno.status_code == 409
    assert ajeno.json()["titulo"] == "Producto de otra bodega"


async def test_sincronizar_devuelve_cuantos_conteos_cerro(cliente, operador):
    r = await cliente.post("/sincronizar", headers=operador["cabeceras"])
    assert r.status_code == 200
    # con la base recién sembrada no hay nada vencido
    assert r.json() == {"ok": True, "cerrados": 0}


# ---------- Foto de evidencia ----------
async def test_subir_la_foto_y_usarla_en_un_reporte(cliente, operador):
    cab = operador["cabeceras"]
    subida = await cliente.post(
        "/reportes/foto", files={"archivo": ("evidencia.png", io.BytesIO(PNG), "image/png")}, headers=cab
    )
    assert subida.status_code == 200, subida.text
    cuerpo = subida.json()
    assert cuerpo["ruta"].startswith("/fotos/")
    assert cuerpo["url"].endswith(cuerpo["ruta"])

    # el archivo queda servido como estático
    descarga = await cliente.get(cuerpo["ruta"])
    assert descarga.status_code == 200
    assert descarga.content == PNG

    creado = await cliente.post("/reportes", json={
        "productoId": 18, "tipo": "Dañado", "unidades": 2, "descripcion": "Cajas rotas",
        "foto": cuerpo["ruta"], "latitud": -0.95, "longitud": -80.7,
    }, headers=cab)
    assert creado.status_code == 200, creado.text
    assert creado.json()["codigo"] == "REP-003"

    # al leerlo, `foto` vuelve como URL absoluta: <Image source={{ uri }} /> la abre tal cual
    leido = (await cliente.get(f"/reportes/{creado.json()['id']}", headers=cab)).json()
    assert leido["foto"] == cuerpo["url"]
    assert leido["reportadoPor"] == "Jose David Pacheco"


async def test_un_archivo_que_no_es_imagen_se_rechaza(cliente, operador):
    r = await cliente.post(
        "/reportes/foto",
        files={"archivo": ("virus.exe", io.BytesIO(b"MZ"), "application/octet-stream")},
        headers=operador["cabeceras"],
    )
    assert r.status_code == 415


async def test_un_reporte_sin_foto_se_rechaza_con_su_alerta(cliente, operador):
    r = await cliente.post("/reportes", json={
        "productoId": 18, "tipo": "Dañado", "unidades": 2, "descripcion": "Cajas rotas",
    }, headers=operador["cabeceras"])
    assert r.status_code == 409
    assert r.json()["titulo"] == "Falta la evidencia."


# ---------- Alta y edición desde el administrador ----------
async def test_el_administrador_crea_un_producto_con_codigo_correlativo(cliente, admin):
    cab = admin["cabeceras"]
    proximo = (await cliente.get("/productos/proximo-codigo", headers=cab)).json()["codigo"]
    assert proximo == "PRD-055"

    creado = await cliente.post("/productos", json={
        "nombre": "Lápiz", "barras": "7861234500071", "categoria": "Suministros",
        "bodegaId": 4, "minimo": 3, "stock": 12,
    }, headers=cab)
    assert creado.status_code == 200, creado.text
    puesto = (await cliente.get(f"/productos/{creado.json()['id']}", headers=cab)).json()
    assert [puesto["codigo"], puesto["stock"], puesto["activo"]] == ["PRD-055", 12, 1]


async def test_el_administrador_crea_un_usuario_y_este_puede_entrar(cliente, admin):
    creado = await cliente.post("/usuarios", json={
        "nombre": "Pedro Gil", "correo": "pgil@uleam.edu.ec", "clave": "abc123",
        "rol": "Operador", "bodegaId": B,
    }, headers=admin["cabeceras"])
    assert creado.status_code == 200, creado.text

    pedro = await sesion(cliente, "pgil@uleam.edu.ec", "abc123")
    assert pedro["usuario"]["bodega"] == "Bodega B"

    # la contraseña quedó hasheada: no se guardó el texto plano
    guardado = (await cliente.get(f"/usuarios/{creado.json()['id']}", headers=admin["cabeceras"])).json()
    assert "clave" not in guardado


async def test_restablecer_vuelve_a_los_datos_de_ejemplo(cliente, admin):
    cab = admin["cabeceras"]
    # se mueve algo…
    await cliente.post("/reportes/2/aprobar", headers=cab)
    assert (await cliente.get(f"/productos/{CEREAL}", headers=cab)).json()["stock"] == 9

    r = await cliente.post("/restablecer", headers=cab)
    assert r.status_code == 200
    # …y vuelve a su valor del seed (el token sigue sirviendo: el admin se vuelve a sembrar con id 1)
    assert (await cliente.get(f"/productos/{CEREAL}", headers=cab)).json()["stock"] == 12
    assert (await cliente.get(f"/productos/{MONITOR}", headers=cab)).json()["stock"] == 40


# ---------- Cantidades fuera de rango (regresión: antes daban 500) ----------
# El prototipo guardaba en SQLite, cuyos enteros son de 64 bits; las columnas de PostgreSQL
# son `integer`, así que un número absurdo escrito a mano rompía la petición. Ahora lo
# rechaza una regla, con su alerta.
async def test_una_cantidad_contada_fuera_de_rango_da_su_alerta_y_no_un_500(cliente, operador):
    cab = operador["cabeceras"]
    for valor in (2_147_483_648, 999_999_999_999_999_999_999):
        r = await cliente.post(
            "/conteos/2/lineas",
            json={"productoId": AUDIFONOS, "contado": valor, "observacion": "muchísimos"},
            headers=cab,
        )
        assert r.status_code == 409, f"{valor} → {r.status_code} {r.text}"
        assert r.json()["titulo"] == "Cantidad no válida"

    # el tope exacto sí se acepta
    r = await cliente.post(
        "/conteos/2/lineas",
        json={"productoId": AUDIFONOS, "contado": 2_147_483_647, "observacion": "inventario mágico"},
        headers=cab,
    )
    assert r.status_code == 200, r.text

    # y un negativo sigue dando la alerta de siempre, no un 422
    r = await cliente.post("/conteos/2/lineas", json={"productoId": AUDIFONOS, "contado": -5}, headers=cab)
    assert r.status_code == 409
    assert r.json()["titulo"] == "Campos incompletos."


async def test_unidades_fuera_de_rango_en_un_reporte(cliente, operador):
    # con sinTope (conteo ciego) no hay stock que frene el número: lo frena el tope
    r = await cliente.post("/reportes", json={
        "productoId": 18, "tipo": "Dañado", "unidades": 9_999_999_999,
        "descripcion": "x", "foto": "/fotos/a.jpg", "sinTope": True,
    }, headers=operador["cabeceras"])
    assert r.status_code == 409, r.text
    assert r.json()["titulo"] == "Unidades no válidas"


async def test_stock_y_minimo_fuera_de_rango_en_un_producto(cliente, admin):
    base = {"nombre": "Prueba", "barras": "7861234566665", "categoria": "Suministros", "bodegaId": 4}
    for campo in ("stock", "minimo"):
        r = await cliente.post("/productos", json={**base, campo: 99_999_999_999}, headers=admin["cabeceras"])
        assert r.status_code == 409, f"{campo} → {r.status_code} {r.text}"
        assert r.json()["titulo"] == "Cantidad no válida"


async def test_un_id_absurdo_da_422_y_no_llega_a_la_base(cliente, admin):
    enorme = 999_999_999_999_999_999_999_999
    assert (await cliente.get(f"/conteos/{enorme}", headers=admin["cabeceras"])).status_code == 422
    assert (await cliente.get(f"/productos/{enorme}", headers=admin["cabeceras"])).status_code == 422
    assert (await cliente.get(f"/tablero/mapa/{enorme}", headers=admin["cabeceras"])).status_code == 422
    r = await cliente.post("/conteos/alcance", json={
        "bodegaId": A, "alcance": "seleccion", "seleccion": [enorme],
    }, headers=admin["cabeceras"])
    assert r.status_code == 422
