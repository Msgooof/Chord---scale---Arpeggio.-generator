        /* --- LA TIENDA (0.24): el catálogo -------------------------------------------
         *
         * Doce muebles y el libro. Cada pieza la dibuja nucleo/muebles.js a
         * escala: la madera, el ancho y el alto cambian el dibujo y el precio a
         * la vez. La ficha y el carrito son diálogos.
         *
         * TODAVÍA NO SE VENDE: precios, medidas y plazos son de referencia, y la
         * página lo dice arriba y al final del pedido. Al abrir la Tienda se
         * cambian en nucleo/muebles.js y se quitan TIENDA_CERRADA y sus avisos.
         * ------------------------------------------------------------------ */
        const TIENDA_CERRADA = true;
        const pesosTienda = (n) => "$" + Math.round(n).toLocaleString("es-CO");
        const medidasTienda = (id, o) => Muebles.por[id].fijo ? Muebles.por[id].dato : `${o.an} × ${Muebles.por[id].fondo} × ${o.al} cm`;
        const GRUPOS_TIENDA = [
            { id: "todo", label: "Todo" },
            { id: "guitarra", label: "Guitarra y bajo" },
            { id: "piano", label: "Piano y partituras" },
            { id: "estudio", label: "Estudio en casa" },
            { id: "discos", label: "Discos" },
            { id: "libro", label: "Libro" }
        ];
        // El orden de la primera vista. `forma` es lo que ocupa en la rejilla:
        // con ella las filas cierran en 4, en 3 y en 2 columnas.
        const VITRINA_TIENDA = [
            ["estacion", "grande"], ["libro"], ["ampli"], ["repisa", "ancha4"], ["atril"], ["perchero"], ["piano", "ancha"],
            ["escritorio", "ancha"], ["poste"], ["cuna"], ["banco"], ["vitrina"], ["vinilos", "ancha4"]
        ];
        const ORDENES_TIENDA = {
            menos: (a, b) => a.precio - b.precio,
            mas: (a, b) => b.precio - a.precio,
            pronto: (a, b) => a.plazo - b.plazo
        };
        const CIUDADES_TIENDA = [
            { label: "Bogotá", envio: 60000, dias: 1 }, { label: "Medellín", envio: 80000, dias: 3 }, { label: "Cali", envio: 85000, dias: 3 },
            { label: "Barranquilla", envio: 110000, dias: 4 }, { label: "Otra ciudad", envio: 140000, dias: 5 }
        ];

        /* El carrito vive fuera de React: lo leen la cabecera y la Tienda. Se
         * guarda en este navegador. */
        const carritoTienda = (() => {
            const clave = "kharo.tienda.carrito", oyen = new Set();
            let estado = { lineas: [], abierto: false };
            try {
                const l = JSON.parse(localStorage.getItem(clave));
                if (Array.isArray(l)) estado.lineas = l.filter(x => x && Muebles.por[x.id] && x.o && Muebles.madera(x.o.mad) && x.n > 0);
            } catch (e) { /* sin almacenamiento, el carrito dura la visita */ }
            const pon = (parte) => {
                estado = { ...estado, ...parte };
                try { localStorage.setItem(clave, JSON.stringify(estado.lineas)); } catch (e) { /* ídem */ }
                oyen.forEach(f => f());
            };
            return {
                lee: () => estado,
                oye: (f) => { oyen.add(f); return () => oyen.delete(f); },
                abre: (abierto) => pon({ abierto }),
                vacia: () => pon({ lineas: [] }),
                agrega: (id, o) => {
                    const igual = estado.lineas.find(l => l.id === id && JSON.stringify(l.o) === JSON.stringify(o));
                    pon({ abierto: true, lineas: igual ? estado.lineas.map(l => l === igual ? { ...l, n: l.n + 1 } : l) : [...estado.lineas, { id, o: { ...o }, n: 1 }] });
                },
                suma: (i, d) => pon({ lineas: estado.lineas.map((l, j) => j === i ? { ...l, n: l.n + d } : l).filter(l => l.n > 0) })
            };
        })();
        const usaCarrito = () => React.useSyncExternalStore(carritoTienda.oye, carritoTienda.lee);
        const unidadesTienda = (lineas) => lineas.reduce((n, l) => n + l.n, 0);

        function BotonCarrito() {
            const n = unidadesTienda(usaCarrito().lineas);
            return <button type="button" class="tie-carrito" aria-label={`Carrito, ${n} ${n === 1 ? "cosa" : "cosas"}`} onClick={() => carritoTienda.abre(true)}>Carrito <b key={n}>{n}</b></button>;
        }

        /* --- El dibujo de una pieza ---
         * `gira`: al pasar el cursor da media vuelta y rebota. `arrastra`: se
         * gira con el dedo o con las flechas. */
        const REBOTE_TIENDA = (t) => t >= 1 ? 1 : 1 + 2.4 * (t - 1) ** 3 + 1.4 * (t - 1) ** 2;
        function DibujoMueble({ id, o, gira, arrastra, quieto }) {
            const svg = React.useRef(null), giro = React.useRef(arrastra && !INICIO_QUIETO.matches ? -40 : 28), cuadro = React.useRef(0);
            const pinta = () => {
                if (!svg.current) return;
                const S = Muebles.centrada(id, o), cam = Muebles.camara(giro.current);
                svg.current.setAttribute("viewBox", Muebles.marco(S, quieto ? [cam] : [-34, 0, 34].map(g => Muebles.camara(g)), 2).join(" "));
                svg.current.innerHTML = Muebles.pintar(S, cam);
            };
            const pintaRef = React.useRef(pinta);
            pintaRef.current = pinta;
            const va = (a) => {
                cancelAnimationFrame(cuadro.current);
                if (INICIO_QUIETO.matches) return;
                const de = giro.current, t0 = performance.now();
                const paso = (t) => {
                    const k = Math.min(1, Math.max(0, (t - t0) / 540));
                    giro.current = de + (a - de) * REBOTE_TIENDA(k);
                    pintaRef.current();
                    if (k < 1) cuadro.current = requestAnimationFrame(paso);
                };
                cuadro.current = requestAnimationFrame(paso);
            };
            React.useLayoutEffect(pinta, [id, o]);
            React.useEffect(() => {
                let vivo = true;
                Muebles.listas.then(() => { if (vivo) pintaRef.current(); });   // ya están las fotos
                if (arrastra) va(28);
                return () => { vivo = false; cancelAnimationFrame(cuadro.current); };
            }, [id]);
            const pon = (g) => { cancelAnimationFrame(cuadro.current); giro.current = Math.max(-75, Math.min(75, g)); pintaRef.current(); };
            const agarra = (e) => {
                if (e.button) return;
                const caja = e.currentTarget, x0 = e.clientX, g0 = giro.current;
                caja.setPointerCapture(e.pointerId);
                const mueve = (f) => pon(g0 - (f.clientX - x0) * .35);
                const suelta = () => ["pointermove", "pointerup", "pointercancel"].forEach((n, i) => caja.removeEventListener(n, i ? suelta : mueve));
                caja.addEventListener("pointermove", mueve);
                caja.addEventListener("pointerup", suelta);
                caja.addEventListener("pointercancel", suelta);
            };
            const mandos = arrastra ? {
                onPointerDown: agarra, tabIndex: 0, role: "img", "aria-label": `${Muebles.por[id].nombre}. Se gira con las flechas.`,
                onKeyDown: (e) => { const d = { ArrowLeft: 8, ArrowRight: -8 }[e.key]; if (d) { e.preventDefault(); pon(giro.current + d); } }
            } : gira ? { onPointerEnter: () => va(-28), onPointerLeave: () => va(28) } : {};
            return <span class={`tie-dibujo${arrastra ? " tie-dibujo--gira" : ""}`} {...mandos}><svg ref={svg} preserveAspectRatio="xMidYMax meet" aria-hidden="true" /></span>;
        }

        function MaderasTienda({ o, onCambio }) {
            return (
                <div class="tie-maderas" role="group" aria-label="Madera">
                    {Muebles.MADERAS.map(m => (
                        <button key={m.id} type="button" aria-pressed={o.mad === m.id} aria-label={m.nombre} title={m.nombre} style={{ "--m": m.color }} onClick={() => onCambio({ mad: m.id })} />
                    ))}
                </div>
            );
        }

        function TarjetaTienda({ id, forma, onVer }) {
            const p = Muebles.por[id];
            const [o, setO] = React.useState(() => Muebles.inicial(id));
            return (
                <article class={`tie-tarjeta${forma ? " tie-tarjeta--" + forma : ""}`} style={{ "--c": `var(--${p.color})` }}>
                    <button type="button" class="tie-tarjeta__foto" aria-label={`Ver ${p.nombre}`} onClick={() => onVer(id, o)}><DibujoMueble id={id} o={o} gira /></button>
                    <div class="tie-tarjeta__datos">
                        <h2>{p.nombre}</h2>
                        <b>{pesosTienda(Muebles.precio(id, o))}</b>
                        <p>{p.fijo ? p.dato : `${medidasTienda(id, o)} · listo en ${Muebles.plazo(id, o)} días`}</p>
                        {p.fijo ? <span>{p.nota}</span> : <MaderasTienda o={o} onCambio={(c) => setO({ ...o, ...c })} />}
                        <button type="button" class="tie-agrega" aria-label={`Agregar ${p.nombre} al carrito`} onClick={() => carritoTienda.agrega(id, o)}>Agregar</button>
                    </div>
                </article>
            );
        }

        /* Un <dialog> que se abre al montarse y avisa al cerrarse. */
        function DialogoTienda({ clase, etiqueta, onCerrar, color, children }) {
            const ref = React.useRef(null);
            React.useEffect(() => { ref.current.showModal(); }, []);
            return (
                <dialog ref={ref} class={`ini ${clase}`} aria-label={etiqueta} style={color && { "--c": color }}
                    onCancel={(e) => { e.preventDefault(); onCerrar(); }} onClick={(e) => { if (e.target === ref.current) onCerrar(); }}>{children}</dialog>
            );
        }

        function ReglaTienda({ label, valor, rango, onCambio }) {
            return (
                <label class="tie-regla">
                    <span>{label} <b>{valor} cm</b></span>
                    <input type="range" min={rango[0]} max={rango[1]} value={valor} style={{ "--k": (valor - rango[0]) / (rango[1] - rango[0]) }} onInput={(e) => onCambio(+e.target.value)} onChange={() => {}} />
                </label>
            );
        }

        function FichaTienda({ id, de, onVer, onCerrar }) {
            const p = Muebles.por[id];
            const [o, setO] = React.useState(de || Muebles.inicial(id));
            const cambia = (c) => setO(antes => ({ ...antes, ...c }));
            const otros = Muebles.LISTA.filter(q => q.id !== id).sort((a, b) => (b.grupo === p.grupo) - (a.grupo === p.grupo)).slice(0, 3);
            return (
                <DialogoTienda clase="tie-ficha" etiqueta={p.nombre} color={`var(--${p.color})`} onCerrar={onCerrar}>
                    <div class="tie-ficha__foto"><DibujoMueble id={id} o={o} arrastra /><p>Arrastra para girarlo</p></div>
                    <div class="tie-ficha__datos">
                        <button type="button" class="tie-enlace tie-ficha__cierra" onClick={onCerrar}>Cerrar</button>
                        <h2>{p.nombre}</h2>
                        <p>{p.texto}</p>
                        {!p.fijo && (
                            <React.Fragment>
                                <ReglaTienda label="Ancho" valor={o.an} rango={p.ran} onCambio={(an) => cambia({ an })} />
                                <ReglaTienda label="Alto" valor={o.al} rango={p.ral} onCambio={(al) => cambia({ al })} />
                                <div class="tie-regla"><span>Madera <b>{Muebles.madera(o.mad).nombre}</b></span><MaderasTienda o={o} onCambio={cambia} /></div>
                                <label class="tie-extra"><input type="checkbox" checked={o.ex} onChange={(e) => cambia({ ex: e.target.checked })} /><span>{p.extra.nombre}</span><b>+ {pesosTienda(p.extra.precio)}</b></label>
                            </React.Fragment>
                        )}
                        <dl>
                            <div><dt>{p.fijo ? "Formato" : "Medidas"}</dt><dd>{medidasTienda(id, o)}</dd></div>
                            <div><dt>{p.fijo ? "Por dentro" : "Se fabrica en"}</dt><dd>{p.fijo ? p.nota : `${Muebles.plazo(id, o)} días hábiles`}</dd></div>
                        </dl>
                        <div class="tie-ficha__compra"><b>{pesosTienda(Muebles.precio(id, o))}</b><button type="button" class="ini-boton" onClick={() => { onCerrar(); carritoTienda.agrega(id, o); }}>Agregar al carrito</button></div>
                        <h3>También te puede servir</h3>
                        <div class="tie-otros">
                            {otros.map(q => <button key={q.id} type="button" style={{ "--c": `var(--${q.color})` }} onClick={() => onVer(q.id)}><DibujoMueble id={q.id} o={Muebles.por[q.id].de} quieto /><span>{q.nombre}</span></button>)}
                        </div>
                    </div>
                </DialogoTienda>
            );
        }

        function CajonTienda({ onCerrar }) {
            const { lineas } = usaCarrito();
            const [ciudad, setCiudad] = React.useState(0);
            const [pedido, setPedido] = React.useState(false);
            const c = CIUDADES_TIENDA[ciudad];
            const envio = lineas.reduce((s, l) => s + l.n * (Muebles.por[l.id].envio || c.envio), 0);
            const total = envio + lineas.reduce((s, l) => s + l.n * Muebles.precio(l.id, l.o), 0);
            const dias = c.dias + Math.max(0, ...lineas.map(l => Muebles.plazo(l.id, l.o)));
            return (
                <DialogoTienda clase="tie-cajon" etiqueta="Carrito" onCerrar={onCerrar}>
                    <header><h2>{pedido ? "Abrimos pronto" : "Tu carrito"}</h2><button type="button" class="tie-enlace" onClick={onCerrar}>Cerrar</button></header>
                    {pedido ? (
                        <div class="tie-vacio"><p>Todavía no recibimos pedidos, así que no se cobró ni se envió nada. Tu carrito queda guardado en este navegador.</p><button type="button" class="ini-boton" onClick={onCerrar}>Volver a la Tienda</button></div>
                    ) : !lineas.length ? (
                        <div class="tie-vacio"><p>Todavía no hay nada aquí. Elige un mueble y ajústalo a tu medida.</p><button type="button" class="ini-boton" onClick={onCerrar}>Ver los muebles</button></div>
                    ) : (
                        <React.Fragment>
                            <ul>
                                {lineas.map((l, i) => {
                                    const p = Muebles.por[l.id];
                                    return (
                                        <li key={l.id + JSON.stringify(l.o)} style={{ "--c": `var(--${p.color})` }}>
                                            <DibujoMueble id={l.id} o={l.o} quieto />
                                            <div>
                                                <h3>{p.nombre}</h3>
                                                <p>{medidasTienda(l.id, l.o)}{!p.fijo && <React.Fragment><br />{Muebles.madera(l.o.mad).nombre}{l.o.ex && `, ${p.extra.nombre.toLowerCase()}`}</React.Fragment>}</p>
                                                <div class="tie-linea">
                                                    <button type="button" aria-label={`Quitar uno: ${p.nombre}`} onClick={() => carritoTienda.suma(i, -1)}>−</button><span>{l.n}</span>
                                                    <button type="button" aria-label={`Agregar uno: ${p.nombre}`} onClick={() => carritoTienda.suma(i, 1)}>+</button><b>{pesosTienda(l.n * Muebles.precio(l.id, l.o))}</b>
                                                </div>
                                            </div>
                                        </li>
                                    );
                                })}
                            </ul>
                            <div class="tie-cuentas">
                                <label>Envío a <select value={ciudad} onChange={(e) => setCiudad(+e.target.value)}>{CIUDADES_TIENDA.map((x, i) => <option key={i} value={i}>{x.label}</option>)}</select><b>{pesosTienda(envio)}</b></label>
                                <p>Tarda unos <b>{dias} días hábiles</b>.</p>
                                <p class="tie-total"><span>Total</span><b>{pesosTienda(total)}</b></p>
                                {TIENDA_CERRADA && <p>Precios de referencia. Todavía no recibimos pedidos.</p>}
                                <button type="button" class="ini-boton" onClick={() => setPedido(true)}>Hacer el pedido</button>
                            </div>
                        </React.Fragment>
                    )}
                </DialogoTienda>
            );
        }

        function Tienda() {
            const [grupo, setGrupo] = React.useState("todo");
            const [orden, setOrden] = React.useState("vitrina");
            const [ficha, setFicha] = React.useState(null);
            const { abierto } = usaCarrito();
            React.useEffect(() => () => carritoTienda.abre(false), []);
            let lista = VITRINA_TIENDA.filter(([id]) => grupo === "todo" || Muebles.por[id].grupo === grupo);
            if (ORDENES_TIENDA[orden]) lista = [...lista].sort((a, b) => ORDENES_TIENDA[orden](Muebles.por[a[0]], Muebles.por[b[0]]));
            const conFormas = grupo === "todo" && orden === "vitrina";
            return (
                <div class="ini flex-1 min-h-0 overflow-y-auto">
                    <section class="tie">
                        <header>
                            <h1>Muebles para músicos</h1>
                            <div>
                                <p>Se hacen a tu medida y en la madera que escojas. Lo que se vende aquí mantiene gratis el Taller.</p>
                                {TIENDA_CERRADA && <p><b>Abrimos pronto.</b> Los precios y los plazos son de referencia.</p>}
                            </div>
                        </header>
                        <div class="tie-barra">
                            <div role="group" aria-label="Qué buscas">
                                {GRUPOS_TIENDA.map(g => <button key={g.id} type="button" aria-pressed={grupo === g.id} onClick={() => setGrupo(g.id)}>{g.label}</button>)}
                            </div>
                            <label>Ordenar <select value={orden} onChange={(e) => setOrden(e.target.value)}>
                                <option value="vitrina">Destacados</option><option value="menos">Menor precio</option><option value="mas">Mayor precio</option><option value="pronto">Listo antes</option>
                            </select></label>
                        </div>
                        <div class="tie-rejilla">
                            {lista.map(([id, forma]) => <TarjetaTienda key={id} id={id} forma={conFormas && forma} onVer={(q, o) => setFicha({ id: q, o })} />)}
                        </div>
                    </section>
                    <PieSitio />
                    {ficha && <FichaTienda key={ficha.id} id={ficha.id} de={ficha.o} onVer={(id) => setFicha({ id })} onCerrar={() => setFicha(null)} />}
                    {abierto && <CajonTienda onCerrar={() => carritoTienda.abre(false)} />}
                </div>
            );
        }
