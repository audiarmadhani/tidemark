// node tools/clip.mjs <out.mp4> <tide> <from second> <seconds> [camera json]   A short film of a wall meeting a tide, 30 frames a second.
import { mkdirSync, rmSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { withPage } from "./browser.mjs";
import { hands } from "./hands.mjs";
import { plans } from "./plans.mjs";
const [out, tide, from, length, camera = "{}"] = process.argv.slice(2), dir = `${out}.frames`;
mkdirSync(dir, { recursive: true });
await withPage(`/?dpr=1&new&beach=${process.env.BEACH ?? "marram"}`, async (page) => {
  await page.evaluate(hands); await page.evaluate(plans); await page.addStyleTag({ content: "#hud { display: none }" });
  await page.evaluate(async ([tide, from, cam]) => { const { game, view } = window.game; game.fresh(); await window.hands.play(12); await window.plans.wall(); game.tide = tide - 1; Object.assign(view.want, { x: 12, z: 8.2, far: 19, tilt: 0.95, turn: -0.2 }, cam); view.snap(); view.update(0); game.send(); while (game.t < from) await window.hands.play(6); }, [+tide, +from, JSON.parse(camera)]);
  for (let n = 0; n < length * 30; n++) {
    await page.evaluate(async () => { const g = window.game; await window.hands.play(2); g.show(1 / 30); g.draw(); await g.renderer.backend.device.queue.onSubmittedWorkDone(); });
    await page.screenshot({ path: `${dir}/${String(n).padStart(4, "0")}.jpg`, type: "jpeg", quality: 92 });
  }
}, { width: 1000, height: 640 });
execFileSync("ffmpeg", ["-v", "error", "-y", "-framerate", "30", "-i", `${dir}/%04d.jpg`, "-pix_fmt", "yuv420p", "-crf", "20", out]); rmSync(dir, { recursive: true });
console.log(`${process.cwd()}/${out}`);
