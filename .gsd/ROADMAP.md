# ROADMAP.md

> **Current Milestone**: v2.0 — Animate Your Shot (Multi-Style Photo Animation Platform)
> **Previous Milestone**: v1.0 — Brownfield Baseline & Hardening (✅ Complete, commits `6c97410`..`c85845b`)
> **Last updated**: 2026-12-02

## v2.0 Phases

### Phase v2-1: Product Foundation
**Status**: ✅ Complete
**Objective**: Build the new Animate Your Shot homepage & branding, unified photo upload system (`js/upload.js`), style gallery & engine lifecycle registry (`js/style-manager.js`), shared stage/controls (`js/app.js`), and modular `index.html` + `style.css`.

### Phase v2-2: Drone Show Integration
**Status**: ✅ Complete
**Objective**: Integrate the preserved Drone Show engine into `js/engines/drone-show.js` with full lifecycle cleanup and customization controls (speed, density, palette, fireworks intensity, name visibility, sound).

### Phase v2-3: Living ASCII Integration
**Status**: ✅ Complete
**Objective**: Integrate the preserved Living ASCII engine into `js/engines/ascii.js` with shared upload image, customization controls (character size, density, dark/paper theme, animation intensity, character ramp), calibration, PNG export, and full lifecycle cleanup.

### Phase v2-4: Particle Universe
**Status**: ✅ Complete
**Objective**: Build `js/engines/particles.js` with subject particle sampling, gentle motion, cursor attraction/repulsion, click-to-explode, smooth reassembly, palettes, customization controls, PNG export, and cleanup.

### Phase v2-5: Neon Pulse
**Status**: ✅ Complete
**Objective**: Build `js/engines/neon.js` with edge/contour detection, glowing neon outlines, animated electric pulses, moving light along contours, palettes, customization controls, reveal animation, PNG export, and cleanup.

### Phase v2-6: Complete Product Verification
**Status**: ✅ Complete (with noted unverified checks)
**Objective**: Test all 4 engines across portraits, full-body photos, sketches, illustrations, and logos; verify style switching without reload, resource cleanup, PNG export, desktop & mobile layouts, and GSD/syntax validators. *(Note: `prefers-reduced-motion` runtime behavior and physical Safari/iOS device testing remain unverified and are tracked in `.gsd/TODO.md`.)*
