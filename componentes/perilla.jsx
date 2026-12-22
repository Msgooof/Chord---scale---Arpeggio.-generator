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
 *   <KsPerilla etiqueta="quinta" valor={i} … formato={(i) => ["sin", "5", "♭5"][i]} grado="5" />
 *
 * grado      el valor va en una ficha redonda del color de ese grado (1–7)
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
                  >{texto}</span>
                : !sinValor && <span class="ks-perilla__valor">{texto}</span>}
        </div>
    );
}

/* --------------------------------------------------------------------------
 * KsTonica · la rueda de la tónica: las doce notas en círculo, como los
 * números de un reloj, y la perilla en medio. La nota elegida se marca con
 * su sección del anillo, llena de tinta, y su letra en el color del pedal.
 * Se gira arrastrando, con la rueda o con las flechas, o se toca la nota.
 *
 *   <KsTonica etiqueta="raíz" valor={raiz} nombres={NOTAS_SIMBOLO} onCambio={setRaiz} />
 * -------------------------------------------------------------------------- */
function KsTonica({ etiqueta, valor, nombres, onCambio }) {
    const ref = React.useRef(null);
    const arrastre = React.useRef(null);
    const vivo = React.useRef({ valor, onCambio });
    vivo.current = { valor, onCambio };
    // De Si a Do hay un paso, no once: el giro acumulado va por el lado corto.
    const giro = React.useRef(valor * 30);
    giro.current += ((valor * 30 - giro.current) % 360 + 540) % 360 - 180;
    const fijar = (v) => { const n = ((Math.round(v) % 12) + 12) % 12; if (n !== vivo.current.valor) vivo.current.onCambio(n); };

    React.useEffect(() => {
        const el = ref.current;
        if (!el) return;
        const alRodar = (e) => { e.preventDefault(); fijar(vivo.current.valor + (e.deltaY < 0 ? 1 : -1)); };
        el.addEventListener("wheel", alRodar, { passive: false });
        return () => el.removeEventListener("wheel", alRodar);
    }, []);

    // Un sector del anillo: de -15° a +15° alrededor de la nota, entre los radios 31 y 50.
    const punto = (r, grados) => {
        const a = (grados - 90) * Math.PI / 180;
        return `${(50 + r * Math.cos(a)).toFixed(2)} ${(50 + r * Math.sin(a)).toFixed(2)}`;
    };
    return (
        <div class="ks-tonica">
            <svg class="ks-tonica__anillo" viewBox="0 0 100 100" aria-hidden="true">
                {nombres.map((_, i) => (
                    <path key={i} class={i === valor ? "on" : ""}
                          d={`M${punto(50, i * 30 - 15)} A50 50 0 0 1 ${punto(50, i * 30 + 15)} L${punto(31, i * 30 + 15)} A31 31 0 0 0 ${punto(31, i * 30 - 15)}Z`} />
                ))}
            </svg>
            {nombres.map((n, i) => (
                <button key={i} type="button" tabIndex={-1} class="ks-tonica__nota" aria-hidden="true"
                        aria-checked={i === valor}
                        style={{ left: `${(50 + 41 * Math.sin(i * Math.PI / 6)).toFixed(2)}%`, top: `${(50 - 41 * Math.cos(i * Math.PI / 6)).toFixed(2)}%` }}
                        onClick={() => onCambio(i)}>
                    {n}
                </button>
            ))}
            <button
                ref={ref}
                type="button"
                role="slider"
                class="ks-perilla"
                aria-label={etiqueta}
                aria-valuemin={0}
                aria-valuemax={11}
                aria-valuenow={valor}
                aria-valuetext={nombres[valor]}
                style={{ "--giro": `${giro.current}deg` }}
                onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); arrastre.current = { y: e.clientY, v: valor }; }}
                onPointerMove={(e) => { if (arrastre.current) fijar(arrastre.current.v + (arrastre.current.y - e.clientY) / 14); }}
                onPointerUp={() => { arrastre.current = null; }}
                onPointerCancel={() => { arrastre.current = null; }}
                onKeyDown={(e) => {
                    const d = { ArrowUp: 1, ArrowRight: 1, ArrowDown: -1, ArrowLeft: -1 }[e.key];
                    if (d) { e.preventDefault(); fijar(valor + d); }
                }}
            />
        </div>
    );
}
