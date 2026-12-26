"use client";

import { ContactShadows, useGLTF } from "@react-three/drei";
import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  BufferGeometry,
  Color,
  Group,
  Matrix4,
  Mesh,
  MeshStandardMaterial,
  PointLight,
  Vector3,
} from "three";
import { HERO_VILLA } from "@/data/estate";
import type { RoomId } from "@/data/site";
import { atmo } from "@/lib/atmosphere";
import { loadTexture } from "@/lib/textures";
import { experienceStore, useExperience } from "@/store/experience";
import { mergeGltfPlacements } from "./glbMerge";
import { getKinaraMaterials } from "./materials";
import { PALETTES } from "./roomLayouts";

const ROOMS: RoomId[] = ["garden-cottage", "lake-villa", "cloud-suite"];
const V = HERO_VILLA;
const ORIGIN: [number, number, number] = [V.x, V.floorY, V.z];
const CENTER = new Vector3(...ORIGIN);

const ss = (x: number) => x * x * (3 - 2 * x);

/**
 * The three refined Blender room interiors inside the Hero Lake Villa, enhanced with:
 * - Ray-traced Blender Cycles AO map on `int_finishes.glb` (`uv1` / `TEXCOORD_1`)
 * - Procedural woven linen & knotted wool rug normals/roughness
 * - Higgsfield oval soaking tub in the Lake Villa suite
 * - Warm practical interior bounce & flickering Cloud Suite fireplace hearth light
 */
export function Interiors() {
  const tier = useExperience((s) => s.tier);
  const room = useExperience((s) => s.room);
  const [settled, setSettled] = useState<RoomId>(room);
  const root = useRef<Group>(null);
  const groups = useRef<Record<string, Group | null>>({});
  const weights = useRef<Record<string, number>>(Object.fromEntries(ROOMS.map((r) => [r, r === room ? 1 : 0])));
  const near = useRef(false);
  const roomLight = useRef<PointLight>(null);
  const hearthLight = useRef<PointLight>(null);
  const [showShadows, setShowShadows] = useState(false);

  const finishesGltf = useGLTF("/models/int_finishes.glb");
  const gcGltf = useGLTF("/models/int_garden_cottage.glb");
  const lvGltf = useGLTF("/models/int_lake_villa.glb");
  const csGltf = useGLTF("/models/int_cloud_suite.glb");
  const tubGltf = useGLTF("/models/prop_tub.glb");

  const built = useMemo(() => {
    const lib = getKinaraMaterials();
    const toMeshes = (map: Map<string, BufferGeometry>) =>
      [...map].map(([key, geometry]) => ({
        key,
        geometry,
        material: lib.all[key] ?? lib.all.mat_int_wood,
      }));

    // Load Cycles-baked ambient occlusion map for the interior shell (glTF TEXCOORD_1 -> channel 1).
    const aoTex = loadTexture("/textures/int_finishes_ao.webp", { repeat: false });
    aoTex.flipY = false;
    aoTex.channel = 1;

    // Extract int_finishes primitives directly so uv1 stays intact (never stripped by mergeGltfPlacements).
    const finishMeshes: { key: string; geometry: BufferGeometry; material: MeshStandardMaterial }[] = [];
    const finishMatClones: { srcKey: string; mat: MeshStandardMaterial }[] = [];
    const clonedByKey = new Map<string, MeshStandardMaterial>();

    finishesGltf.scene.updateMatrixWorld(true);
    finishesGltf.scene.traverse((obj) => {
      if (!(obj as Mesh).isMesh) return;
      const m = obj as Mesh;
      const rawMat = Array.isArray(m.material) ? m.material[0] : m.material;
      const key = rawMat?.name?.replace(/\.\d+$/, "") || "mat_int_wood";
      const srcMat = lib.all[key] ?? lib.all.mat_int_wood;
      let mat = clonedByKey.get(key);
      if (!mat) {
        mat = srcMat.clone();
        if (m.geometry.attributes.uv1) {
          mat.aoMap = aoTex;
          mat.aoMapIntensity = 0.72;
        }
        clonedByKey.set(key, mat);
        finishMatClones.push({ srcKey: key, mat });
      }
      finishMeshes.push({ key, geometry: m.geometry, material: mat });
    });

    const idMat = new Matrix4();
    const rooms: Record<RoomId, ReturnType<typeof toMeshes>> = {
      "garden-cottage": toMeshes(mergeGltfPlacements([{ scene: gcGltf.scene, matrix: idMat }])),
      "lake-villa": toMeshes(mergeGltfPlacements([{ scene: lvGltf.scene, matrix: idMat }])),
      "cloud-suite": toMeshes(mergeGltfPlacements([{ scene: csGltf.scene, matrix: idMat }])),
    };

    let tubMesh: { geometry: BufferGeometry; material: MeshStandardMaterial } | null = null;
    tubGltf.scene.traverse((o) => {
      if (!tubMesh && (o as Mesh).isMesh) {
        const m = o as Mesh;
        tubMesh = {
          geometry: m.geometry,
          material: (Array.isArray(m.material) ? m.material[0] : m.material) as MeshStandardMaterial,
        };
      }
    });

    const targets = Object.fromEntries(
      ROOMS.map((id) => [
        id,
        Object.fromEntries(Object.entries(PALETTES[id]).map(([k, v]) => [k, new Color(v)])),
      ]),
    ) as Record<RoomId, Record<keyof typeof lib.intPalette, Color>>;

    return {
      finishMeshes,
      finishMatClones,
      aoTex,
      rooms,
      lib,
      targets,
      tubMesh: tubMesh as { geometry: BufferGeometry; material: MeshStandardMaterial } | null,
    };
  }, [finishesGltf, gcGltf, lvGltf, csGltf, tubGltf]);

  useEffect(() => {
    return () => {
      built.aoTex.dispose();
      built.finishMatClones.forEach(({ mat }) => mat.dispose());
    };
  }, [built]);

  useFrame(({ camera, clock }, delta) => {
    const dt = Math.min(delta, 0.1);
    const d = camera.position.distanceTo(CENTER);
    const isNear = d < 48;
    if (root.current) root.current.visible = isNear;
    if (isNear !== near.current) {
      near.current = isNear;
      setShowShadows(isNear && experienceStore.getState().tier !== "low");
    }
    if (!isNear) return;

    const reduced = experienceStore.getState().reducedMotion;
    let moving = false;
    for (const id of ROOMS) {
      const target = id === room ? 1 : 0;
      const w = weights.current[id];
      const speed = target > w ? 1.6 : 3.2;
      const next = reduced ? target : w + Math.sign(target - w) * Math.min(Math.abs(target - w), dt * speed);
      weights.current[id] = next;
      if (Math.abs(next - target) > 0.001) moving = true;
      const g = groups.current[id];
      if (!g) continue;
      const incomingDelay = id === room ? Math.max(0, Math.min(1, (next - 0.25) / 0.75)) : next;
      const s = ss(incomingDelay);
      g.visible = s > 0.002;
      g.scale.set(1, Math.max(0.001, s), 1);
      g.position.y = (1 - s) * -0.05;
    }

    const { lib, targets } = built;
    for (const key of Object.keys(lib.intPalette) as (keyof typeof lib.intPalette)[]) {
      lib.intPalette[key].color.lerp(targets[room][key], Math.min(1, dt * 2.5));
    }
    lib.intShade.emissiveIntensity = 0.65 + atmo.glow * 2.8;
    lib.intEmber.emissiveIntensity = 2.2 + atmo.glow * 2.0 + Math.sin(clock.elapsedTime * 5.3) * 0.22;

    // Keep corners naturally shaded via Cycles AO while giving a subtle soft bounce.
    const fill = 0.025 + atmo.glow * 0.055;
    for (const m of Object.values(lib.intPalette)) {
      m.emissive.copy(m.color);
      m.emissiveIntensity = fill;
    }

    // Keep cloned AO finish materials synced to live blended palette colors.
    for (const { srcKey, mat } of built.finishMatClones) {
      const src = lib.all[srcKey];
      if (!src) continue;
      mat.color.copy(src.color);
      mat.emissive.copy(src.emissive);
      mat.emissiveIntensity = src.emissiveIntensity;
    }

    if (roomLight.current) {
      roomLight.current.visible = isNear;
      roomLight.current.intensity = 1.6 + 12 * atmo.glow;
    }
    if (hearthLight.current) {
      const fireOn = isNear && weights.current["cloud-suite"] > 0.08;
      hearthLight.current.visible = isNear; // same light count as roomLight, so one shader variant
      hearthLight.current.intensity = 0;
      if (fireOn) {
        const t = clock.elapsedTime;
        const flick = 0.86 + 0.14 * Math.sin(t * 7.2) * Math.sin(t * 3.1 + 1.2);
        hearthLight.current.intensity = (6 + 9 * atmo.glow) * weights.current["cloud-suite"] * flick;
      }
    }

    if (!moving && settled !== room) setSettled(room);
  });

  const shadowRes = tier === "high" ? 512 : 256;

  return (
    <group ref={root} position={ORIGIN}>
      {built.finishMeshes.map((m, idx) => (
        <mesh key={`${m.key}-${idx}`} geometry={m.geometry} material={m.material} receiveShadow />
      ))}
      <pointLight
        ref={roomLight}
        position={[0, 2.5, -0.8]}
        color="#ffbd73"
        intensity={0}
        distance={14}
        decay={2}
        visible={false}
        userData={{ lightGroup: "interior" }}
      />
      <pointLight
        ref={hearthLight}
        position={[-3.65, 0.58, 3.65]}
        color="#ff7a2f"
        intensity={0}
        distance={9}
        decay={2}
        visible={false}
        userData={{ lightGroup: "interior" }}
      />
      {ROOMS.map((id) => (
        <group
          key={id}
          ref={(g) => {
            groups.current[id] = g;
          }}
          visible={id === room}
        >
          {built.rooms[id].map((m) => (
            <mesh key={m.key} geometry={m.geometry} material={m.material} castShadow receiveShadow />
          ))}
          {id === "lake-villa" && built.tubMesh && (
            <mesh
              geometry={built.tubMesh.geometry}
              material={built.tubMesh.material}
              position={[2.55, 0.04, -3.72]}
              castShadow
              receiveShadow
            />
          )}
        </group>
      ))}
      {showShadows && tier !== "low" && (
        <>
          <ContactShadows
            key={`room-${settled}-${shadowRes}`}
            frames={1}
            position={[0, 0.055, 0]}
            scale={9.6}
            far={2.4}
            blur={1.85}
            opacity={0.68}
            resolution={shadowRes}
          />
          <ContactShadows
            key="deck"
            frames={1}
            position={[0, 0.02, -7]}
            scale={[10, 4]}
            far={1.5}
            blur={1.75}
            opacity={0.55}
            resolution={256}
          />
        </>
      )}
    </group>
  );
}

useGLTF.preload("/models/int_finishes.glb");
useGLTF.preload("/models/int_garden_cottage.glb");
useGLTF.preload("/models/int_lake_villa.glb");
useGLTF.preload("/models/int_cloud_suite.glb");
useGLTF.preload("/models/prop_tub.glb");
