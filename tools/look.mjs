// node tools/look.mjs <out prefix> <plan> <tide> <rounds> <seconds,seconds...>   Pictures of one plan meeting one tide.
import { withPage } from "./browser.mjs";
import { hands } from "./hands.mjs";
import { plans } from "./plans.mjs";
const [out, plan, tide, rounds, times] = process.argv.slice(2);
await withPage(`/?dpr=1&new&beach=${process.env.BEACH ?? "marram"}`, async (page) => {
  await page.evaluate(hands); await page.evaluate(plans);
  const shot = async (name) => { await page.evaluate(async () => { const g = window.game; for (let n = 0; n < 20; n++) g.show(1 / 30); g.draw(); await g.renderer.backend.device.queue.onSubmittedWorkDone(); g.draw(); }); await page.waitForTimeout(50); await page.screenshot({ path: `${out}-${name}.png` }); console.log(`${process.cwd()}/${out}-${name}.png`); };
  await page.evaluate(async ([plan, tide, rounds]) => { const { game, view } = window.game; game.fresh(); await window.hands.play(12); for (let n = 0; n < rounds; n++) { game.tide = n; await window.plans[plan](); if (n < rounds - 1) { game.phase = "won"; game.onward(); await window.hands.play(6); } } game.tide = tide - 1; Object.assign(view.want, { x: 10.4, z: 8.4, far: 16, tilt: 0.75, turn: -0.35 }); view.snap(); view.update(0); }, [plan, +tide, +rounds]);
  await shot("0"); await page.evaluate(() => window.game.game.send());
  for (const t of times.split(",").map(Number)) { await page.evaluate(async (t) => { while (window.game.game.t < t) await window.hands.play(6); }, t); console.log(await page.evaluate(() => { const g = window.game; return `hold ${g.game.hold.toFixed(2)} depth ${g.probe.now.depth.toFixed(3)}`; })); await shot(t); }
}, { width: 1100, height: 750 });
