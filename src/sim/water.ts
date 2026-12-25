import { Fn, If, abs, cos, float, max, min, sin, smoothstep, sqrt, vec2, vec4 } from "three/tsl";
import { CELLS, DT, DX, GRAVITY, NX, NZ, cell, here, open, sea, type Kernel, type N } from "./grid";
import { state } from "./state";

const FAST = 6, DRY = 1e-4;

/** Height of the incoming wave above sea level, at the sea edge of row k. Averages to about zero so it does not fill the beach. */
function incoming(k: N): N {
  const c = state.clock.element(0), across = float(k).div(NZ) as N;
  const phase = c.y.add(across.mul(sea.slant)).mul(Math.PI * 2);
  // narrow crests, long troughs, and a slow swell in how high they are along the beach
  const crest = cos(phase).mul(0.5).add(0.5).pow(3).sub(0.3125);
  const uneven = sin(across.mul(7).add(c.x.mul(0.31))).mul(0.18).add(sin(c.x.mul(0.53)).mul(0.14)).add(1);
  // the clock starts on a crest, so the first one swells up from nothing instead of standing there at once
  let height = sea.amp.mul(crest).mul(uneven).mul(smoothstep(0, 2.5, c.x)) as N;
  for (const big of sea.big as N[]) { const t = c.x.sub(big.x).add(across.mul(sea.slant).mul(sea.period)).div(1.1) as N; height = height.add(big.y.mul(t.mul(t).negate().exp())); }
  return height;
}

/** Shallow water with momentum on a staggered grid: depth in the cells, speed on the faces between them. */
function step(from: number): Kernel[] {
  const water = state.water[from], flow = state.flow[from], next = state.water[1 - from], flowNext = state.flow[1 - from];
  const { asked, given, share } = state, sand = state.sand[0];

  const momentum = Fn(() => {
    const { at, i, k } = here();
    const right = cell(i.add(1), k).toVar(), left = cell(i.sub(1), k).toVar(), front = cell(i, k.add(1)).toVar(), back = cell(i, k.sub(1)).toVar();
    const bed = sand.element(at).x.toVar(), depth = water.element(at).x.toVar(), top = bed.add(depth).toVar();
    const v = flow.element(at).toVar(), q = given.element(at).toVar();
    const vR = flow.element(right).toVar(), vL = flow.element(left).toVar(), vF = flow.element(front).toVar(), vB = flow.element(back).toVar();
    const qR = given.element(right).toVar(), qL = given.element(left).toVar(), qF = given.element(front).toVar(), qB = given.element(back).toVar();

    /** Speed and flux through one face. `a` is the axis across it; ins and outs are the fluxes that carry neighbours' speed here. */
    const face = (other: N, speed: N, ins: [N, N][], outs: [N, N][]) => {
      const bed2 = sand.element(other).x.toVar(), depth2 = water.element(other).x.toVar(), top2 = bed2.add(depth2).toVar();
      const sill = max(bed, bed2).toVar(), over = max(top, top2).sub(sill).toVar();
      const u = float(0).toVar(), flux = float(0).toVar();
      If(over.greaterThan(DRY), () => {
        const drop = max(top2, sill).sub(max(top, sill));
        const pull = float(0).toVar(), carried = float(0).toVar();
        for (const [f, s] of ins) { const w = max(f, 0).toVar(); pull.addAssign(w); carried.addAssign(w.mul(speed.sub(s))); }
        for (const [f, s] of outs) { const w = max(f.negate(), 0).toVar(); pull.addAssign(w); carried.addAssign(w.mul(speed.sub(s))); }
        const k2 = min(float(DT / DX).div(max(depth.add(depth2).mul(0.5), 0.004)), float(1).div(pull.add(1e-6)));
        u.assign(speed.sub(k2.mul(carried)).sub(drop.mul((DT * GRAVITY) / DX)));
        // rougher the thinner the water
        u.divAssign(abs(u).mul(DT * GRAVITY * 0.0006).div(over.pow(1.333)).add(1));
        u.assign(u.clamp(-FAST, FAST));
        flux.assign(u.mul(max(u.greaterThan(0).select(top, top2).sub(sill), 0)));
      });
      return [u, flux] as const;
    };

    const sideF = given.element(cell(i.add(1), k.sub(1))).y.toVar(), sideR = given.element(cell(i.sub(1), k.add(1))).x.toVar();
    const [ux, fx] = face(right, v.x,
      [[k.greaterThan(0).select(qB.y.add(sideF).mul(0.5), 0), vB.x], [i.greaterThan(0).select(qL.x.add(q.x).mul(0.5), 0), vL.x]],
      [[q.x.add(qR.x).mul(0.5), vR.x], [q.y.add(qR.y).mul(0.5), vF.x]]);
    const [uz, fz] = face(front, v.y,
      [[i.greaterThan(0).select(qL.x.add(sideR).mul(0.5), 0), vL.y], [k.greaterThan(0).select(qB.y.add(q.y).mul(0.5), 0), vB.y]],
      [[q.y.add(qF.y).mul(0.5), vF.y], [q.x.add(qF.x).mul(0.5), vR.y]]);

    // The front edge is a wall. The right edge is open sea: it sends waves in and lets returning ones leave.
    If(k.equal(NZ - 1), () => { uz.assign(0); fz.assign(0); });
    If(i.equal(NX - 1), () => {
      const wave = incoming(k).toVar(), outside = max(sea.level.add(wave).sub(bed), 0.02).toVar();
      ux.assign(sqrt(float(GRAVITY).div(outside)).mul(top.sub(sea.level).sub(wave.mul(2))).clamp(-FAST, FAST).mul(open));
      fx.assign(ux.mul(ux.greaterThan(0).select(depth, outside)));
    });
    flowNext.element(at).assign(vec2(ux, uz));
    asked.element(at).assign(vec2(fx, fz));
  })().compute(CELLS);

  const limit = Fn(() => {
    const { at, i, k } = here(), q = asked.element(at).toVar();
    const qL = i.greaterThan(0).select(asked.element(cell(i.sub(1), k)).x, 0), qB = k.greaterThan(0).select(asked.element(cell(i, k.sub(1))).y, 0);
    const out = max(q.x, 0).add(max(q.y, 0)).add(max(qL.negate(), 0)).add(max(qB.negate(), 0)).mul(DT / DX);
    share.element(at).assign(min(1, water.element(at).x.div(out.add(1e-9))));
  })().compute(CELLS);

  const move = Fn(() => {
    const { at, i, k } = here(), w = water.element(at).toVar(), mine = share.element(at).toVar(), q = asked.element(at).toVar();
    const load = (s: N) => s.yz.div(max(s.x, 1e-5)).min(vec2(1, 1));
    const own = load(w).toVar(), change = vec4(0).toVar();
    /** What one face brings in, as depth, sand and foam. `sign` is +1 where a positive flux enters this cell. */
    const pass = (flux: N, other: N, inside: N, sign: number, outer = false) => {
      const enters = sign > 0 ? flux.greaterThan(0) : flux.lessThan(0), far = water.element(other).toVar();
      const real = flux.mul(enters.select(outer ? 1 : share.element(other), mine)).mul(inside).toVar();
      const carried = enters.select(outer ? vec2(0) : load(far), own);
      change.addAssign(vec4(real, real.mul(carried), 0).mul(sign));
      return real;
    };
    const right = i.lessThan(NX - 1);
    const fx = float(0).toVar();
    If(right, () => { fx.assign(pass(q.x, cell(i.add(1), k), 1, -1)); }).Else(() => { fx.assign(pass(q.x, at, 1, -1, true)); });
    const fz = pass(q.y, cell(i, k.add(1)), 1, -1);
    const l = cell(i.sub(1), k).toVar(), b = cell(i, k.sub(1)).toVar();
    pass(asked.element(l).x, l, i.greaterThan(0).select(1, 0), 1);
    pass(asked.element(b).y, b, k.greaterThan(0).select(1, 0), 1);
    next.element(at).assign(vec4(max(w.xyz.add(change.xyz.mul(DT / DX)), 0), w.w));
    given.element(at).assign(vec2(fx, fz));
  })().compute(CELLS);
  return [momentum, limit, move];
}

// Every step in a batch sees the same uniforms, so the wave clock lives on the GPU and ticks between them.
const tick = Fn(() => {
  const c = state.clock.element(0);
  c.assign(vec4(c.x.add(DT), c.y.add(float(DT).div(sea.period)), 0, 0));
})().compute(1);

const there = step(0), back = step(1);
export const waterSteps = (count: number): Kernel[] => Array.from({ length: count }, (_, n) => [...(n % 2 ? back : there), tick]).flat();
export const waterPasses = { momentum: there[0], limit: there[1], move: there[2] };
