"use client";

import { useGLTF } from "@react-three/drei";
import { useFrame } from "@react-three/fiber";
import { useLayoutEffect, useMemo, useRef, type ComponentType } from "react";
import {
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  CatmullRomCurve3,
  DoubleSide,
  Group,
  InstancedMesh,
  Mesh,
  MeshBasicMaterial,
  Object3D,
  PointLight,
  Vector3,
} from "three";
import { getKinaraMaterials } from "../estate/materials";
import { RisingParticles, SkyDome, rng, type VState, type Vec3 } from "./parts";

export type VignetteSpec = {
  id: string;
  bg: string;
  fog?: { color: string; near: number; far: number };
  cam: { pos: Vec3; look: Vec3; fov: number };
  path?: (t: number, pos: Vector3, look: Vector3) => void;
  still: number;
  Scene: ComponentType<{ v: VState }>;
};

/* ------------------------------------------------------------------ helpers */

const flick = (t: number, seed: number) =>
  0.82 + 0.18 * Math.sin(t * 13.1 + seed) * Math.sin(t * 7.3 + seed * 2.1);

/** Smooth sculpted seated figure (lotus / rowing). Origin at the seat. */
function Figure({ color = "#2c2a2e", v, breathe = true }: { color?: string; v: VState; breathe?: boolean }) {
  const torso = useRef<Mesh>(null);
  useFrame(() => {
    if (!v.active || !breathe || !torso.current) return;
    const b = 1 + Math.sin(v.t * 1.1) * 0.025;
    torso.current.scale.set(b, 1 + Math.sin(v.t * 1.1) * 0.012, b);
  });
  return (
    <group>
      {/* Crossed legs */}
      {[-1, 1].map((s) => (
        <mesh key={`leg-${s}`} position={[s * 0.14, 0.075, 0.06]} rotation={[0.12, s * -0.42, Math.PI / 2]}>
          <capsuleGeometry args={[0.075, 0.28, 6, 12]} />
          <meshStandardMaterial color={color} roughness={0.82} />
        </mesh>
      ))}
      {/* Sculpted torso */}
      <mesh ref={torso} position={[0, 0.34, 0]}>
        <cylinderGeometry args={[0.125, 0.165, 0.46, 14]} />
        <meshStandardMaterial color={color} roughness={0.82} />
      </mesh>
      {/* Shoulders */}
      <mesh position={[0, 0.54, 0]} scale={[1.25, 0.65, 0.72]}>
        <sphereGeometry args={[0.135, 14, 10]} />
        <meshStandardMaterial color={color} roughness={0.82} />
      </mesh>
      {/* Neck + Head + Bun */}
      <mesh position={[0, 0.61, 0]}>
        <cylinderGeometry args={[0.045, 0.052, 0.1, 10]} />
        <meshStandardMaterial color={color} roughness={0.8} />
      </mesh>
      <mesh position={[0, 0.72, 0]}>
        <sphereGeometry args={[0.098, 16, 12]} />
        <meshStandardMaterial color={color} roughness={0.78} />
      </mesh>
      <mesh position={[0, 0.77, -0.085]}>
        <sphereGeometry args={[0.042, 10, 8]} />
        <meshStandardMaterial color={color} roughness={0.82} />
      </mesh>
      {/* Arms */}
      {[-1, 1].map((s) => (
        <mesh key={`arm-${s}`} position={[s * 0.175, 0.33, 0.05]} rotation={[0.38, 0, s * 0.28]}>
          <capsuleGeometry args={[0.038, 0.34, 6, 10]} />
          <meshStandardMaterial color={color} roughness={0.82} />
        </mesh>
      ))}
    </group>
  );
}

/** Instanced multi-tier pines with fuller silhouette. */
function Pines({ trees, color = "#2f4f36", color2 = "#3c5f42", trunk = "#4a3526" }: { trees: Vec3[]; color?: string; color2?: string; trunk?: string }) {
  const lower = useRef<InstancedMesh>(null);
  const mid = useRef<InstancedMesh>(null);
  const upper = useRef<InstancedMesh>(null);
  const trunks = useRef<InstancedMesh>(null);
  useLayoutEffect(() => {
    const o = new Object3D();
    trees.forEach(([x, z, s], i) => {
      o.rotation.set(0, i * 1.7, 0);
      o.scale.setScalar(s);
      o.position.set(x, 0.28 * s, z);
      o.updateMatrix();
      trunks.current!.setMatrixAt(i, o.matrix);
      o.position.set(x, 0.85 * s, z);
      o.updateMatrix();
      lower.current!.setMatrixAt(i, o.matrix);
      o.position.set(x, 1.38 * s, z);
      o.updateMatrix();
      mid.current!.setMatrixAt(i, o.matrix);
      o.position.set(x, 1.85 * s, z);
      o.updateMatrix();
      upper.current!.setMatrixAt(i, o.matrix);
    });
    for (const m of [lower, mid, upper, trunks]) {
      m.current!.instanceMatrix.needsUpdate = true;
      m.current!.computeBoundingSphere();
    }
  }, [trees]);
  return (
    <group>
      <instancedMesh ref={trunks} args={[undefined, undefined, trees.length]}>
        <cylinderGeometry args={[0.055, 0.09, 0.6, 8]} />
        <meshStandardMaterial color={trunk} roughness={0.95} />
      </instancedMesh>
      <instancedMesh ref={lower} args={[undefined, undefined, trees.length]}>
        <coneGeometry args={[0.62, 1.15, 9]} />
        <meshStandardMaterial color={color} roughness={0.92} />
      </instancedMesh>
      <instancedMesh ref={mid} args={[undefined, undefined, trees.length]}>
        <coneGeometry args={[0.48, 0.95, 9]} />
        <meshStandardMaterial color={color2} roughness={0.92} />
      </instancedMesh>
      <instancedMesh ref={upper} args={[undefined, undefined, trees.length]}>
        <coneGeometry args={[0.32, 0.78, 9]} />
        <meshStandardMaterial color={color2} roughness={0.92} />
      </instancedMesh>
    </group>
  );
}

/** A soft additive glow streak lying on water (lamp / sun reflection). */
function Streak({ pos, size, color, rotY = 0, v, base = 0.45 }: { pos: Vec3; size: [number, number]; color: string; rotY?: number; v: VState; base?: number }) {
  const mat = useMemo(
    () => new MeshBasicMaterial({ color, transparent: true, opacity: base, blending: AdditiveBlending, depthWrite: false, fog: false }),
    [color, base],
  );
  const seed = pos[0] * 3.1 + pos[2];
  useFrame(() => {
    if (v.active) mat.opacity = base * (0.75 + 0.25 * Math.sin(v.t * 2.3 + seed));
  });
  return (
    <mesh position={pos} rotation={[-Math.PI / 2, 0, rotY]} material={mat}>
      <planeGeometry args={size} />
    </mesh>
  );
}

/* -------------------------------------------------------------------- spa */

function SpaScene({ v }: { v: VState }) {
  const flame = useRef<Mesh>(null);
  const lamp = useRef<PointLight>(null);
  const petals = useRef<Group>(null);
  const basinGltf = useGLTF("/models/prop_basin.glb");
  const lib = useMemo(() => getKinaraMaterials(), []);

  const basin = useMemo(() => {
    let found: Mesh | null = null;
    basinGltf.scene.traverse((o) => {
      if (!found && (o as Mesh).isMesh) found = o as Mesh;
    });
    const m = found as unknown as Mesh;
    return { geometry: m.geometry, material: Array.isArray(m.material) ? m.material[0] : m.material };
  }, [basinGltf.scene]);

  useFrame(() => {
    if (!v.active) return;
    const f = flick(v.t, 1);
    flame.current?.scale.set(1, f * 1.1, 1);
    if (lamp.current) lamp.current.intensity = 2.6 * f;
    if (petals.current) petals.current.rotation.y = v.t * 0.06;
  });

  const slats = Array.from({ length: 15 }, (_, i) => i);
  return (
    <>
      <hemisphereLight args={["#ffe2c0", "#3a2618", 0.85]} />
      <directionalLight position={[-3, 3, 2]} intensity={1.5} color="#ffe8c8" />
      <pointLight ref={lamp} position={[0.98, 0.35, 0.42]} color="#ffa64d" intensity={2.6} distance={4.5} decay={1.6} />
      {/* Dressed stone floor */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} material={lib.all.mat_stone}>
        <planeGeometry args={[10, 10]} />
      </mesh>
      {/* Window light glowing through cedar slats */}
      <mesh position={[-0.4, 1.35, -1.32]}>
        <planeGeometry args={[2.6, 1.9]} />
        <meshBasicMaterial color="#ffe0b0" />
      </mesh>
      {slats.map((i) => (
        <mesh key={i} position={[-2.8 + i * 0.4, 1.5, -1.2]} material={i % 2 ? lib.all.mat_timber : lib.all.mat_timber_dark}>
          <boxGeometry args={[0.3, 3, 0.08]} />
        </mesh>
      ))}
      {/* Higgsfield-sculpted carved basalt stone basin */}
      <mesh geometry={basin.geometry} material={basin.material} position={[0, 0, 0]} />
      {/* Still warm reflective water surface inside basin */}
      <mesh position={[0, 0.36, 0]}>
        <cylinderGeometry args={[0.48, 0.48, 0.02, 28]} />
        <meshStandardMaterial color="#2a4c47" roughness={0.08} metalness={0.3} emissive="#16302d" />
      </mesh>
      <group ref={petals} position={[0, 0.38, 0]}>
        {[0, 1, 2, 3, 4, 5, 6, 7].map((i) => (
          <mesh
            key={i}
            position={[Math.cos(i * 0.9) * (0.14 + (i % 3) * 0.09), 0, Math.sin(i * 0.9) * (0.14 + (i % 3) * 0.09)]}
            rotation={[0, i * 0.7, 0]}
            scale={[1.4, 0.3, 0.9]}
          >
            <sphereGeometry args={[0.028, 8, 6]} />
            <meshStandardMaterial color={i % 2 ? "#e89a2c" : "#f2b640"} emissive="#7a3a00" emissiveIntensity={0.4} />
          </mesh>
        ))}
      </group>
      {/* Brushed brass diya oil lamp */}
      <mesh position={[0.98, 0.04, 0.42]} material={lib.all.mat_brass}>
        <cylinderGeometry args={[0.11, 0.065, 0.08, 16]} />
      </mesh>
      <mesh position={[0.98, 0.078, 0.42]}>
        <cylinderGeometry args={[0.085, 0.085, 0.015, 16]} />
        <meshStandardMaterial color="#d48c28" roughness={0.12} metalness={0.2} />
      </mesh>
      <mesh ref={flame} position={[0.98, 0.14, 0.42]}>
        <coneGeometry args={[0.025, 0.1, 10]} />
        <meshBasicMaterial color="#ffc870" />
      </mesh>
      {/* Smooth stacked river stones */}
      {[
        [0.21, 0.075],
        [0.16, 0.19],
        [0.105, 0.28],
      ].map(([r, y], i) => (
        <mesh key={i} position={[-1.02, y, 0.34]} scale={[1.05, 0.42, 0.88]} rotation={[0, i * 0.8, 0]}>
          <sphereGeometry args={[r, 16, 12]} />
          <meshStandardMaterial color={i === 1 ? "#484440" : "#5a554e"} roughness={0.55} />
        </mesh>
      ))}
      {/* Rolled cream linen towels */}
      {[0, 0.14].map((x, i) => (
        <mesh key={i} position={[0.78 + x, 0.065, -0.58]} rotation={[Math.PI / 2, 0, -0.25]}>
          <cylinderGeometry args={[0.065, 0.065, 0.44, 16]} />
          <meshStandardMaterial color="#efe6d6" roughness={0.96} />
        </mesh>
      ))}
      <mesh position={[0.85, 0.17, -0.58]} rotation={[Math.PI / 2, 0, -0.25]}>
        <cylinderGeometry args={[0.065, 0.065, 0.44, 16]} />
        <meshStandardMaterial color="#e8decb" roughness={0.96} />
      </mesh>
      <RisingParticles v={v} count={40} origin={[0, 0.4, 0]} spread={[0.75, 0, 0.75]} height={1.7} speed={0.1} size={0.34} grow={2.2} sway={0.25} color="#fff4e6" opacity={0.24} />
    </>
  );
}

/* ------------------------------------------------------------------- yoga */

const YOGA_CAM: Vec3 = [2.4, 1.0, 3.0];
const YOGA_SUN = new Vector3(-0.35, 0.05, -1).normalize();

function YogaScene({ v }: { v: VState }) {
  const deck = useRef<Group>(null);
  const lib = useMemo(() => getKinaraMaterials(), []);
  useFrame(() => {
    if (!v.active || !deck.current) return;
    deck.current.position.y = Math.sin(v.t * 0.8) * 0.018;
    deck.current.rotation.z = Math.sin(v.t * 0.6) * 0.008;
    deck.current.rotation.x = Math.sin(v.t * 0.5 + 1) * 0.006;
  });
  const dir = new Vector3(YOGA_SUN.x, 0, YOGA_SUN.z).normalize();
  const streakCenter: Vec3 = [YOGA_CAM[0] + dir.x * 20, 0.02, YOGA_CAM[2] + dir.z * 20];
  return (
    <>
      <SkyDome
        top="#7d9cc2"
        horizon="#f7c48e"
        bottom="#3a5a66"
        sun={[YOGA_SUN.x, YOGA_SUN.y, YOGA_SUN.z]}
        sunColor="#ffd28f"
        glow={0.9}
        sunSize={0.9993}
        v={v}
        sunPath={(t, out) => out.set(-0.35, 0.03 + 0.04 * (0.5 - 0.5 * Math.cos(t * 0.12)), -1)}
      />
      <hemisphereLight args={["#ffd9b0", "#3a5a66", 0.9]} />
      <directionalLight position={[-6, 2, -14]} intensity={2.3} color="#ffc98a" />
      <mesh rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[160, 160]} />
        <meshStandardMaterial color="#688890" roughness={0.32} metalness={0.08} />
      </mesh>
      <Streak v={v} pos={streakCenter} size={[0.55, 34]} rotY={-Math.atan2(dir.x, -dir.z)} color="#ffcf8a" base={0.34} />
      {/* Layered far hills */}
      {[
        [-14, -34, 7.5, 3.2],
        [-4, -40, 9.5, 4.4],
        [9, -36, 8.5, 3.5],
        [20, -42, 11, 4.8],
      ].map(([x, z, r, h], i) => (
        <mesh key={i} position={[x, h / 2 - 0.2, z]} scale={[1.1, 1, 0.5]}>
          <coneGeometry args={[r, h, 14]} />
          <meshStandardMaterial color="#6f7f92" roughness={1} />
        </mesh>
      ))}
      <group ref={deck}>
        {/* Textured cedar plank floating deck */}
        {[-3, -2, -1, 0, 1, 2, 3].map((i) => (
          <mesh key={i} position={[i * 0.32, 0.1, 0]} material={lib.all.mat_timber}>
            <boxGeometry args={[0.295, 0.08, 2.45]} />
          </mesh>
        ))}
        <mesh position={[0, 0.15, 0.1]}>
          <boxGeometry args={[0.72, 0.022, 1.72]} />
          <meshStandardMaterial color="#b85a43" roughness={0.96} />
        </mesh>
        <group position={[0, 0.16, 0.3]} rotation={[0, Math.PI * 0.92, 0]}>
          <Figure v={v} color="#342d31" />
        </group>
        {/* Brushed brass singing bowl + incense */}
        <mesh position={[0.62, 0.18, -0.55]} material={lib.all.mat_brass}>
          <cylinderGeometry args={[0.075, 0.048, 0.09, 18]} />
        </mesh>
        <RisingParticles v={v} count={18} origin={[0.62, 0.26, -0.55]} spread={[0.02, 0, 0.02]} height={0.95} speed={0.12} size={0.05} grow={1.5} sway={0.08} color="#f4ece2" opacity={0.35} />
      </group>
    </>
  );
}

/* ------------------------------------------------------------------- boat */

function BoatScene({ v }: { v: VState }) {
  const boat = useRef<Group>(null);
  const lamp = useRef<PointLight>(null);
  const rings = useRef<Group>(null);
  const boatGltf = useGLTF("/models/prop_boat.glb");
  const lib = useMemo(() => getKinaraMaterials(), []);

  const hull = useMemo(() => {
    let found: Mesh | null = null;
    boatGltf.scene.traverse((o) => {
      if (!found && (o as Mesh).isMesh) found = o as Mesh;
    });
    const m = found as unknown as Mesh;
    return { geometry: m.geometry, material: Array.isArray(m.material) ? m.material[0] : m.material };
  }, [boatGltf.scene]);

  const shore = useMemo(() => {
    const r = rng(7);
    return Array.from({ length: 14 }, (_, i): Vec3 => [-14 + i * 2.2 + r() * 0.8, -16 - r() * 3, 1.2 + r() * 1.4]);
  }, []);
  const lanterns = [-9, -5.5, -2, 1.8, 5, 8.5];
  useFrame(() => {
    if (!v.active) return;
    const t = v.t;
    if (boat.current) {
      boat.current.position.set(Math.sin(t * 0.09) * 0.5, Math.sin(t * 1.2) * 0.025, Math.cos(t * 0.07) * 0.3);
      boat.current.rotation.set(Math.sin(t * 0.8) * 0.015, -0.5 + Math.sin(t * 0.08) * 0.12, Math.sin(t * 0.9) * 0.035);
    }
    if (lamp.current) lamp.current.intensity = 2.6 * flick(t, 3);
    rings.current?.children.forEach((c, i) => {
      const k = (t * 0.35 + i / 3) % 1;
      c.scale.setScalar(0.3 + k * 2.4);
      ((c as Mesh).material as MeshBasicMaterial).opacity = (1 - k) * (1 - k) * 0.22;
    });
  });
  return (
    <>
      <SkyDome top="#283058" horizon="#e88a5a" bottom="#1a2838" sun={[0.55, -0.03, -1]} sunColor="#ff9d63" glow={0.9} sunSize={2} />
      <hemisphereLight args={["#c0a8cc", "#33465a", 1.2]} />
      <directionalLight position={[8, 1.5, -12]} intensity={1.2} color="#ff9e70" />
      <mesh rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[160, 160]} />
        <meshStandardMaterial color="#3d5670" roughness={0.28} metalness={0.14} />
      </mesh>
      <Streak v={v} pos={[6, 0.02, -12]} size={[1.4, 26]} rotY={0.45} color="#ff9d63" base={0.35} />
      <mesh position={[0, 0.25, -18]}>
        <boxGeometry args={[60, 0.5, 4]} />
        <meshStandardMaterial color="#1d2a2a" roughness={1} />
      </mesh>
      <Pines trees={shore} color="#18252a" color2="#1e2d31" trunk="#141c1e" />
      {lanterns.map((x, i) => (
        <group key={i}>
          <mesh position={[x, 0.75, -15.6]}>
            <sphereGeometry args={[0.09, 10, 8]} />
            <meshBasicMaterial color="#ffc36e" />
          </mesh>
          <Streak v={v} pos={[x, 0.02, -12.6]} size={[0.16, 6]} color="#ffb45a" base={0.45} />
        </group>
      ))}
      <group ref={boat}>
        {/* Higgsfield-sculpted wooden rowing boat (rotated so bow faces +x in vignette) */}
        <mesh geometry={hull.geometry} material={hull.material} position={[0, -0.08, 0]} rotation={[0, -Math.PI / 2, 0]} scale={0.72} />
        <group position={[-0.08, 0.24, 0]} rotation={[0, -Math.PI / 2, 0]} scale={0.82}>
          <Figure v={v} color="#2a2430" />
        </group>
        {/* Twin wooden oars */}
        {[-1, 1].map((s) => (
          <mesh key={s} position={[0.08, 0.34, s * 0.65]} rotation={[s * 1.15, 0, 0.22]} material={lib.all.mat_timber}>
            <cylinderGeometry args={[0.02, 0.022, 1.55, 8]} />
          </mesh>
        ))}
        {/* Brass bow lantern */}
        <mesh position={[1.36, 0.62, 0]} material={lib.all.mat_brass}>
          <cylinderGeometry args={[0.016, 0.02, 0.75, 8]} />
        </mesh>
        <mesh position={[1.36, 1.02, 0]}>
          <cylinderGeometry args={[0.05, 0.05, 0.14, 10]} />
          <meshBasicMaterial color="#ffc36e" />
        </mesh>
        <mesh position={[1.36, 1.11, 0]} material={lib.all.mat_brass}>
          <cylinderGeometry args={[0.015, 0.09, 0.05, 8]} />
        </mesh>
        <pointLight ref={lamp} position={[1.36, 1.02, 0]} color="#ffad5a" intensity={2.6} distance={5.5} decay={1.5} />
        <Streak v={v} pos={[1.36, -0.1, 0.6]} size={[0.18, 1.6]} color="#ffb45a" base={0.5} />
      </group>
      <group ref={rings} position={[0.1, 0.025, 0]}>
        {[0, 1, 2].map((i) => (
          <mesh key={i} rotation={[-Math.PI / 2, 0, 0]}>
            <ringGeometry args={[0.97, 1, 48]} />
            <meshBasicMaterial color="#ffd7a8" transparent depthWrite={false} opacity={0} />
          </mesh>
        ))}
      </group>
    </>
  );
}

/* ---------------------------------------------------------------- bonfire */

function BonfireScene({ v }: { v: VState }) {
  const flames = useRef<Group>(null);
  const light = useRef<PointLight>(null);
  const lib = useMemo(() => getKinaraMaterials(), []);
  const ring = useMemo(() => Array.from({ length: 12 }, (_, i) => (i / 12) * Math.PI * 2), []);
  const trees = useMemo(() => {
    const r = rng(19);
    return Array.from({ length: 22 }, (): Vec3 => {
      const a = r() * Math.PI * 2;
      const d = 6 + r() * 8;
      return [Math.cos(a) * d, Math.sin(a) * d - 2, 1.2 + r() * 1.2];
    });
  }, []);
  useFrame(() => {
    if (!v.active) return;
    const t = v.t;
    flames.current?.children.forEach((c, i) => {
      const f = flick(t * (1 + i * 0.15), i * 2.3);
      c.scale.set(1 + (1 - f) * 0.3, f * (1.1 + Math.sin(t * 9 + i) * 0.08), 1 + (1 - f) * 0.3);
      c.rotation.y = t * (0.6 + i * 0.3);
    });
    if (light.current) light.current.intensity = 5.4 * flick(t, 0.4);
  });
  return (
    <>
      <SkyDome top="#05080f" horizon="#1a2232" bottom="#090d12" stars={1} />
      <hemisphereLight args={["#34406a", "#0b0f0c", 0.28]} />
      <pointLight ref={light} position={[0, 0.58, 0]} color="#ff8a3a" intensity={5.4} distance={9.5} decay={1.4} />
      <mesh rotation={[-Math.PI / 2, 0, 0]}>
        <circleGeometry args={[40, 32]} />
        <meshStandardMaterial color="#25321f" roughness={1} />
      </mesh>
      <Pines trees={trees} color="#121a16" color2="#16201a" trunk="#0e1210" />
      {/* Dressed stone ring */}
      {ring.map((a, i) => (
        <mesh
          key={i}
          position={[Math.cos(a) * 0.62, 0.06, Math.sin(a) * 0.62]}
          rotation={[i * 0.2, i * 1.5, 0]}
          scale={[1.15, 0.62, 0.92]}
          material={lib.all.mat_stone}
        >
          <dodecahedronGeometry args={[0.115, 1]} />
        </mesh>
      ))}
      {/* Teepee charred logs */}
      {[0, 1, 2, 3, 4].map((i) => {
        const a = (i / 5) * Math.PI * 2;
        return (
          <mesh
            key={i}
            position={[Math.cos(a) * 0.18, 0.28, Math.sin(a) * 0.18]}
            rotation={[Math.sin(a) * 0.5, 0, -Math.cos(a) * 0.5]}
            material={lib.all.mat_timber_dark}
          >
            <cylinderGeometry args={[0.04, 0.055, 0.72, 9]} />
          </mesh>
        );
      })}
      <mesh position={[0, 0.03, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <circleGeometry args={[0.36, 16]} />
        <meshBasicMaterial color="#ff6a1a" />
      </mesh>
      <group ref={flames} position={[0, 0.08, 0]}>
        {(
          [
            [0.22, 0.75, "#ff6a1a", 0],
            [0.15, 0.6, "#ff9a2e", 0.05],
            [0.08, 0.42, "#ffd36a", 0.1],
          ] as const
        ).map(([r, h, c, y], i) => (
          <mesh key={i} position={[0, h / 2 + y, 0]}>
            <coneGeometry args={[r, h, 10]} />
            <meshBasicMaterial color={c} transparent opacity={0.85} blending={AdditiveBlending} depthWrite={false} />
          </mesh>
        ))}
      </group>
      <RisingParticles v={v} count={60} origin={[0, 0.35, 0]} spread={[0.35, 0, 0.35]} height={2.6} speed={0.32} size={0.05} grow={0.1} sway={0.45} color="#ffb060" opacity={1} additive />
      {/* Textured timber log benches */}
      {[0.4, 2.3].map((a, i) => (
        <mesh key={i} position={[Math.cos(a) * 1.7, 0.16, Math.sin(a) * 1.7]} rotation={[0, -a, Math.PI / 2]} material={lib.all.mat_timber_dark}>
          <cylinderGeometry args={[0.16, 0.17, 1.45, 14]} />
        </mesh>
      ))}
      {/* Brass kettle + ceramic cups */}
      <mesh position={[0.7, 0.12, 0.45]} material={lib.all.mat_brass}>
        <sphereGeometry args={[0.115, 16, 12]} />
      </mesh>
      <mesh position={[0.7, 0.22, 0.45]} material={lib.all.mat_brass}>
        <cylinderGeometry args={[0.04, 0.055, 0.03, 12]} />
      </mesh>
      {[0, 1].map((i) => (
        <mesh key={i} position={[1.05 + i * 0.12, 0.05, 0.62 - i * 0.1]} material={lib.all.mat_int_ceramic}>
          <cylinderGeometry args={[0.038, 0.03, 0.075, 14]} />
        </mesh>
      ))}
    </>
  );
}

/* ---------------------------------------------------------------- cooking */

function CookingScene({ v }: { v: VState }) {
  const pestle = useRef<Group>(null);
  const flame = useRef<Mesh>(null);
  const lib = useMemo(() => getKinaraMaterials(), []);
  useFrame(() => {
    if (!v.active) return;
    if (pestle.current) pestle.current.rotation.y = v.t * 1.6;
    flame.current?.scale.setScalar(flick(v.t, 5));
  });
  const leaves = useMemo(() => {
    const r = rng(3);
    return Array.from({ length: 7 }, (): Vec3 => [0.05 + r() * 0.45, 0.33 + r() * 0.2, r() * Math.PI]);
  }, []);
  return (
    <>
      <hemisphereLight args={["#ffd7a8", "#2a1a10", 0.72]} />
      <pointLight position={[0, 1.4, 0.1]} color="#ffbf73" intensity={3.2} distance={4.5} decay={1.4} />
      <directionalLight position={[2, 2.5, 2]} intensity={1.0} color="#ffe6c8" />
      {/* Plaster back wall + ceramic backsplash tiles */}
      <mesh position={[0, 1, -0.75]} material={lib.all.mat_plaster}>
        <planeGeometry args={[8, 3]} />
      </mesh>
      {Array.from({ length: 16 }, (_, i) => (
        <mesh key={i} position={[-3 + i * 0.4, 0.35, -0.735]}>
          <planeGeometry args={[0.37, 0.37]} />
          <meshStandardMaterial color={i % 2 ? "#2f6b6a" : "#e9dcc4"} roughness={0.28} metalness={0.05} />
        </mesh>
      ))}
      {/* Oiled oak butcher-block counter */}
      <mesh position={[0, -0.06, 0]} material={lib.all.mat_oak_floor}>
        <boxGeometry args={[6, 0.12, 1.6]} />
      </mesh>
      {/* Stove + hammered kadhai */}
      <mesh position={[-0.6, 0.04, 0]} material={lib.all.mat_steel_black}>
        <cylinderGeometry args={[0.3, 0.32, 0.08, 20]} />
      </mesh>
      <mesh ref={flame} position={[-0.6, 0.09, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <torusGeometry args={[0.16, 0.018, 8, 24]} />
        <meshBasicMaterial color="#ff9a3a" />
      </mesh>
      <mesh position={[-0.6, 0.43, 0]}>
        <sphereGeometry args={[0.34, 24, 14, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2]} />
        <meshStandardMaterial color="#2a2624" metalness={0.72} roughness={0.34} side={DoubleSide} />
      </mesh>
      <mesh position={[-0.6, 0.36, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <circleGeometry args={[0.3, 24]} />
        <meshStandardMaterial color="#c4631f" roughness={0.45} emissive="#5a2000" emissiveIntensity={0.4} />
      </mesh>
      {[-1, 1].map((s) => (
        <mesh key={s} position={[-0.6 + s * 0.36, 0.42, 0]} rotation={[0, s > 0 ? 0 : Math.PI, Math.PI / 2]} material={lib.all.mat_brass}>
          <torusGeometry args={[0.052, 0.012, 8, 16, Math.PI]} />
        </mesh>
      ))}
      <RisingParticles v={v} count={30} origin={[-0.6, 0.4, 0]} spread={[0.4, 0, 0.4]} height={1.3} speed={0.16} size={0.22} grow={2} sway={0.2} color="#fff6ea" opacity={0.25} />
      {/* Carved stone mortar + pestle */}
      <mesh position={[0.55, 0.11, 0.05]} material={lib.all.mat_stone}>
        <cylinderGeometry args={[0.17, 0.125, 0.22, 18]} />
      </mesh>
      <group ref={pestle} position={[0.55, 0.18, 0.05]}>
        <mesh position={[0.05, 0.12, 0]} rotation={[0, 0, -0.3]} material={lib.all.mat_stone}>
          <cylinderGeometry args={[0.042, 0.028, 0.34, 12]} />
        </mesh>
      </group>
      {/* Glazed ceramic spice bowls */}
      {(
        [
          [0.05, 0.42, "#e2a72e"],
          [0.3, 0.55, "#b5321f"],
          [-0.2, 0.55, "#7a5a3a"],
        ] as const
      ).map(([x, z, c], i) => (
        <group key={i} position={[x, 0, z]}>
          <mesh position={[0, 0.06, 0]} material={lib.all.mat_int_ceramic}>
            <sphereGeometry args={[0.1, 18, 10, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2]} />
          </mesh>
          <mesh position={[0, 0.068, 0]}>
            <coneGeometry args={[0.08, 0.06, 16]} />
            <meshStandardMaterial color={c} roughness={0.95} />
          </mesh>
        </group>
      ))}
      {/* Curry leaves */}
      {leaves.map(([x, z, r], i) => (
        <mesh key={i} position={[x + 0.5, 0.01, z]} rotation={[-Math.PI / 2, 0, r]} scale={[1.1, 0.42, 1]}>
          <circleGeometry args={[0.05, 10]} />
          <meshStandardMaterial color="#3f6a2c" side={DoubleSide} roughness={0.7} />
        </mesh>
      ))}
      {/* Spun brass pendant lamp */}
      <mesh position={[0, 1.5, 0.1]} material={lib.all.mat_brass}>
        <coneGeometry args={[0.18, 0.15, 20, 1, true]} />
      </mesh>
      <mesh position={[0, 1.44, 0.1]} material={lib.intShade}>
        <sphereGeometry args={[0.055, 12, 8]} />
      </mesh>
    </>
  );
}

/* ------------------------------------------------------------------- walk */

const WALK_CURVE = new CatmullRomCurve3(
  [
    [-0.8, 0, 9],
    [0.2, 0, 4],
    [-0.4, 0, -1],
    [0.6, 0, -6],
    [0.1, 0, -11],
    [1.0, 0, -17],
    [0.4, 0, -24],
  ].map(([x, y, z]) => new Vector3(x, y, z)),
);
const tmpA = new Vector3();

function ribbon(curve: CatmullRomCurve3, width: number, n = 90) {
  const pos: number[] = [];
  const uv: number[] = [];
  const pts = curve.getSpacedPoints(n);
  for (let i = 0; i < n; i++) {
    const a = pts[i];
    const b = pts[i + 1];
    const d = tmpA.subVectors(b, a).normalize();
    const nx = -d.z * (width / 2);
    const nz = d.x * (width / 2);
    const x0 = a.x - nx, z0 = a.z - nz, x1 = a.x + nx, z1 = a.z + nz;
    const x2 = b.x - nx, z2 = b.z - nz, x3 = b.x + nx, z3 = b.z + nz;
    pos.push(x0, 0.03, z0, x2, 0.03, z2, x1, 0.03, z1, x1, 0.03, z1, x2, 0.03, z2, x3, 0.03, z3);
    const v0 = i * 0.25, v1 = (i + 1) * 0.25;
    uv.push(0, v0, 0, v1, 1, v0, 1, v0, 0, v1, 1, v1);
  }
  const g = new BufferGeometry();
  g.setAttribute("position", new BufferAttribute(new Float32Array(pos), 3));
  g.setAttribute("uv", new BufferAttribute(new Float32Array(uv), 2));
  g.computeVertexNormals();
  return g;
}

function WalkScene() {
  const path = useMemo(() => ribbon(WALK_CURVE, 0.95), []);
  const lib = useMemo(() => getKinaraMaterials(), []);
  const trees = useMemo(() => {
    const r = rng(42);
    const out: Vec3[] = [];
    const near = WALK_CURVE.getSpacedPoints(60);
    while (out.length < 70) {
      const x = -9 + r() * 11.5;
      const z = 10 - r() * 40;
      if (near.some((p) => Math.hypot(p.x - x, p.z - z) < 1.1)) continue;
      out.push([x, z, 0.8 + r() * 0.9]);
    }
    return out;
  }, []);
  return (
    <>
      <SkyDome top="#9cbdd6" horizon="#e8eeeb" bottom="#a5b8ae" sun={[0.6, 0.45, -1]} sunColor="#fff1d6" glow={0.5} sunSize={2} />
      <hemisphereLight args={["#e6f0f5", "#5a6a48", 1.0]} />
      <directionalLight position={[6, 8, -6]} intensity={1.7} color="#fff0d8" />
      <mesh rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[80, 80]} />
        <meshStandardMaterial color="#678254" roughness={1} />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[24, 0.03, -6]}>
        <planeGeometry args={[40, 80]} />
        <meshStandardMaterial color="#58828a" roughness={0.16} metalness={0.18} />
      </mesh>
      <mesh geometry={path} material={lib.all.mat_stone} />
      <Pines trees={trees} />
      {/* Upgraded cedar boathouse on stilts */}
      <group position={[5.6, 0, -10]} rotation={[0, -0.25, 0]}>
        {[
          [-0.75, -0.65],
          [0.75, -0.65],
          [-0.75, 0.65],
          [0.75, 0.65],
        ].map(([x, z], i) => (
          <mesh key={i} position={[x, 0.28, z]} material={lib.all.mat_timber_dark}>
            <cylinderGeometry args={[0.065, 0.07, 0.68, 8]} />
          </mesh>
        ))}
        <mesh position={[0, 1.0, 0]} material={lib.all.mat_timber}>
          <boxGeometry args={[1.8, 0.95, 1.6]} />
        </mesh>
        {/* Pitched slate roof slabs with overhang */}
        {[-1, 1].map((side) => (
          <mesh key={side} position={[0, 1.66, side * 0.56]} rotation={[side * 0.42, 0, 0]} material={lib.all.mat_roof_slate}>
            <boxGeometry args={[2.3, 0.1, 1.25]} />
          </mesh>
        ))}
        {/* Planked launch dock */}
        <mesh position={[-1.4, 0.58, 0]} material={lib.all.mat_timber}>
          <boxGeometry args={[1.35, 0.08, 0.72]} />
        </mesh>
      </group>
    </>
  );
}

/* ------------------------------------------------------------------ specs */

export const VIGNETTES: VignetteSpec[] = [
  { id: "spa", bg: "#2b211b", cam: { pos: [0.1, 1.45, 3.1], look: [0, 0.5, 0], fov: 40 }, still: 6, Scene: SpaScene },
  {
    id: "yoga",
    bg: "#f2c08a",
    fog: { color: "#e9bd92", near: 14, far: 70 },
    cam: { pos: YOGA_CAM, look: [0, 0.55, -0.3], fov: 36 },
    still: 14,
    Scene: YogaScene,
  },
  {
    id: "boat",
    bg: "#3a3550",
    fog: { color: "#4a4360", near: 10, far: 48 },
    cam: { pos: [3.4, 1.5, 3.6], look: [0, 0.35, -0.6], fov: 38 },
    still: 4,
    Scene: BoatScene,
  },
  {
    id: "bonfire",
    bg: "#06090f",
    fog: { color: "#0a0e15", near: 5, far: 18 },
    cam: { pos: [2.5, 1.35, 2.9], look: [0, 0.45, 0], fov: 40 },
    still: 3,
    Scene: BonfireScene,
  },
  { id: "cooking", bg: "#2b1f18", cam: { pos: [0.15, 1.2, 1.85], look: [0, 0.15, 0.05], fov: 42 }, still: 2, Scene: CookingScene },
  {
    id: "walk",
    bg: "#e2e9e6",
    fog: { color: "#dde6e3", near: 5, far: 34 },
    cam: { pos: [0, 1.6, 6], look: [0.4, 1.1, 0], fov: 46 },
    still: 0,
    path: (t, pos, look) => {
      const u = 0.24 + 0.14 * Math.sin(t * 0.05);
      WALK_CURVE.getPointAt(u, pos);
      WALK_CURVE.getPointAt(Math.min(1, u + 0.12), look);
      pos.y = 1.55 + Math.sin(t * 1.8) * 0.015;
      look.y = 1.05;
      look.x += 0.9;
    },
    Scene: WalkScene,
  },
];

useGLTF.preload("/models/prop_basin.glb");
