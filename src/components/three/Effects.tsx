"use client";

import { useFrame } from "@react-three/fiber";
import { Bloom, EffectComposer, SMAA, ToneMapping, Vignette } from "@react-three/postprocessing";
import { type BloomEffect, ToneMappingMode } from "postprocessing";
import { useRef } from "react";
import { HalfFloatType } from "three";
import { TIER } from "@/lib/quality";
import { frame, useExperience } from "@/store/experience";
import { MainRender } from "./vignettes/Vignettes";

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
 * real HDR highlights and ACES is applied once, after it.
 * DOF is left out: the rail moves focus distance constantly and a soft background fought the
 * text panels. Noise is the CSS grain layer, which costs nothing on the GPU.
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
        <Vignette offset={0.35} darkness={0.32} />
      </EffectComposer>
    );
  return (
    <EffectComposer multisampling={0} frameBufferType={HalfFloatType} renderPriority={1}>
      <NightBloom peak={1} />
      <ToneMapping mode={ToneMappingMode.ACES_FILMIC} />
      <Vignette offset={0.35} darkness={0.32} />
      <SMAA />
    </EffectComposer>
  );
}
