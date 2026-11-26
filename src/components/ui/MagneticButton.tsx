"use client";

import { gsap } from "gsap";
import { useRef, type ReactNode } from "react";
import { cn } from "@/lib/cn";
import { scrollToId } from "@/lib/lenis";

/** Pill button that drifts toward the pointer. Plain anchor underneath. */
export function MagneticButton({ to, className, children }: { to: string; className?: string; children: ReactNode }) {
  const ref = useRef<HTMLAnchorElement>(null);
  const inner = useRef<HTMLSpanElement>(null);

  const move = (e: React.PointerEvent) => {
    if (e.pointerType !== "mouse" || !ref.current) return;
    const r = ref.current.getBoundingClientRect();
    const x = e.clientX - (r.left + r.width / 2);
    const y = e.clientY - (r.top + r.height / 2);
    gsap.to(ref.current, { x: x * 0.35, y: y * 0.45, duration: 0.9, ease: "power3.out" });
    gsap.to(inner.current, { x: x * 0.15, y: y * 0.2, duration: 0.9, ease: "power3.out" });
  };
  const leave = () => {
    gsap.to([ref.current, inner.current], { x: 0, y: 0, duration: 1.4, ease: "elastic.out(1, 0.6)" });
  };

  return (
    <a
      ref={ref}
      href={`#${to}`}
      onPointerMove={move}
      onPointerLeave={leave}
      onClick={(e) => {
        e.preventDefault();
        scrollToId(to);
      }}
      className={cn(
        "inline-flex h-28 w-28 items-center justify-center rounded-full bg-[var(--color-marigold)] text-center text-[var(--color-ink)] shadow-[0_0_60px_rgb(232_163_61/0.45)] md:h-36 md:w-36",
        className,
      )}
    >
      <span ref={inner} className="label-caps block max-w-[9ch] leading-relaxed">
        {children}
      </span>
    </a>
  );
}
