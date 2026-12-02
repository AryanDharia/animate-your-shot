# ROADMAP.md

> **Current Phase**: Phase 4 — Future Creative Enhancements (Proposal Ready, Awaiting Scope Approval)
> **Milestone**: v1.0 — Brownfield Baseline & Hardening (Cleanup Verified)
> **Last updated**: 2026-12-02

## Must-Haves (from SPEC)
- [x] Map existing codebase architecture and technology stack (`.gsd/ARCHITECTURE.md`, `.gsd/STACK.md`)
- [x] Initialize GSD specification and planning state without altering existing website files
- [x] Verify baseline application behavior across image modes, audio, export, and responsive viewports
- [x] Mitigate high-priority technical risks without breaking existing functionality
- [x] Optimize Canvas2D drone rendering via quantized offscreen sprite caching (`state.glowSprites`)

## Phases

### Phase 1: Baseline Verification & Risk Assessment
**Status**: ✅ Complete
**Objective**: Establish a repeatable verification checklist for all existing features (upload, 4 image modes, 27.5s choreography, Web Audio, PNG snapshot, URL params, mobile layout) and confirm exact behavior of flagged technical risks.
**Requirements**: REQ-01, REQ-02, REQ-04

### Phase 2: Technical Debt & Robustness Fixes
**Status**: ✅ Complete
**Objective**: Safely address identified risks: graceful CORS error messaging for `?photo=`, deterministic `sketchCandidates` sorting, and `bgMask` contour check review.
**Requirements**: REQ-03

### Phase 3: Rendering Performance Optimization
**Status**: ✅ Complete
**Objective**: Evaluate and implement glow sprite caching (leveraging or cleaning up `state.glowSprites`) to reduce per-frame `ctx.arc()` overhead at 3,200 drones while maintaining visual parity.
**Requirements**: REQ-05

### Phase 4: Future Creative Enhancements (Scope TBD)
**Status**: 📋 Proposal Ready (`.gsd/phases/4/4-PROPOSAL.md`) — Not Started
**Objective**: Plan and build user-requested creative or UX enhancements on top of the verified, hardened baseline.
**Requirements**: TBD via `/discuss-phase 4`
