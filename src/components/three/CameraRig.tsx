"use client";

import { useFrame, useThree } from "@react-three/fiber";
import { easing } from "maath";
import { useEffect } from "react";
import { PerspectiveCamera, Vector3 } from "three";
import { LOOK_AHEAD_MIN } from "@/data/rail";
import { lookCurve, positionCurve, railFov } from "@/lib/rail";
import { experienceStore, frame } from "@/store/experience";

const pos = new Vector3();
const look = new Vector3();
const dir = new Vector3();

/**
 * Reads the damped rail parameter each frame and places the camera on both splines.
 * A tiny idle drift keeps the camera alive even when scroll is still.
 */
export function CameraRig() {
  const camera = useThree((s) => s.camera);
  const free = typeof window !== "undefined" && new URLSearchParams(window.location.search).get("debug") === "free";

  useEffect(() => {
    frame.rail = frame.railTarget;
  }, []);

  useFrame((state, delta) => {
    if (free) return;
    const { reducedMotion } = experienceStore.getState();
    if (!reducedMotion) easing.damp(frame, "rail", frame.railTarget, 0.6, Math.min(delta, 0.1));
    const t = Math.min(1, Math.max(0, frame.rail));

    positionCurve.getPoint(t, pos);
    lookCurve.getPoint(t, look);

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
    const cam = camera as PerspectiveCamera;
    const fov = railFov(t);
    if (Math.abs(cam.fov - fov) > 0.01) {
      cam.fov = fov;
      cam.updateProjectionMatrix();
    }
  });

  return null;
}
