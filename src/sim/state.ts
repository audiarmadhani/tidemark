import { attributeArray, storage } from "three/tsl";
import { CELLS, type N } from "./grid";

/** Everything the simulation knows, on the GPU. Paired buffers are read from one side and written to the other. */
export const state = {
  /** depth, suspended sand, foam, speed. The first three are amounts per area. */
  water: [attributeArray(CELLS, "vec4"), attributeArray(CELLS, "vec4")] as N[],
  /** Velocity through the cell's right and front faces. */
  flow: [attributeArray(CELLS, "vec2"), attributeArray(CELLS, "vec2")] as N[],
  /** Flux the momentum step asks for, and what the donor cells could supply. */
  asked: attributeArray(CELLS, "vec2") as N, given: attributeArray(CELLS, "vec2") as N,
  /** Share of the asked outflow a cell can supply. */
  share: attributeArray(CELLS, "float") as N,
  /** height, moisture, packing, rock */
  sand: [attributeArray(CELLS, "vec4"), attributeArray(CELLS, "vec4")] as N[],
  /** seconds, wave phase */
  clock: attributeArray(1, "vec4") as N,
};

/** The same buffer for drawing, which may only read. (toReadOnly() on the node itself would lock the simulation out too.) */
export const seen = (node: N, type: string): N => (storage(node.value, type as never) as N).toReadOnly();
