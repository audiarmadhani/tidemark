// node tools/profile.mjs   What each part of a frame costs, by timing it alone or leaving it out.
import { withPage } from "./browser.mjs";
import { hands } from "./hands.mjs";
await withPage(`/?dpr=${process.env.DPR ?? 1.5}`, async (page) => {
  await page.evaluate(hands);
  const rows = await page.evaluate(async () => {
    const g = window.game, r = g.renderer, done = () => r.backend.device.queue.onSubmittedWorkDone(), out = [];
    const time = async (name, n, work) => { await done(); let best = 1e9; for (let t = 0; t < 3; t++) { const a = performance.now(); for (let i = 0; i < n; i++) work(); await done(); best = Math.min(best, (performance.now() - a) / n); } out.push([name, +best.toFixed(2)]); };
    g.game.tide = 3; g.game.send(); await window.hands.play(600);
    await time("whole simulation step", 40, () => g.sim.step());
    const { passes } = g; for (const [name, p] of Object.entries(passes)) await time(`  ${name}`, 40, () => r.compute(p));
    await time("whole picture", 14, () => g.draw());
    const render = () => r.render(g.scene, g.view.camera); await time("  picture without its passes", 14, render);
    const all = []; g.scene.traverse((o) => { if (o.isMesh) all.push(o); });
    for (const o of all) { if (!o.userData.name) continue; o.visible = false; await time(`  without ${o.userData.name}`, 14, render); o.visible = true; }
    const shadows = all.filter((o) => o.castShadow); shadows.forEach((o) => { o.castShadow = false; }); await time("  without cast shadows", 14, render); shadows.forEach((o) => { o.castShadow = true; });
    return out;
  });
  for (const [n, ms] of rows) console.log(n.padEnd(34), ms);
}, { width: 1440, height: 900 });
