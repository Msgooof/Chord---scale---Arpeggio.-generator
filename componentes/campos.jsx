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

/* KsPantalla · la pantalla de un pedal: ◀ valor ▶, en VT323 (el único sitio
 * donde va). Es para listas que se recorren (afinación, instrumento, letra).
 * La etiqueta es su nombre accesible y su globo. `onMenu`: el clic derecho
 * abre la lista entera. `children` sustituye al valor (p. ej. la letra con su
 * propia fuente). */
function KsPantalla({ etiqueta, valor, titulo, onAnterior, onSiguiente, onMenu, children }) {
    return (
        <div class="ks-lcd" role="group" aria-label={etiqueta} title={etiqueta}
             onContextMenu={onMenu ? (e) => { e.preventDefault(); onMenu(e.currentTarget.getBoundingClientRect()); } : undefined}>
            {onAnterior && <button type="button" aria-label={`${etiqueta}: anterior`} onClick={onAnterior}>◀</button>}
            <span class="ks-lcd__valor" title={titulo || (typeof valor === "string" ? valor : undefined)} aria-live="polite">{children || <span class="ks-lcd__cambia" key={typeof valor === "string" ? valor : undefined}>{valor}</span>}</span>
            {onSiguiente && <button type="button" aria-label={`${etiqueta}: siguiente`} onClick={onSiguiente}>▶</button>}
        </div>
    );
}

/* KsColor · un color como perilla: el disco de la perilla, pintado del color
 * elegido, abre el selector del sistema. Es de la obra (el diagrama): el
 * color lo elige quien dibuja, por eso llega como variable (--c). */
function KsColor({ etiqueta, valor, onCambio }) {
    return (
        <label class="ks-mando ks-color">
            <span class="ks-rot">{etiqueta}</span>
            <span class="ks-color__disco" style={{ "--c": valor }}>
                <input type="color" value={valor} onChange={(e) => onCambio(e.target.value)} aria-label={etiqueta} />
            </span>
        </label>
    );
}

/* KsBandaColor · una banda del EQ de grados: una columna del color de su
 * grado, con el número debajo. Tocarla abre el selector de color. */
function KsBandaColor({ grado, nombre, valor, onCambio }) {
    return (
        <label class="ks-banda-color" title={nombre}>
            <span class="ks-banda-color__barra" style={{ "--c": valor }}>
                <input type="color" value={valor} onChange={(e) => onCambio(e.target.value)} aria-label={`Color de ${nombre}`} />
            </span>
            <span class="ks-banda-color__grado" aria-hidden="true">{grado}</span>
        </label>
    );
}
