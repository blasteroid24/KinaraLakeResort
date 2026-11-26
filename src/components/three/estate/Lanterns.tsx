"use client";

import { useFrame } from "@react-three/fiber";
import { useMemo } from "react";
import {
  BufferGeometry,
  Float32BufferAttribute,
  InstancedMesh,
  LineBasicMaterial,
  LineSegments,
  Matrix4,
  MeshStandardMaterial,
  OctahedronGeometry,
} from "three";
import { estate } from "@/data/estate";
import { atmo } from "@/lib/atmosphere";
import { terrainHeight } from "@/lib/terrain";

type P = [number, number];

/** Festoon strings: [from, to] at ~3.4 m above ground, sagging between. */
const STRINGS: [P, P][] = [
  [[-20, 66], [-8, 71]],
  [[-8, 71], [3, 69]],
  [[-21, 80], [-12, 78]],
  [[-12, 78], [-3, 81]],
  [[estate.restaurant.x - 7, estate.restaurant.z - 5], [estate.restaurant.x + 7, estate.restaurant.z - 5]],
  [[16, 74], [28, 74]],
];

/** String lanterns: one instanced mesh + one line batch. Brightness follows the atmosphere's glow. */
export function Lanterns() {
  const { lanterns, lines, material } = useMemo(() => {
    const pts: [number, number, number][] = [];
    const seg: number[] = [];
    for (const [a, b] of STRINGS) {
      const ya = terrainHeight(a[0], a[1]) + 3.4;
      const yb = terrainHeight(b[0], b[1]) + 3.4;
      const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
      const n = Math.max(4, Math.round(len / 1.6));
      const sag = len * 0.06;
      let prev: [number, number, number] | null = null;
      for (let i = 0; i <= n; i++) {
        const t = i / n;
        const p: [number, number, number] = [
          a[0] + (b[0] - a[0]) * t,
          ya + (yb - ya) * t - sag * 4 * t * (1 - t),
          a[1] + (b[1] - a[1]) * t,
        ];
        if (prev) seg.push(...prev, ...p);
        if (i > 0 && i < n) pts.push([p[0], p[1] - 0.22, p[2]]);
        prev = p;
      }
    }
    const material = new MeshStandardMaterial({ color: "#6b5134", emissive: "#ffb04a", emissiveIntensity: 0, flatShading: true });
    const lanterns = new InstancedMesh(new OctahedronGeometry(0.2, 0), material, pts.length);
    const m = new Matrix4();
    pts.forEach((p, i) => lanterns.setMatrixAt(i, m.makeTranslation(p[0], p[1], p[2])));
    lanterns.computeBoundingSphere();
    const lg = new BufferGeometry();
    lg.setAttribute("position", new Float32BufferAttribute(seg, 3));
    const lines = new LineSegments(lg, new LineBasicMaterial({ color: "#2b2219", transparent: true, opacity: 0.7 }));
    return { lanterns, lines, material };
  }, []);

  useFrame(({ clock }) => {
    material.emissiveIntensity = 0.15 + atmo.glow * (3 + Math.sin(clock.elapsedTime * 2.1) * 0.15);
  });

  return (
    <>
      <primitive object={lanterns} />
      <primitive object={lines} />
    </>
  );
}
