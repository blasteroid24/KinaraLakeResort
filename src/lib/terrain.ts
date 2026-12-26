import { fbm } from "./noise";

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

/**
 * Periodic shoreline wobble so the lake isn't a perfect ellipse. Phased so the shore bulges
 * outward at the estate (angle ≈ +90°, south) and the Lake Villa sits over water.
 * Mirrored exactly in the water shader (`Lake.tsx`).
 */
export const shoreWobble = (a: number) =>
  1 + 0.07 * Math.sin(a * 3 + Math.PI) + 0.05 * Math.sin(a * 5 + Math.PI / 2) + 0.025 * Math.sin(a * 7 + 1.3);

/** Normalised distance from the lake centre (1 = shoreline). */
export const lakeDistance = (x: number, z: number) => {
  const nx = x / LAKE.rx;
  const nz = z / LAKE.rz;
  return Math.sqrt(nx * nx + nz * nz) / shoreWobble(Math.atan2(nz, nx));
};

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
  // Rolling hills that grow away from the water (4 octaves: finer detail aliases into spikes on the mesh grid)
  const hillAmp = smoothstep(1.12, 2.8, e) * 46;
  const hills = (fbm(x * 0.0058 + 3.1, z * 0.0058 - 1.7, 4) * 0.5 + 0.5) * hillAmp;
  // Northern range: broad massif + domain-warped alpine ridges breaking the cloud sea (~195)
  const foot = smoothstep(-140, -320, z) * (fbm(x * 0.006 + 2, z * 0.006, 3) * 0.5 + 0.5) * 32;
  const north = smoothstep(-290, -640, z);
  const wx = x + fbm(x * 0.0021 + 1.3, z * 0.0021 + 4.7, 2) * 85;
  const wz = z + fbm(x * 0.0021 - 5.2, z * 0.0021 + 2.1, 2) * 85;
  const massif = (fbm(wx * 0.0016 + 7, wz * 0.0016, 4) * 0.5 + 0.5) * 98;
  // Blend smooth peak base with alpine ridged crest so mountains show crisp arêtes without needle spikes
  const ridgeA = 1 - Math.abs(fbm(wx * 0.0026 + 11, wz * 0.0026, 4));
  const ridgeB = 1 - Math.abs(fbm(wx * 0.0052 - 3.4, wz * 0.0052 + 8.1, 3));
  const peaks = (smoothstep(0.18, 0.96, ridgeA) ** 1.35 * 108 + ridgeB * ridgeA * 38);
  const spur = smoothstep(-0.15, 0.55, fbm(x * 0.0029 + 19, z * 0.0029 - 6, 3)) * 28;
  const mountains = foot + (massif + peaks + spur) * north;
  // Side ranges east and west so the valley reads as a bowl with sculpted shoulders
  const side = smoothstep(255, 515, Math.abs(x)) * smoothstep(260, -110, z);
  const sideRidge = 1 - Math.abs(fbm(x * 0.0038 + 2.2, z * 0.0038 + 5.1, 3));
  const sideRange = (smoothstep(0.22, 0.92, sideRidge) ** 1.25 * 96 + (fbm(x * 0.006, z * 0.006, 2) * 0.5 + 0.5) * 20) * side;
  let h = basin + slope + hills + mountains + sideRange;
  // Estate shelf: gentle terraces
  const m = estateMask(x, z) * smoothstep(0.85, 1.0, e);
  // Signed: thin beach at the waterline, lawn just above it, gentle slope under the water.
  const shelf = 0.55 + (e - 1) * (e > 1 ? 9 : 30) + fbm(x * 0.03, z * 0.03, 2) * 0.35 * smoothstep(1, 1.06, e);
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
