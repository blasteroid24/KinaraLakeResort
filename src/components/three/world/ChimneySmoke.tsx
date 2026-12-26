"use client";

import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import {
  Color,
  InstancedBufferAttribute,
  InstancedMesh,
  PlaneGeometry,
  ShaderMaterial,
  UniformsLib,
  UniformsUtils,
  Vector3,
} from "three";
import { estate } from "@/data/estate";
import { atmo } from "@/lib/atmosphere";
import { mulberry32 } from "@/lib/noise";
import { terrainHeight } from "@/lib/terrain";
import { experienceStore, useExperience } from "@/store/experience";

const vertex = /* glsl */ `
attribute vec3 aOrigin;
attribute vec4 aSeed;
uniform float uTime;
uniform float uAmount;
varying vec2 vUv;
varying float vAlpha;
#include <fog_pars_vertex>
void main() {
  vUv = uv;
  float life = fract(uTime * (0.075 + aSeed.x * 0.032) + aSeed.y);
  // Rise smoothly above roofline, drifting gently northeast with valley breeze
  float rise = life * (11.0 + aSeed.z * 5.0);
  float swayX = sin(life * 5.2 + aSeed.w * 18.0) * (0.4 + life * 1.9) + life * (3.2 + aSeed.x * 1.8);
  float swayZ = cos(life * 4.4 + aSeed.y * 14.0) * (0.3 + life * 1.3) - life * (2.2 + aSeed.z * 1.1);
  vec3 c = aOrigin + vec3(swayX, rise, swayZ);

  // Soft billboard puff growing organically as it disperses
  float size = (0.75 + life * 3.8) * (0.85 + aSeed.w * 0.35);
  vec3 right = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]);
  vec3 up = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
  vec3 wp = c + (right * position.x + up * position.y) * size;

  float env = smoothstep(0.0, 0.14, life) * (1.0 - smoothstep(0.45, 1.0, life));
  vAlpha = env * uAmount * 0.24;

  vec4 mvPosition = viewMatrix * vec4(wp, 1.0);
  gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}`;

const fragment = /* glsl */ `
uniform vec3 uColor;
varying vec2 vUv;
varying float vAlpha;
#include <fog_pars_fragment>
void main() {
  vec2 p = vUv - 0.5;
  float r = length(p) * 2.0;
  float soft = pow(max(0.0, 1.0 - r), 2.1);
  float a = soft * vAlpha;
  if (a < 0.004) discard;
  gl_FragColor = vec4(uColor, a);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  #include <fog_fragment>
}`;

/**
 * Cozy hearth wood-smoke wisps rising from the Restaurant Pavilion, Spa Pavilion, and a
 * Garden Cottage (intentionally leaving the Hero Villa camera corridor crystal clear).
 */
export function ChimneySmoke() {
  const tier = useExperience((s) => s.tier);
  const perSource = tier === "high" ? 12 : tier === "medium" ? 8 : 5;
  const meshRef = useRef<InstancedMesh>(null);

  const sources = useMemo(() => {
    const pts: [number, number, number][] = [
      [estate.restaurant.x + 2.2, estate.restaurant.z - 1.2, 6.2],
      [estate.spa.x - 1.4, estate.spa.z + 0.8, 5.4],
      [estate.cottages[0][0] + 1.0, estate.cottages[0][1] + 0.4, 5.0],
    ];
    return pts.map(([x, z, h]) => new Vector3(x, terrainHeight(x, z) + h, z));
  }, []);

  const total = sources.length * perSource;

  const geometry = useMemo(() => {
    const g = new PlaneGeometry(1, 1);
    const rand = mulberry32(821);
    const origins = new Float32Array(total * 3);
    const seeds = new Float32Array(total * 4);
    for (let i = 0; i < total; i++) {
      const s = sources[i % sources.length];
      origins.set([s.x, s.y, s.z], i * 3);
      seeds.set([rand(), rand(), rand(), rand()], i * 4);
    }
    g.setAttribute("aOrigin", new InstancedBufferAttribute(origins, 3));
    g.setAttribute("aSeed", new InstancedBufferAttribute(seeds, 4));
    return g;
  }, [sources, total]);

  const material = useMemo(
    () =>
      new ShaderMaterial({
        vertexShader: vertex,
        fragmentShader: fragment,
        transparent: true,
        depthWrite: false,
        fog: true,
        uniforms: UniformsUtils.merge([
          UniformsLib.fog,
          {
            uTime: { value: 0 },
            uAmount: { value: 0 },
            uColor: { value: new Color("#e2e5e6") },
          },
        ]),
      }),
    [],
  );

  useEffect(() => () => { geometry.dispose(); material.dispose(); }, [geometry, material]);

  useFrame(({ clock }) => {
    const mesh = meshRef.current;
    if (!mesh) return;
    const t = experienceStore.getState().reducedMotion ? 3.2 : clock.elapsedTime;
    // Strongest at dawn, dusk, night, and winter mist; gentle in summer midday
    const amt = Math.min(1, 0.32 + Math.max(atmo.glow, atmo.mist * 0.7) * 0.68) * (1 - atmo.rain * 0.55);
    mesh.visible = amt > 0.05;
    if (!mesh.visible) return;
    material.uniforms.uTime.value = t;
    material.uniforms.uAmount.value = amt;
    material.uniforms.uColor.value.set("#dce0e2").lerp(atmo.skyHorizon, 0.35).multiplyScalar(0.45 + 0.55 * atmo.envIntensity);
  });

  return <instancedMesh ref={meshRef} args={[geometry, material, total]} frustumCulled={false} renderOrder={3} />;
}
