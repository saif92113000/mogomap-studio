import React from 'react';
import {
  COMMUNITY_PRESETS,
  MAPPING_TEMPLATES,
  SCENE_PALETTES,
  type AudioMetrics,
  type Project,
} from '@mogomap/engine';
import {
  Activity,
  Bookmark,
  Brush,
  Crosshair,
  Mic,
  MicOff,
  Play,
  QrCode,
  ScanLine,
  Shuffle,
  SlidersHorizontal,
  Sparkles,
  Zap,
} from 'lucide-react';
import { captureStageThumbnail, saveRoomSlot } from '../utils/rooms';

interface EasyModeViewProps {
  project: Project;
  audioActive: boolean;
  audioMood: AudioMetrics['mood'];
  onLoadTemplate: (templateId: string, keepGeometry?: boolean) => void;
  onApplyPalette: (paletteId: string, applyAll: boolean) => void;
  onShuffleVisuals: () => void;
  onOpenLiveArScan: () => void;
  onUpdateSettings: (partial: Partial<Project['settings']>) => void;
  onStartLaserPaint: () => void;
  onStartTrace: () => void;
  onEnterLiveAlign: () => void;
  onToggleAudio: () => void;
  onTapBpm: () => void;
  onEnterPresent: () => void;
  onOpenConnect: () => void;
  onSwitchToStudio: (openAi?: boolean) => void;
  onToast: (msg: string) => void;
}

const FEATURED_TEMPLATE_IDS = [
  'nye-2027',
  'dj-booth-stage',
  'youtube-cinema',
  'tv-halo',
  'hearth-fireplace',
  'bedroom-aurora-dome',
];

export const EasyModeView: React.FC<EasyModeViewProps> = ({
  project,
  audioActive,
  audioMood,
  onLoadTemplate,
  onApplyPalette,
  onShuffleVisuals,
  onOpenLiveArScan,
  onUpdateSettings,
  onStartLaserPaint,
  onStartTrace,
  onEnterLiveAlign,
  onToggleAudio,
  onTapBpm,
  onEnterPresent,
  onOpenConnect,
  onSwitchToStudio,
  onToast,
}) => {
  const featured = MAPPING_TEMPLATES.filter((t) => FEATURED_TEMPLATE_IDS.includes(t.id));

  return (
    <aside className="easy-mode-panel">
      <div className="modal-header" style={{ padding: '11px 14px' }}>
        <div className="modal-title" style={{ fontSize: 13 }}>
          <Sparkles size={14} style={{ color: 'var(--accent)' }} />
          Easy Show Wizard
        </div>
        <button
          type="button"
          className="btn btn-xs"
          onClick={() => onSwitchToStudio(false)}
          title="Unlock full Studio layers, meshes, masks & GLSL"
        >
          <SlidersHorizontal size={11} /> Studio Mode
        </button>
      </div>

      <div className="panel-scroll" style={{ gap: 10 }}>
        {/* Step 1: Pick a Show or Auto-Scan Wall */}
        <div className="easy-step-card">
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <span className="easy-step-badge">1</span>
              <span style={{ fontWeight: 700, fontSize: 12.5 }}>Scan Wall or Pick Show</span>
            </div>
            <button
              type="button"
              className="btn btn-xs btn-active"
              onClick={() => {
                onShuffleVisuals();
                onToast('Shuffled visuals & colors!');
              }}
            >
              <Shuffle size={11} /> Shuffle
            </button>
          </div>
          {project.settings.spatialCalibrationEnabled && (
            <button type="button" className="btn btn-sm btn-primary" onClick={onOpenLiveArScan}>
              <ScanLine size={13} /> Live Camera AR Auto-Mapper
            </button>
          )}
          <div className="shader-grid">
            {featured.map((tpl) => (
              <button
                key={tpl.id}
                type="button"
                className="shader-card"
                onClick={() => {
                  onLoadTemplate(tpl.id, false);
                  onToast(`Show ready: ${tpl.name}`);
                }}
              >
                <div style={{ fontSize: 11.5, fontWeight: 700, color: 'var(--text-primary)' }}>{tpl.name}</div>
                <div style={{ fontSize: 9.5, color: 'var(--text-muted)' }}>{tpl.category}</div>
              </button>
            ))}
          </div>
          <div style={{ display: 'flex', gap: 5, overflowX: 'auto', paddingBottom: 2 }}>
            {COMMUNITY_PRESETS.slice(0, 3).map((cp) => (
              <button
                key={cp.id}
                type="button"
                className="btn btn-xs"
                style={{ flexShrink: 0 }}
                onClick={() => {
                  if (cp.templateId) onLoadTemplate(cp.templateId, false);
                  onApplyPalette(cp.paletteId, true);
                  onToast(`Community Pack: ${cp.title}`);
                }}
              >
                ★ {cp.title.split(' ').slice(0, 2).join(' ')}
              </button>
            ))}
          </div>
        </div>

        {/* Step 2: Fit to Your Wall & Save */}
        <div className="easy-step-card">
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <span className="easy-step-badge">2</span>
            <span style={{ fontWeight: 700, fontSize: 12.5 }}>Fit to Wall &amp; Save Room</span>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6 }}>
            <button type="button" className="btn btn-sm btn-active-cyan" onClick={onEnterLiveAlign}>
              <Crosshair size={13} /> Dark Wall Align
            </button>
            <button type="button" className="btn btn-sm btn-active" onClick={onStartLaserPaint}>
              <Sparkles size={13} /> Laser Paint
            </button>
            <button type="button" className="btn btn-sm" onClick={onStartTrace}>
              <Brush size={13} style={{ color: 'var(--accent-gold)' }} /> Trace Object
            </button>
            <button
              type="button"
              className="btn btn-sm"
              onClick={() => {
                saveRoomSlot(project.name, project, captureStageThumbnail());
                onToast(`Saved "${project.name}" to My Rooms!`);
              }}
            >
              <Bookmark size={13} style={{ color: 'var(--accent-cyan)' }} /> Save Room
            </button>
          </div>
        </div>

        {/* Step 3: Music Sync & Laser Palettes */}
        <div className="easy-step-card">
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <span className="easy-step-badge">3</span>
              <span style={{ fontWeight: 700, fontSize: 12.5 }}>Music &amp; Color Mood</span>
            </div>
            {audioMood && <span className={`mood-pill mood-${audioMood}`}>{audioMood}</span>}
          </div>
          <div style={{ display: 'flex', gap: 5 }}>
            <button
              type="button"
              className={`btn btn-sm ${audioActive ? 'btn-active' : ''}`}
              style={{ flex: 1 }}
              onClick={onToggleAudio}
            >
              {audioActive ? <Mic size={13} /> : <MicOff size={13} />} {audioActive ? 'Mic ON' : 'Listen Mic'}
            </button>
            <button
              type="button"
              className={`btn btn-sm ${project.settings.bpmEnabled ? 'btn-active-cyan' : ''}`}
              style={{ flex: 1 }}
              onClick={onTapBpm}
            >
              <Activity size={13} /> {project.settings.bpm} BPM
            </button>
          </div>
          {project.settings.autoVjEnabled && (
            <div className="toggle-row">
              <span>Auto-VJ Drop Director</span>
              <button
                type="button"
                className={`toggle-switch ${project.settings.autoAdvanceCues ? 'on' : ''}`}
                onClick={() => onUpdateSettings({ autoAdvanceCues: !project.settings.autoAdvanceCues })}
              />
            </div>
          )}
          <div className="palette-grid">
            {SCENE_PALETTES.slice(0, 6).map((pal) => (
              <button
                key={pal.id}
                type="button"
                className="palette-pill"
                onClick={() => {
                  onApplyPalette(pal.id, true);
                  onToast(`Palette: ${pal.name}`);
                }}
              >
                <div className="palette-bar" style={{ background: `linear-gradient(90deg, ${pal.colorA}, ${pal.colorB})` }} />
                <span className="palette-name">{pal.name}</span>
              </button>
            ))}
          </div>
          <div className="field">
            <div className="field-row">
              <span className="field-label">Laser Brightness</span>
              <span className="field-value">{Math.round(project.settings.masterBrightness * 100)}%</span>
            </div>
            <input
              type="range"
              className="slider"
              min={0.2}
              max={1.4}
              step={0.05}
              value={project.settings.masterBrightness}
              onChange={(e) => onUpdateSettings({ masterBrightness: parseFloat(e.target.value) })}
            />
          </div>
        </div>

        {/* Step 4: Go Live Wirelessly on MoGo 4 Laser */}
        <div className="easy-step-card">
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <span className="easy-step-badge">4</span>
            <span style={{ fontWeight: 700, fontSize: 12.5 }}>Project Wirelessly (AirScreen / HDMI)</span>
          </div>
          <div style={{ display: 'flex', gap: 6 }}>
            <button type="button" className="btn btn-sm btn-primary" style={{ flex: 1 }} onClick={onEnterPresent}>
              <Play size={13} /> Present Fullscreen
            </button>
            <button type="button" className="btn btn-sm" onClick={onOpenConnect}>
              <QrCode size={13} /> Wireless
            </button>
          </div>
          <button
            type="button"
            className={`btn btn-xs btn-flash ${project.settings.masterFlash ? 'flashing' : ''}`}
            onPointerDown={() => onUpdateSettings({ masterFlash: true })}
            onPointerUp={() => onUpdateSettings({ masterFlash: false })}
            onPointerLeave={() => onUpdateSettings({ masterFlash: false })}
          >
            <Zap size={12} /> Hold for Strobe Blinder
          </button>
        </div>
      </div>
    </aside>
  );
};
