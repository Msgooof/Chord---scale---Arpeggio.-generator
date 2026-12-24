        /* =====================================================================
         * LA BIBLIOTECA (0.3)
         *
         * Todo lo guardado en un sitio: canciones, ejercicios y
         * acordes. Antes cada cosa tenía su gestor dentro de su sección (y los
         * acordes, dentro de Canción); aquí se ven juntos y se gestionan igual.
         *
         * Lo que la Biblioteca sabe de cada pieza que no es de la pieza —si
         * está fijada, sus etiquetas, cuándo se tocó— va en su propia clave
         * (`kharo.biblioteca.v1`), por id. Así Prime, que normaliza canciones
         * y ejercicios tirando lo que no conoce, no lo borra al guardar.
         * ===================================================================== */
        const CLAVE_META_BIBLIOTECA = "kharo.biblioteca.v1";
        const CLAVE_VISTA_BIBLIOTECA = "kharo.v03.biblioteca.vista";

        function leerMetaBiblioteca() {
            try {
                const v = JSON.parse(localStorage.getItem(CLAVE_META_BIBLIOTECA) || "{}");
                return v && typeof v === "object" && !Array.isArray(v) ? v : {};
            } catch (e) { return {}; }
        }
        function guardarMetaBiblioteca(meta) {
            try { localStorage.setItem(CLAVE_META_BIBLIOTECA, JSON.stringify(meta)); } catch (e) {}
        }

        // Los ids de Kharo llevan dentro la hora en que se crearon
        // (`newId`: prefijo-<Date.now() en base 36><azar>). Es la fecha de
        // respaldo para lo que la Biblioteca todavía no ha visto cambiar.
        function fechaDeId(id) {
            const m = /^[a-z]+-([0-9a-z]{8})/.exec(String(id || ""));
            if (!m) return 0;
            const t = parseInt(m[1], 36);
            return t > 1.4e12 && t < 4e12 ? t : 0;
        }

        function haceCuanto(ms) {
            if (!ms) return "";
            const s = (Date.now() - ms) / 1000;
            if (s < 60) return "ahora mismo";
            if (s < 3600) { const n = Math.round(s / 60); return `hace ${n} min`; }
            if (s < 86400) { const n = Math.round(s / 3600); return `hace ${n} ${n === 1 ? "hora" : "horas"}`; }
            const d = Math.round(s / 86400);
            if (d === 1) return "ayer";
            if (d < 30) return `hace ${d} días`;
            return new Date(ms).toLocaleDateString("es", { day: "numeric", month: "short", year: "numeric" });
        }

        const TIPOS_BIBLIOTECA = [
            ...(CANCION_VISIBLE ? [{ id: "cancion", label: "Canciones", uno: "canción", icono: "cancion", genero: "f" }] : []),
            { id: "ejercicio", label: "Ejercicios", uno: "ejercicio", icono: "ejercicios", genero: "m" },
            { id: "acorde", label: "Acordes", uno: "acorde", icono: "acordes", genero: "m" }
        ];
        const tipoBib = (id) => TIPOS_BIBLIOTECA.find(t => t.id === id);
        const claveItem = (it) => `${it.tipo}:${it.id}`;

        /* La miniatura de cada tipo: lo de verdad, en pequeño. */
        function MiniaturaItem({ item }) {
            if (item.tipo === "acorde") {
                return <div class="k3-mini k3-mini--acorde"><DiagramaKharo escena={escenaDeAcorde(item.datos, "dedos", null)} /></div>;
            }
            if (item.tipo === "ejercicio") {
                const paso = item.datos.pasos[0];
                return (
                    <div class="k3-mini k3-mini--ejercicio">
                        {paso ? <DiagramaDePaso paso={paso} /> : <span class="k3-mini__vacio">Sin pasos todavía</span>}
                        {item.datos.pasos.length > 1 && <span class="k3-mini__mas">+{item.datos.pasos.length - 1}</span>}
                    </div>
                );
            }
            // Canción: no tiene un dibujo propio que quepa; se enseñan sus
            // acordes como fichas, que es lo que se reconoce de un vistazo.
            const nombres = item.acordesUsados || [];
            return (
                <div class="k3-mini k3-mini--cancion">
                    {nombres.length ? (
                        <div class="k3-mini__acordes">
                            {nombres.slice(0, 8).map((n, i) => <span key={i} class="k3-mini__acorde">{n}</span>)}
                            {nombres.length > 8 && <span class="k3-mini__acorde k3-mini__acorde--mas">+{nombres.length - 8}</span>}
                        </div>
                    ) : <span class="k3-mini__vacio">Sin acordes todavía</span>}
                </div>
            );
        }

        /* --- UNA TARJETA ---------------------------------------------------------- */
        function TarjetaBiblioteca({ item, vista, elegido, seleccionando, renombrando, onElegir, onAbrir, onMenu, onFijar, onRenombrar, onCancelarRenombre, onTeclas }) {
            const t = tipoBib(item.tipo);
            const [nombre, setNombre] = useState(item.titulo);
            const campo = useRef(null);
            useEffect(() => {
                if (renombrando) { setNombre(item.titulo); setTimeout(() => { if (campo.current) { campo.current.focus(); campo.current.select(); } }, 0); }
            }, [renombrando]);

            const confirmar = () => {
                const limpio = nombre.trim();
                if (limpio && limpio !== item.titulo) onRenombrar(limpio);
                else onCancelarRenombre();
            };

            return (
                <article
                    class={`k3-item k3-item--${vista} ${elegido ? "k3-item--elegido" : ""} ${item.abierto ? "k3-item--abierto" : ""}`}
                    onContextMenu={(e) => { e.preventDefault(); onMenu({ x: e.clientX, y: e.clientY }); }}
                    onKeyDown={onTeclas}
                >
                    <label class={`k3-item__elegir ${seleccionando ? "k3-item__elegir--visible" : ""}`}>
                        <input type="checkbox" checked={elegido} onChange={() => {}} onClick={(e) => onElegir(e.shiftKey)}
                            aria-label={`Elegir ${t.uno} «${item.titulo}»`} />
                    </label>

                    {vista === "rejilla" && (
                        <button type="button" class="k3-item__mini" onClick={onAbrir} tabIndex={-1} aria-hidden="true">
                            <MiniaturaItem item={item} />
                        </button>
                    )}

                    <div class="k3-item__cuerpo">
                        <div class="k3-item__tipo">
                            <Icono nombre={t.icono} tam={14} />
                            <span>{t.uno}</span>
                            {item.abierto && <span class="k3-item__abierto">{t.genero === "f" ? "abierta" : "abierto"}</span>}
                        </div>
                        {renombrando ? (
                            <input
                                ref={campo}
                                type="text"
                                class="k-field k3-item__renombrar"
                                value={nombre}
                                aria-label={`Nuevo nombre de «${item.titulo}»`}
                                onChange={(e) => setNombre(e.target.value)}
                                onBlur={confirmar}
                                onKeyDown={(e) => {
                                    e.stopPropagation();
                                    if (e.key === "Enter") { e.preventDefault(); confirmar(); }
                                    if (e.key === "Escape") { e.preventDefault(); onCancelarRenombre(); }
                                }}
                            />
                        ) : (
                            <h3 class="k3-item__titulo">
                                <button type="button" onClick={onAbrir} class="k3-item__abrir" title={`Abrir «${item.titulo}» (Enter) · Renombrar (F2)`}>
                                    {item.titulo || "Sin título"}
                                </button>
                            </h3>
                        )}
                        <p class="k3-item__resumen">{item.resumen}</p>
                        {(item.etiquetas.length > 0 || item.fecha) && (
                            <div class="k3-item__pie">
                                {item.etiquetas.map(e => <span key={e} class="k3-etiqueta">#{e}</span>)}
                                {item.fecha ? <span class="k3-item__fecha">{haceCuanto(item.fecha)}</span> : null}
                            </div>
                        )}
                    </div>

                    <div class="k3-item__acciones">
                        <BotonIcono icono="fijar" etiqueta={item.fijado ? `Desfijar «${item.titulo}»` : `Fijar «${item.titulo}» arriba`} activo={item.fijado} onClick={onFijar} />
                        <BotonIcono icono="mas" etiqueta={`Más acciones de «${item.titulo}»`}
                            onClick={(e) => { const r = e.currentTarget.getBoundingClientRect(); onMenu({ x: r.right - 220, y: r.bottom + 4 }); }}
                            extra={{ "aria-haspopup": "menu" }} />
                    </div>
                </article>
            );
        }

        /* --- EL DIÁLOGO DE ETIQUETAS ----------------------------------------------- */
        function DialogoEtiquetas({ titulo, actuales, todas, onCambio, onCerrar }) {
            const [texto, setTexto] = useState("");
            const limpiar = (s) => s.trim().replace(/^#/, "").replace(/\s+/g, " ").slice(0, 24);
            const anadir = (e) => {
                const v = limpiar(e);
                if (!v || actuales.some(x => x.toLowerCase() === v.toLowerCase())) { setTexto(""); return; }
                onCambio([...actuales, v]);
                setTexto("");
            };
            const sugeridas = todas.filter(e => !actuales.includes(e) && (!texto || e.toLowerCase().includes(texto.toLowerCase())));
            return (
                <Dialogo titulo={titulo} ancho="440px" onCerrar={onCerrar}
                    descripcion="Sirven para agrupar: «Repertorio», «Calentamiento», «Para el ensayo»…"
                    acciones={<button type="button" onClick={onCerrar} class="k-btn k-btn--primary k-btn--touch px-4 py-2.5 k-text-sm">Listo</button>}>
                    <div class="k3-etiquetas-editor">
                        {actuales.length ? actuales.map(e => (
                            <span key={e} class="k3-etiqueta k3-etiqueta--quitar">
                                #{e}
                                <button type="button" aria-label={`Quitar la etiqueta ${e}`} onClick={() => onCambio(actuales.filter(x => x !== e))}><Icono nombre="cerrar" tam={12} /></button>
                            </span>
                        )) : <p class="k2-ayuda">Todavía sin etiquetas.</p>}
                    </div>
                    <Campo etiqueta="Añadir una etiqueta">
                        {(id) => (
                            <input id={id} type="text" value={texto} maxLength={24} placeholder="Escribe y pulsa Enter"
                                onChange={(e) => setTexto(e.target.value)}
                                onKeyDown={(e) => { if (e.key === "Enter" || e.key === ",") { e.preventDefault(); anadir(texto); } }} />
                        )}
                    </Campo>
                    {sugeridas.length > 0 && (
                        <div class="k3-etiquetas-editor">
                            {sugeridas.slice(0, 12).map(e => (
                                <button key={e} type="button" class="k3-etiqueta k3-etiqueta--sugerida" onClick={() => anadir(e)}>+ #{e}</button>
                            ))}
                        </div>
                    )}
                </Dialogo>
            );
        }

        /* --- LA VISTA -------------------------------------------------------------- */
        function Biblioteca({ items, todasLasEtiquetas, onAbrir, onNuevo, onRenombrar, onDuplicar, onBorrar, onBorrarVarios,
                              onFijar, onEtiquetas, onImprimir, onCopia, onAviso }) {
            const [vistaGuardada] = useState(() => {
                try { return JSON.parse(localStorage.getItem(CLAVE_VISTA_BIBLIOTECA) || "{}") || {}; } catch (e) { return {}; }
            });
            const [tipo, setTipo] = useState(tipoBib(vistaGuardada.tipo) ? vistaGuardada.tipo : "todo");
            const [orden, setOrden] = useState(vistaGuardada.orden || "recientes");
            const [vista, setVista] = useState(vistaGuardada.vista || "rejilla");
            const [soloFijados, setSoloFijados] = useState(false);
            const [etiqueta, setEtiqueta] = useState(null);
            const [busqueda, setBusqueda] = useState("");
            const [elegidos, setElegidos] = useState(() => new Set());
            const [ultimoElegido, setUltimoElegido] = useState(null);
            const [renombrando, setRenombrando] = useState(null);
            const [menu, setMenu] = useState(null);
            const [menuNuevo, setMenuNuevo] = useState(null);
            const [editarEtiquetas, setEditarEtiquetas] = useState(null); // [claves]
            const [borrarVarios, setBorrarVarios] = useState(null);
            const [usos, setUsos] = useState(null);
            const buscador = useRef(null);
            const raiz = useRef(null);

            useEffect(() => {
                try { localStorage.setItem(CLAVE_VISTA_BIBLIOTECA, JSON.stringify({ tipo, orden, vista })); } catch (e) {}
            }, [tipo, orden, vista]);

            // Una etiqueta elegida que ya no existe (se quitó de todo) deja de filtrar.
            useEffect(() => { if (etiqueta && !todasLasEtiquetas.includes(etiqueta)) setEtiqueta(null); }, [todasLasEtiquetas, etiqueta]);

            const cuenta = (id) => items.filter(i => i.tipo === id).length;
            const texto = busqueda.trim().toLowerCase();
            const visibles = items
                .filter(i => tipo === "todo" || i.tipo === tipo)
                .filter(i => !soloFijados || i.fijado)
                .filter(i => !etiqueta || i.etiquetas.includes(etiqueta))
                .filter(i => !texto || (i.titulo + " " + i.resumen + " " + i.etiquetas.join(" ") + " " + tipoBib(i.tipo).uno).toLowerCase().includes(texto))
                .sort((a, b) => {
                    if (a.fijado !== b.fijado) return a.fijado ? -1 : 1;
                    if (orden === "nombre") return a.titulo.localeCompare(b.titulo, "es", { sensitivity: "base" });
                    if (orden === "tipo") return TIPOS_BIBLIOTECA.findIndex(t => t.id === a.tipo) - TIPOS_BIBLIOTECA.findIndex(t => t.id === b.tipo) || (b.fecha - a.fecha);
                    return (b.fecha || 0) - (a.fecha || 0);
                });

            const filtrando = tipo !== "todo" || soloFijados || etiqueta || texto;
            const recientes = filtrando ? [] : items.filter(i => i.visto).sort((a, b) => b.visto - a.visto).slice(0, 4);

            const elegidosLista = items.filter(i => elegidos.has(claveItem(i)));
            const seleccionando = elegidos.size > 0;

            const elegir = (item, conMayus) => {
                const clave = claveItem(item);
                setElegidos(prev => {
                    const nuevo = new Set(prev);
                    if (conMayus && ultimoElegido) {
                        const a = visibles.findIndex(i => claveItem(i) === ultimoElegido);
                        const b = visibles.findIndex(i => claveItem(i) === clave);
                        if (a !== -1 && b !== -1) {
                            visibles.slice(Math.min(a, b), Math.max(a, b) + 1).forEach(i => nuevo.add(claveItem(i)));
                            return nuevo;
                        }
                    }
                    if (nuevo.has(clave)) nuevo.delete(clave); else nuevo.add(clave);
                    return nuevo;
                });
                setUltimoElegido(clave);
            };
            const limpiarSeleccion = () => { setElegidos(new Set()); setUltimoElegido(null); };

            // Lo que se borra deja de estar elegido.
            useEffect(() => {
                setElegidos(prev => {
                    const existen = new Set(items.map(claveItem));
                    const nuevo = new Set([...prev].filter(k => existen.has(k)));
                    return nuevo.size === prev.size ? prev : nuevo;
                });
            }, [items]);

            /* Atajos de la vista: «/» busca, Ctrl+A elige todo lo visible y Esc
             * suelta la selección. No se disparan escribiendo en un campo. */
            useEffect(() => {
                const alPulsar = (e) => {
                    const foco = document.activeElement;
                    const enCampo = foco && (foco.tagName === "INPUT" && foco.type !== "checkbox" || foco.tagName === "TEXTAREA" || foco.tagName === "SELECT");
                    if (document.querySelector(".ks-dialogo")) return;
                    if (e.key === "/" && !enCampo) { e.preventDefault(); if (buscador.current) buscador.current.focus(); return; }
                    if ((e.ctrlKey || e.metaKey) && (e.key || "").toLowerCase() === "a" && !enCampo) {
                        e.preventDefault();
                        setElegidos(new Set(visibles.map(claveItem)));
                        return;
                    }
                    if (e.key === "Escape" && !enCampo && elegidos.size) { e.preventDefault(); limpiarSeleccion(); }
                };
                window.addEventListener("keydown", alPulsar);
                return () => window.removeEventListener("keydown", alPulsar);
            });

            const accionesDe = (item) => {
                const t = tipoBib(item.tipo);
                const lista = [
                    { label: "Abrir", hacer: () => onAbrir(item) },
                    { label: "Renombrar", ayuda: "F2", hacer: () => setRenombrando(claveItem(item)) },
                    { label: "Duplicar", hacer: () => onDuplicar(item) },
                    { label: item.fijado ? "Desfijar" : "Fijar arriba", hacer: () => onFijar([item], !item.fijado) },
                    { label: "Etiquetas…", hacer: () => setEditarEtiquetas([claveItem(item)]) },
                    { label: "Descargar PDF", hacer: () => onImprimir([item], "pdf") },
                    { label: "Imprimir", hacer: () => onImprimir([item], "imprimir") }
                ];
                if (item.tipo !== "acorde") lista.push({ label: "Guardar copia de seguridad", ayuda: "Un archivo JSON", hacer: () => onCopia(item) });
                if (item.tipo === "acorde" && item.usadoEn && item.usadoEn.length) {
                    lista.push({ label: `Dónde se usa (${item.usadoEn.length})`, hacer: () => setUsos(item) });
                }
                lista.push({ label: `Borrar ${t.genero === "f" ? "esta" : "este"} ${t.uno}`, hacer: () => onBorrar(item), estilo: { color: 'var(--k-danger)' } });
                return lista;
            };

            const teclasDe = (item) => (e) => {
                if (e.target.tagName === "INPUT" && e.target.type !== "checkbox") return;
                if (e.key === "F2") { e.preventDefault(); setRenombrando(claveItem(item)); }
                else if (e.key === "Delete") { e.preventDefault(); onBorrar(item); }
                else if (e.key === " " && e.target.tagName !== "BUTTON") { e.preventDefault(); elegir(item, e.shiftKey); }
            };

            const tarjeta = (item, enRecientes) => (
                <TarjetaBiblioteca
                    key={(enRecientes ? "r-" : "") + claveItem(item)}
                    item={item}
                    vista={enRecientes ? "rejilla" : vista}
                    elegido={elegidos.has(claveItem(item))}
                    seleccionando={seleccionando}
                    renombrando={!enRecientes && renombrando === claveItem(item)}
                    onElegir={(mayus) => elegir(item, mayus)}
                    onAbrir={() => onAbrir(item)}
                    onMenu={(pos) => setMenu({ item, ...pos })}
                    onFijar={() => onFijar([item], !item.fijado)}
                    onRenombrar={(n) => { onRenombrar(item, n); setRenombrando(null); }}
                    onCancelarRenombre={() => setRenombrando(null)}
                    onTeclas={teclasDe(item)}
                />
            );

            const etiquetasEditadas = editarEtiquetas ? items.filter(i => editarEtiquetas.includes(claveItem(i))) : [];
            // Con varias piezas, se editan las que tienen TODAS en común.
            const comunes = etiquetasEditadas.length
                ? etiquetasEditadas[0].etiquetas.filter(e => etiquetasEditadas.every(i => i.etiquetas.includes(e)))
                : [];

            const vacioPorTipo = {
                todo: { texto: "Aquí va a vivir todo lo que guardes: canciones, ejercicios y acordes. Empieza por uno.", accion: null },
                cancion: { texto: "Aún no hay canciones.", accion: { label: "Crear una canción", tipo: "cancion" } },
                ejercicio: { texto: "Aún no hay ejercicios.", accion: { label: "Crear un ejercicio", tipo: "ejercicio" } },
                acorde: { texto: "Aún no hay acordes. Se guardan desde Acordes, con «Guardar acorde».", accion: { label: "Ir a Acordes", tipo: "acorde" } }
            };

            return (
                <div class="k3-bib" ref={raiz}>
                    <div class="k3-bib__cabeza">
                        <div class="k3-bib__fila">
                            <h1 class="k3-bib__titulo k21-titulo">Biblioteca</h1>
                            <span class="k3-bib__total">{items.length} {items.length === 1 ? "pieza" : "piezas"}</span>
                            <div class="k2-doc__empuje"></div>
                            <button type="button" class="k-btn k-btn--primary k-btn--touch k2-boton-texto" aria-haspopup="menu"
                                onClick={(e) => { const r = e.currentTarget.getBoundingClientRect(); setMenuNuevo({ x: r.right - 212, y: r.bottom + 4 }); }}>
                                <Icono nombre="sumar" />
                                <span>Nuevo</span>
                            </button>
                        </div>

                        <div class="k3-bib__fila">
                            <label class="k3-bib__buscar">
                                <Icono nombre="buscar" tam={16} />
                                <span class="k2-oculto">Buscar en la biblioteca</span>
                                <input ref={buscador} type="search" value={busqueda} placeholder="Buscar  ( / )"
                                    onChange={(e) => setBusqueda(e.target.value)}
                                    onKeyDown={(e) => { if (e.key === "Escape") { setBusqueda(""); e.currentTarget.blur(); } }} />
                            </label>
                            <div class="k3-bib__orden">
                                <label class="k2-oculto" htmlFor="k3-bib-orden">Ordenar</label>
                                <select id="k3-bib-orden" value={orden} onChange={(e) => setOrden(e.target.value)} class="k-field">
                                    <option value="recientes">Recientes primero</option>
                                    <option value="nombre">Por nombre</option>
                                    <option value="tipo">Por tipo</option>
                                </select>
                            </div>
                            <Segmentado etiqueta={null} tam="sm" valor={vista} onCambio={setVista}
                                opciones={[{ id: "rejilla", label: "Fichas" }, { id: "lista", label: "Lista" }]} />
                        </div>

                        <div class="k3-bib__filtros" role="group" aria-label="Filtrar">
                            {[{ id: "todo", label: "Todo", n: items.length }, ...TIPOS_BIBLIOTECA.map(t => ({ id: t.id, label: t.label, n: cuenta(t.id) }))].map(f => (
                                <button key={f.id} type="button" aria-pressed={tipo === f.id} onClick={() => setTipo(f.id)}
                                    class={`k3-filtro ${tipo === f.id ? "k3-filtro--activo" : ""}`}>
                                    {f.label} <span class="k3-filtro__n">{f.n}</span>
                                </button>
                            ))}
                            <span class="k3-bib__sep" aria-hidden="true"></span>
                            <button type="button" aria-pressed={soloFijados} onClick={() => setSoloFijados(v => !v)}
                                class={`k3-filtro ${soloFijados ? "k3-filtro--activo" : ""}`}>
                                <Icono nombre="fijar" tam={14} /> Fijados
                            </button>
                            {todasLasEtiquetas.map(e => (
                                <button key={e} type="button" aria-pressed={etiqueta === e} onClick={() => setEtiqueta(etiqueta === e ? null : e)}
                                    class={`k3-filtro k3-filtro--etiqueta ${etiqueta === e ? "k3-filtro--activo" : ""}`}>#{e}</button>
                            ))}
                        </div>
                    </div>

                    {seleccionando && (
                        <div class="k3-bib__seleccion" role="toolbar" aria-label="Acciones con lo elegido">
                            <strong>{elegidos.size} {elegidos.size === 1 ? "elegida" : "elegidas"}</strong>
                            <button type="button" class="k-btn k-btn--outline k-btn--touch k2-boton-texto" onClick={() => setElegidos(new Set(visibles.map(claveItem)))}>Elegir todo</button>
                            <div class="k2-doc__empuje"></div>
                            <button type="button" class="k-btn k-btn--outline k-btn--touch k2-boton-texto" onClick={() => onImprimir(elegidosLista, "pdf")}><Icono nombre="exportar" /><span>PDF</span></button>
                            <button type="button" class="k-btn k-btn--outline k-btn--touch k2-boton-texto" onClick={() => onImprimir(elegidosLista, "imprimir")}><Icono nombre="imprimir" /><span>Imprimir</span></button>
                            <button type="button" class="k-btn k-btn--outline k-btn--touch k2-boton-texto" onClick={() => setEditarEtiquetas([...elegidos])}><Icono nombre="etiqueta" /><span>Etiquetar</span></button>
                            <button type="button" class="k-btn k-btn--outline k-btn--touch k2-boton-texto" onClick={() => onFijar(elegidosLista, !elegidosLista.every(i => i.fijado))}>
                                <Icono nombre="fijar" /><span>{elegidosLista.every(i => i.fijado) ? "Desfijar" : "Fijar"}</span>
                            </button>
                            <button type="button" class="k-btn k-btn--danger k-btn--touch k2-boton-texto" onClick={() => setBorrarVarios(elegidosLista)}><Icono nombre="papelera" /><span>Borrar</span></button>
                            <BotonIcono icono="cerrar" etiqueta="Soltar la selección (Esc)" onClick={limpiarSeleccion} />
                        </div>
                    )}

                    <div class="k3-bib__cuerpo">
                        {recientes.length > 0 && (
                            <section class="k3-bib__seccion" aria-labelledby="k3-bib-seguir">
                                <h2 id="k3-bib-seguir" class="k3-bib__subtitulo">Seguir con…</h2>
                                <div class="k3-bib__rejilla k3-bib__rejilla--recientes">
                                    {recientes.map(i => tarjeta(i, true))}
                                </div>
                            </section>
                        )}

                        <section class="k3-bib__seccion" aria-label="Todo lo guardado">
                            {recientes.length > 0 && <h2 class="k3-bib__subtitulo">{tipo === "todo" ? "Todo" : tipoBib(tipo).label}</h2>}
                            {visibles.length === 0 ? (
                                <div class="k3-bib__vacio">
                                    {filtrando && items.length ? (
                                        <React.Fragment>
                                            <p>Nada coincide con eso.</p>
                                            <button type="button" class="k-btn k-btn--outline k-btn--touch k2-boton-texto"
                                                onClick={() => { setBusqueda(""); setTipo("todo"); setSoloFijados(false); setEtiqueta(null); }}>Quitar los filtros</button>
                                        </React.Fragment>
                                    ) : (
                                        <React.Fragment>
                                            <p>{vacioPorTipo[tipo].texto}</p>
                                            {vacioPorTipo[tipo].accion && (
                                                <button type="button" class="k-btn k-btn--primary k-btn--touch k2-boton-texto" onClick={() => onNuevo(vacioPorTipo[tipo].accion.tipo)}>
                                                    {vacioPorTipo[tipo].accion.label}
                                                </button>
                                            )}
                                        </React.Fragment>
                                    )}
                                </div>
                            ) : (
                                <div class={vista === "rejilla" ? "k3-bib__rejilla" : "k3-bib__lista"}>
                                    {visibles.map(i => tarjeta(i, false))}
                                </div>
                            )}
                        </section>
                    </div>

                    {menu && (
                        <MenuContextualAccesible x={menu.x} y={menu.y} titulo={menu.item.titulo} opciones={accionesDe(menu.item)} onCerrar={() => setMenu(null)} />
                    )}
                    {menuNuevo && (
                        <MenuContextualAccesible x={menuNuevo.x} y={menuNuevo.y} titulo="Nuevo" onCerrar={() => setMenuNuevo(null)}
                            opciones={[
                                ...(CANCION_VISIBLE ? [{ label: "Canción", hacer: () => onNuevo("cancion") }] : []),
                                { label: "Ejercicio", hacer: () => onNuevo("ejercicio") },
                                { label: "Acorde (desde el mástil)", hacer: () => onNuevo("acorde") }
                            ]} />
                    )}
                    {editarEtiquetas && etiquetasEditadas.length > 0 && (
                        <DialogoEtiquetas
                            titulo={etiquetasEditadas.length === 1 ? `Etiquetas de «${etiquetasEditadas[0].titulo}»` : `Etiquetas de ${etiquetasEditadas.length} piezas`}
                            actuales={comunes}
                            todas={todasLasEtiquetas}
                            onCambio={(nuevas) => {
                                // Con varias: lo que se añade se añade a todas y lo
                                // que se quita de las comunes se quita de todas.
                                const quitadas = comunes.filter(e => !nuevas.includes(e));
                                const anadidas = nuevas.filter(e => !comunes.includes(e));
                                onEtiquetas(etiquetasEditadas, (actual) => {
                                    const r = actual.filter(e => !quitadas.includes(e));
                                    anadidas.forEach(e => { if (!r.includes(e)) r.push(e); });
                                    return r;
                                });
                            }}
                            onCerrar={() => setEditarEtiquetas(null)}
                        />
                    )}
                    {borrarVarios && (
                        <DialogoBorrar
                            titulo={`¿Borrar ${borrarVarios.length} ${borrarVarios.length === 1 ? "pieza" : "piezas"}?`}
                            pierde={TIPOS_BIBLIOTECA.map(t => {
                                const n = borrarVarios.filter(i => i.tipo === t.id).length;
                                return n ? `${n} ${n === 1 ? t.uno : t.label.toLowerCase()}` : null;
                            }).filter(Boolean).join(", ") + ". Se puede deshacer desde el aviso."}
                            conserva={borrarVarios.some(i => i.tipo === "acorde")
                                ? "Las canciones: sólo pierden los compases con los acordes que borres."
                                : "Todo lo que no has elegido."}
                            textoBorrar="Borrar"
                            onBorrar={() => { onBorrarVarios(borrarVarios); limpiarSeleccion(); }}
                            onCerrar={() => setBorrarVarios(null)}
                        />
                    )}
                    {usos && (
                        <Dialogo titulo={`Dónde se usa «${usos.titulo}»`} ancho="420px" onCerrar={() => setUsos(null)}
                            descripcion="Si lo borras, estas canciones pierden los compases que lo llevan.">
                            <ul class="k3-usos">
                                {usos.usadoEn.map(c => (
                                    <li key={c.id}>
                                        <button type="button" class="k3-usos__enlace" onClick={() => { setUsos(null); onAbrir({ tipo: "cancion", id: c.id }); }}>
                                            <Icono nombre="cancion" tam={16} /> {c.title || "Canción sin título"} <span class="k-chip">{c.veces} {c.veces === 1 ? "compás" : "compases"}</span>
                                        </button>
                                    </li>
                                ))}
                            </ul>
                        </Dialogo>
                    )}
                </div>
            );
        }

        /* --- LA HOJA DE ACORDES -----------------------------------------------------
         * Para imprimir acordes sueltos desde la Biblioteca: una rejilla A4 de
         * diagramas, con la misma tinta que las demás hojas. */
        function HojaDeAcordes({ acordes, titulo }) {
            const porFila = 4, ancho = 170, alto = 214, filas = 4;
            const porPagina = porFila * filas;
            const paginas = [];
            for (let i = 0; i < acordes.length; i += porPagina) paginas.push(acordes.slice(i, i + porPagina));
            if (!paginas.length) paginas.push([]);
            const huecoX = (HOJA.ancho - HOJA.margenX * 2 - porFila * ancho) / (porFila - 1);
            return (
                <div class="space-y-4">
                    {paginas.map((lista, ip) => (
                        <svg key={ip} data-song-sheet="1" width={HOJA.ancho} height={HOJA.alto} viewBox={`0 0 ${HOJA.ancho} ${HOJA.alto}`} class="k-sheet-page">
                            <rect width={HOJA.ancho} height={HOJA.alto} fill={HOJA.papel} />
                            <text x={HOJA.ancho / 2} y={78} textAnchor="middle" fontFamily={SANS_FAMILIA} fontSize="30" fontWeight="800" fill={HOJA.tinta}>{titulo || "Acordes"}</text>
                            <rect x={HOJA.margenX} y={104} width={HOJA.ancho - HOJA.margenX * 2} height={2} fill={HOJA.tinta} />
                            {lista.map((c, i) => (
                                <g key={c.id} transform={`translate(${HOJA.margenX + (i % porFila) * (ancho + huecoX)}, ${130 + Math.floor(i / porFila) * (alto + 26)})`}>
                                    <DiagramaKharo escena={escenaDeAcorde(c, "dedos", null)} ancho={ancho} alto={alto} />
                                </g>
                            ))}
                            <text x={HOJA.ancho / 2} y={HOJA.alto - 28} textAnchor="middle" fontFamily={SANS_FAMILIA} fontSize="10" fill={HOJA.tintaSuave}>
                                {ip + 1} / {paginas.length}   ·   Kharo Studio
                            </text>
                        </svg>
                    ))}
                </div>
            );
        }

        /* --- LA IMPRENTA --------------------------------------------------------------
         * Fuera de la pantalla se montan las hojas de lo que se va a imprimir o
         * a pasar a PDF —aunque no esté abierto—, y la App recoge sus páginas
         * con la misma función que exporta la hoja que estás viendo. */
        function Imprenta({ trabajo, chordLibrary, onLista }) {
            const raiz = useRef(null);
            useEffect(() => {
                // Un respiro para que el navegador haya medido (la hoja de
                // canción mide el texto al pintarse). Temporizador y no
                // requestAnimationFrame: con la pestaña en segundo plano los
                // fotogramas se paran y el PDF no llegaría nunca.
                const t = setTimeout(() => onLista(raiz.current), 120);
                return () => clearTimeout(t);
            }, [trabajo]);
            const acordes = trabajo.items.filter(i => i.tipo === "acorde").map(i => i.datos);
            // En un portal, colgando de <body>: así, al imprimir, basta con
            // esconder todo lo demás que cuelga de <body>.
            return ReactDOM.createPortal((
                <div class="k3-imprenta" ref={raiz} aria-hidden="true">
                    {trabajo.items.filter(i => i.tipo !== "acorde").map(i => (
                        <div key={claveItem(i)} class="k3-imprenta__doc">
                            {i.tipo === "cancion" && <SongSheet song={i.datos} chordLibrary={chordLibrary} />}
                            {i.tipo === "ejercicio" && <ExerciseSheet exercise={i.datos} />}
                        </div>
                    ))}
                    {acordes.length > 0 && (
                        <div class="k3-imprenta__doc">
                            <HojaDeAcordes acordes={acordes} titulo={acordes.length === 1 ? acordes[0].name : "Acordes"} />
                        </div>
                    )}
                </div>
            ), document.body);
        }
