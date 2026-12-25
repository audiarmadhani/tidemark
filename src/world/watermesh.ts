import { Mesh, MeshBasicNodeMaterial, type BufferGeometry } from "three/webgpu";
import { Fn, If, abs, cameraPosition, dot, exp, float, fwidth, log2, max as most, min, mix as blend, normalize, positionLocal, positionWorld, pow, reflect, screenUV, smoothstep, sqrt, texture as read, time, vec2, vec3, vec4, vertexIndex, viewportSharedTexture } from "three/tsl";
import { DEPTH, WIDTH, type N } from "../sim/grid";
import { seen } from "../sim/state";
import { pages, surface, toSun } from "../sim/surface";
import { solids } from "./beach";
import { cast, lit, paint, skyAt, skyStrength, sunStrength } from "./light";
import { foamTexture } from "./noise";
import { age, drifted } from "../sim/drift";
import { onBeach, slopes } from "./sandmesh";

// three's types want either all numbers or all nodes here; the shader language does not mind
const mix = blend as (...of: N[]) => N, texture = read as (...of: N[]) => N, max = most as (...of: N[]) => N;
const web = foamTexture();
/**
 * Foam at a point: how much covers it, how thick it stands, and loose grain.
 * The pattern rides on two drifting copies that fade into each other.
 */
const froth = (p: N, foam: N, h: N, blur: N): N => {
  // blur: how many foam texels one pixel covers at scale 1, as a power of two. Worked out by the caller, because this runs inside an If.
  const look = (q: N, scale: number, off = 0): N => texture(web, q.mul(scale).add(off)).level(max(blur.add(Math.log2(scale)), 0) as N).toVar();
  const d = texture(drifted, onBeach(vec3(p.x, 0, p.y))).level(0).toVar() as N, w1 = float(1).sub(abs(age.mul(2).sub(1))).toVar() as N;
  const one = (shift: N, off: number): N => {
    const q = p.add(shift).add(off).toVar(), a = look(q, 0.105), b = look(q, 0.235, 0.41), c = look(q, 0.8);
    // distance from the nearest thread, wide web first, finer webs hanging in it
    const hole = min(a.r.mul(1.05), a.g.mul(0.62).add(0.2)).min(b.g.mul(0.55).add(0.27)).add(c.b.sub(0.45).mul(0.3)).add(a.a.sub(0.5).mul(0.5));
    return vec3(hole, c.b, a.a);
  };
  const s = mix(one(d.zw, 3.7), one(d.xy, 0), w1).toVar() as N;
  const reach: N = foam.mul(1.18).sub(0.06).toVar(), cover = smoothstep(reach.add(0.05) as N, reach.sub(0.16) as N, s.x).mul(smoothstep(0.1, 0.34, foam));
  const still = look(p.add(d.xy.mul(0.35)), 0.62), fresh = smoothstep(0.5, 0.95, foam), bubbles = still.g.mul(0.55).add(still.b.mul(0.45));
  const body = reach.sub(s.x).mul(1.7).clamp(0, 1).mul(0.75).add(s.y.mul(0.25)).mul(mix(float(1), bubbles.mul(0.8).add(0.5), fresh.mul(0.75)) as N);
  // old threads are thin enough to see through
  const solid = smoothstep(0.14, 0.62, foam).mul(0.75).add(0.25).mul(smoothstep(0.001, 0.012, h));
  return vec3(cover.mul(solid), body, s.y);
};

export function createWater(geometry: BufferGeometry) {
  const m = new MeshBasicNodeMaterial({ transparent: true, depthWrite: false });
  // froth stands a little proud of the water
  const here = onBeach(positionLocal as N), deep = texture(pages.water, here).level(0) as N, lump = texture(web, positionLocal.xz.mul(0.19).add((texture(drifted, here).level(0) as N).xy.mul(0.19))).level(0) as N;
  m.positionNode = vec3(positionLocal.x, seen(surface, "float").element(vertexIndex).add(smoothstep(0.45, 1, deep.y).mul(smoothstep(0.04, 0.25, deep.x)).mul(lump.a.mul(0.6).add(lump.g.mul(0.4))).mul(0.085).mul(smoothstep(0.1, 0.5, min(min(positionLocal.z, float(DEPTH).sub(positionLocal.z)), min(positionLocal.x, float(WIDTH).sub(positionLocal.x)))))), positionLocal.z);
  m.outputNode = Fn(() => {
    const p = positionWorld as N, uv = onBeach(p), w = texture(pages.water, uv).level(0).toVar() as N, h = w.x.toVar(), foam = w.y.toVar();
    const wide = max(fwidth(p.xz).length().mul(0.7), 1e-5).toVar() as N, blur = log2(wide.mul(768)).toVar(), rim = smoothstep(0.02, 0.07, fwidth(h).div(wide)).toVar() as N, shade = float(cast).toVar(), out = vec4(0).toVar();
    // dry sand is most of the beach, and costs nothing here
    If(h.greaterThan(0.0006), () => {
    const f = texture(pages.flow, uv).level(0).toVar() as N, l = texture(pages.light, uv).level(0).toVar() as N, sunlight = l.x.mul(shade).toVar();

    // small ripples on top of the simulated surface
    const t1 = vec2(time.mul(0.018), time.mul(0.011)), rip = (q: N, scale: number): N => (texture(slopes, q).level(max(log2(wide.mul(512 * scale)), 0) as N) as N).rg.mul(2).sub(1).mul(0.25);
    const ripple = rip(p.xz.mul(0.11).add(t1), 0.11).add(rip(p.xz.mul(0.19).sub(t1.mul(1.4)), 0.19)).mul(smoothstep(0.02, 0.5, h)).mul(1.15).toVar();
    const nx = f.x.add(ripple.x), nz = f.y.add(ripple.y);
    const n = normalize(vec3(nx, sqrt(max(float(1).sub(f.x.mul(f.x)).sub(f.y.mul(f.y)), 0.02)), nz)).toVar();
    const eye = normalize(cameraPosition.sub(p)).toVar();

    // what lies under it, bent a little, then dimmed by the water in between
    const bent = screenUV.add(n.xz.mul(h.min(0.5)).mul(vec2(0.045, -0.045)));
    const under = (viewportSharedTexture(bent) as N).level(0).rgb as N;
    const deepness = h.add((texture(solids, uv).level(0) as N).x).toVar();
    const through = deepness.div(max(eye.y, 0.4)).mul(1.35).toVar();
    const keep = exp(through.negate().mul(vec3(1.7, 0.50, 0.36))).toVar();
    const light = paint.sun.mul(sunStrength).mul(sunlight.mul(0.5).add(0.14)).add(paint.sky.mul(skyStrength)).toVar();
    const body = mix(mix(paint.shallow, paint.sea, smoothstep(0.3, 1.8, deepness)), paint.abyss, smoothstep(1.6, 3.6, deepness)).mul(light).mul(mix(float(0.8), float(0.5), smoothstep(0.4, 1.6, deepness))).toVar();
    // slopes that face the sun are brighter, so the open sea has shape from above
    body.mulAssign(nx.mul((toSun as N).x).add(nz.mul((toSun as N).z)).mul(0.9).clamp(-0.3, 0.28).add(1));
    const milk = float(1).sub(exp(through.mul(-0.85))), col = mix(under.mul(keep), body, milk).toVar();
    // sand stirred into it
    col.assign(mix(col, mix(paint.wet.mul(0.6), paint.shallow.mul(0.6), smoothstep(0.12, 0.7, h).mul(0.8)).mul(light), smoothstep(0, 0.16, w.z).mul(smoothstep(0, 0.12, h)).mul(0.5)));
    // light coming through the thin tops of waves
    col.addAssign(paint.shallow.mul(smoothstep(0.02, 0.4, f.xy.length())).mul(smoothstep(0.05, 0.4, h)).mul(sunlight).mul(0.09));

    const glance = pow(float(1).sub(max(dot(n, eye), 0)), 5).mul(0.9).add(0.025);
    col.assign(mix(col, skyAt(reflect(eye.negate(), n)), glance.mul(smoothstep(0, 0.05, h)).mul(float(1).sub(smoothstep(0.12, 0.4, f.xy.length()).mul(0.85)))));
    const half = normalize(eye.add(toSun)), spark = pow(max(dot(normalize(n.add(vec3(ripple.x, 0, ripple.y).mul(1.6))), half), 0), 380);
    col.addAssign(paint.sun.mul(spark).mul(sunlight).mul(0.3).mul(smoothstep(0.03, 0.2, h)));

    // foam. `lace` is how much of it covers this spot: all of it when fresh, then holes open until only threads are left
    const f1 = vec3(0, 0, 0.5).toVar() as N, relief = float(0).toVar();
    If(foam.greaterThan(0.1), () => {
      f1.assign(froth(p.xz, foam, h, blur));
      // the same foam a little nearer the sun, for relief
      relief.assign(f1.y.sub(froth(p.xz.add(toSun.xz.mul(0.035)), foam, h, blur).y).mul(1.7).clamp(-0.45, 0.4).mul(smoothstep(0.004, 0.07, h).mul(0.75).add(0.25)));
    }).Else(() => { f1.z.assign((texture(web, p.xz.mul(0.8)).level(max(blur.sub(0.32), 0) as N) as N).b); });
    const thick = f1.x.toVar();
    // air mixed into the water under and around it
    const air = smoothstep(0.08, 0.95, foam).mul(smoothstep(0.02, 0.22, h));
    col.assign(mix(col, mix(paint.shallow, paint.foam, 0.42).mul(light).mul(0.5), air.mul(0.5)));
    const bright = lit(paint.foam, normalize(vec3(f.x, 1, f.y)), sunlight, l.y.mul(0.5).add(0.5)).mul(relief.add(0.84)).mul(mix(vec3(0.80, 0.90, 0.94), vec3(1), thick.mul(f1.y.mul(0.6).add(0.4))));
    // where water runs thin over sand its edge gathers a bright bead
    const speed = f.zw.length(), edge = smoothstep(0.001, 0.005, h).mul(smoothstep(0.026, 0.009, h.add(f1.z.sub(0.5).mul(0.012)))).mul(smoothstep(0.05, 0.3, speed)).mul(f1.z.mul(0.7).add(0.3)).mul(rim);
    const white = max(thick.mul(0.94), edge.mul(0.62)).toVar();
    col.assign(mix(col, bright.mul(0.88), white));
    out.assign(vec4(col, max(smoothstep(0.0008, 0.008, h), white)));
    });
    return out;
  })();
  const mesh = new Mesh(geometry, m); mesh.frustumCulled = false; mesh.renderOrder = 5;
  return mesh;
}
