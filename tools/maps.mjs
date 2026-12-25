// node tools/maps.mjs <out.png>   Checks every beach's numbers and draws a map of each, without a browser.
import { execFileSync } from "node:child_process";
import { createServer } from "vite";
const out = process.argv[2] ?? "shots/maps.png", W = 256, H = 160, S = 0.1;
globalThis.location ??= { search: "" };
const vite = await createServer({ server: { middlewareMode: true, hmr: false, ws: false }, appType: "custom", logLevel: "error", optimizeDeps: { noDiscovery: true } });
let bad = 0;
try {
  const { BEACHES } = await vite.ssrLoadModule("/src/beaches/index.ts"), { rockTop, clearOf } = await vite.ssrLoadModule("/src/world/beach.ts"), { random } = await vite.ssrLoadModule("/src/world/noise.ts");
  const img = Buffer.alloc(W * 3 * H * 2 * 3);
  BEACHES.forEach((b, n) => {
    const top = (x, z) => Math.max(b.ground(x, z), b.stone?.(x, z) ?? -9, rockTop(b, x, z)), flag = b.ground(b.flag.x, b.flag.z), problems = [], clear = clearOf(b);
    if (!clear(b.flag.x, b.flag.z)) problems.push("flag stands in rock");
    const level = Math.max(...b.tides.map((t) => t.level)); if (flag < level + 0.04) problems.push("the last tide drowns the flag at rest"); if (b.tides.length !== 5) problems.push("needs five tides");
    let edge = -9; for (let z = 0.1; z < 16; z += 0.1) edge = Math.max(edge, top(25.5, z)); if (edge > -0.6) problems.push(`sea edge too shallow, ${edge.toFixed(2)}`);
    const things = b.things(random(21), clear), counts = Object.entries(things).map(([k, v]) => `${k} ${v.length}`).join(", "); for (const [k, list] of Object.entries(things)) for (const s of list) if (!(s.x > 0 && s.x < 25.6 && s.z > 0 && s.z < 16)) problems.push(`${k} off the beach`);
    const along = []; for (let x = 0; x < 25.6; x += 1.6) along.push(top(x + 0.05, b.flag.z).toFixed(1));
    if (problems.length) bad++; console.log(problems.length ? "FAIL" : "ok  ", b.id.padEnd(7), `flag ${flag.toFixed(2)}, highest tide ${level}, edge ${edge.toFixed(2)}, across ${along.join(" ")}\n       ${counts} ${problems.join("; ")}`);
    const ox = (n % 3) * W, oy = Math.floor(n / 3) * H, rgb = (h) => [h >> 16, (h >> 8) & 255, h & 255];
    for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
      const x = (i + 0.5) * S, z = (j + 0.5) * S, y = top(x, z), light = Math.min(1.5, Math.max(0.4, 1 + (top(x + 0.1, z) - y) * 3 - (top(x, z + 0.1) - y) * 3)), stone = !clear(x, z);
      let c = rgb(stone ? b.look.stoneLight : y < 0.05 ? b.look.wet : b.look.dry).map((v) => v * light); if (y < 0) { const w = rgb(y < -1 ? b.look.sea : b.look.shallow), k = Math.min(0.9, 0.35 - y * 0.5); c = c.map((v, m) => v * (1 - k) + w[m] * k); }
      if (y > 0 && Math.abs(y - level) < 0.02) c = [255, 255, 255]; if (Math.hypot(x - b.flag.x, z - b.flag.z) < 0.35) c = [200, 60, 40];
      const o = ((oy + j) * W * 3 + ox + i) * 3; for (let m = 0; m < 3; m++) img[o + m] = Math.min(255, Math.max(0, c[m]));
    }
    const dot = { palm: [60, 110, 50], pine: [40, 80, 50], boat: [120, 40, 160], lighthouse: [220, 40, 40], log: [90, 60, 30], post: [90, 60, 30], pail: [230, 90, 60], reed: [130, 130, 60], coral: [220, 110, 120] };
    for (const [k, c] of Object.entries(dot)) for (const s of things[k] ?? []) for (let a = -1; a < 2; a++) for (let d = -1; d < 2; d++) { const i = Math.floor(s.x / S) + a, j = Math.floor(s.z / S) + d; if (i >= 0 && j >= 0 && i < W && j < H) { const o = ((oy + j) * W * 3 + ox + i) * 3; img.set(c, o); } }
  });
  execFileSync("ffmpeg", ["-v", "error", "-y", "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", `${W * 3}x${H * 2}`, "-i", "-", "-vf", "scale=iw*2:-1:flags=neighbor", out], { input: img });
} finally { await vite.close(); }
process.exit(bad ? 1 : 0);
