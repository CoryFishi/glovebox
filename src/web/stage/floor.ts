import { BufferAttribute, BufferGeometry, CustomBlending, DstColorFactor, Mesh, PlaneGeometry, ShaderMaterial, Vector2, Vector3, Vector4, ZeroFactor, type IUniform, type Texture } from 'three';
import { LIGHT, SCREEN } from './light.ts';

/** Polished concrete and the wall behind it. Both end in the plain color of the page. */

const VERTEX = /* glsl */ `
varying vec3 place;
void main() {
  place = position;
  gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0);
}
`;

/** Where the light ends, and what is there instead. Floor, shadow and wall share it, so no edge shows between them. */
const BEYOND = /* glsl */ `
uniform vec2 screen;
uniform vec4 clear;
uniform vec4 glow;
uniform vec3 row;

vec2 here() { return vec2(gl_FragCoord.x, screen.y - gl_FragCoord.y); }

// The floor as if it had only one car: beside each it looks the same.
vec2 beside(vec3 place) {
  float off = place.z - row.x;
  return vec2(place.x, off - clamp(off, -row.y, row.y));
}

// The light goes out before the horizon, and before the words that stand beside and below it.
float lights(vec3 place) {
  float far = length(beside(place) * vec2(0.8, 1.0));
  vec2 open = smoothstep(vec2(0.0), clear.zw, vec2(here().x - clear.x, clear.y - here().y));
  return (1.0 - smoothstep(1.3, 5.8, far)) * open.x * open.y;
}

// A soft light on the wall behind the car, so a dark car stands out at night and a white one by day.
vec3 beyond() {
  vec2 off = (here() - glow.xy) / glow.zw;
  float light = (1.0 - smoothstep(0.0, 1.0, length(off))) * smoothstep(0.0, clear.z, here().x - clear.x);
  return bay + mix(vec3(0.06, 0.062, 0.065), vec3(-0.09), day) * light;
}
`;

const FRAGMENT = /* glsl */ `
uniform sampler2D image;
uniform float mirrors;
varying vec3 place;
${LIGHT}
${SCREEN}
${BEYOND}

float hash(vec2 p) {
  p = fract(p * vec2(123.34, 345.45));
  p += dot(p, p + 34.345);
  return fract(p.x * p.y);
}
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
}
// Stops where it gets finer than a pixel.
float cloud(vec2 p, float pixel) {
  float sum = 0.0, part = 0.5;
  for (int i = 0; i < 5; i++) {
    sum += part * mix(noise(p), 0.5, smoothstep(0.3, 0.9, pixel));
    p = mat2(1.6, 1.2, -1.2, 1.6) * p;
    pixel *= 2.0;
    part *= 0.5;
  }
  return sum;
}

void main() {
  vec2 at = beside(place);
  vec3 p = vec3(at.x, 0.0, at.y);
  vec2 pixel = max(fwidth(place.xz), vec2(0.0001));
  float fine = max(pixel.x, pixel.y);

  vec3 v = normalize(eye - place);
  float nv = max(v.y, 0.02);
  float broad = cloud(place.xz * 0.9, fine * 0.9);
  float close = cloud(place.xz * 11.0 + 7.0, fine * 11.0);
  float wear = 1.0 + 0.5 * (broad - 0.5) + 0.22 * (close - 0.5);
  // A saw cut across the bay, as in every concrete floor.
  float joint = abs(place.x + 3.05);
  joint = min(joint, abs(place.x - 3.05));
  float cut = 1.0 - smoothstep(0.004, 0.009 + pixel.x, joint);
  float c = pool(p.xz) * wear * (1.0 - 0.55 * cut * smoothstep(0.03, 0.0, fine));

  // The painted lines beside the car, a bit worn.
  float side = mod(place.z - row.x + row.y + row.z * 0.5, row.z);
  side = min(side, row.z - side);
  float stripe = (1.0 - smoothstep(0.04, 0.045 + pixel.y, side)) * (1.0 - smoothstep(2.55, 2.56 + pixel.x, abs(place.x)));
  stripe *= smoothstep(0.28, 0.6, broad * 0.6 + close * 0.6) * step(abs(place.z - row.x), row.y + row.z * 0.6);
  c *= 1.0 + stripe * mix(0.7, 0.3, day);

  vec3 d = reflect(-v, vec3(0.0, 1.0, 0.0));
  float rough = 0.2 + 0.12 * broad;
  float gloss = 0.03 + mix(0.22, 0.2, day) * pow(1.0 - nv, 4.0);
  float around = wallsAt(d.y, 0.1) + boxes(p, d, rough * rough * 1.6);
  vec4 car = vec4(0.0);
  if (mirrors > 0.0) {
    vec2 at = gl_FragCoord.xy / screen;
    // Right where something touches the floor its mirror image is sharp.
    float height = 1.0 - textureLod(image, at, 5.0).a;
    float reach = mix(0.003, 0.02, clamp(height * 1.4 - 0.3, 0.0, 1.0));
    float turn = 6.2832 * dots();
    for (int i = 0; i < 12; i++) {
      float r = sqrt((float(i) + 0.5) / 12.0) * reach;
      float a = turn + float(i) * 2.399963;
      car += textureLod(image, at + vec2(cos(a) * r * screen.y / screen.x, sin(a) * r * 2.2), 1.0 + reach * 90.0);
    }
    car *= mirrors / 12.0;
  }
  c = c * (1.0 - 0.3 * car.a) + around * gloss * (1.0 - car.a);
  vec3 seen = develop(vec3(c) * tone + car.rgb * mix(0.12 + 0.62 * pow(1.0 - nv, 3.0), 0.05 + 0.4 * pow(1.0 - nv, 3.0), day));
  gl_FragColor = vec4(grain(mix(beyond(), seen, lights(place))), 1.0);
}
`;

const WALL = /* glsl */ `
${LIGHT}
${SCREEN}
${BEYOND}
void main() { gl_FragColor = vec4(grain(beyond()), 1.0); }
`;

export interface Floor {
  floor: Mesh;
  wall: Mesh;
  uniforms: {
    /** What the floor mirrors, the size of the canvas in its own pixels, and how strongly it mirrors. */
    image: { value: Texture | null };
    screen: { value: Vector2 };
    mirrors: { value: number };
    /** The middle of the row of cars, from there to the last one, and the width of a bay. */
    row: { value: Vector3 };
    /** The left and the lower edge of the floor on the canvas, and over how many pixels its light comes up from there. */
    clear: { value: Vector4 };
    /** The light on the wall behind the car: its middle and its size. */
    glow: { value: Vector4 };
  };
  dispose(): void;
}

export function makeFloor(light: Record<string, IUniform>, bay: number): Floor {
  const uniforms = {
    image: { value: null },
    screen: { value: new Vector2(1, 1) },
    mirrors: { value: 0 },
    row: { value: new Vector3(0, 0, bay) },
    clear: { value: new Vector4(0, 0, 1, 1) },
    glow: { value: new Vector4(0, 0, 1, 1) },
  };
  const all = { ...light, ...uniforms };
  const floor = new Mesh(new PlaneGeometry(60, 80).rotateX(-Math.PI / 2), new ShaderMaterial({ vertexShader: VERTEX, fragmentShader: FRAGMENT, uniforms: all, toneMapped: false, depthWrite: false }));
  // One triangle over everything.
  const sheet = new BufferGeometry().setAttribute('position', new BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
  const wall = new Mesh(
    sheet,
    new ShaderMaterial({ vertexShader: 'void main() { gl_Position = vec4(position.xy, 1.0, 1.0); }', fragmentShader: WALL, uniforms: all, toneMapped: false, depthWrite: false, depthTest: false }),
  );
  floor.renderOrder = -2;
  wall.renderOrder = -3;
  floor.frustumCulled = false;
  wall.frustumCulled = false;
  return {
    floor,
    wall,
    uniforms,
    dispose() {
      for (const { geometry, material } of [floor, wall]) {
        geometry.dispose();
        material.dispose();
      }
    },
  };
}

/** The shadow right under a car. It darkens what is already there. `beyond` are the uniforms of the floor. */
export const makeShadow = (car: Record<string, IUniform>, beyond: Record<string, IUniform>): ShaderMaterial =>
  new ShaderMaterial({
    vertexShader: 'varying vec2 at; varying vec3 place; void main() { at = uv; vec4 world = modelMatrix * vec4(position, 1.0); place = world.xyz; gl_Position = projectionMatrix * viewMatrix * world; }',
    fragmentShader: /* glsl */ `
uniform sampler2D shadow;
uniform float shown;
uniform float veil;
uniform vec3 swap;
varying vec2 at;
varying vec3 place;
${LIGHT}
${BEYOND}
void main() {
  float light = texture2D(shadow, at).r;
  vec2 off = abs(at - 0.5);
  light = mix(light, 1.0, smoothstep(0.4, 0.5, max(off.x, off.y)));
  float there = shown * lights(place);
  if (swap.x != 0.0) there *= smoothstep(-0.3, 0.3, swap.x * (place.x - swap.y));
  // Glass lets most of the light through.
  there *= mix(1.0, 0.6, smoothstep(veil - 0.3, veil + 0.3, place.x));
  gl_FragColor = vec4(vec3(mix(1.0, 0.04 + 0.96 * light, there)), 1.0);
}`,
    uniforms: { ...car, ...beyond },
    transparent: true,
    depthWrite: false,
    toneMapped: false,
    blending: CustomBlending,
    blendSrc: DstColorFactor,
    blendDst: ZeroFactor,
  });
