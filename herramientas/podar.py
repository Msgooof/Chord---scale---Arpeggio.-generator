"""Quita de las hojas CSS viejas lo que ya no usa nadie y ordena lo que queda.

Un selector está MUERTO si pide una clase que no aparece en ningún archivo de
componentes/, pantallas/, nucleo/ ni index.html, ni se arma al vuelo («raiz-${…}»).
Es prudente a propósito: lo que va dentro de :not(), :is(), :where() y :has() no
cuenta, así que ante la duda la regla se queda.

Uso: python herramientas/podar.py hoja.css [otra.css …]      poda en su sitio
     python herramientas/podar.py --mirar hoja.css […]       solo cuenta
"""
import re, sys, pathlib, glob

R = pathlib.Path(__file__).resolve().parent.parent
FUENTES = [*glob.glob(str(R / "componentes/*.jsx")), *glob.glob(str(R / "pantallas/*.jsx")), *glob.glob(str(R / "nucleo/*.js")), str(R / "index.html")]


def corpus(archivos=FUENTES):
    # Sin comentarios: una clase que solo se nombra en uno no está en uso.
    t = "\n".join(pathlib.Path(f).read_text(encoding="utf-8") for f in archivos)
    t = re.sub(r"/\*.*?\*/", " ", t, flags=re.S)
    return set(re.findall(r"[A-Za-z_][\w-]*", t)), set(re.findall(r"([A-Za-z_][\w-]*-)\$\{", t)) | set(re.findall(r"""([A-Za-z_][\w-]*-)["'`]\s*\+""", t))


def partir(css):
    """[(tipo, cabeza, cuerpo)] en orden: comentario, regla, bloque (@media…) o suelta (@import…)."""
    out, i, n = [], 0, len(css)
    while i < n:
        if css[i].isspace():
            i += 1; continue
        if css.startswith("/*", i):
            j = css.index("*/", i) + 2
            out.append(("comentario", css[i:j], None)); i = j; continue
        j = i
        while css[j] not in "{;":
            j = css.index("*/", j) + 2 if css.startswith("/*", j) else j + 1
        if css[j] == ";":
            out.append(("suelta", css[i:j + 1], None)); i = j + 1; continue
        cab, prof, k = css[i:j].strip(), 1, j + 1
        while prof:
            if css.startswith("/*", k): k = css.index("*/", k) + 2; continue
            if css[k] in "\"'":
                k = css.index(css[k], k + 1) + 1; continue
            prof += (css[k] == "{") - (css[k] == "}"); k += 1
        cuerpo = css[j + 1:k - 1]
        out.append(("bloque" if re.match(r"@(media|supports|container|layer)", cab) else "regla", cab, cuerpo)); i = k
    return out


def selectores(cab):
    out, prof, b = [], 0, ""
    for ch in cab:
        prof += (ch in "([") - (ch in ")]")
        if ch == "," and not prof: out.append(b.strip()); b = ""
        else: b += ch
    return out + [b.strip()]


def sin_funciones(s):
    antes = None
    while antes != s:
        antes, s = s, re.sub(r":(?:not|is|where|has)\([^()]*\)", "", s)
    return s


def clases(s):
    return re.findall(r"\.([A-Za-z_][\w-]*)", re.sub(r"\[[^\]]*\]", "", sin_funciones(re.sub(r"/\*.*?\*/", "", s, flags=re.S))).replace("\\", "") if s else "")


def vivo(s, palabras, raices):
    if "\\" in s: return True   # clases con caracteres escapados: no se tocan
    return all(c in palabras or any(c.startswith(r) for r in raices) for c in clases(s))


def podar(nodos, voc, cuenta):
    out = []
    for tipo, cab, cuerpo in nodos:
        if tipo == "bloque":
            dentro = podar(partir(cuerpo), voc, cuenta)
            if any(t != "comentario" for t, *_ in dentro): out.append((tipo, cab, dentro))
        elif tipo == "regla" and not cab.startswith("@"):
            sel = selectores(cab); q = [s for s in sel if vivo(s, *voc)]
            cuenta["antes"] += len(sel); cuenta["fuera"] += len(sel) - len(q)
            if q and re.sub(r"/\*.*?\*/", "", cuerpo, flags=re.S).strip(): out.append((tipo, ",\n".join(q) if len(q) > 1 else q[0], cuerpo))
        else: out.append((tipo, cab, cuerpo))
    # Un comentario que se quedó sin nada debajo se va con lo suyo.
    lim = [x for i, x in enumerate(out) if x[0] != "comentario" or (i + 1 < len(out) and out[i + 1][0] != "comentario") or "====" in x[1]]
    return lim


def escribir(nodos, sangria=""):
    l = []
    for tipo, cab, cuerpo in nodos:
        if tipo in ("comentario", "suelta"): l.append(("\n" if tipo == "comentario" else "") + sangria + cab)
        elif tipo == "bloque": l.append(f"{sangria}{cab} {{\n{escribir(cuerpo, sangria + '    ')}\n{sangria}}}")
        elif cab.startswith("@"): l.append(f"{sangria}{cab} {{{cuerpo}}}")
        else:
            dec = [re.sub(r"\s+", " ", d).strip() for d in re.split(r";(?![^(]*\))", re.sub(r"/\*.*?\*/", "", cuerpo, flags=re.S)) if d.strip()]
            l.append(f"{sangria}{cab.replace(chr(10), chr(10) + sangria)} {{ {'; '.join(dec)}; }}")
    return "\n".join(l)


if __name__ == "__main__":
    mirar = "--mirar" in sys.argv; voc = corpus()
    for f in [a for a in sys.argv[1:] if not a.startswith("--")]:
        p = pathlib.Path(f); css = p.read_text(encoding="utf-8").replace("\r\n", "\n"); n = {"antes": 0, "fuera": 0}
        res = escribir(podar(partir(css), voc, n)).strip() + "\n"
        print(f"{p.name}: {n['antes']} selectores, {n['fuera']} muertos, {css.count(chr(10))} a {res.count(chr(10))} lineas")
        if not mirar: p.write_text(res, encoding="utf-8", newline="\n")
