"use client";

import { useFrame } from "@react-three/fiber";
import { useMemo } from "react";
import { BackSide, BufferAttribute, Color, CylinderGeometry, ShaderMaterial, Vector3 } from "three";
import { atmo } from "@/lib/atmosphere";
import { fbm } from "@/lib/noise";
import { sunDirection } from "./sun";

const vertex = /* glsl */ `
attribute float aTop;
varying float vH;
varying vec3 vWorldDir;
void main() {
  vH = aTop;
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vWorldDir = normalize(wp.xyz);
  gl_Position = projectionMatrix * viewMatrix * wp;
}`;

const fragment = /* glsl */ `
uniform vec3 uColor;
uniform vec3 uBase;
uniform vec3 uSnow;
uniform vec3 uSun;
uniform vec3 uSunDir;
uniform float uSeed;
uniform float uDepth;
varying float vH;
varying vec3 vWorldDir;
void main() {
  float ang = atan(vWorldDir.z, vWorldDir.x);
  float ridgeBreak = sin(ang * 19.0 + uSeed * 2.1) * 0.5 + 0.5;
  float crest = smoothstep(0.62, 0.98, vH + (ridgeBreak - 0.5) * 0.14);
  vec3 col = mix(uBase, uColor, smoothstep(0.0, 0.95, vH));
  // Sunlit rim scattering on the horizon ridges facing the sun
  float sunAlign = pow(max(dot(vWorldDir, uSunDir), 0.0), 4.0);
  col += uSun * sunAlign * 0.16 * smoothstep(0.25, 1.0, vH);
  // Distant snow-dusted upper ridges fade smoothly with aerial perspective
  col = mix(col, uSnow, crest * (1.0 - uDepth * 0.55) * 0.42);
  gl_FragColor = vec4(col, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

const LAYERS = [
  { radius: 1000, height: 185, seed: 3, depth: 0.25 },
  { radius: 1250, height: 268, seed: 9, depth: 0.55 },
  { radius: 1500, height: 350, seed: 17, depth: 0.8 },
];

const sunDir = new Vector3();

/** Layered distant Himalayan ridgelines with ridged crests, sunlit rim scatter, and aerial haze. */
export function Silhouettes() {
  const layers = useMemo(
    () =>
      LAYERS.map((l) => {
        const seg = 220;
        const g = new CylinderGeometry(l.radius, l.radius, 1, seg, 1, true);
        const pos = g.attributes.position;
        const top = new Float32Array(pos.count);
        for (let i = 0; i < pos.count; i++) {
          const x = pos.getX(i);
          const z = pos.getZ(i);
          const a = Math.atan2(z, x);
          if (pos.getY(i) > 0) {
            const broad = fbm(Math.cos(a) * 2.1 + l.seed, Math.sin(a) * 2.1 + l.seed, 4) * 0.5 + 0.5;
            const ridge = 1 - Math.abs(fbm(Math.cos(a) * 4.4 - l.seed * 0.7, Math.sin(a) * 4.4 + l.seed, 3));
            pos.setY(i, l.height * (0.28 + broad * 0.52 + ridge ** 1.3 * 0.48));
            top[i] = 1;
          } else {
            pos.setY(i, -40);
            top[i] = 0;
          }
        }
        g.setAttribute("aTop", new BufferAttribute(top, 1));
        const mat = new ShaderMaterial({
          vertexShader: vertex,
          fragmentShader: fragment,
          fog: false,
          depthWrite: true,
          side: BackSide,
          uniforms: {
            uColor: { value: new Color() },
            uBase: { value: new Color() },
            uSnow: { value: new Color() },
            uSun: { value: new Color() },
            uSunDir: { value: new Vector3() },
            uSeed: { value: l.seed },
            uDepth: { value: l.depth },
          },
        });
        return { g, mat, depth: l.depth, key: l.seed };
      }),
    [],
  );

  useFrame(() => {
    sunDirection(sunDir);
    for (const l of layers) {
      l.mat.uniforms.uColor.value
        .copy(atmo.hemiGround)
        .lerp(atmo.fog, 0.5 + l.depth * 0.42)
        .lerp(atmo.skyHorizon, l.depth * 0.35);
      l.mat.uniforms.uBase.value.copy(atmo.fog);
      l.mat.uniforms.uSnow.value.copy(atmo.skyHorizon).lerp(atmo.sun, 0.14);
      l.mat.uniforms.uSun.value.copy(atmo.sun);
      l.mat.uniforms.uSunDir.value.copy(sunDir);
    }
  });

  return (
    <group position={[0, 0, -100]}>
      {layers.map((l) => (
        <mesh key={l.key} geometry={l.g} material={l.mat} renderOrder={-5} frustumCulled={false} />
      ))}
    </group>
  );
}
