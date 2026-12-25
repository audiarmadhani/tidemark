import { sea } from "../sim/grid";
import type { Beach, Tide } from "../beaches/kit";

export const TIDES = 5;
/** The five of a beach, then rougher ones for as long as the player likes. */
export function tideAt(b: Beach, n: number): Tide {
  if (b.tides[n]) return b.tides[n];
  // rougher and rougher up to the fifteenth, which is about all the shallow water can carry
  const last = b.tides[TIDES - 1], more = Math.min(n - TIDES + 1, 10), slant = Math.sin(n * 2.3) * 0.38;
  return { ...last, amp: last.amp + more * 0.025, slant, big: [[14, 0.25], [21, 0.34 + more * 0.05]], word: `${more < 10 ? "Rougher than the last" : "As rough as it gets"}, ${slant > 0.12 ? "and from the near side first" : slant < -0.12 ? "and from the far side first" : "and straight in"}.` };
}
/** About how high the waves of a tide run up open sand. */
export const reachOf = (t: Tide) => t.level + t.amp * 1.7 + 0.8 * Math.max(0, ...t.big.map(([, height]) => height));

/** Seconds after it was sent: full, starting to go out, the last wave that can do harm, out, over. */
export const FULL = 11, TURN = 26, LAST = 33, OUT = 38, LENGTH = 43;
const CALM = 0.09, ease = (t: number) => { const k = Math.min(1, Math.max(0, t)); return k * k * (3 - 2 * k); };

/** Moves the sea through one tide. The wave clock starts with the tide, so `t` is the time on both. */
export function runSea(tide: Tide | null, t: number) {
  const up = tide ? ease(t / FULL) * (1 - ease((t - TURN) / (OUT - TURN))) : 0;
  sea.level.value = (tide?.level ?? 0) * up;
  sea.amp.value = CALM + ((tide?.amp ?? CALM) - CALM) * up;
  sea.period.value = tide?.period ?? 4.8; sea.slant.value = tide?.slant ?? 0.2;
  sea.big.forEach((wave, n) => { const [at, height] = tide?.big[n] ?? [-100, 0]; wave.value.set(at, height); });
}

/** What is happening, for the line of text. */
export function stageOf(tide: Tide, t: number): "rising" | "high" | "big" | "turning" | "going" {
  if (tide.big.some(([at]) => t > at - 2 && t < at + 6)) return "big";
  return t < FULL ? "rising" : t < TURN ? "high" : t < LAST ? "turning" : "going";
}
