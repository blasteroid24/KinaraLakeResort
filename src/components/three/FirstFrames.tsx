"use client";

import { useFrame } from "@react-three/fiber";
import { useRef } from "react";
import { experienceStore } from "@/store/experience";

/**
 * Marks the scene ready once a few frames have actually rendered (shaders compiled, geometry
 * uploaded). The canvas wrapper fades in on `ready`; that style change also guarantees Chrome
 * composites the WebGL layer (it otherwise may not until the next style recalc).
 */
export function FirstFrames({ count = 4 }: { count?: number }) {
  const n = useRef(0);
  useFrame(() => {
    if (n.current > count) return;
    n.current += 1;
    if (n.current === count) experienceStore.getState().setReady();
  });
  return null;
}
