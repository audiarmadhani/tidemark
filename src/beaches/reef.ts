import { hills } from "../world/noise";
import { DAY, bell, blade, pebble, pick, ripple, scatter, shell, smooth, type Beach } from "./kit";

const ridge = (z: number) => 17.0 + Math.sin(z * 0.55 + 0.4) * 0.7;
/** 1 inside a gap in the reef. */
const gap = (z: number) => Math.max(smooth(1.55, 0.85, Math.abs(z - 9.0)), smooth(1.0, 0.45, Math.abs(z - 2.6)));

/** A reef breaks the sea, except where it does not. */
export const reef: Beach = {
  id: "reef", name: "Coral Gap", line: "A reef stops the sea, except at the gap in front of you.",
  flag: { x: 9.5, z: 8.9 },
  ground(x, z) {
    const n = hills(x / 26, z / 26) - 0.5, line = x + Math.sin(z * 0.4 - 0.4) * 0.6 + n * 1.8;
    let y = 1.6 - smooth(1, 6.5, line) * 0.6;
    y -= smooth(7.6, 14.2, line) * 1.32; // steeper, because the lagoon is calm
    y -= smooth(17.5, 23, line) * 1.5; // the drop beyond the reef
    y -= bell(x, ridge(z), 1.4) * gap(z) * 0.18;
    return y + n * 0.2 * (1 - smooth(4, 8, x)) + ripple(x, z);
  },
  stone(x, z) {
    const ragged = gap(z + (hills(x / 3 + 0.6, z / 3) - 0.5) * 1.3), off = (x - ridge(z)) / (1.05 + (hills(x / 7, z / 7) - 0.5) * 0.9), top = 0.2 + (hills(x / 5 + 0.3, z / 5) - 0.5) * 0.55;
    return top - 1.1 * smooth(0.7, 1.25, Math.abs(off) + (hills(x / 2.5, z / 2.5) - 0.5) * 0.7) - 2.2 * ragged - 3 * smooth(1.2, 1.6, Math.abs(off));
  },
  rocks: [{ x: 18.8, z: 13.2, r: 0.6, h: 1.25, seed: 51 }, { x: 3.1, z: 2.0, r: 0.7, h: 0.7, seed: 52 }, { x: 14.6, z: 4.9, r: 0.45, h: 0.55, seed: 53 }],
  tides: [
    { level: 0.16, amp: 0.28, period: 4.6, slant: 0, big: [], word: "The reef takes most of this one. Watch the gap." },
    { level: 0.32, amp: 0.36, period: 4.6, slant: 0.2, big: [], word: "Higher. A jet comes through the gap, straight at the flag." },
    { level: 0.4, amp: 0.4, period: 4.4, slant: -0.4, big: [], word: "Now some waves clear the reef as well." },
    { level: 0.45, amp: 0.41, period: 4.4, slant: 0.4, big: [[18, 0.22]], word: "One large wave will go right over the reef." },
    { level: 0.49, amp: 0.4, period: 4.2, slant: 0, big: [[15, 0.16], [21, 0.22]], word: "The highest tide. The reef is under water, and two large waves follow." },
  ],
  look: { ...DAY, sun: 0xffeedb, sky: 0xc3cbda, bounce: 0xd9b8a4, backdrop: 0xb3a59f, haze: 0xf4eee9, zenith: 0xbbd3e3, dry: 0xe8cfbb, wet: 0xb29a8b, deep: 0x8f6a58, shallow: 0x80d2c4, sea: 0x23899c, abyss: 0x1a4a78, stoneDark: 0x7d6660, stoneLight: 0xb59a8b, strength: 1.72, skylight: 0.76, toSun: [-0.55, 0.66, 0.42] },
  view: { turn: -0.24, tilt: 0.92, far: 37.5, x: 12.6, z: 8.8 },
  things: (r, clear) => ({
    grass: scatter(r, 300, [0.3, 4.6, 0.3, 15.7], (x, z) => clear(x, z) && hills(x / 11 + 0.7, z / 11) + (3.4 - x) * 0.06 > 0.52 + r() * 0.14, blade([0x9aa06a, 0x868f5e, 0xb1a878])),
    palm: [{ x: 2.4, z: 13.4, size: 1.0, turn: 0.8, lift: -0.1 }, { x: 3.4, z: 14.4, size: 0.76, turn: 2.0, lift: -0.1, shade: 0.94 }, { x: 1.6, z: 4.6, size: 0.9, turn: 5.9, lift: -0.1, shade: 1.04 }],
    coral: scatter(r, 90, [14.6, 19.4, 0.5, 15.5], (x, z) => Math.abs(x - ridge(z)) < 1.8 && gap(z) < 0.5, (q) => ({ size: 0.16 + q() * 0.2, lift: -0.02, color: pick(q, [0xc98478, 0xd3a08a, 0xb87284, 0xc9b184, 0xa98a9c]) })),
    star: scatter(r, 12, [9, 16, 1, 15], clear, (q) => ({ size: 0.12 + q() * 0.08, color: pick(q, [0xcf7d5e, 0xb9635a, 0xd89a6a]) })),
    shell: scatter(r, 80, [6, 16, 0.6, 15.4], clear, shell([0xf6e6dc, 0xeec2b4, 0xe19a92, 0xf7f1e6])),
    pebble: scatter(r, 110, [5, 16, 0.3, 15.7], (x, z) => clear(x, z) && hills(x / 11, z / 11 + 0.4) > 0.5, pebble([0xa08a80, 0xb79e92, 0x86736b])),
    pail: [{ x: 7.2, z: 10.8, size: 0.34, turn: 5.0 }],
  }),
};
