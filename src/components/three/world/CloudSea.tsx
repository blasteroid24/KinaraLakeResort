"use client";

import { useFrame } from "@react-three/fiber";
import { useMemo } from "react";
import { Color, DoubleSide, PlaneGeometry, ShaderMaterial, UniformsLib, UniformsUtils, Vector3 } from "three";
import { atmo } from "@/lib/atmosphere";
import { glslNoise } from "@/shaders/noise";
import { sunDirection } from "./sun";

export const CLOUD_SEA_Y = 196;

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
uniform float uCover;
uniform vec3 uTop;
uniform vec3 uUnder;
uniform vec3 uSunColor;
uniform vec3 uSunDir;
varying vec3 vWorld;
#include <fog_pars_fragment>
${glslNoise}
void main() {
  vec2 p = vWorld.xz;
  vec2 q = p * 0.0042 + vec2(uTime * 0.004, uTime * 0.002);
  float n = fbm4(q);
  float detail = fbm3(p * 0.02 - uTime * 0.01);
  // Clear window over the lake: the breakthrough reveals the valley.
  float window = smoothstep(40.0, 150.0, length(p - vec2(0.0, 40.0)));
  float c = n * 0.8 + detail * 0.28 - (1.0 - uCover) * 0.2;
  float a = smoothstep(0.3, 0.52, c) * window;
  bool above = cameraPosition.y > vWorld.y;
  // Once the camera has broken through, the deck dissolves into clear air
  a *= smoothstep(120.0, 185.0, cameraPosition.y);
  // Soften when the camera is passing through the deck
  a *= smoothstep(1.0, 22.0, abs(cameraPosition.y - vWorld.y));
  // Fade at the far edge of the plane
  a *= smoothstep(1150.0, 750.0, length(p - vec2(0.0, -100.0)));
  if (a < 0.004) discard;
  float lit = smoothstep(0.3, 0.8, c);
  // Cheap relief: compare density a step toward the sun. Sun-facing billows brighten, lee sides shade.
  float ns = fbm4(q + normalize(uSunDir.xz + 1e-4) * 0.09);
  float relief = clamp((n - ns) * 6.0 + 0.5, 0.0, 1.0);
  vec3 col = above
    ? mix(uUnder, uTop, 0.45 + lit * 0.3 + relief * 0.3)
    : mix(uUnder * 0.8, uUnder, lit);
  vec3 V = normalize(vWorld - cameraPosition);
  col += uSunColor * pow(max(dot(V, uSunDir), 0.0), 8.0) * 0.4 * float(above);
  gl_FragColor = vec4(col, a * 0.96);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  #include <fog_fragment>
}`;

/** One large noise-masked layer: a sea of cloud with a clear window over the lake. */
export function CloudSea() {
  const geometry = useMemo(() => {
    const g = new PlaneGeometry(2400, 2400, 1, 1);
    g.rotateX(-Math.PI / 2);
    return g;
  }, []);
  const material = useMemo(
    () =>
      new ShaderMaterial({
        vertexShader: vertex,
        fragmentShader: fragment,
        transparent: true,
        depthWrite: false,
        fog: true,
        side: DoubleSide,
        uniforms: UniformsUtils.merge([
          UniformsLib.fog,
          {
            uTime: { value: 0 },
            uCover: { value: 0.5 },
            uTop: { value: new Color() },
            uUnder: { value: new Color() },
            uSunColor: { value: new Color() },
            uSunDir: { value: new Vector3() },
          },
        ]),
      }),
    [],
  );

  useFrame(({ clock }) => {
    const u = material.uniforms;
    u.uTime.value = clock.elapsedTime;
    u.uCover.value = atmo.cloudCover;
    u.uTop.value.set("#ffffff").lerp(atmo.sun, 0.18).lerp(atmo.skyHorizon, 0.25).multiplyScalar(0.35 + 0.65 * atmo.envIntensity);
    u.uUnder.value.copy(atmo.skyTop).lerp(atmo.fog, 0.6).multiplyScalar(0.9);
    u.uSunColor.value.copy(atmo.sun);
    sunDirection(u.uSunDir.value);
  });

  return <mesh geometry={geometry} material={material} position={[0, CLOUD_SEA_Y, -100]} renderOrder={1} />;
}
