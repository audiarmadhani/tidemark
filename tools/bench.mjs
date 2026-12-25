// node tools/bench.mjs [grid ...]   Time per frame of the simulation and of the picture, many frames back to back. Only trust it on a quiet machine.
import { withPage } from "./browser.mjs";
import { hands } from "./hands.mjs";
const grids = process.argv.slice(2);
for (const grid of grids.length ? grids : ["512"]) await withPage(`/?new&beach=${process.env.BEACH ?? "marram"}&grid=${grid}&dpr=${process.env.DPR ?? 1.5}${process.env.AA ? `&aa=${process.env.AA}` : ""}`, async (page) => {
  await page.evaluate(hands);
  const row = await page.evaluate(async () => {
    const g = window.game, done = () => g.renderer.backend.device.queue.onSubmittedWorkDone(), out = {};
    const time = async (name, n, work) => { await done(); const a = performance.now(); for (let i = 0; i < n; i++) work(); const sent = performance.now() - a; await done(); out[name] = { ms: +((performance.now() - a) / n).toFixed(2), cpu: +(sent / n).toFixed(2) }; };
    g.game.tide = 3; g.game.send(); await window.hands.play(600);
    await time("sim", 240, () => g.sim.step()); await time("draw", 60, () => g.draw()); await time("frame", 90, () => { g.sim.step(); g.draw(); });
    const a = performance.now(); for (let i = 0; i < 30; i++) await g.probe.read(); out.probe = +((performance.now() - a) / 30).toFixed(2);
    return out;
  });
  console.log(grid, JSON.stringify(row));
}, { width: 1440, height: 900 });
