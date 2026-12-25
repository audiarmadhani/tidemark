import { instanceIndex, int, uniform } from "three/tsl";
import { Vector2, type ComputeNode } from "three/webgpu";

// TSL's types do not follow arithmetic between nodes well enough to be worth it here.
export type N = any;
export type Kernel = ComputeNode;

const wanted = Number(new URLSearchParams(location.search).get("grid") ?? 512);

/** The beach is 25.6 by 16 units. x runs from the land (0) out to sea, z across the beach. */
export const WIDTH = 25.6, DEPTH = 16;
export const NX = wanted, NZ = Math.round((wanted * DEPTH) / WIDTH), CELLS = NX * NZ, DX = WIDTH / NX;
/** Nothing can be dug below this. */
export const FLOOR = -2.4;
export const GRAVITY = 6;

/** Water steps in one frame's step of 1/60 s. Even, so the state always ends in the same buffer. */
export const SUBSTEPS = Math.max(4, 2 * Math.ceil((4 * NX) / 512 / 2)), FRAME = 1 / 60, DT = FRAME / SUBSTEPS;

/** Column, row and index of the cell a compute pass is working on. */
export function here() {
  const at = int(instanceIndex).toVar() as N;
  return { at, i: at.mod(NX).toVar() as N, k: at.div(NX).toVar() as N };
}
/** Index of a cell, held inside the grid. */
export const cell = (i: N, k: N): N => k.clamp(0, NZ - 1).mul(NX).add(i.clamp(0, NX - 1));

/** The sea outside the grid. The water rises and falls to `level`, and waves come in on top of it. */
export const sea = {
  level: uniform(0), amp: uniform(0), period: uniform(4),
  /** How much later a wave reaches one end of the beach than the other, in periods. */
  slant: uniform(0),
  /** Two large waves: when each arrives on the sea's clock, and how high. */
  big: [uniform(new Vector2(-100, 0)), uniform(new Vector2(-100, 0))],
};
/** 1 in play. 0 closes the sea edge and stops water soaking away, so totals can be checked. */
export const open = uniform(1);
