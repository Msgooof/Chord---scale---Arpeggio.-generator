/* ==========================================================================
 * KHARO STUDIO — NÚCLEO DE LOS EJERCICIOS (0.18, pulido en la 0.20)
 *
 * 0.20: METAS (los objetivos de estudio), ruta(meta) = lo que sirve a una
 * meta de básico a avanzado, siguiente(ej, logrado, meta) = el escalón que
 * toca después, e INICIO = por dónde empezar sin progreso.
 * ==========================================================================
 *
 * Funciones puras, como banda-core.js: sin React, sin sonido y sin tocar el
 * DOM. Se carga después de banda-core.js y se expone como
 * `window.EjerciciosKharo`.
 *
 * Un ejercicio es DATOS: qué toca la banda, en qué tonos, y qué enseña el
 * mástil en cada acorde. La biblioteca de abajo está escrita con el mismo
 * formato que usará el creador de ejercicios cuando exista.
 *
 *   {
 *     id, familia, titulo, nivel (1–3),
 *     objetivo,          una frase: para qué sirve
 *     logro,             «Lo tienes cuando…»: el criterio para darlo por hecho
 *     metas: [...],      a qué objetivos de estudio sirve (ver la skill
 *                        .claude/skills/kharo-ejercicios/references/objetivos.md)
 *     pasos: [...],      cómo se hace, en tres o cuatro frases
 *     porque,            la razón, corta
 *     banda: {
 *       progresion,      id de BandaCore.PROGRESIONES …
 *       acordes, modo,   … o una propia: [[grado, calidad, pulsos], …]
 *       estilo, tempo, formacion,
 *       tonos,           "fijo" | "cuartas" | "semitono" | "azar"
 *       tono,            la tónica de partida (0 = Do)
 *       porTono          cuántas vueltas en cada tono (1 si no se dice)
 *     },
 *     vista: { tipo, … } qué se dibuja (ver `vistas()`)
 *     tempoMeta: { hasta, paso }   «Subir el tempo»: paso BPM por vuelta
 *     ayuda: "siempre" | "apaga"   si la ayuda del mástil se va apagando
 *   }
 *
 * Tipos de vista:
 *   voicing   una forma por acorde (drop 2, drop 3, drop 2 y 4, cerrado o
 *             tríada) en un juego de cuerdas, encadenadas con la conducción
 *             de voces más corta («cerca») o en la misma inversión («misma»).
 *   arpegio   todas las notas del acorde dentro de una zona del mástil.
 *   guias     solo la 3ª y la 7ª de cada acorde, en la zona.
 *   objetivo  una sola nota del acorde (la 3ª, la 7ª, la raíz) en la zona.
 *   escala    una escala en la zona; las notas del acorde, resaltadas.
 *   ritmo     sin mástil: el rasgueo, casilla por casilla.
 *   oido      sin mástil: el acorde se esconde hasta su último pulso.
 *
 * Unidades: MIDI para alturas; `s` = cuerda (0 = la más grave); `f` = traste.
 * ========================================================================== */

(function (global) {
    "use strict";

    const BC = global.BandaCore;
    const mod12 = (n) => ((n % 12) + 12) % 12;
    const GRADOS = ["1", "b2", "2", "b3", "3", "4", "b5", "5", "b6", "6", "b7", "7"];
    const CICLO_CUARTAS = [0, 5, 10, 3, 8, 1, 6, 11, 4, 9, 2, 7];

    /* --- Las notas de cada calidad, en cuatro y en tres voces ---------------- *
     * Las calidades de la banda con novena se tocan aquí sin ella: un drop
     * tiene cuatro voces y una tríada, tres. */
    const CUATRO = {
        maj7: [0, 4, 7, 11], "7": [0, 4, 7, 10], m7: [0, 3, 7, 10], m7b5: [0, 3, 6, 10],
        dim7: [0, 3, 6, 9], m6: [0, 3, 7, 9], "6": [0, 4, 7, 9], "7sus4": [0, 5, 7, 10],
        "7b9": [0, 4, 7, 10], "9": [0, 4, 7, 10], m9: [0, 3, 7, 10], maj9: [0, 4, 7, 11], "69": [0, 4, 7, 9],
        "": [0, 4, 7, 11], m: [0, 3, 7, 10], sus4: [0, 5, 7, 10], "5": [0, 7, 12, 19]
    };
    const TRES = {
        "": [0, 4, 7], m: [0, 3, 7], sus4: [0, 5, 7], "5": [0, 7, 12],
        maj7: [0, 4, 7], "7": [0, 4, 7], m7: [0, 3, 7], m7b5: [0, 3, 6], dim7: [0, 3, 6],
        m6: [0, 3, 7], "6": [0, 4, 7], "7sus4": [0, 5, 7], "7b9": [0, 4, 7], "9": [0, 4, 7],
        m9: [0, 3, 7], maj9: [0, 4, 7], "69": [0, 4, 7]
    };
    // El grado de un intervalo dentro de su acorde (el ♭♭7 del disminuido no es una 6ª).
    function grado(semi, calidad) {
        const s = mod12(semi);
        if (calidad === "dim7" && s === 9) return "bb7";
        return GRADOS[s];
    }

    /* --- Las formas (voicings) --------------------------------------------- */

    // `bajan`: qué voces (desde arriba, 1 = la más aguda) bajan una octava.
    // `saltos`: la distancia en cuerdas entre voces vecinas.
    const VOCES = {
        triada: { nombre: "Tríada", bajan: [], saltos: [1, 1], notas: 3 },
        cerrado: { nombre: "Cerrado", bajan: [], saltos: [1, 1, 1], notas: 4 },
        drop2: { nombre: "Drop 2", bajan: [2], saltos: [1, 1, 1], notas: 4 },
        drop3: { nombre: "Drop 3", bajan: [3], saltos: [2, 1, 1], notas: 4 },
        drop24: { nombre: "Drop 2 y 4", bajan: [2, 4], saltos: [1, 2, 1], notas: 4 }
    };

    function juegosDe(voz, nCuerdas) {
        const t = VOCES[voz], js = [];
        for (let s0 = 0; s0 < nCuerdas; s0++) {
            const c = [s0];
            t.saltos.forEach(d => c.push(c[c.length - 1] + d));
            if (c[c.length - 1] < nCuerdas) js.push(c);
        }
        return js;
    }
    // «agudas» = el juego más alto; «graves» = el más bajo; «medias» = el de en medio.
    function elegirJuego(voz, cuerdas, nCuerdas) {
        const js = juegosDe(voz, nCuerdas);
        if (!js.length) return null;
        if (typeof cuerdas === "number") return js[Math.max(0, Math.min(js.length - 1, cuerdas))];
        if (cuerdas === "graves") return js[0];
        if (cuerdas === "medias") return js[Math.max(0, js.length - 2)];   // las de debajo de las agudas
        return js[js.length - 1];
    }
    const nombreJuego = (juego, nCuerdas) => juego.map(s => nCuerdas - s).join("·");

    // Las inversiones cerradas y, con `bajan`, su drop. De grave a agudo.
    function vocesDe(iv, voz) {
        const t = VOCES[voz], n = iv.length;
        return iv.map((_, k) => {
            const cerr = iv.map((__, j) => { const tono = (k + j) % n; return { semi: iv[tono] + (k + j >= n ? 12 : 0), tono }; });
            return cerr.map((v, i) => (t.bajan.includes(n - i) ? { ...v, semi: v.semi - 12 } : v)).sort((a, b) => a.semi - b.semi);
        });
    }

    /* Todas las formas de un acorde en UN juego de cuerdas (voz i = cuerda
     * juego[i]) que caben en la mano: cuatro trastes como mucho. */
    function formasEn({ raiz, calidad, voz, juego, bases, hasta = 15 }) {
        const iv = (VOCES[voz].notas === 3 ? TRES : CUATRO)[calidad] || CUATRO.maj7;
        const out = [], vistos = new Set();
        vocesDe(iv, voz).forEach(voces => {
            const bajo = voces[0], pcB = mod12(raiz + bajo.semi);
            for (let f0 = 0; f0 <= hasta; f0++) {
                if (mod12(bases[juego[0]] + f0) !== pcB) continue;
                const mB = bases[juego[0]] + f0;
                const pos = voces.map((v, i) => {
                    const midi = mB + v.semi - bajo.semi;
                    return { s: juego[i], f: midi - bases[juego[i]], midi, grado: grado(iv[v.tono], calidad) };
                });
                if (pos.some(p => p.f < 0 || p.f > hasta)) continue;
                const pis = pos.filter(p => p.f > 0).map(p => p.f);
                if (pis.length && Math.max(...pis) - Math.min(...pis) > 4) continue;
                const id = pos.map(p => p.s + ":" + p.f).join(",");
                if (vistos.has(id)) continue;
                vistos.add(id);
                out.push({ id, pos, inv: bajo.tono, desde: pis.length ? Math.min(...pis) : 0, hasta: pis.length ? Math.max(...pis) : 0 });
            }
        });
        return out.sort((a, b) => a.desde - b.desde);
    }
    const centro = (f) => f.pos.reduce((t, p) => t + p.f, 0) / f.pos.length;
    // Cuánto se mueven las voces (en semitonos) de una forma a otra.
    const movimiento = (a, b) => a.pos.reduce((t, p, i) => t + Math.abs((b.pos[i] ? b.pos[i].midi : p.midi) - p.midi), 0);

    /* Una forma por acorde. «cerca»: el camino de menos movimiento
     * (programación dinámica sobre toda la lista). «misma»: la inversión del
     * primero, lo más cerca posible de la anterior en el mástil. Los acordes
     * que no tienen forma quedan en null y no cortan el camino. */
    function encadenar(listas, { guia = "cerca", zona = 6 } = {}) {
        const n = listas.length;
        const cerca0 = (f) => Math.abs(centro(f) - zona);
        if (guia === "misma") {
            const out = [];
            let inv = null, prev = null;
            listas.forEach(l => {
                if (!l.length) { out.push(null); return; }
                let cand = inv === null ? l : l.filter(f => f.inv === inv);
                if (!cand.length) cand = l;
                const ref = prev ? centro(prev) : zona;
                const f = cand.slice().sort((a, b) => Math.abs(centro(a) - ref) - Math.abs(centro(b) - ref))[0];
                if (inv === null) inv = f.inv;
                out.push(f); prev = f;
            });
            return out;
        }
        const idx = []; listas.forEach((l, i) => { if (l.length) idx.push(i); });
        if (!idx.length) return listas.map(() => null);
        let coste = listas[idx[0]].map(f => cerca0(f) * 0.8);
        const atras = [listas[idx[0]].map(() => -1)];
        for (let q = 1; q < idx.length; q++) {
            const A = listas[idx[q - 1]], B = listas[idx[q]], nc = [], na = [];
            B.forEach(b => {
                let m = Infinity, mi = 0;
                A.forEach((a, i) => { const c = coste[i] + movimiento(a, b) + 0.15 * Math.abs(centro(a) - centro(b)); if (c < m) { m = c; mi = i; } });
                nc.push(m); na.push(mi);
            });
            coste = nc; atras.push(na);
        }
        let j = coste.indexOf(Math.min(...coste));
        const elegidas = [];
        for (let q = idx.length - 1; q >= 0; q--) { elegidas.unshift(listas[idx[q]][j]); j = atras[q][j]; }
        const out = listas.map(() => null);
        idx.forEach((i, q) => { out[i] = elegidas[q]; });
        return out;
    }

    /* --- Las escalas ---------------------------------------------------------- */
    // La escala de cada acorde cuando el ejercicio dice «porAcorde».
    const ESCALA_DEL_ACORDE = {
        maj7: "major", maj9: "major", "6": "major", "69": "major", "": "major",
        m7: "dorian", m9: "dorian", m: "dorian", m6: "melodic_minor",
        "7": "mixolydian", "9": "mixolydian", "7sus4": "mixolydian", "7b9": "harmonic_minor_5",
        m7b5: "locrian", dim7: "diminished", sus4: "mixolydian", "5": "pentatonic_minor"
    };
    function intervalosEscala(id) {
        if (id === "harmonic_minor_5") return [0, 1, 4, 5, 7, 8, 10];   // el 5.º modo de la menor armónica
        return (BC.INTERVALOS_ESCALA && BC.INTERVALOS_ESCALA[id]) || [0, 2, 4, 5, 7, 9, 11];
    }
    const NOMBRE_ESCALA = {
        major: "mayor", minor: "menor natural", dorian: "dórica", mixolydian: "mixolidia", lydian: "lidia",
        phrygian: "frigia", locrian: "locria", melodic_minor: "menor melódica", harmonic_minor: "menor armónica",
        harmonic_minor_5: "mixolidia ♭9 ♭13", pentatonic_major: "pentatónica mayor", pentatonic_minor: "pentatónica menor",
        blues: "de blues", diminished: "disminuida"
    };

    /* --- El plan: qué toca la banda, acorde por acorde ------------------------ */

    function azar(semilla) {
        let s = (semilla >>> 0) || 1;
        return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
    }
    function progresionDe(ej) {
        const b = ej.banda;
        if (b.acordes) return { id: ej.id, nombre: b.nombre || ej.titulo, modo: b.modo || "mayor", estilo: b.estilo, acordes: b.acordes };
        return BC.progresion(b.progresion);
    }
    function tonosDe(ej, { tono, semilla } = {}) {
        const b = ej.banda, t0 = mod12(tono === undefined || tono === null ? (b.tono || 0) : tono);
        if (b.tonos === "cuartas") { const i = CICLO_CUARTAS.indexOf(t0); return CICLO_CUARTAS.map((_, k) => CICLO_CUARTAS[(i + k) % 12]); }
        if (b.tonos === "semitono") return Array.from({ length: 12 }, (_, k) => mod12(t0 + k));
        if (b.tonos === "azar") {
            const r = azar(semilla || 7), l = Array.from({ length: 12 }, (_, k) => k);
            for (let i = l.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [l[i], l[j]] = [l[j], l[i]]; }
            return l;
        }
        return [t0];
    }
    /* Los acordes de toda la vuelta (todas las tonalidades seguidas), en el
     * formato de BandaCore.resolver, y lo que es cada uno dentro del ejercicio. */
    function plan(ej, opciones) {
        const prog = progresionDe(ej), tonos = tonosDe(ej, opciones || {}), porTono = ej.banda.porTono || 1;
        const acordes = [], info = [];
        let desde = 0;
        tonos.forEach((t, ti) => {
            for (let r = 0; r < porTono; r++) {
                BC.resolver(prog, t).forEach((a, k) => {
                    acordes.push({ ...a, desde });
                    info.push({ tono: t, ti, k, r });
                    desde += a.pulsos;
                });
            }
        });
        return { prog, tonos, acordes, info, n: prog.acordes.length, pulsos: desde };
    }
    const minutos = (p, tempo) => p.pulsos * 60 / tempo / 60;

    /* --- Lo que enseña el mástil en cada acorde -------------------------------- *
     * Devuelve, por acorde del plan, { notas: [{ s, f, midi, grado, fuerte }],
     * bajo: { s, f } | null }. `fuerte` = nota del acorde (las otras de la
     * escala van atenuadas); `bajo` = la nota que queda en «solo el bajo». */
    function enZona(pcs, zona, bases, hasta) {
        const [a, b] = zona, out = [];
        bases.forEach((base, s) => {
            for (let f = Math.max(0, a); f <= Math.min(hasta, b); f++) if (pcs.has(mod12(base + f))) out.push({ s, f, midi: base + f });
        });
        return out;
    }
    function vistas(ej, p, bases, hastaTraste) {
        const v = ej.vista || {}, nC = bases.length, hasta = Math.min(15, hastaTraste || 15);
        const zona = v.zona ? [v.zona[0], Math.min(hasta, v.zona[1])] : [0, hasta];
        if (v.tipo === "voicing") {
            const juego = elegirJuego(v.voz, v.cuerdas || "agudas", nC);
            if (!juego) return p.acordes.map(() => ({ notas: [], bajo: null, falta: true }));
            const listas = p.acordes.map(a => formasEn({ raiz: a.raiz, calidad: a.calidad, voz: v.voz, juego, bases, hasta }));
            const cadena = encadenar(listas, { guia: v.guia || "cerca", zona: v.centro || 6 });
            return cadena.map(f => (f ? { forma: f, juego, notas: f.pos.map(q => ({ ...q, fuerte: true })), bajo: { s: f.pos[0].s, f: f.pos[0].f } } : { notas: [], bajo: null, falta: true, juego }));
        }
        if (v.tipo === "arpegio" || v.tipo === "guias" || v.tipo === "objetivo") {
            return p.acordes.map(a => {
                const iv = (v.notas === "triada" ? TRES : CUATRO)[a.calidad] || a.intervalos;
                let elegidos = iv.map(i => ({ i, g: grado(i, a.calidad) }));
                if (v.tipo === "guias") elegidos = elegidos.filter(x => /3|7/.test(x.g));
                if (v.tipo === "objetivo") elegidos = elegidos.filter(x => x.g.replace(/[b#]/g, "") === String(v.grado || "3"));
                const porPc = new Map(elegidos.map(x => [mod12(a.raiz + x.i), x.g]));
                const notas = enZona(new Set(porPc.keys()), zona, bases, hasta).map(q => ({ ...q, grado: porPc.get(mod12(q.midi)), fuerte: true }));
                const raices = notas.filter(q => q.grado === "1");
                const bajo = (raices[0] || notas[0]) ? { s: (raices[0] || notas[0]).s, f: (raices[0] || notas[0]).f } : null;
                return { notas, bajo, zona };
            });
        }
        if (v.tipo === "escala") {
            return p.acordes.map((a, i) => {
                const t = p.info[i].tono;
                const id = v.escala === "porAcorde" ? (ESCALA_DEL_ACORDE[a.calidad] || "major") : v.escala;
                const raizEsc = v.escala === "porAcorde" ? a.raiz : mod12(t + (v.desdeTonica || 0));
                const pcs = new Set(intervalosEscala(id).map(x => mod12(raizEsc + x)));
                const delAcorde = new Set(a.intervalos.map(x => mod12(a.raiz + x)));
                const notas = enZona(pcs, zona, bases, hasta).map(q => ({ ...q, grado: grado(q.midi - a.raiz, a.calidad), fuerte: delAcorde.has(mod12(q.midi)) }));
                const r = notas.find(q => q.grado === "1");
                return { notas, bajo: r ? { s: r.s, f: r.f } : null, zona, escala: { id, raiz: raizEsc, nombre: NOMBRE_ESCALA[id] || id } };
            });
        }
        return p.acordes.map(() => ({ notas: [], bajo: null }));
    }

    /* --- Las familias ------------------------------------------------------- */
    const FAMILIAS = [
        { id: "drops", nombre: "Drops", color: "#2F9BFF", sub: "Acordes de cuatro voces, encadenados" },
        { id: "triadas", nombre: "Tríadas", color: "#7D96FF", sub: "Tres notas, tres cuerdas" },
        { id: "arpegios", nombre: "Arpegios", color: "#B57CF5", sub: "Las notas del acorde, una a una" },
        { id: "guias", nombre: "Notas guía", color: "#F2C230", sub: "La 3ª y la 7ª: lo que se oye al cambiar" },
        { id: "escalas", nombre: "Escalas", color: "#22C3D6", sub: "Una escala sobre la banda" },
        { id: "ritmo", nombre: "Ritmo", color: "#E5654B", sub: "La mano derecha" },
        { id: "oido", nombre: "Oído", color: "#3DBE8B", sub: "Reconocer lo que suena" }
    ];

    /* --- La biblioteca --------------------------------------------------------- */
    const VOZ_CERCA = "Mira el compás que viene: casi siempre basta con mover uno o dos dedos.";
    const BIBLIOTECA = [
        // --- Drops
        { id: "drops-ii-v-i-agudas", familia: "drops", nivel: 1,
          titulo: "ii–V–I en drop 2, cuerdas agudas",
          objetivo: "Encadenar los tres acordes moviendo la mano lo menos posible.",
          logro: "Cuatro vueltas seguidas a 140 sin pararte en ningún cambio.",
          metas: ["acompanamiento", "conduccion-voces"],
          pasos: ["Toca cada acorde una vez por pulso, como una guitarra de jazz.", VOZ_CERCA, "Cuando salga sin mirar, sube el tempo."],
          porque: "El drop 2 en las cuatro cuerdas agudas es la forma de acompañar más usada en el jazz: suena abierta y deja sitio al bajo.",
          banda: { progresion: "ii-v-i", estilo: "swing", tempo: 100, formacion: "ritmica", tonos: "fijo", tono: 0 },
          vista: { tipo: "voicing", voz: "drop2", cuerdas: "agudas", guia: "cerca", centro: 6 },
          tempoMeta: { hasta: 180, paso: 4 } },
        { id: "drops-ii-v-i-12", familia: "drops", nivel: 2,
          titulo: "ii–V–I en drop 2, en las doce",
          objetivo: "Encadenar el mismo ii–V–I en las cuerdas del medio, recorriendo las doce tonalidades por cuartas.",
          logro: "Las doce tonalidades seguidas a 120 sin que la banda te deje atrás.",
          metas: ["acompanamiento", "doce-tonos"],
          pasos: ["Cada vuelta, la tonalidad sube una cuarta: el I de una se parece al ii de la siguiente.", VOZ_CERCA, "Si una tonalidad se atasca, para y repítela con «Tono» fijo."],
          porque: "Tocar en las doce obliga a pensar en formas y grados, no en trastes aprendidos de memoria.",
          banda: { progresion: "ii-v-i", estilo: "swing", tempo: 96, formacion: "ritmica", tonos: "cuartas", tono: 7 },
          vista: { tipo: "voicing", voz: "drop2", cuerdas: "medias", guia: "cerca", centro: 6 },
          tempoMeta: { hasta: 160, paso: 4 } },
        { id: "drops-drop3", familia: "drops", nivel: 2,
          titulo: "Drop 3 con el bajo en la sexta",
          objetivo: "Acompañar el turnaround con el bajo separado del resto de las voces.",
          logro: "Cuatro vueltas a 140 con el bajo de la sexta sonando por encima de las otras voces.",
          metas: ["acompanamiento", "conduccion-voces"],
          pasos: ["La nota de la sexta cuerda es el bajo: que suene un poco más.", "Las otras tres van juntas en las cuerdas 4, 3 y 2.", VOZ_CERCA],
          porque: "El drop 3 deja un hueco entre el bajo y las demás voces: el bajo se oye aparte, como si lo tocara otro.",
          banda: { progresion: "turnaround", estilo: "swing", tempo: 110, formacion: "ritmica", tonos: "fijo", tono: 7 },
          vista: { tipo: "voicing", voz: "drop3", cuerdas: "graves", guia: "cerca", centro: 5 },
          tempoMeta: { hasta: 180, paso: 4 } },
        { id: "drops-misma-inversion", familia: "drops", nivel: 2,
          titulo: "Una inversión por todo el mástil",
          objetivo: "Tocar los cuatro acordes del turnaround con la misma inversión, subiendo y bajando por el mástil.",
          logro: "Dos vueltas a 110 llegando a tiempo a cada acorde sin cambiar de inversión.",
          metas: ["mapa-mastil", "acompanamiento"],
          pasos: ["Fíjate en qué nota va en el bajo: es la misma en los cuatro acordes.", "Los saltos son grandes: muévete en el último pulso del compás.", "Después prueba el ejercicio «ii–V–I en drop 2» y compara lo poco que se mueve la mano."],
          porque: "Para elegir la forma más cercana primero hay que saber dónde está cada inversión.",
          banda: { progresion: "turnaround", estilo: "bossa", tempo: 90, formacion: "ritmica", tonos: "fijo", tono: 0 },
          vista: { tipo: "voicing", voz: "drop2", cuerdas: "agudas", guia: "misma", centro: 4 },
          tempoMeta: { hasta: 140, paso: 4 } },
        { id: "drops-menor", familia: "drops", nivel: 2,
          titulo: "ii–V–i menor en drop 2",
          objetivo: "Encadenar el ii–V–i menor en drop 2: semidisminuido, dominante y menor con sexta.",
          logro: "Cuatro vueltas a 130 sin pararte, con la ♭5 del ii sonando clara.",
          metas: ["acompanamiento", "conduccion-voces"],
          pasos: ["El m7♭5 se parece al m7: solo baja la quinta.", "En el V, la 3ª sube medio tono hacia la tónica.", VOZ_CERCA],
          porque: "La cadencia menor cambia dos notas respecto a la mayor: la ♭5 del ii y la 3ª menor del i. Verlas en la forma es la manera rápida.",
          banda: { progresion: "ii-v-i-menor", estilo: "swing", tempo: 96, formacion: "ritmica", tonos: "fijo", tono: 2 },
          vista: { tipo: "voicing", voz: "drop2", cuerdas: "medias", guia: "cerca", centro: 6 },
          tempoMeta: { hasta: 160, paso: 4 } },
        { id: "drops-memoria", familia: "drops", nivel: 2,
          titulo: "Drop 2 de memoria",
          objetivo: "Encadenar el ii–V–I sin mirar mientras la ayuda del mástil se apaga poco a poco.",
          logro: "Dos vueltas seguidas a 120 con el mástil apagado del todo.",
          metas: ["memoria", "acompanamiento"],
          pasos: ["Las primeras vueltas el mástil lo enseña todo.", "Cada dos vueltas enseña menos: sin grados, solo el bajo y, al final, nada.", "Si te pierdes, pulsa «Ver» y vuelve a empezar."],
          porque: "Mientras miras la pantalla no estás escuchando. El objetivo es que la forma esté en la mano.",
          banda: { progresion: "ii-v-i", estilo: "swing", tempo: 100, formacion: "ritmica", tonos: "fijo", tono: 5 },
          vista: { tipo: "voicing", voz: "drop2", cuerdas: "agudas", guia: "cerca", centro: 7 },
          ayuda: "apaga", tempoMeta: { hasta: 160, paso: 4 } },
        { id: "drops-turnaround-12", familia: "drops", nivel: 3,
          titulo: "Turnaround en las doce",
          objetivo: "Encadenar I–vi–ii–V en drop 2, cuerdas agudas, en todas las tonalidades.",
          logro: "Las doce tonalidades seguidas a 140 sin parar la banda.",
          metas: ["acompanamiento", "doce-tonos"],
          pasos: ["La tonalidad sube una cuarta cada vuelta.", VOZ_CERCA, "Apunta las tonalidades que te cuestan y repítelas con «Tono» fijo."],
          porque: "El turnaround cierra muchísimos estándares: tenerlo en las doce es poder tocarlo en el tono que te pidan.",
          banda: { progresion: "turnaround", estilo: "swing", tempo: 110, formacion: "ritmica", tonos: "cuartas", tono: 0 },
          vista: { tipo: "voicing", voz: "drop2", cuerdas: "agudas", guia: "cerca", centro: 7 },
          tempoMeta: { hasta: 180, paso: 4 } },
        { id: "drops-blues-jazz", familia: "drops", nivel: 3,
          titulo: "Blues de jazz en drop 2",
          objetivo: "Acompañar los doce compases del blues de jazz, con el disminuido de paso y el turnaround final.",
          logro: "Tres vueltas del blues a 160 en negras, sin perder ningún cambio.",
          metas: ["acompanamiento", "vocabulario-estilo"],
          pasos: ["Toca en negras, sin acentos, como una guitarra rítmica.", "El ♯IV° une el IV con el I: solo se mueve una voz.", VOZ_CERCA],
          porque: "El blues de jazz junta casi todo lo que hay que saber de acordes de cuatro voces en doce compases.",
          banda: { progresion: "blues-jazz", estilo: "swing", tempo: 120, formacion: "ritmica", tonos: "fijo", tono: 5 },
          vista: { tipo: "voicing", voz: "drop2", cuerdas: "medias", guia: "cerca", centro: 6 },
          tempoMeta: { hasta: 200, paso: 4 } },
        { id: "drops-24-bossa", familia: "drops", nivel: 3,
          titulo: "Drop 2 y 4 en bossa",
          objetivo: "Acompañar la bossa con voces abiertas: el bajo en la sexta y el resto separado.",
          logro: "Cuatro vueltas a 130 sin parar el patrón de bossa en los cambios.",
          metas: ["acompanamiento", "vocabulario-estilo"],
          pasos: ["Toca el patrón de la bossa con el pulgar en el bajo y los dedos en las otras tres.", "Las formas se abren mucho: prepara la mano antes del cambio.", VOZ_CERCA],
          porque: "El drop 2 y 4 suena a piano: muy abierto. Sobre la bossa deja sitio al bajo y a la melodía.",
          banda: { progresion: "bossa", estilo: "bossa", tempo: 110, formacion: "ritmica", tonos: "fijo", tono: 0 },
          vista: { tipo: "voicing", voz: "drop24", cuerdas: "graves", guia: "cerca", centro: 5 },
          tempoMeta: { hasta: 150, paso: 4 } },

        // --- Tríadas
        { id: "triadas-pop-agudas", familia: "triadas", nivel: 1,
          titulo: "La progresión del pop en tres cuerdas",
          objetivo: "Encadenar I–V–vi–IV con tríadas en las cuerdas 3, 2 y 1, sin saltar por el mástil.",
          logro: "Cuatro vueltas a 120 moviendo como mucho dos dedos en cada cambio.",
          metas: ["acompanamiento", "conduccion-voces"],
          pasos: ["Rasguea solo las tres cuerdas agudas.", VOZ_CERCA, "Cuando salga, cambia el rasgueo: negras, corcheas, arpegio."],
          porque: "Con tríadas pequeñas se acompaña sin pisar al bajo ni a la otra guitarra.",
          banda: { progresion: "pop-axis", estilo: "pop", tempo: 92, formacion: "ritmica", tonos: "fijo", tono: 7 },
          vista: { tipo: "voicing", voz: "triada", cuerdas: "agudas", guia: "cerca", centro: 6 },
          tempoMeta: { hasta: 140, paso: 4 } },
        { id: "triadas-pop-medias", familia: "triadas", nivel: 2,
          titulo: "Tríadas en las cuerdas del medio, en las doce",
          objetivo: "Tocar la misma progresión en las cuerdas 4, 3 y 2, recorriendo las doce tonalidades.",
          logro: "Las doce tonalidades seguidas a 110 en las cuerdas del medio.",
          metas: ["conduccion-voces", "doce-tonos"],
          pasos: ["Cada vuelta, la tonalidad sube una cuarta.", VOZ_CERCA, "Di en voz alta el grado de cada acorde mientras lo tocas."],
          porque: "Cada juego de cuerdas tiene sus formas. Las del medio son las que más cuestan y las que más se usan.",
          banda: { progresion: "pop-axis", estilo: "pop", tempo: 88, formacion: "ritmica", tonos: "cuartas", tono: 0 },
          vista: { tipo: "voicing", voz: "triada", cuerdas: "medias", guia: "cerca", centro: 6 },
          tempoMeta: { hasta: 130, paso: 4 } },
        { id: "triadas-misma", familia: "triadas", nivel: 1,
          titulo: "Una tríada, tres sitios",
          objetivo: "Tocar I–IV–V–IV con la tríada siempre en la misma inversión: la forma no cambia, cambia el traste.",
          logro: "Cuatro vueltas a 130 deslizando la misma forma sin mirar dónde cae.",
          metas: ["mapa-mastil"],
          pasos: ["Aprende la forma del primer acorde.", "Para los demás, desliza la misma forma por el mástil.", "Luego haz «La progresión del pop en tres cuerdas» y compara."],
          porque: "Es la manera más rápida de saber dónde está cada inversión antes de encadenarlas.",
          banda: { progresion: "tres-acordes", estilo: "rock", tempo: 100, formacion: "ritmica", tonos: "fijo", tono: 9 },
          vista: { tipo: "voicing", voz: "triada", cuerdas: "agudas", guia: "misma", centro: 5 },
          tempoMeta: { hasta: 150, paso: 4 } },
        { id: "triadas-andaluza", familia: "triadas", nivel: 2,
          titulo: "Cadencia andaluza en tríadas",
          objetivo: "Bajar i–♭VII–♭VI–V por las cuerdas agudas con tríadas cercanas.",
          logro: "Cuatro vueltas a 120 con la voz de arriba bajando nota a nota.",
          metas: ["conduccion-voces", "vocabulario-estilo"],
          pasos: ["La voz de arriba baja nota a nota: síguela.", "En el V aparece la sensible (la 3ª mayor): que se oiga.", VOZ_CERCA],
          porque: "La andaluza es casi una escala que baja: las tríadas cercanas la hacen evidente.",
          banda: { progresion: "andaluza", estilo: "rock", tempo: 96, formacion: "ritmica", tonos: "fijo", tono: 9 },
          vista: { tipo: "voicing", voz: "triada", cuerdas: "agudas", guia: "cerca", centro: 5 },
          tempoMeta: { hasta: 140, paso: 4 } },
        { id: "triadas-menor", familia: "triadas", nivel: 2,
          titulo: "Pop en menor con tríadas",
          objetivo: "Encadenar i–♭VI–♭III–♭VII con tríadas en las cuerdas 4, 3 y 2.",
          logro: "Cuatro vueltas a 120 dejando sonar las notas que comparten dos acordes seguidos.",
          metas: ["conduccion-voces", "acompanamiento"],
          pasos: ["Toca en corcheas, con la mano suelta.", VOZ_CERCA, "Prueba a dejar sonar la nota que repiten dos acordes seguidos."],
          porque: "Las notas comunes entre acordes son las que dan la sensación de que la música fluye.",
          banda: { progresion: "menor-pop", estilo: "pop", tempo: 96, formacion: "ritmica", tonos: "fijo", tono: 4 },
          vista: { tipo: "voicing", voz: "triada", cuerdas: "medias", guia: "cerca", centro: 6 },
          tempoMeta: { hasta: 140, paso: 4 } },
        { id: "triadas-memoria", familia: "triadas", nivel: 3,
          titulo: "Tríadas del turnaround de memoria",
          objetivo: "Encadenar I–vi–ii–V con tríadas en las cuerdas 4, 3 y 2 mientras el mástil deja de ayudarte.",
          logro: "Dos vueltas seguidas a 120 con el mástil apagado del todo, moviendo como mucho dos dedos en cada cambio.",
          metas: ["memoria", "conduccion-voces"],
          pasos: ["Las primeras vueltas el mástil lo enseña todo; cada dos vueltas, enseña menos.",
                  "Antes de cada cambio, di en voz baja qué nota se queda: casi siempre hay una común.",
                  "Cuando salga en Do, cambia el tono con «Tono» y repite sin ayuda."],
          porque: "Con las tríadas cercanas en la mano acompañas sin pensar en formas, y te queda la cabeza para escuchar.",
          banda: { progresion: "turnaround", estilo: "bossa", tempo: 96, formacion: "ritmica", tonos: "fijo", tono: 0 },
          vista: { tipo: "voicing", voz: "triada", cuerdas: "medias", guia: "cerca", centro: 6 },
          ayuda: "apaga",
          tempoMeta: { hasta: 140, paso: 4 } },

        // --- Arpegios
        { id: "arp-blues", familia: "arpegios", nivel: 1,
          titulo: "Arpegios en el blues",
          objetivo: "Tocar las notas de cada acorde del blues sin salir de los trastes 4 a 8.",
          logro: "Tres vueltas del blues a 110 en corcheas sin salir de los trastes 4 a 8.",
          metas: ["control-melodico", "mapa-mastil"],
          pasos: ["Sube y baja por las notas del acorde que suena, en corcheas.", "Al cambiar de acorde, salta a la nota más cercana del nuevo.", "Empieza cada compás por una nota distinta."],
          porque: "Si las notas del acorde están en la mano, cualquier escala encima suena a algo.",
          banda: { progresion: "blues-12", estilo: "shuffle", tempo: 84, formacion: "trio", tonos: "fijo", tono: 9 },
          vista: { tipo: "arpegio", zona: [4, 8] },
          tempoMeta: { hasta: 130, paso: 4 } },
        { id: "arp-ii-v-i", familia: "arpegios", nivel: 2,
          titulo: "Arpegios del ii–V–I en una zona",
          objetivo: "Tocar los arpegios de cuatro notas del ii–V–I entre los trastes 7 y 10.",
          logro: "Cuatro vueltas a 130 uniendo cada arpegio con el siguiente por la nota más cercana.",
          metas: ["control-melodico", "mapa-mastil"],
          pasos: ["Toca cada arpegio de la raíz a la 7ª y vuelta.", "Después empieza desde la 3ª.", "Al final, une los acordes por la nota más cercana."],
          porque: "En el jazz se improvisa sobre los acordes, no sobre la tonalidad: el arpegio es el mapa.",
          banda: { progresion: "ii-v-i", estilo: "swing", tempo: 100, formacion: "trio", tonos: "fijo", tono: 0 },
          vista: { tipo: "arpegio", zona: [7, 10] },
          tempoMeta: { hasta: 160, paso: 4 } },
        { id: "arp-pop-triadas", familia: "arpegios", nivel: 1,
          titulo: "Tríadas arpegiadas en la balada",
          objetivo: "Arpegiar las tres notas de cada acorde de I–V–vi–IV, despacio, en la zona baja.",
          logro: "Cuatro vueltas a 90 con un orden de notas que hayas inventado tú.",
          metas: ["control-melodico", "oido-armonico"],
          pasos: ["Una nota por pulso: raíz, 3ª, 5ª, 3ª.", "Deja que las notas suenen unas sobre otras.", "Cuando salga, inventa tu orden."],
          porque: "Arpegiar despacio entrena el oído a reconocer cada nota del acorde.",
          banda: { progresion: "pop-axis", estilo: "balada", tempo: 70, formacion: "banda", tonos: "fijo", tono: 2 },
          vista: { tipo: "arpegio", zona: [2, 5], notas: "triada" },
          tempoMeta: { hasta: 110, paso: 4 } },
        { id: "arp-turnaround-12", familia: "arpegios", nivel: 3,
          titulo: "Arpegios del turnaround en las doce",
          objetivo: "Tocar I–vi–ii–V con arpegios de cuatro notas, en la misma zona, por las doce tonalidades.",
          logro: "Las doce tonalidades seguidas a 120 sin salir de los trastes 5 a 9.",
          metas: ["mapa-mastil", "doce-tonos"],
          pasos: ["No te muevas de los trastes 5 a 9: todas las tonalidades caben ahí.", "Una vuelta subiendo, la siguiente bajando.", "Une cada acorde con el siguiente por la nota más cercana."],
          porque: "Quedarse en una zona obliga a encontrar cada acorde en todas sus posiciones.",
          banda: { progresion: "turnaround", estilo: "swing", tempo: 100, formacion: "trio", tonos: "cuartas", tono: 0 },
          vista: { tipo: "arpegio", zona: [5, 9] },
          tempoMeta: { hasta: 160, paso: 4 } },
        { id: "arp-motivo-turnaround", familia: "arpegios", nivel: 2,
          titulo: "Un motivo por el turnaround",
          objetivo: "Inventar una idea de tres notas sobre el I y llevarla a cada acorde con el mismo ritmo y las notas más cercanas.",
          logro: "Dos vueltas a 90 con el mismo motivo reconocible en los cuatro acordes, sin parar.",
          metas: ["control-melodico", "vocabulario-estilo"],
          pasos: ["En el I, tres notas del acorde con un ritmo fácil de recordar.",
                  "En los demás, el mismo ritmo y la misma dirección, con las notas del acorde que estén más cerca.",
                  "Cuando salga, cambia una sola nota del motivo en cada vuelta."],
          porque: "Repetir una idea y adaptarla a la armonía es lo que hace que un solo se entienda: el oído sigue el motivo.",
          banda: {progresion: "turnaround", estilo: "jazz-lento", tempo: 76, formacion: "trio", tonos: "fijo", tono: 5},
          vista: {tipo: "arpegio", zona: [3,7]},
          tempoMeta: {hasta: 120, paso: 4} },
        { id: "arp-rhythm-continuo", familia: "arpegios", nivel: 3,
          titulo: "Arpegios sin parar en el Rhythm changes",
          objetivo: "Tocar una línea continua en corcheas por las notas de cada acorde, cambiando a la más cercana cada dos pulsos.",
          logro: "Dos vueltas a 140 sin cortar las corcheas, con una nota del acorde nuevo en cada cambio.",
          metas: ["control-melodico", "mapa-mastil"],
          pasos: ["Corcheas sin parar, solo con las notas que se ven. El I6 no tiene 7ª.",
                  "En Mi♭maj7–Mi♭m6 la 3ª baja medio tono (sol → sol♭): escúchala y tócala.",
                  "Cuando salga, empieza cada acorde en su 3ª o su 7ª, nunca en la raíz."],
          porque: "En el Rhythm changes los acordes cambian cada dos pulsos: si la línea no encuentra la nota cercana, se rompe.",
          banda: {progresion: "rhythm-a", estilo: "swing", tempo: 110, formacion: "trio", tonos: "fijo", tono: 10},
          vista: {tipo: "arpegio", zona: [5,9]},
          tempoMeta: {hasta: 180, paso: 4} },

        // --- Notas guía
        { id: "guias-terceras-blues", familia: "guias", nivel: 1,
          titulo: "Apunta a la tercera",
          objetivo: "Caer en la 3ª del acorde nuevo en cada cambio del blues.",
          logro: "Tres vueltas del blues a 110 cayendo en la 3ª en cada cambio.",
          metas: ["control-melodico", "mapa-mastil"],
          pasos: ["Toca lo que quieras, pero en el primer pulso de cada acorde cae en una 3ª.", "La 3ª del I7 y la del IV7 están a un semitono: búscala.", "Cuando salga, apunta a la 3ª desde medio tono abajo."],
          porque: "La 3ª dice si el acorde es mayor o menor: es la nota que más se nota cuando cambia la armonía.",
          banda: { progresion: "blues-12", estilo: "shuffle", tempo: 88, formacion: "trio", tonos: "fijo", tono: 9 },
          vista: { tipo: "objetivo", grado: 3, zona: [4, 9] },
          tempoMeta: { hasta: 130, paso: 4 } },
        { id: "guias-ii-v-i", familia: "guias", nivel: 2,
          titulo: "Terceras y séptimas del ii–V–I",
          objetivo: "Tocar solo la 3ª y la 7ª de cada acorde, de forma que cada nota se mueva lo mínimo.",
          logro: "Las doce tonalidades a 130 con cada guía a medio tono o menos de la anterior.",
          metas: ["control-melodico", "conduccion-voces", "doce-tonos"],
          pasos: ["Dos notas por acorde, juntas o una tras otra.", "La 7ª de un acorde baja medio tono y es la 3ª del siguiente: escúchalo.", "Haz la línea solo con la nota de arriba."],
          porque: "Con dos notas por acorde se oye toda la progresión: es el esqueleto de cualquier solo de jazz.",
          banda: { progresion: "ii-v-i", estilo: "swing", tempo: 104, formacion: "trio", tonos: "cuartas", tono: 0 },
          vista: { tipo: "guias", zona: [5, 9] },
          tempoMeta: { hasta: 170, paso: 4 } },
        { id: "guias-septimas", familia: "guias", nivel: 2,
          titulo: "La séptima de cada acorde",
          objetivo: "Caer en la 7ª en el primer pulso de cada acorde del turnaround.",
          logro: "Cuatro vueltas a 120 cayendo en la 7ª en el primer pulso de cada acorde.",
          metas: ["control-melodico", "mapa-mastil"],
          pasos: ["Busca la 7ª antes de que llegue el acorde.", "Mantenla dos pulsos y deja que resuelva.", "Luego haz lo mismo con la 3ª."],
          porque: "La 7ª es la nota con más tensión del acorde: si la encuentras, el solo suena a la armonía.",
          banda: { progresion: "turnaround", estilo: "bossa", tempo: 100, formacion: "trio", tonos: "fijo", tono: 5 },
          vista: { tipo: "objetivo", grado: 7, zona: [6, 10] },
          tempoMeta: { hasta: 150, paso: 4 } },
        { id: "guias-raices", familia: "guias", nivel: 1,
          titulo: "Encuentra la raíz",
          objetivo: "Tocar la raíz de cada acorde en el primer pulso, sin salir de los trastes 4 a 8.",
          logro: "Cuatro vueltas a 120 tocando la raíz en el pulso uno sin mirar el mástil.",
          metas: ["mapa-mastil"],
          pasos: ["Una nota por compás: la raíz, en el pulso uno.", "Prueba todas las que haya en la zona.", "Cuando salga sin mirar, añade la 5ª."],
          porque: "Saber dónde está la raíz en cualquier zona es lo primero para moverse por el mástil.",
          banda: { progresion: "pop-axis", estilo: "rock", tempo: 96, formacion: "banda", tonos: "fijo", tono: 4 },
          vista: { tipo: "objetivo", grado: 1, zona: [4, 8] },
          tempoMeta: { hasta: 140, paso: 4 } },
        { id: "guias-tercera-pop", familia: "guias", nivel: 1,
          titulo: "La tercera en la progresión del pop",
          objetivo: "Caer en la 3ª de cada acorde de I–V–vi–IV en el primer pulso, entre los trastes 2 y 6.",
          logro: "Cuatro vueltas seguidas a 100 cayendo en la 3ª en cada cambio.",
          metas: ["control-melodico", "mapa-mastil"],
          pasos: ["Toca la 3ª en el pulso uno y déjala sonar el compás entero.",
                  "Escucha el paso del V al vi: fa♯ sube a sol, medio tono.",
                  "Cuando salga, llega a cada 3ª desde la nota de la escala que tiene encima."],
          porque: "La 3ª es la nota que dice qué acorde suena: si tu línea cae en ella, la armonía se oye aunque la banda se calle.",
          banda: {progresion: "pop-axis", estilo: "pop", tempo: 84, formacion: "banda", tonos: "fijo", tono: 7},
          vista: {tipo: "objetivo", grado: 3, zona: [2,6]},
          tempoMeta: {hasta: 120, paso: 4} },
        { id: "guias-canta-balada", familia: "guias", nivel: 1,
          titulo: "Canta la tercera, luego tócala",
          objetivo: "Cantar la 3ª de cada acorde de la balada antes de tocarla en la guitarra.",
          logro: "Dos vueltas a 60 en las que la nota cantada y la tocada coinciden en los cuatro acordes.",
          metas: ["control-melodico", "oido-armonico"],
          pasos: ["En el pulso uno, canta la nota que crees que es la 3ª. En el pulso tres, tócala.",
                  "Si no coinciden, busca en la guitarra la nota que cantaste: ¿qué grado era?",
                  "Cuando salga, canta y toca a la vez, sin mirar el mástil."],
          porque: "Si puedes cantar la nota antes de tocarla, la estás oyendo por dentro: esa es la diferencia entre tocar notas y hacer una melodía.",
          banda: {acordes: [["I", "maj7",4], ["IV", "maj7",4], ["iii", "m7",4], ["vi", "m7",4]], nombre: "I–IV–iii–vi", modo: "mayor", estilo: "jazz-lento", tempo: 60, formacion: "trio", tonos: "fijo", tono: 0},
          vista: {tipo: "objetivo", grado: 3, zona: [5,9]},
          tempoMeta: {hasta: 84, paso: 2} },
        { id: "guias-linea-bossa", familia: "guias", nivel: 2,
          titulo: "Una línea de notas guía en la bossa",
          objetivo: "Hacer una sola línea con la 3ª o la 7ª de cada acorde de la bossa, moviéndote medio tono o nada.",
          logro: "Tres vueltas a 110 en las que cada nota se mueve medio tono o se queda.",
          metas: ["control-melodico", "conduccion-voces"],
          pasos: ["Una nota por acorde, larga: la guía más cercana a la anterior. En el I solo hay 3ª.",
                  "Canta la línea antes de tocarla: casi no se mueve.",
                  "Cuando salga, toca la guía en el pulso uno y una nota de la escala que lleve a la siguiente."],
          porque: "La 7ª de un acorde suele bajar medio tono a la 3ª del siguiente: esa línea pequeña es la que hace avanzar la armonía.",
          banda: {progresion: "bossa", estilo: "bossa", tempo: 96, formacion: "trio", tonos: "fijo", tono: 2},
          vista: {tipo: "guias", zona: [6,9]},
          tempoMeta: {hasta: 140, paso: 4} },
        { id: "guias-tercera-memoria", familia: "guias", nivel: 3,
          titulo: "La tercera de memoria en el blues de jazz",
          objetivo: "Caer en la 3ª de cada acorde del blues de jazz mientras el mástil deja de ayudarte.",
          logro: "Una vuelta entera sin ayuda a 120, cayendo en todas las 3ª.",
          metas: ["control-melodico", "memoria"],
          pasos: ["Cae en la 3ª en el pulso uno de cada acorde y sostenla hasta el cambio.",
                  "En el compás 4 y en los dos últimos la 3ª cambia cada dos pulsos; en el ♯iv°7 es una 3ª menor (re).",
                  "Cuando el mástil se apague, canta la 3ª antes de tocarla."],
          porque: "Mientras miras la pantalla no estás escuchando: la nota tiene que estar en el oído y en la mano.",
          banda: {progresion: "blues-jazz", estilo: "swing", tempo: 100, formacion: "trio", tonos: "fijo", tono: 5},
          vista: {tipo: "objetivo", grado: 3, zona: [5,9]},
          ayuda: "apaga",
          tempoMeta: {hasta: 160, paso: 4} },
        { id: "guias-menor-12", familia: "guias", nivel: 3,
          titulo: "Notas guía del ii–V menor en las doce",
          objetivo: "Tocar la 3ª y la 7ª de cada acorde del ii–V–i menor, recorriendo las doce tonalidades por cuartas.",
          logro: "Las doce tonalidades seguidas a 120 sin parar la banda, con las guías de cada acorde en su sitio.",
          metas: ["control-melodico", "doce-tonos"],
          pasos: ["Una guía en cada pulso uno: la que esté más cerca de la anterior.",
                  "En el V7 la 7ª baja un tono entero a la ♭3 del i (re → do en La); la 3ª, sol♯, sube a la raíz. En el i m6 solo hay 3ª.",
                  "Si un tono se atasca, practícalo con «Tono» fijo y la ayuda que se apaga."],
          porque: "En menor la 7ª del V no baja medio tono sino uno entero: encontrar las guías en cualquier tono es lo que vuelve familiar la cadencia.",
          banda: {progresion: "ii-v-i-menor", estilo: "swing", tempo: 96, formacion: "trio", tonos: "cuartas", tono: 9},
          vista: {tipo: "guias", zona: [4,8]},
          tempoMeta: {hasta: 150, paso: 4} },

        // --- Escalas
        { id: "esc-penta-blues", familia: "escalas", nivel: 1,
          titulo: "Pentatónica menor sobre el blues",
          objetivo: "Hacer frases cortas con la pentatónica menor de La en la quinta posición, sobre el blues.",
          logro: "Tres vueltas del blues a 110 con cada frase terminando en una nota resaltada.",
          metas: ["control-melodico", "vocabulario-estilo"],
          pasos: ["Localiza las tres La de la zona (6ª, 4ª y 1ª cuerda) y toca frases de tres notas que salgan de una de ellas.", "Luego improvisa: dos compases tocas, dos escuchas.", "Termina cada frase en una nota resaltada (del acorde)."],
          porque: "Es la escala con la que empieza casi todo el mundo: cinco notas, ninguna mala sobre el blues.",
          banda: { progresion: "blues-12", estilo: "shuffle", tempo: 88, formacion: "banda", tonos: "fijo", tono: 9 },
          vista: { tipo: "escala", escala: "pentatonic_minor", zona: [5, 8] },
          tempoMeta: { hasta: 130, paso: 4 } },
        { id: "esc-blues-menor", familia: "escalas", nivel: 2,
          titulo: "Escala de blues en el blues menor",
          objetivo: "Usar la ♭5 de la escala de blues como nota de paso sobre un blues menor en Mi.",
          logro: "Tres vueltas a 100 con la ♭5 siempre de paso, menos en el Do7, donde descansas en ella.",
          metas: ["vocabulario-estilo", "control-melodico"],
          pasos: ["Toca la–si♭–si en la 5ª cuerda (al aire, traste 1, traste 2) y escucha la ♭5: pasa, no se queda.", "Haz frases que terminen en la raíz o en la ♭3.", "En el ♭VI7 (Do7) el si♭ sale resaltado: ahí es la 7ª del acorde y sí puedes descansar en él."],
          porque: "La ♭5 es una de las notas azules: de paso entre la 4ª y la 5ª, suena a blues.",
          banda: { progresion: "blues-menor", estilo: "shuffle", tempo: 80, formacion: "banda", tonos: "fijo", tono: 4 },
          vista: { tipo: "escala", escala: "blues", zona: [0, 4] },
          tempoMeta: { hasta: 120, paso: 4 } },
        { id: "esc-dorico", familia: "escalas", nivel: 1,
          titulo: "Dórico sobre un vamp de funk",
          objetivo: "Hacer oír la 6ª mayor de Re dórico sobre i m7 – IV7.",
          logro: "Dos minutos a 110 terminando una frase en si cada vez que suena el Sol7.",
          metas: ["vocabulario-estilo", "control-melodico"],
          pasos: ["Toca la escala en corcheas, de re a re.", "Busca el si, la 6ª mayor: cuando entra el Sol7 sale resaltado, porque es su 3ª.", "Improvisa frases rítmicas de dos o tres notas."],
          porque: "El dórico es el modo menor del funk y del jazz modal: menor, pero con luz.",
          banda: { progresion: "vamp-dorico", estilo: "funk", tempo: 96, formacion: "banda", tonos: "fijo", tono: 2 },
          vista: { tipo: "escala", escala: "dorian", zona: [5, 9] },
          tempoMeta: { hasta: 120, paso: 2 } },
        { id: "esc-mixolidio", familia: "escalas", nivel: 1,
          titulo: "Mixolidio en el rock",
          objetivo: "Aterrizar en la 3ª del I con la escala mixolidia de Mi sobre I–♭VII.",
          logro: "Cuatro vueltas a 130 cayendo en sol♯ sobre el Mi y en fa♯ sobre el Re.",
          metas: ["vocabulario-estilo", "control-melodico"],
          pasos: ["Toca de mi a mi (5ª cuerda traste 7 a 3ª cuerda traste 9) y párate en el re, la ♭7.", "Escucha la ♭7 (re): es lo que la separa de la mayor, y es la raíz del segundo acorde.", "Haz frases que aterricen en sol♯ cuando suena Mi y en fa♯ cuando suena Re."],
          porque: "El mixolidio es el sonido del rock clásico: mayor, con la séptima rebajada.",
          banda: { progresion: "vamp-mixolidio", estilo: "rock", tempo: 112, formacion: "banda", tonos: "fijo", tono: 4 },
          vista: { tipo: "escala", escala: "mixolydian", zona: [7, 11] },
          tempoMeta: { hasta: 150, paso: 4 } },
        { id: "esc-por-acorde", familia: "escalas", nivel: 3,
          titulo: "Una escala por acorde en el ii–V–I",
          objetivo: "Cambiar de escala con cada acorde del ii–V–I (dórica, mixolidia, mayor) sin salir de la zona.",
          logro: "Cuatro vueltas a 130 sin pararte en los cambios, aterrizando en una nota resaltada en cada acorde.",
          metas: ["control-melodico", "mapa-mastil"],
          pasos: ["Toca la escala de cada acorde mientras suena; al cambiar, sigue desde la nota más cercana.", "Las notas resaltadas son las del acorde: aterriza en ellas.", "Cuando salga, sube la tonalidad por cuartas con «Tono»."],
          porque: "Las tres escalas tienen las mismas notas; lo que cambia es dónde descansas. Ver el cambio lo hace evidente.",
          banda: { progresion: "ii-v-i", estilo: "swing", tempo: 100, formacion: "trio", tonos: "fijo", tono: 0 },
          vista: { tipo: "escala", escala: "porAcorde", zona: [7, 10] },
          tempoMeta: { hasta: 160, paso: 4 } },
        { id: "esc-mayor-12", familia: "escalas", nivel: 2,
          titulo: "La escala mayor en las doce",
          objetivo: "Tocar la escala mayor de raíz a raíz en la misma zona, un maj7 por tonalidad, por las doce.",
          logro: "Las doce tonalidades a 100, de raíz a raíz en negras, sin salir de los trastes 2 a 6.",
          metas: ["mapa-mastil", "doce-tonos"],
          pasos: ["Ocho pulsos por tonalidad: toca la escala de la raíz a la raíz.", "No te muevas de la zona. Antes de que cambie el tono, canta la raíz que viene: está una cuarta arriba.", "Cuando salga, toca la escala en terceras.", "Si un tono se atasca, vuelve a «La escala mayor de Do en una zona» y cámbiale el tono."],
          porque: "Si la escala mayor está en todas las tonalidades en una zona, todos los modos lo están.",
          banda: { acordes: [["I", "maj7", 8]], nombre: "I maj7", modo: "mayor", estilo: "balada", tempo: 80, formacion: "banda", tonos: "cuartas", tono: 0 },
          vista: { tipo: "escala", escala: "major", zona: [2, 6] },
          tempoMeta: { hasta: 120, paso: 4 } },
        { id: "esc-pregunta-respuesta", familia: "escalas", nivel: 3,
          titulo: "Pregunta y respuesta en el blues",
          objetivo: "Hacer frases de un compás que se contestan: la respuesta copia el ritmo de la pregunta y cambia el final.",
          logro: "Un blues entero a 96 con tres preguntas y tres respuestas, y cada respuesta termina en una nota resaltada.",
          metas: ["control-melodico", "vocabulario-estilo"],
          pasos: ["Compás 1: una frase corta. Compás 2: silencio. Compás 3: la respuesta. Compás 4: silencio.",
                  "En el compás de silencio, canta la respuesta; tócala en el siguiente. Las tres caen sobre el Mi7: termina en mi, si o re.",
                  "Cuando salga, empieza la respuesta a contratiempo, no en el pulso uno."],
          porque: "El silencio es lo que separa una frase de una escala: tocar la mitad del tiempo obliga a pensar cada frase entera.",
          banda: {progresion: "blues-12", estilo: "shuffle", tempo: 80, formacion: "banda", tonos: "fijo", tono: 4},
          vista: {tipo: "escala", escala: "pentatonic_minor", zona: [12,15]},
          ayuda: "apaga",
          tempoMeta: {hasta: 120, paso: 4} },
        { id: "esc-mayor-zona", familia: "escalas", nivel: 1,
          titulo: "La escala mayor de Do en una zona",
          objetivo: "Tocar la escala mayor de Do entre los trastes 2 y 6 sobre la progresión del pop.",
          logro: "Cuatro vueltas a 100 en corcheas, de do a do y vuelta, sin salir de los trastes 2 a 6.",
          metas: ["mapa-mastil", "control-melodico"],
          pasos: ["Toca de do a do en corcheas: de la 5ª cuerda traste 3 a la 3ª cuerda traste 5.",
                  "Escucha las notas resaltadas: son las del acorde que suena. Termina cada vuelta en una de ellas.",
                  "Cuando salga, alarga la escala hasta el traste 6 por arriba y por abajo, y luego pasa a «La escala mayor en las doce»."],
          porque: "Una zona de cinco trastes con la escala entera es el primer mapa: después solo cambia dónde está la raíz.",
          banda: { progresion: "pop-axis", estilo: "pop", tempo: 80, formacion: "banda", tonos: "fijo", tono: 0 },
          vista: { tipo: "escala", escala: "major", zona: [2, 6] },
          tempoMeta: { hasta: 120, paso: 4 } },

        // --- Ritmo
        { id: "ritmo-pop", familia: "ritmo", nivel: 1,
          titulo: "Rasgueo pop",
          objetivo: "Tocar el rasgueo abajo, abajo-arriba, arriba-abajo-arriba sin parar la mano.",
          logro: "Cuatro vueltas a 110 sin parar la mano en ningún cambio.",
          metas: ["ritmo-groove"],
          pasos: ["La mano baja y sube todo el rato, como un péndulo, toque o no toque.", "Toca solo donde hay flecha; en el punto, pasa sin tocar.", "Cuando salga, cambia de acorde en el último «arriba» del compás, con las cuerdas al aire si hace falta: la mano no espera."],
          porque: "La mano que no se para es lo que hace que el ritmo no se caiga al cambiar de acorde.",
          banda: { progresion: "pop-axis", estilo: "pop", tempo: 84, formacion: "ritmica", tonos: "fijo", tono: 7 },
          vista: { tipo: "ritmo", patron: "D.DU.UDU", sub: 2 },
          tempoMeta: { hasta: 120, paso: 4 } },
        { id: "ritmo-shuffle", familia: "ritmo", nivel: 1,
          titulo: "Shuffle de blues",
          objetivo: "Tocar corcheas con swing: la de abajo larga, la de arriba corta.",
          logro: "Tres vueltas del blues a 110 con la corchea de arriba siempre corta y tarde.",
          metas: ["ritmo-groove", "vocabulario-estilo"],
          pasos: ["Abajo en cada pulso, arriba en el «y».", "La de arriba llega tarde: piensa «taa-ta, taa-ta».", "Acentúa los pulsos 2 y 4 con la caja."],
          porque: "El shuffle es el pulso del blues: si la mano derecha lo tiene, todo lo demás encaja.",
          banda: { progresion: "blues-12", estilo: "shuffle", tempo: 84, formacion: "ritmica", tonos: "fijo", tono: 4 },
          vista: { tipo: "ritmo", patron: "DUDUDUDU", sub: 2 },
          tempoMeta: { hasta: 130, paso: 4 } },
        { id: "ritmo-reggae", familia: "ritmo", nivel: 1,
          titulo: "Skank de reggae",
          objetivo: "Dar golpes cortos hacia arriba en los pulsos 2 y 4.",
          logro: "Cuatro vueltas a 90 con todos los golpes secos y solo en el 2 y el 4.",
          metas: ["ritmo-groove", "vocabulario-estilo"],
          pasos: ["La mano va en negras: baja sin tocar en el 1 y el 3, sube tocando en el 2 y el 4.", "Apaga las cuerdas justo después: el golpe es seco.", "Escucha el bombo: cae en el 3."],
          porque: "En el reggae lo que suena es el hueco: tocar poco y en su sitio.",
          banda: { progresion: "reggae", estilo: "reggae", tempo: 76, formacion: "ritmica", tonos: "fijo", tono: 7 },
          vista: { tipo: "ritmo", patron: "..U...U.", sub: 2 },
          tempoMeta: { hasta: 100, paso: 2 } },
        { id: "ritmo-charleston", familia: "ritmo", nivel: 1,
          titulo: "Charleston en el ii–V–I",
          objetivo: "Tocar el Charleston: un golpe en el uno y otro en el «y» del dos.",
          logro: "Cuatro vueltas a 160 con los dos golpes cortos y en su sitio.",
          metas: ["ritmo-groove", "acompanamiento"],
          pasos: ["Con las formas de drop 2 que ya sabes, toca acordes cortos: suelta la presión justo después.", "El segundo golpe llega antes del tres, como un empujón.", "Los dos golpes van hacia abajo. Cuando salga, calla el primero y deja solo el del «y» del dos."],
          porque: "El Charleston es uno de los ritmos de comping más usados en el jazz: dos golpes y deja respirar al solista.",
          banda: { progresion: "ii-v-i", estilo: "swing", tempo: 120, formacion: "ritmica", tonos: "fijo", tono: 0 },
          vista: { tipo: "ritmo", patron: "D..D....", sub: 2 },
          tempoMeta: { hasta: 180, paso: 4 } },
        { id: "ritmo-bossa", familia: "ritmo", nivel: 2,
          titulo: "Patrón de bossa",
          objetivo: "Mantener el pulgar en el 1 y el 3 mientras los dedos tocan el dibujo sincopado de la bossa.",
          logro: "Cuatro vueltas a 120 sin que el pulgar se pierda con la síncopa.",
          metas: ["ritmo-groove", "vocabulario-estilo"],
          pasos: ["El dibujo es de los dedos. El pulgar no está pintado: toca el bajo en el 1 y en el 3.", "De las cinco flechas solo la primera cae con el pulgar; las otras van entre pulsos. Toca lo mismo que el aro de la batería.", "Cuando salga a 120, sube hasta 128, el tempo de la bossa de la banda."],
          porque: "La bossa vive en la síncopa: el pulgar va recto y los dedos caen entre pulsos.",
          banda: { progresion: "bossa", estilo: "bossa", tempo: 80, formacion: "ritmica", tonos: "fijo", tono: 5 },
          vista: { tipo: "ritmo", patron: "D..D..D...D..D..", sub: 4 },
          tempoMeta: { hasta: 140, paso: 4 } },
        { id: "ritmo-funk", familia: "ritmo", nivel: 2,
          titulo: "Semicorcheas de funk",
          objetivo: "Tocar semicorcheas con cuerdas apagadas (x) entre los golpes.",
          logro: "Dos minutos a 100 sin que la mano se pare y con los huecos del 2 y el 4 limpios.",
          metas: ["ritmo-groove", "tecnica"],
          pasos: ["La mano va en semicorcheas sin parar.", "En la «x» apoya la mano izquierda sin pisar: suena un chasquido.", "Escucha la caja: cae en el 2 y el 4, justo donde tú callas. Cuando salga, acentúa el golpe del 1 y el del 3."],
          porque: "En el funk la guitarra es percusión: el chasquido es tan importante como el acorde.",
          banda: { progresion: "un-acorde", estilo: "funk", tempo: 88, formacion: "ritmica", tonos: "fijo", tono: 9 },
          vista: { tipo: "ritmo", patron: "D.xU.UxUD.xU.UxU", sub: 4 },
          tempoMeta: { hasta: 110, paso: 2 } },
        { id: "ritmo-cuatro", familia: "ritmo", nivel: 1,
          titulo: "Cuatro por compás",
          objetivo: "Tocar un acorde corto en cada pulso, los cuatro iguales, como la guitarra rítmica del swing.",
          logro: "Cuatro vueltas a 140 con los cuatro golpes iguales de fuerza y de largo.",
          metas: ["acompanamiento", "ritmo-groove"],
          pasos: ["Un golpe hacia abajo en cada pulso, corto: suelta la presión de la mano izquierda justo después.",
                  "Escucha que los cuatro duren lo mismo: si uno suena largo, se come el siguiente.",
                  "Cuando salga, acentúa un poco el 2 y el 4, y luego pasa al «Charleston en el ii–V–I»."],
          porque: "Cuatro golpes iguales sostienen el pulso sin ocupar sitio: dejan la melodía y los cambios a los demás.",
          banda: { progresion: "turnaround", estilo: "swing", tempo: 100, formacion: "ritmica", tonos: "fijo", tono: 5 },
          vista: { tipo: "ritmo", patron: "D.D.D.D.", sub: 2 },
          tempoMeta: { hasta: 160, paso: 4 } },
        { id: "ritmo-apagado", familia: "ritmo", nivel: 2,
          titulo: "Rasgueo con golpe apagado",
          objetivo: "Meter un golpe apagado en el 2 y el 4 sin que la mano pierda el péndulo.",
          logro: "Cuatro vueltas a 110 con el chasquido encima de la caja y la mano sin pararse.",
          metas: ["ritmo-groove", "tecnica"],
          pasos: ["La mano sigue el péndulo de corcheas. En la «x» baja tocando con la mano izquierda apoyada, sin pisar.",
                  "Escucha la caja: tu chasquido cae con ella, en el 2 y en el 4.",
                  "Cuando salga, pasa a «Semicorcheas de funk»: el mismo gesto, el doble de rápido."],
          porque: "El golpe apagado convierte la guitarra en caja: el rasgueo empuja más sin tocar más notas.",
          banda: { progresion: "pop-sensible", estilo: "pop", tempo: 84, formacion: "ritmica", tonos: "fijo", tono: 9 },
          vista: { tipo: "ritmo", patron: "D.xU.UxU", sub: 2 },
          tempoMeta: { hasta: 120, paso: 4 } },

        // --- Oído
        { id: "oido-i-iv-v", familia: "oido", nivel: 1,
          titulo: "¿I, IV o V?",
          objetivo: "Reconocer de oído los tres acordes principales, en tonalidades al azar.",
          logro: "Tocas la raíz de los cuatro acordes antes de que aparezca el nombre, en la segunda vuelta de tres tonos seguidos.",
          metas: ["oido-armonico"],
          pasos: ["El nombre del acorde se esconde hasta su último pulso. Cada tono suena dos vueltas.", "En la primera, canta la raíz del I y di cada grado en voz alta.", "En la segunda, toca la raíz de cada acorde antes de que salga el nombre."],
          porque: "Casi toda la música popular está hecha con estos tres acordes: reconocerlos es poder tocar de oído.",
          banda: { progresion: "tres-acordes", estilo: "rock", tempo: 96, formacion: "banda", tonos: "azar", tono: 0, porTono: 2 },
          vista: { tipo: "oido" },
          tempoMeta: { hasta: 130, paso: 4 } },
        { id: "oido-pop", familia: "oido", nivel: 1,
          titulo: "¿Dónde está el menor?",
          objetivo: "Reconocer el vi menor entre los mayores en I–V–vi–IV, en tonalidades al azar.",
          logro: "Cantas la raíz del vi antes de que suene, en tres tonos seguidos.",
          metas: ["oido-armonico"],
          pasos: ["Escucha la primera vuelta sin hacer nada.", "Desde la segunda, adivina cada grado antes de que aparezca.", "Fíjate en el vi: es el único menor."],
          porque: "Distinguir mayor de menor y saber dónde está la tónica: con eso ya sacas canciones de oído.",
          banda: { progresion: "pop-axis", estilo: "pop", tempo: 92, formacion: "banda", tonos: "azar", tono: 0, porTono: 2 },
          vista: { tipo: "oido" },
          tempoMeta: { hasta: 130, paso: 4 } },
        { id: "oido-menor", familia: "oido", nivel: 2,
          titulo: "Progresión en menor",
          objetivo: "Reconocer i–♭VI–♭III–♭VII de oído, en tonalidades al azar.",
          logro: "Cantas la raíz del i al empezar cada tono y tocas las cuatro raíces en la segunda vuelta, en tres tonos seguidos.",
          metas: ["oido-armonico"],
          pasos: ["La tónica es menor: encuéntrala primero.", "Los otros tres son mayores. El ♭III es el que engaña: suena a tónica de una canción en mayor.", "Cuando aciertes, toca la raíz con la guitarra antes de que salga."],
          porque: "Las progresiones en menor engañan: los acordes mayores parecen la tónica.",
          banda: { progresion: "menor-pop", estilo: "pop", tempo: 92, formacion: "banda", tonos: "azar", tono: 0, porTono: 2 },
          vista: { tipo: "oido" },
          tempoMeta: { hasta: 130, paso: 4 } },
        { id: "oido-turnaround", familia: "oido", nivel: 2,
          titulo: "Escucha el turnaround",
          objetivo: "Reconocer I–vi–ii–V con acordes de jazz, en tonalidades al azar.",
          logro: "Cantas la raíz de los cuatro acordes antes de que suenen, en la segunda vuelta de tres tonos seguidos.",
          metas: ["oido-armonico", "vocabulario-estilo"],
          pasos: ["Escucha cómo el V «empuja» hacia el I.", "Adivina el grado de cada acorde antes de que aparezca.", "Canta la raíz de cada uno."],
          porque: "El ii–V aparece en casi todos los standards: reconocerlo de oído te dice dónde estás.",
          banda: { progresion: "turnaround", estilo: "swing", tempo: 110, formacion: "trio", tonos: "azar", tono: 0, porTono: 2 },
          vista: { tipo: "oido" },
          tempoMeta: { hasta: 160, paso: 4 } },
        { id: "oido-blues", familia: "oido", nivel: 1,
          titulo: "¿Cuándo cambia el blues?",
          objetivo: "Seguir los doce compases del blues sin mirar: ¿cuándo llega el IV, cuándo el V?",
          logro: "Dos vueltas sin contar, diciendo cada cambio un compás antes de que llegue.",
          metas: ["oido-armonico"],
          pasos: ["Cuenta los compases en voz baja.", "Un compás antes de cada cambio, di qué acorde viene: el IV en el 5, el V en el 9.", "Cuando salga, toca la raíz de cada uno en otro tono: cámbialo con «Tono»."],
          porque: "El blues de doce es la forma que más se toca en jam sessions: hay que sentirla sin contar.",
          banda: { progresion: "blues-12", estilo: "shuffle", tempo: 96, formacion: "banda", tonos: "fijo", tono: 9 },
          vista: { tipo: "oido" },
          tempoMeta: { hasta: 130, paso: 4 } },
        { id: "oido-andaluza", familia: "oido", nivel: 2,
          titulo: "La bajada andaluza",
          objetivo: "Reconocer de oído i–♭VII–♭VI–V y el V mayor que vuelve a la tónica, en tonalidades al azar.",
          logro: "Tocas las cuatro raíces que bajan antes de que salgan los nombres, en la segunda vuelta de tres tonos seguidos.",
          metas: ["oido-armonico", "vocabulario-estilo"],
          pasos: ["Cada tono suena dos vueltas. En la primera, canta el bajo: baja nota a nota.",
                  "Escucha el último acorde: es mayor, y su 3ª sube medio tono a la tónica.",
                  "En la segunda vuelta, toca las raíces antes de que salga el nombre."],
          porque: "La andaluza se reconoce por el bajo que baja y por el V mayor: con eso la sacas en cualquier tono.",
          banda: { progresion: "andaluza", estilo: "rock", tempo: 96, formacion: "banda", tonos: "azar", tono: 0, porTono: 2 },
          vista: { tipo: "oido" },
          tempoMeta: { hasta: 130, paso: 4 } }
    ];

    /* --- Los objetivos de estudio y sus rutas (0.20) ---------------------------- *
     * Las mismas metas que .claude/skills/kharo-ejercicios/references/metas.json.
     * Una RUTA es todo lo que sirve a una meta, ordenado de básico a avanzado;
     * dentro de cada nivel van primero los que la tienen como meta principal. */
    const METAS = [
        { id: "control-melodico", nombre: "Control melódico", sub: "Decidir qué nota cae dónde y hacia dónde va la línea" },
        { id: "acompanamiento", nombre: "Acompañamiento", sub: "Tocar acordes que sostienen sin estorbar" },
        { id: "conduccion-voces", nombre: "Conducción de voces", sub: "Pasar de un acorde a otro moviendo lo mínimo" },
        { id: "mapa-mastil", nombre: "Mapa del mástil", sub: "Saber dónde está cada nota y cada grado, en cualquier zona" },
        { id: "doce-tonos", nombre: "Las doce tonalidades", sub: "Pensar en grados y formas, no en trastes memorizados" },
        { id: "oido-armonico", nombre: "Oído armónico", sub: "Reconocer funciones y calidades sin mirar" },
        { id: "oido-melodico", nombre: "Oído melódico", sub: "Reconocer cada nota por su sitio en la tonalidad" },
        { id: "ritmo-groove", nombre: "Ritmo y groove", sub: "La mano derecha, el pulso y el sitio de cada golpe" },
        { id: "vocabulario-estilo", nombre: "Vocabulario de estilo", sub: "Lo que hace que suene a blues, a jazz, a bossa" },
        { id: "memoria", nombre: "Sin mirar", sub: "Que la forma esté en la mano y no en la pantalla" },
        { id: "tecnica", nombre: "Técnica", sub: "Limpieza, sincronía de manos y resistencia a tempo" }
    ];
    const metaPrincipal = (ej) => (ej.metas && ej.metas[0]) || null;
    function ruta(metaId, soloPrincipal) {
        return BIBLIOTECA.map((ej, i) => ({ ej, i }))
            .filter(x => (soloPrincipal ? metaPrincipal(x.ej) === metaId : (x.ej.metas || []).includes(metaId)))
            .sort((a, b) => a.ej.nivel - b.ej.nivel
                || (metaPrincipal(a.ej) === metaId ? 0 : 1) - (metaPrincipal(b.ej) === metaId ? 0 : 1)
                || a.i - b.i)
            .map(x => x.ej);
    }
    /* El escalón que toca después de `ej` en la ruta de `metaId` (o de su meta
     * principal): el primero sin lograr de los que vienen detrás y, si no
     * queda ninguno, el primero sin lograr de los de antes. `logrado(id)` dice
     * si un ejercicio ya está dado por hecho. */
    function siguiente(ej, logrado, metaId) {
        const r = ruta(metaId || metaPrincipal(ej)), i = r.findIndex(x => x.id === ej.id);
        const pendiente = (x) => x.id !== ej.id && !(logrado && logrado(x.id));
        return r.slice(i + 1).find(pendiente) || r.slice(0, Math.max(0, i)).find(pendiente) || null;
    }
    // Por dónde empezar si nunca se ha tocado nada: uno de cada cosa, todos básicos.
    const INICIO = ["triadas-pop-agudas", "guias-raices", "ritmo-pop", "oido-i-iv-v"];

    const nombreGrado = (g) => ({ 1: "La raíz", 3: "La 3ª", 5: "La 5ª", 7: "La 7ª" })[g] || "La 3ª";
    // La descripción corta de lo que se ve, para las tarjetas.
    function resumenVista(ej, nCuerdas = 6) {
        const v = ej.vista || {};
        if (v.tipo === "voicing") { const j = elegirJuego(v.voz, v.cuerdas, nCuerdas); return `${VOCES[v.voz].nombre}${j ? " · cuerdas " + nombreJuego(j, nCuerdas) : ""}`; }
        if (v.tipo === "arpegio") return `Arpegios · trastes ${v.zona[0]}–${v.zona[1]}`;
        if (v.tipo === "guias") return `3ª y 7ª · trastes ${v.zona[0]}–${v.zona[1]}`;
        if (v.tipo === "objetivo") return `${nombreGrado(v.grado)} · trastes ${v.zona[0]}–${v.zona[1]}`;
        if (v.tipo === "escala") return v.escala === "porAcorde" ? "Una escala por acorde" : `Escala ${NOMBRE_ESCALA[v.escala] || v.escala}`;
        if (v.tipo === "ritmo") return v.sub === 4 ? "Semicorcheas" : "Corcheas";
        if (v.tipo === "oido") return "Acordes escondidos";
        return "";
    }
    const NOMBRE_TONOS = { fijo: "", cuartas: "Las doce, por cuartas", semitono: "Las doce, por semitonos", azar: "Tonos al azar" };

    global.EjerciciosKharo = {
        BIBLIOTECA, FAMILIAS, METAS, INICIO, metaPrincipal, ruta, siguiente, VOCES, CICLO_CUARTAS, NOMBRE_ESCALA, NOMBRE_TONOS, CUATRO, TRES,
        juegosDe, elegirJuego, nombreJuego, formasEn, encadenar, movimiento, centro,
        plan, vistas, minutos, resumenVista, progresionDe, grado, nombreGrado
    };
})(typeof window !== "undefined" ? window : this);
