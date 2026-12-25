// node tools/feel.mjs [picture folder]   Checks that the hand answers fast and stays under the pointer, and that no card or button hides the flag on small screens.
import { mkdirSync } from "node:fs";
import { chromium } from "playwright-core";
const out = process.argv[2] ?? "shots/feel"; mkdirSync(out, { recursive: true });
let bad = 0; const check = (name, ok, more = "") => { if (!ok) bad++; console.log(ok ? "ok  " : "FAIL", name, more); };
const browser = await chromium.launch({ channel: "chrome", headless: true, args: ["--enable-unsafe-webgpu", "--use-angle=metal", "--ignore-gpu-blocklist"] });
async function open(width, height, touch, path = "/?beach=marram&new") {
  const ctx = await browser.newContext({ viewport: { width, height }, hasTouch: touch, isMobile: touch, deviceScaleFactor: touch ? 2 : 1 }), page = await ctx.newPage();
  page.on("pageerror", (e) => check("no page errors", false, e.message));
  const t = Date.now(); await page.goto(`http://localhost:${process.env.PORT ?? 5331}${path}`); await page.waitForFunction(() => window.__ready === true, null, { timeout: 60000 });
  return { page, ctx, took: Date.now() - t };
}
const flat = ([x, y, z]) => { const v = window.game.view.camera.position.clone().set(x, y, z).project(window.game.view.camera); return [(v.x * 0.5 + 0.5) * innerWidth, (0.5 - v.y * 0.5) * innerHeight]; };
try {
  {
    const { page, ctx, took } = await open(1280, 800, false); console.log("ready after", took, "ms"); await page.waitForTimeout(2500);
    // empty space round the slab
    const edge = await page.evaluate(flat, [0.2, 0.7, 16.0]); await page.mouse.move(edge[0], Math.min(795, edge[1] + 45)); await page.waitForTimeout(150); const before = await page.evaluate(() => window.game.game.scoops);
    await page.mouse.down(); await page.waitForTimeout(500); await page.mouse.up(); check("pressing beside the beach digs nothing", (await page.evaluate(() => window.game.game.scoops)) === before);
    // frames from press to the first moved sand, with the pointer at rest and just after it moved
    const lag = async (rest) => page.evaluate(async ([p, rest]) => {
      const c = document.querySelector("canvas"), ev = (t, x, b) => c.dispatchEvent(new PointerEvent(t, { clientX: x, clientY: p[1], button: 0, buttons: b, pointerId: 1, pointerType: "mouse", bubbles: true })), frame = () => new Promise(requestAnimationFrame), hand = window.game.hand;
      ev("pointermove", p[0], 0); for (let n = 0; n < rest; n++) await frame(); ev("pointerdown", p[0], 1); let n = 0; while (!hand.spot && n < 40) { await frame(); n++; } ev("pointerup", p[0], 0); await frame(); return n;
    }, [await page.evaluate(flat, [13 + Math.random(), 0.7, 11]), rest]);
    const still = []; const moved = []; for (let n = 0; n < 6; n++) { still.push(await lag(20)); await page.waitForTimeout(80); moved.push(await lag(0)); await page.waitForTimeout(80); }
    check("a press on a resting pointer works at once", Math.max(...still) <= 2, `frames ${still}`); check("a press right after moving works soon", Math.max(...moved) <= 6, `frames ${moved}`);
    // the hand under the pointer over a long drag up the slope
    const a = await page.evaluate(flat, [13.5, 0.7, 12.5]), b = await page.evaluate(flat, [4.5, 1.2, 12.5]); await page.click("[data-tool=smooth]"); await page.mouse.move(...a); await page.waitForTimeout(150); await page.mouse.down(); let off = 0;
    for (let n = 1; n <= 20; n++) { const x = a[0] + ((b[0] - a[0]) * n) / 20, y = a[1] + ((b[1] - a[1]) * n) / 20; await page.mouse.move(x, y); await page.waitForTimeout(40); const p = await page.evaluate(() => { const s = window.game.hand.spot; return s && [s.x, window.game.game.beach.ground(s.x, s.z), s.z]; }); if (p) { const q = await page.evaluate(flat, p); off = Math.max(off, Math.hypot(q[0] - x, q[1] - y)); } }
    await page.mouse.up(); check("the hand stays under the pointer on a slope", off < 25, `at most ${off.toFixed(0)} px away`); await ctx.close();
  }
  for (const [w, h, touch] of [[390, 844, true], [844, 390, true], [360, 640, true], [800, 500, false], [1100, 760, false], [1440, 900, false]]) {
    const { page, ctx } = await open(w, h, touch); await page.waitForTimeout(1500); await page.screenshot({ path: `${out}/${w}x${h}-start.png` });
    const small = touch ? await page.evaluate(() => [...document.querySelectorAll("#hud button")].filter((b) => b.offsetParent && getComputedStyle(b).visibility !== "hidden").map((b) => [b.id || b.textContent.trim().slice(0, 12), b.getBoundingClientRect()]).filter(([n, r]) => r.width && (r.height < 43 || r.width < 33)).map(([n, r]) => `${n} ${r.width | 0}x${r.height | 0}`)) : [];
    check(`${w}x${h} buttons are big enough for a finger`, !small.length, small.join(", "));
    const over = await page.evaluate(() => { const r = (s) => document.querySelector(s)?.getBoundingClientRect(), parts = ["header", "#tools", "#store", "#sea", "#more"].map((s) => [s, r(s)]).filter(([, b]) => b?.width), hits = []; parts.forEach(([a, x], n) => parts.slice(n + 1).forEach(([b, y]) => { if (x.left < y.right - 1 && y.left < x.right - 1 && x.top < y.bottom - 1 && y.top < x.bottom - 1) hits.push(a + b); })); if (document.documentElement.scrollWidth > innerWidth) hits.push("wider than the screen"); return hits; });
    check(`${w}x${h} nothing overlaps`, !over.length, over.join(", "));
    for (const end of ["fell", "won"]) {
      await page.evaluate((end) => { const { game } = window.game; if (end === "won") { game.again?.(); game.tide = 4; } game.send(); }, end); await page.waitForTimeout(400);
      await page.evaluate((end) => { const { game } = window.game; if (end === "won") game.tide = 5; game.phase = end; }, end); await page.waitForTimeout(3200);
      const r = await page.evaluate(() => { const f = window.game.game.beach.flag, y = window.game.probe.now.ground, c = document.querySelector("#card").getBoundingClientRect(), pt = (h) => { const v = window.game.view.camera.position.clone().set(f.x, y + h, f.z).project(window.game.view.camera); return [(v.x * 0.5 + 0.5) * innerWidth, (0.5 - v.y * 0.5) * innerHeight]; }; return { points: [0, 0.6, 1.2].map(pt), c: [c.left, c.top, c.right, c.bottom], shown: c.width > 0 }; });
      const hid = r.points.some(([x, y]) => x > r.c[0] && x < r.c[2] && y > r.c[1] && y < r.c[3]), off = r.points.some(([x, y]) => x < 0 || y < 0 || x > w || y > h);
      check(`${w}x${h} ${end} card leaves the flag in sight`, r.shown && !hid && !off, r.shown ? `flag ${r.points[0].map(Math.round)} card ${r.c.map(Math.round)}` : "no card"); await page.screenshot({ path: `${out}/${w}x${h}-${end}.png` });
    }
    await ctx.close();
  }
} finally { await browser.close(); }
console.log(bad ? `${bad} problems` : "all well"); process.exitCode = bad ? 1 : 0;
