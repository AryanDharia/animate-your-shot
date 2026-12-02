---
phase: 1
plan: 1
wave: 1
---

# Phase 1 Plan: Baseline Verification & Risk Assessment

## Objective
Verify all existing Drone-shot features in a live browser, run static syntax and GSD validation checks, document the baseline, and confirm technical risks prior to Phase 2 changes.

## Tasks
1. **Static & GSD Validation:** Run `node --check drone-show.js` and GSD validators.
2. **Live Browser Baseline Test:** Serve the app locally (`127.0.0.1:8765`) and verify welcome screen, `test-logo.png` (`BG(logo)`), `test-sketch.png` (`BG(sketch)`), `?debug=1` 6-panel strip, `#btnSound`, `#btnName`/`#cancelNameBtn`, `#btnReplay`, `#btnSave` PNG export, `#btnExit`, and `390x844` mobile layout.
3. **Document Baseline & Risks:** Record results in `1-SUMMARY.md` and `1-VERIFICATION.md`, and update `.gsd/ROADMAP.md`, `.gsd/STATE.md`, and `.gsd/JOURNAL.md`.
