        function App() {
            const [appMode, setAppMode] = useState("chord"); // 'chord', 'scale', 'arpeggio'
            const [chordName, setChordName] = useState("C");
            const [autoUpdateTitle, setAutoUpdateTitle] = useState(true);

            // El instrumento es explícito. El ukelele y el bajo de 4 cuerdas son
            // instrumentos distintos: no se pueden deducir del número de cuerdas.
            const [instrument, setInstrument] = useState(DEFAULT_INSTRUMENT);
            const numStrings = getInstrument(instrument).strings;

            const [numFrets, setNumFrets] = useState(5);
            const [startingFret, setStartingFret] = useState(1);

            const [dots, setDots] = useState(PRESETS[0].dots);
            const [stringStates, setStringStates] = useState(PRESETS[0].stringStates);

            /* --- LIBRE TIENE SU PROPIO MÁSTIL ------------------------------
             *
             * Acordes y Libre se editan igual, pero NO comparten las notas. Con
             * un solo juego, entrar en Libre a probar algo y volver dejaba el
             * acorde con cuatro notas en una cuerda: destruido sin haberlo
             * tocado. Son dos trabajos distintos y cada uno guarda el suyo.
             *
             * La afinación, el instrumento y la ventana de trastes SÍ se
             * comparten: eso es el instrumento, no el dibujo. */
            const [dotsLibre, setDotsLibre] = useState([]);
            const [stringStatesLibre, setStringStatesLibre] = useState(PRESETS[0].stringStates.map(() => "none"));
            const [barres, setBarres] = useState([]);
            const [tuning, setTuning] = useState(PRESETS[0].tuning);
            const [selectedTuningName, setSelectedTuningName] = useState("Estándar (E A D G B e)");

            // Octavas fijadas por un preset que no se pueden deducir por cercanía
            // a la afinación de fábrica (el ukelele de sol grave). null = deducir.
            const [tuningMidi, setTuningMidi] = useState(null);

            // Punto ÚNICO por el que pasa toda nota al aire. Antes había dos
            // sistemas de afinación en paralelo —el análisis leía las letras y el
            // audio unas tablas fijas—, y por eso Drop D se veía pero no se oía.
            const stringBaseMIDI = (stringIndex) => (
                tuningMidi
                    ? tuningMidi[stringIndex]
                    : window.KharoTheory.getStringBaseMIDI(tuning, stringIndex, instrument)
            );

            // States for Scale Mode
            const [scaleRoot, setScaleRoot] = useState(0); 
            const [scaleType, setScaleType] = useState("major"); 
            const [customScaleIntervals, setCustomScaleIntervals] = useState([true, false, true, false, true, true, false, true, false, true, false, true]);
            // 0.14: «basico» (Mayor, menores, pentatónicas, blues) o «avanzado» (los modos).
            const [nivelEscala, setNivelEscala] = useState(() => {
                try { return localStorage.getItem("kharo.nivelEscala.v1") === "avanzado" ? "avanzado" : "basico"; } catch (e) { return "basico"; }
            });
            useEffect(() => { try { localStorage.setItem("kharo.nivelEscala.v1", nivelEscala); } catch (e) {} }, [nivelEscala]);
            // Si se abre algo guardado con un modo (desde Biblioteca, por ejemplo), pasa a Avanzado solo.
            useEffect(() => {
                if (nivelEscala === "basico" && scaleType !== "custom" && !ESCALAS_BASICAS.includes(scaleType)) setNivelEscala("avanzado");
            }, [scaleType]);

            // States for Arpeggio Mode
            const [arpeggioRoot, setArpeggioRoot] = useState(0);
            const [arpeggioType, setArpeggioType] = useState("maj7");
            
            const [scaleDisplayMode, setScaleDisplayMode] = useState("note"); 
            const [chordDisplayMode, setChordDisplayMode] = useState("diagram"); // 'diagram', 'note', 'degree'
            const [fretNumPosition, setFretNumPosition] = useState("left");
            // 0.11: el diagrama del Taller en horizontal (la 6.ª cuerda abajo).
            const [diagramaHorizontal, setDiagramaHorizontalEstado] = useState(() => {
                try { return localStorage.getItem("kharo.v11.taller.horizontal") === "1"; } catch (e) { return false; }
            });
            const setDiagramaHorizontal = (v) => {
                setDiagramaHorizontalEstado(v);
                try { localStorage.setItem("kharo.v11.taller.horizontal", v ? "1" : "0"); } catch (e) { /* sin almacenamiento */ }
            };

            const [toast, setToast] = useState({ show: false, message: "", accion: null });

            // Panel contextual flotante activo (toolbar). null = ninguno abierto.
            // Valores: 'theory' | 'instrument' | 'style' | 'intervals' | 'export'
            const [openPanel, setOpenPanel] = useState(null);
            // 0.2: el inspector sustituye a los paneles flotantes. Desde 1280 px
            // es una columna y recuerda si la dejaste abierta; por debajo es un
            // cajón o una hoja que empieza cerrada.
            const [pestanaInspector, setPestanaInspector] = useState("tocar");
            /* 0.21 · La pedalera de Drops, Banda, Escucha y Drone también se
             * oculta desde la cabecera (en el escritorio). Va aparte de
             * `inspectorAbierto`, que arranca cerrado por debajo de 1280 px. */
            const [pedaleraSeccion, setPedaleraSeccion] = useState(() => {
                try { return localStorage.getItem("kharo.v21.pedalera") !== "0"; } catch (e) { return true; }
            });
            const alternarPedaleraSeccion = () => setPedaleraSeccion(v => {
                try { localStorage.setItem("kharo.v21.pedalera", v ? "0" : "1"); } catch (e) {}
                return !v;
            });
            const [inspectorAbierto, setInspectorAbierto] = useState(() => {
                if (window.innerWidth < 1280) return false;
                try {
                    const v = localStorage.getItem("kharo.v02.inspector");
                    if (v === "0") return false;
                } catch (e) {}
                return true;
            });
            const [dialogoEstudio, setDialogoEstudio] = useState(null);   // "exportar" | "atajos" | null
            // El temporizador de la pulsación larga, compartido (ver crearPulsacionLarga).
            const pulsoLargoRef = useRef({ t: null, x: 0, y: 0 });
            const [nombreArchivoExport, setNombreArchivoExport] = useState("");
            // 0.2: el borrado en masa pide confirmación con un diálogo propio
            // (cifra exacta, qué se pierde, qué se conserva) en vez de confirm().
            const [borradoPendiente, setBorradoPendiente] = useState(null);

            // En móvil la barra de estado sólo muestra lo imprescindible; el
            // resto (tempo, modo de vista, vaciar) se despliega con el ⋯.
            const [showMoreBar, setShowMoreBar] = useState(false);

            /* --- APARTADO CANCIÓN --------------------------------------
             *
             * `appView` es QUÉ apartado se está usando; `appMode` sigue siendo
             * QUÉ se dibuja en el mástil (acorde / escala / arpegio). Son cosas
             * distintas: al volver de Canción, el mástil aparece en el modo en
             * el que se dejó.
             *
             * Lo guardado se lee UNA vez, con el inicializador perezoso de
             * useState. Pasar `Song.loadSongs()` a pelo leería localStorage en
             * cada render.
             * ---------------------------------------------------------- */
            /* Arranca en la portada, no en Acordes: sin ella, quien abre la app
             * por primera vez ve un mástil vacío y no sabe que hay cinco cosas
             * más dentro. Se vuelve con el logo. */
            /* Acordes y Libre se editan igual: se ponen notas a mano en el
             * mástil. Lo único que los separa es el tope de una nota por
             * cuerda, que en Libre no existe. Todas las guardas que decían
             * `appMode !== "chord"` preguntan ahora por esto. */
            const modoEditable = appMode === "chord" || appMode === "free";

            /* El mástil sobre el que se está escribiendo ahora mismo. Los
             * manejadores de clic son los mismos en los dos modos: lo único que
             * cambia es en cuál de los dos juegos de notas escriben. */
            const dotsActivos = appMode === "free" ? dotsLibre : dots;
            const setDotsActivos = appMode === "free" ? setDotsLibre : setDots;
            const stringStatesActivos = appMode === "free" ? stringStatesLibre : stringStates;
            const setStringStatesActivos = appMode === "free" ? setStringStatesLibre : setStringStates;

            const [appView, setAppViewCrudo] = useState("welcome");
            // 0.17: con Canción escondida, ningún camino lleva a su vista.
            const setAppView = (v) => setAppViewCrudo(prev => {
                const sig = typeof v === "function" ? v(prev) : v;
                return !CANCION_VISIBLE && sig === "song" ? "studio" : sig;
            }); // 'welcome' | 'studio' | 'song' | 'exercise' | 'about' (prueba)

            /* 0.10: el metrónomo. Aquí y no en su vista, para que siga sonando
             * al cambiar de sección. `ventanaMetro` es la ventana externa
             * cuando está desacoplado. */
            const metro = useMetronomo();
            // 0.13: el drone, por lo mismo: sigue sonando en cualquier sección.
            const drone = useDrone();
            // 0.16: la banda, también por encima de las secciones.
            const banda = useBanda();
            // 0.18: Ejercicios abre en la biblioteca; «Mis fichas» es el editor de siempre.
            const [ejPestana, setEjPestanaCruda] = useState(() => { try { return localStorage.getItem("kharo.ejercicios.pestana") === "fichas" ? "fichas" : "biblioteca"; } catch (e) { return "biblioteca"; } });
            const setEjPestana = (x) => { setEjPestanaCruda(x); try { localStorage.setItem("kharo.ejercicios.pestana", x); } catch (e) {} };
            // 0.14: la escucha usa el instrumento y la afinación del Taller (Drop D también).
            const escucha = useEscucha({
                bases: Array.from({ length: numStrings }, (_, s) => stringBaseMIDI(s)),
                maxTraste: Math.min(MAX_FRET, (MASTILES[instrument] || MASTILES.guitar6).trastes)
            });
            const [ventanaMetro, setVentanaMetro] = useState(null);
            const desacoplarMetro = async () => {
                const w = await abrirVentanaMetro();
                if (!w) {
                    showToast("El navegador no dejó abrir la ventana: permite las ventanas emergentes para este sitio");
                    return;
                }
                w.addEventListener("pagehide", () => setVentanaMetro(null), { once: true });
                setVentanaMetro(w);
            };
            const acoplarMetro = () => {
                if (ventanaMetro && !ventanaMetro.closed) ventanaMetro.close();
                setVentanaMetro(null);
            };
            // Para las pruebas: acoplar el metrónomo a una ventana ya abierta (un iframe, por ejemplo).
            window.__kharoMetroEn = (w) => { prepararVentanaMetro(w); w.addEventListener("pagehide", () => setVentanaMetro(null), { once: true }); setVentanaMetro(w); };
            // El tema de la página también manda en la ventana externa.
            useEffect(() => {
                if (!ventanaMetro) return;
                const copiar = () => {
                    const t = document.documentElement.getAttribute("data-theme");
                    if (t) ventanaMetro.document.documentElement.setAttribute("data-theme", t);
                    else ventanaMetro.document.documentElement.removeAttribute("data-theme");
                };
                metro.usarVentana(ventanaMetro);
                const mo = new MutationObserver(copiar);
                mo.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
                const cerrar = () => { if (!ventanaMetro.closed) ventanaMetro.close(); };
                window.addEventListener("pagehide", cerrar);
                return () => { metro.usarVentana(null); mo.disconnect(); window.removeEventListener("pagehide", cerrar); };
            }, [ventanaMetro]);

            const [chordLibrary, setChordLibrary] = useState(() => Song.loadChordLibrary());

            /* --- VARIAS CANCIONES, VARIOS EJERCICIOS ------------------------
             *
             * `loadSongs`/`saveSongs` siempre fueron plurales y aceptaron una
             * lista. La interfaz nunca la usó: escribía `[song]` y leía `[0]`,
             * así que sólo existía UNA canción y «Nueva» reemplazaba la
             * anterior con un aviso. Lo mismo con los ejercicios.
             *
             * Ahora la lista es el estado y la canción abierta es un índice
             * dentro de ella. La activa se guarda por separado y se funde con
             * la lista al escribir, para no serializar todo el cancionero en
             * cada tecla de la letra. */
            const [songs, setSongs] = useState(() => {
                const guardadas = Song.loadSongs();
                return guardadas.length ? guardadas.map(Song.normalizeSong) : [Song.createSong()];
            });
            /* La abierta sale DE LA LISTA, no de otra llamada a `createSong`.
             * Con dos llamadas independientes, arrancar sin nada guardado creaba
             * dos canciones con `id` distinto —la de la lista y la abierta— y el
             * gestor decía «Canciones (2)» recién abierta la app. */
            const [song, setSong] = useState(() => songs[0]);

            const [activeSectionId, setActiveSectionId] = useState(null);

            /* La sección abierta en el editor. La necesita el preview del
             * rasgueo para sonar al tempo al que sonará de verdad. */
            const seccionActivaDeLaCancion = () =>
                song.sections.find(s => s.id === activeSectionId) || song.sections[0] || null;

            const [exercises, setExercises] = useState(() => {
                const guardados = Song.loadExercises();
                return guardados.length ? guardados.map(normalizarEjercicio) : [Song.createExercise()];
            });

            const [exercise, setExercise] = useState(() => exercises[0]);
            const [isPlayingExercise, setIsPlayingExercise] = useState(false);
            const [pasoSonando, setPasoSonando] = useState(null);
            const [isPlayingSong, setIsPlayingSong] = useState(false);
            const [isLooping, setIsLooping] = useState(false);
            const [playhead, setPlayhead] = useState(null); // {sectionId, repeat, barIndex}

            /* --- 0.3: LA BIBLIOTECA ----------------------------------------
             * Lo que la Biblioteca sabe de cada pieza y que no es de la pieza:
             * fijada, etiquetas, cuándo cambió y cuándo se abrió. */
            // 0.14: las tablaturas se fueron; lo que quedaba guardado de ellas, también.
            useEffect(() => { try { localStorage.removeItem("kharo.tabs.v1"); } catch (e) {} }, []);
            const [metaBib, setMetaBib] = useState(() => leerMetaBiblioteca());
            const [imprenta, setImprenta] = useState(null); // { items, modo }

            /* --- 0.3: EL SONIDO --------------------------------------------
             * Qué timbre suena (se recuerda en este navegador) y para qué
             * instrumento: el del mástil. Con «Según el instrumento», el bajo suena a bajo. */
            const [timbre, setTimbre] = useState(() => synthInstance.timbre || "auto");
            useEffect(() => {
                synthInstance.timbre = timbre;
                try { localStorage.setItem(CLAVE_TIMBRE, timbre); } catch (e) {}
            }, [timbre]);

            const [detectedChord, setDetectedChord] = useState("C");
            const [detectedRootSemi, setDetectedRootSemi] = useState(0);

            // --- ESTADO DE ARRASTRE DE CEJILLA ---
            const [dragStart, setDragStart] = useState(null); // { s: stringIndex, f: fretNum }
            const [dragCurrent, setDragCurrent] = useState(null); // { s: stringIndex, f: fretNum }

            // --- AUDIO INTERACTIVO Y ANIMACIÓN ---
            const [isPlayingSequence, setIsPlayingSequence] = useState(false);
            /* Tempo en NEGRAS. Antes esto guardaba milisegundos entre notas,
             * así que subir el control retrasaba la música: al revés de lo que
             * dice cualquier metrónomo. Las secuencias suenan en corcheas. */
            const [velocidad, setVelocidad] = useState("medio");
            const velocidadActual = VELOCIDADES.find(v => v.id === velocidad) || VELOCIDADES[1];
            const tempoBpm = velocidadActual.bpm;

            // Segundos por corchea, que es el paso de las secuencias.
            const segundosPorCorchea = 30 / tempoBpm;

            /* --- LA SEPARACIÓN ENTRE CUERDAS DE UN RASGUEO -------------------
             *
             * Era `Math.min(0.045, segundosPorCorchea / 6)`. Como
             * `segundosPorCorchea / 6` es `5 / bpm`, ese valor sólo baja de
             * 0,045 cuando el tempo pasa de 111 bpm. Traducido: en modo Acorde,
             * mover el control de 30 a 111 devolvía SIEMPRE el mismo número y
             * sonaba exactamente igual. Un tercio largo del recorrido no hacía
             * nada, mientras la etiqueta seguía diciendo «Tempo».
             *
             * El techo estaba puesto por una razón buena —a 60 bpm sin él un
             * acorde tarda casi un segundo en sonar entero, y a 30 casi dos—,
             * pero un techo plano no es la forma de ponerlo: hay que apretar el
             * recorrido dentro de un margen audible, no aplastarle la mitad.
             *
             * Los límites son sólo una red, no la regla: el techo empieza a
             * morder a partir de 45 bpm hacia abajo, donde ya nadie rasguea, en
             * vez de a partir de 111, que era medio recorrido. Con ellos: 110 ms
             * por cuerda a 45 bpm (dos tercios de segundo el acorde entero en
             * seis cuerdas), 50 a 100 bpm, 21 a 240. */
            const LIMITE_RASGUEO = { min: 0.015, max: 0.11 };
            const separacionRasgueo = velocidadActual.rasgueo || Math.max(
                LIMITE_RASGUEO.min,
                Math.min(LIMITE_RASGUEO.max, segundosPorCorchea / 6)
            );
            /* 0.5: cada nota que suena lanza una onda { id, s, f } que se
             * borra sola al acabar. Es una lista, no un único destello: en
             * un rasgueo las notas se solapan y cada una lleva la suya. */
            const [ondas, setOndas] = useState([]);
            const ondaIdRef = useRef(0);
            const DURACION_ONDA = 1100;
            const colorDeNota = (s, f) => {
                const e = escenaDelEstudio();
                // Al aire: con nota, el color de su grado; sin ella, el del
                // círculo «O», que se pinta con el color del texto.
                if (f === 0) {
                    const aire = (e.alAire || []).find(n => n.s === s);
                    if (aire && aire.nota) return getIntervalColor(aire.nota.grado);
                    if (aire) return textStyleColor;
                }
                const enMapa = e.mapa && e.mapa.notas.find(n => n.s === s && n.f === f);
                if (enMapa) return getIntervalColor(enMapa.grado);
                const enAcorde = e.acorde && e.acorde.notas.find(n => n.s === s && n.f === f);
                if (enAcorde && enAcorde.grado) return getIntervalColor(enAcorde.grado);
                return baseFingerStyleColor;
            };
            const lanzarOnda = (s, f) => {
                const id = ++ondaIdRef.current;
                let color;
                try { color = colorDeNota(s, f); } catch (e) { color = getIntervalColor("1"); }
                setOndas(prev => [...prev, { id, s, f, color }]);
                setTimeout(() => setOndas(prev => prev.filter(o => o.id !== id)), DURACION_ONDA);
            };

            // --- ESTADO DE LEYENDA DE INTERVALOS ---
            const [showLegend, setShowLegend] = useState(true);


            /* --- RECORRIDO DE NOTAS ---
             * `pathManual` en null significa «lo calcula la app». No es lo
             * mismo que guardar el automático: así, al cambiar de escala o de
             * posición, el recorrido se recalcula solo mientras no lo hayas
             * tocado, y deja de hacerlo en cuanto lo tocas. */
            /* --- AGRUPACIÓN DE ARPEGIOS ---
             * "mapa" es el arpegio repartido por todo el mástil: sirve para ver
             * dónde está, no para tocarlo. Las otras dos lo convierten en formas
             * concretas. */
            const [arpGrouping, setArpGrouping] = useState("mapa");
            const [arpStringSet, setArpStringSet] = useState(0);
            const [arpInversion, setArpInversion] = useState(0);
            const [arpSweep, setArpSweep] = useState(false);
            const [arpTapping, setArpTapping] = useState("none");


            /* Las flechas del recorrido están QUITADAS del Taller (2026-10-06:
             * no funcionaban bien). `showPath` queda fijo en false y su setter
             * no hace nada, así que todo lo que colgaba de él —el dibujo de
             * las flechas, «A mano», Sweep, sus menús y pistas— desaparece
             * sin tocar cada sitio. El ORDEN del recorrido sigue existiendo:
             * es lo que suena al reproducir y lo que se manda a Ejercicios. */
            const showPath = false;
            const setShowPath = () => {};
            const [pathCriterio, setPathCriterio] = useState("digitacion");
            const [pathManual, setPathManual] = useState(null);
            const [editandoPath, setEditandoPath] = useState(false);

            /* El modo «a mano» está encendido cuando el lienzo se COMPORTA
             * distinto, que es cuando hay flechas Y se están retocando.
             * `showPath` a solas sólo dibuja: no cambia lo que hace un toque,
             * así que no es un modo. */
            const modoAMano = appMode !== "chord" && showPath && editandoPath;
            /* Tres notas por cuerda por defecto: es como se estudia una escala.
             * Sin tope, en un mástil de 20 trastes el recorrido baja veinte
             * notas por la misma cuerda antes de cambiarse. */
            const [pathNotasPorCuerda, setPathNotasPorCuerda] = useState(3);
            const [pathRetorno, setPathRetorno] = useState(false);

            /* Las tríadas de la tonalidad, dibujadas sobre la escala. `null`
             * en `gradoTriada` = ninguna señalada, y entonces se ven las siete
             * a la vez: el punto es ver cómo se solapan. */
            const [scaleTriads, setScaleTriads] = useState(false);
            /* Dos estados y no uno: `gradoTriada` es lo que se está viendo
             * AHORA —cambia con el ratón por encima— y `gradoFijado` es lo que
             * has dejado puesto con un clic. Al apartar el ratón se vuelve a lo
             * fijado, no a nada. */
            const [gradoTriada, setGradoTriada] = useState(null);
            const [gradoFijado, setGradoFijado] = useState(null);
            const [menuTriada, setMenuTriada] = useState(null);   // { grado, x, y } en píxeles de pantalla

            /* Modo libre: el mástil entero pasa a ser pulsable y el recorrido lo
             * escribes tú, nota a nota, sin tener que elegir entre lo que
             * propone un preset. */
            /* En Libre el mástil arranca vacío y sin fórmula. `guiaEscala`
             * dibuja una escala por debajo como referencia, apagada por defecto:
             * el sentido de esta sección es el papel en blanco, y quien quiera
             * la guía la enciende. */
            const [guiaEscala, setGuiaEscala] = useState(false);

            /* El menú de clic derecho de una nota del mástil. Mismo trato que
             * `menuFlecha` y `menuTriada`: coordenadas de pantalla, porque es
             * donde ocurrió el clic. */
            const [menuNota, setMenuNota] = useState(null);

            /* Trazar flechas arrastrando, y el menú de una flecha ya trazada.
             *
             * `arrastroRef` no es un capricho: con `setPointerCapture`, el
             * `pointerup` cae en la nota de ORIGEN aunque hayas soltado sobre
             * otra, y dispara también su `onClick`. Sin esta marca, conectar
             * dos notas terminaría llamando a `alternarEnRecorrido` sobre la
             * primera y sacándola del recorrido justo después de conectarla. */
            const [arrastreFlecha, setArrastreFlecha] = useState(null);   // { desde:{s,f}, hasta:{x,y} }
            const [menuFlecha, setMenuFlecha] = useState(null);           // { i, x, y } en píxeles de pantalla
            const arrastroRef = useRef(false);
            const svgRef = useRef(null);

            // --- ESTADOS DINÁMICOS DEL EDITOR DE ESTILO ---
            /* --- EL ESTILO DEL DIAGRAMA -------------------------------------
             *
             * UN objeto, no ocho estados sueltos: así se puede bajar entero por
             * el Context a las miniaturas, a la hoja y a la ficha de ejercicio,
             * y guardarse de una pieza.
             *
             * LOS OCHO NOMBRES DE ANTES SE QUEDAN, como constantes derivadas y
             * setters de una línea. No es pereza: esas variables tienen unos
             * CIENTO NUEVE puntos de uso repartidos por este componente, y un
             * solo olvido al renombrarlas es un `ReferenceError` en tiempo de
             * ejecución —Babel compila al cargar— que deja la app en blanco.
             * Así el cambio son nueve líneas contiguas y el panel de Estilo no
             * se toca ni un carácter. La deuda que queda (dos nombres para lo
             * mismo) es cosmética y se salda con un reemplazo mecánico.
             *
             * Todo pasa por `normalizeStyle`, también lo que escribe el propio
             * panel: es el único sitio donde un valor puede volverse basura.
             * --------------------------------------------------------------- */
            const estiloGuardadoRef = useRef(null);
            if (estiloGuardadoRef.current === null) estiloGuardadoRef.current = loadStyleState();

            const [style, setStyle] = useState(() => estiloGuardadoRef.current.activo);
            const [stylePresets, setStylePresets] = useState(() => estiloGuardadoRef.current.presets);
            const [nombrePreset, setNombrePreset] = useState("");

            /* 0.6: los seis canales del ampli. Cada canal apunta a un preset
             * por su id, y el mapa vive en su propia clave: el formato de
             * `kharo.style.v1` no cambia, así que Prime sigue leyendo sus
             * estilos como siempre. La primera vez, los canales se llenan con
             * los primeros seis presets que ya hubiera. */
            const NUM_CANALES = 6;
            const CLAVE_CANALES = "kharo.v06.canales";
            const [canales, setCanales] = useState(() => {
                try {
                    const g = JSON.parse(localStorage.getItem(CLAVE_CANALES));
                    if (Array.isArray(g) && g.length === NUM_CANALES) return g;
                } catch (e) {}
                const ids = estiloGuardadoRef.current.presets.slice(0, NUM_CANALES).map(p => p.id);
                while (ids.length < NUM_CANALES) ids.push(null);
                return ids;
            });
            const firmaEstilo = (s) => JSON.stringify(normalizeStyle(s));
            // Arranca en el canal cuyo preset es el estilo de ahora, si lo hay.
            const [canalActivo, setCanalActivo] = useState(() => {
                const ahora = firmaEstilo(estiloGuardadoRef.current.activo);
                const i = canales.findIndex(id => {
                    const p = estiloGuardadoRef.current.presets.find(x => x.id === id);
                    return p && firmaEstilo(p.style) === ahora;
                });
                return i < 0 ? 0 : i;
            });
            const [nombreCanal, setNombreCanal] = useState(null); // null = no se está guardando
            const [menuTipoTocar, setMenuTipoTocar] = useState(null);   // 0.9: la lista de escalas/arpegios
            useEffect(() => {
                try { localStorage.setItem(CLAVE_CANALES, JSON.stringify(canales)); } catch (e) {}
            }, [canales]);

            const patchStyle = (parche) => setStyle(prev => normalizeStyle({ ...prev, ...parche }));

            const bgStyleColor = style.backgroundColor;
            const gridStyleColor = style.gridColor;
            const textStyleColor = style.textColor;
            const fontFamilyStyle = style.fontFamily;
            const dotRadiusStyle = style.dotRadius;
            const lineWidthStyle = style.lineWidth;
            const baseFingerStyleColor = style.baseFingerColor;
            const intervalColors = style.intervalColors;

            /* 0.11 · tercera vuelta · El mini-mástil del diagrama en horizontal.
             * Mide lo que mediría el diagrama con 7 trastes (desde el 1) a la
             * escala a la que se ve ahora, y no cambia con los trastes. La mesa
             * recibe además el alto real del mini-mástil (`--k11-lupa`) para
             * restárselo al diagrama: con un número fijo se le quedaba corto y
             * el mini-mástil pisaba Grados y Tríadas. */
            const iconoGirar = (
                <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                    <rect x="3" y="8" width="13" height="13" rx="2" />
                    <path d="M12 3h3a6 6 0 0 1 6 6v1" />
                    <path d="M18 8l3 2.5L23.5 8" />
                </svg>
            );
            const columnaRef = useRef(null);

            /* El giro, animado: al cambiar de orientación el diagrama nuevo
             * entra girado un cuarto de vuelta (hacia el lado contrario al que
             * gira) y algo encogido, y se asienta. Parece que el de antes da la
             * vuelta. Con movimiento reducido, no se anima. */
            const giroPrevioRef = useRef(diagramaHorizontal);
            useLayoutEffect(() => {
                if (giroPrevioRef.current === diagramaHorizontal) return;
                giroPrevioRef.current = diagramaHorizontal;
                const lienzo = columnaRef.current && columnaRef.current.querySelector(".k-lienzo");
                if (!lienzo || !lienzo.animate) return;
                if (window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
                const desde = diagramaHorizontal ? 90 : -90;
                lienzo.animate([
                    { transform: `rotate(${desde}deg) scale(.72)`, opacity: 0.35 },
                    { transform: `rotate(${desde * 0.12}deg) scale(1.02)`, opacity: 1, offset: 0.75 },
                    { transform: "none", opacity: 1 }
                ], { duration: 520, easing: "cubic-bezier(.2, .8, .2, 1)" });
            }, [diagramaHorizontal]);
            const [gradosMovil, setGradosMovil] = useState(false);   // el submenú de grados del teléfono
            const [columnaH, setColumnaH] = useState({ largo: 0, lupa: 0 });
            useLayoutEffect(() => {
                const col = columnaRef.current;
                if (!diagramaHorizontal || !col || typeof ResizeObserver === "undefined") return;
                const geo7 = computeDiagramGeometry({ numStrings, numFrets: 7, startingFret: 1, dotRadius: dotRadiusStyle });
                const m7 = medidasHorizontal(geo7, fretNumPosition, dotRadiusStyle);
                const medir = () => {
                    const svg = col.querySelector(".k-lienzo svg");
                    const lupa = col.querySelector(".k9-lupa");
                    const fila = col.parentElement;
                    if (!svg) return;
                    const escala = svg.getBoundingClientRect().height / m7.alto;
                    const tope = fila ? fila.clientWidth - 90 : Infinity;
                    const largo = Math.round(Math.max(160, Math.min(tope, m7.ancho * escala)));
                    const alto = lupa ? Math.round(lupa.getBoundingClientRect().height) : 0;
                    setColumnaH(prev => (Math.abs(prev.largo - largo) > 1 || Math.abs(prev.lupa - alto) > 1) ? { largo, lupa: alto } : prev);
                };
                const ro = new ResizeObserver(medir);
                ro.observe(col);
                if (col.parentElement) ro.observe(col.parentElement);
                medir();
                return () => ro.disconnect();
            }, [diagramaHorizontal, numStrings, dotRadiusStyle, fretNumPosition]);
            // Prueba: la piel «madera» del diapasón (ver render-core-prueba.js).
            const maderaSkin = style.fretboardSkin === "madera";

            const setBgStyleColor = (v) => patchStyle({ backgroundColor: v });
            const setGridStyleColor = (v) => patchStyle({ gridColor: v });
            const setTextStyleColor = (v) => patchStyle({ textColor: v });
            const setFontFamilyStyle = (v) => patchStyle({ fontFamily: v });
            const setDotRadiusStyle = (v) => patchStyle({ dotRadius: v });
            const setLineWidthStyle = (v) => patchStyle({ lineWidth: v });
            const setBaseFingerStyleColor = (v) => patchStyle({ baseFingerColor: v });
            const setIntervalColors = (v) => patchStyle({ intervalColors: v });
            const setDotTextColor = (v) => patchStyle({ dotTextColor: v });
            const setPathColor = (v) => patchStyle({ pathColor: v });

            /* El estilo se guarda solo, con medio segundo de respiro. Aquí el
             * respiro importa más que en la canción: arrastrar el slider del
             * radio dispara unos sesenta cambios por segundo. */
            useEffect(() => {
                const t = setTimeout(() => saveStyleState({ activo: style, presets: stylePresets }), 500);
                return () => clearTimeout(t);
            }, [style, stylePresets]);

            const getIntervalColor = (degreeStr) => colorDeGrado(style, degreeStr);

            const resetToDefaultStyle = () => {
                setStyle(normalizeStyle({}));
                showToast("Estilos restablecidos al diseño por defecto");
            };

            /* --- PRESETS DE ESTILO -------------------------------------------
             * Guardar con un nombre que ya existe SOBRESCRIBE ese preset en vez
             * de duplicarlo: si no, acabas con seis «Mi estilo» y ninguno se
             * sabe cuál es. Y se indexa por `id`, no por nombre, para que
             * renombrar no rompa la selección. */
            const MAX_PRESETS = 20;

            const guardarPreset = (nombre) => {
                const limpio = (nombre || "").trim();
                if (!limpio) { showToast("Ponle nombre al estilo"); return; }

                const existente = stylePresets.find(p => p.name.toLowerCase() === limpio.toLowerCase());
                if (existente) {
                    setStylePresets(prev => prev.map(p => p.id === existente.id ? { ...p, style } : p));
                    showToast(`Estilo «${limpio}» actualizado`);
                    return;
                }
                if (stylePresets.length >= MAX_PRESETS) {
                    showToast(`Ya tienes ${MAX_PRESETS} presets: borra alguno antes`);
                    return;
                }
                const id = "est-" + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
                setStylePresets(prev => [...prev, { id, name: limpio, style }]);
                showToast(`Estilo «${limpio}» guardado`);
            };

            /* Aplicar un preset REEMPLAZA el estilo entero, nunca fusiona: un
             * preset es un aspecto completo, y una fusión parcial dejaría los
             * colores de grado anteriores mezclados con los nuevos. */
            const aplicarPreset = (id) => {
                const preset = stylePresets.find(p => p.id === id);
                if (!preset) return;
                setStyle(normalizeStyle(preset.style));
                showToast(`Estilo «${preset.name}» aplicado`);
            };

            const borrarPreset = (id) => {
                const preset = stylePresets.find(p => p.id === id);
                if (!preset) return;
                setStylePresets(prev => prev.filter(p => p.id !== id));
                showToast(`Estilo «${preset.name}» borrado`);
            };

            /* --- 0.6: LOS CANALES DEL AMPLI ------------------------------------ */
            // Un canal cuyo preset se borró (desde Prime, por ejemplo) cuenta como vacío.
            const presetDeCanal = (n) => stylePresets.find(p => p.id === canales[n]) || null;

            /* Cambiar de canal pone su estilo entero. Lo que hubiera sin
             * guardar se puede recuperar con Deshacer: así no hace falta
             * preguntar nada antes de girar. */
            const cambiarCanal = (paso) => {
                const antes = style;
                const canalAntes = canalActivo;
                const n = (canalActivo + paso + NUM_CANALES) % NUM_CANALES;
                setCanalActivo(n);
                setNombreCanal(null);
                const p = presetDeCanal(n);
                if (!p) return;
                setStyle(normalizeStyle(p.style));
                showToast(`Canal ${n + 1} · ${p.name}`, { texto: "Deshacer", alPulsar: () => { setStyle(antes); setCanalActivo(canalAntes); } });
            };

            // Guardar en un canal lleno lo sobrescribe; en uno vacío crea un preset nuevo.
            const guardarEnCanal = (n, nombre) => {
                const limpio = (nombre || "").trim();
                if (!limpio) { showToast("Ponle nombre al canal"); return false; }
                const p = presetDeCanal(n);
                if (p) {
                    setStylePresets(prev => prev.map(x => x.id === p.id ? { ...x, name: limpio, style } : x));
                } else {
                    if (stylePresets.length >= MAX_PRESETS) {
                        showToast(`Ya tienes ${MAX_PRESETS} estilos guardados: borra alguno en la versión principal`);
                        return false;
                    }
                    const id = "est-" + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
                    setStylePresets(prev => [...prev, { id, name: limpio, style }]);
                    setCanales(prev => prev.map((c, i) => i === n ? id : c));
                }
                showToast(`Guardado en el canal ${n + 1}: «${limpio}»`);
                return true;
            };

            /* Vaciar un canal sólo lo suelta: el estilo sigue guardado y la
             * versión principal lo sigue viendo en «Tus estilos». */
            const vaciarCanal = (n) => {
                const p = presetDeCanal(n);
                if (!p) return;
                const antes = canales;
                setCanales(prev => prev.map((c, i) => i === n ? null : c));
                showToast(`Canal ${n + 1} vacío`, { texto: "Deshacer", alPulsar: () => setCanales(antes) });
            };


            // Escape cierra el menú de la flecha. El clic fuera lo cierra con
            // el backdrop, pero un menú del que sólo se sale con el ratón es
            // una trampa para quien navega con el teclado.
            useEffect(() => {
                /* El modo «a mano» entra en la misma guarda que los menús: Esc
                 * también sale de él, y el rótulo del lienzo lo promete. Antes
                 * la guarda era sólo «hay un menú abierto», así que con el modo
                 * puesto y ningún menú no había nadie escuchando la tecla. */
                if (!menuFlecha && menuTriada === null && !menuNota && !modoAMano) return;
                const alPulsar = (e) => {
                    if (e.key !== "Escape") return;
                    /* Un Esc cierra UNA cosa, la de más arriba: si hay un menú
                     * abierto cierra el menú y deja el modo, que es lo que
                     * espera quien acaba de abrirlo por error. */
                    if (menuFlecha || menuTriada !== null || menuNota) {
                        setMenuFlecha(null);
                        setMenuTriada(null);
                        setMenuNota(null);
                        return;
                    }
                    if (modoAMano) setEditandoPath(false);
                };
                window.addEventListener("keydown", alPulsar);
                return () => window.removeEventListener("keydown", alPulsar);
            }, [menuFlecha, menuTriada, menuNota, modoAMano]);

            /* Y se cierran al cambiar de apartado o de modo. Los tres se pintan
             * fuera de la rama del estudio —son capas sobre toda la ventana— así
             * que uno abierto sobrevivía al salto a Canción y se quedaba ahí
             * flotando, con su backdrop tragándose los clics. */
            useEffect(() => {
                setMenuFlecha(null);
                setMenuTriada(null);
                setMenuNota(null);
            }, [appView, appMode]);

            /* --- RESTAURAR SIN QUE LOS EFECTOS PISEN LO RESTAURADO ----------
             *
             * `loadPreset` y `cargarPasoEnMastil` escriben instrumento Y
             * afinación en el MISMO render. Los efectos corren después: el de
             * `[instrument]` ve que el instrumento cambió y hace lo que le toca
             * —poner la afinación de fábrica—, pisando lo que se acaba de
             * escribir. Sólo se notaba al cargar algo de OTRO instrumento, que
             * es cuando `instrument` cambia de verdad.
             *
             * La bandera se levanta al restaurar y baja sola en el efecto sin
             * dependencias de más abajo. El ORDEN de estas tres declaraciones
             * importa: React corre los efectos en el orden en que se declaran,
             * así que los dos guardados van primero y el que la baja, último.
             * ---------------------------------------------------------------- */
            const restaurando = useRef(false);

            /* El mástil se ha vaciado por un cambio de instrumento, y el
             * recorrido se va a quedar sin notas por eso mismo. El saneado
             * tiene que hacer su trabajo pero CALLARSE: son dos avisos del
             * mismo suceso, y el segundo pisaba al primero — que es el que
             * trae el «Deshacer». */
            const vaciadoPorInstrumento = useRef(false);

            // Al cambiar de instrumento se carga su afinación de fábrica y se
            // limpia el mástil: las posiciones del instrumento anterior no
            // significan lo mismo aquí.
            useEffect(() => {
                if (restaurando.current) return;
                const availablePresets = TUNING_PRESETS[instrument];
                if (availablePresets && availablePresets.length > 0) {
                    setTuning(availablePresets[0].notes);
                    setSelectedTuningName(availablePresets[0].name);
                    setTuningMidi(availablePresets[0].midi ?? null);
                } else {
                    setTuning(getInstrument(instrument).standard.map(m => midiToNoteName(m).replace(/-?\d+$/, "")));
                    setSelectedTuningName("Personalizada");
                    setTuningMidi(null);
                }

                if (stringStates.length !== numStrings) {
                    setStringStates(Array(numStrings).fill("none"));
                    setDots([]);
                    setBarres([]);
                    setStringStatesLibre(Array(numStrings).fill("none"));
                    setDotsLibre([]);
                    vaciadoPorInstrumento.current = true;

                    /* Sigue vaciando —las posiciones del instrumento anterior no
                     * significan lo mismo aquí— pero ahora lo DICE, y se puede
                     * deshacer. Con el historial puesto sale gratis: vaciar el
                     * mástil y cambiar de instrumento ocurren en el mismo
                     * commit, así que son un solo paso de la pila. */
                    showToast(
                        `Mástil vaciado: ${getInstrument(instrument).name} tiene ${numStrings} cuerdas`,
                        { texto: "Deshacer", alPulsar: () => historialRef.current.deshacer() }
                    );
                }
            }, [instrument]);

            /* --- EL RECORRIDO A MANO ES DE UN MODO ---------------------------
             *
             * `pathManual` era uno solo para Escalas, Arpegios y Libre. Entrar
             * en Libre lo dejaba en `[]`, y como `recorridoActual` da prioridad
             * a `pathManual` sobre el automático, un array vacío significa
             * «recorrido de cero notas escrito por ti»: al volver a Escalas el
             * panel decía «0 notas, a mano» con el mástil lleno y ninguna
             * flecha, y había que pulsar «Reiniciar» para recuperarlo.
             *
             * Un recorrido escrito sobre una escala no significa nada sobre un
             * arpegio, así que muere con el modo.
             * ---------------------------------------------------------------- */
            const modoAnterior = useRef(appMode);

            useEffect(() => {
                const previo = modoAnterior.current;
                modoAnterior.current = appMode;
                if (restaurando.current) return;

                /* En Libre, `[]` y no `null`: ahí el recorrido SIEMPRE es tuyo
                 * —no hay fórmula de la que sacar uno automático— y el panel
                 * tiene que decir «a mano» desde el primer momento. */
                setPathManual(appMode === "free" ? [] : null);

                /* `showPath` y `editandoPath` sólo se tocan al entrar o salir de
                 * Libre, que es quien los enciende por su cuenta y quien los
                 * dejaba encendidos al salir. Entre Escalas y Arpegios se
                 * respetan: ahí los enciende el usuario, y apagárselos al
                 * cambiar de pestaña sería quitarle algo que él había puesto. */
                if (appMode === "free") {
                    setShowPath(true);
                    setEditandoPath(true);
                } else if (previo === "free") {
                    setShowPath(false);
                    setEditandoPath(false);
                }
            }, [appMode]);

            /* Y aquí baja la bandera. Sin dependencias —corre en cada commit— y
             * declarado DESPUÉS de los dos efectos que la consultan, para que en
             * el commit en el que se restaura corra detrás de ellos y deje el
             * terreno limpio para el cambio siguiente. Un `setTimeout` no vale:
             * para cuando saltara, los efectos ya habrían corrido. */
            useEffect(() => { restaurando.current = false; });

            useEffect(() => {
                if (appMode === "chord") {
                    const result = analyzeCurrentChord();
                    setDetectedChord(result.name);
                    setDetectedRootSemi(result.rootSemi);

                    if (autoUpdateTitle) {
                        if (result.name && !result.name.includes("Ninguno") && !result.name.includes("Desconocido")) {
                            setChordName(result.name);
                        } else if (result.name && result.name.includes("Ninguno")) {
                            setChordName("Mástil Vacío");
                        } else if (result.name && result.name.includes("Desconocido")) {
                            setChordName("Acorde");
                        }
                    }
                } else if (appMode === "scale") {
                    if (autoUpdateTitle) {
                        const rootName = NOTE_NAMES[scaleRoot];
                        const typeName = scaleType === "custom" ? "Escala Personalizada" : SCALE_PRESETS.find(p => p.id === scaleType)?.name;
                        setChordName(`${rootName} ${typeName}`);
                    }
                } else if (appMode === "arpeggio") {
                    if (autoUpdateTitle) {
                        const rootName = NOTE_NAMES[arpeggioRoot];
                        const typeName = ARPEGGIO_PRESETS.find(p => p.id === arpeggioType)?.name;
                        setChordName(`Arpegio: ${rootName} ${typeName}`);
                    }
                } else if (appMode === "free") {
                    /* En Libre no hay fórmula de la que sacar un nombre. Sin este
                     * caso, el título se quedaba en el del último acorde
                     * detectado y el diagrama salía exportado con un nombre que
                     * no es el suyo. */
                    if (autoUpdateTitle) setChordName(dotsLibre.length ? "Digitación libre" : "Mástil vacío");
                }
            }, [dots, stringStates, barres, tuning, numStrings, startingFret, autoUpdateTitle, appMode, scaleRoot, scaleType, customScaleIntervals, arpeggioRoot, arpeggioType, dotsLibre]);

            const analyzeCurrentChord = () => {
                const sounding = [];
                for (let s = 0; s < numStrings; s++) {
                    const state = stringStates[s];
                    if (state === "muted") continue;

                    const tuningNote = tuning[s];
                    const baseSemi = parseNoteToSemi(tuningNote);

                    /* La misma regla que `chordVoicingToMidi`: con punto Y
                     * cejilla en la misma cuerda suena el que está más cerca
                     * del puente, porque la cuerda vibra desde el punto pisado
                     * más alto. Los dos sitios tienen que decir lo mismo: si se
                     * arregla sólo uno, lo que se ve y lo que se oye dejan de
                     * coincidir, que es peor que estar los dos igual de mal. */
                    const dot = dots.find(d => d.s === s);
                    const barre = barres.find(b => s >= b.fromString && s <= b.toString);
                    const pisado = dot && barre ? Math.max(dot.f, barre.fret)
                        : dot ? dot.f
                        : barre ? barre.fret
                        : null;

                    if (pisado !== null) {
                        const absFret = startingFret + pisado - 1;
                        sounding.push({
                            semitone: (baseSemi + absFret) % 12,
                            stringIndex: s,
                            isFretted: true,
                            absoluteFret: absFret
                        });
                        continue;
                    }

                    if (state === "open") {
                        // La cuerda al aire es la CEJUELA de la digitación, y la
                        // digitación se desplaza entera con la ventana.
                        const absFret = toAbsoluteFret(startingFret, 0);
                        sounding.push({
                            semitone: (baseSemi + absFret) % 12,
                            stringIndex: s,
                            isFretted: absFret > 0,
                            absoluteFret: absFret
                        });
                    }
                }

                // El reconocimiento vive en el núcleo: sólo mira clases de altura
                // y cuál es la nota más grave, así que no sabe ni le importa que
                // esto sea un mástil.
                return identifyChord(sounding);
            };

            /* 0.13: lo que hay en el Taller, para el drone. En Acordes, el
             * acorde que reconoce el mástil; en Escalas, la tríada de la
             * tónica; en Arpegios, el arpegio entero. Libre: nada. */
            /* 0.16: «Ver en el mástil» desde la ayuda de Banda: abre Escalas
             * (o Arpegios) con esa tónica y esa escala. La banda sigue sonando. */
            const abrirDesdeBanda = ({ tipo, raiz, presetId, nombre }) => {
                setOpenPanel(null);
                if (tipo === "escala") { setAppMode("scale"); setScaleRoot(raiz); setScaleType(presetId); }
                else { setAppMode("arpeggio"); setArpeggioRoot(raiz); setArpeggioType(presetId); }
                setAutoUpdateTitle(true);
                setAppView("studio");
                showToast(`${nombre.charAt(0).toUpperCase() + nombre.slice(1)} en el mástil · la banda sigue sonando`);
            };
            const acordeParaElDrone = () => {
                const simb = (n) => NOTE_NAMES[n].replace("#", "♯");
                if (appMode === "chord") {
                    const r = analyzeCurrentChord();
                    if (!r || !r.intervals) return null;
                    return { raiz: r.rootSemi, intervalos: r.intervals, sufijo: (r.type || "").replace("b", "♭").replace("#", "♯"), texto: simb(r.rootSemi) + (r.type || "") };
                }
                if (appMode === "scale") {
                    const e = SCALE_PRESETS.find(p => p.id === scaleType);
                    const iv = e ? e.intervals : customScaleIntervals.map((on, i) => on ? i : null).filter(i => i !== null);
                    const tercera = iv.includes(4) ? 4 : iv.includes(3) ? 3 : null;
                    const quinta = iv.includes(7) ? 7 : iv.includes(6) ? 6 : iv.includes(8) ? 8 : null;
                    const intervalos = [0, tercera, quinta].filter(i => i !== null);
                    return { raiz: scaleRoot, intervalos, sufijo: "", texto: `${simb(scaleRoot)} (tónica de la escala)` };
                }
                if (appMode === "arpeggio") {
                    const ap = ARPEGGIO_PRESETS.find(p => p.id === arpeggioType);
                    if (!ap) return null;
                    return { raiz: arpeggioRoot, intervalos: ap.intervals, sufijo: arpeggioType, texto: `${simb(arpeggioRoot)} ${ap.name}` };
                }
                return null;
            };

            const handleTuningPresetChange = (notesArray, name, explicitMidi = null) => {
                setTuning(notesArray);
                setSelectedTuningName(name);
                setTuningMidi(explicitMidi);
                showToast(`Afinación cambiada a: ${name}`);
            };

            /* Cambiar de apartado. Canción no es un cuarto `appMode` sino otra
             * vista: `appMode` dice qué se DIBUJA en el mástil, y eso es
             * ortogonal a en qué apartado estás. Así, al volver de Canción, el
             * mástil aparece como se dejó.
             *
             * Volver a un modo de dibujo reactiva el título automático: el
             * nombre que había describía lo que se miraba antes. */
            const selectMode = (id) => {
                if (id === "song" || id === "exercise" || id === "biblioteca" || id === "metronomo" || id === "drone" || id === "escucha" || id === "drops" || id === "banda") {
                    setAppView(id);
                    setOpenPanel(null);
                    return;
                }
                setAppView("studio");
                setAppMode(id);
                setAutoUpdateTitle(true);
                /* Libre sin flechas no se entiende: se ponen notas y no se ve el
                 * orden, que es de lo que trata la sección. Se encienden al
                 * entrar, no al poner la primera nota, para que la sección se
                 * explique sola desde el primer momento.
                 *
                 * Eso lo hace ahora el efecto de `[appMode]`, que desde la etapa
                 * 2 es el dueño de lo que vale en cada modo. Aquí se hacía
                 * TAMBIÉN, en otro commit, así que entrar en Libre costaba dos
                 * pasos del historial y salir pedía dos Ctrl+Z. */
            };

            /* UN temporizador vivo, no uno por llamada. Sin esto, dos toasts
             * seguidos comparten el reloj del primero: el segundo llega a los
             * 2,8 s y se muere a los 200 ms sin que le de tiempo a leerse.
             *
             * Y una accion opcional, porque el toast es donde vive el deshacer de
             * lo que se borra sin preguntar: showToast(msg, { texto, alPulsar }).
             * Con accion vive 8 s -hay que leerlo Y decidir-; sin ella, 3. */
            const toastTimerRef = useRef(null);

            const cerrarToast = () => {
                if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
                toastTimerRef.current = null;
                setToast({ show: false, message: "", accion: null });
            };

            const showToast = (msg, accion) => {
                if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
                setToast({ show: true, message: msg, accion: accion || null });
                toastTimerRef.current = setTimeout(cerrarToast, accion ? 8000 : 3000);
            };

            /* Pulsar la accion la ejecuta y cierra: el toast ya ha cumplido. Se lee
             * del estado y no de una clausura para que el boton haga siempre lo del
             * toast que se esta viendo, no lo del que lo abrio. */
            const pulsarAccionDelToast = () => {
                const accion = toast.accion;
                cerrarToast();
                if (accion && accion.alPulsar) accion.alPulsar();
            };

            /* --- GUARDADO DE LA CANCIÓN Y LA BIBLIOTECA -------------------
             *
             * Se guarda solo, con un respiro de medio segundo: escribir en
             * localStorage en cada tecla de la letra sería serializar la
             * canción entera decenas de veces por frase.
             *
             * `saveSongs` devuelve false si el navegador no deja guardar
             * (ventana privada, cuota llena, cookies bloqueadas). No se avisa
             * en cada intento —sería un toast cada medio segundo—, pero por eso
             * existe la exportación a JSON: es la copia que no depende del
             * navegador.
             * -------------------------------------------------------------- */
            /* La canción abierta se funde en la lista antes de escribir. Sin
             * esto, guardar la activa borraría las demás — que es literalmente
             * lo que hacía el `[song]` de antes. */
            const fundirEnLista = (lista, activa) => {
                const i = lista.findIndex(x => x.id === activa.id);
                if (i === -1) return [...lista, activa];
                const copia = lista.slice();
                copia[i] = activa;
                return copia;
            };

            useEffect(() => {
                const t = setTimeout(() => {
                    setSongs(prev => {
                        const lista = fundirEnLista(prev, song);
                        Song.saveSongs(lista);
                        return lista;
                    });
                }, 500);
                return () => clearTimeout(t);
            }, [song]);

            useEffect(() => {
                const t = setTimeout(() => Song.saveChordLibrary(chordLibrary), 500);
                return () => clearTimeout(t);
            }, [chordLibrary]);

            useEffect(() => {
                const t = setTimeout(() => {
                    setExercises(prev => {
                        const lista = fundirEnLista(prev, exercise);
                        Song.saveExercises(lista);
                        return lista;
                    });
                }, 500);
                return () => clearTimeout(t);
            }, [exercise]);

            // 0.3: el instrumento que suena, y su juego de muestras cargado de antemano.
            useEffect(() => {
                synthInstance.instrumento = instrument;
                // Se cargan ya, sin esperar al primer gesto: cuando suene la
                // primera nota, la grabación ya está.
                synthInstance.cargarMuestras(synthInstance.juegoActivo());
            }, [appView, instrument, timbre]);
            // El audio sólo puede arrancar tras un gesto: al primero, se cargan
            // las muestras para que la primera nota ya suene grabada.
            useEffect(() => {
                const primera = () => { synthInstance.init(); synthInstance.cargarMuestras(synthInstance.juegoActivo()); };
                window.addEventListener("pointerdown", primera, { once: true });
                window.addEventListener("keydown", primera, { once: true });
                return () => { window.removeEventListener("pointerdown", primera); window.removeEventListener("keydown", primera); };
            }, []);

            /* --- 0.3: LO QUE LA BIBLIOTECA APUNTA --------------------------
             * `modificado` se apunta cuando la pieza abierta CAMBIA, no cuando
             * se abre: por eso se compara con la anterior del mismo id. */
            const tocarMeta = (id, parche) => setMetaBib(prev => {
                const nuevo = { ...prev, [id]: { ...(prev[id] || {}), ...parche } };
                guardarMetaBiblioteca(nuevo);
                return nuevo;
            });
            const anteriorRef = useRef({});
            useEffect(() => {
                const ahora = Date.now();
                [["song", song], ["exercise", exercise]].forEach(([clave, doc]) => {
                    const antes = anteriorRef.current[clave];
                    if (antes && antes.id === doc.id && antes !== doc) tocarMeta(doc.id, { modificado: ahora });
                    anteriorRef.current[clave] = doc;
                });
            }, [song, exercise]);
            useEffect(() => {
                const abierto = appView === "song" ? song.id : appView === "exercise" ? exercise.id : null;
                if (abierto) tocarMeta(abierto, { abierto: Date.now() });
            }, [appView, song.id, exercise.id]);

            // La sección activa se fija al entrar, y se recoloca si la que
            // estaba activa desaparece.
            useEffect(() => {
                const existe = song.sections.some(s => s.id === activeSectionId);
                if (!existe && song.sections.length > 0) {
                    setActiveSectionId(song.sections[0].id);
                }
            }, [song.sections, activeSectionId]);

            /* --- BIBLIOTECA DE ACORDES ------------------------------------
             * Guardar un acorde es hacerle una FOTO al mástil: la digitación
             * entera, no el nombre. Con el nombre solo no se podría dibujar el
             * diagrama en la hoja ni sonar la digitación que el usuario eligió,
             * porque hay muchas formas de tocar el mismo acorde.
             * -------------------------------------------------------------- */
            const saveChordToLibrary = () => {
                const foto = Song.createChordSnapshot({
                    name: (chordName || detectedChord || "Acorde").trim(),
                    instrument, tuning, tuningMidi,
                    numFrets, startingFret,
                    dots, barres, stringStates
                });

                if (chordVoicingToMidi(foto).length === 0) {
                    showToast("Ese mástil no suena: pon alguna nota o marca cuerdas al aire");
                    return;
                }

                setChordLibrary(prev => [...prev, foto]);
                showToast(`«${foto.name}» guardado en la biblioteca`);
            };

            const renameChordInLibrary = (id, nombre) => {
                setChordLibrary(prev => prev.map(c => c.id === id ? { ...c, name: nombre } : c));
            };

            /* Al quitar un acorde de la biblioteca hay que quitarlo también de
             * las progresiones que lo usaban: si no, quedan compases apuntando
             * a un acorde que ya no existe, que no se dibuja ni suena. */
            const removeChordFromLibrary = (id) => {
                /* La biblioteca es de TODAS las canciones, así que borrar un
                 * acorde tiene que limpiarlas todas. Antes sólo se tocaba la
                 * canción abierta: las demás se quedaban con compases
                 * apuntando a un id que ya no existe, que en la hoja salen
                 * como «?» y al reproducir no suenan.
                 *
                 * Es el mismo paso que ya daba `borrarTodosLosAcordes` cuarenta
                 * líneas más abajo con `fundirEnLista(prev, song).map(limpiar)`;
                 * aquí faltaba.
                 *
                 * Y por lo mismo, el aviso mentía: contaba los usos de la
                 * canción abierta y decía «quitado de 3 compases» cuando había
                 * ocho repartidos. */
                const limpiar = (s) => {
                    const harmony = { ...(s.harmony || {}) };
                    delete harmony[id];
                    return {
                        ...s,
                        harmony,
                        sections: (s.sections || []).map(sec => ({
                            ...sec,
                            bars: (sec.bars || []).filter(b => b.chordId !== id)
                        }))
                    };
                };

                const todas = fundirEnLista(songs, song);
                const usos = todas.reduce((n, s) => n + (s.sections || []).reduce(
                    (m, sec) => m + (sec.bars || []).filter(b => b.chordId === id).length, 0
                ), 0);
                const cancionesTocadas = todas.filter(s => (s.sections || []).some(
                    sec => (sec.bars || []).some(b => b.chordId === id)
                )).length;

                /* Lo que había antes, para poder devolverlo. Nada de `confirm`:
                 * el diálogo pone el peso ANTES de saber si te has equivocado,
                 * y el toast lo pone cuando ya lo sabes. Un acorde borrado sin
                 * querer se recupera en un clic; uno borrado a propósito no
                 * cuesta nada. */
                const nombre = (chordLibrary.find(c => c.id === id) || {}).name || "El acorde";
                const bibliotecaAntes = chordLibrary;
                const cancionesAntes = todas;
                const abiertaAntes = song;

                setChordLibrary(prev => prev.filter(c => c.id !== id));
                setSongs(prev => {
                    const lista = fundirEnLista(prev, song).map(limpiar);
                    Song.saveSongs(lista);
                    return lista;
                });
                setSong(prev => limpiar(prev));

                const compases = `${usos} ${usos === 1 ? "compás" : "compases"}`;
                const mensaje = usos === 0
                    ? `«${nombre}» borrado de la biblioteca`
                    : cancionesTocadas > 1
                        ? `«${nombre}» borrado, y quitado de ${compases} en ${cancionesTocadas} canciones`
                        : `«${nombre}» borrado, y quitado de ${compases}`;

                showToast(mensaje, {
                    texto: "Deshacer",
                    alPulsar: () => {
                        setChordLibrary(bibliotecaAntes);
                        Song.saveChordLibrary(bibliotecaAntes);
                        setSongs(cancionesAntes);
                        Song.saveSongs(cancionesAntes);
                        setSong(abiertaAntes);
                        showToast(`«${nombre}» devuelto`);
                    }
                });
            };

            // Escuchar un acorde de la biblioteca: un rasgueo suelto, sin
            // meterse en la reproducción de la canción.
            const auditionChord = (chord) => {
                synthInstance.init();
                const notas = chordVoicingToMidi(chord);
                notas.forEach((midi, i) => {
                    synthInstance.playNote(midi, 1.2, i * 0.03);
                });
            };

            /* Empezar de cero reemplaza lo que hay, y el guardado automático
             * pisa la copia del navegador medio segundo después. Por eso se
             * pregunta cuando hay algo escrito: aquí no hay deshacer. */
            /* --- REPRODUCCIÓN DE LA CANCIÓN -------------------------------
             *
             * Planificador con horizonte: cada 25 ms se programan los golpes
             * de los próximos 250 ms contra el reloj de Web Audio, que es
             * exacto. Lo contrario —encadenar esperas con setTimeout, un
             * acorde detrás de otro— acumula error en cada salto y a los treinta
             * segundos la canción va con retraso audible.
             *
             * Al parar, lo ya programado sigue sonando hasta agotar el
             * horizonte: como mucho un cuarto de segundo de cola. Es el precio
             * de programar por delante, y es lo que evita que se oigan huecos.
             * -------------------------------------------------------------- */
            const songPlaybackRef = useRef({ activo: false, timer: null });

            // El intervalo se crea una vez y lee estos valores mientras corre.
            // Sin refs leería el estado del render en que se creó: activar el
            // bucle a mitad de canción no tendría efecto.
            const isLoopingRef = useRef(false);
            useEffect(() => { isLoopingRef.current = isLooping; }, [isLooping]);

            const stopSong = () => {
                const est = songPlaybackRef.current;
                est.activo = false;
                if (est.timer) {
                    clearInterval(est.timer);
                    est.timer = null;
                }
                setIsPlayingSong(false);
                setPlayhead(null);
            };

            // Si el apartado se abandona a media canción, no puede quedarse
            // sonando por detrás.
            useEffect(() => {
                if (appView !== "song") stopSong();
            }, [appView]);

            useEffect(() => () => stopSong(), []);

            /* 0.11 · `opciones`:
             *   looper  { seccion, vueltas }  repetir una sección (0 = sin fin)
             *                                 y, acabadas las vueltas, seguir
             *   ensayo  { desde, paso }       el tempo empieza en `desde` (0–1)
             *                                 y sube `paso` en cada vuelta
             *   desde   sectionId             empezar en esa sección
             *
             * En vez de una lista fija que se vuelve a empezar, un PLAN: los
             * compases en orden, con su tiempo ya calculado, al que se le añade
             * otra vuelta cuando hace falta. Cada vuelta puede ir a otro tempo
             * (el ensayo), y el atril lee el plan para saber qué viene. */
            const playSong = async (soloSeccion, opciones) => {
                if (songPlaybackRef.current.activo || songPlaybackRef.current.preparando) return;
                // 0.3: una sola cosa suena a la vez, y no se arranca hasta que
                // las guitarras grabadas han cargado.
                stopPreviewRhythm(); stopExercise(); reanudarAudio();
                songPlaybackRef.current.preparando = true;
                await synthInstance.esperarMuestras(synthInstance.juegoActivo());
                songPlaybackRef.current.preparando = false;

                const opc = opciones || {};
                const base = Song.expandSong(song);
                const idLooper = opc.looper && opc.looper.seccion;

                /* El tramo es lo que se repite. Los tiempos se recolocan desde
                 * cero: `expandSong` los da relativos a la canción entera. */
                let tramo;
                let resto = [];
                if (idLooper) {
                    tramo = base.filter(c => c.sectionId === idLooper);
                    if (tramo.length && opc.looper.vueltas > 0) resto = base.slice(base.indexOf(tramo[tramo.length - 1]) + 1);
                } else if (soloSeccion) {
                    tramo = base.filter(c => c.sectionId === soloSeccion);
                } else if (opc.desde) {
                    const i = base.findIndex(c => c.sectionId === opc.desde);
                    tramo = i === -1 ? base : base.slice(i);
                } else {
                    tramo = base;
                }

                if (tramo.length === 0) {
                    showToast(idLooper || soloSeccion
                        ? "Esta sección todavía no tiene acordes"
                        : "Esta canción todavía no tiene acordes");
                    return;
                }

                const ens = opc.ensayo || null;
                const vueltasFijas = idLooper && opc.looper.vueltas > 0 ? opc.looper.vueltas : null;
                const factorDeVuelta = (k) => ens ? Math.min(1, ens.desde + k * ens.paso) : 1;
                // Sin fin: el looper en ∞, el ensayo sin looper, o el bucle de siempre.
                const sinFin = () => vueltasFijas ? false : (!!idLooper || !!ens || isLoopingRef.current);

                const plan = [];
                let fin = 0;
                let vuelta = 0;
                const anadir = (lista, k, f) => {
                    lista.forEach(c => {
                        const bpm = c.bpm * f;
                        const durationSeconds = Song.beatsToSeconds(c.beats, bpm);
                        plan.push({ ...c, bpm, durationSeconds, startSeconds: fin, vuelta: k, factor: f });
                        fin += durationSeconds;
                    });
                };
                const otraVuelta = () => { anadir(tramo, vuelta, factorDeVuelta(vuelta)); vuelta++; };
                if (vueltasFijas) {
                    for (let k = 0; k < vueltasFijas; k++) otraVuelta();
                    anadir(resto, null, 1);
                } else {
                    otraVuelta();
                }

                const acordesPorId = {};
                chordLibrary.forEach(c => { acordesPorId[c.id] = c; });

                synthInstance.init();
                const ctx = synthInstance.ctx;

                const est = songPlaybackRef.current;
                est.activo = true;
                est.siguiente = 0;
                est.actual = 0;
                est.marca = null;
                est.plan = plan;
                est.vueltasFijas = vueltasFijas;
                // Un respiro antes de empezar: programar para "ahora mismo"
                // corta el ataque de la primera nota.
                est.inicio = ctx.currentTime + 0.12;

                setIsPlayingSong(true);

                const HORIZONTE = 0.25;

                const tick = () => {
                    if (!est.activo) return;
                    const ahora = ctx.currentTime;

                    // 1. Programar lo que ya entra en el horizonte.
                    for (;;) {
                        if (est.siguiente >= plan.length) {
                            if (!sinFin()) break;
                            otraVuelta();
                        }
                        const compas = plan[est.siguiente];
                        const inicioCompas = est.inicio + compas.startSeconds;
                        if (inicioCompas > ahora + HORIZONTE) break;

                        const acorde = acordesPorId[compas.chordId];
                        const notas = acorde ? chordVoicingToMidi(acorde) : [];

                        if (notas.length > 0) {
                            Song.rhythmEventsForBar(compas.rhythmId, compas.beats, compas.bpm, song.customRhythms).forEach(evento => {
                                // `strokeForEvent`: el orden, el barrido (`spread`, lo
                                // que separa un rasgueo de un acorde de piano) y el
                                // crescendo que hace oír si va ↓ o ↑.
                                Song.strokeForEvent(notas, evento).forEach(n => {
                                    const cuando = inicioCompas + evento.atSeconds + n.offset;
                                    synthInstance.playNote(n.midi, evento.duration || 1.1, Math.max(0, cuando - ahora), n.gain);
                                });
                            });
                        }

                        est.siguiente++;
                    }

                    // 2. Mover el cabezal, sólo cuando cambia de compás: esto
                    //    corre 40 veces por segundo y repintar en cada vuelta
                    //    no lo aguanta ningún teléfono. El plan va en orden, así
                    //    que basta con avanzar el índice.
                    const transcurrido = ahora - est.inicio;
                    while (est.actual + 1 < plan.length && transcurrido >= plan[est.actual + 1].startSeconds) est.actual++;
                    const enCurso = plan[est.actual];
                    const dentro = enCurso && transcurrido >= enCurso.startSeconds && transcurrido < enCurso.startSeconds + enCurso.durationSeconds;
                    const marca = dentro ? est.actual : null;

                    if (marca !== est.marca) {
                        est.marca = marca;
                        setPlayhead(dentro
                            ? {
                                sectionId: enCurso.sectionId, repeat: enCurso.repeat, barIndex: enCurso.barIndex,
                                indice: est.actual, vuelta: enCurso.vuelta, factor: enCurso.factor, bpm: enCurso.bpm
                            }
                            : null);
                    }

                    // 3. Final.
                    if (est.siguiente >= plan.length && !sinFin() && transcurrido >= fin) stopSong();
                };

                est.timer = setInterval(tick, 25);
                tick();
            };

            /* --- ESCUCHAR UN PATRÓN DE RASGUEO ----------------------------
             * Dos vueltas sobre el primer acorde de la canción. Sobre cuerdas
             * al aire no se distinguiría un acento de un apagado: hace falta un
             * acorde de verdad para que el patrón se oiga como es.
             * -------------------------------------------------------------- */
            const [previewSonando, setPreviewSonando] = useState(false);
            const [previewNombre, setPreviewNombre] = useState("");
            const previewRef = useRef(null);
            // 0.3: el rasgueo del editor tampoco sigue sonando fuera de Canción.
            useEffect(() => { if (appView !== "song") stopPreviewRhythm(); }, [appView]);

            /* --- 0.3: PAUSA DE TODO ------------------------------------------
             * Pausar es suspender el reloj de audio: los planificadores leen
             * ese reloj, así que todo se congela donde estaba y sigue desde ahí. */
            const [audioPausado, setAudioPausado] = useState(false);
            const reanudarAudio = () => {
                const c = synthInstance.ctx;
                synthInstance.pausado = false;
                if (c && c.state === "suspended") c.resume();
                setAudioPausado(false);
            };
            /* 0.13: cada cosa se pausa por su lado. Lo del reproductor
             * (canción, ejercicio, tablatura, rasgueo) comparte un reloj y se
             * pausa junto; el metrónomo y el drone tienen el suyo propio, así
             * que suspender ese reloj los congela a ellos solos. */
            const alternarPausa = () => {
                const c = synthInstance.ctx;
                if (!c) return;
                if (audioPausado) { synthInstance.pausado = false; c.resume(); setAudioPausado(false); }
                else { synthInstance.pausado = true; c.suspend(); setAudioPausado(true); }
            };
            const [metroPausado, setMetroPausado] = useState(false);
            const [dronePausado, setDronePausado] = useState(false);
            const pausarReloj = (motor, pausado, setPausado) => {
                const c = motor && motor.ctx;
                if (!c) return;
                if (pausado) { c.resume(); setPausado(false); } else { c.suspend(); setPausado(true); }
            };
            // Arrancar o parar desde su sección quita la pausa: si no, diría «En pausa» sonando.
            useEffect(() => {
                setMetroPausado(false);
                const m = window.__kharoMetronomo;
                if (m && m.ctx && m.ctx.state === "suspended") m.ctx.resume();
            }, [metro.sonando]);
            useEffect(() => {
                setDronePausado(false);
                const m = window.__kharoDrone;
                if (m && m.ctx && m.ctx.state === "suspended") m.ctx.resume();
            }, [drone.sonando]);
            // 0.16: la banda, igual.
            const [bandaPausado, setBandaPausado] = useState(false);
            useEffect(() => {
                setBandaPausado(false);
                const m = window.__kharoBanda;
                if (m && m.ctx && m.ctx.state === "suspended") m.ctx.resume();
            }, [banda.sonando]);

            const stopPreviewRhythm = () => {
                if (previewRef.current) { clearInterval(previewRef.current); previewRef.current = null; }
                previewPatronRef.current = null;
                setPreviewSonando(false);
            };

            /* --- ESCUCHAR UN RASGUEO: PERCUSIÓN, NO EL ACORDE -----------------
             *
             * Antes esto buscaba «el primer acorde que aparezca en la canción» y
             * tocaba sus notas. Dos problemas, y el segundo es el de fondo:
             *
             *   - El acorde que sonaba no lo había elegido nadie: salía del
             *     primer compás de la primera sección que tuviera alguno.
             *   - Escribiendo un ritmo NO se está escuchando armonía. Se está
             *     contando. Y un acorde sostenido encima de cada golpe es
             *     justamente lo que impide oír dónde cae cada uno.
             *
             * Ahora suena la mano sobre las cuerdas: ruido filtrado, sin altura.
             * Los tres timbres son los tres gestos que la rejilla distingue —↓
             * lleno, ↑ fino, × seco— y el acento se oye porque es más fuerte.
             *
             * La CANCIÓN entera sigue sonando con sus acordes: ahí sí se quiere
             * oír la armonía. Esto es sólo el ▶ del editor.
             * --------------------------------------------------------------- */
            const previewPatronRef = useRef(null);

            /* Tercera vuelta de la 0.11: ya no es sólo percusión. Con ruido no
             * se oía si el golpe iba hacia abajo o hacia arriba, que es justo
             * lo que se está escribiendo. Ahora suena un acorde rasgueado
             * (el primero de la sección activa; si no hay, las cuerdas al
             * aire), con notas cortas para que el ritmo se siga contando. El
             * apagado (×) sigue siendo el chasquido. */
            const notasParaProbarRitmo = () => {
                const sec = seccionActivaDeLaCancion();
                const acorde = sec && sec.bars
                    .map(b => b.chordId && chordLibrary.find(c => c.id === b.chordId))
                    .find(Boolean);
                const notas = acorde ? chordVoicingToMidi(acorde) : [];
                return notas.length ? notas : [40, 45, 50, 55, 59, 64];
            };
            const tocarGolpe = (evento, cuando, notas, largo) => {
                const espera = (t) => Math.max(0, t - synthInstance.ctx.currentTime);
                if (evento.muted) { synthInstance.playPercussion("seco", espera(cuando), evento.gain); return; }
                const esPunteo = evento.pick !== null && evento.pick !== undefined;
                Song.strokeForEvent(notas, evento).forEach(n => {
                    synthInstance.playNote(n.midi, esPunteo ? Math.max(0.5, largo) : largo, espera(cuando + n.offset), n.gain);
                });
            };
            // Una casilla del compositor, al escribirla: se oye ese golpe solo.
            const probarGolpe = (celda) => {
                if (!celda) return;
                synthInstance.init();
                const notas = notasParaProbarRitmo();
                const ahora = synthInstance.ctx.currentTime + 0.02;
                Song.gridToEvents({ beats: 1, subdivision: 1, cells: [celda] }).forEach(ev => {
                    tocarGolpe({ ...ev, spread: (ev.spread || 0) / 1000, pick: typeof ev.pick === "number" ? ev.pick : null }, ahora, notas, 0.45);
                });
            };

            const previewRhythm = (patron) => {
                stopPreviewRhythm();
                stopSong(); stopExercise(); reanudarAudio();
                setPreviewNombre(patron.name || "");
                synthInstance.init();

                /* El tempo es el de la SECCIÓN activa si lo tiene propio. Antes
                 * era siempre `song.bpm`, así que un patrón se oía a un tempo en
                 * el editor y a otro distinto al reproducir la canción. */
                const bpm = (seccionActivaDeLaCancion() && seccionActivaDeLaCancion().bpm) || song.bpm;
                const duracionVuelta = Song.beatsToSeconds(patron.beats, bpm);

                /* Y es un BUCLE de verdad. El botón decía «Escuchar el patrón en
                 * bucle» y programaba dos pasadas: se paraba justo cuando
                 * empezabas a contarlo. Se reprograma una vuelta cada vez, con
                 * el reloj de Web Audio, que es el exacto. */
                const notas = notasParaProbarRitmo();
                const programarVuelta = (desde) => {
                    const eventos = Song.rhythmEventsForBar(patron.id, patron.beats, bpm, song.customRhythms);
                    eventos.forEach((evento, i) => {
                        // Cada golpe dura hasta el siguiente (y nunca más de
                        // 0,35 s): así se oye el barrido y el ritmo no se emborrona.
                        const siguiente = i + 1 < eventos.length ? eventos[i + 1].atSeconds : duracionVuelta + (eventos[0] ? eventos[0].atSeconds : 0);
                        const largo = Math.min(0.35, Math.max(0.12, siguiente - evento.atSeconds));
                        tocarGolpe(evento, desde + evento.atSeconds, notas, largo);
                    });
                };

                const est = { siguiente: synthInstance.ctx.currentTime + 0.1 };
                previewPatronRef.current = est;

                // Horizonte de un cuarto de segundo, como el de la canción:
                // programar por delante es lo que evita que se oigan huecos.
                const tick = () => {
                    if (previewPatronRef.current !== est) return;
                    while (est.siguiente < synthInstance.ctx.currentTime + 0.25) {
                        programarVuelta(est.siguiente);
                        est.siguiente += duracionVuelta;
                    }
                };

                tick();
                previewRef.current = setInterval(tick, 25);
                setPreviewSonando(true);
            };

            /* Cambiar el tempo con el preview sonando no hacía nada, porque todo
             * iba programado por delante contra el reloj de audio. Se relanza. */
            useEffect(() => {
                if (!previewSonando) return;
                const patron = (song.customRhythms || []).find(r => r.id === song.rhythmId)
                    || Song.RHYTHM_PATTERNS.find(r => r.id === song.rhythmId);
                if (patron) previewRhythm(patron);
                // eslint-disable-next-line
            }, [song.bpm]);

            /* --- REPRODUCIR UN EJERCICIO ----------------------------------
             * Nota a nota, a la velocidad elegida, en el orden del recorrido de
             * cada paso. Mismo planificador con horizonte que la canción: el
             * reloj de Web Audio es exacto y encadenar esperas acumula error.
             * -------------------------------------------------------------- */
            const exercisePlaybackRef = useRef({ activo: false, timer: null });

            const stopExercise = () => {
                const est = exercisePlaybackRef.current;
                est.activo = false;
                if (est.timer) { clearInterval(est.timer); est.timer = null; }
                setIsPlayingExercise(false);
                setPasoSonando(null);
            };

            useEffect(() => { if (appView !== "exercise") stopExercise(); }, [appView]);
            useEffect(() => () => stopExercise(), []);

            const playExercise = async () => {
                if (exercisePlaybackRef.current.activo || exercisePlaybackRef.current.preparando) return;
                stopPreviewRhythm(); stopSong(); reanudarAudio();
                exercisePlaybackRef.current.preparando = true;
                await synthInstance.esperarMuestras(synthInstance.juegoActivo());
                exercisePlaybackRef.current.preparando = false;

                const porNota = Song.noteSeconds(exercise.bpm, exercise.subdivision);
                const eventos = [];
                let t = 0;

                exercise.pasos.forEach(paso => {
                    const instrumento = getInstrument(paso.instrument);
                    const afinacion = paso.tuningMidi && paso.tuningMidi.length === instrumento.strings
                        ? paso.tuningMidi
                        : Array.from({ length: instrumento.strings }, (_, i) =>
                            window.KharoTheory.getStringBaseMIDI(paso.tuning, i, paso.instrument));

                    for (let v = 0; v < Math.max(1, paso.repeticiones || 1); v++) {
                        paso.path.forEach(pos => {
                            const abs = pos.f === 0 ? 0 : paso.startingFret + pos.f - 1;
                            eventos.push({ at: t, midi: afinacion[pos.s] + abs, pasoId: paso.id });
                            t += porNota;
                        });
                    }
                });

                if (eventos.length === 0) {
                    showToast("Este ejercicio todavía no tiene pasos");
                    return;
                }

                synthInstance.init();
                const ctx = synthInstance.ctx;
                const est = exercisePlaybackRef.current;
                est.activo = true;
                est.siguiente = 0;
                est.pasoActual = null;
                est.inicio = ctx.currentTime + 0.12;
                const duracionTotal = t;

                setIsPlayingExercise(true);
                const HORIZONTE = 0.25;

                const tick = () => {
                    if (!est.activo) return;
                    const ahora = ctx.currentTime;

                    while (est.siguiente < eventos.length) {
                        const ev = eventos[est.siguiente];
                        const cuando = est.inicio + ev.at;
                        if (cuando > ahora + HORIZONTE) break;
                        // Notas cortas y encadenadas: un ejercicio a semicorcheas
                        // con notas de un segundo sería una nube.
                        synthInstance.playNote(ev.midi, Math.max(0.25, porNota * 1.6), Math.max(0, cuando - ahora));
                        est.siguiente++;
                    }

                    const transcurrido = ahora - est.inicio;
                    const enCurso = eventos.find(e => transcurrido >= e.at && transcurrido < e.at + porNota);
                    const id = enCurso ? enCurso.pasoId : null;
                    if (id !== est.pasoActual) { est.pasoActual = id; setPasoSonando(id); }

                    if (transcurrido >= duracionTotal) {
                        if (exercise.loop) { est.inicio += duracionTotal; est.siguiente = 0; }
                        else stopExercise();
                    }
                };

                est.timer = setInterval(tick, 25);
                tick();
            };

            /* --- EL GESTOR ---------------------------------------------------
             *
             * «Nueva» era DESTRUCTIVA: reemplazaba lo que hubiera, con un aviso
             * de que no había vuelta atrás. Y sólo avisaba si había compases o
             * letra, así que cambiar tonalidad, tempo y título y pulsar Nueva
             * borraba todo eso sin preguntar.
             *
             * Ahora crear es crear. Lo que borra lo dice, y lo dice antes.
             * ---------------------------------------------------------------- */

            /* Mandar un acorde a una canción y sección concretas. Con una sola
             * canción, «Añadir» a la sección activa era todo lo que hacía falta.
             * Con varias hay que poder decir a cuál va, y el momento de decirlo
             * es cuando lo mandas: es cuando se sabe. */
            const mandarAcordeA = (chord, idCancion, idSeccion) => {
                const anadir = (s) => ({
                    ...s,
                    sections: s.sections.map(sec => sec.id === idSeccion
                        ? { ...sec, bars: [...sec.bars, { chordId: chord.id, beats: Song.beatsPerBar(s.timeSignature) }] }
                        : sec)
                });

                if (idCancion === song.id) {
                    setSong(prev => anadir(prev));
                } else {
                    setSongs(prev => {
                        const lista = fundirEnLista(prev, song).map(s => s.id === idCancion ? anadir(s) : s);
                        Song.saveSongs(lista);
                        return lista;
                    });
                }

                const destino = fundirEnLista(songs, song).find(s => s.id === idCancion);
                const sec = destino && destino.sections.find(x => x.id === idSeccion);
                showToast(`«${chord.name}» → ${destino ? destino.title : "canción"}${sec ? " › " + sec.name : ""}`);
            };

            const abrirCancion = (id) => {
                const lista = fundirEnLista(songs, song);
                const destino = lista.find(x => x.id === id);
                if (!destino || destino.id === song.id) return;
                setSongs(lista);
                setSong(destino);
                setActiveSectionId(destino.sections.length ? destino.sections[0].id : null);
                stopSong();
                showToast(`«${destino.title}» abierta`);
            };

            const nuevaCancion = () => {
                const nueva = Song.createSong();
                setSongs(prev => [...fundirEnLista(prev, song), nueva]);
                setSong(nueva);
                setActiveSectionId(nueva.sections[0].id);
                stopSong();
                showToast("Canción nueva");
            };

            const duplicarCancion = (id) => {
                const lista = fundirEnLista(songs, song);
                const original = lista.find(x => x.id === id);
                if (!original) return;
                /* Copia profunda por JSON: una canción es datos puros —sin
                 * funciones ni fechas— y una copia superficial dejaría las
                 * secciones compartidas entre las dos, así que editar una
                 * cambiaría la otra. */
                const copia = Song.normalizeSong(JSON.parse(JSON.stringify(original)));
                copia.id = `song-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
                copia.title = `${original.title} (copia)`;
                setSongs([...lista, copia]);
                setSong(copia);
                setActiveSectionId(copia.sections.length ? copia.sections[0].id : null);
                showToast(`«${copia.title}» creada`);
            };

            const borrarCancion = (id) => {
                const lista = fundirEnLista(songs, song);
                const victima = lista.find(x => x.id === id);
                if (!victima) return;
                // 0.2: sin confirm(). Se borra y el aviso trae Deshacer, que
                // devuelve la lista entera y lo que estaba abierto.
                const antesSong = song;
                const antesSeccion = activeSectionId;

                const quedan = lista.filter(x => x.id !== id);
                // Nunca cero canciones: sin ninguna, el editor no tendría qué
                // pintar y habría que inventarse una al vuelo en mitad del render.
                const finales = quedan.length ? quedan : [Song.createSong()];
                setSongs(finales);
                Song.saveSongs(finales);
                if (id === song.id) {
                    setSong(finales[0]);
                    setActiveSectionId(finales[0].sections.length ? finales[0].sections[0].id : null);
                    stopSong();
                }
                showToast(`«${victima.title}» borrada`, {
                    texto: "Deshacer",
                    alPulsar: () => {
                        setSongs(lista);
                        Song.saveSongs(lista);
                        setSong(antesSong);
                        setActiveSectionId(antesSeccion);
                    }
                });
            };

            const borrarTodasLasCanciones = () => {
                const lista = fundirEnLista(songs, song);
                setBorradoPendiente({
                    titulo: lista.length === 1 ? "¿Borrar tu única canción?" : `¿Borrar las ${lista.length} canciones?`,
                    pierde: `${lista.length} ${lista.length === 1 ? "canción" : "canciones"}, con sus secciones y su letra. No se puede deshacer.`,
                    conserva: "Los acordes de la biblioteca. Si quieres guardar alguna canción, cancela y usa «Guardar copia de seguridad» en su menú ⋯.",
                    textoBorrar: "Borrar todas",
                    hacer: () => {
                        const nueva = Song.createSong();
                        setSongs([nueva]);
                        Song.saveSongs([nueva]);
                        setSong(nueva);
                        setActiveSectionId(nueva.sections[0].id);
                        stopSong();
                        showToast("Canciones borradas");
                    }
                });
            };

            const abrirEjercicio = (id) => {
                const lista = fundirEnLista(exercises, exercise);
                const destino = lista.find(x => x.id === id);
                if (!destino || destino.id === exercise.id) return;
                setExercises(lista);
                setExercise(destino);
                stopExercise();
                showToast(`«${destino.title}» abierto`);
            };

            const nuevoEjercicio = () => {
                const nuevo = Song.createExercise();
                setExercises(prev => [...fundirEnLista(prev, exercise), nuevo]);
                setExercise(nuevo);
                stopExercise();
                showToast("Ejercicio nuevo");
            };

            const duplicarEjercicio = (id) => {
                const lista = fundirEnLista(exercises, exercise);
                const original = lista.find(x => x.id === id);
                if (!original) return;
                const copia = normalizarEjercicio(JSON.parse(JSON.stringify(original)));
                copia.id = `ex-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
                copia.title = `${original.title} (copia)`;
                setExercises([...lista, copia]);
                setExercise(copia);
                showToast(`«${copia.title}» creado`);
            };

            const borrarEjercicio = (id) => {
                const lista = fundirEnLista(exercises, exercise);
                const victima = lista.find(x => x.id === id);
                if (!victima) return;
                const antesEjercicio = exercise;

                const quedan = lista.filter(x => x.id !== id);
                const finales = quedan.length ? quedan : [Song.createExercise()];
                setExercises(finales);
                Song.saveExercises(finales);
                if (id === exercise.id) {
                    setExercise(finales[0]);
                    stopExercise();
                }
                showToast(`«${victima.title}» borrado`, {
                    texto: "Deshacer",
                    alPulsar: () => {
                        setExercises(lista);
                        Song.saveExercises(lista);
                        setExercise(antesEjercicio);
                    }
                });
            };

            const borrarTodosLosEjercicios = () => {
                const lista = fundirEnLista(exercises, exercise);
                const pasos = lista.reduce((n, e) => n + (e.pasos || []).length, 0);
                setBorradoPendiente({
                    titulo: lista.length === 1 ? "¿Borrar tu único ejercicio?" : `¿Borrar los ${lista.length} ejercicios?`,
                    pierde: `${lista.length} ${lista.length === 1 ? "ejercicio" : "ejercicios"} con ${pasos} ${pasos === 1 ? "paso" : "pasos"} en total. No se puede deshacer.`,
                    conserva: "Lo que tengas en el mástil. Si quieres guardar alguno, cancela y usa «Guardar copia de seguridad» en su menú ⋯.",
                    textoBorrar: "Borrar todos",
                    hacer: () => {
                        const nuevo = Song.createExercise();
                        setExercises([nuevo]);
                        Song.saveExercises([nuevo]);
                        setExercise(nuevo);
                        stopExercise();
                        showToast("Ejercicios borrados");
                    }
                });
            };

            const descargarJSON = (paquete, nombre) => {
                const blob = new Blob([JSON.stringify(paquete, null, 2)], { type: "application/json" });
                const url = URL.createObjectURL(blob);
                const a = document.createElement("a");
                a.download = `${nombre}_kharo.json`;
                a.href = url;
                a.click();
                setTimeout(() => URL.revokeObjectURL(url), 1000);
                showToast("Copia de seguridad descargada");
            };
            /* --- 0.3: LA BIBLIOTECA: las piezas y lo que se les hace -------- */
            const itemsBiblioteca = () => {
                const canciones = fundirEnLista(songs, song);
                const ejercicios = fundirEnLista(exercises, exercise);
                const porId = {};
                chordLibrary.forEach(c => { porId[c.id] = c; });
                const usos = {};
                canciones.forEach(c => {
                    const veces = {};
                    c.sections.forEach(sec => sec.bars.forEach(b => { veces[b.chordId] = (veces[b.chordId] || 0) + 1; }));
                    Object.keys(veces).forEach(id => { (usos[id] = usos[id] || []).push({ id: c.id, title: c.title, veces: veces[id] }); });
                });
                const base = (tipo, id, titulo, resumen, datos, abierto, extra) => {
                    const m = metaBib[id] || {};
                    return {
                        tipo, id, titulo: titulo || "", resumen, datos,
                        fijado: !!m.fijado,
                        etiquetas: Array.isArray(m.etiquetas) ? m.etiquetas : [],
                        fecha: m.modificado || fechaDeId(id),
                        visto: m.abierto || 0,
                        abierto,
                        ...(extra || {})
                    };
                };
                const lista = [];
                (CANCION_VISIBLE ? canciones : []).forEach(c => {
                    const usados = [];
                    c.sections.forEach(sec => sec.bars.forEach(b => { const ch = porId[b.chordId]; if (ch && !usados.includes(ch.name)) usados.push(ch.name); }));
                    const compases = c.sections.reduce((n, sec) => n + sec.bars.length, 0);
                    lista.push(base("cancion", c.id, c.title, [
                        c.key || "Sin tonalidad",
                        `${c.sections.length} ${c.sections.length === 1 ? "sección" : "secciones"}`,
                        compases ? Song.formatDuration(Song.songSeconds(c)) : null
                    ].filter(Boolean).join(" · "), c, c.id === song.id, { acordesUsados: usados }));
                });
                ejercicios.forEach(e => lista.push(base("ejercicio", e.id, e.title,
                    `${e.pasos.length} ${e.pasos.length === 1 ? "paso" : "pasos"} · ${e.bpm} bpm · ${Song.formatDuration(Song.exerciseSeconds(e))}`, e, e.id === exercise.id)));
                chordLibrary.forEach(c => {
                    const u = usos[c.id] || [];
                    lista.push(base("acorde", c.id, c.name,
                        [getInstrument(c.instrument).name, u.length ? `en ${u.length} ${u.length === 1 ? "canción" : "canciones"}` : "sin usar todavía"].join(" · "),
                        c, false, { usadoEn: u }));
                });
                return lista;
            };

            const abrirDesdeBiblioteca = (item) => {
                if (item.tipo === "cancion") { if (!CANCION_VISIBLE) return; abrirCancion(item.id); setAppView("song"); }
                else if (item.tipo === "ejercicio") { abrirEjercicio(item.id); setAppView("exercise"); }
                else if (item.tipo === "acorde") {
                    // Un acorde se abre en el mástil, como se dibujó.
                    const c = chordLibrary.find(x => x.id === item.id);
                    if (c) loadPreset({ ...c, barres: c.barres || [], stringStates: c.stringStates || [] });
                }
                setOpenPanel(null);
            };

            const nuevoDesdeBiblioteca = (tipo) => {
                if (tipo === "cancion") { if (!CANCION_VISIBLE) return; nuevaCancion(); setAppView("song"); }
                else if (tipo === "ejercicio") { nuevoEjercicio(); setAppView("exercise"); }
                else selectMode("chord");
                setOpenPanel(null);
            };

            const renombrarDesdeBiblioteca = (item, nombre) => {
                const cambiarEn = (lista, setLista, abierta, setAbierta, guardar, campo) => {
                    const nueva = fundirEnLista(lista, abierta).map(x => x.id === item.id ? { ...x, [campo]: nombre } : x);
                    setLista(nueva);
                    guardar(nueva);
                    if (abierta.id === item.id) setAbierta(prev => ({ ...prev, [campo]: nombre }));
                };
                if (item.tipo === "cancion") cambiarEn(songs, setSongs, song, setSong, Song.saveSongs, "title");
                else if (item.tipo === "ejercicio") cambiarEn(exercises, setExercises, exercise, setExercise, Song.saveExercises, "title");
                else renameChordInLibrary(item.id, nombre);
                tocarMeta(item.id, { modificado: Date.now() });
                showToast(`Ahora se llama «${nombre}»`);
            };

            const duplicarDesdeBiblioteca = (item) => {
                if (item.tipo === "cancion") duplicarCancion(item.id);
                else if (item.tipo === "ejercicio") duplicarEjercicio(item.id);
                else {
                    const c = chordLibrary.find(x => x.id === item.id);
                    if (!c) return;
                    const copia = { ...JSON.parse(JSON.stringify(c)), id: Song.newId("ch"), name: `${c.name} (copia)` };
                    setChordLibrary(prev => [...prev, copia]);
                    showToast(`«${copia.name}» creado`);
                }
            };

            const borrarDesdeBiblioteca = (item) => {
                if (item.tipo === "cancion") borrarCancion(item.id);
                else if (item.tipo === "ejercicio") borrarEjercicio(item.id);
                else removeChordFromLibrary(item.id);
            };

            /* Borrar varias de una vez, con UN deshacer que lo devuelve todo. */
            const borrarVariosDesdeBiblioteca = (items) => {
                const ids = (tipo) => new Set(items.filter(i => i.tipo === tipo).map(i => i.id));
                const idsC = ids("cancion"), idsE = ids("ejercicio"), idsA = ids("acorde");
                const antes = {
                    canciones: fundirEnLista(songs, song), song, seccion: activeSectionId,
                    ejercicios: fundirEnLista(exercises, exercise), exercise,
                    acordes: chordLibrary
                };
                const limpiarAcordes = (c) => idsA.size === 0 ? c : ({
                    ...c,
                    harmony: Object.fromEntries(Object.entries(c.harmony || {}).filter(([k]) => !idsA.has(k))),
                    sections: c.sections.map(sec => ({ ...sec, bars: sec.bars.filter(b => !idsA.has(b.chordId)) }))
                });
                let canciones = antes.canciones.filter(c => !idsC.has(c.id)).map(limpiarAcordes);
                if (!canciones.length) canciones = [Song.createSong()];
                let ejercicios = antes.ejercicios.filter(e => !idsE.has(e.id));
                if (!ejercicios.length) ejercicios = [Song.createExercise()];
                const acordes = chordLibrary.filter(c => !idsA.has(c.id));

                setSongs(canciones); Song.saveSongs(canciones);
                setSong(canciones.find(c => c.id === song.id) || canciones[0]);
                setExercises(ejercicios); Song.saveExercises(ejercicios);
                setExercise(ejercicios.find(e => e.id === exercise.id) || ejercicios[0]);
                setChordLibrary(acordes); Song.saveChordLibrary(acordes);
                stopSong(); stopExercise();

                showToast(`${items.length} ${items.length === 1 ? "pieza borrada" : "piezas borradas"}`, {
                    texto: "Deshacer",
                    alPulsar: () => {
                        setSongs(antes.canciones); Song.saveSongs(antes.canciones); setSong(antes.song); setActiveSectionId(antes.seccion);
                        setExercises(antes.ejercicios); Song.saveExercises(antes.ejercicios); setExercise(antes.exercise);
                        setChordLibrary(antes.acordes); Song.saveChordLibrary(antes.acordes);
                    }
                });
            };

            const fijarDesdeBiblioteca = (items, fijar) => {
                setMetaBib(prev => {
                    const nuevo = { ...prev };
                    items.forEach(i => { nuevo[i.id] = { ...(nuevo[i.id] || {}), fijado: fijar }; });
                    guardarMetaBiblioteca(nuevo);
                    return nuevo;
                });
                showToast(items.length === 1
                    ? (fijar ? `«${items[0].titulo}» fijada arriba` : `«${items[0].titulo}» ya no está fijada`)
                    : (fijar ? `${items.length} piezas fijadas` : `${items.length} piezas desfijadas`));
            };

            const etiquetarDesdeBiblioteca = (items, cambio) => {
                setMetaBib(prev => {
                    const nuevo = { ...prev };
                    items.forEach(i => {
                        const actual = (nuevo[i.id] && nuevo[i.id].etiquetas) || [];
                        nuevo[i.id] = { ...(nuevo[i.id] || {}), etiquetas: cambio(actual.slice()) };
                    });
                    guardarMetaBiblioteca(nuevo);
                    return nuevo;
                });
            };

            const copiaDesdeBiblioteca = (item) => {
                if (item.tipo === "cancion") {
                    const c = item.datos;
                    const usados = {};
                    c.sections.forEach(sec => sec.bars.forEach(b => { usados[b.chordId] = true; }));
                    descargarJSON({ kharo: "cancion", version: Song.SONG_FORMAT_VERSION, song: c, chords: chordLibrary.filter(x => usados[x.id]) }, c.title || "cancion");
                } else if (item.tipo === "ejercicio") {
                    descargarJSON({ kharo: "ejercicio", version: 1, exercise: item.datos }, item.datos.title || "ejercicio");
                }
            };

            /* Imprimir o pasar a PDF lo elegido: se monta en la imprenta y,
             * cuando está pintado, se recogen sus páginas. */
            const imprimirDesdeBiblioteca = (items, modo) => {
                if (!items.length) return;
                setImprenta({ items, modo, id: Date.now() });
                showToast(modo === "pdf" ? "Preparando el PDF…" : "Preparando la impresión…");
            };
            const imprentaLista = (raiz) => {
                const trabajo = imprenta;
                if (!trabajo || !raiz) return;
                const paginas = paginasDeLaHoja(raiz);
                if (!paginas.length) { setImprenta(null); showToast("No hay nada que imprimir"); return; }
                const nombre = trabajo.items.length === 1 ? limpiarNombre(trabajo.items[0].titulo, "kharo") : "biblioteca";
                if (trabajo.modo === "pdf") {
                    exportSheetPDF(paginas, nombre).then(() => setImprenta(null));
                } else {
                    document.documentElement.classList.add("k3-imprimiendo");
                    const fin = () => {
                        document.documentElement.classList.remove("k3-imprimiendo");
                        window.removeEventListener("afterprint", fin);
                        setImprenta(null);
                    };
                    window.addEventListener("afterprint", fin);
                    setTimeout(() => { window.print(); }, 50);
                }
            };

            /* Vaciar la biblioteca de acordes. Es aparte de las canciones a
             * propósito: la biblioteca es de TODAS, y borrarla de refilón al
             * borrar una canción sería la peor sorpresa posible. */
            const borrarTodosLosAcordes = () => {
                if (chordLibrary.length === 0) { showToast("La biblioteca ya está vacía"); return; }
                const canciones = fundirEnLista(songs, song);
                const compases = canciones.reduce((n, c) => n + c.sections.reduce((m, sec) => m + sec.bars.length, 0), 0);
                const afectadas = canciones.filter(c => c.sections.some(sec => sec.bars.length > 0)).length;
                setBorradoPendiente({
                    titulo: chordLibrary.length === 1 ? "¿Vaciar la biblioteca?" : `¿Vaciar la biblioteca de ${chordLibrary.length} acordes?`,
                    pierde: compases > 0
                        ? `${chordLibrary.length === 1 ? "El acorde" : `Los ${chordLibrary.length} acordes`} y ${compases === 1 ? "el compás que lo usa" : `los ${compases} compases que los usan`} en ${afectadas} ${afectadas === 1 ? "canción" : "canciones"}. No se puede deshacer.`
                        : `Los ${chordLibrary.length} acordes. No se puede deshacer.`,
                    conserva: "Las canciones, con sus secciones y su letra; sólo se quedan sin compases.",
                    textoBorrar: "Vaciar biblioteca",
                    hacer: () => {

                setChordLibrary([]);
                Song.saveChordLibrary([]);
                const limpiar = (s) => ({
                    ...s,
                    harmony: {},
                    sections: s.sections.map(sec => ({ ...sec, bars: [] }))
                });
                setSongs(prev => {
                    const lista = fundirEnLista(prev, song).map(limpiar);
                    Song.saveSongs(lista);
                    return lista;
                });
                setSong(prev => limpiar(prev));
                showToast("Biblioteca de acordes vaciada");

                    }
                });
            };


            /* --- COPIA DE SEGURIDAD EN JSON -------------------------------
             * localStorage se borra solo: al limpiar el navegador, en ventana
             * privada, o cambiando de ordenador. Esto es lo que hace que el
             * trabajo no dependa de él.
             * -------------------------------------------------------------- */
            /* --- EXPORTAR LA HOJA -----------------------------------------
             *
             * Se serializan los MISMOS nodos que se ven en la vista previa,
             * igual que hace el diagrama del mástil: lo que ves es lo que se
             * descarga, sin un segundo camino de dibujo que se pueda
             * desincronizar.
             * -------------------------------------------------------------- */
            /* 0.3: con `raiz`, las páginas de ESE contenedor (la imprenta de la
             * Biblioteca); sin ella, las de la vista, sin contar la imprenta. */
            const paginasDeLaHoja = (raiz) => raiz
                ? Array.from(raiz.querySelectorAll('[data-song-sheet="1"]'))
                : Array.from(document.querySelectorAll('[data-song-sheet="1"]')).filter(n => !n.closest(".k3-imprenta"));

            // Varias descargas seguidas: algunos navegadores descartan las que
            // llegan de golpe, así que van espaciadas.
            const descargarEnFila = (archivos) => {
                archivos.forEach((archivo, i) => {
                    setTimeout(() => {
                        const a = document.createElement("a");
                        a.download = archivo.nombre;
                        a.href = archivo.url;
                        a.click();
                        if (archivo.revocar) setTimeout(() => URL.revokeObjectURL(archivo.url), 1000);
                    }, i * 350);
                });
            };

            // El nombre del archivo sale de lo que se está exportando: en
            // Ejercicios, la ficha no debería descargarse con el título de una
            // canción que no tiene nada que ver.
            const limpiarNombre = (titulo, porDefecto) =>
                (titulo || porDefecto).replace(/[^\wáéíóúñÁÉÍÓÚÑ -]/g, "").trim() || porDefecto;
            const nombreBase = () => {
                const titulo = appView === "exercise" ? exercise.title : song.title;
                const porDefecto = appView === "exercise" ? "ejercicio" : "cancion";
                return limpiarNombre(titulo, porDefecto);
            };

            const svgDeLaPagina = (nodo) => {
                const clon = nodo.cloneNode(true);
                clon.setAttribute("xmlns", "http://www.w3.org/2000/svg");
                clon.setAttribute("xmlns:xlink", "http://www.w3.org/1999/xlink");
                clon.setAttribute("version", "1.1");
                // La clase de la vista previa no pinta nada dentro del archivo.
                clon.removeAttribute("class");
                // 0.3: el cursor y los avisos del editor son de la pantalla.
                clon.querySelectorAll("[data-no-exportar]").forEach(n => n.remove());
                return '<?xml version="1.0" encoding="UTF-8"?>\n' + new XMLSerializer().serializeToString(clon);
            };

            const exportSheetSVG = (paginas) => {
                const total = paginas.length;
                descargarEnFila(paginas.map((nodo, i) => {
                    const blob = new Blob([svgDeLaPagina(nodo)], { type: "image/svg+xml;charset=utf-8" });
                    return {
                        nombre: total > 1
                            ? `${nombreBase()}_kharo_p${i + 1}.svg`
                            : `${nombreBase()}_kharo.svg`,
                        url: URL.createObjectURL(blob),
                        revocar: true
                    };
                }));
                showToast(total > 1 ? `${total} páginas SVG descargadas` : "SVG descargado");
            };

            // Cada página a canvas. `escala` 3 es la misma que usa el diagrama.
            const paginaAImagen = (nodo, escala) => new Promise((resolve, reject) => {
                const svgData = svgDeLaPagina(nodo);
                const ancho = parseFloat(nodo.getAttribute("width"));
                const alto = parseFloat(nodo.getAttribute("height"));

                const canvas = document.createElement("canvas");
                canvas.width = ancho * escala;
                canvas.height = alto * escala;
                const ctx = canvas.getContext("2d");

                const blob = new Blob([svgData], { type: "image/svg+xml;charset=utf-8" });
                const url = URL.createObjectURL(blob);
                const img = new Image();

                img.onload = () => {
                    // El papel se pinta antes: si el SVG tuviera zonas
                    // transparentes, en un PNG saldrían negras al imprimir.
                    ctx.fillStyle = "#ffffff";
                    ctx.fillRect(0, 0, canvas.width, canvas.height);
                    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
                    URL.revokeObjectURL(url);
                    resolve(canvas);
                };
                img.onerror = () => { URL.revokeObjectURL(url); reject(new Error("no se pudo dibujar la página")); };
                img.src = url;
            });

            const exportSheetPNG = async (paginas) => {
                try {
                    const canvases = await Promise.all(paginas.map(n => paginaAImagen(n, 3)));
                    const total = canvases.length;
                    descargarEnFila(canvases.map((canvas, i) => ({
                        nombre: total > 1
                            ? `${nombreBase()}_kharo_p${i + 1}.png`
                            : `${nombreBase()}_kharo.png`,
                        url: canvas.toDataURL("image/png")
                    })));
                    showToast(total > 1 ? `${total} páginas PNG descargadas` : "PNG descargado");
                } catch (e) {
                    showToast("No se pudo generar el PNG");
                }
            };

            const exportSheetPDF = async (paginas, nombre) => {
                // jsPDF va en vendor/ como todo lo demás. Si no está, el botón
                // avisa en vez de fallar en silencio: la app sigue funcionando
                // sin internet, que es la promesa del proyecto.
                const jspdf = window.jspdf;
                if (!jspdf || !jspdf.jsPDF) {
                    showToast("Falta vendor/jspdf.umd.min.js — usa PNG o SVG, o imprime desde el navegador");
                    return;
                }

                try {
                    const canvases = await Promise.all(paginas.map(n => paginaAImagen(n, 2.5)));
                    const doc = new jspdf.jsPDF({ orientation: "portrait", unit: "mm", format: "a4" });

                    canvases.forEach((canvas, i) => {
                        if (i > 0) doc.addPage();
                        doc.addImage(canvas.toDataURL("image/jpeg", 0.92), "JPEG", 0, 0, 210, 297);
                    });

                    doc.save(`${nombre || nombreBase()}_kharo.pdf`);
                    showToast(`PDF de ${canvases.length} ${canvases.length === 1 ? "página" : "páginas"} descargado`);
                } catch (e) {
                    showToast("No se pudo generar el PDF");
                }
            };

            const exportSong = (formato) => {
                if (formato === "json") { exportSongJSON(); return; }

                const paginas = paginasDeLaHoja();
                if (paginas.length === 0) {
                    showToast("La hoja todavía está vacía");
                    return;
                }

                if (formato === "svg") exportSheetSVG(paginas);
                else if (formato === "png") exportSheetPNG(paginas);
                else if (formato === "pdf") exportSheetPDF(paginas);
            };

            const exportSongJSON = () => {
                /* La canción sola no basta: sus compases apuntan a acordes por
                 * id, y esos ids sólo significan algo en ESTE navegador. Sin
                 * los acordes dentro, el archivo abierto en otro sitio sería
                 * una lista de compases vacíos. Van los que usa, no toda la
                 * biblioteca. */
                const usados = {};
                song.sections.forEach(s => s.bars.forEach(b => { usados[b.chordId] = true; }));
                const paquete = {
                    kharo: "cancion",
                    version: Song.SONG_FORMAT_VERSION,
                    song,
                    chords: chordLibrary.filter(c => usados[c.id])
                };

                const blob = new Blob([JSON.stringify(paquete, null, 2)], { type: "application/json" });
                const url = URL.createObjectURL(blob);
                const a = document.createElement("a");
                a.download = `${song.title || "cancion"}_kharo.json`;
                a.href = url;
                a.click();
                URL.revokeObjectURL(url);
                showToast("Copia de seguridad descargada");
            };

            /* --- 0.2: COPIA DE SEGURIDAD DE UN EJERCICIO ---------------------
             * No existía, aunque el aviso de «Borrar todo» pedía descargarlos
             * antes. Un ejercicio lleva dentro sus digitaciones (cada paso es
             * una foto completa del mástil), así que no necesita nada más. */
            const exportExerciseJSON = () => {
                const paquete = { kharo: "ejercicio", version: 1, exercise };
                const blob = new Blob([JSON.stringify(paquete, null, 2)], { type: "application/json" });
                const url = URL.createObjectURL(blob);
                const a = document.createElement("a");
                a.download = `${exercise.title || "ejercicio"}_kharo.json`;
                a.href = url;
                a.click();
                URL.revokeObjectURL(url);
                showToast("Copia de seguridad descargada");
            };

            const importExerciseJSON = () => {
                const input = document.createElement("input");
                input.type = "file";
                input.accept = "application/json,.json";
                input.onchange = () => {
                    const archivo = input.files && input.files[0];
                    if (!archivo) return;
                    const lector = new FileReader();
                    lector.onload = () => {
                        try {
                            const bruto = JSON.parse(lector.result);
                            const cargado = normalizarEjercicio(bruto.exercise || bruto);
                            setExercise(cargado);
                            showToast(`«${cargado.title}» cargado`);
                        } catch (e) {
                            showToast("No pudimos leer ese archivo: no es un ejercicio de Kharo");
                        }
                    };
                    lector.readAsText(archivo);
                };
                input.click();
            };

            const importSongJSON = () => {
                const input = document.createElement("input");
                input.type = "file";
                input.accept = "application/json,.json";
                input.onchange = () => {
                    const archivo = input.files && input.files[0];
                    if (!archivo) return;

                    const lector = new FileReader();
                    lector.onload = () => {
                        try {
                            // Lo que llega de fuera puede venir de otra versión
                            // o estar roto: se normaliza contra el modelo actual
                            // en vez de confiar en el archivo. Se acepta tanto
                            // el paquete con acordes como una canción suelta.
                            const bruto = JSON.parse(lector.result);
                            const cargada = Song.normalizeSong(bruto.song || bruto);
                            const acordes = Array.isArray(bruto.chords) ? bruto.chords : [];

                            // Los acordes que ya estén (mismo id) no se
                            // duplican: importar dos veces la misma canción no
                            // debe llenar la biblioteca de copias.
                            setChordLibrary(prev => {
                                const conocidos = {};
                                prev.forEach(c => { conocidos[c.id] = true; });
                                return [...prev, ...acordes.filter(c => c && c.id && !conocidos[c.id])];
                            });

                            setSong(cargada);
                            setActiveSectionId(cargada.sections[0].id);
                            showToast(`«${cargada.title}» cargada`);
                        } catch (e) {
                            showToast("No pudimos leer ese archivo: no es una canción de Kharo");
                        }
                    };
                    lector.readAsText(archivo);
                };
                input.click();
            };

            // --- EVENTOS DE INTERACCIÓN AUDIBLE ---
            const playSingleNoteAudio = (stringIndex, fretNum) => {
                synthInstance.init();
                const baseMidi = stringBaseMIDI(stringIndex);

                // En modo acorde el diagrama es una FORMA que se desplaza entera
                // con la ventana, así que una cuerda al aire (fretNum 0) es la
                // cejuela de la forma y sube con ella. En escalas y arpegios el
                // diagrama es un MAPA del mástil: al aire es al aire.
                const esCuerdaAlAireDeUnMapa = fretNum === 0 && appMode !== "chord";
                const absMidi = esCuerdaAlAireDeUnMapa
                    ? baseMidi
                    : fretToMidi(baseMidi, startingFret, fretNum);

                synthInstance.playNote(absMidi);

                // Disparar destello visual
                lanzarOnda(stringIndex, fretNum);
            };

            // --- NUEVA LÓGICA DE RATÓN / GESTO ARRASTRAR PARA CEJILLAS ---
            const handleMouseDown = (sIdx, fretNum) => {
                if (!modoEditable) return;
                setDragStart({ s: sIdx, f: fretNum });
                setDragCurrent({ s: sIdx, f: fretNum });
            };

            const handleMouseEnter = (sIdx, fretNum) => {
                if (!modoEditable || !dragStart) return;
                if (dragStart.f === fretNum) {
                    setDragCurrent({ s: sIdx, f: fretNum });
                }
            };

            const handleMouseUp = () => {
                if (!modoEditable || !dragStart || !dragCurrent) return;

                const sIdx = dragStart.s;
                const fretNum = dragStart.f;

                if (dragStart.s === dragCurrent.s) {
                    // MEJORA: Detectar si se hizo click sobre una cejilla existente en este traste y rango de cuerdas para eliminarla
                    const barreIdx = barres.findIndex(b => b.fret === fretNum && sIdx >= b.fromString && sIdx <= b.toString);
                    if (barreIdx > -1) {
                        removeBarre(barreIdx);
                        setDragStart(null);
                        setDragCurrent(null);
                        return;
                    }

                    // Contra el mástil ACTIVO, no contra `dots` a secas: en Libre
                    // eso preguntaba por las notas del acorde, así que una casilla
                    // ocupada allí se comía el clic aquí.
                    const existingIndex = dotsActivos.findIndex(d => d.s === sIdx && d.f === fretNum);
                    if (existingIndex > -1) {
                        setDotsActivos(prev => prev.filter(d => !(d.s === sIdx && d.f === fretNum)));
                        if (appMode === "free") {
                            setPathManual(prev => prev ? prev.filter(p => !(p.s === sIdx && p.f === fretNum)) : prev);
                        }
                    } else {
                        /* UNA NOTA POR CUERDA, PERO SÓLO EN ACORDES.
                         *
                         * Un acorde es lo que puede sonar a la vez, y un dedo
                         * por cuerda es todo lo que hay: colocar la segunda
                         * cancela la primera. En Libre esa regla no vale — se
                         * está escribiendo un recorrido, no una posición de la
                         * mano, y tres notas en la misma cuerda es exactamente
                         * lo que se practica. */
                        setDotsActivos(prev => {
                            const limpios = appMode === "chord" ? prev.filter(d => d.s !== sIdx) : prev;
                            return [...limpios, { s: sIdx, f: fretNum, finger: "" }];
                        });

                        /* En Libre, poner una nota la mete YA en el recorrido.
                         * Separarlo en dos gestos —ponerla y luego volver a
                         * tocarla para ordenarla— es pedir el doble de toques
                         * para lo que casi siempre se hace en un orden: el de
                         * ponerlas. Reordenar sigue estando: se arrastra de una
                         * a otra, o se quita desde el menú de la flecha. */
                        if (appMode === "free") {
                            setPathManual(prev => [...(prev || []), { s: sIdx, f: fretNum }]);
                        }

                        // Conmutamos el estado al aire
                        const updatedStates = [...stringStatesActivos];
                        updatedStates[sIdx] = "none";
                        setStringStatesActivos(updatedStates);

                        playSingleNoteAudio(sIdx, fretNum);
                    }
                } else if (appMode === "chord") {
                    /* SÓLO en Acordes. Libre no dibuja cejillas, así que el
                     * arrastre entre cuerdas no dejaba rastro donde ocurría y
                     * escribía en `barres`, que es del acorde de al lado: se
                     * salía de Libre y el C se había convertido en C6.
                     *
                     * En Libre el gesto no hace nada. Trazar flechas ya se hace
                     * arrastrando de una nota a otra, que es el gesto que ahí
                     * significa algo. */
                    const fromString = Math.min(dragStart.s, dragCurrent.s);
                    const toString = Math.max(dragStart.s, dragCurrent.s);
                    const fret = dragStart.f;

                    // MEJORA: Cejilla es INMUNE, así que NO eliminamos notas (dots) ni alteramos estados al aire/muted de las cuerdas al crearla!
                    
                    // Eliminar cualquier cejilla previa idéntica en el mismo traste y rango
                    let filteredBarres = barres.filter(b => !(b.fret === fret && b.fromString === fromString && b.toString === toString));
                    
                    const newBarre = { fromString, toString, fret, finger: "" };
                    setBarres([...filteredBarres, newBarre]);
                    playSingleNoteAudio(fromString, fret);
                    showToast("Cejilla creada por arrastre");
                }

                setDragStart(null);
                setDragCurrent(null);
            };

            // --- SOPORTE MULTI-TOQUE COMPATIBLE CON MÓVILES ---
            const handleTouchStart = (e, sIdx, fretNum) => {
                if (!modoEditable) return;
                setDragStart({ s: sIdx, f: fretNum });
                setDragCurrent({ s: sIdx, f: fretNum });
            };

            const handleTouchMove = (e) => {
                if (!modoEditable || !dragStart) return;
                if (!e.touches || !e.touches.length) return;

                // La MISMA cuenta que el ratón, para que acierten en el mismo
                // sitio. Antes era una copia, y una copia se queda vieja sola.
                const { x } = puntoDelLienzo(e);
                let closestS = Math.round((x - paddingLeft) / stringSpacing);
                closestS = Math.max(0, Math.min(numStrings - 1, closestS));

                setDragCurrent({ s: closestS, f: dragStart.f });
            };

            const removeBarre = (idx) => {
                setBarres(barres.filter((_, i) => i !== idx));
                showToast("Cejilla eliminada");
            };

            const toggleStringState = (stringIndex) => {
                if (!modoEditable) return; 
                
                const states = ["none", "open", "muted"];
                const currentIdx = states.indexOf(stringStatesActivos[stringIndex]);
                const nextIdx = (currentIdx + 1) % states.length;
                const nextState = states[nextIdx];
                
                const updated = [...stringStatesActivos];
                updated[stringIndex] = nextState;
                setStringStatesActivos(updated);

                // MEJORA: Si la cuerda pasa a estar "open" o "muted", eliminamos puntos físicos (dots), pero la cejilla es INMUNE.
                // En Libre no: ahí una cuerda puede llevar la nota al aire Y tres
                // pisadas, porque lo que se escribe es el orden, no la posición.
                if (appMode === "chord" && (nextState === "open" || nextState === "muted")) {
                    setDotsActivos(prev => prev.filter(d => d.s !== stringIndex));
                }

                if (nextState === "open") {
                    playSingleNoteAudio(stringIndex, 0);
                }
            };

            const changeTuningNote = (index, value) => {
                const updated = [...tuning];
                updated[index] = value;
                setTuning(updated);
                setSelectedTuningName("Personalizada");
                // Afinación libre: se vuelve a deducir la octava por cercanía.
                setTuningMidi(null);
            };

            const toggleCustomInterval = (idx) => {
                const updated = [...customScaleIntervals];
                updated[idx] = !updated[idx];
                setCustomScaleIntervals(updated);
            };

            /* Repone el mástil desde una digitación guardada. Sirve tanto para
             * los cinco de fábrica como para los que guardas tú: son la misma
             * forma de dato, una foto del mástil.
             *
             * El nombre de la afinación se DEDUCE en vez de escribirse a mano.
             * Antes ponía «Estándar (E A D G B e)» literal, lo que funcionaba
             * de milagro porque los cinco presets eran de guitarra: con uno de
             * ukelele o de bajo mostraba un nombre falso. */
            const loadPreset = (preset) => {
                /* Instrumento y afinación van en el mismo render, y el efecto de
                 * `[instrument]` corre después y pisaría la afinación con la de
                 * fábrica: un D5 guardado en Drop D se abría en afinación
                 * estándar y se nombraba E7sus4. */
                restaurando.current = true;
                setChordName(preset.name.split(" ")[0]);
                setInstrument(preset.instrument);
                setNumFrets(preset.numFrets);
                setStartingFret(preset.startingFret);
                setDots(preset.dots.map(d => ({ ...d })));
                setStringStates(preset.stringStates.slice());
                setBarres((preset.barres ?? []).map(b => ({ ...b })));
                setTuning(preset.tuning.slice());
                setTuningMidi(preset.tuningMidi ?? null);

                const presetsAfinacion = TUNING_PRESETS[preset.instrument] || [];
                const coincide = presetsAfinacion.find(t =>
                    t.notes.length === preset.tuning.length &&
                    t.notes.every((nota, i) => nota === preset.tuning[i])
                );
                setSelectedTuningName(coincide ? coincide.name : "Personalizada");

                setAutoUpdateTitle(true);
                setAppMode("chord");
                setAppView("studio");
                showToast("Acorde " + preset.name + " cargado");
            };

            const clearAll = () => {
                setDotsActivos([]);
                setStringStatesActivos(Array(numStrings).fill("none"));
                // Las cejillas son del acorde. Sin esta guarda, «Vaciar» en
                // Libre borraba las del mástil de Acordes: el mismo agujero que
                // el arrastre, por el otro lado.
                if (appMode === "chord") setBarres([]);
                showToast("Mástil vaciado");
            };

            // --- TEORÍA DE ESCALAS E INTERVALOS ---
            const getActiveScaleIntervals = () => {
                if (scaleType === "custom") {
                    return customScaleIntervals;
                }
                const preset = SCALE_PRESETS.find(p => p.id === scaleType);
                if (!preset) return Array(12).fill(false);
                
                const intervals = Array(12).fill(false);
                preset.intervals.forEach(semitone => {
                    intervals[semitone] = true;
                });
                return intervals;
            };

            const isNoteInScale = (pitch) => {
                const relativeSemi = (pitch - scaleRoot + 12) % 12;
                const activeIntervals = getActiveScaleIntervals();
                return activeIntervals[relativeSemi];
            };

            const generateScaleRenderDots = () => {
                if (appMode !== "scale") return [];
                const scaleDots = [];

                for (let s = 0; s < numStrings; s++) {
                    const baseSemi = parseNoteToSemi(tuning[s]);
                    
                    for (let f = 1; f <= numFrets; f++) {
                        const absFret = startingFret + f - 1;
                        const notePitch = (baseSemi + absFret) % 12;
                        
                        if (isNoteInScale(notePitch)) {
                            const relativeSemi = (notePitch - scaleRoot + 12) % 12;
                            const isRoot = relativeSemi === 0;
                            const label = scaleDisplayMode === "note" 
                                ? NOTE_NAMES[notePitch] 
                                : INTERVAL_DEGREES[relativeSemi];

                            scaleDots.push({
                                s: s,
                                f: f,
                                isRoot: isRoot,
                                label: label,
                                degreeStr: INTERVAL_DEGREES[relativeSemi]
                            });
                        }
                    }
                }
                return scaleDots;
            };

            /* --- LAS CUERDAS AL AIRE SÓLO EXISTEN SI SE VE EL TRASTE 1 -------
             *
             * Una cuerda al aire es el traste 0, y el traste 0 está justo antes
             * del 1. Si la ventana empieza en el 4, ese traste NO está en el
             * dibujo: la línea de arriba ya no es la cejuela, es la frontera con
             * el traste 3.
             *
             * Se dibujaban igual, encima de esa línea, y decían «al aire» de
             * unas notas que en esa ventana no se tocan. Con la ventana en el 1
             * son ciertas y se dibujan; a partir del 2, no.
             *
             * Vale para escalas y arpegios, donde una cuerda al aire es literal.
             * En modo Acorde la regla es otra —ahí el aire es la cejuela de la
             * digitación y sube con la ventana (§21)— y este archivo no la toca.
             * --------------------------------------------------------------- */
            const seVeElTrasteCero = () => startingFret === 1;

            const generateScaleOpenNotes = () => {
                if (appMode !== "scale" || !seVeElTrasteCero()) return [];
                const openNotes = [];
                for (let s = 0; s < numStrings; s++) {
                    const baseSemi = parseNoteToSemi(tuning[s]) % 12;
                    if (isNoteInScale(baseSemi)) {
                        const relativeSemi = (baseSemi - scaleRoot + 12) % 12;
                        const isRoot = relativeSemi === 0;
                        const label = scaleDisplayMode === "note" 
                            ? NOTE_NAMES[baseSemi] 
                            : INTERVAL_DEGREES[relativeSemi];

                        openNotes.push({
                            s: s,
                            isRoot: isRoot,
                            label: label,
                            degreeStr: INTERVAL_DEGREES[relativeSemi]
                        });
                    }
                }
                return openNotes;
            };

            // --- ARPEGIOS ---
            const getActiveArpeggioIntervals = () => {
                const preset = ARPEGGIO_PRESETS.find(p => p.id === arpeggioType);
                if (!preset) return Array(12).fill(false);
                
                const intervals = Array(12).fill(false);
                preset.intervals.forEach(semitone => {
                    intervals[semitone] = true;
                });
                return intervals;
            };

            const isNoteInArpeggio = (pitch) => {
                const relativeSemi = (pitch - arpeggioRoot + 12) % 12;
                const activeIntervals = getActiveArpeggioIntervals();
                return activeIntervals[relativeSemi];
            };

            /* --- LAS TRÍADAS DE LA TONALIDAD, SOBRE LA ESCALA ---------------
             *
             * Una escala dibujada es una nube de puntos. Esto le pone encima
             * los siete acordes que salen de ella, para poder ver de dónde
             * sale cada uno y en qué se pisan: la tríada de mi menor y la de
             * do mayor comparten dos notas de tres, y eso explicado con
             * palabras no se entiende y visto sí.
             *
             * Se le pasan los puntos que YA se están dibujando, así que no hay
             * dos verdades sobre qué hay en el mástil.
             * --------------------------------------------------------------- */
            const triadasDiatonicas = () => {
                if (appMode !== "scale" || !scaleTriads) return [];

                const intervalos = getActiveScaleIntervals()
                    .map((activo, i) => activo ? i : -1)
                    .filter(i => i >= 0);

                const mapa = [];
                generateScaleOpenNotes().forEach(n => {
                    mapa.push({ s: n.s, f: 0, pitch: parseNoteToSemi(tuning[n.s]) % 12 });
                });
                generateScaleRenderDots().forEach(n => {
                    mapa.push({
                        s: n.s,
                        f: n.f,
                        pitch: (parseNoteToSemi(tuning[n.s]) + startingFret + n.f - 1) % 12
                    });
                });

                return window.KharoTheory.diatonicTriadPositions(scaleRoot, intervalos, mapa);
            };

            /* Abrir un grado como arpegio. Es el puente entre «esto es la
             * escala» y «esto se toca así».
             *
             * La ventana NO se toca a propósito: todo el sentido es que el
             * arpegio aparezca donde estaba la tríada que acabas de pulsar.
             * Y el recorrido a mano se tira, porque sus posiciones significaban
             * notas de la escala y sobre otro arpegio pueden estar vacías:
             * quedarían flechas apuntando a casillas sin nota. */
            const abrirTriadaComoArpegio = (g) => {
                const preset = window.KharoTheory.presetArpegioParaTriada(g.relativos);
                if (!preset) {
                    showToast(`${g.romano} no forma ninguna de las tríadas que dibuja el mástil`);
                    return;
                }
                setArpeggioRoot(g.raizPitch);
                setArpeggioType(preset);
                setArpGrouping("mapa");
                setPathManual(null);
                setGradoTriada(null);
                setGradoFijado(null);
                setAppMode("arpeggio");
                showToast(`${g.romano} · ${g.triada}, ahora como arpegio`);
            };

            /* Mandar una tríada a Ejercicios.
             *
             * Hay DOS cosas que se pueden querer mandar, y no son la misma:
             *
             *   TODO EL GRADO     las notas de ese grado en toda la ventana. Es
             *                     el mapa: sirve para recorrer el mástil.
             *   UNA AGRUPACIÓN    las notas de UNA de las manchas, la forma
             *                     compacta que cabe en la mano. Es la posición:
             *                     sirve para tocarla.
             *
             * Mandando siempre el grado entero salía el dibujo de la escala, que
             * no es lo que se ve cuando miras una envolvente. Por eso el menú
             * ofrece las dos, y una entrada por cada agrupación.
             *
             * Si el grado no forma ninguna de las cuatro tríadas que la app
             * dibuja, el paso se guarda como LIBRE en vez de mentir con un
             * preset que no es: un paso libre no promete fórmula ninguna.
             */
            const pasoDeTriada = (g, posiciones, sufijo) => {
                const notas = posiciones.map(p => ({
                    s: p.s,
                    f: p.f,
                    midi: p.f === 0
                        ? stringBaseMIDI(p.s)
                        : fretToMidi(stringBaseMIDI(p.s), startingFret, p.f)
                }));
                const recorrido = window.KharoTheory.buildNotePath(notas, pathCriterio, opcionesDelRecorrido());
                const preset = window.KharoTheory.presetArpegioParaTriada(g.relativos);
                // El índice del grado ENTRE LOS VISIBLES, que es como colorea
                // el estudio. Antes se usaba `grado - 1` y no siempre coincidía.
                const gi = Math.max(0, triadasVisibles.findIndex(x => x.grado === g.grado));

                const paso = Song.createExerciseStep({
                    tipo: preset ? "arpegio" : "libre",
                    nombre: `${g.romano} · ${g.triada}${sufijo ? " " + sufijo : ""}`,
                    instrument, tuning, tuningMidi,
                    startingFret, numFrets,
                    root: preset ? g.raizPitch : null,
                    presetId: preset,
                    path: recorrido,
                    sweep: arpSweep,
                    /* El color del grado, para que la ficha se dibuje con la
                     * misma mancha que estabas mirando. `triadasVisibles` va en
                     * orden de grado, así que el índice es `grado - 1`. */
                    envolvente: { color: DEFAULT_STYLE.triadRingColors[gi % DEFAULT_STYLE.triadRingColors.length] }
                });
                /* La escena: TODA la escala de la ventana, con lo que no es de
                 * la tríada apagado, para ver adónde se puede ir desde ella. Lo
                 * que suena sigue siendo sólo la tríada (`path`). */
                return {
                    ...paso,
                    escena: escenaDelEstudio({
                        resaltar: new Set(posiciones.map(p => `${p.s}-${p.f}`)),
                        envolventes: [{ color: gi, opacidad: 0.36, zonas: zonasDeUnGrado(posiciones) }],
                        recorrido: null
                    })
                };
            };

            // Cómo se llama una agrupación: por los trastes REALES que ocupa,
            // que es como se busca una posición en el mástil.
            const nombreDeZona = (zona) => {
                const abs = zona.map(p => startingFret + p.f - 1);
                const desde = Math.min(...abs);
                const hasta = Math.max(...abs);
                return desde === hasta ? `(traste ${desde})` : `(trastes ${desde}-${hasta})`;
            };

            const mandarTriadaAEjercicio = (g, posiciones, sufijo) => {
                if (!g || posiciones.length === 0) {
                    showToast("Ese grado no cae en la ventana que se está viendo");
                    return;
                }
                const paso = pasoDeTriada(g, posiciones, sufijo);
                setExercise(prev => ({ ...prev, pasos: [...prev.pasos, paso] }));
                setGradoTriada(null);
                setGradoFijado(null);
                setAppView("exercise");
                setOpenPanel(null);
                showToast(`«${paso.nombre}» añadido al ejercicio · ${paso.path.length} notas`);
            };

            /* Cada agrupación como un paso propio. Es la forma natural de
             * estudiar un acorde por todo el mástil: la misma tríada, posición
             * por posición, una detrás de otra. */
            const mandarCadaAgrupacion = (g) => {
                const zonas = zonasDeUnGrado(g.posiciones);
                if (zonas.length === 0) {
                    showToast("Ese grado no forma ninguna agrupación en esta ventana");
                    return;
                }
                const pasos = zonas.map(z => pasoDeTriada(g, z, nombreDeZona(z)));
                setExercise(prev => ({ ...prev, pasos: [...prev.pasos, ...pasos] }));
                setGradoTriada(null);
                setGradoFijado(null);
                setAppView("exercise");
                setOpenPanel(null);
                showToast(`${pasos.length} ${pasos.length === 1 ? "agrupación añadida" : "agrupaciones añadidas"} al ejercicio`);
            };

            const generateArpeggioRenderDots = () => {
                if (appMode !== "arpeggio") return [];
                const arpeggioDots = [];

                for (let s = 0; s < numStrings; s++) {
                    const baseSemi = parseNoteToSemi(tuning[s]);
                    
                    for (let f = 1; f <= numFrets; f++) {
                        const absFret = startingFret + f - 1;
                        const notePitch = (baseSemi + absFret) % 12;
                        
                        if (isNoteInArpeggio(notePitch)) {
                            const relativeSemi = (notePitch - arpeggioRoot + 12) % 12;
                            const isRoot = relativeSemi === 0;
                            const label = scaleDisplayMode === "note" 
                                ? NOTE_NAMES[notePitch] 
                                : INTERVAL_DEGREES[relativeSemi];

                            arpeggioDots.push({
                                s: s,
                                f: f,
                                isRoot: isRoot,
                                label: label,
                                degreeStr: INTERVAL_DEGREES[relativeSemi]
                            });
                        }
                    }
                }
                return arpeggioDots;
            };

            /* La forma de tríada de un juego de cuerdas, con la misma pinta que
             * los puntos del mapa para que el dibujo no tenga que distinguirlos.
             *
             * UNA NOTA POR CUERDA: es lo que la hace tocable con sweep, y es la
             * razón de que esta agrupación exista.
             *
             * El tapping añade una nota más arriba en la cuerda aguda —la octava
             * de la tónica o la novena—, que es el recurso con el que se estira
             * una tríada de tres cuerdas para que suene a algo más grande. */
            /* --- DÓNDE CAE LA NOTA DE TAPPING -------------------------------
             *
             * SIEMPRE sobre la FUNDAMENTAL de la tríada, no sobre la nota que
             * caiga en la cuerda aguda. Antes se sumaban 12 o 14 semitonos a lo
             * que hubiera ahí, y esa cuerda sólo lleva la fundamental con la
             * PRIMERA inversión: con la fundamental abajo la «octava» acababa
             * siendo la de la quinta, y con la segunda inversión la de la
             * tercera. El nombre decía una cosa y sonaba otra.
             *
             * Y se comprueba que quepa: `absFret + 12` podía dar trastes del 25
             * al 38, que no existen en ningún instrumento y nadie miraba.
             * --------------------------------------------------------------- */
            const notaDeTapping = (forma, juego, afinacionMidi, modo) => {
                if (!modo || modo === "none") return null;

                const cuerda = juego[2];                       // la más aguda del juego
                const base = afinacionMidi[cuerda];
                const clase = (arpeggioRoot + (modo === "novena" ? 2 : 0)) % 12;

                /* Por encima de lo que esa MISMA cuerda ya toca. Es donde llega
                 * la mano derecha, y es lo que mantiene la nota cerca: medido
                 * contra la forma entera, una inversión alta empujaba la T al
                 * traste 22 y abría una ventana de veintidós trastes para
                 * enseñar una nota. */
                const minimo = forma[2].absFret + 1;

                let f = (((clase - base) % 12) + 12) % 12;
                while (f < minimo) f += 12;
                if (f > MAX_FRET) return null;

                return { s: cuerda, absFret: f, clase };
            };

            /* --- LA FORMA DE TRÍADA DEL JUEGO ACTUAL -------------------------
             *
             * Un solo sitio. Antes esto estaba escrito DOS veces —quince líneas
             * calcadas, en el dibujo y en el aviso del tapping—, así que los dos
             * podían acabar diciendo cosas distintas.
             *
             * Devuelve trastes ABSOLUTOS; pasarlos a la ventana es cosa de quien
             * dibuja.
             * --------------------------------------------------------------- */
            const formaDeTriadaActual = (modoTapping) => {
                const juegos = window.KharoTheory.stringSets(numStrings);
                const juego = juegos[Math.min(arpStringSet, juegos.length - 1)];
                if (!juego) return null;

                const intervalos = getActiveArpeggioIntervals()
                    .map((activo, i) => activo ? i : -1)
                    .filter(i => i >= 0);
                if (intervalos.length < 3) return null;

                const afinacionMidi = Array.from({ length: numStrings }, (_, i) => stringBaseMIDI(i));
                const clases = intervalos.slice(0, 3).map(iv => (arpeggioRoot + iv) % 12);

                /* SE BUSCA DESDE `startingFret`, NO DESDE `startingFret - 1`.
                 * Con el menos uno la forma podía colocar una nota en el traste
                 * anterior a la ventana; como `f = absFret - startingFret + 1`,
                 * eso daba `f === 0` y el filtro de más abajo la tiraba. La
                 * forma perdía una nota EN SILENCIO y dejaba de tener una por
                 * cuerda, que es justo lo que la hace tocable de una pasada y
                 * toda la razón de que esta agrupación exista. */
                /* SE BUSCA DESDE EL TRASTE 1, no desde donde empieza la ventana.
                 *
                 * Desde la ventana, la forma se movía al mover el mástil y no
                 * había forma de encuadrarla: el remedio se perseguía a sí
                 * mismo. Desde un sitio fijo, la forma es siempre la misma —la
                 * más grave que se puede tocar— y es la ventana la que va a
                 * buscarla.
                 *
                 * Y desde 1, no desde 0: el traste 0 es la cuerda al aire, y
                 * esta capa del dibujo no la sabe pintar. Antes se pasaba
                 * `startingFret - 1`, así que la forma podía colocar una nota
                 * ahí y el filtro de más abajo la tiraba: la forma perdía una
                 * nota EN SILENCIO y dejaba de tener una por cuerda, que es
                 * justo lo que la hace tocable de una pasada. */
                const forma = window.KharoTheory.triadShapeForStringSet(
                    afinacionMidi, juego, clases, arpInversion, 1, MAX_FRET
                );
                if (!forma) return null;

                return {
                    juego,
                    afinacionMidi,
                    forma,
                    tap: notaDeTapping(forma, juego, afinacionMidi, modoTapping),
                    // Con séptimas se dibuja sólo la tríada: tres cuerdas con una
                    // nota cada una no dan para cuatro notas. Se dice, no se calla.
                    recortado: intervalos.length > 3
                };
            };

            /* Cómo se llama el acorde que sale de cada inversión: C, C/E, C/G.
             *
             * «Fundamental / 1ª / 2ª» nombra el concepto, no lo que estás
             * eligiendo. Con tres botones así hay que probarlos para saber cuál
             * es el que quieres; con el nombre del acorde resultante, no. */
            const nombreDeInversion = (inversion) => {
                const intervalos = getActiveArpeggioIntervals()
                    .map((activo, i) => activo ? i : -1)
                    .filter(i => i >= 0);
                if (intervalos.length < 3) return ["Fund.", "1ª", "2ª"][inversion];

                const triada = intervalos.slice(0, 3);
                const clases = triada.map(iv => (arpeggioRoot + iv) % 12);
                const tipo = window.KharoTheory.nameChordFromIntervals(triada);
                const nombre = NOTE_NAMES[arpeggioRoot] + (tipo === null ? "" : tipo);

                return inversion === 0 ? nombre : `${nombre}/${NOTE_NAMES[clases[inversion % 3]]}`;
            };

            // Con séptimas, la agrupación por cuerdas se queda con la tríada:
            // tres cuerdas con una nota cada una no dan para cuatro notas.
            const arpeggioRecortado = appMode === "arpeggio"
                && arpGrouping === "cuerdas"
                && getActiveArpeggioIntervals().filter(Boolean).length > 3;

            const generateTriadShapeDots = () => {
                if (appMode !== "arpeggio" || arpGrouping !== "cuerdas") return [];

                const info = formaDeTriadaActual(arpTapping);
                if (!info) return [];

                const puntos = info.forma.map(pos => {
                    const notePitch = (info.afinacionMidi[pos.s] + pos.absFret) % 12;
                    const relativeSemi = (notePitch - arpeggioRoot + 12) % 12;
                    return {
                        s: pos.s,
                        f: pos.absFret - startingFret + 1,
                        isRoot: relativeSemi === 0,
                        label: scaleDisplayMode === "note" ? NOTE_NAMES[notePitch] : INTERVAL_DEGREES[relativeSemi],
                        degreeStr: INTERVAL_DEGREES[relativeSemi]
                    };
                });

                if (info.tap) {
                    const notePitch = (info.afinacionMidi[info.tap.s] + info.tap.absFret) % 12;
                    const relativeSemi = (notePitch - arpeggioRoot + 12) % 12;
                    puntos.push({
                        s: info.tap.s,
                        f: info.tap.absFret - startingFret + 1,
                        isRoot: relativeSemi === 0,
                        /* La etiqueta dice QUÉ NOTA ES, como todas las demás.
                         * Antes ponía «T» y punto, así que en modo Notas
                         * escondía justo la información que se había pedido.
                         * Que es de tapping se ve por el aro a trazos. */
                        label: scaleDisplayMode === "note" ? NOTE_NAMES[notePitch] : INTERVAL_DEGREES[relativeSemi],
                        degreeStr: INTERVAL_DEGREES[relativeSemi],
                        tap: true
                    });
                }

                // Sólo lo que cae dentro de la ventana dibujada.
                return puntos.filter(p => p.f >= 1 && p.f <= numFrets);
            };

            const cambiarTapping = (modo) => {
                if (modo === "none") { setArpTapping("none"); return; }

                // No se enciende lo que no se puede ver: si la nota se sale del
                // mástil, se dice, en vez de activar algo que no aparece.
                const info = formaDeTriadaActual(modo);
                if (!info || !info.tap) {
                    showToast("Con esta forma la nota de tapping se saldría del mástil");
                    return;
                }
                setArpTapping(modo);
            };

            /* --- LA VENTANA ENMARCA LA FORMA --------------------------------
             *
             * Antes la forma se buscaba a partir del traste donde EMPIEZA la
             * ventana. Dos consecuencias, las dos malas:
             *
             *   · Con la ventana en el 1, la tríada de Do cae en el 5-8 y se
             *     dibujaba UNA de las tres notas. En una agrupación cuya única
             *     promesa es «una nota por cuerda», eso parece roto.
             *   · No se podía mover la ventana para arreglarlo, porque al
             *     moverla se movía también la forma: el remedio se perseguía a
             *     sí mismo.
             *
             * Ahora la forma se busca siempre desde el traste 1 —la más grave
             * que se puede tocar sin cuerdas al aire, que es la que se
             * estudia— y es la ventana la que va a buscarla. Cambiar de juego,
             * de inversión o de tapping coloca el mástil solo.
             *
             * Como la forma ya no depende de la ventana, este efecto puede
             * escribir las dos medidas sin perseguirse. Y `startingFret` y
             * `numFrets` quedan fuera de las dependencias a propósito: son lo
             * que escribe, y además así, si luego mueves la ventana a mano, no
             * te la vuelve a colocar.
             * --------------------------------------------------------------- */
            useEffect(() => {
                if (appMode !== "arpeggio" || arpGrouping !== "cuerdas") return;

                const info = formaDeTriadaActual(arpTapping);
                if (!info) return;

                const trastes = info.forma.map(p => p.absFret);
                if (info.tap) trastes.push(info.tap.absFret);

                // Un traste de aire por arriba, y el que sobre por abajo: una
                // forma pegada al borde del dibujo se lee peor.
                const desde = clampStartingFret(Math.max(1, Math.min(...trastes) - 1));
                setStartingFret(desde);
                setNumFrets(clampNumFrets(Math.max(...trastes) - desde + 2));
            }, [appMode, arpGrouping, arpStringSet, arpInversion, arpeggioRoot, arpeggioType, arpTapping, numStrings, tuning]);

            /* Si al cambiar algo la nota de tapping deja de caber en el mástil,
             * se apaga y se dice. Antes desaparecía sin más: el botón se quedaba
             * encendido y no había nada dibujado. */
            useEffect(() => {
                if (arpTapping === "none" || appMode !== "arpeggio" || arpGrouping !== "cuerdas") return;
                const info = formaDeTriadaActual(arpTapping);
                if (info && !info.tap) {
                    setArpTapping("none");
                    showToast("Con esta forma la nota de tapping no cabe: tapping apagado");
                }
            }, [arpTapping, arpStringSet, arpInversion, arpeggioRoot, arpeggioType, numStrings, tuning, appMode, arpGrouping]);

            // Los puntos del arpegio según la agrupación elegida.
            const arpeggioDotsVisibles = () => {
                if (arpGrouping === "cuerdas") return generateTriadShapeDots();
                return generateArpeggioRenderDots();
            };

            const generateArpeggioOpenNotes = () => {
                if (appMode !== "arpeggio") return [];
                // Agrupado por cuerdas se dibuja UNA forma concreta, y las
                // cuerdas al aire del mapa completo no son parte de ella: si se
                // quedaran, la forma dejaría de tener una nota por cuerda, que
                // es justo lo que la hace tocable de una pasada.
                if (arpGrouping === "cuerdas") return [];
                if (!seVeElTrasteCero()) return [];
                const openNotes = [];
                for (let s = 0; s < numStrings; s++) {
                    const baseSemi = parseNoteToSemi(tuning[s]) % 12;
                    if (isNoteInArpeggio(baseSemi)) {
                        const relativeSemi = (baseSemi - arpeggioRoot + 12) % 12;
                        const isRoot = relativeSemi === 0;
                        const label = scaleDisplayMode === "note" 
                            ? NOTE_NAMES[baseSemi] 
                            : INTERVAL_DEGREES[relativeSemi];

                        openNotes.push({
                            s: s,
                            isRoot: isRoot,
                            label: label,
                            degreeStr: INTERVAL_DEGREES[relativeSemi]
                        });
                    }
                }
                return openNotes;
            };

            /* --- EL RECORRIDO DE LAS NOTAS --------------------------------
             *
             * En qué orden se tocan las notas del mapa. Es lo que convierte una
             * escala dibujada —que es una nube de puntos— en algo que se puede
             * practicar.
             *
             * Manda sobre el DIBUJO (las flechas) y sobre el SONIDO a la vez.
             * Antes la reproducción ordenaba por altura y descartaba las notas
             * repetidas, así que sonaba una cosa distinta de la que se veía.
             * ---------------------------------------------------------------- */

            // Las notas del mapa actual, con su altura, listas para ordenar.
            const notasDelMapa = () => {
                if (appMode === "chord") return [];

                /* En Libre el mapa son las notas que has puesto tú. Al
                 * devolverlas por aquí, TODO lo del recorrido —las flechas, el
                 * arrastre, el sweep, la reproducción en orden y «crear
                 * ejercicio»— funciona sin tocar una línea más: ya estaba
                 * escrito contra este resultado, no contra una escala. */
                if (appMode === "free") {
                    const notas = [];
                    stringStatesLibre.forEach((estado, s) => {
                        if (estado === "open") notas.push({ s, f: 0, midi: stringBaseMIDI(s) });
                    });
                    dotsLibre.forEach(d => {
                        notas.push({ s: d.s, f: d.f, midi: fretToMidi(stringBaseMIDI(d.s), startingFret, d.f) });
                    });
                    return notas;
                }

                const abiertas = appMode === "scale" ? generateScaleOpenNotes() : generateArpeggioOpenNotes();
                const pisadas = appMode === "scale" ? generateScaleRenderDots() : arpeggioDotsVisibles();

                const notas = abiertas.map(n => ({ s: n.s, f: 0, midi: stringBaseMIDI(n.s) }));
                pisadas.forEach(n => {
                    // `tap` viaja con la nota, no como un ajuste del paso: así
                    // sobrevive a que edites el recorrido a mano, que un campo
                    // de nivel superior no haría.
                    notas.push({ s: n.s, f: n.f, midi: fretToMidi(stringBaseMIDI(n.s), startingFret, n.f), tap: !!n.tap });
                });
                return notas;
            };

            /* Cómo se calcula el recorrido automático. El tope y la vuelta sólo
             * mandan sobre el automático: si el recorrido lo has escrito tú, es
             * literal y no se poda. */
            const opcionesDelRecorrido = () => ({
                notasPorCuerda: pathNotasPorCuerda,
                retorno: pathRetorno
            });

            // El recorrido a mano gana sobre el automático. `null` = automático.
            const recorridoActual = () => {
                if (pathManual) return pathManual;
                return window.KharoTheory.buildNotePath(notasDelMapa(), pathCriterio, opcionesDelRecorrido());
            };

            /* --- LA REVISIÓN DEL RECORRIDO ----------------------------------
             *
             * `pathManual` es una lista de posiciones y NADA comprobaba que
             * esas posiciones siguieran existiendo. Sólo dos sitios de todo el
             * archivo la limpiaban —`quitarNotaLibre` y la rama de quitar nota
             * de `handleMouseUp`—, y hay ocho caminos que cambian el mapa:
             * marcar una cuerda al aire, encoger la ventana, cambiar de
             * instrumento, `loadPreset`, `cargarPasoEnMastil`, cambiar la raíz
             * o el tipo de escala o arpegio, `clearAll`, y los atajos de tríada
             * que recolocan la ventana.
             *
             * Va en UN efecto sobre la huella del mapa, y no en ocho llamadas
             * repartidas, por el mismo motivo por el que el efecto de los menús
             * flotantes está en un sitio: una llamada que hay que acordarse de
             * poner es una llamada que algún día no se pone. Los dos sitios que
             * ya limpiaban a mano se quedan — son inmediatos y ahorran un
             * fotograma de flecha colgando.
             * ---------------------------------------------------------------- */

            /* La huella se recalcula en cada render, sin `useMemo` a propósito:
             * su lista de dependencias tendría diecisiete entradas —el modo, los
             * dos mástiles, la ventana, la afinación, la escala, el arpegio y
             * sus cinco ajustes— y una que se olvidara dejaría la huella vieja,
             * que es exactamente el fallo que esto viene a arreglar. */
            const claveDelMapa = notasDelMapa().map(n => n.s + ":" + n.f).join("|");

            useEffect(() => {
                /* En Acordes no hay recorrido: `notasDelMapa` devuelve [] por
                 * diseño, no porque hayan desaparecido notas. Sin esta guarda,
                 * cargar un preset desde Escalas soltaría un aviso de que se ha
                 * quedado sin recorrido, que sería mentira. */
                if (appMode === "chord") return;
                if (restaurando.current) return;
                /* Un recorrido a mano VACÍO es un estado legítimo: es con lo
                 * que entra Libre. No hay nada que revisar. */
                if (!pathManual || pathManual.length === 0) return;

                const revision = window.KharoTheory.sanearRecorrido(pathManual, notasDelMapa());
                if (revision.quitadas === 0) { vaciadoPorInstrumento.current = false; return; }

                // Si el mástil se acaba de vaciar por un cambio de instrumento,
                // ese aviso ya está dado y trae su «Deshacer»: aquí sólo se
                // limpia, en silencio.
                const callar = vaciadoPorInstrumento.current;
                vaciadoPorInstrumento.current = false;

                /* Menos de dos posiciones no dibujan ninguna flecha: quedaría un
                 * recorrido invisible y congelado a mano del que sólo se sale
                 * por «Reiniciar», sin que nada diga que hace falta.
                 *
                 * Se vuelve al estado de entrada del modo, que es el que se
                 * explica solo: en Escalas y Arpegios el automático; en Libre,
                 * `[]` —«a mano, vacío»—, porque ahí no hay fórmula de la que
                 * sacar un recorrido y decir «automático» sería no decir nada. */
                setPathManual(
                    revision.recorrido.length >= 2 ? revision.recorrido
                    : appMode === "free" ? []
                    : null
                );

                /* Se dice. Un saneado callado deja al usuario con un recorrido
                 * más corto del que escribió y sin saber por qué. No lleva
                 * «Deshacer»: las notas ya no están, así que no hay nada que
                 * devolver. */
                if (callar) return;
                showToast(revision.quitadas === 1
                    ? "Una nota salió del recorrido: ya no está en el mástil"
                    : `${revision.quitadas} notas salieron del recorrido: ya no están en el mástil`);
            }, [claveDelMapa]);

            /* --- LA FOTO DEL ESTUDIO ----------------------------------------
             *
             * Lo que el usuario considera SU TRABAJO, y nada más.
             *
             * Fuera queda el estilo, que tiene su propio «Reiniciar». Meterlo
             * es la trampa evidente: mueves el radio de la nota, pulsas Ctrl+Z
             * para quitar una nota que sobra, y se deshace el radio. Fuera
             * también los paneles, el toast, la reproducción, `dragCurrent` y
             * `arrastreFlecha`, que son del gesto en curso, no del trabajo.
             *
             * `appMode`, `showPath` y `editandoPath` SÍ entran, y eso se aparta
             * de la lista de la hoja de ruta. La razón apareció al escribirlo:
             * desde la etapa 2 el recorrido muere con el modo, así que
             * `pathManual` no significa nada sin saber de qué modo es. Una foto
             * con el recorrido y sin el modo se puede restaurar sobre el modo
             * equivocado, y entonces devuelve un recorrido que no es de ahí.
             * -------------------------------------------------------------- */
            const fotoDelEstudio = React.useMemo(() => ({
                appMode, showPath, editandoPath,
                dots, barres, stringStates,
                dotsLibre, stringStatesLibre,
                pathManual,
                instrument, tuning, tuningMidi,
                numFrets, startingFret
            }), [
                appMode, showPath, editandoPath,
                dots, barres, stringStates,
                dotsLibre, stringStatesLibre,
                pathManual,
                instrument, tuning, tuningMidi,
                numFrets, startingFret
            ]);

            /* Reponer una foto levanta la bandera de la etapa 2: los tres
             * efectos guardados —la afinación de fábrica, el recorrido que
             * muere con el modo, y el saneado— verían el mástil a medio
             * aplicar y se comerían justo lo que se acaba de devolver. */
            const aplicarFoto = (f) => {
                restaurando.current = true;
                setAppMode(f.appMode);
                setShowPath(f.showPath);
                setEditandoPath(f.editandoPath);
                setDots(f.dots);
                setBarres(f.barres);
                setStringStates(f.stringStates);
                setDotsLibre(f.dotsLibre);
                setStringStatesLibre(f.stringStatesLibre);
                setPathManual(f.pathManual);
                setInstrument(f.instrument);
                setTuning(f.tuning);
                setTuningMidi(f.tuningMidi);
                setNumFrets(f.numFrets);
                setStartingFret(f.startingFret);
            };

            const historial = useHistorial(fotoDelEstudio, aplicarFoto);
            const historialRef = useRef(historial);
            historialRef.current = historial;

            /* El mástil guardado se repone al arrancar, y no en los `useState`:
             * son catorce estados repartidos por el componente y tocarlos todos
             * serían catorce sitios donde equivocarse. Un efecto de arranque
             * hace lo mismo en una línea y reutiliza `aplicarFoto`.
             *
             * `rebasar` marca esa foto como PUNTO DE PARTIDA y no como paso:
             * sin él, lo primero que haría Ctrl+Z al abrir la app sería vaciar
             * el mástil que se acaba de recuperar. */
            useEffect(() => {
                const guardada = Song.loadStudio();
                if (!guardada || !guardada.dots) return;
                historial.rebasar();
                aplicarFoto(guardada);
            }, []);

            /* Y se guarda solo, con el mismo respiro de medio segundo que la
             * canción y la biblioteca. Era lo único que no sobrevivía a un F5. */
            useEffect(() => {
                const t = setTimeout(() => Song.saveStudio(fotoDelEstudio), 500);
                return () => clearTimeout(t);
            }, [fotoDelEstudio]);

            /* Ctrl+Z deshace; Ctrl+Shift+Z y Ctrl+Y rehacen. */
            useEffect(() => {
                const alPulsar = (e) => {
                    if (appView !== "studio") return;
                    if (!(e.ctrlKey || e.metaKey)) return;
                    const tecla = (e.key || "").toLowerCase();
                    if (tecla !== "z" && tecla !== "y") return;

                    /* Dentro de un campo de texto manda el deshacer del propio
                     * campo, que es lo que espera quien está escribiendo. */
                    const foco = document.activeElement;
                    if (foco && (foco.tagName === "INPUT" || foco.tagName === "TEXTAREA" || foco.isContentEditable)) return;

                    e.preventDefault();
                    const rehacer = tecla === "y" || e.shiftKey;
                    const hecho = rehacer ? historialRef.current.rehacer() : historialRef.current.deshacer();
                    showToast(hecho
                        ? (rehacer ? "Rehecho" : "Deshecho")
                        : (rehacer ? "Nada que rehacer" : "Nada que deshacer"));
                };
                window.addEventListener("keydown", alPulsar);
                return () => window.removeEventListener("keydown", alPulsar);
            }, [appView]);

            /* Tocar una nota mientras se edita el recorrido: si ya estaba, sale;
             * si no, entra al final. Con eso se escriben los patrones que el
             * automático no adivina — tres notas por cuerda, secuencias de
             * cuatro, saltos.
             *
             * Al primer retoque el recorrido se congela: a partir de ahí es
             * tuyo, y cambiar la escala ya no lo rehace por debajo. */
            const alternarEnRecorrido = (s, f) => {
                const base = pathManual || window.KharoTheory.buildNotePath(notasDelMapa(), pathCriterio, opcionesDelRecorrido());
                const i = base.findIndex(p => p.s === s && p.f === f);
                setPathManual(i > -1
                    ? base.filter((_, j) => j !== i)
                    : [...base, { s, f }]);
            };

            /* Tocar una nota del mapa. Siempre suena —esa es la forma de
             * comprobar qué es cada punto— y además, si se está editando el
             * recorrido, entra o sale de él. */
            const tocarNotaDelMapa = (s, f) => {
                /* En Libre AÑADE, no alterna. Con el toggle, volver a tocar una
                 * nota que ya está la sacaría del recorrido, y entonces una nota
                 * pedal —tocar la misma dos veces— sería imposible de escribir.
                 * Para quitar está el menú de la flecha, y el de la nota. */
                if (appMode === "free" && showPath && editandoPath) { anadirAlRecorrido(s, f); return; }

                playSingleNoteAudio(s, f);
                if (showPath && editandoPath) alternarEnRecorrido(s, f);
            };

            /* --- AÑADIR AL RECORRIDO, SIN ALTERNAR ---------------------------
             *
             * `alternarEnRecorrido` es un toggle, y con un toggle una nota pedal
             * o una vuelta atrás —repetir una posición— son imposibles de
             * escribir. En Libre siempre se añade; para quitar están los menús
             * de clic derecho.
             * --------------------------------------------------------------- */
            const anadirAlRecorrido = (s, f) => {
                playSingleNoteAudio(s, f);
                const base = pathManual || window.KharoTheory.buildNotePath(
                    notasDelMapa(), pathCriterio, opcionesDelRecorrido()
                );
                setPathManual([...base, { s, f }]);
            };

            /* Abre el menú de una nota. Se le pasa ya masticado lo que el menú
             * necesita saber —cómo se llama y si está en el recorrido— para que
             * el menú no tenga que calcular nada. */
            const abrirMenuNota = (e, s, f) => {
                e.preventDefault();
                e.stopPropagation();
                const midi = f === 0
                    ? stringBaseMIDI(s)
                    : fretToMidi(stringBaseMIDI(s), startingFret, f);
                setMenuNota({
                    s, f,
                    x: e.clientX,
                    y: e.clientY,
                    nombre: NOTE_NAMES[((midi % 12) + 12) % 12] + (f === 0 ? " (al aire)" : ` · traste ${startingFret + f - 1}`),
                    enRecorrido: (recorridoActual() || []).some(p => p.s === s && p.f === f)
                });
            };

            /* Quitar una nota del mástil en Libre: se va del dibujo y de todas
             * las veces que apareciera en el recorrido. Dejarla en el recorrido
             * sin dibujarla sería una flecha apuntando al vacío. */
            const quitarNotaLibre = (s, f) => {
                setDotsLibre(prev => prev.filter(d => !(d.s === s && d.f === f)));
                setPathManual(prev => prev ? prev.filter(p => !(p.s === s && p.f === f)) : prev);
            };

            /* --- TRAZAR UNA FLECHA ARRASTRANDO ------------------------------
             *
             * Tocar las notas una a una escribe un recorrido, pero no deja
             * decir «de ESTA a ESTA»: hay que acertar el orden de los toques.
             * Arrastrando se dice directamente.
             *
             * El recorrido es una LISTA, no un grafo, así que «conectar A con
             * B» sólo puede querer decir «que B vaya justo detrás de A».
             * --------------------------------------------------------------- */
            const conectarEnRecorrido = (a, b) => {
                if (a.s === b.s && a.f === b.f) return;

                /* Las dos tienen que estar en el mapa. Hoy `notaMasCercana` sólo
                 * devuelve notas del mapa, así que esto no salta nunca; está
                 * escrito porque el resto de la función ya contempla sus cuatro
                 * casos de índice, y confiar en el llamante era la única
                 * suposición sin comprobar que quedaba. */
                const mapa = notasDelMapa();
                const enElMapa = (p) => mapa.some(n => window.KharoTheory.samePosition(n, p));
                if (!enElMapa(a) || !enElMapa(b)) return;

                const base = (pathManual || window.KharoTheory.buildNotePath(
                    notasDelMapa(), pathCriterio, opcionesDelRecorrido()
                )).slice();

                const ia = base.findIndex(p => p.s === a.s && p.f === a.f);
                const ib = base.findIndex(p => p.s === b.s && p.f === b.f);

                if (ia === -1 && ib === -1) {
                    base.push({ s: a.s, f: a.f }, { s: b.s, f: b.f });
                } else if (ia !== -1 && ib === -1) {
                    base.splice(ia + 1, 0, { s: b.s, f: b.f });
                } else if (ia === -1 && ib !== -1) {
                    base.splice(ib, 0, { s: a.s, f: a.f });
                } else if (ib === ia + 1) {
                    showToast("Esas dos ya van seguidas");
                    return;
                } else {
                    // Las dos están, pero separadas: se MUEVE la de destino
                    // detrás de la de origen. Es un solo splice, conserva el
                    // resto del orden y se deshace arrastrando otra vez.
                    const [movida] = base.splice(ib, 1);
                    base.splice(ib < ia ? ia : ia + 1, 0, movida);
                }

                setPathManual(base);
                if (!editandoPath) setEditandoPath(true);
            };

            /* --- DE PÍXEL DE PANTALLA A COORDENADA DEL DIBUJO ----------------
             *
             * UNA función, no dos cuentas parecidas en dos sitios. Había dos
             * —ésta para el ratón y una copia dentro de `handleTouchMove` para
             * el dedo— y las dos daban por hecho que la caja del SVG tiene
             * EXACTAMENTE la proporción del dibujo.
             *
             * Era cierto mientras `.k-fretboard-fit` usaba `width: auto`: la
             * caja se ceñía al contenido. Al pasar a `width: 100%` la caja
             * llena el hueco, sobra banda a los lados o arriba y abajo, y la
             * cuenta miente: el clic cae unas cuantas casillas al lado.
             *
             * Con `preserveAspectRatio` por defecto el dibujo se escala por el
             * lado que más aprieta y se centra en el otro. Así que la escala es
             * el MÍNIMO de las dos, y la banda es lo que sobra, a partes
             * iguales.
             *
             * Si se arregla una ruta y no la otra, el ratón y el dedo dejan de
             * coincidir: la clase de fallo que sólo aparece en el teléfono de
             * otro. Por eso es una función y no dos.
             * ---------------------------------------------------------------- */
            /* 0.11: del punto de la pantalla al del dibujo, con la matriz del
             * propio SVG. Antes eran cuentas a mano con su caja, que no sabían
             * nada del giro del modo horizontal; la matriz del grupo dibujado
             * ya lo incluye, y en vertical da lo mismo que antes. */
            const puntoDelLienzo = (e) => {
                const svg = svgRef.current || document.getElementById("chord-diagram-svg");
                if (!svg || !svg.getScreenCTM) return { x: 0, y: 0 };
                // Sirve para eventos de puntero y para eventos de toque.
                const p = (e.touches && e.touches[0]) || e;
                const grupo = svg.querySelector("[data-dibujo]") || svg;
                const matriz = grupo.getScreenCTM();
                if (!matriz) return { x: 0, y: 0 };
                const pt = svg.createSVGPoint();
                pt.x = p.clientX;
                pt.y = p.clientY;
                const local = pt.matrixTransform(matriz.inverse());
                return { x: local.x, y: local.y };
            };

            // Qué nota del mapa cae bajo un punto del lienzo. Se resuelve por
            // geometría y no por `e.target` porque, con el puntero capturado,
            // el evento siempre lo recibe la nota de origen.
            const notaMasCercana = (punto) => {
                let mejor = null;
                let mejorDistancia = Infinity;
                notasDelMapa().forEach(n => {
                    const c = posicionEnLienzo(n);
                    if (c.y === null) return;
                    const d = Math.hypot(c.x - punto.x, c.y - punto.y);
                    if (d < mejorDistancia) { mejorDistancia = d; mejor = n; }
                });
                return mejorDistancia <= dotRadiusStyle + 6 ? mejor : null;
            };

            /* Lo que se cuelga de cada nota del mapa. Estaba repetido cuatro
             * veces (escala y arpegio, al aire y pisada) con un solo `onClick`;
             * declarado una vez, los cuatro sitios no se pueden desincronizar. */
            const propsNotaDelMapa = (s, f) => ({
                /* `grab` y no `crosshair`: la cruz dice «apunta aquí» y lo que
                 * se puede hacer es AGARRAR y llevar la flecha a otra nota. El
                 * aro del acento lo pone la clase al pasar por encima, y ni el
                 * cursor ni la clase viajan al archivo exportado. */
                class: modoAMano ? "k-nota-arrastrable" : undefined,
                style: { cursor: modoAMano ? "grab" : "pointer" },
                onClick: () => {
                    // El arrastre ya ha hecho su trabajo; este clic es su cola.
                    if (arrastroRef.current) { arrastroRef.current = false; return; }
                    tocarNotaDelMapa(s, f);
                },
                onPointerDown: (e) => {
                    if (!showPath || !editandoPath) return;
                    arrastroRef.current = false;
                    try { e.currentTarget.setPointerCapture(e.pointerId); } catch (err) { /* sin captura, el arrastre sigue valiendo */ }
                    setArrastreFlecha({ desde: { s, f }, hasta: posicionEnLienzo({ s, f }) });
                },
                onPointerMove: (e) => {
                    if (!arrastreFlecha) return;
                    const punto = puntoDelLienzo(e);
                    const origen = posicionEnLienzo(arrastreFlecha.desde);
                    // Un temblor de la mano no es un arrastre.
                    if (Math.hypot(punto.x - origen.x, punto.y - origen.y) > 6) arrastroRef.current = true;
                    setArrastreFlecha(prev => prev ? { desde: prev.desde, hasta: punto } : null);
                },
                onPointerUp: (e) => {
                    if (!arrastreFlecha) return;
                    const destino = notaMasCercana(puntoDelLienzo(e));
                    if (arrastroRef.current && destino) conectarEnRecorrido(arrastreFlecha.desde, destino);
                    setArrastreFlecha(null);
                },
                onPointerCancel: () => { arrastroRef.current = false; setArrastreFlecha(null); }
            });

            /* --- LO QUE SE PUEDE HACER CON UNA FLECHA YA TRAZADA -------------
             * El segmento `i` va de `path[i]` a `path[i+1]`. Sobre una lista,
             * «borrar esta flecha» admite dos lecturas útiles y las dos se
             * ofrecen, en vez de elegir por el usuario. */
            const recorridoParaEditar = () => (
                pathManual || window.KharoTheory.buildNotePath(notasDelMapa(), pathCriterio, opcionesDelRecorrido())
            );

            /* El índice `i` se guardó en `menuFlecha` en el momento del clic
             * derecho, y el recorrido puede haber cambiado debajo antes de que
             * se elija una opción: una nota borrada, la ventana movida, el modo
             * cambiado. Entonces `base[i + 1]` es `undefined`, y `invertirSaltoEn`
             * lo metía tal cual en la lista: el render moría al pedirle su
             * posición a una nota que no existe. */
            const flechaSigueAhi = (base, i) => (
                Array.isArray(base) && i >= 0 && i + 1 < base.length
            );

            /* Aplica el resultado de una operación del menú. Hace dos cosas que
             * antes no se hacían.
             *
             * Pasa por `sanearRecorrido`, así que una operación no puede dejar
             * el recorrido apuntando a notas que ya no están.
             *
             * Y si el resultado es igual a lo que había y el recorrido era
             * automático, lo deja automático. Las tres operaciones que tiraban
             * de `recorridoParaEditar` congelaban el automático en `pathManual`
             * como efecto colateral, incluso cuando no cambiaban nada: abrir un
             * menú y elegir algo que no hace nada no debería cambiar en qué
             * estado está el recorrido. */
            const aplicarAlRecorrido = (base, siguiente) => {
                setMenuFlecha(null);
                const { recorrido } = window.KharoTheory.sanearRecorrido(siguiente, notasDelMapa());
                const igual = !pathManual && recorrido && recorrido.length === base.length &&
                    recorrido.every((p, j) => window.KharoTheory.samePosition(p, base[j]));
                if (igual) return;
                setPathManual(recorrido);
            };

            /* Y si la flecha ya no está, se dice en vez de no hacer nada: un
             * menú que se cierra sin efecto se lee como que la app se ha
             * quedado colgada. */
            const flechaPerdida = () => {
                setMenuFlecha(null);
                showToast("Esa flecha ya no está");
            };

            const quitarDestinoDeFlecha = (i) => {
                const base = recorridoParaEditar();
                if (!flechaSigueAhi(base, i)) return flechaPerdida();
                aplicarAlRecorrido(base, base.filter((_, j) => j !== i + 1));
            };

            const cortarRecorridoEn = (i) => {
                const base = recorridoParaEditar();
                if (!flechaSigueAhi(base, i)) return flechaPerdida();
                aplicarAlRecorrido(base, base.slice(0, i + 1));
            };

            const invertirSaltoEn = (i) => {
                const base = recorridoParaEditar();
                if (!flechaSigueAhi(base, i)) return flechaPerdida();
                const siguiente = base.slice();
                const guardado = siguiente[i];
                siguiente[i] = siguiente[i + 1];
                siguiente[i + 1] = guardado;
                aplicarAlRecorrido(base, siguiente);
            };

            const invertirRecorrido = () => {
                const base = recorridoParaEditar();
                aplicarAlRecorrido(base, base.slice().reverse());
            };

            /* --- EL ATAJO: del mástil a un ejercicio ----------------------
             * Hace una foto de la digitación con su recorrido y la mete como un
             * paso más. Es aquí donde se monta la digitación, así que obligar a
             * rehacerla en el otro apartado sería pedirla dos veces.
             * -------------------------------------------------------------- */
            /* 0.2: el paso se fabrica aquí y se manda donde diga el diálogo
             * «¿Adónde va?» (confirmarMandar). */
            const crearPasoDelMastil = (nombre) => {
                // Con una tríada fijada en Escalas, lo que se manda es ESA tríada.
                const triada = triadaFijada();
                if (triada && triada.posiciones.length === 0) {
                    showToast("Esa tríada no cae en la ventana que se está viendo");
                    return null;
                }
                if (triada) return { ...pasoDeTriada(triada, triada.posiciones), ...(nombre ? { nombre } : {}) };

                const recorrido = recorridoActual();
                if (recorrido.length === 0) {
                    showToast("No hay notas que practicar en esta ventana");
                    return null;
                }
                const preset = appMode === "arpeggio"
                    ? ARPEGGIO_PRESETS.find(x => x.id === arpeggioType)
                    : SCALE_PRESETS.find(x => x.id === scaleType);
                const raiz = appMode === "arpeggio" ? arpeggioRoot : scaleRoot;
                const esLibre = appMode === "free";
                const paso = Song.createExerciseStep({
                    tipo: esLibre ? "libre" : (appMode === "scale" ? "escala" : "arpegio"),
                    nombre: nombre || (esLibre
                        ? `Libre · ${recorrido.length} notas`
                        : NOTE_NAMES[raiz] + " " + (preset ? preset.name : "")),
                    instrument, tuning, tuningMidi,
                    startingFret, numFrets,
                    root: esLibre ? null : raiz,
                    presetId: esLibre ? null : (appMode === "scale" ? scaleType : arpeggioType),
                    path: recorrido,
                    // El sweep ya no es sólo de arpegios: una escala tocada con
                    // economy picking cruza cuerdas con la misma pasada de púa.
                    sweep: arpSweep
                });
                return { ...paso, escena: escenaDelEstudio() };
            };

            const crearPasoDeEjercicio = () => {
                const recorrido = recorridoActual();
                if (recorrido.length === 0) {
                    showToast("No hay notas que practicar en esta ventana");
                    return;
                }

                const preset = appMode === "arpeggio"
                    ? ARPEGGIO_PRESETS.find(x => x.id === arpeggioType)
                    : SCALE_PRESETS.find(x => x.id === scaleType);
                const raiz = appMode === "arpeggio" ? arpeggioRoot : scaleRoot;

                /* Un paso LIBRE no guarda ni tónica ni preset: las notas las has
                 * elegido tú y no salen de ninguna fórmula. Guardar un `root`
                 * cualquiera haría que la ficha coloreara como tónica una nota
                 * que nadie ha señalado. */
                const esLibre = appMode === "free";
                const paso = Song.createExerciseStep({
                    tipo: esLibre ? "libre" : (appMode === "scale" ? "escala" : "arpegio"),
                    nombre: esLibre
                        ? `Libre · ${recorrido.length} notas`
                        : NOTE_NAMES[raiz] + " " + (preset ? preset.name : ""),
                    instrument, tuning, tuningMidi,
                    startingFret, numFrets,
                    root: esLibre ? null : raiz,
                    presetId: esLibre ? null : (appMode === "scale" ? scaleType : arpeggioType),
                    path: recorrido,
                    // El sweep ya no es sólo de arpegios: una escala tocada con
                    // economy picking cruza cuerdas con la misma pasada de púa.
                    sweep: arpSweep
                });

                setExercise(prev => ({ ...prev, pasos: [...prev.pasos, paso] }));
                setAppView("exercise");
                setOpenPanel(null);
                showToast(`«${paso.nombre}» añadido al ejercicio`);
            };

            /* El camino de vuelta: abrir un paso en el mástil para retocarlo.
             * Un ejercicio que no se puede corregir obliga a rehacerlo entero. */
            const cargarPasoEnMastil = (paso) => {
                /* Por lo mismo que `loadPreset`, y por una razón más: el efecto
                 * de `[appMode]` limpia el recorrido al cambiar de modo, y aquí
                 * el recorrido es justo lo que se está restaurando. */
                restaurando.current = true;
                setInstrument(paso.instrument);
                setTuning(paso.tuning.slice());
                setTuningMidi(paso.tuningMidi);
                setStartingFret(clampStartingFret(paso.startingFret));
                setNumFrets(clampNumFrets(paso.numFrets));
                /* Un paso libre no dice qué escala ni qué arpegio dibujar,
                 * porque no salió de ninguno: se abre en modo libre y lo que se
                 * ve es exactamente su recorrido. */
                if (paso.tipo === "libre") {
                    /* Libre dejo de ser un interruptor y paso a ser una pestana:
                     * el estado que lo dice es `appMode`. `setModoLibre` murio
                     * con la mudanza y se llevo por delante todo el camino de
                     * vuelta desde Ejercicios. */
                    setAppMode("free");
                    setEditandoPath(true);

                    /* Un paso libre no sale de ninguna formula: sus notas SON su
                     * recorrido, y el mastil hay que reconstruirlo desde `path`.
                     * Sin esto el paso se abria vacio, con las flechas apuntando
                     * a notas que no se dibujan en ningun sitio.
                     *
                     * Las dos mitades van a sitios distintos, que es como
                     * `notasDelMapa` lee Libre: el traste 0 es una cuerda al aire
                     * y vive en `stringStatesLibre`; lo pisado vive en `dotsLibre`.
                     * Y una posicion repetida en el recorrido -una nota pedal- es
                     * un solo punto en el mastil. */
                    const cuerdas = getInstrument(paso.instrument).strings;
                    const pisadas = [];
                    paso.path.forEach(p => {
                        if (p.f === 0) return;
                        if (pisadas.some(n => n.s === p.s && n.f === p.f)) return;
                        pisadas.push({ s: p.s, f: p.f, finger: "" });
                    });
                    setDotsLibre(pisadas);
                    setStringStatesLibre(Array.from({ length: cuerdas }, (_, s) =>
                        paso.path.some(p => p.f === 0 && p.s === s) ? "open" : "none"
                    ));
                } else {
                    setAppMode(paso.tipo === "escala" ? "scale" : "arpeggio");
                    if (paso.tipo === "escala") { setScaleRoot(paso.root); setScaleType(paso.presetId); }
                    else { setArpeggioRoot(paso.root); setArpeggioType(paso.presetId); }
                }
                setPathManual(paso.path.map(pos => ({ ...pos })));
                setShowPath(true);
                setAppView("studio");
                showToast(`«${paso.nombre}» abierto en el mástil`);
            };

            const reiniciarRecorrido = () => {
                setPathManual(null);
                showToast("Recorrido automático restablecido");
            };

            // --- REPRODUCCIÓN SECUENCIAL DE AUDIO EN CADENA (PLAYBACK ENGINE) ---
            const triggerStrumOrSequence = () => {
                if (isPlayingSequence) return;
                synthInstance.init();

                let notesToPlay = [];

                if (appMode === "chord") {
                    for (let s = 0; s < numStrings; s++) {
                        const state = stringStates[s];
                        if (state === "muted") continue;

                        const baseMidi = stringBaseMIDI(s);
                        
                        const dot = dots.find(d => d.s === s);
                        if (dot) {
                            notesToPlay.push({ s, f: dot.f, midi: fretToMidi(baseMidi, startingFret, dot.f) });
                            continue;
                        }

                        const barre = barres.find(b => s >= b.fromString && s <= b.toString);
                        if (barre) {
                            notesToPlay.push({ s, f: barre.fret, midi: fretToMidi(baseMidi, startingFret, barre.fret) });
                            continue;
                        }

                        if (state === "open") {
                            // Sólo suena si está marcada al aire. Antes también
                            // sonaban las `none` —las que el usuario aún no ha
                            // decidido—, y entonces el acorde no sonaba como se
                            // llamaba: el análisis las ignoraba y el rasgueo no.
                            // La regla vive ahora en chordVoicingToMidi.
                            //
                            // Al aire = cejuela de la digitación, y la digitación
                            // se desplaza entera con la ventana.
                            notesToPlay.push({ s, f: 0, midi: fretToMidi(baseMidi, startingFret, 0) });
                        }
                    }
                } else {
                    /* Escalas y arpegios suenan EN EL ORDEN DEL RECORRIDO, el
                     * mismo que dibujan las flechas. Antes se ordenaba por
                     * altura y se descartaban las alturas repetidas, así que la
                     * misma nota en dos cuerdas sonaba una sola vez y el oído
                     * no seguía al dibujo. Lo que ves es lo que suena. */
                    notesToPlay = recorridoActual().map(p => ({
                        s: p.s,
                        f: p.f,
                        // Aquí una cuerda al aire es literalmente la cuerda al
                        // aire: el diagrama es un MAPA del mástil, no una forma
                        // que se desplace con la ventana.
                        midi: p.f === 0
                            ? stringBaseMIDI(p.s)
                            : fretToMidi(stringBaseMIDI(p.s), startingFret, p.f)
                    }));
                }

                if (notesToPlay.length === 0) {
                    showToast("No hay notas activas para reproducir");
                    return;
                }

                setIsPlayingSequence(true);

                /* Un acorde se rasguea —las cuerdas casi a la vez— y una escala
                 * se recorre a tempo. Son dos gestos distintos y por eso el
                 * paso entre notas no es el mismo. */
                const paso = appMode === "chord" ? separacionRasgueo : segundosPorCorchea;

                notesToPlay.forEach((item, index) => {
                    const delay = index * paso;
                    synthInstance.playNote(item.midi, 1.1, delay);

                    setTimeout(() => {
                        lanzarOnda(item.s, item.f);
                    }, delay * 1000);
                });

                setTimeout(() => {
                    setIsPlayingSequence(false);
                }, notesToPlay.length * paso * 1000 + 400);
            };

            /* --- LEYENDA DINÁMICA DE INTERVALOS ---------------------------
             * Los datos se calculan aparte porque hay dos presentaciones: la
             * columna lateral de escritorio y la tira de fichas de móvil, donde
             * una columna no cabe sin comerse el mástil.
             * -------------------------------------------------------------- */
            const DEGREE_NAMES = [
                "Tónica", "Segunda menor", "Segunda mayor", "Tercera menor", "Tercera mayor",
                "Cuarta justa", "Quinta disminuida", "Quinta justa", "Sexta menor", "Sexta mayor",
                "Séptima menor", "Séptima mayor"
            ];
            // 0.9: la función en corto, para la leyenda (la larga queda en el title).
            const DEGREE_CORTOS = [
                "Tónica", "2ª menor", "2ª mayor", "3ª menor", "3ª mayor",
                "4ª justa", "5ª dism.", "5ª justa", "6ª menor", "6ª mayor",
                "7ª menor", "7ª mayor"
            ];

            const getLegendItems = () => {
                // Ni Acordes ni Libre tienen fórmula: sin tónica declarada no hay
                // grados que listar, y una leyenda de intervalos ahí es una
                // lectura inventada.
                if (appMode === "chord" || appMode === "free") return [];

                const rootPitch = appMode === "scale" ? scaleRoot : arpeggioRoot;
                const activeIntervals = appMode === "scale" ? getActiveScaleIntervals() : getActiveArpeggioIntervals();

                const items = [];
                activeIntervals.forEach((isActive, semitoneOffset) => {
                    if (isActive) {
                        const degreeStr = INTERVAL_DEGREES[semitoneOffset];
                        items.push({
                            semis: semitoneOffset,
                            degreeStr,
                            degreeName: DEGREE_NAMES[semitoneOffset],
                            degreeCorto: DEGREE_CORTOS[semitoneOffset],
                            noteName: NOTE_NAMES[(rootPitch + semitoneOffset) % 12],
                            color: getIntervalColor(degreeStr)
                        });
                    }
                });
                return items;
            };

            // Tira horizontal para móvil: el mismo dato en una fila que se
            // desliza, en vez de una columna que roba alto al diagrama.
            /* 0.11: en el teléfono la tira ocupaba una fila entera y se cortaba;
             * ahora es un botón «Grados» que despliega la lista. Entre 768 y
             * 1279 px sigue la tira. */
            const renderLegendStrip = () => {
                if (appMode === "chord" || appMode === "free" || !showLegend) return null;
                const chip = (item, idx) => (
                    <span key={idx} class="k-chip shrink-0" title={item.degreeName}>
                        <span
                            class="k9-grado__bola k9-grado__bola--chica"
                            style={{ backgroundColor: item.color, color: tintaLegibleSobre(item.color) }}
                        >
                            {item.noteName}
                        </span>
                        {item.degreeCorto}
                    </span>
                );
                return (
                    <React.Fragment>
                        <div class="k-strip hidden md:flex xl:hidden w-full shrink-0 gap-1.5 pb-1">
                            {getLegendItems().map(chip)}
                        </div>
                        <div class="k12-grados md:hidden">
                            <button
                                type="button"
                                class={`k-chip k12-grados__boton${gradosMovil ? " k12-grados__boton--abierto" : ""}`}
                                aria-expanded={gradosMovil}
                                aria-haspopup="true"
                                onClick={() => setGradosMovil(v => !v)}
                            >
                                <Icono nombre="estilo" tam={14} />
                                Grados
                                <span aria-hidden="true">▾</span>
                            </button>
                            {gradosMovil && (
                                <React.Fragment>
                                    <div class="fixed inset-0 z-40" onClick={() => setGradosMovil(false)} aria-hidden="true" />
                                    <div class="k12-grados__lista" role="list" aria-label="Grados de la escala">
                                        {getLegendItems().map((item, idx) => (
                                            <span key={idx} role="listitem" class="k12-grados__item">
                                                <span
                                                    class="k9-grado__bola k9-grado__bola--chica"
                                                    style={{ backgroundColor: item.color, color: tintaLegibleSobre(item.color) }}
                                                >
                                                    {item.noteName}
                                                </span>
                                                <span>{item.degreeName || item.degreeCorto}</span>
                                            </span>
                                        ))}
                                    </div>
                                </React.Fragment>
                            )}
                        </div>
                    </React.Fragment>
                );
            };

            /* 0.10: los grados, en un círculo del tamaño del diagrama: las doce
             * notas como un reloj con la tónica arriba; las de la escala con su
             * bola (la nota dentro) y su función fuera del aro. (La escalera de la
             * 0.10 se probó y se quitó.) */
            const renderIntervalLegend = () => {
                if (appMode === "chord" || appMode === "free" || !showLegend) return null;
                const items = getLegendItems();

                return (
                    <div class="k9-grados k10-grados-circulo hidden xl:block k-fill-90 border k-stroke rounded-2xl p-3 shrink-0 shadow-lg self-auto transition-all">
                        <h4 class="k9-grados__titulo">
                            <span>Grados</span>
                            <BotonCerrar onClick={() => setShowLegend(false)} title="Ocultar los grados" />
                        </h4>
                        {(() => {
                            /* El círculo: las doce notas a partir de la tónica, como un
                             * reloj. Las de la escala con su bola y su función fuera
                             * del aro; las demás, un punto. El polígono que las une es
                             * la forma de la escala. */
                            const activos = new Map(items.map(it => [it.semis, it]));
                            const C = 108, R = 62, RT = 90;
                            const pos = (iv, r) => {
                                const a = iv / 12 * 2 * Math.PI;
                                return [C + r * Math.sin(a), C - r * Math.cos(a)];
                            };
                            const forma = items.map(it => pos(it.semis, R).join(",")).join(" ");
                            return (
                                <svg class="k10-circulo" viewBox="-24 -6 264 228" width="100%" role="img"
                                     aria-label={`Grados: ${items.map(it => `${it.noteName} ${it.degreeName}`).join(", ")}`}>
                                    <circle cx={C} cy={C} r={R} fill="none" class="k10-circulo__aro" />
                                    {items.length > 2 && <polygon points={forma} class="k10-circulo__forma" />}
                                    {Array.from({ length: 12 }, (_, iv) => {
                                        const it = activos.get(iv);
                                        const [x, y] = pos(iv, R);
                                        if (!it) return <circle key={iv} cx={x} cy={y} r="3" class="k10-circulo__punto" />;
                                        const [lx, ly] = pos(iv, RT);
                                        return (
                                            <g key={iv}>
                                                <title>{it.degreeName}</title>
                                                <circle cx={x} cy={y} r="14" fill={it.color} />
                                                <text x={x} y={y + 4.5} textAnchor="middle" class="k10-circulo__nota" fill={tintaLegibleSobre(it.color)}>{it.noteName}</text>
                                                <text x={lx} y={ly + 3.5} textAnchor="middle" class="k10-circulo__funcion">{it.degreeCorto}</text>
                                            </g>
                                        );
                                    })}
                                </svg>
                            );
                        })()}
                    </div>
                );
            };

            // --- GEOMETRÍA DEL DIAGRAMA (calculada en render-core.js) ---
            const {
                width, height,
                paddingTop, paddingBottom, paddingLeft, paddingRight,
                gridWidth, gridHeight,
                stringSpacing,
                fretWeights, fretHeights, fretYPositions
            } = computeDiagramGeometry({
                numStrings,
                numFrets,
                startingFret,
                dotRadius: dotRadiusStyle
            });

            const dynamicTitleFontSize = computeTitleFontSize(chordName);

            /* --- DIBUJO DEL RECORRIDO -------------------------------------
             *
             * Une las notas en el orden en que se tocan. Se dibuja aquí, y no
             * en un div encima, porque forma parte del diagrama: lo que se ve
             * es lo que se exporta.
             *
             * Cada segmento se recorta a la altura del punto para que la línea
             * no se meta debajo de la nota y la punta de flecha quede visible.
             * -------------------------------------------------------------- */
            /* --- LA Y DE UNA CASILLA, O NADA --------------------------------
             *
             * `fretYPositions` tiene `numFrets + 1` entradas. Con una nota en un
             * traste que ya no se dibuja, `fretYPositions[f]` es `undefined` y
             * toda la aritmética sale `NaN`.
             *
             * Lo malo no era el error de consola: la nota desaparecía de la
             * vista pero SEGUÍA contando —entraba en el análisis del acorde,
             * sonaba al rasguear, y viajaba en el SVG exportado con `cy="NaN"`—.
             * El fallo silencioso, por el otro extremo.
             *
             * El clamp del stepper impide llegar aquí; esto es el cinturón, para
             * que ningún camino que no hayamos previsto —cargar un preset, abrir
             * un paso, restaurar una foto— escriba un `NaN` en el archivo.
             * ---------------------------------------------------------------- */
            const yDeTraste = (f) => {
                // El traste 0 es la cuerda al aire, que se dibuja sobre la cejuela.
                if (f === 0) return paddingTop - 20;
                const arriba = fretYPositions[f - 1];
                const abajo = fretYPositions[f];
                if (arriba === undefined || abajo === undefined) return null;
                return arriba + (abajo - arriba) / 2;
            };

            const posicionEnLienzo = (p) => ({
                x: paddingLeft + p.s * stringSpacing,
                y: yDeTraste(p.f)
            });

            /* El dibujo del recorrido (`renderNotePath`) se mudó a
             * `DiagramaKharo`, que lo usan también las fichas de Ejercicios. */

            /* --- LOS ANILLOS DE LAS TRÍADAS ---------------------------------
             *
             * Se calcula UNA vez por render y no por punto: son siete grados
             * por hasta veinticuatro posiciones, y volver a cruzarlo dentro
             * del bucle de notas lo convertía en un cuadrado.
             * --------------------------------------------------------------- */
            /* Con menos de siete notas no hay terceras que apilar, así que no
             * hay grados. `diatonicChords` ya lo dice devolviendo [], pero el
             * interruptor tiene que saberlo ANTES de encenderse: ofrecerlo y
             * que no pase nada es peor que no ofrecerlo. */
            const hayTriadasEnLaEscala = appMode === "scale" && window.KharoTheory.diatonicChords(
                scaleRoot,
                getActiveScaleIntervals().map((activo, i) => activo ? i : -1).filter(i => i >= 0)
            ).length > 0;

            const triadasVisibles = triadasDiatonicas();

            // La tríada que está fijada en la tira, si la hay.
            const triadaFijada = () => (appMode === "scale" && scaleTriads && gradoFijado !== null)
                ? (triadasVisibles.find(x => x.grado === gradoFijado) || null)
                : null;

            const posicionesDelGradoSenalado = (() => {
                if (gradoTriada === null) return null;
                const g = triadasVisibles.find(x => x.grado === gradoTriada);
                if (!g) return null;
                return new Set(g.posiciones.map(p => `${p.s}-${p.f}`));
            })();

            /* Con un grado señalado, lo que no es suyo se apaga. Es lo que
             * deja VER la tríada dentro de la escala en vez de buscarla. */
            const opacidadPorTriada = (s, f) => (
                posicionesDelGradoSenalado && !posicionesDelGradoSenalado.has(`${s}-${f}`) ? OPACIDAD_FUERA_DE_TRIADA : 1
            );

            /* --- LA ENVOLVENTE DE CADA TRÍADA -------------------------------
             *
             * Una mancha que RODEA la tríada entera, no un aro por nota. La
             * primera versión marcaba cada nota por separado y eso contestaba
             * «esta nota es de vi», que no es la pregunta: la pregunta es dónde
             * está la tríada en el mástil, y para verla como una cosa hay que
             * dibujarla como una cosa.
             *
             * Las notas del grado se agrupan por CERCANÍA —cuerdas contiguas y
             * como mucho dos trastes de separación—, que es lo que la mano
             * alcanza sin moverse. Un grado suele dar dos o tres manchas en la
             * ventana: las posiciones donde ese acorde se toca.
             *
             * No se exige una nota por cuerda. Eso es la condición del sweep y
             * vive en Arpegios (§16); aquí se trata de ver la zona.
             * --------------------------------------------------------------- */



            /* Las envolventes (`renderEnvolventesDeTriadas`) también viven ya
             * en `DiagramaKharo`: la escena las trae en `envolventes`. */

            /* La tira de grados, pegada al mástil. Es el control PRIMARIO y no
             * un adorno: las envolventes son tenues y en un teléfono no existe
             * «pasar el ratón por encima», así que la única forma fiable de
             * aislar una tríada en cualquier pantalla es tocar su ficha.
             *
             * TRES GESTOS, TRES COSAS DISTINTAS:
             *
             *   pasar por encima   la enseña mientras el ratón esté ahí
             *   clic               la FIJA, y se queda puesta al apartarse
             *   clic derecho       abre el menú: verla como arpegio o mandarla
             *                      a practicar
             *
             * Antes el clic saltaba directamente a Arpegios, y eso hacía que
             * mirar una tríada con calma —que es para lo que sirve esto— fuera
             * imposible con el dedo: el primer toque la enseñaba y el segundo
             * te sacaba de la pantalla. Fijar y actuar son cosas distintas y
             * ahora son gestos distintos.
             */
            /* 0.10: desde 768 px las tríadas van en COLUMNA a la izquierda del
             * diagrama, como botones rectangulares (`lateral`); en el teléfono
             * siguen en la tira de arriba, porque al lado le quitarían ancho al
             * mástil. Mismo comportamiento en las dos: pasar = señalar, clic =
             * fijar, clic derecho o pulsación larga = el menú de la tríada. */
            const piezaTriadas = (lateral) => {
                if (appMode !== "scale" || !scaleTriads || triadasVisibles.length === 0) return null;

                return (
                    <div class={lateral ? "k10-triadas hidden md:flex" : "w-full shrink-0 k-strip md:hidden"}>
                        <div
                            class={lateral ? "k10-triadas__col" : "flex items-center gap-1.5 px-1 py-1"}
                            // Al salir se vuelve a la que esté FIJADA, no a nada:
                            // si no, fijar una y apartar el ratón la apagaría.
                            onMouseLeave={() => setGradoTriada(gradoFijado)}
                        >
                            {lateral && <span class="k10-triadas__rot" id="k10-elige-triada">Tríadas</span>}
                            <div role="radiogroup" {...(lateral ? { "aria-labelledby": "k10-elige-triada" } : { "aria-label": "Tríadas de la escala" })} class={lateral ? "k10-triadas__lista" : "flex items-center gap-1.5"}>
                            {/* En el teléfono no va «Todas»: tocar la tríada fijada la suelta. */}
                            {lateral && <button
                                type="button"
                                role="radio"
                                aria-checked={gradoFijado === null}
                                onMouseEnter={() => setGradoTriada(null)}
                                onClick={() => { setGradoFijado(null); setGradoTriada(null); }}
                                class={lateral ? "k10-triada" : "k-chip shrink-0"}
                                style={{
                                    cursor: 'pointer',
                                    border: '1.5px solid var(--k-border)',
                                    backgroundColor: gradoFijado === null ? 'var(--k-text)' : 'transparent',
                                    color: gradoFijado === null ? 'var(--k-bg)' : 'inherit'
                                }}
                                title="Ver las siete a la vez, flojas"
                            >
                                Todas
                            </button>}
                            {triadasVisibles.map((g, gi) => {
                                const color = DEFAULT_STYLE.triadRingColors[gi % DEFAULT_STYLE.triadRingColors.length];
                                const senalada = gradoTriada === g.grado;
                                const fijada = gradoFijado === g.grado;
                                return (
                                    <button
                                        key={g.grado}
                                        type="button"
                                        role="radio"
                                        aria-checked={fijada}
                                        onMouseEnter={() => setGradoTriada(g.grado)}
                                        onFocus={() => setGradoTriada(g.grado)}
                                        onClick={() => {
                                            // En el teléfono no hay «Todas»: tocar la fijada la suelta.
                                            const soltar = !lateral && gradoFijado === g.grado;
                                            setGradoFijado(soltar ? null : g.grado);
                                            setGradoTriada(soltar ? null : g.grado);
                                        }}
                                        onContextMenu={(e) => {
                                            e.preventDefault();
                                            setGradoTriada(g.grado);
                                            setMenuTriada({ grado: g.grado, x: e.clientX, y: e.clientY });
                                        }}
                                        {...crearPulsacionLarga(pulsoLargoRef, (x, y) => { setGradoTriada(g.grado); setMenuTriada({ grado: g.grado, x, y }); })}
                                        class={lateral ? "k10-triada" : "k-chip shrink-0"}
                                        style={{
                                            cursor: 'pointer',
                                            border: `1.5px solid ${color}`,
                                            outline: fijada ? `2px solid ${color}` : 'none',
                                            outlineOffset: '1px',
                                            backgroundColor: senalada ? color : 'transparent',
                                            color: senalada ? '#ffffff' : 'inherit'
                                        }}
                                        title={`${g.romano} · ${g.triada}. Clic derecho o mantenla pulsada para abrirla en Arpegios o mandarla a Ejercicios`}
                                    >
                                        <strong>{g.romano}</strong>
                                        <span class={lateral ? "k10-triada__nombre" : "ml-1 opacity-70"}>{g.triada}</span>
                                    </button>
                                );
                            })}
                            </div>

                            {/* El mismo menú, para quien no tiene clic derecho.
                                En un teléfono, sin esto las dos acciones no
                                existirían. Sale sólo en la ficha fijada, para no
                                repetir siete veces el mismo botón. */}
                            {gradoFijado !== null && (
                                <button
                                    onClick={(e) => setMenuTriada({ grado: gradoFijado, x: e.clientX, y: e.clientY })}
                                    class={lateral ? "k10-triada k10-triada--mandar" : "k-btn k-btn--outline k-btn--touch shrink-0 k-text-sm px-2.5 py-1.5"}
                                    title="Abrirla en Arpegios o mandarla a Ejercicios"
                                >
                                    Mandar…
                                </button>
                            )}
                        </div>
                    </div>
                );
            };

            /* --- LA ESCENA DEL ESTUDIO (0.2, cuarta vuelta) ------------------
             * Lo que hay en el mástil, como datos: lo dibuja `DiagramaKharo`
             * aquí y en las fichas de Ejercicios, que guardan la suya.
             *
             * `op` deja pedir otra versión de lo mismo sin tocar el estado:
             * al mandar una tríada se resalta lo que se manda (`resaltar`),
             * sólo su mancha (`envolventes`) y sin flechas (`recorrido`). */
            const escenaDelEstudio = (op = {}) => {
                const resaltar = op.resaltar !== undefined ? op.resaltar : posicionesDelGradoSenalado;
                const opacidad = (s, f) => (resaltar && !resaltar.has(`${s}-${f}`) ? OPACIDAD_FUERA_DE_TRIADA : 1);

                let alAire;
                if (appMode === "scale") {
                    alAire = generateScaleOpenNotes().map(n => ({ s: n.s, nota: { etiqueta: n.label, grado: n.degreeStr, opacidad: opacidad(n.s, 0) } }));
                } else if (appMode === "arpeggio") {
                    alAire = generateArpeggioOpenNotes().map(n => ({ s: n.s, nota: { etiqueta: n.label, grado: n.degreeStr } }));
                } else {
                    alAire = alAireDeDigitacion({
                        stringStates: stringStatesActivos.slice(0, numStrings),
                        tuning, startingFret,
                        modo: chordDisplayMode,
                        raiz: detectedRootSemi
                    });
                }

                let mapa = null;
                if (appMode === "free") {
                    const recorrido = recorridoActual() || [];
                    mapa = {
                        tipo: "libre",
                        notas: dotsLibre.map(dot => {
                            const pitch = (parseNoteToSemi(tuning[dot.s]) + startingFret + dot.f - 1) % 12;
                            const orden = recorrido.findIndex(p => p.s === dot.s && p.f === dot.f);
                            return { s: dot.s, f: dot.f, etiqueta: NOTE_NAMES[pitch], grado: null, pendiente: showPath && orden === -1 };
                        })
                    };
                } else if (appMode === "scale") {
                    mapa = {
                        tipo: "escala",
                        notas: generateScaleRenderDots().map(dot => ({ s: dot.s, f: dot.f, etiqueta: dot.label, grado: dot.degreeStr, opacidad: opacidad(dot.s, dot.f) }))
                    };
                } else if (appMode === "arpeggio") {
                    mapa = {
                        tipo: "arpegio",
                        notas: arpeggioDotsVisibles().map(dot => ({ s: dot.s, f: dot.f, etiqueta: dot.label, grado: dot.degreeStr, tap: !!dot.tap }))
                    };
                }

                let envolventes = op.envolventes !== undefined ? op.envolventes : null;
                if (op.envolventes === undefined && triadasVisibles.length > 0) {
                    envolventes = triadasVisibles.map(g => ({
                        color: triadasVisibles.indexOf(g),
                        opacidad: gradoTriada === null ? 0.09 : (gradoTriada === g.grado ? 0.36 : 0.03),
                        zonas: zonasDeUnGrado(g.posiciones)
                    }));
                }

                let recorrido = null;
                if (op.recorrido !== undefined) {
                    recorrido = op.recorrido;
                } else if (showPath && appMode !== "chord") {
                    const r = recorridoActual();
                    if (r.length >= 2) recorrido = { puntos: r.map(p => ({ s: p.s, f: p.f })), sweep: arpSweep };
                }

                return {
                    v: 1,
                    titulo: op.titulo !== undefined ? op.titulo : chordName,
                    numStrings, numFrets, startingFret,
                    afinacion: tuning.slice(0, numStrings),
                    numerosTraste: fretNumPosition,
                    orientacion: diagramaHorizontal ? "horizontal" : "vertical",
                    alAire,
                    envolventes,
                    mapa,
                    recorrido,
                    acorde: appMode === "chord"
                        ? acordeDeDigitacion({ dots, barres, tuning, startingFret, modo: chordDisplayMode, raiz: detectedRootSemi })
                        : null
                };
            };

            /* Lo que el estudio le añade al dibujo: manejadores y las capas del
             * gesto, todas `data-transient` (no viajan al archivo). Es una
             * función para que se lea al pintar, cuando todo está definido. */
            const interaccionDelEstudio = () => ({
                raiz: {
                    id: "chord-diagram-svg",
                    ref: svgRef,
                    class: "k-fretboard-fit shadow-2xl transition-all duration-300 select-none",
                    onTouchMove: handleTouchMove
                },
                idPiel: "kh-madera",

                // El halo del audio y la cejilla que se está arrastrando.
                sobreAfinacion: (g) => (
                    <React.Fragment>
                        {ondas.map(o => yDeTraste(o.f) !== null && (
                            <g key={o.id} data-transient="1" class="k5-onda" style={{ pointerEvents: "none" }}>
                                <circle cx={g.paddingLeft + o.s * g.stringSpacing} cy={yDeTraste(o.f)} fill="none" stroke={o.color} class="k5-onda__anillo" />
                                <circle cx={g.paddingLeft + o.s * g.stringSpacing} cy={yDeTraste(o.f)} fill="none" stroke={o.color} class="k5-onda__anillo k5-onda__anillo--eco" />
                            </g>
                        ))}
                        {appMode === "chord" && dragStart && dragCurrent && dragStart.f === dragCurrent.f && dragStart.s !== dragCurrent.s && yDeTraste(dragStart.f) !== null && (
                            <g data-transient="1">
                                <rect
                                    x={(g.paddingLeft + Math.min(dragStart.s, dragCurrent.s) * g.stringSpacing) - dotRadiusStyle}
                                    y={yDeTraste(dragStart.f) - dotRadiusStyle}
                                    width={Math.abs(dragCurrent.s - dragStart.s) * g.stringSpacing + dotRadiusStyle * 2}
                                    height={dotRadiusStyle * 2}
                                    rx={dotRadiusStyle}
                                    fill={baseFingerStyleColor}
                                    opacity="0.5"
                                    stroke={textStyleColor}
                                    strokeWidth="1"
                                />
                            </g>
                        )}
                    </React.Fragment>
                ),

                propsAlAire: (a) => {
                    if (appMode === "scale" || appMode === "arpeggio") return propsNotaDelMapa(a.s, 0);
                    if (a.nota) return { style: { cursor: 'pointer' }, onClick: () => { playSingleNoteAudio(a.s, 0); toggleStringState(a.s); } };
                    return { style: { cursor: 'pointer' }, onClick: () => toggleStringState(a.s) };
                },
                hijoMarca: (a, x, y) => <rect data-transient="1" x={x - 12} y={y - 12} width="24" height="24" fill="transparent" />,

                // Libre: el mástil entero es pulsable, por DEBAJO de las notas.
                sobreCuerdas: (g) => appMode === "free" && (
                    Array.from({ length: numStrings }).map((_, sIdx) => (
                        Array.from({ length: numFrets }).map((_, fIdx) => {
                            const fretNum = fIdx + 1;
                            const x = g.paddingLeft + sIdx * g.stringSpacing - g.stringSpacing / 2;
                            const y = g.fretYPositions[fIdx];
                            const alto = g.fretYPositions[fIdx + 1] - g.fretYPositions[fIdx];
                            const ancho = sIdx === 0 || sIdx === numStrings - 1 ? g.stringSpacing / 2 + 10 : g.stringSpacing;
                            const rectX = sIdx === 0 ? g.paddingLeft - 10 : x;

                            return (
                                <rect
                                    data-transient="1"
                                    key={`libre-${sIdx}-${fretNum}`}
                                    x={rectX}
                                    y={y}
                                    width={ancho}
                                    height={alto}
                                    fill="transparent"
                                    style={{ cursor: 'crosshair' }}
                                    onMouseDown={() => handleMouseDown(sIdx, fretNum)}
                                    onMouseEnter={() => handleMouseEnter(sIdx, fretNum)}
                                    onTouchStart={(e) => handleTouchStart(e, sIdx, fretNum)}
                                />
                            );
                        })
                    ))
                ),

                // Libre: la escala de guía, apagada y fuera del archivo.
                bajoNotas: (g) => appMode === "free" && guiaEscala && (
                    generateScaleRenderDots().map((dot, idx) => {
                        if (dotsLibre.some(d => d.s === dot.s && d.f === dot.f)) return null;
                        const x = g.paddingLeft + dot.s * g.stringSpacing;
                        const y = yDeTraste(dot.f);
                        if (y === null) return null;
                        return (
                            <circle
                                data-transient="1"
                                key={`guia-${idx}`}
                                cx={x}
                                cy={y}
                                r={dotRadiusStyle * 0.42}
                                fill={getIntervalColor(dot.degreeStr)}
                                opacity="0.4"
                                style={{ pointerEvents: 'none' }}
                            />
                        );
                    })
                ),

                /* 0.9: en Libre, tocar una nota la quita, igual que en Acordes.
                 * Ya no hay menú de clic derecho. Mientras se traza el recorrido
                 * a mano, el clic sigue siendo para el recorrido. */
                propsNota: (dot) => appMode === "free" && !modoAMano
                    ? {
                        style: { cursor: "pointer" },
                        onClick: (e) => { e.stopPropagation(); quitarNotaLibre(dot.s, dot.f); },
                        onContextMenu: (e) => e.preventDefault()
                    }
                    : propsNotaDelMapa(dot.s, dot.f),

                propsFlecha: () => ({
                    class: "k-flecha",
                    style: { "--k-flecha-grosor": lineWidthStyle + "px" }
                }),
                hijosFlecha: (i, numeroVisible, { x1, y1, x2, y2, mx, my }) => (
                    <React.Fragment>
                        <line
                            data-transient="1"
                            x1={x1} y1={y1} x2={x2} y2={y2}
                            stroke="transparent"
                            strokeWidth="12"
                            strokeLinecap="round"
                            pointerEvents="stroke"
                            style={{ cursor: "context-menu" }}
                            onContextMenu={(e) => {
                                e.preventDefault();
                                setMenuFlecha({ i, numero: numeroVisible, x: e.clientX, y: e.clientY });
                            }}
                            {...crearPulsacionLarga(pulsoLargoRef, (x, y) => setMenuFlecha({ i, numero: numeroVisible, x, y }))}
                        />
                        <g
                            data-transient="1"
                            class="k-flecha-mas"
                            style={{ cursor: "pointer" }}
                            onClick={(e) => {
                                e.stopPropagation();
                                setMenuFlecha({ i, numero: numeroVisible, x: e.clientX, y: e.clientY });
                            }}
                        >
                            <circle cx={mx} cy={my} r="9" fill="var(--k-accent)" />
                            <text
                                x={mx} y={my + 4}
                                {...(diagramaHorizontal ? { transform: `rotate(90 ${mx} ${my})` } : {})}
                                textAnchor="middle"
                                fill="var(--k-accent-ink)"
                                fontSize="12"
                                fontWeight="700"
                                pointerEvents="none"
                            >⋯</text>
                        </g>
                    </React.Fragment>
                ),

                // La flecha que estás trazando: del gesto, no del dibujo.
                sobreRecorrido: () => arrastreFlecha && (() => {
                    const desde = posicionEnLienzo(arrastreFlecha.desde);
                    return (
                        <g data-transient="1" pointerEvents="none">
                            <line
                                x1={desde.x} y1={desde.y}
                                x2={arrastreFlecha.hasta.x} y2={arrastreFlecha.hasta.y}
                                stroke={style.pathColor}
                                strokeWidth={lineWidthStyle}
                                strokeDasharray="4 3"
                                strokeLinecap="round"
                                opacity="0.6"
                            />
                            <circle
                                cx={arrastreFlecha.hasta.x}
                                cy={arrastreFlecha.hasta.y}
                                r="4"
                                fill={style.pathColor}
                                opacity="0.6"
                            />
                        </g>
                    );
                })(),

                propsCejilla: (idx) => ({ style: { cursor: 'pointer' }, onClick: () => removeBarre(idx) }),
                propsDedo: () => ({ style: { cursor: 'pointer' } }),

                // Acordes: la rejilla de toque, ENCIMA de todo.
                encima: (g) => appMode === "chord" && (
                    Array.from({ length: numStrings }).map((_, sIdx) => {
                        return Array.from({ length: numFrets }).map((_, fIdx) => {
                            const fretNum = fIdx + 1;
                            const x = g.paddingLeft + sIdx * g.stringSpacing - g.stringSpacing / 2;
                            const y = g.fretYPositions[fIdx];
                            const fretHeight = g.fretYPositions[fIdx + 1] - g.fretYPositions[fIdx];

                            const rectWidth = sIdx === 0 || sIdx === numStrings - 1 ? g.stringSpacing / 2 + 10 : g.stringSpacing;
                            const rectX = sIdx === 0 ? g.paddingLeft - 10 : x;

                            return (
                                <rect
                                    data-transient="1"
                                    key={`${sIdx}-${fretNum}`}
                                    x={rectX}
                                    y={y}
                                    width={rectWidth}
                                    height={fretHeight}
                                    fill="transparent"
                                    style={{ cursor: 'pointer' }}
                                    onMouseDown={() => handleMouseDown(sIdx, fretNum)}
                                    onMouseEnter={() => handleMouseEnter(sIdx, fretNum)}
                                    onTouchStart={(e) => handleTouchStart(e, sIdx, fretNum)}
                                />
                            );
                        });
                    })
                )
            });

            // --- EXPORT FUNCTIONS ---

            /* El diagrama listo para salir, sin lo que sólo existe mientras se
             * está usando la app.
             *
             * Hasta ahora dos de las tres exportaciones serializaban el nodo
             * VIVO, que era la garantía de que lo que ves es lo que te llevas.
             * Sigue siéndolo: lo único que se quita son los nodos marcados
             * `data-transient`, que no son parte del dibujo sino del gesto que
             * lo está editando —la línea fantasma mientras arrastras una
             * flecha—. Sin esto, exportar a media edición se llevaría un
             * garabato que no está en el diagrama. */
            const svgParaExportar = () => {
                const svgEl = document.getElementById("chord-diagram-svg");
                if (!svgEl) return null;
                const clon = svgEl.cloneNode(true);
                clon.querySelectorAll("[data-transient]").forEach(n => n.remove());

                /* Y la piel que NO es un nodo aparte, sino una clase o una
                 * variable colgada de un nodo que si se queda: el aro de «esto
                 * se arrastra» y el grosor que engorda la flecha al pasarle por
                 * encima. Sin la hoja de estilos no pintan nada, pero ensucian
                 * el archivo y —peor— lo hacen distinto segun en que modo
                 * estuvieras cuando exportaste. La obra no puede depender de
                 * eso. */
                /* Y la clase de la RAIZ, que es maquetacion pura y viajaba
                 * entera: `k-fretboard-fit shadow-2xl transition-all
                 * duration-300 select-none`. No pintaba nada en el archivo
                 * suelto —la hoja de estilos no viaja con el— pero hacia que
                 * el SVG exportado cambiara cada vez que se tocaba el layout
                 * de la app, que es justo lo que la regla de la piel y la obra
                 * prohibe. El `viewBox` y los atributos `width`/`height` se
                 * quedan: eso si es del dibujo. */
                clon.removeAttribute("class");

                clon.querySelectorAll(".k-nota-arrastrable, .k-flecha").forEach(n => {
                    n.classList.remove("k-nota-arrastrable", "k-flecha");
                    if (!n.getAttribute("class")) n.removeAttribute("class");
                    if (n.style) n.style.removeProperty("--k-flecha-grosor");
                    if (!n.getAttribute("style")) n.removeAttribute("style");
                });

                return clon;
            };

            const exportPNG = async () => {
                const svgEl = svgParaExportar();
                if (!svgEl) return;
                await incrustarFuente(svgEl, fontFamilyStyle);
                const svgData = new XMLSerializer().serializeToString(svgEl);
                const scale = 3;
                const canvas = document.createElement("canvas");
                // Las medidas del SVG que se exporta: en horizontal van giradas.
                canvas.width = (parseFloat(svgEl.getAttribute("width")) || width) * scale;
                canvas.height = (parseFloat(svgEl.getAttribute("height")) || height) * scale;
                const ctx = canvas.getContext("2d");
                const img = new Image();
                const svgBlob = new Blob([svgData], { type: "image/svg+xml;charset=utf-8" });
                const url = URL.createObjectURL(svgBlob);
                img.onload = () => {
                    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
                    URL.revokeObjectURL(url);
                    const a = document.createElement("a");
                    a.download = `${nombreArchivoExport.trim() || chordName || "diagrama"}_kharo.png`;
                    a.href = canvas.toDataURL("image/png");
                    a.click();
                    showToast("PNG descargado");
                };
                img.src = url;
            };

            const exportSVG = async () => {
                const svgEl = svgParaExportar();
                if (!svgEl) return;
                await incrustarFuente(svgEl, fontFamilyStyle);
                const svgData = new XMLSerializer().serializeToString(svgEl);
                const blob = new Blob([svgData], { type: "image/svg+xml;charset=utf-8" });
                const url = URL.createObjectURL(blob);
                const a = document.createElement("a");
                a.download = `${nombreArchivoExport.trim() || chordName || "diagrama"}_kharo.svg`;
                a.href = url;
                a.click();
                URL.revokeObjectURL(url);
                showToast("SVG descargado");
            };

            const exportSVGForIllustrator = async () => {
                const clone = svgParaExportar();
                if (!clone) return;
                await incrustarFuente(clone, fontFamilyStyle);
                clone.setAttribute("xmlns", "http://www.w3.org/2000/svg");
                clone.setAttribute("xmlns:xlink", "http://www.w3.org/1999/xlink");
                clone.setAttribute("version", "1.1");
                const svgData = '<?xml version="1.0" encoding="UTF-8"?>\n' + new XMLSerializer().serializeToString(clone);
                const blob = new Blob([svgData], { type: "image/svg+xml;charset=utf-8" });
                const url = URL.createObjectURL(blob);
                const a = document.createElement("a");
                a.download = `${nombreArchivoExport.trim() || chordName || "diagrama"}_kharo_ai.svg`;
                a.href = url;
                a.click();
                URL.revokeObjectURL(url);
                showToast("SVG para Illustrator descargado");
            };

            /* --- PIEZAS QUE CAMBIAN DE SITIO SEGÚN LA PANTALLA -------------
             *
             * En escritorio la barra de estado enseña todo en fila. En móvil
             * no cabe: apilada se comía un tercio de la pantalla, así que sólo
             * quedan el nombre y el botón de sonar, y lo demás se despliega con
             * el ⋯. Las piezas se declaran una vez y se colocan en los dos
             * sitios: duplicar el JSX es garantizar que se desincronicen.
             * --------------------------------------------------------------- */
            const piezaModosVista = (clase) => {
                if (!modoEditable) return null;
                /* «Grados» sólo en Acordes: se cuentan respecto a la fundamental
                 * del acorde detectado, y en Libre no hay acorde que detectar.
                 * En Libre el nombre de la nota va siempre puesto, así que la
                 * pieza no aparece. */
                if (appMode === "free") return null;
                const modos = [
                    { id: "diagram", label: "Diagrama" },
                    { id: "note", label: "Notas" },
                    { id: "degree", label: "Grados" }
                ];
                return (
                    <div class={`k-tabs ${clase || ""}`}>
                        {modos.map(m => (
                            <button
                                key={m.id}
                                onClick={() => setChordDisplayMode(m.id)}
                                class={`k-tab k-text-xs ${chordDisplayMode === m.id ? "k-tab--active" : ""}`}
                            >
                                {m.label}
                            </button>
                        ))}
                    </div>
                );
            };

            const piezaVaciar = (clase) => {
                if (!modoEditable) return null;
                return (
                    <button
                        onClick={() => { clearAll(); }}
                        class={`k-btn k-btn--outline k-btn--touch k-text-xs px-2.5 py-1.5 ${clase || ""}`}
                    >
                        Vaciar
                    </button>
                );
            };

            // El puente entre el mástil y la canción: guarda la digitación que
            // hay puesta para poder usarla luego en una progresión.
            const piezaGuardarAcorde = (clase) => {
                if (appMode !== "chord") return null;
                return (
                    <button
                        onClick={saveChordToLibrary}
                        class={`k-btn k-btn--primary k-btn--touch k-text-xs px-2.5 py-1.5 ${clase || ""}`}
                        title="Guardar esta digitación para usarla en una canción"
                    >
                        + Guardar acorde
                    </button>
                );
            };

            /* --- LEYENDA Y RECORRIDO, EN UN SOLO SITIO ---------------------
             * Estos dos bloques son idénticos en Escalas y en Arpegios, y
             * estaban COPIADOS palabra por palabra en los dos paneles: 82
             * líneas duplicadas. Cada control nuevo del recorrido había que
             * escribirlo dos veces, y bastaba olvidarse de una para que los
             * dos modos dejaran de ofrecer lo mismo.
             * --------------------------------------------------------------- */
            const piezaLeyendaYRecorrido = () => (
                <React.Fragment>
                    {/* MEJORA: Interruptor de leyenda de intervalos.
                        En Libre no hay grados que listar, así que no se pinta. */}
                    <div class={"pt-2 border-t k-stroke-60 items-center justify-between " + (appMode === "free" ? "hidden" : "flex")}>
                        <span class="k-text-sm font-semibold k-ink-muted">Mostrar Leyenda</span>
                        <button
                            onClick={() => setShowLegend(!showLegend)}
                            class={`relative inline-flex h-5 w-9 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out ${showLegend ? 'k-fill-accent' : 'k-fill-raised'}`}
                        >
                            <span class={`pointer-events-none inline-block h-4 w-4 transform rounded-full shadow ring-0 k-switch-knob transition duration-200 ease-in-out ${showLegend ? 'translate-x-4' : 'translate-x-0'}`} />
                        </button>
                    </div>
                    {/* --- RECORRIDO DE NOTAS ---
                        En qué orden se tocan. Es lo que convierte
                        el mapa en un ejercicio, así que manda a la
                        vez sobre las flechas y sobre lo que suena. */}
                    <div class="pt-2 border-t k-stroke-60 space-y-2">
                        <div class="flex items-center justify-between">
                            <span class="k-text-sm font-semibold k-ink-muted">Flechas del recorrido</span>
                            <button
                                onClick={() => setShowPath(!showPath)}
                                class={`relative inline-flex h-5 w-9 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out ${showPath ? 'k-fill-accent' : 'k-fill-raised'}`}
                            >
                                <span class={`pointer-events-none inline-block h-4 w-4 transform rounded-full shadow ring-0 k-switch-knob transition duration-200 ease-in-out ${showPath ? 'translate-x-4' : 'translate-x-0'}`} />
                            </button>
                        </div>

                        {showPath && (
                            <div class="space-y-2">
                                <div class="k-tabs">
                                    <button
                                        onClick={() => { setPathCriterio("digitacion"); setPathManual(null); }}
                                        class={`k-tab k-text-xs ${!pathManual && pathCriterio === "digitacion" ? "k-tab--active" : ""}`}
                                        title="Cuerda por cuerda, de la más grave a la más aguda"
                                    >
                                        Digitación
                                    </button>
                                    <button
                                        onClick={() => { setPathCriterio("altura"); setPathManual(null); }}
                                        class={`k-tab k-text-xs ${!pathManual && pathCriterio === "altura" ? "k-tab--active" : ""}`}
                                        title="De la nota más grave a la más aguda"
                                    >
                                        Altura
                                    </button>
                                    <button
                                        onClick={() => setEditandoPath(!editandoPath)}
                                        class={`k-tab k-text-xs ${editandoPath ? "k-tab--active" : ""}`}
                                        title="Tocar las notas en el orden que quieras"
                                    >
                                        A mano
                                    </button>
                                </div>

                                {editandoPath && appMode !== "free" && (
                                    <p class="k-text-xs" style={{ color: 'var(--k-highlight)' }}>
                                        Toca las notas del mástil en el orden que quieras.
                                        Tocar una que ya está la saca del recorrido.
                                        Arrastra de una nota a otra para que vayan seguidas.
                                    </p>
                                )}

                                {editandoPath && appMode === "free" && (
                                    <p class="k-text-xs" style={{ color: 'var(--k-highlight)' }}>
                                        Toca una nota y se añade al final del recorrido, aunque ya
                                        estuviera: así se escriben notas pedal y vueltas atrás.
                                        Arrastra de una a otra para que vayan seguidas, y usa el
                                        clic derecho para quitar.
                                    </p>
                                )}

                {/* El interruptor «Modo libre» vivía AQUÍ, a tres niveles de
                                    profundidad: toolbar → panel → flechas encendidas. La parte
                                    más libre de la app era la que no se veía. Ahora es una
                                    pestaña, «Libre», al lado de Acordes. */}

                                {/* --- CUÁNTAS NOTAS POR CUERDA ---
                                    Sin tope, en un mástil de 20 trastes el
                                    recorrido baja veinte notas por la misma
                                    cuerda antes de cambiarse, y eso no lo toca
                                    nadie: se practica bajando tres, saltando de
                                    cuerda y siguiendo. Como mucho tres, y en
                                    cualquier mástil. */}
                                <div>
                                    <span class="k-label block mb-1">Notas por cuerda</span>
                                    <div class="k-tabs">
                                        {[
                                            { v: 1, label: "1" },
                                            { v: 2, label: "2" },
                                            { v: 3, label: "3" },
                                            { v: 0, label: "Todas" }
                                        ].map(op => (
                                            <button
                                                key={op.v}
                                                onClick={() => { setPathNotasPorCuerda(op.v); setPathManual(null); }}
                                                class={`k-tab k-text-xs ${!pathManual && pathNotasPorCuerda === op.v ? "k-tab--active" : ""}`}
                                                title={op.v === 0
                                                    ? "Sin tope: todas las notas que haya en la cuerda"
                                                    : `Como mucho ${op.v} nota${op.v > 1 ? "s" : ""} por cuerda, y luego se cambia de cuerda`}
                                            >
                                                {op.label}
                                            </button>
                                        ))}
                                    </div>
                                </div>

                                <div class="flex items-center justify-between">
                                    <span class="k-text-sm font-semibold k-ink-muted" title="Sube y vuelve a bajar por el mismo camino, que es como se estudia">
                                        Ida y vuelta
                                    </span>
                                    <button
                                        onClick={() => { setPathRetorno(!pathRetorno); setPathManual(null); }}
                                        class={`relative inline-flex h-5 w-9 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out ${pathRetorno ? 'k-fill-accent' : 'k-fill-raised'}`}
                                    >
                                        <span class={`pointer-events-none inline-block h-4 w-4 transform rounded-full shadow ring-0 k-switch-knob transition duration-200 ease-in-out ${pathRetorno ? 'translate-x-4' : 'translate-x-0'}`} />
                                    </button>
                                </div>

                                <button
                                    onClick={crearPasoDeEjercicio}
                                    class="k-btn k-btn--outline w-full k-text-xs py-1.5"
                                    title="Guardar esta digitación con su recorrido como un paso de ejercicio"
                                >
                                    → Crear ejercicio
                                </button>

                                <div class="flex items-center justify-between gap-2">
                                    <span class="k-text-xs k-ink-faint">
                                        {pathManual
                                            ? `${pathManual.length} notas, a mano`
                                            : `${recorridoActual().length} notas, automático`}
                                    </span>
                                    {pathManual && (
                                        <button
                                            onClick={reiniciarRecorrido}
                                            class="k-btn k-btn--ghost k-text-xs px-2 py-1"
                                        >
                                            Reiniciar
                                        </button>
                                    )}
                                </div>
                            </div>
                        )}
                    </div>
                </React.Fragment>
            );

            /* --- SWEEP, FUERA DEL SUBMENÚ ----------------------------------
             * Vivía dentro de Arpegios → Por cuerdas, a tres clics, cuando es
             * de lo que más se enciende y se apaga. Y lo que dice no es de la
             * agrupación: dice que cruzar de cuerda es parte del mismo
             * movimiento de púa, así que las flechas van enteras en vez de a
             * trazos. Eso vale igual en una escala tocada con economy picking,
             * y por eso aquí también aparece en modo Escala.
             *
             * Sólo con las flechas encendidas: sin recorrido dibujado no
             * gobierna nada que se vea, y un interruptor que no hace nada
             * visible es peor que no tenerlo.
             * --------------------------------------------------------------- */
            /* --- LA PISTA, VIVA ---------------------------------------------
             *
             * Era una frase fija —«Haz clic en cualquier nota para reproducir su
             * sonido»— que decía lo mismo con el mástil vacío que con un
             * recorrido de veinte flechas a medio retocar. Una pista que no
             * cambia deja de leerse a la tercera vez, y entonces da igual lo
             * que ponga.
             *
             * El orden de las ramas es el orden en que las cosas tapan a las
             * otras: si estás con las tríadas puestas, lo que necesitas saber
             * es de tríadas, no de recorridos.
             * ---------------------------------------------------------------- */
            const pistaDelLienzo = () => {
                if (appMode === "chord") {
                    return dots.length === 0 && barres.length === 0
                        ? "Toca una casilla para poner el dedo."
                        : "Arrastra entre cuerdas para hacer una cejilla; tócala para quitarla.";
                }
                if (appMode === "scale" && scaleTriads) {
                    return gradoFijado === null
                        ? "Elige una tríada en la tira de arriba para verla dentro de la escala."
                        : "Las notas apagadas son el resto de la escala: adonde puedes ir desde la tríada.";
                }
                if (notasDelMapa().length === 0) {
                    return "Toca cualquier casilla del mástil.";
                }
                if (showPath && editandoPath) {
                    return "Toca las notas en el orden que quieras, o arrastra de una a otra.";
                }
                if (showPath) {
                    return appMode === "free"
                        ? "Clic derecho o pulsación larga sobre una nota o una flecha para más opciones."
                        : "Clic derecho o pulsación larga sobre una flecha para cambiar el recorrido.";
                }
                return "Toca una nota para escuchar cómo suena.";
            };

            /* --- «A MANO», FUERA DEL CAJÓN -----------------------------------
             *
             * Era una pestaña dentro de un panel: un modo que cambia cómo se
             * comporta el LIENZO, encendido desde un sitio que hay que abrir,
             * cerrar y recordar. Ahora vive en la barra de estado, al lado de
             * Sweep y con su misma regla de aparición, y el lienzo enseña que
             * está encendido.
             *
             * La pestaña del panel se queda como espejo: quien la conoce la
             * sigue encontrando donde estaba.
             * ---------------------------------------------------------------- */
            const piezaAMano = (clase) => {
                if (appMode === "chord" || !showPath) return null;
                return (
                    <button
                        onClick={() => setEditandoPath(v => !v)}
                        aria-pressed={editandoPath}
                        class={`k-btn k-btn--touch k-text-xs px-2.5 py-1.5 ${editandoPath ? "k-btn--primary" : "k-btn--outline"} ${clase || ""}`}
                        title={editandoPath
                            ? "Estás escribiendo el recorrido: toca las notas en orden o arrastra de una a otra. Esc para salir"
                            : "Escribir el recorrido a mano: el orden lo pones tú, tocando las notas o arrastrando de una a otra"}
                    >
                        A mano
                    </button>
                );
            };

            const piezaSweep = (clase) => {
                if (appMode === "chord" || !showPath) return null;
                return (
                    <button
                        onClick={() => setArpSweep(v => !v)}
                        aria-pressed={arpSweep}
                        class={`k-btn k-btn--touch k-text-xs px-2.5 py-1.5 ${arpSweep ? "k-btn--primary" : "k-btn--outline"} ${clase || ""}`}
                        title="Sweep: cruzar de cuerda es parte del mismo movimiento de púa, así que las flechas se dibujan enteras"
                    >
                        Sweep
                    </button>
                );
            };

            /* --- TRÍADAS, FUERA DEL SUBMENÚ --------------------------------
             * Mismo caso que Sweep, y misma solución. La tira de tríadas ya
             * vivía pegada al mástil, pero el interruptor que la enciende
             * estaba a tres clics dentro del panel de Escala: había que abrir
             * el panel, encenderla, cerrar el panel para ver el mástil, y
             * repetirlo entero para apagarla.
             *
             * Desactivado cuando la escala no llega a siete notas: sin siete
             * grados no hay terceras que apilar, y un botón que no puede hacer
             * nada tiene que decirlo, no fallar en silencio.
             * --------------------------------------------------------------- */
            const piezaTriadasToggle = (clase) => {
                if (appMode !== "scale") return null;
                return (
                    <button
                        onClick={() => { setScaleTriads(!scaleTriads); setGradoTriada(null); setGradoFijado(null); setMenuTriada(null); }}
                        disabled={!hayTriadasEnLaEscala}
                        aria-pressed={scaleTriads}
                        class={`k-btn k-btn--touch k-text-xs px-2.5 py-1.5 ${scaleTriads ? "k-btn--primary" : "k-btn--outline"} ${clase || ""}`}
                        title={hayTriadasEnLaEscala
                            ? "Los siete acordes que salen de la escala, para ver en qué se pisan"
                            : "Esta escala no llega a siete notas: no hay terceras que apilar"}
                    >
                        Tríadas
                    </button>
                );
            };

            /* Los dos ± del mástil. Mismas propiedades, dos colocaciones: en
             * escritorio flanquean el diagrama, y en móvil van en una fila
             * propia debajo — a los lados no caben sin taparlo. */
            const propsPasoTraste = {
                label: "Posición",
                modo: "direccion",
                value: startingFret,
                min: MIN_FRET,
                max: MAX_FRET,
                onStep: (d) => setStartingFret(prev => clampStartingFret(prev + d)),
                titleUp: "Mover la ventana hacia la cejuela",
                titleDown: "Mover la ventana hacia el puente"
            };

            /* El traste más alto que hay DIBUJADO ahora mismo, en cualquiera de
             * los dos mástiles editables. Es el suelo real de la ventana: por
             * debajo de él habría notas fuera, que es de donde salían los `NaN`.
             *
             * Cuenta los dos mástiles y las cejillas a propósito. Reducir la
             * ventana desde Libre y volver a Acordes con notas del acorde fuera
             * es el mismo fallo, sólo que se descubre más tarde. */
            const trasteMasAltoDibujado = () => {
                let alto = 0;
                dots.forEach(d => { if (d.f > alto) alto = d.f; });
                dotsLibre.forEach(d => { if (d.f > alto) alto = d.f; });
                barres.forEach(b => { if (b.fret > alto) alto = b.fret; });
                return alto;
            };

            const propsPasoNumTrastes = {
                label: "Trastes",
                modo: "cantidad",
                value: numFrets,
                min: MIN_NUM_FRETS,
                max: MAX_NUM_FRETS,
                onStep: (d) => {
                    const pedido = clampNumFrets(numFrets + d);
                    const suelo = trasteMasAltoDibujado();
                    /* Se dice en vez de hacerlo a medias. Antes la ventana
                     * encogía igual y la nota se quedaba fuera: invisible, pero
                     * sonando y viajando al archivo exportado. */
                    if (pedido < suelo) {
                        showToast(`Hay una nota en el traste ${suelo}: la ventana no puede encoger más`);
                        return;
                    }
                    setNumFrets(pedido);
                },
                titleUp: "Ver un traste menos",
                titleDown: "Ver un traste más"
            };

            /* 0.9: la lupa pide inicio y cantidad a la vez. El suelo es el
             * mismo que el de arriba: la ventana no encoge por debajo de la
             * nota más alta dibujada. El aviso sale una vez por gesto y no en
             * cada píxel del arrastre. */
            const avisoSueloRef = useRef(0);
            const propsVentana = {
                instrumento: instrument,
                inicio: startingFret,
                cuantos: numFrets,
                onCambiar: (inicio, cuantos) => {
                    const suelo = trasteMasAltoDibujado();
                    if (cuantos < suelo) {
                        if (Date.now() - avisoSueloRef.current > 1500) {
                            avisoSueloRef.current = Date.now();
                            showToast(`Hay una nota en el traste ${suelo}: la ventana no puede encoger más`);
                        }
                        cuantos = suelo;
                    }
                    setStartingFret(clampStartingFret(inicio));
                    setNumFrets(clampNumFrets(cuantos));
                }
            };

            /* El estilo del diagrama, disponible en todo el árbol. Lo leen la
             * miniatura de la biblioteca, el mástil de la hoja de tonalidad y
             * la ficha de ejercicio, que viven en otro bloque y a los que
             * bajarlo a mano serían seis props cruzando ocho componentes que no
             * pintan nada con ellas. */
            /* --- MANDAR ACORDES Y PASOS (0.2) ----------------------------------
             * Todo pasa por el diálogo «¿Adónde va?». Las listas nuevas se
             * calculan aquí mismo y se fijan de una vez, en vez de con
             * `setX(prev => …)`: «Ir allí» tiene que abrir la canción o el
             * ejercicio YA con lo que se acaba de mandar, y en este mismo clic
             * el estado todavía no se ha actualizado.
             *
             * `ultimasRef` es para lo que pasa DESPUÉS: el botón «Ir allí» del
             * aviso se pulsa segundos más tarde, cuando su cierre ya es viejo. */
            const ultimasRef = useRef({});
            ultimasRef.current = { songs, song, exercises, exercise };

            const irACancion = (idCancion, idSeccion) => {
                const { songs: canciones, song: abierta } = ultimasRef.current;
                const lista = fundirEnLista(canciones, abierta);
                const destino = lista.find(s => s.id === idCancion);
                if (destino && destino.id !== abierta.id) {
                    setSongs(lista);
                    setSong(destino);
                    stopSong();
                }
                if (idSeccion) setActiveSectionId(idSeccion);
                setAppView("song");
            };

            const irAEjercicio = (idEjercicio) => {
                const { exercises: lista0, exercise: abierto } = ultimasRef.current;
                const lista = fundirEnLista(lista0, abierto);
                const destino = lista.find(e => e.id === idEjercicio);
                if (destino && destino.id !== abierto.id) {
                    setExercises(lista);
                    setExercise(destino);
                    stopExercise();
                }
                setAppView("exercise");
                setOpenPanel(null);
            };

            const [mandar, setMandar] = useState(null);

            /* La pantalla de carga: un segundo al pasar del sitio a la app. El
             * temporizador va en una ref y no en la limpieza del efecto: si
             * cambias de sección dentro de ese segundo, la limpieza lo
             * cancelaría y la pantalla se quedaría puesta para siempre. */
            const [cargandoTaller, setCargandoTaller] = useState(false);
            const vistaAnteriorRef = useRef(appView);
            const temporizadorCargaRef = useRef(null);
            useEffect(() => {
                const antes = vistaAnteriorRef.current;
                vistaAnteriorRef.current = appView;
                // 0.3: también al volver del Taller a la portada (el logo).
                const deSitioAApp = VISTAS_SITIO.includes(antes) && !VISTAS_SITIO.includes(appView);
                const deAppAPortada = !VISTAS_SITIO.includes(antes) && appView === "welcome";
                if (deSitioAApp || deAppAPortada) {
                    setCargandoTaller(deAppAPortada ? "portada" : "taller");
                    clearTimeout(temporizadorCargaRef.current);
                    temporizadorCargaRef.current = setTimeout(() => setCargandoTaller(false), 1000);
                }
            }, [appView]);

            // Desde el estudio, modo Acordes: guardar la digitación de ahora.
            const abrirGuardarAcorde = () => {
                const foto = Song.createChordSnapshot({
                    name: (chordName || detectedChord || "Acorde").trim(),
                    instrument, tuning, tuningMidi,
                    numFrets, startingFret,
                    dots, barres, stringStates
                });
                if (chordVoicingToMidi(foto).length === 0) {
                    showToast("Ese mástil no suena: pon alguna nota o marca cuerdas al aire");
                    return;
                }
                const repetido = chordLibrary.find(c => mismaDigitacion(c, foto)) || null;
                setGuardando({ chord: foto, repetido });
            };

            // Desde la biblioteca de Canción: un acorde que ya está guardado.
            const abrirMandarAcordeExistente = (chord) => {
                const seccion = activeSectionId || (song.sections[0] && song.sections[0].id);
                setMandar({ tipo: "acorde", chord, existente: true, nombre: chord.name, destino: `${song.id}|${seccion}`, ir: false });
            };

            const nombrePasoPorDefecto = () => {
                const triada = triadaFijada();
                if (triada) return `${triada.romano} · ${triada.triada}`;
                if (appMode === "free") return `Libre · ${recorridoActual().length} notas`;
                const preset = appMode === "arpeggio"
                    ? ARPEGGIO_PRESETS.find(x => x.id === arpeggioType)
                    : SCALE_PRESETS.find(x => x.id === scaleType);
                const raiz = appMode === "arpeggio" ? arpeggioRoot : scaleRoot;
                return NOTE_NAMES[raiz] + " " + (preset ? preset.name : "");
            };

            // Desde el estudio, modos Escalas, Arpegios y Libre.
            const abrirMandarPaso = () => {
                if (recorridoActual().length === 0) {
                    showToast("No hay notas que practicar en esta ventana");
                    return;
                }
                setMandar({ tipo: "paso", nombre: nombrePasoPorDefecto(), destino: exercise.id, ir: false });
            };

            /* Un compás más con este acorde al final de una sección. Lo usan
             * el diálogo «¿Adónde va?» y el panel de guardar acorde. */
            const anadirAcordeASeccion = (chord, idCancion, idSeccion, ir) => {
                const anadir = (s) => ({
                    ...s,
                    sections: s.sections.map(sec => sec.id === idSeccion
                        ? { ...sec, bars: [...sec.bars, { chordId: chord.id, beats: Song.beatsPerBar(s.timeSignature) }] }
                        : sec)
                });
                const lista = fundirEnLista(songs, song).map(s => s.id === idCancion ? anadir(s) : s);
                const destino = lista.find(s => s.id === idCancion);
                const seccion = destino && destino.sections.find(x => x.id === idSeccion);
                setSongs(lista);
                Song.saveSongs(lista);
                if (idCancion === song.id || ir) {
                    if (idCancion !== song.id) stopSong();
                    setSong(destino);
                }
                const donde = `${destino ? destino.title : "la canción"}${seccion ? " › " + seccion.name : ""}`;
                if (ir) {
                    setActiveSectionId(idSeccion);
                    setAppView("song");
                    showToast(`«${chord.name}» añadido a ${donde}`);
                } else {
                    showToast(`«${chord.name}» añadido a ${donde}`, { texto: "Ir allí", alPulsar: () => irACancion(idCancion, idSeccion) });
                }
            };

            /* --- GUARDAR ACORDE: el panel pegado al botón ---------------------
             * `guardando` lleva la foto del mástil y, si la biblioteca ya tiene
             * esa misma digitación, cuál es: así no se guarda dos veces. */
            const [guardando, setGuardando] = useState(null);
            const botonGuardarRef = useRef(null);
            useEffect(() => { setGuardando(null); }, [appMode, appView]);

            /* 0.3: el volumen, en el clic derecho de «Reproducir» (o pulsación
             * larga en el teléfono). */
            const [menuVolumen, setMenuVolumen] = useState(null);
            const pulsoVolumenRef = useRef({ t: null, x: 0, y: 0 });
            const abrirMenuVolumen = (x, y) => setMenuVolumen({ x, y });
            const [menuVelocidad, setMenuVelocidad] = useState(false);
            const pulsoVelocidadRef = useRef({ t: null, x: 0, y: 0 });
            const abrirMenuVelocidad = () => setMenuVelocidad(true);
            const velocidadesRef = useRef(null);
            // Al abrir, el foco va a la velocidad elegida; Esc cierra.
            useEffect(() => {
                if (!menuVelocidad) return;
                const caja = velocidadesRef.current;
                const elegido = caja && caja.querySelector('[aria-checked="true"]');
                if (elegido) elegido.focus();
                const tecla = (e) => { if (e.key === "Escape") { e.stopPropagation(); setMenuVelocidad(false); } };
                window.addEventListener("keydown", tecla, true);
                return () => window.removeEventListener("keydown", tecla, true);
            }, [menuVelocidad]);
            // En Acordes se dice qué se oye; en lo demás, el bpm.
            const pistaVelocidad = (v) => `${v.termino} · ${appMode === "chord" ? v.ayuda : `${v.bpm} bpm`}`;

            const mismaDigitacion = (a, b) => a.instrument === b.instrument
                && JSON.stringify(chordVoicingToMidi(a)) === JSON.stringify(chordVoicingToMidi(b));

            const confirmarGuardarAcorde = ({ nombre, idCancion, idSeccion }) => {
                const g = guardando;
                if (!g) return;
                setGuardando(null);
                // Ya estaba y va a una sección: se usa el de la biblioteca.
                const usarElGuardado = g.repetido && idSeccion;
                const chord = usarElGuardado ? g.repetido : { ...g.chord, name: nombre };
                if (!usarElGuardado) setChordLibrary(prev => [...prev, chord]);
                if (idSeccion) {
                    anadirAcordeASeccion(chord, idCancion, idSeccion, false);
                    return;
                }
                showToast(`«${chord.name}» guardado en la biblioteca`, CANCION_VISIBLE ? {
                    texto: "Ver en Canción",
                    alPulsar: () => irACancion(ultimasRef.current.song.id, null)
                } : undefined);
            };

            const confirmarMandar = () => {
                const m = mandar;
                if (!m) return;
                setMandar(null);

                if (m.tipo === "acorde") {
                    const nombre = (m.nombre || "").trim() || m.chord.name;
                    const chord = { ...m.chord, name: nombre };
                    if (!m.existente) setChordLibrary(prev => [...prev, chord]);

                    if (m.destino === "biblio") {
                        showToast(`«${nombre}» guardado en la biblioteca`, {
                            texto: "Ver en Canción",
                            alPulsar: () => irACancion(ultimasRef.current.song.id, null)
                        });
                        return;
                    }

                    const [idCancion, idSeccion] = m.destino.split("|");
                    anadirAcordeASeccion(chord, idCancion, idSeccion, m.ir);
                    return;
                }

                // --- Un paso de ejercicio ---
                const paso = crearPasoDelMastil((m.nombre || "").trim() || nombrePasoPorDefecto());
                if (!paso) return;

                let idDestino = m.destino;
                let titulo = exercise.title;
                if (m.destino === exercise.id) {
                    setExercise(prev => ({ ...prev, pasos: [...prev.pasos, paso] }));
                } else if (m.destino === "nuevo") {
                    const nuevo = Song.createExercise();
                    nuevo.pasos = [paso];
                    nuevo.title = paso.nombre;
                    idDestino = nuevo.id;
                    titulo = nuevo.title;
                    const lista = [...fundirEnLista(exercises, exercise), nuevo];
                    setExercises(lista);
                    Song.saveExercises(lista);
                    if (m.ir) setExercise(nuevo);
                } else {
                    const lista = fundirEnLista(exercises, exercise).map(e => e.id === m.destino ? { ...e, pasos: [...e.pasos, paso] } : e);
                    const destino = lista.find(e => e.id === m.destino);
                    titulo = destino ? destino.title : "el ejercicio";
                    setExercises(lista);
                    Song.saveExercises(lista);
                    if (m.ir && destino) { stopExercise(); setExercise(destino); }
                }
                if (m.ir) {
                    setAppView("exercise");
                    setOpenPanel(null);
                    showToast(`«${paso.nombre}» añadido a «${titulo}»`);
                } else {
                    showToast(`«${paso.nombre}» añadido a «${titulo}»`, { texto: "Ir allí", alPulsar: () => irAEjercicio(idDestino) });
                }
            };

            // Los destinos que enseña el diálogo, según lo que se manda.
            const gruposDeDestino = () => {
                if (!mandar) return [];
                if (mandar.tipo === "acorde") {
                    const grupos = [];
                    if (!mandar.existente) {
                        grupos.push({ id: "biblio", titulo: null, opciones: [{ id: "biblio", label: "Sólo a la biblioteca", detalle: "Lo tendrás a mano en cualquier canción" }] });
                    }
                    fundirEnLista(songs, song).forEach(s => {
                        grupos.push({
                            id: s.id,
                            titulo: s.id === song.id ? `${s.title} · la abierta` : s.title,
                            opciones: s.sections.map(sec => ({
                                id: `${s.id}|${sec.id}`,
                                label: sec.name || "Sin nombre",
                                detalle: `${sec.bars.length} ${sec.bars.length === 1 ? "compás" : "compases"}`
                            }))
                        });
                    });
                    return grupos;
                }
                const lista = fundirEnLista(exercises, exercise);
                return [{
                    id: "ejercicios",
                    titulo: null,
                    opciones: [
                        ...lista.map(e => ({
                            id: e.id,
                            label: e.title || "Sin título",
                            detalle: `${e.id === exercise.id ? "el abierto · " : ""}${e.pasos.length} ${e.pasos.length === 1 ? "paso" : "pasos"}`
                        })),
                        { id: "nuevo", label: "Un ejercicio nuevo", detalle: "Empieza con este paso" }
                    ]
                }];
            };

            /* --- AYUDANTES DEL ESTUDIO (0.2) ------------------------------- */
            const pulsarDeshacer = (rehacer) => {
                const hecho = rehacer ? historial.rehacer() : historial.deshacer();
                showToast(hecho
                    ? (rehacer ? "Rehecho" : "Deshecho")
                    : (rehacer ? "Nada que rehacer" : "Nada que deshacer"));
            };

            const conDeshacer = (mensaje) => showToast(mensaje, { texto: "Deshacer", alPulsar: () => historialRef.current.deshacer() });

            const vaciarConDeshacer = () => { clearAll(); conDeshacer("Mástil vaciado"); };
            const reiniciarConDeshacer = () => { reiniciarRecorrido(); conDeshacer("Recorrido automático otra vez"); };

            const borrarEstiloConDeshacer = (id) => {
                const antes = stylePresets;
                const p = antes.find(x => x.id === id);
                borrarPreset(id);
                showToast(`Estilo «${p ? p.name : ""}» borrado`, { texto: "Deshacer", alPulsar: () => setStylePresets(antes) });
            };

            const restablecerEstiloConDeshacer = () => {
                const antes = style;
                setStyle(normalizeStyle({}));
                showToast("Estilo de fábrica restablecido", { texto: "Deshacer", alPulsar: () => setStyle(antes) });
            };

            const alternarInspector = (forzar) => {
                const nuevo = typeof forzar === "boolean" ? forzar : !inspectorAbierto;
                setInspectorAbierto(nuevo);
                if (window.innerWidth >= 1280) {
                    try { localStorage.setItem("kharo.v02.inspector", nuevo ? "1" : "0"); } catch (e) {}
                }
            };
            /* 0.6: en el teléfono el dock ya no cambia de pestaña: abre la hoja
             * y la lleva hasta el pedal que se tocó. */
            const abrirPestana = (id) => {
                if (inspectorAbierto && pestanaInspector === id && window.innerWidth < 1280) {
                    setInspectorAbierto(false);
                    return;
                }
                setPestanaInspector(id);
                setInspectorAbierto(true);
                // Si la hoja se acaba de abrir, el pedal tarda un par de cuadros en existir.
                const yaAbierto = inspectorAbierto;
                let intentos = 0;
                const ir = () => {
                    const el = document.getElementById(`k6-pedal-${id}`);
                    if (el) el.scrollIntoView({ behavior: yaAbierto ? "smooth" : "auto", block: "start" });
                    else if (++intentos < 10) requestAnimationFrame(ir);
                };
                setTimeout(ir, yaAbierto ? 0 : 120);
            };

            /* --- 0.6: LA PEDALERA ----------------------------------------------
             * Lo que antes eran las pestañas Vista, Instrumento y Estilo, en
             * pedales. Los mismos estados y los mismos setters: nada de aquí
             * cambia cómo se dibuja la obra. «Qué tocar» ya no está en el
             * panel: en esta versión la escala y el arpegio se quedan como
             * estén guardados. */
            // La leyenda de grados sólo existe en Escalas y Arpegios.
            const conLeyenda = appMode === "scale" || appMode === "arpeggio";
            const PEDALES = [
                ...(conLeyenda ? [{ id: "tocar", label: appMode === "scale" ? "Escala" : "Arpegio", icono: "tocar" }] : []),
                { id: "afinador", label: "Afinador", icono: "instrumento" },
                { id: "etiqueta", label: "Etiqueta", icono: "etiqueta" },
                { id: "eq", label: "EQ", icono: "estilo" },
                { id: "ampli", label: "Ampli", icono: "altavoz" }
            ];


            const nombreInstrumento = (iid) => `${INSTRUMENTS[iid].name.replace(/\s*\(\d+c\)\s*$/, "")} · ${INSTRUMENTS[iid].strings}`;
            // En la pantalla, la afinación sin las notas: ya están justo encima.
            const nombreAfinacion = (n) => n === "Personalizada" ? "Propia" : n.replace(/\s*\([^)]*\)\s*$/, "") || n;

            /* 0.9: las notas del afinador sólo se escriben con la afinación
             * «Propia». Con un preset elegido, teclear una nota lo rompía en
             * silencio y lo pasaba a Propia. */
            const afinacionPropia = selectedTuningName === "Personalizada";

            const girarAfinacion = (paso) => {
                const presets = TUNING_PRESETS[instrument] || [];
                const nombres = [...presets.map(p => p.name), "Personalizada"];
                const sig = ciclar(nombres, selectedTuningName, paso);
                const found = presets.find(p => p.name === sig);
                if (found) handleTuningPresetChange(found.notes, found.name, found.midi ?? null);
                else setSelectedTuningName("Personalizada");
            };

            /* 0.9: qué escala o qué arpegio. Volvió a la pedalera como su
             * primer pedal: desde 0.6 no había forma de cambiarlos. En la
             * pantalla, el nombre corto (lo de dentro del paréntesis si lo hay:
             * «Maj7», no «Séptima Mayor (Maj7)»); el largo va en el title. */
            const esEscala = appMode === "scale";
            const listaTocar = esEscala ? SCALE_PRESETS : ARPEGGIO_PRESETS;
            const tipoTocar = esEscala ? scaleType : arpeggioType;
            const raizTocar = esEscala ? scaleRoot : arpeggioRoot;
            const ponerTipo = esEscala ? setScaleType : setArpeggioType;
            const ponerRaiz = esEscala ? setScaleRoot : setArpeggioRoot;
            const presetTocar = listaTocar.find(p => p.id === tipoTocar);
            const nombreLargoTocar = presetTocar ? presetTocar.name : "Personalizada";

            /* 0.14 · Escalas en dos niveles. En Básico, las flechas y la lista
             * recorren las 8 escalas de siempre; en Avanzado, los 7 modos de la
             * escala madre elegida (el número romano dice desde qué grado). */
            const avanzado = esEscala && nivelEscala === "avanzado";
            const sitioModo = SITIO_MODO[scaleType] || { madre: "mayor", grado: 0 };
            const madreActual = MADRES_ESCALA.find(m => m.id === sitioModo.madre);
            const familiaActual = familiaDe(scaleType);
            const ordenTocar = !esEscala ? listaTocar.map(p => p.id)
                : avanzado ? madreActual.modos.map(m => m[0])
                : ESCALAS_BASICAS;
            const cambiarNivel = (n) => {
                setNivelEscala(n);
                if (n === "basico") setScaleType(escalaBasicaPara(scaleType));
                else if (!SITIO_MODO[scaleType]) setScaleType(scaleType === "blues_major" || scaleType === "pentatonic_major" ? "major" : "minor");
            };
            const cambiarMadre = (id) => {
                const m = MADRES_ESCALA.find(x => x.id === id);
                setScaleType(m.modos[SITIO_MODO[scaleType] ? sitioModo.grado : 0][0]);   // mismo grado, otra madre
            };
            /* El clic derecho sobre la pantalla del tipo abre la lista (la del
             * nivel en el que se está), hacia abajo. */
            const opcionesTipoTocar = ordenTocar.map(id => listaTocar.find(p => p.id === id)).filter(Boolean).map(p => ({
                key: p.id,
                label: `${p.id === tipoTocar ? "● " : ""}${avanzado ? `${ROMANOS[SITIO_MODO[p.id].grado]} · ` : ""}${p.name}`,
                hacer: () => ponerTipo(p.id),
                estilo: p.id === tipoTocar ? { fontWeight: 700 } : undefined
            }));
            const nombreCortoTocar = (() => {
                if (avanzado && SITIO_MODO[scaleType]) return `${ROMANOS[sitioModo.grado]} · ${corteModo(scaleType)}`;
                if (esEscala && familiaActual) {
                    const v = familiaActual.variantes.find(x => x[0] === scaleType);
                    return familiaActual.variantes.length > 1 ? `${familiaActual.id === "penta" ? "Penta" : familiaActual.label} ${v[1].toLowerCase()}` : familiaActual.label;
                }
                const m = nombreLargoTocar.match(/\(([^)]+)\)\s*$/);
                return m ? m[1] : nombreLargoTocar.replace(/^(Modo|Escala)\s+/, "");
            })();
            const etiquetaTocar = !esEscala ? "Arpegio · clic derecho: lista"
                : avanzado ? `Modo ${sitioModo.grado + 1} de la ${madreActual.id === "mayor" ? "mayor" : `menor ${madreActual.nombre.toLowerCase()}`}`
                : "Escala · clic derecho: lista";

            const opcionesEtiqueta = appMode === "chord"
                ? [
                    { id: "diagram", label: "Dedos", ayuda: "El número del dedo que pisa" },
                    { id: "note", label: "Notas", ayuda: "El nombre de la nota" },
                    { id: "degree", label: "Grados", ayuda: "El grado respecto a la fundamental del acorde" }
                ]
                : [
                    { id: "note", label: "Notas", ayuda: "El nombre de la nota" },
                    { id: "degree", label: "Grados", ayuda: "El grado respecto a la tónica" }
                ];
            const valorEtiqueta = appMode === "chord" ? chordDisplayMode : scaleDisplayMode;
            const cambiarEtiqueta = appMode === "chord" ? setChordDisplayMode : setScaleDisplayMode;

            const ordenRecorrido = editandoPath || pathManual ? "amano" : pathCriterio;
            const cambiarOrden = (v) => {
                if (v === "amano") { setEditandoPath(true); return; }
                setEditandoPath(false);
                setPathCriterio(v);
                setPathManual(null);
            };

            const GRADOS_EQ = [
                ["1", "la tónica (1)"], ["2", "las segundas (b2, 2)"], ["3", "las terceras (b3, 3)"],
                ["4", "las cuartas (4, #4)"], ["5", "las quintas (b5, 5, #5)"], ["6", "las sextas (b6, 6)"], ["7", "las séptimas (b7, 7)"]
            ];

            const presetCanal = presetDeCanal(canalActivo);
            const canalEditado = !!presetCanal && firmaEstilo(presetCanal.style) !== firmaEstilo(style);
            const confirmarCanal = () => { if (guardarEnCanal(canalActivo, nombreCanal)) setNombreCanal(null); };

            const piezaPedalera = () => (
                <div class="k6-pedalera">
                    <div class="k6-rack">
                        {/* ============ ESCALA / ARPEGIO (0.9) ============ */}
                        {conLeyenda && (
                            <Pedal id="tocar" nombre={esEscala ? "Escala" : "Arpegio"} ancho>
                                <div class="k9-tocar">
                                    <PerillaTonica
                                        etiqueta="Tónica"
                                        valor={raizTocar}
                                        nombres={NOTE_NAMES}
                                        onCambio={ponerRaiz}
                                    />
                                    <Pantalla
                                        etiqueta={etiquetaTocar}
                                        valor={nombreCortoTocar}
                                        titulo={`${nombreLargoTocar} (clic derecho para ver la lista)`}
                                        rotuloAlPasar
                                        onAnterior={() => ponerTipo(ciclar(ordenTocar, tipoTocar, -1))}
                                        onSiguiente={() => ponerTipo(ciclar(ordenTocar, tipoTocar, 1))}
                                        onMenu={(r) => setMenuTipoTocar({ x: r.left, y: r.bottom + 4 })}
                                    />
                                </div>
                                {esEscala && (
                                    <div class="k16-escala">
                                        <Conmutador etiqueta="Nivel" valor={nivelEscala} onCambio={cambiarNivel}
                                                    opciones={[{ id: "basico", label: "Básico", ayuda: "Mayor, menores, pentatónicas y blues" },
                                                               { id: "avanzado", label: "Avanzado", ayuda: "Los modos de la mayor, la melódica y la armónica" }]} />
                                        {!avanzado && (
                                            <Conmutador etiqueta="Familia" valor={familiaActual ? familiaActual.id : null}
                                                        onCambio={(id) => setScaleType(FAMILIAS_ESCALA.find(f => f.id === id).variantes[0][0])}
                                                        opciones={FAMILIAS_ESCALA.map(f => ({ id: f.id, label: f.label, ayuda: f.ayuda }))} />
                                        )}
                                        {!avanzado && familiaActual && familiaActual.variantes.length > 1 && (
                                            <Conmutador etiqueta={`${familiaActual.ayuda || familiaActual.label}: cuál`} valor={scaleType} onCambio={setScaleType}
                                                        opciones={familiaActual.variantes.map(([id, label]) => ({ id, label }))} />
                                        )}
                                        {avanzado && (
                                            <Conmutador etiqueta="Escala madre" valor={madreActual.id} onCambio={cambiarMadre}
                                                        opciones={MADRES_ESCALA.map(m => ({ id: m.id, label: m.nombre, ayuda: m.id === "mayor" ? "Los modos griegos" : `Los modos de la menor ${m.nombre.toLowerCase()}` }))} />
                                        )}
                                    </div>
                                )}
                            </Pedal>
                        )}

                        {/* ============ AFINADOR ============ */}
                        <Pedal
                            id="afinador"
                            nombre="Afinador"
                        >
                            <div class="k6-cuerdas" role="group" aria-label="Afinación, cuerda por cuerda, de la más grave a la más aguda">
                                {tuning.slice(0, numStrings).map((nota, idx) => (
                                    <input
                                        key={idx}
                                        type="text"
                                        maxLength={3}
                                        value={nota}
                                        aria-label={`Cuerda ${numStrings - idx}${idx === 0 ? ", la más grave" : idx === numStrings - 1 ? ", la más aguda" : ""}`}
                                        onChange={(e) => changeTuningNote(idx, e.target.value)}
                                        readOnly={!afinacionPropia}
                                        aria-readonly={!afinacionPropia}
                                        title={afinacionPropia ? undefined : "Para cambiar las notas, elige la afinación «Propia»"}
                                        class={`k6-cuerdas__nota${afinacionPropia ? "" : " k9-nota--fija"}`}
                                    />
                                ))}
                            </div>
                            <Pantalla
                                etiqueta="Afinación"
                                rotuloAlPasar
                                valor={nombreAfinacion(selectedTuningName)}
                                titulo={selectedTuningName}
                                onAnterior={() => girarAfinacion(-1)}
                                onSiguiente={() => girarAfinacion(1)}
                            />
                            <Pantalla
                                etiqueta="Instrumento"
                                rotuloAlPasar
                                valor={nombreInstrumento(instrument)}
                                onAnterior={() => setInstrument(ciclar(INSTRUMENT_ORDER, instrument, -1))}
                                onSiguiente={() => setInstrument(ciclar(INSTRUMENT_ORDER, instrument, 1))}
                            />
                            <Pantalla
                                etiqueta="Sonido"
                                rotuloAlPasar
                                valor={(TIMBRES.find(t => t.id === timbre) || TIMBRES[0]).label}
                                onAnterior={() => setTimbre(ciclar(TIMBRES.map(t => t.id), timbre, -1))}
                                onSiguiente={() => setTimbre(ciclar(TIMBRES.map(t => t.id), timbre, 1))}
                            />
                        </Pedal>

                        {/* ============ ETIQUETA ============ */}
                        <Pedal
                            id="etiqueta"
                            nombre="Etiqueta"
                        >
                            {/* En Libre cada nota lleva siempre su nombre: no hay selector. */}
                            {appMode !== "free" && (
                                <SelectorRotativo etiqueta="Dentro de cada nota" sinRotulo opciones={opcionesEtiqueta} valor={valorEtiqueta} onCambio={cambiarEtiqueta} />
                            )}
                            {/* Con el diagrama acostado, la derecha queda arriba y la
                                izquierda abajo: el conmutador lo dice así. El dato es el mismo. */}
                            {diagramaHorizontal ? (
                                <Conmutador
                                    etiqueta="Números de traste"
                                    rotulo="Números de traste"
                                    valor={fretNumPosition}
                                    onCambio={setFretNumPosition}
                                    vertical
                                    opciones={[{ id: "right", label: "Arriba", ayuda: "Números arriba del diagrama" }, { id: "left", label: "Abajo", ayuda: "Números debajo del diagrama" }]}
                                />
                            ) : (
                                <Conmutador
                                    etiqueta="Números de traste"
                                    rotulo="Números de traste"
                                    valor={fretNumPosition}
                                    onCambio={setFretNumPosition}
                                    opciones={[{ id: "left", label: "L", ayuda: "Números a la izquierda" }, { id: "right", label: "R", ayuda: "Números a la derecha" }]}
                                />
                            )}
                        </Pedal>

                        {/* ============ EQ DE GRADOS ============ */}
                        <Pedal
                            id="eq"
                            nombre="EQ de grados"
                            led={conLeyenda ? showLegend : undefined}
                            ancho
                            pisador={conLeyenda && (
                                <Pisador etiqueta="Grados" activo={showLegend} onPisar={() => setShowLegend(!showLegend)} ayuda="Los grados de la escala, al lado del mástil" />
                            )}
                        >
                            <div class="k6-eq">
                                {GRADOS_EQ.map(([g, nombre]) => (
                                    <BandaEQ key={g} grado={g} nombre={nombre} valor={intervalColors[g]} onCambio={(v) => setIntervalColors({ ...intervalColors, [g]: v })} />
                                ))}
                            </div>
                            <div class="k6-fila k6-fila--abajo">
                                <PerillaColor etiqueta="Dedos" valor={baseFingerStyleColor} onCambio={setBaseFingerStyleColor} />
                                <PerillaColor etiqueta="Texto" valor={style.dotTextColor} onCambio={setDotTextColor} />
                            </div>
                        </Pedal>

                        {/* ============ AMPLI ============ */}
                        <Pedal id="ampli" nombre="Ampli" ancho ampli>
                            <div class="k6-canal">
                                {nombreCanal !== null ? (
                                    <form class="k6-pantalla k6-pantalla--escribe" onSubmit={(e) => { e.preventDefault(); confirmarCanal(); }}>
                                        <span class="k6-canal__n">CH {canalActivo + 1}</span>
                                        <input
                                            type="text"
                                            autoFocus
                                            value={nombreCanal}
                                            onChange={(e) => setNombreCanal(e.target.value)}
                                            onKeyDown={(e) => { if (e.key === "Escape") { e.stopPropagation(); setNombreCanal(null); } }}
                                            placeholder="Nombre del canal"
                                            aria-label={`Nombre del canal ${canalActivo + 1}`}
                                            maxLength={24}
                                        />
                                        <button type="submit" class="k6-pantalla__flecha" aria-label="Guardar">✓</button>
                                        <button type="button" class="k6-pantalla__flecha" aria-label="Cancelar" onClick={() => setNombreCanal(null)}>✕</button>
                                    </form>
                                ) : (
                                    <Pantalla
                                        etiqueta="Canal"
                                        rotuloAlPasar
                                        onAnterior={() => cambiarCanal(-1)}
                                        onSiguiente={() => cambiarCanal(1)}
                                        titulo={presetCanal ? presetCanal.name : "Canal vacío"}
                                    >
                                        <span class="k6-canal__n">CH {canalActivo + 1}</span>
                                        {presetCanal ? `${presetCanal.name}${canalEditado ? " *" : ""}` : "vacío"}
                                    </Pantalla>
                                )}
                                {/* 0.9: Guardar, Vaciar y Fábrica, redondos y con su nombre debajo. */}
                                <div class="k9-canal__iconos">
                                    <BotonPedal icono="guardar" rotulo="Guardar" ayuda={presetCanal ? "Guardar el estilo en este canal" : "Guardar el estilo en este canal vacío"} onClick={() => setNombreCanal(presetCanal ? presetCanal.name : "")} />
                                    <BotonPedal icono="papelera" rotulo="Vaciar" ayuda="Vaciar este canal" desactivado={!presetCanal} onClick={() => vaciarCanal(canalActivo)} />
                                    <BotonPedal icono="repetir" rotulo="Fábrica" ayuda="Volver al estilo de fábrica" onClick={restablecerEstiloConDeshacer} />
                                </div>
                            </div>
                            <div class="k6-fila k6-fila--perillas">
                                <PerillaColor etiqueta="Fondo" valor={bgStyleColor} onCambio={setBgStyleColor} />
                                <PerillaColor etiqueta="Cuerdas" valor={gridStyleColor} onCambio={setGridStyleColor} />
                                <PerillaColor etiqueta="Texto" valor={textStyleColor} onCambio={setTextStyleColor} />
                                <Perilla etiqueta="Notas" sinValor valor={dotRadiusStyle} min={8} max={13} paso={1} formato={(v) => `${v} px`} onCambio={setDotRadiusStyle} />
                                <Perilla etiqueta="Línea" sinValor valor={lineWidthStyle} min={1} max={4} paso={0.5} formato={(v) => `${String(v).replace(".", ",")} px`} onCambio={setLineWidthStyle} />
                            </div>
                            <div class="k6-fila k6-fila--abajo">
                                <Conmutador
                                    vertical
                                    etiqueta="Diapasón"
                                    valor={style.fretboardSkin}
                                    onCambio={(v) => patchStyle({ fretboardSkin: v })}
                                    opciones={[{ id: "madera", label: "Madera" }, { id: "plano", label: "Plano" }]}
                                />
                                {(() => {
                                    // Una letra de un estilo antiguo (Georgia…) se enseña tal cual, no como si fuera la primera.
                                    const fu = FONTS_LIST.find(f => f.id === fontFamilyStyle);
                                    const nombre = fu ? fu.name.replace(/\s*\(.*\)$/, "") : String(fontFamilyStyle).split(",")[0].replace(/['"]/g, "");
                                    return (
                                        <Pantalla
                                            etiqueta="Letra"
                                            rotuloAlPasar
                                            titulo={fu ? fu.name : nombre}
                                            onAnterior={() => setFontFamilyStyle(ciclar(FONTS_LIST.map(f => f.id), fontFamilyStyle, -1))}
                                            onSiguiente={() => setFontFamilyStyle(ciclar(FONTS_LIST.map(f => f.id), fontFamilyStyle, 1))}
                                        >
                                            <span style={{ fontFamily: fontFamilyStyle }}>{nombre}</span>
                                        </Pantalla>
                                    );
                                })()}
                            </div>
                        </Pedal>
                    </div>
                    <CreditoSonidos corto />
                </div>
            );
            const cerrarSiMovil = () => { if (window.innerWidth < 768) setInspectorAbierto(false); };
            const abrirExportar = () => { setNombreArchivoExport(""); setDialogoEstudio("exportar"); };

            /* El botón de vaciar junto a los ± del lienzo. Sólo en Acordes y
             * Libre, que son los modos que se dibujan a mano; apagado si no
             * hay nada que quitar. */
            const mastilVacio = appMode === "chord"
                ? dots.length === 0 && barres.length === 0 && stringStates.every(e => e === "none")
                : dotsLibre.length === 0 && stringStatesLibre.every(e => e === "none");
            /* Tríadas, junto a Posición (sólo Escalas). Al encenderlas queda
             * fijada la I: así la tira se lee como lo que es, un selector, y
             * no siete fichas sueltas que no se sabe para qué sirven. */
            const activarTriadas = (v) => {
                setScaleTriads(v);
                setGradoTriada(v ? 1 : null);
                setGradoFijado(v ? 1 : null);
                setMenuTriada(null);
            };
            const botonTriadas = (clase) => appMode === "scale" && (
                <button
                    type="button"
                    onClick={() => activarTriadas(!scaleTriads)}
                    disabled={!hayTriadasEnLaEscala}
                    aria-pressed={scaleTriads}
                    class={`k2-vaciar k2-triadas ${clase || ""}`}
                    aria-label="Tríadas de la escala"
                    title={hayTriadasEnLaEscala
                        ? "Los siete acordes que salen de la escala: elige uno para verlo dentro de ella"
                        : "Esta escala no llega a siete notas: no hay terceras que apilar"}
                >
                    <Icono nombre="triadas" />
                    <span>Tríadas</span>
                </button>
            );

            /* 0.5: lo que cuelga de la flecha del botón partido. Vaciar ya
             * vive junto al mástil y los atajos tienen su propio botón, así
             * que el «⋯» desaparece. */
            const separador = { borderTop: '1px solid var(--k-divider)', borderRadius: 0, marginTop: 4, paddingTop: 8 };
            const salidasDelEstudio = [
                { label: "Exportar PNG", hacer: exportPNG },
                { label: "Exportar SVG", hacer: exportSVG },
                { label: "Más formatos…", hacer: () => abrirExportar(), estilo: separador }
            ];

            /* Los atajos de una tecla. Ninguno mientras se escribe en un campo
             * ni con un diálogo abierto; Ctrl+Z sigue en su propio efecto. */
            useEffect(() => {
                const alPulsar = (e) => {
                    if (appView !== "studio" || dialogoEstudio) return;
                    if (e.ctrlKey || e.metaKey || e.altKey) return;
                    const foco = document.activeElement;
                    if (foco && (foco.tagName === "INPUT" || foco.tagName === "TEXTAREA" || foco.tagName === "SELECT" || foco.isContentEditable)) return;
                    const modos = { "1": "chord", "2": "scale", "3": "arpeggio", "4": "free" };
                    if (modos[e.key]) { e.preventDefault(); selectMode(modos[e.key]); return; }
                    const k = (e.key || "").toLowerCase();
                    if (k === "p") { e.preventDefault(); triggerStrumOrSequence(); return; }
                    if (k === "e") { e.preventDefault(); abrirExportar(); return; }
                    if (e.key === "[") { e.preventDefault(); setStartingFret(prev => clampStartingFret(prev - 1)); return; }
                    if (e.key === "]") { e.preventDefault(); setStartingFret(prev => clampStartingFret(prev + 1)); return; }
                    if (e.key === "?") { e.preventDefault(); setDialogoEstudio("atajos"); return; }
                    if (e.key === "Escape" && inspectorAbierto && window.innerWidth < 1280) setInspectorAbierto(false);
                };
                window.addEventListener("keydown", alPulsar);
                return () => window.removeEventListener("keydown", alPulsar);
            });

            /* Prueba: sitio o app. En el sitio, la cabecera lleva la
             * navegación de Kharo; en la app, las pestañas del Taller. */
            const esSitio = VISTAS_SITIO.includes(appView);
            const irA = (id) => {
                if (id === "taller") { selectMode("chord"); return; }
                // Desde las fichas de instrumentos: Escalas, que enseña el
                // mástil entero lleno, con ese instrumento puesto. El efecto
                // de `[instrument]` pone su afinación de fábrica y, si cambia
                // el número de cuerdas, vacía el mástil avisando y con deshacer.
                if (id.startsWith("inst:")) {
                    selectMode("scale");
                    setInstrument(id.slice(5));
                    return;
                }
                setAppView(id);
                setOpenPanel(null);
            };

            return (
                <StyleContext.Provider value={style}>
                <div class="flex-1 flex flex-col overflow-hidden h-full" style={{backgroundColor:'var(--k-bg)', color:'var(--k-text)'}} onMouseUp={handleMouseUp} onTouchEnd={handleMouseUp}>
                    
                    {/* --- MAIN HEADER --- */}
                    <header class="shrink-0 z-10" style={{backgroundColor:'var(--k-bg)', borderBottom:'1px solid var(--k-divider)'}}>
                        {/* Logo a la izquierda y pestañas en el centro: el
                            tercio derecho queda vacío a propósito, para que las
                            pestañas caigan sobre el eje del lienzo. */}
                        <div class="k12-cabecera flex items-center justify-between gap-3 px-3 py-2 md:px-5 md:py-2.5 lg:grid lg:grid-cols-[auto_1fr_auto]">
                            {/* El logo es la vuelta a la portada. No hay un botón
                                «Inicio» aparte porque el logo ya es el sitio donde
                                todo el mundo pincha para volver al principio. */}
                            <button
                                onClick={() => setAppView("welcome")}
                                title="Volver al inicio"
                                aria-label="Volver al inicio"
                                class="shrink-0 justify-self-start rounded-lg transition-opacity hover:opacity-80 active:opacity-60"
                                style={{ background: 'none', border: 'none', padding: 0, cursor: 'pointer' }}
                            >
                            <img src="data:image/png;base64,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" alt="Kharo Studio" class="h-9 md:h-16 w-auto object-contain"/>
                            </button>

                            {/* En escritorio las pestañas caben al lado del logo.
                                En la portada no se pintan: ahí las secciones son las
                                fichas, con lo que hace cada una explicado. */}
                            {/* Prueba: en la fila del logo sólo desde 1024 px. Por
                                debajo, con «Sobre el proyecto» y el aviso de prueba
                                al lado, no cabían: el logo se aplastaba y lo de la
                                derecha se salía de la pantalla. */}
                            {esSitio ? (
                                <div class="hidden lg:block lg:justify-self-center">
                                    <NavSitio vista={appView} onIr={irA} />
                                </div>
                            ) : null}

                            <div class="flex items-center gap-2 lg:col-start-3 lg:justify-self-end">
                                {/* En el teléfono no hay raíl: la Biblioteca va aquí. */}
                                {!esSitio && (
                                    <span class="md:hidden flex items-center gap-2 k12-solo-vertical">
                                        <BotonIcono icono="escucha" etiqueta="Escucha" activo={appView === "escucha"} onClick={() => selectMode("escucha")} variante="borde"
                                            className={escucha.abierta ? "k14-oye" : ""} />
                                        <BotonIcono icono="banda" etiqueta="Banda" activo={appView === "banda"} onClick={() => selectMode("banda")} variante="borde"
                                            className={banda.sonando ? "k16-toca" : ""} />
                                        <BotonIcono icono="drone" etiqueta="Drone" activo={appView === "drone"} onClick={() => selectMode("drone")} variante="borde"
                                            className={drone.sonando ? "k13-respira" : ""} />
                                        <BotonIcono icono="metronomo" etiqueta="Metrónomo" activo={appView === "metronomo"} onClick={() => selectMode("metronomo")} variante="borde"
                                            className={metro.sonando ? `k10-late k10-late--${metro.pulso.n % 2 ? "a" : "b"}` : ""} />
                                        <BotonIcono icono="biblioteca" etiqueta="Biblioteca" activo={appView === "biblioteca"} onClick={() => selectMode("biblioteca")} variante="borde" />
                                    </span>
                                )}
                                {/* 0.8: lo que se hace con el diagrama sube a la franja
                                    del logo. Orden: Guardar · modo claro/oscuro · Pedalera. */}
                                {appView === "studio" && (appMode === "chord" ? (
                                    <BotonPartido
                                        etiqueta="Guardar acorde"
                                        icono="guardar"
                                        refPrincipal={botonGuardarRef}
                                        activo={!!guardando}
                                        onClick={() => guardando ? setGuardando(null) : abrirGuardarAcorde()}
                                        extraPrincipal={{ "aria-haspopup": "dialog", "aria-expanded": !!guardando }}
                                        etiquetaMenu="Exportar"
                                        opciones={salidasDelEstudio}
                                    />
                                ) : (
                                    <BotonPartido
                                        etiqueta="Mandar a Ejercicios"
                                        icono="ejercicios"
                                        onClick={abrirMandarPaso}
                                        etiquetaMenu="Exportar"
                                        opciones={salidasDelEstudio}
                                    />
                                ))}
                                <InterruptorModo />
                                {/* 0.11: en el teléfono la pedalera se abre desde aquí
                                    (antes, desde los cuatro botones de abajo). */}
                                {appView === "studio" && (
                                    <span class="md:hidden">
                                        <BotonIcono icono="panel" etiqueta={inspectorAbierto ? "Ocultar la pedalera" : "Pedalera"} activo={inspectorAbierto} onClick={() => alternarInspector()} variante="borde" />
                                    </span>
                                )}
                                {/* 0.21: solo el icono (Carlos: «se entiende ya»), y
                                    también en Drops, Banda, Escucha y Drone. */}
                                {(appView === "studio" || ["drops", "banda", "escucha", "drone"].includes(appView)) && (() => {
                                    const abierta = appView === "studio" ? inspectorAbierto : pedaleraSeccion;
                                    return (
                                        <button
                                            type="button"
                                            onClick={() => (appView === "studio" ? alternarInspector() : alternarPedaleraSeccion())}
                                            aria-pressed={abierta}
                                            aria-label={abierta ? "Ocultar la pedalera" : "Mostrar la pedalera"}
                                            class={`k-btn k-btn--touch k2-no-movil k5-panel k21-boton-pedalera ${abierta ? "k5-panel--activo" : "k-btn--ghost"}`}
                                            title={abierta ? "Ocultar la pedalera" : "Mostrar la pedalera"}
                                        >
                                            <Icono nombre="panel" />
                                        </button>
                                    );
                                })()}
                            </div>
                        </div>

                        {/* En móvil no caben ahí: bajan a su propia fila, a ancho
                            completo y repartidas a partes iguales. */}
                        {esSitio ? (
                            <div class="lg:hidden px-2 pb-1">
                                <NavSitio vista={appView} onIr={irA} fila />
                            </div>
                        ) : null}
                        {/* 0.11: en el teléfono las secciones bajan a la barra de
                            iconos de abajo (`BarraMovilTaller`). */}
                    </header>

                    {/* 0.2: el cuerpo. En la app, el raíl de secciones a la
                        izquierda; encima de todo, la pantalla de carga al
                        entrar desde el sitio. */}
                    <div class="k2-cuerpo-app">
                    {!esSitio && <RailTaller activo={appView === "studio" ? appMode : appView} onSelect={selectMode} latido={metro.sonando ? metro.pulso.n : null} drone={drone.sonando} escucha={escucha.abierta} banda={banda.sonando} />}
                    <div class={`k2-cuerpo-app__vista${pedaleraSeccion ? "" : " k21-sin-pedalera"}`}>

                    {/* --- LA PORTADA ---
                        Primera pantalla de cada carga. Los efectos que paran la
                        canción y el ejercicio ya miran `appView !== "song"` y
                        `!== "exercise"`, así que aquí se para todo solo. */}
                    {appView === "welcome" && <Landing onEntrar={selectMode} onIr={irA} />}

                    {/* --- EL RESTO DEL SITIO (prueba) --- */}
                    {appView === "about" && <SobreElProyecto onIr={irA} />}
                    {appView === "como" && <ComoSeHizo onIr={irA} />}
                    {(appView === "foro" || appView === "tienda") && <PaginaEnObra id={appView} onIr={irA} />}
                    {appView === "oido" && <Oido />}

                    {/* --- APARTADO CANCIÓN ---
                        Ocupa el sitio del lienzo: es otra tarea, no otra vista
                        del mismo mástil. El estado del estudio se queda intacto
                        debajo, así que al volver está todo como se dejó. */}
                    {CANCION_VISIBLE && appView === "song" && (
                        <SongEditor
                            key={song.id}
                            song={song}
                            setSong={setSong}
                            onIrAcordes={() => selectMode("chord")}
                            chordLibrary={chordLibrary}
                            onRemoveChord={removeChordFromLibrary}
                            onRenameChord={renameChordInLibrary}
                            onAuditionChord={auditionChord}
                            activeSectionId={activeSectionId}
                            setActiveSectionId={setActiveSectionId}
                            playhead={playhead}
                            isPlaying={isPlayingSong}
                            onPlay={playSong}
                            onStop={stopSong}
                            relojCancion={songPlaybackRef}
                            isLooping={isLooping}
                            setIsLooping={setIsLooping}
                            onExport={exportSong}
                            onImport={importSongJSON}
                            onNuevaCancion={nuevaCancion}
                            songs={fundirEnLista(songs, song)}
                            onAbrirCancion={abrirCancion}
                            onDuplicarCancion={duplicarCancion}
                            onBorrarCancion={borrarCancion}
                            onBorrarTodasLasCanciones={borrarTodasLasCanciones}
                            onBorrarTodosLosAcordes={borrarTodosLosAcordes}
                            onMandarAcordeA={mandarAcordeA}
                            onPreviewRhythm={previewRhythm}
                            onProbarGolpe={probarGolpe}
                            onStopPreview={stopPreviewRhythm}
                            previewSonando={previewSonando}
                            onAviso={showToast}
                            onElegirDestino={abrirMandarAcordeExistente}
                            onBiblioteca={() => selectMode("biblioteca")}
                        />
                    )}

                    {/* --- APARTADO EJERCICIOS --- */}
                    {appView === "exercise" && (
                        <div class="k18-ej k20">
                        <div class="k-tabs k18-ej__pestanas" role="tablist" aria-label="Ejercicios">
                            <button type="button" role="tab" aria-selected={ejPestana === "biblioteca"} class={`k-tab${ejPestana === "biblioteca" ? " k-tab--active" : ""}`} onClick={() => setEjPestana("biblioteca")}>Biblioteca</button>
                            <button type="button" role="tab" aria-selected={ejPestana === "fichas"} class={`k-tab${ejPestana === "fichas" ? " k-tab--active" : ""}`} onClick={() => setEjPestana("fichas")}>Mis fichas</button>
                        </div>
                        {ejPestana === "biblioteca" ? (
                            <BibliotecaEjercicios bases={Array.from({ length: numStrings }, (_, s) => stringBaseMIDI(s))} afinacion={tuning.slice(0, numStrings)}
                                                  instrumento={instrument} banda={banda} onAviso={showToast} />
                        ) : (
                        <ExerciseEditor
                            key={exercise.id}
                            exercise={exercise}
                            setExercise={setExercise}
                            isPlaying={isPlayingExercise}
                            onPlay={playExercise}
                            onStop={stopExercise}
                            pasoSonando={pasoSonando}
                            onExport={exportSong}
                            onNuevo={nuevoEjercicio}
                            exercises={fundirEnLista(exercises, exercise)}
                            onAbrirEjercicio={abrirEjercicio}
                            onDuplicarEjercicio={duplicarEjercicio}
                            onBorrarEjercicio={borrarEjercicio}
                            onBorrarTodosLosEjercicios={borrarTodosLosEjercicios}
                            onCargarEnMastil={cargarPasoEnMastil}
                            onCopia={exportExerciseJSON}
                            onImportar={importExerciseJSON}
                            onAviso={showToast}
                            onBiblioteca={() => selectMode("biblioteca")}
                        />
                        )}
                        </div>
                    )}

                    {/* --- 0.16: LA BANDA --- */}
                    {appView === "banda" && <Banda b={banda} onVerEnMastil={abrirDesdeBanda}
                        taller={{ bases: Array.from({ length: numStrings }, (_, s) => stringBaseMIDI(s)), afinacion: tuning.slice(0, numStrings),
                                  instrumento: instrument, etiquetas: scaleDisplayMode, maxTraste: Math.min(MAX_FRET, (MASTILES[instrument] || MASTILES.guitar6).trastes) }} />}

                    {/* --- 0.13: EL DRONE --- */}
                    {appView === "drone" && <Drone d={drone} delTaller={acordeParaElDrone()} />}

                    {/* --- 0.14: LOS DROPS --- */}
                    {appView === "drops" && (
                        <Drops instrumento={instrument} afinacion={tuning.slice(0, numStrings)}
                               bases={Array.from({ length: numStrings }, (_, s) => stringBaseMIDI(s))} onAviso={showToast} />
                    )}

                    {/* --- 0.14: ESCUCHA --- */}
                    {appView === "escucha" && <Escucha e={escucha} instrumento={instrument} afinacion={tuning.slice(0, numStrings)} nombreAfinacion={selectedTuningName} />}

                    {/* --- 0.10: EL METRÓNOMO --- */}
                    {appView === "metronomo" && (
                        <Metronomo m={metro} desacoplado={!!ventanaMetro} onDesacoplar={desacoplarMetro} onAcoplar={acoplarMetro} />
                    )}
                    {ventanaMetro && ventanaMetro.document.getElementById("k10-raiz") && ReactDOM.createPortal(
                        <Metronomo m={metro} compacto ventana={ventanaMetro} onAcoplar={acoplarMetro} />,
                        ventanaMetro.document.getElementById("k10-raiz")
                    )}

                    {/* --- 0.3: LA BIBLIOTECA --- */}
                    {appView === "biblioteca" && (() => {
                        const items = itemsBiblioteca();
                        const etiquetas = [];
                        items.forEach(i => i.etiquetas.forEach(e => { if (!etiquetas.includes(e)) etiquetas.push(e); }));
                        etiquetas.sort((a, b) => a.localeCompare(b, "es"));
                        return (
                            <Biblioteca
                                items={items}
                                todasLasEtiquetas={etiquetas}
                                onAbrir={(item) => abrirDesdeBiblioteca(item)}
                                onNuevo={nuevoDesdeBiblioteca}
                                onRenombrar={renombrarDesdeBiblioteca}
                                onDuplicar={duplicarDesdeBiblioteca}
                                onBorrar={borrarDesdeBiblioteca}
                                onBorrarVarios={borrarVariosDesdeBiblioteca}
                                onFijar={fijarDesdeBiblioteca}
                                onEtiquetas={etiquetarDesdeBiblioteca}
                                onImprimir={imprimirDesdeBiblioteca}
                                onCopia={copiaDesdeBiblioteca}
                                onAviso={showToast}
                            />
                        );
                    })()}

                    {/* ==============================================================
                        --- EL ESTUDIO (0.2) ---
                        Tres preguntas, en este orden:
                          qué tengo            → el lienzo, lo más grande posible
                          qué puedo hacer ahora → la barra de acción, arriba
                          cómo lo ajusto        → el inspector, a la derecha
                        El inspector es una columna fija desde 1280 px, un cajón
                        por debajo y una hoja que sube desde el dock en el
                        teléfono. La barra flotante de emojis ya no existe: sus
                        cinco botones son las cuatro pestañas y «Exportar».
                        ============================================================== */}
                    {appView === "studio" && (
                    <div class="k2-estudio">

                        <div class="k2-estudio__cuerpo">

                            {/* 0.11: girar el diagrama. Va pegado al borde de la pedalera:
                                si se abre, se corre con ella. */}
                            <button
                                type="button"
                                class={`k11-girar${inspectorAbierto ? " k11-girar--con-pedalera" : ""}${diagramaHorizontal ? " k11-girar--on" : ""}`}
                                aria-pressed={diagramaHorizontal}
                                aria-label="Diagrama en horizontal"
                                title={diagramaHorizontal ? "Volver al diagrama en vertical" : "Diagrama en horizontal: la cejuela a la izquierda y la 6.ª cuerda abajo"}
                                onClick={() => setDiagramaHorizontal(!diagramaHorizontal)}
                            >
                                {iconoGirar}
                                <span>{diagramaHorizontal ? "Horizontal" : "Vertical"}</span>
                            </button>

                            {/* --- EL LIENZO --- */}
                            <div class="k2-lienzo-zona">
                                {renderLegendStrip()}
                                {piezaTriadas()}

                                <div class="k8-hueco flex-1 min-h-0 w-full flex items-stretch justify-center relative">
                                    <TituloModo flota nombre={((RAIL_TALLER[0].find(x => x.id === appMode)) || {}).label || "Taller"} />
                                    {/* La piel del modo. Un cursor no es una piel: no se ve
                                        hasta que ya estás encima. Esto se ve de lejos, dice
                                        cómo salir, y no viaja al archivo exportado porque
                                        vive FUERA del SVG. */}
                                    {modoAMano && (
                                        <span class="k-rotulo-modo">Recorrido a mano · Esc para salir</span>
                                    )}
                                    {/* En el teléfono Tríadas va en la esquina del lienzo
                                        (Vaciar ya vive arriba, junto a deshacer). */}
                                    {botonTriadas("k2-vaciar--esquina md:hidden")}
                                    <div class={`kp-milimetrado k8-mesa${diagramaHorizontal ? " k11-horizontal" : ""}${appMode === "scale" || appMode === "arpeggio" ? " k8-mesa--con-abajo" : ""}${appMode === "scale" ? " k9-mesa--triadas" : ""}${(appMode === "scale" || appMode === "arpeggio") && showLegend ? " k10-con-grados" : ""}${appMode === "scale" && scaleTriads && triadasVisibles.length > 0 ? " k10-con-triadas" : ""} min-h-0 p-2 sm:p-4 rounded-2xl border flex flex-col gap-2`} style={{ borderColor: 'var(--k-divider)', ...(diagramaHorizontal ? { "--k11-lupa": `${columnaH.lupa || 72}px` } : {}) }}>
                                        {/* 0.8: deshacer y rehacer, arriba de la mesa: junto a lo que cambian. */}
                                        <div class="k8-mesa__arriba" role="toolbar" aria-label="Historial del diagrama">
                                            <BotonIcono icono="deshacer" etiqueta="Deshacer (Ctrl+Z)" onClick={() => pulsarDeshacer(false)} disabled={!historial.hayQueDeshacer} />
                                            <BotonIcono icono="rehacer" etiqueta="Rehacer (Ctrl+Shift+Z)" onClick={() => pulsarDeshacer(true)} disabled={!historial.hayQueRehacer} />
                                            {/* 0.11: en el teléfono el botón de girar va aquí, en la
                                                fila de deshacer: flotando encima tapaba deshacer y Vaciar. */}
                                            <button
                                                type="button"
                                                class={`k11-girar-movil md:hidden${diagramaHorizontal ? " k11-girar--on" : ""}`}
                                                aria-pressed={diagramaHorizontal}
                                                aria-label={diagramaHorizontal ? "Volver al diagrama en vertical" : "Diagrama en horizontal"}
                                                onClick={() => setDiagramaHorizontal(!diagramaHorizontal)}
                                            >
                                                {iconoGirar}
                                            </button>
                                            {/* 0.9: Vaciar, al lado de deshacer: lo que borra junto a
                                                lo que lo devuelve. */}
                                            {modoEditable && (
                                                <button
                                                    type="button"
                                                    onClick={vaciarConDeshacer}
                                                    disabled={mastilVacio}
                                                    class="k-btn k-btn--ghost k2-boton-texto k9-vaciar"
                                                    aria-label="Vaciar el mástil"
                                                    title="Vaciar el mástil (se puede deshacer)"
                                                >
                                                    <Icono nombre="papelera" />
                                                    <span>Vaciar</span>
                                                </button>
                                            )}
                                        </div>
                                    <div class="k8-mesa__cuerpo flex-1 min-h-0 flex flex-col xl:flex-row items-center xl:items-stretch justify-center gap-3 xl:gap-6">
                                        <div class="k8-mesa__fila flex-1 min-h-0 flex items-center justify-center gap-2 md:gap-3">
                                            {piezaTriadas(true)}
                                            {/* Tercera vuelta: diagrama + mini-mástil en su propia
                                                columna, para que las tríadas sigan a la izquierda
                                                también en horizontal. En vertical es `display: contents`. */}
                                            <div class="k11-columna" ref={columnaRef}>
                                            <div class={"k-lienzo" + (modoAMano ? " k-lienzo--a-mano" : "")}>
                                        <DiagramaKharo escena={escenaDelEstudio()} interaccion={interaccionDelEstudio()} />
                                    </div>

                                            {/* 0.9: la lupa sustituye a Trastes y Posición. */}
                                            {/* 0.11: en horizontal el mini-mástil va acostado, debajo del diagrama. */}
                                            {diagramaHorizontal
                                                ? <VentanaMastil {...propsVentana} orientacion="horizontal" className="flex" largo={columnaH.largo || undefined} />
                                                : <VentanaMastil {...propsVentana} className="hidden md:flex k12-lupa-lado" />}
                                            </div>
                                        </div>

                                        {/* En el teléfono la lupa se acuesta y va debajo del
                                            mástil: a los lados taparía las cuerdas de fuera. */}
                                        {!diagramaHorizontal && <VentanaMastil {...propsVentana} orientacion="horizontal" className="flex md:hidden k12-lupa-abajo" />}

                                        {/* La leyenda de grados, en columna (sólo Escalas y
                                            Arpegios, y sólo si cabe). Se enciende y se apaga
                                            desde Vista; su × apaga ese mismo interruptor. */}
                                        {renderIntervalLegend()}
                                    </div>
                                    {/* 0.8: la leyenda se podía cerrar con su × y no había
                                        forma de volver a abrirla desde la mesa. */}
                                    {(appMode === "scale" || appMode === "arpeggio") && (
                                        <div class="k8-mesa__abajo">
                                            <button
                                                type="button"
                                                onClick={() => setShowLegend(v => !v)}
                                                aria-pressed={showLegend}
                                                class={`k-btn k2-boton-texto k8-colores ${showLegend ? "k8-colores--activo" : "k-btn--ghost"}`}
                                                title={showLegend ? "Ocultar los grados" : "Ver los grados"}
                                            >
                                                <Icono nombre="estilo" />
                                                <span>Grados</span>
                                            </button>
                                            {/* 0.9: Tríadas, junto a Colores y con su mismo aspecto. */}
                                            {appMode === "scale" && (
                                                <button
                                                    type="button"
                                                    onClick={() => activarTriadas(!scaleTriads)}
                                                    disabled={!hayTriadasEnLaEscala}
                                                    aria-pressed={scaleTriads}
                                                    class={`k-btn k2-boton-texto k9-triadas ${scaleTriads ? "k9-triadas--activo" : ""}`}
                                                    title={hayTriadasEnLaEscala
                                                        ? "Los siete acordes que salen de la escala: elige uno para verlo dentro de ella"
                                                        : "Esta escala no llega a siete notas: no hay terceras que apilar"}
                                                >
                                                    <Icono nombre="triadas" />
                                                    <span>Tríadas</span>
                                                </button>
                                            )}
                                        </div>
                                    )}
                                    </div>
                                </div>

                                {/* --- 0.5: LA PÍLDORA DEL SONIDO ---
                                    Escuchar, tempo y volumen juntos y pegados
                                    al mástil: lo que oyes, junto a lo que ves.
                                    El volumen deja de depender del clic
                                    derecho, que en el teléfono no existe. */}
                                <div class="k8-pie">
                                {/* 0.8: Tutorial ya está; lo que hace llega en otra etapa. */}
                                <MenuAyuda className="k8-pie__ayuda k2-no-movil" opciones={[
                                    { icono: "teclado", label: "Atajos de teclado", kbd: "?", hacer: () => setDialogoEstudio("atajos") },
                                    { icono: "abrir", label: "Tutorial", hacer: () => showToast("El tutorial llega pronto.") }
                                ]} />
                                <div class="k5-pildora" role="group" aria-label="Sonido" style={{ position: "relative" }}>
                                    <button
                                        type="button"
                                        /* `aria-disabled` y no `disabled`: un botón
                                           desactivado no recibe el clic derecho, y la
                                           velocidad se quiere cambiar justo mientras suena. */
                                        onClick={() => { if (!isPlayingSequence) triggerStrumOrSequence(); }}
                                        onContextMenu={(e) => { e.preventDefault(); abrirMenuVelocidad(); }}
                                        {...crearPulsacionLarga(pulsoVelocidadRef, abrirMenuVelocidad)}
                                        aria-disabled={isPlayingSequence}
                                        aria-expanded={menuVelocidad}
                                        class={`k-btn k5-pildora__tocar k5-vel--${velocidad}`}
                                        aria-label={`${appMode === "chord" ? "Rasguear el acorde" : "Reproducir el recorrido"}, velocidad ${velocidadActual.label.toLowerCase()} (P). Clic derecho para cambiar la velocidad`}
                                        title={`${appMode === "chord" ? "Rasguear" : "Reproducir"} · ${velocidadActual.label}, ${velocidadActual.termino} (P). Clic derecho: velocidad`}
                                    >
                                        <Icono nombre="reproducir" tam={16} />
                                        <span class="k2-solo-escritorio">{appMode === "chord" ? "Rasguear" : "Reproducir"}</span>
                                    </button>
                                    {menuVelocidad && (
                                        <React.Fragment>
                                            <div
                                                class="fixed inset-0 z-40"
                                                onClick={() => setMenuVelocidad(false)}
                                                onContextMenu={(e) => { e.preventDefault(); setMenuVelocidad(false); }}
                                            />
                                            <div ref={velocidadesRef} class="k5-velocidades" role="radiogroup" aria-label="Velocidad">
                                                {VELOCIDADES.map(v => (
                                                    <button
                                                        key={v.id}
                                                        type="button"
                                                        role="radio"
                                                        aria-checked={v.id === velocidad}
                                                        aria-label={`${v.label}: ${pistaVelocidad(v)}`}
                                                        data-pista={pistaVelocidad(v)}
                                                        onClick={() => { setVelocidad(v.id); setMenuVelocidad(false); }}
                                                        class={`k5-velocidad k5-vel--${v.id} ${v.id === velocidad ? "k5-velocidad--elegida" : ""}`}
                                                    >
                                                        {v.label}
                                                    </button>
                                                ))}
                                            </div>
                                        </React.Fragment>
                                    )}
                                    <span class="k5-pildora__sep" aria-hidden="true"></span>
                                    <button
                                        type="button"
                                        class="k2-icono k2-icono--suave"
                                        aria-label="Volumen"
                                        title="Volumen"
                                        aria-haspopup="dialog"
                                        aria-expanded={!!menuVolumen}
                                        onClick={(e) => {
                                            const r = e.currentTarget.getBoundingClientRect();
                                            abrirMenuVolumen(r.left, r.top - 140);
                                        }}
                                    >
                                        <Icono nombre="altavoz" />
                                    </button>
                                    {menuVolumen && (
                                        <MenuVolumen
                                            x={menuVolumen.x}
                                            y={menuVolumen.y}
                                            onProbar={() => { if (!isPlayingSequence) triggerStrumOrSequence(); }}
                                            onCerrar={() => setMenuVolumen(null)}
                                        />
                                    )}
                                </div>
                                </div>

                                <p class="k-hint k12-pista select-none text-center px-3 py-1">
                                    <span aria-hidden="true" style={{ color: 'var(--k-accent)' }}>●</span>
                                    {pistaDelLienzo()}
                                </p>
                            </div>

                            {/* El velo: sólo cuando el inspector es un cajón o una hoja
                                (por debajo de 1280 px). Tocar fuera lo cierra. */}
                            {inspectorAbierto && (
                                <div class="k2-velo" onClick={() => alternarInspector(false)} aria-hidden="true" />
                            )}

                            {/* --- EL INSPECTOR --- */}
                            {inspectorAbierto && (
                                <aside class="k2-inspector k6-inspector k11-pedalera" aria-label="Pedalera: ajustes del diagrama">
                                    <div class="k-sheet-handle md:hidden"></div>
                                    <div class="k2-inspector__cabeza k6-inspector__cabeza">
                                        {/* 0.8: el título con su subtítulo; si el ratón se queda
                                            3 s encima, sale qué se hace aquí (textos con voz-kharo). */}
                                        <div class="k8-pedalera-titulo" aria-describedby="k8-pedalera-ayuda">
                                            <h2 class="k6-inspector__titulo">Pedalera</h2>
                                            <p class="k8-pedalera-titulo__sub">Configuración del Lado A</p>
                                            <p id="k8-pedalera-ayuda" role="tooltip" class="k8-pedalera-titulo__ayuda">Un pedal por ajuste: afinación, etiquetas, colores y estilo de la hoja.</p>
                                        </div>
                                        <BotonIcono icono="cerrar" etiqueta="Cerrar la pedalera" onClick={() => alternarInspector(false)} className="k2-cerrar-inspector" />
                                    </div>

                                    {/* 0.6: sin pestañas. La pedalera entera, de arriba abajo. */}
                                    <div class="k2-inspector__cuerpo k6-inspector__cuerpo">
                                        {piezaPedalera()}
                                    </div>
                                </aside>
                            )}
                        </div>

                        {/* 0.11: el dock de pedales del teléfono se quitó; la
                            pedalera se abre desde su botón de la cabecera. */}

                        {/* --- EXPORTAR --- */}
                        {dialogoEstudio === "exportar" && (
                            <Dialogo
                                titulo="Exportar el diagrama"
                                descripcion={`${width} × ${height} px · ${numStrings} cuerdas · ${numFrets} trastes. Sale tal cual lo ves.`}
                                onCerrar={() => setDialogoEstudio(null)}
                            >
                                <Campo etiqueta="Nombre del archivo" ayuda="Se le añade «_kharo» y la extensión del formato.">
                                    {(id, ayuda) => (
                                        <input id={id} type="text" aria-describedby={ayuda} value={nombreArchivoExport} onChange={(e) => setNombreArchivoExport(e.target.value)} placeholder={chordName || "diagrama"} />
                                    )}
                                </Campo>
                                <div class="k2-formatos">
                                    {[
                                        { id: "png", titulo: "PNG", detalle: "Imagen en alta resolución (×3). Para redes, documentos y presentaciones.", hacer: exportPNG },
                                        { id: "svg", titulo: "SVG", detalle: "Vectorial y ligero: se ve nítido a cualquier tamaño. Para la web.", hacer: exportSVG },
                                        { id: "ai", titulo: "SVG para Illustrator", detalle: "Con la cabecera que espera Illustrator, para seguir editándolo.", hacer: exportSVGForIllustrator }
                                    ].map(f => (
                                        <button key={f.id} type="button" class="k2-formato" onClick={() => { f.hacer(); setDialogoEstudio(null); }}>
                                            <span class="k2-formato__titulo">{f.titulo}</span>
                                            <span class="k2-formato__detalle">{f.detalle}</span>
                                        </button>
                                    ))}
                                </div>
                            </Dialogo>
                        )}

                        {/* --- ATAJOS --- */}
                        {dialogoEstudio === "atajos" && (
                            <Dialogo titulo="Atajos de teclado" onCerrar={() => setDialogoEstudio(null)} ancho="480px">
                                <dl class="k2-atajos">
                                    {[
                                        ["1 · 2 · 3 · 4", "Acordes, Escalas, Arpegios, Libre"],
                                        ["P", "Escuchar"],
                                        ["[ y ]", "Mover la ventana del mástil"],
                                        ["E", "Exportar"],
                                        ["Ctrl + Z", "Deshacer"],
                                        ["Ctrl + Shift + Z", "Rehacer"],
                                        ["Esc", "Cerrar un menú o salir de «A mano»"],
                                        ["?", "Ver esta lista"]
                                    ].map(([tecla, que]) => (
                                        <div key={tecla} class="k2-atajos__fila"><dt><kbd>{tecla}</kbd></dt><dd>{que}</dd></div>
                                    ))}
                                </dl>
                                <p class="k2-ayuda">Los atajos no funcionan mientras escribes en un campo.</p>
                            </Dialogo>
                        )}
                    </div>
                    )}

                    </div>
                    {cargandoTaller && <CargaTaller texto={cargandoTaller === "portada" ? "Volviendo a la portada…" : null} />}
                    </div>

                    {/* 0.11: en el teléfono, las siete secciones abajo, en iconos. */}
                    {!esSitio && <BarraMovilTaller activo={appView === "studio" ? appMode : appView} onSelect={selectMode} />}

                    {/* --- LOS MENÚS DE CLIC DERECHO ---
                        Van FUERA del SVG: son piel, no obra, así que usan el
                        sistema de diseño y no viajan en el archivo exportado.

                        Los tres montan el MISMO componente. Antes eran dos
                        copias literales de cuarenta líneas cada una, y añadir un
                        tercer menú habría sido una tercera copia. */}

                    {menuFlecha && (
                        <MenuContextualAccesible
                            x={menuFlecha.x}
                            y={menuFlecha.y}
                            titulo={`Flecha ${menuFlecha.numero || menuFlecha.i + 1}`}
                            onCerrar={() => setMenuFlecha(null)}
                            opciones={[
                                { label: "Eliminar esta flecha", hacer: () => quitarDestinoDeFlecha(menuFlecha.i), ayuda: "Saca del recorrido la nota a la que apunta" },
                                { label: "Cortar el recorrido aquí", hacer: () => cortarRecorridoEn(menuFlecha.i), ayuda: "El recorrido termina en esta flecha" },
                                { label: "Invertir este salto", hacer: () => invertirSaltoEn(menuFlecha.i), ayuda: "Cambia el orden de las dos notas que une" },
                                { label: "Invertir el recorrido", hacer: () => invertirRecorrido(), ayuda: "Le da la vuelta entera" },
                                { label: "Reiniciar el recorrido", hacer: () => reiniciarRecorrido(), ayuda: "Vuelve al automático" }
                            ]}
                        />
                    )}

                    {/* --- MENÚ DE UNA NOTA DEL MÁSTIL ---
                        Lo que se puede hacer con una nota concreta sin salir del
                        mástil. En Libre es además la única forma de quitar una:
                        el clic izquierdo añade al recorrido y no puede hacer las
                        dos cosas. */}
                    {menuTipoTocar && (appMode === "scale" || appMode === "arpeggio") && (
                        <MenuContextualAccesible
                            x={menuTipoTocar.x}
                            y={menuTipoTocar.y}
                            titulo={appMode === "scale" ? "Escala" : "Arpegio"}
                            onCerrar={() => setMenuTipoTocar(null)}
                            opciones={opcionesTipoTocar}
                        />
                    )}
                    {menuNota && (
                        <MenuContextualAccesible
                            x={menuNota.x}
                            y={menuNota.y}
                            titulo={menuNota.nombre}
                            onCerrar={() => setMenuNota(null)}
                            opciones={[
                                {
                                    label: "Escucharla",
                                    hacer: () => playSingleNoteAudio(menuNota.s, menuNota.f),
                                    ayuda: "Suena sin tocar el recorrido"
                                },
                                {
                                    label: menuNota.enRecorrido ? "Sacar del recorrido" : "Añadir al recorrido",
                                    hacer: () => menuNota.enRecorrido
                                        ? alternarEnRecorrido(menuNota.s, menuNota.f)
                                        : anadirAlRecorrido(menuNota.s, menuNota.f),
                                    ayuda: menuNota.enRecorrido
                                        ? "Deja de tocarse, pero la nota sigue dibujada"
                                        : "Se añade al final del orden"
                                },
                                {
                                    label: "Quitar la nota",
                                    hacer: () => quitarNotaLibre(menuNota.s, menuNota.f),
                                    ayuda: "Se va del dibujo y del recorrido",
                                    desactivada: appMode !== "free",
                                    estilo: { color: 'var(--k-danger)' }
                                },
                                {
                                    label: "Reiniciar el recorrido",
                                    hacer: () => reiniciarRecorrido(),
                                    ayuda: "Vuelve al orden automático"
                                }
                            ]}
                        />
                    )}

                    {/* --- MENÚ DE UNA TRÍADA (clic derecho sobre su ficha) ---
                        Fijar una tríada y hacer algo con ella son cosas
                        distintas, así que son gestos distintos: el clic la deja
                        puesta y esto decide qué hacer con ella.

                        Mandar a Ejercicios tiene DOS lecturas y aquí están las
                        dos: el grado entero —el mapa, para recorrer el mástil— y
                        cada agrupación por separado —la forma que cabe en la
                        mano, para tocarla—. Mandando siempre el grado entero
                        salía el dibujo de la escala, que no es lo que se ve
                        cuando miras una envolvente. */}
                    {menuTriada !== null && (() => {
                        const g = triadasVisibles.find(x => x.grado === menuTriada.grado);
                        if (!g) return null;

                        const zonas = zonasDeUnGrado(g.posiciones);

                        const opciones = [
                            {
                                label: "Abrir en Arpegios",
                                ayuda: "Verla en el mástil como arpegio, en el mismo sitio",
                                hacer: () => abrirTriadaComoArpegio(g)
                            }
                        ];

                        /* Dos formas de mandarla, no más (Carlos, 2026-10-04): la
                         * tríada entera de la ventana, o una ficha por posición.
                         * Mandar una sola agrupación suelta y «Quitar la
                         * selección» (eso ya lo hace «Todas») se quitaron. */
                        opciones.push({
                            label: `Toda la tríada (${g.posiciones.length} notas)`,
                            ayuda: "Todas sus notas en la ventana, con la escala alrededor",
                            hacer: () => mandarTriadaAEjercicio(g, g.posiciones, "")
                        });

                        if (zonas.length > 1) opciones.push({
                            label: `Cada posición, un paso (${zonas.length})`,
                            ayuda: "Una ficha por cada forma que cabe en la mano",
                            hacer: () => mandarCadaAgrupacion(g)
                        });

                        return (
                            <MenuContextualAccesible
                                x={menuTriada.x}
                                y={menuTriada.y}
                                titulo={`${g.romano} · ${g.triada}`}
                                onCerrar={() => setMenuTriada(null)}
                                opciones={opciones}
                            />
                        );
                    })()}

                    {guardando && (
                        <PanelGuardarAcorde
                            ancla={botonGuardarRef.current}
                            chord={guardando.chord}
                            repetido={guardando.repetido}
                            canciones={fundirEnLista(songs, song)}
                            idAbierta={song.id}
                            onGuardar={confirmarGuardarAcorde}
                            onCerrar={() => setGuardando(null)}
                        />
                    )}
                    {mandar && (
                        <DialogoMandar
                            titulo={mandar.tipo === "paso" ? "Mandar el recorrido" : (mandar.existente ? `Mandar «${mandar.chord.name}»` : "Guardar el acorde")}
                            descripcion={mandar.tipo === "paso"
                                ? "La digitación con su recorrido, como un paso que se practica a tu tempo."
                                : (mandar.existente
                                    ? "Se añade un compás con este acorde al final de la sección que elijas."
                                    : "Se guarda en tu biblioteca y, si quieres, se añade ya a una canción.")}
                            etiquetaNombre={mandar.existente ? null : (mandar.tipo === "paso" ? "Nombre del paso" : "Nombre del acorde")}
                            nombre={mandar.nombre}
                            onNombre={(v) => setMandar(prev => ({ ...prev, nombre: v }))}
                            grupos={gruposDeDestino()}
                            valor={mandar.destino}
                            onValor={(v) => setMandar(prev => ({ ...prev, destino: v }))}
                            ir={mandar.ir}
                            onIr={mandar.tipo === "acorde" && mandar.destino === "biblio" ? null : (v) => setMandar(prev => ({ ...prev, ir: v }))}
                            textoIr={mandar.tipo === "paso" ? "Ir al ejercicio después" : "Ir a la canción después"}
                            textoAccion={mandar.tipo === "paso" ? "Mandar" : (mandar.destino === "biblio" ? "Guardar" : "Guardar y añadir")}
                            onAceptar={confirmarMandar}
                            onCerrar={() => setMandar(null)}
                        />
                    )}

                    {imprenta && <Imprenta key={imprenta.id} trabajo={imprenta} chordLibrary={chordLibrary} onLista={imprentaLista} />}

                    {/* 0.3: lo que está sonando, abajo a la izquierda. */}
                    <Reproduciendo
                        sonando={[
                            previewSonando && { id: "ritmo", nombre: "rasgueo", texto: `Rasgueo «${previewNombre || "sin nombre"}» en bucle`,
                                pausado: audioPausado, onPausa: alternarPausa, onParar: () => { stopPreviewRhythm(); reanudarAudio(); } },
                            /* 0.11: en Canción ya lo dice el Transporte de la pedalera. */
                            isPlayingSong && appView !== "song" && (() => {
                                const sec = playhead && song.sections.find(x => x.id === playhead.sectionId);
                                return { id: "cancion", nombre: "canción", texto: `Canción «${song.title || "sin título"}»${sec ? " · " + sec.name : ""}`,
                                    pausado: audioPausado, onPausa: alternarPausa, onParar: () => { stopSong(); reanudarAudio(); } };
                            })(),
                            isPlayingExercise && { id: "ejercicio", nombre: "ejercicio", texto: `Ejercicio «${exercise.title || "sin título"}»`,
                                pausado: audioPausado, onPausa: alternarPausa, onParar: () => { stopExercise(); reanudarAudio(); } },
                            // 0.16: la banda, con su pausa y su stop.
                            banda.sonando && { id: "banda", nombre: "banda", color: "#E0446A", texto: `Banda · ${banda.prog.nombre} · ${banda.est.nombre} · ${banda.config.tempo} bpm`,
                                pausado: bandaPausado, onPausa: () => pausarReloj(window.__kharoBanda, bandaPausado, setBandaPausado), onParar: banda.parar },
                            // 0.13: el drone y el metrónomo salen siempre, cada uno con lo suyo.
                            drone.sonando && { id: "drone", nombre: "drone", color: "#3DBE8B", texto: `Drone · ${nombreDrone(drone.config).nombre}`,
                                pausado: dronePausado, onPausa: () => pausarReloj(window.__kharoDrone, dronePausado, setDronePausado), onParar: drone.parar },
                            metro.sonando && {
                                id: "metronomo", nombre: "metrónomo", color: "#E5654B",
                                texto: `Metrónomo · ${metro.config.bpm} bpm · ${metro.config.num}/${metro.config.den} · ${figuraMetro(metro.config.figura).nombre}`,
                                pausado: metroPausado, onPausa: () => pausarReloj(window.__kharoMetronomo, metroPausado, setMetroPausado), onParar: metro.parar
                            }
                        ].filter(Boolean)}
                    />

                    {borradoPendiente && (
                        <DialogoBorrar
                            titulo={borradoPendiente.titulo}
                            pierde={borradoPendiente.pierde}
                            conserva={borradoPendiente.conserva}
                            textoBorrar={borradoPendiente.textoBorrar}
                            onBorrar={borradoPendiente.hacer}
                            onCerrar={() => setBorradoPendiente(null)}
                        />
                    )}

                    {/* --- NOTIFICATION TOAST BAR --- */}
                    {toast.show && (
                        <div
                            style={{backgroundColor:'var(--k-surface-raised)', border:'1px solid var(--k-border)', boxShadow:'var(--k-shadow-inset), var(--k-shadow-float)'}}
                            role="status"
                            aria-live="polite"
                            class={"k2-aviso fixed bottom-5 right-5 z-50 k-ink px-5 py-3 rounded-xl shadow-2xl flex items-center gap-2.5" + (toast.accion ? "" : " k2-aviso--rebote")}
                        >
                            <span class="w-2 h-2 rounded-full shrink-0" style={{backgroundColor:'var(--k-highlight)'}}></span>
                            <span class="k-text-sm font-semibold">{toast.message}</span>
                            {toast.accion && (
                                <button
                                    onClick={pulsarAccionDelToast}
                                    class="k-btn k-btn--outline k-text-sm px-3 py-1.5 ml-1 shrink-0"
                                >
                                    {toast.accion.texto}
                                </button>
                            )}
                        </div>
                    )}

                    {/* --- PIE ---
                        Sólo en la portada. En el estudio eran 33 px de alto que
                        se le quitaban al mástil para decir algo que no cambia. */}
                    {esSitio && (
                    <footer class="k12-pie hidden md:block py-2 px-4 text-center k-ink-faint k-text-xs shrink-0 z-10" style={{backgroundColor:'var(--k-bg-deep)', borderTop:'1px solid var(--k-divider)'}}>
                        <p>© 2026 Kharo Studio. Diseñado para creadores de contenido de música y educadores.</p>
                        <CreditoSonidos corto />
                    </footer>
                    )}
                </div>
                </StyleContext.Provider>
            );
        }

        // Render the application
        const rootElement = document.getElementById("root");
        const root = ReactDOM.createRoot(rootElement);
        root.render(<App />);
