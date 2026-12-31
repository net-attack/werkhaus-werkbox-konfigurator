# Contributor guide

Keep local Vite development bound to localhost. Public distribution uses the static Pages build and the sandboxed desktop wrapper; do not introduce a project backend. Use English for source and documentation, German for interface text. Keep the 2D editor usable without WebGL.

- Store integer millimeters and cents. Keep product IDs and variant order stable for saved plans. Record evidence for new dimensions, links, compatibility and connector counts. Leave unknown fields null.
- Keep immutable project edits in src/main.js, pure geometry and purchasing rules in src/domain/model.js, panel descriptions in src/rendering/panels.js and demand-driven rendering in src/rendering/preview.js. Derive both views and exports from the same items.
- Run npm test, npm run build and npm run build:offline. Check placement, undo, import, CSV and both cameras in a browser. The standalone build bundles the same modules into one generated HTML file. Avoid top-level name collisions.
- Keep requests to the shop opt-in. Never include credentials or automate checkout. Keep manufacturer artwork and PDFs outside the repository.

- Keep application modules under `src/`, tests under `test/`, commands under `scripts/`, and English documentation under `docs/`. See `docs/architecture.md` for module boundaries.
