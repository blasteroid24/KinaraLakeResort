"use client";

import { useFrame } from "@react-three/fiber";
import { Vector3 } from "three";
import { ESTATE_TOUR, SECTION_IDS } from "@/data/rail";
import { site } from "@/data/site";
import { hotspotEls } from "@/lib/hotspots";
import { experienceStore, frame } from "@/store/experience";

const ESTATE_INDEX = SECTION_IDS.indexOf("estate");
const v = new Vector3();
const points = site.hotspots.map((h) => ({ id: h.id, p: new Vector3(...h.position) }));
const smooth = new Map<string, number>();
const ss = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/**
 * Projects each hotspot's 3D anchor to the screen and positions its HTML element. Hotspots
 * fade in during the estate tour when they're comfortably inside the frame, and are made
 * `visibility: hidden` (so not focusable) when faded out.
 */
export function HotspotProjector() {
  useFrame(({ camera, size }, delta) => {
    const local = frame.anchor - ESTATE_INDEX;
    const tour = ss(ESTATE_TOUR.start, ESTATE_TOUR.start + 0.08, local) * (1 - ss(ESTATE_TOUR.end - 0.08, ESTATE_TOUR.end, local));
    const active = experienceStore.getState().activeHotspot;

    for (const { id, p } of points) {
      const el = hotspotEls.get(id);
      if (!el) continue;
      v.copy(p).project(camera);
      const inFront = v.z < 1;
      const edge = inFront ? ss(1, 0.78, Math.abs(v.x)) * ss(1, 0.72, Math.abs(v.y)) : 0;
      const target = tour * edge;
      const prev = smooth.get(id) ?? 0;
      const o = prev + (target - prev) * Math.min(1, delta * 4);
      smooth.set(id, o);

      const x = (v.x * 0.5 + 0.5) * size.width;
      const y = (-v.y * 0.5 + 0.5) * size.height;
      el.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0)`;
      el.style.opacity = o.toFixed(3);
      const visible = o > 0.04;
      if ((el.style.visibility !== "hidden") !== visible) el.style.visibility = visible ? "visible" : "hidden";
      if (!visible && active === id) experienceStore.getState().setActiveHotspot(null);
    }
  });
  return null;
}
