// node tools/beaches.mjs <out folder> [beach ...]   A picture of each beach at low tide and at the height of its last tide, and a check of its numbers.
import { mkdirSync } from "node:fs";
import { withPage } from "./browser.mjs";
import { hands } from "./hands.mjs";
const [out = "shots/beaches", ...names] = process.argv.slice(2); mkdirSync(out, { recursive: true });
let bad = 0; const views = JSON.parse(process.env.VIEWS ?? '{"wide":{}}'), at = Number(process.env.AT ?? 18), tide = Number(process.env.TIDE ?? 5), hide = !process.env.HUD;
await withPage("/?dpr=1&new", async (page) => {
  await page.evaluate(hands); if (hide) await page.addStyleTag({ content: "#hud { display: none }" });
  const shot = async (id, name) => { for (const [v, want] of Object.entries(views)) { await page.evaluate(async (want) => { const g = window.game; g.view.home({ ...g.game.beach.view, ...want }); g.view.update(0); for (let n = 0; n < 45; n++) g.show(1 / 30); g.draw(); await g.renderer.backend.device.queue.onSubmittedWorkDone(); g.draw(); }, want); await page.waitForTimeout(80); await page.screenshot({ path: `${out}/${id}-${name}${v === "wide" ? "" : "-" + v}.jpg`, type: "jpeg", quality: 88 }); } };
  for (const id of names.length ? names : await page.evaluate(() => window.game.beaches.map((b) => b.id))) {
    const t = Date.now(), facts = await page.evaluate(async (id) => {
      const g = window.game, b = g.beaches.find((b) => b.id === id); await g.go(b); await window.hands.play(12);
      const { NX, NZ, DX } = g.grid, s = await g.sim.read(g.state.sand[0]), h = (x, z) => s[(Math.floor(z / DX) * NX + Math.floor(x / DX)) * 4], flag = h(b.flag.x, b.flag.z), level = Math.max(...b.tides.map((t) => t.level));
      let edge = -9; for (let k = 0; k < NZ; k++) edge = Math.max(edge, s[(k * NX + NX - 1) * 4]);
      let wrong = 0; for (const v of s) if (!Number.isFinite(v)) wrong++;
      const row = []; for (let x = 0; x < 25.6; x += 1.6) row.push(+h(x + 0.05, b.flag.z).toFixed(2));
      return { flag: +flag.toFixed(2), level, edge: +edge.toFixed(2), wrong, row };
    }, id);
    const ok = facts.flag > facts.level + 0.04 && facts.edge < -0.6 && !facts.wrong; if (!ok) bad++;
    console.log(ok ? "ok  " : "FAIL", id, JSON.stringify(facts)); await shot(id, "low");
    if (at) { await page.evaluate(async ([tide, at]) => { const { game } = window.game; game.tide = tide - 1; game.send(); while (game.t < at && game.phase !== "build") await window.hands.play(6); }, [tide, at]); await shot(id, "high"); console.log("     ", await page.evaluate(() => `${window.game.game.phase}, hold ${window.game.game.hold.toFixed(2)}`), `${((Date.now() - t) / 1000).toFixed(0)}s`); }
  }
}, { width: 1200, height: 750 });
if (bad) process.exitCode = 1;
