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

        /* 0.24 · El color de cada familia y de cada objetivo, en planos del
         * sistema (wireframe aprobado el 2026-11-29). Llega como variable (--c). */
        const PLANO_FAMILIA = { drops: "hierba", triadas: "azul", arpegios: "morado", guias: "amarillo", escalas: "cian", ritmo: "coral", oido: "verde" };
        const PLANO_META = {
            "control-melodico": "morado", "acompanamiento": "azul", "conduccion-voces": "lavanda", "mapa-mastil": "cian",
            "doce-tonos": "rojo", "oido-armonico": "verde", "ritmo-groove": "coral", "vocabulario-estilo": "rosa",
            "memoria": "celeste", "tecnica": "naranja"
        };
        const planoFamilia = (id) => PLANO_FAMILIA[id] || "claro";
        const colorPlano = (p) => ({ "--c": `var(--plano-${p})` });

        /* El rasgueo: una casilla por corchea (o semicorchea), con su cuenta
         * encima. La que suena se llena de tinta (el lima es del atril). */
        const CUENTA_8 = ["1", "y", "2", "y", "3", "y", "4", "y"];
        const CUENTA_16 = ["1", "e", "y", "a", "2", "e", "y", "a", "3", "e", "y", "a", "4", "e", "y", "a"];
        const FLECHA = { D: "↓", U: "↑", x: "", ".": "" };
        function VistaRitmo({ patron, sub, pulso }) {
            const casillas = patron.split("");
            const cuenta = sub === 4 ? CUENTA_16 : CUENTA_8;
            const ahora = pulso === null ? -1 : Math.floor((((pulso % 4) + 4) % 4) * sub + 1e-6);
            return (
                <div class="ks-rasgueo ej-rasgueo" style={{ "--n": casillas.length }} role="img"
                     aria-label={`Rasgueo: ${casillas.map(x => ({ D: "abajo", U: "arriba", x: "apagado", ".": "nada" })[x]).join(", ")}`}>
                    {casillas.map((x, k) => (
                        <span key={"c" + k} class={`ks-rasgueo__pulso${k % sub === 0 ? " ks-rasgueo__pulso--tiempo" : ""}`}>{cuenta[k % cuenta.length]}</span>
                    ))}
                    {casillas.map((x, k) => (
                        <span key={k} class={`ks-golpe${x === "x" ? " ks-golpe--silencio" : x === "." ? " ks-golpe--nada" : ""}${k === ahora ? " ej-golpe--ahora" : ""}`}>{FLECHA[x] || ""}</span>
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
            const [hoja, setHoja] = useState(false);       // la pedalera como hoja (teléfono)
            const fam = familiaEj(ej.familia);
            const v = ej.vista;
            const { plan, vistas, pos } = r;
            const i = r.i !== null ? r.i : Math.min(foco, plan.acordes.length - 1);
            const info = plan.info[i];
            const desdeGrupo = i - info.k;                  // el primer acorde de esta pasada
            const grupo = plan.acordes.slice(desdeGrupo, desdeGrupo + plan.n);
            const acorde = plan.acordes[i];
            const despues = plan.acordes[(i + 1) % plan.acordes.length];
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
            const conAyuda = !["ritmo", "oido"].includes(v.tipo);
            const vuelta = Math.max(1, Math.round(plan.pulsos * 60 / r.tempo));
            const formacion = (BC.FORMACIONES.find(f => f.id === ej.banda.formacion) || BC.FORMACIONES[0]).nombre.toLowerCase();
            const tono = tonosFijos
                ? { etiqueta: "Tono", texto: `en ${NOTAS_EJ[r.tono]}`, menos: () => r.setTono(t => (t + 11) % 12), mas: () => r.setTono(t => (t + 1) % 12) }
                : ej.banda.tonos === "azar" ? null
                : { etiqueta: "Tono de partida (de cuarta en cuarta)", texto: `desde ${NOTAS_EJ[r.tono]}`, menos: () => r.setTono(t => (t + 7) % 12), mas: () => r.setTono(t => (t + 5) % 12) };

            return (
                <div class="k14 k14--pedalera ej ej--uno" style={colorPlano(planoFamilia(ej.familia))}>
                    <section class="k14-mesa ej-mesa" aria-label="El ejercicio">
                        <div class="ej-mesa__cabeza">
                            <KsBoton variante="fantasma" className="ej-volver" onClick={() => { r.parar(); onVolver(); }}>
                                <Icono nombre="atras" tam={16} /> ejercicios
                            </KsBoton>
                            <h2 class="ks-titulo">{ej.titulo}</h2>
                            <span class="ej-familia"><i class="ks-muestra" />{fam.nombre} · {NIVELES_EJ[ej.nivel].toLowerCase()}</span>
                            <KsIconoBoton etiqueta="Abrir la pedalera" className="k14-solo-movil ej-abrir" onClick={() => setHoja(true)}>
                                <Icono nombre="panel" tam={18} />
                            </KsIconoBoton>
                        </div>
                        <p class="ej-objetivo">{ej.objetivo}</p>

                        <div class="ej-rep">
                            {/* Lo que suena, en grande: el acorde, su grado y el que viene. */}
                            <div class="ej-ahora">
                                <span class="ks-rot">{r.sonando ? "suena" : "empieza por"}</span>
                                <span class={`ks-titulo ks-titulo--cifra ks-cifrado ej-ahora__acorde${revelado ? "" : " ej-ahora__acorde--oculto"}`}>{revelado ? acorde.simbolo : "?"}</span>
                                <span class="ej-ahora__grado">{revelado ? acorde.grado : r.sonando ? "¿qué grado es?" : "dale ▶ y escucha"}</span>
                                {v.tipo !== "oido" && despues && (
                                    <span class="ej-ahora__sigue"><b class="ks-cifrado">{despues.simbolo}</b> después</span>
                                )}
                                <button type="button" class="ks-pegatina ej-pegatina" onClick={r.alternar} aria-label={r.sonando ? "Parar (espacio)" : "Tocar con la banda (espacio)"}>
                                    <b>{r.sonando ? "■" : "▶"}</b><span>{r.sonando ? "parar" : "tocar"}</span>
                                </button>
                            </div>

                            <div class="ej-centro">
                                {/* El atril de esta pasada: cada acorde mide lo que dura. El que suena, lima. */}
                                <div class="ej-atril">
                                    {lineas.map((linea, li) => (
                                        <div key={li} class="ej-atril__linea">
                                            {linea.map(k => {
                                                const a = grupo[k], idx = desdeGrupo + k, on = idx === i;
                                                const visto = v.tipo !== "oido" || (r.sonando && (idx < i || (on && revelado)));
                                                const avance = on && enAcorde !== null ? Math.max(0, Math.min(1, (enAcorde + 0.25) / a.pulsos)) : 0;
                                                return (
                                                    <button key={k} type="button" class={`ej-atril__acorde${on ? (r.sonando ? " ej-atril__acorde--suena" : " ej-atril__acorde--elegido") : ""}`}
                                                            style={{ "--pulsos": a.pulsos, "--avance": avance }}
                                                            onClick={() => { if (!r.sonando) { setFoco(idx); } }} disabled={r.sonando}
                                                            aria-label={visto ? `${a.simbolo}, ${a.grado}` : "Acorde escondido"}>
                                                        <span class="ks-cifrado ej-atril__nombre">{visto ? a.simbolo : "?"}</span>
                                                        <small>{visto ? a.grado : "·"}</small>
                                                        <span class="ej-atril__avance" aria-hidden="true" />
                                                    </button>
                                                );
                                            })}
                                        </div>
                                    ))}
                                </div>

                                {v.tipo === "ritmo" ? (
                                    <div class="ej-vista">
                                        <VistaRitmo patron={v.patron} sub={v.sub} pulso={pos && pos.pulso >= 0 ? pos.pulso : null} />
                                        <p class="ej-pista">↓ abajo · ↑ arriba · × apagado · vacío: la mano pasa sin tocar</p>
                                    </div>
                                ) : v.tipo === "oido" ? (
                                    <p class="ej-vista ej-pista">El nombre aparece en el último pulso de cada acorde.</p>
                                ) : falta ? (
                                    <p class="ej-vista ej-pista">Este ejercicio necesita más cuerdas que las de tu instrumento.</p>
                                ) : (
                                    <div class="ej-vista">
                                        <div class="ej-mastil">
                                            <DiagramaKharo escena={escenaEjercicio({ ej, vista: vistas[i], siguiente: vistas[(i + 1) % vistas.length], nivel, numStrings, afinacion, hasta, etiquetas })} />
                                        </div>
                                        <p class="ej-pista">{nivel === 3 ? "De memoria: el mástil ya no enseña nada." : nivel === 2 ? "Solo el bajo." : pista}</p>
                                        {r.ayuda === "apaga" && (
                                            <ol class="ej-escalones" aria-label="La ayuda del mástil se apaga cada dos vueltas">
                                                {ESCALONES_AYUDA.map((n, k) => <li key={k} class={k === r.nivel ? "ej-escalones--ahora" : k < r.nivel ? "ej-escalones--hecho" : ""} aria-current={k === r.nivel ? "step" : null}>{n.toLowerCase()}</li>)}
                                                <li class="ej-escalones__nota">{r.nivel < 3 ? `Cada dos vueltas, un escalón menos. ${r.sonando ? `Faltan ${2 - (Math.floor(r.vueltasProg) % 2)} para el siguiente.` : ""}` : "Ya vas sin ayuda. «Ver» la enseña un momento."}</li>
                                            </ol>
                                        )}
                                    </div>
                                )}

                                <ol class="ej-pasos" aria-label="Cómo se hace">
                                    {ej.pasos.map((p, k) => <li key={k}><b>{k + 1}</b><span>{p}</span></li>)}
                                </ol>
                                <p class="ej-porque"><span class="ks-rot">por qué</span>{ej.porque}</p>
                            </div>
                        </div>
                    </section>

                    {/* La pedalera: el logro, la banda y la ayuda. */}
                    <aside class={`k14-pedalera ej-pedalera${hoja ? " k14-pedalera--abierta" : ""}`} aria-label="Pedalera del ejercicio">
                        <div class="ej-pedalera__cabeza">
                            <div>
                                <h2 class="ks-titulo">Pedalera</h2>
                                <span class="ks-rot">{camino && camino.total > 1 ? `${camino.meta.nombre} · ${camino.pos} de ${camino.total}` : fam.nombre}</span>
                            </div>
                            <KsIconoBoton etiqueta="Cerrar la pedalera" className="k14-solo-movil" onClick={() => setHoja(false)}><Icono nombre="cerrar" tam={18} /></KsIconoBoton>
                        </div>
                        <div class="ej-pedales">
                            {ej.logro && (
                                <KsPedal nombre={logrado ? "Lo tienes" : "Lo tienes cuando"} color={planoFamilia(ej.familia)}
                                         pisador={<KsPisador etiqueta={logrado ? "quitar la marca" : "lo tengo"} encendido={logrado} onPisar={onLogro} />}>
                                    <p class="ej-logro">{ej.logro}</p>
                                    {logrado && camino && camino.proximo && (
                                        <div class="ks-fila-pedal">
                                            <KsBoton variante="fantasma" className="ej-siguiente" onClick={() => onIr(camino.proximo.id)}>el siguiente escalón: {camino.proximo.titulo} →</KsBoton>
                                        </div>
                                    )}
                                </KsPedal>
                            )}

                            <KsPedal nombre="Banda" sub={`${BC.estilo(ej.banda.estilo).nombre.toLowerCase()} · ${formacion}`} color="fucsia">
                                <div class="ks-fila-pedal">
                                    <KsPantalla etiqueta="Visor de la banda" valor={visor} />
                                </div>
                                <div class="ks-fila-pedal">
                                    {tono ? (
                                        <KsPantalla etiqueta={tono.etiqueta} valor={tono.texto}
                                                    onAnterior={r.sonando ? undefined : tono.menos} onSiguiente={r.sonando ? undefined : tono.mas} />
                                    ) : (
                                        <KsBoton disabled={r.sonando} onClick={r.nuevaTanda}>otros tonos</KsBoton>
                                    )}
                                </div>
                                <KsFilaMandos>
                                    <KsPerilla etiqueta="tempo" valor={r.tempo} min={40} max={260} paso={4} formato={(t) => `${t} bpm`} onCambio={(t) => r.setTempo(t)} />
                                </KsFilaMandos>
                                {ej.tempoMeta && (
                                    <KsInterruptor etiqueta={`subir el tempo hasta ${ej.tempoMeta.hasta}`} valor={r.subir} onCambio={r.setSubir} />
                                )}
                                <p class="ej-datos">
                                    {tonosFijos ? `en ${NOTAS_EJ[r.tono]}` : EJ.NOMBRE_TONOS[ej.banda.tonos].toLowerCase()} · una vuelta, {vuelta} s
                                    {progreso ? ` · hecho ${progreso.veces} ${progreso.veces === 1 ? "vez" : "veces"}, mejor ${progreso.mejor} bpm` : ""}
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
                        </div>
                        {camino && camino.total > 1 && (
                            <nav class="ej-camino" aria-label={`Ruta: ${camino.meta.nombre}`}>
                                <KsBoton variante="fantasma" disabled={!camino.anterior} onClick={() => onIr(camino.anterior.id)} title={camino.anterior ? camino.anterior.titulo : ""}>← anterior</KsBoton>
                                <KsBoton variante="fantasma" disabled={!camino.siguiente} onClick={() => onIr(camino.siguiente.id)} title={camino.siguiente ? camino.siguiente.titulo : ""}>siguiente →</KsBoton>
                            </nav>
                        )}
                    </aside>
                    {hoja && <div class="k14-velo k14-solo-movil" onClick={() => setHoja(false)} aria-hidden="true" />}
                </div>
            );
        }

        /* --- 0.20 · La biblioteca, pulida (0.24: con el sistema) ---------------------
         * Cada ejercicio tiene un estado: nuevo, tocado (se le ha dado ▶ al menos
         * una vuelta) o logrado (se marcó «Lo tengo» en el reproductor). El
         * progreso sigue en `kharo.ejercicios.v1`: { veces, mejor, ultima, logrado }.
         * La biblioteca se ordena por objetivo (las rutas de EJ.ruta) o por familia. */
        const estadoEj = (p) => (p && p.logrado ? "logrado" : p && p.veces ? "tocado" : "nuevo");
        const ORDEN_CLAVE = "kharo.ejercicios.orden";
        const tonosEj = (ej) => !ej.banda.tonos || ej.banda.tonos === "fijo" ? `en ${NOTAS_EJ[ej.banda.tono || 0]}` : EJ.NOMBRE_TONOS[ej.banda.tonos].toLowerCase();

        // Un ejercicio en la lista: una franja de su color, el título, una frase y los datos.
        function FilaEjercicio({ ej, progreso, onAbrir, paso }) {
            const fam = familiaEj(ej.familia);
            const estado = estadoEj(progreso);
            return (
                <button type="button" class={`ej-fila ej-fila--${estado}`} style={colorPlano(planoFamilia(ej.familia))} onClick={() => onAbrir(ej.id)}>
                    <i aria-hidden="true" />
                    <span class="ej-fila__texto">
                        <b>{paso ? <span class="ej-fila__paso" aria-label={`Paso ${paso}`}>{paso}</span> : null}{ej.titulo}</b>
                        <span class="ej-fila__obj">{ej.objetivo}</span>
                        <small>{fam.nombre} · {NIVELES_EJ[ej.nivel].toLowerCase()} · {BC.estilo(ej.banda.estilo).nombre} · {ej.banda.tempo} bpm · {tonosEj(ej)}</small>
                    </span>
                    {estado === "logrado" && <span class="ej-fila__estado">✓ lo tienes{progreso.mejor ? ` · ${progreso.mejor}` : ""}</span>}
                    {estado === "tocado" && <span class="ej-fila__estado">{progreso.veces} {progreso.veces === 1 ? "vez" : "veces"} · {progreso.mejor}</span>}
                </button>
            );
        }

        // «Empieza por aquí»: un bloque plano del color de su familia, con el título grande en tinta.
        function BloqueEjercicio({ ej, nota, onAbrir }) {
            return (
                <button type="button" class="ej-bloque" style={colorPlano(planoFamilia(ej.familia))} onClick={() => onAbrir(ej.id)}>
                    <small>{nota}</small>
                    <b>{ej.titulo}</b>
                    <span>{BC.estilo(ej.banda.estilo).nombre} · {ej.banda.tempo} · {tonosEj(ej)}</span>
                </button>
            );
        }

        // La escalera: un paso por ejercicio; tinta = logrado, gris = tocado.
        function Escalera({ lista, progreso }) {
            const logrados = lista.filter(x => estadoEj(progreso[x.id]) === "logrado").length;
            return (
                <span class="ks-escalera ej-escalera">
                    <span class="ks-escalera__pasos" aria-hidden="true">{lista.map(x => <i key={x.id} class={`ks-escalera__paso ej-paso--${estadoEj(progreso[x.id])}`} />)}</span>
                    <span class="ej-cuenta">{logrados} de {lista.length}</span>
                </span>
            );
        }

        function BibliotecaEjercicios({ bases, afinacion, instrumento, banda, onAviso, onFichas }) {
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

            // Los grupos que se pintan: { id, nombre, sub, plano, todos (para la cuenta), lista (lo que pasa el filtro), numerada }
            let grupos;
            if (orden === "familia") {
                grupos = EJ.FAMILIAS.filter(f => grupo === "todas" || grupo === f.id).map(f => {
                    const todos = EJ.BIBLIOTECA.filter(x => x.familia === f.id);
                    return { id: f.id, nombre: f.nombre, sub: f.sub, plano: planoFamilia(f.id), todos, lista: todos.filter(pasa) };
                });
            } else if (grupo === "todas") {
                grupos = EJ.METAS.map(m => {
                    const todos = EJ.ruta(m.id, true), completa = EJ.ruta(m.id);
                    return { id: m.id, nombre: m.nombre, sub: m.sub, plano: PLANO_META[m.id], todos: completa, lista: todos.filter(pasa), completa: completa.length > todos.length ? completa.length : 0, meta: m.id };
                });
            } else {
                const m = meta(grupo), todos = EJ.ruta(m.id);
                grupos = [{ id: m.id, nombre: m.nombre, sub: m.sub, plano: PLANO_META[m.id], todos, lista: todos.filter(pasa), numerada: true, meta: m.id }];
            }
            const filtrando = !!(aguja || nivel || pendientes);
            const visibles = grupos.filter(g => g.lista.length || (g.completa && !filtrando));

            // «Sigue por aquí»: lo último sin lograr, su siguiente escalón y otro a medias.
            const tocados = EJ.BIBLIOTECA.filter(x => progreso[x.id] && progreso[x.id].ultima).sort((a, b) => progreso[b.id].ultima - progreso[a.id].ultima);
            let sugeridos = [];
            if (!tocados.length) sugeridos = EJ.INICIO.map(id => EJ.BIBLIOTECA.find(x => x.id === id)).filter(Boolean).map(e => ({ ej: e, nota: familiaEj(e.familia).nombre }));
            else {
                const ultimo = tocados[0], mas = (e, nota) => { if (e && !sugeridos.some(s => s.ej.id === e.id)) sugeridos.push({ ej: e, nota }); };
                if (!logrado(ultimo.id)) mas(ultimo, "Lo último que tocaste");
                mas(EJ.siguiente(ultimo, logrado), logrado(ultimo.id) ? "El siguiente escalón" : "Después");
                mas(tocados.find(x => !logrado(x.id) && x.id !== ultimo.id), "A medias");
                EJ.INICIO.forEach(id => { if (sugeridos.length < 4 && !progreso[id]) mas(EJ.BIBLIOTECA.find(x => x.id === id), "Para variar"); });
                sugeridos = sugeridos.slice(0, 4);
            }
            const nLogrados = EJ.BIBLIOTECA.filter(x => logrado(x.id)).length;
            const nTocados = EJ.BIBLIOTECA.filter(x => estadoEj(progreso[x.id]) === "tocado").length;
            const filtros = orden === "familia"
                ? EJ.FAMILIAS.map(f => ({ id: f.id, nombre: f.nombre, plano: planoFamilia(f.id), n: EJ.BIBLIOTECA.filter(x => x.familia === f.id).length }))
                : EJ.METAS.map(m => ({ id: m.id, nombre: m.nombre, plano: PLANO_META[m.id], n: EJ.ruta(m.id).length, ayuda: m.sub }));

            return (
                <div class="ej ej-bib">
                    <header class="ej-bib__cabeza">
                        <h2 class="ks-titulo">Ejercicios</h2>
                        <p class="ej-bib__sub">{EJ.BIBLIOTECA.length} ejercicios con banda{nLogrados ? ` · ${nLogrados} logrados` : ""}{nTocados ? ` · ${nTocados} a medias` : ""}. Elige uno, dale ▶ y toca encima.</p>
                        <div class="ej-bib__acciones">
                            <label class="ej-busca">
                                <Icono nombre="buscar" tam={16} />
                                <input class="ks-campo" type="search" value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Busca: blues, drop 2, bossa…" aria-label="Buscar ejercicios" />
                            </label>
                            {onFichas && (
                                <KsSegmentado etiqueta="Ejercicios" valor="biblioteca" onCambio={(id) => { if (id === "fichas") onFichas(); }}
                                              opciones={[{ id: "biblioteca", label: "biblioteca" }, { id: "fichas", label: "mis fichas" }]} />
                            )}
                        </div>
                    </header>

                    {!filtrando && grupo === "todas" && sugeridos.length > 0 && (
                        <section class="ej-empieza" aria-label={tocados.length ? "Sigue por aquí" : "Empieza por aquí"}>
                            <span class="ks-rot">{tocados.length ? "sigue por aquí" : "empieza por aquí"}</span>
                            <div class="ej-empieza__fila">
                                {sugeridos.map(s => <BloqueEjercicio key={s.ej.id} ej={s.ej} nota={s.nota} onAbrir={abrir()} />)}
                            </div>
                        </section>
                    )}

                    <div class="ej-filtros">
                        <KsSegmentado etiqueta="Ordenar la biblioteca" valor={orden} onCambio={setOrden}
                                      opciones={[{ id: "objetivo", label: "por objetivo" }, { id: "familia", label: "por familia" }]} />
                        <KsSegmentado etiqueta="Nivel" valor={nivel} onCambio={setNivel}
                                      opciones={[0, 1, 2, 3].map(n => ({ id: n, label: n ? NIVELES_EJ[n].toLowerCase() : "todos" }))} />
                        <button type="button" class="ej-filtro" aria-pressed={pendientes} onClick={() => setPendientes(!pendientes)}>solo pendientes</button>
                    </div>
                    <nav class="ej-filtros ej-filtros--grupos" aria-label={orden === "familia" ? "Familias" : "Objetivos"}>
                        <button type="button" class="ej-filtro" aria-pressed={grupo === "todas"} onClick={() => setGrupo("todas")}>{orden === "familia" ? "todas" : "todos"}</button>
                        {filtros.map(f => (
                            <button key={f.id} type="button" class="ej-filtro" aria-pressed={grupo === f.id} title={f.ayuda} onClick={() => setGrupo(f.id)}>
                                <i class="ks-muestra" style={colorPlano(f.plano)} />{f.nombre.toLowerCase()}<small>{f.n}</small>
                            </button>
                        ))}
                    </nav>

                    <div class="ej-bib__cuerpo">
                        {visibles.map(g => (
                            <section key={g.id} class="ej-grupo" aria-label={g.nombre}>
                                <h3 class="ej-grupo__titulo">
                                    {g.plano && <i class="ks-muestra" style={colorPlano(g.plano)} />}
                                    <span class="ej-grupo__nombre">{g.nombre}</span>
                                    <span class="ej-grupo__sub">{g.sub}</span>
                                    <Escalera lista={g.todos} progreso={progreso} />
                                </h3>
                                <div class="ej-lista">
                                    {g.lista.map((x, k) => (
                                        <React.Fragment key={x.id}>
                                            {g.numerada && (k === 0 || g.lista[k - 1].nivel !== x.nivel) && <span class="ks-rot ej-lista__nivel">{NIVELES_EJ[x.nivel].toLowerCase()}</span>}
                                            <FilaEjercicio ej={x} progreso={progreso[x.id]} onAbrir={abrir(g.meta)} paso={g.numerada ? g.todos.indexOf(x) + 1 : 0} />
                                        </React.Fragment>
                                    ))}
                                </div>
                                {g.completa ? <KsBoton variante="fantasma" className="ej-ruta" onClick={() => setGrupo(g.id)}>ver la ruta entera · {g.completa}</KsBoton> : null}
                            </section>
                        ))}
                        {!visibles.length && <p class="ej-vacio">{aguja ? `Nada con «${busca.trim()}». Prueba con un estilo, una progresión o una familia.` : pendientes ? "No queda nada pendiente con ese filtro." : "No hay ejercicios de ese nivel aquí."}</p>}
                        <div class="ej-crear" aria-disabled="true">
                            <b>Crea los tuyos</b>
                            <span>Muy pronto: con la misma receta que estos (una progresión, sus tonos y lo que enseña el mástil). Mientras tanto, tus fichas de técnica siguen en «Mis fichas».</span>
                        </div>
                    </div>
                </div>
            );
        }
