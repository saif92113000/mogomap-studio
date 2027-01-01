import type { Model3DData, Model3DPreset, Source } from './types.js';

const MAX_OBJ_BYTES = 2 * 1024 * 1024; // 2 MB DoS safety cap
const MAX_VERTICES = 12_000;
const MAX_FACES = 12_000;

/**
 * Strictly parse & normalize a Wavefront .obj 3D model (e.g. exported from Scaniverse/Polycam LiDAR or Blender).
 * Automatically centers and normalizes coordinates to [-1, 1] with strict bounds against malformed/oversized files.
 */
export function parseObjMesh(objText: string): Model3DData | null {
  if (typeof objText !== 'string' || objText.length === 0 || objText.length > MAX_OBJ_BYTES) return null;
  const vertices: [number, number, number][] = [];
  const faces: number[][] = [];

  const lines = objText.split(/\r?\n/);
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].trim();
    if (!line || line.startsWith('#')) continue;
    if (line.startsWith('v ')) {
      if (vertices.length >= MAX_VERTICES) break;
      const parts = line.split(/\s+/);
      if (parts.length >= 4) {
        const x = Number(parts[1]);
        const y = Number(parts[2]);
        const z = Number(parts[3]);
        if (Number.isFinite(x) && Number.isFinite(y) && Number.isFinite(z)) {
          vertices.push([x, y, z]);
        }
      }
    } else if (line.startsWith('f ')) {
      if (faces.length >= MAX_FACES) break;
      const parts = line.split(/\s+/).slice(1);
      const idxs: number[] = [];
      for (const tok of parts) {
        const rawIdx = parseInt(tok.split('/')[0], 10);
        if (!Number.isFinite(rawIdx) || rawIdx === 0) continue;
        const resolved = rawIdx < 0 ? vertices.length + rawIdx : rawIdx - 1;
        if (resolved >= 0 && resolved < vertices.length) {
          idxs.push(resolved);
        }
      }
      if (idxs.length >= 3) {
        // Fan-triangulate quads/ngons for clean painter's algorithm sorting
        for (let t = 1; t < idxs.length - 1; t++) {
          faces.push([idxs[0], idxs[t], idxs[t + 1]]);
        }
      }
    }
  }

  if (vertices.length < 3 || faces.length < 1) return null;

  // Center & normalize bounding sphere into [-1, 1]
  let minX = Infinity, minY = Infinity, minZ = Infinity;
  let maxX = -Infinity, maxY = -Infinity, maxZ = -Infinity;
  for (const [x, y, z] of vertices) {
    if (x < minX) minX = x; if (x > maxX) maxX = x;
    if (y < minY) minY = y; if (y > maxY) maxY = y;
    if (z < minZ) minZ = z; if (z > maxZ) maxZ = z;
  }
  const cx = (minX + maxX) * 0.5;
  const cy = (minY + maxY) * 0.5;
  const cz = (minZ + maxZ) * 0.5;
  const scale = Math.max(maxX - minX, maxY - minY, maxZ - minZ, 1e-4) * 0.5;

  const normVerts: [number, number, number][] = vertices.map(([x, y, z]) => [
    (x - cx) / scale,
    (y - cy) / scale,
    (z - cz) / scale,
  ]);
  return { vertices: normVerts, faces };
}

/** Generate built-in 3D projection sculptures (zero external assets, instant 60fps!) */
export function getBuiltInModel3D(preset: Model3DPreset): Model3DData {
  if (preset === 'pyramid') {
    return {
      vertices: [
        [0, 1.0, 0],
        [-0.95, -0.75, -0.95],
        [0.95, -0.75, -0.95],
        [0.95, -0.75, 0.95],
        [-0.95, -0.75, 0.95],
      ],
      faces: [
        [0, 1, 2],
        [0, 2, 3],
        [0, 3, 4],
        [0, 4, 1],
        [1, 4, 3],
        [1, 3, 2],
      ],
    };
  }

  if (preset === 'crystal') {
    // Octahedral diamond crystal
    return {
      vertices: [
        [0, 1.15, 0],
        [0.85, 0.1, 0],
        [0, 0.1, 0.85],
        [-0.85, 0.1, 0],
        [0, 0.1, -0.85],
        [0, -1.15, 0],
      ],
      faces: [
        [0, 1, 2], [0, 2, 3], [0, 3, 4], [0, 4, 1],
        [5, 2, 1], [5, 3, 2], [5, 4, 3], [5, 1, 4],
      ],
    };
  }

  if (preset === 'torus') {
    const R = 0.72;
    const r = 0.28;
    const segU = 18;
    const segV = 10;
    const vertices: [number, number, number][] = [];
    const faces: number[][] = [];
    for (let i = 0; i < segU; i++) {
      const u = (i / segU) * Math.PI * 2;
      const cu = Math.cos(u), su = Math.sin(u);
      for (let j = 0; j < segV; j++) {
        const v = (j / segV) * Math.PI * 2;
        const cv = Math.cos(v), sv = Math.sin(v);
        vertices.push([(R + r * cv) * cu, r * sv, (R + r * cv) * su]);
      }
    }
    for (let i = 0; i < segU; i++) {
      const ni = (i + 1) % segU;
      for (let j = 0; j < segV; j++) {
        const nj = (j + 1) % segV;
        const a = i * segV + j;
        const b = ni * segV + j;
        const c = ni * segV + nj;
        const d = i * segV + nj;
        faces.push([a, b, c], [a, c, d]);
      }
    }
    return { vertices, faces };
  }

  // Default: Isometric 3D Hologram Cube
  return {
    vertices: [
      [-0.75, -0.75, -0.75],
      [0.75, -0.75, -0.75],
      [0.75, 0.75, -0.75],
      [-0.75, 0.75, -0.75],
      [-0.75, -0.75, 0.75],
      [0.75, -0.75, 0.75],
      [0.75, 0.75, 0.75],
      [-0.75, 0.75, 0.75],
    ],
    faces: [
      [0, 1, 2], [0, 2, 3],
      [4, 6, 5], [4, 7, 6],
      [0, 4, 5], [0, 5, 1],
      [2, 6, 7], [2, 7, 3],
      [1, 5, 6], [1, 6, 2],
      [0, 3, 7], [0, 7, 4],
    ],
  };
}

/**
 * Render a 3D perspective-lit projection mesh (built-in or LiDAR .obj import) onto an offscreen canvas.
 * Optimized to run at silky 60fps even on integrated HP EliteBook GPU & iPhone Safari!
 */
export function drawModel3DSource(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  source: Source,
  timeSec: number,
  bass = 0,
): void {
  ctx.clearRect(0, 0, w, h);
  ctx.fillStyle = '#000000';
  ctx.fillRect(0, 0, w, h);

  const mesh =
    source.model3dPreset === 'custom' && source.model3dData && source.model3dData.vertices.length >= 3
      ? source.model3dData
      : getBuiltInModel3D(source.model3dPreset ?? 'crystal');

  const yawDeg = (source.model3dYaw ?? 24) + (source.model3dAutoRotate !== false ? timeSec * 28 : 0);
  const pitchDeg = (source.model3dPitch ?? 18) + (source.model3dAutoRotate !== false ? Math.sin(timeSec * 0.7) * 10 : 0);
  const yaw = (yawDeg * Math.PI) / 180;
  const pitch = (pitchDeg * Math.PI) / 180;
  const cy = Math.cos(yaw), sy = Math.sin(yaw);
  const cp = Math.cos(pitch), sp = Math.sin(pitch);

  const zoom = (source.model3dZoom ?? 1.0) * (1 + bass * 0.14);
  const fov = Math.min(w, h) * 0.78 * zoom;
  const camZ = 3.2;

  const transformed: [number, number, number][] = new Array(mesh.vertices.length);
  const projected: [number, number, number][] = new Array(mesh.vertices.length);

  for (let i = 0; i < mesh.vertices.length; i++) {
    const [vx, vy, vz] = mesh.vertices[i];
    // Rotate Y (yaw) then X (pitch)
    const x1 = vx * cy - vz * sy;
    const z1 = vx * sy + vz * cy;
    const y2 = vy * cp - z1 * sp;
    const z2 = vy * sp + z1 * cp;
    transformed[i] = [x1, y2, z2];
    const persp = fov / Math.max(0.4, camZ - z2);
    projected[i] = [w * 0.5 + x1 * persp, h * 0.5 - y2 * persp, z2];
  }

  const colA = source.color ?? '#ff6b2b';
  const colB = source.colorB ?? '#22d3ee';
  const wireOnly = Boolean(source.model3dWireframe);

  // Depth-sort faces back-to-front (painter's algorithm)
  const renderFaces: { idx: number[]; depth: number; light: number }[] = [];
  const lightDir = [0.45, 0.72, 0.52];

  // Subsample very dense LiDAR meshes gracefully to stay 60fps on EliteBook iGPU
  const stride = mesh.faces.length > 3000 ? Math.ceil(mesh.faces.length / 3000) : 1;
  for (let f = 0; f < mesh.faces.length; f += stride) {
    const face = mesh.faces[f];
    if (face.length < 3) continue;
    const a = transformed[face[0]];
    const b = transformed[face[1]];
    const c = transformed[face[2]];
    if (!a || !b || !c) continue;
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2];
    const vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
    const nx = uy * vz - uz * vy;
    const ny = uz * vx - ux * vz;
    const nz = ux * vy - uy * vx;
    const nLen = Math.hypot(nx, ny, nz) || 1;
    const ndotl = Math.abs((nx / nLen) * lightDir[0] + (ny / nLen) * lightDir[1] + (nz / nLen) * lightDir[2]);
    const depth = (a[2] + b[2] + c[2]) / 3;
    renderFaces.push({ idx: face, depth, light: 0.22 + ndotl * 0.78 });
  }

  renderFaces.sort((p, q) => p.depth - q.depth);

  ctx.save();
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  for (let i = 0; i < renderFaces.length; i++) {
    const rf = renderFaces[i];
    ctx.beginPath();
    for (let k = 0; k < rf.idx.length; k++) {
      const pt = projected[rf.idx[k]];
      if (k === 0) ctx.moveTo(pt[0], pt[1]);
      else ctx.lineTo(pt[0], pt[1]);
    }
    ctx.closePath();

    if (!wireOnly) {
      ctx.globalAlpha = Math.min(0.95, 0.28 + rf.light * 0.65);
      ctx.fillStyle = rf.light > 0.56 ? colA : colB;
      ctx.fill();
    }

    ctx.globalAlpha = wireOnly ? 0.92 : 0.75;
    ctx.strokeStyle = i % 2 === 0 ? colB : colA;
    ctx.lineWidth = wireOnly ? 2.2 : 1.3;
    ctx.stroke();
  }

  ctx.restore();
}
