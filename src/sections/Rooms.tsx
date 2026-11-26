"use client";

import { useId, useState } from "react";
import { formatINR, site } from "@/data/site";
import { Eyebrow, Section } from "@/components/ui/Section";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import { TimeSlider } from "@/components/ui/TimeSlider";
import { useMediaQuery } from "@/hooks/useMediaQuery";
import { cn } from "@/lib/cn";
import { experienceStore, useExperience } from "@/store/experience";

export function Rooms() {
  const s = site.sections.rooms;
  const roomId = useExperience((st) => st.room);
  const view = useExperience((st) => st.view);
  const webgl = useExperience((st) => st.webgl);
  const room = site.rooms.find((r) => r.id === roomId)!;
  const viewLabel = site.views.find((v) => v.id === view)!.label;
  const [open, setOpen] = useState(false);
  const moreId = useId();
  const desktop = useMediaQuery("(min-width: 768px)");
  const hidden = !open && !desktop;

  return (
    <Section id="rooms" className={webgl === "unavailable" ? "py-24" : "h-[320svh]"}>
      <div
        className={
          webgl === "unavailable"
            ? "px-6 md:px-12"
            : "sticky top-0 flex h-svh items-end md:items-center md:justify-end"
        }
      >
        {webgl === "unavailable" ? (
          <RoomsList />
        ) : (
          <div className="scrim-strong w-full rounded-t-2xl px-5 pt-3 pb-5 shadow-[0_-12px_40px_rgb(0_0_0/0.12)] md:mr-12 md:max-w-md md:rounded-sm md:p-8 md:shadow-none">
            {/* Sheet handle (mobile only) */}
            <button
              type="button"
              aria-expanded={open}
              aria-controls={moreId}
              onClick={() => setOpen((o) => !o)}
              className="mb-3 flex w-full flex-col items-center gap-2 md:hidden"
            >
              <span aria-hidden className="h-1 w-10 rounded-full bg-[var(--page-line)]" />
              <span className="label-caps text-muted">
                {open ? "Less" : "Details, view & time"}
              </span>
            </button>
            <Eyebrow className="mb-3 hidden md:block">{s.eyebrow}</Eyebrow>
            <h2 id="rooms-title" className="text-display mb-5 text-2xl max-md:sr-only md:text-3xl">
              {s.title}
            </h2>
            <SegmentedControl
              label="Room type"
              size="sm"
              options={site.rooms.map((r) => ({ id: r.id, label: r.name.split(" ")[0] }))}
              value={roomId}
              onChange={(v) => experienceStore.getState().setRoom(v)}
            />
            <div className="mt-4 flex items-baseline justify-between gap-4 md:mt-5">
              <h3 className="text-display text-2xl">{room.name}</h3>
              <p className="text-lg">
                {formatINR(room.pricePerNight)}
                <span className="text-muted text-sm"> / night</span>
              </p>
            </div>
            <div
              id={moreId}
              className={cn(
                "grid transition-[grid-template-rows,opacity] duration-700 ease-[var(--ease-glide)] md:grid-rows-[1fr] md:opacity-100",
                open ? "grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0",
              )}
            >
              <div className="min-h-0 overflow-hidden" inert={hidden}>
                <div className="max-h-[46svh] overflow-y-auto md:max-h-none">
                  <p className="text-muted mt-2 text-[0.95rem] leading-relaxed">
                    {room.description}
                  </p>
                  <dl className="mt-4 grid grid-cols-3 gap-3 text-sm">
                    <div>
                      <dt className="label-caps text-muted">Size</dt>
                      <dd>{room.sizeSqm} m²</dd>
                    </div>
                    <div>
                      <dt className="label-caps text-muted">Bed</dt>
                      <dd>{room.bed}</dd>
                    </div>
                    <div>
                      <dt className="label-caps text-muted">Guests</dt>
                      <dd>Up to {room.maxGuests}</dd>
                    </div>
                  </dl>
                  <ul className="mt-4 flex flex-wrap gap-2 text-sm" aria-label="Amenities">
                    {room.amenities.map((a) => (
                      <li key={a} className="hairline rounded-full border px-3 py-1">
                        {a}
                      </li>
                    ))}
                  </ul>
                </div>
                <div className="hairline mt-5 grid gap-4 border-t pt-5">
                  <SegmentedControl
                    label={s.viewLabel}
                    size="sm"
                    options={site.views}
                    value={view}
                    onChange={(v) => experienceStore.getState().setView(v)}
                  />
                  <TimeSlider />
                </div>
              </div>
            </div>
            <p className="sr-only" aria-live="polite">
              {room.name}, {formatINR(room.pricePerNight)} per night, {viewLabel} view.
            </p>
          </div>
        )}
      </div>
    </Section>
  );
}

/** Static list used by the WebGL fallback. */
function RoomsList() {
  const s = site.sections.rooms;
  return (
    <div>
      <Eyebrow className="mb-3">{s.eyebrow}</Eyebrow>
      <h2 id="rooms-title" className="text-display mb-10 text-4xl">
        {s.title}
      </h2>
      <ul className="grid gap-6 md:grid-cols-3">
        {site.rooms.map((r) => (
          <li key={r.id} className="scrim-strong rounded-sm p-6">
            <h3 className="text-display text-2xl">{r.name}</h3>
            <p className="mt-1 text-lg">
              {formatINR(r.pricePerNight)} <span className="text-muted text-sm">/ night</span>
            </p>
            <p className="text-muted mt-3">{r.description}</p>
            <p className="mt-3 text-sm">
              {r.sizeSqm} m² · {r.bed} · up to {r.maxGuests} guests
            </p>
          </li>
        ))}
      </ul>
    </div>
  );
}
