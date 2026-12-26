"use client";

import { useGLTF } from "@react-three/drei";
import { useFrame } from "@react-three/fiber";
import { useMemo, useRef } from "react";
import { Group, Mesh } from "three";
import { estate } from "@/data/estate";
import { addRipple, boatWake } from "../world/Lake";
import { getKinaraMaterials } from "./materials";

/**
 * Higgsfield-sculpted lapstrake wooden rowing boat with paired wooden oars and a
 * brass bow lantern, drifting along the lake ellipse and leaving ripples in the shader.
 */
export function Boat() {
  const group = useRef<Group>(null);
  const lastRipple = useRef(0);
  const gltf = useGLTF("/models/prop_boat.glb");

  const { hull, lib } = useMemo(() => {
    let found: Mesh | null = null;
    gltf.scene.traverse((o) => {
      if (!found && (o as Mesh).isMesh) found = o as Mesh;
    });
    const m = found as unknown as Mesh;
    return {
      hull: {
        geometry: m.geometry,
        material: Array.isArray(m.material) ? m.material[0] : m.material,
      },
      lib: getKinaraMaterials(),
    };
  }, [gltf.scene]);

  useFrame(({ clock }) => {
    const g = group.current;
    if (!g) return;
    const { cx, cz, rx, rz, period } = estate.boat;
    const t = clock.elapsedTime;
    const a = (t / period) * Math.PI * 2;
    const x = cx + Math.cos(a) * rx;
    const z = cz + Math.sin(a) * rz;
    const tx = -Math.sin(a) * rx;
    const tz = Math.cos(a) * rz;
    g.position.set(x, -0.14 + Math.sin(t * 1.3) * 0.045, z);
    g.rotation.set(Math.sin(t * 0.9) * 0.025, Math.atan2(-tx, -tz), Math.sin(t * 1.1) * 0.032);
    // Feed continuous position & tangent heading into the water Kelvin wake shader
    const tLen = Math.hypot(tx, tz) || 1;
    boatWake.pos.set(x, z);
    boatWake.dir.set(tx / tLen, tz / tLen);
    boatWake.speed = Math.min(1, (tLen * (Math.PI * 2)) / period / 1.4);
    if (t - lastRipple.current > 1.5) {
      lastRipple.current = t;
      addRipple(x - Math.sin(g.rotation.y) * -2.0, z - Math.cos(g.rotation.y) * -2.0, t, 0.95);
    }
  });

  return (
    <group ref={group}>
      <mesh geometry={hull.geometry} material={hull.material} />
      {/* Paired wooden oars resting along the gunwales */}
      {[-1, 1].map((side) => (
        <group key={side} position={[side * 0.56, 0.56, 0.25]} rotation={[0.06, side * 0.08, 0]}>
          <mesh rotation={[Math.PI / 2, 0, 0]} material={lib.all.mat_timber}>
            <cylinderGeometry args={[0.025, 0.028, 2.35, 8]} />
          </mesh>
          <mesh position={[0, -0.02, 1.15]} scale={[1, 0.25, 2.2]} material={lib.all.mat_timber}>
            <boxGeometry args={[0.13, 0.06, 0.24]} />
          </mesh>
        </group>
      ))}
      {/* Brass bow lantern post + cap + warm glowing glass core */}
      <group position={[0, 0.52, -1.82]}>
        <mesh position={[0, 0.45, 0]} material={lib.all.mat_brass}>
          <cylinderGeometry args={[0.02, 0.028, 0.9, 8]} />
        </mesh>
        <mesh position={[0, 0.98, 0]} material={lib.lanternGlow}>
          <cylinderGeometry args={[0.055, 0.055, 0.16, 10]} />
        </mesh>
        <mesh position={[0, 1.08, 0]} material={lib.all.mat_brass}>
          <cylinderGeometry args={[0.02, 0.11, 0.06, 8]} />
        </mesh>
        <mesh position={[0, 0.89, 0]} material={lib.all.mat_brass}>
          <cylinderGeometry args={[0.095, 0.085, 0.03, 8]} />
        </mesh>
      </group>
    </group>
  );
}

useGLTF.preload("/models/prop_boat.glb");
