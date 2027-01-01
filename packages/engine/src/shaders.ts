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
uniform float uKaleido;      // 0 = off, 2..8 mirror segments
uniform float uGlitch;       // 0..1 chromatic RGB split + cyber scan tear
uniform float uScanlines;    // 0..1 Tron / Matrix CRT scanlines
uniform float uGlow;         // 0..1.5 highlight laser bloom
uniform float uStrobe;       // 0..1 rhythmic beat strobe
uniform int uInvert;         // 1 = X-Ray color inversion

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

  // Transform UV (flip, rotate, kaleidoscope mirror, crop)
  vec2 suv = clamp(uv, 0.0, 1.0);
  if (uFlipX == 1) suv.x = 1.0 - suv.x;
  if (uFlipY == 1) suv.y = 1.0 - suv.y;

  if (abs(uRotation) > 0.001) {
    vec2 c = suv - 0.5;
    float s = sin(uRotation);
    float co = cos(uRotation);
    suv = vec2(c.x * co - c.y * s, c.x * s + c.y * co) + 0.5;
  }

  // GPU Kaleidoscope Mirror FX (works on ANY shader, video, image, or artwork!)
  if (uKaleido >= 2.0) {
    vec2 kp = suv - 0.5;
    float r = length(kp);
    float ang = atan(kp.y, kp.x) + uTime * 0.14;
    float seg = 6.2831853 / floor(uKaleido);
    ang = mod(ang, seg);
    ang = abs(ang - seg * 0.5);
    suv = vec2(cos(ang), sin(ang)) * r + 0.5;
  }

  suv = uCrop.xy + suv * uCrop.zw;
  if (uInvertV == 0) {
    suv.y = 1.0 - suv.y;
  }

  // Cyberpunk Chromatic RGB Split & Scan-Tear Glitch FX
  vec4 texCol;
  if (uGlitch > 0.005) {
    float band = floor(suv.y * 28.0 + floor(uTime * 11.0));
    float tearHash = fract(sin(band * 91.7 + floor(uTime * 8.0) * 13.1) * 43758.5453);
    float tear = (tearHash > 0.82 ? (tearHash - 0.82) * 0.28 : 0.0) * uGlitch;
    float rgbOff = (0.004 + 0.018 * uGlitch) * (0.7 + 0.3 * sin(uTime * 14.0));
    vec2 guv = vec2(suv.x + tear, suv.y);
    float rC = texture(uTex, clamp(guv + vec2(rgbOff, 0.0), 0.0, 1.0)).r;
    vec4 gSample = texture(uTex, clamp(guv, 0.0, 1.0));
    float bC = texture(uTex, clamp(guv - vec2(rgbOff, 0.0), 0.0, 1.0)).b;
    texCol = vec4(rC, gSample.g, bC, gSample.a);
  } else {
    texCol = texture(uTex, clamp(suv, 0.0, 1.0));
  }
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

  // Laser Glow / Bloom highlight boost
  if (uGlow > 0.005) {
    float hi = smoothstep(0.32, 1.0, dot(col, vec3(0.299, 0.587, 0.114)));
    col += col * hi * uGlow * 0.95;
  }

  // Tron / Matrix CRT Scanlines FX
  if (uScanlines > 0.005) {
    float scan = 0.5 + 0.5 * sin(uv.y * 220.0 + uTime * 6.0);
    col *= 1.0 - uScanlines * 0.45 * (1.0 - scan);
  }

  // Rhythmic Strobe Flash FX
  if (uStrobe > 0.005) {
    float pulse = pow(0.5 + 0.5 * sin(uTime * 18.8495), 3.0);
    col *= 1.0 + pulse * uStrobe * 1.15;
  }

  // X-Ray Negative Invert FX
  if (uInvert == 1) {
    col = vec3(1.0) - clamp(col, 0.0, 1.0);
  }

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
    category: 'Cyberpunk',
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
    category: 'Psychedelic',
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
    for (int s = 0; s < 20; s++) {
      float fs = float(s);
      float ang = (fs / 20.0) * 6.2831853 + hash21(vec2(fs, idx)) * 0.25;
      float speedMul = 0.65 + 0.55 * hash21(vec2(fs * 2.1, fb + idx));
      vec2 dir = vec2(cos(ang), sin(ang));
      vec2 sparkPos = center + dir * radius * speedMul - vec2(0.0, age * age * 0.16);
      float d = length(uv - sparkPos);
      float spark = 0.0032 / max(d * d + 0.00018, 0.00018);
      col += tint * spark * 0.032 * fade * (1.0 + uBeat * 0.5);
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
    category: 'Artwork',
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
    category: 'Artwork',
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
    category: 'Psychedelic',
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
  {
    id: 'synthwave',
    name: 'Synthwave Horizon',
    category: 'Cyberpunk',
    description: '80s retrowave neon sun, silhouette mountains & glowing perspective laser highway.',
    defaultColorA: '#ff2e93',
    defaultColorB: '#00e5ff',
    defaultSpeed: 1.0,
    defaultScale: 1.0,
    fragment: `
void main() {
  vec2 uv = vUv;
  float t = uTime * uSpeed;
  float horizon = 0.48;
  vec3 col = mix(vec3(0.03, 0.008, 0.07), uColorA * 0.35, smoothstep(0.98, horizon, uv.y));
  // Stars
  float star = pow(hash21(floor(uv * vec2(210.0, 118.0))), 26.0) * smoothstep(horizon + 0.08, 0.9, uv.y);
  col += vec3(0.95, 0.92, 1.0) * star * 0.85;
  // Striped retro sun
  vec2 sp = vec2((uv.x - 0.5) * 1.75, uv.y - horizon - 0.16);
  float sunD = length(sp);
  float sunMask = smoothstep(0.245, 0.235, sunD);
  float stripes = smoothstep(0.06, 0.14, fract(uv.y * 28.0 - t * 0.35) - (horizon + 0.22 - uv.y) * 1.6);
  vec3 sunCol = mix(uColorA, vec3(1.0, 0.86, 0.32), clamp((uv.y - horizon) * 2.6, 0.0, 1.0));
  col = mix(col, sunCol, sunMask * clamp(stripes + smoothstep(horizon + 0.18, horizon + 0.32, uv.y), 0.0, 1.0));
  col += uColorA * exp(-sunD * 5.2) * (0.5 + uBass * 0.45);
  // Mountain ridge silhouette
  float ridge = horizon + 0.09 * fbm(vec2(uv.x * 5.5 + 1.2, 2.0)) * (0.35 + 0.65 * abs(uv.x - 0.5) * 2.0);
  if (uv.y >= horizon && uv.y < ridge) {
    float rim = exp(-(ridge - uv.y) * 65.0);
    col = vec3(0.02, 0.008, 0.04) + uColorB * rim * 0.85;
  }
  // Receding neon highway grid
  if (uv.y < horizon) {
    float z = 0.18 / max(horizon - uv.y, 0.006);
    float gx = abs(fract((uv.x - 0.5) * z * 2.6 * uScale) - 0.5);
    float gz = abs(fract(z * 0.5 * uScale + t * 1.3) - 0.5);
    float grid = smoothstep(0.042, 0.0, min(gx, gz));
    float fade = smoothstep(0.0, 0.32, horizon - uv.y);
    col = vec3(0.015, 0.006, 0.03) + mix(uColorB, uColorA, clamp(z * 0.07, 0.0, 1.0)) * grid * fade * (1.25 + uBass * 0.7);
  }
  col += mix(uColorA, uColorB, 0.4) * exp(-abs(uv.y - horizon) * 48.0) * (1.1 + uBeat * 0.7);
  fragColor = vec4(col, 1.0);
}`,
  },
  {
    id: 'discobeams',
    name: 'Club Laser Beams',
    category: 'Party',
    description: 'Sweeping volumetric nightclub laser beams & atmospheric concert haze.',
    defaultColorA: '#ff6b2b',
    defaultColorB: '#22d3ee',
    defaultSpeed: 1.0,
    defaultScale: 1.0,
    fragment: `
void main() {
  float aspect = uResolution.x / max(uResolution.y, 1.0);
  vec2 p = (vUv - 0.5) * vec2(aspect, 1.0);
  float t = uTime * uSpeed;
  vec3 col = vec3(0.008, 0.01, 0.018);
  float haze = 0.55 + 0.45 * fbm(vUv * 3.5 + vec2(t * 0.15, -t * 0.1));
  for (int i = 0; i < 6; i++) {
    float fi = float(i);
    vec2 origin = vec2((fi / 5.0 - 0.5) * 1.4, 0.56);
    vec2 d = p - origin;
    float ang = atan(d.y, d.x);
    float sweep = -1.5708 + sin(t * (0.9 + fi * 0.17) + fi * 1.3) * 0.78;
    float beam = exp(-abs(ang - sweep) * (24.0 / max(uScale, 0.5))) * exp(-length(d) * 0.55);
    float core = exp(-abs(ang - sweep) * 90.0) * exp(-length(d) * 0.4);
    vec3 bc = mod(fi, 2.0) < 0.5 ? uColorA : uColorB;
    col += bc * (beam * 0.75 * haze + core * 1.2) * (0.9 + uBass * 0.8 + uBeat * 0.5);
  }
  // Subtle stage floor reflection
  col += mix(uColorA, uColorB, 0.5) * smoothstep(0.18, 0.0, vUv.y) * (0.28 + uBass * 0.35);
  fragColor = vec4(col, 1.0);
}`,
  },
  {
    id: 'confetti',
    name: 'Golden Confetti',
    category: 'Party',
    description: 'Tumbling metallic celebration confetti & shimmering sparklers on pure black.',
    defaultColorA: '#ffd25a',
    defaultColorB: '#ff2e93',
    defaultSpeed: 0.9,
    defaultScale: 1.0,
    fragment: `
void main() {
  float aspect = uResolution.x / max(uResolution.y, 1.0);
  vec2 uv = (vUv - 0.5) * vec2(aspect, 1.0);
  float t = uTime * uSpeed;
  vec3 col = vec3(0.006, 0.005, 0.01);
  for (int layer = 0; layer < 3; layer++) {
    float fl = float(layer) + 1.0;
    vec2 g = vec2(uv.x * (8.0 + fl * 4.0) * uScale, (uv.y + t * (0.22 + fl * 0.1)) * (7.0 + fl * 3.0) * uScale);
    vec2 id = floor(g);
    vec2 f = fract(g) - 0.5;
    float rnd = hash21(id + fl * 23.1);
    if (rnd > 0.56) {
      float sway = sin(t * 2.2 + rnd * 40.0) * 0.24;
      vec2 q = (f - vec2(sway, 0.0)) * rot2(t * (2.0 + rnd * 3.0) + rnd * 12.0);
      float tumble = 0.25 + 0.75 * abs(cos(t * 3.5 + rnd * 25.0));
      float shape = smoothstep(0.14, 0.1, abs(q.x)) * smoothstep(0.08 * tumble + 0.02, 0.02, abs(q.y));
      vec3 c = rnd > 0.85 ? vec3(0.2, 0.9, 1.0) : mix(uColorA, uColorB, fract(rnd * 7.7));
      float glint = 0.65 + 0.55 * pow(abs(sin(t * 5.0 + rnd * 50.0)), 4.0);
      col += c * shape * glint * (1.0 + uBeat * 0.4);
    }
  }
  fragColor = vec4(col, 1.0);
}`,
  },
  {
    id: 'matrixrain',
    name: 'Cyber Matrix Rain',
    category: 'Matrix',
    description: 'Cascading digital code streams with luminous leading laser sparks.',
    defaultColorA: '#00f0b5',
    defaultColorB: '#22d3ee',
    defaultSpeed: 1.0,
    defaultScale: 1.0,
    fragment: `
void main() {
  vec2 uv = vUv;
  float t = uTime * uSpeed;
  float cols = 34.0 * uScale;
  float rows = 22.0 * uScale;
  vec2 grid = vec2(uv.x * cols, uv.y * rows);
  vec2 cid = floor(grid);
  vec2 f = fract(grid);

  float colRnd = hash21(vec2(cid.x, 4.7));
  float speed = 0.6 + colRnd * 1.4;
  float head = fract(1.0 - uv.y - t * 0.35 * speed + colRnd * 10.0);
  float trail = pow(max(0.0, 1.0 - head * 1.65), 2.4);
  float spark = smoothstep(0.06, 0.0, head);

  float glyphSeed = hash21(vec2(cid.x, cid.y + floor(t * 4.5 + colRnd * 20.0)));
  vec2 sub = floor(f * vec2(3.0, 4.0));
  float glyph = step(0.45, hash21(sub + glyphSeed * 19.3));
  float cellMask = smoothstep(0.08, 0.16, f.x) * smoothstep(0.92, 0.84, f.x) * smoothstep(0.1, 0.2, f.y) * smoothstep(0.9, 0.8, f.y);

  vec3 baseCol = mix(uColorA, uColorB, colRnd);
  vec3 col = vec3(0.004, 0.012, 0.01);
  col += baseCol * glyph * cellMask * trail * (1.2 + uBass * 0.7);
  col += vec3(0.9, 1.0, 0.96) * cellMask * spark * (1.35 + uBeat * 0.5);
  fragColor = vec4(col, 1.0);
}`,
  },
  {
    id: 'lightning',
    name: 'Tesla Lightning',
    category: 'Audio',
    description: 'High-voltage branching plasma arcs crackling across the wall to the beat.',
    defaultColorA: '#38bdf8',
    defaultColorB: '#ff6b2b',
    defaultSpeed: 1.0,
    defaultScale: 1.0,
    fragment: `
void main() {
  vec2 uv = vUv;
  float t = uTime * uSpeed;
  vec3 col = vec3(0.005, 0.008, 0.016);
  for (int i = 0; i < 4; i++) {
    float fi = float(i);
    float yCenter = 0.22 + fi * 0.19;
    float jitter = (fbm(vec2(uv.x * (5.0 + fi) * uScale + t * 2.2, fi * 7.3 + floor(t * 14.0) * 0.15)) - 0.5) * (0.28 + uBass * 0.18);
    float dist = abs(uv.y - (yCenter + jitter));
    float bolt = 0.0045 / max(dist, 0.0018);
    float halo = exp(-dist * 24.0) * 0.45;
    float flicker = 0.55 + 0.45 * sin(t * 19.0 + fi * 5.0);
    vec3 tint = mod(fi, 2.0) < 0.5 ? uColorA : uColorB;
    col += tint * (bolt * 0.22 + halo) * flicker * (0.85 + uBass * 0.8 + uBeat * 0.6);
    col += vec3(1.0) * smoothstep(0.007, 0.0, dist) * 0.75 * flicker;
  }
  fragColor = vec4(col, 1.0);
}`,
  },
  {
    id: 'moltenlava',
    name: 'Molten Obsidian',
    category: 'Texture',
    description: 'Cracked dark volcanic basalt stone revealing glowing liquid magma veins.',
    defaultColorA: '#ff3b00',
    defaultColorB: '#ffd25a',
    defaultSpeed: 0.55,
    defaultScale: 1.0,
    fragment: `
void main() {
  vec2 uv = vUv * 4.5 * uScale;
  float t = uTime * uSpeed * 0.35;
  vec2 warp = vec2(fbm(uv + t * 0.2), fbm(uv + vec2(4.2, 1.7) - t * 0.18));
  float n = fbm(uv + warp * 1.4);
  float crack = 1.0 - smoothstep(0.0, 0.14, abs(n - 0.5));
  float core = 1.0 - smoothstep(0.0, 0.045, abs(n - 0.5));
  float pulse = 0.75 + 0.35 * sin(t * 3.0 + warp.x * 6.0) + uBass * 0.45;
  vec3 rock = vec3(0.03, 0.025, 0.028) * (0.6 + 0.8 * noise(uv * 5.0));
  vec3 col = rock + uColorA * crack * 1.15 * pulse + uColorB * core * 1.45 * pulse;
  fragColor = vec4(col, 1.0);
}`,
  },
  {
    id: 'crystalprism',
    name: 'Crystal Facets',
    category: 'Texture',
    description: 'Iridescent diamond geometric facets catching sweeping prismatic laser light.',
    defaultColorA: '#22d3ee',
    defaultColorB: '#ff6b2b',
    defaultSpeed: 0.7,
    defaultScale: 1.0,
    fragment: `
void main() {
  vec2 uv = vUv * 5.0 * uScale;
  float t = uTime * uSpeed * 0.55;
  vec2 i = floor(uv);
  vec2 f = fract(uv);
  float d1 = 8.0;
  float d2 = 8.0;
  vec2 idBest = vec2(0.0);
  vec2 diffBest = vec2(0.0);
  for (int y = -1; y <= 1; y++) {
    for (int x = -1; x <= 1; x++) {
      vec2 g = vec2(float(x), float(y));
      vec2 o = 0.5 + 0.38 * sin(t * 0.6 + 6.2831 * vec2(hash21(i + g), hash21(i + g + 13.7)));
      vec2 diff = g + o - f;
      float d = length(diff);
      if (d < d1) { d2 = d1; d1 = d; idBest = i + g; diffBest = diff; }
      else if (d < d2) { d2 = d; }
    }
  }
  float facetEdge = exp(-(d2 - d1) * 28.0);
  vec2 lightDir = vec2(cos(t), sin(t * 0.7));
  float spec = pow(max(0.0, dot(normalize(diffBest + 0.001), lightDir)), 3.0);
  float rnd = hash21(idBest * 2.17);
  vec3 tint = mix(uColorA, uColorB, 0.5 + 0.5 * sin(rnd * 6.28 + t));
  vec3 col = tint * (0.16 + 0.55 * spec + 0.25 * (1.0 - d1)) * (1.0 + uBass * 0.4);
  col += mix(vec3(1.0), tint, 0.35) * facetEdge * (0.9 + uBeat * 0.5);
  fragColor = vec4(col, 1.0);
}`,
  },
  {
    id: 'sakura',
    name: 'Sakura Night Mist',
    category: 'Nature',
    description: 'Drifting luminous cherry blossom petals gliding through tranquil night mist.',
    defaultColorA: '#ff7eb6',
    defaultColorB: '#ffd25a',
    defaultSpeed: 0.7,
    defaultScale: 1.0,
    fragment: `
void main() {
  float aspect = uResolution.x / max(uResolution.y, 1.0);
  vec2 uv = (vUv - 0.5) * vec2(aspect, 1.0);
  float t = uTime * uSpeed * 0.55;
  float mist = fbm(vUv * 3.0 + vec2(t * 0.2, 0.0));
  vec3 col = mix(vec3(0.02, 0.014, 0.035), uColorA * 0.22, mist * (1.0 - vUv.y * 0.4));
  // Soft moon glow
  col += uColorB * exp(-length(uv - vec2(0.32, 0.22)) * 3.8) * 0.45;
  for (int layer = 0; layer < 3; layer++) {
    float fl = float(layer) + 1.0;
    vec2 g = vec2((uv.x - t * (0.18 + fl * 0.06)) * (5.5 + fl * 2.5) * uScale, (uv.y + t * (0.14 + fl * 0.05)) * (5.0 + fl * 2.0) * uScale);
    vec2 id = floor(g);
    vec2 f = fract(g) - 0.5;
    float rnd = hash21(id + fl * 19.0);
    if (rnd > 0.62) {
      vec2 q = (f - vec2(sin(t * 1.8 + rnd * 20.0) * 0.2, cos(t * 1.4 + rnd * 15.0) * 0.12)) * rot2(t * 1.5 + rnd * 10.0);
      float petal = smoothstep(0.14, 0.04, length(vec2(q.x * 1.0, q.y * 1.8)));
      vec3 pc = mix(uColorA, vec3(1.0, 0.92, 0.96), fract(rnd * 5.1));
      col += pc * petal * (0.75 + 0.25 * sin(t * 3.0 + rnd * 30.0));
    }
  }
  fragColor = vec4(col, 1.0);
}`,
  },
  {
    id: 'deepocean',
    name: 'Bioluminescent Reef',
    category: 'Nature',
    description: 'Deep sapphire ocean currents & floating bioluminescent jelly-light orbs.',
    defaultColorA: '#00f0b5',
    defaultColorB: '#0284c7',
    defaultSpeed: 0.65,
    defaultScale: 1.0,
    fragment: `
void main() {
  float aspect = uResolution.x / max(uResolution.y, 1.0);
  vec2 uv = (vUv - 0.5) * vec2(aspect, 1.0);
  float t = uTime * uSpeed * 0.45;
  float rays = pow(0.5 + 0.5 * sin(vUv.x * 11.0 + fbm(vUv * 3.0 + t * 0.3) * 4.0), 4.0) * smoothstep(0.0, 0.95, vUv.y);
  vec3 col = mix(vec3(0.004, 0.02, 0.045), uColorB * 0.42, vUv.y) + uColorB * rays * 0.32;
  for (int i = 0; i < 7; i++) {
    float fi = float(i);
    vec2 pos = vec2(sin(t * (0.5 + fi * 0.09) + fi * 2.1) * 0.68, fract(fi * 0.21 + t * 0.08) * 1.2 - 0.6);
    float d = length((uv - pos) * vec2(1.0, 1.25));
    float bell = exp(-d * (8.5 / max(uScale, 0.5)));
    float rim = exp(-abs(d - 0.09) * 35.0) * smoothstep(-0.02, 0.05, uv.y - pos.y);
    vec3 jc = mod(fi, 2.0) < 0.5 ? uColorA : mix(uColorA, vec3(0.7, 0.95, 1.0), 0.5);
    col += jc * (bell * 0.55 + rim * 0.9) * (0.85 + uBass * 0.5);
  }
  fragColor = vec4(col, 1.0);
}`,
  },
  {
    id: 'eschergrid',
    name: '3D Optical Cubes',
    category: 'Texture',
    description: 'Architectural isometric 3D tumbling cube illusion crafted for walls & boxes.',
    defaultColorA: '#ff6b2b',
    defaultColorB: '#22d3ee',
    defaultSpeed: 0.75,
    defaultScale: 1.0,
    fragment: `
void main() {
  float aspect = uResolution.x / max(uResolution.y, 1.0);
  vec2 p = (vUv - 0.5) * vec2(aspect, 1.0) * 6.0 * uScale;
  float t = uTime * uSpeed * 0.8;
  // Hexagonal isometric tiling
  vec2 r = vec2(1.0, 1.7320508);
  vec2 h = r * 0.5;
  vec2 a = mod(p, r) - h;
  vec2 b = mod(p - h, r) - h;
  vec2 gv = dot(a, a) < dot(b, b) ? a : b;
  vec2 id = p - gv;
  float ang = atan(gv.y, gv.x);
  float wave = 0.5 + 0.5 * sin(length(id) * 0.9 - t * 2.2 + uBass * 1.5);
  vec3 faceCol;
  if (ang > 0.5236 && ang <= 2.618) {
    faceCol = mix(uColorA, vec3(1.0, 0.95, 0.85), 0.25) * (0.45 + 0.55 * wave);
  } else if (ang > -1.5708 && ang <= 0.5236) {
    faceCol = uColorB * (0.3 + 0.55 * (1.0 - wave));
  } else {
    faceCol = mix(uColorA, uColorB, 0.5) * (0.14 + 0.25 * wave);
  }
  // Crisp laser edges between cube faces
  float hexD = max(abs(gv.x), dot(abs(gv), normalize(vec2(1.0, 1.73205))));
  float border = smoothstep(0.46, 0.5, hexD);
  vec3 col = faceCol + mix(uColorA, uColorB, wave) * border * (0.85 + uBeat * 0.6);
  fragColor = vec4(col, 1.0);
}`,
  },
  {
    id: 'hypnowaves',
    name: 'Soundwave Ribbons',
    category: 'Audio',
    description: 'Glowing silk oscilloscope waves dancing smoothly to music or Tap-BPM.',
    defaultColorA: '#ff6b2b',
    defaultColorB: '#22d3ee',
    defaultSpeed: 1.0,
    defaultScale: 1.0,
    fragment: `
void main() {
  vec2 uv = vUv;
  float t = uTime * uSpeed;
  vec3 col = vec3(0.006, 0.008, 0.015);
  float amp = 0.14 + uBass * 0.22 + uMid * 0.1 + uBeat * 0.08;
  for (int i = 0; i < 6; i++) {
    float fi = float(i);
    float yOff = 0.5 + sin(uv.x * (4.0 + fi * 1.1) * uScale + t * (1.4 + fi * 0.25) + fi * 0.9) * amp * (0.5 + 0.5 * sin(uv.x * 3.14159));
    float d = abs(uv.y - yOff);
    float line = 0.004 / max(d, 0.0016);
    vec3 tint = mix(uColorA, uColorB, fi / 5.0);
    col += tint * (line * 0.18 + exp(-d * 18.0) * 0.28);
  }
  fragColor = vec4(col, 1.0);
}`,
  },
  {
    id: 'nebula',
    name: 'Cosmic Nebula',
    category: 'Ambient',
    description: 'Volumetric deep-space gas clouds & jewel starfields ideal for ceilings.',
    defaultColorA: '#22d3ee',
    defaultColorB: '#ff4d6d',
    defaultSpeed: 0.45,
    defaultScale: 1.0,
    fragment: `
void main() {
  float aspect = uResolution.x / max(uResolution.y, 1.0);
  vec2 uv = (vUv - 0.5) * vec2(aspect, 1.0) * 2.1 * uScale;
  float t = uTime * uSpeed * 0.22;
  vec2 q = vec2(fbm(uv + vec2(t, -t * 0.6)), fbm(uv + vec2(3.4, 2.1) - t * 0.4));
  float n1 = fbm(uv + 2.2 * q + t * 0.15);
  float n2 = fbm(uv * 1.8 - 1.8 * q - t * 0.1);
  vec3 col = vec3(0.006, 0.007, 0.018);
  col += uColorB * smoothstep(0.32, 0.88, n1) * 0.72;
  col += uColorA * smoothstep(0.42, 0.92, n2) * 0.85;
  col += vec3(1.0, 0.95, 0.88) * pow(smoothstep(0.62, 0.98, n1 * n2 * 1.6), 2.0) * 0.9;
  float star = pow(hash21(floor(vUv * vec2(260.0, 146.0))), 26.0) * (0.55 + 0.45 * sin(uTime * 2.8 + vUv.x * 60.0));
  col += vec3(0.95, 0.98, 1.0) * star * 1.1;
  col *= 0.95 + uBass * 0.3;
  fragColor = vec4(col, 1.0);
}`,
  },
  {
    id: 'tronlegacy',
    name: 'Tron Legacy Grid',
    category: 'Tron',
    description: 'Iconic infinite glowing cyan/orange Tron floor grid with light-cycle laser trails.',
    defaultColorA: '#00f0ff',
    defaultColorB: '#ff6a00',
    defaultSpeed: 1.0,
    defaultScale: 1.0,
    fragment: `
void main() {
  vec2 uv = vUv;
  float t = uTime * uSpeed;
  float horizon = 0.48;
  vec3 col = vec3(0.005, 0.012, 0.025);

  // Upper digital sky with Tron horizon portal ring
  if (uv.y < horizon) {
    vec2 sp = vec2((uv.x - 0.5) * (uResolution.x / max(uResolution.y, 1.0)), (horizon - uv.y));
    float d = length(sp - vec2(0.0, 0.14));
    float ring = exp(-abs(d - 0.16) * 42.0) * (1.0 + uBass * 0.65);
    float innerRing = exp(-abs(d - 0.115) * 55.0) * 0.8;
    col += uColorA * ring * 1.2 + uColorB * innerRing;
    // Distant neon monolith skyline silhouettes
    float bx = floor(uv.x * 26.0);
    float bh = hash21(vec2(bx, 3.7)) * 0.16 + 0.02;
    if (horizon - uv.y < bh) {
      float edge = smoothstep(0.06, 0.0, abs(fract(uv.x * 26.0) - 0.5) - 0.42);
      col = vec3(0.01, 0.02, 0.04) + uColorA * edge * 0.55;
    }
  } else {
    // Perspective infinite Tron floor grid + streaking light-cycle trails
    float py = max(uv.y - horizon, 0.008);
    float z = 0.34 / py;
    float x = (uv.x - 0.5) * z * 2.4 * uScale;
    float gz = z * 1.6 - t * 2.6;
    vec2 g = abs(fract(vec2(x, gz)) - 0.5);
    float lx = 0.014 / max(g.x, 0.004);
    float lz = 0.014 / max(g.y, 0.004);
    float grid = clamp((lx + lz) * 0.16, 0.0, 1.6) * smoothstep(22.0, 1.2, z);
    // Light-cycle streaks racing forward in lanes
    float lane1 = exp(-abs(x - sin(t * 0.5) * 1.2) * 7.5) * smoothstep(0.0, 0.5, fract(gz * 0.22));
    float lane2 = exp(-abs(x + cos(t * 0.42) * 1.4) * 7.5) * smoothstep(0.0, 0.5, fract(gz * 0.22 + 0.5));
    col += uColorA * grid * (0.9 + uBass * 0.55);
    col += uColorA * lane1 * 1.35 * smoothstep(18.0, 1.0, z);
    col += uColorB * lane2 * 1.45 * smoothstep(18.0, 1.0, z);
  }
  // Glowing horizon beam
  float hGlow = exp(-abs(uv.y - horizon) * 34.0);
  col += mix(uColorA, uColorB, 0.35 + 0.35 * sin(uv.x * 6.0 - t)) * hGlow * (1.1 + uBeat * 0.6);
  fragColor = vec4(col, 1.0);
}`,
  },
  {
    id: 'trondisc',
    name: 'Tron Identity Disc',
    category: 'Tron',
    description: 'Precision rotating glowing Tron identity disc rings, data arcs & circuit core.',
    defaultColorA: '#00f0ff',
    defaultColorB: '#ff6a00',
    defaultSpeed: 1.0,
    defaultScale: 1.0,
    fragment: `
void main() {
  float aspect = uResolution.x / max(uResolution.y, 1.0);
  vec2 p = (vUv - 0.5) * vec2(aspect, 1.0) * 2.15 * uScale;
  float t = uTime * uSpeed;
  float r = length(p);
  float a = atan(p.y, p.x);
  vec3 col = vec3(0.004, 0.01, 0.02);

  // Outer energy blade ring
  float outer = exp(-abs(r - 0.78) * 32.0);
  float midRing = exp(-abs(r - 0.56) * 38.0);
  float innerRing = exp(-abs(r - 0.32) * 40.0);

  // Segmented rotating circuit arcs
  float seg1 = smoothstep(0.1, 0.35, sin(a * 6.0 + t * 2.2));
  float seg2 = smoothstep(-0.1, 0.4, cos(a * 12.0 - t * 3.1));
  float arcBand1 = exp(-abs(r - 0.67) * 26.0) * seg1;
  float arcBand2 = exp(-abs(r - 0.44) * 28.0) * seg2;

  // Radial data ticks
  float ticks = smoothstep(0.92, 0.99, cos(a * 24.0 + t)) * smoothstep(0.82, 0.78, r) * smoothstep(0.3, 0.34, r);
  float core = exp(-r * 6.5) * (0.7 + uBass * 0.9 + uBeat * 0.5);

  col += uColorA * (outer * 1.3 + arcBand1 * 1.05 + innerRing * 0.95 + ticks * 0.45) * (1.0 + uBass * 0.4);
  col += uColorB * (midRing * 0.85 + arcBand2 * 1.15) * (0.85 + uBeat * 0.65);
  col += vec3(0.85, 0.98, 1.0) * core;
  fragColor = vec4(col, 1.0);
}`,
  },
  {
    id: 'matrixcode',
    name: 'Matrix Digital Core',
    category: 'Matrix',
    description: 'Dense multi-depth cascading Matrix digital glyphs with bright leading heads.',
    defaultColorA: '#00ff66',
    defaultColorB: '#008f39',
    defaultSpeed: 1.0,
    defaultScale: 1.0,
    fragment: `
void main() {
  vec2 uv = vUv;
  float t = uTime * uSpeed;
  vec3 col = vec3(0.0, 0.015, 0.005);

  // Two parallax depths of cascading Matrix glyph columns
  for (int layer = 0; layer < 2; layer++) {
    float fl = float(layer);
    float cols = (layer == 0 ? 44.0 : 28.0) * uScale;
    float rows = (layer == 0 ? 28.0 : 18.0) * uScale;
    vec2 grid = uv * vec2(cols, rows);
    vec2 cell = floor(grid);
    vec2 f = fract(grid);

    float colRnd = hash21(vec2(cell.x + fl * 53.0, 9.17));
    float speed = (1.6 + colRnd * 3.8) * (layer == 0 ? 1.0 : 0.65);
    float head = fract(cell.y / rows - t * speed * 0.08 + colRnd * 11.0);
    float trail = pow(clamp(1.0 - head, 0.0, 1.0), 3.6);
    float brightHead = smoothstep(0.95, 1.0, 1.0 - head);

    // Procedural sharp bitmap glyph inside each cell
    float glyphTick = floor(t * (4.0 + colRnd * 8.0) + cell.y * 0.3);
    vec2 sub = floor(f * vec2(4.0, 5.0));
    float bit = step(0.46, hash21(vec2(cell.x * 13.7 + sub.x, cell.y * 19.3 + sub.y + glyphTick)));
    float pad = step(0.14, f.x) * step(f.x, 0.86) * step(0.12, f.y) * step(f.y, 0.88);
    float glyph = bit * pad;

    float weight = layer == 0 ? 1.0 : 0.48;
    vec3 bodyCol = mix(uColorB, uColorA, trail);
    col += bodyCol * glyph * trail * weight * (1.2 + uBass * 0.45);
    col += vec3(0.85, 1.0, 0.9) * glyph * brightHead * weight * (1.5 + uBeat * 0.7);
  }
  // Subtle CRT phosphor scanline sheen
  col *= 0.88 + 0.12 * sin(uv.y * 280.0);
  fragColor = vec4(col, 1.0);
}`,
  },
  {
    id: 'matrixgrid',
    name: 'Matrix Construct',
    category: 'Matrix',
    description: 'Holographic emerald wireframe architecture with laser depth scans & data pulses.',
    defaultColorA: '#00ff66',
    defaultColorB: '#00c48c',
    defaultSpeed: 0.9,
    defaultScale: 1.0,
    fragment: `
void main() {
  float aspect = uResolution.x / max(uResolution.y, 1.0);
  vec2 p = (vUv - 0.5) * vec2(aspect, 1.0) * 3.0 * uScale;
  float t = uTime * uSpeed;
  p *= rot2(sin(t * 0.25) * 0.12);
  vec2 tile = fract(p + vec2(0.0, t * 0.35)) - 0.5;
  vec2 id = floor(p + vec2(0.0, t * 0.35));

  float boxEdge = smoothstep(0.05, 0.0, abs(max(abs(tile.x), abs(tile.y)) - 0.46));
  float innerCross = smoothstep(0.025, 0.0, min(abs(tile.x), abs(tile.y))) * 0.35;
  float scanWave = exp(-abs(vUv.y - fract(t * 0.28)) * 18.0);
  float activeCell = step(0.72, hash21(id + floor(t * 2.0))) * smoothstep(0.45, 0.1, length(tile));

  vec3 col = vec3(0.002, 0.016, 0.008);
  col += uColorA * (boxEdge * 0.85 + innerCross + activeCell * 0.75) * (0.85 + uBass * 0.5);
  col += mix(uColorA, uColorB, 0.5) * scanWave * (1.2 + uBeat * 0.7);
  fragColor = vec4(col, 1.0);
}`,
  },
  {
    id: 'cybercity',
    name: 'Cyberpunk Night City',
    category: 'Cyberpunk',
    description: 'Rain-slicked futuristic neon skyline with holographic billboards & wet street glow.',
    defaultColorA: '#ff007f',
    defaultColorB: '#00f0ff',
    defaultSpeed: 0.9,
    defaultScale: 1.0,
    fragment: `
void main() {
  vec2 uv = vUv;
  float t = uTime * uSpeed;
  float streetY = 0.68;
  bool isReflect = uv.y > streetY;
  vec2 suv = uv;
  if (isReflect) {
    float ry = streetY - (uv.y - streetY) * 1.45;
    float ripple = sin(uv.y * 140.0 - t * 6.0) * 0.008;
    suv = vec2(uv.x + ripple, clamp(ry, 0.0, streetY));
  }

  // Moody cyber sky gradient
  vec3 col = mix(vec3(0.02, 0.01, 0.06), uColorA * 0.26, smoothstep(0.0, streetY, suv.y));
  col += uColorB * exp(-length((suv - vec2(0.5, 0.26)) * vec2(1.4, 2.2)) * 2.4) * 0.35;

  // Parallax neon skyscraper silhouettes with glowing windows & holo signs
  for (int layer = 0; layer < 2; layer++) {
    float fl = float(layer);
    float count = (layer == 0 ? 18.0 : 11.0) * uScale;
    float scroll = t * (layer == 0 ? 0.04 : 0.09);
    float bx = floor((suv.x + scroll) * count);
    float fx = fract((suv.x + scroll) * count);
    float bTop = (layer == 0 ? 0.22 : 0.34) + hash21(vec2(bx, 1.3 + fl * 5.0)) * 0.32;
    if (suv.y > bTop && suv.y <= streetY) {
      vec3 bCol = layer == 0 ? vec3(0.02, 0.025, 0.055) : vec3(0.012, 0.014, 0.032);
      // Lit windows grid
      vec2 win = fract(vec2(fx * 4.0, (suv.y - bTop) * 28.0));
      vec2 wid = floor(vec2(bx * 4.0 + fx * 4.0, (suv.y - bTop) * 28.0));
      float lit = step(0.58, hash21(wid + fl * 9.0)) * step(0.22, win.x) * step(win.x, 0.78) * step(0.25, win.y) * step(win.y, 0.75);
      vec3 wCol = mix(uColorB, uColorA, step(0.5, hash21(wid + 4.2)));
      // Glowing neon roof strip
      float roof = smoothstep(0.014, 0.0, suv.y - bTop);
      col = bCol + wCol * lit * 0.72 + mix(uColorA, uColorB, fl) * roof * (1.2 + uBeat * 0.5);
    }
  }

  // Flying traffic light-streaks across the skyline
  float lane = exp(-abs(suv.y - 0.52) * 55.0) * pow(0.5 + 0.5 * sin(suv.x * 16.0 - t * 5.0), 6.0);
  col += uColorB * lane * 1.4;

  // Rain streaks & glossy street reflection darkening
  float rain = pow(hash21(vec2(floor(uv.x * 110.0), floor(uv.y * 14.0 - t * 9.0))), 18.0);
  col += mix(uColorB, vec3(1.0), 0.5) * rain * 0.45;
  if (isReflect) {
    col *= 0.62 * (1.0 + uBass * 0.35);
    col += mix(uColorA, uColorB, uv.x) * exp(-abs(uv.y - streetY) * 28.0) * 0.65;
  }
  fragColor = vec4(col, 1.0);
}`,
  },
  {
    id: 'cybercircuit',
    name: 'Cyber Neural Circuit',
    category: 'Cyberpunk',
    description: 'High-voltage neon gold & cyan PCB traces pulsing with live data packets.',
    defaultColorA: '#00f0ff',
    defaultColorB: '#ff007f',
    defaultSpeed: 1.0,
    defaultScale: 1.0,
    fragment: `
void main() {
  float aspect = uResolution.x / max(uResolution.y, 1.0);
  vec2 p = (vUv - 0.5) * vec2(aspect, 1.0) * 6.0 * uScale;
  float t = uTime * uSpeed;
  vec2 id = floor(p);
  vec2 f = fract(p) - 0.5;
  float rnd = hash21(id);
  // 45-degree PCB trace routing per cell
  if (rnd > 0.5) f.x = -f.x;
  float d1 = abs(f.x + f.y - 0.5);
  float d2 = abs(f.x + f.y + 0.5);
  float d = min(d1, d2);
  float trace = smoothstep(0.065, 0.012, d);
  float via = smoothstep(0.14, 0.08, length(f)) - smoothstep(0.07, 0.04, length(f));
  float pulse = pow(0.5 + 0.5 * sin((id.x + id.y) * 0.7 - t * 3.4 + rnd * 6.28), 5.0);

  vec3 col = vec3(0.008, 0.01, 0.022);
  col += uColorA * (trace * 0.45 + via * 0.85);
  col += mix(uColorA, uColorB, 0.5 + 0.5 * sin(t + rnd * 6.0)) * trace * pulse * (1.5 + uBass * 0.9 + uBeat * 0.6);
  fragColor = vec4(col, 1.0);
}`,
  },
  {
    id: 'psychedelic',
    name: 'Psychedelic Liquid Mandala',
    category: 'Psychedelic',
    description: 'Iridescent liquid-oil chromatic vortex with hypnotic fractal symmetry.',
    defaultColorA: '#ff00e5',
    defaultColorB: '#00ffcc',
    defaultSpeed: 0.95,
    defaultScale: 1.0,
    fragment: `
void main() {
  float aspect = uResolution.x / max(uResolution.y, 1.0);
  vec2 p = (vUv - 0.5) * vec2(aspect, 1.0) * 2.4 * uScale;
  float t = uTime * uSpeed * 0.75;
  float r = length(p);
  float a = atan(p.y, p.x);

  // 7-fold liquid kaleidoscope folding
  float seg = 6.2831853 / 7.0;
  float ka = abs(mod(a + t * 0.25, seg) - seg * 0.5);
  vec2 kp = vec2(cos(ka), sin(ka)) * r;

  float w1 = sin(kp.x * 5.0 + sin(kp.y * 4.0 + t * 1.4) + t);
  float w2 = cos(kp.y * 6.0 - sin(kp.x * 5.0 - t * 1.1) + r * 4.0 - t * 1.6);
  float n = fbm(kp * 2.4 + vec2(w1, w2) * 0.55 - t * 0.35);
  float phase = w1 * 0.4 + w2 * 0.4 + n * 2.4 + t * 0.55;

  // Iridescent prism spectrum blended with user palette
  vec3 rainbow = 0.5 + 0.5 * cos(phase * 3.14159 + vec3(0.0, 2.094, 4.188));
  vec3 pal = mix(uColorA, uColorB, 0.5 + 0.5 * sin(phase * 2.0));
  vec3 col = mix(rainbow, pal, 0.38) * (0.85 + 0.45 * sin(r * 8.0 - t * 2.5));
  col *= 0.95 + uBass * 0.55 + uBeat * 0.35;
  fragColor = vec4(col, 1.0);
}`,
  },
  {
    id: 'acidtunnel',
    name: 'Psychedelic Wormhole',
    category: 'Psychedelic',
    description: 'Hyper-color infinite Möbius portal twisting and pulsing to bass & beats.',
    defaultColorA: '#ff00e5',
    defaultColorB: '#00f0ff',
    defaultSpeed: 1.0,
    defaultScale: 1.0,
    fragment: `
void main() {
  float aspect = uResolution.x / max(uResolution.y, 1.0);
  vec2 p = (vUv - 0.5) * vec2(aspect, 1.0) * 2.0 * uScale;
  float t = uTime * uSpeed;
  p += vec2(sin(t * 0.6), cos(t * 0.5)) * 0.12;
  float r = max(length(p), 0.04);
  float a = atan(p.y, p.x);

  float depth = 1.2 / r - t * 1.8;
  float twist = a * 4.0 + sin(depth * 0.9) * 1.6 + t * 0.8;
  float pat = sin(depth * 4.0 + sin(twist * 2.0)) * cos(twist * 2.0 - depth * 2.0);
  vec3 prism = 0.5 + 0.5 * cos(depth * 0.8 + pat * 2.2 + vec3(0.0, 2.1, 4.2));
  vec3 col = mix(prism, mix(uColorA, uColorB, 0.5 + 0.5 * pat), 0.35);
  col *= smoothstep(0.03, 0.32, r) * (1.0 + uBass * 0.6 + uBeat * 0.4);
  fragColor = vec4(col, 1.0);
}`,
  },
  {
    id: 'vangogh',
    name: 'Starry Night Impasto',
    category: 'Artwork',
    description: 'Living fine-art oil painting inspired by Starry Night with luminous swirling brush strokes.',
    defaultColorA: '#fbbf24',
    defaultColorB: '#1d4ed8',
    defaultSpeed: 0.45,
    defaultScale: 1.0,
    fragment: `
void main() {
  float aspect = uResolution.x / max(uResolution.y, 1.0);
  vec2 p = (vUv - 0.5) * vec2(aspect, 1.0) * 2.2 * uScale;
  float t = uTime * uSpeed * 0.45;

  // Painterly curl-like vortex swirls
  vec2 q = p;
  for (int i = 0; i < 3; i++) {
    float ang = fbm(q * 1.4 + t * 0.2) * 6.2831;
    q += vec2(cos(ang), sin(ang)) * 0.22;
  }
  float brush = fbm(q * 5.2 + vec2(t * 0.25, -t * 0.15));
  float stroke = sin(q.x * 16.0 + brush * 7.0) * 0.5 + 0.5;

  // Deep indigo canvas -> cobalt swirls -> impasto gold highlights
  vec3 night = vec3(0.03, 0.06, 0.18);
  vec3 col = mix(night, uColorB, smoothstep(0.18, 0.78, brush));
  col = mix(col, vec3(0.22, 0.55, 0.85), stroke * brush * 0.55);

  // Glowing golden crescent & painted star halos
  vec2 moonPos = vec2(0.45 * aspect, -0.25);
  float moonD = length(p - moonPos);
  float moonHalo = exp(-moonD * 3.8) * (0.8 + 0.2 * sin(moonD * 22.0 - t * 2.0));
  float star1 = exp(-length(p - vec2(-0.42, -0.18)) * 6.5) * (0.85 + 0.15 * sin(t * 3.0));
  float star2 = exp(-length(p - vec2(0.05, -0.32)) * 7.2) * (0.85 + 0.15 * cos(t * 2.4));
  col += uColorA * (moonHalo * 1.25 + (star1 + star2) * 0.95) * (1.0 + uBass * 0.3);
  fragColor = vec4(col, 1.0);
}`,
  },
  {
    id: 'kintsugi',
    name: 'Kintsugi Gold & Ink',
    category: 'Artwork',
    description: 'Fine-art flowing marble ink veins repaired with molten liquid gold kintsugi seams.',
    defaultColorA: '#ffd25a',
    defaultColorB: '#1e293b',
    defaultSpeed: 0.4,
    defaultScale: 1.0,
    fragment: `
void main() {
  float aspect = uResolution.x / max(uResolution.y, 1.0);
  vec2 p = (vUv - 0.5) * vec2(aspect, 1.0) * 2.6 * uScale;
  float t = uTime * uSpeed * 0.28;

  // Flowing ceramic ink marbling
  vec2 warp = vec2(fbm(p + t * 0.2), fbm(p + vec2(4.2, 1.9) - t * 0.18));
  float ink = fbm(p * 1.5 + warp * 1.9);

  // Sharp molten gold fracture veins (ridges of abs(fbm - 0.5))
  float crackField = fbm(p * 2.1 + warp * 1.35 + vec2(0.0, t * 0.12));
  float seam = 1.0 - smoothstep(0.0, 0.032, abs(crackField - 0.5));
  float seamGlow = exp(-abs(crackField - 0.5) * 24.0) * 0.45;
  float shimmer = 0.8 + 0.25 * sin(p.x * 9.0 + p.y * 7.0 - t * 4.0);

  vec3 porcelain = mix(vec3(0.04, 0.05, 0.09), uColorB, smoothstep(0.2, 0.85, ink));
  porcelain += vec3(0.18, 0.22, 0.3) * smoothstep(0.65, 0.95, ink) * 0.45;
  vec3 gold = mix(uColorA, vec3(1.0, 0.96, 0.82), 0.35) * shimmer * (1.1 + uBeat * 0.45);
  vec3 col = porcelain + gold * (seam * 1.35 + seamGlow);
  fragColor = vec4(col, 1.0);
}`,
  },
  {
    id: 'bauhaus',
    name: 'Bauhaus Kinetic Art',
    category: 'Artwork',
    description: 'Modernist gallery artwork with architectural geometric arcs, blocks & soft kinetic rhythm.',
    defaultColorA: '#ff6b2b',
    defaultColorB: '#38bdf8',
    defaultSpeed: 0.55,
    defaultScale: 1.0,
    fragment: `
void main() {
  float aspect = uResolution.x / max(uResolution.y, 1.0);
  vec2 uv = (vUv - 0.5) * vec2(aspect, 1.0) * 2.0 * uScale;
  float t = uTime * uSpeed * 0.55;
  vec3 col = vec3(0.06, 0.065, 0.085);

  // Subtle architectural grid hairlines
  vec2 grid = abs(fract(uv * 2.0) - 0.5);
  float line = smoothstep(0.015, 0.0, min(grid.x, grid.y));
  col += vec3(0.14, 0.16, 0.22) * line;

  // Gliding Bauhaus circle, semicircle & pillar blocks
  vec2 c1 = vec2(sin(t * 0.7) * 0.38, cos(t * 0.5) * 0.22);
  float disc = smoothstep(0.42, 0.405, length(uv - c1));
  col = mix(col, uColorA, disc * 0.92);

  vec2 c2 = vec2(-cos(t * 0.6) * 0.42, sin(t * 0.8) * 0.28);
  float ring = smoothstep(0.36, 0.345, length(uv - c2)) - smoothstep(0.22, 0.205, length(uv - c2));
  col = mix(col, uColorB, ring * 0.92);

  // Warm gold accent bar & diagonal wedge
  float bar = step(abs(uv.x - sin(t * 0.45) * 0.55), 0.12) * step(abs(uv.y), 0.65);
  col = mix(col, vec3(0.98, 0.82, 0.36), bar * 0.82);

  // Crisp graphic outline around circle
  float outline = smoothstep(0.016, 0.0, abs(length(uv - c1) - 0.48));
  col += vec3(0.96, 0.97, 1.0) * outline * (0.75 + uBeat * 0.45);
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
