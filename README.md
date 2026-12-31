# Unofficial shelf planner for WERKBOX

Program code and original documentation: **GPL-3.0-only**. See [LICENSE](LICENSE), [licensing scope](LICENSING.md) and [third-party notices](THIRD_PARTY_NOTICES.md).

## Try it yourself

[Open the configurator](https://net-attack.github.io/werkhaus-werkbox-konfigurator/konfigurator/) · [Read the guide](https://net-attack.github.io/werkhaus-werkbox-konfigurator/docs/guide.html) · [Download the desktop app](https://github.com/net-attack/werkhaus-werkbox-konfigurator/releases/latest)

**Independent customer project.** I’m a WERKBOX customer. I built this small tool for my own use because the printable PDF alone didn’t let me try out layouts and see them in 3D the way I wanted.

I have no affiliation with WERKHAUS. This project is neither sponsored nor endorsed by WERKHAUS. I use the names WERKHAUS and WERKBOX to identify the manufacturer and the products this planner is designed for. All trademarks belong to their respective owners.

**For WERKHAUS and other rights holders**

Please open a GitHub issue in this repository if you have any concerns. If WERKHAUS would like this project taken down, I will remove it.

This is a planning aid. Check dimensions, prices, compatibility, loads and anchoring with WERKHAUS before ordering or building. The preview cannot establish structural safety.

## Run locally

Use Node.js 20.19+ or 22.12+ and a modern browser. Only the 3D preview requires WebGL 2.

```sh
npm install
npm run dev
```

Open the local address printed by Vite. Run tests with `npm test`.

![Example shelf in Chromium](docs/images/preview.png)

For a standalone 2D and 3D preview, install dependencies once, then run `npm run build:offline` and open `dist-offline/index.html`. This generated file includes Three.js. The 2D editor also works without WebGL. Storage for file URLs varies by browser. Export JSON before switching origins.

## Controls

Load the example or click a part to append it. Drag a part to position it. Green accepts a placement and red rejects a collision. Hold Alt for integer millimeters without snapping. Drag empty space to pan and use the wheel to zoom. Select a box to choose a finish and one insert. Inserts and doors must be assigned to a compatible box; they cannot be added as loose shopping entries. The crosshair in a list row selects an instance. Delete removes the selection. Ctrl/Cmd+Z, Shift+Z with the same modifier and Ctrl/Cmd+D undo, redo and duplicate.

The first toolbar button hides or restores both sidebars. Escape restores them too. The last toggles fullscreen. In 3D, orbit with the left button, pan with the right and zoom with the wheel. The camera fits the assembly on entry. Return to 2D for placement.

## Data and limits

- [Printable planner](https://www.werkhaus.de/werkbox-regalkonfigurator-ausdrucken.pdf) pages 1–3 supply grid, examples, insert families and connection directions. Page 4 supplies 172 priced rows and color suffixes. The web reader exposed text from all pages. The original illustrations still need visual verification. No manufacturer PDF, logos or photographs are bundled.
- [Official shop](https://www.werkhaus.de/shop/werkbox-regalsystem/) product links in `catalog.json` supply dimensions and connection counts. The older catalog linked under `supplement` supplements 1.2 and stool dimensions. The [2023 catalog, p. 50](https://www.werkhaus.de/wp-content/uploads/2023/01/WERKHAUS_Katalog_2023.pdf#page=50) specifies wall anchoring from two stacked compartments. The app flags boxes above other boxes and cannot determine safe mounting.
- Width, height and maximum depth are w, h and d in mm. Price is integer EUR cents. Null means unknown. Product-level URLs can point to a representative finish. Missing links fall back to the category. Check article numbers, especially WH 5152 which appears twice in the PDF. Product IDs distinguish these entries. The catalog covers the printable list, not the entire online range.
- Box contacts use the shared rear connection plan, including supported subdivisions along larger faces. Side uses long connectors unless sideType specifies short. Top gives short connectors or spacers against a covering shelf. See [standard box](https://www.werkhaus.de/shop/wohnen/regalsystem-werkbox.html) and [shelves](https://www.werkhaus.de/shop/wohnen/regalsystem-regalboden.html). Partial or ambiguous contacts require review. The planner buys WH 5010 mixed pairs and WH 5112 spacer pairs, without optimizing bundles or subtracting manually added packs. The single base is sold in pairs and each placed base currently orders a pack.
- Front elevation, thumbnails and 3D share panel descriptions, including supported corner profiles, open bins, transparent windows, grips, joinery tabs and rectangular rubber loops. Panels, colors, hardware details and insert layouts are schematic. Insert compatibility uses family-level guidance. Items without supported visible placement or a compatible host are not offered for new selections. Support checks only detect missing contact.
- Prices default to historical PDF values. Optional `npm run prices` requests known public product URLs sequentially without authentication. Only matching SKU and unambiguous EUR Product/Offer JSON-LD values update `offers.json`. Check dates in the list. No automatic refresh, stock guarantee or cart integration. Copy the list or use CSV and open shop links manually.
- Before public distribution, review rights to reuse compiled product data. The notice above does not grant permission.

## Local project files

Use **Projekt laden** to open a legacy JSON file or a complete `.werkprojekt` archive. **Projekt speichern** downloads JSON for a simple single-group plan and a complete archive when placements, multiple groups or images need it. Choose the filename and destination in the browser's download dialog or settings. Loaded files keep their readable project name when saved; older room files use their embedded project name instead of an opaque ID. The layout is exported, together with any acknowledged planning warnings. Legacy module arrays and files from the former room-project panel can both be opened.

The current layout also autosaves in this browser. The active plan from the former project panel is recovered when switching to this version. Browser storage depends on origin and browser profile and is not a backup.

Keep private files in `local/` (for example `local/projects/`) or outside the repository. The entire `local/` folder is ignored by Git.

## Catalog completeness

The parts palette and insert/door selectors offer only products with complete integer outer dimensions (W × H × D), a schematic illustration, and supported visible placement or a compatible host. Compartment measurements alone are insufficient. Existing incomplete inserts attached to a box remain selected as legacy entries. Unpositioned top-level shopping entries are removed when opening a project or recovering browser storage; the status reports the number removed. Doors occupy a separate slot from inserts. Adding a cross insert preserves an existing compatible door, including doors stored in the insert slot by older plans. Incompatible combinations are rejected. Automatically calculated connectors remain purchasable even though their dimensions and illustrations are incomplete.

Run `npm run audit:catalog` to regenerate [the product-by-product completeness inventory](docs/catalog/catalog-audit.md) without contacting the shop. [Verified insert evidence](docs/catalog/catalog-evidence.md) records the source pages, the distinction between outer and compartment dimensions, and door compatibility. The WB 8579 diagram shows an open shelf insert, including when its name contains the word “Tür”. Manufacturer artwork is not bundled.

## Configuration tree and rendering

The catalog is on the left and the configuration tree on the right. Drag compatible inserts, doors and storage bins onto a box in the tree or editor. Contents move with their host. Storage capacity uses documented manufacturer combinations; unknown clearance remains unsupported. See [storage evidence](src/data/storage-evidence.json).

The 3D preview offers interactive and studio quality, front/rear/isometric cameras, clickable doors and local PNG/WebP export. The **Verbinder** control shows the automatically planned rear straps and screws in the scene and exported images. Their positions are schematic rather than drilling instructions. The same connection records supply purchasing counts and the 2D rear plan.

A local room photograph can be used as a background in both views and exported 3D images. Binary images are cached in IndexedDB and embedded in portable room/project archives, not expanded into JSON. This is an uncalibrated visual reference.

Rendering uses on-demand Three.js, cached geometry and materials, procedural spruce/MDF surfaces and a locally hosted CC0 studio environment. See [asset provenance](src/assets/README.md). Studio mode improves raster lighting and shadows; it does not use a path tracer. The 2D editor remains available without WebGL.

[Research results](docs/catalog/catalog-research.md) cover the 86 initially incomplete products. [Drawing review](docs/catalog/catalog-drawings.md) records illustration coverage and limitations. Run `npm run audit:drawings` to create the local visual review sheet in the Git-ignored `local/review/` directory. Manufacturer photographs and catalog extracts are reference material only and are not bundled.

## Reviewing planning warnings

Each warning lists the affected instances with article numbers and shop links. Select an instance to highlight it in the tree and center positioned furniture in the 2D editor. Loose top-level shopping entries are no longer supported: every editable item must be placed in the scene or belong to a box. Legacy loose entries are removed on load. Automatically derived rear connectors remain visible and purchasable.

Use the checkbox to mark a warning as reviewed and accepted, or clear it to reopen the check. Acknowledgements persist in browser storage and project JSON. Projects with acknowledgements use the versioned `werkbox-project` envelope; legacy arrays remain supported. Editing the configuration invalidates acknowledgements. Accepting a warning never invents missing connector counts or changes purchasing calculations.

## Natural spruce examples and seat pads

Use **Korpusse natur** to convert the current plan’s boxes and boards to the existing natural-spruce variants without changing front colors or placement. The action supports undo. Saved plans retain their selected finishes until explicitly changed.

The small example uses natural spruce boxes with open shelf/cross inserts, predominantly white doors/flaps and a restrained gold-yellow accent. Front colors use existing catalog variants; no custom product colors are invented.

A board can carry a made-to-measure seat pad, stored as `cushion: { h: 50 }` in integer millimeters. The pad is visible in 2D and 3D, contributes to bounds and collisions, appears in the tree and CSV as an unpriced custom part, and can be removed or resized in the board properties. It does not alter catalog dimensions or connector requirements. Nominal seat height is box height plus board thickness plus pad thickness; compression is not simulated. The original local window-wall example uses 385 + 15 + 50 = 450 mm. A taller local variant uses two floor-standing 3-bay plinths and a thinner pad: 100 + 385 + 15 + 20 = 520 mm. The prior 450 mm plan remains in a private local backup. Plinths are visible catalog items, contribute to purchasing and support checks, and require no additional plinth connectors according to the manufacturer. Vertically offset side contacts remain flagged when unknown. The [federal accessible-building guide](https://www.bmwsb.bund.de/SharedDocs/downloads/DE/veroeffentlichungen/bauen/leitfaden-barrierefreies-bauen.pdf?__blob=publicationFile&v=2#page=137) gives 450–470 mm as a seat-height planning range. This does not verify the furniture's load capacity.

## Coordinated measurement editor

Open **Aufmaß · 4 Ansichten** for a 2×2 technical preview and one measurement table on the right. Add room, wall, gable-roof, rectangular-window, gable-window or bay-window templates. Each feature has its own local coordinate system; these are component measurement previews, not automatic placement of windows into room walls. Template values are examples to replace with site measurements.

Width/height/depth, wall or roof thickness, gable rise, ridge offset, reveal depth and bay footprint angles are shown only where applicable. IDs are consistent across projections and table rows. Selecting a field highlights its dimension in every relevant drawing; selecting a dimension focuses its field. Geometry updates and refits after a valid field change. Invalid combinations retain the last valid geometry and show an inline error.

`model.js` owns integer measurements, validation and shared architectural prisms. `panels.js` adapts those prisms to the existing renderer. `measurement-editor.js` projects their vertices to SVG; the fourth view uses the same demand-driven Three.js renderer, with camera-projected SVG dimension lines that track orbit changes. Without WebGL, an isometric SVG fallback and all measurement editing remain available. Window frame-band styling is schematic, not a separately measured product profile.

Feature edits participate in project undo/redo and autosave. Project JSON stores optional `architecture: {version: 1, features: [...]}` alongside the existing furniture items and review acknowledgements. Old furniture arrays remain supported. Selecting **Leeren** removes furniture and measured features together. No architecture data is inferred from imported photos.

Photo calibration remains a separate later milestone. See the [fSpy reference investigation and implementation roadmap](docs/photo-calibration.md). The current photo background is not calibrated.

## Reusable rooms and furniture groups

Use **Raum & Möbel** in the header to save/load environments and furniture independently. **Raum speichern** creates one `.werkraum` archive containing the architecture and binary images. **Möbelgruppe speichern** creates a reusable JSON furniture group. **Möbelgruppe hinzuladen** accepts multiple files and preserves the room and existing groups. **Gesamtprojekt speichern** creates one `.werkprojekt` archive with the environment, images and all furniture groups. The regular project-save button also uses a complete archive when multiple groups or images need it.

Open **Raumplan** to select, copy, rename, rotate and move whole groups in a floor plan with a coordinated 3D preview. Edit the active furniture group through **Möbel bearbeiten**. Environment features also have local X/Y/Z placements and Y-axis rotations, so perpendicular walls can be assembled without changing their measurements. PNG/JPEG/WebP references can be attached to a wall; they are mapped planarly and embedded in the room archive. Background photographs are embedded too. Small metadata autosaves in the browser; images use IndexedDB. Keep archive backups.

The implementation deliberately stops before CAD/BIM authoring and GLB/IFC import. See [the file format, boundaries and next import milestone](docs/room-project-format.md). The measured editor and furniture configuration remain usable without WebGL.

## Repository structure

Application modules live under `src/`: `domain/` contains pure configuration and geometry rules, `rendering/` contains shared panels and Three.js adapters, `room/` contains optional environment and measurement tools, `persistence/` handles named files and archives, and `ui/` contains navigation and small controllers. Runtime catalog data and original rendering assets live under `src/data/` and `src/assets/`.

Tests live under `test/`, maintenance/build commands under `scripts/`, the static product site under `site/`, the isolated desktop launcher under `desktop/`, and documentation under `docs/`. Build output and private `local/` files are ignored. See [architecture](docs/architecture.md), [workflow design](docs/workflows.md), [user guide](docs/user-guide.md), and [release process](docs/releases.md).

The published product page and documentation are at https://net-attack.github.io/werkhaus-werkbox-konfigurator/ . The browser app is available at its `konfigurator/` path. Desktop downloads are provided through GitHub Releases. Development continues to use a localhost Vite server; there is no project backend.
