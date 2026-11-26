"use client";

import { ContactShadows } from "@react-three/drei";
import { useFrame } from "@react-three/fiber";
import { useMemo, useRef, useState } from "react";
import { Color, Group, Material, MeshStandardMaterial, Vector3 } from "three";
import { HERO_VILLA } from "@/data/estate";
import type { RoomId } from "@/data/site";
import { atmo } from "@/lib/atmosphere";
import { experienceStore, useExperience } from "@/store/experience";
import { Kit, type MatKey } from "./kit";
import { PALETTES, buildFinishes, buildRoom } from "./roomLayouts";

const ROOMS: RoomId[] = ["garden-cottage", "lake-villa", "cloud-suite"];
const V = HERO_VILLA;
const ORIGIN: [number, number, number] = [V.x, V.floorY, V.z];
const CENTER = new Vector3(...ORIGIN);

const std = (color: string, roughness = 0.85, extra: Partial<MeshStandardMaterial> = {}) =>
  Object.assign(new MeshStandardMaterial({ color, roughness, metalness: 0, flatShading: true }), extra);

function fixedMaterials(): Partial<Record<MatKey, Material>> {
  return {
    metal: std("#2a2826", 0.5, { metalness: 0.6 }),
    ceramic: std("#f2efe9", 0.25),
    stone: std("#9c968a", 0.95),
    shade: std("#f3e3c4", 0.7, { emissive: new Color("#ffcf8a"), emissiveIntensity: 0.6 }),
    ember: std("#3a1a0c", 0.9, { emissive: new Color("#ff7a2a"), emissiveIntensity: 2 }),
  };
}

const ss = (x: number) => x * x * (3 - 2 * x);

/**
 * The three room interiors inside the hero Lake Villa.
 * - Finishes (floor, wall lining, ceiling, deck furniture) are one shared set whose palette
 *   colours blend toward the selected room.
 * - Each room's furniture is its own merged set; switching rooms squashes the old set into
 *   the floor and lets the new one rise (scale-y about floor level), never a hard swap.
 * - Everything is hidden when the camera is far from the villa.
 */
export function Interiors() {
  const tier = useExperience((s) => s.tier);
  const room = useExperience((s) => s.room);
  const [settled, setSettled] = useState<RoomId>(room);
  const root = useRef<Group>(null);
  const groups = useRef<Record<string, Group | null>>({});
  const weights = useRef<Record<string, number>>(Object.fromEntries(ROOMS.map((r) => [r, r === room ? 1 : 0])));
  const near = useRef(false);
  const [showShadows, setShowShadows] = useState(false);

  const built = useMemo(() => {
    const fixed = fixedMaterials();
    // Palette-driven materials shared by finishes and furniture, blended per frame
    const palette = {
      lining: std(PALETTES["lake-villa"].lining, 0.9),
      ceiling: std(PALETTES["lake-villa"].ceiling, 0.9),
      wood: std(PALETTES["lake-villa"].wood, 0.75),
      linen: std(PALETTES["lake-villa"].linen, 0.95),
      throw: std(PALETTES["lake-villa"].throw, 0.95),
      rug: std(PALETTES["lake-villa"].rug, 1),
      cushion: std(PALETTES["lake-villa"].cushion, 0.95),
    };
    const mats = { ...fixed, ...palette } as Record<MatKey, Material>;
    const toMeshes = (k: Kit) => [...k.build()].map(([key, geometry]) => ({ key, geometry, material: mats[key] }));

    const f = new Kit();
    buildFinishes(f);
    const finishes = toMeshes(f);
    const rooms = Object.fromEntries(
      ROOMS.map((id) => {
        const k = new Kit();
        buildRoom(k, id);
        return [id, toMeshes(k)];
      }),
    ) as Record<RoomId, ReturnType<typeof toMeshes>>;
    const targets = Object.fromEntries(
      ROOMS.map((id) => [id, Object.fromEntries(Object.entries(PALETTES[id]).map(([k, v]) => [k, new Color(v)]))]),
    ) as Record<RoomId, Record<keyof typeof palette, Color>>;
    return { finishes, rooms, palette, targets, shade: fixed.shade as MeshStandardMaterial };
  }, []);

  useFrame(({ camera }, delta) => {
    const dt = Math.min(delta, 0.1);
    // Only render the interior when the camera is near the villa
    const d = camera.position.distanceTo(CENTER);
    const isNear = d < 45;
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
      // Outgoing set leaves faster than the incoming one arrives, so they barely overlap.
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

    // Blend palette colours toward the active room
    for (const key of Object.keys(built.palette) as (keyof typeof built.palette)[]) {
      (built.palette[key] as MeshStandardMaterial).color.lerp(built.targets[room][key], Math.min(1, dt * 2.5));
    }
    built.shade.emissiveIntensity = 0.5 + atmo.glow * 2.2;
    // Fake bounce light: interior finishes glow faintly in their own colour (no GI in the scene),
    // a little warmer once the lamps are on.
    const fill = 0.22 + atmo.glow * 0.18;
    for (const m of Object.values(built.palette) as MeshStandardMaterial[]) {
      m.emissive.copy(m.color);
      m.emissiveIntensity = fill;
    }

    if (!moving && settled !== room) setSettled(room);
  });

  return (
    <group ref={root} position={ORIGIN}>
      {built.finishes.map((m) => (
        <mesh key={m.key} geometry={m.geometry} material={m.material} />
      ))}
      {ROOMS.map((id) => (
        <group
          key={id}
          ref={(g) => {
            groups.current[id] = g;
          }}
          visible={id === room}
        >
          {built.rooms[id].map((m) => (
            <mesh key={m.key} geometry={m.geometry} material={m.material} />
          ))}
        </group>
      ))}
      {showShadows && tier !== "low" && (
        <>
          {/* Re-rendered once whenever a room settles (key), not every frame */}
          <ContactShadows key={`room-${settled}`} frames={1} position={[0, 0.06, 0]} scale={9.6} far={2.6} blur={2.2} opacity={0.55} resolution={256} />
          <ContactShadows key="deck" frames={1} position={[0, 0.02, -7]} scale={[10, 4]} far={1.5} blur={1.8} opacity={0.5} resolution={256} />
        </>
      )}
    </group>
  );
}
