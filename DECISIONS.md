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
- Scrims are solid tints, no `backdrop-filter` — a live blur over a full-screen WebGL canvas is a real per-frame cost on mid-range phones. (A blank hero seen while testing was a headless-Playwright first-capture artifact, not caused by blur.)
- Canvas fades in after its first 4 rendered frames (`FirstFrames` → `ready`) — no flash of an empty scene; Stage 3's loader builds on this.
- Rail waypoints can carry `fov` (default 42°) — wide establishing shots (hero 50°, seasons 58°) need it to fit lake + sky.
- Instanced forest moved from Stage 4 into Stage 2 — the hills read as bare without it.
- Mountains use smooth-stepped fbm, not ridged noise — ridged crests alias into needles on a ~5-unit terrain grid.
- Cloud sea dissolves once the camera is below it — "breaks through into clear air"; avoids an overcast ceiling over later sections.
- Shoreline wobble is a closed-form function mirrored in the water shader — terrain shore and shader shore-lap stay aligned.
- Loader progress is milestone-based (fonts, scene chunk, `compileAsync`, first frames) and tweened — honest but never jumpy; 10 s safety so nobody is trapped.
- Text reveals are JS-applied only (GSAP inline styles); nothing is hidden by CSS — no-JS and reduced-motion users get static, visible text.
- Split text keeps an sr-only copy and marks the animated copy `aria-hidden` — screen readers read whole sentences, not word fragments.
- Water ripples are directional sines at irrational angles — value-noise gradients showed a visible cell grid at distance.
- Estate built with a merge-by-material `Kit` — dozens of buildings cost ≈9 draw calls; layout lives in `data/estate.ts`.
- Hotspots are DOM buttons positioned by a per-frame projector writing styles directly — keyboard-accessible, no React renders, hidden (unfocusable) when faded.
- "Villas" hotspot sits on the hero Lake Villa — the stilt villas are the property's signature image.
- ContactShadows deferred — the scene is a sloped terrain, and ContactShadows only works on a flat plane; it will go under the villa deck with the interiors.
- Weather particles are computed entirely in vertex shaders (seed + time, wrapped around the camera) — no CPU updates, one draw call per layer.
- Rain and leaves are discarded inside the hero villa volume — the camera spends the Rooms section indoors.
- Portrait screens use `setViewOffset` (16% down) plus a modest FOV boost — the rail is authored for landscape; this keeps subjects above bottom-docked panels without a second set of waypoints.
- Mobile seasons sheet starts collapsed — the scene is the point of this section; the time slider is one tap away.
- All three room interiors live inside the hero Lake Villa (not three separate buildings) — keeps the single continuous camera flight; the window still shows the live scene. Deviation from the revised prompt's "real villa location" note.
- "Garden" window view looks through a new back picture window to the south grounds — the east window faced the neighbouring villa's roof.
- "Mountain" view steps up to the glass — from mid-room the window head hides everything above ~14°, and the peaks sit at 17–22°.
- Interior finishes get a faint self-coloured emissive fill — there is no GI or interior point light (a point light would cost every lit material in the scene).
- ContactShadows render once per settled room (`frames={1}` + key) — they re-render the scene from below, too costly every frame.
- Night limits enforced with our own `disabled` matchers, not the picker's `min`/`max` — those count days, the brief counts nights.
- Guest count is derived (`min(requested, capacity)`) rather than clamped in an effect — no cascading render, and the requested count returns when a larger room is picked.
- Planner room choice writes the shared store — picking a room here also changes the Rooms section interior.

## Stage 8
- Vignettes use a custom single-loop scissor renderer, not drei `<View>`: View takes over the render loop per view, re-measures every view each frame regardless of section, and toggles React state when going off-screen. Ours measures only while Experiences is near (anchor 5.25–7.3) and does no React work per frame.
- The main scene render moved to an explicit priority-1 `MainRender` so vignettes (priority 2) — and later post-processing — compose in the same frame.
- Card picture slots are transparent holes in the DOM (text panel carries the scrim); the canvas behind fills them. Corners are square because scissor rects are rectangular.
- Vignettes have fixed times of day (sunrise yoga, dusk boat, night bonfire) independent of the global atmosphere — they read as windows into other moments.
- Particles use a seeded PRNG (React purity lint + stable layouts across reloads).
- Tailwind v4 `scale-x-*` uses the CSS `scale` property, which composes with inline `transform`; the progress rule sets its initial `scaleX(0)` inline instead.
- Experiences heading gets a scrim panel; it was illegible over the forest.

## Stage 9
- Sky lanterns are a shader-only stream (no CPU per-lantern updates): release stagger ≈ lifetime so the sky stays evenly filled however long you linger; a single "wave" emptied the sky after ~40 s.
- Lanterns start on the balcony (finale local > 0.2), not on time of day, so the moment is tied to arriving at the end of the story.
- Balcony view tilted up toward the sky (look y 8 → 17, fov 50): the lanterns need somewhere to rise.
- "Best time to visit" strip became a control (buttons with aria-pressed) — the brief says it reflects the season control; letting it drive it too is cheap and makes the map section feel alive.
- Route highlight on hover is decorative only (the list carries all the facts), so it isn't keyboard-reachable.
- `?debug` now shows only stats + the console handle; rail markers need `?debug=rail` (or `free`).
- `html[data-reduced]` mirrors the reduced-motion flag (incl. `?reduced`) so CSS animations can honour it too.

## Stage 10
- Post-processing per tier: high = Bloom + ACES tone mapping + Vignette + SMAA; medium = Bloom + ACES + Vignette; low = plain render. The composer replaces `MainRender` at priority 1, so vignettes still draw on top at priority 2. `?nopost` forces the plain render for A/B.
- The scene renders into a half-float target (three skips tone mapping there), so bloom sees HDR highlights and ACES is applied once in the chain.
- Bloom follows `frame.night`: ~8% strength by day (full-strength bloom fogged the bright mist) rising to full at dusk/night with a lower threshold — windows, lanterns, the low sun glow.
- Bloom uses 5 MIP levels instead of 8: visually the same wide glow, 6 fewer passes; keeps the Experiences peak at 147 draw calls (budget 150) on high.
- DOF dropped: the rail changes focus distance constantly and a blurred background fought the text panels. Noise stays as the CSS grain layer (free on the GPU).
- No r3f-perf dependency (React 19 / R3F 9 compatibility uncertain); `?debug=perf` shows an own overlay (fps, peak draw calls incl. post + vignettes, triangles, tier, DPR).
- Reduced motion: section changes cross-fade. The finished frame is copied into a 2D canvas over the WebGL one (same task, so no `preserveDrawingBuffer`), the camera snaps underneath, the copy fades out over 0.7 s. Opacity only — no movement.
- Custom cursor (dot + lagging ring + click ripple, difference blend) only for `(hover: hover) and (pointer: fine)` without reduced motion; the ring opens over anything interactive.
- Nav wash is denser only at night (`html[data-night]`); a uniformly strong wash read as a solid bar by day.
- Contrast: day muted text 0.68 → 0.72 alpha so it holds 4.5:1 even over a black scene pixel behind the scrim (worst case computed for both palettes). Hero wash darkened (headline ≥ 3:1 over the brightest mist, measured from screenshots); the hero eyebrow sits on its own dark chip.
- No WebGL: a painted dawn/hill/lake gradient on `html` instead of flat mist.
- ScrollTrigger positions are refreshed (debounced) whenever body height changes; in the no-WebGL fallback the late lists shifted layout and reveals fired at stale offsets (Experiences heading stayed hidden).
- `/og.png` is a real 1200×630 render of the dusk balcony with lanterns (UI chrome hidden).
- A11y: automated axe run wasn't possible here (injecting the CDN script was blocked), so checks were scripted in-page: one h1, no heading skips, no duplicate ids, every control named, labelled navs, canvas aria-hidden, nothing focusable inside hidden regions. Lighthouse run left for Stage 11 on the static build.

## Stage 11

- **Lighthouse replaced by a scripted measurement.** The Lighthouse CLI is not installed and downloading it was not permitted in this session. Measured the static export instead in Chromium via CDP with Lighthouse-like mobile throttling (150 ms latency, 1.6 Mbps, 4× CPU): FCP = LCP 1.67 s (the hero headline), CLS 0, TBT ≈ 1.3 s. The blocking time is terrain, forest and scene generation plus shader compile, all while the intro loader is up; moving terrain generation to a worker is the next lever if a real Lighthouse score matters. Run `npx lighthouse` against a deployed URL before launch.
- **Remaining console warning** is `THREE.Clock` deprecation from inside @react-three/fiber; it clears when R3F moves to `THREE.Timer`. Our own `toNonIndexed()` calls are now guarded.
- **create-next-app leftovers** (`file/globe/next/vercel/window.svg`) removed; nothing referenced them.
- **README** documents run/build, URL flags, the scroll → anchor → rail pipeline, render priorities, tiers, fallbacks and the reskin path (`site.ts`, `rail.ts`, `estate.ts`).

## Mobile load pass

- **Loader gates on the opening shot only**; the rest streams in layers. Its safety timeout is 6 s (was 10 s) and a painted sky shows if the scene is still loading.
- **Shaders are precompiled with an HDR target bound** when post-processing is on: three bakes tone mapping/output colour space per render target, so compiling without it warmed the wrong programs.
- **Light count is kept stable or pre-warmed** (`warmLightVariants`): toggling a light recompiles every lit material.
- **Tier drops only lower instance counts**; scatter is seeded, so a lower tier is a prefix of a higher one. PerformanceMonitor starts after streaming, so load hitches don't demote the device.
- **Lake depth map** is bound after `UniformsUtils.merge()`, which clones textures; the clone missed late data and the lake drew as a dry bed.
- **audio.ts reads weather from `frame`**, not `atmosphere.ts`, which kept three.js in the initial bundle.
