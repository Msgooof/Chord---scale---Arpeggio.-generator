        /* =====================================================================
         * 0.10 · EL METRÓNOMO
         *
         * Una sección del Taller (encima de Biblioteca en la barra) que además
         * se puede desacoplar a una ventana externa. Tres piezas:
         *
         *   MotorMetronomo   el reloj y el sonido. AudioContext PROPIO: el del
         *                    reproductor se suspende con su pausa, y eso no
         *                    debe callar el metrónomo.
         *   useMetronomo     el estado (guardado en `kharo.metronomo.v1`). Vive
         *                    en App, no en la vista: sigue sonando al cambiar
         *                    de sección.
         *   <Metronomo>      la interfaz. La misma en la sección y en la
         *                    ventana externa (que la monta con un portal).
         *
         * El tempo es independiente del de «Reproducir».
         * ===================================================================== */

        const METRO_CLAVE = "kharo.metronomo.v1";
        const METRO_BPM = { min: 30, max: 300 };

        // Los nombres italianos del tempo, por su límite superior.
        const NOMBRES_TEMPO = [
            [40, "Grave"], [60, "Largo"], [66, "Larghetto"], [76, "Adagio"], [108, "Andante"],
            [120, "Moderato"], [156, "Allegro"], [176, "Vivace"], [200, "Presto"], [Infinity, "Prestissimo"]
        ];
        const nombreTempo = (bpm) => NOMBRES_TEMPO.find(([lim]) => bpm < lim)[1];

        /* Las figuras: dónde suena cada golpe dentro de un tiempo (0..1) y
         * cómo se dibujan. `segunda` son las barras de semicorchea parciales:
         * [a, b] une las notas a y b; [a, "izq"] es un muñón hacia la izquierda. */
        const FIGURAS_METRO = [
            { id: "negra", nombre: "Negra", golpes: [0] },
            { id: "corcheas", nombre: "Corcheas", golpes: [0, 1 / 2], barras: 1 },
            { id: "tresillo", nombre: "Tresillo", golpes: [0, 1 / 3, 2 / 3], barras: 1, tuplo: 3 },
            { id: "semicorcheas", nombre: "Semicorcheas", golpes: [0, 1 / 4, 2 / 4, 3 / 4], barras: 2 },
            { id: "corchea-semis", nombre: "Corchea y dos semicorcheas", golpes: [0, 1 / 2, 3 / 4], barras: 1, segunda: [[1, 2]] },
            { id: "semis-corchea", nombre: "Dos semicorcheas y corchea", golpes: [0, 1 / 4, 1 / 2], barras: 1, segunda: [[0, 1]] },
            { id: "galope", nombre: "Corchea con puntillo y semicorchea", golpes: [0, 3 / 4], barras: 1, segunda: [[1, "izq"]], puntillo: [0] },
            { id: "swing", nombre: "Swing (shuffle)", golpes: [0, 2 / 3], barras: 1, tuplo: 3 },
            { id: "contratiempo", nombre: "Contratiempo", golpes: [1 / 2], silencioDelante: true },
            { id: "quintillo", nombre: "Quintillo", golpes: [0, 1 / 5, 2 / 5, 3 / 5, 4 / 5], barras: 2, tuplo: 5 },
            { id: "seisillo", nombre: "Seisillo", golpes: [0, 1 / 6, 2 / 6, 3 / 6, 4 / 6, 5 / 6], barras: 2, tuplo: 6 }
        ];
        const figuraMetro = (id) => FIGURAS_METRO.find(f => f.id === id) || FIGURAS_METRO[0];

        // 0.10: Cencerro y Guitarra se quitaron (`golpeMetro` aún sabe tocarlos).
        const SONIDOS_METRO = [
            { id: "madera", nombre: "Madera" },
            { id: "clic", nombre: "Clic" },
            { id: "electronico", nombre: "Electrónico" }
        ];

        const ESTADOS_TIEMPO = [
            { id: "fuerte", nombre: "Fuerte" },
            { id: "normal", nombre: "Normal" },
            { id: "suave", nombre: "Suave" },
            { id: "mudo", nombre: "Silencio" }
        ];

        // Cómo se agrupan los compases de 8 (dónde caen los acentos secundarios).
        const AGRUPACIONES_METRO = {
            5: [[2, 3], [3, 2]],
            6: [[3, 3], [2, 2, 2]],
            7: [[2, 2, 3], [3, 2, 2], [2, 3, 2]],
            8: [[3, 3, 2], [2, 2, 2, 2], [3, 2, 3]],
            9: [[3, 3, 3], [2, 2, 2, 3]],
            10: [[3, 3, 2, 2], [2, 2, 3, 3]],
            11: [[3, 3, 3, 2], [2, 2, 3, 2, 2]],
            12: [[3, 3, 3, 3]]
        };
        const ATAJOS_COMPAS = [[2, 4], [3, 4], [4, 4], [5, 4], [6, 8], [7, 8], [9, 8], [12, 8]];

        // El índice de cada tiempo que empieza un grupo.
        const iniciosDeGrupo = (grupos) => {
            const inicios = new Set([0]);
            if (grupos) grupos.reduce((acc, g) => { inicios.add(acc); return acc + g; }, 0);
            return inicios;
        };

        /* Los acentos por defecto de un compás: el 1 fuerte; en los de 8, el
         * principio de cada grupo normal y el resto suave. */
        const estadosPorDefecto = (num, den, grupos) => {
            const inicios = iniciosDeGrupo(grupos);
            return Array.from({ length: num }, (_, i) => i === 0 ? "fuerte" : den === 8 ? (inicios.has(i) ? "normal" : "suave") : "normal");
        };

        const METRO_POR_DEFECTO = {
            bpm: 100, num: 4, den: 4, grupos: null,
            estados: ["fuerte", "normal", "normal", "normal"],
            figuras: [null, null, null, null],
            // Acento o silencio de cada subdivisión: { "tiempo-golpe": "acento" | "mudo" }.
            // El golpe 0 de cada tiempo no va aquí: es el tiempo y manda `estados`.
            subEstados: {},
            figura: "negra",
            sonido: "madera",
            vol: { general: 0.8, acento: 1, tiempo: 0.7, sub: 0.45 },
            entrenador: { activo: false, desde: 80, hasta: 120, paso: 4, cada: 4 },
            mudos: { activo: false, suenan: 2, callan: 2 },
            azar: { activo: false, porcentaje: 25 },
            temporizador: { activo: false, minutos: 10 },
            destello: false,
            presets: []
        };

        const cargarMetro = () => {
            let guardado = null;
            try { guardado = JSON.parse(localStorage.getItem(METRO_CLAVE) || "null"); } catch (e) { guardado = null; }
            if (!guardado || typeof guardado !== "object") return METRO_POR_DEFECTO;
            const c = { ...METRO_POR_DEFECTO, ...guardado };
            ["vol", "entrenador", "mudos", "azar", "temporizador"].forEach(k => { c[k] = { ...METRO_POR_DEFECTO[k], ...(guardado[k] || {}) }; });
            c.bpm = Math.min(METRO_BPM.max, Math.max(METRO_BPM.min, Number(c.bpm) || 100));
            c.num = Math.min(16, Math.max(1, Number(c.num) || 4));
            if (!Array.isArray(c.estados) || c.estados.length !== c.num) c.estados = estadosPorDefecto(c.num, c.den, c.grupos);
            if (!Array.isArray(c.figuras) || c.figuras.length !== c.num) c.figuras = Array(c.num).fill(null);
            if (!Array.isArray(c.presets)) c.presets = [];
            if (!c.subEstados || typeof c.subEstados !== "object" || Array.isArray(c.subEstados)) c.subEstados = {};
            if (!SONIDOS_METRO.some(x => x.id === c.sonido)) c.sonido = "madera";
            return c;
        };
        const guardarMetro = (c) => { try { localStorage.setItem(METRO_CLAVE, JSON.stringify(c)); } catch (e) {} };

        /* --- EL SONIDO DE UN GOLPE ---------------------------------------------
         * Todo sintetizado, sin archivos. `nivel`: acento · tiempo · sub. El
         * acento sube de tono además de volumen: se distingue con los ojos
         * cerrados aunque el volumen esté bajo. */
        function golpeMetro(motor, sonido, nivel, t, fuerza) {
            const ctx = motor.ctx, salida = motor.bus;
            if (fuerza <= 0.001) return;
            const env = (g, dur, ataque = 0.001) => {
                g.gain.setValueAtTime(0, t);
                g.gain.linearRampToValueAtTime(fuerza, t + ataque);
                g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
            };
            const tono = (tipo, f, dur, destino) => {
                const o = ctx.createOscillator();
                const g = ctx.createGain();
                o.type = tipo;
                o.frequency.setValueAtTime(f, t);
                env(g, dur);
                o.connect(g); g.connect(destino || salida);
                o.start(t); o.stop(t + dur + 0.02);
                return g;
            };
            const ruido = (f, q, dur, hp) => {
                const s = ctx.createBufferSource();
                s.buffer = motor.ruido;
                const bp = ctx.createBiquadFilter(); bp.type = "bandpass"; bp.frequency.setValueAtTime(f, t); bp.Q.setValueAtTime(q, t);
                const alto = ctx.createBiquadFilter(); alto.type = "highpass"; alto.frequency.setValueAtTime(hp || 100, t);
                const g = ctx.createGain(); env(g, dur, 0.002);
                s.connect(bp); bp.connect(alto); alto.connect(g); g.connect(salida);
                s.start(t); s.stop(t + dur + 0.02);
            };
            const n = nivel === "acento" ? 0 : nivel === "tiempo" ? 1 : 2;
            if (sonido === "clic") {
                tono("triangle", [2000, 1500, 1150][n], 0.035);
            } else if (sonido === "electronico") {
                tono("sine", [1046, 784, 587][n], [0.09, 0.07, 0.05][n]);
            } else if (sonido === "cencerro") {
                // El de la 808: dos cuadradas desafinadas por un paso-banda.
                const bp = ctx.createBiquadFilter(); bp.type = "bandpass"; bp.frequency.value = [1150, 950, 800][n]; bp.Q.value = 2.5;
                bp.connect(salida);
                const k = [1.12, 1, 0.88][n];
                tono("square", 540 * k, [0.32, 0.24, 0.12][n], bp);
                tono("square", 800 * k, [0.32, 0.24, 0.12][n], bp);
            } else if (sonido === "guitarra") {
                const a = [{ f: 380, q: 0.9, d: 0.16, hp: 120 }, { f: 900, q: 2.2, d: 0.07, hp: 300 }, { f: 1900, q: 1.4, d: 0.05, hp: 700 }][n];
                ruido(a.f, a.q, a.d, a.hp);
            } else {
                // Madera: un seno corto y un chasquido de ruido encima.
                const f = [1180, 880, 720][n];
                tono("sine", f, 0.07);
                ruido(f * 2.2, 3, 0.018, 600);
            }
        }

        /* --- EL MOTOR -------------------------------------------------------------
         * Planificador con anticipación: cada 25 ms mira qué golpes caen en los
         * próximos 120 ms y los programa con su hora exacta del reloj de audio.
         * El latido de 25 ms sale de un Worker: los temporizadores de un Worker
         * no se frenan cuando la pestaña queda detrás de la ventana externa. */
        const ADELANTO_METRO = 0.12;

        class MotorMetronomo {
            constructor() {
                this.ctx = null;
                this.config = METRO_POR_DEFECTO;
                this.sonando = false;
                this.eventos = [];       // para la vista: { t, tiempo, compas, mudo, dur }
                this.ultimos = [];       // para depurar: los últimos golpes programados
                this.alCompas = null;
                this.reloj = null;
            }
            asegurar() {
                if (!this.ctx) {
                    this.ctx = new (window.AudioContext || window.webkitAudioContext)();
                    this.bus = this.ctx.createGain();
                    this.bus.gain.value = this.config.vol.general;
                    const techo = this.ctx.createDynamicsCompressor();
                    techo.threshold.value = -8; techo.knee.value = 6; techo.ratio.value = 12;
                    techo.attack.value = 0.002; techo.release.value = 0.15;
                    this.bus.connect(techo); techo.connect(this.ctx.destination);
                    const muestras = Math.floor(this.ctx.sampleRate * 0.4);
                    this.ruido = this.ctx.createBuffer(1, muestras, this.ctx.sampleRate);
                    const d = this.ruido.getChannelData(0);
                    for (let i = 0; i < muestras; i++) d[i] = Math.random() * 2 - 1;
                }
                if (this.ctx.state === "suspended") this.ctx.resume();
                if (!this.reloj) {
                    try {
                        const codigo = "let id=null;onmessage=function(e){clearInterval(id);if(e.data==='a')id=setInterval(function(){postMessage(0)},25);};";
                        this.reloj = new Worker(URL.createObjectURL(new Blob([codigo], { type: "text/javascript" })));
                        this.reloj.onmessage = () => this.latido();
                    } catch (e) {
                        // Sin Worker (abierto como archivo, por ejemplo): un intervalo normal.
                        this.reloj = { postMessage: (m) => { clearInterval(this.intervalo); if (m === "a") this.intervalo = setInterval(() => this.latido(), 25); } };
                    }
                }
            }
            /* 0.10: el tic de la rueda del tempo. Ruido de 20 ms por un paso-banda
             * agudo y un golpecito de madera debajo, a muy poco volumen (pasa por
             * el bus, así que también lo baja el volumen del metrónomo). */
            tic() {
                this.asegurar();
                const ctx = this.ctx, t = ctx.currentTime + 0.002;
                const s = ctx.createBufferSource();
                s.buffer = this.ruido;
                const bp = ctx.createBiquadFilter();
                bp.type = "bandpass"; bp.frequency.value = 3400; bp.Q.value = 5;
                const g = ctx.createGain();
                g.gain.setValueAtTime(0, t);
                g.gain.linearRampToValueAtTime(0.09, t + 0.001);
                g.gain.exponentialRampToValueAtTime(0.0001, t + 0.02);
                s.connect(bp); bp.connect(g); g.connect(this.bus);
                s.start(t); s.stop(t + 0.03);
                const o = ctx.createOscillator();
                const go = ctx.createGain();
                o.type = "sine"; o.frequency.value = 1900;
                go.gain.setValueAtTime(0, t);
                go.gain.linearRampToValueAtTime(0.025, t + 0.001);
                go.gain.exponentialRampToValueAtTime(0.0001, t + 0.012);
                o.connect(go); go.connect(this.bus);
                o.start(t); o.stop(t + 0.02);
            }
            volumen(v) {
                if (this.bus) this.bus.gain.setTargetAtTime(v, this.ctx.currentTime, 0.02);
            }
            arrancar() {
                this.asegurar();
                this.sonando = true;
                this.tiempo = 0;
                this.compas = 0;
                this.eventos = [];
                this.inicio = this.ctx.currentTime + 0.06;
                this.siguiente = this.inicio;
                this.reloj.postMessage("a");
                this.latido();
            }
            parar() {
                this.sonando = false;
                if (this.reloj) this.reloj.postMessage("p");
                this.eventos = [];
            }
            latido() {
                if (!this.sonando) return;
                const tp = this.config.temporizador;
                if (tp.activo && tp.minutos > 0 && this.ctx.currentTime - this.inicio >= tp.minutos * 60) {
                    if (this.alFin) this.alFin();
                    return;
                }
                while (this.siguiente < this.ctx.currentTime + ADELANTO_METRO) this.programar();
                // Con la vista sin pintar (página oculta), la cola no crece sin fin.
                if (this.eventos.length > 64) this.eventos.splice(0, this.eventos.length - 64);
            }
            programar() {
                const c = this.config;
                if (this.tiempo >= c.num) { this.tiempo = 0; this.compas++; }
                const dur = 60 / c.bpm;
                const t0 = this.siguiente;
                const estado = c.estados[this.tiempo] || "normal";
                let mudo = estado === "mudo";
                if (!mudo && c.mudos.activo) {
                    const ciclo = c.mudos.suenan + c.mudos.callan;
                    if (ciclo > 0 && c.mudos.callan > 0 && (this.compas % ciclo) >= c.mudos.suenan) mudo = true;
                }
                if (!mudo && c.azar.activo && this.tiempo > 0 && Math.random() * 100 < c.azar.porcentaje) mudo = true;
                if (!mudo) {
                    const fig = figuraMetro(c.figuras[this.tiempo] || c.figura);
                    fig.golpes.forEach((p, i) => {
                        const t = t0 + p * dur;
                        let nivel = i > 0 ? "sub" : estado === "fuerte" ? "acento" : "tiempo";
                        // 0.10: la cuadrícula de Ajustes acentúa o calla subdivisiones sueltas.
                        const propio = i > 0 && c.subEstados ? c.subEstados[`${this.tiempo}-${i}`] : null;
                        if (propio === "mudo") return;
                        if (propio === "acento") nivel = "acento";
                        let fuerza = c.vol[nivel];
                        if (estado === "suave") fuerza *= i > 0 ? 0.6 : 0.4;
                        golpeMetro(this, c.sonido, nivel, t, fuerza);
                        this.ultimos.push({ t, nivel, tiempo: this.tiempo, sub: i, compas: this.compas, fuerza });
                    });
                    if (this.ultimos.length > 96) this.ultimos.splice(0, this.ultimos.length - 96);
                }
                this.eventos.push({ t: t0, tiempo: this.tiempo, compas: this.compas, mudo, dur });
                this.siguiente += dur;
                this.tiempo++;
                if (this.tiempo >= c.num) {
                    this.tiempo = 0;
                    this.compas++;
                    if (this.alCompas) this.alCompas(this.compas);
                }
            }
        }

        /* --- EL ESTADO ------------------------------------------------------------ */
        function useMetronomo() {
            const motorRef = useRef(null);
            if (!motorRef.current) {
                motorRef.current = new MotorMetronomo();
                window.__kharoMetronomo = motorRef.current;
            }
            const motor = motorRef.current;
            const [config, setConfigCrudo] = useState(cargarMetro);
            const [sonando, setSonando] = useState(false);
            const [pulso, setPulso] = useState({ tiempo: -1, compas: 0, n: 0, mudo: false });
            const [transcurrido, setTranscurrido] = useState(0);
            const cfgRef = useRef(config);
            cfgRef.current = config;
            motor.config = config;

            const setConfig = (cambio) => setConfigCrudo(prev => {
                const sig = typeof cambio === "function" ? cambio(prev) : { ...prev, ...cambio };
                guardarMetro(sig);
                return sig;
            });

            useEffect(() => { motor.volumen(config.vol.general); }, [config.vol.general]);

            // El entrenador sube (o baja) el tempo cada N compases.
            motor.alCompas = (compas) => {
                const c = cfgRef.current, e = c.entrenador;
                if (!e.activo || !(e.cada > 0) || compas % e.cada !== 0) return;
                const dir = e.hasta >= e.desde ? 1 : -1;
                const sig = dir > 0 ? Math.min(e.hasta, c.bpm + e.paso) : Math.max(e.hasta, c.bpm - e.paso);
                if (sig !== c.bpm) { motor.config = { ...c, bpm: sig }; setConfig({ bpm: sig }); }
            };

            const arrancar = () => {
                const c = cfgRef.current;
                if (c.entrenador.activo) {
                    const desde = Math.min(METRO_BPM.max, Math.max(METRO_BPM.min, c.entrenador.desde));
                    motor.config = { ...c, bpm: desde };
                    setConfig({ bpm: desde });
                }
                motor.arrancar();
                setPulso({ tiempo: -1, compas: 0, n: 0, mudo: false });
                setTranscurrido(0);
                setSonando(true);
            };
            const parar = () => { motor.parar(); setSonando(false); setPulso(p => ({ ...p, tiempo: -1 })); };
            motor.alFin = parar;

            /* Los cuadros de animación los da la ventana que se ve: con el
             * metrónomo desacoplado y la página detrás, la página no pinta y
             * su requestAnimationFrame se para. */
            const ventanaRef = useRef(null);
            const usarVentana = (w) => { ventanaRef.current = w; };
            const alternar = () => (motor.sonando ? parar() : arrancar());

            // La vista sigue al reloj de audio, no al temporizador.
            useEffect(() => {
                if (!sonando) return;
                let raf, dueno = window;
                const pedirCuadro = () => {
                    const w = ventanaRef.current;
                    dueno = w && !w.closed ? w : window;
                    raf = dueno.requestAnimationFrame(bucle);
                };
                const bucle = () => {
                    const ahora = motor.ctx.currentTime;
                    let ultimo = null;
                    while (motor.eventos.length && motor.eventos[0].t <= ahora) ultimo = motor.eventos.shift();
                    if (ultimo) setPulso(p => ({ tiempo: ultimo.tiempo, compas: ultimo.compas, n: p.n + 1, mudo: ultimo.mudo }));
                    const seg = Math.max(0, Math.floor(ahora - motor.inicio));
                    setTranscurrido(prev => (prev === seg ? prev : seg));
                    pedirCuadro();
                };
                pedirCuadro();
                // Si cambia la ventana que pinta, el bucle se muda en el cuadro siguiente.
                const mudanza = setInterval(() => {
                    const w = ventanaRef.current;
                    const quien = w && !w.closed ? w : window;
                    if (quien !== dueno) { try { dueno.cancelAnimationFrame(raf); } catch (e) {} pedirCuadro(); }
                }, 500);
                return () => { clearInterval(mudanza); try { dueno.cancelAnimationFrame(raf); } catch (e) {} };
            }, [sonando]);

            useEffect(() => () => motor.parar(), []);

            // Tap tempo: la media de los últimos cuatro toques.
            const toques = useRef([]);
            const tap = () => {
                const ahora = performance.now();
                const lista = toques.current.filter(t => ahora - t < 2000);
                lista.push(ahora);
                toques.current = lista.slice(-5);
                if (toques.current.length >= 2) {
                    const l = toques.current;
                    const media = (l[l.length - 1] - l[0]) / (l.length - 1);
                    const bpm = Math.round(Math.min(METRO_BPM.max, Math.max(METRO_BPM.min, 60000 / media)));
                    setConfig({ bpm });
                }
            };

            const tic = () => motor.tic();
            return { config, setConfig, sonando, arrancar, parar, alternar, pulso, transcurrido, tap, usarVentana, tic };
        }

        /* --- UNA FIGURA DIBUJADA ---------------------------------------------------- */
        function FiguraMetro({ id, tam }) {
            const f = figuraMetro(id);
            const alto = tam || 26;
            const tinta = "currentColor";
            const cabeza = (x, key) => <ellipse key={key} cx={x} cy={22} rx={3.3} ry={2.4} transform={`rotate(-20 ${x} 22)`} fill={tinta} />;
            const plica = (x, key) => <line key={key} x1={x + 2.9} y1={21.4} x2={x + 2.9} y2={7} stroke={tinta} strokeWidth="1.3" />;
            const el = [];
            if (f.silencioDelante) {
                // Silencio de corchea y una corchea con su corchete.
                el.push(<circle key="s1" cx={8} cy={12} r={1.7} fill={tinta} />);
                el.push(<path key="s2" d="M8 12.5 Q11 13.5 12 10 L8.8 21" fill="none" stroke={tinta} strokeWidth="1.3" />);
                el.push(cabeza(20, "c"), plica(20, "p"));
                el.push(<path key="k" d="M22.9 7 C24 10 28 10.5 26.5 15" fill="none" stroke={tinta} strokeWidth="1.3" />);
            } else {
                const n = f.golpes.length;
                const xs = f.golpes.map((_, i) => (n === 1 ? 13 : 4 + i * (21 / (n - 1))));
                xs.forEach((x, i) => { el.push(cabeza(x, "c" + i), plica(x, "p" + i)); });
                if (f.barras && n > 1) {
                    el.push(<rect key="b1" x={xs[0] + 2.9} y={6.4} width={xs[n - 1] - xs[0]} height={2.2} fill={tinta} />);
                    if (f.barras > 1) el.push(<rect key="b2" x={xs[0] + 2.9} y={10} width={xs[n - 1] - xs[0]} height={2.2} fill={tinta} />);
                }
                (f.segunda || []).forEach(([a, b], i) => {
                    const x1 = xs[a] + 2.9;
                    const x2 = b === "izq" ? x1 - 5 : xs[b] + 2.9;
                    el.push(<rect key={"s" + i} x={Math.min(x1, x2)} y={10} width={Math.abs(x2 - x1)} height={2.2} fill={tinta} />);
                });
                (f.puntillo || []).forEach(i => el.push(<circle key={"d" + i} cx={xs[i] + 6} cy={22} r={1.1} fill={tinta} />));
                if (f.tuplo) el.push(<text key="t" x={(xs[0] + xs[n - 1]) / 2 + 2.9} y={4.6} fontSize="5.5" fontWeight="700" textAnchor="middle" fill={tinta}>{f.tuplo}</text>);
            }
            return (
                <svg width={alto * 32 / 27} height={alto} viewBox="0 0 32 27" aria-hidden="true" focusable="false">{el}</svg>
            );
        }

        // Un número pequeño con su rótulo, para la práctica.
        function NumMetro({ etiqueta, valor, min, max, onCambio, sufijo }) {
            return (
                <label class="k10-num">
                    <input
                        type="number"
                        min={min}
                        max={max}
                        value={valor}
                        aria-label={etiqueta}
                        onChange={(e) => {
                            const v = Number(e.target.value);
                            if (!isNaN(v)) onCambio(Math.min(max, Math.max(min, Math.round(v))));
                        }}
                    />
                    {sufijo && <span>{sufijo}</span>}
                </label>
            );
        }

        function InterruptorMetro({ etiqueta, valor, onCambio }) {
            return (
                <button type="button" role="switch" aria-checked={!!valor} class={`k10-switch${valor ? " k10-switch--on" : ""}`} onClick={() => onCambio(!valor)}>
                    <span class="k10-switch__pista" aria-hidden="true"><span /></span>
                    <span>{etiqueta}</span>
                </button>
            );
        }

        const mmss = (s) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;

        /* --- LA RUEDA DEL TEMPO ---------------------------------------------------------
         * El número es un cilindro de números visto de frente: el anterior y el
         * siguiente asoman arriba y abajo. Se arrastra: hacia arriba sube.
         *
         * Segunda versión (Carlos: «poco precisa; cuando creo que lo dejé, pasa»):
         *   - Sin inercia. Al soltar se queda en el número que se ve en el centro.
         *   - Precisa despacio, rápida deprisa: arrastrando lento cada número
         *     cuesta 18 px; deprisa, 4 px (como la aceleración de un ratón).
         *   - Con margen: el número sólo cambia cuando el arrastre pasa un 75 %
         *     del paso, y vuelve atrás sólo si retrocede otro tanto. Entre medias,
         *     la rueda se asoma un poco hacia el siguiente (para que se note que
         *     cede) pero el número no cambia. Lo que se ve es lo que queda.
         *   - Un «tic» muy tenue en cada número, como el tambor de un revólver
         *     (`onTic`), sólo cuando la mueve quien toca: no con el entrenador.
         * Rueda del ratón y flechas ±1 (Mayús o RePág/AvPág ±10). Doble clic:
         * escribir el número. Los cuadros los pide a SU ventana. */
        const RUEDA = { paso: 24, radio: 205, pxLento: 18, pxRapido: 4, margen: 0.75, asoma: 0.35 };

        function RuedaTempo({ valor, min, max, onCambio, onTic, interaccionRef }) {
            const caja = useRef(null);
            const [pos, setPos] = useState(valor);
            const posRef = useRef(valor);        // lo que se dibuja (con decimales mientras gira)
            const objetivo = useRef(valor);      // hacia dónde gira
            const emitido = useRef(valor);       // el último número avisado
            const anim = useRef(null);
            const arr = useRef(null);
            const vivo = useRef({ onCambio, onTic });
            vivo.current = { onCambio, onTic };
            const ultimaMano = useRef(0);        // cuándo la tocó alguien por última vez
            const ultimoTic = useRef(0);
            const [escribiendo, setEscribiendo] = useState(false);

            const ventana = () => (caja.current && caja.current.ownerDocument.defaultView) || window;
            const tocadaHace = () => performance.now() - Math.max(ultimaMano.current, interaccionRef ? interaccionRef.current || 0 : 0);
            const parar = () => { if (anim.current) { anim.current.w.cancelAnimationFrame(anim.current.id); anim.current = null; } };

            // Dibuja una posición; si el número del centro cambió por mano de alguien, «tic».
            const ponerPos = (p) => {
                const antes = Math.round(posRef.current);
                posRef.current = p;
                setPos(p);
                const ahora = Math.round(p);
                if (ahora !== antes && (arr.current || tocadaHace() < 900)) {
                    const t = performance.now();
                    if (t - ultimoTic.current > 28 && vivo.current.onTic) { ultimoTic.current = t; vivo.current.onTic(); }
                }
            };
            // Un solo bucle que lleva lo dibujado hacia el objetivo, suave.
            const seguir = () => {
                if (anim.current) return;
                const w = ventana();
                let ult = null;
                const paso = (now) => {
                    const dt = ult === null ? 16 : Math.max(0, Math.min(40, now - ult));
                    ult = now;
                    const d = objetivo.current - posRef.current;
                    if (Math.abs(d) < 0.003) { ponerPos(objetivo.current); anim.current = null; return; }
                    ponerPos(posRef.current + d * Math.min(1, dt / 70));
                    anim.current = { w, id: w.requestAnimationFrame(paso) };
                };
                anim.current = { w, id: w.requestAnimationFrame(paso) };
            };
            const girarHasta = (destino) => { objetivo.current = destino; seguir(); };

            // Un cambio que viene de fuera (−, +, tap, rueda del ratón, entrenador): girar hasta él.
            useEffect(() => {
                if (arr.current) return;
                if (valor === emitido.current && objetivo.current === valor) return;
                emitido.current = valor;
                girarHasta(valor);
            }, [valor]);
            useEffect(() => () => parar(), []);

            // La rueda del ratón va a mano: React la registra pasiva y no deja frenar el scroll.
            useEffect(() => {
                const el = caja.current;
                if (!el) return;
                const alRodar = (e) => {
                    e.preventDefault();
                    ultimaMano.current = performance.now();
                    const base = emitido.current;
                    vivo.current.onCambio(Math.min(max, Math.max(min, base + (e.deltaY < 0 ? 1 : -1) * (e.shiftKey ? 10 : 1))));
                };
                el.addEventListener("wheel", alRodar, { passive: false });
                return () => el.removeEventListener("wheel", alRodar);
            }, [min, max]);

            const alBajar = (e) => {
                if (escribiendo || e.button !== 0) return;
                try { e.currentTarget.setPointerCapture(e.pointerId); } catch (err) { /* sin captura, el arrastre sigue valiendo */ }
                ultimaMano.current = performance.now();
                arr.current = { y: e.clientY, t: performance.now(), crudo: emitido.current, n: emitido.current };
            };
            const alMover = (e) => {
                const a = arr.current;
                if (!a) return;
                const ahora = performance.now();
                const dy = a.y - e.clientY;                 // hacia arriba, positivo
                const dt = Math.max(1, ahora - a.t);
                a.y = e.clientY;
                a.t = ahora;
                // Despacio: 18 px por número. Deprisa: hasta 4 px. Entre medias, gradual.
                const v = Math.abs(dy) / dt;                // px por ms
                const k = Math.min(1, Math.max(0, (v - 0.25) / 1.0));
                const pxPorNumero = RUEDA.pxLento + (RUEDA.pxRapido - RUEDA.pxLento) * k;
                a.crudo = Math.min(max + 0.49, Math.max(min - 0.49, a.crudo + dy / pxPorNumero));
                // El margen: el número sólo cambia al pasar el 75 % del paso.
                let n = a.n;
                while (a.crudo - n > RUEDA.margen && n < max) n++;
                while (n - a.crudo > RUEDA.margen && n > min) n--;
                a.crudo = Math.min(n + RUEDA.margen, Math.max(n - RUEDA.margen, a.crudo));
                if (n !== a.n) {
                    a.n = n;
                    emitido.current = n;
                    vivo.current.onCambio(n);
                }
                // La rueda se asoma hacia el siguiente sin llegar a él.
                girarHasta(n + (a.crudo - n) * RUEDA.asoma);
            };
            const alSoltar = () => {
                const a = arr.current;
                if (!a) return;
                arr.current = null;
                girarHasta(a.n);                            // se queda en el que se ve
            };
            const alTeclear = (e) => {
                const d = { ArrowUp: 1, ArrowDown: -1, PageUp: 10, PageDown: -10 }[e.key];
                if (!d) return;
                e.preventDefault();
                e.stopPropagation();
                ultimaMano.current = performance.now();
                vivo.current.onCambio(Math.min(max, Math.max(min, emitido.current + d * (e.shiftKey && Math.abs(d) === 1 ? 10 : 1))));
            };

            const centro = Math.round(pos);
            const numeros = [];
            for (let v = centro - 4; v <= centro + 4; v++) {
                if (v < min || v > max) continue;
                // Los números mayores, debajo: arrastrar hacia arriba los sube al centro.
                const ang = -(v - pos) * RUEDA.paso;
                if (Math.abs(ang) > 84) continue;
                const op = Math.pow(Math.max(0, Math.cos(ang * Math.PI / 180)), 4);
                numeros.push(
                    <span key={v} class="k10-rueda__num" aria-hidden="true"
                          style={{ transform: `translateZ(-${RUEDA.radio}px) rotateX(${ang}deg) translateZ(${RUEDA.radio}px)`, opacity: op }}>
                        {v}
                    </span>
                );
            }

            return (
                <div
                    ref={caja}
                    class="k10-rueda"
                    tabIndex={0}
                    role="slider"
                    aria-label="Tempo en pulsos por minuto (arrastra, rueda o flechas; doble clic para escribirlo)"
                    aria-valuemin={min}
                    aria-valuemax={max}
                    aria-valuenow={emitido.current}
                    title="Arrastra arriba o abajo (despacio: preciso) · rueda del ratón · doble clic para escribir"
                    onPointerDown={alBajar}
                    onPointerMove={alMover}
                    onPointerUp={alSoltar}
                    onPointerCancel={alSoltar}
                    onKeyDown={alTeclear}
                    onDoubleClick={() => { arr.current = null; setEscribiendo(true); }}
                >
                    {escribiendo ? (
                        <input
                            class="k10-rueda__campo"
                            type="number"
                            min={min}
                            max={max}
                            defaultValue={emitido.current}
                            autoFocus
                            aria-label="Pulsos por minuto"
                            onFocus={(e) => e.target.select()}
                            onKeyDown={(e) => {
                                e.stopPropagation();
                                if (e.key === "Enter") e.target.blur();
                                if (e.key === "Escape") { e.target.value = emitido.current; e.target.blur(); }
                            }}
                            onBlur={(e) => {
                                const v = Number(e.target.value);
                                setEscribiendo(false);
                                if (!isNaN(v) && v > 0) vivo.current.onCambio(Math.min(max, Math.max(min, Math.round(v))));
                            }}
                        />
                    ) : (
                        <div class="k10-rueda__eje">{numeros}</div>
                    )}
                    <span class="k10-rueda__marco" aria-hidden="true" />
                </div>
            );
        }

        /* --- LA INTERFAZ: LA TARJETA ------------------------------------------------------
         * 0.10 (variante 4 de los wireframes, afinada). Una tarjeta en columna,
         * igual en la sección y en la ventana externa:
         *   tiempos (clic: acento; clic derecho: más) · la rueda del tempo · TAP,
         *   arrancar y volumen · Compás (4 a la vista + «+») · Figura (6 a la
         *   vista + «+») · «Ajustes», una hoja que sube con Sonido, Práctica y
         *   Presets.
         * `ventana`: la ventana donde vive, para los atajos de teclado. */
        const COMPASES_VISIBLES = [[3, 4], [4, 4], [6, 8], [7, 8]];
        const COMPASES_MAS = [[2, 4], [5, 4], [9, 8], [12, 8]];
        const FIGURAS_VISIBLES = ["negra", "corcheas", "tresillo", "semicorcheas", "swing", "contratiempo"];

        function Metronomo({ m, compacto, desacoplado, onDesacoplar, onAcoplar, ventana }) {
            const { config: c, setConfig } = m;
            const [menuTiempo, setMenuTiempo] = useState(null);
            const [nombrePreset, setNombrePreset] = useState(null);
            const [menuMas, setMenuMas] = useState(null);       // { cual: "compas" | "figura", x, y, arriba }
            const [hoja, setHoja] = useState(null);             // null | "sonido" | "practica" | "presets"
            const tarjeta = useRef(null);
            const manoEnRueda = useRef(0);                      // −, + y TAP también hacen «tic»

            const ponerBpm = (b) => setConfig({ bpm: Math.min(METRO_BPM.max, Math.max(METRO_BPM.min, Math.round(b))) });
            const ponerCompas = (num, den) => {
                const lista = den === 8 ? AGRUPACIONES_METRO[num] : null;
                const grupos = lista ? lista[0] : null;
                setConfig({ num, den, grupos, estados: estadosPorDefecto(num, den, grupos), figuras: Array(num).fill(null), subEstados: {} });
            };
            const ponerGrupos = (grupos) => setConfig({ grupos, estados: estadosPorDefecto(c.num, c.den, grupos) });
            // Cambiar la figura cambia las casillas: los acentos sueltos de antes ya no valen.
            const ponerFigura = (id) => setConfig(prev => ({ ...prev, figura: id, figuras: Array(prev.num).fill(null), subEstados: {} }));
            const ciclarEstado = (i) => setConfig(prev => {
                const orden = ESTADOS_TIEMPO.map(e => e.id);
                const estados = [...prev.estados];
                estados[i] = orden[(orden.indexOf(estados[i]) + 1) % orden.length];
                return { ...prev, estados };
            });
            const ponerEstado = (i, id) => setConfig(prev => { const estados = [...prev.estados]; estados[i] = id; return { ...prev, estados }; });
            const ponerFiguraTiempo = (i, id) => setConfig(prev => {
                const figuras = [...prev.figuras]; figuras[i] = id;
                const subEstados = {};
                Object.keys(prev.subEstados || {}).forEach(k => { if (!k.startsWith(`${i}-`)) subEstados[k] = prev.subEstados[k]; });
                return { ...prev, figuras, subEstados };
            });
            // Una subdivisión: normal → acento → silencio → normal.
            const ciclarSub = (t, i) => setConfig(prev => {
                const k = `${t}-${i}`;
                const actual = (prev.subEstados || {})[k];
                const subEstados = { ...(prev.subEstados || {}) };
                if (!actual) subEstados[k] = "acento";
                else if (actual === "acento") subEstados[k] = "mudo";
                else delete subEstados[k];
                return { ...prev, subEstados };
            });
            const sub = (k, cambio) => setConfig(prev => ({ ...prev, [k]: { ...prev[k], ...cambio } }));

            // Presets: lo musical, no el volumen ni la práctica.
            const datosMusicales = (x) => ({ bpm: x.bpm, num: x.num, den: x.den, grupos: x.grupos, estados: x.estados, figuras: x.figuras, subEstados: x.subEstados || {}, figura: x.figura, sonido: x.sonido });
            const guardarPreset = (nombre) => {
                const limpio = nombre.trim();
                if (!limpio) return;
                setConfig(prev => ({ ...prev, presets: [...prev.presets.filter(p => p.nombre !== limpio), { nombre: limpio, datos: datosMusicales(prev) }] }));
                setNombrePreset(null);
            };
            const presetActual = c.presets.find(p => JSON.stringify(p.datos) === JSON.stringify(datosMusicales(c)));

            // Atajos: Espacio, ↑↓ (Mayús ×10), T. Sólo donde está el metrónomo.
            const vivo = useRef(null);
            vivo.current = { m, ponerBpm, c };
            useEffect(() => {
                const w = ventana || window;
                const alPulsar = (e) => {
                    const foco = w.document.activeElement;
                    if (foco && (foco.tagName === "INPUT" || foco.tagName === "TEXTAREA" || foco.isContentEditable)) return;
                    if (e.ctrlKey || e.metaKey || e.altKey) return;
                    const { m: mm, ponerBpm: pb, c: cc } = vivo.current;
                    if (e.key === " ") { e.preventDefault(); mm.alternar(); }
                    else if (e.key === "ArrowUp" || e.key === "ArrowDown") {
                        if (foco && foco.getAttribute && foco.getAttribute("role") === "slider") return;
                        e.preventDefault();
                        pb(cc.bpm + (e.key === "ArrowUp" ? 1 : -1) * (e.shiftKey ? 10 : 1));
                    }
                    else if (e.key === "t" || e.key === "T") { e.preventDefault(); mm.tap(); }
                    else if (e.key === "Escape") { setMenuMas(null); setHoja(null); }
                };
                w.addEventListener("keydown", alPulsar);
                return () => w.removeEventListener("keydown", alPulsar);
            }, [ventana]);

            // El menú «+» se cierra al tocar fuera (en la ventana donde esté).
            useEffect(() => {
                if (!menuMas) return;
                const doc = tarjeta.current ? tarjeta.current.ownerDocument : document;
                const fuera = (e) => { if (!e.target.closest || !e.target.closest(".k10-mas-menu, .k10-seg__mas")) setMenuMas(null); };
                doc.addEventListener("pointerdown", fuera);
                return () => doc.removeEventListener("pointerdown", fuera);
            }, [menuMas]);

            const abrirMas = (cual, e) => {
                if (menuMas && menuMas.cual === cual) { setMenuMas(null); return; }
                const t = tarjeta.current.getBoundingClientRect();
                const b = e.currentTarget.getBoundingClientRect();
                setMenuMas({ cual, derecha: t.right - b.right, abajo: b.bottom - t.top + 6, arriba: t.bottom - b.top + 6, hueco: t.bottom - b.bottom });
            };

            if (desacoplado && !compacto) {
                return (
                    <div class="k10-vista">
                        <div class="k10-fuera">
                            <FiguraMetro id="negra" tam={40} />
                            <h2>El metrónomo está en otra ventana</h2>
                            <p>{m.sonando ? `Sonando a ${c.bpm} bpm.` : "Parado."}</p>
                            <div class="k10-fuera__botones">
                                <button type="button" class="k10-boton" onClick={m.alternar}>{m.sonando ? "Parar" : "Arrancar"}</button>
                                <button type="button" class="k10-boton k10-boton--primario" onClick={onAcoplar}>Traer de vuelta</button>
                            </div>
                        </div>
                    </div>
                );
            }

            const inicios = iniciosDeGrupo(c.den === 8 ? c.grupos : null);
            const activo = m.sonando ? m.pulso.tiempo : -1;
            const destello = c.destello && m.sonando && activo === 0;
            const compasExtra = !COMPASES_VISIBLES.some(([n, d]) => n === c.num && d === c.den);
            const figuraExtra = !FIGURAS_VISIBLES.includes(c.figura);
            const practicaActiva = ["entrenador", "mudos", "azar", "temporizador"].filter(k => c[k].activo).length + (c.destello ? 1 : 0);

            return (
                <div class={`k10-vista${compacto ? " k10-vista--compacta" : ""}`}>
                    <section ref={tarjeta} class="k10-tarjeta" aria-label="Metrónomo">
                        {destello && <span key={m.pulso.n} class="k10-destello" aria-hidden="true" />}
                        <header class="k10-tarjeta__cabeza">
                            <h2 class="k10-tarjeta__titulo k21-titulo">Metrónomo</h2>
                            {compacto
                                ? <BotonIcono icono="cerrar" etiqueta="Volver a la página" onClick={onAcoplar} />
                                : <button type="button" class="k10-icono" onClick={onDesacoplar} title="Abrir en una ventana aparte" aria-label="Desacoplar: abrir en una ventana aparte">⧉</button>}
                        </header>

                        {/* Los tiempos */}
                        <div class="k10-tiempos" role="group" aria-label="Tiempos del compás: clic para cambiar el acento, clic derecho para más">
                            {c.estados.map((e, i) => (
                                <button
                                    key={i}
                                    type="button"
                                    class={`k10-tiempo k10-tiempo--${e}${i === activo ? " k10-tiempo--activo" : ""}${i > 0 && inicios.has(i) && c.den === 8 ? " k10-tiempo--grupo" : ""}`}
                                    title={`Tiempo ${i + 1}: ${ESTADOS_TIEMPO.find(x => x.id === e).nombre} (clic: cambiar · clic derecho: más)`}
                                    aria-label={`Tiempo ${i + 1}, ${ESTADOS_TIEMPO.find(x => x.id === e).nombre}`}
                                    onClick={() => ciclarEstado(i)}
                                    onContextMenu={(ev) => { ev.preventDefault(); setMenuTiempo({ i, x: ev.clientX, y: ev.clientY }); }}
                                >
                                    <span class="k10-tiempo__disco">
                                        {i === activo && !m.pulso.mudo && <span key={m.pulso.n} class="k10-tiempo__luz" />}
                                        <b>{i + 1}</b>
                                    </span>
                                    {c.figuras[i] && <span class="k10-tiempo__figura k10-tiempo__figura--propia"><FiguraMetro id={c.figuras[i]} tam={14} /></span>}
                                </button>
                            ))}
                        </div>

                        {/* El tempo: − rueda + */}
                        <div class="k10-tempo2">
                            <button type="button" class="k10-paso2" aria-label="Un bpm menos (Mayús: diez)" onClick={(e) => { manoEnRueda.current = performance.now(); ponerBpm(c.bpm - (e.shiftKey ? 10 : 1)); }}>−</button>
                            <div class="k10-tempo2__centro">
                                <RuedaTempo valor={c.bpm} min={METRO_BPM.min} max={METRO_BPM.max} onCambio={ponerBpm} onTic={m.tic} interaccionRef={manoEnRueda} />
                                <span class="k10-tempo2__bpm">BPM</span>
                            </div>
                            <button type="button" class="k10-paso2" aria-label="Un bpm más (Mayús: diez)" onClick={(e) => { manoEnRueda.current = performance.now(); ponerBpm(c.bpm + (e.shiftKey ? 10 : 1)); }}>+</button>
                        </div>

                        {/* TAP · arrancar · volumen */}
                        <div class="k10-mandos2">
                            <button type="button" class="k10-tap2" onClick={() => { manoEnRueda.current = performance.now(); m.tap(); }} title="Toca al ritmo para fijar el tempo (T)">TAP</button>
                            <button type="button" class={`k10-play2${m.sonando ? " k10-play2--on" : ""}`} onClick={m.alternar}
                                    aria-label={m.sonando ? "Parar (Espacio)" : "Arrancar (Espacio)"} title={m.sonando ? "Parar (Espacio)" : "Arrancar (Espacio)"}>
                                <Icono nombre={m.sonando ? "parar" : "reproducir"} tam={26} />
                            </button>
                            <label class="k10-vol" title={`Volumen: ${Math.round(c.vol.general * 100)} %`}>
                                <Icono nombre="altavoz" tam={16} />
                                <input type="range" min="0" max="100" value={Math.round(c.vol.general * 100)} aria-label="Volumen"
                                       onChange={(e) => sub("vol", { general: Number(e.target.value) / 100 })} />
                            </label>
                        </div>
                        {m.sonando && (
                            <div class="k10-estado2">
                                <span>Compás <b>{m.pulso.compas + 1}</b></span>
                                <span><b>{mmss(m.transcurrido)}</b>{c.temporizador.activo ? ` / ${c.temporizador.minutos}:00` : ""}</span>
                                {c.entrenador.activo && <span>→ <b>{c.entrenador.hasta}</b></span>}
                            </div>
                        )}

                        {/* Compás y figura: los más usados a la vista, el resto en «+» */}
                        <div class="k10-fila2">
                            <span class="k10-fila2__rot">Compás</span>
                            <span class="k10-seg" role="radiogroup" aria-label="Compás">
                                {COMPASES_VISIBLES.map(([n, d]) => {
                                    const on = n === c.num && d === c.den;
                                    return <button key={`${n}/${d}`} type="button" role="radio" aria-checked={on} class={`k10-seg__op${on ? " k10-seg__op--on" : ""}`} onClick={() => ponerCompas(n, d)}>{n}/{d}</button>;
                                })}
                                <button type="button" class={`k10-seg__op k10-seg__mas${compasExtra ? " k10-seg__op--on" : ""}`} aria-haspopup="menu" aria-expanded={menuMas && menuMas.cual === "compas"}
                                        title="Más compases" onClick={(e) => abrirMas("compas", e)}>
                                    {compasExtra ? `${c.num}/${c.den}` : "+"}
                                </button>
                            </span>
                        </div>
                        <div class="k10-fila2">
                            <span class="k10-fila2__rot">Figura</span>
                            <span class="k10-seg" role="radiogroup" aria-label="Figura de cada tiempo">
                                {FIGURAS_VISIBLES.map(id => {
                                    const on = c.figura === id;
                                    return (
                                        <button key={id} type="button" role="radio" aria-checked={on} title={figuraMetro(id).nombre} aria-label={figuraMetro(id).nombre}
                                                class={`k10-seg__op${on ? " k10-seg__op--on" : ""}`} onClick={() => ponerFigura(id)}>
                                            <FiguraMetro id={id} tam={22} />
                                        </button>
                                    );
                                })}
                                <button type="button" class={`k10-seg__op k10-seg__mas${figuraExtra ? " k10-seg__op--on" : ""}`} aria-haspopup="menu" aria-expanded={menuMas && menuMas.cual === "figura"}
                                        title={figuraExtra ? figuraMetro(c.figura).nombre : "Más figuras"} aria-label="Más figuras" onClick={(e) => abrirMas("figura", e)}>
                                    {figuraExtra ? <FiguraMetro id={c.figura} tam={22} /> : "+"}
                                </button>
                            </span>
                        </div>

                        <button type="button" class="k10-ajustes-boton" onClick={() => setHoja(hoja ? null : "sonido")} aria-expanded={!!hoja}>
                            <Icono nombre="estilo" tam={16} />
                            <span>Ajustes</span>
                            {practicaActiva > 0 && <span class="k10-punto" title={`${practicaActiva} ajuste(s) de práctica activo(s)`} />}
                        </button>

                        {/* El menú «+» */}
                        {menuMas && (
                            <div class="k10-mas-menu" role="menu"
                                 style={menuMas.hueco > 260 ? { right: menuMas.derecha, top: menuMas.abajo } : { right: menuMas.derecha, bottom: menuMas.arriba }}>
                                {menuMas.cual === "figura" ? (
                                    <React.Fragment>
                                        <h5>Más figuras</h5>
                                        {FIGURAS_METRO.filter(f => !FIGURAS_VISIBLES.includes(f.id)).map(f => (
                                            <button key={f.id} type="button" role="menuitemradio" aria-checked={c.figura === f.id}
                                                    class={c.figura === f.id ? "k10-mas-menu__on" : ""}
                                                    onClick={() => { ponerFigura(f.id); setMenuMas(null); }}>
                                                <FiguraMetro id={f.id} tam={22} />
                                                <span>{f.nombre}</span>
                                            </button>
                                        ))}
                                    </React.Fragment>
                                ) : (
                                    <React.Fragment>
                                        <h5>Más compases</h5>
                                        <div class="k10-mas-menu__fila">
                                            {COMPASES_MAS.map(([n, d]) => (
                                                <button key={`${n}/${d}`} type="button" class={`k10-chip2${n === c.num && d === c.den ? " k10-chip2--on" : ""}`} onClick={() => { ponerCompas(n, d); setMenuMas(null); }}>{n}/{d}</button>
                                            ))}
                                        </div>
                                        <h5>Otro</h5>
                                        <div class="k10-mas-menu__fila">
                                            <button type="button" class="k10-mini2" aria-label="Un tiempo menos" onClick={() => ponerCompas(Math.max(1, c.num - 1), c.den)}>−</button>
                                            <b class="k10-mas-menu__num">{c.num}</b>
                                            <button type="button" class="k10-mini2" aria-label="Un tiempo más" onClick={() => ponerCompas(Math.min(16, c.num + 1), c.den)}>+</button>
                                            <span class="k10-mas-menu__barra">/</span>
                                            {[4, 8].map(d => (
                                                <button key={d} type="button" class={`k10-chip2${c.den === d ? " k10-chip2--on" : ""}`} onClick={() => ponerCompas(c.num, d)}>{d}</button>
                                            ))}
                                        </div>
                                        {c.den === 8 && AGRUPACIONES_METRO[c.num] && (
                                            <React.Fragment>
                                                <h5>Agrupación</h5>
                                                <div class="k10-mas-menu__fila">
                                                    {AGRUPACIONES_METRO[c.num].map(g => {
                                                        const on = JSON.stringify(g) === JSON.stringify(c.grupos);
                                                        return <button key={g.join("+")} type="button" class={`k10-chip2${on ? " k10-chip2--on" : ""}`} onClick={() => ponerGrupos(g)}>{g.join("+")}</button>;
                                                    })}
                                                </div>
                                            </React.Fragment>
                                        )}
                                    </React.Fragment>
                                )}
                            </div>
                        )}

                        {/* La hoja de ajustes: sube desde abajo */}
                        <div class={`k10-hoja${hoja ? " k10-hoja--abierta" : ""}`} aria-hidden={!hoja}>
                            <div class="k10-hoja__asa" aria-hidden="true" />
                            <div class="k10-hoja__pestanas" role="tablist" aria-label="Ajustes del metrónomo">
                                {[["sonido", "Sonido"], ["practica", "Práctica"], ["presets", "Presets"]].map(([id, label]) => (
                                    <button key={id} type="button" role="tab" aria-selected={hoja === id} tabIndex={hoja ? 0 : -1}
                                            class={hoja === id ? "k10-hoja__pestana--on" : ""} onClick={() => setHoja(id)}>
                                        {label}{id === "practica" && practicaActiva > 0 ? " ●" : ""}
                                    </button>
                                ))}
                            </div>
                            <div class="k10-hoja__cuerpo">
                                {hoja === "sonido" && (
                                    <React.Fragment>
                                        <div class="k10-hoja__chips">
                                            {SONIDOS_METRO.map(s => (
                                                <button key={s.id} type="button" class={`k10-chip2${c.sonido === s.id ? " k10-chip2--on" : ""}`} aria-pressed={c.sonido === s.id} onClick={() => setConfig({ sonido: s.id })}>{s.nombre}</button>
                                            ))}
                                        </div>
                                        {/* 0.10: la cuadrícula de acentos. Cada tiempo dibuja su
                                            figura y una casilla por golpe (tresillo: 3; semicorcheas:
                                            4…). La primera es el tiempo (cicla como su disco); las
                                            demás, normal → acento → silencio. El alto de la barra es
                                            lo fuerte que suena. */}
                                        <div class="k10-cuad__titulo">
                                            <span>Acentos</span>
                                            <small>Toca una casilla para acentuarla o callarla</small>
                                        </div>
                                        <div class="k10-cuad" role="group" aria-label="Acentos de cada tiempo y subdivisión">
                                            {c.estados.map((e, t) => {
                                                const fid = c.figuras[t] || c.figura;
                                                const fig = figuraMetro(fid);
                                                return (
                                                    <div key={t} class={`k10-cuad__tiempo${t === activo ? " k10-cuad__tiempo--on" : ""}${t > 0 && inicios.has(t) && c.den === 8 ? " k10-cuad__tiempo--grupo" : ""}`}>
                                                        <span class="k10-cuad__cab"><b>{t + 1}</b><FiguraMetro id={fid} tam={18} /></span>
                                                        <span class="k10-cuad__celdas" style={{ gridTemplateColumns: `repeat(${fig.golpes.length}, 1fr)` }}>
                                                            {fig.golpes.map((p, i) => {
                                                                const st = i === 0 ? e : ((c.subEstados || {})[`${t}-${i}`] || "normal");
                                                                const clase = st === "fuerte" || st === "acento" ? "acento" : st;
                                                                const nombre = { acento: "acento", normal: "normal", suave: "suave", mudo: "silencio" }[clase];
                                                                return (
                                                                    <button
                                                                        key={i}
                                                                        type="button"
                                                                        class={`k10-cuad__celda k10-cuad__celda--${clase}`}
                                                                        aria-label={`Tiempo ${t + 1}${i ? `, golpe ${i + 1}` : ""}: ${nombre}`}
                                                                        title={`Tiempo ${t + 1}${i ? ` · golpe ${i + 1}` : ""}: ${nombre}`}
                                                                        onClick={() => (i === 0 ? ciclarEstado(t) : ciclarSub(t, i))}
                                                                    >
                                                                        <i />
                                                                    </button>
                                                                );
                                                            })}
                                                        </span>
                                                    </div>
                                                );
                                            })}
                                        </div>
                                    </React.Fragment>
                                )}
                                {hoja === "practica" && (
                                    <div class="k10-practica">
                                        <div class="k10-fila">
                                            <InterruptorMetro etiqueta="Entrenador" valor={c.entrenador.activo} onCambio={(v) => sub("entrenador", { activo: v })} />
                                            {c.entrenador.activo && (
                                                <span class="k10-fila__datos">
                                                    <NumMetro etiqueta="Desde" valor={c.entrenador.desde} min={METRO_BPM.min} max={METRO_BPM.max} onCambio={(v) => sub("entrenador", { desde: v })} />
                                                    <span>→</span>
                                                    <NumMetro etiqueta="Hasta" valor={c.entrenador.hasta} min={METRO_BPM.min} max={METRO_BPM.max} onCambio={(v) => sub("entrenador", { hasta: v })} />
                                                    <span>±</span>
                                                    <NumMetro etiqueta="Paso en bpm" valor={c.entrenador.paso} min={1} max={40} onCambio={(v) => sub("entrenador", { paso: v })} />
                                                    <span>cada</span>
                                                    <NumMetro etiqueta="Cada cuántos compases" valor={c.entrenador.cada} min={1} max={64} onCambio={(v) => sub("entrenador", { cada: v })} sufijo="comp." />
                                                </span>
                                            )}
                                        </div>
                                        <div class="k10-fila">
                                            <InterruptorMetro etiqueta="Compases mudos" valor={c.mudos.activo} onCambio={(v) => sub("mudos", { activo: v })} />
                                            {c.mudos.activo && (
                                                <span class="k10-fila__datos">
                                                    <span>suena</span>
                                                    <NumMetro etiqueta="Compases que suenan" valor={c.mudos.suenan} min={1} max={32} onCambio={(v) => sub("mudos", { suenan: v })} />
                                                    <span>calla</span>
                                                    <NumMetro etiqueta="Compases que callan" valor={c.mudos.callan} min={1} max={32} onCambio={(v) => sub("mudos", { callan: v })} />
                                                </span>
                                            )}
                                        </div>
                                        <div class="k10-fila">
                                            <InterruptorMetro etiqueta="Silencio al azar" valor={c.azar.activo} onCambio={(v) => sub("azar", { activo: v })} />
                                            {c.azar.activo && (
                                                <span class="k10-fila__datos">
                                                    <NumMetro etiqueta="Porcentaje de tiempos que callan" valor={c.azar.porcentaje} min={5} max={90} onCambio={(v) => sub("azar", { porcentaje: v })} sufijo="%" />
                                                </span>
                                            )}
                                        </div>
                                        <div class="k10-fila">
                                            <InterruptorMetro etiqueta="Temporizador" valor={c.temporizador.activo} onCambio={(v) => sub("temporizador", { activo: v })} />
                                            {c.temporizador.activo && (
                                                <span class="k10-fila__datos">
                                                    <NumMetro etiqueta="Minutos" valor={c.temporizador.minutos} min={1} max={180} onCambio={(v) => sub("temporizador", { minutos: v })} sufijo="min" />
                                                </span>
                                            )}
                                        </div>
                                        <div class="k10-fila">
                                            <InterruptorMetro etiqueta="Destello en el 1" valor={c.destello} onCambio={(v) => setConfig({ destello: v })} />
                                        </div>
                                    </div>
                                )}
                                {hoja === "presets" && (
                                    <div class="k10-presets2">
                                        {c.presets.length === 0 && <p class="k10-presets2__vacio">Todavía no hay presets. Guarda el tempo, el compás, los acentos y la figura de ahora con un nombre.</p>}
                                        {c.presets.map(p => (
                                            <div key={p.nombre} class={`k10-presets2__fila${presetActual && presetActual.nombre === p.nombre ? " k10-presets2__fila--on" : ""}`}>
                                                <button type="button" class="k10-presets2__cargar" onClick={() => setConfig({ ...p.datos })}>
                                                    <b>{p.nombre}</b>
                                                    <span>{p.datos.bpm} · {p.datos.num}/{p.datos.den}</span>
                                                </button>
                                                <BotonIcono icono="papelera" etiqueta={`Borrar «${p.nombre}»`} onClick={() => setConfig(prev => ({ ...prev, presets: prev.presets.filter(x => x.nombre !== p.nombre) }))} />
                                            </div>
                                        ))}
                                        {nombrePreset !== null ? (
                                            <form class="k10-presets2__form" onSubmit={(e) => { e.preventDefault(); guardarPreset(nombrePreset); }}>
                                                <input autoFocus value={nombrePreset} maxLength={28} placeholder="Nombre del preset" aria-label="Nombre del preset"
                                                       onChange={(e) => setNombrePreset(e.target.value)}
                                                       onKeyDown={(e) => { e.stopPropagation(); if (e.key === "Escape") setNombrePreset(null); }} />
                                                <button type="submit" class="k10-boton">Guardar</button>
                                            </form>
                                        ) : (
                                            <button type="button" class="k10-boton" onClick={() => setNombrePreset(presetActual ? presetActual.nombre : "")}>
                                                Guardar el actual…
                                            </button>
                                        )}
                                    </div>
                                )}
                            </div>
                            <div class="k10-hoja__pie">
                                <button type="button" class="k10-boton" onClick={() => setHoja(null)} tabIndex={hoja ? 0 : -1}>Cerrar</button>
                            </div>
                        </div>
                    </section>

                    {menuTiempo && (
                        <MenuContextualAccesible
                            x={menuTiempo.x}
                            y={menuTiempo.y}
                            titulo={`Tiempo ${menuTiempo.i + 1}`}
                            onCerrar={() => setMenuTiempo(null)}
                            opciones={[
                                ...ESTADOS_TIEMPO.map(e => ({
                                    key: e.id,
                                    label: `${c.estados[menuTiempo.i] === e.id ? "● " : ""}${e.nombre}`,
                                    hacer: () => ponerEstado(menuTiempo.i, e.id)
                                })),
                                {
                                    key: "fig-comun",
                                    label: `${!c.figuras[menuTiempo.i] ? "● " : ""}Figura: la del compás`,
                                    hacer: () => ponerFiguraTiempo(menuTiempo.i, null),
                                    estilo: { borderTop: "1px solid var(--k-divider)", borderRadius: 0, marginTop: 4, paddingTop: 8 }
                                },
                                ...FIGURAS_METRO.map(f => ({
                                    key: "fig-" + f.id,
                                    label: `${c.figuras[menuTiempo.i] === f.id ? "● " : ""}Figura: ${f.nombre}`,
                                    hacer: () => ponerFiguraTiempo(menuTiempo.i, f.id)
                                }))
                            ]}
                        />
                    )}
                </div>
            );
        }

        /* --- LA VENTANA EXTERNA ---------------------------------------------------------
         * Document Picture-in-Picture (siempre encima, Chrome y Edge) si existe;
         * si no, una ventana emergente normal. Se le copian las hojas de estilo y
         * el tema, y App monta dentro el mismo <Metronomo> con un portal: el
         * estado y el sonido siguen en la página. Hay que llamarla dentro del
         * clic: los navegadores sólo abren ventanas en respuesta a un gesto. */
        async function abrirVentanaMetro() {
            let w = null;
            if (window.documentPictureInPicture) {
                try { w = await window.documentPictureInPicture.requestWindow({ width: 420, height: 680 }); } catch (e) { w = null; }
            }
            if (!w) w = window.open("", "kharo-metronomo", "popup,width=420,height=680");
            if (!w) return null;
            prepararVentanaMetro(w);
            return w;
        }

        // Copia estilos y tema a la ventana y le pone el hueco del portal.
        function prepararVentanaMetro(w) {
            const doc = w.document;
            doc.title = "Metrónomo · Kharo";
            doc.head.querySelectorAll("[data-k10]").forEach(n => n.remove());
            document.querySelectorAll('link[rel="stylesheet"], style').forEach(n => {
                const copia = n.tagName === "LINK" ? doc.createElement("link") : doc.createElement("style");
                if (n.tagName === "LINK") { copia.rel = "stylesheet"; copia.href = n.href; }
                else copia.textContent = n.textContent;
                copia.setAttribute("data-k10", "");
                doc.head.appendChild(copia);
            });
            const tema = document.documentElement.getAttribute("data-theme");
            if (tema) doc.documentElement.setAttribute("data-theme", tema);
            doc.body.className = "k10-externa";
            let raiz = doc.getElementById("k10-raiz");
            if (!raiz) { raiz = doc.createElement("div"); raiz.id = "k10-raiz"; doc.body.appendChild(raiz); }
        }

