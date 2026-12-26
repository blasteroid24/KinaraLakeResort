"use client";

import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import { BackSide, Color, Mesh, ShaderMaterial, SphereGeometry, Vector3 } from "three";
import { atmo } from "@/lib/atmosphere";
import { glslNoise } from "@/shaders/noise";
import { sunDirection } from "./sun";

const vertex = /* glsl */ `
varying vec3 vDir;
void main() {
  vDir = normalize(position);
  vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  gl_Position = p.xyww;
}`;

const fragment = /* glsl */ `
uniform vec3 uTop;
uniform vec3 uHorizon;
uniform vec3 uSun;
uniform vec3 uSunDir;
uniform float uStars;
uniform float uCloudCover;
uniform float uRain;
uniform float uGlow;
uniform float uTime;
varying vec3 vDir;
${glslNoise}

// Smooth circular pinpoint star field on a projected sky grid (no square pixels)
vec3 starLayer(vec2 uv, float scale, float threshold, float t) {
  vec2 gv = uv * scale;
  vec2 id = floor(gv);
  vec2 f = fract(gv) - 0.5;
  float h = hash12(id);
  if (h < threshold) return vec3(0.0);
  // Random jitter inside cell so stars never align on a lattice
  vec2 off = (vec2(hash12(id + 13.7), hash12(id + 29.3)) - 0.5) * 0.65;
  float r = length(f - off);
  float size = 0.045 + 0.055 * smoothstep(threshold, 1.0, h);
  float core = smoothstep(size, 0.0, r);
  float halo = exp(-r * 14.0) * 0.22;
  float tw = 0.72 + 0.28 * sin(t * (1.2 + fract(h * 17.3) * 2.4) + h * 90.0);
  // Subtle blackbody color temperature: warm ivory, crisp white, cool ice blue
  float temp = hash12(id + 7.1);
  vec3 tint = mix(vec3(1.0, 0.88, 0.74), vec3(0.76, 0.86, 1.0), smoothstep(0.2, 0.85, temp));
  return tint * (core * 1.15 + halo) * tw;
}

void main() {
  vec3 d = normalize(vDir);
  float h = d.y;
  float clearSky = 1.0 - uRain * 0.72;

  // Base zenith-to-horizon Rayleigh gradient with richer low-angle depth
  float grad = pow(smoothstep(-0.02, 0.72, h), 0.52);
  vec3 col = mix(uHorizon, uTop, grad);
  // Soft atmospheric dip below horizon so reflections & cloud gaps match seamlessly
  col = mix(col, uHorizon * 0.78, smoothstep(0.0, -0.28, h));

  // Mie forward scattering aureole + crisp solar disc
  float sd = max(dot(d, uSunDir), 0.0);
  float sunUp = smoothstep(-0.18, 0.12, uSunDir.y);
  float horizonBand = exp(-max(h, 0.0) * 5.2);
  float mieGlow = pow(sd, 5.0) * 0.22 * (0.4 + 0.6 * horizonBand) + pow(sd, 22.0) * 0.28;
  float sunDisc = smoothstep(0.99935, 0.99982, sd) * 5.2 + pow(sd, 700.0) * 2.6;
  col += uSun * (mieGlow + sunDisc) * (0.35 + 0.65 * clearSky);

  // Subtle Belt-of-Venus / alpine alpenglow band opposite the low sun at dawn & dusk
  float lowSun = smoothstep(-0.08, 0.08, uSunDir.y) * smoothstep(0.42, 0.06, uSunDir.y);
  float antiSun = max(dot(normalize(vec3(d.x, 0.0, d.z) + 1e-5), -normalize(vec3(uSunDir.x, 0.0, uSunDir.z) + 1e-5)), 0.0);
  float belt = exp(-pow((h - 0.11) / 0.11, 2.0)) * (0.35 + 0.65 * pow(antiSun, 1.8));
  col += vec3(0.92, 0.48, 0.46) * belt * lowSun * 0.22 * clearSky;

  // High-altitude drifting cirrus & soft lenticular wisps over the mountain skyline
  if (h > 0.015) {
    vec2 skyUv = d.xz / (h + 0.18);
    vec2 drift = vec2(uTime * 0.0045, uTime * 0.0022);
    vec2 warp = vec2(
      fbm3(skyUv * 0.55 + drift * 0.7),
      fbm3(skyUv * 0.55 + vec2(4.2, 1.9) - drift * 0.5)
    );
    float c1 = fbm4(skyUv * vec2(0.42, 0.78) + warp * 0.65 + drift);
    float c2 = fbm3(skyUv * vec2(1.05, 1.65) - drift * 0.45 + 3.1);
    float thresh = mix(0.58, 0.34, clamp(uCloudCover, 0.0, 1.0));
    float cirrus = smoothstep(thresh, thresh + 0.34, c1 * 0.72 + c2 * 0.28);
    // Fade gracefully at the horizon so peaks stand crisp behind soft haze
    cirrus *= smoothstep(0.02, 0.20, h) * smoothstep(0.96, 0.45, h);
    // Night dims cirrus softly while dawn/dusk catches warm sunlight along cloud undersides
    float nightDim = 1.0 - uStars * 0.76;
    float edgeLit = smoothstep(0.0, 1.0, pow(sd, 2.5) * 0.8 + lowSun * 0.6);
    vec3 cloudLit = mix(uHorizon * 1.12, uSun * 1.18, 0.28 + 0.52 * edgeLit);
    vec3 cloudBase = mix(uTop * 1.08, uHorizon * 0.92, 0.55) * mix(1.0, 0.72, uRain);
    vec3 cirrusCol = mix(cloudBase, cloudLit, 0.38 + 0.48 * edgeLit) * nightDim;
    float alpha = cirrus * mix(0.32, 0.52, uRain) * (0.38 + 0.62 * sunUp + 0.14 * uStars);
    col = mix(col, cirrusCol, clamp(alpha, 0.0, 0.68));
  }

  // Night sky: crisp multi-layer stars, Milky Way dust band, and crescent moon over the north ridge
  if (uStars > 0.005 && h > 0.0) {
    float vis = uStars * smoothstep(0.03, 0.24, h) * clearSky;
    // Project onto hemisphere dome for even star density with minimal pole pinching
    vec2 sp = d.xz / (h + 0.42);
    vec3 stars =
      starLayer(sp, 34.0, 0.962, uTime) * 1.15 +
      starLayer(sp + 5.7, 68.0, 0.968, uTime) * 0.72 +
      starLayer(sp - 3.1, 118.0, 0.976, uTime) * 0.42;
    col += stars * vis;

    // Soft Milky Way galactic arch sweeping diagonally over the northern peaks
    vec3 mwAxis = normalize(vec3(0.56, 0.62, -0.55));
    float mwPlane = dot(d, mwAxis);
    float mwBand = exp(-mwPlane * mwPlane * 13.0);
    float mwCloud = fbm4(d.xy * 3.8 + d.zy * 2.1 + 4.3);
    float mwLane = smoothstep(0.28, 0.72, fbm3(d.xz * 7.5 + mwPlane * 8.0));
    vec3 mwCol = mix(vec3(0.22, 0.29, 0.46), vec3(0.46, 0.42, 0.52), mwCloud);
    col += mwCol * mwBand * (0.42 + 0.58 * mwCloud) * (1.0 - mwLane * 0.48) * vis * 0.34;
  }

  // Luminous Himalayan crescent moon anchored cleanly above the northern mountain ridge
  float moonVis = smoothstep(0.06, 0.65, uStars + uGlow * 0.35) * clearSky;
  if (moonVis > 0.005 && h > 0.02) {
    vec3 moonDir = normalize(vec3(-0.28, 0.30, -0.91));
    float md = dot(d, moonDir);
    float moonR = acos(clamp(md, -1.0, 1.0));
    float disc = smoothstep(0.027, 0.0235, moonR);
    // Offset shadow disc carves a clean waxing crescent with faint earthshine
    vec3 sunOff = normalize(moonDir + vec3(0.015, 0.007, 0.0));
    float shadowR = acos(clamp(dot(d, sunOff), -1.0, 1.0));
    float crescent = disc * smoothstep(0.020, 0.025, shadowR);
    // Subtle lunar surface mottling inside the lit crescent
    float maria = 0.86 + 0.14 * fbm3(d.xy * 120.0 + d.z * 40.0);
    vec3 moonCol = vec3(0.95, 0.96, 1.0) * maria;
    float halo = exp(-moonR * 12.0) * 0.14 + exp(-moonR * 4.2) * 0.05;
    col += (moonCol * (crescent * 1.65 + disc * 0.07) + vec3(0.68, 0.78, 0.96) * halo) * moonVis;
  }

  // Gentle horizon mist blend keeps distant ridges cohesive with scene fog
  col = mix(col, uHorizon * mix(1.0, 0.88, uRain), smoothstep(0.055, -0.02, h) * 0.32);

  gl_FragColor = vec4(col, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

export function Sky() {
  const mesh = useRef<Mesh>(null);
  const geometry = useMemo(() => new SphereGeometry(1800, 48, 24), []);
  const material = useMemo(
    () =>
      new ShaderMaterial({
        vertexShader: vertex,
        fragmentShader: fragment,
        side: BackSide,
        depthWrite: false,
        fog: false,
        uniforms: {
          uTop: { value: new Color() },
          uHorizon: { value: new Color() },
          uSun: { value: new Color() },
          uSunDir: { value: new Vector3(0, 1, 0) },
          uStars: { value: 0 },
          uCloudCover: { value: 0.45 },
          uRain: { value: 0 },
          uGlow: { value: 0 },
          uTime: { value: 0 },
        },
      }),
    [],
  );

  useEffect(() => () => { geometry.dispose(); material.dispose(); }, [geometry, material]);

  useFrame(({ camera, clock }) => {
    const u = material.uniforms;
    u.uTop.value.copy(atmo.skyTop);
    u.uHorizon.value.copy(atmo.skyHorizon);
    u.uSun.value.copy(atmo.sun).multiplyScalar(Math.min(1, atmo.sunIntensity / 2));
    sunDirection(u.uSunDir.value);
    u.uStars.value = atmo.stars;
    u.uCloudCover.value = atmo.cloudCover;
    u.uRain.value = atmo.rain;
    u.uGlow.value = atmo.glow;
    u.uTime.value = clock.elapsedTime;
    mesh.current?.position.copy(camera.position);
  });

  return <mesh ref={mesh} geometry={geometry} material={material} renderOrder={-10} frustumCulled={false} />;
}
