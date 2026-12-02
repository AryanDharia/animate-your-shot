---
phase: 2
plan: 1
wave: 1
---

# Phase 2 Plan: Technical Debt & Robustness Fixes

## Objective
Address Phase 2 technical debt and robustness items in `drone-show.js` while preserving all existing features, visual output, and zero-dependency architecture.

## Tasks
1. **Deterministic `sketchCandidates` sort (`drone-show.js:1158-1160`):** Precompute `sortKey` on each candidate before sorting so `Array.prototype.sort` obeys strict weak ordering.
2. **Explicit CORS error handling (`drone-show.js:2059-2064`):** Detect `SecurityError` from `getImageData` on tainted `?photo=` URLs and display an actionable error message.
3. **Snapshot export null-blob feedback (`drone-show.js:1946-1957`):** Show a toast error if `toBlob` returns `null` instead of failing silently.
4. **Debug strip mobile containment (`drone-show.js:1214`):** Constrain `#debugStrip` with `max-width:calc(100vw - 72px);overflow-x:auto;` so `?debug=1` does not overlap `#btnExit` on narrow viewports.
5. **Document `bgMask` `p ± 3` check (`drone-show.js:1135-1137`):** Confirmed intentional 3px-band outer contour check bounded by `px > 2 && px < procW - 3`; preserve as-is.
6. **Verify & Commit:** Run `node --check drone-show.js` and browser regression tests, update `.gsd/TODO.md`, `.gsd/ROADMAP.md`, `.gsd/STATE.md`, `.gsd/JOURNAL.md`, and commit Phase 2.
