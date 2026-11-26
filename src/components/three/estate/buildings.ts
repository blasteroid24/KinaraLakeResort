import { HERO_VILLA, estate, faceLake } from "@/data/estate";
import { terrainHeight } from "@/lib/terrain";
import type { Kit } from "./kit";

/** Ground under a footprint: min and max terrain height at the corners and centre. */
function groundRange(x: number, z: number, w: number, d: number, rotY: number) {
  const c = Math.cos(rotY);
  const s = Math.sin(rotY);
  let lo = Infinity;
  let hi = -Infinity;
  for (const [lx, lz] of [[0, 0], [-w / 2, -d / 2], [w / 2, -d / 2], [-w / 2, d / 2], [w / 2, d / 2]]) {
    const h = terrainHeight(x + lx * c + lz * s, z - lx * s + lz * c);
    lo = Math.min(lo, h);
    hi = Math.max(hi, h);
  }
  return { lo, hi };
}

/**
 * Lake villa on stilts: glass front facing the lake (local −z), deck over the water,
 * pitched slate roof. The hero instance's interior volume is x ±w/2, z ±d/2, y floor..floor+H.
 */
export function lakeVilla(
  k: Kit,
  x: number,
  z: number,
  floorY: number,
  w: number,
  d: number,
  H: number,
  rotY: number,
  eastWindow = false,
) {
  k.frame([x, 0, z], rotY, () => {
    const deckD = 4;
    // Stilts under the house and deck
    for (const sx of [-w / 2 + 0.4, 0, w / 2 - 0.4])
      for (const sz of [-d / 2 - deckD + 0.4, -d / 2 + 0.4, 0, d / 2 - 0.4]) k.post("timberDark", sx, sz, -4, floorY - 0.3, 0.32);
    // Floor platform and deck
    k.box("timber", [w + 0.4, 0.35, d + 0.4], [0, floorY - 0.18, 0]);
    k.box("timber", [w, 0.22, deckD], [0, floorY - 0.12, -d / 2 - deckD / 2]);
    k.railing("timberDark", [-w / 2, -d / 2 - deckD], [w / 2, -d / 2 - deckD], floorY, 1);
    k.railing("timberDark", [-w / 2, -d / 2 - deckD], [-w / 2, -d / 2], floorY, 1);
    k.railing("timberDark", [w / 2, -d / 2 - deckD], [w / 2, -d / 2], floorY, 1);
    // Walls: timber sides and back, full glass front
    const t = 0.22;
    k.box("timber", [t, H, d], [-w / 2 + t / 2, floorY + H / 2, 0]);
    if (eastWindow) {
      // East wall with a large garden window (local z −4.2..1.4), solid toward the back
      const wz0 = -d / 2 + 0.8;
      const wz1 = 1.4;
      const sill = 0.9;
      const head = H - 0.5;
      k.box("timber", [t, H, d / 2 - wz1], [w / 2 - t / 2, floorY + H / 2, (wz1 + d / 2) / 2]);
      k.box("timber", [t, H, wz0 + d / 2], [w / 2 - t / 2, floorY + H / 2, (wz0 - d / 2) / 2]);
      k.box("timber", [t, sill, wz1 - wz0], [w / 2 - t / 2, floorY + sill / 2, (wz0 + wz1) / 2]);
      k.box("timber", [t, H - head, wz1 - wz0], [w / 2 - t / 2, floorY + (head + H) / 2, (wz0 + wz1) / 2]);
      k.box("glass", [0.06, head - sill, wz1 - wz0], [w / 2 - t / 2, floorY + (sill + head) / 2, (wz0 + wz1) / 2]);
      k.post("timberDark", w / 2 - t / 2, (wz0 + wz1) / 2, floorY + sill, floorY + head, 0.12);
    } else {
      k.box("timber", [t, H, d], [w / 2 - t / 2, floorY + H / 2, 0]);
    }
    if (eastWindow) {
      // Hero villa: picture window in the back wall onto the estate garden (local x −0.6..3.4)
      const x0 = -0.6;
      const x1 = 3.4;
      const sill = 0.8;
      const head = H - 0.45;
      const zb = d / 2 - t / 2;
      k.box("timber", [x0 + w / 2, H, t], [(x0 - w / 2) / 2, floorY + H / 2, zb]);
      k.box("timber", [w / 2 - x1, H, t], [(x1 + w / 2) / 2, floorY + H / 2, zb]);
      k.box("timber", [x1 - x0, sill, t], [(x0 + x1) / 2, floorY + sill / 2, zb]);
      k.box("timber", [x1 - x0, H - head, t], [(x0 + x1) / 2, floorY + (head + H) / 2, zb]);
      k.box("glass", [x1 - x0, head - sill, 0.06], [(x0 + x1) / 2, floorY + (sill + head) / 2, zb]);
      k.post("timberDark", (x0 + x1) / 2, zb, floorY + sill, floorY + head, 0.12);
      k.box("window", [1.1, 2.3, 0.05], [-3.2, floorY + 1.4, d / 2 + 0.01]); // back door glow
    } else {
      k.box("timber", [w, H, t], [0, floorY + H / 2, d / 2 - t / 2]);
      k.box("window", [1.2, 2.4, 0.05], [w / 2 - 2.2, floorY + 1.5, d / 2 + 0.01]); // back door glow
    }
    k.box("glass", [w - 0.4, H - 0.3, 0.06], [0, floorY + H / 2, -d / 2 + 0.15]);
    // Mullions and frame
    for (let i = 0; i <= 4; i++) k.post("timberDark", -w / 2 + 0.2 + ((w - 0.4) * i) / 4, -d / 2 + 0.12, floorY, floorY + H, 0.14);
    k.box("timberDark", [w, 0.18, 0.2], [0, floorY + H - 0.09, -d / 2 + 0.12]);
    k.box("timberDark", [w, 0.16, 0.2], [0, floorY + 0.08, -d / 2 + 0.12]);
    // Side clerestory glow
    k.box("window", [0.05, 0.6, d * 0.6], [-w / 2 - 0.01, floorY + H - 0.6, 0]);
    if (!eastWindow) k.box("window", [0.05, 0.6, d * 0.6], [w / 2 + 0.01, floorY + H - 0.6, 0]);
    // Roof: ridge along x
    k.roof("roofSlate", w, d, floorY + H, 0.36, 0.9, "timber");
    // Deck lanterns
    k.box("lantern", [0.22, 0.32, 0.22], [-w / 2 + 0.1, floorY + 1.25, -d / 2 - deckD + 0.1]);
    k.box("lantern", [0.22, 0.32, 0.22], [w / 2 - 0.1, floorY + 1.25, -d / 2 - deckD + 0.1]);
  });
}

/** Garden cottage: stone plinth, plaster walls, timber corners, thatched roof, small porch. */
export function cottage(k: Kit, x: number, z: number) {
  const w = 6;
  const d = 5.5;
  const H = 3;
  const rotY = faceLake(x, z);
  const { lo, hi } = groundRange(x, z, w + 2, d + 3, rotY);
  const floor = hi + 0.35;
  k.frame([x, 0, z], rotY, () => {
    k.box("stone", [w + 0.8, floor - lo + 1.2, d + 2.4], [0, (floor + lo - 1.2) / 2, -0.8]);
    k.box("plaster", [w, H, d], [0, floor + H / 2, 0]);
    for (const cx of [-w / 2, w / 2]) for (const cz of [-d / 2, d / 2]) k.post("timber", cx, cz, floor, floor + H, 0.32);
    k.box("window", [1.4, 1.2, 0.05], [-1.4, floor + 1.7, -d / 2 - 0.01]);
    k.box("window", [1.4, 1.2, 0.05], [1.4, floor + 1.7, -d / 2 - 0.01]);
    k.box("timberDark", [1, 2, 0.06], [0, floor + 1, -d / 2 - 0.02]);
    k.box("window", [0.05, 1, 1.3], [w / 2 + 0.01, floor + 1.7, 0.6]);
    // Porch
    k.box("timber", [w, 0.18, 1.6], [0, floor - 0.05, -d / 2 - 0.8]);
    k.post("timberDark", -w / 2 + 0.2, -d / 2 - 1.5, floor, floor + 2.6, 0.18);
    k.post("timberDark", w / 2 - 0.2, -d / 2 - 1.5, floor, floor + 2.6, 0.18);
    k.roof("roofThatch", w, d + 1.6, floor + H, 0.62, 0.7, "plaster");
  });
}

/** Cloud Suite: two-level timber loft on the high slope with a balcony and mono-pitch roof. */
export function cloudLoft(k: Kit, x: number, z: number) {
  const w = 8;
  const d = 7;
  const rotY = faceLake(x, z);
  const { lo, hi } = groundRange(x, z, w + 1, d + 3, rotY);
  const floor = hi + 0.4;
  k.frame([x, 0, z], rotY, () => {
    k.box("stone", [w + 1, floor - lo + 1.2, d + 3], [0, (floor + lo - 1.2) / 2, -0.6]);
    k.box("timber", [w, 3.2, d], [0, floor + 1.6, 0]);
    k.box("glass", [w - 0.6, 2.6, 0.06], [0, floor + 1.5, -d / 2 - 0.02]);
    k.box("window", [w - 0.8, 2.3, 0.04], [0, floor + 1.45, -d / 2 + 0.06]);
    // Upper loft, set back
    k.box("timberDark", [w, 2.6, d - 1.6], [0, floor + 3.2 + 1.3, 0.8]);
    k.box("window", [w - 1, 1.6, 0.05], [0, floor + 4.4, -d / 2 + 1.6 - 0.02]);
    // Balcony on the ground-floor roof
    k.box("timber", [w, 0.2, 1.6], [0, floor + 3.3, -d / 2 + 0.8]);
    k.railing("timberDark", [-w / 2, -d / 2], [w / 2, -d / 2], floor + 3.4, 0.95);
    // Mono-pitch roof rising toward the lake
    k.box("roofSlate", [w + 1.2, 0.26, d + 0.6], [0, floor + 6.1, 0.6], [-0.18, 0, 0]);
  });
}

/** Open-sided pavilion on a stone platform (spa / restaurant). */
export function pavilion(k: Kit, x: number, z: number, w: number, d: number, shutters: boolean) {
  const rotY = faceLake(x, z);
  const { lo, hi } = groundRange(x, z, w + 2, d + 2, rotY);
  const floor = hi + 0.3;
  const H = 3.2;
  k.frame([x, 0, z], rotY, () => {
    k.box("stone", [w + 2, floor - lo + 1, d + 2], [0, (floor + lo - 1) / 2, 0]);
    k.box("timber", [w, 0.15, d], [0, floor + 0.05, 0]);
    const nx = Math.round(w / 3);
    const nz = Math.round(d / 3);
    for (let i = 0; i <= nx; i++)
      for (const cz of [-d / 2, d / 2]) k.post("timberDark", -w / 2 + (w * i) / nx, cz, floor, floor + H, 0.28);
    for (let j = 1; j < nz; j++) for (const cx of [-w / 2, w / 2]) k.post("timberDark", cx, -d / 2 + (d * j) / nz, floor, floor + H, 0.28);
    k.box("timber", [w + 0.3, 0.3, d + 0.3], [0, floor + H, 0]);
    if (shutters) {
      // Half-open timber shutters on the back and sides; warm glow inside
      k.box("timber", [w, H * 0.8, 0.1], [0, floor + H * 0.45, d / 2]);
      k.box("window", [w * 0.6, 0.12, d * 0.6], [0, floor + H - 0.25, 0]);
    } else {
      // Long table rows and a hanging light strip
      for (const tz of [-d / 4, d / 4]) k.box("timber", [w * 0.7, 0.1, 1], [0, floor + 0.85, tz]);
      k.box("window", [w * 0.75, 0.1, 0.18], [0, floor + H - 0.35, 0]);
    }
    k.roof("roofThatch", w + 0.6, d + 0.6, floor + H, 0.5, 0.9, "timber");
  });
}

/** Infinity pool: stone deck, stepped basin, lower catch step on the lake side. */
export function poolDeck(k: Kit) {
  const { x, z, w, d } = estate.pool;
  const rotY = 0;
  const { lo, hi } = groundRange(x, z, w + 4, d + 6, rotY);
  const top = hi + 0.3;
  k.frame([x, 0, z], rotY, () => {
    // Deck slab with a cut-out (four strips around the basin), north side left open (infinity edge)
    k.box("stone", [w + 4, top - lo + 1, 2], [0, (top + lo - 1) / 2, d / 2 + 1]);
    k.box("stone", [2, top - lo + 1, d], [-w / 2 - 1, (top + lo - 1) / 2, 0]);
    k.box("stone", [2, top - lo + 1, d], [w / 2 + 1, (top + lo - 1) / 2, 0]);
    // Basin floor and the low infinity lip
    k.box("plaster", [w, 0.3, d], [0, top - 1.3, 0]);
    k.box("stone", [w + 4, 0.25, 0.3], [0, top - 0.32, -d / 2 - 0.15]);
    // Catch step below the lip
    k.box("stone", [w + 4, top - lo + 0.4, 1.6], [0, (top - 0.9 + lo - 1) / 2, -d / 2 - 1.1]);
    // Loungers
    for (let i = -2; i <= 2; i += 2) k.box("timber", [0.8, 0.25, 2], [i * 1.6, top + 0.2, d / 2 + 1]);
  });
  return { top, waterY: top - 0.22, lipY: top - 0.32 };
}

export function jetty(k: Kit) {
  const { x, from, to, width, deckY } = estate.jetty;
  const len = from - to;
  k.box("timber", [width, 0.18, len], [x, deckY, (from + to) / 2]);
  k.box("timber", [5, 0.18, 4], [x, deckY, to - 1.6]);
  for (let zz = to - 3; zz <= from; zz += 3) {
    k.post("timberDark", x - width / 2, zz, -5, deckY + 0.05, 0.22);
    k.post("timberDark", x + width / 2, zz, -5, deckY + 0.05, 0.22);
  }
  // Lantern posts every 6 m
  for (let zz = to - 3; zz <= from - 2; zz += 6) {
    k.post("timberDark", x + width / 2, zz, deckY, deckY + 1.6, 0.1);
    k.box("lantern", [0.24, 0.32, 0.24], [x + width / 2, deckY + 1.75, zz]);
  }
}

export function yogaDeck(k: Kit) {
  const { x, z, r } = estate.yoga;
  const g = terrainHeight(x, z);
  k.cyl("timber", r, 0.3, [x, g + 0.5, z], 8);
  k.cyl("stone", r + 0.3, 1.2, [x, g - 0.2, z], 8);
}

export function heroVilla(k: Kit) {
  const v = HERO_VILLA;
  lakeVilla(k, v.x, v.z, v.floorY, v.width, v.depth, v.wallH, 0, true);
}
