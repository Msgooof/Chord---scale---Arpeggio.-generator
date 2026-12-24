// Compila la app: junta componentes/ y pantallas/ en orden, pasa el JSX por
// Babel (la copia de vendor/, sin instalar nada) y escribe dos archivos:
//   app.js          la app entera (lo carga index.html)
//   componentes.js  solo las piezas del sistema (Ks*), en window.KharoComponentes,
//                   para que el lienzo de sistema/canvas/ pinte LAS MISMAS piezas.
//
// Uso:  node herramientas/construir.mjs            una vez
//       node herramientas/construir.mjs --vigilar  recompila al guardar
//
// Todos los archivos comparten un único ámbito, como los antiguos bloques de
// index.html: lo de uno ve lo de los anteriores sin import. Por eso el ORDEN
// importa: lo común primero y el Taller, que monta la app, al final.
// Runtime «classic» de React: el «automatic» mete un import de ES Modules
// que un <script> normal no ejecuta (pantalla en blanco).

import { readFileSync, writeFileSync, watch } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import vm from "node:vm";

const raiz = join(dirname(fileURLToPath(import.meta.url)), "..");
// Las piezas del sistema: un archivo por pieza, con su comportamiento.
const PIEZAS = ["componentes/boton.jsx", "componentes/perilla.jsx", "componentes/segmentado.jsx", "componentes/campos.jsx", "componentes/pedal.jsx"];
const ORDEN = [
    ...PIEZAS,
    "componentes/logo.jsx",   // generado por marca/logos/vector/hacer.py
    "componentes/comun.jsx",
    "pantallas/cancion.jsx", "pantallas/biblioteca.jsx", "pantallas/metronomo.jsx",
    "pantallas/escucha.jsx", "pantallas/afinador.jsx", "pantallas/drone.jsx", "pantallas/banda.jsx",
    "pantallas/drops.jsx", "pantallas/ejercicios.jsx", "pantallas/estudio.jsx", "pantallas/portada.jsx", "pantallas/sitio.jsx", "pantallas/tienda.jsx",
    "pantallas/taller.jsx",
];

const contexto = { window: {}, self: {}, console };
vm.runInNewContext(readFileSync(join(raiz, "vendor/babel.min.js"), "utf8"), contexto);
const Babel = contexto.Babel || contexto.window.Babel || contexto.self.Babel;

const leer = (f) => readFileSync(join(raiz, f), "utf8").replace(/\r\n/g, "\n").replace(/\n$/, "");
const compilar = (fuente) => Babel.transform(fuente, { presets: [["react", { runtime: "classic" }]] }).code;
const CABEZA = "// Generado por herramientas/construir.mjs. No se edita a mano: se edita componentes/ y pantallas/.\n";

function construir() {
    const t = Date.now();
    // Saltos de línea de Windows (CRLF) a LF, como hace el navegador al leer
    // el HTML. Y se quita el último salto de línea de cada archivo: así lo compilado es
    // idéntico al de los bloques de antes, que se unían con «\n».
    try {
        const code = compilar(ORDEN.map(leer).join("\n"));
        writeFileSync(join(raiz, "app.js"), CABEZA + "(function () {\n" + code + "\n})();\n");

        // Las piezas, sueltas: necesitan React (vendor/) y nada más.
        const piezas = PIEZAS.map(leer).join("\n");
        const nombres = [...piezas.matchAll(/^function (Ks\w+)/gm)].map((m) => m[1]);
        writeFileSync(join(raiz, "componentes.js"), CABEZA +
            "(function () {\n" + compilar(piezas) + "\nwindow.KharoComponentes = { " + nombres.join(", ") + " };\n})();\n");
        console.log(`app.js y componentes.js (${nombres.join(", ")}) listos (${Date.now() - t} ms)`);
    } catch (e) {
        console.error("No compila:", e.message);
        process.exitCode = 1;
    }
}

construir();
if (process.argv.includes("--vigilar")) {
    for (const carpeta of ["componentes", "pantallas"]) {
        watch(join(raiz, carpeta), () => { clearTimeout(construir.t); construir.t = setTimeout(construir, 100); });
    }
    console.log("Vigilando componentes/ y pantallas/…");
}
