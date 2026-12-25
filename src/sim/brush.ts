import { Fn, If, abs, atan, atomicAdd, attributeArray, cos, dot, float, int, length, max, min, mix, smoothstep, uniform, vec2 } from "three/tsl";
import { Vector2, Vector3 } from "three/webgpu";
import { CELLS, DX, FLOOR, here, sea, type N } from "./grid";
import { state } from "./state";

export const MODES = { none: 0, dig: 1, pile: 2, smooth: 3, tower: 4 } as const;
export type Mode = keyof typeof MODES;

/** The hand: a stroke from a to b this frame. */
const u = { mode: uniform(0), a: uniform(new Vector2()), b: uniform(new Vector2()), radius: uniform(0.5), rate: uniform(0), base: uniform(0), height: uniform(1), kept: uniform(new Vector3()), brim: uniform(99) };

/** Distance to the stroke. */
const reach = (p: N): N => {
  const pa = p.sub(u.a), ba = u.b.sub(u.a), t = dot(pa, ba).div(max(dot(ba, ba), 1e-6)).clamp(0, 1);
  return length(pa.sub(ba.mul(t)));
};
const soft = (d: N): N => smoothstep(1, 0.25, d.div(u.radius));

/** Tenths of a millimetre, so to speak: heights are counted in whole numbers because only those can be summed across cells. */
export const COUNT = 8192;
/** Sand taken out and put down by hand since the start, in cell heights. */
export const ledger = attributeArray(2, "int").toAtomic() as N;

/** The bucket's print: a tapered drum with teeth around the top. */
const drum = (p: N): N => {
  const d = p.sub(u.b).toVar(), r = length(d).div(u.radius), angle = atan(d.y, d.x);
  const teeth = smoothstep(-0.15, 0.15, cos(angle.mul(7))).mul(smoothstep(0.52, 0.58, r));
  const top = mix(0.86, 1, teeth);
  // sides lean in: full height at 0.8 of the radius, none at the rim
  return top.mul(smoothstep(1.02, 0.8, r));
};

/** 0 on the flag's own patch, which the hand must leave alone, and 1 outside it. */
const open = (p: N): N => smoothstep(u.kept.z.sub(0.12), u.kept.z.add(0.06), length(p.sub(u.kept.xy)));

const press = Fn(() => {
  const { at, i, k } = here(), sand = state.sand[0], s = sand.element(at).toVar();
  const p = vec2(float(i).add(0.5), float(k).add(0.5)).mul(DX).toVar(), d = reach(p).toVar(), free = float(1).sub(s.w).mul(open(p)).toVar();
  If(d.lessThan(u.radius.mul(1.1)).and(s.w.lessThan(0.5)), () => {
    const change = float(0).toVar(), m = u.mode;
    If(m.equal(MODES.dig), () => {
      // and no deeper near the flag than would leave its patch standing
      const least = max(u.brim.sub(0.25).sub(length(p.sub(u.kept.xy)).sub(u.kept.z).max(0).mul(0.9)), FLOOR);
      change.assign(min(soft(d).mul(u.rate), max(s.x.sub(u.kept.z.greaterThan(0).select(least, FLOOR)), 0)).negate());
      // deeper sand is damper
      s.y.assign(max(s.y, smoothstep(1.3, 0, s.x.sub(sea.level)).mul(0.55).mul(soft(d))));
    }).ElseIf(m.equal(MODES.pile), () => {
      // no higher near the flag than would stay out of its ring of stones, or a pile beside it slides in and lifts it
      const most = u.brim.add(length(p.sub(u.kept.xy)).sub(u.kept.z).max(0).mul(0.85));
      change.assign(min(soft(d).mul(u.rate), max(most.sub(s.x), 0)));
      const share = change.div(change.add(0.06));
      s.y.assign(mix(s.y, max(s.y, 0.5), share)); s.z.assign(mix(s.z, 0.25, share));
    }).ElseIf(m.equal(MODES.smooth), () => {
      s.z.assign(max(s.z, min(s.z.add(soft(d).mul(u.rate).mul(free)), 0.84)));
      s.y.assign(max(s.y, soft(d).mul(0.3)));
    }).ElseIf(m.equal(MODES.tower), () => {
      const shape = drum(p).toVar(), to = u.base.add(shape.mul(u.height));
      If(shape.greaterThan(0.01).and(to.greaterThan(s.x)), () => { change.assign(to.sub(s.x)); s.y.assign(max(s.y, 0.55)); s.z.assign(0.86); });
    });
    change.mulAssign(free);
    const counted = int(abs(change).mul(COUNT).round()).toVar(), exact = float(counted).div(COUNT);
    If(change.lessThan(0), () => { s.x.subAssign(exact); atomicAdd(ledger.element(0), counted); }).Else(() => { s.x.addAssign(exact); atomicAdd(ledger.element(1), counted); });
    sand.element(at).assign(s);
  });
})().compute(CELLS);

export const brush = {
  press, uniforms: u,
  patting: u.mode.equal(MODES.smooth) as N,
  /** 1 where the smoothing hand is, 0 elsewhere. */
  smoothing: (p: N): N => u.mode.equal(MODES.smooth).select(soft(reach(p)).mul(open(p)), 0),
  set(mode: Mode, a: { x: number; z: number }, b: { x: number; z: number }, radius: number, rate: number, base = 0, height = 1) {
    u.mode.value = MODES[mode]; u.a.value.set(a.x, a.z); u.b.value.set(b.x, b.z); u.radius.value = radius; u.rate.value = rate; u.base.value = base; u.height.value = height;
  },
  /** A round patch the hand cannot dig or pile on, and the height of the sand in it. Radius 0 for none. */
  keepOff(x: number, z: number, radius: number, ground: number) { u.kept.value.set(x, z, radius || -1); u.brim.value = radius ? ground + 0.05 : 99; },
  lift() { u.mode.value = 0; },
};

