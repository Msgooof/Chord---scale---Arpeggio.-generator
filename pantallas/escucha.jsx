        /* =====================================================================
         * 0.14 · ESCUCHA (tercera vuelta)
         *
         * Conectas la guitarra a una interfaz de audio y el mástil enseña lo
         * que tocas: la nota encendida donde la pisaste y, si es un acorde,
         * su nombre. Tiene también un afinador. Va encima del Drone.
         *
         *   MotorEscucha  la entrada y el análisis. AudioContext PROPIO; no
         *                 devuelve el sonido a los altavoces.
         *   useEscucha    el estado (guardado en `kharo.escucha.v1`). Vive en
         *                 App: sigue escuchando al cambiar de sección.
         *   <Escucha>     la interfaz: pestañas Mástil y Afinador.
         *
         * Tercera vuelta, con la guitarra de Carlos: las notas salían en el
         * sitio equivocado del mástil y parpadeaban o llegaban tarde. El
         * sistema se rehízo entero:
         *
         *   · Captura continua (AudioWorklet): cada 512 muestras (~11 ms) llega
         *     un trozo y se analiza. Antes se miraba una vez por cuadro de
         *     pantalla, y si el navegador frenaba la pantalla, frenaba el oído.
         *   · Notas como EVENTOS, no como fotos: una nota nace en el ataque
         *     (o cuando la altura cambia y se sostiene, para los ligados) y
         *     vive hasta que se apaga, con 90 ms de sostén para que un cuadro
         *     dudoso no la borre. Eso quita el parpadeo.
         *   · YIN sobre la señal diezmada a ~16 kHz (ventana de 32 ms en vez
         *     de 43) y afinado luego a la frecuencia completa: más rápido y
         *     más fino (sirve también para el afinador).
         *   · La cuerda: «Enséñale tu guitarra». Cada cuerda tiene su huella:
         *     su inarmonicidad (los armónicos de una cuerda real suben un poco
         *     más de la cuenta, y cuánto depende del grosor, del entorchado y
         *     del largo que vibra, o sea, del traste) y su timbre. Se calibra
         *     tocando cada cuerda al aire y en el traste 12; después, a los
         *     ~180 ms de cada nota, se mide su huella y se elige la cuerda
         *     que mejor encaja, sumando lo cerca que está de la mano.
         *   · Motor «Preciso»: la red Basic Pitch (Spotify, Apache 2.0, en
         *     vendor/basic-pitch) mira los últimos 2 s y dice qué notas
         *     suenan. Es mejor con los acordes y las octavas; llega ~0,2 s
         *     más tarde. Las notas sueltas siguen saliendo con YIN.
         * ===================================================================== */

        const ESCUCHA_CLAVE = "kharo.escucha.v1";
        const HUELLA_CLAVE = "kharo.escucha.huella.v1";
        const ESCUCHA_POR_DEFECTO = {
            deviceId: "",
            canal: "mezcla",        // "1" | "2" | "mezcla"
            puerta: 0.35,           // 0–1 → de −70 a −20 dBFS
            permanencia: 600,       // ms que una nota sigue en pantalla al soltarla
            etiqueta: "nota",       // "nota" | "grado"
            trastes: 7,             // los que se ven a la vez
            motor: "rapido",        // "rapido" | "preciso"
            pestana: "mastil",      // "mastil" | "afinador"
            afinador: "taller",     // "taller" | "cromatico" | "<instrumento>|<n.º de afinación>"
            refLa: 440              // Hz del La4 del afinador
        };
        const cargarEscucha = () => {
            let g = null;
            try { g = JSON.parse(localStorage.getItem(ESCUCHA_CLAVE) || "null"); } catch (e) { g = null; }
            const c = { ...ESCUCHA_POR_DEFECTO, ...(g && typeof g === "object" ? g : {}) };
            if (!["1", "2", "mezcla"].includes(c.canal)) c.canal = "mezcla";
            if (!["nota", "grado"].includes(c.etiqueta)) c.etiqueta = "nota";
            if (!["rapido", "preciso"].includes(c.motor)) c.motor = "rapido";
            if (!["mastil", "afinador"].includes(c.pestana)) c.pestana = "mastil";
            if (typeof c.afinador !== "string") c.afinador = "taller";
            c.puerta = Math.min(1, Math.max(0, Number(c.puerta) || 0));
            c.permanencia = Math.min(3000, Math.max(0, Math.round(Number(c.permanencia) || 0)));
            c.trastes = Math.min(12, Math.max(4, Math.round(Number(c.trastes) || 7)));
            c.refLa = Math.min(450, Math.max(430, Math.round(Number(c.refLa) || 440)));
            if (typeof c.deviceId !== "string") c.deviceId = "";
            return c;
        };
        const guardarEscucha = (c) => { try { localStorage.setItem(ESCUCHA_CLAVE, JSON.stringify(c)); } catch (e) {} };

        // Las huellas se guardan por afinación: otra afinación, otra calibración.
        const leerHuellas = () => { try { return JSON.parse(localStorage.getItem(HUELLA_CLAVE) || "{}") || {}; } catch (e) { return {}; } };
        const guardarHuellas = (h) => { try { localStorage.setItem(HUELLA_CLAVE, JSON.stringify(h)); } catch (e) {} };

        const NOTAS_ESCUCHA = ["C", "C♯", "D", "D♯", "E", "F", "F♯", "G", "G♯", "A", "A♯", "B"];
        const NOTAS_ESCUCHA_ES = ["Do", "Do♯", "Re", "Re♯", "Mi", "Fa", "Fa♯", "Sol", "Sol♯", "La", "La♯", "Si"];
        const midiDeHz = (f, la = 440) => 69 + 12 * Math.log2(f / la);
        const hzDeMidi = (m, la = 440) => la * Math.pow(2, (m - 69) / 12);
        const umbralDePuerta = (p) => Math.pow(10, (-70 + 50 * p) / 20);
        const bonito = (txt) => String(txt).replace(/#/g, "♯");
        const pcDe = (n) => ((n % 12) + 12) % 12;
        const nombreMidi = (m) => NOTAS_ESCUCHA[pcDe(m)] + (Math.floor(m / 12) - 1);
        const potencia2 = (n) => { let p = 256; while (p < n) p *= 2; return p; };
        const ordinalCuerda = (bases, s) => `${bases.length - s}.ª`;   // s = 0 es la más grave

        /* --- YIN -------------------------------------------------------------
         * La función de diferencia normalizada: el primer mínimo por debajo
         * del umbral es el periodo. `claridad` (0–1) dice cuánto se parece la
         * señal a una sola nota; un acorde da claridades bajas. Devuelve el
         * periodo en muestras para poder afinarlo luego a la frecuencia
         * completa. */
        function yin(buf, sr, fmin, fmax) {
            const tauMax = Math.min(Math.floor(sr / fmin), Math.floor(buf.length / 2) - 1);
            const tauMin = Math.max(2, Math.floor(sr / fmax));
            const W = buf.length - tauMax - 1;
            const d = new Float32Array(tauMax + 2);
            for (let tau = 1; tau <= tauMax + 1; tau++) {
                let suma = 0;
                for (let j = 0; j < W; j++) { const x = buf[j] - buf[j + tau]; suma += x * x; }
                d[tau] = suma;
            }
            let acum = 0;
            const cm = new Float32Array(tauMax + 2); cm[0] = 1;
            for (let tau = 1; tau <= tauMax + 1; tau++) { acum += d[tau]; cm[tau] = acum > 0 ? d[tau] * tau / acum : 1; }
            let tau = -1;
            for (let t = tauMin; t < tauMax; t++) {
                if (cm[t] < 0.15) {
                    while (t + 1 < tauMax && cm[t + 1] < cm[t]) t++;
                    tau = t; break;
                }
            }
            if (tau < 0) {
                let mejor = tauMin;
                for (let t = tauMin; t < tauMax; t++) if (cm[t] < cm[mejor]) mejor = t;
                tau = mejor;
            }
            const a = cm[tau - 1], b = cm[tau], c = cm[tau + 1];
            const den = a - 2 * b + c;
            const fino = den !== 0 ? tau + (a - c) / (2 * den) : tau;
            return { periodo: fino, f: sr / fino, claridad: Math.max(0, Math.min(1, 1 - b)) };
        }
        /* Afinar el periodo a la frecuencia completa: la función de diferencia
         * solo alrededor de lo que dijo YIN diezmado. Barato y fino. */
        function afinarPeriodo(buf, periodoAprox, margen) {
            const t0 = Math.max(2, Math.floor(periodoAprox - margen)), t1 = Math.ceil(periodoAprox + margen);
            const W = buf.length - t1 - 1;
            if (W < periodoAprox * 2) return periodoAprox;
            const dif = (tau) => { let s = 0; for (let j = 0; j < W; j++) { const x = buf[j] - buf[j + tau]; s += x * x; } return s; };
            let mejor = t0, dm = Infinity;
            const tabla = {};
            for (let t = t0; t <= t1; t++) { tabla[t] = dif(t); if (tabla[t] < dm) { dm = tabla[t]; mejor = t; } }
            const a = tabla[mejor - 1] !== undefined ? tabla[mejor - 1] : dif(mejor - 1);
            const c = tabla[mejor + 1] !== undefined ? tabla[mejor + 1] : dif(mejor + 1);
            const den = a - 2 * dm + c;
            return den > 0 ? mejor + (a - c) / (2 * den) : mejor;
        }

        /* --- VARIAS NOTAS A LA VEZ (motor rápido) -------------------------------------
         * `mags`: magnitudes lineales del espectro. Para cada nota candidata
         * se suman sus primeros armónicos; la que más suma gana, se apagan
         * sus armónicos y se busca la siguiente. */
        function notasDelEspectro(mags, binHz, midiMin, midiMax) {
            const m = Float32Array.from(mags);
            const pico = (f) => {
                const c = f / binHz, ancho = Math.max(1, c * 0.025);
                let mx = 0;
                for (let k = Math.max(0, Math.floor(c - ancho)); k <= Math.min(m.length - 1, Math.ceil(c + ancho)); k++) if (m[k] > mx) mx = m[k];
                return mx;
            };
            const apagar = (f) => {
                const c = f / binHz, ancho = Math.max(1, c * 0.03);
                for (let k = Math.max(0, Math.floor(c - ancho)); k <= Math.min(m.length - 1, Math.ceil(c + ancho)); k++) m[k] *= 0.1;
            };
            let maximo = 0;
            for (let k = 0; k < m.length; k++) if (m[k] > maximo) maximo = m[k];
            if (maximo <= 0) return [];
            const notas = [];
            let primera = 0;
            for (let vuelta = 0; vuelta < 6; vuelta++) {
                let mejor = null;
                for (let n = midiMin; n <= midiMax; n++) {
                    if (notas.some(x => x.midi === n)) continue;
                    const f0 = hzDeMidi(n);
                    const fund = pico(f0);
                    if (fund < maximo * 0.1) continue;
                    let s = 0;
                    for (let h = 1; h <= 6; h++) { const fh = f0 * h; if (fh / binHz >= m.length) break; s += pico(fh) / Math.sqrt(h); }
                    if (!mejor || s > mejor.s) mejor = { midi: n, s };
                }
                if (!mejor) break;
                if (vuelta === 0) primera = mejor.s;
                else if (mejor.s < primera * 0.3) break;
                notas.push(mejor);
                const f0 = hzDeMidi(mejor.midi);
                for (let h = 1; h <= 8; h++) apagar(f0 * h);
            }
            return notas.map(x => x.midi).sort((a, b) => a - b);
        }

        /* --- LA HUELLA DE UNA NOTA -------------------------------------------------
         * Sobre el espectro en dB: se buscan los armónicos k = 1…16 donde una
         * cuerda real los pone, f_k = k·f0·√(1 + B·k²), y se ajusta B por
         * mínimos cuadrados: (f_k / k)² = f0² + f0²·B·k² es una recta en k².
         * B (la inarmonicidad) crece con el grosor de la cuerda y al acortarla
         * (cada traste); el timbre son los dB de los 8 primeros armónicos. */
        function medirHuella(db, binHz, f0) {
            const nyq = db.length * binHz;
            const K = Math.min(16, Math.floor(Math.min(5000, nyq * 0.9) / f0));
            if (K < 5) return null;
            let maxDb = -Infinity;
            for (let i = 0; i < db.length; i++) if (db[i] > maxDb) maxDb = db[i];
            let B = 0, f0e = f0, partes = [];
            for (let vuelta = 0; vuelta < 3; vuelta++) {
                partes = [];
                for (let k = 1; k <= K; k++) {
                    const fe = k * f0e * Math.sqrt(1 + B * k * k);
                    const c = fe / binHz, ancho = Math.max(2, c * 0.012);
                    let iMax = -1, vMax = -Infinity;
                    for (let i = Math.max(1, Math.floor(c - ancho)); i <= Math.min(db.length - 2, Math.ceil(c + ancho)); i++) if (db[i] > vMax) { vMax = db[i]; iMax = i; }
                    if (iMax < 0 || vMax < maxDb - 55) continue;
                    const a = db[iMax - 1], b = db[iMax], cc = db[iMax + 1];
                    const den = a - 2 * b + cc;
                    const delta = den !== 0 ? 0.5 * (a - cc) / den : 0;
                    partes.push({ k, f: (iMax + delta) * binHz, a: b - 0.25 * (a - cc) * delta });
                }
                if (partes.length < 5) return null;
                // Recta ponderada por la fuerza de cada armónico.
                let sw = 0, sx = 0, sy = 0, sxx = 0, sxy = 0;
                partes.forEach(p => {
                    const w = Math.pow(10, (p.a - maxDb) / 20), x = p.k * p.k, y = Math.pow(p.f / p.k, 2);
                    sw += w; sx += w * x; sy += w * y; sxx += w * x * x; sxy += w * x * y;
                });
                const den = sw * sxx - sx * sx;
                if (den <= 0) return null;
                const pendiente = (sw * sxy - sx * sy) / den, corte = (sy - pendiente * sx) / sw;
                if (corte <= 0) return null;
                f0e = Math.sqrt(corte);
                B = Math.min(0.01, Math.max(1e-7, pendiente / corte));
            }
            const timbre = [];
            for (let k = 1; k <= 8; k++) { const p = partes.find(x => x.k === k); timbre.push(p ? p.a : maxDb - 60); }
            const tope = Math.max(...timbre);
            return { B, timbre: timbre.map(x => Math.max(-40, x - tope)), n: partes.length };
        }
        const mediana = (xs) => { const o = xs.slice().sort((a, b) => a - b); return o.length ? o[Math.floor(o.length / 2)] : null; };
        // Lo que se espera de la cuerda s en el traste f, según la calibración.
        function huellaEsperada(cal, f) {
            // Una cuerda con solo una de las dos medidas (se saltó la otra).
            if (!cal.t0 || !cal.t12) {
                const t1 = cal.t0 || cal.t12, B1 = cal.t0 ? cal.B0 : cal.B12, f1 = cal.t0 ? 0 : 12;
                return { lnB: B1 ? Math.log(B1) + (f - f1) * Math.LN2 / 6 : null, timbre: t1 };
            }
            const t = Math.max(0, Math.min(1.6, f / 12));
            const lnB = cal.B0 && cal.B12 ? Math.log(cal.B0) + (Math.log(cal.B12) - Math.log(cal.B0)) * f / 12 : (cal.B0 ? Math.log(cal.B0) + f * Math.LN2 / 6 : null);
            const timbre = cal.t0.map((x, i) => x + ((cal.t12 ? cal.t12[i] : x) - x) * Math.min(1, t));
            return { lnB, timbre };
        }
        // Cuánto NO encaja una huella medida con la esperada (0 = perfecto).
        function desajuste(medida, esperada) {
            let c = 0;
            if (esperada.lnB !== null && medida.B) c += Math.pow((Math.log(medida.B) - esperada.lnB) / 0.45, 2);
            let dt = 0;
            for (let i = 0; i < 8; i++) dt += Math.abs(medida.timbre[i] - esperada.timbre[i]);
            c += Math.pow(dt / 8 / 6, 2);
            return c;
        }

        /* --- DÓNDE SE PISÓ -------------------------------------------------------------
         * `bases`: el MIDI de cada cuerda al aire (s = 0 la más grave).
         * Una nota sola: el sitio más cercano a la mano (y, si hay huella,
         * el de la cuerda que suena así). Un acorde: una nota por cuerda, con
         * la menor abertura posible y cerca de la mano. */
        const sitiosDe = (midi, bases, maxTraste, ventana) => {
            const todos = bases.map((b, s) => ({ s, abs: midi - b })).filter(p => p.abs >= 0 && p.abs <= maxTraste);
            if (ventana && ventana.fija) {
                const dentro = todos.filter(p => p.abs === 0 || (p.abs >= ventana.inicio && p.abs < ventana.inicio + ventana.cuantos));
                if (dentro.length) return dentro;
            }
            return todos;
        };
        const costeMano = (p, mano) => p.abs === 0 ? (mano <= 5 ? 0.5 : mano * 0.8) : Math.abs(p.abs - mano);
        function colocarAcorde(midis, bases, maxTraste, mano, ventana) {
            const opciones = midis.map(m => sitiosDe(m, bases, maxTraste, ventana)).filter(o => o.length);
            let mejor = null;
            const elegido = [];
            const usadas = new Set();
            const probar = (i) => {
                if (i === opciones.length) {
                    const pisadas = elegido.filter(p => p.abs > 0).map(p => p.abs);
                    const abre = pisadas.length ? Math.max(...pisadas) - Math.min(...pisadas) : 0;
                    const centro = pisadas.length ? pisadas.reduce((a, b) => a + b, 0) / pisadas.length : 0;
                    const coste = abre * 2 + (abre > 4 ? 30 : 0) + Math.abs(centro - mano) * 0.5;
                    if (!mejor || coste < mejor.coste) mejor = { coste, sitios: elegido.slice() };
                    return;
                }
                for (const p of opciones[i]) {
                    if (usadas.has(p.s)) continue;
                    usadas.add(p.s); elegido.push(p);
                    probar(i + 1);
                    elegido.pop(); usadas.delete(p.s);
                }
            };
            probar(0);
            return mejor ? mejor.sitios : [];
        }

        // La captura: un AudioWorklet que manda trozos de 512 muestras.
        const CODIGO_CAPTURA = `
            class CapturaKharo extends AudioWorkletProcessor {
                constructor() { super(); this.b = new Float32Array(512); this.n = 0; }
                process(entradas) {
                    const c = entradas[0] && entradas[0][0];
                    if (c) for (let i = 0; i < c.length; i++) {
                        this.b[this.n++] = c[i];
                        if (this.n === 512) { this.port.postMessage(this.b.slice(0)); this.n = 0; }
                    }
                    return true;
                }
            }
            registerProcessor("captura-kharo", CapturaKharo);`;

        const cargarScript = (src) => new Promise((ok, mal) => {
            if ([...document.scripts].some(s => s.src && s.src.endsWith(src))) { ok(); return; }
            const s = document.createElement("script");
            s.src = src; s.onload = () => ok(); s.onerror = () => mal(new Error("No se pudo cargar " + src));
            document.head.appendChild(s);
        });

        /* --- EL MOTOR -------------------------------------------------------------------
         * `vista` es lo que pinta el Mástil:
         *   notas    [{ s, abs, midi, hasta, suena }] lo que está o estuvo encendido
         *   acorde   { nombre, raiz, cuando } el último reconocido (o null)
         *   suelta   { midi, nombre, cents } la nota sola que suena (o null)
         *   nivel    0–1, para el medidor
         *   mano     el traste alrededor del que se está tocando
         * `afina` es lo que pinta el Afinador: { f, midi, cents, claridad }. */
        const SOSTEN_MS = 90;
        const CAL_MUESTRAS = 4;
        class MotorEscucha {
            constructor() {
                this.ctx = null;
                this.stream = null;
                this.activo = false;
                this.config = ESCUCHA_POR_DEFECTO;
                this.instrumento = { bases: [40, 45, 50, 55, 59, 64], maxTraste: 22 };
                this.ventana = { inicio: 1, cuantos: 7, fija: false };
                this.afinador = null;        // { bases | null, refLa } cuando la pestaña es Afinador
                this.vista = { notas: [], acorde: null, suelta: null, nivel: 0, mano: 3, abierta: false };
                this.afina = null;
                this.diag = null;
                this.red = null; this.redEstado = "apagada"; this.redNotas = null; this.redMs = 0;
                this.calibracion = null;     // { s, traste, muestras, hecho } mientras se calibra
                this.reiniciar();
            }
            reiniciar() {
                this.voz = null;             // la nota sola que suena: { midi, f, desde, ultima, sitio, medidas, refinada }
                this.pendiente = null;       // una altura nueva que aún no se ha sostenido
                this.acordeVivo = null;      // { midis, desde, ultima }
                this.historia = [];
                this.envolvente = [];        // dB de los últimos trozos, para los ataques
                this.ultimoAtaque = -1e9;
                this.pocaClaridad = 0;       // trozos seguidos con claridad de acorde
                this.trozos = 0;
                this.suavizado = [];
            }
            asegurarContexto(sampleRate) {
                if (this.ctx && sampleRate && this.ctx.sampleRate !== sampleRate) {
                    try { this.ctx.close(); } catch (e) {}
                    this.ctx = null; this.listo = null;
                }
                if (!this.ctx) {
                    const AC = window.AudioContext || window.webkitAudioContext;
                    const op = { latencyHint: "interactive" };
                    if (sampleRate) op.sampleRate = sampleRate;
                    try { this.ctx = new AC(op); } catch (e) { this.ctx = new AC(); }
                    const ctx = this.ctx;
                    const sr = ctx.sampleRate;
                    this.entrada = ctx.createGain();
                    // Fuera el zumbido de la red y la continua (se ajusta al instrumento).
                    this.pasoAlto = ctx.createBiquadFilter();
                    this.pasoAlto.type = "highpass"; this.pasoAlto.frequency.value = 60; this.pasoAlto.Q.value = 0.7;
                    this.entrada.connect(this.pasoAlto);
                    this.espectro = ctx.createAnalyser(); this.espectro.fftSize = 8192; this.espectro.smoothingTimeConstant = 0;
                    this.espectro.minDecibels = -130; this.espectro.maxDecibels = 0;
                    this.pasoAlto.connect(this.espectro);
                    this.bufF = new Float32Array(this.espectro.frequencyBinCount);
                    // El anillo: los últimos 2,5 s de audio, para YIN y para la red.
                    this.anillo = new Float32Array(Math.ceil(sr * 2.5));
                    this.escritas = 0;
                    this.mudo = ctx.createGain(); this.mudo.gain.value = 0; this.mudo.connect(ctx.destination);
                    // Un medidor por canal, para saber por cuál entra la guitarra.
                    this.porCanal = [0, 1].map(() => { const a = ctx.createAnalyser(); a.fftSize = 1024; return a; });
                    this.bufC = new Float32Array(1024);
                    this.listo = this.montarCaptura();
                }
                if (this.ctx.state === "suspended") this.ctx.resume();
                return this.listo;
            }
            async montarCaptura() {
                const alLlegar = (trozo) => this.alLlegar(trozo);
                try {
                    const url = URL.createObjectURL(new Blob([CODIGO_CAPTURA], { type: "application/javascript" }));
                    await this.ctx.audioWorklet.addModule(url);
                    this.captura = new AudioWorkletNode(this.ctx, "captura-kharo", { numberOfInputs: 1, numberOfOutputs: 1, channelCount: 1, channelCountMode: "explicit" });
                    this.captura.port.onmessage = (ev) => alLlegar(ev.data);
                } catch (e) {
                    // Sin AudioWorklet (navegadores viejos): el procesador de siempre.
                    this.captura = this.ctx.createScriptProcessor(512, 1, 1);
                    this.captura.onaudioprocess = (ev) => alLlegar(ev.inputBuffer.getChannelData(0).slice(0));
                }
                this.pasoAlto.connect(this.captura);
                this.captura.connect(this.mudo);
            }
            alLlegar(trozo) {
                const n = this.anillo.length;
                for (let i = 0; i < trozo.length; i++) this.anillo[(this.escritas + i) % n] = trozo[i];
                this.escritas += trozo.length;
                if (this.activo) {
                    try { this.paso(); } catch (e) { console.error("[Escucha]", e); }
                }
            }
            // Las últimas `cuantas` muestras, en orden.
            ultimas(cuantas, salida) {
                const n = this.anillo.length, out = salida || new Float32Array(cuantas);
                const desde = this.escritas - cuantas;
                for (let i = 0; i < cuantas; i++) { const k = desde + i; out[i] = k < 0 ? 0 : this.anillo[k % n]; }
                return out;
            }
            async dispositivos() {
                try {
                    const lista = await navigator.mediaDevices.enumerateDevices();
                    return lista.filter(d => d.kind === "audioinput").map((d, i) => ({ id: d.deviceId, nombre: d.label || `Entrada ${i + 1}` }));
                } catch (e) { return []; }
            }
            conectarFuente(fuente) {
                if (this.fuente) { try { this.fuente.disconnect(); } catch (e) {} }
                if (this.divisor) { try { this.divisor.disconnect(); } catch (e) {} this.divisor = null; }
                if (this.divCanales) { try { this.divCanales.disconnect(); } catch (e) {} }
                this.fuente = fuente;
                this.divCanales = this.ctx.createChannelSplitter(2);
                fuente.connect(this.divCanales);
                this.divCanales.connect(this.porCanal[0], 0);
                this.divCanales.connect(this.porCanal[1], 1);
                if (this.config.canal === "mezcla") { fuente.connect(this.entrada); return; }
                this.divisor = this.ctx.createChannelSplitter(2);
                fuente.connect(this.divisor);
                this.divisor.connect(this.entrada, this.config.canal === "2" ? 1 : 0);
            }
            async abrir() {
                const listo = this.asegurarContexto();
                if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
                    throw new Error("Este navegador no deja usar la entrada de audio. Prueba en Chrome o Edge, con https.");
                }
                this.cerrarStream();
                const audio = { echoCancellation: false, noiseSuppression: false, autoGainControl: false, channelCount: { ideal: 2 } };
                if (this.config.deviceId) audio.deviceId = { exact: this.config.deviceId };
                let stream;
                try { stream = await navigator.mediaDevices.getUserMedia({ audio }); }
                catch (e) {
                    if (this.config.deviceId && e && e.name === "OverconstrainedError") {
                        delete audio.deviceId;
                        stream = await navigator.mediaDevices.getUserMedia({ audio });
                    } else throw e;
                }
                this.stream = stream;
                const pista = stream.getAudioTracks()[0];
                this.ajustesPista = pista && pista.getSettings ? pista.getSettings() : {};
                this.nombrePista = pista ? pista.label : "";
                let fuente;
                try { await listo; fuente = this.ctx.createMediaStreamSource(stream); }
                catch (e) {
                    // Firefox no mezcla frecuencias de muestreo distintas: se rehace
                    // el contexto a la de la interfaz.
                    await this.asegurarContexto(this.ajustesPista.sampleRate);
                    fuente = this.ctx.createMediaStreamSource(stream);
                }
                try { await this.ctx.resume(); } catch (e) {}
                this.conectarFuente(fuente);
                this.empezar();
                console.info("[Escucha] abierta:", this.nombrePista, this.ajustesPista, "contexto", this.ctx.sampleRate, "Hz", this.ctx.state);
            }
            /* Para probar sin guitarra: cualquier nodo entra por el mismo camino
             * que la interfaz (las pruebas usan las muestras de vendor/sonidos). */
            async probarCon(nodo) {
                await this.asegurarContexto();
                this.cerrarStream();
                this.conectarFuente(nodo);
                this.empezar();
            }
            empezar() {
                this.activo = true;
                this.reiniciar();
                this.vista = { ...this.vista, abierta: true };
                if (this.config.motor === "preciso") this.encenderRed();
            }
            cerrarStream() {
                if (this.stream) { this.stream.getTracks().forEach(t => t.stop()); this.stream = null; }
                if (this.fuente) { try { this.fuente.disconnect(); } catch (e) {} this.fuente = null; }
            }
            apagar() {
                this.activo = false;
                this.cerrarStream();
                this.calibracion = null;
                this.vista = { ...this.vista, notas: [], suelta: null, nivel: 0, abierta: false };
                this.afina = null;
            }

            /* --- La red (motor Preciso) ------------------------------------------
             * Se carga la primera vez que se elige. Cada ~120 ms mira los
             * últimos 2 s (remuestreados a 22 050 Hz) y lee la fila de notas
             * de hace ~0,19 s: las del borde de la ventana no son fiables. */
            async encenderRed() {
                if (this.redEstado === "lista") { this.bucleRed(); return; }
                if (this.redEstado === "cargando") return;
                this.redEstado = "cargando";
                try {
                    await cargarScript("vendor/basic-pitch/tf.min.js");
                    await window.tf.ready();
                    this.red = await window.tf.loadGraphModel("vendor/basic-pitch/model.json");
                    this.redEstado = "lista";
                    this.bucleRed();
                } catch (e) {
                    console.error("[Escucha] la red no cargó", e);
                    this.redEstado = "error";
                }
            }
            async bucleRed() {
                if (this.redCorriendo) return;
                this.redCorriendo = true;
                const N = 43844, SR = 22050;
                const x = new Float32Array(N);
                while (this.activo && this.config.motor === "preciso" && this.red) {
                    const t0 = performance.now();
                    const sr = this.ctx.sampleRate;
                    const crudas = Math.ceil(N * sr / SR) + 2;
                    const fuente = this.ultimas(crudas);
                    for (let i = 0; i < N; i++) {
                        const pos = i * sr / SR, k = Math.floor(pos), fr = pos - k;
                        x[i] = fuente[k] * (1 - fr) + (fuente[k + 1] || 0) * fr;
                    }
                    let filas;
                    try {
                        const salidas = window.tf.tidy(() => this.red.execute(window.tf.tensor(x, [1, N, 1]), ["Identity_1", "Identity_2"]));
                        const notas = salidas[0];
                        const T = notas.shape[1];
                        const trozo = notas.slice([0, T - 19, 0], [1, 4, 88]);
                        filas = await trozo.array();
                        trozo.dispose(); salidas.forEach(t => t.dispose());
                    } catch (e) { console.error("[Escucha] red", e); this.redEstado = "error"; break; }
                    const prob = new Array(88).fill(0);
                    filas[0].forEach(f => f.forEach((p, i) => { prob[i] += p / 4; }));
                    const midis = [];
                    prob.forEach((p, i) => { if (p > 0.4) midis.push(i + 21); });
                    this.redNotas = { midis, t: performance.now() };
                    this.redMs = Math.round(performance.now() - t0);
                    await new Promise(r => setTimeout(r, Math.max(10, 120 - this.redMs)));
                }
                this.redCorriendo = false;
            }

            /* --- Un paso de análisis (cada 512 muestras) --------------------------- */
            paso() {
                const ahora = performance.now();
                const sr = this.ctx.sampleRate;
                this.trozos++;
                const D = Math.max(1, Math.round(sr / 16000));
                const srd = sr / D;

                // ¿Qué alturas se buscan? Las del instrumento (o las del afinador).
                const afinando = !!this.afinador;
                const bases = afinando && this.afinador.bases ? this.afinador.bases : this.instrumento.bases;
                const maxTraste = this.instrumento.maxTraste;
                const midiMin = afinando && !this.afinador.bases ? 28 : Math.min(...bases) - (afinando ? 3 : 0);
                const midiMax = afinando ? 100 : Math.max(...bases) + maxTraste;
                const fmin = hzDeMidi(midiMin) * 0.94;
                const fmax = Math.min(srd * 0.4, hzDeMidi(midiMax) * 1.06);
                const corte = Math.min(60, Math.max(20, fmin * 0.75));
                if (Math.abs(this.pasoAlto.frequency.value - corte) > 1) this.pasoAlto.frequency.value = corte;

                // Ventana: ~2,3 periodos de la nota más grave (más en el afinador).
                const Nd = Math.min(4096, potencia2((afinando ? 2.6 : 2.3) * srd / fmin));
                const N = Nd * D;
                const crudo = this.ultimas(N);
                const dec = new Float32Array(Nd);
                for (let i = 0; i < Nd; i++) { let s = 0; for (let j = 0; j < D; j++) s += crudo[i * D + j]; dec[i] = s / D; }

                // Nivel con los últimos ~21 ms.
                let suma = 0, pico = 0;
                const corto = Math.min(N, 1024);
                for (let i = N - corto; i < N; i++) { const v = crudo[i]; suma += v * v; if (Math.abs(v) > pico) pico = Math.abs(v); }
                const rms = Math.sqrt(suma / corto);
                const db = 20 * Math.log10(rms + 1e-9);
                const puertaDb = -70 + 50 * this.config.puerta;
                const suena = db > puertaDb;
                // Ataque: +6 dB sobre lo más bajo de los últimos ~45 ms.
                this.envolvente.push(db); if (this.envolvente.length > 5) this.envolvente.shift();
                const ataque = suena && db - Math.min(...this.envolvente) > 6 && ahora - this.ultimoAtaque > 60;
                if (ataque) this.ultimoAtaque = ahora;

                let r = null;
                if (suena) {
                    r = yin(dec, srd, fmin, fmax);
                    if (r.claridad > 0.5) {
                        const periodo = afinarPeriodo(crudo, r.periodo * D, D + 1);
                        r.f = sr / periodo;
                    }
                }

                if (afinando) this.pasoAfinador(r, suena, ahora);
                else if (this.calibracion && !this.calibracion.hecho) this.pasoCalibracion(r, suena, ataque, ahora, sr, db, puertaDb);
                else this.pasoMastil(r, suena, ataque, ahora, sr);

                // El diagnóstico.
                const canales = this.porCanal && this.fuente ? this.porCanal.map(a => {
                    a.getFloatTimeDomainData(this.bufC);
                    let s2 = 0; for (let i = 0; i < this.bufC.length; i++) s2 += this.bufC[i] * this.bufC[i];
                    return Math.round(20 * Math.log10(Math.sqrt(s2 / this.bufC.length) + 1e-9));
                }) : [null, null];
                const v = this.voz;
                this.diag = {
                    contexto: `${this.ctx.state} · ${sr} Hz · análisis cada ${Math.round(512 / sr * 1000)} ms`,
                    pista: this.nombrePista || (this.stream ? "—" : "Notas de prueba"),
                    ajustes: this.ajustesPista ? `${this.ajustesPista.channelCount || "?"} canal(es) · ${this.ajustesPista.sampleRate || "?"} Hz` : "—",
                    rmsDb: Math.round(db), picoDb: Math.round(20 * Math.log10(pico + 1e-9)), puertaDb: Math.round(puertaDb),
                    canales,
                    hz: r ? Math.round(r.f * 10) / 10 : null,
                    claridad: r ? Math.round(r.claridad * 100) / 100 : null,
                    modo: !suena ? "silencio (bajo la puerta)" : this.acordeVivo ? "acorde" : v ? "nota" : "dudando",
                    decide: this.acordeVivo ? this.acordeVivo.midis.map(nombreMidi).join(" ") : v ? nombreMidi(v.midi) : "—",
                    cuerda: v && v.sitio ? `${ordinalCuerda(this.instrumento.bases, v.sitio.s)} cuerda, traste ${v.sitio.abs}${v.refinada ? " · por su huella" : " · por la mano"}` : "—",
                    huella: v && v.medidas && v.medidas.length ? `B ${(mediana(v.medidas.map(m => m.B)) * 1e4).toFixed(2)}·10⁻⁴ · ${v.medidas.length} medida(s)` : "—",
                    calibracion: this.calibracion && !this.calibracion.hecho ? `${this.calibracion.estado || "esperando"} · ${this.calibracion.muestras.length}/${CAL_MUESTRAS} · fallos ${this.calibracion.fallos || 0}` : "—",
                    red: this.config.motor === "preciso" ? `${this.redEstado}${this.redEstado === "lista" ? ` · ${this.redMs} ms · ${this.redNotas ? (this.redNotas.midis.map(nombreMidi).join(" ") || "—") : "—"}` : ""}` : "apagada (motor rápido)"
                };
            }

            /* El afinador: la frecuencia, suavizada (mediana de 5 y media móvil). */
            pasoAfinador(r, suena, ahora) {
                const la = this.afinador.refLa || 440;
                if (!suena || !r || r.claridad < 0.8) {
                    if (this.afina && ahora - this.afina.t > 400) this.afina = { ...this.afina, apagado: true };
                    this.suavizado = [];
                    return;
                }
                this.suavizado.push(r.f); if (this.suavizado.length > 5) this.suavizado.shift();
                const f = mediana(this.suavizado);
                const exacto = midiDeHz(f, la);
                const prev = this.afina && !this.afina.apagado ? this.afina : null;
                const fSuave = prev && Math.abs(midiDeHz(prev.f, la) - exacto) < 0.5 ? prev.f * 0.6 + f * 0.4 : f;
                const ex = midiDeHz(fSuave, la);
                this.afina = { f: fSuave, exacto: ex, midi: Math.round(ex), cents: (ex - Math.round(ex)) * 100, claridad: r.claridad, t: ahora };
            }

            /* El mástil: notas sueltas por YIN, acordes por el espectro o la red. */
            pasoMastil(r, suena, ataque, ahora, sr) {
                const { bases, maxTraste } = this.instrumento;
                const midiMin = Math.min(...bases), midiMax = Math.max(...bases) + maxTraste;
                const claridad = r ? r.claridad : 0;

                // ¿Acorde? Varios trozos seguidos sin una nota clara, o la red lo dice.
                if (suena && claridad < 0.65) this.pocaClaridad++; else if (claridad >= 0.8) this.pocaClaridad = 0;
                const red = this.config.motor === "preciso" && this.redNotas && ahora - this.redNotas.t < 400 ? this.redNotas : null;
                let midisAcorde = null;
                if (suena) {
                    if (red) {
                        const enRango = red.midis.filter(m => m >= midiMin - 1 && m <= midiMax);
                        if (new Set(enRango.map(pcDe)).size >= 2) midisAcorde = enRango;
                    } else if (this.pocaClaridad >= 4) {
                        this.espectro.getFloatFrequencyData(this.bufF);
                        const mags = new Float32Array(this.bufF.length);
                        for (let k = 0; k < mags.length; k++) mags[k] = Math.pow(10, this.bufF[k] / 20);
                        if (ahora - this.ultimoAtaque > 60) {
                            this.historia.push(notasDelEspectro(mags, sr / this.espectro.fftSize, midiMin, Math.min(midiMax, 88)));
                            if (this.historia.length > 12) this.historia.shift();
                        }
                        const n = this.historia.length, votos = new Array(12).fill(0), grave = new Array(12).fill(Infinity);
                        this.historia.forEach(lista => {
                            const vistas = new Set();
                            lista.forEach(m => { const pc = pcDe(m); if (!vistas.has(pc)) { vistas.add(pc); votos[pc]++; } if (m < grave[pc]) grave[pc] = m; });
                        });
                        const pcs = [];
                        for (let pc = 0; pc < 12; pc++) if (votos[pc] >= Math.max(3, Math.ceil(n * 0.55))) pcs.push(pc);
                        if (pcs.length >= 2 && pcs.length <= 6) midisAcorde = pcs.map(pc => grave[pc]).sort((a, b) => a - b);
                    }
                } else this.historia = [];
                if (claridad >= 0.85) this.historia = [];

                if (midisAcorde && (claridad < 0.8 || (red && midisAcorde.length >= 3))) {
                    // Un acorde manda: la voz sola se apaga.
                    this.voz = null; this.pendiente = null;
                    const clave = midisAcorde.join(",");
                    if (!this.acordeVivo || this.acordeVivo.clave !== clave) this.acordeVivo = { midis: midisAcorde, clave, desde: ahora, ultima: ahora, nuevo: true };
                    else { this.acordeVivo.ultima = ahora; this.acordeVivo.nuevo = ataque; }
                    this.pintar(ahora);
                    return;
                }
                if (this.acordeVivo && ahora - this.acordeVivo.ultima > SOSTEN_MS * 2) this.acordeVivo = null;

                // Una nota sola: la sigue un evento con su sostén.
                const segura = suena && r && claridad >= 0.82;
                if (segura) {
                    const exacto = midiDeHz(r.f);
                    const m = Math.round(exacto);
                    if (m >= midiMin && m <= midiMax) {
                        this.acordeVivo = null;
                        if (this.voz && Math.abs(exacto - this.voz.midi) < 0.6) {
                            this.voz.ultima = ahora; this.voz.f = r.f; this.voz.cents = Math.round((exacto - m) * 100);
                            if (ataque) { this.voz.desde = ahora; this.voz.reataque = true; this.voz.medidas = []; this.voz.agotada = false; }
                            this.pendiente = null;
                        } else {
                            // Una altura nueva cuenta si se sostiene 2 trozos (~21 ms).
                            if (this.pendiente && this.pendiente.midi === m) this.pendiente.n++;
                            else this.pendiente = { midi: m, n: 1 };
                            if (this.pendiente.n >= 2) {
                                this.voz = { midi: m, f: r.f, cents: Math.round((exacto - m) * 100), desde: ahora, ultima: ahora, sitio: null, medidas: [], refinada: false, reataque: true };
                                this.pendiente = null;
                            }
                        }
                    }
                }
                if (this.voz && ahora - this.voz.ultima > SOSTEN_MS) this.voz = null;

                // La huella: a los ~180 ms la ventana del espectro (170 ms) ya es
                // casi toda de esta nota. Se mide hasta 4 veces.
                const v = this.voz;
                if (v && !v.agotada && ahora - v.desde > 180 && v.medidas.length < 4 && this.trozos % 3 === 0) {
                    this.espectro.getFloatFrequencyData(this.bufF);
                    const h = medirHuella(this.bufF, sr / this.espectro.fftSize, v.f);
                    if (h) {
                        v.medidas.push(h);
                        this.refinarCuerda(v);
                    }
                }
                this.pintar(ahora);
            }

            // Con huella medida y calibración: la cuerda que mejor encaja (más la mano).
            refinarCuerda(v) {
                const cal = this.huellaActual();
                if (!cal || !v.sitio) return;
                const medida = {
                    B: mediana(v.medidas.map(m => m.B)),
                    timbre: v.medidas[0].timbre.map((_, i) => v.medidas.reduce((a, m) => a + m.timbre[i], 0) / v.medidas.length)
                };
                const { bases, maxTraste } = this.instrumento;
                const opciones = sitiosDe(v.midi, bases, maxTraste, this.ventana).filter(p => cal.cuerdas[p.s] && (cal.cuerdas[p.s].t0 || cal.cuerdas[p.s].t12));
                if (opciones.length < 2) return;
                const manoAntes = v.manoAlNacer !== undefined ? v.manoAlNacer : this.vista.mano;
                let mejor = null;
                opciones.forEach(p => {
                    const c = desajuste(medida, huellaEsperada(cal.cuerdas[p.s], p.abs)) + 0.12 * costeMano(p, manoAntes);
                    if (!mejor || c < mejor.c) mejor = { p, c };
                });
                v.puntuaciones = opciones.length;
                if (mejor && (mejor.p.s !== v.sitio.s || mejor.p.abs !== v.sitio.abs)) {
                    v.sitio = { s: mejor.p.s, abs: mejor.p.abs };
                    v.movida = true;
                }
                v.refinada = true;
            }

            /* --- «Enséñale tu guitarra» --------------------------------------------
             * Cuerda por cuerda, de la más grave a la más aguda: al aire y en el
             * traste 12. De cada paso se guardan 4 medidas buenas.
             *
             * Segunda vuelta (a Carlos no le avanzaba): antes pasaba por el
             * detector normal, que pide una nota muy clara y EXACTA; una cuerda
             * grave al aire o un poco desafinada casi nunca lo era. Ahora tiene
             * su propio camino: como se sabe qué nota se espera, se acepta hasta
             * ±75 cents (y el salto de octava típico de YIN en las cuerdas
             * graves al aire), se mide a los 120 ms del ataque, y `estado` le
             * dice al panel qué está pasando: esperando, muy suave, desafinada,
             * otra nota, escuchando. Tras cada paso hace falta un ataque nuevo,
             * para que la cuerda que sigue sonando no cuente para el siguiente. */
            huellaActual() {
                const clave = this.instrumento.bases.join(",");
                return leerHuellas()[clave] || null;
            }
            empezarCalibracion() {
                this.calibracion = { s: 0, traste: 0, muestras: [], cuerdas: this.instrumento.bases.map(() => ({})), hecho: false, estado: "esperando", oido: null, desde: null, esperaAtaque: false, fallos: 0 };
            }
            cancelarCalibracion() { this.calibracion = null; this.voz = null; }
            pasoCalibracion(r, suena, ataque, ahora, sr, db, puertaDb) {
                const cal = this.calibracion;
                const { bases } = this.instrumento;
                const objetivo = bases[cal.s] + cal.traste;
                if (ataque) { cal.esperaAtaque = false; cal.desde = ahora; }
                const claridad = r ? r.claridad : 0;
                let ok = false, f = null;
                if (!suena) {
                    cal.estado = db > puertaDb - 12 ? "suave" : "esperando";
                    cal.oido = null; cal.desde = null;
                    cal.esperaAtaque = false;   // con silencio, lo siguiente ya es un ataque nuevo
                } else if (r && claridad >= 0.5) {
                    const exacto = midiDeHz(r.f);
                    let dif = exacto - objetivo;
                    // YIN a veces oye la octava de arriba de una cuerda grave al aire.
                    if (cal.traste === 0 && Math.abs(dif - 12) < 0.75) dif -= 12;
                    cal.oido = { midi: Math.round(exacto), cents: Math.round(dif * 100) };
                    if (Math.abs(dif) <= 0.75) {
                        ok = true;
                        f = hzDeMidi(objetivo + dif);
                        cal.estado = cal.esperaAtaque ? "otra-vez" : "escuchando";
                        if (cal.desde === null) cal.desde = ahora;
                    } else if (cal.traste === 12 && Math.abs(dif + 12) < 0.75) cal.estado = "al-aire";
                    else if (Math.abs(dif) < 2.5) cal.estado = "desafinada";
                    else cal.estado = "otra";
                    if (!ok) cal.desde = null;
                } else cal.estado = "dudando";

                // Medir: a los 120 ms del ataque, cada 2 trozos (~21 ms).
                if (ok && !cal.esperaAtaque && cal.desde !== null && ahora - cal.desde > 120 && this.trozos % 2 === 0) {
                    this.espectro.getFloatFrequencyData(this.bufF);
                    const h = medirHuella(this.bufF, sr / this.espectro.fftSize, f);
                    if (h) { cal.muestras.push(h); cal.fallos = 0; }
                    else cal.fallos = (cal.fallos || 0) + 1;
                    if (cal.muestras.length >= CAL_MUESTRAS) this.cerrarPasoCalibracion(ahora);
                }

                // En el mástil se enciende el sitio que se está enseñando.
                this.voz = ok ? { midi: objetivo, f, cents: cal.oido.cents, desde: ahora, ultima: ahora, sitio: { s: cal.s, abs: cal.traste }, medidas: [], agotada: true, refinada: false } : null;
                this.acordeVivo = null;
                this.pintar(ahora);
            }
            cerrarPasoCalibracion(ahora) {
                const cal = this.calibracion;
                const B = mediana(cal.muestras.map(m => m.B));
                const timbre = cal.muestras[0].timbre.map((_, i) => cal.muestras.reduce((a, m) => a + m.timbre[i], 0) / cal.muestras.length);
                const c = cal.cuerdas[cal.s];
                if (cal.traste === 0) { c.B0 = B; c.t0 = timbre; } else { c.B12 = B; c.t12 = timbre; }
                this.avanzarCalibracion();
            }
            avanzarCalibracion() {
                const cal = this.calibracion;
                if (cal.traste === 0) cal.traste = 12; else { cal.traste = 0; cal.s++; }
                cal.muestras = []; cal.desde = null; cal.esperaAtaque = true; cal.fallos = 0; cal.estado = "esperando";
                if (cal.s >= this.instrumento.bases.length) this.terminarCalibracion();
            }
            // Saltar este paso (una cuerda que no suena bien, por ejemplo).
            saltarCalibracion() { if (this.calibracion && !this.calibracion.hecho) this.avanzarCalibracion(); }
            // Volver al paso anterior y repetirlo.
            atrasCalibracion() {
                const cal = this.calibracion;
                if (!cal || cal.hecho || (cal.s === 0 && cal.traste === 0)) return;
                if (cal.traste === 12) cal.traste = 0; else { cal.s--; cal.traste = 12; }
                const c = cal.cuerdas[cal.s];
                if (cal.traste === 0) { delete c.B0; delete c.t0; } else { delete c.B12; delete c.t12; }
                cal.muestras = []; cal.desde = null; cal.esperaAtaque = false; cal.fallos = 0; cal.estado = "esperando";
            }
            terminarCalibracion() {
                const cal = this.calibracion;
                cal.hecho = true;
                cal.alguna = cal.cuerdas.some(c => c.t0 || c.t12);
                if (!cal.alguna) return;
                const todas = leerHuellas();
                todas[this.instrumento.bases.join(",")] = { fecha: new Date().toISOString(), cuerdas: cal.cuerdas };
                guardarHuellas(todas);
            }
            borrarCalibracion() {
                const todas = leerHuellas();
                delete todas[this.instrumento.bases.join(",")];
                guardarHuellas(todas);
            }

            /* --- De lo oído a la vista -------------------------------------------- */
            pintar(ahora) {
                const v = this.vista;
                const { bases, maxTraste } = this.instrumento;
                let notas = v.notas;
                let mano = v.mano;
                let acorde = v.acorde;
                let sitios = [];
                let suelta = null;
                if (this.acordeVivo) {
                    const a = this.acordeVivo;
                    if (!a.sitios) {
                        const unicos = [...new Set(a.midis)];
                        a.sitios = colocarAcorde(unicos, bases, maxTraste, mano, this.ventana).map(p => ({ ...p, midi: bases[p.s] + p.abs }));
                        const sonando = a.midis.map((m, i) => ({ semitone: pcDe(m), stringIndex: i, isFretted: true, absoluteFret: 0 }));
                        const id = window.KharoTheory.identifyChord(sonando);
                        if (id.type || id.type === "") acorde = { nombre: bonito(id.name), raiz: id.rootSemi, cuando: ahora };
                    } else if (acorde) acorde = { ...acorde, cuando: ahora };
                    sitios = a.sitios;
                } else if (this.voz) {
                    const z = this.voz;
                    if (!z.sitio) {
                        const ops = sitiosDe(z.midi, bases, maxTraste, this.ventana);
                        if (ops.length) {
                            const p = ops.reduce((a, b) => (costeMano(b, mano) < costeMano(a, mano) ? b : a));
                            z.sitio = { s: p.s, abs: p.abs };
                            z.manoAlNacer = mano;
                        }
                    }
                    if (z.sitio) sitios = [{ ...z.sitio, midi: z.midi }];
                    suelta = { midi: z.midi, nombre: nombreMidi(z.midi), cents: z.cents };
                }
                // La mano se mueve hacia lo que se pisa (no con las cuerdas al aire).
                const pisadas = sitios.filter(p => p.abs > 0);
                if (pisadas.length && (this.voz ? this.voz.reataque || this.voz.movida : this.acordeVivo && this.acordeVivo.nuevo)) {
                    const centro = pisadas.reduce((a, p) => a + p.abs, 0) / pisadas.length;
                    mano = mano * 0.5 + centro * 0.5;
                    if (this.voz) { this.voz.reataque = false; this.voz.movida = false; }
                    if (this.acordeVivo) this.acordeVivo.nuevo = false;
                }
                // Lo que deja de sonar empieza a apagarse desde ahora.
                const esta = (n) => sitios.some(p => p.s === n.s && p.abs === n.abs);
                notas = notas.map(n => (esta(n) ? n : (n.suena ? { ...n, suena: false, hasta: ahora } : n)));
                sitios.forEach(p => {
                    const i = notas.findIndex(n => n.s === p.s && n.abs === p.abs);
                    const nueva = { s: p.s, abs: p.abs, midi: p.midi, suena: true, hasta: ahora };
                    if (i >= 0) notas[i] = nueva; else notas.push(nueva);
                });
                const perm = this.config.permanencia;
                notas = notas.filter(n => n.suena || ahora - n.hasta < perm);
                const nivel = this.diag ? Math.min(1, Math.max(0, (this.diag.rmsDb + 70) / 70)) : 0;
                this.vista = { notas, acorde, suelta, nivel, mano, abierta: true };
            }
        }

        /* --- EL ESTADO ------------------------------------------------------------ */
        function useEscucha({ bases, maxTraste }) {
            const motorRef = useRef(null);
            if (!motorRef.current) {
                motorRef.current = new MotorEscucha();
                window.__kharoEscucha = motorRef.current;
            }
            const motor = motorRef.current;
            const [config, setConfigCrudo] = useState(cargarEscucha);
            const [abierta, setAbierta] = useState(false);
            const [error, setError] = useState(null);
            const [entradas, setEntradas] = useState([]);
            motor.config = config;
            motor.instrumento = { bases, maxTraste };

            const setConfig = (cambio) => setConfigCrudo(prev => {
                const sig = typeof cambio === "function" ? cambio(prev) : { ...prev, ...cambio };
                guardarEscucha(sig);
                return sig;
            });
            const refrescarEntradas = async () => setEntradas(await motor.dispositivos());

            const abrir = async () => {
                setError(null);
                try {
                    motor.config = config;
                    await motor.abrir();
                    setAbierta(true);
                    refrescarEntradas();   // con permiso ya salen los nombres
                } catch (e) {
                    const nombre = e && e.name;
                    setError(nombre === "NotAllowedError" ? "El navegador no dio permiso para usar la entrada de audio."
                        : nombre === "NotFoundError" ? "No encontramos ninguna entrada de audio. Conecta la interfaz y vuelve a probar."
                        : (e && e.message) || "No se pudo abrir la entrada de audio.");
                    setAbierta(false);
                }
            };
            const apagar = () => { motor.apagar(); setAbierta(false); };
            useEffect(() => { if (motor.stream) abrir(); }, [config.deviceId, config.canal]);
            useEffect(() => { if (motor.activo && config.motor === "preciso") motor.encenderRed(); }, [config.motor]);
            useEffect(() => {
                if (!navigator.mediaDevices || !navigator.mediaDevices.addEventListener) return;
                const cambio = () => refrescarEntradas();
                navigator.mediaDevices.addEventListener("devicechange", cambio);
                refrescarEntradas();
                return () => navigator.mediaDevices.removeEventListener("devicechange", cambio);
            }, []);
            useEffect(() => () => motor.apagar(), []);
            return { motor, config, setConfig, abierta, error, entradas, bases, abrir, apagar, alternar: () => (motor.activo ? apagar() : abrir()) };
        }

        /* --- EL AFINADOR -------------------------------------------------------------
         * Cromático (cualquier nota) o por instrumento: los de los diagramas
         * con sus afinaciones de fábrica, o lo que tenga puesto el Taller.
         * Es un pedal: se pisa y la mesa pasa a ser el afinador. La cuerda se
         * elige sola (la más cercana) o se fija tocándola. La aguja va de −50
         * a +50 cents; ±3 es afinada. */
        const opcionesAfinador = (nombreTaller) => [
            { id: "taller", txt: `Taller · ${nombreTaller}`, corto: "Taller" },
            { id: "cromatico", txt: "Cromático (cualquier nota)", corto: "Cromático" },
            ...INSTRUMENT_ORDER.flatMap(id => (TUNING_PRESETS[id] || []).map((p, i) => ({
                id: `${id}|${i}`,
                txt: `${getInstrument(id).name} · ${p.name}`,
                corto: `${getInstrument(id).name.replace(/\s*\(\d+c\)\s*$/, "")} · ${p.name.replace(/\s*\([^)]*\)\s*$/, "") || p.name}`
            })))
        ];
        function basesDelAfinador(opcion, basesTaller) {
            if (opcion === "cromatico") return null;
            if (opcion === "taller" || !opcion.includes("|")) return basesTaller;
            const [id, n] = opcion.split("|");
            const p = (TUNING_PRESETS[id] || [])[Number(n)];
            if (!p) return basesTaller;
            return p.midi ? p.midi.slice() : p.notes.map((_, i) => window.KharoTheory.getStringBaseMIDI(p.notes, i, id));
        }

        function AfinadorMesa({ e }) {
            const { motor, config: c } = e;
            const bases = basesDelAfinador(c.afinador, e.bases);
            const [fija, setFija] = useState(null);           // cuerda fijada a mano, o null = automática
            const [afinadas, setAfinadas] = useState(() => new Set());
            const enZona = useRef({ s: null, desde: 0 });
            useEffect(() => { setFija(null); setAfinadas(new Set()); }, [c.afinador]);

            const a = motor.afina && !motor.afina.apagado ? motor.afina : null;
            let objetivo = null, s = null;
            if (a) {
                if (!bases) objetivo = a.midi;
                else {
                    s = fija !== null ? fija : bases.reduce((mejor, b, i) => (Math.abs(a.exacto - b) < Math.abs(a.exacto - bases[mejor]) ? i : mejor), 0);
                    objetivo = bases[s];
                }
            }
            const cents = a ? (a.exacto - objetivo) * 100 : 0;
            const afinada = a && Math.abs(cents) <= 3;
            // Una cuerda cuenta como afinada si se sostiene ±3 cents medio segundo.
            useEffect(() => {
                if (!a || !bases || s === null) { enZona.current = { s: null, desde: 0 }; return; }
                if (!afinada) { enZona.current = { s, desde: 0 }; return; }
                if (enZona.current.s !== s || !enZona.current.desde) enZona.current = { s, desde: performance.now() };
                else if (performance.now() - enZona.current.desde > 500 && !afinadas.has(s)) setAfinadas(prev => new Set(prev).add(s));
            });

            const nombre = objetivo !== null ? NOTAS_ESCUCHA[pcDe(objetivo)] : "—";
            const octava = objetivo !== null ? Math.floor(objetivo / 12) - 1 : "";
            const lejos = Math.abs(cents) > 50;
            const aguja = Math.max(-50, Math.min(50, cents));
            const consejo = !a ? (motor.activo ? "Toca una cuerda" : "Pisa «Escuchar» en el pedal de Entrada")
                : afinada ? "Afinada"
                : cents < 0 ? (lejos ? `Muy grave: sube ${Math.round(-cents / 10) / 10} semitonos` : "Grave: tensa la cuerda")
                : (lejos ? `Muy aguda: baja ${Math.round(cents / 10) / 10} semitonos` : "Aguda: afloja la cuerda");

            return (
                <div class="k14-afinador">
                    <div class={`k14-afinador__nota${afinada ? " k14-afinador__nota--ok" : ""}${!a ? " k14-afinador__nota--apagada" : ""}`} aria-live="polite">
                        <span class="k14-afinador__letra">{nombre}</span>
                        <span class="k14-afinador__octava">{octava}</span>
                    </div>
                    <svg class="k14-aguja" viewBox="0 0 320 64" role="img" aria-label={a ? `${Math.round(cents)} cents` : "Sin señal"}>
                        <rect x="152" y="8" width="16" height="36" rx="3" class="k14-aguja__zona" />
                        {[-50, -40, -30, -20, -10, 0, 10, 20, 30, 40, 50].map(t => (
                            <line key={t} x1={160 + t * 3} x2={160 + t * 3} y1={t % 50 === 0 ? 10 : 16} y2={t % 50 === 0 ? 42 : 36} class="k14-aguja__marca" />
                        ))}
                        <text x="10" y="60" class="k14-aguja__txt">−50</text>
                        <text x="160" y="60" textAnchor="middle" class="k14-aguja__txt">0</text>
                        <text x="310" y="60" textAnchor="end" class="k14-aguja__txt">+50</text>
                        {a && <rect x={160 + aguja * 3 - 2.5} y="4" width="5" height="42" rx="2.5" class={`k14-aguja__punta${afinada ? " k14-aguja__punta--ok" : ""}${lejos ? " k14-aguja__punta--lejos" : ""}`} />}
                    </svg>
                    <div class="k14-afinador__datos">
                        <b>{consejo}</b>
                        {a && <span>{a.f.toFixed(1)} Hz · {cents > 0 ? "+" : ""}{Math.round(cents)} ¢ · La = {c.refLa} Hz</span>}
                    </div>
                    {bases && (
                        <div class="k14-cuerdas" role="radiogroup" aria-label="Cuerda que afinas">
                            <button type="button" role="radio" aria-checked={fija === null} class={`k14-cuerda k14-cuerda--auto${fija === null ? " k14-cuerda--on" : ""}`} onClick={() => setFija(null)}>Auto</button>
                            {bases.map((b, i) => (
                                <button key={i} type="button" role="radio" aria-checked={fija === i}
                                        title={`${ordinalCuerda(bases, i)} cuerda · ${nombreMidi(b)} · ${hzDeMidi(b, c.refLa).toFixed(1)} Hz`}
                                        class={`k14-cuerda${s === i ? " k14-cuerda--sonando" : ""}${fija === i ? " k14-cuerda--on" : ""}${afinadas.has(i) ? " k14-cuerda--lista" : ""}`}
                                        onClick={() => setFija(fija === i ? null : i)}>
                                    {NOTAS_ESCUCHA[pcDe(b)]}<small>{Math.floor(b / 12) - 1}</small>
                                </button>
                            ))}
                        </div>
                    )}
                </div>
            );
        }

        /* --- «ENSÉÑALE TU GUITARRA», EN LA MESA ------------------------------------
         * Mientras se calibra, una tarjeta encima del mástil dice qué tocar y
         * qué está oyendo Kharo (`estado` del motor), con Atrás, Saltar y un
         * atajo al afinador si la cuerda está desafinada. */
        function CalibracionMesa({ e, bases, onAfinar }) {
            const { motor } = e;
            const cal = motor.calibracion;
            if (!cal) return null;
            if (cal.hecho) {
                return (
                    <div class="k14-calmesa" role="dialog" aria-label="Calibración terminada">
                        <p class="k14-calmesa__orden">{cal.alguna ? "Listo: Kharo ya conoce tu guitarra." : "No se guardó nada: saltaste todos los pasos."}</p>
                        {cal.alguna && <p class="k14-calmesa__ayuda">Desde ahora, a los ~0,2 s de cada nota mira cómo suena y elige la cuerda que la dio.</p>}
                        <div class="k14-calmesa__botones">
                            <button type="button" class="k10-boton k10-boton--primario" onClick={() => motor.cancelarCalibracion()}>Cerrar</button>
                        </div>
                    </div>
                );
            }
            const objetivo = bases[cal.s] + cal.traste;
            const total = bases.length * 2;
            const hechas = cal.s * 2 + (cal.traste === 12 ? 1 : 0);
            const oido = cal.oido ? nombreMidi(cal.oido.midi) : null;
            const cents = cal.oido ? cal.oido.cents : 0;
            const ayuda = {
                esperando: !motor.activo ? "Primero pisa «Escuchar» en el pedal de Entrada." : "Una vez, fuerte y limpia; apaga las demás cuerdas con la mano.",
                suave: "Te oigo muy bajito: sube la ganancia de la interfaz o toca más fuerte.",
                dudando: "No distingo una nota clara: toca solo esa cuerda.",
                desafinada: `Está desafinada (${cents > 0 ? "+" : ""}${cents} ¢). Afínala primero: si no, la huella sale torcida.`,
                otra: `Oigo ${oido}, y espero ${nombreMidi(objetivo)}. ¿Es la cuerda correcta?`,
                "al-aire": "Esa es al aire: písala en el traste 12.",
                "otra-vez": "Suéltala y vuelve a pulsarla.",
                escuchando: `Escuchando… ${cal.muestras.length} de ${CAL_MUESTRAS}${cal.fallos > 6 ? " · cuesta medirla: tócala más cerca del puente" : ""}`
            }[cal.estado] || "";
            const bien = cal.estado === "escuchando";
            return (
                <div class="k14-calmesa" role="region" aria-label="Enséñale tu guitarra" aria-live="polite">
                    <p class="k14-calmesa__paso">Enséñale tu guitarra · paso {hechas + 1} de {total}</p>
                    <p class="k14-calmesa__orden">
                        Toca la <b>{ordinalCuerda(bases, cal.s)} cuerda</b> ({nombreMidi(objetivo)}) {cal.traste === 0 ? "al aire" : "en el traste 12"}
                    </p>
                    <p class={`k14-calmesa__ayuda${bien ? " k14-calmesa__ayuda--bien" : cal.estado === "esperando" ? "" : " k14-calmesa__ayuda--ojo"}`}>{ayuda}</p>
                    <div class="k14-calmesa__cuerdas" aria-hidden="true">
                        {bases.map((b, i) => {
                            const c = cal.cuerdas[i] || {};
                            const lleno = (c.t0 ? 50 : 0) + (c.t12 ? 50 : 0) + (i === cal.s ? cal.muestras.length / CAL_MUESTRAS * 50 : 0);
                            return (
                                <span key={i} class={`k14-calmesa__cuerda${i === cal.s ? " k14-calmesa__cuerda--ahora" : ""}${c.t0 && c.t12 ? " k14-calmesa__cuerda--lista" : ""}`}>
                                    {NOTAS_ESCUCHA[pcDe(b)]}
                                    <i style={{ width: `${Math.min(100, lleno)}%` }} />
                                </span>
                            );
                        })}
                    </div>
                    <div class="k14-calmesa__botones">
                        <button type="button" class="k10-boton" disabled={hechas === 0} onClick={() => motor.atrasCalibracion()}>Atrás</button>
                        <button type="button" class="k10-boton" onClick={() => motor.saltarCalibracion()}>Saltar este paso</button>
                        {cal.estado === "desafinada" && <button type="button" class="k10-boton k10-boton--primario" onClick={onAfinar}>Abrir el afinador</button>}
                        <button type="button" class="k10-boton k14-calmesa__cancelar" onClick={() => motor.cancelarCalibracion()}>Cancelar</button>
                    </div>
                </div>
            );
        }

        /* --- LA INTERFAZ ---------------------------------------------------------------
         * Cuarta vuelta (Carlos: «que quepa en una pantalla, como la pedalera
         * de los diagramas»). Dos piezas, como el Taller: la MESA a la
         * izquierda (el mástil, o el afinador si su pedal está pisado, y la
         * tarjeta de la calibración encima) y la PEDALERA a la derecha, con un
         * pedal por cosa: Entrada (escuchar, canal, puerta), Afinador, Tu
         * guitarra, Motor, Vista y Monitor. Nada hace scroll en la página; si
         * los pedales no caben, se desplaza solo la pedalera. En el teléfono la
         * pedalera es una hoja que sube desde su botón. `instrumento` y
         * `afinacion` son los del Taller; `nombreAfinacion`, su nombre. */
        function Escucha({ e, instrumento, afinacion, nombreAfinacion }) {
            const { motor, config: c, setConfig } = e;
            const numStrings = afinacion.length;
            const [, setCuadro] = useState(0);
            const [completa, setCompleta] = useState(false);
            const [mandosVisibles, setMandosVisibles] = useState(true);
            const [monitor, setMonitor] = useState(false);
            const [calibrando, setCalibrando] = useState(false);
            const [hoja, setHoja] = useState(false);          // la pedalera en el teléfono
            const enAfinador = c.pestana === "afinador";
            const nombreTaller = `${getInstrument(instrumento).name.replace(/\s*\(\d+c\)\s*$/, "")} · ${(nombreAfinacion || "").replace(/\s*\([^)]*\)\s*$/, "") || "propia"}`;
            // El motor sabe si se afina: en el afinador mide con otra ventana.
            motor.afinador = enAfinador ? { bases: basesDelAfinador(c.afinador, e.bases), refLa: c.refLa } : null;
            useEffect(() => () => { motor.afinador = null; }, []);
            const calibrarSilencio = async () => {
                if (!motor.activo || calibrando) return;
                setCalibrando(true);
                const medidas = [];
                await new Promise(r => {
                    const t = setInterval(() => { if (motor.diag) medidas.push(motor.diag.rmsDb); }, 30);
                    setTimeout(() => { clearInterval(t); r(); }, 1500);
                });
                medidas.sort((a, b) => a - b);
                const fondo = medidas.length ? medidas[Math.floor(medidas.length * 0.95)] : -70;
                setConfig({ puerta: Math.min(1, Math.max(0, (fondo + 8 + 70) / 50)) });
                setCalibrando(false);
            };
            const [ventana, setVentana] = useState({ inicio: 1, fija: false });
            const raiz = useRef(null);
            const ocultar = useRef(null);
            const wake = useRef(null);
            // El mástil cabe entero en su hueco: el CSS necesita su proporción.
            const mastilRef = useRef(null);
            useLayoutEffect(() => {
                const caja = mastilRef.current, svg = caja && caja.querySelector("svg");
                if (!svg || !svg.viewBox || !svg.viewBox.baseVal || !svg.viewBox.baseVal.height) return;
                const r = (svg.viewBox.baseVal.width / svg.viewBox.baseVal.height).toFixed(3);
                if (caja.style.getPropertyValue("--k14-ratio") !== r) caja.style.setProperty("--k14-ratio", r);
            });

            // Repintar a ~30 cuadros por segundo mientras escucha o algo se apaga.
            useEffect(() => {
                let raf, ultimo = 0;
                const vuelta = (t) => {
                    raf = requestAnimationFrame(vuelta);
                    if (t - ultimo < 33) return;
                    ultimo = t;
                    if (motor.activo || motor.vista.notas.length || motor.calibracion) setCuadro(n => (n + 1) % 1e6);
                };
                raf = requestAnimationFrame(vuelta);
                return () => cancelAnimationFrame(raf);
            }, []);

            const v = motor.vista;
            const ahora = performance.now();
            const maxTraste = motor.instrumento.maxTraste;
            const cuantos = c.trastes;

            // La ventana sigue a la mano: solo se mueve cuando una nota pisada se sale.
            const pisadas = v.notas.filter(n => n.suena && n.abs > 0).map(n => n.abs);
            let inicio = ventana.inicio;
            if (!ventana.fija && pisadas.length) {
                const lo = Math.min(...pisadas), hi = Math.max(...pisadas);
                if (lo < inicio || hi > inicio + cuantos - 1) {
                    inicio = Math.max(1, Math.min(maxTraste - cuantos + 1, Math.round((lo + hi) / 2 - (cuantos - 1) / 2)));
                }
            }
            useEffect(() => { if (inicio !== ventana.inicio) setVentana(w => ({ ...w, inicio })); }, [inicio]);
            // Con la lupa fijada, las notas solo se buscan dentro de ella.
            motor.ventana = { inicio, cuantos, fija: ventana.fija };

            const raizGrados = v.acorde && v.acorde.raiz !== null ? v.acorde.raiz : (v.suelta ? pcDe(v.suelta.midi) : null);
            const etiquetaDe = (midi) => {
                const pc = pcDe(midi);
                const grado = raizGrados === null ? null : INTERVAL_DEGREES[(pc - raizGrados + 12) % 12];
                return { etiqueta: c.etiqueta === "grado" && grado ? grado : NOTAS_ESCUCHA[pc], grado: grado || "1" };
            };
            const opacidadDe = (n) => {
                if (n.suena) return 1;
                if (!c.permanencia) return 0;
                const x = Math.min(1, (ahora - n.hasta) / c.permanencia);
                return Math.max(0, 1 - x * x);   // se sostiene y cae al final
            };
            const alAire = Array.from({ length: numStrings }, (_, s) => {
                const n = v.notas.filter(x => x.s === s && x.abs === 0).sort((a, b) => opacidadDe(b) - opacidadDe(a))[0];
                return n ? { s, nota: { ...etiquetaDe(n.midi), opacidad: opacidadDe(n) } } : { s, marca: "none" };
            });
            const notasMapa = v.notas
                .filter(n => n.abs >= inicio && n.abs <= inicio + cuantos - 1)
                .map(n => ({ s: n.s, f: n.abs - inicio + 1, ...etiquetaDe(n.midi), opacidad: opacidadDe(n) }));
            const escena = {
                v: 1,
                titulo: "",
                numStrings, numFrets: cuantos, startingFret: inicio,
                afinacion: afinacion.slice(0, numStrings),
                numerosTraste: "left",
                orientacion: "horizontal",
                alAire,
                envolventes: null,
                mapa: { tipo: "escucha", notas: notasMapa },
                recorrido: null,
                acorde: null
            };

            // Lo de arriba: el acorde si lo hay y es reciente; si no, la nota sola.
            const acordeReciente = v.acorde && (ahora - v.acorde.cuando < Math.max(1500, c.permanencia + 800));
            const hayNotaSuelta = !!v.suelta;
            const grande = hayNotaSuelta ? v.suelta.nombre.replace(/-?\d+$/, "") : (v.acorde ? v.acorde.nombre : "—");
            const apagado = !hayNotaSuelta && !acordeReciente;

            /* --- Pantalla completa (solo la mesa) --- */
            const entrar = async () => {
                setCompleta(true); setHoja(false);
                const el = raiz.current;
                try { if (el && el.requestFullscreen && !document.fullscreenElement) await el.requestFullscreen(); } catch (err) {}
                try { if (navigator.wakeLock) wake.current = await navigator.wakeLock.request("screen"); } catch (err) {}
            };
            const salir = async () => {
                setCompleta(false);
                try { if (document.fullscreenElement) await document.exitFullscreen(); } catch (err) {}
                try { if (wake.current) { await wake.current.release(); wake.current = null; } } catch (err) {}
            };
            useEffect(() => {
                const cambio = () => { if (!document.fullscreenElement) { setCompleta(false); if (wake.current) { wake.current.release().catch(() => {}); wake.current = null; } } };
                document.addEventListener("fullscreenchange", cambio);
                return () => { document.removeEventListener("fullscreenchange", cambio); if (wake.current) wake.current.release().catch(() => {}); };
            }, []);
            const despertar = () => {
                setMandosVisibles(true);
                clearTimeout(ocultar.current);
                ocultar.current = setTimeout(() => setMandosVisibles(false), 2500);
            };
            useEffect(() => { if (completa) despertar(); return () => clearTimeout(ocultar.current); }, [completa]);

            const pisarAfinador = () => setConfig({ pestana: enAfinador ? "mastil" : "afinador" });
            const vivo = useRef(null);
            vivo.current = { e, completa, entrar, salir, pisarAfinador };
            useEffect(() => {
                const alPulsar = (ev) => {
                    const foco = document.activeElement;
                    if (foco && (foco.tagName === "INPUT" || foco.tagName === "TEXTAREA" || foco.tagName === "SELECT" || foco.isContentEditable)) return;
                    if (ev.ctrlKey || ev.metaKey || ev.altKey) return;
                    if (ev.key === " ") { ev.preventDefault(); vivo.current.e.alternar(); }
                    else if (ev.key === "f" || ev.key === "F") { ev.preventDefault(); vivo.current.completa ? vivo.current.salir() : vivo.current.entrar(); }
                    else if (ev.key === "t" || ev.key === "T") { ev.preventDefault(); vivo.current.pisarAfinador(); }
                    else if (ev.key === "Escape" && vivo.current.completa) vivo.current.salir();
                };
                window.addEventListener("keydown", alPulsar);
                return () => window.removeEventListener("keydown", alPulsar);
            }, []);

            const propsVentana = {
                instrumento,
                inicio,
                cuantos,
                orientacion: "horizontal",
                className: "flex",
                onCambiar: (ini, cu) => {
                    setVentana({ inicio: ini, fija: true });
                    if (cu !== cuantos) setConfig({ trastes: Math.min(12, Math.max(4, cu)) });
                }
            };

            const iconoCompleta = (
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    {completa
                        ? <path d="M9 4v5H4M15 4v5h5M9 20v-5H4M15 20v-5h5" />
                        : <path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5" />}
                </svg>
            );

            // Lo que va en las pantallas de los pedales.
            const entradas = [{ id: "", nombre: "La del sistema" }, ...e.entradas.filter(d => d.id && d.id !== "default")];
            const entradaActual = entradas.find(d => d.id === c.deviceId) || entradas[0];
            const opsAfinador = opcionesAfinador(nombreTaller);
            const afinadorActual = opsAfinador.find(o => o.id === c.afinador) || opsAfinador[0];
            const guardada = motor.huellaActual();
            const estadoRed = { apagada: "APAGADA", cargando: "CARGANDO…", lista: `LISTA · ${motor.redMs} MS`, error: "NO CARGÓ" }[motor.redEstado] || "";
            const d = motor.diag;
            const avisoCanal = (() => {
                if (!motor.activo || !d || c.canal === "mezcla" || !d.canales || d.canales[0] === null) return null;
                const elegido = c.canal === "2" ? 1 : 0, otro = 1 - elegido;
                return d.canales[elegido] < -80 && d.canales[otro] > -65 ? otro + 1 : null;
            })();
            const empezarCalibracion = () => { if (enAfinador) setConfig({ pestana: "mastil" }); motor.empezarCalibracion(); setHoja(false); };

            const pedalera = (
                <aside class={`k6-inspector k11-pedalera k14-pedalera${hoja ? " k14-pedalera--abierta" : ""}`} aria-label="Pedalera de Escucha">
                    <div class="k6-inspector__cabeza k14-pedalera__cabeza">
                        <div>
                            <h2 class="k6-inspector__titulo">Pedalera</h2>
                            <p class="k8-pedalera-titulo__sub">Escucha</p>
                        </div>
                        <BotonIcono icono="cerrar" etiqueta="Cerrar la pedalera" onClick={() => setHoja(false)} className="k14-solo-movil" />
                    </div>
                    <div class="k6-inspector__cuerpo">
                        <div class="k6-pedalera">
                            <div class="k6-rack">
                                {/* ============ ENTRADA ============ */}
                                <Pedal id="esc-entrada" nombre="Entrada" led={e.abierta} ancho
                                       pisador={<Pisador etiqueta={e.abierta ? "Escuchando" : "Escuchar"} activo={e.abierta} onPisar={e.alternar} ayuda="Espacio" />}>
                                    <Pantalla etiqueta="Entrada de audio" rotuloAlPasar valor={entradaActual.nombre}
                                              onAnterior={() => setConfig({ deviceId: ciclar(entradas.map(x => x.id), c.deviceId, -1) })}
                                              onSiguiente={() => setConfig({ deviceId: ciclar(entradas.map(x => x.id), c.deviceId, 1) })} />
                                    <div class="k14-medidor k14-medidor--lcd" title="Nivel de entrada (la raya es la puerta)">
                                        <span class="k14-medidor__barra" style={{ width: `${Math.round(v.nivel * 100)}%` }} />
                                        <span class="k14-medidor__puerta" style={{ left: `${Math.round(((-70 + 50 * c.puerta) + 70) / 70 * 100)}%` }} />
                                    </div>
                                    <div class="k14-fila">
                                        <Pantalla etiqueta="Canal de la interfaz" valor={c.canal === "mezcla" ? "CANAL 1+2" : `CANAL ${c.canal}`}
                                                  onAnterior={() => setConfig({ canal: ciclar(["1", "2", "mezcla"], c.canal, -1) })}
                                                  onSiguiente={() => setConfig({ canal: ciclar(["1", "2", "mezcla"], c.canal, 1) })} />
                                        <Perilla etiqueta="Puerta" valor={Math.round(-70 + 50 * c.puerta)} min={-70} max={-20} paso={1} formato={(x) => `${x} dB`}
                                                 onCambio={(x) => setConfig({ puerta: (x + 70) / 50 })} />
                                        <BotonPedal icono="altavoz" rotulo={calibrando ? "Oyendo…" : "Silencio"} ayuda="Sin tocar: mide el ruido de la interfaz y pone la puerta justo encima"
                                                    desactivado={!e.abierta || calibrando} onClick={calibrarSilencio} />
                                    </div>
                                    {avisoCanal && <button type="button" class="k14-aviso-canal" onClick={() => setConfig({ canal: String(avisoCanal) })}>La guitarra entra por el canal {avisoCanal}: usarlo</button>}
                                    {e.error && <p class="k14-error" role="alert">{e.error}</p>}
                                </Pedal>

                                {/* ============ AFINADOR ============ */}
                                <Pedal id="esc-afinador" nombre="Afinador" led={enAfinador}
                                       pisador={<Pisador etiqueta={enAfinador ? "Afinando" : "Afinar"} activo={enAfinador} onPisar={pisarAfinador} ayuda="T" />}>
                                    <Pantalla etiqueta={afinadorActual.txt} rotuloAlPasar valor={afinadorActual.corto} titulo={afinadorActual.txt}
                                              onAnterior={() => setConfig({ afinador: ciclar(opsAfinador.map(o => o.id), c.afinador, -1) })}
                                              onSiguiente={() => setConfig({ afinador: ciclar(opsAfinador.map(o => o.id), c.afinador, 1) })} />
                                    <Perilla etiqueta="La" valor={c.refLa} min={430} max={450} paso={1} formato={(x) => `${x} Hz`} onCambio={(x) => setConfig({ refLa: x })} />
                                </Pedal>

                                {/* ============ TU GUITARRA ============ */}
                                <Pedal id="esc-guitarra" nombre="Tu guitarra" led={!!motor.calibracion && !motor.calibracion.hecho}
                                       pisador={<Pisador etiqueta={motor.calibracion ? "Enseñando" : guardada ? "Otra vez" : "Enseñar"} activo={!!motor.calibracion}
                                                         desactivado={!e.abierta && !motor.calibracion}
                                                         ayuda={e.abierta ? "Toca cada cuerda al aire y en el traste 12 (un minuto)" : "Pisa «Escuchar» primero"}
                                                         onPisar={() => (motor.calibracion ? motor.cancelarCalibracion() : empezarCalibracion())} />}>
                                    <Pantalla etiqueta="Calibración" rotuloAlPasar
                                              valor={guardada ? `LISTA · ${new Date(guardada.fecha).toLocaleDateString("es", { day: "numeric", month: "short" }).toUpperCase()}` : "SIN CALIBRAR"}
                                              titulo={guardada ? "La cuerda sale de cómo suena cada nota" : "La cuerda se adivina por dónde venías tocando"} />
                                    {guardada && !motor.calibracion && <BotonPedal icono="papelera" rotulo="Borrar" ayuda="Borrar la calibración de esta afinación" onClick={() => { motor.borrarCalibracion(); setCuadro(n => n + 1); }} />}
                                </Pedal>

                                {/* ============ MOTOR ============ */}
                                <Pedal id="esc-motor" nombre="Motor" led={c.motor === "preciso" && motor.redEstado === "lista"}>
                                    <Conmutador etiqueta="Motor de detección" valor={c.motor} onCambio={(id) => setConfig({ motor: id })}
                                                opciones={[{ id: "rapido", label: "Rápido", ayuda: "Al instante; acordes por el espectro" }, { id: "preciso", label: "Preciso", ayuda: "Red neuronal: mejor con acordes, ~0,2 s más lenta" }]} />
                                    <Pantalla etiqueta="Red neuronal" rotuloAlPasar valor={c.motor === "preciso" ? `RED ${estadoRed}` : "AL INSTANTE"} />
                                </Pedal>

                                {/* ============ VISTA ============ */}
                                <Pedal id="esc-vista" nombre="Vista">
                                    <Conmutador etiqueta="Qué se escribe en cada nota" valor={c.etiqueta} onCambio={(id) => setConfig({ etiqueta: id })}
                                                opciones={[{ id: "nota", label: "Notas" }, { id: "grado", label: "Grados" }]} />
                                    <div class="k14-fila">
                                        <Perilla etiqueta="Se queda" valor={c.permanencia} min={0} max={3000} paso={50} formato={(x) => `${(x / 1000).toFixed(x % 1000 ? 2 : 0)} s`}
                                                 onCambio={(x) => setConfig({ permanencia: x })} />
                                        <Perilla etiqueta="Trastes" valor={c.trastes} min={4} max={12} paso={1} onCambio={(x) => setConfig({ trastes: x })} />
                                    </div>
                                    {ventana.fija && <BotonPedal icono="adelante" rotulo="Seguir" ayuda="Volver a seguir la mano (ahora las notas solo se buscan dentro de la lupa)" onClick={() => setVentana(w => ({ ...w, fija: false }))} />}
                                </Pedal>

                                {/* ============ MONITOR ============ */}
                                <Pedal id="esc-monitor" nombre="Monitor" ancho led={monitor}
                                       pisador={<Pisador etiqueta={monitor ? "Ocultar" : "Ver qué oye"} activo={monitor} onPisar={() => setMonitor(x => !x)} />}>
                                    {monitor && (
                                        !d || !motor.activo ? <p class="k14-diag k14-diag--vacio">Pisa «Escuchar» para ver qué está oyendo Kharo.</p> : (
                                            <dl class="k14-diag" aria-label="Lo que oye Kharo">
                                                {[
                                                    ["Entrada", d.pista],
                                                    ["Pista", d.ajustes],
                                                    ["Audio", d.contexto, !/running/.test(d.contexto)],
                                                    ["Canal 1·2", d.canales.map(x => (x === null || x < -100 ? "—" : `${x} dB`)).join(" · ")],
                                                    ["Nivel", `${d.rmsDb} dB (pico ${d.picoDb}) · puerta ${d.puertaDb}`, d.rmsDb <= d.puertaDb],
                                                    ["Altura", d.hz ? `${d.hz} Hz · claridad ${d.claridad}` : "—"],
                                                    ["Modo", d.modo],
                                                    ["Decide", d.decide],
                                                    ["Cuerda", d.cuerda],
                                                    ["Huella", d.huella],
                                                    ["Calibra", d.calibracion],
                                                    ["Red", d.red, motor.redEstado === "error"]
                                                ].map(([rot, val, aviso]) => (
                                                    <React.Fragment key={rot}>
                                                        <dt>{rot}</dt>
                                                        <dd class={aviso ? "k14-diag__aviso" : ""}>{val}</dd>
                                                    </React.Fragment>
                                                ))}
                                            </dl>
                                        )
                                    )}
                                </Pedal>
                            </div>
                        </div>
                    </div>
                </aside>
            );

            return (
                <div class={`k14 k14--pedalera${completa ? " k14--completa" : ""}${completa && !mandosVisibles ? " k14--quieta" : ""}`} ref={raiz}
                     onPointerMove={completa ? despertar : undefined}>
                    <section class={`k14-mesa${enAfinador ? " k14-mesa--afinador" : ""}`} aria-label={enAfinador ? "Afinador" : "Lo que suena"}
                             onDoubleClick={(ev) => { if (enAfinador || ev.target.closest("button, input, select, label, [role=slider]")) return; completa ? salir() : entrar(); }}>
                        {!completa && <TituloModo flota nombre={enAfinador ? "Afinador" : "Escucha"} />}
                        <div class="k14-mesa__botones">
                            {!completa && (
                                <button type="button" class="k14-mesa__boton k14-solo-movil" onClick={() => setHoja(true)} aria-label="Abrir la pedalera">
                                    <Icono nombre="panel" tam={18} />
                                </button>
                            )}
                            {!enAfinador && (
                                <button type="button" class="k14-mesa__boton" onClick={completa ? salir : entrar}
                                        aria-label={completa ? "Salir de pantalla completa (Esc)" : "Pantalla completa (F)"}
                                        title={completa ? "Salir (Esc)" : "Pantalla completa (F)"}>
                                    {iconoCompleta}
                                </button>
                            )}
                        </div>
                        {enAfinador ? <AfinadorMesa e={e} /> : (
                            <React.Fragment>
                                <div class={`k14-nombre${apagado ? " k14-nombre--apagado" : ""}`} aria-live="polite">
                                    <span class="k14-nombre__grande">{grande}</span>
                                    {hayNotaSuelta && (
                                        <span class="k14-nombre__cents" title="Desafinación en cents">
                                            {v.suelta.nombre.match(/-?\d+$/)[0]} · {v.suelta.cents > 0 ? "+" : ""}{v.suelta.cents}¢
                                        </span>
                                    )}
                                </div>
                                <div class="k14-mastil" ref={mastilRef}>
                                    <DiagramaKharo escena={escena} />
                                </div>
                                {!completa && <VentanaMastil {...propsVentana} />}
                                {!completa && <CalibracionMesa e={e} bases={e.bases} onAfinar={() => setConfig({ pestana: "afinador" })} />}
                            </React.Fragment>
                        )}
                        {/* Calibrando con el afinador abierto: un recordatorio para volver. */}
                        {enAfinador && motor.calibracion && !motor.calibracion.hecho && (
                            <button type="button" class="k10-boton k10-boton--primario k14-volver-cal" onClick={() => setConfig({ pestana: "mastil" })}>
                                Ya está afinada: seguir enseñándola
                            </button>
                        )}
                    </section>
                    {!completa && pedalera}
                    {!completa && hoja && <div class="k14-velo k14-solo-movil" onClick={() => setHoja(false)} aria-hidden="true" />}
                </div>
            );
        }
