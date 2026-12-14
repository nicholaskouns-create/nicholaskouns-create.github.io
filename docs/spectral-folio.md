# Spectral Folio · presentation specification
AIMS Research Institute · Mathematical City

## Shared grammar
| Token | Value |
| --- | --- |
| Paper (default public ground) | #f6f4ed |
| Graphite (text) | #152727 |
| Deep teal (structure) | #103b3c |
| Mint (geometry on teal) | #99f4cc |
| Apricot (selective emphasis) | #ffad68 |
| Hairline | #b5c0b7 |
| Serif headings | Georgia, Times New Roman, serif |
| Body | system-ui, sans-serif |
| Technical labels | ui-monospace, monospace |

Use a light editorial shell, ample margins, restrained headings and hairline rules. Keep native scientific color scales, simulation canvases, equations, archive images and functionality intact. Dark legacy promotional cards are divergences, not the default public identity. Use high contrast text, keyboard focus, and locally scrollable equations and tables on narrow viewports.

## Link-share cards
1200 × 630 PNG, ivory editorial field approximately two thirds of the width; deep teal illustration field on the right. AIMS RESEARCH INSTITUTE masthead, one page-specific serif title, concise functional description, Mathematical City / Spectral Folio imprint. Distinctive subject-specific line geometry in mint and apricot. No decorative graphic is a measurement. Preserve genuine scientific figures and historic artwork; use actual labeled native figures only where legible and meaningful.

All public aliases of an instrument should share its canonical card. Open Graph and Twitter image URLs should agree; use absolute public URLs, image/png, 1200/630 dimensions, meaningful alt text and a local favicon. Change asset filename when replacing a legacy card to reduce stale social caches.

## Existing implementation
The local stylesheet supplies shared typography and palette; each instrument owns its own layout and data colors. The existing scripts/share_metadata.py generator uses Pillow to generate raster cards without network/font dependencies, recognizes dark legacy generated previews, and reports dark bespoke previews for individual revision. It does not overwrite original artwork. Existing share-metadata workflow applies it to the repository's configured public root. Public availability and actual mobile rendering require separate inspection; source metadata alone is not verification. Worker/fixture pages and sealed evidence are not presentation targets.

## Whole-surface application
`scripts/spectral_folio_surface.py` carries the folio to every served page of a Pages site, this one and each project site, run once per site with its own `--root` and `--base`:

- Card: every HTML page shares a Spectral Folio card. A replaced card is written under a new `sf-v4-*` name, and the original image stays in place, unmodified, so any page can return to it with one line. Markdown pages that Jekyll renders get their cards through per-path `image` defaults in `_config.yml`.
- Imprint: the imprint opens every page. Pages shown inside frames carry a one-line guard that removes it when framed. Rendered Markdown pages take it from `_layouts/default.html`, which is the Primer layout with the imprint opening the body. The theme's site-title heading stays unless it would repeat the name. A fixed top-right City badge such as ARCADE gets clearance beside the imprint's link.
- Card text: the page's own title and description. Reviewed overrides, each drawn from the page's own text, live in `scripts/spectral_folio_texts/<site>.json`.
- Glyphs: the serif face lacks some glyphs (ℓ, 𝟏, Fraktur). The renderer draws those from DejaVu Sans or DejaVu Math on the same baseline. Arabic and Hebrew titles are shaped right to left.
- Fixed overlays: where a fixed evidence-class badge or E2 contract box sits at the top of a page, a short script measures it in the page and starts the imprint's text just below it. A page whose Content-Security-Policy refuses inline styles or scripts gets neither; if it needs the imprint's style, it links `assets/share/sf-imprint.css`.
- Exceptions: no imprint on full-screen instruments, where a canvas or app shell covers the whole viewport. These are Identity's Grid app and, in E47-Kartekeya, Manta, Manta Daylight, PIP Manta, Skyrmion, Skyrmion RT3, Syntax Jacob, WebGL and Q5. The App Collection also has none, because it carries its own masthead. All of these pages still share folio cards.
- Third-party files: rendered Markdown that is not this lab's work gets no card and no imprint. On Identity that means vendored upstream sources and a library licence (`--md-exclude`).
