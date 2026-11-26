"use client";

import { useFrame } from "@react-three/fiber";
import { useMemo } from "react";
import { BufferAttribute, Color, MeshStandardMaterial, PlaneGeometry } from "three";
import { atmo } from "@/lib/atmosphere";
import { TIER } from "@/lib/quality";
import { terrainHeight, terrainSlope } from "@/lib/terrain";
import { useExperience } from "@/store/experience";

const SAND = new Color("#cdb994");
const WET = new Color("#6d6650");
const ROCK = new Color("#7e7a70");
const SNOW = new Color("#eef2f4");
const SIZE_X = 1100;
const SIZE_Z = 1100;
const CENTER_Z = -140;

/**
 * Displaced plane, faceted (flat shading). Vertex colours carry sand/rock/snow;
 * a per-vertex `aGrass` weight lets the season tint the grass on the GPU.
 */
export function Terrain() {
  const tier = useExperience((s) => s.tier);
  const seg = TIER[tier].terrainSeg;

  const geometry = useMemo(() => {
    const g = new PlaneGeometry(SIZE_X, SIZE_Z, seg, seg);
    g.rotateX(-Math.PI / 2);
    g.translate(0, 0, CENTER_Z);
    const pos = g.attributes.position;
    const colors = new Float32Array(pos.count * 3);
    const grass = new Float32Array(pos.count);
    const c = new Color();
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const z = pos.getZ(i);
      const h = terrainHeight(x, z);
      pos.setY(i, h);
      const slope = terrainSlope(x, z);
      let gw = 0;
      if (h < -0.6) c.copy(WET);
      else if (h < 1.4) c.copy(SAND).lerp(WET, Math.max(0, -h) * 0.6);
      else {
        c.copy(ROCK);
        gw = Math.max(0, Math.min(1, 1.25 - slope * 0.9)) * (1 - Math.min(1, Math.max(0, (h - 95) / 40)));
        gw *= Math.min(1, (h - 1.4) / 1.6);
      }
      if (h > 150) c.lerp(SNOW, Math.min(1, (h - 150) / 30) * (slope < 1.4 ? 1 : 0.4));
      // Subtle per-vertex variation for the low-poly look
      const jitter = 0.94 + ((Math.sin(x * 12.9898 + z * 78.233) * 43758.5453) % 1) * 0.08;
      colors.set([c.r * jitter, c.g * jitter, c.b * jitter], i * 3);
      grass[i] = gw;
    }
    g.setAttribute("color", new BufferAttribute(colors, 3));
    g.setAttribute("aGrass", new BufferAttribute(grass, 1));
    g.computeVertexNormals();
    g.computeBoundingSphere();
    return g;
  }, [seg]);

  const material = useMemo(() => {
    const m = new MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.96, metalness: 0 });
    const uniforms = { uGrass: { value: new Color("#7fa257") } };
    m.onBeforeCompile = (shader) => {
      shader.uniforms.uGrass = uniforms.uGrass;
      shader.vertexShader = shader.vertexShader
        .replace("#include <common>", "#include <common>\nattribute float aGrass;\nvarying float vGrass;")
        .replace("#include <begin_vertex>", "#include <begin_vertex>\nvGrass = aGrass;");
      shader.fragmentShader = shader.fragmentShader
        .replace("#include <common>", "#include <common>\nuniform vec3 uGrass;\nvarying float vGrass;")
        .replace(
          "#include <color_fragment>",
          "#include <color_fragment>\ndiffuseColor.rgb = mix(diffuseColor.rgb, uGrass * (0.82 + 0.36 * vColor.g), vGrass);",
        );
    };
    m.userData.uniforms = uniforms;
    return m;
  }, []);

  useFrame(() => {
    material.userData.uniforms.uGrass.value.copy(atmo.grass);
  });

  return <mesh geometry={geometry} material={material} receiveShadow />;
}
