import { Color, CustomBlending, DoubleSide, FrontSide, MaxEquation, OneFactor, OneMinusSrcAlphaFactor, ShaderMaterial, Vector3, Vector4, type IUniform } from 'three';
import { PARTS } from '../../core/parts.ts';
import { LIGHT, SCREEN } from './light.ts';
import { FINISH } from './model.ts';

/** What the cars are made of, and how that is drawn. */

type Finish = keyof typeof FINISH;

/** Color, metal, roughness, clear lacquer on top. */
const LOOKS: Record<Finish, [color: string, metal: number, rough: number, lacquer: number]> = {
  plain: ['#8a94a3', 0.3, 0.4, 0],
  aluminum: ['#cfd4da', 0.9, 0.26, 0],
  cast: ['#9aa0a8', 0.7, 0.48, 0],
  steel: ['#aab0b8', 0.95, 0.3, 0],
  iron: ['#4c5057', 0.6, 0.55, 0],
  black: ['#1b1d21', 0, 0.46, 0],
  rubber: ['#141517', 0, 0.72, 0],
  copper: ['#b06a3a', 0.9, 0.3, 0],
  brass: ['#b8963f', 0.9, 0.35, 0],
  chrome: ['#e6eaf0', 1, 0.07, 0],
  heat: ['#7a5b45', 0.75, 0.42, 0],
  // The real orange of high-voltage cables, a bit darker so nobody takes it for a mark.
  orange: ['#b4490f', 0, 0.42, 0],
  light: ['#c9c9c3', 0, 0.42, 0],
  red: ['#8f1d18', 0, 0.4, 0],
  fabric: ['#333740', 0, 0.95, 0],
  leather: ['#2a2624', 0, 0.55, 0],
  paint: ['#ffffff', 0.62, 0.36, 1],
  glass: ['#050607', 0, 0.02, 0],
  trim: ['#0b0c0d', 0, 0.3, 0.6],
  lamp: ['#dfe7f0', 0, 0.02, 0],
  taillamp: ['#5d070a', 0.1, 0.25, 1],
  opening: ['#0a0b0c', 0, 0.42, 0],
  plastic: ['#1a1b1d', 0, 0.5, 0],
  headlight: ['#eef4ff', 0, 0.3, 0],
  taillight: ['#ff2a1c', 0, 0.3, 0],
  dark: ['#020203', 0, 1, 0],
  blue: ['#1f4f86', 0, 0.38, 0],
};

const table = Object.entries(FINISH)
  .sort(([, a], [, b]) => a - b)
  .map(([name]) => LOOKS[name as Finish]);

const looks = {
  colors: {
    value: table.map(([color, metal]) => {
      const { r, g, b } = new Color(color);
      return new Vector4(r, g, b, metal);
    }),
  },
  gloss: { value: table.map(([, , rough, lacquer]) => new Vector3(rough, lacquer, 0)) },
};

/** Above this height openings in the nose have slats, below a honeycomb. In metres. */
const GRILLE = '0.58';

/** One for each part and the last for everything that is none. */
export const STATES = PARTS.length + 1;

const VERTEX = /* glsl */ `
#define STATES ${STATES}
attribute vec4 kind;
uniform vec4 colors[${table.length}];
uniform vec3 gloss[${table.length}];
uniform vec3 paint;
uniform vec3 spot;
uniform float flip;
// For every part: amber, neutral light, brighter, steps back, or forward below zero.
uniform vec4 states[STATES];
varying vec3 place;
varying vec3 facing;
varying float lit;
varying float open;
flat varying vec4 color;
flat varying vec3 coat;
flat varying vec4 state;
flat varying float part;
invariant gl_Position;
${LIGHT}
void main() {
  vec4 world = modelMatrix * vec4(position, 1.0);
  gl_Position = projectionMatrix * viewMatrix * world;
#if defined(BEHIND)
  // In front of everything, but still in the right order among themselves. Not the cover of a lamp: it would hide what shines in it.
  gl_Position.z = int(kind.x + 0.5) == ${FINISH.lamp} ? 2.0 * gl_Position.w : 0.05 * gl_Position.z - 0.95 * gl_Position.w;
#endif
  // In the mirror the car hangs upside down, but it is lit as it stands.
  place = world.xyz * vec3(1.0, flip, 1.0) - spot;
  part = kind.z;
  state = states[min(int(kind.z + 0.5), STATES - 1)];
#if defined(GLOW)
  // Most of what a check-up reads is a sensor a few pixels wide. Its light is large enough to be found, however far away it is.
  gl_Position += projectionMatrix * viewMatrix * vec4(normal * 0.005 * gl_Position.w * clamp((state.y - 1.7) * 3.4, 0.0, 1.0), 0.0);
#endif
#ifndef FLAT
  facing = mat3(modelMatrix) * normal * vec3(1.0, flip, 1.0);
  int finish = int(kind.x + 0.5);
  color = colors[finish];
  coat = vec3(gloss[finish].xy, kind.x);
  if (finish == ${FINISH.paint}) color.rgb = paint;
  open = kind.y / 255.0;
  lit = falling(place, normalize(facing)) * open;
#endif
}
`;

const FRAGMENT = /* glsl */ `
uniform sampler2D shadow;
uniform vec4 shadowAt;
uniform float veil;
uniform vec2 axles;
uniform float shown;
uniform vec3 spot;
uniform vec3 swap;
uniform vec3 paint;
uniform vec3 amber;
uniform float flip;
// Brighter under the pointer. The glass body, when all eyes should be on one part.
uniform float lift;
uniform float quiet;
varying vec3 place;
varying vec3 facing;
varying float lit;
varying float open;
flat varying vec4 color;
flat varying vec3 coat;
flat varying vec4 state;
flat varying float part;
${LIGHT}
${SCREEN}

// What a ray from the car meets: the floor with the car's own shadow, the walls, the soft boxes.
float mirrored(vec3 p, vec3 d, float rough) {
  float spread = rough * rough * 1.1;
  float edge = 0.012 + spread * 0.8;
  float up = smoothstep(-edge, edge, d.y);
  float seen = up > 0.0 ? up * wallsAt(max(d.y, 0.0), spread) : 0.0;
  if (up < 1.0) {
    float t = max(p.y, 0.0) / max(-d.y, 0.02);
    vec2 q = p.xz + d.xz * t;
    vec2 at = (q - shadowAt.xy) * shadowAt.zw;
    vec2 off = abs(at - 0.5);
    float clear = mix(textureLod(shadow, at, 5.0 * spread * t).r, 1.0, smoothstep(0.42, 0.5, max(off.x, off.y)));
    // Brighter or darker towards the foot of the walls, which gives the doors their shading from top to bottom.
    seen += (1.0 - up) * mix(room.x, room.y, smoothstep(1.4, 9.0, length(q * vec2(0.75, 1.0)))) * clear;
  }
  return seen + boxes(p, d, spread);
}

// How much a surface mirrors in all directions together, and how much of that is white and not its own color.
vec2 mirrors(float rough, float nv) {
  vec4 r = rough * vec4(-1.0, -0.0275, -0.572, 0.022) + vec4(1.0, 0.0425, 1.04, -0.04);
  float a = min(r.x * r.x, exp2(-9.28 * nv)) * r.x + r.y;
  return vec2(-1.04, 1.04) * a + r.zw;
}

// A calm white light on a part, for what a check-up is reading. It keeps its form, its shade and its dark pieces.
vec3 lamp(vec3 own, float nv) {
  float gray = sqrt(dot(own, vec3(0.3, 0.59, 0.11)));
  return vec3(0.92, 0.95, 0.98) * mix(0.5, 1.0, gray) * (0.22 + 0.78 * nv) * (0.45 + 0.55 * open);
}

vec3 bright(vec3 c) { return pow(max(c, 0.0), vec3(1.0 / 2.2)); }

// The grille: slats high up, a honeycomb low down. Bends the surface and says how much of it isn't a hole.
float grille(vec3 p, inout vec3 n) {
  vec2 cell = vec2(p.z, p.y) / 0.03;
  float fine = smoothstep(0.3, 0.75, max(fwidth(cell.x), fwidth(cell.y)));
  float slat = fract(p.y / 0.036) - 0.5;
  float bar = 1.0 - smoothstep(0.27, 0.33, abs(slat));
  vec2 r = vec2(1.0, 1.7320508);
  vec2 a = mod(cell, r) - 0.5 * r, b = mod(cell - 0.5 * r, r) - 0.5 * r;
  vec2 g = dot(a, a) < dot(b, b) ? a : b;
  float wire = smoothstep(0.31, 0.38, max(abs(g.x), dot(abs(g), r) * 0.5));
  float high = step(${GRILLE}, p.y);
  vec3 lean = high > 0.5 ? vec3(0.0, slat * 4.2, 0.0) : vec3(0.0, -g.y, -g.x) * 1.4;
  n = normalize(n + lean * (1.0 - fine));
  return mix(high > 0.5 ? bar : wire, high > 0.5 ? 0.6 : 0.35, fine);
}

void main() {
  // Both edges, between two cars and between paint and glass, lean like a windshield.
  float along = place.x + 0.3 * place.y;
  if (swap.x * (along - swap.y) < 0.0) discard;
  float glassy = smoothstep(veil - 0.2, veil + 0.2, along);
#if defined(WHEEL)
  // The wheels of an axle turn to glass on their own, when it matters what is behind them.
  float axle = place.x > 0.0 ? axles.x : axles.y;
  float clear = smoothstep(axle - 0.2, axle + 0.2, along);
#else
  float clear = glassy;
#endif
#if defined(BODY)
  if (clear > 0.0) discard;
#elif defined(GHOST) || defined(INNER) || defined(BEHIND)
  if (clear <= 0.0) discard;
#endif

#if defined(DEPTH)
  gl_FragColor = vec4(0.0);
#elif defined(IDS)
  gl_FragColor = vec4(part / 255.0, 0.0, 0.0, 1.0);
#elif defined(GLOW)
  // What shines around marked parts. White light only does around small ones: around a whole engine it would look like steam.
  gl_FragColor = vec4(state.x, clamp((state.y - 1.7) * 3.4, 0.0, 1.0), 0.0, 1.0) * shown;
  #if defined(SEEN)
  // One sees the part itself, so its light can be weaker than one that has to come through a closed hood.
  gl_FragColor *= mix(0.3, 1.0, glassy);
  #elif defined(SIDE)
  // Through the paint shines only what is on this side of the car, or the far one of a pair would light up a door it has nothing to do with. From the front or the back it is both.
  vec2 to = normalize((eye - spot).xz);
  gl_FragColor *= 1.0 - (1.0 - glassy) * smoothstep(0.17, 0.4, abs(to.y)) * smoothstep(-0.15, 0.15, -place.z * sign(to.y));
  #endif
#else
  int finish = int(coat.z + 0.5);
  vec3 n = normalize(facing);
  if (!gl_FrontFacing) n = -n;
  float solid = finish == ${FINISH.opening} && n.x > 0.35 ? grille(place, n) : 1.0;
  vec3 v = normalize(eye - spot - place);
  float nv = clamp(dot(n, v), 0.001, 1.0);
  // Bends finer than a pixel would sparkle, so they count as rough.
  vec3 dx = dFdx(n), dy = dFdy(n);
  float bend = min(0.5 * (dot(dx, dx) + dot(dy, dy)), 0.18);
  float rough = sqrt(sqrt(min(1.0, pow(coat.x, 4.0) + bend)));
  float polish = sqrt(sqrt(min(1.0, 0.0000008 + bend)));
  vec3 r = reflect(-v, n);
  float edge = pow(1.0 - nv, 5.0);
  float alpha = 1.0;
  vec3 seen;

  #if defined(GHOST)
  // Thin glass: clear where one looks straight at it, closing towards the edges.
  float rim = pow(1.0 - nv, 2.6);
  float shine = mirrored(place, r, max(polish, 0.05)) * (0.05 + 0.95 * edge);
  vec3 tint = mix(mix(vec3(0.66, 0.7, 0.75), vec3(0.2, 0.23, 0.26), day), bright(paint), 0.1);
  bool frame = finish == ${FINISH.trim} || finish == ${FINISH.plastic} || finish == ${FINISH.taillamp};
  alpha = (frame ? 0.1 : 0.035) + mix(0.34, 0.5, day) * rim;
  if (finish == ${FINISH.opening} || finish == ${FINISH.dark}) alpha *= 0.4;
  alpha *= quiet;
  vec3 mirrored = develop(vec3(shine * 0.8)) * mix(0.35, 1.0, quiet);
  seen = tint * alpha + mirrored * 0.6;
  alpha = clamp(alpha + mirrored.g * 0.45, 0.0, 1.0);
  alpha *= clear;
  seen *= clear;
  #elif defined(PANE)
  // Windows and lamp covers: what they mirror, over what is behind them.
  float shine = mirrored(place, r, polish) * (0.045 + 0.955 * edge) * 1.35 * open;
  bool cover = finish == ${FINISH.lamp};
  alpha = cover ? 0.1 + 0.5 * edge : mix(mix(0.8, 0.74, day), 0.98, pow(1.0 - nv, 3.0));
  seen = develop(vec3(shine) + (cover ? vec3(0.02) : color.rgb * lit));
  // The windows get out of the way with the body. A lamp stays whole.
  float thin = cover ? 0.0 : glassy;
  seen *= mix(1.0, 0.5 * quiet, thin);
  alpha = max(alpha * mix(1.0, 0.18, thin), seen.g);
  seen += state.z * 0.1;
  // A marked lamp shines as a whole, not only the bowls in it.
  float whole = max(0.66 * state.x, 0.4 * min(state.y, 1.0) * step(0.0, flip));
  vec4 own = mix(vec4(seen, alpha), vec4(mix(vec3(0.92, 0.95, 0.98), amber, state.x) * (0.5 + 0.56 * nv), 1.0), whole);
  seen = own.rgb;
  alpha = own.a;
  #else
  float metal = color.a;
  float seesOut = clamp(pow(nv + open, 4.0 * rough + 0.6) - 1.0 + open, 0.0, 1.0);
  vec2 m = mirrors(rough, nv);
  vec3 sheen = finish == ${FINISH.paint} ? color.rgb * metal * (m.x + m.y) : mix(vec3(0.04), color.rgb, metal) * m.x + m.y;
  vec3 c = color.rgb * (1.0 - metal) * lit;
  c += mirrored(place, normalize(mix(r, n, rough * rough * 0.6)), rough) * sheen * seesOut;
  // A little more than real lacquer mirrors, or a black car would vanish in the dark.
  float top = (0.065 + 0.935 * edge) * coat.y;
  if (top > 0.0) c = c * (1.0 - top) + mirrored(place, r, polish) * top * seesOut;
  c *= solid;
  #if defined(INNER) || defined(BEHIND)
  // Under the glass it is brighter than it would be, because that is what everyone wants to see.
  c *= mix(1.75, 1.15, day);
  #endif
  if (finish == ${FINISH.headlight}) c = vec3(5.0, 5.3, 5.8) * mix(1.0, 0.4, day);
  if (finish == ${FINISH.taillight}) c = vec3(1.7, 0.02, 0.015) * mix(1.0, 0.6, day);
  if (finish == ${FINISH.dark}) c = vec3(0.0);
  seen = develop(c * lift);
  // Marked parts have exactly the amber of the page, so they skip the film's curve.
  float gray = dot(seen, vec3(0.3, 0.59, 0.11));
  seen = mix(seen, mix(vec3(gray * 0.55) + bay * 0.25, mix(vec3(gray), bay, 0.62), day), max(state.w, 0.0) * glassy);
  seen += state.z * (0.1 + 0.25 * seen);
  // Bright where it faces the light and the eye, and darker in its corners, so it is still a thing and not a patch.
  float form = (0.44 + 0.56 * nv) * (0.9 + 0.14 * n.y) * (0.62 + 0.38 * open);
  seen = mix(seen, amber * form * 1.06 + vec3(0.5, 0.46, 0.38) * gray * gray, state.x);
  // By day a part that keeps its color stands out enough while the rest steps back. The floor doesn't mirror this light, or it would look like steam.
  float white = state.y * (1.0 - 0.75 * day * glassy) * step(0.0, flip);
  vec3 bulb = lamp(color.rgb, nv);
  // A taillight shines red. White it would look like one more piece of the paint.
  if (finish == ${FINISH.taillamp} || finish == ${FINISH.taillight}) bulb = vec3(1.0, 0.13, 0.1) * (0.4 + 0.6 * nv) * (0.45 + 0.55 * open);
  // What is more than a whole lamp has no color, or red would turn to its opposite. At night a light part needs less of it, or it glares. What steps forward always needs more, or it is lost between the edges of the glass.
  float need = mix(1.0 - 0.6 * sqrt(dot(color.rgb, vec3(0.3, 0.59, 0.11))), 1.0, day) * (1.0 + 1.5 * max(-state.w, 0.0));
  seen = mix(seen, max(seen, bulb), min(white, 1.0)) + max(white - 1.0, 0.0) * need * max(dot(bulb - seen, vec3(0.3, 0.59, 0.11)), 0.0);
  #endif
  // A line of light runs along with the change.
  float line = exp(-pow((along - veil) / 0.035, 2.0)) + exp(-pow((along - swap.y) / 0.035, 2.0)) * abs(swap.z);
  #if defined(WHEEL)
  line += exp(-pow((along - axle) / 0.035, 2.0));
  #endif
  seen += line * 0.5 * (1.0 - 0.5 * day);

  if (flip < 0.0) {
    // For the floor: as light, not as a color of the screen, and weaker the higher it is.
    float near = exp(-0.75 * place.y) * shown;
    gl_FragColor = vec4(seen * seen * 1.25, alpha) * near;
  #if defined(BEHIND)
    gl_FragColor *= state.x * 0.78;
  #endif
  } else {
  #if defined(BEHIND)
    // Marked parts shine through what stands before them, but leave a trace of it. Only their nearest surface does: many thin layers would look like smoke.
    gl_FragColor = vec4(seen, 1.0) * max(state.x * 0.78, state.y * 0.5) * shown;
  #elif defined(GHOST) || defined(PANE)
    gl_FragColor = vec4(seen, alpha) * shown;
  #else
    gl_FragColor = vec4(grain(mix(bay, seen, shown)), taken(shown));
  #endif
  }
#endif
}
`;

/**
 * `body`: painted panels and the cabin, gone where the car is glass. `ghost`:
 * the same as glass, with `ghost-depth` before it, so only the nearest sheet is
 * seen. `fitting`: what stays of both there, because it can light up. `inner`:
 * what the body hides. `solid`: axles. `wheel`: the same three for the wheels.
 * `pane`: windows and lamp covers. `behind`: marked parts through whatever
 * hides them, again with a depth of their own. `glow`: where the shine around
 * them comes from, `glow-seen` only as far as `mask` leaves it in sight, and
 * `glow-side` on a closed car only from this side of it. `ids`: which part is
 * where.
 */
export type Kind =
  | 'body' | 'ghost' | 'ghost-depth' | 'fitting' | 'inner' | 'solid' | 'wheel' | 'wheel-ghost' | 'wheel-ghost-depth' | 'pane'
  | 'behind' | 'behind-depth' | 'glow' | 'glow-seen' | 'glow-side' | 'mask' | 'wheel-mask' | 'ids' | 'wheel-ids';

const DEFINES: Record<Kind, string[]> = {
  body: ['BODY'],
  ghost: ['GHOST'],
  'ghost-depth': ['GHOST', 'DEPTH', 'FLAT'],
  fitting: ['INNER'],
  inner: ['INNER'],
  solid: [],
  wheel: ['BODY', 'WHEEL'],
  'wheel-ghost': ['GHOST', 'WHEEL'],
  'wheel-ghost-depth': ['GHOST', 'WHEEL', 'DEPTH', 'FLAT'],
  pane: ['PANE'],
  behind: ['BEHIND'],
  'behind-depth': ['BEHIND', 'DEPTH', 'FLAT'],
  glow: ['GLOW', 'FLAT'],
  'glow-seen': ['GLOW', 'SEEN', 'FLAT'],
  'glow-side': ['GLOW', 'SIDE', 'FLAT'],
  mask: ['BODY', 'DEPTH', 'FLAT'],
  'wheel-mask': ['BODY', 'WHEEL', 'DEPTH', 'FLAT'],
  ids: ['IDS', 'FLAT'],
  'wheel-ids': ['BODY', 'WHEEL', 'IDS', 'FLAT'],
};

export const KINDS = Object.keys(DEFINES) as Kind[];

/** All materials of a car share its uniforms, and all cars share the light. */
export function makeSurface(kind: Kind, uniforms: Record<string, IUniform>): ShaderMaterial {
  const clear = kind === 'pane' || kind === 'behind' || kind.endsWith('ghost');
  const depth = kind.endsWith('-depth');
  const glow = kind.startsWith('glow');
  return new ShaderMaterial({
    vertexShader: VERTEX,
    fragmentShader: FRAGMENT,
    defines: Object.fromEntries(DEFINES[kind].map((name) => [name, ''])),
    uniforms: { ...uniforms, ...looks },
    // These are closed all around. A panel is a sheet, and through the glass one sees its back.
    side: kind === 'solid' || kind === 'inner' || kind === 'wheel' ? FrontSide : DoubleSide,
    toneMapped: false,
    colorWrite: !depth && !kind.endsWith('mask'),
    transparent: clear || depth || glow,
    depthWrite: !clear && !glow,
    depthTest: !glow || kind === 'glow-seen',
    ...(clear && { premultipliedAlpha: true, blending: CustomBlending, blendSrc: OneFactor, blendDst: OneMinusSrcAlphaFactor }),
    ...(glow && { blending: CustomBlending, blendEquation: MaxEquation, blendSrc: OneFactor, blendDst: OneFactor }),
  });
}
