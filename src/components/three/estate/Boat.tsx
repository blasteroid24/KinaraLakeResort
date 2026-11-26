"use client";

import { useFrame } from "@react-three/fiber";
import { useMemo, useRef } from "react";
import { Group, MeshStandardMaterial } from "three";
import { estate } from "@/data/estate";
import { atmo } from "@/lib/atmosphere";
import { addRipple } from "../world/Lake";
import { Kit } from "./kit";

/** A small wooden rowing boat drifting on a slow loop, leaving ring ripples in the lake shader. */
export function Boat() {
  const group = useRef<Group>(null);
  const lastRipple = useRef(0);

  const { parts, lantern } = useMemo(() => {
    const k = new Kit();
    k.box("timber", [1.5, 0.45, 3.6], [0, 0.22, 0]);
    k.box("timber", [1.0, 0.45, 0.9], [0, 0.22, -2.2]);
    k.box("timber", [0.5, 0.45, 0.5], [0, 0.22, -2.85]);
    k.box("timberDark", [1.3, 0.08, 0.35], [0, 0.42, -0.8]);
    k.box("timberDark", [1.3, 0.08, 0.35], [0, 0.42, 0.9]);
    k.box("timberDark", [0.08, 0.08, 2.6], [-0.55, 0.5, 0.5], [0, 0, -0.5]);
    k.post("timberDark", 0, 1.55, 0.4, 1.4, 0.06);
    k.box("lantern", [0.18, 0.24, 0.18], [0, 1.5, 1.55]);
    const g = k.build();
    const mats = {
      timber: new MeshStandardMaterial({ color: "#7c5a3c", roughness: 0.8, flatShading: true }),
      timberDark: new MeshStandardMaterial({ color: "#3f2f22", roughness: 0.8, flatShading: true }),
      lantern: new MeshStandardMaterial({ color: "#5a4630", emissive: "#ffa63d", emissiveIntensity: 0 }),
    };
    return {
      parts: [...g].map(([key, geometry]) => ({ key, geometry, material: mats[key as keyof typeof mats] })),
      lantern: mats.lantern,
    };
  }, []);

  useFrame(({ clock }) => {
    const g = group.current;
    if (!g) return;
    const { cx, cz, rx, rz, period } = estate.boat;
    const t = clock.elapsedTime;
    const a = (t / period) * Math.PI * 2;
    const x = cx + Math.cos(a) * rx;
    const z = cz + Math.sin(a) * rz;
    // Heading along the tangent of the ellipse
    const tx = -Math.sin(a) * rx;
    const tz = Math.cos(a) * rz;
    g.position.set(x, -0.08 + Math.sin(t * 1.3) * 0.05, z);
    g.rotation.set(Math.sin(t * 0.9) * 0.03, Math.atan2(-tx, -tz), Math.sin(t * 1.1) * 0.04);
    lantern.emissiveIntensity = 0.2 + atmo.glow * 3;
    if (t - lastRipple.current > 1.5) {
      lastRipple.current = t;
      addRipple(x - Math.sin(g.rotation.y) * -1.6, z - Math.cos(g.rotation.y) * -1.6, t, 0.9);
    }
  });

  return (
    <group ref={group}>
      {parts.map((p) => (
        <mesh key={p.key} geometry={p.geometry} material={p.material} />
      ))}
    </group>
  );
}
