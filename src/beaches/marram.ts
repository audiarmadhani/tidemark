import { hills } from "../world/noise";
import { DAY, bell, blade, mound, pebble, ripple, scatter, shell, smooth, type Beach } from "./kit";

/** Open sand under grassy dunes. Waves come straight at the flag, and there is a hollow to lead water into. */
export const marram: Beach = {
  id: "marram", name: "Marram Bay", line: "Open sand and honest waves. Start here.",
  flag: { x: 9.6, z: 8.2 },
  ground(x, z) {
    const n = hills(x / 26, z / 26) - 0.5, line = x + Math.sin(z * 0.42 + 0.6) * 0.75 + n * 2.2;
    let y = 1.75 - smooth(1.5, 6.5, line) * 0.75; // dunes down to the flat upper beach
    y -= smooth(6.2, 15.2, line) * 1.16; // the slope people build on
    y -= smooth(14.5, 24, line) * 1.35; // sea floor
    y += bell(line, 18.2, 1.1) * 0.2; // a bar where waves stumble
    y += n * 0.22 * (1 - smooth(4, 8, x)) + ripple(x, z);
    y -= mound(x, z, 6.4, 13.2, 2.6) * 0.5; // a hollow that can take a channel's water
    return y + mound(x, z, 3.2, 4.2, 3.6) * 0.55;
  },
  rocks: [
    { x: 13.4, z: 1.7, r: 0.85, h: 1.15, seed: 1 }, { x: 14.5, z: 2.4, r: 0.5, h: 0.6, seed: 2 }, { x: 12.5, z: 2.5, r: 0.36, h: 0.4, seed: 3 },
    { x: 18.6, z: 13.4, r: 0.8, h: 1.5, seed: 4 }, { x: 19.5, z: 12.6, r: 0.42, h: 0.9, seed: 5 },
    { x: 2.0, z: 14.4, r: 0.75, h: 0.8, seed: 6 }, { x: 2.9, z: 14.9, r: 0.42, h: 0.45, seed: 7 },
  ],
  tides: [
    { level: 0.2, amp: 0.24, period: 4.6, slant: 0.15, big: [], word: "A small one. It comes to rest at the dotted line." },
    { level: 0.4, amp: 0.36, period: 4.6, slant: 0.3, big: [], word: "Higher now. Its waves can reach the flag." },
    { level: 0.45, amp: 0.4, period: 4.4, slant: -0.7, big: [], word: "This one comes in at an angle, past the three rocks first." },
    { level: 0.47, amp: 0.39, period: 4.2, slant: 0.3, big: [[17, 0.16], [21, 0.2]], word: "Watch for two large waves, one behind the other." },
    { level: 0.5, amp: 0.39, period: 4.2, slant: 0.1, big: [[20, 0.3]], word: "The highest tide, with one huge wave in the middle." },
  ],
  look: { ...DAY, wet: 0x9b8a72 },
  view: { turn: -0.3, tilt: 0.88, far: 37.5, x: 12.4, z: 8.9 },
  things: (r, clear) => ({
    grass: scatter(r, 620, [0.3, 6.5, 0.3, 15.7], (x, z) => clear(x, z) && Math.hypot(x - 6.4, z - 13.2) > 2.3 && hills(x / 13 + 0.3, z / 13) + (4.4 - x) * 0.045 + (Math.abs(z - 8) > 5 ? 0.05 : -0.05) > 0.55 + r() * 0.14, blade()),
    shell: scatter(r, 46, [7, 20, 0.6, 15.4], clear, shell()),
    pebble: scatter(r, 260, [5, 23, 0.3, 15.7], (x, z) => clear(x, z) && hills(x / 11, z / 11 + 0.4) > 0.47, pebble()),
    post: [0, 1, 2, 3, 4, 5, 6].map((n) => ({ x: 4.6 + Math.sin(n * 0.8) * 0.12, z: 5.6 + n * 0.62, size: 0.62 + r() * 0.1, turn: r() * 6, tip: (r() - 0.5) * 0.22, lift: -0.1 })),
    pail: [{ x: 6.9, z: 9.9, size: 0.34, turn: 0.6, tip: 0 }],
  }),
};
