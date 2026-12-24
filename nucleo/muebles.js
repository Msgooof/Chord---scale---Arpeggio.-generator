/* Los muebles de la Tienda, dibujados en volumen y a escala (en centímetros).
 *
 * Cada pieza es un perfil [z, y] extruido a lo ancho (x). z = 0 es el frente y
 * crece hacia la pared. Se pinta en SVG con tres tonos planos por color: arriba
 * claro, frente limpio, costado hondo. Sin sombras ni degradados.
 *
 * MEDIDAS, PRECIOS Y PLAZOS SON DE REFERENCIA: ninguno está costeado. Se cambian en LISTA.
 * El libro es `fijo`: no se configura. */
window.Muebles = (() => {
    const RAD = Math.PI / 180, FOTOS = "imagenes/";
    const css = getComputedStyle(document.documentElement);
    const token = (n) => css.getPropertyValue("--" + n).trim();
    const COL = { equipo: token("app-grafito-raised"), tinta: token("tinta"), papel: token("papel"), blanco: token("blanco"), gris: token("gris") };

    // Los tres primeros son madera de verdad (ilustración); los lacados, tokens.
    const MADERAS = [
        { id: "pino", nombre: "Pino", color: "#EFCB8E", factor: 1, dias: 0 },
        { id: "nogal", nombre: "Pino teñido nogal", color: "#8A5A36", factor: 1, dias: 1 },
        { id: "cedro", nombre: "Cedro", color: "#C47A4A", factor: 1.35, dias: 3 },
        { id: "blanco", nombre: "Lacado blanco", color: COL.papel, factor: 1.15, dias: 5 },
        { id: "negro", nombre: "Lacado negro", color: COL.equipo, factor: 1.15, dias: 5 },
        { id: "kharo", nombre: "Lacado azul Kharo", color: token("azul-kharo"), factor: 1.15, dias: 5 }
    ];
    const madera = (id) => MADERAS.find(m => m.id === id);

    const mezclas = new Map();
    function mezcla(a, b, t) {
        const k = a + b + t;
        if (!mezclas.has(k)) {
            const n = (h) => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16)), A = n(a), B = n(b);
            mezclas.set(k, "#" + A.map((v, i) => Math.round(v + (B[i] - v) * t).toString(16).padStart(2, "0")).join(""));
        }
        return mezclas.get(k);
    }

    /* Las fotos se bajan una vez: el dibujo se rehace en cada cuadro del giro. */
    const urls = {};
    const listas = Promise.all(["guitarra-6", "guitarra-7", "bajo-4", "ukelele"].map(async f => {
        try { urls[f] = URL.createObjectURL(await (await fetch(FOTOS + f + ".webp")).blob()); } catch (e) {}
    }));

    /* --- El constructor --- */
    function taller(o) {
        const s = [], t = o.t ?? 1;
        let mov = [0, 0, 0], equipo = false;
        const pon = (x, w, perfil, col, caras = {}, mas = {}) => {
            if (!equipo && t < .02) return b;   // el mueble todavía no está
            const [dx, dy, dz] = mov;
            s.push({ x0: x + dx, x1: x + w + dx, perfil: perfil.map(([z, y]) => [z + dz, equipo ? y + dy : y * Math.max(.001, t)]), col, caras, ...mas });
            return b;
        };
        const b = {
            s, t,
            /* Caja: frente y tapa reciben SVG en cm, con el origen arriba a la izquierda. */
            c: (x, y, z, w, h, d, col, frente, tapa) => pon(x, w, [[z, y], [z + d, y], [z + d, y + h], [z, y + h]], col || o.color, { 3: frente, 2: tapa }),
            p: (x, w, perfil, col, frente) => pon(x, w, perfil, col || o.color, { 3: frente }),
            /* Lámina sin grosor: una foto recortada, un cable, un vidrio. */
            l: (x, y, z, w, h, svg) => pon(x, w, [[z, y], [z + 2, y], [z + 2, y + h], [z, y + h]], null, {}, { lamina: svg }),
            /* Lo que va dentro es equipo del músico; con t = 0 está tirado por el piso. */
            e: (d, hacer) => { mov = d.map(v => v * (1 - t)); equipo = true; hacer(); mov = [0, 0, 0]; equipo = false; return b; }
        };
        const FOTO = { acustica: ["guitarra-6", .42], electrica: ["guitarra-7", .322], bajo: ["bajo-4", .292], ukelele: ["ukelele", .337] };
        b.foto = (cual, cx, y, z, h) => {
            const [f, r] = FOTO[cual], w = h * r;
            return b.l(cx - w / 2, y, z, w, h, `<image href="${urls[f] || FOTOS + f + ".webp"}" width="${w}" height="${h}" preserveAspectRatio="none"/>`);
        };
        b.frenteAmpli = (w, h) => {
            const n = w > 56 ? 2 : 1, r = Math.min((w - 8) / n, h - 16) * .43;
            let g = `<rect x="2.5" y="10" width="${w - 5}" height="${h - 12.5}" fill="${COL.gris}"/>`;
            for (let i = 0; i < n; i++) { const x = w * (i + .5) / n * .92 + w * .04; g += `<circle cx="${x}" cy="${h / 2 + 4}" r="${r}" fill="${COL.tinta}"/><circle cx="${x}" cy="${h / 2 + 4}" r="${r * .36}" fill="${COL.gris}"/>`; }
            for (let i = 0; i < 6; i++) g += `<circle cx="${6 + i * 5}" cy="5.5" r="1.5" fill="${COL.papel}"/>`;
            return g;
        };
        b.ampli = (x, y, z, w, h, d = 26) => b.c(x, y, z, w, h, d, COL.equipo, b.frenteAmpli(w, h));
        const TONOS = ["plano-amarillo", "plano-rojo", "plano-hierba", "plano-cian", "plano-rosa", "plano-azul", "plano-naranja"].map(token);
        b.pedal = (x, y, z, i) => b.c(x, y, z, 8, 4.5, 12, TONOS[i % 7], "", `<circle cx="2.5" cy="3" r="1.3" fill="${COL.tinta}"/><circle cx="5.5" cy="3" r="1.3" fill="${COL.tinta}"/><circle cx="4" cy="8.5" r="1.6" fill="${COL.papel}"/>`);
        b.teclado = (x, y, z) => {
            const w = 132, n = 52, a = (w - 6) / n;
            let g = `<rect x="3" y="9" width="${w - 6}" height="16" fill="${COL.blanco}"/>`;
            for (let i = 1; i < n; i++) {
                g += `<path d="M${3 + i * a} 9v16" stroke="${COL.gris}" stroke-width=".25"/>`;
                if (![2, 6].includes((i + 4) % 7)) g += `<rect x="${3 + i * a - .7}" y="9" width="1.4" height="10" fill="${COL.tinta}"/>`;
            }
            for (let i = 0; i < 5; i++) g += `<circle cx="${8 + i * 5}" cy="4.5" r="1.3" fill="${COL.papel}"/>`;
            return b.c(x, y, z, w, 9, 27, COL.equipo, "", g);
        };
        b.monitor = (x, y, z) => b.c(x, y, z, 20, 31, 22, COL.equipo, `<circle cx="10" cy="20" r="7" fill="${COL.gris}"/><circle cx="10" cy="20" r="2.6" fill="${COL.tinta}"/><circle cx="10" cy="7" r="2.8" fill="${COL.gris}"/>`);
        b.lomos = (x, y, z, w, h, d) => {
            let g = "", i = 0;
            for (let u = 0; u < w - .3; u += 1.7, i++) g += `<rect x="${u}" y="${(i * 7) % 3 * .5}" width="1.5" height="${h}" fill="${i % 4 === 1 ? TONOS[(i * 3) % 7] : i % 3 ? COL.papel : COL.gris}"/>`;
            return b.c(x, y, z, w, h, d, COL.equipo, g);
        };
        return b;
    }

    /* --- Las doce piezas y el libro ---
     * an / al: [mínimo, máximo] en cm; `cm` es lo que cuesta cada cm de más. */
    const LISTA = [
        { id: "ampli", nombre: "Mueble para ampli", grupo: "guitarra", color: "plano-coral", mad: "pino", an: 70, al: 60, fondo: 40, ran: [50, 100], ral: [45, 85], cm: [4000, 2000], precio: 420000, plazo: 8,
          texto: "El ampli en el piso suena a piso. Este lo sube hacia tus oídos y guarda los pedales en la repisa.", extra: { nombre: "Ruedas con freno", precio: 55000 },
          haz(b, o) {
              const y = o.ex ? 7 : 0, H = o.al - y, W = o.an;
              if (o.ex) [[2, 3], [W - 7, 3], [2, 32], [W - 7, 32]].forEach(([x, z]) => b.c(x, 0, z, 5, 7, 5, COL.tinta));
              b.c(0, y, 38, W, H - 3, 2).c(0, y, 0, 3, H - 3, 38).c(W - 3, y, 0, 3, H - 3, 38).c(3, y + 2, 0, W - 6, 2.5, 38).c(3, y + H * .46, 0, W - 6, 2.5, 38).c(0, y + H - 3, 0, W, 3, 40);
              const n = Math.floor((W - 12) / 11);
              b.e([0, -o.al, 0], () => b.ampli((W - Math.min(64, W - 4)) / 2, o.al, 7, Math.min(64, W - 4), 46));
              b.e([0, -(y + H * .46), -22], () => { for (let i = 0; i < n; i++) b.pedal((W - n * 11 + 3) / 2 + i * 11, y + H * .46 + 2.5, 5, i); });
          } },
        { id: "piano", nombre: "Mesa para piano", grupo: "piano", color: "plano-lavanda", mad: "pino", an: 145, al: 74, fondo: 45, ran: [135, 180], ral: [66, 100], cm: [4000, 1600], precio: 560000, plazo: 10,
          texto: "Pone tu piano de 88 teclas a la altura de tus manos. Tocas fuerte y no se mueve.", extra: { nombre: "Bandeja para pedales", precio: 90000 },
          haz(b, o) {
              const W = o.an, H = o.al;
              [[4, 2], [W - 10, 2], [4, 37], [W - 10, 37]].forEach(([x, z]) => b.c(x, 0, z, 6, H - 4, 6));
              b.c(10, H - 14, 39, W - 20, 10, 2).c(10, 14, 39, W - 20, 5, 2).c(0, H - 4, 0, W, 4, 45);
              if (o.ex) { b.c(10, 16, 8, W - 20, 2.5, 29); b.e([0, -18.5, -14], () => { for (let i = 0; i < 5; i++) b.pedal(W / 2 - 30 + i * 13, 18.5, 14, i); }); }
              b.e([0, -H, -6], () => b.teclado((W - 132) / 2, H, 8));
          } },
        { id: "cuna", nombre: "Cuña para ampli", grupo: "guitarra", color: "plano-amarillo", mad: "nogal", an: 50, al: 22, fondo: 35, ran: [40, 75], ral: [16, 30], cm: [1200, 1500], precio: 120000, plazo: 5,
          texto: "Inclina el ampli hacia tus oídos. Oyes lo que está sonando de verdad.", extra: { nombre: "Goma antideslizante", precio: 15000 },
          haz(b, o) {
              const W = o.an, H = o.al, a = Math.atan((H - 5) / 35) * b.t, s = Math.sin(a), c = Math.cos(a), y = H * b.t, w = W + 2, h = 44, d = 26;
              const lado = [[0, 0], [35, 0], [35, 5], [0, H]];
              b.c(4, 0, 30, W - 8, 4, 4).c(4, 2, 2, W - 8, H - 7, 3).p(0, 4, lado).p(W - 4, 4, lado);
              if (o.ex) b.p(4, W - 8, [[1, H - 2.5], [34, 3.5], [34, 5], [1, H - 1]], COL.tinta);
              b.e([0, 0, 0], () => b.p(-1, w, [[2, y], [2 + d * c, y - d * s], [2 + d * c + h * s, y - d * s + h * c], [2 + h * s, y + h * c]], COL.equipo, b.frenteAmpli(w, h)));
          } },
        { id: "perchero", nombre: "Perchero de cables", grupo: "guitarra", color: "plano-cian", mad: "pino", an: 60, al: 20, fondo: 12, pared: 128, ran: [40, 120], ral: [14, 26], cm: [900, 900], precio: 85000, plazo: 4,
          texto: "Cables, correas y audífonos colgados y a la vista. Se acabó el nudo del cajón.", extra: { nombre: "Repisa arriba", precio: 30000 },
          haz(b, o) {
              const W = o.an, y = 34, n = Math.floor(W / 11), p = W / n, T = ["plano-rojo", "tinta", "plano-amarillo", "azul-kharo"].map(token);
              b.c(0, y, 10, W, o.al, 2);
              if (o.ex) b.c(0, y + o.al, 0, W, 2, 12);
              for (let i = 0; i < n; i++) {
                  const x = p * (i + .5);
                  b.c(x - 1.5, y + 7, 1, 3, 3, 9);
                  if (i === n - 1) b.l(x - 9, y - 14, 3, 18, 24, `<path d="M3 17V9a6 6 0 0 1 12 0v8" fill="none" stroke="${COL.tinta}" stroke-width="2"/><rect x="0" y="14" width="6" height="10" fill="${COL.tinta}"/><rect x="12" y="14" width="6" height="10" fill="${COL.tinta}"/>`);
                  else b.l(x - 6, y - 26 + i % 2 * 5, 3 + i % 2, 12, 36, `<ellipse cx="6" cy="${18 - i % 2 * 2.5}" rx="4.5" ry="${17 - i % 2 * 2.5}" fill="none" stroke="${T[i % 4]}" stroke-width="1.3"/><ellipse cx="6.5" cy="${17.5 - i % 2 * 2.5}" rx="3" ry="${15 - i % 2 * 2.5}" fill="none" stroke="${T[i % 4]}" stroke-width="1.3"/>`);
              }
          } },
        { id: "atril", nombre: "Atril de madera", grupo: "piano", color: "plano-naranja", mad: "nogal", an: 50, al: 122, fondo: 35, ran: [40, 75], ral: [90, 140], cm: [1800, 700], precio: 190000, plazo: 6,
          texto: "Para la hoja, la tableta y el lápiz. No se cierra solo cuando pasas la página.", extra: { nombre: "Bandeja para lápices", precio: 20000 },
          haz(b, o) {
              const W = o.an, H = o.al, s = Math.sin(.26), c = Math.cos(.26), y = H - 34, z = 9, h = 35;
              let g = `<rect x="${W / 2 - 21}" y="3" width="20" height="28" fill="${COL.blanco}"/><rect x="${W / 2 + 1}" y="3" width="20" height="28" fill="${COL.blanco}"/>`;
              for (let k = 0; k < 2; k++) for (let i = 0; i < 4; i++) { g += `<path d="M${W / 2 - 19 + k * 22} ${7 + i * 6}h16m-16 1h16m-16 1h16" stroke="${COL.gris}" stroke-width=".3" fill="none"/>`; for (let j = 0; j < 4; j++) g += `<circle cx="${W / 2 - 16 + k * 22 + j * 3.6}" cy="${7 + i * 6 + (i + j) % 3}" r=".9" fill="${COL.tinta}"/>`; }
              b.c(4, 0, 15, W - 8, 4, 5).c(W / 2 - 2.5, 0, 0, 5, 4, 15).c(W / 2 - 2.5, 0, 20, 5, 4, 15).c(W / 2 - 2.5, 4, 15, 5, H - 26, 5);
              b.p(0, W, [[z, y], [z + 2 * c, y - 2 * s], [z + 2 * c + h * s, y - 2 * s + h * c], [z + h * s, y + h * c]], null, g).c(0, y - 2, z - 5, W, 2, 6);
              if (o.ex) b.c(W / 2 - 14, H * .45, 7, 28, 3, 8);
          } },
        { id: "repisa", nombre: "Repisa de pedales", grupo: "guitarra", color: "plano-rojo", mad: "pino", an: 80, al: 36, fondo: 34, ran: [50, 120], ral: [30, 48], cm: [1500, 1200], precio: 160000, plazo: 6, mesa: true,
          texto: "Tus pedales a la altura de las manos, en tres niveles y con los cables por detrás.", extra: { nombre: "Cajón para la fuente", precio: 45000 },
          haz(b, o) {
              const W = o.an, y = o.ex ? 9 : 0, H = o.al - y, n = Math.floor((W - 6) / 11);
              if (o.ex) b.c(0, 0, 0, W, 9, 34, null, `<rect x="2" y="1.5" width="${W - 4}" height="6" fill="none" stroke="${COL.tinta}" stroke-width=".6"/><rect x="${W / 2 - 6}" y="3.5" width="12" height="1.8" fill="${COL.tinta}"/>`);
              const lado = [[0, y], [34, y], [34, y + H], [24, y + H], [0, y + H * .3]];
              b.p(0, 2.5, lado).p(W - 2.5, 2.5, lado);
              [0, 1, 2].forEach(k => b.c(2.5, y + k * H * .32, k * 11, W - 5, 2, 12));
              [0, 1, 2].forEach(k => b.e([k * 5 - 5, -(y + k * H * .32 + 2), -46 + k * 6], () => { for (let i = 0; i < n - (k === 2 ? 1 : 0); i++) b.pedal((W - (n - (k === 2)) * 11 + 3) / 2 + i * 11, y + k * H * .32 + 2, k * 11 + 1 - (k === 2 ? 1 : 0), i + k * 2); }));
          } },
        { id: "banco", nombre: "Banco de práctica", grupo: "guitarra", color: "plano-azul", mad: "pino", an: 45, al: 65, fondo: 40, ran: [40, 60], ral: [50, 78], cm: [2500, 1500], precio: 280000, plazo: 8, exIni: true,
          texto: "Altura de tocar, apoyo para el pie y un brazo que sostiene la guitarra mientras descansas.", extra: { nombre: "Brazo para la guitarra", precio: 60000 },
          haz(b, o) {
              const W = o.an, H = o.al;
              [[1, 1], [W - 6, 1], [1, 34], [W - 6, 34]].forEach(([x, z]) => b.c(x, 0, z, 5, H - 9, 5));
              b.c(6, 22, 1, W - 12, 4, 4).c(6, H - 16, 35, W - 12, 7, 3).c(0, H - 9, 0, W, 3, 40).c(1, H - 6, 1, W - 2, 6, 38, COL.equipo);
              if (o.ex) { b.c(W, 26, 16, 20, 3, 6).c(W + 9, 0, 14, 22, 3, 14).c(W + 17, 3, 24, 4, 74, 4); b.foto("acustica", W + 20, 4, 15, 98); }
          } },
        { id: "poste", nombre: "Poste sin taladro", grupo: "guitarra", color: "plano-morado", mad: "pino", an: 66, al: 240, fondo: 14, ran: [60, 90], ral: [220, 280], cm: [1500, 500], precio: 240000, plazo: 7,
          texto: "Va a presión entre el piso y el techo. Cuelga tus guitarras sin abrir un solo hueco en la pared.", extra: { nombre: "Brazo de abajo", precio: 45000 },
          haz(b, o) {
              const W = o.an, H = o.al, m = W / 2;
              b.c(m - 8, 0, 4, 16, 3, 12, COL.tinta).c(m - 3.5, 3, 7, 7, H - 6, 6).c(m - 8, H - 3, 4, 16, 3, 12, COL.tinta);
              b.c(m - 24, H - 20, 4, 48, 4, 3);
              b.e([-48, -(H - 124), -14], () => b.foto("electrica", m - 18, H - 124, 1, 106)).e([44, -(H - 126), -8], () => b.foto("bajo", m + 18, H - 126, 1, 108));
              if (o.ex) { b.c(m - 6, H - 134, 3, 12, 4, 4); b.e([-6, -8, -30], () => b.foto("acustica", m, 8, 0, 100)); }
          } },
        { id: "estacion", nombre: "La estación", grupo: "guitarra", color: "plano-rosa", mad: "pino", an: 90, al: 180, fondo: 45, ran: [80, 130], ral: [165, 210], cm: [6000, 2500], precio: 780000, plazo: 12,
          texto: "El ampli abajo, los pedales al medio y las guitarras arriba. Todo en 90 cm de pared.", extra: { nombre: "Cajón para cables", precio: 70000 },
          haz(b, o) {
              const W = o.an, H = o.al, m = W / 2;
              b.c(0, 0, 0, 4, H, 45).c(W - 4, 0, 0, 4, H, 45).c(4, 0, 43, W - 8, H, 2).c(4, 3, 0, W - 8, 3, 43).c(4, 56, 0, W - 8, 3, 43).c(4, H - 4, 20, W - 8, 4, 23);
              if (o.ex) b.c(4, 59, 0, W - 8, 13, 43, null, `<rect x="2" y="1.5" width="${W - 12}" height="10" fill="none" stroke="${COL.tinta}" stroke-width=".7"/><rect x="${m - 12}" y="5" width="16" height="2" fill="${COL.tinta}"/>`);
              const y = o.ex ? 72 : 59, n = Math.floor((W - 12) / 11);
              b.e([-16, -6, -48], () => b.ampli(m - 32, 6, 8, 64, 46));
              b.e([26, -y, -62], () => { for (let i = 0; i < n; i++) b.pedal(m - n * 5.5 + 1.5 + i * 11, y, 4, i); });
              const h = Math.min(100, H - 4 - y - 8), g = H - 6 - h;
              b.e([-66, -g, -20], () => b.foto("electrica", m - 27, g, 26, h)).e([0, -g, -4], () => b.foto("bajo", m, g, 28, h)).e([62, -g, -26], () => b.foto("acustica", m + 24, g, 24, h * .95));
          } },
        { id: "vinilos", nombre: "Consola de vinilos", grupo: "discos", color: "plano-verde", mad: "nogal", an: 120, al: 70, fondo: 40, ran: [90, 180], ral: [60, 90], cm: [4000, 2500], precio: 690000, plazo: 12,
          texto: "La tornamesa arriba y los discos abajo, de frente, para buscar con los dedos.", extra: { nombre: "Puerta a la derecha", precio: 90000 },
          haz(b, o) {
              const W = o.an, H = o.al, m = W / 2, h = H - 23;
              [[4, 2], [W - 8, 2], [4, 34], [W - 8, 34]].forEach(([x, z]) => b.c(x, 0, z, 4, 14, 4, COL.tinta));
              b.c(0, 14, 0, 3, H - 17, 40).c(W - 3, 14, 0, 3, H - 17, 40).c(3, 14, 38, W - 6, H - 17, 2).c(3, 14, 0, W - 6, 3, 38).c(m - 1.5, 17, 0, 3, H - 20, 38).c(0, H - 3, 0, W, 3, 40);
              b.e([-14, -17, -34], () => b.lomos(3.5, 17, 4, m - 7, Math.min(32, h), 32));
              if (o.ex) b.c(m + 1.5, 17, 0, m - 4.5, H - 20, 2, null, `<circle cx="4" cy="${(H - 20) / 2}" r="1.6" fill="${COL.tinta}"/>`);
              else b.e([16, -17, -30], () => b.lomos(m + 2, 17, 4, (m - 6) * .72, Math.min(32, h), 32));
              b.e([0, -H, -2], () => b.c(m - 46, H, 3, 45, 8, 34, COL.equipo, "", `<circle cx="19" cy="17" r="15" fill="${COL.tinta}"/><circle cx="19" cy="17" r="10.5" fill="none" stroke="${COL.gris}" stroke-width=".5"/><circle cx="19" cy="17" r="5" fill="${token("plano-coral")}"/><circle cx="19" cy="17" r=".9" fill="${COL.papel}"/><path d="M40 5v14l-9 7" fill="none" stroke="${COL.papel}" stroke-width="1.5"/>`));
          } },
        { id: "escritorio", nombre: "Escritorio de estudio", grupo: "estudio", color: "plano-rosa-palido", mad: "pino", an: 160, al: 76, fondo: 75, ran: [145, 200], ral: [70, 95], cm: [7000, 4000], precio: 1250000, plazo: 15,
          texto: "Bandeja firme para el teclado y los monitores a la altura de tus oídos.", extra: { nombre: "Espacio de rack", precio: 120000 },
          haz(b, o) {
              const W = o.an, H = o.al, m = W / 2;
              b.c(2, 0, 8, 5, H - 4, 64).c(W - 7, 0, 8, 5, H - 4, 64).c(7, H - 34, 68, W - 14, 30, 3).c(0, H - 4, 0, W, 4, 75);
              b.c(m - 69, H - 21, -14, 138, 2.5, 34);
              b.e([0, -(H - 18.5), -20], () => b.teclado(m - 66, H - 18.5, -12));
              if (o.ex) b.c(W - 57, 0, 24, 50, 44, 40, COL.equipo, [0, 1, 2, 3].map(i => `<rect x="2" y="${2 + i * 10.3}" width="46" height="8.5" fill="${COL.gris}"/><circle cx="8" cy="${6.2 + i * 10.3}" r="1.8" fill="${COL.papel}"/><circle cx="14" cy="${6.2 + i * 10.3}" r="1.8" fill="${COL.papel}"/>`).join(""));
              b.c(8, H, 40, 3, 14, 30).c(W - 11, H, 40, 3, 14, 30).c(6, H + 14, 38, W - 12, 3, 34);
              b.monitor(12, H + 17, 44).monitor(W - 32, H + 17, 44);
              b.c(m - 8, H + 17, 52, 16, 5, 10, COL.tinta).c(m - 35, H + 22, 54, 70, 40, 4, COL.equipo, `<rect x="2" y="2" width="66" height="35" fill="${COL.papel}"/>` + [0, 1, 2, 3, 4].map(i => `<rect x="${5 + (i * 13) % 22}" y="${5 + i * 6}" width="${22 + (i * 17) % 20}" height="4.5" fill="${TONO(i)}"/>`).join(""));
          } },
        { id: "vitrina", nombre: "Vitrina de guitarras", grupo: "guitarra", color: "plano-celeste", mad: "nogal", an: 110, al: 200, fondo: 45, ran: [90, 160], ral: [170, 220], cm: [12000, 6000], precio: 1900000, plazo: 20, exIni: true,
          texto: "Puertas de vidrio y humedad vigilada para las acústicas. Se ven y siguen a salvo del clima.", extra: { nombre: "Higrómetro", precio: 60000 },
          haz(b, o) {
              const W = o.an, H = o.al, m = W / 2, fondo = mezcla(o.color, COL.tinta, .42);
              b.c(0, 0, 0, 4, H - 4, 45).c(W - 4, 0, 0, 4, H - 4, 45).c(4, 28, 41, W - 8, H - 32, 2, fondo).c(0, H - 4, 0, W, 4, 45);
              b.c(4, 0, 1, W - 8, 28, 42, null, `<path d="M${m - 4} 2v24" stroke="${COL.tinta}" stroke-width=".7"/><rect x="${m - 20}" y="9" width="12" height="2" fill="${COL.tinta}"/><rect x="${m}" y="9" width="12" height="2" fill="${COL.tinta}"/>`);
              const h = Math.min(108, H - 60);
              b.foto("acustica", W * .24, 40, 20, h).foto("electrica", W * .53, 42, 22, h).foto("ukelele", W * .8, 48, 20, h * .66);
              const v = (x, w) => { b.c(x, 28, 0, 3, H - 32, 2).c(x + w - 3, 28, 0, 3, H - 32, 2).c(x + 3, 28, 0, w - 6, 3, 2).c(x + 3, H - 7, 0, w - 6, 3, 2);
                  b.l(x + 3, 31, 0, w - 6, H - 38, `<path d="M${w * .55} 0h${w * .16}L${w * .12} ${H * .5}v-${H * .13}zM${w * .8} 0h${w * .05}L${w * .12} ${H * .66}v-${H * .04}z" fill="${COL.blanco}" opacity=".28"/>`); };
              v(4, m - 4.2); v(m + .2, m - 4.2);
              if (o.ex) b.l(W - 22, H - 24, -1, 12, 12, `<circle cx="6" cy="6" r="5.5" fill="${COL.blanco}" stroke="${COL.tinta}" stroke-width="1"/><path d="M6 6l2.5-3" stroke="${COL.tinta}" stroke-width=".9"/>`);
          } },
        { id: "libro", nombre: "Cartilla de armonía", grupo: "libro", color: "plano-hierba", mad: "pino", an: 14.8, al: 21, fondo: 3.8, cm: [0, 0], precio: 99000, plazo: 10, envio: 15000, fijo: true,
          dato: "14,8 × 21 cm, impreso a color", nota: "Más de 500 páginas",
          texto: "Armonía para guitarra, paso a paso: de los intervalos al chord melody. Cada idea trae su diagrama y sus ejercicios, para leerla con la guitarra en la mano.",
          haz(b) {
              const azul = token("azul-kharo"), g = (n) => token("grado-" + n), x = (c) => 2.4 + c * 2, y = (f) => 9.4 + f * 1.9;
              let d = `<g fill="${COL.papel}" font-family="'Fjalla One', sans-serif"><text x="1.3" y="3.6" font-size="2.45">CARTILLA</text><text x="1.3" y="6.5" font-size="2.45">DE ARMONÍA</text><text x="1.3" y="19.9" font-size="1.25">KHARO</text></g>`;
              for (let c = 0; c < 6; c++) d += `<path d="M${x(c)} ${y(0)}v${y(4) - y(0)}" stroke="${COL.papel}" stroke-width=".12"/>`;
              for (let f = 0; f < 5; f++) d += `<path d="M${x(0)} ${y(f)}h10" stroke="${COL.papel}" stroke-width="${f ? .12 : .34}"/>`;
              [[1, 3, 1], [2, 2, 3], [3, 0, 5], [4, 1, 7], [5, 3, 5], [0, 3, 1]].forEach(([c, f, n]) => { d += `<circle cx="${x(c)}" cy="${y(f || 1) - .95}" r=".78" fill="${g(n)}" stroke="${COL.papel}" stroke-width=".16"/>`; });
              b.c(0, 0, 3.5, 14.8, 21, .3, azul).c(0, 0, .3, .3, 21, 3.2, azul).c(.3, .25, .3, 14.1, 20.5, 3.2, COL.papel).c(0, 0, 0, 14.8, 21, .3, azul, d);
          } }
    ];
    function TONO(i) { return token(["plano-coral", "plano-celeste", "plano-hierba", "plano-lavanda", "plano-amarillo"][i % 5]); }
    const por = Object.fromEntries(LISTA.map(p => [p.id, p]));

    LISTA.forEach(p => { p.de = { an: p.an, al: p.al, mad: p.mad, ex: !!p.exIni }; });   // como sale de fábrica
    const inicial = (id) => ({ ...por[id].de });
    function piezas(id, o = inicial(id)) {
        const conColor = { ...o, color: madera(o.mad).color }, b = taller(conColor);
        por[id].haz(b, conColor);
        return b.s;
    }
    const precio = (id, o) => { const p = por[id]; return Math.round(((p.precio + (o.an - p.an) * p.cm[0] + (o.al - p.al) * p.cm[1]) * madera(o.mad).factor + ((o.ex ? 1 : 0) - (p.exIni ? 1 : 0)) * (p.extra ? p.extra.precio : 0)) / 1000) * 1000; };
    const plazo = (id, o) => por[id].plazo + madera(o.mad).dias + (o.ex && !por[id].exIni ? 1 : 0);
    const mover = (s, dx, dy, dz, clave) => s.map(q => ({ ...q, x0: q.x0 + dx, x1: q.x1 + dx, perfil: q.perfil.map(([z, y]) => [z + dz, y + dy]), clave }));

    /* --- La cámara --- */
    function camara(giro = 28, alza = 13) {
        const s = Math.sin(giro * RAD), c = Math.cos(giro * RAD), S = Math.sin(alza * RAD), C = Math.cos(alza * RAD);
        return { ver: [s * C, S, -c * C], P: (x, y, z) => [x * c + z * s, x * s * S - y * C - z * c * S],
                 dx: [c, s * S], dy: [0, -C], dz: [s, -c * S], s };
    }
    const n2 = (v) => Math.round(v * 100) / 100;

    function ordenar(S, cam) {
        const caja = S.map(q => { const z = q.perfil.map(p => p[0]), y = q.perfil.map(p => p[1]); return [q.x0, q.x1, Math.min(...y), Math.max(...y), Math.min(...z), Math.max(...z)]; });
        const E = .05, N = S.length, antes = S.map(() => []);
        // ¿A puede tapar a B? Sí, si algún plano los separa y A queda del lado de la cámara.
        const delante = (A, B) => (cam.s >= 0 ? A[0] >= B[1] - E : A[1] <= B[0] + E) || A[2] >= B[3] - E || A[5] <= B[4] + E;
        for (let i = 0; i < N; i++) for (let j = i + 1; j < N; j++) {
            const ij = delante(caja[i], caja[j]), ji = delante(caja[j], caja[i]);
            if (ij && !ji) antes[i].push(j); else if (ji && !ij) antes[j].push(i);
            else if (!ij && !ji) antes[j].push(i);
        }
        const visto = new Uint8Array(N), sale = [];
        const ir = (i) => { if (visto[i]) return; visto[i] = 1; antes[i].forEach(ir); sale.push(i); };
        for (let i = 0; i < N; i++) ir(i);
        return sale;
    }

    function pintar(S, cam) {
        const { P, ver, dx } = cam, out = [];
        for (const i of ordenar(S, cam)) {
            const q = S[i], k = q.clave ? ` data-k="${q.clave}"` : "";
            if (q.lamina) {
                const [z, y] = q.perfil[3], [e, f] = P(q.x0, y, z);
                out.push(`<g${k} transform="matrix(${n2(dx[0])} ${dx[1].toFixed(4)} 0 ${(-cam.dy[1]).toFixed(4)} ${n2(e)} ${n2(f)})">${q.lamina}</g>`);
                continue;
            }
            const cara = (pts, col) => out.push(`<path${k} d="M${pts.map(p => P(...p).map(n2).join(" ")).join("L")}z" fill="${col}" stroke="${col}" stroke-width=".35" stroke-linejoin="round"/>`);
            const hondo = mezcla(q.col, COL.tinta, q.col === COL.equipo ? .55 : .24);
            if (cam.s > .001) cara(q.perfil.map(([z, y]) => [q.x1, y, z]), hondo);
            else if (cam.s < -.001) cara(q.perfil.map(([z, y]) => [q.x0, y, z]), hondo);
            q.perfil.forEach(([z, y], j) => {
                const [z2, y2] = q.perfil[(j + 1) % q.perfil.length], L = Math.hypot(z2 - z, y2 - y);
                if (!L) return;
                const ny = -(z2 - z) / L, nz = (y2 - y) / L;
                if (ny * ver[1] + nz * ver[2] <= .001) return;
                cara([[q.x0, y, z], [q.x1, y, z], [q.x1, y2, z2], [q.x0, y2, z2]], ny > .02 ? mezcla(q.col, COL.blanco, .3 * ny) : q.col);
                if (q.caras[j]) {
                    const [e, f] = P(q.x0, y, z), uz = (z2 - z) / L, uy = (y2 - y) / L;
                    out.push(`<g${k} transform="matrix(${n2(dx[0])} ${dx[1].toFixed(4)} ${(uz * cam.dz[0]).toFixed(4)} ${(uz * cam.dz[1] + uy * cam.dy[1]).toFixed(4)} ${n2(e)} ${n2(f)})">${q.caras[j]}</g>`);
                }
            });
        }
        return out.join("");
    }
    function marco(S, camaras, aire = 2) {
        let a = Infinity, b = Infinity, c = -Infinity, d = -Infinity;
        for (const cam of camaras) for (const q of S) for (const x of [q.x0, q.x1]) for (const [z, y] of q.perfil) {
            const [u, v] = cam.P(x, y, z);
            if (u < a) a = u; if (u > c) c = u; if (v < b) b = v; if (v > d) d = v;
        }
        return [a - aire, b - aire, c - a + aire * 2, d - b + aire * 2].map(n2);
    }
    /* Centra la pieza en el origen, para que gire sobre sí misma. */
    const centrada = (id, o) => mover(piezas(id, o), -(o || por[id]).an / 2, 0, -por[id].fondo / 2, id);

    return { listas, LISTA, MADERAS, por, madera, inicial, piezas, centrada, precio, plazo, mover, camara, pintar, marco, token, mezcla, COL };
})();
