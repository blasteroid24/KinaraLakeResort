import { createStore, useStore } from "zustand";
import type { RoomId, SeasonId, ViewId } from "@/data/site";
import type { SectionId } from "@/data/rail";

export type QualityTier = "high" | "medium" | "low";
export type WebGLStatus = "pending" | "ok" | "unavailable";

/**
 * UI-level state. Changes rarely (user input, section change), so React components can subscribe.
 * Per-frame values (scroll progress, damped camera t) live in `frame` below, NOT here,
 * so scrolling never triggers React renders.
 */
export interface ExperienceState {
  season: SeasonId;
  /** 0 dawn · 1 day · 2 dusk · 3 night (continuous). */
  timeOfDay: number;
  /** True once the user has moved the time slider; scroll stops driving time until reset. */
  timeOverride: boolean;
  room: RoomId;
  view: ViewId;
  tier: QualityTier;
  webgl: WebGLStatus;
  reducedMotion: boolean;
  debug: boolean;
  activeSection: SectionId;
  loaded: number;
  /** The opening shot is on screen (`ready` can come earlier, from the loader's safety timeout). */
  sceneReady: boolean;
  /** Every scene layer has finished streaming in. */
  streamed: boolean;
  ready: boolean;
  /** Loader has finished its exit; scroll unlocked, hero intro may play. */
  entered: boolean;
  activeHotspot: string | null;
  sound: boolean;

  setSeason: (s: SeasonId) => void;
  setTimeOfDay: (t: number, fromUser?: boolean) => void;
  resetTimeOverride: () => void;
  setRoom: (r: RoomId) => void;
  setView: (v: ViewId) => void;
  setTier: (t: QualityTier) => void;
  setWebgl: (s: WebGLStatus) => void;
  setActiveSection: (s: SectionId) => void;
  setLoaded: (p: number) => void;
  setSceneReady: () => void;
  setStreamed: () => void;
  setReady: () => void;
  setEntered: () => void;
  setActiveHotspot: (id: string | null) => void;
  setSound: (on: boolean) => void;
  toggleSound: () => void;
}

export const experienceStore = createStore<ExperienceState>()((set) => ({
  season: "summer",
  timeOfDay: 1,
  timeOverride: false,
  room: "lake-villa",
  view: "lake",
  tier: "medium",
  webgl: "pending",
  reducedMotion: false,
  debug: false,
  activeSection: "hero",
  loaded: 0,
  sceneReady: false,
  streamed: false,
  ready: false,
  entered: false,
  activeHotspot: null,
  sound: false,

  setSeason: (season) => set({ season }),
  setTimeOfDay: (timeOfDay, fromUser = false) =>
    set((s) => ({ timeOfDay, timeOverride: s.timeOverride || fromUser })),
  resetTimeOverride: () => set({ timeOverride: false }),
  setRoom: (room) => set({ room }),
  setView: (view) => set({ view }),
  setTier: (tier) => set({ tier }),
  setWebgl: (webgl) => set({ webgl }),
  setActiveSection: (activeSection) => set({ activeSection }),
  setLoaded: (loaded) => set((s) => ({ loaded: Math.max(s.loaded, loaded) })),
  setSceneReady: () => set({ sceneReady: true }),
  setStreamed: () => set({ streamed: true }),
  setReady: () => set({ ready: true, loaded: 1 }),
  setEntered: () => set({ entered: true }),
  setActiveHotspot: (activeHotspot) => set({ activeHotspot }),
  setSound: (sound) => set({ sound }),
  toggleSound: () => set((s) => ({ sound: !s.sound })),
}));

export function useExperience<T>(selector: (s: ExperienceState) => T): T {
  return useStore(experienceStore, selector);
}

/**
 * Hot, mutable per-frame values. Written by the scroll driver, read inside `useFrame`.
 * Never put these in React state.
 */
export const frame = {
  /** Raw rail parameter from scroll (0..1). */
  railTarget: 0,
  /** Damped rail parameter actually used by the camera. */
  rail: 0,
  /** Overall page progress 0..1. */
  page: 0,
  /** Global anchor coordinate: section index + local progress (see SmoothScroll). */
  anchor: 0,
  /** Local progress per section, 0..1. */
  local: {} as Record<string, number>,
  /** Scroll-driven time of day (0..3) before user override. */
  scrollTime: 1,
  /** Smoothed atmosphere blend values, written by the scene, read by HTML (CSS vars). */
  night: 0,
  /** Weather and glow mirrors for the soundscape, so audio.ts needs no three.js. */
  rain: 0,
  glow: 0,
  fireflies: 0,
  /** Live camera altitude (world y) for altitude-reactive audio and HUD. */
  camY: 272,
};
