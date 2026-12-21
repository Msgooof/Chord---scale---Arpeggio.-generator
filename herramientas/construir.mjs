// Compila la app: junta componentes/ y pantallas/ en orden, pasa el JSX por
// Babel (la copia de vendor/, sin instalar nada) y escribe app.js.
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
const ORDEN = [
    "componentes/comun.jsx",
    "pantallas/cancion.jsx", "pantallas/biblioteca.jsx", "pantallas/metronomo.jsx",
    "pantallas/escucha.jsx", "pantallas/drone.jsx", "pantallas/banda.jsx",
    "pantallas/drops.jsx", "pantallas/ejercicios.jsx",
    "pantallas/taller.jsx",
];

const contexto = { window: {}, self: {}, console };
vm.runInNewContext(readFileSync(join(raiz, "vendor/babel.min.js"), "utf8"), contexto);
const Babel = contexto.Babel || contexto.window.Babel || contexto.self.Babel;

function construir() {
    const t = Date.now();
    // Saltos de línea de Windows (CRLF) a LF, como hace el navegador al leer
    // el HTML. Y se quita el último salto de línea de cada archivo: así lo compilado es
    // idéntico al de los bloques de antes, que se unían con «\n».
    const fuente = ORDEN.map((f) => readFileSync(join(raiz, f), "utf8").replace(/\r\n/g, "\n").replace(/\n$/, "")).join("\n");
    try {
        const { code } = Babel.transform(fuente, { presets: [["react", { runtime: "classic" }]] });
        writeFileSync(join(raiz, "app.js"),
            "// Generado por herramientas/construir.mjs. No se edita a mano: se edita componentes/ y pantallas/.\n" +
            "(function () {\n" + code + "\n})();\n");
        console.log(`app.js listo (${Date.now() - t} ms)`);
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
