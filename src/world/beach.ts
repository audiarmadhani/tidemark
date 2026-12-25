import { DataTexture, DataUtils, HalfFloatType, LinearFilter, RGBAFormat } from "three/webgpu";
import { CELLS, DX, FLOOR, NX, NZ } from "../sim/grid";
import { smooth, type Beach } from "../beaches/kit";
import { random } from "./noise";

/** Nobody may dig, pile or pat this close to the flag, so it has to be defended and not just raised or buried. */
export const YARD = 0.62;

export const rockTop = (b: Beach, x: number, z: number) => { let y = -9; for (const r of b.rocks) { const d = Math.hypot(x - r.x, z - r.z) / (r.r * 0.94); if (d < 1) y = Math.max(y, b.ground(r.x, r.z) + r.h * Math.sqrt(1 - d * d) * 0.7 - 0.1); } return y; };
/** True where neither a rock nor bedrock is in the way, with a little room around it. */
export const clearOf = (b: Beach) => (x: number, z: number) => rockTop(b, x, z) < -5 && (!b.stone || b.stone(x, z) < b.ground(x, z) - 0.02);
/** Height something stands at before anyone touches the sand. */
export const standing = (b: Beach, x: number, z: number) => Math.max(b.ground(x, z), b.stone?.(x, z) ?? -9);

const solid = new Uint16Array(CELLS * 4);
/** For drawing. r: how far a loose rock stands above the sand, so water over a sunken one keeps the colour of the depth around it. g: 1 on bedrock. */
export const solids = new DataTexture(solid, NX, NZ, RGBAFormat, HalfFloatType);
solids.minFilter = solids.magFilter = LinearFilter;

/** Heights of every cell, worked out once per beach because both the sea and the picture need them. */
let surveyed: { of: Beach; beds: Float32Array; stones: Float32Array; rocks: Float32Array } | null = null;
function survey(b: Beach) {
  if (surveyed?.of === b) return surveyed;
  const beds = new Float32Array(CELLS), stones = new Float32Array(CELLS).fill(-9), rocks = new Float32Array(CELLS).fill(-9);
  for (let k = 0, n = 0; k < NZ; k++) for (let i = 0; i < NX; i++, n++) { const x = (i + 0.5) * DX, z = (k + 0.5) * DX; beds[n] = b.ground(x, z); if (b.stone) stones[n] = b.stone(x, z); rocks[n] = rockTop(b, x, z); }
  return surveyed = { of: b, beds, stones, rocks };
}

export interface Made { sand: Float32Array; water: Float32Array }
/** A beach at low tide, ready for the simulation. */
export function makeBeach(b: Beach): Made {
  const sand = new Float32Array(CELLS * 4), water = new Float32Array(CELLS * 4), r = random(4), { beds, stones, rocks } = survey(b);
  for (let k = 0; k < NZ; k++) for (let i = 0; i < NX; i++) {
    const n = k * NX + i, bed = beds[n], stone = stones[n], rock = rocks[n], top = Math.max(rock, stone), hard = top > bed + (rock > stone ? 0.03 : 0) ? 1 : 0;
    const y = Math.max(FLOOR, hard ? top : bed + (r() - 0.5) * 0.004);
    sand[n * 4] = y; sand[n * 4 + 1] = y < 0.02 ? 1 : smooth(0.6, 0.05, y) * 0.5; sand[n * 4 + 2] = 0.62; sand[n * 4 + 3] = hard;
    water[n * 4] = Math.max(0, -y);
  }
  return { sand, water };
}
/** How high the sea must stand before it finds its way to each cell. A hollow behind a ridge stays dry until the ridge is under water. */
function wayIn(b: Beach) {
  const { beds, stones, rocks } = survey(b), way = new Float32Array(CELLS).fill(9), LOW = -3, STEP = 0.01, shelves: number[][] = Array.from({ length: 900 }, () => []);
  const put = (n: number, from: number) => { const y = Math.max(from, beds[n], stones[n], rocks[n]); if (y >= way[n]) return; way[n] = y; shelves[Math.min(899, Math.max(0, Math.floor((y - LOW) / STEP)))].push(n); };
  for (let k = 0; k < NZ; k++) put(k * NX + NX - 1, -9);
  for (const shelf of shelves) for (let q = 0; q < shelf.length; q++) { const n = shelf[q], i = n % NX, y = way[n]; if (i) put(n - 1, y); if (i < NX - 1) put(n + 1, y); if (n >= NX) put(n - NX, y); if (n < CELLS - NX) put(n + NX, y); }
  return way;
}
/** Tells the picture where the solid things are, and where the sea can come in. */
export function showSolids(b: Beach) {
  const { beds, stones, rocks } = survey(b), way = wayIn(b), at = (i: number, k: number) => { const n = Math.min(NZ - 1, Math.max(0, k)) * NX + Math.min(NX - 1, Math.max(0, i)); return stones[n] >= beds[n]; };
  for (let k = 0; k < NZ; k++) for (let i = 0; i < NX; i++) {
    const c = k * NX + i, n = c * 4, bed = Math.max(beds[c], stones[c]), top = rocks[c];
    solid[n] = DataUtils.toHalfFloat(top > bed + 0.03 ? top - bed : 0); solid[n + 1] = DataUtils.toHalfFloat(at(i, k) || at(i - 1, k) || at(i + 1, k) || at(i, k - 1) || at(i, k + 1) ? 1 : 0); solid[n + 2] = DataUtils.toHalfFloat(way[c]); // a cell wider, so no teeth of sand show along its foot
  }
  solids.needsUpdate = true;
}
