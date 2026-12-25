// node tools/lab.mjs    Checks the simulation: still water stays still, totals hold, a dam break stays sane.
import { withPage } from "./browser.mjs";

await withPage("/lab.html", async (page) => {
  const rows = await page.evaluate(async () => {
    const { sim, grid, state, brush, ledger, COUNT, feel } = window.lab, { NX, NZ, CELLS, DX } = grid, out = [];
    const make = (bed, depth, rock = 0) => {
      const s = new Float32Array(CELLS * 4), w = new Float32Array(CELLS * 4);
      for (let k = 0; k < NZ; k++) for (let i = 0; i < NX; i++) { const n = (k * NX + i) * 4, x = (i + 0.5) * DX, z = (k + 0.5) * DX, b = bed(x, z); s.set([b, 0.5, 0.95, rock], n); w[n] = depth(x, z, b); }
      sim.load(s, w);
    };
    const look = async () => {
      const w = await sim.read(state.water[0]), s = await sim.read(state.sand[0]), v = await sim.read(state.flow[0]);
      let water = 0, sand = 0, fast = 0, low = 0, bad = 0, wet = 0;
      for (let n = 0; n < CELLS; n++) { const h = w[n * 4]; water += h; sand += s[n * 4] + w[n * 4 + 1]; low = Math.min(low, h); if (h > 0.01) { wet++; fast = Math.max(fast, Math.hypot(v[n * 2], v[n * 2 + 1])); } if (!Number.isFinite(h + s[n * 4] + v[n * 2] + v[n * 2 + 1])) bad++; }
      return { water, sand, fast, low, bad, wet };
    };
    const castle = (x, z) => (Math.abs(x - 12) < 1.5 && Math.abs(z - 8) < 1.5 && !(Math.abs(x - 12) < 1 && Math.abs(z - 8) < 1) ? 1.4 : 0);
    const beach = (x) => 1.6 - x * 0.11;
    const row = (name, ok, facts) => out.push({ name, ok, ...facts });
    const near = (a, b, part) => Math.abs(a - b) <= Math.abs(b) * part;

    grid.open.value = 0; feel;
    // 1. a castle standing in a still lagoon
    make((x, z) => beach(x) + castle(x, z), (x, z, b) => Math.max(0, 0.6 - b), 1);
    let a = await look(); sim.step(900); let b = await look();
    row("still water", b.fast < 0.001 && b.bad === 0, { fastest: b.fast });
    // packed sand holds up while water only stands against it
    make((x, z) => beach(x) + castle(x, z), (x, z, b) => Math.max(0, 0.6 - b));
    const crest = async () => { const s = await sim.read(state.sand[0]); let top = 0, n = 0; for (let k = 0; k < NZ; k++) { const x = 13.25, z = (k + 0.5) * DX; if (Math.abs(z - 8) < 0.8) { top += s[(k * NX + Math.floor(x / DX)) * 4]; n++; } } return top / n; };
    const before = await crest(); sim.step(1200); const after = await crest();
    row("wall in still water", before - after < 0.15, { before, after });
    // 2. a column of water falls beside a wall, everything closed
    make((x, z) => beach(x) + castle(x, z), (x, z, b) => Math.max(0, 0.3 - b) + (Math.hypot(x - 17, z - 8) < 2 ? 1.2 : 0));
    a = await look(); sim.step(600); b = await look();
    row("closed box", near(b.water, a.water, 1e-4) && near(b.sand, a.sand, 2e-4) && b.low >= 0 && b.bad === 0, { waterChange: b.water / a.water - 1, sandChange: (b.sand - a.sand) / CELLS, fastest: b.fast });
    // 3. digging and piling, in water and out of it
    a = await look();
    const l0 = new Int32Array((await sim.read(ledger)).buffer);
    for (let n = 0; n < 60; n++) { brush.set("dig", { x: 16 + n * 0.03, z: 8 }, { x: 16 + n * 0.03 + 0.03, z: 8 }, 0.6, 0.02); sim.step(); }
    for (let n = 0; n < 60; n++) { brush.set("pile", { x: 13.5, z: 5 }, { x: 13.5, z: 5 }, 0.6, 0.02); sim.step(); }
    for (let n = 0; n < 30; n++) { brush.set("smooth", { x: 13.5, z: 5 }, { x: 13.5, z: 5 }, 0.6, 0.02); sim.step(); }
    brush.lift(); sim.step(120); b = await look();
    const l = new Int32Array((await sim.read(ledger)).buffer), dug = (l[0] - l0[0]) / COUNT, piled = (l[1] - l0[1]) / COUNT;
    row("digging", dug > 10 && piled > 10 && near(b.water, a.water, 1e-4) && Math.abs(b.sand - a.sand - piled + dug) < CELLS * 2e-5 * 3, { dug, piled, unexplained: b.sand - a.sand - piled + dug, waterChange: b.water / a.water - 1 });
    // 4. dam break onto dry sand
    make((x) => (x < 12 ? 0.1 : 0.0), (x) => (x < 8 ? 1.2 : 0));
    a = await look(); sim.step(90); const mid = await look(); sim.step(300); b = await look();
    row("dam break", b.low >= 0 && b.bad === 0 && mid.wet > a.wet * 1.5 && near(b.water, a.water, 1e-4), { wetBefore: a.wet, wetAfter: mid.wet, fastest: mid.fast, waterChange: b.water / a.water - 1 });
    // 5. open sea: waves come in, the level follows the sea, nothing piles up
    grid.open.value = 1; grid.sea.level.value = 0.2; grid.sea.amp.value = 0.25; grid.sea.period.value = 4;
    make((x) => 1.6 - x * 0.12, (x, z, b) => Math.max(0, 0.2 - b));
    a = await look(); sim.step(1800); b = await look(); grid.sea.amp.value = 0; sim.step(1800); const calm = await look();
    row("open sea", near(calm.water, a.water, 0.04) && b.bad === 0 && b.fast > 0.3 && calm.fast < 0.25, { during: b.water / a.water - 1, after: calm.water / a.water - 1, fastest: b.fast, calm: calm.fast });
    return out;
  });
  for (const { name, ok, ...facts } of rows) { console.log(ok ? "ok  " : "FAIL", name, JSON.stringify(facts)); if (!ok) process.exitCode = 1; }
});
