/**
 * Camera rail: the single continuous flight from the clouds to the villa balcony.
 *
 * Each waypoint has a camera position, a look-at target, and an anchor that says
 * *where in the page* the camera should arrive there: `section` + `at` (0..1 of that
 * section's scroll range). Between anchors the camera travels along two centripetal
 * Catmull-Rom splines (position + target). Repeat a waypoint with a later `at` to "hold".
 *
 * Tune with `?debug` in the URL: it draws both splines, waypoint markers and labels.
 *
 * World layout (units ≈ metres): lake centred at origin (water y = 0), estate on the
 * south shore (z ≈ 55–90), mountains to the north (−z). Lake Villa room interior spans
 * x −5..5, y 4..8, z 56..66 with its window wall facing north.
 */

export const SECTION_IDS = [
  "hero",
  "calm",
  "estate",
  "seasons",
  "rooms",
  "planner",
  "experiences",
  "dining",
  "getting-here",
  "visit",
  "finale",
] as const;

export type SectionId = (typeof SECTION_IDS)[number];

type V3 = [number, number, number];

export interface Waypoint {
  id: string;
  section: SectionId;
  /** 0..1 progress through the section's scroll range at which the camera reaches this point. */
  at: number;
  pos: V3;
  look: V3;
  /** Vertical field of view in degrees (default 42). Wide establishing shots open up. */
  fov?: number;
}

export const DEFAULT_FOV = 42;

export const waypoints: Waypoint[] = [
  // Hero — above the cloud deck, then breaking through to the lake below.
  { id: "clouds", section: "hero", at: 0, pos: [0, 272, 380], look: [0, 205, 130], fov: 50 },
  { id: "breakthrough", section: "hero", at: 0.85, pos: [0, 165, 310], look: [0, 0, 0], fov: 48 },

  // Edge of Calm — descend over the southern hills.
  { id: "ridge", section: "calm", at: 0.35, pos: [-70, 110, 240], look: [-15, 10, 10] },
  { id: "foothills", section: "calm", at: 1, pos: [-100, 88, 168], look: [-5, 6, 40] },

  // Estate — slow aerial orbit around the property.
  { id: "estate-west", section: "estate", at: 0.15, pos: [-92, 62, 118], look: [-25, 4, 70] },
  { id: "estate-south", section: "estate", at: 0.38, pos: [-18, 58, 134], look: [0, 4, 68] },
  { id: "estate-east", section: "estate", at: 0.6, pos: [60, 60, 114], look: [8, 4, 66] },
  { id: "estate-lake", section: "estate", at: 0.82, pos: [86, 30, 36], look: [6, 3, 64] },
  { id: "estate-out", section: "estate", at: 1, pos: [58, 30, 8], look: [-6, 6, 20] },

  // Seasons — high wide view over the lake toward the mountains.
  { id: "season-turn", section: "seasons", at: 0.2, pos: [58, 56, 0], look: [-10, 14, -80], fov: 50 },
  { id: "season-wide", section: "seasons", at: 0.85, pos: [6, 82, 170], look: [0, 22, -150], fov: 58 },

  // Rooms — swoop down over the estate and in through the back of the Lake Villa, facing the lake.
  { id: "villa-approach", section: "rooms", at: 0.1, pos: [10, 30, 112], look: [0, 5, 40] },
  { id: "villa-back-in", section: "rooms", at: 0.22, pos: [4, 8.5, 74], look: [-1, 5.4, 50] },
  { id: "room", section: "rooms", at: 0.32, pos: [3.4, 5.8, 64.2], look: [-2, 5.1, 56], fov: 56 },
  { id: "room-hold", section: "rooms", at: 0.95, pos: [3.2, 5.8, 64.4], look: [-2.2, 5.1, 56], fov: 56 },

  // Content drift — out through the window and along the western shore at golden hour.
  { id: "shore-out", section: "planner", at: 0.5, pos: [-8, 9, 46], look: [-40, 4, 10] },
  { id: "shore-west", section: "experiences", at: 0.5, pos: [-50, 10, 28], look: [-72, 6, -30] },
  { id: "shore-far", section: "dining", at: 0.5, pos: [-82, 14, 0], look: [-20, 4, -50] },
  { id: "lake-high", section: "getting-here", at: 0.5, pos: [-40, 40, -50], look: [30, 5, -20] },
  { id: "return-east", section: "visit", at: 0.3, pos: [70, 28, 44], look: [10, 4, 70] },
  { id: "return-south", section: "visit", at: 1, pos: [24, 46, 104], look: [0, 6, 60] },

  // Finale — through the villa and out onto its balcony at dusk.
  { id: "villa-back", section: "finale", at: 0.35, pos: [1.6, 5.9, 64.8], look: [0, 5.6, 52] },
  { id: "balcony", section: "finale", at: 0.8, pos: [0, 5.75, 53.6], look: [0, 17, -60], fov: 50 },
];

/** Hotspot visibility window (estate section local progress). */
export const ESTATE_TOUR = { start: 0.08, end: 0.92 };

/** Minimum distance between camera and look target, guards against flips. */
export const LOOK_AHEAD_MIN = 6;
