/* ==========================================================================
 * KHARO STUDIO — LAS IDEAS DE LA BANDA (0.24)
 * ==========================================================================
 *
 * Los objetivos del menú de la Banda: qué practicar encima de una progresión.
 * Funciones puras, sin DOM ni sonido. Se carga después de banda-core.js y se
 * expone como `window.BandaIdeas`.
 *
 *   SECCIONES   cinco familias (pentatónicas, modos, notas del acorde, notas
 *               de fuera, acompañar), cada una con sus objetivos.
 *   guias()     para un objetivo y una progresión: una guía por acorde con las
 *               notas, a cuál apuntar, cuál es de fuera, a dónde resuelve y por
 *               qué funciona ahí.
 *   notasEnMastil() y formas()   lo mismo, puesto en cuerdas y trastes.
 *   hoja()      lo mismo por compases: un acorde largo trae un recurso por compás.
 *   frase()     un ejemplo corto para oírlo.
 *
 * Los grados se cuentan desde la raíz del ACORDE: la misma nota cambia de
 * papel (y de color) cuando cambia el acorde, y eso es lo que hay que ver.
 * «De fuera» es la nota que no está en la tonalidad ni en el acorde.
 * ========================================================================== */
(function (global) {
    "use strict";
    const BC = global.BandaCore;
    const mod12 = (n) => ((n % 12) + 12) % 12;
    const unicos = (l) => [...new Set(l)];

    /* --- Cómo se llama cada nota sobre un acorde ---------------------------- */
    const LETRAS = ["C", "D", "E", "F", "G", "A", "B"], PC = [0, 2, 4, 5, 7, 9, 11];
    const ES = { C: "Do", D: "Re", E: "Mi", F: "Fa", G: "Sol", A: "La", B: "Si" };

    function tipo(a) {
        const c = (x) => a.intervalos.includes(x);
        if (c(3) && c(6) && c(9) && !c(10)) return "dim";
        if (c(3) && c(6)) return "medio";
        if (c(3)) return "menor";
        if (c(10)) return "dom";
        return "mayor";
    }
    const tercera = (a) => a.intervalos.includes(3) ? 3 : a.intervalos.includes(4) ? 4 : a.intervalos.includes(5) ? 5 : 7;
    const septima = (a) => a.intervalos.includes(10) ? 10 : a.intervalos.includes(11) ? 11 : a.intervalos.includes(9) ? 9 : null;
    const quinta = (a) => a.intervalos.includes(7) ? 7 : a.intervalos.includes(6) ? 6 : 7;
    const acordeDe = (a) => unicos(a.intervalos.map(mod12)).sort((x, y) => x - y);

    function grado(a, i) {
        const t = tipo(a);
        return ["1", "♭2", "2", t === "dom" || t === "mayor" ? "♯2" : "♭3", "3", "4", t === "medio" || t === "dim" ? "♭5" : "♯4", "5", t === "mayor" ? "♯5" : "♭6",
                t === "dim" ? "♭♭7" : "6", "♭7", "7"][mod12(i)];
    }
    /* La nota escrita como toca: la 7ª menor de Do es Si bemol, nunca La
     * sostenido. Si saliera con doble alteración, el nombre corriente. */
    function letra(a, i, g) {
        const m = /^([A-G])([♭♯]?)/.exec(a.simbolo), n = parseInt((g || grado(a, i)).replace(/[^\d]/g, ""), 10) - 1;
        const l = (LETRAS.indexOf(m[1]) + n) % 7, pc = mod12(a.raiz + i);
        const alt = mod12(pc - PC[l] + 6) - 6;
        if (Math.abs(alt) > 1) return BC.nombreNota(pc, m[2] === "♭" || String(g || grado(a, i)).includes("♭"));
        return LETRAS[l] + (alt === 1 ? "♯" : alt === -1 ? "♭" : "");
    }
    const enEs = (n) => ES[n[0]] + (n[1] === "♯" ? " sostenido" : n[1] === "♭" ? " bemol" : "");
    const di = (a, i, g) => enEs(letra(a, i, g));
    const y = (l) => l.length < 2 ? l.join("") : l.slice(0, -1).join(", ") + (/^h?i/i.test(l[l.length - 1]) ? " e " : " y ") + l[l.length - 1];
    const ORDINAL = { "1": "raíz", "♭2": "♭9", "2": "9ª", "♯2": "♯9", "♭3": "3ª menor", "3": "3ª", "4": "4ª", "♯4": "♯11", "♭5": "♭5", "5": "5ª", "♭6": "♭13", "♯5": "♯5", "6": "6ª", "♭♭7": "7ª disminuida", "♭7": "7ª", "7": "7ª mayor" };
    const papel = (a, i, g) => {
        const q = g || grado(a, i), o = ORDINAL[q] || q;
        return `${o === "raíz" || /[ª9135]/.test(o) ? "la " : "su "}${o}`;
    };
    const suPapel = (a, i, g) => papel(a, i, g).replace(/^la /, "su ");

    /* --- El contexto de cada acorde ------------------------------------------ */
    const CASA = { mayor: [0, 2, 4, 5, 7, 9, 11], menor: [0, 2, 3, 5, 7, 8, 10], dorico: [0, 2, 3, 5, 7, 9, 10], frigio: [0, 1, 3, 5, 7, 8, 10], lidio: [0, 2, 4, 6, 7, 9, 11], mixolidio: [0, 2, 4, 5, 7, 9, 10] };
    const NOMBRE_MODO = { mayor: "mayor", menor: "menor", dorico: "dórico", frigio: "frigio", lidio: "lidio", mixolidio: "mixolidio" };

    function contexto(acordes, tono, prog) {
        const modo = prog.modo || "mayor", bem = BC.conBemoles(tono, modo), blues = prog.familia === "blues";
        const casa = CASA[modo].map(i => mod12(tono + i));
        return acordes.map((a, k) => {
            const sig = acordes[(k + 1) % acordes.length], cambia = sig.raiz !== a.raiz || sig.simbolo !== a.simbolo;
            return {
                a, sig, k, cambia, tono, modo, bem, blues, casa, acordes,
                t: tipo(a), tono_es: BC.nombreNotaEs(tono, bem),
                // Un dominante que cae donde el oído espera: una cuarta arriba o medio tono abajo.
                resuelve: cambia && a.intervalos.includes(4) && (a.intervalos.includes(10) || (a.calidad === "" && mod12(sig.raiz - a.raiz) === 5)) && [5, 11].includes(mod12(sig.raiz - a.raiz)),
                deCasa: (i) => casa.includes(mod12(a.raiz + i))
            };
        });
    }
    /* La nota de este acorde o del siguiente más cercana a `i`, a medio tono o a un tono. */
    function vecina(c, i, enSig, prefiere) {
        const b = enSig ? c.sig : c.a, tonos = acordeDe(b).map(x => mod12(b.raiz + x)), pc = mod12(c.a.raiz + i);
        for (const paso of prefiere || [-1, 1, -2, 2]) if (tonos.includes(mod12(pc + paso))) return { paso, i: mod12(mod12(pc + paso) - b.raiz), b, enSig: !!enSig };
        return null;
    }
    const camina = (v) => (Math.abs(v.paso) === 1 ? "medio tono" : "un tono") + (v.paso < 0 ? " abajo" : " arriba");
    const N = (i, g) => (g ? { i: mod12(i), g } : { i: mod12(i) });
    const fuera = (i, va, g) => ({ i: mod12(i), g, va });
    const lista = (c, is) => y(is.map(i => di(c.a, i)));
    // Lo que de una lista de notas roza: medio tono por encima de una del acorde.
    const rozan = (c, is) => is.filter(i => !acordeDe(c.a).includes(i) && acordeDe(c.a).includes(mod12(i - 1)));

    /* ==========================================================================
     * LOS OBJETIVOS
     * Cada `guia(c)` devuelve { nombre, notas, apunta, color?, fuera?, linea,
     * porque } con los intervalos desde la raíz del acorde.
     * ========================================================================== */
    const PENTA_MAYOR = [0, 2, 4, 7, 9], PENTA_MENOR = [0, 3, 5, 7, 10];
    const desdeTono = (c, ints) => ints.map(i => mod12(c.tono + i - c.a.raiz)).sort((x, y2) => x - y2);
    const menorDeFondo = (c) => c.blues || ["menor", "dorico", "frigio"].includes(c.modo);

    const penta = [
        {
            id: "penta-tono", nombre: "Una para todo", que: "Una sola pentatónica para toda la vuelta. Lo que cambia es dónde descansas.",
            pasos: ["Toca la pentatónica libre, sin mirar los acordes.", "Termina cada frase en la nota marcada.", "Llega a esa nota justo cuando entra el acorde."],
            guia(c) {
                const men = menorDeFondo(c), is = desdeTono(c, men ? PENTA_MENOR : PENTA_MAYOR), suyas = acordeDe(c.a);
                const comunes = is.filter(i => suyas.includes(i)), roz = rozan(c, is);
                const apunta = [tercera(c.a), quinta(c.a), 0].find(i => is.includes(i)) ?? comunes[0] ?? is[0];
                const azul = c.blues && suyas.includes(4) && is.includes(3);
                const g = (i) => azul && i === 3 ? N(3, "♭3") : N(i);
                return {
                    nombre: `Pentatónica ${men ? "menor" : "mayor"} de ${c.tono_es}`, notas: is.map(g), apunta,
                    linea: `Descansa en ${di(c.a, apunta)}, ${suPapel(c.a, apunta)}.`,
                    porque: `${comunes.length > 1 ? `De las cinco notas, ${lista(c, comunes)} son de ${c.a.simbolo}: ahí puedes parar.` : comunes.length ? `De las cinco notas, solo ${lista(c, comunes)} es de ${c.a.simbolo}: es tu sitio para parar.` : `Ninguna de las cinco es de ${c.a.simbolo}: aquí la escala flota y pide seguir.`}`
                        + (azul ? ` ${di(c.a, 3, "♭3")} choca con ${di(c.a, 4)}, la 3ª mayor del acorde. Ese roce es el sonido del blues: empújala un poco hacia arriba.`
                            : roz.length ? ` ${lista(c, roz)} ${roz.length > 1 ? "quedan" : "queda"} medio tono encima de una nota del acorde: ${roz.length > 1 ? "pásalas" : "pásala"} sin pararte.` : " Las demás no rozan con nada: ninguna suena mal.")
                };
            }
        },
        {
            id: "penta-acorde", nombre: "Una por acorde", que: "Cada acorde trae su pentatónica. Cambias de escala cuando cambia la banda.",
            pasos: ["Di en voz alta la raíz de cada acorde mientras suena.", "Toca su pentatónica subiendo, solo cinco notas.", "Une la última de una con la más cercana de la siguiente."],
            guia(c) {
                const P = { menor: c.a.intervalos.includes(9) ? [[0, 3, 5, 7, 9], "menor con 6ª"] : [PENTA_MENOR, "menor"], medio: [[0, 3, 5, 6, 10], "menor con ♭5"], dim: [[0, 3, 6, 9], null],
                    dom: c.a.intervalos.includes(5) ? [[0, 2, 5, 7, 10], "suspendida"] : [[0, 2, 4, 7, 10], "de dominante"], mayor: [PENTA_MAYOR, "mayor"] }[c.t];
                const is = P[0], raiz = di(c.a, 0);
                const v = c.cambia ? [tercera(c.a), septima(c.a), 0, 7].filter(i => i !== null && is.includes(i)).map(i => [i, vecina(c, i, true, [-1, 1])]).find(x => x[1]) : null;
                return {
                    nombre: P[1] ? `Pentatónica ${P[1]} de ${raiz}` : `Las cuatro notas de ${c.a.simbolo}`, notas: is.map(i => N(i)), apunta: is.includes(tercera(c.a)) ? tercera(c.a) : 0,
                    linea: `${lista(c, is)}.` + (v ? ` Para cambiar, lleva ${di(c.a, v[0])} a ${di(v[1].b, v[1].i)}.` : ""),
                    porque: { menor: c.a.intervalos.includes(9) ? `Es la menor de siempre con la 6ª en vez de la 7ª, porque ${c.a.simbolo} lleva 6ª.` : `Raíz, 3ª y 5ª del acorde, más la 7ª y la 4ª. No está la 2ª ni la 6ª, que son las que delatan el modo: por eso sirve en cualquier acorde menor.`,
                        medio: `La pentatónica menor lleva 5ª justa y ${c.a.simbolo} la tiene bemol. Cambias esa nota, ${di(c.a, 6)}, y la forma encaja.`,
                        dim: `Un disminuido no tiene pentatónica propia: sus cuatro notas están todas a la misma distancia. Mueve el dibujo tres trastes y sigue siendo el mismo acorde.`,
                        dom: c.a.intervalos.includes(5) ? `El acorde cambia la 3ª por la 4ª, así que la escala también. Suena abierta, sin decidirse.` : `Es la pentatónica mayor con la 7ª menor en lugar de la 6ª: ${di(c.a, 10)} es la nota que hace dominante a ${c.a.simbolo}.`,
                        mayor: `La mayor sin 4ª ni 7ª. Quitas la única nota que roza con ${c.a.simbolo}, ${di(c.a, 5)}, y todo lo que queda suena bien.` }[c.t]
                };
            }
        },
        {
            id: "penta-color", nombre: "Desde otra nota", que: "La misma forma que ya sabes, empezada en otra nota del acorde. Salen las tensiones sin pensarlas.",
            pasos: ["Encuentra la nota de partida en el mástil.", "Toca desde ahí tu forma de pentatónica menor.", "Quédate en la nota de color y escucha cómo flota."],
            guia(c) {
                const [desde, texto] = { menor: c.a.intervalos.includes(9) ? [2, "la 9ª"] : [7, "la 5ª"], medio: [5, "la 4ª"], dim: [null], dom: [7, "la 5ª"], mayor: [4, "la 3ª"] }[c.t];
                if (desde === null) return { nombre: `Las cuatro notas de ${c.a.simbolo}`, notas: [0, 3, 6, 9].map(i => N(i)), apunta: 0, linea: "Aquí no cambies de sitio: toca sus cuatro notas.", porque: "Un disminuido se repite cada tres trastes, así que empezar en otra de sus notas da el mismo acorde." };
                const is = PENTA_MENOR.map(i => mod12(desde + i)).sort((p, q) => p - q), nuevas = is.filter(i => !acordeDe(c.a).includes(i)), roz = rozan(c, is);
                const color = (c.t === "mayor" ? [2, 11, 9] : [2, 5, 8]).find(i => nuevas.includes(i) && !roz.includes(i)) ?? nuevas[0];
                return {
                    nombre: `Pentatónica menor de ${di(c.a, desde)}`, notas: is.map(i => N(i)), apunta: is.includes(tercera(c.a)) ? tercera(c.a) : desde, color,
                    linea: `Pon tu forma de menor en ${di(c.a, desde)}, ${texto} de ${c.a.simbolo}. Quédate en ${di(c.a, color)}.`,
                    porque: `Con la misma digitación aparecen ${y(nuevas.map(i => `${di(c.a, i)} (${ORDINAL[grado(c.a, i)]})`))}, que no están en el acorde.`
                        + (is.includes(tercera(c.a)) ? "" : " No lleva la 3ª, por eso suena abierta y sin resolver.")
                        + (roz.length ? ` ${lista(c, roz)} roza: de paso.` : "")
                };
            }
        },
        {
            id: "penta-azul", nombre: "Con la nota azul", que: "Una nota más, entre dos de la pentatónica. No es de la tonalidad y por eso se oye tanto.",
            pasos: ["Toca la pentatónica y localiza el hueco de la nota azul.", "Entra en ella con ligado y sal enseguida.", "Haz una frase que solo la toque una vez."],
            guia(c) {
                const men = menorDeFondo(c), is = desdeTono(c, men ? PENTA_MENOR : PENTA_MAYOR), az = mod12(c.tono + (men ? 6 : 3) - c.a.raiz);
                // Sobre la tonalidad la azul es ♭5 (menor) o ♭3 (mayor); resuelve a la de al lado.
                const salidas = men ? [mod12(az - 1), mod12(az + 1)] : [mod12(az + 1), mod12(az - 1)];
                const en = salidas.find(i => acordeDe(c.a).includes(i)), va = en !== undefined ? en : salidas[0], sube = va === mod12(az + 1), deAc = acordeDe(c.a).includes(az);
                const g = deAc ? grado(c.a, az) : men && az === 6 ? "♭5" : !men && az === 3 ? "♭3" : grado(c.a, az);
                return {
                    nombre: `Pentatónica ${men ? "menor" : "mayor"} de ${c.tono_es} con nota azul`, notas: [...is.map(i => c.blues && i === 3 ? N(3, "♭3") : N(i)), N(az, g)].sort((p, q) => p.i - q.i), apunta: va,
                    fuera: deAc || c.deCasa(az) ? [] : [fuera(az, { i: va, paso: sube ? 1 : -1 }, g)],
                    linea: deAc ? `${di(c.a, az, g)} es del acorde: aquí la nota azul puede sostenerse.` : `Pasa por ${di(c.a, az, g)} y sal a ${di(c.a, va)}, medio tono ${sube ? "arriba" : "abajo"}.`,
                    porque: deAc ? `La nota azul es ${suPapel(c.a, az, g)} de ${c.a.simbolo}. No choca con nada: por un momento la nota rara es la del acorde.`
                        : `No es de ${c.tono_es} ${NOMBRE_MODO[c.modo]}. Está pegada a ${di(c.a, va)}${en !== undefined ? `, ${papel(c.a, va)} de ${c.a.simbolo}` : ""}: el oído la entiende como un empujón hacia esa nota y la perdona porque dura poco.`
                };
            }
        }
    ];

    /* --- Modos ------------------------------------------------------------------ */
    const MODO = {
        major: ["jónico", null, "Es la escala mayor tal cual: suena a casa."], dorian: ["dórico", 9, "Un menor con la 6ª mayor: menos triste que el natural."], phrygian: ["frigio", 1, "Un menor con la 2ª pegada a la raíz: oscuro, de aire flamenco."],
        lydian: ["lidio", 6, "Una mayor con la 4ª aumentada: flota, no pesa."], mixolydian: ["mixolidio", 10, "Una mayor con la 7ª menor: tira hacia adelante."], minor: ["eólico", 8, "El menor natural: su 6ª menor lo oscurece."], locrian: ["locrio", 6, "El más inestable: hasta su 5ª está rebajada."],
        melodic_minor: ["menor melódico", 11, "Un menor con 6ª y 7ª mayores: el menor elegante del jazz."], diminished: ["disminuido", null, "Tono y semitono, una y otra vez: una escala simétrica."], harmonic_minor: ["menor armónico", null, ""]
    };
    function modoDe(c) {
        const e = BC.modoDelAcorde(c.a, c.tono, c.modo), is = e.pcs.map(pc => mod12(pc - c.a.raiz)).sort((p, q) => p - q);
        if (e.presetId === "harmonic_minor") return { is, nombre: `${di(c.a, 0)} frigio dominante`, color: 1, dice: `Es la menor armónica de ${di(c.a, 5)}, empezada en su V.` };
        const [n, col, dice] = MODO[e.presetId];
        return { is, nombre: `${di(c.a, 0)} ${n}`, color: col, dice, id: e.presetId };
    }
    // Una nota de color que se pueda sostener: ni del acorde ni medio tono encima de una suya.
    const colorLibre = (c, is) => [9, 2, 6, 5, 11, 8, 1].find(i => is.includes(i) && !acordeDe(c.a).includes(i) && !rozan(c, [i]).length);

    const modos = [
        {
            id: "modo-acorde", nombre: "Un modo por acorde", que: "Siete notas por acorde. Cambia cuál es el centro.",
            pasos: ["Toca cada modo de raíz a raíz, un compás por acorde.", "Empieza en la 3ª en vez de en la raíz.", "Haz frases que crucen el cambio sin parar."],
            guia(c) {
                const m = modoDe(c), deCasa = m.is.every(i => c.deCasa(i)), roz = rozan(c, m.is), nuevas = m.is.filter(i => !c.deCasa(i));
                return {
                    nombre: m.nombre, notas: m.is.map(i => N(i)), apunta: tercera(c.a), color: m.color ?? undefined,
                    linea: `Apoya en ${di(c.a, tercera(c.a))}.` + (m.color !== null ? ` Lo que le da carácter es ${di(c.a, m.color)}, ${suPapel(c.a, m.color)}.` : ""),
                    porque: m.dice + (deCasa ? ` Son las siete notas de ${c.tono_es} ${NOMBRE_MODO[c.modo]}, con ${di(c.a, 0)} de centro.` : ` Aquí ${nuevas.length > 1 ? "entran" : "entra"} ${lista(c, nuevas)}, que no ${nuevas.length > 1 ? "son" : "es"} de ${c.tono_es} ${NOMBRE_MODO[c.modo]}: ${nuevas.length > 1 ? "las" : "la"} pide ${c.a.simbolo}.`)
                        + (roz.length ? ` ${lista(c, roz)}, de paso: roza${roz.length > 1 ? "n" : ""}.` : "")
                };
            }
        },
        {
            id: "modo-color", nombre: "La nota de color", que: "Solo el acorde y una nota más: la que hace reconocible el modo.",
            pasos: ["Toca el arpegio y para en la nota de color.", "Aguántala dos pulsos enteros.", "Haz una frase que empiece en ella."],
            guia(c) {
                const m = modoDe(c), suyas = acordeDe(c.a), propia = m.color !== null && !suyas.includes(m.color) && !rozan(c, [m.color]).length;
                const col = propia ? m.color : colorLibre(c, m.is) ?? m.is.find(i => !suyas.includes(i));
                return {
                    nombre: `${c.a.simbolo} con ${di(c.a, col)}`, notas: unicos([...suyas, col]).sort((p, q) => p - q).map(i => N(i)), apunta: col, color: col,
                    linea: `Quédate en ${di(c.a, col)}, ${suPapel(c.a, col)}.`,
                    porque: (propia ? `Es la nota que separa a ${m.nombre} de los demás modos ${c.t === "menor" || c.t === "medio" ? "menores" : "mayores"}.`
                        : m.color !== null && suyas.includes(m.color) ? `La nota propia de ${m.nombre}, ${di(c.a, m.color)}, ya está en el acorde. El color lo pone ${di(c.a, col)}.`
                        : m.color !== null ? `La nota propia de ${m.nombre} es ${di(c.a, m.color)}, pero roza con ${c.a.simbolo}. ${di(c.a, col)} colorea y se puede sostener.`
                        : `De ${m.nombre}, es la nota que colorea sin rozar.`)
                        + (rozan(c, [col]).length ? " Queda medio tono encima de una nota del acorde: tócala corta." : " No queda medio tono encima de ninguna nota del acorde: por eso aguanta.")
                };
            }
        },
        {
            id: "modo-luz", nombre: "Cambia la luz", que: "Sube una nota del modo y el mismo acorde se aclara.",
            pasos: ["Toca primero el modo de siempre.", "Cambia solo la nota marcada y compara.", "Alterna: una vuelta con una, otra con la otra."],
            guia(c) {
                const T = { mayor: [[0, 2, 4, 6, 7, 9, 11], "lidio", 6, 5], dom: [[0, 2, 4, 6, 7, 9, 10], "lidio dominante", 6, 5], menor: [[0, 2, 3, 5, 7, 9, 10], "dórico", 9, 8], medio: [[0, 2, 3, 5, 6, 8, 10], "locrio con 2ª mayor", 2, 1], dim: [[0, 2, 3, 5, 6, 8, 9, 11], "disminuido", null, null] };
                let [is, n, col, antes] = T[c.t];
                if (c.t === "menor" && c.a.intervalos.includes(9)) { is = [0, 2, 3, 5, 7, 9, 11]; n = "menor melódico"; col = 11; antes = 10; }
                if (c.a.intervalos.includes(1) || c.a.calidad === "7b9") return { nombre: modoDe(c).nombre, notas: modoDe(c).is.map(i => N(i)), apunta: 4, linea: "Aquí no aclares: la ♭9 está en el acorde.", porque: `${c.a.simbolo} es tenso a propósito. Déjalo oscuro y aclara en el acorde siguiente: el contraste hace el trabajo.` };
                if (c.a.intervalos.includes(5)) return { nombre: modoDe(c).nombre, notas: modoDe(c).is.map(i => N(i)), apunta: 5, linea: "Quédate en la 4ª.", porque: `${c.a.simbolo} se apoya en ${di(c.a, 5)}: subirla medio tono rompería el acorde.` };
                const propia = col === null || c.deCasa(col), va = col === null ? null : vecina(c, col, false, [1, -1, -2, 2]);
                return {
                    nombre: `${di(c.a, 0)} ${n}`, notas: is.map(i => N(i)), apunta: tercera(c.a), color: col ?? undefined,
                    fuera: propia ? [] : [fuera(col, va && { i: va.i, paso: va.paso })],
                    linea: col === null ? "Toca la escala entera: es simétrica." : propia ? `${di(c.a, col)} ya está en la tonalidad: sostenla.` : `Cambia ${di(c.a, antes)} por ${di(c.a, col)}.`,
                    porque: col === null ? "Un disminuido no se aclara: ya tiene ocho notas y todas pesan igual."
                        : c.t === "menor" && col === 9 ? `La 6ª menor queda medio tono encima de la 5ª y oscurece. La 6ª mayor se separa de ella: el acorde sigue siendo menor, pero respira.`
                        : c.t === "menor" ? `Con la 7ª mayor, ${c.a.simbolo} suena a final con misterio. Funciona porque el acorde lleva 6ª y no 7ª menor: nada la contradice.`
                        : c.t === "medio" ? `La 2ª menor roza con la raíz. Subida medio tono es la 9ª, y se puede sostener.`
                        : `La 4ª justa queda medio tono encima de la 3ª y roza. Subida medio tono deja de rozar y queda pegada a la 5ª.` + (propia ? "" : ` No es de ${c.tono_es} ${NOMBRE_MODO[c.modo]}, pero ${c.a.simbolo} la acepta.`)
                };
            }
        },
        {
            id: "modo-celula", nombre: "Cuatro notas que viajan", corto: "Cuatro notas", que: "La misma célula en todos los acordes. La melodía se reconoce aunque cambie la armonía.",
            pasos: ["Aprende la célula en el primer acorde.", "Llévala igual a cada acorde, en el pulso 1.", "Cámbiale el orden, no las notas."],
            guia(c) {
                const is = { mayor: [0, 2, 4, 7], dom: c.a.intervalos.includes(5) ? [0, 2, 5, 7] : [0, 2, 4, 7], menor: [0, 3, 5, 7], medio: [0, 3, 5, 6], dim: [0, 3, 6, 9] }[c.t];
                return {
                    nombre: `Célula ${is.map(i => grado(c.a, i)).join("-")}`, notas: is.map(i => N(i)), apunta: 0, linea: `${lista(c, is)}, en ese orden, desde el pulso 1.`,
                    porque: `Tres de las cuatro son de ${c.a.simbolo}${c.t === "dim" ? " (aquí, las cuatro)" : ""}, así que el acorde se oye solo con la melodía. Al repetir el dibujo, quien escucha sigue la forma y no se pierde.`
                };
            }
        }
    ];

    /* --- Notas del acorde -------------------------------------------------------- */
    function enlace(c, is) {
        let mejor = null;
        is.forEach((i, orden) => { const v = vecina(c, i, true, [-1, 1, -2, 2]); if (v) { const p = Math.abs(v.paso) * 10 + orden; if (!mejor || p < mejor.p) mejor = { p, i, v }; } });
        return mejor;
    }
    const guiaDe = (a) => [tercera(a), septima(a) ?? quinta(a)];
    const dentro = [
        {
            id: "acorde-arpegio", nombre: "El arpegio", que: "Solo las notas de cada acorde. Se oye la progresión aunque calles a la banda.",
            pasos: ["Toca cada arpegio subiendo desde la raíz.", "Empieza cada uno en su 3ª.", "Sube uno y baja el siguiente, sin saltos."],
            guia(c) {
                const is = acordeDe(c.a), e = c.cambia && enlace(c, [septima(c.a), tercera(c.a), 7, 0].filter(i => i !== null && is.includes(i)));
                return {
                    nombre: `Arpegio de ${c.a.simbolo}`, notas: is.map(i => N(i)), apunta: tercera(c.a),
                    linea: `${lista(c, is)}. Cae en ${di(c.a, tercera(c.a))} cuando entre el acorde.`,
                    porque: `Son las notas que toca la banda: ninguna choca. ${di(c.a, tercera(c.a))} es ${suPapel(c.a, tercera(c.a))}, la que dice si ${c.a.simbolo} es ${c.t === "mayor" || c.t === "dom" ? "mayor" : "menor"}${c.a.intervalos.includes(5) ? " (aquí la sustituye la 4ª)" : ""}.` + (e ? ` Para salir, ${di(c.a, e.i)} baja o sube a ${di(e.v.b, e.v.i)}.`.replace("baja o sube", e.v.paso < 0 ? "baja" : "sube") : "")
                };
            }
        },
        {
            id: "acorde-guias", nombre: "Terceras y séptimas", que: "Dos notas por acorde. Son las que se mueven cuando cambia la armonía.",
            pasos: ["Toca solo las terceras, una por acorde.", "Ahora solo las séptimas.", "Une 3ª y 7ª buscando el camino más corto."],
            guia(c) {
                const is = unicos(guiaDe(c.a)), pcs = guiaDe(c.sig).map(i => mod12(c.sig.raiz + i));
                const pasos = is.map(i => { const pc = mod12(c.a.raiz + i); if (pcs.includes(pc)) return `${di(c.a, i)} se queda`; const p = [-1, 1, -2, 2].find(q => pcs.includes(mod12(pc + q))); return p ? `${di(c.a, i)} ${p < 0 ? "baja" : "sube"} a ${di(c.sig, mod12(pc + p - c.sig.raiz))}` : null; }).filter(Boolean);
                return {
                    nombre: `${y(is.map(i => ORDINAL[grado(c.a, i)]))} de ${c.a.simbolo}`, notas: is.map(i => N(i)), apunta: is[0],
                    linea: `Toca ${lista(c, is)}.` + (c.cambia && pasos.length ? ` Al cambiar, ${y(pasos)}.` : ""),
                    porque: septima(c.a) === null ? `${c.a.simbolo} no lleva 7ª: la acompaña su 5ª. La raíz ya la toca el bajo.` : `La raíz ya la toca el bajo y la 5ª no dice nada nuevo. Con estas dos se sabe qué acorde es: por eso bastan.`
                };
            }
        },
        {
            id: "acorde-novena", nombre: "Desde la 3ª", que: "El arpegio empezado en la 3ª y estirado hasta la 9ª. Suena más moderno con las mismas ideas.",
            pasos: ["Toca cuatro notas subiendo desde la 3ª.", "Para en la 9ª y escucha cómo pide seguir.", "Mézclalo con el arpegio normal."],
            guia(c) {
                const m = modoDe(c), nov = c.t === "dim" ? 2 : c.a.calidad === "7b9" ? 1 : m.is.includes(2) ? 2 : 1, roza = nov === 1 && c.a.calidad !== "7b9";
                const is = unicos([tercera(c.a), quinta(c.a), septima(c.a) ?? (c.t === "mayor" ? 11 : 9), nov]);
                return {
                    nombre: `${c.a.simbolo} desde ${di(c.a, tercera(c.a))}`, notas: is.map(i => N(i)), apunta: tercera(c.a), color: nov,
                    linea: `${lista(c, is)}, en ese orden.` + (roza ? ` ${di(c.a, nov)}, corta.` : ""),
                    porque: roza ? `En ${m.nombre} la 9ª es menor: queda medio tono encima de la raíz y roza. Pásala rápido y baja a ${di(c.a, 0)}.`
                        : c.a.calidad === "7b9" ? `La 9ª ya viene rebajada en el acorde. Tira hacia abajo, a ${di(c.sig, mod12(c.a.raiz + 0 - c.sig.raiz))}.`
                        : `Dejas la raíz al bajo y ganas la 9ª, ${di(c.a, nov)}. Está un tono por encima de la raíz: colorea y no choca.`
                };
            }
        },
        {
            id: "acorde-enlace", nombre: "Enlaza los acordes", que: "La última nota de un acorde empuja la primera del siguiente.",
            pasos: ["Toca solo los enlaces: última nota, primera nota.", "Rellena antes con el arpegio.", "Cambia de enlace en cada vuelta."],
            guia(c) {
                const is = acordeDe(c.a), e = c.cambia && enlace(c, [septima(c.a), tercera(c.a), quinta(c.a), 0].filter(i => i !== null && is.includes(i)));
                const comun = is.filter(i => acordeDe(c.sig).includes(mod12(c.a.raiz + i - c.sig.raiz)));
                return {
                    nombre: c.cambia ? `De ${c.a.simbolo} a ${c.sig.simbolo}` : `${c.a.simbolo}, sin cambio`, notas: is.map(i => N(i)), apunta: e ? e.i : tercera(c.a), va: e ? { i: e.v.i, b: e.v.b } : undefined,
                    linea: e ? `Termina en ${di(c.a, e.i)} y entra en ${di(e.v.b, e.v.i)}: ${camina(e.v)}.` : "No hay cambio: varía el ritmo, no las notas.",
                    porque: e ? `${di(c.a, e.i)} es ${suPapel(c.a, e.i)} y ${di(e.v.b, e.v.i)} es ${papel(e.v.b, e.v.i)} de ${c.sig.simbolo}. ${Math.abs(e.v.paso) === 1 ? "Medio tono es el paso que más se oye" : "Un tono es un paso corto"}: el cambio suena decidido.` + (comun.length ? ` También puedes sostener ${lista(c, comun)}, que ${comun.length > 1 ? "están" : "está"} en los dos.` : "")
                        : "El acorde vuelve a ser el mismo. Usa la 3ª y la 7ª como suelo y muévete alrededor."
                };
            }
        }
    ];

    /* --- Notas de fuera ------------------------------------------------------------- */
    const descanso = (c, texto) => ({ nombre: `Arpegio de ${c.a.simbolo}`, notas: acordeDe(c.a).map(i => N(i)), apunta: tercera(c.a), fuera: [], quieto: true, ...texto });
    const fueraDe = [
        {
            id: "fuera-rodeo", nombre: "Rodea la nota", que: "Una nota de arriba, una de fuera por abajo y caes en el centro.",
            pasos: ["Elige la nota de llegada y tócala sola.", "Añade la de abajo, a medio tono.", "Pon delante la de arriba: arriba, abajo, centro."],
            guia(c) {
                // Se rodea la nota que tenga una de fuera justo debajo.
                const suyas = acordeDe(c.a), meta = [tercera(c.a), 7, 6, 0].filter(i => suyas.includes(i)).find(i => !c.deCasa(i - 1) && !suyas.includes(mod12(i - 1))) ?? tercera(c.a);
                const m = modoDe(c), arriba = mod12([1, 2].map(k => meta + k).find(i => m.is.includes(mod12(i))) ?? meta + 2), baja = mod12(meta - 1), es = !c.deCasa(baja) && !suyas.includes(baja);
                const g = meta === 4 ? "♯2" : meta === 7 ? "♯4" : meta === 0 ? "7" : meta === 3 ? "2" : meta === 5 ? "3" : "4";
                return {
                    nombre: `Rodea ${di(c.a, meta)}`, notas: unicos([...suyas, arriba, baja]).sort((p, q) => p - q).map(i => i === baja ? N(i, g) : N(i)), apunta: meta, orden: [arriba, baja, meta],
                    fuera: es ? [fuera(baja, { i: meta, paso: 1 }, g)] : [],
                    linea: `${di(c.a, arriba)}, ${di(c.a, baja, g)}, ${di(c.a, meta)}.`,
                    porque: `${es ? `${di(c.a, baja, g)} no es de ${c.tono_es} ${NOMBRE_MODO[c.modo]} ni de ${c.a.simbolo}` : `${di(c.a, baja, g)} esta vez sí es de la tonalidad`}, pero está medio tono debajo de ${di(c.a, meta)}, ${suPapel(c.a, meta)}. Funciona porque va en el tiempo débil y resuelve enseguida: el oído recuerda la llegada, no el roce.`
                };
            }
        },
        {
            id: "fuera-paso", nombre: "Cromática de paso", que: "Metes una octava nota en la escala y las del acorde caen solas en los pulsos.",
            pasos: ["Baja la escala en corcheas desde la raíz.", "Comprueba: en cada pulso, nota del acorde.", "Empieza en otra nota del acorde y repite."],
            guia(c) {
                if (c.t === "dim") return descanso(c, { notas: [0, 2, 3, 5, 6, 8, 9, 11].map(i => N(i)), nombre: `${di(c.a, 0)} disminuido`, linea: "Tócala entera: ya tiene ocho notas.", porque: `La escala disminuida alterna nota del acorde y nota de paso. No hace falta añadirle ninguna.` });
                const seis = c.a.intervalos.includes(9), [base, p, g, va] = c.t === "dom" ? [modoDe(c).is, 11, "7", 10] : c.t === "mayor" || seis ? [modoDe(c).is, 8, "♯5", 7] : [modoDe(c).is, 11, "7", 10];
                if (base.includes(p) || base.length !== 7) return descanso(c, { notas: base.map(i => N(i)), nombre: modoDe(c).nombre, linea: "Aquí baja la escala sin añadir nada.", porque: `La nota que haría de paso, ${di(c.a, p, g)}, ya está en la escala.` });
                const es = !c.deCasa(p) && !acordeDe(c.a).includes(p);
                // Bajando desde la raíz, una nota sí y otra no: las que caen en los pulsos.
                const ocho = [0, ...[...base, p].filter(i => i).sort((x, y2) => y2 - x)], pulsos = [0, 2, 4, 6].map(k => ocho[k]);
                return {
                    nombre: `${modoDe(c).nombre} con ${di(c.a, p, g)}`, notas: [...base.map(i => N(i)), N(p, g)].sort((x, y2) => x.i - y2.i), apunta: tercera(c.a), baja: true,
                    fuera: es ? [fuera(p, { i: va, paso: -1 }, g)] : [],
                    linea: `Bajando, pon ${di(c.a, p, g)} entre ${di(c.a, mod12([1, 2].map(k => p + k).find(i => base.includes(mod12(i))) ?? p + 1))} y ${di(c.a, va)}.`,
                    porque: `Con siete notas, a la octava el pulso se descoloca. Con ocho cuadra: bajando desde ${di(c.a, 0)}, en los pulsos caen ${lista(c, pulsos)}, y ${di(c.a, p, g)}${es ? ", que es de fuera," : ""} queda en una corchea débil, de camino a ${di(c.a, va)}.`
                };
            }
        },
        {
            id: "fuera-tension", nombre: "Tensa el dominante", que: "La escala alterada: todo lo que chirría sobre el dominante y se arregla en el acorde siguiente.",
            pasos: ["Toca solo ♭9 y ♭13 y resuélvelas.", "Baja la escala entera en el último compás del dominante.", "Llega tarde: resuelve en el pulso 2."],
            guia(c) {
                if (!c.resuelve) {
                    const pr = c.acordes.findIndex((_, k) => contexto1(c, (c.k + k) % c.acordes.length).resuelve);
                    return descanso(c, pr < 0 ? { linea: "Descansa en el arpegio.", porque: "En esta progresión no hay un dominante que resuelva: tensar aquí no tendría a dónde ir. Prueba «Dominante de paso», que se inventa uno." }
                        : { linea: `Descansa. Guarda la tensión para ${c.acordes[(c.k + pr) % c.acordes.length].simbolo}.`, porque: `${c.a.simbolo} no es un dominante que resuelva: aquí la tensión no tendría a dónde ir. Y se nota más si antes hubo calma.` });
                }
                // Medio tono encima del siguiente ya es un sustituto: su escala es la lidia dominante.
                if (mod12(c.sig.raiz - c.a.raiz) === 11) {
                    const lid = [0, 2, 4, 6, 7, 9, 10], v = vecina(c, 6, true), libre = !c.deCasa(6) && !acordeDe(c.a).includes(6) && v;
                    return { nombre: `${di(c.a, 0)} lidio dominante`, notas: lid.map(i => N(i)), apunta: 4, color: 6, fuera: libre ? [fuera(6, { i: v.i, b: v.b, paso: v.paso })] : [],
                        linea: `Aprieta en ${di(c.a, 6)} y cae en ${c.sig.simbolo}.`,
                        porque: `${c.a.simbolo} está medio tono encima de ${c.sig.simbolo}: la tensión ya viene en el acorde. No hace falta alterarlo más. ${di(c.a, 6)} le quita el roce a la 4ª y deja que todo baje junto un traste.` };
                }
                const is = [0, 1, 3, 4, 6, 8, 10], g = { 1: "♭2", 3: "♯2", 6: "♯4", 8: "♭6" };
                const f = [1, 3, 6, 8].filter(i => !c.deCasa(i) && !acordeDe(c.a).includes(i)).map(i => { const v = vecina(c, i, true); return fuera(i, v && { i: v.i, b: v.b, paso: v.paso }, g[i]); });
                const [b9, b13] = [1, 8].map(i => [i, vecina(c, i, true)]);
                const lleva = [b9, b13].filter(([, v]) => v).map(([i, v]) => `${di(c.a, i, g[i])} a ${di(v.b, v.i)}`);
                return {
                    nombre: `${di(c.a, 0)} alterada`, notas: is.map(i => N(i, g[i])), apunta: 4, color: 8, fuera: f, orden: [8, 1, 4],
                    linea: lleva.length ? `Lleva ${y(lleva)}, en ${c.sig.simbolo}.` : `Resuelve en ${di(c.sig, tercera(c.sig))}.`,
                    porque: `Conserva ${di(c.a, 4)} y ${di(c.a, 10)}, que son las que hacen dominante a ${c.a.simbolo}, y altera todo lo demás. ${f.length ? `${y(f.map(q => di(c.a, q.i, q.g)))} no ${f.length > 1 ? "son" : "es"} de ${c.tono_es} ${NOMBRE_MODO[c.modo]}. ` : ""}Suena bien porque cada alteración queda a un paso de una nota de ${c.sig.simbolo}: cuanto más tensa, más descansa la llegada.`
                };
            }
        },
        {
            id: "fuera-dominante", nombre: "Dominante de paso", que: "En el último pulso tocas el dominante del acorde que viene, aunque la banda no lo toque.",
            pasos: ["Localiza la nota que está medio tono debajo de la raíz siguiente.", "Tócala en el último pulso de cada acorde.", "Añade la otra: rodea el cambio por los dos lados."],
            guia(c) {
                if (!c.cambia) return descanso(c, { linea: "No hay cambio: descansa.", porque: "El dominante de paso sirve para llegar a otro sitio. Aquí te quedas." });
                const r = c.sig.raiz, sens = mod12(r - 1 - c.a.raiz), b9 = mod12(r + 8 - c.a.raiz), suyas = acordeDe(c.a);
                const dom = BC.nombreNota(mod12(r + 7), /♭/.test(c.sig.simbolo) || c.bem) , nSens = enEs(letra(c.sig, 11, "7")), nB9 = enEs(letra(c.sig, 8, "♭6"));
                const libre = (i) => !c.deCasa(i) && !suyas.includes(i), hay5 = c.sig.intervalos.includes(7);
                // Los grados se nombran desde el acorde que viene, y se traducen al de ahora.
                const g = (i) => grado(c.a, i), L = (n) => n;
                const f = [[sens, 0, 1], [b9, 7, -1]].filter(([i, d]) => libre(i) && (d === 0 || hay5)).map(([i, d, p]) => ({ ...fuera(i, { i: d, b: c.sig, paso: p }, g(i)), l: i === sens ? letra(c.sig, 11, "7") : letra(c.sig, 8, "♭6") }));
                return {
                    nombre: `${dom}7 hacia ${c.sig.simbolo}`, notas: unicos([...suyas, sens, ...(hay5 ? [b9] : [])]).sort((p, q) => p - q).map(i => ({ ...N(i, g(i)), ...(i === sens ? { l: letra(c.sig, 11, "7") } : i === b9 ? { l: letra(c.sig, 8, "♭6") } : {}) })), apunta: tercera(c.a), fuera: f,
                    orden: [tercera(c.a), ...(hay5 ? [b9] : []), sens], alFinal: true,
                    linea: `En el último pulso toca ${L(nSens)} y entra en ${di(c.sig, 0)}.` + (hay5 ? ` También ${nB9}, que baja a ${di(c.sig, 7)}.` : ""),
                    porque: `${nSens} es la 3ª de ${dom}7, el dominante de ${c.sig.simbolo}. ` + (libre(sens) ? `No es de ${c.a.simbolo}${c.deCasa(sens) ? "" : ` ni de ${c.tono_es} ${NOMBRE_MODO[c.modo]}`}, y aun así funciona: ` : suyas.includes(sens) ? `Ya la tiene ${c.a.simbolo}, así que aquí el tirón viene de serie: ` : `Es de la tonalidad, pero no de ${c.a.simbolo}: `) + `queda medio tono debajo de ${di(c.sig, 0)} y tira hacia ella. Al llegar el cambio, lo raro se convierte en aviso.`
                };
            }
        },
        {
            id: "fuera-lado", nombre: "Medio tono al lado", que: "Subes tu pentatónica un traste, incomodas un momento y vuelves.",
            pasos: ["Toca una frase corta en su sitio.", "Repítela igual un traste más arriba.", "Vuelve al sitio en el pulso 1."],
            guia(c) {
                const base = c.t === "menor" || c.t === "medio" ? (c.t === "medio" ? [0, 3, 5, 6, 10] : c.a.intervalos.includes(9) ? [0, 3, 5, 7, 9] : PENTA_MENOR) : c.t === "dim" ? [0, 3, 6, 9] : c.t === "dom" && !c.a.intervalos.includes(5) ? [0, 2, 4, 7, 10] : c.t === "dom" ? [0, 2, 5, 7, 10] : PENTA_MAYOR;
                const lado = base.map(i => mod12(i + 1)), f = lado.filter(i => !c.deCasa(i) && !acordeDe(c.a).includes(i)).map(i => fuera(i, { i: mod12(i - 1), paso: -1 }));
                return {
                    nombre: `${di(c.a, 0)} y un traste arriba`, notas: base.map(i => N(i)), apunta: base[1], lado, fuera: f, alFinal: true,
                    linea: `Toca tu frase, súbela un traste y vuelve a ${di(c.a, base[1])}.`,
                    porque: `Un traste arriba, ${f.length === lado.length ? "todas las notas son" : `${f.length} de las ${lado.length} notas ${f.length === 1 ? "es" : "son"}`} de fuera. Se perdona porque la forma es la misma: el oído reconoce la frase y espera que vuelva. Si no vuelves a ${c.a.simbolo}, suena a error.`
                };
            }
        }
    ];

    /* --- Acompañar -------------------------------------------------------------------- */
    const acompanar = [
        {
            id: "comp-guias", nombre: "Dos notas bastan", que: "La 3ª y la 7ª en dos cuerdas. Dejas sitio a los demás y se oye toda la armonía.",
            pasos: ["Toca las dos notas largas, una vez por acorde.", "Fíjate en cuál se mueve y cuál se queda.", "Mételas entre los golpes del piano."], voces: "guias",
            guia(c) {
                const is = unicos(guiaDe(c.a));
                return { nombre: `${y(is.map(i => ORDINAL[grado(c.a, i)]))} de ${c.a.simbolo}`, notas: is.map(i => N(i)), apunta: is[0], voz: [is, is.slice().reverse()], linea: `${lista(c, is)}. Nada más.`,
                    porque: `El bajo ya toca ${di(c.a, 0)}. Con ${lista(c, is)} ya se sabe que es ${c.a.simbolo}. Cuantas menos notas, más sitio para quien improvisa.` };
            }
        },
        {
            id: "comp-triada", nombre: "Una tríada encima", que: "Tres notas fáciles que, sobre el bajo, suenan a acorde grande.",
            pasos: ["Toca la tríada sola y nómbrala.", "Tócala con el bajo y escucha cómo cambia.", "Busca la siguiente sin mover la mano."], voces: "triada",
            guia(c) {
                const T = { menor: c.a.intervalos.includes(9) ? [[3, 7, 9], 9, "°"] : c.a.intervalos.includes(10) ? [[3, 7, 10], 3, ""] : [[0, 3, 7], 0, "m"], medio: [[3, 6, 10], 3, "m"], dim: [[3, 6, 9], 3, "°"],
                    dom: c.a.intervalos.includes(5) ? [[10, 2, 5], 10, ""] : c.a.calidad === "7b9" ? [[4, 7, 10], 4, "°"] : [[4, 7, 10], 4, "°"], mayor: c.a.intervalos.includes(11) ? [[4, 7, 11], 4, "m"] : c.a.intervalos.includes(9) ? [[4, 7, 9], 9, "m"] : [[0, 4, 7], 0, ""] }[c.t];
                const [is, r, q] = T, n = letra(c.a, r) + q, igual = r === 0;
                return { nombre: igual ? `Tríada de ${n}` : `${n} sobre ${c.a.simbolo}`, notas: is.map(i => N(i)), apunta: tercera(c.a), voz: [is, [is[1], is[2], is[0]], [is[2], is[0], is[1]]],
                    linea: igual ? `${lista(c, is)}, en las cuerdas agudas.` : `Toca ${n}: ${lista(c, is)}.`,
                    porque: igual ? `${c.a.simbolo} ya es una tríada. Lo que cambia es la inversión: elige la que quede más cerca de la anterior.` : `Las tres notas de ${n} son ${y(is.map(i => ORDINAL[grado(c.a, i)]))} de ${c.a.simbolo}. El bajo pone la raíz y entre los dos sale el acorde completo.` };
            }
        },
        {
            id: "comp-cuartas", nombre: "Por cuartas", que: "Acordes de tres notas separadas por cuartas, sacadas del modo. Suenan abiertos, a jazz modal.",
            pasos: ["Aprende el dibujo del primer acorde.", "Súbelo y bájalo por el modo, un paso cada vez.", "Responde a tu propia frase con uno de estos."], voces: "cuartas",
            guia(c) {
                const m = modoDe(c), is = m.is, roz = rozan(c, is), g = guiaDe(c.a);
                const pilas = is.map((_, k) => [is[k], is[(k + 3) % is.length], is[(k + 6) % is.length]]).filter(p => p.some(i => g.includes(i)) && !p.some(i => roz.includes(i)));
                const cuarta = (p) => [0, 1].filter(k => mod12(p[k + 1] - p[k]) === 5).length;
                pilas.sort((p, q) => cuarta(q) - cuarta(p));
                const voz = pilas.length ? pilas.slice(0, 4) : [[septima(c.a) ?? 0, tercera(c.a), quinta(c.a)]], v = voz[0], nuevas = v.filter(i => !acordeDe(c.a).includes(i));
                return { nombre: `${m.nombre}, por cuartas`, notas: v.map(i => N(i)), apunta: tercera(c.a), voz, color: nuevas[0],
                    linea: `VOZ.`, porque: `PORQUE.`, texto: (p) => { const n = p.filter(i => !acordeDe(c.a).includes(i)); return {
                        linea: `${lista(c, p)}, de grave a agudo.`,
                        porque: `Sin terceras apiladas, no suena ni alegre ni triste: suena abierto.` + (n.length ? ` ${y(n.map(i => `${di(c.a, i)} (${ORDINAL[grado(c.a, i)]})`))} ${n.length > 1 ? "son color" : "es color"}; ${p.length - n.length > 1 ? "sostienen" : "sostiene"} el acorde ${lista(c, p.filter(i => !n.includes(i)))}.` : ` Aun así, las tres son de ${c.a.simbolo}: no puede chocar.`) }; } };
            }
        },
        {
            id: "comp-paso", nombre: "Llega por arriba", que: "Justo antes del cambio tocas el acorde siguiente un traste más arriba y resbalas.",
            pasos: ["Toca solo los cambios: un traste arriba y a su sitio.", "Pon el acorde de fuera en el último «y» del compás.", "Úsalo una vez por vuelta, no en todos."], voces: "paso",
            guia(c) {
                const g = (a) => unicos(guiaDe(a)), is = g(c.a), al = c.sig.raiz === 11 ? 0 : c.sig.raiz + 1, n = BC.nombreNota(al, true) + c.sig.simbolo.replace(/^[A-G][♭♯]?/, "");
                if (!c.cambia) return { nombre: c.a.simbolo, notas: is.map(i => N(i)), apunta: is[0], voz: [is, is.slice().reverse()], linea: "No hay cambio: deja sonar.", porque: "El acorde de paso anuncia una llegada. Aquí no hay a dónde llegar." };
                const paso = { raiz: al, simbolo: n, intervalos: c.sig.intervalos };
                const f = g(c.sig).map(i => ({ ...fuera(c.sig.raiz + i + 1 - c.a.raiz, { i, b: c.sig, paso: -1 }), l: letra(paso, i) }));
                const deFuera = f.filter(q => !c.deCasa(q.i) && !acordeDe(c.a).includes(q.i));
                return { nombre: `${c.a.simbolo}, y ${n} de paso`, notas: is.map(i => N(i)), apunta: is[0], voz: [is, is.slice().reverse()], fuera: deFuera, pasoAlSig: true, delPaso: f, alFinal: true,
                    linea: `Antes de ${c.sig.simbolo}, toca ${n} y baja un traste.`,
                    porque: `${deFuera.length ? `${n} trae ${y(deFuera.map(q => enEs(q.l)))}, de fuera de ${c.tono_es} ${NOMBRE_MODO[c.modo]}` : `Las dos notas que tocas de ${n} ya están en la tonalidad o en ${c.a.simbolo}, aunque ese acorde no`}. Funciona porque todas sus notas bajan a la vez medio tono y caen en ${c.sig.simbolo}: la mano hace el mismo dibujo y el oído oye un solo gesto.` };
            }
        }
    ];

    function contexto1(c, k) { return contexto(c.acordes, c.tono, { modo: c.modo, familia: c.blues ? "blues" : "" })[k]; }

    const SECCIONES = [
        { id: "penta", nombre: "Pentatónicas", color: "coral", items: penta },
        { id: "modos", nombre: "Modos", color: "cian", items: modos },
        { id: "acorde", nombre: "Notas del acorde", color: "verde", items: dentro },
        { id: "fuera", nombre: "Notas de fuera", color: "rojo", items: fueraDe },
        { id: "comp", nombre: "Acompañar", color: "azul", items: acompanar }
    ];
    const IDEAS = SECCIONES.flatMap(s => s.items.map(x => { x.seccion = s.id; return x; }));
    const idea = (id) => IDEAS.find(x => x.id === id) || IDEAS[0];

    /* Las guías de una idea para toda la progresión, con las notas ya resueltas:
     * { pc, i, g (grado), l (nombre), papel: apunta | color | fuera | acorde | escala }. */
    function guias(ideaId, acordes, tono, prog) {
        const it = idea(ideaId);
        return contexto(acordes, tono, prog).map(c => guiaResuelta(it, c));
    }
    function guiaResuelta(it, c) {
            const r = it.guia(c), suyas = acordeDe(c.a), f = r.fuera || [];
            const nota = (q) => {
                const g = q.g || grado(c.a, q.i), deFuera = f.some(x => x.i === q.i);
                return { pc: mod12(c.a.raiz + q.i), i: q.i, g, l: q.l || letra(c.a, q.i, g), papel: deFuera ? "fuera" : q.i === r.apunta ? "apunta" : q.i === r.color ? "color" : suyas.includes(q.i) ? "acorde" : "escala" };
            };
            const fueras = f.map(x => {
                const b = (x.va && x.va.b) || c.a;
                return { ...nota({ i: x.i, g: x.g, l: x.l }), va: x.va ? { pc: mod12(b.raiz + x.va.i), l: letra(b, x.va.i), g: grado(b, x.va.i), en: b === c.a ? null : b.simbolo, paso: x.va.paso } : null };
            });
            return { ...r, idea: it.id, voces: it.voces, acorde: c.a, sig: c.sig, k: c.k, cambia: c.cambia, notas: r.notas.map(nota), fuera: fueras, nota };
    }

    /* --- En el mástil -------------------------------------------------------------------
     * `bases`: el MIDI de cada cuerda al aire, de la más grave a la más aguda. */
    function notasEnMastil(guia, bases, desde, cuantos) {
        const sal = [], por = new Map(guia.notas.map(n => [n.pc, n]));
        bases.forEach((b, s) => { for (let f = desde; f < desde + cuantos; f++) { const n = por.get(mod12(b + f)); if (n) sal.push({ s, f, ...n }); } });
        return sal;
    }
    /* Las formas de acompañar: cada voz en su cuerda, cerca de la anterior. */
    function formas(guiasDe, bases, zona) {
        const n = bases.length, JUEGOS = { guias: [[n - 4, n - 3], [n - 3, n - 2]], paso: [[n - 4, n - 3], [n - 3, n - 2]], triada: [[n - 3, n - 2, n - 1], [n - 4, n - 3, n - 2]], cuartas: [[n - 4, n - 3, n - 2], [n - 3, n - 2, n - 1]] };
        const cuerdasDe = (voces) => { const j = JUEGOS[voces]; return j[0][0] < 0 ? j[1].map(s => Math.max(0, s)) : j[0]; };
        const prefer = zona === null || zona === undefined ? 4 : zona;
        const op = guiasDe.map(g => {
            const l = [], cs = cuerdasDe(g.voces);
            g.voz.forEach(v => {
                if (v.length > cs.length) return;
                const busca = (k, sal) => {
                    if (k === v.length) {
                        const fr = sal.map(q => q.f), a = Math.min(...fr), b = Math.max(...fr);
                        const m = sal.map(q => bases[q.s] + q.f);
                        if (b - a <= 4 && a >= 1 && m.every((x, j) => !j || x > m[j - 1])) l.push({ voz: v, pos: sal, centro: fr.reduce((p, q) => p + q, 0) / fr.length, ancho: b - a });
                        return;
                    }
                    for (let f = 1; f <= 14; f++) if (mod12(bases[cs[k]] + f) === mod12(g.acorde.raiz + v[k])) busca(k + 1, [...sal, { s: cs[k], f, i: v[k] }]);
                };
                busca(0, []);
            });
            return l;
        });
        // El camino con menos movimiento, empezando cerca de la zona elegida.
        const mueve = (p, q) => p.pos.reduce((t, x, j) => t + Math.abs(x.f - (q.pos[j] || x).f), 0) + 0.3 * Math.abs(q.centro - (prefer + 2));
        let filas = op[0].map(o => ({ o, c: Math.abs(o.centro - (prefer + 2)) + o.ancho * 0.2, ant: null }));
        const pasos = [filas];
        for (let k = 1; k < op.length; k++) {
            filas = op[k].map(o => { let m = null; pasos[k - 1].forEach(p => { const c = p.c + mueve(p.o, o) + o.ancho * 0.2; if (!m || c < m.c) m = { o, c, ant: p }; }); return m || { o, c: 0, ant: null }; });
            pasos.push(filas);
        }
        let fin = pasos[pasos.length - 1].slice().sort((a, b) => a.c - b.c)[0];
        const sal = []; while (fin) { sal.unshift(fin.o); fin = fin.ant; }
        return sal;
    }
    /* Todo junto, para pintar: por acorde, sus notas en cuerdas y trastes. En las
     * ideas de acompañar, `paso` son las del acorde de fuera que lleva al siguiente. */
    function vistas(ideaId, acordes, tono, prog, bases, desde, cuantos) {
        return enElMastil(guias(ideaId, acordes, tono, prog), bases, desde, cuantos);
    }
    function enElMastil(gs, bases, desde, cuantos) {
        if (!gs[0].voces) return gs.map(g => ({ ...g, puntos: notasEnMastil(g, bases, desde, cuantos), sombra: g.lado ? notasEnMastil({ notas: g.lado.map(i => g.nota({ i })) }, bases, desde, cuantos) : [] }));
        const fs = formas(gs, bases, desde);
        return gs.map((g, k) => {
            const f = fs[k], sig = fs[(k + 1) % fs.length], extra = g.texto ? g.texto(f.voz) : null;
            const notas = f.voz.map(i => g.nota({ i }));
            return { ...g, ...(extra || {}), notas, puntos: f.pos.map((p, j) => ({ ...p, ...notas[j] })), forma: true,
                sombra: g.pasoAlSig ? sig.pos.map(p => ({ s: p.s, f: p.f + 1, ...g.nota({ i: mod12(bases[p.s] + p.f + 1 - g.acorde.raiz) }), l: g.delPaso.find(q => mod12(g.acorde.raiz + q.i) === mod12(bases[p.s] + p.f + 1)).l, papel: "fuera" })) : [] };
        });
    }

    /* --- La hoja: un diagrama por compás --------------------------------------------------
     * Un acorde que dura varios compases se parte, y cada compás trae un recurso
     * distinto de la misma familia (hasta cuatro). Primero va el elegido; los que
     * preparan el cambio (SALIDAS) van siempre en el último compás. */
    const SALIDAS = ["acorde-enlace", "fuera-tension", "fuera-dominante", "comp-paso"];
    const PAREJAS = {
        "penta-tono": ["penta-acorde", "penta-color", "penta-azul"], "penta-acorde": ["penta-color", "penta-azul", "penta-tono"],
        "penta-color": ["penta-acorde", "penta-azul", "penta-tono"], "penta-azul": ["penta-acorde", "penta-color", "penta-tono"],
        "modo-acorde": ["modo-color", "modo-luz", "modo-celula"], "modo-color": ["modo-celula", "modo-luz", "modo-acorde"],
        "modo-luz": ["modo-acorde", "modo-celula", "modo-color"], "modo-celula": ["modo-color", "modo-acorde", "modo-luz"],
        "acorde-arpegio": ["acorde-novena", "acorde-guias", "acorde-enlace"], "acorde-guias": ["acorde-novena", "acorde-arpegio", "acorde-enlace"],
        "acorde-novena": ["acorde-guias", "acorde-arpegio", "acorde-enlace"], "acorde-enlace": ["acorde-novena", "acorde-guias", "acorde-arpegio"],
        "fuera-rodeo": ["fuera-paso", "fuera-lado", "fuera-dominante"], "fuera-paso": ["fuera-rodeo", "fuera-lado", "fuera-dominante"],
        "fuera-tension": ["fuera-rodeo", "fuera-paso", "fuera-lado"], "fuera-dominante": ["fuera-rodeo", "fuera-paso", "fuera-lado"], "fuera-lado": ["fuera-rodeo", "fuera-paso", "fuera-dominante"],
        // El acorde de paso cae en dos notas: solo sale si el siguiente empieza por ellas.
        "comp-guias": ["comp-triada", "comp-cuartas", "comp-paso"], "comp-triada": ["comp-guias", "comp-cuartas"],
        "comp-cuartas": ["comp-triada", "comp-guias"], "comp-paso": ["comp-guias", "comp-triada", "comp-cuartas"]
    };
    const DE_RESERVA = ["acorde-novena", "modo-acorde", "acorde-guias", "acorde-arpegio"];
    const partesDe = (pulsos) => pulsos > 4 ? Math.min(4, Math.round(pulsos / 4)) : 1;

    function reparto(ideaId, primera, ultima, n) {
        if (n === 1) return [ideaId];
        const elegidas = [], vistasYa = [];
        let sale;   // el que prepara el cambio
        const prueba = (id) => {
            if (elegidas.length === n || elegidas.includes(id)) return;
            const salida = SALIDAS.includes(id);
            if (salida && !ultima.cambia && id !== ideaId) return;
            const g = guiaResuelta(idea(id), salida ? ultima : primera);
            if (g.quieto && id !== ideaId) return;
            // Dos recursos con las mismas notas y la misma llegada serían el mismo diagrama.
            const firma = g.notas.map(q => q.pc).sort((p, q) => p - q).join() + "|" + g.apunta + (g.lado ? "|lado" : "") + (g.pasoAlSig ? "|paso" : "");
            if (vistasYa.includes(firma)) return;
            vistasYa.push(firma); elegidas.push(id);
            if (salida && !g.quieto && ultima.cambia) sale = id;
        };
        [ideaId, ...PAREJAS[ideaId], ...(idea(ideaId).voces ? [] : DE_RESERVA)].forEach(prueba);
        const van = elegidas.filter(id => id !== sale);
        const sal = Array.from({ length: n - (sale ? 1 : 0) }, (_, k) => van[k % van.length]);
        return sale ? [...sal, sale] : sal;
    }
    /* Como `vistas`, pero por compases. Cada vista lleva `idea` (su recurso), `de`
     * (qué acorde de la progresión es), `parte` y `partes`; `acorde` dura su trozo. */
    function hoja(ideaId, acordes, tono, prog, bases, desde, cuantos) {
        const trozos = acordes.flatMap((a, de) => {
            const partes = partesDe(a.pulsos), dura = a.pulsos / partes;
            return Array.from({ length: partes }, (_, parte) => ({ a: { ...a, pulsos: dura, desde: a.desde + parte * dura }, de, parte, partes }));
        });
        const cs = contexto(trozos.map(t => t.a), tono, prog);
        const gs = trozos.flatMap((t, k) => t.parte ? [] : reparto(ideaId, cs[k], cs[k + t.partes - 1], t.partes).map((id, p) => guiaResuelta(idea(id), cs[k + p])));
        return enElMastil(gs, bases, desde, cuantos).map((v, k) => ({ ...v, de: trozos[k].de, parte: trozos[k].parte, partes: trozos[k].partes }));
    }

    /* Un ejemplo para oír la idea sobre un acorde: el acorde en el piano y, encima,
     * la guitarra. Lo de fuera va en tiempo débil y resuelve. En pulsos, a 80. */
    function frase(v, bases) {
        const a = v.acorde, ev = [], toca = (t, midis, dur, fuerza, dir) => ev.push({ t, inst: "guitarra", midis: [].concat(midis), dur, fuerza, dir: dir || "d" });
        const cerca = (pc, ref) => { let m = ref - 6 + mod12(pc - ref + 6); return m; };
        const piano = (b, t, dur) => { const r = 48 + b.raiz % 12, is = acordeDe(b).filter(i => i).slice(0, 3); ev.push({ t, inst: "bajo", midis: [36 + b.raiz % 12], dur, fuerza: 0.6 }); ev.push({ t, inst: "piano", midis: is.map(i => (r + i < 52 ? r + i + 12 : r + i)), dur, fuerza: 0.42 }); };
        piano(a, 0, 4);
        if (v.forma) {
            const m = (ps) => ps.map(p => bases[p.s] + p.f);
            toca(0, m(v.puntos), 1.4, 0.7); toca(2, m(v.puntos), 1.2, 0.6);
            if (v.sombra.length) { toca(3.5, m(v.sombra), 0.45, 0.62); piano(v.sig, 4, 3); toca(4, m(v.sombra).map(x => x - 1), 2.6, 0.7); }
            return ev;
        }
        // La línea: por el orden de la idea, si lo tiene; si no, subiendo desde la raíz.
        const pcs = v.notas.map(n => n.pc), alto = 60 + mod12(a.raiz - 60) + (mod12(a.raiz - 60) > 7 ? -12 : 0);
        const linea = [];
        if (v.orden) {
            let ref = alto + 5;
            const sube = acordeDe(a).map(i => alto + i).slice(0, 4), cola = v.orden.map(i => (ref = cerca(mod12(a.raiz + i), ref)));
            [...sube, ...cola].forEach(m => linea.push(m));
        } else if (v.baja) {
            const e = pcs.map(pc => alto + mod12(pc - a.raiz)).sort((p, q) => q - p);
            linea.push(alto + 12, ...e.slice(0, 7));
        } else {
            const e = pcs.map(pc => alto + mod12(pc - a.raiz)).sort((p, q) => p - q);
            linea.push(...e, ...(e.length < 7 ? [alto + 12] : []));
            if (v.lado) { linea.length = 0; const c = e.slice(0, 3); linea.push(...c, ...c.map(m => m + 1)); }
        }
        const l = linea.slice(0, 8), t0 = Math.max(0, 4 - l.length * 0.5);
        l.forEach((m, k) => toca(t0 + k * 0.5, m, 0.47, k % 2 ? 0.55 : 0.68));
        // Y la llegada: a la nota de este acorde o a la del siguiente.
        const f = v.fuera.find(x => x.va), ultimo = l[l.length - 1], alSig = v.cambia && (v.alFinal ? !v.lado : false) || (f && f.va.en) || v.va;
        let meta = alSig ? (f && f.va.en && !v.va ? f.va.pc : v.va ? mod12(v.va.b.raiz + v.va.i) : v.sig.raiz) : mod12(a.raiz + v.apunta);
        // Llega desde la última: por el camino corto.
        if (v.fuera.length) { const u = v.fuera.find(x => x.pc === mod12(ultimo) && x.va); if (u) meta = u.va.pc; }
        piano(alSig ? v.sig : a, 4, 3); toca(4, cerca(meta, ultimo), 2.6, 0.72);
        return ev;
    }

    global.BandaIdeas = { SECCIONES, IDEAS, idea, guias, vistas, hoja, frase, grado, letra, enEs };
})(window);
