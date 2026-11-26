"use client";

import { useId } from "react";
import { site } from "@/data/site";
import { experienceStore, useExperience } from "@/store/experience";
import { cn } from "@/lib/cn";

const names = site.times.map((t) => t.label);
export const timeLabel = (v: number) => names[Math.min(3, Math.max(0, Math.round(v)))];

/** Continuous 0–3 time-of-day slider. Touching it overrides the scroll-driven time. */
export function TimeSlider({ className }: { className?: string }) {
  const id = useId();
  const value = useExperience((s) => s.timeOfDay);
  const override = useExperience((s) => s.timeOverride);

  return (
    <div className={cn("w-full", className)}>
      <div className="mb-2 flex items-baseline justify-between">
        <label htmlFor={id} className="label-caps">
          Time of day
        </label>
        {override ? (
          <button
            type="button"
            onClick={() => experienceStore.getState().resetTimeOverride()}
            className="label-caps text-muted underline-offset-4 hover:underline"
          >
            Follow scroll
          </button>
        ) : (
          <span className="label-caps text-muted">Following scroll</span>
        )}
      </div>
      <input
        id={id}
        type="range"
        min={0}
        max={3}
        step={0.01}
        value={value}
        aria-valuetext={timeLabel(value)}
        onChange={(e) => experienceStore.getState().setTimeOfDay(Number(e.target.value), true)}
        onKeyDown={(e) => {
          // Arrow keys jump between the four named times
          if (["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"].includes(e.key)) {
            e.preventDefault();
            const dir = e.key === "ArrowRight" || e.key === "ArrowUp" ? 1 : -1;
            // Read the live value: repeated key presses within one render would otherwise reuse a stale one.
            const current = experienceStore.getState().timeOfDay;
            const next = Math.min(3, Math.max(0, Math.round(current) + dir));
            experienceStore.getState().setTimeOfDay(next, true);
          }
        }}
        className="time-range w-full"
      />
      <div className="mt-2 grid grid-cols-4 text-center" aria-hidden>
        {site.times.map((t, i) => (
          <button
            key={t.id}
            type="button"
            tabIndex={-1}
            onClick={() => experienceStore.getState().setTimeOfDay(i, true)}
            className={cn(
              "label-caps transition-opacity duration-500",
              Math.round(value) === i ? "opacity-100" : "opacity-50",
              i === 0 && "text-left",
              i === 3 && "text-right",
            )}
          >
            {t.label}
          </button>
        ))}
      </div>
    </div>
  );
}
