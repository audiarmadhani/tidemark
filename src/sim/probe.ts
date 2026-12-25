import { Fn, If, Loop, abs, atomicLoad, attributeArray, dot, float, int, max as most, min as least, uniform, vec3, vec4 } from "three/tsl";
import { Vector2, Vector3, type WebGPURenderer } from "three/webgpu";
import { ledger } from "./brush";
import { DEPTH, DX, FLOOR, WIDTH, cell, type N } from "./grid";
import { state } from "./state";

const min = least as (...of: N[]) => N, max = most as (...of: N[]) => N;
/** The few things the game itself must know, gathered into sixteen numbers so reading them back is quick. */
const out = attributeArray(4, "vec4") as N;
const eye = uniform(new Vector3(0, 20, 0)), way = uniform(new Vector3(0, -1, 0)), post = uniform(new Vector2(9.6, 8.2));
const TOP = 5, STEPS = 420;

const gather = Fn(() => {
  const sand = state.sand[0], water = state.water[0], flow = state.flow[0];
  const idx = (x: N, z: N) => cell(int(x.div(DX).floor()), int(z.div(DX).floor()));
  // walk along the pointer's line until it goes under the sand. A line that comes in through the cut side of the beach points at no sand
  const hit = vec4(0).toVar(), wall = float(0).toVar(), over = float(0).toVar(), safe = (v: N): N => abs(v).lessThan(1e-4).select(1e-4, v), turn = vec3(safe(way.x), safe(way.y), safe(way.z)).toVar();
  // only the part of the line inside the box around the beach
  const a = vec3(0, FLOOR, 0).sub(eye).div(turn).toVar(), b = vec3(WIDTH, TOP, DEPTH).sub(eye).div(turn).toVar(), near = min(a, b).toVar(), far = max(a, b).toVar();
  const t = max(max(near.x, near.y), max(near.z, 0)).toVar(), stride = max(min(min(far.x, far.y), far.z).sub(t), 0).div(STEPS).toVar();
  Loop({ start: int(0), end: int(STEPS), type: "int", condition: "<" }, () => {
    const p = (eye as N).add((way as N).mul(t)).toVar(), inside = p.x.greaterThan(0).and(p.z.greaterThan(0)).and(p.x.lessThan(WIDTH)).and(p.z.lessThan(DEPTH));
    If(hit.w.add(wall).equal(0).and(inside).and(stride.greaterThan(0)), () => { const b = sand.element(idx(p.x, p.z)).x; If(p.y.greaterThan(b), () => { over.assign(1); }).ElseIf(over.equal(0).and(b.sub(p.y).greaterThan(0.12)), () => { wall.assign(1); }).ElseIf(wall.equal(0), () => { hit.assign(vec4(p, 1)); }); });
    t.addAssign(stride);
  });
  // then halve the last step until the point is on the sand
  If(hit.w.greaterThan(0), () => {
    const low = dot((hit.xyz as N).sub(eye), way).sub(stride).toVar(), high = low.add(stride).toVar();
    Loop({ start: int(0), end: int(6), type: "int", condition: "<" }, () => { const mid = low.add(high).mul(0.5).toVar(), p = (eye as N).add((way as N).mul(mid)).toVar(); If(p.y.lessThanEqual(sand.element(idx(p.x, p.z)).x), () => { high.assign(mid); }).Else(() => { low.assign(mid); }); });
    const p = (eye as N).add((way as N).mul(high)).toVar(); const s = sand.element(idx(p.x, p.z)).toVar(); hit.assign(vec4(p.x, s.x, p.z, s.w.greaterThan(0.5).select(2, 1)));
  });
  out.element(0).assign(hit);
  const mean = (x: N, z: N, reach: number, step: number, pick: (n: N) => N): N => { const sum = float(0).toVar(); let n = 0; for (let a = -reach; a <= reach; a += step) for (let c = -reach; c <= reach; c += step) { sum.addAssign(pick(idx(x.add(a), z.add(c)).toVar())); n++; } return sum.div(n); };
  const px = post.x as N, pz = post.y as N, at = idx(px, pz).toVar();
  out.element(1).assign(vec4(mean(px, pz, 0.1, 0.1, (n) => sand.element(n).x), mean(px, pz, 0.1, 0.1, (n) => water.element(n).x), flow.element(at).x, flow.element(at).y));
  out.element(2).assign(vec4(mean(hit.x, hit.z, 0.36, 0.12, (n) => sand.element(n).x), sand.element(at).z, 0, mean(hit.x, hit.z, 0.2, 0.1, (n) => sand.element(n).z)));
  // whole numbers go across in two halves, because a float cannot hold all of one
  const l = ledger as N, dug = int(atomicLoad(l.element(0)) as N).toVar() as N, piled = int(atomicLoad(l.element(1)) as N).toVar() as N, low = (n: N) => float(n.bitAnd(0xffff)), high = (n: N) => float(n.shiftRight(16));
  out.element(3).assign(vec4(low(dug), high(dug), low(piled), high(piled)));
})().compute(1);

export interface Reading { hit: { x: number; y: number; z: number; rock: boolean } | null; ground: number; depth: number; push: { x: number; z: number }; around: number; pack: number; serial: number; dug: number; piled: number }

export function createProbe(renderer: WebGPURenderer) {
  let busy = false, count = 0;
  const probe = {
    now: null as Reading | null,
    aim(from: Vector3, along: Vector3) { eye.value.copy(from); way.value.copy(along); },
    /** The number the next reading will carry. A press waits for it, so it lands where the pointer is and not where it was. */
    get next() { return count + 1; },
    watch(x: number, z: number) { post.value.set(x, z); },
    async read(): Promise<Reading> {
      const serial = ++count; renderer.compute(gather);
      const raw = await renderer.getArrayBufferAsync(out.value) as ArrayBuffer, f = new Float32Array(raw), whole = (n: number) => (f[n + 1] << 16) | f[n];
      return probe.now = { hit: f[3] ? { x: f[0], y: f[1], z: f[2], rock: f[3] > 1 } : null, ground: f[4], depth: f[5], push: { x: f[6], z: f[7] }, around: f[8], serial, pack: f[11], dug: whole(12), piled: whole(14) };
    },
    /** Asks again if the last answer has arrived. Never holds up the frame. */
    refresh() { if (busy) return; busy = true; void probe.read().finally(() => { busy = false; }); },
  };
  return probe;
}
export type Probe = ReturnType<typeof createProbe>;
