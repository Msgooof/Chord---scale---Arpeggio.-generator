"""Una sola vez: parte el index.html de Prime en archivos (fase 1 de la mudanza).
El código de cada bloque se copia tal cual, sin reindentar, para que lo
compilado salga idéntico byte a byte al de Prime."""
import re, pathlib, subprocess
raiz = pathlib.Path(__file__).resolve().parent.parent
html = (raiz / "index.html").read_text(encoding="utf-8")

NOMBRES = {
    "core": "componentes/comun.jsx", "song": "pantallas/cancion.jsx",
    "biblioteca": "pantallas/biblioteca.jsx", "metronomo": "pantallas/metronomo.jsx",
    "escucha": "pantallas/escucha.jsx", "drone": "pantallas/drone.jsx",
    "banda": "pantallas/banda.jsx", "drops": "pantallas/drops.jsx",
    "ejercicios": "pantallas/ejercicios.jsx", "studio": "pantallas/taller.jsx",
}
bloques = re.findall(r'<script type="text/plain" id="app-source-([a-z]+)">\n(.*?)\n    </script>', html, re.S)
assert [b[0] for b in bloques] == list(NOMBRES), [b[0] for b in bloques]
for id_, codigo in bloques:
    p = raiz / NOMBRES[id_]
    p.parent.mkdir(exist_ok=True)
    p.write_text(codigo + "\n", encoding="utf-8")

# El <style> del diagrama pasa a su hoja.
estilo = re.search(r"    <style>\n(.*?)\n    </style>\n", html, re.S)
(raiz / "estilos").mkdir(exist_ok=True)
(raiz / "estilos/diagrama.css").write_text(
    "\n".join(l[8:] if l.startswith("        ") else l for l in estilo.group(1).split("\n")) + "\n", encoding="utf-8")
html = html.replace(estilo.group(0), '    <link rel="stylesheet" href="estilos/diagrama.css">\n')

# Hojas y núcleo a sus carpetas (git mv, para no perder la historia).
def mover(a, b):
    subprocess.run(["git", "mv", a, b], cwd=raiz, check=True)
    return b
for css in re.findall(r'href="((?:theme|ui|ui-v\d\d)\.css)"', html):
    html = html.replace(f'href="{css}"', f'href="{mover(css, "estilos/" + css)}"')
(raiz / "nucleo").mkdir(exist_ok=True)
for js in re.findall(r'<script src="([a-z]+-core\.js)"', html):
    html = html.replace(f'src="{js}"', f'src="{mover(js, "nucleo/" + js)}"')

# Todo el código de la app (desde el primer bloque hasta el compilador) → app.js.
ini = html.index("    <!-- ===================================================================\n         BLOQUE 1 de 3")
fin = html.index("</body>")
html = html[:ini] + """    <!-- La app. Se escribe en componentes/ y pantallas/ (JSX) y se compila con
         `node herramientas/construir.mjs`, que deja todo en app.js. Ya no se
         compila en el navegador: abre más rápido y sigue funcionando con
         doble clic, sin servidor. -->
    <script src="app.js"></script>
""" + html[fin:]
html = html.replace('    <script src="vendor/babel.min.js"></script>\n', "")
html = html.replace("<!-- React & Babel (copias locales, no requieren internet) -->", "<!-- React (copias locales, no requieren internet) -->")
(raiz / "index.html").write_text(html, encoding="utf-8")
print("index.html:", html.count("\n"), "líneas")
