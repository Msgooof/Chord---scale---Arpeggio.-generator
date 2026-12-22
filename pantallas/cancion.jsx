        /* ==================================================================
         * LOS ACORDES DE CANCIÓN
         * ==================================================================
         * Aquí vivía `MiniFretboard`, un diagrama en miniatura con geometría
         * propia. Se parecía poco al del Taller, y eso es lo que Carlos pidió
         * cambiar (0.2, cuarta vuelta): ahora las tarjetas y el diccionario de
         * la hoja dibujan con `DiagramaKharo`, el mismo componente del
         * estudio, a partir de `escenaDeAcorde`.
         * ================================================================== */

        /* Respecto a qué se cuenta el grado de un acorde. `null` significa «no
         * se puede decir», y entonces el diagrama no escribe grados en vez de
         * inventárselos.
         *
         * La fundamental se saca reconociendo la digitación, que son sesenta
         * comparaciones de fórmula por acorde. Se guarda por `id` porque un
         * acorde de la biblioteca es inmutable salvo el nombre: sin la caché,
         * escribir la letra recalcularía la biblioteca entera en cada tecla. */
        const cacheDeFundamentales = new Map();

        function baseDeGradosDe(chord, song) {
            if (!song || song.chordLabels !== "grados") return null;

            if (song.degreeBasis === "tonalidad") {
                return Number.isInteger(song.keyRoot) ? song.keyRoot : null;
            }

            return fundamentalDe(chord);
        }

        // La fundamental de una digitación, reconociéndola (con caché).
        function fundamentalDe(chord) {
            if (cacheDeFundamentales.has(chord.id)) return cacheDeFundamentales.get(chord.id);
            const info = window.KharoTheory.identifyChordFromVoicing(chord);
            const base = info ? info.rootSemi : null;
            cacheDeFundamentales.set(chord.id, base);
            return base;
        }

        /* --- UN ACORDE DE CANCIÓN, DIBUJADO COMO EN EL TALLER (0.2) ---------
         * Se calcula al vuelo desde la digitación guardada, así que el modo
         * de la hoja (dedos, notas o grados) sigue mandando y no hay nada que
         * migrar. Los colores por grado son los del Taller:
         *
         *   dedos    puntos del color base con el número del dedo
         *   notas    el nombre de la nota, coloreado por su grado en el acorde
         *   grados   el grado respecto a `baseDeGrados`; si no se puede saber,
         *            se dibuja como dedos en vez de inventárselo */
        function escenaDeAcorde(chord, etiquetas, baseDeGrados) {
            const numStrings = getInstrument(chord.instrument).strings;
            const startingFret = chord.startingFret || 1;
            const dots = chord.dots || [];
            const barres = chord.barres || [];
            const trasteMasAlto = Math.max(
                dots.reduce((m, d) => Math.max(m, d.f || 0), 0),
                barres.reduce((m, b) => Math.max(m, b.fret || 0), 0)
            );
            const numFrets = Math.max(chord.numFrets || 4, trasteMasAlto);

            let modo = "diagram";
            let raiz = null;
            if (etiquetas === "notas") { modo = "note"; raiz = fundamentalDe(chord); }
            else if (etiquetas === "grados" && baseDeGrados !== null && baseDeGrados !== undefined) { modo = "degree"; raiz = baseDeGrados; }

            const tuning = chord.tuning;
            const stringStates = (chord.stringStates && chord.stringStates.length >= numStrings)
                ? chord.stringStates.slice(0, numStrings)
                : Array.from({ length: numStrings }, (_, i) => (chord.stringStates && chord.stringStates[i]) || "none");

            let alAire = alAireDeDigitacion({ stringStates, tuning, startingFret, modo, raiz });
            let acorde = acordeDeDigitacion({ dots, barres, tuning, startingFret, modo, raiz, dedos: modo === "diagram" });

            // Notas sin fundamental conocida: el nombre sí, el color de grado no.
            if (modo === "note" && raiz === null) {
                alAire = alAire.map(a => a.nota ? { ...a, nota: { ...a.nota, grado: null } } : a);
                acorde = {
                    cejillas: acorde.cejillas.map(c => ({ ...c, subnotas: c.subnotas.map(x => ({ ...x, grado: null })) })),
                    notas: acorde.notas.map(n => ({ ...n, grado: null }))
                };
            }

            return {
                v: 1,
                titulo: chord.name,
                numStrings, numFrets, startingFret,
                afinacion: tuning.slice(0, numStrings),
                numerosTraste: "left",
                alAire,
                envolventes: null,
                mapa: null,
                recorrido: null,
                acorde
            };
        }

        /* ==================================================================
         * BIBLIOTECA DE ACORDES
         * ==================================================================
         * Los acordes que el usuario ha guardado desde el mástil. Cada tarjeta
         * es una FOTO completa de la digitación, no un nombre: por eso la hoja
         * puede dibujarla y el reproductor sabe qué suena.
         * ================================================================== */
        function ChordLibrary({
            chords, onAdd, onRemove, onRename, onAudition, vacio, etiquetas, song, onSetHarmony,
            onBorrarTodo, songs, onMandarA, destino, onElegirDestino
        }) {
            const [armoniaAbierta, setArmoniaAbierta] = useState(null);

            /* Y al cambiar de tonalidad se cierra: un panel que existe para decir
             * que es un acorde prestado no significa nada cuando ya no hay de
             * donde prestarlo. La guarda de dentro evita el fallo; esto evita
             * ademas el panel vacio. */
            useEffect(() => { setArmoniaAbierta(null); }, [song.keyRoot, song.keyScale]);

            /* --- POR QUÉ NO SE VEÍAN TODOS ---------------------------------
             *
             * La biblioteca era UNA fila de tarjetas de 108 px con `.k-strip`, y
             * `.k-strip` esconde la barra de scroll a propósito. Con seis
             * acordes se veían seis; con veinte seguía habiendo una fila y nada
             * que dijera que continuaba. Y como al guardar uno nuevo se añade al
             * FINAL, el acorde recién hecho aparecía justo en la parte que no se
             * veía.
             *
             * Estaban todos en la página. Lo que faltaba era poder mirarlos: una
             * rejilla que envuelve, un contador y un buscador. La tira se queda
             * —es la que va bien pegada encima de la letra— pero ya no es la
             * única forma de ver la biblioteca. */
            const [vista, setVista] = useState("tira");
            const [filtro, setFiltro] = useState("");
            const [menuAcorde, setMenuAcorde] = useState(null);

            /* Cómo se lee cada acorde en la tonalidad de la canción. `null` si
             * no se puede decir: sin tonalidad elegida, o con una escala de
             * menos de siete grados, no hay lectura, y callarse es lo correcto.
             *
             * Se calcula una vez por render de la biblioteca y no una vez por
             * tarjeta: reconocer una digitación son sesenta comparaciones de
             * fórmula, y escribir la letra vuelve a renderizar esto entero. */
            const escalaDeLaCancion = SCALE_PRESETS.find(e => e.id === song.keyScale) || SCALE_PRESETS[0];
            const lecturas = React.useMemo(() => {
                const mapa = {};
                if (!Number.isInteger(song.keyRoot)) return mapa;
                chords.forEach(c => {
                    const info = window.KharoTheory.identifyChordFromVoicing(c);
                    if (!info || !info.intervals) return;
                    mapa[c.id] = window.KharoTheory.analyzeChordInKey(
                        info.rootSemi, info.intervals, song.keyRoot, escalaDeLaCancion.intervals
                    );
                });
                return mapa;
            }, [chords, song.keyRoot, song.keyScale]);

            const lecturaDe = (chord) => {
                const l = lecturas[chord.id];
                return l && l.diatonico !== null ? l : null;
            };
            if (chords.length === 0) {
                return (
                    <div class="k-panel p-4 text-center k-text-sm" style={{ color: 'var(--k-text-muted)' }}>
                        {vacio}
                    </div>
                );
            }

            const texto = filtro.trim().toLowerCase();
            const visibles = texto ? chords.filter(c => (c.name || "").toLowerCase().includes(texto)) : chords;

            const abrirMenuAcorde = (e, chord) => {
                e.preventDefault();
                setMenuAcorde({ chord, x: e.clientX, y: e.clientY });
            };

            /* Mandar un acorde a OTRA canción. Con una sola canción el botón
             * «Añadir» bastaba; con varias hay que poder decir a cuál va, y
             * decirlo en el momento de mandarlo — que es cuando se sabe. */
            const opcionesDeDestino = () => {
                const lista = [];
                (songs || []).forEach(s => {
                    const esActual = s.id === song.id;
                    (s.sections || []).forEach(sec => {
                        lista.push({
                            key: `${s.id}-${sec.id}`,
                            label: `${esActual ? "· " : ""}${s.title} › ${sec.name}`,
                            ayuda: esActual ? "En la canción abierta" : "En otra canción",
                            hacer: () => onMandarA(menuAcorde.chord, s.id, sec.id)
                        });
                    });
                });
                return lista;
            };

            const tarjeta = (chord) => (
                        <div
                            key={chord.id}
                            class="k-panel p-2 flex flex-col items-center gap-1.5"
                            style={{ width: "168px", flexShrink: 0 }}
                            onContextMenu={(e) => abrirMenuAcorde(e, chord)}
                        >
                            <button
                                onClick={() => onAudition(chord)}
                                title={`Escuchar ${chord.name}. Clic derecho para más`}
                                class="w-full"
                                style={{ cursor: "pointer", background: "none", border: "none", padding: 0 }}
                            >
                                <DiagramaKharo escena={escenaDeAcorde(chord, etiquetas, baseDeGradosDe(chord, song))} />
                            </button>

                            <input
                                type="text"
                                value={chord.name}
                                onChange={(e) => onRename(chord.id, e.target.value)}
                                class="k-field w-full text-center k-text-sm font-bold py-1"
                                aria-label="Nombre del acorde"
                            />

                            {/* --- CÓMO SE LEE ESTE ACORDE EN ESTA TONALIDAD ---
                                Diatónico: se dice qué grado es y no hay nada que
                                decidir. De fuera: la app propone lecturas y la
                                eliges tú. Nombrar la función de un acorde
                                prestado es una lectura, y esa la firma quien
                                escribe la canción, no el programa. */}
                            {(() => {
                                const lectura = lecturaDe(chord);
                                if (!lectura) return null;

                                if (lectura.diatonico) {
                                    return (
                                        <span
                                            class="k-chip w-full text-center"
                                            title={`Grado ${lectura.romano} de la tonalidad`}
                                        >
                                            {lectura.romano}
                                        </span>
                                    );
                                }

                                const puesta = (song.harmony || {})[chord.id];
                                const etiqueta = (puesta && puesta.funcion) || "de fuera";
                                return (
                                    <button
                                        onClick={() => setArmoniaAbierta(armoniaAbierta === chord.id ? null : chord.id)}
                                        class="k-chip w-full text-center"
                                        style={{
                                            cursor: "pointer",
                                            borderColor: "var(--k-highlight)",
                                            color: "var(--k-highlight)"
                                        }}
                                        title={lectura.notasDeFuera.length
                                            ? `No es de la tonalidad (${lectura.notasDeFuera.join(", ")}). Pulsa para decir qué es.`
                                            : "No es de la tonalidad. Pulsa para decir qué es."}
                                    >
                                        {etiqueta}
                                    </button>
                                );
                            })()}

                            {armoniaAbierta === chord.id && (() => {
                                const lectura = lecturaDe(chord);
                                /* La misma guarda que el chip de arriba. `lecturaDe`
                                 * devuelve null en cuanto no hay tonalidad -es su
                                 * comportamiento correcto: sin tonalidad no hay
                                 * lectura que dar- y sin esto el desplegable leia
                                 * `lectura.sugerencias` de null y se llevaba la app
                                 * entera por delante. */
                                if (!lectura) return null;
                                const puesta = (song.harmony || {})[chord.id] || { funcion: "", nota: "" };
                                return (
                                    <div class="w-full space-y-1">
                                        {(lectura.sugerencias || []).map(s => (
                                            <button
                                                key={s.id}
                                                onClick={() => { onSetHarmony(chord.id, { funcion: s.etiqueta, nota: puesta.nota }); setArmoniaAbierta(null); }}
                                                class="k-btn k-btn--outline w-full k-text-xs py-1"
                                                style={{ justifyContent: "flex-start", textAlign: "left" }}
                                                title={s.explica}
                                            >
                                                {s.etiqueta}
                                            </button>
                                        ))}
                                        <input
                                            type="text"
                                            value={puesta.funcion}
                                            onChange={(e) => onSetHarmony(chord.id, { funcion: e.target.value, nota: puesta.nota })}
                                            placeholder="o escríbelo"
                                            class="k-field w-full text-center k-text-xs py-1"
                                        />
                                        <input
                                            type="text"
                                            value={puesta.nota}
                                            onChange={(e) => onSetHarmony(chord.id, { funcion: puesta.funcion, nota: e.target.value })}
                                            placeholder="nota al margen"
                                            class="k-field w-full text-center k-text-xs py-1"
                                        />
                                    </div>
                                );
                            })()}

                            {/* «Añadir» a lo ancho, con área táctil de verdad.
                                La papelera medía 19×14 px y estaba pegada al botón
                                primario: lo destructivo no va al lado de lo que se
                                pulsa cien veces al día. Borrar vive en el menú del
                                clic derecho, que ya lo tenía. */}
                            <div class="flex gap-1 w-full">
                                <button
                                    onClick={() => onAdd(chord)}
                                    onContextMenu={(e) => abrirMenuAcorde(e, chord)}
                                    class="k-btn k-btn--primary k-btn--touch flex-1 k-text-xs py-1.5"
                                    title={`Añadir ${chord.name} a «${destino}»`}
                                >
                                    Añadir
                                </button>
                                <button
                                    type="button"
                                    onClick={(e) => { const r = e.currentTarget.getBoundingClientRect(); setMenuAcorde({ chord, x: r.left, y: r.bottom + 4 }); }}
                                    class="k-btn k-btn--outline k-btn--touch k2-mini-mas"
                                    aria-label={`Más opciones de ${chord.name}`}
                                    title={`Más opciones de ${chord.name}`}
                                    aria-haspopup="menu"
                                >
                                    <Icono nombre="mas" tam={16} />
                                </button>
                            </div>
                        </div>
            );

            return (
                <div class="space-y-2">
                    <div class="flex items-center gap-2 flex-wrap">
                        <span class="k-chip">{chords.length} en tu biblioteca</span>
                        <span class="k-text-xs" style={{ color: 'var(--k-text-faint)' }}>
                            «Añadir» los manda a «{destino}»
                        </span>

                        <Segmentado
                            tam="sm"
                            valor={vista}
                            onCambio={setVista}
                            opciones={[
                                { id: "tira", label: "Fila", ayuda: "Una fila que se desliza" },
                                { id: "rejilla", label: "Cuadrícula", ayuda: "Todos a la vez, en varias filas" }
                            ]}
                        />

                        {/* El buscador aparece cuando la tira deja de caber de un
                            vistazo. Con cinco acordes sobra; con veinticinco es
                            lo único que sirve. */}
                        {chords.length > 8 && (
                            <input
                                type="text"
                                value={filtro}
                                onChange={(e) => setFiltro(e.target.value)}
                                placeholder="Buscar…"
                                aria-label="Buscar en la biblioteca"
                                class="k-field px-2 py-1 k-text-sm"
                                style={{ width: "140px" }}
                            />
                        )}

                        <div class="flex-1"></div>

                        {onBorrarTodo && (
                            <BotonBorrar
                                onClick={onBorrarTodo}
                                title="Vaciar la biblioteca entera"
                                label="Vaciar biblioteca"
                            />
                        )}
                    </div>

                    {visibles.length === 0 ? (
                        <p class="k-text-sm py-2" style={{ color: 'var(--k-text-faint)' }}>
                            Ningún acorde se llama así.
                        </p>
                    ) : vista === "tira" ? (
                        /* La tira sigue siendo una fila que se desliza, pero
                           ahora se NOTA que sigue: el degradado del borde
                           derecho es lo único que faltaba para que el scroll
                           escondido dejara de parecer el final de la lista. */
                        <TiraDeslizable etiqueta="Acordes de la biblioteca">
                            {visibles.map(chord => tarjeta(chord))}
                        </TiraDeslizable>
                    ) : (
                        <div
                            class="flex flex-wrap gap-2"
                            style={{ maxHeight: "42vh", overflowY: "auto" }}
                        >
                            {visibles.map(chord => tarjeta(chord))}
                        </div>
                    )}

                    {menuAcorde && (
                        <MenuContextualAccesible
                            x={menuAcorde.x}
                            y={menuAcorde.y}
                            titulo={menuAcorde.chord.name}
                            onCerrar={() => setMenuAcorde(null)}
                            opciones={[
                                { label: "Escucharlo", hacer: () => onAudition(menuAcorde.chord) },
                                { label: `Añadir a «${destino}»`, hacer: () => onAdd(menuAcorde.chord) },
                                { label: "Mandar a otra canción o sección…", hacer: () => onElegirDestino && onElegirDestino(menuAcorde.chord) },
                                {
                                    label: "Quitar de la biblioteca",
                                    hacer: () => onRemove(menuAcorde.chord.id),
                                    estilo: { color: 'var(--k-danger)' }
                                }
                            ]}
                        />
                    )}
                </div>
            );
        }

        /* ==================================================================
         * LOS COMPASES DE UNA SECCIÓN
         * ==================================================================
         * Cada acorde con su duración EN PULSOS, no en compases: así se puede
         * escribir un acorde que dura medio compás o tres, que es lo que pasa
         * en cuanto una canción sale del manual.
         *
         * La referencia visual del compás la da el separador: cada vez que la
         * suma de pulsos completa un compás, se dibuja una barra.
         * ================================================================== */
        function BarStrip({ bars, chordsById, beatsPerBar, onChangeBeats, onRemove, onMove, onDuplicar, activeIndex }) {
            const [menu, setMenu] = useState(null);

            if (bars.length === 0) {
                return (
                    <p class="k-text-sm py-3" style={{ color: 'var(--k-text-muted)' }}>
                        Sin acordes todavía. Añádelos con «Añadir» desde «Los acordes».
                    </p>
                );
            }

            let acumulado = 0;

            return (
                <div class="k-strip flex items-stretch gap-1.5 pb-1">
                    {bars.map((bar, i) => {
                        const chord = chordsById[bar.chordId];
                        acumulado += bar.beats;
                        // Barra de compás cuando la suma cuadra justo.
                        const cierraCompas = acumulado % beatsPerBar === 0;
                        const activo = activeIndex === i;

                        return (
                            <React.Fragment key={i}>
                                <div
                                    class="k-panel shrink-0 p-2 flex flex-col items-center gap-1"
                                    onContextMenu={(e) => {
                                        e.preventDefault();
                                        setMenu({ i, nombre: chord ? chord.name : "Compás", x: e.clientX, y: e.clientY });
                                    }}
                                    style={{
                                        width: "136px",
                                        borderColor: activo ? 'var(--k-highlight)' : undefined,
                                        boxShadow: activo ? '0 0 0 2px var(--k-highlight)' : undefined
                                    }}
                                >
                                    <span class="k-text-md font-black truncate w-full text-center">
                                        {chord ? chord.name : "?"}
                                    </span>

                                    <div class="flex items-center gap-1" role="group" aria-label={`Pulsos del compás ${i + 1}`}>
                                        <BotonIcono icono="menos" etiqueta={`Un pulso menos (compás ${i + 1})`} onClick={() => onChangeBeats(i, -1)} disabled={bar.beats <= 1} />
                                        <span class="k-value k-text-sm w-8 text-center" aria-live="polite">{bar.beats}</span>
                                        <BotonIcono icono="sumar" etiqueta={`Un pulso más (compás ${i + 1})`} onClick={() => onChangeBeats(i, +1)} />
                                    </div>
                                    <span class="k-label k-text-xs">pulsos</span>

                                    <div class="flex items-center justify-between w-full">
                                        <BotonIcono icono="atras" etiqueta={`Mover el compás ${i + 1} antes`} onClick={() => onMove(i, -1)} disabled={i === 0} />
                                        <BotonIcono
                                            icono="mas"
                                            etiqueta={`Más acciones del compás ${i + 1}`}
                                            onClick={(e) => { const r = e.currentTarget.getBoundingClientRect(); setMenu({ i, nombre: chord ? chord.name : "Compás", x: r.left, y: r.bottom + 4 }); }}
                                            extra={{ "aria-haspopup": "menu" }}
                                        />
                                        <BotonIcono icono="adelante" etiqueta={`Mover el compás ${i + 1} después`} onClick={() => onMove(i, +1)} disabled={i === bars.length - 1} />
                                    </div>
                                </div>

                                {cierraCompas && i < bars.length - 1 && (
                                    <div class="shrink-0 w-px my-2" style={{ backgroundColor: 'var(--k-border-strong)' }}></div>
                                )}
                            </React.Fragment>
                        );
                    })}

                    {/* Los mismos botones de la tarjeta, más duplicar y saltos
                        de cuatro pulsos. Con una progresión larga, alcanzar los
                        −/+ de un compás concreto es un ejercicio de puntería. */}
                    {menu && (
                        <MenuContextualAccesible
                            x={menu.x}
                            y={menu.y}
                            titulo={`${menu.nombre} · compás ${menu.i + 1}`}
                            onCerrar={() => setMenu(null)}
                            opciones={[
                                { label: "Duplicar", hacer: () => onDuplicar && onDuplicar(menu.i), desactivada: !onDuplicar },
                                { label: "Mover antes", hacer: () => onMove(menu.i, -1), desactivada: menu.i === 0 },
                                { label: "Mover después", hacer: () => onMove(menu.i, +1), desactivada: menu.i === bars.length - 1 },
                                { label: "Un compás entero más", hacer: () => onChangeBeats(menu.i, beatsPerBar) },
                                { label: "Un compás entero menos", hacer: () => onChangeBeats(menu.i, -beatsPerBar) },
                                { label: "Quitar el compás", hacer: () => onRemove(menu.i), estilo: { color: 'var(--k-danger)' } }
                            ]}
                        />
                    )}
                </div>
            );
        }

        /* ==================================================================
         * LA LETRA, CON LOS ACORDES ENCIMA
         * ==================================================================
         * Dos líneas por verso: arriba los acordes, abajo la letra, alineadas
         * por COLUMNA — el acorde cae sobre la sílaba que empieza en esa
         * columna. Eso no cambia: es el modelo, y es lo que hace exacta la
         * hoja exportada.
         *
         * Lo que cambia es CÓMO se edita. Contar espacios a mano para alinear
         * un acorde no lo entiende nadie que no venga de escribir ChordPro, así
         * que ahora se arrastran:
         *
         *   ARRASTRAR (por defecto)  Cada acorde es una ficha sobre el verso.
         *                            Se coge y se suelta encima de la sílaba.
         *   TEXTO (secundario)       Las dos líneas en crudo, para pegar desde
         *                            fuera o para arreglar algo a mano.
         *
         * Las dos caras editan la MISMA cadena `chordLine`, así que no pueden
         * desincronizarse: arrastrar es `insertChordAtColumn`, ni más ni menos.
         *
         * La monoespaciada tampoco es un gusto: el acorde se coloca en la
         * columna N multiplicando N por el ancho de carácter, y eso sólo es
         * exacto si todos los caracteres miden lo mismo.
         * ================================================================== */

        /* El ancho de carácter se MIDE, no se calcula. Antes era la constante
         * 8,4 (14 px × 0,6), que sólo vale para la monoespaciada exacta que
         * suponíamos y se rompe con otra fuente o con el tamaño de 16 px que
         * el móvil necesita para que iOS no haga zoom. */
        function useCharWidth() {
            const medidorRef = useRef(null);
            const [ancho, setAncho] = useState(8.4);

            /* Se remide EN CADA RENDER, no una vez al montar.
             *
             * El ancho de carácter cambia por más motivos de los que parece:
             * Tailwind se carga en el navegador y aplica el tamaño de letra
             * DESPUÉS del primer pintado, la tipografía monoespaciada termina
             * de cargar más tarde, en móvil los campos saltan a 16 px para que
             * iOS no haga zoom, y el usuario puede cambiar el zoom del
             * navegador. Con una sola medida al montar, el ancho se queda viejo
             * y cada acorde se desplaza un poco más cuanto más avanza el verso
             * — de los fallos más difíciles de ver y de explicar.
             *
             * Un `getBoundingClientRect` por render es barato, y comparando
             * antes de guardar no hay bucle: converge en el segundo render y
             * ahí se queda.
             *
             * (Un ResizeObserver parece la herramienta obvia, pero observa un
             * nodo concreto: si React recrea el medidor, el observer se queda
             * mirando un nodo que ya no está en la página y no vuelve a avisar.) */
            useLayoutEffect(() => {
                const el = medidorRef.current;
                if (!el) return;
                const w = el.getBoundingClientRect().width / 100;
                if (w > 0 && Math.abs(w - ancho) > 0.01) setAncho(w);
            });

            // Cien caracteres y se divide: medir uno solo arrastra el error de
            // redondeo del navegador a cada columna.
            const medidor = (
                /* Lleva LAS MISMAS clases que la caja de la letra, y no sólo
                 * `k-mono`. Con `k-mono k-text-md` a secas, el medidor se quedaba
                 * en 14 px mientras que en móvil la caja real salta a 16 px
                 * —la regla que evita que iOS haga zoom al enfocar—, así que
                 * medía un carácter un 14% más estrecho y los acordes caían
                 * cada vez más a la izquierda cuanto más avanzaba el verso.
                 * El borde y el relleno se anulan porque aquí sólo interesa el
                 * ancho del texto. */
                <span
                    ref={medidorRef}
                    class="k-field k-mono k-lyric-line k-text-md"
                    aria-hidden="true"
                    style={{
                        // `inline-block` no es cosmético: ResizeObserver NO
                        // observa cajas en línea, así que con un <span> normal
                        // el observer se queda mudo y la medida no se corrige
                        // nunca. Es lo que hacía que el ancho se quedase en el
                        // de antes de que Tailwind aplicara el tamaño de letra.
                        display: "inline-block",
                        /* 0.2: `fixed` y no `absolute`. Un absoluto de cien
                         * caracteres cuenta para el scroll del contenedor y, en
                         * un teléfono, sacaba una barra horizontal en toda la
                         * Canción. Uno fijo mide igual y no ocupa sitio. */
                        position: "fixed", left: 0, top: 0, visibility: "hidden", whiteSpace: "pre",
                        pointerEvents: "none", border: 0, padding: 0
                    }}
                >
                    {"0".repeat(100)}
                </span>
            );

            return [ancho, medidor];
        }

        /* El carril de acordes de un verso: las fichas que se arrastran.
         *
         * Va sincronizado con el desplazamiento horizontal de la letra. Sin
         * eso, en un verso largo la letra se va a la derecha y los acordes se
         * quedan atrás, que es ver el formato roto sin estarlo. */
        function ChordLane({ chordLine, lyric, charWidth, scrollLeft, chordSeleccionado, onChange }) {
            const carrilRef = useRef(null);
            const capaRef = useRef(null);
            const [arrastre, setArrastre] = useState(null); // { indice, col }

            const marcas = Song.parseChordLine(chordLine);

            /* La columna se mide contra la CAPA interior, no contra el carril:
             * la capa ya lleva aplicado el desplazamiento y el margen que la
             * hace coincidir con la primera letra del verso, así que aquí no
             * hay que volver a sumarlos. Un sitio menos donde equivocarse. */
            const columnaDesdeX = (clientX) => {
                const capa = capaRef.current;
                if (!capa) return 0;
                const x = clientX - capa.getBoundingClientRect().left;
                return Math.max(0, Math.round(x / charWidth));
            };

            const empezarArrastre = (e, indice) => {
                e.preventDefault();
                e.stopPropagation();
                e.currentTarget.setPointerCapture(e.pointerId);
                setArrastre({ indice, col: marcas[indice].col });
            };

            const moverArrastre = (e) => {
                if (!arrastre) return;
                setArrastre({ ...arrastre, col: columnaDesdeX(e.clientX) });
            };

            const soltarArrastre = () => {
                if (!arrastre) return;
                const movida = marcas[arrastre.indice];
                const resto = marcas.filter((_, i) => i !== arrastre.indice);
                resto.push({ col: arrastre.col, name: movida.name });
                onChange(Song.buildChordLine(resto));
                setArrastre(null);
            };

            // Tocar el carril vacío coloca ahí el acorde elegido. El carril es
            // el sitio donde viven los acordes, así que es donde se espera
            // poder ponerlos.
            const colocarAqui = (e) => {
                if (!chordSeleccionado) return;
                onChange(Song.insertChordAtColumn(chordLine, columnaDesdeX(e.clientX), chordSeleccionado));
            };

            const quitar = (indice) => {
                onChange(Song.buildChordLine(marcas.filter((_, i) => i !== indice)));
            };

            return (
                <div
                    ref={carrilRef}
                    class="k-chord-lane"
                    onPointerDown={colocarAqui}
                    title={chordSeleccionado
                        ? `Toca para colocar ${chordSeleccionado}`
                        : "Elige un acorde arriba para poder colocarlo"}
                >
                    <div ref={capaRef} class="k-chord-lane__inner" style={{ transform: `translateX(${-scrollLeft}px)` }}>
                        {marcas.map((marca, i) => {
                            const col = arrastre && arrastre.indice === i ? arrastre.col : marca.col;
                            const silaba = lyric.slice(col, col + marca.name.length);

                            return (
                                <button
                                    key={i}
                                    class={`k-chord-chip ${arrastre && arrastre.indice === i ? "k-chord-chip--moving" : ""}`}
                                    style={{ left: `${col * charWidth}px` }}
                                    onPointerDown={(e) => empezarArrastre(e, i)}
                                    onPointerMove={moverArrastre}
                                    onPointerUp={soltarArrastre}
                                    onPointerCancel={soltarArrastre}
                                    onDoubleClick={() => quitar(i)}
                                    title={silaba
                                        ? `${marca.name} sobre «${silaba}» · arrastra para mover, doble clic para quitar`
                                        : `${marca.name} · cae más allá del final de la letra`}
                                >
                                    {marca.name}
                                </button>
                            );
                        })}
                    </div>
                </div>
            );
        }

        function LyricEditor({ lines, onChange, onAdd, onRemove, chordParaInsertar, lineaActiva }) {
            const [modo, setModo] = useState("arrastrar"); // 'arrastrar' | 'texto'
            const [charWidth, medidor] = useCharWidth();
            const [scrolls, setScrolls] = useState({});

            const refsAcordes = useRef({});
            const refsLetra = useRef({});

            // En modo texto las dos cajas se desplazan juntas, por lo mismo que
            // el carril sigue a la letra en modo arrastrar.
            const sincronizarScroll = (indice, origen) => {
                const a = refsAcordes.current[indice];
                const b = refsLetra.current[indice];
                if (!a || !b) return;
                if (origen === "acordes") b.scrollLeft = a.scrollLeft;
                else a.scrollLeft = b.scrollLeft;
            };

            const insertarEnCursor = (indice) => {
                const caja = refsLetra.current[indice];
                if (!caja || !chordParaInsertar) return;
                const col = caja.selectionStart || 0;
                const linea = lines[indice];
                onChange(indice, {
                    ...linea,
                    chordLine: Song.insertChordAtColumn(linea.chordLine, col, chordParaInsertar)
                });
            };

            return (
                <div class="space-y-3" style={{ position: "relative" }}>
                    {medidor}

                    <div class="flex items-end gap-3 flex-wrap">
                        <Segmentado
                            etiqueta="Colocar los acordes"
                            tam="sm"
                            valor={modo}
                            onCambio={setModo}
                            opciones={[{ id: "arrastrar", label: "Arrastrando" }, { id: "texto", label: "Como texto" }]}
                        />
                        <span class="k-text-xs pb-2" style={{ color: 'var(--k-text-faint)' }}>
                            {modo === "arrastrar"
                                ? "Toca el carril para poner el acorde elegido; arrástralo para moverlo"
                                : "Los acordes se alinean contando espacios"}
                        </span>
                    </div>

                    {lines.map((linea, i) => {
                        const alineado = Song.alignLyricBlock(linea);
                        const sueltos = alineado.marks.filter(m => m.beyondLyric);

                        return (
                            <div
                                key={i}
                                class="k-panel p-2.5 space-y-1"
                                style={{ borderColor: lineaActiva === i ? 'var(--k-highlight)' : undefined }}
                            >
                                <div class="flex items-center gap-2">
                                    <span class="k-label k-text-xs shrink-0">Verso {i + 1}</span>
                                    <div class="flex-1"></div>
                                    {modo === "texto" && (
                                        <button
                                            onClick={() => insertarEnCursor(i)}
                                            disabled={!chordParaInsertar}
                                            class="k-btn k-btn--outline k-text-xs px-2 py-1"
                                            title={chordParaInsertar
                                                ? `Colocar ${chordParaInsertar} donde está el cursor`
                                                : "Elige antes un acorde de la sección"}
                                        >
                                            ↑ {chordParaInsertar || "acorde"} aquí
                                        </button>
                                    )}
                                    <BotonBorrar onClick={() => onRemove(i)} title={`Borrar el verso ${i + 1}`} className="k-btn--touch" />
                                </div>

                                {modo === "arrastrar" ? (
                                    <ChordLane
                                        chordLine={linea.chordLine}
                                        lyric={linea.lyric}
                                        charWidth={charWidth}
                                        scrollLeft={scrolls[i] || 0}
                                        chordSeleccionado={chordParaInsertar}
                                        onChange={(chordLine) => onChange(i, { ...linea, chordLine })}
                                    />
                                ) : (
                                    <textarea
                                        ref={(el) => { refsAcordes.current[i] = el; }}
                                        value={linea.chordLine}
                                        onChange={(e) => onChange(i, { ...linea, chordLine: e.target.value })}
                                        onScroll={() => sincronizarScroll(i, "acordes")}
                                        rows={1}
                                        spellcheck="false"
                                        wrap="off"
                                        class="k-field k-mono k-lyric-line w-full px-2 py-1 k-text-md"
                                        style={{ color: 'var(--k-highlight)', whiteSpace: 'pre', overflowX: 'auto', resize: 'none' }}
                                        placeholder="acordes"
                                        aria-label={`Acordes del verso ${i + 1}`}
                                    />
                                )}

                                <textarea
                                    ref={(el) => { refsLetra.current[i] = el; }}
                                    value={linea.lyric}
                                    onChange={(e) => onChange(i, { ...linea, lyric: e.target.value })}
                                    onScroll={(e) => {
                                        if (modo === "texto") sincronizarScroll(i, "letra");
                                        else setScrolls(prev => ({ ...prev, [i]: e.target.scrollLeft }));
                                    }}
                                    rows={1}
                                    spellcheck="false"
                                    wrap="off"
                                    class="k-field k-mono k-lyric-line w-full px-2 py-1 k-text-md"
                                    style={{ whiteSpace: 'pre', overflowX: 'auto', resize: 'none' }}
                                    placeholder="letra"
                                    aria-label={`Letra del verso ${i + 1}`}
                                />

                                {sueltos.length > 0 && (
                                    <p class="k-text-xs" style={{ color: 'var(--k-danger)' }}>
                                        {sueltos.map(m => m.name).join(", ")} {sueltos.length === 1 ? "cae" : "caen"} más allá del final de la letra.
                                    </p>
                                )}
                            </div>
                        );
                    })}

                    <button onClick={onAdd} class="k-btn k-btn--outline w-full k-text-sm py-2">
                        + Añadir verso
                    </button>
                </div>
            );
        }

        /* ==================================================================
         * EL GESTOR DE ARCHIVOS
         * ==================================================================
         * La lista de canciones —o de ejercicios— con lo que se puede hacer
         * con cada una: abrirla, duplicarla, borrarla.
         *
         * No existía. La app guardaba `[song]` y leía `[0]`, así que sólo había
         * UNA canción y «Nueva» reemplazaba la anterior: para conservar dos
         * había que exportar una a JSON y volver a importarla. La
         * infraestructura para varias estaba escrita en song-core.js desde el
         * principio y no la usaba nadie.
         *
         * Es UN componente para las dos cosas porque la lista de canciones y la
         * de ejercicios se manejan igual, y dos copias se habrían
         * desincronizado al primer botón nuevo.
         * ================================================================== */
        function GestorArchivos({
            titulo, elementos, activoId, resumen,
            /* El género de la palabra, porque el componente sirve para canciones
             * y para ejercicios y «+ Nueva ejercicio» está mal escrito. */
            nuevo, abierto,
            onAbrir, onNuevo, onDuplicar, onBorrar, onBorrarTodo, onCerrar
        }) {
            const [filtro, setFiltro] = useState("");
            const [menu, setMenu] = useState(null);

            const texto = filtro.trim().toLowerCase();
            const visibles = texto
                ? elementos.filter(e => (e.title || "").toLowerCase().includes(texto))
                : elementos;

            const abrirMenu = (e, item) => {
                e.preventDefault();
                setMenu({ id: item.id, title: item.title, x: e.clientX, y: e.clientY });
            };

            return (
                <div class="k-panel p-3 space-y-3">
                    <div class="flex items-center gap-2 flex-wrap">
                        <span class="k-label">{titulo}</span>
                        <span class="k-chip">{elementos.length}</span>
                        <div class="flex-1"></div>
                        <button onClick={onNuevo} class="k-btn k-btn--primary k-text-xs px-2.5 py-1.5">{nuevo || "+ Nuevo"}</button>
                        <BotonBorrar
                            onClick={onBorrarTodo}
                            title={`Borrar los ${elementos.length} y empezar de cero`}
                            label="Borrar todo"
                        />
                        <BotonCerrar onClick={onCerrar} title="Cerrar el gestor" />
                    </div>

                    {/* El buscador aparece cuando deja de caber todo de un
                        vistazo. Con tres archivos es ruido; con veinte es lo
                        único que sirve. */}
                    {elementos.length > 6 && (
                        <input
                            type="text"
                            value={filtro}
                            onChange={(e) => setFiltro(e.target.value)}
                            placeholder="Buscar por título…"
                            class="k-field w-full px-2 py-1.5 k-text-md"
                        />
                    )}

                    <div class="space-y-1.5" style={{ maxHeight: "40vh", overflowY: "auto" }}>
                        {visibles.map(item => {
                            const activo = item.id === activoId;
                            return (
                                <div
                                    key={item.id}
                                    onContextMenu={(e) => abrirMenu(e, item)}
                                    class="flex items-center gap-2 px-2 py-1.5 rounded-lg"
                                    style={{
                                        backgroundColor: activo ? 'rgba(var(--k-accent-rgb),0.18)' : 'var(--k-surface-raised)',
                                        border: `1px solid ${activo ? 'var(--k-border-strong)' : 'transparent'}`
                                    }}
                                >
                                    <button
                                        onClick={() => onAbrir(item.id)}
                                        class="flex-1 min-w-0 text-left"
                                        style={{ background: 'none', border: 'none', cursor: 'pointer', padding: 0 }}
                                        title={activo ? "Ya está abierta" : "Abrir"}
                                    >
                                        <div class="k-text-sm font-bold truncate" style={{ color: activo ? 'var(--k-highlight)' : 'var(--k-text)' }}>
                                            {item.title || "Sin título"}
                                        </div>
                                        <div class="k-text-xs" style={{ color: 'var(--k-text-faint)' }}>
                                            {resumen(item)}{activo ? ` · ${abierto || "abierto"}` : ""}
                                        </div>
                                    </button>

                                    <button
                                        onClick={() => onDuplicar(item.id)}
                                        class="k-btn k-btn--ghost k-text-xs px-2 py-1"
                                        title="Duplicar"
                                    >
                                        Duplicar
                                    </button>
                                    <BotonBorrar onClick={() => onBorrar(item.id)} title={`Borrar «${item.title}»`} />
                                </div>
                            );
                        })}

                        {visibles.length === 0 && (
                            <p class="k-text-sm py-2" style={{ color: 'var(--k-text-faint)' }}>
                                Nada con ese nombre.
                            </p>
                        )}
                    </div>

                    {menu && (
                        <MenuContextualAccesible
                            x={menu.x}
                            y={menu.y}
                            titulo={menu.title}
                            onCerrar={() => setMenu(null)}
                            opciones={[
                                { label: "Abrir", hacer: () => onAbrir(menu.id), desactivada: menu.id === activoId },
                                { label: "Duplicar", hacer: () => onDuplicar(menu.id) },
                                { label: "Borrar", hacer: () => onBorrar(menu.id), estilo: { color: 'var(--k-danger)' } }
                            ]}
                        />
                    )}
                </div>
            );
        }

        /* ==================================================================
         * EDITOR DE PATRÓN DE RASGUEO
         * ==================================================================
         * La rejilla con la que se escribe un rasgueo: cuatro casillas por
         * pulso (semicorcheas) y en cada una la flecha que toca.
         *
         * Tocar una casilla la hace ROTAR por todos los estados:
         *
         *     vacío → ↓ → ↑ → ↓ acentuada → ↑ acentuada → × apagado → vacío
         *
         * Un solo gesto en vez de un menú por casilla. Con menú, escribir un
         * compás serían veinte toques y dos decisiones cada vez. Con el ratón,
         * además, el botón derecho va hacia atrás.
         *
         * Debajo va la regla de pulsos (1 · · · 2 · · · …), que es lo que
         * convierte una fila de flechas en algo que se puede leer y contar.
         * ================================================================== */
        function StrumEditor({ pattern, onChange, onPlay, onStop, sonando, bpm, onAviso, onProbarGolpe }) {
            const sub = pattern.subdivision || 2;
            const total = pattern.beats * sub;
            const arpegio = pattern.tipo === "arpegio";

            const cambiarCelda = (i, atras) => {
                const cells = pattern.cells.slice();
                cells[i] = Song.nextCellState(cells[i], atras);
                onChange({ ...pattern, cells });
                if (cells[i] && onProbarGolpe) onProbarGolpe(cells[i]);
            };

            /* --- Tercera vuelta de la 0.11 · ARPEGIO ---
             * La misma rejilla de casillas, pero con una fila por nota del
             * acorde: la aguda arriba y el bajo abajo, como en una tablatura.
             * Un clic enciende o apaga esa nota en esa casilla (dos en la
             * misma columna = pellizco); el clic derecho acentúa la columna.
             * «Bajo» es la nota más grave del acorde y las demás cuentan hacia
             * arriba; si el acorde tiene menos notas, se da la vuelta. */
            const VOCES = [5, 4, 3, 2, 1, 0];
            const nombreDeVoz = (v) => v === 0 ? "Bajo" : String(v + 1);
            const alternarNota = (i, voz) => {
                const cells = pattern.cells.slice();
                const antes = cells[i] && cells[i].picks ? cells[i].picks : [];
                const enciende = antes.indexOf(voz) === -1;
                const picks = enciende ? antes.concat(voz).sort((x, y) => x - y) : antes.filter(v => v !== voz);
                cells[i] = picks.length ? { picks, accent: !!(cells[i] && cells[i].accent) } : null;
                onChange({ ...pattern, cells });
                if (enciende && onProbarGolpe) onProbarGolpe({ picks: [voz], accent: !!(cells[i] && cells[i].accent) });
            };
            const alternarAcento = (i) => {
                const c = pattern.cells[i];
                if (!c || !c.picks) return;
                const cells = pattern.cells.slice();
                cells[i] = { ...c, accent: !c.accent };
                onChange({ ...pattern, cells });
            };
            const cambiarTipo = (nuevo) => {
                if ((nuevo === "arpegio") === arpegio) return;
                const habiaAlgo = pattern.cells.some(Boolean);
                onChange({ ...pattern, tipo: nuevo, cells: new Array(total).fill(null) });
                if (habiaAlgo && onAviso) onAviso(nuevo === "arpegio" ? "Rejilla de arpegio: los golpes de rasgueo se quitaron" : "Rejilla de rasgueo: las notas del arpegio se quitaron");
            };

            /* Poner una casilla en un estado CONCRETO, sin recorrer el ciclo.
             * El ciclo está bien para escribir de corrido —un golpe por
             * casilla— y mal para corregir: cambiar un ↓ por un × son cuatro
             * clics contando los estados de por medio. */
            const ponerCelda = (i, valor) => {
                const cells = pattern.cells.slice();
                cells[i] = valor ? { ...valor } : null;
                onChange({ ...pattern, cells });
            };

            const [menuCelda, setMenuCelda] = useState(null);
            const pulsoLargoCelda = useRef({ t: null, x: 0, y: 0 });

            const nombreDeEstado = (celda) => {
                if (!celda) return "Silencio";
                if (celda.muted) return "Apagado";
                const flecha = celda.dir === "up" ? "Arriba" : "Abajo";
                return celda.accent ? `${flecha} acentuada` : flecha;
            };

            const cambiarResolucion = (nuevaSub) => {
                const r = Song.reescalarRejilla(pattern, nuevaSub);
                onChange(r.pattern);
                if (r.perdidas > 0 && onAviso) {
                    onAviso(`${r.perdidas} ${r.perdidas === 1 ? "golpe no cabía" : "golpes no cabían"} en corcheas y se han quitado`);
                }
            };

            const glifo = (celda) => {
                if (!celda) return "";
                if (celda.muted) return "×";
                return celda.dir === "up" ? "↑" : "↓";
            };

            // El nombre de la casilla, para el tooltip: en corcheas no son
            // semicorcheas, y llamarlas mal confunde al contar.
            const nombreDeCasilla = (i) => {
                const pulso = Math.floor(i / sub) + 1;
                const dentro = i % sub;
                if (dentro === 0) return `Pulso ${pulso}`;
                if (sub === 2) return `Contra del ${pulso}`;
                return `Pulso ${pulso}, semicorchea ${dentro + 1}`;
            };

            return (
                <div class="space-y-3">
                    <div class="k2-rasgueo-cabeza">
                        <button type="button" onClick={sonando ? onStop : onPlay} class={`k-btn k-btn--touch k2-boton-texto ${sonando ? "k-btn--danger" : "k-btn--primary"}`}>
                            <Icono nombre={sonando ? "parar" : "reproducir"} />
                            <span>{sonando ? "Parar" : "Escuchar en bucle"}</span>
                        </button>
                        <div class="k2-rasgueo-cabeza__nombre">
                            <Campo etiqueta="Nombre">
                                {(id) => <input id={id} type="text" value={pattern.name} onChange={(e) => onChange({ ...pattern, name: e.target.value })} />}
                            </Campo>
                        </div>
                        <div class="k2-campo">
                            <span class="k2-etiqueta" id="k2-pulsos-rasgueo">Pulsos</span>
                            <div class="flex items-center gap-1" role="group" aria-labelledby="k2-pulsos-rasgueo">
                                <BotonIcono icono="menos" etiqueta="Un pulso menos" variante="borde" disabled={pattern.beats <= 1}
                                    onClick={() => { const beats = Math.max(1, pattern.beats - 1); onChange({ ...pattern, beats, cells: pattern.cells.slice(0, beats * sub) }); }} />
                                <span class="k-value k-text-md w-6 text-center" aria-live="polite">{pattern.beats}</span>
                                <BotonIcono icono="sumar" etiqueta="Un pulso más" variante="borde" disabled={pattern.beats >= 8}
                                    onClick={() => {
                                        const beats = Math.min(8, pattern.beats + 1);
                                        const cells = pattern.cells.slice();
                                        while (cells.length < beats * sub) cells.push(null);
                                        onChange({ ...pattern, beats, cells });
                                    }} />
                            </div>
                        </div>
                        <Segmentado
                            etiqueta="Qué se escribe"
                            valor={arpegio ? "arpegio" : "rasgueo"}
                            onCambio={cambiarTipo}
                            opciones={[
                                { id: "rasgueo", label: "Rasgueo", ayuda: "Golpes hacia abajo y hacia arriba" },
                                { id: "arpegio", label: "Arpegio", ayuda: "Notas sueltas del acorde, una fila por cuerda" }
                            ]}
                        />
                        <Segmentado
                            etiqueta="Casillas por pulso"
                            valor={sub}
                            onCambio={(v) => cambiarResolucion(v)}
                            opciones={[
                                { id: 2, label: "Corcheas", ayuda: "Dos casillas por pulso" },
                                { id: 4, label: "Semicorcheas", ayuda: "Cuatro casillas por pulso" }
                            ]}
                        />
                        <button type="button" onClick={() => onChange({ ...pattern, cells: new Array(total).fill(null) })} class="k-btn k-btn--outline k-btn--touch k2-boton-texto">
                            Vaciar la rejilla
                        </button>
                        <span class="k-chip">{bpm} bpm</span>
                    </div>

                    {arpegio && (
                        <div class="k-strip">
                            <div class="k11-arp" role="group" aria-label="Arpegio: una fila por nota del acorde" style={{ gridTemplateColumns: `auto repeat(${total}, minmax(26px, 1fr))` }}>
                                {VOCES.map(voz => (
                                    <React.Fragment key={voz}>
                                        <span class="k11-arp__rot">{nombreDeVoz(voz)}</span>
                                        {Array.from({ length: total }).map((_, i) => {
                                            const celda = pattern.cells[i];
                                            const on = !!(celda && celda.picks && celda.picks.indexOf(voz) !== -1);
                                            return (
                                                <button
                                                    key={i}
                                                    type="button"
                                                    aria-pressed={on}
                                                    aria-label={`${nombreDeCasilla(i)}, ${voz === 0 ? "bajo" : "nota " + (voz + 1)}${on ? (celda.accent ? ", acentuada" : ", suena") : ""}`}
                                                    class={"k11-arp__celda"
                                                        + (i % sub === 0 ? " k11-arp__celda--pulso" : "")
                                                        + (on ? " k11-arp__celda--on" : "")
                                                        + (on && celda.accent ? " k11-arp__celda--acento" : "")}
                                                    onClick={() => alternarNota(i, voz)}
                                                    onContextMenu={(e) => { e.preventDefault(); alternarAcento(i); }}
                                                    title={`${nombreDeCasilla(i)} · ${nombreDeVoz(voz)}. Clic: que suene; clic derecho: acento`}
                                                />
                                            );
                                        })}
                                    </React.Fragment>
                                ))}
                                <span aria-hidden="true" />
                                {Array.from({ length: total }).map((_, i) => (
                                    <span key={`r-${i}`} class={"k-strum-ruler" + (i % sub === 0 ? " k-strum-ruler--beat" : "")}>
                                        {i % sub === 0 ? (i / sub) + 1 : "·"}
                                    </span>
                                ))}
                            </div>
                        </div>
                    )}

                    {!arpegio && (
                    <div class="k-strip">
                        <div class="k-strum-grid" style={{ gridTemplateColumns: `repeat(${total}, 1fr)` }}>
                            {Array.from({ length: total }).map((_, i) => {
                                const celda = pattern.cells[i];
                                const enPulso = i % sub === 0;
                                return (
                                    <button
                                        key={i}
                                        /* Tres gestos, y ninguno pisa al otro:
                                             clic          avanza el ciclo (como siempre)
                                             shift+clic    lo retrocede (era el clic derecho)
                                             clic derecho  abre los seis estados en fila */
                                        onClick={(e) => cambiarCelda(i, e.shiftKey)}
                                        onContextMenu={(e) => {
                                            e.preventDefault();
                                            setMenuCelda({ i, x: e.clientX, y: e.clientY });
                                        }}
                                        {...crearPulsacionLarga(pulsoLargoCelda, (x, y) => setMenuCelda({ i, x, y }))}
                                        aria-label={`${nombreDeCasilla(i)}: ${nombreDeEstado(celda).toLowerCase()}`}
                                        class={"k-strum-cell"
                                            + (enPulso ? " k-strum-cell--beat" : "")
                                            + (celda ? " k-strum-cell--on k-strum-cell--" + (celda.dir === "up" ? "arriba" : "abajo") : "")
                                            + (celda && celda.accent ? " k-strum-cell--accent" : "")
                                            + (celda && celda.muted ? " k-strum-cell--muted" : "")}
                                        title={nombreDeCasilla(i)}
                                    >
                                        {glifo(celda)}
                                    </button>
                                );
                            })}

                            {/* La regla: el número en cada pulso y un punto en el
                                resto. Sin ella la fila de flechas no se cuenta. */}
                            {Array.from({ length: total }).map((_, i) => (
                                <span key={`r-${i}`} class={"k-strum-ruler" + (i % sub === 0 ? " k-strum-ruler--beat" : "")}>
                                    {i % sub === 0 ? (i / sub) + 1 : "·"}
                                </span>
                            ))}
                        </div>
                    </div>
                    )}

                    {/* --- LOS SEIS ESTADOS, EN FILA ---
                        En horizontal porque una casilla de rasgueo se reconoce
                        por su flecha, de un vistazo: una lista vertical obliga a
                        leer seis renglones para elegir un símbolo.

                        Los estados salen de `CICLO_CELDA`, la misma lista que
                        recorre el clic izquierdo. Con dos listas, añadir un
                        estado dejaría el menú y el ciclo diciendo cosas
                        distintas. */}
                    {menuCelda && !arpegio && (
                        <MenuContextualAccesible
                            x={menuCelda.x}
                            y={menuCelda.y}
                            orientacion="horizontal"
                            titulo={nombreDeCasilla(menuCelda.i)}
                            onCerrar={() => setMenuCelda(null)}
                            opciones={Song.CICLO_CELDA.map((estado, k) => {
                                const puesto = (() => {
                                    const c = pattern.cells[menuCelda.i];
                                    if (!estado && !c) return true;
                                    return !!(estado && c && estado.dir === c.dir && estado.accent === c.accent && estado.muted === c.muted);
                                })();
                                return {
                                    key: `estado-${k}`,
                                    label: estado ? (estado.muted ? "×" : (estado.dir === "up" ? "↑" : "↓")) + (estado.accent ? "!" : "") : "·",
                                    ayuda: nombreDeEstado(estado),
                                    hacer: () => ponerCelda(menuCelda.i, estado),
                                    estilo: puesto
                                        ? { backgroundColor: 'var(--k-accent)', color: 'var(--k-accent-ink)', minWidth: '34px', fontSize: '15px' }
                                        : { minWidth: '34px', fontSize: '15px' }
                                };
                            })}
                        />
                    )}
                </div>
            );
        }

        /* ==================================================================
         * UNA SECCIÓN
         * ==================================================================
         * Intro, Verso, Coro... Cada una con su ritmo, su tempo y sus vueltas,
         * porque un estribillo rara vez se toca igual que la estrofa.
         *
         * `bpm` y `rhythmId` en null significan "lo que diga la canción". Es
         * distinto de copiar el valor: si luego se cambia el tempo general,
         * las secciones que no lo habían tocado siguen al general.
         * ================================================================== */
        function SectionCard({
            section, song, onActualizar,
            chordsById, playhead, chordParaInsertar, setChordParaInsertar
        }) {
            const pulsosPorCompas = Song.beatsPerBar(song.timeSignature);
            const pulsos = Song.sectionBeats(section);
            const segundos = Song.beatsToSeconds(
                Song.sectionTotalBeats(section),
                section.bpm || song.bpm
            );

            // Los acordes que ya están en la progresión: son los candidatos
            // razonables para colocar sobre la letra.
            const nombresUsados = [];
            (section.bars || []).forEach(bar => {
                const chord = chordsById[bar.chordId];
                if (chord && nombresUsados.indexOf(chord.name) === -1) nombresUsados.push(chord.name);
            });

            const enCurso = playhead && playhead.sectionId === section.id;

            const cambiarCompas = (indice, delta) => {
                const bars = section.bars.map((bar, i) =>
                    i === indice ? { ...bar, beats: Math.max(1, Math.min(32, bar.beats + delta)) } : bar
                );
                onActualizar({ bars });
            };

            const quitarCompas = (indice) => {
                onActualizar({ bars: section.bars.filter((_, i) => i !== indice) });
            };

            /* Duplicar un compás. Repetir un acorde es lo más común de una
             * progresión, y hasta ahora había que volver a la biblioteca,
             * buscarlo, añadirlo al final y arrastrarlo hasta su sitio. */
            const duplicarCompas = (indice) => {
                const bars = section.bars.slice();
                bars.splice(indice + 1, 0, { ...bars[indice] });
                onActualizar({ bars });
            };

            const moverCompas = (indice, delta) => {
                const destino = indice + delta;
                if (destino < 0 || destino >= section.bars.length) return;
                const bars = section.bars.slice();
                const movido = bars.splice(indice, 1)[0];
                bars.splice(destino, 0, movido);
                onActualizar({ bars });
            };

            return (
                <div class="k2-seccion-card space-y-3">
                    <div class="k2-seccion-campos">
                        <div class="k2-seccion-campos__nombre">
                            <Campo etiqueta="Nombre de la sección">
                                {(id) => <input id={id} type="text" value={section.name} onChange={(e) => onActualizar({ name: e.target.value })} />}
                            </Campo>
                        </div>
                        <Campo etiqueta="Vueltas">
                            {(id) => (
                                <input id={id} type="number" min="1" max="32" value={section.repeats}
                                    onChange={(e) => onActualizar({ repeats: Math.max(1, parseInt(e.target.value) || 1) })} />
                            )}
                        </Campo>
                        <Campo etiqueta="Tempo propio" ayuda={section.bpm ? undefined : `Vacío: ${song.bpm} bpm, el de la canción`}>
                            {(id, ayuda) => (
                                <input id={id} type="number" min="30" max="300" aria-describedby={ayuda}
                                    placeholder={String(song.bpm)}
                                    value={section.bpm || ""}
                                    onChange={(e) => { const v = parseInt(e.target.value); onActualizar({ bpm: v > 0 ? v : null }); }} />
                            )}
                        </Campo>
                        <div class="k2-seccion-campos__ritmo">
                            <Campo etiqueta="Ritmo">
                                {(id) => (
                                    <select id={id} value={section.rhythmId || ""} onChange={(e) => onActualizar({ rhythmId: e.target.value || null })}>
                                        <option value="">El de la canción</option>
                                        {Song.RHYTHM_PATTERNS.map(r => <option key={r.id} value={r.id}>{r.name}</option>)}
                                        {(song.customRhythms || []).map(r => <option key={r.id} value={r.id}>{r.name}</option>)}
                                    </select>
                                )}
                            </Campo>
                        </div>
                    </div>

                    <div class="flex items-center gap-2 flex-wrap">
                        <span class="k-chip">
                            {pulsos} pulsos {section.repeats > 1 ? "x " + section.repeats : ""}
                        </span>
                        <span class="k-chip">{Song.formatDuration(segundos)}</span>
                        {enCurso && (
                            <span class="k-chip" style={{ color: 'var(--k-accent-ink)', backgroundColor: 'var(--k-accent)' }}>
                                Sonando
                            </span>
                        )}
                    </div>

                    <div>
                        <span class="k-label block mb-1.5">Progresión</span>
                        <BarStrip
                            bars={section.bars}
                            chordsById={chordsById}
                            beatsPerBar={pulsosPorCompas}
                            onChangeBeats={cambiarCompas}
                            onRemove={quitarCompas}
                            onMove={moverCompas}
                            onDuplicar={duplicarCompas}
                            activeIndex={enCurso ? playhead.barIndex : -1}
                        />
                    </div>

                    <div>
                        <div class="flex items-center gap-2 mb-1.5 flex-wrap">
                            <span class="k-label">Letra</span>
                            {nombresUsados.map(nombre => (
                                <button
                                    key={nombre}
                                    onClick={() => setChordParaInsertar(nombre)}
                                    aria-pressed={chordParaInsertar === nombre}
                                    class="k-chip k2-chip-pulsable"
                                    style={chordParaInsertar === nombre
                                        ? { backgroundColor: 'var(--k-accent)', color: 'var(--k-accent-ink)', cursor: 'pointer' }
                                        : { cursor: 'pointer' }}
                                    title="Elegir este acorde para colocarlo sobre la letra"
                                >
                                    {nombre}
                                </button>
                            ))}
                        </div>

                        <LyricEditor
                            lines={section.lines}
                            chordParaInsertar={chordParaInsertar}
                            lineaActiva={enCurso ? playhead.lineIndex : -1}
                            onChange={(i, linea) => onActualizar({
                                lines: section.lines.map((l, idx) => idx === i ? linea : l)
                            })}
                            onAdd={() => onActualizar({ lines: [...section.lines, { chordLine: "", lyric: "" }] })}
                            onRemove={(i) => onActualizar({ lines: section.lines.filter((_, idx) => idx !== i) })}
                        />
                    </div>

                    <div>
                        <Campo etiqueta="Nota de la sección">
                            {(id) => <input id={id} type="text" value={section.notes} onChange={(e) => onActualizar({ notes: e.target.value })} placeholder="Ej.: entra la batería, medio tiempo" />}
                        </Campo>
                    </div>
                </div>
            );
        }

        /* ==================================================================
         * LA HOJA DE CANCIÓN
         * ==================================================================
         * Páginas A4 con la progresión, la letra con los acordes encima y un
         * diccionario de las digitaciones usadas. Es lo que se imprime y lo
         * que se exporta.
         *
         * DOS DECISIONES QUE PARECEN DETALLES Y NO LO SON:
         *
         * 1. Los colores van escritos aquí, no como tokens del tema. La hoja
         *    es OBRA, no piel: si un tema pudiera repintarla, el PNG que te
         *    descargas cambiaría según cómo tengas puesta la app. Lo que ves
         *    es lo que te llevas, y eso no puede depender del tema.
         *
         * 2. La letra va en monoespaciada. No es un gusto tipográfico: el
         *    acorde se coloca en la columna N multiplicando N por el ancho de
         *    carácter, y eso sólo es exacto si todos los caracteres miden
         *    igual. Con una proporcional, el acorde se despega de su sílaba.
         * ================================================================== */
        const HOJA = {
            ancho: 840,
            alto: 1188,
            margenX: 48,
            margenSuperior: 150,
            margenInferior: 60,

            // Colores de la obra. Los mismos que usa el diagrama por defecto,
            // para que una hoja y un diagrama impresos hagan juego.
            papel: "#ffffff",
            tinta: "#0f172a",
            tintaSuave: "#64748b",
            linea: "#cbd5e1",
            acento: "#2563eb",

            // 8,4 px es el ancho real de un carácter de 14 px en monoespaciada
            // (la proporción es 0,6). De aquí sale la posición de cada acorde.
            monoTamano: 14,
            monoAncho: 8.4,

            altoSeccion: 34,
            altoCompases: 58,
            altoVerso: 46,
            altoNota: 26,
            separacionSeccion: 20
        };

        const MONO_FAMILIA = "ui-monospace, 'Courier New', monospace";
        const SANS_FAMILIA = "Helvetica, Arial, sans-serif";

        /* Un bloque de letra: los acordes en su columna exacta y debajo el
         * verso. `beyondLyric` marca los acordes que caen más allá del final
         * del texto — pasa al acortar un verso, y dibujarlos igual sin avisar
         * deja acordes flotando sin sílaba debajo. */
        function SheetLyricBlock({ line, x, y }) {
            const alineado = Song.alignLyricBlock(line);

            return (
                <g transform={`translate(${x}, ${y})`}>
                    {alineado.marks.map((marca, i) => (
                        <text
                            key={i}
                            x={marca.col * HOJA.monoAncho}
                            y={0}
                            fontFamily={MONO_FAMILIA}
                            fontSize={HOJA.monoTamano}
                            fontWeight="700"
                            fill={marca.beyondLyric ? HOJA.tintaSuave : HOJA.acento}
                        >
                            {marca.name}
                        </text>
                    ))}
                    <text
                        x={0}
                        y={20}
                        fontFamily={MONO_FAMILIA}
                        fontSize={HOJA.monoTamano}
                        fill={HOJA.tinta}
                        xmlSpace="preserve"
                    >
                        {alineado.lyric}
                    </text>
                </g>
            );
        }

        /* La progresión de una sección: cada acorde con sus pulsos, y una
         * barra vertical donde se cierra el compás. Es la referencia que hace
         * legible una progresión sin tener que contar. */
        /* --- CÓMO SE REPARTEN LOS COMPASES EN FILAS -------------------------
         *
         * UNA función para las dos cosas que tienen que decir lo mismo: cuánto
         * alto ocupa el bloque —que lo pregunta la paginación ANTES de dibujar
         * nada— y dónde va cada celda. Separadas, la hoja se descuadra en
         * cuanto una de las dos cambie.
         *
         * Antes esto no existía: `SheetBars` hacía `return` en cuanto un compás
         * se pasaba del ancho útil, así que una progresión de doce compases se
         * imprimía con ocho y sin decirlo, que es la peor forma de estar mal
         * —la hoja parece correcta—. Y no era un `break` mal puesto que se
         * pudiera cambiar por otra cosa: el bloque tenía reservada UNA fila de
         * alto fijo y `paginateSong` ya había repartido las páginas contando
         * con eso. Hacía falta devolver el alto real a la paginación, igual que
         * hace el diccionario de acordes con `bloque.alto`.
         * -------------------------------------------------------------------- */
        const ALTO_FILA_COMPASES = 46;   // 38 de caja + 8 de respiro entre filas
        const RESPIRO_COMPASES = 12;     // lo que separa el bloque de lo que sigue

        function disponerCompases(section, song, ancho) {
            const pulsosPorCompas = Song.beatsPerBar(song.timeSignature);
            const filas = [];
            let fila = [];
            let cursor = 0;
            let acumulado = 0;

            (section.bars || []).forEach((bar, i) => {
                /* El ancho lo marca la duración: un acorde que dura el doble
                 * ocupa el doble, que es como se lee una progresión de un
                 * vistazo. Con tope en el ancho útil, para que un compás muy
                 * largo llene la fila en vez de salirse de la página. */
                const anchoCelda = Math.min(Math.max(52, bar.beats * 22), ancho);

                // No cabe: baja a la fila siguiente en vez de desaparecer.
                if (cursor + anchoCelda > ancho && fila.length > 0) {
                    filas.push(fila);
                    fila = [];
                    cursor = 0;
                }

                acumulado += bar.beats;
                fila.push({
                    i, bar, cursor, anchoCelda,
                    cierraCompas: acumulado % pulsosPorCompas === 0
                });
                cursor += anchoCelda;
            });

            if (fila.length > 0) filas.push(fila);

            // Con una sola fila da 58, que es lo que valía `HOJA.altoCompases`:
            // una progresión corta se pagina exactamente igual que antes.
            return { filas, alto: filas.length * ALTO_FILA_COMPASES + RESPIRO_COMPASES };
        }

        function SheetBars({ section, song, chordsById, x, y, ancho }) {
            const { filas } = disponerCompases(section, song, ancho);
            const piezas = [];

            filas.forEach((fila, f) => {
                const yFila = f * ALTO_FILA_COMPASES;

                fila.forEach(celda => {
                    const chord = chordsById[celda.bar.chordId];
                    const nombre = celda.bar.rest ? "—" : chord ? chord.name : "?";

                    piezas.push(
                        <g key={celda.i} transform={`translate(${celda.cursor}, ${yFila})`}>
                            <rect
                                x={0} y={0}
                                width={celda.anchoCelda - 6} height={38}
                                rx={5}
                                fill="none"
                                stroke={HOJA.linea}
                                strokeWidth="1.2"
                            />
                            <text
                                x={(celda.anchoCelda - 6) / 2} y={22}
                                textAnchor="middle"
                                fontFamily={SANS_FAMILIA}
                                fontSize="17"
                                fontWeight="800"
                                fill={HOJA.tinta}
                            >
                                {nombre}
                            </text>
                            <text
                                x={celda.anchoCelda - 12} y={33}
                                textAnchor="end"
                                fontFamily={MONO_FAMILIA}
                                fontSize="10"
                                fill={HOJA.tintaSuave}
                            >
                                {celda.bar.beats}
                            </text>
                        </g>
                    );

                    if (celda.cierraCompas) {
                        const xSep = celda.cursor + celda.anchoCelda - 3;
                        piezas.push(
                            <line
                                key={`sep-${celda.i}`}
                                x1={xSep} y1={yFila + 2}
                                x2={xSep} y2={yFila + 36}
                                stroke={HOJA.tinta}
                                strokeWidth="1.5"
                            />
                        );
                    }
                });
            });

            return <g transform={`translate(${x}, ${y})`}>{piezas}</g>;
        }

        /* La página de teoría: qué notas tiene la tonalidad y qué acordes
         * salen de ella. Sólo se puede dibujar si la tonalidad está ELEGIDA;
         * en modo libre no hay de dónde sacarla. */
        /* --- EL MÁSTIL ENTERO, EN HORIZONTAL -------------------------------
         *
         * Del traste 0 al 24, con todas las notas de la tonalidad. Es la única
         * vista del proyecto que no es vertical, y lo es a propósito: en una
         * hoja A4 apaisar el mástil es lo que permite meter veinticuatro
         * trastes sin que quepan cuatro.
         *
         * Tinta fija de `HOJA`, como todo lo que se imprime: es obra.
         *
         * La afinación sale del primer acorde de la canción, porque la canción
         * no guarda ninguna: los acordes sí, y son suyos. Sin acordes todavía,
         * guitarra estándar.
         * ------------------------------------------------------------------ */
        function SheetNeckMap({ keyRoot, intervalos, afinacion, x, y, ancho }) {
            const est = useDiagramStyle();
            const k = est.dotRadius / 10;
            const lw = Math.min(est.lineWidth / 1.5, 2.5);

            const TRASTES = 24;
            const cuerdas = afinacion.length;

            const anchoTraste = ancho / (TRASTES + 1);
            const altoCuerda = 19;
            const alto = (cuerdas - 1) * altoCuerda;

            // La cejuela cae tras la columna del 0, que es la cuerda al aire.
            const xTraste = (f) => x + (f + 1) * anchoTraste;
            const xNota = (f) => x + (f + 0.5) * anchoTraste;
            // La cuerda 0 es la más grave y se dibuja ABAJO, como en un mástil
            // apaisado visto de frente.
            const yCuerda = (s) => y + (cuerdas - 1 - s) * altoCuerda;

            const enLaEscala = (pc) => intervalos.some(iv => (keyRoot + iv) % 12 === pc);

            const puntos = [];
            for (let s = 0; s < cuerdas; s++) {
                const base = parseNoteToSemi(afinacion[s]);
                for (let f = 0; f <= TRASTES; f++) {
                    const pc = (base + f) % 12;
                    if (!enLaEscala(pc)) continue;
                    puntos.push({ s, f, pc, tonica: pc === keyRoot });
                }
            }

            return (
                <g>
                    {/* El fondo del mástil. Sin él, con un estilo de fondo
                        oscuro el mapa quedaría invisible sobre el papel blanco
                        de la hoja. El margen de la izquierda cubre los nombres
                        de cuerda, que se dibujan fuera de la rejilla. */}
                    <rect
                        x={x - 24} y={y - 10}
                        width={ancho + 32} height={alto + 28}
                        rx="6"
                        fill={est.backgroundColor}
                    />

                    {/* Cuerdas */}
                    {Array.from({ length: cuerdas }).map((_, s) => (
                        <line
                            key={`c-${s}`}
                            x1={x} y1={yCuerda(s)}
                            x2={x + ancho} y2={yCuerda(s)}
                            stroke={est.gridColor} strokeWidth={1.2 * lw}
                        />
                    ))}

                    {/* Trastes. El 0 lleva la cejuela, gruesa. */}
                    {Array.from({ length: TRASTES + 1 }).map((_, f) => (
                        <line
                            key={`t-${f}`}
                            x1={xTraste(f)} y1={y}
                            x2={xTraste(f)} y2={y + alto}
                            stroke={est.gridColor}
                            strokeWidth={(f === 0 ? 2.4 : 0.8) * lw} strokeOpacity={f === 0 ? 1 : 0.45}
                        />
                    ))}

                    {/* Los números de traste que un guitarrista busca con la vista */}
                    {[3, 5, 7, 9, 12, 15, 17, 19, 21, 24].map(f => (
                        <text
                            key={`n-${f}`}
                            x={xNota(f)} y={y + alto + 13}
                            textAnchor="middle"
                            fontFamily={est.fontFamily} fontSize="8"
                            fill={est.textColor}
                            opacity={f === 12 || f === 24 ? 1 : 0.65}
                            fontWeight={f === 12 || f === 24 ? "700" : "400"}
                        >
                            {f}
                        </text>
                    ))}

                    {/* Las cuerdas, por su nombre, a la izquierda */}
                    {afinacion.map((nota, s) => (
                        <text
                            key={`e-${s}`}
                            x={x - 6} y={yCuerda(s) + 3}
                            textAnchor="end"
                            fontFamily={est.fontFamily} fontSize="8" fontWeight="700"
                            fill={est.textColor} opacity="0.65"
                        >
                            {nota}
                        </text>
                    ))}

                    {puntos.map((p, i) => (
                        <g key={`p-${i}`}>
                            <circle
                                cx={xNota(p.f)} cy={yCuerda(p.s)}
                                /* Con tope, como en la miniatura: 24 trastes en
                                   744 px dan ~29 px de columna, y un punto más
                                   gordo que eso se come al vecino. */
                                r={Math.min(7.6 * k, anchoTraste * 0.46)}
                                fill={p.tonica ? est.intervalColors["1"] : est.backgroundColor}
                                stroke={p.tonica ? est.intervalColors["1"] : est.gridColor}
                                strokeWidth={1 * lw}
                            />
                            <text
                                x={xNota(p.f)} y={yCuerda(p.s) + 2.6}
                                textAnchor="middle"
                                fontFamily={est.fontFamily} fontSize="6.4" fontWeight="700"
                                fill={p.tonica ? est.dotTextColor : est.textColor}
                            >
                                {NOTE_NAMES[p.pc]}
                            </text>
                        </g>
                    ))}
                </g>
            );
        }

        function SheetTheoryPage({ song, indice, total, chordLibrary, oculta }) {
            const escala = SCALE_PRESETS.find(e => e.id === song.keyScale) || SCALE_PRESETS[0];
            const notas = window.KharoTheory.scaleNotes(song.keyRoot, escala.intervals);
            const grados = window.KharoTheory.diatonicChords(song.keyRoot, escala.intervals);
            const nombreTonalidad = NOTE_NAMES[song.keyRoot] + " " + escala.name;

            /* Los acordes que ESTA canción usa. Se calculan antes que nada
             * porque de ellos salen las dos cosas de abajo. */
            const usados = [];
            (song.sections || []).forEach(sec => (sec.bars || []).forEach(b => {
                if (usados.indexOf(b.chordId) === -1) usados.push(b.chordId);
            }));
            const acordesDeLaCancion = usados
                .map(id => (chordLibrary || []).find(c => c.id === id))
                .filter(Boolean);

            /* La afinación sale de los acordes de la canción, no del primero de
             * la biblioteca: con un acorde de ukelele guardado el primero, el
             * mástil horizontal de una canción de guitarra salía con cuatro
             * cuerdas. La biblioteca queda de recurso para una canción que
             * todavía no usa ninguno. */
            const conAfinacion =
                acordesDeLaCancion.find(c => Array.isArray(c.tuning) && c.tuning.length > 0)
                || (chordLibrary || []).find(c => Array.isArray(c.tuning) && c.tuning.length > 0);
            const afinacion = conAfinacion ? conAfinacion.tuning : ["E", "A", "D", "G", "B", "E"];

            /* Los acordes de la canción que NO son de la tonalidad, con la
             * lectura que les hayas puesto. Es la mitad de la explicación: los
             * grados dicen de qué está hecha la tonalidad, y esto dice qué hay
             * en la canción que no sale de ella. */
            const deFuera = acordesDeLaCancion
                .map(chord => {
                    const info = window.KharoTheory.identifyChordFromVoicing(chord);
                    if (!info || !info.intervals) return null;
                    const a = window.KharoTheory.analyzeChordInKey(info.rootSemi, info.intervals, song.keyRoot, escala.intervals);
                    if (a.diatonico !== false) return null;
                    const puesto = (song.harmony || {})[chord.id];
                    return {
                        nombre: chord.name,
                        lectura: (puesto && puesto.funcion)
                            || (a.sugerencias[0] ? a.sugerencias[0].etiqueta : "fuera de la tonalidad"),
                        nota: (puesto && puesto.nota) || "",
                        fuera: a.notasDeFuera.join(" ")
                    };
                })
                .filter(Boolean);

            return (
                <svg
                    id={`song-sheet-page-${indice}`}
                    data-song-sheet="1"
                    width={HOJA.ancho}
                    height={HOJA.alto}
                    viewBox={`0 0 ${HOJA.ancho} ${HOJA.alto}`}
                    class={`k-sheet-page${oculta ? " k11-pagina-oculta" : ""}`}
                >
                    <rect width={HOJA.ancho} height={HOJA.alto} fill={HOJA.papel} />

                    <text x={HOJA.margenX} y={80} fontFamily={SANS_FAMILIA} fontSize="13" fontWeight="700" fill={HOJA.tintaSuave}>
                        {song.title || "Sin título"}
                    </text>
                    <rect x={HOJA.margenX} y={92} width={HOJA.ancho - HOJA.margenX * 2} height={1} fill={HOJA.linea} />

                    <text x={HOJA.margenX} y={140} fontFamily={SANS_FAMILIA} fontSize="26" fontWeight="800" fill={HOJA.tinta}>
                        {nombreTonalidad}
                    </text>

                    {/* Las notas de la tonalidad */}
                    <text x={HOJA.margenX} y={182} fontFamily={SANS_FAMILIA} fontSize="11" fontWeight="700" letterSpacing="1" fill={HOJA.tintaSuave}>
                        NOTAS
                    </text>
                    {notas.map((nota, i) => (
                        <g key={i} transform={`translate(${HOJA.margenX + i * 62}, 196)`}>
                            <rect width="52" height="40" rx="5" fill="none" stroke={HOJA.linea} strokeWidth="1.2" />
                            <text x="26" y="20" textAnchor="middle" fontFamily={SANS_FAMILIA} fontSize="17" fontWeight="800" fill={HOJA.tinta}>{nota}</text>
                            <text x="26" y="33" textAnchor="middle" fontFamily={MONO_FAMILIA} fontSize="9" fill={HOJA.tintaSuave}>{i + 1}</text>
                        </g>
                    ))}

                    {/* Los grados, con su séptima y su FUNCIÓN */}
                    <text x={HOJA.margenX} y={286} fontFamily={SANS_FAMILIA} fontSize="11" fontWeight="700" letterSpacing="1" fill={HOJA.tintaSuave}>
                        GRADOS, CON SU SÉPTIMA Y SU FUNCIÓN
                    </text>
                    {grados.map((g, i) => (
                        <g key={i} transform={`translate(${HOJA.margenX}, ${302 + i * 50})`}>
                            <rect width={HOJA.ancho - HOJA.margenX * 2} height="44" rx="5" fill="none" stroke={HOJA.linea} strokeWidth="1" />
                            <text x="16" y="27" fontFamily={SANS_FAMILIA} fontSize="16" fontWeight="800" fill={HOJA.acento}>{g.romano}</text>
                            <text x="66" y="27" fontFamily={SANS_FAMILIA} fontSize="16" fontWeight="800" fill={HOJA.tinta}>{g.septima}</text>
                            <text x="176" y="20" fontFamily={SANS_FAMILIA} fontSize="11" fill={HOJA.tintaSuave}>{g.triada}</text>
                            <text x="176" y="34" fontFamily={MONO_FAMILIA} fontSize="10" fill={HOJA.tintaSuave}>{g.notas.join("  ")}</text>

                            {/* La función: qué papel cumple. Es lo que convierte
                                una lista de acordes en una explicación. */}
                            <text x="316" y="20" fontFamily={SANS_FAMILIA} fontSize="11" fontWeight="700" fill={HOJA.tinta}>
                                {g.funcion.familia}
                            </text>
                            <text x="316" y="34" fontFamily={SANS_FAMILIA} fontSize="9.5" fill={HOJA.tintaSuave}>
                                {g.funcion.nombre}
                            </text>

                            {/* Los suspendidos, con su función también: un sus
                                cambia la tercera, no el sitio donde vive. */}
                            <text x={HOJA.ancho - HOJA.margenX * 2 - 16} y="20" textAnchor="end" fontFamily={SANS_FAMILIA} fontSize="10.5" fill={HOJA.tinta}>
                                {g.sus.filter(x => x.diatonico).map(x => x.nombre).join("   ") || "sin suspendidos en la tonalidad"}
                            </text>
                            <text x={HOJA.ancho - HOJA.margenX * 2 - 16} y="34" textAnchor="end" fontFamily={SANS_FAMILIA} fontSize="9" fill={HOJA.tintaSuave}>
                                {g.sus.some(x => x.diatonico) ? `mismo sitio: ${g.funcion.familia.toLowerCase()}` : ""}
                            </text>
                        </g>
                    ))}

                    <text x={HOJA.margenX} y={676} fontFamily={SANS_FAMILIA} fontSize="9" fontStyle="italic" fill={HOJA.tintaSuave}>
                        Los suspendidos de la derecha son los que sólo usan notas de la tonalidad. La función va por el
                        sitio que ocupa el grado, no por si el acorde es mayor o menor.
                    </text>

                    {/* El mástil entero */}
                    <text x={HOJA.margenX} y={716} fontFamily={SANS_FAMILIA} fontSize="11" fontWeight="700" letterSpacing="1" fill={HOJA.tintaSuave}>
                        LA TONALIDAD EN TODO EL MÁSTIL
                    </text>
                    <SheetNeckMap
                        keyRoot={song.keyRoot}
                        intervalos={escala.intervals}
                        afinacion={afinacion}
                        x={HOJA.margenX + 16}
                        y={736}
                        ancho={HOJA.ancho - HOJA.margenX * 2 - 16}
                    />

                    {/* Los acordes que vienen de fuera */}
                    {deFuera.length > 0 && (
                        <g>
                            <text x={HOJA.margenX} y={900} fontFamily={SANS_FAMILIA} fontSize="11" fontWeight="700" letterSpacing="1" fill={HOJA.tintaSuave}>
                                ACORDES DE FUERA DE LA TONALIDAD
                            </text>
                            {deFuera.slice(0, 6).map((c, i) => (
                                <g key={i} transform={`translate(${HOJA.margenX}, ${914 + i * 38})`}>
                                    <rect width={HOJA.ancho - HOJA.margenX * 2} height="32" rx="5" fill="none" stroke={HOJA.linea} strokeWidth="1" />
                                    <text x="16" y="21" fontFamily={SANS_FAMILIA} fontSize="14" fontWeight="800" fill={HOJA.tinta}>{c.nombre}</text>
                                    <text x="130" y="21" fontFamily={SANS_FAMILIA} fontSize="12" fontWeight="700" fill={HOJA.acento}>{c.lectura}</text>
                                    <text x="300" y="21" fontFamily={SANS_FAMILIA} fontSize="10" fill={HOJA.tintaSuave}>
                                        {c.nota || (c.fuera ? `notas de fuera: ${c.fuera}` : "")}
                                    </text>
                                </g>
                            ))}
                        </g>
                    )}

                    <text x={HOJA.ancho / 2} y={HOJA.alto - 28} textAnchor="middle" fontFamily={SANS_FAMILIA} fontSize="10" fill={HOJA.tintaSuave}>
                        {indice + 1} / {total}   ·   Kharo Studio
                    </text>
                </svg>
            );
        }

        /* 0.11 · La columna de la letra bajo un punto de la pantalla. La hoja
         * se dibuja en monoespaciada: columna = (x − margen) / ancho de
         * carácter, con x pasada a coordenadas del SVG (la hoja se ve
         * escalada). */
        function columnaEnHoja(pagina, clientX) {
            const svg = document.getElementById(`song-sheet-page-${pagina}`);
            if (!svg || !svg.getScreenCTM) return 0;
            const pt = svg.createSVGPoint();
            pt.x = clientX;
            pt.y = 0;
            const local = pt.matrixTransform(svg.getScreenCTM().inverse());
            return Math.max(0, Math.round((local.x - HOJA.margenX) / HOJA.monoAncho));
        }

        /* `paginaVisible`: en la mesa de Letra se ve una página cada vez; las
         * demás siguen en el DOM (exportar las necesita) con una clase que las
         * esconde y que no viaja al archivo.
         * `edicion`: la capa de la pantalla (elegir sección, soltar acordes).
         * Todo lo suyo va marcado `data-no-exportar`. */
        function SongSheet({ song, chordLibrary, paginaVisible, edicion }) {
            const chordsById = {};
            chordLibrary.forEach(c => { chordsById[c.id] = c; });

            // El diccionario sólo trae los acordes que la canción usa de
            // verdad, no la biblioteca entera.
            const usados = [];
            song.sections.forEach(s => s.bars.forEach(b => {
                if (chordsById[b.chordId] && usados.indexOf(b.chordId) === -1) usados.push(b.chordId);
            }));

            const anchoUtil = HOJA.ancho - HOJA.margenX * 2;
            /* Los acordes del diccionario son el diagrama del Taller en
             * pequeño. Todos van a la misma escala, y la fila mide lo que el
             * más alto (el que tiene más trastes). */
            const est = useDiagramStyle();
            const anchoMini = 128;
            const escenasDiccionario = {};
            usados.forEach(id => {
                const c = chordsById[id];
                escenasDiccionario[id] = escenaDeAcorde(c, song.chordLabels, baseDeGradosDe(c, song));
            });
            const altoMini = usados.reduce((m, id) => {
                const medida = medidaDeEscena(escenasDiccionario[id], est);
                return Math.max(m, Math.round(anchoMini * medida.alto / medida.ancho));
            }, 0);
            const porFila = Math.floor(anchoUtil / (anchoMini + 12));
            const filasDiccionario = usados.length > 0 ? Math.ceil(usados.length / porFila) : 0;
            const altoDiccionario = filasDiccionario * (altoMini + 14) + (filasDiccionario ? 24 : 0);

            const paginas = Song.paginateSong(
                song,
                {
                    pageHeight: HOJA.alto,
                    marginTop: HOJA.margenSuperior,
                    marginBottom: HOJA.margenInferior,
                    sectionHeader: HOJA.altoSeccion,
                    /* Como FUNCIÓN: el alto de la progresión depende de cuántas
                     * filas necesite, y sólo quien la dispone lo sabe. */
                    barsRow: (section) => disponerCompases(section, song, anchoUtil).alto,
                    lyricBlock: HOJA.altoVerso,
                    notesLine: HOJA.altoNota,
                    sectionGap: HOJA.separacionSeccion
                },
                usados.length > 0
                    ? [{ tipo: "diccionario", ids: usados, alto: altoDiccionario }]
                    : []
            );

            // La hoja de teoría, si está activada y la tonalidad está elegida,
            // va después de las páginas de la canción.
            const conTeoria = song.showTheorySheet && song.keyRoot !== null;
            const totalPaginas = paginas.length + (conTeoria ? 1 : 0);

            return (
                <div class="space-y-4">
                    {paginas.map((pagina, indicePagina) => {
                        let y = HOJA.margenSuperior;
                        // 0.11: dónde cae cada bloque, para la capa de edición.
                        const zonas = [];

                        const contenido = pagina.bloques.map((bloque, i) => {
                            const yBloque = y;
                            if (edicion && bloque.section) {
                                const alto = bloque.tipo === "seccion" ? [-16, 12]
                                    : bloque.tipo === "compases" ? [-4, (bloque.alto || HOJA.altoCompases) - 4]
                                    : bloque.tipo === "letra" ? [0, HOJA.altoVerso - 4]
                                    : [-6, 14];
                                zonas.push({ tipo: bloque.tipo, sec: bloque.section.id, linea: bloque.indice, y0: yBloque + alto[0], y1: yBloque + alto[1] });
                            }

                            if (bloque.tipo === "diccionario") {
                                y += bloque.alto;
                                return (
                                    <g key={i}>
                                        <text
                                            x={HOJA.margenX} y={yBloque}
                                            fontFamily={SANS_FAMILIA}
                                            fontSize="11"
                                            fontWeight="700"
                                            letterSpacing="1"
                                            fill={HOJA.tintaSuave}
                                        >
                                            ACORDES
                                        </text>
                                        {bloque.ids.map((id, k) => {
                                            const fila = Math.floor(k / porFila);
                                            const columna = k % porFila;
                                            return (
                                                <g
                                                    key={id}
                                                    transform={`translate(${HOJA.margenX + columna * (anchoMini + 12)}, ${yBloque + 14 + fila * (altoMini + 14)})`}
                                                >
                                                    <DiagramaKharo
                                                        escena={escenasDiccionario[id]}
                                                        ancho={anchoMini}
                                                        alto={altoMini}
                                                    />
                                                </g>
                                            );
                                        })}
                                    </g>
                                );
                            }

                            if (bloque.tipo === "seccion") {
                                const s = bloque.section;
                                /* Con `song.customRhythms`. `getRhythm` busca primero
                                   entre los patrones propios, pero SÓLO si se los pasan;
                                   sin ellos no encontraba el id y caía al de fábrica, así
                                   que la canción sonaba con tu rasgueo y la hoja decía
                                   «Negras». Era el único sitio del proyecto donde se
                                   llamaba con un solo argumento. */
                                const ritmo = Song.getRhythm(s.rhythmId || song.rhythmId, song.customRhythms);
                                const detalle = [
                                    s.repeats > 1 ? `×${s.repeats}` : null,
                                    ritmo.name,
                                    s.bpm ? `${s.bpm} bpm` : null
                                ].filter(Boolean).join("  ·  ");

                                y += HOJA.altoSeccion;
                                return (
                                    <g key={i}>
                                        <rect
                                            x={HOJA.margenX} y={yBloque - 13}
                                            width={Math.max(64, s.name.length * 8 + 18)} height={20}
                                            rx={4}
                                            fill={HOJA.tinta}
                                        />
                                        <text
                                            x={HOJA.margenX + 9} y={yBloque + 1}
                                            fontFamily={SANS_FAMILIA}
                                            fontSize="11"
                                            fontWeight="700"
                                            letterSpacing="0.5"
                                            fill={HOJA.papel}
                                        >
                                            {s.name.toUpperCase()}
                                        </text>
                                        <text
                                            x={HOJA.margenX + Math.max(64, s.name.length * 8 + 18) + 12} y={yBloque + 1}
                                            fontFamily={SANS_FAMILIA}
                                            fontSize="10"
                                            fill={HOJA.tintaSuave}
                                        >
                                            {detalle}
                                        </text>
                                    </g>
                                );
                            }

                            if (bloque.tipo === "compases") {
                                // El alto real, el mismo que se le dio a la paginación.
                                y += bloque.alto || HOJA.altoCompases;
                                return (
                                    <SheetBars
                                        key={i}
                                        section={bloque.section}
                                        song={song}
                                        chordsById={chordsById}
                                        x={HOJA.margenX}
                                        y={yBloque}
                                        ancho={anchoUtil}
                                    />
                                );
                            }

                            if (bloque.tipo === "letra") {
                                y += HOJA.altoVerso;
                                return (
                                    <SheetLyricBlock
                                        key={i}
                                        line={bloque.line}
                                        x={HOJA.margenX}
                                        y={yBloque + 14}
                                    />
                                );
                            }

                            if (bloque.tipo === "nota") {
                                y += HOJA.altoNota;
                                return (
                                    <text
                                        key={i}
                                        x={HOJA.margenX} y={yBloque + 8}
                                        fontFamily={SANS_FAMILIA}
                                        fontSize="11"
                                        fontStyle="italic"
                                        fill={HOJA.tintaSuave}
                                    >
                                        {bloque.section.notes}
                                    </text>
                                );
                            }

                            return null;
                        });

                        return (
                            <svg
                                key={indicePagina}
                                id={`song-sheet-page-${indicePagina}`}
                                data-song-sheet="1"
                                width={HOJA.ancho}
                                height={HOJA.alto}
                                viewBox={`0 0 ${HOJA.ancho} ${HOJA.alto}`}
                                class={`k-sheet-page${paginaVisible !== undefined && paginaVisible !== indicePagina ? " k11-pagina-oculta" : ""}`}
                            >
                                <rect width={HOJA.ancho} height={HOJA.alto} fill={HOJA.papel} />

                                {/* Cabecera: completa en la portada, discreta en el resto */}
                                {indicePagina === 0 ? (
                                    <g>
                                        <text
                                            x={HOJA.ancho / 2} y={78}
                                            textAnchor="middle"
                                            fontFamily={SANS_FAMILIA}
                                            fontSize="40"
                                            fontWeight="800"
                                            fill={HOJA.tinta}
                                        >
                                            {song.title || "Sin título"}
                                        </text>
                                        <text
                                            x={HOJA.margenX} y={110}
                                            fontFamily={SANS_FAMILIA}
                                            fontSize="12"
                                            fill={HOJA.tintaSuave}
                                        >
                                            {[
                                                song.key ? `Tonalidad: ${song.key}` : null,
                                                `${song.bpm} bpm`,
                                                song.timeSignature,
                                                Song.formatDuration(Song.songSeconds(song))
                                            ].filter(Boolean).join("   ·   ")}
                                        </text>
                                        {song.notes && (
                                            <text
                                                x={HOJA.ancho - HOJA.margenX} y={110}
                                                textAnchor="end"
                                                fontFamily={SANS_FAMILIA}
                                                fontSize="11"
                                                fontStyle="italic"
                                                fill={HOJA.tintaSuave}
                                            >
                                                {song.notes}
                                            </text>
                                        )}
                                        <rect
                                            x={HOJA.margenX} y={122}
                                            width={anchoUtil} height={2}
                                            fill={HOJA.tinta}
                                        />
                                    </g>
                                ) : (
                                    <g>
                                        <text
                                            x={HOJA.margenX} y={80}
                                            fontFamily={SANS_FAMILIA}
                                            fontSize="13"
                                            fontWeight="700"
                                            fill={HOJA.tintaSuave}
                                        >
                                            {song.title || "Sin título"}
                                        </text>
                                        <rect
                                            x={HOJA.margenX} y={92}
                                            width={anchoUtil} height={1}
                                            fill={HOJA.linea}
                                        />
                                    </g>
                                )}

                                {contenido}

                                {edicion && (() => {
                                    const deLaSeccion = zonas.filter(z => z.sec === edicion.seccionId);
                                    const d = edicion.destino;
                                    const sobreLinea = d && d.soltar === "letra" && Number(d.pagina) === indicePagina
                                        ? zonas.find(z => z.tipo === "letra" && z.sec === d.seccion && String(z.linea) === String(d.linea))
                                        : null;
                                    const col = sobreLinea ? columnaEnHoja(indicePagina, d.x) : 0;
                                    return (
                                        <g data-no-exportar="1">
                                            {deLaSeccion.length > 0 && (
                                                <rect
                                                    data-marco-seleccion="1"
                                                    x={HOJA.margenX - 12} y={Math.min(...deLaSeccion.map(z => z.y0)) - 4}
                                                    width={anchoUtil + 24} height={Math.max(...deLaSeccion.map(z => z.y1)) - Math.min(...deLaSeccion.map(z => z.y0)) + 8}
                                                    rx={6} fill="rgba(37, 99, 235, 0.04)" stroke={HOJA.acento} strokeWidth="1.5" strokeDasharray="6 4"
                                                />
                                            )}
                                            {zonas.map((z, k) => (
                                                <rect
                                                    key={k}
                                                    x={HOJA.margenX - 12} y={z.y0}
                                                    width={anchoUtil + 24} height={Math.max(4, z.y1 - z.y0)}
                                                    fill="transparent"
                                                    style={{ cursor: "pointer" }}
                                                    data-soltar={z.tipo === "letra" ? "letra" : "hoja"}
                                                    data-seccion={z.sec}
                                                    data-linea={z.tipo === "letra" ? z.linea : undefined}
                                                    data-pagina={indicePagina}
                                                    onClick={() => edicion.onElegir(z.sec, z.tipo === "letra" ? z.linea : null)}
                                                />
                                            ))}
                                            {sobreLinea && (
                                                <g transform={`translate(${HOJA.margenX + col * HOJA.monoAncho}, ${sobreLinea.y0})`} style={{ pointerEvents: "none" }}>
                                                    <rect x={-1.5} y={2} width={3} height={36} rx={1.5} fill={HOJA.acento} />
                                                    <rect x={-4} y={2} width={8} height={3} fill={HOJA.acento} />
                                                </g>
                                            )}
                                        </g>
                                    );
                                })()}

                                <text
                                    x={HOJA.ancho / 2} y={HOJA.alto - 28}
                                    textAnchor="middle"
                                    fontFamily={SANS_FAMILIA}
                                    fontSize="10"
                                    fill={HOJA.tintaSuave}
                                >
                                    {indicePagina + 1} / {totalPaginas}   ·   Kharo Studio
                                </text>
                            </svg>
                        );
                    })}

                    {conTeoria && (
                        <SheetTheoryPage song={song} indice={paginas.length} total={totalPaginas} chordLibrary={chordLibrary} oculta={paginaVisible !== undefined && paginaVisible !== paginas.length} />
                    )}
                </div>
            );
        }

        /* ==================================================================
         * EL APARTADO CANCIÓN
         * ==================================================================
         * Monta la canción entera: cabecera, biblioteca de acordes, secciones
         * y reproducción. Las funciones que tocan el modelo viven aquí y no en
         * App() para que el estudio de diagramas y la canción compartan sólo lo
         * imprescindible.
         * ================================================================== */
        /* ==================================================================
         * 0.11 · CANCIÓN EN CUATRO PASOS
         * ==================================================================
         * Del wireframe wireframes-cancion-flujo-2.html: Estructura › Letra y
         * hoja › Ritmo › Tocar, con los pasos en la base, la biblioteca a la
         * izquierda y una pedalera propia a la derecha, igual en los cuatro.
         * Fase 1: el armazón. Dentro de cada paso siguen los editores de
         * siempre (SectionCard, StrumEditor, SongSheet); las pistas, la hoja
         * editable y el atril llegan en las fases siguientes.
         * ================================================================== */
        const PASOS_CANCION = [
            { id: "estructura", label: "Estructura", ayuda: "Ordena las secciones y ponles acordes.", foco: ["tonalidad", "tempo"] },
            { id: "hoja", label: "Letra y hoja", ayuda: "Escribe la letra y coloca los acordes sobre la sílaba.", foco: ["tonalidad", "etiqueta"] },
            { id: "ritmo", label: "Ritmo", ayuda: "Elige el ritmo de la canción o compón el tuyo.", foco: ["tempo", "ritmo"] },
            { id: "tocar", label: "Tocar", ayuda: "Dale al play: todo lo que armaste suena aquí.", foco: ["looper", "ensayo"] }
        ];
        const CLAVE_CANCION_V11 = "kharo.v11.cancion";
        const leerCancionV11 = () => {
            try { return JSON.parse(localStorage.getItem(CLAVE_CANCION_V11)) || {}; } catch (e) { return {}; }
        };
        const guardarCancionV11 = (parche) => {
            try { localStorage.setItem(CLAVE_CANCION_V11, JSON.stringify({ ...leerCancionV11(), ...parche })); } catch (e) { /* sin almacenamiento */ }
        };

        /* El color de una sección sale de su nombre (los de siempre tienen el
         * suyo) y, si no se reconoce, de su sitio en la canción. */
        /* 2026-10-07: colores planos; el lima ya no es del coro, queda para
         * marcar lo que suena. */
        const COLORES_SECCION = [
            [/^intro/i, "#8B93A1"], [/^(verso|estrofa)/i, "#4C7DFF"], [/^(coro|estribillo)/i, "#E5484D"],
            [/^(pre|precoro)/i, "#8B6CEF"], [/^puente/i, "#F0882E"], [/^(remate|cierre)/i, "#E2508A"],
            [/^(interludio|instrumental)/i, "#6C7A96"], [/^(final|outro|coda)/i, "#1FB5C9"], [/^solo/i, "#E8B820"]
        ];
        const COLORES_SECCION_LIBRES = ["#E2508A", "#1FB5C9", "#F0882E", "#8B93A1"];
        const colorDeSeccion = (s, i) => {
            const nombre = ((s && s.name) || "").trim();
            const hallado = COLORES_SECCION.find(([re]) => re.test(nombre));
            return hallado ? hallado[1] : COLORES_SECCION_LIBRES[i % COLORES_SECCION_LIBRES.length];
        };

        /* «Canciones ▾»: un botón con texto que abre el mismo menú que el «⋯». */
        function MenuCanciones({ etiqueta, opciones }) {
            const [pos, setPos] = React.useState(null);
            const ref = React.useRef(null);
            const cerrar = () => { setPos(null); if (ref.current) ref.current.focus(); };
            return (
                <React.Fragment>
                    <button
                        ref={ref}
                        type="button"
                        class="k-btn k-btn--ghost k11-chico"
                        aria-haspopup="menu"
                        aria-expanded={!!pos}
                        onClick={() => { if (pos) { cerrar(); return; } const r = ref.current.getBoundingClientRect(); setPos({ x: r.left, y: r.bottom + 4 }); }}
                    >
                        {etiqueta} ▾
                    </button>
                    {pos && <MenuContextualAccesible x={pos.x} y={pos.y} titulo="Canciones" opciones={opciones} onCerrar={cerrar} />}
                </React.Fragment>
            );
        }

        // «Pop (D · DU · UDU)» → «Pop». El largo queda en el title.
        const nombreCortoRitmo = (r) => (r ? r.name.replace(/\s*\([^)]*\)\s*$/, "") : "—");

        /* Un patrón en casillas de corchea: «d» abajo, «u» arriba, «p»
         * punteo, "" silencio. Vale para los de fábrica (eventos) y para los
         * tuyos (rejilla); en semicorcheas dos golpes caen en la misma
         * casilla y se queda el primero, que para un dibujo de 8 basta. */
        function trazosDeRitmo(ritmo) {
            const n = (ritmo.beats || 4) * 2;
            const casillas = new Array(n).fill("");
            Song.rhythmEvents(ritmo).forEach(ev => {
                const i = Math.round(ev.at * 2);
                if (i < 0 || i >= n || casillas[i]) return;
                casillas[i] = ev.pick !== undefined ? "p" : ev.dir === "up" ? "u" : "d";
            });
            return casillas;
        }

        function TrazosRitmo({ ritmo, lcd }) {
            const casillas = trazosDeRitmo(ritmo);
            return (
                <div class={lcd ? "k11-lcd8" : "k11-trazos"} style={{ gridTemplateColumns: `repeat(${casillas.length}, 1fr)` }} aria-hidden="true">
                    {casillas.map((t, i) => (
                        <i key={i} class={t ? `k11-t--${t}` : ""}>{lcd ? "" : (t === "d" ? "↓" : t === "u" ? "↑" : t === "p" ? "•" : "")}</i>
                    ))}
                </div>
            );
        }

        /* La biblioteca de la izquierda. En Estructura y en Letra, tus
         * acordes; en Ritmo, tus ritmos. En Tocar no está. */
        function BibliotecaCancion({ paso, chords, song, destino, onAnadirAcorde, onEscucharAcorde, onIrAcordes, onElegirRitmo, onComponer, onPrepararArrastre, recienSoltado }) {
            const [filtro, setFiltro] = useState("");
            // Con el dedo no se puede arrastrar (es el gesto del scroll): ahí
            // tocar sí añade. Con el ratón, el clic solo hace sonar el acorde.
            const ultimoPuntero = React.useRef("mouse");

            if (paso === "ritmo") {
                const ritmos = Song.RHYTHM_PATTERNS.concat(song.customRhythms || []);
                return (
                    <div class="k11-lat">
                        <div class="k11-lat__cab"><span class="k-label">Tus ritmos · {ritmos.length}</span></div>
                        <div class="k11-lat__ritmos">
                            {ritmos.map(r => (
                                <button
                                    key={r.id}
                                    type="button"
                                    class={`k11-ritmo${r.id === song.rhythmId ? " k11-ritmo--sel" : ""}${r.propio ? " k11-ritmo--propio" : ""}`}
                                    aria-pressed={r.id === song.rhythmId}
                                    title={`${r.description || r.name} Arrástralo sobre una sección, o tócalo para toda la canción.`}
                                    onPointerDown={(e) => onPrepararArrastre && onPrepararArrastre(e, { tipo: "ritmo", id: r.id }, nombreCortoRitmo(r))}
                                    onClick={() => { if (recienSoltado && recienSoltado()) return; onElegirRitmo(r.id); }}
                                >
                                    <b>{nombreCortoRitmo(r)}</b>
                                    <TrazosRitmo ritmo={r} />
                                </button>
                            ))}
                        </div>
                        <button type="button" class="k-btn k-btn--outline k11-chico" onClick={onComponer}>+ Componer un ritmo</button>
                        <span class="k11-lat__nota">Arrástralo al carril Ritmo para una sección, o sobre un acorde (Acordes o Rasgueo) para ese acorde. Tocarlo lo pone en toda la canción.</span>
                    </div>
                );
            }

            const texto = filtro.trim().toLowerCase();
            const visibles = texto ? chords.filter(c => (c.name || "").toLowerCase().includes(texto)) : chords;
            return (
                <div class="k11-lat">
                    <div class="k11-lat__cab"><span class="k-label">Tus acordes · {chords.length}</span></div>
                    {chords.length > 6 && (
                        <input type="search" class="k-field k11-buscar" placeholder="Buscar" aria-label="Buscar entre tus acordes" value={filtro} onChange={(e) => setFiltro(e.target.value)} />
                    )}
                    {chords.length === 0 ? (
                        <p class="k11-lat__nota">Aquí van a vivir tus acordes. Arma uno en Acordes y toca «Guardar acorde».</p>
                    ) : (
                        <div class="k11-rejilla">
                            {visibles.map(c => (
                                <button
                                    key={c.id}
                                    type="button"
                                    class="k11-ficha"
                                    title={paso === "estructura" ? `${c.name}: arrástralo a la pista para ponerlo; clic para oírlo` : `${c.name}: arrástralo sobre la letra; clic para oírlo`}
                                    onPointerDown={(e) => { ultimoPuntero.current = e.pointerType; if (onPrepararArrastre) onPrepararArrastre(e, { tipo: "acorde", chord: c }, c.name); }}
                                    onClick={() => {
                                        if (recienSoltado && recienSoltado()) return;
                                        if (ultimoPuntero.current === "touch") onAnadirAcorde(c);
                                        else onEscucharAcorde(c);
                                    }}
                                >
                                    <span class="k11-ficha__hoja"><DiagramaKharo escena={escenaDeAcorde(c, "dedos", null)} /></span>
                                    <span class="k11-ficha__nombre">{c.name}</span>
                                </button>
                            ))}
                        </div>
                    )}
                    <button type="button" class="k-btn k-btn--outline k11-chico" onClick={onIrAcordes}>+ Arma uno en Acordes</button>
                    <span class="k11-lat__nota">{paso === "estructura"
                        ? <React.Fragment>Arrástralos a la pista: entre dos acordes se meten; sobre un hueco, lo llenan. Un clic solo los hace sonar.</React.Fragment>
                        : <React.Fragment>Arrástralos sobre una línea del papel; caen en la sílaba que marca la raya azul. Un clic solo los hace sonar.</React.Fragment>}</span>
                </div>
            );
        }

        /* --- 0.11 · ARRASTRAR ENTRE PANELES -----------------------------------
         * Un arrastre con el puntero (el proyecto no usa el DnD de HTML5): un
         * fantasma sigue al ratón y, al soltar, se busca debajo el elemento
         * con `data-soltar`. Ese elemento dice qué es (`compas`, `seccion`…)
         * con sus data-*, y `lado` dice si se soltó en su mitad izquierda o
         * derecha. Lo usan la biblioteca y la pista; la hoja (fase 3) también.
         *
         * Con el dedo no se arrastra desde la biblioteca: el gesto es el de
         * hacer scroll. Tocar sigue añadiendo, que es lo que funciona ahí. */
        function useArrastreKharo(onSoltar) {
            const [arrastre, setArrastre] = useState(null);
            const vivo = React.useRef(onSoltar);
            vivo.current = onSoltar;
            const fin = React.useRef(0);

            const destinoEn = (x, y) => {
                const el = document.elementFromPoint(x, y);
                const d = el && el.closest("[data-soltar]");
                if (!d) return null;
                const r = d.getBoundingClientRect();
                return { ...d.dataset, lado: x < r.left + r.width / 2 ? "antes" : "despues", x, y };
            };

            const preparar = (e, carga, etiqueta) => {
                if (e.button !== 0 || e.pointerType === "touch") return;
                const x0 = e.clientX, y0 = e.clientY;
                let activo = false;
                const mover = (ev) => {
                    if (!activo) {
                        if (Math.hypot(ev.clientX - x0, ev.clientY - y0) < 6) return;
                        activo = true;
                        document.body.classList.add("k11-arrastrando");
                    }
                    setArrastre({ carga, etiqueta, x: ev.clientX, y: ev.clientY, destino: destinoEn(ev.clientX, ev.clientY) });
                };
                const terminar = (ev, soltar) => {
                    window.removeEventListener("pointermove", mover);
                    window.removeEventListener("pointerup", alSoltar);
                    window.removeEventListener("pointercancel", alCancelar);
                    window.removeEventListener("keydown", alEsc);
                    if (!activo) return;
                    document.body.classList.remove("k11-arrastrando");
                    setArrastre(null);
                    fin.current = Date.now();
                    const d = soltar ? destinoEn(ev.clientX, ev.clientY) : null;
                    if (d) vivo.current(carga, d);
                };
                const alSoltar = (ev) => terminar(ev, true);
                const alCancelar = (ev) => terminar(ev, false);
                const alEsc = (ev) => { if (ev.key === "Escape") terminar(ev, false); };
                window.addEventListener("pointermove", mover);
                window.addEventListener("pointerup", alSoltar);
                window.addEventListener("pointercancel", alCancelar);
                window.addEventListener("keydown", alEsc);
            };

            const fantasma = arrastre && (
                <div class="k11-fantasma" style={{ left: arrastre.x + 12, top: arrastre.y + 10 }} aria-hidden="true">{arrastre.etiqueta}</div>
            );
            // El clic que llega justo después de soltar no es un clic.
            const recienSoltado = () => Date.now() - fin.current < 250;
            return { arrastre, preparar, fantasma, recienSoltado };
        }

        /* El diagrama pequeño de la pista. Memorizado: escribir el nombre de
         * una sección vuelve a pintar la pista entera, y cada diagrama es un
         * SVG con su escena. */
        const MiniAcorde = React.memo(function MiniAcorde({ chord }) {
            return <span class="k11-acb__hoja"><DiagramaKharo escena={escenaDeAcorde(chord, "dedos", null)} /></span>;
        });

        /* --- 0.11 · LA PISTA (Estructura) ---------------------------------------
         * La canción de izquierda a derecha, en pulsos. Tres carriles:
         * Secciones (bloques de su color; su ancho es lo que duran, con las
         * vueltas), Acordes (un bloque por acorde, las vueltas repetidas en
         * tenue) y Letra (el primer verso de cada sección; se escribe en ②).
         *
         * Una sección vacía no dura nada; se dibuja del ancho de un compás,
         * con borde discontinuo, para que haya dónde soltarle acordes. */
        const ZOOMS_PISTA = [5, 8, 12, 18, 26, 38];

        /* 0.11 fase 4 · Un ritmo de fábrica (lista de golpes) como rejilla de
         * corcheas, para poder editarlo: así «editar Pop» parte de Pop en vez
         * de una rejilla vacía. Los punteos pasan a golpes abajo. */
        function copiaEditableDeRitmo(base, pulsos) {
            const eventos = Song.rhythmEvents(base);
            /* Tercera vuelta: si TODO son punteos (la balada), la copia es un
             * arpegio y conserva sus notas. Si se mezclan (el vals: bajo +
             * rasgueo), sigue siendo rasgueo y los punteos pasan a golpes. */
            const esArpegio = eventos.length > 0 && eventos.every(ev => typeof ev.pick === "number");
            const nueva = Song.createStrumPattern(`Mi ${nombreCortoRitmo(base).toLowerCase()}`, base.beats || pulsos, esArpegio ? "arpegio" : "rasgueo");
            const cells = nueva.cells.slice();
            eventos.forEach(ev => {
                const i = Math.round(ev.at * (nueva.subdivision || 2));
                if (i < 0 || i >= cells.length) return;
                if (esArpegio) {
                    const antes = cells[i] ? cells[i].picks : [];
                    if (antes.indexOf(ev.pick) === -1) cells[i] = { picks: antes.concat(ev.pick).sort((x, y) => x - y), accent: (ev.gain || 0) >= 0.95 || !!(cells[i] && cells[i].accent) };
                    return;
                }
                if (cells[i]) return;
                cells[i] = { dir: ev.dir === "up" ? "up" : "down", accent: (ev.gain || 0) >= 0.95, muted: !!ev.muted };
            });
            return { ...nueva, cells };
        }

        /* `modo`: "estructura" (Secciones · Acordes · Letra) o "ritmo"
         * (Secciones y Acordes encogidos · Ritmo · Rasgueo). */
        // 1 → "1"; 1.5 → "1½"; 0.5 → "½".
        const pulsosATexto = (n) => Number.isInteger(n) ? String(n) : `${Math.floor(n) || ""}½`;

        /* --- 0.11 · EL IMÁN ------------------------------------------------------
         * Encendido: al mover, encoger o quitar un acorde, lo de después se
         * corre y no quedan huecos. Apagado: queda su hueco, que es un compás
         * de silencio ({ rest: true }) y se ve y se oye como tal. Soltar un
         * acorde SOBRE un silencio lo llena. */
        const SILENCIO = (beats) => ({ chordId: null, rest: true, beats });
        function juntarSilencios(bars) {
            const out = [];
            bars.forEach(b => {
                const prev = out[out.length - 1];
                if (b.rest && prev && prev.rest) out[out.length - 1] = SILENCIO(prev.beats + b.beats);
                else out.push(b);
            });
            return out;
        }
        function cambiarDuracion(bars, k, beats, iman) {
            const out = bars.slice();
            const d = beats - out[k].beats;
            out[k] = { ...out[k], beats };
            if (!iman && !out[k].rest) {
                if (d < 0) out.splice(k + 1, 0, SILENCIO(-d));
                else if (d > 0 && out[k + 1] && out[k + 1].rest) {
                    const queda = out[k + 1].beats - d;
                    if (queda > 0) out[k + 1] = SILENCIO(queda); else out.splice(k + 1, 1);
                }
            }
            return juntarSilencios(out);
        }
        function llenarSilencio(bars, k, bar) {
            const hueco = bars[k];
            const out = bars.slice();
            if (bar.beats >= hueco.beats) out.splice(k, 1, bar);
            else out.splice(k, 1, bar, SILENCIO(hueco.beats - bar.beats));
            return juntarSilencios(out);
        }

        /* Tercera vuelta · El imán, sólo con su icono. Lo que hace se lee en un
         * globo que sale al dejar el ratón encima un segundo (`.k11-con-globo`,
         * con retardo propio: el del `title` del navegador no se controla). */
        function BotonIman({ iman, onCambio }) {
            const texto = iman
                ? "Imán encendido: al mover, encoger o quitar un acorde, lo de después se corre"
                : "Imán apagado: al mover, encoger o quitar un acorde, queda su hueco (un silencio)";
            return (
                <button
                    type="button"
                    class={`k-btn k11-chico k11-iman k11-con-globo${iman ? " k11-iman--on" : ""}`}
                    aria-pressed={iman}
                    aria-label={texto}
                    data-globo={texto}
                    onClick={() => onCambio(!iman)}
                >
                    <svg viewBox="0 0 24 24" width="15" height="15" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><path d="M6 4h4v8a2 2 0 0 0 4 0V4h4v8a6 6 0 0 1-12 0z" /><path d="M6 8h4M14 8h4" /></svg>
                </button>
            );
        }

        function PistaCancion({ modo, herramientas, song, chordsById, activaId, onSeleccionar, onMoverSeccion, onTocarCompas, onMenuCompas, onMenuRitmo, onEditarRitmo, onMoverAcorde, onPulsosAcorde, playhead, destino, iman = true }) {
            const enRitmo = modo === "ritmo";
            const pulsosCompas = Song.beatsPerBar(song.timeSignature);
            const [zoom, setZoom] = useState(-1);   // -1: toda la canción a la vista
            const marco = React.useRef(null);
            const carriles = React.useRef(null);
            const [anchoMarco, setAnchoMarco] = useState(640);
            const [mov, setMov] = useState(null);   // reordenar secciones: { id, desde, x0, dx, activo, hueco }
            /* Un acorde cogido: `mover` (a otro sitio, también de otra sección)
             * o `estirar` (su borde derecho: cuántos pulsos dura). */
            const [acc, setAcc] = useState(null);

            React.useLayoutEffect(() => {
                const el = marco.current;
                if (!el) return;
                const medir = () => setAnchoMarco(el.clientWidth);
                medir();
                const ro = new ResizeObserver(medir);
                ro.observe(el);
                return () => ro.disconnect();
            }, []);

            /* Mientras se estira, la pista se dibuja ya con la duración nueva,
             * con la MISMA regla que al soltar (`cambiarDuracion`): con el imán
             * apagado el hueco aparece ya, en vez de correrse todo y volver. */
            const secciones = acc && acc.tipo === "estirar" && acc.activo
                ? song.sections.map(s => s.id !== acc.sec ? s : { ...s, bars: cambiarDuracion(s.bars, acc.k, acc.beats, iman) })
                : song.sections;

            let cursor = 0;
            const bloques = secciones.map((s, i) => {
                const real = Song.sectionTotalBeats(s);
                const b = { s, i, inicio: cursor, ancho: real || pulsosCompas, vacia: !real, color: colorDeSeccion(s, i) };
                cursor += b.ancho;
                return b;
            });
            const total = Math.max(cursor, pulsosCompas);
            const ppbAjustado = acc && acc.ppb;   // el zoom no se mueve mientras se arrastra
            const ppbToda = Math.max(3, Math.min(40, (anchoMarco - 16) / total));
            const ppb = ppbAjustado || (zoom < 0 ? ppbToda : ZOOMS_PISTA[zoom]);
            const X = (p) => p * ppb;

            const acercar = (d) => {
                if (d === 0) { setZoom(-1); return; }
                if (d > 0) { const i = ZOOMS_PISTA.findIndex(z => z > ppb + 0.5); setZoom(i === -1 ? ZOOMS_PISTA.length - 1 : i); }
                else { let i = -1; ZOOMS_PISTA.forEach((z, k) => { if (z < ppb - 0.5) i = k; }); setZoom(Math.max(0, i)); }
            };

            // Cada cuántos compases se escribe el número, para que no se pisen.
            const cada = Math.max(1, Math.ceil(22 / (ppb * pulsosCompas)));
            const numCompases = Math.ceil(total / pulsosCompas);
            const conPulsos = ppb >= 7;              // las rayas de cada pulso
            const conNumerosDePulso = ppb >= 18;     // y su número en la regla

            const xEnPista = (clientX) => clientX - carriles.current.getBoundingClientRect().left;

            /* --- Reordenar secciones arrastrando -------------------------------- */
            const huecoEn = (x) => bloques.filter(b => X(b.inicio + b.ancho / 2) < x).length;
            const xDeHueco = (h) => (h < bloques.length ? X(bloques[h].inicio) : X(total));

            const bajar = (e, b) => {
                if (e.button !== 0) return;
                e.currentTarget.setPointerCapture(e.pointerId);
                setMov({ id: b.s.id, desde: b.i, x0: e.clientX, dx: 0, activo: false, hueco: b.i });
            };
            const moverPuntero = (e) => {
                if (!mov) return;
                const dx = e.clientX - mov.x0;
                const activo = mov.activo || Math.abs(dx) > 5;
                setMov({ ...mov, dx, activo, hueco: activo ? huecoEn(xEnPista(e.clientX)) : mov.hueco });
            };
            const subir = (e, b) => {
                if (!mov) return;
                if (mov.activo) {
                    const a = mov.hueco > mov.desde ? mov.hueco - 1 : mov.hueco;
                    if (a !== mov.desde) onMoverSeccion(mov.desde, a);
                } else {
                    onSeleccionar(b.s.id);
                }
                setMov(null);
            };

            /* --- Mover y estirar acordes ----------------------------------------- *
             * Los huecos donde puede caer un acorde: antes de cada uno, al final de
             * cada sección y dentro de las vacías (primera vuelta). */
            const huecosDeAcorde = [];
            bloques.forEach(b => {
                let off = 0;
                if (b.vacia) { huecosDeAcorde.push({ sec: b.s.id, k: 0, x: X(b.inicio) + 6 }); return; }
                b.s.bars.forEach((bar, k) => { huecosDeAcorde.push({ sec: b.s.id, k, x: X(b.inicio + off) }); off += bar.beats; });
                huecosDeAcorde.push({ sec: b.s.id, k: b.s.bars.length, x: X(b.inicio + off) - 1 });
            });
            // Sobre un silencio (primera vuelta): el acorde lo llena.
            const silencios = [];
            bloques.forEach(b => {
                if (b.vacia) return;
                let off = 0;
                b.s.bars.forEach((bar, k) => { if (bar.rest) silencios.push({ sec: b.s.id, k, x: X(b.inicio + off), x1: X(b.inicio + off + bar.beats), relleno: true }); off += bar.beats; });
            });
            const huecoDeAcordeEn = (x) => {
                const dentro = silencios.find(h => x >= h.x && x < h.x1);
                if (dentro) return dentro;
                return huecosDeAcorde.reduce((m, h) => (!m || Math.abs(h.x - x) < Math.abs(m.x - x) ? h : m), null);
            };

            const cogerAcorde = (e, sec, k, beats, esSilencio) => {
                if (e.button !== 0 || esSilencio) return;
                e.currentTarget.setPointerCapture(e.pointerId);
                setAcc({ tipo: "mover", sec, k, x0: e.clientX, dx: 0, activo: false, hueco: null, ppb });
            };
            const cogerBorde = (e, sec, k, beats) => {
                if (e.button !== 0) return;
                e.stopPropagation();
                e.currentTarget.setPointerCapture(e.pointerId);
                setAcc({ tipo: "estirar", sec, k, x0: e.clientX, beats0: beats, beats, activo: true, ppb });
            };
            const arrastrarAcorde = (e) => {
                if (!acc) return;
                const dx = e.clientX - acc.x0;
                if (acc.tipo === "estirar") {
                    const beats = Math.max(0.5, Math.min(32, Math.round((acc.beats0 + dx / acc.ppb) * 2) / 2));
                    if (beats !== acc.beats) setAcc({ ...acc, beats });
                    return;
                }
                const activo = acc.activo || Math.abs(dx) > 5;
                setAcc({ ...acc, dx, activo, hueco: activo ? huecoDeAcordeEn(xEnPista(e.clientX)) : null });
            };
            const soltarAcorde = (e, chord) => {
                if (!acc) return;
                if (acc.tipo === "estirar") {
                    if (acc.beats !== acc.beats0) onPulsosAcorde(acc.sec, acc.k, acc.beats);
                } else if (acc.activo) {
                    if (acc.hueco) onMoverAcorde(acc.sec, acc.k, acc.hueco.sec, acc.hueco.k, !!acc.hueco.relleno);
                } else {
                    onTocarCompas(acc.sec, acc.k, chord);
                }
                setAcc(null);
            };

            // El cabezal: dónde va el compás que suena, dentro de su sección.
            let xCabezal = null;
            if (playhead) {
                const b = bloques.find(x => x.s.id === playhead.sectionId);
                if (b) {
                    const antes = b.s.bars.slice(0, playhead.barIndex).reduce((n, bar) => n + bar.beats, 0);
                    xCabezal = X(b.inicio + playhead.repeat * Song.sectionBeats(b.s) + antes);
                }
            }

            const claveDestino = destino ? `${destino.soltar}:${destino.seccion}:${destino.indice || ""}` : null;
            const ritmoDeSeccion = (s) => s.rhythmId || song.rhythmId;

            return (
                <div class="k11-pista-bloque">
                    <div class="k11-daw-herr">
                        {herramientas}
                        <span class="k11-hueco" />
                        <span class="k-group-label">{song.timeSignature} · {pulsosCompas} pulsos por compás</span>
                        <span class="k-group-label">Zoom</span>
                        <span class="k-tabs" role="group" aria-label="Zoom de la pista">
                            <button type="button" class="k-tab" aria-label="Alejar" onClick={() => acercar(-1)}>−</button>
                            <button type="button" class={`k-tab${zoom < 0 ? " k-tab--active" : ""}`} aria-pressed={zoom < 0} onClick={() => acercar(0)}>Toda</button>
                            <button type="button" class="k-tab" aria-label="Acercar" onClick={() => acercar(1)}>+</button>
                        </span>
                    </div>
                    <div class={`k11-pista${enRitmo ? " k11-pista--ritmo" : ""}`}>
                        <div class="k11-pista__cabezas" aria-hidden="true">
                            <div class="k11-carril--regla">Compás</div>
                            <div class="k11-carril--secciones">Secciones</div>
                            <div class="k11-carril--acordes">Acordes</div>
                            {enRitmo ? (
                                <React.Fragment>
                                    <div class="k11-carril--ritmo">Ritmo</div>
                                    <div class="k11-carril--rasgueo">Rasgueo</div>
                                </React.Fragment>
                            ) : (
                                <div class="k11-carril--letra">Letra</div>
                            )}
                        </div>
                        <div class="k11-pista__marco" ref={marco}>
                            <div class="k11-pista__carriles" ref={carriles} style={{ width: X(total) + 8 }}>
                                {/* Rayas: fuertes en cada compás, finas en cada pulso. */}
                                <div class="k11-pista__guias" aria-hidden="true">
                                    {Array.from({ length: Math.ceil(total) + 1 }, (_, p) => {
                                        const esCompas = p % pulsosCompas === 0;
                                        if (!esCompas && !conPulsos) return null;
                                        return <i key={p} class={esCompas ? "k11-g--compas" : "k11-g--pulso"} style={{ left: X(p) }} />;
                                    })}
                                </div>

                                {/* La regla: el número de compás y, con zoom, sus pulsos. */}
                                <div class="k11-carril--regla" aria-hidden="true">
                                    {Array.from({ length: numCompases }, (_, m) => (
                                        <React.Fragment key={m}>
                                            {m % cada === 0 && <span class="k11-regla__compas" style={{ left: X(m * pulsosCompas) }}>{m + 1}</span>}
                                            {conNumerosDePulso && Array.from({ length: pulsosCompas - 1 }, (_, p) => (
                                                <span key={p} class="k11-regla__pulso" style={{ left: X(m * pulsosCompas + p + 1) }}>{p + 2}</span>
                                            ))}
                                        </React.Fragment>
                                    ))}
                                </div>

                                {/* Secciones */}
                                <div class="k11-carril--secciones" role="list" aria-label="Secciones, en orden">
                                    {bloques.map(b => {
                                        const moviendo = mov && mov.activo && mov.id === b.s.id;
                                        return (
                                            <button
                                                key={b.s.id}
                                                type="button"
                                                role="listitem"
                                                data-soltar="bloque"
                                                data-seccion={b.s.id}
                                                class={`k11-bloque${b.s.id === activaId ? " k11-bloque--sel" : ""}${b.vacia ? " k11-bloque--vacia" : ""}${moviendo ? " k11-bloque--fantasma" : ""}`}
                                                style={{ "--c": b.color, left: X(b.inicio) + 2, width: Math.max(14, X(b.ancho) - 4), transform: moviendo ? `translate(${mov.dx}px, -10px) rotate(-1.5deg)` : undefined }}
                                                title={`${b.s.name} · ${b.s.bars.length} acordes · ${pulsosATexto(Song.sectionBeats(b.s))} pulsos${b.s.repeats > 1 ? ` ×${b.s.repeats}` : ""}. Arrástralo para cambiarlo de sitio (o Alt + flechas)`}
                                                onPointerDown={(e) => bajar(e, b)}
                                                onPointerMove={moverPuntero}
                                                onPointerUp={(e) => subir(e, b)}
                                                onPointerCancel={() => setMov(null)}
                                                onKeyDown={(e) => {
                                                    if (!e.altKey) return;
                                                    const d = { ArrowLeft: -1, ArrowRight: 1 }[e.key];
                                                    if (!d) return;
                                                    e.preventDefault();
                                                    const a = b.i + d;
                                                    if (a >= 0 && a < bloques.length) onMoverSeccion(b.i, a);
                                                }}
                                            >
                                                <span class="k11-bloque__nombre">{b.s.name || "—"}</span>
                                                <small>{b.vacia ? "vacía" : `${pulsosATexto(Song.sectionBeats(b.s) / pulsosCompas)} c.`}{b.s.repeats > 1 ? ` ×${b.s.repeats}` : ""}</small>
                                                <span class="k11-bloque__asa" aria-hidden="true">⋮⋮</span>
                                            </button>
                                        );
                                    })}
                                    {mov && mov.activo && <div class="k11-insercion" style={{ left: xDeHueco(mov.hueco) - 2 }} aria-hidden="true" />}
                                </div>

                                {/* Acordes: se mueven arrastrándolos y se estiran por su borde. */}
                                <div class="k11-carril--acordes">
                                    {bloques.map(b => {
                                        if (b.vacia) {
                                            const clave = `seccion:${b.s.id}:`;
                                            return (
                                                <div
                                                    key={b.s.id}
                                                    class={`k11-acb k11-acb--soltar${claveDestino === clave ? " k11-acb--destino" : ""}`}
                                                    style={{ "--c": b.color, left: X(b.inicio) + 2, width: Math.max(14, X(b.ancho) - 4) }}
                                                    data-soltar="seccion"
                                                    data-seccion={b.s.id}
                                                >
                                                    Suelta aquí
                                                </div>
                                            );
                                        }
                                        const piezas = [];
                                        const vueltas = Math.max(1, b.s.repeats || 1);
                                        const porVuelta = Song.sectionBeats(b.s);
                                        for (let r = 0; r < vueltas; r++) {
                                            let off = 0;
                                            b.s.bars.forEach((bar, k) => {
                                                const chord = chordsById[bar.chordId];
                                                const clave = `compas:${b.s.id}:${k}`;
                                                const ancho = X(bar.beats);
                                                const sonando = playhead && playhead.sectionId === b.s.id && playhead.repeat === r && playhead.barIndex === k;
                                                const cogido = acc && acc.sec === b.s.id && acc.k === k;
                                                const moviendo = cogido && acc.tipo === "mover" && acc.activo;
                                                const ritmoPropio = bar.rhythmId ? Song.getRhythm(bar.rhythmId, song.customRhythms) : null;
                                                const silencio = !!bar.rest;
                                                piezas.push(
                                                    <button
                                                        key={`${r}-${k}`}
                                                        type="button"
                                                        tabIndex={r === 0 ? 0 : -1}
                                                        class={`k11-acb${silencio ? " k11-acb--silencio" : ""}${r > 0 ? " k11-acb--vuelta" : ""}${claveDestino === clave ? ` k11-acb--destino k11-acb--${destino.lado}` : ""}${sonando ? " k11-acb--sonando" : ""}${moviendo && r === 0 ? " k11-acb--fantasma" : ""}${cogido && acc.tipo === "estirar" ? " k11-acb--estirando" : ""}`}
                                                        style={{ "--c": b.color, left: X(b.inicio + r * porVuelta + off) + 1, width: Math.max(4, ancho - 2), transform: moviendo && r === 0 ? `translate(${acc.dx}px, -6px)` : undefined }}
                                                        data-soltar="compas"
                                                        data-seccion={b.s.id}
                                                        data-indice={k}
                                                        data-silencio={silencio ? "1" : undefined}
                                                        title={silencio ? `Silencio · ${pulsosATexto(bar.beats)} ${bar.beats === 1 ? "pulso" : "pulsos"}. Suelta un acorde encima para llenarlo; clic derecho para cerrarlo` : `${chord ? chord.name : "?"} · ${pulsosATexto(bar.beats)} ${bar.beats === 1 ? "pulso" : "pulsos"}${ritmoPropio ? ` · ritmo ${nombreCortoRitmo(ritmoPropio)}` : ""}${r > 0 ? ` (vuelta ${r + 1})` : ""}. Arrástralo para moverlo; su borde derecho, para cambiar lo que dura. Clic derecho: más`}
                                                        onPointerDown={(e) => cogerAcorde(e, b.s.id, k, bar.beats, silencio)}
                                                        onPointerMove={arrastrarAcorde}
                                                        onPointerUp={(e) => soltarAcorde(e, chord)}
                                                        onPointerCancel={() => setAcc(null)}
                                                        onKeyDown={(e) => {
                                                            if (e.key === "Enter" || e.key === " ") { e.preventDefault(); if (!silencio) onTocarCompas(b.s.id, k, chord); return; }
                                                            const d = { ArrowLeft: -1, ArrowRight: 1 }[e.key];
                                                            if (!d) return;
                                                            if (e.shiftKey) { e.preventDefault(); onPulsosAcorde(b.s.id, k, Math.max(0.5, Math.min(32, bar.beats + d * 0.5))); }
                                                            else if (e.altKey) { e.preventDefault(); const a = k + (d > 0 ? 2 : -1); if (a >= 0 && a <= b.s.bars.length) onMoverAcorde(b.s.id, k, b.s.id, a); }
                                                        }}
                                                        onContextMenu={(e) => { e.preventDefault(); onMenuCompas(b.s.id, k, e.clientX, e.clientY); }}
                                                    >
                                                        {chord && ancho >= 34 && r === 0 && !enRitmo && <MiniAcorde chord={chord} />}
                                                        {ancho >= 14 && <span class="k11-acb__nombre">{silencio ? (ancho >= 54 ? "silencio" : "—") : chord ? chord.name : "?"}</span>}
                                                        {ancho >= 26 && r === 0 && <small class="k11-acb__pulsos">{pulsosATexto(bar.beats)}</small>}
                                                        {enRitmo && ritmoPropio && ancho >= 20 && <small class="k11-acb__ritmo">{nombreCortoRitmo(ritmoPropio)}</small>}
                                                        {r === 0 && (
                                                            <span
                                                                class="k11-acb__borde"
                                                                aria-hidden="true"
                                                                onPointerDown={(e) => cogerBorde(e, b.s.id, k, bar.beats)}
                                                                onPointerMove={(e) => { e.stopPropagation(); arrastrarAcorde(e); }}
                                                                onPointerUp={(e) => { e.stopPropagation(); soltarAcorde(e, chord); }}
                                                            />
                                                        )}
                                                    </button>
                                                );
                                                off += bar.beats;
                                            });
                                        }
                                        return <React.Fragment key={b.s.id}>{piezas}</React.Fragment>;
                                    })}
                                    {acc && acc.tipo === "mover" && acc.activo && acc.hueco && (acc.hueco.relleno
                                        ? <div class="k11-relleno" style={{ left: acc.hueco.x + 1, width: Math.max(4, acc.hueco.x1 - acc.hueco.x - 2) }} aria-hidden="true" />
                                        : <div class="k11-insercion" style={{ left: acc.hueco.x - 2 }} aria-hidden="true" />)}
                                    {acc && acc.tipo === "estirar" && (() => {
                                        const b = bloques.find(x => x.s.id === acc.sec);
                                        if (!b) return null;
                                        const off = b.s.bars.slice(0, acc.k + 1).reduce((n, bar) => n + bar.beats, 0);
                                        return <span class="k11-globito" style={{ left: X(b.inicio + off) + 4 }}>{pulsosATexto(acc.beats)} {acc.beats === 1 ? "pulso" : "pulsos"}</span>;
                                    })()}
                                </div>

                                {/* Ritmo: un patrón por sección. Neutro si hereda el de
                                    la canción; morado si lleva el suyo. */}
                                {enRitmo && (
                                    <div class="k11-carril--ritmo">
                                        {bloques.map(b => {
                                            const propio = !!b.s.rhythmId;
                                            const ritmo = Song.getRhythm(ritmoDeSeccion(b.s), song.customRhythms);
                                            const clave = `ritmo-seccion:${b.s.id}:`;
                                            const ancho = Math.max(14, X(b.ancho) - 4);
                                            return (
                                                <div
                                                    key={b.s.id}
                                                    class={`k11-patron${propio ? " k11-patron--propio" : ""}${b.s.id === activaId ? " k11-patron--sel" : ""}${claveDestino === clave ? " k11-patron--destino" : ""}`}
                                                    style={{ left: X(b.inicio) + 2, width: ancho }}
                                                    data-soltar="ritmo-seccion"
                                                    data-seccion={b.s.id}
                                                >
                                                    <button
                                                        type="button"
                                                        class="k11-patron__nombre"
                                                        aria-haspopup="menu"
                                                        title={`${b.s.name}: ${ritmo.name}${propio ? "" : " (el de la canción)"}. Clic para cambiarlo`}
                                                        onClick={(e) => { onSeleccionar(b.s.id); const r = e.currentTarget.getBoundingClientRect(); onMenuRitmo(b.s.id, r.left, r.bottom + 4); }}
                                                    >
                                                        {claveDestino === clave ? "Toda la sección" : nombreCortoRitmo(ritmo)}
                                                    </button>
                                                    {ancho >= 70 && (
                                                        <button type="button" class="k11-patron__editar" aria-label={`Editar el ritmo de «${b.s.name}»`} title="Abrirlo en el compositor" onClick={() => { onSeleccionar(b.s.id); onEditarRitmo(b.s.id); }}>✎</button>
                                                    )}
                                                </div>
                                            );
                                        })}
                                    </div>
                                )}

                                {/* Rasgueo: el patrón casilla a casilla, acorde a acorde.
                                    Cada acorde es también donde se suelta un ritmo solo
                                    para él. */}
                                {enRitmo && (
                                    <div class="k11-carril--rasgueo">
                                        {bloques.map(b => {
                                            if (b.vacia) return null;
                                            const piezas = [];
                                            let pulso = 0;
                                            const vueltas = Math.max(1, b.s.repeats || 1);
                                            for (let r = 0; r < vueltas; r++) {
                                                b.s.bars.forEach((bar, k) => {
                                                    const casillas = bar.rest ? [""] : trazosDeRitmo(Song.getRhythm(bar.rhythmId || ritmoDeSeccion(b.s), song.customRhythms));
                                                    const n = Math.max(1, Math.round(bar.beats * 2));
                                                    const clave = `compas:${b.s.id}:${k}`;
                                                    piezas.push(
                                                        <div
                                                            key={`${r}-${k}`}
                                                            class={`k11-rasgueo-acorde${bar.rhythmId ? " k11-rasgueo-acorde--propio" : ""}${claveDestino === clave ? " k11-rasgueo-acorde--destino" : ""}`}
                                                            style={{ left: X(b.inicio + pulso) + 1, width: Math.max(4, X(bar.beats) - 2), gridTemplateColumns: `repeat(${n}, 1fr)`, gap: X(0.5) >= 6 ? 2 : 0, padding: X(0.5) >= 6 ? 2 : 0 }}
                                                            data-soltar="compas"
                                                            data-seccion={b.s.id}
                                                            data-indice={k}
                                                        >
                                                            {Array.from({ length: n }, (_, j) => {
                                                                const t = casillas[j % casillas.length];
                                                                return <i key={j} class={t ? `k11-t--${t}` : undefined} />;
                                                            })}
                                                        </div>
                                                    );
                                                    pulso += bar.beats;
                                                });
                                            }
                                            return <React.Fragment key={b.s.id}>{piezas}</React.Fragment>;
                                        })}
                                    </div>
                                )}

                                {/* Letra */}
                                {!enRitmo && <div class="k11-carril--letra" aria-hidden="true">
                                    {bloques.map(b => {
                                        const verso = (b.s.lines || []).map(l => (l.lyric || "").trim()).find(Boolean);
                                        return (
                                            <span key={b.s.id} class={`k11-letra${verso ? "" : " k11-letra--vacia"}`} style={{ left: X(b.inicio) + 4, width: Math.max(10, X(b.ancho) - 8) }}>
                                                {verso || "se escribe en ②"}
                                            </span>
                                        );
                                    })}
                                </div>}

                                {xCabezal !== null && <div class="k11-cabezal" style={{ left: xCabezal }} aria-hidden="true" />}
                            </div>
                        </div>
                    </div>
                </div>
            );
        }

        /* Un número con − y +, como los de la pedalera pero en línea. */
        function Paso({ etiqueta, valor, min, max, onCambio, formato }) {
            return (
                <span class="k11-paso" role="group" aria-label={etiqueta}>
                    <button type="button" aria-label={`${etiqueta}: menos`} disabled={valor <= min} onClick={() => onCambio(valor - 1)}>−</button>
                    <b aria-live="polite">{formato ? formato(valor) : valor}</b>
                    <button type="button" aria-label={`${etiqueta}: más`} disabled={valor >= max} onClick={() => onCambio(valor + 1)}>+</button>
                </span>
            );
        }

        const SECCIONES_TIPICAS = ["Intro", "Verso", "Pre-coro", "Coro", "Puente", "Solo", "Final"];

        /* --- 0.11 fase 5 · EL ATRIL (Tocar) --------------------------------------
         * Lo que hace falta mirar mientras se toca: el acorde de ahora en
         * grande y el que viene, la letra con la sílaba que suena, y el
         * rasgueo pasando por debajo hacia la línea AHORA.
         *
         * La letra no está atada al tiempo: los acordes van por columna. Se
         * sigue al acorde: el acorde número k de la sección (su compás k) es
         * el acorde número k escrito en la letra, contando línea a línea.
         *
         * Lo que cambia por compás (acordes, letra) sale de `playhead` y
         * re-renderiza; lo que cambia en cada fotograma (la cinta del rasgueo,
         * los pulsos que faltan) se escribe directamente en el DOM desde un
         * requestAnimationFrame que lee el reloj del reproductor. */
        const PX_POR_SEGUNDO = 120;
        const X_AHORA = 150;

        function LineaAtril({ linea, estado, marca }) {
            const lyric = linea.lyric || "";
            const chordLine = linea.chordLine || "";
            const marcas = Song.parseChordLine(chordLine);
            let acordes = chordLine;
            let letra = lyric;
            if (marca) {
                const sig = marcas.find(m => m.col > marca.col);
                const hasta = sig ? sig.col : lyric.length;
                acordes = <React.Fragment>{chordLine.slice(0, marca.col)}<b class="k11-ln__ac-on">{chordLine.slice(marca.col, marca.col + marca.name.length)}</b>{chordLine.slice(marca.col + marca.name.length)}</React.Fragment>;
                letra = <React.Fragment>{lyric.slice(0, marca.col)}<mark>{lyric.slice(marca.col, hasta) || " "}</mark>{lyric.slice(hasta)}</React.Fragment>;
            }
            return (
                <div class={`k11-ln k11-ln--${estado}`}>
                    {chordLine.trim() && <div class="k11-ln__acordes">{acordes}</div>}
                    <div class="k11-ln__letra">{letra || " "}</div>
                </div>
            );
        }

        function AtrilCancion({ song, chordsById, plan, indice, sonando, reloj }) {
            const actual = plan[indice] || null;
            const siguiente = plan[indice + 1] || null;
            const cinta = React.useRef(null);
            const vivo = React.useRef({});
            vivo.current = { actual, siguiente };

            // La cinta del rasgueo, fotograma a fotograma.
            React.useEffect(() => {
                const pintar = (t) => {
                    if (cinta.current) cinta.current.style.transform = `translateX(${X_AHORA - t * PX_POR_SEGUNDO}px)`;
                };
                if (!sonando) {
                    const a = vivo.current.actual;
                    pintar(a ? a.startSeconds : 0);
                    return;
                }
                let id;
                const bucle = () => {
                    const est = reloj.current;
                    if (est && est.activo && synthInstance.ctx) pintar(synthInstance.ctx.currentTime - est.inicio);
                    id = requestAnimationFrame(bucle);
                };
                bucle();
                return () => cancelAnimationFrame(id);
            }, [sonando, indice]);

            if (!actual) {
                return <div class="k11-atril__vacio">Esta canción todavía no tiene acordes. Ponlos en ① Estructura.</div>;
            }

            const sec = song.sections.find(x => x.id === actual.sectionId) || { name: "", lines: [], bars: [], repeats: 1 };
            const acorde = chordsById[actual.chordId];
            const acordeLuego = siguiente ? chordsById[siguiente.chordId] : null;

            // El acorde k de la sección ↔ el acorde k escrito en la letra.
            const marcas = [];
            (sec.lines || []).forEach((l, li) => Song.parseChordLine(l.chordLine).forEach(m => marcas.push({ li, col: m.col, name: m.name })));
            // Los silencios no cuentan: el acorde k es el k-ésimo que suena.
            const kAcorde = (sec.bars || []).slice(0, actual.barIndex).filter(b => !b.rest).length;
            const enSilencio = !actual.chordId;
            const marca = enSilencio ? null : marcas[kAcorde] || null;
            const lineas = sec.lines || [];
            const li = marca ? marca.li : (lineas.length ? Math.min(lineas.length - 1, Math.floor(actual.barIndex * lineas.length / Math.max(1, sec.bars.length))) : -1);

            /* Una parte sin letra (la intro, un interludio): se dice que es
             * instrumental y cuánto falta para que entre la letra. */
            let entrada = null;
            if (li === -1) {
                let pulsos = 0;
                for (let j = indice; j < plan.length; j++) {
                    const c = plan[j];
                    const s2 = song.sections.find(x => x.id === c.sectionId);
                    if (j > indice && s2 && s2.id !== sec.id && (s2.lines || []).some(l => (l.lyric || "").trim())) {
                        entrada = { compases: Math.max(1, Math.round(pulsos / Song.beatsPerBar(song.timeSignature))), seccion: s2, linea: s2.lines.find(l => (l.lyric || "").trim()) };
                        break;
                    }
                    pulsos += c.beats;
                }
            }

            // La cinta: unos compases alrededor del de ahora.
            const ventana = plan.slice(Math.max(0, indice - 2), indice + 6);

            return (
                <div class="k11-atril__cuerpo">
                    <div class="k11-escenario">
                        <div class="k11-ahora">
                            <span class="k-group-label">Ahora</span>
                            <div class="k11-ahora__papel">
                                <div class="k11-ahora__nombre">{acorde ? acorde.name : enSilencio ? "—" : "?"}</div>
                                {enSilencio && <span class="k11-ahora__silencio">silencio</span>}
                                {acorde && <DiagramaKharo escena={escenaDeAcorde(acorde, song.chordLabels, baseDeGradosDe(acorde, song))} />}
                            </div>
                            <div class="k11-luego">
                                <span class="k-group-label">Luego</span>
                                <div class="k11-luego__papel">
                                    <b>{acordeLuego ? acordeLuego.name : siguiente ? "—" : "Fin"}</b>
                                    {acordeLuego && <DiagramaKharo escena={escenaDeAcorde(acordeLuego, song.chordLabels, baseDeGradosDe(acordeLuego, song))} />}
                                </div>
                            </div>
                        </div>
                        <div class="k11-letra-grande">
                            <span class="k11-letra-grande__seccion">
                                {(sec.name || "").toUpperCase()}
                                {sec.repeats > 1 ? ` · ${actual.repeat + 1}.ª VEZ` : ""}
                                {actual.vuelta !== null && actual.vuelta !== undefined && actual.factor < 1 ? ` · ${Math.round(actual.factor * 100)}%` : ""}
                            </span>
                            {li === -1 ? (
                                <React.Fragment>
                                    <div class="k11-ln k11-ln--aqui k11-ln--instrumental">
                                        <div class="k11-instrumental">Instrumental</div>
                                        <div class="k11-ln__letra">{sec.bars.map((b, k) => (chordsById[b.chordId] || {}).name || "?").map((n, k) => <span key={k} class={k === actual.barIndex ? "k11-ln__ac-on" : ""}>{n} </span>)}</div>
                                    </div>
                                    {entrada && (
                                        <React.Fragment>
                                            <span class="k11-entrada">La letra entra en {entrada.compases} {entrada.compases === 1 ? "compás" : "compases"}, en «{entrada.seccion.name}»</span>
                                            <LineaAtril linea={entrada.linea} estado="luego" />
                                        </React.Fragment>
                                    )}
                                </React.Fragment>
                            ) : (
                                <React.Fragment>
                                    {li > 0 && <LineaAtril linea={lineas[li - 1]} estado="ya" />}
                                    <LineaAtril linea={lineas[li]} estado="aqui" marca={marca} />
                                    {li + 1 < lineas.length && <LineaAtril linea={lineas[li + 1]} estado="luego" />}
                                </React.Fragment>
                            )}
                        </div>
                    </div>
                    <div class="k11-carril-atril" aria-hidden="true">
                        <div class="k11-carril-atril__pista">
                            <div class="k11-cinta" ref={cinta}>
                                {ventana.map((c, k) => {
                                    const casillas = c.chordId ? trazosDeRitmo(Song.getRhythm(c.rhythmId, song.customRhythms)) : [""];
                                    const n = Math.max(1, Math.round(c.beats * 2));
                                    const ac = chordsById[c.chordId];
                                    return (
                                        <div key={c.startSeconds} class="k11-cmp" style={{ left: c.startSeconds * PX_POR_SEGUNDO, width: c.durationSeconds * PX_POR_SEGUNDO }}>
                                            <span class="k11-cmp__nombre">{ac ? ac.name : c.chordId ? "?" : "—"}</span>
                                            <div class="k11-cmp__trazos" style={{ gridTemplateColumns: `repeat(${n}, 1fr)` }}>
                                                {Array.from({ length: n }, (_, j) => {
                                                    const t = casillas[j % casillas.length];
                                                    return <i key={j} class={t ? `k11-t--${t}` : undefined}>{t === "d" ? "↓" : t === "u" ? "↑" : t === "p" ? "•" : ""}</i>;
                                                })}
                                            </div>
                                        </div>
                                    );
                                })}
                            </div>
                            <div class="k11-velo-ya" />
                            <div class="k11-linea-ahora" style={{ left: X_AHORA }} />
                        </div>
                    </div>
                </div>
            );
        }

        function SongEditor({
            song, setSong, onIrAcordes, relojCancion,
            chordLibrary, onRemoveChord, onRenameChord, onAuditionChord,
            activeSectionId, setActiveSectionId,
            playhead, isPlaying, onPlay, onStop, isLooping, setIsLooping,
            onExport, onImport, onNuevaCancion,
            songs, onAbrirCancion, onDuplicarCancion, onBorrarCancion, onBorrarTodasLasCanciones,
            onBorrarTodosLosAcordes, onMandarAcordeA,
            onPreviewRhythm, onStopPreview, previewSonando, onAviso, onElegirDestino, onBiblioteca, onProbarGolpe
        }) {
            const [chordParaInsertar, setChordParaInsertar] = useState(null);
            const [gestorAbierto, setGestorAbierto] = useState(false);
            const [menuSeccion, setMenuSeccion] = useState(null);


            /* Abrir el editor de rasgueo. Si el ritmo elegido es de fábrica no
             * se toca —son la referencia—: se crea uno propio y se selecciona,
             * que es lo que la persona quería al pulsar «editar». */
            const editarRitmo = () => {
                // El de fábrica no se toca: se escribe uno propio y se activa.
                // Si el activo ya es tuyo, la rejilla está delante y no hay nada
                // que abrir.
                if ((song.customRhythms || []).some(r => r.id === song.rhythmId)) return;

                const nuevo = Song.createStrumPattern("Mi rasgueo", Song.beatsPerBar(song.timeSignature));
                setSong(prev => ({
                    ...prev,
                    customRhythms: [...(prev.customRhythms || []), nuevo],
                    rhythmId: nuevo.id
                }));
            };

            const actualizarRitmo = (patron) => {
                setSong(prev => ({
                    ...prev,
                    customRhythms: (prev.customRhythms || []).map(r => r.id === patron.id ? patron : r)
                }));
            };

            const borrarRitmo = (id) => {
                setSong(prev => ({
                    ...prev,
                    customRhythms: (prev.customRhythms || []).filter(r => r.id !== id),
                    // Si el que se borra era el activo, se vuelve al de fábrica.
                    rhythmId: prev.rhythmId === id ? Song.DEFAULT_RHYTHM : prev.rhythmId,
                    sections: prev.sections.map(sec => sec.rhythmId === id ? { ...sec, rhythmId: null } : sec)
                }));
            };

            /* El rasgueo propio que está SONANDO, no uno que hayas abierto.
             *
             * Antes vivía tras un estado aparte (`ritmoEnEdicion`) y sólo
             * aparecía al pulsar el lápiz, así que estaba escondido detrás de un
             * icono: la parte más trabajosa de la canción era la que no se veía.
             * Si el ritmo activo es tuyo, se edita; si es de fábrica, se ofrece
             * escribir el tuyo. No hace falta abrir ni cerrar nada. */
            /* 0.11 fase 4: el que se abrió con ✎ (de una sección o de la
             * canción); si no, el propio que suena en toda la canción. */
            const [ritmoEditando, setRitmoEditando] = useState(null);
            const patronEnEdicion = (song.customRhythms || []).find(r => r.id === ritmoEditando)
                || (song.customRhythms || []).find(r => r.id === song.rhythmId);

            /* Guardar cómo se lee un acorde de fuera. Va indexado por acorde y
             * no por compás: el mismo acorde puede estar en ocho compases y la
             * lectura es la misma en los ocho. (Un acorde pivote puede cumplir
             * dos funciones distintas en dos sitios de la canción; eso hoy no se
             * puede decir, y está apuntado como deuda.) */
            const ponerLecturaArmonica = (chordId, lectura) => {
                setSong(prev => ({
                    ...prev,
                    harmony: { ...(prev.harmony || {}), [chordId]: lectura }
                }));
            };

            // El ritmo activo, para poder decir cuál es sin repetir el
            // desplegable en la cabecera.
            const ritmoDeLaCancion = Song.RHYTHM_PATTERNS.concat(song.customRhythms || [])
                .find(r => r.id === song.rhythmId) || null;

            const chordsById = {};
            chordLibrary.forEach(c => { chordsById[c.id] = c; });

            const seccionActiva = song.sections.find(s => s.id === activeSectionId) || song.sections[0];

            const actualizarSeccion = (id, parche) => {
                setSong(prev => ({
                    ...prev,
                    sections: prev.sections.map(s => s.id === id ? { ...s, ...parche } : s)
                }));
            };

            const anadirSeccion = () => {
                const nueva = Song.createSection("Parte " + (song.sections.length + 1));
                setSong(prev => ({ ...prev, sections: [...prev.sections, nueva] }));
                setActiveSectionId(nueva.id);
            };

            /* Duplicar una sección. Un segundo estribillo con un cambio de
             * dos compases es la mitad de las canciones, y rehacerlo entero era
             * la única forma de tenerlo. */
            const duplicarSeccion = (id) => {
                setSong(prev => {
                    const i = prev.sections.findIndex(s => s.id === id);
                    if (i === -1) return prev;
                    /* Copia profunda por JSON: una sección son datos puros, y
                     * una copia superficial dejaría los compases y las líneas
                     * compartidos entre las dos. */
                    const copia = JSON.parse(JSON.stringify(prev.sections[i]));
                    copia.id = `sec-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
                    copia.name = `${prev.sections[i].name} (copia)`;
                    const sections = prev.sections.slice();
                    sections.splice(i + 1, 0, copia);
                    setActiveSectionId(copia.id);
                    return { ...prev, sections };
                });
            };

            const borrarSeccion = (id) => {
                setSong(prev => {
                    const quedan = prev.sections.filter(s => s.id !== id);
                    // Una canción sin secciones no es un estado en el que se
                    // pueda seguir trabajando: siempre queda una.
                    const sections = quedan.length ? quedan : [Song.createSection("Intro")];
                    setActiveSectionId(sections[0].id);
                    return { ...prev, sections };
                });
            };

            // Añadir un acorde de la biblioteca a la sección activa, con la
            // duración de un compás completo, que es lo más habitual.
            const anadirAcordeALaSeccion = (chord) => {
                if (!seccionActiva) return;
                const id = seccionActiva.id;
                // Se parte del estado ANTERIOR, no del que capturó este render:
                // añadiendo cuatro acordes a toques rápidos, dos clics dentro del
                // mismo ciclo partirían de la misma lista y uno se perdería. Es
                // la misma razón por la que FretStepper recibe el incremento.
                setSong(prev => ({
                    ...prev,
                    sections: prev.sections.map(s => s.id === id
                        ? { ...s, bars: [...s.bars, { chordId: chord.id, beats: Song.beatsPerBar(prev.timeSignature) }] }
                        : s)
                }));
            };

            const duracion = Song.formatDuration(Song.songSeconds(song));
            const totalAcordes = song.sections.reduce((n, s) => n + s.bars.length * Math.max(1, s.repeats), 0);

            /* --- 0.2: DESHACER EN LA CANCIÓN -------------------------------
             * El mismo historial de fotos que el estudio. Con 400 ms de respiro
             * en vez de 150: al escribir la letra, cada pausa corta sería un
             * paso, y deshacer letra a letra no le sirve a nadie. */
            const historialCancion = useHistorial(song, (f) => setSong(f), 400);
            const deshacerCancion = (rehacer) => {
                const hecho = rehacer ? historialCancion.rehacer() : historialCancion.deshacer();
                if (onAviso) onAviso(hecho
                    ? (rehacer ? "Rehecho" : "Deshecho")
                    : (rehacer ? "Nada que rehacer" : "Nada que deshacer"));
            };
            const conDeshacerCancion = (mensaje) => {
                if (onAviso) onAviso(mensaje, { texto: "Deshacer", alPulsar: () => historialCancion.deshacer() });
            };
            useEffect(() => {
                const alPulsar = (e) => {
                    if (!(e.ctrlKey || e.metaKey)) return;
                    const tecla = (e.key || "").toLowerCase();
                    if (tecla !== "z" && tecla !== "y") return;
                    const foco = document.activeElement;
                    if (foco && (foco.tagName === "INPUT" || foco.tagName === "TEXTAREA" || foco.isContentEditable)) return;
                    e.preventDefault();
                    deshacerCancion(tecla === "y" || e.shiftKey);
                };
                window.addEventListener("keydown", alPulsar);
                return () => window.removeEventListener("keydown", alPulsar);
            });

            const [vistaMovil, setVistaMovil] = useState("editar");      // 'editar' | 'hoja' (sólo < 1280 px)
            const [alcance, setAlcance] = useState("cancion");           // qué suena: 'cancion' | 'seccion'
            const [dialogoRitmo, setDialogoRitmo] = useState(false);
            const [confirmarImport, setConfirmarImport] = useState(false);

            /* 0.11 fase 5: Looper y Ensayo. Se guardan en kharo.v11.cancion:
             * son cómo practicas, no parte de la canción. */
            const [looper, setLooperEstado] = useState(() => ({ activo: false, vueltas: 4, ...(leerCancionV11().looper || {}) }));
            const [ensayo, setEnsayoEstado] = useState(() => ({ activo: false, desde: 0.8, paso: 0.05, ...(leerCancionV11().ensayo || {}) }));

            const opcionesDeReproduccion = (cambios) => {
                const lp = { ...looper, ...((cambios && cambios.looper) || {}) };
                const en = { ...ensayo, ...((cambios && cambios.ensayo) || {}) };
                const sec = (cambios && cambios.seccion) || (seccionActiva && seccionActiva.id);
                return {
                    looper: lp.activo && sec ? { seccion: sec, vueltas: lp.vueltas >= 9 ? 0 : lp.vueltas } : null,
                    ensayo: en.activo ? { desde: en.desde, paso: en.paso } : null,
                    desde: cambios && cambios.desde
                };
            };
            const arrancar = (cambios) => {
                const c = { ...(cambios || {}) };
                // En Tocar se empieza donde se eligió en el recorrido (o al principio).
                if (!c.desde && !c.desdeElPrincipio && paso === "tocar" && inicioTocar) c.desde = inicioTocar;
                const solo = alcance === "seccion" && seccionActiva && !c.desde && !c.desdeElPrincipio ? seccionActiva.id : undefined;
                onPlay(solo, opcionesDeReproduccion(c));
            };
            // Cambiar algo con la canción sonando: se vuelve a arrancar con lo nuevo.
            const rearrancar = (cambios) => {
                if (!isPlaying) return;
                onStop();
                setTimeout(() => arrancar(cambios), 40);
            };
            const setLooper = (parche, reiniciar) => {
                const nuevo = { ...looper, ...parche };
                setLooperEstado(nuevo);
                guardarCancionV11({ looper: nuevo });
                if (reiniciar) rearrancar({ looper: nuevo });
            };
            const setEnsayo = (parche, reiniciar) => {
                const nuevo = { ...ensayo, ...parche };
                setEnsayoEstado(nuevo);
                guardarCancionV11({ ensayo: nuevo });
                if (reiniciar) rearrancar({ ensayo: nuevo });
            };

            const escuchar = () => {
                if (isPlaying) { onStop(); return; }
                arrancar();
            };
            useEffect(() => {
                const alPulsar = (e) => {
                    if (e.code !== "Space" && e.key !== " ") return;
                    const foco = document.activeElement;
                    if (foco && (foco.tagName === "INPUT" || foco.tagName === "TEXTAREA" || foco.tagName === "SELECT" || foco.tagName === "BUTTON" || foco.isContentEditable || foco.getAttribute("role") === "slider")) return;
                    e.preventDefault();
                    escuchar();
                };
                window.addEventListener("keydown", alPulsar);
                return () => window.removeEventListener("keydown", alPulsar);
            });

            const moverSeccion = (id, delta) => {
                setSong(prev => {
                    const i = prev.sections.findIndex(s => s.id === id);
                    const j = i + delta;
                    if (i === -1 || j < 0 || j >= prev.sections.length) return prev;
                    const sections = prev.sections.slice();
                    const [movida] = sections.splice(i, 1);
                    sections.splice(j, 0, movida);
                    return { ...prev, sections };
                });
            };

            const borrarSeccionConDeshacer = (id) => {
                const sec = song.sections.find(s => s.id === id);
                borrarSeccion(id);
                conDeshacerCancion(`Sección «${sec ? sec.name : ""}» borrada`);
            };

            const borrarRitmoConDeshacer = (id) => {
                const r = (song.customRhythms || []).find(x => x.id === id);
                borrarRitmo(id);
                setDialogoRitmo(false);
                if (onStopPreview) onStopPreview();
                conDeshacerCancion(`Rasgueo «${r ? r.name : ""}» borrado`);
            };

            const abrirEditorDeRitmo = () => {
                editarRitmo();
                setDialogoRitmo(true);
            };

            const accionesCancion = [
                { label: `Mis canciones (${songs.length})`, hacer: () => setGestorAbierto(true) },
                ...(onBiblioteca ? [{ label: "Ver en la Biblioteca", hacer: onBiblioteca }] : []),
                { label: "Nueva canción", hacer: onNuevaCancion },
                { label: "Duplicar esta canción", hacer: () => onDuplicarCancion(song.id) },
                { label: "Guardar copia de seguridad", ayuda: "Un archivo JSON con esta canción", hacer: () => onExport("json") },
                { label: "Cargar una copia de seguridad…", hacer: () => setConfirmarImport(true) }
            ];

            const accionesSeccion = seccionActiva ? [
                { label: "Duplicar la sección", hacer: () => duplicarSeccion(seccionActiva.id) },
                { label: "Sección nueva después", hacer: () => anadirSeccion() },
                { label: "Mover antes", hacer: () => moverSeccion(seccionActiva.id, -1), desactivada: song.sections[0] && song.sections[0].id === seccionActiva.id },
                { label: "Mover después", hacer: () => moverSeccion(seccionActiva.id, +1), desactivada: song.sections[song.sections.length - 1].id === seccionActiva.id },
                { label: "Borrar la sección", hacer: () => borrarSeccionConDeshacer(seccionActiva.id), estilo: { color: 'var(--k-danger)' } }
            ] : [];

            /* --- 0.11: EL PASO, LA BIBLIOTECA Y LA PEDALERA ------------------ */
            const [paso, setPasoEstado] = useState(() => {
                const p = leerCancionV11().paso;
                return PASOS_CANCION.some(x => x.id === p) ? p : "estructura";
            });
            const setPaso = (p) => { setPasoEstado(p); guardarCancionV11({ paso: p }); };
            // Tocar: la sección por la que se empieza (null = el principio).
            const [inicioTocar, setInicioTocar] = useState(null);
            const indicePaso = PASOS_CANCION.findIndex(p => p.id === paso);
            const pasoActual = PASOS_CANCION[indicePaso];

            // La pedalera es una columna fija desde 1280 px; por debajo, un
            // cajón (las reglas de .k2-inspector ya lo hacen) que se abre a mano.
            const anchoEscritorio = () => typeof window !== "undefined" && window.matchMedia && window.matchMedia("(min-width: 1280px)").matches;
            const [pedaleraAbierta, setPedaleraAbierta] = useState(anchoEscritorio);
            const [bibliotecaAbierta, setBibliotecaAbierta] = useState(false);
            const [dialogoTono, setDialogoTono] = useState(false);
            const [dialogoAtajos, setDialogoAtajos] = useState(false);   // tercera vuelta: el «?» del pie
            const cuerpoPedalera = React.useRef(null);

            // Al cambiar de paso, la pedalera se lleva sola a los pedales que
            // pesan en él (como en el prototipo).
            useEffect(() => {
                const cuerpo = cuerpoPedalera.current;
                if (!cuerpo) return;
                const ultimo = cuerpo.querySelector(`#k6-pedal-${pasoActual.foco[pasoActual.foco.length - 1]}`);
                if (!ultimo) return;
                const destino = ultimo.offsetTop - cuerpo.offsetTop + ultimo.offsetHeight - cuerpo.clientHeight + 24;
                cuerpo.scrollTop = Math.max(0, destino);
            }, [paso, pedaleraAbierta]);

            /* El cabezal del transporte. `playhead` dice compás y sección; el
             * tiempo sale de la canción desplegada. */
            const desplegada = React.useMemo(() => Song.expandSong(song), [song]);
            const planSonando = (isPlaying && relojCancion && relojCancion.current.plan) || null;
            const compasSonando = playhead && planSonando ? planSonando[playhead.indice] || null : null;
            // Para la pantalla: dónde cae ese compás en la canción entera (con
            // «desde aquí» o el looper, el plan empieza en otro sitio).
            const indiceEnCancion = playhead ? desplegada.findIndex(c => c.sectionId === playhead.sectionId && c.repeat === playhead.repeat && c.barIndex === playhead.barIndex) : -1;
            const compasEnCancion = indiceEnCancion >= 0 ? desplegada[indiceEnCancion] : null;
            const seccionSonando = compasSonando ? song.sections.find(s => s.id === compasSonando.sectionId) : null;

            const ponerBpm = (v) => setSong(prev => ({ ...prev, bpm: Math.max(30, Math.min(300, Math.round(v))) }));
            const toques = React.useRef([]);
            const marcarTempo = () => {
                const t = performance.now();
                const recientes = toques.current.filter(x => t - x < 2500);
                recientes.push(t);
                toques.current = recientes;
                if (recientes.length >= 2) ponerBpm(60000 / ((recientes[recientes.length - 1] - recientes[0]) / (recientes.length - 1)));
            };

            const todosLosRitmos = Song.RHYTHM_PATTERNS.concat(song.customRhythms || []);
            const escalaCancion = SCALE_PRESETS.find(e => e.id === song.keyScale) || SCALE_PRESETS[0];
            const nombreCortoEscala = (() => {
                const m = escalaCancion.name.match(/\(([^)]+)\)\s*$/);
                return m ? m[1] : escalaCancion.name.replace(/^(Modo|Escala)\s+/, "");
            })();

            // «+ Componer un ritmo»: uno nuevo, vacío, que pasa a sonar en toda la canción.
            const componerRitmo = () => {
                const nuevo = Song.createStrumPattern("Mi rasgueo", Song.beatsPerBar(song.timeSignature));
                setSong(prev => ({ ...prev, customRhythms: [...(prev.customRhythms || []), nuevo], rhythmId: nuevo.id }));
                setRitmoEditando(nuevo.id);
                setPaso("ritmo");
            };

            const enFoco = (id) => pasoActual.foco.includes(id);

            /* --- 0.11 fase 2: la pista ------------------------------------------ */
            const pulsosCompas = Song.beatsPerBar(song.timeSignature);
            const editarCompases = (secId, fn) => setSong(prev => ({
                ...prev,
                sections: prev.sections.map(x => x.id === secId ? { ...x, bars: fn(x.bars.slice()) } : x)
            }));

            // Soltar un acorde de la biblioteca: sobre un compás, antes o
            // después de él según la mitad; sobre una sección vacía, dentro.
            const soltarEnPista = (carga, d) => {
                if (carga.tipo === "ritmo") {
                    if (!d.seccion) return;
                    const nombre = nombreCortoRitmo(Song.getRhythm(carga.id, song.customRhythms));
                    /* Sobre un acorde (carriles Acordes o Rasgueo): solo ese
                     * acorde. Si es el mismo que ya le toca, vuelve a heredar. */
                    if (d.soltar === "compas") {
                        const k = parseInt(d.indice, 10);
                        setSong(prev => ({
                            ...prev,
                            sections: prev.sections.map(x => {
                                if (x.id !== d.seccion) return x;
                                const heredado = x.rhythmId || prev.rhythmId;
                                return { ...x, bars: x.bars.map((b, j) => {
                                    if (j !== k) return b;
                                    const { rhythmId, ...resto } = b;
                                    return carga.id === heredado ? resto : { ...resto, rhythmId: carga.id };
                                }) };
                            })
                        }));
                        setActiveSectionId(d.seccion);
                        const sec = song.sections.find(x => x.id === d.seccion);
                        const ac = sec && sec.bars[k] ? (chordsById[sec.bars[k].chordId] || {}).name : "";
                        if (onAviso) onAviso(`«${nombre}» solo en ${ac || "ese acorde"} de «${sec ? sec.name : ""}»`);
                        return;
                    }
                    // Sobre la sección (su bloque o su ritmo): toda la sección.
                    if (onAviso) onAviso(`«${nombre}» en toda la sección «${(song.sections.find(x => x.id === d.seccion) || {}).name || ""}»`);
                    setSong(prev => ({
                        ...prev,
                        sections: prev.sections.map(x => x.id !== d.seccion ? x : { ...x, rhythmId: carga.id === prev.rhythmId ? null : carga.id })
                    }));
                    setActiveSectionId(d.seccion);
                    return;
                }
                if (carga.tipo !== "acorde") return;
                if (d.soltar === "bloque") d = { ...d, soltar: "seccion" };
                const bar = { chordId: carga.chord.id, beats: pulsosCompas };
                if (d.soltar === "compas" && d.silencio) {
                    // Sobre un hueco: lo llena, del largo del hueco si es más corto que un compás.
                    const k = parseInt(d.indice, 10);
                    editarCompases(d.seccion, bars => bars[k] && bars[k].rest
                        ? llenarSilencio(bars, k, { ...bar, beats: Math.min(pulsosCompas, bars[k].beats) })
                        : bars);
                } else if (d.soltar === "compas") {
                    const i = parseInt(d.indice, 10) + (d.lado === "despues" ? 1 : 0);
                    editarCompases(d.seccion, bars => { bars.splice(i, 0, bar); return bars; });
                } else if (d.soltar === "seccion") {
                    editarCompases(d.seccion, bars => [...bars, bar]);
                } else if (d.soltar === "letra") {
                    // Fase 3: sobre la sílaba del papel.
                    const col = columnaEnHoja(Number(d.pagina), d.x);
                    const n = parseInt(d.linea, 10);
                    setSong(prev => ({
                        ...prev,
                        sections: prev.sections.map(x => x.id !== d.seccion ? x : {
                            ...x,
                            lines: x.lines.map((l, k) => k !== n ? l : { ...l, chordLine: Song.insertChordAtColumn(l.chordLine, col, carga.chord.name) })
                        })
                    }));
                    setGloboAbierto(true);
                } else return;
                setActiveSectionId(d.seccion);
                onAuditionChord(carga.chord);
            };
            const { arrastre, preparar: prepararArrastre, fantasma, recienSoltado } = useArrastreKharo(soltarEnPista);

            const [menuCompas, setMenuCompas] = useState(null);
            const [menuNueva, setMenuNueva] = useState(null);
            const [iman, setImanEstado] = useState(() => leerCancionV11().iman !== false);
            const setIman = (v) => { setImanEstado(v); guardarCancionV11({ iman: v }); };
            const [menuRitmo, setMenuRitmo] = useState(null);   // { sec | null, x, y }

            /* ✎: abrir en el compositor el ritmo de una sección (o el de la
             * canción, sin sección). Si es de fábrica se hace una copia tuya,
             * que pasa a sonar ahí mismo: los de fábrica no se tocan. */
            const editarRitmoDe = (secId) => {
                const sec = secId ? song.sections.find(x => x.id === secId) : null;
                const actual = (sec && sec.rhythmId) || song.rhythmId;
                const propio = (song.customRhythms || []).find(r => r.id === actual);
                if (propio && (!sec || sec.rhythmId)) { setRitmoEditando(propio.id); return; }
                const copia = propio
                    ? { ...JSON.parse(JSON.stringify(propio)), id: Song.newId("rit"), name: `${propio.name} · ${sec.name}` }
                    : copiaEditableDeRitmo(Song.getRhythm(actual, song.customRhythms), pulsosCompas);
                setSong(prev => ({
                    ...prev,
                    customRhythms: [...(prev.customRhythms || []), copia],
                    ...(sec
                        ? { sections: prev.sections.map(x => x.id === sec.id ? { ...x, rhythmId: copia.id } : x) }
                        : { rhythmId: copia.id })
                }));
                setRitmoEditando(copia.id);
            };

            const opcionesRitmo = (() => {
                if (!menuRitmo) return [];
                const sec = menuRitmo.sec ? song.sections.find(x => x.id === menuRitmo.sec) : null;
                const actual = sec ? sec.rhythmId : song.rhythmId;
                const poner = (id) => () => {
                    if (sec) actualizarSeccion(sec.id, { rhythmId: id });
                    else setSong(prev => ({ ...prev, rhythmId: id }));
                };
                return [
                    ...(sec ? [{ label: `${!actual ? "● " : ""}El de la canción (${nombreCortoRitmo(ritmoDeLaCancion)})`, hacer: poner(null) }] : []),
                    ...todosLosRitmos.map(r => ({ label: `${r.id === actual ? "● " : ""}${nombreCortoRitmo(r)}${r.propio ? " ★" : ""}`, hacer: poner(r.id) })),
                    { label: "✎ Editarlo en el compositor", hacer: () => editarRitmoDe(sec ? sec.id : null) }
                ];
            })();

            /* --- 0.11 fase 3: la hoja como editor ------------------------------ */
            const [pagina, setPagina] = useState(0);
            const [totalPaginas, setTotalPaginas] = useState(1);
            const [globoAbierto, setGloboAbierto] = useState(true);
            const [topGlobo, setTopGlobo] = useState(0);
            const refMesa = React.useRef(null);
            const refFilaMesa = React.useRef(null);

            // Cuántas páginas hay y dónde queda la sección elegida en la que se ve.
            React.useLayoutEffect(() => {
                const mesa = refMesa.current;
                if (!mesa) return;
                const total = mesa.querySelectorAll('[data-song-sheet="1"]').length || 1;
                if (total !== totalPaginas) setTotalPaginas(total);
                if (pagina > total - 1) setPagina(total - 1);
                const visible = mesa.querySelector('[data-song-sheet="1"]:not(.k11-pagina-oculta) [data-marco-seleccion]');
                const fila = refFilaMesa.current;
                if (visible && fila) {
                    const t = Math.max(0, Math.round(visible.getBoundingClientRect().top - fila.getBoundingClientRect().top));
                    if (Math.abs(t - topGlobo) > 1) setTopGlobo(t);
                } else if (topGlobo !== 0) setTopGlobo(0);
            });

            // Al entrar en Letra, la página donde empieza la sección elegida.
            React.useLayoutEffect(() => {
                if (paso !== "hoja" || !refMesa.current) return;
                const marco = refMesa.current.querySelector("[data-marco-seleccion]");
                const svg = marco && marco.closest('[data-song-sheet="1"]');
                const m = svg && /song-sheet-page-(\d+)/.exec(svg.id);
                if (m) setPagina(parseInt(m[1], 10));
            }, [paso]);

            const elegirEnHoja = (secId) => {
                setActiveSectionId(secId);
                setGloboAbierto(true);
            };
            const nombresDeAcordes = [];
            chordLibrary.forEach(c => { if (c.name && !nombresDeAcordes.includes(c.name)) nombresDeAcordes.push(c.name); });
            const refNombreSeccion = React.useRef(null);

            /* Un acorde de un sitio a otro, también entre secciones. Con el
             * imán, su sitio se cierra; sin él, queda un silencio. `relleno`:
             * se soltó sobre un silencio y lo llena. */
            const moverAcorde = (deSec, deK, aSec, aK, relleno) => {
                setSong(prev => {
                    const origen = prev.sections.find(x => x.id === deSec);
                    if (!origen || !origen.bars[deK] || origen.bars[deK].rest) return prev;
                    const bar = origen.bars[deK];
                    let k = aK;
                    if (iman && !relleno && deSec === aSec && aK > deK) k -= 1;
                    if (!relleno && deSec === aSec && (iman ? k === deK : (aK === deK || aK === deK + 1))) return prev;
                    let secciones = prev.sections.map(x => x.id !== deSec ? x : {
                        ...x,
                        bars: iman ? x.bars.filter((_, j) => j !== deK) : x.bars.map((b, j) => j === deK ? SILENCIO(b.beats) : b)
                    });
                    secciones = secciones.map(x => {
                        if (x.id !== aSec) return x;
                        let bars = x.bars.slice();
                        if (relleno && bars[k] && bars[k].rest) bars = llenarSilencio(bars, k, bar);
                        else bars.splice(Math.min(k, bars.length), 0, bar);
                        return { ...x, bars };
                    });
                    secciones = secciones.map(x => (x.id === deSec || x.id === aSec) ? { ...x, bars: juntarSilencios(x.bars) } : x);
                    return { ...prev, sections: secciones };
                });
                setActiveSectionId(aSec);
            };

            const moverSeccionA = (desde, a) => setSong(prev => {
                const sections = prev.sections.slice();
                const [movida] = sections.splice(desde, 1);
                sections.splice(a, 0, movida);
                return { ...prev, sections };
            });

            // Una sección nueva va DESPUÉS de la elegida, que es donde se estaba mirando.
            const nuevaSeccion = (nombreBase, enfocar) => {
                const iguales = song.sections.filter(x => (x.name || "").replace(/\s+\d+$/, "") === nombreBase).length;
                const nueva = Song.createSection(iguales ? `${nombreBase} ${iguales + 1}` : nombreBase);
                setSong(prev => {
                    const i = prev.sections.findIndex(x => x.id === (seccionActiva && seccionActiva.id));
                    const sections = prev.sections.slice();
                    sections.splice(i === -1 ? sections.length : i + 1, 0, nueva);
                    return { ...prev, sections };
                });
                setActiveSectionId(nueva.id);
                if (enfocar) setTimeout(() => { const el = refNombreSeccion.current; if (el) { el.focus(); el.select(); } }, 60);
            };

            const opcionesNueva = [
                ...SECCIONES_TIPICAS.map(n => ({ key: n, label: n, hacer: () => nuevaSeccion(n) })),
                { key: "otro", label: "Con otro nombre…", hacer: () => nuevaSeccion("Parte " + (song.sections.length + 1), true) }
            ];

            const opcionesCompas = (() => {
                if (!menuCompas) return [];
                const sec = song.sections.find(x => x.id === menuCompas.sec);
                const k = menuCompas.k;
                if (!sec || !sec.bars[k]) return [];
                const bar = sec.bars[k];
                const nombre = (chordsById[bar.chordId] || {}).name || "el acorde";
                const pulsos = (d) => () => editarCompases(sec.id, b => cambiarDuracion(b, k, Math.max(0.5, Math.min(32, b[k].beats + d)), iman));
                if (bar.rest) return [
                    { label: "Cerrar el hueco (quitar el silencio)", hacer: () => editarCompases(sec.id, b => b.filter((_, j) => j !== k)) },
                    { label: `Un pulso más (${pulsosATexto(bar.beats + 1)})`, hacer: pulsos(1) },
                    { label: `Un pulso menos (${pulsosATexto(Math.max(0.5, bar.beats - 1))})`, hacer: pulsos(-1), desactivada: bar.beats <= 1 }
                ];
                const mover = (d) => () => editarCompases(sec.id, b => { const [m] = b.splice(k, 1); b.splice(k + d, 0, m); return b; });
                return [
                    { label: "Duplicar", hacer: () => editarCompases(sec.id, b => { b.splice(k + 1, 0, { ...b[k] }); return b; }) },
                    // Dos mitades del mismo acorde: el sitio para meter otro dentro del compás.
                    { label: `Partir en dos (${pulsosATexto(bar.beats / 2)} + ${pulsosATexto(bar.beats / 2)})`, desactivada: bar.beats < 1, hacer: () => editarCompases(sec.id, b => { const mitad = b[k].beats / 2; b.splice(k, 1, { ...b[k], beats: mitad }, { ...b[k], beats: mitad }); return b; }) },
                    ...(bar.rhythmId ? [{ label: `Quitarle su ritmo (${nombreCortoRitmo(Song.getRhythm(bar.rhythmId, song.customRhythms))})`, hacer: () => editarCompases(sec.id, b => { const { rhythmId, ...resto } = b[k]; b[k] = resto; return b; }) }] : []),
                    { label: `Un pulso más (${bar.beats + 1})`, hacer: pulsos(1), desactivada: bar.beats >= 32 },
                    { label: `Un pulso menos (${Math.max(1, bar.beats - 1)})`, hacer: pulsos(-1), desactivada: bar.beats <= 1 },
                    { label: "Un compás entero más", hacer: pulsos(pulsosCompas) },
                    { label: "Un compás entero menos", hacer: pulsos(-pulsosCompas), desactivada: bar.beats <= pulsosCompas },
                    { label: "Mover antes", hacer: mover(-1), desactivada: k === 0 },
                    { label: "Mover después", hacer: mover(1), desactivada: k === sec.bars.length - 1 },
                    { label: iman ? "Quitar" : "Quitar (deja el hueco)", estilo: { color: "var(--k-danger)" }, hacer: () => { editarCompases(sec.id, b => iman ? b.filter((_, j) => j !== k) : juntarSilencios(b.map((x, j) => j === k ? SILENCIO(x.beats) : x))); conDeshacerCancion(`«${nombre}» quitado de «${sec.name}»`); } }
                ];
            })();

            const piezaPanelSeccion = () => {
                const sec = seccionActiva;
                const i = song.sections.indexOf(sec);
                const segundos = Song.beatsToSeconds(Song.sectionTotalBeats(sec), sec.bpm || song.bpm);
                return (
                    <section class="k11-panel" aria-label={`Sección «${sec.name}»`}>
                        <div class="k11-panel__t">
                            <span class="k11-tag" style={{ "--c": colorDeSeccion(sec, i) }}>{sec.name || "Sin nombre"}</span>
                            <span class="k-group-label">{sec.bars.length} acordes · {Song.sectionBeats(sec)} pulsos{sec.repeats > 1 ? ` ×${sec.repeats}` : ""} · {Song.formatDuration(segundos)}</span>
                            <span class="k11-hueco" />
                            <button type="button" class="k-btn k-btn--ghost k11-chico" onClick={() => duplicarSeccion(sec.id)}>⧉ Duplicar</button>
                            <button type="button" class="k-btn k-btn--ghost k11-chico" onClick={() => borrarSeccionConDeshacer(sec.id)}>✕ Quitar</button>
                        </div>
                        <div class="k11-campos">
                            <label class="k11-campo">
                                <span>Nombre</span>
                                <input ref={refNombreSeccion} type="text" class="k-field" value={sec.name} onChange={(e) => actualizarSeccion(sec.id, { name: e.target.value })} />
                            </label>
                            <span class="k11-campo">
                                <span>Vueltas</span>
                                <Paso etiqueta="Vueltas" valor={sec.repeats || 1} min={1} max={32} onCambio={(v) => actualizarSeccion(sec.id, { repeats: v })} formato={(v) => `×${v}`} />
                            </span>
                            <span class="k11-campo">
                                <span>Tempo</span>
                                <Paso
                                    etiqueta="Tempo de la sección"
                                    valor={sec.bpm || song.bpm}
                                    min={30} max={300}
                                    onCambio={(v) => actualizarSeccion(sec.id, { bpm: v === song.bpm ? null : v })}
                                    formato={(v) => sec.bpm ? `${v} bpm` : `${v} · el de la canción`}
                                />
                            </span>
                            <label class="k11-campo k11-campo--ancho">
                                <span>Nota</span>
                                <input type="text" class="k-field" value={sec.notes || ""} placeholder="Ej.: entra la batería, medio tiempo" onChange={(e) => actualizarSeccion(sec.id, { notes: e.target.value })} />
                            </label>
                        </div>
                        <p class="k11-panel__ayuda">Suelta acordes en el carril de la pista. Clic en uno para oírlo; clic derecho para sus pulsos, duplicarlo o quitarlo. La letra se escribe en ②.</p>
                    </section>
                );
            };

            const piezaPedaleraCancion = () => (
                <div class="k6-pedalera">
                    <div class="k6-rack">
                        {/* ============ TONALIDAD ============ */}
                        <Pedal id="tonalidad" nombre="Tonalidad" led={song.keyRoot !== null} foco={enFoco("tonalidad")}>
                            <Pantalla
                                etiqueta="Tónica"
                                rotuloAlPasar
                                valor={song.keyRoot === null ? (song.key || "Libre") : NOTE_NAMES[song.keyRoot]}
                                onAnterior={() => { const r = ciclar([null, ...NOTE_NAMES.map((_, i) => i)], song.keyRoot, -1); setSong(prev => ({ ...prev, keyRoot: r, showTheorySheet: r === null ? false : prev.showTheorySheet })); }}
                                onSiguiente={() => { const r = ciclar([null, ...NOTE_NAMES.map((_, i) => i)], song.keyRoot, 1); setSong(prev => ({ ...prev, keyRoot: r, showTheorySheet: r === null ? false : prev.showTheorySheet })); }}
                            />
                            {song.keyRoot !== null && (
                                <Pantalla
                                    etiqueta="Escala"
                                    rotuloAlPasar
                                    valor={nombreCortoEscala}
                                    titulo={escalaCancion.name}
                                    onAnterior={() => setSong(prev => ({ ...prev, keyScale: ciclar(SCALE_PRESETS.filter(e => !e.avanzada).map(e => e.id), prev.keyScale, -1) }))}
                                    onSiguiente={() => setSong(prev => ({ ...prev, keyScale: ciclar(SCALE_PRESETS.filter(e => !e.avanzada).map(e => e.id), prev.keyScale, 1) }))}
                                />
                            )}
                            <div class="k6-fila">
                                {song.keyRoot !== null && (
                                    <Palanca etiqueta="Su página" valor={song.showTheorySheet} onCambio={(v) => setSong(prev => ({ ...prev, showTheorySheet: v }))} />
                                )}
                                <BotonPedal icono="editar" rotulo="Notas" ayuda="Tonalidad, escala y nota de la canción" onClick={() => setDialogoTono(true)} />
                            </div>
                        </Pedal>

                        {/* ============ TEMPO ============ */}
                        <Pedal id="tempo" nombre="Tempo" led foco={enFoco("tempo")}
                            pisador={<Pisador etiqueta="Tap" ayuda="Toca al pulso: el tempo sale de tus toques" onPisar={marcarTempo} />}
                        >
                            <Pantalla etiqueta="Tempo" rotuloAlPasar onAnterior={() => ponerBpm(song.bpm - 1)} onSiguiente={() => ponerBpm(song.bpm + 1)}>
                                {song.bpm} bpm<small>{song.timeSignature}</small>
                            </Pantalla>
                            <div class="k6-fila">
                                <Perilla etiqueta="Bpm" valor={song.bpm} min={30} max={300} paso={1} onCambio={ponerBpm} sinValor />
                                <Perilla
                                    etiqueta="Compás"
                                    valor={Math.max(0, Song.TIME_SIGNATURES.findIndex(t => t.id === song.timeSignature))}
                                    min={0} max={Song.TIME_SIGNATURES.length - 1} paso={1}
                                    formato={(i) => Song.TIME_SIGNATURES[i].id}
                                    onCambio={(i) => setSong(prev => ({ ...prev, timeSignature: Song.TIME_SIGNATURES[i].id }))}
                                />
                            </div>
                        </Pedal>

                        {/* ============ RITMO ============ */}
                        <Pedal id="ritmo" nombre="Ritmo" led foco={enFoco("ritmo")}>
                            <Pantalla
                                etiqueta="Ritmo de la canción"
                                rotuloAlPasar
                                titulo={ritmoDeLaCancion ? ritmoDeLaCancion.name : undefined}
                                onAnterior={() => setSong(prev => ({ ...prev, rhythmId: ciclar(todosLosRitmos.map(r => r.id), prev.rhythmId, -1) }))}
                                onSiguiente={() => setSong(prev => ({ ...prev, rhythmId: ciclar(todosLosRitmos.map(r => r.id), prev.rhythmId, 1) }))}
                            >
                                {nombreCortoRitmo(ritmoDeLaCancion)}<small>toda la canción</small>
                            </Pantalla>
                            {ritmoDeLaCancion && <TrazosRitmo ritmo={ritmoDeLaCancion} lcd />}
                        </Pedal>

                        {/* ============ ETIQUETA ============ */}
                        <Pedal id="etiqueta" nombre="Etiqueta" led foco={enFoco("etiqueta")}>
                            <SelectorRotativo
                                etiqueta="En los diagramas"
                                valor={song.chordLabels || "dedos"}
                                onCambio={(v) => setSong(prev => ({ ...prev, chordLabels: v }))}
                                opciones={[
                                    { id: "dedos", label: "Dedos", ayuda: "El número del dedo que pisa cada nota" },
                                    { id: "notas", label: "Notas", ayuda: "El nombre de cada nota" },
                                    { id: "grados", label: "Grados", ayuda: "Qué grado es cada nota" }
                                ]}
                            />
                            {song.chordLabels === "grados" && (
                                <Conmutador
                                    etiqueta="Grados contados desde"
                                    rotulo="Contados desde"
                                    valor={song.keyRoot === null ? "acorde" : (song.degreeBasis || "acorde")}
                                    onCambio={(v) => { if (v === "tonalidad" && song.keyRoot === null) return; setSong(prev => ({ ...prev, degreeBasis: v })); }}
                                    opciones={[
                                        { id: "acorde", label: "Acorde", ayuda: "1, 3, 5, 7 dentro del propio acorde" },
                                        { id: "tonalidad", label: "Tono", ayuda: song.keyRoot === null ? "Elige una tonalidad para contar desde ella" : "El grado dentro de la tonalidad" }
                                    ]}
                                />
                            )}
                        </Pedal>

                        {/* ============ LOOPER ============
                            Repite la sección elegida tantas vueltas como diga la
                            perilla (∞ = sin fin) y luego sigue la canción. */}
                        <Pedal id="looper" nombre="Looper" led={looper.activo} foco={enFoco("looper")}
                            pisador={<Pisador etiqueta="Repetir" activo={looper.activo} ayuda="Repetir la sección elegida" onPisar={() => setLooper({ activo: !looper.activo }, true)} />}
                        >
                            <Pantalla etiqueta="Looper" rotuloAlPasar>
                                {!looper.activo
                                    ? <React.Fragment>⟳ Apagado<small>repetir la sección elegida</small></React.Fragment>
                                    : isPlaying && playhead && playhead.vuelta !== null && playhead.vuelta !== undefined && compasSonando && compasSonando.sectionId === (seccionSonando && seccionSonando.id)
                                        ? <React.Fragment>⟳ {seccionSonando.name}<small>vuelta {playhead.vuelta + 1}{looper.vueltas >= 9 ? "" : ` de ${looper.vueltas}`}</small></React.Fragment>
                                        : <React.Fragment>⟳ {seccionActiva ? seccionActiva.name : "—"}<small>{looper.vueltas >= 9 ? "sin fin" : `${looper.vueltas} vueltas y sigue`}</small></React.Fragment>}
                            </Pantalla>
                            <div class="k6-fila">
                                <Perilla etiqueta="Vueltas" valor={looper.vueltas} min={1} max={9} paso={1} formato={(v) => v >= 9 ? "∞" : String(v)} onCambio={(v) => setLooper({ vueltas: v })} />
                            </div>
                        </Pedal>

                        {/* ============ ENSAYO ============
                            El tempo empieza más lento y sube en cada vuelta hasta
                            el de la canción. Sin Looper, repite lo que suene. */}
                        <Pedal id="ensayo" nombre="Ensayo" led={ensayo.activo} foco={enFoco("ensayo")}
                            pisador={<Pisador etiqueta="Ensayar" activo={ensayo.activo} ayuda="Subir el tempo vuelta a vuelta" onPisar={() => setEnsayo({ activo: !ensayo.activo }, true)} />}
                        >
                            <Pantalla etiqueta="Ensayo" rotuloAlPasar>
                                {ensayo.activo && isPlaying && playhead && playhead.factor !== undefined && playhead.vuelta !== null
                                    ? <React.Fragment>{Math.round(playhead.bpm)} bpm · {Math.round(playhead.factor * 100)}%<small>{playhead.factor < 1 ? `sube en la vuelta ${playhead.vuelta + 2}` : "ya a tempo"}</small></React.Fragment>
                                    : <React.Fragment>{Math.round(ensayo.desde * 100)}% → 100%<small>+{Math.round(ensayo.paso * 100)}% cada vuelta</small></React.Fragment>}
                            </Pantalla>
                            <div class="k6-fila">
                                <Perilla etiqueta="Desde" valor={Math.round(ensayo.desde * 100)} min={40} max={95} paso={5} formato={(v) => `${v}%`} onCambio={(v) => setEnsayo({ desde: v / 100 })} />
                                <Perilla etiqueta="Paso" valor={Math.round(ensayo.paso * 100)} min={1} max={20} paso={1} formato={(v) => `+${v}%`} onCambio={(v) => setEnsayo({ paso: v / 100 })} />
                            </div>
                        </Pedal>
                    </div>
                </div>
            );

            // El recorrido de Tocar: las secciones en fila, del ancho de lo que duran.
            const piezaRecorrido = () => {
                const indiceSonando = seccionSonando ? song.sections.findIndex(s => s.id === seccionSonando.id) : -1;
                return (
                    <div class="k11-recorrido">
                        <span class="k-group-label">{compasEnCancion ? Song.formatDuration(compasEnCancion.startSeconds) : "0:00"}</span>
                        <div class="k11-recorrido__barra">
                            {song.sections.map((s, i) => (
                                <button
                                    key={s.id}
                                    type="button"
                                    class={`k11-recorrido__tramo${i < indiceSonando ? " k11-recorrido__tramo--hecho" : ""}${i === indiceSonando ? " k11-recorrido__tramo--aqui" : ""}${inicioTocar === s.id ? " k11-recorrido__tramo--sel" : ""}`}
                                    style={{ flexGrow: Math.max(1, Song.sectionTotalBeats(s)), "--c": colorDeSeccion(s, i) }}
                                    onClick={() => { setActiveSectionId(s.id); setInicioTocar(s.id); if (isPlaying) rearrancar({ desde: s.id, seccion: s.id }); }}
                                    title={`${s.name} · ${s.bars.length} acordes${s.repeats > 1 ? ` ×${s.repeats}` : ""}. ${isPlaying ? "Clic: seguir desde aquí" : "Clic: empezar desde aquí"}`}
                                >
                                    {s.name || "—"}
                                </button>
                            ))}
                        </div>
                        <span class="k-group-label">{duracion}</span>
                    </div>
                );
            };

            const opcionesExportar = [
                { label: "PDF", ayuda: "La hoja en A4", hacer: () => onExport("pdf") },
                { label: "PNG", ayuda: "La hoja como imagen", hacer: () => onExport("png") },
                { label: "SVG", ayuda: "La hoja en vectores", hacer: () => onExport("svg") },
                { label: "Copia de seguridad (JSON)", hacer: () => onExport("json") }
            ];

            const conBiblioteca = paso !== "tocar";

            return (
                <div class={`k11 k11--${paso}`}>
                    {/* --- LA BARRA: qué canción, deshacer y exportar --- */}
                    <div class="k11-barra">
                        <div class="k11-barra__izq">
                        {conBiblioteca && (
                            <BotonIcono icono="biblioteca" etiqueta={paso === "ritmo" ? "Tus ritmos" : "Tus acordes"} activo={bibliotecaAbierta} onClick={() => setBibliotecaAbierta(v => !v)} className="k11-solo-estrecho" />
                        )}
                        <input
                            type="text"
                            class="k11-titulo"
                            aria-label="Título de la canción"
                            value={song.title}
                            onChange={(e) => setSong(prev => ({ ...prev, title: e.target.value }))}
                        />
                        <MenuCanciones etiqueta={`Canciones (${songs.length})`} opciones={accionesCancion} />
                        <span class="k-chip k11-no-movil">{duracion}</span>
                        <span class="k-chip k11-no-movil">{totalAcordes} acordes</span>
                        </div>

                        {/* El transporte: el mismo en los cuatro pasos, como en un DAW. */}
                        <div class="k11-transporte" role="group" aria-label="Transporte">
                            <button type="button" class="k11-tr-btn" aria-label="Desde el principio" title="Desde el principio"
                                onClick={() => { setInicioTocar(null); if (isPlaying) rearrancar({ desdeElPrincipio: true }); else arrancar({ desdeElPrincipio: true }); }}>
                                <svg viewBox="0 0 24 24" width="14" height="14" aria-hidden="true"><path d="M6 5h2v14H6zM20 5v14L9 12z" fill="currentColor" /></svg>
                            </button>
                            <button type="button" class={`k11-tr-btn k11-tr-btn--play${isPlaying ? " k11-tr-btn--on" : ""}`} aria-label={isPlaying ? "Parar (espacio)" : "Escuchar (espacio)"} title={isPlaying ? "Parar (espacio)" : "Escuchar (espacio)"} onClick={escuchar}>
                                {isPlaying
                                    ? <svg viewBox="0 0 24 24" width="14" height="14" aria-hidden="true"><rect x="6" y="6" width="12" height="12" rx="1.5" fill="currentColor" /></svg>
                                    : <svg viewBox="0 0 24 24" width="14" height="14" aria-hidden="true"><path d="M7 4l13 8-13 8z" fill="currentColor" /></svg>}
                            </button>
                            <button type="button" class={`k11-tr-btn${isLooping ? " k11-tr-btn--on" : ""}`} aria-pressed={isLooping} aria-label="Repetir al acabar" title="Repetir al acabar" onClick={() => setIsLooping(v => !v)}>
                                <svg viewBox="0 0 24 24" width="15" height="15" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M17 2l3 3-3 3" /><path d="M4 11V9a4 4 0 0 1 4-4h12" /><path d="M7 22l-3-3 3-3" /><path d="M20 13v2a4 4 0 0 1-4 4H4" /></svg>
                            </button>
                            <div class="k11-tr-lcd" aria-live="off">
                                <b>{compasSonando && compasEnCancion ? Song.formatDuration(compasEnCancion.startSeconds) : "0:00"}<i> / {duracion}</i></b>
                                <small>{compasSonando && compasEnCancion
                                    ? `c.${indiceEnCancion + 1} · ${seccionSonando ? seccionSonando.name : ""}`
                                    : (alcance === "seccion" && seccionActiva ? `solo ${seccionActiva.name}` : "parado")}</small>
                            </div>
                            <span class="k-tabs k11-tr-alcance k11-no-movil" role="group" aria-label="Qué suena">
                                <button type="button" class={`k-tab${alcance === "cancion" ? " k-tab--active" : ""}`} aria-pressed={alcance === "cancion"} onClick={() => setAlcance("cancion")}>Toda</button>
                                <button type="button" class={`k-tab${alcance === "seccion" ? " k-tab--active" : ""}`} aria-pressed={alcance === "seccion"} title={seccionActiva ? `Solo «${seccionActiva.name}»` : undefined} onClick={() => setAlcance("seccion")}>Sección</button>
                            </span>
                        </div>

                        <div class="k11-barra__der">
                        <BotonIcono icono="deshacer" etiqueta="Deshacer (Ctrl+Z)" onClick={() => deshacerCancion(false)} disabled={!historialCancion.hayQueDeshacer} />
                        <BotonIcono icono="rehacer" etiqueta="Rehacer (Ctrl+Shift+Z)" onClick={() => deshacerCancion(true)} disabled={!historialCancion.hayQueRehacer} />
                        <BotonPartido etiqueta="Exportar PDF" icono="exportar" onClick={() => onExport("pdf")} etiquetaMenu="Más formatos" opciones={opcionesExportar} />
                        <button
                            type="button"
                            onClick={() => setPedaleraAbierta(v => !v)}
                            aria-pressed={pedaleraAbierta}
                            class={`k-btn k-btn--touch k2-boton-texto k5-panel ${pedaleraAbierta ? "k5-panel--activo" : "k-btn--ghost"}`}
                            title={pedaleraAbierta ? "Ocultar la pedalera" : "Mostrar la pedalera"}
                        >
                            <Icono nombre="panel" />
                            <span class="k11-no-movil">Pedalera</span>
                        </button>
                        </div>
                    </div>

                    <div class="k11-trabajo">
                        {/* --- LA BIBLIOTECA --- */}
                        {conBiblioteca && (
                            <aside class={`k11-lateral${bibliotecaAbierta ? " k11-lateral--abierta" : ""}`} aria-label={paso === "ritmo" ? "Tus ritmos" : "Tus acordes"}>
                                <BibliotecaCancion
                                    paso={paso}
                                    chords={chordLibrary}
                                    song={song}
                                    destino={seccionActiva ? seccionActiva.name : "—"}
                                    onEscucharAcorde={(c) => onAuditionChord(c)}
                                    onAnadirAcorde={(c) => {
                                        onAuditionChord(c);
                                        if (paso === "hoja") { setChordParaInsertar(c.name); setGloboAbierto(true); return; }
                                        anadirAcordeALaSeccion(c);
                                    }}
                                    onIrAcordes={onIrAcordes}
                                    onElegirRitmo={(id) => {
                                        setSong(prev => ({ ...prev, rhythmId: id }));
                                        if (onAviso) onAviso(`«${nombreCortoRitmo(Song.getRhythm(id, song.customRhythms))}» en toda la canción. Para una sección o un acorde, arrástralo encima.`);
                                    }}
                                    onComponer={componerRitmo}
                                    onPrepararArrastre={paso !== "tocar" ? prepararArrastre : null}
                                    recienSoltado={recienSoltado}
                                />
                            </aside>
                        )}
                        {conBiblioteca && bibliotecaAbierta && <div class="k11-velo" onClick={() => setBibliotecaAbierta(false)} aria-hidden="true" />}

                        {/* --- EL CENTRO --- */}
                        <main class="k11-centro">
                            {gestorAbierto && (
                                <GestorArchivos
                                    titulo="Tus canciones"
                                    nuevo="+ Nueva canción"
                                    abierto="abierta"
                                    elementos={songs}
                                    activoId={song.id}
                                    resumen={(s) => {
                                        const compases = s.sections.reduce((n, sec) => n + sec.bars.length, 0);
                                        const acordes = new Set();
                                        s.sections.forEach(sec => sec.bars.forEach(b => acordes.add(b.chordId)));
                                        return `${s.sections.length} ${s.sections.length === 1 ? "sección" : "secciones"} · ${compases} compases · ${acordes.size} acordes`;
                                    }}
                                    onAbrir={onAbrirCancion}
                                    onNuevo={onNuevaCancion}
                                    onDuplicar={onDuplicarCancion}
                                    onBorrar={onBorrarCancion}
                                    onBorrarTodo={onBorrarTodasLasCanciones}
                                    onCerrar={() => setGestorAbierto(false)}
                                />
                            )}

                            {menuSeccion && (
                                <MenuContextualAccesible
                                    x={menuSeccion.x}
                                    y={menuSeccion.y}
                                    titulo={menuSeccion.nombre}
                                    onCerrar={() => setMenuSeccion(null)}
                                    opciones={accionesSeccion}
                                />
                            )}

                            {paso === "estructura" && (
                                <div class="k11-daw">
                                    <PistaCancion
                                        herramientas={
                                            <React.Fragment>
                                            <button
                                                type="button"
                                                class="k-btn k-btn--outline k11-chico"
                                                aria-haspopup="menu"
                                                aria-expanded={!!menuNueva}
                                                onClick={(e) => { const r = e.currentTarget.getBoundingClientRect(); setMenuNueva({ x: r.left, y: r.bottom + 4 }); }}
                                            >
                                                + Sección ▾
                                            </button>
                                                <BotonIman iman={iman} onCambio={(v) => { setIman(v); if (onAviso) onAviso(v ? "Imán encendido: al mover o encoger un acorde, la canción se corre" : "Imán apagado: al mover o encoger un acorde queda su hueco"); }} />
                                            </React.Fragment>
                                        }
                                        song={song}
                                        chordsById={chordsById}
                                        activaId={seccionActiva ? seccionActiva.id : null}
                                        onSeleccionar={setActiveSectionId}
                                        onMoverSeccion={moverSeccionA}
                                        onTocarCompas={(id, k, chord) => { setActiveSectionId(id); if (chord) onAuditionChord(chord); }}
                                        onMenuCompas={(sec, k, x, y) => { setActiveSectionId(sec); setMenuCompas({ sec, k, x, y }); }}
                                        onMoverAcorde={moverAcorde}
                                        onPulsosAcorde={(sec, k, beats) => editarCompases(sec, b => cambiarDuracion(b, k, beats, iman))}
                                        iman={iman}
                                        playhead={playhead}
                                        destino={arrastre && arrastre.destino}
                                    />
                                    {seccionActiva && piezaPanelSeccion()}
                                </div>
                            )}
                            {menuNueva && (
                                <MenuContextualAccesible x={menuNueva.x} y={menuNueva.y} titulo="Sección nueva" opciones={opcionesNueva} onCerrar={() => setMenuNueva(null)} />
                            )}
                            {menuCompas && opcionesCompas.length > 0 && (
                                <MenuContextualAccesible x={menuCompas.x} y={menuCompas.y} titulo="Acorde" opciones={opcionesCompas} onCerrar={() => setMenuCompas(null)} />
                            )}

                            {paso === "hoja" && (
                                <div class="k11-hoja">
                                    <div class="k11-mesa k11-mesa--hoja" ref={refMesa}>
                                        <div class="k11-mesa__fila" ref={refFilaMesa}>
                                            <div class="k11-mesa__papel">
                                                <SongSheet
                                                    song={song}
                                                    chordLibrary={chordLibrary}
                                                    paginaVisible={pagina}
                                                    edicion={{
                                                        seccionId: seccionActiva ? seccionActiva.id : null,
                                                        onElegir: elegirEnHoja,
                                                        destino: arrastre && arrastre.destino
                                                    }}
                                                />
                                                <p class="k11-mesa__pie">Toca una sección del papel para escribir su letra. El orden de las secciones se cambia en ①.</p>
                                            </div>
                                            {globoAbierto && seccionActiva && (
                                                <aside class="k11-globo" style={{ "--top": `${topGlobo}px` }} aria-label={`Letra de «${seccionActiva.name}»`}>
                                                    <div class="k11-globo__cab">
                                                        <span class="k11-tag" style={{ "--c": colorDeSeccion(seccionActiva, song.sections.indexOf(seccionActiva)) }}>{seccionActiva.name || "Sin nombre"}</span>
                                                        <span class="k-group-label">{seccionActiva.lines.length} {seccionActiva.lines.length === 1 ? "verso" : "versos"}</span>
                                                        <span class="k11-hueco" />
                                                        <BotonIcono icono="cerrar" etiqueta="Cerrar el globo" onClick={() => setGloboAbierto(false)} />
                                                    </div>
                                                    {nombresDeAcordes.length > 0 && (
                                                        <div class="k11-globo__chips" role="group" aria-label="Acorde para colocar">
                                                            {nombresDeAcordes.map(n => (
                                                                <button
                                                                    key={n}
                                                                    type="button"
                                                                    class={`k-chip k11-chip${chordParaInsertar === n ? " k11-chip--on" : ""}`}
                                                                    aria-pressed={chordParaInsertar === n}
                                                                    onClick={() => setChordParaInsertar(chordParaInsertar === n ? null : n)}
                                                                >
                                                                    {n}
                                                                </button>
                                                            ))}
                                                        </div>
                                                    )}
                                                    <LyricEditor
                                                        lines={seccionActiva.lines}
                                                        chordParaInsertar={chordParaInsertar}
                                                        lineaActiva={playhead && playhead.sectionId === seccionActiva.id ? playhead.lineIndex : -1}
                                                        onChange={(i, linea) => actualizarSeccion(seccionActiva.id, { lines: seccionActiva.lines.map((l, k) => k === i ? linea : l) })}
                                                        onAdd={() => actualizarSeccion(seccionActiva.id, { lines: [...seccionActiva.lines, { chordLine: "", lyric: "" }] })}
                                                        onRemove={(i) => actualizarSeccion(seccionActiva.id, { lines: seccionActiva.lines.filter((_, k) => k !== i) })}
                                                    />
                                                </aside>
                                            )}
                                        </div>
                                    </div>
                                    {totalPaginas > 1 && (
                                        <div class="k11-mando-v" role="group" aria-label="Páginas">
                                            <button type="button" aria-label="Página anterior" disabled={pagina === 0} onClick={() => setPagina(pagina - 1)}>▲</button>
                                            <b aria-live="polite">{pagina + 1}</b>
                                            <span>pág.</span>
                                            <button type="button" aria-label="Página siguiente" disabled={pagina >= totalPaginas - 1} onClick={() => setPagina(pagina + 1)}>▼</button>
                                            <small>de {totalPaginas}</small>
                                        </div>
                                    )}
                                </div>
                            )}

                            {/* Exportar lee las páginas del DOM: en los pasos sin
                                hoja a la vista, va escondida aquí. */}
                            {(paso === "estructura" || paso === "ritmo") && (
                                <div class="k11-hoja-oculta" aria-hidden="true">
                                    <SongSheet song={song} chordLibrary={chordLibrary} />
                                </div>
                            )}

                            {paso === "ritmo" && (
                                <div class="k11-daw">
                                    <PistaCancion
                                        modo="ritmo"
                                        herramientas={
                                            <React.Fragment>
                                                <span class="k-label">Ritmo de toda la canción</span>
                                                <button
                                                    type="button"
                                                    class="k-btn k-btn--outline k11-chico"
                                                    aria-haspopup="menu"
                                                    aria-expanded={!!(menuRitmo && !menuRitmo.sec)}
                                                    onClick={(e) => { const r = e.currentTarget.getBoundingClientRect(); setMenuRitmo({ sec: null, x: r.left, y: r.bottom + 4 }); }}
                                                >
                                                    {nombreCortoRitmo(ritmoDeLaCancion)} ▾
                                                </button>
                                                <span class="k11-panel__ayuda k11-no-movil">suelta un ritmo en el carril Ritmo para una sección, o sobre un acorde para ese acorde</span>
                                                <BotonIman iman={iman} onCambio={(v) => { setIman(v); if (onAviso) onAviso(v ? "Imán encendido: al mover o encoger un acorde, la canción se corre" : "Imán apagado: al mover o encoger un acorde queda su hueco"); }} />
                                            </React.Fragment>
                                        }
                                        song={song}
                                        chordsById={chordsById}
                                        activaId={seccionActiva ? seccionActiva.id : null}
                                        onSeleccionar={setActiveSectionId}
                                        onMoverSeccion={moverSeccionA}
                                        onTocarCompas={(id, k, chord) => { setActiveSectionId(id); if (chord) onAuditionChord(chord); }}
                                        onMenuCompas={(sec, k, x, y) => { setActiveSectionId(sec); setMenuCompas({ sec, k, x, y }); }}
                                        onMoverAcorde={moverAcorde}
                                        onPulsosAcorde={(sec, k, beats) => editarCompases(sec, b => cambiarDuracion(b, k, beats, iman))}
                                        iman={iman}
                                        onMenuRitmo={(sec, x, y) => setMenuRitmo({ sec, x, y })}
                                        onEditarRitmo={editarRitmoDe}
                                        playhead={playhead}
                                        destino={arrastre && arrastre.destino}
                                    />

                                    <section class="k11-panel k11-componer">
                                        <div class="k11-panel__t">
                                            <span class="k-label k11-lima">Componer</span>
                                            {patronEnEdicion ? (
                                                <React.Fragment>
                                                    <span class="k-chip">★ {patronEnEdicion.name}</span>
                                                    <span class="k11-panel__ayuda">
                                                        {(() => {
                                                            const donde = song.sections.filter(x => x.rhythmId === patronEnEdicion.id).map(x => x.name);
                                                            if (song.rhythmId === patronEnEdicion.id) donde.unshift("toda la canción");
                                                            return donde.length ? `suena en ${donde.join(", ")}` : "no suena en ninguna sección";
                                                        })()}
                                                    </span>
                                                    <span class="k11-hueco" />
                                                    <BotonBorrar onClick={() => { setRitmoEditando(null); borrarRitmoConDeshacer(patronEnEdicion.id); }} title={`Borrar el rasgueo «${patronEnEdicion.name}»`} label="Borrar" />
                                                </React.Fragment>
                                            ) : (
                                                <span class="k11-panel__ayuda">«{nombreCortoRitmo(ritmoDeLaCancion)}» es de fábrica. Con ✎ en una sección haces tu versión; con «+ Componer un ritmo», uno desde cero.</span>
                                            )}
                                        </div>
                                        {patronEnEdicion ? (
                                            <StrumEditor
                                                key={patronEnEdicion.id}
                                                pattern={patronEnEdicion}
                                                onChange={actualizarRitmo}
                                                onPlay={() => onPreviewRhythm(patronEnEdicion)}
                                                onStop={onStopPreview}
                                                onProbarGolpe={onProbarGolpe}
                                                sonando={previewSonando}
                                                bpm={(seccionActiva && seccionActiva.bpm) || song.bpm}
                                                onAviso={onAviso}
                                            />
                                        ) : (
                                            <div class="k11-fila-botones">
                                                <button type="button" onClick={() => editarRitmoDe(null)} class="k-btn k-btn--primary k-btn--touch k2-boton-texto">
                                                    <Icono nombre="editar" />
                                                    <span>Hacer mi versión de «{nombreCortoRitmo(ritmoDeLaCancion)}»</span>
                                                </button>
                                                <button type="button" onClick={componerRitmo} class="k-btn k-btn--outline k-btn--touch k2-boton-texto">Uno desde cero</button>
                                            </div>
                                        )}
                                    </section>
                                </div>
                            )}
                            {menuRitmo && opcionesRitmo.length > 0 && (
                                <MenuContextualAccesible x={menuRitmo.x} y={menuRitmo.y} titulo={menuRitmo.sec ? "Ritmo de la sección" : "Ritmo de la canción"} opciones={opcionesRitmo} onCerrar={() => setMenuRitmo(null)} />
                            )}

                            {paso === "tocar" && (
                                <div class="k11-atril">
                                    {piezaRecorrido()}
                                    <AtrilCancion
                                        song={song}
                                        chordsById={chordsById}
                                        plan={planSonando || desplegada}
                                        indice={planSonando && playhead
                                            ? playhead.indice
                                            : Math.max(0, inicioTocar ? desplegada.findIndex(c => c.sectionId === inicioTocar) : 0)}
                                        sonando={!!(planSonando && playhead)}
                                        reloj={relojCancion}
                                    />
                                    {/* Exportar sigue leyendo la hoja del DOM. */}
                                    <div class="k11-hoja-oculta" aria-hidden="true"><SongSheet song={song} chordLibrary={chordLibrary} /></div>
                                </div>
                            )}
                        </main>

                        {/* --- LA PEDALERA --- */}
                        {pedaleraAbierta && <div class="k2-velo k11-velo-pedalera" onClick={() => setPedaleraAbierta(false)} aria-hidden="true" />}
                        {pedaleraAbierta && (
                            <aside class="k2-inspector k6-inspector k11-pedalera" aria-label="Pedalera de la canción">
                                <div class="k-sheet-handle md:hidden"></div>
                                <div class="k2-inspector__cabeza k6-inspector__cabeza">
                                    <div class="k8-pedalera-titulo">
                                        <h2 class="k6-inspector__titulo">Pedalera</h2>
                                        <p class="k8-pedalera-titulo__sub">Igual en los cuatro pasos</p>
                                    </div>
                                    <BotonIcono icono="cerrar" etiqueta="Cerrar la pedalera" onClick={() => setPedaleraAbierta(false)} className="k2-cerrar-inspector" />
                                </div>
                                <div ref={cuerpoPedalera} class="k2-inspector__cuerpo k6-inspector__cuerpo">
                                    {piezaPedaleraCancion()}
                                </div>
                            </aside>
                        )}
                    </div>

                    {/* --- LOS PASOS, EN LA BASE --- */}
                    <footer class="k11-pasos">
                        {/* Tercera vuelta: el «?» de ayuda, como en el Taller. El
                            tutorial llega en otra etapa. */}
                        <span class="k11-pasos__izq">
                            <MenuAyuda opciones={[
                                { icono: "teclado", label: "Atajos de teclado", hacer: () => setDialogoAtajos(true) },
                                { icono: "abrir", label: "Tutorial", hacer: () => { if (onAviso) onAviso("El tutorial llega pronto."); } }
                            ]} />
                            <span class="k11-pasos__ayuda"><b>Paso {indicePaso + 1} de 4</b> · {pasoActual.ayuda}</span>
                        </span>
                        <nav class="k-tabs k11-pasos__tabs" aria-label="Pasos de la canción">
                            {PASOS_CANCION.map((p, i) => (
                                <React.Fragment key={p.id}>
                                    {i > 0 && <span class="k11-pasos__sep" aria-hidden="true">›</span>}
                                    <button
                                        type="button"
                                        class={`k-tab${p.id === paso ? " k-tab--active" : ""}${i < indicePaso ? " k11-paso--hecho" : ""}`}
                                        aria-current={p.id === paso ? "step" : undefined}
                                        onClick={() => setPaso(p.id)}
                                    >
                                        <span class="k11-paso__num">{i + 1}</span>
                                        <span class="k11-paso__nombre">{p.label}</span>
                                    </button>
                                </React.Fragment>
                            ))}
                        </nav>
                        <span class="k11-pasos__der">
                            <button type="button" class="k-btn k-btn--ghost k11-chico" style={{ visibility: indicePaso > 0 ? "visible" : "hidden" }} onClick={() => setPaso(PASOS_CANCION[indicePaso - 1].id)}>‹ <span class="k11-no-movil">Anterior</span></button>
                            <button type="button" class="k-btn k-btn--outline k11-chico" style={{ visibility: indicePaso < 3 ? "visible" : "hidden" }} onClick={() => setPaso(PASOS_CANCION[indicePaso + 1].id)}><span class="k11-no-movil">Siguiente</span> ›</button>
                        </span>
                    </footer>

                    {fantasma}

                    {dialogoAtajos && (
                        <Dialogo titulo="Atajos de Canción" ancho="460px" onCerrar={() => setDialogoAtajos(false)}
                            acciones={<button type="button" onClick={() => setDialogoAtajos(false)} class="k-btn k-btn--primary k-btn--touch px-4 py-2.5 k-text-sm">Listo</button>}>
                            <dl class="k11-atajos">
                                <dt><kbd>Espacio</kbd></dt><dd>Tocar o parar la canción</dd>
                                <dt><kbd>Intro</kbd></dt><dd>Escuchar el acorde elegido en la pista</dd>
                                <dt><kbd>Alt</kbd> + <kbd>←</kbd> <kbd>→</kbd></dt><dd>Mover la sección o el acorde elegido</dd>
                                <dt><kbd>Mayús</kbd> + <kbd>←</kbd> <kbd>→</kbd></dt><dd>Medio pulso más o menos para el acorde elegido</dd>
                                <dt>Clic derecho</dt><dd>Más opciones de un acorde, una sección o una casilla del ritmo</dd>
                            </dl>
                        </Dialogo>
                    )}

                    {/* La tarjeta «Tonalidad y notas» de siempre, en un diálogo. */}
                    {dialogoTono && (
                        <Dialogo titulo="Tonalidad y notas" ancho="520px" onCerrar={() => setDialogoTono(false)}
                            acciones={<button type="button" onClick={() => setDialogoTono(false)} class="k-btn k-btn--primary k-btn--touch px-4 py-2.5 k-text-sm">Listo</button>}
                        >
                            <div class="k2-dos-columnas">
                                <Campo etiqueta="Tonalidad" ayuda={song.keyRoot === null ? "Libre: se guarda lo que escribas, sin teoría." : undefined}>
                                    {(id, ayuda) => (
                                        <select
                                            id={id}
                                            aria-describedby={ayuda}
                                            value={song.keyRoot === null ? "" : String(song.keyRoot)}
                                            onChange={(e) => setSong(prev => ({
                                                ...prev,
                                                keyRoot: e.target.value === "" ? null : parseInt(e.target.value),
                                                showTheorySheet: e.target.value === "" ? false : prev.showTheorySheet
                                            }))}
                                        >
                                            <option value="">Libre</option>
                                            {NOTE_NAMES.map((n, i) => <option key={n} value={String(i)}>{n}</option>)}
                                        </select>
                                    )}
                                </Campo>
                                {song.keyRoot === null ? (
                                    <Campo etiqueta="Escríbela">
                                        {(id) => <input id={id} type="text" value={song.key} onChange={(e) => setSong(prev => ({ ...prev, key: e.target.value }))} placeholder="Ej.: Re menor" />}
                                    </Campo>
                                ) : (
                                    <Campo etiqueta="Escala">
                                        {(id) => (
                                            <select id={id} value={song.keyScale} onChange={(e) => setSong(prev => ({ ...prev, keyScale: e.target.value }))}>
                                                {SCALE_PRESETS.filter(e => !e.avanzada).map(e => <option key={e.id} value={e.id}>{e.name}</option>)}
                                            </select>
                                        )}
                                    </Campo>
                                )}
                            </div>
                            <Campo etiqueta="Nota de la canción">
                                {(id) => <input id={id} type="text" value={song.notes} onChange={(e) => setSong(prev => ({ ...prev, notes: e.target.value }))} placeholder="Ej.: cejilla en el 2, se toca con púa" />}
                            </Campo>
                        </Dialogo>
                    )}

                    {confirmarImport && (
                        <Dialogo
                            titulo="Cargar una copia de seguridad"
                            descripcion="La canción del archivo sustituye a la que tienes abierta. Si quieres conservar esta, guarda antes su copia."
                            ancho="460px"
                            onCerrar={() => setConfirmarImport(false)}
                            acciones={
                                <React.Fragment>
                                    <button type="button" onClick={() => { setConfirmarImport(false); onExport("json"); }} class="k-btn k-btn--outline k-btn--touch px-4 py-2.5 k-text-sm">Guardar esta antes</button>
                                    <button type="button" onClick={() => { setConfirmarImport(false); onImport(); }} class="k-btn k-btn--primary k-btn--touch px-4 py-2.5 k-text-sm">Elegir archivo</button>
                                </React.Fragment>
                            }
                        />
                    )}
                </div>
            );
        }

        /* ==================================================================
         * EJERCICIOS
         * ==================================================================
         * Una ficha de técnica: pasos, cada uno con su digitación y el orden en
         * que se tocan las notas, a la velocidad que elijas.
         *
         * Es otra tarea distinta de la canción y por eso tiene pestaña propia,
         * pero se llega a ella también desde Escalas y Arpegios: es ahí donde
         * montas la digitación, y obligar a rehacerla en otro sitio sería
         * pedirla dos veces.
         * ================================================================== */

        /* AQUÍ VIVÍA `EJ_TINTA`, siete colores fijos para el diagrama del
         * ejercicio. Eran copias literales de los del estudio —el azul de nota,
         * el rojo de tónica, el gris del recorrido— que no se enteraban de
         * nada: cambiar el color de las notas en el panel no llegaba hasta
         * aquí.
         *
         * Ahora la ficha lee el estilo, como el resto de la obra. El papel y el
         * texto de la hoja A4 que la envuelve siguen en `HOJA`, en blanco y
         * negro, porque una hoja tiene que poder imprimirse. */

        /* --- EL PASO, DIBUJADO COMO EN EL TALLER (0.2, cuarta vuelta) -------
         * Un paso nuevo trae la escena del estudio tal como estaba al
         * mandarlo; el estilo se pone al pintar, así que cambiar un color en
         * Estilo también cambia las fichas.
         *
         * Lo que manda en el paso sigue siendo `paso.path`: es lo que suena y
         * lo que dibujan las flechas. Por eso la escena guardada no lleva su
         * propio recorrido. Un paso de tríada va sin flechas, como siempre:
         * de una forma importa dónde está la mano, no el orden. */
        function escenaDePaso(paso) {
            if (!paso.escena) return escenaDePasoLegado(paso);
            return {
                ...paso.escena,
                titulo: paso.nombre,
                recorrido: paso.envolvente ? null : { puntos: paso.path.map(p => ({ s: p.s, f: p.f })), sweep: !!paso.sweep }
            };
        }

        /* Los pasos de antes no tienen escena: se monta con lo que guardan,
         * que son las notas del recorrido. Se ven con la geometría y el color
         * por grado del Taller, aunque sin el resto de la escala. */
        function escenaDePasoLegado(paso) {
            const numStrings = getInstrument(paso.instrument).strings;
            const startingFret = paso.startingFret || 1;
            const afinacionMidi = paso.tuningMidi && paso.tuningMidi.length === numStrings
                ? paso.tuningMidi
                : Array.from({ length: numStrings }, (_, i) =>
                    window.KharoTheory.getStringBaseMIDI(paso.tuning, i, paso.instrument));
            const notaDe = (pos) => {
                const abs = pos.f === 0 ? 0 : startingFret + pos.f - 1;
                const pitch = (((afinacionMidi[pos.s] + abs) % 12) + 12) % 12;
                return {
                    etiqueta: NOTE_NAMES[pitch],
                    grado: paso.root !== null && paso.root !== undefined ? INTERVAL_DEGREES[(pitch - paso.root + 12) % 12] : null
                };
            };
            // Una cuerda al aire es el traste 0, y sólo existe si la ventana empieza en el 1.
            const camino = startingFret === 1 ? paso.path : paso.path.filter(p => p.f > 0);
            const vistas = new Set();
            const notas = [];
            camino.forEach(p => {
                const k = `${p.s}-${p.f}`;
                if (p.f === 0 || vistas.has(k)) return;
                vistas.add(k);
                notas.push({ s: p.s, f: p.f, ...notaDe(p), tap: !!p.tap });
            });
            const alAire = Array.from({ length: numStrings }, (_, s) => {
                const alAireAqui = camino.some(p => p.s === s && p.f === 0);
                return alAireAqui ? { s, nota: notaDe({ s, f: 0 }) } : { s, marca: "none" };
            });
            return {
                v: 1,
                titulo: paso.nombre,
                numStrings,
                numFrets: paso.numFrets,
                startingFret,
                afinacion: paso.tuning.slice(0, numStrings),
                numerosTraste: "left",
                alAire,
                envolventes: paso.envolvente
                    ? [{ color: paso.envolvente.color, opacidad: 0.36, zonas: zonasDeUnGrado(notas) }]
                    : null,
                mapa: { tipo: paso.tipo, notas },
                recorrido: paso.envolvente ? null : { puntos: camino.map(p => ({ s: p.s, f: p.f })), sweep: !!paso.sweep },
                acorde: null
            };
        }

        /* La ficha del paso. Si algo de un paso raro no cuadra (un
         * instrumento que ya no existe, por ejemplo), queda el dibujo de
         * antes en vez de una ficha en blanco. */
        function DiagramaDePaso({ paso, ancho, alto }) {
            let escena = null;
            try { escena = escenaDePaso(paso); } catch (e) { escena = null; }
            if (!escena) return <ExerciseFretboard paso={paso} ancho={ancho} alto={alto} />;
            return <DiagramaKharo escena={escena} ancho={ancho} alto={alto} />;
        }

        /* `Song.normalizeExercise` no conoce la escena y la tira. Este
         * envoltorio se la devuelve a cada paso (saneada). `song-core.js` no
         * se toca porque lo comparten Prime y la 0.1. Los pasos se emparejan
         * por orden: el normalizador conserva los que tienen recorrido, en el
         * mismo orden, y a los que no traen id les inventa uno. */
        function sanearEscena(e) {
            const entero = (n) => Number.isInteger(n) && n >= 0;
            if (!e || typeof e !== "object" || e.v !== 1) return null;
            if (!entero(e.numStrings) || !entero(e.numFrets) || !entero(e.startingFret)) return null;
            if (!Array.isArray(e.afinacion) || !Array.isArray(e.alAire)) return null;
            const posOk = (p) => p && entero(p.s) && entero(p.f);
            if (e.mapa && (!Array.isArray(e.mapa.notas) || !e.mapa.notas.every(posOk))) return null;
            if (e.envolventes && (!Array.isArray(e.envolventes) || !e.envolventes.every(x => Array.isArray(x.zonas)))) return null;
            if (e.acorde && (!Array.isArray(e.acorde.notas) || !Array.isArray(e.acorde.cejillas))) return null;
            const marcaOk = (a) => a && entero(a.s) && (a.nota || ["open", "muted", "none"].includes(a.marca));
            if (!e.alAire.every(marcaOk)) return null;
            return e;
        }

        function normalizarEjercicio(bruto) {
            const limpio = Song.normalizeExercise(bruto);
            const originales = bruto && Array.isArray(bruto.pasos)
                ? bruto.pasos.filter(x => x && Array.isArray(x.path))
                : [];
            limpio.pasos = limpio.pasos.map((p, i) => {
                const escena = originales[i] ? sanearEscena(originales[i].escena) : null;
                return escena ? { ...p, escena } : p;
            });
            return limpio;
        }

        /* El mástil de un paso. No dibuja el mapa entero: dibuja SÓLO las notas
         * del recorrido, que es de lo que trata un ejercicio, y las une con
         * flechas en el orden en que se tocan. */
        function ExerciseFretboard({ paso, ancho, alto }) {
            const est = useDiagramStyle();
            const lw = Math.min(est.lineWidth / 1.5, 2.5);

            const instrumento = getInstrument(paso.instrument);
            const numStrings = instrumento.strings;
            const numFrets = paso.numFrets;

            const W = 300;
            const padX = 34;

            /* CUATRO COSAS SE APILAN ENCIMA DE LA CEJUELA y cada una necesita
             * su carril: el título, los nombres de las cuerdas, las notas al
             * aire y la propia cejuela. Con un margen redondo se pisaban, y en
             * el PDF el título salía por delante de las notas y no se leía
             * ninguno.
             *
             * ESTO NO ES UN MARGEN, ES UNA SUMA. Y ahora el radio de nota lo
             * elige el usuario, así que la suma tiene que calcularse en vez de
             * escribirse: con `dotRadius` a 13 un `padTop` fijo volvería a
             * solapar. Con los valores de fábrica da 72 exacto, que es lo que
             * había antes. */
            const rNota = est.dotRadius * 1.1;              // 11 con el 10 de fábrica
            const fsTitulo = 13, fsCuerda = 9;
            const yTitulo = fsTitulo + 7;                   // 20
            const yNombresCuerda = yTitulo + fsCuerda + 9;  // 38
            const yAlAire = yNombresCuerda + 8 + rNota;     // 57
            const padTop = yAlAire + rNota + 4;             // 72
            const padBottom = 18;
            const altoTraste = Math.max(44, 2 * rNota + 8);
            const H = padTop + numFrets * altoTraste + padBottom;

            const pasoCuerda = (W - padX * 2) / Math.max(1, numStrings - 1);
            const pasoTraste = (H - padTop - padBottom) / numFrets;

            const x = (s) => padX + s * pasoCuerda;
            const y = (f) => f === 0 ? yAlAire : padTop + (f - 0.5) * pasoTraste;

            /* Una cuerda al aire es el traste 0, y si la ventana empieza en el 4
             * ese traste no está en el dibujo. Los pasos guardados antes de esta
             * regla pueden traerlo, así que se filtra aquí también. */
            const enPrimerTraste = (paso.startingFret || 1) === 1;
            const notasDelPaso = enPrimerTraste ? paso.path : paso.path.filter(p => p.f > 0);

            const afinacionMidi = paso.tuningMidi && paso.tuningMidi.length === numStrings
                ? paso.tuningMidi
                : Array.from({ length: numStrings }, (_, i) =>
                    window.KharoTheory.getStringBaseMIDI(paso.tuning, i, paso.instrument));

            const notaDe = (pos) => {
                const abs = pos.f === 0 ? 0 : paso.startingFret + pos.f - 1;
                const midi = afinacionMidi[pos.s] + abs;
                return { midi, pitch: ((midi % 12) + 12) % 12 };
            };

            return (
                <svg
                    viewBox={`0 0 ${W} ${H}`}
                    width={ancho || W}
                    height={alto || undefined}
                    style={alto ? { display: "block" } : { width: "100%", height: "auto", display: "block" }}
                    data-exercise-step="1"
                >
                    <rect width={W} height={H} fill={est.backgroundColor} rx="6" />

                    <text x={W / 2} y={yTitulo} textAnchor="middle" fontFamily={est.fontFamily} fontSize={fsTitulo} fontWeight="800" fill={est.textColor}>
                        {paso.nombre}
                    </text>

                    {/* Cuerdas al aire y cejuela */}
                    {paso.tuning.map((nota, s) => (
                        <text key={`t-${s}`} x={x(s)} y={yNombresCuerda} textAnchor="middle" fontFamily={est.fontFamily} fontSize={fsCuerda} fill={est.textColor} opacity="0.65">
                            {nota}
                        </text>
                    ))}

                    <line x1={padX} y1={padTop} x2={W - padX} y2={padTop}
                        stroke={est.textColor} strokeWidth={(paso.startingFret === 1 ? 3.5 : 1.4) * lw} />

                    {Array.from({ length: numFrets }).map((_, i) => (
                        <line key={`f-${i}`} x1={padX} y1={padTop + (i + 1) * pasoTraste} x2={W - padX} y2={padTop + (i + 1) * pasoTraste}
                            stroke={est.gridColor} strokeWidth={1 * lw} opacity="0.55" />
                    ))}

                    {Array.from({ length: numStrings }).map((_, s) => (
                        <line key={`s-${s}`} x1={x(s)} y1={padTop} x2={x(s)} y2={padTop + numFrets * pasoTraste}
                            stroke={est.gridColor} strokeWidth={1.5 * lw} />
                    ))}

                    {/* Números de traste */}
                    {Array.from({ length: numFrets }).map((_, i) => (
                        <text key={`n-${i}`} x={padX - 10} y={padTop + (i + 0.5) * pasoTraste + 4}
                            textAnchor="end" fontFamily={est.fontFamily} fontSize="10" fill={est.textColor} opacity="0.65">
                            {paso.startingFret + i}
                        </text>
                    ))}

                    {/* El recorrido: primero las flechas, para que queden debajo
                        de las notas y no las tapen. */}
                    {/* --- LA MANCHA DE LA AGRUPACIÓN ---
                        Cuando el paso viene de una tríada de la tonalidad se
                        dibuja como se veía en el mástil: envuelto en su color y
                        SIN FLECHAS. De una forma no importa en qué orden se
                        toca —importa dónde está la mano—, y las flechas ahí
                        sobran. El recorrido es para las escalas. */}
                    {paso.envolvente && zonasDeUnGrado(notasDelPaso).map((zona, zi) => {
                        /* UNA MANCHA POR AGRUPACIÓN, no una que las envuelva
                         * todas. Con «todo el grado» son once notas repartidas
                         * por el mástil, y un solo casco alrededor de todas es
                         * una sábana que no dice nada. Se reparte igual que en
                         * el mástil —misma función—, así que la ficha se ve como
                         * se veía al elegirla. */
                        const mancha = trazoDeMancha(zona.map(p => ({ x: x(p.s), y: y(p.f) })));
                        if (!mancha) return null;
                        return (
                            <path
                                key={`z-${zi}`}
                                d={mancha.d}
                                fill={mancha.cerrado ? paso.envolvente.color : "none"}
                                stroke={paso.envolvente.color}
                                strokeWidth="30"
                                strokeLinejoin="round"
                                strokeLinecap="round"
                                opacity="0.22"
                            />
                        );
                    })}

                    {!paso.envolvente && notasDelPaso.slice(0, -1).map((pos, i) => {
                        const a = { x: x(pos.s), y: y(pos.f) };
                        const b = { x: x(notasDelPaso[i + 1].s), y: y(notasDelPaso[i + 1].f) };
                        const dx = b.x - a.x, dy = b.y - a.y;
                        const largo = Math.hypot(dx, dy);
                        if (largo < 18) return null;

                        const ux = dx / largo, uy = dy / largo;
                        const m = 13;
                        const x2 = b.x - ux * m, y2 = b.y - uy * m;
                        const px = -uy, py = ux;
                        // En sweep la mano no salta: cruzar de cuerda es parte
                        // del mismo movimiento, así que la línea va entera.
                        const salto = !paso.sweep && pos.s !== notasDelPaso[i + 1].s;

                        return (
                            <g key={`p-${i}`} opacity={salto ? 0.4 : 0.85}>
                                <line x1={a.x + ux * m} y1={a.y + uy * m} x2={x2} y2={y2}
                                    stroke={est.pathColor} strokeWidth={1.4 * lw}
                                    strokeDasharray={salto ? "4 3" : undefined} strokeLinecap="round" />
                                <polygon
                                    points={`${x2},${y2} ${x2 - ux * 6 + px * 3.5},${y2 - uy * 6 + py * 3.5} ${x2 - ux * 6 - px * 3.5},${y2 - uy * 6 - py * 3.5}`}
                                    fill={est.pathColor} />
                            </g>
                        );
                    })}

                    {notasDelPaso.map((pos, i) => {
                        const { pitch } = notaDe(pos);
                        // En un paso libre no hay tónica que señalar.
                        const esTonica = paso.root !== null && pitch === paso.root;
                        return (
                            <g key={`d-${i}`}>
                                <circle cx={x(pos.s)} cy={y(pos.f)} r={rNota}
                                    fill={esTonica ? est.intervalColors["1"] : est.baseFingerColor} />
                                {/* La de tapping, con el mismo aro que en el mástil:
                                    una ficha de ejercicio que no distingue la mano
                                    derecha no se puede practicar. */}
                                {pos.tap && (
                                    <circle cx={x(pos.s)} cy={y(pos.f)} r={rNota + 3.5}
                                        fill="none" stroke={esTonica ? est.intervalColors["1"] : est.baseFingerColor}
                                        strokeWidth="1.6" strokeDasharray="2 2" />
                                )}
                                <text x={x(pos.s)} y={y(pos.f) + 3.5} textAnchor="middle"
                                    fontFamily={est.fontFamily} fontSize="9" fontWeight="700" fill={est.dotTextColor}>
                                    {NOTE_NAMES[pitch]}
                                </text>
                            </g>
                        );
                    })}

                    {paso.sweep && (
                        <text x={W - padX} y={H - 4} textAnchor="end" fontFamily={est.fontFamily} fontSize="9" fill={est.textColor} opacity="0.65">
                            sweep · una nota por cuerda
                        </text>
                    )}
                </svg>
            );
        }

        function ExerciseEditor({
            exercise, setExercise,
            isPlaying, onPlay, onStop, pasoSonando,
            onExport, onNuevo, onCargarEnMastil,
            exercises, onAbrirEjercicio, onDuplicarEjercicio, onBorrarEjercicio, onBorrarTodosLosEjercicios,
            onCopia, onImportar, onAviso, onBiblioteca
        }) {
            const [gestorAbierto, setGestorAbierto] = useState(false);
            const [menuPaso, setMenuPaso] = useState(null);
            const porNota = Song.noteSeconds(exercise.bpm, exercise.subdivision);
            const duracion = Song.formatDuration(Song.exerciseSeconds(exercise));

            const actualizarPaso = (id, parche) => {
                setExercise(prev => ({
                    ...prev,
                    pasos: prev.pasos.map(p => p.id === id ? { ...p, ...parche } : p)
                }));
            };

            /* Duplicar un paso. Un ejercicio suele ser la misma forma en
             * cuatro posiciones: sin esto hay que volver al mástil y rehacerla
             * entera cada vez. */
            const duplicarPaso = (i) => {
                setExercise(prev => {
                    const pasos = prev.pasos.slice();
                    const copia = JSON.parse(JSON.stringify(pasos[i]));
                    copia.id = `paso-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
                    pasos.splice(i + 1, 0, copia);
                    return { ...prev, pasos };
                });
            };

            const moverPaso = (i, delta) => {
                const destino = i + delta;
                if (destino < 0 || destino >= exercise.pasos.length) return;
                setExercise(prev => {
                    const pasos = prev.pasos.slice();
                    const [movido] = pasos.splice(i, 1);
                    pasos.splice(destino, 0, movido);
                    return { ...prev, pasos };
                });
            };

            /* --- 0.2: DESHACER EN EL EJERCICIO -------------------------------
             * Igual que en la canción: mismo historial y mismo respiro. */
            const historialEj = useHistorial(exercise, (f) => setExercise(f), 400);
            const deshacerEj = (rehacer) => {
                const hecho = rehacer ? historialEj.rehacer() : historialEj.deshacer();
                if (onAviso) onAviso(hecho
                    ? (rehacer ? "Rehecho" : "Deshecho")
                    : (rehacer ? "Nada que rehacer" : "Nada que deshacer"));
            };
            useEffect(() => {
                const alPulsar = (e) => {
                    if (!(e.ctrlKey || e.metaKey)) return;
                    const tecla = (e.key || "").toLowerCase();
                    if (tecla !== "z" && tecla !== "y") return;
                    const foco = document.activeElement;
                    if (foco && (foco.tagName === "INPUT" || foco.tagName === "TEXTAREA" || foco.isContentEditable)) return;
                    e.preventDefault();
                    deshacerEj(tecla === "y" || e.shiftKey);
                };
                window.addEventListener("keydown", alPulsar);
                return () => window.removeEventListener("keydown", alPulsar);
            });

            const [vistaMovil, setVistaMovil] = useState("editar");
            const [confirmarImport, setConfirmarImport] = useState(false);

            const quitarPaso = (paso) => {
                setExercise(prev => ({ ...prev, pasos: prev.pasos.filter(x => x.id !== paso.id) }));
                if (onAviso) onAviso(`Paso «${paso.nombre}» quitado`, { texto: "Deshacer", alPulsar: () => historialEj.deshacer() });
            };

            const accionesDePaso = (paso, i) => [
                { label: "Abrirlo en el mástil", hacer: () => onCargarEnMastil(paso), ayuda: "Para retocar la digitación o el recorrido" },
                { label: "Duplicar", hacer: () => duplicarPaso(i) },
                { label: "Mover antes", hacer: () => moverPaso(i, -1), desactivada: i === 0 },
                { label: "Mover después", hacer: () => moverPaso(i, +1), desactivada: i === exercise.pasos.length - 1 },
                { label: "Quitar del ejercicio", hacer: () => quitarPaso(paso), estilo: { color: 'var(--k-danger)' } }
            ];

            const accionesEjercicio = [
                { label: `Mis ejercicios (${exercises.length})`, hacer: () => setGestorAbierto(true) },
                ...(onBiblioteca ? [{ label: "Ver en la Biblioteca", hacer: onBiblioteca }] : []),
                { label: "Nuevo ejercicio", hacer: onNuevo },
                { label: "Duplicar este ejercicio", hacer: () => onDuplicarEjercicio(exercise.id) },
                { label: "Guardar copia de seguridad", ayuda: "Un archivo JSON con este ejercicio", hacer: onCopia },
                { label: "Cargar una copia de seguridad…", hacer: () => setConfirmarImport(true) }
            ];

            return (
                <div class="k2-doc">
                    <TituloModo nombre="Ejercicios" />
                    <div class="k2-doc__cabeza">
                        <div class="k2-doc__fila">
                            <div class="k2-doc__titulo">
                                <Campo etiqueta="Título">
                                    {(id) => <input id={id} type="text" value={exercise.title} onChange={(e) => setExercise(prev => ({ ...prev, title: e.target.value }))} />}
                                </Campo>
                            </div>
                            <div class="k2-doc__corto">
                                <Campo etiqueta="Tempo (bpm)">
                                    {(id) => (
                                        <input id={id} type="number" min="30" max="300" value={exercise.bpm}
                                            onChange={(e) => setExercise(prev => ({ ...prev, bpm: Math.max(30, Math.min(300, parseInt(e.target.value) || 80)) }))} />
                                    )}
                                </Campo>
                            </div>
                            <div class="k2-doc__medio">
                                <Campo etiqueta="Notas por pulso" ayuda={`${(1 / porNota).toFixed(1)} notas por segundo`}>
                                    {(id, ayuda) => (
                                        <select id={id} aria-describedby={ayuda} value={exercise.subdivision} onChange={(e) => setExercise(prev => ({ ...prev, subdivision: e.target.value }))}>
                                            {Song.SUBDIVISIONES.map(x => <option key={x.id} value={x.id}>{x.name}</option>)}
                                        </select>
                                    )}
                                </Campo>
                            </div>
                        </div>
                        <div class="k2-doc__fila k2-doc__controles">
                            <button type="button" onClick={isPlaying ? onStop : () => onPlay()} disabled={exercise.pasos.length === 0}
                                class={`k-btn k-btn--touch k2-boton-texto ${isPlaying ? "k-btn--danger" : "k-btn--primary"}`}>
                                <Icono nombre={isPlaying ? "parar" : "reproducir"} />
                                <span>{isPlaying ? "Parar" : "Practicar"}</span>
                            </button>
                            <BotonIcono icono="repetir" etiqueta="Repetir en bucle" activo={exercise.loop} onClick={() => setExercise(prev => ({ ...prev, loop: !prev.loop }))} variante="borde" />
                            <div class="k2-doc__empuje"></div>
                            <BotonIcono icono="deshacer" etiqueta="Deshacer (Ctrl+Z)" onClick={() => deshacerEj(false)} disabled={!historialEj.hayQueDeshacer} />
                            <BotonIcono icono="rehacer" etiqueta="Rehacer (Ctrl+Shift+Z)" onClick={() => deshacerEj(true)} disabled={!historialEj.hayQueRehacer} />
                            <MenuAcciones etiqueta="Más acciones del ejercicio" titulo={exercise.title || "Ejercicio"} opciones={accionesEjercicio} variante="borde" />
                        </div>
                    </div>

                    <div class="k2-doc__alternar">
                        <Segmentado etiqueta="Ver" ancho valor={vistaMovil} onCambio={setVistaMovil}
                            opciones={[{ id: "editar", label: "Editar" }, { id: "hoja", label: "Ver la ficha" }]} />
                    </div>

                    <div class={`k2-doc__rejilla k2-doc__rejilla--${vistaMovil}`}>
                        <div class="k2-doc__editor">
                            {gestorAbierto && (
                                <GestorArchivos
                                    titulo="Tus ejercicios"
                                    nuevo="+ Nuevo ejercicio"
                                    abierto="abierto"
                                    elementos={exercises}
                                    activoId={exercise.id}
                                    resumen={(e) => `${e.pasos.length} ${e.pasos.length === 1 ? "paso" : "pasos"} · ${e.bpm} bpm`}
                                    onAbrir={onAbrirEjercicio}
                                    onNuevo={onNuevo}
                                    onDuplicar={onDuplicarEjercicio}
                                    onBorrar={onBorrarEjercicio}
                                    onBorrarTodo={onBorrarTodosLosEjercicios}
                                    onCerrar={() => setGestorAbierto(false)}
                                />
                            )}

                            <section class="k2-tarjeta k2-tarjeta--plegable">
                                <Seccion id="ejercicio-pasos" titulo={<span class="k2-paso">Los pasos <span class="k-chip">{exercise.pasos.length}</span> <span class="k-chip">{duracion}</span></span>}>

                                {exercise.pasos.length === 0 ? (
                                    <p class="k2-intro">
                                        Aquí se guardan los pasos de tu ejercicio. Nadie nace con callos: ve a Escalas, Arpegios o Libre,
                                        monta la digitación con su recorrido y toca «Mandar a Ejercicios».
                                    </p>
                                ) : (
                                    <ol class="k2-pasos">
                                        {exercise.pasos.map((paso, i) => (
                                            <li
                                                key={paso.id}
                                                class={`k2-paso-card ${pasoSonando === paso.id ? "k2-paso-card--sonando" : ""}`}
                                                onContextMenu={(e) => { e.preventDefault(); setMenuPaso({ paso, i, x: e.clientX, y: e.clientY }); }}
                                            >
                                                <div class="k2-paso-card__cabeza">
                                                    <span class="k2-paso__num">{i + 1}</span>
                                                    <input
                                                        type="text"
                                                        value={paso.nombre}
                                                        aria-label={`Nombre del paso ${i + 1}`}
                                                        onChange={(e) => actualizarPaso(paso.id, { nombre: e.target.value })}
                                                        class="k-field flex-1 min-w-0 px-2 k-text-sm font-bold"
                                                    />
                                                    <BotonIcono
                                                        icono="mas"
                                                        etiqueta={`Más acciones del paso ${i + 1}`}
                                                        variante="borde"
                                                        onClick={(e) => { const r = e.currentTarget.getBoundingClientRect(); setMenuPaso({ paso, i, x: r.left - 160, y: r.bottom + 4 }); }}
                                                        extra={{ "aria-haspopup": "menu" }}
                                                    />
                                                </div>

                                                <DiagramaDePaso paso={paso} />

                                                <div class="k2-paso-card__pie">
                                                    <Campo etiqueta="Repeticiones" enLinea>
                                                        {(id) => (
                                                            <input id={id} type="number" min="1" max="16" value={paso.repeticiones}
                                                                onChange={(e) => actualizarPaso(paso.id, { repeticiones: Math.max(1, parseInt(e.target.value) || 1) })}
                                                                class="k2-numero-corto" />
                                                        )}
                                                    </Campo>
                                                    <span class="k-chip">{paso.path.length} notas</span>
                                                    <BotonIcono icono="abrir" etiqueta={`Abrir el paso ${i + 1} en el mástil`} onClick={() => onCargarEnMastil(paso)} />
                                                </div>
                                            </li>
                                        ))}
                                    </ol>
                                )}

                                {menuPaso && (
                                    <MenuContextualAccesible
                                        x={menuPaso.x}
                                        y={menuPaso.y}
                                        titulo={menuPaso.paso.nombre}
                                        onCerrar={() => setMenuPaso(null)}
                                        opciones={accionesDePaso(menuPaso.paso, menuPaso.i)}
                                    />
                                )}
                                </Seccion>
                            </section>

                            <section class="k2-tarjeta k2-tarjeta--plegable">
                                <Seccion id="ejercicio-nota" titulo={<span class="k2-paso">Nota del ejercicio</span>} abiertaPorDefecto={false}>
                                    <Campo etiqueta="Nota del ejercicio">
                                        {(id) => <input id={id} type="text" value={exercise.notes} onChange={(e) => setExercise(prev => ({ ...prev, notes: e.target.value }))} placeholder="Ej.: con metrónomo, sube 5 bpm cada día" />}
                                    </Campo>
                                </Seccion>
                            </section>
                        </div>

                        <aside class="k2-doc__hoja" aria-labelledby="k2-la-ficha">
                            <div class="k2-tarjeta k2-hoja-controles">
                                <h2 id="k2-la-ficha" class="k2-paso">La ficha</h2>
                                <p class="k2-ayuda">Es exactamente lo que se descarga.</p>
                                <div class="k2-bloque">
                                    <span class="k2-etiqueta">Exportar la ficha</span>
                                    <div class="k2-fila-botones">
                                        <button type="button" disabled={exercise.pasos.length === 0} onClick={() => onExport("png")} class="k-btn k-btn--primary k-btn--touch k2-boton-texto">PNG</button>
                                        <button type="button" disabled={exercise.pasos.length === 0} onClick={() => onExport("svg")} class="k-btn k-btn--outline k-btn--touch k2-boton-texto">SVG</button>
                                        <button type="button" disabled={exercise.pasos.length === 0} onClick={() => onExport("pdf")} class="k-btn k-btn--outline k-btn--touch k2-boton-texto">PDF</button>
                                    </div>
                                </div>
                            </div>
                            {exercise.pasos.length > 0 ? (
                                <div class="k2-hoja-papel"><ExerciseSheet exercise={exercise} /></div>
                            ) : (
                                <p class="k2-ayuda">La ficha aparece en cuanto haya un paso.</p>
                            )}
                        </aside>
                    </div>

                    {confirmarImport && (
                        <Dialogo
                            titulo="Cargar una copia de seguridad"
                            descripcion="El ejercicio del archivo sustituye al que tienes abierto. Si quieres conservar este, guarda antes su copia."
                            ancho="460px"
                            onCerrar={() => setConfirmarImport(false)}
                            acciones={
                                <React.Fragment>
                                    <button type="button" onClick={() => { setConfirmarImport(false); onCopia(); }} class="k-btn k-btn--outline k-btn--touch px-4 py-2.5 k-text-sm">Guardar este antes</button>
                                    <button type="button" onClick={() => { setConfirmarImport(false); onImportar(); }} class="k-btn k-btn--primary k-btn--touch px-4 py-2.5 k-text-sm">Elegir archivo</button>
                                </React.Fragment>
                            }
                        />
                    )}
                </div>
            );
        }

        /* La ficha A4. Misma tinta fija y mismo id de página que la hoja de
         * canción, así que la exportación es exactamente la misma función. */
        function ExerciseSheet({ exercise }) {
            const porFila = 3;
            const anchoDiagrama = 232;
            const altoDiagrama = 300;
            const porPagina = porFila * 3;
            const paginas = [];
            for (let i = 0; i < exercise.pasos.length; i += porPagina) {
                paginas.push(exercise.pasos.slice(i, i + porPagina));
            }
            if (paginas.length === 0) paginas.push([]);

            const porNota = Song.noteSeconds(exercise.bpm, exercise.subdivision);

            return (
                <div class="space-y-4">
                    {paginas.map((pasos, ip) => (
                        <svg
                            key={ip}
                            id={`song-sheet-page-${ip}`}
                            data-song-sheet="1"
                            width={HOJA.ancho}
                            height={HOJA.alto}
                            viewBox={`0 0 ${HOJA.ancho} ${HOJA.alto}`}
                            class="k-sheet-page"
                        >
                            <rect width={HOJA.ancho} height={HOJA.alto} fill={HOJA.papel} />

                            <text x={HOJA.ancho / 2} y={78} textAnchor="middle" fontFamily={SANS_FAMILIA} fontSize="34" fontWeight="800" fill={HOJA.tinta}>
                                {exercise.title || "Ejercicio"}
                            </text>
                            <text x={HOJA.margenX} y={110} fontFamily={SANS_FAMILIA} fontSize="12" fill={HOJA.tintaSuave}>
                                {[
                                    exercise.bpm + " bpm",
                                    Song.getSubdivision(exercise.subdivision).name,
                                    (1 / porNota).toFixed(1) + " notas por segundo",
                                    Song.formatDuration(Song.exerciseSeconds(exercise))
                                ].join("   ·   ")}
                            </text>
                            {exercise.notes && (
                                <text x={HOJA.ancho - HOJA.margenX} y={110} textAnchor="end" fontFamily={SANS_FAMILIA} fontSize="11" fontStyle="italic" fill={HOJA.tintaSuave}>
                                    {exercise.notes}
                                </text>
                            )}
                            <rect x={HOJA.margenX} y={122} width={HOJA.ancho - HOJA.margenX * 2} height={2} fill={HOJA.tinta} />

                            {pasos.map((paso, i) => {
                                const col = i % porFila;
                                const fila = Math.floor(i / porFila);
                                return (
                                    <g key={paso.id} transform={`translate(${HOJA.margenX + col * (anchoDiagrama + 16)}, ${150 + fila * (altoDiagrama + 24)})`}>
                                        <DiagramaDePaso paso={paso} ancho={anchoDiagrama} alto={altoDiagrama} />
                                        <text x={anchoDiagrama / 2} y={altoDiagrama + 14} textAnchor="middle" fontFamily={SANS_FAMILIA} fontSize="10" fill={HOJA.tintaSuave}>
                                            {(ip * porPagina) + i + 1}. {paso.repeticiones > 1 ? "×" + paso.repeticiones + "  ·  " : ""}{paso.path.length} notas
                                        </text>
                                    </g>
                                );
                            })}

                            <text x={HOJA.ancho / 2} y={HOJA.alto - 28} textAnchor="middle" fontFamily={SANS_FAMILIA} fontSize="10" fill={HOJA.tintaSuave}>
                                {ip + 1} / {paginas.length}   ·   Kharo Studio
                            </text>
                        </svg>
                    ))}
                </div>
            );
        }
