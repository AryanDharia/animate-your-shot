# REQUIREMENTS.md

> **Last updated**: 2026-12-02

## Baseline & Evolution Requirements

| ID | Requirement | Source | Status |
|----|-------------|--------|--------|
| REQ-01 | Preserve all existing 4-mode image-processing (`sketch`, `logo`, `human`, `object`), spatial-hash drone placement, and vector stroke name rendering | SPEC goal 1 | Baseline Active |
| REQ-02 | Preserve 27.5-second 7-phase drone choreography, procedural 5-layer skyline, starfield, Web Audio fireworks synthesizer, PNG snapshot export, keyboard shortcuts, and URL parameters | SPEC goal 1 | Baseline Active |
| REQ-03 | Document and mitigate identified technical risks (unused `state.glowSprites`, `?photo=` CORS `SecurityError` handling, non-deterministic `sketchCandidates.sort()`, `bgMask` contour step check) | SPEC goal 2 | Pending |
| REQ-04 | Establish repeatable browser/manual verification checklist covering upload, drag-and-drop, audio mute persistence, PNG export, and mobile viewport responsiveness | SPEC goal 3 | Pending |
| REQ-05 | Optimize drone rendering (e.g., pre-rendered glow sprite caching or batched drawing) while preserving visual parity | SPEC goal 2, 3 | Pending |
