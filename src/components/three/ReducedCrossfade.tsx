"use client";

import { useFrame, useThree } from "@react-three/fiber";
import { useEffect, useRef } from "react";
import { experienceStore, frame } from "@/store/experience";

const FADE = 0.7; // s

/**
 * Reduced motion: the camera never travels. Each section has one still view; when the section
 * changes, the last frame of the old view is copied into a 2D canvas laid over the WebGL one,
 * the camera snaps to the new view underneath, and the copy fades out — a cross-fade, no motion.
 *
 * Runs after every render pass (priority 3), while the WebGL drawing buffer still holds the
 * finished frame, so no `preserveDrawingBuffer` is needed.
 */
export function ReducedCrossfade() {
  const gl = useThree((s) => s.gl);
  const overlay = useRef<HTMLCanvasElement | null>(null);
  const fade = useRef(0);

  useEffect(() => {
    const parent = gl.domElement.parentElement;
    if (!parent) return;
    const c = document.createElement("canvas");
    c.setAttribute("aria-hidden", "true");
    c.style.cssText = "position:absolute;inset:0;width:100%;height:100%;pointer-events:none;opacity:0";
    parent.appendChild(c);
    overlay.current = c;
    return () => c.remove();
  }, [gl]);

  useFrame((_, delta) => {
    const s = experienceStore.getState();
    if (!s.reducedMotion) return;
    const c = overlay.current;

    if (fade.current > 0 && c) {
      fade.current = Math.max(0, fade.current - Math.min(delta, 0.1) / FADE);
      const k = fade.current;
      c.style.opacity = String(k * k * (3 - 2 * k));
    }

    if (Math.abs(frame.rail - frame.railTarget) > 1e-5) {
      // Before the visitor has entered (loader up, deep link) just snap.
      if (c && s.entered) {
        const src = gl.domElement;
        if (c.width !== src.width || c.height !== src.height) {
          c.width = src.width;
          c.height = src.height;
        }
        c.getContext("2d")?.drawImage(src, 0, 0);
        fade.current = 1;
        c.style.opacity = "1";
      }
      frame.rail = frame.railTarget;
    }
  }, 3);

  return null;
}
