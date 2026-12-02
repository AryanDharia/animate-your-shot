---
phase: 3
plan: 1
wave: 1
---

# Phase 3 Plan: Rendering Performance Optimization

## Objective
Eliminate per-frame `ctx.beginPath()` / `ctx.arc()` / `ctx.fill()` and `rgba(...)` string-allocation overhead in the 3,200-drone render loop by implementing quantized offscreen sprite caching via `state.glowSprites`, while preserving visual parity and adaptive `perfTier`.

## Tasks
1. **Baseline CPU Render Benchmark:** Measure per-frame JS/Canvas-call overhead for 3,200 drones before optimization.
2. **Implement `getDroneSprite(r, g, b)` Cache (`drone-show.js`):**
   - Pre-render soft outer halo (`alpha 0.12`, `radius * 1.48`) + crisp LED core (`alpha 1.0`, `radius`) onto an offscreen `24x24` canvas keyed by 6-bit quantized RGB (`r & 0xFC`).
   - Bound cache size (max `1024` entries) and clear `state.glowSprites` in `buildShowDrones()` on new show generation.
   - Replace per-drone `rgba()` + two `beginPath`/`arc`/`fill` calls with `targetCtx.globalAlpha = alpha; targetCtx.drawImage(...)`.
3. **After Benchmark & Browser Verification:** Re-run the CPU benchmark and verify live browser rendering, PNG export (`#btnSave`), and mobile `?debug=1` layout in a fresh browser context.
4. **Update GSD Docs & Commit:** Write `3-SUMMARY.md`, `3-VERIFICATION.md`, update `TODO.md`, `ROADMAP.md`, `STATE.md`, `JOURNAL.md`, and commit Phase 3.
