// node tools/tide.mjs <tide 1-5> <plan ...>   One tide on its own, met with the scoops a player would have had by then. ROUNDS=n gives fewer or more.
import { withPage } from "./browser.mjs";
import { hands } from "./hands.mjs";
import { plans } from "./plans.mjs";
const [tides, ...names] = process.argv.slice(2);
await withPage(`/?dpr=0.5&new&beach=${process.env.BEACH ?? "marram"}`, async (page) => {
  await page.evaluate(hands); await page.evaluate(plans);
  for (const tide of tides.split(",").map(Number)) for (const name of names) {
    const t = Date.now(), r = await page.evaluate(async ([tide, name, rounds]) => {
      const { game, probe } = window.game, { play } = window.hands;
      game.fresh(); await play(12);
      for (let n = 0; n < rounds; n++) { game.tide = n; await window.plans[name](); if (n < rounds - 1) { game.phase = "won"; game.onward(); await play(6); } }
      game.tide = tide - 1; game.send(); let low = 1; const log = [], start = probe.now.ground; let deep = 0, fast = 0, down = 0;
      while (game.phase === "tide") { await play(6); const p = probe.now; deep = Math.max(deep, p.depth); fast = Math.max(fast, Math.hypot(p.push.x, p.push.z)); low = Math.min(low, game.hold); if (Math.floor(game.t / 4) > log.length) { log.push(`${game.hold.toFixed(2)}/${deep.toFixed(2)}/${fast.toFixed(1)}`); deep = fast = 0; } if (game.phase === "fell") down = game.t; }
      return { low, down, log, start, end: probe.now.ground };
    }, [tide, name, name === "nothing" ? 1 : Number(process.env.ROUNDS ?? tide)]);
    console.log(`tide ${tide} ${name.padEnd(8)} ${r.down ? `FELL at ${r.down.toFixed(0)}s` : `held, weakest ${r.low.toFixed(2)}`}  ground ${r.start.toFixed(2)} to ${r.end.toFixed(2)}  hold/depth/speed every 4 s: ${r.log.join(" ")}  (${((Date.now() - t) / 1000).toFixed(0)}s)`);
  }
}, { width: 320, height: 200 });
