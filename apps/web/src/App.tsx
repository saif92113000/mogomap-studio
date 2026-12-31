import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AudioReactiveEngine,
  BpmClock,
  parseProjectJson,
  serializeProjectToJson,
  WebGL2Renderer,
  type AudioMetrics,
  type SurfaceType,
} from '@mogomap/engine';
import {
  Brush,
  Code2,
  Crosshair,
  FolderKanban,
  Layers,
  ListVideo,
  Move,
  Play,
  Plus,
  Sliders,
  Sparkles,
  Undo2,
  X,
  Youtube,
  Repeat,
} from 'lucide-react';
import { useProjectStore } from './store/useProjectStore';
import { SyncClient, type SyncStatus } from './store/sync';
import { MediaManager } from './utils/media';
import { TopBar } from './components/TopBar';
import { StageCanvas, type DrawToolMode } from './components/StageCanvas';
import { OutputStage } from './components/OutputStage';
import { ConnectModal, ProjectorSetupModal } from './components/Modals';
import {
  CuesView,
  InspectorFxView,
  InspectorGlslView,
  InspectorTransformView,
  SourcesView,
  SurfacesView,
  TemplatesView,
} from './components/PanelContent';

type LeftTab = 'surfaces' | 'sources' | 'templates' | 'cues';
type RightTab = 'transform' | 'fx' | 'glsl';
type MobileTab = 'none' | 'surfaces' | 'sources' | 'templates' | 'cues' | 'fx' | 'map';

export const App: React.FC = () => {
  const isOutputRoute = useMemo(() => {
    if (typeof window === 'undefined') return false;
    return new URLSearchParams(window.location.search).get('mode') === 'output';
  }, []);

  if (isOutputRoute) {
    return <OutputStage standalone />;
  }

  return <StudioApp />;
};

const StudioApp: React.FC = () => {
  const store = useProjectStore();
  const { project } = store;

  const [leftTab, setLeftTab] = useState<LeftTab>('surfaces');
  const [rightTab, setRightTab] = useState<RightTab>('transform');
  const [mobileTab, setMobileTab] = useState<MobileTab>('none');
  const [openYouTubeNonce, setOpenYouTubeNonce] = useState(0);
  const [drawMode, setDrawMode] = useState<DrawToolMode | null>(null);
  const [paintSourceId, setPaintSourceId] = useState<string | null>(null);
  const [showHandles, setShowHandles] = useState(true);
  const [liveAlignMode, setLiveAlignMode] = useState(false);
  const [presentMode, setPresentMode] = useState(false);
  const [openModal, setOpenModal] = useState<'none' | 'connect' | 'projector'>('none');
  const [toast, setToast] = useState<string | null>(null);
  const [audioActive, setAudioActive] = useState(false);
  const [syncStatus, setSyncStatus] = useState<SyncStatus>({
    wsConnected: false,
    wsUrl: null,
    peers: 0,
    outputs: 0,
    controllers: 0,
  });

  const mediaManager = useMemo(() => new MediaManager(), []);
  const audioEngine = useMemo(() => new AudioReactiveEngine(), []);
  const bpmClock = useMemo(() => new BpmClock(), []);
  const audioMetricsRef = useRef<AudioMetrics>({ bass: 0, mid: 0, high: 0, energy: 0, beat: 0 });
  const rendererRef = useRef<WebGL2Renderer | null>(null);
  const syncRef = useRef<SyncClient | null>(null);
  const toastTimerRef = useRef<number | null>(null);
  const projectRef = useRef(project);
  projectRef.current = project;

  const showToast = (msg: string) => {
    setToast(msg);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToast(null), 2600);
  };

  // Sample Web Audio FFT or Tap-BPM Clock ONLY when active (zero wasted background rAF when idle!)
  useEffect(() => {
    if (!audioActive && !project.settings.bpmEnabled) {
      audioMetricsRef.current = { bass: 0, mid: 0, high: 0, energy: 0, beat: 0 };
      return;
    }
    let raf = 0;
    const tick = (now: number) => {
      const s = projectRef.current.settings;
      if (audioEngine.isRunning) {
        audioMetricsRef.current = audioEngine.sample(s.audioGain);
      } else if (s.bpmEnabled) {
        audioMetricsRef.current = bpmClock.sample(s.bpm, now);
      } else {
        audioMetricsRef.current = { bass: 0, mid: 0, high: 0, energy: 0, beat: 0 };
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [audioActive, project.settings.bpmEnabled, audioEngine, bpmClock]);

  // Dual-transport Sync hub (BroadcastChannel + WebSocket LAN Relay)
  useEffect(() => {
    const sync = new SyncClient('studio');
    syncRef.current = sync;
    const unsubStatus = sync.onStatus(setSyncStatus);
    const unsubMsg = sync.onMessage((msg) => {
      if (msg.type === 'state:request') {
        sync.broadcastProject(projectRef.current);
      } else if (msg.type === 'state:full') {
        const safe = parseProjectJson(JSON.stringify(msg.project));
        if (safe) store.replaceProject(safe, false);
      } else if (msg.type === 'cmd:blackout') {
        store.updateSettings({ blackout: msg.value });
      } else if (msg.type === 'cmd:trigger-cue') {
        store.triggerCue(msg.cueId);
      }
    });
    return () => {
      unsubStatus();
      unsubMsg();
      sync.dispose();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Push live state updates to connected Output Windows / MoGo 4 Laser Google TV
  useEffect(() => {
    const timer = window.setTimeout(() => {
      syncRef.current?.broadcastProject(project);
    }, 30);
    return () => window.clearTimeout(timer);
  }, [project]);

  // Auto-pilot cue cycler
  useEffect(() => {
    if (!project.settings.autoAdvanceCues || project.cues.length < 2) return;
    const ms = Math.max(4, project.settings.autoAdvanceSec) * 1000;
    const id = window.setInterval(() => {
      const idx = project.cues.findIndex((c) => c.id === project.settings.activeCueId);
      const next = project.cues[(idx + 1) % project.cues.length];
      if (next) store.triggerCue(next.id);
    }, ms);
    return () => window.clearInterval(id);
  }, [project.settings.autoAdvanceCues, project.settings.autoAdvanceSec, project.settings.activeCueId, project.cues, store]);

  // Pro Keyboard Shortcuts (including Spacebar hold-to-flash blinder & A for Live Dark Align!)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      const ctrl = e.ctrlKey || e.metaKey;

      if (ctrl && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) store.redo();
        else store.undo();
      } else if (ctrl && e.key.toLowerCase() === 'y') {
        e.preventDefault();
        store.redo();
      } else if (e.key === ' ') {
        e.preventDefault();
        if (!projectRef.current.settings.masterFlash) {
          store.updateSettings({ masterFlash: true });
        }
      } else if (e.key.toLowerCase() === 'b') {
        store.updateSettings({ blackout: !projectRef.current.settings.blackout });
      } else if (e.key.toLowerCase() === 'f') {
        setLiveAlignMode(false);
        setPresentMode((p) => !p);
      } else if (e.key.toLowerCase() === 'a' && !ctrl) {
        setPresentMode(false);
        setLiveAlignMode((v) => !v);
      } else if (e.key.toLowerCase() === 'g') {
        store.updateSettings({ showGridOverlay: !projectRef.current.settings.showGridOverlay });
      } else if (e.key === 'Escape') {
        setPresentMode(false);
        setLiveAlignMode(false);
        setDrawMode(null);
        setOpenModal('none');
      } else if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.key) && store.selectedSurfaceId) {
        e.preventDefault();
        const step = e.shiftKey ? 0.01 : 0.002;
        const dx = e.key === 'ArrowLeft' ? -step : e.key === 'ArrowRight' ? step : 0;
        const dy = e.key === 'ArrowUp' ? -step : e.key === 'ArrowDown' ? step : 0;
        store.nudgeSelection(dx, dy, ctrl);
      } else if (e.key === 'Delete' || e.key === 'Backspace') {
        if (store.selectedSurfaceId) {
          store.deleteSurface(store.selectedSurfaceId);
        }
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.key === ' ' && projectRef.current.settings.masterFlash) {
        store.updateSettings({ masterFlash: false });
      }
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, [store]);

  const toggleAudio = async () => {
    if (audioActive) {
      audioEngine.stop();
      setAudioActive(false);
      showToast('Microphone audio reactive OFF');
    } else {
      const res = await audioEngine.startMicrophone();
      if (res.ok) {
        setAudioActive(true);
        showToast('Mic listening — visuals now pulse to the music!');
      } else {
        showToast(res.error || 'Mic unavailable — use Tap BPM instead!');
      }
    }
  };

  const handleTapBpm = () => {
    const measured = bpmClock.tap();
    if (measured) {
      store.updateSettings({ bpm: measured, bpmEnabled: true });
      showToast(`Tempo locked: ${measured} BPM (Beat Sync ON)`);
    } else {
      store.updateSettings({ bpmEnabled: true });
      showToast('Tap again to set BPM...');
    }
  };

  const handleResyncBpm = () => {
    bpmClock.resync();
    store.updateSettings({ bpmEnabled: true });
    showToast(`Resynced downbeat @ ${project.settings.bpm} BPM`);
  };

  const handleExportJson = () => {
    const json = serializeProjectToJson(project);
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${project.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.mogomap.json`;
    a.click();
    URL.revokeObjectURL(url);
    showToast('Project exported as .mogomap.json');
  };

  const handleImportJson = async (file: File) => {
    const text = await file.text();
    const parsed = parseProjectJson(text);
    if (!parsed) {
      showToast('Invalid .mogomap project file');
      return;
    }
    store.replaceProject(parsed, true);
    showToast(`Loaded project: ${parsed.name}`);
  };

  const handleOpenPopout = () => {
    const url = `${window.location.origin}${window.location.pathname}?mode=output`;
    const win = window.open(url, 'mogomap_output', 'width=1280,height=720,menubar=no,toolbar=no,location=no,status=no');
    if (win) {
      showToast('Output window opened — drag it onto MoGo 4 Laser HDMI & double-click!');
      setTimeout(() => syncRef.current?.broadcastProject(projectRef.current), 600);
    } else {
      showToast('Pop-up blocked — allow pop-ups or copy the Output URL.');
    }
  };

  const sharedProps = {
    project,
    selectedSurface: store.selectedSurface,
    selectedVertexIndex: store.selectedVertexIndex,
    onSelectSurface: (id: string) => store.setSelectedSurfaceId(id),
    onAddSurface: (type: SurfaceType) => {
      store.addSurface(type);
      showToast(`Added ${type}`);
    },
    onStartDraw: (mode: DrawToolMode) => {
      setDrawMode(mode);
      setMobileTab('none');
      showToast(
        mode.startsWith('freehand')
          ? 'Drag finger/mouse to trace around your object!'
          : `Tap canvas to place ${mode} corners, then press Finish`,
      );
    },
    onUpdateSurface: store.updateSurface,
    onUpdateSurfaceFx: store.updateSurfaceFx,
    onDuplicateSurface: store.duplicateSurface,
    onDeleteSurface: store.deleteSurface,
    onMoveSurfaceOrder: store.moveSurfaceOrder,
    onConvertQuadToMesh: store.convertQuadToMesh,
    onTransformSurface: store.transformSelectedSurface,
    onInsertPolygonVertex: (id: string, edgeIdx: number) => store.insertPolygonVertex(id, edgeIdx),
    onRemovePolygonVertex: store.removeSelectedVertex,
    onMatchCropToWall: store.matchCropToWall,
    onApplyPalette: store.applyScenePalette,
    onToggleSolo: store.toggleSoloSurface,
    onTapBpm: handleTapBpm,
    onResyncBpm: handleResyncBpm,
    onStartBlankCanvas: () => {
      setPaintSourceId(null);
      setDrawMode(null);
      store.startBlankFreestyle();
      setMobileTab('none');
      showToast('Blank Freestyle Canvas ready — Trace, Paint, or add shapes!');
    },
    onStartLaserPaint: () => {
      const id = store.ensureDoodleSource();
      setDrawMode(null);
      setMobileTab('none');
      setPaintSourceId(id);
      showToast('Laser Paint active — draw with your finger right onto your wall!');
    },
    onAddSource: store.addSource,
    onAddShaderAndAssign: store.addShaderSourceAndAssign,
    onUpdateSource: store.updateSource,
    onDeleteSource: store.deleteSource,
    onLoadTemplate: store.loadTemplate,
    onSaveCue: store.saveCue,
    onDeleteCue: store.deleteCue,
    onTriggerCue: store.triggerCue,
    onUpdateSettings: store.updateSettings,
    mediaManager,
    rendererRef,
    onToast: showToast,
    onExportJson: handleExportJson,
    onImportJson: (f: File) => void handleImportJson(f),
    openYouTubeNonce,
  };

  return (
    <div className="studio-shell">
      <TopBar
        projectName={project.name}
        onProjectNameChange={store.setProjectName}
        settings={project.settings}
        canUndo={store.canUndo}
        canRedo={store.canRedo}
        showHandles={showHandles}
        audioActive={audioActive}
        syncStatus={syncStatus}
        onUndo={store.undo}
        onRedo={store.redo}
        onToggleHandles={() => setShowHandles((v) => !v)}
        onToggleBlackout={() => store.updateSettings({ blackout: !project.settings.blackout })}
        onSetFlash={(on) => store.updateSettings({ masterFlash: on })}
        onToggleFreeze={() => store.updateSettings({ freezeFrame: !project.settings.freezeFrame })}
        onToggleGrid={() => store.updateSettings({ showGridOverlay: !project.settings.showGridOverlay })}
        onToggleAudio={() => void toggleAudio()}
        onTapBpm={handleTapBpm}
        onEnterLiveAlign={() => {
          setPaintSourceId(null);
          setShowHandles(true);
          setMobileTab('none');
          setLiveAlignMode(true);
          showToast('Live Dark Align — drag corners on your wall, then tap Lock & Present!');
        }}
        onOpenConnect={() => setOpenModal('connect')}
        onOpenProjectorSetup={() => setOpenModal('projector')}
        onEnterPresent={() => {
          setPaintSourceId(null);
          setLiveAlignMode(false);
          setPresentMode(true);
        }}
      />

      {/* iPhone 16 Pro Max 1-Tap Easy Action Strip */}
      {!liveAlignMode && (
        <div className="mobile-quickbar">
          <button
            type="button"
            className={`btn ${mobileTab === 'templates' ? 'btn-active' : ''}`}
            onClick={() => setMobileTab((prev) => (prev === 'templates' ? 'none' : 'templates'))}
          >
            <FolderKanban size={12} style={{ color: 'var(--accent-gold)' }} /> Presets
          </button>
          <button
            type="button"
            className="btn"
            onClick={() => {
              setOpenYouTubeNonce((n) => n + 1);
              setMobileTab('sources');
            }}
          >
            <Youtube size={12} style={{ color: '#ff4d4d' }} /> YouTube
          </button>
          <button
            type="button"
            className={`btn ${drawMode === 'freehand-polygon' ? 'btn-active' : ''}`}
            onClick={() => {
              setPaintSourceId(null);
              sharedProps.onStartDraw('freehand-polygon');
            }}
          >
            <Brush size={12} style={{ color: 'var(--accent-gold)' }} /> Trace
          </button>
          <button
            type="button"
            className={`btn ${paintSourceId ? 'btn-active' : ''}`}
            onClick={() => {
              if (paintSourceId) setPaintSourceId(null);
              else sharedProps.onStartLaserPaint();
            }}
          >
            <Sparkles size={12} style={{ color: 'var(--accent)' }} /> Paint
          </button>
          {project.cues.length >= 2 && (
            <button
              type="button"
              className={`btn ${project.settings.autoAdvanceCues ? 'btn-active-cyan' : ''}`}
              onClick={() => {
                const next = !project.settings.autoAdvanceCues;
                store.updateSettings({ autoAdvanceCues: next });
                showToast(next ? `Auto Show ON (${project.settings.autoAdvanceSec}s)` : 'Auto Show OFF');
              }}
            >
              <Repeat size={12} /> Auto
            </button>
          )}
          <button
            type="button"
            className="btn"
            onClick={() => {
              setPaintSourceId(null);
              setShowHandles(true);
              setMobileTab('none');
              setLiveAlignMode(true);
            }}
          >
            <Crosshair size={12} style={{ color: 'var(--accent-cyan)' }} /> Dark Align
          </button>
          <button type="button" className="btn" onClick={sharedProps.onStartBlankCanvas}>
            <Plus size={12} /> Blank
          </button>
          <button type="button" className="btn" disabled={!store.canUndo} onClick={store.undo}>
            <Undo2 size={12} /> Undo
          </button>
        </div>
      )}

      <div className={`studio-body ${mobileTab !== 'none' && !liveAlignMode ? 'sheet-open' : ''}`}>
        {/* Desktop Left Studio Panel */}
        <aside className="panel-left">
          <div className="panel-tabs">
            <button type="button" className={`panel-tab ${leftTab === 'surfaces' ? 'active' : ''}`} onClick={() => setLeftTab('surfaces')}>
              <Layers size={13} /> Map
            </button>
            <button type="button" className={`panel-tab ${leftTab === 'sources' ? 'active' : ''}`} onClick={() => setLeftTab('sources')}>
              <Sparkles size={13} /> Sources
            </button>
            <button type="button" className={`panel-tab ${leftTab === 'templates' ? 'active' : ''}`} onClick={() => setLeftTab('templates')}>
              <FolderKanban size={13} /> Presets
            </button>
            <button type="button" className={`panel-tab ${leftTab === 'cues' ? 'active' : ''}`} onClick={() => setLeftTab('cues')}>
              <ListVideo size={13} /> Cues
            </button>
          </div>
          <div className="panel-scroll">
            {leftTab === 'surfaces' && <SurfacesView {...sharedProps} />}
            {leftTab === 'sources' && <SourcesView {...sharedProps} />}
            {leftTab === 'templates' && <TemplatesView {...sharedProps} />}
            {leftTab === 'cues' && <CuesView {...sharedProps} />}
          </div>
        </aside>

        {/* Center Interactive WebGL2 Mapping Canvas */}
        <StageCanvas
          project={project}
          mediaManager={mediaManager}
          audioMetricsRef={audioMetricsRef}
          selectedSurfaceId={store.selectedSurfaceId}
          selectedVertexIndex={store.selectedVertexIndex}
          onSelectSurface={store.setSelectedSurfaceId}
          onSelectVertex={store.setSelectedVertexIndex}
          onUpdatePoints={store.updateSurfacePoints}
          onBeginDrag={store.beginDragHistory}
          onEndDrag={store.endDragHistory}
          drawMode={drawMode}
          onFinishDraw={(type, pts) => {
            store.addSurface(type, pts);
            setDrawMode(null);
            showToast(`Created freestyle ${type} (${pts.length} pts)`);
          }}
          onCancelDraw={() => setDrawMode(null)}
          paintSourceId={paintSourceId}
          onAppendDoodleStroke={store.appendDoodleStroke}
          onUndoDoodle={store.undoDoodleStroke}
          onClearDoodle={store.clearDoodle}
          onExitPaint={() => setPaintSourceId(null)}
          showHandles={(showHandles || liveAlignMode) && !paintSourceId}
          liveAlignMode={liveAlignMode}
          onExitLiveAlign={() => setLiveAlignMode(false)}
          onLockToPresent={() => {
            setLiveAlignMode(false);
            setPresentMode(true);
          }}
          onInsertPolygonVertex={(id, edgeIdx, pt) => {
            store.insertPolygonVertex(id, edgeIdx, pt);
            showToast('Inserted vertex on edge');
          }}
          onNudge={store.nudgeSelection}
          onToggleSnap={() => store.updateSettings({ snapEnabled: !project.settings.snapEnabled })}
          onCanvasTapBackground={() => setMobileTab('none')}
          rendererRefExternal={rendererRef}
        />

        {/* Desktop Right Inspector Panel */}
        <aside className="panel-right">
          <div className="panel-tabs">
            <button type="button" className={`panel-tab ${rightTab === 'transform' ? 'active' : ''}`} onClick={() => setRightTab('transform')}>
              <Move size={13} /> Warp
            </button>
            <button type="button" className={`panel-tab ${rightTab === 'fx' ? 'active' : ''}`} onClick={() => setRightTab('fx')}>
              <Sliders size={13} /> FX
            </button>
            <button type="button" className={`panel-tab ${rightTab === 'glsl' ? 'active' : ''}`} onClick={() => setRightTab('glsl')}>
              <Code2 size={13} /> GLSL
            </button>
          </div>
          <div className="panel-scroll">
            {rightTab === 'transform' && <InspectorTransformView {...sharedProps} />}
            {rightTab === 'fx' && <InspectorFxView {...sharedProps} />}
            {rightTab === 'glsl' && <InspectorGlslView {...sharedProps} />}
          </div>
        </aside>

        {/* iPhone 16 Pro Max Bottom Sheet Drawer */}
        {mobileTab !== 'none' && !liveAlignMode && (
          <div className="mobile-sheet" key={mobileTab}>
            <div className="mobile-sheet-header" onClick={() => setMobileTab('none')}>
              <div className="sheet-grabber" />
              <div className="mobile-sheet-header-row">
                <span style={{ textTransform: 'capitalize' }}>
                  {mobileTab === 'map'
                    ? 'Warp & Input Slice'
                    : mobileTab === 'fx'
                      ? 'Easy FX, Laser & BPM'
                      : mobileTab === 'templates'
                        ? '21 Ready-Made Templates'
                        : mobileTab === 'sources'
                          ? 'YouTube, Media & 32 Visuals'
                          : mobileTab}
                </span>
                <button
                  type="button"
                  className="btn btn-icon btn-xs btn-ghost"
                  onClick={(e) => {
                    e.stopPropagation();
                    setMobileTab('none');
                  }}
                >
                  <X size={15} />
                </button>
              </div>
            </div>
            <div className="mobile-sheet-body">
              {mobileTab === 'surfaces' && <SurfacesView {...sharedProps} />}
              {mobileTab === 'sources' && <SourcesView {...sharedProps} />}
              {mobileTab === 'templates' && <TemplatesView {...sharedProps} />}
              {mobileTab === 'cues' && <CuesView {...sharedProps} />}
              {mobileTab === 'map' && <InspectorTransformView {...sharedProps} />}
              {mobileTab === 'fx' && <InspectorFxView {...sharedProps} />}
            </div>
          </div>
        )}
      </div>

      {/* iPhone 16 Pro Max Thumb Dock */}
      {!liveAlignMode && (
        <nav className="mobile-dock">
          {(
            [
              ['surfaces', Layers, 'Layers'],
              ['map', Move, 'Warp'],
              ['sources', Sparkles, 'Sources'],
              ['fx', Sliders, 'FX'],
              ['templates', FolderKanban, 'Presets'],
              ['cues', Play, 'Cues'],
            ] as [MobileTab, React.FC<{ size?: number }>, string][]
          ).map(([id, Icon, label]) => (
            <button
              key={id}
              type="button"
              className={mobileTab === id ? 'active' : ''}
              onClick={() => setMobileTab((prev) => (prev === id ? 'none' : id))}
            >
              <Icon size={18} />
              <span>{label}</span>
            </button>
          ))}
        </nav>
      )}

      {/* Clean Fullscreen Present Mode (iPhone USB-C -> HDMI wired zero-lag output!) */}
      {presentMode && (
        <OutputStage
          projectOverride={project}
          mediaManagerOverride={mediaManager}
          audioMetricsOverride={audioMetricsRef}
          onExit={() => setPresentMode(false)}
        />
      )}

      {openModal === 'projector' && (
        <ProjectorSetupModal
          project={project}
          onUpdateSettings={store.updateSettings}
          onClose={() => setOpenModal('none')}
          onToast={showToast}
        />
      )}
      {openModal === 'connect' && (
        <ConnectModal
          project={project}
          syncStatus={syncStatus}
          onConnectWs={(url) => {
            syncRef.current?.connectWebSocket(url);
            showToast(`Connecting to ${url}...`);
          }}
          onDisconnectWs={() => syncRef.current?.disconnectWebSocket()}
          onOpenPopout={handleOpenPopout}
          onClose={() => setOpenModal('none')}
          onToast={showToast}
        />
      )}

      {toast && <div className="toast">{toast}</div>}
    </div>
  );
};
