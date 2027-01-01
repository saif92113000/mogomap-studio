import React, { useEffect, useRef, useState } from 'react';
import {
  computePointSnap,
  getSurfaceOutline,
  pointInPolygon,
  simplifyFreehandStroke,
  WebGL2Renderer,
  type AudioMetrics,
  type DoodleStroke,
  type Point,
  type Project,
  type SnapGuide,
  type Surface,
  type SurfaceType,
} from '@mogomap/engine';
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Check,
  Crosshair,
  Magnet,
  Maximize2,
  Move,
  RotateCcw,
  Trash2,
  Undo2,
  X,
  Youtube,
  Play,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import type { MediaManager } from '../utils/media';
import { YouTubeWarpLayer } from './YouTubeWarpLayer';

export type DrawToolMode = 'polygon' | 'mask' | 'freehand-polygon' | 'freehand-mask';

interface StageCanvasProps {
  project: Project;
  mediaManager: MediaManager;
  audioMetricsRef: React.MutableRefObject<AudioMetrics>;
  selectedSurfaceId: string | null;
  selectedVertexIndex: number;
  onSelectSurface: (id: string | null) => void;
  onSelectVertex: (idx: number) => void;
  onUpdatePoints: (id: string, points: Point[]) => void;
  onBeginDrag: () => void;
  onEndDrag: () => void;
  drawMode: DrawToolMode | null;
  onFinishDraw: (type: SurfaceType, points: Point[]) => void;
  onCancelDraw: () => void;
  paintSourceId: string | null;
  onAppendDoodleStroke: (sourceId: string, stroke: DoodleStroke) => void;
  onUndoDoodle: (sourceId: string) => void;
  onClearDoodle: (sourceId: string) => void;
  onExitPaint: () => void;
  showHandles: boolean;
  liveAlignMode: boolean;
  onExitLiveAlign: () => void;
  onLockToPresent: () => void;
  onInsertPolygonVertex: (surfaceId: string, edgeIndex: number, pt: Point) => void;
  onNudge: (dx: number, dy: number, wholeSurface: boolean) => void;
  onTransformAll?: (dx: number, dy: number, scale?: number, rotDeg?: number) => void;
  onToggleSnap: () => void;
  onCanvasTapBackground?: () => void;
  rendererRefExternal?: React.MutableRefObject<WebGL2Renderer | null>;
}

interface DragState {
  kind: 'vertex' | 'surface' | 'pan' | 'freehand' | 'paint';
  surfaceId?: string;
  vertexIndex?: number;
  startClientX: number;
  startClientY: number;
  initialPoints?: Point[];
  initialPan?: { x: number; y: number };
  isTouch?: boolean;
}

const PAINT_COLORS = ['#ffd25a', '#ff6b2b', '#22d3ee', '#00f0b5', '#ffffff', '#f43f5e'];

export const StageCanvas: React.FC<StageCanvasProps> = ({
  project,
  mediaManager,
  audioMetricsRef,
  selectedSurfaceId,
  selectedVertexIndex,
  onSelectSurface,
  onSelectVertex,
  onUpdatePoints,
  onBeginDrag,
  onEndDrag,
  drawMode,
  onFinishDraw,
  onCancelDraw,
  paintSourceId,
  onAppendDoodleStroke,
  onUndoDoodle,
  onClearDoodle,
  onExitPaint,
  showHandles,
  liveAlignMode,
  onExitLiveAlign,
  onLockToPresent,
  onInsertPolygonVertex,
  onNudge,
  onTransformAll,
  onToggleSnap,
  onCanvasTapBackground,
  rendererRefExternal,
}) => {
  const viewportRef = useRef<HTMLDivElement>(null);
  const frameRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const loupeCanvasRef = useRef<HTMLCanvasElement>(null);
  const rendererRef = useRef<WebGL2Renderer | null>(null);
  const projectRef = useRef(project);
  projectRef.current = project;

  const [stageSize, setStageSize] = useState({ w: 640, h: 360 });
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [guides, setGuides] = useState<SnapGuide[]>([]);
  const [draftPoints, setDraftPoints] = useState<Point[]>([]);
  const [fps, setFps] = useState(60);
  const [nudgeStep, setNudgeStep] = useState<number>(0.0025);
  const [nudgeWhole, setNudgeWhole] = useState(false);
  const [showNudge, setShowNudge] = useState(false);
  const [loupe, setLoupe] = useState<{ x: number; y: number; normX: number; normY: number } | null>(null);
  const loupeRef = useRef<{ x: number; y: number; normX: number; normY: number } | null>(null);
  loupeRef.current = loupe;
  const [paintColor, setPaintColor] = useState('#ffd25a');
  const [paintWidth, setPaintWidth] = useState(0.012);
  const [interactiveYouTube, setInteractiveYouTube] = useState(false);
  const [ytPlaySignal, setYtPlaySignal] = useState(0);

  const dragRef = useRef<DragState | null>(null);
  const pendingDragRef = useRef<{ surfaceId: string; points: Point[] } | null>(null);
  const dragRafRef = useRef<number | null>(null);
  const aspect = project.settings.resolution.width / Math.max(project.settings.resolution.height, 1);

  const hasVisibleYouTube = project.surfaces.some((s) => {
    if (!s.visible || s.type === 'mask' || !s.sourceId) return false;
    const src = project.sources.find((x) => x.id === s.sourceId);
    return Boolean(src && src.type === 'youtube' && src.youtubeVideoId);
  });

  useEffect(() => {
    if (!hasVisibleYouTube && interactiveYouTube) {
      setInteractiveYouTube(false);
    }
  }, [hasVisibleYouTube, interactiveYouTube]);

  // Sync media elements only when sources actually change (not 60x/sec inside rAF!)
  useEffect(() => {
    mediaManager.syncSources(project.sources);
  }, [mediaManager, project.sources]);

  // Fit 16:9 (or custom aspect) stage crisply inside viewport (0 padding in Live Align!)
  useEffect(() => {
    const el = viewportRef.current;
    if (!el) return;
    const calc = () => {
      const rect = el.getBoundingClientRect();
      const pad = liveAlignMode ? 0 : rect.width < 600 ? 10 : 30;
      const availW = Math.max(120, rect.width - pad * 2);
      const availH = Math.max(120, rect.height - pad * 2);
      let w = availW;
      let h = w / aspect;
      if (h > availH) {
        h = availH;
        w = h * aspect;
      }
      setStageSize((prev) => (Math.abs(prev.w - w) < 0.5 && Math.abs(prev.h - h) < 0.5 ? prev : { w, h }));
    };
    calc();
    const ro = new ResizeObserver(calc);
    ro.observe(el);
    return () => ro.disconnect();
  }, [aspect, liveAlignMode]);

  // Initialize WebGL2 Renderer and 60fps loop
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const highQuality = typeof window !== 'undefined' && window.innerWidth > 960;
    const renderer = new WebGL2Renderer(canvas, { highQualityShaders: highQuality });
    rendererRef.current = renderer;
    if (rendererRefExternal) rendererRefExternal.current = renderer;

    let rafId = 0;
    let frameCount = 0;
    let lastFpsTs = performance.now();

    const drawLoupe = (src: HTMLCanvasElement) => {
      const l = loupeRef.current;
      const dst = loupeCanvasRef.current;
      if (!l || !dst) return;
      const ctx = dst.getContext('2d');
      if (!ctx) return;
      const lw = 112;
      const lh = 112;
      ctx.fillStyle = '#000';
      ctx.fillRect(0, 0, lw, lh);
      const cropW = src.width * 0.12;
      const sx = l.normX * src.width - cropW * 0.5;
      const sy = l.normY * src.height - cropW * 0.5;
      ctx.drawImage(src, sx, sy, cropW, cropW, 0, 0, lw, lh);
    };

    const loop = (now: number) => {
      renderer.render(
        projectRef.current,
        audioMetricsRef.current,
        (id) => mediaManager.getElement(id),
        loupeRef.current ? drawLoupe : undefined,
      );
      if (projectRef.current.settings.showFps) {
        frameCount++;
        if (now - lastFpsTs >= 600) {
          setFps(Math.round((frameCount * 1000) / (now - lastFpsTs)));
          frameCount = 0;
          lastFpsTs = now;
        }
      }
      rafId = requestAnimationFrame(loop);
    };
    rafId = requestAnimationFrame(loop);

    return () => {
      cancelAnimationFrame(rafId);
      if (dragRafRef.current) cancelAnimationFrame(dragRafRef.current);
      renderer.dispose();
      rendererRef.current = null;
      if (rendererRefExternal) rendererRefExternal.current = null;
    };
  }, [mediaManager, audioMetricsRef, rendererRefExternal]);

  // Keep canvas backing buffer sharp (capped reasonably for silky mobile GPU speed)
  const bufferW = Math.min(1920, Math.round(project.settings.resolution.width * (window.innerWidth <= 960 ? 0.625 : 0.75)));
  const bufferH = Math.max(240, Math.round(bufferW / aspect));

  const clientToNorm = (clientX: number, clientY: number): Point => {
    const frame = frameRef.current;
    if (!frame) return { x: 0.5, y: 0.5 };
    const rect = frame.getBoundingClientRect();
    return {
      x: (clientX - rect.left) / Math.max(rect.width, 1),
      y: (clientY - rect.top) / Math.max(rect.height, 1),
    };
  };

  const scheduleDragPoints = (surfaceId: string, points: Point[]) => {
    pendingDragRef.current = { surfaceId, points };
    if (dragRafRef.current === null) {
      dragRafRef.current = requestAnimationFrame(() => {
        dragRafRef.current = null;
        const pending = pendingDragRef.current;
        pendingDragRef.current = null;
        if (pending) onUpdatePoints(pending.surfaceId, pending.points);
      });
    }
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (interactiveYouTube) return;
    const norm = clientToNorm(e.clientX, e.clientY);

    // Freestyle Live Laser Paint mode (draw glowing neon strokes directly on your wall!)
    if (paintSourceId) {
      const p0 = { x: Math.max(0, Math.min(1, norm.x)), y: Math.max(0, Math.min(1, norm.y)) };
      setDraftPoints([p0]);
      dragRef.current = {
        kind: 'paint',
        startClientX: e.clientX,
        startClientY: e.clientY,
        initialPoints: [p0],
      };
      e.currentTarget.setPointerCapture(e.pointerId);
      return;
    }

    // Freestyle click-to-draw polygon / mask mode
    if (drawMode === 'polygon' || drawMode === 'mask') {
      setDraftPoints((prev) => [...prev, { x: Math.max(0, Math.min(1, norm.x)), y: Math.max(0, Math.min(1, norm.y)) }]);
      return;
    }

    // Freehand finger/mouse brush trace mode (drag around any object!)
    if (drawMode === 'freehand-polygon' || drawMode === 'freehand-mask') {
      const p0 = { x: Math.max(0, Math.min(1, norm.x)), y: Math.max(0, Math.min(1, norm.y)) };
      setDraftPoints([p0]);
      dragRef.current = {
        kind: 'freehand',
        startClientX: e.clientX,
        startClientY: e.clientY,
        initialPoints: [p0],
      };
      e.currentTarget.setPointerCapture(e.pointerId);
      return;
    }

    if (!showHandles) return;

    const isTouch = e.pointerType === 'touch';
    const hitRadiusNorm = (isTouch ? 28 : 13) / Math.max(stageSize.w * zoom, 200);

    // 1. Check vertex handle hit on selected surface first (then all visible unlocked)
    const surfacesDesc = [...project.surfaces].sort((a, b) => b.zIndex - a.zIndex);
    const orderedCheck = selectedSurfaceId
      ? [
          ...surfacesDesc.filter((s) => s.id === selectedSurfaceId),
          ...surfacesDesc.filter((s) => s.id !== selectedSurfaceId),
        ]
      : surfacesDesc;

    for (const s of orderedCheck) {
      if (!s.visible || s.locked) continue;
      for (let i = 0; i < s.points.length; i++) {
        const pt = s.points[i];
        const dist = Math.hypot(norm.x - pt.x, (norm.y - pt.y) / aspect);
        if (dist <= hitRadiusNorm) {
          onSelectSurface(s.id);
          onSelectVertex(i);
          onBeginDrag();
          dragRef.current = {
            kind: 'vertex',
            surfaceId: s.id,
            vertexIndex: i,
            startClientX: e.clientX,
            startClientY: e.clientY,
            initialPoints: s.points.map((p) => ({ ...p })),
            isTouch,
          };
          e.currentTarget.setPointerCapture(e.pointerId);
          if (isTouch) {
            setLoupe({ x: e.clientX, y: e.clientY, normX: pt.x, normY: pt.y });
          }
          return;
        }
      }
    }

    // 1b. Check edge-midpoint '+' handle hit on selected polygon / mask for 1-tap vertex split
    if (selectedSurfaceId) {
      const selSurf = project.surfaces.find((s) => s.id === selectedSurfaceId);
      if (selSurf && selSurf.visible && !selSurf.locked && (selSurf.type === 'polygon' || selSurf.type === 'mask')) {
        for (let i = 0; i < selSurf.points.length; i++) {
          const a = selSurf.points[i];
          const b = selSurf.points[(i + 1) % selSurf.points.length];
          const mid = { x: (a.x + b.x) * 0.5, y: (a.y + b.y) * 0.5 };
          const dist = Math.hypot(norm.x - mid.x, (norm.y - mid.y) / aspect);
          if (dist <= hitRadiusNorm * 0.85) {
            onInsertPolygonVertex(selSurf.id, i, mid);
            return;
          }
        }
      }
    }

    // 2. Check surface body hit for whole-surface drag
    for (const s of surfacesDesc) {
      if (!s.visible) continue;
      if (pointInPolygon(norm, getSurfaceOutline(s))) {
        onSelectSurface(s.id);
        if (!s.locked) {
          onBeginDrag();
          dragRef.current = {
            kind: 'surface',
            surfaceId: s.id,
            startClientX: e.clientX,
            startClientY: e.clientY,
            initialPoints: s.points.map((p) => ({ ...p })),
            isTouch,
          };
          e.currentTarget.setPointerCapture(e.pointerId);
        }
        return;
      }
    }

    // 3. Background tap (collapse mobile drawer if open) / pan when zoomed
    onSelectSurface(null);
    onCanvasTapBackground?.();
    if (zoom > 1.01) {
      dragRef.current = {
        kind: 'pan',
        startClientX: e.clientX,
        startClientY: e.clientY,
        initialPan: { ...pan },
      };
      e.currentTarget.setPointerCapture(e.pointerId);
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current;
    if (!drag) return;

    if ((drag.kind === 'freehand' || drag.kind === 'paint') && drag.initialPoints) {
      const raw = clientToNorm(e.clientX, e.clientY);
      const pt = { x: Math.max(0, Math.min(1, raw.x)), y: Math.max(0, Math.min(1, raw.y)) };
      const last = drag.initialPoints[drag.initialPoints.length - 1];
      if (!last || Math.hypot(pt.x - last.x, pt.y - last.y) >= 0.005) {
        drag.initialPoints.push(pt);
        setDraftPoints([...drag.initialPoints]);
      }
      return;
    }

    if (drag.kind === 'pan' && drag.initialPan) {
      setPan({
        x: drag.initialPan.x + (e.clientX - drag.startClientX),
        y: drag.initialPan.y + (e.clientY - drag.startClientY),
      });
      return;
    }

    const frame = frameRef.current;
    if (!frame || !drag.surfaceId || !drag.initialPoints) return;
    const rect = frame.getBoundingClientRect();

    if (drag.kind === 'vertex' && drag.vertexIndex !== undefined) {
      const raw = clientToNorm(e.clientX, e.clientY);
      const snap = computePointSnap(
        raw,
        projectRef.current.surfaces,
        drag.surfaceId,
        drag.vertexIndex,
        0.016,
        projectRef.current.settings.snapEnabled,
        projectRef.current.settings.snapToGrid,
        projectRef.current.settings.gridSize,
      );
      setGuides(snap.guides);
      const nextPts = drag.initialPoints.map((p, idx) =>
        idx === drag.vertexIndex ? { x: snap.point.x, y: snap.point.y } : p,
      );
      scheduleDragPoints(drag.surfaceId, nextPts);
      if (drag.isTouch) {
        setLoupe({ x: e.clientX, y: e.clientY, normX: snap.point.x, normY: snap.point.y });
      }
      return;
    }

    if (drag.kind === 'surface') {
      const dx = (e.clientX - drag.startClientX) / Math.max(rect.width, 1);
      const dy = (e.clientY - drag.startClientY) / Math.max(rect.height, 1);
      const nextPts = drag.initialPoints.map((p) => ({ x: p.x + dx, y: p.y + dy }));
      scheduleDragPoints(drag.surfaceId, nextPts);
    }
  };

  const handlePointerUp = () => {
    if (dragRafRef.current !== null) {
      cancelAnimationFrame(dragRafRef.current);
      dragRafRef.current = null;
    }
    if (pendingDragRef.current) {
      const pending = pendingDragRef.current;
      pendingDragRef.current = null;
      onUpdatePoints(pending.surfaceId, pending.points);
    }
    if (dragRef.current?.kind === 'paint' && dragRef.current.initialPoints && paintSourceId) {
      const pts = dragRef.current.initialPoints;
      dragRef.current = null;
      setDraftPoints([]);
      if (pts.length >= 1) {
        onAppendDoodleStroke(paintSourceId, {
          color: paintColor,
          width: paintWidth,
          glow: true,
          points: pts,
        });
      }
      return;
    }
    if (dragRef.current?.kind === 'freehand' && dragRef.current.initialPoints && drawMode) {
      const rawPts = dragRef.current.initialPoints;
      dragRef.current = null;
      setDraftPoints([]);
      if (rawPts.length >= 3) {
        const simplified = simplifyFreehandStroke(rawPts, 0.012, 28);
        if (simplified.length >= 3) {
          onFinishDraw(drawMode === 'freehand-mask' ? 'mask' : 'polygon', simplified);
        }
      }
      return;
    }
    if (dragRef.current && (dragRef.current.kind === 'vertex' || dragRef.current.kind === 'surface')) {
      onEndDrag();
    }
    dragRef.current = null;
    setGuides([]);
    setLoupe(null);
  };

  const handleWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    if (e.ctrlKey || e.metaKey || Math.abs(e.deltaY) > 0) {
      const factor = e.deltaY > 0 ? 0.92 : 1.08;
      setZoom((z) => Math.max(0.5, Math.min(3.5, z * factor)));
    }
  };

  const svgW = aspect * 100;

  const renderSurfaceOverlay = (s: Surface) => {
    if (!s.visible || !showHandles) return null;
    const isSel = s.id === selectedSurfaceId;
    const stroke = s.type === 'mask' ? (isSel ? '#f43f5e' : 'rgba(244,63,94,0.55)') : isSel ? '#ff6b2b' : 'rgba(255,255,255,0.28)';
    const outline = getSurfaceOutline(s);
    const polyPts = outline.map((p) => `${p.x * svgW},${p.y * 100}`).join(' ');

    return (
      <g key={s.id}>
        {/* Outline */}
        <polygon
          points={polyPts}
          fill={isSel ? (s.type === 'mask' ? 'rgba(244,63,94,0.12)' : 'rgba(255,107,43,0.06)') : 'none'}
          stroke={stroke}
          strokeWidth={isSel ? 0.42 : 0.22}
          strokeDasharray={s.type === 'mask' ? '1.6 1.1' : undefined}
        />

        {/* Internal grid lines for mesh surface */}
        {s.type === 'mesh' &&
          Array.from({ length: s.meshRows + 1 }).map((_, r) => {
            const d = Array.from({ length: s.meshCols + 1 })
              .map((__, c) => {
                const pt = s.points[r * (s.meshCols + 1) + c];
                return `${c === 0 ? 'M' : 'L'} ${pt.x * svgW} ${pt.y * 100}`;
              })
              .join(' ');
            return <path key={`mr_${r}`} d={d} fill="none" stroke={stroke} strokeOpacity={isSel ? 0.55 : 0.25} strokeWidth={0.18} />;
          })}
        {s.type === 'mesh' &&
          Array.from({ length: s.meshCols + 1 }).map((_, c) => {
            const d = Array.from({ length: s.meshRows + 1 })
              .map((__, r) => {
                const pt = s.points[r * (s.meshCols + 1) + c];
                return `${r === 0 ? 'M' : 'L'} ${pt.x * svgW} ${pt.y * 100}`;
              })
              .join(' ');
            return <path key={`mc_${c}`} d={d} fill="none" stroke={stroke} strokeOpacity={isSel ? 0.55 : 0.25} strokeWidth={0.18} />;
          })}

        {/* Inscribed circle hint */}
        {s.type === 'circle' && isSel && s.points.length >= 4 && (
          <circle
            cx={(s.points[0].x + s.points[1].x + s.points[2].x + s.points[3].x) * 0.25 * svgW}
            cy={(s.points[0].y + s.points[1].y + s.points[2].y + s.points[3].y) * 25}
            r={1.1}
            fill="#22d3ee"
          />
        )}

        {/* Edge midpoint '+' dots on selected polygon / mask for instant vertex insertion */}
        {isSel &&
          !s.locked &&
          (s.type === 'polygon' || s.type === 'mask') &&
          s.points.map((pt, idx) => {
            const next = s.points[(idx + 1) % s.points.length];
            const mx = (pt.x + next.x) * 0.5 * svgW;
            const my = (pt.y + next.y) * 50;
            return (
              <circle
                key={`mid_${idx}`}
                cx={mx}
                cy={my}
                r={1.15}
                fill="#0d0e10"
                stroke="#22d3ee"
                strokeWidth={0.42}
              />
            );
          })}

        {/* Corner / Vertex handles (true aspect-preserving circles!) */}
        {isSel &&
          !s.locked &&
          s.points.map((pt, idx) => {
            const activeV = idx === selectedVertexIndex;
            return (
              <g key={idx}>
                <circle
                  cx={pt.x * svgW}
                  cy={pt.y * 100}
                  r={activeV ? 2.2 : 1.65}
                  fill={s.type === 'mask' ? '#f43f5e' : activeV ? '#ffd25a' : '#ff6b2b'}
                  stroke="#0d0e10"
                  strokeWidth={0.5}
                />
                {s.type !== 'mesh' && (
                  <text
                    x={pt.x * svgW + 2.4}
                    y={pt.y * 100 - 1.8}
                    fill="#ffffff"
                    fontSize="2.8"
                    fontFamily="JetBrains Mono, monospace"
                    fontWeight="700"
                    style={{ textShadow: '0 1px 2px #000' }}
                  >
                    {idx + 1}
                  </text>
                )}
              </g>
            );
          })}
      </g>
    );
  };

  const selectedSurfObj = project.surfaces.find((s) => s.id === selectedSurfaceId) ?? null;

  const cycleLayer = () => {
    if (project.surfaces.length === 0) return;
    const idx = project.surfaces.findIndex((s) => s.id === selectedSurfaceId);
    const next = project.surfaces[(idx + 1) % project.surfaces.length];
    onSelectSurface(next.id);
    onSelectVertex(0);
  };

  const cycleCorner = () => {
    if (!selectedSurfObj || selectedSurfObj.points.length === 0) return;
    onSelectVertex((selectedVertexIndex + 1) % selectedSurfObj.points.length);
  };

  return (
    <div
      ref={viewportRef}
      className={`stage-viewport ${liveAlignMode ? 'live-align' : ''}`}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerUp}
      onWheel={handleWheel}
    >
      {/* Live Dark Wall Alignment Floating Pill (wired iPhone 16 Pro Max HDMI workflow!) */}
      {liveAlignMode && (
        <div className="live-align-bar" onPointerDown={(e) => e.stopPropagation()}>
          <span style={{ fontFamily: 'var(--font-mono)', fontSize: 10, fontWeight: 700, color: 'var(--accent-gold)', paddingRight: 4 }}>
            DARK ALIGN
          </span>
          <button type="button" className="btn btn-xs" onClick={cycleLayer}>
            {selectedSurfObj ? selectedSurfObj.name : 'Select Layer'}
          </button>
          <button type="button" className="btn btn-xs" onClick={cycleCorner}>
            Pt #{selectedVertexIndex + 1}
          </button>
          <button
            type="button"
            className={`btn btn-xs ${showNudge ? 'btn-active' : ''}`}
            onClick={() => setShowNudge((v) => !v)}
          >
            <Crosshair size={11} /> Nudge
          </button>
          {onTransformAll && (
            <>
              <button type="button" className="btn btn-xs" onClick={() => onTransformAll(0, 0, 0.96)} title="Shrink whole room 4%">
                <ZoomOut size={11} /> All
              </button>
              <button type="button" className="btn btn-xs" onClick={() => onTransformAll(0, 0, 1.04)} title="Grow whole room 4%">
                <ZoomIn size={11} /> All
              </button>
            </>
          )}
          <button type="button" className="btn btn-xs btn-primary" onClick={onLockToPresent}>
            <Check size={11} /> Lock &amp; Present
          </button>
          <button type="button" className="btn btn-xs btn-ghost" onClick={onExitLiveAlign} title="Back to Studio">
            <X size={13} />
          </button>
        </div>
      )}

      {/* Freestyle Live Laser Paint Floating Toolbar */}
      {paintSourceId && (
        <div className="paint-bar" onPointerDown={(e) => e.stopPropagation()}>
          <span style={{ fontFamily: 'var(--font-mono)', fontSize: 10, fontWeight: 700, color: 'var(--accent-gold)' }}>
            LASER PAINT
          </span>
          {PAINT_COLORS.map((col) => (
            <button
              key={col}
              type="button"
              className={`paint-dot ${paintColor === col ? 'active' : ''}`}
              style={{ background: col }}
              onClick={() => setPaintColor(col)}
              title={`Brush color ${col}`}
            />
          ))}
          <button
            type="button"
            className="btn btn-xs"
            style={{ fontFamily: 'var(--font-mono)' }}
            onClick={() => setPaintWidth((w) => (w < 0.009 ? 0.014 : w < 0.02 ? 0.026 : 0.006))}
            title="Cycle brush thickness"
          >
            {paintWidth < 0.009 ? 'S' : paintWidth < 0.02 ? 'M' : 'L'}
          </button>
          <button type="button" className="btn btn-xs" onClick={() => onUndoDoodle(paintSourceId)} title="Undo stroke">
            <Undo2 size={12} />
          </button>
          <button type="button" className="btn btn-xs btn-danger-ghost" onClick={() => onClearDoodle(paintSourceId)} title="Clear paint">
            <Trash2 size={12} />
          </button>
          <button type="button" className="btn btn-xs btn-primary" onClick={onExitPaint}>
            <Check size={12} /> Done
          </button>
        </div>
      )}

      {/* Top Floating Telemetry HUD (hidden during Live Dark Align & Paint so canvas stays clean) */}
      {!liveAlignMode && !paintSourceId && (
      <div className="stage-hud-top">
        <div className="hud-pill">
          <span className="status-dot online" />
          <span>
            {project.settings.resolution.width}×{project.settings.resolution.height}
          </span>
          {project.settings.bt2020Boost && <span style={{ color: '#ffd25a' }}>BT.2020</span>}
          {project.settings.soloSurfaceId && <span style={{ color: '#ff6b2b' }}>SOLO</span>}
          {project.settings.showFps && <span style={{ color: '#22d3ee' }}>{fps} FPS</span>}
        </div>
        {project.settings.blackout && (
          <div className="hud-pill" style={{ borderColor: '#ef4444', color: '#fca5a5' }}>
            BLACKOUT ACTIVE (B)
          </div>
        )}
        {drawMode && (
          <div className="hud-pill" style={{ borderColor: '#ff6b2b', color: '#ffd25a', gap: 8 }}>
            <span>
              {drawMode.startsWith('freehand')
                ? `Drag finger/mouse to trace ${drawMode === 'freehand-mask' ? 'mask' : 'shape'} (${draftPoints.length})`
                : `Tap to add ${drawMode} points (${draftPoints.length})`}
            </span>
            {!drawMode.startsWith('freehand') && (
              <button
                type="button"
                className="btn btn-xs btn-primary"
                disabled={draftPoints.length < 3}
                onPointerDown={(e) => e.stopPropagation()}
                onClick={() => {
                  if (draftPoints.length >= 3) {
                    onFinishDraw(drawMode === 'mask' ? 'mask' : 'polygon', draftPoints);
                    setDraftPoints([]);
                  }
                }}
              >
                <Check size={12} /> Finish
              </button>
            )}
            <button
              type="button"
              className="btn btn-xs"
              onPointerDown={(e) => e.stopPropagation()}
              onClick={() => {
                setDraftPoints([]);
                onCancelDraw();
              }}
            >
              <X size={12} />
            </button>
          </div>
        )}
      </div>
      )}

      {/* Main Aspect-Locked WebGL2 Projection Frame */}
      <div
        ref={frameRef}
        className="stage-frame"
        style={{
          width: stageSize.w,
          height: stageSize.h,
          transform: `translate3d(${pan.x}px, ${pan.y}px, 0) scale(${zoom})`,
          cursor: interactiveYouTube ? 'pointer' : drawMode ? 'crosshair' : 'default',
        }}
      >
        <canvas ref={canvasRef} className="stage-webgl" width={bufferW} height={bufferH} />
        <YouTubeWarpLayer
          project={project}
          stageWidth={stageSize.w}
          stageHeight={stageSize.h}
          interactive={interactiveYouTube}
          playSignal={ytPlaySignal}
        />

        {/* Optional iPhone Camera Photo Tracing Backdrop (editor-only, never sent to projector!) */}
        {project.settings.traceImageUrl && (
          <img
            src={project.settings.traceImageUrl}
            alt="Wall tracing backdrop"
            className="stage-trace-img"
            style={{ opacity: project.settings.traceOpacity }}
          />
        )}

        {/* Vector Editor Overlay */}
        <svg className="stage-overlay-svg" viewBox={`0 0 ${svgW} 100`} preserveAspectRatio="xMidYMid meet">
          {/* Optional Alignment Grid Overlay */}
          {project.settings.showGridOverlay && (
            <g opacity="0.28">
              {Array.from({ length: 19 }).map((_, i) => {
                const posX = ((i + 1) / 20) * svgW;
                const posY = (i + 1) * 5;
                return (
                  <g key={i}>
                    <line x1={posX} y1={0} x2={posX} y2={100} stroke="#ffffff" strokeWidth={posY === 50 ? 0.3 : 0.12} />
                    <line x1={0} y1={posY} x2={svgW} y2={posY} stroke="#ffffff" strokeWidth={posY === 50 ? 0.3 : 0.12} />
                  </g>
                );
              })}
            </g>
          )}

          {/* Active Smart Snap Guides */}
          {guides.map((g, i) =>
            g.orientation === 'v' ? (
              <line
                key={i}
                x1={g.position * svgW}
                y1={0}
                x2={g.position * svgW}
                y2={100}
                stroke="#22d3ee"
                strokeWidth={0.35}
                strokeDasharray="1.6 1.0"
              />
            ) : (
              <line
                key={i}
                x1={0}
                y1={g.position * 100}
                x2={svgW}
                y2={g.position * 100}
                stroke="#22d3ee"
                strokeWidth={0.35}
                strokeDasharray="1.6 1.0"
              />
            ),
          )}

          {/* All Surface Wireframes & Handles */}
          {!interactiveYouTube && [...project.surfaces].sort((a, b) => a.zIndex - b.zIndex).map(renderSurfaceOverlay)}

          {/* Draft Freestyle Polygon or Live Laser Paint Stroke */}
          {paintSourceId && draftPoints.length > 0 && (
            <polyline
              points={draftPoints.map((p) => `${p.x * svgW},${p.y * 100}`).join(' ')}
              fill="none"
              stroke={paintColor}
              strokeWidth={paintWidth * 100}
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          )}
          {drawMode && draftPoints.length > 0 && (
            <g>
              <polyline
                points={draftPoints.map((p) => `${p.x * svgW},${p.y * 100}`).join(' ')}
                fill="rgba(255,107,43,0.14)"
                stroke="#ff6b2b"
                strokeWidth={0.4}
              />
              {draftPoints.map((p, i) => (
                <circle key={i} cx={p.x * svgW} cy={p.y * 100} r={1.8} fill="#ffd25a" stroke="#0d0e10" strokeWidth={0.45} />
              ))}
            </g>
          )}
        </svg>
      </div>

      {/* Precision Floating Nudge Pad (especially handy when adjusting across the room on iPhone 16 Pro Max!) */}
      {showNudge && selectedSurfaceId && (
        <div className="nudge-pad" onPointerDown={(e) => e.stopPropagation()}>
          <button
            type="button"
            title="Toggle Whole Surface vs Corner"
            style={{ background: nudgeWhole ? 'var(--accent-soft)' : undefined, color: nudgeWhole ? 'var(--accent)' : undefined }}
            onClick={() => setNudgeWhole((w) => !w)}
          >
            {nudgeWhole ? <Move size={14} /> : <Crosshair size={14} />}
          </button>
          <button type="button" onClick={() => onNudge(0, -nudgeStep, nudgeWhole)}>
            <ArrowUp size={15} />
          </button>
          <button
            type="button"
            title="Cycle precision step"
            style={{ fontSize: 9, fontFamily: 'var(--font-mono)', fontWeight: 700 }}
            onClick={() => setNudgeStep((s) => (s < 0.001 ? 0.0025 : s < 0.005 ? 0.01 : 0.0005))}
          >
            {nudgeStep === 0.0005 ? 'FINE' : nudgeStep === 0.0025 ? 'MID' : 'FAST'}
          </button>
          <button type="button" onClick={() => onNudge(-nudgeStep, 0, nudgeWhole)}>
            <ArrowLeft size={15} />
          </button>
          <button type="button" onClick={() => setShowNudge(false)}>
            <X size={13} />
          </button>
          <button type="button" onClick={() => onNudge(nudgeStep, 0, nudgeWhole)}>
            <ArrowRight size={15} />
          </button>
          <span />
          <button type="button" onClick={() => onNudge(0, nudgeStep, nudgeWhole)}>
            <ArrowDown size={15} />
          </button>
          <span />
        </div>
      )}

      {/* Bottom Stage Controls Pill */}
      <div className="stage-hud-bar" onPointerDown={(e) => e.stopPropagation()}>
        {hasVisibleYouTube && (
          <>
            <button
              type="button"
              className="btn btn-xs"
              style={{ borderColor: 'rgba(255,77,77,0.45)', color: '#ff7070' }}
              onClick={() => setYtPlaySignal((n) => n + 1)}
              title="Trigger YouTube play"
            >
              <Play size={11} /> YT Play
            </button>
            <button
              type="button"
              className={`btn btn-xs ${interactiveYouTube ? 'btn-active' : 'btn-ghost'}`}
              onClick={() => setInteractiveYouTube((v) => !v)}
              title="Tap directly inside YouTube player (Play, Unmute, Quality) — tap again to drag corners"
            >
              <Youtube size={12} style={{ color: '#ff4d4d' }} />
              {interactiveYouTube ? 'Done' : 'Control YT'}
            </button>
          </>
        )}
        <button
          type="button"
          className={`btn btn-xs ${project.settings.snapEnabled ? 'btn-active-cyan' : 'btn-ghost'}`}
          onClick={onToggleSnap}
          title="Snap corners to vertices & guides"
        >
          <Magnet size={12} /> Snap
        </button>
        <button
          type="button"
          className={`btn btn-xs ${showNudge ? 'btn-active' : 'btn-ghost'}`}
          onClick={() => setShowNudge((v) => !v)}
          title="Precision Corner Nudge D-Pad"
        >
          <Crosshair size={12} /> Nudge
        </button>
        <button type="button" className="btn btn-xs btn-ghost" onClick={() => setZoom((z) => Math.max(0.5, z - 0.2))}>
          <ZoomOut size={12} />
        </button>
        <span style={{ fontFamily: 'var(--font-mono)', fontSize: 10, color: 'var(--text-secondary)', minWidth: 34, textAlign: 'center' }}>
          {Math.round(zoom * 100)}%
        </span>
        <button type="button" className="btn btn-xs btn-ghost" onClick={() => setZoom((z) => Math.min(3.5, z + 0.2))}>
          <ZoomIn size={12} />
        </button>
        <button
          type="button"
          className="btn btn-xs btn-ghost"
          onClick={() => {
            setZoom(1);
            setPan({ x: 0, y: 0 });
          }}
          title="Reset zoom"
        >
          {zoom !== 1 || pan.x !== 0 || pan.y !== 0 ? <RotateCcw size={12} /> : <Maximize2 size={12} />}
        </button>
      </div>

      {/* Touch Magnifying Loupe rendered above finger when dragging on iPhone 16 Pro Max */}
      {loupe && (
        <div
          className="touch-loupe"
          style={{
            left: Math.max(12, Math.min(window.innerWidth - 124, loupe.x - 56)),
            top: Math.max(12, loupe.y - 134),
          }}
        >
          <canvas ref={loupeCanvasRef} width={112} height={112} />
        </div>
      )}
    </div>
  );
};
