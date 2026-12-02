# TODO.md — Pending Items

> Quick capture of ideas, tasks, and issues.
>
> Use `/add-todo` to add items, `/check-todos` to view.

## Items

- [ ] Evaluate or implement `state.glowSprites` caching (`drone-show.js:75`) to reduce two `ctx.arc()` calls per drone per frame (`drone-show.js:1823-1832`) `medium` — 2026-12-02
- [ ] Add explicit CORS error handling/messaging for `?photo=<url>` when remote server omits CORS headers (`drone-show.js:560`, `1995`, `2059-2064`) `medium` — 2026-12-02
- [ ] Replace non-deterministic `Math.random()` inside `sketchCandidates.sort()` comparator (`drone-show.js:1159`) with precomputed jitter key `low` — 2026-12-02
- [ ] Review `bgMask` `p ± 3` offset in outer-contour check (`drone-show.js:1137`) `low` — 2026-12-02
- [ ] Create browser verification checklist (Safari/iOS `toBlob` download, `StereoPannerNode`, mobile FPS) `medium` — 2026-12-02

---

*Last updated: 2026-12-02*
