        /* --- LA PORTADA (0.24) --------------------------------------------------
         *
         * Aprobada por Carlos el 2026-12-24. El orden manda: primero para qué
         * sirve la app, después lo que hay en el Taller y al final los
         * instrumentos. Cuatro tramos, y la navegación del sitio arriba.
         *
         * El sonido es el de la app (`synthInstance`) y solo arranca con un
         * clic. Una sola cosa suena a la vez: lo nuevo corta lo anterior.
         * ------------------------------------------------------------------ */
        const NOTAS_INICIO = ["C", "C♯", "D", "D♯", "E", "F", "F♯", "G", "G♯", "A", "A♯", "B"];
        const veces = (n, f) => Array.from({ length: n }, (_, i) => f(i));
        const INICIO_QUIETO = window.matchMedia("(prefers-reduced-motion: reduce)");

        /* Quien toca es siempre uno: `empezar` calla lo anterior y devuelve una
         * ficha; mientras siga `viva`, puede seguir tocando. */
        const sonidoInicio = {
            ficha: null,
            empezar(alParar) {
                this.parar();
                synthInstance.init();
                return (this.ficha = { viva: true, notas: [], alParar });
            },
            async nota(ficha, juego, midi, dura, espera = 0) {
                await synthInstance.esperarMuestras(juego);
                if (!ficha.viva) return;
                synthInstance.grupo = ficha.notas;
                synthInstance.playNote(midi, dura, espera, 0.8, null, juego);
                synthInstance.grupo = null;
            },
            parar() {
                const f = this.ficha;
                if (!f) return;
                this.ficha = null;
                f.viva = false;
                synthInstance.callar(f.notas);
                if (f.alParar) f.alParar();
            }
        };
        const esperaInicio = (ms) => new Promise(ok => setTimeout(ok, ms));

        /* La navegación del sitio: en fila desde 900 px, y detrás de «Menú» en
         * pantallas más estrechas. */
        const PARTES_SITIO = [
            { id: "taller", label: "Taller" },
            { id: "oido", label: "Oído" },
            { id: "foro", label: "Foro" },
            { id: "tienda", label: "Tienda" },
            { id: "about", label: "Sobre el proyecto" },
            { id: "como", label: "Cómo se hizo" }
        ];
        function NavSitio({ vista, onIr }) {
            const [abierto, setAbierto] = React.useState(false);
            React.useEffect(() => {
                if (!abierto) return;
                const tecla = (e) => { if (e.key === "Escape") setAbierto(false); };
                window.addEventListener("keydown", tecla);
                return () => window.removeEventListener("keydown", tecla);
            }, [abierto]);
            return (
                <React.Fragment>
                    <button type="button" class="sitio-menu" aria-expanded={abierto} aria-controls="sitio-nav" onClick={() => setAbierto(!abierto)}>
                        {abierto ? "Cerrar" : "Menú"}
                    </button>
                    <nav id="sitio-nav" class={`sitio-nav${abierto ? " sitio-nav--abierta" : ""}`} aria-label="Kharo">
                        {PARTES_SITIO.map(p => (
                            <button key={p.id} type="button" aria-current={vista === p.id ? "page" : undefined}
                                onClick={() => { setAbierto(false); onIr(p.id); }}>{p.label}</button>
                        ))}
                    </nav>
                </React.Fragment>
            );
        }

        /* La trama del fondo: puntos azul Kharo que crecen hacia dos esquinas. */
        function TramaInicio() {
            const ref = React.useRef(null);
            React.useEffect(() => {
                const lienzo = ref.current;
                const pintar = () => {
                    const w = lienzo.clientWidth, h = lienzo.clientHeight;
                    if (!w) return;
                    const d = Math.min(2, window.devicePixelRatio || 1), paso = 14;
                    const claro = document.documentElement.getAttribute("data-theme") !== "oscuro";
                    lienzo.width = w * d;
                    lienzo.height = h * d;
                    const c = lienzo.getContext("2d");
                    c.scale(d, d);
                    c.fillStyle = getComputedStyle(document.documentElement).getPropertyValue("--azul-kharo").trim();
                    c.globalAlpha = claro ? (w < 760 ? .17 : .3) : (w < 760 ? .35 : .6);
                    c.beginPath();
                    for (let y = 0, f = 0; y < h + paso; y += paso * .866, f++) {
                        for (let x = f % 2 ? paso / 2 : 0; x < w + paso; x += paso) {
                            const r = Math.max(1 - Math.hypot((x - w) / w, y / h) * 1.75, 1 - Math.hypot(x / w, (y - h) / h) * 1.5) * paso * .3;
                            if (r > .35) { c.moveTo(x + r, y); c.arc(x, y, r, 0, 7); }
                        }
                    }
                    c.fill();
                };
                const talla = new ResizeObserver(pintar);
                const tema = new MutationObserver(pintar);
                talla.observe(lienzo);
                tema.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
                return () => { talla.disconnect(); tema.disconnect(); };
            }, []);
            return <canvas ref={ref} class="ini-trama" aria-hidden="true" />;
        }

        /* --- EL INICIO: el círculo y la lista ------------------------------------
         * Elegir una línea cambia el diagrama y lo toca. El arco avanza mientras
         * suena; al terminar vuelve a su sitio, se pasa un poco y rebota.
         * `puntos` son [cuerda, traste], en el orden en que suenan; `paso`, los ms
         * entre notas (0 = rasgueo). */
        const LISTA_INICIO = [
            { nombre: "Acordes", color: "acordes", texto: "Pon las notas y el nombre sale solo.", puntos: [[1, 3], [2, 2], [3, 0], [4, 1], [5, 0]], paso: 0 },
            { nombre: "Escalas", color: "escalas", texto: "Míralas en el mástil y escúchalas en orden.", puntos: [[1, 3], [2, 0], [2, 2], [2, 3], [3, 0], [3, 2], [4, 0], [4, 1]], paso: 300 },
            { nombre: "Arpegios", color: "arpegios", texto: "33 tipos, de la tríada a la trecena.", puntos: [[1, 3], [2, 2], [3, 0], [3, 4], [4, 1], [5, 0], [5, 3]], paso: 260 },
            { nombre: "Drops", color: "drops", texto: "El mismo acorde en otras cuerdas y posiciones.", puntos: [[2, 2], [3, 4], [4, 1], [5, 3]], paso: 240 }
        ];
        const CUERDAS_INICIO = [40, 45, 50, 55, 59, 64];
        const GRADO_INICIO = [1, 2, 2, 3, 3, 4, 5, 5, 6, 6, 7, 7];   // de semitonos sobre C a grado
        const ARCO_QUIETO = .25;

        function InicioLista({ onIr }) {
            const [elegida, setElegida] = React.useState(0);
            const [suenan, setSuenan] = React.useState([]);
            const arcoRef = React.useRef(null), bolaRef = React.useRef(null);
            const donde = React.useRef(ARCO_QUIETO), vuelo = React.useRef(0);
            const sec = LISTA_INICIO[elegida], color = `var(--seccion-${sec.color})`;

            const arco = (v) => {
                donde.current = v;
                if (!arcoRef.current) return;
                const a = v * 2 * Math.PI;
                arcoRef.current.setAttribute("stroke-dasharray", `${v * 100} 100`);
                bolaRef.current.setAttribute("cx", 300 + 284 * Math.sin(a));
                bolaRef.current.setAttribute("cy", 300 - 284 * Math.cos(a));
            };
            const volver = () => {
                setSuenan([]);
                const id = ++vuelo.current, desde = donde.current - ARCO_QUIETO, t0 = performance.now();
                if (INICIO_QUIETO.matches) { arco(ARCO_QUIETO); return; }
                const cuadro = () => {
                    if (id !== vuelo.current) return;
                    const t = (performance.now() - t0) / 1000;
                    if (t > 1.1) { arco(ARCO_QUIETO); return; }
                    arco(ARCO_QUIETO + desde * Math.exp(-4.6 * t) * Math.cos(9.5 * t));
                    requestAnimationFrame(cuadro);
                };
                cuadro();
            };
            React.useLayoutEffect(() => { arco(ARCO_QUIETO); return () => { vuelo.current++; }; }, []);

            const tocar = async (i) => {
                const l = LISTA_INICIO[i];
                const ficha = sonidoInicio.empezar(volver);
                const id = ++vuelo.current, desde = donde.current - ARCO_QUIETO;
                setElegida(i);
                setSuenan([]);
                await synthInstance.esperarMuestras("guitar-acoustic");
                if (!ficha.viva) return;
                const total = l.paso ? l.paso * l.puntos.length + 500 : 1800, t0 = performance.now();
                const cuadro = () => {
                    if (id !== vuelo.current) return;
                    const t = performance.now() - t0;
                    arco(ARCO_QUIETO + .5 * Math.min(1, t / total) + desde * Math.exp(-t / 90));
                    requestAnimationFrame(cuadro);
                };
                cuadro();
                for (let k = 0; k < l.puntos.length; k++) {
                    if (!ficha.viva) return;
                    const [c, t] = l.puntos[k];
                    setSuenan(l.paso ? [k] : (antes) => [...antes, k]);
                    sonidoInicio.nota(ficha, "guitar-acoustic", CUERDAS_INICIO[c] + t, l.paso ? .5 : 1.7);
                    await esperaInicio(l.paso || 35);
                }
                await esperaInicio(l.paso ? 500 : 1600);
                if (ficha.viva) sonidoInicio.parar();
            };

            const x = (c) => 34 + c * 38, y = (t) => 44 + t * 62;
            return (
                <section class="ini-inicio">
                    <TramaInicio />
                    <div class="ini-plato">
                        <div class="ini-circulo">
                            <svg viewBox="0 0 600 600" aria-hidden="true">
                                <circle cx="300" cy="300" r="268" class="ini-circulo__aro" />
                                <circle cx="300" cy="300" r="190" class="ini-circulo__hoja" />
                                <circle cx="300" cy="300" r="284" class="ini-circulo__via" />
                                <circle ref={arcoRef} cx="300" cy="300" r="284" fill="none" stroke={color} strokeWidth="5" pathLength="100" transform="rotate(-90 300 300)" />
                                <circle ref={bolaRef} r="11" fill={color} />
                            </svg>
                            <svg class="ini-circulo__mastil" viewBox="0 0 258 306" role="img" aria-label={`Diagrama de ${sec.nombre.toLowerCase()}`}>
                                {veces(5, t => <line key={"t" + t} x1="34" x2="224" y1={y(t)} y2={y(t)} stroke="currentColor" strokeWidth={t ? 1.5 : 6} opacity={t ? .45 : 1} />)}
                                {veces(6, c => <line key={"c" + c} x1={x(c)} x2={x(c)} y1="44" y2={y(4)} stroke="currentColor" strokeWidth="2" />)}
                                {sec.puntos.map(([c, t], k) => (
                                    <circle key={"p" + k} cx={x(c)} cy={t ? y(t) - 31 : 24} r="14"
                                        fill={suenan.includes(k) ? "var(--lima)" : `var(--grado-${GRADO_INICIO[(CUERDAS_INICIO[c] + t) % 12]})`} />
                                ))}
                            </svg>
                        </div>
                    </div>
                    <div class="ini-texto">
                        <h1>Dibuja, escucha y practica</h1>
                        <p>Kharo Studio es una app gratis de acordes, escalas y ejercicios para guitarra, bajo y ukelele.</p>
                        <ol class="ini-lista">
                            {LISTA_INICIO.map((l, i) => (
                                <li key={l.nombre}>
                                    <button type="button" aria-pressed={i === elegida} onClick={() => tocar(i)} style={{ "--c": `var(--seccion-${l.color})` }}>
                                        <span class="ini-lista__num">{i + 1}</span>
                                        <span class="ini-lista__nombre">{l.nombre}</span>
                                        <span class="ini-lista__texto">{l.texto}</span>
                                        <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M6 3.5v17l14-8.5z" /></svg>
                                    </button>
                                </li>
                            ))}
                        </ol>
                        <button type="button" class="ini-boton" onClick={() => onIr("taller")}>Abrir el Taller</button>
                    </div>
                </section>
            );
        }

        /* --- TODO LO QUE HAY EN EL TALLER -----------------------------------------
         * La tarjeta va en el color de su sección, con su icono del raíl. Al
         * acercarse, el icono sale, el diagrama se dibuja y las notas saltan en el
         * orden en que se tocan. Los dibujos van en 200 × 140, con cuatro clases:
         * l y f (línea fina y gruesa), k (trazo claro) y p (nota). */
        const DIBUJOS_TALLER = (() => {
            const varios = (n, f) => veces(n, f).join("");
            const p = (cx, cy, r) => `<circle class="p" cx="${cx}" cy="${cy}" r="${r}"/>`;
            const linea = (clase, d) => `<path pathLength="1" class="${clase}" d="${d}"/>`;
            const mastil = varios(6, i => linea("l", `M22 ${32 + i * 15}H178`)) + varios(6, t => linea(t ? "l" : "f", `M${22 + t * 31.2} 32v75`));
            const notas = (lista, r) => lista.map(q => p(q[0], q[1], r)).join("");
            return {
                acordes: varios(6, i => linea("l", `M${38 + i * 14} 24v92`)) + varios(5, t => linea(t ? "l" : "f", `M38 ${24 + t * 23}h70`))
                    + notas([[52, 81.5], [66, 58.5], [94, 35.5]], 6.5) + `<text x="132" y="84" style="font-size:52px">C</text>`,
                escalas: mastil + notas([[37, 107], [100, 107], [37, 92], [69, 92], [100, 92], [37, 77], [100, 77], [131, 77]], 6.5),
                arpegios: mastil + linea("f", "M100 107L69 92L38 77L38 62L131 47L163 32") + notas([[100, 107], [69, 92], [38, 77], [38, 62], [131, 47], [163, 32]], 7),
                drops: notas([[56, 32], [56, 53], [56, 74], [56, 95], [144, 32], [144, 74], [144, 95], [144, 118]], 9) + linea("f", "M74 53C104 53 96 118 126 118M118 110l8 8-8 8"),
                libre: mastil + linea("k", "M38 92C62 20 86 128 112 62S150 40 164 78") + notas([[38, 92], [112, 62], [164, 78]], 7),
                ejercicios: varios(5, i => linea("l", `M18 ${46 + i * 12}H182`)) + [[42, 88], [72, 76], [102, 64], [132, 70], [162, 52]].map(q => linea("f", `M${q[0] + 7} ${q[1]}v-34`) + p(q[0], q[1], 8)).join(""),
                banda: ["C", "Am", "F", "G"].map((a, i) => `<text x="22" y="${40 + i * 27}" style="font-size:20px">${a}</text>`
                    + varios(4, k => k ? `<circle pathLength="1" class="l b" cx="${74 + k * 32}" cy="${33 + i * 27}" r="9"/>` : p(74, 33 + i * 27, 10))).join(""),
                drone: `<g class="onda">${linea("k", "M-50 58" + "q12.5 -42 25 0t25 0".repeat(8))}${linea("f", "M-50 96" + "q25 -26 50 0t50 0".repeat(4))}</g>`,
                metronomo: linea("f", "M72 122h56L116 24H84z") + `<g class="aguja">${linea("k", "M100 108V26")}${p(100, 52, 9)}</g>`,
                afinador: linea("f", "M34 104A70 70 0 0 1 166 104") + varios(7, i => {
                    const a = Math.PI * (1.08 + i * .14), en = (r) => `${100 + r * Math.cos(a)} ${112 + r * Math.sin(a)}`;
                    return linea("l", `M${en(78)}L${en(64)}`);
                }) + `<g class="afina">${linea("k", "M100 116V48")}</g>${p(100, 116, 9)}`
            };
        })();
        /* Cuándo salta cada nota, en ms. La vuelta entera (y la animación) está en
         * estilos/inicio.css, en `.ini-toca-…`. */
        const seguidas = (n, paso) => veces(n, k => k * paso);
        const SALTOS_TALLER = {
            acordes: [0, 60, 120], escalas: seguidas(8, 190), arpegios: seguidas(6, 190), drops: [180, 120, 60, 0, 980, 920, 860, 800],
            libre: seguidas(3, 220), ejercicios: seguidas(5, 190), banda: seguidas(16, 160)
        };
        const HERRAMIENTAS_INICIO = [
            { id: "chord", icono: "acordes", nombre: "Acordes", texto: "Dibújalos y mira cómo se llaman." },
            { id: "scale", icono: "escalas", nombre: "Escalas", texto: "Mayor, menores, blues y los modos." },
            { id: "arpeggio", icono: "arpegios", nombre: "Arpegios", texto: "33 tipos, por cuerdas o por posición." },
            { id: "drops", icono: "drops", nombre: "Drops", texto: "Acordes abiertos por todo el mástil." },
            { id: "free", icono: "libre", nombre: "Libre", texto: "El mástil en blanco, para lo tuyo." },
            { id: "exercise", icono: "ejercicios", nombre: "Ejercicios", texto: "Técnica y oído, a tu velocidad." },
            { id: "banda", icono: "banda", nombre: "Banda", texto: "Improvisa con ideas de qué tocar." },
            { id: "drone", icono: "drone", nombre: "Drone", texto: "Una nota de fondo para afinar el oído." },
            { id: "metronomo", icono: "metronomo", nombre: "Metrónomo", texto: "Con acentos y figuras, para ir a tiempo." },
            { id: "afinador", icono: "afinador", nombre: "Afinador", texto: "Con el micrófono, cuerda por cuerda." }
        ];

        function TarjetasTaller({ onEntrar }) {
            const ref = React.useRef(null);
            React.useLayoutEffect(() => {
                const tarjetas = [...ref.current.children];
                tarjetas.forEach((tarjeta, n) => {
                    // Se dibuja en orden y cabe en un tiempo: primero la rejilla, después las notas.
                    const trazos = [...tarjeta.querySelectorAll(".l, .f, .k, .p")].sort((a, b) => a.matches(".p") - b.matches(".p"));
                    trazos.forEach((e, k) => e.style.setProperty("--d", Math.round(40 + 330 * k / trazos.length) + "ms"));
                    const saltos = SALTOS_TALLER[HERRAMIENTAS_INICIO[n].icono];
                    if (saltos) tarjeta.querySelectorAll(".p, .b").forEach((e, k) => e.style.setProperty("--t", saltos[k] + "ms"));
                    // Los iconos traen aire distinto por dentro: se recorta para que todos queden al mismo margen.
                    const ico = tarjeta.querySelector(".ini-tarjeta__icono"), b = ico.getBBox(), g = .75, w = b.width + 2 * g, h = b.height + 2 * g;
                    ico.setAttribute("viewBox", `${b.x - g} ${b.y - g} ${w} ${h}`);
                    ico.style.setProperty("--an", w / 24);
                    ico.style.aspectRatio = `${w} / ${h}`;
                });
                // En pantallas táctiles no hay ratón: se dibuja la que pasa por el centro.
                if (!window.matchMedia("(hover: none)").matches) return;
                const ojo = new IntersectionObserver(l => l.forEach(x => x.target.classList.toggle("ini-viva", x.isIntersecting)), { rootMargin: "-38% 0px -38% 0px" });
                tarjetas.forEach(t => ojo.observe(t));
                return () => ojo.disconnect();
            }, []);
            return (
                <div class="ini-tarjetas" ref={ref}>
                    {HERRAMIENTAS_INICIO.map(h => (
                        <button key={h.id} type="button" class={`ini-tarjeta ini-toca-${h.icono}`} onClick={() => onEntrar(h.id)} style={{ "--c": COLOR_SECCION(h.id) }}>
                            <h3>{h.nombre}</h3>
                            <p>{h.texto}</p>
                            <svg class="ini-tarjeta__icono" viewBox="0 0 24 24" aria-hidden="true">{ICONOS_RAIL[h.icono]}</svg>
                            <svg class="ini-dibujo" viewBox="0 0 200 140" aria-hidden="true" dangerouslySetInnerHTML={{ __html: DIBUJOS_TALLER[h.icono] }} />
                        </button>
                    ))}
                </div>
            );
        }

        /* --- PARA EL INSTRUMENTO QUE TOCAS ------------------------------------------
         * Cada uno sobre un color que contrasta con el suyo, bloqueado en ese tono.
         * Al acercarse o tocarlo aparece su color, y suena con su afinación. Las
         * fotos son de uso libre (imagenes/CREDITOS.md); los dos que no tienen
         * foto libre van con sus cuerdas dibujadas. */
        const INSTRUMENTOS_INICIO = [
            { id: "uke4", nombre: "ukelele", foto: "ukelele", proporcion: 505 / 1500, juego: "guitar-nylon", acorde: [67, 60, 64, 72], fondo: "morado" },
            { id: "guitar6", nombre: "guitarra", foto: "guitarra-6", proporcion: 422 / 1004, juego: "guitar-acoustic", acorde: [40, 47, 52, 56, 59, 64], fondo: "cian" },
            { id: "guitar7", nombre: "guitarra", foto: "guitarra-7", proporcion: 500 / 1552, juego: "guitar-electric", acorde: [40, 47, 52, 56, 59, 64], fondo: "amarillo" },
            { id: "guitar8", nombre: "guitarra", juego: "guitar-electric", acorde: [42, 49, 54, 58, 61, 66], fondo: "coral" },
            { id: "bass4", nombre: "bajo", foto: "bajo-4", proporcion: 497 / 1700, juego: "bass-electric", acorde: [28, 35, 40, 44], fondo: "celeste" },
            { id: "bass5", nombre: "bajo", juego: "bass-electric", acorde: [33, 40, 45, 49], fondo: "hierba" }
        ];
        const TRAMA_TARJETA = (() => {
            let c = "";
            for (let y = 0, f = 0; y < 366; y += 8.7, f++) {
                for (let x = f % 2 ? 5 : 0; x < 205; x += 10) {
                    const r = 4.1 * Math.max(0, y / 360 * .75 + x / 200 * .35 - .12);
                    if (r > .4) c += `<circle cx="${x}" cy="${y.toFixed(1)}" r="${r.toFixed(2)}"/>`;
                }
            }
            const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 360" width="200" height="360">${c}</svg>`;
            return `url("data:image/svg+xml,${encodeURIComponent(svg)}")`;
        })();

        function TarjetasInstrumento({ onIr }) {
            const [elegido, setElegido] = React.useState(null);
            const [suena, setSuena] = React.useState(null);
            const tocar = async (i) => {
                const ficha = sonidoInicio.empezar(() => setSuena(null));
                setElegido(i.id);
                setSuena(i.id);
                i.acorde.forEach((m, k) => sonidoInicio.nota(ficha, i.juego, m, 1.6, k * .04));
                await synthInstance.esperarMuestras(i.juego);
                await esperaInicio(1900);
                if (ficha.viva) sonidoInicio.parar();
            };
            const puesto = INSTRUMENTOS_INICIO.find(i => i.id === elegido);
            return (
                <React.Fragment>
                    <div class="ini-instrumentos">
                        {INSTRUMENTOS_INICIO.map(i => {
                            const inst = INSTRUMENTS[i.id], foto = `imagenes/${i.foto}.webp`, mascara = `url(${foto})`;
                            return (
                                <button key={i.id} type="button" class="ini-inst" aria-pressed={elegido === i.id} aria-label={`${i.nombre} de ${inst.strings} cuerdas`}
                                    onClick={() => tocar(i)} style={{ "--c": `var(--plano-${i.fondo})` }}>
                                    <span class="ini-inst__puntos" style={{ WebkitMaskImage: TRAMA_TARJETA, maskImage: TRAMA_TARJETA }} />
                                    {i.foto ? (
                                        <span class="ini-inst__foto" style={{ aspectRatio: i.proporcion }}>
                                            <i style={{ WebkitMaskImage: mascara, maskImage: mascara }} />
                                            <img class="ini-inst__gris" src={foto} alt="" />
                                            <img class="ini-inst__color" src={foto} alt="" />
                                        </span>
                                    ) : (
                                        <span class="ini-inst__cuerdas">{veces(inst.strings, k => <i key={k} style={{ width: (6 - k * 4 / (inst.strings - 1)) + "px" }} />)}</span>
                                    )}
                                    <span class={`ini-inst__nombre${suena === i.id ? " ini-inst__nombre--suena" : ""}`}>
                                        <b>{inst.strings}</b><span>{i.nombre}</span>
                                        <small>{inst.standard.map(m => NOTAS_INICIO[m % 12]).join(" ")}</small>
                                    </span>
                                </button>
                            );
                        })}
                    </div>
                    {puesto && (
                        <button type="button" class="ini-boton ini-boton--inst" onClick={() => onIr("inst:" + puesto.id)}>
                            Abrir con {puesto.nombre} de {INSTRUMENTS[puesto.id].strings}
                        </button>
                    )}
                </React.Fragment>
            );
        }

        function Landing({ onEntrar, onIr }) {
            React.useEffect(() => () => sonidoInicio.parar(), []);
            const fuera = { target: "_blank", rel: "noopener noreferrer" };
            return (
                <div class="ini flex-1 min-h-0 overflow-y-auto">
                    <InicioLista onIr={onIr} />
                    <section class="ini-tramo ini-tramo--taller">
                        <header><h2>Todo lo que hay en el Taller</h2><p>Diez herramientas en la misma pantalla. Lo que dibujas lo puedes descargar como imagen.</p></header>
                        <TarjetasTaller onEntrar={onEntrar} />
                    </section>
                    <section class="ini-tramo ini-tramo--instrumentos">
                        <header><h2>Para el instrumento que tocas</h2><p>Los diagramas, la afinación y el sonido cambian con él. Toca uno para oírlo.</p></header>
                        <TarjetasInstrumento onIr={onIr} />
                    </section>
                    <section class="ini-cierre">
                        <span class="ini-cierre__circulo" />
                        <div class="ini-cierre__bajo"><img src="imagenes/bajo-4.webp" alt="" /></div>
                        <div class="ini-cierre__texto">
                            <h2>Abre el Taller y dibuja tu primer acorde</h2>
                            <button type="button" class="ini-boton" onClick={() => onIr("taller")}>Abrir el Taller</button>
                        </div>
                    </section>
                    <footer class="ini-pie">
                        <p>© 2026 Kharo Studio</p>
                        <div>
                        <p>
                            Fotos, sin fondo y retocadas: ukelele de <a href="https://commons.wikimedia.org/wiki/File:Kala_Makala_Soprano_Ukulele_MK-SD.jpg" {...fuera}>John Clift</a>,
                            guitarra de <a href="https://www.flickr.com/photos/21025851@N00/2168427397" {...fuera}>eurok</a> y
                            bajo de <a href="https://commons.wikimedia.org/wiki/File:Fender_Deluxe_Active_P_Bass_Special.jpg" {...fuera}>Tim</a> (<a href="https://creativecommons.org/licenses/by/2.0/deed.es" {...fuera}>CC BY 2.0</a>).
                            La <a href="https://commons.wikimedia.org/wiki/File:Seven-string_guitar_ibanez_rg7321bk.jpg" {...fuera}>guitarra de 7</a> es de dominio público.
                        </p>
                        <CreditoSonidos corto />
                        </div>
                    </footer>
                </div>
            );
        }
