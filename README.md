# KINARA Lake Resort

A cinematic, scroll-driven site for a fictional lakeside resort. One continuous camera flight
— from above the clouds, down through the mist, across the lake and estate, into a villa and
out onto its balcony at dusk — is driven entirely by the page scroll. All copy, prices and
contact details are placeholders.

**Stack:** Next.js 16 (static export) · React 19 · TypeScript (strict) · Tailwind v4 ·
three.js + @react-three/fiber + drei + postprocessing · GSAP + ScrollTrigger · Lenis · zustand.

## Run and build

```bash
pnpm install
pnpm dev            # http://localhost:3000
pnpm build          # static export → out/
pnpm start          # serve out/ locally

pnpm typecheck      # tsc --noEmit
pnpm lint
pnpm rail:check     # camera rail terrain-clearance report
pnpm site:probe     # terrain height / slope at candidate estate positions
```

`out/` is plain static files: host it on any static host or CDN (Vercel, Netlify,
Cloudflare Pages, S3). Enable gzip or brotli; the
3D scene chunk loads behind the intro loader. Give `/textures*`, `/models` and `/data` a long cache lifetime.

### URL flags

| Flag | Effect |
| --- | --- |
| `?tier=high\|medium\|low` | Force a quality tier |
| `?reduced` | Simulate `prefers-reduced-motion` |
| `?nogl` | Simulate no WebGL (HTML-only fallback) |
| `?nopost` | Turn post-processing off (A/B) |
| `?debug=perf` | fps / draw calls / triangles / tier / DPR overlay |
| `?debug=rail` | Draw the camera splines, waypoint markers and labels |
| `?debug` | Above + `window.__kinara` (store and frame) for console tuning |

## Architecture

```
src/
  app/            layout (metadata, JSON-LD, fonts), page, globals.css
  sections/       one component per page section (Hero … Finale), HTML only
  components/
    ui/           DOM: SmoothScroll, Nav, Loader, Cursor, planner, controls, reveals
    three/        the single canvas: Experience, CameraRig, Effects, World, estate/, vignettes/
  data/           site.ts (all copy + business data), rail.ts (camera path), estate.ts (layout)
  lib/            rail curves, scroll→rail anchors, terrain, atmosphere, quality tiers
  store/          zustand store + the mutable `frame` object
```

### One canvas, no React renders on scroll

There is a single persistent `<Canvas>` fixed behind the page. HTML sections scroll over it.
Scrolling never re-renders React: `SmoothScroll` writes to a plain mutable object, `frame`
(`src/store/experience.ts`), and the scene reads it in `useFrame`. The zustand store is
touched only on discrete changes (active section, a visible time-of-day step, season, tier).

### Scroll → camera rail

1. **Lenis** smooths the scroll and drives GSAP's ticker, so ScrollTrigger and Lenis share one
   clock.
2. `SmoothScroll` measures each `[data-section]` and turns the scroll position into a global
   **anchor**: `sectionIndex + progress within that section` (a section starts when its top
   reaches mid-viewport).
3. `anchorToRail` (`src/lib/railAnchors.ts`) maps the anchor to the rail parameter 0..1 using
   each waypoint's `section` + `at`. This file has no three.js import, so the scroll driver
   stays in the initial bundle without pulling in three.
4. `CameraRig` damps `frame.rail` toward `frame.railTarget` and samples two centripetal
   Catmull-Rom splines (position and look-at) from `src/lib/rail.ts`, plus an FOV and a small
   pointer parallax.
5. The same anchor drives the **time of day** (dawn at the top, day through the estate, dusk
   at the finale). `AtmosphereController` blends sky, fog, light and water, and writes CSS
   variables so the HTML text colours follow the scene.

The camera always arrives at a waypoint exactly when its section reaches the anchor you set,
whatever the section heights are.

### Render loop

| Priority | Who |
| --- | --- |
| 0 | CameraRig, PerfOverlay |
| 1 | EffectComposer (or `MainRender` when post is off) |
| 2 | Experience vignettes, scissored into the same canvas |
| 3 | Reduced-motion cross-fade |

The composer renders into a half-float target: bloom sees real HDR highlights and ACES tone
mapping is applied once, after it. Bloom strength follows `frame.night`, so it is almost off
by day and glows on windows and lanterns at dusk.

### Loading

The loader waits only for the opening shot (sky, clouds, mountains, far trees). `World.tsx` then streams
the lake, estate, details and interiors as `<Layer>`s: each stays hidden until its files are in, its
shaders compiled and its textures uploaded. Deep links (`/#rooms`) wait for every layer.

Phones and the low tier use `public/textures-sm/`. After changing a texture or photo run
`sh scripts/optimize-assets.sh`; after changing `terrain.ts` run `npx tsx scripts/bake-terrain.ts`.

## Quality tiers

`detectTier()` (`src/lib/quality.ts`) makes a first guess from the GPU renderer string, device
memory, core count and pointer type. drei's `PerformanceMonitor` then steps down a tier if the
frame rate falls.

| | high | medium | low |
| --- | --- | --- | --- |
| DPR | 1–2 | 1–1.5 | 1 |
| Trees | 900 | 500 | 220 |
| Particles | 100% | 50% | 20% |
| Post | bloom, ACES, vignette, SMAA | bloom, ACES, vignette | none |
| Shadows | yes | yes | no |
| Water | full | full | flat |
| Terrain segments | 240 | 180 | 120 |

Budget: at most 150 draw calls per frame. The measured peak is 147, at Experiences on high.

### Fallbacks

- **Reduced motion:** no camera travel. Each section has one still view, and changing section
  cross-fades between them. Lanterns freeze, vignettes render stills and the custom cursor is
  off.
- **No WebGL:** no canvas. A painted gradient background, the estate hotspots as a text list,
  and gradient stand-ins for the experience scenes. Every piece of content stays readable.

## Reskinning for another property

The site is meant to be re-pointed at a different place by editing data, not components.

1. **`src/data/site.ts`**: every piece of copy and business data. Name, tagline, contact,
   nav, section text, rooms (with prices), estate hotspots, seasons, experiences, dining menus,
   routes, reviews, footer. The JSON-LD, page metadata and the stay planner's pricing all read
   from here.
2. **`src/data/rail.ts`**: the camera path. Each waypoint is
   `{ id, section, at, pos, look, fov? }`. `section` + `at` say *where in the page* the camera
   arrives; `pos` / `look` are world coordinates (≈ metres; lake at the origin, estate on the
   south shore). Repeat a waypoint with a later `at` to hold a shot. Tune with `?debug=rail`,
   then run `pnpm rail:check` to make sure the path clears the terrain.
3. **`src/data/estate.ts`**: building positions on the shore. Heights come from the terrain
   function. Keep the hero Lake Villa at `(0, 61)`, because the rooms waypoints and the
   interior are built around it.
4. **`src/lib/terrain.ts`** and **`src/lib/atmosphere.ts`**: landform and the per-time-of-day
   palettes, if the new place needs a different shape or light.
5. Replace `public/og.png` (1200×630) and `src/app/favicon.ico`.

If you add or remove a section, update `SECTION_IDS` in `rail.ts` and give the new section
waypoints.

## Further reading

- `doc/plan/`: the staged build plan and the revised brief.
- `DECISIONS.md`: every judgment call made during the build, and why.
