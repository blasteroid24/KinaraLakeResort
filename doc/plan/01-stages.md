# KINARA — Build Plan in Stages

Each stage ends with: `pnpm lint` + `pnpm typecheck` clean → dev server → screenshots at 360 px and 1440 px → commit.
Status: ☐ todo · ◐ in progress · ☑ done

---

## Stage 0 — Scaffold & tooling ☑
- Next.js 16.4 (App Router, TS strict, Tailwind v4, ESLint) scaffolded with pnpm.
- Deps installed; `three` + `@types/three` pinned to 0.187 (postprocessing peer `<0.188`). React 19.3 satisfies R3F 9 (`<19.4`).
- Prettier + tailwind plugin, `typecheck` / `format` scripts, `output: 'export'`.
- **Done when:** `pnpm dev` serves, `pnpm build` produces `out/`.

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

## Stage 2 — World (Must) ◐
- Terrain (layered noise, lake basin, vertex colour gradient, far hill silhouettes).
- Lake shader (depth tint, fresnel, ripples, glint, sky reflection, flat low-tier variant).
- Sky dome + cloud billboards + mist planes.
- Lighting rig: sun, Environment + Lightformers, fog.
- Atmosphere system: `season × timeOfDay` → palette (sky, fog, water, sun, foliage, page bg/fg) interpolated per frame.
- First pass in: terrain, lake shader, sky, clouds, mist, lights, atmosphere. **To tune:** mist density on hills, hero fog wash-out, lake reads small from the ridge, camera clearance over hills, hero text contrast (add bottom gradient scrim).
- **Done when:** hero → estate flight looks like a lake in hills at all 4 times of day.

## Stage 3 — Hero, loader, Edge of Calm (Must) ☐
- Water-level loader tied to `gl.compile` + warm-up frames.
- Text splitter (lines/words, masked reveals).
- Hero cloud break-through; Edge of Calm word reveal; nav + progress bar.

## Stage 4 — Estate (Must) ☐
- Villas ×3 variants, infinity pool, jetty, boat, pavilions, yoga deck, paths, lanterns, instanced trees with sway.
- HTML hotspots projected from 3D, caption cards, skip tour.

## Stage 5 — Seasons & time of day (Must) ☐
- Segmented control + slider (keyboard, ARIA), mobile bottom sheet.
- Scroll-driven time with user override + "auto" reset.
- Weather particles (rain, leaves, fireflies/dust) — Should.

## Stage 6 — Rooms (Must) ☐
- Three interiors at real villa positions; morph/cross-fade on switch.
- View toggle swings look-at; HTML panel; aria-live summary.

## Stage 7 — Stay Planner (Must) ☐
- react-day-picker range (1–14 nights), guest stepper, room select, ₹ summary with 12% illustrative tax, demo toast.

## Stage 8 — Experiences (Should) ☐
- Pinned horizontal scroll, six `<View>` vignettes inside the main canvas; vertical stack on mobile.

## Stage 9 — Dining, Getting Here, Voices/Visit, Finale (Must/Should) ☐
- Dining toggle; SVG map with animated route + season strip; reviews + contact; balcony finale with rising lanterns, magnetic button, footer.

## Stage 10 — Performance & polish ☐
- Tier table enforced; draw-call audit; visibility culling; DOF/bloom tuning; cursor; grain; r3f-perf toggle.
- Reduced-motion pass; a11y pass (axe/Lighthouse); contrast check per time-of-day.

## Stage 11 — Ship ☐
- `pnpm build` static export; README (run/build, rail + scroll architecture, tiers, reskinning via `site.ts` + `rail.ts`).
