/** Runs in the page: plays the real game without waiting for the clock. */
export const hands = `(() => {
  const { game, probe, stop } = window.game; stop();
  const play = async (frames) => { for (let n = 0; n < frames; n++) { game.step(); if (n % 6 === 5) await probe.read(); } await probe.read(); };
  /** Moves the hand along points [x, z] at an even pace. */
  const stroke = async (tool, points, seconds) => {
    game.tool = tool; const total = Math.max(1, Math.round(seconds * 60)), runs = points.slice(1).map((p, n) => Math.hypot(p[0] - points[n][0], p[1] - points[n][1])), long = runs.reduce((a, b) => a + b, 0);
    for (let n = 0; n < total; n++) {
      let d = (long * n) / Math.max(1, total - 1), k = 0; while (k < runs.length - 1 && d > runs[k]) d -= runs[k++];
      const [a, b = a] = [points[k], points[k + 1]], t = runs[k] ? Math.min(1, d / runs[k]) : 0;
      game.press({ x: a[0] + (b[0] - a[0]) * t, z: a[1] + (b[1] - a[1]) * t }, 0); game.step(); if (n % 6 === 5) await probe.read();
    }
    game.release(); await probe.read();
  };
  const tower = async (x, z) => { const { FLAG, grid, sim, state } = window.game, s = await sim.read(state.sand[0]); let sum = 0, n = 0; for (let a = -0.36; a <= 0.37; a += 0.12) for (let c = -0.36; c <= 0.37; c += 0.12) { sum += s[(Math.floor((z + c) / grid.DX) * grid.NX + Math.floor((x + a) / grid.DX)) * 4]; n++; } game.tool = 'tower'; game.press({ x, z }, sum / n); game.step(); game.release(); await play(12); };
  window.hands = { play, stroke, tower };
})()`;
