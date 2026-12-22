        /* =====================================================================
         * 0.24 · EL ESTUDIO: Acordes, Escalas, Arpegios y Libre
         *
         * La columna de la izquierda, igual que en Ejercicios, Banda y Drops:
         * los cuadritos, su lista y debajo un bloque por cosa. El mástil, la
         * pedalera y todo el estado siguen en taller.jsx.
         *
         *   Acordes   siete letras y cinco tipos: pone la forma en el mástil
         *   Escalas   las familias, sus grados y las tríadas que salen de ella
         *   Arpegios  tríadas, suspendidas y séptimas, y sus grados
         *   Libre     las notas que has puesto
         * ===================================================================== */

        /* Las formas abiertas de siempre, de la 6.ª a la 1.ª cuerda. −1 no se
         * toca y 0 va al aire. `cejilla`: [traste, desde la cuerda, hasta]. */
        const TIPOS_FORMA = [
            { id: "", nombre: "Mayor" },
            { id: "m", nombre: "Menor" },
            { id: "7", nombre: "Séptima" },
            { id: "maj7", nombre: "Séptima mayor" },
            { id: "m7", nombre: "Menor séptima" }
        ];
        const LETRAS_FORMA = ["C", "D", "E", "F", "G", "A", "B"];
        const FORMAS_ACORDE = {
            "C": [-1, 3, 2, 0, 1, 0], "Cm": [-1, 3, 5, 5, 4, 3], "C7": [-1, 3, 2, 3, 1, 0], "Cmaj7": [-1, 3, 2, 0, 0, 0], "Cm7": [-1, 3, 5, 3, 4, 3],
            "D": [-1, -1, 0, 2, 3, 2], "Dm": [-1, -1, 0, 2, 3, 1], "D7": [-1, -1, 0, 2, 1, 2], "Dmaj7": [-1, -1, 0, 2, 2, 2], "Dm7": [-1, -1, 0, 2, 1, 1],
            "E": [0, 2, 2, 1, 0, 0], "Em": [0, 2, 2, 0, 0, 0], "E7": [0, 2, 0, 1, 0, 0], "Emaj7": [0, 2, 1, 1, 0, 0], "Em7": [0, 2, 0, 0, 0, 0],
            "F": [1, 3, 3, 2, 1, 1], "Fm": [1, 3, 3, 1, 1, 1], "F7": [1, 3, 1, 2, 1, 1], "Fmaj7": [-1, -1, 3, 2, 1, 0], "Fm7": [1, 3, 1, 1, 1, 1],
            "G": [3, 2, 0, 0, 0, 3], "Gm": [3, 5, 5, 3, 3, 3], "G7": [3, 2, 0, 0, 0, 1], "Gmaj7": [3, 2, 0, 0, 0, 2], "Gm7": [3, 5, 3, 3, 3, 3],
            "A": [-1, 0, 2, 2, 2, 0], "Am": [-1, 0, 2, 2, 1, 0], "A7": [-1, 0, 2, 0, 2, 0], "Amaj7": [-1, 0, 2, 1, 2, 0], "Am7": [-1, 0, 2, 0, 1, 0],
            "B": [-1, 2, 4, 4, 4, 2], "Bm": [-1, 2, 4, 4, 3, 2], "B7": [-1, 2, 1, 2, 0, 2], "Bmaj7": [-1, 2, 4, 3, 4, 2], "Bm7": [-1, 2, 0, 2, 0, 2]
        };
        const CEJILLAS_FORMA = {
            "Cm": [3, 1, 5], "Cm7": [3, 1, 5], "F": [1, 0, 5], "Fm": [1, 0, 5], "F7": [1, 0, 5], "Fm7": [1, 0, 5],
            "Gm": [3, 0, 5], "Gm7": [3, 0, 5], "B": [2, 1, 5], "Bm": [2, 1, 5], "Bmaj7": [2, 1, 5]
        };
        /* Una forma como la guarda el mástil: puntos, cejilla y cuerdas. */
        const formaAlMastil = (id) => {
            const f = FORMAS_ACORDE[id], cj = CEJILLAS_FORMA[id];
            const bajoCejilla = (t, s) => !!cj && t === cj[0] && s >= cj[1] && s <= cj[2];
            return {
                dots: f.map((t, s) => ({ s, f: t, finger: "" })).filter(d => d.f > 0 && !bajoCejilla(d.f, d.s)),
                barres: cj ? [{ fret: cj[0], fromString: cj[1], toString: cj[2], finger: "" }] : [],
                stringStates: f.map(t => (t < 0 ? "muted" : t === 0 ? "open" : "none"))
            };
        };

        /* El dibujo de una fórmula: sus notas en el reloj de doce, unidas. */
        const puntoReloj = (iv, r, c) => { const a = iv / 6 * Math.PI; return [c + r * Math.sin(a), c - r * Math.cos(a)]; };
        function IconoFormula({ intervalos }) {
            return (
                <svg class="es-ico" viewBox="0 0 28 28" aria-hidden="true">
                    <polygon points={intervalos.map(iv => puntoReloj(iv, 11, 14).map(n => n.toFixed(1)).join(",")).join(" ")} />
                    <circle cx="14" cy="3" r="2.4" />
                </svg>
            );
        }

        /* Los grados en su reloj: la tónica arriba, cada nota con su color. */
        function RelojGrados({ items }) {
            const C = 108, R = 66, RT = 95;
            const activos = new Map(items.map(it => [it.semis, it]));
            return (
                <svg class="es-reloj" viewBox="0 0 216 212" role="img" aria-label={`Grados: ${items.map(it => `${it.noteName} ${it.degreeName}`).join(", ")}`}>
                    <circle cx={C} cy={C} r={R} class="es-reloj__aro" />
                    <polygon key={items.map(i => i.semis).join()} class="es-reloj__forma" points={items.map(it => puntoReloj(it.semis, R, C).join(",")).join(" ")} />
                    {Array.from({ length: 12 }, (_, iv) => {
                        const it = activos.get(iv), [x, y] = puntoReloj(iv, R, C);
                        if (!it) return <circle key={iv} cx={x} cy={y} r="3" class="es-reloj__punto" />;
                        const [lx, ly] = puntoReloj(iv, RT, C);
                        return (
                            <g key={`${iv}-${it.noteName}`} class="es-reloj__nota" style={{ "--k": iv }}>
                                <title>{it.degreeName}</title>
                                <circle cx={x} cy={y} r="15" fill={it.color} />
                                <text x={x} y={y + 4.5} fill={it.tinta}>{it.noteName}</text>
                                <text x={lx} y={ly + 5} class="es-reloj__grado">{it.degreeStr}</text>
                            </g>
                        );
                    })}
                </svg>
            );
        }

        /* La columna entera. `cuadros` y `secciones` son datos; los bloques de
         * debajo salen según lo que traiga cada modo. */
        function ColumnaEstudio({ titulo, cuadros, cuadro, onCuadro, secciones, elegido, onElegir, ayuda, grados, notas, triadas }) {
            const [abierta, setAbierta] = useState(false);
            let k = 0;
            return (
                <React.Fragment>
                    {cuadros && (
                        <nav class={`ej-tira es-tira${cuadros[0].intervalos ? " es-tira--formula" : ""}`} style={{ "--n": cuadros.length }} aria-label={titulo}>
                            {cuadros.map((q, n) => (
                                <button key={q.id} type="button" aria-pressed={q.id === cuadro} aria-label={q.nombre} title={q.nombre} style={{ "--k": n }} onClick={() => onCuadro(q.id)}>
                                    {q.intervalos && <IconoFormula intervalos={q.intervalos} />}
                                    <span>{q.corto || q.nombre}</span>
                                </button>
                            ))}
                        </nav>
                    )}
                    <aside class={`ej-lista es-lista${cuadros ? "" : " es-lista--sola"}${abierta ? " ej-lista--abierta" : ""}`} aria-label={titulo}>
                        <button type="button" class="ej-lista__cab" aria-expanded={abierta} onClick={() => setAbierta(x => !x)}>
                            <span class="ks-titulo"><span key={titulo}>{titulo}</span></span>
                            <small />
                        </button>
                        <div class="ej-lista__cuerpo">
                            <div class="ej-lista__items">
                                {(secciones || []).map(s => (
                                    <section key={s.nombre || "lista"} role="group" aria-label={s.nombre || titulo}>
                                        {s.nombre && <h3 style={{ "--k": k }}>{s.nombre}</h3>}
                                        {s.items.map(it => (
                                            <button key={it.id} type="button" aria-pressed={it.id === elegido} style={{ "--k": k++ }}
                                                    class={`ej-it es-it${it.id === elegido ? " ej-it--on" : ""}`} onClick={() => { onElegir(it.id); setAbierta(false); }}>
                                                <span>{it.nombre}</span>{it.dato && <small>{it.dato}</small>}
                                            </button>
                                        ))}
                                    </section>
                                ))}
                                {ayuda && <p class="es-ayuda">{ayuda}</p>}

                                {notas && notas.length > 0 && (
                                    <section class="es-bloque es-notas" aria-label="Notas">
                                        <h3 class="ks-titulo">Notas</h3>
                                        <div style={{ "--n": notas.length }}>
                                            {notas.map((n, i) => (
                                                <span key={i} class={n.nota ? "" : "es-notas__nada"} title={n.titulo}>
                                                    <i style={n.color ? { background: n.color, color: n.tinta } : undefined}>{n.nota || <svg viewBox="0 0 14 14" aria-hidden="true"><path d="M2 2l10 10M12 2L2 12" /></svg>}</i>
                                                    <small>{n.grado || " "}</small>
                                                </span>
                                            ))}
                                        </div>
                                    </section>
                                )}

                                {grados && grados.length > 0 && (
                                    <section class="es-bloque es-grados" aria-label="Grados">
                                        <h3 class="ks-titulo">Grados</h3>
                                        <RelojGrados items={grados} />
                                    </section>
                                )}

                                {triadas && (
                                    <section class="es-bloque es-triadas" aria-label="Tríadas de la escala" onMouseLeave={triadas.onSoltar}>
                                        <h3 class="ks-titulo">Tríadas</h3>
                                        <div>
                                            {triadas.lista.map((g, i) => (
                                                <button key={g.grado} type="button" aria-pressed={triadas.fijada === g.grado} style={{ "--t": g.color, "--tt": g.tinta, "--k": i }}
                                                        title={`${g.romano} · ${g.triada}. Clic derecho o mantenla pulsada: abrirla en Arpegios o mandarla a Ejercicios`}
                                                        onMouseEnter={() => triadas.onSenalar(g.grado)}
                                                        onClick={() => triadas.onFijar(g.grado)}
                                                        onContextMenu={(e) => { e.preventDefault(); triadas.onMenu(g.grado, e.clientX, e.clientY); }}
                                                        {...triadas.pulsacion(g.grado)}>
                                                    <b>{g.romano}</b><span>{g.triada}</span>
                                                </button>
                                            ))}
                                            <button type="button" aria-pressed={triadas.todas} style={{ "--k": 7 }} onClick={triadas.onTodas}><span>todas</span></button>
                                        </div>
                                        {triadas.fijada !== null && (
                                            <KsBoton className="es-mandar" onClick={(e) => { const r = e.currentTarget.getBoundingClientRect(); triadas.onMenu(triadas.fijada, r.right + 6, r.bottom - 150); }}>usar esta tríada…</KsBoton>
                                        )}
                                    </section>
                                )}
                            </div>
                        </div>
                    </aside>
                </React.Fragment>
            );
        }
