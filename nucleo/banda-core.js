/* ==========================================================================
 * KHARO STUDIO — NÚCLEO DE LA BANDA (0.16)
 * ==========================================================================
 *
 * Funciones puras, como theory-core.js y song-core.js: sin JSX, sin React,
 * sin sonido y sin tocar el DOM. Se carga con un <script> normal después de
 * theory-core.js y se expone como `window.BandaCore`.
 *
 * Cuatro piezas:
 *
 *   PROGRESIONES  la biblioteca, escrita en grados para tocarla en cualquier
 *                 tono («ii m7 · V 7 · I maj7»).
 *   ESTILOS       por estilo: tempo, swing, la batería de un compás y la
 *                 figura que toca cada instrumento si no eliges otra.
 *   arreglar()    convierte acordes + estilo + acompañamiento en la lista de
 *                 golpes y notas de UNA vuelta, en pulsos. El motor de sonido
 *                 (bloque app-source-banda) solo tiene que tocarla.
 *   caminos()     lo que escribe la ayuda «¿Cómo improviso?» debajo de cada
 *                 acorde: qué escala, a qué nota apuntar, la nota de color,
 *                 una frase corta y el porqué.
 *
 * Unidades: el tiempo va en PULSOS (negras) desde el principio de la vuelta.
 * Los compases son de 4/4. Las alturas, en MIDI (60 = Do central). Las
 * clases de altura (pc), de 0 a 11 con 0 = Do.
 * ========================================================================== */

(function (global) {
    "use strict";

    const T = global.KharoTheory || {};

    /* --- Nombres --------------------------------------------------------- */

    const SOSTENIDOS = ["C", "C♯", "D", "D♯", "E", "F", "F♯", "G", "G♯", "A", "A♯", "B"];
    const BEMOLES = ["C", "D♭", "D", "E♭", "E", "F", "G♭", "G", "A♭", "A", "B♭", "B"];
    const ES = { C: "Do", D: "Re", E: "Mi", F: "Fa", G: "Sol", A: "La", B: "Si" };

    const mod12 = (n) => ((n % 12) + 12) % 12;

    // Las tonalidades que se escriben con bemoles, por su relativa mayor.
    const MAYORES_CON_BEMOLES = [5, 10, 3, 8, 1];
    // Cuánto hay que subir desde la tónica de cada modo hasta su relativa mayor.
    const A_RELATIVA_MAYOR = { mayor: 0, menor: 3, dorico: 10, frigio: 8, lidio: 7, mixolidio: 5 };

    function conBemoles(tono, modo) {
        return MAYORES_CON_BEMOLES.includes(mod12(tono + (A_RELATIVA_MAYOR[modo] || 0)));
    }
    // «B♭», «F♯»: cifrado americano, como lo escribe el resto de Kharo.
    function nombreNota(pc, bemoles) {
        return (bemoles ? BEMOLES : SOSTENIDOS)[mod12(pc)];
    }
    // «Si bemol», «Fa sostenido»: para las frases de la ayuda.
    function nombreNotaEs(pc, bemoles) {
        const n = nombreNota(pc, bemoles);
        const base = ES[n[0]];
        if (n[1] === "♭") return base + " bemol";
        if (n[1] === "♯") return base + " sostenido";
        return base;
    }

    /* --- Calidades de acorde ---------------------------------------------- *
     * Una tabla propia y corta: la banda solo necesita saber qué notas tiene
     * cada acorde de su biblioteca. `simbolo` es cómo se escribe. */
    const CALIDADES = {
        "":     { intervalos: [0, 4, 7], simbolo: "" },
        "m":    { intervalos: [0, 3, 7], simbolo: "m" },
        "5":    { intervalos: [0, 7], simbolo: "5" },
        "6":    { intervalos: [0, 4, 7, 9], simbolo: "6" },
        "69":   { intervalos: [0, 4, 7, 9, 14], simbolo: "6/9" },
        "m6":   { intervalos: [0, 3, 7, 9], simbolo: "m6" },
        "7":    { intervalos: [0, 4, 7, 10], simbolo: "7" },
        "9":    { intervalos: [0, 4, 7, 10, 14], simbolo: "9" },
        "7b9":  { intervalos: [0, 4, 7, 10, 13], simbolo: "7♭9" },
        "maj7": { intervalos: [0, 4, 7, 11], simbolo: "maj7" },
        "maj9": { intervalos: [0, 4, 7, 11, 14], simbolo: "maj9" },
        "m7":   { intervalos: [0, 3, 7, 10], simbolo: "m7" },
        "m9":   { intervalos: [0, 3, 7, 10, 14], simbolo: "m9" },
        "m7b5": { intervalos: [0, 3, 6, 10], simbolo: "m7♭5" },
        "dim7": { intervalos: [0, 3, 6, 9], simbolo: "°7" },
        "sus4": { intervalos: [0, 5, 7], simbolo: "sus4" },
        "7sus4": { intervalos: [0, 5, 7, 10], simbolo: "7sus4" }
    };

    /* --- Grados ----------------------------------------------------------- *
     * «bVII», «#iv», «ii»: la alteración delante y el número romano. La
     * mayúscula o minúscula no cambia la nota (eso lo dice la calidad), solo
     * cómo se lee. */
    const ROMANOS = ["I", "II", "III", "IV", "V", "VI", "VII"];
    const ESCALA_MAYOR = [0, 2, 4, 5, 7, 9, 11];

    function leerGrado(texto) {
        const m = /^([b#]*)([ivIV]+)$/.exec(texto);
        if (!m) throw new Error("Grado ilegible: " + texto);
        const numero = ROMANOS.indexOf(m[2].toUpperCase());
        if (numero < 0) throw new Error("Grado ilegible: " + texto);
        let alteracion = 0;
        for (const c of m[1]) alteracion += c === "b" ? -1 : 1;
        return { numero, alteracion, desdeTonica: mod12(ESCALA_MAYOR[numero] + alteracion), minuscula: m[2] === m[2].toLowerCase() };
    }
    function gradoBonito(texto) {
        return texto.replace(/^b/, "♭").replace(/^#/, "♯");
    }

    /* --- La biblioteca de progresiones -------------------------------------- *
     * Cada acorde: [grado, calidad, pulsos]. `modo` es la tonalidad en la que
     * se piensa la progresión: decide la escala de «Simple» y cómo se nombran
     * las notas. `estilo` es el que se le pone al elegirla, si no hay otro. */
    const PROGRESIONES = [
        // --- Pop y rock
        { id: "pop-axis", nombre: "I–V–vi–IV", familia: "pop", modo: "mayor", estilo: "pop",
          acordes: [["I", "", 4], ["V", "", 4], ["vi", "m", 4], ["IV", "", 4]] },
        { id: "pop-sensible", nombre: "vi–IV–I–V", familia: "pop", modo: "mayor", estilo: "balada",
          acordes: [["vi", "m", 4], ["IV", "", 4], ["I", "", 4], ["V", "", 4]] },
        { id: "doo-wop", nombre: "I–vi–IV–V", familia: "pop", modo: "mayor", estilo: "balada",
          acordes: [["I", "", 4], ["vi", "m", 4], ["IV", "", 4], ["V", "", 4]] },
        { id: "tres-acordes", nombre: "I–IV–V–IV", familia: "pop", modo: "mayor", estilo: "rock",
          acordes: [["I", "", 4], ["IV", "", 4], ["V", "", 4], ["IV", "", 4]] },
        { id: "menor-pop", nombre: "i–♭VI–♭III–♭VII", familia: "pop", modo: "menor", estilo: "pop",
          acordes: [["i", "m", 4], ["bVI", "", 4], ["bIII", "", 4], ["bVII", "", 4]] },
        { id: "andaluza", nombre: "Cadencia andaluza", familia: "latina", modo: "menor", estilo: "rock",
          acordes: [["i", "m", 4], ["bVII", "", 4], ["bVI", "", 4], ["V", "", 4]] },

        // --- Jazz
        { id: "ii-v-i", nombre: "ii–V–I mayor", familia: "jazz", modo: "mayor", estilo: "swing",
          acordes: [["ii", "m7", 4], ["V", "7", 4], ["I", "maj7", 8]] },
        { id: "ii-v-i-menor", nombre: "ii–V–i menor", familia: "jazz", modo: "menor", estilo: "swing",
          acordes: [["ii", "m7b5", 4], ["V", "7b9", 4], ["i", "m6", 8]] },
        { id: "turnaround", nombre: "I–vi–ii–V", familia: "jazz", modo: "mayor", estilo: "swing",
          acordes: [["I", "maj7", 4], ["vi", "m7", 4], ["ii", "m7", 4], ["V", "7", 4]] },
        { id: "rhythm-a", nombre: "Rhythm changes (A)", familia: "jazz", modo: "mayor", estilo: "swing",
          acordes: [["I", "6", 2], ["vi", "m7", 2], ["ii", "m7", 2], ["V", "7", 2],
                    ["I", "6", 2], ["vi", "m7", 2], ["ii", "m7", 2], ["V", "7", 2],
                    ["I", "6", 2], ["I", "7", 2], ["IV", "maj7", 2], ["iv", "m6", 2],
                    ["I", "6", 2], ["vi", "m7", 2], ["ii", "m7", 2], ["V", "7", 2]] },
        { id: "balada-jazz", nombre: "Balada: I–IV–iii–vi", familia: "jazz", modo: "mayor", estilo: "jazz-lento",
          acordes: [["I", "maj7", 4], ["IV", "maj7", 4], ["iii", "m7", 4], ["vi", "m7", 4], ["ii", "m7", 4], ["V", "7sus4", 2], ["V", "7", 2], ["I", "maj7", 8]] },

        // --- Blues
        { id: "blues-12", nombre: "Blues de 12", familia: "blues", modo: "mayor", estilo: "shuffle",
          acordes: [["I", "7", 16], ["IV", "7", 8], ["I", "7", 8], ["V", "7", 4], ["IV", "7", 4], ["I", "7", 4], ["V", "7", 4]] },
        { id: "blues-jazz", nombre: "Blues de jazz", familia: "blues", modo: "mayor", estilo: "swing",
          acordes: [["I", "7", 4], ["IV", "7", 4], ["I", "7", 4], ["v", "m7", 2], ["I", "7", 2],
                    ["IV", "7", 4], ["#iv", "dim7", 4], ["I", "7", 4], ["VI", "7", 4],
                    ["ii", "m7", 4], ["V", "7", 4], ["I", "7", 2], ["VI", "7", 2], ["ii", "m7", 2], ["V", "7", 2]] },
        { id: "blues-menor", nombre: "Blues menor", familia: "blues", modo: "menor", estilo: "shuffle",
          acordes: [["i", "m7", 16], ["iv", "m7", 8], ["i", "m7", 8], ["bVI", "7", 4], ["V", "7", 4], ["i", "m7", 4], ["V", "7", 4]] },

        // --- Modal: un color, mucho tiempo
        { id: "vamp-dorico", nombre: "Vamp dórico: i7–IV7", familia: "modal", modo: "dorico", estilo: "funk",
          acordes: [["i", "m7", 8], ["IV", "7", 8]] },
        { id: "vamp-mixolidio", nombre: "Mixolidio: I–♭VII", familia: "modal", modo: "mixolidio", estilo: "rock",
          acordes: [["I", "", 8], ["bVII", "", 8]] },
        { id: "vamp-lidio", nombre: "Lidio: I–II", familia: "modal", modo: "lidio", estilo: "balada",
          acordes: [["I", "maj7", 8], ["II", "", 8]] },
        { id: "vamp-frigio", nombre: "Frigio: i–♭II", familia: "modal", modo: "frigio", estilo: "rock",
          acordes: [["i", "m", 8], ["bII", "", 8]] },
        { id: "un-acorde", nombre: "Un acorde: i m7", familia: "modal", modo: "dorico", estilo: "funk",
          acordes: [["i", "m7", 16]] },

        // --- Latina
        { id: "bossa", nombre: "Bossa: I–ii–V", familia: "latina", modo: "mayor", estilo: "bossa",
          acordes: [["I", "69", 8], ["ii", "m9", 4], ["V", "7", 4]] },
        { id: "reggae", nombre: "Reggae: I–IV", familia: "latina", modo: "mayor", estilo: "reggae",
          acordes: [["I", "", 8], ["IV", "", 8]] }
    ];

    const FAMILIAS = [
        { id: "pop", nombre: "Pop y rock" },
        { id: "jazz", nombre: "Jazz" },
        { id: "blues", nombre: "Blues" },
        { id: "modal", nombre: "Modal" },
        { id: "latina", nombre: "Latina" }
    ];

    /* --- Estilos ----------------------------------------------------------- *
     * 0.24: cuarenta y dos ritmos en cinco familias, y una batería que no repite el compás.
     *
     * `bateria` es una lista de compases: el primero es el de siempre y los
     * demás, variantes que entran de vez en cuando (la última, cerrando cada
     * cuatro). Cada fila tiene 16 casillas, o 12 en los compases de tresillos.
     *   X acento · x golpe · o flojo · g fantasma · ? fantasma que a veces no sale
     * En los estilos con swing, las corcheas a contratiempo se retrasan según
     * `swing` (0,5 = recto, 0,67 = tresillo); `swing16` hace lo mismo con las
     * semicorcheas. `atras`: milisegundos que se retrasa la caja.
     * `remate`: con qué cierra la batería cada ocho compases.
     * `sonidos`: el instrumento de cada uno si no eliges otro. */
    const ESTILOS = [
        // --- Pop y rock
        { id: "pop", nombre: "Pop", familia: "pop", tempo: 100, swing: 0.5, remate: "recto", atras: 3,
          bateria: [
              { bombo: "X.......x.x.....", caja: "....X.......X...", hhc: "x.o.x.o.x.o.x.o." },
              { bombo: "X.....x.x.x.....", caja: "....X..?....X..?", hhc: "x.o.x.o.x.o.x.o." },
              { bombo: "X.......x.x...o.", caja: "....X..g.g..X...", hhc: "x.o.x.o.x.o.x...", hho: "..............x." }],
          comp: "blancas", ritmoGuitarra: "pop", sonidos: { bajo: "electrico", piano: "piano", guitarra: "acustica" },
          figuras: { bateria: "estilo", bajo: "corcheas", piano: "blancas", guitarra: "ritmo" } },
        { id: "rock", nombre: "Rock", familia: "pop", tempo: 120, swing: 0.5, remate: "recto",
          bateria: [
              { bombo: "X.....x.x.......", caja: "....X.......X...", hhc: "X.x.X.x.X.x.X.x." },
              { bombo: "X.....x.x.x.....", caja: "....X.......X..?", hhc: "X.x.X.x.X.x.X.x." },
              { bombo: "X..x..x.x.......", caja: "....X.......X.o.", hhc: "X.x.X.x.X.x.X...", hho: "..............x." }],
          comp: "blancas", ritmoGuitarra: "negras", sonidos: { bajo: "electrico", piano: "piano", guitarra: "electrica" },
          figuras: { bateria: "estilo", bajo: "corcheas", piano: "redondas", guitarra: "negras" } },
        { id: "balada", nombre: "Balada", familia: "pop", tempo: 72, swing: 0.5, remate: "suave", atras: 5,
          bateria: [
              { bombo: "x.........o.....", aro: "....x.......x...", hhc: "o.g.o.g.o.g.o.g." },
              { bombo: "x......o..o.....", aro: "....x.......x...", hhc: "o.g.o.g.o.g.o.g." },
              { bombo: "x.........o...o.", aro: "....x.......x...", hhc: "o.g.o.g.o.g.o...", hho: "..............o." }],
          comp: "redondas", ritmoGuitarra: "arpegio", sonidos: { bajo: "electrico", piano: "piano", guitarra: "acustica" },
          figuras: { bateria: "estilo", bajo: "blancas", piano: "redondas", guitarra: "ritmo" } },
        { id: "soul", nombre: "Soul", familia: "pop", tempo: 104, swing: 0.52, remate: "recto", atras: 7,
          bateria: [
              { bombo: "X..x....x.x.....", caja: "....X.......X...", hhc: "x.o.x.o.x.o.x.o." },
              { bombo: "X..x....x.x...o.", caja: "....X..g....X..g", hhc: "x.o.x.o.x.o.x.o." },
              { bombo: "X..x..o.x.x.....", caja: "....X..g.g..X...", hhc: "x.o.x.o.x.o.x...", hho: "..............x." }],
          comp: ["soul", "soul2"], ritmoGuitarra: "contratiempo", sonidos: { bajo: "electrico", piano: "rhodes", guitarra: "electrica" },
          bajo: [[[0, "r", .9, .9], [1.5, "r", .4, .6], [2, "5", .9, .8], [3, "6", .4, .65], [3.5, "5", .4, .6]],
                 [[0, "r", .9, .9], [1.5, "5", .4, .6], [2, "r", .9, .8], [3, "3", .4, .7], [3.5, "a", .4, .65]]],
          figuras: { bateria: "estilo", bajo: "estilo", piano: "comping", guitarra: "ritmo" } },
        { id: "disco", nombre: "Disco", familia: "pop", tempo: 116, swing: 0.5, remate: "recto",
          bateria: [
              { bombo: "X...X...X...X...", caja: "....x.......x...", hho: "..x...x...x...x.", hhc: "x...x...x...x..." },
              { bombo: "X...X...X...X...", caja: "....x.......x..g", hho: "..x...x...x...x.", hhc: "xg..xg..xg..xg.." }],
          comp: ["contratiempos", "soul"], ritmoGuitarra: "disco", sonidos: { bajo: "electrico", piano: "rhodes", guitarra: "electrica" },
          bajo: [[[0, "r", .4, .85], [.5, "8", .35, .7], [1, "r", .4, .8], [1.5, "8", .35, .7], [2, "r", .4, .85], [2.5, "8", .35, .7], [3, "r", .4, .8], [3.5, "8", .35, .7]],
                 [[0, "r", .4, .85], [.5, "8", .35, .7], [1, "r", .4, .8], [1.5, "8", .35, .7], [2, "5", .4, .85], [2.5, "7", .35, .7], [3, "8", .4, .8], [3.5, "a", .35, .7]]],
          figuras: { bateria: "estilo", bajo: "estilo", piano: "comping", guitarra: "ritmo" } },
        { id: "country", nombre: "Country", familia: "pop", tempo: 108, swing: 0.5, remate: "suave",
          bateria: [
              { bombo: "x.......x.......", escobilla: "ogXgogXgogXgogXg", hhp: "....o.......o..." },
              { bombo: "x.......x.....o.", escobilla: "ogXgogXgogXgoxXg", hhp: "....o.......o..." }],
          comp: "contratiempos", ritmoGuitarra: "country", sonidos: { bajo: "contrabajo", piano: "piano", guitarra: "acustica" },
          bajo: [[[0, "r", 1.6, .85], [2, "5", 1.6, .8]], [[0, "r", 1.6, .85], [2, "5", .9, .8], [3, "a", .9, .7]]],
          figuras: { bateria: "estilo", bajo: "estilo", piano: "comping", guitarra: "ritmo" } },
        { id: "rock-and-roll", nombre: "Rock and roll", familia: "pop", tempo: 164, swing: 0.56, remate: "recto",
          bateria: [
              { bombo: "X.......x.x.....", caja: "....X.......X...", ride: "x.x.x.x.x.x.x.x." },
              { bombo: "X.......x.x.....", caja: "....X.....x.X...", ride: "x.x.x.x.x.x.x.x." }],
          comp: ["corcheas", "contratiempos"], ritmoGuitarra: "chuck", sonidos: { bajo: "contrabajo", piano: "piano", guitarra: "electrica" },
          bajo: [[[0, "r", .9, .9], [1, "3", .9, .75], [2, "5", .9, .85], [3, "6", .9, .75]], [[0, "8", .9, .9], [1, "6", .9, .75], [2, "5", .9, .85], [3, "3", .9, .75]]],
          figuras: { bateria: "estilo", bajo: "estilo", piano: "comping", guitarra: "ritmo" } },
        { id: "punk", nombre: "Punk", familia: "pop", tempo: 176, swing: 0.5, remate: "recto",
          bateria: [
              { bombo: "X.....x.X.x.....", caja: "....X.......X...", hho: "x...x...x...x..." },
              { bombo: "X.x...x.X.x...x.", caja: "....X.......X...", hho: "x...x...x...x..." }],
          comp: "redondas", ritmoGuitarra: "punk", sonidos: { bajo: "electrico", piano: "piano", guitarra: "electrica" },
          figuras: { bateria: "estilo", bajo: "corcheas", piano: "redondas", guitarra: "ritmo" } },
        { id: "metal", nombre: "Metal", familia: "pop", tempo: 138, swing: 0.5, remate: "recto",
          bateria: [
              { bombo: "X.xxX.xxX.xxX.xx", caja: "....X.......X...", ride: "x...x...x...x..." },
              { bombo: "X.xxX.xxXxxxX.xx", caja: "....X.......X...", hho: "x...x...x...x..." }],
          comp: "redondas", ritmoGuitarra: "galope", sonidos: { bajo: "electrico", piano: "piano", guitarra: "electrica" },
          bajo: [[[0, "r", .4, .95], [.5, "r", .2, .7], [.75, "r", .2, .7], [1, "r", .4, .9], [1.5, "r", .2, .7], [1.75, "r", .2, .7], [2, "r", .4, .95], [2.5, "r", .2, .7], [2.75, "r", .2, .7], [3, "r", .4, .9], [3.5, "5", .2, .7], [3.75, "5", .2, .7]]],
          figuras: { bateria: "estilo", bajo: "estilo", piano: "redondas", guitarra: "ritmo" } },
        { id: "folk", nombre: "Folk", familia: "pop", tempo: 96, swing: 0.5, remate: "suave",
          bateria: [
              { bombo: "x.......x.......", escobilla: "o.g.x.g.o.g.x.g." },
              { bombo: "x.......x.....o.", escobilla: "o.g.x.ggo.g.x.g." }],
          comp: "redondas", ritmoGuitarra: "travis", sonidos: { bajo: "contrabajo", piano: "piano", guitarra: "acustica" },
          bajo: [[[0, "r", 1.7, .8], [2, "5", 1.7, .72]], [[0, "r", 1.7, .8], [2, "3", .9, .7], [3, "5", .9, .68]]],
          figuras: { bateria: "estilo", bajo: "estilo", piano: "redondas", guitarra: "ritmo" } },
        { id: "motown", nombre: "Motown", familia: "pop", tempo: 124, swing: 0.52, remate: "recto", atras: 3,
          bateria: [
              { bombo: "X.....x.x.......", caja: "X...X...X...X...", hhc: "x.x.x.x.x.x.x.x." },
              { bombo: "X.....x.x.....x.", caja: "X...X...X...X.g.", hhc: "x.x.x.x.x.x.x.x." }],
          comp: ["negras", "soul"], ritmoGuitarra: "contratiempo", sonidos: { bajo: "electrico", piano: "piano", guitarra: "electrica" },
          bajo: [[[0, "r", .9, .9], [1.5, "r", .4, .65], [2, "3", .4, .8], [2.5, "5", .4, .7], [3, "6", .4, .75], [3.5, "5", .4, .65]], [[0, "r", .4, .9], [.5, "8", .4, .65], [1.5, "5", .4, .7], [2, "r", .9, .85], [3, "5", .4, .7], [3.5, "a", .4, .65]]],
          figuras: { bateria: "estilo", bajo: "estilo", piano: "comping", guitarra: "ritmo" } },

        // --- Jazz
        { id: "swing", nombre: "Swing", familia: "jazz", tempo: 140, swing: 0.64, jazz: true, remate: "jazz",
          bateria: [
              { ride: "x...X.o.x...X.o.", hhp: "....x.......x...", bombo: "g...g...g...g...", caja: "......?.......?." },
              { ride: "x...X.o.x...X.o.", hhp: "....x.......x...", bombo: "g...g...g...g.g.", caja: "..........g....." },
              { ride: "x.o.X...x...X.o.", hhp: "....x.......x...", bombo: "g...g...g.o.g...", caja: "......g.......g." },
              { ride: "x...X.o.x.o.X.o.", hhp: "....x.......x...", bombo: "g...g...g...g...", caja: "..o...g...o....." }],
          comp: ["charleston", "jazz2", "jazz3", "jazz4"], ritmoGuitarra: "freddie", sonidos: { bajo: "contrabajo", piano: "piano", guitarra: "electrica" },
          figuras: { bateria: "estilo", bajo: "walking", piano: "comping", guitarra: "ritmo" } },
        { id: "swing-escobillas", nombre: "Swing con escobillas", familia: "jazz", tempo: 120, swing: 0.64, jazz: true, remate: "ninguno",
          bateria: [
              { barrido: "x.......x.......", escobilla: "o...x.g.o...x.g.", hhp: "....x.......x...", bombo: "g.......g......." },
              { barrido: "x.......x.......", escobilla: "o...x.g.o.g.x.g.", hhp: "....x.......x...", bombo: "g.......g.....g." }],
          comp: ["jazz2", "charleston", "jazz4"], ritmoGuitarra: "freddie", sonidos: { bajo: "contrabajo", piano: "piano", guitarra: "electrica" },
          figuras: { bateria: "estilo", bajo: "walking", piano: "comping", guitarra: "ritmo" } },
        { id: "jazz-lento", nombre: "Jazz lento", familia: "jazz", tempo: 66, swing: 0.62, jazz: true, remate: "ninguno", atras: 4,
          bateria: [
              { barrido: "x.......x.......", escobilla: "g...o.g.g...o.g.", hhp: "....x.......x..." },
              { barrido: "x.......x.......", escobilla: "g...o.g.g.g.o.g.", hhp: "....x.......x...", bombo: "g.........g....." }],
          comp: ["redondas", "lento2"], ritmoGuitarra: "freddie", sonidos: { bajo: "contrabajo", piano: "piano", guitarra: "electrica" },
          figuras: { bateria: "escobillas", bajo: "blancas", piano: "comping", guitarra: "redondas" } },
        { id: "bossa", nombre: "Bossa", familia: "jazz", tempo: 128, swing: 0.5, jazz: true, remate: "ninguno",
          bateria: [
              { aro: "x..x..x...x..x..", bombo: "x..oo..oo..oo..o", hhc: "o.g.o.g.o.g.o.g.", hhp: "....g.......g..." },
              { aro: "x..x..x...x..x..", bombo: "x..oo..oo..oo..o", hhc: "o.ggo.g.o.g.o.gg", hhp: "....g.......g..." }],
          comp: ["bossa", "bossa2"], ritmoGuitarra: "bossa", sonidos: { bajo: "contrabajo", piano: "piano", guitarra: "nylon" },
          figuras: { bateria: "estilo", bajo: "bossa", piano: "comping", guitarra: "ritmo" } },
        { id: "samba", nombre: "Samba", familia: "jazz", tempo: 100, swing: 0.5, remate: "suave",
          bateria: [
              { bombo: "o..xX..xo..xX..x", hhc: "xgoxxgoxxgoxxgox", aro: "x.x..x.x.x..x.x." },
              { bombo: "o..xX..xo..xX..x", hhc: "xgoxxgoxxgoxxgox", aro: ".x.x.x..x.x..x.x" }],
          comp: ["samba", "bossa2"], ritmoGuitarra: "samba", sonidos: { bajo: "contrabajo", piano: "piano", guitarra: "nylon" },
          bajo: [[[0, "r", .7, .7], [.75, "r", .2, .5], [1, "5b", .7, .9], [1.75, "5b", .2, .5], [2, "r", .7, .7], [2.75, "r", .2, .5], [3, "5b", .7, .9], [3.75, "a", .2, .55]]],
          figuras: { bateria: "estilo", bajo: "estilo", piano: "comping", guitarra: "ritmo" } },
        { id: "bebop", nombre: "Bebop", familia: "jazz", tempo: 220, swing: 0.58, remate: "jazz", jazz: true,
          bateria: [
              { ride: "x...X.o.x...X.o.", hhp: "....x.......x...", bombo: "g...g...g...g...", caja: "......g........." },
              { ride: "x...X.o.x...X.o.", hhp: "....x.......x...", bombo: "g...g...g.....o.", caja: "..o.......g....." },
              { ride: "x.o.X...x...X.o.", hhp: "....x.......x...", bombo: "g.....o.g...g...", caja: "..........o...g." }],
          comp: ["jazz2", "jazz4", "jazz3", "charleston"], ritmoGuitarra: "freddie", sonidos: { bajo: "contrabajo", piano: "piano", guitarra: "electrica" },
          figuras: { bateria: "estilo", bajo: "walking", piano: "comping", guitarra: "ritmo" } },
        { id: "gitano", nombre: "Jazz gitano", familia: "jazz", tempo: 190, swing: 0.6, remate: "ninguno", jazz: true,
          bateria: [
              { escobilla: "g...x...g...x..." }],
          comp: ["redondas", "blancas"], ritmoGuitarra: "pompe", sonidos: { bajo: "contrabajo", piano: "piano", guitarra: "acustica" },
          bajo: [[[0, "r", .9, .9], [2, "5", .9, .85]], [[0, "r", .9, .9], [2, "5", .9, .85], [3, "a", .7, .65]]],
          figuras: { bateria: "estilo", bajo: "estilo", piano: "comping", guitarra: "ritmo" } },
        { id: "baiao", nombre: "Baião", familia: "jazz", tempo: 104, swing: 0.5, remate: "suave",
          bateria: [
              { bombo: "X..x..o.X..x..o.", aro: "...x..x....x..x.", hhc: "xooxxooxxooxxoox" },
              { bombo: "X..x..o.X..x..o.", aro: "...x..x...xx..x.", hhc: "xooxxooxxooxxoox" }],
          comp: ["tresillo", "bossa2"], ritmoGuitarra: "tresillo", sonidos: { bajo: "electrico", piano: "piano", guitarra: "nylon" },
          bajo: [[[0, "r", .7, .9], [.75, "5", 1.1, .8], [2, "r", .7, .85], [2.75, "5", 1.1, .75]]],
          figuras: { bateria: "estilo", bajo: "estilo", piano: "comping", guitarra: "ritmo" } },

        // --- Blues y groove
        { id: "shuffle", nombre: "Blues shuffle", familia: "blues", tempo: 96, swing: 0.67, remate: "recto", atras: 4,
          bateria: [
              { bombo: "X.......x.......", caja: "....X.......X...", hhc: "x.o.x.o.x.o.x.o." },
              { bombo: "X.....o.x.......", caja: "..g.X.g...g.X.g.", hhc: "x.o.x.o.x.o.x.o." },
              { bombo: "X.......x.....o.", caja: "....X.g...g.X...", hhc: "x.o.x.o.x.o.x...", hho: "..............x." }],
          comp: ["charleston", "jazz4"], ritmoGuitarra: "shuffle", sonidos: { bajo: "electrico", piano: "piano", guitarra: "electrica" },
          bajo: [[[0, "r", .9, .9], [1, "3", .9, .75], [2, "5", .9, .85], [3, "6", .9, .75]], [[0, "8", .9, .9], [1, "7", .9, .75], [2, "5", .9, .85], [3, "3", .45, .75], [3.5, "a", .4, .65]]],
          figuras: { bateria: "estilo", bajo: "estilo", piano: "comping", guitarra: "ritmo" } },
        { id: "blues-lento", nombre: "Blues lento", familia: "blues", tempo: 56, swing: 0.5, rejilla: 12, remate: "tresillos", atras: 8,
          bateria: [
              { bombo: "x....ox.....", caja: "...X.....X..", hhc: "xooxooxooxoo" },
              { bombo: "x....ox....o", caja: "...X..g..X.g", hhc: "xooxooxooxoo" },
              { bombo: "x....ox....o", caja: "...X.....X..", hhc: "xooxooxoox..", hho: "...........x" }],
          comp: ["triadas12", "triadas12b"], ritmoGuitarra: "lento12", sonidos: { bajo: "electrico", piano: "piano", guitarra: "electrica" },
          bajo: [[[0, "r", .6, .9], [.667, "r", .3, .6], [1, "3", .9, .75], [2, "5", .6, .85], [2.667, "5", .3, .6], [3, "6", .9, .75]], [[0, "r", .9, .9], [1, "5", .9, .75], [2, "8", .6, .85], [2.667, "7", .3, .6], [3, "5", .6, .75], [3.667, "a", .3, .65]]],
          figuras: { bateria: "estilo", bajo: "estilo", piano: "comping", guitarra: "ritmo" } },
        { id: "funk", nombre: "Funk", familia: "blues", tempo: 96, swing: 0.5, swing16: 0.54, remate: "recto", atras: 4,
          bateria: [
              { bombo: "X..x..x...x..o..", caja: "....X..g.g..X..g", hhc: "xoxoxoxoxoxoxoxo" },
              { bombo: "X.x...x...x..x..", caja: "....X..g.g.gX..g", hhc: "xoxoxoxoxoxoxoxo" },
              { bombo: "X..x..x...x.....", caja: "....X..g.g..X.g.", hhc: "xoxoxoxoxoxoxo..", hho: "..............x." }],
          comp: ["funk", "funk2"], ritmoGuitarra: "funk", sonidos: { bajo: "electrico", piano: "rhodes", guitarra: "electrica" },
          bajo: [[[0, "r", .45, 1], [.75, "r", .2, .55], [1.5, "8", .25, .75], [2.5, "r", .3, .8], [3, "5", .3, .6], [3.5, "7", .3, .65]],
                 [[0, "r", .45, 1], [1.25, "7", .2, .6], [1.5, "8", .3, .8], [2.5, "r", .2, .75], [2.75, "r", .2, .5], [3.25, "5", .2, .6], [3.5, "a", .3, .7]]],
          figuras: { bateria: "estilo", bajo: "estilo", piano: "comping", guitarra: "ritmo" } },
        { id: "neo-soul", nombre: "Neo soul", familia: "blues", tempo: 82, swing: 0.5, swing16: 0.6, remate: "ninguno", atras: 16,
          bateria: [
              { bombo: "X......x..x.....", caja: "....x.......x...", hhc: "x.oox.ogx.oox.og" },
              { bombo: "X..o...x..x....o", caja: "....x..g....x...", hhc: "x.oox.ogx.oox.og" },
              { bombo: "X......x..x..o..", caja: "....x....g..x..g", hhc: "x.oox.ogx.oox...", hho: "..............o." }],
          comp: ["neo", "neo2"], ritmoGuitarra: "neo", sonidos: { bajo: "electrico", piano: "rhodes", guitarra: "electrica" },
          bajo: [[[0, "r", 1.2, .9], [1.75, "5", .2, .55], [2.5, "r", .9, .8], [3.75, "a", .2, .6]], [[0, "r", .7, .9], [.75, "8", .5, .65], [2.5, "7", .4, .7], [3, "5", .7, .7]]],
          figuras: { bateria: "estilo", bajo: "estilo", piano: "comping", guitarra: "ritmo" } },
        { id: "boogie", nombre: "Boogie", familia: "blues", tempo: 148, swing: 0.64, remate: "recto",
          bateria: [
              { bombo: "X...x...X...x...", caja: "....X.......X...", hhc: "x.o.x.o.x.o.x.o." },
              { bombo: "X...x...X...x...", caja: "....X.g...g.X.g.", hhc: "x.o.x.o.x.o.x.o." }],
          comp: ["charleston", "contratiempos"], ritmoGuitarra: "shuffle", sonidos: { bajo: "contrabajo", piano: "piano", guitarra: "electrica" },
          bajo: [[[0, "r", .45, .9], [.5, "r", .35, .6], [1, "3", .45, .8], [1.5, "3", .35, .55], [2, "5", .45, .85], [2.5, "5", .35, .6], [3, "6", .45, .8], [3.5, "6", .35, .55]], [[0, "8", .45, .9], [.5, "8", .35, .6], [1, "7", .45, .8], [1.5, "7", .35, .55], [2, "6", .45, .85], [2.5, "6", .35, .6], [3, "5", .45, .8], [3.5, "a", .35, .6]]],
          figuras: { bateria: "estilo", bajo: "estilo", piano: "comping", guitarra: "ritmo" } },
        { id: "gospel", nombre: "Gospel", familia: "blues", tempo: 66, swing: 0.5, remate: "tresillos", rejilla: 12, atras: 6,
          bateria: [
              { bombo: "X....xx.....", caja: "...X.....X..", ride: "xooxooxooxoo" },
              { bombo: "X..x.xx....x", caja: "...X.....X.g", ride: "xooxooxooxoo" }],
          comp: ["triadas12b", "triadas12"], ritmoGuitarra: "lento12", sonidos: { bajo: "electrico", piano: "rhodes", guitarra: "electrica" },
          bajo: [[[0, "r", 1.6, .9], [1.667, "5", .3, .6], [2, "r", .9, .85], [3, "3", .6, .7], [3.667, "a", .3, .65]], [[0, "r", .9, .9], [1, "3", .9, .72], [2, "5", .9, .82], [3, "6", .6, .72], [3.667, "a", .3, .65]]],
          figuras: { bateria: "estilo", bajo: "estilo", piano: "comping", guitarra: "ritmo" } },
        { id: "afrobeat", nombre: "Afrobeat", familia: "blues", tempo: 108, swing: 0.5, remate: "ninguno", swing16: 0.53,
          bateria: [
              { bombo: "X.....x...x..x..", caja: "....g..x....x..g", hhc: "x.xox.xox.xox.xo" },
              { bombo: "X..x..x...x.....", caja: "....x..g..g.x...", hhc: "x.xox.xox.xox.x.", hho: "...............o" }],
          comp: ["afro", "funk2"], ritmoGuitarra: "afro", sonidos: { bajo: "electrico", piano: "rhodes", guitarra: "electrica" },
          bajo: [[[0, "r", .4, .9], [.75, "r", .2, .6], [1.5, "5", .4, .8], [2.5, "7", .4, .75], [3, "8", .4, .75]], [[0, "r", .4, .9], [1.5, "5", .3, .8], [2, "7", .3, .7], [2.5, "8", .4, .8], [3.5, "7", .3, .65]]],
          figuras: { bateria: "estilo", bajo: "estilo", piano: "comping", guitarra: "ritmo" } },

        // --- Latina y Caribe
        { id: "cumbia", nombre: "Cumbia", familia: "latina", tempo: 92, swing: 0.5, remate: "suave",
          bateria: [
              { bombo: "x...x...x...x...", hhc: "x.oox.oox.oox.oo", tombajo: "......o.......o.", campana: "x...o...x...o..." },
              { bombo: "x...x...x...x...", hhc: "x.oox.oox.oox.oo", tombajo: "......o......oo.", tomalto: "...........o....", campana: "x...o...x...o..." }],
          comp: "contratiempos", ritmoGuitarra: "skank8", sonidos: { bajo: "electrico", piano: "piano", guitarra: "acustica" },
          bajo: [[[0, "r", 1.4, .9], [2, "3", .9, .8], [3, "5", .9, .8]], [[0, "r", 1.4, .9], [2, "5", .9, .8], [3, "8", .9, .75]]],
          figuras: { bateria: "estilo", bajo: "estilo", piano: "comping", guitarra: "ritmo" } },
        { id: "cha-cha-cha", nombre: "Cha-cha-chá", familia: "latina", tempo: 116, swing: 0.5, remate: "suave",
          bateria: [
              { campana: "X...x...X...x...", aro: "....x...........", tomalto: "............o.o.", bombo: "......o.........", hhc: "..o...o...o...o." },
              { campana: "X...x...X...x...", aro: "....x.....o.....", tomalto: "............o.x.", bombo: "......o.......o.", hhc: "..o...o...o...o." }],
          comp: ["montuno", "montuno2"], ritmoGuitarra: "skank8", sonidos: { bajo: "contrabajo", piano: "piano", guitarra: "nylon" },
          bajo: [[[0, "r", 1.3, .85], [1.5, "5", 1.2, .8], [3, "8", .9, .8]], [[0, "r", 1.3, .85], [1.5, "5", 1.2, .8], [3, "5", .4, .75], [3.5, "a", .4, .65]]],
          figuras: { bateria: "estilo", bajo: "estilo", piano: "comping", guitarra: "ritmo" } },
        { id: "bolero", nombre: "Bolero", familia: "latina", tempo: 84, swing: 0.5, remate: "suave", atras: 4,
          bateria: [
              { aro: "x..oo.o.x...x...", hhc: "o.o.o.o.o.o.o.o.", tombajo: "............o.o.", bombo: "o.........o....." },
              { aro: "x..oo.o.x...x...", hhc: "o.o.o.o.o.o.o.o.", tomalto: "............o...", tombajo: "..............o.", bombo: "o.........o....." }],
          comp: ["blancas", "lento2"], ritmoGuitarra: "bolero", sonidos: { bajo: "contrabajo", piano: "piano", guitarra: "nylon" },
          bajo: [[[0, "r", 1.8, .85], [2, "5", .9, .75], [3, "8", .9, .7]], [[0, "r", 1.8, .85], [2, "3", .9, .75], [3, "5", .9, .7]]],
          figuras: { bateria: "estilo", bajo: "estilo", piano: "comping", guitarra: "ritmo" } },
        { id: "reggae", nombre: "Reggae", familia: "latina", tempo: 76, swing: 0.56, remate: "suave", atras: 6,
          bateria: [
              { bombo: "........X.......", aro: "........X.......", hhc: "o.x.o.x.o.x.o.x." },
              { bombo: "........X.......", aro: "........X....g..", hhc: "o.x.o.xgo.x.o.x." },
              { bombo: "........X.......", aro: "........X.......", hhc: "o.x.o.x.o.x.o...", hho: "..............x." }],
          comp: "burbuja", ritmoGuitarra: "skank", sonidos: { bajo: "electrico", piano: "rhodes", guitarra: "electrica" },
          bajo: [[[0, "r", .9, .95], [1.5, "r", .4, .75], [2, "5", .9, .9], [3, "3", .4, .75], [3.5, "r", .4, .7]], [[.5, "r", .4, .8], [1, "r", .9, .9], [2.5, "5", .4, .75], [3, "8", .9, .85]]],
          figuras: { bateria: "estilo", bajo: "estilo", piano: "comping", guitarra: "ritmo" } },
        { id: "salsa", nombre: "Salsa", familia: "latina", tempo: 184, swing: 0.5, remate: "suave",
          bateria: [
              { campana: "X...x.x.X...x.x.", aro: "....x.x...x..x..", tomalto: "..............oo", bombo: "......x.......o." },
              { campana: "X...x.x.X...x.x.", aro: "....x.x...x..x..", tomalto: "......o.......oo", bombo: "......x.......o." }],
          comp: ["montuno2", "montuno"], ritmoGuitarra: "skank8", sonidos: { bajo: "contrabajo", piano: "piano", guitarra: "nylon" },
          bajo: [[[1.5, "5", 1.4, .88], [3, "8", 1, .85]], [[1.5, "3", 1.4, .85], [3, "5", 1, .85]]],
          figuras: { bateria: "estilo", bajo: "estilo", piano: "comping", guitarra: "ritmo" } },
        { id: "merengue", nombre: "Merengue", familia: "latina", tempo: 138, swing: 0.5, remate: "suave",
          bateria: [
              { bombo: "X...X...X...X...", hhc: "xooxxoxoxooxxoxo", tombajo: "............o.oo", aro: "x..x..x.x..x..x." },
              { bombo: "X...X...X...X...", hhc: "xooxxoxoxooxxoxo", tomalto: "..........oo....", tombajo: "............o.oo", aro: "x..x..x.x..x..x." }],
          comp: ["montuno", "samba"], ritmoGuitarra: "skank8", sonidos: { bajo: "electrico", piano: "piano", guitarra: "acustica" },
          bajo: [[[0, "r", .9, .9], [1, "5", .9, .8], [2, "r", .9, .88], [3, "5", .9, .8]], [[0, "r", .9, .9], [1, "3", .9, .78], [2, "5", .9, .85], [3, "a", .9, .72]]],
          figuras: { bateria: "estilo", bajo: "estilo", piano: "comping", guitarra: "ritmo" } },
        { id: "bachata", nombre: "Bachata", familia: "latina", tempo: 126, swing: 0.5, remate: "suave",
          bateria: [
              { hhc: "x.o.x.o.x.o.X...", aro: "..o...o...o.....", tombajo: "............x...", bombo: "x.......x......." },
              { hhc: "x.oox.o.x.ooX...", aro: "..o...o...o.....", tombajo: "............x.o.", bombo: "x.......x......." }],
          comp: ["redondas", "lento2"], ritmoGuitarra: "bachata", sonidos: { bajo: "electrico", piano: "piano", guitarra: "acustica" },
          bajo: [[[0, "r", .9, .88], [1, "5", .4, .6], [2, "5", .9, .8], [3, "8", .9, .85]], [[0, "r", .9, .88], [2, "3", .9, .78], [3, "5", .9, .85]]],
          figuras: { bateria: "estilo", bajo: "estilo", piano: "comping", guitarra: "ritmo" } },
        { id: "vallenato", nombre: "Vallenato", familia: "latina", tempo: 100, swing: 0.5, remate: "suave",
          bateria: [
              { bombo: "x.....x.x.......", hhc: "x.oox.oox.oox.oo", tomalto: "....o.....o.....", tombajo: "..............o." },
              { bombo: "x.....x.x.....o.", hhc: "x.oox.oox.oox.oo", tomalto: "....o.....o.o..." }],
          comp: ["soul2", "contratiempos"], ritmoGuitarra: "vallenato", sonidos: { bajo: "electrico", piano: "piano", guitarra: "acustica" },
          bajo: [[[0, "r", 1.3, .9], [1.5, "5", .4, .7], [2, "3", .9, .82], [3, "5", .9, .78]], [[.5, "r", .9, .8], [1.5, "5", .4, .72], [2, "8", .9, .84], [3, "5", .9, .76]]],
          figuras: { bateria: "estilo", bajo: "estilo", piano: "comping", guitarra: "ritmo" } },
        { id: "ska", nombre: "Ska", familia: "latina", tempo: 156, swing: 0.5, remate: "recto",
          bateria: [
              { bombo: "X...X...X...X...", caja: "....X.......X...", hhc: "o.x.o.x.o.x.o.x." },
              { bombo: "X...X...X...X...", caja: "....X.......X..g", hhc: "o.x.o.x.o.x.o...", hho: "..............x." }],
          comp: "contratiempos", ritmoGuitarra: "skank8", sonidos: { bajo: "electrico", piano: "piano", guitarra: "electrica" },
          figuras: { bateria: "estilo", bajo: "walking", piano: "comping", guitarra: "ritmo" } },
        { id: "rumba-flamenca", nombre: "Rumba flamenca", familia: "latina", tempo: 112, swing: 0.5, remate: "suave",
          bateria: [
              { bombo: "x.......x.......", aro: "...x..x....x..x.", hhc: "o.ogo.ogo.ogo.og" },
              { bombo: "x.......x.....o.", aro: "...x..x....xx.x.", hhc: "o.ogo.ogo.ogo.og" }],
          comp: ["tresillo", "redondas"], ritmoGuitarra: "rumba", sonidos: { bajo: "contrabajo", piano: "piano", guitarra: "nylon" },
          bajo: [[[0, "r", 1.3, .85], [1.5, "5", .4, .68], [2, "r", 1.3, .8], [3.5, "5", .4, .66]], [[0, "r", 1.3, .85], [2, "5", .9, .78], [3, "a", .9, .68]]],
          figuras: { bateria: "estilo", bajo: "estilo", piano: "comping", guitarra: "ritmo" } },
        { id: "tango", nombre: "Tango", familia: "latina", tempo: 118, swing: 0.5, remate: "ninguno",
          bateria: [
              { escobilla: "x...o...x...o...", bombo: "o.......o......." },
              { escobilla: "x...o...x...o.oo", bombo: "o.......o......." }],
          comp: ["marcato", "tresillo"], ritmoGuitarra: "marcato", sonidos: { bajo: "contrabajo", piano: "piano", guitarra: "nylon" },
          bajo: [[[0, "r", .5, .95], [1, "5", .5, .78], [2, "r", .5, .9], [3, "5", .5, .78]], [[0, "r", .5, .95], [1, "3", .5, .78], [2, "5", .5, .88], [3, "a", .5, .78]]],
          figuras: { bateria: "estilo", bajo: "estilo", piano: "comping", guitarra: "ritmo" } },

        // --- Urbana y electrónica
        { id: "hip-hop", nombre: "Hip hop", familia: "urbana", tempo: 88, swing: 0.5, swing16: 0.58, remate: "ninguno", atras: 10,
          bateria: [
              { bombo: "X.....x..xx.....", caja: "....X.......X...", hhc: "x.x.x.x.x.x.x.x." },
              { bombo: "X.....x..xx....o", caja: "....X.......X...", hhc: "x.x.x.xox.x.x.x." },
              { bombo: "X.x...x..xx.....", caja: "....X..g....X...", hhc: "x.x.x.x.x.x.x...", hho: "..............x." }],
          comp: ["redondas", "neo"], ritmoGuitarra: "arpegio", sonidos: { bajo: "electrico", piano: "rhodes", guitarra: "electrica" },
          bajo: [[[0, "r", 1.3, .95], [1.5, "r", .4, .7], [2.25, "r", .2, .7], [2.5, "5", 1, .8]], [[0, "r", 1.3, .95], [1.5, "r", .4, .7], [2.5, "7", .6, .75], [3.25, "5", .6, .65]]],
          figuras: { bateria: "estilo", bajo: "estilo", piano: "comping", guitarra: "ritmo" } },
        { id: "lo-fi", nombre: "Lo-fi", familia: "urbana", tempo: 74, swing: 0.5, remate: "ninguno", swing16: 0.62, atras: 14,
          bateria: [
              { bombo: "x......x..o.....", aro: "....x.......x...", hhc: "o.o.o.ooo.o.o.o." },
              { bombo: "x..o...x..o.....", aro: "....x.......x..g", hhc: "o.o.o.o.o.ooo.o." }],
          comp: ["neo", "lento2"], ritmoGuitarra: "arpegio", sonidos: { bajo: "contrabajo", piano: "rhodes", guitarra: "nylon" },
          bajo: [[[0, "r", 1.6, .8], [1.75, "5", .5, .55], [2.5, "r", 1.2, .72]], [[0, "r", 1.6, .8], [2.5, "5", .9, .68], [3.5, "a", .4, .55]]],
          figuras: { bateria: "estilo", bajo: "estilo", piano: "comping", guitarra: "ritmo" } },
        { id: "reggaeton", nombre: "Reggaetón", familia: "urbana", tempo: 92, swing: 0.5, remate: "ninguno",
          bateria: [
              { bombo: "X...X...X...X...", caja: "...x..x....x..x.", hhc: "o.o.o.o.o.o.o.o." },
              { bombo: "X...X...X...X...", caja: "...x..x....x..xg", hhc: "o.o.o.o.o.o.o.oo" }],
          comp: ["redondas", "tresillo"], ritmoGuitarra: "tresillo", sonidos: { bajo: "electrico", piano: "rhodes", guitarra: "nylon" },
          bajo: [[[0, "r", .7, .95], [.75, "r", .6, .7], [1.5, "r", .4, .75], [2, "r", .7, .9], [2.75, "5", .6, .7], [3.5, "5", .4, .72]]],
          figuras: { bateria: "estilo", bajo: "estilo", piano: "comping", guitarra: "ritmo" } },
        { id: "house", nombre: "House", familia: "urbana", tempo: 122, swing: 0.5, remate: "ninguno",
          bateria: [
              { bombo: "X...X...X...X...", caja: "....x.......x...", hho: "..x...x...x...x." },
              { bombo: "X...X...X...X...", caja: "....x.......x..g", hho: "..x...x...x...x.", hhc: "...o...o...o...o" }],
          comp: ["house", "house2"], ritmoGuitarra: "contratiempos", sonidos: { bajo: "electrico", piano: "rhodes", guitarra: "electrica" },
          bajo: [[[.5, "r", .35, .85], [1.5, "r", .35, .85], [2.5, "r", .35, .85], [3.5, "5", .35, .8]], [[.5, "r", .35, .85], [1.25, "8", .2, .6], [1.5, "r", .35, .85], [2.5, "7", .35, .8], [3.5, "5", .35, .8]]],
          figuras: { bateria: "estilo", bajo: "estilo", piano: "comping", guitarra: "ritmo" } },
        { id: "trap", nombre: "Trap", familia: "urbana", tempo: 70, swing: 0.5, remate: "ninguno",
          bateria: [
              { bombo: "X.....x...x.....", caja: "........X.......", hhc: "x.x.x.x.x.xxx.x." },
              { bombo: "X......x..x...x.", caja: "........X.......", hhc: "x.xxx.x.x.x.xxxx" }],
          comp: "redondas", ritmoGuitarra: "arpegio", sonidos: { bajo: "electrico", piano: "rhodes", guitarra: "electrica" },
          bajo: [[[0, "r", 1.4, .95], [1.5, "r", .9, .75], [2.5, "r", 1.4, .85]], [[0, "r", 1.6, .95], [1.75, "5", .6, .72], [2.5, "8", .9, .8]]],
          figuras: { bateria: "estilo", bajo: "estilo", piano: "redondas", guitarra: "ritmo" } }
    ];
    // Los grupos en que se eligen los ritmos.
    const FAMILIAS_ESTILO = [
        { id: "pop", nombre: "Pop y rock" }, { id: "jazz", nombre: "Jazz y Brasil" },
        { id: "blues", nombre: "Blues y groove" }, { id: "latina", nombre: "Latina y Caribe" },
        { id: "urbana", nombre: "Urbana y electrónica" }
    ];

    /* Los remates: lo que la batería toca en los dos últimos pulsos antes de
     * volver a empezar. Se quedan fuera la caja y los platos de esos pulsos. */
    const REMATES = {
        recto: [{ caja: "x.xx", tomalto: "....x.", tombajo: "......xX" }, { caja: "x..xx.xX" }, { tomalto: "x.x.", tombajo: "....x.xX", bombo: "x...x..." }, { caja: "..xxX.x." }],
        suave: [{ tomalto: "....o.o.", tombajo: "......ox" }, { aro: "..o.o.x." }, { tombajo: "....o..x" }],
        jazz: [{ caja: "o.x...x.", bombo: "....x..." }, { caja: "..o.x.o.", tomalto: "......x." }, { tomalto: "o...", tombajo: "..o...x.", caja: "....x..." }],
        tresillos: [{ caja: "xoo", tomalto: "...xo.", tombajo: ".....X" }, { caja: "..xX.x" }]
    };

    /* --- Figuras: lo que puede tocar cada instrumento ------------------------ *
     * Patrones de acorde: [pulso dentro del compás, duración, fuerza, dirección].
     * La dirección solo importa a la guitarra («d» abajo, «u» arriba, «p» punteo,
     * «b» solo el bajo del acorde, «x» apagado). */
    const T3 = 1 / 3;
    const PATRONES = {
        redondas:   [[0, 4, 0.7, "d"]],
        blancas:    [[0, 2, 0.75, "d"], [2, 2, 0.62, "d"]],
        negras:     [[0, 0.9, 0.85, "d"], [1, 0.9, 0.68, "d"], [2, 0.9, 0.78, "d"], [3, 0.9, 0.68, "d"]],
        corcheas:   [[0, 0.45, 0.75, "d"], [0.5, 0.4, 0.45, "d"], [1, 0.45, 0.6, "d"], [1.5, 0.4, 0.45, "d"],
                     [2, 0.45, 0.7, "d"], [2.5, 0.4, 0.45, "d"], [3, 0.45, 0.6, "d"], [3.5, 0.4, 0.45, "d"]],
        charleston: [[0, 0.6, 0.72, "d"], [1.5, 0.5, 0.62, "d"]],
        jazz2:      [[1.5, 0.4, 0.62, "d"], [3.5, 0.6, 0.58, "d"]],
        jazz3:      [[0.5, 0.4, 0.55, "d"], [2, 1.2, 0.68, "d"]],
        jazz4:      [[0, 0.3, 0.6, "d"], [2.5, 0.9, 0.66, "d"]],
        lento2:     [[0, 1.4, 0.62, "d"], [1.5, 2.4, 0.5, "d"]],
        bossa:      [[0, 0.9, 0.7, "d"], [1.5, 0.9, 0.6, "d"], [3, 0.9, 0.6, "d"]],
        bossa2:     [[0.5, 0.4, 0.58, "d"], [1.5, 0.9, 0.62, "d"], [2.5, 0.4, 0.55, "d"], [3.5, 0.5, 0.6, "d"]],
        samba:      [[0, 0.2, 0.65, "d"], [0.75, 0.2, 0.55, "d"], [1.5, 0.2, 0.62, "d"], [2.25, 0.2, 0.55, "d"], [2.75, 0.2, 0.6, "d"], [3.5, 0.2, 0.6, "d"]],
        skank:      [[1, 0.22, 0.75, "u"], [3, 0.22, 0.72, "u"]],
        skank8:     [[0.5, 0.2, 0.68, "u"], [1.5, 0.2, 0.62, "u"], [2.5, 0.2, 0.68, "u"], [3.5, 0.2, 0.62, "u"]],
        burbuja:    [[0.5, 0.2, 0.5, "d"], [1, 0.22, 0.68, "d"], [1.5, 0.2, 0.5, "d"], [2.5, 0.2, 0.5, "d"], [3, 0.22, 0.68, "d"], [3.5, 0.2, 0.5, "d"]],
        contratiempos: [[0.5, 0.3, 0.6, "d"], [1.5, 0.3, 0.58, "d"], [2.5, 0.3, 0.6, "d"], [3.5, 0.3, 0.58, "d"]],
        contratiempo: [[1, 0.2, 0.75, "d"], [3, 0.2, 0.75, "d"]],
        soul:       [[0, 0.9, 0.7, "d"], [1.5, 0.4, 0.55, "d"], [2.5, 0.9, 0.6, "d"]],
        soul2:      [[0, 1.4, 0.68, "d"], [2, 0.4, 0.55, "d"], [2.75, 0.9, 0.62, "d"]],
        disco:      [[0, 0.15, 0.7, "d"], [0.5, 0.12, 0.35, "x"], [0.75, 0.15, 0.6, "u"], [1.25, 0.15, 0.6, "u"], [1.5, 0.15, 0.66, "d"], [2, 0.15, 0.7, "d"], [2.5, 0.12, 0.35, "x"], [2.75, 0.15, 0.6, "u"], [3.25, 0.15, 0.6, "u"], [3.5, 0.15, 0.66, "d"]],
        country:    [[0, 0.9, 0.7, "b"], [1, 0.4, 0.62, "d"], [1.5, 0.3, 0.42, "u"], [2, 0.9, 0.66, "b"], [3, 0.4, 0.62, "d"], [3.5, 0.3, 0.42, "u"]],
        funk:       [[0, 0.15, 0.8, "d"], [0.25, 0.12, 0.3, "x"], [0.75, 0.15, 0.55, "u"], [1, 0.12, 0.3, "x"], [1.5, 0.15, 0.72, "d"], [2.25, 0.12, 0.3, "x"], [2.5, 0.15, 0.62, "d"], [3.25, 0.15, 0.6, "u"], [3.5, 0.12, 0.3, "x"]],
        funk2:      [[0, 0.3, 0.7, "d"], [1.75, 0.2, 0.6, "d"], [2.5, 0.5, 0.65, "d"]],
        neo:        [[0, 1.6, 0.68, "d"], [1.75, 1.8, 0.55, "d"]],
        neo2:       [[0, 0.7, 0.66, "d"], [0.75, 1.6, 0.52, "d"], [2.75, 1, 0.58, "d"]],
        montuno:    [[0, 0.3, 0.7, "d"], [0.5, 0.3, 0.55, "d"], [1.5, 0.4, 0.68, "d"], [2.5, 0.4, 0.62, "d"], [3.5, 0.4, 0.68, "d"]],
        montuno2:   [[0, 0.3, 0.7, "d"], [1, 0.3, 0.6, "d"], [1.5, 0.4, 0.68, "d"], [2.5, 0.3, 0.6, "d"], [3, 0.3, 0.55, "d"], [3.5, 0.4, 0.68, "d"]],
        freddie:    [[0, 0.4, 0.5, "d"], [1, 0.36, 0.66, "d"], [2, 0.4, 0.5, "d"], [3, 0.36, 0.66, "d"]],
        pop:        [[0, 0.9, 0.82, "d"], [1, 0.45, 0.65, "d"], [1.5, 0.45, 0.46, "u"], [2.5, 0.45, 0.52, "u"], [3, 0.45, 0.68, "d"], [3.5, 0.45, 0.46, "u"]],
        shuffle:    [[0, 0.45, 0.8, "d"], [0.5, 0.3, 0.45, "d"], [1, 0.45, 0.7, "d"], [1.5, 0.3, 0.45, "d"], [2, 0.45, 0.78, "d"], [2.5, 0.3, 0.45, "d"], [3, 0.45, 0.7, "d"], [3.5, 0.3, 0.45, "d"]],
        chuck:      [[0, 0.35, 0.8, "d"], [0.5, 0.3, 0.62, "d"], [1, 0.35, 0.72, "d"], [1.5, 0.3, 0.6, "d"], [2, 0.35, 0.8, "d"], [2.5, 0.3, 0.62, "d"], [3, 0.35, 0.72, "d"], [3.5, 0.3, 0.6, "d"]],
        punk:       [0, 1, 2, 3, 4, 5, 6, 7].map(k => [k / 2, 0.42, k % 2 ? 0.74 : 0.86, "d"]),
        galope:     [0, 1, 2, 3].flatMap(p => [[p, 0.32, 0.84, "d"], [p + 0.5, 0.14, 0.56, "d"], [p + 0.75, 0.14, 0.6, "u"]]),
        travis:     [[0, 0.9, 0.66, "b"], [0.5, 0.9, 0.42, "p"], [1, 0.9, 0.5, "p"], [1.5, 0.8, 0.44, "p"], [2, 0.9, 0.62, "b"], [2.5, 0.8, 0.44, "p"], [3, 0.8, 0.5, "p"], [3.5, 0.5, 0.42, "p"]],
        pompe:      [[0, 0.42, 0.6, "d"], [1, 0.16, 0.86, "d"], [1.88, 0.08, 0.3, "u"], [2, 0.42, 0.6, "d"], [3, 0.16, 0.86, "d"], [3.88, 0.08, 0.3, "u"]],
        tresillo:   [[0, 0.6, 0.68, "d"], [0.75, 0.6, 0.56, "u"], [1.5, 0.4, 0.62, "d"], [2, 0.6, 0.66, "d"], [2.75, 0.6, 0.56, "u"], [3.5, 0.4, 0.62, "d"]],
        afro:       [[0, 0.16, 0.66, "d"], [0.5, 0.14, 0.5, "d"], [0.75, 0.16, 0.6, "u"], [1.5, 0.16, 0.64, "d"], [2.25, 0.14, 0.5, "u"], [2.5, 0.16, 0.62, "d"], [3.25, 0.14, 0.5, "u"], [3.5, 0.16, 0.6, "d"]],
        bachata:    [[0, 0.9, 0.62, "b"], [0.5, 0.5, 0.46, "p"], [1, 0.5, 0.5, "p"], [1.5, 0.5, 0.46, "p"], [2, 0.5, 0.52, "p"], [2.5, 0.5, 0.46, "p"], [3, 0.8, 0.7, "d"], [3.5, 0.4, 0.44, "p"]],
        vallenato:  [[0, 0.5, 0.66, "b"], [0.5, 0.2, 0.5, "d"], [1, 0.3, 0.62, "d"], [1.5, 0.2, 0.46, "u"], [2, 0.5, 0.62, "b"], [2.5, 0.2, 0.5, "d"], [3, 0.3, 0.62, "d"], [3.5, 0.2, 0.46, "u"]],
        rumba:      [[0, 0.4, 0.74, "d"], [0.5, 0.2, 0.46, "u"], [0.75, 0.3, 0.6, "u"], [1, 0.14, 0.5, "x"], [1.5, 0.4, 0.66, "u"], [2, 0.4, 0.68, "d"], [2.5, 0.2, 0.46, "u"], [2.75, 0.3, 0.58, "u"], [3, 0.14, 0.5, "x"], [3.5, 0.4, 0.64, "u"]],
        marcato:    [[0, 0.3, 0.82, "d"], [1, 0.28, 0.62, "d"], [2, 0.3, 0.76, "d"], [3, 0.28, 0.62, "d"]],
        house:      [[0, 0.4, 0.68, "d"], [0.75, 0.4, 0.6, "d"], [1.5, 0.4, 0.64, "d"], [2.5, 0.4, 0.62, "d"], [3.25, 0.4, 0.58, "d"]],
        house2:     [[0.5, 0.4, 0.64, "d"], [1.25, 0.3, 0.55, "d"], [2, 0.6, 0.66, "d"], [2.75, 0.4, 0.58, "d"], [3.5, 0.4, 0.6, "d"]],
        lento12:    [[0, 0.9, 0.6, "d"], [1 + 2 * T3, 0.3, 0.45, "u"], [2, 0.9, 0.55, "d"], [3 + 2 * T3, 0.3, 0.5, "u"]],
        triadas12:  [0, 1, 2, 3].flatMap(p => [0, 1, 2].map(k => [p + k * T3, 0.28, k ? 0.36 : 0.55, "d"])),
        triadas12b: [[0, 0.9, 0.55, "d"], [1, 0.28, 0.42, "d"], [1 + T3, 0.28, 0.36, "d"], [1 + 2 * T3, 0.28, 0.45, "d"], [2, 0.9, 0.52, "d"], [3 + T3, 0.28, 0.4, "d"], [3 + 2 * T3, 0.3, 0.48, "d"]],
        bolero:     [[0, 1.4, 0.6, "b"], [0.5, 1, 0.42, "p"], [1, 1, 0.46, "p"], [1.5, 1, 0.42, "p"], [2, 1.4, 0.55, "d"], [3, 0.9, 0.46, "p"], [3.5, 0.5, 0.42, "p"]],
        arpegio:    [[0, 2, 0.6, "b"], [0.5, 1.6, 0.42, "p"], [1, 1.6, 0.48, "p"], [1.5, 1.4, 0.42, "p"], [2, 1.4, 0.52, "p"], [2.5, 1.2, 0.42, "p"], [3, 1, 0.48, "p"], [3.5, 0.5, 0.4, "p"]]
    };
    const NOMBRE_PATRON = {
        redondas: "Redondas", blancas: "Blancas", negras: "Negras", corcheas: "Corcheas", charleston: "Comping de jazz",
        jazz2: "Comping de jazz", bossa: "Bossa", samba: "Samba", skank: "Skank", skank8: "A contratiempo", burbuja: "Burbuja",
        contratiempos: "A contratiempo", contratiempo: "En el 2 y el 4", soul: "Soul", disco: "Disco", country: "Bajo y rasgueo",
        funk: "Funk", neo: "Neo soul", montuno: "Montuno", freddie: "Freddie Green", pop: "Rasgueo pop",
        shuffle: "Shuffle", lento12: "Tresillos", triadas12: "Tresillos", bolero: "Bolero", arpegio: "Arpegio",
        chuck: "Corcheas abajo", punk: "Todo abajo", galope: "Galope", travis: "Bajo alterno", pompe: "La pompe", tresillo: "Tresillo", afro: "Punteo afro",
        bachata: "Bachata", vallenato: "Bajo y rasgueo", rumba: "Rumba", marcato: "Marcato", house: "House", soul2: "Soul", triadas12b: "Tresillos", montuno2: "Montuno"
    };
    // Un estilo puede traer varias figuras de comping: la primera le da nombre.
    const primera = (x) => Array.isArray(x) ? x[0] : x;

    const FIGURAS = {
        bateria: [
            { id: "estilo", nombre: "Del estilo" },
            { id: "suave", nombre: "Solo platos" },
            { id: "escobillas", nombre: "Escobillas" }
        ],
        bajo: [
            { id: "estilo", nombre: "Del estilo" },
            { id: "blancas", nombre: "Blancas" },
            { id: "raiz-quinta", nombre: "Raíz y quinta" },
            { id: "corcheas", nombre: "Corcheas" },
            { id: "walking", nombre: "Walking" },
            { id: "bossa", nombre: "Bossa" },
            { id: "funk", nombre: "Funk" }
        ],
        piano: [
            { id: "redondas", nombre: "Redondas" },
            { id: "blancas", nombre: "Blancas" },
            { id: "comping", nombre: "Comping" }
        ],
        guitarra: [
            { id: "ritmo", nombre: "Del estilo" },
            { id: "negras", nombre: "Negras" },
            { id: "blancas", nombre: "Blancas" },
            { id: "redondas", nombre: "Redondas" }
        ]
    };
    const INSTRUMENTOS = ["bateria", "bajo", "piano", "guitarra"];

    // Con qué instrumento toca cada uno. «estilo»: el que le va al ritmo.
    const SONIDOS = {
        bajo: [{ id: "estilo", nombre: "Del estilo" }, { id: "contrabajo", nombre: "Contrabajo" }, { id: "electrico", nombre: "Bajo eléctrico" }],
        piano: [{ id: "estilo", nombre: "Del estilo" }, { id: "piano", nombre: "Piano de cola" }, { id: "rhodes", nombre: "Rhodes" }],
        guitarra: [{ id: "estilo", nombre: "Del estilo" }, { id: "electrica", nombre: "Eléctrica" }, { id: "acustica", nombre: "Acústica" }, { id: "nylon", nombre: "Nylon" }]
    };
    function sonidosDe(est, elegidos) {
        const s = {};
        Object.keys(SONIDOS).forEach(i => { const e = elegidos && elegidos[i]; s[i] = e && e !== "estilo" && SONIDOS[i].some(x => x.id === e) ? e : est.sonidos[i]; });
        return s;
    }

    /* Las formaciones: quién toca. «A mano» es lo que queda cuando cambias
     * algo por tu cuenta. */
    const FORMACIONES = [
        { id: "banda", nombre: "Banda", sub: "los cuatro", suenan: ["bateria", "bajo", "piano", "guitarra"] },
        { id: "trio", nombre: "Trío de jazz", sub: "batería · bajo · piano", suenan: ["bateria", "bajo", "piano"],
          figuras: { piano: "comping", bajo: "walking" } },
        { id: "ritmica", nombre: "Bajo y batería", sub: "tú armonizas", suenan: ["bateria", "bajo"] },
        { id: "piano", nombre: "Solo piano", sub: "", suenan: ["piano"] },
        { id: "guitarra", nombre: "Solo guitarra", sub: "", suenan: ["guitarra"] },
        { id: "mano", nombre: "A mano", sub: "", suenan: null }
    ];

    const INTENSIDADES = [
        { id: "suave", nombre: "Suave", valor: 0.3 },
        { id: "media", nombre: "Media", valor: 0.6 },
        { id: "fuerte", nombre: "Fuerte", valor: 0.9 }
    ];

    const CADA_ACORDE = [
        { id: "mitad", nombre: "½", factor: 0.5 },
        { id: "igual", nombre: "Como viene", factor: 1 },
        { id: "doble", nombre: "×2", factor: 2 }
    ];

    const buscar = (lista, id) => lista.find(x => x.id === id);
    const progresion = (id) => buscar(PROGRESIONES, id) || PROGRESIONES[0];
    const estilo = (id) => buscar(ESTILOS, id) || ESTILOS[0];

    /* --- De la progresión a acordes de verdad ------------------------------ */

    /* `tono`: la clase de altura de la tónica. Devuelve los acordes con su
     * raíz, sus intervalos, su nombre y el pulso en que empiezan. */
    function resolver(prog, tono, opciones) {
        const p = typeof prog === "string" ? progresion(prog) : prog;
        const factor = (buscar(CADA_ACORDE, opciones && opciones.cadaAcorde) || CADA_ACORDE[1]).factor;
        const bemoles = conBemoles(tono, p.modo);
        let desde = 0;
        return p.acordes.map(([grado, calidad, pulsos]) => {
            const g = leerGrado(grado);
            const c = CALIDADES[calidad];
            if (!c) throw new Error("Calidad desconocida: " + calidad);
            const raiz = mod12(tono + g.desdeTonica);
            const dura = Math.max(1, pulsos * factor);
            const a = {
                raiz,
                calidad,
                intervalos: c.intervalos.slice(),
                simbolo: nombreNota(raiz, bemoles) + c.simbolo,
                grado: gradoBonito(grado),
                pulsos: dura,
                desde
            };
            desde += dura;
            return a;
        });
    }

    // Lo que dura una vuelta, en pulsos.
    const duracion = (acordes) => acordes.reduce((s, a) => s + a.pulsos, 0);

    // El acorde que suena en el pulso `t` (dentro de la vuelta, con vuelta a empezar).
    function acordeEn(acordes, t) {
        const total = duracion(acordes);
        const x = ((t % total) + total) % total;
        for (let i = acordes.length - 1; i >= 0; i--) if (acordes[i].desde <= x + 1e-9) return i;
        return 0;
    }

    /* --- Pequeñas ayudas de altura ----------------------------------------- */

    // El MIDI de la clase `pc` más cercano a `ref`.
    function cercana(pc, ref) {
        const base = ref - mod12(ref - pc);
        return (ref - base) <= 6 ? base : base + 12;
    }
    // El MIDI de la clase `pc` dentro de [lo, hi], lo más cerca posible de `ref`.
    function enRango(pc, ref, lo, hi) {
        let m = cercana(pc, ref);
        while (m < lo) m += 12;
        while (m > hi) m -= 12;
        return m;
    }

    // Un azar repetible: las mismas entradas dan el mismo arreglo.
    function azar(semilla) {
        let s = (semilla >>> 0) || 1;
        return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
    }

    /* --- El swing: retrasar las corcheas a contratiempo ---------------------- *
     * Dentro de cada pulso, 0,5 pasa a `swing`; lo de antes se estira y lo de
     * después se encoge. 0,5 deja todo como está. */
    function conSwing(t, swing, swing16) {
        // El de semicorcheas mueve solo la segunda y la cuarta de cada pulso.
        if (swing16 && swing16 !== 0.5) { const m = Math.floor(t * 2 + 1e-9), f = t * 2 - m; t = (m + (f < 0.5 ? f * swing16 / 0.5 : swing16 + (f - 0.5) * (1 - swing16) / 0.5)) / 2; }
        if (!swing || Math.abs(swing - 0.5) < 1e-6) return t;
        const pulso = Math.floor(t + 1e-9), f = t - pulso;
        const g = f < 0.5 ? f * (swing / 0.5) : swing + (f - 0.5) * ((1 - swing) / 0.5);
        return pulso + g;
    }

    /* --- Voces ---------------------------------------------------------------- */

    /* El piano: acorde cerrado entre Do3 y Do5, la inversión más cercana a la
     * anterior para que las voces se muevan poco (conducción de voces). En
     * jazz, con bajo sonando, sin la raíz: la toca el bajo. */
    function vozPiano(acorde, previa, sinRaiz) {
        let ints = acorde.intervalos.map(i => mod12(i));
        ints = [...new Set(ints)];
        if (sinRaiz && ints.length >= 4) ints = ints.filter(i => i !== 0);
        if (ints.length > 4) ints = ints.filter(i => i !== 7);   // con la 9ª, fuera la 5ª
        const pcs = ints.map(i => mod12(acorde.raiz + i));
        const candidatos = [];
        for (let r = 0; r < pcs.length; r++) {
            const orden = pcs.slice(r).concat(pcs.slice(0, r));
            for (let baja = 48; baja <= 60; baja++) {
                if (mod12(baja) !== orden[0]) continue;
                const v = [baja];
                for (let k = 1; k < orden.length; k++) {
                    let n = v[k - 1] + mod12(orden[k] - v[k - 1]);
                    if (n === v[k - 1]) n += 12;
                    v.push(n);
                }
                if (v[v.length - 1] <= 77) candidatos.push(v);
            }
        }
        const media = (v) => v.reduce((s, x) => s + x, 0) / v.length;
        const coste = (v) => {
            if (!previa) return Math.abs(media(v) - 62);
            const centro = Math.abs(media(v) - media(previa));
            const mov = v.reduce((s, x) => s + Math.min(...previa.map(p => Math.abs(p - x))), 0);
            return mov + centro + 0.15 * Math.abs(media(v) - 62);
        };
        candidatos.sort((a, b) => coste(a) - coste(b));
        return candidatos[0];
    }

    /* La guitarra: raíz grave en las cuerdas de abajo y notas del acorde hacia
     * arriba, separadas como las dejan los trastes (de 3 a 7 semitonos). */
    function vozGuitarra(acorde, tipo) {
        const raiz = enRango(acorde.raiz, 45, 40, 51);
        const ints = [...new Set(acorde.intervalos.map(mod12))].filter(i => !(acorde.intervalos.length > 4 && i === 7));
        if (tipo === "freddie") {
            // Tres notas: raíz, 7ª (o 6ª, o 5ª) y 3ª arriba. El sonido de la guitarra de big band.
            const septima = ints.find(i => i === 10 || i === 11 || i === 9);
            const tercera = ints.find(i => i === 3 || i === 4) ?? ints.find(i => i === 5) ?? 7;
            const segunda = raiz + (septima !== undefined ? septima : 7);
            let arriba = segunda + mod12(raiz + tercera - segunda);
            if (arriba === segunda) arriba += 12;
            return [raiz, segunda, arriba];
        }
        const pcs = ints.map(i => mod12(acorde.raiz + i));
        const v = [raiz];
        const usadas = new Set([mod12(raiz)]);
        while (v.length < 6) {
            const ultima = v[v.length - 1];
            const opciones = [];
            for (let s = 3; s <= 7; s++) if (pcs.includes(mod12(ultima + s))) opciones.push(ultima + s);
            if (!opciones.length || ultima > 70) break;
            const nueva = opciones.find(n => !usadas.has(mod12(n))) ?? opciones[0];
            if (nueva > 76) break;
            v.push(nueva);
            usadas.add(mod12(nueva));
        }
        // Skank y funk: solo las tres de arriba, cortas y agudas.
        if (["skank", "skank8", "funk", "disco", "contratiempo", "neo"].includes(tipo)) {
            const agudas = v.filter(n => n >= 52).slice(-3);
            return agudas.length >= 2 ? agudas : v.slice(-3);
        }
        return v;
    }

    /* --- El bajo ------------------------------------------------------------------ *
     * 0.24: elige sus notas mirando a dónde va. El walking camina hacia la
     * raíz del acorde siguiente; las demás figuras tienen variantes por compás. */

    const BAJO_LO = 28, BAJO_HI = 55;
    // La escala por la que anda el bajo entre las notas de cada acorde.
    function pasoDe(a) {
        const i = a.intervalos;
        if (i.includes(3) && i.includes(6)) return i.includes(10) ? [0, 1, 3, 5, 6, 8, 10] : [0, 2, 3, 5, 6, 8, 9, 11];
        if (i.includes(3)) return [0, 2, 3, 5, 7, 9, 10];
        if (i.includes(10)) return i.includes(1) || i.includes(13) ? [0, 1, 4, 5, 7, 8, 10] : [0, 2, 4, 5, 7, 9, 10];
        return [0, 2, 4, 5, 7, 9, 11];
    }

    function lineaBajo(acordes, figura, est, swing, rnd) {
        const ev = [];
        const total = duracion(acordes);
        let prev = 40;
        const nota = (t, midi, dur, fuerza, muerta) => { ev.push({ t, inst: "bajo", midis: [midi], dur, fuerza, muerta: !!muerta }); if (!muerta) prev = midi; };
        const dentro = (m) => { while (m < BAJO_LO) m += 12; while (m > BAJO_HI) m -= 12; return m; };
        const aproxima = (sig, desde) => {
            // Medio tono por debajo o por encima de la raíz que viene, o su quinta.
            const d = enRango(sig.raiz, desde, 31, 48);
            const op = [d - 1, d + 1, d + 7 <= 50 ? d + 7 : d - 5].filter(m => m !== desde && m >= BAJO_LO);
            op.sort((x, y) => Math.abs(x - desde) - Math.abs(y - desde));
            return op[rnd() < 0.72 ? 0 : Math.min(1, op.length - 1)];
        };
        acordes.forEach((a, i) => {
            const sig = acordes[(i + 1) % acordes.length];
            const raiz = enRango(a.raiz, prev, 31, 45);
            const con = (x) => a.intervalos.includes(x);
            const quinta = con(7) ? 7 : con(6) ? 6 : con(8) ? 8 : 7;
            const tercera = con(3) ? 3 : con(4) ? 4 : con(5) ? 5 : quinta;
            const septima = con(10) ? 10 : con(11) ? 11 : con(9) ? 9 : 12;
            const fin = a.desde + a.pulsos;
            if (figura === "walking") {
                const suyas = a.intervalos.map(mod12), escalaBajo = pasoDe(a);
                for (let b = 0; b < a.pulsos; b++) {
                    const t = a.desde + b, faltan = a.pulsos - b;
                    let m;
                    if (b === 0) m = raiz;
                    else if (faltan === 1) m = aproxima(sig, prev);
                    else {
                        // Hacia dónde: el acorde que viene; si falta mucho, da un rodeo.
                        const destino = enRango(sig.raiz, prev, 31, 48), lejos = faltan > 4;
                        const meta = lejos ? raiz + (rnd() < 0.5 ? 12 : quinta) : destino;
                        let mejor = null, nota0 = -1e9;
                        for (let n = Math.max(BAJO_LO, prev - 7); n <= Math.min(52, prev + 7); n++) {
                            if (n === prev) continue;
                            const g = mod12(n - a.raiz);
                            if (!escalaBajo.includes(g)) continue;
                            const p = (suyas.includes(g) ? (b % 2 === 0 ? 3 : 1.6) : 0.4)
                                - Math.abs(Math.abs(n - prev) - 3) * 0.35
                                - Math.abs(n - (prev + (meta - prev) / Math.max(1, faltan - 1))) * 0.32
                                + rnd() * 1.6;
                            if (p > nota0) { nota0 = p; mejor = n; }
                        }
                        m = mejor === null ? raiz : mejor;
                    }
                    // De vez en cuando, una nota apagada que empuja al pulso siguiente.
                    if (b > 0 && rnd() < 0.09) nota(t - 0.5, prev, 0.12, 0.34, true);
                    nota(t, dentro(m), 0.94, (b % 2 ? 0.8 : 0.7) + rnd() * 0.1);
                }
                return;
            }
            const altura = (x, c) => {
                if (x === "r") return raiz;
                if (x === "8") return raiz + 12 <= 52 ? raiz + 12 : raiz;
                if (x === "5b") return raiz + quinta - 12 >= BAJO_LO ? raiz + quinta - 12 : raiz + quinta;
                if (x === "a") return c + 4 >= a.pulsos ? aproxima(sig, prev) : raiz + quinta;
                return raiz + ({ "3": tercera, "5": quinta, "6": con(3) ? septima : 9, "7": septima })[x];
            };
            const fijos = {
                "blancas": [[[0, "r", 1.9, 0.85], [2, "r", 1.9, 0.72]], [[0, "r", 1.9, 0.85], [2, "5", 1.4, 0.72], [3.5, "a", 0.45, 0.55]]],
                "raiz-quinta": [[[0, "r", 1.4, 0.85], [1.5, "r", 0.45, 0.5], [2, "5", 1.9, 0.75]], [[0, "r", 1.4, 0.85], [2, "5", 1.4, 0.75], [3.5, "a", 0.45, 0.55]]],
                "corcheas": [[0, 0.5, 1, 1.5, 2, 2.5, 3, 3.5].map(x => [x, "r", 0.44, x % 1 === 0 ? 0.75 : 0.56]),
                             [0, 0.5, 1, 1.5, 2, 2.5, 3, 3.5].map(x => [x, x === 3 ? "5" : x === 3.5 ? "a" : "r", 0.44, x % 1 === 0 ? 0.75 : 0.56])],
                "bossa": [[[0, "r", 1.4, 0.8], [1.5, "5b", 0.45, 0.58], [2, "5b", 1.4, 0.75], [3.5, "r", 0.45, 0.58]], [[0, "r", 1.4, 0.8], [1.5, "5b", 0.45, 0.58], [2, "5b", 1.4, 0.75], [3.5, "a", 0.45, 0.6]]],
                "funk": buscar(ESTILOS, "funk").bajo
            };
            const pat = figura === "estilo" ? (est.bajo || fijos["raiz-quinta"]) : fijos[figura] || fijos.blancas;
            // Un compás de figura; el que cierra el acorde usa la variante que enlaza.
            for (let c = 0; c < a.pulsos; c += 4) {
                const cierra = c + 4 >= a.pulsos;
                const compas = pat.length === 1 ? pat[0] : pat[(cierra && a.pulsos >= 4 ? rnd() < 0.6 : rnd() < 0.22) ? 1 + Math.floor(rnd() * (pat.length - 1)) : 0];
                let primeraDelAcorde = c === 0;
                // Las figuras que entran tarde (salsa, house) no caben en un acorde muy corto: ahí, la raíz.
                const toca = compas.some(([x]) => c + x < a.pulsos - 1e-9) ? compas : [[0, "r", 0.8, 0.85]];
                toca.forEach(([x, que, dur, f]) => {
                    const t = a.desde + c + x;
                    if (t >= fin - 1e-9) return;
                    // El acorde se presenta con su raíz, empiece donde empiece la figura.
                    const m = primeraDelAcorde ? raiz : altura(que, c);
                    primeraDelAcorde = false;
                    nota(t, dentro(m), Math.min(dur, fin - t), f * (0.94 + rnd() * 0.12));
                });
            }
        });
        ev.forEach(e => { e.t = Math.max(0, conSwing(e.t, swing, est.swing16)); });
        ev.sort((a, b) => a.t - b.t);
        return ev.filter(e => e.t < total);
    }

    /* --- Piano y guitarra: patrones de acorde --------------------------------- *
     * El patrón es de un compás y se coloca en el compás real (no en el
     * acorde): así un Charleston suena igual aunque los acordes cambien a
     * mitad de compás. Un golpe a contratiempo que cae medio pulso antes de un
     * cambio ya toca el acorde nuevo (anticipación). Un acorde que empieza sin
     * golpe recibe uno. `patron` puede ser una función: el del compás c. */
    function golpesDeAcorde(acordes, patron, opciones) {
        const total = duracion(acordes);
        const golpes = [];
        const del = typeof patron === "function" ? patron : () => patron;
        const base = del(0);
        for (let c = 0; c < total; c += 4) {
            del(c / 4).forEach(([x, dur, fuerza, dir]) => {
                const t = c + x;
                if (t >= total - 1e-9) return;
                let i = acordeEn(acordes, t);
                const sig = (i + 1) % acordes.length;
                const inicioSig = acordes[i].desde + acordes[i].pulsos;
                if (x % 1 !== 0 && inicioSig - t <= 0.5 + 1e-9 && inicioSig - t > 0 && dir !== "p" && dir !== "x") i = sig;
                golpes.push({ t, dur, fuerza, dir, i });
            });
        }
        acordes.forEach((a, i) => {
            const tiene = golpes.some(g => g.i === i && g.dir !== "x" && g.t >= a.desde - 0.5 && g.t < a.desde + (opciones.margen || 1));
            if (!tiene && opciones.rellenar) {
                const p = base.find(([x]) => x === 0) || base[0];
                golpes.push({ t: a.desde, dur: Math.max(p[1], 0.4), fuerza: p[2], dir: p[3] === "x" ? "d" : p[3], i });
            }
        });
        golpes.sort((a, b) => a.t - b.t);
        // Ninguna nota pasa del siguiente golpe ni del final de la vuelta (el punteo deja sonar).
        golpes.forEach((g, k) => {
            const sigT = k + 1 < golpes.length ? golpes[k + 1].t : total;
            if (g.dir === "p" || g.dir === "b") { const a = acordes[g.i]; g.dur = Math.max(0.1, Math.min(g.dur, a.desde + a.pulsos - g.t)); return; }
            g.dur = Math.max(0.08, Math.min(g.dur, Math.max(0.08, sigT - g.t)));
        });
        return golpes;
    }

    function patronDe(inst, figura, est) {
        if (inst === "piano") {
            if (figura === "redondas") return "redondas";
            if (figura === "blancas") return "blancas";
            return est.comp;
        }
        if (figura === "ritmo") return est.ritmoGuitarra;
        return figura;
    }

    function partesDeAcorde(acordes, inst, figura, est, swing, conBajo, rnd) {
        const cual = patronDe(inst, figura, est);
        const nombres = Array.isArray(cual) ? cual : [cual];
        const nombre = nombres[0];
        // Con varias figuras, cada compás elige la suya sin repetir más de dos veces.
        const elegidas = [];
        const patron = nombres.length === 1 ? (PATRONES[nombre] || PATRONES.redondas) : (n) => {
            while (elegidas.length <= n) {
                const k = elegidas.length;
                let q = nombres[rnd() < 0.4 ? 0 : Math.floor(rnd() * nombres.length)];
                if (k > 1 && q === elegidas[k - 1] && q === elegidas[k - 2]) q = nombres[(nombres.indexOf(q) + 1) % nombres.length];
                elegidas.push(q);
            }
            return PATRONES[elegidas[n]];
        };
        const golpes = golpesDeAcorde(acordes, patron, { rellenar: true, margen: nombres.length > 1 ? 1.6 : 1 });
        const ev = [];
        let previa = null;
        const voces = acordes.map(a => {
            if (inst === "piano") { previa = vozPiano(a, previa, est.jazz && conBajo); return previa; }
            return vozGuitarra(a, nombre);
        });
        if (inst === "piano") {
            // Una segunda pasada para que el primer acorde también enlace con el último.
            previa = voces[voces.length - 1];
            acordes.forEach((a, i) => { previa = vozPiano(a, previa, est.jazz && conBajo); voces[i] = previa; });
        }
        const punteo = [1, 2, 3, 2, 4, 3, 2, 3];
        let k = 0;
        golpes.forEach(g => {
            let midis = voces[g.i];
            if (inst === "guitarra") {
                if (g.dir === "u" || g.dir === "x") midis = midis.slice(-Math.min(4, 3 + Math.floor(rnd() * 2)));       // arriba: solo las agudas
                if (g.dir === "b") { midis = [midis[0]]; k = 0; }
                if (g.dir === "p") midis = [midis[Math.min(midis.length - 1, punteo[k++ % punteo.length])]];
                if (nombre === "shuffle") {
                    // La guitarra de blues: raíz con quinta y raíz con sexta, en las cuerdas graves.
                    const r = midis[0], cinco = acordes[g.i].intervalos.includes(7) ? 7 : 6;
                    midis = [r, r + (Math.floor(g.t) % 2 ? 9 : cinco)];
                }
            }
            ev.push({ t: conSwing(g.t, swing, est.swing16), inst, midis, dur: g.dur, fuerza: g.fuerza * (0.9 + rnd() * 0.18), dir: g.dir, muerta: g.dir === "x", acorde: g.i });
        });
        return ev;
    }

    /* --- La batería ----------------------------------------------------------- */

    const PIEZAS = ["bombo", "caja", "aro", "hhc", "hho", "hhp", "ride", "campana", "crash", "escobilla", "barrido", "tomalto", "tombajo"];
    const FUERZA_GOLPE = { X: 0.96, x: 0.78, o: 0.52, g: 0.24, "?": 0.2 };
    const ESCOBILLAS = [{ barrido: "x.......x.......", escobilla: "g...x.g.g...x.g.", hhp: "....x.......x..." },
                        { barrido: "x.......x.......", escobilla: "g...x.g.g.g.x.g.", hhp: "....x.......x...", bombo: "g.......g......." }];

    function partesBateria(acordes, est, figura, swing, intensidad, rnd, vuelta) {
        const total = duracion(acordes);
        let compases = est.bateria;
        if (figura === "suave") {
            const b = est.bateria[0], r = {};
            if (b.ride) r.ride = b.ride; else r.hhc = b.hhc || (est.rejilla === 12 ? "xooxooxooxoo" : "x.o.x.o.x.o.x.o.");
            r.hhp = est.rejilla === 12 ? "...x.....x.." : "....x.......x...";
            compases = [r];
        } else if (figura === "escobillas" && est.rejilla !== 12) compases = ESCOBILLAS;
        const ev = [], n = Math.ceil(total / 4 - 1e-9), porPulso = (est.rejilla || 16) / 4;
        const remates = figura === "estilo" && intensidad >= 0.4 ? REMATES[est.remate] : null;
        const poner = (pieza, t, base, acento) => {
            const fuerza = Math.max(0.05, Math.min(1, base * acento * (0.62 + 0.55 * intensidad) * (0.9 + rnd() * 0.2)));
            ev.push({ t: conSwing(t, swing, est.swing16), inst: "bateria", pieza, fuerza, dur: pieza === "barrido" ? 1.6 : 0.5 });
        };
        for (let k = 0; k < n; k++) {
            const c = k * 4, global8 = vuelta * n + k;
            // El último de cada cuatro cierra con la variante final; entre medias, alguna suelta.
            const v = compases.length === 1 ? 0 : global8 % 4 === 3 ? compases.length - 1 : rnd() < 0.3 ? 1 + Math.floor(rnd() * Math.max(1, compases.length - 2)) : 0;
            const rejilla = compases[Math.min(v, compases.length - 1)];
            const cierra = remates && c + 4 <= total && (n >= 8 ? global8 % 8 === 7 || k === n - 1 : global8 % 8 === 7);
            Object.keys(rejilla).forEach(pieza => {
                const fila = rejilla[pieza];
                for (let j = 0; j < fila.length; j++) {
                    const ch = fila[j];
                    if (ch === "." || (ch === "?" && rnd() > 0.4)) continue;
                    if ((ch === "g" || ch === "?") && intensidad < 0.4) continue;
                    const x = j / porPulso, t = c + x;
                    if (t >= total - 1e-9) continue;
                    if (cierra && x >= 2 && pieza !== "bombo" && pieza !== "hhp") continue;
                    // El 1 del compás un poco más fuerte.
                    poner(pieza, t, FUERZA_GOLPE[ch], j === 0 ? 1.06 : 1);
                }
            });
            if (cierra) {
                const r = remates[Math.floor(rnd() * remates.length)];
                Object.keys(r).forEach(pieza => {
                    const fila = r[pieza];
                    // Las filas cortas ocupan solo el principio del remate.
                    for (let j = 0; j < fila.length; j++) if (fila[j] !== ".") poner(pieza, c + 2 + j / porPulso, FUERZA_GOLPE[fila[j]], 0.92 + j * 0.015);
                });
            }
            // Después de un remate, el plato que abre.
            if (remates && est.remate === "recto" && intensidad > 0.4 && global8 > 0 && global8 % 8 === 0) poner("crash", c, 0.7, 1);
        }
        return ev;
    }

    /* Cuánto se adelanta o se atrasa cada golpe, en milisegundos. No es ruido
     * suelto: cada músico tiene su sitio (el bajo pegado al bombo, la caja un
     * pelo detrás) y su pulso se mueve despacio, como el de una persona. */
    function humanizar(eventos, est, humano, rnd) {
        const SITIO = { bateria: 0, bajo: 3, piano: 5, guitarra: 2 }, ANCHO = { bateria: 3.2, bajo: 4.5, piano: 7, guitarra: 6 };
        const gauss = () => (rnd() + rnd() + rnd() + rnd() - 2) * 1.2;
        const deriva = {};
        eventos.forEach(e => {
            const d = deriva[e.inst] = (deriva[e.inst] || 0) * 0.86 + gauss() * ANCHO[e.inst] * 0.34;
            let ms = SITIO[e.inst] + d + gauss() * ANCHO[e.inst] * 0.55;
            if (est.atras && (e.pieza === "caja" || e.pieza === "aro" || e.pieza === "escobilla")) ms += est.atras;
            if (est.atras && (e.inst === "piano" || e.inst === "guitarra")) ms += est.atras * 0.7;
            e.ms = Math.max(-18, Math.min(38, ms * humano * 1.5));
        });
    }

    /* --- arreglar: una vuelta entera --------------------------------------------- *
     *
     * acordes     lo que devuelve resolver()
     * estiloId    id de ESTILOS
     * opciones    { figuras: { bateria, bajo, piano, guitarra },
     *               suenan:  ["bateria", "bajo", …],
     *               intensidad: 0..1,
     *               swing: 0.5..0.67 (si no, el del estilo),
     *               humano: 0..1 (0 = clavado al reloj),
     *               vuelta: 0, 1, 2… cada una suena distinta,
     *               semilla }
     *
     * Devuelve { pulsos, eventos } con los eventos ordenados por `t`. Cada uno
     * trae `ms`, lo que se aparta del reloj. */
    function arreglar(acordes, estiloId, opciones) {
        const est = estilo(estiloId);
        const o = opciones || {};
        const figuras = Object.assign({}, est.figuras, o.figuras || {});
        const suenan = o.suenan || INSTRUMENTOS;
        const intensidad = o.intensidad === undefined ? 0.6 : o.intensidad;
        const swing = o.swing === undefined ? est.swing : o.swing;
        const humano = o.humano === undefined ? 0.6 : o.humano;
        const vuelta = o.vuelta || 0;
        const semilla = (k) => azar(Math.imul((o.semilla || 7) * 31 + vuelta * 101 + k, 2654435761));
        let eventos = [];
        // Cada músico con su azar: callar a uno no cambia lo que tocan los demás.
        if (suenan.includes("bateria")) eventos = eventos.concat(partesBateria(acordes, est, figuras.bateria, swing, intensidad, semilla(1), vuelta));
        if (suenan.includes("bajo")) eventos = eventos.concat(lineaBajo(acordes, figuras.bajo, est, swing, semilla(2)));
        if (suenan.includes("piano")) eventos = eventos.concat(partesDeAcorde(acordes, "piano", figuras.piano, est, swing, suenan.includes("bajo"), semilla(3)));
        if (suenan.includes("guitarra")) eventos = eventos.concat(partesDeAcorde(acordes, "guitarra", figuras.guitarra, est, swing, suenan.includes("bajo"), semilla(4)));
        // En Suave, el piano y la guitarra dejan los golpes flojos.
        if (intensidad < 0.4) eventos = eventos.filter(e => e.inst === "bateria" || e.inst === "bajo" || e.fuerza >= 0.42);
        eventos.forEach(e => { if (e.inst !== "bateria") e.fuerza = Math.min(1, e.fuerza * (0.7 + 0.45 * intensidad)); });
        eventos.sort((a, b) => a.t - b.t);
        humanizar(eventos, est, humano, semilla(5));
        return { pulsos: duracion(acordes), eventos };
    }

    // El nombre que sale en el pedal para una figura («Del estilo» dice cuál es).
    function nombreFigura(inst, figuraId, estiloId) {
        const f = buscar(FIGURAS[inst] || [], figuraId);
        const est = estilo(estiloId);
        if (inst === "guitarra" && figuraId === "ritmo") return NOMBRE_PATRON[primera(est.ritmoGuitarra)] || "Del estilo";
        if (inst === "piano" && figuraId === "comping") return NOMBRE_PATRON[primera(est.comp)] || "Comping";
        return f ? f.nombre : figuraId;
    }

    /* ==========================================================================
     * LA AYUDA: caminos para improvisar
     * ========================================================================== */

    const ESCALA_DEL_MODO = { mayor: "major", menor: "minor", dorico: "dorian", frigio: "phrygian", lidio: "lydian", mixolidio: "mixolydian" };

    // Los nombres en castellano corto, para las frases.
    const ESCALAS = {
        major:            { nombre: "mayor", modo: "jónico", color: 11 },
        minor:            { nombre: "menor", modo: "eólico", color: 8 },
        dorian:           { nombre: "dórica", modo: "dórico", color: 9 },
        phrygian:         { nombre: "frigia", modo: "frigio", color: 1 },
        lydian:           { nombre: "lidia", modo: "lidio", color: 6 },
        mixolydian:       { nombre: "mixolidia", modo: "mixolidio", color: 10 },
        locrian:          { nombre: "locria", modo: "locrio", color: 6 },
        melodic_minor:    { nombre: "menor melódica", modo: "menor melódica", color: 11 },
        harmonic_minor:   { nombre: "menor armónica", modo: "menor armónica", color: 11 },
        pentatonic_major: { nombre: "pentatónica mayor" },
        pentatonic_minor: { nombre: "pentatónica menor" },
        blues:            { nombre: "de blues", color: 6 },
        diminished:       { nombre: "disminuida", modo: "disminuida (tono-semitono)", color: null }
    };
    const INTERVALOS_ESCALA = {
        major: [0, 2, 4, 5, 7, 9, 11], minor: [0, 2, 3, 5, 7, 8, 10], harmonic_minor: [0, 2, 3, 5, 7, 8, 11],
        melodic_minor: [0, 2, 3, 5, 7, 9, 11], pentatonic_major: [0, 2, 4, 7, 9], pentatonic_minor: [0, 3, 5, 7, 10],
        blues: [0, 3, 5, 6, 7, 10], dorian: [0, 2, 3, 5, 7, 9, 10], phrygian: [0, 1, 3, 5, 7, 8, 10],
        lydian: [0, 2, 4, 6, 7, 9, 11], mixolydian: [0, 2, 4, 5, 7, 9, 10], locrian: [0, 1, 3, 5, 6, 8, 10],
        diminished: [0, 2, 3, 5, 6, 8, 9, 11]
    };
    // Los modos de la escala mayor, en orden desde cada grado.
    const MODOS_MAYOR = ["major", "dorian", "phrygian", "lydian", "mixolydian", "minor", "locrian"];

    const NOMBRE_INTERVALO = {
        1: "2ª menor", 2: "2ª mayor", 3: "3ª menor", 4: "3ª mayor", 5: "4ª justa", 6: "4ª aumentada",
        7: "5ª justa", 8: "6ª menor", 9: "6ª mayor", 10: "7ª menor", 11: "7ª mayor"
    };
    const NOMBRE_INTERVALO_CORTO = { 1: "♭2", 2: "9ª", 3: "3ª", 4: "3ª", 5: "4ª", 6: "♯4", 7: "5ª", 8: "♭6", 9: "6ª", 10: "7ª", 11: "7ª" };

    function escala(raiz, presetId) {
        const ints = INTERVALOS_ESCALA[presetId];
        return { raiz, presetId, intervalos: ints, pcs: ints.map(i => mod12(raiz + i)) };
    }
    /* «Do mayor», «la pentatónica menor de La», «la escala de blues de La»:
     * cada una como se dice, para que la frase se lea de corrido. */
    function nombreEscala(e, bemoles) {
        const nota = nombreNotaEs(e.raiz, bemoles);
        if (e.presetId === "pentatonic_major") return "la pentatónica mayor de " + nota;
        if (e.presetId === "pentatonic_minor") return "la pentatónica menor de " + nota;
        if (e.presetId === "blues") return "la escala de blues de " + nota;
        return nota + " " + ESCALAS[e.presetId].nombre;
    }
    const mayuscula = (t) => t.charAt(0).toUpperCase() + t.slice(1);
    function nombreModo(e, bemoles) {
        return nombreNotaEs(e.raiz, bemoles) + " " + (ESCALAS[e.presetId].modo || ESCALAS[e.presetId].nombre);
    }

    const pcsDe = (a) => [...new Set(a.intervalos.map(i => mod12(a.raiz + i)))];
    const terceraDe = (a) => { const t = a.intervalos.find(i => i === 3 || i === 4); return t === undefined ? null : mod12(a.raiz + t); };
    const septimaDe = (a) => { const s = a.intervalos.find(i => i === 10 || i === 11 || (i === 9 && a.calidad === "dim7")); return s === undefined ? null : mod12(a.raiz + s); };

    /* El modo de un acorde. Si sus notas caben en un modo de la tonalidad
     * (mayor relativa), ese; si no, por su calidad. */
    function modoDelAcorde(a, tono, modoProg) {
        const relMayor = mod12(tono + (A_RELATIVA_MAYOR[modoProg] || 0));
        const mayor = INTERVALOS_ESCALA.major.map(i => mod12(relMayor + i));
        const pcs = pcsDe(a);
        const grado = mayor.indexOf(a.raiz);
        if (grado >= 0 && pcs.every(pc => mayor.includes(pc))) return escala(a.raiz, MODOS_MAYOR[grado]);
        const q = a.calidad;
        if (q === "7" || q === "9" || q === "7sus4") return escala(a.raiz, "mixolydian");
        if (q === "7b9") return escala(mod12(a.raiz + 5), "harmonic_minor");     // el V de la menor armónica
        if (q === "m7b5") return escala(a.raiz, "locrian");
        if (q === "dim7") return escala(a.raiz, "diminished");
        if (q === "m6" || q === "m(maj7)") return escala(a.raiz, "melodic_minor");
        if (q === "m" || q === "m7" || q === "m9") return escala(a.raiz, "dorian");
        if (q === "maj7" || q === "maj9" || q === "") return escala(a.raiz, "lydian");
        return escala(a.raiz, "major");
    }

    /* Una nota del acorde que baje (o suba) medio tono o un tono hasta una
     * nota del siguiente: la resolución que más se oye. La 7ª y la 3ª primero. */
    function resolucion(a, sig) {
        if (!sig || sig === a) return null;
        const destino = pcsDe(sig);
        const guias = [septimaDe(a), terceraDe(a)].filter(x => x !== null);
        for (const g of guias) {
            if (destino.includes(g)) continue;              // si se queda, no resuelve
            for (const paso of [-1, 1, -2]) {
                const d = mod12(g + paso);
                if (destino.includes(d)) return { de: g, a: d };
            }
        }
        return null;
    }

    // Con teoria-core.js cargado (0.17): ¿la nota roza con el acorde?
    function colorRoza(pc, acorde) {
        const T = global.TeoriaKharo;
        return !!(T && T.notaSobreAcorde(pc, acorde).categoria === "evitar");
    }

    const CAMINOS = [
        { id: "simple", nombre: "Simple", nivel: 1 },
        { id: "pentatonica", nombre: "Pentatónica", nivel: 1 },
        { id: "notas", nombre: "Notas del acorde", nivel: 2 },
        { id: "modal", nombre: "Modal", nivel: 3 }
    ];
    const NIVELES = ["", "Empezar", "Seguir", "Ir más lejos"];

    /* Para cada camino y cada acorde: la escala, la nota a la que apuntar, la
     * nota de color (si la hay), la frase de la línea de abajo y el porqué
     * del globo. `prog` da el modo y la familia (el blues tiene sus reglas). */
    function caminos(acordes, tono, prog) {
        const p = typeof prog === "string" ? progresion(prog) : prog;
        const modoProg = p.modo || "mayor";
        const blues = p.familia === "blues";
        const bem = conBemoles(tono, modoProg);
        const n = (pc) => nombreNotaEs(pc, bem);
        const escalaTono = escala(tono, ESCALA_DEL_MODO[modoProg] || "major");
        const menorDeFondo = ["menor", "dorico", "frigio"].includes(modoProg);

        const fichas = (a, e, apunta, color) => ({
            notas: e.pcs,
            acorde: pcsDe(a),
            raiz: a.raiz,
            apunta,
            color
        });

        const resultado = {};

        // --- Simple: una escala para todo.
        resultado.simple = acordes.map((a, i) => {
            const sig = acordes[(i + 1) % acordes.length];
            const e = blues ? escala(tono, modoProg === "menor" ? "pentatonic_minor" : "blues") : escalaTono;
            const fuera = pcsDe(a).filter(pc => !e.pcs.includes(pc));
            const apunta = e.pcs.includes(a.raiz) ? a.raiz : tono;
            const nombre = nombreEscala(e, bem);
            const res = resolucion(a, sig);
            return {
                escala: e, nombre, apunta, color: null, resolucion: res,
                ...fichas(a, e, apunta, null),
                linea: `Toca ${nombre} sobre todo. Termina tus frases en ${n(tono)}.`,
                porque: fuera.length && !blues
                    ? `${a.simbolo} trae ${fuera.length === 1 ? "una nota" : "notas"} de fuera (${fuera.map(n).join(", ")}). Si algo suena raro, muévete un traste: al lado siempre hay una que encaja.`
                    : blues
                        ? `En el blues la misma escala sirve para los tres acordes. El roce con el acorde no es un error: es el sonido del blues.`
                        : `${a.simbolo} sale de ${nombre}: todas sus notas están en la escala, así que no hay nota que choque.`
            };
        });

        // --- Pentatónica: cinco notas que no fallan.
        resultado.pentatonica = acordes.map((a, i) => {
            const sig = acordes[(i + 1) % acordes.length];
            let e, nombre, porque;
            if (blues || menorDeFondo) {
                e = escala(tono, "pentatonic_minor");
                nombre = nombreEscala(e, bem);
                porque = blues
                    ? `La pentatónica menor encima de acordes mayores con 7ª: ese choque de 3ª menor contra 3ª mayor es el blues.`
                    : `Son cinco notas de la escala menor sin la 2ª ni la 6ª, las dos que más chocan con algún acorde.`;
            } else {
                e = escala(tono, "pentatonic_major");
                const relativa = mod12(tono + 9);
                nombre = nombreEscala(e, bem);
                porque = `Son cinco notas de ${n(tono)} mayor sin ${n(tono + 5)} ni ${n(tono + 11)}, las dos que más chocan. Es la misma forma que la pentatónica de ${n(relativa)} menor.`;
            }
            const candidatos = [terceraDe(a), a.raiz, mod12(a.raiz + 7)].filter(x => x !== null);
            const apunta = candidatos.find(pc => e.pcs.includes(pc)) ?? e.pcs.reduce((m, pc) => Math.min(mod12(pc - a.raiz), mod12(a.raiz - pc)) < Math.min(mod12(m - a.raiz), mod12(a.raiz - m)) ? pc : m, e.pcs[0]);
            return {
                escala: e, nombre, apunta, color: null, resolucion: resolucion(a, sig),
                ...fichas(a, e, apunta, null),
                linea: `${mayuscula(nombre)} sirve para todo. Sobre ${a.simbolo}, apoya en ${n(apunta)}.`,
                porque
            };
        });

        // --- Notas del acorde: el arpegio, acorde por acorde.
        resultado.notas = acordes.map((a, i) => {
            const sig = acordes[(i + 1) % acordes.length];
            const pcs = pcsDe(a);
            const e = { raiz: a.raiz, presetId: null, intervalos: a.intervalos.map(mod12), pcs };
            const tercera = terceraDe(a), septima = septimaDe(a);
            const apunta = tercera !== null ? tercera : a.raiz;
            const color = septima;
            const res = resolucion(a, sig);
            const cual = tercera !== null ? "3ª" : "raíz";
            return {
                escala: e, nombre: "Arpegio de " + a.simbolo, apunta, color, resolucion: res,
                ...fichas(a, e, apunta, color),
                linea: `Toca solo ${pcs.map(n).join(", ")}. Cae en ${n(apunta)} justo cuando entra ${a.simbolo}.` +
                    (res ? ` Luego lleva ${n(res.de)} a ${n(res.a)}.` : ""),
                porque: `Las notas del acorde nunca chocan con él. La ${cual} es la que dice qué acorde suena: si la tocas al cambiar, se oye el cambio aunque la banda no estuviera.`
            };
        });

        // --- Modal: un modo por acorde, con su nota de color.
        resultado.modal = acordes.map((a, i) => {
            const sig = acordes[(i + 1) % acordes.length];
            const e = modoDelAcorde(a, tono, modoProg);
            const info = ESCALAS[e.presetId];
            const color = info.color !== undefined && info.color !== null ? mod12(e.raiz + info.color) : null;
            // Si la nota de color ya es del acorde, la que manda es la que no está.
            const nombre = nombreModo(e, bem);
            const res = resolucion(a, sig);
            const apunta = terceraDe(a) ?? a.raiz;
            const centro = e.raiz === a.raiz ? n(a.raiz) : n(e.raiz);
            const madre = e.presetId === "harmonic_minor" ? nombreEscala(e, bem) : null;
            const intervaloColor = color !== null ? mod12(color - a.raiz) : null;
            return {
                escala: e, nombre, apunta, color, resolucion: res,
                ...fichas(a, e, apunta, color),
                // La línea va debajo de «Ahora G7»: no repite el acorde.
                linea: `${mayuscula(nombre)}.` + (color === null ? ""
                    // 0.17: si la biblioteca de teoría dice que la nota de color roza con
                    // el acorde (medio tono sobre una de sus notas), no se pide en pulso fuerte.
                    : colorRoza(color, a) ? ` Su color es ${n(color)}, pero roza con ${a.simbolo}: tócala de paso, en un tiempo débil.`
                    : ` Su color es ${n(color)}: ponla en un pulso fuerte.`) +
                    (res ? ` Busca ${n(res.de)} y llévala a ${n(res.a)} cuando entre ${sig.simbolo}.` : ""),
                porque: (madre
                    ? `${a.simbolo} es el V de ${madre}: la escala trae la tensión que pide resolver.`
                    : `${nombre} son siete notas con ${centro} de centro.`) +
                    (color !== null ? ` ${n(color)} es su nota de color: la ${NOMBRE_INTERVALO[intervaloColor] || NOMBRE_INTERVALO_CORTO[intervaloColor]} sobre ${n(a.raiz)}.` : "")
            };
        });

        return {
            caminos: CAMINOS.map(c => ({ ...c, nivelNombre: NIVELES[c.nivel] })),
            porCamino: resultado,
            tono,
            modo: modoProg,
            bemoles: bem
        };
    }

    /* --- Mis canciones --------------------------------------------------------- *
     * Una canción de Canción, ya expandida en compases con su acorde, a la
     * forma de la banda. `compases`: [{ raiz, intervalos, simbolo, pulsos }]
     * — la conversión desde la biblioteca de acordes la hace la interfaz. */
    function desdeCancion(compases) {
        let desde = 0;
        const salida = [];
        compases.forEach(c => {
            if (!c || c.raiz === null || c.raiz === undefined) return;
            const ultimo = salida[salida.length - 1];
            if (ultimo && ultimo.simbolo === c.simbolo) { ultimo.pulsos += c.pulsos; desde += c.pulsos; return; }
            salida.push({ raiz: mod12(c.raiz), calidad: c.calidad || "", intervalos: c.intervalos.slice(), simbolo: c.simbolo, grado: c.grado || "", pulsos: c.pulsos, desde });
            desde += c.pulsos;
        });
        return salida;
    }

    /* --- API pública ----------------------------------------------------------- */

    global.BandaCore = {
        PROGRESIONES, FAMILIAS, ESTILOS, FAMILIAS_ESTILO, SONIDOS, sonidosDe, modoDelAcorde, escala, FIGURAS, FORMACIONES, INTENSIDADES, CADA_ACORDE, CALIDADES,
        INSTRUMENTOS, PIEZAS, PATRONES, CAMINOS, NIVELES, INTERVALOS_ESCALA, ESCALAS,
        progresion, estilo, resolver, duracion, acordeEn, arreglar, caminos, desdeCancion,
        nombreNota, nombreNotaEs, nombreFigura, conBemoles, conSwing, leerGrado,
        // Para las pruebas:
        _vozPiano: vozPiano, _vozGuitarra: vozGuitarra, _resolucion: resolucion, _modoDelAcorde: modoDelAcorde
    };
})(typeof window !== "undefined" ? window : this);
