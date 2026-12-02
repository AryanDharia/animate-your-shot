# Phase 1 Verification

> **Verified**: 2026-12-02
> **Verdict**: PASS (with noted sandbox FPS limitation)

| Check | Command / Target | Result | Evidence |
|---|---|---|---|
| JS syntax check | `node --check drone-show.js` | PASS | Exit code `0` |
| Desktop load & console | `http://127.0.0.1:8765/?debug=1` (`1280x800`) | PASS | HTTP 200, `0` console/page errors |
| Logo upload & show launch | `test-logo.png`, `#generateBtn` | PASS | `#debugStrip` 6 panels (`BG(logo)`), show active |
| Sketch upload & show launch | `test-sketch.png`, `#generateBtn` | PASS | `#debugStrip` updated (`BG(sketch)`), `0` errors |
| Controls & PNG export | `#btnSound`, `#btnName`/`#cancelNameBtn`, `#btnReplay`, `#btnSave`, `#btnExit` | PASS | `gsd-baseline-drone-show.png` (`515,461` bytes) downloaded |
| Mobile layout | `390x844` viewport | PASS | Normal UI fits `390.4px` width, `0` errors (`?debug=1` strip overflows) |
| Live FPS via `page.evaluate` | `requestAnimationFrame` | NOT MEASURABLE | Blocked by `webview_browser` sandbox policy |
