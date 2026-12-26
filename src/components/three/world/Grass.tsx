"use client";

import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useState } from "react";
import {
  BufferAttribute,
  BufferGeometry,
  Color,
  DoubleSide,
  InstancedMesh,
  Matrix4,
  MeshStandardMaterial,
  Quaternion,
  Vector3,
} from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { atmo } from "@/lib/atmosphere";
import { estate, footprints } from "@/data/estate";
import { fbm, mulberry32 } from "@/lib/noise";
import { TIER } from "@/lib/quality";
import { estateMask, lakeDistance, terrainHeight, terrainSlope } from "@/lib/terrain";
import { useExperience } from "@/store/experience";
import { sunDirection } from "./sun";

const FOOTPRINTS = footprints();
const nearBuilding = (x: number, z: number, pad = 0.8) =>
  FOOTPRINTS.some((f) => (x - f.x) ** 2 + (z - f.z) ** 2 < (f.r + pad) ** 2);

function inJettyCorridor(x: number, z: number, pad = 2.4) {
  return (
    Math.abs(x - estate.jetty.x) < estate.jetty.width * 0.5 + pad &&
    z > estate.jetty.to - pad &&
    z < estate.jetty.from + pad
  );
}

/** Multi-blade curved grass tuft anchored at y=0, zero texture overhead, smooth bend & AO. */
function makeGrassTuftGeometry(): BufferGeometry {
  const rand = mulberry32(411);
  const blades: BufferGeometry[] = [];
  const segs = 3;
  const bladeCount = 7;

  for (let b = 0; b < bladeCount; b++) {
    const yaw = (b / bladeCount) * Math.PI * 2 + (rand() - 0.5) * 0.55;
    const rad = 0.04 + rand() * 0.22;
    const ox = Math.cos(yaw) * rad;
    const oz = Math.sin(yaw) * rad;
    const lean = 0.14 + rand() * 0.26;
    const h = 0.42 + rand() * 0.38;
    const w0 = 0.048 + rand() * 0.022;

    const verts: number[] = [];
    const normals: number[] = [];
    const bendAttr: number[] = [];
    const tipAttr: number[] = [];
    const cos = Math.cos(yaw);
    const sin = Math.sin(yaw);

    const pushPt = (t: number, side: number) => {
      const halfW = w0 * (1 - t * 0.94);
      const arch = lean * t * t;
      const lx = ox + cos * arch - sin * side * halfW;
      const lz = oz + sin * arch + cos * side * halfW;
      const ly = h * (t - 0.08 * t * t * lean);
      verts.push(lx, ly, lz);
      // Tilt normal gently upward for lush sunlit meadow sheen
      normals.push(-cos * 0.35, 0.88, -sin * 0.35);
      bendAttr.push(t);
      tipAttr.push(t);
    };

    for (let s = 0; s < segs; s++) {
      const t0 = s / segs;
      const t1 = (s + 1) / segs;
      if (s < segs - 1) {
        pushPt(t0, -1);
        pushPt(t0, 1);
        pushPt(t1, -1);
        pushPt(t0, 1);
        pushPt(t1, 1);
        pushPt(t1, -1);
      } else {
        // Pointed blade tip triangle
        pushPt(t0, -1);
        pushPt(t0, 1);
        pushPt(1, 0);
      }
    }

    const g = new BufferGeometry();
    g.setAttribute("position", new BufferAttribute(new Float32Array(verts), 3));
    g.setAttribute("normal", new BufferAttribute(new Float32Array(normals), 3));
    g.setAttribute("aBend", new BufferAttribute(new Float32Array(bendAttr), 1));
    g.setAttribute("aTip", new BufferAttribute(new Float32Array(tipAttr), 1));
    blades.push(g);
  }
  return mergeGeometries(blades)!;
}

/** Graceful clump of slender shoreline reeds with subtle golden-brown seed heads. */
function makeReedClumpGeometry(): BufferGeometry {
  const rand = mulberry32(523);
  const parts: BufferGeometry[] = [];
  const segs = 3;
  const stalks = 9;

  for (let b = 0; b < stalks; b++) {
    const yaw = (b / stalks) * Math.PI * 2 + (rand() - 0.5) * 0.45;
    const rad = 0.05 + rand() * 0.38;
    const ox = Math.cos(yaw) * rad;
    const oz = Math.sin(yaw) * rad;
    const lean = 0.22 + rand() * 0.36;
    const h = 1.05 + rand() * 0.95;
    const w0 = 0.036 + rand() * 0.016;

    const verts: number[] = [];
    const normals: number[] = [];
    const bendAttr: number[] = [];
    const tipAttr: number[] = [];
    const cos = Math.cos(yaw);
    const sin = Math.sin(yaw);

    const pushPt = (t: number, side: number) => {
      const halfW = w0 * (t > 0.82 && t < 0.96 ? 1.55 : 1 - t * 0.82);
      const arch = lean * t * t;
      verts.push(ox + cos * arch - sin * side * halfW, h * (t - 0.06 * t * t), oz + sin * arch + cos * side * halfW);
      normals.push(-cos * 0.4, 0.82, -sin * 0.4);
      bendAttr.push(t);
      tipAttr.push(t);
    };

    for (let s = 0; s < segs; s++) {
      const t0 = s / segs;
      const t1 = (s + 1) / segs;
      if (s < segs - 1) {
        pushPt(t0, -1);
        pushPt(t0, 1);
        pushPt(t1, -1);
        pushPt(t0, 1);
        pushPt(t1, 1);
        pushPt(t1, -1);
      } else {
        pushPt(t0, -1);
        pushPt(t0, 1);
        pushPt(1, 0);
      }
    }

    const g = new BufferGeometry();
    g.setAttribute("position", new BufferAttribute(new Float32Array(verts), 3));
    g.setAttribute("normal", new BufferAttribute(new Float32Array(normals), 3));
    g.setAttribute("aBend", new BufferAttribute(new Float32Array(bendAttr), 1));
    g.setAttribute("aTip", new BufferAttribute(new Float32Array(tipAttr), 1));
    parts.push(g);
  }
  return mergeGeometries(parts)!;
}

interface GrassSpot {
  x: number;
  y: number;
  z: number;
  s: number;
  sy: number;
  r: number;
}

function scatterGrass(count: number, seed: number): GrassSpot[] {
  const rand = mulberry32(seed);
  const out: GrassSpot[] = [];
  let guard = 0;
  while (out.length < count && guard++ < count * 28) {
    // 72% tightly around the estate shelf & near lake shore where the camera glides closely
    const nearEstate = rand() < 0.72;
    const x = nearEstate ? -102 + rand() * 204 : (rand() * 2 - 1) * 195;
    const z = nearEstate ? 38 + rand() * 76 : -140 + rand() * 275;
    const e = lakeDistance(x, z);
    if (e < 1.035) continue;
    const h = terrainHeight(x, z);
    if (h < 0.9 || h > 58) continue;
    if (terrainSlope(x, z) > 0.82) continue;
    if (nearBuilding(x, z, -0.3) || inJettyCorridor(x, z, 0.8)) continue;
    // Patchy natural lawn clumps on hillsides, full lush carpet on estate
    const patch = fbm(x * 0.045 + 3.1, z * 0.045 - 2.4, 2);
    if (!nearEstate && patch < -0.18) continue;
    const isLawn = estateMask(x, z) > 0.45;
    out.push({
      x,
      y: h - 0.04,
      z,
      s: isLawn ? 0.9 + rand() * 0.55 : 1.05 + rand() * 0.8,
      sy: isLawn ? 0.7 + rand() * 0.55 : 0.9 + rand() * 0.75,
      r: rand() * Math.PI * 2,
    });
  }
  return out;
}

function scatterReeds(count: number, seed: number): GrassSpot[] {
  const rand = mulberry32(seed);
  const out: GrassSpot[] = [];
  let guard = 0;
  while (out.length < count && guard++ < count * 40) {
    const a = rand() * Math.PI * 2;
    // Keep hero villa sightline & jetty clear, cluster beautifully on flanks and far shore
    const r = 92 * (0.985 + rand() * 0.06);
    const x = Math.cos(a) * r;
    const z = Math.sin(a) * r * (62 / 92);
    const e = lakeDistance(x, z);
    if (e < 0.96 || e > 1.065) continue;
    const h = terrainHeight(x, z);
    if (h < -0.55 || h > 0.95) continue;
    if (Math.abs(x) < 16 && z > 42 && z < 72) continue;
    if (inJettyCorridor(x, z, 2.2)) continue;
    // Natural reed beds rather than an even hedge ring
    const bed = fbm(Math.cos(a) * 3.8 + 7, Math.sin(a) * 3.8 - 4, 2);
    if (bed < -0.08) continue;
    out.push({
      x,
      y: Math.max(-0.25, h - 0.12),
      z,
      s: 0.85 + rand() * 0.65,
      sy: 0.85 + rand() * 0.72,
      r: rand() * Math.PI * 2,
    });
  }
  return out;
}

function makeGrassMaterial(
  baseUniform: { value: Color },
  sunUniform: { value: Color },
  sunDirUniform: { value: Vector3 },
  timeUniform: { value: number },
  windUniform: { value: number },
  fadeFar: number,
  isReed: boolean,
) {
  const m = new MeshStandardMaterial({
    color: new Color("#ffffff"),
    side: DoubleSide,
    roughness: isReed ? 0.78 : 0.86,
    metalness: 0.0,
    envMapIntensity: 0.35,
  });

  m.onBeforeCompile = (shader) => {
    shader.uniforms.uBase = baseUniform;
    shader.uniforms.uSun = sunUniform;
    shader.uniforms.uSunDir = sunDirUniform;
    shader.uniforms.uTime = timeUniform;
    shader.uniforms.uWind = windUniform;
    shader.uniforms.uFadeFar = { value: fadeFar };
    shader.uniforms.uIsReed = { value: isReed ? 1 : 0 };

    shader.vertexShader = shader.vertexShader
      .replace(
        "#include <common>",
        `#include <common>
attribute float aBend;
attribute float aTip;
varying float vTip;
varying float vShade;
varying vec3 vWorldPos;
uniform float uTime;
uniform float uWind;
uniform float uFadeFar;`,
      )
      .replace(
        "#include <begin_vertex>",
        `#include <begin_vertex>
vTip = aTip;
vec3 instPos = instanceMatrix[3].xyz;
vShade = 0.78 + 0.42 * fract(sin(dot(instPos.xz, vec2(12.9898, 78.233))) * 43758.5453);
float camDist = distance(cameraPosition, instPos);
float fade = smoothstep(uFadeFar, uFadeFar * 0.48, camDist);
transformed *= mix(0.01, 1.0, fade);
// Traveling meadow wind gust wave
float gust = sin(uTime * 1.45 + instPos.x * 0.12 + instPos.z * 0.09)
           + 0.45 * sin(uTime * 2.9 + instPos.x * 0.27 - instPos.z * 0.18);
float bendAmt = aBend * aBend * (0.14 + 0.11 * gust) * uWind * fade;
transformed.x += bendAmt;
transformed.z += bendAmt * 0.48;
vWorldPos = (modelMatrix * instanceMatrix * vec4(transformed, 1.0)).xyz;`,
      );

    shader.fragmentShader = shader.fragmentShader
      .replace(
        "#include <common>",
        `#include <common>
uniform vec3 uBase;
uniform vec3 uSun;
uniform vec3 uSunDir;
uniform float uIsReed;
varying float vTip;
varying float vShade;
varying vec3 vWorldPos;`,
      )
      .replace(
        "#include <color_fragment>",
        `#include <color_fragment>
// Rich earthy base -> warm sunlit tip gradient
vec3 rootCol = mix(uBase * 0.36, vec3(0.18, 0.16, 0.08), uIsReed * 0.55);
vec3 tipCol = mix(uBase * 1.38 * vShade, vec3(0.56, 0.44, 0.24), uIsReed * smoothstep(0.74, 0.96, vTip));
vec3 col = mix(rootCol, tipCol, smoothstep(0.0, 0.92, vTip));
// Warm sunrise/sunset translucency glow through grass blades and reed plumes
vec3 V = normalize(cameraPosition - vWorldPos);
float sss = pow(max(dot(V, -uSunDir), 0.0), 3.0) * vTip * (0.45 + uIsReed * 0.35);
col += uSun * uBase * sss;
diffuseColor.rgb = col;`,
      );
  };
  return m;
}

const mtx = new Matrix4();
const q = new Quaternion();
const up = new Vector3(0, 1, 0);
const pos = new Vector3();
const scl = new Vector3();
const sunDir = new Vector3();
const REED_GOLD = new Color("#8d9454");

function applySpots(mesh: InstancedMesh, spots: GrassSpot[]) {
  spots.forEach((p, i) => {
    q.setFromAxisAngle(up, p.r);
    mtx.compose(pos.set(p.x, p.y, p.z), q, scl.set(p.s, p.sy, p.s));
    mesh.setMatrixAt(i, mtx);
  });
  mesh.instanceMatrix.needsUpdate = true;
  mesh.computeBoundingSphere();
}

export function Grass() {
  const tier = useExperience((s) => s.tier);
  // See Forest: tiers only change the draw count
  const [{ grass: grassCount, reeds: reedCount }] = useState(() => TIER[tier]);

  const assets = useMemo(() => {
    const grassGeo = makeGrassTuftGeometry();
    const reedGeo = makeReedClumpGeometry();
    const uGrass = { value: new Color("#7fa257") };
    const uReed = { value: new Color("#8d9454") };
    const uSun = { value: new Color("#ffffff") };
    const uSunDir = { value: new Vector3(0, 1, 0) };
    const uTime = { value: 0 };
    const uWind = { value: 1 };

    const grassMat = makeGrassMaterial(uGrass, uSun, uSunDir, uTime, uWind, 145, false);
    const reedMat = makeGrassMaterial(uReed, uSun, uSunDir, uTime, uWind, 220, true);

    return {
      grassGeo,
      reedGeo,
      grassMat,
      reedMat,
      uGrass,
      uReed,
      uSun,
      uSunDir,
      uTime,
      uWind,
    };
  }, []);

  const meshes = useMemo(() => {
    const grassSpots = scatterGrass(grassCount, 601);
    const reedSpots = scatterReeds(reedCount, 709);
    const grass = new InstancedMesh(assets.grassGeo, assets.grassMat, grassSpots.length);
    const reeds = new InstancedMesh(assets.reedGeo, assets.reedMat, reedSpots.length);
    applySpots(grass, grassSpots);
    applySpots(reeds, reedSpots);
    grass.receiveShadow = true;
    return { grass, reeds };
  }, [assets, grassCount, reedCount]);

  useEffect(() => {
    meshes.grass.count = Math.min(meshes.grass.instanceMatrix.count, TIER[tier].grass);
    meshes.reeds.count = Math.min(meshes.reeds.instanceMatrix.count, TIER[tier].reeds);
  }, [meshes, tier]);

  useEffect(() => {
    return () => {
      assets.grassGeo.dispose();
      assets.reedGeo.dispose();
      assets.grassMat.dispose();
      assets.reedMat.dispose();
    };
  }, [assets]);

  useFrame(({ clock }) => {
    sunDirection(sunDir);
    assets.uTime.value = clock.elapsedTime;
    assets.uWind.value = 1 + atmo.rain * 1.6;
    assets.uGrass.value.copy(atmo.grass);
    assets.uReed.value.copy(atmo.grass).lerp(REED_GOLD, 0.55);
    assets.uSun.value.copy(atmo.sun);
    assets.uSunDir.value.copy(sunDir);
  });

  return (
    <>
      <primitive object={meshes.grass} />
      <primitive object={meshes.reeds} />
    </>
  );
}
