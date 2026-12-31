import type { ShaderDefinition } from './types.js';

/** Shared GLSL ES 3.00 header for generative material shaders */
export const MATERIAL_VERTEX_SHADER = `#version 300 es
precision highp float;
in vec2 aPos;
out vec2 vUv;
void main() {
  vUv = aPos * 0.5 + 0.5;
  gl_Position = vec4(aPos, 0.0, 1.0);
}
`;

export const MATERIAL_FRAGMENT_HEADER = `#version 300 es
precision highp float;
in vec2 vUv;
out vec4 fragColor;

uniform float uTime;
uniform vec2 uResolution;
uniform vec3 uColorA;
uniform vec3 uColorB;
uniform float uSpeed;
uniform float uScale;
uniform float uBass;
uniform float uMid;
uniform float uHigh;
uniform float uBeat;

float hash21(vec2 p) {
  p = fract(p * vec2(234.34, 435.345));
  p += dot(p, p + 34.23);
  return fract(p.x * p.y);
}

float noise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  float a = hash21(i);
  float b = hash21(i + vec2(1.0, 0.0));
  float c = hash21(i + vec2(0.0, 1.0));
  float d = hash21(i + vec2(1.0, 1.0));
  return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
}

float fbm(vec2 p) {
  float v = 0.0;
  float amp = 0.5;
  mat2 rot = mat2(0.8, 0.6, -0.6, 0.8);
  for (int i = 0; i < 5; i++) {
    v += amp * noise(p);
    p = rot * p * 2.03;
    amp *= 0.5;
  }
  return v;
}

mat2 rot2(float a) {
  float s = sin(a), c = cos(a);
  return mat2(c, -s, s, c);
}
`;

/** Main projection composite shaders with inverse homography, SDF circle clipping, FX & soft-edge blend */
export const COMPOSITE_VERTEX_SHADER = `#version 300 es
precision highp float;
in vec2 aPos;        // Normalized projector coords 0..1 (y down)
in vec2 aUv;         // Vertex UV 0..1
out vec2 vScreenPos; // Normalized projector coords 0..1
out vec2 vUv;
void main() {
  vScreenPos = aPos;
  vUv = aUv;
  vec2 clip = vec2(aPos.x * 2.0 - 1.0, 1.0 - aPos.y * 2.0);
  gl_Position = vec4(clip, 0.0, 1.0);
}
`;

export const COMPOSITE_FRAGMENT_SHADER = `#version 300 es
precision highp float;
in vec2 vScreenPos;
in vec2 vUv;
out vec4 fragColor;

uniform sampler2D uTex;
uniform int uUseHomography;
uniform mat3 uInvHomography;
uniform int uIsCircle;
uniform int uFlipX;
uniform int uFlipY;
uniform float uRotation;
uniform vec4 uCrop;        // x, y, w, h
uniform float uOpacity;
uniform float uBrightness;
uniform float uContrast;
uniform float uSaturation;
uniform float uHue;        // radians
uniform float uGamma;
uniform vec4 uFeather;     // top, right, bottom, left
uniform float uFeatherGamma;
uniform int uBt2020Boost;
uniform float uBlackFloor;
uniform float uMasterBrightness;
uniform int uInvertV;      // 1 for DOM media (top-down), 0 for GL FBO
uniform int uBorderEnabled;
uniform float uBorderWidth;
uniform vec3 uBorderColor;
uniform int uBorderAnimated;
uniform float uBorderIntensity;
uniform float uTime;

vec3 applyHue(vec3 col, float angle) {
  const vec3 k = vec3(0.57735, 0.57735, 0.57735);
  float cosA = cos(angle);
  return col * cosA + cross(k, col) * sin(angle) + k * dot(k, col) * (1.0 - cosA);
}

void main() {
  vec2 uv = vUv;
  if (uUseHomography == 1) {
    vec3 proj = uInvHomography * vec3(vScreenPos, 1.0);
    if (abs(proj.z) < 1e-6) discard;
    uv = proj.xy / proj.z;
  }

  // Clamp check for homography edge AA
  if (uv.x < -0.002 || uv.x > 1.002 || uv.y < -0.002 || uv.y > 1.002) {
    discard;
  }

  float edgeMask = 1.0;

  // Circle/Ellipse smooth anti-aliased SDF in perspective-corrected UV space
  if (uIsCircle == 1) {
    vec2 p = uv * 2.0 - 1.0;
    float d = length(p);
    float featherRad = max(0.015, (uFeather.x + uFeather.y + uFeather.z + uFeather.w) * 0.45);
    edgeMask *= 1.0 - smoothstep(1.0 - featherRad, 1.0, d);
    if (edgeMask <= 0.001) discard;
  } else {
    // 4-edge soft blend feathering
    float fTop = uFeather.x;
    float fRight = uFeather.y;
    float fBottom = uFeather.z;
    float fLeft = uFeather.w;
    if (fTop > 0.001) edgeMask *= pow(clamp(uv.y / fTop, 0.0, 1.0), uFeatherGamma);
    if (fBottom > 0.001) edgeMask *= pow(clamp((1.0 - uv.y) / fBottom, 0.0, 1.0), uFeatherGamma);
    if (fLeft > 0.001) edgeMask *= pow(clamp(uv.x / fLeft, 0.0, 1.0), uFeatherGamma);
    if (fRight > 0.001) edgeMask *= pow(clamp((1.0 - uv.x) / fRight, 0.0, 1.0), uFeatherGamma);
  }

  // Transform UV (flip, rotate, crop)
  vec2 suv = clamp(uv, 0.0, 1.0);
  if (uFlipX == 1) suv.x = 1.0 - suv.x;
  if (uFlipY == 1) suv.y = 1.0 - suv.y;

  if (abs(uRotation) > 0.001) {
    vec2 c = suv - 0.5;
    float s = sin(uRotation);
    float co = cos(uRotation);
    suv = vec2(c.x * co - c.y * s, c.x * s + c.y * co) + 0.5;
  }

  suv = uCrop.xy + suv * uCrop.zw;
  if (uInvertV == 0) {
    suv.y = 1.0 - suv.y;
  }

  vec4 texCol = texture(uTex, clamp(suv, 0.0, 1.0));
  vec3 col = texCol.rgb;

  // Color adjustments
  col = (col - 0.5) * uContrast + 0.5;
  col *= uBrightness;
  float luma = dot(col, vec3(0.2126, 0.7152, 0.0722));
  col = mix(vec3(luma), col, uSaturation);
  if (abs(uHue) > 0.001) {
    col = applyHue(col, uHue);
  }
  col = max(col, 0.0);
  col = pow(col, vec3(1.0 / max(uGamma, 0.05)));

  // XGIMI MoGo 4 Laser BT.2020 vividness tuning
  if (uBt2020Boost == 1) {
    float l = dot(col, vec3(0.2627, 0.6780, 0.0593));
    col = mix(vec3(l), col, 1.18);
    col = pow(max(col, 0.0), vec3(0.94));
  }

  // DLP Black Floor clamp: eliminates faint grey spill near black
  if (uBlackFloor > 0.001) {
    col = max(vec3(0.0), (col - uBlackFloor) / max(1.0 - uBlackFloor, 0.01));
  }

  // GPU Laser Edge Outline / Perimeter Trace FX (crisp neon laser trim around mapped objects!)
  float borderAlpha = 0.0;
  if (uBorderEnabled == 1 && uBorderWidth > 0.001) {
    float distToEdge = 0.0;
    float perim = 0.0;
    if (uIsCircle == 1) {
      vec2 cp = uv * 2.0 - 1.0;
      distToEdge = max(0.0, 1.0 - length(cp)) * 0.5;
      perim = (atan(cp.y, cp.x) + 3.14159265) / 6.2831853;
    } else {
      float dx = min(uv.x, 1.0 - uv.x);
      float dy = min(uv.y, 1.0 - uv.y);
      distToEdge = min(dx, dy);
      // Continuous perimeter coordinate 0..1 around quad edges
      if (uv.y <= uv.x && uv.y <= 1.0 - uv.x) perim = uv.x * 0.25;
      else if (1.0 - uv.x <= uv.y && 1.0 - uv.x <= 1.0 - uv.y) perim = 0.25 + uv.y * 0.25;
      else if (1.0 - uv.y <= uv.x) perim = 0.5 + (1.0 - uv.x) * 0.25;
      else perim = 0.75 + (1.0 - uv.y) * 0.25;
    }
    float core = 1.0 - smoothstep(uBorderWidth * 0.35, uBorderWidth, distToEdge);
    float halo = exp(-distToEdge / max(uBorderWidth * 1.4, 0.002)) * 0.45;
    float chase = 1.0;
    if (uBorderAnimated == 1) {
      float wave = 0.5 + 0.5 * sin((perim * 4.0 - uTime * 0.75) * 6.2831853);
      chase = 0.32 + 0.95 * pow(wave, 2.2);
    }
    float beam = (core + halo) * chase * uBorderIntensity;
    col += uBorderColor * beam;
    borderAlpha = clamp(core * chase, 0.0, 1.0);
  }

  col *= uMasterBrightness;
  float alpha = clamp(max(texCol.a * edgeMask, borderAlpha) * uOpacity, 0.0, 1.0);
  fragColor = vec4(clamp(col, 0.0, 1.0) * alpha, alpha);
}
`;

export const MASK_FRAGMENT_SHADER = `#version 300 es
precision highp float;
in vec2 vScreenPos;
in vec2 vUv;
out vec4 fragColor;
uniform sampler2D uMaskTex;
uniform float uOpacity;
void main() {
  float a = texture(uMaskTex, vec2(vScreenPos.x, 1.0 - vScreenPos.y)).a * uOpacity;
  fragColor = vec4(0.0, 0.0, 0.0, a);
}
`;

/** 12 Built-in high-impact generative GLSL shaders */
export const SHADER_LIBRARY: ShaderDefinition[] = [
  {
    id: 'aurora',
    name: 'Aurora Laser',
    category: 'Ambient',
    description: 'Flowing BT.2020 laser curtains inspired by northern lights.',
    defaultColorA: '#00f0b5',
    defaultColorB: '#ff6b2b',
    defaultSpeed: 0.75,
    defaultScale: 1.0,
    fragment: `
void main() {
  vec2 uv = vUv;
  float t = uTime * uSpeed * 0.28;
  float pulse = 1.0 + uBass * 0.45;
  vec2 p = vec2(uv.x * 2.2 * uScale, uv.y * 1.4);
  vec3 col = vec3(0.01, 0.02, 0.035);
  for (int i = 0; i < 4; i++) {
    float fi = float(i);
    float wave = fbm(vec2(p.x * (0.7 + fi * 0.35) + t * (0.6 + fi * 0.15), fi * 3.1 + t * 0.25));
    float yBand = uv.y - (0.28 + 0.14 * fi + (wave - 0.5) * 0.55);
    float ribbon = exp(-abs(yBand) * (6.5 - fi * 0.8)) * smoothstep(0.0, 0.9, wave + 0.25);
    vec3 tint = mix(uColorA, uColorB, clamp(fi / 3.0 + sin(t + uv.x * 3.0) * 0.25, 0.0, 1.0));
    col += tint * ribbon * (0.62 + 0.18 * sin(t * 2.0 + fi)) * pulse;
  }
  float stars = pow(hash21(floor(uv * vec2(260.0, 146.0))), 26.0) * (0.5 + 0.5 * sin(uTime * 2.5 + uv.x * 40.0));
  col += vec3(stars * 0.65) * smoothstep(0.7, 0.1, uv.y);
  fragColor = vec4(col, 1.0);
}`,
  },
  {
    id: 'sunset',
    name: 'Solar Sunset',
    category: 'Laser Filter',
    description: 'Warm volumetric horizon tribute to the MoGo 4 Laser Sunset magnetic filter.',
    defaultColorA: '#ff511a',
    defaultColorB: '#ffcf5c',
    defaultSpeed: 0.4,
    defaultScale: 1.0,
    fragment: `
void main() {
  vec2 uv = vUv;
  float aspect = uResolution.x / max(uResolution.y, 1.0);
  vec2 p = (uv - 0.5) * vec2(aspect, 1.0);
  float t = uTime * uSpeed * 0.22;
  vec2 sunPos = vec2(0.0, -0.05 + sin(t) * 0.04);
  float d = length(p - sunPos) / max(0.35, uScale * 0.65);

  vec3 skyTop = vec3(0.11, 0.04, 0.07);
  vec3 horizon = mix(uColorA, uColorB, clamp(1.0 - abs(uv.y - 0.45) * 1.9, 0.0, 1.0));
  vec3 col = mix(horizon * 0.95, skyTop, smoothstep(0.3, 0.98, uv.y));

  // Volumetric clouds
  float clouds = fbm(vec2(uv.x * 4.0 + t * 0.35, uv.y * 5.0 - t * 0.08));
  col = mix(col, uColorB * 1.15, smoothstep(0.55, 0.92, clouds) * 0.35 * smoothstep(0.18, 0.72, uv.y));

  // Glowing solar disc
  float disc = smoothstep(0.46, 0.42, d);
  float halo = exp(-d * 2.2) * (0.85 + uBass * 0.4);
  col += mix(uColorA, uColorB, 0.6) * halo * 0.9;
  col = mix(col, mix(uColorB, vec3(1.0, 0.95, 0.85), 0.45), disc * 0.9);

  // Subtle horizontal atmospheric banding
  float shimmer = sin((uv.y - 0.1) * 90.0 + t * 4.0) * 0.5 + 0.5;
  col += uColorB * shimmer * 0.04 * (1.0 - uv.y);

  fragColor = vec4(col, 1.0);
}`,
  },
  {
    id: 'lunar',
    name: 'Lunar Eclipse',
    category: 'Laser Filter',
    description: 'Deep glowing eclipse ring inspired by the MoGo 4 Laser Lunar magnetic filter.',
    defaultColorA: '#e8eef5',
    defaultColorB: '#ff8a3d',
    defaultSpeed: 0.45,
    defaultScale: 1.0,
    fragment: `
void main() {
  vec2 uv = vUv;
  float aspect = uResolution.x / max(uResolution.y, 1.0);
  vec2 p = (uv - 0.5) * vec2(aspect, 1.0) / max(0.35, uScale * 0.85);
  float t = uTime * uSpeed * 0.35;
  float r = length(p);
  float ang = atan(p.y, p.x);

  float coronaNoise = fbm(vec2(ang * 2.4 + t * 0.4, r * 3.5 - t * 0.6));
  float ring = exp(-abs(r - 0.34) * 26.0) * (1.0 + coronaNoise * 1.1 + uBass * 0.5);
  float outerGlow = exp(-max(0.0, r - 0.34) * 4.8) * (0.55 + coronaNoise * 0.75);
  float craters = fbm(p * 8.0 + vec2(t * 0.03, 0.0));
  float disc = smoothstep(0.342, 0.328, r);

  vec3 col = vec3(0.008, 0.01, 0.016);
  float star = pow(hash21(floor(uv * vec2(220.0, 124.0))), 24.0) * (0.4 + 0.6 * sin(uTime * 1.8 + uv.y * 50.0));
  col += vec3(star * 0.7) * smoothstep(0.35, 0.65, r);

  col += mix(uColorB, uColorA, 0.55) * outerGlow * 0.8;
  col += uColorA * ring * 1.2;
  // Dark lunar face with subtle rim shading
  vec3 moonTex = uColorA * (0.04 + 0.06 * craters) + uColorB * smoothstep(0.18, 0.34, r) * 0.14;
  col = mix(col, moonTex, disc);
  fragColor = vec4(col, 1.0);
}`,
  },
  {
    id: 'ripple',
    name: 'Water Ripple',
    category: 'Laser Filter',
    description: 'Shimmering caustic underwater ripples inspired by the MoGo 4 Ripple filter.',
    defaultColorA: '#0891b2',
    defaultColorB: '#7dd3fc',
    defaultSpeed: 0.9,
    defaultScale: 1.0,
    fragment: `
void main() {
  vec2 uv = vUv;
  float aspect = uResolution.x / max(uResolution.y, 1.0);
  vec2 p = (uv - 0.5) * vec2(aspect, 1.0) * 5.0 * uScale;
  float t = uTime * uSpeed * 0.65;
  vec2 q = p;
  for (int i = 1; i <= 4; i++) {
    float fi = float(i);
    q.x += 0.45 / fi * sin(fi * q.y + t + uBass * 0.7);
    q.y += 0.45 / fi * cos(fi * q.x + t * 0.85);
  }
  float caustic = pow(abs(sin(q.x + q.y)), 6.0);
  float shimmer = pow(0.5 + 0.5 * sin(q.x * 2.2 - q.y * 1.7 + t), 4.0);
  vec3 col = mix(uColorA * 0.25, uColorA * 0.85, clamp(0.35 + shimmer * 0.6, 0.0, 1.0));
  col += mix(uColorA, uColorB, 0.75) * caustic * (1.1 + uBass * 0.5);
  col += vec3(0.95, 0.99, 1.0) * pow(caustic, 3.0) * 0.55;
  fragColor = vec4(col, 1.0);
}`,
  },
  {
    id: 'tunnel',
    name: 'Neon Tunnel',
    category: 'Geometric',
    description: 'Infinite geometric depth portal ideal for doorways, cubes, and frames.',
    defaultColorA: '#ff6b2b',
    defaultColorB: '#22d3ee',
    defaultSpeed: 1.0,
    defaultScale: 1.0,
    fragment: `
void main() {
  float aspect = uResolution.x / max(uResolution.y, 1.0);
  vec2 p = (vUv - 0.5) * vec2(aspect, 1.0);
  float t = uTime * uSpeed * 0.9;
  // Square/octagon tunnel distance
  vec2 ap = abs(p);
  float d = max(max(ap.x, ap.y), (ap.x + ap.y) * 0.7071);
  d = max(d, 0.01);
  float depth = (0.35 * uScale) / d + t * 1.4;
  float ring = smoothstep(0.42, 0.5, abs(fract(depth) - 0.5));
  float ang = atan(p.y, p.x);
  float spokes = smoothstep(0.46, 0.5, abs(fract((ang / 6.28318) * 8.0 + t * 0.05) - 0.5));
  float grid = max(ring, spokes * 0.55);
  float fade = smoothstep(0.015, 0.14, d);
  vec3 tint = mix(uColorA, uColorB, 0.5 + 0.5 * sin(depth * 0.7));
  vec3 col = tint * grid * fade * (1.25 + uBass * 0.75 + uBeat * 0.4);
  col += mix(uColorB, vec3(1.0), 0.3) * exp(-d * 10.0) * (0.4 + uBass * 0.5);
  fragColor = vec4(col, 1.0);
}`,
  },
  {
    id: 'plasma',
    name: 'Liquid Plasma',
    category: 'Ambient',
    description: 'Smooth iridescent fluid waves with rich laser saturation.',
    defaultColorA: '#ff5f1f',
    defaultColorB: '#06b6d4',
    defaultSpeed: 0.7,
    defaultScale: 1.0,
    fragment: `
void main() {
  vec2 p = (vUv - 0.5) * 4.5 * uScale;
  float t = uTime * uSpeed * 0.55;
  float v = 0.0;
  v += sin(p.x + t);
  v += sin(p.y + t * 0.7);
  v += sin((p.x + p.y + t * 0.5) * 0.8);
  vec2 c = p + vec2(sin(t * 0.4), cos(t * 0.3)) * 1.5;
  v += sin(sqrt(dot(c, c) + 1.0) * 1.6 - t * 1.2 + uBass * 1.5);
  v *= 0.25;
  float m = 0.5 + 0.5 * sin(v * 3.14159);
  vec3 col = mix(uColorA, uColorB, m);
  col *= 0.55 + 0.55 * cos(v * 6.28318 + vec3(0.0, 1.1, 2.2));
  col *= 1.0 + uBass * 0.35;
  fragColor = vec4(col, 1.0);
}`,
  },
  {
    id: 'cybergrid',
    name: 'Cyber Grid',
    category: 'Geometric',
    description: 'Crisp receding perspective wireframe floor and horizon glow.',
    defaultColorA: '#ff6b2b',
    defaultColorB: '#00e5ff',
    defaultSpeed: 1.0,
    defaultScale: 1.0,
    fragment: `
void main() {
  vec2 uv = vUv;
  float t = uTime * uSpeed;
  vec3 col = vec3(0.01, 0.012, 0.02);
  float horizon = 0.52;
  if (uv.y < horizon) {
    float z = 0.22 / max(horizon - uv.y, 0.008);
    float x = (uv.x - 0.5) * z * 2.2 * uScale;
    float gx = abs(fract(x) - 0.5);
    float gz = abs(fract(z * 0.45 * uScale + t * 0.9) - 0.5);
    float lw = 0.045;
    float line = smoothstep(lw, 0.0, min(gx, gz));
    float fade = smoothstep(0.0, 0.45, (horizon - uv.y));
    vec3 gCol = mix(uColorB, uColorA, clamp(z * 0.08, 0.0, 1.0));
    col += gCol * line * fade * (1.2 + uBass * 0.6);
  } else {
    float band = exp(-(uv.y - horizon) * 14.0);
    col += uColorA * band * 0.65;
    float sun = smoothstep(0.22, 0.21, length(vec2((uv.x - 0.5) * 1.6, uv.y - horizon - 0.06)));
    float stripes = step(0.2, fract((uv.y - horizon) * 26.0));
    col = mix(col, mix(uColorA, uColorB, (uv.y - horizon) * 3.0), sun * stripes);
  }
  col += uColorA * exp(-abs(uv.y - horizon) * 42.0) * (1.0 + uBeat * 0.8);
  fragColor = vec4(col, 1.0);
}`,
  },
  {
    id: 'starfield',
    name: 'Starfield Drift',
    category: 'Ambient',
    description: 'Deep parallax cosmos crafted for ceiling domes and calm rooms.',
    defaultColorA: '#e0f2fe',
    defaultColorB: '#f59e0b',
    defaultSpeed: 0.65,
    defaultScale: 1.0,
    fragment: `
void main() {
  float aspect = uResolution.x / max(uResolution.y, 1.0);
  vec2 uv = (vUv - 0.5) * vec2(aspect, 1.0);
  float t = uTime * uSpeed * 0.25;
  vec3 col = vec3(0.005, 0.007, 0.015);
  float nebula = fbm(uv * 2.5 * uScale + vec2(t * 0.2, -t * 0.1));
  col += mix(vec3(0.02, 0.04, 0.09), uColorB * 0.18, smoothstep(0.45, 0.9, nebula));

  for (int layer = 0; layer < 4; layer++) {
    float fl = float(layer) + 1.0;
    float depth = fract(t * 0.35 + fl * 0.25);
    float s = mix(18.0, 2.5, depth) * uScale;
    vec2 p = uv * s + fl * 7.13;
    vec2 id = floor(p);
    vec2 f = fract(p) - 0.5;
    float rnd = hash21(id);
    if (rnd > 0.86) {
      vec2 offset = (vec2(hash21(id + 1.3), hash21(id + 4.7)) - 0.5) * 0.6;
      float d = length(f - offset);
      float twinkle = 0.65 + 0.35 * sin(uTime * 3.5 + rnd * 80.0);
      float glow = smoothstep(0.11, 0.0, d) * sin(depth * 3.14159) * twinkle;
      vec3 sc = mix(uColorA, uColorB, fract(rnd * 13.7));
      col += sc * glow * (1.2 + uHigh * 0.6);
    }
  }
  fragColor = vec4(col, 1.0);
}`,
  },
  {
    id: 'fireplace',
    name: 'Ember Hearth',
    category: 'Nature',
    description: 'Cozy animated firelight and drifting embers for evening ambience.',
    defaultColorA: '#ff3b00',
    defaultColorB: '#ffd04d',
    defaultSpeed: 0.9,
    defaultScale: 1.0,
    fragment: `
void main() {
  vec2 uv = vUv;
  float t = uTime * uSpeed;
  vec2 p = vec2(uv.x * 4.2 * uScale, uv.y * 2.8 - t * 1.15);
  float n1 = fbm(p);
  float n2 = fbm(p * 2.1 + vec2(0.0, -t * 1.4));
  float heat = (1.0 - uv.y) * 1.25 - 0.3 + (n1 * 0.65 + n2 * 0.45) - abs(uv.x - 0.5) * 0.55;
  float flame = smoothstep(0.12, 0.85, heat);
  vec3 col = mix(vec3(0.02, 0.004, 0.002), uColorA, smoothstep(0.0, 0.45, flame));
  col = mix(col, uColorB, smoothstep(0.45, 0.95, flame));
  // Rising sparks
  vec2 sp = vec2(uv.x * 16.0, uv.y * 12.0 - t * 2.5);
  vec2 sid = floor(sp);
  vec2 sf = fract(sp) - 0.5;
  float sr = hash21(sid);
  if (sr > 0.92) {
    float sd = length(sf - vec2(sin(t * 2.0 + sr * 40.0) * 0.25, 0.0));
    col += uColorB * smoothstep(0.14, 0.0, sd) * (1.0 - uv.y * 0.6);
  }
  col *= 0.95 + uBass * 0.3;
  fragColor = vec4(col, 1.0);
}`,
  },
  {
    id: 'spectrum',
    name: 'Audio Pulse',
    category: 'Audio',
    description: 'Beat-reactive radial equalizer and bass shockwaves synced to mic/video.',
    defaultColorA: '#ff6b2b',
    defaultColorB: '#38bdf8',
    defaultSpeed: 1.0,
    defaultScale: 1.0,
    fragment: `
void main() {
  float aspect = uResolution.x / max(uResolution.y, 1.0);
  vec2 p = (vUv - 0.5) * vec2(aspect, 1.0) / max(0.35, uScale);
  float r = length(p);
  float a = atan(p.y, p.x);
  float t = uTime * uSpeed;

  float barId = floor((a + 3.14159) / 6.28318 * 48.0);
  float band = abs(sin(barId * 0.45 + t * 1.4));
  float energy = 0.06 + 0.22 * (0.35 + 0.65 * sin(t * 2.5 + barId * 0.6)) * (0.55 + uBass * 1.4 + uMid * 0.8 + uBeat * 0.7);
  float barMask = smoothstep(0.06, 0.015, abs(fract((a + 3.14159) / 6.28318 * 48.0) - 0.5) - 0.28);
  float ring = step(0.18, r) * smoothstep(0.18 + energy, 0.17 + energy, r) * barMask;

  float pulseWave = exp(-abs(r - (0.18 + fract(t * 0.45) * 0.48)) * 34.0) * (0.35 + uBeat * 1.1);
  vec3 tint = mix(uColorA, uColorB, 0.5 + 0.5 * sin(a * 2.0 + t));
  vec3 col = vec3(0.008, 0.01, 0.014);
  col += tint * ring * 1.35;
  col += mix(uColorB, uColorA, 0.5) * pulseWave;
  col += uColorA * exp(-abs(r - 0.175) * 45.0) * (0.9 + uBass * 0.9);
  fragColor = vec4(col, 1.0);
}`,
  },
  {
    id: 'kaleido',
    name: 'Geometric Kaleido',
    category: 'Geometric',
    description: 'Symmetrical rotating laser facets great for sculptures & walls.',
    defaultColorA: '#f59e0b',
    defaultColorB: '#0ea5e9',
    defaultSpeed: 0.75,
    defaultScale: 1.0,
    fragment: `
void main() {
  float aspect = uResolution.x / max(uResolution.y, 1.0);
  vec2 p = (vUv - 0.5) * vec2(aspect, 1.0) * 2.6 * uScale;
  float t = uTime * uSpeed * 0.55;
  float r = length(p);
  float a = atan(p.y, p.x) + t * 0.25;
  float sides = 6.0;
  float seg = 6.2831853 / sides;
  a = abs(mod(a, seg) - seg * 0.5);
  vec2 q = vec2(cos(a), sin(a)) * r;

  vec3 col = vec3(0.01);
  for (int i = 0; i < 4; i++) {
    float fi = float(i);
    q = abs(q * rot2(0.45 + t * 0.18 + fi * 0.2)) - vec2(0.32 + 0.08 * sin(t + fi));
    float ring = abs(length(q) - 0.22) + abs(q.x * q.y) * 0.4;
    float line = exp(-ring * (18.0 + uBass * 6.0));
    col += mix(uColorA, uColorB, fi / 3.0) * line * (0.65 + uBeat * 0.35);
  }
  fragColor = vec4(col, 1.0);
}`,
  },
  {
    id: 'rain',
    name: 'Rain on Glass',
    category: 'Nature',
    description: 'Atmospheric bokeh and sliding window droplets for indoor moods.',
    defaultColorA: '#38bdf8',
    defaultColorB: '#ff8844',
    defaultSpeed: 0.85,
    defaultScale: 1.0,
    fragment: `
void main() {
  vec2 uv = vUv;
  float t = uTime * uSpeed;
  // Soft warm/cool night city bokeh background
  vec3 bg = mix(vec3(0.015, 0.03, 0.055), uColorA * 0.22, 1.0 - uv.y);
  for (int i = 0; i < 8; i++) {
    float fi = float(i);
    vec2 bp = vec2(fract(fi * 0.37 + 0.12), fract(fi * 0.61 + 0.15));
    float bd = length((uv - bp) * vec2(1.77, 1.0));
    vec3 bc = mod(fi, 2.0) < 0.5 ? uColorB : uColorA;
    bg += bc * smoothstep(0.18, 0.05, bd) * (0.28 + 0.12 * sin(t + fi));
  }
  // Rain streaks
  vec2 ruv = vec2(uv.x * 26.0 * uScale, uv.y * 4.5);
  vec2 colId = floor(ruv);
  float rnd = hash21(vec2(colId.x, 7.1));
  vec2 f = fract(ruv);
  float yDrop = fract(f.y + t * (0.45 + rnd * 0.55) + rnd * 5.0);
  float xWobble = 0.5 + 0.12 * sin(ruv.y * 4.0 + rnd * 20.0);
  float drop = smoothstep(0.16, 0.03, abs(f.x - xWobble)) * smoothstep(0.32, 0.04, yDrop) * step(0.18, rnd);
  float head = smoothstep(0.12, 0.02, length(vec2(f.x - xWobble, (yDrop - 0.04) * 0.7))) * step(0.18, rnd);

  vec3 col = bg + uColorA * drop * 0.55 + vec3(0.95) * head * 0.85;
  fragColor = vec4(col, 1.0);
}`,
  },
  {
    id: 'fireworks',
    name: 'NYE Fireworks',
    category: 'Laser Filter',
    description: 'Pure-black triple-laser starburst fireworks bursting in real time.',
    defaultColorA: '#ffbf3f',
    defaultColorB: '#ff4d2e',
    defaultSpeed: 1.0,
    defaultScale: 1.0,
    fragment: `
void main() {
  float aspect = uResolution.x / max(uResolution.y, 1.0);
  vec2 uv = (vUv - 0.5) * vec2(aspect, 1.0) / max(0.45, uScale * 0.9);
  vec3 col = vec3(0.0);
  float t = uTime * uSpeed * 0.75;

  for (int b = 0; b < 5; b++) {
    float fb = float(b);
    float cycle = t + fb * 0.63;
    float idx = floor(cycle);
    float age = fract(cycle);
    float rx = (hash21(vec2(idx, fb * 3.1)) - 0.5) * 1.15;
    float ry = (hash21(vec2(idx + 9.2, fb * 5.7)) - 0.35) * 0.62;
    vec2 center = vec2(rx, ry);
    float radius = age * (0.42 + 0.14 * hash21(vec2(idx, fb + 11.0))) * (1.0 + uBass * 0.25);
    vec3 tint = mix(uColorA, uColorB, hash21(vec2(idx + 2.7, fb)));
    if (mod(idx + fb, 3.0) < 0.9) tint = mix(tint, vec3(0.45, 0.92, 1.0), 0.6);

    float fade = pow(1.0 - age, 1.65) * smoothstep(0.0, 0.08, age);
    for (int s = 0; s < 28; s++) {
      float fs = float(s);
      float ang = (fs / 28.0) * 6.2831853 + hash21(vec2(fs, idx)) * 0.2;
      float speedMul = 0.65 + 0.55 * hash21(vec2(fs * 2.1, fb + idx));
      vec2 dir = vec2(cos(ang), sin(ang));
      vec2 sparkPos = center + dir * radius * speedMul - vec2(0.0, age * age * 0.16);
      float d = length(uv - sparkPos);
      float spark = 0.0028 / max(d * d + 0.00018, 0.00018);
      col += tint * spark * 0.028 * fade * (1.0 + uBeat * 0.5);
    }
    // Flash core on launch pop
    float pop = exp(-age * 16.0) * exp(-length(uv - center) * 9.0);
    col += vec3(1.0, 0.95, 0.85) * pop * 0.8;
  }
  fragColor = vec4(col, 1.0);
}`,
  },
  {
    id: 'champagne',
    name: 'Gold Champagne',
    category: 'Ambient',
    description: 'Shimmering golden effervescent bubbles and warm bokeh for NYE celebrations.',
    defaultColorA: '#ffd25a',
    defaultColorB: '#ff6b2b',
    defaultSpeed: 0.75,
    defaultScale: 1.0,
    fragment: `
void main() {
  float aspect = uResolution.x / max(uResolution.y, 1.0);
  vec2 uv = (vUv - 0.5) * vec2(aspect, 1.0) * uScale;
  float t = uTime * uSpeed * 0.45;
  vec3 col = mix(vec3(0.025, 0.015, 0.005), uColorB * 0.18, 1.0 - vUv.y);
  // Sweeping gold diagonal light beam
  float beam = exp(-abs(uv.x * 0.65 - uv.y * 0.55 + sin(t) * 0.35) * 4.5);
  col += mix(uColorA, uColorB, 0.35) * beam * 0.25;

  for (int layer = 0; layer < 3; layer++) {
    float fl = float(layer) + 1.0;
    vec2 p = vec2(uv.x * (5.0 + fl * 3.0), uv.y * (5.0 + fl * 3.0) - t * (1.2 + fl * 0.5));
    vec2 id = floor(p);
    vec2 f = fract(p) - 0.5;
    float rnd = hash21(id + fl * 17.0);
    if (rnd > 0.68) {
      float wobble = sin(t * 2.5 + rnd * 30.0) * 0.18;
      float d = length(f - vec2(wobble, 0.0));
      float size = 0.08 + 0.12 * fract(rnd * 7.3);
      float bubble = smoothstep(size, size * 0.2, d);
      float rim = smoothstep(size, size * 0.75, d) * smoothstep(size * 0.45, size * 0.75, d);
      vec3 bc = mix(uColorA, vec3(1.0, 0.98, 0.88), fract(rnd * 3.7));
      col += bc * (bubble * 0.38 + rim * 0.75) * (0.8 + uBass * 0.45);
    }
  }
  fragColor = vec4(col, 1.0);
}`,
  },
  {
    id: 'bricks',
    name: 'Neon Bricks',
    category: 'Texture',
    description: 'Architectural glowing masonry mortar & breathing brick wall texture.',
    defaultColorA: '#ff6b2b',
    defaultColorB: '#22d3ee',
    defaultSpeed: 0.75,
    defaultScale: 1.0,
    fragment: `
void main() {
  vec2 uv = vUv * vec2(6.0, 10.0) * uScale;
  float row = floor(uv.y);
  uv.x += mod(row, 2.0) * 0.5;
  vec2 id = floor(uv);
  vec2 f = fract(uv);
  float t = uTime * uSpeed;

  float mortar = smoothstep(0.055, 0.015, min(f.x, 1.0 - f.x)) + smoothstep(0.08, 0.02, min(f.y, 1.0 - f.y));
  mortar = clamp(mortar, 0.0, 1.0);

  float rnd = hash21(id);
  float wave = 0.5 + 0.5 * sin(t * 1.4 + id.x * 0.65 - id.y * 0.45 + rnd * 6.28);
  float brickGrain = 0.75 + 0.25 * noise(vUv * 40.0);
  vec3 brickCol = mix(vec3(0.04, 0.045, 0.06), mix(uColorA, uColorB, rnd) * 0.42, pow(wave, 2.0)) * brickGrain;
  vec3 mortarCol = mix(uColorA, uColorB, 0.5 + 0.5 * sin(t + vUv.y * 4.0)) * (0.95 + uBass * 0.9 + uBeat * 0.5);

  vec3 col = mix(brickCol, mortarCol, mortar);
  fragColor = vec4(col, 1.0);
}`,
  },
  {
    id: 'marble',
    name: 'Gold Marble',
    category: 'Texture',
    description: 'Luxury dark obsidian marble veined with shimmering flowing gold.',
    defaultColorA: '#ffd25a',
    defaultColorB: '#ff6b2b',
    defaultSpeed: 0.45,
    defaultScale: 1.0,
    fragment: `
void main() {
  vec2 p = vUv * 3.4 * uScale;
  float t = uTime * uSpeed * 0.25;
  float q = fbm(p + vec2(t * 0.3, -t * 0.2));
  float r = fbm(p + 3.2 * vec2(q) + vec2(1.7, 9.2) + t * 0.18);
  float vein = abs(sin((p.x + p.y * 0.8 + r * 3.2) * 3.14159));
  float thinVein = pow(1.0 - vein, 10.0);
  float softVein = pow(1.0 - vein, 3.0);

  vec3 stone = vec3(0.025, 0.027, 0.032) + vec3(0.07, 0.07, 0.08) * q;
  vec3 col = stone;
  col += uColorB * softVein * 0.35;
  col += mix(uColorA, vec3(1.0, 0.97, 0.86), 0.35) * thinVein * (1.35 + uBass * 0.6);
  fragColor = vec4(col, 1.0);
}`,
  },
  {
    id: 'scanlines',
    name: 'Laser Scanlines',
    category: 'Texture',
    description: 'Razor-sharp horizontal & vertical laser sweep beams for architectural edges.',
    defaultColorA: '#22d3ee',
    defaultColorB: '#ff6b2b',
    defaultSpeed: 1.0,
    defaultScale: 1.0,
    fragment: `
void main() {
  vec2 uv = vUv;
  float t = uTime * uSpeed;
  float scanY = fract(uv.y * 12.0 * uScale - t * 0.9);
  float lineH = exp(-abs(scanY - 0.5) * 28.0);
  float sweep = exp(-abs(uv.y - fract(t * 0.28)) * 18.0);
  float sweepX = exp(-abs(uv.x - fract(t * 0.21 + 0.5)) * 22.0);
  float dash = step(0.15, fract(uv.x * 16.0 * uScale + t * 0.4));

  vec3 col = vec3(0.008, 0.01, 0.015);
  col += uColorA * lineH * (0.35 + 0.65 * dash) * (0.8 + uMid * 0.7);
  col += uColorB * sweep * (1.3 + uBass * 0.8 + uBeat * 0.6);
  col += mix(uColorA, vec3(1.0), 0.4) * sweepX * 0.75;
  fragColor = vec4(col, 1.0);
}`,
  },
  {
    id: 'stainedglass',
    name: 'Stained Glass',
    category: 'Texture',
    description: 'Illuminated cathedral mosaic tiles with dark lead lines & glowing facets.',
    defaultColorA: '#ff6b2b',
    defaultColorB: '#06b6d4',
    defaultSpeed: 0.55,
    defaultScale: 1.0,
    fragment: `
void main() {
  vec2 uv = vUv * 5.5 * uScale;
  vec2 i = floor(uv);
  vec2 f = fract(uv);
  float t = uTime * uSpeed * 0.5;
  float minD = 8.0;
  float secondD = 8.0;
  vec2 bestId = vec2(0.0);

  for (int y = -1; y <= 1; y++) {
    for (int x = -1; x <= 1; x++) {
      vec2 g = vec2(float(x), float(y));
      vec2 cid = i + g;
      vec2 o = vec2(hash21(cid), hash21(cid + 19.3));
      o = 0.5 + 0.36 * sin(t + 6.2831 * o);
      float d = length(g + o - f);
      if (d < minD) {
        secondD = minD;
        minD = d;
        bestId = cid;
      } else if (d < secondD) {
        secondD = d;
      }
    }
  }
  float edge = secondD - minD;
  float lead = smoothstep(0.04, 0.09, edge);
  float rnd = hash21(bestId * 1.73);
  vec3 tint = mix(uColorA, uColorB, rnd);
  tint = mix(tint, vec3(1.0, 0.85, 0.4), step(0.78, fract(rnd * 5.3)) * 0.55);
  float glow = (0.65 + 0.35 * sin(t * 1.6 + rnd * 12.0)) * (1.0 - minD * 0.45) * (1.0 + uBass * 0.45);
  vec3 col = tint * glow * lead;
  fragColor = vec4(col, 1.0);
}`,
  },
  {
    id: 'voronoi',
    name: 'Holo Voronoi',
    category: 'Texture',
    description: 'Bio-organic glowing cellular lattice that breathes with bass energy.',
    defaultColorA: '#00f0b5',
    defaultColorB: '#ffd25a',
    defaultSpeed: 0.7,
    defaultScale: 1.0,
    fragment: `
void main() {
  vec2 uv = vUv * 6.0 * uScale;
  vec2 i = floor(uv);
  vec2 f = fract(uv);
  float t = uTime * uSpeed * 0.7;
  float d1 = 8.0;
  float d2 = 8.0;
  for (int y = -1; y <= 1; y++) {
    for (int x = -1; x <= 1; x++) {
      vec2 g = vec2(float(x), float(y));
      vec2 o = vec2(hash21(i + g), hash21(i + g + 31.7));
      o = 0.5 + 0.42 * sin(t + 6.2831 * o);
      float d = length(g + o - f);
      if (d < d1) { d2 = d1; d1 = d; }
      else if (d < d2) { d2 = d; }
    }
  }
  float ridge = exp(-(d2 - d1) * (12.0 - uBass * 3.0));
  float core = smoothstep(0.35, 0.0, d1);
  vec3 col = vec3(0.01, 0.018, 0.024);
  col += uColorA * ridge * (1.25 + uBass * 0.8 + uBeat * 0.5);
  col += uColorB * core * 0.45;
  fragColor = vec4(col, 1.0);
}`,
  },
  {
    id: 'spiral',
    name: 'Optical Spiral',
    category: 'Texture',
    description: 'Hypnotic high-contrast black & laser vortex ideal for circles and domes.',
    defaultColorA: '#ff6b2b',
    defaultColorB: '#e8eef5',
    defaultSpeed: 0.9,
    defaultScale: 1.0,
    fragment: `
void main() {
  float aspect = uResolution.x / max(uResolution.y, 1.0);
  vec2 p = (vUv - 0.5) * vec2(aspect, 1.0);
  float r = length(p);
  float a = atan(p.y, p.x);
  float t = uTime * uSpeed * 1.4;
  float arms = 6.0;
  float twist = r * 14.0 * uScale - t;
  float s = sin(a * arms + twist);
  float band = smoothstep(-0.18, 0.18, s);
  float ring = exp(-abs(fract(r * 5.0 * uScale - t * 0.25) - 0.5) * 18.0);
  vec3 col = mix(vec3(0.01), mix(uColorA, uColorB, clamp(r * 1.5, 0.0, 1.0)), band * 0.85);
  col += uColorB * ring * (0.65 + uBass * 0.6);
  fragColor = vec4(col, 1.0);
}`,
  },
];

export const DEFAULT_CUSTOM_GLSL = `// Custom Live GLSL Fragment Shader (MadMapper-style!)
// Available uniforms:
//   uTime, uResolution, uColorA, uColorB, uSpeed, uScale
//   uBass, uMid, uHigh, uBeat
//   vUv (0..1), helpers: noise(), fbm(), hash21(), rot2()
void main() {
  vec2 p = (vUv - 0.5) * 4.0 * uScale;
  float t = uTime * uSpeed;
  float rings = sin(length(p) * 6.0 - t * 3.0 + uBass * 2.0);
  float m = smoothstep(-0.2, 0.2, rings);
  vec3 col = mix(uColorA * 0.15, uColorB, m);
  col += uColorA * exp(-length(p) * 1.4) * (0.6 + uBeat * 0.5);
  fragColor = vec4(col, 1.0);
}`;
