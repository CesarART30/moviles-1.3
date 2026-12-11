"""Reglas puras de Inventrex: el mismo contenido de `frontend/src/logica/inventario.js`.

No toca la base de datos ni HTTP, así que se prueba con `pytest tests/test_inventario.py`.
Las fechas son enteros en milisegundos (como en la app) y se interpretan en la zona
horaria del servidor, igual que `new Date(ms)` en el celular.
"""
from __future__ import annotations

import math
import re
import unicodedata
from datetime import datetime, timedelta
from typing import Any, Iterable, Sequence

HORA = 3_600_000
MAX_VENTANA = 8 * HORA  # RN-33
SUFIJO_CORREO = "@uleam.edu.ec"
# Tope de cualquier cantidad de unidades: es lo que aguanta una columna `integer` de
# PostgreSQL. Sin este límite un número absurdo escrito a mano llegaba a la base y
# reventaba la petición en vez de mostrar una alerta.
MAX_CANTIDAD = 2_147_483_647

MESES = ["Ene", "Feb", "Mar", "Abr", "May", "Jun", "Jul", "Ago", "Sep", "Oct", "Nov", "Dic"]
DIAS = ["Dom", "Lun", "Mar", "Mié", "Jue", "Vie", "Sáb"]


def _fecha(ms: int) -> datetime:
    return datetime.fromtimestamp(ms / 1000)


def _ms(d: datetime) -> int:
    return int(d.timestamp() * 1000)


# ---------- Texto y fechas ----------
def norm(s: Any) -> str:
    texto = "" if s is None else str(s)
    sin_tildes = "".join(c for c in unicodedata.normalize("NFD", texto) if unicodedata.category(c) != "Mn")
    return sin_tildes.lower()


def plural(n: int, uno: str, varios: str) -> str:
    return uno if n == 1 else varios


def iniciales(nombre: str) -> str:
    p = str(nombre).strip().split()
    letras = (p[0][0] + p[-1][0]) if len(p) > 1 else p[0][:2]
    return letras.upper()


def inicio_del_dia(ms: int) -> int:
    return _ms(_fecha(ms).replace(hour=0, minute=0, second=0, microsecond=0))


def fecha_corta(ms: int) -> str:
    d = _fecha(ms)
    return f"{MESES[d.month - 1]} {d.day}"


def fecha_larga(ms: int) -> str:
    return f"{fecha_corta(ms)}, {_fecha(ms).year}"


def dia_semana(ms: int) -> str:
    # En JS getDay() es 0 = domingo; en Python weekday() es 0 = lunes.
    return DIAS[(_fecha(ms).weekday() + 1) % 7]


def hora12(ms: int) -> str:
    d = _fecha(ms)
    return f"{d.hour % 12 or 12}:{d.minute:02d} {'AM' if d.hour < 12 else 'PM'}"


def hora24(ms: int) -> str:
    d = _fecha(ms)
    return f"{d.hour:02d}:{d.minute:02d}"


def hora_corta(ms: int) -> str:
    d = _fecha(ms)
    return f"{d.hour}:{d.minute:02d}"


def rango_horas(a: int, b: int) -> str:
    return f"{hora_corta(a)}–{hora_corta(b)}"


def cuando_fue(ms: int, ahora: int) -> str:
    """"Hoy" / "Ayer" / "Oct 2": para la actividad reciente."""
    dias = round((inicio_del_dia(ahora) - inicio_del_dia(ms)) / 86_400_000)
    if dias == 0:
        return hora24(ms)
    return "Ayer" if dias == 1 else fecha_corta(ms)


def restante(ms: int) -> str:
    s = max(0, math.floor(ms / 1000))
    h, m = s // 3600, (s % 3600) // 60
    return f"{h}h {m}m" if h > 0 else f"{m}m {s % 60:02d}s"


def en_dia(dia: int, minutos: int) -> int:
    """Día (cualquier instante de ese día) + minutos desde la medianoche → instante."""
    base = _fecha(dia).replace(hour=0, minute=0, second=0, microsecond=0)
    return _ms(base + timedelta(minutes=minutos))


def minutos_del_dia(ms: int) -> int:
    d = _fecha(ms)
    return d.hour * 60 + d.minute


def horas_de(ms: int) -> str:
    h = ms / HORA
    return f"{int(h)} h" if h.is_integer() else f"{h:.1f}".replace(".", ",") + " h"


def formato_pct(n: float) -> str:
    texto = f"{round(n * 10) / 10:.1f}".replace(".", ",")
    return texto[:-2] if texto.endswith(",0") else texto


def cantidad_valida(n: Any, minimo: int = 0) -> bool:
    """Un entero de unidades dentro de lo que se puede guardar (`minimo` … MAX_CANTIDAD)."""
    return isinstance(n, int) and not isinstance(n, bool) and minimo <= n <= MAX_CANTIDAD


def codigo_reporte(id_: int) -> str:
    return f"REP-{id_:03d}"


def codigo_producto(n: int) -> str:
    return f"PRD-{n:03d}"


# ---------- Diferencia y discrepancia (RN-21, RN-22) ----------
def resultado(sistema: int, contado: int | None) -> dict:
    if contado is None:
        return {"tipo": "SinContar", "n": 0}
    d = contado - sistema
    tipo = "Faltante" if d < 0 else "Sobrante" if d > 0 else "Cuadra"
    return {"tipo": tipo, "n": abs(d)}


def pct_producto(sistema: int, contado: int) -> float:
    dif = abs(contado - sistema)
    if sistema == 0:
        return 100.0 if dif > 0 else 0.0
    return (dif / sistema) * 100


def nivel(pct: float) -> str:
    """RN-08: menos de 10 % aceptable, 10 a 19 % revisar, 20 % o más crítica."""
    return "ok" if pct < 10 else "revisar" if pct < 20 else "critica"


PALABRA_NIVEL = {"ok": "aceptable", "revisar": "revisar", "critica": "crítica"}


def resumen(lineas: Iterable[dict]) -> dict:
    contados = faltantes = sobrantes = base = 0
    lineas = list(lineas)
    for l in lineas:
        if l.get("contado") is None:
            continue
        contados += 1
        base += l["sistema"]
        d = l["contado"] - l["sistema"]
        if d < 0:
            faltantes -= d
        else:
            sobrantes += d
    dif = faltantes + sobrantes
    if base == 0:
        pct = 100.0 if dif > 0 else 0.0
    else:
        pct = (dif / base) * 100
    return {"contados": contados, "total": len(lineas), "faltantes": faltantes, "sobrantes": sobrantes, "pct": pct}


def exige_observacion(sistema: int, contado: int, ciego: Any) -> bool:
    """RN-23: con 20 % o más hay que explicar la diferencia (no aplica en conteo ciego, RN-52)."""
    return not ciego and pct_producto(sistema, contado) >= 20


# ---------- Ventana de un conteo ----------
def hasta(c: dict) -> int:
    return c["reabiertoHasta"] if c.get("reabiertoHasta") is not None else c["fin"]


def desde(c: dict) -> int:
    return c["reabiertoDesde"] if c.get("reabiertoDesde") is not None else c["inicio"]


def es_reconteo(c: dict) -> bool:
    return c["estado"] == "En curso" and c.get("reabiertoHasta") is not None


def solapan(a: dict, b: dict) -> bool:
    return a["inicio"] < b["fin"] and b["inicio"] < a["fin"]


def ventana_reconteo(c: dict, ahora: int) -> dict:
    """RN-55: el reconteo dura lo mismo que la ventana original (máximo 8 h) desde que se pide."""
    return {"desde": ahora, "hasta": ahora + min(MAX_VENTANA, c["fin"] - c["inicio"])}


def validar_programacion(
    p: dict, ahora: int, ocupados: Sequence[dict] = (), editando_id: int | None = None
) -> dict | None:
    """`ocupados`: conteos Programado / En curso con su ventana efectiva
    {id, bodegaId, responsableId, desde, hasta}. Devuelve None si todo está bien."""
    bodega_id, responsable_id = p.get("bodegaId"), p.get("responsableId")
    inicio, fin = p.get("inicio"), p.get("fin")
    alcance, seleccion = p.get("alcance"), p.get("seleccion")

    if not bodega_id or not responsable_id or not inicio or not fin:
        return {"titulo": "Campos incompletos", "mensaje": "Completa bodega, responsable, fecha y horario."}
    if inicio_del_dia(inicio) < inicio_del_dia(ahora):
        return {"titulo": "Fecha no válida", "mensaje": "El conteo no puede programarse en una fecha pasada."}
    if fin <= inicio or fin - inicio > MAX_VENTANA:
        return {
            "titulo": "Horario no válido",
            "mensaje": "La hora de fin debe ser posterior a la de inicio y el conteo no puede durar más de 8 horas.",
        }
    if fin <= ahora:  # RN-46
        return {"titulo": "Horario no válido", "mensaje": "La hora de fin ya pasó. Elige una hora posterior a la actual."}
    if alcance == "seleccion" and not seleccion:
        return {"titulo": "Sin productos", "mensaje": "Selecciona al menos un producto."}

    choques = [
        o for o in ocupados
        if o["id"] != editando_id and solapan({"inicio": inicio, "fin": fin}, {"inicio": o["desde"], "fin": o["hasta"]})
    ]
    if any(o["bodegaId"] == bodega_id for o in choques):
        return {"titulo": "Bodega ocupada", "mensaje": "La bodega ya tiene un conteo programado o en curso en ese horario."}
    if any(o["responsableId"] == responsable_id for o in choques):
        return {"titulo": "Responsable ocupado", "mensaje": "El responsable ya tiene otro conteo en ese horario."}
    return None


def boton_conteo(conteos: Sequence[dict], usuario_id: int, ahora: int) -> dict:
    """Qué botón ve el operador en Inventarios (RN-49)."""
    mios = [c for c in conteos if c["responsableId"] == usuario_id]
    en_curso = next((c for c in mios if c["estado"] == "En curso" and hasta(c) > ahora), None)
    if en_curso:
        return {"tipo": "continuar", "conteo": en_curso, "texto": "Continuar conteo"}
    hoy = sorted(
        (c for c in mios
         if c["estado"] == "Programado" and c["fin"] > ahora and inicio_del_dia(c["inicio"]) == inicio_del_dia(ahora)),
        key=lambda c: c["inicio"],
    )
    abierto = next((c for c in hoy if c["inicio"] <= ahora), None)
    if abierto:
        return {"tipo": "iniciar", "conteo": abierto, "texto": "Iniciar conteo de hoy"}
    if hoy:
        return {"tipo": "espera", "conteo": hoy[0], "texto": f"Tu conteo de hoy empieza a las {hora12(hoy[0]['inicio'])}"}
    return {"tipo": "ninguno", "conteo": None, "texto": "No tienes conteos programados hoy"}


# ---------- Ubicaciones (RN-29) ----------
def codigo_estante(p: int, e: int) -> str:
    return f"P{p}-E{e:02d}"


def codigo_ubicacion(p: int, e: int, n: int) -> str:
    return f"{codigo_estante(p, e)}-N{n}"


_UBICACION = re.compile(r"^P(\d+)-E(\d+)-N(\d+)$", re.IGNORECASE)


def leer_ubicacion(texto: Any) -> dict | None:
    m = _UBICACION.match(str("" if texto is None else texto).strip())
    return {"p": int(m[1]), "e": int(m[2]), "n": int(m[3])} if m else None


def ubicacion_existe(u: dict | None, b: dict) -> bool:
    return bool(u) and 1 <= u["p"] <= b["pasillos"] and 1 <= u["e"] <= b["estantes"] and 1 <= u["n"] <= b["niveles"]


def total_ubicaciones(b: dict) -> int:
    return b["pasillos"] * b["estantes"] * b["niveles"]


def rango_ubicaciones(b: dict) -> str:
    return (
        f"{total_ubicaciones(b)} ubicaciones · de {codigo_ubicacion(1, 1, 1)} "
        f"a {codigo_ubicacion(b['pasillos'], b['estantes'], b['niveles'])}"
    )


def es_barras(t: Any) -> bool:
    """RN-42: solo largo y dígitos (el EAN de ejemplo no cierra su dígito de control)."""
    return bool(re.fullmatch(r"\d{13}", str("" if t is None else t)))


def correo_institucional(c: Any) -> bool:
    texto = str("" if c is None else c).strip()
    return texto.lower().endswith(SUFIJO_CORREO) and len(texto) > len(SUFIJO_CORREO)


# ---------- Mapa de bodega (RN-31) ----------
PEOR_A_MEJOR = ["Critica", "Media", "SinContar", "SinNovedad"]


def peor_estado(estados: Sequence[str]) -> str:
    if not estados:
        return "Vacio"
    return next((e for e in PEOR_A_MEJOR if e in estados), "Vacio")


def estado_por_linea(linea: dict | None, en_revision: bool) -> str:
    if en_revision:
        return "Critica"
    if not linea or linea.get("contado") is None:
        return "SinContar"
    p = pct_producto(linea["sistema"], linea["contado"])
    return "Critica" if p >= 20 else "Media" if p >= 10 else "SinNovedad"


def armar_mapa(bodega: dict, productos: Iterable[dict]) -> dict:
    """`productos`: [{ubicacion, enRevision, linea: {sistema, contado, inicio, responsable} | None, ...}]"""
    estantes: dict[str, dict] = {}
    for p in range(1, bodega["pasillos"] + 1):
        for e in range(1, bodega["estantes"] + 1):
            estantes[codigo_estante(p, e)] = {"p": p, "e": e, "items": []}

    for pr in productos:
        u = leer_ubicacion(pr.get("ubicacion"))
        est = estantes.get(codigo_estante(u["p"], u["e"])) if u else None
        if est and u["n"] <= bodega["niveles"]:
            est["items"].append(
                {**pr, "nivel": u["n"], "estado": estado_por_linea(pr.get("linea"), pr.get("enRevision", False))}
            )

    contados = con_diferencias = 0
    for est in estantes.values():
        est["estado"] = peor_estado([i["estado"] for i in est["items"]])
        lineas = [i["linea"] for i in est["items"] if i.get("linea")]
        est["ultimo"] = max(lineas, key=lambda l: l["inicio"]) if lineas else None
        if est["estado"] not in ("Vacio", "SinContar"):
            contados += 1
        if est["estado"] in ("Media", "Critica"):
            con_diferencias += 1

    return {
        "estantes": estantes,
        "resumen": {"total": len(estantes), "contados": contados, "conDiferencias": con_diferencias},
    }


# ---------- Gestión (RN-61) ----------
def observaciones(c: dict, r: dict) -> str:
    if c["estado"] == "En curso":
        if c["ciego"]:
            return "Conteo ciego en curso."
        return f"Conteo en curso: {r['contados']} de {r['total']} productos contados."
    if c["estado"] == "Por revisar":
        return f"Esperando revisión del administrador. Discrepancia {formato_pct(r['pct'])} %."
    return f"Discrepancia {formato_pct(r['pct'])} %: {r['faltantes']} u faltantes y {r['sobrantes']} u sobrantes."
