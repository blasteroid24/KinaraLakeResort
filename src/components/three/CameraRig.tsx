"use client";

import { useFrame, useThree } from "@react-three/fiber";
import { easing } from "maath";
import { useEffect } from "react";
import { PerspectiveCamera, Vector3 } from "three";
import { LOOK_AHEAD_MIN, waypoints } from "@/data/rail";
import type { ViewId } from "@/data/site";
import { lookCurve, positionCurve, railFov } from "@/lib/rail";
import { experienceStore, frame } from "@/store/experience";

/**
 * Window views inside the hero villa (Rooms section). While the rail sits in the room
 * segment, the camera blends toward the chosen view; switching views is a damped turn.
 */
const VIEWS: Record<ViewId, { pos: Vector3; look: Vector3; portraitLook?: Vector3 }> = {
  // Portrait screens are narrow: swing the lake view toward the bed so it stays in frame.
  lake: { pos: new Vector3(4.1, 6.05, 65.2), look: new Vector3(-7, 4.0, 50), portraitLook: new Vector3(-12, 3.4, 58) },
  garden: { pos: new Vector3(2.8, 5.7, 60.0), look: new Vector3(-6, 4.2, 88) },
  // Stepped up to the glass: from mid-room the window head hides anything above ~14°.
  mountain: { pos: new Vector3(-1.5, 5.15, 57.8), look: new Vector3(-9, 24, 10) },
};
const N = waypoints.length;
const T_ROOM = waypoints.findIndex((w) => w.id === "room") / (N - 1);
const T_HOLD = waypoints.findIndex((w) => w.id === "room-hold") / (N - 1);
const RAMP = 0.6 / (N - 1);
const sstep = (a: number, b: number, x: number) => {
  const k = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return k * k * (3 - 2 * k);
};
const viewPos = new Vector3().copy(VIEWS.lake.pos);
const viewLook = new Vector3().copy(VIEWS.lake.look);

const pos = new Vector3();
const look = new Vector3();
const dir = new Vector3();

/**
 * Reads the damped rail parameter each frame and places the camera on both splines.
 * A tiny idle drift keeps the camera alive even when scroll is still.
 */
export function CameraRig() {
  const camera = useThree((s) => s.camera);
  const size = useThree((s) => s.size);
  const free = typeof window !== "undefined" && new URLSearchParams(window.location.search).get("debug") === "free";

  useEffect(() => {
    frame.rail = frame.railTarget;
  }, []);

  // Portrait screens: shift the projection centre down so each view's subject sits above the
  // bottom-docked panels (the image moves up), instead of hiding behind them.
  useEffect(() => {
    const cam = camera as PerspectiveCamera;
    const aspect = size.width / size.height;
    if (aspect < 0.85) cam.setViewOffset(size.width, size.height, 0, size.height * 0.16, size.width, size.height);
    else cam.clearViewOffset();
    cam.updateProjectionMatrix();
  }, [camera, size.width, size.height]);

  useFrame((state, delta) => {
    if (free) return;
    const { reducedMotion } = experienceStore.getState();
    if (!reducedMotion) easing.damp(frame, "rail", frame.railTarget, 0.6, Math.min(delta, 0.1));
    const t = Math.min(1, Math.max(0, frame.rail));

    positionCurve.getPoint(t, pos);
    lookCurve.getPoint(t, look);

    // Room window view: blend toward the selected view while inside the room segment
    const roomW = sstep(T_ROOM - RAMP, T_ROOM, t) * (1 - sstep(T_HOLD, T_HOLD + RAMP, t));
    if (roomW > 0.001) {
      const v = VIEWS[experienceStore.getState().view];
      const dt = Math.min(delta, 0.1);
      if (reducedMotion) {
        viewPos.copy(v.pos);
        viewLook.copy(size.width / size.height < 0.85 && v.portraitLook ? v.portraitLook : v.look);
      } else {
        easing.damp3(viewPos, v.pos, 0.9, dt);
        easing.damp3(viewLook, size.width / size.height < 0.85 && v.portraitLook ? v.portraitLook : v.look, 0.9, dt);
      }
      pos.lerp(viewPos, roomW);
      look.lerp(viewLook, roomW);
    }

    if (!reducedMotion) {
      // Breathing drift, scaled down near the ground and inside rooms.
      const k = Math.min(1, Math.max(0.04, pos.y / 60));
      const e = state.clock.elapsedTime;
      pos.x += Math.sin(e * 0.21) * 0.9 * k;
      pos.y += Math.sin(e * 0.17 + 1.3) * 0.6 * k;
      look.x += Math.sin(e * 0.13 + 0.4) * 0.8 * k;
    }

    dir.subVectors(look, pos);
    const d = dir.length();
    if (d < LOOK_AHEAD_MIN) look.copy(pos).addScaledVector(dir.normalize(), LOOK_AHEAD_MIN);

    camera.position.copy(pos);
    camera.lookAt(look);
    frame.camY = pos.y;
    const cam = camera as PerspectiveCamera;
    // Narrow screens lose horizontal view; open the vertical FOV a little to compensate.
    const aspect = size.width / size.height;
    const fov = railFov(t) * (aspect < 1 ? 1 + 0.28 * (1 - aspect) : 1);
    if (Math.abs(cam.fov - fov) > 0.01) {
      cam.fov = fov;
      cam.updateProjectionMatrix();
    }
  });

  return null;
}
