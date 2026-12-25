import { Fn, float, mix, textureStore, uniform, uvec2, vec2, vec4, attributeArray } from "three/tsl";
import { HalfFloatType, StorageTexture } from "three/webgpu";
import { CELLS, DX, FRAME, NX, NZ, cell, here, type Kernel, type N } from "./grid";
import { state } from "./state";

/**
 * How far the water has carried the foam's pattern, so the lace stretches and curls the way the water really moved.
 * Two copies take turns: each is wiped while the other one is showing, before it gets stretched beyond recognition.
 */
const LIFE = 1.6, sides = [attributeArray(CELLS, "vec4"), attributeArray(CELLS, "vec4")] as N[];
export const drifted = new StorageTexture(NX, NZ); drifted.type = HalfFloatType; drifted.generateMipmaps = false;
/** 0 to 1 through the first copy's life; the second runs half a life behind. */
export const age = uniform(0);
const wipeA = uniform(0), wipeB = uniform(0);

const carry = (from: number): Kernel => Fn(() => {
  const { at, i, k } = here(), old = sides[from], flow = state.flow[0];
  const v = flow.element(at).add(vec2(flow.element(cell(i.sub(1), k)).x, flow.element(cell(i, k.sub(1))).y)).mul(0.5).toVar();
  const move = v.mul(FRAME).toVar(), p = vec2(float(i), float(k)).sub(move.div(DX)).toVar(), c = p.floor().toVar(), f = p.sub(c).toVar();
  const take = (a: number, b: number) => old.element(cell(c.x.add(a).toInt(), c.y.add(b).toInt()));
  const was = mix(mix(take(0, 0), take(1, 0), f.x), mix(take(0, 1), take(1, 1), f.x), f.y);
  const now = was.sub(vec4(move, move)).mul(vec4(wipeA, wipeA, wipeB, wipeB)).toVar();
  sides[1 - from].element(at).assign(now);
  textureStore(drifted, uvec2(i, k), now).toWriteOnly();
})().compute(CELLS);

const passes = [carry(0), carry(1)];
let turn = 0, clock = 0;
/** One pass per simulated frame. */
export function driftStep(): Kernel {
  const before = clock; clock = (clock + FRAME / LIFE) % 1; age.value = clock;
  wipeA.value = clock < before ? 0 : 1; wipeB.value = before < 0.5 && clock >= 0.5 ? 0 : 1;
  return passes[turn = 1 - turn];
}
