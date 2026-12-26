"use client";

import { gsap } from "gsap";
import { useEffect, useRef } from "react";
import { SECTION_IDS } from "@/data/rail";
import { site } from "@/data/site";
import { frame, useExperience } from "@/store/experience";
import { ScrollLink } from "./ScrollLink";
import { SoundToggle } from "./SoundToggle";

const labels: Record<string, string> = {
  hero: site.sections.hero.label,
  calm: site.sections.calm.label,
  estate: site.sections.estate.label,
  seasons: site.sections.seasons.label,
  rooms: site.sections.rooms.label,
  planner: site.sections.planner.label,
  experiences: site.sections.experiences.label,
  dining: site.sections.dining.label,
  "getting-here": site.sections.gettingHere.label,
  visit: site.sections.visit.label,
  finale: site.sections.finale.label,
};

export function Nav() {
  const bar = useRef<HTMLDivElement>(null);
  const alt = useRef<HTMLSpanElement>(null);
  const active = useExperience((s) => s.activeSection);
  const index = SECTION_IDS.indexOf(active);

  useEffect(() => {
    // Progress bar & altitude readout driven from the ticker, no React renders or redundant DOM writes.
    let lastElev = -1;
    let lastPage = -1;
    const tick = () => {
      if (bar.current && Math.abs(frame.page - lastPage) > 0.0005) {
        lastPage = frame.page;
        bar.current.style.transform = `scaleX(${frame.page})`;
      }
      if (alt.current) {
        const elev = Math.round(1180 + Math.max(0, frame.camY) * 4.55);
        if (elev !== lastElev) {
          lastElev = elev;
          alt.current.textContent = `${elev.toLocaleString("en-IN")} m`;
        }
      }
    };
    gsap.ticker.add(tick);
    return () => gsap.ticker.remove(tick);
  }, []);

  return (
    <header className="fixed inset-x-0 top-0 z-40 text-[var(--page-fg)]">
      {/* Soft wash so the nav stays legible over a busy scene */}
      <div
        aria-hidden
        className="nav-wash pointer-events-none absolute inset-x-0 top-0 -z-10 h-28"
      />
      <a
        href="#main"
        className="label-caps sr-only rounded bg-[var(--page-bg)] px-4 py-2 focus:not-sr-only focus:absolute focus:top-3 focus:left-3"
      >
        Skip to content
      </a>
      <div className="flex items-center justify-between px-6 py-5 md:px-12">
        <ScrollLink to="hero" className="text-display text-lg tracking-[0.35em]">
          {site.name}
          <span className="sr-only"> — back to top</span>
        </ScrollLink>
        <nav aria-label="Primary" className="flex items-center gap-6">
          <p className="label-caps text-muted hidden md:block" aria-live="off">
            <span className="tabular-nums">{String(index + 1).padStart(2, "0")}</span>
            <span className="mx-2">/</span>
            {labels[active]}
            <span className="hidden opacity-45 lg:inline"> · </span>
            <span ref={alt} className="hidden tabular-nums lg:inline">2,418 m</span>
          </p>
          <ul className="flex items-center gap-2 md:gap-4">
            <li>
              <SoundToggle />
            </li>
            <li>
              <ScrollLink to="rooms" className="label-caps hidden px-2 py-2 hover:opacity-70 sm:inline-block">
                Rooms
              </ScrollLink>
            </li>
            <li>
              <ScrollLink
                to="planner"
                className="label-caps rounded-full border border-current px-3 py-2 whitespace-nowrap transition-colors md:px-4 hover:bg-[var(--page-fg)] hover:text-[var(--page-bg)]"
              >
                Plan your stay
              </ScrollLink>
            </li>
          </ul>
        </nav>
      </div>
      <div className="h-px w-full bg-[var(--page-line)]">
        <div ref={bar} className="h-px origin-left bg-[var(--color-marigold)]" style={{ transform: "scaleX(0)" }} />
      </div>
    </header>
  );
}
