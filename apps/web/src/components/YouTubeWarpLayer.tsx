import React from 'react';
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
}

const IFRAME_W = 640;
const IFRAME_H = 360;

function mapBlendMode(mode: Surface['blendMode']): React.CSSProperties['mixBlendMode'] {
  switch (mode) {
    case 'additive':
      return 'lighten';
    case 'screen':
      return 'screen';
    case 'multiply':
      return 'multiply';
    default:
      return 'normal';
  }
}

export const YouTubeWarpLayer: React.FC<YouTubeWarpLayerProps> = ({
  project,
  stageWidth,
  stageHeight,
}) => {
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

  return (
    <div
      style={{
        position: 'absolute',
        inset: 0,
        overflow: 'hidden',
        pointerEvents: 'none',
        zIndex: 2,
      }}
    >
      {ytSurfaces.map((s) => {
        const src = sourceMap.get(s.sourceId!)!;
        const videoId = extractYouTubeVideoId(src.youtubeVideoId)!;
        const muted = src.muted !== false ? 1 : 0;
        const embedUrl = `https://www.youtube-nocookie.com/embed/${videoId}?autoplay=1&mute=${muted}&loop=1&playlist=${videoId}&controls=0&modestbranding=1&playsinline=1&rel=0`;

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
            .map((p) => `${(((p.x - b.minX) / b.width) * 100).toFixed(2)}% ${(((p.y - b.minY) / b.height) * 100).toFixed(2)}%`)
            .join(', ');
          clipPath = `polygon(${polyPct})`;
        }

        const matrix = computeCssMatrix3d(IFRAME_W, IFRAME_H, quad, stageWidth, stageHeight);
        if (!matrix) return null;

        const fx = s.fx;
        const filterStr = `brightness(${(fx.brightness * project.settings.masterBrightness).toFixed(2)}) contrast(${fx.contrast.toFixed(2)}) saturate(${fx.saturation.toFixed(2)}) hue-rotate(${Math.round(fx.hue)}deg)`;
        const borderCss = fx.border?.enabled
          ? `0 0 ${Math.round(fx.border.width * 240)}px ${fx.border.color}, inset 0 0 0 ${Math.max(2, Math.round(fx.border.width * 220))}px ${fx.border.color}`
          : undefined;

        return (
          <div
            key={s.id}
            style={{
              position: 'absolute',
              left: 0,
              top: 0,
              width: IFRAME_W,
              height: IFRAME_H,
              transformOrigin: '0 0',
              transform: matrix,
              opacity: fx.opacity,
              mixBlendMode: mapBlendMode(s.blendMode),
              filter: filterStr,
              borderRadius: s.type === 'circle' ? '50%' : undefined,
              clipPath,
              overflow: 'hidden',
              boxShadow: borderCss,
              pointerEvents: 'none',
            }}
          >
            <iframe
              src={embedUrl}
              title={src.name}
              allow="autoplay; encrypted-media; picture-in-picture"
              referrerPolicy="strict-origin-when-cross-origin"
              style={{
                width: '100%',
                height: '100%',
                border: 0,
                display: 'block',
                pointerEvents: 'none',
                transform: `${fx.flipX ? 'scaleX(-1) ' : ''}${fx.flipY ? 'scaleY(-1)' : ''}`.trim() || undefined,
              }}
            />
          </div>
        );
      })}
    </div>
  );
};
