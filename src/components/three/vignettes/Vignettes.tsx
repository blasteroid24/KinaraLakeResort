"use client";

import { createPortal, useFrame, useThree } from "@react-three/fiber";
import { Fragment, Suspense, useEffect, useMemo } from "react";
import { Color, Fog, PerspectiveCamera, Scene, Vector3 } from "three";
import { SECTION_IDS } from "@/data/rail";
import { vignetteEls, vignetteHover } from "@/lib/vignettes";
import { experienceStore, frame, useExperience } from "@/store/experience";
import type { VState } from "./parts";
import { VIGNETTES } from "./scenes";

const EXP = SECTION_IDS.indexOf("experiences");
const prevClear = new Color();
const basePos = new Vector3();
const lookAt = new Vector3();

/**
 * Renders the main scene. Taking over the render loop (priority 1) is what lets the
 * vignettes draw on top of it in the same frame; post-processing can replace this later.
 */
export function MainRender() {
  useFrame(({ gl, scene, camera }) => gl.render(scene, camera), 1);
  return null;
}

/**
 * The Experience cards' mini-scenes, drawn into the ONE canvas with viewport + scissor at
 * each card's slot rect (the slots are transparent holes in the DOM). Same idea as drei's
 * <View>, but a single loop that only runs while the Experiences section is near, measures
 * each slot once per frame, skips off-screen slots, and freezes animation under reduced motion.
 */
export function Vignettes() {
  const gl = useThree((s) => s.gl);
  const ready = useExperience((s) => s.ready);

  const entries = useMemo(
    () =>
      VIGNETTES.map((spec) => {
        const scene = new Scene();
        if (spec.fog) scene.fog = new Fog(spec.fog.color, spec.fog.near, spec.fog.far);
        const camera = new PerspectiveCamera(spec.cam.fov, 1, 0.05, 200);
        camera.position.set(...spec.cam.pos);
        camera.lookAt(...spec.cam.look);
        const v: VState = { t: spec.still, hover: 0, viewH: 300, active: false, camera };
        return { spec, scene, camera, v, bg: new Color(spec.bg) };
      }),
    [],
  );

  // Compile the vignette shaders after the main scene is ready, so entering the section
  // doesn't hitch on first draw.
  useEffect(() => {
    if (!ready) return;
    let cancelled = false;
    const run = async () => {
      for (const e of entries) {
        if (cancelled) return;
        await gl.compileAsync(e.scene, e.camera).catch(() => undefined);
      }
    };
    const id = window.setTimeout(run, 1200);
    return () => {
      cancelled = true;
      window.clearTimeout(id);
    };
  }, [ready, entries, gl]);

  useFrame((state, delta) => {
    const a = frame.anchor;
    const near = a > EXP - 0.75 && a < EXP + 1.3;
    if (!near) {
      for (const e of entries) e.v.active = false;
      return;
    }
    const { size } = state;
    const dpr = gl.getPixelRatio();
    const dt = Math.min(delta, 0.1);
    const reduced = experienceStore.getState().reducedMotion;
    const autoClear = gl.autoClear;
    const clearAlpha = gl.getClearAlpha();
    gl.getClearColor(prevClear);
    gl.autoClear = false;
    let drew = false;

    for (const e of entries) {
      const el = vignetteEls.get(e.spec.id);
      const r = el?.getBoundingClientRect();
      const visible =
        !!r && r.width > 2 && r.height > 2 && r.bottom > 0 && r.top < size.height && r.right > 0 && r.left < size.width;
      e.v.active = visible;
      if (!visible || !r) continue;

      if (!reduced) e.v.t += dt;
      const target = vignetteHover.get(e.spec.id) ? 1 : 0;
      e.v.hover = reduced ? target : e.v.hover + (target - e.v.hover) * Math.min(1, dt * 3);
      e.v.viewH = r.height * dpr;

      // Camera: authored path, or a slow sway; hovering the card eases it closer.
      const cam = e.camera;
      if (e.spec.path) {
        e.spec.path(e.v.t, basePos, lookAt);
      } else {
        basePos.set(...e.spec.cam.pos);
        lookAt.set(...e.spec.cam.look);
        basePos.x += Math.sin(e.v.t * 0.21) * 0.12;
        basePos.y += Math.sin(e.v.t * 0.17 + 1) * 0.04;
      }
      cam.position.copy(basePos).lerp(lookAt, e.v.hover * 0.14);
      cam.lookAt(lookAt);
      const aspect = r.width / r.height;
      if (Math.abs(cam.aspect - aspect) > 1e-3) {
        cam.aspect = aspect;
        cam.updateProjectionMatrix();
      }

      const y = size.height - r.bottom;
      gl.setViewport(r.left, y, r.width, r.height);
      gl.setScissor(r.left, y, r.width, r.height);
      gl.setScissorTest(true);
      gl.setClearColor(e.bg, 1);
      gl.clear(true, true, false);
      gl.render(e.scene, cam);
      drew = true;
    }

    if (drew) {
      gl.setScissorTest(false);
      gl.setViewport(0, 0, size.width, size.height);
    }
    gl.setClearColor(prevClear, clearAlpha);
    gl.autoClear = autoClear;
  }, 2);

  return (
    <>
      {entries.map((e) => (
        <Fragment key={e.spec.id}>
          {createPortal(
            <Suspense fallback={null}>
              <e.spec.Scene v={e.v} />
            </Suspense>,
            e.scene,
          )}
        </Fragment>
      ))}
    </>
  );
}
