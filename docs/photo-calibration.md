# Local photo matching roadmap

Photo matching is an optional later milestone. The current room photograph is an uncalibrated visual reference. It must not change architectural measurements, furniture dimensions or purchasing rules. The measurement editor is independent of photo access and WebGL availability.

## Reference investigation

[fSpy](https://fspy.io/) is a local still-image camera-matching application. Its documented transfer process requires image dimensions, background image, camera field of view, position, orientation and principal point. Three.js renders the supplied camera; it does not recover these parameters or reconstruct a measured room from a single photograph.

The [official fSpy file-format specification](https://github.com/perarnia/fSpy/blob/develop/project_file_format.md) describes a binary `.fspy` container: ASCII `fspy`, little-endian uint32 version 1, JSON-state byte count, image byte count, JSON state, then optional image bytes. `cameraParameters` may be null when calibration is invalid. The container is not a plain JSON file. A future adapter must reject invalid parameters and bound file/image sizes before parsing or decoding. No fSpy code or assets are copied into this repository.

## First implementation milestone: import calibrated parameters

1. Define a versioned camera-only record, separate from `architecture.features`. Include image pixel width/height, vertical FOV with explicit units, principal point with explicit pixel or normalized convention, camera-to-world transform, explicit world-axis convention and an explicit millimeter scale/reference length.
2. Implement a small local fSpy adapter against actual versioned fixtures. Inspect the upstream camera parameter definitions and matrix conventions before claiming import compatibility. Validate finite values, invertibility, rotation and the known calibration reference. Camera data must never overwrite measured room coordinates.
3. Set the existing Three.js `PerspectiveCamera`, converting FOV and axes deliberately. Apply the principal-point offset through the projection matrix or view offset. Use the existing furniture panels unchanged; verify their known millimeter dimensions against calibration fixtures.
4. Match the image's full pixel aspect ratio and crop. Letterbox the viewport if necessary; do not silently reuse the current decorative background's fill/crop behavior. Lock navigation while camera matching is active, with an explicit switch back to the normal orbit preview.
5. Keep images local, revoke object URLs, restore camera/background on exit and include only opted-in image data in exports. Provide a raster fallback and retain the independent SVG editor.

Acceptance requires reference-point reprojection tests, an asymmetric scene to detect mirrored axes, a non-centered principal-point fixture, scale checks and image/export aspect tests. No camera-parameter import is exposed until those checks exist.

## Later milestone: browser calibration wizard

Only after calibrated imports work, consider local vanishing-line controls, principal-point controls and a known-length reference. Show reprojection error and ambiguity; never label a photo-derived estimate as a measured room dimension. Keep manual measurement input as the authoritative geometry source. No external API or automatic reconstruction service is required.
