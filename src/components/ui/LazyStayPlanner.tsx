"use client";

import dynamic from "next/dynamic";
import { useEffect, useRef, useState } from "react";

const StayPlanner = dynamic(() => import("./StayPlanner").then((m) => m.StayPlanner), {
  ssr: false,
  loading: () => (
    <div className="h-[460px] rounded-sm border border-[var(--page-line)] bg-[var(--scrim)]/40" aria-hidden />
  ),
});

/** Mounts StayPlanner (and react-day-picker) only once scrolled near, keeping initial TBT tiny. */
export function LazyStayPlanner() {
  const host = useRef<HTMLDivElement>(null);
  const [show, setShow] = useState(false);

  useEffect(() => {
    const el = host.current;
    if (!el || show) return;
    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setShow(true);
          io.disconnect();
        }
      },
      { rootMargin: "900px 0px" },
    );
    io.observe(el);
    return () => io.disconnect();
  }, [show]);

  return (
    <div ref={host} className="min-h-[460px]">
      {show ? (
        <StayPlanner />
      ) : (
        <div className="h-[460px] rounded-sm border border-[var(--page-line)] bg-[var(--scrim)]/40" aria-hidden />
      )}
    </div>
  );
}
