"use client";

import { gsap } from "gsap";
import { useEffect, useRef } from "react";

const INTERACTIVE = "a, button, [role='button'], [role='slider'], [role='radio'], input, label, select, summary";

/**
 * Dot + trailing ring + click ripple. Only on a fine, hovering pointer and without reduced
 * motion; otherwise nothing mounts and the native cursor stays. The ring opens over anything
 * clickable. Purely decorative (aria-hidden) and never intercepts pointer events.
 */
export function Cursor() {
  const dot = useRef<HTMLDivElement>(null);
  const ring = useRef<HTMLDivElement>(null);
  const layer = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const fine = window.matchMedia("(hover: hover) and (pointer: fine)").matches;
    const reduced =
      new URLSearchParams(window.location.search).has("reduced") ||
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (!fine || reduced || !dot.current || !ring.current || !layer.current) return;

    const root = document.documentElement;
    const d = dot.current;
    const r = ring.current;
    const l = layer.current;
    root.classList.add("has-cursor");

    const dx = gsap.quickSetter(d, "x", "px");
    const dy = gsap.quickSetter(d, "y", "px");
    const rx = gsap.quickTo(r, "x", { duration: 0.45, ease: "power3.out" });
    const ry = gsap.quickTo(r, "y", { duration: 0.45, ease: "power3.out" });
    let shown = false;
    let hovering = false;

    const move = (e: PointerEvent) => {
      if (e.pointerType !== "mouse") return;
      dx(e.clientX);
      dy(e.clientY);
      rx(e.clientX);
      ry(e.clientY);
      if (!shown) {
        shown = true;
        gsap.set(r, { x: e.clientX, y: e.clientY });
        gsap.to(l, { opacity: 1, duration: 0.3 });
      }
      const over = !!(e.target as Element | null)?.closest?.(INTERACTIVE);
      if (over !== hovering) {
        hovering = over;
        gsap.to(r, { scale: over ? 1.7 : 1, duration: 0.4, ease: "power3.out" });
        gsap.to(d, { scale: over ? 0.5 : 1, duration: 0.3 });
      }
    };
    const leave = () => {
      shown = false;
      gsap.to(l, { opacity: 0, duration: 0.3 });
    };
    const down = (e: PointerEvent) => {
      if (e.pointerType !== "mouse") return;
      const p = document.createElement("span");
      p.className = "cursor-ripple";
      p.style.left = `${e.clientX}px`;
      p.style.top = `${e.clientY}px`;
      l.appendChild(p);
      p.addEventListener("animationend", () => p.remove(), { once: true });
    };

    window.addEventListener("pointermove", move, { passive: true });
    window.addEventListener("pointerdown", down, { passive: true });
    document.addEventListener("pointerleave", leave);
    return () => {
      root.classList.remove("has-cursor");
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerdown", down);
      document.removeEventListener("pointerleave", leave);
    };
  }, []);

  return (
    <div ref={layer} aria-hidden className="cursor-layer" style={{ opacity: 0 }}>
      <div ref={ring} className="cursor-ring" />
      <div ref={dot} className="cursor-dot" />
    </div>
  );
}
