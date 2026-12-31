import assert from 'node:assert/strict';
import test from 'node:test';
import {
  decodeProjectFromHash,
  extractYouTubeVideoId,
  isSafeMediaUrl,
  parseProjectJson,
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
  assert.equal(extractYouTubeVideoId('dQw4w9WgXcQ'), 'dQw4w9WgXcQ');

  // Must block non-YouTube domains, XSS schemes, and malformed IDs
  assert.equal(extractYouTubeVideoId('javascript:alert(1)'), null);
  assert.equal(extractYouTubeVideoId('https://evil.com/watch?v=dQw4w9WgXcQ'), null);
  assert.equal(extractYouTubeVideoId('https://youtube.com/watch?v=short'), null);
  assert.equal(extractYouTubeVideoId('https://youtube.com/watch?v=<script>123'), null);
});

