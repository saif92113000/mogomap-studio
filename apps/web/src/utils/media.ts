import type { Source } from '@mogomap/engine';

const DB_NAME = 'mogomap_media_v1';
const STORE_NAME = 'files';

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => {
      if (!req.result.objectStoreNames.contains(STORE_NAME)) {
        req.result.createObjectStore(STORE_NAME);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function saveMediaBlob(key: string, blob: Blob): Promise<void> {
  try {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).put(blob, key);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // IndexedDB unavailable in private browsing; memory-only fallback still works
  }
}

export async function loadMediaBlob(key: string): Promise<Blob | null> {
  try {
    const db = await openDb();
    return await new Promise<Blob | null>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const req = tx.objectStore(STORE_NAME).get(key);
      req.onsuccess = () => resolve((req.result as Blob) ?? null);
      req.onerror = () => reject(req.error);
    });
  } catch {
    return null;
  }
}

export async function clearAllMediaBlobs(): Promise<void> {
  try {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).clear();
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    /* noop */
  }
}

/** Manages live HTMLImageElement / HTMLVideoElement instances mapped by source.id */
export class MediaManager {
  private elements = new Map<string, HTMLImageElement | HTMLVideoElement>();
  private loading = new Set<string>();
  private streams = new Map<string, MediaStream>();

  getElement(sourceId: string): HTMLImageElement | HTMLVideoElement | null {
    return this.elements.get(sourceId) ?? null;
  }

  syncSources(sources: Source[]): void {
    const activeIds = new Set(sources.map((s) => s.id));
    for (const [id, el] of this.elements.entries()) {
      if (!activeIds.has(id)) {
        this.disposeSource(id);
      } else if (el instanceof HTMLVideoElement) {
        const src = sources.find((s) => s.id === id);
        if (src) {
          el.muted = src.muted !== false;
          el.loop = src.loop !== false;
          el.playbackRate = src.playbackRate ?? 1;
          if (src.paused && !el.paused) el.pause();
          if (!src.paused && el.paused && el.readyState >= 2) {
            void el.play().catch(() => {});
          }
        }
      }
    }

    for (const src of sources) {
      if (src.type !== 'image' && src.type !== 'video') continue;
      if (this.elements.has(src.id) || this.loading.has(src.id)) continue;

      if (src.mediaUrl) {
        this.mountUrl(src, src.mediaUrl);
      } else if (src.mediaKey) {
        this.loading.add(src.id);
        void loadMediaBlob(src.mediaKey).then((blob) => {
          this.loading.delete(src.id);
          if (!blob) return;
          const url = URL.createObjectURL(blob);
          this.mountUrl(src, url);
        });
      }
    }
  }

  private mountUrl(src: Source, url: string): void {
    if (src.type === 'image') {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.src = url;
      this.elements.set(src.id, img);
    } else if (src.type === 'video') {
      const video = document.createElement('video');
      video.src = url;
      video.crossOrigin = 'anonymous';
      video.playsInline = true;
      video.muted = src.muted !== false;
      video.loop = src.loop !== false;
      video.playbackRate = src.playbackRate ?? 1;
      video.autoplay = true;
      video.setAttribute('webkit-playsinline', 'true');
      void video.play().catch(() => {});
      this.elements.set(src.id, video);
    }
  }

  async attachCamera(sourceId: string, facingMode: 'user' | 'environment' = 'environment'): Promise<{ ok: boolean; error?: string }> {
    try {
      this.disposeSource(sourceId);
      if (!navigator.mediaDevices?.getUserMedia) {
        return { ok: false, error: 'Camera requires HTTPS or localhost.' };
      }
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode, width: { ideal: 1280 }, height: { ideal: 720 } },
        audio: false,
      });
      const video = document.createElement('video');
      video.srcObject = stream;
      video.playsInline = true;
      video.muted = true;
      video.setAttribute('webkit-playsinline', 'true');
      await video.play();
      this.streams.set(sourceId, stream);
      this.elements.set(sourceId, video);
      return { ok: true };
    } catch (err) {
      return { ok: false, error: err instanceof Error ? err.message : 'Camera permission denied.' };
    }
  }

  async attachScreen(sourceId: string): Promise<{ ok: boolean; error?: string }> {
    try {
      this.disposeSource(sourceId);
      if (!navigator.mediaDevices?.getDisplayMedia) {
        return { ok: false, error: 'Screen capture is supported on desktop browsers.' };
      }
      const stream = await navigator.mediaDevices.getDisplayMedia({
        video: { frameRate: 30 },
        audio: false,
      });
      const video = document.createElement('video');
      video.srcObject = stream;
      video.playsInline = true;
      video.muted = true;
      await video.play();
      this.streams.set(sourceId, stream);
      this.elements.set(sourceId, video);
      return { ok: true };
    } catch (err) {
      return { ok: false, error: err instanceof Error ? err.message : 'Screen capture cancelled.' };
    }
  }

  disposeSource(sourceId: string): void {
    const stream = this.streams.get(sourceId);
    if (stream) {
      stream.getTracks().forEach((t) => t.stop());
      this.streams.delete(sourceId);
    }
    const el = this.elements.get(sourceId);
    if (el instanceof HTMLVideoElement) {
      el.pause();
      el.srcObject = null;
    }
    this.elements.delete(sourceId);
  }

  disposeAll(): void {
    for (const id of Array.from(this.elements.keys())) {
      this.disposeSource(id);
    }
  }
}
