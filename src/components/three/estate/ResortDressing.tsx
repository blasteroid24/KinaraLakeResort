"use client";

import { useGLTF } from "@react-three/drei";
import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import {
  BoxGeometry,
  CircleGeometry,
  Color,
  CylinderGeometry,
  DodecahedronGeometry,
  Euler,
  Group,
  InstancedMesh,
  Matrix4,
  MeshBasicMaterial,
  MeshStandardMaterial,
  PointLight,
  Quaternion,
  ShaderMaterial,
  TorusGeometry,
  Vector3,
} from "three";
import { HERO_VILLA, estate, faceLake } from "@/data/estate";
import { atmo } from "@/lib/atmosphere";
import { terrainHeight } from "@/lib/terrain";
import { mergeGltfPlacements } from "./glbMerge";
import { getKinaraMaterials } from "./materials";

function makeTransform(x: number, y: number, z: number, rotY = 0, scale = 1) {
  return new Matrix4().compose(
    new Vector3(x, y, z),
    new Quaternion().setFromEuler(new Euler(0, rotY, 0)),
    new Vector3(scale, scale, scale),
  );
}

const FIREPIT = { x: -10.5, z: 72.4 };
const KAYAKS = [
  { x: -24.1, z: 44.5, rotY: 0.14, phase: 0.2 },
  { x: -19.9, z: 48.2, rotY: -0.22, phase: 2.1 },
];

const flameVertex = /* glsl */ `
uniform float uTime;
varying float vH;
void main() {
  vH = clamp(position.y / 0.62, 0.0, 1.0);
  vec3 p = position;
  float sway = sin(uTime * 7.5 + position.x * 9.0) * 0.06 * vH;
  float pulse = 1.0 + 0.12 * sin(uTime * 11.2 + position.z * 6.0);
  p.x += sway;
  p.z += cos(uTime * 6.4 + position.y * 8.0) * 0.05 * vH;
  p.y *= pulse;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
}`;

const flameFragment = /* glsl */ `
varying float vH;
void main() {
  vec3 base = vec3(1.0, 0.85, 0.35);
  vec3 tip = vec3(0.95, 0.25, 0.05);
  vec3 col = mix(base, tip, smoothstep(0.05, 0.9, vH)) * (1.8 - vH * 0.9);
  float alpha = smoothstep(1.0, 0.12, vH) * 0.92;
  gl_FragColor = vec4(col, alpha);
}`;

const padVertex = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv * 2.0 - 1.0;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`;

const padFragment = /* glsl */ `
varying vec2 vUv;
void main() {
  float r = length(vUv);
  float alpha = smoothstep(1.0, 0.45, r) * 0.72;
  vec3 col = vec3(0.28, 0.25, 0.21);
  gl_FragColor = vec4(col, alpha);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

const DRESSING_MODELS = [
  "/models/prop_dining_set.glb",
  "/models/prop_umbrella.glb",
  "/models/prop_firepit_chair.glb",
  "/models/prop_kayak.glb",
  "/models/prop_planter.glb",
] as const;

/**
 * Lived-in boutique resort dressing (0 Higgsfield credits, Blender-sculpted beveled GLBs):
 * - Stone firepit courtyard with 6 Adirondack chairs, animated glowing flame & flickering fire light
 * - Restaurant al-fresco terrace: 4 dining sets (table + 4 cushioned chairs + brass lantern) + 3 parasols
 * - Pool terrace: 2 parasols, brushed brass entry ladder, teak towel bench + folded spa towels
 * - Jetty life: weathered timber mooring bollards, coiled ropes, and 2 bobbing cedar-strip kayaks
 * - Stoneware planter urns with live seasonal foliage framing villas, pool, spa & yoga deck
 */
export function ResortDressing({ poolTop }: { poolTop: number }) {
  const diningGltf = useGLTF("/models/prop_dining_set.glb");
  const umbrellaGltf = useGLTF("/models/prop_umbrella.glb");
  const chairGltf = useGLTF("/models/prop_firepit_chair.glb");
  const kayakGltf = useGLTF("/models/prop_kayak.glb");
  const planterGltf = useGLTF("/models/prop_planter.glb");

  const fireLight = useRef<PointLight>(null);
  const kayakRefs = useRef<(Group | null)[]>([]);

  const built = useMemo(() => {
    const lib = getKinaraMaterials();
    const fireY = terrainHeight(FIREPIT.x, FIREPIT.z);

    // 1. Merged static dressing GLBs bucketed by shared Poly Haven PBR material (~6 draw calls total).
    const placements: { scene: typeof diningGltf.scene; matrix: Matrix4 }[] = [];

    // Firepit lounge: 6 Adirondack chairs arranged organically facing the stone firepit
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2 + 0.25;
      const dist = 2.65 + (i % 2) * 0.14;
      const cx = FIREPIT.x + Math.cos(a) * dist;
      const cz = FIREPIT.z + Math.sin(a) * dist;
      const cy = terrainHeight(cx, cz);
      // Chair front is +X -> rotate toward firepit center
      const rotY = Math.atan2(-(FIREPIT.z - cz), FIREPIT.x - cx);
      placements.push({ scene: chairGltf.scene, matrix: makeTransform(cx, cy, cz, rotY) });
    }

    // Restaurant terrace al-fresco dining sets (flanking walkway entry overlooking lake)
    const diningSpots: [number, number, number][] = [
      [-18.8, 78.0, 0.2],
      [-15.6, 76.2, -0.35],
      [-7.2, 77.4, 0.4],
      [-4.2, 79.2, -0.15],
    ];
    for (const [dx, dz, rot] of diningSpots) {
      placements.push({ scene: diningGltf.scene, matrix: makeTransform(dx, terrainHeight(dx, dz) + 0.02, dz, rot) });
    }

    // Resort linen parasols: 3 over restaurant terrace + 2 shading poolside loungers
    const umbrellaSpots: [number, number, number, number][] = [
      [-18.8, terrainHeight(-18.8, 78.0) + 0.02, 78.0, 0.3],
      [-15.6, terrainHeight(-15.6, 76.2) + 0.02, 76.2, 1.1],
      [-7.2, terrainHeight(-7.2, 77.4) + 0.02, 77.4, 0.7],
      [estate.pool.x - 4.2, poolTop, estate.pool.z + estate.pool.d / 2 + 1.5, 0.2],
      [estate.pool.x + 4.2, poolTop, estate.pool.z + estate.pool.d / 2 + 1.5, 0.9],
    ];
    for (const [ux, uy, uz, rot] of umbrellaSpots) {
      placements.push({ scene: umbrellaGltf.scene, matrix: makeTransform(ux, uy, uz, rot) });
    }

    // Stoneware planter urns framing Hero Villa deck, side villas, pool corners, spa & yoga deck
    const planterSpots: [number, number, number, number][] = [
      [-4.35, HERO_VILLA.floorY, HERO_VILLA.z - 5.2, 1.0],
      [4.35, HERO_VILLA.floorY, HERO_VILLA.z - 5.2, 1.0],
      [-4.35, HERO_VILLA.floorY, HERO_VILLA.z + 5.6, 1.08],
      [4.35, HERO_VILLA.floorY, HERO_VILLA.z + 5.6, 1.08],
      [estate.pool.x - 7.8, poolTop, estate.pool.z - 3.0, 1.12],
      [estate.pool.x + 7.8, poolTop, estate.pool.z - 3.0, 1.12],
      [estate.pool.x - 7.8, poolTop, estate.pool.z + 4.2, 1.05],
      [estate.pool.x + 7.8, poolTop, estate.pool.z + 4.2, 1.05],
      [estate.yoga.x - 3.6, terrainHeight(estate.yoga.x - 3.6, estate.yoga.z - 2.6) + 0.14, estate.yoga.z - 2.6, 0.95],
      [estate.yoga.x + 3.6, terrainHeight(estate.yoga.x + 3.6, estate.yoga.z - 2.6) + 0.14, estate.yoga.z - 2.6, 0.95],
      [estate.spa.x - 4.2, terrainHeight(estate.spa.x - 4.2, estate.spa.z - 5.0) + 0.2, estate.spa.z - 5.0, 1.15],
      [estate.spa.x + 4.2, terrainHeight(estate.spa.x + 4.2, estate.spa.z - 5.0) + 0.2, estate.spa.z - 5.0, 1.15],
    ];
    for (const v of estate.lakeVillas) {
      const rot = faceLake(v.x, v.z + 40);
      const c = Math.cos(rot);
      const s = Math.sin(rot);
      for (const lx of [-3.4, 3.4]) {
        planterSpots.push([v.x + lx * c + -5.0 * s, v.floorY, v.z - lx * s + -5.0 * c, 0.96]);
      }
    }
    for (const [px, py, pz, sc] of planterSpots) {
      placements.push({ scene: planterGltf.scene, matrix: makeTransform(px, py, pz, px * 0.4, sc) });
    }

    const staticMeshes = [...mergeGltfPlacements(placements)].map(([key, geometry]) => ({
      key,
      geometry,
      material: lib.all[key] ?? lib.all.mat_timber,
    }));

    // 2. Planter foliage crowns (1 instanced draw call tinted dynamically to live season)
    const crownGeo = new DodecahedronGeometry(0.32, 1);
    crownGeo.scale(1.15, 0.92, 1.1);
    const crownMat = new MeshStandardMaterial({ color: new Color("#4f7a44"), roughness: 0.88, metalness: 0 });
    const crownMesh = new InstancedMesh(crownGeo, crownMat, planterSpots.length * 3);
    crownMesh.castShadow = true;
    crownMesh.receiveShadow = true;
    const mtx = new Matrix4();
    const q = new Quaternion();
    const scl = new Vector3();
    let idx = 0;
    planterSpots.forEach(([px, py, pz, sc], i) => {
      const offsets = [
        [0, 0.84 * sc, 0, 1.0 * sc],
        [0.14 * sc, 0.72 * sc, 0.1 * sc, 0.68 * sc],
        [-0.14 * sc, 0.74 * sc, -0.09 * sc, 0.72 * sc],
      ];
      offsets.forEach(([ox, oy, oz, r], j) => {
        q.setFromEuler(new Euler(j * 0.3, i * 1.1 + j * 1.7, j * 0.2));
        mtx.compose(new Vector3(px + ox, py + oy, pz + oz), q, scl.setScalar(r));
        crownMesh.setMatrixAt(idx++, mtx);
      });
    });
    crownMesh.computeBoundingSphere();

    // 3. Stone firepit ring, hearth gravel pad, crossed cedar logs & animated flame
    const ringGeo = new TorusGeometry(0.84, 0.21, 10, 20);
    ringGeo.rotateX(Math.PI / 2);
    const ashGeo = new CylinderGeometry(0.7, 0.74, 0.18, 16);
    const ashMat = new MeshStandardMaterial({ color: "#1d1a18", roughness: 0.98 });
    const logGeo = new CylinderGeometry(0.065, 0.08, 0.78, 7);
    const flameGeo = new CylinderGeometry(0.03, 0.24, 0.62, 8, 3);
    flameGeo.translate(0, 0.31, 0);
    const flameMat = new ShaderMaterial({
      vertexShader: flameVertex,
      fragmentShader: flameFragment,
      transparent: true,
      depthWrite: false,
      uniforms: { uTime: { value: 0 } },
    });
    const padGeo = new CircleGeometry(4.1, 24);
    padGeo.rotateX(-Math.PI / 2);
    const padMat = new ShaderMaterial({
      vertexShader: padVertex,
      fragmentShader: padFragment,
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });

    // 4. Jetty mooring bollards + coiled rope rings
    const bollardPts: [number, number][] = [
      [estate.jetty.x - 0.92, 41.6],
      [estate.jetty.x + 0.92, 41.6],
      [estate.jetty.x - 0.92, 49.4],
      [estate.jetty.x + 0.92, 49.4],
      [estate.jetty.x - 0.92, 57.6],
      [estate.jetty.x + 0.92, 57.6],
    ];
    const bolGeo = new CylinderGeometry(0.11, 0.125, 0.72, 9);
    const bolMesh = new InstancedMesh(bolGeo, lib.all.mat_timber_dark, bollardPts.length);
    bolMesh.castShadow = true;
    bolMesh.receiveShadow = true;
    const ropeGeo = new TorusGeometry(0.135, 0.028, 7, 14);
    ropeGeo.rotateX(Math.PI / 2);
    const ropeMat = new MeshStandardMaterial({ color: "#b69c72", roughness: 0.96 });
    const ropeMesh = new InstancedMesh(ropeGeo, ropeMat, bollardPts.length * 2);
    bollardPts.forEach(([bx, bz], i) => {
      mtx.makeTranslation(bx, estate.jetty.deckY + 0.34, bz);
      bolMesh.setMatrixAt(i, mtx);
      mtx.makeTranslation(bx, estate.jetty.deckY + 0.42, bz);
      ropeMesh.setMatrixAt(i * 2, mtx);
      mtx.makeTranslation(bx, estate.jetty.deckY + 0.48, bz);
      ropeMesh.setMatrixAt(i * 2 + 1, mtx);
    });
    bolMesh.computeBoundingSphere();
    ropeMesh.computeBoundingSphere();

    // 5. Poolside brass ladder + teak towel bench + folded spa towels
    const ladderRailGeo = new CylinderGeometry(0.026, 0.026, 1.35, 8);
    const ladderRungGeo = new CylinderGeometry(0.02, 0.02, 0.56, 8);
    ladderRungGeo.rotateZ(Math.PI / 2);
    const benchGeo = new BoxGeometry(1.5, 0.08, 0.48);
    const benchLegGeo = new BoxGeometry(0.08, 0.42, 0.42);
    const towelGeo = new BoxGeometry(0.56, 0.085, 0.34);
    const tealMat = new MeshBasicMaterial({ color: "#3d7a76" });

    // 6. Floating cedar-strip kayaks beside the jetty
    const kayakMeshes = [...mergeGltfPlacements([{ scene: kayakGltf.scene, matrix: new Matrix4() }])].map(
      ([key, geometry]) => ({
        key,
        geometry,
        material: lib.all[key] ?? lib.all.mat_timber,
      }),
    );

    return {
      lib,
      fireY,
      staticMeshes,
      crownGeo,
      crownMat,
      crownMesh,
      ringGeo,
      ashGeo,
      ashMat,
      logGeo,
      flameGeo,
      flameMat,
      padGeo,
      padMat,
      bolGeo,
      bolMesh,
      ropeGeo,
      ropeMat,
      ropeMesh,
      ladderRailGeo,
      ladderRungGeo,
      benchGeo,
      benchLegGeo,
      towelGeo,
      tealMat,
      kayakMeshes,
    };
  }, [diningGltf, umbrellaGltf, chairGltf, kayakGltf, planterGltf, poolTop]);

  useEffect(() => {
    return () => {
      built.staticMeshes.forEach((m) => m.geometry.dispose());
      built.kayakMeshes.forEach((m) => m.geometry.dispose());
      built.crownGeo.dispose();
      built.crownMat.dispose();
      built.ringGeo.dispose();
      built.ashGeo.dispose();
      built.ashMat.dispose();
      built.logGeo.dispose();
      built.flameGeo.dispose();
      built.flameMat.dispose();
      built.padGeo.dispose();
      built.padMat.dispose();
      built.bolGeo.dispose();
      built.ropeGeo.dispose();
      built.ropeMat.dispose();
      built.ladderRailGeo.dispose();
      built.ladderRungGeo.dispose();
      built.benchGeo.dispose();
      built.benchLegGeo.dispose();
      built.towelGeo.dispose();
      built.tealMat.dispose();
    };
  }, [built]);

  useFrame(({ camera, clock }) => {
    const t = clock.elapsedTime;
    built.flameMat.uniforms.uTime.value = t;
    built.crownMat.color.copy(atmo.foliage).lerp(atmo.pine, 0.35);

    if (fireLight.current) {
      // Dimmed, never hidden: changing the number of lights makes three recompile every material.
      if (camera.position.y < 115) {
        const flick = 0.85 + 0.15 * Math.sin(t * 7.8) * Math.sin(t * 3.3 + 0.9);
        fireLight.current.intensity = (5.5 + atmo.glow * 24) * flick;
      }
    }

    KAYAKS.forEach((k, i) => {
      const g = kayakRefs.current[i];
      if (!g) return;
      g.position.set(k.x, Math.sin(t * 1.15 + k.phase) * 0.025, k.z);
      g.rotation.set(
        Math.sin(t * 0.9 + k.phase) * 0.018,
        k.rotY + Math.sin(t * 0.35 + k.phase) * 0.025,
        Math.cos(t * 1.05 + k.phase) * 0.022,
      );
    });
  });

  const poolX = estate.pool.x;
  const poolZ = estate.pool.z;

  return (
    <group>
      {/* Merged Blender dressing sets (chairs, dining sets, parasols, stoneware planters) */}
      {built.staticMeshes.map((m) => (
        <mesh
          key={m.key}
          geometry={m.geometry}
          material={m.material}
          castShadow={m.key !== "mat_lantern_glow"}
          receiveShadow={m.key !== "mat_lantern_glow"}
        />
      ))}

      {/* Planter evergreen crowns tinted smoothly by live season */}
      <primitive object={built.crownMesh} />

      {/* Lakeside stone firepit courtyard */}
      <mesh geometry={built.padGeo} material={built.padMat} position={[FIREPIT.x, built.fireY + 0.03, FIREPIT.z]} renderOrder={1} />
      <group position={[FIREPIT.x, built.fireY, FIREPIT.z]}>
        <mesh geometry={built.ringGeo} material={built.lib.all.mat_stone} position={[0, 0.2, 0]} castShadow receiveShadow />
        <mesh geometry={built.ashGeo} material={built.ashMat} position={[0, 0.1, 0]} receiveShadow />
        <mesh geometry={built.logGeo} material={built.lib.all.mat_timber_dark} position={[0.04, 0.28, 0.02]} rotation={[0.35, 0.2, 1.1]} />
        <mesh geometry={built.logGeo} material={built.lib.all.mat_timber_dark} position={[-0.04, 0.3, -0.02]} rotation={[-0.3, -0.8, 1.05]} />
        <mesh geometry={built.flameGeo} material={built.flameMat} position={[0, 0.19, 0]} renderOrder={3} />
        <pointLight ref={fireLight} position={[0, 0.85, 0]} color="#ff8533" intensity={8} distance={15} decay={2} />
      </group>

      {/* Jetty mooring bollards & coiled ropes */}
      <primitive object={built.bolMesh} />
      <primitive object={built.ropeMesh} />

      {/* Poolside brushed brass ladder dipping cleanly into the water */}
      <group position={[poolX - 6.3, poolTop, poolZ + 0.4]}>
        <mesh geometry={built.ladderRailGeo} material={built.lib.all.mat_brass} position={[0, 0.02, -0.28]} castShadow />
        <mesh geometry={built.ladderRailGeo} material={built.lib.all.mat_brass} position={[0, 0.02, 0.28]} castShadow />
        <mesh geometry={built.ladderRungGeo} material={built.lib.all.mat_brass} position={[0, -0.25, 0]} rotation={[0, Math.PI / 2, 0]} />
        <mesh geometry={built.ladderRungGeo} material={built.lib.all.mat_brass} position={[0, -0.58, 0]} rotation={[0, Math.PI / 2, 0]} />
      </group>

      {/* Teak poolside towel bench + folded cream & teal spa towels */}
      <group position={[poolX + 7.2, poolTop, poolZ + 0.4]}>
        <mesh geometry={built.benchGeo} material={built.lib.all.mat_timber} position={[0, 0.42, 0]} rotation={[0, Math.PI / 2, 0]} castShadow receiveShadow />
        <mesh geometry={built.benchLegGeo} material={built.lib.all.mat_timber_dark} position={[0, 0.21, -0.56]} castShadow />
        <mesh geometry={built.benchLegGeo} material={built.lib.all.mat_timber_dark} position={[0, 0.21, 0.56]} castShadow />
        <mesh geometry={built.towelGeo} material={built.lib.all.mat_int_linen} position={[0, 0.5, -0.26]} castShadow />
        <mesh geometry={built.towelGeo} material={built.lib.all.mat_int_linen} position={[0.02, 0.59, -0.25]} rotation={[0, 0.08, 0]} castShadow />
        <mesh geometry={built.towelGeo} material={built.tealMat} position={[-0.01, 0.5, 0.28]} rotation={[0, -0.05, 0]} castShadow />
      </group>

      {/* Two gently bobbing cedar-strip alpine kayaks tethered beside the jetty */}
      {KAYAKS.map((k, i) => (
        <group
          key={i}
          ref={(el) => {
            kayakRefs.current[i] = el;
          }}
          position={[k.x, 0, k.z]}
          rotation={[0, k.rotY, 0]}
        >
          {built.kayakMeshes.map((m) => (
            <mesh key={m.key} geometry={m.geometry} material={m.material} castShadow receiveShadow />
          ))}
        </group>
      ))}
    </group>
  );
}

DRESSING_MODELS.forEach((p) => useGLTF.preload(p));
