import { Color, DoubleSide, DynamicDrawUsage, Group, IcosahedronGeometry, InstancedBufferAttribute, InstancedMesh, Matrix4, Mesh, MeshBasicNodeMaterial, Quaternion, Vector3, type BufferGeometry } from "three/webgpu";
import { Fn, attribute, cross, dFdx, dFdy, float, instancedBufferAttribute, max, mix, normalWorld, normalize, positionLocal, positionWorld, sin, smoothstep, texture, time, uniform, varying, vec2, vec3 } from "three/tsl";
import { DX, NX, type N } from "../sim/grid";
import { seen, state } from "../sim/state";
import { pick, type Beach, type Kind, type Spot } from "../beaches/kit";
import { cast, lit, paint } from "./light";
import { YARD, clearOf, standing } from "./beach";
import { hills, random } from "./noise";
import { noise } from "./sandmesh";
import * as shapes from "./shapes";

/** Matt paint for props, lit like everything else on the beach. */
export function matt(color: N, { flat = false, both = false, soft = false } = {}) {
  const m = new MeshBasicNodeMaterial(both ? { side: DoubleSide } : {});
  m.colorNode = Fn(() => {
    // the far side of a blade is lit like the near one
    const smooth = normalize(normalWorld) as N, n = flat ? normalize(cross(dFdx(positionWorld), dFdy(positionWorld))) : both ? smooth.mul(smooth.y.lessThan(0).select(-1, 1)) : smooth;
    return lit(color, n as N, soft ? cast.mul(0.35).add(0.6) : cast.mul(0.92).add(0.08), float(0.85));
  })();
  return m;
}
const cellAt = (x: number, z: number) => Math.floor(z / DX) * NX + Math.floor(x / DX);

const rockPaint = matt(Fn(() => {
  const p = positionWorld as N, a = texture(noise, p.xz.mul(0.11).add(p.y.mul(0.07))).r, b = texture(noise, mix(vec2(p.x.add(p.z).mul(0.7), p.y), p.xz, smoothstep(0.45, 0.65, normalWorld.y)).mul(0.5)).g;
  const c = mix(paint.stoneDark, paint.stoneLight, smoothstep(0.3, 0.75, a.mul(0.75).add(normalWorld.y.mul(0.3)))).mul(b.sub(0.5).mul(0.3).add(1));
  return mix(c.mul(0.55), mix(c, uniform(new Color(0x5f6b52)), smoothstep(0.55, 0.7, a).mul(0.35)), smoothstep(-0.05, 0.3, p.y)); // dark where the sea wets it
})() as N, { flat: true });

function rock(b: Beach, { x, z, r, h, seed }: Beach["rocks"][number]) {
  const g = new IcosahedronGeometry(1, 5), p = g.getAttribute("position"), v = new Vector3();
  const chip = random(seed * 97), chips = Array.from({ length: 9 }, () => { const a = chip() * 6.28, y = chip() * 1.4 - 0.3, s = Math.sqrt(Math.max(0, 1 - y * y)); return { x: Math.cos(a) * s, y, z: Math.sin(a) * s, at: 0.8 + chip() * 0.12 }; });
  for (let n = 0; n < p.count; n++) {
    v.fromBufferAttribute(p, n);
    // chipped planes plus soft lumps
    let k = 1.03 + (hills(v.x * 0.13 + seed * 0.21, v.z * 0.13 + v.y * 0.09) - 0.5) * 0.35;
    for (const c of chips) { const d = v.x * c.x + v.y * c.y + v.z * c.z; if (d * k > c.at) k = c.at / d; }
    p.setXYZ(n, v.x * k * 1.08, v.y * k * 1.06, v.z * k * 1.08);
  }
  const mesh = new Mesh(g, rockPaint); mesh.scale.set(r, h, r); mesh.position.set(x, b.ground(x, z), z); mesh.castShadow = true;
  return mesh;
}

/**
 * Many copies of one shape that ride on the sand: each looks up the height of the cell it stands on.
 * Made once with room for `most`, and filled again for every beach, so changing beaches builds no new shaders.
 */
function riding(shape: BufferGeometry, most: number, { sway = 0, flat = false, both = true } = {}) {
  const attr = (size: number, whole = false) => { const a = new InstancedBufferAttribute(whole ? new Uint32Array(most * size) : new Float32Array(most * size), size); a.setUsage(DynamicDrawUsage); return a; };
  const cells = attr(1, true), tint = attr(3), born = attr(1);
  const m = matt((varying(instancedBufferAttribute(tint, "vec3")) as N).mul(varying(attribute("paint", "vec3"))), { flat, both, soft: sway > 0.03 }), mesh = new InstancedMesh(shape, m, most), at = new Matrix4(), up = new Vector3(0, 1, 0), side = new Vector3(1, 0, 0), q = new Quaternion(), tip = new Quaternion(), c = new Color();
  // goes down with sand that is dug or washed away, but sand put on top buries it
  const under = seen(state.sand[0], "vec4").element(instancedBufferAttribute(cells, "uint")).x as N, first = instancedBufferAttribute(born, "float") as N;
  // a plant whose sand is gone is gone too, or its tips would stick out of the water
  const base = under.min(first).sub(sway > 0.03 ? smoothstep(0.45, 0.6, first.sub(under)).mul(3) : 0);
  // positionNode is taken after the instance's own matrix here
  m.positionNode = Fn(() => { const p = positionLocal.toVar() as N; const bend = sway ? sin(time.mul(1.7).add(p.x.mul(0.8)).add(p.z.mul(0.6))).mul(max(p.y, 0)).mul(sway) : float(0); return vec3(p.x.add(bend), p.y.add(base), p.z.add(bend.mul(0.4))); })();
  mesh.castShadow = true; mesh.frustumCulled = false; mesh.count = 0; mesh.visible = false;
  return { mesh, fill(b: Beach, spots: Spot[]) {
    mesh.count = Math.min(spots.length, most); mesh.visible = mesh.count > 0;
    spots.slice(0, most).forEach((s, n) => {
      q.setFromAxisAngle(up, s.turn).multiply(tip.setFromAxisAngle(side, s.tip ?? 0)); mesh.setMatrixAt(n, at.compose(new Vector3(s.x, s.lift ?? 0, s.z), q, new Vector3(s.size, s.size, s.size)));
      cells.array[n] = cellAt(s.x, s.z); born.array[n] = standing(b, s.x, s.z) + 0.1; c.setHex(s.color ?? 0xffffff).multiplyScalar(s.shade ?? 1).toArray(tint.array as Float32Array, n * 3);
    });
    mesh.instanceMatrix.needsUpdate = cells.needsUpdate = born.needsUpdate = tint.needsUpdate = true;
  } };
}

export function createProps() {
  const group = new Group(), rocks = new Group(), kinds: Record<Kind, ReturnType<typeof riding>> = {
    grass: riding(shapes.tuft(11, 3, { wide: 0.034 }), 640, { sway: 0.05 }), reed: riding(shapes.tuft(11, 9, { tall: 0.8, more: 0.7, bend: 0.22, wide: 0.022, spread: 0.2, heads: 4 }), 200, { sway: 0.05 }),
    palm: riding(shapes.palm(), 6, { sway: 0.012, flat: true }), pine: riding(shapes.pine(), 16, { sway: 0.01, flat: true }), shell: riding(shapes.shell(), 90), star: riding(shapes.star(), 14), pebble: riding(shapes.pebbleShape(), 500, { flat: true }),
    log: riding(shapes.log(), 3), post: riding(shapes.post(), 10), boat: riding(shapes.boat(), 1, { flat: true }), lighthouse: riding(shapes.lighthouse(), 1, { both: false }), coral: riding(shapes.coral(), 100, { flat: true }), pail: riding(shapes.pail(), 1),
  };
  group.add(rocks, ...Object.values(kinds).map((k) => k.mesh));
  for (const [name, k] of Object.entries(kinds)) k.mesh.userData.name = name;
  return {
    group,
    show(b: Beach) {
      for (const m of rocks.children) (m as Mesh).geometry.dispose(); rocks.clear(); rocks.add(...b.rocks.map((r) => rock(b, r)));
      const r = random(21), things = b.things(r, clearOf(b)), pebbles = (things.pebble ??= []);
      // a ring of stones marks the patch the hand cannot touch, pale on dark sand and dark on pale
      const dark = ((b.look.dry >> 8) & 255) < 150;
      for (let n = 0; n < 15; n++) { const a = (n / 15) * Math.PI * 2 + r() * 0.12, out = YARD * (0.9 + r() * 0.08); pebbles.unshift({ x: b.flag.x + Math.cos(a) * out, z: b.flag.z + Math.sin(a) * out, size: 0.055 + r() * 0.03, turn: r() * 6.28, color: pick(r, dark ? [0xe9e2d6, 0xd8cfc2, 0xc4bbb0] : [0x8d8478, 0x7d7469, 0x9c9184]) }); }
      for (const kind of Object.keys(kinds) as Kind[]) kinds[kind].fill(b, things[kind] ?? []);
    },
  };
}
