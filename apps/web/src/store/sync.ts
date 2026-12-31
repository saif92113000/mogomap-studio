import type { Project, SyncMessage, SyncRole } from '@mogomap/engine';

export interface DesktopDisplayInfo {
  id: number;
  label: string;
  bounds: { x: number; y: number; width: number; height: number };
  isPrimary: boolean;
  isExternal: boolean;
}

export interface DesktopServerInfo {
  running: boolean;
  port: number;
  lanUrls: string[];
  wsUrl: string;
  outputUrl: string;
}

export interface MoGoMapDesktopAPI {
  getDisplays: () => Promise<DesktopDisplayInfo[]>;
  openOutputOnDisplay: (displayId: number) => Promise<{ ok: boolean }>;
  closeOutputWindow: () => Promise<void>;
  getServerInfo: () => Promise<DesktopServerInfo>;
  isOutputOpen: () => Promise<boolean>;
}

declare global {
  interface Window {
    mogomapDesktop?: MoGoMapDesktopAPI;
  }
}

export interface SyncStatus {
  wsConnected: boolean;
  wsUrl: string | null;
  peers: number;
  outputs: number;
  controllers: number;
}

type MessageHandler = (msg: SyncMessage) => void;
type StatusHandler = (status: SyncStatus) => void;

const CHANNEL_NAME = 'mogomap-sync-v1';

/**
 * Dual-transport real-time sync client:
 * 1) BroadcastChannel (0ms same-device browser tabs / Electron windows)
 * 2) WebSocket LAN Relay (wireless iPhone 16 Pro Max <-> Windows 11 <-> MoGo 4 Laser Google TV)
 */
export class SyncClient {
  readonly clientId: string;
  readonly role: SyncRole;
  private bc: BroadcastChannel | null = null;
  private ws: WebSocket | null = null;
  private reconnectTimer: number | null = null;
  private handlers = new Set<MessageHandler>();
  private statusHandlers = new Set<StatusHandler>();
  private disposed = false;
  private wsUrl: string | null = null;
  private status: SyncStatus = {
    wsConnected: false,
    wsUrl: null,
    peers: 0,
    outputs: 0,
    controllers: 0,
  };

  constructor(role: SyncRole, wsUrl?: string | null) {
    this.role = role;
    this.clientId = `${role}_${Math.random().toString(36).slice(2, 9)}`;

    if (typeof BroadcastChannel !== 'undefined') {
      this.bc = new BroadcastChannel(CHANNEL_NAME);
      this.bc.onmessage = (ev) => {
        const msg = ev.data as SyncMessage;
        if (msg && ('senderId' in msg ? msg.senderId !== this.clientId : true)) {
          this.emit(msg);
        }
      };
    }

    // Auto-connect to /ws when served from MoGoMap LAN server (Electron or CLI) or query param ?ws=...
    const autoUrl = this.detectWsUrl(wsUrl);
    if (autoUrl) {
      this.connectWebSocket(autoUrl);
    }
  }

  private detectWsUrl(override?: string | null): string | null {
    if (override) return override;
    if (typeof window === 'undefined') return null;
    const params = new URLSearchParams(window.location.search);
    const paramWs = params.get('ws');
    if (paramWs) return paramWs;
    // If served over http/https from the built-in LAN server (not Vite dev server on :5173 unless overridden)
    const { protocol, host, port } = window.location;
    if ((protocol === 'http:' || protocol === 'https:') && port !== '5173' && !host.endsWith('github.io')) {
      const wsProto = protocol === 'https:' ? 'wss:' : 'ws:';
      return `${wsProto}//${host}/ws`;
    }
    return null;
  }

  connectWebSocket(url: string): void {
    this.wsUrl = url;
    if (this.reconnectTimer) {
      window.clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    try {
      this.ws?.close();
    } catch {
      /* noop */
    }
    this.updateStatus({ wsUrl: url, wsConnected: false });

    try {
      const ws = new WebSocket(url);
      this.ws = ws;

      ws.onopen = () => {
        this.updateStatus({ wsConnected: true, wsUrl: url });
        const deviceName = /iPhone/i.test(navigator.userAgent)
          ? 'iPhone 16 Pro Max'
          : /Android|SmartTV|GoogleTV/i.test(navigator.userAgent)
            ? 'MoGo 4 Laser (TV)'
            : 'Studio Browser';
        this.send({ type: 'hello', role: this.role, deviceName, clientId: this.clientId });
        if (this.role === 'output') {
          this.send({ type: 'state:request', clientId: this.clientId });
        }
      };

      ws.onmessage = (ev) => {
        try {
          const msg = JSON.parse(String(ev.data)) as SyncMessage;
          if (msg.type === 'peers') {
            this.updateStatus({
              peers: msg.count,
              outputs: msg.outputs,
              controllers: msg.controllers,
            });
          }
          if ('senderId' in msg && msg.senderId === this.clientId) return;
          this.emit(msg);
        } catch {
          /* ignore malformed frames */
        }
      };

      ws.onclose = () => {
        this.updateStatus({ wsConnected: false });
        if (!this.disposed && this.wsUrl) {
          this.reconnectTimer = window.setTimeout(() => {
            if (!this.disposed && this.wsUrl) this.connectWebSocket(this.wsUrl);
          }, 2500);
        }
      };

      ws.onerror = () => {
        // Closed handler triggers reconnect silently
      };
    } catch {
      this.updateStatus({ wsConnected: false });
    }
  }

  disconnectWebSocket(): void {
    this.wsUrl = null;
    if (this.reconnectTimer) {
      window.clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    try {
      this.ws?.close();
    } catch {
      /* noop */
    }
    this.ws = null;
    this.updateStatus({ wsConnected: false, wsUrl: null, peers: 0, outputs: 0, controllers: 0 });
  }

  send(msg: SyncMessage): void {
    try {
      this.bc?.postMessage(msg);
    } catch {
      /* ignore clone errors */
    }
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      try {
        this.ws.send(JSON.stringify(msg));
      } catch {
        /* noop */
      }
    }
  }

  broadcastProject(project: Project): void {
    this.send({
      type: 'state:full',
      project,
      senderId: this.clientId,
      timestamp: Date.now(),
    });
  }

  onMessage(handler: MessageHandler): () => void {
    this.handlers.add(handler);
    return () => this.handlers.delete(handler);
  }

  onStatus(handler: StatusHandler): () => void {
    this.statusHandlers.add(handler);
    handler(this.status);
    return () => this.statusHandlers.delete(handler);
  }

  getStatus(): SyncStatus {
    return this.status;
  }

  private emit(msg: SyncMessage): void {
    this.handlers.forEach((h) => h(msg));
  }

  private updateStatus(partial: Partial<SyncStatus>): void {
    this.status = { ...this.status, ...partial };
    this.statusHandlers.forEach((h) => h(this.status));
  }

  dispose(): void {
    this.disposed = true;
    this.disconnectWebSocket();
    try {
      this.bc?.close();
    } catch {
      /* noop */
    }
  }
}
