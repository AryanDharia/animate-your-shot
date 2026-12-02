# Phase 4 Proposal: Future Creative Enhancements (Not Implemented)

> **Status**: Proposal Only (Scope TBD — awaiting user selection)
> **Constraint**: Preserves zero-dependency vanilla HTML5/CSS3/ES2020+ client-side architecture.

## Proposed Enhancements

| Priority | Feature | Description | Estimated Complexity |
|---|---|---|---|
| **P1 (High)** | **Interactive Show Timeline & Pause/Scrub** | Add a minimal play/pause toggle and phase scrubber (`Launch`, `Globe`, `Formation`, `Hold`, `Disassemble`) in `#controlBar` so users can pause on the portrait or jump to any phase. | **Low–Medium** (1–2h) |
| **P1 (High)** | **Image Mode Override Selector** | Auto-detection (`sketch`, `logo`, `human`, `object`) is great, but adding an optional compact mode selector pill (`Auto / Portrait / Sketch / Logo`) lets users override edge cases when a photo is misclassified. | **Low** (1h) |
| **P2 (Medium)** | **Color Palette / Sky Theme Presets** | Offer 3–4 curated night-sky & globe themes (e.g., *Classic Midnight*, *Aurora Borealis*, *Golden Dusk*, *Cyber Neon*) via CSS/canvas palette presets without altering the core choreography. | **Medium** (2–3h) |
| **P2 (Medium)** | **Custom Multi-Line / Font-Size Caption** | Allow an optional second subtitle line (e.g., event date or occasion) below the visitor name using the existing `STROKE_FONT` vector renderer. | **Low–Medium** (1–2h) |
| **P3 (Low)** | **WebM / MP4 Video Loop Export** | Use `canvas.captureStream()` + `MediaRecorder` to export a 27.5-second shareable `.webm` video clip alongside the existing PNG snapshot. | **Medium–High** (3–4h, browser codec checks needed) |
| **P3 (Low)** | **Automated Headless Browser Test Suite** | Add an optional dev-only Playwright/Node test script (outside production runtime) to verify all 4 image modes, FPS, and mobile layouts automatically. | **Medium** (2–3h) |
