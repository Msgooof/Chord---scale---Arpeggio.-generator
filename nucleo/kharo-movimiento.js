/* =============================================================================
 * kharo-movimiento.js · lo que el CSS solo no puede mover (propuesta, 2026-11-29)
 *
 *   KharoMov.deslizar(seg)            la marca del segmentado viaja de una opción a otra
 *   KharoMov.cifra(el, valor)         la cifra rueda como un cuentakilómetros
 *   KharoMov.celebrar(el, { grados }) un compás de fichas de grado que suben («Lo tengo»)
 *
 * Todo respeta prefers-reduced-motion: entonces no se anima, solo cambia.
 * ========================================================================== */
(function () {
    "use strict";
    const quieto = () => window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches;

    /* --- El segmentado con marca deslizante ---------------------------------------- */
    function deslizar(seg) {
        if (!seg || seg._ksDesliza) return;
        seg._ksDesliza = true;
        seg.classList.add("ks-seg--deslizante");
        const marca = document.createElement("i");
        marca.className = "ks-seg__marca";
        seg.prepend(marca);
        const colocar = (animar) => {
            const op = seg.querySelector('.ks-opcion[aria-pressed="true"], .ks-opcion[aria-selected="true"]');
            if (!op) { marca.style.opacity = "0"; return; }
            marca.style.opacity = "1";
            if (!animar || quieto()) marca.style.transition = "none";
            marca.style.width = op.offsetWidth + "px";
            marca.style.height = op.offsetHeight + "px";
            marca.style.top = op.offsetTop + "px";
            marca.style.left = "0px";
            marca.style.transform = `translateX(${op.offsetLeft}px)`;
            if (!animar || quieto()) { marca.offsetWidth; marca.style.transition = ""; }
        };
        seg.addEventListener("click", (e) => {
            const op = e.target.closest(".ks-opcion");
            if (!op || !seg.contains(op)) return;
            if (seg.dataset.desliza !== "propio") {   // en el lienzo, el segmentado se gobierna solo
                seg.querySelectorAll(".ks-opcion").forEach((o) => o.setAttribute("aria-pressed", String(o === op)));
            }
            colocar(true);
        });
        seg._ksColocar = colocar;                      // React avisa cuando cambia el valor
        new ResizeObserver(() => colocar(false)).observe(seg);
        colocar(false);
    }

    /* --- La cifra que rueda -------------------------------------------------------- */
    function cifra(el, valor) {
        const txt = String(valor);
        if (quieto()) { el.textContent = txt; return; }
        if (!el.classList.contains("ks-cifra-rueda")) { el.classList.add("ks-cifra-rueda"); el.textContent = ""; }
        // Una columna que rueda por cada dígito; lo que no es dígito («de», «:», espacios) se queda quieto.
        const forma = [...txt].map((ch) => (/\d/.test(ch) ? "d" : "t:" + ch)).join("|");
        if (el.dataset.forma !== forma) {
            const viejos = [...el.children].filter((c) => c.dataset.col).map((c) => c.style.transform);
            el.textContent = "";
            [...txt].forEach((ch) => {
                const s = document.createElement("span");
                if (/\d/.test(ch)) { s.dataset.col = "1"; s.innerHTML = "0123456789".split("").map((d) => `<i>${d}</i>`).join(""); }
                else s.innerHTML = `<i>${ch === " " ? "&nbsp;" : ch}</i>`;
                el.appendChild(s);
            });
            // Las columnas arrancan donde estaban, para que se vea rodar.
            [...el.children].filter((c) => c.dataset.col).forEach((c, k) => { if (viejos[k]) { c.style.transition = "none"; c.style.transform = viejos[k]; c.offsetWidth; c.style.transition = ""; } });
            el.dataset.forma = forma;
        }
        const cols = [...el.children];
        cols.forEach((col, k) => {
            if (!col.dataset.col) return;
            col.style.transitionDelay = `${(cols.length - 1 - k) * 40}ms`;   // las unidades primero
            col.style.transform = `translateY(${-Number(txt[k])}em)`;
        });
        el.setAttribute("aria-label", txt);
    }

    /* --- Un compás de celebración ----------------------------------------------------- */
    function celebrar(el, { grados = [1, 3, 5, 7, 2, 4, 6] } = {}) {
        if (!el || quieto()) return;
        const caja = el.getBoundingClientRect();
        const capa = document.createElement("div");
        capa.style.cssText = `position:fixed;left:${caja.left + caja.width / 2}px;top:${caja.top}px;width:0;height:0;z-index:60;pointer-events:none`;
        const TINTA = [2, 3, 6];
        capa.innerHTML = grados.map((g, i) => {
            const dx = Math.round((i - (grados.length - 1) / 2) * 34 + (Math.random() * 16 - 8));
            const dy = -90 - Math.round(Math.random() * 70);
            const giro = Math.round(Math.random() * 40 - 20) + "deg";
            return `<span class="ks-ficha-grado ks-celebra${TINTA.includes(g) ? " ks-tinta" : ""}" style="--g:var(--grado-${g});--i:${i};--dx:${dx}px;--dy:${dy}px;--giro:${giro};left:-14px;top:-14px">${g}</span>`;
        }).join("");
        document.body.appendChild(capa);
        const dur = parseFloat(getComputedStyle(document.documentElement).getPropertyValue("--pulso-dur")) || 0.5;
        setTimeout(() => capa.remove(), dur * 4000 + grados.length * 70 + 200);
    }

    // Lo que lleve data-desliza se monta solo.
    const montar = (raiz = document) => raiz.querySelectorAll(".ks-seg[data-desliza]").forEach(deslizar);
    if (document.readyState !== "loading") montar(); else document.addEventListener("DOMContentLoaded", () => montar());

    window.KharoMov = { deslizar, cifra, celebrar, montar };
})();
