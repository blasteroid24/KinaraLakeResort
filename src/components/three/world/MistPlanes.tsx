"use client";

import { useFrame } from "@react-three/fiber";
import { useMemo } from "react";
import { Color, PlaneGeometry, ShaderMaterial, UniformsLib, UniformsUtils } from "three";
import { atmo } from "@/lib/atmosphere";
import { glslNoise } from "@/shaders/noise";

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
uniform float uAmount;
uniform float uSeed;
uniform vec3 uColor;
varying vec3 vWorld;
#include <fog_pars_fragment>
${glslNoise}
void main() {
  vec2 p = vWorld.xz * 0.012 + vec2(uTime * 0.006, uTime * 0.003) + uSeed;
  float n = fbm4(p);
  float n2 = fbm3(p * 2.7 - uTime * 0.01);
  float a = smoothstep(0.45, 0.85, n * 0.75 + n2 * 0.35);
  // Hug the water: fade out before the plane meets the rising shore (no hard terrain intersection)
  float e = length(vWorld.xz / vec2(92.0, 62.0));
  float edge = smoothstep(1.12, 0.8, e);
  // Fade when the camera is right on top of it
  float near = smoothstep(2.0, 14.0, abs(cameraPosition.y - vWorld.y));
  float alpha = a * edge * near * uAmount * 0.55;
  if (alpha < 0.004) discard;
  gl_FragColor = vec4(uColor, alpha);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  #include <fog_fragment>
}`;

/** Thin drifting mist layers hugging the water. */
export function MistPlanes() {
  const layers = useMemo(
    () =>
      [2.2, 5.5, 10].map((y, i) => {
        const mat = new ShaderMaterial({
          vertexShader: vertex,
          fragmentShader: fragment,
          transparent: true,
          depthWrite: false,
          fog: true,
          uniforms: UniformsUtils.merge([
            UniformsLib.fog,
            { uTime: { value: 0 }, uAmount: { value: 1 }, uSeed: { value: i * 5.3 }, uColor: { value: new Color() } },
          ]),
        });
        const g = new PlaneGeometry(560, 560, 1, 1);
        g.rotateX(-Math.PI / 2);
        return { y, mat, g, weight: 1 - i * 0.25 };
      }),
    [],
  );

  useFrame(({ clock }) => {
    for (const l of layers) {
      const u = l.mat.uniforms;
      u.uTime.value = clock.elapsedTime;
      u.uAmount.value = atmo.mist * l.weight;
      u.uColor.value.copy(atmo.fog).lerp(atmo.skyHorizon, 0.5);
    }
  });

  return (
    <group>
      {layers.map((l) => (
        <mesh key={l.y} geometry={l.g} material={l.mat} position={[0, l.y, 10]} renderOrder={4} />
      ))}
    </group>
  );
}
