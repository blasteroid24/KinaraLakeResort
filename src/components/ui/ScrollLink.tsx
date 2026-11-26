"use client";

import type { ReactNode } from "react";
import { scrollToId } from "@/lib/lenis";

/** Anchor that glides there with Lenis (no jump cut), but still works as a plain link without JS. */
export function ScrollLink({ to, className, children }: { to: string; className?: string; children: ReactNode }) {
  return (
    <a
      href={`#${to}`}
      className={className}
      onClick={(e) => {
        e.preventDefault();
        scrollToId(to);
        history.replaceState(null, "", `#${to}`);
      }}
    >
      {children}
    </a>
  );
}
