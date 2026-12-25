import { Fn, If, abs, exp, float, length, max, min, mix, smoothstep, uniform, vec2, vec4 } from "three/tsl";
import { CELLS, DX, FLOOR, FRAME, NX, NZ, cell, here, open, sea, type Kernel, type N } from "./grid";
import { brush } from "./brush";
import { state } from "./state";

/** Numbers that decide how long things stand. Kept together because the balance tests turn them. */
export const feel = { scour: 0.08, side: 2.5, soak: 0.55, settle: 1.6, dry: 0.02, crumble: 0.2 };

const water = state.water[0], flow = state.flow[0];

/** 1 while the tide is on. Sand does not dry out while the player is thinking. */
export const weather = { drying: uniform(0) };

/** How steep sand can stand, as rise over run. Loose sand slides at 32 degrees; damp and packed it stands almost upright; soaked it gives way. */
const steepest = (moist: N, pack: N): N => {
  const damp = smoothstep(0.08, 0.4, moist), soaked = smoothstep(0.78, 1, moist);
  return mix(mix(0.62, 1.05, damp), 0.45, soaked).add(pack.pow(4).mul(45).mul(mix(0.7, 1, damp)).mul(float(1).sub(soaked.mul(0.5))));
};

/** Exchange between running water and the sand under it, foam, soaking and drying. Touches only its own cell. */
const settle = Fn(() => {
  const { at, i, k } = here(), sand = state.sand[0], s = sand.element(at).toVar(), w = water.element(at).toVar();
  const v = flow.element(at).toVar(), l = i.greaterThan(0).select(flow.element(cell(i.sub(1), k)).x, 0).toVar(), b = k.greaterThan(0).select(flow.element(cell(i, k.sub(1))).y, 0).toVar();
  const speed = length(vec2(v.x.add(l), v.y.add(b)).mul(0.5)).toVar(), wet = smoothstep(0.004, 0.03, w.x).toVar();
  const loose = float(1).sub(s.z).toVar();

  // running water picks sand up, slow water puts it down
  const bite = max(speed.mul(speed).sub(loose.mul(-0.9).add(1.15)), 0).min(6).mul(wet).mul(loose.mul(0.9).add(0.1)).mul(float(1).sub(s.w));
  const up = min(bite.mul(feel.scour * FRAME), max(w.x.mul(0.18).sub(w.y), 0)).min(max(s.x.sub(FLOOR), 0)).toVar();
  const calm = float(1).sub(smoothstep(0.25, 1.1, speed));
  const down = w.y.mul(min(calm.mul(feel.settle * FRAME).div(max(w.x, 0.05)).add(w.x.lessThan(0.006).select(1, 0)), 1)).toVar();
  s.x.addAssign(down.sub(up));
  w.y.addAssign(up.sub(down));
  s.z.assign(mix(s.z, 0.45, down.mul(12).min(1)));

  // foam where water piles into itself, gone in a few seconds
  const squeeze = l.sub(v.x).add(b.sub(v.y)).div(DX).toVar();
  const churn = smoothstep(0.9, 3.4, squeeze).mul(smoothstep(0.15, 0.6, speed)).mul(wet)
    // a hole being dug at the water's edge would fill with froth and hide itself
    .mul(mix(smoothstep(1.3, 0.7, length(vec2(float(i).add(0.5), float(k).add(0.5)).mul(DX).sub(brush.uniforms.b))).mul(0.8).oneMinus(), 1, weather.drying));
  const foam = w.z.div(max(w.x, 1e-4)).min(1).toVar();
  // thick froth collapses within a second; the thin web it leaves lasts
  const fade = mix(float(0.34), float(2.4), smoothstep(0.35, 0.95, foam)).add(smoothstep(0.05, 0.012, w.x).mul(0.5));
  foam.assign(max(foam.mul(exp(fade.mul(-FRAME))).sub(FRAME * 0.018), foam.add(churn.mul(FRAME * 18)).min(churn.mul(1.2).min(1))).max(0));
  w.z.assign(foam.mul(w.x));
  w.w.assign(max(speed, w.w.mul(0.86)));

  // thin water above the sea soaks away, and leaves the sand wet
  const high = smoothstep(0.02, 0.2, s.x.sub(sea.level)).mul(open);
  w.x.assign(max(w.x.sub(high.mul(FRAME).mul(mix(0.012, 0.004, smoothstep(0.02, 0.2, w.x)))), 0));
  If(w.x.lessThan(0.0006).and(open.greaterThan(0.5)), () => { s.x.addAssign(w.y); w.assign(vec4(0, 0, 0, w.w)); });
  // sand near sea level never dries out
  const damp = smoothstep(0.55, 0.05, s.x.sub(sea.level)).mul(0.5);
  s.y.assign(w.x.greaterThan(0.004).select(min(s.y.add(FRAME * 3), 1), max(s.y.sub(float(weather.drying).mul(FRAME * feel.dry)), damp)));
  sand.element(at).assign(s);
  water.element(at).assign(w);
})().compute(CELLS);

/** Sand sliding between neighbours: slopes that are too steep, wall feet eaten by water, and the smoothing hand. Both cells of a pair work out the same amount, so none is lost. */
function slide(from: number): Kernel {
  const sand = state.sand[from], next = state.sand[1 - from];
  return Fn(() => {
    const { at, i, k } = here(), s = sand.element(at).toVar(), w = water.element(at).toVar();
    const gain = float(0).toVar(), arrived = float(0).toVar(), soak = float(0).toVar(), wetIn = float(0).toVar();
    for (let a = -1; a <= 1; a++) for (let c = -1; c <= 1; c++) if (a || c) {
      const i2 = i.add(a), k2 = k.add(c), inside = i2.greaterThanEqual(0).and(i2.lessThan(NX)).and(k2.greaterThanEqual(0)).and(k2.lessThan(NZ));
      If(inside, () => {
        const other = k2.mul(NX).add(i2).toVar(), n = sand.element(other).toVar(), nw = water.element(other).toVar();
        const diagonal = a !== 0 && c !== 0, run = DX * (diagonal ? Math.SQRT2 : 1), part = diagonal ? 0.04 : 0.085;
        const drop = s.x.sub(n.x).toVar(), above = drop.greaterThan(0).toVar(), tall = abs(drop).toVar();
        // most of the beach is flat and still
        If(tall.greaterThan(0.02).or(brush.patting), () => {
        const high = above.select(s, n).toVar(), low = above.select(nw, w).toVar();
        const flows = max(tall.sub(steepest(high.y, high.z).mul(run)), 0).mul(part).toVar();
        // water moving along the foot of a wall undercuts it, and an upright one nearly as fast as a sloping one
        const touch = min(low.x.div(max(tall.mul(0.3), 0.02)), 1).mul(smoothstep(0.02, 0.12, tall)).mul(smoothstep(0.006, 0.05, low.x));
        const cut = max(low.w.sub(high.z.mul(0.5).add(0.25)), 0).min(3).mul(touch).mul(float(1.06).sub(high.z)).mul(feel.side * FRAME * 0.5 * part * 2.2);
        flows.addAssign(min(cut, tall.mul(part)));
        // and a bank being washed crumbles back into a smooth slope instead of leaving fins
        flows.addAssign(max(tall.sub(run * 1.5), 0).mul(part * feel.crumble).mul(touch).mul(smoothstep(0.15, 0.9, low.w)).mul(float(1.1).sub(high.z)));
        // the hand
        const mid = vec2(float(i).add(a / 2 + 0.5), float(k).add(c / 2 + 0.5)).mul(DX);
        // it moves sand less and less as the sand gets firm, so patting on does not flatten a finished wall
        flows.addAssign(tall.mul(part * 0.55).mul(brush.smoothing(mid)).mul(smoothstep(0.86, 0.6, min(s.z, n.z)).mul(0.85).add(0.15)));
        flows.mulAssign(float(1).sub(s.w).mul(float(1).sub(n.w)));
        If(above, () => { gain.subAssign(flows); }).Else(() => { gain.addAssign(flows); arrived.addAssign(flows); wetIn.addAssign(flows.mul(n.y)); });
        });
        // water standing against it soaks in sideways
        soak.assign(max(soak, smoothstep(0, 0.6, nw.x.add(n.x).sub(s.x.sub(0.5))).mul(smoothstep(0.02, 0.1, nw.x))));
      });
    }
    const fresh = arrived.div(arrived.add(0.05)).toVar();
    s.x.addAssign(gain);
    s.y.assign(mix(s.y, wetIn.div(max(arrived, 1e-6)), arrived.greaterThan(1e-6).select(fresh, 0)));
    s.y.assign(max(s.y, min(s.y.add(soak.mul(feel.soak * FRAME * 0.5)), 0.93)));
    s.z.assign(mix(s.z, 0.2, fresh.mul(brush.smoothing(vec2(float(i).add(0.5), float(k).add(0.5)).mul(DX)).oneMinus())));
    // being soaked and washed slowly undoes the packing
    s.z.subAssign(soak.mul(smoothstep(0.3, 1.5, w.w)).mul(FRAME * 0.02).min(s.z));
    next.element(at).assign(s);
  })().compute(CELLS);
}

export const sandSteps: Kernel[] = [settle, slide(0), slide(1)];
