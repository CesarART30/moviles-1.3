"""Las mismas pruebas de `frontend/src/data/repo.test.js`, contra PostgreSQL real.

Cada prueba recibe una base recién sembrada y le pasa la hora a mano, así los resultados
son los mismos que daba la versión de SQLite dentro del celular.
"""
import asyncio

from app.logica.inventario import boton_conteo, formato_pct
from app.servicios import bodegas, conteos, productos, reportes, tablero, usuarios
from app.servicios.base import escalar, una

from .conftest import (
    A, ADMIN, AHORA, ANA, AUDIFONOS, B, BOLIGRAFOS, C, CAMISETA, CARLOS, CEREAL, CHOMPA, D, JOSE, JUAN, MARIA,
    MIN, MONITOR, MOUSE, bien, en, mal,
)

EN_CURSO = 2  # id del conteo de Bodega A que el seed deja en curso
TEXTIL = 4    # id del conteo de Bodega B que el seed deja Por revisar


async def test_datos_de_ejemplo_sesion_y_panel(con):
    from app.esquema import VERSION, version_actual

    assert await version_actual(con) == VERSION
    assert await escalar(con, "SELECT COUNT(*) FROM conteos") == 6

    op = bien(await usuarios.iniciar_sesion(con, "estudiante@uleam.edu.ec", "123456"))
    assert [op["usuario"]["rol"], op["usuario"]["bodega"]] == ["Operador", "Bodega A"]
    assert "clave" not in op["usuario"]  # la contraseña nunca sale en la respuesta

    # el correo no distingue mayúsculas
    admin = bien(await usuarios.iniciar_sesion(con, "ADMIN@uleam.edu.ec", "admin123"))
    assert admin["usuario"]["rol"] == "Administrador"
    mal(await usuarios.iniciar_sesion(con, "", ""), "Datos incompletos")
    mal(await usuarios.iniciar_sesion(con, "estudiante@uleam.edu.ec", "otra"), "Credenciales incorrectas")
    mal(await usuarios.iniciar_sesion(con, "amartinez@uleam.edu.ec", "123456"),
        "Usuario inactivo", "Comunícate con el administrador.")

    p = await tablero.panel(con)
    assert [p["enCurso"], p["porRevisar"], p["reportesPorAprobar"]] == [1, 1, 1]
    assert formato_pct(p["promedio"]) == "12,5"
    assert [x["nombre"] for x in p["atencion"]] == ["Almacén C", "Bodega A"]
    assert len(p["actividad"]) == 4

    t = await tablero.totales_admin(con)
    assert [t["productos"], t["bodegas"], t["ubicaciones"], t["usuarios"], t["inactivos"]] == \
        [54, 4, 96 + 72 + 120 + 24, 6, 1]
    assert t["bajoMinimo"] == 4  # Audífonos, Caja de cereal, Manzanas, Pollo

    inicio = await tablero.inicio(con)
    # en curso + por revisar, programados, revisados
    assert [inicio["seguidos"], inicio["normales"], inicio["concretados"]] == [2, 1, 3]
    assert boton_conteo(inicio["conteos"], JOSE, AHORA)["tipo"] == "continuar"


async def test_conteo_en_curso_lineas_observacion_obligatoria_y_cierre(con):
    datos = await conteos.obtener(con, EN_CURSO)
    assert len(datos["lineas"]) == 5
    fin = datos["conteo"]["fin"]

    def linea(producto: int, contado, observacion=None) -> dict:
        return {"conteoId": EN_CURSO, "productoId": producto, "contado": contado, "observacion": observacion}

    mal(await conteos.guardar_linea(con, linea(AUDIFONOS, 12), JOSE, AHORA),
        "Falta la observación", "Explica la diferencia: la discrepancia supera el 20 %.")
    mal(await conteos.guardar_linea(con, linea(AUDIFONOS, -1, "x"), JOSE, AHORA), "Campos incompletos.")
    mal(await conteos.guardar_linea(con, linea(CEREAL, 5, "x"), JOSE, AHORA),
        "Producto fuera del conteo", "Este producto no está incluido en el conteo de hoy.")
    # solo el responsable (RN-51)
    mal(await conteos.guardar_linea(con, linea(AUDIFONOS, 20), CARLOS, AHORA), "Acción no permitida")
    # ya venció
    mal(await conteos.guardar_linea(con, linea(AUDIFONOS, 20), JOSE, fin), "Acción no permitida")

    bien(await conteos.guardar_linea(con, linea(AUDIFONOS, 12, "Se dañaron en la bodega."), JOSE, AHORA))
    # corregir un conteo: 5 % y sin nota
    bien(await conteos.guardar_linea(con, linea(AUDIFONOS, 19), JOSE, AHORA))
    assert await escalar(
        con, "SELECT observacion FROM lineas WHERE conteo_id = :c AND producto_id = :p",
        {"c": EN_CURSO, "p": AUDIFONOS},
    ) is None

    mal(await conteos.finalizar(con, EN_CURSO, CARLOS, AHORA), "Acción no permitida")
    bien(await conteos.finalizar(con, EN_CURSO, JOSE, AHORA))
    c = (await conteos.obtener(con, EN_CURSO))["conteo"]
    assert [c["estado"], c["cierre"], c["finalizadoEn"]] == ["Por revisar", "operador", AHORA]
    mal(await conteos.finalizar(con, EN_CURSO, JOSE, AHORA), "Acción no permitida")


async def test_se_agota_el_tiempo_y_no_se_aprueba_un_conteo_vacio(con):
    assert await conteos.sincronizar(con, AHORA + MIN) == 0
    fin = (await conteos.obtener(con, EN_CURSO))["conteo"]["fin"]
    assert await conteos.sincronizar(con, fin + MIN) == 1

    r = await conteos.obtener(con, EN_CURSO)
    assert [r["conteo"]["estado"], r["conteo"]["cierre"], r["conteo"]["finalizadoEn"]] == \
        ["Por revisar", "tiempo", fin]
    audifonos = next(l for l in r["lineas"] if l["productoId"] == AUDIFONOS)
    assert [audifonos["contado"], audifonos["automatico"]] == [0, 1]

    # RN-54: el conteo de A de la semana pasada ya está revisado; el siguiente de A sin empezar se cierra en 0
    bien(await conteos.programar(con, {
        "bodegaId": A, "responsableId": JOSE, "inicio": en(0, 13), "fin": en(0, 14),
        "alcance": "seleccion", "seleccion": [MONITOR], "ciego": False,
    }, AHORA + MIN))
    assert await conteos.sincronizar(con, en(0, 15)) == 1

    vacio = next(c for c in await conteos.listar(con) if c["inicio"] == en(0, 13))
    assert vacio["estado"] == "Por revisar"
    mal(await conteos.aprobar_ajuste(con, vacio["id"], ADMIN, en(0, 15)),
        "Hay un conteo anterior sin revisar", "Revisa primero el conteo de Bodega A del Dic 10.")
    bien(await conteos.aprobar_ajuste(con, EN_CURSO, ADMIN, en(0, 15)))  # el anterior sí
    mal(await conteos.aprobar_ajuste(con, vacio["id"], ADMIN, en(0, 15)),
        "Conteo sin productos contados", "Nadie contó ningún producto. Solicita un reconteo.")
    # Audífonos se contó en 0 por tiempo y, aun así, ese ajuste ya cambió el stock: es lo que dice la regla
    assert (await productos.obtener(con, AUDIFONOS))["stock"] == 0


async def test_aprobar_ajuste_y_pedir_reconteo(con):
    mal(await conteos.aprobar_ajuste(con, 6, ADMIN, AHORA), "Acción no permitida")  # ya revisado
    mal(await conteos.pedir_reconteo(con, TEXTIL, [], "x", AHORA), "Selecciona al menos un producto")
    mal(await conteos.pedir_reconteo(con, TEXTIL, [CHOMPA], "  ", AHORA), "Falta el motivo")

    bien(await conteos.pedir_reconteo(con, TEXTIL, [CHOMPA], "Verificar la devolución", AHORA))
    r = await conteos.obtener(con, TEXTIL)
    assert [r["conteo"]["estado"], r["conteo"]["reabiertoDesde"], r["conteo"]["reabiertoHasta"]] == \
        ["En curso", AHORA, AHORA + 6 * 60 * MIN]
    chompa = next(l for l in r["lineas"] if l["productoId"] == CHOMPA)
    assert [chompa["contado"], chompa["previo"], chompa["marcado"]] == [None, 35, 1]

    lista = next(c for c in await conteos.listar(con) if c["id"] == TEXTIL)
    assert lista["avance"] == {"hechos": 0, "total": 1}
    # no está marcado
    mal(await conteos.guardar_linea(con, {"conteoId": TEXTIL, "productoId": CAMISETA, "contado": 70}, MARIA, AHORA),
        "Producto fuera del conteo")
    mal(await conteos.programar(con, {
        "bodegaId": B, "responsableId": MARIA, "inicio": en(0, 11), "fin": en(0, 12), "alcance": "toda",
    }, AHORA), "Bodega ocupada")

    # si no recuenta y se acaba el tiempo, vuelve su valor anterior, no 0
    # (también se cierra el conteo en curso de A)
    assert await conteos.sincronizar(con, AHORA + 7 * 60 * MIN) == 2
    r = await conteos.obtener(con, TEXTIL)
    igual = next(l for l in r["lineas"] if l["productoId"] == CHOMPA)
    assert [r["conteo"]["estado"], igual["contado"], igual["automatico"], igual["marcado"], igual["previo"]] == \
        ["Por revisar", 35, 0, 0, None]

    # segundo intento: ahora sí recuenta
    luego = AHORA + 8 * 60 * MIN
    bien(await conteos.pedir_reconteo(con, TEXTIL, [CHOMPA], "Otra vez", luego))
    bien(await conteos.guardar_linea(
        con, {"conteoId": TEXTIL, "productoId": CHOMPA, "contado": 33, "observacion": "Se devolvieron 2."},
        MARIA, luego,
    ))
    bien(await conteos.finalizar(con, TEXTIL, MARIA, luego))
    bien(await conteos.aprobar_ajuste(con, TEXTIL, ADMIN, AHORA + 9 * 60 * MIN))

    stocks = sorted([p["nombre"], p["stock"]] for p in await productos.listar(con, bodega_id=B))
    assert stocks == [
        ["Camiseta algodón", 72], ["Chompa polar", 33], ["Medias (paquete x3)", 30], ["Pantalón jean", 45],
    ]
    c = await una(con, 'SELECT estado, aprobado_por AS "aprobadoPor" FROM conteos WHERE id = :id', {"id": TEXTIL})
    assert [c["estado"], c["aprobadoPor"]] == ["Revisado", ADMIN]


async def test_programar_editar_cancelar_e_iniciar_un_conteo(con):
    base = {
        "bodegaId": C, "responsableId": JUAN, "inicio": en(0, 9), "fin": en(0, 15),
        "alcance": "toda", "ciego": True,
    }
    mal(await conteos.programar(con, {**base, "responsableId": None}, AHORA), "Campos incompletos")
    mal(await conteos.programar(con, {**base, "inicio": en(-1, 9), "fin": en(-1, 15)}, AHORA), "Fecha no válida")
    mal(await conteos.programar(con, {**base, "fin": en(0, 18)}, AHORA), "Horario no válido")
    mal(await conteos.programar(con, {**base, "inicio": en(0, 7), "fin": en(0, 9, 30)}, AHORA),
        "Horario no válido", "La hora de fin ya pasó. Elige una hora posterior a la actual.")
    mal(await conteos.programar(con, {**base, "alcance": "seleccion", "seleccion": []}, AHORA), "Sin productos")
    # Jose es de la bodega A
    mal(await conteos.programar(con, {**base, "responsableId": JOSE, "inicio": en(0, 13)}, AHORA),
        "Responsable no válido")
    # choca con el conteo de A de la próxima semana
    mal(await conteos.programar(con, {
        "bodegaId": A, "responsableId": CARLOS, "inicio": en(7, 10), "fin": en(7, 12), "alcance": "toda",
    }, AHORA), "Bodega ocupada")

    assert await conteos.contar_alcance(con, base) == {"productos": 6, "estantes": 6}
    hecho = bien(await conteos.programar(con, base, AHORA))
    assert hecho["productos"] == 6
    nuevo = next(c for c in await conteos.listar(con) if c["id"] == hecho["id"])
    assert [nuevo["estado"], nuevo["resumen"]["total"], nuevo["resumen"]["contados"]] == ["Programado", 6, 0]

    # RN-48: se puede editar mientras no empiece (aquí, solo una categoría) y se reconstruyen las líneas
    bien(await conteos.programar(
        con, {**base, "alcance": "categoria", "categoria": "Alimentos"}, AHORA, editando_id=hecho["id"]
    ))
    assert await escalar(con, "SELECT COUNT(*) FROM lineas WHERE conteo_id = :id", {"id": hecho["id"]}) == 6

    # RN-47: al empezar se toma el stock de ese momento, se quitan los inactivos y se suman los nuevos
    await productos.cambiar_activo(con, 14, False)  # Carne de res
    bien(await productos.guardar(con, {
        "nombre": "Leche", "barras": "7861234599990", "categoria": "Alimentos",
        "bodegaId": C, "minimo": 5, "stock": 7,
    }, ADMIN, AHORA))

    mal(await conteos.iniciar(con, hecho["id"], JOSE, AHORA), "Acción no permitida")
    mal(await conteos.iniciar(con, hecho["id"], JUAN, en(0, 8)), "Aún no empieza", "El conteo empieza a las 9:00 AM.")
    # ya llegó su hora
    mal(await conteos.cancelar(con, hecho["id"], en(0, 9, 1)), "Acción no permitida")
    bien(await conteos.iniciar(con, hecho["id"], JUAN, AHORA))

    r = await conteos.obtener(con, hecho["id"])
    assert r["conteo"]["estado"] == "En curso"
    assert len(r["lineas"]) == 6  # 6 − Carne de res + Leche
    assert any(l["nombre"] == "Leche" and l["sistema"] == 7 for l in r["lineas"])
    assert not any(l["productoId"] == 14 for l in r["lineas"])
    mal(await productos.cambiar_activo(con, CEREAL, False),
        "No se puede desactivar", "El producto está en un conteo en curso.")

    # conteo ciego: el mapa no muestra lo contado hasta que cierre (RN-52)
    # (sin nota aunque la diferencia sea del 92 %)
    bien(await conteos.guardar_linea(
        con, {"conteoId": hecho["id"], "productoId": CEREAL, "contado": 1}, JUAN, AHORA
    ))

    async def visto(oculto: bool) -> int:
        m = await tablero.mapa(con, C, oculto)
        return next(p for p in m["productos"] if p["id"] == CEREAL)["linea"]["contado"]

    assert await visto(True) == 12  # la línea del conteo anterior
    assert await visto(False) == 1

    # otro conteo programado se puede cancelar antes de su hora
    mal(await conteos.programar(con, {
        "bodegaId": D, "responsableId": ANA, "inicio": en(2, 9), "fin": en(2, 11), "alcance": "toda",
    }, AHORA), "Responsable no válido")  # Ana está inactiva

    b = bien(await conteos.programar(con, {
        "bodegaId": A, "responsableId": CARLOS, "inicio": en(3, 9), "fin": en(3, 11),
        "alcance": "categoria", "categoria": "Electrónica",
    }, AHORA))
    bien(await conteos.cancelar(con, b["id"], AHORA))
    assert await una(con, "SELECT id FROM conteos WHERE id = :id", {"id": b["id"]}) is None
    assert await escalar(con, "SELECT COUNT(*) FROM lineas WHERE conteo_id = :id", {"id": b["id"]}) == 0


async def test_reportes_de_defecto_crear_aprobar_con_baja_y_rechazar(con):
    base = {
        "productoId": BOLIGRAFOS, "tipo": "Dañado", "unidades": 2, "descripcion": "Cajas rotas",
        "foto": "/fotos/evidencia.jpg", "usuarioId": JOSE,
    }
    mal(await reportes.crear(con, {**base, "descripcion": ""}, AHORA), "Campos incompletos.")
    mal(await reportes.crear(con, {**base, "foto": None}, AHORA), "Falta la evidencia.")
    mal(await reportes.crear(con, {**base, "unidades": 0}, AHORA), "Unidades no válidas")
    mal(await reportes.crear(con, {**base, "unidades": 99}, AHORA), "Unidades de más")

    nuevo = bien(await reportes.crear(con, {**base, "latitud": -0.95, "longitud": -80.7}, AHORA))
    assert nuevo["codigo"] == "REP-003"
    propios = await reportes.listar(con, usuario_id=JOSE)
    assert [x["codigo"] for x in propios] == ["REP-003", "REP-002", "REP-001"]
    assert propios[0]["latitud"] == -0.95

    bien(await reportes.aprobar(con, nuevo["id"], ADMIN, AHORA))
    assert (await productos.obtener(con, BOLIGRAFOS))["stock"] == 46
    mal(await reportes.aprobar(con, nuevo["id"], ADMIN, AHORA), "Acción no permitida")

    # RN-56: el Monitor está en un conteo en curso
    monitor = bien(await reportes.crear(con, {**base, "productoId": MONITOR, "unidades": 1}, AHORA))
    mal(await reportes.aprobar(con, monitor["id"], ADMIN, AHORA), "Producto en conteo")
    mal(await reportes.rechazar(con, monitor["id"], " ", ADMIN, AHORA), "Falta el motivo")
    bien(await reportes.rechazar(con, monitor["id"], "La foto no se ve.", ADMIN, AHORA))
    assert (await reportes.obtener(con, monitor["id"]))["motivo"] == "La foto no se ve."

    # el reporte del cereal (REP-002) baja 3 unidades
    bien(await reportes.aprobar(con, 2, ADMIN, AHORA))
    assert (await productos.obtener(con, CEREAL))["stock"] == 9

    # reporte hecho desde un conteo ciego: sin tope al enviarlo, se valida al aprobar
    ciego = bien(await reportes.crear(con, {**base, "unidades": 500, "sinTope": True}, AHORA))
    mal(await reportes.aprobar(con, ciego["id"], ADMIN, AHORA), "Stock insuficiente")
    bien(await reportes.rechazar(con, ciego["id"], "Cantidad imposible.", ADMIN, AHORA))

    # sin stock no se reporta
    todo = bien(await reportes.crear(con, {**base, "unidades": 46}, AHORA))
    bien(await reportes.aprobar(con, todo["id"], ADMIN, AHORA))
    mal(await reportes.crear(con, base, AHORA), "Sin stock")


async def test_catalogo_productos_escaner_y_ubicaciones(con):
    base = {"nombre": "Lápiz", "barras": "7861234500064", "categoria": "Suministros", "bodegaId": D, "minimo": 3}
    mal(await productos.guardar(con, {**base, "nombre": ""}, ADMIN, AHORA), "Campos incompletos")
    mal(await productos.guardar(con, {**base, "barras": "123"}, ADMIN, AHORA),
        "Código no válido", "El código de barras debe tener 13 dígitos.")
    # el 7861234500064 es el del Mouse
    mal(await productos.guardar(con, base, ADMIN, AHORA),
        "Código duplicado", "Ya existe un producto con ese código de barras.")
    mal(await productos.guardar(con, {**base, "barras": "7861234500071", "ubicacion": "P9-E01-N1"}, ADMIN, AHORA),
        "Ubicación no válida")

    nuevo = bien(await productos.guardar(
        con, {**base, "barras": "7861234500071", "ubicacion": "P1-E03-N2"}, ADMIN, AHORA
    ))
    assert (await productos.obtener(con, nuevo["id"]))["codigo"] == "PRD-055"

    # editar: el stock no se toca; cambiar de ubicación deja historial
    bien(await productos.guardar(con, {
        "id": nuevo["id"], **base, "barras": "7861234500071", "ubicacion": "P2-E01-N1", "stock": 999,
    }, ADMIN, AHORA))
    e = await productos.obtener(con, nuevo["id"])
    assert [e["stock"], e["ubicacion"]] == [0, "P2-E01-N1"]
    assert await escalar(
        con, "SELECT COUNT(*) FROM asignaciones WHERE producto_id = :id", {"id": nuevo["id"]}
    ) == 2

    # escáner del operador de la bodega A
    jose = (await usuarios.iniciar_sesion(con, "estudiante@uleam.edu.ec", "123456"))["usuario"]
    mal(await productos.validar_escaneo(con, "0000000000000", jose),
        "Código no registrado", "Pide al administrador que registre el producto en el catálogo.")
    mal(await productos.validar_escaneo(con, "7861234500071", jose),
        "Producto de otra bodega", "Este producto pertenece a Oficina D.")

    # el Mouse está en el conteo en curso
    mal(await productos.cambiar_activo(con, MOUSE, False), "No se puede desactivar")
    bien(await productos.cambiar_activo(con, 12, False))  # Mouse pad
    mouse_pad = await productos.obtener(con, 12)
    mal(await productos.validar_escaneo(con, mouse_pad["barras"], jose),
        "Producto inactivo", "Este producto fue desactivado por el administrador.")

    escaneo = bien(await productos.validar_escaneo(con, "7861234500064", jose))
    assert escaneo["producto"]["id"] == MOUSE

    mal(await productos.asignar_ubicacion(
        con, {"productoId": MOUSE, "ubicacion": "P2-E03-N1", "usuarioId": JOSE}, AHORA
    ), "Sin cambios", "El producto ya está en esa ubicación.")
    mal(await productos.asignar_ubicacion(
        con, {"productoId": MOUSE, "ubicacion": "P5-E01-N1", "usuarioId": JOSE}, AHORA
    ), "Ubicación no válida")
    bien(await productos.asignar_ubicacion(
        con, {"productoId": MOUSE, "ubicacion": "P3-E02-N1", "usuarioId": JOSE}, AHORA
    ))
    assert (await productos.obtener(con, MOUSE))["ubicacion"] == "P3-E02-N1"
    panel = await tablero.panel(con)
    assert panel["actividad"][0]["texto"] == "Jose David Pacheco asignó P3-E02-N1 a Mouse inalámbrico"

    # buscador: sin acentos ni mayúsculas
    assert [x["nombre"] for x in await productos.listar(con, texto="LAPIZ")] == ["Lápiz"]


async def test_usuarios_y_bodegas(con):
    base = {"nombre": "Pedro Gil", "correo": "pgil@uleam.edu.ec", "clave": "abc123",
            "rol": "Operador", "bodegaId": B}
    mal(await usuarios.guardar(con, {**base, "nombre": ""}), "Campos incompletos")
    mal(await usuarios.guardar(con, {**base, "correo": "pgil@gmail.com"}), "Correo no válido")
    mal(await usuarios.guardar(con, {**base, "correo": "MGARCIA@uleam.edu.ec"}), "Correo duplicado")
    mal(await usuarios.guardar(con, {**base, "clave": "123"}), "Contraseña corta")

    nuevo = bien(await usuarios.guardar(con, base))
    # editar sin tocar la clave
    bien(await usuarios.guardar(con, {**base, "id": nuevo["id"], "clave": ""}))
    bien(await usuarios.iniciar_sesion(con, "pgil@uleam.edu.ec", "abc123"))

    # RN-50 y administrador único
    mal(await usuarios.cambiar_activo(con, JOSE, False, ADMIN),
        "Conteo asignado", "Reasigna su conteo antes de desactivarlo.")
    mal(await usuarios.guardar(con, {
        **base, "id": JOSE, "nombre": "Jose", "correo": "estudiante@uleam.edu.ec", "bodegaId": B,
    }), "Conteo asignado", "Reasigna sus conteos antes de cambiar su rol o su bodega.")
    mal(await usuarios.cambiar_activo(con, ADMIN, False, ADMIN), "Acción no permitida",
        "No puedes desactivarte a ti mismo. Siempre debe quedar un administrador activo.")

    bien(await usuarios.cambiar_activo(con, nuevo["id"], False, ADMIN))
    r = await usuarios.iniciar_sesion(con, "pgil@uleam.edu.ec", "abc123")
    assert r["titulo"] == "Usuario inactivo"
    bien(await usuarios.cambiar_activo(con, ANA, True, ADMIN))  # reactivar a Ana

    # bodegas: no se quitan ubicaciones con productos (RN-45)
    a = await bodegas.obtener(con, A)
    datos = {"id": A, "nombre": a["nombre"], "categoria": a["categoria"], "jefeId": a["jefeId"],
             "pasillos": 3, "estantes": a["estantes"], "niveles": a["niveles"]}
    r = await bodegas.guardar(con, datos)
    assert r["titulo"] == "Ubicaciones en uso"
    assert r["mensaje"].startswith("Hay ") and r["mensaje"].endswith(
        " productos en ubicaciones que se eliminarían. Reubícalos primero con el Escáner."
    )
    bien(await bodegas.guardar(con, {**datos, "pasillos": 5}))
    mal(await bodegas.guardar(con, {**datos, "nombre": "almacén c"}), "Nombre duplicado")
    mal(await bodegas.guardar(con, {**datos, "niveles": 9}), "Distribución no válida")
    bien(await bodegas.guardar(con, {
        "nombre": "Bodega E", "categoria": "Herramientas", "pasillos": 2, "estantes": 3, "niveles": 2,
    }))
    assert (await tablero.totales_admin(con))["bodegas"] == 5


async def test_mapa_de_la_bodega_a_segun_la_guia(con):
    datos = await tablero.mapa(con, A, False)
    mapa = datos["mapa"]
    assert mapa["resumen"]["total"] == 24
    estantes = mapa["estantes"]
    assert estantes["P4-E06"]["estado"] == "Vacio"
    assert estantes["P2-E03"]["estado"] == "Critica"     # Mouse (24 %) y Mouse pad
    assert estantes["P1-E01"]["estado"] == "Media"       # Monitor 15 %
    assert estantes["P3-E01"]["estado"] == "SinContar"   # Audífonos sin contar
    assert estantes["P1-E02"]["estado"] == "SinNovedad"


async def test_dos_peticiones_a_la_vez_no_cierran_el_mismo_conteo_dos_veces(con):
    """Reemplaza a la prueba de la cola de repo.js.

    En el celular las escrituras iban en fila porque había una sola conexión. Aquí cada
    petición trae la suya, así que el candado de la fila (`FOR UPDATE SKIP LOCKED`) es
    lo que evita que dos servidores cierren el mismo conteo y dupliquen la actividad.
    """
    from app.db import engine

    fin = (await conteos.obtener(con, EN_CURSO))["conteo"]["fin"] + MIN

    async def cerrar() -> int:
        async with engine().connect() as c:
            async with c.begin():
                return await conteos.sincronizar(c, fin)

    primero, segundo = await asyncio.gather(cerrar(), cerrar())
    # uno cierra el conteo vencido y el otro no encuentra nada que cerrar
    assert sorted([primero, segundo]) == [0, 1]
    assert await escalar(
        con, "SELECT COUNT(*) FROM actividad WHERE texto LIKE 'Se agotó el tiempo%'"
    ) == 1
