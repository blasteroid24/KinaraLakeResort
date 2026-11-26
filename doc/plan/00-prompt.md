# KINARA Lake Resort — Build Prompt (revised)

> Revision of the original brief. Changes vs. v1 are summarised at the bottom.

You are a senior creative developer. Build a cinematic, scroll-driven 3D website for a fictional luxury lakeside resort in the hills. Treat it as an award-level portfolio piece that also works as a reusable template for hotel and resort clients. Prioritise serenity, smoothness and performance on mid-range phones.

## 0. Priorities (read first)

The scope is large. Build in tiers and never leave a **Must** half-finished to start a **Could**.

| Tier | Includes |
|---|---|
| **Must** | Persistent canvas + camera rail, terrain, lake shader, sky + mist, lighting, hero + loader, Edge of Calm, Estate + hotspots, Seasons + time of day, Rooms, Stay Planner, Visit, Finale, static WebGL fallback, reduced-motion mode, quality tiers, a11y basics, `pnpm build` static export |
| **Should** | Experiences with 3D vignettes, Dining, Getting Here map, weather particles (rain / leaves / fireflies), boat + ring ripples, custom cursor, postprocessing |
| **Could** | `MeshReflectorMaterial` on high tier, rain splashes, lantern float-up in finale, ambient-sound toggle (off by default) |

Every judgment call you make goes in `DECISIONS.md` (one line each: decision + why). Do not ask questions.

## 1. Brand (entirely fictional)
- Name: **KINARA Lake Resort** ("kinara" means shore or edge). Tagline: *"Where the day slows to water."*
- Tone: calm, spacious, quietly luxurious. Short copy, generous silence. Write all copy yourself.
- All content lives in `src/data/site.ts` (never hard-coded in components): address "Lakeside Road, Your Hill Town", phone "+91 98000 00000", email "stay@kinara.example", check-in 2:00 PM, check-out 11:00 AM; rooms Garden Cottage ₹7,500, Lake Villa ₹12,500, Cloud Suite ₹19,000 (placeholders).
- Concept: a seamless **aerial descent** — clouds → hills → lake → villas and pool → into a room → out onto its balcony. One continuous camera move on a spline. No cuts, including "skip" controls (they scroll smoothly).
- Motion personality: weightless glide. Long soft easings, drifting mist, rippling water. Nothing snaps or bounces.

## 2. Setup (pnpm + Next.js)
- Scaffold with `create-next-app@latest` (TypeScript, Tailwind v4, ESLint, App Router, `src/`, `@/*`).
- Deps: `three @react-three/fiber @react-three/drei @react-three/postprocessing postprocessing gsap @gsap/react lenis zustand maath clsx tailwind-merge react-day-picker date-fns`. Dev: `@types/three prettier prettier-plugin-tailwindcss r3f-perf`.
- **Version check before writing code:** `create-next-app@latest` ships React 19 → requires R3F v9 / drei v10 / @react-three/postprocessing v3. Check `peerDependencies` and pin `three` + `@types/three` to a version inside postprocessing's supported range. `r3f-perf` may lag behind; dev-only, lazy-loaded.
- Read the bundled Next.js docs (`node_modules/next/dist/docs`) for any API you use; the version may be newer than you know.
- Fonts via `next/font/google`: Marcellus (headlines), Hanken Grotesk (body), tracked-caps label style.
- Folders: `src/components/ui/`, `src/components/three/`, `src/sections/`, `src/data/`, `src/hooks/`, `src/store/`, `src/lib/`, `src/shaders/` (GLSL as TS template strings — no loader config).
- Next.js: all R3F/GSAP/Lenis in client components; scene loaded with `next/dynamic({ ssr:false })` **inside a client component**; Metadata API (title, description, OG with a static image in `public/`); JSON-LD `Resort` from `site.ts` (**no reviews/ratings in JSON-LD** — they are fictional); `output: 'export'`; all section text is server-rendered HTML so the page reads fully without JS/WebGL.
- Git commit after every stage.

## 3. Core architecture
- **One** persistent, fixed, full-screen R3F `<Canvas>` behind all content, wrapped in an error boundary, never unmounts. Handles `webglcontextlost` by switching to the static fallback.
- Additional 3D views (experience cards) render **inside that same canvas** via drei `<View>` / scissor — never a second `<Canvas>`.
- Lenis synced with GSAP (`lenis.on('scroll', ScrollTrigger.update)`, `gsap.ticker.add`, `lagSmoothing(0)`), `useGSAP` for cleanup.
- **Camera rail** (`src/data/rail.ts`): two centripetal `CatmullRomCurve3` splines (position + look-at) built from named waypoints. Each HTML section owns a **segment** `[tStart, tEnd]` of the rail; ScrollTrigger maps that section's local progress into its segment (no single global linear mapping — pinned sections have different lengths). Raw `t` is damped with `maath/easing` each frame. Look-at stays ≥ N units ahead of the camera to avoid flips. Dev toggle (`?debug`) draws the splines, waypoints and labels.
- Camera plan for **every** section, including the "content" sections: Planner, Experiences, Dining, Getting Here and Voices sit on a slow drift segment (camera leaves the room interior, glides low along the shore at dusk) with a soft scrim behind text; Finale returns to the balcony.
- Scroll + UI write to a zustand store (vanilla `getState`/`subscribe` for per-frame values). The scene reads in `useFrame`. No React re-renders on scroll.
- Procedural only (no model files), calm low-poly style; `useMemo` geometry/materials; `InstancedMesh` for repeats; no per-frame allocations; scene groups outside the current section's range are set `visible=false`.
  - **Terrain**: displaced plane (layered noise) forming hills around a lake basin; vertex colours green → sand → rock; distant layered hill silhouettes in fog.
  - **Lake**: custom shader — depth tint, fresnel, soft normal ripples, sun glint, ring ripples behind the boat, sky-gradient reflection. High tier only: optional low-res `MeshReflectorMaterial`.
  - **Villas**: timber + glass, pitched/thatched roof, deck on stilts, railings, warm window glow at dusk. Three variants.
  - **Infinity pool**: stepped basin, animated surface, edge merges visually with the lake.
  - **Estate**: instanced pines + broadleaf (sway in vertex shader), stone paths, jetty, drifting boat, yoga deck, spa + restaurant pavilions, string lanterns.
  - **Sky**: gradient dome + soft noise cloud billboards + mist planes near water.
  - **Room interiors** (three): bed, pillows, throw, lamps, rug, window frame, desk, chair, pendant, balcony door. Each interior is **placed at its real villa location in the world** so the window looks onto the live scene — no render target. The Lake / Garden / Mountain "View" toggle rotates the room's facing (camera look-at target swings to that view).
  - **Weather particles**: rain (instanced streaks), autumn leaves, dust + fireflies.
- Lighting: directional sun driven by time of day; drei `<Environment>` with `<Lightformer>` strips (no HDR files); `<ContactShadows>` on decks. Post: Bloom, DOF (high tier only), Vignette, SMAA, subtle Noise.

## 4. Scroll experience
1. **Loader + Hero** — loader is a thin line filling like a water level; its progress reflects real work (shader compile via `gl.compile`, scene warm-up), not a timer. Camera above clouds; headline reveals line by line; camera breaks through to the lake. Scroll hint + "Plan your stay".
2. **The Edge of Calm** — descent over layered hills, parallax mist; side-aligned statement reveals word by word.
3. **The Estate** — slow orbit. Five hotspots (Villas, Infinity Pool, Spa, Restaurant, Jetty) are **HTML buttons projected from 3D positions** (keyboard focusable), each opening a caption card with an animated thin line. "Skip tour" = `lenis.scrollTo('#rooms')`.
4. **Seasons** — segmented control (Summer, Monsoon, Winter) + time-of-day slider (Dawn, Day, Dusk, Night). Smoothly interpolates sky, fog, water tint, sun, foliage, particles. Scroll nudges time toward dusk **until the user touches the slider**; after that the user's value wins (a small "auto" reset restores it).
5. **Rooms** — camera swoops into a villa; pinned section; 3D interior + HTML panel (name, description, size, bed, amenities, price via `Intl.NumberFormat('en-IN')`). View toggle + time control change the window view live; switching rooms cross-fades/morphs interiors. Live region announces selection.
6. **Stay Planner** — react-day-picker range (min 1, max 14 nights, no past dates), guest stepper (bounded by room capacity), room choice. Summary: nights, subtotal, 12% tax (labelled illustrative), total in ₹. "Check availability (demo)" → front-end toast. No backend.
7. **Experiences** — pinned horizontal scroll of six cards with tiny 3D vignettes (via `<View>`), one-line description, duration. Vertical stack below `md`.
8. **Dining** — three dishes + Breakfast/Lunch/Dinner toggle, from `site.ts`.
9. **Getting Here** — stylised SVG map, dashed animated route, illustrative travel times, "best time to visit" strip reflecting the season control.
10. **Voices + Visit** — three fictional reviews (visible text only), check-in/out, `tel:` and `mailto:` links.
11. **Finale** — camera steps onto the balcony at dusk, lanterns rise, magnetic "Plan your stay" button, minimal footer.

## 5. Visual and interaction design
- Palette: mist `#eef1ee`, lake teal `#0f3b3a`, sand `#d9c9a8`, marigold `#e8a33d`. Page colours follow time/season but text must meet **WCAG AA (4.5:1)**: light text at dusk/night, soft scrim behind any text over bright sky.
- Custom cursor (dot + trailing ring, click ripple), disabled on touch / reduced motion. Minimal fixed nav, thin progress bar, subtle grain.
- Custom line/word splitter for masked reveals (no paid GSAP plugins).

## 6. Performance budgets and quality tiers
| Budget | Target |
|---|---|
| FPS | ≥ 50 on a mid-range Android (medium tier), 60 on desktop (high) |
| Draw calls | < 150 (high), < 80 (low) |
| Initial JS | < 450 KB gzip (scene chunk loaded after first paint) |
| Lighthouse | a11y ≥ 95, SEO ≥ 95, best practices ≥ 90 |

| Feature | High | Medium | Low |
|---|---|---|---|
| DPR | ≤ 2 | ≤ 1.5 | 1 |
| Water | shader + optional reflector | shader | flat shader (no ripples) |
| Trees | ~900 | ~500 | ~220 |
| Particles | full | 50 % | 20 %, no rain splashes |
| Post | Bloom, DOF, SMAA, Vignette, Noise | Bloom, Vignette | none |
| Shadows | ContactShadows | ContactShadows (low res) | none |

Tier = device heuristics + a 1-second frame-time probe after warm-up; auto-downgrade if sustained frame time > 22 ms.

- **Fallback**: no WebGL / context lost / error → static gradient background, full rooms list with prices, contact info. Same HTML sections, no canvas.
- **Reduced motion**: Lenis smoothing off, camera cross-fades between static waypoint views per section, no rain/drifting particles, no cursor trail.
- **Accessibility**: semantic landmarks, one `h1`, real headings, visible focus, canvas `aria-hidden`, labelled controls, keyboard-operable season/time/room/date/hotspots, `aria-live` room summary.
- **Mobile first** from 360 px: stacked layouts; season + time controls docked as a bottom sheet; iOS Safari `svh` units; Lenis touch behaviour tested.

## 7. Process and verification
1. Follow the stages in `doc/plan/01-stages.md`. Each stage has a definition of done.
2. After each stage: `pnpm lint`, `tsc --noEmit`, run dev server, take **browser screenshots at 360 px and 1440 px** of the affected sections and check they actually render. A clean build is not proof the scene looks right.
3. Commit after each stage.
4. Finish with `pnpm build` (static export to `out/`) and a README covering run/build, camera-rail and scroll architecture, quality tiers, and how to reskin by editing only `site.ts` and `rail.ts`.

---

## What changed vs. v1
1. Added Must/Should/Could tiers and `DECISIONS.md`.
2. Resolved contradictions: experience vignettes use `<View>` in the single canvas; room window = real world position (no render target) with view toggle rotating the facing; user time-of-day overrides scroll; reduced motion beats "always moving"; skip tour scrolls instead of cutting.
3. Defined the camera for sections 6–10 and per-section rail segments; centripetal splines with look-ahead guard.
4. Technical fixes: version/peer check, `output: 'export'`, `ssr:false` inside a client component, no fictional reviews in JSON-LD, HTML hotspots, real loader progress, error boundary + context-loss handling, offscreen visibility culling.
5. Measurable budgets, tier table, WCAG target, screenshot verification, git commits per stage.
