import { SRGBColorSpace, Vector2, Vector3, Vector4, type Color, type IUniform } from 'three';
import type { Vec3 } from './model.ts';

/**
 * The light in the bay: soft boxes around the car, walls and a floor, computed
 * for every pixel instead of taken from an environment picture. The boxes stand
 * close to the car, so their reflections bend and travel over the panels like
 * in a photo studio, and stay sharp in any size.
 */

/** A rectangle that shines, like a soft box. */
interface Box {
  at: Vec3;
  along: Vec3;
  across: Vec3;
  /** Half its length and half its width, in metres. */
  half: [length: number, width: number];
  /** Over how many metres it fades at its ends and at its sides. Hard edges look like a window. */
  soft: [length: number, width: number];
  power: number;
}

interface Mood {
  boxes: Box[];
  /** What the car mirrors of the room, from its feet outwards and up: the floor beside it, the foot of the walls, eye level and the roof. */
  room: [near: number, foot: number, middle: number, high: number];
  /** How high the foot of the walls reaches, as the sine of its angle. A low one draws a crisp line along the doors. */
  foot: number;
  /** Light that comes from everywhere. */
  haze: number;
  /** The floor in the picture, beside the car and far from it. */
  floor: [near: number, far: number];
}

const X: Vec3 = [1, 0, 0];
const Y: Vec3 = [0, 1, 0];
const Z: Vec3 = [0, 0, 1];

/** Over the car, a tube along each side, cards beside, in front and behind. Both moods have the same boxes in the same order. */
export const NIGHT: Mood = {
  boxes: [
    { at: [0.2, 3.4, 0], along: X, across: Z, half: [2.2, 0.5], soft: [1.1, 0.4], power: 4.4 },
    { at: [0, 2.7, 2.5], along: X, across: Z, half: [4, 0.09], soft: [1.4, 0.02], power: 16 },
    { at: [0, 2.7, -2.5], along: X, across: Z, half: [4, 0.09], soft: [1.4, 0.02], power: 16 },
    { at: [0, 1.5, 6], along: X, across: Y, half: [4.5, 0.5], soft: [2, 0.6], power: 0.5 },
    { at: [0, 1.5, -6], along: X, across: Y, half: [4.5, 0.5], soft: [2, 0.6], power: 0.5 },
    { at: [6.5, 1.4, 0], along: Z, across: Y, half: [3.4, 0.5], soft: [1.8, 0.6], power: 0.6 },
    { at: [-6.5, 1.4, 0], along: Z, across: Y, half: [3.4, 0.5], soft: [1.8, 0.6], power: 0.5 },
  ],
  room: [0.03, 0.34, 0.06, 0.006],
  foot: 0.35,
  haze: 0.08,
  floor: [0.11, 0.035],
};

export const DAY: Mood = {
  boxes: [
    { at: [0.2, 3.8, 0], along: X, across: Z, half: [2.8, 0.9], soft: [1.4, 0.7], power: 4.6 },
    { at: [0, 3.1, 3], along: X, across: Z, half: [4.6, 0.3], soft: [1.6, 0.06], power: 7 },
    { at: [0, 3.1, -3], along: X, across: Z, half: [4.6, 0.3], soft: [1.6, 0.06], power: 7 },
    { at: [0, 2.1, 7], along: X, across: Y, half: [6, 0.7], soft: [2, 0.7], power: 1.5 },
    { at: [0, 2.1, -7], along: X, across: Y, half: [6, 0.7], soft: [2, 0.7], power: 1.5 },
    { at: [8, 2, 0], along: Z, across: Y, half: [5, 0.7], soft: [2, 0.7], power: 1.6 },
    { at: [-8, 2, 0], along: Z, across: Y, half: [5, 0.7], soft: [2, 0.7], power: 1.3 },
  ],
  room: [0.55, 0.1, 0.42, 0.2],
  foot: 0.35,
  haze: 0.36,
  floor: [0.62, 0.45],
};

const BOXES = NIGHT.boxes.length;

export interface Light {
  uniforms: Record<string, IUniform>;
  /** 0 is night, 1 is day, and everything between while one turns into the other. */
  set(day: number, bay: Color): void;
}

export function makeLight(): Light {
  const boxAt = NIGHT.boxes.map(() => new Vector4());
  const boxAlong = NIGHT.boxes.map(() => new Vector4());
  const boxAcross = NIGHT.boxes.map(() => new Vector4());
  const boxSoft = NIGHT.boxes.map(() => new Vector2());
  const uniforms = {
    boxAt: { value: boxAt },
    boxAlong: { value: boxAlong },
    boxAcross: { value: boxAcross },
    boxSoft: { value: boxSoft },
    room: { value: new Vector4() },
    foot: { value: 0 },
    haze: { value: 0 },
    ground: { value: new Vector2() },
    day: { value: 0 },
    /** As it is on the screen, and as light. */
    bay: { value: new Vector3() },
    tone: { value: new Vector3() },
    eye: { value: new Vector3() },
    flip: { value: 1 },
  };
  const mix = (a: number, b: number, t: number) => a + (b - a) * t;
  return {
    uniforms,
    set(day, bay) {
      NIGHT.boxes.forEach((night, i) => {
        const other = DAY.boxes[i]!;
        const [x, y, z] = night.at.map((value, axis) => mix(value, other.at[axis]!, day)) as Vec3;
        boxAt[i]!.set(x, y, z, mix(night.power, other.power, day));
        boxAlong[i]!.set(...night.along, mix(night.half[0], other.half[0], day));
        boxAcross[i]!.set(...night.across, mix(night.half[1], other.half[1], day));
        boxSoft[i]!.set(mix(night.soft[0], other.soft[0], day), mix(night.soft[1], other.soft[1], day));
      });
      uniforms.room.value.fromArray(NIGHT.room.map((value, i) => mix(value, DAY.room[i]!, day)));
      uniforms.foot.value = mix(NIGHT.foot, DAY.foot, day);
      uniforms.haze.value = mix(NIGHT.haze, DAY.haze, day);
      uniforms.ground.value.set(mix(NIGHT.floor[0], DAY.floor[0], day), mix(NIGHT.floor[1], DAY.floor[1], day));
      uniforms.day.value = day;
      const { r, g, b } = bay.getRGB({ r: 0, g: 0, b: 0 }, SRGBColorSpace);
      uniforms.bay.value.set(r, g, b);
      const gray = bay.r * 0.2126 + bay.g * 0.7152 + bay.b * 0.0722;
      // Only a hint of it, or bright concrete would be blue.
      uniforms.tone.value.set(bay.r / gray, bay.g / gray, bay.b / gray).lerp(new Vector3(1, 1, 1), 0.65);
    },
  };
}

/** What the shaders of the car and of the floor share. */
export const LIGHT = /* glsl */ `
#define BOXES ${BOXES}
uniform vec4 boxAt[BOXES];
uniform vec4 boxAlong[BOXES];
uniform vec4 boxAcross[BOXES];
uniform vec2 boxSoft[BOXES];
uniform vec4 room;
uniform float foot;
uniform float haze;
uniform vec2 ground;
uniform float day;
uniform vec3 bay;
uniform vec3 tone;
uniform vec3 eye;

// How much of a strip a blurred ray sees. The blur has long tails, like a real highlight.
float cover(float at, float reach, float blur) {
  vec2 edge = vec2(reach - at, reach + at);
  edge *= inversesqrt(edge * edge + blur * blur);
  return 0.5 * (edge.x + edge.y);
}

// Light on the floor, before the shadow of the car.
float pool(vec2 p) {
  return mix(ground.y, ground.x, exp(-dot(p * p, vec2(0.07, 0.12))));
}

float boxes(vec3 p, vec3 d, float spread) {
  float sum = 0.0;
  for (int i = 0; i < BOXES; i++) {
    vec3 u = boxAlong[i].xyz;
    vec3 v = boxAcross[i].xyz;
    vec3 n = cross(u, v);
    vec3 to = boxAt[i].xyz - p;
    float slope = dot(d, n);
    float t = dot(to, n) / slope;
    if (t <= 0.0) continue;
    vec3 q = d * t - to;
    vec2 blur = boxSoft[i] + 0.012 + spread * t;
    vec2 at = vec2(dot(q, u), dot(q, v));
    sum += boxAt[i].w * smoothstep(0.0, 0.06, abs(slope)) * cover(at.x, boxAlong[i].w, blur.x) * cover(at.y, boxAcross[i].w, blur.y);
  }
  return sum;
}

float wallsAt(float up, float blur) {
  return mix(mix(room.y, room.z, smoothstep(-blur, foot + blur, up)), room.w, smoothstep(foot, 1.0, up));
}

// Light that falls on a surface from all sides.
float falling(vec3 p, vec3 n) {
  float sum = haze * (0.62 + 0.38 * n.y) + pool(p.xz) * 0.55 * (0.5 - 0.5 * n.y);
  for (int i = 0; i < BOXES; i++) {
    vec3 u = boxAlong[i].xyz;
    vec3 v = boxAcross[i].xyz;
    vec3 to = boxAt[i].xyz - p;
    // The nearest piece of a long box counts, not its middle.
    to += u * clamp(-dot(to, u), -boxAlong[i].w * 0.6, boxAlong[i].w * 0.6);
    float area = 4.0 * min(boxAlong[i].w, 1.6) * boxAcross[i].w;
    float far = dot(to, to);
    vec3 l = to * inversesqrt(far);
    float faces = max(0.0, (dot(n, l) + 0.22) / 1.22);
    sum += boxAt[i].w * area * faces * abs(dot(l, cross(u, v))) / (3.14159 * far + area);
  }
  return sum;
}
`;

/** From light to what the screen shows. Only for fragment shaders. */
export const SCREEN = /* glsl */ `
// A film's curve, with deep blacks and highlights that roll off.
vec3 develop(vec3 c) {
  c *= 0.72;
  c = (c * (2.51 * c + 0.03)) / (c * (2.43 * c + 0.59) + 0.14);
  c = clamp(c, 0.0, 1.0);
  return mix(1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055, c * 12.92, vec3(lessThanEqual(c, vec3(0.0031308))));
}

float dots() {
  return fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
}

// Less than one step of the screen's 256, so a plain color stays exactly what it is and gradients show no bands.
vec3 grain(vec3 c) {
  return c + (dots() - 0.5) * 0.98 / 255.0;
}

// How much of a pixel a car takes while it comes or goes. A pixel has only a few steps for that. The dots even them out, and as they are elsewhere in every picture, nobody sees them.
float taken(float shown) {
  return shown < 1.0 ? clamp(shown + (fract(dots() + 61.8 * shown) - 0.5) * 0.25, 0.0, 1.0) : 1.0;
}
`;
