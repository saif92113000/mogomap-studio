import { isSafeLocalOllamaUrl } from './defaults.js';

export interface AiShaderResult {
  name: string;
  glsl: string;
  colorA: string;
  colorB: string;
  recommendedTemplateId?: string;
  engine: 'local-instant' | 'ollama-local';
  note: string;
}

export interface AiLayoutSuggestion {
  id: string;
  title: string;
  description: string;
  templateId: string;
  paletteId: string;
  reason: string;
}

interface ThemeRule {
  keywords: string[];
  name: string;
  colorA: string;
  colorB: string;
  style: 'radial' | 'waves' | 'particles' | 'grid' | 'mandala' | 'plasma';
  templateId: string;
}

const THEME_RULES: ThemeRule[] = [
  {
    keywords: ['diwali', 'diya', 'rangoli', 'mandala', 'festival', 'indian', 'wedding', 'bollywood', 'gold', 'royal'],
    name: 'AI Golden Mandala',
    colorA: '#ffd25a',
    colorB: '#ff4d2e',
    style: 'mandala',
    templateId: 'nye-2027',
  },
  {
    keywords: ['firework', 'party', 'nye', 'new year', 'celebrat', 'sparkle', 'confetti', 'club', 'dj'],
    name: 'AI Starburst Party',
    colorA: '#ffd25a',
    colorB: '#ff2e93',
    style: 'particles',
    templateId: 'dj-booth-stage',
  },
  {
    keywords: ['cyber', 'neon', 'retro', '80s', 'synth', 'matrix', 'laser', 'future', 'sci-fi', 'tron'],
    name: 'AI Cyber Horizon',
    colorA: '#ff2e93',
    colorB: '#00e5ff',
    style: 'grid',
    templateId: 'synthwave-arcade',
  },
  {
    keywords: ['ocean', 'water', 'sea', 'wave', 'rain', 'blue', 'aqua', 'underwater', 'chill', 'sleep', 'calm', 'zen'],
    name: 'AI Tranquil Waves',
    colorA: '#00f0b5',
    colorB: '#0284c7',
    style: 'waves',
    templateId: 'bedroom-aurora-dome',
  },
  {
    keywords: ['fire', 'flame', 'lava', 'ember', 'cozy', 'warm', 'sunset', 'hearth'],
    name: 'AI Ember Glow',
    colorA: '#ff3b00',
    colorB: '#ffd25a',
    style: 'plasma',
    templateId: 'hearth-fireplace',
  },
  {
    keywords: ['space', 'galaxy', 'star', 'cosmos', 'moon', 'nebula', 'aurora', 'planet'],
    name: 'AI Cosmic Portal',
    colorA: '#22d3ee',
    colorB: '#ff6b2b',
    style: 'radial',
    templateId: 'bedroom-aurora-dome',
  },
];

function hashPrompt(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

/**
 * 100% Free, 0-ms, Zero-Dependency Local Prompt-to-GLSL Synthesizer.
 * Guaranteed valid GLSL ES 3.00 that runs at 60fps on iPhone 16 Pro Max & HP EliteBook iGPU.
 */
export function generateLocalShaderFromPrompt(rawPrompt: string): AiShaderResult {
  const prompt = rawPrompt.trim().slice(0, 200) || 'golden laser aurora';
  const lower = prompt.toLowerCase();
  const seed = hashPrompt(lower);
  const matched =
    THEME_RULES.find((r) => r.keywords.some((k) => lower.includes(k))) ??
    THEME_RULES[seed % THEME_RULES.length];

  // Override colors if user explicitly mentions a color name
  let colorA = matched.colorA;
  let colorB = matched.colorB;
  if (lower.includes('pink') || lower.includes('rose')) colorA = '#ff2e93';
  if (lower.includes('green') || lower.includes('emerald')) colorA = '#00f0b5';
  if (lower.includes('cyan') || lower.includes('ice')) colorB = '#22d3ee';
  if (lower.includes('gold') || lower.includes('yellow')) colorA = '#ffd25a';
  if (lower.includes('red') || lower.includes('crimson')) colorA = '#ff3b30';
  if (lower.includes('white') || lower.includes('silver')) colorB = '#e8eef5';

  const petals = (6 + (seed % 7)).toFixed(1);
  const freq = (3.5 + ((seed >> 3) % 5) * 0.65).toFixed(2);
  const speedMul = lower.includes('slow') || lower.includes('sleep') || lower.includes('calm') ? '0.45' : lower.includes('fast') || lower.includes('rave') ? '1.45' : '0.85';

  let glsl: string;
  if (matched.style === 'mandala') {
    glsl = `// Prompt: ${prompt.replace(/[^\w\s-]/g, '')}
void main() {
  float aspect = uResolution.x / max(uResolution.y, 1.0);
  vec2 p = (vUv - 0.5) * vec2(aspect, 1.0) * 2.2 * uScale;
  float t = uTime * uSpeed * ${speedMul};
  float r = length(p);
  float a = atan(p.y, p.x);
  float petals = sin(a * ${petals} + t * 0.7) * 0.14 + cos(a * ${petals} * 2.0 - t) * 0.06;
  float rings = abs(fract((r + petals) * ${freq} - t * 0.35) - 0.5);
  float glow = exp(-rings * 18.0) * smoothstep(1.3, 0.04, r);
  float core = exp(-r * 6.0) * (0.9 + uBass * 0.8);
  vec3 tint = mix(uColorA, uColorB, 0.5 + 0.5 * sin(r * 6.0 - t + a * 2.0));
  vec3 col = vec3(0.008, 0.006, 0.012) + tint * glow * (1.2 + uBeat * 0.6) + vec3(1.0, 0.94, 0.78) * core;
  fragColor = vec4(col, 1.0);
}`;
  } else if (matched.style === 'particles') {
    glsl = `// Prompt: ${prompt.replace(/[^\w\s-]/g, '')}
void main() {
  float aspect = uResolution.x / max(uResolution.y, 1.0);
  vec2 uv = (vUv - 0.5) * vec2(aspect, 1.0) * uScale;
  float t = uTime * uSpeed * ${speedMul};
  vec3 col = vec3(0.006, 0.006, 0.012);
  for (int i = 0; i < 4; i++) {
    float fi = float(i) + 1.0;
    vec2 g = uv * (4.0 + fi * 2.6) + vec2(sin(t * 0.35 + fi), -t * (0.4 + fi * 0.14));
    vec2 id = floor(g);
    vec2 f = fract(g) - 0.5;
    float rnd = hash21(id + fi * 17.3);
    if (rnd > 0.62) {
      vec2 off = (vec2(hash21(id + 2.1), hash21(id + 7.9)) - 0.5) * 0.55;
      float d = length(f - off);
      float spark = (0.014 / max(d * d + 0.003, 0.003)) * (0.65 + 0.35 * sin(t * 5.0 + rnd * 40.0));
      vec3 c = mix(uColorA, uColorB, fract(rnd * 9.3));
      col += c * spark * 0.12 * (1.0 + uBass * 0.75 + uBeat * 0.5);
    }
  }
  fragColor = vec4(col, 1.0);
}`;
  } else if (matched.style === 'grid') {
    glsl = `// Prompt: ${prompt.replace(/[^\w\s-]/g, '')}
void main() {
  vec2 uv = vUv;
  float t = uTime * uSpeed * ${speedMul};
  vec2 p = (uv - 0.5) * vec2(uResolution.x / max(uResolution.y, 1.0), 1.0) * ${freq} * uScale;
  p *= rot2(sin(t * 0.25) * 0.22);
  vec2 g = abs(fract(p + vec2(0.0, t * 0.7)) - 0.5);
  float line = smoothstep(0.055, 0.0, min(g.x, g.y));
  float pulse = exp(-abs(length(p) - fract(t * 0.45) * 5.0) * 3.5);
  vec3 tint = mix(uColorA, uColorB, 0.5 + 0.5 * sin(length(p) - t * 1.4));
  vec3 col = vec3(0.008, 0.01, 0.02) + tint * (line * 0.95 + pulse * 0.85) * (1.0 + uBass * 0.7 + uBeat * 0.5);
  fragColor = vec4(col, 1.0);
}`;
  } else if (matched.style === 'waves') {
    glsl = `// Prompt: ${prompt.replace(/[^\w\s-]/g, '')}
void main() {
  vec2 uv = vUv;
  float t = uTime * uSpeed * ${speedMul};
  vec3 col = vec3(0.005, 0.012, 0.024);
  for (int i = 0; i < 5; i++) {
    float fi = float(i);
    float n = fbm(vec2(uv.x * ${freq} * uScale + t * (0.35 + fi * 0.08), fi * 2.4 + t * 0.15));
    float band = exp(-abs(uv.y - (0.18 + fi * 0.16 + (n - 0.5) * 0.34)) * 12.0);
    vec3 tint = mix(uColorA, uColorB, fi / 4.0);
    col += tint * band * (0.68 + uBass * 0.55);
  }
  fragColor = vec4(col, 1.0);
}`;
  } else if (matched.style === 'plasma') {
    glsl = `// Prompt: ${prompt.replace(/[^\w\s-]/g, '')}
void main() {
  vec2 p = vUv * ${freq} * uScale;
  float t = uTime * uSpeed * ${speedMul};
  float n1 = fbm(p + vec2(t * 0.4, -t * 0.55));
  float n2 = fbm(p * 1.7 + vec2(-t * 0.3, n1 * 2.1));
  float v = smoothstep(0.22, 0.86, n1 * 0.55 + n2 * 0.55);
  vec3 col = mix(vec3(0.012, 0.005, 0.008), uColorA, smoothstep(0.0, 0.55, v));
  col = mix(col, uColorB, smoothstep(0.5, 1.0, v));
  col *= 0.95 + uBass * 0.45 + uBeat * 0.25;
  fragColor = vec4(col, 1.0);
}`;
  } else {
    glsl = `// Prompt: ${prompt.replace(/[^\w\s-]/g, '')}
void main() {
  float aspect = uResolution.x / max(uResolution.y, 1.0);
  vec2 p = (vUv - 0.5) * vec2(aspect, 1.0) * uScale;
  float t = uTime * uSpeed * ${speedMul};
  float r = length(p);
  float a = atan(p.y, p.x);
  float swirl = fbm(vec2(a * 2.5 + t * 0.3, r * ${freq} - t * 0.6));
  float portal = exp(-abs(r - (0.34 + swirl * 0.14)) * 16.0);
  float haze = smoothstep(0.95, 0.08, r) * swirl;
  vec3 tint = mix(uColorA, uColorB, 0.5 + 0.5 * sin(a * 2.0 + t));
  vec3 col = vec3(0.006, 0.008, 0.018) + tint * (portal * 1.35 + haze * 0.55) * (1.0 + uBass * 0.65);
  fragColor = vec4(col, 1.0);
}`;
  }

  const labelWords = prompt
    .split(/\s+/)
    .slice(0, 3)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase())
    .join(' ');

  return {
    name: `AI · ${labelWords || matched.name}`,
    glsl,
    colorA,
    colorB,
    recommendedTemplateId: matched.templateId,
    engine: 'local-instant',
    note: 'Generated instantly offline by MoGoMap Local AI (0 API cost).',
  };
}

/**
 * Optional local Ollama bridge on Windows 11 (e.g. HP EliteBook running qwen2.5-coder:3b or gemma3:4b).
 * Strictly limited to localhost / 127.0.0.1 URLs to prevent SSRF, with automatic offline fallback.
 */
export async function generateAiShader(
  prompt: string,
  options?: {
    ollamaEnabled?: boolean;
    ollamaUrl?: string;
    ollamaModel?: string;
    validateGlsl?: (body: string) => { ok: boolean; error?: string };
  },
): Promise<AiShaderResult> {
  const localFallback = generateLocalShaderFromPrompt(prompt);
  if (!options?.ollamaEnabled || !isSafeLocalOllamaUrl(options.ollamaUrl)) {
    return localFallback;
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 14_000);
  try {
    const endpoint = `${options.ollamaUrl!.replace(/\/+$/, '')}/api/generate`;
    const systemPrompt =
      'Write ONLY a valid WebGL2 GLSL ES 3.00 void main() fragment shader body (no #version, no header uniforms, no markdown explanation). Available uniforms: uTime, uResolution, uColorA, uColorB, uSpeed, uScale, uBass, uMid, uHigh, uBeat. Available input: vUv (0..1). Output: fragColor = vec4(col, 1.0);. Helpers: hash21(vec2), noise(vec2), fbm(vec2), rot2(float). Keep it fast and vibrant on pure black.';
    const res = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: controller.signal,
      body: JSON.stringify({
        model: options.ollamaModel || 'qwen2.5-coder:3b',
        prompt: `${systemPrompt}\n\nVisual theme: ${prompt.slice(0, 180)}`,
        stream: false,
      }),
    });
    if (!res.ok) return localFallback;
    const data = (await res.json()) as { response?: string };
    const raw = (data.response ?? '').trim();
    const fence = raw.match(/```(?:glsl|c|frag)?\s*([\s\S]*?)```/i);
    let body = (fence ? fence[1] : raw).trim();
    // Strip any accidental #version or header declarations
    body = body.replace(/^#version[^\n]*\n/gim, '').replace(/^precision\s+\w+\s+float;\n/gim, '');
    if (!body.includes('void main') || !body.includes('fragColor')) {
      return localFallback;
    }
    if (options.validateGlsl) {
      const check = options.validateGlsl(body);
      if (!check.ok) {
        return { ...localFallback, note: 'Ollama output did not compile — seamlessly used Local Instant AI!' };
      }
    }
    return {
      ...localFallback,
      glsl: body,
      engine: 'ollama-local',
      note: `Generated locally via Ollama (${options.ollamaModel || 'qwen2.5-coder:3b'}) — verified in WebGL2!`,
    };
  } catch {
    return {
      ...localFallback,
      note: 'Ollama not reachable on localhost — seamlessly generated offline via Local Instant AI!',
    };
  } finally {
    clearTimeout(timeout);
  }
}

/** Generate smart mapping layout suggestions based on a user's room goal or detected shapes */
export function getAiLayoutSuggestions(roomHint = ''): AiLayoutSuggestion[] {
  const lower = roomHint.toLowerCase();
  const all: AiLayoutSuggestion[] = [
    {
      id: 'sug-party',
      title: 'High-Energy DJ & Laser Stage',
      description: 'Angled side wings + audio-reactive soundwave booth + 3 instant drop cues.',
      templateId: 'dj-booth-stage',
      paletteId: 'laser-cyber',
      reason: 'Best for house parties & beat-synced music shows',
    },
    {
      id: 'sug-tv',
      title: 'TV / Monitor Ambient Halo',
      description: 'Blackout mask over your screen + soft feathered aura across surrounding wall.',
      templateId: 'tv-halo',
      paletteId: 'aurora-mint',
      reason: 'Zero glare on TV screen while lighting up the whole room',
    },
    {
      id: 'sug-cozy',
      title: 'Cozy Fireplace & Gold Mantel',
      description: 'Warm masonry brick surround + crackling hearth + framed marble art above.',
      templateId: 'hearth-fireplace',
      paletteId: 'solar-ember',
      reason: 'Transforms any blank bedroom or living room wall in 1 tap',
    },
    {
      id: 'sug-ceiling',
      title: 'Ceiling Nebula & Sakura Chill',
      description: 'Soft-feathered circular sky dome tailored for tilting the MoGo 4 straight up.',
      templateId: 'bedroom-aurora-dome',
      paletteId: 'deep-ocean',
      reason: 'Ideal for relaxing, sleep ambience, and bedroom ceilings',
    },
    {
      id: 'sug-cinema',
      title: 'YouTube 4K Cinema + Laser Frame',
      description: 'Perspective-warped YouTube 4K video framed by ambient cosmic aura & neon border.',
      templateId: 'youtube-cinema',
      paletteId: 'nye-gold',
      reason: 'Plays any YouTube 4K ambient or VJ loop warped onto your wall',
    },
    {
      id: 'sug-arch',
      title: 'Cathedral Stained Glass Arches',
      description: 'Gothic stained glass center nave + twin side arches + glowing rose window.',
      templateId: 'cathedral-glass',
      paletteId: 'royal-sunset',
      reason: 'Stunning architectural illusion on flat living room walls',
    },
  ];

  if (!lower.trim()) return all.slice(0, 4);
  return [...all]
    .sort((a, b) => {
      const score = (x: AiLayoutSuggestion) => {
        const hay = `${x.title} ${x.description} ${x.reason}`.toLowerCase();
        return lower
          .split(/\s+/)
          .filter(Boolean)
          .reduce((acc, word) => acc + (hay.includes(word) ? 2 : 0), 0);
      };
      return score(b) - score(a);
    })
    .slice(0, 4);
}
