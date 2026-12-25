// node tools/rules.mjs   Checks the rules of the game without a browser: the real game.ts over a pretend simulation that only counts moved sand.
import { createServer } from "vite";
let bad = 0; const check = (name, ok, more = "") => { if (!ok) bad++; console.log(ok ? "ok  " : "FAIL", name, more); }, near = (a, b, by = 0.15) => Math.abs(a - b) < by;
globalThis.location = { search: "?grid=64" };
const kept = new Map(); globalThis.localStorage = { getItem: (k) => kept.get(k) ?? null, setItem: (k, v) => kept.set(k, v) };
const db = new Map(), ask = (v) => { const r = {}; queueMicrotask(() => { r.result = v; r.onsuccess?.(); }); return r; };
globalThis.indexedDB = { open: () => ask({ transaction: () => ({ objectStore: () => ({ get: (k) => ask(db.get(k)), put: (v, k) => { db.set(k, structuredClone(v)); return ask(k); }, delete: (k) => { db.delete(k); return ask(); } }) }) }) };
const vite = await createServer({ configFile: false, server: { middlewareMode: true, hmr: false, ws: false }, appType: "custom", logLevel: "error", optimizeDeps: { noDiscovery: true } });
try {
  const { createGame, SCOOP } = await vite.ssrLoadModule("/src/game/game.ts"), { COUNT } = await vite.ssrLoadModule("/src/sim/brush.ts"), grid = await vite.ssrLoadModule("/src/sim/grid.ts"), tides = await vite.ssrLoadModule("/src/game/tides.ts"), { BEACHES } = await vite.ssrLoadModule("/src/beaches/index.ts");
  const PER = grid.DX ** 2 / COUNT, scoop = (n) => Math.round((n * SCOOP) / PER); let led = [0, 0], sea = { depth: 0, speed: 0 }; const shelf = new Map();
  const probe = { now: null, s: 0, get next() { return this.s + 1; }, read() { this.s = this.next; this.now = { serial: this.s, dug: led[0], piled: led[1], ground: 1, depth: sea.depth, push: { x: sea.speed, z: 0 }, hit: null, around: 0, pack: 0 }; } };
  const sim = { load() { led = [0, 0]; }, step() {}, keep(n) { shelf.set(n, [...led]); }, bring(n) { led = [...shelf.get(n)]; }, rewind() {}, read: async () => new Float32Array(grid.CELLS * 4) };
  const game = createGame(sim, probe), wait = () => new Promise((r) => setTimeout(r, 5)), tick = (n = 1) => { for (let k = 0; k < n; k++) { game.step(); probe.read(); } };
  const work = (dug, piled) => { game.press({ x: 14, z: 12 }, 0); led[0] += scoop(dug); led[1] += scoop(piled); tick(3); game.release(); tick(3); };
  const now = () => ({ left: game.scoops, pail: game.pail, tide: game.tide }), same = (a, b) => near(a.left, b.left) && near(a.pail, b.pail) && a.tide === b.tide, text = (s) => `${s.left.toFixed(1)} left, pail ${s.pail.toFixed(1)}, tide ${s.tide}`;
  const fresh = async () => { db.clear(); sea = { depth: 0, speed: 0 }; await game.enter(BEACHES[0], false); tick(5); };
  const leave = async () => { if (game.free) game.freely(false); if (game.phase === "won") game.onward(); else if (game.phase !== "build") game.again(); await game.store(); await game.enter(BEACHES[1]); tick(5); await game.enter(BEACHES[0]); tick(5); };

  await fresh(); work(3, 0); tick(40000); work(2, 0); check("counting goes on after 40000 readings", near(game.pail, 5), text(now()));
  sea = { depth: 0.3, speed: 3 }; game.send(); tick(60 * 20); check("fast deep water brings the flag down", game.phase === "fell", `at ${game.t.toFixed(1)} s`); sea = { depth: 0, speed: 0 }; game.again(); tick(5); check("trying again gives the pail back", near(game.pail, 5), text(now()));

  await fresh(); work(4, 1); let was = now(); game.freely(true); tick(5); work(40, 5); await leave(); check("free build, another beach, back", same(now(), was), text(now()));
  await fresh(); work(4, 1); was = now(); tick(120); game.freely(true); tick(5); work(40, 5); tick(150); game.freely(false); tick(300); await wait(); await game.enter(BEACHES[0]); tick(5); check("free build, back, reload", same(now(), was), text(now()));
  await fresh(); work(4, 1); was = now(); game.send(); await wait(); work(10, 0); await leave(); check("digging in a tide, another beach, back", same(now(), was), text(now()));
  await fresh(); work(4, 1); tick(120); await wait(); work(5, 5); was = now(); game.freely(true); tick(500); await wait(); await game.enter(BEACHES[0]); tick(5); check("work done just before free build is saved", same(now(), was), text(now()));
  await fresh(); work(0, 0); tick(120); await wait(); check("a beach that was only patted is saved", db.has("marram")); game.fresh(); tick(120); await wait(); check("an untouched beach is not", !db.has("marram")); game.undo(); tick(120); await wait(); check("undoing Start over saves it again", db.has("marram"));
  await fresh(); game.tide = 4; game.send(); tick(60 * 44); check("the fifth tide wins", game.phase === "won"); tick(120); await wait(); check("and is saved before the card is answered", db.get("marram")?.tide === 5);
  await fresh(); for (let n = 0; n < 9; n++) work(1, 0); for (let n = 0; n < 6; n++) { check(`undo ${n + 1}`, game.canUndo); game.undo(); tick(3); } check("six undos take back six strokes", near(game.pail, 3) && !game.canUndo, text(now()));

  const lose = async () => { game.send(); await wait(); sea = { depth: 0.3, speed: 3 }; tick(60 * 20); sea = { depth: 0, speed: 0 }; await wait(); }, scoops = () => (db.get("marram").pail + db.get("marram").dug) / SCOOP;
  await fresh(); work(18, 18); await lose(); check("a loss with nothing left is saved with scoops to mend", game.phase === "fell" && near(scoops(), 6), scoops().toFixed(1)); await leave(); check("and they are there after another beach", near(game.pail, 6), text(now()));
  await fresh(); work(18, 18); await lose(); await game.enter(BEACHES[0]); tick(5); check("and after a reload with the card up", near(game.pail, 6), text(now()));
  await fresh(); work(18, 18); await lose(); game.again(); tick(60); await wait(); await game.enter(BEACHES[0]); tick(5); check("and after a reload when trying again", near(game.pail, 6), text(now()));
  await fresh(); work(4, 1); await lose(); game.again(); tick(5); check("no scoops are added when enough is left", near(game.pail, 3) && near(game.scoops, 14), text(now()));
  await fresh(); work(4, 0); tick(30); await wait(); await game.enter(BEACHES[0]); tick(5); check("a stroke is saved half a second after it", near(game.pail, 4), text(now()));
  await fresh(); game.tide = 4; game.send(); game.tool = "pile"; for (let n = 0; n < 60 * 44; n++) { game.press({ x: 14, z: 12 }, 0); tick(); } check("a hand held down when the last tide is won lets go", game.phase === "won" && !game.press({ x: 14, z: 12 }, 0)); game.release(); game.tool = "dig";
  await fresh(); work(5, 0); game.tool = "tower"; const one = game.press({ x: 14, z: 12 }, 0); game.release(); game.step(); const two = game.press({ x: 15, z: 12 }, 0); game.release(); game.tool = "dig"; check("two quick clicks do not make two towers from sand for one", one && !two);
  await fresh(); game.freely(true); tick(5); work(2, 0); game.choose(3); game.undo(); check("undo keeps the tide picked in free build", game.tide === 3); game.freely(false);
  db.set("marram", { version: 1, cells: grid.CELLS, tide: NaN, pail: 0, dug: 0, land: new Float32Array(grid.CELLS * 4) }); check("a damaged save is not opened", !(await game.enter(BEACHES[0])));

  // the sea's edge must rise and fall smoothly in every tide, however late
  let worst = 0, where = "", tall = 0;
  for (const b of BEACHES) for (let n = 0; n < 40; n++) for (const across of [0, 0.5, 1]) {
    const tide = tides.tideAt(b, n); let last = null;
    for (let t = 0; t < 43; t += 1 / 60) {
      tides.runSea(tide, t); let h = grid.sea.level.value + grid.sea.amp.value * 0.6;
      for (const big of grid.sea.big) h += big.value.y * Math.exp(-(((t - big.value.x + across * grid.sea.slant.value * grid.sea.period.value) / 1.1) ** 2));
      if (last !== null && Math.abs(h - last) > worst) { worst = Math.abs(h - last); where = `${b.id} tide ${n + 1}`; } last = h; tall = Math.max(tall, h);
    }
  }
  check("no wave appears in one step", worst < 0.03, `most ${worst.toFixed(3)} (${where}), highest edge ${tall.toFixed(2)}`);
} finally { await vite.close(); }
process.exit(bad ? 1 : 0);
