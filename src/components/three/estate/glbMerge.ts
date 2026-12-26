import { BufferAttribute, BufferGeometry, Matrix4, Mesh, Object3D } from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

/** Converts any quantized/typed attribute (from Meshopt / KHR_mesh_quantization) into plain Float32. */
function toFloat32Attribute(attr: BufferAttribute): BufferAttribute {
  if (attr.array instanceof Float32Array && !attr.normalized) return attr;
  const itemSize = attr.itemSize;
  const count = attr.count;
  const out = new Float32Array(count * itemSize);
  for (let i = 0; i < count; i++) {
    out[i * itemSize] = attr.getX(i);
    if (itemSize >= 2) out[i * itemSize + 1] = attr.getY(i);
    if (itemSize >= 3) out[i * itemSize + 2] = attr.getZ(i);
    if (itemSize >= 4) out[i * itemSize + 3] = attr.getW(i);
  }
  return new BufferAttribute(out, itemSize, false);
}

/**
 * Extracts and normalizes a BufferGeometry for safe merging across GLB primitives:
 * non-indexed, dequantized to Float32, keeping only position/normal/uv attributes.
 */
function normalizeGeo(src: BufferGeometry, matrix: Matrix4): BufferGeometry {
  const g = src.index ? src.toNonIndexed() : src.clone();
  for (const attr of Object.keys(g.attributes)) {
    if (attr !== "position" && attr !== "normal" && attr !== "uv") {
      g.deleteAttribute(attr);
    } else {
      const a = g.getAttribute(attr);
      if (a instanceof BufferAttribute && (!(a.array instanceof Float32Array) || a.normalized)) {
        g.setAttribute(attr, toFloat32Attribute(a));
      }
    }
  }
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
    const merged = mergeGeometries(list, false);
    if (merged) {
      merged.computeBoundingSphere();
      out.set(matName, merged);
    }
    for (const g of list) g.dispose();
  }
  return out;
}
