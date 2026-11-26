import { CatmullRomCurve3, Vector3 } from "three";
import { SECTION_IDS, waypoints } from "@/data/rail";

/**
 * Curves use `getPoint(t)` (not `getPointAt`) so waypoint i sits exactly at t = i / (N - 1)
 * on BOTH curves — keeps position and look-at in lockstep at every named waypoint.
 */
export const positionCurve = new CatmullRomCurve3(
  waypoints.map((w) => new Vector3(...w.pos)),
  false,
  "centripetal",
);
export const lookCurve = new CatmullRomCurve3(
  waypoints.map((w) => new Vector3(...w.look)),
  false,
  "centripetal",
);

const N = waypoints.length;
/** Global anchor coordinate of each waypoint: sectionIndex + local progress. */
const anchors = waypoints.map((w) => SECTION_IDS.indexOf(w.section) + w.at);

/** Map a global anchor coordinate (sectionIndex + local 0..1) to the rail parameter 0..1. */
export function anchorToRail(a: number): number {
  if (a <= anchors[0]) return 0;
  for (let i = 0; i < N - 1; i++) {
    if (a < anchors[i + 1]) {
      const span = anchors[i + 1] - anchors[i];
      const f = span > 0 ? (a - anchors[i]) / span : 1;
      return (i + f) / (N - 1);
    }
  }
  return 1;
}

/** Rail parameter of a section's "hero" view — used for reduced-motion static views. */
export function sectionRestRail(sectionIndex: number): number {
  const id = SECTION_IDS[sectionIndex];
  const own = waypoints
    .map((w, i) => ({ w, i }))
    .filter(({ w }) => w.section === id);
  if (own.length) return own[own.length - 1].i / (N - 1);
  return anchorToRail(sectionIndex + 0.5);
}

/**
 * Scroll-driven time of day: dawn at the top, full day through the estate,
 * drifting to dusk by the finale. 0 dawn · 1 day · 2 dusk · 3 night.
 */
export function anchorToTime(a: number): number {
  if (a < 2) return 0.45 + (a / 2) * 0.55;
  if (a < 5) return 1;
  return Math.min(2, 1 + ((a - 5) / 5.6) * 1);
}
