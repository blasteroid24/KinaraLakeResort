"use client";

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
import { RisingParticles, SkyDome, hullGeometry, rng, type VState, type Vec3 } from "./parts";

export type VignetteSpec = {
  id: string;
  /** Clear colour behind the scene (the sky dome usually covers it). */
  bg: string;
  fog?: { color: string; near: number; far: number };
  cam: { pos: Vec3; look: Vec3; fov: number };
  /** Optional camera path; otherwise a gentle sway about `cam`. */
  path?: (t: number, pos: Vector3, look: Vector3) => void;
  /** Clock value used as the still frame under reduced motion. */
  still: number;
  Scene: ComponentType<{ v: VState }>;
  /** Particle multiplier hook for low tier is applied by count props. */
};

/* ------------------------------------------------------------------ helpers */

const flick = (t: number, seed: number) =>
  0.82 + 0.18 * Math.sin(t * 13.1 + seed) * Math.sin(t * 7.3 + seed * 2.1);

/** Low-poly seated figure (lotus / rowing). Origin at the seat. */
function Figure({ color = "#2c2a2e", v, breathe = true }: { color?: string; v: VState; breathe?: boolean }) {
  const torso = useRef<Mesh>(null);
  useFrame(() => {
    if (!v.active || !breathe || !torso.current) return;
    const b = 1 + Math.sin(v.t * 1.1) * 0.025;
    torso.current.scale.set(b, 1 + Math.sin(v.t * 1.1) * 0.012, b);
  });
  return (
    <group>
      <mesh position={[0, 0.06, 0]} rotation={[0, 0, Math.PI / 2]}>
        <capsuleGeometry args={[0.085, 0.42, 3, 6]} />
        <meshStandardMaterial color={color} flatShading roughness={0.9} />
      </mesh>
      <mesh ref={torso} position={[0, 0.34, 0]}>
        <cylinderGeometry args={[0.12, 0.17, 0.48, 7]} />
        <meshStandardMaterial color={color} flatShading roughness={0.9} />
      </mesh>
      <mesh position={[0, 0.7, 0]}>
        <icosahedronGeometry args={[0.105, 1]} />
        <meshStandardMaterial color={color} flatShading roughness={0.9} />
      </mesh>
      {[-1, 1].map((s) => (
        <mesh key={s} position={[s * 0.17, 0.3, 0.05]} rotation={[0.35, 0, s * 0.35]}>
          <capsuleGeometry args={[0.04, 0.34, 3, 5]} />
          <meshStandardMaterial color={color} flatShading roughness={0.9} />
        </mesh>
      ))}
    </group>
  );
}

/** Instanced two-tier pines from a list of [x, z, scale]. */
function Pines({ trees, color = "#2f4f36", color2 = "#3c5f42", trunk = "#4a3526" }: { trees: Vec3[]; color?: string; color2?: string; trunk?: string }) {
  const lower = useRef<InstancedMesh>(null);
  const upper = useRef<InstancedMesh>(null);
  const trunks = useRef<InstancedMesh>(null);
  useLayoutEffect(() => {
    const o = new Object3D();
    trees.forEach(([x, z, s], i) => {
      o.rotation.set(0, i * 1.7, 0);
      o.scale.setScalar(s);
      o.position.set(x, 0.25 * s, z);
      o.updateMatrix();
      trunks.current!.setMatrixAt(i, o.matrix);
      o.position.set(x, 0.95 * s, z);
      o.updateMatrix();
      lower.current!.setMatrixAt(i, o.matrix);
      o.position.set(x, 1.55 * s, z);
      o.updateMatrix();
      upper.current!.setMatrixAt(i, o.matrix);
    });
    for (const m of [lower, upper, trunks]) {
      m.current!.instanceMatrix.needsUpdate = true;
      m.current!.computeBoundingSphere();
    }
  }, [trees]);
  return (
    <group>
      <instancedMesh ref={trunks} args={[undefined, undefined, trees.length]}>
        <cylinderGeometry args={[0.06, 0.09, 0.5, 5]} />
        <meshStandardMaterial color={trunk} flatShading />
      </instancedMesh>
      <instancedMesh ref={lower} args={[undefined, undefined, trees.length]}>
        <coneGeometry args={[0.55, 1.2, 7]} />
        <meshStandardMaterial color={color} flatShading roughness={0.95} />
      </instancedMesh>
      <instancedMesh ref={upper} args={[undefined, undefined, trees.length]}>
        <coneGeometry args={[0.38, 0.9, 7]} />
        <meshStandardMaterial color={color2} flatShading roughness={0.95} />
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
  useFrame(() => {
    if (!v.active) return;
    const f = flick(v.t, 1);
    flame.current?.scale.set(1, f * 1.1, 1);
    if (lamp.current) lamp.current.intensity = 2.2 * f;
    if (petals.current) petals.current.rotation.y = v.t * 0.06;
  });
  const slats = Array.from({ length: 15 }, (_, i) => i);
  return (
    <>
      <hemisphereLight args={["#ffe2c0", "#3a2618", 0.7]} />
      <directionalLight position={[-3, 3, 2]} intensity={1.3} color="#ffe8c8" />
      <pointLight ref={lamp} position={[0.95, 0.3, 0.4]} color="#ffa64d" intensity={2.2} distance={4} decay={1.6} />
      {/* stone floor */}
      <mesh rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[10, 10]} />
        <meshStandardMaterial color="#7a6553" roughness={0.95} />
      </mesh>
      {/* window light glowing through cedar slats */}
      <mesh position={[-0.4, 1.35, -1.32]}>
        <planeGeometry args={[2.6, 1.9]} />
        <meshBasicMaterial color="#ffe0b0" />
      </mesh>
      {slats.map((i) => (
        <mesh key={i} position={[-2.8 + i * 0.4, 1.5, -1.2]}>
          <boxGeometry args={[0.3, 3, 0.08]} />
          <meshStandardMaterial color={i % 2 ? "#8a5a3a" : "#7a4e33"} flatShading roughness={0.8} />
        </mesh>
      ))}
      {/* basin */}
      <mesh position={[0, 0.26, 0]}>
        <cylinderGeometry args={[0.62, 0.5, 0.52, 14]} />
        <meshStandardMaterial color="#a89e90" flatShading roughness={0.9} />
      </mesh>
      <mesh position={[0, 0.5, 0]}>
        <cylinderGeometry args={[0.54, 0.54, 0.02, 24]} />
        <meshStandardMaterial color="#35554f" roughness={0.12} metalness={0.25} emissive="#1c3a37" />
      </mesh>
      <group ref={petals} position={[0, 0.52, 0]}>
        {[0, 1, 2, 3, 4, 5].map((i) => (
          <mesh key={i} position={[Math.cos(i * 1.2) * (0.18 + (i % 3) * 0.1), 0, Math.sin(i * 1.2) * (0.18 + (i % 3) * 0.1)]} rotation={[0, i, 0]}>
            <boxGeometry args={[0.06, 0.01, 0.04]} />
            <meshStandardMaterial color={i % 2 ? "#e89a2c" : "#f2b640"} emissive="#7a3a00" />
          </mesh>
        ))}
      </group>
      {/* oil lamp */}
      <mesh position={[0.95, 0.04, 0.4]}>
        <cylinderGeometry args={[0.1, 0.07, 0.08, 8]} />
        <meshStandardMaterial color="#b8873a" metalness={0.6} roughness={0.35} flatShading />
      </mesh>
      <mesh ref={flame} position={[0.95, 0.13, 0.4]}>
        <coneGeometry args={[0.025, 0.09, 6]} />
        <meshBasicMaterial color="#ffc068" />
      </mesh>
      {/* stacked river stones */}
      {[
        [0.22, 0.09],
        [0.17, 0.24],
        [0.11, 0.36],
      ].map(([r, y], i) => (
        <mesh key={i} position={[-1.0, y, 0.3]} scale={[1, 0.45, 0.85]} rotation={[0, i, 0]}>
          <dodecahedronGeometry args={[r, 0]} />
          <meshStandardMaterial color={i === 1 ? "#4f4b46" : "#5f5a53"} flatShading roughness={0.7} />
        </mesh>
      ))}
      {/* folded towel */}
      <mesh position={[0.7, 0.08, -0.55]} rotation={[0, -0.3, 0]}>
        <boxGeometry args={[0.6, 0.16, 0.35]} />
        <meshStandardMaterial color="#efe6d6" roughness={1} />
      </mesh>
      <RisingParticles v={v} count={40} origin={[0, 0.5, 0]} spread={[0.8, 0, 0.8]} height={1.7} speed={0.1} size={0.35} grow={2.2} sway={0.25} color="#fff4e6" opacity={0.22} />
    </>
  );
}

/* ------------------------------------------------------------------- yoga */

const YOGA_CAM: Vec3 = [2.4, 1.0, 3.0];
const YOGA_SUN = new Vector3(-0.35, 0.05, -1).normalize();

function YogaScene({ v }: { v: VState }) {
  const deck = useRef<Group>(null);
  useFrame(() => {
    if (!v.active || !deck.current) return;
    deck.current.position.y = Math.sin(v.t * 0.8) * 0.018;
    deck.current.rotation.z = Math.sin(v.t * 0.6) * 0.008;
    deck.current.rotation.x = Math.sin(v.t * 0.5 + 1) * 0.006;
  });
  // Sun reflection: a streak on the water from below the sun toward the camera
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
      <hemisphereLight args={["#ffd9b0", "#3a5a66", 0.8]} />
      <directionalLight position={[-6, 2, -14]} intensity={2.2} color="#ffc98a" />
      <mesh rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[160, 160]} />
        <meshStandardMaterial color="#6f8f96" roughness={0.4} metalness={0.05} />
      </mesh>
      <Streak v={v} pos={streakCenter} size={[0.55, 34]} rotY={-Math.atan2(dir.x, -dir.z)} color="#ffcf8a" base={0.32} />
      {/* far hills */}
      {[
        [-14, -34, 7, 3.2],
        [-4, -40, 9, 4.2],
        [9, -36, 8, 3.4],
        [20, -42, 10, 4.6],
      ].map(([x, z, r, h], i) => (
        <mesh key={i} position={[x, h / 2 - 0.2, z]} scale={[1, 1, 0.5]}>
          <coneGeometry args={[r, h, 6]} />
          <meshStandardMaterial color="#6f7f92" flatShading roughness={1} />
        </mesh>
      ))}
      <group ref={deck}>
        {[-3, -2, -1, 0, 1, 2, 3].map((i) => (
          <mesh key={i} position={[i * 0.32, 0.1, 0]}>
            <boxGeometry args={[0.29, 0.08, 2.4]} />
            <meshStandardMaterial color={i % 2 ? "#8a6a4a" : "#7e5f42"} flatShading roughness={0.85} />
          </mesh>
        ))}
        <mesh position={[0, 0.15, 0.1]}>
          <boxGeometry args={[0.72, 0.02, 1.7]} />
          <meshStandardMaterial color="#c9634a" roughness={1} />
        </mesh>
        <group position={[0, 0.16, 0.3]} rotation={[0, Math.PI * 0.92, 0]}>
          <Figure v={v} color="#3a3236" />
        </group>
        {/* brass bell + incense */}
        <mesh position={[0.62, 0.2, -0.55]}>
          <cylinderGeometry args={[0.05, 0.07, 0.1, 8]} />
          <meshStandardMaterial color="#c49a4a" metalness={0.7} roughness={0.3} />
        </mesh>
        <RisingParticles v={v} count={18} origin={[0.62, 0.3, -0.55]} spread={[0.02, 0, 0.02]} height={0.9} speed={0.12} size={0.05} grow={1.5} sway={0.08} color="#f4ece2" opacity={0.35} />
      </group>
    </>
  );
}

/* ------------------------------------------------------------------- boat */

function BoatScene({ v }: { v: VState }) {
  const boat = useRef<Group>(null);
  const lamp = useRef<PointLight>(null);
  const rings = useRef<Group>(null);
  const hull = useMemo(() => hullGeometry(2.5, 0.85, 0.3), []);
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
    if (lamp.current) lamp.current.intensity = 2.4 * flick(t, 3);
    rings.current?.children.forEach((c, i) => {
      const k = (t * 0.35 + i / 3) % 1;
      c.scale.setScalar(0.3 + k * 2.4);
      ((c as Mesh).material as MeshBasicMaterial).opacity = (1 - k) * (1 - k) * 0.22;
    });
  });
  return (
    <>
      <SkyDome top="#283058" horizon="#e88a5a" bottom="#1a2838" sun={[0.55, -0.03, -1]} sunColor="#ff9d63" glow={0.9} sunSize={2} />
      <hemisphereLight args={["#c0a8cc", "#33465a", 1.1]} />
      <directionalLight position={[8, 1.5, -12]} intensity={1.1} color="#ff9e70" />
      <mesh rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[160, 160]} />
        <meshStandardMaterial color="#3d5670" roughness={0.35} metalness={0.1} />
      </mesh>
      <Streak v={v} pos={[6, 0.02, -12]} size={[1.4, 26]} rotY={0.45} color="#ff9d63" base={0.35} />
      {/* far shore + pines + lanterns */}
      <mesh position={[0, 0.25, -18]}>
        <boxGeometry args={[60, 0.5, 4]} />
        <meshStandardMaterial color="#1d2a2a" roughness={1} />
      </mesh>
      <Pines trees={shore} color="#18252a" color2="#1e2d31" trunk="#141c1e" />
      {lanterns.map((x, i) => (
        <group key={i}>
          <mesh position={[x, 0.75, -15.6]}>
            <sphereGeometry args={[0.09, 8, 6]} />
            <meshBasicMaterial color="#ffc36e" />
          </mesh>
          <Streak v={v} pos={[x, 0.02, -12.6]} size={[0.16, 6]} color="#ffb45a" base={0.45} />
        </group>
      ))}
      <group ref={boat}>
        <mesh geometry={hull} position={[0, 0.2, 0]}>
          <meshStandardMaterial color="#9a6a44" flatShading roughness={0.8} side={DoubleSide} />
        </mesh>
        {[-0.55, 0.45].map((x) => (
          <mesh key={x} position={[x, 0.12, 0]}>
            <boxGeometry args={[0.16, 0.04, 0.7]} />
            <meshStandardMaterial color="#8a6243" flatShading />
          </mesh>
        ))}
        <group position={[-0.05, 0.08, 0]} rotation={[0, -Math.PI / 2, 0]} scale={0.85}>
          <Figure v={v} color="#2a2430" />
        </group>
        {[-1, 1].map((s) => (
          <mesh key={s} position={[0.1, 0.22, s * 0.65]} rotation={[s * 1.15, 0, 0.25]}>
            <cylinderGeometry args={[0.02, 0.02, 1.4, 5]} />
            <meshStandardMaterial color="#8a6243" />
          </mesh>
        ))}
        {/* bow lantern on a pole */}
        <mesh position={[1.05, 0.55, 0]}>
          <cylinderGeometry args={[0.015, 0.015, 0.7, 4]} />
          <meshStandardMaterial color="#3a2a1e" />
        </mesh>
        <mesh position={[1.05, 0.95, 0]}>
          <boxGeometry args={[0.12, 0.16, 0.12]} />
          <meshBasicMaterial color="#ffc36e" />
        </mesh>
        <pointLight ref={lamp} position={[1.05, 0.95, 0]} color="#ffad5a" intensity={2.4} distance={5} decay={1.5} />
        <Streak v={v} pos={[1.05, -0.17, 0.6]} size={[0.18, 1.6]} color="#ffb45a" base={0.5} />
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
  const ring = useMemo(() => Array.from({ length: 11 }, (_, i) => (i / 11) * Math.PI * 2), []);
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
    if (light.current) light.current.intensity = 5 * flick(t, 0.4);
  });
  return (
    <>
      <SkyDome top="#05080f" horizon="#1a2232" bottom="#090d12" stars={1} />
      <hemisphereLight args={["#34406a", "#0b0f0c", 0.25]} />
      <pointLight ref={light} position={[0, 0.55, 0]} color="#ff8a3a" intensity={5} distance={9} decay={1.4} />
      <mesh rotation={[-Math.PI / 2, 0, 0]}>
        <circleGeometry args={[40, 24]} />
        <meshStandardMaterial color="#26331f" roughness={1} />
      </mesh>
      <Pines trees={trees} color="#121a16" color2="#16201a" trunk="#0e1210" />
      {/* stone ring */}
      {ring.map((a, i) => (
        <mesh key={i} position={[Math.cos(a) * 0.6, 0.06, Math.sin(a) * 0.6]} rotation={[i, i * 2, 0]} scale={[1, 0.7, 1]}>
          <dodecahedronGeometry args={[0.11, 0]} />
          <meshStandardMaterial color="#6a6660" flatShading />
        </mesh>
      ))}
      {/* teepee logs */}
      {[0, 1, 2, 3, 4].map((i) => {
        const a = (i / 5) * Math.PI * 2;
        return (
          <mesh key={i} position={[Math.cos(a) * 0.18, 0.28, Math.sin(a) * 0.18]} rotation={[Math.sin(a) * 0.5, 0, -Math.cos(a) * 0.5]}>
            <cylinderGeometry args={[0.04, 0.05, 0.7, 5]} />
            <meshStandardMaterial color="#3b2618" flatShading emissive="#4a1a05" emissiveIntensity={0.6} />
          </mesh>
        );
      })}
      <mesh position={[0, 0.03, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <circleGeometry args={[0.35, 12]} />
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
            <coneGeometry args={[r, h, 7]} />
            <meshBasicMaterial color={c} transparent opacity={0.85} blending={AdditiveBlending} depthWrite={false} />
          </mesh>
        ))}
      </group>
      <RisingParticles v={v} count={60} origin={[0, 0.35, 0]} spread={[0.35, 0, 0.35]} height={2.6} speed={0.32} size={0.05} grow={0.1} sway={0.45} color="#ffb060" opacity={1} additive />
      {/* log benches */}
      {[0.4, 2.3].map((a, i) => (
        <mesh key={i} position={[Math.cos(a) * 1.7, 0.16, Math.sin(a) * 1.7]} rotation={[0, -a, Math.PI / 2]}>
          <cylinderGeometry args={[0.16, 0.17, 1.4, 7]} />
          <meshStandardMaterial color="#4a3020" flatShading />
        </mesh>
      ))}
      {/* kettle + cups */}
      <mesh position={[0.7, 0.13, 0.45]}>
        <sphereGeometry args={[0.11, 8, 6]} />
        <meshStandardMaterial color="#5a5550" metalness={0.6} roughness={0.4} flatShading />
      </mesh>
      {[0, 1].map((i) => (
        <mesh key={i} position={[1.05 + i * 0.12, 0.05, 0.62 - i * 0.1]}>
          <cylinderGeometry args={[0.035, 0.03, 0.07, 8]} />
          <meshStandardMaterial color="#e8dccb" />
        </mesh>
      ))}
    </>
  );
}

/* ---------------------------------------------------------------- cooking */

function CookingScene({ v }: { v: VState }) {
  const pestle = useRef<Group>(null);
  const flame = useRef<Mesh>(null);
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
      <hemisphereLight args={["#ffd7a8", "#2a1a10", 0.6]} />
      <pointLight position={[0, 1.4, 0.1]} color="#ffbf73" intensity={3} distance={4} decay={1.4} />
      <directionalLight position={[2, 2.5, 2]} intensity={0.9} color="#ffe6c8" />
      {/* back wall with a tiled band */}
      <mesh position={[0, 1, -0.75]}>
        <planeGeometry args={[8, 3]} />
        <meshStandardMaterial color="#5a3d2c" roughness={1} />
      </mesh>
      {Array.from({ length: 16 }, (_, i) => (
        <mesh key={i} position={[-3 + i * 0.4, 0.35, -0.74]}>
          <planeGeometry args={[0.36, 0.36]} />
          <meshStandardMaterial color={i % 2 ? "#2f6b6a" : "#e9dcc4"} roughness={0.5} />
        </mesh>
      ))}
      {/* counter */}
      <mesh position={[0, -0.06, 0]}>
        <boxGeometry args={[6, 0.12, 1.6]} />
        <meshStandardMaterial color="#6e4a30" flatShading roughness={0.8} />
      </mesh>
      {/* stove + kadhai */}
      <mesh position={[-0.6, 0.04, 0]}>
        <cylinderGeometry args={[0.3, 0.32, 0.08, 12]} />
        <meshStandardMaterial color="#1c1a19" metalness={0.5} roughness={0.5} />
      </mesh>
      <mesh ref={flame} position={[-0.6, 0.09, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <torusGeometry args={[0.16, 0.018, 4, 18]} />
        <meshBasicMaterial color="#ff9a3a" />
      </mesh>
      <mesh position={[-0.6, 0.43, 0]}>
        <sphereGeometry args={[0.34, 18, 8, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2]} />
        <meshStandardMaterial color="#2e2a28" metalness={0.65} roughness={0.4} side={DoubleSide} flatShading />
      </mesh>
      <mesh position={[-0.6, 0.36, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <circleGeometry args={[0.3, 18]} />
        <meshStandardMaterial color="#c4631f" roughness={0.6} emissive="#5a2000" />
      </mesh>
      {[-1, 1].map((s) => (
        <mesh key={s} position={[-0.6 + s * 0.36, 0.42, 0]} rotation={[0, s > 0 ? 0 : Math.PI, Math.PI / 2]}>
          <torusGeometry args={[0.05, 0.012, 4, 10, Math.PI]} />
          <meshStandardMaterial color="#2e2a28" metalness={0.6} />
        </mesh>
      ))}
      <RisingParticles v={v} count={30} origin={[-0.6, 0.4, 0]} spread={[0.4, 0, 0.4]} height={1.3} speed={0.16} size={0.22} grow={2} sway={0.2} color="#fff6ea" opacity={0.25} />
      {/* mortar + grinding pestle */}
      <mesh position={[0.55, 0.11, 0.05]}>
        <cylinderGeometry args={[0.17, 0.13, 0.22, 10]} />
        <meshStandardMaterial color="#8d8578" flatShading roughness={0.95} />
      </mesh>
      <group ref={pestle} position={[0.55, 0.18, 0.05]}>
        <mesh position={[0.05, 0.12, 0]} rotation={[0, 0, -0.3]}>
          <cylinderGeometry args={[0.04, 0.03, 0.34, 6]} />
          <meshStandardMaterial color="#9c9486" flatShading />
        </mesh>
      </group>
      {/* spice bowls */}
      {(
        [
          [0.05, 0.42, "#e2a72e"],
          [0.3, 0.55, "#b5321f"],
          [-0.2, 0.55, "#7a5a3a"],
        ] as const
      ).map(([x, z, c], i) => (
        <group key={i} position={[x, 0, z]}>
          <mesh position={[0, 0.06, 0]}>
            <sphereGeometry args={[0.1, 10, 5, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2]} />
            <meshStandardMaterial color="#d8cdbb" side={DoubleSide} roughness={0.6} />
          </mesh>
          <mesh position={[0, 0.07, 0]}>
            <coneGeometry args={[0.08, 0.06, 9]} />
            <meshStandardMaterial color={c} roughness={1} flatShading />
          </mesh>
        </group>
      ))}
      {/* curry leaves */}
      {leaves.map(([x, z, r], i) => (
        <mesh key={i} position={[x + 0.5, 0.01, z]} rotation={[-Math.PI / 2, 0, r]} scale={[1, 0.42, 1]}>
          <circleGeometry args={[0.05, 6]} />
          <meshStandardMaterial color="#3f6a2c" side={DoubleSide} />
        </mesh>
      ))}
      {/* pendant lamp */}
      <mesh position={[0, 1.5, 0.1]}>
        <coneGeometry args={[0.18, 0.16, 10, 1, true]} />
        <meshStandardMaterial color="#c6893f" side={DoubleSide} emissive="#ffb35a" emissiveIntensity={0.6} metalness={0.4} />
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
  const pts = curve.getSpacedPoints(n);
  for (let i = 0; i < n; i++) {
    const a = pts[i];
    const b = pts[i + 1];
    const d = tmpA.subVectors(b, a).normalize();
    const nx = -d.z * (width / 2);
    const nz = d.x * (width / 2);
    const quad = [a.x - nx, a.z - nz, a.x + nx, a.z + nz, b.x - nx, b.z - nz, b.x + nx, b.z + nz];
    const [x0, z0, x1, z1, x2, z2, x3, z3] = quad;
    pos.push(x0, 0.03, z0, x2, 0.03, z2, x1, 0.03, z1, x1, 0.03, z1, x2, 0.03, z2, x3, 0.03, z3);
  }
  const g = new BufferGeometry();
  g.setAttribute("position", new BufferAttribute(new Float32Array(pos), 3));
  g.computeVertexNormals();
  return g;
}

function WalkScene() {
  const path = useMemo(() => ribbon(WALK_CURVE, 0.9), []);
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
      <hemisphereLight args={["#e6f0f5", "#5a6a48", 0.9]} />
      <directionalLight position={[6, 8, -6]} intensity={1.6} color="#fff0d8" />
      <mesh rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[80, 80]} />
        <meshStandardMaterial color="#6f8a5a" roughness={1} />
      </mesh>
      {/* lake to the right of the path */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[24, 0.03, -6]}>
        <planeGeometry args={[40, 80]} />
        <meshStandardMaterial color="#5f8890" roughness={0.2} metalness={0.15} />
      </mesh>
      <mesh geometry={path}>
        <meshStandardMaterial color="#c4ab84" roughness={1} side={DoubleSide} />
      </mesh>
      <Pines trees={trees} />
      {/* old boathouse on stilts */}
      <group position={[5.6, 0, -10]} rotation={[0, -0.25, 0]}>
        {[
          [-0.7, -0.6],
          [0.7, -0.6],
          [-0.7, 0.6],
          [0.7, 0.6],
        ].map(([x, z], i) => (
          <mesh key={i} position={[x, 0.25, z]}>
            <cylinderGeometry args={[0.06, 0.06, 0.6, 5]} />
            <meshStandardMaterial color="#4a3526" />
          </mesh>
        ))}
        <mesh position={[0, 0.95, 0]}>
          <boxGeometry args={[1.7, 0.9, 1.5]} />
          <meshStandardMaterial color="#8a5236" flatShading roughness={0.85} />
        </mesh>
        <mesh position={[0, 1.66, 0]} rotation={[0, Math.PI / 4, 0]} scale={[1.35, 1, 1.2]}>
          <coneGeometry args={[1.05, 0.55, 4]} />
          <meshStandardMaterial color="#3f4448" flatShading roughness={0.9} />
        </mesh>
        <mesh position={[-1.3, 0.55, 0]}>
          <boxGeometry args={[1.2, 0.06, 0.5]} />
          <meshStandardMaterial color="#7a5b3e" flatShading />
        </mesh>
      </group>
    </>
  );
}

/* ------------------------------------------------------------------ specs */

export const VIGNETTES: VignetteSpec[] = [
  { id: "spa", bg: "#2b211b", cam: { pos: [0.1, 1.45, 3.1], look: [0, 0.55, 0], fov: 40 }, still: 6, Scene: SpaScene },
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
    // A slow stroll back and forth along the path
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
