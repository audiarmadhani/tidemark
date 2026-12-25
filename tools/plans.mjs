/** Runs in the page, after hands: ways to defend the flag. Each spends whatever scoops are left. */
export const plans = `(() => {
  const { game } = window.game, { stroke, tower } = window.hands;
  const arc = (r, a, b, n = 9) => { const { x, z } = game.beach.flag; return Array.from({ length: n }, (_, i) => { const t = a + ((b - a) * i) / (n - 1); return [x + Math.cos(t) * r, z + Math.sin(t) * r]; }); };
  const there = (p) => [...p, ...[...p].reverse()];
  // where a plan digs its sand from: low on the beach unless it needs the hole somewhere
  const quarry = () => ({ marram: [[13.6, 11.5], [14.2, 13], [13.8, 14.6]], kettle: [[12.0, 10.6], [13.0, 9.6], [13.2, 8.2]], reef: [[13.0, 11.6], [13.4, 13], [13.0, 14.4]], creek: [[13.0, 2.6], [13.4, 4.0], [13.2, 5.2]], tern: [[13.4, 11.0], [12.4, 12.0], [11.2, 12.4]], ledge: [[11.0, 11.0], [11.2, 12.4], [10.8, 13.6]] })[game.beach.id];
  const dig = async (path) => { for (let n = 0; n < 14 && game.scoops > 0.4; n++) await stroke("dig", path, 0.7); };
  const pile = async (path) => { for (let n = 0; n < 14 && game.pail > 0.4; n++) await stroke("pile", path, 0.7); };
  const pat = (path) => stroke("smooth", there(path), 2.2);
  const wall = async (w) => { await pile(there(w)); await pat(w); };
  // from the third tide on, close the ring: water comes round the back
  const round = (r) => game.tide < 2 && !["tern", "creek"].includes(game.beach.id) ? arc(r, -1.7, 1.7, 13) : arc(r, -3.1, 3.1, 21);
  window.plans = {
    async nothing() {},
    async mound() { const { x, z } = game.beach.flag; await dig(quarry()); await pile([[x - 0.25, z], [x + 0.25, z + 0.1]]); await pat(arc(0.75, -3.1, 3.1, 13)); },
    // the trick that once won every tide: pile round the stones, then push it under the flag
    async raise() { await dig(quarry()); await pile(there(arc(0.95, -3.1, 3.1, 17))); for (let n = 0; n < 3; n++) for (const [x, z] of arc(0.95, -3.1, 3.1, 9)) await stroke("smooth", [[x, z], [game.beach.flag.x, game.beach.flag.z]], 0.4); },
    async wall() { await dig(quarry()); await wall(round(1.55)); },
    async moat() { await dig(there(arc(3.0, -1.6, 1.6, 13))); await wall(round(1.55)); },
    async channel() { await dig(there([[11.6, 6.2], [11.3, 8.6], [10.4, 10.6], [8.6, 12.0], [6.8, 13.0]])); await wall(round(1.5)); },
    // stop the water at the narrow place instead of round the flag: the gap in the reef, the mouth of the creek
    async dam() { const at = { reef: [[16.2, 7.9], [16.2, 10.1]], creek: [[10.8, 11.4], [10.8, 13.8]] }[game.beach.id]; if (game.tide % 2 || !at) { await dig(quarry()); await wall(round(1.55)); } else { await dig(quarry()); await wall(at); } },
    // one idea at a time: the sand that comes out is thrown away up the beach
    async onlymoat() { await dig(there(arc(1.8, -1.7, 1.7, 13))); await pile([[4.4, 7], [4.4, 9]]); },
    async onlychannel() { await dig([[10.9, 6.0], [10.8, 8.4], [10.2, 10.2], [8.6, 11.8], [6.8, 13.0]]); await pile([[4.4, 7], [4.4, 9]]); },
    // tricks that must not win: towers right by the stones, or one ring, built once and left alone
    async four() { if (game.tide) return; await dig(quarry()); for (const a of [-1.2, -0.4, 0.4, 1.2]) await tower(...arc(1.52, a, a, 2)[0]); },
    async once() { if (game.tide) return; await dig(quarry()); await wall(arc(1.55, -3.1, 3.1, 21)); },
    async loose() { await dig(quarry()); await pile(there(round(1.55))); },
    async front() { await dig(quarry()); await wall(arc(1.55, -1.7, 1.7, 13)); },
    async castle() { await dig(quarry()); for (const [x, z] of arc(1.55, -1.2, 1.2, 4)) if (game.pail > game.towerCost) await tower(x, z); await wall(round(1.55)); },
  };
})()`;
