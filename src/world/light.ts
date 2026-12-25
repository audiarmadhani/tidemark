import { Color, DirectionalLight, Vector2, Vector3 } from "three/webgpu";
import { DAY, type Look } from "../beaches/kit";
import { Fn, dot, float, max, mix, shadow, smoothstep, uniform } from "three/tsl";
import type { N } from "../sim/grid";
import { toSun } from "../sim/surface";

const color = (hex: number) => uniform(new Color(hex)) as N;
/** Every beach has its own light and colours; `dress` puts them on. */
export const paint = {
  sun: color(DAY.sun), sky: color(DAY.sky), bounce: color(DAY.bounce), backdrop: color(DAY.backdrop), haze: color(DAY.haze), zenith: color(DAY.zenith),
  dry: color(DAY.dry), wet: color(DAY.wet), deep: color(DAY.deep), stoneDark: color(DAY.stoneDark), stoneLight: color(DAY.stoneLight),
  shallow: color(DAY.shallow), sea: color(DAY.sea), abyss: color(DAY.abyss), foam: color(0xffffff),
};
export const sunStrength = uniform(DAY.strength), skyStrength = uniform(DAY.skylight);
/** Where the slab's shadow falls on the table. */
export const slabShadow = uniform(new Vector2(1.7, -2)) as N;

/** The sun only casts shadows from things. The sand shades itself, in sim/surface. */
export const sun = new DirectionalLight(0xffffff, 1);
sun.target.position.set(12.8, 0, 8);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
Object.assign(sun.shadow.camera, { left: -15, right: 15, top: 12, bottom: -12, near: 5, far: 60 });
sun.shadow.bias = -0.0008; sun.shadow.normalBias = 0.02; sun.shadow.radius = 3;
export const cast = shadow(sun) as N;

/** Light on a matt surface: sun, sky from above and warm light thrown back by the sand. */
export const lit = (albedo: N, normal: N, sunlight: N, openness: N): N => {
  const facing = max(dot(normal, toSun), 0);
  const up = normal.y.mul(0.5).add(0.5);
  return albedo.mul(paint.sun.mul(sunStrength).mul(facing).mul(sunlight).add(mix(paint.bounce.mul(0.55), paint.sky, up).mul(skyStrength).mul(openness)).add(paint.bounce.mul(float(1).sub(openness)).mul(0.1)));
};

/** Sky as the water sees it. */
export const skyAt = Fn(([dir]: [N]) => mix(paint.haze, paint.zenith, smoothstep(0, 0.75, dir.y)).mul(0.9)) as unknown as (dir: N) => N;

export function dress(look: Look) {
  for (const name of Object.keys(paint) as (keyof typeof paint)[]) if (name !== "foam") (paint[name].value as Color).setHex(look[name]);
  sunStrength.value = look.strength; skyStrength.value = look.skylight;
  const to = (toSun.value as Vector3).set(...look.toSun).normalize();
  sun.position.copy(to).multiplyScalar(30).add(sun.target.position);
  (slabShadow.value as Vector2).set(-to.x / to.y, -to.z / to.y).multiplyScalar(2.1);
  document.documentElement.style.setProperty("--table", `#${look.backdrop.toString(16).padStart(6, "0")}`);
}
