# User guide

The interface is German. This independent planner starts with a shelf, not a room setup wizard.

## Build a shelf

1. Choose a product in the left catalog, or load **Beispiel**.
2. Drag boxes in the 2D editor. Green accepts a placement; red indicates a conflict. Hold Alt to bypass snapping.
3. Select a box in the right configuration tree. Choose its finish, insert and compatible door independently. Drag supported inserts onto their host box.
4. Open **3D** to orbit, zoom and pan. Click a door to open it. Use the camera buttons and studio quality for inspection and image export.
5. Review connection warnings. Each warning links to its affected components; accepting a warning records your review, not a structural approval.
6. Export **CSV** from the shopping list when ready. Verify the manufacturer information before buying.

Undo and redo apply to project edits. Ctrl/Cmd+D duplicates a selected part. The 2D editor remains usable without WebGL.

## Save and load

**Projekt speichern** downloads a named file. Simple single-group shelves use JSON; scenes with room geometry, photos or several placed groups use `.werkprojekt`. Autosave is only a convenience in the current browser profile. Download a file as your backup.

Under **Dateioptionen**, save or load an environment separately as `.werkraum`, and save reusable furniture groups separately. Loading a room preserves furniture. Appending a furniture file creates another independently movable group. A complete project restores its saved scene.

Images are embedded as binary files in room/project archives, alongside a JSON manifest. You do not need to keep an external image folder beside the exported file. Browser storage and desktop storage are separate; use exported files to transfer projects.

## Optional room tools

Open **Mehr → Raumplanung öffnen** only when you need an environment. Add architectural features and edit their dimensions. Furniture placement, field measurement and decoration are separate optional modes. **Zur Regalplanung** returns to the ordinary shelf editor.

The large room preview is 3D. **Grundriss** is a collapsed floating panel; open it for top-down positioning and close it to recover the preview area. Without WebGL, the floor plan opens automatically. Camera collision avoidance can be enabled in the room toolbar; it depends on the modeled surfaces.

**Möbel im Raum platzieren** moves, rotates or duplicates whole furniture groups. Snapping assists placement; Alt bypasses snapping. Furniture groups retain their own items and purchasing logic.

## Measure a room

1. Open **Mehr → Aufmaß vor Ort** and create a room.
2. Add the required walls, slopes, windows, niches and service points. Enter rough dimensions before visiting.
3. Use the shared measurement table and technical drawings. Selecting a field highlights its dimension; selecting a dimension focuses its field. The start and end coordinates identify the measurement endpoints.
4. Select **Aufmaßblatt erstellen** to generate a local A4 PDF. Print it at normal size. The drawings are approximate and must not be measured from the paper.
5. Record actual dimensions on site, then enter them in the **Ist** fields with the same stable identifiers.
6. Review verification and furniture-fit warnings. Conflicting checks do not silently adjust the room or reposition your furniture.

Angles should follow measured rise/run where the template supports it. Derived fields reuse measurements rather than asking you to measure the same length twice. Complex rooms receive additional readable detail pages.

## Decoration and photos

**Mehr → Deko & Rendern** provides schematic books, plants, cushions, vases, bouquets, picture frames and a television. Decorations belong to a furniture group, can attach to a box and are excluded from the bill of materials.

Wall photos are visual references. A photo alone does not determine accurate room geometry or camera calibration. Enter measured geometry separately; current photo placement is not automatic photogrammetry. See the photo-calibration document for the planned calibration workflow.

## Privacy and offline use

There is no project backend or account. Your projects and imported photos remain on your device unless you share exported files. GitHub serves the website and receives normal page requests; explicit manufacturer links open the shop. The desktop application and generated standalone viewer work offline after download. The hosted website requires its initial files to load; it is not an installable offline PWA.
