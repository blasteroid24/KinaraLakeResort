import {
  CanvasTexture,
  Color,
  DoubleSide,
  LinearSRGBColorSpace,
  MeshStandardMaterial,
  RepeatWrapping,
  SRGBColorSpace,
  Texture,
  TextureLoader,
} from "three";

const loader = new TextureLoader();
const texCache = new Map<string, Texture>();

function loadTex(path: string, srgb: boolean, repeat = 1): Texture {
  const key = `${path}:${srgb ? 1 : 0}:${repeat}`;
  let tex = texCache.get(key);
  if (tex) return tex;
  tex = loader.load(path);
  tex.wrapS = RepeatWrapping;
  tex.wrapT = RepeatWrapping;
  tex.repeat.set(repeat, repeat);
  tex.colorSpace = srgb ? SRGBColorSpace : LinearSRGBColorSpace;
  tex.anisotropy = 4;
  texCache.set(key, tex);
  return tex;
}

function pbrSet(
  folder: string,
  colorHex: string,
  opts: {
    roughness?: number;
    metalness?: number;
    normalScale?: number;
    repeat?: number;
    bump?: boolean;
  } = {},
) {
  const base = `/textures/${folder}`;
  const r = opts.repeat ?? 1;
  const mat = new MeshStandardMaterial({
    color: new Color(colorHex),
    map: loadTex(`${base}/albedo.webp`, true, r),
    normalMap: loadTex(`${base}/normal.webp`, false, r),
    roughnessMap: loadTex(`${base}/rough.webp`, false, r),
    roughness: opts.roughness ?? 1.0,
    metalness: opts.metalness ?? 0.0,
    envMapIntensity: 0.9,
  });
  if (opts.normalScale !== undefined) {
    mat.normalScale.set(opts.normalScale, opts.normalScale);
  }
  return mat;
}

const WARM = new Color("#ffb45e");

/** Subtle world-space weathering patina (rain streaks, alpine lichen, tonal drift; zero extra samplers). */
function applyWeathering(
  mat: MeshStandardMaterial,
  opts: { streak?: number; moss?: number; drift?: number; mossColor?: string },
) {
  const streakAmt = opts.streak ?? 0.08;
  const mossAmt = opts.moss ?? 0.08;
  const driftAmt = opts.drift ?? 0.07;
  const mossCol = new Color(opts.mossColor ?? "#425438");

  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uPatStreak = { value: streakAmt };
    shader.uniforms.uPatMoss = { value: mossAmt };
    shader.uniforms.uPatDrift = { value: driftAmt };
    shader.uniforms.uPatMossCol = { value: mossCol };

    shader.vertexShader = shader.vertexShader
      .replace(
        "#include <common>",
        `#include <common>
varying vec3 vPatPos;
varying vec3 vPatNorm;`,
      )
      .replace(
        "#include <begin_vertex>",
        `#include <begin_vertex>
vec4 patWp = modelMatrix * vec4(transformed, 1.0);
vPatPos = patWp.xyz;
vPatNorm = normalize(mat3(modelMatrix) * objectNormal);`,
      );

    shader.fragmentShader = shader.fragmentShader
      .replace(
        "#include <common>",
        `#include <common>
uniform float uPatStreak;
uniform float uPatMoss;
uniform float uPatDrift;
uniform vec3 uPatMossCol;
varying vec3 vPatPos;
varying vec3 vPatNorm;
float patHash(vec2 p) {
  return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
}
float patNoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(patHash(i), patHash(i + vec2(1.0, 0.0)), f.x),
    mix(patHash(i + vec2(0.0, 1.0)), patHash(i + vec2(1.0, 1.0)), f.x),
    f.y
  );
}`,
      )
      .replace(
        "#include <color_fragment>",
        `#include <color_fragment>
vec3 pn = normalize(vPatNorm);
float macro = patNoise(vPatPos.xz * 0.24 + vPatPos.y * 0.12);
float fine = patNoise(vPatPos.xz * 1.15 - vPatPos.y * 0.85);
// Broad tonal drift breaks up uniform CG expanses across roofs & walls
diffuseColor.rgb *= (1.0 + (macro - 0.5) * uPatDrift * 2.0);
// Vertical rain-streak weathering on exterior walls
float wallMask = smoothstep(0.65, 0.18, abs(pn.y));
float streak = patNoise(vec2((vPatPos.x + vPatPos.z) * 1.85, vPatPos.y * 0.22));
float streakDark = smoothstep(0.38, 0.82, streak) * (0.45 + 0.55 * fine);
diffuseColor.rgb *= (1.0 - streakDark * uPatStreak * wallMask);
// Subtle alpine moss / lichen clinging to upward-facing slates, thatch & stone ledges
float upMask = smoothstep(0.28, 0.82, pn.y);
float mossMask = smoothstep(0.46, 0.84, macro * 0.65 + fine * 0.35) * upMask;
diffuseColor.rgb = mix(diffuseColor.rgb, uPatMossCol * (0.72 + 0.45 * fine), mossMask * uPatMoss);`,
      );
  };
  mat.customProgramCacheKey = () => `pat-${streakAmt}-${mossAmt}-${driftAmt}`;
}

export interface KinaraMaterialLibrary {
  all: Record<string, MeshStandardMaterial>;
  windowGlow: MeshStandardMaterial;
  glass: MeshStandardMaterial;
  lanternGlow: MeshStandardMaterial;
  intShade: MeshStandardMaterial;
  intEmber: MeshStandardMaterial;
  intPalette: {
    lining: MeshStandardMaterial;
    ceiling: MeshStandardMaterial;
    wood: MeshStandardMaterial;
    linen: MeshStandardMaterial;
    throw: MeshStandardMaterial;
    rug: MeshStandardMaterial;
    cushion: MeshStandardMaterial;
  };
}

function makeFabricMaps(kind: "linen" | "rug"): { normalMap: Texture; roughnessMap: Texture } | null {
  if (typeof document === "undefined") return null;
  const size = 256;
  const nCanvas = document.createElement("canvas");
  const rCanvas = document.createElement("canvas");
  nCanvas.width = rCanvas.width = size;
  nCanvas.height = rCanvas.height = size;
  const nCtx = nCanvas.getContext("2d");
  const rCtx = rCanvas.getContext("2d");
  if (!nCtx || !rCtx) return null;

  const nImg = nCtx.createImageData(size, size);
  const rImg = rCtx.createImageData(size, size);
  const step = kind === "linen" ? 4 : 6;

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const idx = (y * size + x) * 4;
      const cellX = Math.floor(x / step);
      const cellY = Math.floor(y / step);
      const over = (cellX + cellY) % 2 === 0;
      const u = ((x % step) + 0.5) / step;
      const v = ((y % step) + 0.5) / step;
      const jitter = Math.sin(cellX * 12.9898 + cellY * 78.233) * 0.5 + 0.5;

      // Crosshatch normal slope for crisp woven linen / knotted wool pile
      const sx = over ? Math.cos(u * Math.PI) * 0.34 : (Math.sin(v * Math.PI) * 0.08);
      const sy = over ? (Math.sin(u * Math.PI) * 0.08) : Math.cos(v * Math.PI) * 0.34;
      const nx = (sx * (kind === "rug" ? 1.5 : 1.0)) * 0.5 + 0.5;
      const ny = (sy * (kind === "rug" ? 1.5 : 1.0)) * 0.5 + 0.5;
      nImg.data[idx] = Math.round(nx * 255);
      nImg.data[idx + 1] = Math.round(ny * 255);
      nImg.data[idx + 2] = 244;
      nImg.data[idx + 3] = 255;

      const rough = kind === "rug"
        ? 0.84 + 0.14 * jitter
        : 0.78 + 0.18 * (over ? 0.65 + 0.35 * jitter : 0.3 + 0.4 * jitter);
      const rv = Math.round(Math.min(1, rough) * 255);
      rImg.data[idx] = rv;
      rImg.data[idx + 1] = rv;
      rImg.data[idx + 2] = rv;
      rImg.data[idx + 3] = 255;
    }
  }
  nCtx.putImageData(nImg, 0, 0);
  rCtx.putImageData(rImg, 0, 0);

  const normalMap = new CanvasTexture(nCanvas);
  const roughnessMap = new CanvasTexture(rCanvas);
  const rep = kind === "linen" ? 6 : 4;
  [normalMap, roughnessMap].forEach((t) => {
    t.wrapS = RepeatWrapping;
    t.wrapT = RepeatWrapping;
    t.repeat.set(rep, rep);
    t.colorSpace = LinearSRGBColorSpace;
    t.anisotropy = 4;
  });
  return { normalMap, roughnessMap };
}

let cachedLib: KinaraMaterialLibrary | null = null;

/**
 * Shared PBR material library backed by optimized 1K/768px Poly Haven texture sets
 * in `public/textures/`. Every building and interior GLB reuses these single material
 * instances so the entire estate merges down to ~12 draw calls.
 */
export function getKinaraMaterials(): KinaraMaterialLibrary {
  if (cachedLib) return cachedLib;

  const timber = pbrSet("wood_planks", "#d9b995", {
    roughness: 0.95,
    normalScale: 0.85,
  });
  applyWeathering(timber, { streak: 0.09, moss: 0.05, drift: 0.09 });
  const timberDark = pbrSet("dark_wooden_planks", "#a08670", {
    roughness: 0.98,
    normalScale: 0.9,
  });
  applyWeathering(timberDark, { streak: 0.08, moss: 0.06, drift: 0.08 });
  const oakFloor = pbrSet("wooden_floor_02", "#e5ccb0", {
    roughness: 0.72,
    normalScale: 0.7,
  });
  const roofSlate = pbrSet("roof_slates_03", "#8d9aa0", {
    roughness: 0.9,
    metalness: 0.08,
    normalScale: 1.15,
  });
  applyWeathering(roofSlate, { streak: 0.06, moss: 0.14, drift: 0.11, mossColor: "#48593c" });
  const roofThatch = pbrSet("reed_roof_04", "#e3c893", {
    roughness: 1.0,
    normalScale: 1.35,
  });
  applyWeathering(roofThatch, { streak: 0.07, moss: 0.16, drift: 0.12, mossColor: "#4a5430" });
  const stone = pbrSet("stone_wall_05", "#c8c2b7", {
    roughness: 1.0,
    normalScale: 1.25,
  });
  applyWeathering(stone, { streak: 0.11, moss: 0.17, drift: 0.1, mossColor: "#435337" });
  const plaster = pbrSet("plastered_wall_02", "#f5efe3", {
    roughness: 0.96,
    normalScale: 0.55,
  });
  applyWeathering(plaster, { streak: 0.11, moss: 0.04, drift: 0.06, mossColor: "#636b58" });

  const steelBlack = new MeshStandardMaterial({
    color: new Color("#1c2023"),
    roughness: 0.36,
    metalness: 0.8,
    envMapIntensity: 1.2,
  });

  const brass = new MeshStandardMaterial({
    color: new Color("#cfa054"),
    roughness: 0.24,
    metalness: 0.9,
    envMapIntensity: 1.4,
  });

  const glass = new MeshStandardMaterial({
    color: new Color("#9ec1c6"),
    roughness: 0.06,
    metalness: 0.12,
    transparent: true,
    opacity: 0.18,
    depthWrite: false,
    side: DoubleSide,
    emissive: WARM.clone(),
    emissiveIntensity: 0,
    envMapIntensity: 1.5,
  });

  const windowGlow = new MeshStandardMaterial({
    color: new Color("#2b2824"),
    roughness: 0.25,
    metalness: 0.05,
    emissive: WARM.clone(),
    emissiveIntensity: 0.08,
  });

  const lanternGlow = new MeshStandardMaterial({
    color: new Color("#ffdf9e"),
    roughness: 0.2,
    emissive: new Color("#ffaa42"),
    emissiveIntensity: 0.35,
  });

  // Interior palette-blended materials (smoothly lerped in Interiors.tsx)
  const intLining = pbrSet("plastered_wall_02", "#b98f66", {
    roughness: 0.92,
    normalScale: 0.35,
  });
  const intCeiling = pbrSet("wood_planks", "#a47b55", {
    roughness: 0.88,
    normalScale: 0.55,
  });
  const intWood = pbrSet("wooden_floor_02", "#86603f", {
    roughness: 0.72,
    normalScale: 0.55,
  });
  const linenMaps = makeFabricMaps("linen");
  const rugMaps = makeFabricMaps("rug");

  const intLinen = new MeshStandardMaterial({
    color: new Color("#f4f1ea"),
    metalness: 0,
    ...(linenMaps ? { normalMap: linenMaps.normalMap, roughnessMap: linenMaps.roughnessMap, roughness: 1.0 } : { roughness: 0.92 }),
  });
  intLinen.normalScale.set(0.45, 0.45);
  const intThrow = new MeshStandardMaterial({
    color: new Color("#2f6b67"),
    metalness: 0,
    ...(linenMaps ? { normalMap: linenMaps.normalMap, roughnessMap: linenMaps.roughnessMap, roughness: 1.0 } : { roughness: 0.95 }),
  });
  intThrow.normalScale.set(0.65, 0.65);
  const intRug = new MeshStandardMaterial({
    color: new Color("#d8cbb2"),
    roughness: 1.0,
    metalness: 0,
    ...(rugMaps ? { normalMap: rugMaps.normalMap, roughnessMap: rugMaps.roughnessMap } : {}),
  });
  intRug.normalScale.set(0.95, 0.95);
  const intCushion = new MeshStandardMaterial({
    color: new Color("#9fb7b3"),
    metalness: 0,
    ...(linenMaps ? { normalMap: linenMaps.normalMap, roughnessMap: linenMaps.roughnessMap, roughness: 1.0 } : { roughness: 0.92 }),
  });
  intCushion.normalScale.set(0.55, 0.55);
  const intShade = new MeshStandardMaterial({
    color: new Color("#f7ebd0"),
    roughness: 0.65,
    emissive: new Color("#ffcf8a"),
    emissiveIntensity: 0.65,
  });
  const intCeramic = new MeshStandardMaterial({
    color: new Color("#f5f3ee"),
    roughness: 0.2,
    metalness: 0.02,
    envMapIntensity: 1.2,
  });
  const intEmber = new MeshStandardMaterial({
    color: new Color("#3a1a0c"),
    roughness: 0.9,
    emissive: new Color("#ff7426"),
    emissiveIntensity: 2.2,
  });

  const all: Record<string, MeshStandardMaterial> = {
    mat_timber: timber,
    mat_timber_dark: timberDark,
    mat_oak_floor: oakFloor,
    mat_roof_slate: roofSlate,
    mat_roof_thatch: roofThatch,
    mat_stone: stone,
    mat_plaster: plaster,
    mat_steel_black: steelBlack,
    mat_brass: brass,
    mat_glass: glass,
    mat_window_glow: windowGlow,
    mat_lantern_glow: lanternGlow,
    mat_int_lining: intLining,
    mat_int_ceiling: intCeiling,
    mat_int_wood: intWood,
    mat_int_linen: intLinen,
    mat_int_throw: intThrow,
    mat_int_rug: intRug,
    mat_int_cushion: intCushion,
    mat_int_shade: intShade,
    mat_int_ceramic: intCeramic,
    mat_int_ember: intEmber,
  };

  cachedLib = {
    all,
    windowGlow,
    glass,
    lanternGlow,
    intShade,
    intEmber,
    intPalette: {
      lining: intLining,
      ceiling: intCeiling,
      wood: intWood,
      linen: intLinen,
      throw: intThrow,
      rug: intRug,
      cushion: intCushion,
    },
  };
  return cachedLib;
}
