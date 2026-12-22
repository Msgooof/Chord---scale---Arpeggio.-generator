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
         *   <Banda>      la sección: el menú de objetivos (banda-ideas.js), los
         *                acordes con su mástil y la pedalera.
         *
         * ===================================================================== */

        const BC = window.BandaCore;
        const BANDA_CLAVE = "kharo.banda.v1";
        const BANDA_POR_DEFECTO = {
            progresion: "ii-v-i", tono: 0, cadaAcorde: "igual",
            estilo: "swing", tempo: 140, swing: null,
            formacion: "banda", figuras: {}, mudos: {},
            intensidad: "media", volumen: 0.8, cuenta: true,
            humano: 0.6, sonidos: {}, idea: "penta-tono", zona: null, etiquetas: "nota", orientacion: "horizontal"
        };
        function cargarBanda() {
            try {
                const c = JSON.parse(localStorage.getItem(BANDA_CLAVE));
                if (c && typeof c === "object") {
                    const sig = { ...BANDA_POR_DEFECTO, ...c, figuras: { ...(c.figuras || {}) }, mudos: { ...(c.mudos || {}) }, sonidos: { ...(c.sonidos || {}) } };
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
            const variar = (vuelta) => BC.arreglar(acordes, est.id, { figuras, suenan, intensidad, swing, humano: c.humano, vuelta });
            const sonidos = BC.sonidosDe(est, c.sonidos);
            return { prog, est, form, acordes, arreglo: variar(0), variar, sonidos, figuras, suenan, swing, clave: `${prog.id}|${c.tono}|${c.cadaAcorde}` };
        }

        /* --- EL MOTOR -------------------------------------------------------------- */

        const BANDA_ADELANTO = 0.15;
        /* 0.24 · Los sonidos: grabaciones con varias fuerzas (vendor/sonidos/banda,
         * con su indice.json) y, para la acústica, el nylon y el bajo eléctrico,
         * las de una sola fuerza de siempre: a esas se les abre o se les cierra el
         * brillo según lo fuerte que se toque. Todo local. */
        // Cuánto suena cada pieza a fuerza 1 (las muestras vienen igualadas por energía).
        const PESO_PIEZA = { bombo: 1.05, caja: 0.8, aro: 0.62, hhc: 0.4, hho: 0.38, hhp: 0.32, ride: 0.85, campana: 0.5, crash: 0.5, escobilla: 0.8, barrido: 0.55, tomalto: 0.72, tombajo: 0.85 };
        // Y cada instrumento en la mezcla.
        const PESO_INSTRUMENTO = { bateria: 1.2, bajo: 0.88, piano: 1.35, guitarra: 1.25 };
        const JUEGOS = {
            contrabajo: { peso: 1.5, soltar: 0.07 }, electrico: { peso: 0.9, soltar: 0.05, carpeta: "bass-electric" },
            piano: { peso: 1.25, soltar: 0.16 }, rhodes: { peso: 1.2, soltar: 0.12 },
            electrica: { peso: 1.15, soltar: 0.08 }, acustica: { peso: 0.62, soltar: 0.1, carpeta: "guitar-acoustic" }, nylon: { peso: 0.62, soltar: 0.1, carpeta: "guitar-nylon" }
        };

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
                this.cola = []; this.pidiendo = 0; this.turno = {};            // qué toma de cada pieza toca (se alternan)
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
                    this.montarMesa(ctx);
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
            /* La mesa: cada instrumento con su canal (color y sitio en el estéreo) y
             * todos en la misma sala, para que suenen a cuatro personas juntas. */
            montarMesa(ctx) {
                this.buses = {}; this.canal = {};
                const filtro = (tipo, frecuencia, q, db) => { const f = ctx.createBiquadFilter(); f.type = tipo; f.frequency.value = frecuencia; f.Q.value = q; f.gain.value = db || 0; return f; };
                const sala = ctx.createConvolver();
                sala.buffer = this.crearSala(ctx);
                this.sala = ctx.createGain();
                sala.connect(this.sala);
                const ENVIO = { bateria: 0.2, bajo: 0.05, piano: 0.24, guitarra: 0.24 }, LADO = { bateria: 0, bajo: 0, piano: -0.22, guitarra: 0.32 };
                BC.INSTRUMENTOS.forEach(i => {
                    const bus = this.buses[i] = ctx.createGain(); bus.gain.value = PESO_INSTRUMENTO[i];
                    const envio = ctx.createGain(); envio.gain.value = ENVIO[i];
                    bus.connect(envio); envio.connect(sala);
                    const lado = ctx.createStereoPanner(); lado.pan.value = LADO[i]; lado.connect(bus);
                    this.canal[i] = lado;
                });
                // El bajo sin barro y el piano sin pelearse con él.
                const bajo = filtro("peaking", 240, 0.8, -2.5); bajo.connect(this.canal.bajo); this.canal.bajo = bajo;
                const teclas = filtro("lowshelf", 220, 0.7, -3); teclas.connect(this.canal.piano); this.canal.piano = teclas;
                // La eléctrica, por un ampli limpio: un poco de saturación y la caja del altavoz.
                const amp = ctx.createWaveShaper(), curva = new Float32Array(1025);
                for (let k = 0; k <= 1024; k++) { const x = k / 512 - 1; curva[k] = Math.tanh(1.8 * x) / 1.8; }
                amp.curve = curva; amp.oversample = "2x";
                const caja = filtro("lowpass", 4600, 0.6), medios = filtro("peaking", 700, 0.8, 1.5), graves = filtro("highpass", 90, 0.7);
                amp.connect(graves); graves.connect(medios); medios.connect(caja); caja.connect(this.canal.guitarra);
                this.canal.electrica = amp;
            }
            // Una sala pequeña de ensayo: primeras paredes y una cola corta que se va apagando.
            crearSala(ctx) {
                const largo = Math.floor(ctx.sampleRate * 1.1), b = ctx.createBuffer(2, largo, ctx.sampleRate);
                for (let c = 0; c < 2; c++) {
                    const d = b.getChannelData(c); let y = 0;
                    for (let k = 0; k < largo; k++) {
                        const t = k / ctx.sampleRate, brillo = 0.55 * Math.exp(-t * 3) + 0.06;
                        y += (Math.random() * 2 - 1 - y) * brillo;
                        d[k] = t < 0.012 ? 0 : y * Math.exp(-t * 6.2) * Math.min(1, (t - 0.012) / 0.03) * 0.5;
                    }
                    [0.0071, 0.0113, 0.0167, 0.0229, 0.0311, 0.0427].forEach((t, k) => { d[Math.floor((t + c * 0.0013) * ctx.sampleRate)] += (k % 2 ? -1 : 1) * 0.42 * Math.exp(-k * 0.35); });
                }
                return b;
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
                    try { this.sala.disconnect(vieja); } catch (e) {}
                }
                this.bajoVivo = this.charles = null;
                this.sesion = ctx.createGain();
                this.sesion.connect(this.maestro);
                BC.INSTRUMENTOS.forEach(i => this.buses[i].connect(this.sesion));
                this.sala.connect(this.sesion);
            }

            /* --- Las muestras --- */
            /* De ocho en ocho y con tres intentos: son muchas, y un servidor pequeño
             * rechaza las que le llegan de golpe. */
            async traer(url) {
                if (this.pidiendo >= 8) await new Promise(ok => this.cola.push(ok));
                this.pidiendo++;
                try {
                    for (let n = 1; ; n++) {
                        try {
                            const r = await fetch(url);
                            if (r.ok) return await r.arrayBuffer();
                            if (r.status === 404) throw new Error("falta " + url);
                            throw new TypeError(url);
                        } catch (e) {
                            if (n === 3 || !(e instanceof TypeError)) throw e;
                            await new Promise(ok => setTimeout(ok, 250 * n));
                        }
                    }
                } finally {
                    this.pidiendo--;
                    if (this.cola.length) this.cola.shift()();
                }
            }
            buffer(url) { return this.traer(url).then(b => this.ctx.decodeAudioData(b)); }
            indice() {
                return this._indice || (this._indice = this.traer("vendor/sonidos/banda/indice.json").then(b => JSON.parse(new TextDecoder().decode(b)))
                    .catch(e => { this._indice = null; throw e; }));
            }
            /* Un juego de notas: { notas: [{ midi, capas: [[buffer, …], …] }] }, de la
             * capa más suave a la más fuerte. Se carga la primera vez que hace falta. */
            juego(nombre) {
                if (this.juegos[nombre]) return this.juegos[nombre].promesa;
                const j = this.juegos[nombre] = { notas: [] }, J = JUEGOS[nombre];
                const de = (url) => this.buffer(url).catch(() => null);
                const lista = J.carpeta
                    ? Promise.all(MUESTRAS_GUITARRA[J.carpeta].map(n => de(`vendor/sonidos/${J.carpeta}/${n.replace("#", "s")}.mp3`).then(b => ({ midi: notaAMidi(n), capas: [[b]] }))))
                    : this.indice().then(ind => Promise.all(ind.notas[nombre].map(n => Promise.all(n.c.map(([capa, tomas]) =>
                        Promise.all(Array.from({ length: tomas }, (_, k) => de(`vendor/sonidos/banda/${nombre}-${n.k}-${capa}-${k + 1}.mp3`)))))
                        .then(capas => ({ midi: n.m, capas })))));
                j.promesa = lista.then(l => {
                    j.notas = l.map(n => ({ midi: n.midi, capas: n.capas.map(c => c.filter(Boolean)).filter(c => c.length) })).filter(n => n.capas.length).sort((a, b) => a.midi - b.midi);
                    j.listo = true;
                });
                return j.promesa;
            }
            cargarBateria() {
                return this._bateria || (this._bateria = this.indice().then(ind => Promise.all(Object.keys(ind.bateria).map(p =>
                    Promise.all(ind.bateria[p].map(capa => Promise.all(capa.map(f => this.buffer(`vendor/sonidos/banda/bateria-${f}.mp3`).catch(() => null)))))
                        .then(capas => { this.bateria[p] = capas.map(c => c.filter(Boolean)).filter(c => c.length); })))));
            }
            // Los instrumentos que tocan ahora: los del ritmo o los elegidos en el pedal.
            sonidos() { return (this.datos && (this.datos.sonidos || BC.sonidosDe(this.datos.est))) || { bajo: "contrabajo", piano: "piano", guitarra: "electrica" }; }
            cargar() {
                const s = this.sonidos(), tocan = (this.datos && this.datos.suenan) || BC.INSTRUMENTOS;
                return Promise.all([this.cargarBateria(), ...["bajo", "piano", "guitarra"].filter(i => tocan.includes(i)).map(i => this.juego(s[i]))]).then(() => { this.listo = true; });
            }

            /* --- Lo que se toca --- */
            poner(datos) {
                if (!this.datos || !this.sonando) { this.datos = datos; this.pendiente = null; return; }
                this.pendiente = { datos, reinicia: datos.clave !== this.datos.clave };
                // Lo que falte por cargar, se pide ya: suena en cuanto llega.
                const s = datos.sonidos || BC.sonidosDe(datos.est);
                ["bajo", "piano", "guitarra"].forEach(i => { if (datos.suenan.includes(i)) this.juego(s[i]); });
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
                        if (this.cursor >= total - 1e-9) {
                            this.inicio += total * spp; this.cursor = 0; this.vuelta++;
                            // Otra vuelta, otra manera de tocarla.
                            if (this.datos.variar) this.datos = { ...this.datos, arreglo: this.datos.variar(this.vuelta) };
                        }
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
                    const t = this.inicio + e.t * spp + (e.ms || 0) / 1000;
                    const atraso = this.ctx.currentTime - t;
                    if (atraso > 0) { this.stats.tarde++; this.stats.peorAtraso = Math.max(this.stats.peorAtraso, atraso); }
                    this.stats.programados++;
                    this.tocar(e, Math.max(t, this.ctx.currentTime), spp);
                }
            }

            /* Una toma de la capa que le toca a esa fuerza, nunca la misma dos veces
             * seguidas. Entre dos capas decide el azar: el cambio no se nota. */
            toma(clave, capas, fuerza) {
                const c = Math.max(0, Math.min(capas.length - 1, Math.floor(fuerza * capas.length + (Math.random() - 0.5) * 0.5)));
                const tomas = capas[c], id = clave + c;
                let k = Math.floor(Math.random() * tomas.length);
                if (tomas.length > 1 && k === this.turno[id]) k = (k + 1) % tomas.length;
                this.turno[id] = k;
                return tomas[k];
            }
            golpe(pieza, t, fuerza) {
                const capas = this.bateria[pieza];
                if (!capas || !capas.length) return;
                const s = this.ctx.createBufferSource(), g = this.ctx.createGain();
                s.buffer = this.toma(pieza, capas, fuerza);
                g.gain.value = Math.pow(fuerza, 1.35) * (PESO_PIEZA[pieza] || 0.4);
                s.connect(g); g.connect(this.canal.bateria);
                // El charles es uno: cerrarlo o pisarlo corta el que estaba abierto.
                if (pieza === "hhc" || pieza === "hhp" || pieza === "hho") {
                    if (this.charles) this.charles.gain.setTargetAtTime(0, t, 0.018);
                    this.charles = pieza === "hho" ? g : null;
                }
                s.start(t);
            }
            nota(nombre, canal, midi, t, durS, volumen, fuerza, muerta) {
                const j = this.juegos[nombre], J = JUEGOS[nombre];
                if (!j || !j.notas.length) return null;
                const base = j.notas.reduce((m, x) => Math.abs(x.midi - midi) < Math.abs(m.midi - midi) ? x : m);
                const s = this.ctx.createBufferSource(), g = this.ctx.createGain();
                s.buffer = this.toma(nombre + base.midi, base.capas, fuerza);
                // La afinación medida de la muestra, y un par de centésimas de persona.
                s.playbackRate.value = Math.pow(2, (midi - base.midi + (Math.random() - 0.5) * 0.05) / 12);
                const suelta = muerta ? 0.018 : J.soltar, dura = muerta ? 0.045 : Math.max(0.05, durS);
                g.gain.setValueAtTime(volumen * J.peso * (muerta ? 0.6 : 1), t);
                g.gain.setTargetAtTime(0, t + dura, suelta);
                let sale = s;
                if (base.capas.length === 1 || muerta) {
                    const f = this.ctx.createBiquadFilter();
                    f.type = "lowpass"; f.Q.value = 0.3;
                    f.frequency.value = muerta ? 900 : 1100 + 9500 * Math.pow(fuerza, 1.6);
                    s.connect(f); sale = f;
                }
                sale.connect(g); g.connect(canal);
                s.start(t);
                s.stop(t + dura + suelta * 8);
                return g;
            }
            tocar(e, t, spp) {
                if (e.inst === "bateria") { this.golpe(e.pieza, t, e.fuerza); return; }
                const durS = e.dur * spp, elegido = this.sonidos()[e.inst], f = e.fuerza;
                // Mientras llega el instrumento nuevo, sigue el que ya estaba.
                const listo = (n) => this.juegos[n] && this.juegos[n].listo;
                const juego = listo(elegido) ? elegido : BC.SONIDOS[e.inst].map(x => x.id).find(listo);
                if (!juego) return;
                if (e.inst === "bajo") {
                    // Una cuerda y luego otra: la nota nueva apaga la anterior.
                    if (this.bajoVivo) this.bajoVivo.gain.setTargetAtTime(0, t, 0.014);
                    this.bajoVivo = this.nota(juego, this.canal.bajo, e.midis[0], t, durS * 0.96, 0.95 * Math.pow(f, 0.9), f, e.muerta);
                    return;
                }
                const n = e.midis.length;
                if (e.inst === "piano") {
                    // Los dedos no caen a la vez, y la voz de arriba canta un poco más.
                    const v = 0.62 * Math.pow(f, 1.1) / Math.pow(n, 0.4);
                    const orden = e.midis.slice().sort((a, b) => a - b);
                    orden.forEach((m, k) => this.nota(juego, this.canal.piano, m, t + k * 0.0022 + Math.random() * 0.007, durS, v * (k === n - 1 ? 1.12 : 0.9 + Math.random() * 0.1), Math.min(1, f * (k === n - 1 ? 1.05 : 0.95))));
                    return;
                }
                // La guitarra: la púa pasa por las cuerdas, de abajo arriba o al revés, más despacio cuanto más suave.
                const canal = juego === "electrica" ? this.canal.electrica : this.canal.guitarra;
                const v = 0.55 * Math.pow(f, 1.05) / Math.pow(n, 0.4);
                const orden = e.dir === "u" ? e.midis.slice().reverse() : e.midis;
                const paso = (e.dir === "u" ? 0.006 : 0.008) + (1 - f) * 0.008 + Math.random() * 0.003;
                orden.forEach((m, k) => this.nota(juego, canal, m, t + k * paso, durS - k * paso, v * (0.88 + Math.random() * 0.16), f * (e.dir === "u" ? 0.9 : 1), e.muerta));
            }

            /* Una frase de ejemplo, con la banda parada: los mismos eventos del
             * arreglo, tocados una vez. Devuelve lo que dura en segundos. */
            async oirFrase(eventos, bpm) {
                if (this.sonando) return 0;
                this.asegurar();
                this.nuevaSesion();
                const mudos = this.mudos; this.setMezcla(this.volumenGeneral ?? 0.8, {}); this.mudos = mudos;
                const id = this.frase = {};
                const s = this.sonidos(), usa = new Set(eventos.map(e => e.inst));
                await Promise.all([...usa].map(i => this.juego(s[i])));
                if (this.sonando || this.frase !== id) return 0;
                const spp = 60 / bpm, t0 = this.ctx.currentTime + 0.06;
                eventos.forEach(e => this.tocar(e, t0 + e.t * spp, spp));
                return Math.max(...eventos.map(e => e.t + e.dur)) * spp;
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
            const sonidosClave = JSON.stringify(config.sonidos);
            const datos = React.useMemo(() => armarBanda(config),
                [config.progresion, config.tono, config.cadaAcorde, config.estilo, config.swing, config.formacion, figurasClave, config.intensidad, config.humano, sonidosClave]);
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

        const mod12b = (n) => ((n % 12) + 12) % 12;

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

        /* --- LA SECCIÓN (0.24, tercera vuelta) ------------------------------------------
         * El menú de Ejercicios a la izquierda con los objetivos para improvisar
         * (banda-ideas.js), los acordes en el centro, cada uno con su mástil, y la
         * pedalera a la derecha. La tira, la lista y la hoja son las de
         * ejercicios.css; lo propio (.bi-) está en banda.css. */
        const BI = window.BandaIdeas;
        const NOMBRE_INSTRUMENTO = { bateria: "Batería", bajo: "Bajo", piano: "Piano", guitarra: "Guitarra" };
        // Los objetivos que además tienen su ensayo a fondo (teoria-core.js).
        const ENSAYO_DE = { "penta-tono": "pentatonica", "modo-acorde": "modal", "acorde-arpegio": "notas" };
        const ICONO_IDEA = {
            penta: <React.Fragment><path d="M3 5h18M3 10h18M3 15h18M3 20h18M12 5v15" /><circle class="ll" cx="7" cy="5" r="2.200" /><circle class="ll" cx="17" cy="10" r="2.200" /><circle class="ll" cx="7" cy="15" r="2.200" /><circle class="ll" cx="17" cy="20" r="2.200" /></React.Fragment>,
            modos: <React.Fragment><path d="M3 20h3v-3h3v-3h3v-3h3V8h3V5h3" /><circle class="ll" cx="13.500" cy="6" r="2.300" /></React.Fragment>,
            acorde: <React.Fragment><ellipse cx="9" cy="19" rx="4" ry="2.500" /><ellipse cx="9" cy="13.500" rx="4" ry="2.500" /><ellipse cx="9" cy="8" rx="4" ry="2.500" /><path d="M13 19V3" /></React.Fragment>,
            fuera: <React.Fragment><path d="M3 8h10M3 13h8M3 18h10" /><path d="M20 5v9M16.500 11l3.500 3.500 3.500-3.500" /><circle class="ll" cx="20" cy="4.500" r="2.300" /><circle class="ll" cx="20" cy="19" r="2.300" /></React.Fragment>,
            comp: <React.Fragment><path d="M5 4v16M10 4v16M15 4v16M20 4v16" /><path d="M3 9h19" /><circle class="ll" cx="10" cy="13" r="2.300" /><circle class="ll" cx="15" cy="17" r="2.300" /></React.Fragment>
        };

        const LEYENDA_IDEA = [["apunta", "la nota a la que vas"], ["acorde", "del acorde"], ["escala", "de la escala"], ["fuera", "de fuera: resuelve"], ["sombra", "la misma forma, un traste arriba"]];

        /* El mástil de un acorde: cinco trastes, siempre en blanco. La nota a la que
         * vas, con anillo; las del acorde, llenas; las de la escala, huecas; la de
         * fuera, un cuadro de tinta con la flecha hacia donde resuelve. */
        function MastilIdea({ v, desde, cuantos, bases, afinacion, vertical, ancho: W, alto: H, etiquetas, estilo }) {
            const n = bases.length, bajito = H < 170;
            /* Los trastes corren de lado (la grave abajo) o hacia abajo (la grave a la
             * izquierda). `A` es donde empieza el primer traste y `da` lo que mide;
             * `C` es la primera cuerda y `dc` lo que las separa. */
            const A = vertical ? 28 : 30, da = ((vertical ? H - 12 : W - 12) - A) / cuantos;
            const sobra = vertical ? W - 32 - 18 : H - (bajito ? 48 : 58);
            const dc = Math.min(vertical ? 36 : 44, sobra / (n - 1));
            const C = (vertical ? 32 : bajito ? 15 : 18) + (sobra - dc * (n - 1)) / 2;
            const largo = (f) => A + (f - desde + .5) * da, cuerda = (s) => C + (vertical ? s : n - 1 - s) * dc;
            const P = (s, f) => (vertical ? [cuerda(s), largo(f)] : [largo(f), cuerda(s)]);
            const r = Math.max(7, Math.min(13, da * .4, dc * .46)), fin = A + cuantos * da, fc = C + (n - 1) * dc;
            const rot = (q) => etiquetas === "grado" ? q.g : q.l;
            const color = (q) => colorDeGrado(estilo, INTERVAL_DEGREES[q.i]);
            const tinta = (c) => window.OidoKharo ? window.OidoKharo.tintaPara(c) : "var(--tinta)";
            // La salida de cada nota de fuera, si está en su misma cuerda y dentro de la ventana.
            const flechas = v.forma ? v.sombra.map(q => ({ ...q, a: q.f - 1 }))
                : v.puntos.filter(q => q.papel === "fuera").map(q => { const f = v.fuera.find(z => z.pc === q.pc); return f && f.va && !f.va.en ? { ...q, a: q.f + f.va.paso } : null; }).filter(q => q && q.a >= desde && q.a < desde + cuantos);
            return (
                <svg viewBox={`0 0 ${W} ${H}`} class="ej-mastil bi-mastil" role="img" aria-label={`${v.acorde.simbolo}: ${v.notas.map(q => BI.enEs(q.l)).join(", ")}. Trastes ${desde} a ${desde + cuantos - 1}`}>
                    <g class="ej-mastil__lineas">
                        {Array.from({ length: cuantos + 1 }, (_, k) => {
                            const p = A + k * da, clase = desde === 1 && !k ? "ej-mastil__cejuela" : "ej-mastil__fila";
                            return vertical ? <line key={"f" + k} class={clase} x1={C} x2={fc} y1={p} y2={p} /> : <line key={"f" + k} class={clase} x1={p} x2={p} y1={C} y2={fc} />;
                        })}
                        {bases.map((_, s) => {
                            const p = cuerda(s);
                            return vertical ? <line key={"s" + s} class="ej-mastil__cuerda" x1={p} x2={p} y1={A} y2={fin} /> : <line key={"s" + s} class="ej-mastil__cuerda" x1={A} x2={fin} y1={p} y2={p} />;
                        })}
                    </g>
                    {bases.map((_, s) => <text key={"n" + s} class="bi-cuerda" x={vertical ? cuerda(s) : 14} y={vertical ? 16 : cuerda(s) + 4}>{afinacion[s]}</text>)}
                    {Array.from({ length: cuantos }, (_, k) => desde + k).filter((f, k) => !k || [1, 3, 5, 7, 9, 12, 15].includes(f)).map(f => (
                        <text key={f} class="ej-mastil__traste" x={vertical ? Math.max(11, C - r - 13) : largo(f)} y={vertical ? largo(f) + 5 : fc + r + (bajito ? 19 : 23)}>{f}</text>
                    ))}
                    {v.sombra.map((q, k) => {
                        const [cx, cy] = P(q.s, q.f);
                        return (
                            <g key={"z" + k} class="bi-sombra">
                                <circle cx={cx} cy={cy} r={r} />
                                {v.forma && <text x={cx} y={cy + 4}>{rot(q)}</text>}
                            </g>
                        );
                    })}
                    {/* La flecha va antes que las notas y con borde blanco: así no se funde con la cuerda. */}
                    {flechas.map((q, k) => {
                        const d = Math.sign(q.a - q.f), a = largo(q.f) + d * r, b = largo(q.a) - d * (r + 5), p = cuerda(q.s);
                        if ((b - a) * d < 5) return null;
                        const trazo = vertical ? `M${p} ${a}V${b}M${p - 5} ${b - d * 5}L${p} ${b}l5 ${-d * 5}` : `M${a} ${p}H${b}M${b - d * 5} ${p - 5}L${b} ${p}l${-d * 5} 5`;
                        return <g key={"v" + k} class="bi-flecha"><path class="bi-flecha__borde" d={trazo} /><path d={trazo} /></g>;
                    })}
                    {v.puntos.map((q, k) => {
                        const c = color(q), [cx, cy] = P(q.s, q.f), hueca = q.papel === "escala", doble = rot(q).length > 2;
                        return (
                            <g key={`${q.s}-${q.f}`} class={`ej-nota${q.papel === "apunta" ? " ej-nota--raiz" : ""}`} style={{ "--k": k }}>
                                <g>
                                    {q.papel === "apunta" && <circle class="bi-anillo" cx={cx} cy={cy} r={r + 3} />}
                                    {q.papel === "fuera"
                                        ? <rect class="bi-fuera" x={cx - r} y={cy - r} width={r * 2} height={r * 2} />
                                        : <circle class={hueca ? "bi-hueca" : ""} cx={cx} cy={cy} r={r} style={hueca ? undefined : { fill: c }} />}
                                    <text x={cx} y={cy + 4} style={{ fill: q.papel === "fuera" ? "var(--blanco)" : hueca ? "var(--tinta)" : tinta(c), fontSize: doble || r < 10 ? 10 : 12 }}>{rot(q)}</text>
                                </g>
                            </g>
                        );
                    })}
                </svg>
            );
        }

        /* Un acorde de la hoja: su nombre, sus pulsos, su mástil y lo que hay que hacer. */
        function AcordeIdea({ v, i, van, suena, viene, elegido, ventana, bases, afinacion, vertical, ancho, alto, etiquetas, estilo, onClick, dir }) {
            const a = v.acorde, meta = v.notas.find(q => q.papel === "apunta") || v.nota({ i: v.apunta }), f = v.fuera;
            const salida = (q) => `${q.l} → ${q.va.l}`;
            return (
                <button type="button" data-acorde={i} onClick={onClick} aria-pressed={elegido} aria-current={suena ? "true" : undefined}
                        class={`ej-comp bi-acorde${suena ? ` ej-comp--suena ej-comp--p${van % 2 ? "b" : "a"}` : ""}${viene ? " ej-comp--viene" : ""}${elegido ? " bi-acorde--on" : ""}`} style={{ "--k": Math.min(i, 8), "--dir": dir }}>
                    <span class="ej-comp__cab">
                        <b>{a.simbolo}</b>
                        <span class="ej-pulsos" aria-label={`${a.pulsos} pulsos`}>{Array.from({ length: a.pulsos }, (_, k) => <i key={k} class={k < van ? "ya" : k === van ? "ya es" : ""} />)}</span>
                        <small>{a.grado}</small>
                    </span>
                    <span class="ej-obra">
                        <MastilIdea v={v} desde={ventana.desde} cuantos={ventana.cuantos} bases={bases} afinacion={afinacion} vertical={vertical} ancho={ancho} alto={alto} etiquetas={etiquetas} estilo={estilo} />
                    </span>
                    <span class="bi-pie">
                        {v.partes > 1 && !v.quieto ? <span><b>{(vertical && BI.idea(v.idea).corto) || BI.idea(v.idea).nombre}</b></span>
                            : v.lado ? <span><b>un traste arriba</b>{vertical ? "" : " y vuelve"}</span>
                            : f.length ? f.filter(q => q.va).slice(0, 2).map(q => <span key={q.pc} class="bi-salida">{salida(q)}</span>)
                            : v.va ? <span class="bi-salida bi-salida--dentro">{`${meta.l} → ${BI.letra(v.va.b, v.va.i)}`}</span>
                            : v.forma ? <span>{v.nombre.split(",")[0].replace(` de ${a.simbolo}`, "").replace(` sobre ${a.simbolo}`, "")}</span>
                            : <span>{v.quieto ? "descansa en" : "cae en"} <b>{meta.l}</b> · {meta.g}</span>}
                    </span>
                </button>
            );
        }

        function Banda({ b, taller, onVerEnMastil }) {
            const { config: c, setConfig, prog, est, form, acordes } = b;
            const [hoja, setHoja] = useState(false);
            const [lista, setLista] = useState(false);        // el menú, plegado en el teléfono
            const [pos, setPos] = useState(null);
            const [menu, setMenu] = useState(null);           // { x, y, titulo, opciones }
            const [fijo, setFijo] = useState(null);           // el acorde que has tocado para leerlo
            const [oyendo, setOyendo] = useState(false);
            const [ensayoDesde, setEnsayoDesde] = useState(undefined);   // undefined = cerrado
            const estilo = useDiagramStyle();
            const { bases } = taller;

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
                    if (e.key === " ") { e.preventDefault(); vivo.current.b.alternar(); }
                    else if (e.key === "Escape") setHoja(false);
                };
                window.addEventListener("keydown", alPulsar);
                return () => window.removeEventListener("keydown", alPulsar);
            }, []);

            /* --- La idea y sus guías --- */
            const idea = BI.idea(c.idea), seccion = BI.SECCIONES.find(s => s.id === idea.seccion);
            const cuantos = 5, maxT = Math.min(MAX_TRASTE_BANDA, taller.maxTraste || MAX_TRASTE_BANDA);
            const zona = c.zona ? Math.min(c.zona, maxT - cuantos + 1) : ventanaInicial(bases, c.tono, cuantos, maxT);
            const vistas = React.useMemo(() => BI.hoja(idea.id, acordes, c.tono, prog, bases, zona, cuantos), [idea, acordes, c.tono, prog, bases.join(","), zona]);
            // Todos los diagramas enseñan los mismos trastes: los que pida la forma más ancha.
            const trastesDe = (v) => { const f = [...v.puntos, ...v.sombra].map(q => q.f); return [Math.min(...f), Math.max(...f)]; };
            const trastesForma = Math.max(cuantos, ...vistas.filter(v => v.forma).map(v => { const [a, z] = trastesDe(v); return z - a + 1; }));
            // Una forma de acompañar puede salirse de la zona: su ventana la sigue.
            const ventanaDe = (v) => {
                if (!v.forma) return { desde: zona, cuantos };
                const [a, z] = trastesDe(v), n = trastesForma;
                return { desde: Math.max(1, a - Math.floor((n - (z - a + 1)) / 2)), cuantos: n };
            };
            const elegirIdea = (id) => { setConfig({ idea: id }); setFijo(null); setLista(false); };

            /* --- Dónde va --- */
            // La banda cuenta por acordes; la hoja, por compases.
            const pulso = pos && pos.pulso >= 0 ? Math.floor(pos.pulso + 1e-6) : -1;
            const ahora = pos && pos.acorde >= 0 ? vistas.findIndex(x => pulso >= x.acorde.desde && pulso < x.acorde.desde + x.acorde.pulsos) : -1;
            const abierto = fijo !== null && fijo < vistas.length ? fijo : ahora >= 0 ? ahora : 0;
            const v = vistas[abierto];
            useEffect(() => { setFijo(null); }, [prog.id, c.cadaAcorde]);

            /* --- La hoja: cuántas columnas y cuánto mide cada acorde --- */
            const rollo = useRef(null);
            const [caja, setCaja] = useState({ w: 640, h: 420 });
            React.useLayoutEffect(() => {
                // Por fuera, sin contar la barra de desplazamiento: si contara, al salir la
                // barra cambiaría el reparto, el reparto la quitaría, y así sin parar.
                const medir = () => { const r = rollo.current; if (r) setCaja(p => (p.w === r.offsetWidth && p.h === r.offsetHeight ? p : { w: r.offsetWidth, h: r.offsetHeight })); };
                medir();
                const ro = new ResizeObserver(medir);
                ro.observe(rollo.current);
                return () => ro.disconnect();
            }, [prog.id, c.cadaAcorde]);   // la hoja se monta de nuevo con cada progresión
            // En el teléfono, los acordes van en una fila que corre de lado: el porqué queda siempre debajo.
            const enFila = caja.w < 480, vertical = c.orientacion === "vertical";
            const SEP = 12, total = vistas.length, tope = Math.max(1, Math.min(vertical ? 6 : 4, total, Math.floor((caja.w + SEP) / ((vertical ? 150 : 205) + SEP))));
            // Todos los diagramas miden lo mismo. En horizontal, las columnas que dejan menos huecos.
            const huecos = (n) => (n - total % n) % n;
            const cols = !vertical && tope > 2 && huecos(tope) && huecos(tope - 1) < huecos(tope) ? tope - 1 : tope;
            const filas = Math.ceil(total / cols), MIN = vertical ? 300 : 200;
            const visibles = Math.max(1, Math.min(filas, Math.floor((caja.h + SEP) / (MIN + SEP))));
            const alto = enFila ? (vertical ? 310 : 276) : innerHeight <= 520 ? (vertical ? 310 : 226) : Math.max(MIN, Math.min(420, (caja.h - SEP * (visibles - 1)) / visibles - (visibles < filas ? 10 : 0)));
            const ancho = enFila ? (total > 1 ? caja.w * (vertical ? .54 : .88) : caja.w) : (caja.w - SEP * (cols - 1)) / cols;
            // Con poca altura, la cabecera y el pie de cada acorde se estrechan.
            const chato = !enFila && alto < 230;
            useEffect(() => {
                const r = rollo.current, el = ahora >= 0 && r.querySelector(`[data-acorde="${ahora}"]`);
                if (!el) return;
                r.scrollTo({ top: el.offsetTop, left: el.offsetLeft, behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
            }, [ahora]);

            // La marca de la lista va detrás de lo elegido, como en Ejercicios.
            const cajaLista = useRef(null), marca = useRef(null);
            React.useLayoutEffect(() => {
                const colocar = () => {
                    const on = cajaLista.current.querySelector(".ej-it--on"), m = marca.current;
                    if (!on || !on.offsetHeight) { m.style.opacity = 0; return; }
                    m.style.opacity = 1; m.style.top = on.offsetTop + "px"; m.style.height = on.offsetHeight + "px";
                };
                colocar();
                const ro = new ResizeObserver(colocar);
                ro.observe(cajaLista.current);
                return () => ro.disconnect();
            }, [idea.id]);

            const oir = async () => {
                setOyendo(true);
                const dura = await b.motor.oirFrase(BI.frase(v, bases), 84);
                setTimeout(() => setOyendo(false), dura * 1000);
            };

            /* --- El ensayo a fondo y el mástil grande, donde los hay --- */
            const camino = ENSAYO_DE[v.idea];
            const ayuda = React.useMemo(() => camino ? BC.caminos(acordes, c.tono, prog) : null, [camino, acordes, c.tono, prog]);
            const ensayo = React.useMemo(() => ensayoDesde === undefined || !camino || !window.TeoriaKharo ? null
                : window.TeoriaKharo.ensayo({ prog, acordes, tono: c.tono, camino, guias: ayuda.porCamino[camino], caminos: ayuda.caminos, bemoles: ayuda.bemoles }),
                [ensayoDesde === undefined, prog, acordes, c.tono, camino]);
            const verEnMastil = () => {
                const a = v.acorde, g = ayuda.porCamino[camino][v.de];
                if (camino === "notas" || !g.escala.presetId || g.escala.presetId === "diminished") onVerEnMastil({ tipo: "arpegio", raiz: a.raiz, presetId: PRESET_ARPEGIO[a.calidad] || "major", nombre: `Arpegio de ${a.simbolo}` });
                else onVerEnMastil({ tipo: "escala", raiz: g.escala.raiz, presetId: g.escala.presetId, nombre: g.nombre });
            };

            /* --- La pedalera --- */
            const idsProg = BC.PROGRESIONES.map(p => p.id);
            const idsEst = BC.ESTILOS.map(e => e.id);
            const idsForm = BC.FORMACIONES.map(f => f.id).filter(x => x !== "mano");
            const familia = (BC.FAMILIAS.find(f => f.id === prog.familia) || {}).nombre || "";
            const conSwing = est.swing > 0.5;
            const swingAhora = c.swing === null || c.swing === undefined ? est.swing : c.swing;
            const abrirMenu = (titulo, opciones) => (r) => setMenu({ x: r.left, y: r.bottom + 4, titulo, opciones });
            const menuProgresion = abrirMenu("Progresión", BC.FAMILIAS.flatMap(f => BC.PROGRESIONES.filter(p => p.familia === f.id).map(p => ({
                key: p.id, grupo: f.nombre, label: p.nombre, activo: p.id === c.progresion,
                sub: BC.resolver(p, c.tono).map(a => a.simbolo).filter((s, i, l) => l.indexOf(s) === i).slice(0, 4).join(" · "),
                hacer: () => setConfig({ progresion: p.id })
            }))));
            const menuEstilo = abrirMenu("Ritmo", BC.FAMILIAS_ESTILO.flatMap(f => BC.ESTILOS.filter(e => e.familia === f.id).map(e => ({
                key: e.id, grupo: f.nombre, label: e.nombre, sub: `${e.tempo} bpm`, activo: e.id === c.estilo, hacer: () => b.ponerEstilo(e.id) }))));
            const menuFormacion = abrirMenu("Formación", BC.FORMACIONES.filter(f => f.id !== "mano").map(f => ({ key: f.id, label: f.nombre, sub: f.sub, activo: f.id === c.formacion, hacer: () => b.ponerFormacion(f.id) })));
            const menuFigura = (inst) => abrirMenu(`Figura · ${NOMBRE_INSTRUMENTO[inst]}`, BC.FIGURAS[inst].map(f => ({
                key: f.id, label: BC.nombreFigura(inst, f.id, c.estilo), activo: f.id === b.figuras[inst], hacer: () => b.ponerFigura(inst, f.id)
            })));
            const ponerSonido = (inst, id) => setConfig(prev => ({ ...prev, sonidos: { ...prev.sonidos, [inst]: id } }));
            const nombreSonido = (inst) => {
                const id = c.sonidos[inst] || "estilo", n = (x) => BC.SONIDOS[inst].find(s => s.id === x).nombre;
                return id === "estilo" ? n(b.sonidos[inst]) : n(id);
            };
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
            const ponerTempo = (x) => setConfig({ tempo: Math.max(BANDA_BPM.min, Math.min(BANDA_BPM.max, x)) });

            const pedalera = (
                <aside class={`k14-pedalera banda-pedalera${hoja ? " k14-pedalera--abierta" : ""}`} aria-label="Pedalera de la banda">
                    <div class="banda-pedalera__cabeza">
                        <h2 class="ks-titulo">Pedalera</h2>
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
                                              opciones={BC.CADA_ACORDE.map(x => ({ id: x.id, label: x.id === "mitad" ? "mitad" : x.id === "doble" ? "doble" : "normal" }))} />
                            </div>
                        </KsPedal>
                        <KsPedal nombre="Ritmo" sub={(BC.FAMILIAS_ESTILO.find(f => f.id === est.familia) || {}).nombre?.toLowerCase()} color="morado" ancho>
                            <div class="ks-fila-pedal">
                                <KsPantalla etiqueta="Ritmo" valor={est.nombre} titulo={`${est.nombre} · clic derecho para verlos todos`}
                                            onAnterior={() => b.ponerEstilo(ciclar(idsEst, c.estilo, -1))}
                                            onSiguiente={() => b.ponerEstilo(ciclar(idsEst, c.estilo, 1))}
                                            onMenu={menuEstilo} />
                            </div>
                            <KsFilaMandos>
                                <KsPerilla etiqueta="tempo" valor={c.tempo} min={BANDA_BPM.min} max={BANDA_BPM.max} formato={(x) => `${x} bpm`} onCambio={(x) => setConfig({ tempo: x })} />
                                {conSwing && <KsPerilla etiqueta="swing" valor={Math.round(swingAhora * 100)} min={50} max={67} formato={(x) => `${x} %`} onCambio={(x) => setConfig({ swing: x / 100 })} />}
                                <KsPerilla etiqueta="soltura" valor={Math.round(c.humano * 100)} min={0} max={100} formato={(x) => `${x} %`} onCambio={(x) => setConfig({ humano: x / 100 })} />
                            </KsFilaMandos>
                        </KsPedal>
                        <KsPedal nombre="Acompañamiento" color="naranja" ancho>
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
                        <KsPedal nombre="Instrumentos" sub="con qué suena cada uno" color="verde" ancho>
                            <div class="banda-figuras">
                                {["bajo", "piano", "guitarra"].map(inst => {
                                    const ids = BC.SONIDOS[inst].map(s => s.id), id = c.sonidos[inst] || "estilo";
                                    return (
                                        <div key={inst} class="banda-figura banda-figura--sonido">
                                            <span>{inst === "piano" ? "teclas" : inst}</span>
                                            <KsPantalla etiqueta={`Sonido · ${inst}`} valor={nombreSonido(inst)} titulo={id === "estilo" ? "El del ritmo · clic derecho para verlos todos" : "Clic derecho para verlos todos"}
                                                        onAnterior={() => ponerSonido(inst, ciclar(ids.slice(1), id === "estilo" ? b.sonidos[inst] : id, -1))}
                                                        onSiguiente={() => ponerSonido(inst, ciclar(ids.slice(1), id === "estilo" ? b.sonidos[inst] : id, 1))}
                                                        onMenu={abrirMenu(`Sonido · ${inst}`, BC.SONIDOS[inst].map(s => ({ key: s.id, label: s.nombre, activo: s.id === id, hacer: () => ponerSonido(inst, s.id) })))} />
                                        </div>
                                    );
                                })}
                            </div>
                        </KsPedal>
                        <KsPedal nombre="Mástil" color="lavanda" ancho>
                            <KsFilaMandos>
                                <KsPerilla etiqueta="desde el traste" valor={zona} min={1} max={maxT - cuantos + 1} formato={(x) => `${x}`} onCambio={(x) => setConfig({ zona: x })} />
                            </KsFilaMandos>
                            <div class="ks-fila-pedal">
                                <KsSegmentado etiqueta="Qué se lee en cada nota" valor={c.etiquetas} onCambio={(id) => setConfig({ etiquetas: id })}
                                              opciones={[{ id: "nota", label: "notas" }, { id: "grado", label: "grados" }]} />
                            </div>
                            <div class="ks-fila-pedal">
                                <KsSegmentado etiqueta="Cómo se ve el mástil" valor={c.orientacion} onCambio={(id) => setConfig({ orientacion: id })}
                                              opciones={[{ id: "horizontal", label: "horizontal" }, { id: "vertical", label: "vertical" }]} />
                            </div>
                        </KsPedal>
                        <KsPedal nombre="Mezcla" color="claro" ancho>
                            <KsFilaMandos>
                                <KsPerilla etiqueta="volumen" valor={Math.round(c.volumen * 100)} formato={(x) => `${x} %`} onCambio={(x) => setConfig({ volumen: x / 100 })} />
                            </KsFilaMandos>
                            <KsInterruptor etiqueta="un compás de cuenta al entrar" valor={c.cuenta} onCambio={(x) => setConfig({ cuenta: x })} />
                        </KsPedal>
                    </div>
                </aside>
            );

            let k = 0;
            const icono = b.cargando ? "…" : pos && pos.cuenta ? pos.cuenta : b.sonando ? "■" : "▶";
            return (
                <div class="k14 k14--pedalera banda" style={colorPlano(seccion.color)}>
                    <div class="ej banda-ej">
                        <nav class="ej-tira" aria-label="Qué quieres practicar">
                            {BI.SECCIONES.map((s, n) => (
                                <button key={s.id} type="button" aria-pressed={s.id === seccion.id} aria-label={s.nombre} title={s.nombre} style={{ ...colorPlano(s.color), "--k": n }}
                                        onClick={() => { if (s.id !== seccion.id) { setConfig({ idea: s.items[0].id }); setFijo(null); } }}>
                                    <svg class="ej-ico" viewBox="0 0 24 24" aria-hidden="true">{ICONO_IDEA[s.id]}</svg>
                                </button>
                            ))}
                        </nav>

                        <aside class={`ej-lista${lista ? " ej-lista--abierta" : ""}`} aria-label={seccion.nombre}>
                            <button type="button" class="ej-lista__cab" aria-expanded={lista} onClick={() => setLista(x => !x)}>
                                <span class="ks-titulo"><span key={seccion.id}>{seccion.nombre}</span></span>
                                <small></small>
                            </button>
                            <div class="ej-lista__cuerpo">
                                <div ref={cajaLista} class="ej-lista__items" key={seccion.id}>
                                    <i ref={marca} class="ej-lista__marca" aria-hidden="true" />
                                    {seccion.items.map(x => (
                                        <button key={x.id} type="button" class={`ej-it bi-it${x.id === idea.id ? " ej-it--on" : ""}`} style={{ "--k": k++ }}
                                                aria-current={x.id === idea.id ? "true" : undefined} onClick={() => elegirIdea(x.id)}>{x.nombre}</button>
                                    ))}
                                    <section class="bi-como bi-practica" key={"p" + idea.id} aria-label="Cómo practicarlo">
                                        <h3 class="ks-titulo" style={{ "--k": k }}>Cómo practicarlo</h3>
                                        <ol>{idea.pasos.map((t, n) => <li key={n} style={{ "--k": n }}><b>{n + 1}</b><span>{t}</span></li>)}</ol>
                                    </section>
                                    <section class="bi-como bi-clave" key={"m" + idea.id} aria-label="En el mástil">
                                        <h3 class="ks-titulo" style={{ "--k": k + 1 }}>En el mástil</h3>
                                        <ul>{LEYENDA_IDEA.filter(([papel]) => vistas.some(x => (papel === "sombra" ? !x.forma && x.sombra.length : [...x.puntos, ...(x.forma ? x.sombra : [])].some(q => q.papel === papel)))).map(([papel, texto]) => (
                                            <li key={papel}>
                                                <svg viewBox="0 0 24 24" aria-hidden="true">
                                                    {papel === "fuera" ? <rect class="bi-fuera" x="5" y="5" width="14" height="14" />
                                                        : papel === "sombra" ? <g class="bi-sombra"><circle cx="12" cy="12" r="7" /></g>
                                                        : <React.Fragment>{papel === "apunta" && <circle class="bi-anillo" cx="12" cy="12" r="10" />}<circle class={papel === "escala" ? "bi-hueca" : "bi-llena"} cx="12" cy="12" r="7" /></React.Fragment>}
                                                </svg>
                                                <span>{texto}</span>
                                            </li>
                                        ))}</ul>
                                    </section>
                                </div>
                            </div>
                        </aside>

                        <section class="ej-pag bi-pag" aria-label={idea.nombre}>
                            <header class="ej-cab">
                                <div class="ej-cab__texto">
                                    <h2 class="ks-titulo"><span key={idea.id}>{idea.nombre}</span></h2>
                                    <p key={"p" + idea.id}>{idea.que}</p>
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

                            <div class="bi-datos">
                                <span aria-live="polite">{b.cargando ? "Cargando los instrumentos…" : `${prog.nombre} en ${tonoDeBanda(c.tono, prog.modo)}`}</span>
                                <span>{est.nombre.toLowerCase()}</span>
                                {b.sonando && pos && !pos.cuenta && <span>vuelta {pos.vuelta + 1}</span>}
                            </div>

                            <div ref={rollo} class={`ej-rollo bi-rollo${enFila ? " bi-rollo--fila" : filas > visibles ? " bi-rollo--corre" : ""}${chato ? " bi-rollo--chato" : ""}`} key={`${prog.id}-${c.cadaAcorde}`} style={{ "--cols": cols, "--alto": `${alto}px`, "--uno": `${ancho}px`, "--sep": `${SEP}px` }}>
                                {vistas.map((x, i) => {
                                    const a = x.acorde, suena = i === ahora, van = suena ? pulso - a.desde : -1;
                                    const viene = ahora >= 0 && !suena && i === (ahora + 1) % total && pulso - vistas[ahora].acorde.desde === vistas[ahora].acorde.pulsos - 1;
                                    return <AcordeIdea key={`${i}-${idea.id}`} v={x} i={i} van={van} suena={suena} viene={viene} elegido={i === abierto} ventana={ventanaDe(x)} bases={bases} afinacion={taller.afinacion} vertical={vertical}
                                                       ancho={ancho} alto={alto - (chato ? 66 : 78)} etiquetas={c.etiquetas} estilo={estilo} dir={1} onClick={() => setFijo(fijo === i ? null : i)} />;
                                })}
                            </div>

                            <section class="bi-porque" aria-label={`Por qué funciona sobre ${v.acorde.simbolo}`}>
                                <div class="bi-porque__acorde">
                                    <b class="ks-titulo" key={abierto + v.acorde.simbolo}>{v.acorde.simbolo}</b>
                                    {!b.sonando && <KsBoton tam="compacto" onClick={oir} disabled={oyendo}>{oyendo ? "suena…" : "oír la idea"}</KsBoton>}
                                    {b.sonando && fijo !== null && <KsBoton tam="compacto" variante="fantasma" onClick={() => setFijo(null)}>seguir a la banda</KsBoton>}
                                </div>
                                <div class="bi-porque__texto" key={`${abierto}-${idea.id}`}>
                                    <h3>{v.partes > 1 ? `${BI.idea(v.idea).nombre} · ${v.nombre}` : v.nombre}</h3>
                                    <p class="bi-porque__linea">{v.linea}</p>
                                    <p>{v.porque}</p>
                                    {camino && (
                                        <div class="bi-porque__mas">
                                            <KsBoton tam="compacto" variante="fantasma" onClick={() => setEnsayoDesde(v.de)}>entender más</KsBoton>
                                            <KsBoton tam="compacto" variante="fantasma" onClick={verEnMastil}>ver en el mástil entero</KsBoton>
                                        </div>
                                    )}
                                </div>
                            </section>
                        </section>
                    </div>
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
