import { fbm, ridged } from "./noise";

/**
 * The landscape as a pure function so geometry, tree scattering and building placement
 * all agree. Lake: ellipse centred at origin (water level y = 0). Estate shelf on the south
 * shore, mountains to the north.
 */
export const LAKE = { rx: 92, rz: 62 };
export const ESTATE = { x: -6, z: 76, rx: 78, rz: 26 };

const clamp01 = (v: number) => Math.min(1, Math.max(0, v));
export const smoothstep = (a: number, b: number, v: number) => {
  const t = clamp01((v - a) / (b - a));
  return t * t * (3 - 2 * t);
};
const mix = (a: number, b: number, t: number) => a + (b - a) * t;

/** Normalised elliptical distance from the lake centre (1 = shoreline). */
export const lakeDistance = (x: number, z: number) =>
  Math.sqrt((x / LAKE.rx) ** 2 + (z / LAKE.rz) ** 2);

/** 0..1 — how much a point belongs to the flat-ish estate shelf. */
export function estateMask(x: number, z: number) {
  const dx = (x - ESTATE.x) / ESTATE.rx;
  const dz = (z - ESTATE.z) / ESTATE.rz;
  return Math.exp(-(dx * dx + dz * dz) * 1.6);
}

export function terrainHeight(x: number, z: number): number {
  const e = lakeDistance(x, z);
  // Lake basin and shore
  const basin = mix(-9, 0.5, smoothstep(0.35, 1.03, e));
  const slope = e > 1 ? (e - 1) * 14 : 0;
  // Rolling hills that grow away from the water
  const hillAmp = smoothstep(1.08, 2.4, e) * 58;
  const hills = (fbm(x * 0.0065 + 3.1, z * 0.0065 - 1.7, 5) * 0.5 + 0.5) * hillAmp;
  // Northern mountains
  const north = smoothstep(-95, -280, z);
  const mountains = ridged(x * 0.0042 + 11, z * 0.0042, 5) * 210 * north;
  let h = basin + slope + hills + mountains;
  // Estate shelf: gentle terraces
  const m = estateMask(x, z) * smoothstep(0.92, 1.05, e);
  const shelf = 0.6 + Math.max(0, e - 1) * 9 + fbm(x * 0.03, z * 0.03, 2) * 0.4;
  h = mix(h, shelf, m * 0.92);
  return h;
}

/** Approximate slope (0 flat .. 1+ steep) via central differences. */
export function terrainSlope(x: number, z: number): number {
  const d = 1.5;
  const hx = terrainHeight(x + d, z) - terrainHeight(x - d, z);
  const hz = terrainHeight(x, z + d) - terrainHeight(x, z - d);
  return Math.sqrt(hx * hx + hz * hz) / (2 * d);
}
