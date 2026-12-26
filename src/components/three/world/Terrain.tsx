"use client";

import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useState } from "react";
import {
  BufferAttribute,
  Color,
  LinearSRGBColorSpace,
  MeshStandardMaterial,
  PlaneGeometry,
  RepeatWrapping,
  SRGBColorSpace,
  TextureLoader,
} from "three";
import { atmo } from "@/lib/atmosphere";
import { TIER } from "@/lib/quality";
import { useExperience } from "@/store/experience";

const SIZE_X = 1300;
const SIZE_Z = 1300;
const CENTER_Z = -220;
const SNOW_TINT = new Color("#f4f7fa");
const BAKE_SEG = 260;
const BAKE_SIDE = BAKE_SEG + 1;
const H_MIN = -32;
const H_MAX = 320;

let bakePromise: Promise<DataView> | null = null;
function loadTerrainBake(): Promise<DataView> {
  if (!bakePromise) {
    bakePromise = fetch("/data/terrain_260.bin")
      .then((r) => r.arrayBuffer())
      .then((ab) => new DataView(ab));
  }
  return bakePromise;
}

function sampleBake(dv: DataView, u: number, v: number) {
  const fx = Math.max(0, Math.min(BAKE_SEG, u * BAKE_SEG));
  const fz = Math.max(0, Math.min(BAKE_SEG, v * BAKE_SEG));
  const x0 = Math.floor(fx);
  const z0 = Math.floor(fz);
  const x1 = Math.min(BAKE_SEG, x0 + 1);
  const z1 = Math.min(BAKE_SEG, z0 + 1);
  const tx = fx - x0;
  const tz = fz - z0;

  const read = (ix: number, iz: number, byteOff: number, isU16 = false) => {
    const off = (iz * BAKE_SIDE + ix) * 5 + byteOff;
    return isU16 ? dv.getUint16(off, true) : dv.getUint8(off);
  };
  const bilerp = (byteOff: number, isU16 = false) => {
    const a = read(x0, z0, byteOff, isU16);
    const b = read(x1, z0, byteOff, isU16);
    const c = read(x0, z1, byteOff, isU16);
    const d = read(x1, z1, byteOff, isU16);
    return (a * (1 - tx) + b * tx) * (1 - tz) + (c * (1 - tx) + d * tx) * tz;
  };

  return {
    h: H_MIN + (bilerp(0, true) / 65535) * (H_MAX - H_MIN),
    gw: bilerp(2) / 255,
    tone: 0.5 + (bilerp(3) / 255) * 0.8,
    ao: 0.5 + (bilerp(4) / 255) * 0.65,
  };
}

function loadTerrainTex(url: string, srgb: boolean) {
  const tex = new TextureLoader().load(url);
  tex.wrapS = RepeatWrapping;
  tex.wrapT = RepeatWrapping;
  tex.colorSpace = srgb ? SRGBColorSpace : LinearSRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

/**
 * Smooth high-res displaced terrain with world-space triplanar PBR blending:
 * Poly Haven meadow ground, Ganges river pebbles along the wet shoreline,
 * alpine granite/cliff rock with sedimentary strata on steep slopes, and wind-swept snow.
 * Reads pre-baked /data/terrain_260.bin (~3 ms build vs ~500 ms synchronous fbm() on mount).
 */
export function Terrain() {
  const tier = useExperience((s) => s.tier);
  const seg = TIER[tier].terrainSeg;
  const [geometry, setGeometry] = useState<PlaneGeometry | null>(null);

  useEffect(() => {
    let alive = true;
    loadTerrainBake()
      .then((dv) => {
        if (!alive) return;
        const g = new PlaneGeometry(SIZE_X, SIZE_Z, seg, seg);
        g.rotateX(-Math.PI / 2);
        g.translate(0, 0, CENTER_Z);
        const pos = g.attributes.position;
        const grass = new Float32Array(pos.count);
        const tone = new Float32Array(pos.count);
        const ao = new Float32Array(pos.count);
        const side = seg + 1;

        for (let j = 0; j < side; j++) {
          const v = j / seg;
          for (let i = 0; i < side; i++) {
            const idx = j * side + i;
            const s = sampleBake(dv, i / seg, v);
            pos.setY(idx, s.h);
            grass[idx] = s.gw;
            tone[idx] = s.tone;
            ao[idx] = s.ao;
          }
        }

        g.setAttribute("aGrass", new BufferAttribute(grass, 1));
        g.setAttribute("aTone", new BufferAttribute(tone, 1));
        g.setAttribute("aAO", new BufferAttribute(ao, 1));
        g.computeVertexNormals();
        g.computeBoundingSphere();
        setGeometry(g);
      })
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, [seg]);

  useEffect(() => () => { geometry?.dispose(); }, [geometry]);

  const { material, textures } = useMemo(() => {
    const texRock = loadTerrainTex("/textures/rock/albedo.webp", true);
    const texCliff = loadTerrainTex("/textures/cliff/albedo.webp", true);
    const texMeadow = loadTerrainTex("/textures/meadow/albedo.webp", true);
    const texPebbles = loadTerrainTex("/textures/pebbles/albedo.webp", true);
    const texRockNorm = loadTerrainTex("/textures/rock/normal.webp", false);
    const texCliffNorm = loadTerrainTex("/textures/cliff/normal.webp", false);
    const texMeadowNorm = loadTerrainTex("/textures/meadow/normal.webp", false);
    const texPebblesNorm = loadTerrainTex("/textures/pebbles/normal.webp", false);
    const texCliffRough = loadTerrainTex("/textures/cliff/rough.webp", false);

    const uniforms = {
      uGrass: { value: new Color("#7fa257") },
      uSnow: { value: new Color("#eef3f6") },
      uRockTex: { value: texRock },
      uCliffTex: { value: texCliff },
      uMeadowTex: { value: texMeadow },
      uPebbleTex: { value: texPebbles },
      uRockNorm: { value: texRockNorm },
      uCliffNorm: { value: texCliffNorm },
      uMeadowNorm: { value: texMeadowNorm },
      uPebbleNorm: { value: texPebblesNorm },
      uCliffRough: { value: texCliffRough },
      uSnowLine: { value: 152 },
    };

    const m = new MeshStandardMaterial({
      color: new Color("#ffffff"),
      flatShading: false,
      roughness: 0.94,
      metalness: 0.0,
      envMapIntensity: 0.45,
    });

    m.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, uniforms);
      shader.vertexShader = shader.vertexShader
        .replace(
          "#include <common>",
          `#include <common>
attribute float aGrass;
attribute float aTone;
attribute float aAO;
varying float vGrass;
varying float vTone;
varying float vAO;
varying vec3 vWorldPos;
varying vec3 vWorldNorm;`,
        )
        .replace(
          "#include <begin_vertex>",
          `#include <begin_vertex>
vGrass = aGrass;
vTone = aTone;
vAO = aAO;
vec4 wp4 = modelMatrix * vec4(transformed, 1.0);
vWorldPos = wp4.xyz;
vWorldNorm = normalize(mat3(modelMatrix) * objectNormal);`,
        );

      shader.fragmentShader = shader.fragmentShader
        .replace(
          "#include <common>",
          `#include <common>
uniform vec3 uGrass;
uniform vec3 uSnow;
uniform sampler2D uRockTex;
uniform sampler2D uCliffTex;
uniform sampler2D uMeadowTex;
uniform sampler2D uPebbleTex;
uniform sampler2D uRockNorm;
uniform sampler2D uCliffNorm;
uniform sampler2D uMeadowNorm;
uniform sampler2D uPebbleNorm;
uniform sampler2D uCliffRough;
uniform float uSnowLine;
varying float vGrass;
varying float vTone;
varying float vAO;
varying vec3 vWorldPos;
varying vec3 vWorldNorm;

float tHash(vec2 p) {
  return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
}
float tNoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(tHash(i), tHash(i + vec2(1.0, 0.0)), f.x),
    mix(tHash(i + vec2(0.0, 1.0)), tHash(i + vec2(1.0, 1.0)), f.x),
    f.y
  );
}
vec3 triplanar(sampler2D tex, vec3 p, vec3 n, float scale) {
  vec3 w = abs(n);
  w = pow(max(w, vec3(0.001)), vec3(3.5));
  w /= (w.x + w.y + w.z);
  vec3 tx = texture2D(tex, p.zy * scale).rgb;
  vec3 ty = texture2D(tex, p.xz * scale).rgb;
  vec3 tz = texture2D(tex, p.xy * scale).rgb;
  return tx * w.x + ty * w.y + tz * w.z;
}
// Whiteout-style world-space triplanar normal perturbation (zero tangent seams on steep cliffs)
vec3 triplanarNormal(sampler2D tex, vec3 p, vec3 n, float scale, float strength) {
  vec3 w = abs(n);
  w = pow(max(w, vec3(0.001)), vec3(3.5));
  w /= (w.x + w.y + w.z);
  vec2 tx = (texture2D(tex, p.zy * scale).xy * 2.0 - 1.0) * strength;
  vec2 ty = (texture2D(tex, p.xz * scale).xy * 2.0 - 1.0) * strength;
  vec2 tz = (texture2D(tex, p.xy * scale).xy * 2.0 - 1.0) * strength;
  vec3 nx = vec3(n.x, n.y + tx.y, n.z + tx.x);
  vec3 ny = vec3(n.x + ty.x, n.y, n.z + ty.y);
  vec3 nz = vec3(n.x + tz.x, n.y + tz.y, n.z);
  return normalize(nx * w.x + ny * w.y + nz * w.z);
}`,
        )
        .replace(
          "#include <color_fragment>",
          `#include <color_fragment>
vec3 wp = vWorldPos;
vec3 wn = normalize(vWorldNorm);
float h = wp.y;
float upness = clamp(wn.y, 0.0, 1.0);
float macroN = tNoise(wp.xz * 0.011);
float midN = tNoise(wp.xz * 0.048 + 7.3);
float fineN = tNoise(wp.xz * 0.22 - 3.1);

// Dual-scale rock & cliff triplanar (eliminates tiling on wide mountain faces)
vec3 rockNear = triplanar(uRockTex, wp, wn, 0.055);
vec3 rockFar = triplanar(uRockTex, wp + vec3(19.0, 0.0, 31.0), wn, 0.012);
vec3 rockBase = mix(rockNear, rockFar, 0.42);
// Desaturate mossy warm tones slightly at high altitude to cool Himalayan slate/granite
float rockLum = dot(rockBase, vec3(0.299, 0.587, 0.114));
float highMask = smoothstep(52.0, 145.0, h);
rockBase = mix(rockBase, vec3(rockLum) * vec3(0.86, 0.90, 0.96), highMask * 0.65);

// Stratified cliff faces on steep slopes
vec3 cliffNear = triplanar(uCliffTex, wp, wn, 0.042);
vec3 cliffFar = triplanar(uCliffTex, wp + vec3(11.0, 5.0, 23.0), wn, 0.011);
vec3 cliffTex = mix(cliffNear, cliffFar, 0.38);
float cliffLum = dot(cliffTex, vec3(0.299, 0.587, 0.114));
// Cool sandstone cliff toward weathered grey-brown alpine rock
vec3 alpineCliff = mix(cliffTex * vec3(0.76, 0.78, 0.80), vec3(cliffLum) * vec3(0.82, 0.84, 0.90), 0.58);
float strata = 0.82 + 0.18 * sin(h * 0.48 + macroN * 6.5 + midN * 2.2);
float steepMask = smoothstep(0.92, 0.56, upness);
vec3 stoneCol = mix(rockBase, alpineCliff * strata, steepMask * 0.78);
stoneCol *= (0.86 + 0.24 * midN);

// Meadow ground: Poly Haven forest ground micro-detail tinted by live seasonal grass
vec3 mNear = texture2D(uMeadowTex, wp.xz * 0.12).rgb;
vec3 mFar = texture2D(uMeadowTex, wp.xz * 0.024 + vec2(0.37, 0.71)).rgb;
vec3 meadowDetail = mix(mNear, mFar, 0.46);
float mLum = dot(meadowDetail, vec3(0.299, 0.587, 0.114));
// Blend organic twigs/soil contrast into seasonal grass color so seasons read vibrantly
vec3 grassCol = uGrass * vTone * (0.76 + mLum * 0.62);
grassCol = mix(grassCol, meadowDetail * vec3(0.92, 0.98, 0.82), 0.18 + (1.0 - upness) * 0.15);
// Subtle dry-earth / moss patches
grassCol *= (0.88 + 0.22 * macroN);
float gw = clamp(vGrass + (midN - 0.5) * 0.18 * step(0.05, vGrass), 0.0, 1.0);
vec3 landCol = mix(stoneCol, grassCol, gw);

// Shoreline Ganges river pebbles + wet darkening near waterline
vec3 pNear = texture2D(uPebbleTex, wp.xz * 0.28).rgb;
vec3 pFar = texture2D(uPebbleTex, wp.xz * 0.075 + vec2(0.21, 0.43)).rgb;
vec3 pebbleCol = mix(pNear, pFar, 0.42);
float shoreMask = 1.0 - smoothstep(0.45, 2.05, h);
float wetMask = 1.0 - smoothstep(-0.35, 0.62, h);
pebbleCol = mix(pebbleCol * vec3(0.95, 0.92, 0.86), pebbleCol * vec3(0.46, 0.48, 0.44), wetMask);
landCol = mix(landCol, pebbleCol, shoreMask * (0.94 - smoothstep(0.5, 1.8, h) * 0.35));

// Wind-swept alpine snow on upper peaks (clings to shelves, leaves steep rock ribs exposed)
float snowNoise = macroN * 26.0 + midN * 14.0 + fineN * 6.0;
float snowAlt = smoothstep(uSnowLine - 18.0, uSnowLine + 34.0, h + snowNoise);
float snowSlope = smoothstep(0.38, 0.72, upness + (midN - 0.5) * 0.18);
float snowMask = clamp(snowAlt * snowSlope, 0.0, 1.0);
// Soft cool blue hue in crevices, bright neutral sun-catching snow
vec3 snowCol = uSnow * (0.94 + 0.08 * fineN);
landCol = mix(landCol, snowCol, snowMask);

// Apply macro cavity ambient occlusion
diffuseColor.rgb = landCol * vAO;

// Micro-relief normal perturbation using Poly Haven normal maps (rock, cliff, meadow, pebbles)
float camDistT = distance(cameraPosition, wp);
float normFade = 1.0 - smoothstep(140.0, 620.0, camDistT);
vec3 stoneN = mix(
  triplanarNormal(uRockNorm, wp, wn, 0.055, 0.85),
  triplanarNormal(uCliffNorm, wp, wn, 0.042, 1.05),
  steepMask * 0.78
);
vec2 mN2 = (texture2D(uMeadowNorm, wp.xz * 0.12).xy * 2.0 - 1.0) * 0.65;
vec3 meadowN = normalize(vec3(wn.x + mN2.x, wn.y, wn.z + mN2.y));
vec2 pN2 = (texture2D(uPebbleNorm, wp.xz * 0.28).xy * 2.0 - 1.0) * mix(0.9, 0.55, wetMask);
vec3 pebbleN = normalize(vec3(wn.x + pN2.x, wn.y, wn.z + pN2.y));
vec3 landN = mix(stoneN, meadowN, gw);
landN = mix(landN, pebbleN, shoreMask * (0.94 - smoothstep(0.5, 1.8, h) * 0.35));
landN = mix(landN, wn, snowMask * 0.68);
vec3 tWorldNormOut = normalize(mix(wn, landN, normFade));
float tRockRough = triplanar(uCliffRough, wp, wn, 0.045).g;`,
        )
        .replace(
          "#include <roughnessmap_fragment>",
          `#include <roughnessmap_fragment>
float wetR = 1.0 - smoothstep(-0.15, 0.65, vWorldPos.y);
float baseTerrainR = mix(clamp(0.55 + tRockRough * 0.42, 0.58, 0.96), 0.94, vGrass);
roughnessFactor = mix(baseTerrainR, 0.28, wetR * 0.9);
float snR = smoothstep(uSnowLine - 10.0, uSnowLine + 30.0, vWorldPos.y);
roughnessFactor = mix(roughnessFactor, 0.64, snR * clamp(vWorldNorm.y, 0.0, 1.0) * 0.72);`,
        )
        .replace(
          "#include <normal_fragment_maps>",
          `#include <normal_fragment_maps>
normal = normalize((viewMatrix * vec4(tWorldNormOut, 0.0)).xyz);`,
        );
    };

    m.userData.uniforms = uniforms;
    return {
      material: m,
      textures: [
        texRock,
        texCliff,
        texMeadow,
        texPebbles,
        texRockNorm,
        texCliffNorm,
        texMeadowNorm,
        texPebblesNorm,
        texCliffRough,
      ],
    };
  }, []);

  useEffect(() => {
    return () => {
      textures.forEach((t) => t.dispose());
      material.dispose();
    };
  }, [material, textures]);

  useFrame(() => {
    material.userData.uniforms.uGrass.value.copy(atmo.grass);
    // Lower the snow line subtly in winter, raise in warm summer
    const baseSnow = 154;
    const isCold = Math.max(0, 1 - atmo.grass.g * 1.15);
    material.userData.uniforms.uSnowLine.value = baseSnow - isCold * 34;
    material.userData.uniforms.uSnow.value.copy(atmo.skyHorizon).lerp(SNOW_TINT, 0.78);
  });

  if (!geometry) return null;
  return <mesh geometry={geometry} material={material} receiveShadow />;
}
