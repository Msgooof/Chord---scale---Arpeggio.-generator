# Tipografías de Kharo

Todas se publican con la **SIL Open Font License 1.1** (https://openfontlicense.org), que permite
usarlas, incluirlas en un proyecto y redistribuirlas. Se descargaron de Google Fonts
(https://fonts.google.com) el 2026-10-06, en formato .woff2 y sólo con el subconjunto latino
(incluye los acentos del español).

| Archivo(s) | Familia | Uso |
|---|---|---|
| `FjallaOne-Regular.ttf` | Fjalla One | Títulos de la interfaz |
| `Inter-400-800.woff2` | Inter | Letra del diagrama («Limpia») |
| `Montserrat-400-800.woff2` | Montserrat | Letra del diagrama («Geométrica») |
| `Poppins-400.woff2`, `Poppins-700.woff2` | Poppins | Letra del diagrama («Redonda») |
| `SpaceGrotesk-400-700.woff2` | Space Grotesk | Letra del diagrama («Técnica») |
| `Oswald-400-700.woff2` | Oswald | Letra del diagrama («Condensada») |
| `Nunito-400-800.woff2` | Nunito | Letra del diagrama («Amable») |
| `JosefinSans-400-700.woff2` | Josefin Sans | Letra del diagrama («Elegante») |
| `BarlowCondensed-400.woff2`, `BarlowCondensed-700.woff2` | Barlow Condensed | Letra del diagrama («Compacta») |

Los nombres con dos números (`400-800`) son fuentes variables: un solo archivo con todo el rango
de pesos. Se declaran en `ui-v09.css`; la lista del selector «Letra» (Ampli) está en
`FONTS_LIST`, en `index.html`.

## Josefin Sans, pesos fijos para impreso (2026-11-17)

`JosefinSans-200.ttf` (ExtraLight), `-300` (Light), `-400`, `-600` y `-700.ttf`: instancias estáticas
de Google Fonts (fonts.gstatic.com, v34), licencia SIL Open Font License 1.1. Las usa la maquetación
impresa (libro A5): con TTF fijos la letra se incrusta como TrueType y no como Type3 en el PDF.
La woff2 variable (400-700) sigue siendo la de la app y la portada.
