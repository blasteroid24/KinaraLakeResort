/** Dev probe: terrain height, slope and lake distance at candidate estate positions. */
import { lakeDistance, terrainHeight, terrainSlope } from "../src/lib/terrain";

const spots: Record<string, [number, number]> = {
  lakeVilla: [0, 61], lakeVillaW: [-12, 62], lakeVillaE: [12, 63],
  cottage1: [-38, 76], cottage2: [-30, 84], cottage3: [-48, 84], cottage4: [-26, 73],
  cloudSuite: [42, 84], cloud2: [54, 80], pool: [22, 70], yoga: [34, 68],
  spa: [-62, 72], restaurant: [-12, 84], jettyRoot: [-22, 64], jettyTip: [-22, 40], boat: [-12, 38],
};
for (const [k, [x, z]] of Object.entries(spots)) {
  console.log(
    `${k.padEnd(12)} (${x},${z}) h=${terrainHeight(x, z).toFixed(2).padStart(6)} slope=${terrainSlope(x, z).toFixed(2)} e=${lakeDistance(x, z).toFixed(3)}`,
  );
}
// Shoreline (h=0) along z for a few x
for (const x of [-30, -22, -12, 0, 12, 22, 34]) {
  let z = 30;
  while (terrainHeight(x, z) < 0 && z < 120) z += 0.5;
  console.log(`shore at x=${x}: z≈${z}`);
}
