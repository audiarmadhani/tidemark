// node tools/balance.mjs <beach,beach...|all> [plan ...]   Plays each plan through the five tides from a fresh beach, faster than the clock, and says how far the flag got.
// A tide sent twice is the same tide, so one run of a plan is enough.
import { withPage } from "./browser.mjs";
import { hands } from "./hands.mjs";
import { plans } from "./plans.mjs";
const [where = "all", ...names] = process.argv.slice(2);
await withPage("/?dpr=0.5&new", async (page) => {
  await page.evaluate(hands); await page.evaluate(plans);
  const beaches = where === "all" ? await page.evaluate(() => window.game.beaches.map((b) => b.id)) : where.split(",");
  for (const beach of beaches) for (const name of names.length ? names : ["nothing", "mound", "wall", "castle"]) {
    const t = Date.now(), row = await page.evaluate(async ([beach, name]) => {
      const g = window.game, { game } = g, { play } = window.hands, log = [];
      if (game.beach.id !== beach) await g.go(g.beaches.find((b) => b.id === beach)); game.fresh(); await play(12);
      while (game.tide < 5) {
        const n = game.tide; await window.plans[name](); game.send(); let low = 1; const last = [], from = g.probe.now.ground;
        while (game.phase === "tide") { await play(12); low = Math.min(low, game.hold); const p = g.probe.now; last.push(`${game.t.toFixed(0)}s hold ${game.hold.toFixed(2)} depth ${p.depth.toFixed(2)} speed ${Math.hypot(p.push.x, p.push.z).toFixed(1)} ground ${(p.ground - from).toFixed(2)}`); if (game.t > 40) game.t = 43.1; }
        log.push(low.toFixed(2)); if (game.phase === "fell") log.push("\n      " + last.filter((_, n) => (last.length - 1 - n) % 6 === 0).slice(-4).join("\n      "));
        if (game.phase === "fell" || game.tide === n || game.phase === "won") break; await play(12);
      }
      return { tides: game.tide, log, stand: g.probe.now.ground };
    }, [beach, name]);
    console.log(beach.padEnd(7), name.padEnd(8), `held ${row.tides} of 5, weakest hold in each: ${row.log.join("  ")}  stand ${row.stand.toFixed(2)} (${((Date.now() - t) / 1000).toFixed(0)}s)`);
  }
}, { width: 320, height: 200 });
