# Phase 1 Summary: Baseline Verification & Risk Assessment

> **Completed**: 2026-12-02
> **Status**: Complete

## What Was Verified
1. **JavaScript Syntax:** `node --check drone-show.js` exited with code `0` (`SYNTAX_OK: drone-show.js`).
2. **Live Browser Baseline (`http://127.0.0.1:8765/?debug=1`):**
   - **Desktop (`1280x800`):** HTTP 200, title `"Drone Show Portrait"`, `0` console/page errors.
   - **Logo Mode (`test-logo.png` + `"GSD BASELINE"`):** Processed and launched show; `#debugStrip` rendered 6 panels (`Original`, `BG(logo)`, `Gray`, `Edge`, `LineArt`, `Drones`).
   - **Controls:** `#btnSound` toggled `aria-pressed` (`"false"` → `"true"`) with `"Sound enabled"` toast; `#btnName` opened `#nameModal` and `#cancelNameBtn` closed it; `#btnReplay` restarted show cleanly; `#btnSave` exported `gsd-baseline-drone-show.png` (`515,461` bytes); `#btnExit` returned to `#welcomeScreen`.
   - **Sketch Mode (`test-sketch.png`):** Processed and launched show (`BG(sketch)`), `0` console/page errors.
   - **Mobile (`390x844`):** Normal UI (`#welcomeScreen`, `#controlBar`, `#btnExit`) fit cleanly with `0` console/page errors.

## Identified Risks & Observations
- **DOM IDs:** Actual button IDs are `#generateBtn` and `#cancelNameBtn` (documented for future tests).
- **Debug Strip on Mobile:** In `?debug=1` mode only, `#debugStrip` (`475.6px` wide) overflows `390px` viewports and overlaps `#btnExit`.
- **FPS Measurement Limitation:** `webview_browser` blocks `page.evaluate`, so live browser FPS could not be read from `requestAnimationFrame` in the sandboxed browser.
- **Confirmed Code Risks (for Phase 2 & 3):**
  1. Unused `state.glowSprites = new Map()` (`drone-show.js:75`) and two `ctx.arc()` calls per drone per frame (`drone-show.js:1823-1832`).
  2. Generic error handling when `?photo=<url>` lacks CORS headers (`drone-show.js:560`, `1995`, `2059-2064`).
  3. Non-deterministic `Math.random()` in `sketchCandidates.sort()` comparator (`drone-show.js:1159`).
  4. `bgMask` `p ± 3` contour step (`drone-show.js:1137`).
