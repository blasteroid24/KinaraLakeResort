"use client";

import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useState } from "react";
import {
  BufferAttribute,
  BufferGeometry,
  Color,
  CylinderGeometry,
  DoubleSide,
  Euler,
  InstancedMesh,
  Matrix4,
  MeshDepthMaterial,
  MeshStandardMaterial,
  PlaneGeometry,
  Quaternion,
  RGBADepthPacking,
  Texture,
  Vector3,
} from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { atmo } from "@/lib/atmosphere";
import { footprints } from "@/data/estate";
import { fbm, mulberry32 } from "@/lib/noise";
import { TIER } from "@/lib/quality";
import { estateMask, lakeDistance, terrainHeight, terrainSlope } from "@/lib/terrain";
import { loadTexture } from "@/lib/textures";
import { useExperience } from "@/store/experience";
import { sunDirection } from "./sun";

const FOOTPRINTS = footprints();
const nearBuilding = (x: number, z: number, pad = 2) =>
  FOOTPRINTS.some((f) => (x - f.x) ** 2 + (z - f.z) ** 2 < (f.r + pad) ** 2);

/** Gently arched card with anchor at bottom-center (0, 0, 0) extending along +Y. */
function makeArchedCard(
  w: number,
  h: number,
  droop: number,
  aoBase: number,
  aoTip: number,
): BufferGeometry {
  const g = new PlaneGeometry(w, h, 2, 3);
  g.translate(0, h * 0.5, 0);
  const pos = g.attributes.position;
  const ao = new Float32Array(pos.count);
  const flex = new Float32Array(pos.count);
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const u = Math.abs(x) / Math.max(0.001, w * 0.5);
    const v = y / Math.max(0.001, h);
    // Natural convex camber across width + drooping arch along length
    const z = -droop * v * v + u * u * w * 0.08;
    pos.setZ(i, z);
    ao[i] = aoBase + (aoTip - aoBase) * v;
    flex[i] = v;
  }
  g.setAttribute("aAO", new BufferAttribute(ao, 1));
  g.setAttribute("aFlex", new BufferAttribute(flex, 1));
  g.computeVertexNormals();
  return g.index ? g.toNonIndexed() : g;
}

function normalizePart(g: BufferGeometry): BufferGeometry {
  const out = g.index ? g.toNonIndexed() : g;
  if (!out.attributes.normal) out.computeVertexNormals();
  return out;
}

/** Himalayan Deodar pine: tall knotted-bark trunk + tiered whorls of drooping needle boughs. */
function buildPineGeos() {
  const trunk = new CylinderGeometry(0.055, 0.24, 4.15, 7, 4).translate(0, 2.05, 0);
  const tp = trunk.attributes.position;
  for (let i = 0; i < tp.count; i++) {
    const y = tp.getY(i);
    if (y > 0.3) {
      tp.setX(i, tp.getX(i) + Math.sin(y * 1.1) * 0.035);
      tp.setZ(i, tp.getZ(i) + Math.cos(y * 0.85) * 0.03);
    }
  }
  trunk.computeVertexNormals();

  const boughs: BufferGeometry[] = [];
  const rand = mulberry32(31);
  const tiers = [
    { y: 1.05, count: 6, w: 1.18, len: 1.72, tilt: 1.32, ao0: 0.52, ao1: 0.86 },
    { y: 1.62, count: 6, w: 1.08, len: 1.54, tilt: 1.24, ao0: 0.58, ao1: 0.92 },
    { y: 2.18, count: 6, w: 0.96, len: 1.32, tilt: 1.14, ao0: 0.64, ao1: 0.98 },
    { y: 2.74, count: 5, w: 0.82, len: 1.10, tilt: 1.02, ao0: 0.72, ao1: 1.04 },
    { y: 3.24, count: 5, w: 0.68, len: 0.86, tilt: 0.84, ao0: 0.80, ao1: 1.08 },
    { y: 3.66, count: 4, w: 0.52, len: 0.66, tilt: 0.60, ao0: 0.86, ao1: 1.12 },
  ];

  const m = new Matrix4();
  const q = new Quaternion();
  const eu = new Euler();
  const p = new Vector3();
  const s = new Vector3(1, 1, 1);

  tiers.forEach((tier, ti) => {
    const phase = ti * 0.57;
    for (let i = 0; i < tier.count; i++) {
      const yaw = (i / tier.count) * Math.PI * 2 + phase + (rand() - 0.5) * 0.25;
      const g = makeArchedCard(
        tier.w * (0.9 + rand() * 0.2),
        tier.len * (0.92 + rand() * 0.16),
        0.28 + rand() * 0.14,
        tier.ao0,
        tier.ao1,
      );
      eu.set(tier.tilt + (rand() - 0.5) * 0.14, yaw, (rand() - 0.5) * 0.16, "YXZ");
      q.setFromEuler(eu);
      p.set(Math.sin(yaw) * 0.08, tier.y + (rand() - 0.5) * 0.12, Math.cos(yaw) * 0.08);
      m.compose(p, q, s);
      g.applyMatrix4(m);
      boughs.push(g);
    }
  });

  // Top spire leader cards crossed at 90° so altitude views have clean pointed tips
  for (let i = 0; i < 2; i++) {
    const top = makeArchedCard(0.56, 0.78, 0.03, 0.88, 1.14);
    top.rotateY(i * (Math.PI * 0.5) + 0.3);
    top.translate(0, 3.85, 0);
    boughs.push(top);
  }

  return {
    bark: normalizePart(trunk),
    foliage: mergeGeometries(boughs)!,
  };
}

/** Broadleaf mountain oak/birch: forked knotted-bark trunk + airy multi-angle leaf clusters. */
function buildBroadleafGeos() {
  const rand = mulberry32(83);
  const barkParts: BufferGeometry[] = [];
  const main = new CylinderGeometry(0.11, 0.24, 1.85, 7, 3).translate(0, 0.9, 0);
  const mp = main.attributes.position;
  for (let i = 0; i < mp.count; i++) {
    const y = mp.getY(i);
    mp.setX(i, mp.getX(i) + Math.sin(y * 1.4) * 0.05);
  }
  main.computeVertexNormals();
  barkParts.push(normalizePart(main));

  const limbs = [
    { rx: 0.56, ry: 0.4, len: 1.28, y: 1.38 },
    { rx: 0.62, ry: 2.45, len: 1.22, y: 1.48 },
    { rx: 0.48, ry: 4.35, len: 1.15, y: 1.42 },
  ];
  const m = new Matrix4();
  const q = new Quaternion();
  const eu = new Euler();
  const p = new Vector3();
  const s = new Vector3(1, 1, 1);

  const tips: Vector3[] = [new Vector3(0, 2.55, 0)];
  limbs.forEach((l) => {
    const limb = new CylinderGeometry(0.055, 0.1, l.len, 6, 1).translate(0, l.len * 0.5, 0);
    eu.set(l.rx, l.ry, 0, "YXZ");
    q.setFromEuler(eu);
    p.set(0, l.y, 0);
    m.compose(p, q, s);
    limb.applyMatrix4(m);
    barkParts.push(normalizePart(limb));
    tips.push(new Vector3(0, l.len * 0.85, 0).applyQuaternion(q).add(p));
  });

  const cards: BufferGeometry[] = [];
  // Distribute crossed curved leaf cluster cards around each branch tip & central dome
  tips.forEach((tip, ti) => {
    const count = ti === 0 ? 5 : 4;
    for (let i = 0; i < count; i++) {
      const sz = (ti === 0 ? 1.75 : 1.48) * (0.86 + rand() * 0.28);
      const g = makeArchedCard(sz, sz * 0.94, 0.22 + rand() * 0.18, 0.56 + (ti === 0 ? 0.12 : 0), 1.08);
      g.translate(0, -sz * 0.44, 0);
      eu.set(
        0.25 + (rand() - 0.5) * 1.15,
        (i / count) * Math.PI * 2 + rand() * 0.9,
        (rand() - 0.5) * 0.65,
        "YXZ",
      );
      q.setFromEuler(eu);
      p.copy(tip).add(
        new Vector3((rand() - 0.5) * 0.55, (rand() - 0.5) * 0.42, (rand() - 0.5) * 0.55),
      );
      m.compose(p, q, s);
      g.applyMatrix4(m);
      cards.push(g);
    }
  });

  return {
    bark: mergeGeometries(barkParts)!,
    foliage: mergeGeometries(cards)!,
  };
}

/** Low mounded shrub/bush cluster for garden borders and forest transitions. */
function buildShrubGeo() {
  const rand = mulberry32(151);
  const cards: BufferGeometry[] = [];
  const m = new Matrix4();
  const q = new Quaternion();
  const eu = new Euler();
  const p = new Vector3();
  const s = new Vector3(1, 1, 1);

  for (let i = 0; i < 6; i++) {
    const w = 1.05 + rand() * 0.3;
    const h = 0.85 + rand() * 0.25;
    const g = makeArchedCard(w, h, 0.22, 0.48, 1.02);
    const yaw = (i / 6) * Math.PI * 2 + (rand() - 0.5) * 0.35;
    eu.set(0.55 + rand() * 0.42, yaw, (rand() - 0.5) * 0.22, "YXZ");
    q.setFromEuler(eu);
    p.set(Math.sin(yaw) * 0.14, -0.05, Math.cos(yaw) * 0.14);
    m.compose(p, q, s);
    g.applyMatrix4(m);
    cards.push(g);
  }
  return mergeGeometries(cards)!;
}

interface Spot {
  x: number;
  y: number;
  z: number;
  s: number;
  r: number;
  tiltX: number;
  tiltZ: number;
}

function scatterTrees(count: number, seed: number, kind: "pine" | "broad"): Spot[] {
  const rand = mulberry32(seed);
  const out: Spot[] = [];
  let guard = 0;
  while (out.length < count && guard++ < count * 60) {
    const x = (rand() * 2 - 1) * 430;
    const z = -330 + rand() * 640;
    const e = lakeDistance(x, z);
    if (e < 1.08) continue;
    const h = terrainHeight(x, z);
    if (h < 1.5 || h > 128) continue;
    if (terrainSlope(x, z) > 1.02) continue;
    if (estateMask(x, z) > 0.45 && (rand() > 0.38 || nearBuilding(x, z, 2.5))) continue;
    const clump = fbm(x * 0.012 + (kind === "pine" ? 0 : 40), z * 0.012, 3);
    if (clump < -0.06) continue;
    const alt = Math.min(1, h / 72);
    if (kind === "pine" ? rand() > 0.25 + alt : rand() > 1.12 - alt) continue;
    out.push({
      x,
      y: h - 0.18,
      z,
      s: kind === "pine" ? 1.65 + rand() * 1.55 : 1.5 + rand() * 1.35,
      r: rand() * Math.PI * 2,
      tiltX: (rand() - 0.5) * 0.07,
      tiltZ: (rand() - 0.5) * 0.07,
    });
  }
  return out;
}

function scatterShrubs(count: number, seed: number): Spot[] {
  const rand = mulberry32(seed);
  const out: Spot[] = [];
  let guard = 0;
  while (out.length < count && guard++ < count * 50) {
    // Bias 45% around the estate gardens & shoreline, 55% along the near forest edge
    const nearEstate = rand() < 0.45;
    const x = nearEstate ? (rand() * 2 - 1) * 125 : (rand() * 2 - 1) * 260;
    const z = nearEstate ? 25 + rand() * 95 : -190 + rand() * 360;
    const e = lakeDistance(x, z);
    if (e < 1.04) continue;
    const h = terrainHeight(x, z);
    if (h < 0.7 || h > 64) continue;
    if (terrainSlope(x, z) > 0.85) continue;
    if (nearBuilding(x, z, 0.8)) continue;
    const clump = fbm(x * 0.032 + 17, z * 0.032 - 11, 2);
    if (clump < -0.1) continue;
    out.push({
      x,
      y: h - 0.08,
      z,
      s: 0.75 + rand() * 0.85,
      r: rand() * Math.PI * 2,
      tiltX: (rand() - 0.5) * 0.08,
      tiltZ: (rand() - 0.5) * 0.08,
    });
  }
  return out;
}

interface FoliageUniforms {
  uLeaf: { value: Color };
  uSun: { value: Color };
  uSunDir: { value: Vector3 };
  uTime: { value: number };
  uWind: { value: number };
}

function makeFoliageMaterial(map: Texture, u: FoliageUniforms) {
  const m = new MeshStandardMaterial({
    map,
    alphaTest: 0.34,
    side: DoubleSide,
    roughness: 0.86,
    metalness: 0.0,
    envMapIntensity: 0.45,
  });

  m.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, u);
    shader.vertexShader = shader.vertexShader
      .replace(
        "#include <common>",
        `#include <common>
attribute float aAO;
attribute float aFlex;
varying float vAO;
varying float vShade;
varying vec3 vWorldPos;
uniform float uTime;
uniform float uWind;`,
      )
      .replace(
        "#include <begin_vertex>",
        `#include <begin_vertex>
vAO = aAO;
vShade = 0.80 + 0.36 * fract(sin(dot(instanceMatrix[3].xz, vec2(12.9898, 78.233))) * 43758.5453);
float ph = uTime * 1.15 + instanceMatrix[3].x * 0.14 + instanceMatrix[3].z * 0.10;
float hBend = max(position.y - 0.4, 0.0);
float flutter = sin(ph * 1.9 + position.x * 2.4 + position.z * 2.1) * 0.045 * aFlex;
transformed.x += (sin(ph) * 0.022 * hBend * hBend + flutter) * uWind;
transformed.z += (cos(ph * 0.82) * 0.018 * hBend * hBend + flutter * 0.6) * uWind;
vWorldPos = (modelMatrix * instanceMatrix * vec4(transformed, 1.0)).xyz;`,
      );

    shader.fragmentShader = shader.fragmentShader
      .replace(
        "#include <common>",
        `#include <common>
uniform vec3 uLeaf;
uniform vec3 uSun;
uniform vec3 uSunDir;
varying float vAO;
varying float vShade;
varying vec3 vWorldPos;`,
      )
      .replace(
        "#include <color_fragment>",
        `#include <color_fragment>
// Keep woody twigs dark brown, tint leaves cleanly with seasonal uLeaf
float isGreen = smoothstep(0.0, 0.08, diffuseColor.g - diffuseColor.r + 0.06);
vec3 leafTint = mix(vec3(1.0), uLeaf * 1.55 * vShade, isGreen);
diffuseColor.rgb = diffuseColor.rgb * leafTint * vAO;
// Soft backlit subsurface translucency when looking toward the sun
vec3 viewDir = normalize(cameraPosition - vWorldPos);
float sss = pow(max(dot(viewDir, -uSunDir), 0.0), 3.0) * 0.42 * isGreen;
diffuseColor.rgb += uSun * uLeaf * sss;`,
      );
  };
  return m;
}

function makeBarkMaterial(
  albedo: Texture,
  normal: Texture,
  rough: Texture,
  time: { value: number },
  wind: { value: number },
) {
  const m = new MeshStandardMaterial({
    color: new Color("#a89888"),
    map: albedo,
    normalMap: normal,
    roughnessMap: rough,
    roughness: 0.96,
    metalness: 0.0,
    envMapIntensity: 0.35,
  });
  m.normalScale.set(1.1, 1.1);
  m.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = time;
    shader.uniforms.uWind = wind;
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nuniform float uTime;\nuniform float uWind;")
      .replace(
        "#include <begin_vertex>",
        `#include <begin_vertex>
float ph = uTime * 1.15 + instanceMatrix[3].x * 0.14 + instanceMatrix[3].z * 0.10;
float hBend = max(position.y - 0.4, 0.0);
transformed.x += sin(ph) * 0.022 * hBend * hBend * uWind;
transformed.z += cos(ph * 0.82) * 0.018 * hBend * hBend * uWind;`,
      );
  };
  return m;
}

const mtx = new Matrix4();
const q = new Quaternion();
const eu = new Euler();
const pos = new Vector3();
const scl = new Vector3();
const sunDir = new Vector3();

function applySpots(mesh: InstancedMesh, spots: Spot[]) {
  spots.forEach((p, i) => {
    eu.set(p.tiltX, p.r, p.tiltZ, "YXZ");
    q.setFromEuler(eu);
    mtx.compose(pos.set(p.x, p.y, p.z), q, scl.setScalar(p.s));
    mesh.setMatrixAt(i, mtx);
  });
  mesh.instanceMatrix.needsUpdate = true;
  mesh.computeBoundingSphere();
}

export function Forest() {
  const tier = useExperience((s) => s.tier);
  // Built once at the starting tier. Scatter order is seeded, so a lower tier is a prefix of the same
  // list: stepping down only lowers the instance counts instead of rebuilding the forest mid-scroll.
  const [{ trees: total, shrubs: shrubCount }] = useState(() => TIER[tier]);

  const assets = useMemo(() => {
    const barkAlbedo = loadTexture("/textures/bark/albedo.webp", { srgb: true });
    const barkNormal = loadTexture("/textures/bark/normal.webp", { srgb: false });
    const barkRough = loadTexture("/textures/bark/rough.webp", { srgb: false });
    const pineTex = loadTexture("/textures/foliage/pine_bough.webp", { srgb: true, repeat: false });
    const broadTex = loadTexture("/textures/foliage/broad_leaf.webp", { srgb: true, repeat: false });

    const time = { value: 0 };
    const wind = { value: 1 };
    const pineU: FoliageUniforms = {
      uLeaf: { value: new Color("#2f5a3a") },
      uSun: { value: new Color("#ffffff") },
      uSunDir: { value: new Vector3(0, 1, 0) },
      uTime: time,
      uWind: wind,
    };
    const broadU: FoliageUniforms = {
      uLeaf: { value: new Color("#6f9a4c") },
      uSun: { value: new Color("#ffffff") },
      uSunDir: { value: new Vector3(0, 1, 0) },
      uTime: time,
      uWind: wind,
    };

    const barkMat = makeBarkMaterial(barkAlbedo, barkNormal, barkRough, time, wind);
    const pineFoliageMat = makeFoliageMaterial(pineTex, pineU);
    const broadFoliageMat = makeFoliageMaterial(broadTex, broadU);
    // Alpha-tested depth materials give perforated needle/leaf dapple shadows instead of solid squares.
    const pineDepthMat = new MeshDepthMaterial({
      depthPacking: RGBADepthPacking,
      map: pineTex,
      alphaTest: 0.34,
    });
    const broadDepthMat = new MeshDepthMaterial({
      depthPacking: RGBADepthPacking,
      map: broadTex,
      alphaTest: 0.34,
    });

    const pineGeos = buildPineGeos();
    const broadGeos = buildBroadleafGeos();
    const shrubGeo = buildShrubGeo();

    return {
      textures: [barkAlbedo, barkNormal, barkRough, pineTex, broadTex],
      materials: [barkMat, pineFoliageMat, broadFoliageMat, pineDepthMat, broadDepthMat],
      geometries: [pineGeos.bark, pineGeos.foliage, broadGeos.bark, broadGeos.foliage, shrubGeo],
      barkMat,
      pineFoliageMat,
      broadFoliageMat,
      pineDepthMat,
      broadDepthMat,
      pineGeos,
      broadGeos,
      shrubGeo,
      time,
      wind,
      pineU,
      broadU,
    };
  }, []);

  const meshes = useMemo(() => {
    const pineSpots = scatterTrees(Math.round(total * 0.62), 101, "pine");
    const broadSpots = scatterTrees(Math.round(total * 0.38), 202, "broad");
    const shrubSpots = scatterShrubs(shrubCount, 303);

    const pineBark = new InstancedMesh(assets.pineGeos.bark, assets.barkMat, pineSpots.length);
    const pineLeaf = new InstancedMesh(assets.pineGeos.foliage, assets.pineFoliageMat, pineSpots.length);
    const broadBark = new InstancedMesh(assets.broadGeos.bark, assets.barkMat, broadSpots.length);
    const broadLeaf = new InstancedMesh(assets.broadGeos.foliage, assets.broadFoliageMat, broadSpots.length);
    const shrubs = new InstancedMesh(assets.shrubGeo, assets.broadFoliageMat, shrubSpots.length);

    pineLeaf.customDepthMaterial = assets.pineDepthMat;
    broadLeaf.customDepthMaterial = assets.broadDepthMat;
    shrubs.customDepthMaterial = assets.broadDepthMat;

    [pineBark, pineLeaf, broadBark, broadLeaf, shrubs].forEach((m) => {
      m.castShadow = true;
      m.receiveShadow = true;
    });

    applySpots(pineBark, pineSpots);
    applySpots(pineLeaf, pineSpots);
    applySpots(broadBark, broadSpots);
    applySpots(broadLeaf, broadSpots);
    applySpots(shrubs, shrubSpots);

    return { pineBark, pineLeaf, broadBark, broadLeaf, shrubs };
  }, [assets, total, shrubCount]);

  useEffect(() => {
    const { trees, shrubs } = TIER[tier];
    const cap = (m: InstancedMesh, n: number) => (m.count = Math.min(m.instanceMatrix.count, n));
    cap(meshes.pineBark, Math.round(trees * 0.62));
    cap(meshes.pineLeaf, Math.round(trees * 0.62));
    cap(meshes.broadBark, Math.round(trees * 0.38));
    cap(meshes.broadLeaf, Math.round(trees * 0.38));
    cap(meshes.shrubs, shrubs);
  }, [meshes, tier]);

  useEffect(() => {
    return () => {
      assets.textures.forEach((t) => t.dispose());
      assets.materials.forEach((m) => m.dispose());
      assets.geometries.forEach((g) => g.dispose());
    };
  }, [assets]);

  useFrame(({ clock }) => {
    sunDirection(sunDir);
    assets.time.value = clock.elapsedTime;
    assets.wind.value = 1 + atmo.rain * 1.4;
    assets.pineU.uLeaf.value.copy(atmo.pine);
    assets.pineU.uSun.value.copy(atmo.sun);
    assets.pineU.uSunDir.value.copy(sunDir);
    assets.broadU.uLeaf.value.copy(atmo.foliage);
    assets.broadU.uSun.value.copy(atmo.sun);
    assets.broadU.uSunDir.value.copy(sunDir);
  });

  return (
    <>
      <primitive object={meshes.pineBark} />
      <primitive object={meshes.pineLeaf} />
      <primitive object={meshes.broadBark} />
      <primitive object={meshes.broadLeaf} />
      <primitive object={meshes.shrubs} />
    </>
  );
}
