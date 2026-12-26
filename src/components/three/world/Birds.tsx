"use client";

import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import {
  BufferAttribute,
  BufferGeometry,
  Color,
  DoubleSide,
  InstancedMesh,
  Matrix4,
  Quaternion,
  ShaderMaterial,
  UniformsLib,
  UniformsUtils,
  Vector3,
} from "three";
import { atmo } from "@/lib/atmosphere";
import { mulberry32 } from "@/lib/noise";
import { experienceStore, frame, useExperience } from "@/store/experience";

interface BirdSpec {
  cx: number;
  cz: number;
  rx: number;
  rz: number;
  y: number;
  bob: number;
  speed: number;
  phase: number;
  scale: number;
  dir: number;
}

const _pos = new Vector3();
const _fwd = new Vector3();
const _up = new Vector3(0, 1, 0);
const _right = new Vector3();
const _basis = new Matrix4();
const _quat = new Quaternion();
const _bankQuat = new Quaternion();
const _mat = new Matrix4();
const _scale = new Vector3();

/** Sculpted swept-wing silhouette (eagles / lakeside swifts) with wingtip articulation attribute. */
function makeBirdGeometry(): BufferGeometry {
  // Wing span along X (-1.25 .. +1.25), heading along +Z
  const positions = new Float32Array([
    // Left inner wing
    0.0, 0.0, 0.34,   -0.62, 0.04, 0.14,   0.0, 0.0, -0.22,
    -0.62, 0.04, 0.14, -0.58, 0.02, -0.24,  0.0, 0.0, -0.22,
    // Left outer swept tip
    -0.62, 0.04, 0.14, -1.28, 0.10, -0.18, -0.58, 0.02, -0.24,
    // Right inner wing
    0.0, 0.0, 0.34,    0.0, 0.0, -0.22,     0.62, 0.04, 0.14,
    0.62, 0.04, 0.14,  0.0, 0.0, -0.22,     0.58, 0.02, -0.24,
    // Right outer swept tip
    0.62, 0.04, 0.14,  0.58, 0.02, -0.24,   1.28, 0.10, -0.18,
    // Subtle tapered body & tail fan
    0.0, 0.03, 0.56,  -0.11, 0.0, 0.08,     0.11, 0.0, 0.08,
    0.0, 0.0, -0.18,  -0.19, 0.0, -0.56,    0.19, 0.0, -0.56,
  ]);
  // Flap weight: 0 at spine, 1 at outer wingtips
  const flex = new Float32Array(positions.length / 3);
  for (let i = 0; i < flex.length; i++) {
    flex[i] = Math.min(1, Math.abs(positions[i * 3]) / 1.28);
  }
  const geo = new BufferGeometry();
  geo.setAttribute("position", new BufferAttribute(positions, 3));
  geo.setAttribute("aFlex", new BufferAttribute(flex, 1));
  geo.computeVertexNormals();
  return geo;
}

const vertex = /* glsl */ `
attribute float aFlex;
uniform float uTime;
varying float vFlex;
#include <fog_pars_vertex>
void main() {
  vec3 p = position;
  float seed = float(gl_InstanceID) * 2.17;
  // Natural eagle rhythm: long tranquil glides punctuated by gentle wingbeat bursts
  float cycle = sin(uTime * 0.42 + seed);
  float flapAmt = smoothstep(0.25, 0.92, cycle) * 0.42 + 0.07;
  float flap = sin(uTime * (3.6 + fract(seed * 3.1) * 1.4) + seed * 4.0) * flapAmt;
  p.y += flap * aFlex * (0.45 + 0.75 * aFlex);
  // Subtle dihedral soar when gliding
  p.y += aFlex * 0.11 * (1.0 - smoothstep(0.25, 0.92, cycle));

  vec4 mvPosition = modelViewMatrix * instanceMatrix * vec4(p, 1.0);
  vFlex = aFlex;
  gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}`;

const fragment = /* glsl */ `
uniform vec3 uColor;
uniform vec3 uRimColor;
uniform float uOpacity;
varying float vFlex;
#include <fog_pars_fragment>
void main() {
  vec3 col = mix(uColor, uRimColor, vFlex * 0.35);
  gl_FragColor = vec4(col, uOpacity);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  #include <fog_fragment>
}`;

/**
 * Distant soaring Himalayan eagles circling above the valley peaks and lake basin.
 * Single InstancedMesh draw call; ducks away cleanly during monsoon rain or deep night.
 */
export function Birds() {
  const tier = useExperience((s) => s.tier);
  const count = tier === "high" ? 12 : tier === "medium" ? 8 : 5;
  const meshRef = useRef<InstancedMesh>(null);

  const geometry = useMemo(() => makeBirdGeometry(), []);
  const material = useMemo(
    () =>
      new ShaderMaterial({
        vertexShader: vertex,
        fragmentShader: fragment,
        side: DoubleSide,
        transparent: true,
        depthWrite: false,
        fog: true,
        uniforms: UniformsUtils.merge([
          UniformsLib.fog,
          {
            uTime: { value: 0 },
            uColor: { value: new Color("#1d2629") },
            uRimColor: { value: new Color("#4c5659") },
            uOpacity: { value: 0.9 },
          },
        ]),
      }),
    [],
  );

  const specs = useMemo<BirdSpec[]>(() => {
    const rand = mulberry32(417);
    return Array.from({ length: count }, (_, i) => {
      const high = i < Math.ceil(count * 0.6);
      return high
        ? {
            cx: (rand() - 0.5) * 140,
            cz: -110 - rand() * 160,
            rx: 48 + rand() * 56,
            rz: 34 + rand() * 44,
            y: 78 + rand() * 62,
            bob: 3.5 + rand() * 5,
            speed: 0.08 + rand() * 0.055,
            phase: rand() * Math.PI * 2,
            scale: 1.55 + rand() * 0.85,
            dir: rand() > 0.5 ? 1 : -1,
          }
        : {
            cx: (rand() - 0.5) * 52,
            cz: -8 - rand() * 34,
            rx: 28 + rand() * 26,
            rz: 18 + rand() * 18,
            y: 16 + rand() * 16,
            bob: 1.2 + rand() * 2.2,
            speed: 0.14 + rand() * 0.08,
            phase: rand() * Math.PI * 2,
            scale: 0.85 + rand() * 0.35,
            dir: rand() > 0.5 ? 1 : -1,
          };
    });
  }, [count]);

  useEffect(() => () => { geometry.dispose(); material.dispose(); }, [geometry, material]);

  useFrame(({ clock }) => {
    const mesh = meshRef.current;
    if (!mesh) return;
    const t = experienceStore.getState().reducedMotion ? 8.0 : clock.elapsedTime;
    const vis = Math.max(0, 1 - atmo.rain * 1.4) * Math.max(0, 1 - frame.night * 1.35);
    mesh.visible = vis > 0.04;
    if (!mesh.visible) return;

    material.uniforms.uTime.value = t;
    material.uniforms.uOpacity.value = 0.88 * vis;
    material.uniforms.uRimColor.value.copy(atmo.sun).multiplyScalar(0.32).addScalar(0.14);

    for (let i = 0; i < specs.length; i++) {
      const b = specs[i];
      const a = b.phase + t * b.speed * b.dir;
      const x = b.cx + Math.cos(a) * b.rx;
      const z = b.cz + Math.sin(a) * b.rz;
      const y = b.y + Math.sin(a * 2.0 + b.phase) * b.bob;

      const tx = -Math.sin(a) * b.rx * b.dir;
      const tz = Math.cos(a) * b.rz * b.dir;
      const ty = Math.cos(a * 2.0 + b.phase) * b.bob * 0.12;

      _pos.set(x, y, z);
      _fwd.set(tx, ty, tz).normalize();
      _right.crossVectors(_up, _fwd).normalize();
      const bank = b.dir * 0.28;
      _basis.makeBasis(_right, _up, _fwd);
      _quat.setFromRotationMatrix(_basis);
      _quat.multiply(_bankQuat.setFromAxisAngle(_fwd, bank * 0.45));
      _scale.setScalar(b.scale);
      _mat.compose(_pos, _quat, _scale);
      mesh.setMatrixAt(i, _mat);
    }
    mesh.instanceMatrix.needsUpdate = true;
  });

  return <instancedMesh ref={meshRef} args={[geometry, material, count]} frustumCulled={false} renderOrder={2} />;
}
