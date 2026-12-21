// Generado por herramientas/construir.mjs. No se edita a mano: se edita componentes/ y pantallas/.
(function () {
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
function KsBoton({
  variante,
  tam,
  encendido,
  icono,
  children,
  className,
  ...resto
}) {
  const clases = ["ks-boton", variante && `ks-boton--${variante}`, tam && `ks-boton--${tam}`, className].filter(Boolean).join(" ");
  return /*#__PURE__*/React.createElement("button", {
    type: "button",
    class: clases,
    "aria-pressed": encendido === undefined ? undefined : !!encendido,
    ...resto
  }, icono, children);
}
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
function KsPerilla({
  etiqueta,
  valor,
  min = 0,
  max = 100,
  paso = 1,
  formato,
  grado,
  sinRotulo,
  sinValor,
  onCambio
}) {
  const ref = React.useRef(null);
  const arrastre = React.useRef(null);
  // Lo último que llegó, para la rueda (que se registra una sola vez).
  const vivo = React.useRef({
    valor,
    onCambio
  });
  vivo.current = {
    valor,
    onCambio
  };
  const fijar = v => {
    const n = parseFloat((Math.round(Math.min(max, Math.max(min, v)) / paso) * paso).toFixed(4));
    if (n !== vivo.current.valor) vivo.current.onCambio(n);
  };

  // La rueda va a mano: React la registra pasiva y no deja frenar el scroll.
  React.useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const alRodar = e => {
      e.preventDefault();
      fijar(vivo.current.valor + (e.deltaY < 0 ? paso : -paso));
    };
    el.addEventListener("wheel", alRodar, {
      passive: false
    });
    return () => el.removeEventListener("wheel", alRodar);
  }, [min, max, paso]);
  const texto = formato ? formato(valor) : String(valor);
  const giro = -135 + (valor - min) / (max - min) * 270;
  return /*#__PURE__*/React.createElement("div", {
    class: "ks-mando"
  }, !sinRotulo && /*#__PURE__*/React.createElement("span", {
    class: "ks-rot"
  }, etiqueta), /*#__PURE__*/React.createElement("button", {
    ref: ref,
    type: "button",
    role: "slider",
    class: "ks-perilla",
    "aria-label": etiqueta,
    "aria-valuemin": min,
    "aria-valuemax": max,
    "aria-valuenow": valor,
    "aria-valuetext": texto,
    style: {
      "--giro": `${giro}deg`
    },
    onPointerDown: e => {
      e.currentTarget.setPointerCapture(e.pointerId);
      arrastre.current = {
        y: e.clientY,
        v: valor
      };
    },
    onPointerMove: e => {
      if (arrastre.current) fijar(arrastre.current.v + (arrastre.current.y - e.clientY) / 140 * (max - min));
    },
    onPointerUp: () => {
      arrastre.current = null;
    },
    onPointerCancel: () => {
      arrastre.current = null;
    },
    onKeyDown: e => {
      const d = {
        ArrowUp: paso,
        ArrowRight: paso,
        ArrowDown: -paso,
        ArrowLeft: -paso
      }[e.key];
      if (d) {
        e.preventDefault();
        fijar(valor + d);
      } else if (e.key === "Home") {
        e.preventDefault();
        fijar(min);
      } else if (e.key === "End") {
        e.preventDefault();
        fijar(max);
      }
    }
  }), grado !== undefined ? /*#__PURE__*/React.createElement("span", {
    class: `ks-perilla__valor ks-perilla__valor--grado${KS_GRADOS_TINTA.includes(String(grado)) ? " ks-tinta" : ""}`,
    style: {
      "--g": `var(--grado-${grado})`
    }
  }, grado) : !sinValor && /*#__PURE__*/React.createElement("span", {
    class: "ks-perilla__valor"
  }, texto));
}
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
 * led    sin él no hay LED; "apagado" · "encendido" · "ahora" (lima: suena) */
function KsPedal({
  nombre,
  sub,
  color = "azul",
  led,
  children,
  pisador
}) {
  return /*#__PURE__*/React.createElement("section", {
    class: "ks-pedal",
    style: {
      "--p": `var(--plano-${color})`
    },
    "aria-label": nombre
  }, /*#__PURE__*/React.createElement("div", {
    class: "ks-pedal__cabeza"
  }, sub ? /*#__PURE__*/React.createElement("div", null, /*#__PURE__*/React.createElement("span", {
    class: "ks-pedal__nombre"
  }, nombre), /*#__PURE__*/React.createElement("span", {
    class: "ks-pedal__sub"
  }, sub)) : /*#__PURE__*/React.createElement("span", {
    class: "ks-pedal__nombre"
  }, nombre), led && /*#__PURE__*/React.createElement("span", {
    class: `ks-led${led === "apagado" ? "" : ` ks-led--${led}`}`,
    "aria-hidden": "true"
  })), children, pisador);
}

/* Una fila de mandos repartidos a partes iguales. Entre filas, un filete. */
function KsFilaMandos({
  children
}) {
  const n = React.Children.toArray(children).filter(Boolean).length;
  return /*#__PURE__*/React.createElement("div", {
    class: "ks-fila-mandos",
    style: {
      "--n": n
    }
  }, children);
}

/* El pisador: la franja de tinta de abajo, con su botón redondo.
 * Con `encendido` es un interruptor (aria-pressed); sin él, una acción. */
function KsPisador({
  etiqueta,
  encendido,
  onPisar,
  desactivado,
  ayuda
}) {
  return /*#__PURE__*/React.createElement("button", {
    type: "button",
    class: "ks-pisador",
    "aria-pressed": encendido === undefined ? undefined : !!encendido,
    disabled: desactivado,
    title: ayuda,
    onClick: onPisar
  }, /*#__PURE__*/React.createElement("span", {
    class: "ks-led",
    "aria-hidden": "true"
  }), etiqueta);
}
window.KharoComponentes = { KsBoton, KsPerilla, KsPedal, KsFilaMandos, KsPisador };
})();
