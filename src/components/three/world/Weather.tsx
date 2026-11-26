"use client";

import { useFrame } from "@react-three/fiber";
import { useMemo } from "react";
import {
  AdditiveBlending,
  Color,
  InstancedBufferAttribute,
  InstancedMesh,
  NormalBlending,
  PlaneGeometry,
  ShaderMaterial,
  Vector3,
} from "three";
import { atmo } from "@/lib/atmosphere";
import { mulberry32 } from "@/lib/noise";
import { TIER } from "@/lib/quality";
import { terrainHeight } from "@/lib/terrain";
import { HERO_VILLA } from "@/data/estate";
import { experienceStore, useExperience } from "@/store/experience";

const V = HERO_VILLA;
// Villa volume incl. roof and deck overhang
const EX_MIN = new Vector3(V.x - V.width / 2 - 0.6, V.floorY - 0.5, V.z - V.depth / 2 - 0.2);
const EX_MAX = new Vector3(V.x + V.width / 2 + 0.6, V.floorY + V.wallH + 3, V.z + V.depth / 2 + 0.6);

/*
 * All weather is animated on the GPU: each instance carries a random seed, and the vertex
 * shader derives its position from time, wrapping inside a box that follows the camera.
 * No per-frame CPU work beyond a few uniforms; one draw call per layer, skipped when its
 * amount is zero.
 */

const common = /* glsl */ `
attribute vec4 aSeed;
uniform float uTime;
uniform vec3 uCam;
uniform vec3 uBox;
uniform float uAmount;
varying float vAlpha;
varying vec2 vUv;
uniform vec3 uExMin;
uniform vec3 uExMax;
vec3 wrapAround(vec3 p) { return uCam + mod(p - uCam + uBox * 0.5, uBox) - uBox * 0.5; }
// 0 inside the excluded volume (the hero villa: no rain indoors), 1 elsewhere
float outside(vec3 c) {
  vec3 inside = step(uExMin, c) * step(c, uExMax);
  return 1.0 - inside.x * inside.y * inside.z;
}
float edgeFade(vec3 c) {
  vec3 d = abs(c - uCam) / (uBox * 0.5);
  return 1.0 - smoothstep(0.7, 1.0, max(max(d.x, d.y), d.z));
}
`;

const rainVertex = /* glsl */ `
${common}
uniform float uWind;
void main() {
  vUv = uv;
  vec3 p = aSeed.xyz * uBox;
  float speed = 26.0 * (0.8 + 0.4 * aSeed.w);
  p.y -= uTime * speed;
  p.x += uTime * uWind;
  vec3 c = wrapAround(p);
  vec3 toCam = normalize(vec3(cameraPosition.x - c.x, 0.0, cameraPosition.z - c.z) + 1e-4);
  vec3 right = vec3(toCam.z, 0.0, -toCam.x);
  float len = 0.9 + aSeed.w * 0.6;
  vec3 wp = c + right * position.x * 0.035 + vec3(uWind / speed * len, len, 0.0) * position.y;
  vAlpha = uAmount * edgeFade(c) * smoothstep(0.0, 1.5, distance(c, cameraPosition)) * outside(c);
  gl_Position = projectionMatrix * viewMatrix * vec4(wp, 1.0);
}`;

const leafVertex = /* glsl */ `
${common}
varying float vTint;
void main() {
  vUv = uv;
  vTint = aSeed.w;
  vec3 p = aSeed.xyz * uBox;
  float t = uTime * (0.6 + aSeed.w * 0.5);
  p.y -= t * 1.6;
  p.x += sin(t * 0.9 + aSeed.x * 20.0) * 2.2 + uTime * 0.8;
  p.z += cos(t * 0.7 + aSeed.z * 20.0) * 1.6;
  vec3 c = wrapAround(p);
  float a = t * (1.5 + aSeed.y * 2.0);
  // Tumble: rotate in-plane and squash one axis as the leaf flips
  vec2 q = position.xy * vec2(abs(cos(a * 0.7)) * 0.9 + 0.1, 1.0);
  q = mat2(cos(a), -sin(a), sin(a), cos(a)) * q;
  vec3 right = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]);
  vec3 up = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
  vec3 wp = c + (right * q.x + up * q.y) * 0.32;
  vAlpha = uAmount * edgeFade(c) * outside(c);
  gl_Position = projectionMatrix * viewMatrix * vec4(wp, 1.0);
}`;

const sparkVertex = /* glsl */ `
${common}
uniform float uSize;
uniform float uDrift;
uniform float uWrap;
attribute vec3 aBase;
varying float vTwinkle;
void main() {
  vUv = uv;
  float t = uTime * (0.25 + aSeed.w * 0.3);
  vec3 c = aBase + vec3(sin(t + aSeed.x * 30.0), sin(t * 1.3 + aSeed.y * 30.0) * 0.6, cos(t * 0.8 + aSeed.z * 30.0)) * uDrift;
  if (uWrap > 0.5) c = wrapAround(aSeed.xyz * uBox + vec3(sin(t), cos(t * 0.7), sin(t * 0.5)) * uDrift);
  vTwinkle = 0.55 + 0.45 * sin(uTime * (1.5 + aSeed.w * 2.5) + aSeed.x * 40.0);
  vec3 right = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]);
  vec3 up = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
  vec3 wp = c + (right * position.x + up * position.y) * uSize;
  vAlpha = uAmount * (uWrap > 0.5 ? edgeFade(c) * smoothstep(0.4, 3.0, distance(c, cameraPosition)) : 1.0);
  gl_Position = projectionMatrix * viewMatrix * vec4(wp, 1.0);
}`;

const rainFragment = /* glsl */ `
uniform vec3 uColor;
varying float vAlpha;
varying vec2 vUv;
void main() {
  float a = vAlpha * smoothstep(0.0, 0.4, vUv.y) * (1.0 - smoothstep(0.6, 1.0, vUv.y)) * (1.0 - abs(vUv.x - 0.5) * 2.0);
  if (a < 0.004) discard;
  gl_FragColor = vec4(uColor, a * 0.55);
  #include <colorspace_fragment>
}`;

const leafFragment = /* glsl */ `
uniform vec3 uColorA;
uniform vec3 uColorB;
varying float vAlpha;
varying vec2 vUv;
varying float vTint;
void main() {
  vec2 p = vUv - 0.5;
  // Almond leaf silhouette
  float d = abs(p.x) * 2.0 + p.y * p.y * 3.2;
  if (d > 0.62 || vAlpha < 0.01) discard;
  vec3 col = mix(uColorA, uColorB, vTint) * (0.85 + 0.3 * step(0.0, p.x));
  gl_FragColor = vec4(col, vAlpha);
  #include <colorspace_fragment>
}`;

const sparkFragment = /* glsl */ `
uniform vec3 uColor;
varying float vAlpha;
varying vec2 vUv;
varying float vTwinkle;
void main() {
  float r = length(vUv - 0.5) * 2.0;
  float a = vAlpha * vTwinkle * pow(max(0.0, 1.0 - r), 2.2);
  if (a < 0.004) discard;
  gl_FragColor = vec4(uColor * (1.0 + (1.0 - r) * 1.5), a);
  #include <colorspace_fragment>
}`;

function layer(count: number, seed: number, vertex: string, fragment: string, uniforms: Record<string, { value: unknown }>, additive: boolean, base?: Float32Array) {
  const g = new PlaneGeometry(1, 1);
  g.translate(0, 0.5, 0);
  const rand = mulberry32(seed);
  const seeds = new Float32Array(count * 4);
  for (let i = 0; i < seeds.length; i++) seeds[i] = rand();
  g.setAttribute("aSeed", new InstancedBufferAttribute(seeds, 4));
  if (base) g.setAttribute("aBase", new InstancedBufferAttribute(base, 3));
  const mat = new ShaderMaterial({
    vertexShader: vertex,
    fragmentShader: fragment,
    transparent: true,
    depthWrite: false,
    blending: additive ? AdditiveBlending : NormalBlending,
    uniforms: {
      uTime: { value: 0 },
      uCam: { value: new Vector3() },
      uBox: { value: new Vector3(60, 34, 60) },
      uAmount: { value: 0 },
      uExMin: { value: EX_MIN },
      uExMax: { value: EX_MAX },
      ...uniforms,
    },
  });
  const mesh = new InstancedMesh(g, mat, count);
  mesh.frustumCulled = false;
  mesh.renderOrder = 6;
  return mesh;
}

/** Fireflies live on the estate lawns, a little above the ground. */
function fireflyBases(count: number) {
  const rand = mulberry32(919);
  const out = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    const x = -70 + rand() * 130;
    const z = 66 + rand() * 30;
    out.set([x, Math.max(0.4, terrainHeight(x, z)) + 0.6 + rand() * 2.8, z], i * 3);
  }
  return out;
}

export function Weather() {
  const tier = useExperience((s) => s.tier);
  const reduced = useExperience((s) => s.reducedMotion);
  const k = TIER[tier].particles;

  const layers = useMemo(() => {
    const rain = layer(Math.round(3200 * k), 5, rainVertex, rainFragment, { uColor: { value: new Color("#cfd9de") }, uWind: { value: 3 } }, false);
    (rain.material as ShaderMaterial).uniforms.uBox.value.set(70, 36, 70);
    const leaves = layer(
      Math.round(320 * k),
      6,
      leafVertex,
      leafFragment,
      { uColorA: { value: new Color("#c7782f") }, uColorB: { value: new Color("#8f4a24") } },
      false,
    );
    (leaves.material as ShaderMaterial).uniforms.uBox.value.set(50, 26, 50);
    const fireflyCount = Math.round(170 * Math.max(0.5, k));
    const fireflies = layer(
      fireflyCount,
      7,
      sparkVertex,
      sparkFragment,
      { uColor: { value: new Color("#d8ff9a") }, uSize: { value: 0.55 }, uDrift: { value: 1.4 }, uWrap: { value: 0 } },
      true,
      fireflyBases(fireflyCount),
    );
    const dustCount = Math.round(260 * k);
    const dust = layer(
      dustCount,
      8,
      sparkVertex,
      sparkFragment,
      { uColor: { value: new Color("#fff3da") }, uSize: { value: 0.06 }, uDrift: { value: 0.6 }, uWrap: { value: 1 } },
      true,
      new Float32Array(dustCount * 3),
    );
    (dust.material as ShaderMaterial).uniforms.uBox.value.set(16, 8, 16);
    return { rain, leaves, fireflies, dust };
  }, [k]);

  useFrame(({ clock, camera }) => {
    const t = clock.elapsedTime;
    const off = reduced || experienceStore.getState().reducedMotion;
    const night = Math.min(1, Math.max(0, (atmo.time - 1.4) / 0.8));
    const amounts = {
      rain: off ? 0 : atmo.rain,
      leaves: off ? 0 : atmo.leaves * 0.9,
      fireflies: off ? 0 : atmo.fireflies * night,
      dust: off ? 0 : (1 - atmo.rain) * atmo.envIntensity * 0.35,
    };
    for (const [key, mesh] of Object.entries(layers)) {
      const u = (mesh.material as ShaderMaterial).uniforms;
      const a = amounts[key as keyof typeof amounts];
      mesh.visible = a > 0.01;
      if (!mesh.visible) continue;
      u.uTime.value = t;
      u.uAmount.value = a;
      u.uCam.value.copy(camera.position);
    }
  });

  return (
    <>
      <primitive object={layers.rain} />
      <primitive object={layers.leaves} />
      <primitive object={layers.fireflies} />
      <primitive object={layers.dust} />
    </>
  );
}
