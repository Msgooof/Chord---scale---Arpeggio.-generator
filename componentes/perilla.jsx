/* ==========================================================================
 * KsPerilla · la perilla de Prime con la piel del sistema (.ks-perilla).
 *
 * Disco claro, aro de tinta, muesca y la única sombra de la app (dura).
 * Redonda: es una de las pocas excepciones a «todo cuadrado».
 *
 * Se gira como en cualquier plugin de audio: arrastrando en vertical, con la
 * rueda del ratón o con las flechas (Inicio y Fin van a los extremos). 270°
 * de recorrido, de las siete a las cinco. Al soltar, la muesca se pasa un
 * poco y vuelve (el rebote está en kharo-movimiento.css).
 *
 *   <KsPerilla etiqueta="volumen" valor={vol} min={0} max={100}
 *              formato={(v) => `${v} %`} onCambio={setVol} />
 *   <KsPerilla etiqueta="quinta" valor={g} … grado={5} />   ficha de grado
 *
 * grado      el valor se pinta como ficha redonda del color de ese grado
 * sinRotulo  sin el nombre encima (la etiqueta sigue siendo su nombre accesible)
 * sinValor   sin el valor debajo
 * ========================================================================== */

// Los grados claros llevan la cifra en tinta; los demás, en blanco.
const KS_GRADOS_TINTA = ["2", "3", "6"];

function KsPerilla({ etiqueta, valor, min = 0, max = 100, paso = 1, formato, grado, sinRotulo, sinValor, onCambio }) {
    const ref = React.useRef(null);
    const arrastre = React.useRef(null);
    // Lo último que llegó, para la rueda (que se registra una sola vez).
    const vivo = React.useRef({ valor, onCambio });
    vivo.current = { valor, onCambio };

    const fijar = (v) => {
        const n = parseFloat((Math.round(Math.min(max, Math.max(min, v)) / paso) * paso).toFixed(4));
        if (n !== vivo.current.valor) vivo.current.onCambio(n);
    };

    // La rueda va a mano: React la registra pasiva y no deja frenar el scroll.
    React.useEffect(() => {
        const el = ref.current;
        if (!el) return;
        const alRodar = (e) => { e.preventDefault(); fijar(vivo.current.valor + (e.deltaY < 0 ? paso : -paso)); };
        el.addEventListener("wheel", alRodar, { passive: false });
        return () => el.removeEventListener("wheel", alRodar);
    }, [min, max, paso]);

    const texto = formato ? formato(valor) : String(valor);
    const giro = -135 + ((valor - min) / (max - min)) * 270;

    return (
        <div class="ks-mando">
            {!sinRotulo && <span class="ks-rot">{etiqueta}</span>}
            <button
                ref={ref}
                type="button"
                role="slider"
                class="ks-perilla"
                aria-label={etiqueta}
                aria-valuemin={min}
                aria-valuemax={max}
                aria-valuenow={valor}
                aria-valuetext={texto}
                style={{ "--giro": `${giro}deg` }}
                onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); arrastre.current = { y: e.clientY, v: valor }; }}
                onPointerMove={(e) => { if (arrastre.current) fijar(arrastre.current.v + ((arrastre.current.y - e.clientY) / 140) * (max - min)); }}
                onPointerUp={() => { arrastre.current = null; }}
                onPointerCancel={() => { arrastre.current = null; }}
                onKeyDown={(e) => {
                    const d = { ArrowUp: paso, ArrowRight: paso, ArrowDown: -paso, ArrowLeft: -paso }[e.key];
                    if (d) { e.preventDefault(); fijar(valor + d); }
                    else if (e.key === "Home") { e.preventDefault(); fijar(min); }
                    else if (e.key === "End") { e.preventDefault(); fijar(max); }
                }}
            />
            {grado !== undefined
                ? <span
                    class={`ks-perilla__valor ks-perilla__valor--grado${KS_GRADOS_TINTA.includes(String(grado)) ? " ks-tinta" : ""}`}
                    style={{ "--g": `var(--grado-${grado})` }}
                  >{grado}</span>
                : !sinValor && <span class="ks-perilla__valor">{texto}</span>}
        </div>
    );
}
