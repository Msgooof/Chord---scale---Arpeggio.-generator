# Bitácora · versiones 0.1 a 0.21 (2026-10-02 → 2026-11-25)

## Piel «Estudio de noche» (2026-10-02)

Una actualización de la interfaz con libertad de color y de disposición. La única condición era no
tocar lo esencial. Fuera de esta etapa: la etapa 7 (el lienzo) sigue a medias y sin documentar.

**El problema.** La piel era azul marino de punta a punta: fondo, paneles, bordes, pestañas y
botones en la misma familia, con el lima repartido por todas partes (pestañas inactivas, títulos de
panel, pista de abajo, texto de los botones). Si todo resalta, no resalta nada, y el mástil
competía con lo que tenía alrededor.

**La regla nueva.** La piel pasa a grafito neutro y el color se gasta sólo en dos cosas:

| Color | Para qué | Ejemplos |
|---|---|---|
| Cobalto `#3D66FF` | Lo que **actúa** | Botón principal, pestaña activa, el cerco del modo «a mano» |
| Lima `#ACEC00` | El **dato** | Acorde detectado, número de trastes, grados de la leyenda |

El lienzo blanco del diagrama queda como el único objeto luminoso de la pantalla.

**Paleta y contrastes** (WCAG 2.1, medidos sobre panel `#161D27`):

| Token | Valor | Contraste |
|---|---|---|
| `--k-bg` / `--k-surface` / `--k-surface-raised` | `#0B0F15` / `#161D27` / `#202937` | escalones de 1,13 y 1,16:1 |
| `--k-text` | `#E8ECF2` | 14,3:1 |
| `--k-text-muted` | `#A3AFC0` | 7,6:1 |
| `--k-text-faint` | `#8C99AC` | 5,9:1 |
| `--k-text-disabled` | `#7E8B9F` | 4,9:1 |
| `--k-border` / `--k-border-strong` | `#647186` / `#7E8B9F` | 3,4:1 / 4,9:1 (límite ≥ 3) |
| `--k-accent` + `--k-accent-ink` | `#3D66FF` + blanco | 4,6:1 (5,9:1 en hover) |
| `--k-highlight` | `#ACEC00` | 11,9:1 |

El cobalto de marca `#013FF6` se aclaró a `#3D66FF` porque sobre grafito se hundía (2,2:1 contra
el fondo). Encima del acento ya no se escribe en lima sino en blanco: el lima sobre cobalto vibraba
y gastaba el color del dato en un botón.

Tokens nuevos: `--k-divider` (la raya que ordena dentro de un panel; no es un límite, por eso va
suave), `--k-accent-soft` (fondo de lo elegido) y `--k-shadow-inset` (una luz de 1 px en el canto
superior, que en grafito separa mejor que una sombra negra).

**Disposición:**

- **Cabecera** más baja, separada por un divisor en vez de la línea cobalto. Las pestañas van
  centradas y, desde `lg`, cada grupo lleva su nombre («Diagramas», «Documentos»), igual que en la
  portada.
- **Pestañas** como control segmentado: contenedor hundido, inactivas en texto apagado (antes lima
  al 50 %) y la activa en cobalto. En móvil pasan de 60 a 44 px de alto: el relleno de `.k-tab` se
  sumaba al `line-height` de 44.
- **Lienzo** con marco neutro y una rejilla de puntos muy tenue (piel, fuera del SVG). El **pie de
  página sólo sale en la portada**, y esos 33 px vuelven al mástil.
- **Los ± de trastes y posición** (`.k-stepper`) son una cápsula discreta: botones en superficie
  elevada que se encienden en cobalto al pasar por encima, y el número en lima. En móvil la cápsula
  desaparece y se aprietan los huecos para que los dos quepan en una fila a 359 px.
- **Toolbar flotante**: el icono abierto se marca con `--k-accent-soft` y un aro cobalto, no con un
  bloque cobalto relleno. Se añadieron `aria-label` y `aria-pressed`.
- **Paneles**: título en texto claro con una muesca cobalto (`.k-panel-title`) en vez de lima.
- **Pista bajo el mástil**: pasa de ser una píldora con borde a una frase al margen (`.k-hint`).
- **Portada**: título grande con «Studio» en lima y fichas (`.k-card`) con una franja superior que
  dice el grupo (cobalto en Diagramas y lima en Documentos).
- **Exportar**: PNG como acción principal y SVG / Illustrator como secundarias neutras.

**Lo que no cambió.** La obra (`DEFAULT_STYLE`, `intervalColors`, el SVG del mástil y la hoja) y
todo el comportamiento. Comprobado: el `outerHTML` del `#chord-diagram-svg` con el acorde de C da
el mismo SHA-256 antes y después (`068460074dfe928b…`). Las clases del propio `<svg>` no se
tocaron, porque viajan dentro del archivo exportado.

**Pendiente visto de paso.** ~~En Canción, a 359 px, un `.k-lyric-line` mide 960 px y hace salir una
barra horizontal en el contenedor. No viene de este cambio.~~ **RESUELTO (2026-10-03).** Ver la
sección siguiente.

## La barra horizontal de Canción en móvil — RESUELTO (2026-10-03)

**El síntoma.** En Canción, a 359 px, el contenedor con scroll del editor medía 985 px de
`scrollWidth` para 351 de `clientWidth`: todo el apartado se podía arrastrar de lado.

**La causa.** El `span.k-lyric-line` de 960 px no era una caja de letra, era el **medidor** de
`useCharWidth`: cien ceros (`"0".repeat(100)`) a 9,6 px cada uno. Lleva las mismas clases que la
caja de la letra a propósito (ver el comentario del hook), así que las reglas de `.k-lyric-line`
le afectan, pero esas reglas sólo afinan la barra de desplazamiento: no ponen `overflow` ni ancho,
y aunque los pusieran, el medidor tiene que medir su ancho natural. Es invisible y va en
`position: absolute`, pero eso no lo saca del cálculo: un hijo absoluto que se sale de su bloque
contenedor cuenta como desbordamiento del contenedor con scroll más cercano. En escritorio no se
notaba porque 840 px (a 14 px de letra) caben en el editor; en móvil, a 16 px y en 351 px de
ancho, no.

**El arreglo.** Sólo JSX, en `useCharWidth`: el medidor va dentro de una capa
`position: absolute; inset: 0; overflow: hidden` que ocupa exactamente lo que el editor y recorta
lo que sobresale. `getBoundingClientRect` devuelve la caja sin recortar, así que la medida es la
misma de antes y el carril de acordes no se mueve. El medidor sigue siendo `inline-block` dentro
de la capa. Ni `theme.css` ni `ui.css` cambian.

**Comprobado** con un verso de prueba de 80 caracteres y cinco acordes (borrado después):

| | 359 px | 1400 px |
| --- | --- | --- |
| `scrollWidth` / `clientWidth` del contenedor | 985 / 351 → **351 / 351** | 1392 / 1392 |
| Ancho del medidor (100 caracteres) | 960,16 px, igual que antes | 840,14 px |
| Inicio de `.k-chord-lane__inner` = inicio del texto | 45 = 45 | 197 = 197 |
| Con la letra desplazada 200 px | −155 = −155 | — |

A 1400 px el ancho por carácter del medidor (8,4014) coincide con el de la tipografía real de la
caja medido con `canvas.measureText` (8,4014).

**Lo que no cambió.** La hoja exportada (SVG, PNG, PDF) no usa `LyricEditor` ni `useCharWidth`;
el cambio no llega a ella.

Lección: **`visibility: hidden` y `position: absolute` no sacan un elemento del desbordamiento**.
Un medidor fuera de la vista necesita algo que lo recorte, o acaba ensanchando la página justo en
la pantalla donde menos sitio hay.

## Versiones de prueba de la interfaz: 0.1 y 0.2 (2026-10-02 → 2026-10-04)

> **La 0.2 es Prime desde el 2026-10-04.** Carlos la aprobó con sus cuatro vueltas y se aplicó así:
>
> - `index.html` es la 0.2, sin el selector de versión y con el título «Kharo Studio».
> - `theme.css` es el antiguo `theme-prueba.css`.
> - `ui.css` es `ui-prueba.css` con `ui-v02.css` pegado al final, en ese orden, para que la cascada no cambie.
> - `render-core.js` es el antiguo `render-core-prueba.js` (trae la piel «madera»).
>
> Se borraron `prueba.html`, `v02.html`, `theme-prueba.css`, `ui-prueba.css`, `ui-v02.css` y
> `render-core-prueba.js`. Comprobado antes de borrar: con el mismo estado guardado, el
> `#chord-diagram-svg` de `index.html` y el de `v02.html` daban el mismo SHA-256 en Acordes y en
> Escalas.
>
> **Claves de almacenamiento que siguen con su nombre de prueba**, a propósito, para no perder lo
> guardado: `kharo.prueba.modo` (claro u oscuro) y `kharo.v02.inspector`.
>
> Lo que sigue es la historia de cómo se llegó aquí. Donde dice `-prueba` o `v02`, hoy es el archivo de
> Prime equivalente.

Eran **propuestas para confirmar antes de aplicarlas**:

| Versión | Archivos | Qué es |
|---|---|---|
| **Prime** | `index.html` · `theme.css` · `ui.css` · `render-core.js` | La app de verdad |
| **0.1** | `prueba.html` · `theme-prueba.css` · `ui-prueba.css` · `render-core-prueba.js` | Piel «Papel y tinta», sitio y app separados |
| **0.2** | `v02.html` · lo de la 0.1 · `ui-v02.css` | La 0.1 con todo el Taller reorganizado |

Se cambia de una a otra con el selector **Prime · 0.1 · 0.2** de la cabecera (sólo está en 0.1 y 0.2). Las
tres comparten el almacenamiento del navegador (`kharo.*`): lo que se guarda en una aparece en las otras.
Ninguna cambia la forma de los datos, así que no hay migración.

**La obra no cambia en ninguna.** Comprobado el 2026-10-04: el `outerHTML` de `#chord-diagram-svg` da el
mismo SHA-256 en Prime, 0.1 y 0.2 con el mismo estado guardado (acordes y escala de C mayor). Se mide
cargando las tres en iframes con el mismo `localStorage`.

### 0.1 · «Papel y tinta» y el sitio

- **Piel clara de cuaderno** (`theme-prueba.css`): papel crema, tinta casi negra, el cobalto como bolígrafo y
  el lima como **rotulador**. El lima deja de ser color de letra, porque sobre papel no se lee (1,3:1).
  Por eso hay un token nuevo: `--k-marker` (fondo, con `--k-marker-ink` encima, 12,5:1) frente a
  `--k-marker-trazo` (el subrayado detrás del texto).
- **Modo oscuro «Papel de noche»** (`:root[data-theme="oscuro"]`): tinta cálida, letra color papel. Lo pone el
  botón sol/luna de la cabecera; se guarda en `kharo.prueba.modo` y, si no hay elección, sigue al sistema.
  Se aplica antes de pintar, con un script en el `<head>`, para que no parpadee.
- **Sitio y app, separados.** El sitio (Inicio, Sobre el proyecto, Foro, Tienda) tiene su navegación; la app
  (el Taller) tiene sus pestañas. Foro y Tienda todavía no existen: ficha a trazos, sticker «en obra» y una
  página que cuenta qué serán, con textos escritos con la guía de voz.
- **La portada como disco:** mástil de madera que suena (cuerdas al aire o acordes con sus botones, con el
  mismo `synthInstance` del estudio), Lado A · Diagramas y Lado B · Documentos como pistas, y las fichas de
  los seis instrumentos que salen de `INSTRUMENT_ORDER` / `TUNING_PRESETS` (nada escrito a mano).
- **Diapasón «Madera»** (`render-core-prueba.js`, clave de estilo `fretboardSkin`): es obra, se exporta.
  Con «Plano», que es el valor por defecto, el SVG sale idéntico al de siempre.

### 0.2 · El Taller reorganizado

El inventario de controles sacó seis problemas de fondo: controles lejos de lo que tocan, duplicados,
funciones sólo con clic derecho, cuatro formas distintas de borrar, huecos de accesibilidad y rótulos en
inglés o fuera del glosario. La 0.2 los resuelve con una regla por pantalla: **qué tengo** (el lienzo),
**qué puedo hacer ahora** (una barra de acción) y **cómo lo ajusto** (un inspector).

**Componentes base** (al principio del bloque `app-source-core`, clases `.k2-*`). Traen la accesibilidad
de serie:

| Componente | Qué trae |
|---|---|
| `Segmentado` | radiogroup, flechas del teclado, 44 px en móvil |
| `Interruptor` | `role="switch"` + `aria-checked`; toda la fila es pulsable |
| `Campo` | `<label htmlFor>` y ayuda en `aria-describedby` |
| `BotonIcono` | no se pinta sin `etiqueta` (avisa en consola) |
| `MenuAcciones` | el «⋯» visible de lo que antes era sólo clic derecho |
| `MenuContextualAccesible` | foco en la primera opción, flechas y Esc |
| `Dialogo` / `DialogoBorrar` | foco atrapado, Esc, devuelve el foco; sustituyen a `confirm()` |
| `Seccion` | plegable; recuerda si estaba abierta |
| `Icono` | SVG de un trazo en vez de emojis |
| `crearPulsacionLarga` | 500 ms sin moverse abre el menú en móvil; se come el clic de después |

**El estudio.**

- **Barra de acción:** qué hay · escuchar y tempo · deshacer y rehacer visibles · «Guardar acorde» · el «⋯»
  (Mandar a Ejercicios, que ya no exige tener las flechas puestas; Vaciar el mástil; Atajos) · panel ·
  Exportar.
- **Inspector con cuatro pestañas:** Qué tocar · Vista · Instrumento · Estilo. Desde 1280 px es una
  columna que recuerda si estaba abierta (`kharo.v02.inspector`). Por debajo es un cajón, y en el
  teléfono una hoja que sube desde un dock con las mismas cuatro pestañas. La barra flotante de emojis
  ya no existe.
- **Un control, un sitio:**
  - «Las notas muestran» es un solo control en todos los modos (Dedos / Notas / Grados).
  - La leyenda se enciende sólo desde Vista.
  - «A mano» y «Barrido (sweep)» viven en Vista › Recorrido.
  - Los selectores duplicados de trastes y traste inicial se quitaron: mandan los ± del lienzo.
  - Colores de intervalos entra en Estilo.
- **Exportar** es un diálogo con el nombre de archivo editable, el tamaño y para qué sirve cada formato.
  Las funciones `exportPNG` / `exportSVG` / `exportSVGForIllustrator` son las mismas.
- **Atajos:** 1–4 cambian de modo, P escucha, [ y ] mueven la ventana, E exporta, ? muestra la lista.
  Ninguno funciona mientras se escribe.
- **Pulsación larga** en flechas, notas de Libre y tríadas. La pista del lienzo ya no promete un menú de
  nota en Acordes, que no existe.

**Canción y Ejercicios** tienen la misma forma, para aprenderla una vez:

- **Cabecera:** campos con nombre, «Escuchar» o «Practicar», qué suena (toda la canción o esta sección),
  Repetir con estado visible, deshacer y rehacer, y el «⋯» (mis canciones o ejercicios, nueva, duplicar,
  copia de seguridad).
- **Dos columnas:** el editor a la izquierda y la hoja o ficha **en vivo** a la derecha, con exportar pegado
  a ella. En el teléfono, «Editar / Ver la hoja».
- **Canción en tres pasos:** 1 Los acordes, 2 La estructura (las secciones llevan su «⋯»: duplicar, nueva
  después, mover, borrar) y 3 El ritmo base. El rasgueo se edita en su diálogo, con un nombre accesible en
  cada casilla y pulsación larga para elegir el golpe.
- **Deshacer** con `useHistorial`, que ahora acepta un respiro propio (400 ms en los documentos). Cada
  editor se monta con `key={id}`, así que el historial no cruza de una canción a otra.
- **Ejercicios gana la copia de seguridad en JSON**, que no existía aunque el aviso de «Borrar todo» la pedía.
- **Arreglado de paso:** el medidor del ancho de carácter de la letra era un `absolute` de cien caracteres
  y sacaba una barra horizontal en Canción en el teléfono. Ahora es `fixed`.

**Borrar, siempre igual:**

- **Una cosa** (sección, paso, rasgueo, canción, ejercicio, estilo, recorrido, mástil): se borra y el aviso
  trae «Deshacer».
- **En masa** (todas las canciones, todos los ejercicios, la biblioteca): `DialogoBorrar` con la cifra
  exacta, qué se pierde y qué se conserva. El foco empieza en «Cerrar».
- **Ya no queda ningún `confirm()`.**

**Lenguaje.** Fuera «Entorno Vectorial», «Cromaticidad», «Geometría Física», «Escala Pro», «High-Res»,
«Lienzo Width», «Preset de Afinación», «Tónica / Raíz», «limpiado completamente», «descargado
correctamente». «Afinación Libre» pasa a «Afinación propia», para no chocar con el modo Libre.

**Comprobado (2026-10-04):**

- Auditoría automática a 375 px en estudio (con dos pestañas del inspector abiertas), Canción y
  Ejercicios: 0 controles sin nombre, 0 por debajo de 44 px y sin scroll horizontal.
- Sin errores en consola.
- Probados de punta a punta: deshacer, menús, diálogos y la pulsación larga.
- El `localStorage` se devolvió como estaba tras las pruebas.

**Sin probar:** no he escuchado el audio (sólo comprobé que el reproductor se dispara) ni he descargado
archivos desde los diálogos nuevos. Tampoco he pasado un lector de pantalla real: sólo el árbol de
accesibilidad.

**Segunda vuelta de la 0.2 (2026-10-04), a pedido de Carlos:**

- **Mandar acordes y pasos:** todo pasa por un diálogo «¿Adónde va?» (`DialogoMandar`), con el nombre
  editable, la lista de destinos (radios nativos) y un interruptor «Ir allí después». Si no se va, el
  aviso trae «Ir allí».
  - **Acordes:** «Guardar acorde» ya no guarda a ciegas. Se elige entre «Sólo a la biblioteca» o una
    sección de cualquier canción, agrupadas por canción.
  - **Pasos:** «Mandar a Ejercicios» es ahora un botón visible en la barra de Escalas, Arpegios y Libre.
    Se elige el ejercicio abierto, otro, o uno nuevo, y ya no te saca del mástil sin preguntar.
  - **Desde la biblioteca de Canción:** el «⋯» de un acorde abre el mismo diálogo en vez de la lista de
    todas las secciones de todas las canciones en fila.
  - **Por qué las listas se calculan en el momento:** `confirmarMandar` las calcula y las fija de una vez,
    para que «Ir allí» abra la canción o el ejercicio ya con lo mandado. El «Ir allí» del aviso lee
    `ultimasRef`, porque se pulsa segundos después, cuando su cierre ya es viejo.
- **Canción plegable:** Tonalidad y notas, 1 Los acordes, 2 La estructura y 3 El ritmo base son `Seccion`
  y recuerdan si estaban abiertas. El ritmo y la tonalidad empiezan cerrados. Ejercicios igual (Los pasos,
  Nota).
- **«Página de la tonalidad» pasa a «Tonalidad y notas»**, que es lo que la hace posible.
- **Columna del editor angosta** (380–460 px). La hoja en vivo se queda con el resto; a 1440 px pasa de
  460 a 820 px.
- **Pantalla de carga de 1 s** («Afinando el Taller…», seis cuerdas que se afinan) al pasar del sitio a la
  app. El temporizador va en una ref: si cambias de sección dentro de ese segundo, la limpieza del efecto
  la dejaría puesta para siempre.
- **Raíl lateral** (`RailTaller`) con iconos y agrupado como el disco: Lado A (Acordes, Escalas,
  Arpegios, Libre) y Lado B (Canción, Ejercicios). Sustituye a las pestañas de la cabecera desde 768 px;
  en el teléfono se quedan las pestañas.
- **Comprobado:**
  - Los cuatro destinos de mandar, «Ir allí» desde el diálogo y desde el aviso, y la carga.
  - Auditoría a 375 px: sin controles sin nombre, sin scroll horizontal y todo a 44 px tras subir los
    chips de acorde de la letra.
  - Datos de Carlos devueltos como estaban.

**Tercera vuelta de la 0.2 (2026-10-04), a pedido de Carlos:**

- **Raíl en dos bandas de color.** El Lado A va en cobalto pastel y el Lado B en lima tenue, y cada banda
  cubre su sección entera (la B se estira hasta abajo). Cada banda lleva la galleta, «Lado A» o «Lado B»
  escrito y qué hay (Diagramas, Documentos). Los colores son tokens `--k2-lado-a` / `--k2-lado-b`, hechos
  con `color-mix` sobre `--k-accent` y `--k-marker`, con su versión para oscuro.
- **«Vaciar» a la vista.** En escritorio va encima del control de Posición, a la derecha del mástil. En el
  teléfono es una papelera en la esquina del lienzo, porque la fila de los ± no tiene sitio para un tercero
  (se partía en dos y le quitaba alto al mástil). Sólo sale en Acordes y Libre, se apaga si el mástil
  está vacío y se puede deshacer. Sigue también en el «⋯».
- **Guardar acorde, rehecho** (`PanelGuardarAcorde`). Ya no es un diálogo en medio de la pantalla con
  todas las secciones de todas las canciones en fila:
  - Es un panel pegado al botón; en el teléfono, una hoja que sube desde abajo.
  - Enseña la miniatura de lo que se guarda y el nombre, con el foco puesto. Enter guarda en la biblioteca.
  - «También en una canción» es opcional: un selector de canción (la abierta por defecto) y sus secciones
    como fichas. Al elegir una, el botón pasa a «Guardar y añadir a Coro». Se quita el interruptor «Ir
    allí después»: el aviso ya trae «Ir allí».
  - **Si la biblioteca ya tiene esa digitación**, lo dice. Añadirlo a una sección usa el acorde que ya
    estaba, y guardar sin sección pasa a «Guardar otra copia». Se compara instrumento y notas MIDI por
    cuerda (`chordVoicingToMidi`). La biblioteca de Carlos tenía dos F# iguales: es justo lo que esto evita.
  - `DialogoMandar` se queda para mandar pasos a Ejercicios y para el «⋯» de la biblioteca de Canción.
    La lógica de añadir un compás a una sección es ahora `anadirAcordeASeccion`, compartida por los dos.
- **Comprobado:** guardar en la biblioteca, guardar y añadir a una sección, el aviso de repetido, Esc y
  clic fuera. A 375 px: la hoja sin controles por debajo de 44 px y sin scroll horizontal. Raíl en claro
  y oscuro. Los datos de Carlos se devolvieron como estaban.

**Cuarta vuelta de la 0.2 (2026-10-04): tríadas a la vista y «dibujo vivo».**

- **El mástil del Taller sale de `App`.** El SVG del estudio pasa a `DiagramaKharo`, un componente puro,
  y se parte en dos mitades:
  - La **escena** dice qué se dibuja: datos sueltos, sin coordenadas ni colores. La hace
    `escenaDelEstudio(op)` en `App`.
  - El **estilo** lo pone el Context, así que un cambio en Estilo redibuja todo lo que usa el componente.
  - El estudio le pasa `interaccion`: manejadores y capas del gesto (zonas de toque, arrastres, el halo
    del audio). Fuera del estudio no se pasa y el dibujo es sólo obra.
  - Ayudantes puros: `colorDeGrado` (era `getIntervalColor`), `alAireDeDigitacion`,
    `acordeDeDigitacion` y `medidaDeEscena`.
  - `renderNotePath`, `renderEnvolventesDeTriadas` y `MiniFretboard` se borraron; su código vive en el
    componente.
- **La obra no cambió.** Un banco de 17 escenarios (Acordes en sus tres modos, cejilla con números a la
  derecha, Escalas con flechas, sweep y tríadas, Arpegios con tapping, Libre, madera, bajo de 4 cuerdas
  con 12 trastes) saca el SHA-256 del `outerHTML` de `#chord-diagram-svg`. Antes y después de la
  mudanza dio lo mismo en los 17.
- **Cambio a propósito en la obra:** con una tríada señalada, las notas que no son suyas pasan de 0,15
  a 0,3 de opacidad (`OPACIDAD_FUERA_DE_TRIADA`). Con 0,15 casi no se veían. Comprobado: es la única
  diferencia del SVG.
- **Ejercicios con el dibujo del Taller.**
  - Cada paso nuevo guarda su `escena` (`crearPasoDelMastil`, `pasoDeTriada`).
  - `escenaDePaso` pone el título y las flechas desde `paso.path`, que sigue siendo lo que suena.
  - Los pasos viejos se dibujan con `escenaDePasoLegado`: geometría y colores por grado del Taller, pero
    sólo con sus notas.
  - `ExerciseFretboard` queda como último recurso, si una escena no se puede montar.
  - `Song.normalizeExercise` tira las claves que no conoce. `normalizarEjercicio` (en la 0.2) le devuelve
    a cada paso su escena saneada (`sanearEscena`). `song-core.js` no se tocó.
  - **Ojo:** si se abre Prime o la 0.1 y se guarda un ejercicio, las escenas se pierden y esos pasos
    vuelven al dibujo de respaldo.
- **Tríada con su escala.** Un paso de tríada lleva toda la escala de la ventana. Lo que no es de la
  tríada va a 0,3, con la mancha de su color y sin flechas; suena sólo la tríada. «Mandar a Ejercicios»
  de la barra, con una tríada fijada, manda esa tríada. Arreglado de paso: el color de la mancha usaba
  `grado - 1` y el estudio usa el índice entre las visibles.
- **Canción con el dibujo del Taller.**
  - `escenaDeAcorde` se calcula al vuelo desde la digitación guardada. Dedos, notas y grados siguen
    funcionando, ahora con los colores por grado del Taller. En notas, el color sale de la fundamental
    reconocida (`fundamentalDe`, con la caché de antes); si no se reconoce, se queda el color base.
  - Las tarjetas de la biblioteca pasan de 108 a 168 px para que el diagrama se lea.
  - En la hoja, el diccionario va a 128 px y el alto de la fila se mide con la geometría real.
  - La miniatura del panel Guardar acorde también usa el componente.
  - Cada diagrama lleva su propio id de degradado de madera: con dos en la página y el mismo id, Chrome
    pinta el primero que encuentra.
- **Botón Tríadas** encima de Posición en Escalas (`botonTriadas`, misma pieza que Vaciar, icono
  `triadas`). En el teléfono va en la esquina del lienzo, con su nombre.
  - Al encenderlo queda fijada la I.
  - La tira pasa a «Elige tríada»: un radiogroup con «Todas» delante. «Todas» da exactamente el dibujo
    de antes, comprobado por hash. El «⋯» pasa a «Mandar…».
  - El interruptor del inspector hace lo mismo (`activarTriadas`).
  - En el teléfono las fichas miden 44 px.
- **Comprobado:**
  - Los 17 hashes.
  - Mandar una tríada y una escala a Ejercicios, recargar (la escena sigue), un paso viejo, la madera
    redibujando fichas y hoja en vivo, las tarjetas de Canción en modo notas.
  - A 375 px, sin scroll lateral.
  - «Practicar» arranca y para, y la consola sólo da los avisos de Babel de siempre.
  - Datos de Carlos devueltos como estaban.
  - **Sin probar:** exportar a PNG o PDF las hojas nuevas, y escuchar el audio.

**Menú «Mandar…» de una tríada, simplificado (2026-10-04, ya en Prime).** Queda «Abrir en Arpegios» y
dos formas de mandarla:
- **Toda la tríada (N notas):** todas sus notas en la ventana.
- **Cada posición, un paso (N):** una ficha por cada forma que cabe en la mano. Sólo sale si hay más de
  una.

Se quitaron las entradas sueltas «Sólo la agrupación (trastes X-Y)» y «Quitar la selección», que ya hace
la ficha «Todas». Las dos opciones llevan la escala alrededor en cada ficha.

## Prueba 0.3: Biblioteca y Tablaturas (2026-10-04)

> **Es una prueba.** Vive en `v03.html` + `tab-core.js` + `ui-v03.css`. Prime (`index.html`, `ui.css`,
> `theme.css`, `render-core.js`, `song-core.js`) no se tocó. Se cambia de una a otra con el selector
> **Prime · 0.3** de la cabecera de la 0.3.
>
> **Si se aprueba:** `v03.html` pasa a ser `index.html` (sin el selector), `ui-v03.css` se pega al final de
> `ui.css` y `tab-core.js` se queda como está.

Carlos pidió dos cosas:

- **Una Biblioteca:** un botón abajo a la izquierda del raíl que lleve a una vista grande donde ver y
  gestionar canciones, ejercicios y acordes.
- **Una sección «Tablaturas» en el Lado B:** pentagrama y TAB a la vez, con las técnicas de guitarra
  como anotación y la púa con la notación internacional, inspirada en MuseScore pero sencilla.

Decidió:

- hacerlo como prueba aparte
- dibujar la notación con SVG propio, no con VexFlow
- que la tablatura lleve ritmo de verdad
- que la Biblioteca tenga lo básico, imprimir o PDF y organizar
- **dejar fuera, por ahora, compartir**

### Datos nuevos

| Clave | Qué guarda |
|---|---|
| `kharo.tabs.v1` | Las tablaturas (lista, como canciones y ejercicios) |
| `kharo.biblioteca.v1` | Por id: `{ fijado, etiquetas[], modificado, abierto }` |
| `kharo.v03.biblioteca.vista` | Filtro de tipo, orden y fichas o lista. Es una comodidad de quien mira |

Canciones y ejercicios **no ganan campos**. `normalizeSong` y `normalizeExercise` tiran lo que no conocen,
así que guardar desde Prime borraría las etiquetas. Por eso lo de la Biblioteca va aparte, por id.

**Fecha de una pieza:**

- Es `modificado` si la 0.3 la ha visto cambiar.
- Si no, sale del propio id: `newId` lleva dentro `Date.now()` en base 36, así que es su fecha de creación.

### La Biblioteca

- **Botón al pie del raíl**, dentro de la banda del Lado B (`.k3-rail__pie`, `margin-top:auto`). En el teléfono
  no hay raíl: es un icono en la cabecera. Canción, Ejercicios y Tablaturas tienen «Ver en la Biblioteca» en su «⋯».
- **Cabecera:**
  - buscador (`/` lo enfoca)
  - orden: recientes, nombre o tipo
  - vista en fichas o en lista
  - filtros por tipo con su cifra, «Fijados» y una ficha por etiqueta
- **«Seguir con…»:** las cuatro últimas piezas abiertas, cuando no hay filtro.
- **Miniaturas reales:**
  - acorde: `DiagramaKharo`
  - ejercicio: el primer paso con el número de los demás
  - tablatura: su primer sistema
  - canción: sus acordes como fichas
- **Cada pieza:**
  - abrir (un acorde se abre en el mástil con `loadPreset`)
  - **renombrar en el sitio** (F2). Era deuda de §23
  - duplicar
  - fijar
  - etiquetas
  - PDF
  - imprimir
  - copia JSON
  - borrar con «Deshacer»
  - un acorde dice en cuántas canciones está y, desde «Dónde se usa», abre cada una
- **Varias a la vez:**
  - casillas, Mayús+clic para un tramo y Ctrl+A para todo lo visible
  - la barra trae PDF, imprimir, etiquetar, fijar y borrar
  - borrar varias usa `DialogoBorrar` con la cuenta por tipo y **un solo «Deshacer»** que lo devuelve todo,
    también los compases que se quitaron al borrar acordes
- **Imprimir o pasar a PDF sin abrir nada:**
  - `Imprenta` monta fuera de la pantalla (en un portal colgado de `<body>`) las hojas de lo elegido:
    `SongSheet`, `ExerciseSheet`, `TabSheet` y la nueva `HojaDeAcordes` (rejilla A4 de 4×4).
  - `paginasDeLaHoja(raiz)` las recoge y `exportSheetPDF(paginas, nombre)` hace el PDF. Las dos funciones
    ganaron un argumento opcional y sin él hacen lo de antes.
  - Imprimir usa la clase `k3-imprimiendo` y un `@media print` que sólo deja la imprenta, una página A4 por hoja.
  - Se espera con un temporizador y no con `requestAnimationFrame`, porque con la pestaña en segundo plano
    los fotogramas se paran y el PDF no llegaba nunca.

### Tablaturas

**Modelo (`tab-core.js`).** Una tablatura lleva:

- título, artista, nota
- instrumento, afinación, cejilla
- tempo, compás y armadura (en quintas)
- `compases[{ eventos[] }]`

Cada evento lleva:

- figura, puntillo y tresillo
- `notas[{ s, f, tec }]` (vacío es un silencio)
- púa, P.M., let ring, sweep y texto encima

Las técnicas de cada nota son: ligado H o P, tap, slide (hasta la siguiente, de entrada o de salida), bend
(bend, bend y suelta, suelta, prebend, de ½ a 2 tonos), vibrato, armónico natural o artificial, muerta,
fantasma y acento.

**El tiempo va en ticks, con la negra en 48.** Es el menor número que deja enteros la fusa, su puntillo y los
tresillos. Con decimales, un compás de tresillos daba «incompleto» por 0,0001.

**Altura:**

- MIDI = afinación de la cuerda + traste + cejilla.
- Se nombra con sostenidos, o con bemoles si la armadura los lleva.
- Las alteraciones duran el compás.
- Guitarra y bajo se escriben en clave de sol y de fa con el 8 debajo (suenan una octava más grave). El
  ukelele, en sol sin 8.

**Maquetación pura:**

- `maquetar` reparte compases en sistemas y sistemas en páginas A4, y devuelve las coordenadas.
- El ancho de cada evento crece con la raíz de su duración. Los sistemas se justifican, menos el último si está
  muy vacío, como en MuseScore.
- La armadura se repite en cada sistema y el compás sólo en el primero.
- El editor usa las mismas coordenadas para saber dónde has hecho clic.

**El dibujo (`TabSheet` / `SistemaTab`):**

- **Pentagrama:** cabezas (huecas en redonda y blanca), segundas desplazadas, plicas, corchetes, barras por
  pulso con secundarias y ganchos, puntillos, «3» de tresillo, líneas adicionales, alteraciones y silencios.
- **Glifos:** trazos SVG en `GLIFOS` (claves, silencio de negra, ♯ ♭ ♮, púas). No hay fuente musical, así que
  el SVG, el PNG y el PDF salen iguales en cualquier ordenador.
- **TAB:** traste con fondo de papel, `x` en la muerta, `(n)` en la fantasma y `<n>` en el armónico.
- **Técnicas:**
  - H y P van en arco con la letra y con su ligadura en el pentagrama.
  - El slide es una diagonal.
  - El bend es una flecha curva con ½, full o 1½. Al soltarlo baja en discontinua.
  - T, A.H. y el vibrato ondulado van en la banda entre los dos.
  - P.M., let ring y sweep (con flecha) van en tramos discontinuos sobre los eventos seguidos que los llevan.
  - La púa va encima del pentagrama: ⊓ abajo, V arriba.
  - El acento va del lado de la cabeza, el contrario a la plica.
- **Sólo en pantalla:** el cursor, lo que suena y la raya de «le faltan / le sobran tiempos» llevan
  `data-no-exportar`. `svgDeLaPagina` los quita del archivo.

**El editor (`TabEditor`), al estilo de la entrada TAB de MuseScore.** Se escribe sobre la hoja:

| Tecla | Qué hace |
|---|---|
| `0–9` | El traste. Dos cifras en menos de 0,7 s hacen 10–24 |
| ↑ ↓ | Cambia de cuerda |
| ← → y Espacio | Se mueve. En un hueco, → deja un silencio |
| Mayús+1…6 | La figura |
| `.` | Puntillo |
| `R` | Silencio |
| Supr | Borra |
| H P T S B V X G A N | Las técnicas de la nota |
| M L | P.M. y let ring |
| [ ] | La púa |
| Ctrl+Z | Deshacer |

- Varias notas en el mismo evento forman un acorde.
- Si el compás se llena, la nota va al siguiente.
- La paleta hace lo mismo con botones y devuelve el foco a la hoja.
- Hay un teclado de trastes 0–24 para el teléfono y el ratón.
- La barra de estado dice compás, tiempo, cuerda, traste y nota, y avisa si al compás le faltan o le sobran
  tiempos.

**Suena** con el mismo sintetizador:

- `playNote` ganó un argumento opcional `curva` (`[[segundos, semitonos]]`). Sin él suena como antes.
- El bend, el slide y el vibrato doblan el tono.
- La muerta es `playPercussion("seco")`.
- El P.M. corta la nota, el let ring la deja sonar y el ligado ataca más suave.
- Se puede escuchar desde el compás del cursor y en bucle.

**Desde otros sitios:**

- «Mandar el recorrido» (Escalas, Arpegios, Libre) ofrece también una tablatura abierta, otra o una nueva.
- En Ejercicios, «Pasar a una tablatura» funciona con un paso o con el ejercicio entero.
- En los dos casos, una nota por corchea, el tap como T y el sweep como su marca.

### Comprobado (2026-10-04)

- **La obra no cambia:** el SHA-256 de `#chord-diagram-svg` es el mismo en Prime y en la 0.3 con el mismo
  estado guardado.
- **Escribir con el teclado:** H, el traste 12 de dos cifras, bend, vibrato, púa, silencio, P.M. y cambio de
  figura.
- **Una tablatura de 17 compases con todas las técnicas:**
  - sale en 2 páginas
  - la armadura de 2♭ se repite en cada sistema
  - las alteraciones son correctas
  - barras de semicorchea, tresillo, acorde de 6 notas, sweep y let ring en su sitio
- **Reproducir:** se ilumina lo que suena, y para.
- **Exportar SVG:** 2 páginas sin el cursor dentro.
- **Biblioteca:**
  - renombrar con F2
  - fijar (sube arriba)
  - duplicar
  - borrar y deshacer
  - Mayús+clic para elegir un tramo
  - etiquetar 4 piezas (sale el filtro #etiqueta)
  - PDF de 6 piezas: 7 páginas
- **A 375 px:**
  - sin scroll horizontal en Biblioteca ni en Tablaturas
  - en la Biblioteca, todo a 44 px
  - el «0.3» del selector de versión mide 40 px, como el de Prime
- **Consola:** sólo el aviso de Babel de siempre.
- **Datos:** el `localStorage` de Carlos se devolvió como estaba.

### El sonido: guitarras grabadas (2026-10-04, segunda vuelta)

Antes de elegir, Carlos comparó tres motores en `prueba-sonido.html`, una página aparte: el sintetizador de
Kharo, las muestras de tonejs-instruments y WebAudioFont. (Ojo: la autoría y las licencias de las
muestras se corrigieron el 2026-10-06, ver «0.8».) Eligió **tonejs-instruments con Tone.js**.

**Los sonidos son de Nicholaus Brosowsky** ([tonejs-instruments](https://github.com/nbrosowsky/tonejs-instruments)),
con licencia **CC BY 3.0**, así que hay que citarlo. La cita está en tres sitios:

- debajo de cada selector de sonido (`CreditoSonidos`)
- en el pie del sitio
- en `vendor/sonidos/LEEME.md`, junto con la licencia MIT de su código

**Archivos nuevos en `vendor/`.** Se copiaron para que la app siga funcionando sin conexión:

- `vendor/tone.js`: Tone.js 14.8.49, de cdnjs, 349 KB.
- `vendor/sonidos/`: 99 MP3 sin cambios, 16 MB.

| Carpeta | Instrumento | Archivos | Peso |
|---|---|---|---|
| `guitar-acoustic/` | Acústica | 37 | 7,0 MB |
| `bass-electric/` | Bajo eléctrico | 16 | 4,9 MB |
| `guitar-nylon/` | Nylon | 29 | 2,4 MB |
| `guitar-electric/` | Eléctrica | 17 | 1,8 MB |

**Cómo suena.**

- `InstrumentSynth.playNote` prueba primero `tocarMuestra`: elige la grabación más cercana a la nota y la
  acelera o frena hasta ella con `Tone.ToneBufferSource`.
- La `curva` de bends, slides y vibrato rampea esa misma velocidad, así que la tablatura suena con sus
  técnicas.
- Tone.js usa el **mismo** `AudioContext` que el sintetizador (`Tone.setContext`).
- Cada juego se carga con `Tone.ToneAudioBuffers` la primera vez que hace falta: al primer gesto, o al cambiar
  de instrumento o de sonido.
- Mientras no ha cargado, o si falta `vendor/tone.js`, suena el sintetizador de siempre. La app nunca se
  queda muda.
- La percusión del rasgueo y la nota muerta siguen sintetizadas.

**Selector «Sonido».** Está en el inspector (pestaña Instrumento) y en Tablaturas (Instrumento y compás), y
se recuerda en `kharo.v03.timbre`. Las opciones son:

- **Según el instrumento**, que es la opción por defecto:

  | Instrumento | Suena con |
  |---|---|
  | Ukelele | Nylon |
  | Bajos | Bajo eléctrico |
  | Guitarra de 6 cuerdas | Acústica |
  | Guitarras de 7 y 8 cuerdas | Eléctrica |

- Cualquiera de los cuatro juegos, fijo.
- El sintetizador de Kharo.

**Comprobado:**

- Las 37 muestras de la acústica cargan desde `vendor/`.
- Tone.js usa el contexto del sintetizador.
- Escribir un traste en Tablaturas y reproducir con un bend arranca `ToneBufferSource` sin errores.
- La cita sale en el selector y en el pie.

**Sin probar:** no lo he escuchado; eso queda para Carlos.

**Ojo:** el sonido es parte de la app, no de la obra exportada. Lo que se descarga no cambia.

### Retoques de la portada (2026-10-04, tercera vuelta)

- **El mástil de la portada pasa a vertical**, como los diagramas que hace el Taller. Tiene la cejuela arriba,
  hasta el traste 5 y la grave a la izquierda. Encima va el nombre del acorde y una ○ o una × por cuerda;
  abajo, la nota de cada cuerda. Se toca igual, pasando el dedo de lado a lado, y las cuerdas vibran en
  horizontal.
- **Suena siempre con la guitarra acústica grabada**, con independencia del selector de sonido. Si las
  muestras aún no han llegado, espera a que lleguen en vez de sonar al sintetizador. Para eso,
  `playNote` acepta un sexto argumento, `juego`, y el sintetizador gana `muestrasListas` y `esperarMuestras`.
- **La pantalla de carga también sale al volver del Taller a la portada** con el logo. Dice «Volviendo a la
  portada…»; al entrar sigue diciendo «Afinando el Taller…».
- **Comprobado:** el acorde G dibuja 3 dedos y sus 6 notas arrancan con muestras. La carga sale al pulsar
  el logo y se va sola.

### Cuarta vuelta (2026-10-04)

- **Portada equilibrada.**
  - El diagrama es más pequeño (300 px).
  - Los acordes van en una columna a su derecha y «Rasguear …» debajo de ellos.
  - Se quitó «Elige un acorde y pasa el dedo por las cuerdas».
  - Por debajo de 600 px no cabe la columna: los acordes bajan en filas bajo el diagrama.
- **La fila de acordes de Canción no se podía deslizar.** `.k-strip` escondía la barra y la fila no tenía
  ancho propio. Ahora es `TiraDeslizable`:
  - barra fina visible
  - flechas ‹ › cuando hay más a un lado
  - la rueda del ratón desliza en horizontal
  - se puede enfocar con el teclado

  Comprobado con 16 acordes: 2.808 px de contenido en 426 px de ancho, con la flecha a la vista.
- **El rasgueo del editor ya no sigue sonando.** Se para:
  - al cerrar «Editar rasgueo» (Cerrar, Listo o Esc)
  - al salir de Canción
  - al empezar cualquier otra cosa
- **Una sola cosa suena a la vez.** Canción, ejercicio, tablatura y rasgueo paran a los demás al empezar.
- **Ventana «Sonando», abajo a la izquierda** (`Reproduciendo`).
  - Dice exactamente qué suena: «Rasgueo «Mi rasgueo» en bucle», la canción con su sección, el ejercicio o
    la tablatura.
  - Tiene **Pausar / Seguir**, que suspende el reloj de audio: todo se congela y sigue desde el mismo sitio.
  - Tiene **Parar todo**.
  - Con la pausa puesta, una nota suelta no despierta el audio (`synthInstance.pausado`).
- **Tablaturas sonaba con el sintetizador** porque las grabaciones aún estaban cargando cuando sonaba la
  primera nota. Ahora:
  - las muestras se cargan al abrir la página, sin esperar a un gesto (Tone decodifica con su contexto y el
    AudioBuffer sirve en el de la app)
  - una nota suelta espera a que lleguen
  - Canción, Ejercicios y Tablaturas esperan a las muestras antes de arrancar

  Comprobado: la primera nota y la reproducción usan sólo `ToneBufferSource`, con 0 osciladores.
- **Datos:** los de Carlos se devolvieron como estaban.

### «Cómo se hizo» en Sobre el proyecto (2026-10-04)

- **Cuarto bloque de `NOTAS_FUNDA`**, a pedido de Carlos. Cuenta que Kharo se hizo en colaboración con IA:
  - la IA escribió el código
  - las decisiones las tomó él, como diseñador y como guitarrista
  - eso tiene valor: no es un prompt de 20 palabras
- **Está escrito con `voz-kharo`:**
  - en primera persona y firmado («— Carlos, guitarrista y diseñador de Kharo»), como pide la guía para contar el
    origen
  - con un solo remate: «La IA puso las manos en el teclado. Las de la guitarra fueron mías.»
- **Las bandas aceptan ahora un campo opcional `firma`** (`.k3-nota__firma`).

### Sin probar

- No he escuchado el audio (sólo comprobé que se dispara y se ilumina).
- No he abierto el diálogo de impresión real ni he descargado archivos de verdad: las descargas se
  interceptaron.
- No he pasado un lector de pantalla.
- No he probado el bajo de 4 cuerdas ni el ukelele en la hoja.

### Pendiente o a decidir

- **En el teléfono la hoja A4 se ve pequeña** para tocar una cuerda concreta. Se escribe mejor con el teclado
  de trastes y las flechas de la paleta. Una vista «sólo TAB» a lo ancho sería el siguiente paso.
- **No hay ligaduras de prolongación** (una nota que pasa de un compás a otro).
- **Tampoco hay copiar y pegar** compases, sólo duplicar.
- **Compartir** quedó fuera de esta vuelta, a pedido de Carlos.

## 0.7: la barra del Taller (2026-10-06)

El raíl de dos bandas (Lado A / Lado B, 92 px con icono y nombre) pasa a ser una **barra de
iconos de 48 px**, como la caja de herramientas de Photoshop. Salió de varias rondas de
wireframes (`wireframes-menu-lateral.html`, `wireframes-sin-rail.html`, `wireframes-lomo.html`):
Carlos eligió la barra de iconos y la recortó hasta lo esencial.

- **Un color por sección**: Acordes #7D96FF, Escalas #22C3D6, Arpegios #B57CF5, Libre #F06AA8,
  Canción #ACEC00, Ejercicios #F2C230, Tablaturas #FF9440, Biblioteca #C2B9A8. Viven en
  `RAIL_TALLER` y llegan al CSS como `--k7-color`.
- **Al pasar el ratón** el icono se tiñe de su color al 18 % y, tras un cuarto de segundo, sale una
  barrita con el nombre en Fjalla, nada más (sin atajo, sin «último», sin lado). También sale con
  el foco del teclado.
- **La activa** es un cuadrado lleno de su color (sin esquinas redondas) con una raya del mismo
  color pegada al borde.
- **Sin «A» ni «B»**: una raya fina separa los diagramas de los documentos; la Biblioteca va al pie.
- Los iconos son propios de la barra (`ICONOS_RAIL`), los del prototipo aprobado; el resto de la
  app sigue con `ICONOS`.
- La barra ya no tiene `overflow`: la barrita del nombre tiene que salir por encima del lienzo.
  Con ocho botones cabe en cualquier alto de escritorio.
- En el teléfono no cambia nada: siguen las pestañas.

Código: `RailTaller` en `index.html`, estilos `.k7-barra*` en `ui.css` (sustituyen a
`.k2-rail__*`); se quitó `.k3-rail__pie` de `ui-v03.css`. También se fueron las variables
`--k2-lado-*`, que sólo usaba el raíl.

**Abierto:** varios colores de sección se parecen a los del EQ de grados de la pedalera.

## 0.8: el Taller reordenado (2026-10-06)

Cambios de organización pedidos por Carlos, directos sobre Prime:

- **La mesa se ciñe al diagrama.** El papel milimetrado ya no ocupa todo el ancho: mide lo que
  miden Trastes + diagrama + Posición (y la leyenda de grados en Escalas/Arpegios) y se centra.
  Truco: el hueco (`.k8-hueco`) es un contenedor de tamaño y el SVG toma su alto en `cqh`
  (`100cqh - 78px`). Con un alto en % el navegador medía la mesa con el tamaño natural del
  dibujo (340 px) y los mandos se salían por los lados.
- **Deshacer y rehacer** van arriba de la mesa (`.k8-mesa__arriba`), no en una barra aparte.
- **La barra de acción desapareció.** Guardar acorde (o Mandar a Ejercicios) y la Pedalera suben
  a la cabecera, con este orden: Guardar · modo claro/oscuro · Pedalera.
- **«Panel» se llama «Pedalera».** Se probó que saliera de arriba abajo, tapando la cabecera, y
  no convenció (segunda vuelta, abajo): sale debajo de la franja de KHARO, como antes.
- El título **«Pedalera»** mide 34 px, como el nombre del acorde en el diagrama.
- **Abajo a la izquierda**, en la fila del sonido: el botón de atajos, ahora un «?», y un botón
  **Tutorial** que por ahora sólo avisa «El tutorial llega pronto.» (la lógica es otra etapa).
  Los dos sólo desde 768 px.

**Segunda vuelta (mismo día):**

- La pedalera vuelve a salir **debajo de la cabecera** y ahora **entra con animación**: se desliza
  desde la derecha en escritorio y tableta, y sube desde abajo en el teléfono; el velo aparece
  fundido. Sin animación con «movimiento reducido». (Al cerrar desaparece sin animación.)
- **Tutorial va dentro del «?»**: el botón despliega hacia arriba un menú con «Atajos de teclado»
  y «Tutorial». Se cierra con Esc o tocando fuera.
- **Arreglo:** en Escalas y Arpegios, cerrar la leyenda de grados con su × no tenía vuelta desde
  la mesa. Ahora hay un botón **Colores** abajo a la izquierda de la mesa que la abre y la cierra
  (`showLegend`). Como la leyenda sólo existe desde 1280 px, el botón también; a ese ancho el
  diagrama descuenta la fila de abajo (`100cqh - 122px`).
- **La cita de los sonidos estaba incompleta.** Decía «grabaciones de Nicholaus Brosowsky», pero él
  reunió y editó muestras de tres fuentes (su `sample-source-info.txt`, comprobado en la web):
  University of Iowa EMS (acústica, uso libre), **quartertone en Freesound (nylon, CC BY 4.0,
  que obliga a citarlo)** y Karoryfer Samples (eléctrica y bajo, CC0). `CreditoSonidos` ahora
  nombra a los cuatro, con enlace a cada fuente y a cada licencia CC BY, y dice que las muestras
  están editadas. Mismo cambio en `vendor/sonidos/LEEME.md`.

**Tercera vuelta (mismo día):**

- El **«?»** se pega al borde de abajo: esquina inferior izquierda de la zona del lienzo, a la
  altura de la línea de pista, ya no a media altura junto a la píldora.
- Bajo el título «Pedalera», un subtítulo: **«Configuración del Lado A»**. Al pasar el ratón por el
  título sale **al instante** (al principio esperaba 3 s): **«Un pedal por ajuste: afinación,
  etiquetas, colores y estilo de la hoja.»** (tooltip escrito con la skill voz-kharo; se va al
  quitar el ratón). En el teléfono no salen: ahí el título está oculto.

Código: JSX en `index.html` (cabecera, estudio); estilos al final de `ui-v06.css` (bloque 0.8).
Se añadió el icono `ayuda` a `ICONOS`.


## 0.9: la lupa sobre el mástil (2026-10-06)

Los mandos de **Trastes** y **Posición** (dos `FretStepper`, uno a cada lado del diagrama) se
sustituyen por un solo mando, `VentanaMastil` (`ui-v09.css`). Elegida por Carlos entre cuatro
propuestas (`wireframes-trastes-posicion.html`, opción A).

- **Por qué:** los dos mandos describían un solo dato —qué trozo del mástil se ve— partido en
  dos, contaban de uno en uno (del 1 al 12 eran 11 clics) y no decían dónde estás en el mástil.
- **Qué es:** un mástil entero de 24 trastes con sus incrustaciones (3, 5, 7, 9, 12 doble…) y una
  ventana lima encima, que es lo que se ve en la hoja. Va a la derecha del diagrama; Vaciar y
  Tríadas quedan solos en su columna, arriba.
- **Gestos:** arrastrar la ventana = posición; estirar sus asas = cuántos trastes (el asa de
  arriba deja quieto el último traste); clic fuera de la ventana = saltar ahí, centrada; doble
  clic = mástil entero (1–24) y otra vez para volver.
- **Teclado** (con el foco en la ventana, `role="slider"`): ↑↓ mueven, Mayús+↑↓ estiran, Inicio
  = traste 1, Fin = hasta el 24, Intro = mástil entero. Los atajos `[` y `]` siguen igual.
- **El suelo de las notas se respeta:** la ventana no encoge por debajo de
  `trasteMasAltoDibujado()`; el aviso sale una vez por gesto, no en cada píxel del arrastre.
- **Teléfono:** la lupa se tumba y va debajo del diagrama, en el sitio de la fila de los ±.
- La ventana arrastrada no pasa del traste 24. Si ya viene pasada (cargada así o con `]`), el
  mini-mástil crece para enseñarla entera.
- `FretStepper` se queda en el código sin usarse, por si hay que volver atrás.
- **Tríadas baja junto a Colores** (pedido de Carlos, mismo día): sale de la columna de Vaciar y
  va en la fila de abajo de la mesa, con el mismo aspecto que Colores (activo = tinte cobalto).
  Como Colores sólo existe desde 1280 px, en Escalas esa fila aparece ya desde 768 px con sólo
  Tríadas, y el diagrama descuenta su alto (`.k9-mesa--triadas`). En el teléfono sigue en la
  esquina del lienzo.
- **Tríadas en lima** (`--k-marker` con tinta oscura), en la mesa y en la esquina del teléfono:
  es lo que más tiene que llamar la atención. Encendidas llevan un aro de tinta.
- **Vaciar sube junto a deshacer y rehacer** (`.k9-vaciar`, separado por una raya fina), en
  todos los anchos. Sale la columna de la derecha de la lupa y la esquina del teléfono; el
  ayudante `botonVaciar` se borró. Sigue saliendo sólo en los modos editables, como antes.
- **En modo oscuro el mini-mástil es de maple:** diapasón claro con veta, trastes de alpaca,
  cejuela de hueso y puntos negros. La ventana lima lleva un filo de tinta para no perderse en
  la madera. En claro no cambia.

**Segunda vuelta de 0.9 (mismo día):**

- **El mini-mástil tiene proporciones reales.** Los trastes siguen el temperamento igual (el
  traste f a `1 − 2^(−f/12)` del largo): cada uno es un 5,6 % más corto que el anterior y el 12
  queda a dos tercios del recorrido hasta el 24. El grosor sale del largo (largo ÷ 9,7, medido
  con un `ResizeObserver`) y la madera es un trapecio que se abre de 43 a 57 mm, como un
  diapasón. El arrastre cuenta en trastes, no en píxeles.
- **Los trastes van de borde a borde.** Antes quedaban 5 px por lado y el mástil parecía más
  ancho que los trastes. Ahora la madera (`.k9-lupa__madera`) se recorta con `clip-path` y todo
  lo de dentro se recorta con ella; la ventana va fuera del recorte.
- **Pedal «Escala» / «Arpegio»**, el primero de la pedalera en esos dos modos (y en el dock del
  teléfono). Desde 0.6 no había forma de cambiar la escala ni el arpegio. Lleva una pantalla
  de tónica, otra del tipo (con el nombre corto: «Maj7», «Dórico») y debajo todas las opciones
  en fichas. Usa `setScaleType`/`setArpeggioType` y sus raíces, como el antiguo «Qué tocar».
  La agrupación de arpegios (Mapa · Por cuerdas · Posiciones) sigue sin control: pendiente.
- **El afinador sólo deja escribir notas con la afinación «Propia».** Con un preset las seis
  letras quedan de sólo lectura (`readOnly`, atenuadas, con un title que lo explica). Antes
  teclear una nota rompía el preset en silencio.
- «Guitarra clásica (nylon)» pasa a **«Guitarra clásica»** en el selector de sonido. La cita
  de las grabaciones mantiene «nylon» porque la licencia CC BY obliga a describir la fuente.
- **Un mini-mástil por instrumento** (`MASTILES`, junto a `VentanaMastil`). Cada uno con las
  medidas de un modelo típico: escala, ancho en la cejuela y en el último traste, calibre de
  cada cuerda y número de trastes. De ahí salen la proporción largo/ancho, cuánto se estrecha
  hacia la cejuela (`--k9-cono`), cuántas cuerdas se dibujan y su grosor.

  | Instrumento | Trastes | Escala | Cejuela → final | Largo/ancho |
  |---|---|---|---|---|
  | Ukelele (concierto, nailon) | 18 | 381 mm | 35 → 44 mm | ≈ 6 |
  | Bajo 4 (tipo Jazz) | 20 | 864 mm | 38 → 60 mm | ≈ 12 |
  | Bajo 5 | 24 | 864 mm | 45 → 72 mm | ≈ 11 |
  | Guitarra 6 (tipo Strat) | 22 | 648 mm | 43 → 56 mm | ≈ 9,4 |
  | Guitarra 7 | 24 | 648 mm | 48 → 64 mm | ≈ 8,7 |
  | Guitarra 8 | 24 | 686 mm | 55 → 73 mm | ≈ 8 |

  El ukelele lleva las incrustaciones de ukelele (5, 7, 10, 12, 15) y cuerdas de nailon (más
  claras y menos marcadas); la G, fina por ser reentrante. La ventana ya no pasa del último
  traste del instrumento, y «mástil entero» y Fin van hasta él. Si la ventana viene pasada (de
  otro instrumento, o con `]`), el mini-mástil crece para enseñarla, como antes con el 24.
  El diagrama grande sigue permitiendo hasta el 24 en todos.

**Tercera vuelta de 0.9 (mismo día):**

- **Libre sin menú de nota.** Tocar una nota la quita y tocar una casilla la pone, como en
  Acordes. El clic derecho (y la pulsación larga) ya no abre el menú «Escucharla · Añadir al
  recorrido · Quitar la nota». Con el recorrido a mano activo, el clic sigue siendo para el
  recorrido. El menú (`menuNota`) queda en el código sin nada que lo abra.
- **Pedal Escala/Arpegio:** fuera las fichas. La tónica es una **perilla con las doce notas en
  círculo** (`PerillaTonica`): se gira arrastrando, con la rueda o con las flechas, o se toca la
  nota. El tipo se recorre con ◀ ▶, y el **clic derecho sobre su pantalla despliega la lista
  completa hacia abajo** (`menuTipoTocar`, con `MenuContextualAccesible`).
- **Rótulos al pasar el ratón** (`Pantalla rotuloAlPasar`): bajo las pantallas del Afinador
  (Afinación, Instrumento, Sonido) y del Ampli (Canal, Letra) ya no hay texto; sale como globo
  tras un segundo con el ratón encima o con el foco dentro.
- **Ampli más ligero:** «Guardar en este canal», «Vaciar» y «Fábrica» pasan a tres iconos
  (guardar, papelera, volver) con su explicación en el title, y las perillas Notas y Línea
  dejan de escribir su valor en px (sale al pasar el ratón por el rótulo).

## 0.10: el metrónomo (2026-10-06)

Pedido por Carlos: un metrónomo con su botón **encima de Biblioteca** en la barra del Taller, que
sea una sección propia y que se pueda **desacoplar a una ventana externa**. Tempo independiente
del de «Reproducir». Código en el bloque nuevo `app-source-metronomo` (compilado entre
Biblioteca y el estudio) y estilos en `ui-v10.css`.

**Qué hace**

- **Tempo** de 30 a 300 bpm: número grande editable, − / + (Mayús: ±10), perilla y **Tap**
  (media de los últimos toques; se reinicia tras 2 s). Debajo, el nombre italiano del tempo.
- **Compás** 1–16 sobre 4 u 8, con atajos (2/4 … 12/8). En los de 8, la **agrupación**
  (6/8 = 3+3, 7/8 = 2+2+3 · 3+2+2 · 2+3+2…) decide los acentos secundarios.
- **Tiempos:** un disco por tiempo. Clic: Fuerte → Normal → Suave → Silencio. Clic derecho:
  menú con el estado y una **figura propia para ese tiempo**.
- **Figuras:** negra, corcheas, tresillo, semicorcheas, corchea + 2 semis, 2 semis + corchea,
  galope, swing, contratiempo, quintillo y seisillo, dibujadas en SVG (`FiguraMetro`).
- **Sonido:** Madera, Clic, Cencerro, Electrónico y Guitarra, sintetizados (`golpeMetro`). Perillas
  de volumen general, acento, tiempo y subdivisión. El acento sube de tono además de volumen.
- **Práctica:** entrenador de tempo (de X a Y, ±Z cada N compases), compases mudos (suena N,
  calla M), silencio al azar (%), temporizador (para solo) y destello en el 1. Abajo, compás
  actual y tiempo transcurrido.
- **Presets** con nombre (lo musical: tempo, compás, acentos, figuras, sonido).
- **Atajos** donde está el metrónomo: Espacio, ↑↓ (Mayús ×10), T.
- **Sigue sonando al cambiar de sección**; su botón de la barra late con el pulso.
- Todo se guarda en `kharo.metronomo.v1`.

**Cómo está hecho**

- `MotorMetronomo` tiene **su propio AudioContext**: el del reproductor se suspende con su pausa
  y no debe callar el metrónomo. Planificador con anticipación (cada 25 ms programa lo que cae
  en los próximos 120 ms con hora exacta del reloj de audio); el latido sale de un **Worker**
  para no frenarse con la pestaña detrás. El temporizador también lo vigila el motor.
- `useMetronomo` vive en `App`, no en la vista. La vista sigue al reloj de audio con
  `requestAnimationFrame`, de la ventana externa si existe (la página oculta no pinta).
- **Desacoplar:** `documentPictureInPicture` (siempre encima, Chrome/Edge) o, si no, una ventana
  emergente. `prepararVentanaMetro` copia hojas de estilo y tema; `App` monta el mismo
  `<Metronomo compacto>` con `ReactDOM.createPortal`. El estado y el sonido siguen en la página,
  que muestra «El metrónomo está en otra ventana · Traer de vuelta». Si el navegador bloquea la
  ventana, sale un aviso. `window.__kharoMetroEn(w)` acopla a una ventana ya abierta (pruebas).
- El icono de **Ejercicios** era un metrónomo: pasa a una diana, y el metrónomo se queda el suyo.
- Depuración: `window.__kharoMetronomo.ultimos` guarda los últimos golpes programados.
- **En la ventana «Sonando»** (abajo a la izquierda, la misma de Canción): mientras suena y no
  estás en su sección, sale «Metrónomo · 100 bpm · 4/4 · Negra». **Pausar** congela también
  su reloj (suspende su AudioContext) y **Parar todo** lo para. Si se arranca el metrónomo con
  todo en pausa, se quita la pausa general.

**La tarjeta de grados: escalera y círculo (mismo día).** De los wireframes de grados
(`wireframes-metronomo-grados.html`) Carlos eligió la 1 y la 2, las dos a la vez:

- El botón **«Colores»** de la mesa pasa a llamarse **«Grados»** (y el pisador del pedal EQ, que
  hace lo mismo, también). A su lado, con los grados a la vista, un conmutador **Escalera ·
  Círculo** (`vistaGrados`, recordado en `kharo.v10.vistaGrados`; por defecto Escalera).
- **Escalera:** la columna de bolas (nota dentro, función al lado), y entre grado y grado el hueco
  real: 6 px por semitono + 8 de base, con su letra (S, T, T½…), también del último a la octava.
  La mayor se lee T T S T T T S.
- **Círculo:** las doce notas en un reloj con la tónica arriba; las de la escala con su bola y la
  función fuera del aro, las demás un punto, y un polígono lima que las une (la forma de la
  escala).
- La lista ya no lleva tope propio (el redondeo de los huecos sacaba una barra por 1 px): es la
  tarjeta la que se desplaza si no cabe en la mesa (`100cqh − 90px`).

**Grados: sólo el círculo, del tamaño del diagrama (mismo día).** La escalera no convenció y
se quitó, con su conmutador: el botón «Grados» sólo enseña u oculta la tarjeta. La tarjeta es
ahora tan alta como el diagrama (`100cqh − 122px`) y un 82 % de ese alto de ancha (máx. 460 px),
con el círculo llenándola; queda diagrama · mini-mástil · círculo. Medido a 1366×900: diagrama
581×567, círculo 460×567.

**El metrónomo, en tarjeta (mismo día).** De `wireframes-metronomo-variantes.html` Carlos eligió
la 4 y la afinó en `wireframes-metronomo-tarjeta.html`; se aplica a Prime:

- Una tarjeta en columna (máx. 440 px), la misma en la sección y en la ventana externa:
  tiempos → **la rueda del tempo** con − + y «BPM» debajo → TAP · arrancar · volumen → Compás →
  Figura → «Ajustes».
- **La rueda** (`RuedaTempo`): un cilindro de números (24° entre número y número, 205 px de
  radio). Arrastrar hacia arriba sube (9 px = 1 bpm); al soltar con fuerza sigue girando por
  inercia y se asienta en un entero. Rueda del ratón ±1 (Mayús ±10), flechas ±1, RePág/AvPág ±10,
  doble clic para escribir el número. Sólo el arrastre y la inercia cambian el tempo en vivo; lo
  demás (−, +, tap, entrenador) llega por `valor` y la rueda gira hasta él sin avisar, para no
  devolver el tempo hacia atrás. Pide los cuadros a su propia ventana.
- **Compás:** 3/4 · 4/4 · 6/8 · 7/8 y un «+» con 2/4, 5/4, 9/8, 12/8, uno a medida (− n + / 4·8) y
  la agrupación de los de 8. **Figura:** negra, corcheas, tresillo, semicorcheas, swing y
  contratiempo, y un «+» con las demás. Si se elige una del «+», el «+» la enseña encendida.
- **Ajustes:** una hoja que sube desde abajo con Sonido (timbre y mezcla acento · tiempo ·
  subdivisión), Práctica (cada interruptor enseña sus números sólo si está encendido) y Presets
  (lista, cargar, borrar, guardar el actual). Un punto lima en «Ajustes» avisa si hay práctica
  activa. Mientras suena, debajo de los mandos: compás y tiempo transcurrido.
- Fuera: la perilla y el número grande editable, las cajas de compás/figura/sonido/práctica y la
  pantalla de presets de la cabecera. El motor (`MotorMetronomo`, `useMetronomo`) no cambia.
- Comprobado: arrastre real (182 → 96 con inercia), rueda del ratón, teclado, los dos «+», la hoja,
  el motor (0,619 s a 97 bpm), la ventana externa en un iframe y el teléfono sin desbordes.

**Retoques del metrónomo y de las tríadas (mismo día).**

- **Ajustes del metrónomo:** «Cerrar» va centrado. Fuera las perillas Acento · Tiempo · Subdiv.
  (no se entendían) y los sonidos Cencerro y Guitarra (quedan Madera, Clic y Electrónico; un estilo
  guardado con uno de los quitados vuelve a Madera). En su lugar, en la pestaña Sonido, la
  **cuadrícula de acentos**: un bloque por tiempo con su figura dibujada y una barra por golpe
  (tresillo: 3, semicorcheas: 4…). La primera barra es el tiempo y cicla como su disco (Fuerte ·
  Normal · Suave · Silencio); las demás, normal → acento → silencio. El alto de la barra es lo fuerte
  que suena y el tiempo que suena se marca. Datos: `subEstados` (`{"tiempo-golpe": "acento" |
  "mudo"}`), que el motor respeta y que se vacía al cambiar de figura o de compás; va en los presets.
- **Tríadas de Escalas a la izquierda del diagrama** (desde 768 px): una columna de botones
  rectangulares (Todas, I … vii° y «Mandar…» con una fijada), con el mismo comportamiento de antes
  (pasar señala, clic fija, clic derecho o pulsación larga abre su menú). En el teléfono siguen en la
  tira de arriba. La mesa marca `k10-con-triadas` y `k10-con-grados` y el diagrama se estrecha lo
  justo para que quepan la columna, el mini-mástil y el círculo.

**La rueda del tempo, más precisa y con sonido (mismo día).** Carlos: «muy poco precisa; cuando
creo que lo dejé, pasa». Segunda versión de `RuedaTempo`:

- **Sin inercia:** al soltar se queda en el número que se ve en el centro.
- **Precisión según la velocidad:** despacio, 18 px por número; deprisa, hasta 4 px (gradual,
  como la aceleración del ratón). Probado: 60 px lentos = +3; 120 px rápidos = +30.
- **Margen:** el número sólo cambia al pasar el 75 % del paso y sólo vuelve si se retrocede otro
  tanto (una banda de medio paso, ~9 px despacio). Un temblor de ±4 px no lo mueve. Mientras
  tanto la rueda se asoma un poco (35 %) hacia el siguiente, sin cambiarlo.
- **Tic:** `MotorMetronomo.tic()`, un chasquido de 20 ms muy bajo (ruido por un paso-banda en
  3,4 kHz y un golpecito de 1,9 kHz), por el bus del metrónomo (lo baja su volumen). Suena en cada
  número que pasa por el centro cuando la mueve alguien (arrastre, rueda del ratón, flechas, −, +,
  TAP), no cuando la mueve el entrenador; como mucho uno cada 28 ms.

**La guitarra eléctrica, con distorsión (mismo día).** Sus muestras ya no van directas al bus
maestro: pasan por un ampli (`InstrumentSynth.distorsion()`), una cadena compartida que se monta
la primera vez: ganancia ×7 → paso-alto 110 Hz → saturación `tanh` (WaveShaper con sobremuestreo
4x) → realce de medios (+5 dB en 800 Hz) → «caja de altavoz» (paso-bajo 5 kHz) → salida ×0,24.
Al ser una sola cadena, un acorde se ensucia junto, como en un ampli de verdad. Medido con un
rasgueo: a 0,32 de salida la eléctrica daba 0,48 de RMS frente a 0,34 de la acústica; bajada a
0,24 queda a la par (≈0,36, calculado). Afecta a todo lo que suena con «Guitarra eléctrica»
(elegida o por «Según el instrumento» en 7 y 8 cuerdas); el bajo eléctrico sigue limpio.

**Cuarta vuelta de 0.9 (mismo día):**

- **Conmutador** (`Conmutador`, `ui-v09.css`) en vez de la palanca vertical: dos posiciones
  escritas sobre fondo de pantalla y una pastilla lima que se desliza hasta la elegida; con
  flechas del teclado. **Etiqueta → Números de traste:** horizontal, más grande, con **L** y **R**
  (y «Números de traste» debajo). **Ampli → Diapasón:** vertical, sin el título, **Madera**
  arriba y **Plano** abajo.
- **Ampli: Guardar, Vaciar y Fábrica vuelven** como botones redondos de pedal con su nombre
  debajo (`BotonPedal`), como las perillas. Los iconos de la vuelta anterior eran casi blancos
  sobre el crema del pedal y no se veían. Vaciar queda apagado si el canal está vacío.
- **Los grados, sintéticos** (antes «Leyenda de grados»): una bola del color con la **nota
  dentro**, a su lado el **número del grado** (b3, 5, b7…), debajo la **función** (Tónica, 3ª
  menor…). Cuatro por fila, sin la nota repetida a la derecha. La columna pasa de unos 380 px a
  ~125 px y ya no se estira hasta el alto de la mesa. La tira del móvil usa lo mismo (bola con la
  nota + número). El nombre largo sigue en el `title`.
  **Retocada el mismo día:** a Carlos le gustó más esta leyenda, pero en **columna** y más
  legible: una fila por grado (bola de 34 px con la nota, número a 16 px, función a 14 px en el
  color de texto, no atenuado) con una raya fina entre filas. Mide ~420 px con siete grados y,
  con una escala de doce, se desplaza dentro de su caja (máx. 580 px).
  **Sin los números** (b3, 5…) a petición de Carlos: queda la bola con la nota y la función; la tira del móvil igual.
- **Letras del diagrama: sólo sans-serif libres, guardadas en el proyecto.** `FONTS_LIST` pasa
  de Inter, Georgia, Courier, Times y Trebuchet a **Inter, Montserrat, Poppins, Space Grotesk,
  Oswald, Nunito, Josefin Sans y Barlow Condensed** (OFL), en `vendor/fonts/*.woff2` (10 archivos,
  251 KB, sólo el subconjunto latino) y declaradas en `ui-v09.css`. Antes Inter ni siquiera estaba
  incluida: se veía la que tuviera el equipo. La pantalla «Letra» del Ampli escribe el nombre en
  su propia letra. Si un estilo guardado trae una letra que ya no está en la lista (Georgia…), se
  enseña tal cual y no se cambia sola. Créditos y licencia en `vendor/fonts/LEEME.md`.
- **La exportación lleva la letra dentro.** PNG, SVG y SVG para Illustrator incrustan el
  `.woff2` de la elegida como `@font-face` en base64 (`incrustarFuente`), así el archivo se ve
  igual en cualquier equipo. Comprobado: el SVG con Montserrat pesa 53 KB y la lleva dentro. Sólo
  funciona servido por http(s); abriendo `index.html` con doble clic el navegador no deja leer los
  `.woff2` y se exporta como antes (con la letra del sistema).

**Comprobado en el navegador:** 100 bpm = 0,6 s exactos y acento en el 1; tresillo a 0,2 s;
galope en 0 y 0,75; tiempo silenciado sin golpe; 7/8 con sus acentos; tap a 500 ms = 120;
entrenador 200 → 210; compases mudos alternos; sigue sonando en Escalas; la ventana externa
(probada con un iframe) funciona y vuelve; teléfono sin desbordes. **Sin probar:** abrir la
ventana real, porque el navegador integrado del panel bloquea Picture-in-Picture y las
emergentes; hay que probarlo en Chrome o Edge.

## 0.11: Canción en cuatro pasos (2026-10-06 / 07)

Del wireframe `_trabajo/wireframes/wireframes-cancion-flujo-2.html`. Canción deja de ser una
columna de tarjetas y pasa a cuatro pasos en la base: **Estructura › Letra y hoja › Ritmo ›
Tocar**, con la biblioteca a la izquierda, la pedalera de la canción a la derecha y el transporte
centrado en la barra de arriba (el mismo en los cuatro pasos). Se hizo en `v11.html` en cinco
fases y tres vueltas de retoques; al aprobarla se copió sobre `index.html` (respaldo de la 0.10
en el scratchpad de esa sesión; la copia `v11.html` queda en `_trabajo/versiones-antiguas/`).
Estilos en `ui-v11.css`.

**Qué hace**

- **Estructura: la pista.** Regla de compases y pulsos, carril de Secciones (bloques de su color,
  del ancho de lo que duran con sus vueltas), de Acordes (con su diagrama si cabe) y de Letra.
  Zoom − / Toda / +. Las secciones se **reordenan arrastrando**; los acordes se **mueven
  arrastrando** (también a otra sección) y se **estiran o encogen por su borde** en pasos de ½
  pulso. Clic derecho en un acorde: duplicar, **partir en dos**, pulsos, mover, quitar. Panel de la
  sección elegida (nombre, vueltas, tempo propio, nota).
- **El imán** (junto a «+ Sección»). Encendido: al mover, encoger o quitar, lo de después se
  corre. Apagado: queda el **hueco, un compás de silencio** que se ve rayado y no suena; soltar un
  acorde encima lo llena.
- **Los acordes se ponen arrastrando** desde la biblioteca; un clic solo los hace sonar (con el
  dedo, tocar sí añade: el arrastre táctil choca con el scroll).
- **Letra y hoja: el papel es el editor.** Una página cada vez con su mando ▲ n ▼. Tocar una
  sección del papel la enmarca y abre un globo con su letra (`LyricEditor`). Un acorde soltado
  sobre una línea cae en la sílaba que marca la raya azul (`columnaEnHoja`). La capa de edición va
  marcada `data-no-exportar` y no viaja al archivo.
- **Ritmo.** La pista con los carriles Ritmo (uno por sección: neutro si hereda el de la canción,
  morado si lleva el suyo) y Rasgueo (casilla a casilla). Un ritmo soltado en el carril Ritmo es
  de esa **sección**; soltado sobre un **acorde**, solo de ese acorde (etiqueta naranja). Tocarlo en
  la biblioteca lo pone en toda la canción. ✎ hace una **copia editable** de un ritmo de fábrica
  («Mi pop»). El compositor (`StrumEditor`) va en línea, abajo.
- **Tocar: el atril.** El acorde de ahora en grande y el siguiente en pequeño; la letra con la
  sílaba que suena en lima (el acorde k de la sección ↔ el acorde k escrito en la letra; los
  silencios no cuentan); las partes sin letra salen como «Instrumental» con cuántos compases faltan
  para la letra; la cinta del rasgueo pasa hacia la línea AHORA. Tocar una sección del recorrido
  empieza desde ahí.
- **Transporte en la barra:** ⏮ ▶/⏹ ⟳, visor con tiempo y compás, Toda | Sección. Espacio =
  play/stop.
- **Pedalera de la canción:** Tonalidad, Tempo (bpm, compás, Tap), Ritmo, Etiqueta, **Looper**
  (repite la sección elegida N vueltas o sin fin y sigue) y **Ensayo** (empieza al X % y sube un
  Y % por vuelta).
- **Color (pedido de Carlos):** colores planos, sin bordes de color; en oscuro, grafito neutro en
  vez de la tinta cálida (solo en Canción y en las pedaleras); el lima solo como acento. Cada
  pedal de un color (Tonalidad azul, Tempo rojo, Ritmo y Escala morado, Etiqueta cian, Afinador
  azul, Looper naranja, Ensayo rosa, EQ y Ampli claros) **también en la pedalera del Taller**.
  Pantallas con letra pixelada **VT323** (enlazada a Google Fonts; sin conexión cae a la
  monoespaciada).
- **Diagrama horizontal en el Taller.** Botón lima pegado al borde de la pedalera: gira el
  diagrama 90° (cejuela a la izquierda, 6.ª cuerda abajo, textos derechos) y lo exportado sale
  igual. Se guarda en `kharo.v11.taller.horizontal`. Biblioteca y hojas siguen en vertical.

**Cómo está hecho**

- **Modelo (`song-core.js`):** un compás puede llevar su **ritmo propio** (`bars[].rhythmId`) o ser
  un **silencio** (`{ chordId: null, rest: true, beats }`); `normalizeSong` los conserva y
  `expandSong` usa el ritmo del compás antes que el de la sección. Las duraciones admiten ½ pulso.
- **Reproductor:** `playSong(soloSeccion, opciones)` arma un **plan** que crece vuelta a vuelta
  (`looper`, `ensayo`, `desde`); cada vuelta puede ir a otro tempo. El atril lo lee de
  `songPlaybackRef.current.plan` y anima la cinta con `requestAnimationFrame`.
- **Arrastre entre paneles:** `useArrastreKharo` (puntero, fantasma, `elementFromPoint` y destinos
  `data-soltar`). Sin DnD de HTML5.
- **Exportar** lee las páginas de la hoja del DOM: en los pasos sin hoja a la vista va una
  escondida (`.k11-hoja-oculta`).
- **Diagrama horizontal:** `escena.orientacion`; `DiagramaKharo` envuelve el dibujo en
  `<g data-dibujo transform="translate(-60, W+56) rotate(-90)">` y contragira cada texto sobre su
  centro. En vertical no añade nodos: **el SVG sale idéntico** (comprobado con SHA-256).
  `puntoDelLienzo` pasa a `getScreenCTM`, así los gestos funcionan girados.
- Estado de la canción en `kharo.v11.cancion` (paso, imán, Looper, Ensayo).

**Comprobado en el navegador** (con «Olvídala», `_trabajo/pruebas/olvidala-binomio.json`: la
progresión de acordesweb, la letra de relleno): reordenar, mover y estirar acordes con el ratón
real, con imán y sin él; soltar acordes y ritmos por sección y por acorde; la sílaba en la hoja;
Looper 2 vueltas y sigue; Ensayo 80 → 100 %; «desde aquí»; los gestos del diagrama horizontal
(punto, cejilla, al aire/apagada); exportar con todas las páginas; teléfono sin desbordes.
**Sin probar:** descargar de verdad el PNG del diagrama horizontal.

**Pendiente:** soltar un acorde *entre* dos con el imán apagado sigue corriendo lo de detrás (solo
los huecos se llenan sin mover nada). En la hoja de Prime anterior un silencio salía como «?».
Guardar VT323 en `vendor/fonts` para que funcione sin conexión.

### 0.11 · tercera vuelta (2026-10-07)

Arreglos que pidió Carlos después de probar la 0.11 ya en Prime. Se aplicaron directo a Prime;
la copia de antes queda solo en el scratchpad de esa sesión.

**Taller, diagrama en horizontal**
- **Menos aire y letras más grandes.** Al girar el diagrama, los 70 px de margen de cada lado
  quedaban enteros arriba y abajo. `medidasHorizontal(geo, numerosTraste, dotRadius)` los recorta:
  deja unos 44 px en el lado de los números de traste y unos 26 en el otro. La franja del título baja
  de 56 a 46. Como el SVG es más bajo, al ajustarse al alto se dibuja ~25 % más grande. Además, los
  números de traste (13 → 17) y la afinación (12 → 16) se escriben más grandes. La exportación lee
  `width/height` del propio SVG, así que no hubo que tocarla. **En vertical el SVG sale idéntico**
  (mismo SHA-256 antes y después).
- **El mini-mástil ya no cambia con los trastes.** `VentanaMastil` acepta `largo` (px). La mesa
  calcula lo que mediría el diagrama con 7 trastes a la escala con que se ve, mide el alto real del
  mini-mástil y lo publica como `--k11-lupa`. Con eso se resta al diagrama: con el número fijo de
  antes (194 px) se quedaba corto y pisaba Grados/Tríadas.
- **Tríadas a la izquierda también en horizontal.** El diagrama y el mini-mástil van en
  `.k11-columna` (en vertical es `display: contents`). La fila ya no se pone en columna.
- **Etiqueta:** en horizontal el conmutador es vertical y dice **Arriba / Abajo** (la derecha
  queda arriba al girar). El dato guardado es el mismo.

**Canción**
- **Imán:** solo el icono (`BotonIman`). Al dejar el ratón encima un segundo sale un globo propio
  (`.k11-con-globo` + `data-globo`, reutilizable), debajo del botón: arriba lo cortaba la pista.
- **Estirar con el imán apagado ya no salta.** La vista previa del estirado usa
  `cambiarDuracion(…, iman)`, la misma regla que al soltar, así que el silencio aparece mientras
  arrastras. `PistaCancion` recibe `iman`.
- **Se oye si el golpe va ↓ o ↑.** `Song.strokeForEvent(notas, evento)` (en `song-core.js`) da cada
  nota con su retraso y fuerza: el orden de siempre más un crescendo a lo largo del barrido, y hacia
  arriba nunca menos de 22 ms. Lo usan la canción completa y el ▶ del compositor. El ▶ ya no toca
  solo ruido: toca el primer acorde de la sección activa (o las cuerdas al aire) con notas cortas.
  × sigue siendo el chasquido. Escribir una casilla suena ese golpe (`onProbarGolpe`).
- **Arpegios.** El compositor tiene «Rasgueo | Arpegio». En Arpegio, la rejilla tiene una fila por
  nota del acorde: la aguda arriba y «Bajo» abajo, como en una tablatura. Clic = que suene esa nota
  en esa casilla (dos = pellizco); clic derecho = acento de la columna. Modelo: casilla
  `{ picks: [0, 2], accent }`, patrón `tipo: "arpegio"`. `gridToEvents` lo traduce a los mismos
  `{ at, pick }` de los patrones de fábrica, y `normalizeSong` lo conserva (`normalizarCelda`). ✎
  sobre «Balada (arpegio)» abre la copia como arpegio con sus notas. El vals, que mezcla bajo y
  rasgueo, sigue abriéndose como rasgueo.
- **«?» de ayuda en el pie de Canción.** El menú del Taller pasó a ser `MenuAyuda({ opciones })` y
  lo usan los dos. En Canción, «Atajos de teclado» abre un diálogo con los atajos de la pista y
  «Tutorial» dice que llega pronto.

**Comprobado en el navegador:** la huella del SVG vertical no cambió. En horizontal, con Escalas,
Tríadas y Grados a 1280–1440 px: tríadas a la izquierda, sin solapes (mini-mástil 722 px, fila de
abajo 737 px), mini-mástil de 787 px con 5, 6, 7 y 12 trastes. Arriba/Abajo mueve los números.
Estirar sin imán: la vista previa ya muestra el silencio. Arpegio: escribir, acentuar, guardar y
recargar, ▶ sin errores, ✎ de la balada. El menú de ayuda de Canción.
**Sin probar:** escuchar a oído la diferencia ↓/↑ (el panel del navegador no da sonido) y el
globo en un navegador de verdad (sí se comprobó por estilos calculados).

**Después, el mismo día:**
- Botones de tríadas más angostos (96 × 30 px, en `ui-v10.css`): la columna se salía de la cuadrícula.
- **Teléfono:** fuera las pestañas de texto de la cabecera (dos filas) y el dock de cuatro pedales.
  Abajo va `BarraMovilTaller`: las siete secciones con los iconos de la barra de escritorio, en
  una franja, con el nombre chiquito y la activa en su color. La Pedalera se abre con un botón
  de icono en la cabecera, que se apretó (`.k12-cabecera`) para que quepan logo, Metrónomo,
  Biblioteca, Guardar, modo y Pedalera en 375 px. La pista del lienzo («Arrastra entre cuerdas…»)
  no se muestra en el teléfono (`.k12-pista`).
- **Teléfono, diagrama horizontal:** el mini-mástil iba al lado y sacaba el diagrama de la
  pantalla. Ahora `.k11-columna` es columna también bajo 768 px: el diagrama a todo lo ancho
  (alto según su proporción) y el mini-mástil debajo, a todo lo ancho.
- **Teléfono, grados:** la tira «2ª mayor · 3ª mayor…» pasa a un botón «Grados ▾» con la lista
  (`.k12-grados`). Entre 768 y 1279 px sigue la tira.
- **Teléfono, tríadas:** sin «Elige tríada» ni «Todas»; solo las siete y «Mandar…». Tocar la
  tríada fijada la suelta (vuelven a verse todas).
- **Teléfono, botón de girar:** el flotante tapaba deshacer y Vaciar. Bajo 768 px se esconde y
  va uno redondo lima, solo icono, en la fila de deshacer (`.k11-girar-movil`).
- **El giro, animado:** al cambiar de orientación, el diagrama entra girado un cuarto de vuelta y
  algo encogido y se asienta (520 ms, Web Animations sobre `.k-lienzo`; no toca el SVG, así que no
  viaja al exportar). Con movimiento reducido no se anima.

## 0.12: el teléfono acostado (2026-10-07)

**El problema.** Al girar el teléfono «todo se bugueaba». Todos los cortes miraban solo el ancho:
acostado, el teléfono tiene ancho de tableta (o de móvil) y apenas 360–430 px de alto, y la
carcasa de la app, que se encaja a la pantalla sin scroll, lo aplastaba todo. En 667 × 375 el
diagrama del Taller medía 0 px de alto; en Canción la zona de trabajo se quedaba en 107 px; en la
portada el pie de créditos tapaba media pantalla.

**El arreglo.** `ui-v12.css` (enlazado en `index.html`; hay que subirlo), todo dentro de
`@media (orientation: landscape) and (max-height: 500px)`. El escritorio y el teléfono en
vertical no cumplen la consulta y no cambian.
- **Cabecera fina** (57 px) y fuera el pie (`.k12-pie`) y la pista del lienzo.
- **El raíl de iconos a la izquierda** también bajo 768 px, en vez de la barra de abajo
  (`BarraMovilTaller`). Iconos de 34 px, con scroll si no caben; sin la barrita del nombre.
  Metrónomo y Biblioteca de la cabecera se esconden (`.k12-solo-vertical`): ya van en el raíl.
- **La mesa del Taller, acostada:** deshacer, rehacer, girar y Vaciar (solo icono) van en columna a
  la izquierda de la mesa. En vertical, el mini-mástil de pie a la derecha (`.k12-lupa-lado`, el de
  tableta) en vez del acostado de abajo (`.k12-lupa-abajo`). En horizontal, el mini-mástil sigue
  debajo. El diagrama se mide con `100dvh` bajo 768 px y con `100cqh` del hueco desde 768 px
  (como en escritorio). Si algo no cabe, la vista hace scroll en vez de aplastar.
- **Canción:** `.k11-barra` pasa a `display: contents` y sus piezas caen en la rejilla de `.k11`:
  arriba, título y botones en una fila; abajo, los pasos (solo el activo con nombre) y el
  transporte al lado. La zona de trabajo pasa de 107 a 216 px en 667 × 375.
- **Muesca del iPhone:** relleno `env(safe-area-inset-left/right)` en `#root`.

**Comprobado** (medidas con JS; el panel del navegador estaba minimizado y no pintaba, así que las
animaciones de giro se quedaban congeladas y hubo que darlas por acabadas) en 667 × 375, 844 × 390
y 932 × 430: diagrama entero sin scroll en vertical y en horizontal, pedalera con scroll propio,
los cuatro pasos de Canción con su zona. En 390 × 844 (vertical) todo sigue igual.

**Sin probar:** en un teléfono de verdad (barra del navegador que aparece y desaparece, muesca).

## 0.13: el drone (2026-10-13)

**Para qué.** Practicar encima de un acorde que no se acaba: arpegios de Re mayor sobre un Re mayor
sostenido, por ejemplo. Sección propia del Taller, con su botón verde menta (`#3DBE8B`) **encima del
Metrónomo** en la barra (y en la cabecera del teléfono). Suena hasta que lo apagas, aunque cambies
de sección.

**El sonido.** Un solo timbre, a pedido de Carlos (referencia: «GHOULBOX: FM-1 Dungeon Synth»):
un pad grave de síntesis FM, sin archivos. Por nota: portadora seno con moduladora 1:1 (índice
~1,1 que mueve un LFO lentísimo distinto en cada voz: respira sin trémolo), un armónico FM 2:1
tenue y dos sierras desafinadas ±7 cents por debajo; la raíz lleva además un seno una octava
abajo. Cadena: paso-bajo (Brillo) que también respira, chorus lento, reverb por convolución con
una cola de 5,5 s generada (Espacio), compresor suave y volumen. Voicing grave y abierto
(`notasDrone`): raíz en la octava 2, las quintas encima, terceras y séptimas una octava más
arriba; «Medio» sube todo una octava. Al cambiar de acorde sonando no se corta: las notas comunes
se quedan y cada voz que sobra se desliza 1,5 s a la nota nueva más cercana.

**El código.** Bloque `app-source-drone` (entre el del metrónomo y el del estudio), calcado del
metrónomo: `MotorDrone` (AudioContext propio, en `window.__kharoDrone`), `useDrone` (en App,
guardado en `kharo.drone.v1`) y `<Drone>`. `acordeParaElDrone()` en App da lo que hay en el
Taller: en Acordes el acorde reconocido, en Escalas la tríada de la tónica, en Arpegios el
arpegio. Estilos en `ui-v13.css` (enlazado en `index.html`; hay que subirlo).

**La interfaz** (tres vueltas con Carlos). La tarjeta y los botones del metrónomo, con el círculo
de las doce notas (Do arriba, colores de pantalla LCD: raíz lima llena, notas del acorde con aro
lima, que respiran al sonar) y el play al centro. Debajo: el nombre, TALLER (en el sitio de TAP)
y volumen; Acorde (Nota · 5.ª · Mayor · menor + «+» con sus2, sus4, 7, maj7, m7, m7♭5) y
Registro con el rótulo centrado encima; «Ajustes» abre la hoja con Brillo y Espacio. Teclado:
Espacio suena/para, flechas mueven la nota. Se probó una rueda de notas como la del tempo y Carlos
prefirió el círculo.

**«Sonando», una tarjeta por cosa.** `Reproduciendo` pasó de una cajita con «Pausar» y «Parar
todo» a una pila (`.k13-sonando-pila`) con una tarjeta por cosa, cada una con su pausa y su stop.
El drone y el metrónomo salen siempre y se pausan cada uno suspendiendo su propio reloj; canción,
ejercicio, tablatura y rasgueo comparten el del reproductor.

**Sin probar:** el timbre en parlantes con graves de verdad (se ajustó de oído teórico; el nivel
de pico ronda 0,35).

## Prime pasa a la 0.17 (2026-11-07)

Carlos aprobó la v17 y pidió subirla: `v17.html` se copió sobre `index.html` (respaldo de la 0.13
en el scratchpad de esa sesión; copias de `v14.html`, `v16.html` y `v17.html` en
`_trabajo/versiones-antiguas/`). Con ella entran en Prime la 0.14, la 0.16 y la 0.17, que se
describen abajo. La 0.15 (la Tienda) **no** entra: salió de la 0.13 por otro camino y sigue como
propuesta en `v15.html`. Prime ya no carga `tab-core.js` ni `ui-v16.css`: se quitaron del repo,
pero siguen en la carpeta local porque los usan la v15 y la v16.

## 0.14: sin Tablaturas, el drone sin clipeo y la Escucha (2026-10-16 / 2026-11-06)

**Tablaturas fuera** (Carlos: «quitar y borrar todo»): sin bloque `app-source-tab` ni `tab-core.js`;
al arrancar se borra `kharo.tabs.v1`.

**Drone sin clipeo:** limitador y saturación suave (tanh, muro en 0,9), `latencyHint: "playback"`,
paso-alto a 70 Hz, cola de 2,5 s y, en pantallas táctiles (`DRONE_LIGERO`), sin sub-octava.

**Escucha** (`app-source-escucha`, botón naranja encima del Drone, estilos en `ui-v14.css`): oye la
guitarra por el micrófono o la interfaz y la pinta en el mástil. Captura con AudioWorklet, YIN para
la nota suelta, espectro por suma de armónicos para los acordes (votado en 10 cuadros),
«Enséñale tu guitarra» (huella por cuerda, `kharo.escucha.huella.v1`), motor «Preciso» con Basic
Pitch (`vendor/basic-pitch/`), afinador cromático o por instrumento, panel de Diagnóstico y todo en
una pantalla con pedalera (Entrada, Afinador, Tu guitarra, Motor, Vista, Monitor).

**Drops** (`app-source-drops`, raíl azul tras Arpegios, `kharo.drops.v1`): cerrado, drop 2, drop 3 y
drop 2 y 4 sobre sus juegos de cuerdas, 10 calidades, filtros de inversión y juego, vista «Juntos» o
«Por juego», Oír y SVG/PNG.

## 0.16: Banda, bases para improvisar (2026-11-07)

Sección del Taller (botón frambuesa del raíl) que toca una base para improvisar encima. No es para
hacer canciones: eliges progresión, estilo y formación, y suena.

- **Núcleo puro** `banda-core.js` (`window.BandaCore`): 21 progresiones en grados agrupadas por
  familia, 9 estilos (rejillas de batería, swing, comping del piano, rasgueo, figuras), formaciones,
  `arreglar()` (eventos de cada instrumento) y `caminos()` (la ayuda: simple, pentatónica, notas del
  acorde, modal).
- **Motor** `MotorBanda`: AudioContext propio, reloj en un Worker de 25 ms, muestras de piano
  (`vendor/sonidos/piano/`, CC BY 3.0) y de batería (`vendor/sonidos/bateria/`, Karoryfer CC0),
  guitarra y bajo del banco que ya había. Los cambios entran en el compás siguiente.
- **Interfaz**: mesa = atril, donde cada acorde mide lo que dura; pedalera con Progresión, Estilo,
  Tempo, Acompañamiento (formación y mudo por instrumento) y Transporte; clic derecho en cada
  pantalla para ver todas las opciones. Ayuda «En la hoja»: «¿Cómo improviso?» pone bajo cada
  acorde las notas del camino elegido y un globo por acorde. Estado en `kharo.banda.v1`.
- **Teléfono**: atril de 8 pulsos por línea, transporte pegado abajo; acostado, la pedalera es hoja
  lateral; el globo va por portal al `<body>`.

Lo visual de la 0.16 se rehízo en la 0.17 para que fuera parte del sistema.

## 0.17: el Taller como lugar de estudio (2026-11-07, en Prime)

`ui-v17.css` + `teoria-core.js`, sobre la v16. Aprobada y copiada a `index.html` el mismo día.

**1 · Canción fuera del Taller, sin borrarla.** `const CANCION_VISIBLE = false;` al principio del
bloque core apaga cada entrada: raíl y barra del teléfono, ficha de la portada, tipo «Canciones» de la
Biblioteca, «Nuevo › Canción», «También en una canción» al guardar un acorde, el «Ver en Canción» del
aviso, y la vista (`setAppView("song")` acaba en el Taller). `song-core.js` sigue: lo usan Ejercicios
y la Biblioteca. Copia del bloque y de `ui-v11.css` en `_trabajo/aparte/cancion/` con su LEEME. Volverá
en una sección de creación desde la landing.

**2 · Banda dentro del sistema.** Fuera: la capa de tokens propia, el frambuesa por todas partes, el
menú verde en VT323 (`MenuBanda`), el globo blanco, las fichas de colores propias y el mástil propio
(`MastilBanda`). Ahora: superficies del Taller, botón de ayuda `k-btn`, caminos en `k-tabs`, globo
`k-panel`, LED `k6-led`, visor con `--k6-lcd*`, y el clic derecho con el **menú compartido** ampliado
(`op.grupo`, `op.sub`, `op.activo`, `ancho`, alto máximo con scroll). `ui-v17.css` sustituye a
`ui-v16.css` en la v17 y no tiene ningún color suelto.

**3 · El mismo diagrama.** La ayuda, el globo y el ensayo dibujan con `DiagramaKharo` en horizontal y
la escena de Escalas (`escenaDeEscalaBanda`: mapa «escala» o «arpegio», grados desde la raíz de la
escala, al aire solo si se ve el traste 1). Las notas que no son del acorde de ahora van con
`OPACIDAD_FUERA_DE_TRIADA`, el recurso que el Taller ya usa con las tríadas. La ventana se mueve con
`VentanaMastil`. Las fichas de nota del atril son el mismo punto: color de grado y `dotTextColor`.

**4 · La biblioteca de teoría** (`teoria-core.js`, `window.TeoriaKharo`): los doce intervalos (razón
en la serie armónica, consonancia, papel), las escalas y modos (pasos, escala madre, nota
característica, sonido, acordes, usos), un glosario, la función armónica de cada acorde y
`notaSobreAcorde(pc, acorde)` con la regla de acorde-escala:
- nota del acorde → «Nota del acorde»;
- en la dominante (3ª mayor + 7ª menor): 4 y 7ª mayor → «Con cuidado»; ♭9, ♯9, ♭13 → «Tensión
  alterada»; 9, ♯11, 13 → «Tensión»;
- en los demás: medio tono sobre una nota del acorde → «Con cuidado»; un tono sobre una → «Tensión»;
- en una tríada, las dos 7ª se pueden añadir como color; lo demás → «Fuera» (de paso).
`banda-core.js` la consulta: si la nota de color de un modo roza con el acorde (la ♭6 del eólico, la ♭2
del frigio), la línea corta ya no la pide «en pulso fuerte», sino de paso.

**5 · «Entender más».** El título «¿Cómo improviso?» y su línea corta siguen igual. «Entender más»
(junto a la línea y en el globo de cada acorde) abre en un `Dialogo` el ensayo de
`TeoriaKharo.ensayo()`, en cinco partes: qué está sonando (funciones, tritono, préstamos), por qué
funciona el camino, nota por nota sobre cada acorde (diagrama + tabla), cómo pasar de un acorde al
siguiente (notas guía) y para ir más lejos. Abierto desde un acorde, empieza en ese acorde. Los «tres
pasos» del globo de la 0.16 se quitaron: el ensayo los cubre.

**Comprobado:** pruebas en node de `teoria-core.js` (las 12 notas sobre cada calidad en los 12 tonos,
casos de libro, 1008 ensayos, sin contradicciones con la línea corta: 0 fallos) y de `banda-core.js`
(40 824 arreglos, 0 fallos). En el navegador: sin errores; Canción no sale en raíl, portada ni
Biblioteca; Ejercicios abre; el SHA del `#chord-diagram-svg` en Acordes y en Escalas es el mismo en la
v16 y en la v17.

**Fuentes consultadas para la teoría** (para contrastar términos; los textos son propios):
reglas de notas a evitar y tensiones disponibles —
[Avoid Notes, Tension Notes and Extended Chords](https://simplifyingtheory.com/?p=526),
[Available Tensions (The Jazz Piano Site)](https://thejazzpianosite.com/?p=325),
[Extensions & Avoid Notes](https://harmonious.nfshost.com/p/05/Extensions-Avoid-Notes);
tritono y resolución de la dominante —
[Las tríadas dentro de la tonalidad (Toby Rush)](https://www.tobyrush.com/theorypages/es/pdf/0115lastriadastentrodelatonalidad.pdf),
[Tritone substitution and secondary dominants (Audiofanzine)](https://en.audiofanzine.com/music-theory/editorial/articles/tritone-substitution-and-secondary-dominants.html).

### Lo que se desvía del sistema en otras secciones (para la próxima ronda)

- **Escucha (0.14, `ui-v14.css`)**: 32 colores sueltos; sobre todo el naranja de la sección
  (`#FF9440`, 15 veces) usado dentro de la vista, y grises y azules propios en el panel de diagnóstico
  y el medidor (`#0E1014`, `#8E97A8`, `#EAF0FF`, `#FF8A8A`…). Debería quedar el naranja solo en el raíl
  y el resto pasar a tokens.
- **Drops (0.14)**: 6 colores sueltos en el bloque (los `COLORES_DROP` de juegos e inversiones). Hay que
  decidir si salen de los colores de grado del estilo vivo o de una paleta de datos del sistema.
- **Drone (0.13, `ui-v13.css`)**: 1 color suelto (`#3DBE8B`, el verde de la sección) fuera del raíl.
- Las tres usan `DiagramaKharo` y las piezas de la pedalera: lo que se desvía es el color, no los
  componentes.

## 0.18: Drops en mapa y la biblioteca de ejercicios (2026-11-10, propuesta)

`v18.html` (copia de Prime 0.17) + `ui-v18.css` + `ejercicios-core.js` (`window.EjerciciosKharo`).
**No está en Prime**: al aprobarla, copiar `v18.html` sobre `index.html` y subir los dos archivos nuevos.

Viene de cuatro rondas de prototipos en `_trabajo/wireframes/` (`wireframes-drops-comparar.html`,
`-comparar-2.html`, `wireframes-drops-banda.html`, `wireframes-drops-panorama.html`). Lo que pedía Carlos
al final: «un panorama de los drops sin saturar», y ejercicios con la banda en una biblioteca.

**1 · Drops: la vista «Mapa» (ahora la de por defecto).** Regla: el panorama enseña TODO en calma; el
mástil enseña SOLO lo elegido.
- El mástil (`DiagramaKharo` horizontal) dibuja una sola forma; al pasar el ratón por otra, la enseña
  tenue (opacidad 0,35) encima.
- Debajo, el mapa: una franja por juego de cuerdas de cada drop (cerrado, 2, 3, 2 y 4); cada forma es una
  pastilla en los trastes que ocupa, del color de su inversión (`COLORES_DROP`), repartidas en carriles
  para que nunca se monten. Clic = elegir y oír; también con teclado (Tab + Intro).
- **Mismo eje que el mástil**: se usa la geometría de `DiagramaKharo` (`computeDiagramGeometry` con el
  mismo `numFrets` y `dotRadius`) y la fórmula del horizontal: x = y del dibujo vertical − `H_CORTE`;
  el `viewBox` del mapa mide `geo.height − H_CORTE`, igual que el del mástil. Mástil y mapa van en la
  misma columna, así que la pastilla cae justo bajo sus trastes con cualquier afinación y largo.
- El grupo del drop elegido en el pedal Drop va a opacidad plena; los demás, al 62 %. Elegir una pastilla
  de otro grupo cambia el pedal. El filtro de inversión atenúa las que no pasan.
- **Pedal Progresión** (naranja): «Un acorde» o una progresión de la banda (ii–V–I, ii–V–i menor,
  I–vi–ii–V, blues de jazz, bossa, balada). Con progresión, la perilla pasa a ser el «Tono», la pantalla
  del Acorde recorre sus acordes y salen pestañas con los acordes encima del mástil. Al cambiar de acorde,
  un **punto lima** marca la forma a la que se llega moviendo menos las voces desde la elegida en el
  anterior, y queda elegida sola (`selMapa`, por acorde, no se guarda). El subtítulo dice cuántos
  semitonos se movieron.
- «Juntos» y «Por juego» siguen como estaban. El pedal Vista es ancho.
- `kharo.drops.v1` gana `prog`; `vista` acepta `"mapa"`.

**1 bis · Drops: el modo «Varios»** (pedido de Carlos el mismo día, tras ver el Mapa). El pedal Vista
tiene ahora cuatro modos: **Juntos · Varios · Juegos · Mapa**, y la vista por defecto vuelve a ser
Juntos. «Varios» apila mástiles como el de Juntos, cada uno con su acorde, su drop y sus filtros:
- La pedalera es la misma y **edita el mástil activo** (borde claro y «La pedalera edita este»). Tocar
  otro mástil lo vuelve activo. En el componente, `c` es la configuración común con la del activo
  encima, y `setC` manda los campos de `CAMPOS_VARIOS` (raíz, calidad, drop, inversión, juego) a ese
  mástil; las etiquetas y «Hasta el traste» son comunes.
- El **+** abajo en el centro añade otro (copia del activo, una cuarta más arriba), hasta 6; la ✕ de cada
  tarjeta lo quita. Color = inversión, como en el Mapa.
- El pedal Progresión no sale en Varios (cada mástil es un acorde suelto). Sin tira de fichas.
- Se guarda en `kharo.drops.v1` como `lista` y `activo`.

**2 · Ejercicios: la biblioteca.** La sección Ejercicios abre ahora con dos pestañas: **Biblioteca**
(nueva) y **Mis fichas** (el editor de fichas de siempre, intacto). La pestaña se guarda en
`kharo.ejercicios.pestana`.
- `ejercicios-core.js` es puro (como `banda-core.js`): el catálogo y los cálculos. Un ejercicio es
  DATOS (formato documentado al principio del archivo): `banda` (progresión de la biblioteca o propia,
  estilo, tempo, formación, tonos `fijo | cuartas | semitono | azar`) y `vista` (qué dibuja el mástil).
  El creador de ejercicios, cuando exista, solo tiene que escribir ese objeto.
- **Siete tipos de vista**: `voicing` (drop 2, drop 3, drop 2 y 4, cerrado o tríada en un juego de
  cuerdas, encadenadas con conducción de voces mínima —programación dinámica sobre todo el plan— o en
  la misma inversión), `arpegio`, `guias` (3ª y 7ª), `objetivo` (una nota: raíz, 3ª o 7ª), `escala`
  (fija o «una por acorde»; las del acorde resaltadas), `ritmo` (el rasgueo casilla a casilla) y `oido`
  (el acorde se esconde hasta su último pulso).
- **El plan**: los acordes de todas las tonalidades seguidas, en el formato de `BandaCore.resolver`, y
  `BandaCore.arreglar` los arregla de una vez. Así «las doce por cuartas» no se para entre tonos.
- **La banda** es un `MotorBanda` propio (`window.__kharoEjercicio`), no el de la sección Banda: no
  toca su configuración. Al darle ▶ a un ejercicio, la Banda se calla.
- **El reproductor**: atril de la pasada (cada acorde mide lo que dura, avance en lima), el mástil (o
  el rasgueo, o el acorde escondido), «Cómo se hace» y «Por qué» al lado, y el transporte: ▶ (espacio),
  visor, tempo ±4, **Subir el tempo** (sube `tempoMeta.paso` cada vez que se completa la progresión, hasta
  `tempoMeta.hasta`), tono (o «desde» en los de las doce, u «Otros tonos» en los de azar), **Ayuda
  siempre / Se apaga** (cada dos vueltas: todo → sin grados → solo el bajo → nada; «Ver» la trae) y
  Grados / Notas. El acorde que viene se ve tenue en las vistas de formas y de notas guía.
- **Progreso**: al parar después de al menos una vuelta entera se guardan las veces y el mejor tempo
  (`kharo.ejercicios.v1`); la tarjeta lo enseña.

**El catálogo (39 ejercicios, 7 familias).**
- *Drops (9)*: ii–V–I en drop 2 agudas · ii–V–I en las doce · drop 3 con el bajo en la sexta · una
  inversión por todo el mástil · ii–V–i menor · drop 2 de memoria · turnaround en las doce · blues de
  jazz · drop 2 y 4 en bossa.
- *Tríadas (5)*: pop en tres cuerdas · cuerdas del medio en las doce · una tríada, tres sitios ·
  cadencia andaluza · pop en menor.
- *Arpegios (4)*: en el blues · ii–V–I en una zona · tríadas arpegiadas en la balada · turnaround en
  las doce.
- *Notas guía (4)*: apunta a la tercera · terceras y séptimas del ii–V–I · la séptima de cada acorde ·
  encuentra la raíz.
- *Escalas (6)*: pentatónica menor sobre el blues · escala de blues en el blues menor · dórico en funk ·
  mixolidio en rock · una escala por acorde · la escala mayor en las doce.
- *Ritmo (6)*: rasgueo pop · shuffle · skank de reggae · Charleston · bossa · semicorcheas de funk.
- *Oído (5)*: ¿I, IV o V? · ¿qué grado suena? · progresión en menor · el turnaround · ¿cuándo cambia el
  blues?

**Ideas para la siguiente tanda** (caben en el mismo formato o piden una vista nueva):
- Vistas nuevas: **CAGED** (las cinco formas de un acorde abierto por el mástil), **digitación de
  escala por posiciones** (3 notas por cuerda), **pregunta y respuesta** (la banda deja 2 compases de
  hueco cada 2), **«canta la nota»** (oído con el micrófono de Escucha).
- Técnica con la banda: púa alterna en semicorcheas con subida de tempo, legato (ligados) sobre un
  vamp, sweep de tríadas sobre el ii–V–I, double stops (sextas y terceras) en el soul.
- Oído: distinguir maj7 / 7 / m7 en un acorde suelto; reconocer el ♭VII y el iv prestados.
- Rutinas (encadenar ejercicios, la idea I de la tercera ronda) cuando haya creador.

**Comprobado:** en node, los 39 ejercicios arman su plan y su arreglo, y el mástil tiene algo que
enseñar en cada acorde con guitarra de 6 (0 fallos; script en el scratchpad de esa sesión). En el
navegador: sin errores (solo el aviso de Babel de siempre); el mapa pinta 37 formas de Cmaj7 alineadas
con los trastes; la progresión marca la más cercana; Juntos y Por juego siguen; Mis fichas abre el
editor; el motor programa los eventos (2.ª vuelta, 0 tarde); ritmo, escala y oído se dibujan; sin
desplazamiento horizontal a 375 px.
**Sin comprobar:** cómo suena con guitarra real y cascos; con el panel del navegador oculto el visor y el
atril se quedan quietos (usan `requestAnimationFrame`, como Banda), aunque la banda suena.

**Desvíos del sistema:** `ui-v18.css` usa el lima (`#ACEC00`) y la tinta (`#101114`) sueltos, y cada familia
trae su color plano en el catálogo (datos, como `COLORES_DROP`). Los ejercicios con `voicing` o zona
están pensados para guitarra de 6; en un bajo de 4 los de drops dicen que faltan cuerdas.

### 0.18 · El taller de ejercicios (skill `kharo-ejercicios`, 2026-11-10)

Para pedir ejercicios en cualquier chat («créame un ejercicio para…», «un lote para el objetivo…») hay
una skill de proyecto en `.claude/skills/kharo-ejercicios/`:
- `SKILL.md`: modo A (uno) y modo B (lote: escalera N1→N3, validar, crítico en un agente, corregir,
  insertar, probar en la versión de trabajo, documentar).
- `references/`: `formato.md` (lo que la app sabe dibujar y tocar, y las vistas pendientes),
  `objetivos.md` (10 metas partidas en competencias y arquetipos), `pedagogia.md` (9 principios con
  fuentes), `rubrica.md` (20 puntos; entra con 15 y sin 0 en los tres básicos), `metas.json`.
- `scripts/validar.js`: carga los dos núcleos como el navegador y prueba cada ejercicio con guitarra de 6
  en todos sus tonos (ids, banda, que el mástil enseñe algo en CADA acorde, textos, gemelos).
  `node .claude/skills/kharo-ejercicios/scripts/validar.js [lote.json] [--resumen]`.
- Lotes de trabajo en `_trabajo/ejercicios/`.

**Formato:** dos campos nuevos. `logro` («Lo tienes cuando…», el criterio para darlo por hecho; la v18 lo
enseña bajo «Por qué») y `metas` (a qué objetivos sirve). Los 47 ejercicios los tienen: los 39 de antes
se completaron después (lista en `_trabajo/ejercicios/2026-11-10-logros-antiguos.json`), y el validador
comprueba que el tempo que pide cada logro esté entre el de partida y el tope de «Subir el tempo».
El `objetivo` va en infinitivo, como el resto del catálogo. `objetivo` acepta ya `grado: 5`
(`EjerciciosKharo.nombreGrado`). Reparto por metas: control melódico 19, vocabulario de estilo 13,
acompañamiento 12, mapa del mástil 12, conducción de voces 9, las doce 7, oído 7, ritmo 6, sin mirar 2,
técnica 1.

**Primer lote: control melódico (8, todos con `logro` y `metas`).** La 3ª en la progresión del pop (N1) ·
canta la tercera, luego tócala, sobre I–IV–iii–vi propio (N1) · línea de notas guía en la bossa (N2) ·
un motivo por el turnaround (N2) · arpegios sin parar en el Rhythm changes (N3) · la tercera de memoria
en el blues de jazz, ayuda que se apaga (N3) · notas guía del ii–V menor en las doce (N3) · pregunta y
respuesta en el blues, ayuda que se apaga (N3). Catálogo: 47.
El validador cazó dos errores musicales antes de entrar (el i m6 no tiene 7ª; la balada lleva un V7sus4
sin 3ª) y el crítico cinco más (el ♯iv°7 del blues de jazz, la 7ª del V que baja un tono en menor…) y
dos gemelos del catálogo, que se quitaron o rehicieron.

**Comprobado:** 47 ejercicios, 0 errores en el validador; en el navegador la tarjeta nueva sale en Notas
guía, el mástil enseña la 3ª de Cmaj7–Fmaj7–Em7–Am7 y «Lo tienes cuando» aparece. **Sin comprobar:**
cómo suena cada uno con la guitarra.

## 0.19: Oído, entrenamiento auditivo por grados (2026-11-14, en Prime)

Pedido de Carlos: llevar a Kharo el prototipo «Oído por grados» (artifact de claude.ai) con la piel
de Kharo, como una parte del sitio **al lado del Taller**, y subirlo directo a Prime. Se aplicó sobre
la Prime 0.17 (la 0.18 sigue aparte, sin aprobar: al aprobarla hay que llevarle estos cambios).

**Dónde está.** `NavSitio` lleva «Taller · Oído · Foro · Tienda»; la portada, dos botones bajo el
texto del héroe: «Abrir el Taller» y «Entrenar el oído» (lima, `.kp-entradas`). `"oido"` está en
`VISTAS_SITIO`, así que la cabecera enseña la navegación del sitio y no el raíl del Taller.

**Cómo está hecho.** `oido-core.js` (script normal, `window.OidoKharo.montar(nodo, { colores })`)
lleva toda la lógica del prototipo: generador de melodías con forma (motivo, secuencia, inversión,
semicadencia) y contorno, progresiones por plantillas + Markov, «Mis errores» (series de 10 con los
grados más flojos), dictado de Acordes, Cantar con micrófono (autocorrelación, sostener 700 ms) o
autoevaluación, pianito de dos octavas (1–8 y Shift + 1–8), estadísticas por grado y confusiones. El
componente `<Oido>` (bloque core) sólo le da un nodo y lo desmonta al salir (para el sonido, apaga el
micro, quita las teclas y suspende su AudioContext). Estilos en `ui-v19.css`, todo bajo `.ko-*`.

**La piel.** La mesa es una hoja; los ajustes, una pedalera de colores planos (`k11-pedalera`
+ `k6-pedal`): Nivel amarillo, Tono azul, Frase morado, Sonido naranja, Ayuda cian y «Tu oído»
claro con pantalla de números en VT323 y un **EQ de grados** (una banda por grado). Los conmutadores
son de cristal oscuro, el visor de estado es una pantalla, los errores llevan el sticker de la
portada («ERA 5») y el lima es sólo acento (lo que suena, el acierto, el botón de entrada).
**Los colores de los grados son los del músico** (`style.intervalColors`): el 5 del Oído es el azul
del 5 en el mástil; la tinta de cada uno se elige por contraste (`OidoKharo.tintaPara`). En oscuro,
grafito neutro, como la pedalera de Canción.

**Sonido.** Sin CDN: piano (`vendor/sonidos/piano`), guitarra de nailon y bajo eléctrico, los mismos
juegos del Taller. Sin http no se pueden leer y suena el sintetizador del prototipo. Se quitó la
flauta (no hay muestras locales).

**Guardado.** `kharo.oido.cfg`, `.stats`, `.stats-ch`, `.cantar`, `.tipo`. No se cruzan con las
claves del prototipo (`opg-*`): el historial del artifact no se importa.

**Atajos** (sólo con la vista abierta y sin diálogo encima): 1–7 grado, espacio escuchar/parar,
Intro comprobar/nueva, ←/→ moverse, Retroceso borrar; con el pianito abierto, 1–8 y Shift + 1–8.

Pendiente: probar Cantar con micrófono real en Chrome/Edge (en el panel no hay micro).

## 0.20: Ejercicios, pulidos (2026-11-16; en Prime desde el 2026-11-25)

Pedido de Carlos: validar la sección de Ejercicios y pulirla en una versión nueva.

**Archivos.** `v20.html` = la v18 unida con Prime 0.19 (lleva Oído), más `ui-v20.css`. `ejercicios-core.js` es compartido con la v18 (copia del de la 0.18 en `_trabajo/versiones-antiguas/ejercicios-core-0.18.js`). Prime no se tocó. Al aprobar: copiar `v20.html` sobre `index.html` y subir `ejercicios-core.js`, `ui-v18.css` y `ui-v20.css`.

**La biblioteca**
- Se ordena **por objetivo** (por defecto) o por familia; se recuerda en `kharo.ejercicios.orden`. Por objetivo, cada sección es una meta con su barra de escalones; al elegir una meta, la ruta sale numerada y partida en Básico / Medio / Avanzado.
- Arriba, «Empieza por aquí» (cuatro básicos, uno de cada cosa) o, si ya hay progreso, «Sigue por aquí»: lo último sin lograr, el siguiente escalón y uno a medias.
- Buscar (título, objetivo, familia, estilo, progresión) y «Solo pendientes».
- Cada tarjeta dice su estado: nueva, tocada (veces y mejor tempo) o lograda (lima).

**El reproductor**
- «Lo tienes cuando» es un bloque del color de la familia con el botón «Lo tengo». Logrado, pasa a lima y ofrece «El siguiente escalón» y «Quitar la marca».
- ‹ n de N › recorre la ruta de la meta por la que se entró.
- Con la ayuda que se apaga se ven los cuatro escalones (Todo · Sin grados · Solo el bajo · Nada) y cuánto falta.
- ↑/↓ cambian el tempo de 4 en 4.
- En oscuro, grafito neutro como Canción (sin café).
- Progreso en `kharo.ejercicios.v1`: `{ veces, mejor, ultima, logrado }`, compatible con el de la 0.18.

**Núcleo.** `EjerciciosKharo.METAS`, `ruta(meta, soloPrincipal)`, `siguiente(ej, logrado, meta)`, `INICIO`, `metaPrincipal`.

**El catálogo (validado: 52 · 0 errores · 0 avisos)**
- Todos los `objetivo` en infinitivo.
- Fuera las afirmaciones sin respaldo: João Gilberto, big band, «el más usado», «la mitad del jazz», «media biblioteca».
- Escalas: sin «arriba y abajo» como paso; logros que se comprueban (en si sobre el Sol7 en dórico; sol♯/fa♯ en mixolidio; tres preguntas y tres respuestas, no seis).
- Ritmo: el reggae explica que la mano va en negras (el patrón pinta «arriba» en el pulso); la bossa aclara que el pulgar no está pintado y baja a 80; el funk escucha la caja en sus huecos.
- Oído: `porTono: 2` en los de tonos al azar, para que el V resuelva en su I y la segunda vuelta sirva para tocar. Los logros piden tocar o cantar raíces, que no se aciertan recordando el orden. «¿Qué grado suena?» pasa a «¿Dónde está el menor?». «¿Cuándo cambia el blues?» queda en La fijo.
- Drops: drops-menor ya no promete la ♭9 (la forma no la dibuja). guias-raices va a trastes 4–8 para tener más de una raíz por acorde.
- Cinco nuevos que cierran huecos:
  - `esc-mayor-zona` (N1): la escala mayor en Do antes de las doce.
  - `ritmo-cuatro` (N1): cuatro por compás.
  - `ritmo-apagado` (N2): el puente entre el rasgueo pop y el funk.
  - `oido-andaluza` (N2): menor con V mayor.
  - `triadas-memoria` (N3): primer N3 de Tríadas, con la ayuda que se apaga.

**Pendiente**
- La vista de escala rotula el ♯4 como «b5» (tabla `GRADOS`).
- En Oído el orden de los acordes es fijo; barajarlos sería una ampliación.
- Ritmo y Oído siguen sin N3.
- No se revisó el modo claro de la sección con detalle.
- Falta la prueba con guitarra.

## 0.21: el drone con rodillo y Josefin en los textos (2026-11-25, en Prime)

**Prime y GitHub (2026-11-25).** Carlos pidió subir la 0.21 junto con la 0.20 (Ejercicios). `v20.html` se unió a la Prime 0.21 a tres bandas, con la 0.19 como base. Solo hubo un conflicto, en los enlaces de las hojas de estilo, y se cargan `ui-v20.css` y luego `ui-v21.css`. `v20.html` pasó a `_trabajo/versiones-antiguas/`. Se subieron `index.html`, `theme.css`, `ui-v18.css`, `ui-v20.css`, `ui-v21.css`, `ejercicios-core.js` y esta documentación.

Pedido de Carlos: llevar a Prime la opción 2 («El rodillo») de `_trabajo/wireframes/wireframes-drone-pantalla.html` y la letra de los textos del wireframe. Se aplicó sobre la Prime 0.19; la 0.18 y la 0.20 siguen aparte y, al aprobarlas, hay que llevarles estos cambios. No se subió a GitHub.

**La letra.** `--k-font-ui` (`theme.css`) pasa de Segoe UI a **Josefin Sans** (`vendor/fonts/JosefinSans-400-700.woff2`, precargada en el `<head>`). Es la letra que el sistema ya pedía para texto y rótulos. La obra no cambia: el diagrama tiene su propia letra (`fontFamily` del estilo), y tampoco cambian la ilustración de la guitarra ni la hoja de canción.

**El drone.** `<Drone>` (bloque `app-source-drone`) usa el armazón de Oído (`.k14 .k14--pedalera`). Todo cabe en la pantalla sin scroll.
- `<AnilloDrone>`: las doce notas fijas en un reloj cromático. Tocas una casilla y pasa a ser la raíz. Las notas del acorde llevan el color de su grado (`DEFAULT_INTERVAL_COLORS`) y se deslizan por el círculo cuando cambia el acorde. Los arcos cuentan los semitonos. La pegatina del centro suena o para, en lima mientras suena.
- `<RodilloDrone>`: la raíz enorme y debajo el rodillo de naturalezas (`ORDEN_RODILLO`: nota, 5.ª, sus2, sus4, mayor, menor, 7, m7, maj7, m7♭5, dim, aum), con rueda, arrastre, ↑↓ o toque. Un acorde que no está en la lista (del Taller o de la pedalera) muestra su cifrado dentro del marco lima.
- Debajo del anillo, una línea dice qué cambió: «3 → ♭3 (1 abajo)» o «La forma se desliza de Re a Mi».
- La pedalera tiene tres pedales. **Raíz** (rojo) es la perilla de las doce notas (`PerillaTonica`). **Acorde** (claro) tiene una perilla por nota: Quinta (SIN/5/♭5/♯5), Color (SIN/2/♭3/3/4) y Séptima (SIN/♭7/7). Cada valor va en una ficha del color de su grado, el mismo del anillo. **Sonido** (azul) tiene Registro, Brillo, Espacio y Volumen. La explicación de cada perilla sale como globo si dejas el ratón encima un segundo o la enfocas con el teclado (`AyudaAlPasar`, sobre `k9-rotulo-al-pasar`). Ya no están la hoja «Ajustes» ni el menú «+». En el teléfono, de pie o acostado, la pedalera es una hoja que sube.
- **Avanzado** es el pisador del pedal Acorde y se guarda en `config.avanzado`. Al pisarlo salen tres perillas más: Novena (9/♭9/♯9), Oncena (11/♯11) y Trecena (13/♭13). El rodillo suma 6, m6, add9, m add9, 9, m9, maj9, 7♭9, 7♯9, m11, maj7♯11, 13 y °7 (`ORDEN_RODILLO_AVANZADO`, tipos con `avanzado: true`). En modo normal, el rodillo termina con «¿Más acordes? Pisa Avanzado en la pedalera». Las extensiones se guardan como intervalos de 13 a 21 (`normalizarIntervaloDrone`) y suenan a su distancia real de la raíz. En el anillo toman el sitio de su nota. El nombre sigue la costumbre: con séptima, la extensión natural más alta le da el nombre (A7 + 9 = A9) y las alteradas van entre paréntesis («A13(♭9,♯11)»); sin séptima, add9. Al quitar Avanzado se quitan las extensiones.
- `TIPOS_DRONE` suma `dim` y `aum`. `sufijoDrone()` nombra lo que sale de la pedalera («7sus4», «m(maj7)», «sus4(sin 5)»). El motor y lo guardado en `kharo.drone.v1` no cambian.
- Teclado: Espacio suena o para, ← → mueven la raíz y ↑ ↓ mueven el rodillo (antes también movían la raíz).
- Estilos en `ui-v21.css`. Las clases `k13-*` del drone viejo siguen en `ui-v13.css`, pero ya no se usan.

**Tercera vuelta (mismo día).**
- El botón de la cabecera que oculta la pedalera es ahora solo el icono, sin la palabra «Pedalera», y está también en Drops, Banda, Escucha y Drone. En esas cuatro secciones usa su propio estado, `pedaleraSeccion` (`kharo.v21.pedalera`, encendido por defecto). Cuando está apagado, `.k2-cuerpo-app__vista` lleva `k21-sin-pedalera` y, a partir de 768 px, la mesa ocupa todo el ancho. En el teléfono, cada sección sigue abriendo su hoja.
- Todas las mesas usan el mismo marco: la hoja (`--k-surface`), un borde de 1 px (`--k-divider`) y 16 px de radio. El estudio deja el papel milimetrado (`.kp-milimetrado` sin `background-image`).
- En el drone ya no están el botón Taller ni el nombre junto al título. La casilla de la raíz va en lima con tinta encima, sin el rectángulo del foco. En la perilla Raíz, la nota elegida ya no sale en un cuadrado negro.

**Contradicciones que quedan:** los pedales de la app tienen sombra (`0 3px 0`) y la regla dice «sin sombras». El rojo de Raíz y el azul de Quinta ya los usan Tempo y Tonalidad.

