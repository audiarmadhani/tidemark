/** All sound is made here, from noise and a few tones. It is built while nothing happens and starts with the first click or key, as browsers require. */
export function createSound() {
  let ctx: AudioContext | null = null, surf: GainNode, wash: BiquadFilterNode, hiss: GainNode, out: GainNode, sea: AudioBufferSourceNode, muted = false, noise: AudioBuffer, playing = false;
  const LOUD = 0.6, some = (a: number, b: number) => a + Math.random() * (b - a);
  const build = () => {
    if (ctx) return;
    ctx = new AudioContext(); out = ctx.createGain(); out.gain.value = muted ? 0 : LOUD;
    // keeps a loud sea and a busy hand together below the top
    const press = ctx.createDynamicsCompressor(); press.threshold.value = -14; press.ratio.value = 5; press.attack.value = 0.004; press.release.value = 0.2; out.connect(press).connect(ctx.destination);
    noise = ctx.createBuffer(1, ctx.sampleRate * 4, ctx.sampleRate); const d = noise.getChannelData(0); let b = 0;
    for (let i = 0; i < d.length; i++) { const w = Math.random() * 2 - 1; b = b * 0.97 + w * 0.03; d[i] = b * 5 + w * 0.12; }
    sea = ctx.createBufferSource(); sea.buffer = noise; sea.loop = true;
    wash = ctx.createBiquadFilter(); wash.type = "lowpass"; wash.frequency.value = 500; surf = ctx.createGain(); surf.gain.value = 0;
    const top = ctx.createBiquadFilter(); top.type = "highpass"; top.frequency.value = 2600; hiss = ctx.createGain(); hiss.gain.value = 0;
    sea.connect(wash).connect(surf).connect(out); sea.connect(top).connect(hiss).connect(out);
  };
  const puff = (freq: number, length: number, loud: number) => {
    if (!ctx || !playing) return;
    const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain(), t = ctx.currentTime;
    s.buffer = noise; f.type = "bandpass"; f.frequency.value = freq * some(0.8, 1.2); f.Q.value = 0.8;
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(loud, t + length * 0.2); g.gain.exponentialRampToValueAtTime(0.001, t + length);
    s.connect(f).connect(g).connect(out); s.start(t, Math.random() * 3, length);
  };
  const tone = (freq: number, at: number, length: number, loud: number) => {
    if (!ctx || !playing) return;
    const o = ctx.createOscillator(), g = ctx.createGain(), t = ctx.currentTime + at;
    o.type = "triangle"; o.frequency.value = freq; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(loud, t + 0.02); g.gain.exponentialRampToValueAtTime(0.0008, t + length);
    o.connect(g).connect(out); o.start(t); o.stop(t + length);
  };
  /** A gull somewhere behind the player: a few cries that rise, break and fall, no two alike. */
  const gull = () => {
    if (!ctx || !playing) return;
    const side = ctx.createStereoPanner(), far = ctx.createBiquadFilter(), high = some(900, 1150), cries = 2 + Math.floor(Math.random() * 3); let t = ctx.currentTime + 0.05;
    side.pan.value = some(-0.8, 0.8); far.type = "bandpass"; far.frequency.value = 1500; far.Q.value = 0.9; far.connect(side).connect(out);
    for (let n = 0; n < cries; n++) {
      const o = ctx.createOscillator(), shake = ctx.createOscillator(), depth = ctx.createGain(), g = ctx.createGain(), long = some(0.18, 0.5), f = high * (1 - n * 0.05) * some(0.95, 1.05), peak = some(0.15, 0.4);
      o.type = "sawtooth"; o.frequency.setValueAtTime(f * some(0.66, 0.8), t); o.frequency.exponentialRampToValueAtTime(f * 1.18, t + long * peak); o.frequency.exponentialRampToValueAtTime(f * some(0.6, 0.75), t + long);
      shake.frequency.value = some(22, 34); depth.gain.value = f * 0.03; shake.connect(depth).connect(o.frequency);
      const loud = some(0.07, 0.11); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(loud, t + 0.03); g.gain.setValueAtTime(loud, t + long * 0.6); g.gain.exponentialRampToValueAtTime(0.0006, t + long);
      o.connect(g).connect(far); for (const x of [o, shake]) { x.start(t); x.stop(t + long + 0.02); } t += long + some(0.05, 0.16);
    }
  };
  let next = 0, cry = 0;
  return {
    /** Making the sounds takes a moment, so it is done ahead. */
    build,
    /** From a real click, tap or key. */
    start() { build(); if (!playing) { playing = true; sea.start(); } if (ctx!.state === "suspended" && !document.hidden) void ctx!.resume(); },
    get muted() { return muted; },
    /** A hidden tab makes no noise. */
    rest(on: boolean) { if (ctx && playing) void (on ? ctx.suspend() : ctx.resume()); },
    mute(on: boolean) { muted = on; if (ctx) out.gain.setTargetAtTime(on ? 0 : LOUD, ctx.currentTime, 0.05); },
    /** How rough the sea is, and where in its wave it stands. */
    sea(rough: number, phase: number) {
      if (!ctx || !playing) return;
      const swell = 0.5 + 0.5 * Math.cos((phase - 0.35) * Math.PI * 2), t = ctx.currentTime;
      surf.gain.setTargetAtTime(0.1 + rough * (0.35 + swell * 0.75), t, 0.2); wash.frequency.setTargetAtTime(260 + rough * 900 + swell * 420, t, 0.2); hiss.gain.setTargetAtTime(rough * swell * swell * 0.32, t, 0.25);
    },
    /** Now and then a gull, less when the sea is loud. */
    birds(calm: boolean) { const t = performance.now(); if (!cry) cry = t + 6000; if (t > cry) { cry = t + 14000 + Math.random() * 26000; if (calm) gull(); } },
    /** The sand under the hand has just become as hard as it gets. */
    firm() { puff(240, 0.12, 0.8); tone(262, 0, 0.16, 0.07); },
    pick() { puff(2100, 0.05, 0.4); },
    work(tool: string) { const t = performance.now(); if (t < next) return; next = t + some(70, 130); puff(tool === "smooth" ? 1500 : tool === "dig" ? 900 : 620, some(0.1, 0.17), (tool === "smooth" ? 0.38 : 0.6) * some(0.7, 1.1)); },
    thump() { puff(170, 0.22, 0.9); puff(800, 0.12, 0.45); },
    call() { tone(392, 0, 0.9, 0.12); tone(523, 0.16, 1.1, 0.1); },
    /** A tide held, or all five of them. */
    held(all = false) { (all ? [523, 659, 784, 1047] : [523, 659, 784]).forEach((f, n) => tone(f, n * 0.13, all && n === 3 ? 2.2 : 1.1, 0.11)); if (all) [392, 523].forEach((f) => tone(f, 0.42, 2, 0.06)); },
    fell() { [392, 330, 262].forEach((f, n) => tone(f, n * 0.2, 1.1, 0.1)); puff(300, 0.5, 0.5); },
  };
}
