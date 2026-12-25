import { BufferAttribute, BufferGeometry, Color, Mesh, MeshBasicNodeMaterial } from "three/webgpu";
import { Fn, abs, atan, attribute, float, fwidth, length, max, mix, normalize, positionLocal, positionWorld, smoothstep, sqrt, texture, time, uniform, varying, vec2, vec3, vertexIndex } from "three/tsl";
import { DEPTH, DX, FLOOR, NX, NZ, WIDTH, type N } from "../sim/grid";
import { seen, state } from "../sim/state";
import { pages, surface, toSun } from "../sim/surface";
import { cast, lit, paint } from "./light";
import { solids } from "./beach";
import { noiseTexture, slopeTexture } from "./noise";

export const noise = noiseTexture(), slopes = slopeTexture();
/** Where on the beach a point is, for reading the simulation's textures. */
export const onBeach = (p: N): N => p.xz.div(vec2(WIDTH, DEPTH));

/** One corner per cell. Heights come from the simulation in the vertex shader. */
export function sheet() {
  const p = new Float32Array(NX * NZ * 3), index = new Uint32Array((NX - 1) * (NZ - 1) * 6);
  for (let k = 0, o = 0; k < NZ; k++) for (let i = 0; i < NX; i++, o += 3) { p[o] = (i + 0.5) * DX; p[o + 2] = (k + 0.5) * DX; }
  for (let k = 0, o = 0; k < NZ - 1; k++) for (let i = 0; i < NX - 1; i++) { const a = k * NX + i, b = a + NX; index.set([a, b, a + 1, a + 1, b, b + 1], o); o += 6; }
  const g = new BufferGeometry(); g.setAttribute("position", new BufferAttribute(p, 3)); g.setIndex(new BufferAttribute(index, 1));
  return g;
}

/** The ring under the pointer: x, z, radius, how visible, and how far round it is filled in. */
export const ring = { at: uniform(vec3(0, 0, 0) as never) as N, show: uniform(0), fill: uniform(0), wide: uniform(0), color: uniform(new Color(0xffffff)) as N };

const grainAt = (p: N, scale: number): N => texture(noise, p.mul(scale));

/** The dotted line where the next tide comes to rest, and the height its waves run up to. */
export const mark = { level: uniform(0.2), reach: uniform(0.4), show: uniform(0) };

/** Colour of sand by how wet it is, with grain and the odd dark speck. */
export const sandColor = Fn(([p, moist, steep]: [N, N, N]) => {
  const soft = grainAt(p, 0.045).r, grain = grainAt(p, 0.55).g, fine = grainAt(p, 1.7).g;
  const wet = smoothstep(0.18, 1.0, moist.add(soft.sub(0.5).mul(0.22)));
  const base = mix(paint.dry, paint.wet, wet).toVar();
  base.mulAssign(grain.sub(0.5).mul(0.2).add(fine.sub(0.5).mul(0.24)).add(soft.sub(0.5).mul(0.16)).add(1));
  const speck = smoothstep(0.1, 0.05, grainAt(p.add(3.3), 0.061).b).mul(smoothstep(0.56, 0.72, grainAt(p, 0.17).r)).mul(smoothstep(0.48, 0.6, grainAt(p, 0.031).r)).mul(float(1).sub(steep));
  return mix(base, vec3(0.16, 0.12, 0.09), speck.mul(0.75));
}) as unknown as (p: N, moist: N, steep: N) => N;

/** Bedrock: cliffs, reefs and headlands. Layers show where it is steep. */
const stoneColor = (p: N, q: N, moist: N, steep: N): N => {
  const soft = grainAt(p.xz, 0.06), rough = grainAt(q, 0.33).r, layer = grainAt(vec2(p.x.add(p.z).mul(0.012), p.y.mul(0.16).add(soft.r.mul(0.1))), 1).r, crack = smoothstep(0.55, 0.95, grainAt(q, 0.16).a);
  const c = mix(paint.stoneDark, paint.stoneLight, smoothstep(0.32, 0.68, mix(soft.r, layer, steep.mul(0.7)).mul(0.6).add(rough.mul(0.4))));
  return c.mul(grainAt(q, 1.1).g.sub(0.5).mul(0.3).add(1)).mul(float(1).sub(crack.mul(0.28))).mul(mix(float(1), float(0.55), smoothstep(0.35, 0.9, moist)));
};

export function createSand(geometry: BufferGeometry) {
  const m = new MeshBasicNodeMaterial();
  m.positionNode = vec3(positionLocal.x, seen(state.sand[0], "vec4").element(vertexIndex).x, positionLocal.z);
  m.colorNode = Fn(() => {
    const p = positionWorld as N, uv = onBeach(p);
    const s = texture(pages.sand, uv).toVar() as N, wob = grainAt(p.xz, 0.21).rb.sub(vec2(0.5, 0.36)).mul(vec2(0.012, 0.008)), l = texture(pages.light, uv).toVar() as N, w = texture(pages.water, uv).toVar() as N;
    // moisture is blurred already and read from a wobbly place, so the wet line does not follow the grid
    const damp = texture(pages.sand, uv.add(wob)).z.add(texture(pages.sand, uv.add(wob).add(vec2(0.0024, 0.0036))).z).mul(0.5).toVar() as N;
    const ny = sqrt(max(float(1).sub(s.x.mul(s.x)).sub(s.y.mul(s.y)), 0.0004)).toVar();
    const steep = smoothstep(0.75, 0.35, ny);
    // grain in the light as well as in the colour; it leans with height, so it does not smear down a wall
    const q = p.xz.sub(p.y.mul(0.8)).toVar();
    const bump = texture(slopes, q.mul(0.62)).ba.mul(2).sub(1).mul(0.28) as N;
    const rough = float(1).add(smoothstep(0.5, 0.22, s.w).mul(0.9)).sub(smoothstep(0.68, 0.84, s.w).mul(0.5)), n = normalize(vec3(s.x.add(bump.x.mul(rough)), ny, s.y.add(bump.y.mul(rough)))).toVar();
    // loose sand lies rough and pale, patted sand is smooth and a little darker, so a player can see what will last
    const solid = texture(solids, uv).toVar() as N, hard = smoothstep(0.35, 0.65, solid.y).toVar(), loose = smoothstep(0.5, 0.22, s.w).toVar(), firm = smoothstep(0.68, 0.84, s.w);
    const crumb = grainAt(q, 0.36).b.sub(0.42).mul(0.75).add(grainAt(q, 0.9).g.sub(0.5).mul(0.35));
    const grit = sandColor(q, damp, steep).mul(crumb.mul(loose).mul(mix(float(1), float(0.3), smoothstep(0.45, 0.85, damp))).add(1).add(loose.mul(0.12)).sub(firm.mul(0.28)));
    const col = lit(mix(grit, stoneColor(p as N, q, damp, steep), hard), n, l.x.mul(cast), l.y).toVar();
    // light gathered by the waves, on sand under water
    const flowing = vec2(time.mul(0.021), time.mul(-0.016));
    const net = texture(noise, p.xz.mul(0.29).add(flowing)).a.min(texture(noise, p.xz.mul(0.37).sub(flowing).add(0.4)).a);
    const under = smoothstep(0.03, 0.3, w.x).mul(float(1).sub(smoothstep(0.7, 1.9, w.x)));
    col.mulAssign(under.mul(l.x).mul(net.mul(0.8).sub(0.09).add(w.w.negate().mul(0.05).clamp(-0.25, 0.7))).add(1));
    // foam overhead keeps the sun off
    col.mulAssign(float(1).sub(smoothstep(0.1, 0.9, texture(pages.water, uv.add((toSun as N).xz.mul(w.x.min(0.4)).div(vec2(WIDTH, DEPTH)))).y).mul(l.x).mul(0.3)));
    // a wet sheen just after a wave has left
    col.addAssign(smoothstep(0.86, 1, s.z).mul(float(1).sub(smoothstep(0.0, 0.01, w.x))).mul(ny).mul(l.y).mul(vec3(0.07, 0.085, 0.09)));
    // where the next tide's waves will run: a cool wash over the sand with a soft upper edge
    const run = smoothstep(0.05, -0.02, p.y.sub(mark.reach).add(grainAt(p.xz, 0.12).r.sub(0.5).mul(0.06))).mul(smoothstep(0.004, 0, w.x)).mul(float(1).sub(hard)).mul(mark.show).mul(smoothstep(-0.1, -0.02, mark.reach.sub(solid.z)));
    col.assign(mix(col, col.mul(vec3(0.78, 0.9, 1.0)).add(vec3(0.006, 0.02, 0.032)), run.mul(0.7)));
    const gap = abs(p.y.sub(mark.level)), thick = max(fwidth(p.y), 0.0006).mul(1.6), dash = smoothstep(0.42, 0.48, abs(abs(s.x).greaterThan(abs(s.y)).select(p.z, p.x).mul(2.1).fract().sub(0.5)).oneMinus().sub(0.2));
    // ink on pale sand, white with a soft dark edge on dark sand
    const there = dash.mul(float(1).sub(hard)).mul(mark.show).mul(smoothstep(0.004, 0, w.x)).mul(smoothstep(-0.1, -0.02, mark.level.sub(solid.z))).toVar(), pale = smoothstep(0.25, 0.5, paint.dry.g).toVar();
    col.mulAssign(float(1).sub(smoothstep(thick.mul(3.2), thick.mul(0.9), gap).mul(there).mul(float(1).sub(pale)).mul(0.35)));
    col.assign(mix(col, mix(vec3(1, 1, 0.98), paint.sea.mul(1.15), pale), smoothstep(thick, thick.mul(0.5), gap).mul(there).mul(0.85)));
    const d = length(p.xz.sub(ring.at.xy)).toVar(), px = max(fwidth(d), 0.004).mul(1.3).min(ring.at.z.mul(0.09)).toVar();
    const line = smoothstep(px.mul(1.6), px.mul(0.6), abs(d.sub(ring.at.z)));
    // filled in clockwise as the sand under it gets packed
    const turn = atan(p.x.sub(ring.at.x), ring.at.y.sub(p.z)).div(Math.PI * 2).fract(), arc = smoothstep(px.mul(3.4), px.mul(2.2), abs(d.sub(ring.at.z))).mul(turn.lessThan(ring.fill).select(1, 0));
    // a second, wider ring that a finger does not hide
    const halo = smoothstep(px.mul(2), px.mul(0.8), abs(d.sub(ring.wide))).mul(smoothstep(0, 0.1, ring.wide)).mul(0.7);
    return mix(col, ring.color, max(max(line, arc), halo).mul(ring.show));
  })();
  const mesh = new Mesh(geometry, m); mesh.frustumCulled = false;
  return mesh;
}

/** The cut sides of the slab: sand in layers, and the sea behind glass. */
export function createSides() {
  const edges: [number, number, number, number][] = [];
  const line = (n: number, at: (n: number) => [number, number], nx: number, nz: number) => { for (let e = 0; e < n - 1; e++) { const [a, b] = at(e), [c, d] = at(e + 1); edges.push([b * NX + a, d * NX + c, nx, nz]); } };
  line(NX, (i) => [i, NZ - 1], 0, 1); line(NX, (i) => [NX - 1 - i, 0], 0, -1); line(NZ, (k) => [NX - 1, NZ - 1 - k], 1, 0); line(NZ, (k) => [0, k], -1, 0);
  const build = (kind: "sand" | "water") => {
    const pos: number[] = [], id: number[] = [], up: number[] = [], out: number[] = [];
    for (const [a, b, nx, nz] of edges) for (const [c, u] of [[a, 0], [b, 0], [b, 1], [a, 0], [b, 1], [a, 1]]) { pos.push(((c % NX) + 0.5) * DX, 0, (Math.floor(c / NX) + 0.5) * DX); id.push(c); up.push(u); out.push(nx, 0, nz); }
    const g = new BufferGeometry();
    g.setAttribute("position", new BufferAttribute(new Float32Array(pos), 3)); g.setAttribute("cell", new BufferAttribute(new Uint32Array(id), 1));
    g.setAttribute("up", new BufferAttribute(new Float32Array(up), 1)); g.setAttribute("out", new BufferAttribute(new Float32Array(out), 3));
    const m = new MeshBasicNodeMaterial(), at = attribute("cell", "uint") as N, bed = seen(state.sand[0], "vec4").element(at).x, top = seen(surface, "float").element(at), n = attribute("out", "vec3") as N;
    const head = max(bed, top);
    m.positionNode = vec3(positionLocal.x, kind === "sand" ? mix(FLOOR - 0.5, bed, attribute("up", "float") as N) : mix(bed.min(head), head, attribute("up", "float") as N), positionLocal.z);
    const crown = varying(kind === "sand" ? bed : head) as N, p = positionWorld as N;
    m.colorNode = Fn(() => {
      const depth = crown.sub(p.y), along = p.x.add(p.z);
      if (kind === "water") {
        const c = mix(paint.shallow, paint.sea, smoothstep(0, 0.3, depth)), d = mix(c, paint.abyss, smoothstep(0.5, 2, depth));
        return lit(d, n, float(0.75), float(1)).add(smoothstep(0.045, 0.01, depth).mul(vec3(0.18, 0.22, 0.21)));
      }
      const wave = texture(noise, vec2(along.mul(0.02), p.y.mul(0.01))).r.mul(0.5), layer = texture(noise, vec2(along.mul(0.006), p.y.add(wave.mul(0.5)).mul(0.22))).r;
      const grain = texture(noise, vec2(along, p.y).mul(0.6)).g.sub(0.5).mul(0.16).add(1);
      const c = mix(mix(paint.dry, paint.wet, smoothstep(0.05, 0.9, depth)), paint.deep, smoothstep(0.7, 2.2, depth)).mul(layer.sub(0.5).mul(0.5).add(1)).mul(grain);
      // bedrock runs on down where it meets the edge
      const rock = smoothstep(0.35, 0.65, texture(solids, onBeach(p)).y).mul(smoothstep(-2.5, -1.9, p.y.add(layer.sub(0.5).mul(0.6))));
      return lit(mix(c, stoneColor(p, vec2(along, p.y), float(0), float(1)), rock), n, float(1), float(1).sub(smoothstep(-1.6, FLOOR - 0.5, p.y).mul(0.35)));
    })();
    const mesh = new Mesh(g, m); mesh.frustumCulled = false;
    return mesh;
  };
  return [build("sand"), build("water")];
}
