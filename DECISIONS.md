# Decisions log

One line per judgment call: decision — why.

- Pinned `three`/`@types/three` to 0.187 — `postprocessing` 6.39 requires `three <0.188`; React 19.3 satisfies R3F 9 (`<19.4`).
- Removed `r3f-perf`, use drei `<Stats>` behind `?debug` — r3f-perf crashes Turbopack (Next 16.4) with an invalid-UTF-8 source-map panic and has React 18-only peers.
- Dropped scaffold's `cacheComponents`/`partialPrefetching` — single static page, `output: 'export'`; no benefit.
- Camera rail uses `getPoint(t)` not `getPointAt(t)` — waypoint i lands exactly at t=i/(N−1) on both curves, so position and look-at stay in lockstep at named waypoints.
- Waypoints are anchored to `(section, local progress)` instead of a global 0–1 — pinned sections have different lengths; holds are expressed by repeating a waypoint.
- Section progress starts when a section's top reaches mid-viewport — the camera starts moving as the content arrives, not after it fills the screen.
- Pinning uses CSS `position: sticky` rather than ScrollTrigger pins — no pin-spacer offsets for the rail driver to account for; works with Lenis.
- Per-frame values live in a mutable `frame` object; zustand holds only rare UI state — zero React renders on scroll. Scroll-driven time of day writes to the store only in 0.04 steps.
- Scene-driven page text colour flips with hysteresis at dusk (night > 0.6 on / < 0.4 off) — avoids flicker; scrims guarantee contrast over bright sky.
- Terrain is a pure function `terrainHeight(x,z)` — geometry, tree scatter and building placement agree without raycasts.
- Season tints foliage on the GPU (per-vertex `aGrass` weight + uniform) — no vertex re-upload during season transitions.
- GLSL lives in TS template strings — no webpack/turbopack loader config.
- `react-hooks/immutability` disabled for `src/components/three/**` — R3F mutates three.js objects in `useFrame` by design.
- JSON-LD `Resort` omits reviews/ratings — the reviews are fictional (Google structured-data policy).
- maath `easing.damp` adds a `__damp` key to the damped object — iterate a fixed `SEASON_KEYS` list, never `Object.keys`.
