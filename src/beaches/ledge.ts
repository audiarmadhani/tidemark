import { hills } from "../world/noise";
import { DAY, away, blade, pebble, ripple, scatter, shell, smooth, type Beach } from "./kit";

const CLIFF: [number, number][] = [[1.6, -1], [1.9, 4.2], [1.2, 8.2], [2.1, 12.0], [1.8, 17]];

/** A strip of black sand under a cliff that throws every wave back. */
export const ledge: Beach = {
  id: "ledge", name: "Raven Ledge", line: "A thin strip under a cliff that throws waves back.",
  flag: { x: 7.9, z: 8.1 },
  ground(x, z) {
    const line = x + Math.sin(z * 0.5 + 1.2) * 0.45 + (hills(x / 26, z / 26) - 0.5) * 1.5;
    let y = 1.15 - smooth(2.5, 5.6, line) * 0.22;
    y -= smooth(5.4, 12.2, line) * 1.3; // short and steep
    y -= smooth(7.4, 6.2, line) * smooth(3.6, 4.8, x) * 0.24; // a low strip behind the flag, where water gathers
    y -= smooth(11.8, 16.2, line) * 1.0; // deep water close in
    return y + ripple(x, z);
  },
  stone(x, z) {
    const d = away(x, z, CLIFF) + (hills(x / 9, z / 9 + 0.2) - 0.5) * 1.5, step = (hills(x / 4, z / 4) - 0.5) * 0.35, low = away(x, z, [[13.0, 0.4], [10.6, 1.0], [6, 0.6]]) + (hills(x / 6, z / 6) - 0.5) * 0.7;
    const face = 2.9 - 1.1 * smooth(1.55, 1.8, d) - 4.8 * smooth(2.1, 2.45, d) + step;
    return Math.max(x < 1.6 ? 2.9 + step : -9, face, 0.85 - 4.2 * smooth(0.6, 1.25, low) + step * 0.6);
  },
  rocks: [
    { x: 14.6, z: 12.6, r: 0.95, h: 2.7, seed: 61 }, { x: 15.9, z: 13.4, r: 0.55, h: 1.9, seed: 62 }, { x: 13.6, z: 13.6, r: 0.45, h: 1.2, seed: 63 }, { x: 5.0, z: 13.9, r: 0.55, h: 0.6, seed: 64 }, { x: 11.9, z: 2.3, r: 0.5, h: 0.9, seed: 65 },
  ],
  tides: [
    { level: 0.16, amp: 0.2, period: 4.8, slant: 0.1, big: [], word: "A small one. The sea is close here." },
    { level: 0.3, amp: 0.25, period: 4.6, slant: 0.2, big: [], word: "Higher. Its last waves reach the flag." },
    { level: 0.4, amp: 0.3, period: 4.4, slant: -0.6, big: [], word: "At an angle, over the low rocks on the far side first." },
    { level: 0.43, amp: 0.3, period: 4.2, slant: 0.4, big: [[18, 0.16]], word: "One large wave. What passes the flag comes back off the cliff." },
    { level: 0.45, amp: 0.3, period: 4.2, slant: 0, big: [[15, 0.14], [21, 0.22]], word: "The highest tide, with two large waves. There is no room behind you." },
  ],
  look: { ...DAY, sun: 0xffe0c2, sky: 0xaab4c6, bounce: 0x7d7678, backdrop: 0x9b9391, haze: 0xf2e8df, zenith: 0xb9c4d6, dry: 0x6d6a70, wet: 0x3c3a40, deep: 0x46424a, shallow: 0x4a8a90, sea: 0x1f5a70, abyss: 0x16314c, stoneDark: 0x3e3d44, stoneLight: 0x74727a, strength: 2.0, skylight: 1.1, toSun: [0.42, 0.56, 0.62] },
  view: { turn: 0.3, tilt: 0.84, far: 37, x: 12.0, z: 8.7 },
  things: (r, clear) => ({
    grass: scatter(r, 330, [0.3, 2.6, 0.3, 15.7], (x, z) => x < 1.2 + hills(x / 5, z / 5) * 1.0 && hills(x / 9 + 0.2, z / 9) > 0.36 + r() * 0.18, blade([0x76805a, 0x66724e, 0x8d8c62])),
    pine: scatter(r, 6, [0.5, 1.5, 0.6, 15.4], (_, z) => Math.abs(z - 8) > 2 && z > 3.2, (q) => ({ size: 0.7 + q() * 0.4, shade: 0.8 + q() * 0.2, lift: -0.08 })),
    shell: scatter(r, 26, [5, 14, 1.6, 14.4], clear, shell([0xe9ded2, 0xcdb8aa, 0xf0e9df])),
    pebble: scatter(r, 420, [4, 16, 1, 15], (x, z) => clear(x, z) && hills(x / 9, z / 9 + 0.4) > 0.44, pebble([0x3d3b3e, 0x565257, 0x6c6769, 0x8a8481], 0.13)),
    log: [{ x: 5.9, z: 11.2, size: 1.15, turn: 1.2, lift: 0.03 }, { x: 5.2, z: 4.0, size: 0.8, turn: 2.5, lift: 0.02 }],
    pail: [{ x: 5.9, z: 6.6, size: 0.34, turn: 3.0 }],
  }),
};
