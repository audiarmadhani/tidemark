import { hills } from "../world/noise";
import { DAY, away, blade, mound, pebble, ripple, scatter, shell, smooth, type Beach } from "./kit";

const NORTH: [number, number][] = [[2, 0.6], [9, 1.2], [14.6, 1.7], [18.2, 3.0]], SOUTH: [number, number][] = [[2, 15.6], [9.5, 15.4], [12.5, 15.0], [14.8, 14.0], [17.8, 12.6]];

/** A round cove between two stone arms. Everything that comes through the mouth ends up in the middle. */
export const kettle: Beach = {
  id: "kettle", name: "Kettle Cove", line: "Two stone arms squeeze every wave into the middle.",
  flag: { x: 8.7, z: 8.0 },
  ground(x, z) {
    // the shore bends inland in the middle, so waves close in on the flag
    const line = x + ((z - 8) / 8) ** 2 * 2.6 - 0.6 + (hills(x / 26, z / 26) - 0.5) * 1.4;
    let y = 1.9 - smooth(0.5, 6.0, line) * 0.95;
    y -= smooth(5.8, 13.4, line) * 1.14;
    y -= smooth(13, 22, line) * 1.6;
    return y + ripple(x, z) + mound(x, z, 2.2, 8.4, 3) * 0.3;
  },
  stone(x, z) {
    const lump = (hills(x / 8 + 0.2, z / 8) - 0.5) * 0.8, rough = (hills(x / 3, z / 3 + 0.3) - 0.5) * 0.35;
    const arm = (line: [number, number][], r: number, tall: number) => { const d = away(x, z, line) + lump; return tall * smooth(r, r * 0.45, d) - 2.4 * smooth(r * 0.75, r * 1.05, d) + rough * smooth(r, r * 0.6, d); };
    const sink = 1 - smooth(15.5, 19.6, x) * 0.62; // the arms run down into the sea
    return Math.max(arm(NORTH, 2.0, 1.75 * sink), arm(SOUTH, 1.9, 1.6 * sink));
  },
  rocks: [
    { x: 19.4, z: 4.3, r: 0.85, h: 2.3, seed: 21 }, { x: 20.3, z: 3.4, r: 0.5, h: 1.75, seed: 22 }, { x: 18.9, z: 11.2, r: 0.7, h: 1.95, seed: 23 },
    { x: 12.6, z: 4.0, r: 0.42, h: 0.42, seed: 24 }, { x: 12.3, z: 12.2, r: 0.5, h: 0.5, seed: 25 },
  ],
  tides: [
    { level: 0.15, amp: 0.22, period: 4.8, slant: 0, big: [], word: "A gentle start, straight in through the mouth of the cove." },
    { level: 0.32, amp: 0.3, period: 4.6, slant: 0, big: [], word: "Higher. The arms push the waves together in front of the flag." },
    { level: 0.4, amp: 0.32, period: 4.4, slant: 0.4, big: [], word: "This one leans in along the lighthouse side." },
    { level: 0.44, amp: 0.34, period: 4.4, slant: -0.4, big: [[18, 0.16]], word: "One large wave will come through the mouth." },
    { level: 0.46, amp: 0.33, period: 4.2, slant: 0, big: [[16, 0.14], [22, 0.2]], word: "The highest tide. Two large waves, and the second is the bigger." },
  ],
  look: { ...DAY, sun: 0xfdf3e2, sky: 0xb9c6cf, bounce: 0xb8ada0, backdrop: 0xa3a8a8, haze: 0xebeceb, zenith: 0xbacedb, dry: 0xcfc5b4, wet: 0x8f8272, deep: 0x6a5e52, shallow: 0x74b9b4, sea: 0x1c6277, abyss: 0x12344e, stoneDark: 0x5f6263, stoneLight: 0x9b9a94, strength: 1.6, skylight: 0.8, toSun: [-0.35, 0.6, 0.62] },
  view: { turn: -0.18, tilt: 0.9, far: 40, x: 12.2, z: 9.6 },
  things: (r, clear) => {
    const high = (x: number, z: number) => x < 13.5 && (away(x, z, NORTH) < 1.0 || away(x, z, SOUTH) < 0.95);
    return {
      grass: scatter(r, 420, [0.3, 13.5, 0.3, 15.7], (x, z) => (high(x, z) || (x < 3.4 && clear(x, z))) && hills(x / 9 + 0.1, z / 9) > 0.36 + r() * 0.2, blade([0x7c8a5c, 0x6c7c55, 0x8f9468, 0x5f7050])),
      pine: scatter(r, 13, [0.7, 10.5, 0.5, 15.5], (x, z) => (high(x, z) && Math.abs(x - 11.6) > 1) || (x < 2.0 && Math.abs(z - 8) > 2.4), (q) => ({ size: 0.8 + q() * 0.55, shade: 0.85 + q() * 0.3, lift: -0.08 })),
      lighthouse: [{ x: 14.7, z: 14.05, size: 1, turn: 0.4, lift: -0.12 }],
      shell: scatter(r, 22, [7, 17, 3, 13], clear, shell()),
      pebble: scatter(r, 460, [5, 20, 2, 14], (x, z) => clear(x, z) && hills(x / 9, z / 9 + 0.4) > 0.42, pebble([0x6b6d6c, 0x85857f, 0x9a9890, 0x55585a, 0xa39c8e], 0.13)),
      log: [{ x: 5.4, z: 11.0, size: 1.1, turn: 2.0, lift: 0.03 }],
      pail: [{ x: 6.2, z: 6.3, size: 0.34, turn: 2.2 }],
    };
  },
};
