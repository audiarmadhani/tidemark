import { Fn, atomicLoad, atomicStore, attributeArray, int, vec2, vec4 } from "three/tsl";
import type { WebGPURenderer } from "three/webgpu";
import { brush, ledger } from "./brush";
import { driftStep } from "./drift";
import { CELLS, SUBSTEPS, here, type Kernel, type N } from "./grid";
import { sandSteps } from "./sand";
import { state } from "./state";
import { waterSteps } from "./water";

const frame: Kernel[] = [...waterSteps(SUBSTEPS), ...sandSteps];
const still = Fn(() => { const { at } = here(); for (const f of state.flow) f.element(at).assign(vec2(0)); state.given.element(at).assign(vec2(0)); state.water[1].element(at).assign(vec4(0)); state.water[0].element(at).w.assign(0); })().compute(CELLS);

const zero = Fn(() => { state.clock.element(0).assign(vec4(0)); })().compute(1);
/** No sand has been moved yet. */
const blank = Fn(() => { for (const n of [0, 1]) atomicStore(ledger.element(n), int(0)); })().compute(1);

/** A copy of the beach to come back to, with the count of the sand moved on it, so the two can never disagree. */
function shelf() {
  const sand = attributeArray(CELLS, "vec4") as N, water = attributeArray(CELLS, "vec4") as N, count = attributeArray(2, "int") as N;
  const copy = (a: N, b: N) => Fn(() => { const { at } = here(); b.element(at).assign(a.element(at)); })().compute(CELLS);
  return { keep: [copy(state.sand[0], sand), copy(state.water[0], water), Fn(() => { for (const n of [0, 1]) count.element(n).assign(atomicLoad(ledger.element(n))); })().compute(1)], bring: [copy(sand, state.sand[0]), copy(water, state.water[0]), Fn(() => { for (const n of [0, 1]) atomicStore(ledger.element(n), count.element(n)); })().compute(1), still] };
}

export function createSim(renderer: WebGPURenderer) {
  const put = (node: N, data: Float32Array) => { node.value.array.set(data); node.value.needsUpdate = true; };
  // made when first needed: most games never fill every shelf
  const shelves = new Map<string, ReturnType<typeof shelf>>(), at = (name: string) => { let s = shelves.get(name); if (!s) shelves.set(name, s = shelf()); return s; };
  return {
    /** Starts over from a beach: (height, moisture, packing, rock) and (depth, sand, foam, speed) for each cell. */
    load(sand: Float32Array, water: Float32Array) { put(state.sand[0], sand); put(state.water[0], water); renderer.compute([still, zero, blank, brush.press]); },
    step(count = 1) { for (let n = 0; n < count; n++) { const f = [...frame, driftStep()]; renderer.compute(brush.uniforms.mode.value ? [brush.press, ...f] : f); } },
    /** Puts a copy of the beach on a named shelf, and brings it back. */
    keep(name: string) { renderer.compute(at(name).keep); },
    bring(name: string) { renderer.compute(at(name).bring); },
    /** Starts the waves from the same moment every time, so a tide sent twice is the same tide. */
    rewind() { renderer.compute(zero); },
    async read(node: N): Promise<Float32Array> { return new Float32Array(await renderer.getArrayBufferAsync(node.value) as ArrayBuffer); },
  };
}
export type Sim = ReturnType<typeof createSim>;
