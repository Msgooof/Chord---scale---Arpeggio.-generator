        /* =====================================================================
         * 0.13 · EL DRONE
         *
         * Una nota o un acorde que se queda sonando hasta que lo apagas, para
         * practicar encima (arpegios de Re mayor sobre un Re mayor, por
         * ejemplo). Va encima del Metrónomo en la barra. Un solo timbre: un
         * pad grave y oscuro de síntesis FM, con la idea del «FM-1 Dungeon
         * Synth» que mandó Carlos. Tres piezas, como el metrónomo:
         *
         *   MotorDrone   las voces y la cadena de efectos. AudioContext PROPIO:
         *                la pausa del reproductor no debe callarlo.
         *   useDrone     el estado (guardado en `kharo.drone.v1`). Vive en
         *                App: sigue sonando al cambiar de sección.
         *   <Drone>      la interfaz.
         * ===================================================================== */

        const DRONE_CLAVE = "kharo.drone.v1";

        // `nombre` completa el de la nota: «Re» + « mayor».
        const TIPOS_DRONE = [
            { id: "nota", chip: "Nota", sufijo: "", nombre: "", intervalos: [0] },
            { id: "quinta", chip: "5.ª", sufijo: "5", nombre: " con quinta", intervalos: [0, 7] },
            { id: "mayor", chip: "Mayor", sufijo: "", nombre: " mayor", intervalos: [0, 4, 7] },
            { id: "menor", chip: "menor", sufijo: "m", nombre: " menor", intervalos: [0, 3, 7] },
            { id: "sus2", chip: "sus2", sufijo: "sus2", nombre: " sus2", intervalos: [0, 2, 7] },
            { id: "sus4", chip: "sus4", sufijo: "sus4", nombre: " sus4", intervalos: [0, 5, 7] },
            { id: "7", chip: "7", sufijo: "7", nombre: " séptima", intervalos: [0, 4, 7, 10] },
            { id: "maj7", chip: "maj7", sufijo: "maj7", nombre: " séptima mayor", intervalos: [0, 4, 7, 11] },
            { id: "m7", chip: "m7", sufijo: "m7", nombre: " menor séptima", intervalos: [0, 3, 7, 10] },
            { id: "m7b5", chip: "m7♭5", sufijo: "m7♭5", nombre: " semidisminuido", intervalos: [0, 3, 6, 10] },
            // 0.21 · para el rodillo.
            { id: "dim", chip: "dim", sufijo: "dim", nombre: " disminuido", intervalos: [0, 3, 6] },
            { id: "aum", chip: "aum", sufijo: "aug", nombre: " aumentado", intervalos: [0, 4, 8] },
            // 0.21 · Avanzado: salen en el rodillo cuando se pisa «Avanzado».
            { id: "6", chip: "6", sufijo: "6", nombre: " sexta", intervalos: [0, 4, 7, 9], avanzado: true },
            { id: "m6", chip: "m6", sufijo: "m6", nombre: " menor sexta", intervalos: [0, 3, 7, 9], avanzado: true },
            { id: "add9", chip: "add9", sufijo: "add9", nombre: " add9", intervalos: [0, 4, 7, 14], avanzado: true },
            { id: "madd9", chip: "m add9", sufijo: "madd9", nombre: " menor add9", intervalos: [0, 3, 7, 14], avanzado: true },
            { id: "9", chip: "9", sufijo: "9", nombre: " novena", intervalos: [0, 4, 7, 10, 14], avanzado: true },
            { id: "m9", chip: "m9", sufijo: "m9", nombre: " menor novena", intervalos: [0, 3, 7, 10, 14], avanzado: true },
            { id: "maj9", chip: "maj9", sufijo: "maj9", nombre: " novena mayor", intervalos: [0, 4, 7, 11, 14], avanzado: true },
            { id: "7b9", chip: "7♭9", sufijo: "7(♭9)", nombre: " séptima ♭9", intervalos: [0, 4, 7, 10, 13], avanzado: true },
            { id: "7s9", chip: "7♯9", sufijo: "7(♯9)", nombre: " séptima ♯9", intervalos: [0, 4, 7, 10, 15], avanzado: true },
            { id: "m11", chip: "m11", sufijo: "m11", nombre: " menor oncena", intervalos: [0, 3, 7, 10, 14, 17], avanzado: true },
            { id: "maj7s11", chip: "maj7♯11", sufijo: "maj7(♯11)", nombre: " séptima mayor ♯11", intervalos: [0, 4, 7, 11, 18], avanzado: true },
            { id: "13", chip: "13", sufijo: "13", nombre: " trecena", intervalos: [0, 4, 7, 10, 14, 21], avanzado: true },
            { id: "dim7", chip: "°7", sufijo: "°7", nombre: " disminuido séptima", intervalos: [0, 3, 6, 9], avanzado: true }
        ];
        const NOTAS_ES = ["Do", "Do♯", "Re", "Re♯", "Mi", "Fa", "Fa♯", "Sol", "Sol♯", "La", "La♯", "Si"];
        const NOTAS_SIMBOLO = ["C", "C♯", "D", "D♯", "E", "F", "F♯", "G", "G♯", "A", "A♯", "B"];

        const DRONE_POR_DEFECTO = {
            raiz: 2, tipo: "mayor", intervalos: [0, 4, 7],
            sufijoPropio: null,          // cuando viene del Taller y no es uno de los chips
            registro: "grave",           // "grave" | "medio"
            brillo: 0.35, espacio: 0.55, vol: 0.7
        };

        const cargarDrone = () => {
            let g = null;
            try { g = JSON.parse(localStorage.getItem(DRONE_CLAVE) || "null"); } catch (e) { g = null; }
            if (!g || typeof g !== "object") return DRONE_POR_DEFECTO;
            const c = { ...DRONE_POR_DEFECTO, ...g };
            c.raiz = ((Math.round(Number(c.raiz)) % 12) + 12) % 12 || 0;
            if (!Array.isArray(c.intervalos) || !c.intervalos.length || c.intervalos.some(i => typeof i !== "number")) {
                c.tipo = DRONE_POR_DEFECTO.tipo; c.intervalos = DRONE_POR_DEFECTO.intervalos; c.sufijoPropio = null;
            }
            if (c.registro !== "medio") c.registro = "grave";
            ["brillo", "espacio", "vol"].forEach(k => { c[k] = Math.min(1, Math.max(0, Number(c[k]))); if (Number.isNaN(c[k])) c[k] = DRONE_POR_DEFECTO[k]; });
            return c;
        };
        const guardarDrone = (c) => { try { localStorage.setItem(DRONE_CLAVE, JSON.stringify(c)); } catch (e) {} };

        const tipoDrone = (c) => TIPOS_DRONE.find(t => t.id === c.tipo) || null;
        // «D», «Dm7», «Re menor séptima».
        const nombreDrone = (c) => {
            const t = tipoDrone(c);
            const sufijo = t ? t.sufijo : (c.sufijoPropio || "");
            return {
                simbolo: NOTAS_SIMBOLO[c.raiz] + sufijo,
                nombre: NOTAS_ES[c.raiz] + (t ? t.nombre : (sufijo ? " " + sufijo : ""))
            };
        };

        /* --- EL VOICING ------------------------------------------------------------
         * Grave y abierto: la raíz en la octava 2 (Re2 ≈ 73 Hz), las quintas
         * (y la ♭5/♯5) encima, y el color —terceras, séptimas, segundas,
         * cuartas— una octava más arriba, donde no embarra. Nada pasa de
         * ~470 Hz en «grave». La raíz doblada a la octava sostiene el centro
         * cuando el acorde tiene pocas notas. El sub va aparte. */
        const notasDrone = (c) => {
            const base = 36 + c.raiz + (c.registro === "medio" ? 12 : 0);
            const notas = new Set([base]);
            c.intervalos.forEach(i => {
                // 0.21 · Las extensiones (9, 11, 13: intervalos de 13 a 21) van
                // a su distancia real de la raíz: la 9, una novena por encima.
                if (i >= 12) { notas.add(base + i); return; }
                const k = ((i % 12) + 12) % 12;
                if (k === 0) return;
                notas.add(k >= 6 && k <= 8 ? base + k : base + 12 + k);
            });
            if (notas.size < 4) notas.add(base + 12);
            return [...notas].sort((a, b) => a - b);
        };
        const hz = (midi) => 440 * Math.pow(2, (midi - 69) / 12);
        /* 0.21 · Un intervalo, a su sitio: dentro de la octava (0–11) o, si
         * viene por encima y es una extensión (♭9 9 ♯9 · 11 ♯11 · ♭13 13),
         * de 13 a 21. La octava y la 10 vuelven a ser raíz y tercera. */
        const EXTENSIONES_DRONE = [13, 14, 15, 17, 18, 20, 21];
        const normalizarIntervaloDrone = (i) => {
            const k = ((i % 12) + 12) % 12;
            return i >= 12 && EXTENSIONES_DRONE.includes(12 + k) ? 12 + k : k;
        };

        /* --- EL MOTOR -----------------------------------------------------------------
         * Cada nota es una voz: una pareja FM (portadora seno, moduladora 1:1
         * con índice bajo que mueve un LFO lentísimo, distinto en cada voz:
         * el sonido respira sin trémolo), un armónico FM 2:1 muy tenue para
         * el brillo de campana, y dos sierras desafinadas ±7 cents por debajo
         * para el cuerpo. Todo pasa por un paso-bajo maestro (Brillo), un
         * chorus lento, una reverb larga (Espacio) y un compresor suave. */
        const DRONE_ENTRA = 2.5, DRONE_SALE = 3, DRONE_DESLIZA = 1.5;

        /* 0.14 · En el teléfono clipeaba. Tres causas: la suma (voces + chorus
         * sumado otra vez al seco + reverb) pasaba de 1 y el compresor de
         * antes no la frenaba; el sub a ~35 Hz, que el altavoz del teléfono
         * no puede dar y su propio limitador rasga; y demasiados osciladores
         * con una convolución de 5,5 s, que en el móvil se queda sin tiempo y
         * cruje. Ahora hay reserva de nivel, un limitador de verdad al final
         * y, en pantallas táctiles, un motor más ligero sin sub y con un
         * paso-alto. */
        const DRONE_LIGERO = (() => {
            try { return window.matchMedia("(pointer: coarse)").matches; } catch (e) { return false; }
        })();

        class MotorDrone {
            constructor() {
                this.ctx = null;
                this.voces = [];          // { midi, f, nodos }
                this.sub = null;
                this.sonando = false;
                this.config = DRONE_POR_DEFECTO;
            }
            asegurar() {
                if (!this.ctx) {
                    const AC = window.AudioContext || window.webkitAudioContext;
                    // El drone no necesita latencia baja: búferes grandes, sin cortes.
                    let ctx;
                    try { ctx = new AC({ latencyHint: "playback" }); } catch (e) { ctx = new AC(); }
                    this.ctx = ctx;
                    this.bus = ctx.createGain();
                    this.bus.gain.value = 1;

                    // Brillo: el paso-bajo, que además respira despacio.
                    this.filtro = ctx.createBiquadFilter();
                    this.filtro.type = "lowpass"; this.filtro.Q.value = 0.6;
                    this.filtro.frequency.value = this.frecuenciaDeBrillo(this.config.brillo);
                    const respira = ctx.createOscillator(); respira.frequency.value = 0.045;
                    this.respiraGain = ctx.createGain(); this.respiraGain.gain.value = this.filtro.frequency.value * 0.18;
                    respira.connect(this.respiraGain); this.respiraGain.connect(this.filtro.frequency); respira.start();
                    // Un segundo polo para que el corte sea oscuro de verdad.
                    this.filtro2 = ctx.createBiquadFilter();
                    this.filtro2.type = "lowpass"; this.filtro2.Q.value = 0.5; this.filtro2.frequency.value = 2600;

                    // Chorus: dos retardos cortos que se mueven en contrafase.
                    const chorus = ctx.createGain(); chorus.gain.value = 0.35;
                    [0.011, 0.017].forEach((d, i) => {
                        const del = ctx.createDelay(0.05); del.delayTime.value = d;
                        const lfo = ctx.createOscillator(); lfo.frequency.value = 0.21 + i * 0.07;
                        const prof = ctx.createGain(); prof.gain.value = 0.0025;
                        lfo.connect(prof); prof.connect(del.delayTime); lfo.start();
                        this.filtro2.connect(del); del.connect(chorus);
                    });

                    // Espacio: reverb por convolución con una cola generada.
                    this.reverb = ctx.createConvolver();
                    this.reverb.buffer = this.cola(DRONE_LIGERO ? 2.5 : 5.5);
                    this.seco = ctx.createGain();
                    this.mojado = ctx.createGain();
                    const mezcla = ctx.createGain();
                    this.filtro2.connect(mezcla); chorus.connect(mezcla);
                    mezcla.connect(this.seco); mezcla.connect(this.reverb); this.reverb.connect(this.mojado);

                    // Primero el volumen y después el techo: así el volumen al
                    // máximo tampoco puede pasar del límite.
                    this.salida = ctx.createGain();
                    this.seco.connect(this.salida); this.mojado.connect(this.salida);
                    let ultimo = this.salida;
                    if (DRONE_LIGERO) {
                        // Lo que el altavoz del teléfono no da, fuera.
                        const pasoAlto = ctx.createBiquadFilter();
                        pasoAlto.type = "highpass"; pasoAlto.frequency.value = 70; pasoAlto.Q.value = 0.7;
                        ultimo.connect(pasoAlto); ultimo = pasoAlto;
                    }
                    const techo = ctx.createDynamicsCompressor();
                    techo.threshold.value = -6; techo.knee.value = 0; techo.ratio.value = 20;
                    techo.attack.value = 0.002; techo.release.value = 0.25;
                    // El compresor suma ganancia de compensación: se le quita.
                    // En el teléfono, sin graves, sonaba bajito: se empuja contra
                    // el techo, que es el que manda.
                    const reserva = ctx.createGain(); reserva.gain.value = (DRONE_LIGERO ? 1.3 : 1.1) / 2; // ÷2: el muro lee de −2 a 2
                    const empuje = ctx.createGain(); empuje.gain.value = DRONE_LIGERO ? 1.5 : 1;
                    ultimo.connect(empuje); ultimo = empuje;
                    ultimo.connect(techo); techo.connect(reserva);
                    // El compresor no es un muro: deja escapar picos. La última
                    // pieza es una saturación suave que nunca pasa de 0,9; así,
                    // si algo se escapa, se redondea en vez de recortarse.
                    const muro = ctx.createWaveShaper();
                    const curva = new Float32Array(2049);
                    for (let i = 0; i < curva.length; i++) { const x = (i / 1024 - 1) * 2; curva[i] = 0.9 * Math.tanh(x / 0.9); }
                    muro.curve = curva; muro.oversample = "2x";
                    reserva.connect(muro); muro.connect(ctx.destination);
                    this.medidor = ctx.createAnalyser(); this.medidor.fftSize = 2048;
                    muro.connect(this.medidor);

                    this.bus.connect(this.filtro); this.filtro.connect(this.filtro2);
                    this.ajustar(this.config, true);
                }
                if (this.ctx.state === "suspended") this.ctx.resume();
            }
            // Una cola estéreo de ruido que se apaga y se oscurece con el tiempo.
            cola(seg) {
                // (La convolución exige la misma frecuencia que el contexto:
                // en el teléfono se ahorra acortando la cola, no bajándola.)
                const sr = this.ctx.sampleRate, n = Math.floor(sr * seg);
                const b = this.ctx.createBuffer(2, n, sr);
                for (let canal = 0; canal < 2; canal++) {
                    const d = b.getChannelData(canal);
                    let y = 0;
                    for (let i = 0; i < n; i++) {
                        const x = i / n;
                        const suave = 0.25 + 0.7 * x;            // más grave cuanto más tarde
                        y = y * suave + (Math.random() * 2 - 1) * (1 - suave);
                        d[i] = y * Math.pow(1 - x, 2.6) * (i < sr * 0.02 ? i / (sr * 0.02) : 1);
                    }
                }
                return b;
            }
            frecuenciaDeBrillo(b) { return 250 * Math.pow(7.2, b); }
            ajustar(c, ya) {
                this.config = c;
                if (!this.ctx) return;
                const t = this.ctx.currentTime, tau = ya ? 0.001 : 0.15;
                const f = this.frecuenciaDeBrillo(c.brillo);
                this.filtro.frequency.setTargetAtTime(f, t, tau);
                this.respiraGain.gain.setTargetAtTime(f * 0.18, t, tau);
                this.mojado.gain.setTargetAtTime(c.espacio * 1.4, t, tau);
                this.seco.gain.setTargetAtTime(1 - c.espacio * 0.55, t, tau);
                this.salida.gain.setTargetAtTime(c.vol * 0.8, t, tau);
            }
            // Mover un parámetro desde donde está AHORA, aunque venga de otra rampa.
            mover(param, valor, t, dur) {
                if (param.cancelAndHoldAtTime) param.cancelAndHoldAtTime(t);
                else { const v = param.value; param.cancelScheduledValues(t); param.setValueAtTime(v, t); }
                param.exponentialRampToValueAtTime(Math.max(0.0001, valor), t + dur);
            }
            nivelVoz(n) { return 0.15 / Math.sqrt(n); }
            crearVoz(midi, nivel, esSub) {
                const ctx = this.ctx, t = ctx.currentTime, f = hz(midi);
                const env = ctx.createGain();
                env.gain.setValueAtTime(0, t);
                env.gain.setTargetAtTime(nivel, t, DRONE_ENTRA / 3);
                env.connect(this.bus);
                const osc = [], mods = [];
                const portadora = ctx.createOscillator(); portadora.type = "sine"; portadora.frequency.value = f;
                portadora.connect(env); osc.push({ o: portadora, k: 1 });
                if (!esSub) {
                    // FM 1:1 con índice que respira.
                    const mod = ctx.createOscillator(); mod.frequency.value = f;
                    const indice = ctx.createGain(); indice.gain.value = f * 1.1;
                    mod.connect(indice); indice.connect(portadora.frequency);
                    const lfo = ctx.createOscillator(); lfo.frequency.value = 0.05 + Math.random() * 0.05;
                    const lfoProf = ctx.createGain(); lfoProf.gain.value = f * 0.7;
                    lfo.connect(lfoProf); lfoProf.connect(indice.gain);
                    osc.push({ o: mod, k: 1 }, { o: lfo, k: null });
                    mods.push({ g: indice, k: 1.1 }, { g: lfoProf, k: 0.7 });
                    // Un armónico 2:1 casi inaudible: el «vidrio» del FM.
                    // En el teléfono no se oye y cuesta: fuera.
                    if (!DRONE_LIGERO) {
                    const mod2 = ctx.createOscillator(); mod2.frequency.value = f * 2.003;
                    const indice2 = ctx.createGain(); indice2.gain.value = f * 0.25;
                    mod2.connect(indice2); indice2.connect(portadora.frequency);
                    osc.push({ o: mod2, k: 2.003 }); mods.push({ g: indice2, k: 0.25 });
                    }
                    // El cuerpo: dos sierras desafinadas, bajitas (una en el teléfono).
                    const cuerpo = ctx.createGain(); cuerpo.gain.value = DRONE_LIGERO ? 0.28 : 0.2;
                    cuerpo.connect(env);
                    (DRONE_LIGERO ? [0] : [-7, 7]).forEach(cents => {
                        const s = ctx.createOscillator(); s.type = "sawtooth"; s.frequency.value = f; s.detune.value = cents;
                        s.connect(cuerpo); osc.push({ o: s, k: 1 });
                    });
                }
                osc.forEach(x => x.o.start(t));
                return { midi, f, env, osc, mods, esSub };
            }
            deslizar(voz, midi) {
                const t = this.ctx.currentTime, f = hz(midi);
                voz.osc.forEach(x => { if (x.k) this.mover(x.o.frequency, f * x.k, t, DRONE_DESLIZA); });
                voz.mods.forEach(m => this.mover(m.g.gain, f * m.k, t, DRONE_DESLIZA));
                voz.midi = midi; voz.f = f;
            }
            soltar(voz, dur) {
                const t = this.ctx.currentTime;
                voz.env.gain.cancelScheduledValues(t);
                voz.env.gain.setValueAtTime(voz.env.gain.value, t);
                voz.env.gain.setTargetAtTime(0, t, dur / 4);
                voz.osc.forEach(x => { try { x.o.stop(t + dur + 0.2); } catch (e) {} });
                setTimeout(() => { try { voz.env.disconnect(); } catch (e) {} }, (dur + 0.4) * 1000);
            }
            /* Ir a un acorde nuevo sin cortar: las notas comunes se quedan, cada
             * voz que sobra se desliza a la nota nueva más cercana, y las que no
             * encuentran pareja entran o salen con fundido. */
            acorde(notas) {
                if (!this.sonando) return;
                const t = this.ctx.currentTime;
                const nivel = this.nivelVoz(notas.length);
                let libres = this.voces.slice();
                let faltan = [];
                notas.forEach(m => {
                    const i = libres.findIndex(v => v.midi === m);
                    if (i >= 0) libres.splice(i, 1); else faltan.push(m);
                });
                const quedan = this.voces.filter(v => !libres.includes(v));
                // Parejas por cercanía, la más corta primero.
                const parejas = [];
                libres.forEach(v => faltan.forEach(m => parejas.push({ v, m, d: Math.abs(v.midi - m) })));
                parejas.sort((a, b) => a.d - b.d);
                const usadasV = new Set(), usadasM = new Set();
                parejas.forEach(p => {
                    if (p.d > 7 || usadasV.has(p.v) || usadasM.has(p.m)) return;
                    usadasV.add(p.v); usadasM.add(p.m);
                    this.deslizar(p.v, p.m);
                    quedan.push(p.v);
                });
                libres.filter(v => !usadasV.has(v)).forEach(v => this.soltar(v, DRONE_DESLIZA * 1.5));
                faltan.filter(m => !usadasM.has(m)).forEach(m => quedan.push(this.crearVoz(m, nivel)));
                quedan.forEach(v => v.env.gain.setTargetAtTime(nivel, t, 0.4));
                this.voces = quedan.sort((a, b) => a.midi - b.midi);
                if (this.sub) this.deslizar(this.sub, notas[0] - 12);
            }
            arrancar(notas) {
                this.asegurar();
                if (this.sonando) { this.acorde(notas); return; }
                this.sonando = true;
                const nivel = this.nivelVoz(notas.length);
                this.voces = notas.map(m => this.crearVoz(m, nivel));
                // El sub, solo donde hay altavoces que lo den.
                this.sub = DRONE_LIGERO ? null : this.crearVoz(notas[0] - 12, 0.14, true);
            }
            parar() {
                if (!this.sonando) return;
                this.sonando = false;
                this.voces.forEach(v => this.soltar(v, DRONE_SALE));
                if (this.sub) this.soltar(this.sub, DRONE_SALE);
                this.voces = []; this.sub = null;
            }
        }

        /* --- EL ESTADO ------------------------------------------------------------ */
        function useDrone() {
            const motorRef = useRef(null);
            if (!motorRef.current) {
                motorRef.current = new MotorDrone();
                window.__kharoDrone = motorRef.current;
            }
            const motor = motorRef.current;
            const [config, setConfigCrudo] = useState(cargarDrone);
            const [sonando, setSonando] = useState(false);
            const cfgRef = useRef(config);
            cfgRef.current = config;

            const setConfig = (cambio) => setConfigCrudo(prev => {
                const sig = typeof cambio === "function" ? cambio(prev) : { ...prev, ...cambio };
                guardarDrone(sig);
                return sig;
            });

            useEffect(() => { motor.ajustar(config); }, [config.brillo, config.espacio, config.vol]);
            const clave = notasDrone(config).join(",");
            useEffect(() => { if (motor.sonando) motor.acorde(notasDrone(cfgRef.current)); }, [clave]);
            useEffect(() => () => motor.parar(), []);

            const arrancar = () => { motor.config = cfgRef.current; motor.arrancar(notasDrone(cfgRef.current)); setSonando(true); };
            const parar = () => { motor.parar(); setSonando(false); };
            const alternar = () => (motor.sonando ? parar() : arrancar());

            // Elegir un tipo de los chips, o un acorde cualquiera (el del Taller).
            const ponerTipo = (id) => {
                const t = TIPOS_DRONE.find(x => x.id === id);
                if (t) setConfig({ tipo: t.id, intervalos: t.intervalos, sufijoPropio: null });
            };
            const ponerAcorde = ({ raiz, intervalos, sufijo }) => {
                const lista = [...new Set(intervalos.map(normalizarIntervaloDrone))].sort((a, b) => a - b);
                const t = TIPOS_DRONE.find(x => x.intervalos.join() === lista.join());
                setConfig({ raiz, intervalos: lista, tipo: t ? t.id : "propio", sufijoPropio: t ? null : (sufijo || "") });
            };
            return { config, setConfig, sonando, arrancar, parar, alternar, ponerTipo, ponerAcorde };
        }

        /* --- LA INTERFAZ ---------------------------------------------------------------
         * 0.21 · El rodillo (wireframe aprobado: _trabajo/wireframes/
         * wireframes-drone-pantalla.html, opción 2). Tres piezas en la mesa y
         * una pedalera al lado, como Oído:
         *
         *   <AnilloDrone>   las doce notas FIJAS en un reloj cromático. Tocar
         *                   una casilla la hace raíz. Las notas del acorde, del
         *                   color de su grado, se deslizan por el círculo hasta
         *                   su sitio; los arcos cuentan los semitonos entre una
         *                   y otra. La pegatina del centro suena o para.
         *   <RodilloDrone>  la raíz enorme y debajo la naturaleza del acorde,
         *                   como el selector de fecha del teléfono: rueda,
         *                   arrastre, ↑ ↓ o tocar el renglón.
         *   La pedalera     el acorde nota a nota: Raíz, Quinta, Color, Séptima,
         *                   cada pedal del color del grado que pone; y Sonido.
         *
         * `delTaller`: { raiz, intervalos, sufijo, texto } o null. */
        const mod12 = (n) => ((n % 12) + 12) % 12;
        const ORDEN_RODILLO = ["nota", "quinta", "sus2", "sus4", "mayor", "menor", "7", "m7", "maj7", "m7b5", "dim", "aum"];
        // Con «Avanzado» pisado, el rodillo sigue con las sextas, las add y las extensiones.
        const ORDEN_RODILLO_AVANZADO = [...ORDEN_RODILLO, "6", "m6", "add9", "madd9", "9", "m9", "maj9", "7b9", "7s9", "m11", "maj7s11", "13", "dim7"];
        const ordenRodillo = (avanzado) => avanzado ? ORDEN_RODILLO_AVANZADO : ORDEN_RODILLO;
        // El grado que pone cada perilla del pedal Acorde (su color, el del anillo).
        const DIGITO_PERILLA = { q: "5", c: "3", s: "7", n: "2", o: "4", t: "6" };

        // El papel de cada nota: raíz, color (2 a 4), quinta (♭5 a ♯5), séptima.
        // Y desde la 0.21 las extensiones: novena (13–15), oncena (17–18), trecena (20–21).
        const papelDrone = (k) => k >= 12 ? (k <= 15 ? "n" : k <= 18 ? "o" : "t") : k === 0 ? "r" : k <= 5 ? "c" : k <= 8 ? "q" : "s";
        // «♭3», «5»… y el dígito, que da el color (las alteraciones, el de su dígito).
        const GRADOS_EXTENSION = { 13: "♭9", 14: "9", 15: "♯9", 17: "11", 18: "♯11", 20: "♭13", 21: "13" };
        const DIGITO_EXTENSION = { 13: "2", 14: "2", 15: "2", 17: "4", 18: "4", 20: "6", 21: "6" };
        const gradoDrone = (k, ints) => {
            if (k >= 12) return { t: GRADOS_EXTENSION[k] || "?", d: DIGITO_EXTENSION[k] || "1" };
            const tiene5 = ints.includes(7);
            const t = ["1", "♭2", "2", "♭3", "3", "4", tiene5 ? "♯4" : "♭5", "5", tiene5 ? "♭6" : "♯5", "6", "♭7", "7"][mod12(k)];
            return { t, d: t.replace(/[♭♯]/g, "") };
        };
        const colorGrado = (d) => (DEFAULT_INTERVAL_COLORS && DEFAULT_INTERVAL_COLORS[d]) || "currentColor";
        // El cifrado de un acorde hecho en la pedalera que no es de la lista.
        const sufijoDrone = (todos) => {
            const t = TIPOS_DRONE.find(x => x.intervalos.join() === todos.join());
            if (t) return t.sufijo;
            const i = todos.filter(k => k < 12), ext = todos.filter(k => k >= 12);
            if (ext.length) {
                /* Con séptima, la extensión natural más alta le da el nombre
                 * (G7 + 9 = G9, Dm7 + 11 = Dm11); las alteradas, entre
                 * paréntesis: G7(♭9). Sin séptima: add9, add11, add13. */
                const base = sufijoDrone(i);
                const naturales = ext.filter(k => k === 14 || k === 17 || k === 21);
                const alteradas = ext.filter(k => !naturales.includes(k)).map(k => GRADOS_EXTENSION[k]);
                const tieneSeptima = i.includes(10) || i.includes(11);
                let s = base;
                if (tieneSeptima && naturales.length) {
                    const alta = GRADOS_EXTENSION[Math.max(...naturales)];
                    s = /7/.test(base) ? base.replace("7", alta) : base + alta;
                } else if (naturales.length) s = base + naturales.map(k => "add" + GRADOS_EXTENSION[k]).join("");
                return s + (alteradas.length ? `(${alteradas.join(",")})` : "");
            }
            let s = i.includes(3) ? "m" : i.includes(2) ? "sus2" : i.includes(5) ? "sus4" : "";
            if (i.includes(11)) s += s === "m" ? "(maj7)" : "maj7";
            else if (i.includes(10)) s = s.startsWith("sus") ? "7" + s : s + "7";
            if (i.includes(6)) s += "♭5";
            if (i.includes(8)) s += "♯5";
            if (!i.some(k => k >= 6 && k <= 8) && i.length > 1) s += "(sin 5)";
            return s;
        };
        const RANGO_DRONE = { q: [6, 7, 8], c: [1, 2, 3, 4, 5], s: [9, 10, 11], n: [13, 14, 15], o: [17, 18], t: [20, 21] };
        const elegidoDrone = (ints, id) => { const v = ints.find(k => RANGO_DRONE[id].includes(k)); return v === undefined ? null : v; };
        const PEDALES_DRONE = [
            { id: "q", nombre: "Quinta", txt: "Sostiene el acorde. A 7 semitonos de la raíz: la que más se le parece sin ser ella.",
              op: [{ v: null, l: "SIN", s: "SIN QUINTA" }, { v: 7, l: "5", s: "JUSTA · 7 ST" }, { v: 6, l: "♭5", s: "BAJA · 6 ST" }, { v: 8, l: "♯5", s: "ALTA · 8 ST" }] },
            { id: "c", nombre: "Color", txt: "Mayor o menor: la tercera a 4 o a 3 semitonos. Con la 2 o la 4, queda suspendido.",
              op: [{ v: null, l: "SIN", s: "SIN TERCERA" }, { v: 2, l: "2", s: "SUS2 · 2 ST" }, { v: 3, l: "♭3", s: "MENOR · 3 ST" }, { v: 4, l: "3", s: "MAYOR · 4 ST" }, { v: 5, l: "4", s: "SUS4 · 5 ST" }] },
            { id: "s", nombre: "Séptima", txt: "Tensión. La ♭7 pide moverse; la 7, a un semitono de la raíz, suena suave.",
              op: [{ v: null, l: "SIN", s: "SIN SÉPTIMA" }, { v: 10, l: "♭7", s: "MENOR · 10 ST" }, { v: 11, l: "7", s: "MAYOR · 11 ST" }] },
            // 0.21 · Avanzado: las extensiones, una octava por encima.
            { id: "n", avanzado: true, nombre: "Novena", txt: "La 2, una octava arriba. Abre el acorde sin ensuciarlo. La ♭9 y la ♯9 son tensión de dominante.",
              op: [{ v: null, l: "SIN", s: "SIN NOVENA" }, { v: 14, l: "9", s: "NATURAL · 14 ST" }, { v: 13, l: "♭9", s: "BAJA · 13 ST" }, { v: 15, l: "♯9", s: "ALTA · 15 ST" }] },
            { id: "o", avanzado: true, nombre: "Oncena", txt: "La 4, una octava arriba. En un menor suena abierta; en un mayor choca con la 3, y ahí va la ♯11.",
              op: [{ v: null, l: "SIN", s: "SIN ONCENA" }, { v: 17, l: "11", s: "NATURAL · 17 ST" }, { v: 18, l: "♯11", s: "ALTA · 18 ST" }] },
            { id: "t", avanzado: true, nombre: "Trecena", txt: "La 6, una octava arriba. La 13 le da brillo al dominante; la ♭13, sombra.",
              op: [{ v: null, l: "SIN", s: "SIN TRECENA" }, { v: 21, l: "13", s: "NATURAL · 21 ST" }, { v: 20, l: "♭13", s: "BAJA · 20 ST" }] }
        ];

        // «Qué cambió», en una línea bajo el anillo.
        const fraseCambioDrone = (antes, c) => {
            const semis = (de, a) => { const d = mod12(a - de); return d <= 6 ? `${d} arriba` : `${12 - d} abajo`; };
            const ai = antes.intervalos.join(), ci = c.intervalos.join();
            if (antes.raiz !== c.raiz && ai === ci) return `La forma se desliza de ${NOTAS_ES[antes.raiz]} a ${NOTAS_ES[c.raiz]}.`;
            if (ai === ci) return "";
            const sale = antes.intervalos.filter(k => !c.intervalos.includes(k));
            const entra = c.intervalos.filter(k => !antes.intervalos.includes(k));
            const usados = new Set(), partes = [];
            sale.forEach(k => {
                const par = entra.find(e => !usados.has(e) && papelDrone(e) === papelDrone(k));
                if (par !== undefined) { usados.add(par); partes.push(`${gradoDrone(k, antes.intervalos).t} → ${gradoDrone(par, c.intervalos).t} (${semis(k, par)})`); }
                else partes.push(`sale la ${gradoDrone(k, antes.intervalos).t}`);
            });
            entra.filter(e => !usados.has(e)).forEach(e => partes.push(`entra la ${gradoDrone(e, c.intervalos).t}`));
            return partes.join(" · ");
        };

        /* El anillo. Lo fijo va en JSX; las notas que se deslizan se dibujan a
         * mano en cada cuadro (requestAnimationFrame), como en el wireframe. */
        /* La explicación de una perilla: sale como globo si dejas el ratón
         * encima un momento (o al enfocarla con el teclado), como los rótulos
         * de la 0.9. */
        function AyudaAlPasar({ texto, children }) {
            return (
                <div class="k9-rotulo-al-pasar k21-ayuda">
                    {children}
                    <span class="k9-globo k21-globo" role="tooltip">{texto}</span>
                </div>
            );
        }
        const SVG_NS = "http://www.w3.org/2000/svg";
        function AnilloDrone({ c, sonando, simbolo, onRaiz, onSonar }) {
            const C = 260, RA = 206, RB = 250, RM = 170, RP = 74;
            const ang = (pc) => mod12(pc) * 30;
            const pt = (r, a) => [C + r * Math.sin(a * Math.PI / 180), C - r * Math.cos(a * Math.PI / 180)];
            const vivo = useRef(null);
            const estado = useRef([]);
            const raf = useRef(0);
            const acorde = c.intervalos.map(k => mod12(c.raiz + k));

            useEffect(() => {
                const el = (tag, attrs, padre, texto, estilo) => {
                    const e = document.createElementNS(SVG_NS, tag);
                    for (const k in attrs) e.setAttribute(k, attrs[k]);
                    if (estilo) Object.assign(e.style, estilo);
                    if (texto !== undefined) e.textContent = texto;
                    padre.appendChild(e);
                    return e;
                };
                const m360 = (a) => ((a % 360) + 360) % 360;
                const suave = (x) => x < .5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
                const reduce = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
                const ints = c.intervalos;
                const cuenta = {};
                const meta = ints.map(k => { const p = papelDrone(k), n = (cuenta[p] = (cuenta[p] || 0) + 1); return { papel: p + (n > 1 ? n : ""), a: ang(c.raiz + k), k, op: 1 }; });
                const previo = estado.current;
                const raizAntes = (previo.find(e => e.papel === "r") || { a: ang(c.raiz) }).a;
                const desde = meta.map(m => { const e = previo.find(x => x.papel === m.papel && x.op > .01); return e ? { ...e } : { papel: m.papel, a: raizAntes, k: m.k, op: 0 }; });
                const salen = previo.filter(e => e.op > .01 && !meta.some(m => m.papel === e.papel)).map(e => ({ ...e }));

                const dibujar = () => {
                    const g0 = vivo.current;
                    if (!g0) return;
                    while (g0.firstChild) g0.removeChild(g0.firstChild);
                    const vis = estado.current.filter(e => e.op > .02);
                    const r0 = vis.find(e => e.papel === "r") || vis[0];
                    if (!r0) return;
                    const orden = vis.slice().sort((a, b) => m360(a.a - r0.a) - m360(b.a - r0.a));
                    const RR = RM - 46;
                    orden.forEach((e, j) => {
                        const sig = orden[(j + 1) % orden.length];
                        let span = m360(sig.a - e.a);
                        if (orden.length === 1 || span < .5) span = 360;
                        const op = Math.min(e.op, sig.op);
                        if (span >= 359) el("circle", { cx: C, cy: C, r: RR, class: "k21-anillo__arco" }, g0);
                        else {
                            const [x1, y1] = pt(RR, e.a + 5), [x2, y2] = pt(RR, e.a + span - 5);
                            el("path", { d: `M${x1},${y1} A${RR},${RR} 0 ${span - 10 > 180 ? 1 : 0} 1 ${x2},${y2}`, class: "k21-anillo__arco", opacity: op }, g0);
                        }
                        const [lx, ly] = pt(RR, e.a + span / 2);
                        el("rect", { x: lx - 14, y: ly - 14, width: 28, height: 28, class: "k21-anillo__hueco", opacity: op }, g0);
                        el("text", { x: lx, y: ly + 7, "text-anchor": "middle", class: "k21-anillo__semis", opacity: op }, g0, String(Math.round(span / 30)));
                    });
                    vis.sort((a, b) => (a.papel === "r") - (b.papel === "r")).forEach(e => {
                        const [x, y] = pt(RM, e.a), gr = gradoDrone(e.k, ints);
                        const g = el("g", { opacity: e.op }, g0);
                        el("circle", { cx: x, cy: y, r: e.papel === "r" ? 25 : 21 }, g, undefined, { fill: colorGrado(gr.d) });
                        el("text", { x, y: y + 5, "text-anchor": "middle", class: `k21-anillo__grado${gr.d === "3" ? " k21-anillo__grado--tinta" : ""}` }, g, gr.t);
                    });
                };

                cancelAnimationFrame(raf.current);
                const t0 = performance.now(), DUR = reduce ? 1 : 420;
                const paso = (ahora) => {
                    const x = suave(Math.min(1, (ahora - t0) / DUR));
                    estado.current = meta.map((m, j) => { const d = desde[j], delta = ((m.a - d.a + 540) % 360) - 180; return { papel: m.papel, a: d.a + delta * x, k: m.k, op: d.op + (1 - d.op) * x }; })
                        .concat(salen.map(s => ({ ...s, op: s.op * (1 - x) })));
                    dibujar();
                    if (x < 1) raf.current = requestAnimationFrame(paso);
                    else estado.current = estado.current.filter(e => e.op > .01);
                };
                raf.current = requestAnimationFrame(paso);
                return () => cancelAnimationFrame(raf.current);
            }, [c.raiz, c.intervalos.join()]);

            return (
                <svg class="k21-anillo" viewBox="0 0 520 520" role="group" aria-label="Las doce notas. Toca una para hacerla raíz">
                    {NOTAS_SIMBOLO.map((n, pc) => {
                        const [x1, y1] = pt(RB, ang(pc) - 15), [x2, y2] = pt(RB, ang(pc) + 15), [x3, y3] = pt(RA, ang(pc) + 15), [x4, y4] = pt(RA, ang(pc) - 15);
                        const [tx, ty] = pt((RA + RB) / 2, ang(pc));
                        const enAcorde = acorde.includes(pc);
                        return (
                            <g key={n} class={`k21-casilla${pc === c.raiz ? " k21-casilla--raiz" : enAcorde ? " k21-casilla--acorde" : ""}`}
                               role="button" tabIndex={-1} aria-label={`Raíz ${NOTAS_ES[pc]}`} onClick={() => onRaiz(pc)}>
                                <title>{NOTAS_ES[pc]}</title>
                                <path d={`M${x1},${y1} A${RB},${RB} 0 0 1 ${x2},${y2} L${x3},${y3} A${RA},${RA} 0 0 0 ${x4},${y4} Z`} />
                                <text x={tx} y={ty + 7} textAnchor="middle">{n}</text>
                            </g>
                        );
                    })}
                    {NOTAS_SIMBOLO.map((n, pc) => { const [x, y] = pt(RM, ang(pc)); return <rect key={"p" + n} class="k21-anillo__punto" x={x - 2} y={y - 2} width="4" height="4" />; })}
                    <g ref={vivo} />
                    <g class={`k21-pegatina${sonando ? " k21-pegatina--on" : ""}`} role="button" tabIndex={0}
                       aria-label={sonando ? "Parar el drone (Espacio)" : "Hacer sonar el drone (Espacio)"}
                       onClick={onSonar} onKeyDown={(e) => { if (e.key === "Enter") onSonar(); }}>
                        <circle cx={C} cy={C} r={RP} />
                        <text x={C} y={C + 6} textAnchor="middle" class="k21-pegatina__nombre" style={{ fontSize: simbolo.length > 5 ? 22 : 38 }}>{simbolo}</text>
                        <text x={C} y={C + 32} textAnchor="middle" class="k21-pegatina__accion">{sonando ? "■ PARAR" : "▶ SONAR"}</text>
                    </g>
                </svg>
            );
        }

        /* El rodillo. La tira se mueve con `--k21-pos` (el renglón elegido);
         * cuántos renglones se ven encima del marco lo dice el CSS. */
        function RodilloDrone({ c, simbolo, avanzado, onPaso, onTipo }) {
            const ORDEN = ordenRodillo(avanzado);
            const ref = useRef(null);
            const vivo = useRef(onPaso);
            vivo.current = onPaso;
            const pos = ORDEN.indexOf(c.tipo);
            useEffect(() => {
                const el = ref.current;
                let acumula = 0;
                const alRodar = (e) => { e.preventDefault(); acumula += e.deltaY; if (Math.abs(acumula) > 40) { vivo.current(Math.sign(acumula)); acumula = 0; } };
                el.addEventListener("wheel", alRodar, { passive: false });
                return () => el.removeEventListener("wheel", alRodar);
            }, []);
            const y0 = useRef(null);
            const alto = () => { const it = ref.current && ref.current.querySelector(".k21-rodillo__it"); return it ? it.getBoundingClientRect().height : 50; };
            return (
                <div class="k21-rodillo-caja">
                    <span class="k21-rot">Raíz · toca el anillo</span>
                    <span class="k21-rodillo-raiz" aria-live="polite">{NOTAS_ES[c.raiz]}</span>
                    <div ref={ref} class="k21-rodillo" tabIndex={0} role="listbox" aria-label="Naturaleza del acorde (↑ ↓)"
                         style={{ "--k21-pos": pos < 0 ? -1 : pos }}
                         onPointerDown={(e) => { y0.current = e.clientY; }}
                         onPointerMove={(e) => {
                             if (y0.current === null || !(e.buttons & 1)) return;
                             const d = e.clientY - y0.current, h = alto() * .8;
                             if (Math.abs(d) > h) { if (!e.currentTarget.hasPointerCapture(e.pointerId)) e.currentTarget.setPointerCapture(e.pointerId); onPaso(d > 0 ? -1 : 1); y0.current = e.clientY; }
                         }}
                         onPointerUp={() => { y0.current = null; }} onPointerCancel={() => { y0.current = null; }}>
                        <div class="k21-rodillo__marco" aria-hidden={pos >= 0}>
                            {/* Un acorde que no está en el rodillo (del Taller o de la pedalera): su cifrado, en el marco. */}
                            {pos < 0 && <span class="k21-rodillo__propio">{c.sufijoPropio || simbolo}</span>}
                        </div>
                        <div class="k21-rodillo__tira">
                            {ORDEN.map(id => {
                                const t = TIPOS_DRONE.find(x => x.id === id);
                                const es = c.tipo === id;
                                return (
                                    <div key={id} role="option" aria-selected={es} class={`k21-rodillo__it${es ? " k21-rodillo__it--es" : ""}`} onClick={() => onTipo(id)}>
                                        <span>{t.chip}<small>{t.intervalos.map(k => gradoDrone(k, t.intervalos).t).join(" ")}</small></span>
                                    </div>
                                );
                            })}
                            {!avanzado && <div class="k21-rodillo__mas" aria-hidden="true">¿Más acordes? Pisa Avanzado en la pedalera</div>}
                        </div>
                    </div>
                    <span class="k21-rot">Rueda · arrastra · ↑ ↓</span>
                </div>
            );
        }

        function Drone({ d, delTaller }) {
            const { config: c, setConfig } = d;
            const { nombre, simbolo } = nombreDrone(c);
            const [hoja, setHoja] = useState(false);

            const paso = (k) => setConfig(prev => ({ ...prev, raiz: mod12(prev.raiz + k) }));
            const pasoTipo = (s) => {
                const ORDEN = ordenRodillo(!!c.avanzado);
                const k = ORDEN.indexOf(c.tipo);
                const j = k < 0 ? (s > 0 ? 0 : ORDEN.length - 1) : Math.min(ORDEN.length - 1, Math.max(0, k + s));
                if (ORDEN[j] !== c.tipo) d.ponerTipo(ORDEN[j]);
            };
            // Un pedal cambia una nota; el resto del acorde se queda.
            const construir = (id, v) => {
                const a = {};
                Object.keys(RANGO_DRONE).forEach(r => { a[r] = elegidoDrone(c.intervalos, r); });
                a[id] = v;
                const lista = [0, ...Object.keys(RANGO_DRONE).map(r => a[r])].filter(x => x !== null);
                d.ponerAcorde({ raiz: c.raiz, intervalos: lista, sufijo: sufijoDrone([...lista].sort((x, y) => x - y)) });
            };

            // Qué cambió respecto al acorde de antes.
            const antes = useRef({ raiz: c.raiz, intervalos: c.intervalos });
            const [frase, setFrase] = useState("");
            useEffect(() => {
                setFrase(fraseCambioDrone(antes.current, c));
                antes.current = { raiz: c.raiz, intervalos: c.intervalos };
            }, [c.raiz, c.intervalos.join()]);

            const vivo = useRef(null);
            vivo.current = { d, paso, pasoTipo };
            useEffect(() => {
                const alPulsar = (e) => {
                    const foco = document.activeElement;
                    if (foco && (foco.tagName === "INPUT" || foco.tagName === "TEXTAREA" || foco.tagName === "SELECT" || foco.isContentEditable)) return;
                    if (e.ctrlKey || e.metaKey || e.altKey) return;
                    if (foco && (foco.getAttribute("role") === "slider" || foco.getAttribute("role") === "radio")) return;
                    if (e.key === " ") { if (foco && foco.tagName === "BUTTON") return; e.preventDefault(); vivo.current.d.alternar(); }
                    else if (e.key === "ArrowLeft" || e.key === "ArrowRight") { e.preventDefault(); vivo.current.paso(e.key === "ArrowRight" ? 1 : -1); }
                    else if (e.key === "ArrowUp" || e.key === "ArrowDown") { e.preventDefault(); vivo.current.pasoTipo(e.key === "ArrowDown" ? 1 : -1); }
                    else if (e.key === "Escape") setHoja(false);
                };
                window.addEventListener("keydown", alPulsar);
                return () => window.removeEventListener("keydown", alPulsar);
            }, []);

            // 0.21 · Avanzado: las extensiones. Al apagarlo se quitan (no quedan notas escondidas).
            const avanzado = !!c.avanzado;
            const alternarAvanzado = () => {
                if (avanzado && c.intervalos.some(k => k >= 12)) {
                    const lista = c.intervalos.filter(k => k < 12);
                    d.ponerAcorde({ raiz: c.raiz, intervalos: lista, sufijo: sufijoDrone(lista) });
                }
                setConfig({ avanzado: !avanzado });
            };

            const pedalera = (
                <aside class={`k6-inspector k11-pedalera k14-pedalera k21-pedalera${hoja ? " k14-pedalera--abierta" : ""}`} aria-label="Pedalera del drone">
                    <div class="k6-inspector__cabeza k14-pedalera__cabeza">
                        <div>
                            <h2 class="k6-inspector__titulo">Pedalera</h2>
                            <p class="k8-pedalera-titulo__sub">Drone · el acorde nota a nota</p>
                        </div>
                        <BotonIcono icono="cerrar" etiqueta="Cerrar la pedalera" onClick={() => setHoja(false)} className="k14-solo-movil" />
                    </div>
                    <div class="k6-inspector__cuerpo">
                        <div class="k6-pedalera">
                            <div class="k6-rack">
                                <Pedal id="drone-raiz" nombre="Raíz" led={true} ancho>
                                    <div class="k21-perillas k21-perillas--raiz">
                                        <AyudaAlPasar texto="Sobre ella se apoya todo. También la eliges tocando el anillo.">
                                            <PerillaTonica etiqueta="Raíz" valor={c.raiz} nombres={NOTAS_SIMBOLO} onCambio={(n) => setConfig({ raiz: n })} />
                                        </AyudaAlPasar>
                                    </div>
                                </Pedal>
                                {/* El acorde nota a nota: una perilla por nota; «Avanzado» destapa las extensiones y sus acordes en el rodillo. */}
                                <Pedal id="drone-acorde" nombre="Acorde" sub={avanzado ? "Con 9, 11 y 13" : "Quinta, tercera y séptima"} led={avanzado} ancho
                                       pisador={<Pisador etiqueta="Avanzado" activo={avanzado} onPisar={alternarAvanzado}
                                                         ayuda={avanzado ? "Quitar novenas, oncenas y trecenas" : "Novenas, oncenas, trecenas y más acordes en el rodillo"} />}>
                                    <div class="k21-perillas">
                                        {PEDALES_DRONE.filter(P => avanzado || !P.avanzado).map(P => {
                                            const v = elegidoDrone(c.intervalos, P.id);
                                            const i = Math.max(0, P.op.findIndex(o => o.v === v));
                                            const o = P.op[i];
                                            const dig = DIGITO_PERILLA[P.id];
                                            return (
                                                <AyudaAlPasar key={P.id} texto={`${P.txt} Ahora: ${o.s.toLowerCase()}.`}>
                                                    <div class={`k21-perilla${v === null ? " k21-perilla--sin" : ""}${dig === "3" ? " k21-perilla--tinta" : ""}`}
                                                         style={{ "--k21-grado": colorGrado(dig) }}>
                                                        <Perilla etiqueta={P.nombre} valor={i} min={0} max={P.op.length - 1} paso={1}
                                                                 formato={(k) => P.op[k].l} onCambio={(k) => construir(P.id, P.op[k].v)} />
                                                    </div>
                                                </AyudaAlPasar>
                                            );
                                        })}
                                    </div>
                                </Pedal>
                                <Pedal id="drone-sonido" nombre="Sonido" led={d.sonando} ancho>
                                    <div class="k21-sonido">
                                        <Conmutador etiqueta="Registro" rotulo="Registro" valor={c.registro} onCambio={(id) => setConfig({ registro: id })}
                                                    opciones={[{ id: "grave", label: "Grave" }, { id: "medio", label: "Medio" }]} />
                                        <Perilla etiqueta="Brillo" valor={Math.round(c.brillo * 100)} min={0} max={100} paso={1} formato={(v) => `${v}`} onCambio={(v) => setConfig({ brillo: v / 100 })} />
                                        <Perilla etiqueta="Espacio" valor={Math.round(c.espacio * 100)} min={0} max={100} paso={1} formato={(v) => `${v}`} onCambio={(v) => setConfig({ espacio: v / 100 })} />
                                        <Perilla etiqueta="Volumen" valor={Math.round(c.vol * 100)} min={0} max={100} paso={1} formato={(v) => `${v} %`} onCambio={(v) => setConfig({ vol: v / 100 })} />
                                    </div>
                                </Pedal>
                            </div>
                        </div>
                    </div>
                </aside>
            );

            return (
                <div class="k14 k14--pedalera k21">
                    <section class="k14-mesa k21-mesa" aria-label={`Drone · ${nombre}`}>
                        <div class="k21-mesa__cabeza">
                            <h2 class="k21-titulo">Drone</h2>
                        </div>
                        <div class="k14-mesa__botones">
                            <button type="button" class="k14-mesa__boton k14-solo-movil" onClick={() => setHoja(true)} aria-label="Abrir la pedalera">
                                <Icono nombre="panel" tam={18} />
                            </button>
                        </div>
                        <div class="k21-escena">
                            <RodilloDrone c={c} simbolo={simbolo} avanzado={!!c.avanzado} onPaso={pasoTipo} onTipo={(id) => d.ponerTipo(id)} />
                            <div class="k21-anillo-caja">
                                <AnilloDrone c={c} sonando={d.sonando} simbolo={simbolo} onRaiz={(pc) => setConfig({ raiz: pc })} onSonar={d.alternar} />
                                <p class="k21-cambio" aria-live="polite">{frase || " "}</p>
                            </div>
                        </div>
                    </section>
                    {pedalera}
                    {hoja && <div class="k14-velo k14-solo-movil" onClick={() => setHoja(false)} aria-hidden="true" />}
                </div>
            );
        }
