# Contributor guide

Keep this a localhost-only Vite application. Use English for source and documentation, German for interface text. Keep the 2D editor usable without WebGL.

- Store integer millimeters and cents. Keep product IDs and variant order stable for saved plans. Record evidence for new dimensions, links, compatibility and connector counts. Leave unknown fields null.
- Keep immutable project edits in main.js, pure geometry and purchasing rules in model.js, panel descriptions in panels.js and demand-driven rendering in preview.js. Derive both views and exports from the same items.
- Run npm test, npm run build and node offline.js. Check placement, undo, import, CSV and both cameras in a browser. The standalone preview combines modules without a bundler. Avoid top-level name collisions.
- Keep requests to the shop opt-in. Never include credentials or automate checkout. Keep manufacturer artwork and PDFs outside the repository.
