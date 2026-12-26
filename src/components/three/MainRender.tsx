"use client";

import { useFrame } from "@react-three/fiber";

/** Plain render of the main scene at priority 1, used whenever post-processing is off or still loading. */
export function MainRender() {
  useFrame(({ gl, scene, camera }) => gl.render(scene, camera), 1);
  return null;
}
