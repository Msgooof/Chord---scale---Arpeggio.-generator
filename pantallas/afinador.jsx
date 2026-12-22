        /* =====================================================================
         * 0.24 · EL AFINADOR
         *
         * Lo que quedó de Escucha. Pulsas una cuerda y la mesa dice qué nota es
         * y cuánto le falta. La franja de barras se mueve hacia donde está
         * desafinada, más rápido cuanto más lejos, y se queda quieta al afinar.
         *
         * El motor es MotorEscucha (escucha.jsx), que aquí solo mide la altura.
         * El micrófono se abre al pisar «afinar» y se cierra al parar o al
         * salir de la sección. Nada de lo que oye se guarda ni sale de aquí.
         * ===================================================================== */
        const CLAVE_AFINADOR = "kharo.afinador.v1";
        const PUERTA_AFINADOR = .2;      // −60 dB: deja oír la cuerda hasta que se apaga
        const EN_ZONA = 3;               // ± cents que cuentan como afinada
        const nombreCortoAfinacion = (n) => (n || "").replace(/\s*\([^)]*\)\s*$/, "") || n || "propia";
        const nombreCortoInstrumento = (id) => getInstrument(id).name.replace(/\s*\(\d+c\)\s*$/, "");

        const cargarAfinador = () => {
            let g = null;
            try { g = JSON.parse(localStorage.getItem(CLAVE_AFINADOR) || "null"); } catch (e) {}
            g = g && typeof g === "object" ? g : {};
            const [id, n] = String(g.afinacion || "").split("|");
            const vale = g.afinacion === "cromatico" || (TUNING_PRESETS[id] || [])[Number(n)];
            return {
                deviceId: typeof g.deviceId === "string" ? g.deviceId : "",
                afinacion: vale ? g.afinacion : "taller",
                refLa: Math.min(450, Math.max(430, Math.round(Number(g.refLa) || 440)))
            };
        };

        /* Las cuerdas de una opción, en MIDI: null si es cromático. */
        function basesDelAfinador(opcion, basesTaller) {
            if (opcion === "cromatico") return null;
            if (!opcion.includes("|")) return basesTaller;
            const [id, n] = opcion.split("|");
            const p = TUNING_PRESETS[id][Number(n)];
            return p.midi ? p.midi.slice() : p.notes.map((_, i) => window.KharoTheory.getStringBaseMIDI(p.notes, i, id));
        }

        /* La franja: las barras corren según los cents. Se mueve a mano, cuadro
         * a cuadro, porque la velocidad cambia todo el rato. */
        function FranjaAfinador({ motor, cents, hay, afinada }) {
            const tira = useRef(null), dato = useRef({});
            dato.current = { cents, hay, afinada };
            useEffect(() => {
                if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
                let raf, antes = 0, x = 0;
                const paso = (t) => {
                    raf = requestAnimationFrame(paso);
                    const dt = Math.min(50, t - antes); antes = t;
                    const d = dato.current;
                    if (!d.hay || d.afinada || !tira.current) return;
                    x = (x + Math.max(-50, Math.min(50, d.cents)) * dt * .008 + 480) % 48;   // 48 px: de barra a barra
                    tira.current.style.transform = `translateX(${x - 48}px)`;
                };
                raf = requestAnimationFrame(paso);
                return () => cancelAnimationFrame(raf);
            }, []);
            const lejos = Math.abs(cents) > 50;
            return (
                <div class={`af-franja${hay ? " af-franja--viva" : ""}${afinada ? " af-franja--ok" : ""}`} role="img"
                     aria-label={hay ? `${Math.round(cents)} cents` : "Sin señal"}>
                    <div class="af-franja__caja">
                        <div class="af-franja__barras" ref={tira}>{Array.from({ length: 48 }, (_, i) => <i key={i} />)}</div>
                        {hay && <b class={lejos ? "af-lejos" : ""} style={{ left: `${50 + Math.max(-49, Math.min(49, cents))}%` }} />}
                    </div>
                    <div class="af-franja__cifras" aria-hidden="true"><span>−50</span><span>−25</span><span>0</span><span>+25</span><span>+50</span></div>
                </div>
            );
        }

        function Afinador({ bases: basesTaller, instrumento, nombreAfinacion }) {
            const motorRef = useRef(null);
            if (!motorRef.current) motorRef.current = window.__kharoAfinador = new MotorEscucha();
            const motor = motorRef.current;
            const [c, setCrudo] = useState(cargarAfinador);
            const setC = (x) => setCrudo(p => {
                const n = { ...p, ...x };
                try { localStorage.setItem(CLAVE_AFINADOR, JSON.stringify(n)); } catch (e) {}
                return n;
            });
            const [estado, setEstado] = useState("parado");     // parado | abriendo | oyendo
            const [error, setError] = useState(null);
            const [entradas, setEntradas] = useState([]);
            const [hoja, setHoja] = useState(false);
            const [fija, setFija] = useState(null);              // cuerda elegida a mano; null = la más cercana
            const [listas, setListas] = useState(() => new Set());
            const [, repintar] = useState(0);
            const enZona = useRef({ s: null, desde: 0 });
            const vivo = useRef(true);

            const bases = basesDelAfinador(c.afinacion, basesTaller);
            motor.config = { ...ESCUCHA_POR_DEFECTO, deviceId: c.deviceId, puerta: PUERTA_AFINADOR };
            motor.afinador = { bases, refLa: c.refLa };
            const clave = bases ? bases.join() : "cromatico";
            useEffect(() => { setFija(null); setListas(new Set()); }, [clave, c.refLa]);

            const refrescar = async () => { const l = await motor.dispositivos(); if (vivo.current) setEntradas(l); };
            const abrir = async () => {
                setError(null); setEstado("abriendo");
                try {
                    await motor.abrir();
                    if (!vivo.current) { motor.apagar(); return; }
                    setEstado("oyendo");
                    refrescar();                                  // con permiso ya salen los nombres
                } catch (e) {
                    motor.apagar();
                    if (!vivo.current) return;
                    const n = e && e.name;
                    setError(n === "NotAllowedError" ? "El navegador no dio permiso para el micrófono. Dáselo en el candado de la barra de direcciones."
                        : n === "NotFoundError" ? "No hay ningún micrófono ni interfaz conectados."
                        : n === "NotReadableError" ? "Otro programa está usando el micrófono. Ciérralo y vuelve a probar."
                        : (e && e.message) || "No se pudo abrir el micrófono.");
                    setEstado("parado");
                }
            };
            const parar = () => { motor.apagar(); setEstado("parado"); };
            const alternar = () => { if (estado === "oyendo") parar(); else if (estado === "parado") abrir(); };
            useEffect(() => { if (motor.stream) abrir(); }, [c.deviceId]);

            // Al salir de la sección se cierra el micrófono y el audio.
            useEffect(() => {
                vivo.current = true;
                refrescar();
                const md = navigator.mediaDevices;
                if (md && md.addEventListener) md.addEventListener("devicechange", refrescar);
                return () => {
                    vivo.current = false;
                    if (md && md.removeEventListener) md.removeEventListener("devicechange", refrescar);
                    motor.apagar();
                    if (motor.ctx && motor.ctx.state !== "closed") motor.ctx.close().catch(() => {});
                };
            }, []);
            // La pantalla sigue al motor a unos 30 cuadros por segundo.
            useEffect(() => {
                let raf, ultimo = 0;
                const vuelta = (t) => {
                    raf = requestAnimationFrame(vuelta);
                    if (t - ultimo < 33 || !motor.activo) return;
                    ultimo = t; repintar(n => (n + 1) % 1e6);
                };
                raf = requestAnimationFrame(vuelta);
                return () => cancelAnimationFrame(raf);
            }, []);
            const tecla = useRef(null); tecla.current = alternar;
            useEffect(() => {
                const alPulsar = (ev) => {
                    if (ev.key !== " " || ev.ctrlKey || ev.metaKey || ev.altKey || document.querySelector("[role=menu]")) return;
                    const f = document.activeElement;
                    if (f && /^(INPUT|TEXTAREA|SELECT|BUTTON)$/.test(f.tagName) || f && f.getAttribute("role") === "slider") return;
                    ev.preventDefault(); tecla.current();
                };
                window.addEventListener("keydown", alPulsar);
                return () => window.removeEventListener("keydown", alPulsar);
            }, []);

            /* --- Lo que se oye ahora --- */
            const activo = motor.activo;
            const a = activo && motor.afina && !motor.afina.apagado ? motor.afina : null;
            let s = null, objetivo = null;
            if (a) {
                if (!bases) objetivo = a.midi;
                else {
                    s = fija !== null && fija < bases.length ? fija : bases.reduce((m, b, i) => (Math.abs(a.exacto - b) < Math.abs(a.exacto - bases[m]) ? i : m), 0);
                    objetivo = bases[s];
                }
            }
            const cents = a ? (a.exacto - objetivo) * 100 : 0;
            const afinada = !!a && Math.abs(cents) <= EN_ZONA;
            const lejos = Math.abs(cents) > 50;
            // Una cuerda queda lista si se sostiene en su sitio medio segundo.
            useEffect(() => {
                if (!afinada || s === null) { enZona.current = { s: null, desde: 0 }; return; }
                if (enZona.current.s !== s) enZona.current = { s, desde: performance.now() };
                else if (performance.now() - enZona.current.desde > 500 && !listas.has(s)) setListas(p => new Set(p).add(s));
            });

            const todas = bases && listas.size === bases.length;
            const semis = (Math.abs(cents) / 100).toFixed(1).replace(".", ",").replace(",0", "");
            const consejo = error ? error
                : estado === "abriendo" ? "Dale permiso al micrófono."
                : !activo ? "Pisa «afinar» y pulsa una cuerda."
                : !a ? (todas ? "Todas listas. A tocar." : fija !== null ? `Pulsa la ${ordinalCuerda(bases, fija)} cuerda.` : "Pulsa una cuerda, sola y al aire.")
                : afinada ? "Ahí está."
                : cents < 0 ? (lejos ? `Muy grave: sube ${semis} semitonos.` : "Está baja: tensa.")
                : (lejos ? `Muy aguda: baja ${semis} semitonos.` : "Está alta: afloja.");
            const dato = a ? `${a.f.toFixed(1).replace(".", ",")} Hz · ${Math.round(cents) > 0 ? "+" : Math.round(cents) < 0 ? "−" : ""}${Math.abs(Math.round(cents))} cents` : "";

            /* --- Lo que se elige --- */
            const delTaller = c.afinacion === "taller", cromatico = c.afinacion === "cromatico";
            const [inst, num] = delTaller || cromatico ? [instrumento, 0] : c.afinacion.split("|");
            const preset = delTaller || cromatico ? null : TUNING_PRESETS[inst][Number(num)];
            const instrumentos = ["taller", "cromatico", ...INSTRUMENT_ORDER.filter(id => (TUNING_PRESETS[id] || []).length)];
            const cual = delTaller ? "taller" : cromatico ? "cromatico" : inst;
            const ponerInstrumento = (id) => setC({ afinacion: id === "taller" || id === "cromatico" ? id : `${id}|0` });
            const ponerAfinacion = (paso) => setC({ afinacion: `${inst}|${(Number(num) + paso + TUNING_PRESETS[inst].length) % TUNING_PRESETS[inst].length}` });
            const nomInst = cromatico ? "Cualquier nota" : delTaller ? nombreCortoInstrumento(instrumento) : nombreCortoInstrumento(inst);
            const nomAfin = cromatico ? "sin cuerdas fijas" : nombreCortoAfinacion(delTaller ? nombreAfinacion : preset.name);
            const lista = [{ id: "", nombre: "la del sistema" }, ...entradas.filter(d => d.id && d.id !== "default" && d.id !== "communications")];
            const entrada = lista.find(d => d.id === c.deviceId) || lista[0];
            const nivel = activo && motor.diag ? Math.max(0, Math.min(12, Math.round((motor.diag.rmsDb + 66) / 5))) : 0;
            const rotulo = estado === "oyendo" ? "parar" : estado === "abriendo" ? "abriendo" : "afinar";

            return (
                <div class="k14 k14--pedalera banda afinador" style={{ "--c": "var(--seccion-escucha)" }}>
                    <section class="ej-pag af-pag" aria-label="Afinador">
                        <header class="ej-cab">
                            <div class="ej-cab__texto">
                                <h2 class="ks-titulo"><span>Afinador</span></h2>
                                <p key={nomInst + nomAfin}>{nomInst} · {nomAfin}</p>
                            </div>
                            <button type="button" class="ks-icono-boton k14-solo-movil" onClick={() => setHoja(true)} aria-label="Abrir la pedalera">
                                <Icono nombre="panel" tam={20} />
                            </button>
                            <button type="button" class="ej-play" onClick={alternar} disabled={estado === "abriendo"} aria-label={`${rotulo} (espacio)`}>
                                <b key={estado}>{estado === "oyendo" ? "■" : "▶"}</b><span>{rotulo}</span>
                            </button>
                        </header>

                        <div class="af-mesa">
                            <div class={`af-nota${a ? "" : " af-nota--nada"}`}>
                                <span class="af-nota__letra" key={objetivo === null ? "nada" : objetivo}>{objetivo === null ? "–" : NOTAS_ESCUCHA[pcDe(objetivo)]}{objetivo !== null && <small>{Math.floor(objetivo / 12) - 1}</small>}</span>
                            </div>
                            <FranjaAfinador cents={cents} hay={!!a} afinada={afinada} />
                            <div class="af-dice">
                                <p class={`ks-titulo${error ? " af-dice--error" : ""}`} aria-live="polite" role={error ? "alert" : undefined}><span key={consejo.replace(/[\d,]+/, "")}>{consejo}</span></p>
                                <p>{dato || " "}</p>
                            </div>
                        </div>

                        {bases && (
                            <div class="af-cuerdas" role="group" aria-label="Cuerdas" style={{ "--n": bases.length }}>
                                {bases.map((b, i) => (
                                    <button key={`${clave}-${i}`} type="button" aria-pressed={fija === i} style={{ "--k": i }}
                                            class={`af-cuerda${s === i ? " af-cuerda--suena" : ""}${listas.has(i) ? " af-cuerda--lista" : ""}`}
                                            aria-label={`${ordinalCuerda(bases, i)} cuerda, ${nombreMidi(b)}${listas.has(i) ? ", afinada" : ""}`}
                                            title={fija === i ? "Volver a buscar la más cercana" : `Afinar solo esta · ${hzDeMidi(b, c.refLa).toFixed(1).replace(".", ",")} Hz`}
                                            onClick={() => setFija(fija === i ? null : i)}>
                                        <small>{ordinalCuerda(bases, i)}</small>
                                        <b>{NOTAS_ESCUCHA[pcDe(b)]}</b>
                                        <i aria-hidden="true">{listas.has(i) ? "✓" : ""}</i>
                                    </button>
                                ))}
                            </div>
                        )}
                    </section>

                    <aside class={`k14-pedalera banda-pedalera${hoja ? " k14-pedalera--abierta" : ""}`} aria-label="Pedalera del Afinador">
                        <div class="banda-pedalera__cabeza">
                            <div><h2 class="ks-titulo">Pedalera</h2></div>
                            <KsIconoBoton etiqueta="Cerrar la pedalera" className="k14-solo-movil" onClick={() => setHoja(false)}><Icono nombre="cerrar" tam={18} /></KsIconoBoton>
                        </div>
                        <div class="banda-pedales">
                            <KsPedal nombre="Cuerdas" color="naranja">
                                <div class="ks-fila-pedal"><span class="ks-rot">qué afinas</span>
                                    <KsPantalla etiqueta="Instrumento" valor={delTaller ? `Taller · ${nomInst}` : nomInst}
                                                onAnterior={() => ponerInstrumento(ciclar(instrumentos, cual, -1))} onSiguiente={() => ponerInstrumento(ciclar(instrumentos, cual, 1))} />
                                </div>
                                {!cromatico && (
                                    <div class="ks-fila-pedal"><span class="ks-rot">afinación</span>
                                        <KsPantalla etiqueta="Afinación" valor={nomAfin}
                                                    onAnterior={preset ? () => ponerAfinacion(-1) : undefined} onSiguiente={preset ? () => ponerAfinacion(1) : undefined} />
                                    </div>
                                )}
                            </KsPedal>
                            <KsPedal nombre="Referencia" color="amarillo">
                                <KsFilaMandos>
                                    <KsPerilla etiqueta="la" valor={c.refLa} min={430} max={450} formato={(v) => `${v} Hz`} onCambio={(v) => setC({ refLa: v })} />
                                </KsFilaMandos>
                                {c.refLa !== 440 && <div class="ks-fila-pedal"><KsBoton onClick={() => setC({ refLa: 440 })}>volver a 440</KsBoton></div>}
                            </KsPedal>
                            <KsPedal nombre="Entrada" color="azul" led={activo ? "ahora" : "apagado"}
                                     pisador={<KsPisador etiqueta={rotulo} encendido={estado === "oyendo"} desactivado={estado === "abriendo"} onPisar={alternar} ayuda="Espacio" />}>
                                <div class="ks-fila-pedal"><span class="ks-rot">micrófono o interfaz</span>
                                    <KsPantalla etiqueta="Entrada de audio" valor={entrada.nombre}
                                                onAnterior={lista.length > 1 ? () => setC({ deviceId: ciclar(lista.map(x => x.id), entrada.id, -1) }) : undefined}
                                                onSiguiente={lista.length > 1 ? () => setC({ deviceId: ciclar(lista.map(x => x.id), entrada.id, 1) }) : undefined} />
                                </div>
                                <div class="ks-fila-pedal"><span class="ks-rot">nivel</span>
                                    <div class="ks-nivel af-nivel" role="img" aria-label="Nivel de entrada">
                                        {Array.from({ length: 12 }, (_, i) => <i key={i} class={i < nivel ? (i > 10 ? "ks-pico" : "ks-on") : ""} />)}
                                    </div>
                                </div>
                            </KsPedal>
                        </div>
                    </aside>
                    {hoja && <div class="k14-velo k14-solo-movil" onClick={() => setHoja(false)} aria-hidden="true" />}
                </div>
            );
        }
