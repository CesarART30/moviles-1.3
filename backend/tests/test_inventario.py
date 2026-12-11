"""Las mismas pruebas de `frontend/src/logica/inventario.test.js`, caso por caso.

Sirven para comprobar que el puerto a Python no cambió ninguna regla. No tocan la base.
"""
from datetime import datetime

from app.logica import inventario as L

HOY = int(datetime(2026, 10, 2, 10, 0).timestamp() * 1000)  # Oct 2, 2026 10:00


def h(hh: int, mm: int = 0, dias: int = 0) -> int:
    return int(datetime(2026, 10, 2 + dias, hh, mm).timestamp() * 1000)


def test_discrepancia_ejemplos_de_la_guia():
    parcial = [
        {"sistema": 40, "contado": 34}, {"sistema": 60, "contado": 60}, {"sistema": 50, "contado": 38},
        {"sistema": 30, "contado": 39}, {"sistema": 20, "contado": None},
    ]
    r = L.resumen(parcial)
    assert [r["contados"], r["faltantes"], r["sobrantes"], L.formato_pct(r["pct"])] == [4, 18, 9, "15"]

    parcial[4]["contado"] = 0  # finalizar sin contar los audífonos (RN-25)
    assert L.formato_pct(L.resumen(parcial)["pct"]) == "23,5"

    textil = L.resumen([
        {"sistema": 80, "contado": 72}, {"sistema": 45, "contado": 45},
        {"sistema": 30, "contado": 35}, {"sistema": 32, "contado": 30},
    ])
    assert [textil["faltantes"], textil["sobrantes"], L.formato_pct(textil["pct"])] == [10, 5, "8"]
    assert L.formato_pct(L.pct_producto(30, 35)) == "16,7"
    assert L.pct_producto(0, 3) == 100


def test_umbrales_y_resultado_por_producto():
    assert [L.nivel(x) for x in (9.9, 10, 19.9, 20)] == ["ok", "revisar", "revisar", "critica"]
    assert L.resultado(20, 18) == {"tipo": "Faltante", "n": 2}
    assert L.resultado(20, 20)["tipo"] == "Cuadra"
    assert L.resultado(20, None)["tipo"] == "SinContar"
    assert L.exige_observacion(50, 38, False) is True   # 24 %
    assert L.exige_observacion(50, 38, True) is False   # conteo ciego
    assert L.exige_observacion(40, 34, False) is False  # 15 %


def test_programar_conteo_validaciones_en_el_orden_de_la_guia():
    base = {"bodegaId": 1, "responsableId": 2, "inicio": h(8, 0, 7), "fin": h(14, 0, 7), "alcance": "toda"}
    assert L.validar_programacion(base, HOY) is None
    assert L.validar_programacion({**base, "responsableId": None}, HOY)["titulo"] == "Campos incompletos"
    assert L.validar_programacion({**base, "inicio": h(8, 0, -1), "fin": h(14, 0, -1)}, HOY)["titulo"] == "Fecha no válida"
    assert L.validar_programacion({**base, "fin": h(8, 0, 7)}, HOY)["titulo"] == "Horario no válido"
    assert L.validar_programacion({**base, "fin": h(17, 0, 7)}, HOY)["titulo"] == "Horario no válido"  # 9 h
    # hoy con la hora de fin ya pasada (RN-46)
    assert "ya pasó" in L.validar_programacion({**base, "inicio": h(7), "fin": h(9)}, HOY)["mensaje"]
    assert L.validar_programacion({**base, "alcance": "seleccion", "seleccion": []}, HOY)["titulo"] == "Sin productos"

    ocupados = [{"id": 9, "bodegaId": 1, "responsableId": 3, "desde": h(10, 0, 7), "hasta": h(12, 0, 7)}]
    assert L.validar_programacion(base, HOY, ocupados)["titulo"] == "Bodega ocupada"
    otro = [{**ocupados[0], "bodegaId": 1, "responsableId": 2}]
    assert L.validar_programacion({**base, "bodegaId": 2}, HOY, otro)["titulo"] == "Responsable ocupado"
    assert L.validar_programacion(base, HOY, ocupados, 9) is None  # editando el mismo conteo


def test_boton_de_inventarios_rn49():
    def c(**extra) -> dict:
        return {"id": 1, "responsableId": 2, "estado": "Programado", "inicio": h(8), "fin": h(14), **extra}

    assert L.boton_conteo([c()], 2, HOY)["tipo"] == "iniciar"
    assert L.boton_conteo([c(inicio=h(11))], 2, HOY)["texto"] == "Tu conteo de hoy empieza a las 11:00 AM"
    assert L.boton_conteo([c(estado="En curso")], 2, HOY)["tipo"] == "continuar"
    assert L.boton_conteo([c(inicio=h(8, 0, 7), fin=h(14, 0, 7))], 2, HOY)["tipo"] == "ninguno"
    assert L.boton_conteo([c()], 3, HOY)["tipo"] == "ninguno"       # no es su conteo
    assert L.boton_conteo([c(fin=h(9))], 2, HOY)["tipo"] == "ninguno"  # ya terminó


def test_ubicaciones_y_codigos():
    b = {"pasillos": 4, "estantes": 6, "niveles": 4}
    assert L.codigo_ubicacion(2, 3, 1) == "P2-E03-N1"
    assert L.leer_ubicacion("p2-e03-n1") == {"p": 2, "e": 3, "n": 1}
    assert L.leer_ubicacion("P2-E03") is None
    assert L.ubicacion_existe(L.leer_ubicacion("P4-E06-N4"), b) is True
    assert L.ubicacion_existe(L.leer_ubicacion("P5-E01-N1"), b) is False
    assert L.rango_ubicaciones(b) == "96 ubicaciones · de P1-E01-N1 a P4-E06-N4"
    assert L.es_barras("7861234500064") is True
    assert L.es_barras("12345") is False
    assert L.correo_institucional("Ana@ULEAM.edu.ec") is True
    assert L.correo_institucional("@uleam.edu.ec") is False
    assert L.codigo_reporte(3) == "REP-003"
    assert L.iniciales("Jose David Pacheco") == "JP"
    assert L.iniciales("Administrador") == "AD"


def test_mapa_el_estante_toma_el_peor_estado_de_sus_productos_rn31():
    b = {"pasillos": 4, "estantes": 6, "niveles": 4}

    def lin(s: int, c: int | None) -> dict:
        return {"sistema": s, "contado": c, "inicio": 1, "responsable": "X"}

    m = L.armar_mapa(b, [
        {"ubicacion": "P1-E01-N1", "linea": lin(40, 34)},            # 15 % media
        {"ubicacion": "P2-E03-N1", "linea": lin(50, 38)},            # 24 % crítica
        {"ubicacion": "P2-E03-N3", "linea": lin(25, 25)},            # cuadra, comparte estante
        {"ubicacion": "P3-E01-N2", "linea": lin(20, None)},          # sin contar
        {"ubicacion": "P1-E02-N2", "linea": lin(60, 60), "enRevision": True},  # reporte en revisión → crítica
        {"ubicacion": "P3-E03-N1", "linea": lin(10, 10)},
    ])
    e = m["estantes"]
    estados = [e[k]["estado"] for k in ("P1-E01", "P2-E03", "P3-E01", "P1-E02", "P3-E03", "P4-E06")]
    assert estados == ["Media", "Critica", "SinContar", "Critica", "SinNovedad", "Vacio"]
    assert m["resumen"] == {"total": 24, "contados": 4, "conDiferencias": 3}


def test_formatos():
    assert L.restante((2 * 60 + 15) * 60_000) == "2h 15m"
    assert L.restante(42_000) == "0m 42s"
    assert L.fecha_corta(h(9)) == "Oct 2"
    assert L.rango_horas(h(8), h(14)) == "8:00–14:00"
    assert L.cuando_fue(h(9, 30), HOY) == "09:30"
    assert L.cuando_fue(h(9, 30, -1), HOY) == "Ayer"
    assert L.horas_de(6 * L.HORA) == "6 h"
    # día + minutos del día, ida y vuelta
    assert L.en_dia(h(23, 59), 8 * 60) == h(8)
    assert L.en_dia(h(3), 14 * 60 + 30) == h(14, 30)
    assert L.minutos_del_dia(h(14, 30)) == 14 * 60 + 30
    # extras del puerto a Python
    assert L.dia_semana(h(9)) == "Vie"  # 2 de octubre de 2026
    assert L.observaciones(
        {"estado": "Por revisar", "ciego": 0}, {"contados": 4, "total": 5, "faltantes": 18, "sobrantes": 9, "pct": 15.0}
    ) == "Esperando revisión del administrador. Discrepancia 15 %."


def test_tope_de_las_cantidades():
    """`MAX_CANTIDAD` es lo que aguanta una columna `integer` de PostgreSQL."""
    assert L.MAX_CANTIDAD == 2_147_483_647
    assert L.cantidad_valida(0) is True
    assert L.cantidad_valida(L.MAX_CANTIDAD) is True
    assert L.cantidad_valida(L.MAX_CANTIDAD + 1) is False
    assert L.cantidad_valida(-1) is False
    assert L.cantidad_valida(0, minimo=1) is False   # unidades de un reporte: al menos 1
    assert L.cantidad_valida(1, minimo=1) is True
    assert L.cantidad_valida(1.5) is False           # no es entero
    assert L.cantidad_valida(True) is False          # un booleano no es una cantidad
    assert L.cantidad_valida(None) is False
