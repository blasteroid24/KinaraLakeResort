"use client";

import { Canvas } from "@react-three/fiber";
import { PerformanceMonitor, Stats } from "@react-three/drei";
import { Suspense, lazy } from "react";
import { ACESFilmicToneMapping, SRGBColorSpace } from "three";
import { trackPending } from "@/lib/assets";
import { TIER, downgrade, postMode } from "@/lib/quality";
import { experienceStore, useExperience } from "@/store/experience";
import { CameraRig } from "./CameraRig";
import { HotspotProjector } from "./HotspotProjector";
import { World } from "./World";
import { RailDebug } from "./RailDebug";
import { MainRender } from "./MainRender";
import { PerfOverlay } from "./PerfOverlay";
import { ReducedCrossfade } from "./ReducedCrossfade";

const loadEffects = () => import("./Effects").then((m) => ({ default: m.Effects }));
const Effects = lazy(loadEffects);
// Low tier never downloads the post-processing code; elsewhere the opening shot waits for it.
if (postMode(experienceStore.getState().tier) !== "none") void trackPending(loadEffects());

export default function Experience() {
  const tier = useExperience((s) => s.tier);
  const streamed = useExperience((s) => s.streamed);
  const debug = useExperience((s) => s.debug);
  const debugMode = debug ? (new URLSearchParams(window.location.search).get("debug") ?? "") : "";
  const railDebug = ["rail", "free"].includes(debugMode);

  return (
    <Canvas
      shadows={TIER[tier].shadows ? "percentage" : false}
      dpr={TIER[tier].dpr}
      gl={{ antialias: false, powerPreference: "high-performance", stencil: false, alpha: false }}
      camera={{ fov: 42, near: 0.1, far: 2400, position: [0, 272, 380] }}
      onCreated={({ gl, scene, camera }) => {
        const k = (window as unknown as { __kinara?: Record<string, unknown> }).__kinara;
        if (k) Object.assign(k, { scene, camera, gl });
        experienceStore.getState().setLoaded(0.4);
        gl.toneMapping = ACESFilmicToneMapping;
        gl.outputColorSpace = SRGBColorSpace;
        gl.domElement.addEventListener("webglcontextlost", (e) => {
          e.preventDefault();
          experienceStore.getState().setWebgl("unavailable");
        });
      }}
    >
      {/* Only once streaming is over: loading hitches would otherwise read as a slow GPU */}
      {streamed && (
        <PerformanceMonitor
          flipflops={2}
          onDecline={() => {
            const s = experienceStore.getState();
            if (s.tier !== "low") s.setTier(downgrade(s.tier));
          }}
        />
      )}
      <CameraRig />
      <HotspotProjector />
      <World />
      {postMode(tier) === "none" ? (
        <MainRender />
      ) : (
        <Suspense fallback={<MainRender />}>
          <Effects />
        </Suspense>
      )}
      <ReducedCrossfade />
      {/* Rail markers only on ?debug=rail|free: they sit on the camera path and fill the view */}
      {railDebug && <RailDebug />}
      {debugMode === "perf" && <PerfOverlay />}
      {debug && debugMode !== "perf" && process.env.NODE_ENV !== "production" && <Stats className="!top-auto !bottom-0" />}
    </Canvas>
  );
}
