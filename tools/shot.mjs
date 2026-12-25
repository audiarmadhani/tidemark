// node tools/shot.mjs <out prefix> '<list of [name, js]>' [scale] [extra query]
// Stops the clock, runs each step against window.game and takes a picture after it. In a step: play(n) runs n frames, stroke(tool, points, seconds) works the sand.
import { mkdirSync } from "node:fs";
import { dirname } from "node:path";
import { withPage } from "./browser.mjs";
import { hands } from "./hands.mjs";

const [out, list, scale = "1", query = ""] = process.argv.slice(2);
mkdirSync(dirname(out), { recursive: true });
await withPage(`/?dpr=${scale}&new&beach=${process.env.BEACH ?? "marram"}${query}`, async (page) => {
  await page.evaluate(hands);
  for (const [name, js] of JSON.parse(list)) {
    await page.evaluate(`(async () => { const g = window.game, { sim, view, grid, brush, state, game } = g, { play, stroke } = window.hands; ${js}; view.snap(); view.update(0); for (let n = 0; n < 40; n++) g.show(1 / 30); g.draw(); await g.renderer.backend.device.queue.onSubmittedWorkDone(); g.draw(); })()`);
    await page.waitForTimeout(60);
    await page.screenshot({ path: `${out}-${name}.png` });
    console.log(`${process.cwd()}/${out}-${name}.png`);
  }
}, { width: 1440, height: 900, scale: Number(scale) });
