import { hills } from "../world/noise";
import { DAY, blade, mound, pebble, pick, ripple, scatter, shell, smooth, type Beach } from "./kit";

/** A low sand island in a lagoon. Waves bend round both ends and meet behind it. */
export const tern: Beach = {
  id: "tern", name: "Tern Island", line: "Water on every side, and waves that wrap around.",
  flag: { x: 11.4, z: 8.0 },
  ground(x, z) {
    const n = hills(x / 26, z / 26) - 0.5, ox = x - 11.2, oz = (z - 8) * 0.74, out = Math.hypot(ox * (ox > 0 ? 0.88 : 1.12), oz) + (hills(x / 15 + 0.2, z / 15) - 0.5) * 1.5;
    let y = -0.62 - smooth(15, 24, x) * 1.0 + n * 0.3;
    y += smooth(6.4, 1.2, out) * 1.45; // the island
    y += smooth(3.6, 0.2, x + n * 2) * 1.9; // the mainland's edge behind the lagoon
    return y + ripple(x, z) + mound(x, z, 9.0, 11.4, 1.7) * 0.22;
  },
  rocks: [
    { x: 16.9, z: 12.9, r: 0.7, h: 1.05, seed: 31 }, { x: 17.7, z: 12.2, r: 0.4, h: 0.6, seed: 32 }, { x: 6.0, z: 2.9, r: 0.55, h: 0.85, seed: 33 }, { x: 5.2, z: 3.5, r: 0.35, h: 0.6, seed: 34 },
  ],
  tides: [
    { level: 0.18, amp: 0.2, period: 4.6, slant: 0.1, big: [], word: "A small one. Watch how it goes round the island." },
    { level: 0.42, amp: 0.3, period: 4.6, slant: 0.3, big: [], word: "Higher. The island gets smaller from every side." },
    { level: 0.5, amp: 0.36, period: 4.2, slant: -0.6, big: [], word: "Waves at an angle. They meet again behind the island." },
    { level: 0.54, amp: 0.36, period: 4.2, slant: 0.5, big: [[18, 0.18]], word: "One large wave. It hits the front, then comes back from behind." },
    { level: 0.56, amp: 0.34, period: 4.0, slant: 0, big: [[15, 0.16], [22, 0.29]], word: "The highest tide, with two large waves. Close the ring." },
  ],
  look: { ...DAY, sun: 0xfff4dd, sky: 0xbcd3de, bounce: 0xd8c9ae, backdrop: 0xb3b0a5, haze: 0xf2f0e9, zenith: 0xb4d6e4, dry: 0xeadfc8, wet: 0xb3a287, deep: 0x94795b, shallow: 0x7fd3c8, sea: 0x2a8f9f, abyss: 0x17577c, strength: 1.8, skylight: 0.74, toSun: [-0.42, 0.78, 0.46] },
  view: { turn: -0.36, tilt: 0.86, far: 37.5, x: 12.6, z: 8.7 },
  things: (r, clear) => ({
    grass: scatter(r, 260, [0.3, 11, 0.3, 15.7], (x, z) => clear(x, z) && (x < 2.1 || (mound(x, z, 8.9, 11.2, 1.5) > 0.1 + r() * 0.3)), blade([0x93a265, 0x86965c, 0xaeb078, 0x9fa86a])),
    palm: [{ x: 8.7, z: 11.1, size: 1.0, turn: 3.6, lift: -0.1 }, { x: 9.5, z: 11.9, size: 0.78, turn: 5.2, lift: -0.1, shade: 0.92 }, { x: 9.4, z: 5.4, size: 0.86, turn: 2.2, lift: -0.1, shade: 1.05 }, { x: 1.2, z: 3.2, size: 0.9, turn: 0.4, lift: -0.1 }, { x: 0.9, z: 12.2, size: 1.05, turn: 1.4, lift: -0.1 }],
    shell: scatter(r, 70, [4, 18, 1.5, 14.5], clear, shell([0xf6e9dc, 0xeccab8, 0xe2ab9b, 0xf7f1e6])),
    star: scatter(r, 9, [6, 18, 2, 14], (x, z) => clear(x, z) && Math.hypot(x - 11.4, z - 8) > 1.4, (q) => ({ size: 0.13 + q() * 0.07, color: pick(q, [0xcf7d5e, 0xc7694f, 0xd89a6a]) })),
    pebble: scatter(r, 120, [4, 21, 1, 15], (x, z) => clear(x, z) && hills(x / 11, z / 11 + 0.4) > 0.5, pebble([0x9d9486, 0xb5aa98, 0x81796e])),
    log: [{ x: 13.6, z: 11.4, size: 0.9, turn: 0.7, lift: 0.03 }],
    pail: [{ x: 9.3, z: 7.3, size: 0.34, turn: 1.1 }],
  }),
};
