import { fetchPacked, terrainSegments, terrainUrl, trackPending } from "@/lib/assets";

export interface TerrainBake {
  seg: number;
  height: Uint16Array;
  /** Interleaved per vertex: grass, tone, cavity AO. */
  attrs: Uint8Array;
}

/** Undoes the plane split + 2D delta written by `scripts/bake-terrain.ts`. */
function unpack(src: Uint8Array, seg: number): TerrainBake {
  const side = seg + 1;
  const n = side * side;
  const height = new Uint16Array(n);
  const attrs = new Uint8Array(n * 3);
  for (let i = 0; i < n; i++) {
    const x = i % side;
    const l = x ? 1 : 0;
    const u = i >= side ? 1 : 0;
    // Typed arrays wrap modulo 2^16 / 2^8, exactly like the encoder's masks.
    height[i] =
      src[i] +
      (src[n + i] << 8) +
      (l ? height[i - 1] : 0) +
      (u ? height[i - side] : 0) -
      (l && u ? height[i - side - 1] : 0);
    for (let c = 0; c < 3; c++) {
      attrs[i * 3 + c] =
        src[n * (c + 2) + i] +
        (l ? attrs[(i - 1) * 3 + c] : 0) +
        (u ? attrs[(i - side) * 3 + c] : 0) -
        (l && u ? attrs[(i - side - 1) * 3 + c] : 0);
    }
  }
  return { seg, height, attrs };
}

async function loadRaw(): Promise<TerrainBake> {
  const dv = new DataView(await (await fetch("/data/terrain_260.bin")).arrayBuffer());
  const n = 261 * 261;
  const height = new Uint16Array(n);
  const attrs = new Uint8Array(n * 3);
  for (let i = 0; i < n; i++) {
    height[i] = dv.getUint16(i * 5, true);
    for (let c = 0; c < 3; c++) attrs[i * 3 + c] = dv.getUint8(i * 5 + 2 + c);
  }
  return { seg: 260, height, attrs };
}

let bake: Promise<TerrainBake> | null = null;

export function loadTerrainBake(): Promise<TerrainBake> {
  bake ??= trackPending(
    fetchPacked(terrainUrl()).then((packed) =>
      packed ? unpack(packed, terrainSegments()) : loadRaw(),
    ),
  );
  return bake;
}
