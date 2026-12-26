"use client";

import { useEffect, useMemo } from "react";
import {
  Color,
  Euler,
  IcosahedronGeometry,
  InstancedMesh,
  LinearSRGBColorSpace,
  Matrix4,
  MeshStandardMaterial,
  Quaternion,
  RepeatWrapping,
  SRGBColorSpace,
  TextureLoader,
  Vector3,
} from "three";
import { estate, footprints } from "@/data/estate";
import { fbm, mulberry32 } from "@/lib/noise";
import { TIER } from "@/lib/quality";
import { lakeDistance, terrainHeight, terrainSlope } from "@/lib/terrain";
import { useExperience } from "@/store/experience";

const FOOTPRINTS = footprints();
const nearBuilding = (x: number, z: number, pad = 1.4) =>
  FOOTPRINTS.some((f) => (x - f.x) ** 2 + (z - f.z) ** 2 < (f.r + pad) ** 2);

function inJettyCorridor(x: number, z: number) {
  return (
    Math.abs(x - estate.jetty.x) < estate.jetty.width * 0.5 + 3.2 &&
    z > estate.jetty.to - 3 &&
    z < estate.jetty.from + 3
  );
}

/** Sculpted craggy boulder geometry with flattened base so rocks seat firmly on slopes. */
function makeBoulderGeometry(): IcosahedronGeometry {
  const g = new IcosahedronGeometry(1, 2);
  const pos = g.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i);
    let y = pos.getY(i);
    let z = pos.getZ(i);
    const n1 = fbm(x * 1.35 + 2.1, y * 1.35 + z * 1.15, 3);
    const n2 = fbm(z * 2.2 - 3.4, x * 2.2 + y * 1.7, 2);
    const disp = 1 + n1 * 0.28 + n2 * 0.1;
    // Slight planar stratification along Y for natural slate/granite fractures
    x *= disp * 1.18;
    z *= disp * 1.05;
    y *= disp * 0.72;
    if (y < -0.2) y = -0.2 + (y + 0.2) * 0.45;
    pos.setXYZ(i, x, y, z);
  }
  g.computeVertexNormals();
  return g;
}

interface RockSpot {
  x: number;
  y: number;
  z: number;
  sx: number;
  sy: number;
  sz: number;
  rx: number;
  ry: number;
  rz: number;
}

function scatterRocks(count: number, seed: number): RockSpot[] {
  const rand = mulberry32(seed);
  const out: RockSpot[] = [];
  let guard = 0;

  while (out.length < count && guard++ < count * 45) {
    const mode = rand();
    let x = 0;
    let z = 0;
    let sx = 1;
    let sy = 1;
    let sz = 1;

    if (mode < 0.42) {
      // Shoreline boulders half-embedded along the lake perimeter
      const a = rand() * Math.PI * 2;
      const r = 92 * (0.985 + rand() * 0.09);
      x = Math.cos(a) * r;
      z = Math.sin(a) * r * (62 / 92);
      const e = lakeDistance(x, z);
      if (e < 0.96 || e > 1.1) continue;
      if (Math.abs(x) < 16 && z > 42 && z < 72) continue;
      if (inJettyCorridor(x, z)) continue;
      sx = 0.85 + rand() * 2.1;
      sy = sx * (0.45 + rand() * 0.35);
      sz = sx * (0.75 + rand() * 0.5);
    } else if (mode < 0.86) {
      // Steep hillside outcrops & ridge scree
      x = (rand() * 2 - 1) * 340;
      z = -280 + rand() * 520;
      const e = lakeDistance(x, z);
      if (e < 1.12) continue;
      const h = terrainHeight(x, z);
      if (h < 3.5 || h > 140) continue;
      if (terrainSlope(x, z) < 0.38) continue;
      if (nearBuilding(x, z, 2.2)) continue;
      sx = 1.4 + rand() * 3.8;
      sy = sx * (0.55 + rand() * 0.45);
      sz = sx * (0.7 + rand() * 0.55);
    } else {
      // Small grounded garden boulders near cottages/paths
      x = -76 + rand() * 150;
      z = 52 + rand() * 52;
      if (nearBuilding(x, z, 0.2) || inJettyCorridor(x, z)) continue;
      sx = 0.45 + rand() * 0.78;
      sy = sx * (0.42 + rand() * 0.3);
      sz = sx * (0.75 + rand() * 0.45);
    }

    const h = terrainHeight(x, z);
    out.push({
      x,
      y: h - sy * 0.24,
      z,
      sx,
      sy,
      sz,
      rx: (rand() - 0.5) * 0.35,
      ry: rand() * Math.PI * 2,
      rz: (rand() - 0.5) * 0.35,
    });
  }
  return out;
}

const mtx = new Matrix4();
const q = new Quaternion();
const eu = new Euler();
const pos = new Vector3();
const scl = new Vector3();

export function Rocks() {
  const tier = useExperience((s) => s.tier);
  const count = TIER[tier].rocks;

  const assets = useMemo(() => {
    const loader = new TextureLoader();
    const map = loader.load("/textures/rock/albedo.webp");
    const normalMap = loader.load("/textures/rock/normal.webp");
    const roughnessMap = loader.load("/textures/rock/rough.webp");
    [map, normalMap, roughnessMap].forEach((t, i) => {
      t.wrapS = RepeatWrapping;
      t.wrapT = RepeatWrapping;
      t.repeat.set(1.6, 1.6);
      t.colorSpace = i === 0 ? SRGBColorSpace : LinearSRGBColorSpace;
      t.anisotropy = 4;
    });

    const geometry = makeBoulderGeometry();
    const material = new MeshStandardMaterial({
      color: new Color("#c7c4bc"),
      map,
      normalMap,
      roughnessMap,
      roughness: 0.94,
      metalness: 0.0,
      envMapIntensity: 0.45,
    });
    material.normalScale.set(1.15, 1.15);

    return { geometry, material, textures: [map, normalMap, roughnessMap] };
  }, []);

  const mesh = useMemo(() => {
    const spots = scatterRocks(count, 811);
    const inst = new InstancedMesh(assets.geometry, assets.material, spots.length);
    spots.forEach((p, i) => {
      eu.set(p.rx, p.ry, p.rz, "YXZ");
      q.setFromEuler(eu);
      mtx.compose(pos.set(p.x, p.y, p.z), q, scl.set(p.sx, p.sy, p.sz));
      inst.setMatrixAt(i, mtx);
    });
    inst.instanceMatrix.needsUpdate = true;
    inst.castShadow = true;
    inst.receiveShadow = true;
    inst.computeBoundingSphere();
    return inst;
  }, [assets, count]);

  useEffect(() => {
    return () => {
      assets.geometry.dispose();
      assets.material.dispose();
      assets.textures.forEach((t) => t.dispose());
    };
  }, [assets]);

  return <primitive object={mesh} />;
}
