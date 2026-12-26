"use client";

import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo } from "react";
import {
  BufferAttribute,
  BufferGeometry,
  Color,
  CylinderGeometry,
  DodecahedronGeometry,
  Euler,
  InstancedMesh,
  Matrix4,
  MeshStandardMaterial,
  Quaternion,
  ShaderMaterial,
  UniformsLib,
  UniformsUtils,
  Vector3,
} from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { estate } from "@/data/estate";
import { atmo } from "@/lib/atmosphere";
import { mulberry32 } from "@/lib/noise";
import { terrainHeight } from "@/lib/terrain";
import { getKinaraMaterials } from "./materials";

const bedVertex = /* glsl */ `
attribute float aEdge;
varying float vEdge;
varying vec3 vWorld;
#include <fog_pars_vertex>
void main() {
  vEdge = aEdge;
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vWorld = wp.xyz;
  vec4 mvPosition = viewMatrix * wp;
  gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}`;

const bedFragment = /* glsl */ `
varying float vEdge;
varying vec3 vWorld;
#include <fog_pars_fragment>
void main() {
  // Subtle compacted gravel/soil mottling beneath stepping stones
  float grain = 0.86 + 0.14 * sin(vWorld.x * 7.3 + cos(vWorld.z * 6.1) * 2.1);
  vec3 col = vec3(0.29, 0.25, 0.20) * grain;
  float alpha = smoothstep(1.0, 0.25, vEdge) * 0.72;
  gl_FragColor = vec4(col, alpha);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  #include <fog_fragment>
}`;

/** Grounded paths: recessed compacted gravel beds, irregular alpine flagstones, and dusk timber bollards. */
export function Paths() {
  const built = useMemo(() => {
    const rand = mulberry32(77);
    const stones: { x: number; z: number; sx: number; sz: number; r: number; tone: number }[] = [];
    const bollards: { x: number; y: number; z: number }[] = [];
    const bedParts: BufferGeometry[] = [];
    let bollardDist = 0;

    for (const line of estate.paths) {
      for (let i = 0; i < line.length - 1; i++) {
        const [ax, az] = line[i];
        const [bx, bz] = line[i + 1];
        const len = Math.hypot(bx - ax, bz - az);
        if (len < 0.1) continue;
        const nx = -(bz - az) / len;
        const nz = (bx - ax) / len;

        // Recessed compacted gravel ribbon conformed tightly to terrain contours
        const segs = Math.max(2, Math.round(len / 1.1));
        const halfW = 1.05;
        const verts: number[] = [];
        const edges: number[] = [];
        for (let j = 0; j < segs; j++) {
          const t0 = j / segs;
          const t1 = (j + 1) / segs;
          const pushQuadPt = (t: number, side: number) => {
            const wx = ax + (bx - ax) * t + nx * side * halfW;
            const wz = az + (bz - az) * t + nz * side * halfW;
            verts.push(wx, terrainHeight(wx, wz) + 0.028, wz);
            edges.push(Math.abs(side));
          };
          pushQuadPt(t0, -1);
          pushQuadPt(t0, 1);
          pushQuadPt(t1, -1);
          pushQuadPt(t1, -1);
          pushQuadPt(t0, 1);
          pushQuadPt(t1, 1);
        }
        const bg = new BufferGeometry();
        bg.setAttribute("position", new BufferAttribute(new Float32Array(verts), 3));
        bg.setAttribute("aEdge", new BufferAttribute(new Float32Array(edges), 1));
        bedParts.push(bg);

        // Chiseled irregular stepping stones seated into the gravel bed
        const n = Math.max(1, Math.round(len / 1.12));
        for (let j = 0; j < n; j++) {
          const t = (j + 0.25) / n;
          const off = (j % 2 ? 1 : -1) * 0.22 + (rand() - 0.5) * 0.18;
          stones.push({
            x: ax + (bx - ax) * t + nx * off,
            z: az + (bz - az) * t + nz * off,
            sx: 0.46 + rand() * 0.24,
            sz: 0.34 + rand() * 0.22,
            r: rand() * Math.PI,
            tone: 0.8 + rand() * 0.34,
          });
        }

        // Low timber-and-brass garden light bollards spaced organically along walkways
        bollardDist += len;
        if (bollardDist >= 9.5) {
          bollardDist = 0;
          const side = rand() < 0.5 ? -1 : 1;
          const mx = (ax + bx) * 0.5 + nx * side * 1.18;
          const mz = (az + bz) * 0.5 + nz * side * 1.18;
          bollards.push({ x: mx, y: terrainHeight(mx, mz), z: mz });
        }
      }
    }

    const bedGeo = mergeGeometries(bedParts)!;
    bedParts.forEach((p) => p.dispose());
    const bedMat = new ShaderMaterial({
      vertexShader: bedVertex,
      fragmentShader: bedFragment,
      transparent: true,
      depthWrite: false,
      fog: true,
      uniforms: UniformsUtils.merge([UniformsLib.fog, {}]),
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });

    const stoneGeo = new DodecahedronGeometry(1, 0);
    stoneGeo.scale(1, 0.11, 1);
    const stoneMat = getKinaraMaterials().all.mat_stone;
    const stoneMesh = new InstancedMesh(stoneGeo, stoneMat, stones.length);
    stoneMesh.castShadow = true;
    stoneMesh.receiveShadow = true;

    const m = new Matrix4();
    const q = new Quaternion();
    const c = new Color();
    stones.forEach((st, i) => {
      q.setFromEuler(new Euler((rand() - 0.5) * 0.06, st.r, (rand() - 0.5) * 0.06));
      m.compose(
        new Vector3(st.x, terrainHeight(st.x, st.z) + 0.032, st.z),
        q,
        new Vector3(st.sx, 1, st.sz),
      );
      stoneMesh.setMatrixAt(i, m);
      c.setRGB(st.tone, st.tone * 0.98, st.tone * 0.94);
      stoneMesh.setColorAt(i, c);
    });
    if (stoneMesh.instanceColor) stoneMesh.instanceColor.needsUpdate = true;
    stoneMesh.computeBoundingSphere();

    // Garden bollard timber posts + warm dusk glass lanterns
    const postGeo = new CylinderGeometry(0.065, 0.08, 0.72, 6).translate(0, 0.34, 0);
    const capGeo = new CylinderGeometry(0.055, 0.055, 0.16, 8).translate(0, 0.74, 0);
    const postMat = getKinaraMaterials().all.mat_timber_dark;
    const lensMat = new MeshStandardMaterial({
      color: new Color("#ffdfaa"),
      emissive: new Color("#ffa43b"),
      emissiveIntensity: 0.12,
      roughness: 0.25,
    });
    const postMesh = new InstancedMesh(postGeo, postMat, bollards.length);
    const lensMesh = new InstancedMesh(capGeo, lensMat, bollards.length);
    postMesh.castShadow = true;
    postMesh.receiveShadow = true;
    bollards.forEach((b, i) => {
      m.makeTranslation(b.x, b.y - 0.04, b.z);
      postMesh.setMatrixAt(i, m);
      lensMesh.setMatrixAt(i, m);
    });
    postMesh.computeBoundingSphere();
    lensMesh.computeBoundingSphere();

    return { bedGeo, bedMat, stoneGeo, stoneMesh, postGeo, capGeo, postMesh, lensMesh, lensMat };
  }, []);

  useEffect(() => {
    return () => {
      built.bedGeo.dispose();
      built.bedMat.dispose();
      built.stoneGeo.dispose();
      built.postGeo.dispose();
      built.capGeo.dispose();
      built.lensMat.dispose();
    };
  }, [built]);

  useFrame(({ clock }) => {
    built.lensMat.emissiveIntensity = 0.08 + atmo.glow * (2.6 + Math.sin(clock.elapsedTime * 1.9) * 0.12);
  });

  return (
    <>
      <mesh geometry={built.bedGeo} material={built.bedMat} renderOrder={1} />
      <primitive object={built.stoneMesh} />
      <primitive object={built.postMesh} />
      <primitive object={built.lensMesh} />
    </>
  );
}
