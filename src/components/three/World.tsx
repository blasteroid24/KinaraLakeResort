"use client";

import { useEffect, useState } from "react";
import { useExperience } from "@/store/experience";
import { Warmup } from "./Warmup";
import { Estate } from "./estate/Estate";
import { AtmosphereController } from "./world/AtmosphereController";
import { Billboards } from "./world/Billboards";
import { Birds } from "./world/Birds";
import { ChimneySmoke } from "./world/ChimneySmoke";
import { CloudSea } from "./world/CloudSea";
import { Forest } from "./world/Forest";
import { Grass } from "./world/Grass";
import { Lake } from "./world/Lake";
import { Lights } from "./world/Lights";
import { MistPlanes } from "./world/MistPlanes";
import { Rocks } from "./world/Rocks";
import { Silhouettes } from "./world/Silhouettes";
import { Sky } from "./world/Sky";
import { SkyLanterns } from "./world/SkyLanterns";
import { SunShafts } from "./world/SunShafts";
import { Terrain } from "./world/Terrain";
import { Weather } from "./world/Weather";

const MAX_STAGE = 6;

/**
 * Staggers heavy 3D world layers across idle/frame slices while the loader screen is up
 * so initial main-thread blocking time stays tiny with zero loss of graphics or pop-in.
 */
export function World() {
  const tier = useExperience((s) => s.tier);
  const k = tier === "low" ? 0.5 : tier === "medium" ? 0.75 : 1;
  const [stage, setStage] = useState(0);

  useEffect(() => {
    if (stage >= MAX_STAGE) return;
    let raf = 0;
    const timer = window.setTimeout(() => {
      raf = window.requestAnimationFrame(() => setStage((s) => s + 1));
    }, 16);
    return () => {
      window.clearTimeout(timer);
      window.cancelAnimationFrame(raf);
    };
  }, [stage]);

  return (
    <>
      <AtmosphereController />
      <Lights />
      <Sky />
      <Silhouettes />
      <CloudSea />
      {/* Puffs around the descent path so passing through the deck feels volumetric */}
      <Billboards
        kind="cloud"
        seed={11}
        count={Math.round(26 * k)}
        bounds={[[-240, 240], [168, 200], [230, 430]]}
        scale={[50, 105]}
        aspect={0.42}
        opacity={[0.75, 1]}
        nearFade={28}
      />
      {/* Towering clouds over the far mountains */}
      <Billboards
        kind="cloud"
        seed={23}
        count={Math.round(18 * k)}
        bounds={[[-620, 620], [200, 300], [-760, -460]]}
        scale={[160, 300]}
        aspect={0.38}
        nearFade={80}
      />
      {/* Light hill mist for the descent */}
      <Billboards
        kind="mist"
        seed={37}
        count={Math.round(16 * k)}
        bounds={[[-260, 260], [30, 70], [120, 320]]}
        scale={[90, 170]}
        aspect={0.2}
        opacity={[0.14, 0.32]}
        nearFade={60}
        drift={2}
      />
      <MistPlanes />
      <Weather />
      {stage >= 1 && <Terrain />}
      {stage >= 2 && <Lake />}
      {stage >= 3 && <Rocks />}
      {stage >= 4 && <Forest />}
      {stage >= 5 && (
        <>
          <Grass />
          <ChimneySmoke />
          <Birds />
          <SunShafts />
        </>
      )}
      {stage >= 6 && (
        <>
          <Estate />
          <SkyLanterns />
          <Warmup />
        </>
      )}
    </>
  );
}
