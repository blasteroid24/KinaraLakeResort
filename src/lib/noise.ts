/** Compact seeded 2D simplex noise + fbm (CPU side, used once at geometry build time). */

const F2 = 0.5 * (Math.sqrt(3) - 1);
const G2 = (3 - Math.sqrt(3)) / 6;
const GRAD = [
  [1, 1], [-1, 1], [1, -1], [-1, -1],
  [1, 0], [-1, 0], [0, 1], [0, -1],
];

export function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const rand = mulberry32(1307);
const perm = new Uint8Array(512);
{
  const p = Array.from({ length: 256 }, (_, i) => i);
  for (let i = 255; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [p[i], p[j]] = [p[j], p[i]];
  }
  for (let i = 0; i < 512; i++) perm[i] = p[i & 255];
}

/** Returns roughly −1..1. */
export function simplex2(x: number, y: number): number {
  const s = (x + y) * F2;
  const i = Math.floor(x + s);
  const j = Math.floor(y + s);
  const t = (i + j) * G2;
  const x0 = x - (i - t);
  const y0 = y - (j - t);
  const i1 = x0 > y0 ? 1 : 0;
  const j1 = x0 > y0 ? 0 : 1;
  const x1 = x0 - i1 + G2;
  const y1 = y0 - j1 + G2;
  const x2 = x0 - 1 + 2 * G2;
  const y2 = y0 - 1 + 2 * G2;
  const ii = i & 255;
  const jj = j & 255;
  let n = 0;
  let tt = 0.5 - x0 * x0 - y0 * y0;
  if (tt > 0) {
    const g = GRAD[perm[ii + perm[jj]] & 7];
    tt *= tt;
    n += tt * tt * (g[0] * x0 + g[1] * y0);
  }
  tt = 0.5 - x1 * x1 - y1 * y1;
  if (tt > 0) {
    const g = GRAD[perm[ii + i1 + perm[jj + j1]] & 7];
    tt *= tt;
    n += tt * tt * (g[0] * x1 + g[1] * y1);
  }
  tt = 0.5 - x2 * x2 - y2 * y2;
  if (tt > 0) {
    const g = GRAD[perm[ii + 1 + perm[jj + 1]] & 7];
    tt *= tt;
    n += tt * tt * (g[0] * x2 + g[1] * y2);
  }
  return 70 * n;
}

export function fbm(x: number, y: number, octaves = 5): number {
  let a = 0.5;
  let f = 1;
  let sum = 0;
  let norm = 0;
  for (let o = 0; o < octaves; o++) {
    sum += a * simplex2(x * f, y * f);
    norm += a;
    a *= 0.5;
    f *= 2.03;
  }
  return sum / norm;
}

export function ridged(x: number, y: number, octaves = 5): number {
  let a = 0.5;
  let f = 1;
  let sum = 0;
  let norm = 0;
  for (let o = 0; o < octaves; o++) {
    const n = 1 - Math.abs(simplex2(x * f, y * f));
    sum += a * n * n;
    norm += a;
    a *= 0.5;
    f *= 2.1;
  }
  return sum / norm;
}
