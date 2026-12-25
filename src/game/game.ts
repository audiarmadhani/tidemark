import { COUNT, brush } from "../sim/brush";
import { CELLS, DX, FRAME } from "../sim/grid";
import type { Sim } from "../sim";
import type { Reading } from "../sim/probe";
import { weather } from "../sim/sand";
import { state } from "../sim/state";
import { BEACHES, type Beach } from "../beaches";
import { YARD, makeBeach, type Made } from "../world/beach";
import { dropRun, load, loadRun, save, saveRun } from "../save";
import { LAST, LENGTH, TIDES, TURN, runSea, tideAt } from "./tides";

export type Tool = "dig" | "pile" | "smooth" | "tower";
export type Phase = "build" | "tide" | "fell" | "won";
/** How much sand one scoop is, in cubic units, and how many you get before each tide. */
export const SCOOP = 0.12, SCOOPS = 18;
export const SIZES: Record<Tool, number> = { dig: 0.5, pile: 0.42, smooth: 0.5, tower: 0.52 };
const TOWER = 0.72, ROOM = 1.5, MEND = 6, PER_COUNT = (DX * DX) / COUNT, UNDOS = 6, SOON = 24;

/** Everything about a game that is not on the beach itself, as it was at one moment. */
interface Moment { tide: number; carried: number; dug: number; piled: number; dugBefore: number; piledBefore: number; pristine: boolean }

export function createGame(sim: Sim, probe: { now: Reading | null; next: number }) {
  /** The last reading, unless it was taken before the beach was last swapped. */
  let since = 0; const read = () => { const r = probe.now; return r && r.serial >= since ? r : null; };
  let made: Made, dugBefore = 0, piledBefore = 0, stroke: { x: number; z: number } | null = null, planted = 0, done = true, changed = 0, turn = 0, pristine = true;
  let before: Moment | null = null, parked: Moment | null = null;
  const undos: { shelf: string; was: Moment }[] = [], held = load<Record<string, number> | null>("held", null) ?? {};
  // the first version knew one beach and kept one number
  const old = load("best", 0); if (old > (held.marram ?? 0)) { held.marram = old; save("held", held); }

  // a tower comes up out of the bucket over a few steps
  let rising: { x: number; z: number; around: number; part: number } | null = null;
  const rise = () => { if (!rising) return false; rising.part = Math.min(1, rising.part + 0.12); brush.set("tower", rising, rising, SIZES.tower, 1, rising.around, TOWER * rising.part); if (rising.part === 1) { rising = null; paidBy = probe.next + 1; } return true; };
  /** Until a reading shows what a tower cost, its price is held back, or two quick clicks could spend the same sand. */
  let paidBy = 0; const owed = () => rising || (probe.now?.serial ?? 0) < paidBy;
  /** Whatever comes next finds it finished. */
  const finish = () => { while (rise()) sim.step(); brush.lift(); };

  const g = {
    beach: BEACHES[0], phase: "build" as Phase, tide: 0, t: 0, held, free: false, tool: "dig" as Tool,
    /** 1 is firmly planted, 0 is down. */
    hold: 1,
    /** What brought it down. */
    why: "push" as "push" | "sand",
    /** Run the rest of the tide quickly. */
    hurry: false,
    get canUndo() { return g.phase === "build" && undos.length > 0; },
    get scoops() { return g.free ? Infinity : Math.max(0, SCOOPS - g.dug / SCOOP); },
    dug: 0, piled: 0, carried: 0,
    /** Sand in the pail, in scoops. */
    get pail() { return g.free ? Infinity : Math.max(0, (g.carried + g.dug - g.piled) / SCOOP); },
    get lean() { return g.phase === "fell" ? 1.3 : (1 - g.hold) ** 1.3 * 0.75; },
    get tideNow() { return tideAt(g.beach, g.tide); },
    get canHurry() { return g.phase === "tide" && g.t > (!g.tide ? 18 : g.pail < 0.05 && g.scoops < 0.05 ? TURN : LAST) && !g.hurry; },
    /** Which side the water that did most harm came from. */
    from: "sea" as "sea" | "land" | "near" | "far",
    /** Seconds since water last ran round the pole. */
    wet: 99,
    towerCost: 3.6,

    /** Goes to a beach, back to a game left there if there is one. */
    async enter(b: Beach, saved = true) {
      rising = null; const run = saved ? await loadRun(b.id, CELLS) : null;
      made = makeBeach(b); g.beach = b; undos.length = 0; parked = null; g.free = false;
      if (run) {
        const sand = made.sand.slice(), water = made.water.slice();
        for (let n = 0; n < CELLS * 4; n += 4) { if (!sand[n + 3]) { sand[n] = run.land[n]; sand[n + 1] = run.land[n + 1]; sand[n + 2] = run.land[n + 2]; } water[n] = run.land[n + 3]; }
        sim.load(sand, water);
      } else sim.load(made.sand, made.water);
      calm(); g.tide = run?.tide ?? 0; g.carried = run?.pail ?? 0; clean(run?.dug ?? 0); changed = 0; pristine = !run;
      return !!run;
    },
    /** The same beach, untouched, from the first tide. Undo brings the old one back. */
    fresh() {
      if (g.phase !== "build") g.again();
      finish(); keepUndo(); sim.load(made.sand, made.water); calm(); if (!g.free) g.tide = 0; g.carried = 0; clean(); touch(); pristine = true;
    },
    /** The player calls the tide in. */
    send() {
      if (g.phase !== "build") return;
      g.release(); finish(); void g.store(); sim.keep("tide"); before = moment(); const b = g.beach.id; sent = null; void Promise.all([sim.read(state.sand[0]), sim.read(state.water[0])]).then(([sand, water]) => { if (g.beach.id === b) sent = { sand, water }; }); undos.length = 0; sim.rewind();
      Object.assign(g, { phase: "tide", t: 0, hold: 1, hurry: false }); planted = read()?.ground ?? 0;
    },
    /** Puts the beach back to how it was before this tide. */
    again() {
      if (!before || g.phase === "build") return; rising = null; const fell = g.phase === "fell";
      if (g.phase !== "won") { sim.bring("tide"); back(before); } else open(); calm(); undos.length = 0;
      // after a loss there are a few scoops to mend it with if nothing is left, because the same tide on the same beach would end the same way
      if (fell) { g.carried += mend(); touch(); }
    },
    /** Past the fifth tide. */
    onward() { if (g.phase === "won") { calm(); open(); } },
    undo() { if (!g.canUndo) return; rising = null; g.release(); const u = undos.pop()!, tide = g.tide; sim.bring(u.shelf); back(u.was); if (g.free) g.tide = tide; touch(); },

    /** Free build borrows the beach as it stands. The game waits on a shelf and comes back exactly as it was. */
    freely(on: boolean) {
      if (on === g.free) return;
      if (g.phase === "won") g.onward(); else if (g.phase !== "build") g.again();
      g.release(); finish(); undos.length = 0;
      if (on) { void g.store(); sim.keep("game"); parked = moment(); g.free = true; g.tide = Math.min(g.tide, TIDES - 1); } else { sim.bring("game"); g.free = false; if (parked) back(parked); parked = null; }
      calm();
    },
    /** Which tide to send next, in free build. */
    choose(n: number) { if (g.free && g.phase === "build") g.tide = n; },

    /** Why nothing can be done at a spot, if it is not the sand itself. */
    barred(at: { x: number; z: number; rock: boolean }): "rock" | "stones" | null { return at.rock ? "rock" : !g.free && Math.hypot(at.x - g.beach.flag.x, at.z - g.beach.flag.z) < (g.tool === "tower" ? ROOM : YARD) ? "stones" : null; },

    /** The hand goes down, moves, and lifts. One call per frame while it is down. True if it is doing something. */
    press(to: { x: number; z: number }, around: number): boolean {
      const first = !stroke, from = stroke ?? to;
      if (g.phase === "fell" || g.phase === "won") return false;
      if (first) finish(); stroke = { ...to }; brush.keepOff(g.beach.flag.x, g.beach.flag.z, g.free ? 0 : YARD, g.beach.ground(g.beach.flag.x, g.beach.flag.z));
      const size = SIZES[g.tool], fade = (have: number) => Math.min(1, have * 1.6);
      const able = g.tool === "dig" ? g.scoops > 0.02 : g.tool === "pile" ? g.pail > 0.02 : g.tool === "tower" ? first && !owed() && g.pail >= g.towerCost && !g.barred({ ...to, rock: false }) : true, slow = g.phase === "tide" ? 0.6 : 1; // the sea leaves less time to work
      // a hand that can do nothing must not use up an undo
      if (able && !marked) { keepUndo(); marked = true; }
      if (!able) { if (done) brush.lift(); return false; }
      done = false; touch(); pristine = false;
      if (g.tool === "tower") rising = { ...to, around, part: 0 };
      if (g.tool === "dig") brush.set("dig", from, to, size, 0.014 * fade(g.scoops));
      if (g.tool === "pile") brush.set("pile", from, to, size, 0.026 * slow * fade(g.pail));
      if (g.tool === "smooth") brush.set("smooth", from, to, size, 0.02 * slow);
      return true;
    },
    /** A click can be over before the next step, so what it asked for still gets done once. */
    release() { stroke = null; marked = false; if (done) brush.lift(); },

    /** One step of the world, a sixtieth of a second. */
    step() {
      const r = read();
      measure(); weather.drying.value = g.phase === "build" ? 0 : 1;
      if (g.phase === "tide" || g.phase === "fell") {
        g.t += FRAME; runSea(tideAt(g.beach, g.tide), g.t);
        if (g.phase === "tide" && r && !g.free) {
          // a loose pile settling under the flag is not the sea's doing
          if (g.t < 6) planted = r.ground;
          // only moving water pulls at it: a puddle never brings a flag down
          const speed = Math.hypot(r.push.x, r.push.z), was = g.hold, pull = Math.min(1, Math.max(0, (speed - 0.08) / 0.25)), washed = Math.max(0, planted - r.ground - 0.03) / 0.3;
          // and a thin sheet running off the sand pulls far less than a wave
          g.wet = r.depth > 0.015 ? 0 : g.wet + FRAME;
          if (r.depth > 0.025) g.hold -= FRAME * Math.min(0.32, (r.depth - 0.025) * (0.24 * pull + speed * speed * 3.4));
          harm[Math.abs(r.push.x) > Math.abs(r.push.z) ? (r.push.x < 0 ? "sea" : "land") : r.push.z < 0 ? "near" : "far"] += was - g.hold;
          g.why = 1 - washed < g.hold ? "sand" : "push"; g.hold = Math.min(g.hold, 1 - washed);
          if (g.hold <= 0) { g.hold = 0; g.from = (Object.keys(harm) as (keyof typeof harm)[]).sort((a, b) => harm[b] - harm[a])[0]; g.phase = "fell"; g.hurry = false; g.release(); marked = false; keepLoss(); }
        }
        if (g.phase === "tide" && g.t > LENGTH) {
          if (!g.free) { g.tide++; if (g.tide > (held[g.beach.id] ?? 0)) { const other = load<Record<string, number> | null>("held", null) ?? {}; held[g.beach.id] = g.tide; for (const b in other) held[b] = Math.max(held[b] ?? 0, other[b]); save("held", held); } }
          g.carried = Math.max(0, g.carried + g.dug - g.piled);
          const won = g.tide === TIDES && !g.free; calm(); marked = false; if (won) { g.phase = "won"; g.release(); } open(); changed = SOON;
        }
      } else runSea(null, 0);
      const grew = rise(); sim.step(); if (grew) brush.lift();
      done = true; if (g.tool === "tower" || !stroke) brush.lift();
      if (changed && (g.phase === "build" || g.phase === "won") && !stroke && ++changed > SOON) void g.store();
    },
    /** Writes the game down, so it is there after a reload. Free build is not kept. */
    async store() {
      if (g.free || !changed || (g.phase !== "build" && g.phase !== "won")) return;
      const b = g.beach, tide = g.tide, dug = g.dug, pail = g.carried - g.piled, id = ++turn; changed = 0;
      if (pristine && !g.tide) return void dropRun(b.id);
      const [sand, water] = await Promise.all([sim.read(state.sand[0]), sim.read(state.water[0])]);
      if (id !== turn) return;
      for (let n = 0; n < CELLS * 4; n += 4) sand[n + 3] = water[n];
      await saveRun(b.id, { version: 1, cells: CELLS, tide, pail, dug, land: sand });
    },
  };
  let marked = false, sent: { sand: Float32Array; water: Float32Array } | null = null;
  const mend = () => Math.max(0, MEND - g.scoops - g.pail) * SCOOP;
  /** Losing is written down at once, with the scoops for mending, so a reload on the card does not lose them. */
  function keepLoss() {
    if (!sent || !before || g.free) return;
    const { sand, water } = sent, m = before, have = (m.carried + m.dug - m.piled) / SCOOP + Math.max(0, SCOOPS - m.dug / SCOOP), land = sand.slice(); ++turn;
    for (let n = 0; n < CELLS * 4; n += 4) land[n + 3] = water[n];
    void saveRun(g.beach.id, { version: 1, cells: CELLS, tide: m.tide, pail: m.carried - m.piled + Math.max(0, MEND - have) * SCOOP, dug: m.dug, land });
  }
  const harm = { sea: 0, land: 0, near: 0, far: 0 };
  const calm = () => { Object.assign(g, { phase: "build", t: 0, hold: 1, hurry: false, wet: 99 }); Object.assign(harm, { sea: 0, land: 0, near: 0, far: 0 }); };
  const touch = () => { changed = 1; };
  const moment = (): Moment => ({ tide: g.tide, carried: g.carried, dug: g.dug, piled: g.piled, dugBefore, piledBefore, pristine });
  /** The count of moved sand came back with the beach, so only its starting points have to follow. */
  function back(m: Moment) { since = probe.next; ({ dugBefore, piledBefore, pristine } = m); g.tide = m.tide; g.carried = m.carried; g.dug = m.dug; g.piled = m.piled; }
  /** An untouched count, `dug` of which is already used up. */
  function clean(dug = 0) { since = probe.next; dugBefore = -Math.round(dug / PER_COUNT); piledBefore = 0; g.dug = dug; g.piled = 0; }
  function keepUndo() {
    if (g.phase !== "build") return;
    const shelf = undos.length < UNDOS ? `undo${["0", "1", "2", "3", "4", "5"].find((n) => !undos.some((u) => u.shelf === `undo${n}`))}` : undos.shift()!.shelf;
    sim.keep(shelf); undos.push({ shelf, was: moment() });
  }
  /** A new allowance: whatever was dug so far no longer counts. */
  function open() { dugBefore = (dugBefore + Math.round(g.dug / PER_COUNT)) | 0; piledBefore = (piledBefore + Math.round(g.piled / PER_COUNT)) | 0; g.dug = g.piled = 0; }
  // whole numbers that wrap around, so differences stay right for ever
  function measure() { const r = read(); if (!r) return; g.dug = ((r.dug - dugBefore) | 0) * PER_COUNT; g.piled = ((r.piled - piledBefore) | 0) * PER_COUNT; }
  return g;
}
export type Game = ReturnType<typeof createGame>;
