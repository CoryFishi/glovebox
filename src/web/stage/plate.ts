import { CanvasTexture, LinearFilter, LinearMipmapLinearFilter, Mesh, PlaneGeometry, ShaderMaterial, type IUniform } from 'three';
import { LIGHT, SCREEN } from './light.ts';
import type { Shape } from './model.ts';

/** The license plate with the name of the car, pressed out of the metal like a real one. */

const [WIDTH, HEIGHT] = [1024, 512];
const FONT = '600 100px "Barlow Condensed", "Arial Narrow", sans-serif';
/** A long name may be squeezed this much before its letters get smaller. */
const NARROWEST = 0.74;

export interface Line {
  text: string;
  /** The size of the type and how much it is squeezed in width. */
  size: number;
  squeeze: number;
}

/**
 * The name in one line or in two, whichever gives the larger letters.
 * `measure` is the width of a text in type of size 1.
 */
export function layOut(name: string, measure: (text: string) => number, room: { width: number; one: number; two: number }): Line[] {
  const text = name.trim().replace(/\s+/g, ' ').toUpperCase();
  const fit = (lines: string[], highest: number): Line[] => {
    const widest = Math.max(...lines.map(measure), 0.01);
    const size = Math.min(highest, room.width / (widest * NARROWEST));
    return lines.map((line) => ({ text: line, size, squeeze: Math.min(1, room.width / (measure(line) * size)) }));
  };
  const words = text.split(' ');
  const ways = [fit([text], room.one)];
  for (let i = 1; i < words.length; i++) ways.push(fit([words.slice(0, i).join(' '), words.slice(i).join(' ')], room.two));
  return ways.reduce((best, way) => (way[0]!.size > best[0]!.size + 1 ? way : best));
}

/** Red is ink, green is how far the metal is pressed out, blue is holes. */
function draw(canvas: HTMLCanvasElement, name: string): void {
  const pen = canvas.getContext('2d')!;
  const rounded = (inset: number, radius: number) => {
    pen.beginPath();
    pen.roundRect(inset, inset, WIDTH - 2 * inset, HEIGHT - 2 * inset, radius);
  };
  pen.globalCompositeOperation = 'source-over';
  pen.fillStyle = '#000';
  pen.fillRect(0, 0, WIDTH, HEIGHT);
  pen.globalCompositeOperation = 'lighter';

  pen.font = FONT;
  const measure = (text: string) => pen.measureText(text).width / 100;
  const lines = layOut(name, measure, { width: WIDTH - 176, one: 400, two: 226 });
  const letters = (color: string, wider: number) => {
    pen.fillStyle = color;
    pen.strokeStyle = color;
    pen.lineWidth = wider;
    pen.lineJoin = 'round';
    pen.textAlign = 'center';
    pen.textBaseline = 'alphabetic';
    lines.forEach(({ text, size, squeeze }, i) => {
      const step = size * 0.86;
      // Capitals of Barlow Condensed are 0.7 of the size high.
      const y = HEIGHT / 2 + size * 0.35 + (i - (lines.length - 1) / 2) * step;
      pen.save();
      pen.translate(WIDTH / 2, y);
      pen.scale((size / 100) * squeeze, size / 100);
      pen.fillText(text, 0, 0);
      if (wider > 0) pen.strokeText(text, 0, 0);
      pen.restore();
    });
  };
  // The die is a bit wider than the ink and rises in small steps, which blur into a slope.
  for (const wider of [17, 13, 9, 5, 1]) letters('#002400', wider);
  pen.strokeStyle = '#002400';
  for (const wide of [21, 17, 13, 9]) {
    pen.lineWidth = wide;
    rounded(25, 38);
    pen.stroke();
  }
  letters('#f00', 1);
  pen.strokeStyle = '#500';
  pen.lineWidth = 5;
  rounded(25, 38);
  pen.stroke();
  pen.fillStyle = '#00f';
  for (const x of [0.235, 0.765]) {
    for (const y of [56, HEIGHT - 56]) {
      pen.beginPath();
      pen.roundRect(x * WIDTH - 24, y - 12, 48, 24, 12);
      pen.fill();
    }
  }
}

const VERTEX = /* glsl */ `
uniform vec3 spot;
uniform float flip;
varying vec3 place;
varying vec3 across;
varying vec3 along;
varying vec3 facing;
varying vec2 at;
void main() {
  vec4 world = modelMatrix * vec4(position, 1.0);
  vec3 stands = vec3(1.0, flip, 1.0);
  place = world.xyz * stands - spot;
  mat3 turned = mat3(modelMatrix);
  across = turned * vec3(1.0, 0.0, 0.0) * stands;
  along = turned * vec3(0.0, 1.0, 0.0) * stands;
  facing = turned * vec3(0.0, 0.0, 1.0) * stands;
  at = uv;
  gl_Position = projectionMatrix * viewMatrix * world;
}
`;

const FRAGMENT = /* glsl */ `
uniform sampler2D print;
uniform float shown;
uniform vec3 spot;
uniform float flip;
uniform vec3 swap;
varying vec3 place;
varying vec3 across;
varying vec3 along;
varying vec3 facing;
varying vec2 at;
${LIGHT}
${SCREEN}
void main() {
  if (swap.x * (place.x + 0.3 * place.y - swap.y) < 0.0) discard;
  // Rounded corners, 12 by 6 inches.
  vec2 off = abs(at - 0.5) * vec2(12.0, 6.0) - vec2(5.5, 2.5);
  if (length(max(off, 0.0)) > 0.5) discard;
  vec3 ink = texture2D(print, at).rgb;
  vec2 step = vec2(2.5 / ${WIDTH}.0, 2.5 / ${HEIGHT}.0);
  float slopeX = texture2D(print, at + vec2(step.x, 0.0)).g - texture2D(print, at - vec2(step.x, 0.0)).g;
  float slopeY = texture2D(print, at + vec2(0.0, step.y)).g - texture2D(print, at - vec2(0.0, step.y)).g;
  vec3 n = normalize(facing - 1.5 * (across * slopeX + along * slopeY));
  vec3 v = normalize(eye - spot - place);
  float nv = clamp(dot(n, v), 0.001, 1.0);
  vec3 r = reflect(-v, n);
  // At night a small lamp over the plate shines down on it.
  float lit = falling(place, n) * 1.15 + mix(0.2 + 0.55 * exp(-2.2 * (1.0 - at.y)) * (1.0 - 0.6 * abs(at.x - 0.5)), 0.0, day);
  vec3 c = mix(vec3(0.89, 0.88, 0.84), vec3(0.012, 0.018, 0.03), ink.r) * lit;
  c += (wallsAt(max(r.y, 0.0), 0.05) + boxes(place, r, 0.05)) * (0.03 + 0.5 * pow(1.0 - nv, 5.0));
  c *= 1.0 - 0.92 * ink.b;
  vec3 seen = develop(c);
  gl_FragColor = flip < 0.0 ? vec4(seen * seen * 1.25, 1.0) * exp(-0.75 * place.y) * shown : vec4(grain(mix(bay, seen, shown)), taken(shown));
}
`;

export interface Plate {
  mesh: Mesh;
  /** Draws another name. */
  write(name: string): void;
  dispose(): void;
}

export function makePlate({ at, lean, width, height }: Shape['plate'], car: Record<string, IUniform>, sharp: number, changed: () => void): Plate {
  const canvas = document.createElement('canvas');
  canvas.width = WIDTH;
  canvas.height = HEIGHT;
  const print = new CanvasTexture(canvas);
  print.minFilter = LinearMipmapLinearFilter;
  print.magFilter = LinearFilter;
  print.anisotropy = sharp;
  const material = new ShaderMaterial({ vertexShader: VERTEX, fragmentShader: FRAGMENT, uniforms: { ...car, print: { value: print } }, toneMapped: false });
  const mesh = new Mesh(new PlaneGeometry(width, height), material);
  // It faces the back and leans with the tailgate.
  mesh.rotation.set(0, -Math.PI / 2, 0, 'ZYX');
  mesh.rotation.z = -lean;
  mesh.position.set(at[0] - 0.006, at[1], at[2]);
  let written = '';
  const write = (name: string) => {
    if (name === written) return;
    written = name;
    const now = () => {
      if (written !== name) return;
      draw(canvas, name);
      print.needsUpdate = true;
      changed();
    };
    now();
    // The first time the typeface may still be on its way.
    if (!document.fonts.check(FONT, name)) document.fonts.load(FONT, name).then(now, () => undefined);
  };
  return {
    mesh,
    write,
    dispose() {
      print.dispose();
      material.dispose();
      mesh.geometry.dispose();
    },
  };
}
