"use client";

import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import {
  AdditiveBlending,
  Color,
  DoubleSide,
  InstancedBufferAttribute,
  InstancedMesh,
  PlaneGeometry,
  ShaderMaterial,
  Vector3,
} from "three";
import { atmo } from "@/lib/atmosphere";
import { mulberry32 } from "@/lib/noise";
import { glslNoise } from "@/shaders/noise";
import { experienceStore } from "@/store/experience";
import { sunDirection } from "./sun";

const _sunDir = new Vector3();
const _origin = new Vector3();
const _right = new Vector3();
const _up = new Vector3();

const vertex = /* glsl */ `
attribute vec4 aRay; // x: lateral offset, y: depth offset, z: width, w: seed
uniform vec3 uSunDir;
uniform vec3 uOrigin;
uniform vec3 uBasisR;
uniform float uTime;
varying vec2 vUv;
varying float vSeed;
varying float vNearFade;
void main() {
  vUv = uv;
  vSeed = aRay.w;

  vec3 anchor = uOrigin + uBasisR * aRay.x + vec3(0.0, 0.0, aRay.y);
  vec3 along = normalize(uSunDir);
  // Billboard width perpendicular to both the ray axis and camera view vector
  vec3 toCam = normalize(cameraPosition - anchor);
  vec3 side = normalize(cross(along, toCam) + vec3(1e-4, 0.0, 0.0));

  float len = 290.0 + aRay.w * 120.0;
  float wid = aRay.z * (0.7 + 0.65 * (1.0 - uv.y));
  vec3 wp = anchor + along * (position.y * len) + side * (position.x * wid);

  // Subtle slow drift so shafts breathe across the misty ridge
  wp.x += sin(uTime * 0.08 + aRay.w * 12.0) * 6.0;
  vNearFade = smoothstep(14.0, 62.0, distance(cameraPosition, wp));
  gl_Position = projectionMatrix * viewMatrix * vec4(wp, 1.0);
}`;

const fragment = /* glsl */ `
uniform vec3 uColor;
uniform float uAmount;
uniform float uTime;
varying vec2 vUv;
varying float vSeed;
varying float vNearFade;
${glslNoise}
void main() {
  // Soft gaussian beam profile across width, long silky fade top-to-bottom
  float across = abs(vUv.x - 0.5) * 2.0;
  float sideFade = pow(max(0.0, 1.0 - across), 2.4);
  float lenFade = smoothstep(0.0, 0.34, vUv.y) * (1.0 - smoothstep(0.55, 1.0, vUv.y));
  float mist = 0.72 + 0.28 * vnoise(vec2(vUv.x * 3.0 + vSeed * 5.0, vUv.y * 2.0 - uTime * 0.04));
  float a = sideFade * lenFade * mist * vNearFade * uAmount;
  if (a < 0.002) discard;
  gl_FragColor = vec4(uColor * a, a);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

/**
 * Delicate crepuscular sun shafts breaking across the northern mountain valley at dawn
 * and golden hour. Single InstancedMesh draw call; hidden cleanly at midday, rain, and night.
 */
export function SunShafts() {
  const count = 6;
  const meshRef = useRef<InstancedMesh>(null);

  const geometry = useMemo(() => {
    const g = new PlaneGeometry(1, 1);
    g.translate(0, 0.2, 0);
    const rand = mulberry32(607);
    const data = new Float32Array(count * 4);
    for (let i = 0; i < count; i++) {
      const spread = (i / (count - 1) - 0.5) * 260 + (rand() - 0.5) * 28;
      const depth = -130 - rand() * 140;
      const width = 34 + rand() * 42;
      data.set([spread, depth, width, rand()], i * 4);
    }
    g.setAttribute("aRay", new InstancedBufferAttribute(data, 4));
    return g;
  }, []);

  const material = useMemo(
    () =>
      new ShaderMaterial({
        vertexShader: vertex,
        fragmentShader: fragment,
        transparent: true,
        depthWrite: false,
        side: DoubleSide,
        blending: AdditiveBlending,
        fog: false,
        uniforms: {
          uSunDir: { value: new Vector3(0.4, 0.2, -0.9).normalize() },
          uOrigin: { value: new Vector3(0, 32, -90) },
          uBasisR: { value: new Vector3(1, 0, 0) },
          uColor: { value: new Color("#ffd4a0") },
          uAmount: { value: 0 },
          uTime: { value: 0 },
        },
      }),
    [],
  );

  useEffect(() => () => { geometry.dispose(); material.dispose(); }, [geometry, material]);

  useFrame(({ clock }) => {
    const mesh = meshRef.current;
    if (!mesh) return;
    sunDirection(_sunDir);
    // Peaks during golden hour & dawn (sun elevation ~3°–28°), fades at noon/night/heavy rain
    const lowSun =
      Math.max(0, Math.min(1, (_sunDir.y - 0.015) / 0.14)) *
      Math.max(0, Math.min(1, (0.58 - _sunDir.y) / 0.34));
    const amt = lowSun * (1 - atmo.rain * 0.85) * (1 - atmo.stars * 0.9) * 0.085;
    mesh.visible = amt > 0.004;
    if (!mesh.visible) return;

    _up.set(0, 1, 0);
    _right.crossVectors(_up, _sunDir).normalize();
    _origin.set(-_sunDir.x * 40, 26, -75 - Math.abs(_sunDir.z) * 20);

    const u = material.uniforms;
    u.uSunDir.value.copy(_sunDir);
    u.uBasisR.value.copy(_right);
    u.uOrigin.value.copy(_origin);
    u.uColor.value.copy(atmo.sun).lerp(atmo.skyHorizon, 0.25);
    u.uAmount.value = amt;
    u.uTime.value = experienceStore.getState().reducedMotion ? 1.5 : clock.elapsedTime;
  });

  return <instancedMesh ref={meshRef} args={[geometry, material, count]} frustumCulled={false} renderOrder={4} />;
}
