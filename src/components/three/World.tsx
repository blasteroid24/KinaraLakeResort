"use client";

import { useThree } from "@react-three/fiber";
import { Fragment, lazy, useState, type ReactNode } from "react";
import type { Camera, Object3D, Scene, WebGLRenderer } from "three";
import { experienceStore, useExperience } from "@/store/experience";
import { Layer, compileScene } from "./Layer";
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

const loadEstate = () => import("./estate/Estate");
const loadInteriors = () => import("./estate/Interiors");
const Estate = lazy(() => loadEstate().then((m) => ({ default: m.Estate })));
const EstateDetails = lazy(() => loadEstate().then((m) => ({ default: m.EstateDetails })));
const Interiors = lazy(() => loadInteriors().then((m) => ({ default: m.Interiors })));

/** Streamed layers, in the order the camera meets them. */
const LAYERS: ReactNode[] = [
  <Fragment key="lake">
    <Lake />
    <Rocks />
  </Fragment>,
  <Estate key="estate" />,
  <Fragment key="ground">
    <Grass />
    <ChimneySmoke />
  </Fragment>,
  <EstateDetails key="details" />,
  <Fragment key="interiors">
    <Interiors />
    <SkyLanterns />
  </Fragment>,
];

const LIGHT_GROUPS = [["interior"], ["lanterns"], ["interior", "lanterns"]];

/**
 * Lantern and room lights switch on by time of day and distance, and three compiles a separate shader
 * per light count. Compile those variants up front so dusk and the villa interior don't hitch.
 */
async function warmLightVariants(gl: WebGLRenderer, scene: Scene, camera: Camera) {
  for (const groups of LIGHT_GROUPS) {
    const show = new Set<Object3D>();
    scene.traverse((o) => {
      if (!groups.includes(o.userData.lightGroup)) return;
      for (let p: Object3D | null = o; p; p = p.parent) show.add(p);
    });
    await compileScene(gl, scene, camera, [...show]).catch(() => undefined);
  }
}

/**
 * The opening shot (sky, clouds, mountains, far trees) loads first and is all the loader waits for.
 * The lake, estate and interiors then stream in one layer at a time while the visitor reads the
 * hero. Deep links land inside those layers, so there the loader waits for all of them.
 */
export function World() {
  const tier = useExperience((s) => s.tier);
  const entered = useExperience((s) => s.entered);
  const get = useThree((s) => s.get);
  const k = tier === "low" ? 0.5 : tier === "medium" ? 0.75 : 1;
  const [deepLink] = useState(() => window.location.hash.length > 1);
  const [coreReady, setCoreReady] = useState(false);
  const [layers, setLayers] = useState(1);

  const onCoreReady = () => {
    const s = experienceStore.getState();
    s.setLoaded(0.85);
    setCoreReady(true);
    // Their modules preload their own models, so downloads begin before the layers mount.
    void loadEstate().then(loadInteriors);
    if (!deepLink) {
      s.setSceneReady();
      s.setReady();
    }
  };

  const onLayerReady = (i: number) => {
    if (i < LAYERS.length - 1) {
      setLayers((n) => Math.max(n, i + 2));
      return;
    }
    const s = experienceStore.getState();
    s.setSceneReady();
    s.setReady();
    const { gl, scene, camera } = get();
    void warmLightVariants(gl, scene, camera).then(() => window.setTimeout(s.setStreamed, 1500));
  };

  return (
    <>
      <AtmosphereController />
      <Lights />
      <Layer onReady={onCoreReady}>
        <Sky />
        <Silhouettes />
        <CloudSea />
        {/* Puffs around the descent path so passing through the deck feels volumetric */}
        <Billboards
          kind="cloud"
          seed={11}
          count={Math.round(26 * k)}
          bounds={[
            [-240, 240],
            [168, 200],
            [230, 430],
          ]}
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
          bounds={[
            [-620, 620],
            [200, 300],
            [-760, -460],
          ]}
          scale={[160, 300]}
          aspect={0.38}
          nearFade={80}
        />
        {/* Light hill mist for the descent */}
        <Billboards
          kind="mist"
          seed={37}
          count={Math.round(16 * k)}
          bounds={[
            [-260, 260],
            [30, 70],
            [120, 320],
          ]}
          scale={[90, 170]}
          aspect={0.2}
          opacity={[0.14, 0.32]}
          nearFade={60}
          drift={2}
        />
        <MistPlanes />
        <Weather />
        <Terrain detail={coreReady} />
        <Forest />
        <Birds />
        <SunShafts />
      </Layer>
      {coreReady &&
        (entered || deepLink) &&
        LAYERS.slice(0, layers).map((layer, i) => (
          <Layer key={i} onReady={() => onLayerReady(i)}>
            {layer}
          </Layer>
        ))}
    </>
  );
}
