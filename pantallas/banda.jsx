        /* =====================================================================
         * 0.16 · BANDA
         *
         * Una banda sencilla (batería, bajo, piano, guitarra) que toca una
         * progresión en bucle para improvisar encima. La música la decide
         * banda-core.js (window.BandaCore); aquí solo se toca y se dibuja.
         *
         *   MotorBanda   el reloj y el sonido. AudioContext PROPIO, como el
         *                metrónomo y el drone: la pausa del reproductor no
         *                lo calla. Reloj con adelanto (Worker de 25 ms, no
         *                requestAnimationFrame: sigue con la pestaña oculta).
         *   useBanda     el estado (guardado en `kharo.banda.v1`). Vive en
         *                App: la banda sigue sonando al cambiar de sección.
         *   <Banda>      la sección: el atril (cada acorde mide lo que dura)
         *                y la pedalera.
         *
         * Wireframe aprobado: _trabajo/wireframes/wireframes-banda-2.html.
         * ===================================================================== */

        const BC = window.BandaCore;
        const BANDA_CLAVE = "kharo.banda.v1";
        const BANDA_POR_DEFECTO = {
            progresion: "ii-v-i", tono: 0, cadaAcorde: "igual",
            estilo: "swing", tempo: 140, swing: null,
            formacion: "banda", figuras: {}, mudos: {},
            intensidad: "media", volumen: 0.8, cuenta: true,
            camino: "simple", ayuda: false
        };
        function cargarBanda() {
            try {
                const c = JSON.parse(localStorage.getItem(BANDA_CLAVE));
                if (c && typeof c === "object") {
                    const sig = { ...BANDA_POR_DEFECTO, ...c, figuras: { ...(c.figuras || {}) }, mudos: { ...(c.mudos || {}) } };
                    if (!BC.PROGRESIONES.some(p => p.id === sig.progresion)) sig.progresion = BANDA_POR_DEFECTO.progresion;
                    if (!BC.ESTILOS.some(e => e.id === sig.estilo)) sig.estilo = BANDA_POR_DEFECTO.estilo;
                    sig.tempo = Math.min(BANDA_BPM.max, Math.max(BANDA_BPM.min, Number(sig.tempo) || 120));
                    return sig;
                }
            } catch (e) {}
            return { ...BANDA_POR_DEFECTO };
        }
        function guardarBanda(c) {
            try { localStorage.setItem(BANDA_CLAVE, JSON.stringify(c)); } catch (e) {}
        }
        const BANDA_BPM = { min: 40, max: 260 };

        /* Todo lo que sale de la configuración: la progresión ya en su tono,
         * el estilo, quién toca y la vuelta arreglada. */
        function armarBanda(c) {
            const prog = BC.progresion(c.progresion);
            const est = BC.estilo(c.estilo);
            const form = BC.FORMACIONES.find(f => f.id === c.formacion) || BC.FORMACIONES[0];
            const acordes = BC.resolver(prog, c.tono, { cadaAcorde: c.cadaAcorde });
            const suenan = form.suenan || BC.INSTRUMENTOS;
            const figuras = { ...est.figuras, ...(form.figuras || {}), ...(form.id === "mano" ? c.figuras : {}) };
            const intensidad = (BC.INTENSIDADES.find(i => i.id === c.intensidad) || BC.INTENSIDADES[1]).valor;
            const swing = c.swing === null || c.swing === undefined ? est.swing : c.swing;
            const arreglo = BC.arreglar(acordes, est.id, { figuras, suenan, intensidad, swing });
            return { prog, est, form, acordes, arreglo, figuras, suenan, swing, clave: `${prog.id}|${c.tono}|${c.cadaAcorde}` };
        }

        /* --- EL MOTOR -------------------------------------------------------------- */

        const BANDA_ADELANTO = 0.15;
        const PIANO_NOTAS = "A1 C2 D#2 F#2 A2 C3 D#3 F#3 A3 C4 D#4 F#4 A4 C5 D#5 F#5 A5 C6".split(" ");
        // Cuánto suena cada pieza a fuerza 1 (las muestras vienen todas a −3 dBFS).
        const PESO_PIEZA = { bombo: 1, caja: 0.62, aro: 0.5, hhc: 0.32, hho: 0.3, hhp: 0.34, ride: 0.3, campana: 0.28, crash: 0.36, escobilla: 0.42, barrido: 0.22 };
        // Y cada instrumento en la mezcla.
        const PESO_INSTRUMENTO = { bateria: 0.85, bajo: 0.95, piano: 0.6, guitarra: 0.5 };
        const SOLTAR = { bajo: 0.05, piano: 0.14, guitarra: 0.09 };

        class MotorBanda {
            constructor() {
                this.ctx = null;
                this.sonando = false;
                this.datos = null;          // lo que devuelve armarBanda()
                this.pendiente = null;      // el arreglo nuevo, que entra en el próximo compás
                this.tempo = 120;
                this.cuenta = true;
                this.juegos = {};
                this.bateria = {};
                this.turno = {};            // qué toma de cada pieza toca (se alternan)
                this.stats = { programados: 0, tarde: 0, peorAtraso: 0 };
            }
            /* 0.24 · Los pulsos que vienen, para que la interfaz lata con la banda
             * (kharo-pulso.js los lee igual que los del metrónomo). */
            get eventos() {
                if (!this.sonando || !this.ctx || this.inicio === undefined) return [];
                const dur = 60 / this.tempo, k0 = Math.floor((this.ctx.currentTime - this.inicio) / dur);
                return [0, 1, 2, 3].map(j => {
                    const k = k0 + j;
                    return { t: Math.round((this.inicio + k * dur) * 1000) / 1000, tiempo: ((k % 4) + 4) % 4, compas: Math.floor(k / 4), mudo: false, dur };
                });
            }
            asegurar() {
                if (!this.ctx) {
                    const ctx = this.ctx = new (window.AudioContext || window.webkitAudioContext)({ latencyHint: "playback" });
                    this.maestro = ctx.createGain();
                    this.maestro.gain.value = 0.8;
                    const techo = ctx.createDynamicsCompressor();
                    techo.threshold.value = -10; techo.knee.value = 8; techo.ratio.value = 8;
                    techo.attack.value = 0.003; techo.release.value = 0.2;
                    this.maestro.connect(techo); techo.connect(ctx.destination);
                    this.buses = {};
                    BC.INSTRUMENTOS.forEach(i => { this.buses[i] = ctx.createGain(); this.buses[i].gain.value = PESO_INSTRUMENTO[i]; });
                    this.nuevaSesion();
                }
                if (this.ctx.state === "suspended") this.ctx.resume();
                if (!this.reloj) {
                    try {
                        const codigo = "let id=null;onmessage=function(e){clearInterval(id);if(e.data==='a')id=setInterval(function(){postMessage(0)},25);};";
                        this.reloj = new Worker(URL.createObjectURL(new Blob([codigo], { type: "text/javascript" })));
                        this.reloj.onmessage = () => this.latido();
                    } catch (e) {
                        this.reloj = { postMessage: (m) => { clearInterval(this.intervalo); if (m === "a") this.intervalo = setInterval(() => this.latido(), 25); } };
                    }
                }
            }
            /* Lo que suena pasa por una «sesión»: al parar, se apaga en 80 ms
             * y la siguiente vez se monta otra. Así el crash o el piano que
             * quedaban sonando no se oyen después del stop. */
            nuevaSesion() {
                const ctx = this.ctx;
                if (this.sesion) {
                    const vieja = this.sesion;
                    vieja.gain.setTargetAtTime(0, ctx.currentTime, 0.025);
                    setTimeout(() => { try { vieja.disconnect(); } catch (e) {} }, 400);
                    BC.INSTRUMENTOS.forEach(i => { try { this.buses[i].disconnect(vieja); } catch (e) {} });
                }
                this.sesion = ctx.createGain();
                this.sesion.connect(this.maestro);
                BC.INSTRUMENTOS.forEach(i => this.buses[i].connect(this.sesion));
            }

            /* --- Las muestras --- */
            buffer(url) {
                return fetch(url).then(r => { if (!r.ok) throw new Error(url); return r.arrayBuffer(); })
                    .then(b => this.ctx.decodeAudioData(b));
            }
            juego(nombre, carpeta, notas) {
                if (this.juegos[nombre]) return this.juegos[nombre].promesa;
                const j = this.juegos[nombre] = { notas: [] };
                j.promesa = Promise.all(notas.map(n => this.buffer(`vendor/sonidos/${carpeta}/${n.replace("#", "s")}.mp3`)
                        .then(buffer => ({ midi: notaAMidi(n), buffer })).catch(() => null)))
                    .then(lista => { j.notas = lista.filter(Boolean).sort((a, b) => a.midi - b.midi); });
                return j.promesa;
            }
            cargar() {
                if (this.cargando) return this.cargando;
                const piezas = BC.PIEZAS.map(p => Promise.all([1, 2].map(k => this.buffer(`vendor/sonidos/bateria/${p}${k}.mp3`).catch(() => null)))
                    .then(bs => { this.bateria[p] = bs.filter(Boolean); }));
                this.cargando = Promise.all([
                    this.juego("piano", "piano", PIANO_NOTAS),
                    this.juego("bajo", "bass-electric", MUESTRAS_GUITARRA["bass-electric"]),
                    this.juego("acustica", "guitar-acoustic", MUESTRAS_GUITARRA["guitar-acoustic"]),
                    this.juego("electrica", "guitar-electric", MUESTRAS_GUITARRA["guitar-electric"]),
                    ...piezas
                ]).then(() => { this.listo = true; });
                return this.cargando;
            }

            /* --- Lo que se toca --- */
            poner(datos) {
                if (!this.datos || !this.sonando) { this.datos = datos; this.pendiente = null; return; }
                this.pendiente = { datos, reinicia: datos.clave !== this.datos.clave };
            }
            setTempo(bpm) {
                if (this.sonando && this.ctx && this.inicio !== undefined) {
                    // El punto hasta donde ya está programado no se mueve: se recalcula el inicio.
                    const t = this.inicio + this.cursor * (60 / this.tempo);
                    this.inicio = t - this.cursor * (60 / bpm);
                }
                this.tempo = bpm;
            }
            setMezcla(volumen, mudos) {
                this.volumenGeneral = volumen;
                this.mudos = mudos || {};
                if (!this.ctx) return;
                const t = this.ctx.currentTime;
                this.maestro.gain.setTargetAtTime(volumen, t, 0.03);
                BC.INSTRUMENTOS.forEach(i => this.buses[i].gain.setTargetAtTime(this.mudos[i] ? 0 : PESO_INSTRUMENTO[i], t, 0.03));
            }

            async arrancar() {
                this.asegurar();
                this.setMezcla(this.volumenGeneral ?? 0.8, this.mudos);
                this.sonando = true;
                await this.cargar();
                if (!this.sonando || !this.datos) return;
                if (this.pendiente) { this.datos = this.pendiente.datos; this.pendiente = null; }
                const spp = 60 / this.tempo;
                const t0 = this.ctx.currentTime + 0.12;
                if (this.cuenta) {
                    // La cuenta de entrada: cuatro golpes de aro, el primero más fuerte.
                    for (let k = 0; k < 4; k++) this.golpe("aro", t0 + k * spp, k === 0 ? 0.75 : 0.55);
                    this.inicio = t0 + 4 * spp;
                } else this.inicio = t0;
                this.cursor = 0;
                this.vuelta = 0;
                this.stats = { programados: 0, tarde: 0, peorAtraso: 0 };
                this.reloj.postMessage("a");
                this.latido();
            }
            parar() {
                this.sonando = false;
                if (this.reloj) this.reloj.postMessage("p");
                if (this.ctx) this.nuevaSesion();
                if (this.pendiente) { this.datos = this.pendiente.datos; this.pendiente = null; }
            }

            latido() {
                if (!this.sonando || !this.datos || !this.ctx) return;
                for (let vuelta = 0; vuelta < 400; vuelta++) {
                    const spp = 60 / this.tempo;
                    const hasta = (this.ctx.currentTime + BANDA_ADELANTO - this.inicio) / spp;
                    if (this.cursor >= hasta) break;
                    const total = this.datos.arreglo.pulsos;
                    const finCompas = Math.min(total, Math.floor(this.cursor / 4 + 1e-9) * 4 + 4);
                    const tope = Math.min(hasta, finCompas);
                    this.programarTramo(this.cursor, tope, spp);
                    this.cursor = tope;
                    if (this.cursor >= finCompas - 1e-9) {
                        if (this.cursor >= total - 1e-9) { this.inicio += total * spp; this.cursor = 0; this.vuelta++; }
                        if (this.pendiente) this.aplicarPendiente();
                    }
                }
            }
            aplicarPendiente() {
                const p = this.pendiente;
                this.pendiente = null;
                if (p.reinicia) {
                    // Otra progresión (u otro tono): empieza desde su primer acorde en este compás.
                    this.inicio += this.cursor * (60 / this.tempo);
                    this.cursor = 0;
                    this.vuelta = 0;
                }
                this.datos = p.datos;
                if (this.cursor >= this.datos.arreglo.pulsos) this.cursor = 0;
            }
            programarTramo(a, b, spp) {
                const ev = this.datos.arreglo.eventos;
                for (let k = 0; k < ev.length; k++) {
                    const e = ev[k];
                    if (e.t < a - 1e-9) continue;
                    if (e.t >= b - 1e-9) break;
                    const t = this.inicio + e.t * spp;
                    const atraso = this.ctx.currentTime - t;
                    if (atraso > 0) { this.stats.tarde++; this.stats.peorAtraso = Math.max(this.stats.peorAtraso, atraso); }
                    this.stats.programados++;
                    this.tocar(e, Math.max(t, this.ctx.currentTime), spp);
                }
            }

            golpe(pieza, t, fuerza) {
                const tomas = this.bateria[pieza];
                if (!tomas || !tomas.length) return;
                const k = this.turno[pieza] = ((this.turno[pieza] || 0) + 1) % tomas.length;
                const s = this.ctx.createBufferSource();
                s.buffer = tomas[k];
                const g = this.ctx.createGain();
                g.gain.value = fuerza * (PESO_PIEZA[pieza] || 0.4);
                s.connect(g); g.connect(this.buses.bateria);
                s.start(t);
            }
            nota(juego, bus, midi, t, durS, volumen, soltar) {
                const j = this.juegos[juego];
                if (!j || !j.notas.length) return;
                const base = j.notas.reduce((m, x) => Math.abs(x.midi - midi) < Math.abs(m.midi - midi) ? x : m);
                const s = this.ctx.createBufferSource();
                s.buffer = base.buffer;
                s.playbackRate.value = Math.pow(2, (midi - base.midi) / 12);
                const g = this.ctx.createGain();
                g.gain.setValueAtTime(volumen, t);
                g.gain.setTargetAtTime(0, t + Math.max(0.04, durS), soltar);
                s.connect(g); g.connect(bus);
                s.start(t);
                s.stop(t + Math.max(0.04, durS) + soltar * 8);
            }
            tocar(e, t, spp) {
                if (e.inst === "bateria") { this.golpe(e.pieza, t, e.fuerza); return; }
                const durS = e.dur * spp;
                const bus = this.buses[e.inst];
                if (e.inst === "bajo") { this.nota("bajo", bus, e.midis[0], t, durS * 0.95, 0.9 * e.fuerza, SOLTAR.bajo); return; }
                const n = e.midis.length;
                if (e.inst === "piano") {
                    const v = 0.55 * e.fuerza / Math.sqrt(n);
                    e.midis.forEach(m => this.nota("piano", bus, m, t + Math.random() * 0.006, durS, v, SOLTAR.piano));
                    return;
                }
                // La guitarra: la púa pasa por las cuerdas, de abajo arriba o al revés.
                const juego = this.datos.est.jazz ? "electrica" : "acustica";
                const v = 0.5 * e.fuerza / Math.sqrt(n);
                const orden = e.dir === "u" ? e.midis.slice().reverse() : e.midis;
                const paso = e.dir === "u" ? 0.008 : 0.011;
                orden.forEach((m, k) => this.nota(juego, bus, m, t + k * paso, durS - k * paso, v, SOLTAR.guitarra));
            }

            /* La escala de la ayuda, de grave a agudo y vuelta a la raíz, en el
             * piano. Suena por su bus, encima de la banda si está tocando. */
            async oirEscala(pcs, raiz) {
                this.asegurar();
                this.setMezcla(this.volumenGeneral ?? 0.8, {});
                await this.juego("piano", "piano", PIANO_NOTAS);
                const base = 60 + ((raiz % 12) + 12) % 12 - (raiz % 12 > 6 ? 12 : 0);
                const orden = pcs.map(pc => base + ((pc - raiz) % 12 + 12) % 12).sort((x, y) => x - y);
                orden.push(base + 12);
                const t0 = this.ctx.currentTime + 0.05, paso = 0.26;
                orden.forEach((m, k) => this.nota("piano", this.oido || (this.oido = this.crearOido()), m, t0 + k * paso, paso * 0.95, 0.42, 0.12));
            }
            crearOido() {
                const g = this.ctx.createGain();
                g.gain.value = 0.9;
                g.connect(this.maestro);
                return g;
            }

            /* Dónde va la banda, para pintar: el pulso dentro de la vuelta
             * (negativo durante la cuenta), la vuelta y el acorde. */
            ahora() {
                if (!this.sonando || !this.ctx || this.inicio === undefined || !this.datos) return null;
                const lat = this.ctx.outputLatency || this.ctx.baseLatency || 0;
                const total = this.datos.arreglo.pulsos;
                let pulso = (this.ctx.currentTime - lat - this.inicio) / (60 / this.tempo);
                let vuelta = this.vuelta;
                if (pulso < 0 && vuelta > 0) { pulso += total; vuelta--; }
                if (pulso < 0) return { cuenta: Math.min(4, Math.ceil(-pulso)), pulso: -1, vuelta: 0, acorde: -1 };
                pulso = Math.min(pulso, total - 1e-6);
                return { cuenta: 0, pulso, vuelta, acorde: BC.acordeEn(this.datos.acordes, pulso) };
            }
        }

        /* --- EL ESTADO ------------------------------------------------------------- */
        function useBanda() {
            const motorRef = useRef(null);
            if (!motorRef.current) {
                motorRef.current = new MotorBanda();
                window.__kharoBanda = motorRef.current;
                // 0.24: la interfaz late con ella (data-pulso="banda").
                if (window.KharoPulso) window.KharoPulso.registrar("banda", motorRef.current);
            }
            const motor = motorRef.current;
            const [config, setConfigCrudo] = useState(cargarBanda);
            const [sonando, setSonando] = useState(false);
            const [cargando, setCargando] = useState(false);

            const setConfig = (cambio) => setConfigCrudo(prev => {
                const sig = typeof cambio === "function" ? cambio(prev) : { ...prev, ...cambio };
                guardarBanda(sig);
                return sig;
            });

            const figurasClave = JSON.stringify(config.figuras);
            const datos = React.useMemo(() => armarBanda(config),
                [config.progresion, config.tono, config.cadaAcorde, config.estilo, config.swing, config.formacion, figurasClave, config.intensidad]);
            motor.cuenta = config.cuenta;
            useEffect(() => { motor.poner(datos); }, [datos]);
            useEffect(() => { motor.setTempo(config.tempo); }, [config.tempo]);
            const mudosClave = JSON.stringify(config.mudos);
            useEffect(() => { motor.setMezcla(config.volumen, config.mudos); }, [config.volumen, mudosClave]);
            useEffect(() => () => motor.parar(), []);

            const arrancar = async () => {
                setSonando(true);
                if (!motor.listo) setCargando(true);
                await motor.arrancar();
                setCargando(false);
            };
            const parar = () => { motor.parar(); setSonando(false); setCargando(false); };
            const alternar = () => (motor.sonando ? parar() : arrancar());
            const desdeElPrincipio = () => { motor.parar(); arrancar(); };

            /* Elegir una formación borra lo hecho a mano; tocar una figura o un
             * mudo a mano pasa a «A mano» conservando quién sonaba. */
            const ponerFormacion = (id) => setConfig({ formacion: id, figuras: {}, mudos: {} });
            const aMano = (prev) => {
                if (prev.formacion === "mano") return prev;
                const f = BC.FORMACIONES.find(x => x.id === prev.formacion) || BC.FORMACIONES[0];
                const mudos = {};
                BC.INSTRUMENTOS.forEach(i => { if (f.suenan && !f.suenan.includes(i)) mudos[i] = true; });
                const est = BC.estilo(prev.estilo);
                return { ...prev, formacion: "mano", mudos, figuras: { ...est.figuras, ...(f.figuras || {}) } };
            };
            const ponerFigura = (inst, id) => setConfig(prev => { const p = aMano(prev); return { ...p, figuras: { ...p.figuras, [inst]: id } }; });
            const alternarMudo = (inst) => setConfig(prev => {
                if (prev.formacion !== "mano") return { ...prev, mudos: { ...prev.mudos, [inst]: !prev.mudos[inst] } };
                return { ...prev, mudos: { ...prev.mudos, [inst]: !prev.mudos[inst] } };
            });
            // Un estilo trae su tempo y su swing.
            const ponerEstilo = (id) => setConfig(prev => ({ ...prev, estilo: id, tempo: BC.estilo(id).tempo, swing: null }));

            return { config, setConfig, sonando, cargando, arrancar, parar, alternar, desdeElPrincipio,
                     ponerFormacion, ponerFigura, alternarMudo, ponerEstilo, ...datos, motor };
        }

        // «en Do», «en La menor», «en Re dórico»: cómo se dice el tono de una progresión.
        const MODO_ES = { mayor: "", menor: " menor", dorico: " dórico", frigio: " frigio", lidio: " lidio", mixolidio: " mixolidio" };
        function tonoDeBanda(tono, modo) {
            return BC.nombreNotaEs(tono, BC.conBemoles(tono, modo)) + (MODO_ES[modo] || "");
        }
        const NOTAS_BANDA = ["C", "C♯", "D", "E♭", "E", "F", "F♯", "G", "A♭", "A", "B♭", "B"];

        // Qué acordes caben en cada línea del atril.
        function lineasDelAtril(acordes, porLinea = 16) {
            const lineas = [];
            let actual = [], llenos = 0;
            acordes.forEach((a, i) => {
                if (actual.length && llenos + a.pulsos > porLinea) { lineas.push(actual); actual = []; llenos = 0; }
                actual.push(i);
                llenos += a.pulsos;
            });
            if (actual.length) lineas.push(actual);
            return lineas;
        }
        const duracionAcorde = (p) => p % 4 === 0 ? `${p / 4} ${p === 4 ? "cp" : "cps"}` : `${p} p`;
        const mod12b = (n) => ((n % 12) + 12) % 12;

        // Verdadero mientras la pantalla cumple la consulta (y se actualiza al girar).
        function useConsulta(consulta) {
            const [si, setSi] = useState(() => window.matchMedia(consulta).matches);
            useEffect(() => {
                const m = window.matchMedia(consulta);
                const cambio = () => setSi(m.matches);
                m.addEventListener ? m.addEventListener("change", cambio) : m.addListener(cambio);
                cambio();
                return () => { m.removeEventListener ? m.removeEventListener("change", cambio) : m.removeListener(cambio); };
            }, [consulta]);
            return si;
        }

        /* Una ficha de nota: el MISMO punto que dibuja DiagramaKharo para ese
         * grado (color del grado y color de texto del estilo vivo). El grado se
         * cuenta desde la raíz de la escala, como en Escalas. */
        function FichaGrado({ pc, raizEscala, etiquetas }) {
            const est = useDiagramStyle();
            const grado = INTERVAL_DEGREES[mod12b(pc - raizEscala)];
            return (
                <span class="banda-ficha" style={{ backgroundColor: colorDeGrado(est, grado), color: est.dotTextColor }} title={`${NOTE_NAMES[mod12b(pc)]} · ${grado}`}>
                    {etiquetas === "degree" ? grado : NOTE_NAMES[mod12b(pc)]}
                </span>
            );
        }

        /* --- EL ATRIL (0.24) ------------------------------------------------------------
         * Llena la mesa. Cada acorde es un bloque tan ancho como dura (16 pulsos
         * por línea; 8 en el teléfono de pie) y del color de su grado en el tono,
         * los mismos del mástil. El que suena pasa a lima: es el único lima. */
        function AtrilBanda({ acordes, tono, pos, tempo, onAcorde, guias, camino, etiquetas, elegido }) {
            const est = useDiagramStyle();
            const estrecho = useConsulta("(max-width: 767px), (max-width: 1099px) and (min-height: 521px)");
            // Con acordes de un solo pulso, la línea lleva la mitad: si no, no cabe el nombre.
            const porLinea = (estrecho ? 8 : 16) / (acordes.some(a => a.pulsos < 2) ? 2 : 1);
            const letras = Math.max(3, ...acordes.map(a => a.simbolo.length));
            const lineas = lineasDelAtril(acordes, porLinea);
            const ahora = pos && pos.acorde >= 0 ? pos.acorde : -1;
            const pulso = pos && pos.pulso >= 0 ? Math.floor(pos.pulso + 1e-6) : -1;
            const unaParaTodo = guias && (camino === "simple" || camino === "pentatonica");
            // Si no cabe entero, sigue al acorde que suena; pero solo si el anterior se veía:
            // quien se ha ido a mirar otra cosa no vuelve de un tirón.
            const caja = useRef(null), anterior = useRef(-1);
            useEffect(() => {
                const de = (i) => caja.current.querySelector(`[data-acorde="${i}"]`);
                const antes = de(anterior.current), ya = de(ahora);
                anterior.current = ahora;
                if (!ya) return;
                const mesa = caja.current.closest(".banda-mesa").getBoundingClientRect();
                const r = (antes || ya).getBoundingClientRect(), c = caja.current.getBoundingClientRect();
                if (antes && (r.bottom < Math.max(mesa.top, c.top) || r.top > Math.min(mesa.bottom, c.bottom))) return;
                ya.scrollIntoView({ block: "nearest", behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
            }, [ahora]);
            return (
                <div ref={caja} class={`banda-atril${guias ? " banda-atril--ayuda" : ""}`} role="list" aria-label="La progresión" style={{ "--pulso": `${60 / tempo}s`, "--letras": letras }}>
                    {lineas.map((linea, li) => {
                        const columnas = Math.max(porLinea, linea.reduce((s, i) => s + acordes[i].pulsos, 0));
                        return (
                            <div key={li} class="banda-linea" style={{ gridTemplateColumns: `repeat(${columnas}, minmax(0, 1fr))` }}>
                                {linea.map(i => {
                                    const a = acordes[i], g = guias && guias[i], suena = i === ahora;
                                    const van = suena ? pulso - a.desde : -1;       // el pulso de dentro del acorde
                                    const viene = ahora >= 0 && !suena && i === (ahora + 1) % acordes.length
                                        && pulso - acordes[ahora].desde === acordes[ahora].pulsos - 1;
                                    const color = colorDeGrado(est, INTERVAL_DEGREES[mod12b(a.raiz - tono)]);
                                    return (
                                        <button type="button" key={i} role="listitem" data-acorde={i}
                                                class={`banda-acorde${suena ? " banda-acorde--suena" : ""}${viene ? " banda-acorde--viene" : ""}${elegido === i ? " banda-acorde--elegido" : ""}`}
                                                style={{ gridColumn: `span ${a.pulsos}`, "--c": color, "--ci": window.OidoKharo ? window.OidoKharo.tintaPara(color) : "var(--tinta)", "--k": i }}
                                                onClick={(e) => onAcorde(i, e.currentTarget)}
                                                aria-current={suena ? "true" : undefined}
                                                aria-label={`${a.simbolo}, ${a.grado}, ${duracionAcorde(a.pulsos)}${suena ? ", suena ahora" : ""}${g ? `. ${g.nombre}, apunta a ${NOTE_NAMES[g.apunta]}` : ""}. Toca para ver por qué.`}>
                                            <span class="banda-acorde__arriba" aria-hidden="true">
                                                <span class="banda-pulsos">{Array.from({ length: a.pulsos }, (_, k) => <i key={k} class={k < van ? "ya" : k === van ? "ya es" : ""} />)}</span>
                                                <small>{a.grado}</small>
                                            </span>
                                            <b key={a.simbolo}>{a.simbolo}</b>
                                            {g && (
                                                <span class="banda-apunta" aria-hidden="true">
                                                    {!unaParaTodo && <span class="banda-apunta__esc">{camino === "notas" ? "arpegio" : g.nombre}</span>}
                                                    <span class="banda-apunta__rot">apunta</span>
                                                    <FichaGrado pc={g.apunta} raizEscala={g.escala.raiz} etiquetas={etiquetas} />
                                                    {g.color !== null && (
                                                        <React.Fragment>
                                                            <span class="banda-apunta__rot">color</span>
                                                            <FichaGrado pc={g.color} raizEscala={g.escala.raiz} etiquetas={etiquetas} />
                                                        </React.Fragment>
                                                    )}
                                                </span>
                                            )}
                                            {suena && <span class="banda-avance" key={pos.vuelta} style={{ transform: `scaleX(${(van + 1) / a.pulsos})` }} aria-hidden="true" />}
                                        </button>
                                    );
                                })}
                            </div>
                        );
                    })}
                </div>
            );
        }

        /* --- LOS MÚSICOS (0.24) -----------------------------------------------------------
         * Un carril por instrumento con lo que toca de verdad en el compás de
         * ahora (los eventos del arreglo): cada golpe en su sitio, tan ancho como
         * dura y tan alto como de fuerte. Tocar el nombre lo calla o lo trae.
         * La raya y los golpes que suenan se mueven a mano, cuadro a cuadro: no
         * pasan por React. */
        function MusicosBanda({ b, compas, onAlternar }) {
            const caja = useRef(null);
            const desde = compas * 4;
            useEffect(() => {
                if (!b.sonando) return;
                let id;
                const raya = caja.current.querySelector(".banda-raya");
                const mirar = () => {
                    const a = b.motor.ahora();
                    if (a && a.pulso >= 0) {
                        const p = a.pulso % 4;
                        raya.style.left = `${p * 25}%`;
                        raya.style.opacity = 1;
                        caja.current.querySelectorAll(".banda-golpe").forEach(g => g.classList.toggle("on", p >= +g.dataset.t && p < +g.dataset.f));
                    }
                    id = requestAnimationFrame(mirar);
                };
                mirar();
                return () => {
                    cancelAnimationFrame(id);
                    raya.style.opacity = 0;
                    if (caja.current) caja.current.querySelectorAll(".on").forEach(g => g.classList.remove("on"));
                };
            }, [b.sonando]);
            return (
                <section class="banda-musicos" ref={caja} aria-label="Quién toca">
                    {BC.INSTRUMENTOS.map((inst, n) => {
                        const suena = b.suenan.includes(inst) && !b.config.mudos[inst];
                        const nombre = NOMBRE_INSTRUMENTO[inst];
                        const golpes = suena ? b.arreglo.eventos.filter(e => e.inst === inst && e.t >= desde - 1e-6 && e.t < desde + 4 - 1e-6) : [];
                        // La batería toca varias piezas a la vez: se ve la más fuerte de cada momento.
                        const unicos = inst !== "bateria" ? golpes : golpes.filter((e, i) => !golpes.some((o, j) => j !== i && Math.abs(o.t - e.t) < 1e-3 && (o.fuerza > e.fuerza || (o.fuerza === e.fuerza && j < i))));
                        return (
                            <React.Fragment key={inst}>
                                <button type="button" class="banda-musico" aria-pressed={suena} onClick={() => onAlternar(inst)}
                                        title={suena ? "Suena · tócalo para callarlo" : "Callado · tócalo para que suene"} aria-label={`${nombre}: ${suena ? "suena" : "callado"}`}>
                                    <span class="ks-led" aria-hidden="true" />
                                    <b>{nombre.toLowerCase()}</b>
                                    <small>{suena ? BC.nombreFigura(inst, b.figuras[inst], b.config.estilo).toLowerCase() : "callado"}</small>
                                </button>
                                <span class="banda-carril" key={`${b.figuras[inst]}-${suena}`} style={{ "--k": n }} aria-hidden="true">
                                    {unicos.map((e, k) => {
                                        const dentro = e.t - desde, ancho = Math.max(.09, Math.min(inst === "bateria" ? .12 : e.dur * .92, 4 - dentro));
                                        return <i key={k} class="banda-golpe" data-t={dentro.toFixed(3)} data-f={(dentro + Math.max(.14, ancho)).toFixed(3)}
                                                  style={{ left: `${dentro * 25}%`, width: `${ancho * 25}%`, height: `${Math.round(30 + 70 * Math.min(1, e.fuerza))}%`, "--g": k }} />;
                                    })}
                                </span>
                            </React.Fragment>
                        );
                    })}
                    <span class="banda-raya-caja" aria-hidden="true"><i class="banda-raya" /></span>
                </section>
            );
        }

        /* --- EL DIAGRAMA: el mismo DiagramaKharo de Escalas ----------------------------
         * La misma escena que arma el Taller en Escalas (mapa «escala», grados
         * contados desde la raíz de la escala, al aire solo si se ve el traste 1),
         * en horizontal. Las notas que no son del acorde de ahora van atenuadas
         * con OPACIDAD_FUERA_DE_TRIADA, el recurso que el Taller ya usa para
         * resaltar una tríada. En «Notas del acorde», mapa «arpegio». */
        function escenaDeEscalaBanda({ guia, tipo, afinacion, bases, inicio, cuantos, etiquetas, acordePcs }) {
            const numStrings = bases.length;
            const raizE = guia.escala.raiz;
            const punto = (pc) => {
                const grado = INTERVAL_DEGREES[mod12b(pc - raizE)];
                return {
                    etiqueta: etiquetas === "degree" ? grado : NOTE_NAMES[mod12b(pc)],
                    grado,
                    opacidad: acordePcs.includes(mod12b(pc)) ? 1 : OPACIDAD_FUERA_DE_TRIADA
                };
            };
            const notas = [];
            for (let s = 0; s < numStrings; s++) {
                for (let f = 1; f <= cuantos; f++) {
                    const pc = mod12b(bases[s] + inicio + f - 1);
                    if (guia.notas.includes(pc)) notas.push({ s, f, ...punto(pc) });
                }
            }
            const alAire = Array.from({ length: numStrings }, (_, s) => {
                const pc = mod12b(bases[s]);
                return inicio === 1 && guia.notas.includes(pc) ? { s, nota: punto(pc) } : { s, marca: "none" };
            });
            return {
                v: 1, titulo: "",
                numStrings, numFrets: cuantos, startingFret: inicio,
                afinacion: afinacion.slice(0, numStrings),
                numerosTraste: "left",
                orientacion: "horizontal",
                alAire, envolventes: null,
                mapa: { tipo, notas },
                recorrido: null, acorde: null
            };
        }
        // La ventana de partida: la tónica en la cuerda más grave, un traste antes.
        function ventanaInicial(bases, tono, cuantos, maxTraste) {
            const f = mod12b(tono - bases[0]);
            const traste = f < 2 ? f + 12 : f;
            return Math.max(1, Math.min(maxTraste - cuantos + 1, traste - 1));
        }
        const MAX_TRASTE_BANDA = 15;

        function DiagramaBanda({ guia, camino, acorde, taller, inicio, cuantos }) {
            const escena = escenaDeEscalaBanda({
                guia, tipo: camino === "notas" ? "arpegio" : "escala",
                afinacion: taller.afinacion, bases: taller.bases, inicio, cuantos,
                etiquetas: taller.etiquetas, acordePcs: guia.acorde
            });
            return (
                <div class="banda-diagrama" aria-label={`${guia.nombre} sobre ${acorde.simbolo}, trastes ${inicio} a ${inicio + cuantos - 1}`}>
                    <DiagramaKharo escena={escena} />
                </div>
            );
        }

        const PRESET_ARPEGIO = { "": "major", "5": "major", "6": "major", "69": "maj7", "m": "minor", "m6": "minor", "7": "dom7", "9": "dom7", "7b9": "dom7", "7sus4": "dom7",
                                 "maj7": "maj7", "maj9": "maj7", "m7": "min7", "m9": "min7", "m7b5": "m7b5", "dim7": "dim7", "sus4": "major" };

        /* «¿Cómo improviso?»: ocupa el sitio de los músicos. El camino, el
         * diagrama del acorde de ahora y su línea. */
        function AyudaBanda({ ayuda, camino, onCamino, idx, acordes, taller, sonando, onEntender }) {
            const g = ayuda.porCamino[camino][idx];
            const a = acordes[idx];
            const cuantos = useConsulta("(max-width: 767px)") ? 6 : 10;      // en ancho sobra sitio: más mástil
            const maxT = Math.min(MAX_TRASTE_BANDA, taller.maxTraste || MAX_TRASTE_BANDA);
            const [inicio, setInicio] = useState(() => ventanaInicial(taller.bases, ayuda.tono, cuantos, maxT));
            useEffect(() => { setInicio(ventanaInicial(taller.bases, ayuda.tono, cuantos, maxT)); }, [ayuda.tono, taller.bases.join(",")]);
            return (
                <section class="banda-ayuda" aria-label="Cómo improvisar sobre esta progresión">
                    <div class="banda-ayuda__mastil">
                        <DiagramaBanda guia={g} camino={camino} acorde={a} taller={taller} inicio={inicio} cuantos={cuantos} />
                        <VentanaMastil instrumento={taller.instrumento} inicio={inicio} cuantos={cuantos} orientacion="horizontal" className="flex"
                                       onCambiar={(ini) => setInicio(Math.max(1, Math.min(maxT - cuantos + 1, ini)))} />
                    </div>
                    <div class="banda-ayuda__texto">
                        <KsSegmentado etiqueta="Cómo quieres improvisar" valor={camino} onCambio={onCamino}
                                      opciones={ayuda.caminos.map(cm => ({ id: cm.id, label: cm.id === "notas" ? "arpegio" : cm.nombre.toLowerCase(), ayuda: `${cm.nombre} · ${cm.nivelNombre}` }))} />
                        <p class="banda-ayuda__linea" aria-live="polite" key={`${idx}-${camino}`}>
                            <b class="ks-titulo">{sonando ? "" : "Empieza en "}{a.simbolo}</b>
                            {g.linea}
                        </p>
                        <p class="banda-ayuda__nota">Atenuadas: las notas de la escala que no son del acorde.</p>
                        <KsBoton tam="compacto" onClick={() => onEntender(idx)}>entender más</KsBoton>
                    </div>
                </section>
            );
        }

        /* El globo de un acorde: el porqué en dos líneas, Oír, Ver en el mástil
         * y Entender más (el ensayo a fondo, desde este acorde). */
        function GloboBanda({ x, y, a, g, camino, onOir, onVer, onEntender, onCerrar, hoja }) {
            const caja = useRef(null);
            useEffect(() => {
                const fuera = (e) => { if (caja.current && !caja.current.contains(e.target) && !(e.target.closest && e.target.closest(".banda-acorde"))) onCerrar(); };
                const esc = (e) => { if (e.key === "Escape") onCerrar(); };
                document.addEventListener("pointerdown", fuera);
                document.addEventListener("keydown", esc);
                return () => { document.removeEventListener("pointerdown", fuera); document.removeEventListener("keydown", esc); };
            }, [onCerrar]);
            const titulo = camino === "notas" ? `Arpegio de ${a.simbolo}` : g.nombre.charAt(0).toUpperCase() + g.nombre.slice(1);
            return (
                <div ref={caja} class={`banda-globo${hoja ? " banda-globo--hoja" : ""}`} role="dialog" aria-label={`${a.simbolo}: ${titulo}`}
                     style={hoja ? undefined : { left: x + "px", top: y + "px" }}>
                    <div class="banda-globo__cabeza">
                        <h4 class="ks-titulo">{a.simbolo}</h4>
                        <span>{titulo}</span>
                        <KsIconoBoton etiqueta="Cerrar" onClick={onCerrar}><Icono nombre="cerrar" tam={18} /></KsIconoBoton>
                    </div>
                    <p>{g.porque}</p>
                    <div class="banda-globo__botones">
                        <KsBoton tam="compacto" onClick={onOir}>oír</KsBoton>
                        <KsBoton tam="compacto" onClick={onVer}>ver en el mástil</KsBoton>
                        <KsBoton tam="compacto" variante="fantasma" onClick={onEntender}>entender más</KsBoton>
                    </div>
                </div>
            );
        }

        /* --- ENTENDER MÁS: el ensayo -----------------------------------------------------
         * Lo escribe TeoriaKharo.ensayo() con la biblioteca de teoría. Va en el
         * Dialogo del sistema (foco atrapado, Esc, el foco vuelve al cerrar). */
        const CATEGORIA_NOTA = {
            acorde: "nota del acorde",
            tension: "tensión",
            alterada: "tensión alterada",
            evitar: "con cuidado",
            fuera: "fuera"
        };
        function EnsayoBanda({ ensayo, ayuda, camino, acordes, taller, desde, onCerrar }) {
            const cuerpo = useRef(null);
            useEffect(() => {
                if (desde === null || desde === undefined || !cuerpo.current) return;
                const el = cuerpo.current.querySelector(`[data-acorde="${desde}"]`);
                if (el) setTimeout(() => el.scrollIntoView({ block: "start" }), 60);
            }, []);
            const ir = (id) => {
                const el = cuerpo.current && cuerpo.current.querySelector(`[data-seccion="${id}"]`);
                if (el) el.scrollIntoView({ behavior: "smooth", block: "start" });
            };
            const cuantos = 6;
            const maxT = Math.min(MAX_TRASTE_BANDA, taller.maxTraste || MAX_TRASTE_BANDA);
            const inicio = ventanaInicial(taller.bases, ayuda.tono, cuantos, maxT);
            return (
                <Dialogo titulo={ensayo.titulo} descripcion={ensayo.subtitulo} ancho="760px" onCerrar={onCerrar}
                         acciones={<KsBoton onClick={onCerrar}>volver a tocar</KsBoton>}>
                    <div class="banda-ensayo" ref={cuerpo}>
                        <nav class="banda-ensayo__indice" aria-label="Partes del ensayo">
                            {ensayo.secciones.map((s, i) => (
                                <KsBoton key={s.id} variante="fantasma" tam="compacto" onClick={() => ir(s.id)}><b>{i + 1}</b> {s.titulo}</KsBoton>
                            ))}
                        </nav>
                        {ensayo.secciones.map((s, i) => (
                            <section key={s.id} data-seccion={s.id}>
                                <h3 class="ks-titulo">{i + 1} · {s.titulo}</h3>
                                {s.bloques.map((b, k) => {
                                    if (b.tipo === "p") return <p key={k}>{b.texto}</p>;
                                    if (b.tipo === "termino") return <p key={k}><b>{b.termino}.</b> {b.texto}</p>;
                                    if (b.tipo === "acorde") {
                                        const a = acordes[b.idx];
                                        const g = ayuda.porCamino[camino][b.idx];
                                        return (
                                            <div key={k} class="banda-ensayo__acorde" data-acorde={b.idx}>
                                                <h4><b class="ks-titulo">{a.simbolo}</b> <span>{b.escala}</span></h4>
                                                {b.intro && <p>{b.intro}</p>}
                                                <DiagramaBanda guia={g} camino={camino} acorde={a} taller={taller} inicio={inicio} cuantos={cuantos} />
                                                <table>
                                                    <thead><tr><th>nota</th><th>sobre {a.simbolo}</th><th>qué hace</th><th>por qué</th></tr></thead>
                                                    <tbody>
                                                        {b.filas.map(f => (
                                                            <tr key={f.pc}>
                                                                <td><FichaGrado pc={f.pc} raizEscala={g.escala.raiz} etiquetas="note" /></td>
                                                                <td><b>{f.intervalo}</b></td>
                                                                <td>{CATEGORIA_NOTA[f.categoria]}</td>
                                                                <td>{f.porque}</td>
                                                            </tr>
                                                        ))}
                                                    </tbody>
                                                </table>
                                            </div>
                                        );
                                    }
                                    return null;
                                })}
                            </section>
                        ))}
                    </div>
                </Dialogo>
            );
        }

        /* --- LA SECCIÓN ---------------------------------------------------------------- */
        const NOMBRE_INSTRUMENTO = { bateria: "Batería", bajo: "Bajo", piano: "Piano", guitarra: "Guitarra" };

        function Banda({ b, taller, onVerEnMastil }) {
            const { config: c, setConfig, prog, est, form, acordes } = b;
            const [hoja, setHoja] = useState(false);
            const [pos, setPos] = useState(null);
            const [menu, setMenu] = useState(null);       // { x, y, titulo, opciones }
            const [globo, setGlobo] = useState(null);     // { i, x, y }
            const [ensayoDesde, setEnsayoDesde] = useState(undefined);   // undefined = cerrado
            const mesaRef = useRef(null);
            // En el teléfono el globo sube como hoja y va al <body> (dentro del
            // Taller hay un contenedor de tamaño que rompería `position: fixed`).
            const globoEnHoja = useConsulta("(max-width: 767px), (orientation: landscape) and (max-height: 500px)");

            useEffect(() => {
                if (!b.sonando) { setPos(null); return; }
                let id, ultima = "";
                const mirar = () => {
                    const a = b.motor.ahora();
                    const clave = a ? `${a.cuenta}|${Math.floor(a.pulso + 1e-6)}|${a.vuelta}|${a.acorde}` : "";
                    if (clave !== ultima) { ultima = clave; setPos(a); }
                    id = requestAnimationFrame(mirar);
                };
                id = requestAnimationFrame(mirar);
                return () => cancelAnimationFrame(id);
            }, [b.sonando]);

            const vivo = useRef(null);
            vivo.current = { b, menu, ensayoAbierto: ensayoDesde !== undefined };
            useEffect(() => {
                const alPulsar = (e) => {
                    const foco = document.activeElement;
                    if (foco && (foco.tagName === "INPUT" || foco.tagName === "TEXTAREA" || foco.tagName === "SELECT" || foco.isContentEditable)) return;
                    if (e.ctrlKey || e.metaKey || e.altKey) return;
                    if (vivo.current.menu || vivo.current.ensayoAbierto) return;
                    if (e.key === " " && !(foco && foco.closest && foco.closest(".banda-globo"))) { e.preventDefault(); vivo.current.b.alternar(); }
                    else if (e.key === "Escape") setHoja(false);
                };
                window.addEventListener("keydown", alPulsar);
                return () => window.removeEventListener("keydown", alPulsar);
            }, []);

            const ayuda = React.useMemo(() => BC.caminos(acordes, c.tono, prog), [acordes, c.tono, prog]);
            const camino = ayuda.porCamino[c.camino] ? c.camino : "simple";
            const guias = c.ayuda ? ayuda.porCamino[camino] : null;
            const idxAyuda = pos && pos.acorde >= 0 ? pos.acorde : (globo ? globo.i : 0);
            const ensayo = React.useMemo(() => ensayoDesde === undefined || !window.TeoriaKharo ? null
                : window.TeoriaKharo.ensayo({ prog, acordes, tono: c.tono, camino, guias: ayuda.porCamino[camino], caminos: ayuda.caminos, bemoles: ayuda.bemoles }),
                [ensayoDesde === undefined, prog, acordes, c.tono, camino]);

            const idsProg = BC.PROGRESIONES.map(p => p.id);
            const idsEst = BC.ESTILOS.map(e => e.id);
            const idsForm = BC.FORMACIONES.map(f => f.id).filter(x => x !== "mano");
            const familia = (BC.FAMILIAS.find(f => f.id === prog.familia) || {}).nombre || "";
            const conSwing = est.swing > 0.5;
            const swingAhora = c.swing === null || c.swing === undefined ? est.swing : c.swing;

            /* Clic derecho en una pantalla: todas las opciones, con el menú
             * compartido de la app (MenuContextualAccesible, con grupos). */
            const abrirMenu = (titulo, opciones) => (r) => setMenu({ x: r.left, y: r.bottom + 4, titulo, opciones });
            const menuProgresion = abrirMenu("Progresión", BC.FAMILIAS.flatMap(f => BC.PROGRESIONES.filter(p => p.familia === f.id).map(p => ({
                key: p.id, grupo: f.nombre, label: p.nombre, activo: p.id === c.progresion,
                sub: BC.resolver(p, c.tono).map(a => a.simbolo).filter((s, i, l) => l.indexOf(s) === i).slice(0, 4).join(" · "),
                hacer: () => setConfig({ progresion: p.id })
            }))));
            const menuEstilo = abrirMenu("Estilo", BC.ESTILOS.map(e => ({ key: e.id, label: e.nombre, sub: `${e.tempo} bpm`, activo: e.id === c.estilo, hacer: () => b.ponerEstilo(e.id) })));
            const menuFormacion = abrirMenu("Formación", BC.FORMACIONES.filter(f => f.id !== "mano").map(f => ({ key: f.id, label: f.nombre, sub: f.sub, activo: f.id === c.formacion, hacer: () => b.ponerFormacion(f.id) })));
            const menuFigura = (inst) => abrirMenu(`Figura · ${NOMBRE_INSTRUMENTO[inst]}`, BC.FIGURAS[inst].map(f => ({
                key: f.id, label: BC.nombreFigura(inst, f.id, c.estilo), activo: f.id === b.figuras[inst], hacer: () => b.ponerFigura(inst, f.id)
            })));

            const compasAhora = pos && pos.pulso >= 0 ? Math.floor(pos.pulso / 4) : 0;
            const quedan = pos && pos.acorde >= 0 ? (() => {
                const a = acordes[pos.acorde];
                return Math.max(1, Math.ceil(a.desde + a.pulsos - pos.pulso - 1e-6));
            })() : null;
            const sig = pos && pos.acorde >= 0 ? acordes[(pos.acorde + 1) % acordes.length] : null;

            const tocarAcorde = (i, nodo) => {
                if (globo && globo.i === i) { setGlobo(null); return; }
                const m = mesaRef.current.getBoundingClientRect(), r = nodo.getBoundingClientRect();
                const ancho = Math.min(380, m.width - 24), alto = 230;
                const x = Math.max(12, Math.min(r.left - m.left, m.width - ancho - 12));
                setGlobo({ i, x, y: Math.max(8, Math.min(r.bottom - m.top + 2, m.height - alto)) });
            };
            const guiaGlobo = globo ? ayuda.porCamino[camino][globo.i] : null;
            const verEnMastil = (i) => {
                const g = ayuda.porCamino[camino][i], a = acordes[i];
                if (camino === "notas" || !g.escala.presetId || g.escala.presetId === "diminished") onVerEnMastil({ tipo: "arpegio", raiz: a.raiz, presetId: PRESET_ARPEGIO[a.calidad] || "major", nombre: `Arpegio de ${a.simbolo}` });
                else onVerEnMastil({ tipo: "escala", raiz: g.escala.raiz, presetId: g.escala.presetId, nombre: g.nombre });
            };
            const entender = (i) => { setGlobo(null); setEnsayoDesde(i === undefined ? null : i); };

            /* Callar o traer un instrumento. Si la formación no lo lleva, entra y
             * la formación pasa a «a mano» con los demás como estaban. */
            const alternarInstrumento = (inst) => {
                if (b.suenan.includes(inst)) { b.alternarMudo(inst); return; }
                setConfig(prev => {
                    const f = BC.FORMACIONES.find(x => x.id === prev.formacion) || BC.FORMACIONES[0];
                    const mudos = {};
                    BC.INSTRUMENTOS.forEach(i => { if (f.suenan && !f.suenan.includes(i) && i !== inst) mudos[i] = true; });
                    return { ...prev, formacion: "mano", mudos, figuras: { ...BC.estilo(prev.estilo).figuras, ...(f.figuras || {}) } };
                });
            };

            const antesTempo = useRef(c.tempo);
            const sentido = c.tempo < antesTempo.current ? -1 : 1;
            useEffect(() => { antesTempo.current = c.tempo; }, [c.tempo]);
            const ponerTempo = (v) => setConfig({ tempo: Math.max(BANDA_BPM.min, Math.min(BANDA_BPM.max, v)) });

            /* 0.24 · La pedalera, con las piezas del sistema (pedal C). */
            const pedalera = (
                <aside class={`k14-pedalera banda-pedalera${hoja ? " k14-pedalera--abierta" : ""}`} aria-label="Pedalera de la banda">
                    <div class="banda-pedalera__cabeza">
                        <div>
                            <h2 class="ks-titulo">Pedalera</h2>
                            <span class="ks-rot">qué toca la banda</span>
                        </div>
                        <BotonIcono icono="cerrar" etiqueta="Cerrar la pedalera" onClick={() => setHoja(false)} className="k14-solo-movil" />
                    </div>
                    <div class="banda-pedales">
                        <KsPedal nombre="Progresión" sub={familia.toLowerCase()} color="azul" ancho>
                            <div class="ks-fila-pedal">
                                <KsPantalla etiqueta="Progresión" valor={prog.nombre} titulo={`${prog.nombre} · clic derecho para verlas todas`}
                                            onAnterior={() => setConfig({ progresion: ciclar(idsProg, c.progresion, -1) })}
                                            onSiguiente={() => setConfig({ progresion: ciclar(idsProg, c.progresion, 1) })}
                                            onMenu={menuProgresion} />
                            </div>
                            <KsFilaMandos>
                                <KsTonica etiqueta="Tono" valor={c.tono} nombres={NOTAS_BANDA} onCambio={(n) => setConfig({ tono: n })} />
                            </KsFilaMandos>
                            <div class="ks-fila-pedal">
                                <span class="ks-rot">cada acorde dura</span>
                                <KsSegmentado etiqueta="Cuánto dura cada acorde" valor={c.cadaAcorde} onCambio={(id) => setConfig({ cadaAcorde: id })}
                                              opciones={BC.CADA_ACORDE.map(x => ({ id: x.id, label: x.id === "mitad" ? "la mitad" : x.id === "doble" ? "el doble" : "como viene" }))} />
                            </div>
                        </KsPedal>
                        <KsPedal nombre="Estilo" color="morado" ancho>
                            <div class="ks-fila-pedal">
                                <KsPantalla etiqueta="Estilo" valor={est.nombre} titulo={`${est.nombre} · clic derecho para verlos todos`}
                                            onAnterior={() => b.ponerEstilo(ciclar(idsEst, c.estilo, -1))}
                                            onSiguiente={() => b.ponerEstilo(ciclar(idsEst, c.estilo, 1))}
                                            onMenu={menuEstilo} />
                            </div>
                            <KsFilaMandos>
                                <KsPerilla etiqueta="tempo" valor={c.tempo} min={BANDA_BPM.min} max={BANDA_BPM.max} formato={(v) => `${v} bpm`} onCambio={(v) => setConfig({ tempo: v })} />
                                {conSwing && <KsPerilla etiqueta="swing" valor={Math.round(swingAhora * 100)} min={50} max={67} formato={(v) => `${v} %`} onCambio={(v) => setConfig({ swing: v / 100 })} />}
                            </KsFilaMandos>
                        </KsPedal>
                        <KsPedal nombre="Acompañamiento" sub="qué hace cada uno" color="naranja" ancho>
                            <div class="ks-fila-pedal">
                                <KsPantalla etiqueta="Formación" valor={form.nombre} titulo={`${form.sub || form.nombre} · clic derecho para verlas todas`}
                                            onAnterior={() => b.ponerFormacion(ciclar(idsForm, c.formacion === "mano" ? "banda" : c.formacion, -1))}
                                            onSiguiente={() => b.ponerFormacion(ciclar(idsForm, c.formacion === "mano" ? "banda" : c.formacion, 1))}
                                            onMenu={menuFormacion} />
                            </div>
                            <div class="banda-figuras">
                                {BC.INSTRUMENTOS.map(inst => {
                                    const suena = b.suenan.includes(inst) && !c.mudos[inst];
                                    const ids = BC.FIGURAS[inst].map(f => f.id);
                                    const fig = b.figuras[inst], nombre = NOMBRE_INSTRUMENTO[inst].toLowerCase();
                                    return (
                                        <div key={inst} class={`banda-figura${suena ? "" : " banda-figura--muda"}`}>
                                            <span>{nombre}</span>
                                            <KsPantalla etiqueta={`Figura · ${nombre}`} valor={b.suenan.includes(inst) ? BC.nombreFigura(inst, fig, c.estilo) : "—"}
                                                        titulo="Clic derecho para verlas todas"
                                                        onAnterior={() => b.ponerFigura(inst, ciclar(ids, fig, -1))}
                                                        onSiguiente={() => b.ponerFigura(inst, ciclar(ids, fig, 1))}
                                                        onMenu={menuFigura(inst)} />
                                            <button type="button" role="switch" aria-checked={suena} class="banda-figura__suena" onClick={() => alternarInstrumento(inst)}
                                                    aria-label={`Que suene: ${nombre}`} title={suena ? "Suena · tócalo para callarlo" : "Callado · tócalo para que suene"}>
                                                <span class="ks-interruptor" aria-hidden="true" />
                                            </button>
                                        </div>
                                    );
                                })}
                            </div>
                            <div class="ks-fila-pedal">
                                <span class="ks-rot">intensidad</span>
                                <KsSegmentado etiqueta="Intensidad" valor={c.intensidad} onCambio={(id) => setConfig({ intensidad: id })}
                                              opciones={BC.INTENSIDADES.map(x => ({ id: x.id, label: x.nombre.toLowerCase() }))} />
                            </div>
                        </KsPedal>
                        <KsPedal nombre="Mezcla" color="claro" ancho>
                            <KsFilaMandos>
                                <KsPerilla etiqueta="volumen" valor={Math.round(c.volumen * 100)} formato={(v) => `${v} %`} onCambio={(v) => setConfig({ volumen: v / 100 })} />
                            </KsFilaMandos>
                            <KsInterruptor etiqueta="un compás de cuenta al entrar" valor={c.cuenta} onCambio={(v) => setConfig({ cuenta: v })} />
                        </KsPedal>
                    </div>
                </aside>
            );

            const frase = b.cargando ? "Cargando los sonidos de la banda…"
                : pos && pos.cuenta ? "Cuenta de entrada"
                : sig && quedan !== null ? (acordes.length > 1 ? `Cambia a ${sig.simbolo} en ${quedan}` : "Un solo acorde: quédate en él")
                : "Toca un acorde para ver por qué funciona.";
            const icono = b.cargando ? "…" : pos && pos.cuenta ? pos.cuenta : b.sonando ? "■" : "▶";
            return (
                <div class="k14 k14--pedalera banda">
                    <section class="k14-mesa banda-mesa" ref={mesaRef} aria-label={`Banda: ${prog.nombre}`}>
                        <header class="banda-cab">
                            <div class="banda-cab__texto">
                                <h2 class="ks-titulo"><span key={prog.id}>{prog.nombre}</span></h2>
                                <p>En {tonoDeBanda(c.tono, prog.modo)} · {est.nombre.toLowerCase()} · {form.id === "mano" ? "a mano" : form.nombre.toLowerCase()}</p>
                            </div>
                            <div class="ej-tempo">
                                <button type="button" aria-label="Más lento" onClick={() => ponerTempo(c.tempo - 4)}>−</button>
                                <b><span key={c.tempo} style={{ "--d": sentido }}>{c.tempo}</span></b>
                                <button type="button" aria-label="Más rápido" onClick={() => ponerTempo(c.tempo + 4)}>+</button>
                                <small>bpm</small>
                            </div>
                            <button type="button" class="ks-icono-boton k14-solo-movil" onClick={() => setHoja(true)} aria-label="Abrir la pedalera">
                                <Icono nombre="panel" tam={20} />
                            </button>
                            <button type="button" class="ej-play" onClick={b.alternar} data-pulso={b.sonando ? "banda" : undefined}
                                    aria-label={b.sonando ? "Parar la banda (espacio)" : "Tocar (espacio)"}>
                                <b key={icono}>{icono}</b><span>{b.sonando ? "parar" : "tocar"}</span>
                            </button>
                        </header>
                        <AtrilBanda key={`${prog.id}-${c.cadaAcorde}`} acordes={acordes} tono={c.tono} tempo={c.tempo} pos={pos} onAcorde={tocarAcorde} guias={guias} camino={camino}
                                    etiquetas={taller.etiquetas} elegido={globo ? globo.i : -1} />
                        <div class="banda-frase">
                            <span aria-live="polite">{frase}</span>
                            {b.sonando && pos && !pos.cuenta && <span>vuelta {pos.vuelta + 1}</span>}
                            {c.ayuda && (camino === "simple" || camino === "pentatonica") && <span>Para todo: {ayuda.porCamino[camino][0].nombre}</span>}
                            <span class="banda-frase__der">
                                {b.sonando && <KsBoton variante="fantasma" tam="compacto" onClick={b.desdeElPrincipio}>desde el principio</KsBoton>}
                                <KsBoton tam="compacto" encendido={c.ayuda} onClick={() => setConfig({ ayuda: !c.ayuda })}>¿cómo improviso?</KsBoton>
                            </span>
                        </div>
                        {c.ayuda
                            ? <AyudaBanda ayuda={ayuda} camino={camino} onCamino={(id) => setConfig({ camino: id })} idx={idxAyuda}
                                          acordes={acordes} taller={taller} sonando={!!(pos && pos.acorde >= 0)} onEntender={entender} />
                            : <MusicosBanda b={b} compas={compasAhora} onAlternar={alternarInstrumento} />}
                        {globo && guiaGlobo && (() => {
                            const el = (
                                <GloboBanda key={`${globo.i}-${camino}`} hoja={globoEnHoja} x={globo.x} y={globo.y}
                                            a={acordes[globo.i]} g={guiaGlobo} camino={camino}
                                            onOir={() => b.motor.oirEscala(guiaGlobo.notas, guiaGlobo.escala.raiz)}
                                            onVer={() => verEnMastil(globo.i)}
                                            onEntender={() => entender(globo.i)}
                                            onCerrar={() => setGlobo(null)} />
                            );
                            return globoEnHoja ? ReactDOM.createPortal(el, document.body) : el;
                        })()}
                    </section>
                    {pedalera}
                    {hoja && <div class="k14-velo k14-solo-movil" onClick={() => setHoja(false)} aria-hidden="true" />}
                    {menu && <MenuContextualAccesible x={menu.x} y={menu.y} titulo={menu.titulo} opciones={menu.opciones} ancho={280} onCerrar={() => setMenu(null)} />}
                    {ensayo && (
                        <EnsayoBanda ensayo={ensayo} ayuda={ayuda} camino={camino} acordes={acordes} taller={taller}
                                     desde={ensayoDesde} onCerrar={() => setEnsayoDesde(undefined)} />
                    )}
                </div>
            );
        }
