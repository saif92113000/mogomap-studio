import React, { useEffect, useRef, useState } from 'react';
import {
  AudioReactiveEngine,
  decodeProjectFromHash,
  parseProjectJson,
  WebGL2Renderer,
  type AudioMetrics,
  type Project,
} from '@mogomap/engine';
import { Maximize2, Minimize2, Pause, Play, Shuffle, SkipForward, X, Zap } from 'lucide-react';
import { MediaManager } from '../utils/media';
import { SyncClient } from '../store/sync';
import { YouTubeWarpLayer } from './YouTubeWarpLayer';

interface OutputStageProps {
  /** Provided when invoked in-page via "Present" button (Wireless AirPlay/AirScreen or HDMI!) */
  projectOverride?: Project;
  mediaManagerOverride?: MediaManager;
  audioMetricsOverride?: React.MutableRefObject<AudioMetrics>;
  onShuffle?: () => void;
  onNextCue?: () => void;
  onToggleBlackout?: () => void;
  onSetFlash?: (on: boolean) => void;
  onExit?: () => void;
  /** True when launched directly as standalone wireless/HDMI projector window (?mode=output) */
  standalone?: boolean;
}

export const OutputStage: React.FC<OutputStageProps> = ({
  projectOverride,
  mediaManagerOverride,
  audioMetricsOverride,
  onShuffle,
  onNextCue,
  onToggleBlackout,
  onSetFlash,
  onExit,
  standalone = false,
}) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [liveProject, setLiveProject] = useState<Project | null>(() => {
    if (projectOverride) return projectOverride;
    if (typeof window !== 'undefined' && window.location.hash.startsWith('#scene=')) {
      return decodeProjectFromHash(window.location.hash.slice(7));
    }
    return null;
  });
  const [showHud, setShowHud] = useState(true);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [syncConnected, setSyncConnected] = useState(false);
  const [interactiveYt, setInteractiveYt] = useState(false);
  const [ytPlaySignal, setYtPlaySignal] = useState(0);
  const [vpSize, setVpSize] = useState(() => ({
    w: typeof window !== 'undefined' ? window.innerWidth : 1920,
    h: typeof window !== 'undefined' ? window.innerHeight : 1080,
  }));

  useEffect(() => {
    const onResize = () => setVpSize({ w: window.innerWidth, h: window.innerHeight });
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  const activeProj = projectOverride ?? liveProject;
  const projectRef = useRef<Project | null>(activeProj);
  projectRef.current = activeProj;

  const hasYouTube = Boolean(
    activeProj?.surfaces.some((s) => {
      if (!s.visible || s.type === 'mask' || !s.sourceId) return false;
      const src = activeProj.sources.find((x) => x.id === s.sourceId);
      return Boolean(src && src.type === 'youtube' && src.youtubeVideoId);
    }),
  );

  const fallbackAudioRef = useRef<AudioMetrics>({ bass: 0, mid: 0, high: 0, energy: 0, beat: 0 });
  const localMediaRef = useRef<MediaManager | null>(null);

  // Sync receiver for standalone Google TV / second-display mode
  useEffect(() => {
    if (!standalone) return;
    const sync = new SyncClient('output');
    const unsubStatus = sync.onStatus((st) => setSyncConnected(st.wsConnected));
    const unsubMsg = sync.onMessage((msg) => {
      if (msg.type === 'state:full') {
        const safe = parseProjectJson(JSON.stringify(msg.project));
        if (safe) setLiveProject(safe);
      } else if (msg.type === 'state:settings') {
        setLiveProject((prev) =>
          prev ? { ...prev, settings: { ...prev.settings, ...msg.settings } } : prev,
        );
      } else if (msg.type === 'state:surface') {
        setLiveProject((prev) =>
          prev
            ? {
                ...prev,
                surfaces: prev.surfaces.map((s) => (s.id === msg.surface.id ? msg.surface : s)),
              }
            : prev,
        );
      } else if (msg.type === 'cmd:blackout') {
        setLiveProject((prev) =>
          prev ? { ...prev, settings: { ...prev.settings, blackout: msg.value } } : prev,
        );
      }
    });
    return () => {
      unsubStatus();
      unsubMsg();
      sync.dispose();
    };
  }, [standalone]);

  // Request Wake Lock so iPhone 16 Pro Max / MoGo 4 Laser browser never sleeps mid-party!
  useEffect(() => {
    let lock: WakeLockSentinel | null = null;
    if ('wakeLock' in navigator) {
      void navigator.wakeLock
        .request('screen')
        .then((l) => {
          lock = l;
        })
        .catch(() => {});
    }
    return () => {
      void lock?.release().catch(() => {});
    };
  }, []);

  // Auto-hide tiny exit/fullscreen pill after 2.6 seconds so pure black stage hits the wall
  useEffect(() => {
    if (interactiveYt) return;
    const t = window.setTimeout(() => setShowHud(false), 2600);
    return () => window.clearTimeout(t);
  }, [showHud, interactiveYt]);

  // Main 60fps WebGL2 Output Render Loop
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const renderer = new WebGL2Renderer(canvas, { highQualityShaders: window.innerWidth > 960 });
    const mm = mediaManagerOverride ?? new MediaManager();
    if (!mediaManagerOverride) localMediaRef.current = mm;
    const audioEngine = new AudioReactiveEngine();
    const audioRef = audioMetricsOverride ?? fallbackAudioRef;

    let lastSourcesRef: Project['sources'] | null = null;
    let rafId = 0;
    const loop = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      const targetW = Math.round(window.innerWidth * dpr);
      const targetH = Math.round(window.innerHeight * dpr);
      if (canvas.width !== targetW || canvas.height !== targetH) {
        canvas.width = targetW;
        canvas.height = targetH;
      }
      const p = projectRef.current;
      if (p) {
        if (p.sources !== lastSourcesRef) {
          mm.syncSources(p.sources);
          lastSourcesRef = p.sources;
        }
        renderer.render(p, audioRef.current, (id) => mm.getElement(id));
      }
      rafId = requestAnimationFrame(loop);
    };
    rafId = requestAnimationFrame(loop);

    return () => {
      cancelAnimationFrame(rafId);
      renderer.dispose();
      audioEngine.stop();
      if (!mediaManagerOverride) mm.disposeAll();
    };
  }, [mediaManagerOverride, audioMetricsOverride]);

  const toggleFullscreen = async () => {
    try {
      if (!document.fullscreenElement) {
        await document.documentElement.requestFullscreen();
        setIsFullscreen(true);
      } else {
        await document.exitFullscreen();
        setIsFullscreen(false);
      }
    } catch {
      /* iOS Safari standalone PWA already fills screen */
    }
  };

  // Multi-projector edge-blending slice (?slice=left|right&blend=0.14 OR project.settings.outputSlice)
  const urlParams = typeof window !== 'undefined' ? new URLSearchParams(window.location.search) : null;
  const sliceMode = (urlParams?.get('slice') as 'full' | 'left' | 'right' | null) ?? activeProj?.settings.outputSlice ?? 'full';
  const blendAmt = Math.max(0, Math.min(0.35, Number(urlParams?.get('blend')) || activeProj?.settings.outputEdgeBlend || 0.14));

  const sliceStyle: React.CSSProperties =
    sliceMode === 'left'
      ? {
          position: 'absolute',
          top: 0,
          left: 0,
          width: `${Math.round((2 - blendAmt) * 100)}%`,
          height: '100%',
          WebkitMaskImage: `linear-gradient(to right, #000 0%, #000 ${(1 - blendAmt) * 100}%, transparent 100%)`,
          maskImage: `linear-gradient(to right, #000 0%, #000 ${(1 - blendAmt) * 100}%, transparent 100%)`,
        }
      : sliceMode === 'right'
        ? {
            position: 'absolute',
            top: 0,
            right: 0,
            width: `${Math.round((2 - blendAmt) * 100)}%`,
            height: '100%',
            WebkitMaskImage: `linear-gradient(to left, #000 0%, #000 ${(1 - blendAmt) * 100}%, transparent 100%)`,
            maskImage: `linear-gradient(to left, #000 0%, #000 ${(1 - blendAmt) * 100}%, transparent 100%)`,
          }
        : { position: 'absolute', inset: 0 };

  return (
    <div
      className={`output-fullscreen ${showHud || interactiveYt ? 'show-cursor' : ''}`}
      onClick={() => setShowHud(true)}
      onTouchStart={() => setShowHud(true)}
      onMouseMove={() => setShowHud(true)}
      onDoubleClick={() => {
        if (!interactiveYt) void toggleFullscreen();
      }}
    >
      <div style={sliceStyle}>
        <canvas ref={canvasRef} style={{ position: 'relative', zIndex: 1 }} />
        {activeProj && (
          <YouTubeWarpLayer
            project={activeProj}
            stageWidth={vpSize.w}
            stageHeight={vpSize.h}
            interactive={interactiveYt}
            playSignal={ytPlaySignal}
          />
        )}
      </div>

      {standalone && !liveProject && !projectOverride && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 12,
            background: '#050507',
            color: '#f2f4f7',
            textAlign: 'center',
            padding: 24,
            zIndex: 4,
          }}
        >
          <div style={{ fontSize: 18, fontWeight: 700, letterSpacing: '-0.02em' }}>
            MoGoMap Studio · Projector Output Stage
          </div>
          <div style={{ fontSize: 13, color: '#a1a7b3', maxWidth: 420 }}>
            {syncConnected
              ? 'Connected! Waiting for live scene from your iPhone 16 Pro Max or Studio...'
              : 'Open this URL from the same Wi-Fi LAN server or pop it out from MoGoMap Studio to start projecting.'}
          </div>
        </div>
      )}

      <div className="output-overlay-hint" style={{ opacity: showHud || interactiveYt ? 1 : 0, pointerEvents: showHud || interactiveYt ? 'auto' : 'none', maxWidth: 'calc(100vw - 20px)', overflowX: 'auto' }}>
        <span style={{ fontFamily: 'var(--font-mono)', fontSize: 10.5, color: '#a1a7b3', whiteSpace: 'nowrap' }}>
          {standalone ? 'OUTPUT' : 'LIVE PRESENT'}
        </span>
        {onShuffle && (
          <button
            type="button"
            className="btn btn-xs btn-active"
            onClick={(e) => {
              e.stopPropagation();
              onShuffle();
            }}
          >
            <Shuffle size={11} /> Shuffle
          </button>
        )}
        {onNextCue && activeProj && activeProj.cues.length > 0 && (
          <button
            type="button"
            className="btn btn-xs"
            onClick={(e) => {
              e.stopPropagation();
              onNextCue();
            }}
          >
            <SkipForward size={11} /> Cue
          </button>
        )}
        {onSetFlash && (
          <button
            type="button"
            className={`btn btn-xs btn-flash ${activeProj?.settings.masterFlash ? 'flashing' : ''}`}
            onPointerDown={(e) => {
              e.stopPropagation();
              onSetFlash(true);
            }}
            onPointerUp={(e) => {
              e.stopPropagation();
              onSetFlash(false);
            }}
            onPointerLeave={() => onSetFlash(false)}
          >
            <Zap size={11} /> Flash
          </button>
        )}
        {onToggleBlackout && (
          <button
            type="button"
            className={`btn btn-xs ${activeProj?.settings.blackout ? 'btn-danger-active' : ''}`}
            onClick={(e) => {
              e.stopPropagation();
              onToggleBlackout();
            }}
          >
            {activeProj?.settings.blackout ? <Play size={11} /> : <Pause size={11} />} Blackout
          </button>
        )}
        {hasYouTube && (
          <button
            type="button"
            className={`btn btn-xs ${interactiveYt ? 'btn-active' : ''}`}
            onClick={(e) => {
              e.stopPropagation();
              setYtPlaySignal((n) => n + 1);
              setInteractiveYt((v) => !v);
            }}
          >
            {interactiveYt ? 'Lock Video' : 'Tap YT'}
          </button>
        )}
        <button type="button" className="btn btn-xs" onClick={(e) => { e.stopPropagation(); void toggleFullscreen(); }}>
          {isFullscreen ? <Minimize2 size={12} /> : <Maximize2 size={12} />}
        </button>
        {onExit && (
          <button type="button" className="btn btn-xs btn-primary" onClick={(e) => { e.stopPropagation(); onExit(); }}>
            <X size={12} /> Exit
          </button>
        )}
      </div>
    </div>
  );
};
