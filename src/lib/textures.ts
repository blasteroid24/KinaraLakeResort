import {
  LinearSRGBColorSpace,
  RepeatWrapping,
  SRGBColorSpace,
  TextureSource,
  Texture,
  type WebGLRenderer,
} from "three";
import { loadImage, texturePath, trackPending } from "@/lib/assets";

interface Entry {
  source: TextureSource<HTMLImageElement | null>;
  done: boolean;
  promise: Promise<void>;
  waiting: Set<Texture>;
}

const entries = new Map<string, Entry>();
const uploads: Texture[] = [];

function commit(tex: Texture) {
  tex.version++;
  uploads.push(tex);
}

/**
 * Loads a texture. Textures of the same file share one `Source` (one download, one GPU upload)
 * whatever their repeat, and images are decoded off the main thread before three sees them.
 */
export function loadTexture(
  path: string,
  opts: { srgb?: boolean; repeat?: number | false } = {},
): Texture {
  const url = texturePath(path);
  let entry = entries.get(url);
  if (!entry) {
    const e: Entry = {
      source: new TextureSource<HTMLImageElement | null>(null),
      done: false,
      promise: Promise.resolve(),
      waiting: new Set(),
    };
    const img = loadImage(url);
    e.promise = trackPending(
      img
        .decode()
        .then(() => {
          e.source.data = img;
          e.source.needsUpdate = true;
          e.done = true;
          e.waiting.forEach(commit);
          e.waiting.clear();
        })
        .catch(() => console.warn(`[kinara] texture failed: ${url}`)),
    );
    entries.set(url, e);
    entry = e;
  }

  const tex = new Texture();
  tex.source = entry.source;
  if (opts.repeat !== false) {
    tex.wrapS = tex.wrapT = RepeatWrapping;
    tex.repeat.setScalar(opts.repeat ?? 1);
  }
  tex.colorSpace = opts.srgb ? SRGBColorSpace : LinearSRGBColorSpace;
  tex.anisotropy = 4;
  if (entry.done) commit(tex);
  else entry.waiting.add(tex);
  return tex;
}

/** Resolves once the file behind `path` is decoded (or has failed). */
export const textureReady = (path: string) =>
  entries.get(texturePath(path))?.promise ?? Promise.resolve();

/** Uploads one waiting texture to the GPU. Returns false when there is nothing left to upload. */
export function uploadNext(gl: WebGLRenderer): boolean {
  const tex = uploads.shift();
  if (!tex) return false;
  gl.initTexture(tex);
  return true;
}
