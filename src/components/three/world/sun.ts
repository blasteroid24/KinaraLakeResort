import type { Vector3 } from "three";
import { atmo } from "@/lib/atmosphere";

const D2R = Math.PI / 180;

/** Unit vector toward the sun from the current atmosphere (0° azimuth = north / −z). */
export function sunDirection(out: Vector3): Vector3 {
  const el = atmo.sunElevation * D2R;
  const az = atmo.sunAzimuth * D2R;
  return out.set(Math.sin(az) * Math.cos(el), Math.sin(el), -Math.cos(az) * Math.cos(el)).normalize();
}
