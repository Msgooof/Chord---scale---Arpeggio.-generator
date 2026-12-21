/* ==========================================================================
 * Los campos pequeños: KsInterruptor y KsNumero.
 * ========================================================================== */

/* KsInterruptor · sí o no, con su nombre al lado (.ks-interruptor-fila).
 * Cuadrado. Encendido va en el color de la sección; dentro de un pedal, en
 * tinta con la pastilla del color del pedal.
 *
 *   <KsInterruptor etiqueta="compases mudos" valor={mudos} onCambio={setMudos}>
 *       …lo que se ajusta cuando está encendido…
 *   </KsInterruptor> */
function KsInterruptor({ etiqueta, valor, onCambio, children }) {
    return (
        <div class={`ks-interruptor-fila${valor && children ? " ks-interruptor-fila--abierta" : ""}`}>
            <button type="button" role="switch" aria-checked={!!valor} class="ks-interruptor-fila__boton" onClick={() => onCambio(!valor)}>
                <span>{etiqueta}</span>
                <span class="ks-interruptor" aria-hidden="true" />
            </button>
            {valor && children && <div class="ks-interruptor-fila__datos">{children}</div>}
        </div>
    );
}

/* KsNumero · un número que se escribe, con su sufijo (bpm, min, %).
 * Se queda entre min y max. La etiqueta es su nombre accesible. */
function KsNumero({ etiqueta, valor, min, max, sufijo, onCambio }) {
    return (
        <label class="ks-numero" title={etiqueta}>
            <input
                class="ks-campo"
                type="number"
                min={min}
                max={max}
                value={valor}
                aria-label={etiqueta}
                onChange={(e) => {
                    const v = Number(e.target.value);
                    if (e.target.value !== "" && !isNaN(v)) onCambio(Math.min(max, Math.max(min, Math.round(v))));
                }}
            />
            {sufijo && <span>{sufijo}</span>}
        </label>
    );
}
