import { BufferAttribute, BufferGeometry, InterleavedBufferAttribute, Matrix4, Mesh, Object3D } from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

type AnyAttribute = BufferAttribute | InterleavedBufferAttribute;

/** Copies a quantized and/or interleaved attribute (meshopt, KHR_mesh_quantization) into plain Float32. */
function toFloat32(attr: AnyAttribute): BufferAttribute {
  const { itemSize, count, normalized } = attr;
  const interleaved = attr instanceof InterleavedBufferAttribute;
  const src = interleaved ? attr.data.array : attr.array;
  const stride = interleaved ? attr.data.stride : itemSize;
  const offset = interleaved ? attr.offset : 0;
  const scale = !normalized || src instanceof Float32Array ? 1 : 1 / (2 ** (src.BYTES_PER_ELEMENT * 8 - (isSigned(src) ? 1 : 0)) - 1);
  const out = new Float32Array(count * itemSize);
  for (let i = 0, o = 0; i < count; i++) {
    const base = i * stride + offset;
    for (let k = 0; k < itemSize; k++) out[o++] = Math.max(src[base + k] * scale, scale === 1 ? -Infinity : -1);
  }
  return new BufferAttribute(out, itemSize, false);
}

const isSigned = (a: ArrayLike<number>) => a instanceof Int8Array || a instanceof Int16Array || a instanceof Int32Array;

/** Position/normal/uv as Float32 in world space. Keeps the index, so shared vertices stay shared. */
function normalizeGeo(src: BufferGeometry, matrix: Matrix4): BufferGeometry {
  const g = new BufferGeometry();
  for (const name of ["position", "normal", "uv"]) {
    const attr = src.getAttribute(name) as AnyAttribute | undefined;
    if (attr) g.setAttribute(name, toFloat32(attr));
  }
  if (src.index) g.setIndex(src.index);
  g.applyMatrix4(matrix);
  if (!g.attributes.normal) g.computeVertexNormals();
  return g;
}

/**
 * Collects geometry instances from multiple loaded GLTF scenes placed with custom
 * transforms, buckets them by semantic material name, and merges each bucket into
 * ONE draw call. Keeps the whole estate around ~12 draw calls total.
 */
export function mergeGltfPlacements(
  placements: { scene: Object3D; matrix: Matrix4 }[],
): Map<string, BufferGeometry> {
  const buckets = new Map<string, BufferGeometry[]>();
  const world = new Matrix4();

  for (const { scene, matrix } of placements) {
    scene.updateMatrixWorld(true);
    scene.traverse((obj) => {
      if (!(obj as Mesh).isMesh) return;
      const mesh = obj as Mesh;
      const mat = Array.isArray(mesh.material) ? mesh.material[0] : mesh.material;
      const matName = mat?.name?.replace(/\.\d+$/, "") || "mat_timber";
      world.multiplyMatrices(matrix, mesh.matrixWorld);
      const g = normalizeGeo(mesh.geometry, world);
      let list = buckets.get(matName);
      if (!list) {
        list = [];
        buckets.set(matName, list);
      }
      list.push(g);
    });
  }

  const out = new Map<string, BufferGeometry>();
  for (const [matName, list] of buckets) {
    // Only merge geometries sharing the same attribute set (guard missing UVs)
    const hasAllUv = list.every((g) => !!g.attributes.uv);
    if (!hasAllUv) {
      for (const g of list) g.deleteAttribute("uv");
    }
    // mergeGeometries needs all parts indexed, or none.
    const parts = list.every((g) => g.index) ? list : list.map((g) => (g.index ? g.toNonIndexed() : g));
    const merged = mergeGeometries(parts, false);
    if (merged) {
      merged.computeBoundingSphere();
      out.set(matName, merged);
    }
    for (const g of list) g.dispose();
  }
  return out;
}
