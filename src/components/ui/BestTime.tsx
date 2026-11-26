"use client";

import { site } from "@/data/site";
import { cn } from "@/lib/cn";
import { experienceStore, useExperience } from "@/store/experience";

/** Season strip that mirrors — and drives — the season control: the 3D world follows. */
export function BestTime() {
  const season = useExperience((s) => s.season);
  return (
    <div className="mt-8">
      <p className="label-caps mb-3" id="best-time-label">
        {site.sections.gettingHere.bestTime}
      </p>
      <ul className="grid grid-cols-3 gap-2" aria-labelledby="best-time-label">
        {site.seasons.map((s) => (
          <li key={s.id}>
            <button
              type="button"
              aria-pressed={s.id === season}
              onClick={() => experienceStore.getState().setSeason(s.id)}
              className={cn(
                "w-full rounded-sm border p-3 text-left transition-all duration-700",
                s.id === season
                  ? "border-[var(--color-marigold)] bg-[rgb(232_163_61/0.12)]"
                  : "hairline opacity-60 hover:opacity-100",
              )}
            >
              <span className="label-caps block">{s.label}</span>
              <span className="text-muted block text-xs">{s.months}</span>
            </button>
          </li>
        ))}
      </ul>
      <p className="text-muted mt-3 text-sm" aria-live="polite">
        {site.seasons.find((s) => s.id === season)?.note}
      </p>
    </div>
  );
}
