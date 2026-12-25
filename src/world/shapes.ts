import { BoxGeometry, BufferAttribute, BufferGeometry, Color, ConeGeometry, CylinderGeometry, IcosahedronGeometry, SphereGeometry, TorusGeometry, Vector3 } from "three/webgpu";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { random } from "./noise";

/** Every shape carries its own paint, one colour per corner, so one material draws a whole prop. */
function painted(g: BufferGeometry, color: (p: Vector3, n: number) => Color) {
  const p = g.getAttribute("position"), c = new Float32Array(p.count * 3), v = new Vector3();
  for (let n = 0; n < p.count; n++) color(v.fromBufferAttribute(p, n), n).toArray(c, n * 3);
  g.setAttribute("paint", new BufferAttribute(c, 3)); g.deleteAttribute("uv");
  return g;
}
const plain = (g: BufferGeometry, hex: number) => { const c = new Color(hex); return painted(g, () => c); };
const join = (parts: BufferGeometry[]) => mergeGeometries(parts.map((g) => (g.index ? g.toNonIndexed() : g)));
function strip(pos: number[], paint: number[], index: number[]) {
  const g = new BufferGeometry(); g.setAttribute("position", new BufferAttribute(new Float32Array(pos), 3)); g.setAttribute("paint", new BufferAttribute(new Float32Array(paint), 3)); g.setIndex(index); g.computeVertexNormals();
  return g;
}
const grey = (list: number[], v: number) => list.push(v, v, v);

/** A clump of blades. `up` lights it from above, so thin blades do not flicker between lit and dark. */
export function tuft(blades: number, seed: number, { tall = 0.45, more = 0.6, bend = 0.5, wide = 0.02, spread = 0.16, heads = 0 } = {}) {
  const r = random(seed), pos: number[] = [], shade: number[] = [], index: number[] = [];
  for (let b = 0; b < blades; b++) {
    const a = r() * 6.28, out = r() * spread, x = Math.cos(a) * out, z = Math.sin(a) * out, high = tall + r() * more, lean = 0.12 + r() * bend, w = wide + r() * wide * 0.6, sx = -Math.sin(a) * w, sz = Math.cos(a) * w, o = pos.length / 3, head = b < heads;
    for (let s = 0; s < 4; s++) {
      // the root goes below the sand, so a tuft on a slope does not float
      const t = s / 3, d = lean * t * t, k = head && s === 2 ? 1.7 : 1 - t * 0.85, y = s ? high * t * (1 - lean * 0.3 * t) : -0.14;
      pos.push(x + Math.cos(a) * d - sx * k, y, z + Math.sin(a) * d - sz * k, x + Math.cos(a) * d + sx * k, y, z + Math.sin(a) * d + sz * k); grey(shade, 0.5 + t * 0.65); grey(shade, 0.5 + t * 0.65);
      if (s) { const e = o + s * 2; index.push(e - 2, e - 1, e, e, e - 1, e + 1); }
    }
  }
  const g = strip(pos, shade, index), n = g.getAttribute("normal"); for (let i = 0; i < n.count; i++) n.setXYZ(i, n.getX(i) * 0.3, 1, n.getZ(i) * 0.3);
  return g;
}

export function shell() {
  const pos: number[] = [], shade: number[] = [], index: number[] = [], R = 14;
  for (let a = 0; a <= R; a++) for (let b = 0; b <= 5; b++) {
    const t = (a / R - 0.5) * 2.5, d = b / 5, rib = 1 + (a % 2 ? 0.07 : -0.03) * d;
    pos.push(Math.sin(t) * d * rib, Math.sin(d * Math.PI * 0.96) * 0.42 * (1 - Math.abs(t) * 0.25) + (a % 2 ? 0.03 : 0), Math.cos(t) * d * rib - 0.4); grey(shade, (a % 2 ? 1.05 : 0.82) * (0.85 + d * 0.2));
    if (a && b) { const e = a * 6 + b; index.push(e - 7, e - 6, e - 1, e - 1, e - 6, e); }
  }
  return strip(pos, shade, index);
}

export function star() {
  const pos = [0, 0.3, 0], shade = [1.05, 1.05, 1.05], index: number[] = [], N = 40;
  for (let ring = 1; ring <= 3; ring++) for (let a = 0; a < N; a++) { const t = (a / N) * Math.PI * 2, arm = Math.pow(Math.abs(Math.cos(t * 2.5)), 1.6), reach = (0.3 + arm * 0.75) * [0, 0.5, 0.92, 1][ring]; pos.push(Math.cos(t) * reach, [0, 0.24, 0.12, -0.05][ring], Math.sin(t) * reach); grey(shade, [0, 1.1, 0.95, 0.75][ring] + (a % 4 === 0 ? 0.08 : 0)); }
  for (let a = 0; a < N; a++) { const b = (a + 1) % N; index.push(0, 1 + b, 1 + a); for (let ring = 0; ring < 2; ring++) { const o = 1 + ring * N; index.push(o + a, o + b, o + N + a, o + b, o + N + b, o + N + a); } }
  return strip(pos, shade, index);
}

export const pebbleShape = () => plain(new IcosahedronGeometry(1, 1).scale(1, 0.6, 0.8), 0xffffff);

export function palm() {
  const r = random(8), parts: BufferGeometry[] = [], bark = new Color(0x9a8264), pale = new Color(0xb79f7c), H = 3.1, along = (t: number) => new Vector3(Math.pow(t, 1.8) * 0.75, H * t, Math.sin(t * 2.4) * 0.1);
  const trunk = new CylinderGeometry(0.075, 0.15, 1, 9, 22, true), p = trunk.getAttribute("position");
  for (let n = 0; n < p.count; n++) { const t = p.getY(n) + 0.5, c = along(t), ring = 1 + 0.11 * (Math.round(t * 22) % 2); p.setXYZ(n, p.getX(n) * ring + c.x, c.y, p.getZ(n) * ring + c.z); }
  trunk.computeVertexNormals(); parts.push(painted(trunk, (v) => (Math.round((v.y / H) * 22) % 2 ? bark : pale)));
  const top = along(1), leaf = [0x6f7f50, 0x61724a, 0x7d8a5c].map((h) => new Color(h)), dry = new Color(0xb2a267);
  for (let f = 0; f < 13; f++) {
    const a = f * 2.4 + r() * 0.3, long = 1.25 + r() * 0.4, lift = f < 5 ? 0.75 : 0.32 + r() * 0.25, droop = 1.05 + r() * 0.4, pos: number[] = [], paint: number[] = [], index: number[] = [], S = 9, base = f > 10 ? dry : leaf[f % 3];
    for (let s = 0; s <= S; s++) for (const side of [-1, 0, 1]) {
      const t = s / S, reach = long * t * (1 - t * 0.14), y = long * (lift * t - droop * t * t * 0.62), w = side * 0.23 * Math.sin(Math.min(1, t * 1.15 + 0.06) * Math.PI) ** 0.7 * (s % 2 ? 1.12 : 0.72);
      pos.push(top.x + Math.cos(a) * reach - Math.sin(a) * w, top.y + y - Math.abs(side) * 0.09, top.z + Math.sin(a) * reach + Math.cos(a) * w); const k = (side ? 0.92 : 1.12) * (0.8 + t * 0.3); paint.push(base.r * k, base.g * k, base.b * k);
      if (s && side > -1) { const e = pos.length / 3 - 1; index.push(e - 4, e - 1, e - 3, e - 3, e - 1, e); }
    }
    parts.push(strip(pos, paint, index));
  }
  for (let n = 0; n < 4; n++) parts.push(plain(new IcosahedronGeometry(0.085, 1).translate(top.x + Math.cos(n * 1.6) * 0.12, top.y - 0.12, top.z + Math.sin(n * 1.6) * 0.12), 0x6d5236));
  return join(parts);
}

export function pine() {
  const r = random(12), parts = [plain(new CylinderGeometry(0.05, 0.085, 0.8, 7).translate(0, 0.3, 0), 0x6d5b48)], dark = new Color(0x4a5a4c), light = new Color(0x6f7f69);
  for (let n = 0; n < 5; n++) {
    const size = 0.66 - n * 0.115, cone = new ConeGeometry(size, 0.72 - n * 0.05, 11, 2), p = cone.getAttribute("position");
    for (let v = 0; v < p.count; v++) if (p.getY(v) < 0.3) { const k = 1 + Math.sin(Math.atan2(p.getZ(v), p.getX(v)) * 5 + n * 2) * 0.13; p.setXYZ(v, p.getX(v) * k, p.getY(v) - (k - 1) * 0.35, p.getZ(v) * k); }
    cone.rotateY(r() * 6).translate((r() - 0.5) * 0.05, 0.72 + n * 0.34, (r() - 0.5) * 0.05); parts.push(painted(cone, (v) => dark.clone().lerp(light, Math.min(1, Math.max(0, (v.y - 0.5) / 1.9 + (Math.hypot(v.x, v.z) / 0.66) * 0.3)))));
  }
  return join(parts);
}

export function log() {
  const wood = (g: BufferGeometry) => { const a = new Color(0xb5a48e), b = new Color(0x8b7a67); return painted(g, (v, n) => a.clone().lerp(b, (n * 7 % 11) / 11 * 0.5 + (v.y < 0 ? 0.4 : 0))); };
  const body = new CylinderGeometry(0.1, 0.14, 1.7, 9, 8).rotateZ(Math.PI / 2), p = body.getAttribute("position");
  for (let n = 0; n < p.count; n++) { const x = p.getX(n); p.setZ(n, p.getZ(n) + Math.sin(x * 1.9) * 0.1); p.setY(n, p.getY(n) + Math.sin(x * 2.7 + 1) * 0.03 + 0.07); }
  return join([wood(body), wood(new CylinderGeometry(0.03, 0.06, 0.5, 6).rotateX(0.7).rotateZ(-0.5).translate(0.42, 0.24, 0.2)), wood(new CylinderGeometry(0.02, 0.045, 0.34, 6).rotateX(-0.9).translate(-0.4, 0.15, -0.2))]);
}

export const post = () => { const g = new CylinderGeometry(0.065, 0.08, 1.15, 8, 3).translate(0, 0.45, 0), dry = new Color(0xa8937a), wet = new Color(0x5d5145); return join([painted(g, (v) => wet.clone().lerp(dry, Math.min(1, Math.max(0, v.y * 1.6)))), plain(new TorusGeometry(0.08, 0.016, 5, 10).rotateX(Math.PI / 2).translate(0, 0.86, 0), 0xcabb9c)]); };

export function boat() {
  const pos: number[] = [], paint: number[] = [], index: number[] = [], S = 14, R = 8, L = 1.15, out = new Color(0x86a3a0), inner = new Color(0xc9b28c), rim = new Color(0xe7dcc6);
  // a hull as ribs from stern to bow; the inside is the same surface a little smaller
  const hull = (k: number, color: Color, sink: number) => { const o = pos.length / 3; for (let s = 0; s <= S; s++) for (let a = 0; a <= R; a++) { const t = s / S, wide = 0.46 * k * Math.pow(Math.sin(Math.min(1, t * 0.62 + 0.38) * Math.PI), 0.6), ang = (a / R) * Math.PI, sheer = 0.34 + (t - 0.4) ** 2 * 0.4; pos.push((t - 0.45) * 2 * L * k, sheer - Math.pow(Math.sin(ang), 0.7) * (sheer - 0.02 - t * t * 0.1) * k + sink, Math.cos(ang) * wide); const c = a === 0 || a === R ? rim : color; paint.push(c.r, c.g, c.b); if (s && a) { const e = o + s * (R + 1) + a; index.push(e - R - 2, e - R - 1, e - 1, e - 1, e - R - 1, e); } } };
  hull(1, out, 0); hull(0.93, inner, 0.02);
  const seat = (x: number, w: number) => plain(new BoxGeometry(0.17, 0.035, w).translate(x, 0.27, 0), 0xb39870), oar = plain(new CylinderGeometry(0.016, 0.016, 1.5, 6).rotateZ(Math.PI / 2).rotateY(0.12).translate(0, 0.37, 0.12), 0xc7ad84);
  return join([strip(pos, paint, index), seat(-0.15, 0.78), seat(0.45, 0.62), oar, plain(new BoxGeometry(0.04, 0.34, 0.62).translate(-1.0, 0.24, 0), 0x6f8d8a)]).rotateX(0.13);
}

export function lighthouse() {
  const parts: BufferGeometry[] = [], white = 0xe9e3d6, red = 0xb9604f, H = 2.0;
  for (let n = 0; n < 5; n++) { const a = n / 5, b = (n + 1) / 5, w = (t: number) => 0.36 - t * 0.14; parts.push(plain(new CylinderGeometry(w(b), w(a), H / 5, 20, 1).translate(0, 0.12 + H * (a + 0.1), 0), n % 2 ? red : white)); }
  parts.push(plain(new CylinderGeometry(0.5, 0.56, 0.24, 14).translate(0, 0.04, 0), 0x8d8a84), plain(new CylinderGeometry(0.31, 0.29, 0.06, 20).translate(0, H + 0.15, 0), 0x5b5a5b), plain(new CylinderGeometry(0.155, 0.155, 0.27, 12).translate(0, H + 0.31, 0), 0xf3dfa6), plain(new ConeGeometry(0.24, 0.24, 16).translate(0, H + 0.56, 0), red), plain(new SphereGeometry(0.035, 8, 6).translate(0, H + 0.7, 0), 0x5b5a5b));
  for (let n = 0; n < 10; n++) { const a = (n / 10) * 6.283; parts.push(plain(new CylinderGeometry(0.008, 0.008, 0.13, 4).translate(Math.cos(a) * 0.29, H + 0.24, Math.sin(a) * 0.29), 0x5b5a5b)); }
  parts.push(plain(new TorusGeometry(0.29, 0.009, 5, 24).rotateX(Math.PI / 2).translate(0, H + 0.31, 0), 0x5b5a5b), plain(new BoxGeometry(0.16, 0.3, 0.08).translate(0, 0.3, 0.335), 0x6b5444), plain(new BoxGeometry(0.08, 0.13, 0.06).translate(0, 1.18, 0.265), 0x4f5a60));
  return join(parts);
}

export function coral() {
  const r = random(31), parts: BufferGeometry[] = [];
  const branch = (from: Vector3, way: Vector3, long: number, thick: number, depth: number) => {
    const g = new CylinderGeometry(thick * 0.72, thick, long, 6).translate(0, long / 2, 0), to = way.clone().normalize();
    g.rotateX(Math.acos(Math.min(1, Math.max(-1, to.y)))).rotateY(Math.atan2(to.x, to.z)).translate(from.x, from.y, from.z);
    const c = new Color().setScalar(0.72 + (2 - depth) * 0.16); parts.push(painted(g, () => c)); const end = from.clone().addScaledVector(to, long);
    if (depth) for (let n = 0; n < 3; n++) { const a = r() * 6.28; branch(end, to.clone().add(new Vector3(Math.cos(a) * 0.75, 0.25, Math.sin(a) * 0.75)), long * 0.72, thick * 0.72, depth - 1); } else parts.push(plain(new IcosahedronGeometry(thick * 0.85, 0).translate(end.x, end.y, end.z), 0xffffff));
  };
  for (let n = 0; n < 5; n++) { const a = n * 1.26 + r(); branch(new Vector3(Math.cos(a) * 0.12, -0.08, Math.sin(a) * 0.12), new Vector3(Math.cos(a) * 0.6, 1, Math.sin(a) * 0.6), 0.5, 0.11, 2); }
  return join(parts);
}

/** The red pail from the corner of the screen, with a spade stuck in the sand beside it. */
export function pail() {
  const tin = plain(new CylinderGeometry(0.62, 0.46, 1, 20, 1, true).translate(0, 0.46, 0), 0xb9604f), rim = plain(new TorusGeometry(0.62, 0.045, 6, 24).rotateX(Math.PI / 2).translate(0, 0.96, 0), 0xd08774), sand = plain(new SphereGeometry(0.58, 16, 6, 0, 6.3, 0, 1.2).scale(1, 0.32, 1).translate(0, 0.72, 0), 0xd6c3a0);
  const handle = plain(new TorusGeometry(0.6, 0.025, 5, 20, Math.PI).rotateX(-1.25).translate(0, 0.96, 0), 0xe7dcc6), tilt = (g: BufferGeometry) => g.rotateZ(0.32).translate(1.25, 0, 0.35);
  return join([tin, rim, sand, handle, tilt(plain(new CylinderGeometry(0.05, 0.05, 1.3, 8).translate(0, 0.95, 0), 0xc7ad84)), tilt(plain(new CylinderGeometry(0.045, 0.045, 0.34, 8).rotateX(Math.PI / 2).translate(0, 1.6, 0), 0xb9604f)), tilt(plain(new BoxGeometry(0.42, 0.6, 0.05).translate(0, 0.12, 0), 0x7d97a0))]);
}
