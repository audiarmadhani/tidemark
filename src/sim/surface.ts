import { Fn, If, Loop, attributeArray, float, int, max, min, mix, normalize, smoothstep, sqrt, textureStore, uniform, uvec2, vec2, vec3, vec4 } from "three/tsl";
import { HalfFloatType, StorageTexture, Vector3 } from "three/webgpu";
import { CELLS, DX, NX, NZ, cell, here, type Kernel, type N } from "./grid";
import { state } from "./state";

// What the picture needs from the simulation, once per drawn frame. Textures, because those can be read smoothly between cells.
const page = () => { const t = new StorageTexture(NX, NZ); t.type = HalfFloatType; t.generateMipmaps = false; return t; };
export const pages = {
  /** sand normal x and z, moisture, packing */
  sand: page(),
  /** depth, foam, sand stirred up, how much the surface focuses light */
  water: page(),
  /** water normal x and z, velocity x and z */
  flow: page(),
  /** sunlight, openness to the sky */
  light: page(),
};
/** Height of the water surface, carried on a little way under the shore so the two surfaces cross cleanly. */
export const surface = attributeArray(CELLS, "float") as N;
export const toSun = uniform(new Vector3(-0.5, 0.62, 0.6).normalize()) as N;

const sand = state.sand[0], water = state.water[0], flow = state.flow[0];

const level = Fn(() => {
  const { at, i, k } = here(), b = sand.element(at).x.toVar(), h = water.element(at).x.toVar();
  const top = b.add(h).toVar();
  If(h.lessThan(0.004), () => {
    const sum = float(0).toVar(), n = float(0).toVar();
    for (let a = -2; a <= 2; a++) for (let c = -2; c <= 2; c++) if (a || c) {
      const o = cell(i.add(a), k.add(c)).toVar(), hn = water.element(o).x.toVar(), w = hn.greaterThan(0.004).select(1 / (a * a + c * c), 0).toVar();
      sum.addAssign(sand.element(o).x.add(hn).mul(w)); n.addAssign(w);
    }
    top.assign(n.greaterThan(0).select(min(sum.div(max(n, 1e-6)), b.sub(0.003)), b.sub(0.06)));
  }).Else(() => {
    // steep fronts ring a little from cell to cell. The picture leaves that out; the simulation keeps it.
    const sum = top.mul(4).toVar(), n = float(4).toVar();
    for (let a = -1; a <= 1; a++) for (let c = -1; c <= 1; c++) if (a || c) {
      const o = cell(i.add(a), k.add(c)).toVar(), hn = water.element(o).x.toVar(), w = hn.greaterThan(0.004).select(a && c ? 1 : 2, 0).toVar();
      sum.addAssign(sand.element(o).x.add(hn).mul(w)); n.addAssign(w);
    }
    top.assign(max(sum.div(n), b.add(0.002)));
  });
  surface.element(at).assign(top);
})().compute(CELLS);

const paint = Fn(() => {
  const { at, i, k } = here(), to = uvec2(i, k);
  const s = sand.element(at).toVar(), w = water.element(at).toVar(), top = surface.element(at).toVar();
  const r = cell(i.add(1), k).toVar(), l = cell(i.sub(1), k).toVar(), f = cell(i, k.add(1)).toVar(), b = cell(i, k.sub(1)).toVar();
  const slope = (hr: N, hl: N, hf: N, hb: N) => normalize(vec3(hl.sub(hr), 2 * DX, hb.sub(hf)));
  const bed = (a: number, c: number) => sand.element(cell(i.add(a), k.add(c))).x.toVar();
  const rf = bed(1, 1), rb = bed(1, -1), lf = bed(-1, 1), lb = bed(-1, -1);
  const n = slope(bed(1, 0).mul(2).add(rf).add(rb).div(4), bed(-1, 0).mul(2).add(lf).add(lb).div(4), bed(0, 1).mul(2).add(rf).add(lf).div(4), bed(0, -1).mul(2).add(rb).add(lb).div(4));
  // the water's own slope ignores dry neighbours, where its surface is only made up
  const tall = (o: N) => water.element(o).x.greaterThan(0.004).select(surface.element(o), top);
  const tr = tall(r).toVar(), tl = tall(l).toVar(), tf = tall(f).toVar(), tb = tall(b).toVar(), wn = slope(tr, tl, tf, tb);
  const bend = tr.add(tl).add(tf).add(tb).sub(top.mul(4)).div(DX * DX);
  let damp: N = s.y.mul(2);
  for (const [a, c, w] of [[1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1], [2, 1, 0.5], [-1, 2, 0.5], [-2, -1, 0.5], [1, -2, 0.5]]) damp = damp.add(sand.element(cell(i.add(a), k.add(c))).y.mul(w));
  textureStore(pages.sand, to, vec4(n.x, n.z, damp.div(8), s.z)).toWriteOnly();
  let froth: N = w.z.mul(4), deep: N = w.x.mul(4);
  for (const [o, m] of [[r, 2], [l, 2], [f, 2], [b, 2], [cell(i.add(1), k.add(1)), 1], [cell(i.sub(1), k.add(1)), 1], [cell(i.add(1), k.sub(1)), 1], [cell(i.sub(1), k.sub(1)), 1]] as [N, number][]) { const near = water.element(o).toVar(); froth = froth.add(near.z.mul(m)); deep = deep.add(near.x.mul(m)); }
  // thin sheets of water step from cell to cell, so there the picture takes the depth of the whole neighbourhood
  textureStore(pages.water, to, vec4(mix(deep.div(16), w.x, smoothstep(0.01, 0.04, w.x)), froth.div(max(deep, 0.004)).min(1), w.y.div(max(w.x, 0.02)), bend.clamp(-20, 20))).toWriteOnly();
  textureStore(pages.flow, to, vec4(wn.x, wn.z, flow.element(at))).toWriteOnly();
})().compute(CELLS);

/** Sunlight and sky, by looking out over the sand from every cell. */
const shade = Fn(() => {
  const { at, i, k } = here(), h = max(sand.element(at).x, surface.element(at)).toVar(), clear = float(1).toVar();
  const across = toSun.xz.div(toSun.y.max(0.05)).toVar(), run = across.length().toVar(), way = across.div(run).toVar();
  const wide = way.x.abs().greaterThan(way.y.abs()).toVar(), major = max(way.x.abs(), way.y.abs()).toVar();
  const dist = float(DX * 1.2).toVar();
  Loop({ start: int(0), end: int(26), type: "int", condition: "<" }, () => {
    // whole steps along the longer axis, so only two cells have to be mixed
    const n = dist.div(DX).mul(major).round().max(1).toVar(), far = n.div(major).mul(DX).toVar(), p = vec2(float(i), float(k)).add(way.mul(n.div(major))).toVar();
    const lo = p.add(1e-4).floor().toVar(), part = p.sub(lo).clamp(0, 1).toVar();
    const inside = p.x.greaterThanEqual(0).and(p.y.greaterThanEqual(0)).and(p.x.lessThan(NX)).and(p.y.lessThan(NZ));
    const a = sand.element(cell(int(lo.x), int(lo.y))).x, b = sand.element(cell(int(lo.x).add(wide.select(int(0), int(1))), int(lo.y).add(wide.select(int(1), int(0))))).x;
    const o = a.add(b.sub(a).mul(wide.select(part.y, part.x))), ray = h.add(far.div(run));
    clear.assign(min(clear, inside.select(ray.sub(o).div(far).mul(9).add(0.5), 1)));
    dist.assign(dist.mul(1.13).add(DX * 0.55));
  });
  const closed = float(0).toVar();
  for (const [reach, count] of [[2, 6], [6, 8], [13, 8]]) for (let n = 0; n < count; n++) {
    const a = ((n + reach * 0.37) / count) * Math.PI * 2, x = Math.round(Math.cos(a) * reach), z = Math.round(Math.sin(a) * reach);
    const rise = sand.element(cell(i.add(x), k.add(z))).x.sub(h).div(Math.hypot(x, z) * DX);
    closed.addAssign(max(rise, 0).div(sqrt(rise.mul(rise).add(1))).div(count * 3));
  }
  textureStore(pages.light, uvec2(i, k), vec4(smoothstep(0, 1, clear.clamp(0, 1)), float(1).sub(closed.mul(1.25)).clamp(0.2, 1), 0, 1)).toWriteOnly();
})().compute(CELLS);

export const surfacePasses: Kernel[] = [level, paint, shade];
