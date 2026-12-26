"use client";

import { useFrame, useThree } from "@react-three/fiber";
import { easing } from "maath";
import { useEffect, useMemo } from "react";
import { FogExp2 } from "three";
import { SEASON_KEYS, atmo, computeAtmosphere, type SeasonWeights } from "@/lib/atmosphere";
import { experienceStore, frame } from "@/store/experience";

const weights: SeasonWeights = { summer: 1, monsoon: 0, winter: 0 };
const time = { v: 0.45 };

const DAY_VARS = {
  "--page-bg": "#eef1ee",
  "--page-fg": "#0f2a28",
  "--page-muted": "rgb(15 42 40 / 0.72)",
  "--page-line": "rgb(15 42 40 / 0.22)",
  "--scrim": "rgb(238 241 238 / 0.88)",
  "--scrim-strong": "rgb(238 241 238 / 0.93)",
};
const NIGHT_VARS = {
  "--page-bg": "#0c1420",
  "--page-fg": "#f3efe6",
  "--page-muted": "rgb(243 239 230 / 0.74)",
  "--page-line": "rgb(243 239 230 / 0.24)",
  "--scrim": "rgb(10 18 28 / 0.74)",
  "--scrim-strong": "rgb(10 18 28 / 0.86)",
};

/**
 * Damps season + time toward their targets and computes the shared `atmo` palette once per
 * frame. Also flips page text colours (with hysteresis) so HTML stays readable at dusk/night.
 */
export function AtmosphereController() {
  const scene = useThree((s) => s.scene);
  const fog = useMemo(() => new FogExp2("#cfdfe2", 0.002), []);
  useEffect(() => {
    scene.fog = fog;
    time.v = frame.scrollTime;
    const s = experienceStore.getState().season;
    SEASON_KEYS.forEach((k) => (weights[k] = k === s ? 1 : 0));
    return () => {
      scene.fog = null;
    };
  }, [scene, fog]);

  const nightFlag = useMemo(() => ({ v: -1 }), []);

  useFrame(({ camera }, delta) => {
    const dt = Math.min(delta, 0.1);
    const s = experienceStore.getState();
    const target = s.timeOverride ? s.timeOfDay : frame.scrollTime;
    if (s.reducedMotion) time.v = target;
    else easing.damp(time, "v", target, 0.9, dt);
    SEASON_KEYS.forEach((k) => {
      if (s.reducedMotion) weights[k] = k === s.season ? 1 : 0;
      else easing.damp(weights, k, k === s.season ? 1 : 0, 1.3, dt);
    });
    computeAtmosphere(time.v, weights);
    frame.night = atmo.night;
    frame.rain = atmo.rain;
    frame.glow = atmo.glow;
    frame.fireflies = atmo.fireflies;

    fog.color.copy(atmo.fog);
    // Thinner fog when flying high: distances are larger up there, and the hero needs clarity.
    const altitude = Math.min(1, Math.max(0, (camera.position.y - 40) / 200));
    fog.density = atmo.fogDensity * (1 - 0.25 * altitude);
    scene.environmentIntensity = atmo.envIntensity;

    // Hysteresis so text colour doesn't flicker around the threshold.
    const n = nightFlag.v;
    const next = n === 1 ? (atmo.night < 0.4 ? 0 : 1) : atmo.night > 0.6 ? 1 : 0;
    if (next !== n) {
      nightFlag.v = next;
      const root = document.documentElement;
      const vars = next ? NIGHT_VARS : DAY_VARS;
      for (const [k, v] of Object.entries(vars)) root.style.setProperty(k, v);
      root.dataset.night = next ? "true" : "false";
    }
  });

  return null;
}
