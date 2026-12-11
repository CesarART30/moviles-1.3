"""Datos de ejemplo: el mismo contenido de `frontend/src/data/seed.js`.

Las fechas salen de "ahora", así la demo siempre tiene un conteo en curso con tiempo
disponible, y los números (15 %, 8 %, 22 %, 5 %…) son los de la guía de diseño.
Las contraseñas de la tabla se guardan hasheadas; las de aquí son las que se escriben
en el Login, iguales a las del prototipo para que la demo no cambie.
"""
from datetime import datetime

from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncConnection

from .security import hashear

MIN = 60_000

# nombre, correo, clave, rol, bodega, activo
USUARIOS = [
    ("Administrador", "admin@uleam.edu.ec", "admin123", "Administrador", None, True),
    ("Jose David Pacheco", "estudiante@uleam.edu.ec", "123456", "Operador", 1, True),
    ("Carlos López", "clopez@uleam.edu.ec", "123456", "Operador", 1, True),
    ("María García", "mgarcia@uleam.edu.ec", "123456", "Operador", 2, True),
    ("Juan Pérez", "jperez@uleam.edu.ec", "123456", "Operador", 3, True),
    ("Ana Martínez", "amartinez@uleam.edu.ec", "123456", "Operador", 4, False),
]

# nombre, categoría, jefe, pasillos, estantes, niveles
BODEGAS = [
    ("Bodega A", "Electrónica", 3, 4, 6, 4),
    ("Bodega B", "Textil", 4, 3, 6, 4),
    ("Almacén C", "Alimentos", 5, 5, 6, 4),
    ("Oficina D", "Suministros", 6, 2, 4, 3),
]

# n (PRD-0nn), nombre, bodega, categoría, ubicación, stock, mínimo, sku del proveedor
NOMBRADOS = [
    (1, 'Monitor LED 24"', 1, "Electrónica", "P1-E01-N1", 40, 10, None),
    (2, "Camiseta algodón", 2, "Textil", "P1-E02-N1", 80, 30, None),
    (3, "Caja de cereal", 3, "Alimentos", "P3-E02-N1", 12, 20, None),
    (4, "Resma de papel", 4, "Suministros", None, 25, 10, None),
    (5, "Teclado USB", 1, "Electrónica", "P1-E02-N2", 60, 20, None),
    (6, "Mouse inalámbrico", 1, "Electrónica", "P2-E03-N1", 50, 15, None),
    (7, "Cable HDMI 2 m", 1, "Electrónica", "P2-E04-N3", 30, 10, None),
    (8, "Audífonos Bluetooth", 1, "Electrónica", "P3-E01-N2", 20, 25, None),
    (9, "Pantalón jean", 2, "Textil", "P1-E03-N2", 45, 15, None),
    (10, "Chompa polar", 2, "Textil", "P2-E01-N1", 30, 10, None),
    (11, "Medias (paquete x3)", 2, "Textil", "P2-E05-N3", 32, 10, None),
    (12, "Mouse pad", 1, "Electrónica", "P2-E03-N3", 25, 10, None),
    # Almacén C: los SKU son los de DummyJSON (consulta de stock del proveedor)
    (13, "Manzanas", 3, "Alimentos", "P1-E01-N1", 5, 15, "GRO-BRD-APP-016"),
    (14, "Carne de res", 3, "Alimentos", "P1-E02-N1", 40, 15, "GRO-BRD-BEE-017"),
    (15, "Comida para gatos", 3, "Alimentos", "P2-E01-N1", 22, 15, "GRO-BRD-FOO-018"),
    (16, "Pollo", 3, "Alimentos", "P2-E02-N2", 12, 15, "GRO-BRD-CHI-019"),
    (17, "Aceite de cocina", 3, "Alimentos", "P4-E03-N1", 30, 15, "GRO-BRD-COO-020"),
    (18, "Bolígrafos (caja x12)", 4, "Suministros", "P1-E01-N1", 48, 15, None),
    (19, "Carpeta A4", 4, "Suministros", "P1-E02-N1", 66, 20, None),
]

# Hasta 41 productos en la Bodega A y 23 estantes con producto, como en la guía (P4-E06 queda vacío)
EXTRAS_A = [
    "Cargador USB-C 20 W", "Cable USB-C 1 m", "Cable Lightning 1 m", "Adaptador HDMI a VGA", "Hub USB 4 puertos",
    "Webcam HD 1080p", "Micrófono de escritorio", "Parlante Bluetooth", "Batería externa 10000 mAh", "Memoria USB 64 GB",
    "Memoria USB 128 GB", "Tarjeta microSD 64 GB", "Disco SSD 480 GB", "Disco externo 1 TB", "Router Wi-Fi",
    "Switch de red 8 puertos", "Cable de red 3 m", "Regleta con protector", "Mouse gamer", "Teclado inalámbrico",
    'Monitor LED 27"', "Soporte para monitor", "Base para laptop", "Lámpara LED de escritorio", "Auriculares con cable",
    "Control remoto universal", "Pilas AA (paquete x4)", "Pilas AAA (paquete x4)", "Cargador de auto", "Cámara de seguridad",
    "Impresora de etiquetas", "Lector de códigos de barras", "Teclado numérico USB", 'Tablet 10"', "Funda para laptop 15\"",
]
OCUPADOS_A = ["P1-E01", "P1-E02", "P2-E03", "P2-E04", "P3-E01", "P4-E06"]


def ean(n: int) -> str:
    """EAN-13 con dígito de control correcto."""
    base = f"78612345{n:04d}"
    suma = sum(int(d) * (3 if i % 2 else 1) for i, d in enumerate(base))
    return base + str((10 - (suma % 10)) % 10)


def productos() -> list[dict]:
    lista = [
        {
            "n": n, "nombre": nombre, "bodegaId": bodega_id, "categoria": categoria, "ubicacion": ubicacion,
            "stock": stock, "minimo": minimo, "sku": sku,
            # El Mouse usa el código de ejemplo de la guía.
            "barras": "7861234500064" if n == 6 else ean(n),
        }
        for n, nombre, bodega_id, categoria, ubicacion, stock, minimo, sku in NOMBRADOS
    ]
    estantes = [f"P{p}-E0{e}" for p in range(1, 5) for e in range(1, 7)]
    libres = [s for s in estantes if s not in OCUPADOS_A]
    for k, nombre in enumerate(EXTRAS_A):
        n = 20 + k
        lista.append({
            "n": n, "nombre": nombre, "bodegaId": 1, "categoria": "Electrónica", "sku": None, "barras": ean(n),
            "ubicacion": f"{libres[k // 2]}-N{(k % 2) + 1}",
            "stock": 20 + ((k * 7) % 41), "minimo": 10,
        })
    return lista


async def sembrar(con: AsyncConnection, ahora: int) -> None:
    hoy = datetime.fromtimestamp(ahora / 1000)

    def en(dias: int, h: int, m: int = 0) -> int:
        """Fecha local relativa a hoy, en milisegundos."""
        base = hoy.replace(hour=h, minute=m, second=0, microsecond=0)
        return int((base.timestamp() + dias * 86_400) * 1000)

    async def run(sql: str, p: dict | None = None):
        return await con.execute(text(sql), p or {})

    for nombre, correo, clave, rol, bodega_id, activo in USUARIOS:
        await run(
            "INSERT INTO usuarios (nombre, correo, clave, rol, bodega_id, activo)"
            " VALUES (:nombre, :correo, :clave, :rol, :bodega_id, :activo)",
            {"nombre": nombre, "correo": correo, "clave": hashear(clave), "rol": rol,
             "bodega_id": bodega_id, "activo": activo},
        )
    for nombre, categoria, jefe_id, pasillos, estantes, niveles in BODEGAS:
        await run(
            "INSERT INTO bodegas (nombre, categoria, jefe_id, pasillos, estantes, niveles)"
            " VALUES (:nombre, :categoria, :jefe_id, :pasillos, :estantes, :niveles)",
            {"nombre": nombre, "categoria": categoria, "jefe_id": jefe_id,
             "pasillos": pasillos, "estantes": estantes, "niveles": niveles},
        )

    prods = productos()
    for p in prods:
        await run(
            "INSERT INTO productos (id, codigo, sku, barras, nombre, categoria, bodega_id, ubicacion, stock, minimo)"
            " VALUES (:id, :codigo, :sku, :barras, :nombre, :categoria, :bodega_id, :ubicacion, :stock, :minimo)",
            {"id": p["n"], "codigo": f"PRD-{p['n']:03d}", "sku": p["sku"], "barras": p["barras"],
             "nombre": p["nombre"], "categoria": p["categoria"], "bodega_id": p["bodegaId"],
             "ubicacion": p["ubicacion"], "stock": p["stock"], "minimo": p["minimo"]},
        )
    # Los ids se insertaron a mano: la secuencia tiene que seguir desde el último.
    await run("SELECT setval('productos_id_seq', (SELECT MAX(id) FROM productos))")

    stock_de = {p["n"]: p["stock"] for p in prods}
    de_bodega_a = [p["n"] for p in prods if p["bodegaId"] == 1]

    async def conteo(c: dict) -> None:
        fila = await run(
            "INSERT INTO conteos (bodega_id, responsable_id, inicio, fin, alcance, ciego, estado,"
            " iniciado_en, finalizado_en, cierre, aprobado_por, aprobado_en)"
            " VALUES (:bodega_id, :responsable_id, :inicio, :fin, :alcance, :ciego, :estado,"
            " :iniciado_en, :finalizado_en, :cierre, :aprobado_por, :aprobado_en) RETURNING id",
            {
                "bodega_id": c["bodegaId"], "responsable_id": c["responsableId"], "inicio": c["inicio"],
                "fin": c["fin"], "alcance": c.get("alcance", "toda"), "ciego": bool(c.get("ciego")),
                "estado": c["estado"], "iniciado_en": c.get("iniciadoEn"), "finalizado_en": c.get("finalizadoEn"),
                "cierre": c.get("cierre"), "aprobado_por": c.get("aprobadoPor"), "aprobado_en": c.get("aprobadoEn"),
            },
        )
        conteo_id = fila.scalar_one()
        for linea in c["lineas"]:
            producto_id, sistema, contado = linea[0], linea[1], linea[2]
            observacion = linea[3] if len(linea) > 3 else None
            await run(
                "INSERT INTO lineas (conteo_id, producto_id, sistema, contado, observacion)"
                " VALUES (:conteo_id, :producto_id, :sistema, :contado, :observacion)",
                {"conteo_id": conteo_id, "producto_id": producto_id, "sistema": sistema,
                 "contado": contado, "observacion": observacion},
            )

    # Bodega A, conteo anterior ya revisado: de él salen los estados "sin novedad" del mapa
    def linea_previa(n: int) -> tuple:
        s = stock_de[n]
        k = n - 20
        if k >= 0 and k % 9 == 0:
            sistema = s + 1
        elif k >= 0 and k % 13 == 5:
            sistema = s - 1
        else:
            sistema = s
        return (n, sistema, s, None)

    await conteo({
        "bodegaId": 1, "responsableId": 3, "inicio": en(-8, 8), "fin": en(-8, 14), "estado": "Revisado",
        "iniciadoEn": en(-8, 8, 5), "finalizadoEn": en(-8, 13, 40), "cierre": "operador",
        "aprobadoPor": 1, "aprobadoEn": en(-8, 15, 20),
        "lineas": [linea_previa(n) for n in de_bodega_a],
    })
    # Bodega A, conteo cíclico en curso: 4 de 5 productos, 15 % de discrepancia. La jornada de 6 h termina
    # en una hora redonda (entre 2 y 3 h desde ahora), como el 8:00 AM - 2:00 PM de la guía.
    fin_en_curso = -(-(ahora + 120 * MIN) // (60 * MIN)) * (60 * MIN)
    await conteo({
        "bodegaId": 1, "responsableId": 2, "inicio": fin_en_curso - 360 * MIN, "fin": fin_en_curso,
        "alcance": "seleccion", "estado": "En curso", "iniciadoEn": fin_en_curso - 355 * MIN,
        "lineas": [
            (1, 40, 34), (5, 60, 60), (6, 50, 38, "Hay 12 unidades en tránsito a Bodega B."),
            (7, 30, 39, "Llegó un lote sin registrar."), (8, 20, None),
        ],
    })
    # Bodega A, próxima semana, conteo ciego de toda la bodega
    await conteo({
        "bodegaId": 1, "responsableId": 2, "inicio": en(7, 8), "fin": en(7, 14), "estado": "Programado",
        "ciego": True, "lineas": [(n, stock_de[n], None) for n in de_bodega_a],
    })
    # Bodega B, finalizado ayer y esperando al administrador (8 %)
    await conteo({
        "bodegaId": 2, "responsableId": 4, "inicio": en(-1, 8), "fin": en(-1, 14), "estado": "Por revisar",
        "iniciadoEn": en(-1, 8, 5), "finalizadoEn": en(-1, 13, 48), "cierre": "operador",
        "lineas": [(2, 80, 72), (9, 45, 45), (10, 30, 35, "Llegaron 5 unidades de una devolución sin registrar."),
                   (11, 32, 30)],
    })
    # Almacén C, revisado (22 %): el stock actual ya es lo contado
    await conteo({
        "bodegaId": 3, "responsableId": 5, "inicio": en(-2, 8), "fin": en(-2, 14), "estado": "Revisado",
        "iniciadoEn": en(-2, 8, 5), "finalizadoEn": en(-2, 13, 30), "cierre": "operador",
        "aprobadoPor": 1, "aprobadoEn": en(-2, 15, 20),
        "lineas": [(3, 14, 12), (13, 3, 5), (14, 44, 40), (15, 30, 22), (16, 22, 12), (17, 37, 30)],
    })
    # Oficina D, revisado (5 %)
    await conteo({
        "bodegaId": 4, "responsableId": 6, "inicio": en(-3, 9), "fin": en(-3, 13), "estado": "Revisado",
        "iniciadoEn": en(-3, 9, 5), "finalizadoEn": en(-3, 12, 40), "cierre": "operador",
        "aprobadoPor": 1, "aprobadoEn": en(-3, 14),
        "lineas": [(4, 29, 25), (18, 45, 48), (19, 66, 66)],
    })

    async def reporte(p, tipo, unidades, descripcion, usuario_id, creado_en, estado, decidido=None):
        await run(
            "INSERT INTO reportes (producto_id, tipo, unidades, descripcion, usuario_id, creado_en, estado,"
            " decidido_por, decidido_en)"
            " VALUES (:p, :tipo, :unidades, :descripcion, :usuario_id, :creado_en, :estado, :por, :en)",
            {"p": p, "tipo": tipo, "unidades": unidades, "descripcion": descripcion, "usuario_id": usuario_id,
             "creado_en": creado_en, "estado": estado, "por": 1 if decidido else None, "en": decidido},
        )

    await reporte(1, "Dañado", 1, "Pantalla con rayones en la esquina inferior.", 2, en(-1, 10), "Aprobado", en(-1, 12))
    await reporte(3, "Vencido", 3, "Lote con fecha de caducidad pasada.", 2, ahora - 150 * MIN, "En revisión")

    # últimas asignaciones del Escáner: Cable HDMI y Teclado USB (la guía)
    async def ubica(p, desde, hasta_ubi, creado_en):
        await run(
            "INSERT INTO asignaciones (producto_id, desde, hasta, usuario_id, creado_en)"
            " VALUES (:p, :desde, :hasta, 2, :creado_en)",
            {"p": p, "desde": desde, "hasta": hasta_ubi, "creado_en": creado_en},
        )

    await ubica(5, None, "P1-E02-N2", ahora - 133 * MIN)
    await ubica(7, "P2-E01-N3", "P2-E04-N3", ahora - 120 * MIN)

    async def evento(texto, creado_en):
        await run("INSERT INTO actividad (texto, creado_en) VALUES (:texto, :creado_en)",
                  {"texto": texto, "creado_en": creado_en})

    await evento("Ajuste aprobado en Almacén C", en(-2, 15, 20))
    await evento("María García finalizó el conteo de Bodega B", en(-1, 13, 48))
    await evento("Nuevo reporte REP-002 · Caja de cereal (Vencido)", ahora - 150 * MIN)
    await evento("Jose David Pacheco asignó P2-E04-N3 a Cable HDMI 2 m", ahora - 120 * MIN)


async def restablecer(con: AsyncConnection, ahora: int) -> None:
    """Borra las tablas del negocio y las vuelve a crear con los datos de ejemplo."""
    from .esquema import crear

    await crear(con)
    await sembrar(con, ahora)
