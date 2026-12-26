"use client";

import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import {
  CatmullRomCurve3,
  CylinderGeometry,
  InstancedMesh,
  Matrix4,
  MeshStandardMaterial,
  PointLight,
  TubeGeometry,
  Vector3,
} from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { HERO_VILLA, estate } from "@/data/estate";
import { atmo } from "@/lib/atmosphere";
import { terrainHeight } from "@/lib/terrain";
import { getKinaraMaterials } from "./materials";

type P = [number, number];

/** Festoon strings: [from, to] at ~3.4 m above ground, sagging between timber poles. */
const STRINGS: [P, P][] = [
  [[-20, 66], [-8, 71]],
  [[-8, 71], [3, 69]],
  [[-21, 80], [-12, 78]],
  [[-12, 78], [-3, 81]],
  [[estate.restaurant.x - 7, estate.restaurant.z - 5], [estate.restaurant.x + 7, estate.restaurant.z - 5]],
  [[16, 74], [28, 74]],
];

/** Five subtle warm practical light pools (zero shadows) so dusk/night genuinely bathes wood & stone. */
const PRACTICALS: { pos: [number, number, number]; distance: number; peak: number }[] = [
  { pos: [HERO_VILLA.x, HERO_VILLA.floorY + 2.4, HERO_VILLA.z - 6.8], distance: 20, peak: 14 },
  { pos: [estate.restaurant.x, terrainHeight(estate.restaurant.x, estate.restaurant.z) + 3.2, estate.restaurant.z - 4.5], distance: 24, peak: 22 },
  { pos: [estate.spa.x, terrainHeight(estate.spa.x, estate.spa.z) + 3.0, estate.spa.z - 4.0], distance: 20, peak: 14 },
  { pos: [estate.pool.x, terrainHeight(estate.pool.x, estate.pool.z) + 3.2, estate.pool.z + 2.0], distance: 20, peak: 14 },
  { pos: [estate.jetty.x, estate.jetty.deckY + 2.2, estate.jetty.to + 2], distance: 18, peak: 10 },
];

/** Hanging festoon lanterns on 3D sagging catenary cables, grounded timber poles, and warm practical spill. */
export function Lanterns() {
  const lightRefs = useRef<(PointLight | null)[]>([]);

  const built = useMemo(() => {
    const pts: [number, number, number][] = [];
    const cableParts: TubeGeometry[] = [];
    const poleMap = new Map<string, [number, number, number]>();

    for (const [a, b] of STRINGS) {
      const ya = terrainHeight(a[0], a[1]);
      const yb = terrainHeight(b[0], b[1]);
      const topA = ya + 3.45;
      const topB = yb + 3.45;
      poleMap.set(`${a[0]},${a[1]}`, [a[0], ya, a[1]]);
      poleMap.set(`${b[0]},${b[1]}`, [b[0], yb, b[1]]);

      const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
      const sag = len * 0.065;
      const curvePts: Vector3[] = [];
      for (let i = 0; i <= 10; i++) {
        const t = i / 10;
        curvePts.push(
          new Vector3(
            a[0] + (b[0] - a[0]) * t,
            topA + (topB - topA) * t - sag * 4 * t * (1 - t),
            a[1] + (b[1] - a[1]) * t,
          ),
        );
      }
      const curve = new CatmullRomCurve3(curvePts);
      cableParts.push(new TubeGeometry(curve, 14, 0.022, 5, false));

      const n = Math.max(4, Math.round(len / 1.55));
      for (let i = 1; i < n; i++) {
        const p = curve.getPoint(i / n);
        pts.push([p.x, p.y - 0.17, p.z]);
      }
    }

    const cableGeo = mergeGeometries(cableParts)!;
    cableParts.forEach((g) => g.dispose());
    const cableMat = new MeshStandardMaterial({ color: "#221b14", roughness: 0.9, metalness: 0.1 });

    const poles = [...poleMap.values()];
    const poleGeo = new CylinderGeometry(0.055, 0.085, 3.85, 7).translate(0, 1.62, 0);
    const poleMat = getKinaraMaterials().all.mat_timber_dark;
    const poleMesh = new InstancedMesh(poleGeo, poleMat, poles.length);
    poleMesh.castShadow = true;
    poleMesh.receiveShadow = true;

    const bulbGeo = new CylinderGeometry(0.105, 0.085, 0.21, 10);
    const capGeo = new CylinderGeometry(0.03, 0.135, 0.075, 10);
    const bulbMat = new MeshStandardMaterial({
      color: "#ffe4b0",
      emissive: "#ffb04a",
      emissiveIntensity: 0.25,
      roughness: 0.18,
    });
    const capMat = new MeshStandardMaterial({
      color: "#c8964a",
      roughness: 0.3,
      metalness: 0.85,
    });
    const bulbs = new InstancedMesh(bulbGeo, bulbMat, pts.length);
    const caps = new InstancedMesh(capGeo, capMat, pts.length);
    const m = new Matrix4();
    poles.forEach((p, i) => {
      poleMesh.setMatrixAt(i, m.makeTranslation(p[0], p[1], p[2]));
    });
    pts.forEach((p, i) => {
      bulbs.setMatrixAt(i, m.makeTranslation(p[0], p[1], p[2]));
      caps.setMatrixAt(i, m.makeTranslation(p[0], p[1] + 0.13, p[2]));
    });
    poleMesh.computeBoundingSphere();
    bulbs.computeBoundingSphere();
    caps.computeBoundingSphere();

    return { cableGeo, cableMat, poleGeo, poleMesh, bulbGeo, capGeo, bulbs, caps, bulbMat, capMat };
  }, []);

  useEffect(() => {
    return () => {
      built.cableGeo.dispose();
      built.cableMat.dispose();
      built.poleGeo.dispose();
      built.bulbGeo.dispose();
      built.capGeo.dispose();
      built.bulbMat.dispose();
      built.capMat.dispose();
    };
  }, [built]);

  useFrame(({ camera, clock }) => {
    const t = clock.elapsedTime;
    const glow = atmo.glow;
    const flicker = 1 + Math.sin(t * 2.1) * 0.045;
    built.bulbMat.emissiveIntensity = 0.2 + glow * 3.4 * flicker;

    // Disable distant estate point lights when above foothills so they don't shade the forest.
    const lit = glow > 0.02 && camera.position.y < 115;
    PRACTICALS.forEach((p, i) => {
      const l = lightRefs.current[i];
      if (!l) return;
      l.visible = lit;
      if (lit) {
        l.intensity = p.peak * glow * (0.94 + 0.06 * Math.sin(t * (1.7 + i * 0.6) + i));
      }
    });
  });

  return (
    <>
      <mesh geometry={built.cableGeo} material={built.cableMat} castShadow />
      <primitive object={built.poleMesh} />
      <primitive object={built.bulbs} />
      <primitive object={built.caps} />
      {PRACTICALS.map((p, i) => (
        <pointLight
          key={i}
          ref={(el) => {
            lightRefs.current[i] = el;
          }}
          position={p.pos}
          color="#ffaa56"
          intensity={0}
          distance={p.distance}
          decay={2}
          visible={false}
          userData={{ lightGroup: "lanterns" }}
        />
      ))}
    </>
  );
}
