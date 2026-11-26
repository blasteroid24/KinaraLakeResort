import {
  BoxGeometry,
  BufferGeometry,
  CylinderGeometry,
  Euler,
  ExtrudeGeometry,
  Matrix4,
  Quaternion,
  Shape,
  Vector3,
} from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

export type MatKey =
  | "timber"
  | "timberDark"
  | "roofSlate"
  | "roofThatch"
  | "plaster"
  | "stone"
  | "glass"
  | "window"
  | "lantern"
  // interiors
  | "lining"
  | "ceiling"
  | "linen"
  | "throw"
  | "rug"
  | "shade"
  | "metal"
  | "ceramic"
  | "wood"
  | "cushion"
  | "ember";

type V3 = [number, number, number];

const UNIT_BOX = new BoxGeometry(1, 1, 1).toNonIndexed();
const UNIT_GABLE = (() => {
  const s = new Shape();
  s.moveTo(-0.5, 0);
  s.lineTo(0.5, 0);
  s.lineTo(0, 1);
  s.closePath();
  const g = new ExtrudeGeometry(s, { depth: 1, bevelEnabled: false });
  g.translate(0, 0, -0.5);
  return g.index ? g.toNonIndexed() : g;
})();
const cylCache = new Map<number, BufferGeometry>();
const unitCyl = (seg: number) => {
  let g = cylCache.get(seg);
  if (!g) {
    g = new CylinderGeometry(0.5, 0.5, 1, seg).toNonIndexed();
    cylCache.set(seg, g);
  }
  return g;
};

const m = new Matrix4();
const q = new Quaternion();
const e = new Euler();
const p = new Vector3();
const s = new Vector3();

/**
 * Procedural building kit. Every part is transformed into world space and bucketed by
 * material; `build()` merges each bucket into ONE geometry, so the whole estate renders in
 * a handful of draw calls. `frame()` pushes a local coordinate frame (position + yaw).
 */
export class Kit {
  private parts = new Map<MatKey, BufferGeometry[]>();
  private stack: Matrix4[] = [new Matrix4()];

  frame(pos: V3, rotY: number, fn: () => void) {
    const local = new Matrix4().compose(
      new Vector3(...pos),
      new Quaternion().setFromEuler(new Euler(0, rotY, 0)),
      new Vector3(1, 1, 1),
    );
    this.stack.push(this.stack[this.stack.length - 1].clone().multiply(local));
    fn();
    this.stack.pop();
  }

  private add(mat: MatKey, unit: BufferGeometry, pos: V3, rot: V3, scale: V3) {
    e.set(rot[0], rot[1], rot[2]);
    q.setFromEuler(e);
    m.compose(p.set(...pos), q, s.set(...scale));
    m.premultiply(this.stack[this.stack.length - 1]);
    const g = unit.clone().applyMatrix4(m);
    const list = this.parts.get(mat) ?? [];
    list.push(g);
    this.parts.set(mat, list);
  }

  box(mat: MatKey, size: V3, pos: V3, rot: V3 = [0, 0, 0]) {
    this.add(mat, UNIT_BOX, pos, rot, size);
  }

  /** Triangular gable: base `w` along local x, apex height `h`, thickness `d` along z. */
  gable(mat: MatKey, w: number, h: number, d: number, pos: V3, rotY = 0) {
    this.add(mat, UNIT_GABLE, pos, [0, rotY, 0], [w, h, d]);
  }

  cyl(mat: MatKey, radius: number, height: number, pos: V3, seg = 6, rot: V3 = [0, 0, 0]) {
    this.add(mat, unitCyl(seg), pos, rot, [radius * 2, height, radius * 2]);
  }

  /** Vertical post from y0 to y1. */
  post(mat: MatKey, x: number, z: number, y0: number, y1: number, t = 0.25) {
    this.box(mat, [t, y1 - y0, t], [x, (y0 + y1) / 2, z]);
  }

  /** Pitched roof: ridge along local x. Slabs meet over z = 0. */
  roof(mat: MatKey, w: number, d: number, baseY: number, pitch: number, overhang = 0.6, gableMat?: MatKey) {
    const half = d / 2 + overhang;
    const len = half / Math.cos(pitch);
    const rise = (d / 2) * Math.tan(pitch);
    const t = 0.28;
    for (const side of [-1, 1]) {
      this.box(
        mat,
        [w + overhang * 2, t, len],
        [0, baseY + rise / 2 - (overhang * Math.tan(pitch)) / 2 + t / 2, (side * half) / 2],
        [side * pitch, 0, 0],
      );
    }
    if (gableMat) {
      for (const side of [-1, 1]) this.gable(gableMat, d, rise, 0.2, [side * (w / 2 - 0.1), baseY, 0], Math.PI / 2);
    }
    return rise;
  }

  /** Simple railing along a local segment. */
  railing(mat: MatKey, a: [number, number], b: [number, number], y: number, h = 1, spacing = 1.2) {
    const dx = b[0] - a[0];
    const dz = b[1] - a[1];
    const len = Math.hypot(dx, dz);
    const n = Math.max(1, Math.round(len / spacing));
    for (let i = 0; i <= n; i++) {
      const t = i / n;
      this.post(mat, a[0] + dx * t, a[1] + dz * t, y, y + h, 0.12);
    }
    const ang = Math.atan2(dx, dz);
    this.box(mat, [0.12, 0.12, len], [(a[0] + b[0]) / 2, y + h, (a[1] + b[1]) / 2], [0, ang, 0]);
  }

  build(): Map<MatKey, BufferGeometry> {
    const out = new Map<MatKey, BufferGeometry>();
    for (const [k, list] of this.parts) {
      const merged = mergeGeometries(list, false);
      if (merged) {
        merged.computeBoundingSphere();
        out.set(k, merged);
      }
      list.forEach((g) => g.dispose());
    }
    this.parts.clear();
    return out;
  }
}
