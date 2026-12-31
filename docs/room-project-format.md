# Rooms, furniture groups and composed scenes

The planner maintains three distinct concepts:

- A room/environment contains parametric architectural features, their rigid placements and local reference images.
- A furniture group contains editable catalog items in local millimeter coordinates. Its product IDs, variants, inserts and doors remain authoritative. Saving a group normalizes its horizontal origin but preserves internal layout and height.
- A composed scene places multiple independent furniture groups in one environment. Groups have stable IDs, human-readable names and rigid X/Y/Z translations plus a Y-axis rotation in integer degrees. Copying or moving a group does not change item dimensions. Purchasing totals and CSV aggregate all furniture groups, while connection reviews refer to the active group and are stored independently by group. No connectors are inferred between independent groups.

## Files

**Furniture:** readable `.json`, `format: "werkbox-furniture"`, version 1, name and items. Legacy furniture arrays and the previous project JSON remain readable. Loading through **Möbelgruppe hinzuladen** appends groups; loading a complete project replaces the scene.

**Environment:** `.werkraum`, a standard ZIP container with `manifest.json` and binary `assets/<id>` entries. Manifest format is `werkhaus-room`, version 1. Its room record contains name, architectural features and an optional background image ID. Features may reference a planar wall image ID. Furniture groups are excluded, so the environment can be reused independently.

**Complete scene:** `.werkprojekt`, the same container with manifest format `werkhaus-scene`, version 1. It adds furniture groups, the selected group ID and warning acknowledgements. All referenced images are embedded once per asset ID. The archive is a portable local file, not a database URL or a collection of absolute paths. JSON metadata and binary images stay separate inside one file; there is no base64 expansion.

Archive limits are 64 MB total, 24 MB per image, 2 MB manifest and at most 100 image records. Supported images are PNG, JPEG and WebP. Interactive image imports also reject images above 16 megapixels. Loading checks internal entry paths, sizes, versions, referenced assets and group/measurement validity. Assets use generated IDs; original filenames are display metadata only.

## Browser persistence and geometry

Small scene metadata uses localStorage. Binary image blobs use IndexedDB. Portable archive files are the backup and can be reopened in a fresh browser without the original image files. If browser image storage is unavailable, the current session can still save a complete archive. No shop request, credentials or cloud service is needed. Private saved plans and images remain in Git-ignored `local/` or another user-selected download folder.

The furniture editor edits the selected group's items. The room view projects the same group bounds to SVG and renders the same panels inside rigid Three.js groups. Architecture uses the same validated prisms as the coordinated measurement views. Local component measurements are separate from component placement, and both are saved. The left-return wall can be placed with a 90-degree rotation and translated to its end position; no alternate geometry representation is maintained for the floor plan.

Dragging snaps to axis-aligned wall endpoints, room boundary axes and other group bounding edges. Alt bypasses snapping. This is placement assistance, not mesh collision detection or proof of clearances. Arbitrary-angle group rotations are stored, but snapping uses their axis-aligned bounds. Planar wall photographs are visual references stretched to measured wall width/height, not recovered camera calibration. The technical measurement views retain their neutral, untextured representation.

## Scope and exchange formats

Keep this a furniture configuration and placement tool, not a replacement CAD/BIM authoring system. The first implemented milestone is room/group persistence and placement. Beams, columns and complicated building shells should eventually arrive as reference geometry rather than requiring a full modeling tool here.

[Khronos glTF/GLB](https://www.khronos.org/gltf/) is the preferred next browser-reference import: GLB can carry meshes, materials and textures in a single binary file and has an existing Three.js loader. The future adapter must preserve the measured room model separately, make meter-to-millimeter units explicit, validate embedded resources and avoid external network dependencies.

[buildingSMART IFC](https://technical.buildingsmart.org/standards/ifc/) is appropriate for architectural/BIM exchange and richer semantics, but requires a separate parser and deliberate unit/placement handling. Prefer an architect's GLB export or a conversion adapter before adding IFC parsing to the core application. GLB/IFC import is not implemented in this milestone. Camera calibration remains the separate [fSpy roadmap](photo-calibration.md).
