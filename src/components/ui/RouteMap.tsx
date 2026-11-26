"use client";

import { useEffect, useRef, useState } from "react";
import { site } from "@/data/site";

const RESORT = { x: 210, y: 200 };

/** Quadratic route from a city to the resort, bowed so the three don't overlap. */
export const routePath = (i: number) => {
  const r = site.routes[i];
  const mx = (r.x + RESORT.x) / 2 + (i - 1) * 40;
  const my = (r.y + RESORT.y) / 2 + (i === 1 ? 50 : -30);
  return `M${r.x},${r.y} Q${mx},${my} ${RESORT.x},${RESORT.y}`;
};

/**
 * Stylised SVG map: contour hills, the lake, and dashed routes from each city. Routes draw on
 * (a solid mask path animates `stroke-dashoffset` over the dashed line) the first time the
 * map scrolls into view; `active` highlights one route and dims the others.
 */
export function RouteMap({ active }: { active: number | null }) {
  const ref = useRef<HTMLElement>(null);
  const [drawn, setDrawn] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const io = new IntersectionObserver(
      ([e]) => {
        if (e.isIntersecting) {
          setDrawn(true);
          io.disconnect();
        }
      },
      { threshold: 0.35 },
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);

  return (
    <figure ref={ref} className="relative" data-drawn={drawn}>
      <svg viewBox="0 0 400 400" role="img" aria-labelledby="map-title map-desc" className="h-auto w-full">
        <title id="map-title">{`Stylised map to ${site.fullName}`}</title>
        <desc id="map-desc">
          {`Routes from ${site.routes.map((r) => r.from).join(", ")} winding up into the hills to the lake.`}
        </desc>
        <defs>
          {site.routes.map((r, i) => (
            <mask key={r.from} id={`route-mask-${i}`} maskUnits="userSpaceOnUse">
              <path
                d={routePath(i)}
                pathLength={1}
                fill="none"
                stroke="#fff"
                strokeWidth="8"
                className="route-reveal"
                style={{ transitionDelay: `${0.2 + i * 0.35}s` }}
              />
            </mask>
          ))}
        </defs>
        <rect width="400" height="400" rx="6" fill="var(--page-line)" opacity="0.35" />
        {[150, 120, 92, 66].map((r, i) => (
          <ellipse
            key={r}
            cx={RESORT.x + 10}
            cy={RESORT.y - 10}
            rx={r * 1.25}
            ry={r}
            fill="none"
            stroke="currentColor"
            strokeOpacity={0.12 + i * 0.05}
            strokeWidth="1"
            transform={`rotate(${-12 + i * 6} ${RESORT.x} ${RESORT.y})`}
          />
        ))}
        <ellipse cx={RESORT.x} cy={RESORT.y - 18} rx="44" ry="26" fill="#0f3b3a" opacity="0.85" />
        {site.routes.map((r, i) => {
          const dim = active !== null && active !== i;
          const on = active === i;
          return (
            <g key={r.from} style={{ opacity: dim ? 0.3 : 1, transition: "opacity 0.5s" }}>
              <path
                d={routePath(i)}
                fill="none"
                stroke="#e8a33d"
                strokeWidth={on ? 3.5 : 2}
                strokeDasharray="5 6"
                strokeLinecap="round"
                mask={`url(#route-mask-${i})`}
                className="route-dash route-line"
              />
              <circle cx={r.x} cy={r.y} r={on ? 6 : 4} fill="currentColor" style={{ transition: "r 0.4s" }} />
              <text
                x={r.x}
                y={r.y + (r.y > 200 ? 20 : -12)}
                textAnchor="middle"
                className="label-caps"
                fill="currentColor"
                fontSize="10"
              >
                {r.from}
              </text>
            </g>
          );
        })}
        <circle cx={RESORT.x} cy={RESORT.y} r="7" fill="#e8a33d" />
        <circle cx={RESORT.x} cy={RESORT.y} r="14" fill="none" stroke="#e8a33d" className="map-pulse" />
        <text x={RESORT.x + 16} y={RESORT.y + 22} fontSize="12" fill="currentColor" style={{ fontFamily: "var(--font-display)" }}>
          {site.name}
        </text>
      </svg>
    </figure>
  );
}
