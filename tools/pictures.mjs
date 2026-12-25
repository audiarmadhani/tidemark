// node tools/pictures.mjs   Remakes the pictures on the list of beaches, src/pictures/*.webp. Needs cwebp.
import { execFileSync } from "node:child_process";
import { mkdirSync, rmSync } from "node:fs";
import { withPage } from "./browser.mjs";
import { hands } from "./hands.mjs";
const dir = "src/pictures"; mkdirSync(dir, { recursive: true });
await withPage("/?dpr=1&new", async (page) => {
  await page.evaluate(hands); await page.addStyleTag({ content: "#hud { display: none }" });
  for (const id of await page.evaluate(() => window.game.beaches.map((b) => b.id))) {
    await page.evaluate(async (id) => { const g = window.game, b = g.beaches.find((b) => b.id === id); await g.go(b); g.game.tide = 2; g.game.send(); while (g.game.t < 15.5) await window.hands.play(6); g.view.home({ ...b.view, x: b.view.x - 0.6, z: b.view.z - 0.5, far: 31.5 }); g.view.update(0); for (let n = 0; n < 30; n++) g.show(1 / 30); g.draw(); await g.renderer.backend.device.queue.onSubmittedWorkDone(); g.draw(); }, id);
    await page.waitForTimeout(80); await page.screenshot({ path: `${dir}/${id}.png` }); execFileSync("cwebp", ["-quiet", "-q", "80", "-resize", "640", "0", `${dir}/${id}.png`, "-o", `${dir}/${id}.webp`]); rmSync(`${dir}/${id}.png`); console.log(id);
  }
}, { width: 960, height: 600, scale: 1 });
