"use client";

import { useState } from "react";
import { site } from "@/data/site";
import { Eyebrow, Section } from "@/components/ui/Section";
import { RouteMap } from "@/components/ui/RouteMap";
import { BestTime } from "@/components/ui/BestTime";

export function GettingHere() {
  const s = site.sections.gettingHere;
  // Hovering a route row highlights that route on the map (decorative; the list holds the facts).
  const [active, setActive] = useState<number | null>(null);
  return (
    <Section id="getting-here" className="flex min-h-[150svh] items-center px-4 py-32 md:px-12">
      <div className="scrim-strong mx-auto grid w-full max-w-5xl gap-10 rounded-sm p-6 md:grid-cols-[1.1fr_1fr] md:p-10">
        <RouteMap active={active} />
        <div>
          <Eyebrow className="mb-3">{s.eyebrow}</Eyebrow>
          <h2 id="getting-here-title" className="text-display mb-6 text-3xl md:text-4xl" data-reveal="lines">
            {s.title}
          </h2>
          <ul className="divide-y divide-[var(--page-line)]">
            {site.routes.map((r, i) => (
              <li
                key={r.from}
                onPointerEnter={() => setActive(i)}
                onPointerLeave={() => setActive(null)}
                className="flex items-baseline justify-between gap-4 py-3 transition-opacity duration-500"
                style={{ opacity: active !== null && active !== i ? 0.5 : 1 }}
              >
                <span>
                  <span className="text-display text-lg">{r.from}</span>
                  <span className="text-muted block text-sm">{r.mode}</span>
                </span>
                <span className="tabular-nums">{r.time}</span>
              </li>
            ))}
          </ul>
          <p className="text-muted mt-3 text-xs">{s.note}</p>
          <BestTime />
        </div>
      </div>
    </Section>
  );
}
