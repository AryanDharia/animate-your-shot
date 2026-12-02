# SPEC.md — Project Specification (v2.0: Animate Your Shot)

> **Status**: `FINALIZED`
> **Project**: Animate Your Shot (evolved from Drone Show Portrait v1.0)
> **Tagline**: *One photo. Endless ways to animate.*
> **Last updated**: 2026-12-02

## Vision
**Animate Your Shot** (*"Your photo. Reimagined. Turn ordinary pictures into extraordinary visual experiences."*) is a zero-dependency, 100% client-side interactive photo-to-animation playground. Visitors upload one photograph once and explore multiple distinct animated visual engines—starting with **Drone Show** (flagship), **Living ASCII** (integrated from `animated-ASCII-portrait-main`), **Particle Universe**, and **Neon Pulse**—with live customization, seamless style switching without page reload, and PNG export.

## Goals
1. **Product Foundation & Branding:** Deliver a deep-midnight cinematic homepage with hero section, unified photo upload, visual style gallery (4 active + 6 upcoming styles), and clean engine lifecycle/registration architecture (`js/app.js`, `js/upload.js`, `js/style-manager.js`).
2. **Preserve Both Original Engines:**
   - Integrate **Drone Show** (`js/engines/drone-show.js`) preserving all formation, image classification, globe, fireworks, Web Audio, name formation, replay, and PNG export capabilities.
   - Integrate **Living ASCII** (`js/engines/ascii.js`) preserving character rendering, breathing, hair sway, eye blinking, cursor-following eyes, ripples, dark/paper themes, reveal, calibration, and PNG export.
3. **Build Two New Interactive Engines:**
   - **Particle Universe** (`js/engines/particles.js`): Interactive particle portrait with cursor attraction/repulsion, click-to-explode, smooth reassembly, color palettes, and density/size/movement/interaction controls.
   - **Neon Pulse** (`js/engines/neon.js`): Edge/contour-traced neon outline portrait with animated electric pulses, moving contour light, subtle glow, palettes, and glow/density/speed controls.
4. **Future-Ready Engine Registry:** Support clean registration of future styles (*Halftone Motion*, *Glitch Reality*, *Constellation*, *Hologram*, *Pixel Universe*, *Living Sketch*) without rewriting the shared app.
5. **Strict Resource Cleanup & Privacy:** Zero backend, zero external APIs, local-only processing, and deterministic cleanup of `requestAnimationFrame` loops, event listeners, audio nodes, and temporary canvases when switching styles.

## Constraints
- **Zero Dependencies:** Pure HTML5, CSS3, Vanilla ES2020+ JavaScript, Canvas 2D, Web Audio API. No framework, no bundler, no backend.
- **Original ASCII Repo Untouched:** `C:\Users\DELL\Documents\New project\animated-ASCII-portrait-main` must remain unmodified.
- **Accessibility & Performance:** `prefers-reduced-motion` support, adaptive `perfTier`, responsive desktop and mobile layouts.
