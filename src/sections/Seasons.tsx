"use client";

import { useId, useState } from "react";
import { site } from "@/data/site";
import { Eyebrow, Section } from "@/components/ui/Section";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import { TimeSlider } from "@/components/ui/TimeSlider";
import { useMediaQuery } from "@/hooks/useMediaQuery";
import { cn } from "@/lib/cn";
import { experienceStore, useExperience } from "@/store/experience";

/**
 * Seasons & light. Desktop: a side panel. Mobile: a bottom sheet — the season control is
 * always in reach; the description and time-of-day slider expand from the handle, so the
 * scene stays visible while you play with it.
 */
export function Seasons() {
  const s = site.sections.seasons;
  const season = useExperience((st) => st.season);
  const current = site.seasons.find((x) => x.id === season)!;
  const [open, setOpen] = useState(false);
  const moreId = useId();
  const desktop = useMediaQuery("(min-width: 768px)");
  // Collapsed sheet content must not be reachable by keyboard / screen readers on mobile.
  const hidden = !open && !desktop;

  return (
    <Section id="seasons" className="h-[240svh]">
      <div className="sticky top-0 flex h-svh flex-col justify-end md:justify-center">
        <div className="scrim-strong w-full rounded-t-2xl px-5 pt-3 pb-5 shadow-[0_-12px_40px_rgb(0_0_0/0.12)] md:ml-12 md:max-w-md md:rounded-sm md:p-8 md:shadow-none">
          {/* Sheet handle (mobile only) */}
          <button
            type="button"
            aria-expanded={open}
            aria-controls={moreId}
            onClick={() => setOpen((o) => !o)}
            className="mb-3 flex w-full flex-col items-center gap-2 md:hidden"
          >
            <span aria-hidden className="h-1 w-10 rounded-full bg-[var(--page-line)]" />
            <span className="label-caps text-muted">{open ? "Less" : "Time of day & more"}</span>
          </button>

          <Eyebrow className="mb-2 md:mb-4">{s.eyebrow}</Eyebrow>
          <h2 id="seasons-title" className="text-display mb-4 text-2xl md:mb-3 md:text-4xl" data-reveal="lines">
            {s.title}
          </h2>

          <SegmentedControl
            label="Season"
            options={site.seasons}
            value={season}
            onChange={(v) => experienceStore.getState().setSeason(v)}
          />

          <div
            id={moreId}
            className={cn(
              "grid transition-[grid-template-rows,opacity] duration-700 ease-[var(--ease-glide)] md:grid-rows-[1fr] md:opacity-100",
              open ? "grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0",
            )}
          >
            <div className="min-h-0 overflow-hidden" inert={hidden}>
              <p className="text-muted mt-4 hidden md:block">{s.body}</p>
              <p className="text-muted mt-3 min-h-[3em] text-sm" aria-live="polite">
                <span className="label-caps mr-2 text-[var(--page-fg)]">{current.months}</span>
                {current.note}
              </p>
              <TimeSlider className="mt-4" />
            </div>
          </div>
        </div>
      </div>
    </Section>
  );
}
