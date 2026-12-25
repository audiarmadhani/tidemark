import { Raycaster, Vector2 } from "three/webgpu";
import type { Game } from "./game/game";
import { DEPTH, WIDTH } from "./sim/grid";
import type { Probe } from "./sim/probe";
import type { View } from "./world/view";

/** What the hand tells the rest of the game: it touched down on sand, or it did a frame of work. */
export interface Tells { down(did: boolean, barred: "rock" | "stones" | null): void; work(did: boolean): void; key(e: KeyboardEvent): void; /** The beach is out of reach: a dialog is open or another beach is on its way. */ away(): boolean }

/** Pointer, touch and camera keys. One finger or the left button works the sand; everything else moves the camera. */
export function createHand(canvas: HTMLCanvasElement, view: View, probe: Probe, game: Game, tell: Tells) {
  const ray = new Raycaster(), at = new Vector2(9, 9), keys = new Set<string>(), fingers = new Map<number, { x: number; y: number }>();
  let doing: "none" | "wait" | "work" | "turn" | "pinch" | "lost" = "none", waitFor = 0, touch = false, quick = false, spot: { x: number; z: number } | null = null, around = 0, worked = 0, began = false, over = false;
  // the number of the first reading taken with the pointer and the camera where they are now
  let fresh = 0, was = "", placed = false, lift = 0;
  const aim = (e: PointerEvent) => { const x = (e.clientX / innerWidth) * 2 - 1, y = 1 - (e.clientY / innerHeight) * 2; if (x !== at.x || y !== at.y) { fresh = probe.next; placed = false; } at.set(x, y); over = true; };
  const inside = (x: number, z: number) => ({ x: Math.min(WIDTH, Math.max(0, x)), z: Math.min(DEPTH, Math.max(0, z)) });
  /** The hand comes down here, this far above or below the untouched beach. */
  const land = (hit: { x: number; y: number; z: number }) => { lift = hit.y - game.beach.ground(hit.x, hit.z); spot = { x: hit.x, z: hit.z }; };
  /** Where the pointer's line first meets the untouched beach, raised or lowered by `lift`. Null above the horizon. */
  const follow = () => {
    const o = ray.ray.origin, d = ray.ray.direction; if (d.y > -0.03) return null;
    const above = (t: number) => { const p = inside(o.x + d.x * t, o.z + d.z * t); return o.y + d.y * t - lift - game.beach.ground(p.x, p.z); };
    let a = Math.max(0, (lift + 3.4 - o.y) / d.y), b = a; const end = (lift - 2.6 - o.y) / d.y, step = (end - a) / 90;
    while (b < end && above(b) > 0) { a = b; b += step; }
    for (let n = 0; n < 12; n++) { const m = (a + b) / 2; if (above(m) > 0) a = m; else b = m; }
    return inside(o.x + d.x * b, o.z + d.z * b);
  };
  const turning = (on: boolean) => canvas.classList.toggle("turning", on);
  const drop = () => { if (doing === "work") game.release(); doing = "none"; spot = null; turning(false); };
  const pair = () => { const [a, b] = [...fingers.values()]; return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, far: Math.hypot(a.x - b.x, a.y - b.y), turn: Math.atan2(b.y - a.y, b.x - a.x) }; };
  let last = { x: 0, y: 0, far: 1, turn: 0 };

  canvas.addEventListener("contextmenu", (e) => e.preventDefault());
  canvas.addEventListener("pointerdown", (e) => {
    canvas.setPointerCapture(e.pointerId); fingers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (fingers.size === 2) {
      // a second finger means the camera. What the first one did in passing is taken back.
      const slip = doing === "work" && began && worked < 14; drop(); if (slip) game.undo(); doing = "pinch"; last = pair(); return;
    }
    if (doing === "wait" && quick) doing = "none"; // a tap still waiting for its reading gives way to the next press
    if (fingers.size > 2 || doing !== "none" || tell.away()) return;
    aim(e);
    if (e.button !== 0 || e.altKey || keys.has("Space")) { doing = "turn"; turning(true); return; }
    // wait for a reading taken where the pointer is now
    doing = "wait"; touch = e.pointerType === "touch"; quick = false; worked = 0; began = false; waitFor = fresh;
  });
  canvas.addEventListener("pointermove", (e) => {
    // the left button came up while another was down, which sends no event of its own
    if (e.pointerType === "mouse" && !(e.buttons & 1) && (doing === "work" || (doing === "wait" && !quick))) drop();
    const f = fingers.get(e.pointerId); if (f) { f.x = e.clientX; f.y = e.clientY; }
    if (doing === "pinch") {
      if (fingers.size < 2) return;
      const now = pair(), far = view.want.far * 0.00115; view.move((last.x - now.x) * far, (now.y - last.y) * far * 1.25); view.zoom(last.far / Math.max(20, now.far));
      let d = now.turn - last.turn; d -= Math.round(d / (Math.PI * 2)) * Math.PI * 2; view.turn(d, 0); last = now; return;
    }
    if (!fingers.size || fingers.keys().next().value === e.pointerId) aim(e);
    if (doing === "turn") view.turn(e.movementX * 0.006, e.movementY * 0.005);
  });
  const up = (e: PointerEvent) => {
    fingers.delete(e.pointerId);
    if (doing === "wait") { quick = true; return; }
    if (doing === "pinch") { doing = fingers.size ? "lost" : "none"; return; }
    if (!fingers.size) drop();
    if (e.pointerType === "touch") over = false;
  };
  canvas.addEventListener("pointerup", up); canvas.addEventListener("pointercancel", up);
  canvas.addEventListener("pointerleave", () => { if (!fingers.size) over = false; });
  canvas.addEventListener("wheel", (e) => { e.preventDefault(); view.zoom(Math.exp(e.deltaY * (e.ctrlKey ? 0.01 : 0.0016))); }, { passive: false });

  const busy = (e: KeyboardEvent) => e.target instanceof HTMLElement && !!e.target.closest("button, dialog");
  addEventListener("keydown", (e) => {
    if (tell.away()) { keys.clear(); if (!e.repeat && (e.code === "KeyB" || e.code === "KeyH")) tell.key(e); return; }
    // by letter and not by place on the keyboard, so undo is where the player's own layout has it
    const z = e.key.toLowerCase() === "z";
    if ((e.metaKey || e.ctrlKey) && z) { e.preventDefault(); if (!e.repeat) undo(); return; }
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    if (/^Arrow|^Space$/.test(e.code) && !busy(e)) e.preventDefault();
    if (!busy(e) || e.code !== "Space") keys.add(e.code);
    if (e.repeat) return;
    if (z) undo(); else tell.key(e);
  });
  addEventListener("keyup", (e) => keys.delete(e.code));
  addEventListener("blur", () => { keys.clear(); fingers.clear(); drop(); });
  /** Undo also takes the sand out of the hand, or a held button would go on digging. */
  const undo = () => { const held = fingers.size > 0 && (doing === "work" || doing === "wait"); drop(); if (held) doing = "lost"; game.undo(); };

  const hand = {
    undo, drop,
    get spot() { return doing === "work" ? spot : null; },
    /** The button or finger is down on the sand. */
    get down() { return doing === "wait" || doing === "work"; },
    get touching() { return fingers.size > 0; },
    /** Pointing at sand and free to work it. */
    get hovers() { return over && !placed && (doing === "none" || doing === "wait" || doing === "work"); },
    camera(dt: number) {
      const key = (...c: string[]) => (c.some((k) => keys.has(k)) ? 1 : 0);
      view.turn((key("KeyQ") - key("KeyE")) * dt * -1.6, 0);
      view.move((key("KeyD", "ArrowRight") - key("KeyA", "ArrowLeft")) * dt * 9, (key("KeyW", "ArrowUp") - key("KeyS", "ArrowDown")) * dt * 9);
      view.update(dt);
      view.camera.updateMatrixWorld(); const now = view.camera.matrixWorld.elements.map((v) => v.toFixed(3)).join(); if (now !== was) { was = now; fresh = probe.next; } ray.setFromCamera(at, view.camera); probe.aim(ray.ray.origin, ray.ray.direction);
    },
    /** Once per step of the world, before it. */
    work() {
      if (doing === "wait") {
        const r = probe.now; if (!r || r.serial < waitFor) return;
        // a tower is not taken back during a tide, so a finger sets it down when it lifts and a second finger can still make it a pinch
        if (touch && !quick && game.tool === "tower" && r.hit) return;
        if (!r.hit) { doing = quick ? "none" : "turn"; turning(!quick); return; }
        doing = "work"; land(r.hit); around = r.around;
        const barred = game.barred(r.hit), did = !barred && game.press(spot!, around); worked = 1; began = did; tell.down(did, barred); if (did) tell.work(true); placed = did && game.tool === "tower";
        if (quick) drop(); else if (barred && game.tool === "tower") { drop(); doing = "lost"; }
        return;
      }
      if (doing !== "work" || !spot) return;
      // while the hand is down it follows the untouched beach, so a growing pile does not pull it toward the camera
      spot = follow() ?? spot;
      worked++;
      // a stroke that starts on rock waits until it comes to sand, and costs no undo
      if (!began) { const hit = probe.now?.hit; if (!hit || game.barred(hit)) return; land(hit); around = probe.now!.around; }
      const did = game.press(spot, around); began ||= did; tell.work(did);
    },
  };
  return hand;
}
