"use client";

import { Line, OrbitControls } from "@react-three/drei";
import { useEffect, useMemo } from "react";
import { waypoints } from "@/data/rail";
import { lookCurve, positionCurve } from "@/lib/rail";

/** `?debug=rail` — draws both splines and labelled waypoints. `?debug=free` adds orbit controls. */
export function RailDebug() {
  const posPts = useMemo(() => positionCurve.getPoints(600), []);
  const lookPts = useMemo(() => lookCurve.getPoints(600), []);
  const free = new URLSearchParams(window.location.search).get("debug") === "free";

  useEffect(() => {
    // Labels in the console instead of <Html> (which spawns a React root per label).
    console.table(waypoints.map((w, i) => ({ i, id: w.id, section: w.section, at: w.at, pos: w.pos.join(", ") })));
  }, []);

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
        </group>
      ))}
      {free && <OrbitControls makeDefault target={[0, 0, 40]} />}
    </group>
  );
}
