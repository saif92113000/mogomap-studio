import assert from 'node:assert/strict';
import test from 'node:test';
import {
  decodeProjectFromHash,
  extractYouTubeVideoId,
  isSafeMediaUrl,
  MAPPING_TEMPLATES,
  parseProjectJson,
  SHADER_LIBRARY,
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

test('parseProjectJson strips unsafe URLs, clamps DoS limits, and blocks prototype pollution', () => {
  const maliciousJson = JSON.stringify({
    name: 'X'.repeat(500),
    settings: {
      resolution: { width: 999999, height: -50 },
      traceImageUrl: 'javascript:alert(1)',
      outputTestPattern: 'not-a-pattern',
      blackFloorClamp: 999,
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

test('all 21 mapping templates, 32 GPU shaders, and 6 YouTube presets are valid and unique', () => {
  assert.ok(MAPPING_TEMPLATES.length >= 21, `Expected >=21 templates, got ${MAPPING_TEMPLATES.length}`);
  assert.ok(SHADER_LIBRARY.length >= 32, `Expected >=32 shaders, got ${SHADER_LIBRARY.length}`);
  assert.ok(YOUTUBE_VJ_PRESETS.length >= 6);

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
});

