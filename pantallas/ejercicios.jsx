        /* =====================================================================
         * 0.18 · LA BIBLIOTECA DE EJERCICIOS (pulida en la 0.20)
         *
         * Pedido de Carlos: ejercicios de todo tipo para mejorar con la
         * guitarra, acompañados por la banda, en una biblioteca de ejercicios
         * ya hechos (y, más adelante, un creador).
         *
         * Los ejercicios son DATOS (ejercicios-core.js, window.EjerciciosKharo):
         * qué toca la banda, en qué tonos y qué enseña el mástil. Aquí solo se
         * tocan y se dibujan. La banda es un MotorBanda propio
         * (window.__kharoEjercicio): no toca la configuración de la sección
         * Banda, y al darle ▶ a un ejercicio la Banda se calla.
         *
         *   useReproductor        el estado de un ejercicio abierto
         *   BibliotecaEjercicios  la partitura (0.24): la tira de objetivos,
         *                         la lista y la hoja del ejercicio abierto
         *   PaginaBanda           la hoja de un ejercicio con la banda
         *   PaginaOido            la hoja de un dictado (el motor es
         *                         oido-core.js; las recetas, oido-ejercicios.js)
         *
         * El progreso (veces y mejor tempo) se guarda en `kharo.ejercicios.v1`.
         * ===================================================================== */

        const EJ = window.EjerciciosKharo;
        const PROGRESO_CLAVE = "kharo.ejercicios.v1";
        const NIVELES_EJ = ["", "Básico", "Medio", "Avanzado"];
        function cargarProgresoEj() {
            try { const p = JSON.parse(localStorage.getItem(PROGRESO_CLAVE) || "{}"); return p && typeof p === "object" ? p : {}; } catch (e) { return {}; }
        }
        function guardarProgresoEj(p) { try { localStorage.setItem(PROGRESO_CLAVE, JSON.stringify(p)); } catch (e) {} }
        const familiaEj = (id) => EJ.FAMILIAS.find(f => f.id === id) || EJ.FAMILIAS[0];
        const NOTAS_EJ = ["C", "C♯", "D", "E♭", "E", "F", "F♯", "G", "A♭", "A", "B♭", "B"];
        const ESCALONES_AYUDA = ["Todo", "Sin grados", "Solo el bajo", "Nada"];

        function useReproductor(ej, { bases, maxTraste, banda, alTerminar }) {
            const motor = window.__kharoEjercicio || (window.__kharoEjercicio = new MotorBanda());
            useEffect(() => { if (window.KharoPulso) window.KharoPulso.registrar("ejercicio", motor); }, [motor]);
            const [tono, setTono] = useState(ej.banda.tono || 0);
            const [semilla, setSemilla] = useState(() => 1 + (Date.now() % 9973));
            const [tempo, setTempo] = useState(ej.banda.tempo);
            const [subir, setSubir] = useState(false);
            const [ayuda, setAyuda] = useState(ej.ayuda === "apaga" ? "apaga" : "siempre");
            const [sonando, setSonando] = useState(false);
            const [cargando, setCargando] = useState(false);
            const [pos, setPos] = useState(null);

            const plan = React.useMemo(() => EJ.plan(ej, { tono, semilla }), [ej.id, tono, semilla]);
            const vistas = React.useMemo(() => EJ.vistas(ej, plan, bases, maxTraste), [plan, bases.join(","), maxTraste]);
            const datos = React.useMemo(() => {
                const est = BC.estilo(ej.banda.estilo);
                const form = BC.FORMACIONES.find(f => f.id === (ej.banda.formacion || "banda")) || BC.FORMACIONES[0];
                const figuras = { ...est.figuras, ...(form.figuras || {}) };
                const suenan = form.suenan || BC.INSTRUMENTOS;
                const arreglo = BC.arreglar(plan.acordes, est.id, { figuras, suenan, intensidad: 0.6, swing: est.swing });
                return { prog: plan.prog, est, form, acordes: plan.acordes, arreglo, figuras, suenan, swing: est.swing, clave: `${ej.id}|${tono}|${semilla}` };
            }, [plan]);
            useEffect(() => { motor.poner(datos); }, [datos]);
            useEffect(() => { motor.setTempo(tempo); }, [tempo]);

            // Dónde va la banda (como en la sección Banda: se mira en cada cuadro).
            useEffect(() => {
                if (!sonando) { setPos(null); return; }
                let id, ultima = "";
                const mirar = () => {
                    const a = motor.ahora();
                    const clave = a ? `${a.cuenta}|${Math.floor((a.pulso + 1e-6) * 4)}|${a.vuelta}|${a.acorde}` : "";
                    if (clave !== ultima) { ultima = clave; setPos(a); }
                    id = requestAnimationFrame(mirar);
                };
                id = requestAnimationFrame(mirar);
                return () => cancelAnimationFrame(id);
            }, [sonando]);

            // Cuántas veces se ha tocado la progresión entera desde el ▶.
            const porVuelta = plan.acordes.length / plan.n;
            const vueltasProg = pos && pos.acorde >= 0 ? pos.vuelta * porVuelta + Math.floor(pos.acorde / plan.n) : 0;
            const record = useRef({ vueltas: 0, tempo: ej.banda.tempo });
            useEffect(() => {
                if (!sonando) return;
                if (vueltasProg > record.current.vueltas) {
                    record.current.vueltas = vueltasProg;
                    record.current.tempo = Math.max(record.current.tempo, tempo);
                    // «Subir el tempo»: paso BPM cada vez que se completa la progresión.
                    if (subir && ej.tempoMeta) setTempo(t => Math.min(ej.tempoMeta.hasta, t + ej.tempoMeta.paso));
                }
            }, [vueltasProg, sonando]);

            const arrancar = async () => {
                if (banda && banda.sonando) banda.parar();
                record.current = { vueltas: 0, tempo };
                motor.cuenta = true;
                motor.setMezcla(0.8, {});
                motor.setTempo(tempo);
                motor.poner(datos);
                setSonando(true);
                if (!motor.listo) setCargando(true);
                await motor.arrancar();
                setCargando(false);
            };
            const parar = () => {
                motor.parar();
                setSonando(false);
                setCargando(false);
                if (record.current.vueltas >= 1 && alTerminar) alTerminar(record.current.tempo);
                record.current = { vueltas: 0, tempo };
            };
            const vivo = useRef(parar);
            vivo.current = parar;
            useEffect(() => () => vivo.current(), []);

            // Lo que hay que ver ahora.
            const i = pos && pos.acorde >= 0 ? pos.acorde : null;
            const nivel = ayuda === "apaga" ? Math.min(3, Math.floor(vueltasProg / 2)) : 0;
            return { motor, tono, setTono, semilla, nuevaTanda: () => setSemilla(s => s + 101), tempo, setTempo, subir, setSubir, ayuda, setAyuda,
                     sonando, cargando, pos, plan, vistas, datos, i, nivel, vueltasProg, arrancar, parar,
                     alternar: () => (sonando ? parar() : arrancar()) };
        }

        /* --- 0.24 · Las secciones de la tira ------------------------------------------
         * Un icono y un color por objetivo (partitura aprobada el 2026-12-21). El
         * oído es una sola sección con dos mitades, armónico y melódico: dentro
         * van los dictados de oido-ejercicios.js y los que se hacen con la banda. */
        const PLANO_META = {
            "control-melodico": "morado", "acompanamiento": "azul", "conduccion-voces": "lavanda", "mapa-mastil": "cian",
            "doce-tonos": "rojo", "oido": "verde", "ritmo-groove": "coral", "vocabulario-estilo": "rosa",
            "memoria": "celeste", "tecnica": "naranja"
        };
        const punto = (cx, cy, r) => <circle class="ll" cx={cx} cy={cy} r={r} />;
        const ICONO_META = {
            "control-melodico": <React.Fragment><path d="M3 17c3 0 3.5-9 7-9s3 6 6 6c1.500 0 2.300-1.500 3-3.500" />{punto(19.5, 7.5, 2.2)}</React.Fragment>,
            "acompanamiento": <React.Fragment><ellipse cx="9" cy="18" rx="4" ry="2.500" /><ellipse cx="9" cy="13" rx="4" ry="2.500" /><ellipse cx="9" cy="8" rx="4" ry="2.500" /><path d="M13 18V3" /><path d="M17 8.500c2 2 2 5 0 7M19.500 6c3.300 3.500 3.300 8.500 0 12" /></React.Fragment>,
            "conduccion-voces": <React.Fragment><path d="M5 6h4c4 0 4 3 6 3h4M5 12h14M5 18h4c4 0 4-3 6-3h4" />{punto(4, 6, 1.7)}{punto(4, 12, 1.7)}{punto(4, 18, 1.7)}</React.Fragment>,
            "mapa-mastil": <React.Fragment><path d="M3 5h18M3 10h18M3 15h18M3 20h18M8 5v15M15 5v15" />{punto(11.5, 10, 2.3)}{punto(18, 15, 2.3)}</React.Fragment>,
            "doce-tonos": <React.Fragment><circle cx="12" cy="12" r="4" />{Array.from({ length: 12 }, (_, k) => <circle key={k} class="ll" cx={(12 + 9 * Math.sin(k * Math.PI / 6)).toFixed(2)} cy={(12 - 9 * Math.cos(k * Math.PI / 6)).toFixed(2)} r={k ? 1.1 : 1.9} />)}</React.Fragment>,
            "oido": <React.Fragment><path d="M7 10a5.500 5.500 0 1 1 11 0c0 4-3.500 4.500-3.500 8 0 1.800-1.300 3-3 3s-2.800-1-3-2.500" /><path d="M10 10.500a2.500 2.500 0 1 1 5 0c0 2-2.500 2-2.500 4" /></React.Fragment>,
            "ritmo-groove": <path d="M6 4v15M3 16l3 3.500L9 16M13 20V9M10.500 11.500 13 8.500l2.500 3M20 4v15M17.500 16l2.500 3.500 2.500-3.500" />,
            "vocabulario-estilo": <React.Fragment><path d="M3.500 4.500h17v12H12l-5 4v-4H3.500z" /><path d="M11 13V7.500l4-1V12" />{punto(9.7, 13, 1.6)}{punto(13.7, 12, 1.6)}</React.Fragment>,
            "memoria": <path d="M3 10c2.500 3.300 5.500 5 9 5s6.500-1.700 9-5M5.500 13 3.500 16M9.500 14.800 8.700 18M14.500 14.800l.8 3.200M18.500 13l2 3" />,
            "tecnica": <React.Fragment><path d="M12 21C8 17 4.500 11.500 4 7.500 3.700 5 7 3.500 12 3.500S20.300 5 20 7.500C19.500 11.500 16 17 12 21z" /><path d="M9 9h6M10 12h4" /></React.Fragment>
        };
        const IconoMeta = ({ id }) => (
            <svg class="ej-ico" viewBox="0 0 24 24" aria-hidden="true" focusable="false">{ICONO_META[id]}</svg>
        );
        const colorPlano = (p) => ({ "--c": `var(--plano-${p})` });
        const MITADES = [
            { id: "oido-armonico", label: "armónico" },
            { id: "oido-melodico", label: "melódico" }
        ];
        const porNivel = (lista) => [1, 2, 3].map(n => ({ titulo: NIVELES_EJ[n].toLowerCase(), lista: lista.filter(e => e.nivel === n) }));
        const gruposDe = (metaId) => {
            const r = EJ.ruta(metaId);
            if (!metaId.startsWith("oido-")) return porNivel(r).filter(g => g.lista.length);
            return [
                ...porNivel(r.filter(e => e.dictado)),
                { titulo: "con la banda", lista: r.filter(e => !e.dictado) },
                { titulo: "a tu aire", lista: r.filter(e => e.dictado && !e.nivel) }
            ].filter(g => g.lista.length);
        };
        const SECCIONES_EJ = EJ.METAS.filter(m => m.id !== "oido-melodico").map(m => m.id === "oido-armonico"
            ? { id: "oido", nombre: "Oído", metas: MITADES.map(x => x.id) }
            : { id: m.id, nombre: m.nombre, metas: [m.id] });
        const GRUPOS_EJ = Object.fromEntries(EJ.METAS.map(m => [m.id, gruposDe(m.id)]));
        const listaDe = (metaId) => GRUPOS_EJ[metaId].flatMap(g => g.lista);
        const seccionDe = (metaId) => SECCIONES_EJ.find(s => s.metas.includes(metaId));

        /* Cuántas columnas y cuántas ocupa cada acorde: el que más dura se
         * ensancha, si así no quedan huecos en la hoja. */
        function repartirHoja(pulsos, estrecho) {
            const n = pulsos.length;
            const cols = n === 1 ? 1 : n <= 4 || estrecho ? 2 : 4, filas = Math.ceil(n / cols);
            let mejor = null, nota = -1;
            for (let b = 0; b < 1 << n; b++) {
                if (cols < 2 && b) continue;
                const anchos = pulsos.map((_, k) => ((b >> k) & 1 ? 2 : 1));
                let x = 0, f = 1, cabe = true;
                for (const w of anchos) {
                    if (x + w > cols) { if (x !== cols) { cabe = false; break; } x = 0; f++; }
                    x += w;
                }
                if (!cabe || x !== cols || f !== filas) continue;
                const q = anchos.reduce((a, w, k) => a + w * pulsos[k], 0);
                if (q > nota) { nota = q; mejor = anchos; }
            }
            return { cols, filas, anchos: mejor || pulsos.map(() => 1) };
        }

        const digitoGrado = (g) => (((+(String(g).match(/\d+/) || [1])[0]) - 1) % 7) + 1;
        /* El mástil de un compás: solo los trastes que hacen falta, siempre en
         * blanco y con el color de cada grado (la obra: el tema no lo toca).
         * `nivel` es la ayuda: 0 todo, 1 sin grados, 2 solo el bajo, 3 nada. */
        function MastilCompas({ vista, ancho: W, alto: H, numStrings, hasta, nivel, etiquetas, colores, titulo }) {
            const ns = vista.notas || [];
            const X0 = 30, M = 18, fr = ns.map(q => q.f);
            let a = Math.max(0, Math.min(...fr.filter(Boolean), hasta) - 1), b = Math.max(a + 4, ...fr);
            if (fr.includes(0)) a = 0;
            while ((W - X0 - M) / (b - a) > 84 && b - a < hasta) { if (b < hasta) b++; else a--; }
            const dx = (W - X0 - M) / (b - a), dy = Math.min(40, (H - 56) / (numStrings - 1));
            const y0 = (H - 22 - dy * (numStrings - 1)) / 2;
            const x = (f) => X0 + (f - a) * dx, y = (s) => y0 + (numStrings - 1 - s) * dy;
            const r = Math.max(6, Math.min(14, dx * .42, dy * .47));
            const bajo = vista.bajo;
            return (
                <svg viewBox={`0 0 ${W} ${H}`} class="ej-mastil" role="img" aria-label={titulo}>
                    <g class="ej-mastil__lineas">
                        {Array.from({ length: b - a + 1 }, (_, k) => a + k).map(f => (
                            <line key={"f" + f} x1={x(f)} x2={x(f)} y1={y(numStrings - 1)} y2={y(0)} class={f ? "ej-mastil__fila" : "ej-mastil__cejuela"} />
                        ))}
                        {Array.from({ length: numStrings }, (_, s) => <line class="ej-mastil__cuerda" key={"s" + s} x1={X0} x2={W - M} y1={y(s)} y2={y(s)} />)}
                    </g>
                    {Array.from({ length: b - a }, (_, k) => a + 1 + k).filter(f => [1, 3, 5, 7, 9, 12, 15].includes(f)).map(f => (
                        <text key={f} class="ej-mastil__traste" x={x(f) - dx / 2} y={y(0) + 27}>{f}</text>
                    ))}
                    {ns.map((q, k) => {
                        const g = digitoGrado(q.grado), cx = q.f ? x(q.f) - dx / 2 : X0 - 14;
                        const esBajo = bajo && q.s === bajo.s && q.f === bajo.f;
                        const visible = nivel < 2 || (nivel === 2 && esBajo);
                        const tinta = nivel > 0;
                        return (
                            <g key={k} class={`ej-nota${q.grado === "1" ? " ej-nota--raiz" : ""}`} style={{ "--k": k, opacity: visible ? (q.fuerte ? 1 : .4) : 0 }}>
                                <g>
                                    <circle cx={cx} cy={y(q.s)} r={r} style={{ fill: tinta ? "var(--tinta)" : colores[g] }} />
                                    {!tinta && <text x={cx} y={y(q.s) + 5} style={{ fill: window.OidoKharo ? window.OidoKharo.tintaPara(colores[g]) : "var(--tinta)", fontSize: r < 11 ? 11 : 14 }}>
                                        {etiquetas === "nota" ? NOTAS_EJ[((q.midi % 12) + 12) % 12] : q.grado}
                                    </text>}
                                </g>
                            </g>
                        );
                    })}
                </svg>
            );
        }

        /* El rasgueo de un compás: la flecha de cada golpe; la que suena, en tinta. */
        const FLECHA = { D: "↓", U: "↑", x: "×", ".": "" };
        const DICE_GOLPE = { D: "abajo", U: "arriba", x: "apagado", ".": "nada" };
        function GolpesCompas({ patron, sub, ahora, ancho }) {
            const cuenta = sub === 4 ? ["1", "e", "y", "a"] : ["1", "y"], casillas = patron.split("");
            return (
                <div class="ej-golpes" style={{ "--fs": `${Math.min(64, ancho / casillas.length * .9)}px` }} role="img"
                     aria-label={`Rasgueo: ${casillas.map(x => DICE_GOLPE[x]).join(", ")}`}>
                    {casillas.map((x, j) => (
                        <span key={j} class={j === ahora ? `ej-golpe--ahora ej-golpe--${x === "U" ? "sube" : x === "D" ? "baja" : "calla"}` : ""}>
                            <small>{j % sub ? cuenta[j % sub] : Math.floor(j / sub) % 4 + 1}</small><b>{FLECHA[x] || " "}</b>
                        </span>
                    ))}
                </div>
            );
        }

        /* Un compás de la partitura: su nombre, sus pulsos y lo que se toca.
         * Memorizado: mientras suena, solo se repinta el que cambia. */
        const Compas = React.memo(function Compas({ ej, a, vista, k, ancho, w, h, suena, viene, pulso, golpe, vista_: visto, ...m }) {
            const oculto = ej.vista.tipo === "oido";
            return (
                <article class={`ej-comp${suena ? " ej-comp--suena" : ""}${viene ? " ej-comp--viene" : ""}${pulso > 0 ? ` ej-comp--p${pulso % 2 ? "a" : "b"}` : ""}`}
                         style={{ gridColumn: `span ${ancho}`, "--k": k }}>
                    <div class="ej-comp__cab">
                        <b class="ks-cifrado">{oculto && !visto ? "?" : a.simbolo}</b>
                        <span class="ej-pulsos" aria-hidden="true">
                            {Array.from({ length: Math.min(16, a.pulsos) }, (_, j) => <i key={j} class={!suena ? "" : j < pulso ? "ya" : j === pulso ? "ya es" : ""} />)}
                        </span>
                        <small>{oculto && !visto ? "" : a.grado}</small>
                    </div>
                    <div class={`ej-obra${oculto ? " ej-obra--carta" : ""}`}>
                        {oculto ? (
                            <div class={`ej-carta${visto ? " ej-carta--vista" : ""}`}>
                                <div><span>?</span></div>
                                <div class="ej-carta__cara">{visto && <React.Fragment><span class="ks-cifrado">{a.simbolo}</span><small>{a.grado}</small></React.Fragment>}</div>
                            </div>
                        ) : ej.vista.tipo === "ritmo" ? (
                            <GolpesCompas patron={ej.vista.patron} sub={ej.vista.sub} ahora={golpe} ancho={w} />
                        ) : !vista || vista.falta ? (
                            <p class="ej-obra__falta">Aquí hacen falta más cuerdas que las de tu instrumento.</p>
                        ) : (
                            <MastilCompas vista={vista} ancho={Math.round(w)} alto={Math.round(h)} titulo={`${a.simbolo} en el mástil`} {...m} />
                        )}
                    </div>
                </article>
            );
        });

        /* La cabecera de la hoja, la misma para la banda y para el oído. */
        function CabeceraEj({ ej, children, icono, texto, onTocar, sonando, desactivado, abierto, onAjustes, etiqueta }) {
            return (
                <header class="ej-cab">
                    <div class="ej-cab__texto">
                        <h2 class="ks-titulo"><span>{ej.titulo}</span></h2>
                        <p>{ej.objetivo}</p>
                    </div>
                    {children}
                    <KsIconoBoton etiqueta={abierto ? "Cerrar los ajustes" : "Ajustes"} encendido={abierto} className="ej-cab__ajustes" onClick={onAjustes}>
                        <Icono nombre={abierto ? "cerrar" : "panel"} tam={20} />
                    </KsIconoBoton>
                    <button type="button" class="ej-play" onClick={onTocar} disabled={desactivado} aria-label={etiqueta} data-pulso={sonando ? "ejercicio" : undefined}>
                        <b key={icono}>{icono}</b><span>{texto}</span>
                    </button>
                </header>
            );
        }

        function PieEj({ ej, logrado, onLogro, limpias }) {
            const ref = useRef(null);
            const meta = ej.dictado && ej.nivel ? ej.dictado.limpias : 0;
            const antes = useRef(logrado);
            useEffect(() => {
                if (logrado && !antes.current && window.KharoMov) window.KharoMov.celebrar(ref.current, { grados: [1, 3, 5] });
                antes.current = logrado;
            }, [logrado]);
            return (
                <footer class="ej-pie">
                    <div>
                        <ol class="ej-pasos" aria-label="Cómo se hace">
                            {ej.pasos.map((p, k) => <li key={k} style={{ "--k": k }}><b>{k + 1}</b><span>{p}</span></li>)}
                        </ol>
                        <p class="ej-porque">{ej.porque}</p>
                    </div>
                    <button ref={ref} type="button" class="ej-logro" aria-pressed={logrado} onClick={onLogro}>
                        <b class="ks-titulo">{logrado ? "✓ Es tuyo" : "Lo tengo"}</b>
                        <span>{ej.logro}</span>
                        {meta > 0 && !logrado && (
                            <span class="ej-limpias" aria-label={`${limpias} de ${meta} rondas buenas seguidas`}>
                                {Array.from({ length: meta }, (_, k) => <i key={k} class={k < limpias ? "ya" : ""} />)}
                            </span>
                        )}
                    </button>
                </footer>
            );
        }

        /* --- Un ejercicio con la banda ------------------------------------------------- */
        function PaginaBanda({ ej, bases, instrumento, banda, progreso, alTerminar, onLogro }) {
            const estilo = useDiagramStyle();
            const numStrings = bases.length;
            const maxTraste = Math.min(MAX_FRET, (MASTILES[instrumento] || MASTILES.guitar6).trastes);
            const hasta = Math.min(15, maxTraste);
            const r = useReproductor(ej, { bases, maxTraste, banda, alTerminar });
            const { plan, vistas, pos } = r;
            const v = ej.vista;
            const [ver, setVer] = useState(false);
            const [etiquetas, setEtiquetas] = useState("grado");
            const [ajustes, setAjustes] = useState(false);
            const [hojaVista, setHojaVista] = useState(0);

            // Las hojas: cada pasada de la progresión, de ocho en ocho acordes.
            const hojas = React.useMemo(() => {
                const h = [];
                for (let a = 0; a < plan.acordes.length; a += plan.n)
                    for (let b = a; b < a + plan.n; b += 8) h.push([b, Math.min(a + plan.n, b + 8)]);
                return h;
            }, [plan]);
            const suena = r.sonando && r.i !== null;
            const hoja = suena ? Math.max(0, hojas.findIndex(([a, b]) => r.i >= a && r.i < b)) : Math.min(hojaVista, hojas.length - 1);
            useEffect(() => { if (suena) setHojaVista(hoja); }, [hoja, suena]);
            const antesHoja = useRef(0);
            const sentido = hoja < antesHoja.current ? -1 : 1;
            useEffect(() => { antesHoja.current = hoja; }, [hoja]);

            // Lo que mide la hoja: el mástil de cada compás se dibuja a su tamaño.
            const rollo = useRef(null), cursor = useRef(null);
            const [caja, setCaja] = useState(null);
            useEffect(() => {
                const el = rollo.current;
                const medir = () => setCaja(c => (c && c.w === el.clientWidth && c.h === el.clientHeight ? c : { w: el.clientWidth, h: el.clientHeight }));
                const ro = new ResizeObserver(medir);
                ro.observe(el);
                medir();
                return () => ro.disconnect();
            }, []);
            const [desde, fin] = hojas[hoja];
            const acordes = plan.acordes.slice(desde, fin);
            const estrecho = !!caja && caja.w < 640;
            const rep = React.useMemo(() => repartirHoja(acordes.map(a => a.pulsos), estrecho), [plan, hoja, estrecho]);
            const SEP = estrecho ? 8 : 14, CAB = 46;
            const cw = caja ? (caja.w - (rep.cols - 1) * SEP) / rep.cols : 0;
            const ch = caja ? Math.max(estrecho ? 132 : 138, (caja.h - (rep.filas - 1) * SEP) / rep.filas - CAB) : 0;

            // El cursor: lima, salta al compás que suena; dentro, la tinta avanza.
            const antesCursor = useRef(null);
            React.useLayoutEffect(() => {
                const c = cursor.current, el = rollo.current;
                if (!c || !el) return;
                const comp = suena ? el.querySelector(".ej-comp--suena") : null;
                if (!comp) { c.style.opacity = 0; antesCursor.current = null; return; }
                const misma = antesCursor.current && antesCursor.current.hoja === hoja && antesCursor.current.top === comp.offsetTop;
                c.style.transition = misma ? "" : "none";
                c.style.left = comp.offsetLeft + "px";
                c.style.top = comp.offsetTop + "px";
                c.style.width = comp.offsetWidth + "px";
                c.style.opacity = 1;
                if (!misma) { c.classList.remove("ej-cursor--entra"); void c.offsetWidth; c.classList.add("ej-cursor--entra"); }
                antesCursor.current = { hoja, top: comp.offsetTop };
                if (estrecho && el.scrollHeight > el.clientHeight) el.scrollTo({ top: comp.offsetTop - 8, behavior: "smooth" });
            }, [r.i, suena, hoja, caja]);
            useEffect(() => {
                if (!suena) return;
                let id;
                const andar = () => {
                    const a = r.motor.ahora(), barra = cursor.current && cursor.current.firstChild;
                    if (a && a.acorde >= 0 && barra) {
                        const q = r.motor.datos.acordes[a.acorde];
                        if (q) barra.style.transform = `scaleX(${Math.max(0, Math.min(1, (a.pulso - q.desde) / q.pulsos))})`;
                    }
                    id = requestAnimationFrame(andar);
                };
                id = requestAnimationFrame(andar);
                return () => cancelAnimationFrame(id);
            }, [suena]);

            const vivo = useRef(null);
            vivo.current = r;
            useEffect(() => {
                const alPulsar = (e) => {
                    const f = document.activeElement;
                    if (f && (["INPUT", "TEXTAREA", "SELECT"].includes(f.tagName) || f.isContentEditable)) return;
                    if (e.ctrlKey || e.metaKey || e.altKey) return;
                    if (e.key === " ") { e.preventDefault(); if (f && f.blur) f.blur(); vivo.current.alternar(); return; }
                    if (e.key === "Escape") { setAjustes(false); return; }
                    // Las flechas son de la perilla o del selector que tenga el foco.
                    if (f && (f.getAttribute("role") === "slider" || f.closest(".ks-seg"))) return;
                    if (e.key === "ArrowUp") { e.preventDefault(); vivo.current.setTempo(t => Math.min(260, t + 4)); }
                    else if (e.key === "ArrowDown") { e.preventDefault(); vivo.current.setTempo(t => Math.max(40, t - 4)); }
                };
                window.addEventListener("keydown", alPulsar);
                return () => window.removeEventListener("keydown", alPulsar);
            }, []);

            const nivel = ver ? 0 : r.nivel;
            const conAyuda = !["ritmo", "oido"].includes(v.tipo);
            const i = r.i !== null ? r.i : desde;
            const acorde = plan.acordes[i];
            const dentro = suena && pos && pos.acorde === i ? Math.max(0, pos.pulso - acorde.desde) : 0;
            const pulso = Math.floor(dentro + 1e-6);
            const golpe = v.tipo === "ritmo" && suena ? Math.floor((dentro % (v.patron.length / v.sub)) * v.sub + 1e-6) : -1;
            const cuenta = r.sonando && pos && pos.cuenta ? pos.cuenta : 0;
            const icono = !r.sonando ? "▶" : r.cargando ? "…" : cuenta || "■";
            const vi = vistas[i];
            const pista = nivel === 3 ? "De memoria: el mástil ya no enseña nada."
                : nivel === 2 ? "Solo el bajo de cada acorde."
                : v.tipo === "voicing" && vi && vi.forma ? `${EJ.VOCES[v.voz].nombre} · ${["fundamental", "1.ª inversión", "2.ª inversión", "3.ª inversión"][vi.forma.inv]} · cuerdas ${EJ.nombreJuego(vi.juego, numStrings)}`
                : v.tipo === "escala" && vi && vi.escala ? `Escala ${vi.escala.nombre} de ${NOTAS_EJ[vi.escala.raiz]} · fuertes, las notas del acorde`
                : v.tipo === "guias" ? "La 3ª y la 7ª de cada acorde"
                : v.tipo === "objetivo" ? `${EJ.nombreGrado(v.grado)} de cada acorde`
                : v.tipo === "arpegio" ? `Las notas de cada acorde entre los trastes ${v.zona[0]} y ${v.zona[1]}`
                : v.tipo === "ritmo" ? "↓ abajo · ↑ arriba · × apagado · vacío: la mano pasa sin tocar"
                : "Cada carta se da la vuelta en el último pulso de su acorde.";
            const fijos = ej.banda.tonos === "fijo" || !ej.banda.tonos;
            const tono = fijos
                ? { etiqueta: "Tono", texto: `en ${NOTAS_EJ[r.tono]}`, menos: () => r.setTono(t => (t + 11) % 12), mas: () => r.setTono(t => (t + 1) % 12) }
                : ej.banda.tonos === "azar" ? null
                : { etiqueta: "Tono de partida (de cuarta en cuarta)", texto: `desde ${NOTAS_EJ[r.tono]}`, menos: () => r.setTono(t => (t + 7) % 12), mas: () => r.setTono(t => (t + 5) % 12) };
            const formacion = (BC.FORMACIONES.find(f => f.id === ej.banda.formacion) || BC.FORMACIONES[0]).nombre.toLowerCase();
            const haciaTempo = useRef({ v: r.tempo, d: 1 });
            if (haciaTempo.current.v !== r.tempo) haciaTempo.current = { v: r.tempo, d: r.tempo > haciaTempo.current.v ? 1 : -1 };

            return (
                <section class="ej-pag" aria-label={ej.titulo}>
                    <CabeceraEj ej={ej} icono={icono} texto={!r.sonando ? "tocar" : cuenta ? "cuenta" : r.cargando ? "cargando" : "parar"} sonando={r.sonando} onTocar={r.alternar}
                                etiqueta={r.sonando ? "Parar (espacio)" : "Tocar con la banda (espacio)"} abierto={ajustes} onAjustes={() => setAjustes(x => !x)}>
                        <div class="ej-tempo" role="group" aria-label="Tempo">
                            <button type="button" aria-label="Más lento" onClick={() => r.setTempo(t => Math.max(40, t - 4))}>−</button>
                            <b aria-live="polite"><span key={r.tempo} style={{ "--d": haciaTempo.current.d }}>{r.tempo}</span></b>
                            <button type="button" aria-label="Más rápido" onClick={() => r.setTempo(t => Math.min(260, t + 4))}>+</button>
                            <small>bpm</small>
                        </div>
                    </CabeceraEj>

                    {ajustes && (
                        <aside class="ej-ajustes" aria-label="Ajustes del ejercicio">
                            <KsPedal nombre="Banda" sub={`${BC.estilo(ej.banda.estilo).nombre.toLowerCase()} · ${formacion}`} color="fucsia">
                                <div class="ks-fila-pedal">
                                    {tono
                                        ? <KsPantalla etiqueta={tono.etiqueta} valor={tono.texto} onAnterior={r.sonando ? undefined : tono.menos} onSiguiente={r.sonando ? undefined : tono.mas} />
                                        : <KsBoton disabled={r.sonando} onClick={r.nuevaTanda}>otros tonos</KsBoton>}
                                </div>
                                <KsFilaMandos>
                                    <KsPerilla etiqueta="tempo" valor={r.tempo} min={40} max={260} paso={4} formato={(t) => `${t} bpm`} onCambio={(t) => r.setTempo(t)} />
                                </KsFilaMandos>
                                {ej.tempoMeta && <KsInterruptor etiqueta={`subir el tempo hasta ${ej.tempoMeta.hasta}`} valor={r.subir} onCambio={r.setSubir} />}
                                <p class="ej-datos">
                                    {fijos ? "" : `${EJ.NOMBRE_TONOS[ej.banda.tonos].toLowerCase()} · `}una vuelta, {Math.max(1, Math.round(plan.pulsos * 60 / r.tempo))} s
                                    {progreso && progreso.veces ? ` · hecho ${progreso.veces} ${progreso.veces === 1 ? "vez" : "veces"}, mejor ${progreso.mejor} bpm` : ""}
                                </p>
                            </KsPedal>
                            {conAyuda && (
                                <KsPedal nombre="Ayuda" sub="lo que enseña el mástil" color="claro"
                                         pisador={r.ayuda === "apaga" ? <KsPisador etiqueta="ver" encendido={ver} onPisar={() => setVer(x => !x)} ayuda={`Ahora: ${ESCALONES_AYUDA[r.nivel].toLowerCase()}`} /> : null}>
                                    <div class="ks-fila-pedal">
                                        <KsSegmentado etiqueta="Ayuda del mástil" valor={r.ayuda} onCambio={r.setAyuda}
                                                      opciones={[{ id: "siempre", label: "siempre" }, { id: "apaga", label: "se apaga", ayuda: "Cada dos vueltas, el mástil enseña menos: sin grados, solo el bajo, nada" }]} />
                                    </div>
                                    <div class="ks-fila-pedal">
                                        <KsSegmentado etiqueta="Qué se escribe en cada nota" valor={etiquetas} onCambio={setEtiquetas}
                                                      opciones={[{ id: "grado", label: "grados" }, { id: "nota", label: "notas" }]} />
                                    </div>
                                </KsPedal>
                            )}
                        </aside>
                    )}

                    <div ref={rollo} class="ej-rollo" style={{ "--cols": rep.cols, "--alto": `${CAB + ch}px`, "--sep": `${SEP}px`, "--dir": sentido }}>
                        <div ref={cursor} class="ej-cursor" aria-hidden="true"><i /></div>
                        {caja && acordes.map((a, k) => {
                            const idx = desde + k, es = suena && idx === r.i;
                            const visto = v.tipo !== "oido" || (suena && (idx < r.i || (es && dentro >= a.pulsos - 1)));
                            return (
                                <Compas key={`${plan.clave || r.semilla}|${r.tono}|${hoja}|${k}`} ej={ej} a={a} vista={vistas[idx]} k={k} ancho={rep.anchos[k]}
                                        w={cw * rep.anchos[k] + SEP * (rep.anchos[k] - 1)} h={ch}
                                        suena={es} viene={suena && idx === r.i + 1 && dentro >= acorde.pulsos - 1} pulso={es ? pulso : -1} golpe={es ? golpe : -1} vista_={visto}
                                        numStrings={numStrings} hasta={hasta} nivel={nivel} etiquetas={etiquetas} colores={estilo.intervalColors} />
                            );
                        })}
                    </div>

                    <div class="ej-bajo">
                        <span>{pista}</span>
                        {r.ayuda === "apaga" && (
                            <ol class="ej-escalones" aria-label="La ayuda se apaga cada dos vueltas">
                                {ESCALONES_AYUDA.map((n, k) => <li key={k} class={k === r.nivel ? "ej-escalones--ahora" : ""} aria-current={k === r.nivel ? "step" : null}>{n.toLowerCase()}</li>)}
                            </ol>
                        )}
                        {hojas.length > 1 && (
                            <span class="ej-hojas">
                                <button type="button" aria-label="Hoja anterior" disabled={suena || !hoja} onClick={() => setHojaVista(hoja - 1)}>←</button>
                                hoja {hoja + 1} de {hojas.length}
                                <button type="button" aria-label="Hoja siguiente" disabled={suena || hoja === hojas.length - 1} onClick={() => setHojaVista(hoja + 1)}>→</button>
                            </span>
                        )}
                    </div>
                    <PieEj ej={ej} logrado={!!(progreso && progreso.logrado)} onLogro={onLogro} />
                </section>
            );
        }

        /* --- Un ejercicio de oído ---------------------------------------------------------
         * El motor (oido-core.js) pone el dictado: contexto, melodía o progresión,
         * casillas, grados y corrección. Aquí van la cabecera, el logro y las
         * rondas buenas seguidas: al llegar a las que pide, se marca solo. */
        function PaginaOido({ ej, progreso, alTerminar, onLogro }) {
            const estilo = useDiagramStyle();
            const nodo = useRef(null), motor = useRef(null);
            const [estado, setEstado] = useState({ sonando: false, puede: true });
            const [ajustes, setAjustes] = useState(false);
            const [limpias, setLimpias] = useState(0);
            const logrado = !!(progreso && progreso.logrado);
            const vivo = useRef(null);
            vivo.current = ({ pct, serie }) => {
                alTerminar(pct);
                if (!ej.nivel) {
                    // Las series de diez: «Mis errores» y «Cantar».
                    if (serie && serie.n >= 10 && serie.ok / Math.max(1, serie.tot) >= .9 && !logrado) onLogro();
                    return;
                }
                const n = pct >= (ej.dictado.acierto || 100) ? limpias + 1 : 0;
                setLimpias(n);
                if (n >= ej.dictado.limpias && !logrado) onLogro();
            };
            useEffect(() => {
                motor.current = window.OidoKharo.montar(nodo.current, {
                    colores: estilo.intervalColors, receta: ej.dictado,
                    alCambiar: setEstado, alComprobar: (x) => vivo.current(x)
                });
                return () => motor.current.desmontar();
            }, []);
            useEffect(() => { motor.current.colores(estilo.intervalColors); }, [estilo.intervalColors]);
            useEffect(() => { motor.current.ajustes(ajustes); }, [ajustes]);
            useEffect(() => {
                const alPulsar = (e) => { if (e.key === "Escape") setAjustes(false); };
                window.addEventListener("keydown", alPulsar);
                return () => window.removeEventListener("keydown", alPulsar);
            }, []);
            const cantar = ej.dictado.tipo === "sing";
            return (
                <section class="ej-pag ej-pag--oido" aria-label={ej.titulo}>
                    <CabeceraEj ej={ej} icono={estado.sonando ? "■" : "▶"} texto={estado.sonando ? "parar" : cantar ? "tónica" : "escuchar"}
                                desactivado={!estado.puede} onTocar={() => motor.current.tocar()}
                                etiqueta={estado.sonando ? "Parar (espacio)" : cantar ? "Oír la tónica (espacio)" : "Escuchar (espacio)"}
                                abierto={ajustes} onAjustes={() => setAjustes(x => !x)} />
                    <div ref={nodo} class="ko" />
                    <PieEj ej={ej} logrado={logrado} onLogro={onLogro} limpias={limpias} />
                </section>
            );
        }

        /* --- La partitura: la tira, la lista y la hoja ------------------------------------- */
        const ABIERTO_CLAVE = "kharo.ejercicios.abierto";
        function BibliotecaEjercicios({ bases, instrumento, banda, onAviso, onFichas, destino }) {
            const [progreso, setProgreso] = useState(cargarProgresoEj);
            const buscar = (id) => EJ.BIBLIOTECA.find(x => x.id === id);
            const logrado = (id) => !!(progreso[id] && progreso[id].logrado);
            const primero = (metaId) => (listaDe(metaId).find(e => !logrado(e.id)) || listaDe(metaId)[0]).id;
            const [abierto, setAbierto] = useState(() => {
                if (destino === "oido") return { meta: "oido-melodico", id: primero("oido-melodico") };
                try {
                    const a = JSON.parse(localStorage.getItem(ABIERTO_CLAVE));
                    if (a && GRUPOS_EJ[a.meta] && listaDe(a.meta).some(e => e.id === a.id)) return a;
                } catch (e) {}
                const ultimo = EJ.BIBLIOTECA.filter(x => progreso[x.id] && progreso[x.id].ultima).sort((a, b) => progreso[b.id].ultima - progreso[a.id].ultima)[0] || buscar(EJ.INICIO[0]);
                return { meta: EJ.metaPrincipal(ultimo), id: ultimo.id };
            });
            useEffect(() => { try { localStorage.setItem(ABIERTO_CLAVE, JSON.stringify(abierto)); } catch (e) {} }, [abierto]);
            const [busca, setBusca] = useState("");
            const [lista, setLista] = useState(false);         // la lista desplegada (teléfono)
            const ej = buscar(abierto.id), seccion = seccionDe(abierto.meta);
            const ir = (meta, id) => { setAbierto({ meta, id }); };
            const elegir = (e) => { ir(listaDe(abierto.meta).includes(e) ? abierto.meta : EJ.metaPrincipal(e), e.id); setLista(false); };

            const cambiar = (id, hacer) => setProgreso(prev => {
                const sig = { ...prev, [id]: hacer(prev[id] || { veces: 0, mejor: 0 }) };
                guardarProgresoEj(sig);
                return sig;
            });
            const terminado = (cifra) => {
                cambiar(ej.id, viejo => ({ ...viejo, veces: viejo.veces + 1, mejor: Math.max(viejo.mejor, cifra), ultima: Date.now() }));
                if (onAviso && ej.banda) onAviso(`Guardado: ${cifra} BPM`);
            };
            const alternarLogro = () => {
                const ya = logrado(ej.id);
                cambiar(ej.id, viejo => { const n = { ...viejo, ultima: Date.now() }; if (ya) delete n.logrado; else n.logrado = Date.now(); return n; });
                if (onAviso) onAviso(ya ? "Marca quitada" : "Logrado. A por el siguiente.");
            };

            const aguja = busca.trim().toLowerCase();
            const texto = (x) => `${x.titulo} ${x.objetivo} ${familiaEj(x.familia).nombre} ${x.banda ? BC.estilo(x.banda.estilo).nombre + " " + EJ.progresionDe(x).nombre : "dictado"}`.toLowerCase();
            const grupos = aguja
                ? [{ titulo: null, lista: EJ.BIBLIOTECA.filter(x => texto(x).includes(aguja)) }]
                : GRUPOS_EJ[abierto.meta];

            // La marca de color viaja hasta el ejercicio abierto.
            const cajaLista = useRef(null), marca = useRef(null);
            React.useLayoutEffect(() => {
                const colocar = () => {
                    const on = cajaLista.current.querySelector(".ej-it--on"), m = marca.current;
                    if (!on || !on.offsetHeight) { m.style.opacity = 0; return; }
                    m.style.opacity = 1;
                    m.style.top = on.offsetTop + "px";
                    m.style.height = on.offsetHeight + "px";
                };
                colocar();
                const ro = new ResizeObserver(colocar);
                ro.observe(cajaLista.current);
                return () => ro.disconnect();
            });
            useEffect(() => {
                const on = cajaLista.current.querySelector(".ej-it--on"), c = cajaLista.current;
                if (on && (on.offsetTop < c.scrollTop || on.offsetTop + on.offsetHeight > c.scrollTop + c.clientHeight)) c.scrollTop = on.offsetTop - c.clientHeight / 2;
            }, [abierto]);

            let k = 0;
            const Pagina = ej.dictado ? PaginaOido : PaginaBanda;
            const hechos = listaDe(abierto.meta).filter(e => logrado(e.id)).length;
            return (
                <div class="ej" style={colorPlano(PLANO_META[seccion.id])}>
                    <nav class="ej-tira" aria-label="Objetivos">
                        {SECCIONES_EJ.map((s, n) => (
                            <button key={s.id} type="button" aria-pressed={s.id === seccion.id} aria-label={s.nombre} title={s.nombre} style={{ ...colorPlano(PLANO_META[s.id]), "--k": n }}
                                    onClick={() => { setBusca(""); if (s.id !== seccion.id) ir(s.metas[0], primero(s.metas[0])); }}>
                                <IconoMeta id={s.id} />
                            </button>
                        ))}
                    </nav>

                    <aside class={`ej-lista${lista ? " ej-lista--abierta" : ""}`} aria-label={seccion.nombre}>
                        <button type="button" class="ej-lista__cab" aria-expanded={lista} onClick={() => setLista(x => !x)}>
                            <span class="ks-titulo"><span key={seccion.id}>{seccion.nombre}</span></span>
                            <small>{hechos} de {listaDe(abierto.meta).length}</small>
                        </button>
                        <div class="ej-lista__cuerpo">
                            {seccion.id === "oido" && (
                                <KsSegmentado etiqueta="Qué oído" valor={abierto.meta} onCambio={(id) => { setBusca(""); ir(id, primero(id)); }} opciones={MITADES} />
                            )}
                            <label class="ej-busca">
                                <Icono nombre="buscar" tam={16} />
                                <input class="ks-campo" type="search" value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="busca: blues, drop 2…" aria-label="Buscar ejercicios" />
                            </label>
                            <div ref={cajaLista} class="ej-lista__items" key={aguja ? "busca" : abierto.meta}>
                                <i ref={marca} class="ej-lista__marca" aria-hidden="true" />
                                {grupos.map((g, n) => (
                                    <React.Fragment key={n}>
                                        {g.titulo && <h3 style={{ "--k": k }}>{g.titulo}</h3>}
                                        {g.lista.map(e => (
                                            <button key={e.id} type="button" class={`ej-it${e.id === ej.id ? " ej-it--on" : ""}`} style={{ "--k": k++ }}
                                                    aria-current={e.id === ej.id ? "true" : undefined} onClick={() => elegir(e)}>
                                                <span aria-label={logrado(e.id) ? "logrado" : undefined}>{logrado(e.id) ? "✓" : ""}</span>{e.titulo}
                                            </button>
                                        ))}
                                    </React.Fragment>
                                ))}
                                {!grupos.some(g => g.lista.length) && <p class="ej-vacio">Nada con «{busca.trim()}». Prueba con un estilo o una progresión.</p>}
                            </div>
                            {onFichas && <KsBoton variante="fantasma" className="ej-fichas" onClick={onFichas}>mis fichas →</KsBoton>}
                        </div>
                    </aside>

                    <Pagina key={ej.id} ej={ej} bases={bases} instrumento={instrumento} banda={banda}
                            progreso={progreso[ej.id]} alTerminar={terminado} onLogro={alternarLogro} />
                </div>
            );
        }
