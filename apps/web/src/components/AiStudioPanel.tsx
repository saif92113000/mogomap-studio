import React, { useRef, useState } from 'react';
import {
  autoDetectDarkScreenRect,
  generateAiShader,
  getAiLayoutSuggestions,
  mapCameraPolygonToProjector,
  segmentObjectAtTap,
  solveCameraToProjectorHomography,
  uid,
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
  ScanLine,
  Scissors,
  Sparkles,
  Wand2,
} from 'lucide-react';

interface AiStudioPanelProps {
  project: Project;
  onAddSource: (src: Source, assignToSelected?: boolean) => void;
  onAddSurface: (type: SurfaceType, points?: Point[]) => void;
  onLoadTemplate: (templateId: string, keepGeometry?: boolean) => void;
  onApplyPalette: (paletteId: string, applyAll: boolean) => void;
  onUpdateSurfaceFx: (id: string, patch: Partial<Project['surfaces'][number]['fx']>, recordHistory?: boolean) => void;
  selectedSurfaceId: string | null;
  rendererRef: React.MutableRefObject<WebGL2Renderer | null>;
  gesturesRunning: boolean;
  onToggleGestures: () => void;
  onToast: (msg: string) => void;
}

const QUICK_PROMPTS = [
  'Diwali golden rangoli mandala',
  'Cyberpunk neon laser rain',
  'Calm ocean aurora sleep',
  'Starburst NYE party fireworks',
  'Cozy warm lava ember glow',
  'Cosmic deep space portal',
];

const CORNER_COLORS = ['#ffb347', '#22d3ee', '#34d399', '#fb7185'];
const CORNER_LABELS = ['TL', 'TR', 'BR', 'BL'];

export const AiStudioPanel: React.FC<AiStudioPanelProps> = ({
  project,
  onAddSource,
  onAddSurface,
  onLoadTemplate,
  onApplyPalette,
  onUpdateSurfaceFx,
  selectedSurfaceId,
  rendererRef,
  gesturesRunning,
  onToggleGestures,
  onToast,
}) => {
  const [prompt, setPrompt] = useState('');
  const [generating, setGenerating] = useState(false);
  const [lastNote, setLastNote] = useState<string | null>(null);
  const [roomHint, setRoomHint] = useState('');

  // Spatial Camera Calibration & 1-Tap Object Segmentation state
  const [photoUrl, setPhotoUrl] = useState<string | null>(null);
  const [useCalibration, setUseCalibration] = useState(false);
  const [tapMode, setTapMode] = useState<'polygon' | 'mask'>('polygon');
  const [tolerance, setTolerance] = useState(38);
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
      onAddSource(src, true);
      if (selectedSurfaceId) {
        onUpdateSurfaceFx(selectedSurfaceId, { colorA: res.colorA, colorB: res.colorB }, true);
      }
      setLastNote(res.note);
      onToast(`${res.name} live in WebGL2!`);
    } finally {
      setGenerating(false);
    }
  };

  const handlePhotoSelected = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const url = URL.createObjectURL(file);
    setPhotoUrl(url);

    // Pre-decode onto a lightweight 240x135 buffer so 1-tap segmentation runs in <15ms on iPhone & EliteBook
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
      }
    };
    img.src = url;
    onToast('Room photo loaded — tap any object to auto-map it!');
    e.target.value = '';
  };

  const toggleProjectorMarkers = () => {
    if (markerSourceId && project.sources.some((s) => s.id === markerSourceId)) {
      setMarkerSourceId(null);
      onToast('Calibration markers dismissed — select your visual source again');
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
    onToast('4 glowing markers projected! Snap a room photo & align TL/TR/BR/BL dots.');
  };

  const handleStageTap = (e: React.MouseEvent<HTMLDivElement>) => {
    if (draggingCorner !== null) return;
    const el = stageRef.current;
    const buf = analysisRgbaRef.current;
    if (!el || !buf) return;

    const rect = el.getBoundingClientRect();
    const nx = Math.max(0.01, Math.min(0.99, (e.clientX - rect.left) / rect.width));
    const ny = Math.max(0.01, Math.min(0.99, (e.clientY - rect.top) / rect.height));

    const camPoly = segmentObjectAtTap(buf.rgba, buf.w, buf.h, nx, ny, tolerance);
    const H = useCalibration ? solveCameraToProjectorHomography(calibCorners) : null;
    const projPoly = mapCameraPolygonToProjector(camPoly, H);

    onAddSurface(tapMode, projPoly);
    onToast(
      tapMode === 'mask'
        ? `AI Cutout Mask created (${projPoly.length} pts)!`
        : `AI Object Surface mapped (${projPoly.length} pts)!`,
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
      onToast('No clear dark TV screen found — try tapping the object directly.');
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
      {/* 1. Free Local AI Prompt -> Live 60fps GLSL Generator */}
      <div className="section-card" style={{ borderColor: 'rgba(167, 139, 250, 0.28)' }}>
        <div className="section-header">
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5, color: '#dcd0ff' }}>
            <Wand2 size={12} style={{ color: '#a78bfa' }} /> AI Prompt → Live Visual
          </span>
          <span className="tag" style={{ color: '#a78bfa' }}>
            {project.settings.ollamaEnabled ? 'Ollama + Local' : '100% Offline'}
          </span>
        </div>
        <div style={{ fontSize: 11, color: 'var(--text-secondary)', lineHeight: 1.4 }}>
          Describe any mood, festival, or theme. Synthesizes a 60fps GPU shader instantly — zero cloud cost.
        </div>
        <div style={{ display: 'flex', gap: 5 }}>
          <input
            type="text"
            className="input"
            placeholder="e.g. Diwali golden diyas, cyberpunk rain..."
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
        {lastNote && (
          <div style={{ fontSize: 10.5, color: '#c4b5fd', display: 'flex', alignItems: 'center', gap: 5 }}>
            <CheckCircle2 size={12} style={{ flexShrink: 0 }} />
            <span>{lastNote}</span>
          </div>
        )}
      </div>

      {/* 2. Spatial Projector-Camera Calibration & 1-Tap AI Object Mapping */}
      {project.settings.spatialCalibrationEnabled && (
        <div className="section-card">
          <div className="section-header">
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5, color: 'var(--accent-cyan)' }}>
              <ScanLine size={12} /> Spatial Camera Tap-Map
            </span>
            <span className="tag">Homography</span>
          </div>
          <div style={{ fontSize: 11, color: 'var(--text-secondary)', lineHeight: 1.4 }}>
            Snap a photo of your wall from your iPhone, optionally align the 4 calibration markers, then{' '}
            <strong>tap any object</strong> to auto-create a mapped surface or TV blackout cutout!
          </div>
          <div style={{ display: 'flex', gap: 5 }}>
            <button
              type="button"
              className={`btn btn-xs ${markerSourceId ? 'btn-active-cyan' : ''}`}
              style={{ flex: 1 }}
              onClick={toggleProjectorMarkers}
            >
              <Crosshair size={11} /> {markerSourceId ? 'Markers Live' : '1. Project Markers'}
            </button>
            <label className="btn btn-xs btn-primary" style={{ flex: 1, cursor: 'pointer' }}>
              <Camera size={11} /> 2. Snap / Photo
              <input type="file" accept="image/*" capture="environment" hidden onChange={handlePhotoSelected} />
            </label>
          </div>

          {photoUrl && (
            <>
              <div style={{ display: 'flex', gap: 5 }}>
                <button
                  type="button"
                  className={`btn btn-xs ${tapMode === 'polygon' ? 'btn-active' : ''}`}
                  style={{ flex: 1 }}
                  onClick={() => setTapMode('polygon')}
                >
                  <Sparkles size={11} /> Tap = Map Surface
                </button>
                <button
                  type="button"
                  className={`btn btn-xs ${tapMode === 'mask' ? 'btn-danger-active' : ''}`}
                  style={{ flex: 1 }}
                  onClick={() => setTapMode('mask')}
                >
                  <Scissors size={11} /> Tap = Cutout Mask
                </button>
              </div>

              <div
                ref={stageRef}
                className="spatial-canvas-box"
                onClick={handleStageTap}
                onPointerMove={handleCornerPointerMove}
                onPointerUp={() => setDraggingCorner(null)}
                onPointerLeave={() => setDraggingCorner(null)}
              >
                <img src={photoUrl} alt="Room wall for spatial AI tap mapping" />
                {useCalibration && (
                  <>
                    <svg
                      viewBox="0 0 100 100"
                      preserveAspectRatio="none"
                      style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', pointerEvents: 'none' }}
                    >
                      <polygon
                        points={calibCorners.map((p) => `${p.x * 100},${p.y * 100}`).join(' ')}
                        fill="rgba(56, 189, 248, 0.08)"
                        stroke="#38bdf8"
                        strokeWidth="0.7"
                        strokeDasharray="2 1.5"
                      />
                    </svg>
                    {calibCorners.map((pt, idx) => (
                      <div
                        key={CORNER_LABELS[idx]}
                        className="spatial-corner-dot"
                        style={{
                          left: `${pt.x * 100}%`,
                          top: `${pt.y * 100}%`,
                          background: CORNER_COLORS[idx],
                        }}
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
                  </>
                )}
              </div>

              <div className="toggle-row">
                <span>Use 4-Marker Perspective Homography</span>
                <button
                  type="button"
                  className={`toggle-switch ${useCalibration ? 'on' : ''}`}
                  onClick={() => setUseCalibration((v) => !v)}
                />
              </div>

              <div className="field">
                <div className="field-row">
                  <span className="field-label">AI Edge Sensitivity</span>
                  <span className="field-value">{tolerance}</span>
                </div>
                <input
                  type="range"
                  className="slider"
                  min={14}
                  max={85}
                  step={1}
                  value={tolerance}
                  onChange={(e) => setTolerance(parseInt(e.target.value, 10))}
                />
              </div>

              <button type="button" className="btn btn-xs btn-active-cyan" onClick={handleAutoDetectTv}>
                <Monitor size={12} /> 1-Tap Auto-Detect Dark TV Screen
              </button>
            </>
          )}
        </div>
      )}

      {/* 3. Interactive Hand-Wave Gesture Control */}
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
          <div style={{ fontSize: 11, color: 'var(--text-secondary)', lineHeight: 1.4 }}>
            Wave left/right in front of your iPhone or laptop camera to switch Cues, or raise both hands for a Flash burst (&lt;1% CPU).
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

      {/* 4. AI Room Layout Recommendations */}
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
