"use client";

import { useExperience } from "@/store/experience";
import { Estate } from "./estate/Estate";
import { AtmosphereController } from "./world/AtmosphereController";
import { Billboards } from "./world/Billboards";
import { CloudSea } from "./world/CloudSea";
import { Forest } from "./world/Forest";
import { Lake } from "./world/Lake";
import { Lights } from "./world/Lights";
import { MistPlanes } from "./world/MistPlanes";
import { Silhouettes } from "./world/Silhouettes";
import { Sky } from "./world/Sky";
import { Terrain } from "./world/Terrain";
import { Weather } from "./world/Weather";
import { SkyLanterns } from "./world/SkyLanterns";

export function World() {
  const tier = useExperience((s) => s.tier);
  const k = tier === "low" ? 0.5 : tier === "medium" ? 0.75 : 1;

  return (
    <>
      <AtmosphereController />
      <Lights />
      <Sky />
      <Silhouettes />
      <Terrain />
      <Lake />
      <Forest />
      <Estate />
      <CloudSea />
      <SkyLanterns />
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
    </>
  );
}
