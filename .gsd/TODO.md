# TODO.md — Pending Items

> Quick capture of ideas, tasks, and issues.
>
> Use `/add-todo` to add items, `/check-todos` to view.

## Items

- [x] Evaluate or implement `state.glowSprites` caching (`drone-show.js:75`) to reduce two `ctx.arc()` calls per drone per frame (`drone-show.js:1823-1832`) `medium` — 2026-12-02 ✓ 2026-12-02
- [x] Add explicit CORS error handling/messaging for `?photo=<url>` when remote server omits CORS headers (`drone-show.js:560`, `1995`, `2059-2064`) `medium` — 2026-12-02 ✓ 2026-12-02
- [x] Replace non-deterministic `Math.random()` inside `sketchCandidates.sort()` comparator (`drone-show.js:1159`) with precomputed jitter key `low` — 2026-12-02 ✓ 2026-12-02
- [x] Review `bgMask` `p ± 3` offset in outer-contour check (`drone-show.js:1137`) — confirmed intentional 3px band `low` — 2026-12-02 ✓ 2026-12-02
- [ ] Physical Safari/iOS & real-device mobile verification (`toBlob` download, `StereoPannerNode`, real-device mobile FPS) `medium` — 2026-12-02
- [ ] Verify `prefers-reduced-motion: reduce` runtime behavior across all 4 engines (implemented in CSS/JS, unverified in browser emulation) `medium` — 2026-12-02
- [x] Fix `#debugStrip` (`?debug=1` only) mobile overflow/overlap with `#btnExit` on `390px` viewports `low` — 2026-12-02 ✓ 2026-12-02

---

*Last updated: 2026-12-02*
