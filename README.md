# Unofficial shelf planner for WERKBOX

**Independent customer project.** I’m a WERKBOX customer. I built this small tool for my own use because the printable PDF alone didn’t let me try out layouts and see them in 3D the way I wanted.

I have no affiliation with WERKHAUS. This project is neither sponsored nor endorsed by WERKHAUS. I use the names WERKHAUS and WERKBOX to identify the manufacturer and the products this planner is designed for. All trademarks belong to their respective owners.

**For WERKHAUS and other rights holders**

Please open a GitHub issue in this repository if you have any concerns. If WERKHAUS would like this project taken down, I will remove it.

This is a planning aid. Check dimensions, prices, compatibility, loads and anchoring with WERKHAUS before ordering or building. The preview cannot establish structural safety.

## Run locally

Use Node.js 20.19+ or 22.12+ and a modern WebGL 2 browser.

```sh
npm install
npm run dev
```

Open the local address printed by Vite. Run tests with `npm test`.

![Example shelf in Chromium](preview.png)

For a standalone 2D and 3D preview, install dependencies once, then run `node offline.js` and open `viewer.html`. This generated file includes Three.js. The 2D editor also works without WebGL. Storage for file URLs varies by browser. Export JSON before switching origins.

## Controls

Load the example or click a part to append it. Drag a part to position it. Green accepts a placement and red rejects a collision. Hold Alt for integer millimeters without snapping. Drag empty space to pan and use the wheel to zoom. Select a box to choose a finish and one insert. Click empty space before adding a loose insert to the shopping list. The crosshair in a list row selects an instance. Delete removes the selection. Ctrl/Cmd+Z, Shift+Z with the same modifier and Ctrl/Cmd+D undo, redo and duplicate.

The first toolbar button hides or restores both sidebars. Escape restores them too. The last toggles fullscreen. In 3D, orbit with the left button, pan with the right and zoom with the wheel. The camera fits the assembly on entry. Return to 2D for placement.

## Data and limits

- [Printable planner](https://www.werkhaus.de/werkbox-regalkonfigurator-ausdrucken.pdf) pages 1–3 supply grid, examples, insert families and connection directions. Page 4 supplies 172 priced rows and color suffixes. The web reader exposed text from all pages. The original illustrations still need visual verification. No manufacturer PDF, logos or photographs are bundled.
- [Official shop](https://www.werkhaus.de/shop/werkbox-regalsystem/) product links in `catalog.json` supply dimensions and connection counts. The older catalog linked under `supplement` supplements 1.2 and stool dimensions. The [2023 catalog, p. 50](https://www.werkhaus.de/wp-content/uploads/2023/01/WERKHAUS_Katalog_2023.pdf#page=50) specifies wall anchoring from two stacked compartments. The app flags boxes above other boxes and cannot determine safe mounting.
- Width, height and maximum depth are w, h and d in mm. Price is integer EUR cents. Null means unknown. Product-level URLs can point to a representative finish. Missing links fall back to the category. Check article numbers, especially WH 5152 which appears twice in the PDF. Product IDs distinguish these entries. The catalog covers the printable list, not the entire online range.
- Box contacts count once per matching full face. Side uses long connectors unless sideType specifies short. Top gives short connectors or spacers against a covering shelf. See [standard box](https://www.werkhaus.de/shop/wohnen/regalsystem-werkbox.html) and [shelves](https://www.werkhaus.de/shop/wohnen/regalsystem-regalboden.html). Partial or ambiguous contacts require review. The planner buys WH 5010 mixed pairs and WH 5112 spacer pairs, without optimizing bundles or subtracting manually added packs. The single base is sold in pairs and each placed base currently orders a pack.
- The front elevation uses rectangular envelopes. Corner, sloping and special shapes use their bounding dimensions. Panels, colors, hardware details and insert layouts are schematic. Insert compatibility uses family-level guidance. Unknown sizes, casters and other loose accessories are list-only and excluded from overall dimensions. Support checks only detect missing contact.
- Prices default to historical PDF values. Optional `npm run prices` requests known public product URLs sequentially without authentication. Only matching SKU and unambiguous EUR Product/Offer JSON-LD values update `offers.json`. Check dates in the list. No automatic refresh, stock guarantee or cart integration. Copy the list or use CSV and open shop links manually.
- Before public distribution, review rights to reuse compiled product data. The notice above does not grant permission.
