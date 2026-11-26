"use client";

import { useFrame } from "@react-three/fiber";
import { useMemo } from "react";
import {
  BufferAttribute,
  BufferGeometry,
  Color,
  ConeGeometry,
  CylinderGeometry,
  IcosahedronGeometry,
  InstancedMesh,
  Matrix4,
  MeshStandardMaterial,
  Quaternion,
  Vector3,
} from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { atmo } from "@/lib/atmosphere";
import { fbm, mulberry32 } from "@/lib/noise";
import { TIER } from "@/lib/quality";
import { footprints } from "@/data/estate";
import { estateMask, lakeDistance, terrainHeight, terrainSlope } from "@/lib/terrain";

const FOOTPRINTS = footprints();
const nearBuilding = (x: number, z: number) =>
  FOOTPRINTS.some((f) => (x - f.x) ** 2 + (z - f.z) ** 2 < (f.r + 2) ** 2);
import { useExperience } from "@/store/experience";

/** Tag every vertex of a part as foliage (1) or trunk (0) so the season can tint only leaves. */
function tag(g: BufferGeometry, foliage: number) {
  const n = g.attributes.position.count;
  g.setAttribute("aLeaf", new BufferAttribute(new Float32Array(n).fill(foliage), 1));
  return g.index ? g.toNonIndexed() : g;
}

function pineGeometry() {
  const trunk = new CylinderGeometry(0.12, 0.18, 1, 5).translate(0, 0.5, 0);
  const low = new ConeGeometry(1, 1.9, 7).translate(0, 1.6, 0);
  const high = new ConeGeometry(0.72, 1.5, 7).translate(0, 2.55, 0);
  return mergeGeometries([tag(trunk, 0), tag(low, 1), tag(high, 1)])!;
}

function broadleafGeometry() {
  const trunk = new CylinderGeometry(0.14, 0.2, 1.3, 5).translate(0, 0.65, 0);
  const crown = new IcosahedronGeometry(1.1, 0).scale(1, 0.85, 1).translate(0, 1.9, 0);
  const side = new IcosahedronGeometry(0.7, 0).translate(0.55, 1.55, 0.2);
  return mergeGeometries([tag(trunk, 0), tag(crown, 1), tag(side, 1)])!;
}

interface Spot {
  x: number;
  y: number;
  z: number;
  s: number;
  r: number;
}

/** Rejection-sample tree positions on the hills, clumped by noise, clear of water and the estate core. */
function scatter(count: number, seed: number, kind: "pine" | "broad"): Spot[] {
  const rand = mulberry32(seed);
  const out: Spot[] = [];
  let guard = 0;
  while (out.length < count && guard++ < count * 60) {
    const x = (rand() * 2 - 1) * 430;
    const z = -330 + rand() * 640;
    const e = lakeDistance(x, z);
    if (e < 1.07) continue;
    const h = terrainHeight(x, z);
    if (h < 1.6 || h > 125) continue;
    if (terrainSlope(x, z) > 1.05) continue;
    // Estate grounds: sparse garden trees, never inside a building footprint
    if (estateMask(x, z) > 0.45 && (rand() > 0.4 || nearBuilding(x, z))) continue;
    const clump = fbm(x * 0.012 + (kind === "pine" ? 0 : 40), z * 0.012, 3);
    if (clump < -0.05) continue;
    // Pines prefer altitude, broadleaf the lower slopes
    const alt = Math.min(1, h / 70);
    if (kind === "pine" ? rand() > 0.25 + alt : rand() > 1.1 - alt) continue;
    out.push({ x, y: h - 0.2, z, s: 1.5 + rand() * 1.4, r: rand() * Math.PI * 2 });
  }
  return out;
}

function makeMaterial(leafUniform: { value: Color }, time: { value: number }, wind: { value: number }) {
  const m = new MeshStandardMaterial({ vertexColors: false, flatShading: true, roughness: 0.92 });
  m.onBeforeCompile = (shader) => {
    shader.uniforms.uLeaf = leafUniform;
    shader.uniforms.uTime = time;
    shader.uniforms.uWind = wind;
    shader.vertexShader = shader.vertexShader
      .replace(
        "#include <common>",
        "#include <common>\nattribute float aLeaf;\nvarying float vLeaf;\nvarying float vShade;\nuniform float uTime;\nuniform float uWind;",
      )
      .replace(
        "#include <begin_vertex>",
        `#include <begin_vertex>
vLeaf = aLeaf;
vShade = 0.82 + 0.3 * fract(sin(dot(instanceMatrix[3].xz, vec2(12.9898, 78.233))) * 43758.5453);
float ph = uTime * 1.05 + instanceMatrix[3].x * 0.13 + instanceMatrix[3].z * 0.09;
float bend = max(position.y - 0.6, 0.0);
transformed.x += sin(ph) * 0.035 * bend * bend * uWind;
transformed.z += cos(ph * 0.8) * 0.025 * bend * bend * uWind;`,
      );
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", "#include <common>\nuniform vec3 uLeaf;\nvarying float vLeaf;\nvarying float vShade;")
      .replace(
        "#include <color_fragment>",
        "#include <color_fragment>\ndiffuseColor.rgb = mix(vec3(0.33, 0.24, 0.17), uLeaf * vShade, vLeaf);",
      );
  };
  return m;
}

const mtx = new Matrix4();
const q = new Quaternion();
const up = new Vector3(0, 1, 0);
const pos = new Vector3();
const scl = new Vector3();

export function Forest() {
  const tier = useExperience((s) => s.tier);
  const total = TIER[tier].trees;

  const { pines, broads, uniforms } = useMemo(() => {
    const uniforms = {
      pine: { value: new Color("#2f5a3a") },
      broad: { value: new Color("#6f9a4c") },
      time: { value: 0 },
      wind: { value: 1 },
    };
    const build = (kind: "pine" | "broad", n: number, leaf: { value: Color }) => {
      const spots = scatter(n, kind === "pine" ? 101 : 202, kind);
      const mesh = new InstancedMesh(
        kind === "pine" ? pineGeometry() : broadleafGeometry(),
        makeMaterial(leaf, uniforms.time, uniforms.wind),
        spots.length,
      );
      spots.forEach((p, i) => {
        q.setFromAxisAngle(up, p.r);
        mtx.compose(pos.set(p.x, p.y, p.z), q, scl.setScalar(p.s));
        mesh.setMatrixAt(i, mtx);
      });
      mesh.instanceMatrix.needsUpdate = true;
      mesh.computeBoundingSphere();
      return mesh;
    };
    return {
      pines: build("pine", Math.round(total * 0.62), uniforms.pine),
      broads: build("broad", Math.round(total * 0.38), uniforms.broad),
      uniforms,
    };
  }, [total]);

  useFrame(({ clock }) => {
    uniforms.time.value = clock.elapsedTime;
    uniforms.pine.value.copy(atmo.pine);
    uniforms.broad.value.copy(atmo.foliage);
    uniforms.wind.value = 1 + atmo.rain * 1.4;
  });

  return (
    <>
      <primitive object={pines} />
      <primitive object={broads} />
    </>
  );
}
