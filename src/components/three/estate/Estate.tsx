"use client";

import { useFrame } from "@react-three/fiber";
import { useMemo } from "react";
import {
  Color,
  DoubleSide,
  Material,
  MeshStandardMaterial,
  PlaneGeometry,
  ShaderMaterial,
  UniformsLib,
  UniformsUtils,
  Vector3,
} from "three";
import { estate } from "@/data/estate";
import { atmo } from "@/lib/atmosphere";
import { sunDirection } from "../world/sun";
import { cloudLoft, cottage, heroVilla, jetty, lakeVilla, pavilion, poolDeck, yogaDeck } from "./buildings";
import { Kit, type MatKey } from "./kit";
import { Boat } from "./Boat";
import { Interiors } from "./Interiors";
import { Lanterns } from "./Lanterns";
import { Paths } from "./Paths";

const WARM = new Color("#ffb45e");

function makeMaterials(): Partial<Record<MatKey, Material>> {
  const std = (color: string, roughness = 0.85, extra: Partial<MeshStandardMaterial> = {}) =>
    Object.assign(new MeshStandardMaterial({ color, roughness, metalness: 0, flatShading: true }), extra);
  return {
    timber: std("#8d6a48"),
    timberDark: std("#4b3828"),
    roofSlate: std("#3f4b49", 0.7),
    roofThatch: std("#a08a62", 0.95),
    plaster: std("#e9e3d6", 0.9),
    stone: std("#b3ad9f", 0.95),
    glass: new MeshStandardMaterial({
      color: "#9fbfc4",
      roughness: 0.08,
      metalness: 0.1,
      transparent: true,
      opacity: 0.18,
      depthWrite: false,
      side: DoubleSide,
      emissive: WARM,
      emissiveIntensity: 0,
    }),
    window: new MeshStandardMaterial({ color: "#2c3a3a", roughness: 0.3, emissive: WARM, emissiveIntensity: 0 }),
    lantern: new MeshStandardMaterial({ color: "#5a4630", roughness: 0.6, emissive: "#ffa63d", emissiveIntensity: 0 }),
  };
}

const poolVertex = /* glsl */ `
varying vec3 vWorld;
#include <fog_pars_vertex>
void main() {
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vWorld = wp.xyz;
  vec4 mvPosition = viewMatrix * wp;
  gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}`;
const poolFragment = /* glsl */ `
uniform float uTime;
uniform vec3 uShallow;
uniform vec3 uSky;
uniform vec3 uSunColor;
uniform vec3 uSunDir;
uniform float uGlow;
varying vec3 vWorld;
#include <fog_pars_fragment>
void main() {
  vec2 p = vWorld.xz;
  vec2 g = vec2(cos(p.x * 1.7 + uTime * 1.3), sin(p.y * 2.1 - uTime * 1.1)) * 0.05
         + vec2(sin(p.y * 3.3 + uTime * 0.9), cos(p.x * 2.9 + uTime * 1.6)) * 0.03;
  vec3 N = normalize(vec3(-g.x, 1.0, -g.y));
  vec3 V = normalize(cameraPosition - vWorld);
  float fres = 0.04 + 0.96 * pow(1.0 - max(dot(N, V), 0.0), 5.0);
  // Caustic-like bright web
  float c = abs(sin(p.x * 2.6 + sin(p.y * 1.9 + uTime) * 1.4) * sin(p.y * 2.4 + sin(p.x * 1.7 - uTime * 0.8) * 1.3));
  vec3 col = uShallow * (0.9 + 0.35 * smoothstep(0.75, 1.0, c));
  col = mix(col, uSky, fres * 0.8);
  vec3 R = reflect(-V, N);
  col += uSunColor * pow(max(dot(R, uSunDir), 0.0), 120.0) * 2.0;
  // Underwater lights after dusk
  col += vec3(0.2, 0.75, 0.8) * uGlow * 0.35;
  gl_FragColor = vec4(col, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  #include <fog_fragment>
}`;

/**
 * The whole built estate: villas, cottages, lofts, pavilions, pool, jetty and yoga deck are
 * assembled with the Kit and merged into one mesh per material (≈9 draw calls). Glow materials
 * follow the atmosphere so windows and lanterns light up from dusk.
 */
export function Estate() {
  const { meshes, materials, pool } = useMemo(() => {
    const k = new Kit();
    heroVilla(k);
    estate.lakeVillas.forEach((v) => lakeVilla(k, v.x, v.z, v.floorY, 8, 7.5, 3.4, 0.5 * Math.atan2(v.x, v.z + 40)));
    estate.cottages.forEach(([x, z]) => cottage(k, x, z));
    estate.cloudLofts.forEach(([x, z]) => cloudLoft(k, x, z));
    pavilion(k, estate.spa.x, estate.spa.z, 9, 8, true);
    pavilion(k, estate.restaurant.x, estate.restaurant.z, 13, 9, false);
    const p = poolDeck(k);
    jetty(k);
    yogaDeck(k);
    const geos = k.build();
    const mats = makeMaterials();
    return {
      meshes: [...geos].map(([key, geometry]) => ({ key, geometry, material: mats[key]! })),
      materials: mats,
      pool: p,
    };
  }, []);

  const poolMaterial = useMemo(
    () =>
      new ShaderMaterial({
        vertexShader: poolVertex,
        fragmentShader: poolFragment,
        fog: true,
        uniforms: UniformsUtils.merge([
          UniformsLib.fog,
          {
            uTime: { value: 0 },
            uShallow: { value: new Color("#3fc1c0") },
            uSky: { value: new Color() },
            uSunColor: { value: new Color() },
            uSunDir: { value: new Vector3() },
            uGlow: { value: 0 },
          },
        ]),
      }),
    [],
  );
  const poolGeometry = useMemo(() => {
    const g = new PlaneGeometry(estate.pool.w + 4, estate.pool.d + 0.3);
    g.rotateX(-Math.PI / 2);
    return g;
  }, []);

  useFrame(({ clock }) => {
    const glow = atmo.glow;
    (materials.window as MeshStandardMaterial).emissiveIntensity = 0.05 + glow * 2.2;
    (materials.glass as MeshStandardMaterial).emissiveIntensity = glow * 0.35;
    (materials.lantern as MeshStandardMaterial).emissiveIntensity = 0.2 + glow * 3;
    const u = poolMaterial.uniforms;
    u.uTime.value = clock.elapsedTime;
    u.uSky.value.copy(atmo.skyHorizon).lerp(atmo.skyTop, 0.4);
    u.uSunColor.value.copy(atmo.sun);
    u.uGlow.value = glow;
    sunDirection(u.uSunDir.value);
  });

  return (
    <group>
      {meshes.map((m) => (
        <mesh
          key={m.key}
          geometry={m.geometry}
          material={m.material}
          renderOrder={m.key === "glass" ? 5 : 0}
        />
      ))}
      <mesh geometry={poolGeometry} material={poolMaterial} position={[estate.pool.x, pool.waterY, estate.pool.z - 0.15]} />
      <Paths />
      <Lanterns />
      <Boat />
      <Interiors />
    </group>
  );
}
