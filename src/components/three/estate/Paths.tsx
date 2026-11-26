"use client";

import { useMemo } from "react";
import { CylinderGeometry, InstancedMesh, Matrix4, MeshStandardMaterial, Quaternion, Vector3, Euler } from "three";
import { estate } from "@/data/estate";
import { mulberry32 } from "@/lib/noise";
import { terrainHeight } from "@/lib/terrain";

/** Stepping-stone paths between the buildings, one instanced draw call. */
export function Paths() {
  const mesh = useMemo(() => {
    const rand = mulberry32(77);
    const stones: { x: number; z: number; s: number; r: number }[] = [];
    for (const line of estate.paths) {
      for (let i = 0; i < line.length - 1; i++) {
        const [ax, az] = line[i];
        const [bx, bz] = line[i + 1];
        const len = Math.hypot(bx - ax, bz - az);
        const n = Math.max(1, Math.round(len / 1.45));
        const nx = -(bz - az) / len;
        const nz = (bx - ax) / len;
        for (let j = 0; j < n; j++) {
          const t = j / n;
          const off = (j % 2 ? 1 : -1) * 0.32 + (rand() - 0.5) * 0.2;
          stones.push({ x: ax + (bx - ax) * t + nx * off, z: az + (bz - az) * t + nz * off, s: 0.8 + rand() * 0.45, r: rand() * Math.PI });
        }
      }
    }
    const geo = new CylinderGeometry(0.55, 0.62, 0.18, 7);
    const mat = new MeshStandardMaterial({ color: "#bdb6a7", roughness: 0.95, flatShading: true });
    const inst = new InstancedMesh(geo, mat, stones.length);
    const m = new Matrix4();
    const q = new Quaternion();
    stones.forEach((st, i) => {
      q.setFromEuler(new Euler(0, st.r, 0));
      m.compose(new Vector3(st.x, terrainHeight(st.x, st.z) + 0.06, st.z), q, new Vector3(st.s, 1, st.s * 0.8));
      inst.setMatrixAt(i, m);
    });
    inst.computeBoundingSphere();
    return inst;
  }, []);

  return <primitive object={mesh} />;
}
