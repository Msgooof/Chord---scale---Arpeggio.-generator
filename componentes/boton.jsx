/* ==========================================================================
 * KsBoton · el botón del sistema (.ks-boton, en estilos/kharo-ui.css).
 *
 * Cuadrado, Josefin 600 de 14 px y en minúscula. Encendido va en el color
 * de su sección (--sec), nunca en lima: el lima es solo lo que suena.
 *
 *   <KsBoton variante="principal" onClick={…}>Guardar acorde</KsBoton>
 *   <KsBoton encendido={grados} onClick={…}>Grados</KsBoton>
 *   <KsBoton tam="compacto" icono={<Icono nombre="sumar" />}>Añadir</KsBoton>
 *
 * variante  "principal" · "fantasma" · "peligro" · nada (el de tinta)
 * tam       "grande" · "compacto" · nada (44 px)
 * encendido true / false lo vuelve interruptor (aria-pressed); sin él, es
 *           una acción
 * Lo demás (onClick, disabled, title, aria-label…) pasa tal cual al botón.
 * ========================================================================== */
function KsBoton({ variante, tam, encendido, icono, children, className, ...resto }) {
    const clases = ["ks-boton", variante && `ks-boton--${variante}`, tam && `ks-boton--${tam}`, className]
        .filter(Boolean).join(" ");
    return (
        <button
            type="button"
            class={clases}
            aria-pressed={encendido === undefined ? undefined : !!encendido}
            {...resto}
        >
            {icono}
            {children}
        </button>
    );
}

/* KsIconoBoton · un botón cuadrado con solo un icono. La etiqueta es su
 * nombre accesible y su globo. Con `encendido` es un interruptor.
 *
 *   <KsIconoBoton etiqueta="Abrir la pedalera" onClick={…}><Icono nombre="panel" /></KsIconoBoton> */
function KsIconoBoton({ etiqueta, encendido, children, className, ...resto }) {
    return (
        <button
            type="button"
            class={`ks-icono-boton${className ? " " + className : ""}`}
            aria-label={etiqueta}
            title={etiqueta}
            aria-pressed={encendido === undefined ? undefined : !!encendido}
            {...resto}
        >
            {children}
        </button>
    );
}
