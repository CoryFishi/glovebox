import { BufferAttribute, BufferGeometry, Color, CustomBlending, LinearFilter, LinearMipmapLinearFilter, Mesh, OneFactor, OneMinusSrcAlphaFactor, ShaderMaterial, Vector2, WebGLRenderTarget } from 'three';
import { SCREEN } from './light.ts';

/** The soft shine around marked parts, so even a small one catches the eye from far away. */
export function makeGlow() {
  const image = new WebGLRenderTarget(4, 4, { generateMipmaps: true, minFilter: LinearMipmapLinearFilter, magFilter: LinearFilter });
  const uniforms = { image: { value: image.texture }, screen: { value: new Vector2(1, 1) }, amber: { value: new Color('#ffb020').convertLinearToSRGB() }, day: { value: 0 }, painted: { value: 0 } };
  const material = new ShaderMaterial({
    vertexShader: 'void main() { gl_Position = vec4(position.xy, 0.0, 1.0); }',
    fragmentShader: /* glsl */ `
uniform sampler2D image;
uniform vec2 screen;
uniform vec3 amber;
uniform float day;
uniform float painted;
${SCREEN}
void main() {
  vec2 at = gl_FragCoord.xy / screen;
  vec2 size = vec2(textureSize(image, 0));
  float turn = 6.2832 * dots();
  vec2 shine = vec2(0.0);
  // Wider and wider, and each ring weaker than the one before.
  for (int ring = 0; ring < 4; ring++) {
    float level = float(ring) + 1.5;
    float reach = exp2(level) * 0.9;
    vec2 sum = vec2(0.0);
    for (int i = 0; i < 6; i++) {
      float a = turn + float(i) * 1.0472 + float(ring);
      sum += textureLod(image, at + vec2(cos(a), sin(a)) * reach / size, level).rg;
    }
    shine += sum / 6.0;
  }
  // Through a closed hood it has to be stronger, because nothing else is seen of the part.
  float a = (1.0 - exp(-shine.r * mix(0.75, 2.4, painted))) * mix(mix(0.62, 0.5, day), 0.94, painted);
  vec3 warm = mix(amber, vec3(1.0, 0.86, 0.52), painted * smoothstep(0.55, 0.94, a) * 0.7);
  // By day a white light can hardly be seen, so it is dark then, like the dot on a neutral label. At night it is weaker where one sees the part itself, or it would drown it.
  float night = (1.0 - exp(-shine.g * mix(2.2, 1.2, painted))) * mix(0.56, 0.85, painted);
  float b = mix(night, (1.0 - exp(-shine.g * 1.2)) * 0.6, day) * (1.0 - a);
  gl_FragColor = vec4(warm * a + mix(vec3(0.92, 0.95, 0.98), vec3(0.09, 0.1, 0.11), day) * b, a + b);
}`,
    uniforms,
    transparent: true,
    premultipliedAlpha: true,
    blending: CustomBlending,
    blendSrc: OneFactor,
    blendDst: OneMinusSrcAlphaFactor,
    depthTest: false,
    depthWrite: false,
    toneMapped: false,
  });
  const mesh = new Mesh(new BufferGeometry().setAttribute('position', new BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3)), material);
  mesh.renderOrder = 20;
  mesh.frustumCulled = false;
  mesh.visible = false;
  return {
    image,
    mesh,
    uniforms,
    dispose() {
      image.dispose();
      material.dispose();
      mesh.geometry.dispose();
    },
  };
}
