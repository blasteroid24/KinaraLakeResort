"use client";

import { useThree } from "@react-three/fiber";
import { Suspense, useEffect, useRef, type ReactNode, type RefObject } from "react";
import {
  HalfFloatType,
  WebGLRenderTarget,
  type Camera,
  type Group,
  type Object3D,
  type Scene,
  type WebGLRenderer,
} from "three";
import { assetsSettled } from "@/lib/assets";
import { postMode } from "@/lib/quality";
import { uploadNext } from "@/lib/textures";
import { experienceStore } from "@/store/experience";

const nextFrame = () => new Promise<void>((r) => requestAnimationFrame(() => r()));

/**
 * Compiles every material in the scene without blocking. three bakes tone mapping and output colour
 * space into the program based on the *current render target*, so with post-processing on this must
 * run with an HDR target bound, or every shader is compiled a second time on first draw.
 */
export async function compileScene(
  gl: WebGLRenderer,
  scene: Scene,
  camera: Camera,
  reveal: Object3D[] = [],
) {
  const target =
    postMode(experienceStore.getState().tier) === "none"
      ? null
      : new WebGLRenderTarget(1, 1, { type: HalfFloatType });
  const previous = gl.getRenderTarget();
  const was = reveal.map((o) => o.visible);
  // Visible only during the synchronous part, so lights inside count towards the shader variant.
  reveal.forEach((o) => (o.visible = true));
  if (target) gl.setRenderTarget(target);
  let done: Promise<unknown>;
  try {
    done = gl.compileAsync(scene, camera);
  } finally {
    gl.setRenderTarget(previous);
    reveal.forEach((o, i) => (o.visible = was[i]));
    target?.dispose();
  }
  await done;
}

function Reveal({ group, onReady }: { group: RefObject<Group | null>; onReady?: () => void }) {
  const gl = useThree((s) => s.gl);
  const scene = useThree((s) => s.scene);
  const get = useThree((s) => s.get);
  const callback = useRef(onReady);

  useEffect(() => {
    let alive = true;
    (async () => {
      await assetsSettled();
      await nextFrame();
      if (!alive || !group.current) return;
      await compileScene(gl, scene, get().camera, [group.current]).catch(() => undefined);
      // One texture upload per frame instead of all of them in the frame the layer appears.
      while (alive && uploadNext(gl)) await nextFrame();
      if (!alive || !group.current) return;
      group.current.visible = true;
      gl.shadowMap.needsUpdate = true;
      await nextFrame();
      await nextFrame();
      if (alive) callback.current?.();
    })();
    return () => {
      alive = false;
    };
  }, [gl, scene, get, group]);

  return null;
}

/**
 * A slice of the world that stays hidden until its models and textures are downloaded, its shaders
 * compiled and its textures on the GPU. It then appears complete, without a long frame.
 */
export function Layer({ children, onReady }: { children: ReactNode; onReady?: () => void }) {
  const group = useRef<Group>(null);
  return (
    <group ref={group} visible={false}>
      <Suspense fallback={null}>
        {children}
        <Reveal group={group} onReady={onReady} />
      </Suspense>
    </group>
  );
}
