import { hills } from "../world/noise";

export const smooth = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
/** A round hill, 1 in the middle and 0 at `r`. */
export const mound = (x: number, z: number, cx: number, cz: number, r: number) => Math.max(0, 1 - ((x - cx) ** 2 + (z - cz) ** 2) / (r * r)) ** 1.5;
export const bell = (v: number, middle: number, width: number) => Math.exp(-(((v - middle) / width) ** 2));
/** Distance to a line of points. */
export function away(x: number, z: number, line: [number, number][]) {
  let least = 99;
  for (let n = 0; n < line.length - 1; n++) {
    const [ax, az] = line[n], bx = line[n + 1][0] - ax, bz = line[n + 1][1] - az, t = Math.min(1, Math.max(0, ((x - ax) * bx + (z - az) * bz) / (bx * bx + bz * bz)));
    least = Math.min(least, Math.hypot(x - ax - bx * t, z - az - bz * t));
  }
  return least;
}
/** Gentle unevenness of the sand, about -0.03 to 0.03. */
export const ripple = (x: number, z: number) => (hills(x / 9, z / 9) - 0.5) * 0.05;

export interface Rock { x: number; z: number; r: number; h: number; seed: number }
export interface Tide {
  /** Where the water comes to rest, how high its waves are, seconds between them. */
  level: number; amp: number; period: number;
  /** How much sooner a wave reaches the near side than the far one, in periods. */
  slant: number;
  /** Large single waves: seconds after the tide was sent, and extra height. */
  big: [at: number, height: number][];
  word: string;
}
export interface Look {
  sun: number; sky: number; bounce: number; backdrop: number; haze: number; zenith: number;
  dry: number; wet: number; deep: number; shallow: number; sea: number; abyss: number; stoneDark: number; stoneLight: number;
  strength: number; skylight: number; toSun: [number, number, number];
}
export type Kind = "grass" | "reed" | "palm" | "pine" | "shell" | "star" | "pebble" | "log" | "post" | "boat" | "lighthouse" | "coral" | "pail";
export interface Spot { x: number; z: number; size: number; turn: number; color?: number; shade?: number; lift?: number; tip?: number }
export interface Beach {
  id: string; name: string;
  /** What makes it hard, in one line for the beach list. */
  line: string;
  flag: { x: number; z: number };
  /** Height of the untouched sand. Sea level at low tide is 0. */
  ground(x: number, z: number): number;
  rocks: Rock[];
  /** Top of solid bedrock, or a low number where there is none. */
  stone?(x: number, z: number): number;
  tides: Tide[];
  look: Look;
  view: { turn: number; tilt: number; far: number; x: number; z: number };
  /** What stands and lies on it. `clear` says whether a spot is free of rock. */
  things(r: () => number, clear: (x: number, z: number) => boolean): Partial<Record<Kind, Spot[]>>;
}

/** Up to `count` random spots inside a box that pass a test. Gives up after a fair number of tries, so a crowded beach never hangs. */
export function scatter(r: () => number, count: number, [x0, x1, z0, z1]: [number, number, number, number], keep: (x: number, z: number) => boolean, make: (r: () => number) => Omit<Spot, "x" | "z" | "turn">): Spot[] {
  const out: Spot[] = [];
  for (let tries = 0; tries < count * 12 && out.length < count; tries++) { const x = x0 + r() * (x1 - x0), z = z0 + r() * (z1 - z0); if (keep(x, z)) out.push({ x, z, turn: r() * 6.28, ...make(r) }); }
  return out;
}
export const pick = (r: () => number, list: number[]) => list[Math.floor(r() * list.length)];

export const GRASS = [0x8f9a5a, 0x7c8a52, 0xa8a566, 0xb7ab72, 0x6f8054], SHELLS = [0xf1e2d2, 0xe6bfa8, 0xd99f8c, 0xf4ece0, 0xc8a48c], STONES = [0x5d554f, 0x7b7068, 0x9a8c80, 0x4c4744];
export const blade = (colors = GRASS) => (r: () => number) => ({ size: 0.55 + r() * 0.6, color: pick(r, colors), shade: 0.85 + r() * 0.3 });
export const shell = (colors = SHELLS) => (r: () => number) => ({ size: 0.075 + r() * 0.07, tip: r() < 0.3 ? 2.9 : 0, color: pick(r, colors) });
export const pebble = (colors = STONES, big = 0.1) => (r: () => number) => ({ size: 0.025 + r() * r() * big, color: pick(r, colors) });

/** The look of the first beach; others change what differs. */
export const DAY: Look = {
  sun: 0xfff0d6, sky: 0xb4c8d8, bounce: 0xcfb394, backdrop: 0xaea69c, haze: 0xeeebe5, zenith: 0xadcbe2,
  dry: 0xdccdb1, wet: 0xa68a69, deep: 0x7d6248, shallow: 0x66c4c4, sea: 0x14718f, abyss: 0x0f3a66, stoneDark: 0x6d655f, stoneLight: 0xa09488,
  strength: 1.75, skylight: 0.72, toSun: [-0.5, 0.62, 0.6],
};
