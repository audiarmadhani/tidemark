import { CircleGeometry, Mesh, MeshBasicNodeMaterial, Scene } from "three/webgpu";
import { Fn, abs, length, max, mix, positionWorld, smoothstep, texture, vec2 } from "three/tsl";
import { DEPTH, FLOOR, WIDTH, type N } from "../sim/grid";
import { paint, slabShadow } from "./light";
import { createSand, createSides, noise, sheet } from "./sandmesh";
import { createWater } from "./watermesh";

/** The slab of beach on its table. */
export function createStage() {
  const scene = new Scene(), geometry = sheet();
  scene.backgroundNode = paint.backdrop;
  const table = new MeshBasicNodeMaterial();
  table.colorNode = Fn(() => {
    const p = positionWorld as N, c = p.xz.sub(vec2(WIDTH / 2, DEPTH / 2));
    // the slab's shadow, stretched away from the sun, and a dark line where it touches
    const box = (o: N, soft: number): N => smoothstep(soft, 0, length(max(abs(o).sub(vec2(WIDTH / 2, DEPTH / 2)), 0)));
    const shade = box(c.sub(slabShadow), 4.5).mul(0.3).add(box(c, 0.9).mul(0.28));
    const cloth = texture(noise, p.xz.mul(0.02)).r.sub(0.5).mul(0.07).add(1);
    return mix(paint.backdrop.mul(cloth).mul(shade.oneMinus()), paint.backdrop, smoothstep(24, 60, length(c)));
  })();
  const floor = new Mesh(new CircleGeometry(90, 48).rotateX(-Math.PI / 2), table);
  floor.position.set(WIDTH / 2, FLOOR - 0.5, DEPTH / 2);
  const sand = createSand(geometry), water = createWater(geometry), sides = createSides();
  floor.userData.name = "table"; sand.userData.name = "sand"; water.userData.name = "water"; sides[0].userData.name = "side";
  scene.add(floor, sand, ...sides, water);
  return scene;
}
