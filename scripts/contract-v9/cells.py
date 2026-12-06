"""Adds to shared/contract-layout-v9.js the table cell around each value slot
("cell": [x0, top, x1, bottom]), read from the cell borders of
public/contracts/contrato-v9.pdf. Used to cross out cells left empty in the signed
contract (owner, 2026-12-04). The blank PDF is not changed.
Run: python3 scripts/contract-v9/cells.py            (v9 / v10 layout)
     python3 scripts/contract-v9/cells.py v10-knaus  (shared/contract-layout-v10-knaus.js)"""
import json, re, sys, pymupdf

VER = sys.argv[1] if len(sys.argv) > 1 else "v9"
LAYOUT = f"shared/contract-layout-{VER}.js"
src = open(LAYOUT).read()
head, body = src.split("export default ", 1)
data = json.loads(body.rstrip().rstrip(";"))
doc = pymupdf.open(f"public/contracts/contrato-{VER}.pdf")

lines = {}
for pno in range(doc.page_count):
    h, v = [], []
    for d in doc[pno].get_drawings():
        for it in d["items"]:
            if it[0] != "re":
                continue
            r = it[1]
            if r.height < 1.5 and r.width > 5:
                h.append((r.y0 + r.height / 2, r.x0, r.x1))
            elif r.width < 1.5 and r.height > 5:
                v.append((r.x0 + r.width / 2, r.y0, r.y1))
    lines[pno] = (h, v)

n = 0
for key, s in data["slots"].items():
    h, v = lines[s["page"]]
    mid = (s["top"] + s["bottom"]) / 2
    xm = (s["x0"] + min(s["x1"], s["x0"] + 40)) / 2
    above = [y for y, a, b in h if y <= s["top"] + 1 and a <= xm <= b]
    below = [y for y, a, b in h if y >= s["bottom"] - 1 and a <= xm <= b]
    left = [x for x, a, b in v if x <= s["x0"] + 1 and a <= mid <= b]
    right = [x for x, a, b in v if x >= s["x0"] + 20 and a <= mid <= b]
    s.pop("cell", None)
    if above and below and left and right:
        top, bot, l, r = max(above), min(below), max(left), min(right)
        if bot - top < 60 and r - l > 40:
            s["cell"] = [round(l, 2), round(top, 2), round(r, 2), round(bot, 2)]
            n += 1

open(LAYOUT, "w").write(head + "export default " + json.dumps(data, indent=1, ensure_ascii=False) + ";\n")
print("cells:", n, "of", len(data["slots"]))
