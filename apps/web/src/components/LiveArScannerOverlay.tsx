import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  autoDetectRoomObjects,
  REMIX_THEMES,
  type DetectedObjectRole,
  type DetectedRoomObject,
} from '@mogomap/engine';
import {
  Camera,
  Check,
  Pause,
  Play,
  RefreshCw,
  ScanLine,
  Sparkles,
  Video,
  X,
} from 'lucide-react';

interface LiveArScannerOverlayProps {
  onApplyAutoMappedScene: (
    objects: DetectedRoomObject[],
    themeId: string,
    includeWallBg: boolean,
    includePhysics: boolean,
  ) => void;
  onLockAndPresent: () => void;
  onLockAndAlign: () => void;
  onClose: () => void;
  onToast: (msg: string) => void;
}

const ROLE_ORDER: DetectedObjectRole[] = ['visual', 'outline', 'mask', 'ignore'];

function roleColor(role: DetectedObjectRole): string {
  switch (role) {
    case 'mask':
      return '#fb7185';
    case 'outline':
      return '#ffd25a';
    case 'visual':
      return '#38bdf8';
    default:
      return '#64748b';
  }
}

function roleLabel(role: DetectedObjectRole): string {
  switch (role) {
    case 'mask':
      return 'CUTOUT MASK';
    case 'outline':
      return 'NEON OUTLINE';
    case 'visual':
      return 'LIVE VISUAL';
    default:
      return 'OFF';
  }
}

/** Smooth animated synthetic living-room camera feed for testing when no physical camera is attached */
function drawSimulatedLiveRoomFrame(ctx: CanvasRenderingContext2D, w: number, h: number, t: number): void {
  const swayX = Math.sin(t * 0.7) * 6;
  const swayY = Math.cos(t * 0.55) * 4;

  // Warm living room plaster wall
  const grad = ctx.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0, '#dad3c7');
  grad.addColorStop(1, '#c5bdb0');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  // Wall-mounted dark TV in center
  ctx.fillStyle = '#11141c';
  ctx.fillRect(w * 0.31 + swayX, h * 0.25 + swayY, w * 0.38, h * 0.36);

  // Left framed wall art
  ctx.fillStyle = '#254469';
  ctx.fillRect(w * 0.08 + swayX, h * 0.22 + swayY, w * 0.17, h * 0.42);

  // Right round wall clock / mirror
  ctx.fillStyle = '#5c4028';
  ctx.beginPath();
  ctx.arc(w * 0.84 + swayX, h * 0.41 + swayY, Math.min(w, h) * 0.14, 0, Math.PI * 2);
  ctx.fill();

  // Media console / shelf beneath TV
  ctx.fillStyle = '#573a27';
  ctx.fillRect(w * 0.23 + swayX, h * 0.74 + swayY, w * 0.54, h * 0.19);
}

export const LiveArScannerOverlay: React.FC<LiveArScannerOverlayProps> = ({
  onApplyAutoMappedScene,
  onLockAndPresent,
  onLockAndAlign,
  onClose,
  onToast,
}) => {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const simCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const analysisCanvasRef = useRef<HTMLCanvasElement | null>(null);

  const [facingMode, setFacingMode] = useState<'environment' | 'user'>('environment');
  const [cameraState, setCameraState] = useState<'starting' | 'live' | 'simulated' | 'error'>('starting');
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [frozen, setFrozen] = useState(false);
  const [liveSync, setLiveSync] = useState(true);
  const [sensitivity, setSensitivity] = useState(56);
  const [themeId, setThemeId] = useState(REMIX_THEMES[0].id);
  const [includeWallBg, setIncludeWallBg] = useState(true);
  const [includePhysics, setIncludePhysics] = useState(true);
  const [detected, setDetected] = useState<DetectedRoomObject[]>([]);
  const [roleOverrides, setRoleOverrides] = useState<Record<string, DetectedObjectRole>>({});

  const frozenRef = useRef(frozen);
  frozenRef.current = frozen;
  const sensitivityRef = useRef(sensitivity);
  sensitivityRef.current = sensitivity;
  const liveSyncRef = useRef(liveSync);
  liveSyncRef.current = liveSync;
  const themeIdRef = useRef(themeId);
  themeIdRef.current = themeId;
  const wallBgRef = useRef(includeWallBg);
  wallBgRef.current = includeWallBg;
  const physRef = useRef(includePhysics);
  physRef.current = includePhysics;
  const roleOverridesRef = useRef(roleOverrides);
  roleOverridesRef.current = roleOverrides;

  // Merge user role taps cleanly across live frames by stable object label
  const applyOverrides = useCallback((items: DetectedRoomObject[]): DetectedRoomObject[] => {
    const ov = roleOverridesRef.current;
    return items.map((item) => (ov[item.label] ? { ...item, role: ov[item.label] } : item));
  }, []);

  // Start rear/front iPhone or laptop camera cleanly; always clean up tracks on exit!
  useEffect(() => {
    if (cameraState === 'simulated') return;
    let cancelled = false;
    let stream: MediaStream | null = null;

    const startCamera = async () => {
      setCameraState('starting');
      setCameraError(null);
      if (!navigator.mediaDevices?.getUserMedia) {
        setCameraState('error');
        setCameraError('Live camera requires HTTPS (works directly on iPhone Safari via GitHub Pages).');
        return;
      }
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: { ideal: facingMode },
            width: { ideal: 1280 },
            height: { ideal: 720 },
          },
          audio: false,
        });
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play().catch(() => {});
        }
        setCameraState('live');
      } catch (err) {
        if (cancelled) return;
        setCameraState('error');
        setCameraError(
          err instanceof Error
            ? `Camera unavailable (${err.message}). Tap "Demo Live Cam" to test real-time auto-mapping!`
            : 'Camera permission denied. Tap "Demo Live Cam" to test!',
        );
      }
    };

    void startCamera();
    return () => {
      cancelled = true;
      if (stream) stream.getTracks().forEach((t) => t.stop());
      if (videoRef.current) videoRef.current.srcObject = null;
    };
  }, [facingMode, cameraState === 'simulated']);

  // Live Simulated Camera render loop (when user clicks "Demo Live Cam")
  useEffect(() => {
    if (cameraState !== 'simulated') return;
    let raf = 0;
    const startMs = performance.now();
    const tick = (now: number) => {
      const c = simCanvasRef.current;
      if (c && !frozenRef.current) {
        const ctx = c.getContext('2d');
        if (ctx) drawSimulatedLiveRoomFrame(ctx, c.width, c.height, (now - startMs) * 0.001);
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [cameraState]);

  // Continuous Real-Time Multi-Object Vision Loop (~5fps, 160x90 buffer = <2% CPU!)
  useEffect(() => {
    if (cameraState !== 'live' && cameraState !== 'simulated') return;
    if (!analysisCanvasRef.current) {
      const ac = document.createElement('canvas');
      ac.width = 160;
      ac.height = 90;
      analysisCanvasRef.current = ac;
    }

    let lastPushMs = 0;
    const timer = window.setInterval(() => {
      if (frozenRef.current) return;
      const ac = analysisCanvasRef.current;
      if (!ac) return;
      const ctx = ac.getContext('2d', { willReadFrequently: true });
      if (!ctx) return;

      if (cameraState === 'live') {
        const vid = videoRef.current;
        if (!vid || vid.readyState < 2) return;
        ctx.drawImage(vid, 0, 0, 160, 90);
      } else {
        const sim = simCanvasRef.current;
        if (!sim) return;
        ctx.drawImage(sim, 0, 0, 160, 90);
      }

      const rgba = ctx.getImageData(0, 0, 160, 90).data;
      const rawFound = autoDetectRoomObjects(rgba, 160, 90, sensitivityRef.current);
      const found = applyOverrides(rawFound);
      setDetected(found);

      // When Live Auto-Map Sync is ON, push live detected layout straight to the WebGL2 stage every ~700ms!
      const now = performance.now();
      if (liveSyncRef.current && found.some((o) => o.role !== 'ignore') && now - lastPushMs > 700) {
        lastPushMs = now;
        onApplyAutoMappedScene(found, themeIdRef.current, wallBgRef.current, physRef.current);
      }
    }, 200);

    return () => window.clearInterval(timer);
  }, [cameraState, applyOverrides, onApplyAutoMappedScene]);

  const handleCycleObjectRole = (obj: DetectedRoomObject) => {
    const nextRole = ROLE_ORDER[(ROLE_ORDER.indexOf(obj.role) + 1) % ROLE_ORDER.length];
    setRoleOverrides((prev) => ({ ...prev, [obj.label]: nextRole }));
    setDetected((prev) => {
      const next = prev.map((o) => (o.id === obj.id ? { ...o, role: nextRole } : o));
      if (liveSync) {
        onApplyAutoMappedScene(next, themeId, includeWallBg, includePhysics);
      }
      return next;
    });
    onToast(`${obj.label} → ${roleLabel(nextRole)}`);
  };

  const commitDetectedNow = (mode: 'studio' | 'align' | 'present') => {
    const active = detected.filter((o) => o.role !== 'ignore');
    if (active.length === 0) {
      onToast('Point camera at a wall with objects (or raise Sensitivity / tap Demo Live Cam)');
      return;
    }
    onApplyAutoMappedScene(active, themeId, includeWallBg, includePhysics);
    onToast(`Locked & Auto-Mapped ${active.length} live object(s)!`);
    onClose();
    if (mode === 'align') onLockAndAlign();
    if (mode === 'present') onLockAndPresent();
  };

  const activeTheme = REMIX_THEMES.find((t) => t.id === themeId) ?? REMIX_THEMES[0];

  return (
    <div className="ar-scanner-overlay" role="dialog" aria-label="Live Camera AR Auto-Mapper">
      {/* Top Floating Liquid Glass Status Bar */}
      <div className="ar-scanner-top">
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0 }}>
          <span className="status-dot online" />
          <span style={{ fontWeight: 700, fontSize: 12.5, whiteSpace: 'nowrap' }}>Live AR Auto-Mapper</span>
          <span className="tag" style={{ color: 'var(--accent-cyan)', fontFamily: 'var(--font-mono)' }}>
            {detected.filter((o) => o.role !== 'ignore').length} Objects Live
          </span>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
          {cameraState === 'live' && (
            <button
              type="button"
              className="btn btn-xs"
              onClick={() => setFacingMode((m) => (m === 'environment' ? 'user' : 'environment'))}
              title="Switch rear/front camera"
            >
              <RefreshCw size={11} /> Flip
            </button>
          )}
          <button
            type="button"
            className={`btn btn-xs ${cameraState === 'simulated' ? 'btn-active-cyan' : ''}`}
            onClick={() => setCameraState((s) => (s === 'simulated' ? 'starting' : 'simulated'))}
            title="Switch between live camera and simulated living room camera"
          >
            <Video size={11} /> {cameraState === 'simulated' ? 'Use Real Cam' : 'Demo Live Cam'}
          </button>
          <button type="button" className="btn btn-icon btn-xs btn-ghost" onClick={onClose} aria-label="Close Live AR Scanner">
            <X size={16} />
          </button>
        </div>
      </div>

      {/* Main Live Camera Viewport + Real-Time AR Visual Preview Overlay */}
      <div className="ar-scanner-stage">
        <div className="ar-scanner-frame">
          {cameraState === 'simulated' ? (
            <canvas ref={simCanvasRef} width={640} height={360} className="ar-scanner-video" />
          ) : (
            <video ref={videoRef} playsInline muted autoPlay className="ar-scanner-video" />
          )}

          {/* Real-Time Interactive AR Object Overlay directly over the live camera! */}
          {(cameraState === 'live' || cameraState === 'simulated') && (
            <div className="ar-scanner-ar-layer">
              {detected.map((obj) => {
                const col = roleColor(obj.role);
                const isOff = obj.role === 'ignore';
                return (
                  <button
                    key={obj.id}
                    type="button"
                    className="ar-object-hitbox"
                    style={{
                      left: `${obj.bbox.x * 100}%`,
                      top: `${obj.bbox.y * 100}%`,
                      width: `${obj.bbox.w * 100}%`,
                      height: `${obj.bbox.h * 100}%`,
                      borderColor: col,
                      borderRadius: obj.shape === 'circle' ? '50%' : 10,
                      background:
                        obj.role === 'mask'
                          ? 'rgba(5, 6, 10, 0.72)'
                          : obj.role === 'visual'
                            ? `linear-gradient(135deg, ${activeTheme.borderColor}42, rgba(255,107,43,0.22))`
                            : obj.role === 'outline'
                              ? 'rgba(0,0,0,0.28)'
                              : 'rgba(100,116,139,0.12)',
                      opacity: isOff ? 0.45 : 1,
                      boxShadow: isOff ? 'none' : `0 0 18px ${col}55, inset 0 0 14px ${col}33`,
                    }}
                    onClick={() => handleCycleObjectRole(obj)}
                    title="Tap to switch: Live Visual → Neon Outline → Cutout Mask → Off"
                  >
                    <span className="ar-object-tag" style={{ background: col }}>
                      {obj.label} · {roleLabel(obj.role)}
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {(cameraState === 'live' || cameraState === 'simulated') && (
          <div className="ar-scanner-hint">
            16:9 Projector Frame · Tap any glowing box to toggle Visual / Neon / Cutout Mask
          </div>
        )}

        {/* Friendly Camera Fallback Prompt */}
        {cameraState === 'error' && (
          <div className="ar-scanner-error">
            <Camera size={28} style={{ color: 'var(--accent-cyan)' }} />
            <div style={{ fontWeight: 700, fontSize: 15 }}>Live Camera Not Active</div>
            <div style={{ fontSize: 12, color: 'var(--text-secondary)', maxWidth: 380, lineHeight: 1.45 }}>
              {cameraError}
            </div>
            <div style={{ display: 'flex', gap: 8 }}>
              <button type="button" className="btn btn-sm btn-primary" onClick={() => setCameraState('simulated')}>
                <Video size={13} /> Launch Demo Live Cam
              </button>
              <button type="button" className="btn btn-sm" onClick={() => setCameraState('starting')}>
                <RefreshCw size={13} /> Retry Camera
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Bottom Floating Liquid Glass Control Capsule */}
      <div className="ar-scanner-bottom">
        {/* Live Theme Pills */}
        <div className="ar-theme-strip">
          {REMIX_THEMES.map((t) => (
            <button
              key={t.id}
              type="button"
              className={`btn btn-xs ${themeId === t.id ? 'btn-active' : ''}`}
              style={{ flexShrink: 0 }}
              onClick={() => {
                setThemeId(t.id);
                if (liveSync && detected.length > 0) {
                  onApplyAutoMappedScene(detected, t.id, includeWallBg, includePhysics);
                }
              }}
            >
              {t.name}
            </button>
          ))}
        </div>

        {/* Sensitivity + Toggles + Lock CTAs */}
        <div className="ar-controls-row">
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 145, flex: 1 }}>
            <span style={{ fontSize: 10.5, color: 'var(--text-secondary)', whiteSpace: 'nowrap' }}>
              Sensitivity {sensitivity}%
            </span>
            <input
              type="range"
              className="slider"
              min={15}
              max={92}
              step={1}
              value={sensitivity}
              onChange={(e) => setSensitivity(parseInt(e.target.value, 10))}
            />
          </div>

          <button
            type="button"
            className={`btn btn-xs ${frozen ? 'btn-active' : ''}`}
            onClick={() => setFrozen((v) => !v)}
          >
            {frozen ? <Play size={11} /> : <Pause size={11} />} {frozen ? 'Resume' : 'Freeze'}
          </button>

          <button
            type="button"
            className={`btn btn-xs ${liveSync ? 'btn-active-cyan' : ''}`}
            onClick={() => setLiveSync((v) => !v)}
            title="Continuously auto-map detected objects onto the live WebGL2 stage"
          >
            <ScanLine size={11} /> Live Sync
          </button>

          <button
            type="button"
            className={`btn btn-xs ${includePhysics ? 'btn-active-cyan' : ''}`}
            onClick={() => setIncludePhysics((v) => !v)}
          >
            <Sparkles size={11} /> Physics
          </button>

          <button
            type="button"
            className="btn btn-sm"
            onClick={() => commitDetectedNow('align')}
            title="Lock detected shapes and jump into Dark Wall Align"
          >
            Lock &amp; Fit
          </button>

          <button
            type="button"
            className="btn btn-sm btn-primary"
            onClick={() => commitDetectedNow('present')}
            title="Lock detected shapes and project fullscreen immediately!"
          >
            <Check size={13} /> Map &amp; Project!
          </button>
        </div>
      </div>
    </div>
  );
};
