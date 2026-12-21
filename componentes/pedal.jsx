/* ==========================================================================
 * El pedal, versión C (aprobada el 2026-11-29): KsPedal, KsFilaMandos y
 * KsPisador. La piel está en estilos/kharo-ui.css (§12, §14 y §39).
 *
 * Cuadrado, plano y sin sombra. Los pedales de una pedalera se tocan,
 * separados por una línea de 2 px del color del fondo. Dentro: el nombre en
 * Fjalla, rótulos en minúscula, valores en Josefin, filetes entre filas.
 *
 *   <KsPedal nombre="Sonido" color="azul" led="ahora"
 *            pisador={<KsPisador etiqueta="avanzado" encendido={av} onPisar={…} />}>
 *       <KsFilaMandos>
 *           <KsPerilla etiqueta="brillo" … />
 *           <KsPerilla etiqueta="espacio" … />
 *       </KsFilaMandos>
 *   </KsPedal>
 * ========================================================================== */

/* El pedal: un color plano (un color por cosa), su nombre y, si tiene, un
 * subtítulo y el LED.
 * color  el nombre de un plano: "azul", "rojo", "claro"… (var(--plano-*))
 * led    sin él no hay LED; "apagado" · "encendido" · "ahora" (lima: suena)
 * ancho  ocupa la fila entera de la pedalera (si la pedalera va en dos columnas)
 * id     para llegar al pedal desde fuera (scrollIntoView) */
function KsPedal({ id, nombre, sub, color = "azul", led, ancho, children, pisador }) {
    return (
        <section id={id} class={`ks-pedal${ancho ? " ks-pedal--ancho" : ""}`} style={{ "--p": `var(--plano-${color})` }} aria-label={nombre}>
            <div class="ks-pedal__cabeza">
                {sub
                    ? <div><span class="ks-pedal__nombre">{nombre}</span><span class="ks-pedal__sub">{sub}</span></div>
                    : <span class="ks-pedal__nombre">{nombre}</span>}
                {led && <span class={`ks-led${led === "apagado" ? "" : ` ks-led--${led}`}`} aria-hidden="true" />}
            </div>
            {children}
            {pisador}
        </section>
    );
}

/* Una fila de mandos repartidos a partes iguales. Entre filas, un filete. */
function KsFilaMandos({ children }) {
    const n = React.Children.toArray(children).filter(Boolean).length;
    return <div class="ks-fila-mandos" style={{ "--n": n }}>{children}</div>;
}

/* El pisador: la franja de tinta de abajo, con su botón redondo.
 * Con `encendido` es un interruptor (aria-pressed); sin él, una acción. */
function KsPisador({ etiqueta, encendido, onPisar, desactivado, ayuda }) {
    return (
        <button
            type="button"
            class="ks-pisador"
            aria-pressed={encendido === undefined ? undefined : !!encendido}
            disabled={desactivado}
            title={ayuda}
            onClick={onPisar}
        >
            <span class="ks-led" aria-hidden="true" />
            {etiqueta}
        </button>
    );
}
