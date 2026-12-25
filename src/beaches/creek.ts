import { hills } from "../world/noise";
import { DAY, away, blade, pebble, ripple, scatter, shell, smooth, type Beach } from "./kit";

/** From the sea along the near side, then round behind the flag. */
const BED: [number, number][] = [[19, 13.6], [14.5, 13.2], [10.6, 12.5], [7.9, 11.4], [6.6, 9.5], [6.4, 7.2], [6.9, 5.2]];

/** Where the bank between the creek and the flag is lowest. */
const LOW: [number, number][] = [[8.7, 7.9], [6.6, 8.6]];

/** A salt creek brings the tide in behind the flag. */
export const creek: Beach = {
  id: "creek", name: "Heron Creek", line: "The tide also comes up the creek, behind your back.",
  flag: { x: 9.4, z: 7.4 },
  ground(x, z) {
    const n = hills(x / 26, z / 26) - 0.5, line = x + Math.sin(z * 0.38 + 2.1) * 0.6 + n * 1.8;
    let y = 1.35 - smooth(0.5, 5, line) * 0.4;
    y -= smooth(7.4, 15.4, line) * 1.1;
    y -= smooth(14.8, 24, line) * 1.35;
    const d = away(x, z, BED) + (hills(x / 7, z / 7 + 0.5) - 0.5) * 0.8, bed = -0.38 - smooth(12, 20, x) * 0.6 + smooth(7, 4.6, z) * 0.35;
    y += (Math.min(y, bed) - y) * smooth(1.9, 0.55, d);
    y -= smooth(1.7, 0.2, away(x, z, LOW)) * 0.16;
    return y + ripple(x, z) + smooth(6, 2, z) * smooth(8, 4, x) * 0.25;
  },
  rocks: [{ x: 16.8, z: 10.3, r: 0.6, h: 0.75, seed: 41 }, { x: 17.5, z: 10.9, r: 0.38, h: 0.5, seed: 42 }, { x: 15.4, z: 2.2, r: 0.6, h: 0.7, seed: 43 }],
  tides: [
    { level: 0.2, amp: 0.2, period: 4.8, slant: 0.2, big: [], word: "A small one. See how far it gets up the creek." },
    { level: 0.42, amp: 0.29, period: 4.6, slant: 0.2, big: [], word: "Higher. The creek fills behind the flag." },
    { level: 0.49, amp: 0.32, period: 4.4, slant: -0.5, big: [], word: "At an angle. The creek comes up behind you before the waves arrive." },
    { level: 0.53, amp: 0.33, period: 4.4, slant: 0.4, big: [[18, 0.2]], word: "One large wave, on the beach and up the creek." },
    { level: 0.57, amp: 0.33, period: 4.2, slant: 0, big: [[16, 0.16], [21, 0.26]], word: "The highest tide. Guard the front, and close the back or dam the creek." },
  ],
  look: { ...DAY, sun: 0xffe9c4, sky: 0xb7bfc4, bounce: 0xb9a382, backdrop: 0xa7a28f, haze: 0xefebe0, zenith: 0xbed0d7, dry: 0xcdb993, wet: 0x8c7353, deep: 0x66523a, shallow: 0x7fb5a0, sea: 0x2f6f74, abyss: 0x1c4153, stoneDark: 0x5e5a4e, stoneLight: 0x948b78, strength: 1.75, skylight: 0.7, toSun: [-0.62, 0.5, 0.5] },
  view: { turn: -0.42, tilt: 0.88, far: 37.5, x: 12.0, z: 8.9 },
  things: (r, clear) => {
    const bank = (x: number, z: number) => { const d = away(x, z, BED); return x < 12 && d > 0.75 && d < 2.0; };
    return {
      grass: scatter(r, 380, [0.3, 7, 0.3, 15.7], (x, z) => clear(x, z) && away(x, z, BED) > 1.5 && x < 5.2 && hills(x / 10 + 0.4, z / 10) > 0.38 + r() * 0.2, blade([0x9a9256, 0x857f4e, 0xb09f62, 0x74754a])),
      reed: scatter(r, 140, [2, 12, 4, 15.6], (x, z) => bank(x, z) && Math.hypot(x - 9.4, z - 7.4) > 2.9 && hills(x / 6, z / 6 + 0.1) > 0.44 + r() * 0.14, (q) => ({ size: 0.75 + q() * 0.5, shade: 0.85 + q() * 0.3, color: [0xa39a5e, 0x8c8b55, 0xb8a56a][Math.floor(q() * 3)] })),
      boat: [{ x: 7.7, z: 14.2, size: 1, turn: 0.5, lift: 0.02 }],
      post: [0, 1, 2, 3, 4].map((n) => ({ x: 10.2 + n * 0.75, z: 14.35 + (n % 2) * 0.05, size: 1.0 + r() * 0.12, turn: r() * 6, tip: (r() - 0.5) * 0.1, lift: -0.2 })),
      shell: scatter(r, 26, [7, 18, 0.6, 12], clear, shell()),
      pebble: scatter(r, 200, [5, 21, 0.3, 15.7], (x, z) => clear(x, z) && hills(x / 11, z / 11 + 0.4) > 0.47, pebble([0x5b5243, 0x766a57, 0x8e806a, 0x47412f])),
      log: [{ x: 11.6, z: 3.0, size: 1.2, turn: 0.9, lift: 0.03 }],
      pail: [{ x: 8.2, z: 5.6, size: 0.34, turn: 4.0 }],
    };
  },
};
