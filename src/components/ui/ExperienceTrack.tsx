"use client";

import { useGSAP } from "@gsap/react";
import { gsap } from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import Image from "next/image";
import { useRef } from "react";
import { site } from "@/data/site";
import { experienceStore } from "@/store/experience";

gsap.registerPlugin(ScrollTrigger);

const pad = (n: number) => String(n).padStart(2, "0");

/**
 * Six experience cards with crisp editorial photographs.
 * md+: pinned horizontal track scrubbed by the section's sticky scroll, with a progress rule.
 * Mobile: vertical stack. (Static photos replace the old live WebGL mini-scenes, cutting 6 extra
 * render passes and layout reads per scroll frame.)
 */
export function ExperienceTrack() {
  const root = useRef<HTMLDivElement>(null);
  const track = useRef<HTMLUListElement>(null);
  const bar = useRef<HTMLSpanElement>(null);
  const count = useRef<HTMLSpanElement>(null);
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
            scrub: reduced ? true : 1.0,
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
      <ul ref={track} className="flex flex-col gap-10 px-4 pb-24 will-change-transform md:flex-row md:gap-8 md:px-12 md:pb-0">
        {site.experiences.map((e, i) => (
          <li
            key={e.id}
            className="group flex shrink-0 flex-col md:w-[min(30vw,440px,56svh)]"
          >
            <div className="relative aspect-[4/3] overflow-hidden bg-[#14201f] ring-1 ring-[var(--page-line)] ring-inset">
              <Image
                src={`/images/experiences/${e.id}.webp`}
                alt={`${e.title} at Kinara Lake Resort`}
                width={800}
                height={600}
                className="h-full w-full object-cover transition-transform duration-700 ease-[var(--ease-glide)] group-hover:scale-[1.04]"
              />
              <span className="label-caps absolute top-3 left-3 rounded-full bg-black/45 px-2.5 py-1 text-[0.65rem] text-white/90">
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
