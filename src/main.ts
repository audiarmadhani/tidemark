import { HalfFloatType, NeutralToneMapping, RenderPipeline, RenderTarget, WebGPURenderer } from "three/webgpu";
import { renderOutput, texture } from "three/tsl";
import { fxaa } from "three/addons/tsl/display/FXAANode.js";
import { BEACHES, beachCalled, type Beach } from "./beaches";
import { SCOOPS, createGame, SIZES, type Tool } from "./game/game";
import { createHud } from "./game/hud";
import { reachOf, tideAt } from "./game/tides";
import { createHand } from "./hand";
import { load, save } from "./save";
import { createSim } from "./sim";
import { brush } from "./sim/brush";
import * as grid from "./sim/grid";
import { createProbe } from "./sim/probe";
import { feel, sandSteps } from "./sim/sand";
import { waterPasses } from "./sim/water";
import { state } from "./sim/state";
import { surfacePasses } from "./sim/surface";
import { createSound } from "./sound";
import { rockTop, showSolids, standing } from "./world/beach";
import { createCrumbs } from "./world/crumbs";
import { createFlag } from "./world/flag";
import { dress, sun } from "./world/light";
import { createProps } from "./world/props";
import { mark, ring } from "./world/sandmesh";
import { createStage } from "./world/stage";
import { createView } from "./world/view";

const q = new URLSearchParams(location.search);
const sorry = (text: string) => { const p = document.createElement("p"); p.id = "sorry"; p.textContent = text; document.body.append(p); throw new Error(text); };
const none = "Tidemark needs WebGPU, which this browser does not have. A current Chrome, Edge or Safari will run it.", stuckCard = "Tidemark could not start the graphics card. Closing other tabs or restarting the browser often helps.";
if (!navigator.gpu) sorry(none); if (!(await navigator.gpu.requestAdapter().catch(() => null))) sorry(none);

const renderer = new WebGPURenderer({ antialias: false, powerPreference: "high-performance" });
renderer.shadowMap.enabled = true;
renderer.toneMapping = NeutralToneMapping;
document.body.append(renderer.domElement);
await renderer.init().catch(() => sorry(stuckCard));
// three goes on with an older kind of graphics when the card refuses, and the sea cannot run on that
if (!(renderer.backend as unknown as { isWebGPUBackend?: boolean }).isWebGPUBackend) sorry(stuckCard);

const sim = createSim(renderer), scene = createStage(), view = createView(), probe = createProbe(renderer), sound = createSound(), flag = createFlag(), props = createProps(), crumbs = createCrumbs();
scene.add(sun, sun.target, props.group, flag.root, crumbs.mesh);
const game = createGame(sim, probe), canvas = renderer.domElement;

const pick = (tool: Tool) => { if (tool !== game.tool) sound.pick(); game.tool = tool; hud.say(hud.tools.find((t) => t.id === tool)!.hint, 4); };
const send = () => { if (game.phase === "build") { game.send(); swell = 0; sound.call(); hud.say("", 0); } };
const hud = createHud({
  tool: pick, send, hurry: () => { game.hurry = true; }, again: () => { game.again(); view.back(); }, onward: () => { game.onward(); view.back(); }, undo: () => hand.undo(),
  fresh: () => { hand.drop(); view.back(); game.fresh(); hud.say("An untouched beach. Undo brings the old one back.", 6); },
  next: () => { const n = BEACHES.indexOf(game.beach); void go(BEACHES.slice(n + 1).concat(BEACHES).find((b) => (game.held[b.id] ?? 0) < 5) ?? BEACHES[(n + 1) % BEACHES.length]); },
  free: (on) => { hand.drop(); view.back(); game.freely(on); before = game.phase; tideBefore = game.tide; flag.root.visible = !on; hud.say(on ? "Free build. Your game waits as you left it." : "Back to your game.", 5); },
  mute: () => { sound.mute(!sound.muted); save("muted", sound.muted); return sound.muted; },
  choose: (n) => game.choose(n), go: (b) => void go(b), look: () => view.reset(), busy: () => moving, opened: () => hand.drop(), side: (x, z) => view.side(x, z),
});

let moving = false, before = "build", tideBefore = 0, ranOut = false, firm = true, swell = 0, thrown = 0, stuck = 0, pailWas = 0;
/** The picture before its edges are smoothed. */
const canvasFirst = new RenderTarget(1, 1, { type: HalfFloatType }), plain = q.get("aa") === "0";
let ratio = Number(q.get("dpr") ?? Math.min(devicePixelRatio, 1.5));
function resize() {
  renderer.setPixelRatio(ratio); renderer.setSize(innerWidth, innerHeight); canvasFirst.setSize(canvas.width, canvas.height);
  view.camera.aspect = innerWidth / innerHeight; view.camera.updateProjectionMatrix(); view.fit();
}
addEventListener("resize", resize); resize();

const refuse = (text: string) => { hud.say(text, 5, true); hud.nudge(); };
const hand = createHand(canvas, view, probe, game, {
  away: () => moving || hud.blocked,
  down(did, barred) {
    if (game.phase === "fell" || game.phase === "won") return;
    if (barred) return refuse(barred === "rock" ? "That is solid rock. Work the sand beside it." : game.tool === "tower" ? "Too close to the flag. A tower needs a little more room." : "The flag's stones stay clear. Build around them.");
    if (game.tool === "tower") { if (did) { sound.thump(); const h = probe.now!.hit!; crumbs.throw(h.x, h.y, h.z, SIZES.tower, 18, 1.6); } else refuse(game.scoops + game.pail < game.towerCost ? "Not enough sand left for a tower before this tide." : "A tower takes about four scoops. Dig a little more first."); }
    else if (!did && game.tool === "pile") refuse(game.scoops > 0.05 ? "The pail is empty. Dig to fill it." : `The pail is empty, and there is no digging left ${game.phase === "tide" ? "in" : "before"} this tide.`);
    else if (!did && game.tool === "dig") refuse(game.phase === "tide" ? "No digging left in this tide." : `No digging left before this tide. ${game.pail > 0.05 ? "Pile, pat or send the tide." : "Pat what you have, or send the tide."}`);
  },
  work(did) {
    if (!did || game.tool === "tower") return;
    sound.work(game.tool); const at = hand.spot, y = probe.now?.around; if (at && y !== undefined && game.tool !== "smooth" && ++thrown % 3 === 0) crumbs.throw(at.x, y, at.z, SIZES[game.tool] * 0.7, 2);
  },
  key(e) {
    if (moving) return;
    const n = ["Digit1", "Digit2", "Digit3", "Digit4"].indexOf(e.code); if (n >= 0) pick(hud.tools[n].id);
    if (e.code === "KeyN") hud.act.mute(); if (e.code === "KeyB") hud.act.beaches(); if (e.code === "KeyH") hud.act.help(); if (e.code === "KeyR") view.reset();
  },
});
if (load("muted", false)) hud.act.mute();

/** Behind a soft curtain, because making a beach takes a moment. */
const curtain = (on: boolean) => { document.body.classList.toggle("moving", on); return new Promise((r) => setTimeout(r, on ? 260 : 0)); };
async function go(b: Beach) {
  if (moving) return; moving = true; hand.drop();
  try {
    if (document.body.classList.contains("ready")) await curtain(true);
    if (game.free) game.freely(false); if (game.phase === "won") game.onward(); else if (game.phase !== "build") game.again();
    await game.store();
    dress(b.look); showSolids(b); props.show(b); flag.place(b.flag.x, b.flag.z); view.over((x, z) => x < 0 || z < 0 || x > grid.WIDTH || z > grid.DEPTH ? -9 : Math.max(standing(b, x, z), rockTop(b, x, z))); flag.root.visible = true; probe.watch(b.flag.x, b.flag.z); view.home(b.view);
    const back = await game.enter(b, !q.has("new")); await probe.read(); before = "build"; tideBefore = game.tide;
    save("beach", b.id); hud.listBeaches(game); ranOut = false;
    hud.say(back ? `Welcome back to ${b.name}. Tide ${game.tide + 1} is next.` : Object.values(game.held).some(Boolean) ? b.line : `${b === BEACHES[0] ? "" : `${b.line} `}Keep the flag standing. You have ${SCOOPS} scoops: dig sand low on the beach, pile it into a wall, pat it hard, then send the tide.`, back ? 6 : 14);
  } finally { hand.drop(); moving = false; void curtain(false); }
}

function step() {
  hand.work(); game.step(); swell = (swell + grid.FRAME / grid.sea.period.value) % 1;
  if (game.phase !== before) {
    if (game.phase === "fell") { sound.fell(); view.drift({ x: game.beach.flag.x + 0.8, z: game.beach.flag.z, far: Math.min(view.want.far, 22) }); }
    if (game.phase === "won") { flag.cheer(); sound.held(true); hud.cheer("All five tides held"); view.drift({ x: game.beach.flag.x + 0.6, z: game.beach.flag.z, far: 15, tilt: 0.55 }); }
    else if (before === "tide" && game.phase === "build" && game.tide > tideBefore) { flag.cheer(); sound.held(); hud.cheer(`Tide ${game.tide} held`, `${SCOOPS} new scoops to dig${game.pail > 0.5 ? ", and your pail is kept" : ""}`); }
    before = game.phase;
  }
  tideBefore = game.tide;
  // a dull knock when patting is done here
  const pack = probe.now?.pack ?? 0; if (game.tool !== "smooth" || !hand.spot) firm = pack > 0.7; else if (!firm && pack > 0.79) { firm = true; sound.firm(); } else if (pack < 0.6) firm = false;
  // sand poured beside the flag stops where it would slide onto the stones, and the player should know why
  const at = hand.spot, poured = !game.free && at && ((game.tool === "pile" && game.pail > 0.05) || (game.tool === "dig" && game.scoops > 0.05)) && Math.hypot(at.x - game.beach.flag.x, at.z - game.beach.flag.z) < 1.7;
  stuck = poured && Math.abs(game.pail - pailWas) < 0.02 ? stuck + 1 : 0; if (!stuck) pailWas = game.pail; if (stuck === 50) refuse(game.tool === "pile" ? "Any higher here and it would slide onto the flag's stones. Build further out." : "Any deeper here and the flag's own sand would slide in. Dig further out.");
  const out = !game.free && game.scoops < 0.03; if (out && !ranOut && hand.spot && game.tool === "dig") refuse("That was the last scoop before the next tide."); ranOut = out;
}
// Shadows of rocks, grass and the flag are redrawn every other frame. So is the sand's own shade.
let drawn = 0, tight = 0, finger = false;
addEventListener("pointerdown", (e) => { finger = e.pointerType === "touch"; }, true);
// sound may only begin with a real click, tap or key
for (const kind of ["pointerdown", "pointerup", "keydown"]) addEventListener(kind, (e) => { if (kind !== "pointerdown" || (e as PointerEvent).pointerType === "mouse") sound.start(); }, true);
// smooths the stair steps on edges after the picture is made, which costs far less than drawing every edge several times
const soften = new RenderPipeline(renderer); soften.outputColorTransform = false; soften.outputNode = fxaa(renderOutput(texture(canvasFirst.texture)));
sun.shadow.autoUpdate = false;
const draw = () => {
  const even = drawn++ % 2 === 0; sun.shadow.needsUpdate = even;
  renderer.compute(even ? surfacePasses : surfacePasses.slice(0, 2));
  if (plain) return renderer.render(scene, view.camera);
  renderer.setRenderTarget(canvasFirst); renderer.render(scene, view.camera); renderer.setRenderTarget(null); soften.render();
};
function show(dt: number) {
  const r = probe.now, hit = hand.hovers ? hand.spot ?? r?.hit : null, near = (k: number) => Math.min(1, dt * k);
  ring.show.value = hit ? 0.9 : 0; if (hit) ring.at.value.set(hit.x, hit.z, SIZES[game.tool] * 0.8 * (1 - tight * 0.14));
  // it draws in as the hand goes down, at once, before the sand answers
  tight += ((hand.down ? 1 : 0) - tight) * near(22); ring.wide.value = finger && hand.touching ? (36 * 0.54 * view.want.far) / innerHeight : 0;
  // how firm the sand under a patting hand is: from loose to as hard as patting makes it
  ring.fill.value += ((hit && r && game.tool === "smooth" ? Math.min(1, Math.max(0, (r.pack - 0.2) / 0.6)) : 0) - ring.fill.value) * near(14);
  canvas.classList.toggle("off", !r?.hit && !hand.spot);
  const tide = tideAt(game.beach, game.tide), on = game.phase === "build";
  mark.level.value += (tide.level - mark.level.value) * near(1.6); mark.reach.value += (reachOf(tide) - mark.reach.value) * near(1.6); mark.show.value += ((on ? 1 : 0) - mark.show.value) * near(3);
  crumbs.update(dt); if (r) flag.update(r.ground + (game.phase === "fell" ? Math.max(0, r.depth - 0.02) : 0), game.lean, r.push, dt);
  sound.sea(Math.min(1, grid.sea.amp.value * 1.9 + Math.max(...grid.sea.big.map((b) => (Math.abs(game.t - b.value.x) < 3 ? b.value.y : 0))) * 0.3), swell);
  sound.birds(game.phase !== "tide" && !document.hidden);
  hud.update(game);
}

// Draw fewer pixels if most frames come late, for a while. A few slow ones, such as when a shader is first built, do not count. Only ever steps down, so it settles.
const recent: number[] = [];
let lateFor = 0;
function keepPace(ms: number) {
  if (q.has("dpr") || frames < 180 || ms > 200) return;
  recent.push(ms); if (recent.length < 90) return;
  const middle = recent.sort((a, b) => a - b)[45]; recent.length = 0;
  lateFor = middle > 19 ? lateFor + 1 : 0;
  if (lateFor > 1 && ratio > 1) { lateFor = 0; ratio = Math.max(1, ratio * 0.87); resize(); }
}

let last = performance.now(), owed = 0, frames = 0;
const loop = (now: number) => {
  keepPace(now - last); frames++;
  const dt = Math.min(0.1, (now - last) / 1000); last = now; owed = Math.min(owed + dt, grid.FRAME * 3);
  hand.camera(dt);
  // a tide waits while a dialog covers it
  while (owed >= grid.FRAME * 0.98) { if (!moving && !(hud.blocked && game.phase === "tide")) for (let n = game.hurry ? 3 : 1; n > 0; n--) step(); owed -= grid.FRAME; }
  probe.refresh(); show(dt); draw();
  Object.assign(window, { __ready: true });
};
document.addEventListener("visibilitychange", () => { sound.rest(document.hidden); if (document.hidden) { hand.drop(); void game.store(); } });

await go(beachCalled(q.get("beach")) ?? beachCalled(load<string | null>("beach", null)) ?? BEACHES[0]);
// a lost graphics device takes the beach with it, but the last save is still there
const lost = renderer.onDeviceLost.bind(renderer);
renderer.onDeviceLost = (info) => { lost(info); renderer.setAnimationLoop(null); sound.rest(true); hud.halt(); };
view.update(0); renderer.setAnimationLoop(loop); document.body.classList.add("ready"); setTimeout(() => sound.build(), 1200);

// For the scripts in tools/, which play faster than the clock.
if (import.meta.env.DEV) Object.assign(window, { game: { renderer, sim, scene, view, draw, show, grid, state, brush, probe, game, feel, hand, go, step, passes: { ...waterPasses, settle: sandSteps[0], slide: sandSteps[1], level: surfacePasses[0], paint: surfacePasses[1], shade: surfacePasses[2] }, flag, hud, beaches: BEACHES, get FLAG() { return game.beach.flag; }, stop: () => renderer.setAnimationLoop(null) } });
