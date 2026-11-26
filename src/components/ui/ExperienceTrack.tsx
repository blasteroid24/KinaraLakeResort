"use client";

import { useGSAP } from "@gsap/react";
import { gsap } from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { useRef } from "react";
import { site } from "@/data/site";

gsap.registerPlugin(ScrollTrigger);

/** Horizontal track on md+ (scrubbed by the section's sticky scroll), vertical stack on mobile. */
export function ExperienceTrack() {
  const track = useRef<HTMLUListElement>(null);

  useGSAP(() => {
    const mm = gsap.matchMedia();
    mm.add("(min-width: 768px)", () => {
      const el = track.current!;
      const section = el.closest("section")!;
      gsap.to(el, {
        x: () => -(el.scrollWidth - window.innerWidth + 48),
        ease: "none",
        scrollTrigger: {
          trigger: section,
          start: "top top",
          end: "bottom bottom",
          scrub: 1.2,
          invalidateOnRefresh: true,
        },
      });
    });
    return () => mm.revert();
  });

  return (
    <ul ref={track} className="flex flex-col gap-6 px-4 pb-24 md:flex-row md:gap-8 md:px-12 md:pb-0">
      {site.experiences.map((e) => (
        <li
          key={e.id}
          className="scrim-strong flex shrink-0 flex-col rounded-sm p-5 md:w-[min(30vw,420px)]"
        >
          <div className="relative mb-5 aspect-[4/3] overflow-hidden rounded-sm bg-[var(--page-line)]" data-vignette={e.id} />
          <div className="flex items-baseline justify-between gap-4">
            <h3 className="text-display text-2xl">{e.title}</h3>
            <span className="label-caps text-muted shrink-0">{e.duration}</span>
          </div>
          <p className="text-muted mt-2">{e.line}</p>
        </li>
      ))}
    </ul>
  );
}
