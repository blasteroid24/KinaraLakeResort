import { Color } from "three";
import type { SeasonId } from "@/data/site";

/**
 * Season × time-of-day palette. Time is continuous: 0 dawn · 1 day · 2 dusk · 3 night.
 * `computeAtmosphere` blends the four time keyframes, then applies season weights,
 * writing into the shared mutable `atmo` object (no allocations per frame).
 */

interface TimeKey {
  skyTop: string;
  skyHorizon: string;
  fog: string;
  sun: string;
  sunIntensity: number;
  sunElevation: number; // degrees
  sunAzimuth: number; // degrees, 0 = north (−z), 90 = east (+x)
  hemiSky: string;
  hemiGround: string;
  hemiIntensity: number;
  waterShallow: string;
  waterDeep: string;
  glow: number; // window / lantern emissive 0..1
  stars: number;
  envIntensity: number;
}

const TIMES: TimeKey[] = [
  // dawn
  {
    skyTop: "#8fa6c4", skyHorizon: "#f2c9a8", fog: "#d9c7bb", sun: "#ffc08a",
    sunIntensity: 1.6, sunElevation: 9, sunAzimuth: 112,
    hemiSky: "#c9d3e6", hemiGround: "#5a5048", hemiIntensity: 0.55,
    waterShallow: "#5f8a8a", waterDeep: "#173f46", glow: 0.35, stars: 0.05, envIntensity: 0.55,
  },
  // day
  {
    skyTop: "#5f9ccc", skyHorizon: "#d7e8ee", fog: "#cfdfe2", sun: "#fff3df",
    sunIntensity: 2.6, sunElevation: 52, sunAzimuth: 160,
    hemiSky: "#dcebf5", hemiGround: "#4c5a3c", hemiIntensity: 0.8,
    waterShallow: "#3f9a92", waterDeep: "#0f3b3a", glow: 0, stars: 0, envIntensity: 0.9,
  },
  // dusk
  {
    skyTop: "#3e4a78", skyHorizon: "#f0a46a", fog: "#b98b7c", sun: "#ff9a52",
    sunIntensity: 1.5, sunElevation: 5, sunAzimuth: 250,
    hemiSky: "#a99bc0", hemiGround: "#3a2f2c", hemiIntensity: 0.45,
    waterShallow: "#5b6f7a", waterDeep: "#1a2a3a", glow: 0.85, stars: 0.12, envIntensity: 0.45,
  },
  // night
  {
    skyTop: "#070d1c", skyHorizon: "#1d2a45", fog: "#141d2e", sun: "#9db4ff",
    sunIntensity: 0.55, sunElevation: 38, sunAzimuth: 300,
    hemiSky: "#2b3b5e", hemiGround: "#0d0f14", hemiIntensity: 0.36,
    waterShallow: "#1d3340", waterDeep: "#060d16", glow: 1, stars: 1, envIntensity: 0.18,
  },
];

interface SeasonMod {
  tint: string; // colour pulled into sky/fog
  tintAmount: number;
  fogDensity: number;
  sunMul: number;
  rain: number;
  mist: number;
  leaves: number;
  fireflies: number;
  foliage: string;
  pine: string;
  grass: string;
  cloudCover: number;
}

const SEASONS: Record<SeasonId, SeasonMod> = {
  summer: {
    tint: "#ffffff", tintAmount: 0, fogDensity: 0.0011, sunMul: 1, rain: 0, mist: 0.35,
    leaves: 0, fireflies: 1, foliage: "#6f9a4c", pine: "#2f5a3a", grass: "#7fa257", cloudCover: 0.45,
  },
  monsoon: {
    tint: "#7d8c92", tintAmount: 0.42, fogDensity: 0.0024, sunMul: 0.45, rain: 1, mist: 0.75,
    leaves: 0, fireflies: 0.2, foliage: "#3f8a45", pine: "#1f4d36", grass: "#4f8f46", cloudCover: 0.85,
  },
  winter: {
    tint: "#dfe5ea", tintAmount: 0.28, fogDensity: 0.0019, sunMul: 0.7, rain: 0, mist: 1,
    leaves: 1, fireflies: 0, foliage: "#b0894a", pine: "#3b5446", grass: "#9a9a6c", cloudCover: 0.6,
  },
};

const toColors = <T extends object>(o: T) => {
  const out: Record<string, Color | number> = {};
  for (const [k, v] of Object.entries(o)) out[k] = typeof v === "string" ? new Color(v) : v;
  return out;
};
const TIME_C = TIMES.map(toColors);
const SEASON_C = Object.fromEntries(
  Object.entries(SEASONS).map(([k, v]) => [k, toColors(v)]),
) as Record<SeasonId, Record<string, Color | number>>;

export const atmo = {
  time: 1,
  skyTop: new Color(),
  skyHorizon: new Color(),
  fog: new Color(),
  sun: new Color(),
  sunIntensity: 1,
  sunElevation: 45,
  sunAzimuth: 160,
  hemiSky: new Color(),
  hemiGround: new Color(),
  hemiIntensity: 0.6,
  waterShallow: new Color(),
  waterDeep: new Color(),
  glow: 0,
  stars: 0,
  envIntensity: 1,
  fogDensity: 0.002,
  rain: 0,
  mist: 0.4,
  leaves: 0,
  fireflies: 0,
  foliage: new Color(),
  pine: new Color(),
  grass: new Color(),
  cloudCover: 0.5,
  /** 0 = light page (dark text), 1 = dark page (light text). */
  night: 0,
};

export type SeasonWeights = Record<SeasonId, number>;
export const SEASON_KEYS: SeasonId[] = ["summer", "monsoon", "winter"];

const tmp = new Color();
const tmp2 = new Color();
const ss = (t: number) => t * t * (3 - 2 * t);

const colorKeys = [
  "skyTop", "skyHorizon", "fog", "sun", "hemiSky", "hemiGround", "waterShallow", "waterDeep",
] as const;
const numKeys = [
  "sunIntensity", "sunElevation", "sunAzimuth", "hemiIntensity", "glow", "stars", "envIntensity",
] as const;
const seasonColorKeys = ["foliage", "pine", "grass"] as const;
const seasonNumKeys = ["fogDensity", "rain", "mist", "leaves", "fireflies", "cloudCover"] as const;

export function computeAtmosphere(time: number, w: SeasonWeights) {
  const t = Math.min(3, Math.max(0, time));
  const i = Math.min(2, Math.floor(t));
  const f = ss(t - i);
  const a = TIME_C[i];
  const b = TIME_C[i + 1];
  atmo.time = t;

  for (const k of colorKeys) atmo[k].copy(a[k] as Color).lerp(b[k] as Color, f);
  for (const k of numKeys) atmo[k] = (a[k] as number) + ((b[k] as number) - (a[k] as number)) * f;

  // Season blend
  const total = w.summer + w.monsoon + w.winter || 1;
  for (const k of seasonColorKeys) atmo[k].setRGB(0, 0, 0);
  for (const k of seasonNumKeys) atmo[k] = 0;
  let sunMul = 0;
  let tintAmount = 0;
  const tint = tmp.setRGB(0, 0, 0);
  SEASON_KEYS.forEach((s) => {
    const wt = w[s] / total;
    const m = SEASON_C[s];
    for (const k of seasonColorKeys) {
      const c = m[k] as Color;
      atmo[k].r += c.r * wt;
      atmo[k].g += c.g * wt;
      atmo[k].b += c.b * wt;
    }
    for (const k of seasonNumKeys) atmo[k] += (m[k] as number) * wt;
    sunMul += (m.sunMul as number) * wt;
    tintAmount += (m.tintAmount as number) * wt;
    tint.r += (m.tint as Color).r * wt;
    tint.g += (m.tint as Color).g * wt;
    tint.b += (m.tint as Color).b * wt;
  });

  // Season tint pulls sky, fog and water toward a cooler / paler palette.
  // At night the tint is darkened so monsoon nights stay dark.
  const darkness = 1 - atmo.envIntensity;
  const nightTint = tmp2.copy(tint).multiplyScalar(Math.max(0.15, 1 - darkness * 1.1));
  atmo.skyTop.lerp(nightTint, Math.min(1, tintAmount * 1.5));
  atmo.skyHorizon.lerp(nightTint, Math.min(1, tintAmount * 1.2));
  atmo.fog.lerp(nightTint, tintAmount);
  atmo.waterShallow.lerp(nightTint, tintAmount * 0.75);
  atmo.waterDeep.lerp(nightTint.multiplyScalar(0.35), tintAmount * 0.5);
  atmo.sunIntensity *= sunMul;
  // Winter sun sits lower in the sky
  atmo.sunElevation *= 1 - 0.35 * (w.winter / total);
  // Night thickens fog slightly
  atmo.fogDensity *= 1 + 0.25 * atmo.stars;

  atmo.night = ss(Math.min(1, Math.max(0, (t - 1.45) / 0.6)));
  return atmo;
}
