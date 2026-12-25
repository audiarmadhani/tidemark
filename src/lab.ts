// The simulation on its own, without a picture, for tools/lab.mjs.
import { WebGPURenderer } from "three/webgpu";
import { brush, ledger, COUNT } from "./sim/brush";
import * as grid from "./sim/grid";
import { createSim } from "./sim";
import { feel } from "./sim/sand";
import { state } from "./sim/state";

const renderer = new WebGPURenderer();
await renderer.init();
Object.assign(window, { lab: { renderer, sim: createSim(renderer), grid, state, brush, ledger, COUNT, feel }, __ready: true });
