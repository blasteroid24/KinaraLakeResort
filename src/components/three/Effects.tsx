"use client";

import { useFrame } from "@react-three/fiber";
import { Bloom, EffectComposer, SMAA, ToneMapping, Vignette } from "@react-three/postprocessing";
import { type BloomEffect, BlendFunction, Effect, ToneMappingMode } from "postprocessing";
import { useEffect, useMemo, useRef } from "react";
import { Color, HalfFloatType, Uniform } from "three";
import { atmo } from "@/lib/atmosphere";
import { TIER } from "@/lib/quality";
import { frame, useExperience } from "@/store/experience";
import { MainRender } from "./vignettes/Vignettes";

const gradeFragment = /* glsl */ `
uniform vec3 uShadowTint;
uniform vec3 uHighlightTint;
uniform float uSat;
uniform float uContrast;
uniform float uFade;

void mainImage(const in vec4 inputColor, const in vec2 uv, out vec4 outputColor) {
  vec3 c = max(inputColor.rgb, vec3(0.0));
  float lum = dot(c, vec3(0.2126, 0.7152, 0.0722));

  // Subtle filmic split-tone: cool/teal shadows, warm golden highlights
  float shW = pow(clamp(1.0 - lum, 0.0, 1.0), 1.8);
  float hiW = pow(clamp(lum, 0.0, 1.0), 1.4);
  c *= mix(vec3(1.0), uShadowTint, shW * 0.24);
  c *= mix(vec3(1.0), uHighlightTint, hiW * 0.20);

  // Gentle saturation trim
  lum = dot(c, vec3(0.2126, 0.7152, 0.0722));
  c = mix(vec3(lum), c, uSat);

  // Mild S-curve contrast around mid-grey + faint lifted-black film toe
  c = (c - 0.5) * uContrast + 0.5;
  c = mix(vec3(uFade), c, 1.0 - uFade * 0.65);

  outputColor = vec4(clamp(c, 0.0, 1.0), inputColor.a);
}
`;

// Time-of-day cinematic LUT keyframes (0 dawn · 1 day · 2 dusk · 3 night)
const GRADE_KEYS = [
  // dawn: crisp slate-blue shadows, pale apricot highlights
  { sh: new Color("#88a4c2"), hi: new Color("#ffdbb8"), sat: 1.04, con: 1.04, fade: 0.018 },
  // day: clean editorial emerald/ivory with restrained warmth
  { sh: new Color("#91aba8"), hi: new Color("#fff5e6"), sat: 1.05, con: 1.03, fade: 0.010 },
  // dusk: warm Kodak amber highlights, cool teal-plum shadows
  { sh: new Color("#6d7aa8"), hi: new Color("#ffbe82"), sat: 1.12, con: 1.07, fade: 0.020 },
  // night: deep indigo-cyan cinema shadows keeping warm lanterns vibrant
  { sh: new Color("#5b74a8"), hi: new Color("#ffdfb5"), sat: 1.02, con: 1.05, fade: 0.024 },
];
const _sh = new Color();
const _hi = new Color();

class KinaraGradeEffect extends Effect {
  constructor() {
    super("KinaraGradeEffect", gradeFragment, {
      blendFunction: BlendFunction.NORMAL,
      uniforms: new Map<string, Uniform<unknown>>([
        ["uShadowTint", new Uniform(new Color("#91aba8"))],
        ["uHighlightTint", new Uniform(new Color("#fff5e6"))],
        ["uSat", new Uniform(1.05)],
        ["uContrast", new Uniform(1.03)],
        ["uFade", new Uniform(0.012)],
      ]),
    });
  }
}

/** Time-of-day & weather cinematic color grade running cleanly after ACES tone mapping. */
function FilmGrade() {
  const effect = useMemo(() => new KinaraGradeEffect(), []);
  useEffect(() => () => { effect.dispose(); }, [effect]);

  useFrame(() => {
    const t = Math.min(3, Math.max(0, atmo.time));
    const i = Math.min(2, Math.floor(t));
    const f = t - i;
    const s = f * f * (3 - 2 * f);
    const a = GRADE_KEYS[i];
    const b = GRADE_KEYS[i + 1];

    _sh.copy(a.sh).lerp(b.sh, s);
    _hi.copy(a.hi).lerp(b.hi, s);
    // Monsoon softly cools & desaturates without flattening pine greens
    const rain = atmo.rain;
    const sat = (a.sat + (b.sat - a.sat) * s) * (1 - rain * 0.14);
    const con = (a.con + (b.con - a.con) * s) * (1 - rain * 0.03);
    const fade = a.fade + (b.fade - a.fade) * s + rain * 0.012;

    const u = effect.uniforms;
    (u.get("uShadowTint")!.value as Color).copy(_sh);
    (u.get("uHighlightTint")!.value as Color).copy(_hi);
    u.get("uSat")!.value = sat;
    u.get("uContrast")!.value = con;
    u.get("uFade")!.value = fade;
  });

  return <primitive object={effect} dispose={null} />;
}

/** Bloom follows the light: almost none in the hazy daylight (it fogs the bright mist), full
 *  glow on windows, lanterns and the low sun from dusk on. */
function NightBloom({ peak }: { peak: number }) {
  const ref = useRef<BloomEffect>(null);
  useFrame(() => {
    const b = ref.current;
    if (!b) return;
    const n = Math.min(1, Math.max(0, frame.night * 1.25));
    b.intensity = peak * (0.08 + 0.92 * n);
    b.luminanceMaterial.threshold = 0.95 - 0.25 * n;
  });
  // 5 MIP levels (default 8): the glow is still wide, and it saves 6 passes a frame.
  return (
    <Bloom ref={ref} mipmapBlur levels={5} intensity={peak} luminanceThreshold={0.9} luminanceSmoothing={0.25} radius={0.72} />
  );
}

/**
 * Final image, per quality tier. The composer takes over the render loop at priority 1 (as
 * MainRender does without post), so the vignettes still draw on top at priority 2.
 *
 * The scene renders into a half-float target, where three skips tone mapping, so bloom sees
 * real HDR highlights and ACES is applied once, after it. FilmGrade runs right after ACES
 * in display space for predictable split-toning across all 4 times of day & monsoon.
 *
 * `?nopost` forces the plain render for A/B comparison.
 */
export function Effects() {
  const tier = useExperience((s) => s.tier);
  const post =
    typeof window !== "undefined" && new URLSearchParams(window.location.search).has("nopost")
      ? "none"
      : TIER[tier].post;

  if (post === "none") return <MainRender />;
  if (post === "lite")
    return (
      <EffectComposer multisampling={0} frameBufferType={HalfFloatType} renderPriority={1}>
        <NightBloom peak={0.8} />
        <ToneMapping mode={ToneMappingMode.ACES_FILMIC} />
        <FilmGrade />
        <Vignette offset={0.35} darkness={0.32} />
      </EffectComposer>
    );
  return (
    <EffectComposer multisampling={0} frameBufferType={HalfFloatType} renderPriority={1}>
      <NightBloom peak={1} />
      <ToneMapping mode={ToneMappingMode.ACES_FILMIC} />
      <FilmGrade />
      <Vignette offset={0.35} darkness={0.32} />
      <SMAA />
    </EffectComposer>
  );
}
