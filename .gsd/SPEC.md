# SPEC.md — Project Specification

> **Status**: `FINALIZED`
> **Project Type**: Brownfield (existing working web application)
> **Last updated**: 2026-12-02

## Vision
**Drone Show Portrait** (`Drone-shot`) is a zero-dependency, 100% client-side creative web application that transforms any user-supplied image (human portrait, pencil sketch, logo, or object) and optional visitor name into an animated 27.5-second looping 3D drone light show rendered on a full-screen HTML5 2D `<canvas>` over a procedural night sky, multi-layer city skyline, and synchronized Web Audio fireworks.

## Goals
1. **Preserve Existing Functionality:** Maintain 100% compatibility with all current user-facing features—4-mode image processing (`sketch`, `logo`, `human`, `object`), 27.5s 7-phase choreography, procedural skyline, Web Audio fireworks synthesizer, PNG snapshot export, keyboard shortcuts, and URL query parameters (`?photo=`, `?name=`, `?debug=1`).
2. **Mitigate Known Technical Risks:** Address identified technical debt (unused `state.glowSprites`, CORS error handling on `?photo=`, non-deterministic `sketchCandidates.sort()`, and `bgMask` step nuances) safely without regressions.
3. **Establish Structured Evolution:** Provide a clean GSD planning and verification baseline so future performance improvements, cross-browser hardening, and new creative features can be planned and verified incrementally.

## Non-Goals (Out of Scope)
- Introducing a backend server, database, or external API dependencies.
- Rewriting the application into a heavy frontend framework or adding a mandatory build/bundler pipeline unless explicitly approved later.
- Breaking direct `file://` or static file hosting compatibility.

## Users
- **Creators & Visitors:** Users who upload or drag-and-drop a photo, sketch, or logo, optionally enter a name (up to 24 characters), watch the animated drone light show, toggle sound, and export a PNG snapshot.
- **Maintainers / Developers:** Contributors using GSD workflows (`/map`, `/plan`, `/execute`, `/verify`) to safely inspect, optimize, and extend the codebase.

## Constraints
- **Zero Dependencies:** Pure HTML5 ([index.html](file:///c:/Users/DELL/Documents/New%20project/Drone-shot/index.html)), CSS3 ([style.css](file:///c:/Users/DELL/Documents/New%20project/Drone-shot/style.css)), and vanilla ES2020+ JavaScript ([drone-show.js](file:///c:/Users/DELL/Documents/New%20project/Drone-shot/drone-show.js)).
- **Client-Side Only:** All image analysis, 3D projection, animation, audio synthesis, and PNG export execute locally in the browser.
- **Performance Budget:** Smooth 60fps animation with up to `1,900–3,200` drones across desktop and mobile (`perfTier`) viewports.
- **Brownfield Preservation:** Existing UI, controls, and visual choreography must remain intact unless a phase explicitly plans a change.

## Success Criteria
- [ ] Existing website (`index.html`, `style.css`, `drone-show.js`) continues to load and run with all current features intact.
- [ ] Known technical risks in `.gsd/ARCHITECTURE.md` are tracked, prioritized, and verified when addressed.
- [ ] Future changes follow `/plan` → `/execute` → `/verify` with empirical verification before completion.
