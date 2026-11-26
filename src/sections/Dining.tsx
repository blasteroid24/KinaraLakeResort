"use client";

import { useState } from "react";
import { site, type MealId } from "@/data/site";
import { Eyebrow, Section } from "@/components/ui/Section";
import { SegmentedControl } from "@/components/ui/SegmentedControl";

export function Dining() {
  const s = site.sections.dining;
  const [meal, setMeal] = useState<MealId>("dinner");
  const hours = site.meals.find((m) => m.id === meal)!.hours;

  return (
    <Section id="dining" className="flex min-h-[140svh] items-center px-4 py-32 md:px-12">
      <div className="scrim-strong ml-auto w-full max-w-xl rounded-sm p-6 md:p-10">
        <Eyebrow className="mb-3">{s.eyebrow}</Eyebrow>
        <h2 id="dining-title" className="text-display mb-4 text-3xl md:text-4xl" data-reveal="lines">
          {s.title}
        </h2>
        <p className="text-muted mb-8">{s.body}</p>
        <SegmentedControl label="Menu" size="sm" options={site.meals} value={meal} onChange={setMeal} />
        <p className="label-caps text-muted mt-4">Served {hours}</p>
        {/* Keyed by meal so the new menu rises in, dish by dish */}
        <ul key={meal} className="mt-6 divide-y divide-[var(--page-line)]" aria-live="polite">
          {site.dining[meal].map((d, i) => (
            <li key={d.name} className="dish-in py-4" style={{ animationDelay: `${i * 90}ms` }}>
              <p className="text-display text-xl">{d.name}</p>
              <p className="text-muted text-sm">{d.note}</p>
            </li>
          ))}
        </ul>
      </div>
    </Section>
  );
}
