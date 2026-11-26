"use client";

import { site } from "@/data/site";
import { cn } from "@/lib/cn";
import { useExperience } from "@/store/experience";

/** Season strip that mirrors the season control. */
export function BestTime() {
  const season = useExperience((s) => s.season);
  return (
    <div className="mt-8">
      <p className="label-caps mb-3">{site.sections.gettingHere.bestTime}</p>
      <ul className="grid grid-cols-3 gap-2">
        {site.seasons.map((s) => (
          <li
            key={s.id}
            aria-current={s.id === season ? "true" : undefined}
            className={cn(
              "rounded-sm border p-3 transition-all duration-700",
              s.id === season ? "border-[var(--color-marigold)] bg-[rgb(232_163_61/0.12)]" : "hairline opacity-60",
            )}
          >
            <p className="label-caps">{s.label}</p>
            <p className="text-muted text-xs">{s.months}</p>
          </li>
        ))}
      </ul>
      <p className="text-muted mt-3 text-sm">{site.seasons.find((s) => s.id === season)?.note}</p>
    </div>
  );
}
