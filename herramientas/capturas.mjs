// Capturas de referencia de la app: cada pantalla del menú y cada sección del
// Taller, en escritorio, teléfono acostado y oscuro.
//
// Usa el Chrome instalado en modo sin ventana y le habla por su protocolo de
// depuración (WebSocket de Node 24): no hace falta instalar nada.
//
// Uso:  node herramientas/capturas.mjs <url-de-la-app> <carpeta-de-salida>
// Ej.:  node herramientas/capturas.mjs http://localhost:8731/app/ ../orden/capturas/prime
//
// Más rápido: los tres modos a la vez, cada uno con su Chrome, añadiendo el modo
// (escritorio, oscuro o acostado) como tercer dato.
//
// Luego:  python herramientas/comparar.py <carpeta-a> <carpeta-b>

import { spawn } from "node:child_process";
import { mkdirSync, writeFileSync, mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const [url, salida, soloModo] = process.argv.slice(2);
if (!url || !salida) {
    console.error("Uso: node capturas.mjs <url> <carpeta>");
    process.exit(1);
}
mkdirSync(salida, { recursive: true });

const CHROME = "C:/Program Files/Google/Chrome/Application/chrome.exe";
const PUERTO = 9333 + Math.max(0, ["escritorio", "oscuro", "acostado"].indexOf(soloModo));
const perfil = mkdtempSync(join(tmpdir(), "kharo-capturas-"));

const MODOS = [
    { id: "escritorio", ancho: 1440, alto: 900, movil: false, tema: "claro" },
    { id: "oscuro", ancho: 1440, alto: 900, movil: false, tema: "oscuro" },
    { id: "acostado", ancho: 844, alto: 390, movil: true, tema: "claro" },
].filter((m) => !soloModo || m.id === soloModo);

// Quieto para poder comparar: sin animaciones, sin transiciones, sin cursor.
const QUIETO = `*,*::before,*::after{animation:none!important;transition:none!important;caret-color:transparent!important}`;

const espera = (ms) => new Promise((r) => setTimeout(r, ms));

const chrome = spawn(CHROME, [
    "--headless=new", `--remote-debugging-port=${PUERTO}`, `--user-data-dir=${perfil}`,
    "--hide-scrollbars", "--force-color-profile=srgb", "--disable-gpu", "about:blank",
], { stdio: "ignore" });

async function pestana() {
    for (let i = 0; i < 50; i++) {
        try {
            const lista = await (await fetch(`http://127.0.0.1:${PUERTO}/json`)).json();
            const p = lista.find((t) => t.type === "page");
            if (p) return p.webSocketDebuggerUrl;
        } catch {}
        await espera(200);
    }
    throw new Error("Chrome no respondió");
}

const ws = new WebSocket(await pestana());
await new Promise((r) => ws.addEventListener("open", r, { once: true }));
let n = 0;
const pendientes = new Map();
ws.addEventListener("message", (ev) => {
    const m = JSON.parse(ev.data);
    if (m.id && pendientes.has(m.id)) {
        pendientes.get(m.id)(m);
        pendientes.delete(m.id);
    }
});
const cdp = (method, params = {}) =>
    new Promise((resolve, reject) => {
        const id = ++n;
        pendientes.set(id, (m) => (m.error ? reject(new Error(method + ": " + m.error.message)) : resolve(m.result)));
        ws.send(JSON.stringify({ id, method, params }));
    });
const js = async (expr) => (await cdp("Runtime.evaluate", { expression: expr, awaitPromise: true, returnByValue: true })).result.value;

await cdp("Page.enable");
await cdp("Runtime.enable");
// El azar siempre igual (Oído elige notas al azar): misma semilla en cada carga.
await cdp("Page.addScriptToEvaluateOnNewDocument", { source: `(() => {
    let s = 20261220; Math.random = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); })();` });

async function cargar(modo) {
    await cdp("Emulation.setDeviceMetricsOverride", {
        width: modo.ancho, height: modo.alto, deviceScaleFactor: 1, mobile: modo.movil,
    });
    await cdp("Emulation.setTouchEmulationEnabled", { enabled: modo.movil });
    await cdp("Emulation.setEmulatedMedia", { features: [{ name: "prefers-reduced-motion", value: "reduce" }] });
    await cdp("Page.navigate", { url });
    await espera(400);
    await js(`localStorage.clear(); localStorage.setItem("kharo.prueba.modo", "${modo.tema}"); true`);
    await cdp("Page.reload", { ignoreCache: true });
    await esperarApp();
}

async function esperarApp() {
    for (let i = 0; i < 100; i++) {
        const listo = await js(`!!document.querySelector("#root > *") && document.fonts.status === "loaded"`);
        if (listo) break;
        await espera(150);
    }
    await js(`(() => { const s = document.createElement("style"); s.textContent = ${JSON.stringify(QUIETO)}; document.head.appendChild(s); return true; })()`);
    await espera(700);
}

async function foto(nombre) {
    await espera(500);
    const { data } = await cdp("Page.captureScreenshot", { format: "png" });
    writeFileSync(join(salida, nombre + ".png"), Buffer.from(data, "base64"));
    console.log("  " + nombre);
}

// Pulsa un botón que coincida con el selector y el texto o la etiqueta dada.
const pulsar = async (selector, etiqueta) => {
    for (let i = 0; i < 4; i++) {
        if (await pulsarUnaVez(selector, etiqueta)) return true;
        await espera(400);
    }
    console.log("  (no encontré «" + etiqueta + "»)");
    return false;
};
const pulsarUnaVez = (selector, etiqueta) => js(`(() => {
    const b = [...document.querySelectorAll(${JSON.stringify(selector)})]
        .find(x => (x.getAttribute("aria-label") || x.textContent).trim() === ${JSON.stringify(etiqueta)} && x.offsetParent !== null);
    if (!b) return false; b.click(); return true; })()`);
const etiquetas = (selector) => js(`[...document.querySelectorAll(${JSON.stringify(selector)})]
    .filter(x => x.offsetParent !== null).map(x => (x.getAttribute("aria-label") || x.textContent).trim())`);

const limpio = (s) => s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

for (const modo of MODOS) {
    console.log(modo.id);
    await cargar(modo);
    await foto(`${modo.id}--inicio`);

    // Las partes del menú de arriba (portada, Taller, sobre Kharo…).
    const partes = await etiquetas(".kp-nav button");
    for (const parte of partes) {
        await cargar(modo);
        if (!(await pulsar(".kp-nav button", parte))) continue;
        await esperarApp();
        await foto(`${modo.id}--${limpio(parte)}`);

        // Dentro del Taller: cada sección de la barra (escritorio o teléfono).
        const barra = (await etiquetas(".k7-barra__boton")).length ? ".k7-barra__boton" : ".k12-barra-movil__boton";
        const secciones = await etiquetas(barra);
        for (const sec of secciones) {
            if (!(await pulsar(barra, sec))) continue;
            await espera(300);
            await foto(`${modo.id}--${limpio(parte)}--${limpio(sec)}`);
        }
    }
}

ws.close();
chrome.kill();
console.log("Listo:", salida);
