"use client";

import { useGSAP } from "@gsap/react";
import { gsap } from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { useRef } from "react";
import { site } from "@/data/site";
import { registerVignette, vignetteHover } from "@/lib/vignettes";
import { experienceStore, useExperience } from "@/store/experience";

gsap.registerPlugin(ScrollTrigger);

/** Painted stand-ins for the 3D vignettes when WebGL is unavailable. */
const FALLBACK: Record<string, string> = {
  spa: "linear-gradient(160deg,#5a3d2a,#2b211b 70%)",
  yoga: "linear-gradient(180deg,#7d9cc2,#f7c48e 55%,#4a6f78 56%)",
  boat: "linear-gradient(180deg,#283058,#e88a5a 55%,#233a4e 56%)",
  bonfire: "radial-gradient(circle at 50% 70%,#ff8a3a,#3a1a0c 25%,#06090f 60%)",
  cooking: "linear-gradient(160deg,#6e4a30,#2b1f18 70%)",
  walk: "linear-gradient(180deg,#9cbdd6,#e8eeeb 50%,#6f8a5a 51%)",
};

const pad = (n: number) => String(n).padStart(2, "0");

/**
 * Six experience cards. md+: a pinned horizontal track scrubbed by the section's sticky
 * scroll, with a progress rule. Mobile: a vertical stack. Each card's picture is a
 * transparent slot that the WebGL canvas (behind the page) fills with a live mini-scene.
 */
export function ExperienceTrack() {
  const root = useRef<HTMLDivElement>(null);
  const track = useRef<HTMLUListElement>(null);
  const bar = useRef<HTMLSpanElement>(null);
  const count = useRef<HTMLSpanElement>(null);
  const webgl = useExperience((s) => s.webgl);
  const total = site.experiences.length;

  useGSAP(
    () => {
      const mm = gsap.matchMedia();
      mm.add("(min-width: 768px)", () => {
        const el = track.current!;
        const section = el.closest("section")!;
        const reduced = experienceStore.getState().reducedMotion;
        gsap.to(el, {
          x: () => -(el.scrollWidth - window.innerWidth + 48),
          ease: "none",
          scrollTrigger: {
            trigger: section,
            start: "top top",
            end: "bottom bottom",
            scrub: reduced ? true : 1.2,
            invalidateOnRefresh: true,
            onUpdate: (st) => {
              if (bar.current) bar.current.style.transform = `scaleX(${st.progress})`;
              if (count.current) count.current.textContent = pad(Math.min(total, 1 + Math.floor(st.progress * total * 0.999)));
            },
          },
        });
      });
      return () => mm.revert();
    },
    { scope: root },
  );

  return (
    <div ref={root}>
      <ul ref={track} className="flex flex-col gap-10 px-4 pb-24 md:flex-row md:gap-8 md:px-12 md:pb-0">
        {site.experiences.map((e, i) => (
          <li
            key={e.id}
            className="group flex shrink-0 flex-col md:w-[min(30vw,440px,56svh)]"
            onPointerEnter={() => vignetteHover.set(e.id, true)}
            onPointerLeave={() => vignetteHover.set(e.id, false)}
          >
            {/* Transparent hole: the canvas behind draws the vignette here */}
            <div
              ref={registerVignette(e.id)}
              data-vignette={e.id}
              aria-hidden
              className="relative aspect-[4/3] ring-1 ring-[var(--page-line)] ring-inset"
              style={webgl === "unavailable" ? { background: FALLBACK[e.id] } : undefined}
            >
              <span className="label-caps absolute top-3 left-3 rounded-full bg-black/35 px-2.5 py-1 text-[0.65rem] text-white/90">
                {pad(i + 1)}
              </span>
            </div>
            <div className="scrim-strong flex flex-1 flex-col p-5">
              <div className="flex items-baseline justify-between gap-4">
                <h3 className="text-display text-2xl">{e.title}</h3>
                <span className="label-caps text-muted shrink-0">{e.duration}</span>
              </div>
              <p className="text-muted mt-2">{e.line}</p>
            </div>
          </li>
        ))}
      </ul>
      {/* Progress (desktop track only) */}
      <div aria-hidden className="mt-10 hidden items-center gap-4 px-12 md:flex">
        <span className="label-caps tabular-nums">
          <span ref={count}>01</span>
          <span className="text-muted"> / {pad(total)}</span>
        </span>
        <span className="relative h-px w-48 bg-[var(--page-line)]">
          <span ref={bar} className="absolute inset-0 origin-left bg-[var(--page-fg)]" style={{ transform: "scaleX(0)" }} />
        </span>
      </div>
    </div>
  );
}
