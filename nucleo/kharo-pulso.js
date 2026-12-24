/* =============================================================================
 * kharo-pulso.js · EL BUS DEL TEMPO
 *
 * Mientras algo suena (metrónomo, banda, ejercicio…), la interfaz late con el
 * tempo REAL: se lee la cola de golpes que el motor ya programó en su
 * AudioContext y se dispara el latido justo cuando el golpe suena, no antes.
 *
 *   KharoPulso.registrar("metronomo", motor)   // motor = { ctx, sonando, eventos: [{t, tiempo, compas, mudo, dur}] }
 *   KharoPulso.quitar("metronomo")
 *
 * En <html> deja:
 *   data-suena="metronomo banda"        qué está sonando ahora
 *   data-late-<fuente>="a" | "b"        cambia en cada tiempo: reinicia la animación
 *   data-uno-<fuente>                    presente durante el tiempo 1 del compás
 *   --pulso-dur                          60 / BPM del último que latió, en segundos
 * y lanza `kharo:pulso` en document con { fuente, tiempo, compas, uno, dur }.
 *
 * Qué late lo decide el CSS (kharo-movimiento.css): todo lo que lleve
 * data-pulso="<fuente>" (o data-pulso="todo"). Sin motores que suenen, el
 * bucle se para solo. Con la página oculta no corre (rAF), y no hace falta.
 * ========================================================================== */
(function () {
    "use strict";
    const fuentes = new Map();          // nombre → { motor, ultimo, pendiente, par }
    let raf = 0;
    const raiz = document.documentElement;

    function registrar(nombre, motor) {
        if (!motor) return;
        const f = fuentes.get(nombre);
        if (f && f.motor === motor) return;
        fuentes.set(nombre, { motor, ultimo: -Infinity, pendientes: [], reloj: 0, par: false });
        arrancar();
    }
    function quitar(nombre) {
        const f = fuentes.get(nombre);
        if (f) clearTimeout(f.reloj);
        fuentes.delete(nombre);
        delete raiz.dataset["late" + mayus(nombre)];
        delete raiz.dataset["uno" + mayus(nombre)];
        marcarSuena();
    }
    const mayus = (s) => s.charAt(0).toUpperCase() + s.slice(1);

    function arrancar() { if (!raf) raf = requestAnimationFrame(cuadro); }

    function marcarSuena() {
        const suenan = [...fuentes].filter(([, f]) => f.motor.sonando).map(([n]) => n);
        const v = suenan.join(" ");
        if ((raiz.dataset.suena || "") !== v) { if (v) raiz.dataset.suena = v; else delete raiz.dataset.suena; }
        return suenan.length;
    }

    /* Cada cuadro (y cada temporizador): se dispara el ÚLTIMO golpe que ya sonó
     * (si el navegador se atrasó, los viejos se saltan: el latido nunca va con
     * retraso acumulado) y se programa un temporizador justo para el siguiente,
     * así el latido cae en el golpe aunque requestAnimationFrame vaya lento. */
    function cuadro() {
        raf = 0;
        for (const [nombre, f] of fuentes) {
            const m = f.motor;
            if (!m.sonando || !m.ctx) { f.pendientes = []; continue; }
            // Lo que se oye va con el retraso de salida del dispositivo.
            const ahora = m.ctx.currentTime - (m.ctx.outputLatency || m.ctx.baseLatency || 0);
            // Copiar los golpes nuevos: la vista del motor puede vaciar su cola.
            f.pendientes = (f.pendientes || []).concat((m.eventos || []).filter((e) => e.t > f.ultimo && !(f.pendientes || []).some((p) => p.t === e.t)).map((e) => ({ ...e })));
            f.pendientes.sort((a, b) => a.t - b.t);
            const sonados = f.pendientes.filter((e) => e.t <= ahora);
            if (sonados.length) {
                const e = sonados[sonados.length - 1];
                f.ultimo = e.t;
                f.pendientes = f.pendientes.filter((p) => p.t > e.t);
                if (!e.mudo) latir(nombre, f, e);
            }
            const sig = f.pendientes[0];
            clearTimeout(f.reloj);
            // Sin golpe a la vista (el motor programa con ~200 ms de adelanto), se vuelve a mirar en 20 ms.
            f.reloj = setTimeout(cuadro, sig ? Math.max(0, (sig.t - ahora) * 1000) : 20);
        }
        if (marcarSuena()) arrancar();
    }

    function latir(nombre, f, e) {
        const N = mayus(nombre);
        f.par = !f.par;
        raiz.dataset["late" + N] = f.par ? "a" : "b";
        raiz.dataset.late = f.par ? "a" : "b";              // para data-pulso="todo"
        const uno = (e.tiempo || 0) === 0;
        if (uno) raiz.dataset["uno" + N] = ""; else delete raiz.dataset["uno" + N];
        if (e.dur) raiz.style.setProperty("--pulso-dur", e.dur + "s");
        document.dispatchEvent(new CustomEvent("kharo:pulso", { detail: { fuente: nombre, tiempo: e.tiempo, compas: e.compas, uno, dur: e.dur } }));
    }

    /* Un motor de PRUEBA, sin audio por defecto, para el lienzo: programa golpes
     * por delante igual que los motores de verdad. Con { clic: true } suena un
     * clic corto para comprobar a oído que el latido cae en el golpe. */
    function motorDePrueba({ bpm = 120, num = 4, clic = false } = {}) {
        const ctx = new (window.AudioContext || window.webkitAudioContext)();
        const m = { ctx, sonando: false, eventos: [], bpm, num, clic, _id: 0, _sig: 0, _t: 0 };
        const programar = () => {
            const dur = 60 / m.bpm;
            while (m._sig < ctx.currentTime + 0.2) {
                m.eventos.push({ t: m._sig, tiempo: m._t, compas: 0, mudo: false, dur });
                if (m.clic) {
                    const o = ctx.createOscillator(), g = ctx.createGain();
                    o.frequency.value = m._t === 0 ? 1600 : 1100;
                    g.gain.setValueAtTime(0.25, m._sig); g.gain.exponentialRampToValueAtTime(0.0001, m._sig + 0.05);
                    o.connect(g); g.connect(ctx.destination); o.start(m._sig); o.stop(m._sig + 0.06);
                }
                m._sig += dur; m._t = (m._t + 1) % m.num;
            }
            if (m.eventos.length > 32) m.eventos.splice(0, m.eventos.length - 32);
        };
        m.tocar = () => { ctx.resume(); m.sonando = true; m._sig = ctx.currentTime + 0.08; m._t = 0; m.eventos = []; m._id = setInterval(programar, 25); programar(); };
        m.parar = () => { m.sonando = false; clearInterval(m._id); m.eventos = []; };
        return m;
    }

    // Un motor registrado puede empezar a sonar más tarde: un vistazo cada 200 ms
    // despierta el bucle (no cuesta nada: solo lee `sonando`).
    setInterval(() => { if (!raf && [...fuentes.values()].some((f) => f.motor.sonando)) arrancar(); else if (!raf) marcarSuena(); }, 200);

    window.KharoPulso = { registrar, quitar, motorDePrueba };
})();
