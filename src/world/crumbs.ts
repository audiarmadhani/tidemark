import { DynamicDrawUsage, InstancedMesh, Matrix4, Quaternion, Vector3 } from "three/webgpu";
import { mix } from "three/tsl";
import type { N } from "../sim/grid";
import { paint } from "./light";
import { matt } from "./props";
import { pebbleShape } from "./shapes";

const MOST = 48;
/** Loose grains thrown up by the hand. They hop, land and are gone. */
export function createCrumbs() {
  const mesh = new InstancedMesh(pebbleShape(), matt((mix as (...of: N[]) => N)(paint.dry, paint.wet, 0.35), { flat: true }), MOST), bits = Array.from({ length: MOST }, () => ({ at: new Vector3(), go: new Vector3(), floor: 0, size: 0 }));
  const m = new Matrix4(), q = new Quaternion(), s = new Vector3(), axis = new Vector3(1, 0.3, 0.2).normalize(); let next = 0, live = 0;
  mesh.instanceMatrix.setUsage(DynamicDrawUsage); mesh.frustumCulled = false; mesh.visible = false; mesh.count = MOST;
  return {
    mesh,
    /** Throws `count` grains up from a ring of radius `r`. */
    throw(x: number, y: number, z: number, r: number, count: number, up = 1.3) {
      for (let n = 0; n < count; n++) {
        const b = bits[next = (next + 1) % MOST], a = Math.random() * 6.28, out = r * (0.6 + Math.random() * 0.45);
        b.at.set(x + Math.cos(a) * out, y + 0.03, z + Math.sin(a) * out); b.go.set(Math.cos(a) * (0.3 + Math.random() * 0.5), up * (0.6 + Math.random() * 0.7), Math.sin(a) * (0.3 + Math.random() * 0.5)); b.floor = y - 0.12; b.size = 0.018 + Math.random() * 0.022;
      }
      live = 1;
    },
    update(dt: number) {
      if (!live) return; live = 0;
      bits.forEach((b, n) => {
        if (b.size) { b.go.y -= 7 * dt; b.at.addScaledVector(b.go, dt); if (b.at.y < b.floor) b.size = 0; else live++; }
        mesh.setMatrixAt(n, m.compose(b.at, q.setFromAxisAngle(axis, b.at.y * 9 + n), s.setScalar(b.size)));
      });
      mesh.visible = live > 0; mesh.instanceMatrix.needsUpdate = true;
    },
  };
}
