import type { QualityTier } from "@/store/experience";

export function hasWebGL(): boolean {
  try {
    if (new URLSearchParams(window.location.search).has("nogl")) return false;
    const c = document.createElement("canvas");
    return !!(c.getContext("webgl2") || c.getContext("webgl"));
  } catch {
    return false;
  }
}

function rendererString(): string {
  try {
    const gl = document.createElement("canvas").getContext("webgl");
    if (!gl) return "";
    const ext = gl.getExtension("WEBGL_debug_renderer_info");
    const s = ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER);
    gl.getExtension("WEBGL_lose_context")?.loseContext();
    return String(s ?? "");
  } catch {
    return "";
  }
}

/** First guess from device signals; the in-scene PerformanceMonitor refines it downward. */
export function detectTier(): QualityTier {
  const forced = new URLSearchParams(window.location.search).get("tier");
  if (forced === "high" || forced === "medium" || forced === "low") return forced;

  const nav = navigator as Navigator & { deviceMemory?: number };
  const memory = nav.deviceMemory ?? 8;
  const cores = nav.hardwareConcurrency ?? 4;
  const coarse = window.matchMedia("(pointer: coarse)").matches;
  const renderer = rendererString();

  if (/SwiftShader|llvmpipe|Software|Mali-4|Mali-T|Adreno \(TM\) [3-5]\d\d|PowerVR SGX/i.test(renderer))
    return "low";
  if (coarse) return memory <= 4 || cores <= 4 ? "low" : "medium";
  if (memory >= 8 && cores >= 8) return "high";
  return "medium";
}

export const TIER = {
  high: {
    dpr: [1, 2] as [number, number],
    trees: 950,
    shrubs: 420,
    grass: 6500,
    reeds: 420,
    rocks: 240,
    particles: 1,
    post: "full",
    shadows: true,
    water: "full",
    terrainSeg: 260,
  },
  medium: {
    dpr: [1, 1.5] as [number, number],
    trees: 520,
    shrubs: 240,
    grass: 3400,
    reeds: 260,
    rocks: 150,
    particles: 0.5,
    post: "lite",
    shadows: true,
    water: "full",
    terrainSeg: 192,
  },
  low: {
    dpr: [1, 1] as [number, number],
    trees: 240,
    shrubs: 90,
    grass: 1200,
    reeds: 110,
    rocks: 80,
    particles: 0.2,
    post: "none",
    shadows: false,
    water: "flat",
    terrainSeg: 128,
  },
} as const;

/** Post-processing mode for a tier; `?nopost` forces the plain render for A/B comparison. */
export const postMode = (t: QualityTier): "full" | "lite" | "none" =>
  new URLSearchParams(window.location.search).has("nopost") ? "none" : TIER[t].post;

export const downgrade = (t: QualityTier): QualityTier =>
  t === "high" ? "medium" : "low";
