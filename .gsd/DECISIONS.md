# DECISIONS.md — Architecture Decision Records

> **Purpose**: Log significant technical decisions and their rationale.

## Decisions

## [DECISION-001] Zero-Dependency Client-Side Architecture (Baseline)

**Date**: 2026-12-02
**Status**: Accepted

### Context
`Drone-shot` is an existing, working creative web application built with `index.html`, `style.css`, and a single 2,308-line ES2020+ IIFE in `drone-show.js`.

### Decision
Preserve the zero-dependency, client-side vanilla HTML5/CSS3/JS architecture and `file://`/static-host compatibility as a core project constraint.

### Rationale
The application already delivers image processing, 3D drone choreography, procedural skyline, Web Audio synthesis, and PNG export with zero external runtime or build dependencies.

### Consequences
- No build step or package manager required to run or deploy.
- Any future modularization or performance optimization must remain browser-native unless explicitly approved.

### Alternatives Considered
- Migrating to a bundler/framework (rejected as unnecessary overhead for a self-contained canvas app).

---

## [DECISION-002] Adaptive `perfTier` & Spatial-Hash Drone Distribution (Baseline)

**Date**: 2026-12-02
**Status**: Accepted

### Context
Rendering thousands of glowing drones at 60fps alongside pixel-level image analysis can strain lower-end or mobile hardware.

### Decision
Classify devices via `perfTier` (`navigator.hardwareConcurrency <= 4` or `innerWidth < 600`) to scale image processing width (`360–400px` mobile vs `440–540px` desktop) and cap drone counts (`1,900–3,200`), using a spatial-hash grid for even placement.

### Rationale
Maintains visual fidelity on desktop while protecting frame rates on mobile devices.

### Consequences
- Slight reduction in drone density on mobile viewports.
- Future rendering optimizations (e.g., glow sprite caching) should respect `perfTier`.

---

*Last updated: 2026-12-02*
