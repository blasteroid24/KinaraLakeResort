/**
 * Estate layout (world units ≈ metres). Buildings face the lake (north, −z) and are turned
 * slightly toward its centre. Edit positions here to re-plan the property; the terrain
 * function supplies ground heights, so nothing needs a manual Y.
 *
 * The hero Lake Villa must stay at (0, 61) with rotY 0 and floor y 4: the rooms section's
 * camera waypoints and the interior (Stage 6) are built around it.
 */

export type XZ = [number, number];

export const HERO_VILLA = { x: 0, z: 61, floorY: 4, width: 10, depth: 10, wallH: 4 } as const;

export const estate = {
  lakeVillas: [
    { x: -13.5, z: 62.5, floorY: 3.4 },
    { x: 13.5, z: 63.5, floorY: 3.4 },
  ] as { x: number; z: number; floorY: number }[],
  cottages: [
    [-38, 76],
    [-28, 86],
    [-49, 85],
    [-27, 73],
  ] as XZ[],
  cloudLofts: [
    [43, 84],
    [56, 79],
  ] as XZ[],
  pool: { x: 22, z: 70, w: 12, d: 6 },
  yoga: { x: 35, z: 67, r: 4 },
  spa: { x: -62, z: 72 },
  restaurant: { x: -12, z: 85 },
  jetty: { x: -22, from: 64, to: 40, width: 2.2, deckY: 0.9 },
  boat: { cx: -6, cz: 34, rx: 10, rz: 5, period: 70 },
  /** Stepping-stone paths, as polylines of XZ points. */
  paths: [
    [[0, 70], [-8, 74], [-14, 80], [-12, 85]],
    [[-12, 85], [-20, 82], [-27, 76], [-36, 78], [-46, 82]],
    [[-27, 76], [-24, 68], [-22, 64]],
    [[0, 70], [10, 70], [16, 72], [22, 74]],
    [[22, 74], [30, 74], [36, 72], [35, 70]],
    [[30, 74], [38, 79], [43, 81], [53, 78]],
    [[-36, 78], [-48, 76], [-58, 74]],
    [[-28, 86], [-20, 88], [-12, 88]],
  ] as XZ[][],
} as const;

/** Footprints (centre + radius) used to keep trees out of buildings. */
export function footprints(): { x: number; z: number; r: number }[] {
  return [
    { x: HERO_VILLA.x, z: HERO_VILLA.z, r: 9 },
    ...estate.lakeVillas.map((v) => ({ x: v.x, z: v.z, r: 7 })),
    ...estate.cottages.map(([x, z]) => ({ x, z, r: 6 })),
    ...estate.cloudLofts.map(([x, z]) => ({ x, z, r: 7 })),
    { x: estate.pool.x, z: estate.pool.z, r: 9 },
    { x: estate.yoga.x, z: estate.yoga.z, r: 6 },
    { x: estate.spa.x, z: estate.spa.z, r: 8 },
    { x: estate.restaurant.x, z: estate.restaurant.z, r: 10 },
  ];
}

/** Half-way rotation toward the lake centre: buildings face north but turn a little inward. */
export const faceLake = (x: number, z: number) => 0.5 * Math.atan2(x, z);
