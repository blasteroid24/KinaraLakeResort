"use client";

import { Canvas } from "@react-three/fiber";
import { PerformanceMonitor, Stats } from "@react-three/drei";
import { Suspense } from "react";
import { ACESFilmicToneMapping, SRGBColorSpace } from "three";
import { TIER, downgrade } from "@/lib/quality";
import { experienceStore, useExperience } from "@/store/experience";
import { CameraRig } from "./CameraRig";
import { HotspotProjector } from "./HotspotProjector";
import { Warmup } from "./Warmup";
import { World } from "./World";
import { RailDebug } from "./RailDebug";
import { Vignettes } from "./vignettes/Vignettes";
import { Effects } from "./Effects";
import { PerfOverlay } from "./PerfOverlay";
import { ReducedCrossfade } from "./ReducedCrossfade";

export default function Experience() {
  const tier = useExperience((s) => s.tier);
  const debug = useExperience((s) => s.debug);
  const debugMode = debug ? (new URLSearchParams(window.location.search).get("debug") ?? "") : "";
  const railDebug = ["rail", "free"].includes(debugMode);

  return (
    <Canvas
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
      <PerformanceMonitor
        flipflops={2}
        onDecline={() => {
          const s = experienceStore.getState();
          if (s.tier !== "low") s.setTier(downgrade(s.tier));
        }}
      />
      <CameraRig />
      <HotspotProjector />
      <Suspense fallback={null}>
        <World />
        <Warmup />
      </Suspense>
      <Effects />
      <Vignettes />
      <ReducedCrossfade />
      {/* Rail markers only on ?debug=rail|free: they sit on the camera path and fill the view */}
      {railDebug && <RailDebug />}
      {debugMode === "perf" && <PerfOverlay />}
      {debug && debugMode !== "perf" && process.env.NODE_ENV !== "production" && <Stats className="!top-auto !bottom-0" />}
    </Canvas>
  );
}
