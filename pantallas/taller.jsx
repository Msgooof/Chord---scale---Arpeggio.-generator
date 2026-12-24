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
            /* 0.21 · La pedalera de Drops, Banda, Afinador y Drone también se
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
                return (!CANCION_VISIBLE && sig === "song") || (!BIBLIOTECA_VISIBLE && sig === "biblioteca") ? "studio" : sig;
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
            // «Entrenar el oído», desde el sitio, entra directo a su sección.
            const [ejDestino, setEjDestino] = useState(null);
            useEffect(() => { if (appView !== "exercise") setEjDestino(null); }, [appView]);
            // El color de la sección abierta, para lo que flota encima (menús, diálogos).
            useEffect(() => {
                const id = appView === "studio" ? appMode : appView;
                document.documentElement.style.setProperty("--sec-abierta", COLOR_SECCION(id) || "var(--plano-azul)");
            }, [appView, appMode]);
            const setEjPestana = (x) => { setEjPestanaCruda(x); try { localStorage.setItem("kharo.ejercicios.pestana", x); } catch (e) {} };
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
            const [pausaEn, setPausaEn] = useState(null);   // la nota por la que sigue tras la pausa
            const toqueRef = useRef(null);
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

            /* Modo libre: el mástil entero pasa a ser pulsable y el recorrido lo
             * escribes tú, nota a nota, sin tener que elegir entre lo que
             * propone un preset. */
            /* En Libre el mástil arranca vacío y sin fórmula. `guiaEscala`
             * dibuja una escala por debajo como referencia, apagada por defecto:
             * el sentido de esta sección es el papel en blanco, y quien quiera
             * la guía la enciende. */
            const [guiaEscala, setGuiaEscala] = useState(false);

            /* El menú de clic derecho de una nota del mástil. Mismo trato que
             * `menuFlecha`: coordenadas de pantalla, porque es
             * donde ocurrió el clic. */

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
                if (!menuFlecha && !modoAMano) return;
                const alPulsar = (e) => {
                    if (e.key !== "Escape") return;
                    /* Un Esc cierra UNA cosa, la de más arriba: si hay un menú
                     * abierto cierra el menú y deja el modo, que es lo que
                     * espera quien acaba de abrirlo por error. */
                    if (menuFlecha) {
                        setMenuFlecha(null);
                        return;
                    }
                    if (modoAMano) setEditandoPath(false);
                };
                window.addEventListener("keydown", alPulsar);
                return () => window.removeEventListener("keydown", alPulsar);
            }, [menuFlecha, modoAMano]);

            /* Y se cierran al cambiar de apartado o de modo. Los tres se pintan
             * fuera de la rama del estudio —son capas sobre toda la ventana— así
             * que uno abierto sobrevivía al salto a Canción y se quedaba ahí
             * flotando, con su backdrop tragándose los clics. */
            useEffect(() => {
                setMenuFlecha(null);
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
                if (id === "song" || id === "exercise" || id === "biblioteca" || id === "metronomo" || id === "drone" || id === "afinador" || id === "drops" || id === "banda") {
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
                                : gradoDeArpegio(arpeggioType, relativeSemi);

                            arpeggioDots.push({
                                s: s,
                                f: f,
                                isRoot: isRoot,
                                label: label,
                                degreeStr: gradoDeArpegio(arpeggioType, relativeSemi)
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
                        label: scaleDisplayMode === "note" ? NOTE_NAMES[notePitch] : gradoDeArpegio(arpeggioType, relativeSemi),
                        degreeStr: gradoDeArpegio(arpeggioType, relativeSemi)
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
                        label: scaleDisplayMode === "note" ? NOTE_NAMES[notePitch] : gradoDeArpegio(arpeggioType, relativeSemi),
                        degreeStr: gradoDeArpegio(arpeggioType, relativeSemi),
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
                            : gradoDeArpegio(arpeggioType, relativeSemi);

                        openNotes.push({
                            s: s,
                            isRoot: isRoot,
                            label: label,
                            degreeStr: gradoDeArpegio(arpeggioType, relativeSemi)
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

            /* --- 0.24: PAUSA ------------------------------------------------
             * `callar` corta lo que suena y lo que quedaba por sonar. `pausar`
             * recuerda además por qué nota iba, para seguir desde ahí. Cambiar
             * de sección, de escala, de tónica o de ventana calla y empieza de
             * cero: el recorrido ya es otro. */
            const callar = () => {
                const toque = toqueRef.current;
                if (!toque) return null;
                toqueRef.current = null;
                toque.relojes.forEach(clearTimeout);
                synthInstance.callar(toque.grupo);
                setIsPlayingSequence(false);
                return toque;
            };
            const pausar = () => {
                const toque = callar();
                if (!toque || !toque.sigue) return;
                const sigue = toque.desde + Math.floor((synthInstance.ctx.currentTime - toque.inicio) / toque.paso) + 1;
                setPausaEn(sigue < toque.total ? sigue : null);
            };
            useEffect(() => { callar(); setPausaEn(null); },
                [appView, appMode, scaleRoot, scaleType, arpeggioRoot, arpeggioType, startingFret, numFrets, instrument, tuning]);
            useEffect(() => () => { callar(); }, []);

            // --- REPRODUCCIÓN SECUENCIAL DE AUDIO EN CADENA (PLAYBACK ENGINE) ---
            const triggerStrumOrSequence = () => {
                if (isPlayingSequence) { pausar(); return; }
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
                const total = notesToPlay.length;
                const desde = pausaEn !== null && pausaEn < total ? pausaEn : 0;
                setPausaEn(null);

                const toque = { grupo: [], relojes: [], inicio: synthInstance.ctx.currentTime, paso, desde, total, sigue: appMode !== "chord" };
                synthInstance.grupo = toque.grupo;
                notesToPlay.slice(desde).forEach((item, index) => {
                    const delay = index * paso;
                    synthInstance.playNote(item.midi, 1.1, delay);
                    toque.relojes.push(setTimeout(() => lanzarOnda(item.s, item.f), delay * 1000));
                });
                synthInstance.grupo = null;
                // Hasta que se apaga la última nota, no cuando empieza: mientras suena, se puede pausar.
                toque.relojes.push(setTimeout(() => { toqueRef.current = null; setIsPlayingSequence(false); }, ((total - desde - 1) * paso + 1.2) * 1000));
                toqueRef.current = toque;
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
                        const degreeStr = appMode === "arpeggio" ? gradoDeArpegio(arpeggioType, semitoneOffset) : INTERVAL_DEGREES[semitoneOffset];
                        items.push({
                            semis: semitoneOffset,
                            degreeStr,
                            degreeName: NOMBRES_TENSION[degreeStr] || DEGREE_NAMES[semitoneOffset],
                            degreeCorto: DEGREE_CORTOS[semitoneOffset],
                            noteName: NOTE_NAMES[(rootPitch + semitoneOffset) % 12],
                            color: getIntervalColor(degreeStr)
                        });
                    }
                });
                return items;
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
                        ? "Elige una tríada de la lista para verla dentro de la escala."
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
                        ? "Toca una nota para quitarla. Clic derecho o pulsación larga sobre una flecha, más opciones."
                        : "Clic derecho o pulsación larga sobre una flecha para cambiar el recorrido.";
                }
                return appMode === "free" ? "Toca una casilla para poner una nota y tócala otra vez para quitarla." : "Toca una nota para oírla.";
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

            const [mandar, setMandar] = useState(null);

            /* El paso entre el sitio y el Taller (`Telon`, en sitio.jsx). La sección
             * se monta mientras el color tapa la pantalla, y no se abre hasta
             * que está puesta y han llegado los sonidos de la guitarra (o pasan
             * 2,5 s: sin ellos la app también funciona).
             * `que`: { nombre, icono, color, tinta, aros }; sin nombre, solo aros;
             * sin icono, el del Taller. */
            const [telon, setTelon] = useState(null);
            const telonRef = useRef(false), dondeTocoRef = useRef(null);
            useEffect(() => {
                const toque = (e) => { dondeTocoRef.current = { x: e.clientX, y: e.clientY }; };
                const tecla = () => { dondeTocoRef.current = null; };
                window.addEventListener("pointerdown", toque, true);
                window.addEventListener("keydown", tecla, true);
                return () => { window.removeEventListener("pointerdown", toque, true); window.removeEventListener("keydown", tecla, true); };
            }, []);
            const conTelon = (que, hacer) => {
                if (telonRef.current) return;
                if (INICIO_QUIETO.matches) { hacer(); return; }
                telonRef.current = true;
                const desde = dondeTocoRef.current || { x: window.innerWidth / 2, y: window.innerHeight / 2 };
                setTelon({ ...que, ...desde, fase: "entra" });
                const fase = (f) => setTelon(p => p && ({ ...p, fase: f }));
                let sonidos = null;
                if (que.nombre) { synthInstance.init(); sonidos = synthInstance.esperarMuestras(synthInstance.juegoActivo()); }
                (async () => {
                    await esperaInicio(320);
                    hacer();
                    if (que.nombre) {
                        await Promise.all([esperaInicio(720), Promise.race([sonidos, esperaInicio(2500)])]);
                        fase("lista");
                    }
                    await esperaInicio(que.nombre ? 190 : 120);
                    fase("abre");
                    await esperaInicio(330);
                    setTelon(null);
                    telonRef.current = false;
                })();
            };
            const entrarDesdeSitio = (id, nombre) => {
                const h = HERRAMIENTAS_INICIO.find(x => x.id === id);
                return { nombre: nombre || h.nombre, icono: h.icono, color: COLOR_SECCION(id), aros: ["var(--azul-kharo)", "var(--papel)"] };
            };
            // El Taller entero: los colores de sus secciones, y al final el azul de Kharo.
            const TELON_TALLER = {
                nombre: "Taller", color: "var(--azul-kharo)", tinta: "var(--papel)",
                aros: ["scale", "exercise", "metronomo", "arpeggio"].map(COLOR_SECCION)
            };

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
                return [];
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
                    const el = document.getElementById(`taller-pedal-${id}`);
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
            const hayFichas = exercise.pasos.length > 0 || exercises.some(e => e.pasos.length > 0);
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
            const raizTocar = esEscala ? scaleRoot : arpeggioRoot;
            const ponerRaiz = esEscala ? setScaleRoot : setArpeggioRoot;
            /* 0.14 · Escalas en dos niveles. En Básico, las flechas y la lista
             * recorren las 8 escalas de siempre; en Avanzado, los 7 modos de la
             * escala madre elegida (el número romano dice desde qué grado). */
            const avanzado = esEscala && nivelEscala === "avanzado";
            const familiaActual = familiaDe(scaleType);
            const cambiarNivel = (n) => {
                setNivelEscala(n);
                if (n === "basico") setScaleType(escalaBasicaPara(scaleType));
                else if (!SITIO_MODO[scaleType]) setScaleType(scaleType === "blues_major" || scaleType === "pentatonic_major" ? "major" : "minor");
            };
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

            /* 0.24 · La pedalera del diagrama, versión C: pedales Ks cuadrados y
             * pegados, cada uno de su color (Escala morado, Afinador azul,
             * Etiqueta cian, EQ y Ampli claros, como en Prime). Los selectores son
             * segmentados de tinta; las pantallas, solo para listas que se
             * recorren. Los colores de la obra llegan como variables. */
            const fuenteActual = FONTS_LIST.find(f => f.id === fontFamilyStyle);
            const nombreFuente = fuenteActual ? fuenteActual.name.replace(/\s*\(.*\)$/, "") : String(fontFamilyStyle).split(",")[0].replace(/['"]/g, "");
            const piezaPedalera = () => (
                <div class="taller-pedalera">
                    <div class="taller-pedales">
                        {/* ============ ESCALA / ARPEGIO ============ */}
                        {conLeyenda && (
                            <KsPedal id="taller-pedal-tocar" nombre="Tónica" color="morado" ancho>
                                <div class="ks-fila-pedal taller-tocar">
                                    <KsTonica etiqueta="tónica" valor={raizTocar} nombres={NOTE_NAMES} onCambio={ponerRaiz} />
                                </div>
                            </KsPedal>
                        )}

                        {/* ============ AFINADOR ============ */}
                        <KsPedal id="taller-pedal-afinador" nombre="Afinador" color="azul">
                            <div class="ks-pedal__lcd taller-afinador">
                                <div class="taller-cuerdas" role="group" aria-label="Afinación, cuerda por cuerda, de la más grave a la más aguda">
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
                                            class="taller-cuerdas__nota"
                                        />
                                    ))}
                                </div>
                                <KsPantalla etiqueta="Afinación" valor={nombreAfinacion(selectedTuningName)} titulo={selectedTuningName}
                                            onAnterior={() => girarAfinacion(-1)} onSiguiente={() => girarAfinacion(1)} />
                                <div class="taller-instrumento">
                                    <KsPantalla etiqueta="Instrumento" titulo={nombreInstrumento(instrument)}
                                                onAnterior={() => setInstrument(ciclar(INSTRUMENT_ORDER, instrument, -1))}
                                                onSiguiente={() => setInstrument(ciclar(INSTRUMENT_ORDER, instrument, 1))}>
                                        <span class="taller-instrumento__dato" key={instrument}>
                                            <IconoInstrumento id={instrument} />
                                            <span>{nombreInstrumento(instrument)}</span>
                                        </span>
                                    </KsPantalla>
                                </div>
                                <KsPantalla etiqueta="Sonido" valor={(TIMBRES.find(t => t.id === timbre) || TIMBRES[0]).label}
                                            onAnterior={() => setTimbre(ciclar(TIMBRES.map(t => t.id), timbre, -1))}
                                            onSiguiente={() => setTimbre(ciclar(TIMBRES.map(t => t.id), timbre, 1))} />
                            </div>
                        </KsPedal>

                        {/* ============ ETIQUETA ============ */}
                        <KsPedal id="taller-pedal-etiqueta" nombre="Etiqueta" color="cian">
                            {/* En Libre cada nota lleva siempre su nombre: no hay selector. */}
                            {appMode !== "free" && (
                                <div class="ks-fila-pedal ks-fila-pedal--columna">
                                    <span class="ks-rot">dentro de cada nota</span>
                                    <KsSegmentado etiqueta="Dentro de cada nota" valor={valorEtiqueta} onCambio={cambiarEtiqueta}
                                                  opciones={opcionesEtiqueta.map(o => ({ ...o, label: o.label.toLowerCase() }))} />
                                </div>
                            )}
                            {/* Con el diagrama acostado, la derecha queda arriba y la
                                izquierda abajo: el selector lo dice así. El dato es el mismo. */}
                            <div class="ks-fila-pedal ks-fila-pedal--columna">
                                <span class="ks-rot">números de traste</span>
                                <KsSegmentado etiqueta="Números de traste" valor={fretNumPosition} onCambio={setFretNumPosition}
                                              opciones={diagramaHorizontal
                                                  ? [{ id: "right", label: "arriba", ayuda: "Números arriba del diagrama" }, { id: "left", label: "abajo", ayuda: "Números debajo del diagrama" }]
                                                  : [{ id: "left", label: "izquierda", ayuda: "Números a la izquierda" }, { id: "right", label: "derecha", ayuda: "Números a la derecha" }]} />
                            </div>
                        </KsPedal>

                        {/* ============ EQ DE GRADOS ============ */}
                        <KsPedal id="taller-pedal-eq" nombre="EQ de grados" color="claro" ancho
                                 led={conLeyenda ? (showLegend ? "encendido" : "apagado") : undefined}
                                 pisador={conLeyenda && (
                                     <KsPisador etiqueta="grados" encendido={showLegend} onPisar={() => setShowLegend(!showLegend)} ayuda="Los grados de la escala, al lado del mástil" />
                                 )}>
                            <div class="taller-eq">
                                {GRADOS_EQ.map(([g, nombre]) => (
                                    <KsBandaColor key={g} grado={g} nombre={nombre} valor={intervalColors[g]} onCambio={(v) => setIntervalColors({ ...intervalColors, [g]: v })} />
                                ))}
                            </div>
                            <KsFilaMandos>
                                <KsColor etiqueta="dedos" valor={baseFingerStyleColor} onCambio={setBaseFingerStyleColor} />
                                <KsColor etiqueta="texto" valor={style.dotTextColor} onCambio={setDotTextColor} />
                            </KsFilaMandos>
                        </KsPedal>

                        {/* ============ AMPLI ============ */}
                        <KsPedal id="taller-pedal-ampli" nombre="Ampli" color="claro" ancho>
                            <div class="ks-pedal__lcd taller-canal">
                                {nombreCanal !== null ? (
                                    <form class="ks-lcd taller-canal__form" onSubmit={(e) => { e.preventDefault(); confirmarCanal(); }}>
                                        <small>CH {canalActivo + 1}</small>
                                        <input
                                            type="text"
                                            autoFocus
                                            value={nombreCanal}
                                            onChange={(e) => setNombreCanal(e.target.value)}
                                            onKeyDown={(e) => { if (e.key === "Escape") { e.stopPropagation(); setNombreCanal(null); } }}
                                            placeholder="nombre del canal"
                                            aria-label={`Nombre del canal ${canalActivo + 1}`}
                                            maxLength={24}
                                        />
                                        <button type="submit" aria-label="Guardar">✓</button>
                                        <button type="button" aria-label="Cancelar" onClick={() => setNombreCanal(null)}>✕</button>
                                    </form>
                                ) : (
                                    <KsPantalla etiqueta="Canal" titulo={presetCanal ? presetCanal.name : "Canal vacío"}
                                                onAnterior={() => cambiarCanal(-1)} onSiguiente={() => cambiarCanal(1)}>
                                        <small>CH {canalActivo + 1}</small> {presetCanal ? `${presetCanal.name}${canalEditado ? " *" : ""}` : "vacío"}
                                    </KsPantalla>
                                )}
                                <div class="taller-canal__botones">
                                    <div class="ks-mando ks-mando--boton">
                                        <KsIconoBoton etiqueta={presetCanal ? "Guardar el estilo en este canal" : "Guardar el estilo en este canal vacío"} onClick={() => setNombreCanal(presetCanal ? presetCanal.name : "")}><Icono nombre="guardar" tam={18} /></KsIconoBoton>
                                        <span class="ks-rot">guardar</span>
                                    </div>
                                    <div class="ks-mando ks-mando--boton">
                                        <KsIconoBoton etiqueta="Vaciar este canal" disabled={!presetCanal} onClick={() => vaciarCanal(canalActivo)}><Icono nombre="papelera" tam={18} /></KsIconoBoton>
                                        <span class="ks-rot">vaciar</span>
                                    </div>
                                    <div class="ks-mando ks-mando--boton">
                                        <KsIconoBoton etiqueta="Volver al estilo de fábrica" onClick={restablecerEstiloConDeshacer}><Icono nombre="repetir" tam={18} /></KsIconoBoton>
                                        <span class="ks-rot">fábrica</span>
                                    </div>
                                </div>
                            </div>
                            <KsFilaMandos>
                                <KsColor etiqueta="fondo" valor={bgStyleColor} onCambio={setBgStyleColor} />
                                <KsColor etiqueta="cuerdas" valor={gridStyleColor} onCambio={setGridStyleColor} />
                                <KsColor etiqueta="texto" valor={textStyleColor} onCambio={setTextStyleColor} />
                                <KsPerilla etiqueta="notas" sinValor valor={dotRadiusStyle} min={8} max={13} paso={1} formato={(v) => `${v} px`} onCambio={setDotRadiusStyle} />
                                <KsPerilla etiqueta="línea" sinValor valor={lineWidthStyle} min={1} max={4} paso={0.5} formato={(v) => `${String(v).replace(".", ",")} px`} onCambio={setLineWidthStyle} />
                            </KsFilaMandos>
                            <div class="ks-fila-pedal">
                                <KsSegmentado etiqueta="Diapasón" valor={style.fretboardSkin} onCambio={(v) => patchStyle({ fretboardSkin: v })}
                                              opciones={[{ id: "madera", label: "madera" }, { id: "plano", label: "plano" }]} />
                                {/* Una letra de un estilo antiguo (Georgia…) se enseña tal cual, no como si fuera la primera. */}
                                <KsPantalla etiqueta="Letra" titulo={fuenteActual ? fuenteActual.name : nombreFuente}
                                            onAnterior={() => setFontFamilyStyle(ciclar(FONTS_LIST.map(f => f.id), fontFamilyStyle, -1))}
                                            onSiguiente={() => setFontFamilyStyle(ciclar(FONTS_LIST.map(f => f.id), fontFamilyStyle, 1))}>
                                    <span class="ks-lcd__letra" style={{ "--letra": fontFamilyStyle }}>{nombreFuente}</span>
                                </KsPantalla>
                            </div>
                        </KsPedal>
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
            };
            /* --- 0.24: LA COLUMNA DEL ESTUDIO ---------------------------------
             * Los datos de `ColumnaEstudio` (estudio.jsx) para cada modo. */
            const conColor = (it) => ({ ...it, tinta: tintaLegibleSobre(it.color) });
            // Las notas de la cabecera: las que suenan en Acordes, las puestas en Libre.
            const notasDelAcorde = () => [...new Set(Array.from({ length: numStrings }, (_, s) => {
                const dot = dots.find(d => d.s === s), barre = barres.find(b => s >= b.fromString && s <= b.toString);
                const pisado = dot && barre ? Math.max(dot.f, barre.fret) : dot ? dot.f : barre ? barre.fret : null;
                if (stringStates[s] === "muted" || (pisado === null && stringStates[s] !== "open")) return null;
                return NOTE_NAMES[(parseNoteToSemi(tuning[s]) + startingFret - 1 + (pisado || 0)) % 12];
            }).filter(Boolean))];
            const notasDeLibre = () => [...new Set(notasDelMapa().map(n => n.midi).sort((a, b) => a - b).map(m => NOTE_NAMES[m % 12]))];
            // 1 3 5 7 9 11 13: en el orden en que se apila el arpegio.
            const numeroDeGrado = (g) => parseInt(g.replace(/\D/g, ""), 10);
            const gradosEnOrden = () => getLegendItems().sort((a, b) => numeroDeGrado(a.degreeStr) - numeroDeGrado(b.degreeStr));
            const cortoArpegio = (p) => { const m = p.name.match(/^(.*?)\s*\(([^)]+)\)$/); return m ? { nombre: m[1], dato: m[2] } : { nombre: p.name.replace(/^Tríada\s+/, ""), dato: "" }; };
            const formula = (p) => p.intervals.map(i => gradoDeArpegio(p.id, i)).sort((a, b) => numeroDeGrado(a) - numeroDeGrado(b)).join(" ");
            const intervalosDe = (id) => SCALE_PRESETS.find(p => p.id === id).intervals;
            const triadasDeLaLista = hayTriadasEnLaEscala
                ? window.KharoTheory.diatonicChords(scaleRoot, getActiveScaleIntervals().map((on, i) => (on ? i : -1)).filter(i => i >= 0)) : [];
            const columnaDelEstudio = () => {
                if (appMode === "scale") {
                    const cuadro = avanzado ? "modos" : familiaActual ? familiaActual.id : null;
                    return {
                        titulo: avanzado ? "Modos" : familiaActual ? (familiaActual.ayuda || familiaActual.label) : "Escalas",
                        cuadros: [...FAMILIAS_ESCALA.map(f => ({ id: f.id, nombre: f.ayuda || f.label, corto: f.label.toLowerCase(), intervalos: intervalosDe(f.variantes[0][0]) })),
                                  { id: "modos", nombre: "Modos", corto: "modos", intervalos: intervalosDe("dorian") }],
                        cuadro,
                        onCuadro: (id) => {
                            if (id === "modos") { cambiarNivel("avanzado"); return; }
                            setNivelEscala("basico"); setScaleType(FAMILIAS_ESCALA.find(f => f.id === id).variantes[0][0]);
                        },
                        secciones: avanzado
                            ? MADRES_ESCALA.map(m => ({ nombre: m.id === "mayor" ? "De la mayor" : `De la menor ${m.nombre.toLowerCase()}`, items: m.modos.map(([id, corto], i) => ({ id, nombre: corto, dato: ROMANOS[i] })) }))
                            : [{ items: (familiaActual ? familiaActual.variantes : []).map(([id, label]) => ({ id, nombre: label, dato: `${intervalosDe(id).length} notas` })) }],
                        elegido: scaleType, onElegir: setScaleType,
                        grados: showLegend ? getLegendItems().map(conColor) : null,
                        triadas: triadasDeLaLista.length ? {
                            lista: triadasDeLaLista.map((g, i) => conColor({ ...g, color: DEFAULT_STYLE.triadRingColors[i % DEFAULT_STYLE.triadRingColors.length] })),
                            fijada: scaleTriads ? gradoFijado : null,
                            todas: scaleTriads && gradoFijado === null,
                            onSenalar: (g) => { if (scaleTriads) setGradoTriada(g); },
                            onSoltar: () => setGradoTriada(gradoFijado),
                            onFijar: (g) => {
                                if (scaleTriads && gradoFijado === g) { activarTriadas(false); return; }
                                setScaleTriads(true); setGradoFijado(g); setGradoTriada(g);
                            },
                            onTodas: () => {
                                if (scaleTriads && gradoFijado === null) { activarTriadas(false); return; }
                                setScaleTriads(true); setGradoFijado(null); setGradoTriada(null);
                            },
                            onAbrir: () => { const g = triadasVisibles.find(x => x.grado === gradoFijado); if (g) abrirTriadaComoArpegio(g); }
                        } : null
                    };
                }
                if (appMode === "arpeggio") {
                    const fam = FAMILIAS_ARPEGIO.find(f => f.ids.includes(arpeggioType)) || FAMILIAS_ARPEGIO[0];
                    return {
                        titulo: fam.titulo || fam.nombre,
                        cuadros: FAMILIAS_ARPEGIO.map(f => ({ ...f, corto: f.corto || f.nombre.toLowerCase() })),
                        cuadro: fam.id, onCuadro: (id) => { if (id !== fam.id) setArpeggioType(FAMILIAS_ARPEGIO.find(f => f.id === id).ids[0]); },
                        secciones: [{ items: fam.ids.map(id => ({ id, ...cortoArpegio(ARPEGGIO_PRESETS.find(p => p.id === id)) })).map(x => ({ ...x, dato: x.dato || formula(ARPEGGIO_PRESETS.find(p => p.id === x.id)) })) }],
                        elegido: arpeggioType, onElegir: setArpeggioType,
                        grados: showLegend ? getLegendItems().map(conColor) : null
                    };
                }
                return null;   // Acordes y Libre: solo el mástil (Carlos, 2026-12-23)
            };
            const notasDeLaCabecera = (appMode === "chord" ? notasDelAcorde() : appMode === "free" ? notasDeLibre() : gradosEnOrden().map(i => i.noteName)).join("  ");
            const geoRatio = { width, height, paddingTop, paddingBottom, paddingLeft, paddingRight, gridWidth, gridHeight, stringSpacing, fretWeights, fretHeights, fretYPositions };
            const medH = diagramaHorizontal ? medidasHorizontal(geoRatio, fretNumPosition, dotRadiusStyle) : null;
            const ratioDiagrama = medH ? medH.ancho / medH.alto : width / height;
            const moverVelocidad = (d) => {
                const i = VELOCIDADES.findIndex(v => v.id === velocidad) + d;
                if (VELOCIDADES[i]) setVelocidad(VELOCIDADES[i].id);
            };
            const PLANO_ESTUDIO = { chord: "acordes", scale: "escalas", arpeggio: "arpegios", free: "libre" };

            /* 0.5: lo que cuelga de la flecha del botón partido. Vaciar ya
             * vive junto al mástil y los atajos tienen su propio botón, así
             * que el «⋯» desaparece. */
            const salidasDelEstudio = [
                { label: "Exportar PNG", hacer: exportPNG },
                { label: "Exportar SVG", hacer: exportSVG },
                { label: "Más formatos…", hacer: () => abrirExportar() }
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
                if (!VISTAS_SITIO.includes(id)) {
                    const destino = id === "taller" ? TELON_TALLER : entrarDesdeSitio("scale");
                    conTelon(destino, () => abrirDesdeSitio(id));
                    return;
                }
                setAppView(id);
                setOpenPanel(null);
            };
            const abrirDesdeSitio = (id) => {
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
            };

            return (
                <StyleContext.Provider value={style}>
                <div class="flex-1 flex flex-col overflow-hidden h-full" style={{backgroundColor:'var(--k-bg)', color:'var(--k-text)'}} onMouseUp={handleMouseUp} onTouchEnd={handleMouseUp}>
                    
                    {/* --- MAIN HEADER --- */}
                    <header class={`shrink-0 z-10${esSitio ? " sitio-cab" : ""}`} style={{backgroundColor: esSitio ? 'var(--inicio-fondo)' : 'var(--k-bg)', borderBottom: esSitio ? 0 : '1px solid var(--k-divider)'}}>
                        {/* Logo a la izquierda y pestañas en el centro: el
                            tercio derecho queda vacío a propósito, para que las
                            pestañas caigan sobre el eje del lienzo. */}
                        <div class="k12-cabecera flex items-center justify-between gap-3 px-3 py-2 md:px-5 md:py-2.5 lg:grid lg:grid-cols-[auto_1fr_auto]">
                            {/* El logo es la vuelta a la portada. No hay un botón
                                «Inicio» aparte porque el logo ya es el sitio donde
                                todo el mundo pincha para volver al principio. */}
                            <button
                                onClick={() => esSitio ? setAppView("welcome") : conTelon({ color: "var(--inicio-fondo)" }, () => setAppView("welcome"))}
                                title="Volver al inicio"
                                aria-label="Volver al inicio"
                                class="shrink-0 justify-self-start rounded-lg transition-opacity hover:opacity-80 active:opacity-60"
                                style={{ background: 'none', border: 'none', padding: 0, cursor: 'pointer' }}
                            >
                            <span class="logo-placa"><LogoKharo /></span>
                            </button>

                            {/* En escritorio las pestañas caben al lado del logo.
                                En la portada no se pintan: ahí las secciones son las
                                fichas, con lo que hace cada una explicado. */}
                            {/* 0.24: en el sitio, sus partes; en pantallas estrechas, detrás de «Menú». */}
                            {esSitio && <NavSitio vista={appView} onIr={irA} />}
                            {appView === "tienda" && <BotonCarrito />}

                            <div class="flex items-center gap-2 lg:col-start-3 lg:justify-self-end">
                                {/* En el teléfono no hay raíl: lo de abajo del raíl va aquí. */}
                                {!esSitio && (
                                    <span class="md:hidden flex items-center gap-2 k12-solo-vertical">
                                        <BotonIcono icono="afinador" etiqueta="Afinador" activo={appView === "afinador"} onClick={() => selectMode("afinador")} variante="borde" />
                                        <BotonIcono icono="banda" etiqueta="Banda" activo={appView === "banda"} onClick={() => selectMode("banda")} variante="borde"
                                            className={banda.sonando ? "k16-toca" : ""} />
                                        <BotonIcono icono="drone" etiqueta="Drone" activo={appView === "drone"} onClick={() => selectMode("drone")} variante="borde"
                                            className={drone.sonando ? "k13-respira" : ""} />
                                        <BotonIcono icono="metronomo" etiqueta="Metrónomo" activo={appView === "metronomo"} onClick={() => selectMode("metronomo")} variante="borde"
                                            className={metro.sonando ? `k10-late k10-late--${metro.pulso.n % 2 ? "a" : "b"}` : ""} />
                                        {BIBLIOTECA_VISIBLE && <BotonIcono icono="biblioteca" etiqueta="Biblioteca" activo={appView === "biblioteca"} onClick={() => selectMode("biblioteca")} variante="borde" />}
                                    </span>
                                )}
                                {/* 0.8: lo que se hace con el diagrama sube a la franja
                                    del logo. Orden: Guardar · modo claro/oscuro · Pedalera. */}
                                {appView === "studio" && (appMode !== "chord" || !BIBLIOTECA_VISIBLE ? (
                                    <BotonPartido
                                        etiqueta="Exportar"
                                        icono="exportar"
                                        onClick={() => abrirExportar()}
                                        etiquetaMenu="Formatos"
                                        opciones={salidasDelEstudio}
                                    />
                                ) : (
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
                                ))}
                                <InterruptorModo />
                                {/* 0.21: solo el icono (Carlos: «se entiende ya»), y
                                    también en Drops, Banda, Afinador y Drone. */}
                                {(appView === "studio" || ["drops", "banda", "afinador", "drone"].includes(appView)) && (() => {
                                    const abierta = pedaleraSeccion;
                                    return (
                                        <button
                                            type="button"
                                            onClick={alternarPedaleraSeccion}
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

                        {/* 0.11: en el teléfono las secciones bajan a la barra de
                            iconos de abajo (`BarraMovilTaller`). */}
                    </header>

                    {/* 0.2: el cuerpo. En la app, el raíl de secciones a la
                        izquierda; encima de todo, el telón al
                        entrar desde el sitio. */}
                    <div class="k2-cuerpo-app">
                    {!esSitio && <RailTaller activo={appView === "studio" ? appMode : appView} onSelect={selectMode} latido={metro.sonando ? metro.pulso.n : null} drone={drone.sonando} banda={banda.sonando} />}
                    <div class={`k2-cuerpo-app__vista${pedaleraSeccion ? "" : " k21-sin-pedalera"}`}>

                    {/* --- LA PORTADA ---
                        Primera pantalla de cada carga. Los efectos que paran la
                        canción y el ejercicio ya miran `appView !== "song"` y
                        `!== "exercise"`, así que aquí se para todo solo. */}
                    {appView === "welcome" && <Landing onEntrar={(id) => conTelon(entrarDesdeSitio(id), () => selectMode(id))} onIr={irA} />}

                    {/* --- EL RESTO DEL SITIO (prueba) --- */}
                    {appView === "about" && <SobreElProyecto onIr={irA} />}
                    {appView === "como" && <ComoSeHizo onIr={irA} />}
                    {appView === "tienda" && <Tienda />}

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
                            onBiblioteca={BIBLIOTECA_VISIBLE ? () => selectMode("biblioteca") : undefined}
                        />
                    )}

                    {/* --- APARTADO EJERCICIOS --- */}
                    {appView === "exercise" && (
                        <div class="k18-ej k20">
                        {ejPestana === "biblioteca" || !hayFichas ? (
                            <BibliotecaEjercicios bases={Array.from({ length: numStrings }, (_, s) => stringBaseMIDI(s))} 
                                                  instrumento={instrument} banda={banda} destino={ejDestino} onAviso={showToast} onFichas={hayFichas ? () => setEjPestana("fichas") : undefined} />
                        ) : (
                        <React.Fragment>
                        <div class="k-tabs k18-ej__pestanas" role="tablist" aria-label="Ejercicios">
                            <button type="button" role="tab" aria-selected={ejPestana === "biblioteca"} class={`k-tab${ejPestana === "biblioteca" ? " k-tab--active" : ""}`} onClick={() => setEjPestana("biblioteca")}>Biblioteca</button>
                            <button type="button" role="tab" aria-selected={ejPestana === "fichas"} class={`k-tab${ejPestana === "fichas" ? " k-tab--active" : ""}`} onClick={() => setEjPestana("fichas")}>Mis fichas</button>
                        </div>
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
                            onBiblioteca={BIBLIOTECA_VISIBLE ? () => selectMode("biblioteca") : undefined}
                        />
                        </React.Fragment>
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

                    {/* --- 0.24: EL AFINADOR --- */}
                    {appView === "afinador" && <Afinador bases={Array.from({ length: numStrings }, (_, s) => stringBaseMIDI(s))} instrumento={instrument} nombreAfinacion={selectedTuningName} />}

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
                    <div class="k14 k14--pedalera banda estudio" style={{ "--c": `var(--seccion-${PLANO_ESTUDIO[appMode]})` }}>
                        <div class={`ej banda-ej${conLeyenda ? "" : " es-sola"}`} key={appMode}>
                            {conLeyenda && <ColumnaEstudio {...columnaDelEstudio()} />}

                            <section class="ej-pag bi-pag es-pag" aria-label={chordName}>
                                <header class="ej-cab">
                                    <div class="ej-cab__texto">
                                        <h2 class="ks-titulo"><span key={chordName}>{chordName.replace(/^Arpegio: /, "")}</span></h2>
                                        <p key={notasDeLaCabecera}>{notasDeLaCabecera || "Sin notas todavía"}</p>
                                    </div>
                                    <div class="ej-tempo es-paso" role="group" aria-label="Velocidad" title={appMode === "chord" ? velocidadActual.ayuda : `${velocidadActual.bpm} bpm`}>
                                        <button type="button" aria-label="Más lento" disabled={velocidad === VELOCIDADES[0].id} onClick={() => moverVelocidad(-1)}>◀</button>
                                        <b aria-live="polite"><span key={velocidad} style={{ "--d": 1 }}>{velocidadActual.label}</span></b>
                                        <button type="button" aria-label="Más rápido" disabled={velocidad === VELOCIDADES[VELOCIDADES.length - 1].id} onClick={() => moverVelocidad(1)}>▶</button>
                                    </div>
                                    <button type="button" class="ks-icono-boton k14-solo-movil" onClick={() => alternarInspector(true)} aria-label="Abrir la pedalera">
                                        <Icono nombre="panel" tam={20} />
                                    </button>
                                    <button type="button" class="ej-play" onClick={triggerStrumOrSequence}
                                            aria-label={`${isPlayingSequence ? "Pausar" : pausaEn !== null ? "Seguir donde iba" : appMode === "chord" ? "Oír el acorde" : "Oír las notas"} (P)`}>
                                        <b key={isPlayingSequence}>{isPlayingSequence ? "❚❚" : "▶"}</b><span>{isPlayingSequence ? "pausa" : pausaEn !== null ? "seguir" : "oír"}</span>
                                    </button>
                                </header>

                                <div class="es-barra">
                                    <p aria-live="polite"><span key={pistaDelLienzo()}>{pistaDelLienzo()}</span></p>
                                    <div role="toolbar" aria-label="El diagrama">
                                        <KsIconoBoton etiqueta="Deshacer (Ctrl+Z)" onClick={() => pulsarDeshacer(false)} disabled={!historial.hayQueDeshacer}><Icono nombre="deshacer" tam={20} /></KsIconoBoton>
                                        <KsIconoBoton etiqueta="Rehacer (Ctrl+Shift+Z)" onClick={() => pulsarDeshacer(true)} disabled={!historial.hayQueRehacer}><Icono nombre="rehacer" tam={20} /></KsIconoBoton>
                                        {modoEditable && <KsIconoBoton etiqueta="Vaciar el mástil (se puede deshacer)" onClick={vaciarConDeshacer} disabled={mastilVacio}><Icono nombre="papelera" tam={20} /></KsIconoBoton>}
                                        <KsIconoBoton etiqueta={diagramaHorizontal ? "Poner el diagrama de pie" : "Acostar el diagrama"} encendido={diagramaHorizontal} onClick={() => setDiagramaHorizontal(!diagramaHorizontal)}>{iconoGirar}</KsIconoBoton>
                                        <KsIconoBoton etiqueta="Volumen" onClick={(e) => { const r = e.currentTarget.getBoundingClientRect(); setMenuVolumen({ x: r.left, y: r.bottom + 6 }); }}><Icono nombre="altavoz" tam={20} /></KsIconoBoton>
                                        <KsIconoBoton etiqueta="Atajos de teclado (?)" className="k2-no-movil" onClick={() => setDialogoEstudio("atajos")}><Icono nombre="teclado" tam={20} /></KsIconoBoton>
                                    </div>
                                    {menuVolumen && <MenuVolumen x={menuVolumen.x} y={menuVolumen.y} onProbar={() => { if (!isPlayingSequence) triggerStrumOrSequence(); }} onCerrar={() => setMenuVolumen(null)} />}
                                </div>

                                <div class={`es-mesa${diagramaHorizontal ? " es-mesa--acostada" : ""}`} ref={columnaRef} style={{ "--ratio": ratioDiagrama.toFixed(4) }}>
                                    <div class="k-lienzo"><DiagramaKharo escena={escenaDelEstudio()} interaccion={interaccionDelEstudio()} /></div>
                                    {/* La ventana del mástil: al lado, o debajo si el diagrama está acostado o es el teléfono. */}
                                    {!diagramaHorizontal && <VentanaMastil {...propsVentana} className="flex es-lupa--lado" />}
                                    <VentanaMastil {...propsVentana} orientacion="horizontal" className={diagramaHorizontal ? "flex" : "es-lupa--abajo"} />
                                </div>
                            </section>
                        </div>

                        <aside class={`k14-pedalera banda-pedalera${inspectorAbierto ? " k14-pedalera--abierta" : ""}`} aria-label="Pedalera: ajustes del diagrama">
                            <div class="banda-pedalera__cabeza">
                                <div><h2 class="ks-titulo">Pedalera</h2></div>
                                <KsIconoBoton etiqueta="Cerrar la pedalera" className="k14-solo-movil" onClick={() => alternarInspector(false)}><Icono nombre="cerrar" tam={18} /></KsIconoBoton>
                            </div>
                            {piezaPedalera()}
                        </aside>
                        {inspectorAbierto && <div class="k14-velo k14-solo-movil" onClick={() => alternarInspector(false)} aria-hidden="true" />}

                        {/* --- EXPORTAR --- */}
                        {dialogoEstudio === "exportar" && (
                            <Dialogo
                                titulo="Exportar el diagrama"
                                descripcion={`${Math.round(width)} × ${Math.round(height)} px · ${numStrings} cuerdas · ${numFrets} trastes. Sale tal cual lo ves.`}
                                onCerrar={() => setDialogoEstudio(null)}
                            >
                                <Campo etiqueta="Nombre del archivo" ayuda="Se le añade «_kharo» y la extensión del formato.">
                                    {(id, ayuda) => (
                                        <input id={id} type="text" aria-describedby={ayuda} value={nombreArchivoExport} onChange={(e) => setNombreArchivoExport(e.target.value)} placeholder={chordName || "diagrama"} />
                                    )}
                                </Campo>
                                <div class="ks-formatos">
                                    {[
                                        { id: "png", titulo: "PNG", detalle: "Imagen en alta resolución (×3). Para redes, documentos y presentaciones.", hacer: exportPNG },
                                        { id: "svg", titulo: "SVG", detalle: "Vectorial y ligero: se ve nítido a cualquier tamaño. Para la web.", hacer: exportSVG },
                                        { id: "ai", titulo: "Illustrator", detalle: "Un SVG con la cabecera que espera Illustrator, para seguir editándolo.", hacer: exportSVGForIllustrator }
                                    ].map(f => (
                                        <button key={f.id} type="button" onClick={() => { f.hacer(); setDialogoEstudio(null); }}>
                                            <b class="ks-titulo">{f.titulo}</b>
                                            <span>{f.detalle}</span>
                                        </button>
                                    ))}
                                </div>
                            </Dialogo>
                        )}

                        {/* --- ATAJOS --- */}
                        {dialogoEstudio === "atajos" && (
                            <Dialogo titulo="Atajos de teclado" onCerrar={() => setDialogoEstudio(null)} ancho="480px">
                                <dl class="ks-atajos">
                                    {[
                                        ["1 · 2 · 3 · 4", "Acordes, Escalas, Arpegios, Libre"],
                                        ["P", "Oír y pausar"],
                                        ["[ y ]", "Mover la ventana del mástil"],
                                        ["E", "Exportar"],
                                        ["Ctrl + Z", "Deshacer"],
                                        ["Ctrl + Shift + Z", "Rehacer"],
                                        ["Esc", "Cerrar un menú o salir de «A mano»"],
                                        ["?", "Ver esta lista"]
                                    ].map(([tecla, que]) => (
                                        <div key={tecla}><dt><kbd>{tecla}</kbd></dt><dd>{que}</dd></div>
                                    ))}
                                </dl>
                                <p>Los atajos no funcionan mientras escribes en un campo.</p>
                            </Dialogo>
                        )}
                    </div>
                    )}

                    </div>
                    {telon && <Telon paso={telon} />}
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
                            titulo={mandar.existente ? `Mandar «${mandar.chord.name}»` : "Guardar el acorde"}
                            descripcion={mandar.existente
                                ? "Se añade un compás con este acorde al final de la sección que elijas."
                                : "Se guarda en tu biblioteca y, si quieres, se añade ya a una canción."}
                            etiquetaNombre={mandar.existente ? null : "Nombre del acorde"}
                            nombre={mandar.nombre}
                            onNombre={(v) => setMandar(prev => ({ ...prev, nombre: v }))}
                            grupos={gruposDeDestino()}
                            valor={mandar.destino}
                            onValor={(v) => setMandar(prev => ({ ...prev, destino: v }))}
                            ir={mandar.ir}
                            onIr={mandar.tipo === "acorde" && mandar.destino === "biblio" ? null : (v) => setMandar(prev => ({ ...prev, ir: v }))}
                            textoIr="Ir a la canción después"
                            textoAccion={mandar.destino === "biblio" ? "Guardar" : "Guardar y añadir"}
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
                            banda.sonando && appView !== "banda" && { id: "banda", nombre: "banda", color: "var(--seccion-banda)", texto: `Banda · ${banda.prog.nombre} · ${banda.est.nombre} · ${banda.config.tempo} bpm`,
                                pausado: bandaPausado, onPausa: () => pausarReloj(window.__kharoBanda, bandaPausado, setBandaPausado), onParar: banda.parar },
                            // 0.13: el drone y el metrónomo salen siempre, cada uno con lo suyo.
                            drone.sonando && { id: "drone", nombre: "drone", color: "var(--seccion-drone)", texto: `Drone · ${nombreDrone(drone.config).nombre}`,
                                pausado: dronePausado, onPausa: () => pausarReloj(window.__kharoDrone, dronePausado, setDronePausado), onParar: drone.parar },
                            metro.sonando && {
                                id: "metronomo", nombre: "metrónomo", color: "var(--seccion-metronomo)",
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
                        <div role="status" aria-live="polite" class="ks-aviso ks-aviso--flota">
                            <span>{toast.message}</span>
                            {toast.accion && <KsBoton tam="compacto" onClick={pulsarAccionDelToast}>{toast.accion.texto}</KsBoton>}
                        </div>
                    )}

                </div>
                </StyleContext.Provider>
            );
        }

        // Render the application
        const rootElement = document.getElementById("root");
        const root = ReactDOM.createRoot(rootElement);
        root.render(<App />);
