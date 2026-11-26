# KINARA — Build Plan in Stages

Each stage ends with: `pnpm lint` + `pnpm typecheck` clean → dev server → screenshots at 360 px and 1440 px → commit.
Status: ☐ todo · ◐ in progress · ☑ done

---

## Stage 0 — Scaffold & tooling ☑
- Next.js 16.4 (App Router, TS strict, Tailwind v4, ESLint) scaffolded with pnpm.
- Deps installed; `three` + `@types/three` pinned to 0.187 (postprocessing peer `<0.188`). React 19.3 satisfies R3F 9 (`<19.4`).
- Prettier + tailwind plugin, `typecheck` / `format` scripts, `output: 'export'`.
- **Done when:** `pnpm dev` serves, `pnpm build` produces `out/`. ✔ verified in Stage 2 (static export, 239 KB gzip initial JS).

## Stage 1 — Foundation (Must) ☑
- `src/data/site.ts` (all copy, rooms, contact, dishes, experiences, reviews, hotspots, seasons).
- `src/data/rail.ts` — named waypoints, per-section segments, centripetal splines.
- `src/store/useExperience.ts` — zustand vanilla store: progress, rawProgress, season, timeOfDay, timeOverride, room, view, tier, reducedMotion, webgl status, activeSection.
- Fonts (Marcellus, Hanken Grotesk), palette tokens, grain, base typography in `globals.css`.
- `SmoothScrollProvider` (Lenis + GSAP ticker + ScrollTrigger), reduced-motion aware.
- `SceneRoot` client component → `next/dynamic({ssr:false})` `Experience` canvas, error boundary, WebGL detection, context-loss → fallback.
- `CameraRig`: damped progress → `getPointAt` on both curves; look-ahead guard; `?debug` draws splines + waypoints.
- Quality tier detection (heuristics + frame probe) → store.
- Section shells for all 11 sections with real HTML copy, each registering its rail segment.
- Metadata, OG image, JSON-LD `Resort`.
- **Done when:** scrolling the page moves a camera through a placeholder world along the debug spline; fallback renders when WebGL disabled; no re-renders on scroll.

## Stage 2 — World (Must) ☑
- Terrain: layered fbm hills, smooth far range that breaks the cloud sea, side ranges, irregular shoreline (wobble mirrored in the water shader), estate shelf with a thin beach, per-vertex grass tone, GPU season tint.
- Lake shader: depth tint, fresnel, sky reflection, sun glint, rain rings, boat-ring uniforms, lantern light pooling at dusk, `fwidth` band filtering (no moiré), flat low-tier variant.
- Sky dome + stars, cloud sea with a clear window over the lake that dissolves after the breakthrough, cloud/mist billboards, water-hugging mist planes, layered distant silhouettes.
- Instanced forest (pines + broadleaf, wind sway, seasonal tint) — moved here from Stage 4.
- Atmosphere: season × time palette, altitude-aware fog, page text colour flip with hysteresis.
- Rail retuned with `pnpm rail:check` (terrain clearance + spin detection); per-waypoint `fov`; rooms swoop now enters through the villa's back (no look-target flip).
- Canvas fades in after first frames; three.js moved out of the initial bundle.
- Verified by screenshot: hero, breakthrough, Edge of Calm, estate, seasons at summer day/dusk/night, monsoon day, winter dawn; 360 px low tier. 15 draw calls, ~165k tris (high).
- **Carried forward:** estate buildings (Stage 4), hero text reveal + loader UI (Stage 3), calm panel too large on mobile (Stage 3).

## Stage 3 — Hero, loader, Edge of Calm (Must) ☑
- Water-level loader: hairline fill + rising water, real milestones (fonts → scene chunk → `compileAsync` → 4 rendered frames), 10 s safety, scroll locked until exit; flood-and-dissolve exit. Measured: ready ≈0.8 s, settled hero ≈5.3 s (warm cache, dev).
- `lib/split.ts`: explicit `[data-line]` lines or measured lines/words; sr-only copy + `aria-hidden` visual copy; re-split on width change.
- `Reveals`: hero intro after loader (lines 115%→0, eyebrow/CTA fades), on-enter line/fade reveals, Edge of Calm word-by-word scrub, hero copy drifts away during the cloud descent.
- Polish: hero wash extends past the viewport, nav wash, stronger scrims, water ripples are sine-only (no noise grid), calm panel docks at the bottom on mobile.
- Verified: loader at 9%, intro timeline sampled, mid-descent, calm word scrub (desktop + 360 px), reduced motion (no split, rail snaps), static export contains the copy.
- **Carried forward:** reduced-motion cross-fades between static camera views (Stage 10).

## Stage 4 — Estate (Must) ☑
- `data/estate.ts` layout (reskinnable); `Kit` merges every part into one mesh per material (≈9 draw calls for all buildings).
- Hero Lake Villa on stilts (interior volume reserved for Stage 6), 2 lake villas, 4 garden cottages, 2 Cloud Suite lofts = 9 villas; spa + restaurant pavilions; infinity pool with catch step + water shader; jetty with lantern posts; yoga deck; stepping-stone paths; festoon lanterns; sparse estate trees clear of footprints.
- Boat drifts on a loop and writes ring ripples into the lake shader.
- Windows, glass, lanterns and pool lights follow `atmo.glow` (dusk/night).
- Hotspots: HTML buttons positioned per frame by `HotspotProjector` (no React renders), fade with the tour window + frame edges, hidden ⇒ unfocusable; caption card with drawn line; Escape/✕ to close; list fallback without WebGL. Skip tour scrolls smoothly.
- Verified: estate aerial (day + dusk), hotspot opacities at 3 tour points, card open with focus + aria-expanded, rooms approach and inside view through the villa glass. Draw calls 60 (budget 150), initial JS 242 KB gzip.
- **Deferred:** ContactShadows on decks (Stage 6 with interiors / Stage 10 tiers), bloom on glow (Stage 10).

## Stage 5 — Seasons & time of day (Must) ☑
- Controls: segmented season radiogroup + time slider (keyboard jumps between named times, `aria-valuetext`), "Follow scroll" reset; verified scroll-drives → user overrides → scroll ignored → reset resumes.
- Mobile bottom sheet: season control always visible; note + time slider expand from a handle (`aria-expanded`), collapsed content is `inert`.
- Weather (GPU-animated instanced layers, camera-wrapped, 1 draw call each, skipped at 0): monsoon rain (wind-slanted streaks; lake shader splashes), winter falling leaves (tumbling), fireflies on the lawns at dusk/night (additive), daylight dust motes. Counts scale with tier; all off under reduced motion; rain/leaves excluded from the villa interior volume.
- Portrait screens: projection centre shifted (`setViewOffset`) and FOV widened so subjects sit above bottom-docked panels.
- Fixed: stale value in slider key handler (two presses only moved one step).
- Verified: monsoon rain, winter leaves + dust, summer night fireflies + lantern pooling, mobile sheet collapsed/expanded + inert, override flow.

## Stage 6 — Rooms (Must) ☑
- Three interiors (`roomLayouts.ts`) built in the hero villa's local frame: bed + pillows + throw, bedside lamps, rug, desk + chair, pendant, balcony door, wall/ceiling lining; signature pieces — cottage window seat, villa soaking tub + daybed, suite fireplace + loft beams + daybed.
- Switching rooms: finishes blend palette colours; furniture sets squash into the floor / rise (scale-y about floor), outgoing faster than incoming. Faint emissive "bounce" fill + lamp glow that warms at dusk.
- Window views blend the camera only inside the room segment: Lake (diagonal across the bed to the glass), Garden (new back picture window onto the grounds), Mountain (stepped up to the glass, pitched to the peaks). Portrait gets its own lake framing.
- Hero villa gained an east window and a back picture window; glass tint lightened.
- ContactShadows on room floor + deck, `frames={1}`, re-rendered when a room settles; off on low tier; mounted only near the villa.
- Rooms panel is a mobile bottom sheet (room switch + name/price always visible; details, view, time expand; inert when collapsed).
- Verified: Lake / Garden / Mountain views, mid-morph frame, dusk interior with night panel, mobile collapsed sheet + portrait framing, live-region text.

## Stage 7 — Stay Planner (Must) ☑
- react-day-picker v10 range calendar (2 months ≥760 px, 1 on mobile), Monday start, past disabled; 1–14 nights enforced by dynamic `disabled` matchers (`excludeDisabled`), same-day range treated as check-in only; themed via `.rdp-root.kinara-calendar` vars (day + night).
- Guest stepper clamped to the room's capacity by derivation (requested count restored when capacity allows). Room radios synced with the Rooms section/store.
- Live summary: check-in/out, guests, rate × nights, 12% illustrative tax, total via `Intl.NumberFormat('en-IN')`; polite live regions.
- "Check availability (demo)": validation alert when incomplete; otherwise a front-end-only toast (role=status, auto-dismiss 7 s, ✕).
- Fixed: horizontal overflow on mobile (hero wash, hotspot layer).
- Verified in browser: past disabled, empty-submit alert, +15 nights disabled / +14 enabled, 4-night Lake Villa ₹56,000, cottage clamp to 2 guests, Cloud Suite ₹85,120 + toast text, themed calendar desktop + 360 px, no overflow.

## Stage 8 — Experiences (Should) ☑
- Pinned horizontal scroll, six `<View>` vignettes inside the main canvas; vertical stack on mobile.
- Done: custom scissor renderer (`vignettes/Vignettes.tsx`) instead of drei `<View>`; `MainRender` (priority 1) draws the world, vignettes (priority 2) draw into transparent card slots registered in `lib/vignettes.ts`. Runs only while the section is near; off-screen slots skipped; shaders pre-compiled after load.
- Scenes (`vignettes/scenes.tsx`): spa (cedar slats, basin steam, oil lamp), sunrise yoga (floating deck, breathing figure, rising sun + water streak), boat at dusk (bobbing canoe, bow lantern, ripple rings, shore lanterns), bonfire (flickering flames, GPU sparks, stars), cooking (kadhai steam, grinding pestle, spice bowls), lake walk (camera strolling a path past pines and a boathouse).
- Hover eases each vignette camera closer; reduced motion freezes each at a chosen still. Progress counter + rule on desktop; painted gradient fallbacks without WebGL.
- Measured: 139 draw calls/frame mid-track (incl. debug overlay), initial JS 265 KB gzip, no mobile overflow at 390px.

## Stage 9 — Dining, Getting Here, Voices/Visit, Finale (Must/Should) ☑
- Dining toggle; SVG map with animated route + season strip; reviews + contact; balcony finale with rising lanterns, magnetic button, footer.
- Done: dishes rise in dish-by-dish on menu change; map routes draw on (mask + pathLength) when scrolled into view, then dashes travel; hovering a route row highlights it; the "best time" strip is now buttons that set the season (3D world follows, synced with the Seasons control).
- Finale: `world/SkyLanterns.tsx` — 56/36/18 (tier) paper lanterns + additive halos, 2 draw calls, all motion in the vertex shader; released once the camera is on the balcony, a continuous stream (releases spread over the 30 s life), withdrawn on scroll-up, a frozen mid-flight still under reduced motion. Balcony view tilted up (look y 17, fov 50) so the lanterns have sky to rise into.
- Fixes: finale headline lost its word space ("untilthe") in the splitter → explicit `data-line` lines with a trailing space; rail debug markers moved behind `?debug=rail|free` (they sat on the camera path); footer legibility wash over the balcony deck.
- Known for Stage 10: nav wash is too light at night when review cards scroll under it.

## Stage 10 — Performance & polish ☑
- Tier table enforced; draw-call audit; visibility culling; DOF/bloom tuning; cursor; grain; r3f-perf toggle.
- Reduced-motion pass; a11y pass (axe/Lighthouse); contrast check per time-of-day.
- Done: `Effects.tsx` post chain per tier (high Bloom+ACES+Vignette+SMAA, medium Bloom+ACES+Vignette, low none), bloom strength driven by night; `?nopost` A/B. DOF dropped (see DECISIONS).
- Tiers already enforced per feature (DPR, trees, terrain segments, particles, flat water/no splashes, ContactShadows off on low, lantern counts); PerformanceMonitor downgrades. Culling: vignettes only near Experiences, interiors/shadows only near the villa, lanterns only on the balcony, weather layers skipped at 0.
- Draw calls (high, peak per frame incl. post + vignettes): estate 46, rooms 60, experiences 147, finale 50. Medium hero 44.
- `?debug=perf` overlay (fps, calls, tris, tier, DPR) instead of r3f-perf.
- Custom cursor (dot, ring, ripple) on fine pointers only, off under reduced motion.
- Reduced motion: section changes cross-fade via a canvas snapshot; verified mid-fade frame, frozen lanterns, vignette stills.
- No WebGL: painted gradient background; fixed reveals not firing (ScrollTrigger refresh on body resize); verified Estate list + Experiences fallbacks.
- Contrast: palettes computed worst-case (all ≥ 4.5:1 after muted tweak); hero measured from screenshots (headline ≥ 3:1, eyebrow on a chip). Night nav wash fixed.
- A11y scripted checks pass (landmarks, headings, names, ids, hidden focus). `/og.png` added (real render).
- Build: initial JS 266 KB gzip (unchanged).
- Carried to Stage 11: Lighthouse on the static build; remove create-next-app leftovers in `public/`.

## Stage 11 — Ship ☑
- `pnpm build` static export; README (run/build, rail + scroll architecture, tiers, reskinning via `site.ts` + `rail.ts`).
- Done: README rewritten; create-next-app SVGs removed from `public/`; non-indexed geometry warnings silenced.
- Load measured on the static build in Chromium (Slow 4G-like network, 4× CPU) in place of Lighthouse, which could not be installed: FCP/LCP 1.67 s, CLS 0, TBT ≈ 1.3 s (scene generation behind the loader). Initial JS 265 KB gzip.
