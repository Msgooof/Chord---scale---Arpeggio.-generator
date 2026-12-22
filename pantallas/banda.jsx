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

        /* --- EL ATRIL ----------------------------------------------------------------
         * 0.17: con las piezas del Taller. Cada acorde ocupa el ancho de lo que
         * dura (16 pulsos por línea; 8 en el teléfono de pie). Debajo del nombre,
         * sus pulsos; el que suena se marca en lima, el dato del momento. Con la
         * ayuda abierta, debajo va qué tocar y a qué nota apuntar, con las mismas
         * fichas de grado que los puntos del diagrama de Escalas. */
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
        function FichaGrado({ pc, raizEscala, etiquetas, apagada, grande }) {
            const est = useDiagramStyle();
            const grado = INTERVAL_DEGREES[mod12b(pc - raizEscala)];
            return (
                <span class={`k17-ficha${grande ? " k17-ficha--grande" : ""}${apagada ? " k17-ficha--fuera" : ""}`}
                      style={{ backgroundColor: colorDeGrado(est, grado), color: est.dotTextColor }}
                      title={`${NOTE_NAMES[mod12b(pc)]} · ${grado}`}>
                    {etiquetas === "degree" ? grado : NOTE_NAMES[mod12b(pc)]}
                </span>
            );
        }

        function AtrilBanda({ acordes, pos, onAcorde, guias, camino, etiquetas, elegido }) {
            const estrecho = useConsulta("(max-width: 767px)");
            const porLinea = estrecho ? 8 : 16;
            const lineas = lineasDelAtril(acordes, porLinea);
            const sonandoIdx = pos && pos.acorde >= 0 ? pos.acorde : -1;
            const sigIdx = sonandoIdx >= 0 ? (sonandoIdx + 1) % acordes.length : -1;
            const pulsoEntero = pos && pos.pulso >= 0 ? Math.floor(pos.pulso + 1e-6) : -1;
            const unaParaTodo = guias && (camino === "simple" || camino === "pentatonica");
            return (
                <div class="k16-atril" role="list" aria-label="La progresión">
                    {lineas.map((linea, li) => {
                        const columnas = Math.max(porLinea, linea.reduce((s, i) => s + acordes[i].pulsos, 0));
                        const ultima = li === lineas.length - 1;
                        return (
                            <div key={li} class={`k16-linea${ultima ? " k16-linea--fin" : ""}`} style={{ gridTemplateColumns: `repeat(${columnas}, minmax(0, 1fr))` }}>
                                {linea.map(i => {
                                    const a = acordes[i];
                                    const g = guias && guias[i];
                                    const suena = i === sonandoIdx, sigue = i === sigIdx && sonandoIdx !== sigIdx;
                                    const pulsos = [];
                                    for (let k = 0; k < a.pulsos; k++) {
                                        const abs = a.desde + k;
                                        const est = sonandoIdx < 0 ? "" : abs < pulsoEntero && (i <= sonandoIdx) ? " k16-p--ya" : abs === pulsoEntero ? " k16-p--ahora" : "";
                                        pulsos.push(<i key={k} class={`k16-p${est}${k > 0 && k % 4 === 0 ? " k16-p--compas" : ""}`} />);
                                    }
                                    const gradoDe = (pc) => INTERVAL_DEGREES[mod12b(pc - a.raiz)];
                                    return (
                                        <button type="button" key={i} role="listitem"
                                                class={`k16-acorde${suena ? " k16-acorde--suena" : ""}${sigue ? " k16-acorde--sigue" : ""}${elegido === i ? " k16-acorde--elegido" : ""}`}
                                                style={{ gridColumn: `span ${a.pulsos}` }}
                                                onClick={onAcorde ? (e) => onAcorde(i, e.currentTarget) : undefined}
                                                aria-current={suena ? "true" : undefined}
                                                aria-label={`${a.simbolo}, ${a.grado}, ${duracionAcorde(a.pulsos)}${suena ? ", suena ahora" : sigue ? ", es el siguiente" : ""}${g ? `. ${g.nombre}, apunta a ${NOTE_NAMES[g.apunta]}` : ""}. Toca para ver por qué.`}>
                                            {suena && <span class="k16-etiqueta k16-etiqueta--ahora" aria-hidden="true">Ahora</span>}
                                            {sigue && <span class="k16-etiqueta" aria-hidden="true">Sigue</span>}
                                            <span class="k16-acorde__nombre">
                                                <b>{a.simbolo}</b>
                                                <span class="k16-acorde__grado">{a.grado}</span>
                                                <span class="k16-acorde__dura">{duracionAcorde(a.pulsos)}</span>
                                            </span>
                                            <span class="k16-pulsos" style={{ gridTemplateColumns: `repeat(${a.pulsos}, minmax(0, 1fr))` }} aria-hidden="true">{pulsos}</span>
                                            {g && (
                                                <span class="k16-impro" aria-hidden="true">
                                                    {!unaParaTodo && <span class="k16-impro__esc">{camino === "notas" ? `Arpegio de ${a.simbolo}` : g.nombre}</span>}
                                                    <span class="k16-impro__apunta">
                                                        <span class="k16-impro__rot">apunta</span>
                                                        <FichaGrado pc={g.apunta} raizEscala={g.escala.raiz} etiquetas={etiquetas} />
                                                        <span class="k16-impro__grado">{gradoDe(g.apunta)}</span>
                                                        {g.color !== null && (
                                                            <React.Fragment>
                                                                <span class="k16-impro__rot">color</span>
                                                                <FichaGrado pc={g.color} raizEscala={g.escala.raiz} etiquetas={etiquetas} />
                                                                <span class="k16-impro__grado">{gradoDe(g.color)}</span>
                                                            </React.Fragment>
                                                        )}
                                                    </span>
                                                </span>
                                            )}
                                        </button>
                                    );
                                })}
                            </div>
                        );
                    })}
                </div>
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
                <div class="k17-diagrama" aria-label={`${guia.nombre} sobre ${acorde.simbolo}, trastes ${inicio} a ${inicio + cuantos - 1}`}>
                    <DiagramaKharo escena={escena} />
                </div>
            );
        }

        /* --- LOS CAMINOS --- */
        function SelectorCamino({ caminos, valor, onCambio }) {
            return (
                <span class="k-tabs k17-caminos" role="radiogroup" aria-label="Cómo quieres improvisar">
                    {caminos.map(cm => (
                        <button key={cm.id} type="button" role="radio" aria-checked={cm.id === valor}
                                class={`k-tab${cm.id === valor ? " k-tab--active" : ""}`}
                                title={`${cm.nombre} · ${cm.nivelNombre}`}
                                onClick={() => onCambio(cm.id)}>
                            {cm.nombre}
                        </button>
                    ))}
                </span>
            );
        }
        const PRESET_ARPEGIO = { "": "major", "5": "major", "6": "major", "69": "maj7", "m": "minor", "m6": "minor", "7": "dom7", "9": "dom7", "7b9": "dom7", "7sus4": "dom7",
                                 "maj7": "maj7", "maj9": "maj7", "m7": "min7", "m9": "min7", "m7b5": "m7b5", "dim7": "dim7", "sus4": "major" };

        /* La franja de abajo: el título y la línea corta de siempre, el
         * diagrama del acorde de ahora y «Entender más». */
        function AyudaBanda({ ayuda, camino, onCamino, idx, acordes, taller, sonando, onCerrar, onEntender }) {
            const g = ayuda.porCamino[camino][idx];
            const a = acordes[idx];
            const cuantos = 6;
            const maxT = Math.min(MAX_TRASTE_BANDA, taller.maxTraste || MAX_TRASTE_BANDA);
            const [inicio, setInicio] = useState(() => ventanaInicial(taller.bases, ayuda.tono, cuantos, maxT));
            useEffect(() => { setInicio(ventanaInicial(taller.bases, ayuda.tono, cuantos, maxT)); }, [ayuda.tono, taller.bases.join(",")]);
            const nivel = ayuda.caminos.find(x => x.id === camino);
            return (
                <section class="k16-ayuda" aria-label="Cómo improvisar sobre esta progresión">
                    <div class="k16-ayuda__cabeza">
                        <h3 class="k16-ayuda__titulo">¿Cómo improviso?</h3>
                        <SelectorCamino caminos={ayuda.caminos} valor={camino} onCambio={onCamino} />
                        {nivel && <span class="k-label k17-nivel">{nivel.nivelNombre}</span>}
                        <BotonIcono icono="cerrar" etiqueta="Cerrar la ayuda" onClick={onCerrar} className="k16-ayuda__cerrar" />
                    </div>
                    <div class="k16-ayuda__cuerpo">
                        <div class="k16-ayuda__mastil">
                            <DiagramaBanda guia={g} camino={camino} acorde={a} taller={taller} inicio={inicio} cuantos={cuantos} />
                            <VentanaMastil instrumento={taller.instrumento} inicio={inicio} cuantos={cuantos} orientacion="horizontal" className="flex"
                                           onCambiar={(ini) => setInicio(Math.max(1, Math.min(maxT - cuantos + 1, ini)))} />
                        </div>
                        <div class="k16-ayuda__texto">
                            <p class="k16-ayuda__linea" aria-live="polite">
                                <span class="k16-ayuda__cual">{sonando ? "Ahora" : "Empieza en"} <b>{a.simbolo}</b></span>
                                {g.linea}
                            </p>
                            <p class="k17-atenuadas">Atenuadas: las notas de la escala que no son del acorde.</p>
                            <button type="button" class="k-btn k-btn--outline px-3 py-2 k-text-sm k17-entender" onClick={() => onEntender(idx)}>Entender más</button>
                        </div>
                    </div>
                </section>
            );
        }

        /* El globo de un acorde: el porqué en dos líneas, Oír, Ver en el mástil
         * y Entender más (el ensayo a fondo, desde este acorde). */
        function GloboBanda({ x, y, flecha, a, g, camino, onOir, onVer, onEntender, onCerrar, hoja }) {
            const caja = useRef(null);
            useEffect(() => {
                const fuera = (e) => { if (caja.current && !caja.current.contains(e.target) && !(e.target.closest && e.target.closest(".k16-acorde"))) onCerrar(); };
                const esc = (e) => { if (e.key === "Escape") onCerrar(); };
                document.addEventListener("pointerdown", fuera);
                document.addEventListener("keydown", esc);
                return () => { document.removeEventListener("pointerdown", fuera); document.removeEventListener("keydown", esc); };
            }, [onCerrar]);
            const titulo = camino === "notas" ? `Arpegio de ${a.simbolo}` : g.nombre.charAt(0).toUpperCase() + g.nombre.slice(1);
            return (
                <div ref={caja} class={`k-panel k17-globo${hoja ? " k17-globo--hoja" : ""}`} role="dialog" aria-label={`${a.simbolo}: ${titulo}`}
                     style={hoja ? undefined : { left: x + "px", top: y + "px", "--k17-flecha": flecha + "px" }}>
                    <div class="k17-globo__cabeza">
                        <h4>{a.simbolo} <span>· {titulo}</span></h4>
                        <BotonIcono icono="cerrar" etiqueta="Cerrar" onClick={onCerrar} />
                    </div>
                    <p class="k17-globo__porque">{g.porque}</p>
                    <div class="k17-globo__botones">
                        <button type="button" class="k-btn k-btn--ghost px-3 py-1.5 k-text-sm" onClick={onOir}>
                            <Icono nombre="reproducir" tam={14} /> Oír
                        </button>
                        <button type="button" class="k-btn k-btn--ghost px-3 py-1.5 k-text-sm" onClick={onVer}>Ver en el mástil</button>
                        <button type="button" class="k-btn k-btn--outline px-3 py-1.5 k-text-sm k17-globo__mas" onClick={onEntender}>Entender más</button>
                    </div>
                </div>
            );
        }

        /* --- ENTENDER MÁS: el ensayo -----------------------------------------------------
         * Lo escribe TeoriaKharo.ensayo() con la biblioteca de teoría. Va en el
         * Dialogo del sistema (foco atrapado, Esc, el foco vuelve al cerrar). */
        const CATEGORIA_NOTA = {
            acorde: "Nota del acorde",
            tension: "Tensión",
            alterada: "Tensión alterada",
            evitar: "Con cuidado",
            fuera: "Fuera"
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
                         acciones={<button type="button" class="k-btn k-btn--primary px-4 py-2.5 k-text-sm" onClick={onCerrar}>Volver a tocar</button>}>
                    <div class="k17-ensayo" ref={cuerpo}>
                        <nav class="k17-ensayo__indice" aria-label="Partes del ensayo">
                            {ensayo.secciones.map((s, i) => (
                                <button key={s.id} type="button" class="k-btn k-btn--ghost px-2 py-1 k-text-sm" onClick={() => ir(s.id)}>
                                    <span class="k17-ensayo__num">{i + 1}</span>{s.titulo}
                                </button>
                            ))}
                        </nav>
                        {ensayo.secciones.map((s, i) => (
                            <section key={s.id} class="k17-ensayo__seccion" data-seccion={s.id}>
                                <h3 class="k-panel-title">{i + 1} · {s.titulo}</h3>
                                {s.bloques.map((b, k) => {
                                    if (b.tipo === "p") return <p key={k} class="k17-ensayo__p">{b.texto}</p>;
                                    if (b.tipo === "termino") return (
                                        <p key={k} class="k17-ensayo__termino"><b>{b.termino}.</b> {b.texto}</p>
                                    );
                                    if (b.tipo === "acorde") {
                                        const a = acordes[b.idx];
                                        const g = ayuda.porCamino[camino][b.idx];
                                        return (
                                            <div key={k} class="k17-ensayo__acorde" data-acorde={b.idx}>
                                                <h4>{a.simbolo} <span>· {b.escala}</span></h4>
                                                {b.intro && <p class="k17-ensayo__p">{b.intro}</p>}
                                                <DiagramaBanda guia={g} camino={camino} acorde={a} taller={taller} inicio={inicio} cuantos={cuantos} />
                                                <table class="k17-tabla">
                                                    <thead><tr><th>Nota</th><th>Sobre {a.simbolo}</th><th>Qué hace</th><th>Por qué</th></tr></thead>
                                                    <tbody>
                                                        {b.filas.map(f => (
                                                            <tr key={f.pc} class={`k17-tabla__fila--${f.categoria}`}>
                                                                <td><FichaGrado pc={f.pc} raizEscala={g.escala.raiz} etiquetas="note" /></td>
                                                                <td class="k17-tabla__grado">{f.intervalo}</td>
                                                                <td><span class="k-chip">{CATEGORIA_NOTA[f.categoria]}</span></td>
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
            const [globo, setGlobo] = useState(null);     // { i, x, y, flecha }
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
                    if (e.key === " " && !(foco && foco.closest && foco.closest(".k17-globo"))) { e.preventDefault(); vivo.current.b.alternar(); }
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

            const totalPulsos = b.arreglo.pulsos;
            const compasAhora = pos && pos.pulso >= 0 ? Math.floor(pos.pulso / 4) + 1 : 1;
            const pulsoAhora = pos && pos.pulso >= 0 ? Math.floor(pos.pulso % 4) + 1 : 1;
            const visor = !b.sonando ? "LISTA" : b.cargando ? "CARGANDO" : pos && pos.cuenta ? `CUENTA ${5 - pos.cuenta}` : `${compasAhora}·${pulsoAhora}`;
            const quedan = pos && pos.acorde >= 0 ? (() => {
                const a = acordes[pos.acorde];
                return Math.max(1, Math.ceil(a.desde + a.pulsos - pos.pulso - 1e-6));
            })() : null;
            const sig = pos && pos.acorde >= 0 ? acordes[(pos.acorde + 1) % acordes.length] : null;

            const tocarAcorde = (i, nodo) => {
                if (globo && globo.i === i) { setGlobo(null); return; }
                const m = mesaRef.current.getBoundingClientRect(), r = nodo.getBoundingClientRect();
                const ancho = Math.min(360, m.width - 24);
                const x = Math.max(12, Math.min(r.left - m.left, m.width - ancho - 12));
                setGlobo({ i, x, y: r.bottom - m.top + 8, flecha: Math.max(16, Math.min(ancho - 30, r.left - m.left - x + 24)) });
            };
            const guiaGlobo = globo ? ayuda.porCamino[camino][globo.i] : null;
            const verEnMastil = (i) => {
                const g = ayuda.porCamino[camino][i], a = acordes[i];
                if (camino === "notas" || !g.escala.presetId || g.escala.presetId === "diminished") onVerEnMastil({ tipo: "arpegio", raiz: a.raiz, presetId: PRESET_ARPEGIO[a.calidad] || "major", nombre: `Arpegio de ${a.simbolo}` });
                else onVerEnMastil({ tipo: "escala", raiz: g.escala.raiz, presetId: g.escala.presetId, nombre: g.nombre });
            };
            const entender = (i) => { setGlobo(null); setEnsayoDesde(i === undefined ? null : i); };

            const pedalera = (
                <aside class={`k6-inspector k11-pedalera k14-pedalera k16-pedalera${hoja ? " k14-pedalera--abierta" : ""}`} aria-label="Pedalera de la banda">
                    <div class="k6-inspector__cabeza k14-pedalera__cabeza">
                        <div>
                            <h2 class="k6-inspector__titulo">Pedalera</h2>
                            <p class="k8-pedalera-titulo__sub">Banda · clic derecho en una pantalla: todas las opciones</p>
                        </div>
                        <BotonIcono icono="cerrar" etiqueta="Cerrar la pedalera" onClick={() => setHoja(false)} className="k14-solo-movil" />
                    </div>
                    <div class="k6-inspector__cuerpo">
                        <div class="k6-pedalera">
                            <div class="k6-rack">
                                <Pedal id="banda-progresion" nombre="Progresión" sub={familia} ancho>
                                    <Pantalla etiqueta="Progresión" valor={prog.nombre.toUpperCase()} titulo={`${prog.nombre} · ${familia} · clic derecho para verlas todas`}
                                              onAnterior={() => setConfig({ progresion: ciclar(idsProg, c.progresion, -1) })}
                                              onSiguiente={() => setConfig({ progresion: ciclar(idsProg, c.progresion, 1) })}
                                              onMenu={menuProgresion} />
                                    <div class="k9-tocar">
                                        <PerillaTonica etiqueta="Tono" valor={c.tono} nombres={NOTAS_BANDA} onCambio={(n) => setConfig({ tono: n })} />
                                        <Conmutador etiqueta="Cuánto dura cada acorde" rotulo="Cada acorde" valor={c.cadaAcorde} onCambio={(id) => setConfig({ cadaAcorde: id })}
                                                    opciones={BC.CADA_ACORDE.map(x => ({ id: x.id, label: x.nombre, ayuda: x.id === "mitad" ? "La mitad de lo que dura" : x.id === "doble" ? "El doble de lo que dura" : "Lo que dura en la progresión" }))} />
                                    </div>
                                </Pedal>
                                <Pedal id="banda-estilo" nombre="Estilo">
                                    <Pantalla etiqueta="Estilo" valor={est.nombre.toUpperCase()} titulo={`${est.nombre} · clic derecho para verlos todos`}
                                              onAnterior={() => b.ponerEstilo(ciclar(idsEst, c.estilo, -1))}
                                              onSiguiente={() => b.ponerEstilo(ciclar(idsEst, c.estilo, 1))}
                                              onMenu={menuEstilo} />
                                </Pedal>
                                <Pedal id="banda-tempo" nombre="Tempo">
                                    <Perilla etiqueta="Pulsos por minuto" valor={c.tempo} min={BANDA_BPM.min} max={BANDA_BPM.max} paso={1}
                                             formato={(v) => `${v}`} onCambio={(v) => setConfig({ tempo: v })} />
                                    {conSwing && (
                                        <Perilla etiqueta="Swing" valor={Math.round(swingAhora * 100)} min={50} max={67} paso={1}
                                                 formato={(v) => `${v} %`} onCambio={(v) => setConfig({ swing: v / 100 })} />
                                    )}
                                </Pedal>
                                <Pedal id="banda-acomp" nombre="Acompañamiento" sub="Quién toca" ancho>
                                    <Pantalla etiqueta="Formación" valor={form.nombre.toUpperCase()} titulo={`${form.sub || form.nombre} · clic derecho para verlas todas`}
                                              onAnterior={() => b.ponerFormacion(ciclar(idsForm, c.formacion === "mano" ? "banda" : c.formacion, -1))}
                                              onSiguiente={() => b.ponerFormacion(ciclar(idsForm, c.formacion === "mano" ? "banda" : c.formacion, 1))}
                                              onMenu={menuFormacion} />
                                    <div class="k16-instrumentos">
                                        {BC.INSTRUMENTOS.map(inst => {
                                            const suena = b.suenan.includes(inst) && !c.mudos[inst];
                                            const ids = BC.FIGURAS[inst].map(f => f.id);
                                            const fig = b.figuras[inst];
                                            return (
                                                <div key={inst} class={`k16-inst${suena ? "" : " k16-inst--mudo"}`}>
                                                    <span class="k16-inst__nombre">{NOMBRE_INSTRUMENTO[inst]}</span>
                                                    <Pantalla etiqueta={`Figura del ${NOMBRE_INSTRUMENTO[inst].toLowerCase()}`} valor={b.suenan.includes(inst) ? BC.nombreFigura(inst, fig, c.estilo).toUpperCase() : "—"}
                                                              titulo="Clic derecho para verlas todas"
                                                              onAnterior={() => b.ponerFigura(inst, ciclar(ids, fig, -1))}
                                                              onSiguiente={() => b.ponerFigura(inst, ciclar(ids, fig, 1))}
                                                              onMenu={menuFigura(inst)} />
                                                    <button type="button" class="k17-mudo" aria-pressed={suena}
                                                            aria-label={suena ? `Callar ${NOMBRE_INSTRUMENTO[inst].toLowerCase()}` : `Que suene ${NOMBRE_INSTRUMENTO[inst].toLowerCase()}`}
                                                            title={suena ? "Suena · tócalo para callarlo" : "Callado · tócalo para que suene"}
                                                            onClick={() => {
                                                                if (!b.suenan.includes(inst)) {
                                                                    setConfig(prev => {
                                                                        const f = BC.FORMACIONES.find(x => x.id === prev.formacion) || BC.FORMACIONES[0];
                                                                        const mudos = {};
                                                                        BC.INSTRUMENTOS.forEach(i => { if (f.suenan && !f.suenan.includes(i) && i !== inst) mudos[i] = true; });
                                                                        return { ...prev, formacion: "mano", mudos, figuras: { ...BC.estilo(prev.estilo).figuras, ...(f.figuras || {}) } };
                                                                    });
                                                                } else b.alternarMudo(inst);
                                                            }}>
                                                        <span class={`k6-led${suena ? " k6-led--on" : ""}`} aria-hidden="true" />
                                                    </button>
                                                </div>
                                            );
                                        })}
                                    </div>
                                    <Conmutador etiqueta="Intensidad" rotulo="Intensidad" valor={c.intensidad} onCambio={(id) => setConfig({ intensidad: id })}
                                                opciones={BC.INTENSIDADES.map(x => ({ id: x.id, label: x.nombre }))} />
                                </Pedal>
                                <Pedal id="banda-mezcla" nombre="Mezcla" ancho ampli>
                                    <div class="k14-fila">
                                        <Perilla etiqueta="Volumen" valor={Math.round(c.volumen * 100)} min={0} max={100} paso={1}
                                                 formato={(v) => `${v}`} onCambio={(v) => setConfig({ volumen: v / 100 })} />
                                        <Conmutador etiqueta="Cuenta de entrada" rotulo="Cuenta" valor={c.cuenta ? "si" : "no"} onCambio={(id) => setConfig({ cuenta: id === "si" })}
                                                    opciones={[{ id: "no", label: "No" }, { id: "si", label: "1 compás" }]} />
                                    </div>
                                </Pedal>
                            </div>
                        </div>
                    </div>
                </aside>
            );

            return (
                <div class="k14 k14--pedalera k16">
                    <section class="k14-mesa k16-mesa" ref={mesaRef} aria-label={`Banda: ${prog.nombre}`}>
                        <div class="k14-mesa__botones">
                            <button type="button" class="k14-mesa__boton k14-solo-movil" onClick={() => setHoja(true)} aria-label="Abrir la pedalera">
                                <Icono nombre="panel" tam={18} />
                            </button>
                        </div>
                        <TituloModo nombre="Banda" />
                        <header class="k16-cabeza">
                            <div>
                                <h2 class="k16-titulo">{prog.nombre}</h2>
                                <p class="k16-sub">en {tonoDeBanda(c.tono, prog.modo)} · {est.nombre} · {c.tempo} bpm · {form.id === "mano" ? "a mano" : form.nombre.toLowerCase()}</p>
                            </div>
                            <button type="button" class={`k-btn ${c.ayuda ? "k-btn--primary" : "k-btn--outline"} px-3 py-2 k-text-sm k17-boton-ayuda`} aria-pressed={c.ayuda}
                                    onClick={() => setConfig({ ayuda: !c.ayuda })}>
                                <Icono nombre="ayuda" tam={16} /> ¿Cómo improviso?
                            </button>
                        </header>
                        <div class="k16-hoja">
                            <div class="k16-regla">
                                <span>{totalPulsos % 4 === 0 ? `${totalPulsos / 4} compases por vuelta` : `${totalPulsos} pulsos por vuelta`} · 4/4</span>
                                {c.ayuda && (camino === "simple" || camino === "pentatonica") && <span class="k16-regla__una">Para todo: {ayuda.porCamino[camino][0].nombre}</span>}
                                <span>{b.sonando && pos && pos.cuenta === 0 ? `Vuelta ${pos.vuelta + 1}` : ""}</span>
                            </div>
                            <AtrilBanda acordes={acordes} pos={pos} onAcorde={tocarAcorde} guias={guias} camino={camino} etiquetas={taller.etiquetas} elegido={globo ? globo.i : -1} />
                            <p class="k16-pie" aria-live="polite">
                                {b.cargando ? "Cargando los sonidos de la banda…"
                                    : pos && pos.cuenta ? `Entra en ${pos.cuenta}…`
                                    : sig && quedan !== null ? <React.Fragment><b>Pulso {pulsoAhora} de 4</b> · cambia a {sig.simbolo} en {quedan}</React.Fragment>
                                    : c.ayuda ? "Toca un acorde para ver por qué funciona lo que dice."
                                    : "Dale a tocar (o la barra espaciadora) y la banda entra con un compás de cuenta."}
                            </p>
                        </div>
                        {c.ayuda && (
                            <AyudaBanda ayuda={ayuda} camino={camino} onCamino={(id) => setConfig({ camino: id })} idx={idxAyuda}
                                        acordes={acordes} taller={taller} sonando={!!(pos && pos.acorde >= 0)}
                                        onCerrar={() => setConfig({ ayuda: false })} onEntender={entender} />
                        )}
                        <div class="k16-transporte" role="group" aria-label="Transporte">
                            <button type="button" class="k-btn k-btn--outline k16-transporte__b" onClick={b.desdeElPrincipio} disabled={!b.sonando}
                                    aria-label="Desde el principio" title="Desde el principio"><Icono nombre="deshacer" tam={16} /></button>
                            <button type="button" class={`k10-play2 k16-play${b.sonando ? " k10-play2--on" : ""}`} onClick={b.alternar}
                                    aria-label={b.sonando ? "Parar la banda (Espacio)" : "Tocar (Espacio)"} title={b.sonando ? "Parar (Espacio)" : "Tocar (Espacio)"}>
                                <Icono nombre={b.sonando ? "parar" : "reproducir"} tam={26} />
                            </button>
                            <span class="k16-visor" aria-hidden="true">{visor} <small>·</small> {c.tempo} <small>BPM</small></span>
                        </div>
                        {globo && guiaGlobo && (() => {
                            const el = (
                                <GloboBanda key={`${globo.i}-${camino}`} hoja={globoEnHoja} x={globo.x} y={globo.y} flecha={globo.flecha}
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
