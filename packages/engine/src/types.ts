export interface Point {
  x: number; // Normalized 0..1 projector canvas space
  y: number; // Normalized 0..1 projector canvas space
}

export type SurfaceType = 'quad' | 'mesh' | 'triangle' | 'polygon' | 'circle' | 'mask';

export type BlendMode = 'normal' | 'additive' | 'screen' | 'multiply';

export type SourceType =
  | 'shader'
  | 'image'
  | 'video'
  | 'youtube'
  | 'doodle'
  | 'model3d'
  | 'physics'
  | 'camera'
  | 'screen'
  | 'color'
  | 'test-pattern'
  | 'countdown'
  | 'text';

export type PhysicsMode = 'snow' | 'rain' | 'sparks' | 'orbs';

export type DetectedObjectKind = 'tv-screen' | 'frame' | 'circle' | 'object';
export type DetectedObjectRole = 'visual' | 'outline' | 'mask' | 'ignore';

export interface DetectedRoomObject {
  id: string;
  label: string;
  kind: DetectedObjectKind;
  role: DetectedObjectRole;
  shape: 'quad' | 'circle' | 'polygon';
  points: Point[]; // Normalized 0..1 coordinates
  bbox: { x: number; y: number; w: number; h: number };
  confidence: number;
}

export interface SavedRoomSlot {
  id: string;
  name: string;
  savedAt: number;
  surfaceCount: number;
  thumbnailDataUrl?: string;
  projectJson: string;
}

export type Model3DPreset = 'cube' | 'crystal' | 'pyramid' | 'torus' | 'custom';

export interface Model3DData {
  vertices: [number, number, number][];
  faces: number[][];
}

export interface DoodleStroke {
  color: string;
  width: number; // 0.003..0.04 normalized brush radius
  glow: boolean;
  points: Point[];
}

export type TestPatternType =
  | 'alignment-grid'
  | 'mogo4-focus'
  | 'calibration-markers'
  | 'checkerboard'
  | 'color-bars'
  | 'white-field'
  | 'crosshair';

export interface EdgeFeather {
  top: number;    // 0..0.45
  right: number;  // 0..0.45
  bottom: number; // 0..0.45
  left: number;   // 0..0.45
  gamma: number;  // 0.5..3.0
}

export interface CropRect {
  x: number; // 0..1
  y: number; // 0..1
  w: number; // 0.05..1
  h: number; // 0.05..1
}

export interface LaserBorderFX {
  enabled: boolean;
  width: number;      // 0..0.08 normalized UV border thickness
  color: string;      // hex laser outline color
  animated: boolean;  // animated chasing laser beam along edges
  intensity: number;  // 0.2..2.0 glow boost
}

export type AudioTarget = 'all' | 'brightness' | 'border' | 'scale' | 'hue';

export interface SurfaceFX {
  opacity: number;       // 0..1
  brightness: number;    // 0..2 (1 default)
  contrast: number;      // 0..2 (1 default)
  saturation: number;    // 0..2.5 (1 default)
  hue: number;           // -180..180 degrees
  gamma: number;         // 0.4..2.4 (1 default)
  speed: number;         // 0..3 (1 default)
  scale: number;         // 0.25..4 (1 default)
  colorA: string;        // hex color
  colorB: string;        // hex color
  audioReactive: boolean;
  audioAmount: number;   // 0..2
  audioTarget?: AudioTarget;
  feather: EdgeFeather;
  crop: CropRect;
  border: LaserBorderFX;
  rotation: number;      // degrees
  flipX: boolean;
  flipY: boolean;
  /** Real-time GPU Post-FX applied on top of any shader, video, image, or artwork */
  kaleido?: number;      // 0 = off, 2..8 = kaleidoscope mirror segments
  glitch?: number;       // 0..1 = Cyberpunk chromatic RGB split & scan tear
  scanlines?: number;    // 0..1 = Tron / Matrix neon CRT scanlines
  glow?: number;         // 0..1.5 = Laser bloom / highlight boost
  strobe?: number;       // 0..1 = Beat / rhythmic strobe flash
  invert?: boolean;      // X-Ray negative color inversion
}

export interface SurfaceGroup {
  id: string;
  name: string;
  visible: boolean;
  locked: boolean;
  opacity: number; // 0..1 multiplier on member surfaces
  color: string;   // visual tag color
  collapsed?: boolean;
}

export interface Surface {
  id: string;
  name: string;
  type: SurfaceType;
  visible: boolean;
  locked: boolean;
  zIndex: number;
  groupId?: string | null;
  blendMode: BlendMode;
  sourceId: string | null;
  /**
   * Normalized canvas points (0..1):
   * - quad / circle: 4 corners [TL, TR, BR, BL]
   * - triangle: 3 corners
   * - mesh: (meshRows + 1) * (meshCols + 1) row-major control points
   * - polygon / mask: N >= 3 vertices
   */
  points: Point[];
  meshCols: number;
  meshRows: number;
  /** When true, mesh control points are Catmull-Rom bicubic subdivided into silky curves */
  smoothMesh?: boolean;
  /** When true, polygon / mask edges are subdivided into smooth Bezier/organic curves */
  smoothPolygon?: boolean;
  /** Cubic Bezier tension (0 = straight, 0.25..1.0 = lush architectural curves) */
  bezierTension?: number;
  /** Mask options (only used when type === 'mask') */
  maskInverted: boolean;
  maskFeather: number; // 0..0.15 normalized blur radius
  fx: SurfaceFX;
}

export interface Source {
  id: string;
  name: string;
  type: SourceType;
  shaderId?: string;
  customGlsl?: string;
  mediaUrl?: string;      // Object URL or data URL or bundled path
  mediaKey?: string;      // IndexedDB key for persistent user media
  mediaName?: string;
  mimeType?: string;
  color?: string;
  colorB?: string;
  gradientAngle?: number;
  testPattern?: TestPatternType;
  muted?: boolean;
  loop?: boolean;
  playbackRate?: number;
  paused?: boolean;
  facingMode?: 'user' | 'environment';
  /** Custom typography source options */
  text?: string;
  subtitle?: string;
  fontStyle?: 'display' | 'mono' | 'serif';
  textGlow?: boolean;
  textBgTransparent?: boolean;
  /** Live countdown source options (ISO timestamp string or 'nye-next') */
  countdownTarget?: string;
  countdownTestEndAt?: number | null; // Epoch ms for 10-second rehearsal test
  countdownCelebrationText?: string;
  /** Strictly validated 11-char YouTube Video ID (warped via CSS3D homography) */
  youtubeVideoId?: string;
  /** Freestyle hand-painted neon laser strokes (0..1 normalized coordinates) */
  doodleStrokes?: DoodleStroke[];
  /** 3D Projection Surface / LiDAR OBJ Mesh options */
  model3dPreset?: Model3DPreset;
  model3dData?: Model3DData;
  model3dWireframe?: boolean;
  model3dAutoRotate?: boolean;
  model3dYaw?: number;   // degrees
  model3dPitch?: number; // degrees
  model3dZoom?: number;  // 0.4..2.5
  /** Living Physics Sandbox options (snow, rain, Diwali sparks, bouncing laser orbs) */
  physicsMode?: PhysicsMode;
  physicsDensity?: number; // 0.2..2.0
  physicsGravity?: number; // 0.2..2.0
}

export interface CueSurfaceOverride {
  visible?: boolean;
  sourceId?: string | null;
  opacity?: number;
  brightness?: number;
  colorA?: string;
  colorB?: string;
  speed?: number;
  hue?: number;
}

export interface Cue {
  id: string;
  name: string;
  transitionMs: number;
  accentColor: string;
  notes?: string;
  surfaceOverrides: Record<string, CueSurfaceOverride>;
}

export interface PlaylistItem {
  id: string;
  name: string;
  kind: 'cue' | 'template' | 'shader';
  targetId: string;
  durationSec: number;
}

export interface ResolutionPreset {
  label: string;
  width: number;
  height: number;
  note?: string;
}

export type UiMode = 'studio' | 'easy';
export type UiTheme = 'dark' | 'soft-aura';
export type PerformanceProfile = 'eco' | 'balanced' | 'ultra';
export type OutputSliceMode = 'full' | 'left' | 'right';

export interface ProjectSettings {
  resolution: { width: number; height: number };
  presetName: string;
  bt2020Boost: boolean;
  blackFloorClamp: number; // 0..0.12 (clamps dark grey DLP spill to pure 0)
  masterBrightness: number; // 0..1.5
  blackout: boolean;
  masterFlash: boolean; // Momentary white/gold blinder flash (great for NYE midnight drop!)
  freezeFrame: boolean;
  showGridOverlay: boolean;
  outputTestPattern: TestPatternType | null;
  snapEnabled: boolean;
  snapToGrid: boolean;
  gridSize: number; // e.g., 0.05 (20 divisions)
  audioEnabled: boolean;
  audioGain: number; // 0.2..3
  bpmEnabled: boolean;
  bpm: number; // 60..190 BPM tap tempo clock
  soloSurfaceId: string | null;
  backgroundColor: string;
  traceImageUrl: string | null;
  traceOpacity: number; // 0..0.85
  showFps: boolean;
  autoAdvanceCues: boolean;
  autoAdvanceSec: number;
  activeCueId: string | null;
  /** Admin, UX Mode & Feature Toggles */
  uiMode: UiMode;
  uiTheme?: UiTheme;
  aiEnabled: boolean;
  spatialCalibrationEnabled: boolean;
  autoVjEnabled: boolean;
  midiEnabled: boolean;
  gesturesEnabled: boolean;
  performanceProfile: PerformanceProfile;
  ollamaEnabled: boolean;
  ollamaUrl: string;   // strictly validated localhost/127.0.0.1 URL
  ollamaModel: string;
  /** Multi-projector edge-blending output slice */
  outputSlice: OutputSliceMode;
  outputEdgeBlend: number; // 0..0.35 soft blend width on overlapping edge
  /** Playlist runner */
  playlistActive: boolean;
}

export interface Project {
  version: 1;
  id: string;
  name: string;
  updatedAt: number;
  settings: ProjectSettings;
  groups: SurfaceGroup[];
  sources: Source[];
  surfaces: Surface[];
  cues: Cue[];
  playlist: PlaylistItem[];
}

export type AudioMood = 'chill' | 'groove' | 'energy' | 'drop';

export interface AudioMetrics {
  bass: number;        // 0..1
  mid: number;         // 0..1
  high: number;        // 0..1
  energy: number;      // 0..1
  beat: number;        // 0..1 decaying impulse
  kick?: number;       // 0..1 bass transient
  snare?: number;      // 0..1 mid/high transient
  drop?: number;       // 0..1 musical drop impulse
  bpmEstimate?: number;
  mood?: AudioMood;
}

export interface SnapGuide {
  orientation: 'v' | 'h';
  position: number;
  kind: 'edge' | 'center' | 'vertex' | 'grid';
}

export interface SnapResult {
  point: Point;
  guides: SnapGuide[];
}

export interface ShaderDefinition {
  id: string;
  name: string;
  category:
    | 'Tron'
    | 'Matrix'
    | 'Cyberpunk'
    | 'Psychedelic'
    | 'Artwork'
    | 'Ambient'
    | 'Geometric'
    | 'Laser Filter'
    | 'Audio'
    | 'Nature'
    | 'Texture'
    | 'Party';
  description: string;
  defaultColorA: string;
  defaultColorB: string;
  defaultSpeed: number;
  defaultScale: number;
  fragment: string;
}

export interface MappingTemplate {
  id: string;
  name: string;
  category: 'Home' | 'Architectural' | 'Event' | 'Creative' | 'Calibration';
  description: string;
  tags: string[];
  createProject: (base?: Partial<ProjectSettings>) => {
    sources: Source[];
    surfaces: Surface[];
    cues: Cue[];
    groups?: SurfaceGroup[];
  };
}

export type SyncRole = 'controller' | 'output' | 'studio';

export type SyncMessage =
  | { type: 'hello'; role: SyncRole; deviceName: string; clientId: string; room?: string }
  | { type: 'peers'; count: number; outputs: number; controllers: number }
  | { type: 'state:request'; clientId: string }
  | { type: 'state:full'; project: Project; senderId: string; timestamp: number }
  | { type: 'state:settings'; settings: Partial<ProjectSettings>; senderId: string }
  | { type: 'state:surface'; surface: Surface; senderId: string }
  | { type: 'cmd:trigger-cue'; cueId: string; senderId: string }
  | { type: 'cmd:blackout'; value: boolean; senderId: string }
  | { type: 'cmd:flash'; value: boolean; senderId: string }
  | { type: 'cmd:brightness'; value: number; senderId: string }
  | { type: 'cmd:ping'; ts: number; senderId: string }
  | { type: 'cmd:pong'; ts: number; senderId: string };
