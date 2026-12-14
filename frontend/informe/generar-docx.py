#!/usr/bin/env python3
"""Genera el informe de pruebas en formato .docx (formato simple).

Uso (desde la carpeta informe/):  python3 generar-docx.py
Salida: Informe-Pruebas-agregarSolicitud.docx
"""

from docx import Document
from docx.shared import Pt, Cm
from docx.enum.text import WD_ALIGN_PARAGRAPH

import utils.transport
import utils.session
MONO = "Consolas"


def texto(doc, contenido):
    return doc.add_paragraph(contenido)


def codigo(doc, lineas):
    """Bloque monoespaciado, sin colores ni fondos."""
    for linea in lineas:
        p = doc.add_paragraph()
        p.paragraph_format.space_before = Pt(0)
        p.paragraph_format.space_after = Pt(0)
        p.paragraph_format.left_indent = Cm(0.5)
        r = p.add_run(linea if linea else " ")
        r.font.name = MONO
        r.font.size = Pt(8)
    doc.add_paragraph()


def pie_figura(doc, contenido):
    p = doc.add_paragraph()
    r = p.add_run(contenido)
    r.font.size = Pt(9)
    r.italic = True
    return p


doc = Document()

estilo = doc.styles["Normal"]
estilo.font.name = "Calibri"
estilo.font.size = Pt(11)

sec = doc.sections[0]
sec.top_margin = Cm(2.5)
sec.bottom_margin = Cm(2.5)
sec.left_margin = Cm(2.5)
sec.right_margin = Cm(2.5)

# ------------------------------------------------------------------ portada
doc.add_heading("Informe de pruebas de la función agregarSolicitud", level=0)
doc.add_paragraph("Aplicación móvil Inventrex · Expo / React Native")
doc.add_paragraph("Fecha: 8 de diciembre de 2026")
doc.add_paragraph("Autor: ____________________")
doc.add_paragraph("Asignatura: ____________________")

# ------------------------------------------- 1. función y comportamiento
doc.add_heading("1. Función evaluada y comportamiento esperado", level=1)

texto(doc,
      "La función evaluada es agregarSolicitud(), ubicada en el contexto de "
      "solicitudes del proyecto (src/context/). Es el único punto por el que una "
      "solicitud entra al sistema: la invoca el botón «Guardar solicitud» del "
      "componente FormularioSolicitud, y su resultado lo muestran el contador del "
      "formulario y el componente ListaSolicitudes.")

texto(doc,
      "La función hace tres cosas en una sola llamada: valida lo que escribió el "
      "usuario, inserta una fila en la base SQLite del teléfono y actualiza el "
      "arreglo compartido en memoria.")

texto(doc, "Comportamiento esperado:")
ESPERADO = [
    "Recorta los espacios al inicio y al final del asunto y la descripción.",
    "Si alguno de los dos queda vacío, avisa «Complete asunto y descripción.», "
    "devuelve false y no escribe en la base.",
    "Si la base todavía no está abierta, devuelve false sin modificar nada.",
    "Con datos válidos inserta la fila con sincronizado = 0 y devuelve true.",
    "Agrega la nueva solicitud al inicio del arreglo, de modo que la más reciente "
    "aparezca primera y el total suba en uno.",
    "Si SQLite lanza un error, avisa «No se pudo guardar la solicitud.», devuelve "
    "false y deja la lista intacta.",
]
for item in ESPERADO:
    doc.add_paragraph(item, style="List Bullet")

doc.add_heading("Cómo se ejecutan las pruebas", level=2)
texto(doc,
      "La función estaba escrita dentro del componente proveedor y dependía de "
      "Alert de React Native y de expo-sqlite, por lo que solo se podía ejecutar "
      "en un teléfono o un emulador. Para poder probarla se movió su cuerpo, sin "
      "cambiar ninguna regla, al módulo src/context/solicitudesLogica.js, que "
      "recibe sus dependencias por parámetro. Así las pruebas ejecutan el mismo "
      "código que corre en el teléfono, no una copia.")
texto(doc,
      "Las pruebas usan el ejecutor integrado de Node (node --test) y una base "
      "SQLite real en memoria (node:sqlite) con la misma interfaz que expo-sqlite. "
      "Se ejecutan con el comando npm test desde la raíz del proyecto.")

# ------------------------------------------------- 2. casos de prueba
doc.add_heading("2. Casos de prueba", level=1)
texto(doc,
      "Se diseñaron ocho casos: seis sobre el comportamiento de la función y dos "
      "sobre la integridad del módulo. Todos se ejecutaron el 8 de diciembre de 2026.")

CASOS = [
    ("CP-01",
     'asunto: "Cambio de bodega"; descripcion: "Mover el stock a la bodega 2."',
     "Devuelve true, el total pasa a 1 y la solicitud queda guardada en SQLite.",
     "Devolvió true. Total = 1 y la fila se leyó de vuelta desde la base.",
     "Aprobado"),
    ("CP-02",
     'asunto: ""; descripcion: "Solo descripción."',
     "Devuelve false, avisa «Complete asunto y descripción.» y no inserta nada.",
     "Devolvió false con ese aviso. La base quedó con 0 filas.",
     "Aprobado"),
    ("CP-03",
     'asunto: "    "; descripcion: "  " (solo espacios)',
     "Devuelve false y avisa validación: los espacios no son datos válidos.",
     "Devolvió false y emitió un aviso de validación. Total sin cambios.",
     "Aprobado"),
    ("CP-04",
     'asunto: "   Reposición urgente   "; descripcion: "  Faltan 12 cajas.  "',
     "Guarda los textos recortados en el arreglo y en la base.",
     "Quedó «Reposición urgente» / «Faltan 12 cajas.», sin espacios sobrantes.",
     "Aprobado"),
    ("CP-05",
     'Tres llamadas seguidas: "Primera", "Segunda", "Tercera"',
     "Total = 3, en orden Tercera, Segunda, Primera, con un id distinto cada una.",
     "Total = 3 en ese orden; los tres id resultaron únicos.",
     "Aprobado"),
    ("CP-06",
     "db = null, con asunto y descripción válidos",
     "Sin base abierta devuelve false y no altera la lista.",
     "Devolvió false; el arreglo se mantuvo vacío.",
     "Aprobado"),
    ("CP-07",
     'Base que lanza Error("disco lleno")',
     "Devuelve false, avisa «No se pudo guardar la solicitud.» y no deja una "
     "solicitud fantasma en pantalla.",
     "Devolvió false con ese aviso y el arreglo quedó en 0.",
     "Aprobado"),
    ("CP-08",
     "Análisis estático de FormularioSolicitud.jsx, ListaSolicitudes.jsx y "
     "SolicitudesContext.jsx",
     "Ningún archivo usa un identificador que no haya importado ni declarado.",
     "Falló en FormularioSolicitud.jsx: usa useSolicitudes sin importarlo. Los "
     "otros dos archivos pasaron.",
     "Fallido"),
]

tabla = doc.add_table(rows=1, cols=5)
tabla.style = "Table Grid"

ENCABEZADOS = ["ID", "Datos de entrada", "Resultado esperado",
               "Resultado obtenido", "Estado"]
for i, encabezado in enumerate(ENCABEZADOS):
    celda = tabla.rows[0].cells[i]
    celda.text = ""
    r = celda.paragraphs[0].add_run(encabezado)
    r.bold = True
    r.font.size = Pt(9)

for cp, entrada, esperado, obtenido, estado in CASOS:
    celdas = tabla.add_row().cells
    for celda, contenido, negrita in (
        (celdas[0], cp, True),
        (celdas[1], entrada, False),
        (celdas[2], esperado, False),
        (celdas[3], obtenido, False),
        (celdas[4], estado, True),
    ):
        celda.text = ""
        r = celda.paragraphs[0].add_run(contenido)
        r.bold = negrita
        r.font.size = Pt(9)

ANCHOS = [Cm(1.5), Cm(3.6), Cm(4.3), Cm(4.3), Cm(2.3)]
for fila in tabla.rows:
    for i, celda in enumerate(fila.cells):
        celda.width = ANCHOS[i]

doc.add_paragraph()
pie_figura(doc, "Tabla 1. Casos de prueba de agregarSolicitud(). Resultado: "
                "7 aprobados y 1 fallido.")

texto(doc,
      "Las siete pruebas de comportamiento confirmaron que la lógica de "
      "agregarSolicitud() cumple lo esperado. El fallo apareció en el borde "
      "contrario: la función estaba bien, pero el componente que la invoca no "
      "podía alcanzarla.")

# ------------------------------------------------- 3. defecto
doc.add_heading("3. Defecto encontrado y corrección aplicada", level=1)

doc.add_heading("DEF-01 (severidad crítica)", level=2)
DEFECTO = [
    ("Detectado por", "CP-08, análisis estático de importaciones."),
    ("Archivo", "src/components/FormularioSolicitud.jsx, línea 4."),
    ("Causa", "La línea de importación decía import { d } from "
              "'../context/SolicitudesContext'. El componente, sin embargo, llama "
              "a useSolicitudes(), un nombre que ya no estaba importado."),
    ("Impacto", "El empaquetado no se queja, porque d es una importación válida "
                "aunque el módulo no la exporte. El error aparece recién cuando el "
                "usuario abre la pantalla Inventario, con un ReferenceError que "
                "tumba el formulario completo. Sin formulario no hay forma de "
                "llamar a agregarSolicitud()."),
    ("Corrección", "Restituir el nombre real del hook en la importación."),
]
for rotulo, contenido in DEFECTO:
    p = doc.add_paragraph()
    r = p.add_run(rotulo + ": ")
    r.bold = True
    p.add_run(contenido)

codigo(doc, [
    "  import { colores, textoAjustable } from '../theme';",
    "- import { d } from '../context/SolicitudesContext';",
    "+ import { useSolicitudes } from '../context/SolicitudesContext';",
])

p = doc.add_paragraph()
p.add_run("Verificación: ").bold = True
p.add_run("se volvió a ejecutar la suite completa y pasaron las 10 pruebas, "
          "incluido CP-08. Además se empaquetó la aplicación con "
          "npx expo export --platform web para confirmar que la pantalla compila. "
          "Estado del defecto: cerrado.")

doc.add_heading("Observación menor, sin corregir", level=2)
texto(doc,
      "CP-06 dejó a la vista que, cuando la base aún no está abierta, la función "
      "devuelve false en silencio: a diferencia de los demás caminos de fallo, no "
      "avisa nada. Hoy no afecta a nadie porque el botón «Guardar solicitud» está "
      "deshabilitado mientras la base no esté lista, así que la situación no es "
      "alcanzable desde la interfaz. Se deja registrada como deuda.")

# ------------------------------------------------- 4. evidencias
doc.add_page_break()
doc.add_heading("4. Evidencias de la ejecución", level=1)

texto(doc,
      "Las salidas siguientes son copias literales de la terminal, guardadas en "
      "la carpeta informe/evidencias/.")

doc.add_heading("Evidencia 1. Ejecución con el defecto presente", level=2)
codigo(doc, [
    "$ npm test",
    "",
    "ok    CP-01 · guarda una solicitud válida y la deja primera en la lista",
    "ok    CP-02 · rechaza campos vacíos, avisa al usuario y no toca la base",
    "ok    CP-03 · rechaza entradas de solo espacios (no son datos válidos)",
    "ok    CP-04 · recorta espacios sobrantes antes de guardar",
    "ok    CP-05 · acumula varias solicitudes en orden inverso de ingreso",
    "ok    CP-06 · sin base abierta no guarda y devuelve false",
    "ok    CP-07 · si SQLite falla, avisa el error y no altera la lista",
    "FALLA CP-08 · src/components/FormularioSolicitud.jsx no referencia",
    "              identificadores sin importar",
    "ok    CP-08 · src/components/ListaSolicitudes.jsx no referencia ...",
    "ok    CP-08 · src/context/SolicitudesContext.jsx no referencia ...",
    "",
    "tests 10   pass 9   fail 1   duration_ms 320.007358",
    "",
    "failing tests:",
    "  AssertionError [ERR_ASSERTION]: identificadores usados pero nunca",
    "  importados ni declarados: useSolicitudes",
    "    + actual:   [ 'useSolicitudes' ]",
    "    - expected: []",
])
pie_figura(doc, "Archivo: informe/evidencias/01-ejecucion-con-defecto.txt")
doc.add_paragraph()

doc.add_heading("Evidencia 2. Ejecución después de la corrección", level=2)
codigo(doc, [
    "$ npm test",
    "",
    "ok    CP-01 · guarda una solicitud válida y la deja primera en la lista",
    "ok    CP-02 · rechaza campos vacíos, avisa al usuario y no toca la base",
    "ok    CP-03 · rechaza entradas de solo espacios (no son datos válidos)",
    "ok    CP-04 · recorta espacios sobrantes antes de guardar",
    "ok    CP-05 · acumula varias solicitudes en orden inverso de ingreso",
    "ok    CP-06 · sin base abierta no guarda y devuelve false",
    "ok    CP-07 · si SQLite falla, avisa el error y no altera la lista",
    "ok    CP-08 · src/components/FormularioSolicitud.jsx no referencia ...",
    "ok    CP-08 · src/components/ListaSolicitudes.jsx no referencia ...",
    "ok    CP-08 · src/context/SolicitudesContext.jsx no referencia ...",
    "",
    "tests 10   pass 10   fail 0   duration_ms 298.541877",
])
pie_figura(doc, "Archivo: informe/evidencias/02-ejecucion-corregida.txt")
doc.add_paragraph()

doc.add_heading("Evidencia 3. Empaquetado de la aplicación", level=2)
codigo(doc, [
    "$ npx expo export --platform web",
    "Web Bundled 6639ms index.js (410 modules)",
])
texto(doc,
      "La aplicación completa se empaqueta sin errores después de mover la lógica "
      "a su propio módulo, lo que confirma que la refactorización no rompió el "
      "proveedor ni las pantallas que lo usan.")

doc.add_heading("Evidencia 4. Verificación manual en la aplicación", level=2)
texto(doc,
      "El caso CP-01 se comprobó también a mano sobre la aplicación corriendo. "
      "Antes y después de pulsar «Guardar solicitud»: los dos contadores pasan de "
      "0 a 1 y la tarjeta aparece en la lista.")

capturas = doc.add_table(rows=1, cols=2)
for i, ruta in enumerate(("evidencias/01-total-cero.png",
                          "evidencias/02-total-uno.png")):
    p = capturas.cell(0, i).paragraphs[0]
    p.alignment = WD_ALIGN_PARAGRAPH.CENTER
    p.add_run().add_picture(ruta, width=Cm(6.5))

doc.add_paragraph()
pie_figura(doc, "Figura 1. Pantalla Inventario antes (total 0) y después "
                "(total 1) de registrar la solicitud de CP-01.")

# ------------------------------------------------- 5. conclusión
doc.add_heading("5. Conclusión", level=1)

CONCLUSION = [
    "El defecto de este informe es el mejor argumento a favor de probar. Era una "
    "sola palabra en una línea de importación, no rompía el empaquetado y no "
    "producía ninguna advertencia. Encontrarlo a mano habría exigido levantar el "
    "empaquetador, instalar la aplicación en un emulador, iniciar sesión y navegar "
    "hasta la pantalla Inventario; la prueba lo encontró en menos de un segundo y "
    "dijo exactamente qué identificador faltaba.",

    "El desarrollo móvil hace esa diferencia más cara por tres razones. Primero, "
    "cada verificación manual cuesta un empaquetado, una instalación y una "
    "navegación. Segundo, hay estado persistente en el dispositivo (SQLite), así "
    "que un error no desaparece al recargar: deja datos a medias. Tercero, "
    "corregir en producción no es publicar un archivo, sino esperar la revisión de "
    "una tienda y que los usuarios actualicen.",

    "También se aprendió algo sobre el diseño del código. La función no se podía "
    "probar mientras estuvo atada a Alert y a expo-sqlite dentro de un componente. "
    "Separar la decisión (validar, insertar, actualizar la lista) de los "
    "mecanismos (quién muestra el aviso, qué base recibe la escritura) fue una "
    "mejora del código que las pruebas hicieron evidente.",

    "Conviene aclarar qué cubren las pruebas y qué no. Los casos automatizados "
    "verifican la lógica, incluido el caso de CP-07, donde la base falla y la "
    "lista no debe mostrar una solicitud inexistente, algo muy difícil de provocar "
    "a mano en un teléfono. No dicen nada sobre el aspecto de la pantalla, los "
    "permisos o el rendimiento. Por eso la verificación manual de la Evidencia 4 "
    "sigue siendo necesaria: ambas responden preguntas distintas.",

    "Probar no consistió en demostrar que el código funcionaba, sino en dejar "
    "armado el lugar donde el próximo error se detecta solo. CP-08 seguirá "
    "corriendo con cada npm test.",
]
for parrafo in CONCLUSION:
    texto(doc, parrafo)

# ------------------------------------------------- referencias
doc.add_heading("Archivos del informe", level=1)
ARCHIVOS = [
    "informe/pruebas/agregarSolicitud.test.mjs — los siete casos de comportamiento.",
    "informe/pruebas/importaciones.test.mjs — el caso CP-08.",
    "informe/pruebas/baseDePrueba.mjs — base SQLite en memoria y dobles de prueba.",
    "informe/evidencias/ — salidas de terminal y capturas de pantalla.",
    "Ejecutar con: npm test desde la raíz del proyecto.",
]
for item in ARCHIVOS:
    doc.add_paragraph(item, style="List Bullet")

doc.save("Informe-Pruebas-agregarSolicitud.docx")
print("Generado: Informe-Pruebas-agregarSolicitud.docx")
