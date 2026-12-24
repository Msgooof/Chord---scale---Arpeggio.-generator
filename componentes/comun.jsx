        const { useState, useEffect, useLayoutEffect, useRef } = React;

        /* 0.17: el Taller es un lugar de ESTUDIO, no de creación. Canción sale
         * de la vista (raíl, barra del teléfono, portada, Biblioteca, guardar
         * acorde «también en una canción») pero su código sigue aquí, y una
         * copia del bloque vive en _trabajo/aparte/cancion/. Volverá en una
         * sección de creación propia. Para encenderla otra vez: true. Las
         * canciones guardadas no se tocan (kharo.songs… sigue igual). */
        const CANCION_VISIBLE = false;

        /* 0.24: la Biblioteca también sale de la vista (Carlos, 2026-12-22: no
         * se usa). Con ella se va «Guardar acorde», que solo guardaba ahí. El
         * código sigue y lo que ya estaba guardado no se toca. Para volver a
         * encenderla: true. */
        const BIBLIOTECA_VISIBLE = false;

        // --- NÚCLEO DE TEORÍA (theory-core.js) ---
        // Toda la música vive fuera de este archivo. Aquí sólo se le pone cara.
        const {
            NOTE_NAMES,
            INTERVAL_DEGREES,
            COMMON_FRETS,
            INSTRUMENTS,
            INSTRUMENT_ORDER,
            DEFAULT_INSTRUMENT,
            TUNING_PRESETS,
            SCALE_PRESETS,
            ARPEGGIO_PRESETS,
            parseNoteToSemi,
            getInstrument,
            identifyChord,
            fretToMidi,
            toAbsoluteFret,
            midiToNoteName,
            midiToFrequency,
            chordVoicingToMidi
        } = window.KharoTheory;

        /* --- 0.14 · Más escalas y arpegios ------------------------------------
         * Se añaden aquí y no en theory-core.js porque ese archivo lo comparte
         * Prime: hasta aprobar la 0.14, Prime sigue con su lista de siempre.
         *
         * Escalas en dos niveles:
         *  · Básico: Mayor · Menor (natural, armónica, melódica) · Pentatónica
         *    (mayor, menor) · Blues (menor, mayor).
         *  · Avanzado: los modos, como una cuadrícula de 3 escalas madre × 7
         *    grados. Cada modo es la madre empezando en otro grado. */
        const MADRES_ESCALA = [
            { id: "mayor", nombre: "Mayor", base: [0, 2, 4, 5, 7, 9, 11],
              modos: [["major", "Jónico", "Jónico (Mayor)"], ["dorian", "Dórico", "Modo Dórico"], ["phrygian", "Frigio", "Modo Frigio"], ["lydian", "Lidio", "Modo Lidio"],
                      ["mixolydian", "Mixolidio", "Modo Mixolidio"], ["minor", "Eólico", "Eólico (Menor natural)"], ["locrian", "Locrio", "Modo Locrio"]] },
            { id: "melodica", nombre: "Melódica", base: [0, 2, 3, 5, 7, 9, 11],
              modos: [["melodic_minor", "Menor melódica", "Menor Melódica"], ["mm_dorian_b2", "Dórico ♭2", "Dórico ♭2"], ["mm_lydian_aug", "Lidio aum.", "Lidio aumentado"],
                      ["mm_lydian_dom", "Lidio dom.", "Lidio dominante"], ["mm_mixo_b6", "Mixolidio ♭6", "Mixolidio ♭6"], ["mm_locrian_n2", "Locrio ♮2", "Locrio ♮2"], ["mm_altered", "Alterado", "Alterado (Superlocrio)"]] },
            { id: "armonica", nombre: "Armónica", base: [0, 2, 3, 5, 7, 8, 11],
              modos: [["harmonic_minor", "Menor armónica", "Menor Armónica"], ["hm_locrian_n6", "Locrio ♮6", "Locrio ♮6"], ["hm_ionian_s5", "Jónico ♯5", "Jónico ♯5"],
                      ["hm_dorian_s4", "Dórico ♯4", "Dórico ♯4"], ["hm_phrygian_dom", "Frigio dom.", "Frigio dominante"], ["hm_lydian_s2", "Lidio ♯2", "Lidio ♯2"], ["hm_ultralocrian", "Superlocrio ♭♭7", "Superlocrio ♭♭7"]] }
        ];
        const ROMANOS = ["I", "II", "III", "IV", "V", "VI", "VII"];
        // Los intervalos del modo que empieza en el grado k de la madre.
        const rotarModo = (base, k) => base.map((_, i) => (base[(i + k) % 7] - base[k] + 12) % 12).sort((a, b) => a - b);
        MADRES_ESCALA.forEach(m => m.modos.forEach(([id, , nombre], k) => {
            if (!SCALE_PRESETS.some(p => p.id === id)) SCALE_PRESETS.push({ id, name: nombre, intervals: rotarModo(m.base, k), avanzada: true });
        }));
        if (!SCALE_PRESETS.some(p => p.id === "blues_major")) SCALE_PRESETS.push({ id: "blues_major", name: "Blues Mayor", intervals: [0, 2, 3, 4, 7, 9] });
        // Dónde está cada modo: id → { madre, grado }.
        const SITIO_MODO = {};
        MADRES_ESCALA.forEach(m => m.modos.forEach(([id], k) => { SITIO_MODO[id] = { madre: m.id, grado: k }; }));
        const corteModo = (id) => { const s = SITIO_MODO[id]; return s ? MADRES_ESCALA.find(m => m.id === s.madre).modos[s.grado][1] : null; };

        const FAMILIAS_ESCALA = [
            { id: "mayor", label: "Mayor", variantes: [["major", "Mayor"]] },
            { id: "menor", label: "Menor", variantes: [["minor", "Natural"], ["harmonic_minor", "Armónica"], ["melodic_minor", "Melódica"]] },
            { id: "penta", label: "Penta", ayuda: "Pentatónicas", variantes: [["pentatonic_major", "Mayor"], ["pentatonic_minor", "Menor"]] },
            { id: "blues", label: "Blues", variantes: [["blues", "Menor"], ["blues_major", "Mayor"]] }
        ];
        const ESCALAS_BASICAS = FAMILIAS_ESCALA.flatMap(f => f.variantes.map(v => v[0]));
        const familiaDe = (id) => FAMILIAS_ESCALA.find(f => f.variantes.some(v => v[0] === id)) || null;
        // Al volver a Básico desde un modo: si tiene tercera mayor, Mayor; si no, Menor natural.
        const escalaBasicaPara = (id) => {
            if (ESCALAS_BASICAS.includes(id)) return id;
            const p = SCALE_PRESETS.find(x => x.id === id);
            return p && p.intervals.includes(4) ? "major" : "minor";
        };

        // Arpegios suspendidos (después de la tríada aumentada).
        if (!ARPEGGIO_PRESETS.some(p => p.id === "sus2")) {
            const i = ARPEGGIO_PRESETS.findIndex(p => p.id === "aug") + 1;
            ARPEGGIO_PRESETS.splice(i, 0,
                { id: "sus2", name: "Suspendida 2 (sus2)", intervals: [0, 2, 7] },
                { id: "sus4", name: "Suspendida 4 (sus4)", intervals: [0, 5, 7] });
            ARPEGGIO_PRESETS.push({ id: "7sus4", name: "Séptima suspendida (7sus4)", intervals: [0, 5, 7, 10] });
            /* 0.24: sextas, más séptimas y tensiones. `grados` dice cómo se
             * llama una nota cuando no es su nombre de siempre: la misma altura
             * es 2 en una escala y 9 en un acorde con séptima. */
            ARPEGGIO_PRESETS.push(
                { id: "9sus4", name: "Novena suspendida (9sus4)", intervals: [0, 2, 5, 7, 10], grados: { 2: "9" } },
                { id: "add9", name: "Mayor con novena (add9)", intervals: [0, 2, 4, 7], grados: { 2: "9" } },
                { id: "madd9", name: "Menor con novena (madd9)", intervals: [0, 2, 3, 7], grados: { 2: "9" } },
                { id: "6", name: "Sexta (6)", intervals: [0, 4, 7, 9] },
                { id: "m6", name: "Menor sexta (m6)", intervals: [0, 3, 7, 9] },
                { id: "69", name: "Sexta y novena (6/9)", intervals: [0, 2, 4, 7, 9], grados: { 2: "9" } },
                { id: "mMaj7", name: "Menor con séptima mayor (mMaj7)", intervals: [0, 3, 7, 11] },
                { id: "maj7#5", name: "Séptima mayor aumentada (maj7#5)", intervals: [0, 4, 8, 11], grados: { 8: "#5" } },
                { id: "7#5", name: "Dominante aumentada (7#5)", intervals: [0, 4, 8, 10], grados: { 8: "#5" } },
                { id: "7b5", name: "Dominante bemol cinco (7b5)", intervals: [0, 4, 6, 10] },
                { id: "maj9", name: "Novena mayor (maj9)", intervals: [0, 2, 4, 7, 11], grados: { 2: "9" } },
                { id: "9", name: "Novena dominante (9)", intervals: [0, 2, 4, 7, 10], grados: { 2: "9" } },
                { id: "m9", name: "Novena menor (m9)", intervals: [0, 2, 3, 7, 10], grados: { 2: "9" } },
                { id: "7b9", name: "Dominante bemol nueve (7b9)", intervals: [0, 1, 4, 7, 10], grados: { 1: "b9" } },
                { id: "7#9", name: "Dominante sostenido nueve (7#9)", intervals: [0, 3, 4, 7, 10], grados: { 3: "#9" } },
                { id: "m11", name: "Oncena menor (m11)", intervals: [0, 2, 3, 5, 7, 10], grados: { 2: "9", 5: "11" } },
                { id: "maj7#11", name: "Mayor sostenido once (maj7#11)", intervals: [0, 4, 6, 7, 11], grados: { 6: "#11" } },
                { id: "7#11", name: "Dominante sostenido once (7#11)", intervals: [0, 4, 6, 7, 10], grados: { 6: "#11" } },
                { id: "13", name: "Trecena dominante (13)", intervals: [0, 2, 4, 7, 9, 10], grados: { 2: "9", 9: "13" } },
                { id: "maj13", name: "Trecena mayor (maj13)", intervals: [0, 2, 4, 7, 9, 11], grados: { 2: "9", 9: "13" } },
                { id: "m13", name: "Trecena menor (m13)", intervals: [0, 2, 3, 7, 9, 10], grados: { 2: "9", 9: "13" } });
            ARPEGGIO_PRESETS.find(p => p.id === "aug").grados = { 8: "#5" };
            ARPEGGIO_PRESETS.find(p => p.id === "dim7").grados = { 9: "bb7" };
        }
        const FAMILIAS_ARPEGIO = [
            { id: "triadas", nombre: "Tríadas", intervalos: [0, 4, 7], ids: ["major", "minor", "dim", "aug"] },
            { id: "sus", nombre: "Suspendidas", corto: "sus", intervalos: [0, 5, 7], ids: ["sus2", "sus4", "7sus4", "9sus4"] },
            { id: "sextas", nombre: "Sextas", titulo: "Sextas y añadidas", intervalos: [0, 4, 7, 9], ids: ["6", "m6", "69", "add9", "madd9"] },
            { id: "septimas", nombre: "Séptimas", intervalos: [0, 4, 7, 11], ids: ["maj7", "dom7", "min7", "m7b5", "dim7", "mMaj7", "maj7#5", "7#5", "7b5"] },
            { id: "novenas", nombre: "Novenas", intervalos: [0, 2, 4, 7, 11], ids: ["maj9", "9", "m9", "7b9", "7#9"] },
            { id: "trecenas", nombre: "11 y 13", titulo: "Oncenas y trecenas", intervalos: [0, 2, 4, 7, 9, 11], ids: ["m11", "maj7#11", "7#11", "maj13", "13", "m13"] }
        ];
        const NOMBRES_TENSION = { "b9": "Novena menor", "9": "Novena", "#9": "Novena aumentada", "11": "Oncena", "#11": "Oncena aumentada", "13": "Trecena", "#5": "Quinta aumentada", "bb7": "Séptima disminuida" };
        // El grado de una nota dentro de un arpegio. `semi`: distancia a la tónica.
        const gradoDeArpegio = (id, semi) => {
            const p = ARPEGGIO_PRESETS.find(x => x.id === id);
            return (p && p.grados && p.grados[semi]) || INTERVAL_DEGREES[semi];
        };

        // --- NÚCLEO DE GEOMETRÍA (render-core.js) ---
        const {
            computeDiagramGeometry,
            computeTitleFontSize,
            clampStartingFret,
            clampNumFrets,
            MIN_FRET, MAX_FRET,
            MIN_NUM_FRETS, MAX_NUM_FRETS,
            normalizeStyle,
            loadStyleState,
            saveStyleState
        } = window.KharoRender;

        // --- NÚCLEO DE CANCIÓN (song-core.js) ---
        // Se usa con prefijo (`Song.createSection`) en vez de desestructurar:
        // son treinta y tantas funciones y así se ve de un vistazo qué línea
        // pertenece al apartado de canción y cuál al estudio de diagramas.
        const Song = window.KharoSong;

        // Tipografías admitidas
        /* 0.9: sólo letras sans-serif y libres (licencia OFL), guardadas en
         * vendor/fonts/ para que se vean igual en cualquier equipo y sin
         * conexión. `archivos` = [archivo, peso] de cada .woff2 (sólo el
         * subconjunto latino, con acentos); `ui-v09.css` las declara y la
         * exportación incrusta la elegida (`incrustarFuente`). */
        const FONTS_LIST = [
            { id: "Inter, sans-serif", name: "Inter (Limpia)", familia: "Inter", archivos: [["Inter-400-800.woff2", "400 800"]] },
            { id: "Montserrat, sans-serif", name: "Montserrat (Geométrica)", familia: "Montserrat", archivos: [["Montserrat-400-800.woff2", "400 800"]] },
            { id: "Poppins, sans-serif", name: "Poppins (Redonda)", familia: "Poppins", archivos: [["Poppins-400.woff2", "400"], ["Poppins-700.woff2", "700"]] },
            { id: "'Space Grotesk', sans-serif", name: "Space Grotesk (Técnica)", familia: "Space Grotesk", archivos: [["SpaceGrotesk-400-700.woff2", "400 700"]] },
            { id: "Oswald, sans-serif", name: "Oswald (Condensada)", familia: "Oswald", archivos: [["Oswald-400-700.woff2", "400 700"]] },
            { id: "Nunito, sans-serif", name: "Nunito (Amable)", familia: "Nunito", archivos: [["Nunito-400-800.woff2", "400 800"]] },
            { id: "'Josefin Sans', sans-serif", name: "Josefin Sans (Elegante)", familia: "Josefin Sans", archivos: [["JosefinSans-400-700.woff2", "400 700"]] },
            { id: "'Barlow Condensed', sans-serif", name: "Barlow Condensed (Compacta)", familia: "Barlow Condensed", archivos: [["BarlowCondensed-400.woff2", "400"], ["BarlowCondensed-700.woff2", "700"]] }
        ];

        /* Un PNG o un SVG sacado del navegador no lleva la fuente de la
         * página: el archivo cae a la que tenga quien lo abra. Aquí se lee el
         * .woff2 de la elegida y se mete dentro del SVG como @font-face en
         * base64. Sólo funciona servido por http(s): con doble clic sobre el
         * archivo el navegador no deja leer los .woff2 y se exporta como antes. */
        const cacheFuentesIncrustadas = {};
        async function incrustarFuente(clon, idFuente) {
            const f = FONTS_LIST.find(x => x.id === idFuente);
            if (!f) return;
            if (cacheFuentesIncrustadas[idFuente] === undefined) {
                try {
                    const trozos = await Promise.all(f.archivos.map(async ([archivo, peso]) => {
                        const r = await fetch("vendor/fonts/" + archivo);
                        if (!r.ok) throw new Error(archivo);
                        const bytes = new Uint8Array(await r.arrayBuffer());
                        let bin = "";
                        for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
                        return `@font-face{font-family:'${f.familia}';font-style:normal;font-weight:${peso};src:url(data:font/woff2;base64,${btoa(bin)}) format('woff2');}`;
                    }));
                    cacheFuentesIncrustadas[idFuente] = trozos.join("");
                } catch (e) {
                    cacheFuentesIncrustadas[idFuente] = "";
                }
            }
            if (!cacheFuentesIncrustadas[idFuente]) return;
            const st = document.createElementNS("http://www.w3.org/2000/svg", "style");
            st.textContent = cacheFuentesIncrustadas[idFuente];
            clon.insertBefore(st, clon.firstChild);
        }

        /* El aspecto de LA OBRA vive ahora en `render-core.js`, al lado de la
         * geometría que lo consume: `dotRadius` alimenta la altura mínima de
         * traste, así que el saneado de ese valor tiene que estar donde se usa.
         *
         * Estos dos alias existen para las lecturas directas que quedan por el
         * archivo. Después de la etapa 2 sólo quedan las que TIENEN que ser
         * fijas: `.triadRingColors` y `.fretboardRadius`, más
         * `.intervalColors` aquí debajo.
         *
         * `.pathColor` y `.dotTextColor` ya NO se leen de aquí. Eran trece
         * sitios del mástil grande que se quedaron apuntando a la constante en
         * la mudanza, así que los dos selectores del panel de Estilo —«Texto en
         * las notas» y «Flechas del recorrido»— se guardaban, sobrevivían al
         * recargar, gobernaban las miniaturas... y el mástil los ignoraba. Leen
         * `style`, que es el estilo activo. Si añades una lectura nueva de
         * color de la obra, que sea de `style`. */
        const DEFAULT_STYLE = window.KharoRender.DEFAULT_STYLE;
        const DEFAULT_INTERVAL_COLORS = DEFAULT_STYLE.intervalColors;

        /* --- EL ESTILO, DISPONIBLE EN TODO EL ÁRBOL --------------------------
         *
         * Un Context y no props porque los consumidores están repartidos por
         * los tres bloques —la miniatura de la biblioteca, el mástil de la hoja
         * de tonalidad, la ficha de ejercicio— y bajarlo a mano serían seis
         * props cruzando ocho componentes que no pintan nada con ellas.
         *
         * El `|| DEFAULT_STYLE` no es adorno: si algún día se renderiza un
         * árbol fuera del Provider —una exportación offscreen, por ejemplo—,
         * sin él la primera lectura de `.gridColor` revienta. */
        const StyleContext = React.createContext(null);
        const useDiagramStyle = () => React.useContext(StyleContext) || DEFAULT_STYLE;

        // --- SINTETIZADOR DE CUERDA PULSADA CON WEB AUDIO API ---
        class InstrumentSynth {
            constructor() {
                this.ctx = null;
                // El ruido de la percusión. Se genera UNA vez y se reutiliza:
                // rellenar dos segundos de muestras aleatorias en cada golpe
                // costaría más que el propio sonido, y a dieciséis golpes por
                // compás eso se oye como tirones.
                this.ruido = null;
                // 0.3: el volumen general (0..1), el del deslizador del clic
                // derecho en «Reproducir». Es preferencia de quien escucha y
                // se queda en este navegador. Arranca un poco por debajo del
                // máximo: las notas sueltas sonaban bien, pero un rasgueo
                // entero sumado saturaba.
                this.volumen = 0.8;
                try {
                    const v = parseFloat(localStorage.getItem("kharo.prueba.volumen"));
                    if (!isNaN(v)) this.volumen = Math.min(1, Math.max(0, v));
                } catch (e) {}
            }
            init() {
                if (!this.ctx) {
                    this.ctx = new (window.AudioContext || window.webkitAudioContext)();
                    // 0.3: Tone.js toca en este mismo contexto.
                    if (window.Tone) { try { Tone.setContext(this.ctx); } catch (e) {} }

                    /* 0.3: el bus maestro. Todo lo que suena pasa por aquí:
                     * volumen general → limitador suave → altavoces. Cada nota
                     * por separado no satura, pero seis cuerdas que se solapan
                     * se suman y pasan de 1: eso es la distorsión. El
                     * compresor sólo actúa cuando la suma se acerca al techo,
                     * así que una nota sola suena igual que antes. */
                    this.maestro = this.ctx.createGain();
                    this.maestro.gain.value = this.volumen;
                    const techo = this.ctx.createDynamicsCompressor();
                    techo.threshold.value = -10;
                    techo.knee.value = 8;
                    techo.ratio.value = 12;
                    techo.attack.value = 0.003;
                    techo.release.value = 0.2;
                    this.maestro.connect(techo);
                    techo.connect(this.ctx.destination);
                    this.salida = this.maestro;
                }
                // 0.3: con la pausa del reproductor puesta, no se despierta solo.
                if (this.ctx.state === 'suspended' && !this.pausado) {
                    this.ctx.resume();
                }
                if (!this.ruido) {
                    const muestras = Math.floor(this.ctx.sampleRate * 0.5);
                    const buffer = this.ctx.createBuffer(1, muestras, this.ctx.sampleRate);
                    const datos = buffer.getChannelData(0);
                    for (let i = 0; i < muestras; i++) datos[i] = Math.random() * 2 - 1;
                    this.ruido = buffer;
                }
            }

            /* --- PERCUSIÓN --------------------------------------------------
             *
             * Un golpe de mano sobre las cuerdas apagadas: ruido filtrado, no
             * una nota. No tiene altura y por eso no lleva MIDI — es lo que
             * permite escribir un rasgueo oyendo SÓLO el ritmo, sin que el
             * acorde tape lo que se está contando.
             *
             * Tres timbres, que son los tres gestos que la rejilla distingue:
             *
             *   golpe  ↓  la mano baja entera: más cuerpo y más cola
             *   alto   ↑  sólo roza las agudas: más fino y más corto
             *   seco   ×  apagado: un chasquido, sin cola
             *
             * Va al bus maestro (`salida`), igual que `playNote`: el
             * deslizador de volumen baja también la percusión.
             * -------------------------------------------------------------- */
            setVolumen(v) {
                this.volumen = Math.min(1, Math.max(0, v));
                try { localStorage.setItem("kharo.prueba.volumen", String(this.volumen)); } catch (e) {}
                if (this.maestro) this.maestro.gain.setTargetAtTime(this.volumen, this.ctx.currentTime, 0.02);
            }
            playPercussion(timbre = "golpe", delay = 0, strength = 1) {
                this.init();
                const now = this.ctx.currentTime + Math.max(0, delay);

                const AJUSTES = {
                    golpe: { freq: 380,  q: 0.9, dur: 0.16, vol: 0.42, hp: 120 },
                    alto:  { freq: 1900, q: 1.4, dur: 0.09, vol: 0.30, hp: 700 },
                    seco:  { freq: 900,  q: 2.2, dur: 0.055, vol: 0.34, hp: 300 }
                };
                const a = AJUSTES[timbre] || AJUSTES.golpe;

                const fuente = this.ctx.createBufferSource();
                fuente.buffer = this.ruido;

                const paso = this.ctx.createBiquadFilter();
                paso.type = 'bandpass';
                paso.frequency.setValueAtTime(a.freq, now);
                paso.Q.setValueAtTime(a.q, now);

                // El paso-alto quita el retumbe: sin él, el ruido blanco a
                // volumen de golpe suena a soplo y no a mano.
                const corte = this.ctx.createBiquadFilter();
                corte.type = 'highpass';
                corte.frequency.setValueAtTime(a.hp, now);

                const gain = this.ctx.createGain();
                gain.gain.setValueAtTime(0, now);
                gain.gain.linearRampToValueAtTime(a.vol * Math.max(0.05, strength), now + 0.002);
                gain.gain.exponentialRampToValueAtTime(0.0001, now + a.dur);

                fuente.connect(paso);
                paso.connect(corte);
                corte.connect(gain);
                gain.connect(this.salida);

                fuente.start(now);
                fuente.stop(now + a.dur + 0.02);
            }
            // `strength` (0..1) es la fuerza del golpe: multiplica las tres capas
            // por igual, así que cambia el volumen sin cambiar el timbre. Es lo que
            // permite que un patrón rítmico tenga acentos en vez de sonar plano.
            /* 0.3: `curva` opcional, [[segundos, semitonos], …], para que un
             * bend, un slide o un vibrato de la tablatura suban de tono de
             * verdad. Sin ella, todo suena exactamente como antes. */
            /* --- 0.3: MUESTRAS DE GUITARRA DE VERDAD -----------------------
             * Grabaciones de Nicholaus Brosowsky (tonejs-instruments, CC BY
             * 3.0) en vendor/sonidos/, cargadas y tocadas con Tone.js. Se elige
             * la grabación más cercana y se acelera o frena hasta la nota: así
             * el bend, el slide y el vibrato (la `curva`) siguen funcionando.
             *
             * Mientras un juego no ha cargado —o si falta Tone.js— suena el
             * sintetizador de siempre: nunca se queda mudo. */
            juegoActivo() {
                const t = this.timbre || "auto";
                if (t === "sinte") return null;
                if (t !== "auto") return t;
                const i = this.instrumento || "guitar6";
                if (/^bass/.test(i)) return "bass-electric";
                if (/^uke/.test(i)) return "guitar-nylon";
                if (i === "guitar7" || i === "guitar8") return "guitar-electric";
                return "guitar-acoustic";
            }
            cargarMuestras(juego) {
                if (!juego || !window.Tone || !MUESTRAS_GUITARRA[juego]) return;
                this.juegos = this.juegos || {};
                if (this.juegos[juego]) return;
                const lista = MUESTRAS_GUITARRA[juego];
                const urls = {};
                lista.forEach(n => { urls[n] = n.replace("#", "s") + ".mp3"; });
                const estado = { listo: false, notas: [] };
                this.juegos[juego] = estado;
                const buffers = new Tone.ToneAudioBuffers({
                    urls,
                    baseUrl: `vendor/sonidos/${juego}/`,
                    onload: () => {
                        estado.notas = lista.map(n => ({ midi: notaAMidi(n), buffer: buffers.get(n) }))
                            .sort((a, b) => a.midi - b.midi);
                        estado.listo = true;
                    },
                    onerror: () => { estado.error = true; }
                });
            }
            muestrasListas(juego) {
                const e = this.juegos && this.juegos[juego];
                return !!(e && e.listo);
            }
            // Una promesa que se cumple cuando el juego ha cargado (o falla:
            // entonces se toca con el sintetizador, que nunca se queda mudo).
            esperarMuestras(juego) {
                this.cargarMuestras(juego);
                return new Promise(ok => {
                    const t0 = Date.now();
                    const mirar = () => {
                        const e = this.juegos && this.juegos[juego];
                        if (!e || e.listo || e.error || Date.now() - t0 > 6000) return ok();
                        setTimeout(mirar, 60);
                    };
                    mirar();
                });
            }
            tocarMuestra(midiNote, duration, delay, strength, curva, forzado) {
                const juego = forzado || this.juegoActivo();
                if (!juego || !window.Tone) return false;
                this.cargarMuestras(juego);
                const estado = this.juegos && this.juegos[juego];
                if (!estado || !estado.listo || !estado.notas.length) return false;
                const base = estado.notas.reduce((m, x) => Math.abs(x.midi - midiNote) < Math.abs(m.midi - midiNote) ? x : m);
                const now = this.ctx.currentTime + delay;
                const velocidad = (semis) => Math.pow(2, (midiNote + semis - base.midi) / 12);
                const fuente = new Tone.ToneBufferSource({ url: base.buffer, playbackRate: velocidad(0) });
                if (curva && curva.length) {
                    fuente.playbackRate.setValueAtTime(velocidad(0), now);
                    curva.forEach(([t, semis]) => fuente.playbackRate.linearRampToValueAtTime(velocidad(semis), now + Math.max(0.001, t)));
                }
                const volumen = this.ctx.createGain();
                if (this.grupo) { volumen.gain.value = 0; this.grupo.push(volumen); }
                volumen.gain.setValueAtTime(0.75 * strength, now);
                // La grabación decae sola; al acabar la nota se apaga en una cola corta.
                volumen.gain.setTargetAtTime(0, now + Math.max(0.05, duration), 0.09);
                fuente.connect(volumen);
                // 0.10: la eléctrica suena por el ampli con distorsión.
                volumen.connect(juego === "guitar-electric" ? this.distorsion() : this.salida);
                fuente.start(now);
                fuente.stop(now + Math.max(0.05, duration) + 0.7);
                return true;
            }

            /* --- 0.10: EL AMPLI CON DISTORSIÓN DE LA ELÉCTRICA -----------------
             * Una sola cadena compartida, que se monta la primera vez:
             *   ganancia de entrada → paso-alto (quita el barro de los graves)
             *   → saturación (curva tanh, con sobremuestreo para que no raspe)
             *   → «caja de altavoz»: realce de medios en 800 Hz, corte suave por
             *     encima de 5 kHz (un altavoz de guitarra no da agudos de verdad)
             *   → volumen de salida, bajo: la distorsión comprime y sube el nivel.
             * Todas las notas de la eléctrica pasan por aquí, así que un acorde
             * se ensucia junto, como en un ampli real. */
            distorsion() {
                if (this.ampli) return this.ampli;
                const c = this.ctx;
                const entrada = c.createGain();
                entrada.gain.value = 7;
                const limpiaGraves = c.createBiquadFilter();
                limpiaGraves.type = "highpass";
                limpiaGraves.frequency.value = 110;
                const saturacion = c.createWaveShaper();
                const n = 2048, curva = new Float32Array(n), k = 3.2;
                for (let i = 0; i < n; i++) {
                    const x = (i / (n - 1)) * 2 - 1;
                    curva[i] = Math.tanh(k * x) / Math.tanh(k);
                }
                saturacion.curve = curva;
                saturacion.oversample = "4x";
                const medios = c.createBiquadFilter();
                medios.type = "peaking";
                medios.frequency.value = 800;
                medios.Q.value = 0.9;
                medios.gain.value = 5;
                const caja = c.createBiquadFilter();
                caja.type = "lowpass";
                caja.frequency.value = 5000;
                caja.Q.value = 0.7;
                const salida = c.createGain();
                salida.gain.value = 0.24;
                entrada.connect(limpiaGraves);
                limpiaGraves.connect(saturacion);
                saturacion.connect(medios);
                medios.connect(caja);
                caja.connect(salida);
                salida.connect(this.salida);
                this.ampli = entrada;
                return entrada;
            }

            /* 0.24: mientras `grupo` es una lista, cada nota apunta en ella su
             * volumen; `callar(lista)` las apaga todas, también las que aún no
             * habían empezado. */
            callar(grupo) {
                grupo.callado = true;
                if (!this.ctx) return;
                const ya = this.ctx.currentTime;
                grupo.forEach(g => { g.gain.cancelScheduledValues(ya); g.gain.setTargetAtTime(0, ya, 0.02); });
            }
            playNote(midiNote, duration = 1.0, delay = 0, strength = 1, curva = null, juego = null, yaEsperada = false) {
                const grupo = this.grupo;
                this.init();
                if (this.tocarMuestra(midiNote, duration, delay, strength, curva, juego)) return;
                /* 0.3: una nota suelta (un traste que escribes, una cuerda que
                 * pulsas) mientras las grabaciones todavía llegan: se espera a
                 * que lleguen en vez de sonar al sintetizador. Si fallan, suena
                 * el sintetizador. */
                const j = juego || this.juegoActivo();
                const est = j && this.juegos && this.juegos[j];
                if (!yaEsperada && est && !est.listo && !est.error && delay < 0.05) {
                    this.esperarMuestras(j).then(() => {
                        if (grupo && grupo.callado) return;
                        this.grupo = grupo;
                        this.playNote(midiNote, duration, 0, strength, curva, juego, true);
                        this.grupo = null;
                    });
                    return;
                }
                const now = this.ctx.currentTime + delay;
                const freq = 440 * Math.pow(2, (midiNote - 69) / 12);
                const doblar = (osc, mult) => {
                    if (!curva || !curva.length) return;
                    curva.forEach(([t, semis]) => {
                        osc.frequency.linearRampToValueAtTime(freq * mult * Math.pow(2, semis / 12), now + Math.max(0.001, t));
                    });
                };

                if (freq <= 0 || freq > 20000) return;

                const oscWood = this.ctx.createOscillator();
                oscWood.type = 'triangle';
                oscWood.frequency.setValueAtTime(freq, now);

                const oscCore = this.ctx.createOscillator();
                oscCore.type = 'sine';
                oscCore.frequency.setValueAtTime(freq, now);

                const oscClick = this.ctx.createOscillator();
                oscClick.type = 'sawtooth';
                oscClick.frequency.setValueAtTime(freq * 2, now);

                const gainWood = this.ctx.createGain();
                const gainCore = this.ctx.createGain();
                const gainClick = this.ctx.createGain();

                if (grupo) grupo.push(gainWood, gainCore, gainClick);

                const lowpass = this.ctx.createBiquadFilter();
                lowpass.type = 'lowpass';
                lowpass.frequency.setValueAtTime(freq * 4, now);
                lowpass.frequency.exponentialRampToValueAtTime(freq * 1.2, now + 0.4);

                gainWood.gain.setValueAtTime(0, now);
                gainWood.gain.linearRampToValueAtTime(0.24 * strength, now + 0.01);
                gainWood.gain.exponentialRampToValueAtTime(0.001, now + duration);

                gainCore.gain.setValueAtTime(0, now);
                gainCore.gain.linearRampToValueAtTime(0.18 * strength, now + 0.015);
                gainCore.gain.exponentialRampToValueAtTime(0.001, now + duration * 0.85);

                gainClick.gain.setValueAtTime(0, now);
                gainClick.gain.linearRampToValueAtTime(0.06 * strength, now + 0.002);
                gainClick.gain.exponentialRampToValueAtTime(0.001, now + 0.07);

                oscWood.connect(gainWood);
                oscCore.connect(gainCore);
                oscClick.connect(gainClick);

                gainWood.connect(lowpass);
                gainCore.connect(lowpass);
                gainClick.connect(lowpass);

                lowpass.connect(this.salida);

                doblar(oscWood, 1);
                doblar(oscCore, 1);
                doblar(oscClick, 2);
                oscWood.start(now);
                oscCore.start(now);
                oscClick.start(now);

                oscWood.stop(now + duration + 0.1);
                oscCore.stop(now + duration + 0.1);
                oscClick.stop(now + duration + 0.1);
            }
        }

        /* 0.3: las notas grabadas de cada juego (los nombres de archivo de
         * vendor/sonidos/, con «#» en vez de «s»). Las que faltan se sacan de
         * la grabación más cercana. */
        const MUESTRAS_GUITARRA = {
            "guitar-acoustic": "D2 D#2 E2 F2 F#2 G2 G#2 A2 A#2 B2 C3 C#3 D3 D#3 E3 F3 F#3 G3 G#3 A3 A#3 B3 C4 C#4 D4 D#4 E4 F4 F#4 G4 G#4 A4 A#4 B4 C5 C#5 D5".split(" "),
            "guitar-nylon": "B1 D2 E2 F#2 G#2 A2 B2 C#3 D3 E3 F#3 G3 A3 B3 C#4 D#4 E4 F#4 G#4 A4 B4 C#5 D5 E5 F#5 G5 G#5 A5 A#5".split(" "),
            "guitar-electric": "C#2 E2 F#2 A2 C3 D#3 F#3 A3 C4 D#4 F#4 A4 C5 D#5 F#5 A5 C6".split(" "),
            "bass-electric": "C#1 E1 G1 A#1 C#2 E2 G2 A#2 C#3 E3 G3 A#3 C#4 E4 G4 A#4".split(" ")
        };
        const notaAMidi = (n) => {
            const m = /^([A-G])(#?)(-?\d)$/.exec(n);
            const pc = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 }[m[1]] + (m[2] ? 1 : 0);
            return 12 * (parseInt(m[3], 10) + 1) + pc;
        };
        const TIMBRES = [
            { id: "auto", label: "Según el instrumento" },
            { id: "guitar-acoustic", label: "Guitarra acústica" },
            { id: "guitar-nylon", label: "Guitarra clásica" },
            { id: "guitar-electric", label: "Guitarra eléctrica" },
            { id: "bass-electric", label: "Bajo eléctrico" },
            { id: "sinte", label: "Sintetizador de Kharo" }
        ];
        const CLAVE_TIMBRE = "kharo.v03.timbre";

        /* La cita de los sonidos (revisada el 2026-10-06).
         * Las muestras no las grabó Brosowsky: las reunió y las editó (recorte,
         * nivel, ruido, afinación) a partir de tres fuentes, y publica su
         * colección con CC BY 3.0. Por eso se cita a él y, además, a quien pide
         * cita en origen:
         *   - Acústica: University of Iowa Electronic Music Studios (uso libre).
         *   - Nylon: «quartertone» en Freesound, CC BY 4.0 → cita obligatoria.
         *   - Eléctrica y bajo: Karoryfer Samples, CC0 (no la pide; se agradece).
         * CC BY pide nombre, enlace a la obra, enlace a la licencia y decir si
         * hubo cambios: los hizo Brosowsky; Kharo sólo las reproduce. */
        const ENLACE = { target: "_blank", rel: "noopener noreferrer" };
        function CreditoSonidos({ corto }) {
            return (
                <p class="k2-ayuda k3-credito">
                    {corto ? "Sonidos: muestras editadas por " : "Los sonidos de guitarra y bajo son muestras reunidas y editadas por "}
                    {"Nicholaus Brosowsky ("}<a href="https://github.com/nbrosowsky/tonejs-instruments" {...ENLACE}>tonejs-instruments</a>
                    {", "}<a href="https://creativecommons.org/licenses/by/3.0/deed.es" {...ENLACE}>CC BY 3.0</a>{"), a partir de grabaciones de "}
                    <a href="https://theremin.music.uiowa.edu/MIS.html" {...ENLACE}>University of Iowa EMS</a>{" (acústica), "}
                    <a href="https://freesound.org/people/quartertone/packs/11573/" {...ENLACE}>quartertone en Freesound</a>
                    {" (nylon, "}<a href="https://creativecommons.org/licenses/by/4.0/deed.es" {...ENLACE}>CC BY 4.0</a>{") y "}
                    <a href="https://shop.karoryfer.com/pages/free-samples" {...ENLACE}>Karoryfer Samples</a>
                    {corto ? " (eléctrica y bajo, CC0). Tocados con Tone.js." : " (eléctrica y bajo, CC0). Se tocan con Tone.js."}
                    {/* 0.24: la banda, con grabaciones de varias fuerzas. */}
                    {corto ? " Banda: " : " En Banda suenan "}
                    <a href="https://github.com/sfzinstruments/karoryfer.big-rusty-drums" {...ENLACE}>Big Rusty Drums</a>{", "}
                    <a href="https://github.com/sfzinstruments/karoryfer.meatbass" {...ENLACE}>Meatbass</a>{" y "}
                    <a href="https://github.com/sfzinstruments/karoryfer.black-and-green-guitars" {...ENLACE}>Black and Green Guitars</a>
                    {" de Karoryfer (CC0), "}<a href="https://github.com/sfzinstruments/SplendidGrandPiano" {...ENLACE}>Splendid Grand Piano</a>
                    {" (dominio público) y un Rhodes hecho con muestras de "}
                    <a href="https://github.com/sfzinstruments/jlearman.jRhodes3d" {...ENLACE}>jRhodes3d</a>{" ("}
                    <a href="https://creativecommons.org/licenses/by/4.0/deed.es" {...ENLACE}>CC BY 4.0</a>{")."}
                </p>
            );
        }

        function SelectorTimbre({ valor, onCambio }) {
            return (
                <div class="k2-bloque">
                    <Campo etiqueta="Sonido">
                        {(id) => (
                            <select id={id} value={valor} onChange={(e) => onCambio(e.target.value)}>
                                {TIMBRES.map(t => <option key={t.id} value={t.id}>{t.label}</option>)}
                            </select>
                        )}
                    </Campo>
                    <CreditoSonidos />
                </div>
            );
        }

        const synthInstance = new InstrumentSynth();
        try {
            const t = localStorage.getItem(CLAVE_TIMBRE);
            synthInstance.timbre = TIMBRES.some(x => x.id === t) ? t : "auto";
        } catch (e) { synthInstance.timbre = "auto"; }

        const PRESETS = [
            {
                name: "C",
                instrument: "guitar6",
                numFrets: 5,
                startingFret: 1,
                tuning: ["E", "A", "D", "G", "B", "e"],
                dots: [
                    { s: 1, f: 3, finger: "3" }, 
                    { s: 2, f: 2, finger: "2" }, 
                    { s: 4, f: 1, finger: "1" }  
                ],
                stringStates: ["muted", "none", "none", "open", "none", "open"],
                barres: []
            },
            {
                name: "A",
                instrument: "guitar6",
                numFrets: 5,
                startingFret: 1,
                tuning: ["E", "A", "D", "G", "B", "e"],
                dots: [
                    { s: 2, f: 2, finger: "1" },
                    { s: 3, f: 2, finger: "2" },
                    { s: 4, f: 2, finger: "3" }
                ],
                stringStates: ["muted", "open", "none", "none", "none", "open"],
                barres: []
            },
            {
                name: "G",
                instrument: "guitar6",
                numFrets: 5,
                startingFret: 1,
                tuning: ["E", "A", "D", "G", "B", "e"],
                dots: [
                    { s: 0, f: 3, finger: "2" },
                    { s: 1, f: 2, finger: "1" },
                    { s: 4, f: 3, finger: "3" },
                    { s: 5, f: 3, finger: "4" }
                ],
                stringStates: ["none", "none", "open", "open", "none", "none"],
                barres: []
            },
            {
                name: "E",
                instrument: "guitar6",
                numFrets: 5,
                startingFret: 1,
                tuning: ["E", "A", "D", "G", "B", "e"],
                dots: [
                    { s: 1, f: 2, finger: "2" },
                    { s: 2, f: 2, finger: "3" },
                    { s: 3, f: 1, finger: "1" }
                ],
                stringStates: ["open", "none", "none", "none", "open", "open"],
                barres: []
            },
            {
                name: "D",
                instrument: "guitar6",
                numFrets: 5,
                startingFret: 1,
                tuning: ["E", "A", "D", "G", "B", "e"],
                dots: [
                    { s: 3, f: 2, finger: "1" },
                    { s: 4, f: 3, finger: "3" },
                    { s: 5, f: 2, finger: "2" }
                ],
                stringStates: ["muted", "muted", "open", "none", "none", "none"],
                barres: []
            }
        ];

        /* --- EL HISTORIAL: UNA PILA DE FOTOS -------------------------------
         *
         * De FOTOS y no de acciones, y sale barato porque cada cambio del
         * mástil ya es un gesto discreto: `setBarres` sólo se llama al soltar,
         * `conectarEnRecorrido` una vez en el `pointerUp`. Con acciones habría
         * que escribir el inverso de cada una, y el de «cambiar de instrumento
         * a uno con otro número de cuerdas» —que vacía el mástil— no es una
         * acción inversible: es una foto anterior o no es nada.
         *
         * La comparación va por `JSON.stringify` porque la foto es pequeña y
         * plana, y compararla campo a campo sería otra lista que mantener al
         * día — justo el tipo de lista que se queda vieja sin avisar.
         * -------------------------------------------------------------------- */
        const TOPE_HISTORIAL = 60;

        function useHistorial(foto, aplicar, respiro) {
            const pila = React.useRef([foto]);
            const indice = React.useRef(0);
            /* Aplicar una foto CAMBIA la foto, y ese cambio no es un paso
             * nuevo. Sin esta marca, deshacer empujaría lo deshecho y el
             * rehacer no llegaría nunca a ningún sitio. */
            const aplicando = React.useRef(false);
            /* Y al reponer el mástil guardado al arrancar, la foto que llega no
             * es un paso: es el punto de partida. Sin esto, lo primero que hace
             * Ctrl+Z recién abierta la app es borrarte el trabajo. */
            const rebasar = React.useRef(false);
            const [, repintar] = React.useState(0);

            React.useEffect(() => {
                if (aplicando.current) { aplicando.current = false; return; }

                if (rebasar.current) {
                    rebasar.current = false;
                    pila.current = [foto];
                    indice.current = 0;
                    repintar(n => n + 1);
                    return;
                }

                /* --- EL RESPIRO -------------------------------------------
                 *
                 * UN gesto puede llegar en DOS commits: el clic cambia el modo,
                 * y el efecto que reacciona al modo cambia el recorrido. Sin
                 * esperar, cada gesto así dejaría dos pasos en la pila y el
                 * primer Ctrl+Z parecería no hacer nada — que es peor que no
                 * tener deshacer, porque parece que la app no responde.
                 *
                 * Con la limpieza del efecto, de una ráfaga sólo se guarda la
                 * última foto. La granularidad pasa a ser «lo que hiciste, ya
                 * asentado», que es como se cuenta un paso cuando lo cuenta una
                 * persona.
                 * ---------------------------------------------------------- */
                const t = setTimeout(() => {
                    if (JSON.stringify(foto) === JSON.stringify(pila.current[indice.current])) return;

                    // Un paso nuevo desde el medio tira lo que había por delante.
                    const recorte = pila.current.slice(0, indice.current + 1);
                    recorte.push(foto);
                    if (recorte.length > TOPE_HISTORIAL) recorte.shift();
                    pila.current = recorte;
                    indice.current = recorte.length - 1;
                    repintar(n => n + 1);
                }, respiro || 150);

                return () => clearTimeout(t);
            }, [foto]);

            const mover = (paso) => {
                const destino = indice.current + paso;
                if (destino < 0 || destino >= pila.current.length) return false;
                indice.current = destino;
                aplicando.current = true;
                aplicar(pila.current[destino]);
                repintar(n => n + 1);
                return true;
            };

            return {
                deshacer: () => mover(-1),
                rehacer: () => mover(+1),
                rebasar: () => { rebasar.current = true; },
                hayQueDeshacer: indice.current > 0,
                hayQueRehacer: indice.current < pila.current.length - 1
            };
        }

        /* --- TINTA LEGIBLE SOBRE UN COLOR CUALQUIERA -----------------------
         *
         * Los colores de intervalo son OBRA: los elige el usuario y salen en el
         * archivo exportado, así que NO se pueden cambiar por contraste. Lo que
         * sí es piel es la tinta de la ficha de la leyenda, y ahí el blanco fijo
         * daba 1,56:1 sobre el amarillo del grado 3 — un número que no se lee.
         *
         * El umbral sale de igualar los dos contrastes: el blanco y el negro
         * empatan cuando (L + 0,05)² = 0,0525, o sea en L ≈ 0,179. Se calcula
         * sobre la luminancia RELATIVA y no sobre el brillo ingenuo, porque el
         * verde pesa siete veces más que el azul para el ojo.
         * ------------------------------------------------------------------- */
        const tintaLegibleSobre = (color) => {
            const m = String(color).match(/^#?([0-9a-fA-F]{6})$/);
            if (!m) return 'var(--k-text)';
            const n = parseInt(m[1], 16);
            const canal = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); };
            const L = 0.2126 * canal((n >> 16) & 255) + 0.7152 * canal((n >> 8) & 255) + 0.0722 * canal(n & 255);
            return L > 0.179 ? '#0B1220' : '#FFFFFF';
        };

        /* --- SELECTOR DE APARTADO -----------------------------------------
         * Va guiado por datos para que añadir un apartado sea una entrada más
         * en el array, no otra rama de JSX copiada.
         *
         * En móvil ocupa una fila entera con las pestañas a partes iguales;
         * en escritorio mide lo que mide su texto y vive dentro del header.
         * ----------------------------------------------------------------- */
        /* Dos grupos, no cinco pestañas seguidas. Tres de ellas dibujan un
         * mástil y dos montan un documento: son tareas distintas y ponerlas en
         * fila las hacía parecer alternativas del mismo tipo.
         *
         * El grupo se declara AQUÍ, en los datos, y no en el header: `ModeTabs`
         * se monta dos veces —una para escritorio y otra para móvil— y
         * agruparlas fuera obligaría a escribir la separación dos veces. */
        const MODE_TABS = [
            { id: "chord", label: "Acordes", grupo: "diagrama" },
            { id: "scale", label: "Escalas", grupo: "diagrama" },
            { id: "arpeggio", label: "Arpegios", grupo: "diagrama" },
            // Libre no sale de ninguna fórmula: el mástil está vacío y se
            // escribe a mano, con varias notas por cuerda. Era un interruptor
            // escondido a tres niveles dentro del panel de Escalas.
            { id: "free", label: "Libre", grupo: "diagrama" },
            // Canción no dibuja un mástil: monta la canción entera con los
            // acordes que ya has guardado. Por eso es otra vista, no un modo
            // más de dibujo.
            ...(CANCION_VISIBLE ? [{ id: "song", label: "Canción", grupo: "documento" }] : []),
            // Ejercicios tampoco dibuja un mástil suelto: monta una ficha de
            // técnica. Se llega también con el atajo de Escalas y Arpegios.
            { id: "exercise", label: "Ejercicios", grupo: "documento" }
        ];

        const GRUPOS_TABS = ["diagrama", "documento"];
        const NOMBRE_GRUPO_TABS = { diagrama: "Lado A · Diagramas", documento: "Lado B · Documentos" };

        function ModeTabs({ items, active, onSelect, stretch }) {
            /* Dos `.k-tabs` seguidos se leen ya como dos grupos: la clase trae
             * su propio fondo y su propio borde, así que la separación no
             * necesita CSS nuevo.
             *
             * En `stretch` (móvil, fila completa) el reparto se hace aquí: la
             * clase asume UN nav a ancho completo, y con dos hay que darle a
             * cada uno su parte.
             *
             * Se reparte por LARGO DEL TEXTO, no por número de pestañas. Con el
             * número, «Canción · Ejercicios» —dos palabras largas— recibía un
             * tercio del ancho y las dos salían cortadas, mientras «Libre» iba
             * sobrada de sitio en el otro grupo. */
            const grupos = GRUPOS_TABS
                .map(g => ({ g, lista: items.filter(it => (it.grupo || "diagrama") === g) }))
                .filter(x => x.lista.length > 0);

            return (
                <div class={`k-tabs-row flex items-center ${stretch ? "gap-2 k-tabs-row--stretch w-full" : "gap-5"}`}>
                    {grupos.map(({ g, lista }) => {
                        const nav = (
                        <nav
                            key={g}
                            aria-label={NOMBRE_GRUPO_TABS[g]}
                            class={`k-tabs ${stretch ? "k-tabs--stretch" : ""}`}
                            style={stretch ? { "--k-tabs-peso": lista.reduce((n, it) => n + it.label.length, 0) } : undefined}
                            role="tablist"
                        >
                            {lista.map(item => (
                                <button
                                    key={item.id}
                                    role="tab"
                                    aria-selected={active === item.id}
                                    onClick={() => onSelect(item.id)}
                                    /* Y dentro de cada grupo, lo mismo: a partes
                                     * iguales, «Libre» sobraba de sitio mientras
                                     * «Arpegios» salía cortada al lado. */
                                    style={stretch ? { flex: `${item.label.length} 1 0` } : undefined}
                                    class={`k-tab ${active === item.id ? "k-tab--active" : ""}`}
                                >
                                    {item.label}
                                </button>
                            ))}
                        </nav>
                        );
                        /* En escritorio cada grupo lleva su nombre al lado:
                         * es lo que en la portada dicen los rótulos de sección,
                         * y así la cabecera cuenta lo mismo. */
                        if (stretch) return nav;
                        return (
                            <div key={g} class="flex items-center gap-2">
                                <span class="k-group-label hidden 2xl:inline">{NOMBRE_GRUPO_TABS[g]}</span>
                                {nav}
                            </div>
                        );
                    })}
                </div>
            );
        }

        /* --- LA PORTADA -------------------------------------------------------
         *
         * La app abría directamente en Acordes. Quien llegaba por primera vez
         * veía un mástil vacío y cinco palabras en una fila, sin nada que
         * dijera qué hace cada una ni que Canción y Ejercicios existen para
         * otra cosa distinta.
         *
         * Las fichas van agrupadas igual que las pestañas —lo que dibuja un
         * mástil por un lado, lo que monta un documento por otro— porque el
         * agrupamiento ES la explicación: son dos maneras de usar la app, no
         * seis funciones sueltas.
         *
         * Se pinta en cada carga. No se guarda «ya la vio»: volver aquí es
         * gratis (el logo) y una portada que aparece unas veces sí y otras no
         * es más desconcertante que una que aparece siempre.
         * ------------------------------------------------------------------ */
        const SECCIONES_LANDING = [
            {
                id: "chord",
                icono: "🎵",
                titulo: "Acordes",
                resumen: "Dibuja una digitación y la app te dice qué acorde es.",
                detalle: "Pon las notas en el mástil, arrastra para hacer cejilla y marca qué cuerdas van al aire. El nombre se detecta solo. Cuando te guste, descárgalo como imagen."
            },
            {
                id: "scale",
                icono: "🪜",
                titulo: "Escalas",
                resumen: "La escala por todo el mástil, con el orden en que se toca.",
                detalle: "Doce escalas en cualquier tónica. Marca en qué orden se tocan las notas, con tope por cuerda para que salga tocable, y mira las tríadas que salen de la tonalidad y de dónde vienen."
            },
            {
                id: "arpeggio",
                icono: "💠",
                titulo: "Arpegios",
                resumen: "El acorde desplegado, por juegos de cuerdas o por posiciones.",
                detalle: "Nueve arpegios, agrupados como se practican: por cuerdas con sus inversiones y su tapping, o por posiciones a lo largo del mástil. Con sweep, para que las flechas sigan la púa."
            },
            {
                id: "free",
                icono: "✏️",
                titulo: "Libre",
                resumen: "El mástil en blanco. Pon lo que quieras, donde quieras.",
                detalle: "Como Acordes pero sin la regla de una nota por cuerda: coloca todas las que necesites, en el orden que quieras, y traza las flechas del recorrido a mano. Puedes dibujar una escala de fondo como guía."
            },
            ...(CANCION_VISIBLE ? [{
                id: "song",
                icono: "📄",
                titulo: "Canción",
                resumen: "Encadena tus acordes con letra, ritmo y hoja imprimible.",
                detalle: "Progresión con la duración de cada acorde, rasgueo escrito por ti en una rejilla, y los acordes colocados sobre la letra arrastrándolos. Se escucha entera y sale en A4 como PNG, SVG o PDF."
            }] : []),
            {
                id: "exercise",
                icono: "🎯",
                titulo: "Ejercicios",
                resumen: "Fichas de técnica a la velocidad que elijas.",
                detalle: "Cada paso guarda su digitación, su recorrido y su instrumento, así que se abre semanas después tal cual lo dejaste."
            }
        ];

        /* --- EL MÁSTIL QUE SUENA (sólo en la prueba) -------------------------
         *
         * La portada empieza tocando: seis cuerdas que vibran al pasar por
         * encima y suenan al pulsarlas o al arrastrar el dedo, con el mismo
         * sintetizador que usa el estudio (`synthInstance`).
         *
         * Debajo, unos botones de acorde: al elegir uno, sus dedos se dibujan
         * en el mástil, suena un rasgueo, y desde ese momento cada cuerda
         * suena con la nota que le toca a ese acorde. Las cuerdas que el
         * acorde no usa se apagan: se ven tenues y no suenan.
         *
         * El sonido sólo arranca tras un gesto (clic o toque): el navegador
         * no deja abrir el audio con un simple paso del ratón. Mientras no
         * haya habido gesto, pasar por encima sólo hace vibrar la cuerda.
         *
         * Es PIEL, no obra: no se exporta y no usa DEFAULT_STYLE.
         * ------------------------------------------------------------------ */

        /* Digitaciones de grave a agudo (E A D G B e), como se escriben en
         * cualquier cancionero. -1 es cuerda apagada, 0 al aire. `cejilla`
         * marca el traste que pisa el índice entero. */
        const ACORDES_PORTADA = [
            { id: "aire", nombre: "Al aire", trastes: [0, 0, 0, 0, 0, 0] },
            { id: "C",  nombre: "C",  trastes: [-1, 3, 2, 0, 1, 0] },
            { id: "G",  nombre: "G",  trastes: [3, 2, 0, 0, 0, 3] },
            { id: "D",  nombre: "D",  trastes: [-1, -1, 0, 2, 3, 2] },
            { id: "Am", nombre: "Am", trastes: [-1, 0, 2, 2, 1, 0] },
            { id: "Em", nombre: "Em", trastes: [0, 2, 2, 0, 0, 0] },
            { id: "E",  nombre: "E",  trastes: [0, 2, 2, 1, 0, 0] },
            { id: "A",  nombre: "A",  trastes: [-1, 0, 2, 2, 2, 0] },
            { id: "F",  nombre: "F",  trastes: [1, 3, 3, 2, 1, 1], cejilla: 1 }
        ];

        /* 0.3: el mástil de la portada se dibuja como los diagramas que hace
         * el Taller: en vertical, la cejuela arriba, cinco trastes, la grave a
         * la izquierda, el nombre del acorde encima y la ○ / × de cada cuerda.
         * Se toca igual: se pasa el dedo de lado a lado por las cuerdas. Y
         * suena con las guitarras grabadas, no con el sintetizador. */
        function MastilVivo() {
            // De grave a aguda, de izquierda a derecha, como en un diagrama.
            const CUERDAS = [
                { nota: "E", midi: 40, grosor: 3.2 },
                { nota: "A", midi: 45, grosor: 2.7 },
                { nota: "D", midi: 50, grosor: 2.2 },
                { nota: "G", midi: 55, grosor: 1.8 },
                { nota: "B", midi: 59, grosor: 1.4 },
                { nota: "e", midi: 64, grosor: 1.1 }
            ];
            const W = 360, TRASTES = 5;
            const X0 = 62, X1 = 298;                       // primera y última cuerda
            const Y_TITULO = 46, Y_MARCAS = 84, Y_CEJUELA = 102, ALTO_TRASTE = 62;
            const Y_FIN = Y_CEJUELA + TRASTES * ALTO_TRASTE;
            const H = Y_FIN + 52;
            const SEP = (X1 - X0) / (CUERDAS.length - 1);
            const xDe = (i) => X0 + i * SEP;
            const yTraste = (k) => Y_CEJUELA + k * ALTO_TRASTE;
            const centroCasilla = (k) => (yTraste(k - 1) + yTraste(k)) / 2;

            const [acordeId, setAcordeId] = React.useState("aire");
            const acorde = ACORDES_PORTADA.find(a => a.id === acordeId) || ACORDES_PORTADA[0];
            const trasteDe = (i) => acorde.trastes[i];

            const [vibra, setVibra] = React.useState({});
            const svgRef = React.useRef(null);
            const ultima = React.useRef(null);
            const conSonido = React.useRef(false);
            const acordeRef = React.useRef(acorde);
            acordeRef.current = acorde;

            // La portada suena SIEMPRE a guitarra acústica grabada. Si las
            // muestras aún no han llegado (el primer gesto las pide), se
            // espera a que lleguen en vez de sonar al sintetizador.
            const JUEGO = "guitar-acoustic";
            const sonar = (midi, retraso) => {
                const tocar = () => synthInstance.playNote(midi, 1.8, retraso || 0, 0.75, null, JUEGO);
                if (synthInstance.muestrasListas(JUEGO)) tocar();
                else synthInstance.esperarMuestras(JUEGO).then(tocar);
            };

            const pulsar = (i, retraso) => {
                const traste = acordeRef.current.trastes[i];
                if (traste < 0) return;   // apagada: ni vibra ni suena
                setVibra(v => ({ ...v, [i]: (v[i] || 0) + 1 }));
                const ctx = synthInstance.ctx;
                if (conSonido.current || (ctx && ctx.state === "running")) sonar(CUERDAS[i].midi + traste, retraso);
            };

            // Qué cuerda hay bajo el puntero, o null si está entre dos.
            const cuerdaEn = (clientX) => {
                const svg = svgRef.current;
                if (!svg) return null;
                const r = svg.getBoundingClientRect();
                const x = (clientX - r.left) * W / r.width;
                const i = Math.round((x - X0) / SEP);
                if (i < 0 || i >= CUERDAS.length) return null;
                return Math.abs(x - xDe(i)) < SEP * 0.38 ? i : null;
            };

            const alMover = (e) => {
                const i = cuerdaEn(e.clientX);
                if (i !== null && i !== ultima.current) pulsar(i);
                ultima.current = i;
            };

            const alPulsar = (e) => {
                conSonido.current = true;
                synthInstance.init();
                synthInstance.cargarMuestras(JUEGO);
                if (e.currentTarget.setPointerCapture) e.currentTarget.setPointerCapture(e.pointerId);
                const i = cuerdaEn(e.clientX);
                if (i !== null) pulsar(i);
                ultima.current = i;
            };

            const alSoltar = () => { ultima.current = null; };

            // De grave a aguda, como baja la púa.
            const rasguear = () => {
                conSonido.current = true;
                synthInstance.init();
                synthInstance.cargarMuestras(JUEGO);
                [0, 1, 2, 3, 4, 5].forEach((i, n) => setTimeout(() => pulsar(i), n * 45));
            };

            const elegir = (id) => {
                const nuevo = ACORDES_PORTADA.find(a => a.id === id);
                setAcordeId(id);
                acordeRef.current = nuevo;
                rasguear();
            };

            return (
                <div class="k3-mastil-portada">
                    <div
                        class="kp-mastil k3-mastil-vertical"
                        onPointerMove={alMover}
                        onPointerDown={alPulsar}
                        onPointerUp={alSoltar}
                        onPointerLeave={alSoltar}
                    >
                        <svg ref={svgRef} viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`Diagrama de guitarra con el acorde ${acorde.nombre}. Suena al pasar el dedo por las cuerdas.`}>
                            {/* El nombre, encima, como en los diagramas del Taller. */}
                            <text x={W / 2} y={Y_TITULO} textAnchor="middle" fontFamily="'Fjalla One', sans-serif" fontSize="34" fill="#F3EBDD">
                                {acorde.id === "aire" ? "Al aire" : acorde.nombre}
                            </text>

                            {/* Las incrustaciones del 3 y el 5. */}
                            {[3, 5].map(k => (
                                <circle key={k} cx={W / 2} cy={centroCasilla(k)} r="8" fill="#E9DFC9" opacity="0.85" />
                            ))}

                            {/* Trastes */}
                            {Array.from({ length: TRASTES }, (_, n) => n + 1).map(k => (
                                <line key={k} x1={X0 - 14} y1={yTraste(k)} x2={X1 + 14} y2={yTraste(k)} stroke="#B8B2A6" strokeWidth="2.5" />
                            ))}
                            {/* Números de traste, a la derecha. */}
                            {Array.from({ length: TRASTES }, (_, n) => n + 1).map(k => (
                                <text key={`n${k}`} x={X1 + 30} y={centroCasilla(k) + 5} textAnchor="middle" fontFamily="Segoe UI, system-ui, sans-serif" fontSize="13" fill="#B9A98C">{k}</text>
                            ))}

                            {/* Cejuela */}
                            <rect x={X0 - 16} y={Y_CEJUELA - 8} width={X1 - X0 + 32} height={8} rx="2" fill="#F3EBDD" />

                            {/* Cuerdas, con su ○ o × arriba y su nota abajo. */}
                            {CUERDAS.map((c, i) => {
                                const traste = trasteDe(i);
                                const apagada = traste < 0;
                                const activa = vibra[i] && !apagada;
                                return (
                                    <g key={i} opacity={apagada ? 0.35 : 1}>
                                        {traste === 0 && <circle cx={xDe(i)} cy={Y_MARCAS} r="8" fill="none" stroke={activa ? "#ACEC00" : "#E9DFC9"} strokeWidth="2.2" />}
                                        {apagada && <path d={`M${xDe(i) - 7} ${Y_MARCAS - 7} L${xDe(i) + 7} ${Y_MARCAS + 7} M${xDe(i) + 7} ${Y_MARCAS - 7} L${xDe(i) - 7} ${Y_MARCAS + 7}`} stroke="#E9DFC9" strokeWidth="2.2" strokeLinecap="round" />}
                                        <line
                                            key={vibra[i] || 0}
                                            class={vibra[i] ? "kp-cuerda k3-cuerda-v k3-cuerda-v--vibra" : "kp-cuerda k3-cuerda-v"}
                                            x1={xDe(i)} y1={Y_CEJUELA} x2={xDe(i)} y2={Y_FIN + 6}
                                            stroke={i > 3 ? "#ECECEC" : "#D8C08A"}
                                            strokeWidth={c.grosor}
                                            strokeLinecap="round"
                                        />
                                        <text x={xDe(i)} y={Y_FIN + 34} textAnchor="middle" fontFamily="Segoe UI, system-ui, sans-serif" fontSize="16" fontWeight="700" fill={activa ? "#ACEC00" : "#CDBFA3"}>
                                            {c.nota}
                                        </text>
                                    </g>
                                );
                            })}

                            {/* La cejilla, debajo de los dedos. */}
                            {acorde.cejilla && (
                                <rect
                                    x={xDe(0) - 13}
                                    y={centroCasilla(acorde.cejilla) - 13}
                                    width={xDe(CUERDAS.length - 1) - xDe(0) + 26}
                                    height={26}
                                    rx="13"
                                    fill="#ACEC00"
                                    opacity="0.92"
                                />
                            )}

                            {/* Los dedos del acorde. */}
                            {CUERDAS.map((c, i) => {
                                const traste = trasteDe(i);
                                if (traste <= 0) return null;
                                if (acorde.cejilla && traste === acorde.cejilla) return null;
                                return (
                                    <g key={`${acordeId}-${i}`} class="kp-dedo">
                                        <circle cx={xDe(i)} cy={centroCasilla(traste)} r="15" fill="#ACEC00" stroke="#16181D" strokeWidth="2" />
                                    </g>
                                );
                            })}
                        </svg>
                    </div>

                    {/* A la derecha del diagrama: los acordes en columna y,
                        debajo, el rasgueo. */}
                    <div class="k3-mastil-portada__lado">
                        <div class="kp-acordes k3-acordes-columna" role="group" aria-label="Elegir acorde">
                            {ACORDES_PORTADA.map(a => (
                                <button
                                    key={a.id}
                                    onClick={() => elegir(a.id)}
                                    aria-pressed={a.id === acordeId}
                                    class={`kp-acorde ${a.id === acordeId ? "kp-acorde--activo" : ""}`}
                                >
                                    {a.nombre}
                                </button>
                            ))}
                        </div>
                        <button onClick={rasguear} class="kp-rasgueo k3-rasgueo-portada">
                            Rasguear {acorde.id === "aire" ? "al aire" : acorde.nombre} ↓
                        </button>
                    </div>
                </div>
            );
        }

        /* --- SOBRE EL PROYECTO (sólo en la prueba) ----------------------------
         * Los textos de Carlos (kharo-textos-v2-editado.md), tal cual, sin los
         * subtítulos: cada bloque se titula con su rótulo. El último párrafo
         * de cada uno es su remate y se pinta aparte. */
        const NOTAS_FUNDA = [
            {
                id: "que-es",
                rotulo: "Qué es Kharo",
                parrafos: [
                    "Kharo es un portal gratuito para ver la música antes de tocarla. Empieza por la guitarra: pones un acorde en el mástil y ves dónde vive cada nota, sin descifrar tablaturas a ciegas. Sin anuncios y sin pagos dentro.",
                    "Tiene tres secciones. El Taller es la app de diagramas, con seis modos: Acordes, Escalas, Arpegios, Libre, Canción y Ejercicios. Se descarga y funciona sin conexión: se va el internet, pero el Taller se queda. El Foro reúne artículos que escribe la comunidad con esos mismos diagramas.",
                    "La Tienda hace muebles para músicos. Por ahora, un mueble para amplificadores y una mesa para piano de 88 teclas. Lo que se vende en la Tienda paga lo que es gratis en el Taller y el Foro.",
                    "El mástil lo ponemos nosotros. Los callos son tuyos."
                ]
            },
            {
                id: "mision",
                rotulo: "Misión",
                parrafos: [
                    "Kharo existe para que puedas aprender un instrumento sin que te cobren por aprenderlo. Hacemos herramientas gratis para quien aprende y para quien enseña, y te las dejamos: descargas el Taller y es tuyo.",
                    "Si tocas, seguro le debes algo a alguien: el video que por fin te explicó un acorde, el amigo que te prestó la guitarra, el desconocido que respondió tu duda en un foro. Ninguno te pasó factura. Kharo sigue esa cadena: deja a la vista lo que sabe para que quien viene detrás tampoco pague por aprender. Es nuestra forma de devolver el favor.",
                    "Por eso explicamos como ellos: con el término correcto, aclarado en media línea, y con el diagrama haciendo el trabajo pesado. Si algo es difícil, lo decimos antes de que lo descubra tu mano. La cejilla, un dedo que pisa varias cuerdas a la vez, le cuesta a todo el mundo al principio.",
                    "El metrónomo no perdona. Nosotros sí."
                ]
            },
            {
                id: "vision",
                rotulo: "Visión",
                parrafos: [
                    "Queremos que Kharo te acompañe desde la canción que no te sale hasta el día en que se la enseñas a alguien.",
                    "Empieza un martes cualquiera, con una canción que se te resiste. Abres el Taller, armas los acordes y la guardas a medio aprender. Al lado quedan las que ya tocas de memoria, esas que salen solas cuando alguien pasa la guitarra en una reunión.",
                    "Unas semanas después vuelves a esa misma canción con otra pregunta: ¿por qué ese acorde suena triste? Lo abres y ves las notas que lo forman. Resulta que lo triste estaba a un traste de distancia: la 3.ª menor, la nota que le cambia el ánimo al acorde.",
                    "Después aprendes cosas afuera. Un rasgueo que te enseñó un amigo, un truco de un video, una digitación que apareció en un ensayo. Y vuelves a Kharo, pero esta vez al Foro, a explicarlo con diagrama incluido para quien viene detrás.",
                    "Alguien lee lo que escribiste un martes cualquiera, con una canción que no le sale. Y la historia vuelve a empezar."
                ]
            }
        ];

        /* 0.3: cómo se hizo. Ya no es la cuarta nota de «Sobre el proyecto»:
         * tiene su propia página, en primera persona y firmada. Los textos son
         * de Carlos; la cita destacada sale del tercer párrafo. */
        const COMO_SE_HIZO = {
            parrafos: [
                "Cuando empecé a tocar guitarra me aprendía las digitaciones de memoria. Sabía dónde poner los dedos, pero no qué nota sonaba en cada uno ni por qué el acorde sonaba así. Las escalas eran dibujos sueltos que no se conectaban entre sí.",
                "Kharo es la herramienta que me habría gustado tener entonces. Una que me mostrara dónde están la fundamental, la 3.ª y la 5.ª dentro de un acorde. Cómo se ve una misma escala en distintas posiciones del mástil. Cómo se arman las tríadas de una cuerda a otra. Y que me lo mostrara con un diagrama, porque con la guitarra en la mano nadie quiere leer tres párrafos.",
                "Para construirla me apoyé en inteligencia artificial. Me ayudó a programar algo que, solo, me habría tomado muchísimo más tiempo. Pero las decisiones fueron mías: qué mostrar y qué dejar fuera, cómo se lee un diagrama de un vistazo, qué necesita ver alguien que está aprendiendo por su cuenta. Eso viene de dos lados. Soy diseñador UX, y mi trabajo es entender cómo las personas usan las cosas y quitarles lo que estorba. Y soy guitarrista autodidacta, así que me tropecé con cada duda que Kharo intenta resolver."
            ],
            cita: "La IA puso la velocidad. El criterio salió de años peleando con el mástil.",
            cierre: [
                "Kharo no te va a enseñar a tocar guitarra. Eso lo hacen las horas de práctica, los callos y, si tienes suerte, alguien que te corrija la postura. Lo que sí puede hacer es acompañarte mientras aprendes y ayudarte a entender un poco mejor este instrumento tan bonito.",
                "Llevaba mucho tiempo dándole vueltas a esta idea antes de sentarme a hacerla. Si algo de lo que hay aquí te ha servido, me alegra de corazón, porque es justo lo que esperaba que hiciera por mí."
            ],
            autor: "Carlos Moreno",
            rol: "Diseñador de producto y músico autodidacta",
            invitacion: "Si quieres hablar de Kharo, de diseño o de guitarras, escríbeme.",
            linkedin: "https://www.linkedin.com/in/carlos-moreno-86682036b/",
            correo: "carlosmorenocaro17@gmail.com"
        };

        /* --- EL SITIO Y LA APP (sólo en la prueba) ----------------------------
         *
         * Dos momentos distintos. El SITIO presenta Kharo: la portada, Sobre
         * el proyecto, el Foro y la Tienda. La APP es el Taller, donde se
         * trabaja: Diagramas y Documentos. Cada momento tiene su propia
         * navegación, y las pestañas de la app no se asoman al sitio.
         *
         * Foro y Tienda todavía no existen: tienen ficha en la portada y una
         * página que cuenta qué serán, con un sticker que lo dice. Los textos
         * siguen la guía de voz de Kharo (voz-kharo).
         * ------------------------------------------------------------------ */
        const VISTAS_SITIO = ["welcome", "about", "como", "foro", "tienda"];

        const SECCIONES_SITIO = [
            {
                id: "about",
                titulo: "Sobre el proyecto",
                resumen: "Qué es Kharo, para qué existe y hacia dónde va."
            },
            {
                id: "como",
                titulo: "Cómo se hizo",
                resumen: "La herramienta que me habría gustado tener cuando empecé a tocar."
            },
            {
                id: "foro",
                titulo: "Foro",
                resumen: "Una wiki libre de guitarra que escribe la comunidad, con los diagramas del Taller.",
                sticker: "Lo estamos afinando"
            },
            {
                id: "tienda",
                titulo: "Tienda",
                resumen: "Muebles para músicos. Por ahora, un mueble para amplificadores y una mesa para piano de 88 teclas.",
                sticker: "Lo estamos lijando"
            }
        ];

        const PAGINAS_EN_OBRA = {
            foro: {
                titulo: "Foro",
                sticker: "Lo estamos afinando",
                parrafos: [
                    "El Foro será una wiki libre de guitarra. Cualquiera podrá abrir una sección, escribir un artículo y explicarlo con los diagramas del Taller: el rasgueo que te enseñó un amigo, la digitación que apareció en un ensayo, el porqué de un acorde que suena triste.",
                    "Lo que se escriba aquí se queda a la vista y gratis, para quien viene detrás.",
                    "Todavía no está abierto: lo estamos armando."
                ],
                remate: "Por ahora el Foro está en silencio. Y el silencio es la mitad del patrón."
            },
            tienda: {
                titulo: "Tienda",
                sticker: "Lo estamos lijando",
                parrafos: [
                    "La Tienda hará muebles para músicos. Por ahora, dos: un mueble para amplificadores y una mesa para piano de 88 teclas. Si tu espacio pide otra medida, podrás cotizar a medida por WhatsApp.",
                    "Lo que se vende aquí paga lo que es gratis allá: el Taller y el Foro.",
                    "Todavía no se puede comprar nada. Cuando abra, cada mueble dirá qué cuesta, cuánto tarda y cómo se fabrica antes de pedirte un solo dato."
                ],
                remate: "Mientras tanto, la mesa del comedor sigue aguantando."
            }
        };

        /* El interruptor claro / oscuro. Se guarda en este navegador: es una
         * preferencia de quien mira, no algo que viaje con sus diagramas. */
        function InterruptorModo() {
            const [modo, setModo] = React.useState(
                () => document.documentElement.getAttribute("data-theme") === "oscuro" ? "oscuro" : "claro"
            );
            const oscuro = modo === "oscuro";
            const cambiar = () => {
                const nuevo = oscuro ? "claro" : "oscuro";
                document.documentElement.setAttribute("data-theme", nuevo);
                try { localStorage.setItem("kharo.prueba.modo", nuevo); } catch (e) {}
                setModo(nuevo);
            };
            return (
                <button
                    onClick={cambiar}
                    class="kp-modo"
                    aria-pressed={oscuro}
                    aria-label={oscuro ? "Modo claro" : "Modo oscuro"}
                    title={oscuro ? "Modo claro" : "Modo oscuro"}
                >
                    {oscuro ? (
                        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
                            <circle cx="12" cy="12" r="4.5" />
                            <path d="M12 2v2.5M12 19.5V22M2 12h2.5M19.5 12H22M4.9 4.9l1.8 1.8M17.3 17.3l1.8 1.8M4.9 19.1l1.8-1.8M17.3 6.7l1.8-1.8" />
                        </svg>
                    ) : (
                        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" aria-hidden="true">
                            <path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z" />
                        </svg>
                    )}
                </button>
            );
        }

        /* El sticker: una etiqueta pegada un poco torcida, como las de un
         * estuche de guitarra. Es un aviso, no un adorno: dice que la sección
         * todavía no existe. */
        function Sticker({ texto, tono }) {
            return <span class={`kp-sticker ${tono === "b" ? "kp-sticker--b" : ""}`}>{texto}</span>;
        }

        function PaginaEnObra({ id, onIr }) {
            const p = PAGINAS_EN_OBRA[id];
            return (
                <div class="flex-1 min-h-0 overflow-y-auto">
                    <div class="w-full mx-auto px-4 py-10 md:py-16" style={{ maxWidth: "880px" }}>
                        <header class="mb-8 md:mb-10">
                            <p class="kp-eyebrow mb-3">KHARO</p>
                            <div class="flex flex-wrap items-end gap-x-6 gap-y-3">
                                <h1 class="kp-titulo" style={{ fontSize: 'clamp(56px, 9vw, 112px)' }}>{p.titulo}</h1>
                                <Sticker texto={p.sticker} tono={id === "tienda" ? "b" : "a"} />
                            </div>
                        </header>
                        <div class="kp-funda">
                            <div class="kp-nota__texto" style={{ paddingTop: 'var(--k-space-5)' }}>
                                {p.parrafos.map((t, i) => <p key={i}>{t}</p>)}
                                <p class="kp-nota__remate"><span class="kp-marker">{p.remate}</span></p>
                            </div>
                        </div>
                        <div class="mt-10 flex flex-wrap gap-3">
                            <button onClick={() => onIr("taller")} class="k-btn k-btn--primary k-btn--touch px-4 py-3 k-text-md">
                                Abrir el Taller
                            </button>
                            <button onClick={() => onIr("welcome")} class="k-btn k-btn--outline k-btn--touch px-4 py-3 k-text-md">
                                Volver al inicio
                            </button>
                        </div>
                    </div>
                </div>
            );
        }

        /* La navegación del sitio. En escritorio va en la fila del logo; en el
         * teléfono baja a su propia fila, igual que las pestañas de la app. */
        function NavSitio({ vista, onIr, fila }) {
            /* 0.3: dos grupos. A la izquierda, las partes de Kharo (lo que se
             * usa); tras una raya, lo que se lee sobre Kharo, más callado. */
            const producto = [
                { id: "taller", label: "Taller" },
                { id: "oido", label: "Oído" },
                { id: "foro", label: "Foro" },
                { id: "tienda", label: "Tienda" }
            ];
            const informacion = [
                { id: "about", label: "Sobre el proyecto" },
                { id: "como", label: "Cómo se hizo" }
            ];
            const enlace = (e, info) => (
                <button
                    key={e.id}
                    onClick={() => onIr(e.id)}
                    aria-current={vista === e.id ? "page" : undefined}
                    class={`kp-sobre ${info ? "kp-sobre--info" : ""} ${vista === e.id ? "kp-sobre--activo" : ""}`}
                >
                    {e.label}
                </button>
            );
            return (
                <nav class={`kp-nav ${fila ? "kp-nav--fila" : ""}`} aria-label="Kharo">
                    <div class="kp-nav__grupo" role="group" aria-label="Partes de Kharo">
                        {producto.map(e => enlace(e, false))}
                    </div>
                    <span class="kp-nav__raya" aria-hidden="true" />
                    <div class="kp-nav__grupo" role="group" aria-label="Sobre Kharo">
                        {informacion.map(e => enlace(e, true))}
                    </div>
                </nav>
            );
        }

        function SobreElProyecto({ onIr }) {
            /* Una vista aparte y no un bloque al final de la portada: la
             * portada es para empezar a tocar, y esto se lee con calma. Se
             * llega desde la cabecera, igual que a cualquier sección. */
            return (
                <div class="flex-1 min-h-0 overflow-y-auto">
                    <div class="w-full mx-auto px-4 py-10 md:py-16" style={{ maxWidth: "1180px" }}>
                        <header class="mb-6 md:mb-10">
                            <p class="kp-eyebrow mb-3">KHARO</p>
                            <h1 class="kp-titulo" style={{ fontSize: 'clamp(48px, 7vw, 88px)' }}>
                                Sobre el <span class="kp-marker">proyecto</span>
                            </h1>
                        </header>

                        <div class="kp-funda">
                            {NOTAS_FUNDA.map((nota, n) => {
                                const cuerpo = nota.parrafos.slice(0, -1);
                                const remate = nota.parrafos[nota.parrafos.length - 1];
                                return (
                                    <article key={nota.id} class="kp-nota" aria-labelledby={`kp-nota-${nota.id}`}>
                                        <div class="kp-nota__lado">
                                            <div class="kp-nota__num" aria-hidden="true">{String(n + 1).padStart(2, "0")}</div>
                                            <h2 id={`kp-nota-${nota.id}`} class="kp-nota__titulo">{nota.rotulo}</h2>
                                        </div>
                                        <div class="kp-nota__texto">
                                            {cuerpo.map((p, i) => <p key={i}>{p}</p>)}
                                            <p class="kp-nota__remate"><span class="kp-marker">{remate}</span></p>
                                        </div>
                                    </article>
                                );
                            })}
                        </div>

                        <div class="mt-6 md:mt-10 flex flex-wrap gap-3">
                            <button onClick={() => onIr("taller")} class="k-btn k-btn--primary k-btn--touch px-4 py-3 k-text-md">
                                Abrir el Taller
                            </button>
                            <button onClick={() => onIr("como")} class="k-btn k-btn--outline k-btn--touch px-4 py-3 k-text-md">
                                Cómo se hizo
                            </button>
                        </div>
                    </div>
                </div>
            );
        }

        /* Cómo se hizo: una carta, no una ficha. Una sola columna de lectura,
         * la cita grande a mitad de camino y la firma con los contactos al
         * final, como quien firma una carta y deja su número. */
        function ComoSeHizo({ onIr }) {
            const t = COMO_SE_HIZO;
            const iniciales = t.autor.split(" ").map(p => p[0]).join("");
            return (
                <div class="flex-1 min-h-0 overflow-y-auto">
                    <div class="w-full mx-auto px-4 py-10 md:py-16" style={{ maxWidth: "880px" }}>
                        <header class="mb-6 md:mb-10">
                            <p class="kp-eyebrow mb-3">KHARO · NOTA DEL AUTOR</p>
                            <h1 class="kp-titulo" style={{ fontSize: 'clamp(48px, 7vw, 88px)' }}>
                                Cómo se <span class="kp-marker">hizo</span>
                            </h1>
                        </header>

                        <article class="kp-funda k3-carta">
                            <div class="kp-nota__texto k3-carta__texto">
                                {t.parrafos.map((p, i) => <p key={i}>{p}</p>)}
                            </div>

                            <blockquote class="k3-carta__cita">
                                <span class="k3-carta__comillas" aria-hidden="true">“</span>
                                <p>{t.cita}</p>
                            </blockquote>

                            <div class="kp-nota__texto k3-carta__texto">
                                {t.cierre.map((p, i) => <p key={i}>{p}</p>)}
                            </div>

                            <footer class="k3-firma">
                                <div class="k3-firma__sello" aria-hidden="true">{iniciales}</div>
                                <div class="k3-firma__datos">
                                    <p class="k3-firma__nombre">{t.autor}</p>
                                    <p class="k3-firma__rol">{t.rol}</p>
                                    <p class="k3-firma__invitacion">{t.invitacion}</p>
                                    <div class="k3-firma__enlaces">
                                        <a class="k3-firma__enlace" href={t.linkedin} target="_blank" rel="noopener noreferrer">
                                            <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                                                <path d="M4.98 3.5a2.5 2.5 0 1 1 0 5 2.5 2.5 0 0 1 0-5zM3 9.5h4V21H3V9.5zm6.5 0h3.8v1.6h.06c.53-1 1.83-2.06 3.77-2.06 4.03 0 4.77 2.65 4.77 6.1V21h-4v-5.2c0-1.24-.02-2.84-1.73-2.84-1.73 0-2 1.35-2 2.75V21h-4V9.5z" />
                                            </svg>
                                            LinkedIn
                                        </a>
                                        <a class="k3-firma__enlace" href={`mailto:${t.correo}`}>
                                            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                                                <rect x="3" y="5" width="18" height="14" rx="2" />
                                                <path d="m3.5 6.5 8.5 6.5 8.5-6.5" />
                                            </svg>
                                            {t.correo}
                                        </a>
                                    </div>
                                </div>
                            </footer>
                        </article>

                        <div class="mt-10 flex flex-wrap gap-3">
                            <button onClick={() => onIr("taller")} class="k-btn k-btn--primary k-btn--touch px-4 py-3 k-text-md">
                                Abrir el Taller
                            </button>
                            <button onClick={() => onIr("about")} class="k-btn k-btn--outline k-btn--touch px-4 py-3 k-text-md">
                                Sobre el proyecto
                            </button>
                        </div>
                    </div>
                </div>
            );
        }

        /* --- LOS INSTRUMENTOS DEL TALLER (sólo en la prueba) -------------------
         *
         * Todo sale de `theory-core.js` —INSTRUMENT_ORDER, INSTRUMENTS y
         * TUNING_PRESETS— y nada se escribe a mano. Si mañana entra la mandolina
         * en el núcleo, aparece aquí sola; y si algo deja de estar, deja de
         * prometerse. Es la regla de la voz: sólo se dice lo que se puede
         * comprobar.
         *
         * Cada ficha dibuja la cejuela del instrumento con su número real de
         * cuerdas, más gruesas cuanto más graves, y abre el Taller en Escalas
         * con ese instrumento puesto.
         * ------------------------------------------------------------------ */
        function CejuelaMini({ instrumento }) {
            const n = instrumento.strings;
            const W = 120, H = 92, MARGEN = 18;
            const paso = (W - 2 * MARGEN) / (n - 1);
            const esBajo = instrumento.id.startsWith("bass");
            const esUke = instrumento.id.startsWith("uke");
            // Grosor por cuerda: de la más grave (izquierda) a la más aguda.
            const grosor = (i) => {
                if (esUke) return 1.7;
                const max = esBajo ? 3.8 : 3, min = esBajo ? 2 : 1;
                return max - (max - min) * i / Math.max(1, n - 1);
            };
            const color = (i) => {
                if (esUke) return "#EDE6D6";               // nailon
                if (esBajo) return "#C9CDD3";              // entorchado de acero
                return i < n / 2 ? "#C9A15A" : "#E4E7EB";  // bronce y acero
            };
            return (
                <svg viewBox={`0 0 ${W} ${H}`} class="kp-cejuela-mini" aria-hidden="true">
                    <rect x="4" y="4" width={W - 8} height={H - 8} rx="8" fill="#2E2016" />
                    {[34, 62].map(y => <line key={y} x1="8" y1={y} x2={W - 8} y2={y} stroke="#B8B2A6" strokeWidth="2" />)}
                    <rect x="8" y="10" width={W - 16} height="5" rx="2" fill="#EFE6D2" />
                    {Array.from({ length: n }, (_, i) => (
                        <line key={i} x1={MARGEN + i * paso} y1="10" x2={MARGEN + i * paso} y2={H - 4} stroke={color(i)} strokeWidth={grosor(i)} />
                    ))}
                </svg>
            );
        }

        function InstrumentosDelTaller({ onIr }) {
            const lista = INSTRUMENT_ORDER.map(id => INSTRUMENTS[id]).filter(Boolean);
            return (
                <div class="kp-instrumentos-bloque">
                    <div class="kp-instrumentos-cabeza">
                        <h3 class="kp-instrumentos-titulo">{lista.length} instrumentos, un mismo Taller</h3>
                        <p class="k-text-md" style={{ color: 'var(--k-text-muted)', maxWidth: '60ch' }}>
                            Cada uno con su afinación de fábrica. ¿Afinas distinto? Cambia cualquier cuerda a la nota que quieras.
                        </p>
                    </div>
                    <div class="kp-instrumentos">
                        {lista.map(inst => {
                            const nombre = inst.name.replace(/\s*\(\d+c\)\s*$/, "");
                            const afinaciones = TUNING_PRESETS[inst.id] || [];
                            const notas = afinaciones.length ? afinaciones[0].notes.join(" ") : "";
                            return (
                                <button
                                    key={inst.id}
                                    onClick={() => onIr(`inst:${inst.id}`)}
                                    class="kp-instrumento"
                                    aria-label={`Abrir el Taller con ${nombre} de ${inst.strings} cuerdas`}
                                >
                                    <CejuelaMini instrumento={inst} />
                                    <span class="kp-instrumento__nombre">{nombre}</span>
                                    <span class="kp-instrumento__cuerdas">{inst.strings} cuerdas</span>
                                    <span class="kp-instrumento__afinacion">{notas}</span>
                                    {afinaciones.length > 1 && (
                                        <span class="kp-instrumento__extra">{afinaciones.length} afinaciones de fábrica</span>
                                    )}
                                </button>
                            );
                        })}
                    </div>
                </div>
            );
        }

        /* --- 0.4: LAS CARACTERÍSTICAS, CONTADAS COMO APPLE --------------------
         *
         * Una idea por pantalla: un rótulo pequeño con el modo, un titular
         * enorme, la foto a todo lo ancho y, debajo, un párrafo gris que
         * arranca con su frase clave en negro. Antes, un carrusel con lo
         * esencial; después, cada modo con su propia sección.
         *
         * Las FOTOS las pone Carlos. Cada una es { src, alt, pista }: mientras
         * `src` esté vacío se dibuja un hueco a trazos con la pista de qué
         * va ahí y la medida recomendada. Al rellenar `src` sale la foto.
         * ------------------------------------------------------------------ */
        const MEDIDAS_FOTO = {
            ancha: { proporcion: "16 / 9", medida: "2400 × 1350 px" },
            cuadrada: { proporcion: "1 / 1", medida: "1400 × 1400 px" },
            tarjeta: { proporcion: "4 / 5", medida: "1000 × 1250 px" }
        };

        const CARACTERISTICAS_V04 = {
            chord: {
                carrusel: "Dibuja la digitación y el nombre aparece solo.",
                titular: ["Pon los dedos.", "El nombre llega solo"],
                clave: "Dibuja una digitación y la app te dice qué acorde es.",
                texto: "Pon las notas en el mástil, arrastra para hacer cejilla —un dedo que pisa varias cuerdas— y marca qué cuerdas van al aire. Si no tiene nombre, quizás acabas de inventar algo.",
                fotoCarrusel: { src: "", alt: "", pista: "Una digitación de acorde en el mástil" },
                fotos: [
                    { src: "", alt: "", pista: "El mástil con una digitación y el nombre detectado encima" }
                ]
            },
            scale: {
                carrusel: "Mayor, menores, penta, blues y los 21 modos, en cualquier tónica.",
                titular: ["Todo el mástil,", "en el orden en que se toca"],
                clave: "Doce escalas en cualquier tónica.",
                texto: "Marca en qué orden se tocan las notas, con tope por cuerda para que salga tocable. Debajo están las tríadas que salen de la tonalidad y de dónde viene cada una.",
                cifras: [
                    { valor: "12", texto: "escalas" },
                    { valor: "12", texto: "tónicas para elegir" }
                ],
                fotoCarrusel: { src: "", alt: "", pista: "Una escala con su recorrido numerado" },
                fotos: [
                    { src: "", alt: "", pista: "Escala por todo el mástil con el orden de las notas" }
                ]
            },
            arpeggio: {
                carrusel: "33 arpegios, de la tríada a la trecena, con sus grados.",
                titular: ["Un acorde sin prisa"],
                clave: "Un arpegio suelta las notas del acorde de una en una.",
                texto: "Aquí hay nueve, agrupados como se practican: por juegos de cuerdas, con sus inversiones y su tapping, o por posiciones a lo largo del mástil. Con sweep, las flechas siguen la púa.",
                cifras: [
                    { valor: "9", texto: "arpegios" },
                    { valor: "2", texto: "maneras de recorrerlos" }
                ],
                fotoCarrusel: { src: "", alt: "", pista: "Un arpegio con las flechas del sweep" },
                fotos: [
                    { src: "", alt: "", pista: "Arpegio por juegos de cuerdas", forma: "cuadrada" },
                    { src: "", alt: "", pista: "El mismo arpegio por posiciones", forma: "cuadrada" }
                ]
            },
            free: {
                carrusel: "Todas las notas que quieras, donde quieras.",
                titular: ["El mástil en blanco"],
                clave: "Como Acordes, pero sin la regla de una nota por cuerda.",
                texto: "Coloca todas las que necesites, en el orden que quieras, y traza a mano las flechas del recorrido. ¿Necesitas un mapa? Dibuja una escala de fondo como guía.",
                fotoCarrusel: { src: "", alt: "", pista: "Un dibujo libre con varias notas por cuerda" },
                fotos: [
                    { src: "", alt: "", pista: "Recorrido trazado a mano sobre una escala de fondo" }
                ]
            },
            song: {
                carrusel: "Acordes sobre la letra y una hoja A4 para el ensayo.",
                titular: ["Del acorde suelto", "a la hoja del ensayo"],
                clave: "Encadena tus acordes y dale a cada uno su duración.",
                texto: "Escribe el rasgueo en una rejilla y arrastra los acordes hasta su lugar en la letra. Escúchala entera antes de tocarla y sácala en A4 como PNG, SVG o PDF.",
                cifras: [
                    { valor: "A4", texto: "lista para imprimir" },
                    { valor: "3", texto: "formatos: PNG, SVG y PDF" }
                ],
                fotoCarrusel: { src: "", alt: "", pista: "La hoja de una canción con acordes sobre la letra" },
                fotos: [
                    { src: "", alt: "", pista: "La rejilla del rasgueo", forma: "cuadrada" },
                    { src: "", alt: "", pista: "La hoja A4 terminada", forma: "cuadrada" }
                ]
            },
            exercise: {
                carrusel: "Fichas de técnica a la velocidad que elijas.",
                titular: ["Semanas después,", "tal cual lo dejaste"],
                clave: "Cada paso guarda su digitación, su recorrido y su instrumento.",
                texto: "Ponle la velocidad que tus dedos aguanten hoy y súbela cuando te la pidan.",
                fotoCarrusel: { src: "", alt: "", pista: "Una ficha de ejercicio con sus pasos" },
                fotos: [
                    { src: "", alt: "", pista: "Una ficha de técnica abierta, con sus pasos" }
                ]
            }
        };

        function FotoV04({ foto, forma = "ancha", etiqueta }) {
            const m = MEDIDAS_FOTO[foto.forma || forma];
            if (foto.src) {
                return (
                    <figure class="kv-foto" style={{ aspectRatio: m.proporcion }}>
                        <img src={foto.src} alt={foto.alt} loading="lazy" />
                    </figure>
                );
            }
            return (
                <figure class="kv-foto kv-foto--hueco" style={{ aspectRatio: m.proporcion }} aria-hidden="true">
                    <span class="kv-foto__etiqueta">{etiqueta}</span>
                    <span class="kv-foto__pista">{foto.pista}</span>
                    <span class="kv-foto__medida">{m.medida}</span>
                </figure>
            );
        }

        function CaracteristicasTaller({ onEntrar, onIr, lados }) {
            const raizRef = React.useRef(null);
            const carruselRef = React.useRef(null);
            const [borde, setBorde] = React.useState({ inicio: true, fin: false });

            // Cada bloque entra subiendo un poco cuando asoma en pantalla.
            // Sin IntersectionObserver (o con movimiento reducido, que lo
            // resuelve el CSS) todo se ve desde el principio.
            React.useEffect(() => {
                const raiz = raizRef.current;
                if (!raiz) return;
                const nodos = raiz.querySelectorAll(".kv-aparece");
                if (!("IntersectionObserver" in window)) {
                    nodos.forEach(n => n.classList.add("is-visible"));
                    return;
                }
                const obs = new IntersectionObserver(entradas => {
                    entradas.forEach(e => {
                        if (e.isIntersecting) {
                            e.target.classList.add("is-visible");
                            obs.unobserve(e.target);
                        }
                    });
                }, { rootMargin: "0px 0px -12% 0px", threshold: 0.08 });
                nodos.forEach(n => obs.observe(n));
                return () => obs.disconnect();
            }, []);

            const medirCarrusel = () => {
                const c = carruselRef.current;
                if (!c) return;
                const inicio = c.scrollLeft <= 4;
                const fin = c.scrollLeft + c.clientWidth >= c.scrollWidth - 4;
                setBorde(prev => (prev.inicio === inicio && prev.fin === fin) ? prev : { inicio, fin });
            };
            React.useEffect(() => {
                medirCarrusel();
                window.addEventListener("resize", medirCarrusel);
                return () => window.removeEventListener("resize", medirCarrusel);
            }, []);
            const moverCarrusel = dir => {
                const c = carruselRef.current;
                if (!c) return;
                const tarjeta = c.querySelector(".kv-tarjeta");
                const paso = tarjeta ? tarjeta.getBoundingClientRect().width + 20 : c.clientWidth * 0.8;
                c.scrollBy({ left: dir * paso, behavior: "smooth" });
            };

            const secciones = SECCIONES_LANDING.filter(s => CARACTERISTICAS_V04[s.id]);

            return (
                <div ref={raizRef} class="kv">
                    <header class="kv-intro kv-aparece">
                        <p class="kv-ojo">El Taller</p>
                        <h2 class="kv-titular kv-titular--intro">Lo esencial del Taller</h2>
                        <p class="kv-entradilla">
                            La app de diagramas. Funciona sin conexión y no te cobra nada.
                        </p>
                    </header>

                    <div class="kv-carrusel-marco kv-aparece">
                        <ul ref={carruselRef} class="kv-carrusel" onScroll={medirCarrusel}>
                            {secciones.map(s => {
                                const c = CARACTERISTICAS_V04[s.id];
                                return (
                                    <li key={s.id} class="kv-tarjeta">
                                        <button class="kv-tarjeta__boton" onClick={() => onEntrar(s.id)}>
                                            <span class="kv-tarjeta__texto">
                                                <span class="kv-tarjeta__modo">{s.titulo}</span>
                                                <span class="kv-tarjeta__frase">{c.carrusel}</span>
                                            </span>
                                            <FotoV04 foto={c.fotoCarrusel} forma="tarjeta" etiqueta={`Foto · ${s.titulo} · carrusel`} />
                                        </button>
                                    </li>
                                );
                            })}
                        </ul>
                        <div class="kv-carrusel-mandos">
                            <button class="kv-mando" onClick={() => moverCarrusel(-1)} disabled={borde.inicio} aria-label="Anterior">‹</button>
                            <button class="kv-mando" onClick={() => moverCarrusel(1)} disabled={borde.fin} aria-label="Siguiente">›</button>
                        </div>
                    </div>

                    <div class="kv-instrumentos kv-aparece">
                        <InstrumentosDelTaller onIr={onIr} />
                    </div>

                    {lados.map(lado => {
                        const pistas = secciones.filter(s => {
                            const t = MODE_TABS.find(m => m.id === s.id);
                            return t && t.grupo === lado.id;
                        });
                        return (
                            <div key={lado.id} class={`kv-lado kv-lado--${lado.letra.toLowerCase()}`}>
                                <header class="kv-capitulo kv-aparece">
                                    <p class="kv-ojo">Lado {lado.letra} · {lado.nombre}</p>
                                    <h2 class="kv-titular kv-titular--capitulo">{lado.titular}</h2>
                                    <p class="kv-entradilla">{lado.pie}</p>
                                </header>

                                {pistas.map(s => {
                                    const c = CARACTERISTICAS_V04[s.id];
                                    const varias = c.fotos.length > 1;
                                    return (
                                        <section key={s.id} class="kv-rasgo" aria-labelledby={`kv-${s.id}`}>
                                            <div class="kv-rasgo__cabeza kv-aparece">
                                                <p class="kv-ojo kv-ojo--modo">{s.titulo}</p>
                                                <h3 id={`kv-${s.id}`} class="kv-titular">
                                                    {c.titular.map((linea, i) => (
                                                        <React.Fragment key={i}>{i > 0 && <br />}{linea}</React.Fragment>
                                                    ))}
                                                </h3>
                                            </div>

                                            <div class={`kv-rasgo__fotos kv-aparece ${varias ? "kv-rasgo__fotos--par" : ""}`}>
                                                {c.fotos.map((f, i) => (
                                                    <FotoV04 key={i} foto={f} etiqueta={`Foto · ${s.titulo}${varias ? ` · ${i + 1}` : ""}`} />
                                                ))}
                                            </div>

                                            <div class={`kv-rasgo__cuerpo kv-aparece ${c.cifras ? "kv-rasgo__cuerpo--cifras" : ""}`}>
                                                <div>
                                                    <p class="kv-texto">
                                                        <strong>{c.clave}</strong> {c.texto}
                                                    </p>
                                                    {c.tecnicas && (
                                                        <ul class="kv-tecnicas" aria-label="Técnicas">
                                                            {c.tecnicas.map(t => <li key={t}>{t}</li>)}
                                                        </ul>
                                                    )}
                                                    <button class="kv-enlace" onClick={() => onEntrar(s.id)}>
                                                        Abrir {s.titulo} <span aria-hidden="true">›</span>
                                                    </button>
                                                </div>
                                                {c.cifras && (
                                                    <dl class="kv-cifras">
                                                        {c.cifras.map(x => (
                                                            <div key={x.texto} class="kv-cifra">
                                                                <dt class="kv-cifra__valor">{x.valor}</dt>
                                                                <dd class="kv-cifra__texto">{x.texto}</dd>
                                                            </div>
                                                        ))}
                                                    </dl>
                                                )}
                                            </div>
                                        </section>
                                    );
                                })}
                            </div>
                        );
                    })}
                </div>
            );
        }

        function Landing({ onEntrar, onIr }) {
            /* La portada como un disco: dos lados, con las secciones como
             * pistas numeradas. Lado A son los diagramas, que se dibujan en el
             * mástil; Lado B los documentos, que se montan con ellos. Los
             * textos de cada pista son los mismos de siempre
             * (SECCIONES_LANDING); sólo cambia cómo se presentan. */
            const lados = [
                {
                    id: "diagrama",
                    letra: "A",
                    nombre: "Diagramas",
                    titular: "Primero, el mástil",
                    pie: "Se dibujan en el mástil, se escuchan y se exportan como PNG o SVG."
                },
                {
                    id: "documento",
                    letra: "B",
                    nombre: "Documentos",
                    titular: "Después, el papel",
                    pie: "Se montan con lo que ya has dibujado y salen en una hoja A4."
                }
            ];

            return (
                <div class="flex-1 min-h-0 overflow-y-auto">
                    <div class="w-full mx-auto px-4 py-10 md:py-16" style={{ maxWidth: "1180px" }}>

                        <section class="kp-hero mb-14 md:mb-20">
                            <div>
                                <p class="kp-eyebrow mb-4">Diagramas · Canciones · Ejercicios</p>
                                <h1 class="kp-titulo mb-5">
                                    KHARO<br /><span class="kp-marker">Studio</span>
                                </h1>
                                <p class="k-text-md md:text-lg" style={{ color: 'var(--k-text-muted)', maxWidth: "46ch" }}>
                                    Diagramas de acordes, escalas y arpegios para instrumentos de cuerda,
                                    y las canciones y ejercicios que se montan con ellos. Elige por dónde empezar.
                                </p>
                                {/* 0.19: las dos puertas, una al lado de la otra. */}
                                <div class="kp-entradas">
                                    <button onClick={() => onIr("taller")} class="k-btn k-btn--primary k-btn--touch">
                                        Abrir el Taller
                                    </button>
                                    <button onClick={() => onIr("oido")} class="k-btn k-btn--touch kp-entradas__oido">
                                        Entrenar el oído
                                    </button>
                                </div>
                            </div>
                            <MastilVivo />
                        </section>

                        {/* 0.4: el Taller contado como una página de producto
                            de Apple. Ver CaracteristicasTaller. */}
                        <CaracteristicasTaller onEntrar={onEntrar} onIr={onIr} lados={lados} />

                        <div class="kp-bloque-cabeza">
                            <h2 class="kp-bloque-titulo">Más de Kharo</h2>
                        </div>
                        <div class="grid gap-4 md:grid-cols-2 xl:grid-cols-4 mb-12">
                            {SECCIONES_SITIO.map((sec, n) => (
                                <button key={sec.id} onClick={() => onIr(sec.id)} class={`kp-ficha ${sec.sticker ? "kp-ficha--obra" : ""}`}>
                                    {sec.sticker && <Sticker texto={sec.sticker} tono={n % 2 ? "a" : "b"} />}
                                    <span class="kp-ficha__titulo">{sec.titulo}</span>
                                    <span class="kp-ficha__resumen">{sec.resumen}</span>
                                    <span class="kp-pista__flecha" aria-hidden="true">→</span>
                                </button>
                            ))}
                        </div>

                        <p class="k-text-sm" style={{ color: 'var(--k-text-faint)' }}>
                            Se guarda todo en este navegador. Para llevártelo a otro sitio, exporta a JSON
                            desde Canción o Ejercicios. Para volver aquí, el logo de arriba.
                        </p>
                    </div>
                </div>
            );
        }

        /* --- EL MENÚ DE CLIC DERECHO -----------------------------------------
         *
         * Estaba escrito DOS VECES, palabra por palabra: una para el menú de
         * una flecha del recorrido y otra para el de una tríada. Las dos
         * copias sólo se diferenciaban en la lista de opciones y en cómo
         * adivinaban su propio alto para no salirse de la pantalla —una con un
         * 190 a pelo, la otra con una fórmula—, que es justo lo que un
         * componente puede medir de verdad en vez de estimar.
         *
         * Se mide después de pintar, con la caja real, y sólo se recoloca si
         * hace falta: así el menú nunca queda medio fuera por abajo aunque
         * lleve siete opciones o el navegador use otro tamaño de letra.
         *
         * `orientacion: "horizontal"` pone las opciones en fila. Es para
         * elegir ENTRE ESTADOS —los seis de una casilla de rasgueo—, donde una
         * lista vertical obliga a leer seis renglones para algo que se
         * reconoce de un vistazo por su flecha.
         *
         * REGLA: toda acción que viva aquí tiene que existir también con un
         * clic normal en algún sitio. En un teléfono no hay botón derecho, y un
         * menú contextual es lo único que no se puede descubrir tocando.
         * ------------------------------------------------------------------ */
        /* 0.17: el menú admite listas largas sin hacer uno paralelo:
         *   op.grupo   rótulo de grupo (sale antes de la primera opción del grupo)
         *   op.sub     un dato corto a la derecha
         *   op.activo  la opción elegida (marcada y con aria-checked)
         *   ancho      px del menú (212 por defecto); alto máximo con scroll. */
        function MenuContextual({ x, y, titulo, opciones, orientacion, onCerrar, ancho }) {
            const cajaRef = React.useRef(null);
            const [pos, setPos] = React.useState({ left: x, top: y });

            const horizontal = orientacion === "horizontal";

            React.useLayoutEffect(() => {
                const nodo = cajaRef.current;
                if (!nodo) return;
                const caja = nodo.getBoundingClientRect();
                const margen = 8;
                const left = Math.max(margen, Math.min(x, window.innerWidth - caja.width - margen));
                const top = Math.max(margen, Math.min(y, window.innerHeight - caja.height - margen));
                setPos(prev => (prev.left === left && prev.top === top) ? prev : { left, top });
            }, [x, y, opciones.length, horizontal]);

            return (
                <React.Fragment>
                    <div
                        class="fixed inset-0 z-40"
                        onClick={onCerrar}
                        onContextMenu={(e) => { e.preventDefault(); onCerrar(); }}
                    />
                    <div
                        ref={cajaRef}
                        class="fixed z-50 k-panel p-1 shadow-2xl"
                        style={{
                            left: pos.left + 'px',
                            top: pos.top + 'px',
                            /* Sin ancho declarado, un `fixed` se ajusta al
                               contenido y la opción más larga lo estira media
                               pantalla. En horizontal es al revés: se deja
                               crecer, porque lo que se alinea es una fila. */
                            width: horizontal ? 'auto' : (ancho || 212) + 'px',
                            whiteSpace: horizontal ? 'nowrap' : 'normal',
                            maxHeight: horizontal ? undefined : 'min(70vh, 520px)',
                            overflowY: horizontal ? undefined : 'auto'
                        }}
                    >
                        {titulo && <div class="k-label px-2 pt-1 pb-1.5">{titulo}</div>}
                        <div class={horizontal ? "flex items-center gap-1" : ""}>
                            {opciones.map((op, i) => (
                                <React.Fragment key={op.key || op.label || i}>
                                {op.grupo && (i === 0 || opciones[i - 1].grupo !== op.grupo) && (
                                    <div class="k-label px-2 pt-2 pb-1 k17-menu-grupo" role="presentation">{op.grupo}</div>
                                )}
                                <button
                                    role={op.activo !== undefined ? "menuitemradio" : undefined}
                                    aria-checked={op.activo !== undefined ? !!op.activo : undefined}
                                    onClick={() => { op.hacer(); if (!op.mantener) onCerrar(); }}
                                    title={op.ayuda || op.label}
                                    disabled={op.desactivada}
                                    /* `.k-btn` centra su contenido, que está bien
                                       en una barra y mal en una lista de opciones. */
                                    class={"k-btn k-btn--ghost k-text-sm "
                                        + (horizontal ? "px-2 py-1.5 shrink-0" : "w-full px-2 py-1.5")}
                                    style={horizontal
                                        ? (op.estilo || {})
                                        : Object.assign({ justifyContent: 'flex-start', textAlign: 'left' }, op.estilo || {})}
                                    {...(op.activo ? { "data-activo": "" } : {})}
                                >
                                    {op.sub ? <React.Fragment><span class="k17-menu-op">{op.label}</span><small class="k17-menu-sub">{op.sub}</small></React.Fragment> : op.label}
                                </button>
                                </React.Fragment>
                            ))}
                        </div>
                    </div>
                </React.Fragment>
            );
        }

        /* --- 0.3: EL VOLUMEN ----------------------------------------------------
         * Se abre con clic derecho (o pulsación larga) en «Reproducir». Mismo
         * dibujo y misma forma de colocarse que `MenuContextual`, pero con un
         * deslizador en vez de una lista: el volumen se ajusta oyendo, así que
         * el cambio es inmediato y «Probar» toca sin cerrar el menú. */
        function MenuVolumen({ x, y, onProbar, onCerrar }) {
            const cajaRef = React.useRef(null);
            const deslizRef = React.useRef(null);
            const [pos, setPos] = React.useState({ left: x, top: y });
            const [pct, setPct] = React.useState(Math.round(synthInstance.volumen * 100));
            const antesDeSilenciar = React.useRef(pct || 80);

            React.useLayoutEffect(() => {
                const nodo = cajaRef.current;
                if (!nodo) return;
                const caja = nodo.getBoundingClientRect();
                const margen = 8;
                setPos({
                    left: Math.max(margen, Math.min(x, window.innerWidth - caja.width - margen)),
                    top: Math.max(margen, Math.min(y, window.innerHeight - caja.height - margen))
                });
                if (deslizRef.current) deslizRef.current.focus();
            }, [x, y]);

            React.useEffect(() => {
                const tecla = (e) => { if (e.key === "Escape") onCerrar(); };
                window.addEventListener("keydown", tecla);
                return () => window.removeEventListener("keydown", tecla);
            }, [onCerrar]);

            const poner = (v) => {
                setPct(v);
                synthInstance.setVolumen(v / 100);
            };
            const silenciar = () => {
                if (pct > 0) { antesDeSilenciar.current = pct; poner(0); }
                else poner(antesDeSilenciar.current || 80);
            };

            return (
                <React.Fragment>
                    <div
                        class="fixed inset-0 z-40"
                        onClick={onCerrar}
                        onContextMenu={(e) => { e.preventDefault(); onCerrar(); }}
                    />
                    <div
                        ref={cajaRef}
                        role="dialog"
                        aria-label="Volumen"
                        class="fixed z-50 k-panel shadow-2xl k3-volumen"
                        style={{ left: pos.left + 'px', top: pos.top + 'px' }}
                    >
                        <div class="k3-volumen__cabeza">
                            <span class="k-label">Volumen</span>
                            <span class="k3-volumen__valor">{pct}%</span>
                        </div>
                        <div class="k3-volumen__fila">
                            <button
                                type="button"
                                onClick={silenciar}
                                class="k-btn k-btn--ghost k3-volumen__icono"
                                aria-label={pct > 0 ? "Silenciar" : "Quitar el silencio"}
                                title={pct > 0 ? "Silenciar" : "Quitar el silencio"}
                            >
                                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                                    <path d="M11 5 6 9H3v6h3l5 4V5z" fill="currentColor" />
                                    {pct === 0
                                        ? <path d="m16 9 5 6m0-6-5 6" />
                                        : <React.Fragment>
                                            <path d="M15.5 8.5a5 5 0 0 1 0 7" />
                                            {pct > 50 && <path d="M18.5 5.5a9 9 0 0 1 0 13" />}
                                          </React.Fragment>}
                                </svg>
                            </button>
                            <input
                                ref={deslizRef}
                                type="range"
                                min="0"
                                max="100"
                                step="1"
                                value={pct}
                                onChange={(e) => poner(+e.target.value)}
                                class="k3-volumen__desliz"
                                style={{ '--k3-lleno': pct + '%' }}
                                aria-label="Volumen general"
                                aria-valuetext={`${pct} por ciento`}
                            />
                        </div>
                        <button type="button" onClick={onProbar} class="k-btn k-btn--outline k-text-sm w-full py-1.5">
                            Probar
                        </button>
                    </div>
                </React.Fragment>
            );
        }

        /* --- BORRAR Y CERRAR NO SON LO MISMO ---------------------------------
         *
         * Toda la app usaba una × para las dos cosas, y encima con
         * `k-btn--ghost` en los dos casos: quitar un acorde de la biblioteca
         * —que lo saca también de todos los compases donde estuviera— se veía
         * exactamente igual que cerrar un panel.
         *
         * Ahora borrar es una papelera, que es lo que todo el mundo reconoce, y
         * la × queda sólo para cerrar. Están como componentes y no como clases
         * porque estaban copiados a mano en nueve sitios y cada retoque había
         * que hacerlo nueve veces.
         *
         * Las × que NO son botones se quedan como están: la de una cuerda
         * muteada en el mástil es notación musical, la de una casilla apagada
         * del rasgueo también, y el «×3» de las repeticiones es el signo «por».
         * ------------------------------------------------------------------ */
        function IconoPapelera({ className }) {
            return (
                <svg xmlns="http://www.w3.org/2000/svg" class={className || "h-3.5 w-3.5"}
                     viewBox="0 0 24 24" fill="none" stroke="currentColor"
                     strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <path d="M3 6h18" />
                    <path d="M8 6V4a1 1 0 0 1 1-1h6a1 1 0 0 1 1 1v2" />
                    <path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6" />
                    <path d="M10 11v6" />
                    <path d="M14 11v6" />
                </svg>
            );
        }

        function BotonBorrar({ onClick, onContextMenu, title, label, className, size }) {
            return (
                <button
                    onClick={onClick}
                    onContextMenu={onContextMenu}
                    title={title}
                    aria-label={title}
                    class={"k-btn k-btn--danger " + (label ? "k-text-xs px-2 py-1.5 gap-1 " : "px-1.5 py-1 ") + (className || "")}
                >
                    <IconoPapelera className={size || "h-3.5 w-3.5"} />
                    {label && <span>{label}</span>}
                </button>
            );
        }

        function BotonCerrar({ onClick, title, className, style }) {
            return (
                <button
                    onClick={onClick}
                    title={title || "Cerrar"}
                    aria-label={title || "Cerrar"}
                    class={"k-btn k-btn--ghost k-btn--icon " + (className || "")}
                    style={style}
                >
                    ×
                </button>
            );
        }

        /* ==================================================================
         * COMPONENTES BASE DE LA 0.2
         * ==================================================================
         * Las piezas con las que se arma todo el Taller reorganizado. Existen
         * para que la accesibilidad venga de serie: un grupo de opciones hecho
         * con `Segmentado` ya es un radiogroup que se mueve con las flechas, un
         * `Interruptor` ya es un switch con su estado, un `BotonIcono` no se
         * puede escribir sin nombre. Antes cada grupo estaba hecho a mano y a
         * cada uno le faltaba algo distinto.
         *
         * Estilos en ui.css (clases .k2-*).
         * ================================================================== */

        // Un id estable por instancia, para atar etiquetas y ayudas.
        let __k2Contador = 0;
        function useIdUnico(prefijo) {
            const ref = React.useRef(null);
            if (ref.current === null) ref.current = `${prefijo || "k2"}-${++__k2Contador}`;
            return ref.current;
        }

        /* --- ICONOS -----------------------------------------------------------
         * Un trazo, 24×24, `currentColor`. Sustituyen a los emojis de la barra
         * (♪ 🎸 🎨 🎯 ⬇), que cada sistema pinta a su manera y que un lector de
         * pantalla lee como «nota musical», «guitarra», «paleta»… */
        const ICONOS = {
            tocar: <React.Fragment><path d="M9 18V5l11-2v13" /><circle cx="6" cy="18" r="3" /><circle cx="17" cy="16" r="3" /></React.Fragment>,
            vista: <React.Fragment><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z" /><circle cx="12" cy="12" r="3" /></React.Fragment>,
            instrumento: <React.Fragment><path d="M5 3h4v18H5zM15 3h4v18h-4z" /><path d="M9 8h6M9 16h6" /></React.Fragment>,
            estilo: <React.Fragment><path d="M12 3a9 9 0 1 0 0 18c1 0 1.5-.8 1.5-1.6 0-1.4-1.1-1.6-1.1-2.9 0-1 .8-1.5 1.8-1.5H17a4 4 0 0 0 4-4c0-4.4-4-8-9-8z" /><circle cx="7.5" cy="11" r="1" /><circle cx="10" cy="7" r="1" /><circle cx="14.5" cy="7" r="1" /></React.Fragment>,
            exportar: <React.Fragment><path d="M12 3v12" /><path d="M7 10l5 5 5-5" /><path d="M4 19h16" /></React.Fragment>,
            deshacer: <React.Fragment><path d="M9 14L4 9l5-5" /><path d="M4 9h11a5 5 0 0 1 0 10h-3" /></React.Fragment>,
            rehacer: <React.Fragment><path d="M15 14l5-5-5-5" /><path d="M20 9H9a5 5 0 0 0 0 10h3" /></React.Fragment>,
            mas: <React.Fragment><circle cx="5" cy="12" r="1.3" /><circle cx="12" cy="12" r="1.3" /><circle cx="19" cy="12" r="1.3" /></React.Fragment>,
            reproducir: <path d="M7 4l13 8-13 8z" />,
            parar: <rect x="6" y="6" width="12" height="12" rx="1.5" />,
            repetir: <React.Fragment><path d="M17 2l3 3-3 3" /><path d="M4 11V9a4 4 0 0 1 4-4h12" /><path d="M7 22l-3-3 3-3" /><path d="M20 13v2a4 4 0 0 1-4 4H4" /></React.Fragment>,
            panel: <React.Fragment><rect x="3" y="4" width="18" height="16" rx="2" /><path d="M15 4v16" /></React.Fragment>,
            cerrar: <path d="M6 6l12 12M18 6L6 18" />,
            atras: <path d="M15 18l-6-6 6-6" />,
            adelante: <path d="M9 18l6-6-6-6" />,
            arriba: <path d="M18 15l-6-6-6 6" />,
            abajo: <path d="M6 9l6 6 6-6" />,
            menos: <path d="M5 12h14" />,
            sumar: <path d="M12 5v14M5 12h14" />,
            editar: <React.Fragment><path d="M4 20h4L19 9l-4-4L4 16z" /><path d="M14 6l4 4" /></React.Fragment>,
            abrir: <React.Fragment><path d="M14 4h6v6" /><path d="M20 4l-9 9" /><path d="M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5" /></React.Fragment>,
            teclado: <React.Fragment><rect x="2" y="6" width="20" height="12" rx="2" /><path d="M6 10h.01M10 10h.01M14 10h.01M18 10h.01M7 14h10" /></React.Fragment>,
            triadas: <React.Fragment><circle cx="12" cy="5.5" r="2.6" /><circle cx="5.5" cy="17.5" r="2.6" /><circle cx="18.5" cy="17.5" r="2.6" /><path d="M10.6 7.8l-3.7 7.4M13.4 7.8l3.7 7.4M8.2 17.5h7.6" /></React.Fragment>,
            papelera: <React.Fragment><path d="M4 7h16" /><path d="M10 11v6M14 11v6" /><path d="M6 7l1 13h10l1-13" /><path d="M9 7V4h6v3" /></React.Fragment>,
            guardar: <React.Fragment><path d="M5 3h11l3 3v15H5z" /><path d="M8 3v5h7V3" /><rect x="8" y="13" width="8" height="5" /></React.Fragment>,
            altavoz: <React.Fragment><path d="M4 9v6h4l5 4V5L8 9z" /><path d="M16.5 8.5a5 5 0 0 1 0 7" /></React.Fragment>,
            acordes: <React.Fragment><rect x="5" y="3" width="14" height="18" rx="1.5" /><path d="M5 8h14M5 13h14M10 3v18M14 3v18" /><circle cx="12" cy="10.5" r="1.6" fill="currentColor" stroke="none" /></React.Fragment>,
            escalas: <React.Fragment><circle cx="5" cy="18" r="1.8" /><circle cx="10" cy="14" r="1.8" /><circle cx="15" cy="10" r="1.8" /><circle cx="20" cy="6" r="1.8" /></React.Fragment>,
            arpegios: <path d="M3 19h4v-5h5V9h5V5h4" />,
            cancion: <React.Fragment><path d="M6 3h9l4 4v14H6z" /><path d="M14 3v5h5" /><path d="M9 13h7M9 17h5" /></React.Fragment>,
            ejercicios: <React.Fragment><circle cx="12" cy="12" r="8.5" /><circle cx="12" cy="12" r="4.5" /><circle cx="12" cy="12" r="1.3" fill="currentColor" stroke="none" /></React.Fragment>,
            // 0.3
            ayuda: <React.Fragment><circle cx="12" cy="12" r="9" /><path d="M9.6 9.3a2.5 2.5 0 0 1 4.8.9c0 1.7-2.4 2.2-2.4 3.8" /><circle cx="12" cy="17" r=".9" fill="currentColor" stroke="none" /></React.Fragment>,
            tablatura: <React.Fragment><path d="M3 6h18M3 10h18M3 14h18M3 18h18" /><rect x="6.5" y="8" width="4" height="4" rx="1" fill="currentColor" stroke="none" /><rect x="13.5" y="12" width="4" height="4" rx="1" fill="currentColor" stroke="none" /></React.Fragment>,
            biblioteca: <React.Fragment><path d="M4 4h3v16H4zM9 4h3v16H9z" /><path d="M14.5 5.2l2.9-.8 3.6 15-2.9.8z" /></React.Fragment>,
            imprimir: <React.Fragment><path d="M7 9V3h10v6" /><rect x="3" y="9" width="18" height="8" rx="2" /><path d="M7 14h10v7H7z" /></React.Fragment>,
            fijar: <React.Fragment><path d="M9 3h6l-1 6 4 4H6l4-4z" /><path d="M12 13v8" /></React.Fragment>,
            etiqueta: <React.Fragment><path d="M3 12V4h8l10 10-8 8z" /><circle cx="7.5" cy="8.5" r="1.4" /></React.Fragment>,
            buscar: <React.Fragment><circle cx="11" cy="11" r="6.5" /><path d="M16 16l5 5" /></React.Fragment>,
            pausa: <React.Fragment><rect x="6" y="5" width="4" height="14" rx="1" /><rect x="14" y="5" width="4" height="14" rx="1" /></React.Fragment>,
            metronomo: <React.Fragment><path d="M8 21h8l-1.6-16h-4.8z" /><path d="M12 15l5-8" /><path d="M9 18h6" /></React.Fragment>,
            afinador: <React.Fragment><path d="M8 3v7a4 4 0 0 0 8 0V3" /><path d="M12 14v7" /></React.Fragment>,
            drone: <React.Fragment><path d="M3 11c1.5-4 3-4 4.5 0s3 4 4.5 0 3-4 4.5 0 3 4 4.5 0" /><path d="M3 19h18" /></React.Fragment>,
            banda: <React.Fragment><ellipse cx="12" cy="9" rx="8" ry="3" /><path d="M4 9v7c0 1.7 3.6 3 8 3s8-1.3 8-3V9" /><path d="M8 3l3 5M16 3l-3 5" /></React.Fragment>
        };

        function Icono({ nombre, tam }) {
            return (
                <svg width={tam || 18} height={tam || 18} viewBox="0 0 24 24" fill="none" stroke="currentColor"
                     strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
                    {ICONOS[nombre] || null}
                </svg>
            );
        }

        /* --- BOTÓN DE ICONO -----------------------------------------------------
         * `etiqueta` es OBLIGATORIA: es lo que dice un lector de pantalla y lo
         * que sale al pasar por encima. Si falta, el botón no se pinta y se
         * avisa en consola, para que el olvido salte en la primera prueba. */
        function BotonIcono({ icono, etiqueta, onClick, disabled, activo, variante, className, extra }) {
            if (!etiqueta) {
                console.error("BotonIcono sin etiqueta:", icono);
                return null;
            }
            return (
                <button
                    type="button"
                    onClick={onClick}
                    disabled={disabled}
                    aria-label={etiqueta}
                    title={etiqueta}
                    aria-pressed={activo === undefined ? undefined : !!activo}
                    class={`k2-icono k2-icono--${variante || "suave"} ${activo ? "k2-icono--activo" : ""} ${className || ""}`}
                    {...(extra || {})}
                >
                    <Icono nombre={icono} />
                </button>
            );
        }

        /* --- SEGMENTADO ---------------------------------------------------------
         * Elegir UNA opción entre pocas. Es un radiogroup: Tab entra al grupo
         * (a la opción elegida) y las flechas se mueven dentro, como pide la
         * norma. `opciones`: [{ id, label, ayuda?, desactivada? }]. */
        function Segmentado({ etiqueta, opciones, valor, onCambio, ancho, tam, envolver }) {
            const refs = React.useRef([]);
            const idEtiqueta = useIdUnico("seg");
            const activas = opciones.filter(o => !o.desactivada);
            const mover = (e, i) => {
                const dir = (e.key === "ArrowRight" || e.key === "ArrowDown") ? 1
                          : (e.key === "ArrowLeft" || e.key === "ArrowUp") ? -1 : 0;
                if (!dir) return;
                e.preventDefault();
                let j = i;
                for (let n = 0; n < opciones.length; n++) {
                    j = (j + dir + opciones.length) % opciones.length;
                    if (!opciones[j].desactivada) break;
                }
                onCambio(opciones[j].id);
                const nodo = refs.current[j];
                if (nodo) nodo.focus();
            };
            const elegida = opciones.some(o => o.id === valor) ? valor : (activas[0] && activas[0].id);
            return (
                <div class="k2-campo-seg">
                    {etiqueta && <span id={idEtiqueta} class="k2-etiqueta">{etiqueta}</span>}
                    <div
                        role="radiogroup"
                        aria-labelledby={etiqueta ? idEtiqueta : undefined}
                        class={`k2-seg ${ancho ? "k2-seg--ancho" : ""} ${tam === "sm" ? "k2-seg--sm" : ""} ${envolver ? "k2-seg--envolver" : ""}`}
                    >
                        {opciones.map((o, i) => (
                            <button
                                key={o.id}
                                ref={n => refs.current[i] = n}
                                type="button"
                                role="radio"
                                aria-checked={o.id === elegida}
                                tabIndex={o.id === elegida ? 0 : -1}
                                disabled={o.desactivada}
                                title={o.ayuda}
                                onClick={() => onCambio(o.id)}
                                onKeyDown={(e) => mover(e, i)}
                                class={`k2-seg__op ${o.id === elegida ? "k2-seg__op--activa" : ""}`}
                            >
                                {o.label}
                            </button>
                        ))}
                    </div>
                </div>
            );
        }

        /* --- INTERRUPTOR ----------------------------------------------------------
         * Encender o apagar UNA cosa. Toda la fila es el botón —etiqueta
         * incluida—, así que se acierta con el dedo aunque el carril sea
         * pequeño. `ayuda` va debajo y el lector la asocia por describedby. */
        function Interruptor({ etiqueta, valor, onCambio, ayuda, desactivado }) {
            const idAyuda = useIdUnico("int");
            return (
                <div class="k2-interruptor-fila">
                    <button
                        type="button"
                        role="switch"
                        aria-checked={!!valor}
                        aria-describedby={ayuda ? idAyuda : undefined}
                        disabled={desactivado}
                        onClick={() => onCambio(!valor)}
                        class="k2-interruptor"
                    >
                        <span class="k2-interruptor__texto">{etiqueta}</span>
                        <span class={`k2-interruptor__carril ${valor ? "k2-interruptor__carril--on" : ""}`} aria-hidden="true">
                            <span class="k2-interruptor__bola" />
                        </span>
                    </button>
                    {ayuda && <p id={idAyuda} class="k2-ayuda">{ayuda}</p>}
                </div>
            );
        }

        /* --- CAMPO -----------------------------------------------------------------
         * Una etiqueta visible atada a su control. `hijo` es una función que
         * recibe el id (y el id de la ayuda) para ponérselo al input o select:
         *   <Campo etiqueta="Tónica">{(id) => <select id={id} …/>}</Campo> */
        function Campo({ etiqueta, ayuda, children, enLinea }) {
            const id = useIdUnico("campo");
            const idAyuda = `${id}-ayuda`;
            return (
                <div class={`k2-campo ${enLinea ? "k2-campo--linea" : ""}`}>
                    <label htmlFor={id} class="k2-etiqueta">{etiqueta}</label>
                    {children(id, ayuda ? idAyuda : undefined)}
                    {ayuda && <p id={idAyuda} class="k2-ayuda">{ayuda}</p>}
                </div>
            );
        }

        /* --- SECCIÓN PLEGABLE --------------------------------------------------------
         * Las cajas del inspector. Recuerda si estaba abierta (por `id`) en
         * este navegador: es una comodidad de quien mira, no un dato suyo. */
        function Seccion({ id, titulo, children, abiertaPorDefecto, extra }) {
            const clave = `kharo.v02.seccion.${id}`;
            const [abierta, setAbierta] = React.useState(() => {
                try {
                    const v = localStorage.getItem(clave);
                    if (v === "1") return true;
                    if (v === "0") return false;
                } catch (e) {}
                return abiertaPorDefecto !== false;
            });
            const idCuerpo = useIdUnico("sec");
            const alternar = () => {
                const nuevo = !abierta;
                setAbierta(nuevo);
                try { localStorage.setItem(clave, nuevo ? "1" : "0"); } catch (e) {}
            };
            return (
                <section class="k2-seccion">
                    <div class="k2-seccion__cabeza">
                        <button type="button" class="k2-seccion__boton" aria-expanded={abierta} aria-controls={idCuerpo} onClick={alternar}>
                            <span class={`k2-seccion__flecha ${abierta ? "k2-seccion__flecha--abierta" : ""}`} aria-hidden="true">
                                <Icono nombre="adelante" tam={16} />
                            </span>
                            <span>{titulo}</span>
                        </button>
                        {extra}
                    </div>
                    {abierta && <div id={idCuerpo} class="k2-seccion__cuerpo">{children}</div>}
                </section>
            );
        }

        /* --- MENÚ DE ACCIONES «⋯» --------------------------------------------------------
         * La versión visible del clic derecho. Reutiliza `MenuContextual`
         * —mismo dibujo, mismas opciones—, sólo cambia cómo se abre: con un
         * botón que se ve, con una pulsación larga en `objetivo`, y con el
         * teclado. Al cerrar, el foco vuelve al botón.
         *
         * `crearPulsacionLarga(ref, abrir)` da los manejadores para
         * cualquier elemento que hoy sólo tenga `onContextMenu`. */
        function crearPulsacionLarga(ref, abrir, ms) {
            const cancelar = () => { clearTimeout(ref.current.t); ref.current.t = null; };
            return {
                onPointerDown: (e) => {
                    if (e.pointerType === "mouse") return;
                    cancelar();
                    ref.current.x = e.clientX;
                    ref.current.y = e.clientY;
                    ref.current.t = setTimeout(() => {
                        ref.current.t = null;
                        if (navigator.vibrate) { try { navigator.vibrate(12); } catch (er) {} }
                        tragarClicSiguiente();
                        abrir(ref.current.x, ref.current.y);
                    }, ms || 500);
                },
                onPointerMove: (e) => {
                    if (!ref.current.t) return;
                    if (Math.hypot(e.clientX - ref.current.x, e.clientY - ref.current.y) > 10) cancelar();
                },
                onPointerUp: cancelar,
                onPointerCancel: cancelar
            };
        }

        /* Al soltar el dedo tras una pulsación larga llega un clic, y ese clic
         * haría lo que hace un toque normal (poner o quitar una nota del
         * recorrido). Se lo come una escucha en captura, una sola vez. */
        function tragarClicSiguiente() {
            const comer = (ev) => { ev.stopPropagation(); ev.preventDefault(); quitar(); };
            const quitar = () => window.removeEventListener("click", comer, true);
            window.addEventListener("click", comer, true);
            setTimeout(quitar, 700);
        }

        /* Junta dos juegos de manejadores: si los dos tienen el mismo evento,
         * se llaman los dos. Hace falta en las notas de Libre, que ya tienen
         * los suyos para arrastrar de una a otra. */
        function combinarEventos(a, b) {
            const r = { ...(a || {}) };
            Object.keys(b || {}).forEach(k => {
                if (r[k]) {
                    const x = r[k], y = b[k];
                    r[k] = (e) => { x(e); y(e); };
                } else {
                    r[k] = b[k];
                }
            });
            return r;
        }

        /* --- 0.5: LAS TRES VELOCIDADES ----------------------------------------
         * El tempo deja de ser un deslizador: son tres gestos que se
         * reconocen de oído. En Acordes, «Lento» separa tanto las cuerdas que
         * se oye nota por nota; en Escalas, Arpegios y Libre manda el bpm.
         * `rasgueo` vacío = la separación sale del bpm, como siempre. */
        /* El término italiano y el bpm van juntos: el bpm cae dentro del
         * margen que se le da a cada término en la tabla de tempos habitual
         * (Adagio 55–76, Moderato 86–97, Presto 168–200). */
        const VELOCIDADES = [
            { id: "lento", label: "Lento", termino: "Adagio", ayuda: "nota por nota", bpm: 66, rasgueo: 0.4 },
            { id: "medio", label: "Medio", termino: "Moderato", ayuda: "un rasgueo normal", bpm: 96 },
            { id: "rapido", label: "Rápido", termino: "Presto", ayuda: "rasgueo seco", bpm: 176 }
        ];

        /* --- 0.5: BOTÓN PARTIDO -------------------------------------------------
         * La parte grande hace lo de siempre (guardar); la flecha abre lo
         * demás que responde a «¿y ahora qué hago con esto?»: exportar.
         * `refPrincipal` es para quien necesite anclarse al botón (el globo
         * de «Guardar acorde» sale debajo de él). */
        function BotonPartido({ etiqueta, icono, onClick, refPrincipal, activo, etiquetaMenu, opciones, extraPrincipal }) {
            const [pos, setPos] = React.useState(null);
            const flechaRef = React.useRef(null);
            const abrir = () => {
                const r = flechaRef.current.getBoundingClientRect();
                setPos({ x: r.right - 212, y: r.bottom + 4 });
            };
            const cerrar = () => {
                setPos(null);
                if (flechaRef.current) flechaRef.current.focus();
            };
            return (
                <div class={`k5-partido ${activo ? "k5-partido--activo" : ""}`}>
                    <button ref={refPrincipal} type="button" onClick={onClick} class="k-btn k-btn--primary k-btn--touch k2-boton-texto k5-partido__principal" aria-label={etiqueta} {...(extraPrincipal || {})}>
                        <Icono nombre={icono} />
                        <span class="k2-solo-escritorio">{etiqueta}</span>
                    </button>
                    <button
                        ref={flechaRef}
                        type="button"
                        aria-label={etiquetaMenu}
                        title={etiquetaMenu}
                        aria-haspopup="menu"
                        aria-expanded={!!pos}
                        onClick={() => pos ? cerrar() : abrir()}
                        class="k-btn k-btn--primary k-btn--touch k5-partido__flecha"
                    >
                        <Icono nombre="abajo" tam={16} />
                    </button>
                    {pos && (
                        <MenuContextualAccesible x={pos.x} y={pos.y} titulo={etiquetaMenu} opciones={opciones} onCerrar={cerrar} />
                    )}
                </div>
            );
        }

        function MenuAcciones({ etiqueta, titulo, opciones, variante }) {
            const [pos, setPos] = React.useState(null);
            const botonRef = React.useRef(null);
            const abrir = () => {
                const r = botonRef.current.getBoundingClientRect();
                setPos({ x: r.right - 212, y: r.bottom + 4 });
            };
            const cerrar = () => {
                setPos(null);
                if (botonRef.current) botonRef.current.focus();
            };
            return (
                <React.Fragment>
                    <button
                        ref={botonRef}
                        type="button"
                        aria-label={etiqueta}
                        title={etiqueta}
                        aria-haspopup="menu"
                        aria-expanded={!!pos}
                        onClick={() => pos ? cerrar() : abrir()}
                        class={`k2-icono k2-icono--${variante || "suave"}`}
                    >
                        <Icono nombre="mas" />
                    </button>
                    {pos && (
                        <MenuContextualAccesible x={pos.x} y={pos.y} titulo={titulo} opciones={opciones} onCerrar={cerrar} />
                    )}
                </React.Fragment>
            );
        }

        /* El menú de siempre, con lo que le faltaba para el teclado: rol de
         * menú, foco en la primera opción al abrir, flechas para moverse y Esc
         * para cerrar. Lo usan el «⋯» y los clics derechos de la 0.2. */
        function MenuContextualAccesible({ x, y, titulo, opciones, orientacion, onCerrar, ancho }) {
            const caja = React.useRef(null);
            React.useEffect(() => {
                // 0.17: si hay una opción elegida, el foco empieza en ella.
                const primero = caja.current && (caja.current.querySelector("button[aria-checked=true]") || caja.current.querySelector("button:not([disabled])"));
                if (primero) { primero.focus(); if (primero.scrollIntoView) primero.scrollIntoView({ block: "nearest" }); }
            }, []);
            const teclas = (e) => {
                if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); onCerrar(); return; }
                if (e.key !== "ArrowDown" && e.key !== "ArrowUp" && e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
                e.preventDefault();
                const botones = [...caja.current.querySelectorAll("button:not([disabled])")];
                const i = botones.indexOf(document.activeElement);
                const dir = (e.key === "ArrowDown" || e.key === "ArrowRight") ? 1 : -1;
                const sig = botones[(i + dir + botones.length) % botones.length];
                if (sig) sig.focus();
            };
            return (
                <div ref={caja} onKeyDown={teclas} role="menu" aria-label={titulo || "Acciones"}>
                    <MenuContextual x={x} y={y} titulo={titulo} opciones={opciones} orientacion={orientacion} onCerrar={onCerrar} ancho={ancho} />
                </div>
            );
        }

        /* --- DIÁLOGO -------------------------------------------------------------------
         * Sustituye a los `confirm()` del navegador y aloja Exportar y Atajos.
         * Foco atrapado dentro mientras está abierto, Esc cierra, y al cerrar
         * el foco vuelve a quien lo abrió: sin eso, quien usa teclado acaba al
         * principio de la página. */
        function Dialogo({ titulo, descripcion, children, acciones, onCerrar, ancho }) {
            const caja = React.useRef(null);
            const idTitulo = useIdUnico("dlg");
            const idDesc = `${idTitulo}-desc`;
            const previo = React.useRef(document.activeElement);
            React.useEffect(() => {
                const enfocables = () => [...caja.current.querySelectorAll(
                    'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
                )];
                const primero = enfocables()[0];
                if (primero) primero.focus();
                const teclas = (e) => {
                    if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); onCerrar(); return; }
                    if (e.key !== "Tab") return;
                    const lista = enfocables();
                    if (!lista.length) return;
                    const a = lista[0], z = lista[lista.length - 1];
                    if (e.shiftKey && document.activeElement === a) { e.preventDefault(); z.focus(); }
                    else if (!e.shiftKey && document.activeElement === z) { e.preventDefault(); a.focus(); }
                };
                document.addEventListener("keydown", teclas, true);
                return () => {
                    document.removeEventListener("keydown", teclas, true);
                    const p = previo.current;
                    if (p && p.focus && document.contains(p)) p.focus();
                };
            }, []);
            return (
                <div class="k2-dialogo-fondo" onClick={(e) => { if (e.target === e.currentTarget) onCerrar(); }}>
                    <div
                        ref={caja}
                        role="dialog"
                        aria-modal="true"
                        aria-labelledby={idTitulo}
                        aria-describedby={descripcion ? idDesc : undefined}
                        class="k2-dialogo"
                        style={ancho ? { maxWidth: ancho } : undefined}
                    >
                        <div class="k2-dialogo__cabeza">
                            <h2 id={idTitulo} class="k2-dialogo__titulo">{titulo}</h2>
                            <BotonIcono icono="cerrar" etiqueta="Cerrar" onClick={onCerrar} />
                        </div>
                        {descripcion && <p id={idDesc} class="k2-dialogo__desc">{descripcion}</p>}
                        {children && <div class="k2-dialogo__cuerpo">{children}</div>}
                        {acciones && <div class="k2-dialogo__acciones">{acciones}</div>}
                    </div>
                </div>
            );
        }


        /* --- LAS PESTAÑAS DEL INSPECTOR (0.2) ------------------------------
         * Un tablist de verdad: flechas, Inicio y Fin se mueven entre
         * pestañas, y cada una dice qué panel controla. */
        const PESTANAS_INSPECTOR = [
            { id: "tocar", label: "Qué tocar", icono: "tocar" },
            { id: "vista", label: "Vista", icono: "vista" },
            { id: "instrumento", label: "Instrumento", icono: "instrumento" },
            { id: "estilo", label: "Estilo", icono: "estilo" }
        ];

        function PestanasInspector({ pestanas, activa, onCambio }) {
            const refs = React.useRef([]);
            const mover = (e, i) => {
                let j = null;
                if (e.key === "ArrowRight") j = (i + 1) % pestanas.length;
                else if (e.key === "ArrowLeft") j = (i - 1 + pestanas.length) % pestanas.length;
                else if (e.key === "Home") j = 0;
                else if (e.key === "End") j = pestanas.length - 1;
                if (j === null) return;
                e.preventDefault();
                onCambio(pestanas[j].id);
                if (refs.current[j]) refs.current[j].focus();
            };
            return (
                <div role="tablist" aria-label="Ajustes del diagrama" class="k2-pestanas">
                    {pestanas.map((p, i) => (
                        <button
                            key={p.id}
                            ref={n => refs.current[i] = n}
                            type="button"
                            role="tab"
                            id={`k2-tab-${p.id}`}
                            aria-selected={p.id === activa}
                            aria-controls={`k2-panel-${p.id}`}
                            tabIndex={p.id === activa ? 0 : -1}
                            onClick={() => onCambio(p.id)}
                            onKeyDown={(e) => mover(e, i)}
                            class={`k2-pestana ${p.id === activa ? "k2-pestana--activa" : ""}`}
                        >
                            <Icono nombre={p.icono} tam={16} />
                            <span>{p.label}</span>
                        </button>
                    ))}
                </div>
            );
        }

        /* --- 0.6: LA PEDALERA -------------------------------------------------
         * El panel de ajustes deja de ser pestañas y pasa a ser una pedalera.
         * Cada pieza de aquí es un control de los de siempre con cara de
         * aparato: la perilla es un slider, el selector rotativo es un grupo
         * de opciones, la pantalla es un ◀ valor ▶, el pisador es un botón.
         * Ninguna sabe nada del diagrama: reciben valor y onCambio. */

        // El siguiente (o el anterior) de una lista, dando la vuelta.
        const ciclar = (lista, actual, paso) => {
            const i = lista.indexOf(actual);
            return lista[((i < 0 ? 0 : i) + paso + lista.length) % lista.length];
        };

        /* 0.21 · El título del modo, arriba a la izquierda, como en el Drone:
         * Fjalla en mayúsculas. `flota`: encima de la mesa, sin empujar nada. */
        function TituloModo({ nombre, flota }) {
            return <h2 class={`k21-titulo k21-modo${flota ? " k21-modo--flota" : ""}`}>{nombre}</h2>;
        }

        function Pedal({ id, nombre, sub, led, ancho, ampli, children, pisador, foco }) {
            return (
                <section id={`k6-pedal-${id}`} class={`k6-pedal${ancho ? " k6-pedal--ancho" : ""}${ampli ? " k6-pedal--ampli" : ""}${foco ? " k11-foco" : ""}`} aria-labelledby={`k6-pedal-${id}-nombre`}>
                    <header class="k6-pedal__cabeza">
                        <div>
                            <h3 id={`k6-pedal-${id}-nombre`} class="k6-pedal__nombre">{nombre}</h3>
                            {sub && <p class="k6-pedal__sub">{sub}</p>}
                        </div>
                        {led !== undefined && <span class={`k6-led${led ? " k6-led--on" : ""}`} aria-hidden="true" />}
                    </header>
                    <div class="k6-pedal__panel">{children}</div>
                    {pisador}
                </section>
            );
        }

        /* 0.9 · La perilla de la tónica: las doce notas en círculo, como los
         * números de un reloj. Se gira arrastrando en vertical, con la rueda o
         * con las flechas, o se toca la nota. */
        function PerillaTonica({ etiqueta, valor, nombres, onCambio }) {
            const ref = React.useRef(null);
            const arrastre = React.useRef(null);
            const vivo = React.useRef({ valor, onCambio });
            vivo.current = { valor, onCambio };
            const fijar = (v) => { const n = ((Math.round(v) % 12) + 12) % 12; if (n !== vivo.current.valor) vivo.current.onCambio(n); };
            React.useEffect(() => {
                const el = ref.current;
                if (!el) return;
                const alRodar = (e) => { e.preventDefault(); fijar(vivo.current.valor + (e.deltaY < 0 ? 1 : -1)); };
                el.addEventListener("wheel", alRodar, { passive: false });
                return () => el.removeEventListener("wheel", alRodar);
            }, []);
            return (
                <div class="k9-tonica">
                    <div class="k9-tonica__esfera">
                        {nombres.map((n, i) => {
                            const a = (i * 30 - 90) * Math.PI / 180;
                            return (
                                <button
                                    key={i}
                                    type="button"
                                    tabIndex={-1}
                                    class={`k9-tonica__nota${i === valor ? " k9-tonica__nota--on" : ""}`}
                                    style={{ left: `${50 + 42 * Math.cos(a)}%`, top: `${50 + 42 * Math.sin(a)}%` }}
                                    onClick={() => onCambio(i)}
                                    aria-hidden="true"
                                >
                                    {n}
                                </button>
                            );
                        })}
                        <div
                            ref={ref}
                            role="slider"
                            tabIndex={0}
                            aria-label={etiqueta}
                            aria-valuemin={0}
                            aria-valuemax={11}
                            aria-valuenow={valor}
                            aria-valuetext={nombres[valor]}
                            class="k6-perilla__boton k9-tonica__boton"
                            style={{ "--k6-giro": `${valor * 30}deg` }}
                            onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); arrastre.current = { y: e.clientY, v: valor }; }}
                            onPointerMove={(e) => { if (arrastre.current) fijar(arrastre.current.v + (arrastre.current.y - e.clientY) / 14); }}
                            onPointerUp={() => { arrastre.current = null; }}
                            onPointerCancel={() => { arrastre.current = null; }}
                            onKeyDown={(e) => {
                                const d = { ArrowUp: 1, ArrowRight: 1, ArrowDown: -1, ArrowLeft: -1 }[e.key];
                                if (d) { e.preventDefault(); fijar(valor + d); }
                            }}
                        />
                    </div>
                    <span class="k6-rotulo">{etiqueta}</span>
                </div>
            );
        }

        /* La perilla continua. Se gira arrastrando en vertical (como en
         * cualquier plugin de audio), con la rueda o con las flechas. 270°
         * de recorrido, de las siete a las cinco. */
        function Perilla({ etiqueta, valor, min, max, paso, formato, onCambio, sinValor }) {
            const ref = React.useRef(null);
            const arrastre = React.useRef(null);
            const vivo = React.useRef({ valor, onCambio });
            vivo.current = { valor, onCambio };
            const fijar = (v) => {
                const n = parseFloat((Math.round(Math.min(max, Math.max(min, v)) / paso) * paso).toFixed(4));
                if (n !== vivo.current.valor) vivo.current.onCambio(n);
            };
            // La rueda va a mano: React la registra pasiva y no deja frenar el scroll.
            React.useEffect(() => {
                const el = ref.current;
                if (!el) return;
                const alRodar = (e) => { e.preventDefault(); fijar(vivo.current.valor + (e.deltaY < 0 ? paso : -paso)); };
                el.addEventListener("wheel", alRodar, { passive: false });
                return () => el.removeEventListener("wheel", alRodar);
            }, [min, max, paso]);
            const texto = formato ? formato(valor) : String(valor);
            const giro = -135 + ((valor - min) / (max - min)) * 270;
            return (
                <div class="k6-perilla">
                    <div
                        ref={ref}
                        role="slider"
                        tabIndex={0}
                        aria-label={etiqueta}
                        aria-valuemin={min}
                        aria-valuemax={max}
                        aria-valuenow={valor}
                        aria-valuetext={texto}
                        class="k6-perilla__boton"
                        style={{ "--k6-giro": `${giro}deg` }}
                        onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); arrastre.current = { y: e.clientY, v: valor }; }}
                        onPointerMove={(e) => { if (arrastre.current) fijar(arrastre.current.v + ((arrastre.current.y - e.clientY) / 140) * (max - min)); }}
                        onPointerUp={() => { arrastre.current = null; }}
                        onPointerCancel={() => { arrastre.current = null; }}
                        onKeyDown={(e) => {
                            const d = { ArrowUp: paso, ArrowRight: paso, ArrowDown: -paso, ArrowLeft: -paso }[e.key];
                            if (d) { e.preventDefault(); fijar(valor + d); }
                            else if (e.key === "Home") { e.preventDefault(); fijar(min); }
                            else if (e.key === "End") { e.preventDefault(); fijar(max); }
                        }}
                    />
                    {!sinValor && <span class="k6-perilla__valor">{texto}</span>}
                    <span class="k6-rotulo" title={sinValor ? texto : undefined}>{etiqueta}</span>
                </div>
            );
        }

        /* El selector rotativo: una perilla con sus posiciones escritas
         * alrededor, como el de las pastillas de una guitarra. Se toca la
         * palabra o la perilla (que avanza una posición). */
        function SelectorRotativo({ etiqueta, opciones, valor, onCambio, sinRotulo }) {
            const n = opciones.length;
            const abanico = n <= 2 ? 90 : n === 3 ? 120 : 180;
            const angulo = (i) => (n === 1 ? 0 : -abanico / 2 + (abanico / (n - 1)) * i);
            const actual = Math.max(0, opciones.findIndex(o => o.id === valor));
            const refs = React.useRef([]);
            const mover = (e, i) => {
                const d = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
                if (!d) return;
                e.preventDefault();
                const j = (i + d + n) % n;
                onCambio(opciones[j].id);
                refs.current[j] && refs.current[j].focus();
            };
            return (
                <div class="k6-selector">
                    <div class="k6-selector__dial" role="radiogroup" aria-label={etiqueta}>
                        {opciones.map((o, i) => {
                            const a = angulo(i) * Math.PI / 180;
                            return (
                                <button
                                    key={o.id}
                                    ref={(el) => { refs.current[i] = el; }}
                                    type="button"
                                    role="radio"
                                    aria-checked={i === actual}
                                    tabIndex={i === actual ? 0 : -1}
                                    title={o.ayuda}
                                    class={`k6-selector__pos${i === actual ? " k6-selector__pos--on" : ""}`}
                                    style={{ left: `calc(50% + ${Math.sin(a) * 50}px)`, top: `calc(62% - ${Math.cos(a) * 44}px)` }}
                                    onClick={() => onCambio(o.id)}
                                    onKeyDown={(e) => mover(e, i)}
                                >
                                    {o.label}
                                </button>
                            );
                        })}
                        <span
                            class="k6-selector__perilla"
                            style={{ "--k6-giro": `${angulo(actual)}deg` }}
                            aria-hidden="true"
                            onClick={() => onCambio(opciones[(actual + 1) % n].id)}
                        />
                    </div>
                    {!sinRotulo && <span class="k6-rotulo">{etiqueta}</span>}
                </div>
            );
        }

        /* La pantalla de un pedal: ◀ valor ▶. */
        /* `rotuloAlPasar`: el rótulo no se ve; sale como globo al dejar el
         * ratón un segundo encima (0.9, para quitar texto de los pedales).
         * `onMenu`: el clic derecho sobre la pantalla abre una lista. */
        function Pantalla({ etiqueta, valor, titulo, onAnterior, onSiguiente, children, rotuloAlPasar, onMenu }) {
            return (
                <div
                    class={`k6-pantalla-bloque${rotuloAlPasar ? " k9-rotulo-al-pasar" : ""}`}
                    onContextMenu={onMenu ? (e) => { e.preventDefault(); onMenu(e.currentTarget.querySelector(".k6-pantalla").getBoundingClientRect()); } : undefined}
                >
                    <div class="k6-pantalla" role="group" aria-label={etiqueta}>
                        {onAnterior && <button type="button" class="k6-pantalla__flecha" aria-label={`${etiqueta}: anterior`} onClick={onAnterior}>◀</button>}
                        <span class="k6-pantalla__valor" title={titulo || (typeof valor === "string" ? valor : undefined)} aria-live="polite">{children || valor}</span>
                        {onSiguiente && <button type="button" class="k6-pantalla__flecha" aria-label={`${etiqueta}: siguiente`} onClick={onSiguiente}>▶</button>}
                    </div>
                    <span class={rotuloAlPasar ? "k9-globo" : "k6-rotulo"} aria-hidden={rotuloAlPasar ? "true" : undefined}>{etiqueta}</span>
                </div>
            );
        }

        /* 0.9 · El conmutador: dos posiciones escritas, una pastilla lima que
         * se desliza hasta la elegida. Horizontal (L · R) o vertical (arriba ·
         * abajo). Sustituye a la palanca donde las dos opciones se entienden
         * solas. `etiqueta` es el nombre accesible; con `rotulo` también se
         * escribe debajo. Las flechas pasan de una a otra. */
        function Conmutador({ etiqueta, rotulo, valor, onCambio, opciones, vertical }) {
            const i = Math.max(0, opciones.findIndex(o => o.id === valor));
            const refs = React.useRef([]);
            const mover = (e, k) => {
                const d = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
                if (!d) return;
                e.preventDefault();
                const j = (k + d + opciones.length) % opciones.length;
                onCambio(opciones[j].id);
                refs.current[j] && refs.current[j].focus();
            };
            return (
                <div class="k9-conmuta-bloque">
                    <div class={`k9-conmuta${vertical ? " k9-conmuta--vertical" : ""}`} role="radiogroup" aria-label={etiqueta}>
                        <span class="k9-conmuta__pastilla" style={{ transform: vertical ? `translateY(${i * 100}%)` : `translateX(${i * 100}%)` }} aria-hidden="true" />
                        {opciones.map((o, k) => (
                            <button
                                key={o.id}
                                ref={(el) => { refs.current[k] = el; }}
                                type="button"
                                role="radio"
                                aria-checked={k === i}
                                tabIndex={k === i ? 0 : -1}
                                title={o.ayuda || o.label}
                                class={`k9-conmuta__op${k === i ? " k9-conmuta__op--on" : ""}`}
                                onClick={() => onCambio(o.id)}
                                onKeyDown={(e) => mover(e, k)}
                            >
                                {o.label}
                            </button>
                        ))}
                    </div>
                    {rotulo && <span class="k6-rotulo">{rotulo}</span>}
                </div>
            );
        }

        /* 0.9 · Un botón redondo de pedal, con su nombre debajo, como las
         * perillas. Es lo que usa el Ampli para Guardar, Vaciar y Fábrica: los
         * iconos sueltos de antes eran casi blancos sobre el crema del pedal y
         * no se veían. */
        function BotonPedal({ icono, rotulo, ayuda, onClick, desactivado }) {
            return (
                <div class="k9-bpedal-bloque">
                    <button type="button" class="k9-bpedal" aria-label={ayuda || rotulo} title={ayuda || rotulo} disabled={desactivado} onClick={onClick}>
                        <Icono nombre={icono} tam={18} />
                    </button>
                    <span class="k6-rotulo">{rotulo}</span>
                </div>
            );
        }

        /* La palanca: un interruptor de dos posiciones. Con `opciones` cada
         * posición tiene nombre (Izquierda · Derecha); sin ellas es sí / no. */
        function Palanca({ etiqueta, valor, onCambio, opciones }) {
            if (opciones) {
                const arriba = valor === opciones[1].id;
                const actual = arriba ? opciones[1] : opciones[0];
                const otra = arriba ? opciones[0] : opciones[1];
                return (
                    <button type="button" class="k6-palanca" aria-label={`${etiqueta}: ${actual.label}. Cambiar a ${otra.label}`} onClick={() => onCambio(otra.id)}>
                        <span class={`k6-palanca__brazo${arriba ? " k6-palanca__brazo--arriba" : ""}`} aria-hidden="true" />
                        <span class="k6-rotulo">{etiqueta}</span>
                        <span class="k6-palanca__valor">{actual.label}</span>
                    </button>
                );
            }
            return (
                <button type="button" role="switch" aria-checked={!!valor} class="k6-palanca" onClick={() => onCambio(!valor)}>
                    <span class={`k6-palanca__brazo${valor ? " k6-palanca__brazo--arriba k6-palanca__brazo--on" : ""}`} aria-hidden="true" />
                    <span class="k6-rotulo">{etiqueta}</span>
                </button>
            );
        }

        /* Un color como perilla: la muestra redonda abre el selector del
         * sistema. El input va encima, transparente, para que sea él quien
         * recibe el foco y el clic. */
        function PerillaColor({ etiqueta, valor, onCambio }) {
            return (
                <label class="k6-color">
                    <span class="k6-color__muestra" style={{ background: valor }}>
                        <input type="color" value={valor} onChange={(e) => onCambio(e.target.value)} aria-label={etiqueta} />
                    </span>
                    <span class="k6-rotulo">{etiqueta}</span>
                </label>
            );
        }

        /* Una banda del EQ: una columna del color de su grado. */
        function BandaEQ({ grado, nombre, valor, onCambio }) {
            return (
                <label class="k6-banda" title={nombre}>
                    <span class="k6-banda__barra" style={{ background: valor }}>
                        <input type="color" value={valor} onChange={(e) => onCambio(e.target.value)} aria-label={`Color de ${nombre}`} />
                    </span>
                    <span class="k6-banda__grado" aria-hidden="true">{grado}</span>
                </label>
            );
        }

        /* El pisador: el botón grande de abajo. Con `activo` es un
         * interruptor (aria-pressed); sin él, una acción. */
        function Pisador({ etiqueta, activo, onPisar, desactivado, ayuda }) {
            return (
                <button
                    type="button"
                    class={`k6-pisador${activo ? " k6-pisador--on" : ""}`}
                    aria-pressed={activo === undefined ? undefined : !!activo}
                    disabled={desactivado}
                    title={ayuda}
                    onClick={onPisar}
                >
                    <span class="k6-pisador__boton" aria-hidden="true" />
                    {etiqueta}
                </button>
            );
        }

        /* Un color con su etiqueta y su código, para el panel de Estilo. */
        function CampoColor({ etiqueta, valor, onCambio }) {
            return (
                <Campo etiqueta={etiqueta}>
                    {(id) => (
                        <div class="k2-color">
                            <input id={id} type="color" value={valor} onChange={(e) => onCambio(e.target.value)} />
                            <span class="k2-color__hex">{String(valor).toUpperCase()}</span>
                        </div>
                    )}
                </Campo>
            );
        }


        /* --- EL MENÚ PRINCIPAL -------------------------------------------------
         * 0.24: icono y nombre siempre a la vista, y un bloque del color de la
         * sección que viaja hasta la que abres (barra.css). Es el único menú
         * vertical: los de dentro van en fila. Desde 768 px; en el teléfono,
         * `BarraMovilTaller`. */
        const RAIL_TALLER = [
            [
                { id: "chord", label: "Acordes", icono: "acordes", color: "var(--seccion-acordes)" },
                { id: "scale", label: "Escalas", icono: "escalas", color: "var(--seccion-escalas)" },
                { id: "arpeggio", label: "Arpegios", icono: "arpegios", color: "var(--seccion-arpegios)" },
                // 0.14: los drops de los acordes, a lo largo del mástil.
                { id: "drops", label: "Drops", icono: "drops", color: "var(--seccion-drops)" },
                { id: "free", label: "Libre", icono: "libre", color: "var(--seccion-libre)" }
            ],
            [
                ...(CANCION_VISIBLE ? [{ id: "song", label: "Canción", icono: "cancion", color: "var(--seccion-cancion)" }] : []),
                { id: "exercise", label: "Ejercicios", icono: "ejercicios", color: "var(--seccion-ejercicios)" }
            ]
        ];
        const RAIL_BIBLIOTECA = { id: "biblioteca", label: "Biblioteca", icono: "biblioteca", color: "var(--seccion-biblioteca)" };
        const RAIL_METRONOMO = { id: "metronomo", label: "Metrónomo", icono: "metronomo", color: "var(--seccion-metronomo)" };
        // 0.13: el drone, encima del metrónomo.
        const RAIL_DRONE = { id: "drone", label: "Drone", icono: "drone", color: "var(--seccion-drone)" };
        // 0.24: el Afinador, en el sitio y con el naranja que eran de Escucha.
        const RAIL_AFINADOR = { id: "afinador", label: "Afinador", icono: "afinador", color: "var(--seccion-escucha)" };
        // 0.16: la banda, entre el Afinador y el drone. Frambuesa.
        const RAIL_BANDA = { id: "banda", label: "Banda", icono: "banda", color: "var(--seccion-banda)" };

        // Los iconos propios de la barra (los del prototipo aprobado).
        const ICONOS_RAIL = {
            acordes: <React.Fragment><rect x="4" y="3" width="16" height="18" rx="1" /><path d="M4 8h16M4 13h16M9.3 3v18M14.6 3v18" /><circle cx="9.3" cy="10.5" r="1.6" fill="currentColor" /><circle cx="14.6" cy="15.5" r="1.6" fill="currentColor" /></React.Fragment>,
            escalas: <path d="M3 20h5v-5h5v-5h5V5h3" />,
            drops: <React.Fragment><circle cx="6" cy="6" r="2" /><circle cx="12" cy="10" r="2" /><circle cx="18" cy="6" r="2" /><circle cx="12" cy="19" r="2" fill="currentColor" /><path d="M12 12v4" /><path d="M10 15l2 2 2-2" /></React.Fragment>,
            arpegios: <React.Fragment><circle cx="5" cy="18" r="2" /><circle cx="12" cy="12" r="2" /><circle cx="19" cy="6" r="2" /><path d="M6.5 16.5l4-3M13.5 10.5l4-3" /></React.Fragment>,
            libre: <React.Fragment><path d="M4 20l1-4L16 5l3 3L8 19z" /><path d="M14 7l3 3" /></React.Fragment>,
            cancion: <React.Fragment><path d="M9 18V5l11-2v13" /><circle cx="6" cy="18" r="3" /><circle cx="17" cy="16" r="3" /></React.Fragment>,
            // 0.10: Ejercicios era un metrónomo; ahora el metrónomo es él mismo.
            ejercicios: <React.Fragment><circle cx="12" cy="12" r="8.5" /><circle cx="12" cy="12" r="4.5" /><circle cx="12" cy="12" r="1.3" fill="currentColor" stroke="none" /></React.Fragment>,
            metronomo: <React.Fragment><path d="M8 21h8l-1.6-16h-4.8z" /><path d="M12 15l5-8" /><path d="M9 18h6" /></React.Fragment>,
            drone: <React.Fragment><path d="M3 11c1.5-4 3-4 4.5 0s3 4 4.5 0 3-4 4.5 0 3 4 4.5 0" /><path d="M3 19h18" /></React.Fragment>,
            afinador: <React.Fragment><path d="M8 3v7a4 4 0 0 0 8 0V3" /><path d="M12 14v7" /></React.Fragment>,
            banda: <React.Fragment><ellipse cx="12" cy="9" rx="8" ry="3" /><path d="M4 9v7c0 1.7 3.6 3 8 3s8-1.3 8-3V9" /><path d="M8 3l3 5M16 3l-3 5" /></React.Fragment>,
            biblioteca: <React.Fragment><path d="M4 4h4v16H4zM10 4h4v16h-4z" /><path d="M16 5l3.8-1 3 15.5-3.8 1z" /></React.Fragment>
        };

        /* `latido`: el número de pulso del metrónomo mientras suena (null si
         * está parado). Su botón late con él, para saber que sigue sonando
         * desde cualquier sección. */
        function RailTaller({ activo, onSelect, latido, drone, banda }) {
            // El bloque de color viaja hasta la sección abierta.
            const nav = useRef(null), marca = useRef(null);
            const colorActivo = ([...RAIL_TALLER.flat(), RAIL_AFINADOR, RAIL_BANDA, RAIL_DRONE, RAIL_METRONOMO, RAIL_BIBLIOTECA].find(x => x.id === activo) || {}).color;
            React.useLayoutEffect(() => {
                const colocar = () => {
                    const on = nav.current.querySelector('[aria-current="page"]'), m = marca.current;
                    m.style.opacity = on ? 1 : 0;
                    if (on) { m.style.top = on.offsetTop + "px"; m.style.height = on.offsetHeight + "px"; }
                };
                colocar();
                const ro = new ResizeObserver(colocar);
                ro.observe(nav.current);
                return () => ro.disconnect();
            }, [activo]);
            let orden = 0;
            const boton = (it, extra) => (
                <button
                    key={it.id}
                    type="button"
                    onClick={() => onSelect(it.id)}
                    aria-label={it.label}
                    aria-current={activo === it.id ? "page" : undefined}
                    class={`k7-barra__boton ${activo === it.id ? "k7-barra__boton--activo" : ""} ${extra || ""}`}
                    style={{ "--k7-color": it.color, "--k": orden++ }}
                >
                    <svg data-ico={it.icono} width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6"
                         strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
                        {ICONOS_RAIL[it.icono]}
                    </svg>
                    <span class="k7-barra__nombre" aria-hidden="true">{it.label}</span>
                </button>
            );
            return (
                <nav ref={nav} class="k2-rail k7-barra" aria-label="Secciones del Taller">
                    <i ref={marca} class="k7-barra__marca" style={{ "--k7-color": colorActivo }} aria-hidden="true" />
                    {RAIL_TALLER.map((grupo, i) => (
                        <React.Fragment key={i}>
                            {i > 0 && <span class="k7-barra__raya" aria-hidden="true" />}
                            <div class="k7-barra__grupo" role="group" aria-label={i === 0 ? "Diagramas" : "Documentos"}>
                                {grupo.map(it => boton(it))}
                            </div>
                        </React.Fragment>
                    ))}
                    <div class="k7-barra__pie">
                        {boton(RAIL_AFINADOR)}
                        {boton(RAIL_BANDA, banda ? "k16-toca" : "")}
                        {boton(RAIL_DRONE, drone ? "k13-respira" : "")}
                        {boton(RAIL_METRONOMO, latido === null || latido === undefined ? "" : `k10-late k10-late--${latido % 2 ? "a" : "b"}`)}
                        {BIBLIOTECA_VISIBLE && boton(RAIL_BIBLIOTECA)}
                    </div>
                </nav>
            );
        }

        /* --- 0.11 · LA BARRA DE ABAJO DEL TELÉFONO ----------------------------
         * Las siete secciones con los iconos de la barra de escritorio, en una
         * sola franja abajo, con el nombre chiquito debajo. Sustituye a las
         * pestañas de texto de la cabecera (dos filas) y al dock de pedales:
         * la pedalera se abre desde su botón de arriba. Metrónomo y
         * Biblioteca siguen en la cabecera. */
        function BarraMovilTaller({ activo, onSelect }) {
            return (
                <nav class="k12-barra-movil md:hidden" aria-label="Secciones del Taller">
                    {RAIL_TALLER.flat().map(it => (
                        <button
                            key={it.id}
                            type="button"
                            onClick={() => onSelect(it.id)}
                            aria-current={activo === it.id ? "page" : undefined}
                            class={`k12-barra-movil__boton${activo === it.id ? " k12-barra-movil__boton--activo" : ""}`}
                            style={{ "--k7-color": it.color }}
                        >
                            <span class="k12-barra-movil__icono">
                                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6"
                                     strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
                                    {ICONOS_RAIL[it.icono]}
                                </svg>
                            </span>
                            <span class="k12-barra-movil__nombre">{it.label}</span>
                        </button>
                    ))}
                </nav>
            );
        }

        /* --- LA PANTALLA DE CARGA DEL TALLER (0.2) ----------------------------
         * Un segundo entre el sitio y la app, para que el salto de la portada
         * al mástil no sea de golpe. Seis cuerdas que se afinan; con
         * movimiento reducido, sólo el texto. */
        function CargaTaller({ texto }) {
            return (
                <div class="k2-carga" role="status" aria-live="polite">
                    <div class="k2-carga__mastil" aria-hidden="true">
                        {[0, 1, 2, 3, 4, 5].map(i => (
                            <span key={i} class="k2-carga__cuerda" style={{ animationDelay: `${i * 80}ms`, height: `${1 + (5 - i) * 0.5}px` }} />
                        ))}
                    </div>
                    <p class="k2-carga__texto">{texto || "Afinando el Taller…"}</p>
                </div>
            );
        }

        /* --- 0.3: UNA TIRA QUE SE DESLIZA, Y SE NOTA -------------------------
         * La fila de acordes de Canción escondía la barra de desplazamiento y
         * no tenía ancho propio, así que los acordes que no cabían no se podían
         * ver. Ahora: barra fina visible, flechas ‹ › cuando hay más a un lado,
         * la rueda del ratón desliza en horizontal y el teclado también vale. */
        function TiraDeslizable({ etiqueta, children }) {
            const caja = React.useRef(null);
            const [lados, setLados] = React.useState({ izq: false, der: false });
            const medir = React.useCallback(() => {
                const c = caja.current;
                if (!c) return;
                setLados({ izq: c.scrollLeft > 4, der: c.scrollLeft + c.clientWidth < c.scrollWidth - 4 });
            }, []);
            React.useEffect(() => {
                medir();
                const c = caja.current;
                const ro = window.ResizeObserver ? new ResizeObserver(medir) : null;
                if (ro && c) { ro.observe(c); Array.from(c.children).forEach(h => ro.observe(h)); }
                window.addEventListener("resize", medir);
                return () => { if (ro) ro.disconnect(); window.removeEventListener("resize", medir); };
            });
            const mover = (dir) => {
                const c = caja.current;
                if (c) c.scrollBy({ left: dir * c.clientWidth * 0.8, behavior: "smooth" });
            };
            const rueda = (e) => {
                const c = caja.current;
                if (!c || Math.abs(e.deltaY) <= Math.abs(e.deltaX)) return;
                if (c.scrollWidth <= c.clientWidth) return;
                c.scrollLeft += e.deltaY;
                e.preventDefault();
            };
            React.useEffect(() => {
                const c = caja.current;
                if (!c) return;
                c.addEventListener("wheel", rueda, { passive: false });
                return () => c.removeEventListener("wheel", rueda);
            }, []);
            return (
                <div class="k3-tira">
                    {lados.izq && <button type="button" class="k3-tira__flecha k3-tira__flecha--izq" aria-label="Ver los anteriores" onClick={() => mover(-1)}><Icono nombre="atras" /></button>}
                    <div ref={caja} class="k3-tira__caja" onScroll={medir} tabIndex={0} role="region" aria-label={etiqueta}>
                        {children}
                    </div>
                    {lados.der && <button type="button" class="k3-tira__flecha k3-tira__flecha--der" aria-label="Ver los siguientes" onClick={() => mover(1)}><Icono nombre="adelante" /></button>}
                </div>
            );
        }

        /* --- 0.3: LO QUE ESTÁ SONANDO ------------------------------------------
         * Una ventanita en la esquina inferior izquierda que dice qué suena
         * (el rasgueo que escuchabas, la canción, el ejercicio, la tablatura)
         * con Pausa y Parar. Antes el rasgueo del editor seguía sonando después
         * de cerrar el diálogo y no había forma de saber qué era ni de callarlo. */
        /* 0.13: una tarjeta por cada cosa que suena, cada una con su pausa y
         * su stop (antes era una sola con «Pausar» y «Parar todo», y con el
         * drone y el metrónomo a la vez no se sabía qué se paraba). Cada
         * elemento: { id, nombre, texto, color, pausado, onPausa, onParar }. */
        function Reproduciendo({ sonando }) {
            if (!sonando.length) return null;
            return (
                <div class="k13-sonando-pila" role="region" aria-label="Lo que está sonando">
                    {sonando.map(x => (
                        <div key={x.id} class="k3-sonando">
                            <span class={`k3-sonando__ondas ${x.pausado ? "k3-sonando__ondas--quietas" : ""}`} style={x.color ? { "--k13-onda": x.color } : undefined} aria-hidden="true"><i></i><i></i><i></i></span>
                            <div class="k3-sonando__texto" aria-live="polite">
                                <strong>{x.pausado ? "En pausa" : "Sonando"}</strong>
                                <span>{x.texto}</span>
                            </div>
                            <BotonIcono icono={x.pausado ? "reproducir" : "pausa"} etiqueta={`${x.pausado ? "Seguir" : "Pausar"}: ${x.nombre}`} onClick={x.onPausa} variante="borde" />
                            <BotonIcono icono="parar" etiqueta={`Parar: ${x.nombre}`} onClick={x.onParar} variante="borde" />
                        </div>
                    ))}
                </div>
            );
        }

        /* --- ¿ADÓNDE VA? (0.2) ---------------------------------------------------
         * Un diálogo para mandar algo a su sitio: un acorde a la biblioteca o a
         * una sección de una canción, un paso a un ejercicio. Antes cada cosa
         * se mandaba de una forma (un botón que guardaba sin preguntar, un menú
         * con todas las secciones de todas las canciones en fila, un atajo que
         * te sacaba del mástil sin avisar). Ahora es siempre lo mismo: nombre,
         * destino y si quieres ir allí después.
         *
         * Los destinos son radios nativos: el teclado y los lectores de
         * pantalla ya saben moverse por ellos sin que haya que enseñarles. */
        function DialogoMandar({ titulo, descripcion, etiquetaNombre, nombre, onNombre, grupos, valor, onValor, ir, onIr, textoIr, textoAccion, onAceptar, onCerrar }) {
            return (
                <Dialogo
                    titulo={titulo}
                    descripcion={descripcion}
                    ancho="520px"
                    onCerrar={onCerrar}
                    acciones={
                        <React.Fragment>
                            <button type="button" onClick={onCerrar} class="k-btn k-btn--outline k-btn--touch px-4 py-2.5 k-text-sm">Cancelar</button>
                            <button type="button" onClick={onAceptar} class="k-btn k-btn--primary k-btn--touch px-4 py-2.5 k-text-sm">{textoAccion}</button>
                        </React.Fragment>
                    }
                >
                    {etiquetaNombre && (
                        <Campo etiqueta={etiquetaNombre}>
                            {(id) => (
                                <input id={id} type="text" value={nombre} onChange={(e) => onNombre(e.target.value)}
                                    onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); onAceptar(); } }} />
                            )}
                        </Campo>
                    )}
                    <fieldset class="k2-destinos">
                        <legend class="k2-etiqueta">¿Adónde va?</legend>
                        {grupos.map(g => (
                            <div key={g.id} class="k2-destinos__grupo">
                                {g.titulo && <p class="k2-destinos__titulo">{g.titulo}</p>}
                                {g.opciones.map(o => (
                                    <label key={o.id} class={`k2-destino ${valor === o.id ? "k2-destino--elegido" : ""}`}>
                                        <input type="radio" name="k2-destino" value={o.id} checked={valor === o.id} onChange={() => onValor(o.id)} />
                                        <span class="k2-destino__texto">
                                            <span>{o.label}</span>
                                            {o.detalle && <small>{o.detalle}</small>}
                                        </span>
                                    </label>
                                ))}
                            </div>
                        ))}
                    </fieldset>
                    {onIr && (
                        <div class="k2-bloque">
                            <Interruptor etiqueta={textoIr} valor={ir} onCambio={onIr} />
                        </div>
                    )}
                </Dialogo>
            );
        }

        /* --- GUARDAR ACORDE (0.2, tercera vuelta) ----------------------------
         * Un panel pegado al botón, no un diálogo en medio de la pantalla. Lo
         * de casi siempre es guardar en la biblioteca, así que eso es un solo
         * botón y Enter desde el nombre ya lo hace. Meterlo además en una
         * canción es opcional y va debajo: UNA canción (la abierta) y sus
         * secciones como fichas, en vez de todas las secciones de todas las
         * canciones en fila.
         *
         * Se ve lo que se guarda (la miniatura) y, si la biblioteca ya tiene
         * esa digitación, lo dice: añadirlo a una sección usa el que ya está.
         * En el teléfono es una hoja que sube desde abajo. */
        function PanelGuardarAcorde({ ancla, chord, repetido, canciones, idAbierta, onGuardar, onCerrar }) {
            const caja = React.useRef(null);
            const idTitulo = useIdUnico("guardar");
            const [nombre, setNombre] = React.useState(chord.name);
            const [idCancion, setIdCancion] = React.useState(idAbierta);
            const [idSeccion, setIdSeccion] = React.useState(null);
            const [pos, setPos] = React.useState(null);

            const cancion = canciones.find(s => s.id === idCancion) || canciones[0];
            const seccion = cancion && idSeccion ? cancion.sections.find(x => x.id === idSeccion) : null;

            // Pegado bajo el botón, alineado a su borde derecho. En el teléfono
            // no hay posición: la hoja va abajo por CSS.
            React.useLayoutEffect(() => {
                const medir = () => {
                    if (!ancla || window.innerWidth < 768) { setPos(null); return; }
                    const r = ancla.getBoundingClientRect();
                    setPos({ top: r.bottom + 8, right: Math.max(8, window.innerWidth - r.right) });
                };
                medir();
                window.addEventListener("resize", medir);
                return () => window.removeEventListener("resize", medir);
            }, [ancla]);

            // Foco al nombre; Esc y un clic fuera cierran; el foco vuelve al botón.
            React.useEffect(() => {
                const campo = caja.current && caja.current.querySelector("input");
                if (campo) { campo.focus(); campo.select(); }
                const teclas = (e) => { if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); onCerrar(); } };
                const fuera = (e) => {
                    if (caja.current && !caja.current.contains(e.target) && !(ancla && ancla.contains(e.target))) onCerrar();
                };
                document.addEventListener("keydown", teclas, true);
                document.addEventListener("mousedown", fuera);
                return () => {
                    document.removeEventListener("keydown", teclas, true);
                    document.removeEventListener("mousedown", fuera);
                    if (ancla && document.contains(ancla)) ancla.focus();
                };
            }, []);

            const guardar = () => onGuardar({
                nombre: nombre.trim() || chord.name,
                idCancion: seccion ? cancion.id : null,
                idSeccion: seccion ? seccion.id : null
            });

            const textoBoton = seccion
                ? (repetido ? `Añadir a ${seccion.name || "la sección"}` : `Guardar y añadir a ${seccion.name || "la sección"}`)
                : (repetido ? "Guardar otra copia" : "Guardar en la biblioteca");

            return (
                <React.Fragment>
                    <div class="k2-guardar-fondo" onClick={onCerrar} aria-hidden="true" />
                    <div
                        ref={caja}
                        role="dialog"
                        aria-labelledby={idTitulo}
                        class="k2-guardar"
                        style={pos ? { top: pos.top, right: pos.right } : undefined}
                    >
                        <div class="k2-guardar__cabeza">
                            <h2 id={idTitulo} class="k2-guardar__titulo">Guardar acorde</h2>
                            <BotonIcono icono="cerrar" etiqueta="Cerrar" onClick={onCerrar} />
                        </div>

                        <div class="k2-guardar__acorde">
                            <div class="k2-guardar__mini" aria-hidden="true">
                                <DiagramaKharo escena={escenaDeAcorde({ ...chord, name: nombre }, "dedos", null)} />
                            </div>
                            <div class="k2-guardar__nombre">
                                <Campo etiqueta="Nombre">
                                    {(id) => (
                                        <input id={id} type="text" value={nombre} onChange={(e) => setNombre(e.target.value)}
                                            onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); guardar(); } }} />
                                    )}
                                </Campo>
                                {repetido && (
                                    <p class="k2-guardar__aviso">Ya lo tienes en la biblioteca como «{repetido.name}».</p>
                                )}
                            </div>
                        </div>

                        {CANCION_VISIBLE && cancion && (
                            <div class="k2-guardar__cancion">
                                <p class="k2-etiqueta">También en una canción <span class="k2-guardar__opcional">· opcional</span></p>
                                {canciones.length > 1 ? (
                                    <select
                                        aria-label="Canción"
                                        value={cancion.id}
                                        onChange={(e) => { setIdCancion(e.target.value); setIdSeccion(null); }}
                                        class="k2-guardar__select"
                                    >
                                        {canciones.map(s => (
                                            <option key={s.id} value={s.id}>{s.title}{s.id === idAbierta ? " · la abierta" : ""}</option>
                                        ))}
                                    </select>
                                ) : (
                                    <p class="k2-guardar__una">{cancion.title}</p>
                                )}
                                {cancion.sections.length > 0 ? (
                                    <div class="k2-fichas" role="group" aria-label={`Secciones de ${cancion.title}`}>
                                        {cancion.sections.map(sec => (
                                            <button
                                                key={sec.id}
                                                type="button"
                                                aria-pressed={idSeccion === sec.id}
                                                onClick={() => setIdSeccion(prev => prev === sec.id ? null : sec.id)}
                                                class={`k2-ficha ${idSeccion === sec.id ? "k2-ficha--elegida" : ""}`}
                                            >
                                                {sec.name || "Sin nombre"}
                                                <small>{sec.bars.length}</small>
                                            </button>
                                        ))}
                                    </div>
                                ) : (
                                    <p class="k2-ayuda">Esta canción todavía no tiene secciones.</p>
                                )}
                            </div>
                        )}

                        <button type="button" onClick={guardar} class="k-btn k-btn--primary k-btn--touch k2-guardar__boton">
                            <Icono nombre="guardar" />
                            <span>{textoBoton}</span>
                        </button>
                    </div>
                </React.Fragment>
            );
        }

        /* Un diálogo de borrado en masa, con la cifra exacta. Sustituye a los
         * `confirm()`: dice qué se pierde, qué se conserva y cómo evitarlo, y
         * el botón destructivo no es el que tiene el foco al abrir. */
        function DialogoBorrar({ titulo, pierde, conserva, textoBorrar, onBorrar, onCerrar }) {
            return (
                <Dialogo
                    titulo={titulo}
                    onCerrar={onCerrar}
                    ancho="440px"
                    acciones={
                        <React.Fragment>
                            <button type="button" onClick={onCerrar} class="k-btn k-btn--outline k-btn--touch px-4 py-2.5 k-text-sm">Cancelar</button>
                            <button type="button" onClick={() => { onBorrar(); onCerrar(); }} class="k-btn k-btn--danger k-btn--touch px-4 py-2.5 k-text-sm">{textoBorrar || "Borrar"}</button>
                        </React.Fragment>
                    }
                >
                    <ul class="k2-borrar-lista">
                        {pierde && <li><strong>Se pierde:</strong> {pierde}</li>}
                        {conserva && <li><strong>Se conserva:</strong> {conserva}</li>}
                    </ul>
                </Dialogo>
            );
        }


        /* --- LA MANCHA QUE ENVUELVE UN GRUPO DE NOTAS ------------------------
         *
         * Vive aquí arriba, fuera de todo componente, porque la usan dos: el
         * mástil del estudio para las tríadas de la tonalidad (§15 bis) y la
         * ficha de ejercicio para dibujar una agrupación como se veía.
         *
         * Casco convexo por cadena monótona de Andrew: los puntos de dentro no
         * hacen falta, la mancha la definen los de fuera.
         * ------------------------------------------------------------------ */
        function cascoConvexo(puntos) {
            if (puntos.length <= 2) return puntos.slice();

            const p = puntos.slice().sort((a, b) => (a.x - b.x) || (a.y - b.y));
            const cruz = (o, a, b) => (a.x - o.x) * (b.y - o.y) - (a.y - o.y) * (b.x - o.x);

            const abajo = [];
            p.forEach(q => {
                while (abajo.length >= 2 && cruz(abajo[abajo.length - 2], abajo[abajo.length - 1], q) <= 0) abajo.pop();
                abajo.push(q);
            });

            const arriba = [];
            p.slice().reverse().forEach(q => {
                while (arriba.length >= 2 && cruz(arriba[arriba.length - 2], arriba[arriba.length - 1], q) <= 0) arriba.pop();
                arriba.push(q);
            });

            abajo.pop();
            arriba.pop();
            return abajo.concat(arriba);
        }

        /* El `d` de la mancha. Se dibuja como un trazo REDONDEADO de grosor
         * `2 × margen` sobre el casco, más relleno: eso da la goma elástica
         * alrededor de los puntos sin desplazar aristas ni calcular normales, y
         * el mismo código sirve para dos notas (cápsula) y para cinco. */
        function trazoDeMancha(puntos) {
            const casco = cascoConvexo(puntos);
            if (casco.length === 0) return null;
            return {
                d: casco.map((p, i) => `${i === 0 ? "M" : "L"} ${p.x} ${p.y}`).join(" ") + (casco.length > 2 ? " Z" : ""),
                cerrado: casco.length > 2
            };
        }

        /* Reparte las posiciones de un grado en zonas del tamaño de una mano.
         *
         * Con sólo pedir que las notas se toquen entre sí, la cadena no
         * para: en Do mayor las notas de La menor van saltando de cuerda en
         * cuerda y de traste en traste hasta cubrir el mástil entero, y
         * salía UNA mancha que envolvía todo el dibujo. Eso no dice dónde se
         * toca nada.
         *
         * Por eso hay un tope duro además de la cercanía: una zona no puede
         * pasar de TRES CUERDAS ni de CUATRO TRASTES. Es lo que abarca la
         * mano sin desplazarse, y es lo que convierte la mancha en «aquí se
         * toca este acorde».
         *
         * Se crece desde la nota más grave y más baja, para que el reparto
         * sea el mismo en cada render: una zona que cambia de sitio entre
         * dos dibujos no sirve para estudiar (§15).
         */
        const CUERDAS_POR_ZONA = 3;
        const TRASTES_POR_ZONA = 4;

        function zonasDeUnGrado(posiciones) {
            /* Las cuerdas al aire quedan fuera de la envolvente. Se dibujan
             * encima de la cejuela, en su propia fila, así que meterlas
             * estiraba la mancha hasta allí y deformaba la forma. Y tiene
             * sentido musical: la envolvente marca dónde va la mano, y una
             * cuerda al aire no lleva dedo. */
            const pendientes = posiciones
                .filter(p => p.f > 0)
                .sort((a, b) => (a.s - b.s) || (a.f - b.f));
            const zonas = [];

            while (pendientes.length > 0) {
                const zona = [pendientes.shift()];
                let crecio = true;

                while (crecio) {
                    crecio = false;
                    for (let i = 0; i < pendientes.length; i++) {
                        const c = pendientes[i];

                        // Tiene que TOCAR la zona: cuerda contigua o la misma.
                        const pega = zona.some(z => Math.abs(z.s - c.s) <= 1 && Math.abs(z.f - c.f) <= 2);
                        if (!pega) continue;

                        // Y la zona resultante tiene que seguir cabiendo en la mano.
                        const cuerdas = zona.map(z => z.s).concat(c.s);
                        const trastes = zona.map(z => z.f).concat(c.f);
                        const cabe = (Math.max(...cuerdas) - Math.min(...cuerdas)) < CUERDAS_POR_ZONA
                            && (Math.max(...trastes) - Math.min(...trastes)) < TRASTES_POR_ZONA;
                        if (!cabe) continue;

                        zona.push(c);
                        pendientes.splice(i, 1);
                        crecio = true;
                        break;
                    }
                }
                zonas.push(zona);
            }

            /* Una nota suelta no se envuelve. Envolver una sola nota es
             * volver al aro por nota, que es justo lo que esto sustituye:
             * la nota se sigue viendo, pero sin mancha alrededor. */
            return zonas.filter(z => z.length >= 2);
        }

        /* Cuánto se apagan las notas que no son de la tríada señalada. Era
         * 0,15 y casi no se veían; a 0,3 se leen como «el resto de la escala,
         * adonde puedes ir», que es lo que se busca al aislar una tríada. */
        const OPACIDAD_FUERA_DE_TRIADA = 0.3;

        /* ==================================================================
         * EL DIAGRAMA DEL TALLER, FUERA DE APP (0.2, cuarta vuelta)
         * ==================================================================
         * El mástil del estudio vivía dentro de `App`, mezclado con los
         * manejadores. Las fichas de Ejercicios y los acordes de Canción
         * tenían cada uno su dibujo propio, con su geometría, y por eso no se
         * parecían al Taller aunque leyeran los mismos colores.
         *
         * Ahora hay UN dibujo, en dos mitades:
         *
         *   la ESCENA    qué se dibuja: datos sueltos, sin coordenadas ni
         *                colores. Se puede guardar (un paso de ejercicio la
         *                lleva) o calcular al vuelo (un acorde de Canción).
         *   el ESTILO    cómo: lo pone el Context, así que cambiar un color en
         *                Estilo redibuja también lo que ya mandaste.
         *
         * El estudio le pasa además `interaccion`: los manejadores y las capas
         * del gesto (zonas de toque, arrastres, el halo del audio). Fuera del
         * estudio no hay nada de eso y el dibujo es sólo obra.
         *
         * OJO: el SVG del estudio tiene que salir IDÉNTICO byte a byte al de
         * antes de la mudanza. Por eso el orden de las props, los
         * condicionales y los `<g>` son los mismos que había en `App`: no
         * «arreglar» nada de aquí sin comprobar el hash de la obra.
         * ================================================================== */

        // El color de un grado. Era `getIntervalColor`, dentro de App.
        function colorDeGrado(est, grado) {
            const ic = est.intervalColors;
            if (!grado) return est.baseFingerColor;
            // Las tensiones llevan el color de su grado de abajo: 9 = 2, 11 = 4, 13 = 6.
            const tension = { "9": "2", "11": "4", "13": "6" }[grado.replace(/\D/g, "")];
            if (tension) return ic[tension];
            if (grado.includes("1")) return ic["1"];
            if (grado.includes("2")) return ic["2"];
            if (grado.includes("3")) return ic["3"];
            if (grado.includes("4")) return ic["4"];
            if (grado.includes("5")) return ic["5"];
            if (grado.includes("6")) return ic["6"];
            if (grado.includes("7")) return ic["7"];
            return est.baseFingerColor;
        }

        /* Las marcas de encima de la cejuela de una digitación: ○, × o, en
         * Notas y Grados, la cuerda al aire con su nombre. La cuenta es la
         * misma que había en el estudio, carácter a carácter. */
        function alAireDeDigitacion({ stringStates, tuning, startingFret, modo, raiz }) {
            return stringStates.map((state, idx) => {
                if ((modo === "note" || modo === "degree") && state === "open") {
                    const baseSemi = (parseNoteToSemi(tuning[idx]) + toAbsoluteFret(startingFret, 0)) % 12;
                    const relativeSemi = (baseSemi - raiz + 12) % 12;
                    const degreeStr = INTERVAL_DEGREES[relativeSemi];
                    return { s: idx, nota: { etiqueta: modo === "note" ? NOTE_NAMES[baseSemi] : degreeStr, grado: degreeStr } };
                }
                return { s: idx, marca: state };
            });
        }

        /* Los dedos y las cejillas de una digitación. `dedos` es para Canción:
         * en la miniatura de una tarjeta el número del dedo sí se escribe. */
        function acordeDeDigitacion({ dots, barres, tuning, startingFret, modo, raiz, dedos }) {
            const conTexto = modo === "note" || modo === "degree";
            const etiquetar = (s, f) => {
                const baseSemi = parseNoteToSemi(tuning[s]);
                const absFret = startingFret + f - 1;
                const pitch = (baseSemi + absFret) % 12;
                const relativeSemi = (pitch - raiz + 12) % 12;
                const degreeStr = INTERVAL_DEGREES[relativeSemi];
                return { etiqueta: modo === "note" ? NOTE_NAMES[pitch] : degreeStr, grado: degreeStr };
            };
            return {
                cejillas: barres.map(b => {
                    const subnotas = [];
                    if (conTexto) {
                        for (let s = b.fromString; s <= b.toString; s++) {
                            if (dots.some(d => d.s === s)) continue;
                            subnotas.push({ s, ...etiquetar(s, b.fret) });
                        }
                    }
                    return { desde: b.fromString, hasta: b.toString, traste: b.fret, atenuada: modo !== "diagram", subnotas };
                }),
                notas: dots.map(d => conTexto
                    ? { s: d.s, f: d.f, ...etiquetar(d.s, d.f) }
                    : { s: d.s, f: d.f, etiqueta: dedos && d.finger ? String(d.finger) : "", grado: null })
            };
        }

        /* La medida que tendrá una escena con un estilo dado. La usa la hoja
         * de Canción para repartir el diccionario en páginas. */
        function medidaDeEscena(escena, est) {
            const g = computeDiagramGeometry({
                numStrings: escena.numStrings, numFrets: escena.numFrets,
                startingFret: escena.startingFret, dotRadius: est.dotRadius
            });
            return { ancho: g.width, alto: g.height };
        }

        /* 0.11 · tercera vuelta · Las medidas del diagrama acostado. Al girarlo,
         * los 70 px de margen de cada lado (PADDING_LEFT/RIGHT) quedaban
         * enteros arriba y abajo: mucho aire entre el título y las cuerdas, y
         * un SVG más alto de la cuenta que se encogía al caber. Ahora se deja
         * lo justo: más en el lado de los números de traste, menos en el
         * otro. La usan el diagrama y la mesa (el mini-mástil de 7 trastes). */
        const H_CORTE = 60;      // la franja del título de arriba, que en horizontal sobra
        const H_FRANJA = 46;     // la franja nueva, encima, para el título derecho
        function medidasHorizontal(geo, numerosTraste, dotRadius) {
            const corto = Math.max(26, (dotRadius || 10) + 12);
            const largo = Math.max(44, corto + 18);
            const numerosArriba = numerosTraste !== "left";
            const recorteArriba = Math.max(0, geo.paddingRight - (numerosArriba ? largo : corto));
            const recorteAbajo = Math.max(0, geo.paddingLeft - (numerosArriba ? corto : largo));
            return {
                ancho: geo.height - H_CORTE,
                alto: geo.width - recorteArriba - recorteAbajo + H_FRANJA,
                recorteArriba
            };
        }

        function DiagramaKharo({ escena, interaccion, ancho, alto, titulo }) {
            const est = useDiagramStyle();
            const idPielPropio = useIdUnico("kh-madera");
            const it = interaccion || {};
            const raiz = it.raiz || null;
            const idPiel = it.idPiel || idPielPropio;

            const { numStrings, numFrets, startingFret } = escena;
            const tuning = escena.afinacion;
            const nombre = titulo !== undefined ? titulo : escena.titulo;

            const bgStyleColor = est.backgroundColor;
            const gridStyleColor = est.gridColor;
            const textStyleColor = est.textColor;
            const fontFamilyStyle = est.fontFamily;
            const dotRadiusStyle = est.dotRadius;
            const lineWidthStyle = est.lineWidth;
            const baseFingerStyleColor = est.baseFingerColor;
            const maderaSkin = est.fretboardSkin === "madera";
            const getIntervalColor = (g) => colorDeGrado(est, g);

            const geo = computeDiagramGeometry({ numStrings, numFrets, startingFret, dotRadius: dotRadiusStyle });
            const {
                width, height,
                paddingTop, paddingLeft, paddingRight,
                gridWidth,
                stringSpacing,
                fretYPositions
            } = geo;
            const dynamicTitleFontSize = computeTitleFontSize(nombre);

            const yDeTraste = (f) => {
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
            const capa = (nombreCapa) => it[nombreCapa] ? it[nombreCapa](geo) : null;

            /* 0.11 · En horizontal el dibujo se gira 90° a la izquierda: la
             * cejuela queda a la izquierda y la 6.ª cuerda abajo. Se recorta la
             * franja del título de arriba (CORTE) y se deja otra encima para
             * escribirlo derecho (FRANJA). Los textos se contragiran sobre su
             * centro para leerse de pie. En vertical no se añade nada: el SVG
             * sale idéntico al de siempre. Tercera vuelta: también se recortan
             * los márgenes de arriba y abajo (`medidasHorizontal`) y los
             * números de traste y la afinación se escriben más grandes. */
            const horizontal = escena.orientacion === "horizontal";
            const mh = horizontal ? medidasHorizontal(geo, escena.numerosTraste, dotRadiusStyle) : null;
            const anchoSvg = horizontal ? mh.ancho : width;
            const altoSvg = horizontal ? mh.alto : height;
            const derecho = (cx, cy) => horizontal ? { transform: `rotate(90 ${cx} ${cy})` } : {};
            const envolverDibujo = (hijos) => horizontal
                ? <g data-dibujo="1" transform={`translate(${-H_CORTE} ${width - mh.recorteArriba + H_FRANJA}) rotate(-90)`}>{hijos}</g>
                : hijos;

            // Las flechas del recorrido. Copia de `renderNotePath`, con los
            // dos huecos del estudio: la clase de la flecha y su zona de agarre.
            const dibujarRecorrido = () => {
                if (!escena.recorrido) return null;
                const recorrido = escena.recorrido.puntos;
                const arpSweep = escena.recorrido.sweep;
                if (recorrido.length < 2) return null;

                const margen = dotRadiusStyle + 3;
                const segmentos = [];
                const claveDelTramo = (p, q) => {
                    const a = `${p.s}:${p.f}`;
                    const b = `${q.s}:${q.f}`;
                    return a < b ? `${a}|${b}` : `${b}|${a}`;
                };
                const vecesPorTramo = new Map();
                for (let i = 0; i < recorrido.length - 1; i++) {
                    const k = claveDelTramo(recorrido[i], recorrido[i + 1]);
                    vecesPorTramo.set(k, (vecesPorTramo.get(k) || 0) + 1);
                }
                const vistosPorTramo = new Map();
                let dibujadas = 0;

                for (let i = 0; i < recorrido.length - 1; i++) {
                    const a = posicionEnLienzo(recorrido[i]);
                    const b = posicionEnLienzo(recorrido[i + 1]);
                    if (a.y === null || b.y === null) continue;

                    const dx = b.x - a.x;
                    const dy = b.y - a.y;
                    const largo = Math.hypot(dx, dy);
                    if (largo <= margen * 2) continue;

                    const ux = dx / largo;
                    const uy = dy / largo;
                    const puntaLargo = 7;
                    const puntaAncho = 4;
                    const px = -uy;
                    const py = ux;

                    const claveIda = `${recorrido[i].s}:${recorrido[i].f}`;
                    const claveVuelta = `${recorrido[i + 1].s}:${recorrido[i + 1].f}`;
                    const clave = claveDelTramo(recorrido[i], recorrido[i + 1]);
                    const cuantos = vecesPorTramo.get(clave) || 1;
                    const cual = vistosPorTramo.get(clave) || 0;
                    vistosPorTramo.set(clave, cual + 1);
                    const desvio = cuantos > 1
                        ? (cual - (cuantos - 1) / 2) * (lineWidthStyle * 2 + 2)
                        : 0;
                    const sentido = claveIda < claveVuelta ? 1 : -1;
                    const nx = px * sentido;
                    const ny = py * sentido;

                    const x1 = a.x + ux * margen + nx * desvio;
                    const y1 = a.y + uy * margen + ny * desvio;
                    const x2 = b.x - ux * margen + nx * desvio;
                    const y2 = b.y - uy * margen + ny * desvio;

                    const esSalto = !arpSweep && recorrido[i].s !== recorrido[i + 1].s;

                    dibujadas++;
                    const numeroVisible = dibujadas;
                    const mx = (x1 + x2) / 2;
                    const my = (y1 + y2) / 2;

                    segmentos.push(
                        <g
                            key={`path-${i}`}
                            {...(it.propsFlecha ? it.propsFlecha(i) : {})}
                        >
                            <line
                                x1={x1} y1={y1} x2={x2} y2={y2}
                                stroke={est.pathColor}
                                strokeWidth={esSalto ? lineWidthStyle * 0.7 : lineWidthStyle}
                                strokeLinecap="round"
                                strokeDasharray={esSalto ? "4 3" : undefined}
                                opacity={esSalto ? 0.45 : 0.85}
                            />
                            <polygon
                                points={`${x2},${y2} ${x2 - ux * puntaLargo + px * puntaAncho},${y2 - uy * puntaLargo + py * puntaAncho} ${x2 - ux * puntaLargo - px * puntaAncho},${y2 - uy * puntaLargo - py * puntaAncho}`}
                                fill={est.pathColor}
                                opacity={esSalto ? 0.45 : 0.85}
                            />
                            {it.hijosFlecha ? it.hijosFlecha(i, numeroVisible, { x1, y1, x2, y2, mx, my }) : null}
                        </g>
                    );
                }

                const inicio = posicionEnLienzo(recorrido[0]);

                return (
                    <g pointerEvents="none">
                        {segmentos}
                        {inicio.y !== null && <circle
                            cx={inicio.x}
                            cy={inicio.y}
                            r={dotRadiusStyle + 4}
                            fill="none"
                            stroke={est.pathColor}
                            strokeWidth={lineWidthStyle}
                            strokeDasharray="3 2"
                            opacity="0.9"
                        />}
                    </g>
                );
            };

            // Las envolventes de las tríadas, DEBAJO de las notas.
            const dibujarEnvolventes = () => {
                if (!escena.envolventes) return null;
                const margen = dotRadiusStyle + 5;
                const anillos = DEFAULT_STYLE.triadRingColors;
                return (
                    <g>
                        {escena.envolventes.map((e, gi) => {
                            const color = typeof e.color === "number" ? anillos[e.color % anillos.length] : e.color;
                            return (
                                <g key={`triada-${gi}`} opacity={e.opacidad} pointerEvents="none">
                                    {e.zonas.map((zona, zi) => {
                                        const mancha = trazoDeMancha(zona.map(p => posicionEnLienzo(p)));
                                        if (!mancha) return null;
                                        return (
                                            <path
                                                key={zi}
                                                d={mancha.d}
                                                fill={mancha.cerrado ? color : "none"}
                                                stroke={color}
                                                strokeWidth={margen * 2}
                                                strokeLinejoin="round"
                                                strokeLinecap="round"
                                            />
                                        );
                                    })}
                                </g>
                            );
                        })}
                    </g>
                );
            };

            /* El tamaño. En el estudio, el de siempre en atributos. Fuera, o
             * lo que diga quien lo pone (la hoja A4 lo mete en una caja) o el
             * ancho de su contenedor. */
            const conCaja = !raiz && (ancho || alto);
            const estiloRaiz = {
                backgroundColor: bgStyleColor,
                borderRadius: `${DEFAULT_STYLE.fretboardRadius}px`,
                fontFamily: fontFamilyStyle
            };
            if (!raiz && !conCaja) { estiloRaiz.width = "100%"; estiloRaiz.height = "auto"; estiloRaiz.display = "block"; }

            return (
                <svg
                    id={raiz ? raiz.id : undefined}
                    ref={raiz ? raiz.ref : undefined}
                    width={raiz ? anchoSvg : (conCaja ? ancho : undefined)}
                    height={raiz ? altoSvg : (conCaja ? alto : undefined)}
                    style={estiloRaiz}
                    viewBox={`0 0 ${anchoSvg} ${altoSvg}`}
                    class={raiz ? raiz.class : undefined}
                    onTouchMove={raiz ? raiz.onTouchMove : undefined}
                >
                    <rect width={anchoSvg} height={altoSvg} fill={bgStyleColor} rx={DEFAULT_STYLE.fretboardRadius} />

                    <text
                        x={anchoSvg / 2}
                        y={horizontal ? 34 : 50}
                        textAnchor="middle"
                        fill={textStyleColor}
                        fontSize={dynamicTitleFontSize}
                        fontWeight="800"
                    >
                        {nombre}
                    </text>

                    {envolverDibujo(<React.Fragment>
                    {Array.from({ length: numFrets }).map((_, idx) => {
                        const absFret = startingFret + idx;
                        const isCommon = COMMON_FRETS.includes(absFret);
                        const isFirst = idx === 0;

                        if (isCommon || (isFirst && startingFret > 1)) {
                            const y = fretYPositions[idx] + (fretYPositions[idx + 1] - fretYPositions[idx]) / 2 + 4;
                            const xPos = escena.numerosTraste === "left" ? paddingLeft - 22 : width - paddingRight + 22;
                            const labelText = isCommon ? `${absFret}` : `${startingFret} fr`;

                            return (
                                <text
                                    key={`fret-marker-${absFret}`}
                                    x={xPos}
                                    y={y}
                                    {...derecho(xPos, y - 4)}
                                    fill={textStyleColor}
                                    fontSize={horizontal ? "17" : "13"}
                                    fontWeight="bold"
                                    textAnchor="middle"
                                    opacity={isCommon ? "1" : "0.6"}
                                >
                                    {labelText}
                                </text>
                            );
                        }
                        return null;
                    })}

                    {tuning.map((note, idx) => {
                        const x = paddingLeft + idx * stringSpacing;
                        return (
                            <text
                                key={idx}
                                x={x}
                                y={paddingTop - 45}
                                {...derecho(x, paddingTop - 49)}
                                textAnchor="middle"
                                fill={textStyleColor}
                                fontSize={horizontal ? "16" : "12"}
                                fontWeight="bold"
                            >
                                {note}
                            </text>
                        );
                    })}

                    {capa("sobreAfinacion")}

                    {escena.alAire.map((a, idx) => {
                        const x = paddingLeft + a.s * stringSpacing;
                        const y = paddingTop - 20;
                        if (a.nota) {
                            return (
                                <g key={idx} opacity={a.nota.opacidad} {...(it.propsAlAire ? it.propsAlAire(a) : {})}>
                                    <circle
                                        cx={x}
                                        cy={y}
                                        r={dotRadiusStyle - 1}
                                        fill={getIntervalColor(a.nota.grado)}
                                    />
                                    <text
                                        x={x}
                                        y={y + 3.5}
                                        {...derecho(x, y)}
                                        textAnchor="middle"
                                        fill={est.dotTextColor}
                                        fontSize="9"
                                        fontWeight="900"
                                    >
                                        {a.nota.etiqueta}
                                    </text>
                                </g>
                            );
                        }
                        return (
                            <g key={idx} {...(it.propsAlAire ? it.propsAlAire(a) : {})}>
                                {a.marca === "open" && (
                                    <circle
                                        cx={x}
                                        cy={y}
                                        r="6"
                                        fill="none"
                                        stroke={textStyleColor}
                                        strokeWidth={lineWidthStyle}
                                    />
                                )}
                                {a.marca === "muted" && (
                                    <g>
                                        <line x1={x - 5} y1={y - 5} x2={x + 5} y2={y + 5} stroke={textStyleColor} strokeWidth={lineWidthStyle} />
                                        <line x1={x + 5} y1={y - 5} x2={x - 5} y2={y + 5} stroke={textStyleColor} strokeWidth={lineWidthStyle} />
                                    </g>
                                )}
                                {it.hijoMarca ? it.hijoMarca(a, x, y) : null}
                            </g>
                        );
                    })}

                    {/* La piel «madera»: obra, sale al exportar. El degradado
                        lleva un id por diagrama: con dos en la página y el
                        mismo id, Chrome pinta el primero que encuentra. */}
                    {maderaSkin && (
                        <g>
                            <defs>
                                <linearGradient id={idPiel} x1="0" y1="0" x2="1" y2="0">
                                    <stop offset="0" stopColor="#2A1A10" />
                                    <stop offset="0.5" stopColor="#4A2F1D" />
                                    <stop offset="1" stopColor="#2A1A10" />
                                </linearGradient>
                            </defs>
                            <rect
                                x={paddingLeft - 16}
                                y={paddingTop}
                                width={gridWidth + 32}
                                height={fretYPositions[numFrets] - paddingTop}
                                rx="4"
                                fill={`url(#${idPiel})`}
                            />
                            {[0.1, 0.24, 0.39, 0.55, 0.7, 0.86].map((p, n) => {
                                const x = paddingLeft - 16 + (gridWidth + 32) * p;
                                return (
                                    <line
                                        key={`veta-${n}`}
                                        x1={x}
                                        y1={paddingTop}
                                        x2={x + (n % 2 ? 3 : -3)}
                                        y2={fretYPositions[numFrets]}
                                        stroke="#000000"
                                        strokeOpacity="0.2"
                                        strokeWidth="1"
                                    />
                                );
                            })}
                        </g>
                    )}

                    {startingFret === 1 ? (
                        <rect
                            x={paddingLeft - lineWidthStyle / 2 - (maderaSkin ? 16 : 0)}
                            y={paddingTop - (maderaSkin ? 7 : 4)}
                            width={gridWidth + lineWidthStyle + (maderaSkin ? 32 : 0)}
                            height={maderaSkin ? "9" : "6"}
                            fill={maderaSkin ? "#EFE6D2" : textStyleColor}
                        />
                    ) : (
                        <line
                            x1={paddingLeft}
                            y1={paddingTop}
                            x2={width - paddingRight}
                            y2={paddingTop}
                            strokeOpacity={maderaSkin ? 1 : 0.45}
                            stroke={maderaSkin ? "#C9CDD3" : gridStyleColor}
                            strokeWidth={maderaSkin ? Math.max(lineWidthStyle, 2.5) : lineWidthStyle}
                        />
                    )}

                    {Array.from({ length: numFrets }).map((_, idx) => {
                        const absFret = startingFret + idx;
                        const y = fretYPositions[idx] + (fretYPositions[idx + 1] - fretYPositions[idx]) / 2;
                        const xCenter = paddingLeft + gridWidth / 2;

                        if ([3, 5, 7, 9, 15, 17, 19, 21].includes(absFret)) {
                            return (
                                <circle
                                    key={`inlay-${absFret}`}
                                    cx={xCenter}
                                    cy={y}
                                    r="4"
                                    fill={maderaSkin ? "#F1EBDD" : gridStyleColor}
                                    opacity={maderaSkin ? "0.9" : "0.18"}
                                />
                            );
                        } else if ([12, 24].includes(absFret)) {
                            return (
                                <g key={`inlay-${absFret}`}>
                                    <circle
                                        cx={xCenter - 14}
                                        cy={y}
                                        r="3"
                                        fill={maderaSkin ? "#F1EBDD" : gridStyleColor}
                                        opacity={maderaSkin ? "0.9" : "0.18"}
                                    />
                                    <circle
                                        cx={xCenter + 14}
                                        cy={y}
                                        r="3"
                                        fill={maderaSkin ? "#F1EBDD" : gridStyleColor}
                                        opacity={maderaSkin ? "0.9" : "0.18"}
                                    />
                                </g>
                            );
                        }
                        return null;
                    })}

                    {Array.from({ length: numFrets }).map((_, idx) => {
                        const y = fretYPositions[idx + 1];
                        return (
                            <line
                                key={idx}
                                x1={paddingLeft - (maderaSkin ? 16 : 0)}
                                y1={y}
                                x2={width - paddingRight + (maderaSkin ? 16 : 0)}
                                y2={y}
                                stroke={maderaSkin ? "#C9CDD3" : gridStyleColor}
                                strokeWidth={maderaSkin ? Math.max(lineWidthStyle, 2.5) : lineWidthStyle}
                                strokeOpacity={maderaSkin ? 1 : 0.45}
                            />
                        );
                    })}

                    {/* 0.24: las cuerdas mandan (iguales y algo más gruesas); los trastes, finos y suaves. */}
                    {Array.from({ length: numStrings }).map((_, idx) => {
                        const x = paddingLeft + idx * stringSpacing;
                        const grave = idx < numStrings / 2;
                        return (
                            <line
                                key={idx}
                                x1={x}
                                y1={paddingTop}
                                x2={x}
                                y2={fretYPositions[numFrets]}
                                stroke={maderaSkin ? (grave ? "#C9A15A" : "#E4E7EB") : gridStyleColor}
                                strokeWidth={maderaSkin ? 2.8 - 1.8 * idx / Math.max(1, numStrings - 1) : lineWidthStyle * 1.5}
                            />
                        );
                    })}

                    {capa("sobreCuerdas")}

                    {dibujarEnvolventes()}

                    {capa("bajoNotas")}

                    {/* Las notas de una escala, un arpegio o Libre. */}
                    {escena.mapa && escena.mapa.notas.map((dot, idx) => {
                        const x = paddingLeft + dot.s * stringSpacing;
                        const y = yDeTraste(dot.f);
                        if (y === null) return null;
                        const dotColor = getIntervalColor(dot.grado);

                        return (
                            <g key={idx} opacity={dot.opacidad} {...(it.propsNota ? it.propsNota(dot) : {})}>
                                <circle
                                    cx={x}
                                    cy={y}
                                    r={dotRadiusStyle}
                                    fill={dotColor}
                                />
                                {dot.pendiente && (
                                    <circle
                                        cx={x} cy={y} r={dotRadiusStyle + 3}
                                        fill="none"
                                        stroke={baseFingerStyleColor}
                                        strokeWidth="1.4"
                                        strokeDasharray="2 2"
                                        opacity="0.7"
                                    />
                                )}
                                {dot.tap && (
                                    <circle
                                        cx={x}
                                        cy={y}
                                        r={dotRadiusStyle + 3.5}
                                        fill="none"
                                        stroke={dotColor}
                                        strokeWidth="1.6"
                                        strokeDasharray="2 2"
                                    />
                                )}
                                <text
                                    x={x}
                                    y={y + 4.5}
                                    {...derecho(x, y)}
                                    textAnchor="middle"
                                    fill={est.dotTextColor}
                                    fontSize="10"
                                    fontWeight="bold"
                                >
                                    {dot.etiqueta}
                                </text>
                            </g>
                        );
                    })}

                    {dibujarRecorrido()}

                    {capa("sobreRecorrido")}

                    {escena.acorde && (
                        <g>
                            {escena.acorde.cejillas.map((barre, idx) => {
                                const x1 = paddingLeft + barre.desde * stringSpacing;
                                const y = yDeTraste(barre.traste);
                                if (y === null) return null;
                                return (
                                    <g key={idx} {...(it.propsCejilla ? it.propsCejilla(idx) : {})}>
                                        <rect
                                            x={x1 - dotRadiusStyle}
                                            y={y - dotRadiusStyle}
                                            width={(barre.hasta - barre.desde) * stringSpacing + dotRadiusStyle * 2}
                                            height={dotRadiusStyle * 2}
                                            rx={dotRadiusStyle}
                                            fill={baseFingerStyleColor}
                                            opacity={barre.atenuada ? 0.4 : 1}
                                        />
                                        {barre.atenuada && (
                                            barre.subnotas.map((sub, step) => {
                                                const x = paddingLeft + sub.s * stringSpacing;
                                                return (
                                                    <g key={step}>
                                                        <circle cx={x} cy={y} r={dotRadiusStyle - 1} fill={getIntervalColor(sub.grado)} />
                                                        <text
                                                            x={x}
                                                            y={y + 4}
                                                            {...derecho(x, y)}
                                                            textAnchor="middle"
                                                            fill={est.dotTextColor}
                                                            fontSize="10"
                                                            fontWeight="bold"
                                                        >
                                                            {sub.etiqueta}
                                                        </text>
                                                    </g>
                                                );
                                            })
                                        )}
                                    </g>
                                );
                            })}

                            {escena.acorde.notas.map((dot, idx) => {
                                const x = paddingLeft + dot.s * stringSpacing;
                                const y = yDeTraste(dot.f);
                                if (y === null) return null;
                                const dotColor = dot.grado ? getIntervalColor(dot.grado) : baseFingerStyleColor;
                                const label = dot.etiqueta;

                                return (
                                    <g key={idx} {...(it.propsDedo ? it.propsDedo(dot) : {})}>
                                        <circle cx={x} cy={y} r={dotRadiusStyle} fill={dotColor} />
                                        {label && (
                                            <text
                                                x={x}
                                                y={y + 4.5}
                                                {...derecho(x, y)}
                                                textAnchor="middle"
                                                fill={est.dotTextColor}
                                                fontSize="12"
                                                fontWeight="bold"
                                            >
                                                {label}
                                            </text>
                                        )}
                                    </g>
                                );
                            })}
                        </g>
                    )}

                    {capa("encima")}
                    </React.Fragment>)}
                </svg>
            );
        }

        /* --- LOS DOS CONTROLES JUNTO AL MÁSTIL ----------------------------
         * Las dos medidas que más se retocan al dibujar: dónde empieza la
         * ventana del mástil y cuántos trastes muestra.
         *
         * EL PROBLEMA QUE RESUELVE `modo`: los dos controles decían casi lo
         * mismo («Traste» / «Trastes») y los dos usaban +/−, cuando uno indica
         * una DIRECCIÓN y el otro una CANTIDAD.
         *
         * LA REGLA, y vale para los dos: EL BOTÓN DE ARRIBA RESTA. El mástil
         * se dibuja con la cejuela arriba y crece hacia abajo, así que en los
         * dos controles el de arriba encoge el dibujo por arriba y el de abajo
         * lo estira por abajo. Antes el de cantidad tenía el + arriba y al
         * pulsarlo el mástil crecía hacia abajo: el botón y el movimiento
         * apuntaban a lados contrarios.
         *
         *   modo "direccion"  ▲ / ▼   Mueve la ventana. El ▲ va hacia la
         *                             CEJUELA, que está dibujada arriba.
         *   modo "cantidad"   − / +   Cambia cuántos trastes se ven. El − va
         *                             arriba porque los quita por abajo.
         *
         * Los botones son de 44px: el mínimo para usarlos con el dedo. En
         * escritorio va en columna flanqueando el mástil y en móvil en fila
         * debajo, donde `flex-row-reverse` deja el sentido «menos a la
         * izquierda» sin duplicar el JSX.
         *
         * `onStep` recibe el INCREMENTO (+1/-1), no el valor final, para que
         * quien lo use aplique la actualización funcional de React. Si el
         * botón calculase `value + 1` desde su closure, varias pulsaciones
         * rápidas dentro del mismo ciclo partirían todas del mismo valor y se
         * perderían clics.
         * ----------------------------------------------------------------- */
        function FretStepper({ label, value, min, max, onStep, titleUp, titleDown, className, modo }) {
            const claseBoton = "k-btn k-btn--icon k-btn--primary text-lg";
            const esDireccion = modo === "direccion";

            // Arriba SIEMPRE resta, en los dos modos. Lo único que cambia es
            // el glifo: una flecha cuando mueve la ventana, un signo cuando
            // cuenta trastes.
            const pasoArriba = -1;
            const pasoAbajo = +1;

            const limiteArriba = value <= min;
            const limiteAbajo = value >= max;

            return (
                <div class={`k-stepper flex flex-row-reverse md:flex-col items-center gap-1 shrink-0 ${className || ""}`}>
                    <button
                        onClick={() => onStep(pasoArriba)}
                        disabled={limiteArriba}
                        title={titleUp}
                        aria-label={titleUp}
                        class={claseBoton}
                    >
                        {esDireccion ? "▲" : "−"}
                    </button>
                    <div class="flex flex-col items-center leading-none py-0.5 px-1">
                        <span class="k-value text-base">{value}</span>
                        <span class="k-label k-text-xs mt-0.5">{label}</span>
                    </div>
                    <button
                        onClick={() => onStep(pasoAbajo)}
                        disabled={limiteAbajo}
                        title={titleDown}
                        aria-label={titleDown}
                        class={claseBoton}
                    >
                        {esDireccion ? "▼" : "+"}
                    </button>
                </div>
            );
        }

        /* --- 0.9 · LA LUPA SOBRE EL MÁSTIL --------------------------------
         * Sustituye a los dos FretStepper. Trastes y Posición eran un solo
         * dato —qué trozo del mástil se ve— partido en dos mandos que contaban
         * de uno en uno. Aquí es un mástil entero con sus incrustaciones y una
         * ventana encima: arrastrarla mueve la posición, estirar sus asas
         * cambia cuántos trastes, un clic fuera salta ahí, y el doble clic
         * enseña el mástil entero y vuelve a donde estabas.
         *
         * `onCambiar(inicio, cuantos)` recibe la ventana PEDIDA; quien la use
         * decide si cabe (el suelo de las notas dibujadas vive en el estudio).
         * `orientacion`: "vertical" a la derecha del diagrama, "horizontal" en
         * el teléfono, bajo el mástil.
         * ----------------------------------------------------------------- */
        const INCRUSTACIONES = [3, 5, 7, 9, 12, 15, 17, 19, 21, 24];

        /* Cada instrumento con su mástil. Medidas de un modelo típico, en mm:
         *   escala      largo de la cuerda vibrante (cejuela → puente)
         *   cejuela     ancho del diapasón en la cejuela
         *   final       ancho en el último traste
         *   calibres    grosor de cada cuerda, en el orden de la afinación
         * De ahí salen el número de trastes del mini-mástil, su proporción
         * largo/ancho, cuánto se abre y cómo de gruesa se ve cada cuerda. */
        const MASTILES = {
            // Ukelele de concierto: 15", 18 trastes, cuerdas de nailon. La G
            // va fina: la afinación es reentrante.
            uke4:    { trastes: 18, escala: 381, cejuela: 35, final: 44, incrustaciones: [5, 7, 10, 12, 15], calibres: [0.66, 0.91, 0.81, 0.64], nailon: true },
            // Bajo tipo Jazz: 34", 20 trastes, cejuela de 38.
            bass4:   { trastes: 20, escala: 864, cejuela: 38, final: 60, calibres: [2.67, 2.16, 1.65, 1.14] },
            bass5:   { trastes: 24, escala: 864, cejuela: 45, final: 72, calibres: [3.30, 2.67, 2.16, 1.65, 1.14] },
            // Guitarra tipo Strat: 25,5", 22 trastes.
            guitar6: { trastes: 22, escala: 648, cejuela: 43, final: 56, calibres: [1.17, 0.91, 0.66, 0.43, 0.33, 0.25] },
            guitar7: { trastes: 24, escala: 648, cejuela: 48, final: 64, calibres: [1.37, 1.17, 0.91, 0.66, 0.43, 0.33, 0.25] },
            guitar8: { trastes: 24, escala: 686, cejuela: 55, final: 73, calibres: [1.88, 1.37, 1.17, 0.91, 0.66, 0.43, 0.33, 0.25] }
        };

        /* 0.11 · tercera vuelta · El «?» de ayuda: un botón que despliega un
         * menú hacia arriba (`.k8-ayuda`). Era sólo del Taller; ahora también
         * lo lleva Canción. Cada opción: { icono, label, kbd?, hacer }. */
        function MenuAyuda({ opciones, className }) {
            const [abierto, setAbierto] = useState(false);
            return (
                <div class={className || "k11-menu-ayuda"}>
                    <BotonIcono icono="ayuda" etiqueta="Ayuda" activo={abierto} onClick={() => setAbierto(v => !v)} variante="borde" extra={{ "aria-haspopup": "menu", "aria-expanded": abierto }} />
                    {abierto && (
                        <React.Fragment>
                            <div class="fixed inset-0 z-40" onClick={() => setAbierto(false)} aria-hidden="true" />
                            <div class="k8-ayuda" role="menu" aria-label="Ayuda" onKeyDown={(e) => { if (e.key === "Escape") setAbierto(false); }}>
                                {opciones.map((o, i) => (
                                    <button key={o.label} type="button" role="menuitem" class="k8-ayuda__opcion" autoFocus={i === 0} onClick={() => { setAbierto(false); o.hacer(); }}>
                                        <Icono nombre={o.icono} />
                                        <span>{o.label}</span>
                                        {o.kbd && <kbd>{o.kbd}</kbd>}
                                    </button>
                                ))}
                            </div>
                        </React.Fragment>
                    )}
                </div>
            );
        }

        /* Tercera vuelta de la 0.11: `largo` (px) fija lo que mide el riel.
         * Con el diagrama en horizontal el mini-mástil iba a lo ancho del
         * diagrama, así que crecía y encogía con los trastes; ahora la mesa le
         * pasa el largo que tendría el diagrama con 7. */
        function VentanaMastil({ inicio, cuantos, onCambiar, instrumento, orientacion = "vertical", className, largo: largoFijo }) {
            const vertical = orientacion === "vertical";
            const fin = inicio + cuantos - 1;
            const m = MASTILES[instrumento] || MASTILES.guitar6;
            const trastes = Math.min(MAX_FRET, m.trastes);
            // Si la ventana ya se pasa del último traste (venía de otro
            // instrumento, o con «]»), el mástil crece para enseñarla entera.
            const total = Math.max(trastes, fin);
            const rielRef = useRef(null);
            const arrastre = useRef(null);
            const antes = useRef(null);

            /* Proporciones de un mástil de verdad. Los trastes siguen la regla
             * del temperamento igual: el traste f está a 1 − 2^(−f/12) del
             * largo de la cuerda, así que cada uno es un 5,6 % más corto que
             * el anterior y el 12 cae a mitad de cuerda. El grosor sale del
             * largo y de las medidas del instrumento: un ukelele es rechoncho
             * (≈6 veces más largo que ancho), un bajo, larguísimo (≈12). */
            const largoMm = m.escala * (1 - Math.pow(2, -total / 12));
            const LARGO_SOBRE_ANCHO = largoMm / ((m.cejuela + m.final) / 2);
            const K = 1 - Math.pow(2, -total / 12);
            const enLargo = (f) => (1 - Math.pow(2, -f / 12)) / K;          // traste → 0..1
            const trasteContinuo = (t) => -12 * Math.log2(1 - Math.min(1, Math.max(0, t)) * K);
            const pct = (f) => `${enLargo(f) * 100}%`;
            const fraccion = (ev) => {
                const r = rielRef.current.getBoundingClientRect();
                return vertical ? (ev.clientY - r.top) / r.height : (ev.clientX - r.left) / r.width;
            };
            const trasteEn = (ev) => Math.max(1, Math.min(total, Math.floor(trasteContinuo(fraccion(ev))) + 1));

            // El grosor sigue al largo, que lo pone el hueco disponible.
            const [grosor, setGrosor] = useState(40);
            useLayoutEffect(() => {
                const el = rielRef.current;
                if (!el || typeof ResizeObserver === "undefined") return;
                const medir = () => {
                    const largo = vertical ? el.clientHeight : el.clientWidth;
                    if (largo) setGrosor(Math.round(Math.min(72, Math.max(26, largo / LARGO_SOBRE_ANCHO))));
                };
                const ro = new ResizeObserver(medir);
                ro.observe(el);
                medir();
                return () => ro.disconnect();
            }, [vertical, LARGO_SOBRE_ANCHO]);

            /* Las cuerdas: líneas de la cejuela al final, que se abren con el
             * mástil. La más grave a la izquierda (como en el diagrama) o, en
             * horizontal, abajo. El grosor es el calibre a escala, exagerado
             * para que las finas se vean. */
            const cono = (1 - m.cejuela / m.final) / 2;                       // lo que se estrecha cada lado
            const nCuerdas = m.calibres.length;
            const pxPorMm = grosor / m.final;
            const cuerdas = m.calibres.map((cal, i) => {
                const u = nCuerdas === 1 ? 0.5 : i / (nCuerdas - 1);
                const margenCejuela = 3.5 / m.cejuela, margenFinal = 4.5 / m.final;
                const enCejuela = cono + (1 - 2 * cono) * (margenCejuela + (1 - 2 * margenCejuela) * u);
                const enFinal = margenFinal + (1 - 2 * margenFinal) * u;
                return { a: enCejuela * 100, b: enFinal * 100, w: Math.max(0.7, cal * pxPorMm * (m.nailon ? 1.5 : 2.2)) };
            });
            const pedir = (i, n) => {
                n = Math.min(clampNumFrets(n), Math.max(MIN_NUM_FRETS, trastes));
                i = Math.max(MIN_FRET, Math.min(Math.max(MIN_FRET, trastes - n + 1), Math.round(i)));
                if (i !== inicio || n !== cuantos) onCambiar(i, n);
            };

            const alBajar = (ev) => {
                if (ev.button !== undefined && ev.button !== 0) return;
                const asa = ev.target.dataset && ev.target.dataset.asa;
                const enVentana = ev.target.closest && ev.target.closest(".k9-lupa__ventana");
                if (!enVentana) {
                    pedir(trasteEn(ev) - Math.floor(cuantos / 2), cuantos);
                    return;
                }
                ev.preventDefault();
                rielRef.current.setPointerCapture(ev.pointerId);
                arrastre.current = { asa, desde: trasteContinuo(fraccion(ev)), inicio, cuantos };
            };
            const alMover = (ev) => {
                const a = arrastre.current;
                if (!a) return;
                // En trastes y no en píxeles: cerca de la cejuela un traste mide más.
                const d = Math.round(trasteContinuo(fraccion(ev)) - a.desde);
                if (a.asa === "fin") pedir(a.inicio, a.cuantos + d);
                else if (a.asa === "inicio") {
                    // El otro extremo se queda quieto.
                    const finFijo = a.inicio + a.cuantos - 1;
                    const i = Math.max(MIN_FRET, Math.min(finFijo - MIN_NUM_FRETS + 1, a.inicio + d));
                    pedir(i, finFijo - i + 1);
                } else pedir(a.inicio + d, a.cuantos);
            };
            const alSoltar = () => { arrastre.current = null; };

            const masteEntero = () => {
                if (antes.current) { const v = antes.current; antes.current = null; pedir(v.inicio, v.cuantos); }
                else { antes.current = { inicio, cuantos }; pedir(MIN_FRET, trastes); }
            };

            const alTeclear = (e) => {
                const atras = vertical ? "ArrowUp" : "ArrowLeft";
                const alante = vertical ? "ArrowDown" : "ArrowRight";
                let d = 0;
                if (e.key === atras) d = -1;
                else if (e.key === alante) d = 1;
                else if (e.key === "Home") { e.preventDefault(); pedir(MIN_FRET, cuantos); return; }
                else if (e.key === "End") { e.preventDefault(); pedir(trastes, cuantos); return; }
                else if (e.key === "Enter") { e.preventDefault(); masteEntero(); return; }
                if (!d) return;
                e.preventDefault();
                e.stopPropagation();
                if (e.shiftKey) pedir(inicio, cuantos + d);
                else pedir(inicio + d, cuantos);
            };

            const lado = vertical ? "top" : "left";
            const largo = vertical ? "height" : "width";
            const marcasTrastes = [];
            const numeros = [];
            for (let f = 1; f < total; f++) marcasTrastes.push(<span key={"t" + f} class="k9-lupa__traste" style={{ [lado]: pct(f) }} />);
            (m.incrustaciones || INCRUSTACIONES).filter(f => f <= total).forEach(f => {
                const centro = `${((enLargo(f - 1) + enLargo(f)) / 2) * 100}%`;
                const doble = f % 12 === 0;
                marcasTrastes.push(<span key={"p" + f} class={`k9-lupa__punto${doble ? " k9-lupa__punto--doble" : ""}`} style={{ [lado]: centro }} />);
                if (f < total) numeros.push(<span key={"n" + f} class="k9-lupa__num" style={{ [lado]: centro }}>{f}</span>);
            });

            return (
                <div class={`k9-lupa k9-lupa--${orientacion}${largoFijo ? " k9-lupa--fija" : ""} ${className || ""}`}>
                    <span class="k-label k-text-xs">Mástil</span>
                    <div
                        ref={rielRef}
                        class="k9-lupa__riel"
                        style={{ [vertical ? "width" : "height"]: `${grosor}px`, ...(largoFijo ? { flex: `0 0 ${largoFijo}px` } : {}) }}
                        onPointerDown={alBajar}
                        onPointerMove={alMover}
                        onPointerUp={alSoltar}
                        onPointerCancel={alSoltar}
                        onDoubleClick={masteEntero}
                        title="Arrastra la ventana · estira sus asas · doble clic: mástil entero"
                    >
                        {/* La madera va recortada en trapecio; la ventana, fuera
                            del recorte, para que no se corte con ella. */}
                        <div class={`k9-lupa__madera${m.nailon ? " k9-lupa__madera--nailon" : ""}`} style={{ "--k9-cono": `${cono * 100}%` }}>
                            <span class="k9-lupa__cejuela" />
                            {marcasTrastes}
                            <svg class="k9-lupa__cuerdas" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
                                {cuerdas.map((c, i) => vertical
                                    ? <line key={i} x1={c.a} y1="0" x2={c.b} y2="100" strokeWidth={c.w} vectorEffect="non-scaling-stroke" />
                                    : <line key={i} x1="0" y1={100 - c.a} x2="100" y2={100 - c.b} strokeWidth={c.w} vectorEffect="non-scaling-stroke" />)}
                            </svg>
                        </div>
                        {numeros}
                        <div
                            class="k9-lupa__ventana"
                            style={{ [lado]: pct(inicio - 1), [largo]: `${(enLargo(fin) - enLargo(inicio - 1)) * 100}%` }}
                            role="slider"
                            tabIndex={0}
                            aria-label="Ventana del mástil"
                            aria-orientation={orientacion}
                            aria-valuemin={MIN_FRET}
                            aria-valuemax={trastes}
                            aria-valuenow={inicio}
                            aria-valuetext={`Trastes ${inicio} a ${fin}, ${cuantos} trastes. Flechas: mover; Mayúsculas y flechas: ver más o menos; Intro: mástil entero.`}
                            onKeyDown={alTeclear}
                        >
                            <span class="k9-lupa__asa k9-lupa__asa--inicio" data-asa="inicio" />
                            <span class="k9-lupa__asa k9-lupa__asa--fin" data-asa="fin" />
                        </div>
                    </div>
                    <div class="k9-lupa__dato">
                        <span class="k-value">{inicio}–{fin}</span>
                        <span class="k-text-xs">{cuantos} trastes</span>
                    </div>
                </div>
            );
        }

