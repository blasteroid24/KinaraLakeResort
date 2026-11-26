import { site } from "@/data/site";

/** Stylised SVG map: contour hills, the lake, and dashed routes from each city. */
export function RouteMap() {
  const resort = { x: 210, y: 200 };
  return (
    <figure className="relative">
      <svg viewBox="0 0 400 400" role="img" aria-labelledby="map-title map-desc" className="h-auto w-full">
        <title id="map-title">{`Stylised map to ${site.fullName}`}</title>
        <desc id="map-desc">
          {`Routes from ${site.routes.map((r) => r.from).join(", ")} winding up into the hills to the lake.`}
        </desc>
        <rect width="400" height="400" rx="6" fill="var(--page-line)" opacity="0.35" />
        {[150, 120, 92, 66].map((r, i) => (
          <ellipse
            key={r}
            cx={resort.x + 10}
            cy={resort.y - 10}
            rx={r * 1.25}
            ry={r}
            fill="none"
            stroke="currentColor"
            strokeOpacity={0.12 + i * 0.05}
            strokeWidth="1"
            transform={`rotate(${-12 + i * 6} ${resort.x} ${resort.y})`}
          />
        ))}
        <ellipse cx={resort.x} cy={resort.y - 18} rx="44" ry="26" fill="#0f3b3a" opacity="0.85" />
        {site.routes.map((r, i) => {
          const mx = (r.x + resort.x) / 2 + (i - 1) * 40;
          const my = (r.y + resort.y) / 2 + (i === 1 ? 50 : -30);
          return (
            <g key={r.from}>
              <path
                d={`M${r.x},${r.y} Q${mx},${my} ${resort.x},${resort.y}`}
                fill="none"
                stroke="#e8a33d"
                strokeWidth="2"
                strokeDasharray="5 6"
                className="route-dash"
              />
              <circle cx={r.x} cy={r.y} r="4" fill="currentColor" />
              <text x={r.x} y={r.y + (r.y > 200 ? 20 : -12)} textAnchor="middle" className="label-caps" fill="currentColor" fontSize="10">
                {r.from}
              </text>
            </g>
          );
        })}
        <circle cx={resort.x} cy={resort.y} r="7" fill="#e8a33d" />
        <circle cx={resort.x} cy={resort.y} r="14" fill="none" stroke="#e8a33d" className="map-pulse" />
        <text x={resort.x + 16} y={resort.y + 22} fontSize="12" fill="currentColor" style={{ fontFamily: "var(--font-display)" }}>
          {site.name}
        </text>
      </svg>
    </figure>
  );
}
