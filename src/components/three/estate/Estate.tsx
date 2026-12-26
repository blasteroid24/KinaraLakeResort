"use client";

import { useGLTF } from "@react-three/drei";
import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import {
  BoxGeometry,
  BufferAttribute,
  BufferGeometry,
  Color,
  Euler,
  InstancedMesh,
  Matrix4,
  Mesh,
  PlaneGeometry,
  Quaternion,
  ShaderMaterial,
  UniformsLib,
  UniformsUtils,
  Vector3,
} from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { HERO_VILLA, estate, faceLake } from "@/data/estate";
import { atmo } from "@/lib/atmosphere";
import { terrainHeight } from "@/lib/terrain";
import { sunDirection } from "../world/sun";
import { Boat } from "./Boat";
import { Lanterns } from "./Lanterns";
import { Paths } from "./Paths";
import { ResortDressing } from "./ResortDressing";
import { mergeGltfPlacements } from "./glbMerge";
import { getKinaraMaterials } from "./materials";

function groundRange(x: number, z: number, w: number, d: number, rotY: number) {
  const c = Math.cos(rotY);
  const s = Math.sin(rotY);
  let lo = Infinity;
  let hi = -Infinity;
  for (const [lx, lz] of [
    [0, 0],
    [-w / 2, -d / 2],
    [w / 2, -d / 2],
    [-w / 2, d / 2],
    [w / 2, d / 2],
  ]) {
    const h = terrainHeight(x + lx * c + lz * s, z - lx * s + lz * c);
    lo = Math.min(lo, h);
    hi = Math.max(hi, h);
  }
  return { lo, hi };
}

const poolTopY = () => groundRange(estate.pool.x, estate.pool.z, estate.pool.w + 4, estate.pool.d + 6, 0).hi + 0.3;

function makeTransform(x: number, y: number, z: number, rotY = 0) {
  return new Matrix4().compose(
    new Vector3(x, y, z),
    new Quaternion().setFromEuler(new Euler(0, rotY, 0)),
    new Vector3(1, 1, 1),
  );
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
  float c = abs(sin(p.x * 2.6 + sin(p.y * 1.9 + uTime) * 1.4) * sin(p.y * 2.4 + sin(p.x * 1.7 - uTime * 0.8) * 1.3));
  vec3 col = uShallow * (0.9 + 0.35 * smoothstep(0.75, 1.0, c));
  col = mix(col, uSky, fres * 0.8);
  vec3 R = reflect(-V, N);
  col += uSunColor * pow(max(dot(R, uSunDir), 0.0), 120.0) * 2.0;
  col += vec3(0.2, 0.75, 0.8) * uGlow * 0.35;
  gl_FragColor = vec4(col, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  #include <fog_fragment>
}`;

const MODEL_PATHS = [
  "/models/hero_villa.glb",
  "/models/lake_villa.glb",
  "/models/garden_cottage.glb",
  "/models/cloud_loft.glb",
  "/models/spa_pavilion.glb",
  "/models/restaurant_pavilion.glb",
  "/models/jetty.glb",
  "/models/yoga_deck.glb",
  "/models/pool_deck.glb",
  "/models/prop_lounger.glb",
] as const;

/** Instanced Higgsfield-sculpted teak deck loungers placed on villa decks & pool terrace (1 draw call). */
function DeckLoungers({ poolTop }: { poolTop: number }) {
  const gltf = useGLTF("/models/prop_lounger.glb");
  const meshRef = useRef<InstancedMesh>(null);

  const { geo, mat, transforms } = useMemo(() => {
    let found: Mesh | null = null;
    gltf.scene.traverse((o) => {
      if (!found && (o as Mesh).isMesh) found = o as Mesh;
    });
    const m = found as unknown as Mesh;
    const mat = Array.isArray(m.material) ? m.material[0] : m.material;

    const list: Matrix4[] = [];
    // Hero Lake Villa deck (z = 61 - 7.2 = 53.8, floorY = 4)
    for (const lx of [-2.6, 2.6]) {
      list.push(makeTransform(lx, HERO_VILLA.floorY, HERO_VILLA.z - 7.2, 0));
    }
    // Side lake villas decks
    for (const v of estate.lakeVillas) {
      const rot = 0.5 * Math.atan2(v.x, v.z + 40);
      const base = makeTransform(v.x, v.floorY, v.z, rot);
      for (const lx of [-1.9, 1.9]) {
        list.push(base.clone().multiply(makeTransform(lx, 0, -5.4, 0)));
      }
    }
    // Poolside sun loungers
    for (let i = -2; i <= 2; i++) {
      list.push(makeTransform(estate.pool.x + i * 2.1, poolTop, estate.pool.z + estate.pool.d / 2 + 1.4, 0));
    }
    return { geo: m.geometry, mat, transforms: list };
  }, [gltf.scene, poolTop]);

  useEffect(() => {
    const inst = meshRef.current;
    if (!inst) return;
    transforms.forEach((m, i) => inst.setMatrixAt(i, m));
    inst.instanceMatrix.needsUpdate = true;
    inst.computeBoundingSphere();
  }, [transforms]);

  return (
    <instancedMesh
      ref={meshRef}
      args={[geo, mat, transforms.length]}
      castShadow
      receiveShadow
    />
  );
}

/** Builds a terrain-conforming soft contact-AO decal skirt beneath each building footprint. */
function buildContactAO(items: { x: number; z: number; w: number; d: number; rot: number; strength: number }[]): BufferGeometry {
  const parts: BufferGeometry[] = [];
  for (const it of items) {
    const pad = 2.6;
    const g = new PlaneGeometry(it.w + pad * 2, it.d + pad * 2, 6, 6);
    g.rotateX(-Math.PI / 2);
    const pos = g.attributes.position;
    const alpha = new Float32Array(pos.count);
    const c = Math.cos(it.rot);
    const s = Math.sin(it.rot);
    for (let i = 0; i < pos.count; i++) {
      const lx = pos.getX(i);
      const lz = pos.getZ(i);
      // Smooth elliptical contact shadow: dark under walls, smoothly zero at outer margin
      const halfW = it.w * 0.5 + pad;
      const halfD = it.d * 0.5 + pad;
      const rx = Math.abs(lx) / halfW;
      const rz = Math.abs(lz) / halfD;
      const innerX = (it.w * 0.5 + 0.1) / halfW;
      const innerZ = (it.d * 0.5 + 0.1) / halfD;
      const edge = Math.hypot(Math.max(0, rx - innerX) / (1 - innerX), Math.max(0, rz - innerZ) / (1 - innerZ));
      const t = Math.min(1, edge);
      const fade = 1 - t * t * (3 - 2 * t);
      alpha[i] = fade * it.strength;
      const wx = it.x + lx * c + lz * s;
      const wz = it.z - lx * s + lz * c;
      pos.setXYZ(i, wx, terrainHeight(wx, wz) + 0.045, wz);
    }
    g.setAttribute("aAlpha", new BufferAttribute(alpha, 1));
    parts.push(g.index ? g.toNonIndexed() : g);
  }
  return mergeGeometries(parts)!;
}

const aoVertex = /* glsl */ `
attribute float aAlpha;
varying float vAlpha;
varying float vDist;
void main() {
  vAlpha = aAlpha;
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  vDist = -mv.z;
  gl_Position = projectionMatrix * mv;
}`;

const aoFragment = /* glsl */ `
varying float vAlpha;
varying float vDist;
void main() {
  // Fades out before cloud height, where it would draw as dark squares over the fog.
  gl_FragColor = vec4(0.03, 0.04, 0.03, vAlpha * (1.0 - smoothstep(140.0, 260.0, vDist)));
}`;

/**
 * The whole built estate: Blender-refined architectural GLBs merged by shared Poly Haven PBR
 * material (≈12 draw calls total), paired with instanced Higgsfield teak loungers, boat,
 * interiors, lanterns, and stone paths.
 */
export function Estate() {
  const heroGltf = useGLTF("/models/hero_villa.glb");
  const villaGltf = useGLTF("/models/lake_villa.glb");
  const cottageGltf = useGLTF("/models/garden_cottage.glb");
  const loftGltf = useGLTF("/models/cloud_loft.glb");
  const spaGltf = useGLTF("/models/spa_pavilion.glb");
  const restGltf = useGLTF("/models/restaurant_pavilion.glb");
  const jettyGltf = useGLTF("/models/jetty.glb");
  const yogaGltf = useGLTF("/models/yoga_deck.glb");
  const poolGltf = useGLTF("/models/pool_deck.glb");

  const { meshes, lib, pool, plinthTransforms, aoGeo } = useMemo(() => {
    const lib = getKinaraMaterials();
    const poolTop = poolTopY();

    const plinths: Matrix4[] = [];
    const aoItems: { x: number; z: number; w: number; d: number; rot: number; strength: number }[] = [];
    const addPlinth = (x: number, floorY: number, z: number, w: number, d: number, rot: number, depth = 3.2) => {
      const m = new Matrix4().compose(
        new Vector3(x, floorY - depth * 0.5 + 0.02, z),
        new Quaternion().setFromEuler(new Euler(0, rot, 0)),
        new Vector3(w, depth, d),
      );
      plinths.push(m);
      aoItems.push({ x, z, w: w + 0.6, d: d + 0.6, rot, strength: 0.42 });
    };

    const placements: { scene: typeof heroGltf.scene; matrix: Matrix4 }[] = [
      { scene: heroGltf.scene, matrix: makeTransform(HERO_VILLA.x, HERO_VILLA.floorY, HERO_VILLA.z, 0) },
      ...estate.lakeVillas.map((v) => ({
        scene: villaGltf.scene,
        matrix: makeTransform(v.x, v.floorY, v.z, 0.5 * Math.atan2(v.x, v.z + 40)),
      })),
      ...estate.cottages.map(([x, z]) => {
        const rot = faceLake(x, z);
        const { hi } = groundRange(x, z, 8, 8.5, rot);
        addPlinth(x, hi + 0.35, z, 7.6, 8.0, rot);
        return { scene: cottageGltf.scene, matrix: makeTransform(x, hi + 0.35, z, rot) };
      }),
      ...estate.cloudLofts.map(([x, z]) => {
        const rot = faceLake(x, z);
        const { hi } = groundRange(x, z, 9, 10, rot);
        addPlinth(x, hi + 0.4, z, 8.6, 9.2, rot, 3.8);
        return { scene: loftGltf.scene, matrix: makeTransform(x, hi + 0.4, z, rot) };
      }),
      (() => {
        const rot = faceLake(estate.spa.x, estate.spa.z);
        const { hi } = groundRange(estate.spa.x, estate.spa.z, 11, 10, rot);
        addPlinth(estate.spa.x, hi + 0.3, estate.spa.z, 10.6, 9.4, rot);
        return { scene: spaGltf.scene, matrix: makeTransform(estate.spa.x, hi + 0.3, estate.spa.z, rot) };
      })(),
      (() => {
        const rot = faceLake(estate.restaurant.x, estate.restaurant.z);
        const { hi } = groundRange(estate.restaurant.x, estate.restaurant.z, 15, 11, rot);
        addPlinth(estate.restaurant.x, hi + 0.3, estate.restaurant.z, 14.4, 10.4, rot);
        return { scene: restGltf.scene, matrix: makeTransform(estate.restaurant.x, hi + 0.3, estate.restaurant.z, rot) };
      })(),
      { scene: jettyGltf.scene, matrix: new Matrix4() },
      (() => {
        const y = terrainHeight(estate.yoga.x, estate.yoga.z) + 0.15;
        aoItems.push({ x: estate.yoga.x, z: estate.yoga.z, w: 8.2, d: 8.2, rot: 0, strength: 0.36 });
        return { scene: yogaGltf.scene, matrix: makeTransform(estate.yoga.x, y, estate.yoga.z, 0) };
      })(),
      (() => {
        aoItems.push({ x: estate.pool.x, z: estate.pool.z, w: estate.pool.w + 4.4, d: estate.pool.d + 5.2, rot: 0, strength: 0.38 });
        return { scene: poolGltf.scene, matrix: makeTransform(estate.pool.x, poolTop, estate.pool.z, 0) };
      })(),
    ];

    const merged = mergeGltfPlacements(placements);
    return {
      meshes: [...merged].map(([key, geometry]) => ({
        key,
        geometry,
        material: lib.all[key] ?? lib.all.mat_timber,
      })),
      lib,
      pool: { top: poolTop, waterY: poolTop - 0.22 },
      plinthTransforms: plinths,
      aoGeo: buildContactAO(aoItems),
    };
  }, [heroGltf, villaGltf, cottageGltf, loftGltf, spaGltf, restGltf, jettyGltf, yogaGltf, poolGltf]);

  const plinthRef = useRef<InstancedMesh>(null);
  const plinthGeo = useMemo(() => new BoxGeometry(1, 1, 1), []);
  const aoMat = useMemo(
    () =>
      new ShaderMaterial({
        vertexShader: aoVertex,
        fragmentShader: aoFragment,
        transparent: true,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -1,
      }),
    [],
  );

  useEffect(() => {
    const inst = plinthRef.current;
    if (!inst) return;
    plinthTransforms.forEach((m, i) => inst.setMatrixAt(i, m));
    inst.instanceMatrix.needsUpdate = true;
    inst.computeBoundingSphere();
  }, [plinthTransforms]);

  useEffect(() => {
    return () => {
      plinthGeo.dispose();
      aoGeo.dispose();
      aoMat.dispose();
    };
  }, [plinthGeo, aoGeo, aoMat]);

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
    lib.windowGlow.emissiveIntensity = 0.06 + glow * 2.4;
    lib.glass.emissiveIntensity = glow * 0.28;
    lib.lanternGlow.emissiveIntensity = 0.25 + glow * 3.4;
    const u = poolMaterial.uniforms;
    u.uTime.value = clock.elapsedTime;
    u.uSky.value.copy(atmo.skyHorizon).lerp(atmo.skyTop, 0.4);
    u.uSunColor.value.copy(atmo.sun);
    u.uGlow.value = glow;
    sunDirection(u.uSunDir.value);
  });

  return (
    <group>
      {meshes.map((m) => {
        const isGlass = m.key === "mat_glass";
        const isGlow = m.key === "mat_window_glow" || m.key === "mat_lantern_glow";
        return (
          <mesh
            key={m.key}
            geometry={m.geometry}
            material={m.material}
            castShadow={!isGlass && !isGlow}
            receiveShadow={!isGlass && !isGlow}
            renderOrder={isGlass ? 5 : 0}
          />
        );
      })}
      {/* Stone retaining foundation skirts anchor hillside buildings firmly into the terrain */}
      <instancedMesh
        ref={plinthRef}
        args={[plinthGeo, lib.all.mat_stone, plinthTransforms.length]}
        castShadow
        receiveShadow
      />
      {/* Soft perimeter contact ambient occlusion hugs the terrain around each footprint */}
      <mesh geometry={aoGeo} material={aoMat} renderOrder={1} />
      <mesh
        geometry={poolGeometry}
        material={poolMaterial}
        position={[estate.pool.x, pool.waterY, estate.pool.z - 0.15]}
      />
    </group>
  );
}

/** Everything placed around the buildings. Streams in after them. */
export function EstateDetails() {
  const top = useMemo(() => poolTopY(), []);
  return (
    <>
      <DeckLoungers poolTop={top} />
      <ResortDressing poolTop={top} />
      <Paths />
      <Lanterns />
      <Boat />
    </>
  );
}

MODEL_PATHS.forEach((p) => useGLTF.preload(p));
