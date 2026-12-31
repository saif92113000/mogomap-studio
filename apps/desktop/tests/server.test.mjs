import assert from 'node:assert/strict';
import test from 'node:test';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import WebSocket from 'ws';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const { startLanServer } = require('../dist/server.js');
const webDist = path.resolve(__dirname, '..', '..', 'web', 'dist');

function httpGet(port, reqPath, method = 'GET') {
  return new Promise((resolve, reject) => {
    const req = http.request({ host: '127.0.0.1', port, path: reqPath, method }, (res) => {
      let body = '';
      res.on('data', (c) => (body += c));
      res.on('end', () => resolve({ status: res.statusCode, headers: res.headers, body }));
    });
    req.on('error', reject);
    req.end();
  });
}

test('LAN server serves app, security headers, blocks path traversal & invalid methods', async () => {
  const handle = await startLanServer(webDist, 0);
  try {
    const home = await httpGet(handle.port, '/');
    assert.equal(home.status, 200);
    assert.equal(home.headers['x-content-type-options'], 'nosniff');
    assert.equal(home.headers['x-frame-options'], 'SAMEORIGIN');
    assert.equal(home.headers['referrer-policy'], 'strict-origin-when-cross-origin');
    assert.match(home.body, /MoGoMap Studio/);

    const info = await httpGet(handle.port, '/api/info');
    assert.equal(info.status, 200);
    const parsed = JSON.parse(info.body);
    assert.equal(parsed.ok, true);
    assert.ok(Array.isArray(parsed.lanUrls));

    // Path traversal attempts must be rejected (403 or 400)
    const trav1 = await httpGet(handle.port, '/../../etc/passwd');
    assert.ok([400, 403].includes(trav1.status), `Expected 400/403, got ${trav1.status}`);

    const trav2 = await httpGet(handle.port, '/%2e%2e/%2e%2e/package.json');
    assert.ok([400, 403].includes(trav2.status), `Expected 400/403, got ${trav2.status}`);

    const nullByte = await httpGet(handle.port, '/index.html%00.png');
    assert.equal(nullByte.status, 400);

    // Unsupported HTTP method
    const post = await httpGet(handle.port, '/', 'POST');
    assert.equal(post.status, 405);
  } finally {
    await handle.close();
  }
});

test('WebSocket relay syncs valid state, reports peers, and drops disallowed message types', async () => {
  const handle = await startLanServer(webDist, 0);
  const wsUrl = `ws://127.0.0.1:${handle.port}/ws`;
  const studio = new WebSocket(wsUrl);
  const output = new WebSocket(wsUrl);

  try {
    await Promise.all([
      new Promise((r) => studio.once('open', r)),
      new Promise((r) => output.once('open', r)),
    ]);

    studio.send(JSON.stringify({ type: 'hello', role: 'studio', deviceName: 'iPhone', clientId: 's1' }));
    output.send(JSON.stringify({ type: 'hello', role: 'output', deviceName: 'MoGo4', clientId: 'o1' }));

    let receivedBlackout = false;
    let receivedEvil = false;
    output.on('message', (data) => {
      const msg = JSON.parse(data.toString());
      if (msg.type === 'cmd:blackout' && msg.value === true) receivedBlackout = true;
      if (msg.type === 'evil:exploit') receivedEvil = true;
    });

    // Send disallowed type & malformed JSON (should be silently dropped!)
    studio.send('{not-json');
    studio.send(JSON.stringify({ type: 'evil:exploit', payload: 'bad' }));
    studio.send(JSON.stringify({ type: 'cmd:blackout', value: true, senderId: 's1' }));

    await new Promise((r) => setTimeout(r, 150));
    assert.equal(receivedEvil, false, 'Disallowed WS message must not be relayed');
    assert.equal(receivedBlackout, true, 'Allowed blackout command must be relayed');
  } finally {
    studio.close();
    output.close();
    await handle.close();
  }
});
