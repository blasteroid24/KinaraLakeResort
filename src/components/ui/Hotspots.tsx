"use client";

import { useEffect } from "react";
import { site } from "@/data/site";
import { registerHotspot } from "@/lib/hotspots";
import { cn } from "@/lib/cn";
import { experienceStore, useExperience } from "@/store/experience";

/**
 * Five estate hotspots as real buttons. Positions are written every frame by the R3F
 * HotspotProjector; this component only re-renders when a caption opens or closes.
 * Without WebGL they become a plain list.
 */
export function Hotspots() {
  const webgl = useExperience((s) => s.webgl);
  const active = useExperience((s) => s.activeHotspot);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") experienceStore.getState().setActiveHotspot(null);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  if (webgl === "unavailable") {
    return (
      <ul className="scrim-strong absolute right-6 bottom-24 left-6 grid gap-4 rounded-sm p-6 md:left-auto md:max-w-md">
        {site.hotspots.map((h) => (
          <li key={h.id}>
            <p className="label-caps">{h.label}</p>
            <p className="text-muted text-sm">{h.caption}</p>
          </li>
        ))}
      </ul>
    );
  }

  return (
    <div className="pointer-events-none fixed inset-0 z-[5] overflow-hidden" aria-label="Estate highlights" role="group">
      {site.hotspots.map((h) => {
        const open = active === h.id;
        const cardId = `hotspot-${h.id}`;
        // Cards open toward the side of the screen with more room (decided at render time).
        return (
          <div
            key={h.id}
            ref={registerHotspot(h.id)}
            className="absolute top-0 left-0 will-change-transform"
            style={{ visibility: "hidden", opacity: 0 }}
          >
            <button
              type="button"
              aria-expanded={open}
              aria-controls={cardId}
              onClick={() => experienceStore.getState().setActiveHotspot(open ? null : h.id)}
              className="group pointer-events-auto absolute -top-6 -left-6 grid h-12 w-12 place-items-center rounded-full"
            >
              <span className="hotspot-ring absolute inset-2 rounded-full border border-white/80" />
              <span
                className={cn(
                  "h-2.5 w-2.5 rounded-full bg-white shadow-[0_0_12px_rgb(255_255_255/0.8)] transition-transform duration-500",
                  open && "scale-150 bg-[var(--color-marigold)]",
                )}
              />
              <span className="label-caps absolute top-1/2 left-12 -translate-y-1/2 rounded-full bg-[rgb(10_18_28/0.55)] px-3 py-1.5 whitespace-nowrap text-white">
                {h.label}
              </span>
            </button>
            <div
              id={cardId}
              role="region"
              aria-label={h.label}
              hidden={!open}
              className="pointer-events-auto absolute top-8 left-4 w-[min(78vw,300px)]"
            >
              {open && (
                <div className="hotspot-card">
                  <svg className="absolute -top-8 -left-4 h-10 w-10 overflow-visible" aria-hidden>
                    <line x1="0" y1="0" x2="32" y2="34" className="hotspot-line" />
                  </svg>
                  <div className="rounded-sm bg-[rgb(10_18_28/0.82)] p-5 text-[#f3efe6] shadow-xl">
                    <div className="mb-2 flex items-center justify-between gap-4">
                      <p className="label-caps text-[var(--color-marigold)]">{h.label}</p>
                      <button
                        type="button"
                        onClick={() => experienceStore.getState().setActiveHotspot(null)}
                        className="label-caps opacity-70 hover:opacity-100"
                        aria-label={`Close ${h.label}`}
                      >
                        ✕
                      </button>
                    </div>
                    <span className="hotspot-rule mb-3 block h-px bg-white/30" />
                    <p className="text-display text-lg leading-snug">{h.caption}</p>
                  </div>
                </div>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}
