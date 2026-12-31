import React, { useEffect, useState } from 'react';
import {
  DEFAULT_CUSTOM_GLSL,
  extractYouTubeVideoId,
  isSafeMediaUrl,
  MAPPING_TEMPLATES,
  SCENE_PALETTES,
  SHADER_LIBRARY,
  YOUTUBE_VJ_PRESETS,
  uid,
  type BlendMode,
  type MappingTemplate,
  type Project,
  type ShaderDefinition,
  type Source,
  type Surface,
  type SurfaceFX,
  type SurfaceType,
  type TestPatternType,
} from '@mogomap/engine';
import {
  Activity,
  ArrowDown,
  ArrowUp,
  Brush,
  Camera,
  CheckCircle2,
  Circle,
  Clock,
  Copy,
  Crop,
  Eye,
  EyeOff,
  FileJson,
  Grid,
  Hexagon,
  Image as ImageIcon,
  Layers,
  Link2,
  Lock,
  Minus,
  Monitor,
  Palette,
  Pause,
  Pentagon,
  Play,
  Plus,
  RotateCcw,
  RotateCw,
  Scissors,
  Sparkles,
  Square,
  Trash2,
  Triangle,
  Type,
  Unlock,
  Upload,
  Video,
  Volume2,
  VolumeX,
  Youtube,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import type { WebGL2Renderer } from '@mogomap/engine';
import { saveMediaBlob } from '../utils/media';
import type { MediaManager } from '../utils/media';
import type { DrawToolMode } from './StageCanvas';

function surfaceIcon(type: SurfaceType) {
  switch (type) {
    case 'quad':
      return <Square size={13} />;
    case 'mesh':
      return <Grid size={13} />;
    case 'triangle':
      return <Triangle size={13} />;
    case 'polygon':
      return <Pentagon size={13} />;
    case 'circle':
      return <Circle size={13} />;
    case 'mask':
      return <Scissors size={13} />;
  }
}

interface SharedProps {
  project: Project;
  selectedSurface: Surface | null;
  selectedVertexIndex: number;
  onSelectSurface: (id: string) => void;
  onAddSurface: (type: SurfaceType) => void;
  onStartDraw: (mode: DrawToolMode) => void;
  onUpdateSurface: (id: string, patch: Partial<Surface>, recordHistory?: boolean) => void;
  onUpdateSurfaceFx: (id: string, patch: Partial<SurfaceFX>, recordHistory?: boolean) => void;
  onDuplicateSurface: (id: string) => void;
  onDeleteSurface: (id: string) => void;
  onMoveSurfaceOrder: (id: string, dir: 'up' | 'down') => void;
  onConvertQuadToMesh: (id: string, cols: number, rows: number) => void;
  onTransformSurface: (id: string, op: 'rotateL' | 'rotateR' | 'scaleUp' | 'scaleDown' | 'reset') => void;
  onInsertPolygonVertex: (id: string, edgeIndex: number) => void;
  onRemovePolygonVertex: (id: string, vertexIndex: number) => void;
  onMatchCropToWall: (id: string) => void;
  onApplyPalette: (paletteId: string, applyAll: boolean) => void;
  onToggleSolo: (id: string) => void;
  onTapBpm: () => void;
  onResyncBpm: () => void;
  onStartBlankCanvas: () => void;
  onStartLaserPaint: () => void;
  onAddSource: (src: Source, assignToSelected?: boolean) => void;
  onAddShaderAndAssign: (shaderId: string, name: string, colorA?: string, colorB?: string) => void;
  onUpdateSource: (id: string, patch: Partial<Source>) => void;
  onDeleteSource: (id: string) => void;
  onLoadTemplate: (templateId: string, keepGeometry?: boolean) => void;
  onSaveCue: (name?: string) => void;
  onDeleteCue: (cueId: string) => void;
  onTriggerCue: (cueId: string) => void;
  onUpdateSettings: (partial: Partial<Project['settings']>) => void;
  mediaManager: MediaManager;
  rendererRef: React.MutableRefObject<WebGL2Renderer | null>;
  onToast: (msg: string) => void;
  onExportJson: () => void;
  onImportJson: (file: File) => void;
  openYouTubeNonce?: number;
}

/* ==================== 1. SURFACES & FREESTYLE DRAWING ==================== */
export const SurfacesView: React.FC<SharedProps> = ({
  project,
  selectedSurface,
  onSelectSurface,
  onAddSurface,
  onStartDraw,
  onStartBlankCanvas,
  onStartLaserPaint,
  onUpdateSurface,
  onDuplicateSurface,
  onDeleteSurface,
  onMoveSurfaceOrder,
  onToggleSolo,
  onUpdateSettings,
  onToast,
}) => {
  const sorted = [...project.surfaces].sort((a, b) => b.zIndex - a.zIndex);

  const handleTracePhoto = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const url = URL.createObjectURL(file);
    onUpdateSettings({ traceImageUrl: url, traceOpacity: 0.48 });
    onToast('Trace backdrop loaded (editor-only, hidden on projector)');
    e.target.value = '';
  };

  return (
    <>
      <div className="section-card">
        <div className="section-header">
          <span>Freestyle Canvas &amp; Shapes</span>
          <span style={{ color: 'var(--accent)', fontFamily: 'var(--font-mono)' }}>{project.surfaces.length}</span>
        </div>
        <div style={{ display: 'flex', gap: 5 }}>
          <button type="button" className="btn btn-xs" style={{ flex: 1 }} onClick={onStartBlankCanvas}>
            <Plus size={12} /> Blank Canvas
          </button>
          <button type="button" className="btn btn-xs btn-active" style={{ flex: 1 }} onClick={onStartLaserPaint}>
            <Brush size={12} /> Laser Paint
          </button>
        </div>
        <div className="add-grid" style={{ gridTemplateColumns: 'repeat(4, 1fr)' }}>
          <button type="button" className="add-tile" onClick={() => onAddSurface('quad')}>
            <Square size={14} /> Quad
          </button>
          <button type="button" className="add-tile" onClick={() => onAddSurface('mesh')}>
            <Grid size={14} /> Mesh
          </button>
          <button type="button" className="add-tile" onClick={() => onAddSurface('circle')}>
            <Circle size={14} /> Circle
          </button>
          <button type="button" className="add-tile" onClick={() => onAddSurface('triangle')}>
            <Triangle size={14} /> Tri
          </button>
          <button type="button" className="add-tile" onClick={() => onStartDraw('polygon')}>
            <Pentagon size={14} /> Poly
          </button>
          <button type="button" className="add-tile" onClick={() => onStartDraw('freehand-polygon')}>
            <Brush size={14} style={{ color: 'var(--accent-gold)' }} /> Trace
          </button>
          <button type="button" className="add-tile" onClick={() => onStartDraw('mask')}>
            <Scissors size={14} /> Mask
          </button>
          <button type="button" className="add-tile" onClick={() => onStartDraw('freehand-mask')}>
            <Brush size={14} style={{ color: '#f43f5e' }} /> Cutout
          </button>
        </div>
      </div>

      <div className="section-card">
        <div className="section-header">
          <span>Layers (Top → Bottom)</span>
          {project.settings.soloSurfaceId && (
            <button
              type="button"
              className="btn btn-xs btn-active"
              onClick={() => onUpdateSettings({ soloSurfaceId: null })}
            >
              Exit Solo
            </button>
          )}
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
          {sorted.length === 0 && (
            <div style={{ fontSize: 11, color: 'var(--text-muted)', textAlign: 'center', padding: '14px 0' }}>
              No surfaces yet. Add a Quad, Trace Brush, or load a Template!
            </div>
          )}
          {sorted.map((s) => {
            const src = project.sources.find((x) => x.id === s.sourceId);
            const sel = selectedSurface?.id === s.id;
            const isSolo = project.settings.soloSurfaceId === s.id;
            return (
              <div key={s.id} className={`list-item ${sel ? 'selected' : ''}`} onClick={() => onSelectSurface(s.id)}>
                <div className="list-item-icon" style={s.type === 'mask' ? { color: '#f43f5e' } : undefined}>
                  {surfaceIcon(s.type)}
                </div>
                <div className="list-item-info">
                  <div className="list-item-title">{s.name}</div>
                  <div className="list-item-meta">
                    {s.type === 'mask' ? (s.maskInverted ? 'INVERT MASK' : 'HOLE MASK') : src ? src.name : 'No source'}
                  </div>
                </div>
                <button
                  type="button"
                  className={`btn btn-xs ${isSolo ? 'btn-active' : 'btn-ghost'}`}
                  style={{ width: 22, padding: 0, fontFamily: 'var(--font-mono)', fontWeight: 700 }}
                  title="Solo this surface"
                  onClick={(e) => {
                    e.stopPropagation();
                    onToggleSolo(s.id);
                  }}
                >
                  S
                </button>
                <button
                  type="button"
                  className="btn btn-xs btn-ghost"
                  style={{ width: 22, padding: 0 }}
                  onClick={(e) => {
                    e.stopPropagation();
                    onUpdateSurface(s.id, { visible: !s.visible }, true);
                  }}
                >
                  {s.visible ? <Eye size={12} /> : <EyeOff size={12} style={{ opacity: 0.45 }} />}
                </button>
                <button
                  type="button"
                  className="btn btn-xs btn-ghost"
                  style={{ width: 22, padding: 0 }}
                  onClick={(e) => {
                    e.stopPropagation();
                    onUpdateSurface(s.id, { locked: !s.locked }, true);
                  }}
                >
                  {s.locked ? <Lock size={12} style={{ color: 'var(--accent)' }} /> : <Unlock size={12} style={{ opacity: 0.45 }} />}
                </button>
              </div>
            );
          })}
        </div>

        {selectedSurface && (
          <div style={{ display: 'flex', gap: 4, paddingTop: 4, borderTop: '1px solid var(--border-subtle)' }}>
            <button type="button" className="btn btn-xs" style={{ flex: 1 }} onClick={() => onMoveSurfaceOrder(selectedSurface.id, 'up')}>
              <ArrowUp size={11} /> Up
            </button>
            <button type="button" className="btn btn-xs" style={{ flex: 1 }} onClick={() => onMoveSurfaceOrder(selectedSurface.id, 'down')}>
              <ArrowDown size={11} /> Down
            </button>
            <button type="button" className="btn btn-xs" onClick={() => onDuplicateSurface(selectedSurface.id)} title="Duplicate">
              <Copy size={11} />
            </button>
            <button
              type="button"
              className="btn btn-xs btn-danger-ghost"
              onClick={() => onDeleteSurface(selectedSurface.id)}
              title="Delete surface"
            >
              <Trash2 size={11} />
            </button>
          </div>
        )}
      </div>

      {/* Camera Photo Tracing Reference (Editor-only!) */}
      <div className="section-card">
        <div className="section-header">
          <span>Wall Trace Photo</span>
          <span style={{ fontSize: 9.5, color: 'var(--accent-cyan)' }}>Editor Only</span>
        </div>
        <div style={{ fontSize: 11, color: 'var(--text-secondary)' }}>
          Snap your room wall or object from your iPhone 16 Pro Max, then use <strong>Trace</strong> or <strong>Cutout</strong> brush right over it!
        </div>
        <div style={{ display: 'flex', gap: 6 }}>
          <label className="btn btn-sm" style={{ flex: 1, cursor: 'pointer' }}>
            <Camera size={13} /> Snap / Load Photo
            <input type="file" accept="image/*" capture="environment" hidden onChange={handleTracePhoto} />
          </label>
          {project.settings.traceImageUrl && (
            <button
              type="button"
              className="btn btn-sm btn-danger-ghost"
              onClick={() => onUpdateSettings({ traceImageUrl: null })}
            >
              Clear
            </button>
          )}
        </div>
        {project.settings.traceImageUrl && (
          <div className="field">
            <div className="field-row">
              <span className="field-label">Trace Opacity</span>
              <span className="field-value">{Math.round(project.settings.traceOpacity * 100)}%</span>
            </div>
            <input
              type="range"
              className="slider"
              min={0.05}
              max={0.85}
              step={0.01}
              value={project.settings.traceOpacity}
              onChange={(e) => onUpdateSettings({ traceOpacity: parseFloat(e.target.value) })}
            />
          </div>
        )}
      </div>
    </>
  );
};

/* ==================== 2. SOURCES, YOUTUBE, MEDIA & 32 GPU VISUALS ==================== */
export const SourcesView: React.FC<SharedProps> = ({
  project,
  selectedSurface,
  onAddSource,
  onAddShaderAndAssign,
  onUpdateSource,
  onDeleteSource,
  onUpdateSurface,
  mediaManager,
  onToast,
  openYouTubeNonce = 0,
}) => {
  const [showYtBox, setShowYtBox] = useState(openYouTubeNonce > 0);
  const [ytInput, setYtInput] = useState('');
  const [showUrlBox, setShowUrlBox] = useState(false);
  const [mediaUrlInput, setMediaUrlInput] = useState('');
  const [shaderFilter, setShaderFilter] = useState<'All' | ShaderDefinition['category']>('All');

  useEffect(() => {
    if (openYouTubeNonce > 0) {
      setShowYtBox(true);
      setShowUrlBox(false);
    }
  }, [openYouTubeNonce]);

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>, kind: 'image' | 'video') => {
    const file = e.target.files?.[0];
    if (!file) return;
    const key = uid('media');
    await saveMediaBlob(key, file);
    const url = URL.createObjectURL(file);
    const src: Source = {
      id: uid('src'),
      name: file.name.replace(/\.[^.]+$/, ''),
      type: kind,
      mediaKey: key,
      mediaUrl: url,
      mediaName: file.name,
      mimeType: file.type,
      loop: true,
      muted: true,
      playbackRate: 1,
    };
    onAddSource(src, true);
    onToast(`Added ${kind}: ${src.name}`);
    e.target.value = '';
  };

  const addYouTubeById = (vid: string, label?: string) => {
    onAddSource(
      {
        id: uid('src'),
        name: label ? `YouTube · ${label}` : `YouTube (${vid})`,
        type: 'youtube',
        youtubeVideoId: vid,
        muted: true,
        loop: true,
      },
      true,
    );
    setYtInput('');
    setShowYtBox(false);
    onToast('YouTube mapped! Tap "YT Play" or "Control YT" below stage if iOS pauses.');
  };

  const handleAddYouTube = () => {
    const vid = extractYouTubeVideoId(ytInput);
    if (!vid) {
      onToast('Paste any YouTube link (youtube.com/watch?v=..., youtu.be/..., or Shorts)');
      return;
    }
    addYouTubeById(vid);
  };

  const handleAddMediaUrl = (kind: 'video' | 'image') => {
    const trimmed = mediaUrlInput.trim();
    if (!isSafeMediaUrl(trimmed)) {
      onToast('Enter a valid https:// or http:// direct media URL');
      return;
    }
    onAddSource(
      {
        id: uid('src'),
        name: kind === 'video' ? 'Web Video Loop' : 'Web Image Texture',
        type: kind,
        mediaUrl: trimmed,
        loop: true,
        muted: true,
        playbackRate: 1,
      },
      true,
    );
    setMediaUrlInput('');
    setShowUrlBox(false);
    onToast(`Added remote ${kind} URL`);
  };

  const handleCameraInput = async () => {
    const id = uid('src');
    const src: Source = {
      id,
      name: 'Live Camera Feed',
      type: 'camera',
      facingMode: 'environment',
    };
    onAddSource(src, true);
    const res = await mediaManager.attachCamera(id, 'environment');
    if (res.ok) onToast('Live camera feed active');
    else onToast(res.error || 'Camera unavailable');
  };

  const handleScreenCapture = async () => {
    const id = uid('src');
    const src: Source = {
      id,
      name: 'Live Screen / Tab',
      type: 'screen',
    };
    onAddSource(src, true);
    const res = await mediaManager.attachScreen(id);
    if (res.ok) onToast('Live screen/tab capture active');
    else onToast(res.error || 'Screen capture cancelled');
  };

  const addSpecial = (type: 'countdown' | 'text' | 'color' | 'test-pattern') => {
    if (type === 'countdown') {
      onAddSource({
        id: uid('src'),
        name: 'NYE 2027 Countdown',
        type: 'countdown',
        color: '#ffd25a',
        colorB: '#ff6b2b',
        countdownTarget: 'nye-next',
        countdownCelebrationText: 'HAPPY NEW YEAR 2027',
        subtitle: 'COUNTING DOWN TO MIDNIGHT',
      });
      onToast('Countdown added to active surface');
    } else if (type === 'text') {
      onAddSource({
        id: uid('src'),
        name: 'Headline Banner',
        type: 'text',
        text: 'HAPPY 2027',
        subtitle: 'WELCOME TO THE PARTY',
        fontStyle: 'display',
        color: '#ffd25a',
        colorB: '#ff6b2b',
        textGlow: true,
        textBgTransparent: false,
      });
      onToast('Text banner added');
    } else if (type === 'color') {
      onAddSource({
        id: uid('src'),
        name: 'Color / Gradient',
        type: 'color',
        color: '#ff6b2b',
        colorB: '#0ea5e9',
        gradientAngle: 135,
      });
    } else {
      onAddSource({
        id: uid('src'),
        name: 'MoGo 4 Focus Grid',
        type: 'test-pattern',
        testPattern: 'mogo4-focus',
      });
    }
  };

  const filteredShaders =
    shaderFilter === 'All'
      ? SHADER_LIBRARY
      : SHADER_LIBRARY.filter((s) => s.category === shaderFilter);

  return (
    <>
      <div className="section-card">
        <div className="section-header">
          <span>Add Media, YouTube &amp; Live</span>
        </div>
        <div className="add-grid" style={{ gridTemplateColumns: 'repeat(4, 1fr)' }}>
          <label className="add-tile" style={{ cursor: 'pointer' }}>
            <Video size={14} /> Video
            <input type="file" accept="video/*" hidden onChange={(e) => void handleFileUpload(e, 'video')} />
          </label>
          <label className="add-tile" style={{ cursor: 'pointer' }}>
            <ImageIcon size={14} /> Photo
            <input type="file" accept="image/*" hidden onChange={(e) => void handleFileUpload(e, 'image')} />
          </label>
          <button
            type="button"
            className="add-tile"
            style={showYtBox ? { borderColor: '#ff4d4d', color: '#ff7070', background: 'rgba(255,77,77,0.12)' } : undefined}
            onClick={() => {
              setShowYtBox((v) => !v);
              setShowUrlBox(false);
            }}
          >
            <Youtube size={14} style={{ color: '#ff4d4d' }} /> YouTube
          </button>
          <button
            type="button"
            className="add-tile"
            style={showUrlBox ? { borderColor: 'var(--accent-cyan)', color: 'var(--accent-cyan)' } : undefined}
            onClick={() => {
              setShowUrlBox((v) => !v);
              setShowYtBox(false);
            }}
          >
            <Link2 size={14} /> URL
          </button>
          <button type="button" className="add-tile" onClick={() => addSpecial('countdown')}>
            <Clock size={14} style={{ color: 'var(--accent-gold)' }} /> NYE
          </button>
          <button type="button" className="add-tile" onClick={() => addSpecial('text')}>
            <Type size={14} /> Text
          </button>
          <button type="button" className="add-tile" onClick={() => void handleCameraInput()}>
            <Camera size={14} /> Cam
          </button>
          <button type="button" className="add-tile" onClick={() => void handleScreenCapture()}>
            <Monitor size={14} /> Tab
          </button>
        </div>
        <div style={{ display: 'flex', gap: 5 }}>
          <button type="button" className="btn btn-xs" style={{ flex: 1 }} onClick={() => addSpecial('color')}>
            <Palette size={11} /> Color / Grad
          </button>
          <button type="button" className="btn btn-xs" style={{ flex: 1 }} onClick={() => addSpecial('test-pattern')}>
            <Grid size={11} /> Test Grid
          </button>
        </div>

        {/* Inline YouTube Perspective-Warp Box + 1-Tap 4K VJ Presets */}
        {showYtBox && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 7, paddingTop: 7, borderTop: '1px solid var(--border-subtle)' }}>
            <div style={{ fontSize: 10.5, color: 'var(--text-secondary)', lineHeight: 1.4 }}>
              Paste any YouTube URL (or tap a ready-to-play 4K loop below). On iPhone, tap <strong>Control YT</strong> on the canvas to play/unmute!
            </div>
            <div style={{ display: 'flex', gap: 5 }}>
              <input
                type="text"
                className="input"
                placeholder="Paste YouTube link or Shorts URL..."
                value={ytInput}
                onChange={(e) => setYtInput(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && handleAddYouTube()}
              />
              <button type="button" className="btn btn-sm btn-primary" onClick={handleAddYouTube}>
                Add
              </button>
            </div>
            <div className="yt-preset-grid">
              {YOUTUBE_VJ_PRESETS.map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  className="yt-preset-chip"
                  onClick={() => addYouTubeById(preset.id, preset.name)}
                >
                  <Youtube size={11} style={{ color: '#ff4d4d', flexShrink: 0 }} />
                  <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{preset.name}</span>
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Inline Direct Image/Video URL Box */}
        {showUrlBox && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6, paddingTop: 6, borderTop: '1px solid var(--border-subtle)' }}>
            <div style={{ fontSize: 10.5, color: 'var(--text-secondary)' }}>
              Direct .mp4/.webm video or .png/.jpg image URL (CORS-enabled):
            </div>
            <input
              type="text"
              className="input"
              placeholder="https://.../loop.mp4"
              value={mediaUrlInput}
              onChange={(e) => setMediaUrlInput(e.target.value)}
            />
            <div style={{ display: 'flex', gap: 5 }}>
              <button type="button" className="btn btn-xs btn-primary" style={{ flex: 1 }} onClick={() => handleAddMediaUrl('video')}>
                Add Video URL
              </button>
              <button type="button" className="btn btn-xs" style={{ flex: 1 }} onClick={() => handleAddMediaUrl('image')}>
                Add Image URL
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Active Project Sources */}
      <div className="section-card">
        <div className="section-header">
          <span>Project Sources</span>
          <span style={{ fontFamily: 'var(--font-mono)' }}>{project.sources.length}</span>
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
          {project.sources.map((src) => {
            const assigned = selectedSurface?.sourceId === src.id;
            return (
              <div
                key={src.id}
                className={`list-item ${assigned ? 'selected' : ''}`}
                onClick={() => {
                  if (selectedSurface && selectedSurface.type !== 'mask') {
                    onUpdateSurface(selectedSurface.id, { sourceId: src.id, visible: true }, true);
                  } else {
                    const topNonMask = [...project.surfaces]
                      .sort((a, b) => b.zIndex - a.zIndex)
                      .find((s) => s.type !== 'mask');
                    if (topNonMask) {
                      onUpdateSurface(topNonMask.id, { sourceId: src.id, visible: true }, true);
                    }
                  }
                }}
              >
                <div className="list-item-icon">
                  {src.type === 'countdown' ? (
                    <Clock size={12} style={{ color: 'var(--accent-gold)' }} />
                  ) : src.type === 'youtube' ? (
                    <Youtube size={12} style={{ color: '#ff4d4d' }} />
                  ) : src.type === 'text' ? (
                    <Type size={12} />
                  ) : src.type === 'video' ? (
                    <Video size={12} />
                  ) : src.type === 'image' ? (
                    <ImageIcon size={12} />
                  ) : src.type === 'color' ? (
                    <Palette size={12} />
                  ) : (
                    <Sparkles size={12} />
                  )}
                </div>
                <div className="list-item-info">
                  <div className="list-item-title">{src.name}</div>
                  <div className="list-item-meta">{src.type.toUpperCase()}</div>
                </div>
                {src.type === 'youtube' && (
                  <button
                    type="button"
                    className="btn btn-xs btn-ghost"
                    style={{ width: 22, padding: 0 }}
                    title={src.muted !== false ? 'Unmute YouTube' : 'Mute YouTube'}
                    onClick={(e) => {
                      e.stopPropagation();
                      onUpdateSource(src.id, { muted: src.muted === false });
                    }}
                  >
                    {src.muted !== false ? <VolumeX size={11} /> : <Volume2 size={11} style={{ color: 'var(--accent-gold)' }} />}
                  </button>
                )}
                {src.type === 'video' && (
                  <button
                    type="button"
                    className="btn btn-xs btn-ghost"
                    style={{ width: 22, padding: 0 }}
                    onClick={(e) => {
                      e.stopPropagation();
                      onUpdateSource(src.id, { paused: !src.paused });
                    }}
                  >
                    {src.paused ? <Play size={11} /> : <Pause size={11} />}
                  </button>
                )}
                <button
                  type="button"
                  className="btn btn-xs btn-ghost btn-danger-ghost"
                  style={{ width: 22, padding: 0 }}
                  onClick={(e) => {
                    e.stopPropagation();
                    onDeleteSource(src.id);
                  }}
                >
                  <Trash2 size={11} />
                </button>
              </div>
            );
          })}
        </div>
      </div>

      {/* Built-in 32 Live GPU Visuals & Architectural Textures */}
      <div className="section-card">
        <div className="section-header">
          <span>Live GPU Visuals &amp; Textures</span>
          <span style={{ color: 'var(--accent-gold)', fontFamily: 'var(--font-mono)' }}>
            {filteredShaders.length}/{SHADER_LIBRARY.length}
          </span>
        </div>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4 }}>
          {(['All', 'Party', 'Texture', 'Laser Filter', 'Ambient', 'Geometric', 'Nature', 'Audio'] as const).map((cat) => (
            <button
              key={cat}
              type="button"
              className={`btn btn-xs ${shaderFilter === cat ? 'btn-active' : 'btn-ghost'}`}
              onClick={() => setShaderFilter(cat)}
            >
              {cat}
            </button>
          ))}
        </div>
        <div className="shader-grid">
          {filteredShaders.map((sh) => {
            const activeSrc = project.sources.find((s) => s.id === selectedSurface?.sourceId);
            const isAct = activeSrc?.type === 'shader' && activeSrc.shaderId === sh.id;
            return (
              <button
                key={sh.id}
                type="button"
                className={`shader-card ${isAct ? 'active' : ''}`}
                onClick={() => {
                  onAddShaderAndAssign(sh.id, sh.name, sh.defaultColorA, sh.defaultColorB);
                  onToast(`Visual: ${sh.name}`);
                }}
              >
                <div
                  className="shader-swatch"
                  style={{
                    background: `linear-gradient(135deg, ${sh.defaultColorA}, #101216 58%, ${sh.defaultColorB})`,
                  }}
                />
                <div>
                  <div style={{ fontSize: 11.5, fontWeight: 600, color: 'var(--text-primary)' }}>{sh.name}</div>
                  <div style={{ fontSize: 9.5, color: 'var(--text-muted)' }}>{sh.category}</div>
                </div>
              </button>
            );
          })}
        </div>
      </div>
    </>
  );
};

/* ==================== 3. TEMPLATES LIBRARY (21 TEMPLATES) ==================== */
export const TemplatesView: React.FC<SharedProps> = ({
  onLoadTemplate,
  onExportJson,
  onImportJson,
  onToast,
}) => {
  const [keepGeo, setKeepGeo] = useState(false);
  const [catFilter, setCatFilter] = useState<'All' | MappingTemplate['category']>('All');

  const filteredTemplates =
    catFilter === 'All'
      ? MAPPING_TEMPLATES
      : MAPPING_TEMPLATES.filter((t) => t.category === catFilter);

  return (
    <>
      <div className="section-card">
        <div className="section-header">
          <span>21 Ready-Made Stages</span>
          <span style={{ color: 'var(--accent-gold)', fontFamily: 'var(--font-mono)' }}>
            {filteredTemplates.length}/{MAPPING_TEMPLATES.length}
          </span>
        </div>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4 }}>
          {(['All', 'Event', 'Home', 'Architectural', 'Creative', 'Calibration'] as const).map((cat) => (
            <button
              key={cat}
              type="button"
              className={`btn btn-xs ${catFilter === cat ? 'btn-active' : 'btn-ghost'}`}
              onClick={() => setCatFilter(cat)}
            >
              {cat}
            </button>
          ))}
        </div>
        <div className="toggle-row" style={{ paddingTop: 4, borderTop: '1px solid var(--border-subtle)' }}>
          <span>Keep my current warp shapes</span>
          <button
            type="button"
            className={`toggle-switch ${keepGeo ? 'on' : ''}`}
            onClick={() => setKeepGeo((v) => !v)}
          />
        </div>
        <div style={{ display: 'flex', gap: 6 }}>
          <button type="button" className="btn btn-sm" style={{ flex: 1 }} onClick={onExportJson}>
            <FileJson size={13} /> Save .mogomap
          </button>
          <label className="btn btn-sm" style={{ flex: 1, cursor: 'pointer' }}>
            <Upload size={13} /> Load File
            <input
              type="file"
              accept=".json,.mogomap"
              hidden
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) onImportJson(f);
                e.target.value = '';
              }}
            />
          </label>
        </div>
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        {filteredTemplates.map((tpl) => (
          <button
            key={tpl.id}
            type="button"
            className="template-card"
            onClick={() => {
              onLoadTemplate(tpl.id, keepGeo);
              onToast(`Loaded: ${tpl.name}`);
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6 }}>
              <span className="template-title">{tpl.name}</span>
              <span className="tag">{tpl.category}</span>
            </div>
            <div className="template-desc">{tpl.description}</div>
            <div className="tag-row">
              {tpl.tags.map((t) => (
                <span key={t} className={`tag ${tpl.id === 'nye-2027' || t === 'YouTube' ? 'tag-nye' : ''}`}>
                  {t}
                </span>
              ))}
            </div>
          </button>
        ))}
      </div>
    </>
  );
};

/* ==================== 4. LIVE CUES / SHOW DECK ==================== */
export const CuesView: React.FC<SharedProps> = ({
  project,
  onSaveCue,
  onDeleteCue,
  onTriggerCue,
  onUpdateSettings,
  onToast,
}) => {
  const [newName, setNewName] = useState('');

  return (
    <>
      <div className="section-card">
        <div className="section-header">
          <span>Capture Current Look</span>
        </div>
        <div style={{ display: 'flex', gap: 6 }}>
          <input
            type="text"
            className="input"
            placeholder="e.g. Champagne Toast"
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                onSaveCue(newName);
                setNewName('');
                onToast('Cue saved');
              }
            }}
          />
          <button
            type="button"
            className="btn btn-sm btn-primary"
            onClick={() => {
              onSaveCue(newName);
              setNewName('');
              onToast('Cue saved');
            }}
          >
            <Plus size={14} /> Save
          </button>
        </div>

        <div className="toggle-row" style={{ marginTop: 4 }}>
          <span>Auto-Pilot Cycle</span>
          <button
            type="button"
            className={`toggle-switch ${project.settings.autoAdvanceCues ? 'on' : ''}`}
            onClick={() => onUpdateSettings({ autoAdvanceCues: !project.settings.autoAdvanceCues })}
          />
        </div>
        {project.settings.autoAdvanceCues && (
          <div className="field">
            <div className="field-row">
              <span className="field-label">Switch Every</span>
              <span className="field-value">{project.settings.autoAdvanceSec}s</span>
            </div>
            <input
              type="range"
              className="slider"
              min={4}
              max={60}
              step={1}
              value={project.settings.autoAdvanceSec}
              onChange={(e) => onUpdateSettings({ autoAdvanceSec: parseInt(e.target.value, 10) })}
            />
          </div>
        )}
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: 7 }}>
        {project.cues.length === 0 && (
          <div style={{ fontSize: 11, color: 'var(--text-muted)', textAlign: 'center', padding: 18 }}>
            Save different color/shader states as Cues to crossfade smoothly while keeping your wall mapping locked!
          </div>
        )}
        {project.cues.map((cue) => {
          const isAct = project.settings.activeCueId === cue.id;
          return (
            <div key={cue.id} className={`cue-pad ${isAct ? 'active' : ''}`} onClick={() => onTriggerCue(cue.id)}>
              <div className="cue-bar" style={{ background: cue.accentColor }} />
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ fontWeight: 700, fontSize: 12.5, display: 'flex', alignItems: 'center', gap: 6 }}>
                  {cue.name}
                  {isAct && <CheckCircle2 size={12} style={{ color: 'var(--accent)' }} />}
                </div>
                <div style={{ fontSize: 10.5, color: 'var(--text-secondary)' }}>
                  {cue.notes || `Crossfade ${cue.transitionMs}ms`}
                </div>
              </div>
              <button
                type="button"
                className="btn btn-xs btn-ghost btn-danger-ghost"
                style={{ width: 24, padding: 0 }}
                onClick={(e) => {
                  e.stopPropagation();
                  onDeleteCue(cue.id);
                }}
              >
                <Trash2 size={12} />
              </button>
            </div>
          );
        })}
      </div>
    </>
  );
};

/* ==================== 5. INSPECTOR: TRANSFORM, WARP & INPUT CROP ==================== */
export const InspectorTransformView: React.FC<SharedProps> = ({
  project,
  selectedSurface,
  selectedVertexIndex,
  onUpdateSurface,
  onUpdateSurfaceFx,
  onConvertQuadToMesh,
  onTransformSurface,
  onInsertPolygonVertex,
  onRemovePolygonVertex,
  onMatchCropToWall,
  onUpdateSource,
  onToast,
}) => {
  const [ytEdit, setYtEdit] = useState('');

  if (!selectedSurface) {
    return (
      <div className="section-card" style={{ textAlign: 'center', color: 'var(--text-muted)', padding: '24px 12px' }}>
        <Layers size={22} style={{ margin: '0 auto 8px', opacity: 0.5 }} />
        <div>Select a surface on the canvas or layer list to adjust perspective, Input Crop, or FX.</div>
      </div>
    );
  }

  const assignedSrc = project.sources.find((s) => s.id === selectedSurface.sourceId) ?? null;
  const crop = selectedSurface.fx.crop;

  const setCrop = (patch: Partial<SurfaceFX['crop']>) => {
    const next = { ...crop, ...patch };
    next.x = Math.max(0, Math.min(0.95, next.x));
    next.y = Math.max(0, Math.min(0.95, next.y));
    next.w = Math.max(0.05, Math.min(1 - next.x, next.w));
    next.h = Math.max(0.05, Math.min(1 - next.y, next.h));
    onUpdateSurfaceFx(selectedSurface.id, { crop: next });
  };

  return (
    <>
      <div className="section-card">
        <div className="field">
          <span className="field-label">Surface Name</span>
          <input
            type="text"
            className="input"
            value={selectedSurface.name}
            onChange={(e) => onUpdateSurface(selectedSurface.id, { name: e.target.value })}
          />
        </div>

        <div className="field-row">
          <span className="field-label">Type</span>
          <span className="tag" style={{ textTransform: 'uppercase' }}>{selectedSurface.type}</span>
        </div>

        {selectedSurface.type !== 'mask' && (
          <div className="field">
            <span className="field-label">Assigned Source</span>
            <select
              className="select"
              value={selectedSurface.sourceId ?? ''}
              onChange={(e) => onUpdateSurface(selectedSurface.id, { sourceId: e.target.value || null }, true)}
            >
              <option value="">— None —</option>
              {project.sources.map((src) => (
                <option key={src.id} value={src.id}>
                  {src.name} ({src.type})
                </option>
              ))}
            </select>
          </div>
        )}

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 4 }}>
          <button type="button" className="btn btn-xs" onClick={() => onTransformSurface(selectedSurface.id, 'rotateL')} title="Rotate -5°">
            <RotateCcw size={12} />
          </button>
          <button type="button" className="btn btn-xs" onClick={() => onTransformSurface(selectedSurface.id, 'rotateR')} title="Rotate +5°">
            <RotateCw size={12} />
          </button>
          <button type="button" className="btn btn-xs" onClick={() => onTransformSurface(selectedSurface.id, 'scaleDown')} title="Shrink">
            <ZoomOut size={12} />
          </button>
          <button type="button" className="btn btn-xs" onClick={() => onTransformSurface(selectedSurface.id, 'scaleUp')} title="Enlarge">
            <ZoomIn size={12} />
          </button>
        </div>

        <button type="button" className="btn btn-sm" onClick={() => onTransformSurface(selectedSurface.id, 'reset')}>
          Reset Geometry Frame
        </button>
      </div>

      {/* Mesh Warping + Smooth Bicubic Curves */}
      {(selectedSurface.type === 'quad' || selectedSurface.type === 'circle' || selectedSurface.type === 'mesh') && (
        <div className="section-card">
          <div className="section-header">
            <span>Warp Grid / Curved Mesh</span>
            {selectedSurface.type === 'mesh' && (
              <span style={{ color: 'var(--accent)' }}>
                {selectedSurface.meshCols}×{selectedSurface.meshRows}
              </span>
            )}
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 5 }}>
            {[3, 4, 6].map((n) => (
              <button
                key={n}
                type="button"
                className={`btn btn-xs ${selectedSurface.type === 'mesh' && selectedSurface.meshCols === n ? 'btn-active' : ''}`}
                onClick={() => {
                  onConvertQuadToMesh(selectedSurface.id, n, n);
                  onToast(`Converted to ${n}×${n} smooth curved warp mesh`);
                }}
              >
                {n}×{n} Mesh
              </button>
            ))}
          </div>
          {selectedSurface.type === 'mesh' && (
            <div className="toggle-row" style={{ marginTop: 2 }}>
              <span>Smooth Bicubic Curves</span>
              <button
                type="button"
                className={`toggle-switch ${selectedSurface.smoothMesh !== false ? 'on' : ''}`}
                onClick={() => onUpdateSurface(selectedSurface.id, { smoothMesh: selectedSurface.smoothMesh === false }, true)}
              />
            </div>
          )}
        </div>
      )}

      {/* Polygon / Mask Vertex Sculpting */}
      {(selectedSurface.type === 'polygon' || selectedSurface.type === 'mask') && (
        <div className="section-card">
          <div className="section-header">
            <span>Polygon Vertices</span>
            <span style={{ fontFamily: 'var(--font-mono)' }}>{selectedSurface.points.length} pts</span>
          </div>
          <div className="toggle-row">
            <span>Smooth Organic Curves</span>
            <button
              type="button"
              className={`toggle-switch ${selectedSurface.smoothPolygon ? 'on' : ''}`}
              onClick={() => onUpdateSurface(selectedSurface.id, { smoothPolygon: !selectedSurface.smoothPolygon }, true)}
            />
          </div>
          <div style={{ fontSize: 10.5, color: 'var(--text-secondary)' }}>
            Tip: Tap any cyan midpoint dot on the canvas to split an edge!
          </div>
          <div style={{ display: 'flex', gap: 5 }}>
            <button
              type="button"
              className="btn btn-xs"
              style={{ flex: 1 }}
              onClick={() => onInsertPolygonVertex(selectedSurface.id, selectedVertexIndex)}
            >
              <Plus size={11} /> Insert Pt
            </button>
            <button
              type="button"
              className="btn btn-xs btn-danger-ghost"
              style={{ flex: 1 }}
              disabled={selectedSurface.points.length <= 3}
              onClick={() => onRemovePolygonVertex(selectedSurface.id, selectedVertexIndex)}
            >
              <Minus size={11} /> Delete Pt #{selectedVertexIndex + 1}
            </button>
          </div>
        </div>
      )}

      {/* MadMapper-Style Input Slice / UV Crop Editor */}
      {selectedSurface.type !== 'mask' && assignedSrc?.type !== 'youtube' && (
        <div className="section-card">
          <div className="section-header">
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
              <Crop size={11} /> Input Slice / Crop
            </span>
            <button
              type="button"
              className="btn btn-xs btn-ghost"
              onClick={() => setCrop({ x: 0, y: 0, w: 1, h: 1 })}
            >
              Full
            </button>
          </div>
          <div className="crop-preview-box">
            <div className="crop-preview-grid" />
            <div
              className="crop-preview-rect"
              style={{
                left: `${crop.x * 100}%`,
                top: `${crop.y * 100}%`,
                width: `${crop.w * 100}%`,
                height: `${crop.h * 100}%`,
              }}
            />
          </div>
          <button
            type="button"
            className="btn btn-xs btn-active-cyan"
            onClick={() => {
              onMatchCropToWall(selectedSurface.id);
              onToast('Input slice matched to surface wall position!');
            }}
          >
            Match Slice to Wall Position
          </button>
          {(
            [
              ['x', 'Offset X', 0, 0.9],
              ['y', 'Offset Y', 0, 0.9],
              ['w', 'Width', 0.05, 1],
              ['h', 'Height', 0.05, 1],
            ] as ['x' | 'y' | 'w' | 'h', string, number, number][]
          ).map(([k, label, min, max]) => (
            <div className="field" key={k}>
              <div className="field-row">
                <span className="field-label">{label}</span>
                <span className="field-value">{Math.round(crop[k] * 100)}%</span>
              </div>
              <input
                type="range"
                className="slider"
                min={min}
                max={max}
                step={0.01}
                value={crop[k]}
                onChange={(e) => setCrop({ [k]: parseFloat(e.target.value) })}
              />
            </div>
          ))}
        </div>
      )}

      {/* Mask Controls */}
      {selectedSurface.type === 'mask' && (
        <div className="section-card">
          <div className="section-header">
            <span>Mask Settings</span>
          </div>
          <div className="toggle-row">
            <span>Invert Mask (Keep Inside Only)</span>
            <button
              type="button"
              className={`toggle-switch ${selectedSurface.maskInverted ? 'on' : ''}`}
              onClick={() => onUpdateSurface(selectedSurface.id, { maskInverted: !selectedSurface.maskInverted }, true)}
            />
          </div>
          <div className="field">
            <div className="field-row">
              <span className="field-label">Mask Feather Blur</span>
              <span className="field-value">{Math.round(selectedSurface.maskFeather * 1000)}</span>
            </div>
            <input
              type="range"
              className="slider"
              min={0}
              max={0.08}
              step={0.002}
              value={selectedSurface.maskFeather}
              onChange={(e) => onUpdateSurface(selectedSurface.id, { maskFeather: parseFloat(e.target.value) })}
            />
          </div>
        </div>
      )}

      {/* Special Source Inspector: YouTube Embed Controls */}
      {assignedSrc?.type === 'youtube' && (
        <div className="section-card" style={{ borderColor: 'rgba(255,77,77,0.35)' }}>
          <div className="section-header">
            <span style={{ color: '#ff7070' }}>YouTube Warped Video</span>
            <span style={{ fontFamily: 'var(--font-mono)' }}>{assignedSrc.youtubeVideoId}</span>
          </div>
          <div style={{ display: 'flex', gap: 5 }}>
            <input
              type="text"
              className="input"
              placeholder="Paste new YouTube URL..."
              value={ytEdit}
              onChange={(e) => setYtEdit(e.target.value)}
            />
            <button
              type="button"
              className="btn btn-xs btn-primary"
              onClick={() => {
                const vid = extractYouTubeVideoId(ytEdit);
                if (!vid) {
                  onToast('Invalid YouTube URL');
                  return;
                }
                onUpdateSource(assignedSrc.id, { youtubeVideoId: vid, name: `YouTube (${vid})` });
                setYtEdit('');
                onToast('YouTube video updated!');
              }}
            >
              Set
            </button>
          </div>
          <div className="yt-preset-grid">
            {YOUTUBE_VJ_PRESETS.slice(0, 4).map((preset) => (
              <button
                key={preset.id}
                type="button"
                className="yt-preset-chip"
                onClick={() => {
                  onUpdateSource(assignedSrc.id, { youtubeVideoId: preset.id, name: `YouTube · ${preset.name}` });
                  onToast(`Switched to ${preset.name}`);
                }}
              >
                <Youtube size={10} style={{ color: '#ff4d4d', flexShrink: 0 }} />
                <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{preset.name}</span>
              </button>
            ))}
          </div>
          <button
            type="button"
            className="btn btn-xs"
            onClick={() => onUpdateSource(assignedSrc.id, { muted: assignedSrc.muted === false })}
          >
            {assignedSrc.muted !== false ? <VolumeX size={12} /> : <Volume2 size={12} />}
            {assignedSrc.muted !== false ? 'Muted (Autoplay Safe)' : 'Sound Enabled'}
          </button>
        </div>
      )}

      {/* Special Source Inspector: Solid / Gradient Color Controls */}
      {assignedSrc?.type === 'color' && (
        <div className="section-card">
          <div className="section-header">
            <span>Color &amp; Gradient Fill</span>
          </div>
          <div style={{ display: 'flex', gap: 6 }}>
            <label className="color-input-wrap">
              <input
                type="color"
                value={assignedSrc.color ?? '#ff6b2b'}
                onChange={(e) => onUpdateSource(assignedSrc.id, { color: e.target.value })}
              />
              <span className="color-hex">{assignedSrc.color ?? '#ff6b2b'}</span>
            </label>
            <label className="color-input-wrap">
              <input
                type="color"
                value={assignedSrc.colorB ?? assignedSrc.color ?? '#0ea5e9'}
                onChange={(e) => onUpdateSource(assignedSrc.id, { colorB: e.target.value })}
              />
              <span className="color-hex">{assignedSrc.colorB ?? '#0ea5e9'}</span>
            </label>
          </div>
          <div className="field">
            <div className="field-row">
              <span className="field-label">Gradient Angle</span>
              <span className="field-value">{Math.round(assignedSrc.gradientAngle ?? 135)}°</span>
            </div>
            <input
              type="range"
              className="slider"
              min={0}
              max={360}
              step={5}
              value={assignedSrc.gradientAngle ?? 135}
              onChange={(e) => onUpdateSource(assignedSrc.id, { gradientAngle: parseInt(e.target.value, 10) })}
            />
          </div>
        </div>
      )}

      {/* Special Source Inspector: NYE Countdown Controls */}
      {assignedSrc?.type === 'countdown' && (
        <div className="section-card" style={{ borderColor: 'rgba(255,210,90,0.35)' }}>
          <div className="section-header">
            <span style={{ color: 'var(--accent-gold)' }}>NYE 2027 Countdown</span>
          </div>
          <div className="field">
            <span className="field-label">Subtitle</span>
            <input
              type="text"
              className="input"
              value={assignedSrc.subtitle ?? ''}
              onChange={(e) => onUpdateSource(assignedSrc.id, { subtitle: e.target.value })}
            />
          </div>
          <div className="field">
            <span className="field-label">Midnight Celebration Text</span>
            <input
              type="text"
              className="input"
              value={assignedSrc.countdownCelebrationText ?? 'HAPPY NEW YEAR 2027'}
              onChange={(e) => onUpdateSource(assignedSrc.id, { countdownCelebrationText: e.target.value })}
            />
          </div>
          <div style={{ display: 'flex', gap: 6 }}>
            <button
              type="button"
              className="btn btn-sm btn-primary"
              style={{ flex: 1 }}
              onClick={() => {
                onUpdateSource(assignedSrc.id, { countdownTestEndAt: Date.now() + 10500 });
                onToast('10-second rehearsal drop started!');
              }}
            >
              <Play size={12} /> Test 10s Drop
            </button>
            {assignedSrc.countdownTestEndAt && (
              <button
                type="button"
                className="btn btn-sm"
                onClick={() => {
                  onUpdateSource(assignedSrc.id, { countdownTestEndAt: null });
                  onToast('Restored real Midnight target');
                }}
              >
                Live Clock
              </button>
            )}
          </div>
        </div>
      )}

      {/* Special Source Inspector: Custom Text Banner */}
      {assignedSrc?.type === 'text' && (
        <div className="section-card">
          <div className="section-header">
            <span>Banner Typography</span>
          </div>
          <div className="field">
            <span className="field-label">Headline</span>
            <input
              type="text"
              className="input"
              value={assignedSrc.text ?? ''}
              onChange={(e) => onUpdateSource(assignedSrc.id, { text: e.target.value })}
            />
          </div>
          <div className="field">
            <span className="field-label">Subtitle</span>
            <input
              type="text"
              className="input"
              value={assignedSrc.subtitle ?? ''}
              onChange={(e) => onUpdateSource(assignedSrc.id, { subtitle: e.target.value })}
            />
          </div>
          <div className="field-row">
            <span className="field-label">Font</span>
            <select
              className="select"
              style={{ width: 120 }}
              value={assignedSrc.fontStyle ?? 'display'}
              onChange={(e) => onUpdateSource(assignedSrc.id, { fontStyle: e.target.value as 'display' | 'mono' | 'serif' })}
            >
              <option value="display">Display</option>
              <option value="mono">Mono</option>
              <option value="serif">Serif</option>
            </select>
          </div>
          <div className="toggle-row">
            <span>Transparent Background</span>
            <button
              type="button"
              className={`toggle-switch ${assignedSrc.textBgTransparent ? 'on' : ''}`}
              onClick={() => onUpdateSource(assignedSrc.id, { textBgTransparent: !assignedSrc.textBgTransparent })}
            />
          </div>
        </div>
      )}

      {/* Test Pattern selector */}
      {assignedSrc?.type === 'test-pattern' && (
        <div className="section-card">
          <div className="section-header">
            <span>Test Pattern</span>
          </div>
          <select
            className="select"
            value={assignedSrc.testPattern ?? 'mogo4-focus'}
            onChange={(e) => onUpdateSource(assignedSrc.id, { testPattern: e.target.value as TestPatternType })}
          >
            <option value="mogo4-focus">MoGo 4 Laser Focus Target</option>
            <option value="alignment-grid">Alignment Grid</option>
            <option value="crosshair">Crosshair</option>
            <option value="checkerboard">Checkerboard</option>
            <option value="color-bars">Color Bars</option>
            <option value="white-field">Solid White</option>
          </select>
        </div>
      )}
    </>
  );
};

/* ==================== 6. INSPECTOR: FX, LASER BORDER, PALETTES & BPM ==================== */
export const InspectorFxView: React.FC<SharedProps> = ({
  project,
  selectedSurface,
  onUpdateSurface,
  onUpdateSurfaceFx,
  onUpdateSettings,
  onApplyPalette,
  onTapBpm,
  onResyncBpm,
  onToast,
}) => {
  const [paletteAll, setPaletteAll] = useState(true);

  if (!selectedSurface) {
    return <div style={{ color: 'var(--text-muted)', padding: 16, textAlign: 'center' }}>Select a surface to tweak FX, Laser Trim &amp; Palettes.</div>;
  }

  const fx = selectedSurface.fx;
  const border = fx.border ?? { enabled: false, width: 0.016, color: '#ffd25a', animated: true, intensity: 1.15 };
  const setF = (key: keyof SurfaceFX['feather'], val: number) =>
    onUpdateSurfaceFx(selectedSurface.id, { feather: { ...fx.feather, [key]: val } });
  const setB = (patch: Partial<SurfaceFX['border']>) =>
    onUpdateSurfaceFx(selectedSurface.id, { border: { ...border, ...patch } });

  return (
    <>
      {/* 1-Tap Easy Show Controls (Master Brightness, Mirror & Auto-Show) */}
      <div className="section-card">
        <div className="section-header">
          <span>Easy Quick Controls</span>
          <span style={{ color: 'var(--accent-cyan)', fontFamily: 'var(--font-mono)' }}>
            {Math.round(project.settings.masterBrightness * 100)}%
          </span>
        </div>
        <div className="field">
          <div className="field-row">
            <span className="field-label">Projector Brightness</span>
            <span className="field-value">{Math.round(project.settings.masterBrightness * 100)}%</span>
          </div>
          <input
            type="range"
            className="slider"
            min={0.15}
            max={1.4}
            step={0.05}
            value={project.settings.masterBrightness}
            onChange={(e) => onUpdateSettings({ masterBrightness: parseFloat(e.target.value) })}
          />
        </div>
        <div style={{ display: 'flex', gap: 5 }}>
          <button
            type="button"
            className={`btn btn-xs ${fx.flipX ? 'btn-active-cyan' : ''}`}
            style={{ flex: 1 }}
            onClick={() => onUpdateSurfaceFx(selectedSurface.id, { flipX: !fx.flipX }, true)}
          >
            Mirror H
          </button>
          <button
            type="button"
            className={`btn btn-xs ${fx.flipY ? 'btn-active-cyan' : ''}`}
            style={{ flex: 1 }}
            onClick={() => onUpdateSurfaceFx(selectedSurface.id, { flipY: !fx.flipY }, true)}
          >
            Flip V
          </button>
          <button
            type="button"
            className={`btn btn-xs ${project.settings.autoAdvanceCues ? 'btn-active' : ''}`}
            style={{ flex: 1 }}
            disabled={project.cues.length < 2}
            onClick={() => {
              const next = !project.settings.autoAdvanceCues;
              onUpdateSettings({ autoAdvanceCues: next });
              onToast(next ? `Auto-Show ON (cycles every ${project.settings.autoAdvanceSec}s)` : 'Auto-Show OFF');
            }}
          >
            Auto Show
          </button>
        </div>
      </div>

      {/* 1-Tap Scene Color Palettes */}
      <div className="section-card">
        <div className="section-header">
          <span>Quick Color Palettes</span>
          <button
            type="button"
            className="btn btn-xs btn-ghost"
            onClick={() => setPaletteAll((v) => !v)}
          >
            {paletteAll ? 'Whole Scene' : 'This Layer'}
          </button>
        </div>
        <div className="palette-grid">
          {SCENE_PALETTES.map((pal) => (
            <button
              key={pal.id}
              type="button"
              className="palette-pill"
              onClick={() => {
                onApplyPalette(pal.id, paletteAll);
                onToast(`Applied ${pal.name} palette`);
              }}
            >
              <div
                className="palette-bar"
                style={{ background: `linear-gradient(90deg, ${pal.colorA}, ${pal.colorB})` }}
              />
              <span className="palette-name">{pal.name}</span>
            </button>
          ))}
        </div>
      </div>

      {/* GPU Laser Edge Outline / Perimeter Trace FX */}
      <div className="section-card" style={border.enabled ? { borderColor: 'rgba(255,210,90,0.4)' } : undefined}>
        <div className="section-header">
          <span style={{ color: border.enabled ? 'var(--accent-gold)' : undefined }}>Laser Edge Trim FX</span>
          <button
            type="button"
            className={`toggle-switch ${border.enabled ? 'on' : ''}`}
            onClick={() => setB({ enabled: !border.enabled })}
          />
        </div>
        {border.enabled && (
          <>
            <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
              <label className="color-input-wrap">
                <input type="color" value={border.color} onChange={(e) => setB({ color: e.target.value })} />
                <span className="color-hex">{border.color}</span>
              </label>
              <button
                type="button"
                className={`btn btn-xs ${border.animated ? 'btn-active' : ''}`}
                onClick={() => setB({ animated: !border.animated })}
              >
                Chase Beam
              </button>
            </div>
            <div className="field">
              <div className="field-row">
                <span className="field-label">Beam Thickness</span>
                <span className="field-value">{Math.round(border.width * 1000)}</span>
              </div>
              <input
                type="range"
                className="slider"
                min={0.003}
                max={0.06}
                step={0.001}
                value={border.width}
                onChange={(e) => setB({ width: parseFloat(e.target.value) })}
              />
            </div>
            <div className="field">
              <div className="field-row">
                <span className="field-label">Glow Intensity</span>
                <span className="field-value">{border.intensity.toFixed(2)}×</span>
              </div>
              <input
                type="range"
                className="slider"
                min={0.2}
                max={2.2}
                step={0.05}
                value={border.intensity}
                onChange={(e) => setB({ intensity: parseFloat(e.target.value) })}
              />
            </div>
          </>
        )}
      </div>

      {/* Blend & Opacity */}
      <div className="section-card">
        <div className="section-header">
          <span>Blend &amp; Opacity</span>
        </div>
        <div className="field-row">
          <span className="field-label">Blend Mode</span>
          <select
            className="select"
            style={{ width: 120 }}
            value={selectedSurface.blendMode}
            onChange={(e) => onUpdateSurface(selectedSurface.id, { blendMode: e.target.value as BlendMode }, true)}
          >
            <option value="normal">Normal</option>
            <option value="additive">Additive (Glow)</option>
            <option value="screen">Screen</option>
            <option value="multiply">Multiply</option>
          </select>
        </div>
        <div className="field">
          <div className="field-row">
            <span className="field-label">Opacity</span>
            <span className="field-value">{Math.round(fx.opacity * 100)}%</span>
          </div>
          <input type="range" className="slider" min={0} max={1} step={0.01} value={fx.opacity} onChange={(e) => onUpdateSurfaceFx(selectedSurface.id, { opacity: parseFloat(e.target.value) })} />
        </div>
      </div>

      {/* Material Colors, Motion & Beat Sync */}
      <div className="section-card">
        <div className="section-header">
          <span>Material Colors &amp; Motion</span>
        </div>
        <div style={{ display: 'flex', gap: 6 }}>
          <label className="color-input-wrap">
            <input type="color" value={fx.colorA} onChange={(e) => onUpdateSurfaceFx(selectedSurface.id, { colorA: e.target.value })} />
            <span className="color-hex">{fx.colorA}</span>
          </label>
          <label className="color-input-wrap">
            <input type="color" value={fx.colorB} onChange={(e) => onUpdateSurfaceFx(selectedSurface.id, { colorB: e.target.value })} />
            <span className="color-hex">{fx.colorB}</span>
          </label>
        </div>
        <div className="field">
          <div className="field-row">
            <span className="field-label">Speed</span>
            <span className="field-value">{fx.speed.toFixed(2)}×</span>
          </div>
          <input type="range" className="slider" min={0} max={2.5} step={0.05} value={fx.speed} onChange={(e) => onUpdateSurfaceFx(selectedSurface.id, { speed: parseFloat(e.target.value) })} />
        </div>
        <div className="field">
          <div className="field-row">
            <span className="field-label">Scale</span>
            <span className="field-value">{fx.scale.toFixed(2)}</span>
          </div>
          <input type="range" className="slider" min={0.35} max={3} step={0.05} value={fx.scale} onChange={(e) => onUpdateSurfaceFx(selectedSurface.id, { scale: parseFloat(e.target.value) })} />
        </div>
        <div className="toggle-row">
          <span>Audio / BPM Beat Reactive</span>
          <button
            type="button"
            className={`toggle-switch ${fx.audioReactive ? 'on' : ''}`}
            onClick={() => onUpdateSurfaceFx(selectedSurface.id, { audioReactive: !fx.audioReactive })}
          />
        </div>
        <div className="toggle-row">
          <span>Tap-BPM Clock (No Mic Needed)</span>
          <button
            type="button"
            className={`toggle-switch ${project.settings.bpmEnabled ? 'on' : ''}`}
            onClick={() => onUpdateSettings({ bpmEnabled: !project.settings.bpmEnabled })}
          />
        </div>
        <div style={{ display: 'flex', gap: 5 }}>
          <button type="button" className="btn btn-xs btn-active" style={{ flex: 1 }} onClick={onTapBpm}>
            <Activity size={11} /> Tap BPM ({project.settings.bpm})
          </button>
          <button type="button" className="btn btn-xs" onClick={onResyncBpm}>
            Beat 1
          </button>
        </div>
      </div>

      {/* Color Grade */}
      <div className="section-card">
        <div className="section-header">
          <span>Color Grade</span>
        </div>
        {(
          [
            ['brightness', 'Brightness', 0, 2, 0.02],
            ['contrast', 'Contrast', 0.2, 2, 0.02],
            ['saturation', 'Saturation', 0, 2.2, 0.02],
            ['hue', 'Hue Shift', -180, 180, 1],
          ] as [keyof SurfaceFX, string, number, number, number][]
        ).map(([k, label, min, max, step]) => (
          <div className="field" key={k}>
            <div className="field-row">
              <span className="field-label">{label}</span>
              <span className="field-value">{k === 'hue' ? `${Math.round(fx[k] as number)}°` : (fx[k] as number).toFixed(2)}</span>
            </div>
            <input
              type="range"
              className="slider"
              min={min}
              max={max}
              step={step}
              value={fx[k] as number}
              onChange={(e) => onUpdateSurfaceFx(selectedSurface.id, { [k]: parseFloat(e.target.value) })}
            />
          </div>
        ))}
        <div style={{ display: 'flex', gap: 5 }}>
          <button
            type="button"
            className={`btn btn-xs ${fx.flipX ? 'btn-active' : ''}`}
            style={{ flex: 1 }}
            onClick={() => onUpdateSurfaceFx(selectedSurface.id, { flipX: !fx.flipX })}
          >
            Flip X
          </button>
          <button
            type="button"
            className={`btn btn-xs ${fx.flipY ? 'btn-active' : ''}`}
            style={{ flex: 1 }}
            onClick={() => onUpdateSurfaceFx(selectedSurface.id, { flipY: !fx.flipY })}
          >
            Flip Y
          </button>
        </div>
      </div>

      {/* Soft-Edge Feather */}
      <div className="section-card">
        <div className="section-header">
          <span>Soft-Edge Feather</span>
        </div>
        {(['top', 'right', 'bottom', 'left'] as const).map((side) => (
          <div className="field" key={side}>
            <div className="field-row">
              <span className="field-label" style={{ textTransform: 'capitalize' }}>{side}</span>
              <span className="field-value">{Math.round(fx.feather[side] * 100)}%</span>
            </div>
            <input
              type="range"
              className="slider"
              min={0}
              max={0.45}
              step={0.01}
              value={fx.feather[side]}
              onChange={(e) => setF(side, parseFloat(e.target.value))}
            />
          </div>
        ))}
      </div>
    </>
  );
};

/* ==================== 7. LIVE GLSL CODE EDITOR ==================== */
export const InspectorGlslView: React.FC<SharedProps> = ({
  project,
  selectedSurface,
  onUpdateSource,
  onAddSource,
  rendererRef,
  onToast,
}) => {
  const assignedSrc = project.sources.find((s) => s.id === selectedSurface?.sourceId);
  const [code, setCode] = useState<string>(assignedSrc?.customGlsl ?? DEFAULT_CUSTOM_GLSL);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setCode(assignedSrc?.customGlsl ?? DEFAULT_CUSTOM_GLSL);
    setError(null);
  }, [assignedSrc?.id, assignedSrc?.customGlsl]);

  const handleApply = () => {
    const renderer = rendererRef.current;
    if (renderer) {
      const check = renderer.testCompileCustomGlsl(code);
      if (!check.ok) {
        setError(check.error ?? 'GLSL compile error');
        return;
      }
    }
    setError(null);
    if (assignedSrc && assignedSrc.type === 'shader' && assignedSrc.customGlsl) {
      onUpdateSource(assignedSrc.id, { customGlsl: code });
    } else {
      onAddSource({
        id: uid('src'),
        name: 'Custom GLSL Shader',
        type: 'shader',
        shaderId: 'aurora',
        customGlsl: code,
      });
    }
    onToast('GLSL shader compiled & live!');
  };

  return (
    <div className="section-card">
      <div className="section-header">
        <span>Live GLSL Editor</span>
        <Hexagon size={12} style={{ color: 'var(--accent)' }} />
      </div>
      <div style={{ fontSize: 10.5, color: 'var(--text-secondary)' }}>
        MadMapper-style live fragment coding. Uses <code>vUv</code>, <code>uTime</code>, <code>uColorA</code>, <code>uColorB</code>, <code>uBass</code>, <code>fbm()</code>.
      </div>
      <textarea
        className="textarea textarea-code"
        spellCheck={false}
        value={code}
        onChange={(e) => setCode(e.target.value)}
      />
      {error && (
        <div
          style={{
            fontFamily: 'var(--font-mono)',
            fontSize: 10,
            color: '#fca5a5',
            background: 'var(--danger-soft)',
            padding: 8,
            borderRadius: 6,
            whiteSpace: 'pre-wrap',
          }}
        >
          {error}
        </div>
      )}
      <button type="button" className="btn btn-sm btn-primary" onClick={handleApply}>
        <Play size={12} /> Compile &amp; Apply Live
      </button>
    </div>
  );
};
