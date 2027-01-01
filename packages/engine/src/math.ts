import type { Point, SnapGuide, SnapResult, Surface } from './types.js';

export type Mat3 = [
  number, number, number,
  number, number, number,
  number, number, number,
];

/** Clamp helper */
export function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

export function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

export function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '').trim();
  if (clean.length === 3) {
    const r = parseInt(clean[0] + clean[0], 16);
    const g = parseInt(clean[1] + clean[1], 16);
    const b = parseInt(clean[2] + clean[2], 16);
    return [r / 255, g / 255, b / 255];
  }
  const num = parseInt(clean.padEnd(6, '0').slice(0, 6), 16);
  if (Number.isNaN(num)) return [1, 1, 1];
  return [((num >> 16) & 255) / 255, ((num >> 8) & 255) / 255, (num & 255) / 255];
}

export function lerpHex(hexA: string, hexB: string, t: number): string {
  const a = hexToRgb(hexA);
  const b = hexToRgb(hexB);
  const r = Math.round(clamp(lerp(a[0], b[0], t), 0, 1) * 255);
  const g = Math.round(clamp(lerp(a[1], b[1], t), 0, 1) * 255);
  const bl = Math.round(clamp(lerp(a[2], b[2], t), 0, 1) * 255);
  return `#${r.toString(16).padStart(2, '0')}${g.toString(16).padStart(2, '0')}${bl.toString(16).padStart(2, '0')}`;
}

/**
 * Solve an n x n linear system Ax = b via Gaussian elimination with partial pivoting.
 */
function solveLinearSystem(A: number[][], b: number[]): number[] | null {
  const n = b.length;
  const M = A.map((row, i) => [...row, b[i]]);

  for (let col = 0; col < n; col++) {
    let pivotRow = col;
    let maxAbs = Math.abs(M[col][col]);
    for (let r = col + 1; r < n; r++) {
      const val = Math.abs(M[r][col]);
      if (val > maxAbs) {
        maxAbs = val;
        pivotRow = r;
      }
    }
    if (maxAbs < 1e-10) return null;
    if (pivotRow !== col) {
      [M[col], M[pivotRow]] = [M[pivotRow], M[col]];
    }
    const pivot = M[col][col];
    for (let c = col; c <= n; c++) {
      M[col][c] /= pivot;
    }
    for (let r = 0; r < n; r++) {
      if (r === col) continue;
      const factor = M[r][col];
      if (Math.abs(factor) < 1e-12) continue;
      for (let c = col; c <= n; c++) {
        M[r][c] -= factor * M[col][c];
      }
    }
  }
  return M.map((row) => row[n]);
}

/**
 * Compute 3x3 projective homography H (row-major) mapping
 * source 4 points -> destination 4 points.
 */
export function computeHomography(src: Point[], dst: Point[]): Mat3 | null {
  if (src.length < 4 || dst.length < 4) return null;
  const A: number[][] = [];
  const b: number[] = [];

  for (let i = 0; i < 4; i++) {
    const sx = src[i].x;
    const sy = src[i].y;
    const dx = dst[i].x;
    const dy = dst[i].y;
    A.push([sx, sy, 1, 0, 0, 0, -dx * sx, -dx * sy]);
    b.push(dx);
    A.push([0, 0, 0, sx, sy, 1, -dy * sx, -dy * sy]);
    b.push(dy);
  }

  const h = solveLinearSystem(A, b);
  if (!h) return null;
  return [h[0], h[1], h[2], h[3], h[4], h[5], h[6], h[7], 1];
}

/**
 * Compute inverse homography mapping dst screen coords -> unit square UV [0,1]^2.
 */
export function computeInverseHomography(quad: Point[]): Mat3 | null {
  const unitSquare: Point[] = [
    { x: 0, y: 0 },
    { x: 1, y: 0 },
    { x: 1, y: 1 },
    { x: 0, y: 1 },
  ];
  return computeHomography(quad, unitSquare);
}

/** Apply row-major 3x3 homography to a 2D point */
export function applyHomography(H: Mat3, p: Point): Point {
  const w = H[6] * p.x + H[7] * p.y + H[8];
  if (Math.abs(w) < 1e-8) return { x: 0, y: 0 };
  return {
    x: (H[0] * p.x + H[1] * p.y + H[2]) / w,
    y: (H[3] * p.x + H[4] * p.y + H[5]) / w,
  };
}

/** Convert row-major Mat3 to column-major Float32Array for WebGL uniforms */
export function mat3ToGlColumnMajor(m: Mat3): Float32Array {
  return new Float32Array([
    m[0], m[3], m[6],
    m[1], m[4], m[7],
    m[2], m[5], m[8],
  ]);
}

/** Signed polygon area (positive for clockwise in y-down screen coordinates) */
export function polygonSignedArea(points: Point[]): number {
  let sum = 0;
  for (let i = 0; i < points.length; i++) {
    const a = points[i];
    const b = points[(i + 1) % points.length];
    sum += a.x * b.y - b.x * a.y;
  }
  return sum * 0.5;
}

function cross(o: Point, a: Point, b: Point): number {
  return (a.x - o.x) * (b.y - o.y) - (a.y - o.y) * (b.x - o.x);
}

function pointInTriangle(p: Point, a: Point, b: Point, c: Point): boolean {
  const d1 = cross(p, a, b);
  const d2 = cross(p, b, c);
  const d3 = cross(p, c, a);
  const hasNeg = d1 < -1e-9 || d2 < -1e-9 || d3 < -1e-9;
  const hasPos = d1 > 1e-9 || d2 > 1e-9 || d3 > 1e-9;
  return !(hasNeg && hasPos);
}

/**
 * Ear-clipping triangulation for arbitrary simple polygons (convex or concave).
 * Returns triangle index triples into `points`.
 */
export function triangulatePolygon(points: Point[]): number[] {
  const n = points.length;
  if (n < 3) return [];
  if (n === 3) return [0, 1, 2];

  const isClockwise = polygonSignedArea(points) >= 0;
  const indices: number[] = [];
  for (let i = 0; i < n; i++) indices.push(i);
  if (!isClockwise) indices.reverse();

  const result: number[] = [];
  let guard = 0;
  const maxIter = n * n + 10;

  while (indices.length > 3 && guard < maxIter) {
    guard++;
    let earFound = false;
    const m = indices.length;

    for (let i = 0; i < m; i++) {
      const prevIdx = indices[(i - 1 + m) % m];
      const currIdx = indices[i];
      const nextIdx = indices[(i + 1) % m];
      const a = points[prevIdx];
      const b = points[currIdx];
      const c = points[nextIdx];

      // In y-down CW ordering, convex turn has cross > 0
      if (cross(a, b, c) <= 1e-9) continue;

      let containsOther = false;
      for (let j = 0; j < m; j++) {
        const testIdx = indices[j];
        if (testIdx === prevIdx || testIdx === currIdx || testIdx === nextIdx) continue;
        if (pointInTriangle(points[testIdx], a, b, c)) {
          containsOther = true;
          break;
        }
      }
      if (!containsOther) {
        result.push(prevIdx, currIdx, nextIdx);
        indices.splice(i, 1);
        earFound = true;
        break;
      }
    }

    if (!earFound) {
      // Fallback fan to prevent infinite loops on self-intersecting user drags
      for (let i = 1; i < indices.length - 1; i++) {
        result.push(indices[0], indices[i], indices[i + 1]);
      }
      return result;
    }
  }

  if (indices.length === 3) {
    result.push(indices[0], indices[1], indices[2]);
  }
  return result;
}

/** Bounding box of a point list */
export function getBounds(points: Point[]): {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
  width: number;
  height: number;
  cx: number;
  cy: number;
} {
  if (points.length === 0) {
    return { minX: 0, minY: 0, maxX: 1, maxY: 1, width: 1, height: 1, cx: 0.5, cy: 0.5 };
  }
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const p of points) {
    if (p.x < minX) minX = p.x;
    if (p.y < minY) minY = p.y;
    if (p.x > maxX) maxX = p.x;
    if (p.y > maxY) maxY = p.y;
  }
  const width = Math.max(maxX - minX, 1e-5);
  const height = Math.max(maxY - minY, 1e-5);
  return { minX, minY, maxX, maxY, width, height, cx: (minX + maxX) * 0.5, cy: (minY + maxY) * 0.5 };
}

/** Point-in-polygon hit test using ray casting */
export function pointInPolygon(p: Point, polygon: Point[]): boolean {
  let inside = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const xi = polygon[i].x;
    const yi = polygon[i].y;
    const xj = polygon[j].x;
    const yj = polygon[j].y;
    const intersect = yi > p.y !== yj > p.y && p.x < ((xj - xi) * (p.y - yi)) / (yj - yi + 1e-10) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

/** Hit-test a surface using its outer hull */
export function getSurfaceOutline(surface: Surface): Point[] {
  if (surface.type === 'mesh') {
    const cols = surface.meshCols;
    const rows = surface.meshRows;
    const pts = surface.points;
    if (pts.length !== (cols + 1) * (rows + 1)) return pts;
    const outline: Point[] = [];
    for (let c = 0; c <= cols; c++) outline.push(pts[c]);
    for (let r = 1; r <= rows; r++) outline.push(pts[r * (cols + 1) + cols]);
    for (let c = cols - 1; c >= 0; c--) outline.push(pts[rows * (cols + 1) + c]);
    for (let r = rows - 1; r >= 1; r--) outline.push(pts[r * (cols + 1)]);
    return outline;
  }
  return surface.points;
}

/** Subdivide a 4-point quad using perspective homography so converting quad->mesh keeps exact perspective */
export function subdivideQuadToMesh(quad: Point[], cols: number, rows: number): Point[] {
  const unitSquare: Point[] = [
    { x: 0, y: 0 },
    { x: 1, y: 0 },
    { x: 1, y: 1 },
    { x: 0, y: 1 },
  ];
  const H = computeHomography(unitSquare, quad);
  const pts: Point[] = [];
  for (let r = 0; r <= rows; r++) {
    const v = r / rows;
    for (let c = 0; c <= cols; c++) {
      const u = c / cols;
      if (H) {
        pts.push(applyHomography(H, { x: u, y: v }));
      } else {
        // Bilinear fallback
        const topX = lerp(quad[0].x, quad[1].x, u);
        const topY = lerp(quad[0].y, quad[1].y, u);
        const botX = lerp(quad[3].x, quad[2].x, u);
        const botY = lerp(quad[3].y, quad[2].y, u);
        pts.push({ x: lerp(topX, botX, v), y: lerp(topY, botY, v) });
      }
    }
  }
  return pts;
}

/** Resample an existing mesh to a new (newCols x newRows) resolution via bilinear interpolation */
export function resampleMesh(
  points: Point[],
  oldCols: number,
  oldRows: number,
  newCols: number,
  newRows: number,
): Point[] {
  const sample = (u: number, v: number): Point => {
    const fx = clamp(u, 0, 1) * oldCols;
    const fy = clamp(v, 0, 1) * oldRows;
    const x0 = Math.min(Math.floor(fx), oldCols - 1);
    const y0 = Math.min(Math.floor(fy), oldRows - 1);
    const tx = fx - x0;
    const ty = fy - y0;
    const p00 = points[y0 * (oldCols + 1) + x0];
    const p10 = points[y0 * (oldCols + 1) + x0 + 1];
    const p01 = points[(y0 + 1) * (oldCols + 1) + x0];
    const p11 = points[(y0 + 1) * (oldCols + 1) + x0 + 1];
    return {
      x: lerp(lerp(p00.x, p10.x, tx), lerp(p01.x, p11.x, tx), ty),
      y: lerp(lerp(p00.y, p10.y, tx), lerp(p01.y, p11.y, tx), ty),
    };
  };
  const next: Point[] = [];
  for (let r = 0; r <= newRows; r++) {
    for (let c = 0; c <= newCols; c++) {
      next.push(sample(c / newCols, r / newRows));
    }
  }
  return next;
}

/** Smart snap against other vertices, canvas borders/center, and optional grid */
export function computePointSnap(
  pt: Point,
  surfaces: Surface[],
  ignoreSurfaceId: string | null,
  ignoreIndex: number,
  threshold: number,
  snapEnabled: boolean,
  snapToGrid: boolean,
  gridSize: number,
): SnapResult {
  if (!snapEnabled) {
    return { point: { ...pt }, guides: [] };
  }

  let bestX = pt.x;
  let bestY = pt.y;
  let minDx = threshold;
  let minDy = threshold;
  let guideX: SnapGuide | null = null;
  let guideY: SnapGuide | null = null;

  // 1. Vertex-to-vertex exact snap
  let snappedVertex = false;
  let minDist = threshold * 1.15;
  for (const s of surfaces) {
    if (!s.visible) continue;
    for (let i = 0; i < s.points.length; i++) {
      if (s.id === ignoreSurfaceId && i === ignoreIndex) continue;
      const v = s.points[i];
      const d = Math.hypot(pt.x - v.x, pt.y - v.y);
      if (d < minDist) {
        minDist = d;
        bestX = v.x;
        bestY = v.y;
        snappedVertex = true;
        guideX = { orientation: 'v', position: v.x, kind: 'vertex' };
        guideY = { orientation: 'h', position: v.y, kind: 'vertex' };
      }
    }
  }

  if (!snappedVertex) {
    // 2. Canvas edges & center lines
    const refs: { pos: number; kind: 'edge' | 'center' }[] = [
      { pos: 0, kind: 'edge' },
      { pos: 0.5, kind: 'center' },
      { pos: 1, kind: 'edge' },
    ];
    for (const ref of refs) {
      const dx = Math.abs(pt.x - ref.pos);
      if (dx < minDx) {
        minDx = dx;
        bestX = ref.pos;
        guideX = { orientation: 'v', position: ref.pos, kind: ref.kind };
      }
      const dy = Math.abs(pt.y - ref.pos);
      if (dy < minDy) {
        minDy = dy;
        bestY = ref.pos;
        guideY = { orientation: 'h', position: ref.pos, kind: ref.kind };
      }
    }

    // 3. Other vertices X/Y alignment
    for (const s of surfaces) {
      if (!s.visible) continue;
      for (let i = 0; i < s.points.length; i++) {
        if (s.id === ignoreSurfaceId && i === ignoreIndex) continue;
        const v = s.points[i];
        const dx = Math.abs(pt.x - v.x);
        if (dx < minDx) {
          minDx = dx;
          bestX = v.x;
          guideX = { orientation: 'v', position: v.x, kind: 'vertex' };
        }
        const dy = Math.abs(pt.y - v.y);
        if (dy < minDy) {
          minDy = dy;
          bestY = v.y;
          guideY = { orientation: 'h', position: v.y, kind: 'vertex' };
        }
      }
    }

    // 4. Optional grid snap
    if (snapToGrid && gridSize > 0.005) {
      if (!guideX) {
        const gx = Math.round(pt.x / gridSize) * gridSize;
        if (Math.abs(pt.x - gx) < threshold) {
          bestX = gx;
          guideX = { orientation: 'v', position: gx, kind: 'grid' };
        }
      }
      if (!guideY) {
        const gy = Math.round(pt.y / gridSize) * gridSize;
        if (Math.abs(pt.y - gy) < threshold) {
          bestY = gy;
          guideY = { orientation: 'h', position: gy, kind: 'grid' };
        }
      }
    }
  }

  const guides: SnapGuide[] = [];
  if (guideX) guides.push(guideX);
  if (guideY) guides.push(guideY);
  return { point: { x: bestX, y: bestY }, guides };
}

/** Generate a smooth arch polygon (for doorways & alcoves) */
export function createArchPolygon(
  cx: number,
  cy: number,
  halfW: number,
  topY: number,
  bottomY: number,
  segments = 14,
): Point[] {
  const archR = halfW;
  const springY = Math.min(bottomY - 0.05, topY + archR * 1.35);
  const pts: Point[] = [];
  // Bottom-left -> spring-left
  pts.push({ x: cx - halfW, y: bottomY });
  pts.push({ x: cx - halfW, y: springY });
  // Arch curve from PI to 2*PI
  for (let i = 1; i < segments; i++) {
    const t = i / segments;
    const ang = Math.PI + t * Math.PI;
    pts.push({
      x: cx + Math.cos(ang) * halfW,
      y: springY + Math.sin(ang) * (springY - topY),
    });
  }
  pts.push({ x: cx + halfW, y: springY });
  pts.push({ x: cx + halfW, y: bottomY });
  return pts;
}

/** Generate a regular N-gon / ellipse polygon */
export function createEllipsePolygon(cx: number, cy: number, rx: number, ry: number, segments = 24): Point[] {
  const pts: Point[] = [];
  for (let i = 0; i < segments; i++) {
    const a = (i / segments) * Math.PI * 2 - Math.PI / 2;
    pts.push({ x: cx + Math.cos(a) * rx, y: cy + Math.sin(a) * ry });
  }
  return pts;
}

/** Rotate surface points around their centroid */
export function rotatePoints(points: Point[], deltaDeg: number): Point[] {
  const { cx, cy } = getBounds(points);
  const rad = (deltaDeg * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  return points.map((p) => {
    const dx = p.x - cx;
    const dy = p.y - cy;
    return {
      x: cx + dx * cos - dy * sin,
      y: cy + dx * sin + dy * cos,
    };
  });
}

/** Scale surface points around their centroid */
export function scalePoints(points: Point[], factor: number): Point[] {
  const { cx, cy } = getBounds(points);
  return points.map((p) => ({
    x: cx + (p.x - cx) * factor,
    y: cy + (p.y - cy) * factor,
  }));
}

/** 1D Catmull-Rom cubic interpolation */
function catmullRom(p0: number, p1: number, p2: number, p3: number, t: number): number {
  const t2 = t * t;
  const t3 = t2 * t;
  return (
    0.5 *
    (2 * p1 +
      (-p0 + p2) * t +
      (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 +
      (-p0 + 3 * p1 - 3 * p2 + p3) * t3)
  );
}

/**
 * Tessellate a (cols+1) x (rows+1) control mesh using separable bicubic Catmull-Rom splines
 * so coarse 3x3 / 4x4 grids warp around curved walls, columns, and curtains silky-smoothly.
 */
export function tessellateSmoothMesh(
  points: Point[],
  cols: number,
  rows: number,
  subdivisionsPerCell = 4,
): { positions: number[]; uvs: number[]; indices: number[] } {
  const sub = Math.max(1, Math.min(8, Math.round(subdivisionsPerCell)));
  const outCols = cols * sub;
  const outRows = rows * sub;

  const at = (c: number, r: number): Point => {
    const cc = clamp(c, 0, cols);
    const rr = clamp(r, 0, rows);
    return points[rr * (cols + 1) + cc];
  };

  const sampleRow = (r: number, colCell: number, tx: number): Point => {
    const p0 = at(colCell - 1, r);
    const p1 = at(colCell, r);
    const p2 = at(colCell + 1, r);
    const p3 = at(colCell + 2, r);
    return {
      x: catmullRom(p0.x, p1.x, p2.x, p3.x, tx),
      y: catmullRom(p0.y, p1.y, p2.y, p3.y, tx),
    };
  };

  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let rr = 0; rr <= outRows; rr++) {
    const vNorm = rr / outRows;
    const fy = vNorm * rows;
    const rowCell = Math.min(Math.floor(fy), rows - 1);
    const ty = fy - rowCell;

    for (let cc = 0; cc <= outCols; cc++) {
      const uNorm = cc / outCols;
      const fx = uNorm * cols;
      const colCell = Math.min(Math.floor(fx), cols - 1);
      const tx = fx - colCell;

      const r0 = sampleRow(rowCell - 1, colCell, tx);
      const r1 = sampleRow(rowCell, colCell, tx);
      const r2 = sampleRow(rowCell + 1, colCell, tx);
      const r3 = sampleRow(rowCell + 2, colCell, tx);

      positions.push(
        catmullRom(r0.x, r1.x, r2.x, r3.x, ty),
        catmullRom(r0.y, r1.y, r2.y, r3.y, ty),
      );
      uvs.push(uNorm, vNorm);
    }
  }

  for (let r = 0; r < outRows; r++) {
    for (let c = 0; c < outCols; c++) {
      const i00 = r * (outCols + 1) + c;
      const i10 = i00 + 1;
      const i01 = i00 + outCols + 1;
      const i11 = i01 + 1;
      indices.push(i00, i10, i11, i00, i11, i01);
    }
  }

  return { positions, uvs, indices };
}

/** Insert a midpoint vertex after edgeStartIndex in a polygon or mask */
export function insertPolygonVertexAtEdge(points: Point[], edgeStartIndex: number, customPoint?: Point): Point[] {
  if (points.length < 3) return points;
  const i = ((edgeStartIndex % points.length) + points.length) % points.length;
  const next = (i + 1) % points.length;
  const inserted = customPoint ?? {
    x: (points[i].x + points[next].x) * 0.5,
    y: (points[i].y + points[next].y) * 0.5,
  };
  const copy = points.map((p) => ({ ...p }));
  copy.splice(i + 1, 0, inserted);
  return copy;
}

/** Remove vertex at index from polygon/mask while keeping at least 3 vertices */
export function removePolygonVertex(points: Point[], index: number): Point[] {
  if (points.length <= 3 || index < 0 || index >= points.length) return points;
  return points.filter((_, idx) => idx !== index);
}

/** Compute MadMapper-style Input Crop matching a surface's bounding box on the projector wall */
export function computeCanvasMatchedCrop(points: Point[]): { x: number; y: number; w: number; h: number } {
  const b = getBounds(points);
  const x = clamp(b.minX, 0, 0.95);
  const y = clamp(b.minY, 0, 0.95);
  const maxW = Math.max(0.05, 1 - x);
  const maxH = Math.max(0.05, 1 - y);
  return {
    x,
    y,
    w: clamp(b.width, 0.05, maxW),
    h: clamp(b.height, 0.05, maxH),
  };
}

/**
 * Compute an exact CSS 4x4 matrix3d(...) transform string mapping a rectangle
 * [0..srcW] x [0..srcH] to 4 arbitrary normalized [0..1] quad corners inside [dstW x dstH].
 * Used for exact perspective-warped YouTube / web embed surfaces matching WebGL2 homography!
 */
export function computeCssMatrix3d(
  srcW: number,
  srcH: number,
  quadNorm: Point[],
  dstW: number,
  dstH: number,
): string | null {
  if (quadNorm.length < 4 || srcW <= 0 || srcH <= 0 || dstW <= 0 || dstH <= 0) return null;
  const src: Point[] = [
    { x: 0, y: 0 },
    { x: srcW, y: 0 },
    { x: srcW, y: srcH },
    { x: 0, y: srcH },
  ];
  const dst: Point[] = quadNorm.slice(0, 4).map((p) => ({ x: p.x * dstW, y: p.y * dstH }));
  const H = computeHomography(src, dst);
  if (!H) return null;
  const fmt = (n: number) => (Math.abs(n) < 1e-10 ? '0' : n.toFixed(8));
  return `matrix3d(${fmt(H[0])},${fmt(H[3])},0,${fmt(H[6])},${fmt(H[1])},${fmt(H[4])},0,${fmt(H[7])},0,0,1,0,${fmt(H[2])},${fmt(H[5])},0,1)`;
}

function perpDistance(pt: Point, a: Point, b: Point): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const lenSq = dx * dx + dy * dy;
  if (lenSq < 1e-12) return Math.hypot(pt.x - a.x, pt.y - a.y);
  const t = clamp(((pt.x - a.x) * dx + (pt.y - a.y) * dy) / lenSq, 0, 1);
  return Math.hypot(pt.x - (a.x + t * dx), pt.y - (a.y + t * dy));
}

function rdpSimplify(points: Point[], epsilon: number): Point[] {
  if (points.length <= 2) return points;
  let maxDist = 0;
  let maxIdx = 0;
  const end = points.length - 1;
  for (let i = 1; i < end; i++) {
    const d = perpDistance(points[i], points[0], points[end]);
    if (d > maxDist) {
      maxDist = d;
      maxIdx = i;
    }
  }
  if (maxDist > epsilon) {
    const left = rdpSimplify(points.slice(0, maxIdx + 1), epsilon);
    const right = rdpSimplify(points.slice(maxIdx), epsilon);
    return [...left.slice(0, -1), ...right];
  }
  return [points[0], points[end]];
}

/**
 * Simplify a finger/mouse freehand-traced stroke into a clean, editable closed polygon
 * with Ramer-Douglas-Peucker simplification (capped cleanly between 3 and maxPoints).
 */
export function simplifyFreehandStroke(rawPoints: Point[], epsilon = 0.014, maxPoints = 36): Point[] {
  if (rawPoints.length < 3) return rawPoints;
  let eps = epsilon;
  let pts = rdpSimplify(rawPoints, eps);
  while (pts.length > maxPoints && eps < 0.12) {
    eps *= 1.35;
    pts = rdpSimplify(rawPoints, eps);
  }
  // Remove closing point if nearly identical to start
  if (pts.length > 3 && Math.hypot(pts[0].x - pts[pts.length - 1].x, pts[0].y - pts[pts.length - 1].y) < eps * 1.4) {
    pts = pts.slice(0, -1);
  }
  return pts.length >= 3 ? pts : rawPoints.slice(0, 3);
}

/**
 * Smooth any closed freestyle polygon or cutout mask via Chaikin corner-cutting subdivision,
 * turning coarse hand-traced corners into silky curved organic silhouettes.
 */
export function smoothClosedPolygon(points: Point[], iterations = 2): Point[] {
  if (points.length < 3 || iterations <= 0) return points;
  let current = points;
  const iters = Math.min(3, Math.max(1, Math.round(iterations)));
  for (let it = 0; it < iters; it++) {
    // Keep vertex count bounded cleanly for real-time 60fps triangulation
    if (current.length > 120) break;
    const next: Point[] = [];
    const n = current.length;
    for (let i = 0; i < n; i++) {
      const a = current[i];
      const b = current[(i + 1) % n];
      next.push(
        { x: a.x * 0.75 + b.x * 0.25, y: a.y * 0.75 + b.y * 0.25 },
        { x: a.x * 0.25 + b.x * 0.75, y: a.y * 0.25 + b.y * 0.75 },
      );
    }
    current = next;
  }
  return current;
}

/**
 * Tessellate a closed polygon using smooth Cubic Bezier segments derived from Catmull-Rom tangents.
 * Tension 0.0 -> sharp corners; 0.5 -> balanced Apple-smooth curves; 1.0 -> lush wide Bezier arches.
 */
export function tessellateBezierPolygon(points: Point[], tension = 0.5, segmentsPerEdge = 6): Point[] {
  if (points.length < 3 || tension <= 0.01) return points;
  const n = points.length;
  const tClamp = clamp(tension, 0, 1.2);
  const segs = Math.max(2, Math.min(10, Math.round(segmentsPerEdge)));
  const out: Point[] = [];
  for (let i = 0; i < n; i++) {
    const p0 = points[(i - 1 + n) % n];
    const p1 = points[i];
    const p2 = points[(i + 1) % n];
    const p3 = points[(i + 2) % n];
    const cp1x = p1.x + ((p2.x - p0.x) / 6) * tClamp;
    const cp1y = p1.y + ((p2.y - p0.y) / 6) * tClamp;
    const cp2x = p2.x - ((p3.x - p1.x) / 6) * tClamp;
    const cp2y = p2.y - ((p3.y - p1.y) / 6) * tClamp;
    for (let s = 0; s < segs; s++) {
      const t = s / segs;
      const mt = 1 - t;
      const mt2 = mt * mt;
      const t2 = t * t;
      out.push({
        x: mt2 * mt * p1.x + 3 * mt2 * t * cp1x + 3 * mt * t2 * cp2x + t2 * t * p2.x,
        y: mt2 * mt * p1.y + 3 * mt2 * t * cp1y + 3 * mt * t2 * cp2y + t2 * t * p2.y,
      });
    }
    if (out.length > 180) break;
  }
  return out.length >= 3 ? out : points;
}




