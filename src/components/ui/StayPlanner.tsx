"use client";

import { addDays, differenceInCalendarDays, format, startOfDay } from "date-fns";
import { useEffect, useId, useMemo, useState } from "react";
import { DayPicker, type DateRange, type Matcher } from "react-day-picker";
import "react-day-picker/style.css";
import { formatINR, site } from "@/data/site";
import { useMediaQuery } from "@/hooks/useMediaQuery";
import { cn } from "@/lib/cn";
import { experienceStore, useExperience } from "@/store/experience";

const P = site.sections.planner;
const fmt = (d: Date) => format(d, "EEE d MMM");

/**
 * Front-end-only stay planner. Range picker limited to 1–14 nights (enforced with dynamic
 * `disabled` matchers so impossible ranges can't be picked), guest stepper bounded by the
 * room's capacity, room choice synced with the Rooms section, and a live ₹ summary.
 * Nothing is sent anywhere.
 */
export function StayPlanner() {
  const room = useExperience((s) => s.room);
  const selectedRoom = site.rooms.find((r) => r.id === room)!;
  const wide = useMediaQuery("(min-width: 760px)");
  const [range, setRange] = useState<DateRange | undefined>();
  // Requested count is kept; the effective count is clamped to the room's capacity (derived, no effect).
  const [requestedGuests, setGuests] = useState(2);
  const guests = Math.min(requestedGuests, selectedRoom.maxGuests);
  const [toast, setToast] = useState<string | null>(null);
  const [touched, setTouched] = useState(false);
  const ids = { guests: useId(), rooms: useId(), summary: useId(), hint: useId() };

  useEffect(() => {
    if (!toast) return;
    const t = window.setTimeout(() => setToast(null), 7000);
    return () => window.clearTimeout(t);
  }, [toast]);

  const today = startOfDay(new Date());
  const nights = range?.from && range?.to ? differenceInCalendarDays(range.to, range.from) : 0;
  const valid = nights >= P.minNights && nights <= P.maxNights;

  // While choosing the check-out date, only 1..14 nights after check-in are selectable.
  const disabled = useMemo<Matcher[]>(() => {
    const m: Matcher[] = [{ before: today }];
    if (range?.from && !range.to) {
      m.push({ after: addDays(range.from, P.maxNights) });
    }
    return m;
  }, [range, today]);

  const subtotal = valid ? nights * selectedRoom.pricePerNight : 0;
  const tax = Math.round(subtotal * P.taxRate);
  const total = subtotal + tax;

  const onSelect = (r: DateRange | undefined) => {
    setTouched(true);
    // Same-day start/end is zero nights: treat as just a check-in.
    if (r?.from && r.to && differenceInCalendarDays(r.to, r.from) < P.minNights) {
      setRange({ from: r.from, to: undefined });
      return;
    }
    setRange(r);
  };

  const hint = !range?.from
    ? "Choose your check-in date."
    : !range.to
      ? `Now choose check-out: ${P.minNights}–${P.maxNights} nights.`
      : `${nights} night${nights === 1 ? "" : "s"}, ${fmt(range.from)} to ${fmt(range.to)}.`;

  const submit = () => {
    setTouched(true);
    if (!valid || !range?.from || !range.to) return;
    setToast(
      `${P.toast} ${selectedRoom.name} · ${fmt(range.from)} – ${fmt(range.to)} · ${guests} guest${guests === 1 ? "" : "s"}.`,
    );
  };

  return (
    <form
      className="grid gap-10 xl:grid-cols-[1fr_minmax(300px,360px)]"
      onSubmit={(e) => {
        e.preventDefault();
        submit();
      }}
      aria-describedby={ids.hint}
    >
      <div className="min-w-0">
        <fieldset>
          <legend className="label-caps mb-3">Dates</legend>
          <DayPicker
            mode="range"
            selected={range}
            onSelect={onSelect}
            disabled={disabled}
            excludeDisabled
            numberOfMonths={wide ? 2 : 1}
            startMonth={today}
            weekStartsOn={1}
            className="kinara-calendar"
          />
          <p id={ids.hint} className="text-muted mt-2 text-sm" aria-live="polite">
            {hint}
          </p>
        </fieldset>

        <div className="mt-8 grid gap-8 sm:grid-cols-2">
          <fieldset>
            <legend className="label-caps mb-3" id={ids.guests}>
              Guests
            </legend>
            <div className="hairline flex w-fit items-center rounded-full border" role="group" aria-labelledby={ids.guests}>
              <button
                type="button"
                onClick={() => setGuests(Math.max(1, guests - 1))}
                disabled={guests <= 1}
                aria-label="Fewer guests"
                className="grid h-11 w-11 place-items-center rounded-full text-lg disabled:opacity-30"
              >
                −
              </button>
              <output className="w-10 text-center text-lg tabular-nums" aria-live="polite">
                {guests}
              </output>
              <button
                type="button"
                onClick={() => setGuests(Math.min(selectedRoom.maxGuests, guests + 1))}
                disabled={guests >= selectedRoom.maxGuests}
                aria-label="More guests"
                className="grid h-11 w-11 place-items-center rounded-full text-lg disabled:opacity-30"
              >
                +
              </button>
            </div>
            <p className="text-muted mt-2 text-xs">
              {selectedRoom.name} sleeps up to {selectedRoom.maxGuests}.
            </p>
          </fieldset>

          <fieldset>
            <legend className="label-caps mb-3">Room</legend>
            <div className="grid gap-2">
              {site.rooms.map((r) => (
                <label
                  key={r.id}
                  className={cn(
                    "flex cursor-pointer items-center justify-between gap-3 rounded-sm border px-4 py-3 transition-colors duration-500",
                    r.id === room ? "border-[var(--page-fg)] bg-[var(--page-line)]/40" : "hairline hover:bg-[var(--page-line)]/20",
                  )}
                >
                  <span className="flex items-center gap-3">
                    <input
                      type="radio"
                      name="room"
                      value={r.id}
                      checked={r.id === room}
                      onChange={() => experienceStore.getState().setRoom(r.id)}
                      className="accent-[var(--color-lake)]"
                    />
                    <span>{r.name}</span>
                  </span>
                  <span className="text-muted text-sm tabular-nums">{formatINR(r.pricePerNight)}</span>
                </label>
              ))}
            </div>
          </fieldset>
        </div>
      </div>

      <aside aria-labelledby={ids.summary} className="hairline h-fit rounded-sm border p-6 xl:sticky xl:top-28">
        <h3 id={ids.summary} className="label-caps mb-4">
          Your stay
        </h3>
        <dl className="grid gap-3 text-sm">
          <div className="flex justify-between gap-4">
            <dt className="text-muted">Check-in</dt>
            <dd>{range?.from ? fmt(range.from) : "—"}</dd>
          </div>
          <div className="flex justify-between gap-4">
            <dt className="text-muted">Check-out</dt>
            <dd>{range?.to ? fmt(range.to) : "—"}</dd>
          </div>
          <div className="flex justify-between gap-4">
            <dt className="text-muted">Guests</dt>
            <dd>{guests}</dd>
          </div>
          <div className="hairline flex justify-between gap-4 border-t pt-3">
            <dt className="text-muted">
              {formatINR(selectedRoom.pricePerNight)} × {valid ? nights : 0} night{nights === 1 ? "" : "s"}
            </dt>
            <dd className="tabular-nums">{formatINR(subtotal)}</dd>
          </div>
          <div className="flex justify-between gap-4">
            <dt className="text-muted">Taxes ({Math.round(P.taxRate * 100)}%, illustrative)</dt>
            <dd className="tabular-nums">{formatINR(tax)}</dd>
          </div>
          <div className="hairline flex items-baseline justify-between gap-4 border-t pt-3">
            <dt className="label-caps">Total</dt>
            <dd className="text-display text-2xl tabular-nums" aria-live="polite">
              {formatINR(total)}
            </dd>
          </div>
        </dl>
        <button
          type="submit"
          className="label-caps mt-6 w-full rounded-full bg-[var(--page-fg)] px-6 py-4 text-[var(--page-bg)] transition-opacity hover:opacity-85"
        >
          {P.cta}
        </button>
        {touched && !valid && (
          <p className="mt-3 text-sm text-[#b4532a]" role="alert">
            Pick a check-in and check-out ({P.minNights}–{P.maxNights} nights) to see availability.
          </p>
        )}
        <p className="text-muted mt-4 text-xs leading-relaxed">{P.taxNote}</p>
      </aside>

      <div aria-live="polite" role="status" className="pointer-events-none fixed inset-x-4 bottom-6 z-50 flex justify-center">
        {toast && (
          <div className="toast-in pointer-events-auto flex max-w-lg items-start gap-4 rounded-sm bg-[#0f2a28] px-5 py-4 text-sm text-[#f3efe6] shadow-2xl">
            <span aria-hidden className="mt-1 h-2 w-2 shrink-0 rounded-full bg-[var(--color-marigold)]" />
            <p className="leading-relaxed">{toast}</p>
            <button type="button" onClick={() => setToast(null)} className="label-caps opacity-70 hover:opacity-100" aria-label="Dismiss">
              ✕
            </button>
          </div>
        )}
      </div>
    </form>
  );
}
