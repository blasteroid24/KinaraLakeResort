"use client";

import { Html, Line, OrbitControls } from "@react-three/drei";
import { useMemo } from "react";
import { waypoints } from "@/data/rail";
import { lookCurve, positionCurve } from "@/lib/rail";

/** `?debug` — draws both splines and labelled waypoints. `?debug=free` adds orbit controls. */
export function RailDebug() {
  const posPts = useMemo(() => positionCurve.getPoints(600), []);
  const lookPts = useMemo(() => lookCurve.getPoints(600), []);
  const free = new URLSearchParams(window.location.search).get("debug") === "free";

  return (
    <group>
      <Line points={posPts} color="#e8a33d" lineWidth={2} />
      <Line points={lookPts} color="#3ad1c4" lineWidth={1} dashed dashSize={2} gapSize={1.5} />
      {waypoints.map((w) => (
        <group key={w.id}>
          <mesh position={w.pos}>
            <sphereGeometry args={[1.2, 12, 12]} />
            <meshBasicMaterial color="#e8a33d" />
          </mesh>
          <mesh position={w.look}>
            <sphereGeometry args={[0.8, 10, 10]} />
            <meshBasicMaterial color="#3ad1c4" />
          </mesh>
          <Html position={w.pos} center distanceFactor={120} style={{ pointerEvents: "none" }}>
            <span className="rounded bg-black/70 px-1.5 py-0.5 font-mono text-[10px] whitespace-nowrap text-white">
              {w.id} · {w.section}@{w.at}
            </span>
          </Html>
        </group>
      ))}
      {free && <OrbitControls makeDefault target={[0, 0, 40]} />}
    </group>
  );
}
