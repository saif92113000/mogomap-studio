import React, { useEffect, useRef } from 'react';
import {
  computeCssMatrix3d,
  extractYouTubeVideoId,
  getBounds,
  type Project,
  type Surface,
} from '@mogomap/engine';

interface YouTubeWarpLayerProps {
  project: Project;
  stageWidth: number;
  stageHeight: number;
  /** When true, pointer events pass directly into the YouTube iframe so iOS users can tap Play/Unmute/Quality */
  interactive?: boolean;
  /** Increment to send a postMessage playVideo command to all active YouTube iframes */
  playSignal?: number;
}

const IFRAME_W = 640;
const IFRAME_H = 360;

function mapBlendMode(mode: Surface['blendMode']): React.CSSProperties['mixBlendMode'] | undefined {
  switch (mode) {
    case 'additive':
      return 'lighten';
    case 'screen':
      return 'screen';
    case 'multiply':
      return 'multiply';
    default:
      return undefined;
  }
}

function sendYouTubeCommand(iframe: HTMLIFrameElement | null, func: string, args: unknown[] = []) {
  try {
    iframe?.contentWindow?.postMessage(
      JSON.stringify({ event: 'command', func, args }),
      'https://www.youtube.com',
    );
  } catch {
    /* cross-origin frame not ready yet */
  }
}

export const YouTubeWarpLayer: React.FC<YouTubeWarpLayerProps> = React.memo(
  ({ project, stageWidth, stageHeight, interactive = false, playSignal = 0 }) => {
    const iframeRefs = useRef<Map<string, HTMLIFrameElement>>(new Map());

    // Trigger postMessage playVideo whenever user taps the stage Play button
    useEffect(() => {
      if (playSignal <= 0) return;
      iframeRefs.current.forEach((iframe) => {
        sendYouTubeCommand(iframe, 'playVideo');
      });
    }, [playSignal]);

    if (
      project.settings.blackout ||
      project.settings.masterFlash ||
      project.settings.outputTestPattern ||
      stageWidth <= 0 ||
      stageHeight <= 0
    ) {
      return null;
    }

    const soloId = project.settings.soloSurfaceId;
    const hasSolo = Boolean(soloId && project.surfaces.some((s) => s.id === soloId));
    const sourceMap = new Map(project.sources.map((s) => [s.id, s]));

    const ytSurfaces = [...project.surfaces]
      .sort((a, b) => a.zIndex - b.zIndex)
      .filter((s) => {
        if (!s.visible || s.type === 'mask' || !s.sourceId) return false;
        if (hasSolo && s.id !== soloId) return false;
        const src = sourceMap.get(s.sourceId);
        return Boolean(src && src.type === 'youtube' && extractYouTubeVideoId(src.youtubeVideoId));
      });

    if (ytSurfaces.length === 0) return null;

    const pageOrigin =
      typeof window !== 'undefined' &&
      (window.location.protocol === 'https:' || window.location.protocol === 'http:')
        ? window.location.origin
        : '';

    return (
      <div
        className="yt-warp-layer"
        style={{
          position: 'absolute',
          inset: 0,
          overflow: 'hidden',
          pointerEvents: interactive ? 'auto' : 'none',
          zIndex: interactive ? 6 : 2,
        }}
      >
        {ytSurfaces.map((s) => {
          const src = sourceMap.get(s.sourceId!)!;
          const videoId = extractYouTubeVideoId(src.youtubeVideoId)!;
          const muted = src.muted !== false ? 1 : 0;
          const params = new URLSearchParams({
            autoplay: '1',
            mute: String(muted),
            loop: '1',
            playlist: videoId,
            playsinline: '1',
            enablejsapi: '1',
            rel: '0',
            modestbranding: '1',
            iv_load_policy: '3',
            controls: '1',
          });
          if (pageOrigin) {
            params.set('origin', pageOrigin);
          }
          const embedUrl = `https://www.youtube.com/embed/${videoId}?${params.toString()}`;

          let quad = s.points;
          let clipPath: string | undefined;

          if (s.type === 'mesh') {
            const cols = s.meshCols;
            const rows = s.meshRows;
            if (s.points.length >= (cols + 1) * (rows + 1)) {
              quad = [
                s.points[0],
                s.points[cols],
                s.points[rows * (cols + 1) + cols],
                s.points[rows * (cols + 1)],
              ];
            }
          } else if (s.type === 'triangle' || s.type === 'polygon') {
            const b = getBounds(s.points);
            quad = [
              { x: b.minX, y: b.minY },
              { x: b.maxX, y: b.minY },
              { x: b.maxX, y: b.maxY },
              { x: b.minX, y: b.maxY },
            ];
            const polyPct = s.points
              .map(
                (p) =>
                  `${(((p.x - b.minX) / b.width) * 100).toFixed(2)}% ${(((p.y - b.minY) / b.height) * 100).toFixed(2)}%`,
              )
              .join(', ');
            clipPath = `polygon(${polyPct})`;
          }

          const matrix = computeCssMatrix3d(IFRAME_W, IFRAME_H, quad, stageWidth, stageHeight);
          if (!matrix) return null;

          const fx = s.fx;
          const effBright = fx.brightness * project.settings.masterBrightness;
          // Only apply CSS filter when values actually differ from default (prevents iOS Safari WebKit blank-iframe bug!)
          const needsFilter =
            Math.abs(effBright - 1) > 0.02 ||
            Math.abs(fx.contrast - 1) > 0.02 ||
            Math.abs(fx.saturation - 1) > 0.02 ||
            Math.abs(fx.hue) > 1;
          const filterStr = needsFilter
            ? `brightness(${effBright.toFixed(2)}) contrast(${fx.contrast.toFixed(2)}) saturate(${fx.saturation.toFixed(2)}) hue-rotate(${Math.round(fx.hue)}deg)`
            : undefined;
          const borderCss = fx.border?.enabled
            ? `0 0 ${Math.round(fx.border.width * 240)}px ${fx.border.color}, inset 0 0 0 ${Math.max(2, Math.round(fx.border.width * 220))}px ${fx.border.color}`
            : undefined;

          return (
            <div
              key={`${s.id}_${videoId}_${muted}`}
              style={{
                position: 'absolute',
                left: 0,
                top: 0,
                width: IFRAME_W,
                height: IFRAME_H,
                backgroundColor: '#000',
                transformOrigin: '0 0',
                transform: matrix,
                WebkitTransform: matrix,
                backfaceVisibility: 'hidden',
                WebkitBackfaceVisibility: 'hidden',
                willChange: 'transform',
                opacity: fx.opacity,
                mixBlendMode: mapBlendMode(s.blendMode),
                filter: filterStr,
                borderRadius: s.type === 'circle' ? '50%' : undefined,
                clipPath,
                overflow: 'hidden',
                boxShadow: borderCss,
                pointerEvents: interactive ? 'auto' : 'none',
              }}
            >
              <iframe
                ref={(el) => {
                  if (el) iframeRefs.current.set(s.id, el);
                  else iframeRefs.current.delete(s.id);
                }}
                src={embedUrl}
                title={src.name}
                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                allowFullScreen
                referrerPolicy="strict-origin-when-cross-origin"
                onLoad={(e) => {
                  const frame = e.currentTarget;
                  // Kick autoplay reliably via YouTube IFrame JS API
                  window.setTimeout(() => {
                    if (muted) sendYouTubeCommand(frame, 'mute');
                    sendYouTubeCommand(frame, 'playVideo');
                  }, 350);
                }}
                style={{
                  width: '100%',
                  height: '100%',
                  border: 0,
                  display: 'block',
                  backgroundColor: '#000',
                  pointerEvents: interactive ? 'auto' : 'none',
                  transform:
                    `${fx.flipX ? 'scaleX(-1) ' : ''}${fx.flipY ? 'scaleY(-1)' : ''}`.trim() ||
                    undefined,
                }}
              />
            </div>
          );
        })}
      </div>
    );
  },
);
YouTubeWarpLayer.displayName = 'YouTubeWarpLayer';
