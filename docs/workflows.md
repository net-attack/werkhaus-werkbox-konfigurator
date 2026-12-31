# Workflow and navigation design

## Product priorities

The primary use case is configuring a shelf wall. Room modeling, survey work and decoration are optional extensions exposed through **Mehr**, not prerequisites. Opening the application always enters the ordinary furniture builder, even when a previous scene contains a room. Project data survives navigation; navigation is not a project edit.

The left side offers the current catalog. The right side configures the selected object. The central canvas is the dominant working area. Optional mode-specific controls replace irrelevant panels instead of accumulating more permanent toolbars.

## User stories and acceptance behavior

| User story | Entry | Main action | Exit / retained data |
| --- | --- | --- | --- |
| As a shopper, I want to try a shelf without describing a room. | Startup: builder, 2D | Add boxes, doors and inserts; inspect prices | Save named shelf; no room created automatically |
| As a designer, I want to inspect a shelf in 3D. | Builder → 3D | Orbit, open doors, export image | 2D restores the same furniture |
| As a homeowner, I want to check a shelf against an environment. | Mehr → Raumplanung öffnen | Edit approximate architectural features | Return to builder without deleting the environment |
| As a planner, I want to reuse several furniture assemblies. | Mehr → Möbel im Raum platzieren | Append, select, translate, rotate, duplicate a group | Group items and BOM remain intact |
| As a visitor, I want to collect only the dimensions I need. | Mehr → Aufmaß vor Ort | Print sheet, record and enter actual measurements | Geometry updates; fit conflicts are flagged |
| As a visualizer, I want styling without changing the order list. | Mehr → Deko & Rendern | Place reusable decorative objects | Decorations remain separate from purchasing |
| As a user with limited screen space, I want the room preview to stay visible. | Any room view | Open Grundriss only for placement | Collapsing it releases the view; no-WebGL uses the floor-plan fallback |

## Navigation state machine

`navigation.js` defines legal view transitions as a pure function. The application derives the current navigation state from the active workspace flags, rather than storing a second geometry or navigation model. Geometry, furniture, selected group and undo history belong to project state.

| State | Visible task | Entry event |
| --- | --- | --- |
| builder / 2d | Shelf placement, catalog and configuration tree | Startup, RETURN_BUILDER |
| builder / 3d | Furniture preview and image export | BUILD_3D |
| builder / rear | Connector review | BUILD_REAR |
| room / space | Architectural environment editing | OPEN_ROOM |
| room / measure | Coordinated technical views | OPEN_TECHNICAL |
| room / survey | Shared measurements and printable sheets | OPEN_SURVEY |
| builder / space | Whole-group placement in the environment | PLACE_GROUPS |
| decoration / space | Render-only decoration editing | OPEN_DECORATION |

From every optional mode, `RETURN_BUILDER` returns to the normal builder. Explicit submenu events can move directly between optional tasks. Unknown events preserve the current state; invalid workflow/view combinations are rejected. The compact optional-mode navigation is hidden in the ordinary builder.

```text
START → builder/2d ↔ builder/3d
                 ↔ builder/rear
  Mehr → room/space ↔ room/measure ↔ room/survey
       → furniture/space
       → decoration/space
  any optional mode → RETURN_BUILDER → builder/2d
```

The room map uses the native disclosure state of **Grundriss**. It starts closed with WebGL and opens automatically for the 2D fallback. It overlays the large 3D preview instead of dividing its height. Switching selection does not refit the camera; explicit fit and geometry changes may do so.

## Project edit state machine

```text
stable project → proposed immutable edit → validation
    validation failure → stable project + visible error
    validation success → undo snapshot + committed project → redraw / local autosave
    undo / redo → prior / next complete snapshot → redraw
```

The same items, architectural geometry and placement transforms drive drawings, rendering and exports. Mode changes do not create alternate copies. Estimated values become measured only through an explicit actual-value edit. Independent verification checks warn on disagreement and never overwrite physical dimensions automatically.

## Deferred scope

A complete CAD modeler, IFC/glTF import, automatic camera recovery, integrated fSpy calibration and progressive path tracing are not prerequisites for shelf planning. They require separate design and validation. Photo visualization must not alter measured dimensions or obscure uncertainty.
