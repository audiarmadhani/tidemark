// node tools/where.mjs <beach,beach...>   Plays the tides over an untouched beach and says when water first reaches each side of the flag, to check what the tides' words promise.
import { withPage } from "./browser.mjs";
import { hands } from "./hands.mjs";
await withPage("/?dpr=0.5&new", async (page) => {
  await page.evaluate(hands);
  for (const beach of (process.argv[2] ?? "marram").split(",")) console.log(beach + "\n" + await page.evaluate(async (beach) => {
    const g = window.game, { game, grid, sim, state } = g, { play } = window.hands, out = [];
    if (game.beach.id !== beach) await g.go(g.beaches.find((b) => b.id === beach));
    const f = game.beach.flag, sides = { sea: [1.4, 0], near: [0, 1.4], land: [-1.4, 0], far: [0, -1.4], flag: [0, 0] };
    for (let n = 1; n < 5; n++) {
      game.fresh(); await play(6); game.tide = n; game.send(); const first = {};
      while (game.t < 32) { await play(30); const w = await sim.read(state.water[0]); for (const [name, [x, z]] of Object.entries(sides)) if (!(name in first) && w[(Math.floor((f.z + z) / grid.DX) * grid.NX + Math.floor((f.x + x) / grid.DX)) * 4] > 0.02) first[name] = game.t.toFixed(0); if (game.phase === "fell" && !first.fell) first.fell = game.t.toFixed(0); }
      out.push(`  tide ${n + 1}: ` + (Object.entries(first).map(([k, t]) => `${k} ${t}s`).join("  ") || "dry") + `  hold ${game.hold.toFixed(2)}`);
      game.again();
    }
    return out.join("\n");
  }, beach));
}, { width: 320, height: 200 });
