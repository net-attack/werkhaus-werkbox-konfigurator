# Repository architecture

The planner uses vanilla JavaScript modules and Vite. Existing parametric furniture items remain the source of truth; introducing optional rooms and desktop distribution does not replace the shelf editor.

```text
src/
  main.js                 Application composition and immutable project edits
  domain/                 Pure furniture, room geometry and purchasing rules
  rendering/              Shared schematic panels, materials, Three.js rendering
  room/                   Optional workspace, coordinated SVG views, survey and PDF
  persistence/            Project JSON, room/scene archives and image cache
  ui/                     Navigation, configuration tree and decoration editor
  data/                   Runtime catalog, offer snapshots and storage evidence
  assets/                 Licensed local rendering assets and provenance
  styles/                 German application interface styles
scripts/                  Build, catalog audit and explicit price-refresh commands
test/                     Node test suites, importing production modules
site/                     German static product page and shared documentation styles
desktop/                  Sandboxed Electron launcher, without business logic
docs/                     English guides, decisions, catalog evidence and workflows
.github/workflows/        CI, GitHub Pages and cross-platform desktop release
```

## Dependency boundaries

`src/main.js` composes controllers, owns immutable project transactions and drives undo, redo, selection and local autosave. Controllers request edits; they do not maintain a second project model.

`domain/model.js` retains pure geometry, validation and purchasing rules. `domain/storage.js`, `joinery.js`, `prices.js` and `decorations.js` contain specific domain calculations. These modules must not depend on DOM controls or a renderer.

`rendering/panels.js` describes the same physical panels used by SVG and Three.js. `rendering/preview.js` owns demand-driven GPU rendering and camera behavior. Material and geometry helpers reuse/dispose GPU resources. The 2D editor and technical SVG views do not require WebGL.

`room/` provides incremental optional room and field-survey tools. All drawing views derive from the shared parametric geometry, including attachments and placements. The PDF writer produces local vector output from that geometry and SVG; no backend service is involved.

`persistence/` validates imported content and stores photos as binary archive entries. Generated archives are user data, not source assets. Multiple groups preserve their own item arrays, placements and decorations; purchasing aggregates them without inventing connectors between independent groups.

The static site and desktop launcher consume build outputs. Neither contains a parallel implementation of configuration logic. The desktop staging script uses an explicit allowlist, so private projects and source-directory node_modules cannot enter the package.

## Naming and scope

Folders reflect responsibilities; avoid generic `utils/`, `functions/` or `libs/` dumping grounds. Keep related functions together and extract a module when it has a clear responsibility and stable boundary. This reorganization deliberately preserves existing algorithms and saved formats. Splitting the larger application transaction coordinator or architectural model further should be a separate behavior-preserving change with focused tests.

## Verification

Run `npm test`, `npm run test:browser` (after `npx playwright install chromium`), `npm run build`, `npm run build:offline` and `npm run build:site`. Browser checks cover placement, undo, import, CSV and both cameras; also verify the optional room modes and the no-WebGL fallback. Check desktop packages from their native CI runners. See workflows.md for navigation states and releases.md for packaging.
