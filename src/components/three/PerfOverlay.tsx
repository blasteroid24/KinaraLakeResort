"use client";

import { useFrame, useThree } from "@react-three/fiber";
import { useEffect, useRef } from "react";
import { experienceStore } from "@/store/experience";

/**
 * `?debug=perf`: a tiny readout of fps, draw calls, triangles, tier and DPR. Counters are
 * accumulated over every render in a frame (main pass, post passes, vignettes) and reset here,
 * before anything renders (priority 0 runs first).
 */
export function PerfOverlay() {
  const gl = useThree((s) => s.gl);
  const el = useRef<HTMLPreElement | null>(null);
  const acc = useRef({ t: 0, n: 0, calls: 0, tris: 0 });

  useEffect(() => {
    const pre = document.createElement("pre");
    pre.setAttribute("aria-hidden", "true");
    pre.style.cssText =
      "position:fixed;left:8px;bottom:8px;z-index:90;margin:0;padding:8px 10px;font:11px/1.45 ui-monospace,monospace;color:#d6f5e9;background:rgb(8 20 24/.82);border-radius:6px;pointer-events:none;white-space:pre";
    document.body.appendChild(pre);
    el.current = pre;
    const autoReset = gl.info.autoReset;
    gl.info.autoReset = false;
    return () => {
      gl.info.autoReset = autoReset;
      pre.remove();
    };
  }, [gl]);

  useFrame((_, delta) => {
    const a = acc.current;
    a.t += delta;
    a.n += 1;
    a.calls = Math.max(a.calls, gl.info.render.calls);
    a.tris = Math.max(a.tris, gl.info.render.triangles);
    gl.info.reset();
    if (a.t >= 0.5 && el.current) {
      const s = experienceStore.getState();
      el.current.textContent =
        `fps   ${(a.n / a.t).toFixed(0)}\n` +
        `calls ${a.calls} (peak)\n` +
        `tris  ${(a.tris / 1000).toFixed(0)}k\n` +
        `tier  ${s.tier} · dpr ${gl.getPixelRatio().toFixed(2)}`;
      Object.assign(a, { t: 0, n: 0, calls: 0, tris: 0 });
    }
  }, 0);

  return null;
}
