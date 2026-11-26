"use client";

import { useFrame, useThree } from "@react-three/fiber";
import { useEffect, useRef } from "react";
import { experienceStore } from "@/store/experience";

/**
 * Real loader progress: compiles every material in the scene up front (`compileAsync`, which
 * uses KHR_parallel_shader_compile where available), then waits for a few rendered frames
 * before declaring the scene ready. Mounted after <World/> so all materials exist.
 */
export function Warmup({ frames = 4 }: { frames?: number }) {
  const gl = useThree((s) => s.gl);
  const scene = useThree((s) => s.scene);
  const camera = useThree((s) => s.camera);
  const compiled = useRef(false);
  const count = useRef(0);

  useEffect(() => {
    let alive = true;
    experienceStore.getState().setLoaded(0.55);
    gl.compileAsync(scene, camera)
      .catch(() => undefined)
      .finally(() => {
        if (!alive) return;
        compiled.current = true;
        experienceStore.getState().setLoaded(0.85);
      });
    return () => {
      alive = false;
    };
  }, [gl, scene, camera]);

  useFrame(() => {
    if (!compiled.current || count.current > frames) return;
    count.current += 1;
    if (count.current === frames) experienceStore.getState().setReady();
  });

  return null;
}
