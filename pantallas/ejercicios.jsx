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
         *   ReproductorEjercicio  el atril, el mástil (o el rasgueo, o el
         *                         acorde escondido) y el transporte
         *   BibliotecaEjercicios  las tarjetas, por familia y nivel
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

        /* La escena del mástil para un acorde del ejercicio. `nivel`: 0 todo,
         * 1 sin grados, 2 solo el bajo, 3 nada. El acorde que viene, tenue
         * (solo en las vistas de formas y de notas guía). */
        function escenaEjercicio({ ej, vista, siguiente, nivel, numStrings, afinacion, hasta, etiquetas }) {
            const v = ej.vista, conSiguiente = ["voicing", "guias", "objetivo"].includes(v.tipo) && nivel === 0;
            const notas = [], aire = new Map();
            const poner = (q, opacidad, conGrado) => {
                const nota = conGrado
                    ? { etiqueta: etiquetas === "nota" ? NOTAS_EJ[((q.midi % 12) + 12) % 12] : q.grado, grado: q.grado, opacidad }
                    : { etiqueta: "", grado: null, opacidad };
                if (q.f === 0) aire.set(q.s, nota); else notas.push({ s: q.s, f: q.f, ...nota });
            };
            if (conSiguiente && siguiente) siguiente.notas.forEach(q => poner(q, 0.26, true));
            if (nivel <= 1) vista.notas.forEach(q => poner(q, q.fuerte ? 1 : 0.38, nivel === 0));
            else if (nivel === 2 && vista.bajo) {
                const q = vista.notas.find(x => x.s === vista.bajo.s && x.f === vista.bajo.f);
                if (q) poner(q, 1, false);
            }
            const envolventes = [];
            if (v.zona) {
                const a = Math.max(1, v.zona[0]), b = Math.min(hasta, v.zona[1]);
                envolventes.push({ color: "#2F9BFF", opacidad: 0.07, zonas: [[{ s: 0, f: a }, { s: numStrings - 1, f: a }, { s: 0, f: b }, { s: numStrings - 1, f: b }]] });
            }
            if (v.tipo === "voicing" && vista.forma && nivel <= 1) {
                const z = vista.forma.pos.filter(q => q.f > 0).map(q => ({ s: q.s, f: q.f }));
                if (z.length) envolventes.push({ color: familiaEj(ej.familia).color, opacidad: 0.16, zonas: [z] });
            }
            return {
                v: 1, titulo: "", numStrings, numFrets: hasta, startingFret: 1, afinacion,
                numerosTraste: "left", orientacion: "horizontal",
                alAire: Array.from({ length: numStrings }, (_, s) => (aire.has(s) ? { s, nota: aire.get(s) } : { s, marca: "none" })),
                envolventes: envolventes.length ? envolventes : null,
                mapa: { tipo: "drops", notas }, recorrido: null, acorde: null
            };
        }

        /* El rasgueo: una casilla por corchea (o semicorchea); la que suena, en lima. */
        const CUENTA_8 = ["1", "y", "2", "y", "3", "y", "4", "y"];
        const CUENTA_16 = ["1", "e", "y", "a", "2", "e", "y", "a", "3", "e", "y", "a", "4", "e", "y", "a"];
        const FLECHA = { D: "↓", U: "↑", x: "×", ".": "" };
        function VistaRitmo({ patron, sub, pulso }) {
            const casillas = patron.split("");
            const cuenta = sub === 4 ? CUENTA_16 : CUENTA_8;
            const ahora = pulso === null ? -1 : Math.floor((((pulso % 4) + 4) % 4) * sub + 1e-6);
            return (
                <div class={`k18-ritmo k18-ritmo--${sub === 4 ? "16" : "8"}`} role="img" aria-label={`Rasgueo: ${casillas.map(x => ({ D: "abajo", U: "arriba", x: "apagado", ".": "nada" })[x]).join(", ")}`}>
                    {casillas.map((x, k) => (
                        <div key={k} class={`k18-ritmo__casilla${k === ahora ? " k18-ritmo__casilla--on" : ""}${k % sub === 0 ? " k18-ritmo__casilla--pulso" : ""}${x === "." ? " k18-ritmo__casilla--nada" : ""}`}>
                            <span class="k18-ritmo__flecha">{FLECHA[x] || ""}</span>
                            <span class="k18-ritmo__cuenta">{cuenta[k]}</span>
                        </div>
                    ))}
                </div>
            );
        }

        function ReproductorEjercicio({ ej, bases, afinacion, instrumento, banda, progreso, alTerminar, onVolver, camino, onIr, onLogro }) {
            const logrado = !!(progreso && progreso.logrado);
            const numStrings = bases.length;
            const maxTraste = Math.min(MAX_FRET, (MASTILES[instrumento] || MASTILES.guitar6).trastes);
            const hasta = Math.min(15, maxTraste);
            const r = useReproductor(ej, { bases, maxTraste, banda, alTerminar });
            const [foco, setFoco] = useState(0);          // el acorde que se ve con la banda parada
            const [ver, setVer] = useState(false);         // «Ver»: la ayuda entera un momento
            const [etiquetas, setEtiquetas] = useState("grado");
            const fam = familiaEj(ej.familia);
            const v = ej.vista;
            const { plan, vistas, pos } = r;
            const i = r.i !== null ? r.i : Math.min(foco, plan.acordes.length - 1);
            const info = plan.info[i];
            const desdeGrupo = i - info.k;                  // el primer acorde de esta pasada
            const grupo = plan.acordes.slice(desdeGrupo, desdeGrupo + plan.n);
            const acorde = plan.acordes[i];
            const enAcorde = pos && pos.acorde === i ? pos.pulso - acorde.desde : null;
            const revelado = v.tipo !== "oido" || (enAcorde !== null && enAcorde >= acorde.pulsos - 1);
            const nivel = ver ? 0 : r.nivel;
            const falta = vistas[i] && vistas[i].falta;

            // Espacio = ▶/■ (como en Banda).
            const vivo = useRef(r);
            vivo.current = r;
            useEffect(() => {
                const alPulsar = (e) => {
                    const f = document.activeElement;
                    if (f && (f.tagName === "INPUT" || f.tagName === "TEXTAREA" || f.tagName === "SELECT" || f.isContentEditable)) return;
                    if (e.ctrlKey || e.metaKey || e.altKey) return;
                    if (e.key === " ") { e.preventDefault(); vivo.current.alternar(); }
                    else if (e.key === "Escape" && !vivo.current.sonando) onVolver();
                    else if (e.key === "ArrowUp") { e.preventDefault(); vivo.current.setTempo(t => Math.min(260, t + 4)); }
                    else if (e.key === "ArrowDown") { e.preventDefault(); vivo.current.setTempo(t => Math.max(40, t - 4)); }
                };
                window.addEventListener("keydown", alPulsar);
                return () => window.removeEventListener("keydown", alPulsar);
            }, []);

            const visor = !r.sonando ? "LISTA" : r.cargando ? "CARGANDO" : pos && pos.cuenta ? `CUENTA ${5 - pos.cuenta}` : `${NOTAS_EJ[info.tono]} · ${Math.floor(r.vueltasProg) + 1}`;
            const tonosFijos = ej.banda.tonos === "fijo" || !ej.banda.tonos;
            const lineas = lineasDelAtril(grupo, 16);
            const pista = v.tipo === "voicing" && vistas[i] && vistas[i].forma
                ? `${EJ.VOCES[v.voz].nombre} · ${["Fundamental", "1.ª inversión", "2.ª inversión", "3.ª inversión"][vistas[i].forma.inv]} · cuerdas ${EJ.nombreJuego(vistas[i].juego, numStrings)}`
                : v.tipo === "escala" && vistas[i] && vistas[i].escala ? `Escala ${vistas[i].escala.nombre} de ${NOTAS_EJ[vistas[i].escala.raiz]} · resaltadas, las notas del acorde`
                : v.tipo === "guias" ? "La 3ª y la 7ª de cada acorde · tenue, las del que viene"
                : v.tipo === "objetivo" ? `${EJ.nombreGrado(v.grado)} de cada acorde · tenue, la del que viene`
                : v.tipo === "arpegio" ? `Las notas de ${acorde.simbolo} entre los trastes ${v.zona[0]} y ${v.zona[1]}`
                : "";

            return (
                <div class="k18-rep" style={{ "--k18-f": fam.color }}>
                    <header class="k18-rep__cab">
                        <button type="button" class="k-btn k-btn--ghost k18-volver" onClick={() => { r.parar(); onVolver(); }}>
                            <Icono nombre="atras" tam={16} /> Ejercicios
                        </button>
                        <div class="k18-rep__titulos">
                            <p class="k18-eti"><i />{fam.nombre} · {NIVELES_EJ[ej.nivel]}</p>
                            <h2 class="k18-rep__titulo">{ej.titulo}</h2>
                            <p class="k18-rep__objetivo">{ej.objetivo}</p>
                        </div>
                        {camino && camino.total > 1 && (
                            <nav class="k20-camino" aria-label={`Ruta: ${camino.meta.nombre}`}>
                                <button type="button" class="k-btn k-btn--ghost k-btn--icon" disabled={!camino.anterior} onClick={() => onIr(camino.anterior.id)}
                                        aria-label={camino.anterior ? `Anterior: ${camino.anterior.titulo}` : "No hay anterior"} title={camino.anterior ? camino.anterior.titulo : ""}><Icono nombre="atras" tam={14} /></button>
                                <span class="k20-camino__donde"><span><b>{camino.pos}</b> de {camino.total}</span><small>{camino.meta.nombre}</small></span>
                                <button type="button" class="k-btn k-btn--ghost k-btn--icon" disabled={!camino.siguiente} onClick={() => onIr(camino.siguiente.id)}
                                        aria-label={camino.siguiente ? `Siguiente: ${camino.siguiente.titulo}` : "No hay siguiente"} title={camino.siguiente ? camino.siguiente.titulo : ""}><Icono nombre="adelante" tam={14} /></button>
                            </nav>
                        )}
                    </header>

                    <div class="k18-rep__cuerpo">
                        <section class="k18-rep__mesa" aria-label="El ejercicio">
                            {/* El atril de esta pasada: cada acorde mide lo que dura. */}
                            <div class="k18-atril">
                                {lineas.map((linea, li) => (
                                    <div key={li} class="k18-atril__linea">
                                        {linea.map(k => {
                                            const a = grupo[k], idx = desdeGrupo + k, on = idx === i;
                                            const visto = v.tipo !== "oido" || (r.sonando && (idx < i || (on && revelado)));
                                            const avance = on && enAcorde !== null ? Math.max(0, Math.min(1, (enAcorde + 0.25) / a.pulsos)) : 0;
                                            return (
                                                <button key={k} type="button" class={`k18-atril__acorde${on ? " k18-atril__acorde--on" : ""}`} style={{ flexGrow: a.pulsos }}
                                                        onClick={() => { if (!r.sonando) { setFoco(idx); } }} disabled={r.sonando}
                                                        aria-label={visto ? `${a.simbolo}, ${a.grado}` : "Acorde escondido"}>
                                                    <span class="k18-atril__nombre">{visto ? a.simbolo : "?"}</span>
                                                    <span class="k18-atril__grado">{visto ? a.grado : "·"}</span>
                                                    <span class="k18-atril__avance" style={{ transform: `scaleX(${avance})` }} />
                                                </button>
                                            );
                                        })}
                                    </div>
                                ))}
                            </div>

                            {v.tipo === "ritmo" ? (
                                <div class="k18-centro">
                                    <p class="k18-grande">{acorde.simbolo}</p>
                                    <VistaRitmo patron={v.patron} sub={v.sub} pulso={pos && pos.pulso >= 0 ? pos.pulso : null} />
                                    <p class="k18-pista">↓ abajo · ↑ arriba · × apagado · vacío: la mano pasa sin tocar</p>
                                </div>
                            ) : v.tipo === "oido" ? (
                                <div class="k18-centro">
                                    <p class={`k18-grande${revelado ? "" : " k18-grande--oculto"}`}>{revelado ? acorde.simbolo : "?"}</p>
                                    <p class="k18-oido-grado">{revelado ? acorde.grado : r.sonando ? "¿Qué grado es?" : "Dale ▶ y escucha"}</p>
                                    <p class="k18-pista">El nombre aparece en el último pulso de cada acorde.</p>
                                </div>
                            ) : falta ? (
                                <p class="k18-centro k18-pista">Este ejercicio necesita más cuerdas que las de tu instrumento.</p>
                            ) : (
                                <React.Fragment>
                                    <div class="k18-rep__neck">
                                        <DiagramaKharo escena={escenaEjercicio({ ej, vista: vistas[i], siguiente: vistas[(i + 1) % vistas.length], nivel, numStrings, afinacion, hasta, etiquetas })} />
                                    </div>
                                    <p class="k18-pista">{nivel === 3 ? "De memoria: el mástil ya no enseña nada." : nivel === 2 ? "Solo el bajo." : pista}</p>
                                    {r.ayuda === "apaga" && (
                                        <ol class="k20-escalones" aria-label="La ayuda del mástil se apaga cada dos vueltas">
                                            {ESCALONES_AYUDA.map((n, k) => <li key={k} class={k === r.nivel ? "on" : k < r.nivel ? "hecho" : ""} aria-current={k === r.nivel ? "step" : null}>{n}</li>)}
                                            <li class="k20-escalones__nota">{r.nivel < 3 ? `Cada dos vueltas, un escalón menos. ${r.sonando ? `Faltan ${2 - (Math.floor(r.vueltasProg) % 2)} para el siguiente.` : ""}` : "Ya vas sin ayuda. «Ver» la enseña un momento."}</li>
                                        </ol>
                                    )}
                                </React.Fragment>
                            )}
                        </section>

                        <aside class="k18-rep__lado" aria-label="Cómo se hace">
                            {ej.logro && (
                                <div class={`k20-logro${logrado ? " k20-logro--hecho" : ""}`}>
                                    <h3 class="k20-logro__titulo">{logrado ? "✓ Lo tienes" : "Lo tienes cuando"}</h3>
                                    <p class="k20-logro__texto">{ej.logro}</p>
                                    <div class="k20-logro__pie">
                                        {!logrado && <button type="button" class="k20-logro__boton" onClick={onLogro}>Lo tengo</button>}
                                        {logrado && camino && camino.proximo && (
                                            <button type="button" class="k20-logro__boton k20-logro__boton--sig" onClick={() => onIr(camino.proximo.id)}>
                                                <small>El siguiente escalón</small>{camino.proximo.titulo} →
                                            </button>
                                        )}
                                        {logrado && <button type="button" class="k20-logro__boton k20-logro__boton--quitar" onClick={onLogro}>Quitar la marca</button>}
                                    </div>
                                </div>
                            )}
                            <h3 class="k18-lado__titulo">Cómo se hace</h3>
                            <ol class="k18-pasos">{ej.pasos.map((p, k) => <li key={k}>{p}</li>)}</ol>
                            <h3 class="k18-lado__titulo">Por qué</h3>
                            <p class="k18-porque">{ej.porque}</p>
                            <dl class="k18-datos">
                                <dt>Banda</dt><dd>{BC.estilo(ej.banda.estilo).nombre} · {(BC.FORMACIONES.find(f => f.id === ej.banda.formacion) || BC.FORMACIONES[0]).nombre.toLowerCase()}</dd>
                                <dt>Tonos</dt><dd>{tonosFijos ? `En ${NOTAS_EJ[r.tono]}` : EJ.NOMBRE_TONOS[ej.banda.tonos]}</dd>
                                <dt>Una vuelta</dt><dd>{Math.max(1, Math.round(plan.pulsos * 60 / r.tempo))} s</dd>
                                {progreso && <React.Fragment><dt>Hecho</dt><dd>{progreso.veces} {progreso.veces === 1 ? "vez" : "veces"} · mejor {progreso.mejor} BPM</dd></React.Fragment>}
                            </dl>
                        </aside>
                    </div>

                    <footer class="k18-rep__pie">
                        <button type="button" class={`k18-play${r.sonando ? " k18-play--on" : ""}`} onClick={r.alternar} aria-label={r.sonando ? "Parar (espacio)" : "Tocar con la banda (espacio)"}>
                            <Icono nombre={r.sonando ? "parar" : "reproducir"} tam={20} />
                        </button>
                        <span class="k18-visor" aria-live="polite">{visor}</span>
                        <div class="k18-tempo" role="group" aria-label="Tempo">
                            <button type="button" class="k-btn k-btn--ghost k-btn--icon" onClick={() => r.setTempo(t => Math.max(40, t - 4))} aria-label="Más lento"><Icono nombre="menos" tam={14} /></button>
                            <span><b>{r.tempo}</b> BPM</span>
                            <button type="button" class="k-btn k-btn--ghost k-btn--icon" onClick={() => r.setTempo(t => Math.min(260, t + 4))} aria-label="Más rápido"><Icono nombre="sumar" tam={14} /></button>
                        </div>
                        {ej.tempoMeta && (
                            <label class="k18-interruptor" title={`Sube ${ej.tempoMeta.paso} BPM cada vez que termina la progresión, hasta ${ej.tempoMeta.hasta}`}>
                                <input type="checkbox" checked={r.subir} onChange={(e) => r.setSubir(e.target.checked)} />
                                <span>Subir el tempo <small>hasta {ej.tempoMeta.hasta}</small></span>
                            </label>
                        )}
                        {tonosFijos ? (
                            <div class="k18-tono" role="group" aria-label="Tono">
                                <button type="button" class="k-btn k-btn--ghost k-btn--icon" disabled={r.sonando} onClick={() => r.setTono(t => (t + 11) % 12)} aria-label="Bajar el tono"><Icono nombre="atras" tam={14} /></button>
                                <span>en <b>{NOTAS_EJ[r.tono]}</b></span>
                                <button type="button" class="k-btn k-btn--ghost k-btn--icon" disabled={r.sonando} onClick={() => r.setTono(t => (t + 1) % 12)} aria-label="Subir el tono"><Icono nombre="adelante" tam={14} /></button>
                            </div>
                        ) : ej.banda.tonos === "azar" ? (
                            <button type="button" class="k-btn k-btn--ghost" disabled={r.sonando} onClick={r.nuevaTanda}>Otros tonos</button>
                        ) : (
                            <div class="k18-tono" role="group" aria-label="Tono de partida">
                                <button type="button" class="k-btn k-btn--ghost k-btn--icon" disabled={r.sonando} onClick={() => r.setTono(t => (t + 7) % 12)} aria-label="Empezar una cuarta abajo"><Icono nombre="atras" tam={14} /></button>
                                <span>desde <b>{NOTAS_EJ[r.tono]}</b></span>
                                <button type="button" class="k-btn k-btn--ghost k-btn--icon" disabled={r.sonando} onClick={() => r.setTono(t => (t + 5) % 12)} aria-label="Empezar una cuarta arriba"><Icono nombre="adelante" tam={14} /></button>
                            </div>
                        )}
                        <span class="k18-hueco" />
                        {!["ritmo", "oido"].includes(v.tipo) && (
                            <React.Fragment>
                                <div class="k-tabs k18-ayuda" role="group" aria-label="Ayuda del mástil">
                                    <button type="button" class={`k-tab${r.ayuda === "siempre" ? " k-tab--active" : ""}`} aria-pressed={r.ayuda === "siempre"} onClick={() => r.setAyuda("siempre")}>Ayuda siempre</button>
                                    <button type="button" class={`k-tab${r.ayuda === "apaga" ? " k-tab--active" : ""}`} aria-pressed={r.ayuda === "apaga"} onClick={() => r.setAyuda("apaga")}
                                            title="Cada dos vueltas, el mástil enseña menos: sin grados, solo el bajo, nada">Se apaga</button>
                                </div>
                                {r.ayuda === "apaga" && (
                                    <button type="button" class="k-btn k-btn--ghost" aria-pressed={ver} onClick={() => setVer(x => !x)}
                                            title={`Ahora: ${ESCALONES_AYUDA[r.nivel].toLowerCase()}`}>{ver ? "Ocultar" : "Ver"}</button>
                                )}
                                <div class="k-tabs k18-ayuda" role="group" aria-label="Qué se escribe en cada nota">
                                    <button type="button" class={`k-tab${etiquetas === "grado" ? " k-tab--active" : ""}`} aria-pressed={etiquetas === "grado"} onClick={() => setEtiquetas("grado")}>Grados</button>
                                    <button type="button" class={`k-tab${etiquetas === "nota" ? " k-tab--active" : ""}`} aria-pressed={etiquetas === "nota"} onClick={() => setEtiquetas("nota")}>Notas</button>
                                </div>
                            </React.Fragment>
                        )}
                    </footer>
                </div>
            );
        }

        /* --- 0.20 · La biblioteca, pulida -----------------------------------------
         * Cada ejercicio tiene un estado: nuevo, tocado (se le ha dado ▶ al menos
         * una vuelta) o logrado (se marcó «Lo tengo» en el reproductor). El
         * progreso sigue en `kharo.ejercicios.v1`: { veces, mejor, ultima, logrado }.
         * La biblioteca se ordena por objetivo (las rutas de EJ.ruta) o por familia. */
        const estadoEj = (p) => (p && p.logrado ? "logrado" : p && p.veces ? "tocado" : "nuevo");
        const ORDEN_CLAVE = "kharo.ejercicios.orden";

        function TarjetaEjercicio({ ej, progreso, onAbrir, paso, corta }) {
            const fam = familiaEj(ej.familia);
            const est = BC.estilo(ej.banda.estilo);
            const tonos = !ej.banda.tonos || ej.banda.tonos === "fijo" ? `en ${NOTAS_EJ[ej.banda.tono || 0]}` : EJ.NOMBRE_TONOS[ej.banda.tonos].toLowerCase();
            const estado = estadoEj(progreso);
            return (
                <button type="button" class={`k18-tarjeta k20-tarjeta--${estado}`} style={{ "--k18-f": fam.color }} onClick={() => onAbrir(ej.id)}>
                    <span class="k18-tarjeta__cab">
                        <span>{paso ? <b class="k20-paso" aria-label={`Paso ${paso}`}>{paso}</b> : null}{fam.nombre}</span>
                        <span class="k18-nivel" aria-label={`Nivel ${NIVELES_EJ[ej.nivel].toLowerCase()}`}>{[1, 2, 3].map(n => <i key={n} class={n <= ej.nivel ? "on" : ""} />)}</span>
                    </span>
                    <span class="k18-tarjeta__titulo">{ej.titulo}</span>
                    {!corta && <span class="k18-tarjeta__obj">{ej.objetivo}</span>}
                    <span class="k18-tarjeta__meta">{est.nombre} · {ej.banda.tempo} BPM · {tonos}</span>
                    {!corta && <span class="k18-tarjeta__meta">{EJ.resumenVista(ej)}</span>}
                    {estado === "logrado" && <span class="k20-estado k20-estado--logrado">✓ Lo tienes{progreso.mejor ? ` · ${progreso.mejor} BPM` : ""}</span>}
                    {estado === "tocado" && <span class="k20-estado">{progreso.veces} {progreso.veces === 1 ? "vez" : "veces"} · mejor {progreso.mejor} BPM</span>}
                </button>
            );
        }

        // Un segmento por ejercicio: lima = logrado, gris = tocado.
        function Escalera({ lista, progreso }) {
            const logrados = lista.filter(x => estadoEj(progreso[x.id]) === "logrado").length;
            return (
                <React.Fragment>
                    <span class="k20-escalera" aria-hidden="true">{lista.map(x => <i key={x.id} class={estadoEj(progreso[x.id])} />)}</span>
                    <span class="k20-cuenta">{logrados} de {lista.length}</span>
                </React.Fragment>
            );
        }

        function BibliotecaEjercicios({ bases, afinacion, instrumento, banda, onAviso }) {
            const [abierto, setAbierto] = useState(null);          // { id, meta }
            const [orden, setOrdenCrudo] = useState(() => { try { return localStorage.getItem(ORDEN_CLAVE) === "familia" ? "familia" : "objetivo"; } catch (e) { return "objetivo"; } });
            const [grupo, setGrupo] = useState("todas");
            const [nivel, setNivel] = useState(0);
            const [pendientes, setPendientes] = useState(false);
            const [busca, setBusca] = useState("");
            const [progreso, setProgreso] = useState(cargarProgresoEj);
            const setOrden = (o) => { setOrdenCrudo(o); setGrupo("todas"); try { localStorage.setItem(ORDEN_CLAVE, o); } catch (e) {} };
            const cambiar = (id, hacer) => setProgreso(prev => {
                const sig = { ...prev, [id]: hacer(prev[id] || { veces: 0, mejor: 0 }) };
                guardarProgresoEj(sig);
                return sig;
            });
            const terminado = (id) => (tempo) => {
                cambiar(id, viejo => ({ ...viejo, veces: viejo.veces + 1, mejor: Math.max(viejo.mejor, tempo), ultima: Date.now() }));
                if (onAviso) onAviso(`Guardado: ${tempo} BPM`);
            };
            const logrado = (id) => !!(progreso[id] && progreso[id].logrado);
            const alternarLogro = (id) => {
                const ya = logrado(id);
                cambiar(id, viejo => { const n = { ...viejo, ultima: Date.now() }; if (ya) delete n.logrado; else n.logrado = Date.now(); return n; });
                if (onAviso) onAviso(ya ? "Marca quitada" : "Logrado. A por el siguiente.");
            };
            const meta = (id) => EJ.METAS.find(m => m.id === id);
            const abrir = (metaId) => (id) => setAbierto({ id, meta: metaId || EJ.metaPrincipal(EJ.BIBLIOTECA.find(x => x.id === id)) });

            const ej = abierto ? EJ.BIBLIOTECA.find(x => x.id === abierto.id) : null;
            if (ej) {
                const m = meta(abierto.meta) || meta(EJ.metaPrincipal(ej));
                const r = EJ.ruta(m.id), pos = r.findIndex(x => x.id === ej.id);
                const camino = { meta: m, pos: pos + 1, total: r.length, anterior: r[pos - 1] || null, siguiente: r[pos + 1] || null, proximo: EJ.siguiente(ej, logrado, m.id) };
                return <ReproductorEjercicio key={ej.id} ej={ej} bases={bases} afinacion={afinacion} instrumento={instrumento} banda={banda}
                                             progreso={progreso[ej.id]} alTerminar={terminado(ej.id)} onVolver={() => setAbierto(null)}
                                             camino={camino} onIr={(id) => setAbierto({ id, meta: m.id })} onLogro={() => alternarLogro(ej.id)} />;
            }

            const aguja = busca.trim().toLowerCase();
            const texto = (x) => `${x.titulo} ${x.objetivo} ${familiaEj(x.familia).nombre} ${BC.estilo(x.banda.estilo).nombre} ${EJ.progresionDe(x).nombre}`.toLowerCase();
            const pasa = (x) => (!nivel || x.nivel === nivel) && (!pendientes || !logrado(x.id)) && (!aguja || texto(x).includes(aguja));

            // Los grupos que se pintan: { id, nombre, sub, color, todos (para la cuenta), lista (lo que pasa el filtro), numerada }
            let grupos;
            if (orden === "familia") {
                grupos = EJ.FAMILIAS.filter(f => grupo === "todas" || grupo === f.id).map(f => {
                    const todos = EJ.BIBLIOTECA.filter(x => x.familia === f.id);
                    return { id: f.id, nombre: f.nombre, sub: f.sub, color: f.color, todos, lista: todos.filter(pasa) };
                });
            } else if (grupo === "todas") {
                grupos = EJ.METAS.map(m => {
                    const todos = EJ.ruta(m.id, true), completa = EJ.ruta(m.id);
                    return { id: m.id, nombre: m.nombre, sub: m.sub, todos: completa, lista: todos.filter(pasa), completa: completa.length > todos.length ? completa.length : 0, meta: m.id };
                });
            } else {
                const m = meta(grupo), todos = EJ.ruta(m.id);
                grupos = [{ id: m.id, nombre: m.nombre, sub: m.sub, todos, lista: todos.filter(pasa), numerada: true, meta: m.id }];
            }
            const filtrando = !!(aguja || nivel || pendientes);
            const visibles = grupos.filter(g => g.lista.length || (g.completa && !filtrando));

            // «Sigue por aquí»: lo último sin lograr, su siguiente escalón y otro a medias.
            const tocados = EJ.BIBLIOTECA.filter(x => progreso[x.id] && progreso[x.id].ultima).sort((a, b) => progreso[b.id].ultima - progreso[a.id].ultima);
            let sugeridos = [];
            if (!tocados.length) sugeridos = EJ.INICIO.map(id => ({ ej: EJ.BIBLIOTECA.find(x => x.id === id), nota: meta(EJ.metaPrincipal(EJ.BIBLIOTECA.find(x => x.id === id))).nombre })).filter(s => s.ej);
            else {
                const ultimo = tocados[0], mas = (e, nota) => { if (e && !sugeridos.some(s => s.ej.id === e.id)) sugeridos.push({ ej: e, nota }); };
                if (!logrado(ultimo.id)) mas(ultimo, "Lo último que tocaste");
                mas(EJ.siguiente(ultimo, logrado), logrado(ultimo.id) ? "El siguiente escalón" : "Después");
                mas(tocados.find(x => !logrado(x.id) && x.id !== ultimo.id), "A medias");
                EJ.INICIO.forEach(id => { if (sugeridos.length < 3 && !progreso[id]) mas(EJ.BIBLIOTECA.find(x => x.id === id), "Para variar"); });
                sugeridos = sugeridos.slice(0, 3);
            }
            const nLogrados = EJ.BIBLIOTECA.filter(x => logrado(x.id)).length;
            const nTocados = EJ.BIBLIOTECA.filter(x => estadoEj(progreso[x.id]) === "tocado").length;

            return (
                <div class="k18-bib">
                    <header class="k18-bib__cab">
                        <div>
                            <h2 class="k18-bib__titulo">Ejercicios con banda</h2>
                            <p class="k18-bib__sub">Elige uno, dale ▶ y toca encima. {EJ.BIBLIOTECA.length} ejercicios{nLogrados ? ` · ${nLogrados} logrados` : ""}{nTocados ? ` · ${nTocados} a medias` : ""}.</p>
                        </div>
                        <div class="k-tabs" role="group" aria-label="Ordenar la biblioteca">
                            <button type="button" class={`k-tab${orden === "objetivo" ? " k-tab--active" : ""}`} aria-pressed={orden === "objetivo"} onClick={() => setOrden("objetivo")}>Por objetivo</button>
                            <button type="button" class={`k-tab${orden === "familia" ? " k-tab--active" : ""}`} aria-pressed={orden === "familia"} onClick={() => setOrden("familia")}>Por familia</button>
                        </div>
                    </header>

                    {!filtrando && grupo === "todas" && sugeridos.length > 0 && (
                        <section class="k20-sigue" aria-label={tocados.length ? "Sigue por aquí" : "Empieza por aquí"}>
                            <h3 class="k20-sigue__titulo">{tocados.length ? "Sigue por aquí" : "Empieza por aquí"} <span>{tocados.length ? "Lo que dejaste a medias y lo que toca después." : "Cuatro que salen a la primera, uno de cada cosa."}</span></h3>
                            <div class="k20-sigue__fila">
                                {sugeridos.map(s => (
                                    <div key={s.ej.id} class="k20-sigue__hueco">
                                        <span class="k20-sigue__nota">{s.nota}</span>
                                        <TarjetaEjercicio ej={s.ej} progreso={progreso[s.ej.id]} onAbrir={abrir()} corta />
                                    </div>
                                ))}
                            </div>
                        </section>
                    )}

                    <div class="k20-barra">
                        <label class="k20-busca">
                            <Icono nombre="buscar" tam={16} />
                            <input type="search" value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Buscar: blues, drop 2, bossa…" aria-label="Buscar ejercicios" />
                        </label>
                        <label class="k20-pendientes">
                            <input type="checkbox" checked={pendientes} onChange={(e) => setPendientes(e.target.checked)} />
                            <span>Solo pendientes</span>
                        </label>
                        <span class="k20-barra__hueco" />
                        <div class="k-tabs k18-niveles" role="group" aria-label="Nivel">
                            {[0, 1, 2, 3].map(n => (
                                <button key={n} type="button" class={`k-tab${nivel === n ? " k-tab--active" : ""}`} aria-pressed={nivel === n} onClick={() => setNivel(n)}>{n ? NIVELES_EJ[n] : "Todos"}</button>
                            ))}
                        </div>
                    </div>
                    <nav class="k18-familias" aria-label={orden === "familia" ? "Familias" : "Objetivos"}>
                        <button type="button" class={`k18-familia${grupo === "todas" ? " k18-familia--on" : ""}`} aria-pressed={grupo === "todas"} onClick={() => setGrupo("todas")}>{orden === "familia" ? "Todas" : "Todos"}</button>
                        {orden === "familia" ? EJ.FAMILIAS.map(f => (
                            <button key={f.id} type="button" class={`k18-familia${grupo === f.id ? " k18-familia--on" : ""}`} aria-pressed={grupo === f.id} style={{ "--k18-f": f.color }} onClick={() => setGrupo(f.id)}>
                                <i />{f.nombre}<small>{EJ.BIBLIOTECA.filter(x => x.familia === f.id).length}</small>
                            </button>
                        )) : EJ.METAS.map(m => (
                            <button key={m.id} type="button" class={`k18-familia k20-meta-chip${grupo === m.id ? " k18-familia--on" : ""}`} aria-pressed={grupo === m.id} title={m.sub} onClick={() => setGrupo(m.id)}>
                                {m.nombre}<small>{EJ.ruta(m.id).length}</small>
                            </button>
                        ))}
                    </nav>

                    <div class="k18-bib__cuerpo">
                        {visibles.map(g => (
                            <section key={g.id} class="k18-grupo" aria-label={g.nombre}>
                                <div class="k20-grupo__cab">
                                    <h3 class="k18-grupo__titulo" style={g.color ? { "--k18-f": g.color } : null}>{g.color ? <i /> : null}{g.nombre} <span>{g.sub}</span></h3>
                                    <Escalera lista={g.todos} progreso={progreso} />
                                    {g.completa ? <button type="button" class="k-btn k-btn--ghost k20-ruta-completa" onClick={() => setGrupo(g.id)}>Ver la ruta entera · {g.completa}</button> : null}
                                </div>
                                <div class="k18-rejilla">
                                    {g.lista.map((x, k) => (
                                        <React.Fragment key={x.id}>
                                            {g.numerada && (k === 0 || g.lista[k - 1].nivel !== x.nivel) && <p class="k20-nivel-rotulo">{NIVELES_EJ[x.nivel]}</p>}
                                            <TarjetaEjercicio ej={x} progreso={progreso[x.id]} onAbrir={abrir(g.meta)} paso={g.numerada ? g.todos.indexOf(x) + 1 : 0} />
                                        </React.Fragment>
                                    ))}
                                </div>
                            </section>
                        ))}
                        {!visibles.length && <p class="k18-pista" style={{ marginTop: 40 }}>{aguja ? `Nada con «${busca.trim()}». Prueba con un estilo, una progresión o una familia.` : pendientes ? "No queda nada pendiente con ese filtro." : "No hay ejercicios de ese nivel aquí."}</p>}
                        <div class="k18-crear" aria-disabled="true">
                            <b>Crea los tuyos</b>
                            <span>Muy pronto: con la misma receta que estos (una progresión, sus tonos y lo que enseña el mástil). Mientras tanto, tus fichas de técnica siguen en «Mis fichas».</span>
                        </div>
                    </div>
                </div>
            );
        }
