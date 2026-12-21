"""Compara dos carpetas de capturas y avisa de lo que cambió.

Uso: python herramientas/comparar.py <referencia> <nueva> [carpeta-de-diferencias]

Por cada captura dice si es igual, cuánto cambió (% de píxeles) o si falta.
Si se da una tercera carpeta, guarda ahí una imagen por cada diferencia con
lo cambiado pintado encima, para verlo de un vistazo.
"""
import sys, pathlib
from PIL import Image, ImageChops

ref, nueva = pathlib.Path(sys.argv[1]), pathlib.Path(sys.argv[2])
dif = pathlib.Path(sys.argv[3]) if len(sys.argv) > 3 else None
if dif:
    dif.mkdir(parents=True, exist_ok=True)

UMBRAL = 0.05  # % de píxeles por debajo del cual se da por igual (antialias)
nombres = sorted({p.name for p in ref.glob("*.png")} | {p.name for p in nueva.glob("*.png")})
cambios = 0
for nom in nombres:
    a, b = ref / nom, nueva / nom
    if not a.exists() or not b.exists():
        print(f"FALTA   {nom}  (solo en {'la nueva' if b.exists() else 'la referencia'})")
        cambios += 1
        continue
    ia, ib = Image.open(a).convert("RGB"), Image.open(b).convert("RGB")
    if ia.size != ib.size:
        print(f"TAMAÑO  {nom}  {ia.size} → {ib.size}")
        cambios += 1
        continue
    d = ImageChops.difference(ia, ib).convert("L").point(lambda v: 255 if v > 16 else 0)
    pct = 100 * sum(d.histogram()[255:]) / (ia.size[0] * ia.size[1])
    if pct <= UMBRAL:
        print(f"igual   {nom}")
        continue
    cambios += 1
    print(f"CAMBIA  {nom}  {pct:.2f} %")
    if dif:
        marca = Image.new("RGB", ia.size, (255, 0, 80))
        Image.composite(marca, ib.point(lambda v: v // 2 + 64), d).save(dif / nom)
print(f"\n{len(nombres)} capturas, {cambios} con cambios.")
sys.exit(1 if cambios else 0)
