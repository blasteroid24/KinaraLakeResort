"use client";

import { useFrame } from "@react-three/fiber";
import { useMemo } from "react";
import { Color, PlaneGeometry, ShaderMaterial, UniformsLib, UniformsUtils, Vector3, Vector4 } from "three";
import { atmo } from "@/lib/atmosphere";
import { LAKE } from "@/lib/terrain";
import { glslNoise } from "@/shaders/noise";
import { useExperience } from "@/store/experience";
import { sunDirection } from "./sun";

export const MAX_RINGS = 6;
/** Ring ripples written by the boat: xy = position, z = start time, w = strength. */
export const ripples = Array.from({ length: MAX_RINGS }, () => new Vector4(0, 0, -100, 0));
let ringCursor = 0;
export function addRipple(x: number, z: number, t: number, strength = 1) {
  ripples[ringCursor].set(x, z, t, strength);
  ringCursor = (ringCursor + 1) % MAX_RINGS;
}

const vertex = /* glsl */ `
varying vec3 vWorld;
#include <fog_pars_vertex>
void main() {
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vWorld = wp.xyz;
  vec4 mvPosition = viewMatrix * wp;
  gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}`;

const fragment = /* glsl */ `
uniform float uTime;
uniform float uRain;
uniform float uFlat;
uniform float uGlow;
uniform vec3 uShallow;
uniform vec3 uDeep;
uniform vec3 uSkyTop;
uniform vec3 uSkyHorizon;
uniform vec3 uSunColor;
uniform float uSunIntensity;
uniform vec3 uSunDir;
uniform vec2 uLake;
uniform vec4 uRings[${MAX_RINGS}];
varying vec3 vWorld;
#include <fog_pars_fragment>
${glslNoise}

vec2 waves(vec2 p, float t) {
  vec2 g = vec2(0.0);
  // Directional swells (analytic gradients)
  vec2 d1 = normalize(vec2(0.8, 0.6));
  vec2 d2 = normalize(vec2(-0.4, 0.9));
  vec2 d3 = normalize(vec2(0.95, -0.3));
  g += d1 * cos(dot(p, d1) * 0.55 + t * 0.9) * 0.06;
  g += d2 * cos(dot(p, d2) * 0.9 + t * 1.3) * 0.04;
  g += d3 * cos(dot(p, d3) * 1.7 + t * 1.9) * 0.025;
  // Soft noise ripples
  vec2 q = p * 0.35 + vec2(t * 0.08, -t * 0.05);
  float e = 0.15;
  float n0 = fbm3(q);
  g += vec2(fbm3(q + vec2(e, 0.0)) - n0, fbm3(q + vec2(0.0, e)) - n0) / e * 0.06;
  return g;
}

vec2 rain(vec2 p, float t) {
  vec2 g = vec2(0.0);
  for (int k = 0; k < 2; k++) {
    vec2 cp = p * (1.6 + float(k) * 0.9) + float(k) * 7.3;
    vec2 cell = floor(cp);
    vec2 f = fract(cp) - 0.5;
    float r = hash12(cell);
    vec2 o = vec2(hash12(cell + 1.7), hash12(cell + 9.1)) - 0.5;
    float ph = fract(t * (0.9 + r * 0.6) + r);
    vec2 dv = f - o * 0.6;
    float d = length(dv);
    float ring = sin((d - ph * 0.5) * 40.0) * smoothstep(0.5, 0.0, d) * (1.0 - ph) * smoothstep(0.0, 0.05, ph);
    g += normalize(dv + 1e-4) * ring * 0.35;
  }
  return g;
}

void main() {
  vec2 p = vWorld.xz;
  float e = length(p / uLake);
  vec2 g = vec2(0.0);
  if (uFlat < 0.5) {
    g += waves(p, uTime);
    g += rain(p, uTime) * uRain;
    for (int i = 0; i < ${MAX_RINGS}; i++) {
      vec4 r = uRings[i];
      float age = uTime - r.z;
      if (age < 0.0 || age > 9.0) continue;
      vec2 dv = p - r.xy;
      float d = length(dv);
      float rad = age * 2.4;
      float w = exp(-abs(d - rad) * 1.2) * exp(-age * 0.45) * r.w;
      g += normalize(dv + 1e-4) * sin((d - rad) * 5.0) * w * 0.35;
    }
  } else {
    g += vec2(sin(p.x * 0.4 + uTime), cos(p.y * 0.5 + uTime * 0.8)) * 0.015;
  }
  vec3 N = normalize(vec3(-g.x, 1.0, -g.y));
  vec3 V = normalize(cameraPosition - vWorld);
  float fres = 0.03 + 0.97 * pow(1.0 - max(dot(N, V), 0.0), 5.0);
  vec3 R = reflect(-V, N);
  vec3 sky = mix(uSkyHorizon, uSkyTop, pow(clamp(R.y, 0.0, 1.0), 0.5));
  float depth = 1.0 - smoothstep(0.42, 1.0, e);
  vec3 base = mix(uShallow, uDeep, depth);
  // Sub-surface light: lighter where the swell faces the sun
  base *= 0.85 + 0.3 * max(dot(N, uSunDir), 0.0);
  vec3 col = mix(base, sky, clamp(fres * 0.92, 0.0, 1.0));
  float spec = pow(max(dot(R, uSunDir), 0.0), 220.0) * 3.5 + pow(max(dot(R, uSunDir), 0.0), 24.0) * 0.12;
  col += uSunColor * spec * min(uSunIntensity, 2.0);
  // Warm lantern shimmer at night near the estate shore
  float shoreGlow = smoothstep(30.0, 0.0, abs(p.y - 52.0)) * smoothstep(60.0, 0.0, abs(p.x)) * uGlow;
  col += vec3(0.9, 0.55, 0.2) * shoreGlow * 0.08 * (0.6 + 0.4 * sin(p.x * 3.0 + uTime));
  // Gentle shoreline lap
  float lap = smoothstep(0.9, 0.995, e) * (0.5 + 0.5 * sin(uTime * 0.9 - e * 90.0));
  col = mix(col, col + vec3(0.1), lap * 0.45);
  gl_FragColor = vec4(col, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  #include <fog_fragment>
}`;

export function Lake() {
  const tier = useExperience((s) => s.tier);
  const geometry = useMemo(() => {
    const g = new PlaneGeometry(LAKE.rx * 2 + 40, LAKE.rz * 2 + 40, 1, 1);
    g.rotateX(-Math.PI / 2);
    return g;
  }, []);

  const material = useMemo(
    () =>
      new ShaderMaterial({
        vertexShader: vertex,
        fragmentShader: fragment,
        fog: true,
        uniforms: UniformsUtils.merge([
          UniformsLib.fog,
          {
            uTime: { value: 0 },
            uRain: { value: 0 },
            uFlat: { value: 0 },
            uGlow: { value: 0 },
            uShallow: { value: new Color() },
            uDeep: { value: new Color() },
            uSkyTop: { value: new Color() },
            uSkyHorizon: { value: new Color() },
            uSunColor: { value: new Color() },
            uSunIntensity: { value: 1 },
            uSunDir: { value: new Vector3() },
            uLake: { value: [LAKE.rx, LAKE.rz] },
            uRings: { value: ripples },
          },
        ]),
      }),
    [],
  );

  useFrame(({ clock }) => {
    const u = material.uniforms;
    u.uTime.value = clock.elapsedTime;
    u.uRain.value = atmo.rain;
    u.uFlat.value = tier === "low" ? 1 : 0;
    u.uGlow.value = atmo.glow;
    u.uShallow.value.copy(atmo.waterShallow);
    u.uDeep.value.copy(atmo.waterDeep);
    u.uSkyTop.value.copy(atmo.skyTop);
    u.uSkyHorizon.value.copy(atmo.skyHorizon);
    u.uSunColor.value.copy(atmo.sun);
    u.uSunIntensity.value = atmo.sunIntensity;
    sunDirection(u.uSunDir.value);
    u.uRings.value = ripples;
  });

  return <mesh geometry={geometry} material={material} position={[0, 0, 0]} />;
}
