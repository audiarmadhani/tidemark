import { DataTexture, LinearFilter, LinearMipmapLinearFilter, RGBAFormat, RepeatWrapping } from "three/webgpu";

/** Repeatable random numbers, so the beach is the same every time. */
export function random(seed: number) {
  let s = seed >>> 0;
  return () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

function lattice(size: number, seed: number) {
  const r = random(seed), v = Float32Array.from({ length: size * size }, r), at = (x: number, y: number) => v[(((y % size) + size) % size) * size + (((x % size) + size) % size)], ease = (t: number) => t * t * (3 - 2 * t);
  /** Smooth noise that repeats every `size`. */
  return (x: number, y: number) => {
    const i = Math.floor(x), j = Math.floor(y), u = ease(x - i), w = ease(y - j);
    return (at(i, j) * (1 - u) + at(i + 1, j) * u) * (1 - w) + (at(i, j + 1) * (1 - u) + at(i + 1, j + 1) * u) * w;
  };
}
const grids = [8, 16, 32, 64].map((size, n) => Float32Array.from({ length: size * size }, random(11 + n)));
/** Soft hills, 0 to 1, repeating every 1. */
export function hills(u: number, v: number) {
  let sum = 0;
  // written out flat, because opening a beach asks for it millions of times
  for (let n = 0; n < 4; n++) {
    const size = 8 << n, mask = size - 1, g = grids[n], x = u * size, y = v * size, i = Math.floor(x), j = Math.floor(y), a = x - i, b = y - j, s = a * a * (3 - 2 * a), t = b * b * (3 - 2 * b);
    const i0 = i & mask, i1 = (i + 1) & mask, j0 = (j & mask) * size, j1 = ((j + 1) & mask) * size;
    sum += ((g[j0 + i0] * (1 - s) + g[j0 + i1] * s) * (1 - t) + (g[j1 + i0] * (1 - s) + g[j1 + i1] * s) * t) / (2 << n);
  }
  return sum / 0.9375;
}

/** r: soft hills, g: grain, b: bubbles (distance to the nearest of many points), a: a net of light, all repeating. */
export function noiseTexture() {
  const S = 512, data = new Uint8Array(S * S * 4), grain = lattice(256, 5), r = random(77);
  const points = (n: number) => { const p = Array.from({ length: n * n }, () => [r(), r()]); return (u: number, v: number) => {
    const x = u * n, y = v * n, i = Math.floor(x), j = Math.floor(y); let a = 9, b = 9;
    for (let c = -1; c <= 1; c++) for (let d = -1; d <= 1; d++) { const q = p[((j + d + n) % n) * n + ((i + c + n) % n)], ex = i + c + q[0] - x, ey = j + d + q[1] - y, e = Math.sqrt(ex * ex + ey * ey); if (e < a) { b = a; a = e; } else if (e < b) b = e; }
    return [a, b];
  }; };
  const bubbles = points(40), net = points(9);
  for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) {
    const u = i / S, v = j / S, o = (j * S + i) * 4, wu = u + (hills(u, v) - 0.5) * 0.09, wv = v + (hills(v + 0.37, u) - 0.5) * 0.09, [a, b] = net(((wu % 1) + 1) % 1, ((wv % 1) + 1) % 1);
    data[o] = hills(u, v) * 255; data[o + 1] = (grain(u * 256, v * 256) * 0.7 + r() * 0.3) * 255; data[o + 2] = Math.min(1, bubbles(u, v)[0]) * 255; data[o + 3] = Math.pow(1 - Math.min(1, (b - a) * 2.2), 2.4) * 255;
  }
  const t = new DataTexture(data, S, S, RGBAFormat);
  t.wrapS = t.wrapT = RepeatWrapping; t.magFilter = LinearFilter; t.minFilter = LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true;
  return t;
}

/** For foam. r and g: a web at two sizes, 0 on its threads and 1 in the middle of its holes; b: fine bubbles; a: soft hills. Repeats. */
export function foamTexture() {
  const S = 768, data = new Uint8Array(S * S * 4), r = random(301);
  const web = (n: number) => { const p = Float32Array.from({ length: n * n * 2 }, r); return (u: number, v: number) => {
    const x = (((u % 1) + 1) % 1) * n, y = (((v % 1) + 1) % 1) * n, i = Math.floor(x), j = Math.floor(y); let a = 9, b = 9;
    for (let c = -1; c <= 1; c++) for (let d = -1; d <= 1; d++) { const q = (((j + d + n) % n) * n + ((i + c + n) % n)) * 2, ex = i + c + p[q] - x, ey = j + d + p[q + 1] - y, e = Math.sqrt(ex * ex + ey * ey); if (e < a) { b = a; a = e; } else if (e < b) b = e; }
    return b - a;
  }; };
  const wide = web(9), fine = web(23), tiny = web(80);
  for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) {
    // bent before it is drawn, so no hole is a neat polygon
    const u = i / S, v = j / S, o = (j * S + i) * 4, a = hills(u, v), b = hills(v + 0.31, u + 0.17), wu = u + (a - 0.5) * 0.16, wv = v + (b - 0.5) * 0.16, su = u + (b - 0.5) * 0.07, sv = v + (a - 0.5) * 0.07;
    data[o] = Math.min(1, wide(wu, wv) * 1.25) * 255; data[o + 1] = Math.min(1, fine(su, sv) * 1.25) * 255; data[o + 2] = Math.min(1, tiny(u, v) * 1.3) * 255; data[o + 3] = a * 255;
  }
  const t = new DataTexture(data, S, S, RGBAFormat);
  t.wrapS = t.wrapT = RepeatWrapping; t.magFilter = LinearFilter; t.minFilter = LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true;
  return t;
}

/** Slopes of the soft hills (r, g) and of the grain (b, a), 0.5 being level, so a bump costs one look instead of four. Repeats. */
export function slopeTexture() {
  const S = 512, data = new Uint8Array(S * S * 4), grain = lattice(256, 5), r = random(78), soft = new Float32Array(S * S), rough = new Float32Array(S * S);
  for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) { soft[j * S + i] = hills(i / S, j / S); rough[j * S + i] = grain(i / 2, j / 2) * 0.7 + r() * 0.3; }
  const byte = (v: number) => Math.round(Math.min(1, Math.max(0, v * 0.5 + 0.5)) * 255);
  for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) {
    const at = (x: number, y: number) => ((j + y + S) % S) * S + ((i + x + S) % S), o = (j * S + i) * 4;
    data[o] = byte((soft[at(2, 0)] - soft[at(-2, 0)]) * 4); data[o + 1] = byte((soft[at(0, 2)] - soft[at(0, -2)]) * 4);
    data[o + 2] = byte(rough[at(0, 0)] - rough[at(3, 0)]); data[o + 3] = byte(rough[at(0, 0)] - rough[at(0, 3)]);
  }
  const t = new DataTexture(data, S, S, RGBAFormat);
  t.wrapS = t.wrapT = RepeatWrapping; t.magFilter = LinearFilter; t.minFilter = LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true;
  return t;
}
