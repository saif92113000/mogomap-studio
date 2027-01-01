import http from 'http';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { WebSocketServer, WebSocket } from 'ws';

const MIME_TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.mp4': 'video/mp4',
  '.webm': 'video/webm',
};

interface PeerMeta {
  ws: WebSocket;
  role: 'controller' | 'output' | 'studio';
  deviceName: string;
  clientId: string;
}

export interface LanServerHandle {
  port: number;
  lanUrls: string[];
  wsUrl: string;
  outputUrl: string;
  close: () => Promise<void>;
}

function getLanIpv4Addresses(): string[] {
  const nets = os.networkInterfaces();
  const out: string[] = [];
  for (const name of Object.keys(nets)) {
    for (const info of nets[name] ?? []) {
      if (info.family === 'IPv4' && !info.internal) {
        out.push(info.address);
      }
    }
  }
  return out.length > 0 ? out : ['127.0.0.1'];
}

const ALLOWED_ROLES = new Set(['controller', 'output', 'studio']);
const ALLOWED_MSG_TYPES = new Set([
  'hello',
  'state:request',
  'state:full',
  'state:settings',
  'state:surface',
  'cmd:trigger-cue',
  'cmd:blackout',
  'cmd:flash',
  'cmd:brightness',
  'cmd:ping',
  'cmd:pong',
]);
const MAX_PEERS = 32;
const MAX_WS_PAYLOAD = 2 * 1024 * 1024; // 2 MB

const SECURITY_HEADERS: Record<string, string> = {
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'SAMEORIGIN',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  'Cross-Origin-Resource-Policy': 'same-origin',
  'Permissions-Policy': 'camera=(self), microphone=(self), display-capture=(self), fullscreen=*',
};

export function startLanServer(staticDir: string, preferredPort = 5179): Promise<LanServerHandle> {
  return new Promise((resolve, reject) => {
    const resolvedDir = path.resolve(staticDir);
    const peers = new Set<PeerMeta>();
    let lastFullStateMsg: string | null = null;

    const server = http.createServer((req, res) => {
      if (req.method !== 'GET' && req.method !== 'HEAD') {
        res.writeHead(405, { ...SECURITY_HEADERS, 'Content-Type': 'text/plain' });
        res.end('Method Not Allowed');
        return;
      }

      const rawPath = (req.url ?? '/').split('?')[0];
      let decodedPath: string;
      try {
        decodedPath = decodeURIComponent(rawPath);
      } catch {
        res.writeHead(400, { ...SECURITY_HEADERS, 'Content-Type': 'text/plain' });
        res.end('Bad Request');
        return;
      }
      if (decodedPath.includes('\0')) {
        res.writeHead(400, { ...SECURITY_HEADERS, 'Content-Type': 'text/plain' });
        res.end('Bad Request');
        return;
      }

      // Health / LAN info endpoint
      if (decodedPath === '/api/info') {
        const addr = server.address();
        const port = typeof addr === 'object' && addr ? addr.port : preferredPort;
        const ips = getLanIpv4Addresses();
        res.writeHead(200, { ...SECURITY_HEADERS, 'Content-Type': 'application/json' });
        res.end(
          JSON.stringify({
            ok: true,
            port,
            lanUrls: ips.map((ip) => `http://${ip}:${port}`),
            peers: peers.size,
          }),
        );
        return;
      }

      // Lightweight local OSC/Webhook trigger (e.g., TouchOSC, iPhone Shortcuts, Stream Deck on home Wi-Fi)
      if (decodedPath === '/api/osc') {
        const parsedUrl = new URL(req.url ?? '/api/osc', 'http://localhost');
        const cmd = parsedUrl.searchParams.get('cmd') ?? '';
        const val = parsedUrl.searchParams.get('val') ?? '';
        let relay: Record<string, unknown> | null = null;
        if (cmd === 'blackout') {
          relay = { type: 'cmd:blackout', value: val === '1' || val === 'true', senderId: 'osc' };
        } else if (cmd === 'flash') {
          relay = { type: 'cmd:flash', value: val === '1' || val === 'true', senderId: 'osc' };
        } else if (cmd === 'brightness') {
          const n = Number(val);
          if (Number.isFinite(n)) {
            relay = { type: 'cmd:brightness', value: Math.max(0.1, Math.min(1.5, n)), senderId: 'osc' };
          }
        } else if (cmd === 'cue' && val.length > 0 && val.length <= 80) {
          relay = { type: 'cmd:trigger-cue', cueId: val, senderId: 'osc' };
        }
        if (!relay) {
          res.writeHead(400, { ...SECURITY_HEADERS, 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ ok: false, error: 'Invalid OSC command (use cmd=blackout|flash|brightness|cue)' }));
          return;
        }
        const payload = JSON.stringify(relay);
        for (const peer of peers) {
          if (peer.ws.readyState === WebSocket.OPEN) {
            peer.ws.send(payload);
          }
        }
        res.writeHead(200, { ...SECURITY_HEADERS, 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ ok: true, relayed: peers.size, cmd }));
        return;
      }

      // Strict path-traversal safe resolution (prevents sibling-prefix bypass like /dist2)
      const relRequest = decodedPath === '/' ? 'index.html' : decodedPath.replace(/^\/+/, '');
      let filePath = path.resolve(resolvedDir, relRequest);
      const rel = path.relative(resolvedDir, filePath);
      if (rel.startsWith('..') || path.isAbsolute(rel)) {
        res.writeHead(403, { ...SECURITY_HEADERS, 'Content-Type': 'text/plain' });
        res.end('Forbidden');
        return;
      }
      if (!fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
        filePath = path.join(resolvedDir, 'index.html');
      }
      if (!fs.existsSync(filePath)) {
        res.writeHead(404, { ...SECURITY_HEADERS, 'Content-Type': 'text/plain' });
        res.end('Web build not found. Run: npm run build:web');
        return;
      }

      const ext = path.extname(filePath).toLowerCase();
      res.writeHead(200, {
        ...SECURITY_HEADERS,
        'Content-Type': MIME_TYPES[ext] ?? 'application/octet-stream',
        'Cache-Control': ext === '.html' || ext === '.js' ? 'no-cache' : 'public, max-age=3600',
      });
      if (req.method === 'HEAD') {
        res.end();
      } else {
        fs.createReadStream(filePath).pipe(res);
      }
    });

    const wss = new WebSocketServer({ server, path: '/ws', maxPayload: MAX_WS_PAYLOAD });

    const broadcastPeers = () => {
      let outputs = 0;
      let controllers = 0;
      for (const p of peers) {
        if (p.role === 'output') outputs++;
        else controllers++;
      }
      const payload = JSON.stringify({
        type: 'peers',
        count: peers.size,
        outputs,
        controllers,
      });
      for (const p of peers) {
        if (p.ws.readyState === WebSocket.OPEN) {
          p.ws.send(payload);
        }
      }
    };

    wss.on('connection', (ws) => {
      if (peers.size >= MAX_PEERS) {
        ws.close(1013, 'Server full');
        return;
      }
      const meta: PeerMeta = { ws, role: 'controller', deviceName: 'Client', clientId: '' };
      peers.add(meta);

      // Immediately push latest cached scene so newly opened Google TV / HDMI window renders at once
      if (lastFullStateMsg) {
        ws.send(lastFullStateMsg);
      }
      broadcastPeers();

      ws.on('message', (raw) => {
        const text = raw.toString();
        if (text.length > MAX_WS_PAYLOAD) return;
        let msg: Record<string, unknown>;
        try {
          const parsed: unknown = JSON.parse(text);
          if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return;
          msg = parsed as Record<string, unknown>;
        } catch {
          return;
        }

        const msgType = typeof msg.type === 'string' ? msg.type : '';
        if (!ALLOWED_MSG_TYPES.has(msgType)) return;

        if (msgType === 'hello') {
          if (typeof msg.role === 'string' && ALLOWED_ROLES.has(msg.role)) {
            meta.role = msg.role as PeerMeta['role'];
          }
          if (typeof msg.deviceName === 'string') meta.deviceName = msg.deviceName.slice(0, 80);
          if (typeof msg.clientId === 'string') meta.clientId = msg.clientId.slice(0, 80);
          broadcastPeers();
          return;
        }
        if (msgType === 'state:full') {
          lastFullStateMsg = text;
        }
        if (msgType === 'state:request' && lastFullStateMsg) {
          ws.send(lastFullStateMsg);
          return;
        }
        // Broadcast to all other connected devices
        for (const p of peers) {
          if (p.ws !== ws && p.ws.readyState === WebSocket.OPEN) {
            p.ws.send(text);
          }
        }
      });

      ws.on('close', () => {
        peers.delete(meta);
        broadcastPeers();
      });

      ws.on('error', () => {
        peers.delete(meta);
        broadcastPeers();
      });
    });

    const onError = (err: NodeJS.ErrnoException) => {
      if (err.code === 'EADDRINUSE' && preferredPort !== 0) {
        server.listen(0, '0.0.0.0');
      } else {
        reject(err);
      }
    };
    server.once('error', onError);

    server.listen(preferredPort, '0.0.0.0', () => {
      server.removeListener('error', onError);
      const addr = server.address();
      const port = typeof addr === 'object' && addr ? addr.port : preferredPort;
      const ips = getLanIpv4Addresses();
      const lanUrls = ips.map((ip) => `http://${ip}:${port}`);
      resolve({
        port,
        lanUrls,
        wsUrl: `ws://${ips[0]}:${port}/ws`,
        outputUrl: `${lanUrls[0]}/?mode=output`,
        close: () =>
          new Promise<void>((resClose) => {
            wss.close(() => {
              server.close(() => resClose());
            });
          }),
      });
    });
  });
}
