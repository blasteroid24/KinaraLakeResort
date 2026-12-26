import type { QualityTier } from "@/store/experience";

/**
 * Asset delivery helpers with no three.js import, so the page shell can start downloading what the
 * opening shot needs while the (large) scene chunk is still on its way.
 */

let small = false;

/** Phones and low-tier devices get the 512 px texture set and the 192-segment terrain. */
export function initAssets(tier: QualityTier) {
  small = tier === "low" || (tier === "medium" && window.matchMedia("(pointer: coarse)").matches);
}

/** "/textures/rock/albedo.webp" → "/textures-sm/rock/albedo.webp" on small devices. */
export const texturePath = (path: string) =>
  small ? path.replace("/textures/", "/textures-sm/") : path;

// Outstanding downloads. A scene layer stays hidden until everything it asked for has settled.
const pending = new Set<Promise<unknown>>();

export function trackPending<T>(p: Promise<T>): Promise<T> {
  const settled: Promise<unknown> = p.then(
    () => pending.delete(settled),
    () => pending.delete(settled),
  );
  pending.add(settled);
  return p;
}

export async function assetsSettled() {
  while (pending.size) await Promise.all(pending);
}

const packed = new Map<string, Promise<Uint8Array | null>>();

/** Fetches and gunzips a `.dat` file. Resolves to null where that isn't supported (use the raw file). */
export function fetchPacked(url: string): Promise<Uint8Array | null> {
  let p = packed.get(url);
  if (!p) {
    p =
      typeof DecompressionStream === "undefined"
        ? Promise.resolve(null)
        : fetch(url)
            .then(async (r) => {
              if (!r.ok || !r.body) return null;
              const stream = r.body.pipeThrough(new DecompressionStream("gzip"));
              return new Uint8Array(await new Response(stream).arrayBuffer());
            })
            .catch(() => null);
    packed.set(url, p);
  }
  return p;
}

export const terrainSegments = () => (small ? 192 : 260);
export const terrainUrl = () => `/data/terrain_${terrainSegments()}.dat`;

/** Maps used in the opening shot; everything else streams in after the loader. */
const CORE_TEXTURES = [
  "/textures/rock/albedo.webp",
  "/textures/cliff/albedo.webp",
  "/textures/meadow/albedo.webp",
  "/textures/foliage/pine_bough.webp",
  "/textures/foliage/broad_leaf.webp",
  "/textures/bark/albedo.webp",
  "/textures/bark/normal.webp",
  "/textures/bark/rough.webp",
];

const images = new Map<string, HTMLImageElement>();

/** One shared <img> per file: preloading and every texture using it cost a single download. */
export function loadImage(url: string): HTMLImageElement {
  let img = images.get(url);
  if (!img) {
    img = new Image();
    img.crossOrigin = "anonymous";
    img.src = url;
    images.set(url, img);
  }
  return img;
}

export function preloadCore() {
  void fetchPacked(terrainUrl());
  CORE_TEXTURES.forEach((t) => loadImage(texturePath(t)));
}
