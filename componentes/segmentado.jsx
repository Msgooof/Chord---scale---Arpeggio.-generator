/* ==========================================================================
 * KsSegmentado · elegir una de pocas opciones (.ks-seg y .ks-opcion).
 *
 * Fuera del pedal: filetes arriba y abajo, y la elegida en el color de su
 * sección. Dentro de un pedal: un aro de tinta y la elegida llena de tinta,
 * con la letra del color del pedal (pedal C). Las flechas pasan de una a otra.
 *
 *   <KsSegmentado etiqueta="registro" valor={registro} onCambio={setRegistro}
 *                 opciones={[{ id: "grave", label: "grave" }, { id: "medio", label: "medio" }]} />
 * ========================================================================== */
function KsSegmentado({ etiqueta, opciones, valor, onCambio }) {
    const refs = React.useRef([]);
    const caja = React.useRef(null);
    // La marca que se desliza (kharo-movimiento.js). Sin él, la elegida se llena y ya.
    React.useLayoutEffect(() => { if (window.KharoMov) window.KharoMov.deslizar(caja.current); }, []);
    React.useLayoutEffect(() => { if (caja.current._ksColocar) caja.current._ksColocar(true); }, [valor, opciones.length]);
    const mover = (e, k) => {
        const d = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
        if (!d) return;
        e.preventDefault();
        const j = (k + d + opciones.length) % opciones.length;
        onCambio(opciones[j].id);
        refs.current[j] && refs.current[j].focus();
    };
    return (
        <div ref={caja} class="ks-seg" data-desliza="propio" role="group" aria-label={etiqueta}>
            {opciones.map((o, k) => (
                <button
                    key={o.id}
                    ref={(el) => { refs.current[k] = el; }}
                    type="button"
                    class="ks-opcion"
                    aria-pressed={o.id === valor}
                    tabIndex={o.id === valor ? 0 : -1}
                    title={o.ayuda}
                    onClick={() => onCambio(o.id)}
                    onKeyDown={(e) => mover(e, k)}
                >
                    {o.label}
                </button>
            ))}
        </div>
    );
}
