"use client";

import { site } from "@/data/site";
import { Eyebrow, Section } from "@/components/ui/Section";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import { TimeSlider } from "@/components/ui/TimeSlider";
import { experienceStore, useExperience } from "@/store/experience";

export function Seasons() {
  const s = site.sections.seasons;
  const season = useExperience((st) => st.season);
  const current = site.seasons.find((x) => x.id === season)!;

  return (
    <Section id="seasons" className="h-[240svh]">
      <div className="sticky top-0 flex h-svh flex-col justify-end md:justify-center">
        <div className="scrim-strong w-full rounded-t-2xl p-6 md:ml-12 md:max-w-md md:rounded-sm md:p-8">
          <Eyebrow className="mb-4">{s.eyebrow}</Eyebrow>
          <h2 id="seasons-title" className="text-display mb-3 text-3xl md:text-4xl" data-reveal="lines">
            {s.title}
          </h2>
          <p className="text-muted mb-6 hidden md:block">{s.body}</p>
          <SegmentedControl
            label="Season"
            options={site.seasons}
            value={season}
            onChange={(v) => experienceStore.getState().setSeason(v)}
          />
          <p className="text-muted mt-3 min-h-[3em] text-sm" aria-live="polite">
            <span className="label-caps mr-2 text-[var(--page-fg)]">{current.months}</span>
            {current.note}
          </p>
          <TimeSlider className="mt-4" />
        </div>
      </div>
    </Section>
  );
}
