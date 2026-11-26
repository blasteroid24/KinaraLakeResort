import type { RoomId } from "@/data/site";
import { Kit } from "./kit";

/**
 * Room interiors, built in the hero villa's LOCAL frame: floor at y = 0, glass wall (lake) at
 * z = −5, back wall at z = +5, west wall x = −5, east wall (garden window) x = +5.
 * Local so a set can squash into the floor and rise back when rooms switch.
 */

export interface Palette {
  lining: string;
  ceiling: string;
  wood: string;
  linen: string;
  throw: string;
  rug: string;
  cushion: string;
}

export const PALETTES: Record<RoomId, Palette> = {
  "garden-cottage": {
    lining: "#efe5d3",
    ceiling: "#f4ede0",
    wood: "#b88d5e",
    linen: "#f7f3ea",
    throw: "#8ea58a",
    rug: "#c9b48e",
    cushion: "#d9c6a2",
  },
  "lake-villa": {
    lining: "#b98f66",
    ceiling: "#a47b55",
    wood: "#86603f",
    linen: "#f4f1ea",
    throw: "#2f6b67",
    rug: "#d8cbb2",
    cushion: "#9fb7b3",
  },
  "cloud-suite": {
    lining: "#5e4838",
    ceiling: "#4a382c",
    wood: "#3d2c21",
    linen: "#efe9df",
    throw: "#a65a3c",
    rug: "#7c6a58",
    cushion: "#c49a6c",
  },
};

/** Shell finishes shared by all rooms; their colours blend between palettes. */
export function buildFinishes(k: Kit) {
  k.box("wood", [9.5, 0.04, 9.5], [0, 0.03, 0]); // floor boards
  // Back wall lining, leaving the garden picture window (x −0.6..3.4, y 0.8..3.55) open
  k.box("lining", [4.12, 3.85, 0.04], [-2.66, 1.95, 4.74]);
  k.box("lining", [1.32, 3.85, 0.04], [4.06, 1.95, 4.74]);
  k.box("lining", [4.0, 0.8, 0.04], [1.4, 0.4, 4.74]);
  k.box("lining", [4.0, 0.32, 0.04], [1.4, 3.71, 4.74]);
  k.box("lining", [0.04, 3.85, 9.45], [-4.74, 1.95, 0]); // west wall
  k.box("lining", [0.04, 3.85, 3.4], [4.74, 1.95, 3.0]); // east wall, behind the window
  k.box("ceiling", [9.5, 0.05, 9.5], [0, 3.86, 0]);
  // Door to the balcony: a frame inside the glass wall
  k.box("wood", [0.05, 2.3, 0.05], [-0.8, 1.15, -4.78]);
  k.box("wood", [0.05, 2.3, 0.05], [0.8, 1.15, -4.78]);
  k.box("wood", [1.65, 0.05, 0.05], [0, 2.3, -4.78]);
  k.box("metal", [0.03, 0.28, 0.04], [0.62, 1.05, -4.74]); // handle
  // Deck furniture outside the glass (shared by every room)
  for (const lx of [-2.6, 2.6]) {
    k.box("wood", [0.9, 0.22, 2.0], [lx, 0.25, -7.2]);
    k.box("wood", [0.9, 0.5, 0.12], [lx, 0.5, -6.25], [-0.5, 0, 0]);
    k.box("cushion", [0.82, 0.08, 1.4], [lx, 0.4, -7.4]);
  }
  k.cyl("wood", 0.32, 0.45, [0, 0.23, -7.2], 8);
}

function bed(k: Kit, width: number, z: number) {
  const x = -2.65;
  k.box("wood", [0.14, 1.25, width + 0.4], [-3.82, 0.72, z]); // headboard
  k.box("wood", [2.25, 0.32, width], [x, 0.22, z]);
  k.box("linen", [2.15, 0.26, width - 0.08], [x, 0.5, z]);
  const pillows = width > 1.8 ? [-0.48, 0.48] : [-0.38, 0.38];
  for (const pz of pillows) k.box("cushion", [0.42, 0.16, width > 1.8 ? 0.8 : 0.66], [-3.45, 0.71, z + pz]);
  k.box("throw", [0.75, 0.05, width + 0.08], [-1.95, 0.66, z]);
  k.box("throw", [0.75, 0.4, 0.04], [-1.95, 0.46, z + width / 2 + 0.04]);
  // Bedside tables + lamps
  for (const side of [-1, 1]) {
    const tz = z + side * (width / 2 + 0.5);
    k.box("wood", [0.5, 0.5, 0.48], [-3.45, 0.25, tz]);
    k.cyl("metal", 0.03, 0.4, [-3.45, 0.7, tz], 5);
    k.cyl("shade", 0.17, 0.24, [-3.45, 0.98, tz], 8);
  }
  k.box("rug", [3.6, 0.02, width + 1.4], [-1.9, 0.075, z]);
}

function deskAndChair(k: Kit) {
  // Writing desk against the west wall near the glass
  k.box("wood", [0.7, 0.06, 1.5], [-4.3, 0.76, -3.4]);
  for (const dz of [-0.68, 0.68]) for (const dx of [-0.3, 0.3]) k.post("wood", -4.3 + dx, -3.4 + dz, 0, 0.74, 0.05);
  k.cyl("metal", 0.02, 0.4, [-4.45, 0.98, -3.9], 5);
  k.cyl("shade", 0.1, 0.14, [-4.35, 1.2, -3.9], 6);
  // Chair facing the desk
  k.box("wood", [0.5, 0.06, 0.5], [-3.55, 0.48, -3.4]);
  for (const dz of [-0.2, 0.2]) for (const dx of [-0.2, 0.2]) k.post("wood", -3.55 + dx, -3.4 + dz, 0, 0.46, 0.04);
  k.box("wood", [0.05, 0.5, 0.48], [-3.3, 0.75, -3.4]);
}

function pendant(k: Kit, x: number, z: number) {
  k.cyl("metal", 0.012, 1.2, [x, 3.25, z], 4);
  k.cyl("shade", 0.32, 0.22, [x, 2.55, z], 10);
}

export function buildRoom(k: Kit, id: RoomId) {
  if (id === "garden-cottage") {
    bed(k, 1.6, 0.8);
    deskAndChair(k);
    pendant(k, -1.6, 0.8);
    // Window seat under the garden window, with cushions
    k.box("wood", [0.75, 0.42, 5.4], [4.35, 0.21, -1.4]);
    k.box("cushion", [0.7, 0.12, 5.3], [4.35, 0.48, -1.4]);
    for (const cz of [-3.2, -1.4, 0.4]) k.box("throw", [0.18, 0.45, 0.5], [4.6, 0.75, cz]);
    k.box("rug", [1.8, 0.02, 1.2], [2.4, 0.075, -2]);
  } else if (id === "lake-villa") {
    bed(k, 2.0, 0.9);
    deskAndChair(k);
    pendant(k, -1.6, 0.9);
    // Soaking tub by the glass
    k.box("ceramic", [1.75, 0.58, 0.9], [2.7, 0.29, -3.7]);
    k.box("throw", [1.55, 0.02, 0.7], [2.7, 0.55, -3.7]);
    // Daybed along the garden window
    k.box("wood", [0.9, 0.3, 2.2], [4.1, 0.18, -0.6]);
    k.box("cushion", [0.85, 0.16, 2.1], [4.1, 0.4, -0.6]);
  } else {
    bed(k, 2.0, 0.9);
    deskAndChair(k);
    // Fireplace in the back-west corner with a glowing hearth and a metal flue
    k.box("stone", [1.5, 1.1, 0.7], [-3.9, 0.55, 4.25]);
    k.box("ember", [0.9, 0.35, 0.1], [-3.9, 0.42, 3.88]);
    k.cyl("metal", 0.18, 2.8, [-3.9, 2.5, 4.3], 8);
    // Loft beams
    for (const bz of [-3, -1, 1, 3]) k.box("wood", [9.4, 0.22, 0.22], [0, 3.62, bz]);
    // Daybed by the glass
    k.box("wood", [2.3, 0.3, 0.9], [1.6, 0.18, -3.9]);
    k.box("cushion", [2.2, 0.16, 0.85], [1.6, 0.4, -3.9]);
    pendant(k, 1.6, -2.2);
  }
}
