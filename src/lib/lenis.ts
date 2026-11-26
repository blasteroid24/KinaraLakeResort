import type Lenis from "lenis";

/** Module singleton so any component can request a smooth scroll without context plumbing. */
let instance: Lenis | null = null;

export const setLenis = (l: Lenis | null) => {
  instance = l;
};
export const getLenis = () => instance;

export function scrollToId(id: string) {
  const el = document.getElementById(id);
  if (!el) return;
  if (instance) instance.scrollTo(el, { duration: 2.4 });
  else el.scrollIntoView({ behavior: "smooth" });
}
