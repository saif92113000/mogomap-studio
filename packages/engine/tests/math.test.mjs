import assert from 'node:assert/strict';
import test from 'node:test';
import {
  applyHomography,
  BpmClock,
  computeCanvasMatchedCrop,
  computeCssMatrix3d,
  computeHomography,
  computeInverseHomography,
  computePointSnap,
  createArchPolygon,
  createInitialProject,
  decodeProjectFromHash,
  encodeProjectToHash,
  insertPolygonVertexAtEdge,
  MAPPING_TEMPLATES,
  removePolygonVertex,
  resampleMesh,
  SHADER_LIBRARY,
  simplifyFreehandStroke,
  smoothClosedPolygon,
  subdivideQuadToMesh,
  tessellateSmoothMesh,
  triangulatePolygon,
} from '../dist/index.js';

test('homography maps arbitrary quad corners exactly and inverts back to unit square', () => {
  const quad = [
    { x: 0.14, y: 0.18 },
    { x: 0.86, y: 0.09 },
    { x: 0.92, y: 0.88 },
    { x: 0.08, y: 0.77 },
  ];
  const unit = [
    { x: 0, y: 0 },
    { x: 1, y: 0 },
    { x: 1, y: 1 },
    { x: 0, y: 1 },
  ];
  const H = computeHomography(unit, quad);
  assert.ok(H, 'Forward homography should solve');
  const invH = computeInverseHomography(quad);
  assert.ok(invH, 'Inverse homography should solve');

  for (let i = 0; i < 4; i++) {
    const mapped = applyHomography(H, unit[i]);
    assert.ok(Math.abs(mapped.x - quad[i].x) < 1e-6, `Forward corner ${i} X`);
    assert.ok(Math.abs(mapped.y - quad[i].y) < 1e-6, `Forward corner ${i} Y`);

    const roundtrip = applyHomography(invH, quad[i]);
    assert.ok(Math.abs(roundtrip.x - unit[i].x) < 1e-6, `Inverse corner ${i} X`);
    assert.ok(Math.abs(roundtrip.y - unit[i].y) < 1e-6, `Inverse corner ${i} Y`);
  }
});

test('triangulatePolygon handles concave L-shape and arch polygons cleanly', () => {
  const lShape = [
    { x: 0, y: 0 },
    { x: 0.5, y: 0 },
    { x: 0.5, y: 0.5 },
    { x: 1, y: 0.5 },
    { x: 1, y: 1 },
    { x: 0, y: 1 },
  ];
  const tris = triangulatePolygon(lShape);
  assert.equal(tris.length, (lShape.length - 2) * 3);

  const arch = createArchPolygon(0.5, 0.5, 0.2, 0.1, 0.9, 12);
  const archTris = triangulatePolygon(arch);
  assert.equal(archTris.length, (arch.length - 2) * 3);
});

test('subdivideQuadToMesh and resampleMesh keep exact corner anchors', () => {
  const quad = [
    { x: 0.1, y: 0.2 },
    { x: 0.9, y: 0.1 },
    { x: 0.85, y: 0.9 },
    { x: 0.15, y: 0.8 },
  ];
  const mesh3 = subdivideQuadToMesh(quad, 3, 3);
  assert.equal(mesh3.length, 16);
  assert.ok(Math.abs(mesh3[0].x - quad[0].x) < 1e-6);
  assert.ok(Math.abs(mesh3[3].x - quad[1].x) < 1e-6);
  assert.ok(Math.abs(mesh3[15].x - quad[2].x) < 1e-6);
  assert.ok(Math.abs(mesh3[12].x - quad[3].x) < 1e-6);

  const mesh5 = resampleMesh(mesh3, 3, 3, 5, 4);
  assert.equal(mesh5.length, 30);
});

test('computePointSnap snaps to nearby surface vertex and reports guides', () => {
  const proj = createInitialProject();
  const target = proj.surfaces[1].points[1];
  const res = computePointSnap(
    { x: target.x + 0.005, y: target.y - 0.004 },
    proj.surfaces,
    proj.surfaces[0].id,
    0,
    0.02,
    true,
    false,
    0.05,
  );
  assert.equal(res.point.x, target.x);
  assert.equal(res.point.y, target.y);
  assert.ok(res.guides.length >= 2);
});

test('all templates and shaders initialize validly and hash roundtrip preserves structure', () => {
  assert.ok(SHADER_LIBRARY.length >= 14);
  assert.ok(MAPPING_TEMPLATES.length >= 10);
  for (const tpl of MAPPING_TEMPLATES) {
    const built = tpl.createProject();
    assert.ok(built.surfaces.length > 0, `Template ${tpl.id} has surfaces`);
    assert.ok(built.sources.length > 0, `Template ${tpl.id} has sources`);
  }
  const initial = createInitialProject();
  const hash = encodeProjectToHash(initial);
  const decoded = decodeProjectFromHash(hash);
  assert.ok(decoded, 'Hash decode succeeded');
  assert.equal(decoded.surfaces.length, initial.surfaces.length);
  assert.equal(decoded.cues.length, initial.cues.length);
});

test('tessellateSmoothMesh produces smooth subdivided grid preserving exact corner anchors', () => {
  const quad = [
    { x: 0.1, y: 0.2 },
    { x: 0.9, y: 0.15 },
    { x: 0.85, y: 0.9 },
    { x: 0.15, y: 0.85 },
  ];
  const mesh = subdivideQuadToMesh(quad, 3, 3);
  const tess = tessellateSmoothMesh(mesh, 3, 3, 4);
  // 3*4 + 1 = 13 vertices per side -> 169 vertices, 12*12*2 = 288 triangles -> 864 indices
  assert.equal(tess.positions.length, 13 * 13 * 2);
  assert.equal(tess.uvs.length, 13 * 13 * 2);
  assert.equal(tess.indices.length, 12 * 12 * 6);
  // First and last vertices match TL and BR corners
  assert.ok(Math.abs(tess.positions[0] - quad[0].x) < 1e-6);
  assert.ok(Math.abs(tess.positions[1] - quad[0].y) < 1e-6);
  const last = tess.positions.length - 2;
  assert.ok(Math.abs(tess.positions[last] - quad[2].x) < 1e-6);
  assert.ok(Math.abs(tess.positions[last + 1] - quad[2].y) < 1e-6);
});

test('polygon vertex insertion/removal and canvas-matched crop work accurately', () => {
  const tri = [
    { x: 0.2, y: 0.2 },
    { x: 0.8, y: 0.2 },
    { x: 0.5, y: 0.8 },
  ];
  const quad = insertPolygonVertexAtEdge(tri, 0);
  assert.equal(quad.length, 4);
  assert.ok(Math.abs(quad[1].x - 0.5) < 1e-6);
  assert.ok(Math.abs(quad[1].y - 0.2) < 1e-6);

  const backToTri = removePolygonVertex(quad, 1);
  assert.equal(backToTri.length, 3);
  // Never removes below 3 vertices
  assert.equal(removePolygonVertex(backToTri, 0).length, 3);

  const crop = computeCanvasMatchedCrop(tri);
  assert.ok(Math.abs(crop.x - 0.2) < 1e-6);
  assert.ok(Math.abs(crop.y - 0.2) < 1e-6);
  assert.ok(Math.abs(crop.w - 0.6) < 1e-6);
  assert.ok(Math.abs(crop.h - 0.6) < 1e-6);
});

test('BpmClock calculates tapped BPM accurately and outputs normalized beat pulses', () => {
  const clock = new BpmClock();
  assert.equal(clock.tap(1000), null);
  assert.equal(clock.tap(1500), 120);
  assert.equal(clock.tap(2000), 120);

  const downbeat = clock.sample(120, 2000);
  const offbeat = clock.sample(120, 2250);
  assert.ok(downbeat.beat > 0.9);
  assert.ok(offbeat.beat < downbeat.beat);
  assert.ok(downbeat.bass >= 0 && downbeat.bass <= 1);
});

test('computeCssMatrix3d outputs valid matrix3d and simplifyFreehandStroke reduces noisy strokes', () => {
  assert.ok(SHADER_LIBRARY.length >= 20, 'Should ship at least 20 GPU shaders & textures');
  const m = computeCssMatrix3d(
    640,
    360,
    [
      { x: 0.1, y: 0.15 },
      { x: 0.9, y: 0.1 },
      { x: 0.85, y: 0.9 },
      { x: 0.12, y: 0.82 },
    ],
    1280,
    720,
  );
  assert.ok(m && m.startsWith('matrix3d(') && m.endsWith(')'));
  assert.equal(m.split(',').length, 16);

  // Dense circular stroke (80 points) simplifies cleanly below maxPoints
  const noisy = Array.from({ length: 80 }, (_, i) => {
    const a = (i / 80) * Math.PI * 2;
    return { x: 0.5 + Math.cos(a) * 0.25, y: 0.5 + Math.sin(a) * 0.25 };
  });
  const simplified = simplifyFreehandStroke(noisy, 0.012, 24);
  assert.ok(simplified.length >= 4 && simplified.length <= 24);

  const square = [
    { x: 0.2, y: 0.2 },
    { x: 0.8, y: 0.2 },
    { x: 0.8, y: 0.8 },
    { x: 0.2, y: 0.8 },
  ];
  const smooth = smoothClosedPolygon(square, 2);
  assert.equal(smooth.length, 16);
});


