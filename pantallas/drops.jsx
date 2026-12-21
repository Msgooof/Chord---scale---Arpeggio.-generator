        /* =====================================================================
         * 0.14 · LOS DROPS
         *
         * Pedido de Carlos: un modo para ver los drops de los acordes a lo largo
         * del mástil, en todos los juegos de cuerdas a la vez. Sección propia
         * del Taller (con los diagramas), con su mesa y su pedalera.
         *
         * La teoría, en corto. Un acorde de cuatro notas en posición CERRADA
         * cabe en una octava (Do Mi Sol Si). «Drop 2» baja una octava la
         * segunda voz empezando por arriba (Sol Do Mi Si); «drop 3», la tercera
         * (Mi Do Sol Si); «drop 2 y 4», la segunda y la cuarta (Do Sol Mi Si).
         * Cada una de las cuatro inversiones cerradas da su drop, y se nombra
         * por la nota que queda en el bajo. En la guitarra cada drop vive en
         * sus juegos de cuerdas de siempre: el drop 2 en cuatro cuerdas
         * seguidas, el drop 3 saltándose una bajo el bajo, el drop 2 y 4
         * saltándose una en medio.
         *
         * Las voces se colocan en las cuerdas de la más grave a la más aguda y
         * solo se aceptan las formas que caben en la mano (4 trastes).
         * ===================================================================== */

        const DROPS_CLAVE = "kharo.drops.v1";
        const CALIDADES_DROP = [
            { id: "maj7", sufijo: "maj7", nombre: "séptima mayor", iv: [0, 4, 7, 11] },
            { id: "7", sufijo: "7", nombre: "séptima de dominante", iv: [0, 4, 7, 10] },
            { id: "m7", sufijo: "m7", nombre: "menor séptima", iv: [0, 3, 7, 10] },
            { id: "m7b5", sufijo: "m7♭5", nombre: "semidisminuido", iv: [0, 3, 6, 10] },
            { id: "dim7", sufijo: "°7", nombre: "disminuido", iv: [0, 3, 6, 9], g: ["1", "b3", "b5", "bb7"] },
            { id: "mmaj7", sufijo: "m(maj7)", nombre: "menor con séptima mayor", iv: [0, 3, 7, 11] },
            { id: "6", sufijo: "6", nombre: "sexta", iv: [0, 4, 7, 9] },
            { id: "m6", sufijo: "m6", nombre: "menor sexta", iv: [0, 3, 7, 9] },
            { id: "7sus4", sufijo: "7sus4", nombre: "séptima suspendida", iv: [0, 5, 7, 10] },
            { id: "maj7s5", sufijo: "maj7♯5", nombre: "séptima mayor aumentada", iv: [0, 4, 8, 11], g: ["1", "3", "#5", "7"] }
        ];
        // `bajan`: qué voces (contando desde arriba, 1 = la más aguda) bajan una octava.
        // `saltos`: la distancia en cuerdas entre voces vecinas (1 = cuerdas seguidas).
        const TIPOS_DROP = [
            { id: "cerrado", nombre: "Cerrado", bajan: [], saltos: [1, 1, 1] },
            { id: "drop2", nombre: "Drop 2", bajan: [2], saltos: [1, 1, 1] },
            { id: "drop3", nombre: "Drop 3", bajan: [3], saltos: [2, 1, 1] },
            { id: "drop24", nombre: "Drop 2 y 4", bajan: [2, 4], saltos: [1, 2, 1] }
        ];
        const INVERSIONES = ["Fundamental", "1.ª inversión", "2.ª inversión", "3.ª inversión"];
        const INVERSIONES_CORTO = ["Fund.", "1.ª inv.", "2.ª inv.", "3.ª inv."];
        // Un color plano por juego de cuerdas (y por inversión, en «Por juego»).
        const COLORES_DROP = ["#4C7DFF", "#E2508A", "#E8B820", "#1FB5C9", "#8B6CEF", "#F0882E"];
        const NOTAS_DROP = ["C", "C♯", "D", "E♭", "E", "F", "F♯", "G", "A♭", "A", "B♭", "B"];

        // 0.18: la vista por defecto es el Mapa; `prog` = una progresión de la banda ("" = un solo acorde).
        const DROPS_POR_DEFECTO = { raiz: 0, calidad: "maj7", drop: "drop2", inversion: "todas", juego: "todos", vista: "juntos", etiqueta: "grado", hasta: 15, prog: "", lista: [], activo: 0 };
        const MAX_VARIOS = 6;
        // Lo que cambia de un mástil a otro en «Varios» (el resto —etiquetas, hasta qué traste— es común).
        const CAMPOS_VARIOS = ["raiz", "calidad", "drop", "inversion", "juego"];
        const PROGS_DROPS = ["", "ii-v-i", "ii-v-i-menor", "turnaround", "blues-jazz", "bossa", "balada-jazz"];
        // La calidad de la banda → la de Drops (los drops tienen cuatro voces: sin novenas).
        const CALIDAD_DROP_DE_BANDA = { maj7: "maj7", maj9: "maj7", "": "maj7", "7": "7", "9": "7", "7b9": "7", "7sus4": "7sus4", m7: "m7", m9: "m7", m: "m7",
                                         m7b5: "m7b5", dim7: "dim7", m6: "m6", "6": "6", "69": "6", sus4: "7sus4", "5": "maj7" };
        const cargarDrops = () => {
            let g = null;
            try { g = JSON.parse(localStorage.getItem(DROPS_CLAVE) || "null"); } catch (e) { g = null; }
            const c = { ...DROPS_POR_DEFECTO, ...(g && typeof g === "object" ? g : {}) };
            if (!CALIDADES_DROP.some(x => x.id === c.calidad)) c.calidad = "maj7";
            if (!TIPOS_DROP.some(x => x.id === c.drop)) c.drop = "drop2";
            c.raiz = ((Math.round(Number(c.raiz)) % 12) + 12) % 12 || 0;
            c.hasta = Math.min(24, Math.max(12, Math.round(Number(c.hasta) || 15)));
            if (!["mapa", "juntos", "por-juego", "varios"].includes(c.vista)) c.vista = "juntos";
            // 0.18 · Varios: cada mástil con su acorde y sus condiciones; `activo` = el que edita la pedalera.
            c.lista = Array.isArray(c.lista) ? c.lista.filter(x => x && typeof x === "object").slice(0, MAX_VARIOS).map(x => ({
                raiz: ((Math.round(Number(x.raiz)) % 12) + 12) % 12 || 0,
                calidad: CALIDADES_DROP.some(q => q.id === x.calidad) ? x.calidad : "maj7",
                drop: TIPOS_DROP.some(q => q.id === x.drop) ? x.drop : "drop2",
                inversion: ["todas", "0", "1", "2", "3"].includes(String(x.inversion)) ? String(x.inversion) : "todas",
                juego: x.juego === undefined ? "todos" : String(x.juego)
            })) : [];
            if (c.vista === "varios" && !c.lista.length) c.lista = [{ raiz: c.raiz, calidad: c.calidad, drop: c.drop, inversion: String(c.inversion), juego: String(c.juego) }];
            c.activo = Math.max(0, Math.min(c.lista.length - 1, Math.round(Number(c.activo) || 0)));
            if (!PROGS_DROPS.includes(c.prog)) c.prog = "";
            if (!["grado", "nota"].includes(c.etiqueta)) c.etiqueta = "grado";
            return c;
        };

        /* Las cuatro voces de un drop, de grave a agudo, en semitonos sobre
         * la fundamental. `tono` dice qué nota del acorde es cada voz (0–3). */
        function vocesDelDrop(iv, drop) {
            const tipo = TIPOS_DROP.find(t => t.id === drop);
            return [0, 1, 2, 3].map(k => {
                // Cerrado: la inversión k empieza por la nota k del acorde.
                const cerrado = [0, 1, 2, 3].map(j => {
                    const tono = (k + j) % 4;
                    return { semi: iv[tono] + (k + j >= 4 ? 12 : 0), tono };
                });
                const voces = cerrado.map((v, i) => (tipo.bajan.includes(4 - i) ? { ...v, semi: v.semi - 12 } : v));
                return voces.sort((a, b) => a.semi - b.semi);
            });
        }

        /* Todas las formas del drop en el mástil: por cada juego de cuerdas
         * que le toca y cada traste donde cabe. */
        function formasDelDrop({ raiz, calidad, drop, hasta, bases }) {
            const cal = CALIDADES_DROP.find(x => x.id === calidad);
            const tipo = TIPOS_DROP.find(t => t.id === drop);
            const nCuerdas = bases.length;
            const juegos = [];
            for (let s0 = 0; s0 < nCuerdas; s0++) {
                const cuerdas = [s0];
                tipo.saltos.forEach(d => cuerdas.push(cuerdas[cuerdas.length - 1] + d));
                if (cuerdas[3] < nCuerdas) juegos.push(cuerdas);
            }
            const formas = [];
            const vistas = new Set();
            vocesDelDrop(cal.iv, drop).forEach(voces => {
                const bajo = voces[0];
                const inversion = bajo.tono;
                juegos.forEach((cuerdas, ji) => {
                    const pcBajo = (raiz + bajo.semi + 120) % 12;
                    for (let f0 = 0; f0 <= hasta; f0++) {
                        if ((bases[cuerdas[0]] + f0) % 12 !== pcBajo) continue;
                        const midiBajo = bases[cuerdas[0]] + f0;
                        const pos = voces.map((v, i) => {
                            const midi = midiBajo + (v.semi - bajo.semi);
                            return { s: cuerdas[i], f: midi - bases[cuerdas[i]], midi, tono: v.tono, grado: gradoDrop(cal, v.tono) };
                        });
                        if (pos.some(p => p.f < 0 || p.f > hasta)) continue;
                        const pisadas = pos.filter(p => p.f > 0).map(p => p.f);
                        if (pisadas.length && Math.max(...pisadas) - Math.min(...pisadas) > 4) continue;
                        const clave = pos.map(p => `${p.s}:${p.f}`).join(",");
                        if (vistas.has(clave)) continue;
                        vistas.add(clave);
                        const desde = pisadas.length ? Math.min(...pisadas) : 0;
                        formas.push({
                            id: clave, pos, inversion, juego: ji, cuerdas,
                            desde, hastaT: pisadas.length ? Math.max(...pisadas) : 0
                        });
                    }
                });
            });
            formas.sort((a, b) => a.desde - b.desde || a.juego - b.juego);
            return { formas, juegos, cal, tipo };
        }
        // El grado de la nota `tono` del acorde (el ♭♭7 del disminuido no es una sexta).
        const gradoDrop = (cal, tono) => (cal.g ? cal.g[tono] : INTERVAL_DEGREES[cal.iv[tono] % 12]);
        const nombreJuego = (cuerdas, n) => cuerdas.map(s => n - s).join("·");

        /* El diagrama pequeño de una forma, para la tira de abajo. */
        function escenaDeForma(forma, { afinacion, etiquetaDe, numStrings }) {
            const pisadas = forma.pos.filter(p => p.f > 0).map(p => p.f);
            const inicio = pisadas.length ? (Math.max(...pisadas) <= 4 ? 1 : Math.min(...pisadas)) : 1;
            const numFrets = Math.max(4, (pisadas.length ? Math.max(...pisadas) : 1) - inicio + 1);
            return {
                v: 1,
                titulo: "",
                numStrings, numFrets, startingFret: inicio,
                afinacion,
                numerosTraste: "left",
                alAire: Array.from({ length: numStrings }, (_, s) => {
                    const p = forma.pos.find(x => x.s === s);
                    if (!p) return { s, marca: "muted" };
                    if (p.f === 0) return { s, nota: etiquetaDe(p) };
                    return { s, marca: "none" };
                }),
                envolventes: null,
                mapa: null,
                recorrido: null,
                acorde: { cejillas: [], notas: forma.pos.filter(p => p.f > 0).map(p => ({ s: p.s, f: p.f - inicio + 1, ...etiquetaDe(p) })) }
            };
        }

        function Drops({ instrumento, afinacion, bases, onAviso }) {
            const [c0, setCrudo] = useState(cargarDrops);
            /* 0.18 · Varios: varios mástiles «Juntos», uno debajo de otro, cada
             * uno con su acorde, su drop y sus filtros. La pedalera es la misma:
             * lee y escribe el mástil activo (el resaltado). Por eso aquí `c` es
             * la configuración común con la del activo encima, y `setC` manda
             * los campos de CAMPOS_VARIOS a ese mástil. */
            const esVarios = c0.vista === "varios" && c0.lista.length > 0;
            const c = esVarios ? { ...c0, ...c0.lista[c0.activo], prog: "" } : c0;
            const setC = (cambio) => setCrudo(prev => {
                let sig = typeof cambio === "function" ? cambio(prev) : { ...prev, ...cambio };
                if (typeof cambio === "object") {
                    // Al entrar en Varios por primera vez, el primer mástil es el de ahora.
                    if (cambio.vista === "varios" && !prev.lista.length) sig.lista = [CAMPOS_VARIOS.reduce((o, k) => ({ ...o, [k]: prev[k] }), {})];
                    if (prev.vista === "varios" && prev.lista.length && !("vista" in cambio)) {
                        const propio = {}, comun = {};
                        Object.keys(cambio).forEach(k => { (CAMPOS_VARIOS.includes(k) ? propio : comun)[k] = cambio[k]; });
                        sig = { ...prev, ...comun, lista: prev.lista.map((x, i) => (i === prev.activo ? { ...x, ...propio } : x)) };
                    }
                }
                try { localStorage.setItem(DROPS_CLAVE, JSON.stringify(sig)); } catch (e) {}
                return sig;
            });
            const [elegida, setElegida] = useState(null);     // id de la forma resaltada
            const [hoja, setHoja] = useState(false);
            const [menuCalidad, setMenuCalidad] = useState(null);   // clic derecho en «Calidad»
            const est = useDiagramStyle();
            const numStrings = bases.length;
            const maxTraste = Math.min(MAX_FRET, (MASTILES[instrumento] || MASTILES.guitar6).trastes);
            const hasta = Math.min(c.hasta, maxTraste);
            /* 0.18: con una progresión (las de la banda), el acorde es el que
             * toca en ella; `c.raiz` pasa a ser el tono. */
            const [progK, setProgK] = useState(0);
            const acordesProg = React.useMemo(() => (c.prog ? BC.resolver(BC.progresion(c.prog), c.raiz) : null), [c.prog, c.raiz]);
            const kProg = acordesProg ? Math.min(progK, acordesProg.length - 1) : 0;
            const actual = acordesProg
                ? { raiz: acordesProg[kProg].raiz, calidad: CALIDAD_DROP_DE_BANDA[acordesProg[kProg].calidad] || "maj7" }
                : { raiz: c.raiz, calidad: c.calidad };
            const { formas: todas, juegos, cal, tipo } = formasDelDrop({ raiz: actual.raiz, calidad: actual.calidad, drop: c.drop, hasta, bases });
            const formas = todas.filter(f => (c.inversion === "todas" || f.inversion === Number(c.inversion)) && (c.juego === "todos" || f.juego === Number(c.juego)));
            const sel = formas.find(f => f.id === elegida) || null;
            useEffect(() => { if (elegida && !formas.some(f => f.id === elegida)) setElegida(null); });
            const nombreAcorde = NOTAS_DROP[actual.raiz] + cal.sufijo;

            const etiquetaDe = (p) => ({ etiqueta: c.etiqueta === "grado" ? p.grado : NOTAS_DROP[pcDe(p.midi)], grado: p.grado });
            const tocar = (forma) => {
                synthInstance.init();
                forma.pos.forEach((p, i) => synthInstance.playNote(p.midi, 1.6, i * 0.06, 0.7));
            };
            const elegir = (forma) => { setElegida(forma ? forma.id : null); if (forma) tocar(forma); };
            // Clic en una nota del mástil: la forma que la tiene (y, si son varias, la siguiente cada vez).
            const alTocarNota = (s, f) => {
                const tienen = formas.filter(x => x.pos.some(p => p.s === s && p.f === f));
                if (!tienen.length) return;
                const i = tienen.findIndex(x => x.id === elegida);
                elegir(tienen[(i + 1) % tienen.length]);
            };

            // La escena de un mástil con un grupo de formas.
            const escenaDe = (lista, colorDe, selX = sel) => {
                const notas = new Map(), aire = new Map();
                lista.forEach(forma => forma.pos.forEach(p => {
                    const k = `${p.s}:${p.f}`;
                    const enSel = selX && selX.id === forma.id;
                    const previa = (p.f === 0 ? aire : notas).get(k);
                    const opacidad = !selX || enSel ? 1 : 0.28;
                    if (!previa || opacidad > previa.opacidad) (p.f === 0 ? aire : notas).set(k, { s: p.s, f: p.f, ...etiquetaDe(p), opacidad });
                }));
                return {
                    v: 1,
                    titulo: "",
                    numStrings, numFrets: hasta, startingFret: 1,
                    afinacion,
                    numerosTraste: "left",
                    orientacion: "horizontal",
                    alAire: Array.from({ length: numStrings }, (_, s) => {
                        const a = aire.get(`${s}:0`);
                        return a ? { s, nota: { etiqueta: a.etiqueta, grado: a.grado, opacidad: a.opacidad } } : { s, marca: "none" };
                    }),
                    envolventes: lista.map(forma => ({
                        color: colorDe(forma),
                        opacidad: selX ? (selX.id === forma.id ? 0.42 : 0.05) : 0.13,
                        zonas: [forma.pos.filter(p => p.f > 0).map(p => ({ s: p.s, f: p.f }))].filter(z => z.length)
                    })),
                    mapa: { tipo: "drops", notas: [...notas.values()] },
                    recorrido: null,
                    acorde: null
                };
            };
            const interaccion = {
                propsNota: (dot) => ({ onClick: () => alTocarNota(dot.s, dot.f), style: { cursor: "pointer" } }),
                propsAlAire: (a) => (a.nota ? { onClick: () => alTocarNota(a.s, 0), style: { cursor: "pointer" } } : {})
            };

            // Exportar el mástil (o el primero, en «Por juego») como SVG o PNG.
            const mesaRef = useRef(null);
            // Cada mástil cabe entero en su hueco: el CSS necesita su proporción.
            useLayoutEffect(() => {
                if (!mesaRef.current) return;
                mesaRef.current.querySelectorAll(".k15-neck").forEach(caja => {
                    const svg = caja.querySelector("svg");
                    if (!svg || !svg.viewBox || !svg.viewBox.baseVal || !svg.viewBox.baseVal.height) return;
                    const r = (svg.viewBox.baseVal.width / svg.viewBox.baseVal.height).toFixed(3);
                    if (caja.style.getPropertyValue("--k15-ratio") !== r) caja.style.setProperty("--k15-ratio", r);
                });
            });
            const exportar = async (formato) => {
                const svg = mesaRef.current && mesaRef.current.querySelector(".k15-neck svg, .k18-neck svg");
                if (!svg) return;
                const clon = svg.cloneNode(true);
                clon.querySelectorAll("[data-no-exportar], [data-transient]").forEach(n => n.remove());
                const vb = svg.viewBox.baseVal;
                clon.setAttribute("width", vb.width); clon.setAttribute("height", vb.height);
                clon.setAttribute("xmlns", "http://www.w3.org/2000/svg");
                try { await incrustarFuente(clon, est.fontFamily); } catch (e) {}
                const datos = new XMLSerializer().serializeToString(clon);
                const nombre = `${nombreAcorde}_${tipo.nombre.replace(/\s+/g, "-")}`.replace(/[^\w♯♭°()-]/g, "") + "_kharo";
                const blob = new Blob([datos], { type: "image/svg+xml;charset=utf-8" });
                const url = URL.createObjectURL(blob);
                if (formato === "svg") {
                    const a = document.createElement("a"); a.download = nombre + ".svg"; a.href = url; a.click();
                    setTimeout(() => URL.revokeObjectURL(url), 1000);
                    onAviso && onAviso("SVG descargado");
                    return;
                }
                const img = new Image();
                img.onload = () => {
                    const lienzo = document.createElement("canvas");
                    lienzo.width = vb.width * 3; lienzo.height = vb.height * 3;
                    lienzo.getContext("2d").drawImage(img, 0, 0, lienzo.width, lienzo.height);
                    URL.revokeObjectURL(url);
                    const a = document.createElement("a"); a.download = nombre + ".png"; a.href = lienzo.toDataURL("image/png"); a.click();
                    onAviso && onAviso("PNG descargado");
                };
                img.src = url;
            };

            /* --- 0.18 · EL MAPA ---------------------------------------------------
             * El panorama sin saturar: el mástil enseña SOLO la forma elegida
             * (y, al pasar el ratón, la que señalas, tenue). Debajo, una franja
             * por juego de cuerdas de cada drop; cada forma es una pastilla en
             * los trastes que ocupa, del color de su inversión. El eje es el
             * del mástil: la geometría es la misma que usa DiagramaKharo en
             * horizontal (x = y del dibujo vertical − H_CORTE). */
            const [selMapa, setSelMapa] = useState({});      // por acorde: la forma elegida
            const [hoverMapa, setHoverMapa] = useState(null); // la clave de la pastilla señalada
            const esMapa = c.vista === "mapa";
            const claveDe = (k) => (acordesProg ? `${c.prog}|${c.raiz}|${k}` : `|${actual.raiz}|${actual.calidad}`);
            const mapa = esMapa ? TIPOS_DROP.map(t => {
                const r = formasDelDrop({ raiz: actual.raiz, calidad: actual.calidad, drop: t.id, hasta, bases });
                return { tipo: t, juegos: r.juegos.map((cuerdas, ji) => ({ cuerdas, ji, formas: r.formas.filter(f => f.juego === ji).map(f => ({ ...f, drop: t.id, clave: t.id + "|" + f.id })) })) };
            }) : [];
            const todasMapa = mapa.flatMap(g => g.juegos.flatMap(j => j.formas));
            const pasaFiltro = (f) => c.inversion === "todas" || f.inversion === Number(c.inversion);
            const movDrop = (a, b) => a.pos.reduce((s, p, i) => s + Math.abs(b.pos[i].midi - p.midi), 0);
            const centroDrop = (f) => f.pos.reduce((s, p) => s + p.f, 0) / f.pos.length;
            // La elegida en el acorde anterior de la progresión: la referencia de «más cerca».
            const anterior = acordesProg ? selMapa[claveDe((kProg - 1 + acordesProg.length) % acordesProg.length)] : null;
            let cercana = null;
            if (anterior) {
                let mejor = Infinity;
                todasMapa.forEach(f => { const x = movDrop(anterior, f) + 0.2 * Math.abs(centroDrop(anterior) - centroDrop(f)); if (x < mejor) { mejor = x; cercana = f; } });
            }
            const porDefecto = todasMapa.filter(f => f.drop === c.drop && pasaFiltro(f)).sort((a, b) => Math.abs(centroDrop(a) - 6) - Math.abs(centroDrop(b) - 6))[0] || null;
            const guardada = selMapa[claveDe(kProg)];
            const selM = esMapa ? ((guardada && todasMapa.find(f => f.clave === guardada.clave)) || cercana || porDefecto) : null;
            const hovM = hoverMapa ? todasMapa.find(f => f.clave === hoverMapa) || null : null;
            const elegirMapa = (f) => {
                setSelMapa(prev => ({ ...prev, [claveDe(kProg)]: f }));
                if (f.drop !== c.drop) setC({ drop: f.drop, juego: "todos" });
                tocar(f);
            };
            // Al cambiar de acorde, lo que se ve también queda elegido: así el siguiente sabe de dónde viene.
            useEffect(() => {
                if (esMapa && selM && !guardada) setSelMapa(prev => (prev[claveDe(kProg)] ? prev : { ...prev, [claveDe(kProg)]: selM }));
            });
            const escenaMapa = (forma, previa) => {
                const notas = [], aire = new Map();
                const poner = (fm, opacidad) => fm.pos.forEach(p => {
                    if (p.f === 0) aire.set(p.s, { ...etiquetaDe(p), opacidad });
                    else notas.push({ s: p.s, f: p.f, ...etiquetaDe(p), opacidad });
                });
                if (previa && (!forma || previa.clave !== forma.clave)) poner(previa, 0.35);
                if (forma) poner(forma, 1);
                return {
                    v: 1, titulo: "", numStrings, numFrets: hasta, startingFret: 1, afinacion,
                    numerosTraste: "left", orientacion: "horizontal",
                    alAire: Array.from({ length: numStrings }, (_, s) => (aire.has(s) ? { s, nota: aire.get(s) } : { s, marca: "none" })),
                    envolventes: forma ? [{ color: COLORES_DROP[forma.inversion], opacidad: 0.18, zonas: [forma.pos.filter(p => p.f > 0).map(p => ({ s: p.s, f: p.f }))].filter(z => z.length) }] : null,
                    mapa: { tipo: "drops", notas }, recorrido: null, acorde: null
                };
            };
            const geoMapa = esMapa ? computeDiagramGeometry({ numStrings, numFrets: hasta, startingFret: 1, dotRadius: est.dotRadius }) : null;
            const anchoMapa = geoMapa ? geoMapa.height - H_CORTE : 0;
            const xMapa = (f) => (f === 0 ? geoMapa.paddingTop - 20 : (geoMapa.fretYPositions[f - 1] + geoMapa.fretYPositions[f]) / 2) - H_CORTE;
            // Reparte las pastillas en carriles para que nunca se monten.
            const empaquetar = (formas) => {
                const fin = [];
                const puestos = formas.map(f => {
                    const fs = f.pos.map(p => p.f);
                    return { f, x1: xMapa(Math.min(...fs)) - 10, x2: xMapa(Math.max(...fs)) + 10 };
                }).sort((a, b) => a.x1 - b.x1).map(q => {
                    let k = fin.findIndex(x => x + 6 < q.x1);
                    if (k < 0) { k = fin.length; fin.push(0); }
                    fin[k] = q.x2;
                    return { ...q, carril: k };
                });
                return { puestos, carriles: Math.max(1, fin.length) };
            };
            const CARRIL = 13, PASTILLA = 8;

            // --- Varios ---
            const cartas = esVarios ? c0.lista.map((x, i) => {
                const r = formasDelDrop({ raiz: x.raiz, calidad: x.calidad, drop: x.drop, hasta, bases });
                const fs = r.formas.filter(f => (x.inversion === "todas" || f.inversion === Number(x.inversion)) && (x.juego === "todos" || f.juego === Number(x.juego)));
                return { ...x, i, cal: r.cal, tipo: r.tipo, juegos: r.juegos, formas: fs };
            }) : [];
            const activar = (i) => { if (i === c0.activo) return; setElegida(null); setCrudo(prev => { const sig = { ...prev, activo: i }; try { localStorage.setItem(DROPS_CLAVE, JSON.stringify(sig)); } catch (e) {} return sig; }); };
            const anadirMastil = () => setCrudo(prev => {
                if (prev.lista.length >= MAX_VARIOS) return prev;
                // El nuevo copia el activo, una cuarta más arriba: listo para cambiarle lo que quieras.
                const base = prev.lista[prev.activo];
                const lista = [...prev.lista, { ...base, raiz: (base.raiz + 5) % 12 }];
                const sig = { ...prev, lista, activo: lista.length - 1 };
                try { localStorage.setItem(DROPS_CLAVE, JSON.stringify(sig)); } catch (e) {}
                return sig;
            });
            const quitarMastil = (i) => setCrudo(prev => {
                if (prev.lista.length <= 1) return prev;
                const lista = prev.lista.filter((_, k) => k !== i);
                const activo = Math.min(lista.length - 1, prev.activo > i ? prev.activo - 1 : prev.activo === i ? Math.max(0, i - 1) : prev.activo);
                const sig = { ...prev, lista, activo };
                try { localStorage.setItem(DROPS_CLAVE, JSON.stringify(sig)); } catch (e) {}
                return sig;
            });
            useEffect(() => { if (esVarios) setElegida(null); }, [c0.activo]);

            const juegosConFormas = juegos.map((cuerdas, ji) => ({ cuerdas, ji, formas: formas.filter(f => f.juego === ji) })).filter(j => j.formas.length);
            const ordenCalidades = CALIDADES_DROP.map(x => x.id);
            const opcionesInv = ["todas", "0", "1", "2", "3"];
            const opcionesJuego = ["todos", ...juegos.map((_, i) => String(i))];

            const pedalera = (
                <aside class={`k6-inspector k11-pedalera k14-pedalera${hoja ? " k14-pedalera--abierta" : ""}`} aria-label="Pedalera de los drops">
                    <div class="k6-inspector__cabeza k14-pedalera__cabeza">
                        <div>
                            <h2 class="k6-inspector__titulo">Pedalera</h2>
                            <p class="k8-pedalera-titulo__sub">Drops</p>
                        </div>
                        <BotonIcono icono="cerrar" etiqueta="Cerrar la pedalera" onClick={() => setHoja(false)} className="k14-solo-movil" />
                    </div>
                    <div class="k6-inspector__cuerpo">
                        <div class="k6-pedalera">
                            <div class="k6-rack">
                                {!esVarios && <Pedal id="drops-prog" nombre="Progresión" ancho>
                                    <Pantalla etiqueta="Progresión de la banda" rotuloAlPasar valor={c.prog ? BC.progresion(c.prog).nombre.toUpperCase() : "UN ACORDE"}
                                              titulo={c.prog ? `${BC.progresion(c.prog).nombre}: elige un acorde; la forma más cercana sale marcada` : "Sin progresión: un acorde suelto"}
                                              onAnterior={() => { setC({ prog: ciclar(PROGS_DROPS, c.prog, -1) }); setProgK(0); }}
                                              onSiguiente={() => { setC({ prog: ciclar(PROGS_DROPS, c.prog, 1) }); setProgK(0); }} />
                                </Pedal>}
                                <Pedal id="drops-acorde" nombre="Acorde" ancho>
                                    <div class="k9-tocar">
                                        <PerillaTonica etiqueta={acordesProg ? "Tono" : "Fundamental"} valor={c.raiz} nombres={NOTAS_DROP} onCambio={(n) => setC({ raiz: n })} />
                                        {acordesProg ? (
                                            <Pantalla etiqueta={`Acorde ${kProg + 1} de ${acordesProg.length}`} rotuloAlPasar valor={nombreAcorde} titulo={`${nombreAcorde}: ${acordesProg[kProg].grado}`}
                                                      onAnterior={() => setProgK((kProg - 1 + acordesProg.length) % acordesProg.length)}
                                                      onSiguiente={() => setProgK((kProg + 1) % acordesProg.length)} />
                                        ) : (
                                            <Pantalla etiqueta={`Calidad · ${cal.nombre}`} rotuloAlPasar valor={nombreAcorde} titulo={`${nombreAcorde}: ${cal.nombre}`}
                                                      onAnterior={() => setC({ calidad: ciclar(ordenCalidades, c.calidad, -1) })}
                                                      onSiguiente={() => setC({ calidad: ciclar(ordenCalidades, c.calidad, 1) })}
                                                      onMenu={(r) => setMenuCalidad({ x: r.left, y: r.bottom + 4 })} />
                                        )}
                                    </div>
                                </Pedal>
                                <Pedal id="drops-drop" nombre="Drop" ancho>
                                    <SelectorRotativo etiqueta="Tipo de voicing" sinRotulo valor={c.drop} onCambio={(id) => setC({ drop: id, juego: "todos" })}
                                                      opciones={TIPOS_DROP.map(t => ({ id: t.id, label: t.id === "cerrado" ? "Cerr." : t.id === "drop24" ? "2·4" : t.nombre.replace("Drop ", "D"), ayuda: t.nombre }))} />
                                    <Pantalla etiqueta="Voicing" rotuloAlPasar valor={tipo.nombre.toUpperCase()}
                                              titulo={{ cerrado: "Las cuatro notas dentro de una octava", drop2: "La segunda voz desde arriba, una octava abajo", drop3: "La tercera voz desde arriba, una octava abajo", drop24: "La segunda y la cuarta, una octava abajo" }[c.drop]} />
                                </Pedal>
                                <Pedal id="drops-cuerdas" nombre="Filtro">
                                    <Pantalla etiqueta="Inversión" rotuloAlPasar valor={c.inversion === "todas" ? "TODAS" : INVERSIONES_CORTO[Number(c.inversion)].toUpperCase()}
                                              titulo={c.inversion === "todas" ? "Todas las inversiones" : `${INVERSIONES[Number(c.inversion)]}: ${gradoDrop(cal, Number(c.inversion))} en el bajo`}
                                              onAnterior={() => setC({ inversion: ciclar(opcionesInv, String(c.inversion), -1) })}
                                              onSiguiente={() => setC({ inversion: ciclar(opcionesInv, String(c.inversion), 1) })} />
                                    <Pantalla etiqueta="Juego de cuerdas" rotuloAlPasar valor={c.juego === "todos" || !juegos[Number(c.juego)] ? "TODOS" : `CUERDAS ${nombreJuego(juegos[Number(c.juego)], numStrings)}`}
                                              onAnterior={() => setC({ juego: ciclar(opcionesJuego, String(c.juego), -1) })}
                                              onSiguiente={() => setC({ juego: ciclar(opcionesJuego, String(c.juego), 1) })} />
                                </Pedal>
                                <Pedal id="drops-vista" nombre="Vista" ancho>
                                    <Conmutador etiqueta="Cómo se reparten los juegos" valor={c.vista} onCambio={(id) => setC({ vista: id })}
                                                opciones={[{ id: "juntos", label: "Juntos", ayuda: "Un solo mástil con todos los juegos" }, { id: "varios", label: "Varios", ayuda: "Varios drops, uno debajo de otro, cada uno con su tono y sus condiciones" }, { id: "por-juego", label: "Juegos", ayuda: "Un mástil por juego de cuerdas" }, { id: "mapa", label: "Mapa", ayuda: "Todas las formas en un mapa; el mástil enseña solo la elegida" }]} />
                                    <Conmutador etiqueta="Qué se escribe en cada nota" valor={c.etiqueta} onCambio={(id) => setC({ etiqueta: id })}
                                                opciones={[{ id: "grado", label: "Grados" }, { id: "nota", label: "Notas" }]} />
                                    <Perilla etiqueta="Hasta el traste" valor={hasta} min={12} max={maxTraste} paso={1} onCambio={(x) => setC({ hasta: x })} />
                                </Pedal>
                                <Pedal id="drops-salida" nombre="Salida" ancho ampli>
                                    <div class="k14-fila">
                                        <BotonPedal icono="reproducir" rotulo="Oír" ayuda="Tocar la forma elegida" desactivado={!(esMapa ? selM : sel)} onClick={() => { const x = esMapa ? selM : sel; if (x) tocar(x); }} />
                                        <BotonPedal icono="exportar" rotulo="SVG" ayuda="Descargar el mástil en SVG" onClick={() => exportar("svg")} />
                                        <BotonPedal icono="exportar" rotulo="PNG" ayuda="Descargar el mástil en PNG" onClick={() => exportar("png")} />
                                    </div>
                                </Pedal>
                            </div>
                        </div>
                    </div>
                </aside>
            );

            return (
                <div class="k14 k14--pedalera k15">
                    <section class="k14-mesa k15-mesa" ref={mesaRef} aria-label={`${nombreAcorde} · ${tipo.nombre}`}>
                        <TituloModo flota nombre="Drops" />
                        <div class="k14-mesa__botones">
                            <button type="button" class="k14-mesa__boton k14-solo-movil" onClick={() => setHoja(true)} aria-label="Abrir la pedalera">
                                <Icono nombre="panel" tam={18} />
                            </button>
                        </div>
                        <header class="k15-cabeza">
                            <h2 class="k15-titulo">{nombreAcorde} <span>· {esMapa ? (selM ? TIPOS_DROP.find(t => t.id === selM.drop).nombre : "Drops") : tipo.nombre}</span></h2>
                            {acordesProg && (
                                <div class="k18-acordes" role="tablist" aria-label={BC.progresion(c.prog).nombre}>
                                    {acordesProg.map((a, k) => (
                                        <button key={k} type="button" role="tab" aria-selected={k === kProg} class={`k18-acordes__op${k === kProg ? " k18-acordes__op--on" : ""}`}
                                                onClick={() => { setProgK(k); setHoverMapa(null); }}>
                                            {NOTAS_DROP[a.raiz]}{(CALIDADES_DROP.find(q => q.id === (CALIDAD_DROP_DE_BANDA[a.calidad] || "maj7")) || {}).sufijo}<small>{a.grado}</small>
                                        </button>
                                    ))}
                                </div>
                            )}
                            {esVarios ? (
                                <p class="k15-sub">
                                    {sel
                                        ? `${INVERSIONES[sel.inversion]} · cuerdas ${nombreJuego(sel.cuerdas, numStrings)} · ${sel.desde ? `trastes ${sel.desde}–${sel.hastaT}` : "al aire"} · ${sel.pos.map(p => NOTAS_DROP[pcDe(p.midi)]).join(" ")}`
                                        : `${c0.lista.length} ${c0.lista.length === 1 ? "mástil" : "mástiles"} · la pedalera cambia el resaltado · toca otro para editarlo`}
                                </p>
                            ) : esMapa ? (
                                <p class="k15-sub">
                                    {selM
                                        ? `${INVERSIONES[selM.inversion]} · cuerdas ${nombreJuego(selM.cuerdas, numStrings)} · ${selM.desde ? `trastes ${selM.desde}–${selM.hastaT}` : "al aire"} · ${selM.pos.map(p => NOTAS_DROP[pcDe(p.midi)]).join(" ")}${anterior ? ` · ${movDrop(anterior, selM)} semitonos desde el acorde anterior` : ""}`
                                        : "Con esta afinación no hay formas que quepan en la mano."}
                                </p>
                            ) : (
                            <p class="k15-sub">
                                {sel
                                    ? `${INVERSIONES[sel.inversion]} · cuerdas ${nombreJuego(sel.cuerdas, numStrings)} · ${sel.desde ? `trastes ${sel.desde}–${sel.hastaT}` : "al aire"} · ${sel.pos.map(p => NOTAS_DROP[pcDe(p.midi)]).join(" ")}`
                                    : `${formas.length} formas en ${juegosConFormas.length} ${juegosConFormas.length === 1 ? "juego" : "juegos"} de cuerdas · toca una nota para elegir su forma`}
                            </p>
                            )}
                            {(esMapa || esVarios) && (
                                <div class="k15-leyenda" aria-label="Colores de las inversiones">
                                    {INVERSIONES_CORTO.map((t, i) => <span key={i}><i style={{ background: COLORES_DROP[i] }} />{t} · {gradoDrop(cal, i)} en el bajo</span>)}
                                    {anterior && <span><i class="k18-punto" />la más cercana a la anterior</span>}
                                </div>
                            )}
                            {c.vista === "juntos" && juegosConFormas.length > 1 && (
                                <div class="k15-leyenda" aria-label="Colores de los juegos de cuerdas">
                                    {juegosConFormas.map(j => <span key={j.ji}><i style={{ background: COLORES_DROP[j.ji % COLORES_DROP.length] }} />Cuerdas {nombreJuego(j.cuerdas, numStrings)}</span>)}
                                </div>
                            )}
                            {c.vista === "por-juego" && (
                                <div class="k15-leyenda" aria-label="Colores de las inversiones">
                                    {INVERSIONES_CORTO.map((t, i) => <span key={i}><i style={{ background: COLORES_DROP[i] }} />{t} ({gradoDrop(cal, i)})</span>)}
                                </div>
                            )}
                        </header>
                        {esMapa ? (
                            <div class="k18-mapa" onMouseLeave={() => setHoverMapa(null)}>
                                <div class="k18-mapa__fila">
                                    <span class="k18-mapa__rot" />
                                    <div class="k18-neck"><DiagramaKharo escena={escenaMapa(selM, hovM)} /></div>
                                </div>
                                {mapa.map(g => (
                                    <div key={g.tipo.id} class={`k18-mapa__grupo${g.tipo.id === c.drop ? " k18-mapa__grupo--on" : ""}`}>
                                        {g.juegos.some(j => j.formas.length) ? g.juegos.map((j, ji) => {
                                            const { puestos, carriles } = empaquetar(j.formas);
                                            const alto = carriles * CARRIL + 4;
                                            return (
                                                <div key={j.ji} class="k18-mapa__fila">
                                                    <span class="k18-mapa__rot">{ji === 0 && <b>{g.tipo.nombre}</b>}cuerdas {nombreJuego(j.cuerdas, numStrings)}</span>
                                                    <svg class="k18-mapa__svg" viewBox={`0 0 ${anchoMapa} ${alto}`} role="group" aria-label={`${g.tipo.nombre}, cuerdas ${nombreJuego(j.cuerdas, numStrings)}: ${j.formas.length} formas`}>
                                                        <rect class="k18-mapa__franja" x={xMapa(0) - 12} y="0" width={xMapa(hasta) - xMapa(0) + 24} height={alto} rx="5" />
                                                        {puestos.map(({ f, x1, x2, carril }) => {
                                                            const y = 2 + carril * CARRIL + (CARRIL - PASTILLA) / 2;
                                                            const on = selM && selM.clave === f.clave;
                                                            return (
                                                                <g key={f.clave} class={`k18-pastilla${on ? " k18-pastilla--on" : ""}`} role="button" tabIndex={0}
                                                                   aria-label={`${INVERSIONES[f.inversion]}, trastes ${f.desde}–${f.hastaT}`}
                                                                   onMouseEnter={() => setHoverMapa(f.clave)} onFocus={() => setHoverMapa(f.clave)}
                                                                   onClick={() => elegirMapa(f)} onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); elegirMapa(f); } }}>
                                                                    <title>{`${g.tipo.nombre} · ${INVERSIONES[f.inversion]} · trastes ${f.desde}–${f.hastaT}`}</title>
                                                                    <rect x={x1} y={y - 3} width={x2 - x1} height={PASTILLA + 6} fill="transparent" />
                                                                    <rect x={x1} y={y} width={x2 - x1} height={PASTILLA} rx={PASTILLA / 2} fill={COLORES_DROP[f.inversion]}
                                                                          opacity={!pasaFiltro(f) ? 0.18 : selM && !on ? 0.6 : 1} class="k18-pastilla__cuerpo" />
                                                                    {cercana && cercana.clave === f.clave && <circle cx={x1 - 7} cy={y + PASTILLA / 2} r="4" class="k18-punto-svg" />}
                                                                </g>
                                                            );
                                                        })}
                                                    </svg>
                                                </div>
                                            );
                                        }) : (
                                            <div class="k18-mapa__fila">
                                                <span class="k18-mapa__rot"><b>{g.tipo.nombre}</b></span>
                                                <p class="k18-mapa__nada">No cabe en la mano con esta afinación.</p>
                                            </div>
                                        )}
                                    </div>
                                ))}
                            </div>
                        ) : esVarios ? (
                            <div class="k18-varios">
                                {cartas.map(x => {
                                    const on = x.i === c0.activo;
                                    const filtro = [x.inversion === "todas" ? "" : INVERSIONES_CORTO[Number(x.inversion)], x.juego === "todos" || !x.juegos[Number(x.juego)] ? "" : `cuerdas ${nombreJuego(x.juegos[Number(x.juego)], numStrings)}`].filter(Boolean).join(" · ");
                                    return (
                                        <section key={x.i} class={`k18-carta${on ? " k18-carta--on" : ""}`} aria-label={`${NOTAS_DROP[x.raiz]}${x.cal.sufijo} · ${x.tipo.nombre}`}
                                                 onClick={() => activar(x.i)}>
                                            <header class="k18-carta__cab">
                                                <span class="k18-carta__num">{x.i + 1}</span>
                                                <b>{NOTAS_DROP[x.raiz]}{x.cal.sufijo}</b>
                                                <span>{x.tipo.nombre}{filtro ? ` · ${filtro}` : ""} · {x.formas.length} formas</span>
                                                {on && <span class="k18-carta__edita">La pedalera edita este</span>}
                                                <span class="k18-hueco" />
                                                {c0.lista.length > 1 && (
                                                    <button type="button" class="k18-carta__quitar" aria-label={`Quitar el mástil ${x.i + 1}`} title="Quitar este mástil"
                                                            onClick={(e) => { e.stopPropagation(); quitarMastil(x.i); }}>
                                                        <Icono nombre="cerrar" tam={14} />
                                                    </button>
                                                )}
                                            </header>
                                            {x.formas.length ? (
                                                <div class="k15-neck k18-carta__neck">
                                                    <DiagramaKharo escena={escenaDe(x.formas, (f) => COLORES_DROP[f.inversion], on ? sel : null)} interaccion={on ? interaccion : undefined} />
                                                </div>
                                            ) : <p class="k15-vacio">No hay formas de {x.tipo.nombre.toLowerCase()} que quepan en la mano con este filtro.</p>}
                                        </section>
                                    );
                                })}
                                {c0.lista.length < MAX_VARIOS && (
                                    <button type="button" class="k18-mas" onClick={anadirMastil} aria-label="Añadir otro drop" title="Añadir otro drop (copia el resaltado, una cuarta más arriba)">
                                        <Icono nombre="sumar" tam={22} />
                                    </button>
                                )}
                            </div>
                        ) : !formas.length ? (
                            <p class="k15-vacio">Con esta afinación no hay formas de {tipo.nombre.toLowerCase()} que quepan en la mano. Prueba otro juego de cuerdas u otro drop.</p>
                        ) : c.vista === "juntos" ? (
                            <div class="k15-neck k15-neck--uno">
                                <DiagramaKharo escena={escenaDe(formas, (f) => COLORES_DROP[f.juego % COLORES_DROP.length])} interaccion={interaccion} />
                            </div>
                        ) : (
                            <div class="k15-pila">
                                {juegosConFormas.map(j => (
                                    <div key={j.ji} class="k15-neck">
                                        <span class="k15-neck__rot">Cuerdas {nombreJuego(j.cuerdas, numStrings)}</span>
                                        <DiagramaKharo escena={escenaDe(j.formas, (f) => COLORES_DROP[f.inversion])} interaccion={interaccion} />
                                    </div>
                                ))}
                            </div>
                        )}
                        {/* La tira: cada forma en pequeño, de la más grave a la más aguda. */}
                        {!esMapa && !esVarios && <div class="k15-tira" role="listbox" aria-label="Formas">
                            {formas.map(f => (
                                <button key={f.id} type="button" role="option" aria-selected={sel && sel.id === f.id}
                                        class={`k15-ficha${sel && sel.id === f.id ? " k15-ficha--on" : ""}`}
                                        style={{ "--k15-color": COLORES_DROP[(c.vista === "juntos" ? f.juego : f.inversion) % COLORES_DROP.length] }}
                                        title={`${INVERSIONES[f.inversion]} · cuerdas ${nombreJuego(f.cuerdas, numStrings)}`}
                                        onClick={() => (sel && sel.id === f.id ? setElegida(null) : elegir(f))}>
                                    <DiagramaKharo escena={escenaDeForma(f, { afinacion, etiquetaDe, numStrings })} />
                                    <span>{INVERSIONES_CORTO[f.inversion]} · {nombreJuego(f.cuerdas, numStrings)}</span>
                                </button>
                            ))}
                        </div>}
                    </section>
                    {pedalera}
                    {hoja && <div class="k14-velo k14-solo-movil" onClick={() => setHoja(false)} aria-hidden="true" />}
                    {menuCalidad && (
                        <MenuContextualAccesible
                            x={menuCalidad.x}
                            y={menuCalidad.y}
                            titulo="Tipo de acorde"
                            onCerrar={() => setMenuCalidad(null)}
                            opciones={CALIDADES_DROP.map(q => ({
                                key: q.id,
                                label: `${q.id === c.calidad ? "● " : ""}${NOTAS_DROP[c.raiz]}${q.sufijo} · ${q.nombre}`,
                                hacer: () => setC({ calidad: q.id }),
                                estilo: q.id === c.calidad ? { fontWeight: 700 } : undefined
                            }))}
                        />
                    )}
                </div>
            );
        }
