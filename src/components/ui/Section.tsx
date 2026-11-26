import type { ReactNode } from "react";
import type { SectionId } from "@/data/rail";
import { cn } from "@/lib/cn";

interface Props {
  id: SectionId;
  labelledBy?: string;
  className?: string;
  children: ReactNode;
}

/** Every scroll section registers itself with `data-section` so the rail driver can measure it. */
export function Section({ id, labelledBy, className, children }: Props) {
  return (
    <section
      id={id}
      data-section={id}
      aria-labelledby={labelledBy ?? `${id}-title`}
      className={cn("relative", className)}
    >
      {children}
    </section>
  );
}

export function Eyebrow({ children, className }: { children: ReactNode; className?: string }) {
  return <p className={cn("label-caps text-muted", className)}>{children}</p>;
}
