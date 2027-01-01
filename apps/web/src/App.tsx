import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AudioReactiveEngine,
  BpmClock,
  MotionGestureDetector,
  parseProjectJson,
  serializeProjectToJson,
  WebGL2Renderer,
  type AudioMetrics,
  type Point,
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
  Repeat,
  ScanLine,
  Sliders,
  Sparkles,
  Undo2,
  Wand2,
  X,
  Youtube,
} from 'lucide-react';
import { useProjectStore } from './store/useProjectStore';
import { SyncClient, type SyncStatus } from './store/sync';
import { MediaManager } from './utils/media';
import { MidiController, type MidiAction } from './utils/midi';
import { TopBar } from './components/TopBar';
import { StageCanvas, type DrawToolMode } from './components/StageCanvas';
import { OutputStage } from './components/OutputStage';
import { ConnectModal, ProjectorSetupModal } from './components/Modals';
import { AdminSettingsModal } from './components/AdminSettingsModal';
import { AiStudioPanel } from './components/AiStudioPanel';
import { EasyModeView } from './components/EasyModeView';
import { LiveArScannerOverlay } from './components/LiveArScannerOverlay';
import {
  CuesView,
  InspectorFxView,
  InspectorGlslView,
  InspectorTransformView,
  SourcesView,
  SurfacesView,
  TemplatesView,
  type MidiUiState,
} from './components/PanelContent';

type LeftTab = 'surfaces' | 'sources' | 'templates' | 'cues' | 'ai';
type RightTab = 'transform' | 'fx' | 'glsl';
type MobileTab = 'none' | 'surfaces' | 'sources' | 'templates' | 'cues' | 'fx' | 'map' | 'ai';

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
  const [liveArScanOpen, setLiveArScanOpen] = useState(false);
  const [presentMode, setPresentMode] = useState(false);
  const [openModal, setOpenModal] = useState<'none' | 'connect' | 'projector' | 'admin'>('none');
  const [toast, setToast] = useState<string | null>(null);
  const [audioActive, setAudioActive] = useState(false);
  const [audioMood, setAudioMood] = useState<AudioMetrics['mood']>('chill');
  const [gesturesRunning, setGesturesRunning] = useState(false);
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
  const midiCtrl = useMemo(() => new MidiController(), []);
  const gestureDetector = useMemo(() => new MotionGestureDetector(), []);

  const [midiState, setMidiState] = useState<MidiUiState>({
    connected: false,
    supported: midiCtrl.isSupported,
    devices: [],
    learning: null,
    bindings: midiCtrl.getBindings(),
  });

  const audioMetricsRef = useRef<AudioMetrics>({
    bass: 0,
    mid: 0,
    high: 0,
    energy: 0,
    beat: 0,
    kick: 0,
    snare: 0,
    drop: 0,
    mood: 'chill',
  });
  const rendererRef = useRef<WebGL2Renderer | null>(null);
  const syncRef = useRef<SyncClient | null>(null);
  const toastTimerRef = useRef<number | null>(null);
  const lastDropSwitchRef = useRef(0);
  const lastMoodUiRef = useRef(0);
  const projectRef = useRef(project);
  projectRef.current = project;

  const showToast = (msg: string) => {
    setToast(msg);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToast(null), 2600);
  };

  // Automatically hide AI tab if Admin disables AI features
  useEffect(() => {
    if (!project.settings.aiEnabled) {
      if (leftTab === 'ai') setLeftTab('surfaces');
      if (mobileTab === 'ai') setMobileTab('none');
    }
  }, [project.settings.aiEnabled, leftTab, mobileTab]);

  // Stop gestures if Admin disables gestures
  useEffect(() => {
    if (!project.settings.gesturesEnabled && gesturesRunning) {
      setGesturesRunning(false);
    }
  }, [project.settings.gesturesEnabled, gesturesRunning]);

  // Sample Web Audio FFT or Tap-BPM Clock ONLY when active (zero wasted background rAF when idle!)
  useEffect(() => {
    if (!audioActive && !project.settings.bpmEnabled) {
      audioMetricsRef.current = { bass: 0, mid: 0, high: 0, energy: 0, beat: 0, mood: 'chill' };
      setAudioMood('chill');
      return;
    }
    let raf = 0;
    const tick = (now: number) => {
      const p = projectRef.current;
      const s = p.settings;
      let metrics: AudioMetrics;
      if (audioEngine.isRunning) {
        metrics = audioEngine.sample(s.audioGain);
      } else if (s.bpmEnabled) {
        metrics = bpmClock.sample(s.bpm, now);
      } else {
        metrics = { bass: 0, mid: 0, high: 0, energy: 0, beat: 0, mood: 'chill' };
      }
      audioMetricsRef.current = metrics;

      // Throttle mood UI pill update to ~4Hz (zero 60fps React re-render overhead!)
      if (now - lastMoodUiRef.current > 260) {
        lastMoodUiRef.current = now;
        if (metrics.mood) setAudioMood(metrics.mood);
      }

      // Auto-VJ Drop Director: switch to next cue on big bass drop when enabled
      if (
        s.autoVjEnabled &&
        s.autoAdvanceCues &&
        (metrics.drop ?? 0) > 0.65 &&
        p.cues.length >= 2 &&
        now - lastDropSwitchRef.current > 3500
      ) {
        lastDropSwitchRef.current = now;
        const idx = p.cues.findIndex((c) => c.id === s.activeCueId);
        const next = p.cues[(idx + 1) % p.cues.length];
        if (next) store.triggerCue(next.id);
      }

      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [audioActive, project.settings.bpmEnabled, audioEngine, bpmClock, store]);

  // Lightweight Camera Hand-Wave Gesture Tracker (<1% CPU, 64x48 @ ~8Hz)
  useEffect(() => {
    if (!gesturesRunning || !project.settings.gesturesEnabled) return;
    let cancelled = false;
    let stream: MediaStream | null = null;
    let timer = 0;
    let videoEl: HTMLVideoElement | null = null;

    const start = async () => {
      try {
        if (!navigator.mediaDevices?.getUserMedia) {
          showToast('Gesture camera requires HTTPS or localhost.');
          setGesturesRunning(false);
          return;
        }
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: 'user', width: { ideal: 160 }, height: { ideal: 120 } },
          audio: false,
        });
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        videoEl = document.createElement('video');
        videoEl.srcObject = stream;
        videoEl.muted = true;
        videoEl.playsInline = true;
        await videoEl.play().catch(() => {});

        const c = document.createElement('canvas');
        c.width = 64;
        c.height = 48;
        const ctx = c.getContext('2d', { willReadFrequently: true });
        gestureDetector.reset();

        timer = window.setInterval(() => {
          if (!ctx || !videoEl || videoEl.readyState < 2) return;
          ctx.drawImage(videoEl, 0, 0, 64, 48);
          const data = ctx.getImageData(0, 0, 64, 48).data;
          const res = gestureDetector.processFrame(data, 64, 48);
          if (!res.gesture) return;
          const p = projectRef.current;
          if (res.gesture === 'wave-right' && p.cues.length > 0) {
            const idx = p.cues.findIndex((x) => x.id === p.settings.activeCueId);
            const next = p.cues[(idx + 1) % p.cues.length];
            if (next) {
              store.triggerCue(next.id);
              showToast(`Wave → Cue: ${next.name}`);
            }
          } else if (res.gesture === 'wave-left' && p.cues.length > 0) {
            const idx = p.cues.findIndex((x) => x.id === p.settings.activeCueId);
            const prev = p.cues[(idx - 1 + p.cues.length) % p.cues.length];
            if (prev) {
              store.triggerCue(prev.id);
              showToast(`Wave ← Cue: ${prev.name}`);
            }
          } else if (res.gesture === 'burst') {
            store.updateSettings({ masterFlash: true });
            window.setTimeout(() => store.updateSettings({ masterFlash: false }), 280);
            showToast('Gesture Burst → Laser Flash!');
          }
        }, 125);
      } catch {
        showToast('Camera permission denied for Hand Gestures');
        setGesturesRunning(false);
      }
    };

    void start();
    return () => {
      cancelled = true;
      if (timer) window.clearInterval(timer);
      if (stream) stream.getTracks().forEach((t) => t.stop());
      if (videoEl) videoEl.srcObject = null;
    };
  }, [gesturesRunning, project.settings.gesturesEnabled, gestureDetector, store]);

  // Dual-transport Sync hub (BroadcastChannel + WebSocket LAN Relay + /api/osc triggers)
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
      } else if (msg.type === 'cmd:flash') {
        store.updateSettings({ masterFlash: msg.value });
      } else if (msg.type === 'cmd:brightness') {
        store.updateSettings({ masterBrightness: Math.max(0.15, Math.min(1.5, msg.value)) });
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
    if (!project.settings.autoAdvanceCues || project.cues.length < 2 || project.settings.playlistActive) return;
    const ms = Math.max(4, project.settings.autoAdvanceSec) * 1000;
    const id = window.setInterval(() => {
      const idx = project.cues.findIndex((c) => c.id === project.settings.activeCueId);
      const next = project.cues[(idx + 1) % project.cues.length];
      if (next) store.triggerCue(next.id);
    }, ms);
    return () => window.clearInterval(id);
  }, [
    project.settings.autoAdvanceCues,
    project.settings.autoAdvanceSec,
    project.settings.activeCueId,
    project.settings.playlistActive,
    project.cues,
    store,
  ]);

  // Show Playlist Sequence Runner
  useEffect(() => {
    if (!project.settings.playlistActive || project.playlist.length === 0) return;
    let index = 0;
    let timer = 0;

    const runStep = () => {
      const list = projectRef.current.playlist;
      if (list.length === 0) return;
      const item = list[index % list.length];
      if (item.kind === 'cue') {
        store.triggerCue(item.targetId);
      } else if (item.kind === 'template') {
        store.loadTemplate(item.targetId, false);
      } else if (item.kind === 'shader') {
        store.addShaderSourceAndAssign(item.targetId, item.name);
      }
      index = (index + 1) % list.length;
      timer = window.setTimeout(runStep, Math.max(5, item.durationSec) * 1000);
    };

    runStep();
    return () => {
      if (timer) window.clearTimeout(timer);
    };
  }, [project.settings.playlistActive, project.playlist.length, store]);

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
      showToast('Audio reactive OFF');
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

  const handleStartSystemAudio = async () => {
    const res = await audioEngine.startSystemAudio();
    if (res.ok) {
      setAudioActive(true);
      showToast('System Audio loopback active — synced directly to PC music!');
    } else {
      showToast(res.error || 'System Audio requires Windows 11 / Desktop Chrome or Edge');
    }
  };

  const handleConnectMidi = async () => {
    const res = await midiCtrl.connect(
      (action: MidiAction, value: number) => {
        const p = projectRef.current;
        if (action === 'blackout') {
          store.updateSettings({ blackout: !p.settings.blackout });
        } else if (action === 'flash') {
          store.updateSettings({ masterFlash: value > 0.1 });
        } else if (action === 'brightness') {
          store.updateSettings({ masterBrightness: 0.15 + value * 1.25 });
        } else if (action === 'nextCue' && p.cues.length > 0) {
          const idx = p.cues.findIndex((c) => c.id === p.settings.activeCueId);
          store.triggerCue(p.cues[(idx + 1) % p.cues.length].id);
        } else if (action === 'prevCue' && p.cues.length > 0) {
          const idx = p.cues.findIndex((c) => c.id === p.settings.activeCueId);
          store.triggerCue(p.cues[(idx - 1 + p.cues.length) % p.cues.length].id);
        } else if (action.startsWith('cue')) {
          const idx = parseInt(action.replace('cue', ''), 10);
          if (p.cues[idx]) store.triggerCue(p.cues[idx].id);
        }
      },
      (info) => {
        setMidiState({
          connected: true,
          supported: info.supported,
          devices: info.devices,
          learning: info.learning,
          bindings: midiCtrl.getBindings(),
        });
      },
    );
    if (res.ok) {
      setMidiState({
        connected: true,
        supported: true,
        devices: res.devices,
        learning: null,
        bindings: midiCtrl.getBindings(),
      });
      showToast(res.devices.length > 0 ? `MIDI ready: ${res.devices[0]}` : 'MIDI enabled — plug in any USB MIDI pad/knob!');
    } else {
      showToast(res.error || 'WebMIDI unavailable on this browser');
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
    onAddSurface: (type: SurfaceType, points?: Point[]) => {
      store.addSurface(type, points);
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
    onAddGroup: store.addGroup,
    onUpdateGroup: store.updateGroup,
    onDeleteGroup: store.deleteGroup,
    onAddPlaylistItem: store.addPlaylistItem,
    onRemovePlaylistItem: store.removePlaylistItem,
    onClearPlaylist: store.clearPlaylist,
    onReplaceProject: (p: typeof project) => store.replaceProject(p, true),
    onTransformAll: store.transformAllSurfaces,
    onTapBpm: handleTapBpm,
    onResyncBpm: handleResyncBpm,
    onStartSystemAudio: () => void handleStartSystemAudio(),
    audioMood,
    midiState,
    onConnectMidi: () => void handleConnectMidi(),
    onStartMidiLearn: (action: MidiAction | null) => {
      if (!midiState.connected) void handleConnectMidi();
      midiCtrl.startLearn(action);
      setMidiState((prev) => ({ ...prev, learning: action }));
      if (action) showToast(`Press any key/knob on your MIDI controller for "${action}"...`);
    },
    onClearMidiBindings: () => {
      midiCtrl.clearBindings();
      setMidiState((prev) => ({ ...prev, bindings: [], learning: null }));
      showToast('Cleared MIDI bindings');
    },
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

  useEffect(() => {
    const theme = project.settings.uiTheme === 'soft-aura' ? 'soft-aura' : 'dark';
    document.documentElement.setAttribute('data-theme', theme);
  }, [project.settings.uiTheme]);

  const isEasy = project.settings.uiMode === 'easy';
  const mobileDockTabs: [MobileTab, React.FC<{ size?: number }>, string][] = [
    ['surfaces', Layers, 'Layers'],
    ['map', Move, 'Warp'],
    ['sources', Sparkles, 'Sources'],
    ...(project.settings.aiEnabled ? ([['ai', Wand2, 'AI']] as [MobileTab, React.FC<{ size?: number }>, string][]) : []),
    ['fx', Sliders, 'FX'],
    ['templates', FolderKanban, 'Presets'],
    ['cues', Play, 'Cues'],
  ];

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
        gesturesRunning={gesturesRunning}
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
        onChangeUiMode={(mode) => {
          store.updateSettings({ uiMode: mode });
          setMobileTab('none');
          showToast(mode === 'easy' ? 'Easy Show Mode active' : 'Pro Studio Mode active');
        }}
        onChangeUiTheme={(theme) => {
          store.updateSettings({ uiTheme: theme });
          showToast(theme === 'soft-aura' ? 'Soft Aura Pastel theme active' : 'Obsidian Dark theme active');
        }}
        onOpenLiveArScan={() => {
          setPaintSourceId(null);
          setMobileTab('none');
          setLiveArScanOpen(true);
        }}
        onEnterLiveAlign={() => {
          setPaintSourceId(null);
          setShowHandles(true);
          setMobileTab('none');
          setLiveAlignMode(true);
          showToast('Live Dark Align — drag corners on your wall, then tap Lock & Present!');
        }}
        onOpenConnect={() => setOpenModal('connect')}
        onOpenProjectorSetup={() => setOpenModal('projector')}
        onOpenAdmin={() => setOpenModal('admin')}
        onEnterPresent={() => {
          setPaintSourceId(null);
          setLiveAlignMode(false);
          setPresentMode(true);
        }}
      />

      {/* iPhone 16 Pro Max 1-Tap Easy Action Strip (Studio Mode) */}
      {!liveAlignMode && !isEasy && (
        <div className="mobile-quickbar">
          {project.settings.spatialCalibrationEnabled && (
            <button
              type="button"
              className="btn btn-active-cyan"
              onClick={() => {
                setPaintSourceId(null);
                setMobileTab('none');
                setLiveArScanOpen(true);
              }}
            >
              <ScanLine size={12} /> Live Scan
            </button>
          )}
          {project.settings.aiEnabled && (
            <button
              type="button"
              className={`btn ${mobileTab === 'ai' ? 'btn-active' : ''}`}
              onClick={() => setMobileTab((prev) => (prev === 'ai' ? 'none' : 'ai'))}
            >
              <Wand2 size={12} style={{ color: '#a78bfa' }} /> AI Studio
            </button>
          )}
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

      <div className={`studio-body ${isEasy ? 'easy-body' : ''} ${mobileTab !== 'none' && !liveAlignMode && !isEasy ? 'sheet-open' : ''}`}>
        {/* Easy Mode Guided Wizard OR Full Pro Studio Left Panel */}
        {isEasy ? (
          <EasyModeView
            project={project}
            audioActive={audioActive}
            audioMood={audioMood}
            onLoadTemplate={store.loadTemplate}
            onApplyPalette={store.applyScenePalette}
            onShuffleVisuals={store.shuffleSceneVisuals}
            onOpenLiveArScan={() => setLiveArScanOpen(true)}
            onUpdateSettings={store.updateSettings}
            onStartLaserPaint={sharedProps.onStartLaserPaint}
            onStartTrace={() => sharedProps.onStartDraw('freehand-polygon')}
            onEnterLiveAlign={() => {
              setPaintSourceId(null);
              setShowHandles(true);
              setLiveAlignMode(true);
            }}
            onToggleAudio={() => void toggleAudio()}
            onTapBpm={handleTapBpm}
            onEnterPresent={() => {
              setPaintSourceId(null);
              setLiveAlignMode(false);
              setPresentMode(true);
            }}
            onOpenConnect={() => setOpenModal('connect')}
            onSwitchToStudio={(openAi) => {
              store.updateSettings({ uiMode: 'studio' });
              if (openAi && project.settings.aiEnabled) {
                setLeftTab('ai');
                setMobileTab('ai');
              }
            }}
            onToast={showToast}
          />
        ) : (
          <aside className="panel-left">
            <div className="panel-tabs">
              <button type="button" className={`panel-tab ${leftTab === 'surfaces' ? 'active' : ''}`} onClick={() => setLeftTab('surfaces')}>
                <Layers size={13} /> Map
              </button>
              <button type="button" className={`panel-tab ${leftTab === 'sources' ? 'active' : ''}`} onClick={() => setLeftTab('sources')}>
                <Sparkles size={13} /> Media
              </button>
              {project.settings.aiEnabled && (
                <button type="button" className={`panel-tab ${leftTab === 'ai' ? 'active' : ''}`} onClick={() => setLeftTab('ai')}>
                  <Wand2 size={13} style={{ color: leftTab === 'ai' ? '#c4b5fd' : undefined }} /> AI
                </button>
              )}
              <button type="button" className={`panel-tab ${leftTab === 'templates' ? 'active' : ''}`} onClick={() => setLeftTab('templates')}>
                <FolderKanban size={13} /> Stages
              </button>
              <button type="button" className={`panel-tab ${leftTab === 'cues' ? 'active' : ''}`} onClick={() => setLeftTab('cues')}>
                <ListVideo size={13} /> Cues
              </button>
            </div>
            <div className="panel-scroll">
              {leftTab === 'surfaces' && <SurfacesView {...sharedProps} />}
              {leftTab === 'sources' && <SourcesView {...sharedProps} />}
              {leftTab === 'ai' && project.settings.aiEnabled && (
                <AiStudioPanel
                  project={project}
                  onAddSource={store.addSource}
                  onAddSourceToAll={store.addSourceToAllSurfaces}
                  onAddSurface={store.addSurface}
                  onLoadTemplate={store.loadTemplate}
                  onApplyPalette={store.applyScenePalette}
                  onApplyAutoMappedScene={store.applyAutoMappedScene}
                  onRemixScene={store.remixCurrentScene}
                  onApplyAiDirector={store.applyAiDirectorPreset}
                  onShuffleVisuals={store.shuffleSceneVisuals}
                  onOpenLiveArScan={() => setLiveArScanOpen(true)}
                  onEnterLiveAlign={() => {
                    setPaintSourceId(null);
                    setShowHandles(true);
                    setMobileTab('none');
                    setLiveAlignMode(true);
                  }}
                  onUpdateSurfaceFx={store.updateSurfaceFx}
                  selectedSurfaceId={store.selectedSurfaceId}
                  rendererRef={rendererRef}
                  gesturesRunning={gesturesRunning}
                  onToggleGestures={() => setGesturesRunning((v) => !v)}
                  onToast={showToast}
                />
              )}
              {leftTab === 'templates' && <TemplatesView {...sharedProps} />}
              {leftTab === 'cues' && <CuesView {...sharedProps} />}
            </div>
          </aside>
        )}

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
          onTransformAll={store.transformAllSurfaces}
          onToggleSnap={() => store.updateSettings({ snapEnabled: !project.settings.snapEnabled })}
          onCanvasTapBackground={() => setMobileTab('none')}
          rendererRefExternal={rendererRef}
        />

        {/* Desktop Right Inspector Panel (Studio Mode only) */}
        {!isEasy && (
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
        )}

        {/* iPhone 16 Pro Max Floating Sheet Drawer (Studio Mode) */}
        {!isEasy && mobileTab !== 'none' && !liveAlignMode && (
          <div className="mobile-sheet" key={mobileTab}>
            <div className="mobile-sheet-header" onClick={() => setMobileTab('none')}>
              <div className="sheet-grabber" />
              <div className="mobile-sheet-header-row">
                <span style={{ textTransform: 'capitalize' }}>
                  {mobileTab === 'map'
                    ? 'Warp, Bezier, 3D & Physics'
                    : mobileTab === 'fx'
                      ? 'FX, Music, MIDI & Palettes'
                      : mobileTab === 'ai'
                        ? 'Auto-Scan Wall & AI Studio'
                        : mobileTab === 'templates'
                          ? 'Stages, My Rooms & Hub'
                          : mobileTab === 'sources'
                            ? 'YouTube, 3D, Physics & 32 Visuals'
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
              {mobileTab === 'ai' && project.settings.aiEnabled && (
                <AiStudioPanel
                  project={project}
                  onAddSource={store.addSource}
                  onAddSourceToAll={store.addSourceToAllSurfaces}
                  onAddSurface={store.addSurface}
                  onLoadTemplate={store.loadTemplate}
                  onApplyPalette={store.applyScenePalette}
                  onApplyAutoMappedScene={store.applyAutoMappedScene}
                  onRemixScene={store.remixCurrentScene}
                  onApplyAiDirector={store.applyAiDirectorPreset}
                  onShuffleVisuals={store.shuffleSceneVisuals}
                  onOpenLiveArScan={() => {
                    setMobileTab('none');
                    setLiveArScanOpen(true);
                  }}
                  onEnterLiveAlign={() => {
                    setPaintSourceId(null);
                    setShowHandles(true);
                    setMobileTab('none');
                    setLiveAlignMode(true);
                  }}
                  onUpdateSurfaceFx={store.updateSurfaceFx}
                  selectedSurfaceId={store.selectedSurfaceId}
                  rendererRef={rendererRef}
                  gesturesRunning={gesturesRunning}
                  onToggleGestures={() => setGesturesRunning((v) => !v)}
                  onToast={showToast}
                />
              )}
              {mobileTab === 'templates' && <TemplatesView {...sharedProps} />}
              {mobileTab === 'cues' && <CuesView {...sharedProps} />}
              {mobileTab === 'map' && <InspectorTransformView {...sharedProps} />}
              {mobileTab === 'fx' && <InspectorFxView {...sharedProps} />}
            </div>
          </div>
        )}
      </div>

      {/* Apple 2027 Floating Liquid Glass Capsule Dock (iPhone Studio Mode) */}
      {!liveAlignMode && !isEasy && (
        <nav className="mobile-dock" aria-label="Studio tools">
          {mobileDockTabs.map(([id, Icon, label]) => (
            <button
              key={id}
              type="button"
              className={mobileTab === id ? 'active' : ''}
              onClick={() => setMobileTab((prev) => (prev === id ? 'none' : id))}
            >
              <Icon size={17} />
              <span>{label}</span>
            </button>
          ))}
        </nav>
      )}

      {/* Live Camera AR Auto-Mapper Viewfinder */}
      {liveArScanOpen && (
        <LiveArScannerOverlay
          onApplyAutoMappedScene={store.applyAutoMappedScene}
          onLockAndAlign={() => {
            setPaintSourceId(null);
            setShowHandles(true);
            setLiveAlignMode(true);
          }}
          onLockAndPresent={() => {
            setPaintSourceId(null);
            setLiveAlignMode(false);
            setPresentMode(true);
          }}
          onClose={() => setLiveArScanOpen(false)}
          onToast={showToast}
        />
      )}

      {/* Clean Fullscreen Present Mode (Wireless AirScreen/AirPlay OR HDMI — tap once for Stealth Play Bar!) */}
      {presentMode && (
        <OutputStage
          projectOverride={project}
          mediaManagerOverride={mediaManager}
          audioMetricsOverride={audioMetricsRef}
          onShuffle={store.shuffleSceneVisuals}
          onNextCue={() => {
            if (project.cues.length === 0) return;
            const idx = project.cues.findIndex((c) => c.id === project.settings.activeCueId);
            const next = project.cues[(idx + 1) % project.cues.length];
            if (next) store.triggerCue(next.id);
          }}
          onToggleBlackout={() => store.updateSettings({ blackout: !project.settings.blackout })}
          onSetFlash={(on) => store.updateSettings({ masterFlash: on })}
          onExit={() => setPresentMode(false)}
        />
      )}

      {openModal === 'admin' && (
        <AdminSettingsModal
          project={project}
          onUpdateSettings={store.updateSettings}
          onResetFactory={store.resetToFactory}
          onClose={() => setOpenModal('none')}
          onToast={showToast}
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

