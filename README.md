# Kharo Studio — Diagramas, canciones y ejercicios

Aplicación web que abre en una **portada** con lo que hay dentro, repartido en dos grupos.

**Diagramas** — se dibujan en el mástil, se escuchan y se exportan como **PNG o SVG** listos para
Illustrator. Instrumentos de cuerda: guitarra de 6/7/8, bajo de 4/5, ukelele.

- **Acordes** — pon las notas, arrastra para hacer cejilla; el nombre se detecta solo.
- **Escalas** — la escala por todo el mástil, con **en qué orden se tocan** las notas —arrastrando
  de una a otra, con tope por cuerda para que salga tocable— y **las tríadas que salen de la
  escala**, a un botón del diagrama.
- **Arpegios** — por juegos de cuerdas con sus inversiones y su tapping, o por posiciones.
- **Libre** — el mástil en blanco, **sin el tope de una nota por cuerda**: coloca las que
  necesites, en el orden que quieras, y traza las flechas del recorrido a mano. Con una escala de
  fondo opcional como guía.

- **Drops** — el mismo acorde en otras cuerdas y posiciones, y en progresión.

**Para practicar** — Ejercicios con partitura y de oído, Banda, Drone, Metrónomo y Afinador.

**En vivo:** https://kharomusicchordsgenerator.vercel.app

## Cómo se ejecuta

Abre `index.html` en el navegador: funciona sin internet, con todo en `vendor/`. El código se escribe en
`componentes/` y `pantallas/` y se compila con `node herramientas/construir.mjs`, que genera `app.js`.

## Qué hay en cada archivo

| Archivo | Qué es |
|---|---|
| `index.html` | Carga las hojas y los scripts |
| `pantallas/` | Una por sección; `taller.jsx` las monta |
| `componentes/` | Las piezas del sistema de diseño y lo común |
| `nucleo/` | Teoría musical, dibujo del diagrama, ejercicios, banda y muebles, sin interfaz |
| `estilos/` | Los tokens y una hoja por pantalla |
| `app.js`, `componentes.js` | Generados: no se editan |
| `herramientas/` | Compilar, hacer capturas y podar CSS |
| `trabajo/` | Versiones antiguas, wireframes y pruebas. Temporal: no se sube a GitHub (ver `trabajo/LEEME.md`) |
| `docs/` | Documentación técnica: `referencia.md` (cómo arranca, mapa del código, decisiones y deuda) y `bitacora/` (historial por versión) |

Antes de tocar nada, lee **[docs/referencia.md](docs/referencia.md)** — sobre todo:

- **§3**, que cuenta cómo arranca la app.
- **§12**, porque el sistema de diseño manda en la interfaz pero **no** en el diagrama ni en las
  hojas que se exportan. Lo que ves tiene que ser lo que te descargas, y eso no puede depender
  del tema.
