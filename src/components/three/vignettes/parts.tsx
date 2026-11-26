"use client";

import { useFrame } from "@react-three/fiber";
import { useMemo } from "react";
import {
  AdditiveBlending,
  BackSide,
  BufferAttribute,
  BufferGeometry,
  Color,
  CylinderGeometry,
  NormalBlending,
  PerspectiveCamera,
  ShaderMaterial,
  Vector3,
} from "three";

/** Shared, mutable per-vignette state. Written by the renderer, read by scene contents. */
export type VState = {
  /** Animation clock (s); advances only while the vignette is on screen and motion is allowed. */
  t: number;
  /** Eased 0..1 hover weight from the card. */
  hover: number;
  /** Viewport height in device pixels (for point-size scaling). */
  viewH: number;
  active: boolean;
  camera: PerspectiveCamera;
};

export type Vec3 = [number, number, number];

/**
 * Gradient sky dome with an optional sun glow. Not fogged, writes no depth, so it always
 * sits behind the vignette's contents.
 */
export function SkyDome({
  top,
  horizon,
  bottom,
  sun,
  sunColor = "#ffd9a0",
  sunSize = 0.9994,
  glow = 0.35,
  stars = 0,
  v,
  sunPath,
}: {
  top: string;
  horizon: string;
  bottom: string;
  sun?: Vec3;
  sunColor?: string;
  sunSize?: number;
  glow?: number;
  stars?: number;
  v?: VState;
  /** Animates the sun direction from the vignette clock. */
  sunPath?: (t: number, out: Vector3) => void;
}) {
  const mat = useMemo(
    () =>
      new ShaderMaterial({
        side: BackSide,
        depthWrite: false,
        fog: false,
        uniforms: {
          uTop: { value: new Color(top) },
          uHorizon: { value: new Color(horizon) },
          uBottom: { value: new Color(bottom) },
          uSun: { value: new Vector3(...(sun ?? [0, -1, 0])).normalize() },
          uSunColor: { value: new Color(sunColor) },
          uSunSize: { value: sunSize },
          uGlow: { value: sun ? glow : 0 },
          uStars: { value: stars },
        },
        vertexShader: /* glsl */ `
          varying vec3 vDir;
          void main() {
            vDir = normalize(position);
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          }`,
        fragmentShader: /* glsl */ `
          uniform vec3 uTop, uHorizon, uBottom, uSun, uSunColor;
          uniform float uSunSize, uGlow, uStars;
          varying vec3 vDir;
          float hash(vec3 p) { return fract(sin(dot(p, vec3(12.9898, 78.233, 45.164))) * 43758.5453); }
          void main() {
            vec3 d = normalize(vDir);
            float y = d.y;
            vec3 c = y > 0.0 ? mix(uHorizon, uTop, pow(smoothstep(0.0, 0.7, y), 0.8))
                             : mix(uHorizon, uBottom, smoothstep(0.0, 0.25, -y));
            float s = max(dot(d, uSun), 0.0);
            c += uSunColor * uGlow * (pow(s, 24.0) * 0.6 + pow(s, 4.0) * 0.25);
            c = mix(c, uSunColor * 1.6, smoothstep(uSunSize, uSunSize + 0.0004, s) * step(0.001, uGlow));
            if (uStars > 0.0 && y > 0.05) {
              vec3 cell = floor(d * 180.0);
              float h = hash(cell);
              c += vec3(step(1.0 - 0.012 * uStars, h)) * smoothstep(0.05, 0.4, y) * 0.9;
            }
            gl_FragColor = vec4(c, 1.0);
            #include <tonemapping_fragment>
            #include <colorspace_fragment>
          }`,
      }),
    [top, horizon, bottom, sun, sunColor, sunSize, glow, stars],
  );

  useFrame(() => {
    if (!v?.active || !sunPath) return;
    sunPath(v.t, mat.uniforms.uSun.value as Vector3);
    (mat.uniforms.uSun.value as Vector3).normalize();
  });

  return (
    <mesh material={mat} renderOrder={-1} frustumCulled={false}>
      <sphereGeometry args={[80, 24, 12]} />
    </mesh>
  );
}

/**
 * GPU particles that rise from a footprint and fade: steam, sparks, incense.
 * All motion is in the vertex shader from one time uniform.
 */
export function RisingParticles({
  v,
  count,
  origin,
  spread = [0.4, 0, 0.4],
  height = 1.5,
  speed = 0.25,
  size = 0.25,
  grow = 1.5,
  sway = 0.15,
  color = "#ffffff",
  opacity = 0.5,
  additive = false,
}: {
  v: VState;
  count: number;
  origin: Vec3;
  spread?: Vec3;
  height?: number;
  speed?: number;
  size?: number;
  grow?: number;
  sway?: number;
  color?: string;
  opacity?: number;
  additive?: boolean;
}) {
  const { geo, mat } = useMemo(() => {
    const g = new BufferGeometry();
    const seeds = new Float32Array(count * 4);
    const pos = new Float32Array(count * 3);
    const r = rng(count * 131 + Math.round(origin[0] * 97 + origin[2] * 53));
    for (let i = 0; i < count * 4; i++) seeds[i] = r();
    g.setAttribute("position", new BufferAttribute(pos, 3));
    g.setAttribute("seed", new BufferAttribute(seeds, 4));
    const m = new ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: additive ? AdditiveBlending : NormalBlending,
      uniforms: {
        uTime: { value: 0 },
        uOrigin: { value: new Vector3(...origin) },
        uSpread: { value: new Vector3(...spread) },
        uHeight: { value: height },
        uSpeed: { value: speed },
        uSize: { value: size },
        uGrow: { value: grow },
        uSway: { value: sway },
        uScale: { value: 400 },
        uColor: { value: new Color(color) },
        uOpacity: { value: opacity },
      },
      vertexShader: /* glsl */ `
        attribute vec4 seed;
        uniform float uTime, uHeight, uSpeed, uSize, uGrow, uSway, uScale;
        uniform vec3 uOrigin, uSpread;
        varying float vAlpha;
        void main() {
          float life = fract(uTime * uSpeed * (0.7 + 0.6 * seed.x) + seed.y);
          vec3 p = uOrigin + vec3((seed.z - 0.5) * uSpread.x, life * uHeight, (seed.w - 0.5) * uSpread.z);
          p.x += sin(uTime * 1.3 + seed.y * 6.283) * uSway * life;
          p.z += cos(uTime * 1.1 + seed.x * 6.283) * uSway * 0.6 * life;
          vAlpha = smoothstep(0.0, 0.15, life) * (1.0 - life);
          vec4 mv = modelViewMatrix * vec4(p, 1.0);
          gl_Position = projectionMatrix * mv;
          gl_PointSize = uSize * (0.6 + life * uGrow) * uScale / max(0.1, -mv.z);
        }`,
      fragmentShader: /* glsl */ `
        uniform vec3 uColor;
        uniform float uOpacity;
        varying float vAlpha;
        void main() {
          float d = length(gl_PointCoord - 0.5);
          float a = smoothstep(0.5, 0.05, d) * vAlpha * uOpacity;
          if (a < 0.003) discard;
          gl_FragColor = vec4(uColor, a);
          #include <colorspace_fragment>
        }`,
    });
    return { geo: g, mat: m };
  }, [count, origin, spread, height, speed, size, grow, sway, color, opacity, additive]);

  useFrame(() => {
    if (!v.active) return;
    mat.uniforms.uTime.value = v.t;
    // World size → pixels for this viewport and camera
    mat.uniforms.uScale.value = v.viewH / (2 * Math.tan((v.camera.fov * Math.PI) / 360));
  });

  return <points geometry={geo} material={mat} frustumCulled={false} />;
}

/** Canoe hull: a half-pipe pinched toward both ends. Length along x. */
export function hullGeometry(length: number, beam: number, depth: number) {
  const g = new CylinderGeometry(0.5, 0.5, 1, 10, 8, true, Math.PI, Math.PI); // the y<0 half after rotation
  g.rotateZ(Math.PI / 2);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i); // -0.5..0.5 along the hull
    const pinch = 1 - Math.pow(Math.abs(x) * 2, 2.2) * 0.92;
    p.setXYZ(i, x * length, p.getY(i) * depth * 2 * pinch, p.getZ(i) * beam * pinch);
  }
  g.computeVertexNormals();
  return g.index ? g.toNonIndexed() : g;
}

/** Deterministic PRNG so vignette layouts are stable between reloads. */
export function rng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}
