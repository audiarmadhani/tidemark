import { CylinderGeometry, Group, Mesh, PlaneGeometry, Quaternion, SphereGeometry, Vector3 } from "three/webgpu";
import { Fn, positionLocal, sin, time, uniform, uv, vec3 } from "three/tsl";
import { Color } from "three/webgpu";
import type { N } from "../sim/grid";
import { matt } from "./props";

const paint = (hex: number) => uniform(new Color(hex)) as N;

/** The flag to protect. Leans away from the water that is winning, then falls. */
export function createFlag() {
  const stir = uniform(0), root = new Group(), wood = matt(paint(0x8f6f4f)), red = matt(paint(0xc65a47), { both: true, flat: true });
  const pole = new Mesh(new CylinderGeometry(0.032, 0.042, 2.1, 10), wood); pole.position.y = 0.75;
  const knob = new Mesh(new SphereGeometry(0.062, 14, 10), matt(paint(0xf0dfc0))); knob.position.y = 1.83;
  const cloth = new PlaneGeometry(0.95, 0.56, 18, 6).translate(0.475, 0, 0), p = cloth.getAttribute("position");
  for (let n = 0; n < p.count; n++) p.setY(n, p.getY(n) * (1 - (p.getX(n) / 0.95) * 0.8)); // a pennant
  red.positionNode = Fn(() => { const k = uv().x, w = sin(k.mul(7).sub(time.mul(5.2))).mul(0.085).add(sin(k.mul(12).sub(time.mul(8.3))).mul(0.03)).add(sin(k.mul(9).sub(time.mul(15))).mul(0.11).mul(stir)).mul(k); return positionLocal.add(vec3(0, k.mul(k).mul(-0.05), w)); })();
  const pennant = new Mesh(cloth, red); pennant.position.set(0.03, 1.5, 0);
  for (const m of [pole, knob, pennant]) { m.castShadow = true; m.frustumCulled = false; root.add(m); }
  const up = new Vector3(0, 1, 0), twist = new Quaternion(), axis = new Vector3(), away = { x: -1, z: 0 };
  let shown = 0, y = 0.5;
  return {
    root,
    /** A tide was held: it flies hard for a moment. */
    cheer() { stir.value = 1; },
    place(x: number, z: number) { root.position.x = x; root.position.z = z; },
    /** `lean` is the angle it should have, in radians. */
    update(ground: number, lean: number, push: { x: number; z: number }, dt: number) {
      stir.value = Math.max(0, stir.value - dt / 2.6);
      const s = Math.hypot(push.x, push.z); if (s > 0.15) { away.x += (push.x / s - away.x) * Math.min(1, dt * 2); away.z += (push.z / s - away.z) * Math.min(1, dt * 2); }
      shown += (lean - shown) * (1 - Math.exp(-dt * (lean > 1 ? 4 : 6))); y += (ground - y) * (1 - Math.exp(-dt * 12));
      root.position.y = y;
      const l = Math.hypot(away.x, away.z) || 1;
      root.quaternion.setFromAxisAngle(axis.set(away.z / l, 0, -away.x / l), shown);
      // as it goes down it rolls, so the cloth ends up lying on the sand and not edge-on in it
      let roll = Math.PI / 2 - Math.atan2(away.z, away.x); roll -= Math.PI * Math.round(roll / Math.PI);
      root.quaternion.multiply(twist.setFromAxisAngle(up, roll * Math.min(1, Math.max(0, (shown - 0.7) / 0.6))));
    },
  };
}
