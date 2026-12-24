        /* =====================================================================
         * 0.24 · EL ESTUDIO: Acordes, Escalas, Arpegios y Libre
         *
         * La columna de la izquierda, igual que en Ejercicios, Banda y Drops:
         * los cuadritos, su lista y debajo un bloque por cosa. El mástil, la
         * pedalera y todo el estado siguen en taller.jsx.
         *
         *   Escalas   las familias, sus grados y las tríadas que salen de ella
         *   Arpegios  de la tríada a la trecena, y sus grados
         *   Acordes y Libre no llevan columna: solo el mástil
         * ===================================================================== */

        /* El instrumento, tumbado: el mástil a la izquierda y el cuerpo a la
         * derecha. Una silueta por familia y una clavija por cuerda. */
        const SILUETAS = {
            uke: { x: 44, cuerpo: "M62 19C62 12 69 10 74 12C78 13.500 80 12 84 10C93 6 103 11 103 20C103 29 93 34 84 30C80 28 78 26.500 74 28C69 30 62 28 62 21Z", boca: [77, 20, 4], puente: 92 },
            acustica: { x: 26, cuerpo: "M62 19C62 9 70 6 76 9C80 11 82 10 86 7C97 0 112 7 112 20C112 33 97 40 86 33C82 30 80 29 76 31C70 34 62 31 62 21Z", boca: [79, 20, 5], puente: 97 },
            electrica: { x: 24, cuerpo: "M74 16C70 12 64 8 61 4C68 1 76 7 82 7C90 7 95 3 103 5C113 8 115 32 105 36C96 39 90 33 82 33C76 33 72 37 66 34C68 30 72 27 74 24Z", pastillas: [82, 91], puente: 101 },
            bajo: { x: 12, cuerpo: "M76 16C70 13 60 9 56 4C64 0 76 7 83 7C91 7 97 5 104 8C114 13 113 31 104 35C96 38 90 33 83 33C77 33 74 38 68 35C70 31 74 27 76 24Z", pastillas: [90], puente: 102 }
        };
        function IconoInstrumento({ id }) {
            const cuerdas = INSTRUMENTS[id].strings;
            const q = SILUETAS[id.startsWith("uke") ? "uke" : id.startsWith("bass") ? "bajo" : cuerdas > 6 ? "electrica" : "acustica"];
            const enLinea = !!q.pastillas, porLado = enLinea ? cuerdas : cuerdas / 2;
            const largo = enLinea ? cuerdas * 3.6 + 2 : porLado * 4.4 + 2;
            const clavija = (i, arriba) => <circle key={`${i}${arriba}`} cx={q.x - 2.4 - i * (enLinea ? 3.6 : 4.4)} cy={arriba ? 13.4 : 26.6} r="1.5" />;
            return (
                <svg class="taller-instrumento__icono" viewBox={`${id.startsWith("uke") ? 5 : enLinea ? -8 : 0} 0 124 40`} aria-hidden="true">
                    <path d={q.cuerpo} />
                    <rect x={q.x} y="17.600" width={(q.boca ? q.boca[0] : q.pastillas[0]) - q.x} height="4.800" />
                    <path d={`M${q.x} 17L${q.x - largo} 15.500V24.500L${q.x} 23Z`} />
                    {Array.from({ length: porLado }, (_, i) => clavija(i, true))}
                    {!enLinea && Array.from({ length: porLado }, (_, i) => clavija(i, false))}
                    <g class="taller-instrumento__hueco">
                        {q.boca && <circle cx={q.boca[0]} cy={q.boca[1]} r={q.boca[2]} />}
                        {(q.pastillas || []).map(x => <rect key={x} x={x} y="14" width="3" height="12" />)}
                        <rect x={q.puente} y="15" width="2.400" height="10" />
                    </g>
                </svg>
            );
        }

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
        function ColumnaEstudio({ titulo, cuadros, cuadro, onCuadro, secciones, elegido, onElegir, grados, triadas }) {
            const [abierta, setAbierta] = useState(false);
            let k = 0;
            return (
                <React.Fragment>
                        <nav class={`ej-tira es-tira es-tira--formula es-tira--${cuadros.length}`} style={{ "--n": cuadros.length }} aria-label={titulo}>
                            {cuadros.map((q, n) => (
                                <button key={q.id} type="button" aria-pressed={q.id === cuadro} aria-label={q.nombre} title={q.nombre} style={{ "--k": n }} onClick={() => onCuadro(q.id)}>
                                    <IconoFormula intervalos={q.intervalos} />
                                    <span>{q.corto || q.nombre}</span>
                                </button>
                            ))}
                        </nav>
                    <aside class={`ej-lista es-lista${abierta ? " ej-lista--abierta" : ""}`} aria-label={titulo}>
                        <button type="button" class="ej-lista__cab" aria-expanded={abierta} onClick={() => setAbierta(x => !x)}>
                            <span class="ks-titulo"><span key={titulo}>{titulo}</span></span>
                            <small />
                        </button>
                        <div class="ej-lista__cuerpo">
                            <div class="ej-lista__items">
                                {secciones.map(s => (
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
                                                        title={`${g.romano} · ${g.triada}`}
                                                        onMouseEnter={() => triadas.onSenalar(g.grado)}
                                                        onClick={() => triadas.onFijar(g.grado)}
                                                        >
                                                    <b>{g.romano}</b><span>{g.triada}</span>
                                                </button>
                                            ))}
                                            <button type="button" aria-pressed={triadas.todas} style={{ "--k": 7 }} onClick={triadas.onTodas}><span>todas</span></button>
                                        </div>
                                        {triadas.fijada !== null && (
                                            <KsBoton className="es-mandar" onClick={triadas.onAbrir}>abrir en Arpegios</KsBoton>
                                        )}
                                    </section>
                                )}
                            </div>
                        </div>
                    </aside>
                </React.Fragment>
            );
        }
