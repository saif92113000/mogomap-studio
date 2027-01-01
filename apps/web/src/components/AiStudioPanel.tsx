import React, { useRef, useState } from 'react';
import {
  AI_SCENE_DIRECTORS,
  autoDetectDarkScreenRect,
  autoDetectRoomObjects,
  generateAiShader,
  getAiLayoutSuggestions,
  mapCameraPolygonToProjector,
  REMIX_THEMES,
  segmentObjectAtTap,
  solveCameraToProjectorHomography,
  uid,
  type DetectedObjectRole,
  type DetectedRoomObject,
  type Point,
  type Project,
  type Source,
  type SurfaceType,
  type WebGL2Renderer,
} from '@mogomap/engine';
import {
  Camera,
  CheckCircle2,
  Crosshair,
  Hand,
  Monitor,
  Palette,
  ScanLine,
  Scissors,
  Shuffle,
  Sparkles,
  Wand2,
} from 'lucide-react';

interface AiStudioPanelProps {
  project: Project;
  onAddSource: (src: Source, assignToSelected?: boolean) => void;
  onAddSourceToAll: (src: Source, colorA?: string, colorB?: string) => void;
  onAddSurface: (type: SurfaceType, points?: Point[]) => void;
  onLoadTemplate: (templateId: string, keepGeometry?: boolean) => void;
  onApplyPalette: (paletteId: string, applyAll: boolean) => void;
  onApplyAutoMappedScene: (
    objects: DetectedRoomObject[],
    themeId: string,
    includeWallBg: boolean,
    includePhysics: boolean,
  ) => void;
  onRemixScene: (themeId: string) => void;
  onApplyAiDirector: (presetId: string) => void;
  onShuffleVisuals: () => void;
  onOpenLiveArScan: () => void;
  onEnterLiveAlign: () => void;
  onUpdateSurfaceFx: (id: string, patch: Partial<Project['surfaces'][number]['fx']>, recordHistory?: boolean) => void;
  selectedSurfaceId: string | null;
  rendererRef: React.MutableRefObject<WebGL2Renderer | null>;
  gesturesRunning: boolean;
  onToggleGestures: () => void;
  onToast: (msg: string) => void;
}

const QUICK_PROMPTS = [
  'Tron cyan orange light cycle grid',
  'Matrix emerald digital code rain',
  'Cyberpunk neon magenta circuit glitch',
  'Psychedelic rainbow fractal mandala',
  'Van Gogh starry night gold artwork',
  'Kintsugi liquid gold marble art',
  'Diwali golden rangoli festival',
  'Calm soft pastel ocean aurora',
];

const CORNER_COLORS = ['#ffb347', '#22d3ee', '#34d399', '#fb7185'];
const CORNER_LABELS = ['TL', 'TR', 'BR', 'BL'];

/** Build a crisp synthetic living-room wall image (TV + 2 frames + round clock) so users can try Auto-Detect in 1 tap! */
function createSampleWallDataUrl(): string {
  const c = document.createElement('canvas');
  c.width = 320;
  c.height = 180;
  const ctx = c.getContext('2d')!;
  // Soft warm plaster wall
  ctx.fillStyle = '#d6cfc4';
  ctx.fillRect(0, 0, 320, 180);
  // Dark wall-mounted TV in center
  ctx.fillStyle = '#12141a';
  ctx.fillRect(102, 48, 116, 66);
  // Left framed artwork
  ctx.fillStyle = '#2d4b6e';
  ctx.fillRect(28, 42, 52, 74);
  // Right round wall clock / mirror
  ctx.fillStyle = '#5c422c';
  ctx.beginPath();
  ctx.arc(268, 76, 26, 0, Math.PI * 2);
  ctx.fill();
  // Low console shelf under TV
  ctx.fillStyle = '#5a3d2b';
  ctx.fillRect(74, 134, 172, 34);
  return c.toDataURL('image/png');
}

export const AiStudioPanel: React.FC<AiStudioPanelProps> = ({
  project,
  onAddSource,
  onAddSourceToAll,
  onAddSurface,
  onLoadTemplate,
  onApplyPalette,
  onApplyAutoMappedScene,
  onRemixScene,
  onApplyAiDirector,
  onShuffleVisuals,
  onOpenLiveArScan,
  onEnterLiveAlign,
  onUpdateSurfaceFx,
  selectedSurfaceId,
  rendererRef,
  gesturesRunning,
  onToggleGestures,
  onToast,
}) => {
  const [prompt, setPrompt] = useState('');
  const [generating, setGenerating] = useState(false);
  const [applyAiToRoom, setApplyAiToRoom] = useState(false);
  const [recentAiSources, setRecentAiSources] = useState<{ src: Source; colorA: string; colorB: string }[]>([]);
  const [activeDirectorId, setActiveDirectorId] = useState<string | null>(null);
  const [lastNote, setLastNote] = useState<string | null>(null);
  const [roomHint, setRoomHint] = useState('');

  // Auto-Scan Multi-Object Detector & Spatial Tap-Map state
  const [photoUrl, setPhotoUrl] = useState<string | null>(null);
  const [detectedObjects, setDetectedObjects] = useState<DetectedRoomObject[]>([]);
  const [sensitivity, setSensitivity] = useState(55);
  const [selectedThemeId, setSelectedThemeId] = useState(REMIX_THEMES[0].id);
  const [includeWallBg, setIncludeWallBg] = useState(true);
  const [includePhysics, setIncludePhysics] = useState(true);
  const [useCalibration, setUseCalibration] = useState(false);
  const [tapMode, setTapMode] = useState<'polygon' | 'mask'>('polygon');
  const [calibCorners, setCalibCorners] = useState<Point[]>([
    { x: 0.14, y: 0.16 },
    { x: 0.86, y: 0.16 },
    { x: 0.86, y: 0.84 },
    { x: 0.14, y: 0.84 },
  ]);
  const [draggingCorner, setDraggingCorner] = useState<number | null>(null);
  const [markerSourceId, setMarkerSourceId] = useState<string | null>(null);

  const stageRef = useRef<HTMLDivElement | null>(null);
  const analysisRgbaRef = useRef<{ rgba: Uint8ClampedArray; w: number; h: number } | null>(null);

  const runObjectScan = (rgba: Uint8ClampedArray, w: number, h: number, sens: number, silent = false) => {
    const found = autoDetectRoomObjects(rgba, w, h, sens);
    setDetectedObjects(found);
    if (!silent) {
      onToast(
        found.length > 0
          ? `Detected ${found.length} object(s) on your wall! Tap "Auto-Map Onto Wall" to play!`
          : 'No clear objects detected — slide Sensitivity up or tap any object directly.',
      );
    }
  };

  const loadPhotoUrlAndScan = (url: string) => {
    setPhotoUrl(url);
    const img = new Image();
    img.onload = () => {
      const w = 240;
      const h = 135;
      const c = document.createElement('canvas');
      c.width = w;
      c.height = h;
      const ctx = c.getContext('2d');
      if (ctx) {
        ctx.drawImage(img, 0, 0, w, h);
        const imgData = ctx.getImageData(0, 0, w, h);
        analysisRgbaRef.current = { rgba: imgData.data, w, h };
        runObjectScan(imgData.data, w, h, sensitivity);
      }
    };
    img.src = url;
  };

  const handlePhotoSelected = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    loadPhotoUrlAndScan(URL.createObjectURL(file));
    e.target.value = '';
  };

  const handleSensitivityChange = (next: number) => {
    setSensitivity(next);
    const buf = analysisRgbaRef.current;
    if (buf) runObjectScan(buf.rgba, buf.w, buf.h, next, true);
  };

  const cycleRole = (id: string, role: DetectedObjectRole) => {
    setDetectedObjects((prev) => prev.map((o) => (o.id === id ? { ...o, role } : o)));
  };

  const handleAutoMapNow = () => {
    const active = detectedObjects.filter((o) => o.role !== 'ignore');
    if (active.length === 0) {
      onToast('Enable at least one detected object (or snap a wall photo first!)');
      return;
    }
    const H = useCalibration ? solveCameraToProjectorHomography(calibCorners) : null;
    const mapped = active.map((o) => ({
      ...o,
      points: mapCameraPolygonToProjector(o.points, H),
    }));
    onApplyAutoMappedScene(mapped, selectedThemeId, includeWallBg, includePhysics);
    onToast(`Auto-Mapped ${mapped.length} object(s)! Remix themes, Shuffle, or tap Dark Align to fit!`);
  };

  const handleGenerateShader = async (overridePrompt?: string) => {
    const q = (overridePrompt ?? prompt).trim() || 'golden laser aurora';
    setPrompt(q);
    setGenerating(true);
    try {
      const res = await generateAiShader(q, {
        ollamaEnabled: project.settings.ollamaEnabled,
        ollamaUrl: project.settings.ollamaUrl,
        ollamaModel: project.settings.ollamaModel,
        validateGlsl: (glsl) =>
          rendererRef.current ? rendererRef.current.testCompileCustomGlsl(glsl) : { ok: true },
      });

      const src: Source = {
        id: uid('src'),
        name: res.name,
        type: 'shader',
        shaderId: 'aurora',
        customGlsl: res.glsl,
      };
      if (applyAiToRoom) {
        onAddSourceToAll(src, res.colorA, res.colorB);
      } else {
        onAddSource(src, true);
        if (selectedSurfaceId) {
          onUpdateSurfaceFx(selectedSurfaceId, { colorA: res.colorA, colorB: res.colorB }, true);
        }
      }
      setRecentAiSources((prev) => [{ src, colorA: res.colorA, colorB: res.colorB }, ...prev].slice(0, 6));
      setLastNote(res.note);
      onToast(applyAiToRoom ? `${res.name} live across whole room!` : `${res.name} live in WebGL2!`);
    } finally {
      setGenerating(false);
    }
  };

  const toggleProjectorMarkers = () => {
    if (markerSourceId && project.sources.some((s) => s.id === markerSourceId)) {
      setMarkerSourceId(null);
      onToast('Calibration markers dismissed');
      return;
    }
    const id = uid('src');
    onAddSource(
      {
        id,
        name: 'Spatial Calibration Markers',
        type: 'test-pattern',
        testPattern: 'calibration-markers',
      },
      true,
    );
    setMarkerSourceId(id);
    setUseCalibration(true);
    onToast('4 glowing markers projected! Snap photo & align TL/TR/BR/BL dots.');
  };

  const handleStageTap = (e: React.MouseEvent<HTMLDivElement>) => {
    if (draggingCorner !== null) return;
    const el = stageRef.current;
    const buf = analysisRgbaRef.current;
    if (!el || !buf) return;

    const rect = el.getBoundingClientRect();
    const nx = Math.max(0.01, Math.min(0.99, (e.clientX - rect.left) / rect.width));
    const ny = Math.max(0.01, Math.min(0.99, (e.clientY - rect.top) / rect.height));

    const camPoly = segmentObjectAtTap(buf.rgba, buf.w, buf.h, nx, ny, Math.max(18, 80 - sensitivity * 0.7));
    const H = useCalibration ? solveCameraToProjectorHomography(calibCorners) : null;
    const projPoly = mapCameraPolygonToProjector(camPoly, H);

    onAddSurface(tapMode, projPoly);
    onToast(
      tapMode === 'mask'
        ? `Tap Cutout Mask added (${projPoly.length} pts)!`
        : `Tap Object Surface added (${projPoly.length} pts)!`,
    );
  };

  const handleAutoDetectTv = () => {
    const buf = analysisRgbaRef.current;
    if (!buf) {
      onToast('Snap or upload a room photo first!');
      return;
    }
    const rectPts = autoDetectDarkScreenRect(buf.rgba, buf.w, buf.h);
    if (!rectPts) {
      onToast('No clear dark TV screen found — tap the screen directly on the photo.');
      return;
    }
    const H = useCalibration ? solveCameraToProjectorHomography(calibCorners) : null;
    const mapped = mapCameraPolygonToProjector(rectPts, H);
    onAddSurface('mask', mapped);
    onToast('TV / Dark Screen detected & blackout mask created!');
  };

  const handleCornerPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (draggingCorner === null || !stageRef.current) return;
    const rect = stageRef.current.getBoundingClientRect();
    const nx = Math.max(0.02, Math.min(0.98, (e.clientX - rect.left) / rect.width));
    const ny = Math.max(0.02, Math.min(0.98, (e.clientY - rect.top) / rect.height));
    setCalibCorners((prev) => prev.map((pt, i) => (i === draggingCorner ? { x: nx, y: ny } : pt)));
  };

  const suggestions = getAiLayoutSuggestions(roomHint);

  return (
    <>
      {/* 1. Zero-Laptop Auto-Detect Objects & Auto-Map Playground */}
      {project.settings.spatialCalibrationEnabled && (
        <div className="section-card" style={{ borderColor: 'rgba(56, 189, 248, 0.34)' }}>
          <div className="section-header">
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5, color: 'var(--accent-cyan)' }}>
              <ScanLine size={12} /> Auto-Detect &amp; Auto-Map Wall
            </span>
            <span className="tag" style={{ color: '#34d399' }}>iPhone Ready</span>
          </div>
          <div style={{ fontSize: 11, color: 'var(--text-secondary)', lineHeight: 1.4 }}>
            Aim your live iPhone camera at your wall — objects get detected and auto-mapped in real time right on screen!
          </div>

          <button type="button" className="btn btn-sm btn-primary" onClick={onOpenLiveArScan}>
            <ScanLine size={13} /> Open Live Camera AR Auto-Mapper
          </button>

          <div style={{ display: 'flex', gap: 5 }}>
            <label className="btn btn-xs" style={{ flex: 1, cursor: 'pointer' }}>
              <Camera size={11} /> From Photo
              <input type="file" accept="image/*" capture="environment" hidden onChange={handlePhotoSelected} />
            </label>
            <button
              type="button"
              className="btn btn-xs"
              onClick={() => loadPhotoUrlAndScan(createSampleWallDataUrl())}
              title="Test Auto-Detect instantly on a sample living room wall"
            >
              Try Demo
            </button>
          </div>

          {photoUrl && (
            <>
              <div
                ref={stageRef}
                className="spatial-canvas-box"
                onClick={handleStageTap}
                onPointerMove={handleCornerPointerMove}
                onPointerUp={() => setDraggingCorner(null)}
                onPointerLeave={() => setDraggingCorner(null)}
              >
                <img src={photoUrl} alt="Scanned wall objects preview" />
                <svg
                  viewBox="0 0 100 100"
                  preserveAspectRatio="none"
                  style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', pointerEvents: 'none' }}
                >
                  {detectedObjects
                    .filter((o) => o.role !== 'ignore')
                    .map((obj) => {
                      const stroke =
                        obj.role === 'mask' ? '#fb7185' : obj.role === 'outline' ? '#ffd25a' : '#38bdf8';
                      return (
                        <g key={obj.id}>
                          <polygon
                            points={obj.points.map((p) => `${p.x * 100},${p.y * 100}`).join(' ')}
                            fill={`${stroke}28`}
                            stroke={stroke}
                            strokeWidth="0.9"
                          />
                          <text
                            x={obj.bbox.x * 100 + 1.5}
                            y={Math.max(7, obj.bbox.y * 100 + 6)}
                            fill="#ffffff"
                            fontSize="4.6"
                            fontWeight="700"
                          >
                            {obj.label}
                          </text>
                        </g>
                      );
                    })}
                  {useCalibration && (
                    <polygon
                      points={calibCorners.map((p) => `${p.x * 100},${p.y * 100}`).join(' ')}
                      fill="rgba(56, 189, 248, 0.06)"
                      stroke="#38bdf8"
                      strokeWidth="0.6"
                      strokeDasharray="2 1.5"
                    />
                  )}
                </svg>

                {useCalibration &&
                  calibCorners.map((pt, idx) => (
                    <div
                      key={CORNER_LABELS[idx]}
                      className="spatial-corner-dot"
                      style={{ left: `${pt.x * 100}%`, top: `${pt.y * 100}%`, background: CORNER_COLORS[idx] }}
                      onClick={(e) => e.stopPropagation()}
                      onPointerDown={(e) => {
                        e.stopPropagation();
                        (e.currentTarget as HTMLDivElement).setPointerCapture(e.pointerId);
                        setDraggingCorner(idx);
                      }}
                    >
                      {CORNER_LABELS[idx]}
                    </div>
                  ))}
              </div>

              <div className="field">
                <div className="field-row">
                  <span className="field-label">Detection Sensitivity ({detectedObjects.length} found)</span>
                  <span className="field-value">{sensitivity}%</span>
                </div>
                <input
                  type="range"
                  className="slider"
                  min={15}
                  max={92}
                  step={1}
                  value={sensitivity}
                  onChange={(e) => handleSensitivityChange(parseInt(e.target.value, 10))}
                />
              </div>

              {/* Per-Object Role Controls */}
              {detectedObjects.length > 0 && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
                  {detectedObjects.map((obj) => (
                    <div
                      key={obj.id}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: 6,
                        padding: '5px 7px',
                        borderRadius: 'var(--radius-sm)',
                        background: 'rgba(255,255,255,0.03)',
                        border: '1px solid var(--border-subtle)',
                      }}
                    >
                      <span style={{ fontSize: 11, fontWeight: 600, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        {obj.label}
                      </span>
                      <div className="segmented-pill">
                        {(
                          [
                            ['visual', 'Visual'],
                            ['outline', 'Neon'],
                            ['mask', 'Cutout'],
                            ['ignore', 'Off'],
                          ] as [DetectedObjectRole, string][]
                        ).map(([r, lbl]) => (
                          <button
                            key={r}
                            type="button"
                            className={obj.role === r ? 'active' : ''}
                            style={{ padding: '2px 6px', fontSize: 9.5 }}
                            onClick={() => cycleRole(obj.id, r)}
                          >
                            {lbl}
                          </button>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              )}

              <div className="toggle-row">
                <span>Ambient Wall Backdrop</span>
                <button
                  type="button"
                  className={`toggle-switch ${includeWallBg ? 'on' : ''}`}
                  onClick={() => setIncludeWallBg((v) => !v)}
                />
              </div>
              <div className="toggle-row">
                <span>Living Physics (Bounce Off Objects!)</span>
                <button
                  type="button"
                  className={`toggle-switch ${includePhysics ? 'on' : ''}`}
                  onClick={() => setIncludePhysics((v) => !v)}
                />
              </div>

              <div style={{ display: 'flex', gap: 5 }}>
                <button type="button" className="btn btn-sm btn-primary" style={{ flex: 1 }} onClick={handleAutoMapNow}>
                  <Sparkles size={13} /> Auto-Map Onto Wall!
                </button>
                <button type="button" className="btn btn-sm btn-active-cyan" onClick={onEnterLiveAlign} title="Fit whole scene onto physical wall">
                  <Crosshair size={13} /> Fit
                </button>
              </div>

              {/* Extra Manual Tap-Map & Optional 4-Marker Homography */}
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 4, paddingTop: 4, borderTop: '1px solid var(--border-subtle)' }}>
                <button
                  type="button"
                  className={`btn btn-xs ${tapMode === 'polygon' ? 'btn-active' : ''}`}
                  onClick={() => setTapMode('polygon')}
                >
                  Tap = Surface
                </button>
                <button
                  type="button"
                  className={`btn btn-xs ${tapMode === 'mask' ? 'btn-danger-active' : ''}`}
                  onClick={() => setTapMode('mask')}
                >
                  <Scissors size={10} /> Tap = Mask
                </button>
                <button type="button" className="btn btn-xs" onClick={handleAutoDetectTv} title="Detect dark TV screen only">
                  <Monitor size={11} /> Auto TV Mask
                </button>
                <button
                  type="button"
                  className={`btn btn-xs ${useCalibration ? 'btn-active-cyan' : ''}`}
                  onClick={() => {
                    if (!useCalibration) toggleProjectorMarkers();
                    else setUseCalibration(false);
                  }}
                  title="Optional 4-corner marker homography"
                >
                  4-Pt Homography
                </button>
              </div>
            </>
          )}
        </div>
      )}

      {/* 2. Live Play & Remix Deck (Restyle ALL Mapped Objects in 1 Tap!) */}
      <div className="section-card">
        <div className="section-header">
          <span>Play &amp; Remix Mapped Wall</span>
          <button
            type="button"
            className="btn btn-xs btn-active"
            onClick={() => {
              onShuffleVisuals();
              onToast('Shuffled fresh visuals & laser palette!');
            }}
          >
            <Shuffle size={11} /> Shuffle
          </button>
        </div>
        <div className="shader-grid">
          {REMIX_THEMES.map((theme) => (
            <button
              key={theme.id}
              type="button"
              className={`shader-card ${selectedThemeId === theme.id ? 'active' : ''}`}
              onClick={() => {
                setSelectedThemeId(theme.id);
                onRemixScene(theme.id);
                onToast(`Remixed wall: ${theme.name}`);
              }}
            >
              <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--text-primary)' }}>{theme.name}</div>
              <div style={{ fontSize: 9.5, color: 'var(--text-muted)', lineHeight: 1.3 }}>{theme.description}</div>
            </button>
          ))}
        </div>
      </div>

      {/* 2B. AI Scene Director — 1-Tap Coordinated Whole-Room Style + GPU Post-FX */}
      <div className="section-card" style={{ borderColor: 'rgba(56, 224, 255, 0.28)' }}>
        <div className="section-header">
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5, color: 'var(--accent-cyan)' }}>
            <Palette size={12} /> AI Scene Director (1-Tap Room)
          </span>
          <span className="tag">Shaders + FX</span>
        </div>
        <div style={{ fontSize: 10.5, color: 'var(--text-secondary)', lineHeight: 1.35 }}>
          Restyle every surface in your scene with coordinated visuals, laser borders &amp; GPU Post-FX in 1 tap:
        </div>
        <div className="shader-grid">
          {AI_SCENE_DIRECTORS.map((dir) => (
            <button
              key={dir.id}
              type="button"
              className={`shader-card ${activeDirectorId === dir.id ? 'active' : ''}`}
              onClick={() => {
                setActiveDirectorId(dir.id);
                onApplyAiDirector(dir.id);
                onToast(`AI Director: ${dir.name} live across room!`);
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 4 }}>
                <span style={{ fontSize: 11, fontWeight: 700, color: 'var(--text-primary)' }}>{dir.name}</span>
                <span
                  style={{
                    width: 8,
                    height: 8,
                    borderRadius: 99,
                    background: dir.borderColor,
                    flexShrink: 0,
                  }}
                />
              </div>
              <div style={{ fontSize: 9.5, color: 'var(--text-muted)', lineHeight: 1.3 }}>{dir.description}</div>
            </button>
          ))}
        </div>
      </div>

      {/* 3. Free Local AI Prompt -> Live 60fps GLSL Generator */}
      <div className="section-card" style={{ borderColor: 'rgba(167, 139, 250, 0.3)' }}>
        <div className="section-header">
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5, color: 'var(--text-primary)' }}>
            <Wand2 size={12} style={{ color: '#a78bfa' }} /> AI Prompt → Live Visual
          </span>
          <button
            type="button"
            className={`btn btn-xs ${applyAiToRoom ? 'btn-active-cyan' : 'btn-ghost'}`}
            onClick={() => setApplyAiToRoom((v) => !v)}
            title="Toggle whether generated visuals apply to selected surface or whole room"
          >
            {applyAiToRoom ? 'Whole Room' : 'This Layer'}
          </button>
        </div>
        <div style={{ display: 'flex', gap: 5 }}>
          <input
            type="text"
            className="input"
            placeholder="e.g. Tron grid, Matrix rain, Van Gogh art..."
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && void handleGenerateShader()}
          />
          <button
            type="button"
            className="btn btn-sm btn-primary"
            disabled={generating}
            onClick={() => void handleGenerateShader()}
          >
            <Sparkles size={12} /> {generating ? '...' : 'Go'}
          </button>
          <button
            type="button"
            className="btn btn-sm"
            disabled={generating}
            title="Generate a surprise AI visual"
            onClick={() => {
              const pick = QUICK_PROMPTS[Math.floor(Math.random() * QUICK_PROMPTS.length)];
              void handleGenerateShader(pick);
            }}
          >
            <Shuffle size={12} />
          </button>
        </div>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4 }}>
          {QUICK_PROMPTS.map((chip) => (
            <button
              key={chip}
              type="button"
              className="ai-prompt-chip"
              onClick={() => void handleGenerateShader(chip)}
            >
              {chip}
            </button>
          ))}
        </div>
        {recentAiSources.length > 0 && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 4, paddingTop: 4, borderTop: '1px solid var(--border-subtle)' }}>
            <span style={{ fontSize: 10, color: 'var(--text-muted)' }}>Recent AI Creations (1-tap re-apply)</span>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4 }}>
              {recentAiSources.map((item) => (
                <button
                  key={item.src.id}
                  type="button"
                  className="btn btn-xs"
                  onClick={() => {
                    if (applyAiToRoom) {
                      onAddSourceToAll(item.src, item.colorA, item.colorB);
                    } else {
                      onAddSource(item.src, true);
                      if (selectedSurfaceId) {
                        onUpdateSurfaceFx(selectedSurfaceId, { colorA: item.colorA, colorB: item.colorB }, true);
                      }
                    }
                    onToast(`Re-applied ${item.src.name}`);
                  }}
                >
                  {item.src.name}
                </button>
              ))}
            </div>
          </div>
        )}
        {lastNote && (
          <div style={{ fontSize: 10.5, color: 'var(--accent-cyan)', display: 'flex', alignItems: 'center', gap: 5 }}>
            <CheckCircle2 size={12} style={{ flexShrink: 0 }} />
            <span>{lastNote}</span>
          </div>
        )}
      </div>

      {/* 4. Interactive Hand-Wave Gesture Control */}
      {project.settings.gesturesEnabled && (
        <div className="section-card">
          <div className="section-header">
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
              <Hand size={12} style={{ color: 'var(--accent-gold)' }} /> Camera Wave Gestures
            </span>
            <span className="tag" style={{ color: gesturesRunning ? '#34d399' : undefined }}>
              {gesturesRunning ? 'LIVE' : 'OFF'}
            </span>
          </div>
          <button
            type="button"
            className={`btn btn-sm ${gesturesRunning ? 'btn-danger-active' : 'btn-active'}`}
            onClick={onToggleGestures}
          >
            <Hand size={13} /> {gesturesRunning ? 'Stop Gesture Camera' : 'Start Hand-Wave Control'}
          </button>
        </div>
      )}

      {/* 5. AI Room Layout Recommendations */}
      <div className="section-card">
        <div className="section-header">
          <span>AI Layout Recommender</span>
        </div>
        <input
          type="text"
          className="input"
          placeholder="Filter by goal: party, tv, cozy, ceiling, cinema..."
          value={roomHint}
          onChange={(e) => setRoomHint(e.target.value)}
        />
        <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
          {suggestions.map((sug) => (
            <button
              key={sug.id}
              type="button"
              className="template-card"
              onClick={() => {
                onLoadTemplate(sug.templateId, false);
                onApplyPalette(sug.paletteId, true);
                onToast(`AI Layout applied: ${sug.title}`);
              }}
            >
              <div className="template-title">{sug.title}</div>
              <div className="template-desc">{sug.description}</div>
              <div style={{ fontSize: 10, color: 'var(--accent-cyan)' }}>{sug.reason}</div>
            </button>
          ))}
        </div>
      </div>
    </>
  );
};
