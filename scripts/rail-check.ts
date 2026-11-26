/**
 * Dev check: samples the camera rail and reports terrain clearance per waypoint.
 * Run: pnpm rail:check
 */
import { Vector3 } from "three";
import { waypoints } from "../src/data/rail";
import { lookCurve, positionCurve } from "../src/lib/rail";
import { terrainHeight } from "../src/lib/terrain";

const N = waypoints.length;
const p = new Vector3();
const l = new Vector3();
const rows: string[] = [];
let worst = Infinity;
const prevDir = new Vector3();
const dir = new Vector3();
const turns: { t: number; deg: number; id: string; lookDist: number }[] = [];
for (let i = 0; i <= 400; i++) {
  const t = i / 400;
  positionCurve.getPoint(t, p);
  lookCurve.getPoint(t, l);
  dir.subVectors(l, p);
  const lookDist = dir.length();
  dir.normalize();
  if (i > 0) {
    const deg = (Math.acos(Math.min(1, Math.max(-1, dir.dot(prevDir)))) * 180) / Math.PI;
    turns.push({ t, deg, id: waypoints[Math.floor(t * (N - 1))].id, lookDist });
  }
  prevDir.copy(dir);
  const ground = Math.max(0, terrainHeight(p.x, p.z));
  const clear = p.y - ground;
  const seg = Math.floor(t * (N - 1));
  const id = waypoints[seg].id;
  const inside = id.startsWith("room") || id.startsWith("villa") || id === "balcony";
  if (!inside) worst = Math.min(worst, clear);
  if (clear < 10 && !inside)
    rows.push(
      `t=${t.toFixed(3)} after ${id.padEnd(15)} pos=(${p.x.toFixed(0)},${p.y.toFixed(0)},${p.z.toFixed(0)}) ground=${ground.toFixed(1)} clearance=${clear.toFixed(1)}`,
    );
}
console.log(rows.length ? rows.join("\n") : "No low-clearance samples.");
console.log(`Worst clearance outside villa segments: ${worst.toFixed(1)}`);
turns.sort((a, b) => b.deg - a.deg);
console.log("Sharpest heading changes per 1/400 of the rail (deg):");
for (const r of turns.slice(0, 5))
  console.log(`  t=${r.t.toFixed(3)} after ${r.id.padEnd(15)} ${r.deg.toFixed(1)}°  lookDist=${r.lookDist.toFixed(1)}`);
console.log("");
for (const w of waypoints) {
  const g = terrainHeight(w.pos[0], w.pos[2]);
  console.log(
    `${w.id.padEnd(15)} y=${String(w.pos[1]).padStart(4)} ground=${g.toFixed(1).padStart(6)} lookGround=${terrainHeight(w.look[0], w.look[2]).toFixed(1)}`,
  );
}
