import { CatmullRomCurve3, Vector3 } from "three";
import { waypoints } from "@/data/rail";

/**
 * Curves use `getPoint(t)` (not `getPointAt`) so waypoint i sits exactly at t = i / (N - 1)
 * on BOTH curves — keeps position and look-at in lockstep at every named waypoint.
 */
export const positionCurve = new CatmullRomCurve3(
  waypoints.map((w) => new Vector3(...w.pos)),
  false,
  "centripetal",
);
export const lookCurve = new CatmullRomCurve3(
  waypoints.map((w) => new Vector3(...w.look)),
  false,
  "centripetal",
);

export { anchorToRail, anchorToTime, railFov, sectionRestRail } from "./railAnchors";
