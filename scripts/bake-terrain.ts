/**
 * Pre-bakes exact terrainHeight / grass / tone / cavity AO (261×261) and lake depth/shoreline
 * (256×256) into compact binary files so the browser avoids ~400,000+ synchronous fbm() calls
 * (~550 ms blocking main-thread time) on startup — zero visual loss.
 *
 * Run with: npx tsx scripts/bake-terrain.ts
 */
import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";
import { fbm } from "../src/lib/noise";
import { LAKE, terrainHeight, terrainSlope } from "../src/lib/terrain";

const OUT_DIR = path.join(process.cwd(), "public", "data");
fs.mkdirSync(OUT_DIR, { recursive: true });

// 1. Terrain 260×260 grid (261×261 vertices) matching Terrain.tsx exactly
const SIZE_X = 1300;
const SIZE_Z = 1300;
const CENTER_Z = -220;

// Height range [-32, +320] mapped to Uint16 (~0.0054 m precision)
const H_MIN = -32;
const H_MAX = 320;

/**
 * Splits the 5-byte records into planes and stores each as a 2D delta (value - left - up + up-left),
 * then gzips: ~45% smaller on the wire. Decoded by `src/lib/terrainBake.ts`.
 */
function packTerrain(buf: Buffer, side: number): Buffer {
  const n = side * side;
  const out = Buffer.alloc(n * 5);
  const delta = (at: (i: number) => number, i: number) => {
    const x = i % side;
    const left = x ? at(i - 1) : 0;
    const up = i >= side ? at(i - side) : 0;
    const upLeft = x && i >= side ? at(i - side - 1) : 0;
    return at(i) - left - up + upLeft;
  };
  for (let i = 0; i < n; i++) {
    const h = delta((k) => buf.readUInt16LE(k * 5), i) & 0xffff;
    out[i] = h & 255;
    out[n + i] = h >> 8;
    for (let c = 2; c < 5; c++) out[n * c + i] = delta((k) => buf[k * 5 + c], i) & 255;
  }
  return zlib.gzipSync(out, { level: 9 });
}

function bakeTerrain(SEG: number): Buffer {
  const SIDE = SEG + 1;
  const COUNT = SIDE * SIDE;
  const buf = Buffer.allocUnsafe(COUNT * 5); // 2B height + 1B grass + 1B tone + 1B ao

  for (let j = 0; j < SIDE; j++) {
    for (let i = 0; i < SIDE; i++) {
      const idx = j * SIDE + i;
      const x = (i / SEG - 0.5) * SIZE_X;
      // PlaneGeometry.rotateX(-PI/2) maps +Y_local (top row j=0) to -Z_world
      const z = (j / SEG - 0.5) * SIZE_Z + CENTER_Z;
      const h = terrainHeight(x, z);
      const slope = terrainSlope(x, z);

      let gw = 0;
      if (h >= 0.85) {
        gw =
          Math.max(0, Math.min(1, 1.55 - slope * 1.18)) *
          (1 - Math.min(1, Math.max(0, (h - 92) / 52))) *
          Math.min(1, (h - 0.85) / 1.45);
      }

      const tone =
        0.84 +
        fbm(x * 0.015 + 4, z * 0.015, 3) * 0.34 -
        Math.min(0.22, Math.max(0, h - 18) / 260);

      const d = 8.0;
      const avg =
        (terrainHeight(x + d, z) +
          terrainHeight(x - d, z) +
          terrainHeight(x, z + d) +
          terrainHeight(x, z - d)) *
        0.25;
      const cavity = Math.max(-1.0, Math.min(1.0, (h - avg) / 7.5));
      const ao = Math.max(0.58, Math.min(1.08, 0.92 + cavity * 0.16));

      const hU16 = Math.round(Math.max(0, Math.min(65535, ((h - H_MIN) / (H_MAX - H_MIN)) * 65535)));
      const off = idx * 5;
      buf.writeUInt16LE(hU16, off);
      buf.writeUInt8(Math.round(Math.max(0, Math.min(1, gw)) * 255), off + 2);
      buf.writeUInt8(Math.round(Math.max(0, Math.min(1, (tone - 0.5) / 0.8)) * 255), off + 3);
      buf.writeUInt8(Math.round(Math.max(0, Math.min(1, (ao - 0.5) / 0.65)) * 255), off + 4);
    }
  }
  return buf;
}

// 260 = high tier; 192 = medium/low. The raw .bin is the fallback for browsers without DecompressionStream.
for (const seg of [260, 192]) {
  const raw = bakeTerrain(seg);
  if (seg === 260) fs.writeFileSync(path.join(OUT_DIR, "terrain_260.bin"), raw);
  const packed = packTerrain(raw, seg + 1);
  fs.writeFileSync(path.join(OUT_DIR, `terrain_${seg}.dat`), packed);
  console.log(`terrain_${seg}: raw ${(raw.length / 1024).toFixed(1)} KB, packed ${(packed.length / 1024).toFixed(1)} KB`);
}

// 2. Lake depth & shoreline texture matching Lake.tsx exact bounds & encoding (256×256 × 2 bytes = 128 KB)
const LSIZE = 256;
const LAKE_W = LAKE.rx * 2.3 + 40;
const LAKE_D = LAKE.rz * 2.3 + 40;
const LAKE_MIN_X = -LAKE_W * 0.5;
const LAKE_MIN_Z = -LAKE_D * 0.5;
const MAX_DEPTH_M = 10;
const lbuf = Buffer.allocUnsafe(LSIZE * LSIZE * 2);

for (let iz = 0; iz < LSIZE; iz++) {
  const z = LAKE_MIN_Z + (iz / (LSIZE - 1)) * LAKE_D;
  for (let ix = 0; ix < LSIZE; ix++) {
    const x = LAKE_MIN_X + (ix / (LSIZE - 1)) * LAKE_W;
    const h = terrainHeight(x, z);
    const depth01 = Math.max(0, Math.min(1, -h / MAX_DEPTH_M));
    const shore01 = Math.max(0, Math.min(1, (h + 1.5) / 3.0));
    const off = (iz * LSIZE + ix) * 2;
    lbuf[off] = Math.round(depth01 * 255);
    lbuf[off + 1] = Math.round(shore01 * 255);
  }
}

const lPath = path.join(OUT_DIR, "lake_depth.bin");
fs.writeFileSync(lPath, lbuf);
console.log(`Wrote ${lPath} (${(lbuf.length / 1024).toFixed(1)} KB)`);
fs.writeFileSync(path.join(OUT_DIR, "lake_depth.dat"), zlib.gzipSync(lbuf, { level: 9 }));
