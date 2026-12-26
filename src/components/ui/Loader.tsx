"use client";

import { gsap } from "gsap";
import { useEffect, useRef, useState } from "react";
import { site } from "@/data/site";
import { experienceStore, useExperience } from "@/store/experience";

/**
 * Water-level loader. A hairline fills left to right while pale "water" rises beneath it.
 * Progress is real (fonts → scene code → shader compile → first frames, see Warmup.tsx),
 * smoothed by a tween so it never jumps. On completion the water floods the screen and the
 * overlay dissolves into the scene.
 */
export function Loader() {
  const loaded = useExperience((s) => s.loaded);
  const ready = useExperience((s) => s.ready);
  const [gone, setGone] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const fill = useRef<HTMLSpanElement>(null);
  const water = useRef<HTMLDivElement>(null);
  const pct = useRef<HTMLSpanElement>(null);
  const bar = useRef<HTMLDivElement>(null);
  const shown = useRef({ v: 0 });
  const exiting = useRef(false);

  // Milestones that don't belong to the scene.
  useEffect(() => {
    experienceStore.getState().setLoaded(0.08);
    document.fonts?.ready.then(() => experienceStore.getState().setLoaded(0.25));
    // Never trap the visitor behind a loader.
    const safety = window.setTimeout(() => experienceStore.getState().setReady(), 6000);
    return () => window.clearTimeout(safety);
  }, []);

  useEffect(() => {
    const render = () => {
      const v = shown.current.v;
      if (fill.current) fill.current.style.transform = `scaleX(${v})`;
      if (water.current) water.current.style.transform = `scaleY(${v})`;
      const n = Math.round(v * 100);
      if (pct.current) pct.current.textContent = String(n).padStart(2, "0");
      bar.current?.setAttribute("aria-valuenow", String(n));
    };

    const exit = () => {
      if (exiting.current) return;
      exiting.current = true;
      const reduced = experienceStore.getState().reducedMotion;
      const enter = () => experienceStore.getState().setEntered();
      const done = () => {
        enter();
        setGone(true);
      };
      if (reduced) {
        gsap.to(root.current, { opacity: 0, duration: 0.4, onComplete: done });
        return;
      }
      gsap
        .timeline({ onComplete: done })
        .to(water.current, { scaleY: 2.05, duration: 0.8, ease: "power2.inOut" })
        .to("[data-loader-content]", { opacity: 0, y: -12, duration: 0.45, ease: "power2.inOut" }, 0)
        .to(root.current, { opacity: 0, duration: 0.65, ease: "power1.inOut" }, 0.25)
        // Unlock scrolling as the dissolve starts rather than when it ends.
        .call(enter, undefined, 0.3);
    };

    const tween = gsap.to(shown.current, {
      v: ready ? 1 : loaded,
      duration: ready ? 0.3 : 0.9,
      ease: "power2.out",
      onUpdate: render,
      onComplete: () => {
        if (ready) exit();
      },
    });
    return () => {
      tween.kill();
    };
  }, [loaded, ready]);

  if (gone) return null;

  return (
    <div
      ref={root}
      className="fixed inset-0 z-[80] flex items-center justify-center overflow-hidden bg-[#eef1ee] text-[#0f2a28]"
    >
      <div
        ref={water}
        aria-hidden
        className="absolute inset-x-0 bottom-0 h-1/2 origin-bottom bg-gradient-to-t from-[rgb(15_59_58/0.22)] to-[rgb(15_59_58/0.06)]"
        style={{ transform: "scaleY(0)" }}
      />
      <div data-loader-content className="relative flex w-[min(62vw,420px)] flex-col items-center">
        <p className="text-display mb-10 text-xl tracking-[0.45em]">{site.name}</p>
        <div
          ref={bar}
          role="progressbar"
          aria-label="Loading the lake"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={0}
          className="relative h-px w-full bg-[rgb(15_42_40/0.16)]"
        >
          <span
            ref={fill}
            className="absolute inset-0 origin-left bg-[#0f3b3a]"
            style={{ transform: "scaleX(0)" }}
          />
        </div>
        <div className="mt-4 flex w-full items-baseline justify-between gap-6">
          <span className="label-caps min-w-0 leading-relaxed opacity-60">{site.tagline}</span>
          <span className="label-caps shrink-0 tabular-nums">
            <span ref={pct}>00</span>%
          </span>
        </div>
      </div>
    </div>
  );
}
