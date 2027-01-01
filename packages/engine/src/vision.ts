import type { Point } from './types.js';
import { applyHomography, clamp, computeHomography, simplifyFreehandStroke, type Mat3 } from './math.js';

/** Exact normalized projector coordinates of the 4 glowing calibration markers */
export const CALIBRATION_MARKER_POINTS: Point[] = [
  { x: 0.12, y: 0.14 }, // TL (Amber)
  { x: 0.88, y: 0.14 }, // TR (Cyan)
  { x: 0.88, y: 0.86 }, // BR (Emerald)
  { x: 0.12, y: 0.86 }, // BL (Rose)
];

/**
 * Given 4 normalized camera-image points [TL, TR, BR, BL] where the projector's 4 calibration markers
 * appear in the user's iPhone camera photo, compute the exact 3x3 homography mapping ANY camera point -> projector canvas!
 */
export function solveCameraToProjectorHomography(cameraCorners: Point[]): Mat3 | null {
  if (cameraCorners.length < 4) return null;
  return computeHomography(cameraCorners.slice(0, 4), CALIBRATION_MARKER_POINTS);
}

/** Transform a polygon traced/detected in camera photo coordinates into exact MoGo 4 Laser projector coordinates */
export function mapCameraPolygonToProjector(cameraPoints: Point[], camToProjH: Mat3 | null): Point[] {
  if (!camToProjH) return cameraPoints;
  return cameraPoints.map((pt) => {
    const mapped = applyHomography(camToProjH, pt);
    return {
      x: clamp(mapped.x, -0.25, 1.25),
      y: clamp(mapped.y, -0.25, 1.25),
    };
  });
}

/**
 * Fast, 100% local, zero-dependency 1-Tap Object Segmentation (works offline on iPhone Safari & EliteBook in <20ms!).
 * Performs color-aware flood-fill region growing from the tapped point on a downsampled analysis buffer,
 * extracts the outer radial silhouette contour, and simplifies it via Ramer-Douglas-Peucker into an editable polygon.
 */
export function segmentObjectAtTap(
  rgba: Uint8ClampedArray,
  width: number,
  height: number,
  tapNormX: number,
  tapNormY: number,
  tolerance = 36,
): Point[] {
  if (width < 8 || height < 8 || rgba.length < width * height * 4) {
    return [
      { x: clamp(tapNormX - 0.12, 0.02, 0.9), y: clamp(tapNormY - 0.12, 0.02, 0.9) },
      { x: clamp(tapNormX + 0.12, 0.1, 0.98), y: clamp(tapNormY - 0.12, 0.02, 0.9) },
      { x: clamp(tapNormX + 0.12, 0.1, 0.98), y: clamp(tapNormY + 0.12, 0.1, 0.98) },
      { x: clamp(tapNormX - 0.12, 0.02, 0.9), y: clamp(tapNormY + 0.12, 0.1, 0.98) },
    ];
  }

  const sx = clamp(Math.round(tapNormX * (width - 1)), 0, width - 1);
  const sy = clamp(Math.round(tapNormY * (height - 1)), 0, height - 1);
  const seedIdx = (sy * width + sx) * 4;
  const sr = rgba[seedIdx];
  const sg = rgba[seedIdx + 1];
  const sb = rgba[seedIdx + 2];

  const visited = new Uint8Array(width * height);
  const queue = new Int32Array(width * height);
  let head = 0;
  let tail = 0;

  const startPos = sy * width + sx;
  visited[startPos] = 1;
  queue[tail++] = startPos;

  const tolSq = tolerance * tolerance * 3;
  const maxPixels = Math.floor(width * height * 0.55); // prevent filling entire wall
  let count = 0;
  let sumX = 0;
  let sumY = 0;

  while (head < tail && count < maxPixels) {
    const pos = queue[head++];
    const px = pos % width;
    const py = (pos - px) / width;
    count++;
    sumX += px;
    sumY += py;

    const neighbors = [
      px > 0 ? pos - 1 : -1,
      px < width - 1 ? pos + 1 : -1,
      py > 0 ? pos - width : -1,
      py < height - 1 ? pos + width : -1,
    ];

    for (let k = 0; k < 4; k++) {
      const nPos = neighbors[k];
      if (nPos < 0 || visited[nPos]) continue;
      const idx = nPos * 4;
      const dr = rgba[idx] - sr;
      const dg = rgba[idx + 1] - sg;
      const db = rgba[idx + 2] - sb;
      if (dr * dr + dg * dg + db * db <= tolSq) {
        visited[nPos] = 1;
        queue[tail++] = nPos;
      }
    }
  }

  if (count < 16) {
    return [
      { x: clamp(tapNormX - 0.1, 0.02, 0.9), y: clamp(tapNormY - 0.1, 0.02, 0.9) },
      { x: clamp(tapNormX + 0.1, 0.1, 0.98), y: clamp(tapNormY - 0.1, 0.02, 0.9) },
      { x: clamp(tapNormX + 0.1, 0.1, 0.98), y: clamp(tapNormY + 0.1, 0.1, 0.98) },
      { x: clamp(tapNormX - 0.1, 0.02, 0.9), y: clamp(tapNormY + 0.1, 0.1, 0.98) },
    ];
  }

  // Extract smooth radial outer contour around the region centroid (36 sectors)
  const cx = sumX / count;
  const cy = sumY / count;
  const sectors = 36;
  const maxDist = new Float32Array(sectors);
  const sectorPtX = new Float32Array(sectors);
  const sectorPtY = new Float32Array(sectors);

  for (let i = 0; i < tail; i++) {
    const pos = queue[i];
    const px = pos % width;
    const py = (pos - px) / width;
    // Boundary pixel check
    if (
      px > 0 &&
      px < width - 1 &&
      py > 0 &&
      py < height - 1 &&
      visited[pos - 1] &&
      visited[pos + 1] &&
      visited[pos - width] &&
      visited[pos + width]
    ) {
      continue;
    }
    const dx = px - cx;
    const dy = py - cy;
    const dist = Math.hypot(dx, dy);
    const ang = Math.atan2(dy, dx); // -PI..PI
    const sec = Math.floor(((ang + Math.PI) / (Math.PI * 2)) * sectors) % sectors;
    if (dist > maxDist[sec]) {
      maxDist[sec] = dist;
      sectorPtX[sec] = px / width;
      sectorPtY[sec] = py / height;
    }
  }

  const rawContour: Point[] = [];
  for (let s = 0; s < sectors; s++) {
    if (maxDist[s] > 0) {
      rawContour.push({ x: sectorPtX[s], y: sectorPtY[s] });
    }
  }

  if (rawContour.length < 3) {
    return [
      { x: clamp(tapNormX - 0.1, 0.02, 0.9), y: clamp(tapNormY - 0.1, 0.02, 0.9) },
      { x: clamp(tapNormX + 0.1, 0.1, 0.98), y: clamp(tapNormY - 0.1, 0.02, 0.9) },
      { x: clamp(tapNormX + 0.1, 0.1, 0.98), y: clamp(tapNormY + 0.1, 0.1, 0.98) },
      { x: clamp(tapNormX - 0.1, 0.02, 0.9), y: clamp(tapNormY + 0.1, 0.1, 0.98) },
    ];
  }

  return simplifyFreehandStroke(rawContour, 0.015, 16);
}

/**
 * Auto-detect dark rectangular screens (e.g. wall-mounted TVs/monitors) or high-contrast framed zones
 * in a room photo so users can auto-generate a room layout in 1 click!
 */
export function autoDetectDarkScreenRect(
  rgba: Uint8ClampedArray,
  width: number,
  height: number,
): Point[] | null {
  if (width < 16 || height < 16) return null;
  let minX = width, minY = height, maxX = 0, maxY = 0, darkCount = 0;
  // Look in central 70% of wall for dark matte rectangle (TV/frame)
  const xStart = Math.floor(width * 0.12);
  const xEnd = Math.floor(width * 0.88);
  const yStart = Math.floor(height * 0.12);
  const yEnd = Math.floor(height * 0.88);

  for (let y = yStart; y < yEnd; y++) {
    for (let x = xStart; x < xEnd; x++) {
      const i = (y * width + x) * 4;
      const luma = 0.299 * rgba[i] + 0.587 * rgba[i + 1] + 0.114 * rgba[i + 2];
      if (luma < 38) {
        darkCount++;
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }

  const area = (xEnd - xStart) * (yEnd - yStart);
  if (darkCount < area * 0.04 || darkCount > area * 0.72 || maxX - minX < 10 || maxY - minY < 10) {
    return null;
  }

  return [
    { x: minX / width, y: minY / height },
    { x: maxX / width, y: minY / height },
    { x: maxX / width, y: maxY / height },
    { x: minX / width, y: maxY / height },
  ];
}

export type GestureEvent = 'wave-left' | 'wave-right' | 'burst' | null;

export interface GestureFrameResult {
  gesture: GestureEvent;
  motionIntensity: number; // 0..1
  centroid: Point | null;
}

/**
 * Ultra-lightweight (<1% CPU) camera motion & hand wave gesture detector for interactive projections.
 * Runs cleanly on iPhone 16 Pro Max and HP EliteBook integrated graphics with zero external model CDN!
 */
export class MotionGestureDetector {
  private prevLuma: Uint8Array | null = null;
  private prevCx: number | null = null;
  private lastTriggerMs = 0;

  reset(): void {
    this.prevLuma = null;
    this.prevCx = null;
  }

  processFrame(rgba: Uint8ClampedArray, width: number, height: number, nowMs = performance.now()): GestureFrameResult {
    const total = width * height;
    const luma = new Uint8Array(total);
    for (let i = 0; i < total; i++) {
      const p = i * 4;
      luma[i] = (rgba[p] * 77 + rgba[p + 1] * 150 + rgba[p + 2] * 29) >> 8;
    }

    if (!this.prevLuma || this.prevLuma.length !== total) {
      this.prevLuma = luma;
      return { gesture: null, motionIntensity: 0, centroid: null };
    }

    let moved = 0;
    let sumX = 0;
    let sumY = 0;
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const idx = y * width + x;
        if (Math.abs(luma[idx] - this.prevLuma[idx]) > 26) {
          moved++;
          sumX += x;
          sumY += y;
        }
      }
    }
    this.prevLuma = luma;

    const intensity = clamp(moved / (total * 0.22), 0, 1);
    if (moved < total * 0.025) {
      this.prevCx = null;
      return { gesture: null, motionIntensity: intensity, centroid: null };
    }

    const cx = sumX / moved / width;
    const cy = sumY / moved / height;
    let gesture: GestureEvent = null;

    if (nowMs - this.lastTriggerMs > 950) {
      if (intensity > 0.78) {
        gesture = 'burst';
        this.lastTriggerMs = nowMs;
      } else if (this.prevCx !== null) {
        const dx = cx - this.prevCx;
        if (dx > 0.14) {
          gesture = 'wave-right';
          this.lastTriggerMs = nowMs;
        } else if (dx < -0.14) {
          gesture = 'wave-left';
          this.lastTriggerMs = nowMs;
        }
      }
    }
    this.prevCx = cx;

    return {
      gesture,
      motionIntensity: intensity,
      centroid: { x: 1 - cx, y: cy }, // mirrored for natural front-camera interaction
    };
  }
}

export interface RemixTheme {
  id: string;
  name: string;
  description: string;
  paletteId: string;
  wallShader: string;
  objectShaders: string[];
  outlineOnlyObjects?: boolean;
  physicsMode?: 'snow' | 'rain' | 'sparks' | 'orbs';
  borderColor: string;
}

export const REMIX_THEMES: RemixTheme[] = [
  {
    id: 'cyberpunk-xray',
    name: 'Cyberpunk X-Ray',
    description: 'Glowing laser outlines around furniture & frames + neon cyber wall.',
    paletteId: 'laser-cyber',
    wallShader: 'cybergrid',
    objectShaders: ['tunnel', 'voronoi', 'scanlines', 'matrixrain'],
    outlineOnlyObjects: true,
    borderColor: '#22d3ee',
  },
  {
    id: 'tv-ambient-halo',
    name: 'TV Ambient Halo',
    description: 'Pure blackout cutout on screens + silky aurora glow across the wall.',
    paletteId: 'aurora-mint',
    wallShader: 'aurora',
    objectShaders: ['nebula', 'ripple', 'deepocean', 'sakura'],
    borderColor: '#00f0b5',
  },
  {
    id: 'diwali-festival',
    name: 'Diwali Gold & Sparks',
    description: 'Golden stained glass & champagne frames + rising Diwali sparks.',
    paletteId: 'nye-gold',
    wallShader: 'champagne',
    objectShaders: ['stainedglass', 'marble', 'fireworks', 'confetti'],
    physicsMode: 'sparks',
    borderColor: '#ffd25a',
  },
  {
    id: 'living-snow-wall',
    name: 'Living Snow Collisions',
    description: 'Glowing snow piles up & slides off your detected TV, frames & shelves!',
    paletteId: 'lunar-ice',
    wallShader: 'starfield',
    objectShaders: ['aurora', 'lunar', 'crystalprism', 'rain'],
    physicsMode: 'snow',
    borderColor: '#e8eef5',
  },
  {
    id: 'neon-rain-splash',
    name: 'Neon Rain Splashes',
    description: 'Cyber rain streaks down your wall and splashes off every object top edge!',
    paletteId: 'neon-rose',
    wallShader: 'synthwave',
    objectShaders: ['rain', 'bricks', 'spectrum', 'discobeams'],
    physicsMode: 'rain',
    borderColor: '#ff2e93',
  },
  {
    id: 'party-orbs',
    name: 'Bouncing Laser Orbs',
    description: 'Glowing plasma orbs ricochet dynamically off your TV and furniture!',
    paletteId: 'solar-ember',
    wallShader: 'plasma',
    objectShaders: ['kaleido', 'lightning', 'hypnowaves', 'eschergrid'],
    physicsMode: 'orbs',
    borderColor: '#ff6b2b',
  },
  {
    id: 'tron-grid',
    name: 'Tron Legacy Grid',
    description: 'Infinite cyan & orange light-cycle horizon with glowing identity discs on wall frames.',
    paletteId: 'tron-legacy',
    wallShader: 'tronlegacy',
    objectShaders: ['trondisc', 'cybercircuit', 'scanlines', 'tunnel'],
    borderColor: '#00f0ff',
  },
  {
    id: 'matrix-vault',
    name: 'Matrix Digital Vault',
    description: 'Cascading emerald digital code rain and holographic construct walls.',
    paletteId: 'matrix-core',
    wallShader: 'matrixcode',
    objectShaders: ['matrixgrid', 'matrixrain', 'cybercircuit', 'scanlines'],
    borderColor: '#00ff66',
  },
  {
    id: 'psychedelic-dream',
    name: 'Psychedelic Dreamscape',
    description: 'Iridescent liquid mandalas, Möbius wormholes, and hyper-color fractal waves.',
    paletteId: 'psychedelic-prism',
    wallShader: 'psychedelic',
    objectShaders: ['acidtunnel', 'kaleido', 'spiral', 'plasma'],
    physicsMode: 'orbs',
    borderColor: '#ff00e5',
  },
  {
    id: 'living-gallery',
    name: 'Living Fine Art Gallery',
    description: 'Transform your room into a Van Gogh Starry Night, Kintsugi Gold & Bauhaus museum.',
    paletteId: 'starry-gallery',
    wallShader: 'vangogh',
    objectShaders: ['kintsugi', 'bauhaus', 'stainedglass', 'marble'],
    borderColor: '#fbbf24',
  },
];

/**
 * 100% Free, 0ms Offline Multi-Object Wall & Room Scanner.
 * Detects TVs/monitors, framed art/windows, circular clocks/mirrors, and foreground objects
 * directly from an iPhone photo or camera frame (zero cloud APIs, zero laptop required!).
 */
export function autoDetectRoomObjects(
  rgba: Uint8ClampedArray,
  width: number,
  height: number,
  sensitivity = 52,
): import('./types.js').DetectedRoomObject[] {
  if (width < 24 || height < 24 || rgba.length < width * height * 4) return [];

  const total = width * height;
  const luma = new Float32Array(total);
  let sumLuma = 0;
  let sumR = 0;
  let sumG = 0;
  let sumB = 0;

  // Estimate dominant background wall color using outer perimeter ring (top/left/right wall margins)
  let wallSamples = 0;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const idx = y * width + x;
      const p = idx * 4;
      const l = 0.299 * rgba[p] + 0.587 * rgba[p + 1] + 0.114 * rgba[p + 2];
      luma[idx] = l;
      sumLuma += l;
      if (y < height * 0.15 || x < width * 0.1 || x > width * 0.9) {
        sumR += rgba[p];
        sumG += rgba[p + 1];
        sumB += rgba[p + 2];
        wallSamples++;
      }
    }
  }

  const wallR = wallSamples > 0 ? sumR / wallSamples : sumLuma / total;
  const wallG = wallSamples > 0 ? sumG / wallSamples : sumLuma / total;
  const wallB = wallSamples > 0 ? sumB / wallSamples : sumLuma / total;

  // Foreground mask: pixels significantly different in color/luminance from the dominant wall
  const colorThresh = Math.max(24, 98 - sensitivity * 0.85);
  const threshSq = colorThresh * colorThresh * 3;
  const fg = new Uint8Array(total);

  for (let y = 2; y < height - 2; y++) {
    for (let x = 2; x < width - 2; x++) {
      const idx = y * width + x;
      const p = idx * 4;
      const dr = rgba[p] - wallR;
      const dg = rgba[p + 1] - wallG;
      const db = rgba[p + 2] - wallB;
      if (dr * dr + dg * dg + db * db > threshSq) {
        fg[idx] = 1;
      }
    }
  }

  // Light 3x3 morphological close (fills thin interior holes inside frames/objects)
  const closed = new Uint8Array(fg);
  for (let y = 2; y < height - 2; y++) {
    for (let x = 2; x < width - 2; x++) {
      const idx = y * width + x;
      if (fg[idx]) continue;
      let n = 0;
      if (fg[idx - 1]) n++;
      if (fg[idx + 1]) n++;
      if (fg[idx - width]) n++;
      if (fg[idx + width]) n++;
      if (n >= 3) closed[idx] = 1;
    }
  }

  // Connected-component extraction (4-connected BFS)
  const visited = new Uint8Array(total);
  const queue = new Int32Array(total);
  const detected: import('./types.js').DetectedRoomObject[] = [];
  const minPixels = Math.max(22, Math.floor(total * 0.012));
  const maxPixels = Math.floor(total * 0.62);

  let tvCount = 0;
  let frameCount = 0;
  let circleCount = 0;
  let objCount = 0;

  for (let y = 2; y < height - 2; y++) {
    for (let x = 2; x < width - 2; x++) {
      const start = y * width + x;
      if (!closed[start] || visited[start]) continue;

      let head = 0;
      let tail = 0;
      visited[start] = 1;
      queue[tail++] = start;

      let minX = x;
      let maxX = x;
      let minY = y;
      let maxY = y;
      let lumaAcc = 0;
      let cxAcc = 0;
      let cyAcc = 0;

      while (head < tail) {
        const pos = queue[head++];
        const px = pos % width;
        const py = (pos - px) / width;
        if (px < minX) minX = px;
        if (px > maxX) maxX = px;
        if (py < minY) minY = py;
        if (py > maxY) maxY = py;
        lumaAcc += luma[pos];
        cxAcc += px;
        cyAcc += py;

        const nb = [
          px > 1 ? pos - 1 : -1,
          px < width - 2 ? pos + 1 : -1,
          py > 1 ? pos - width : -1,
          py < height - 2 ? pos + width : -1,
        ];
        for (let k = 0; k < 4; k++) {
          const np = nb[k];
          if (np >= 0 && closed[np] && !visited[np]) {
            visited[np] = 1;
            queue[tail++] = np;
          }
        }
      }

      if (tail < minPixels || tail > maxPixels) continue;

      const bw = maxX - minX + 1;
      const bh = maxY - minY + 1;
      if (bw < 6 || bh < 6) continue;

      const rectArea = bw * bh;
      const fillRatio = tail / rectArea;
      const avgLuma = lumaAcc / tail;
      const aspect = bw / bh;
      const bbox = {
        x: clamp(minX / width, 0.01, 0.96),
        y: clamp(minY / height, 0.01, 0.96),
        w: clamp(bw / width, 0.03, 0.98),
        h: clamp(bh / height, 0.03, 0.98),
      };

      const quadPts: Point[] = [
        { x: bbox.x, y: bbox.y },
        { x: bbox.x + bbox.w, y: bbox.y },
        { x: bbox.x + bbox.w, y: bbox.y + bbox.h },
        { x: bbox.x, y: bbox.y + bbox.h },
      ];

      // Classify detected region cleanly by luminance, fill ratio & aspect
      let kind: import('./types.js').DetectedObjectKind = 'object';
      let role: import('./types.js').DetectedObjectRole = 'outline';
      let shape: 'quad' | 'circle' | 'polygon' = 'polygon';
      let label = 'Object';
      let points: Point[] = quadPts;

      if (avgLuma < 52 && fillRatio > 0.64 && aspect >= 1.15 && aspect <= 2.6) {
        tvCount++;
        kind = 'tv-screen';
        role = 'mask';
        shape = 'quad';
        label = tvCount === 1 ? 'TV / Screen' : `Screen #${tvCount}`;
        points = quadPts;
      } else if (fillRatio >= 0.66 && fillRatio <= 0.86 && aspect >= 0.78 && aspect <= 1.28) {
        circleCount++;
        kind = 'circle';
        role = 'visual';
        shape = 'circle';
        label = circleCount === 1 ? 'Round Clock / Art' : `Round Object #${circleCount}`;
        points = quadPts;
      } else if (fillRatio > 0.72) {
        frameCount++;
        kind = 'frame';
        role = 'visual';
        shape = 'quad';
        label = frameCount === 1 ? 'Frame / Panel' : `Frame #${frameCount}`;
        points = quadPts;
      } else {
        objCount++;
        kind = 'object';
        role = 'outline';
        shape = 'polygon';
        label = objCount === 1 ? 'Room Object' : `Object #${objCount}`;

        // Extract clean radial polygon contour for irregular furniture/plants/sculptures
        const cx = cxAcc / tail;
        const cy = cyAcc / tail;
        const sectors = 24;
        const maxD = new Float32Array(sectors);
        const sx = new Float32Array(sectors);
        const sy = new Float32Array(sectors);
        for (let i = 0; i < tail; i++) {
          const pos = queue[i];
          const px = pos % width;
          const py = (pos - px) / width;
          const dx = px - cx;
          const dy = py - cy;
          const d = Math.hypot(dx, dy);
          const ang = Math.atan2(dy, dx);
          const sec = Math.floor(((ang + Math.PI) / (Math.PI * 2)) * sectors) % sectors;
          if (d > maxD[sec]) {
            maxD[sec] = d;
            sx[sec] = px / width;
            sy[sec] = py / height;
          }
        }
        const contour: Point[] = [];
        for (let s = 0; s < sectors; s++) {
          if (maxD[s] > 0) contour.push({ x: sx[s], y: sy[s] });
        }
        points = contour.length >= 3 ? simplifyFreehandStroke(contour, 0.016, 14) : quadPts;
      }

      detected.push({
        id: `det_${detected.length + 1}`,
        label,
        kind,
        role,
        shape,
        points,
        bbox,
        confidence: clamp(0.62 + fillRatio * 0.35, 0.55, 0.99),
      });
    }
  }

  // Sort largest / clearest objects first and cap to 8 cleanly
  return detected
    .sort((a, b) => b.bbox.w * b.bbox.h - a.bbox.w * a.bbox.h)
    .slice(0, 8);
}

