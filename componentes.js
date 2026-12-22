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

/* KsIconoBoton · un botón cuadrado con solo un icono. La etiqueta es su
 * nombre accesible y su globo. Con `encendido` es un interruptor.
 *
 *   <KsIconoBoton etiqueta="Abrir la pedalera" onClick={…}><Icono nombre="panel" /></KsIconoBoton> */
function KsIconoBoton({
  etiqueta,
  encendido,
  children,
  className,
  ...resto
}) {
  return /*#__PURE__*/React.createElement("button", {
    type: "button",
    class: `ks-icono-boton${className ? " " + className : ""}`,
    "aria-label": etiqueta,
    title: etiqueta,
    "aria-pressed": encendido === undefined ? undefined : !!encendido,
    ...resto
  }, children);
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
 *   <KsPerilla etiqueta="quinta" valor={i} … formato={(i) => ["sin", "5", "♭5"][i]} grado="5" />
 *
 * grado      el valor va en una ficha redonda del color de ese grado (1–7)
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
  }, texto) : !sinValor && /*#__PURE__*/React.createElement("span", {
    class: "ks-perilla__valor"
  }, texto));
}

/* --------------------------------------------------------------------------
 * KsTonica · la rueda de la tónica: las doce notas en círculo, como los
 * números de un reloj, y la perilla en medio. La nota elegida se marca con
 * su sección del anillo, llena de tinta, y su letra en el color del pedal.
 * Se gira arrastrando, con la rueda o con las flechas, o se toca la nota.
 *
 *   <KsTonica etiqueta="raíz" valor={raiz} nombres={NOTAS_SIMBOLO} onCambio={setRaiz} />
 * -------------------------------------------------------------------------- */
function KsTonica({
  etiqueta,
  valor,
  nombres,
  onCambio
}) {
  const ref = React.useRef(null);
  const arrastre = React.useRef(null);
  const vivo = React.useRef({
    valor,
    onCambio
  });
  vivo.current = {
    valor,
    onCambio
  };
  // De Si a Do hay un paso, no once: el giro acumulado va por el lado corto.
  const giro = React.useRef(valor * 30);
  giro.current += ((valor * 30 - giro.current) % 360 + 540) % 360 - 180;
  const fijar = v => {
    const n = (Math.round(v) % 12 + 12) % 12;
    if (n !== vivo.current.valor) vivo.current.onCambio(n);
  };
  React.useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const alRodar = e => {
      e.preventDefault();
      fijar(vivo.current.valor + (e.deltaY < 0 ? 1 : -1));
    };
    el.addEventListener("wheel", alRodar, {
      passive: false
    });
    return () => el.removeEventListener("wheel", alRodar);
  }, []);

  // Un sector del anillo: de -15° a +15° alrededor de la nota, entre los radios 31 y 50.
  const punto = (r, grados) => {
    const a = (grados - 90) * Math.PI / 180;
    return `${(50 + r * Math.cos(a)).toFixed(2)} ${(50 + r * Math.sin(a)).toFixed(2)}`;
  };
  return /*#__PURE__*/React.createElement("div", {
    class: "ks-tonica"
  }, /*#__PURE__*/React.createElement("svg", {
    class: "ks-tonica__anillo",
    viewBox: "0 0 100 100",
    "aria-hidden": "true"
  }, nombres.map((_, i) => /*#__PURE__*/React.createElement("path", {
    key: i,
    class: i === valor ? "on" : "",
    d: `M${punto(50, i * 30 - 15)} A50 50 0 0 1 ${punto(50, i * 30 + 15)} L${punto(31, i * 30 + 15)} A31 31 0 0 0 ${punto(31, i * 30 - 15)}Z`
  }))), nombres.map((n, i) => /*#__PURE__*/React.createElement("button", {
    key: i,
    type: "button",
    tabIndex: -1,
    class: "ks-tonica__nota",
    "aria-hidden": "true",
    "aria-checked": i === valor,
    style: {
      left: `${(50 + 41 * Math.sin(i * Math.PI / 6)).toFixed(2)}%`,
      top: `${(50 - 41 * Math.cos(i * Math.PI / 6)).toFixed(2)}%`
    },
    onClick: () => onCambio(i)
  }, n)), /*#__PURE__*/React.createElement("button", {
    ref: ref,
    type: "button",
    role: "slider",
    class: "ks-perilla",
    "aria-label": etiqueta,
    "aria-valuemin": 0,
    "aria-valuemax": 11,
    "aria-valuenow": valor,
    "aria-valuetext": nombres[valor],
    style: {
      "--giro": `${giro.current}deg`
    },
    onPointerDown: e => {
      e.currentTarget.setPointerCapture(e.pointerId);
      arrastre.current = {
        y: e.clientY,
        v: valor
      };
    },
    onPointerMove: e => {
      if (arrastre.current) fijar(arrastre.current.v + (arrastre.current.y - e.clientY) / 14);
    },
    onPointerUp: () => {
      arrastre.current = null;
    },
    onPointerCancel: () => {
      arrastre.current = null;
    },
    onKeyDown: e => {
      const d = {
        ArrowUp: 1,
        ArrowRight: 1,
        ArrowDown: -1,
        ArrowLeft: -1
      }[e.key];
      if (d) {
        e.preventDefault();
        fijar(valor + d);
      }
    }
  }));
}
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
function KsSegmentado({
  etiqueta,
  opciones,
  valor,
  onCambio
}) {
  const refs = React.useRef([]);
  const caja = React.useRef(null);
  // La marca que se desliza (kharo-movimiento.js). Sin él, la elegida se llena y ya.
  React.useLayoutEffect(() => {
    if (window.KharoMov) window.KharoMov.deslizar(caja.current);
  }, []);
  React.useLayoutEffect(() => {
    if (caja.current._ksColocar) caja.current._ksColocar(true);
  }, [valor, opciones.length]);
  const mover = (e, k) => {
    const d = {
      ArrowRight: 1,
      ArrowDown: 1,
      ArrowLeft: -1,
      ArrowUp: -1
    }[e.key];
    if (!d) return;
    e.preventDefault();
    const j = (k + d + opciones.length) % opciones.length;
    onCambio(opciones[j].id);
    refs.current[j] && refs.current[j].focus();
  };
  return /*#__PURE__*/React.createElement("div", {
    ref: caja,
    class: "ks-seg",
    "data-desliza": "propio",
    role: "group",
    "aria-label": etiqueta
  }, opciones.map((o, k) => /*#__PURE__*/React.createElement("button", {
    key: o.id,
    ref: el => {
      refs.current[k] = el;
    },
    type: "button",
    class: "ks-opcion",
    "aria-pressed": o.id === valor,
    tabIndex: o.id === valor ? 0 : -1,
    title: o.ayuda,
    onClick: () => onCambio(o.id),
    onKeyDown: e => mover(e, k)
  }, o.label)));
}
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
function KsInterruptor({
  etiqueta,
  valor,
  onCambio,
  children
}) {
  return /*#__PURE__*/React.createElement("div", {
    class: `ks-interruptor-fila${valor && children ? " ks-interruptor-fila--abierta" : ""}`
  }, /*#__PURE__*/React.createElement("button", {
    type: "button",
    role: "switch",
    "aria-checked": !!valor,
    class: "ks-interruptor-fila__boton",
    onClick: () => onCambio(!valor)
  }, /*#__PURE__*/React.createElement("span", null, etiqueta), /*#__PURE__*/React.createElement("span", {
    class: "ks-interruptor",
    "aria-hidden": "true"
  })), valor && children && /*#__PURE__*/React.createElement("div", {
    class: "ks-interruptor-fila__datos"
  }, children));
}

/* KsNumero · un número que se escribe, con su sufijo (bpm, min, %).
 * Se queda entre min y max. La etiqueta es su nombre accesible. */
function KsNumero({
  etiqueta,
  valor,
  min,
  max,
  sufijo,
  onCambio
}) {
  return /*#__PURE__*/React.createElement("label", {
    class: "ks-numero",
    title: etiqueta
  }, /*#__PURE__*/React.createElement("input", {
    class: "ks-campo",
    type: "number",
    min: min,
    max: max,
    value: valor,
    "aria-label": etiqueta,
    onChange: e => {
      const v = Number(e.target.value);
      if (e.target.value !== "" && !isNaN(v)) onCambio(Math.min(max, Math.max(min, Math.round(v))));
    }
  }), sufijo && /*#__PURE__*/React.createElement("span", null, sufijo));
}

/* KsPantalla · la pantalla de un pedal: ◀ valor ▶, en VT323 (el único sitio
 * donde va). Es para listas que se recorren (afinación, instrumento, letra).
 * La etiqueta es su nombre accesible y su globo. `onMenu`: el clic derecho
 * abre la lista entera. `children` sustituye al valor (p. ej. la letra con su
 * propia fuente). */
function KsPantalla({
  etiqueta,
  valor,
  titulo,
  onAnterior,
  onSiguiente,
  onMenu,
  children
}) {
  return /*#__PURE__*/React.createElement("div", {
    class: "ks-lcd",
    role: "group",
    "aria-label": etiqueta,
    title: etiqueta,
    onContextMenu: onMenu ? e => {
      e.preventDefault();
      onMenu(e.currentTarget.getBoundingClientRect());
    } : undefined
  }, onAnterior && /*#__PURE__*/React.createElement("button", {
    type: "button",
    "aria-label": `${etiqueta}: anterior`,
    onClick: onAnterior
  }, "◀"), /*#__PURE__*/React.createElement("span", {
    class: "ks-lcd__valor",
    title: titulo || (typeof valor === "string" ? valor : undefined),
    "aria-live": "polite"
  }, children || /*#__PURE__*/React.createElement("span", {
    class: "ks-lcd__cambia",
    key: typeof valor === "string" ? valor : undefined
  }, valor)), onSiguiente && /*#__PURE__*/React.createElement("button", {
    type: "button",
    "aria-label": `${etiqueta}: siguiente`,
    onClick: onSiguiente
  }, "▶"));
}

/* KsColor · un color como perilla: el disco de la perilla, pintado del color
 * elegido, abre el selector del sistema. Es de la obra (el diagrama): el
 * color lo elige quien dibuja, por eso llega como variable (--c). */
function KsColor({
  etiqueta,
  valor,
  onCambio
}) {
  return /*#__PURE__*/React.createElement("label", {
    class: "ks-mando ks-color"
  }, /*#__PURE__*/React.createElement("span", {
    class: "ks-rot"
  }, etiqueta), /*#__PURE__*/React.createElement("span", {
    class: "ks-color__disco",
    style: {
      "--c": valor
    }
  }, /*#__PURE__*/React.createElement("input", {
    type: "color",
    value: valor,
    onChange: e => onCambio(e.target.value),
    "aria-label": etiqueta
  })));
}

/* KsBandaColor · una banda del EQ de grados: una columna del color de su
 * grado, con el número debajo. Tocarla abre el selector de color. */
function KsBandaColor({
  grado,
  nombre,
  valor,
  onCambio
}) {
  return /*#__PURE__*/React.createElement("label", {
    class: "ks-banda-color",
    title: nombre
  }, /*#__PURE__*/React.createElement("span", {
    class: "ks-banda-color__barra",
    style: {
      "--c": valor
    }
  }, /*#__PURE__*/React.createElement("input", {
    type: "color",
    value: valor,
    onChange: e => onCambio(e.target.value),
    "aria-label": `Color de ${nombre}`
  })), /*#__PURE__*/React.createElement("span", {
    class: "ks-banda-color__grado",
    "aria-hidden": "true"
  }, grado));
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
 * led    sin él no hay LED; "apagado" · "encendido" · "ahora" (lima: suena)
 * ancho  ocupa la fila entera de la pedalera (si la pedalera va en dos columnas)
 * id     para llegar al pedal desde fuera (scrollIntoView) */
function KsPedal({
  id,
  nombre,
  sub,
  color = "azul",
  led,
  ancho,
  children,
  pisador
}) {
  return /*#__PURE__*/React.createElement("section", {
    id: id,
    class: `ks-pedal${ancho ? " ks-pedal--ancho" : ""}`,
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
window.KharoComponentes = { KsBoton, KsIconoBoton, KsPerilla, KsTonica, KsSegmentado, KsInterruptor, KsNumero, KsPantalla, KsColor, KsBandaColor, KsPedal, KsFilaMandos, KsPisador };
})();
