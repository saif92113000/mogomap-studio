import type {
  Project,
  ProjectSettings,
  ResolutionPreset,
  Source,
  Surface,
  SurfaceFX,
  SurfaceType,
  Point,
} from './types.js';
import { createArchPolygon, subdivideQuadToMesh } from './math.js';

export const RESOLUTION_PRESETS: ResolutionPreset[] = [
  {
    label: 'XGIMI MoGo 4 Laser (1080p)',
    width: 1920,
    height: 1080,
    note: 'Native 1920×1080 • 60Hz • BT.2020 Triple Laser',
  },
  {
    label: 'HD Compact (720p)',
    width: 1280,
    height: 720,
    note: 'Best for wireless Google TV browser FPS',
  },
  {
    label: '4K Master (2160p)',
    width: 3840,
    height: 2160,
    note: 'Downscales super-crisp on 1080p HDMI',
  },
  {
    label: 'Square Stage (1:1)',
    width: 1080,
    height: 1080,
    note: 'Ceiling / tabletop square mapping',
  },
  {
    label: 'Vertical Wall (9:16)',
    width: 1080,
    height: 1920,
    note: 'Rotated projector / hallway portrait mapping',
  },
];

let idCounter = 1;
export function uid(prefix = 'id'): string {
  idCounter += 1;
  return `${prefix}_${Date.now().toString(36)}_${idCounter.toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
}

export interface ScenePalette {
  id: string;
  name: string;
  colorA: string;
  colorB: string;
  borderColor: string;
}

export const SCENE_PALETTES: ScenePalette[] = [
  { id: 'nye-gold', name: 'NYE Gold', colorA: '#ffd25a', colorB: '#ff6b2b', borderColor: '#ffd25a' },
  { id: 'laser-cyber', name: 'Laser Cyber', colorA: '#ff6b2b', colorB: '#22d3ee', borderColor: '#22d3ee' },
  { id: 'aurora-mint', name: 'Aurora', colorA: '#00f0b5', colorB: '#38bdf8', borderColor: '#00f0b5' },
  { id: 'solar-ember', name: 'Solar Ember', colorA: '#ff4d2e', colorB: '#ffb703', borderColor: '#ff6b2b' },
  { id: 'neon-rose', name: 'Neon Rose', colorA: '#ff2e93', colorB: '#00e5ff', borderColor: '#ff2e93' },
  { id: 'emerald-zen', name: 'Emerald Zen', colorA: '#10b981', colorB: '#f59e0b', borderColor: '#10b981' },
  { id: 'deep-ocean', name: 'Deep Ocean', colorA: '#0284c7', colorB: '#2dd4bf', borderColor: '#38bdf8' },
  { id: 'royal-sunset', name: 'Royal Dusk', colorA: '#f43f5e', colorB: '#fbbf24', borderColor: '#fbbf24' },
  { id: 'lunar-ice', name: 'Lunar Ice', colorA: '#e8eef5', colorB: '#60a5fa', borderColor: '#e8eef5' },
  { id: 'mono-white', name: 'Pure Laser', colorA: '#ffffff', colorB: '#94a3b8', borderColor: '#ffffff' },
  { id: 'tron-legacy', name: 'Tron Legacy', colorA: '#00f0ff', colorB: '#ff6a00', borderColor: '#00f0ff' },
  { id: 'matrix-core', name: 'Matrix Core', colorA: '#00ff66', colorB: '#008f39', borderColor: '#00ff66' },
  { id: 'cyberpunk-2077', name: 'Cyberpunk 2077', colorA: '#ff007f', colorB: '#00f0ff', borderColor: '#ff007f' },
  { id: 'psychedelic-prism', name: 'Psychedelic', colorA: '#ff00e5', colorB: '#00ffcc', borderColor: '#ff00e5' },
  { id: 'starry-gallery', name: 'Fine Art Gold', colorA: '#fbbf24', colorB: '#2563eb', borderColor: '#fbbf24' },
  { id: 'soft-pastel', name: 'Soft Pastel', colorA: '#f472b6', colorB: '#60a5fa', borderColor: '#a78bfa' },
];

export interface YouTubePreset {
  id: string;
  name: string;
  tag: string;
}

export const YOUTUBE_VJ_PRESETS: YouTubePreset[] = [
  { id: 'L_LUpnjgPso', name: '4K Cozy Fireplace 60fps', tag: 'Cozy' },
  { id: 'LXb3EKWsInQ', name: '4K Costa Rica HDR Nature', tag: '4K HDR' },
  { id: '1Of7tzR9be8', name: '4K Neon Sci-Fi Tunnel', tag: 'VJ' },
  { id: 'HCmfb2TFwb0', name: '4K Abstract Neon Loop', tag: 'Party' },
  { id: 'zWlePUUnm1o', name: '4K Northern Lights', tag: 'Chill' },
  { id: 'X1gDqQTafqY', name: '2027 Global Fireworks', tag: '2027' },
];

export function isSafeLocalOllamaUrl(url: unknown): boolean {
  if (typeof url !== 'string' || url.length === 0 || url.length > 200) return false;
  try {
    const parsed = new URL(url.trim());
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return false;
    const host = parsed.hostname.toLowerCase();
    return host === 'localhost' || host === '127.0.0.1' || host === '[::1]';
  } catch {
    return false;
  }
}

export function createDefaultFX(overrides?: Partial<SurfaceFX>): SurfaceFX {
  return {
    opacity: 1,
    brightness: 1,
    contrast: 1,
    saturation: 1,
    hue: 0,
    gamma: 1,
    speed: 1,
    scale: 1,
    colorA: '#ff6b2b',
    colorB: '#22d3ee',
    audioReactive: false,
    audioAmount: 1,
    audioTarget: 'all',
    feather: {
      top: 0,
      right: 0,
      bottom: 0,
      left: 0,
      gamma: 1.6,
    },
    crop: { x: 0, y: 0, w: 1, h: 1 },
    border: {
      enabled: false,
      width: 0.016,
      color: '#ffd25a',
      animated: true,
      intensity: 1.15,
    },
    rotation: 0,
    flipX: false,
    flipY: false,
    kaleido: 0,
    glitch: 0,
    scanlines: 0,
    glow: 0,
    strobe: 0,
    invert: false,
    ...overrides,
  };
}

export function createDefaultSettings(overrides?: Partial<ProjectSettings>): ProjectSettings {
  return {
    resolution: { width: 1920, height: 1080 },
    presetName: 'XGIMI MoGo 4 Laser (1080p)',
    bt2020Boost: true,
    blackFloorClamp: 0.025,
    masterBrightness: 1,
    blackout: false,
    masterFlash: false,
    freezeFrame: false,
    showGridOverlay: false,
    outputTestPattern: null,
    snapEnabled: true,
    snapToGrid: false,
    gridSize: 0.05,
    audioEnabled: false,
    audioGain: 1.2,
    bpmEnabled: false,
    bpm: 124,
    soloSurfaceId: null,
    backgroundColor: '#000000',
    traceImageUrl: null,
    traceOpacity: 0.45,
    showFps: false,
    autoAdvanceCues: false,
    autoAdvanceSec: 12,
    activeCueId: null,
    uiMode: 'studio',
    uiTheme: 'dark',
    aiEnabled: true,
    spatialCalibrationEnabled: true,
    autoVjEnabled: false,
    midiEnabled: true,
    gesturesEnabled: false,
    performanceProfile: 'balanced',
    ollamaEnabled: false,
    ollamaUrl: 'http://127.0.0.1:11434',
    ollamaModel: 'qwen2.5-coder:3b',
    outputSlice: 'full',
    outputEdgeBlend: 0.14,
    playlistActive: false,
    ...overrides,
  };
}

export function createSurface(
  type: SurfaceType,
  name: string,
  sourceId: string | null,
  zIndex: number,
  customPoints?: Point[],
  fxOverrides?: Partial<SurfaceFX>,
): Surface {
  let points: Point[];
  let meshCols = 4;
  let meshRows = 4;

  if (customPoints && customPoints.length >= 3) {
    points = customPoints.map((p) => ({ x: p.x, y: p.y }));
  } else if (type === 'quad' || type === 'circle') {
    points = [
      { x: 0.25, y: 0.2 },
      { x: 0.75, y: 0.2 },
      { x: 0.75, y: 0.8 },
      { x: 0.25, y: 0.8 },
    ];
  } else if (type === 'triangle') {
    points = [
      { x: 0.5, y: 0.18 },
      { x: 0.78, y: 0.78 },
      { x: 0.22, y: 0.78 },
    ];
  } else if (type === 'mesh') {
    points = subdivideQuadToMesh(
      [
        { x: 0.2, y: 0.18 },
        { x: 0.8, y: 0.18 },
        { x: 0.8, y: 0.82 },
        { x: 0.2, y: 0.82 },
      ],
      meshCols,
      meshRows,
    );
  } else if (type === 'polygon') {
    points = createArchPolygon(0.5, 0.5, 0.22, 0.18, 0.84, 12);
  } else {
    // mask
    points = [
      { x: 0.38, y: 0.32 },
      { x: 0.62, y: 0.32 },
      { x: 0.62, y: 0.68 },
      { x: 0.38, y: 0.68 },
    ];
  }

  return {
    id: uid('surf'),
    name,
    type,
    visible: true,
    locked: false,
    zIndex,
    blendMode: type === 'mask' ? 'normal' : 'normal',
    sourceId: type === 'mask' ? null : sourceId,
    points,
    meshCols,
    meshRows,
    smoothMesh: type === 'mesh',
    maskInverted: false,
    maskFeather: 0.015,
    fx: createDefaultFX(fxOverrides),
  };
}

export function createShaderSource(shaderId: string, name: string, colorA?: string, colorB?: string): Source {
  return {
    id: uid('src'),
    name,
    type: 'shader',
    shaderId,
    color: colorA,
    colorB,
  };
}

export function cloneProject(project: Project): Project {
  return JSON.parse(JSON.stringify(project)) as Project;
}

/** Resolve next midnight Jan 1 relative to current local date */
export function getNextNewYearTimestamp(): number {
  const now = new Date();
  const nextYear = now.getFullYear() + 1;
  return new Date(nextYear, 0, 1, 0, 0, 0, 0).getTime();
}

const FORBIDDEN_KEYS = new Set(['__proto__', 'constructor', 'prototype']);
const MAX_ITEMS = 200;
const MAX_POINTS = 500;
const MAX_CUSTOM_GLSL_LEN = 32_768;
const MAX_HASH_LEN = 120_000;
const VALID_SURFACE_TYPES = new Set(['quad', 'mesh', 'triangle', 'polygon', 'circle', 'mask']);
const VALID_BLEND_MODES = new Set(['normal', 'additive', 'screen', 'multiply']);
const VALID_SOURCE_TYPES = new Set([
  'shader',
  'image',
  'video',
  'youtube',
  'doodle',
  'model3d',
  'physics',
  'camera',
  'screen',
  'color',
  'test-pattern',
  'countdown',
  'text',
]);
const VALID_PHYSICS_MODES = new Set(['snow', 'rain', 'sparks', 'orbs']);
const VALID_AUDIO_TARGETS = new Set(['all', 'brightness', 'border', 'scale', 'hue']);
const VALID_MODEL3D_PRESETS = new Set(['cube', 'crystal', 'pyramid', 'torus', 'custom']);
const VALID_PERF_PROFILES = new Set(['eco', 'balanced', 'ultra']);
const VALID_OUTPUT_SLICES = new Set(['full', 'left', 'right']);

const YT_ID_RE = /^[a-zA-Z0-9_-]{11}$/;

/**
 * Strictly parse a safe 11-character YouTube video ID from any youtube.com / youtu.be URL or bare ID.
 * Returns null for any invalid or non-YouTube URL so untrusted iframe URLs can never be injected.
 */
export function extractYouTubeVideoId(input: unknown): string | null {
  if (typeof input !== 'string') return null;
  const trimmed = input.trim();
  if (!trimmed || trimmed.length > 500) return null;
  if (YT_ID_RE.test(trimmed)) return trimmed;

  // Handle pasted iOS/Android YouTube share text containing a URL alongside a title
  const urlMatch = trimmed.match(/https?:\/\/[^\s]+/i);
  const candidate = urlMatch ? urlMatch[0].replace(/[),.;]+$/, '') : trimmed;

  try {
    const url = new URL(candidate.startsWith('http') ? candidate : `https://${candidate}`);
    if (url.protocol !== 'https:' && url.protocol !== 'http:') return null;
    const host = url.hostname.toLowerCase().replace(/^www\./, '');
    if (host === 'youtu.be') {
      const id = url.pathname.split('/').filter(Boolean)[0] ?? '';
      return YT_ID_RE.test(id) ? id : null;
    }
    if (
      host === 'youtube.com' ||
      host === 'm.youtube.com' ||
      host === 'music.youtube.com' ||
      host === 'youtube-nocookie.com'
    ) {
      const v = url.searchParams.get('v');
      if (v && YT_ID_RE.test(v)) return v;
      const parts = url.pathname.split('/').filter(Boolean);
      if (
        (parts[0] === 'embed' || parts[0] === 'shorts' || parts[0] === 'live' || parts[0] === 'v') &&
        parts[1] &&
        YT_ID_RE.test(parts[1])
      ) {
        return parts[1];
      }
    }
  } catch {
    return null;
  }
  return null;
}

export function isSafeMediaUrl(url: unknown): url is string {
  if (typeof url !== 'string' || url.length === 0 || url.length > 8_000_000) return false;
  const trimmed = url.trim();
  if (trimmed.startsWith('blob:') || trimmed.startsWith('https://') || trimmed.startsWith('http://')) {
    return true;
  }
  // Allow only raster image data URLs (never text/html or SVG scripts)
  if (/^data:image\/(png|jpeg|jpg|webp|gif|bmp);base64,/i.test(trimmed)) {
    return true;
  }
  return false;
}

function finiteNum(val: unknown, fallback: number, min: number, max: number): number {
  if (typeof val !== 'number' || !Number.isFinite(val)) return fallback;
  return Math.max(min, Math.min(max, val));
}

function safeStr(val: unknown, fallback: string, maxLen = 240): string {
  if (typeof val !== 'string') return fallback;
  return val.slice(0, maxLen);
}

function safeHex(val: unknown, fallback: string): string {
  if (typeof val === 'string' && /^#[0-9a-fA-F]{3,8}$/.test(val.trim())) return val.trim();
  return fallback;
}

export function serializeProjectToJson(project: Project): string {
  // Strip ephemeral blob: URLs so exported files stay clean and portable
  const copy = cloneProject(project);
  copy.sources = copy.sources.map((s) => ({
    ...s,
    mediaUrl: s.mediaUrl?.startsWith('blob:') ? undefined : s.mediaUrl,
  }));
  if (copy.settings.traceImageUrl?.startsWith('blob:')) {
    copy.settings.traceImageUrl = null;
  }
  return JSON.stringify(copy, null, 2);
}

const VALID_TEST_PATTERNS = new Set([
  'alignment-grid',
  'mogo4-focus',
  'calibration-markers',
  'checkerboard',
  'color-bars',
  'white-field',
  'crosshair',
]);

export function parseProjectJson(json: string): Project | null {
  if (typeof json !== 'string' || json.length > 10_000_000) return null;
  try {
    const parsed = JSON.parse(json) as Partial<Project>;
    if (!parsed || typeof parsed !== 'object' || !Array.isArray(parsed.surfaces) || !Array.isArray(parsed.sources)) {
      return null;
    }

    const rawSettings = (parsed.settings && typeof parsed.settings === 'object' ? parsed.settings : {}) as Partial<ProjectSettings>;
    const resW = finiteNum(rawSettings.resolution?.width, 1920, 320, 7680);
    const resH = finiteNum(rawSettings.resolution?.height, 1080, 240, 4320);

    const settings = createDefaultSettings({
      resolution: { width: Math.round(resW), height: Math.round(resH) },
      presetName: safeStr(rawSettings.presetName, 'XGIMI MoGo 4 Laser (1080p)', 100),
      bt2020Boost: Boolean(rawSettings.bt2020Boost ?? true),
      blackFloorClamp: finiteNum(rawSettings.blackFloorClamp, 0.025, 0, 0.2),
      masterBrightness: finiteNum(rawSettings.masterBrightness, 1, 0, 2),
      blackout: Boolean(rawSettings.blackout),
      masterFlash: Boolean(rawSettings.masterFlash),
      freezeFrame: Boolean(rawSettings.freezeFrame),
      showGridOverlay: Boolean(rawSettings.showGridOverlay),
      outputTestPattern:
        typeof rawSettings.outputTestPattern === 'string' && VALID_TEST_PATTERNS.has(rawSettings.outputTestPattern)
          ? rawSettings.outputTestPattern
          : null,
      snapEnabled: Boolean(rawSettings.snapEnabled ?? true),
      snapToGrid: Boolean(rawSettings.snapToGrid),
      gridSize: finiteNum(rawSettings.gridSize, 0.05, 0.01, 0.25),
      audioEnabled: Boolean(rawSettings.audioEnabled),
      audioGain: finiteNum(rawSettings.audioGain, 1.2, 0.2, 4),
      bpmEnabled: Boolean(rawSettings.bpmEnabled),
      bpm: Math.round(finiteNum(rawSettings.bpm, 124, 50, 220)),
      soloSurfaceId: typeof rawSettings.soloSurfaceId === 'string' ? safeStr(rawSettings.soloSurfaceId, '', 80) : null,
      backgroundColor: safeHex(rawSettings.backgroundColor, '#000000'),
      traceImageUrl: isSafeMediaUrl(rawSettings.traceImageUrl) ? rawSettings.traceImageUrl : null,
      traceOpacity: finiteNum(rawSettings.traceOpacity, 0.45, 0, 1),
      showFps: Boolean(rawSettings.showFps),
      autoAdvanceCues: Boolean(rawSettings.autoAdvanceCues),
      autoAdvanceSec: Math.round(finiteNum(rawSettings.autoAdvanceSec, 12, 3, 300)),
      activeCueId: typeof rawSettings.activeCueId === 'string' ? safeStr(rawSettings.activeCueId, '', 80) : null,
      uiMode: rawSettings.uiMode === 'easy' ? 'easy' : 'studio',
      uiTheme: rawSettings.uiTheme === 'soft-aura' ? 'soft-aura' : 'dark',
      aiEnabled: rawSettings.aiEnabled !== false,
      spatialCalibrationEnabled: rawSettings.spatialCalibrationEnabled !== false,
      autoVjEnabled: Boolean(rawSettings.autoVjEnabled),
      midiEnabled: rawSettings.midiEnabled !== false,
      gesturesEnabled: Boolean(rawSettings.gesturesEnabled),
      performanceProfile:
        typeof rawSettings.performanceProfile === 'string' && VALID_PERF_PROFILES.has(rawSettings.performanceProfile)
          ? rawSettings.performanceProfile
          : 'balanced',
      ollamaEnabled: Boolean(rawSettings.ollamaEnabled),
      ollamaUrl: isSafeLocalOllamaUrl(rawSettings.ollamaUrl)
        ? String(rawSettings.ollamaUrl).trim()
        : 'http://127.0.0.1:11434',
      ollamaModel: safeStr(rawSettings.ollamaModel, 'qwen2.5-coder:3b', 80),
      outputSlice:
        typeof rawSettings.outputSlice === 'string' && VALID_OUTPUT_SLICES.has(rawSettings.outputSlice)
          ? rawSettings.outputSlice
          : 'full',
      outputEdgeBlend: finiteNum(rawSettings.outputEdgeBlend, 0.14, 0, 0.35),
      playlistActive: Boolean(rawSettings.playlistActive),
    });

    const groups: Project['groups'] = Array.isArray(parsed.groups)
      ? parsed.groups.slice(0, 60).reduce<Project['groups']>((acc, g) => {
          if (!g || typeof g !== 'object') return acc;
          acc.push({
            id: safeStr(g.id, uid('grp'), 80),
            name: safeStr(g.name, 'Group', 100),
            visible: g.visible !== false,
            locked: Boolean(g.locked),
            opacity: finiteNum(g.opacity, 1, 0, 1),
            color: safeHex(g.color, '#22d3ee'),
            collapsed: Boolean(g.collapsed),
          });
          return acc;
        }, [])
      : [];

    const sources: Source[] = parsed.sources.slice(0, MAX_ITEMS).reduce<Source[]>((acc, item) => {
      if (!item || typeof item !== 'object') return acc;
      const type = VALID_SOURCE_TYPES.has(item.type) ? item.type : 'shader';
      acc.push({
        id: safeStr(item.id, uid('src'), 80),
        name: safeStr(item.name, 'Source', 120),
        type,
        shaderId: typeof item.shaderId === 'string' ? safeStr(item.shaderId, 'aurora', 60) : undefined,
        customGlsl: typeof item.customGlsl === 'string' ? item.customGlsl.slice(0, MAX_CUSTOM_GLSL_LEN) : undefined,
        mediaUrl: isSafeMediaUrl(item.mediaUrl) ? item.mediaUrl : undefined,
        mediaKey: typeof item.mediaKey === 'string' ? safeStr(item.mediaKey, '', 120) : undefined,
        mediaName: typeof item.mediaName === 'string' ? safeStr(item.mediaName, '', 160) : undefined,
        mimeType: typeof item.mimeType === 'string' ? safeStr(item.mimeType, '', 80) : undefined,
        color: safeHex(item.color, '#ff6b2b'),
        colorB: safeHex(item.colorB, '#22d3ee'),
        gradientAngle: finiteNum(item.gradientAngle, 135, -360, 360),
        testPattern:
          typeof item.testPattern === 'string' && VALID_TEST_PATTERNS.has(item.testPattern)
            ? item.testPattern
            : undefined,
        muted: item.muted !== false,
        loop: item.loop !== false,
        playbackRate: finiteNum(item.playbackRate, 1, 0.1, 4),
        paused: Boolean(item.paused),
        facingMode: item.facingMode === 'user' ? 'user' : 'environment',
        text: typeof item.text === 'string' ? item.text.slice(0, 200) : undefined,
        subtitle: typeof item.subtitle === 'string' ? item.subtitle.slice(0, 200) : undefined,
        fontStyle: item.fontStyle === 'mono' || item.fontStyle === 'serif' ? item.fontStyle : 'display',
        textGlow: item.textGlow !== false,
        textBgTransparent: Boolean(item.textBgTransparent),
        countdownTarget: typeof item.countdownTarget === 'string' ? safeStr(item.countdownTarget, 'nye-next', 64) : undefined,
        countdownTestEndAt:
          typeof item.countdownTestEndAt === 'number' && Number.isFinite(item.countdownTestEndAt)
            ? item.countdownTestEndAt
            : null,
        countdownCelebrationText:
          typeof item.countdownCelebrationText === 'string'
            ? item.countdownCelebrationText.slice(0, 120)
            : undefined,
        youtubeVideoId: extractYouTubeVideoId(item.youtubeVideoId) ?? undefined,
        doodleStrokes: Array.isArray(item.doodleStrokes)
          ? item.doodleStrokes.slice(0, 120).map((st) => ({
              color: safeHex(st?.color, '#ffd25a'),
              width: finiteNum(st?.width, 0.012, 0.002, 0.06),
              glow: st?.glow !== false,
              points: Array.isArray(st?.points)
                ? st.points.slice(0, 400).map((pt) => ({
                    x: finiteNum(pt?.x, 0.5, 0, 1),
                    y: finiteNum(pt?.y, 0.5, 0, 1),
                  }))
                : [],
            }))
          : undefined,
        model3dPreset:
          typeof item.model3dPreset === 'string' && VALID_MODEL3D_PRESETS.has(item.model3dPreset)
            ? item.model3dPreset
            : undefined,
        model3dWireframe: Boolean(item.model3dWireframe),
        model3dAutoRotate: item.model3dAutoRotate !== false,
        model3dYaw: finiteNum(item.model3dYaw, 24, -360, 360),
        model3dPitch: finiteNum(item.model3dPitch, 18, -180, 180),
        model3dZoom: finiteNum(item.model3dZoom, 1, 0.3, 3),
        model3dData:
          item.model3dData &&
          Array.isArray(item.model3dData.vertices) &&
          Array.isArray(item.model3dData.faces)
            ? {
                vertices: item.model3dData.vertices
                  .slice(0, 12_000)
                  .map((v) => [
                    finiteNum(v?.[0], 0, -10, 10),
                    finiteNum(v?.[1], 0, -10, 10),
                    finiteNum(v?.[2], 0, -10, 10),
                  ] as [number, number, number]),
                faces: item.model3dData.faces
                  .slice(0, 12_000)
                  .map((f) =>
                    Array.isArray(f) ? f.slice(0, 4).map((idx) => Math.max(0, Math.round(finiteNum(idx, 0, 0, 11_999)))) : [],
                  )
                  .filter((f) => f.length >= 3),
              }
            : undefined,
        physicsMode:
          typeof item.physicsMode === 'string' && VALID_PHYSICS_MODES.has(item.physicsMode)
            ? item.physicsMode
            : undefined,
        physicsDensity: finiteNum(item.physicsDensity, 1, 0.2, 2),
        physicsGravity: finiteNum(item.physicsGravity, 1, 0.2, 2),
      });
      return acc;
    }, []);

    const surfaces: Surface[] = parsed.surfaces.slice(0, MAX_ITEMS).reduce<Surface[]>((acc, item, idx) => {
      if (!item || typeof item !== 'object') return acc;
      const type = VALID_SURFACE_TYPES.has(item.type) ? item.type : 'quad';
      const points = Array.isArray(item.points)
        ? item.points.slice(0, MAX_POINTS).map((p) => ({
            x: finiteNum(p?.x, 0.5, -2, 3),
            y: finiteNum(p?.y, 0.5, -2, 3),
          }))
        : [];
      if (points.length < 3) return acc;

      const rawFx = (item.fx && typeof item.fx === 'object' ? item.fx : {}) as Partial<SurfaceFX>;
      const rawFeather = (rawFx.feather && typeof rawFx.feather === 'object' ? rawFx.feather : {}) as Partial<SurfaceFX['feather']>;
      const rawCrop = (rawFx.crop && typeof rawFx.crop === 'object' ? rawFx.crop : {}) as Partial<SurfaceFX['crop']>;
      const rawBorder = (rawFx.border && typeof rawFx.border === 'object' ? rawFx.border : {}) as Partial<SurfaceFX['border']>;

      acc.push({
        id: safeStr(item.id, uid('surf'), 80),
        name: safeStr(item.name, `Surface ${idx + 1}`, 120),
        type,
        visible: item.visible !== false,
        locked: Boolean(item.locked),
        zIndex: Math.round(finiteNum(item.zIndex, idx, -1000, 1000)),
        groupId: typeof item.groupId === 'string' ? safeStr(item.groupId, '', 80) : null,
        blendMode: VALID_BLEND_MODES.has(item.blendMode) ? item.blendMode : 'normal',
        sourceId: typeof item.sourceId === 'string' ? safeStr(item.sourceId, '', 80) : null,
        points,
        meshCols: Math.round(finiteNum(item.meshCols, 4, 1, 16)),
        meshRows: Math.round(finiteNum(item.meshRows, 4, 1, 16)),
        smoothMesh: item.smoothMesh !== false,
        smoothPolygon: Boolean(item.smoothPolygon),
        bezierTension: finiteNum(item.bezierTension, 0.55, 0, 1.2),
        maskInverted: Boolean(item.maskInverted),
        maskFeather: finiteNum(item.maskFeather, 0.015, 0, 0.2),
        fx: createDefaultFX({
          opacity: finiteNum(rawFx.opacity, 1, 0, 1),
          brightness: finiteNum(rawFx.brightness, 1, 0, 3),
          contrast: finiteNum(rawFx.contrast, 1, 0, 3),
          saturation: finiteNum(rawFx.saturation, 1, 0, 3),
          hue: finiteNum(rawFx.hue, 0, -180, 180),
          gamma: finiteNum(rawFx.gamma, 1, 0.2, 4),
          speed: finiteNum(rawFx.speed, 1, 0, 5),
          scale: finiteNum(rawFx.scale, 1, 0.1, 8),
          colorA: safeHex(rawFx.colorA, '#ff6b2b'),
          colorB: safeHex(rawFx.colorB, '#22d3ee'),
          audioReactive: Boolean(rawFx.audioReactive),
          audioAmount: finiteNum(rawFx.audioAmount, 1, 0, 3),
          audioTarget:
            typeof rawFx.audioTarget === 'string' && VALID_AUDIO_TARGETS.has(rawFx.audioTarget)
              ? rawFx.audioTarget
              : 'all',
          feather: {
            top: finiteNum(rawFeather.top, 0, 0, 0.5),
            right: finiteNum(rawFeather.right, 0, 0, 0.5),
            bottom: finiteNum(rawFeather.bottom, 0, 0, 0.5),
            left: finiteNum(rawFeather.left, 0, 0, 0.5),
            gamma: finiteNum(rawFeather.gamma, 1.6, 0.2, 4),
          },
          crop: {
            x: finiteNum(rawCrop.x, 0, 0, 0.95),
            y: finiteNum(rawCrop.y, 0, 0, 0.95),
            w: finiteNum(rawCrop.w, 1, 0.05, 1),
            h: finiteNum(rawCrop.h, 1, 0.05, 1),
          },
          border: {
            enabled: Boolean(rawBorder.enabled),
            width: finiteNum(rawBorder.width, 0.016, 0.002, 0.08),
            color: safeHex(rawBorder.color, '#ffd25a'),
            animated: rawBorder.animated !== false,
            intensity: finiteNum(rawBorder.intensity, 1.15, 0.1, 2.5),
          },
          rotation: finiteNum(rawFx.rotation, 0, -360, 360),
          flipX: Boolean(rawFx.flipX),
          flipY: Boolean(rawFx.flipY),
          kaleido: Math.round(finiteNum(rawFx.kaleido, 0, 0, 12)),
          glitch: finiteNum(rawFx.glitch, 0, 0, 1),
          scanlines: finiteNum(rawFx.scanlines, 0, 0, 1),
          glow: finiteNum(rawFx.glow, 0, 0, 1.5),
          strobe: finiteNum(rawFx.strobe, 0, 0, 1),
          invert: Boolean(rawFx.invert),
        }),
      });
      return acc;
    }, []);

    const cues = Array.isArray(parsed.cues)
      ? parsed.cues.slice(0, MAX_ITEMS).reduce<Project['cues']>((acc, item) => {
          if (!item || typeof item !== 'object') return acc;
          const safeOverrides: Record<string, Project['cues'][number]['surfaceOverrides'][string]> = {};
          if (item.surfaceOverrides && typeof item.surfaceOverrides === 'object') {
            for (const [k, v] of Object.entries(item.surfaceOverrides)) {
              if (FORBIDDEN_KEYS.has(k) || !v || typeof v !== 'object') continue;
              safeOverrides[safeStr(k, '', 80)] = {
                visible: typeof v.visible === 'boolean' ? v.visible : undefined,
                sourceId: typeof v.sourceId === 'string' ? safeStr(v.sourceId, '', 80) : v.sourceId === null ? null : undefined,
                opacity: typeof v.opacity === 'number' ? finiteNum(v.opacity, 1, 0, 1) : undefined,
                brightness: typeof v.brightness === 'number' ? finiteNum(v.brightness, 1, 0, 3) : undefined,
                colorA: typeof v.colorA === 'string' ? safeHex(v.colorA, '#ff6b2b') : undefined,
                colorB: typeof v.colorB === 'string' ? safeHex(v.colorB, '#22d3ee') : undefined,
                speed: typeof v.speed === 'number' ? finiteNum(v.speed, 1, 0, 5) : undefined,
                hue: typeof v.hue === 'number' ? finiteNum(v.hue, 0, -180, 180) : undefined,
              };
            }
          }
          acc.push({
            id: safeStr(item.id, uid('cue'), 80),
            name: safeStr(item.name, 'Cue', 100),
            transitionMs: Math.round(finiteNum(item.transitionMs, 700, 0, 15000)),
            accentColor: safeHex(item.accentColor, '#ff6b2b'),
            notes: typeof item.notes === 'string' ? item.notes.slice(0, 200) : undefined,
            surfaceOverrides: safeOverrides,
          });
          return acc;
        }, [])
      : [];

    const playlist: Project['playlist'] = Array.isArray(parsed.playlist)
      ? parsed.playlist.slice(0, 100).reduce<Project['playlist']>((acc, pItem) => {
          if (!pItem || typeof pItem !== 'object') return acc;
          const kind = pItem.kind === 'template' || pItem.kind === 'shader' ? pItem.kind : 'cue';
          acc.push({
            id: safeStr(pItem.id, uid('pl'), 80),
            name: safeStr(pItem.name, 'Step', 100),
            kind,
            targetId: safeStr(pItem.targetId, '', 80),
            durationSec: Math.round(finiteNum(pItem.durationSec, 15, 3, 600)),
          });
          return acc;
        }, [])
      : [];

    return {
      version: 1,
      id: safeStr(parsed.id, uid('proj'), 80),
      name: safeStr(parsed.name, 'Imported Project', 120),
      updatedAt: Date.now(),
      settings,
      groups,
      sources,
      surfaces,
      cues,
      playlist,
    };
  } catch {
    return null;
  }
}

/** Encode compact project snapshot into a URL hash (for zero-server Google TV handoff) */
export function encodeProjectToHash(project: Project): string {
  const slim = cloneProject(project);
  // Exclude large data URLs & blobs so URLs remain browser-safe
  slim.settings.traceImageUrl = null;
  slim.sources = slim.sources.map((s) => {
    if (s.type === 'image' || s.type === 'video') {
      return { ...s, mediaUrl: undefined };
    }
    return s;
  });
  const json = JSON.stringify(slim);
  const bytes = new TextEncoder().encode(json);
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export function decodeProjectFromHash(hash: string): Project | null {
  if (typeof hash !== 'string' || hash.length === 0 || hash.length > MAX_HASH_LEN) return null;
  try {
    const padded = hash.replace(/-/g, '+').replace(/_/g, '/');
    const padLen = (4 - (padded.length % 4)) % 4;
    const binary = atob(padded + '='.repeat(padLen));
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
    const json = new TextDecoder().decode(bytes);
    return parseProjectJson(json);
  } catch {
    return null;
  }
}
