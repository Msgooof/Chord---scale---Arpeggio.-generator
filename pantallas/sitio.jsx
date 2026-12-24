        /* --- LAS PÁGINAS DEL SITIO (0.24) -----------------------------------------
         *
         * Sobre el proyecto, Cómo se hizo, Foro y Tienda, con las piezas de la
         * portada (`.ini-*`): la misma trama, el mismo círculo cortado —aquí a la
         * derecha— y los mismos botones. Cada página tiene su color y lo conserva.
         * El lima no aparece: aquí no suena nada.
         *
         * Los textos son de Carlos. En cada nota, el último párrafo es su remate
         * y va aparte, en grande.
         * ------------------------------------------------------------------ */
        const NOTAS_PROYECTO = [
            {
                id: "que-es",
                titulo: "Qué es Kharo",
                tono: "celeste",
                parrafos: [
                    "Kharo es un portal gratuito para ver la música antes de tocarla. Empieza por la guitarra: pones un acorde en el mástil y ves dónde vive cada nota, sin descifrar tablaturas a ciegas. Sin anuncios y sin pagos dentro.",
                    "Tiene tres secciones. El Taller es la app, con diez herramientas: Acordes, Escalas, Arpegios, Drops, Libre, Ejercicios, Banda, Drone, Metrónomo y Afinador. Se descarga y funciona sin conexión: se va el internet, pero el Taller se queda. El Foro reúne artículos que escribe la comunidad con esos mismos diagramas.",
                    "La Tienda hace muebles para músicos. Por ahora, un mueble para amplificadores y una mesa para piano de 88 teclas. Lo que se vende en la Tienda paga lo que es gratis en el Taller y el Foro.",
                    "El mástil lo ponemos nosotros. Los callos son tuyos."
                ]
            },
            {
                id: "mision",
                titulo: "Misión",
                tono: "lavanda",
                parrafos: [
                    "Kharo existe para que puedas aprender un instrumento sin que te cobren por aprenderlo. Hacemos herramientas gratis para quien aprende y para quien enseña, y te las dejamos: descargas el Taller y es tuyo.",
                    "Si tocas, seguro le debes algo a alguien: el video que por fin te explicó un acorde, el amigo que te prestó la guitarra, el desconocido que respondió tu duda en un foro. Ninguno te pasó factura. Kharo sigue esa cadena: deja a la vista lo que sabe para que quien viene detrás tampoco pague por aprender. Es nuestra forma de devolver el favor.",
                    "Por eso explicamos como ellos: con el término correcto, aclarado en media línea, y con el diagrama haciendo el trabajo pesado. Si algo es difícil, lo decimos antes de que lo descubra tu mano. La cejilla, un dedo que pisa varias cuerdas a la vez, le cuesta a todo el mundo al principio.",
                    "El metrónomo no perdona. Nosotros sí."
                ]
            },
            {
                id: "vision",
                titulo: "Visión",
                tono: "verde",
                parrafos: [
                    "Queremos que Kharo te acompañe desde la canción que no te sale hasta el día en que se la enseñas a alguien.",
                    "Empieza un martes cualquiera, con una canción que se te resiste. Abres el Taller, armas los acordes y la guardas a medio aprender. Al lado quedan las que ya tocas de memoria, esas que salen solas cuando alguien pasa la guitarra en una reunión.",
                    "Unas semanas después vuelves a esa misma canción con otra pregunta: ¿por qué ese acorde suena triste? Lo abres y ves las notas que lo forman. Resulta que lo triste estaba a un traste de distancia: la 3.ª menor, la nota que le cambia el ánimo al acorde.",
                    "Después aprendes cosas afuera. Un rasgueo que te enseñó un amigo, un truco de un video, una digitación que apareció en un ensayo. Y vuelves a Kharo, pero esta vez al Foro, a explicarlo con diagrama incluido para quien viene detrás.",
                    "Alguien lee lo que escribiste un martes cualquiera, con una canción que no le sale. Y la historia vuelve a empezar."
                ]
            }
        ];

        const COMO_SE_HIZO = {
            parrafos: [
                "Cuando empecé a tocar guitarra me aprendía las digitaciones de memoria. Sabía dónde poner los dedos, pero no qué nota sonaba en cada uno ni por qué el acorde sonaba así. Las escalas eran dibujos sueltos que no se conectaban entre sí.",
                "Kharo es la herramienta que me habría gustado tener entonces. Una que me mostrara dónde están la fundamental, la 3.ª y la 5.ª dentro de un acorde. Cómo se ve una misma escala en distintas posiciones del mástil. Cómo se arman las tríadas de una cuerda a otra. Y que me lo mostrara con un diagrama, porque con la guitarra en la mano nadie quiere leer tres párrafos.",
                "Para construirla me apoyé en inteligencia artificial. Me ayudó a programar algo que, solo, me habría tomado muchísimo más tiempo. Pero las decisiones fueron mías: qué mostrar y qué dejar fuera, cómo se lee un diagrama de un vistazo, qué necesita ver alguien que está aprendiendo por su cuenta. Eso viene de dos lados. Soy diseñador UX, y mi trabajo es entender cómo las personas usan las cosas y quitarles lo que estorba. Y soy guitarrista autodidacta, así que me tropecé con cada duda que Kharo intenta resolver."
            ],
            cita: "La IA puso la velocidad. El criterio salió de años peleando con el mástil.",
            cierre: [
                "Kharo no te va a enseñar a tocar guitarra. Eso lo hacen las horas de práctica, los callos y, si tienes suerte, alguien que te corrija la postura. Lo que sí puede hacer es acompañarte mientras aprendes y ayudarte a entender un poco mejor este instrumento tan bonito.",
                "Llevaba mucho tiempo dándole vueltas a esta idea antes de sentarme a hacerla. Si algo de lo que hay aquí te ha servido, me alegra de corazón, porque es justo lo que esperaba que hiciera por mí."
            ],
            autor: "Carlos Moreno",
            rol: "Diseñador de producto y músico autodidacta",
            invitacion: "Si quieres hablar de Kharo, de diseño o de guitarras, escríbeme.",
            linkedin: "https://www.linkedin.com/in/carlos-moreno-86682036b/",
            correo: "carlosmorenocaro17@gmail.com"
        };

        /* Foro y Tienda todavía no existen: la página cuenta qué serán y el
         * letrero lo dice. */
        const PAGINAS_EN_OBRA = {
            foro: {
                titulo: "Foro",
                color: "rosa-palido",
                letrero: "Lo estamos afinando",
                parrafos: [
                    "El Foro será una wiki libre de guitarra. Cualquiera podrá abrir una sección, escribir un artículo y explicarlo con los diagramas del Taller: el rasgueo que te enseñó un amigo, la digitación que apareció en un ensayo, el porqué de un acorde que suena triste.",
                    "Lo que se escriba aquí se queda a la vista y gratis, para quien viene detrás."
                ],
                remate: "Por ahora el Foro está en silencio. Y el silencio es la mitad del patrón."
            },
            tienda: {
                titulo: "Tienda",
                color: "hierba",
                letrero: "Lo estamos lijando",
                parrafos: [
                    "La Tienda hará muebles para músicos. Por ahora, dos: un mueble para amplificadores y una mesa para piano de 88 teclas. Si tu espacio pide otra medida, podrás cotizar a medida por WhatsApp.",
                    "Lo que se vende aquí paga lo que es gratis allá: el Taller y el Foro.",
                    "Todavía no se puede comprar nada. Cuando abra, cada mueble dirá qué cuesta, cuánto tarda y cómo se fabrica antes de pedirte un solo dato."
                ],
                remate: "Mientras tanto, la mesa del comedor sigue aguantando."
            }
        };

        /* --- El pie, el mismo en todo el sitio --- */
        function PieSitio() {
            const fuera = { target: "_blank", rel: "noopener noreferrer" };
            return (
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
            );
        }

        /* --- La cabeza de cada página: el título y su círculo --- */
        function CabezaSitio({ titulo, color, dibujo, children }) {
            return (
                <section class="sit-cabeza" style={{ "--c": `var(--plano-${color})` }}>
                    <TramaInicio />
                    <div class="sit-cabeza__dibujo" aria-hidden="true"><span class="sit-circulo" />{dibujo}</div>
                    <div class="sit-cabeza__texto"><h1>{titulo}</h1>{children}</div>
                </section>
            );
        }

        function SalidasSitio({ onIr, otra }) {
            return (
                <div class="sit-salidas">
                    <button type="button" class="ini-boton" onClick={() => onIr("taller")}>Abrir el Taller</button>
                    <button type="button" class="ini-boton ini-boton--linea" onClick={() => onIr(otra.id)}>{otra.label}</button>
                </div>
            );
        }

        function SobreElProyecto({ onIr }) {
            return (
                <div class="ini flex-1 min-h-0 overflow-y-auto">
                    <CabezaSitio titulo="Sobre el proyecto" color="cian" dibujo={<img class="sit-foto sit-foto--seis" src="imagenes/guitarra-6.webp" alt="" />}>
                        <nav class="sit-indice" aria-label="En esta página">
                            {NOTAS_PROYECTO.map(n => (
                                <button key={n.id} type="button" onClick={() => document.getElementById(`nota-${n.id}`).scrollIntoView({ behavior: INICIO_QUIETO.matches ? "auto" : "smooth" })}>
                                    <span>{n.titulo}</span>
                                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" aria-hidden="true"><path d="M12 4v15M5.5 12.5L12 19l6.5-6.5" /></svg>
                                </button>
                            ))}
                        </nav>
                    </CabezaSitio>
                    {NOTAS_PROYECTO.map(n => (
                        <section key={n.id} id={`nota-${n.id}`} class="ini-tramo sit-nota" style={{ "--tono": `var(--plano-${n.tono})` }}>
                            <h2>{n.titulo}</h2>
                            <div class="sit-prosa">
                                {n.parrafos.slice(0, -1).map((p, i) => <p key={i}>{p}</p>)}
                                <p class="sit-remate">{n.parrafos[n.parrafos.length - 1]}</p>
                            </div>
                        </section>
                    ))}
                    <SalidasSitio onIr={onIr} otra={{ id: "como", label: "Cómo se hizo" }} />
                    <PieSitio />
                </div>
            );
        }

        function ComoSeHizo({ onIr }) {
            const t = COMO_SE_HIZO;
            return (
                <div class="ini flex-1 min-h-0 overflow-y-auto">
                    <CabezaSitio titulo="Cómo se hizo" color="amarillo" dibujo={<img class="sit-foto sit-foto--siete" src="imagenes/guitarra-7.webp" alt="" />}>
                        <p class="sit-firma"><b>{t.autor}</b><span>{t.rol}</span></p>
                    </CabezaSitio>
                    <section class="sit-carta">
                        <div class="sit-prosa">{t.parrafos.map((p, i) => <p key={i}>{p}</p>)}</div>
                    </section>
                    <blockquote class="sit-cita"><p>{t.cita}</p></blockquote>
                    <section class="sit-carta">
                        <div class="sit-prosa">
                            {t.cierre.map((p, i) => <p key={i}>{p}</p>)}
                            <h2 class="sit-invitacion">{t.invitacion}</h2>
                            <div class="sit-contacto">
                                <a class="ini-boton" href={`mailto:${t.correo}`}>{t.correo}</a>
                                <a class="ini-boton ini-boton--linea" href={t.linkedin} target="_blank" rel="noopener noreferrer">LinkedIn</a>
                            </div>
                        </div>
                    </section>
                    <PieSitio />
                </div>
            );
        }

        /* Un artículo con su diagrama, que es lo que tendrá el Foro. */
        function DibujoForo() {
            const x = (c) => 62 + c * 17, y = (t) => 92 + t * 24;
            return (
                <svg class="sit-dibujo" viewBox="0 0 400 400">
                    <rect x="150" y="62" width="196" height="262" fill="var(--tinta)" transform="rotate(8 248 193)" />
                    <g transform="rotate(-4 150 200)">
                        <rect x="38" y="52" width="232" height="300" fill="var(--blanco)" />
                        {veces(5, t => <path key={"t" + t} d={`M62 ${y(t)}h85`} stroke="var(--tinta)" strokeWidth={t ? 1.5 : 5} />)}
                        {veces(6, c => <path key={"c" + c} d={`M${x(c)} 92v96`} stroke="var(--tinta)" strokeWidth="2" />)}
                        {[[1, 3, 1], [2, 2, 3], [4, 1, 1]].map(([c, t, g]) => <circle key={c} cx={x(c)} cy={y(t) - 12} r="8" fill={`var(--grado-${g})`} />)}
                        <path d="M172 96h72M172 118h72M172 140h50M62 222h182M62 246h182M62 270h182M62 294h120" stroke="var(--tinta)" strokeWidth="7" />
                    </g>
                </svg>
            );
        }
        /* Los dos muebles: la mesa para piano y el mueble para amplificadores. */
        function DibujoTienda() {
            return (
                <svg class="sit-dibujo" viewBox="0 0 400 400">
                    <g fill="var(--tinta)">
                        <rect x="24" y="196" width="232" height="14" /><rect x="36" y="210" width="12" height="118" /><rect x="232" y="210" width="12" height="118" /><rect x="36" y="286" width="208" height="8" />
                    </g>
                    <rect x="38" y="166" width="204" height="30" fill="var(--blanco)" />
                    {veces(21, k => <path key={k} d={`M${47.7 + k * 9.7} 176v20`} stroke="var(--tinta)" strokeWidth={[2, 6].includes(k % 7) ? 1 : 5} />)}
                    <path d="M38 171h204" stroke="var(--tinta)" strokeWidth="10" />
                    <g fill="var(--tinta)">
                        <rect x="280" y="184" width="100" height="12" /><rect x="280" y="196" width="10" height="132" /><rect x="370" y="196" width="10" height="132" /><rect x="280" y="292" width="100" height="10" />
                    </g>
                    <rect x="288" y="106" width="84" height="78" fill="var(--blanco)" />
                    <circle cx="330" cy="152" r="23" fill="var(--tinta)" /><circle cx="330" cy="152" r="8" fill="var(--c)" />
                    {veces(4, k => <circle key={k} cx={303 + k * 18} cy="118" r="4" fill="var(--tinta)" />)}
                    <rect x="298" y="226" width="64" height="66" fill="var(--blanco)" /><circle cx="330" cy="259" r="20" fill="var(--tinta)" />
                </svg>
            );
        }

        function PaginaEnObra({ id, onIr }) {
            const p = PAGINAS_EN_OBRA[id];
            return (
                <div class="ini flex-1 min-h-0 overflow-y-auto">
                    <CabezaSitio titulo={p.titulo} color={p.color} dibujo={id === "foro" ? <DibujoForo /> : <DibujoTienda />}>
                        <p class="sit-letrero">{p.letrero}</p>
                        <p>{p.parrafos[0]}</p>
                    </CabezaSitio>
                    <section class="ini-tramo sit-nota" style={{ "--tono": `var(--plano-${p.color})` }}>
                        <h2>Todavía no abre</h2>
                        <div class="sit-prosa">
                            {p.parrafos.slice(1).map((t, i) => <p key={i}>{t}</p>)}
                            <p class="sit-remate">{p.remate}</p>
                        </div>
                    </section>
                    <SalidasSitio onIr={onIr} otra={{ id: "welcome", label: "Volver al inicio" }} />
                    <PieSitio />
                </div>
            );
        }

        /* --- EL PASO ENTRE EL SITIO Y EL TALLER --------------------------------------
         * El color crece desde donde tocaste. En el centro, el círculo de la
         * portada con el icono de la sección, que se dibuja solo mientras el arco
         * avanza, se monta la sección y llegan los sonidos de la
         * guitarra. Cuando está lista, el arco se cierra y todo se abre por el
         * centro. Los tiempos los lleva `conTelon`, en taller.jsx; al volver a la
         * portada van solo los aros, y con movimiento reducido no sale. */
        // El icono del Taller: un martillo y una clave de sol (48 × 48).
        const ICONO_TALLER = (
            <React.Fragment>
                <g class="telon__martillo">
                    <path d="M10.5 18v25h5V18" />
                    <path d="M22 8.5H11C7 8.5 4.5 10.5 3.5 14.5c2.3-1.5 4.5-1.8 7-1.5v5H22z" />
                </g>
                <g class="telon__clave">
                    <path d="M36 31.2C31.6 30.6 31.8 24.6 36.8 24.5C43.4 24.4 43.8 35.2 35.4 35.6C26.4 36 25.4 26.8 31.5 21.4C36 17.2 39.9 13.4 38.4 7.7C37.5 4.2 33.9 4.6 33.5 10C33.2 14.5 37 33 37.5 38.6C37.8 43.6 32.6 44.8 31 41.6" />
                    <circle cx="32.4" cy="40" r="1.7" fill="currentColor" />
                </g>
            </React.Fragment>
        );

        function Telon({ paso }) {
            const ref = React.useRef(null);
            // Los trazos se dibujan uno tras otro; lo relleno entra de un salto.
            React.useLayoutEffect(() => {
                if (!ref.current) return;
                const piezas = [...ref.current.querySelectorAll("path, rect, circle, ellipse")];
                piezas.forEach((e, k) => {
                    const lleno = e.getAttribute("fill") === "currentColor";
                    e.classList.add(lleno ? "p" : "l");
                    if (!lleno) e.setAttribute("pathLength", 1);
                    e.style.setProperty("--d", Math.round(260 + 340 * k / piezas.length) + "ms");
                });
            }, []);
            return (
                <div class={`telon telon--${paso.fase}`} role="status" aria-label={paso.nombre ? `Abriendo ${paso.nombre}` : "Volviendo al inicio"}
                    style={{ "--x": paso.x + "px", "--y": paso.y + "px", "--c": paso.color, color: paso.tinta }}>
                    {(paso.aros || ["var(--azul-kharo)"]).map((a, k) => <i key={k} class="telon__aro" style={{ background: a, animationDelay: k * 45 + "ms" }} />)}
                    <i class="telon__aro" style={{ animationDelay: (paso.aros || [1]).length * 45 + "ms" }} />
                    {paso.nombre && (
                        <div class="telon__centro" aria-hidden="true">
                            <div class="telon__disco">
                                <svg viewBox="0 0 600 600">
                                    <circle cx="300" cy="300" r="262" fill="var(--tinta)" /><circle cx="300" cy="300" r="206" fill="var(--blanco)" />
                                    <circle cx="300" cy="300" r="284" class="telon__via" />
                                    <circle cx="300" cy="300" r="284" class="telon__arco" pathLength="100" transform="rotate(-90 300 300)" />
                                    <g class="telon__giro"><circle cx="300" cy="16" r="15" fill="currentColor" /></g>
                                </svg>
                                <svg ref={ref} class="telon__icono" viewBox={paso.icono ? "0 0 24 24" : "0 0 48 48"} strokeWidth={paso.icono ? 1.5 : 2.3}>
                                    {paso.icono ? ICONOS_RAIL[paso.icono] : ICONO_TALLER}
                                </svg>
                            </div>
                            <p class="telon__nombre">{[...paso.nombre].map((l, k) => <span key={k} style={{ animationDelay: 170 + k * 28 + "ms" }}>{l}</span>)}</p>
                        </div>
                    )}
                </div>
            );
        }
