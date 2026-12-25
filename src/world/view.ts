import { PerspectiveCamera, Vector3 } from "three/webgpu";
import { DEPTH, WIDTH } from "../sim/grid";

const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));

/** A camera that circles the beach. Everything eases toward where it was asked to go. */
export function createView() {
  const camera = new PerspectiveCamera(30, 1, 1, 200);
  const want = { turn: -0.3, tilt: 0.88, far: 37.5, x: 12.4, z: 8.9 }, now = { ...want }, eye = new Vector3();
  let ease = 9, home = { ...want }, left: typeof want | null = null, stood = 1;
  /** A tall window needs to stand further back to see the same width. */
  const room = () => Math.min(1.9, Math.max(1, 1.25 / camera.aspect));
  /** On a phone held upright the beach is seen along its length, with the sea at the top, so it fills the screen. */
  const tall = () => camera.aspect < 0.75, start = () => tall() ? { ...home, turn: -1.2, tilt: 0.95, far: 27, x: 12.4, z: 8 } : home;
  let upright = false, floor = (_x: number, _z: number) => -9;
  return {
    camera, want,
    /** Height of what stands on the beach at a spot, so the eye never goes inside a cliff. */
    over(height: typeof floor) { floor = height; },
    /** What a direction on the beach is called from where the player looks. */
    side(x: number, z: number) { const s = Math.sin(now.turn), c = Math.cos(now.turn), near = x * s + z * c, right = x * c - z * s; return Math.abs(near) > Math.abs(right) ? (near > 0 ? "the near side" : "the far side") : right > 0 ? "the right" : "the left"; },
    /** Where a beach is first seen from. */
    home(from: typeof want, soon = true) { home = { ...from }; left = null; stood = room(); upright = tall(); const at = start(); Object.assign(want, at, { far: at.far * stood }); if (soon) Object.assign(now, want); },
    reset() { ease = 9; left = null; const at = start(); Object.assign(want, at, { far: at.far * room() }); now.turn -= Math.round((now.turn - want.turn) / (Math.PI * 2)) * Math.PI * 2; },
    /** A slow move toward something worth seeing, until the player takes over. */
    drift(to: Partial<typeof want>) { if (matchMedia("(prefers-reduced-motion: reduce)").matches) return; left ??= { ...want }; Object.assign(want, to); ease = 1.1; },
    /** Back to where the player stood before a drift, unless they have moved since. */
    back() { if (left) { Object.assign(want, left); left = null; ease = 4; } },
    /** The window changed shape. */
    fit() { if (tall() !== upright) { upright = !upright; stood = room(); const at = start(); Object.assign(want, at, { far: at.far * stood }); Object.assign(now, want); left = null; return; } const r = room(); want.far *= r / stood; now.far *= r / stood; stood = r; },
    turn(dx: number, dy: number) { if (dx || dy) { ease = 9; left = null; } want.turn -= dx; want.tilt = clamp(want.tilt + dy, 0.22, 1.45); },
    zoom(by: number) { ease = 9; want.far = clamp(want.far * by, 7, 46 * room()); },
    move(right: number, away: number) {
      if (right || away) { ease = 9; left = null; }
      const s = Math.sin(now.turn), c = Math.cos(now.turn);
      want.x = clamp(want.x + right * c - away * s, 0, WIDTH); want.z = clamp(want.z - right * s - away * c, 0, DEPTH);
    },
    snap() { Object.assign(now, want); },
    update(dt: number) {
      const k = 1 - Math.exp(-dt * ease);
      for (const key of ["turn", "tilt", "far", "x", "z"] as const) now[key] += (want[key] - now[key]) * k;
      eye.set(Math.sin(now.turn) * Math.cos(now.tilt), Math.sin(now.tilt), Math.cos(now.turn) * Math.cos(now.tilt)).multiplyScalar(now.far);
      const x = now.x + eye.x, z = now.z + eye.z; camera.position.set(x, Math.max(0.4 + eye.y, floor(x, z) + 0.35), z);
      camera.lookAt(now.x, 0.4, now.z);
    },
  };
}
export type View = ReturnType<typeof createView>;
