"use client";

import dynamic from "next/dynamic";
import { Component, useEffect, type ReactNode } from "react";
import { initAssets, preloadCore } from "@/lib/assets";
import { detectTier, hasWebGL, postMode } from "@/lib/quality";
import { experienceStore, useExperience } from "@/store/experience";

const Experience = dynamic(() => import("./Experience"), { ssr: false });

class SceneErrorBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  componentDidCatch(error: unknown) {
    console.error("[kinara] scene failed, switching to static fallback", error);
    experienceStore.getState().setWebgl("unavailable");
  }
  render() {
    return this.state.failed ? null : this.props.children;
  }
}

/** Mounts the single persistent canvas, or nothing when WebGL is unavailable (HTML fallback takes over). */
export function SceneRoot() {
  const webgl = useExperience((s) => s.webgl);
  const ready = useExperience((s) => s.sceneReady);

  useEffect(() => {
    const ok = hasWebGL();
    const tier = ok ? detectTier() : "low";
    if (ok) {
      // Start the opening shot's downloads now, alongside the scene code rather than after it.
      initAssets(tier);
      preloadCore();
      if (postMode(tier) !== "none") void import("./Effects");
    }
    experienceStore.setState({ webgl: ok ? "ok" : "unavailable", tier });
    if (!ok) experienceStore.getState().setReady();
  }, []);

  useEffect(() => {
    document.documentElement.dataset.webgl = webgl;
  }, [webgl]);

  if (webgl !== "ok") return null;
  return (
    <div
      className="fixed inset-0 z-0 transition-opacity duration-[1800ms] ease-[var(--ease-drift)]"
      style={{ opacity: ready ? 1 : 0 }}
      aria-hidden="true"
    >
      <SceneErrorBoundary>
        <Experience />
      </SceneErrorBoundary>
    </div>
  );
}
