"""Mide qué reglas de cada hoja CSS de Prime siguen vivas.

Una regla está VIVA si todas las clases de al menos uno de sus selectores
aparecen en el código de la app. MUERTA si ninguna. DUDOSA si una clase
no aparece tal cual pero su raíz sí aparece armada con ${…} (clases que
se construyen al vuelo). Es una medida estática: lo dudoso se mira a mano.

Uso: python herramientas/reglas-vivas.py <carpeta-de-prime> [salida.md]
"""
import re, sys, pathlib, collections

raiz = pathlib.Path(sys.argv[1])
salida = pathlib.Path(sys.argv[2]) if len(sys.argv) > 2 else None
html = (raiz / "index.html").read_text(encoding="utf-8")
hojas = re.findall(r'<link rel="stylesheet" href="([^"]+\.css)"', html)
nucleos = re.findall(r'<script src="([^"/]+-core\.js)"', html)
corpus = html + "".join((raiz / n).read_text(encoding="utf-8") for n in nucleos)
# Palabras sueltas que aparecen en el código (clases escritas tal cual).
palabras = set(re.findall(r"[A-Za-z_][\w-]*", corpus))
# Raíces de clases armadas al vuelo: «k11-pedal--${color}» → «k11-pedal--».
raices = set(re.findall(r"([A-Za-z_][\w-]*-)\$\{", corpus))

def reglas(css):
    css = re.sub(r"/\*.*?\*/", "", css, flags=re.S)
    pila, sel, i, out = [], "", 0, []
    buf = ""
    for ch in css:
        if ch == "{":
            pila.append(buf.strip()); buf = ""
        elif ch == "}":
            if pila:
                s = pila.pop()
                if not s.startswith("@") and not re.match(r"^(from|to|\d+%)", s):
                    out.append(s)
            buf = ""
        else:
            buf += ch
    return out

def estado_selector(s):
    clases = re.findall(r"\.([A-Za-z_][\w-]*)", s)
    if not clases:
        return "viva"  # etiquetas, :root, [data-theme]…: no se puede medir así
    peor = "viva"
    for c in clases:
        if c in palabras:
            continue
        if any(c.startswith(r) for r in raices):
            peor = "dudosa"
        else:
            return "muerta"
    return peor

filas, detalle = [], {}
for h in hojas:
    if h.startswith("http"):
        continue
    css = (raiz / h).read_text(encoding="utf-8")
    cuenta = collections.Counter()
    muertas = []
    for r in reglas(css):
        estados = [estado_selector(s) for s in r.split(",")]
        e = "viva" if "viva" in estados else ("dudosa" if "dudosa" in estados else "muerta")
        cuenta[e] += 1
        if e != "viva":
            muertas.append((e, r))
    total = sum(cuenta.values())
    filas.append((h, total, cuenta["viva"], cuenta["dudosa"], cuenta["muerta"]))
    detalle[h] = muertas

lin = ["# Reglas vivas por hoja (medida estática)", "",
       "| Hoja | Reglas | Vivas | Dudosas | Muertas | % viva |", "|---|---:|---:|---:|---:|---:|"]
for h, t, v, d, m in filas:
    lin.append(f"| {h} | {t} | {v} | {d} | {m} | {round(100*v/t) if t else 0} % |")
lin += ["", "## Selectores muertos o dudosos por hoja", ""]
for h, ms in detalle.items():
    if not ms: continue
    lin.append(f"### {h}"); lin.append("")
    for e, r in ms:
        lin.append(f"- {e}: `{' '.join(r.split())[:140]}`")
    lin.append("")
texto = "\n".join(lin)
if salida:
    salida.write_text(texto, encoding="utf-8")
print("\n".join(lin[:len(filas)+4]))
