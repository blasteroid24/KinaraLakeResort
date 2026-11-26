"use client";

import { useFrame } from "@react-three/fiber";
import { useMemo, useRef } from "react";
import {
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  CylinderGeometry,
  Group,
  InstancedBufferAttribute,
  InstancedMesh,
  Points,
  ShaderMaterial,
} from "three";
import { SECTION_IDS } from "@/data/rail";
import { terrainHeight } from "@/lib/terrain";
import { experienceStore, frame, useExperience } from "@/store/experience";
import { rng } from "../vignettes/parts";

const FINALE = SECTION_IDS.indexOf("finale");
const COUNT = { high: 56, medium: 36, low: 18 } as const;
const STAGGER = 24; // s over which releases are spread (≈ LIFE, so the sky stays evenly filled)
const LIFE = 30; // s before a lantern is recycled from the ground

/**
 * Motion shared by body and halo: released in a stagger from the shore, decks and boats,
 * accelerating gently upward, drifting with the wind toward the mountains, fading high up.
 * `aSeed` = (x, groundY, z, phase); `aRnd` = per-lantern randomness.
 */
const MOTION = /* glsl */ `
  attribute vec4 aSeed;
  attribute float aRnd;
  uniform float uTime, uOn, uStill;
  varying float vAlpha;
  varying float vFlick;
  vec3 lanternPos(out float alpha) {
    float age = uStill > 0.5 ? 3.0 + aSeed.w * 26.0 : uTime - aSeed.w * ${STAGGER.toFixed(1)};
    if (age < 0.0) { alpha = 0.0; return vec3(0.0, -999.0, 0.0); }
    age = mod(age, ${LIFE.toFixed(1)});
    float v = 1.5 + aRnd * 0.8;
    float y = v * (age - 4.0 * (1.0 - exp(-age / 4.0)));
    vec3 p = vec3(aSeed.x, aSeed.y + y, aSeed.z);
    p.x += sin(age * 0.25 + aRnd * 6.283) * 2.0 + age * 0.35;
    p.z -= age * (0.5 + aRnd * 0.4);
    alpha = smoothstep(0.0, 1.5, age) * (1.0 - smoothstep(${(LIFE - 12).toFixed(1)}, ${LIFE.toFixed(1)}, age)) * uOn;
    vFlick = 0.85 + 0.15 * sin(uTime * (5.0 + aRnd * 4.0) + aRnd * 20.0);
    return p;
  }
`;

export function SkyLanterns() {
  const tier = useExperience((s) => s.tier);
  const group = useRef<Group>(null);
  const state = useRef({ on: 0, start: -1, time: 0 });

  const { body, halo, uniforms } = useMemo(() => {
    const n = COUNT[tier];
    const r = rng(2024);
    const seeds = new Float32Array(n * 4);
    const rnd = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      let x: number;
      let z: number;
      const kind = r();
      if (kind < 0.25) {
        // from the villa decks and lawn close to the balcony
        x = (r() - 0.5) * 44;
        z = 22 + r() * 14;
      } else if (kind < 0.7) {
        // from boats on the lake
        x = (r() - 0.5) * 110;
        z = -30 + r() * 65;
      } else {
        // along the far shores
        x = (r() < 0.5 ? -1 : 1) * (55 + r() * 35);
        z = -45 + r() * 70;
      }
      const ground = Math.max(0, terrainHeight(x, z)) + 0.6;
      seeds.set([x, ground, z, i / n + (r() - 0.5) * 0.04], i * 4);
      rnd[i] = r();
    }
    const uniforms = { uTime: { value: 0 }, uOn: { value: 0 }, uStill: { value: 0 } };

    // Paper lantern: tapered open cylinder, brighter toward the flame at the bottom.
    const geo = new CylinderGeometry(0.32, 0.24, 0.62, 8, 1, true);
    const body = new InstancedMesh(
      geo,
      new ShaderMaterial({
        uniforms,
        transparent: true,
        depthWrite: false,
        vertexShader: /* glsl */ `
          ${MOTION}
          varying float vH;
          void main() {
            float a;
            vec3 c = lanternPos(a);
            vAlpha = a;
            vH = position.y / 0.62 + 0.5;
            float s = 0.9 + aRnd * 0.4;
            vec4 mv = viewMatrix * vec4(c + position * s, 1.0);
            gl_Position = projectionMatrix * mv;
          }`,
        fragmentShader: /* glsl */ `
          varying float vAlpha, vFlick, vH;
          void main() {
            if (vAlpha < 0.003) discard;
            vec3 warm = mix(vec3(0.95, 0.42, 0.12), vec3(1.0, 0.72, 0.36), 1.0 - vH);
            gl_FragColor = vec4(warm * (0.95 - vH * 0.35) * vFlick, vAlpha);
            #include <tonemapping_fragment>
            #include <colorspace_fragment>
          }`,
      }),
      n,
    );
    geo.setAttribute("aSeed", new InstancedBufferAttribute(seeds, 4));
    geo.setAttribute("aRnd", new InstancedBufferAttribute(rnd, 1));
    body.frustumCulled = false;

    // Soft halos: one point per lantern, additive.
    const hg = new BufferGeometry();
    hg.setAttribute("position", new BufferAttribute(new Float32Array(n * 3), 3));
    hg.setAttribute("aSeed", new BufferAttribute(seeds, 4));
    hg.setAttribute("aRnd", new BufferAttribute(rnd, 1));
    const halo = new Points(
      hg,
      new ShaderMaterial({
        uniforms: { ...uniforms, uScale: { value: 500 } },
        transparent: true,
        depthWrite: false,
        blending: AdditiveBlending,
        vertexShader: /* glsl */ `
          ${MOTION}
          uniform float uScale;
          void main() {
            float a;
            vec3 c = lanternPos(a);
            vAlpha = a;
            vec4 mv = viewMatrix * vec4(c, 1.0);
            gl_Position = projectionMatrix * mv;
            gl_PointSize = min(260.0, 4.5 * uScale / max(1.0, -mv.z));
          }`,
        fragmentShader: /* glsl */ `
          varying float vAlpha, vFlick;
          void main() {
            float d = length(gl_PointCoord - 0.5) * 2.0;
            float g = exp(-d * d * 4.0) * vAlpha * vFlick * 0.8;
            if (g < 0.003) discard;
            gl_FragColor = vec4(vec3(1.0, 0.62, 0.25) * g, g);
          }`,
      }),
    );
    halo.frustumCulled = false;
    return { body, halo, uniforms };
  }, [tier]);

  useFrame(({ camera, size, gl }, delta) => {
    const s = state.current;
    const dt = Math.min(delta, 0.1);
    const a = frame.anchor;
    const reduced = experienceStore.getState().reducedMotion;
    // Released once the camera is out on the balcony; withdrawn if you scroll back up.
    const want = a > FINALE + 0.2 ? 1 : 0;
    s.on += (want - s.on) * Math.min(1, dt * (want ? 0.8 : 2));
    if (want && s.start < 0) s.start = 0;
    if (!want && s.on < 0.01) {
      s.on = 0;
      s.start = -1;
      s.time = 0;
    }
    if (s.start >= 0) s.time += dt;
    const visible = s.on > 0.005;
    if (group.current) group.current.visible = visible;
    if (!visible) return;
    uniforms.uTime.value = s.time;
    uniforms.uOn.value = s.on;
    uniforms.uStill.value = reduced ? 1 : 0;
    const fov = "fov" in camera ? (camera.fov as number) : 50;
    (halo.material as ShaderMaterial).uniforms.uScale.value =
      (size.height * gl.getPixelRatio()) / (2 * Math.tan((fov * Math.PI) / 360));
  });

  return (
    <group ref={group} visible={false}>
      <primitive object={body} />
      <primitive object={halo} />
    </group>
  );
}
