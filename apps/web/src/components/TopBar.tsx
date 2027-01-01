import React from 'react';
import type { ProjectSettings, UiMode, UiTheme } from '@mogomap/engine';
import {
  Activity,
  Crosshair,
  Eye,
  EyeOff,
  Grid,
  Hand,
  Mic,
  MicOff,
  Moon,
  Pause,
  Play,
  QrCode,
  Redo2,
  ScanLine,
  Settings,
  SlidersHorizontal,
  Snowflake,
  Square,
  Sun,
  Undo2,
  Zap,
} from 'lucide-react';
import type { SyncStatus } from '../store/sync';

interface TopBarProps {
  projectName: string;
  onProjectNameChange: (name: string) => void;
  settings: ProjectSettings;
  canUndo: boolean;
  canRedo: boolean;
  showHandles: boolean;
  audioActive: boolean;
  gesturesRunning: boolean;
  syncStatus: SyncStatus;
  onUndo: () => void;
  onRedo: () => void;
  onToggleHandles: () => void;
  onToggleBlackout: () => void;
  onSetFlash: (on: boolean) => void;
  onToggleFreeze: () => void;
  onToggleGrid: () => void;
  onToggleAudio: () => void;
  onTapBpm: () => void;
  onChangeUiMode: (mode: UiMode) => void;
  onChangeUiTheme: (theme: UiTheme) => void;
  onOpenLiveArScan: () => void;
  onEnterLiveAlign: () => void;
  onOpenConnect: () => void;
  onOpenProjectorSetup: () => void;
  onOpenAdmin: () => void;
  onEnterPresent: () => void;
}

export const TopBar: React.FC<TopBarProps> = React.memo(({
  projectName,
  onProjectNameChange,
  settings,
  canUndo,
  canRedo,
  showHandles,
  audioActive,
  gesturesRunning,
  syncStatus,
  onUndo,
  onRedo,
  onToggleHandles,
  onToggleBlackout,
  onSetFlash,
  onToggleFreeze,
  onToggleGrid,
  onToggleAudio,
  onTapBpm,
  onChangeUiMode,
  onChangeUiTheme,
  onOpenLiveArScan,
  onEnterLiveAlign,
  onOpenConnect,
  onOpenProjectorSetup,
  onOpenAdmin,
  onEnterPresent,
}) => {
  const isSoft = settings.uiTheme === 'soft-aura';

  return (
    <header className="topbar">
      <div className="topbar-group">
        <div className="brand-mark">
          <div className="brand-icon">
            <Square size={13} strokeWidth={2.5} style={{ transform: 'skew(-10deg, -4deg)' }} />
          </div>
          <span className="brand-title">MoGoMap</span>
          <span className="brand-tag">2027 Studio</span>
        </div>
        <input
          type="text"
          className="project-name-input hide-mobile"
          value={projectName}
          aria-label="Project name"
          onChange={(e) => onProjectNameChange(e.target.value)}
        />
        <div className="segmented-pill" role="group" aria-label="Workspace mode">
          <button
            type="button"
            className={settings.uiMode === 'easy' ? 'active' : ''}
            onClick={() => onChangeUiMode('easy')}
          >
            Easy
          </button>
          <button
            type="button"
            className={settings.uiMode === 'studio' ? 'active' : ''}
            onClick={() => onChangeUiMode('studio')}
          >
            Studio
          </button>
        </div>
      </div>

      <div className="topbar-group hide-mobile">
        <button type="button" className="btn btn-icon btn-ghost" disabled={!canUndo} onClick={onUndo} title="Undo (Ctrl+Z)">
          <Undo2 size={15} />
        </button>
        <button type="button" className="btn btn-icon btn-ghost" disabled={!canRedo} onClick={onRedo} title="Redo (Ctrl+Y)">
          <Redo2 size={15} />
        </button>
        <span style={{ width: 1, height: 18, background: 'var(--border-subtle)', margin: '0 2px' }} />
        <button
          type="button"
          className={`btn btn-icon ${showHandles ? 'btn-active-cyan' : 'btn-ghost'}`}
          onClick={onToggleHandles}
          title="Show/Hide Mapping Handles"
        >
          {showHandles ? <Eye size={15} /> : <EyeOff size={15} />}
        </button>
        <button
          type="button"
          className={`btn btn-icon ${settings.showGridOverlay ? 'btn-active-cyan' : 'btn-ghost'}`}
          onClick={onToggleGrid}
          title="Toggle Alignment Grid Overlay (G)"
        >
          <Grid size={15} />
        </button>
        <button
          type="button"
          className={`btn btn-icon ${audioActive ? 'btn-active' : 'btn-ghost'}`}
          onClick={onToggleAudio}
          title="Toggle Live Audio Reactive Mic"
        >
          {audioActive ? <Mic size={15} /> : <MicOff size={15} />}
        </button>
        <button
          type="button"
          className={`btn btn-sm ${settings.bpmEnabled ? 'btn-active' : 'btn-ghost'}`}
          onClick={onTapBpm}
          title="Tap repeatedly to sync beat tempo (works even without mic!)"
          style={{ fontFamily: 'var(--font-mono)', fontSize: 11 }}
        >
          <Activity size={13} /> {settings.bpm}
        </button>
        {gesturesRunning && (
          <span className="tag" style={{ color: '#34d399', display: 'inline-flex', alignItems: 'center', gap: 3 }}>
            <Hand size={11} /> Gestures
          </span>
        )}
        <button
          type="button"
          className={`btn btn-icon ${settings.freezeFrame ? 'btn-active-cyan' : 'btn-ghost'}`}
          onClick={onToggleFreeze}
          title="Freeze Output Frame"
        >
          <Snowflake size={15} />
        </button>
        <button
          type="button"
          className={`btn btn-sm btn-flash ${settings.masterFlash ? 'flashing' : ''}`}
          onPointerDown={() => onSetFlash(true)}
          onPointerUp={() => onSetFlash(false)}
          onPointerLeave={() => onSetFlash(false)}
          title="Hold to Flash Blinder (Spacebar)"
        >
          <Zap size={12} /> Flash
        </button>
        <button
          type="button"
          className={`btn btn-sm ${settings.blackout ? 'btn-danger-active' : 'btn-ghost'}`}
          onClick={onToggleBlackout}
          title="Master Blackout (B)"
        >
          {settings.blackout ? <Play size={12} /> : <Pause size={12} />} Blackout
        </button>
      </div>

      <div className="topbar-group">
        {settings.spatialCalibrationEnabled && (
          <button
            type="button"
            className="btn btn-sm btn-active-cyan hide-mobile"
            onClick={onOpenLiveArScan}
            title="Open Live Camera AR Auto-Mapper"
          >
            <ScanLine size={13} /> Live Scan
          </button>
        )}
        <button
          type="button"
          className={`btn btn-icon ${isSoft ? 'btn-active' : ''}`}
          onClick={() => onChangeUiTheme(isSoft ? 'dark' : 'soft-aura')}
          title={isSoft ? 'Switch to Obsidian Dark Theme' : 'Switch to Soft Aura Modern Pastel Theme'}
          aria-label="Toggle Studio Appearance Theme"
        >
          {isSoft ? <Moon size={15} /> : <Sun size={15} />}
        </button>
        <button
          type="button"
          className="btn btn-icon"
          onClick={onOpenAdmin}
          title="Admin & Studio Settings (Theme, AI, Performance, MIDI, Multi-Projector)"
          aria-label="Admin & Studio Settings"
        >
          <Settings size={15} />
        </button>
        <button
          type="button"
          className="btn btn-icon hide-mobile"
          onClick={onOpenProjectorSetup}
          title="XGIMI MoGo 4 Laser Tuning & Setup"
          aria-label="Projector Setup"
        >
          <SlidersHorizontal size={15} />
        </button>
        <button
          type="button"
          className="btn btn-sm hide-mobile"
          onClick={onEnterLiveAlign}
          title="Live Dark Wall Alignment (Full black screen + draggable corners for HDMI)"
        >
          <Crosshair size={13} style={{ color: 'var(--accent)' }} />
          <span>Align</span>
        </button>
        <button
          type="button"
          className={`btn btn-sm ${syncStatus.wsConnected ? 'btn-active-cyan' : ''}`}
          onClick={onOpenConnect}
          title="Connect Projector Output & iPhone Remote"
        >
          <QrCode size={14} />
          <span className="hide-mobile">{syncStatus.outputs > 0 ? `${syncStatus.outputs} Out` : 'Connect'}</span>
        </button>
        <button type="button" className="btn btn-sm btn-primary" onClick={onEnterPresent} title="Full-screen clean output (F)">
          <Play size={13} /> Present
        </button>
      </div>
    </header>
  );
});
TopBar.displayName = 'TopBar';

