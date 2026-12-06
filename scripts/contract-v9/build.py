#!/usr/bin/env python3
"""
Contract blank v9: the v8 text, laid out like a notarial document.

  python3 scripts/contract-v9/build.py          v9 (do not rebuild: contracts are signed on it)
  python3 scripts/contract-v9/build.py v10      v10: v9 + the 60-minute grace in 3.4

v10 (owner, 2026-12-06): the courtesy margin on the return time in 3.4 is 60 minutes
(v9: 30). Same words otherwise, so v10 must come out with exactly the v9 layout
(shared/contract-layout-v9.js): the script checks it and stops if anything moved.
For v10 the files below are written with "v10" in place of "v9", except the layout.

Reads scripts/contract-v9/contrato-v8.html (the v8 source; only the deposit period in 5.3 changes, see below) and writes
  scripts/contract-v9/contrato-v9.html      the blank, for the record
  public/contracts/contrato-v9.pdf          the blank every v9 contract is signed on
  public/contracts/v9/page-NN.webp          page images for the signing page
  shared/contract-layout-v9.js              where each value goes (top-left points)

Every place a value goes is a <span class="slot" data-k="key">. The blank is printed
twice by headless Chrome: once with markers inside the slots (probe), once empty.
The markers give the coordinates; the script checks that both prints put every word
of the contract in the same place, so the coordinates hold for the blank.
Needs: Google Chrome, PyMuPDF (pymupdf), cwebp.
"""
import html
import json
import re
import subprocess
import sys
import tempfile
from pathlib import Path

import pymupdf

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[1]
SRC = HERE / "contrato-v8.html"
CHROME = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"

src = SRC.read_text()
# Owner, 2026-12-05: the deposit is released within 7 working days (v8 said 14).
src = src.replace("plazo máximo de 14 días hábiles", "plazo máximo de 7 días hábiles").replace(
    "within a maximum of 14 working days", "within a maximum of 7 working days")
VER = sys.argv[1] if len(sys.argv) > 1 else "v9"
if VER not in ("v9", "v10"):
    sys.exit(f"unknown version {VER}")
if VER == "v10":
    # Owner, 2026-12-06: 1 hour of courtesy on the return time (v9 said 30 minutes).
    for a, b in (("margen de cortesía de 30 minutos", "margen de cortesía de 60 minutos"),
                 ("grace period of 30 minutes", "grace period of 60 minutes")):
        assert src.count(a) == 1, a
        src = src.replace(a, b)
img = re.search(r'<img src="(data:image[^"]+)" alt="Vehículo', src).group(1)


def esc(s):
    return html.escape(s, quote=False)


def slot(k, cls="slot"):
    return f'<span class="{cls}" data-k="{k}"></span>'


BOX_IDS = []


def box(k):
    """A tick box; the probe marks it with a short number (a key does not fit in 8.5 pt)."""
    BOX_IDS.append(k)
    return f'<span class="bx" data-k="{len(BOX_IDS) - 1}"></span>'


def area(k):
    return f'<span class="area"><span class="tl" data-k="{k}"></span><span class="br" data-k="{k}"></span></span>'


# ── CSS ───────────────────────────────────────────────────────────────────────
CSS = """
@page { size: A4; margin: 17mm 15mm 18mm 15mm;
  @bottom-left { content: "CAMPER RETREAT S.L. · NIF B56742075"; font: 7.5pt Arial, Helvetica, sans-serif; color: #000; }
  @bottom-center { content: "Página " counter(page) " de " counter(pages); font: 7.5pt Arial, Helvetica, sans-serif; color: #000; }
  @bottom-right { content: "Iniciales · Initials:"; font: 7.5pt Arial, Helvetica, sans-serif; color: #000; padding-right: 92pt; } }
html { font-family: Arial, Helvetica, sans-serif; font-size: 8.4pt; line-height: 1.4; color: #000; }
body { margin: 0; }
i { font-style: normal; }
h1 { font-size: 13pt; text-align: center; margin: 8pt 0 1pt; letter-spacing: .3pt; }
h1.en-title { font-size: 10.5pt; font-weight: normal; margin-bottom: 3pt; }
.lead { text-align: center; font-size: 7.8pt; margin: 0 0 9pt; }
h2 { font-size: 9pt; letter-spacing: .8pt; text-transform: uppercase; border-top: 1.2pt solid #000; padding: 3pt 0 2pt; margin: 11pt 0 4pt; }
h3 { font-size: 9pt; margin: 7pt 0 3pt; }
p { margin: 0 0 3pt; text-align: justify; hyphens: manual; }
.row { display: grid; grid-template-columns: 1fr 1fr; column-gap: 16pt; break-inside: avoid; }
.row > div { min-width: 0; }
.hrow { break-after: avoid; }
.note p { font-size: 7.9pt; }
p.sub { padding-left: 11pt; }
.trow { column-gap: 16pt; }
.trow > div { display: grid; grid-template-columns: 62% 38%; }
.trow .c { border: 0.5pt solid #000; padding: 1.5pt 4pt; font-size: 8pt; text-align: left; }
.trow .c:nth-child(2) { margin-left: -0.5pt; }
.trow.thead { margin-top: 2pt; }
.trow + .trow .c { border-top: none; }
.trow + .row:not(.trow) { margin-top: 4pt; }
.trow.thead .c { background: #f2f2f2; font-weight: bold; }
.small, .small p { font-size: 8pt; }
.pb { break-before: page; }
/* header */
.doc-head { display: grid; grid-template-columns: 1.2fr 1fr; gap: 12pt; align-items: stretch; }
.doc-head .brand { border: 1pt solid #000; padding: 6pt 8pt; font-size: 8.3pt; line-height: 1.5; }
.doc-head .brand b.n { font-size: 10.5pt; letter-spacing: .5pt; display: block; margin-bottom: 2pt; }
/* tables */
table.kv { width: 100%; border-collapse: collapse; margin: 2pt 0 5pt; }
table.kv tr { break-inside: avoid; }
table.kv th, table.kv td { border: 0.6pt solid #000; padding: 3pt 6pt; text-align: left; vertical-align: middle; font-weight: normal; }
table.kv th { width: 40%; background: #f2f2f2; font-size: 8.1pt; line-height: 1.25; }
table.kv th i, .ax i, table.pc i { display: block; font-size: 7.3pt; color: #444; }
table.kv td { font-size: 8.4pt; }
table.kv td.v { font-weight: bold; }
table.kv.head th { width: 36%; }
table.pc { width: 100%; border-collapse: collapse; margin: 2pt 0 5pt; }
table.pc tr { break-inside: avoid; }
table.pc th, table.pc td { border: 0.6pt solid #000; padding: 3pt 6pt; text-align: left; vertical-align: middle; font-weight: normal; font-size: 8.1pt; line-height: 1.3; }
table.pc th { width: 30%; background: #f2f2f2; }
table.pc td.both { }
.slot { display: block; height: 11.8pt; position: relative; }
.bx { display: inline-block; width: 8.5pt; height: 8.5pt; border: 0.7pt solid #000; vertical-align: -1.5pt; margin-right: 2pt; position: relative; }
.area { position: absolute; inset: 0; display: block; }
.area .tl { position: absolute; left: 0; top: 0; }
.area .br { position: absolute; right: 0; bottom: 0; }
.rel { position: relative; }
/* signatures */
table.sigt { width: 100%; border-collapse: collapse; margin-top: 6pt; break-inside: avoid; }
table.sigt th, table.sigt td { border: 0.6pt solid #000; padding: 3pt 6pt; text-align: left; font-weight: normal; font-size: 8.1pt; vertical-align: middle; }
table.sigt th { width: 50%; background: #f2f2f2; font-weight: bold; }
table.sigt th i, table.sigt td i { display: inline; font-weight: normal; color: #444; }
table.sigt td.s { height: 58pt; position: relative; }
.ax table.sigt td.s { height: 34pt; }
.ax table.sigt { margin-top: 3pt; }
table.sigt td .lab { color: #444; font-size: 7.3pt; display: block; }
/* annex */
.ax { font-size: 7.8pt; line-height: 1.25; break-before: page; }
.ax-title { display: flex; justify-content: space-between; align-items: flex-end; border-top: 1.6pt solid #000; border-bottom: 0.6pt solid #000; padding: 3pt 0 2pt; margin-bottom: 4pt; }
.ax-title b { font-size: 11pt; letter-spacing: .4pt; display: block; }
.ax-title span.en { font-size: 8.8pt; }
.ax table { width: 100%; border-collapse: collapse; margin-bottom: 5pt; }
.ax td, .ax th { border: 0.6pt solid #000; padding: 1.6pt 5pt; text-align: left; vertical-align: middle; font-weight: normal; }
.ax .k, .ax tr.h th, .ax tr.h td { background: #f2f2f2; }
.ax .v { font-weight: bold; }
.ax .c { text-align: center; width: 26pt; }
.ax i { font-size: 6.6pt; }
.ax-grid { display: grid; grid-template-columns: 41% 1fr; gap: 8pt; }
.ax .pic { border: 0.6pt solid #000; padding: 3pt 4pt 4pt; }
.ax .pic .cap { font-weight: bold; border-bottom: 0.6pt solid #000; padding-bottom: 2pt; margin-bottom: 3pt; }
.ax .pic .cap i { display: inline; }
.ax .pic .imgw { position: relative; }
.ax .pic img { width: 100%; display: block; }
.ax table.legend td { font-size: 7pt; padding: 1.5pt 2pt; text-align: center; }
.ax table.chk td { padding: 1pt 5pt; line-height: 1.15; font-size: 7.4pt; }
.ax table.chk i { font-size: 6.2pt; }
.ax table.chk td.c, .ax table.chk th.c { width: 22pt; }
.ax table.dmg td.n { width: 18pt; text-align: center; }
.ax table.dmg td.t { width: 25%; }
.ax table.amt td.a { width: 68pt; text-align: right; }
.ax table.yn td { font-size: 7.7pt; }
.ax .decl p { font-size: 7.6pt; }
"""

# ── header + title ────────────────────────────────────────────────────────────
HEAD = f"""<div class="doc-head"><div class="brand"><b class="n">CAMPER RETREAT S.L.</b>NIF <b>B56742075</b><br>Calle Donoso Cortés, 26, 5.º izq., 03012 Alicante (España)<br>Tel. / WhatsApp <b>+34 624 038 085</b><br>Email <b>camper.retreat.alicante@gmail.com</b><br>IBAN <b>ES03 0182 0102 1102 0165 2834</b> (BBVA)</div>
<table class="kv head"><tr><th>Contrato n.º<i>Agreement no.</i></th><td class="v">{slot("hdNumber")}</td></tr>
<tr><th>Lugar<i>Place</i></th><td class="v">{slot("hdPlace")}</td></tr>
<tr><th>Fecha<i>Date</i></th><td class="v">{slot("hdDate")}</td></tr>
<tr><th>Reserva n.º<i>Booking no.</i></th><td class="v">{slot("hdBooking")}</td></tr></table></div>
"""


def kv_rows(pairs):
    out = '<table class="kv">'
    for es_, en_, k in pairs:
        out += f'<tr><th>{es_}<i>{en_}</i></th><td class="v">{slot(k)}</td></tr>'
    return out + "</table>\n"


def kv_fixed(pairs):
    out = '<table class="kv">'
    for es_, en_, v in pairs:
        out += f'<tr><th>{es_}<i>{en_}</i></th><td class="v">{v}</td></tr>'
    return out + "</table>\n"


LESSOR = kv_fixed([
    ("Razón social · NIF", "Company · Tax ID (NIF)", "CAMPER RETREAT S.L. · B56742075"),
    ("Domicilio social", "Registered address", "Calle Donoso Cortés, 26, 5.º izq., 03012 Alicante (España / Spain)"),
    ("Teléfono / WhatsApp · Email", "Telephone / WhatsApp · E-mail", "+34 624 038 085 · camper.retreat.alicante@gmail.com"),
    ("IBAN", "IBAN", "ES03 0182 0102 1102 0165 2834 (BBVA)"),
])

FIELD_KEYS_MAIN = ["fullName", "doc", "docDates", "licenseNumber", "licenseCountry", "licenseDates",
                   "birth", "nationality", "address", "contact", "taxResidence"]
FIELD_KEYS_EXTRA = ["extraDriverName", "extraDriverDoc", "extraDriverLicense", "extraDriverDates", "extraDriverAddress"]

# ── build the body from the v8 source ─────────────────────────────────────────
body = src[src.index("<body>") + 6: src.index("</body>")]

# 1. Title block: header table first, the old "Lugar y fecha" line goes (it is in the header).
body = body.replace("<h1>CONTRATO DE ALQUILER", HEAD + "<h1>CONTRATO DE ALQUILER", 1)
body = re.sub(r'<div class="row ls"><div class="es"><p>Lugar y fecha:.*?</div></div>\n', "", body, count=1)

# 2. Lessor paragraph -> table (same data).
body = re.sub(r'<div class="row "><div class="es"><p>CAMPER RETREAT S\.L\. — NIF.*?</div></div>\n', LESSOR, body, count=1)

# 3. Lessee / extra driver dotted lines -> tables.
field_re = re.compile(r'<div class="row field"><div class="es"><p class="fl">(.*?)</p></div><div class="en"><p class="dots">\.+</p></div></div>\n')
labels = field_re.findall(body)
assert len(labels) == 16, len(labels)


def split_label(lab):
    lab = lab.rstrip(":").rstrip()
    es_, en_ = lab.split(" · <i>")
    return es_, en_.replace("</i>", "")


blocks = re.findall(r'(?:<div class="row field">.*?</div></div>\n)+', body)
assert len(blocks) == 2
body = body.replace(blocks[0], kv_rows([(*split_label(l), k) for l, k in zip(labels[:11], FIELD_KEYS_MAIN)]), 1)
body = body.replace(blocks[1], kv_rows([(*split_label(l), k) for l, k in zip(labels[11:], FIELD_KEYS_EXTRA)]), 1)

# 4. Particular conditions -> one table: concept (es / en) | value or the fixed text in both languages.
pc_start = body.index('<div class="row ls"><div class="es"><p>Reserva realizada')
pc_end = body.index('<div class="row hrow"><div class="es"><h3>Estado del vehículo en la entrega')
pc_rows = re.findall(r'<div class="row ls"><div class="es"><p>(.*?)</p></div><div class="en"><p>(.*?)</p></div></div>', body[pc_start:pc_end])
assert len(pc_rows) == 16, len(pc_rows)
DOTS = re.compile(r"\.{6,}")


def pc_row(es_, en_):
    """'Label: rest' in both languages -> one table row."""
    le, re_ = es_.split(":", 1)
    ln, rn = en_.split(":", 1)
    re_, rn = re_.strip(), rn.strip()
    th = f"<th>{le}<i>{ln}</i></th>"
    if le.startswith("Reserva realizada"):
        val = (f'{box("src_web")}campervlc.com &nbsp; {box("src_yescapa")}Yescapa &nbsp; {box("src_other")}otro · <i style="display:inline">other</i>'
               f'<br>Reserva n.º · <i style="display:inline">Booking no.</i>: {slot("bookingRef", "slot inl")}')
        return f'<tr>{th}<td colspan="2">{val}</td></tr>'
    if le.startswith("Kilometraje incluido"):
        val = (f'{box("km_100")}100 km/noche · <i style="display:inline">night</i> &nbsp; {box("km_200")}200 km/noche · <i style="display:inline">night</i> (opción · <i style="display:inline">option</i>) &nbsp; '
               f'{box("km_unlimited")}ilimitado · <i style="display:inline">unlimited</i> (opción · <i style="display:inline">option</i>)'
               f'<br>Total km incluidos · <i style="display:inline">Total km included</i>: {slot("kmTotal", "slot inl")}')
        return f'<tr>{th}<td colspan="2">{val}</td></tr>'
    if DOTS.search(re_):
        key = {"Entrega (fecha y hora)": "pickup", "Devolución (fecha y hora límite)": "return",
               "Precio total del alquiler (IVA incluido)": "price", "Kilómetros — salida / llegada": "odometer",
               "Combustible (diésel) — salida / llegada": "fuelLevels", "Territorio autorizado (apdo. 7.2)": "territory",
               "Forma de pago del alquiler y de la fianza (apdo. 5.1)": "payment",
               "Tarjeta utilizada (titular y últimos 4 dígitos)": "card"}[le]
        return f'<tr>{th}<td colspan="2" class="v" style="font-weight:bold">{slot(key)}</td></tr>'
    return f"<tr>{th}<td>{re_}</td><td>{rn}</td></tr>"


pc_html = '<table class="pc">' + "".join(pc_row(a, b) for a, b in pc_rows) + "</table>\n"
body = body[:pc_start] + pc_html + body[pc_end:]

# 5. "Daños preexistentes anotados" lines -> two filled lines.
body = re.sub(r'<div class="full ls"><p>\.+</p><p>\.+</p></div>',
              f'<table class="kv"><tr><td class="v">{slot("damage1")}</td></tr><tr><td class="v">{slot("damage2")}</td></tr></table>', body, count=1)

# 6. Signatures of the contract.
SIGT = f"""<table class="sigt"><tr><th>El Arrendador <i>· The Lessor</i></th><th>El Arrendatario <i>· The Lessee</i></th></tr>
<tr><td class="s">{area("sigLessor")}</td><td class="s">{area("sigLessee")}</td></tr>
<tr><td><span class="lab">Nombre · Name</span><b>CAMPER RETREAT S.L.</b> · {slot("sigLessorName", "slot inl")}</td><td><span class="lab">Nombre · Name</span>{slot("sigLesseeName")}</td></tr>
<tr><td><span class="lab">Lugar y fecha · Place and date</span>{slot("sigPlaceDate1")}</td><td><span class="lab">DNI / Pasaporte · ID / Passport</span>{slot("sigLesseeDoc")}</td></tr></table>"""
body = re.sub(r'<div class="sig">\n<div>El Arrendador.*?</div>\n<div>El Arrendatario.*?</div>\n</div>', SIGT, body, count=1, flags=re.S)

# 7. Annexes I-A / I-B.
import importlib.util  # noqa: E402

CHECK_ESTADO = [("freshWater", "Depósito de agua limpia lleno", "Fresh water tank full"),
                ("greyWater", "Aguas grises vacías", "Grey water tank empty"),
                ("cassette", "Casete del WC vacío y limpio", "Toilet cassette empty and clean"),
                ("gas", "2 bombonas de gas", "2 gas bottles"),
                ("interiorClean", "Limpieza interior correcta", "Interior properly clean"),
                ("tyresLights", "Neumáticos y luces OK", "Tyres and lights OK"),
                ("documents", "Documentación del vehículo a bordo (copias compulsadas)", "Vehicle documents on board (certified copies)"),
                ("keys", "Llaves (1 juego)", "Keys (1 set)")]
CHECK_EQUIPO = [("campingTable", "Mesa y sillas de camping", "Camping table and chairs"),
                ("beachChairs", "3 sillas de playa · sombrilla", "3 beach chairs · beach umbrella"),
                ("kitchenware", "Menaje de cocina", "Kitchenware"),
                ("bedding", "Almohadas y mantas", "Pillows and blankets"),
                ("bookedExtras", "Opciones contratadas", "Options booked"),
                ("cableHose", "Cable eléctrico y manguera", "Power cable and water hose")]


def annex(p, co):
    code, es_, en_ = ("I-B", "ACTA DE DEVOLUCIÓN (CHECK-OUT)", "RETURN REPORT (CHECK-OUT)") if co else ("I-A", "ACTA DE ENTREGA (CHECK-IN)", "HANDOVER REPORT (CHECK-IN)")

    def checks(title, en, items):
        r = f'<tr class="h"><td><b>{title}</b><i>{en}</i></td><td class="c">Sí<i>Yes</i></td><td class="c">No<i>No</i></td></tr>'
        for k, a, b in items:
            r += f'<tr><td>{a}<i>{b}</i></td><td class="c">{box(p + "y_" + k)}</td><td class="c">{box(p + "n_" + k)}</td></tr>'
        return r

    fuel = "".join(f'<td class="c">{l}<br>{box(p + "fuel" + str(i))}</td>' for i, l in enumerate(["¼", "½", "¾", "4/4"], 1))
    dmg_title = ("Daños nuevos observados en la devolución", "New damage observed on return") if co else ("Daños preexistentes observados en la entrega", "Pre-existing damage observed at handover")
    rows = "".join(f'<tr><td class="n">{slot(p + "dn" + str(i))}</td><td class="t">{slot(p + "dt" + str(i))}</td><td>{slot(p + "dd" + str(i))}</td></tr>' for i in range(1, 4))
    h = f"""<div class="ax">
<div class="ax-title"><div><b>ANEXO {code}. {es_}</b><span class="en">ANNEX {code}. {en_}</span></div><div>Contrato n.º · <i style="display:inline">Agreement no.</i> {slot(p + "number", "slot inl")}</div></div>
<table><tr><td class="k">Vehículo<i>Vehicle</i></td><td class="v">McLouis Yearling 89 · 1022 MPG</td><td class="k">Reserva n.º<i>Booking no.</i></td><td class="v">{slot(p + "booking")}</td></tr>
<tr><td class="k">Fecha y hora<i>Date and time</i></td><td class="v">{slot(p + "when")}</td><td class="k">Dimensiones<i>Dimensions</i></td><td>ancho · <i style="display:inline">width</i> 2,30 m · alto · <i style="display:inline">height</i> 3,30 m · largo · <i style="display:inline">length</i> 7,48 m</td></tr></table>
<div class="ax-grid"><div><div class="pic"><div class="cap">Estado exterior · <i>Exterior condition</i></div><div class="imgw"><img src="{img}" alt="Vehículo · Vehicle">{area(p + "drawing")}</div></div>
<table class="legend"><tr><td><b>X</b> golpe / abolladura<i>dent</i></td><td><b>/</b> arañazo<i>scratch</i></td><td><b>O</b> rotura / fisura<i>break / crack</i></td><td><b>●</b> falta pieza<i>missing part</i></td></tr></table>
<p class="small">Marque los daños sobre la foto · <i style="display:inline">Mark any damage on the photo</i>.</p></div>
<div><table><tr><td class="k">Kilómetros<i>Mileage</i></td><td class="v" colspan="4">{slot(p + "km")}</td></tr>
<tr><td class="k">Combustible<i>Fuel</i></td>{fuel}</tr></table>
<table class="chk">{checks("Estado", "Condition", CHECK_ESTADO)}{checks("Equipamiento", "Equipment", CHECK_EQUIPO)}</table></div></div>
<table class="dmg"><tr class="h"><td class="n">N.º</td><td class="t">Tipo<i>Type</i></td><td>{dmg_title[0]} · ubicación y descripción<i>{dmg_title[1]} · location and description</i></td></tr>{rows}</table>
"""
    if co:
        amt = "".join(f'<tr><td>{slot(p + "ac" + str(i))}</td><td class="a v">{slot(p + "aa" + str(i))}</td></tr>' for i in range(1, 4))
        h += f"""<table class="amt"><tr class="h"><td>Importes a deducir de la fianza o a cobrar en tarjeta (apdos. 3.7, 3.8, 5.4 y 5.7)<i>Amounts to be deducted from the security deposit or charged to the card (secs. 3.7, 3.8, 5.4 and 5.7)</i></td><td class="a">Importe<i>Amount</i></td></tr>{amt}<tr class="h"><td class="v">Total</td><td class="a v">{slot(p + "atotal")}</td></tr></table>"""

    def yn(a, b, k):
        return f'<td>{a}<i>{b}</i></td><td class="c">{box(p + k + "_y")}Sí</td><td class="c">{box(p + k + "_n")}No</td>'

    h += f'<table class="yn"><tr>{yn("Fotografías fechadas tomadas", "Dated photographs taken", "photos")}{yn("Mascotas a bordo", "Pets on board", "pets")}</tr>'
    if co:
        h += f'<tr>{yn("Revisión realizada en presencia del Arrendatario", "Inspection carried out in the presence of the Lessee", "present")}<td colspan="3"></td></tr>'
    h += "</table>"
    if not co:
        h += '<div class="row decl"><div class="es"><p>El Arrendatario acepta la descripción del estado del vehículo y del equipamiento reflejada en esta Acta. Todo daño que no conste en ella se presumirá producido durante el alquiler, salvo prueba en contrario (apdo. 3.2).</p></div><div class="en"><p>The Lessee accepts the description of the condition of the vehicle and the equipment recorded in this Report. Any damage not recorded in it shall be presumed to have occurred during the rental, unless proven otherwise (sec. 3.2).</p></div></div>'
    h += f"""<table class="sigt"><tr><th>El Arrendador <i>· The Lessor</i></th><th>El Arrendatario <i>· The Lessee</i></th></tr>
<tr><td class="s">{area(p + "sigLessor")}</td><td class="s">{area(p + "sigLessee")}</td></tr>
<tr><td><span class="lab">Nombre · Name</span>{slot(p + "lessorName")}</td><td><span class="lab">Nombre · Name</span>{slot(p + "lesseeName")}</td></tr></table></div>"""
    return h


a_start = body.index('<div class="pb"></div>\n<h2 class="ah">ANEXO I-A')
body = body[:a_start] + annex("a1_", False) + annex("a2_", True) + "\n"

title = re.search(r"<title>(.*?)</title>", src).group(1)
BLANK = f"""<!doctype html>
<html lang="es"><head><meta charset="utf-8"><title>{title} ({VER})</title>
<style>{CSS}</style></head><body>
{body}
</body></html>
"""

PROBE_CSS = """
.slot { position: relative; }
.slot::before { content: "QQ" attr(data-k) "QQ"; font-size: 3pt; line-height: 3pt; position: absolute; left: 0; top: 4pt; }
.slot::after { content: "ZZ" attr(data-k) "ZZ"; font-size: 3pt; line-height: 3pt; position: absolute; right: 0; top: 4pt; }
.bx::before { content: "BB" attr(data-k) "BB"; font-size: 2.6pt; line-height: 2.6pt; position: absolute; left: 1pt; top: 1pt; white-space: nowrap; }
.area .tl::before { content: "TL" attr(data-k) "TL"; font-size: 3pt; line-height: 3pt; }
.area .br::before { content: "BR" attr(data-k) "BR"; font-size: 3pt; line-height: 3pt; }
"""
BLANK = BLANK.replace(".slot { display: block; height: 11.8pt; position: relative; }", ".slot { display: block; height: 11.8pt; position: relative; }\n.slot.inl { display: inline-block; min-width: 120pt; vertical-align: bottom; }")


def render(html_text, out_pdf):
    with tempfile.NamedTemporaryFile("w", suffix=".html", delete=False) as f:
        f.write(html_text)
        tmp = f.name
    subprocess.run([CHROME, "--headless=new", "--disable-gpu", "--no-pdf-header-footer", f"--print-to-pdf={out_pdf}", f"file://{tmp}"],
                   check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)


(HERE / f"contrato-{VER}.html").write_text(BLANK)
work = Path(tempfile.mkdtemp())
render(BLANK, work / "blank.pdf")
render(BLANK.replace("</style>", PROBE_CSS + "</style>", 1), work / "probe.pdf")

blank = pymupdf.open(work / "blank.pdf")
probe = pymupdf.open(work / "probe.pdf")
assert len(blank) == len(probe), (len(blank), len(probe))

# Text spans of a page: normal text (size >= 4 pt) and the probe markers (3 pt).
def spans(page):
    normal, markers = [], []
    for blk in page.get_text("rawdict")["blocks"]:
        for line in blk.get("lines", []):
            for sp in line["spans"]:
                t = "".join(c["c"] for c in sp["chars"]).strip()
                if not t:
                    continue
                x0, y0, x1, y1 = sp["bbox"]
                (markers if sp["size"] < 3.6 else normal).append((t, x0, y0, x1, y1))
    return normal, markers


# Same layout: every piece of text of the contract in the same place in both prints.
worst = 0.0
probe_markers = []
for i in range(len(blank)):
    nb, _ = spans(blank[i])
    npb, mk = spans(probe[i])
    probe_markers.append(mk)
    kb = sorted((t, round(x0, 1), round(y0, 1)) for t, x0, y0, *_ in nb)
    kp = sorted((t, round(x0, 1), round(y0, 1)) for t, x0, y0, *_ in npb)
    if [k[0] for k in kb] != [k[0] for k in kp]:
        sys.exit(f"page {i + 1}: the probe print has different text")
    worst = max(worst, max((abs(a[1] - b[1]) + abs(a[2] - b[2]) for a, b in zip(kb, kp)), default=0))
if worst > 0.6:
    sys.exit(f"probe print moved the text by {worst:.2f} pt")

slots, boxes, areas = {}, {}, {}
for i, mk in enumerate(probe_markers):
    for t, x0, y0, x1, y1 in mk:
        for m in re.finditer(r"QQ(\w+?)QQ", t):
            slots.setdefault(m[1], {})["page"] = i
            # The marker sits 4 pt below the top of the 11.8 pt high slot.
            slots[m[1]].update(x0=round(x0, 2), top=round(y0 - 4, 2), bottom=round(y0 - 4 + 11.8, 2))
        for m in re.finditer(r"ZZ(\w+?)ZZ", t):
            slots.setdefault(m[1], {})["x1"] = round(x1, 2)
        for m in re.finditer(r"BB(\w+?)BB", t):
            # Marker at 1 pt inside the 8.5 pt box: the box centre.
            boxes[BOX_IDS[int(m[1])]] = {"page": i, "cx": round(x0 - 1 + 4.25, 2), "cy": round(y0 - 1 + 4.25, 2)}
        for m in re.finditer(r"TL(\w+?)TL", t):
            areas.setdefault(m[1], {}).update(page=i, x0=round(x0, 2), top=round(y0, 2))
        for m in re.finditer(r"BR(\w+?)BR", t):
            areas.setdefault(m[1], {}).update(x1=round(x1, 2), bottom=round(y1, 2))

# Initials go right of "Initials:" in the footer of every contract page.
initials = []
for i, page in enumerate(blank):
    hits = page.search_for("Initials:")
    initials.append({"page": i, "x": round(hits[-1].x1 + 4, 2), "y": round(hits[-1].y1, 2)} if hits else None)

missing = [k for k, v in slots.items() if not {"x0", "x1", "page"} <= v.keys()]
if missing:
    sys.exit(f"slots without both markers: {missing}")
page0 = blank[0].rect
layout = {
    "version": f"2026-12-{VER}",
    "pageSize": [round(page0.width, 2), round(page0.height, 2)],
    "pages": len(blank),
    "annexPages": {"checkin": slots["a1_when"]["page"], "checkout": slots["a2_when"]["page"]},
    "slots": slots,
    "boxes": boxes,
    "areas": areas,
    "initials": initials,
}
layout_file = ROOT / "shared" / "contract-layout-v9.js"
if VER == "v9":
    layout_file.write_text(
        "// Generated by scripts/contract-v9/build.py: where each value goes on public/contracts/contrato-v9.pdf\n"
        "// (top-left origin, points). Do not edit by hand.\n"
        "export default " + json.dumps(layout, ensure_ascii=False, indent=1) + ";\n"
    )
else:
    # v10 is filled in with the v9 layout: every slot, box, area and initial must be where v9 has it.
    # ("cell" is added afterwards by cells.py from the table borders, which the text change does not touch.)
    v9 = json.loads(re.search(r"export default (.*);\s*$", layout_file.read_text(), re.S).group(1))
    for s_ in v9["slots"].values():
        s_.pop("cell", None)
    v9["version"] = layout["version"]
    if v9 != layout:
        diffs = [f"{k}.{kk}" for k in layout if isinstance(layout[k], dict) for kk in set(layout[k]) | set(v9.get(k, {})) if layout[k].get(kk) != v9.get(k, {}).get(kk)]
        diffs += [k for k in layout if not isinstance(layout[k], dict) and layout[k] != v9.get(k)]
        sys.exit(f"{VER}: the layout differs from v9 ({', '.join(diffs[:12])}); nothing written")

out_pdf = ROOT / "public" / "contracts" / f"contrato-{VER}.pdf"
out_pdf.write_bytes((work / "blank.pdf").read_bytes())
pv = ROOT / "public" / "contracts" / VER
pv.mkdir(parents=True, exist_ok=True)
for old in pv.glob("page-*.webp"):
    old.unlink()
for i, page in enumerate(blank):
    png = work / f"p{i + 1:02d}.png"
    page.get_pixmap(matrix=pymupdf.Matrix(1075 / page.rect.width, 1075 / page.rect.width)).save(png)
    subprocess.run(["cwebp", "-quiet", "-q", "82", str(png), "-o", str(pv / f"page-{i + 1:02d}.webp")], check=True)

print(f"{VER}: {len(blank)} pages, {len(slots)} slots, {len(boxes)} boxes, {len(areas)} areas; layout drift {worst:.2f} pt")
