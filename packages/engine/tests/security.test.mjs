import assert from 'node:assert/strict';
import test from 'node:test';
import {
  AI_SCENE_DIRECTORS,
  autoDetectDarkScreenRect,
  autoDetectRoomObjects,
  CALIBRATION_MARKER_POINTS,
  COMMUNITY_PRESETS,
  decodeProjectFromHash,
  extractObstaclesFromSurfaces,
  extractYouTubeVideoId,
  generateLocalShaderFromPrompt,
  isSafeLocalOllamaUrl,
  isSafeMediaUrl,
  mapCameraPolygonToProjector,
  MAPPING_TEMPLATES,
  MotionGestureDetector,
  parseObjMesh,
  parseProjectJson,
  REMIX_THEMES,
  SCENE_PALETTES,
  segmentObjectAtTap,
  SHADER_LIBRARY,
  solveCameraToProjectorHomography,
  tessellateBezierPolygon,
  YOUTUBE_VJ_PRESETS,
} from '../dist/index.js';

test('isSafeMediaUrl blocks XSS and unsafe URI schemes', () => {
  assert.equal(isSafeMediaUrl('javascript:alert(1)'), false);
  assert.equal(isSafeMediaUrl('vbscript:msgbox(1)'), false);
  assert.equal(isSafeMediaUrl('data:text/html,<script>alert(1)</script>'), false);
  assert.equal(isSafeMediaUrl('data:image/svg+xml;base64,PHN2Zz4='), false);
  assert.equal(isSafeMediaUrl('file:///etc/passwd'), false);

  assert.equal(isSafeMediaUrl('https://example.com/pic.png'), true);
  assert.equal(isSafeMediaUrl('http://192.168.1.5:5179/a.mp4'), true);
  assert.equal(isSafeMediaUrl('blob:https://example.com/1234'), true);
  assert.equal(isSafeMediaUrl('data:image/png;base64,iVBORw0KGgo='), true);
});

test('isSafeLocalOllamaUrl strictly enforces localhost-only anti-SSRF rules', () => {
  assert.equal(isSafeLocalOllamaUrl('http://127.0.0.1:11434'), true);
  assert.equal(isSafeLocalOllamaUrl('http://localhost:11434'), true);
  assert.equal(isSafeLocalOllamaUrl('http://[::1]:11434'), true);

  // Must block cloud metadata IPs, LAN/public hosts, and non-http schemes
  assert.equal(isSafeLocalOllamaUrl('http://169.254.169.254/latest/meta-data/'), false);
  assert.equal(isSafeLocalOllamaUrl('https://evil.example.com'), false);
  assert.equal(isSafeLocalOllamaUrl('http://192.168.1.10:11434'), false);
  assert.equal(isSafeLocalOllamaUrl('javascript:alert(1)'), false);
  assert.equal(isSafeLocalOllamaUrl('file:///etc/passwd'), false);
});

test('parseProjectJson strips unsafe URLs, clamps DoS limits, and blocks prototype pollution', () => {
  const maliciousJson = JSON.stringify({
    name: 'X'.repeat(500),
    settings: {
      resolution: { width: 999999, height: -50 },
      traceImageUrl: 'javascript:alert(1)',
      outputTestPattern: 'not-a-pattern',
      blackFloorClamp: 999,
      ollamaUrl: 'http://169.254.169.254/ssrf',
    },
    sources: [
      {
        id: 's1',
        name: 'Evil',
        type: 'image',
        mediaUrl: 'data:text/html;base64,PHNjcmlwdD4=',
      },
      {
        id: 's2',
        name: 'HugeShader',
        type: 'shader',
        customGlsl: 'A'.repeat(100_000),
      },
    ],
    surfaces: Array.from({ length: 350 }, (_, i) => ({
      id: `surf_${i}`,
      name: `S${i}`,
      type: i === 0 ? 'evil-type' : 'quad',
      meshCols: 99999,
      meshRows: -4,
      points: [
        { x: Number.NaN, y: 0.1 },
        { x: 9999, y: 0.1 },
        { x: 0.9, y: 0.9 },
        { x: 0.1, y: 0.9 },
      ],
      fx: {
        opacity: 99,
        colorA: 'not-a-hex;background:url(evil)',
      },
    })),
    cues: [
      {
        id: 'c1',
        name: 'Cue',
        surfaceOverrides: {
          ['__proto__']: { polluted: true },
          constructor: { polluted: true },
          surf_0: { opacity: 0.5 },
        },
      },
    ],
  });

  const parsed = parseProjectJson(maliciousJson);
  assert.ok(parsed);
  assert.equal(parsed.name.length, 120);
  assert.equal(parsed.settings.resolution.width, 7680);
  assert.equal(parsed.settings.resolution.height, 240);
  assert.equal(parsed.settings.traceImageUrl, null);
  assert.equal(parsed.settings.outputTestPattern, null);
  assert.equal(parsed.settings.blackFloorClamp, 0.2);
  assert.equal(parsed.settings.ollamaUrl, 'http://127.0.0.1:11434');

  assert.equal(parsed.sources[0].mediaUrl, undefined);
  assert.equal(parsed.sources[1].customGlsl.length, 32_768);

  assert.equal(parsed.surfaces.length, 200);
  assert.equal(parsed.surfaces[0].type, 'quad');
  assert.equal(parsed.surfaces[0].meshCols, 16);
  assert.equal(parsed.surfaces[0].meshRows, 1);
  assert.equal(parsed.surfaces[0].fx.opacity, 1);
  assert.equal(parsed.surfaces[0].fx.colorA, '#ff6b2b');
  assert.equal(parsed.surfaces[0].points[1].x, 3);

  assert.equal(({}).polluted, undefined);
  assert.equal(Object.prototype.hasOwnProperty.call(parsed.cues[0].surfaceOverrides, '__proto__'), false);
  assert.equal(Object.prototype.hasOwnProperty.call(parsed.cues[0].surfaceOverrides, 'constructor'), false);
  assert.equal(parsed.cues[0].surfaceOverrides.surf_0.opacity, 0.5);
});

test('decodeProjectFromHash rejects oversized hashes safely', () => {
  assert.equal(decodeProjectFromHash('A'.repeat(200_000)), null);
  assert.equal(decodeProjectFromHash('!!!invalid!!!'), null);
});

test('extractYouTubeVideoId accepts only valid YouTube video IDs and blocks phishing/XSS URLs', () => {
  assert.equal(extractYouTubeVideoId('https://www.youtube.com/watch?v=dQw4w9WgXcQ'), 'dQw4w9WgXcQ');
  assert.equal(extractYouTubeVideoId('https://youtu.be/dQw4w9WgXcQ?t=42'), 'dQw4w9WgXcQ');
  assert.equal(extractYouTubeVideoId('https://youtube.com/shorts/dQw4w9WgXcQ'), 'dQw4w9WgXcQ');
  assert.equal(extractYouTubeVideoId('https://music.youtube.com/watch?v=dQw4w9WgXcQ'), 'dQw4w9WgXcQ');
  assert.equal(extractYouTubeVideoId('4K Fireworks Show https://youtu.be/FhonpOPr6TY?si=abc123'), 'FhonpOPr6TY');
  assert.equal(extractYouTubeVideoId('dQw4w9WgXcQ'), 'dQw4w9WgXcQ');

  // Must block non-YouTube domains, XSS schemes, and malformed IDs
  assert.equal(extractYouTubeVideoId('javascript:alert(1)'), null);
  assert.equal(extractYouTubeVideoId('https://evil.com/watch?v=dQw4w9WgXcQ'), null);
  assert.equal(extractYouTubeVideoId('https://youtube.com/watch?v=short'), null);
  assert.equal(extractYouTubeVideoId('https://youtube.com/watch?v=<script>123'), null);
});

test('all 21 mapping templates, 32 GPU shaders, 6 YouTube presets, and Community Hub are valid', () => {
  assert.ok(MAPPING_TEMPLATES.length >= 21, `Expected >=21 templates, got ${MAPPING_TEMPLATES.length}`);
  assert.ok(SHADER_LIBRARY.length >= 32, `Expected >=32 shaders, got ${SHADER_LIBRARY.length}`);
  assert.ok(YOUTUBE_VJ_PRESETS.length >= 6);
  assert.ok(COMMUNITY_PRESETS.length >= 6);

  const shaderIds = new Set(SHADER_LIBRARY.map((s) => s.id));
  assert.equal(shaderIds.size, SHADER_LIBRARY.length, 'Duplicate shader IDs found');
  for (const sh of SHADER_LIBRARY) {
    assert.ok(sh.fragment.includes('fragColor'), `Shader ${sh.id} missing fragColor`);
  }

  for (const preset of YOUTUBE_VJ_PRESETS) {
    assert.equal(extractYouTubeVideoId(preset.id), preset.id, `Invalid preset YouTube ID: ${preset.id}`);
  }

  const tplIds = new Set();
  for (const tpl of MAPPING_TEMPLATES) {
    assert.ok(!tplIds.has(tpl.id), `Duplicate template ID: ${tpl.id}`);
    tplIds.add(tpl.id);
    const built = tpl.createProject();
    assert.ok(built.surfaces.length >= 1, `Template ${tpl.id} has no surfaces`);
    const srcIds = new Set(built.sources.map((s) => s.id));
    for (const s of built.surfaces) {
      assert.ok(s.points.length >= 3, `Surface ${s.name} in ${tpl.id} has <3 points`);
      if (s.type !== 'mask' && s.sourceId) {
        assert.ok(srcIds.has(s.sourceId), `Surface ${s.name} in ${tpl.id} references missing source`);
      }
    }
    for (const src of built.sources) {
      if (src.type === 'shader' && src.shaderId) {
        assert.ok(shaderIds.has(src.shaderId), `Template ${tpl.id} references unknown shader ${src.shaderId}`);
      }
    }
  }

  const paletteIds = new Set(SCENE_PALETTES.map((p) => p.id));
  for (const cp of COMMUNITY_PRESETS) {
    assert.ok(paletteIds.has(cp.paletteId), `Community preset ${cp.id} references unknown palette ${cp.paletteId}`);
    if (cp.templateId) {
      assert.ok(tplIds.has(cp.templateId), `Community preset ${cp.id} references unknown template ${cp.templateId}`);
    }
  }
});

test('parseObjMesh parses valid Wavefront .obj and rejects oversized DoS payloads', () => {
  const sampleObj = `
    v 0 0 0
    v 2 0 0
    v 2 2 0
    v 0 2 0
    f 1 2 3 4
  `;
  const mesh = parseObjMesh(sampleObj);
  assert.ok(mesh);
  assert.equal(mesh.vertices.length, 4);
  assert.equal(mesh.faces.length, 2); // quad triangulated cleanly into 2 tris

  // Oversized > 2MB payload must be rejected
  const huge = 'v 0 0 0\n'.repeat(300_000);
  assert.equal(parseObjMesh(huge), null);
});

test('tessellateBezierPolygon generates smooth closed curve subdivisions', () => {
  const quad = [
    { x: 0.2, y: 0.2 },
    { x: 0.8, y: 0.2 },
    { x: 0.8, y: 0.8 },
    { x: 0.2, y: 0.8 },
  ];
  const smooth = tessellateBezierPolygon(quad, 0.3, 6);
  assert.equal(smooth.length, 24);
  for (const p of smooth) {
    assert.ok(Number.isFinite(p.x) && Number.isFinite(p.y));
  }
});

test('generateLocalShaderFromPrompt produces valid GLSL ES 3.00 offline across all signature styles', () => {
  for (const prompt of [
    'Tron light cycle cyan grid',
    'Matrix emerald code rain',
    'Cyberpunk magenta circuit glitch',
    'Psychedelic rainbow fractal mandala',
    'Van Gogh starry night gold artwork',
    'Diwali golden rangoli pink sparkles',
  ]) {
    const res = generateLocalShaderFromPrompt(prompt);
    assert.equal(res.engine, 'local-instant');
    assert.ok(res.glsl.includes('void main()'), `Missing void main in ${prompt}`);
    assert.ok(res.glsl.includes('fragColor'), `Missing fragColor in ${prompt}`);
  }

  // Validate all 43 GPU shaders + 5 signature visual style categories + 6 AI Scene Directors
  assert.ok(SHADER_LIBRARY.length >= 43, `Expected >=43 shaders, got ${SHADER_LIBRARY.length}`);
  const shaderIds = new Set(SHADER_LIBRARY.map((s) => s.id));
  const paletteIds = new Set(SCENE_PALETTES.map((p) => p.id));
  for (const cat of ['Tron', 'Matrix', 'Cyberpunk', 'Psychedelic', 'Artwork']) {
    const count = SHADER_LIBRARY.filter((s) => s.category === cat).length;
    assert.ok(count >= 2, `Category ${cat} should have >=2 shaders, got ${count}`);
  }
  assert.ok(AI_SCENE_DIRECTORS.length >= 6);
  for (const dir of AI_SCENE_DIRECTORS) {
    assert.ok(paletteIds.has(dir.paletteId), `Director ${dir.id} references unknown palette ${dir.paletteId}`);
    assert.ok(shaderIds.has(dir.wallShader), `Director ${dir.id} references unknown wallShader ${dir.wallShader}`);
    for (const sId of dir.accentShaders) {
      assert.ok(shaderIds.has(sId), `Director ${dir.id} references unknown accentShader ${sId}`);
    }
  }

  // Validate uiTheme & GPU Post-FX sanitization clamps malicious values
  const parsed = parseProjectJson(
    JSON.stringify({
      version: 1,
      id: 'p1',
      name: 'FX Test',
      settings: { uiTheme: 'soft-aura' },
      sources: [],
      surfaces: [
        {
          id: 's1',
          name: 'Quad',
          type: 'quad',
          points: [
            { x: 0, y: 0 },
            { x: 1, y: 0 },
            { x: 1, y: 1 },
            { x: 0, y: 1 },
          ],
          fx: { kaleido: 99, glitch: 5, scanlines: -2, glow: 10, strobe: 2, invert: true },
        },
      ],
      cues: [],
    }),
  );
  assert.equal(parsed.settings.uiTheme, 'soft-aura');
  assert.equal(parsed.surfaces[0].fx.kaleido, 12);
  assert.equal(parsed.surfaces[0].fx.glitch, 1);
  assert.equal(parsed.surfaces[0].fx.scanlines, 0);
  assert.equal(parsed.surfaces[0].fx.glow, 1.5);
  assert.equal(parsed.surfaces[0].fx.strobe, 1);
  assert.equal(parsed.surfaces[0].fx.invert, true);
});

test('Spatial homography, 1-tap segmentation, dark TV detector & gesture tracker work accurately', () => {
  const camCorners = [
    { x: 0.2, y: 0.2 },
    { x: 0.85, y: 0.25 },
    { x: 0.8, y: 0.82 },
    { x: 0.15, y: 0.78 },
  ];
  const H = solveCameraToProjectorHomography(camCorners);
  assert.ok(H);
  const mapped = mapCameraPolygonToProjector(camCorners, H);
  for (let i = 0; i < 4; i++) {
    assert.ok(Math.abs(mapped[i].x - CALIBRATION_MARKER_POINTS[i].x) < 0.01);
    assert.ok(Math.abs(mapped[i].y - CALIBRATION_MARKER_POINTS[i].y) < 0.01);
  }

  // Synthetic 64x64 bright wall with a dark TV rectangle in the middle (x: 20..44, y: 20..44)
  const w = 64;
  const h = 64;
  const rgba = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const idx = (y * w + x) * 4;
      const inBox = x >= 20 && x <= 44 && y >= 20 && y <= 44;
      rgba[idx] = inBox ? 10 : 210;
      rgba[idx + 1] = inBox ? 10 : 210;
      rgba[idx + 2] = inBox ? 10 : 210;
      rgba[idx + 3] = 255;
    }
  }

  const tvRect = autoDetectDarkScreenRect(rgba, w, h);
  assert.ok(tvRect && tvRect.length === 4);
  assert.ok(tvRect[0].x > 0.25 && tvRect[0].x < 0.36);
  assert.ok(tvRect[1].x > 0.64 && tvRect[1].x < 0.75);

  const tappedPoly = segmentObjectAtTap(rgba, w, h, 0.5, 0.5, 30);
  assert.ok(tappedPoly.length >= 3);

  // Gesture detector burst test
  const det = new MotionGestureDetector();
  const darkFrame = new Uint8ClampedArray(32 * 24 * 4);
  const brightFrame = new Uint8ClampedArray(32 * 24 * 4).fill(240);
  det.processFrame(darkFrame, 32, 24, 1000);
  const res = det.processFrame(brightFrame, 32, 24, 2500);
  assert.equal(res.gesture, 'burst');
  assert.ok(res.motionIntensity > 0.8);
});

test('autoDetectRoomObjects detects TV, frame & circular clock simultaneously and REMIX_THEMES are valid', () => {
  const w = 160;
  const h = 90;
  const rgba = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      // Warm light wall background
      let r = 215, g = 208, b = 198;
      // Dark TV screen in center (52..108, 24..56)
      if (x >= 52 && x <= 108 && y >= 24 && y <= 56) {
        r = 16; g = 18; b = 22;
      }
      // Left blue framed poster (14..38, 20..58)
      else if (x >= 14 && x <= 38 && y >= 20 && y <= 58) {
        r = 40; g = 75; b = 125;
      }
      // Right circular brown clock centered at (134, 38) radius 13
      else if (Math.hypot(x - 134, y - 38) <= 13) {
        r = 92; g = 60; b = 40;
      }
      rgba[i] = r; rgba[i + 1] = g; rgba[i + 2] = b; rgba[i + 3] = 255;
    }
  }

  const objects = autoDetectRoomObjects(rgba, w, h, 55);
  assert.ok(objects.length >= 3, `Expected >=3 detected objects, got ${objects.length}`);
  assert.ok(objects.some((o) => o.kind === 'tv-screen' && o.role === 'mask'), 'Should detect TV as blackout mask');
  assert.ok(objects.some((o) => o.kind === 'frame'), 'Should detect rectangular frame');
  assert.ok(objects.some((o) => o.kind === 'circle'), 'Should detect circular clock');

  const shaderIds = new Set(SHADER_LIBRARY.map((s) => s.id));
  const palIds = new Set(SCENE_PALETTES.map((p) => p.id));
  assert.ok(REMIX_THEMES.length >= 6);
  for (const theme of REMIX_THEMES) {
    assert.ok(palIds.has(theme.paletteId), `Theme ${theme.id} references unknown palette ${theme.paletteId}`);
    assert.ok(shaderIds.has(theme.wallShader), `Theme ${theme.id} references unknown wall shader ${theme.wallShader}`);
    for (const sh of theme.objectShaders) {
      assert.ok(shaderIds.has(sh), `Theme ${theme.id} references unknown object shader ${sh}`);
    }
  }

  // Living Physics obstacle extraction skips full-wall backdrop and includes TV mask
  const obs = extractObstaclesFromSurfaces(
    [
      {
        id: 'wall',
        visible: true,
        points: [{ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 1, y: 1 }, { x: 0, y: 1 }],
      },
      {
        id: 'tv',
        visible: true,
        points: [{ x: 0.3, y: 0.25 }, { x: 0.7, y: 0.25 }, { x: 0.7, y: 0.65 }, { x: 0.3, y: 0.65 }],
      },
    ],
    'phys',
  );
  assert.equal(obs.length, 1);
  assert.ok(Math.abs(obs[0].minY - 0.25) < 0.001);
});



