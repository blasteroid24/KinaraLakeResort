"use client";

import { useExperience } from "@/store/experience";
import { AtmosphereController } from "./world/AtmosphereController";
import { Billboards } from "./world/Billboards";
import { Lake } from "./world/Lake";
import { Lights } from "./world/Lights";
import { MistPlanes } from "./world/MistPlanes";
import { Sky } from "./world/Sky";
import { Terrain } from "./world/Terrain";

export function World() {
  const tier = useExperience((s) => s.tier);
  const cloudScale = tier === "low" ? 0.5 : tier === "medium" ? 0.75 : 1;

  return (
    <>
      <AtmosphereController />
      <Lights />
      <Sky />
      <Terrain />
      <Lake />
      {/* Hero cloud deck the camera descends through */}
      <Billboards
        kind="cloud"
        seed={11}
        count={Math.round(46 * cloudScale)}
        bounds={[[-260, 260], [178, 222], [120, 430]]}
        scale={[70, 150]}
        aspect={0.45}
        nearFade={60}
      />
      {/* Distant clouds over the mountains */}
      <Billboards
        kind="cloud"
        seed={23}
        count={Math.round(22 * cloudScale)}
        bounds={[[-520, 520], [130, 230], [-620, -320]]}
        scale={[120, 240]}
        aspect={0.35}
        nearFade={80}
      />
      {/* Hill mist for the descent */}
      <Billboards
        kind="mist"
        seed={37}
        count={Math.round(28 * cloudScale)}
        bounds={[[-240, 240], [20, 70], [110, 320]]}
        scale={[60, 120]}
        aspect={0.28}
        opacity={[0.35, 0.7]}
        nearFade={45}
        drift={2}
      />
      <MistPlanes />
    </>
  );
}
