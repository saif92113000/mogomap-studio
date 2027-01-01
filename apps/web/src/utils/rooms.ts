import {
  parseProjectJson,
  serializeProjectToJson,
  uid,
  type Project,
  type SavedRoomSlot,
} from '@mogomap/engine';

const ROOMS_STORAGE_KEY = 'mogomap_saved_rooms_v1';
const MAX_SAVED_ROOMS = 16;

function safeReadRooms(): SavedRoomSlot[] {
  try {
    const raw = window.localStorage.getItem(ROOMS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .slice(0, MAX_SAVED_ROOMS)
      .filter(
        (r): r is SavedRoomSlot =>
          Boolean(r) &&
          typeof r.id === 'string' &&
          typeof r.name === 'string' &&
          typeof r.projectJson === 'string',
      );
  } catch {
    return [];
  }
}

function safeWriteRooms(rooms: SavedRoomSlot[]): boolean {
  try {
    window.localStorage.setItem(ROOMS_STORAGE_KEY, JSON.stringify(rooms.slice(0, MAX_SAVED_ROOMS)));
    return true;
  } catch {
    // Quota fallback: strip thumbnails and retry so room mappings always persist on iPhone Safari
    try {
      const compact = rooms.slice(0, MAX_SAVED_ROOMS).map((r) => ({ ...r, thumbnailDataUrl: undefined }));
      window.localStorage.setItem(ROOMS_STORAGE_KEY, JSON.stringify(compact));
      return true;
    } catch {
      return false;
    }
  }
}

export function listSavedRooms(): SavedRoomSlot[] {
  return safeReadRooms().sort((a, b) => b.savedAt - a.savedAt);
}

export function saveRoomSlot(name: string, project: Project, thumbnailDataUrl?: string): SavedRoomSlot[] {
  const rooms = safeReadRooms();
  const cleanName = name.trim().slice(0, 64) || project.name || `Room ${rooms.length + 1}`;
  const slot: SavedRoomSlot = {
    id: uid('room'),
    name: cleanName,
    savedAt: Date.now(),
    surfaceCount: project.surfaces.length,
    thumbnailDataUrl: thumbnailDataUrl?.startsWith('data:image/') ? thumbnailDataUrl : undefined,
    projectJson: serializeProjectToJson({ ...project, name: cleanName }),
  };
  const next = [slot, ...rooms].slice(0, MAX_SAVED_ROOMS);
  safeWriteRooms(next);
  return next;
}

export function updateRoomSlot(id: string, project: Project, thumbnailDataUrl?: string): SavedRoomSlot[] {
  const rooms = safeReadRooms();
  const next = rooms.map((r) =>
    r.id === id
      ? {
          ...r,
          savedAt: Date.now(),
          surfaceCount: project.surfaces.length,
          thumbnailDataUrl: thumbnailDataUrl?.startsWith('data:image/') ? thumbnailDataUrl : r.thumbnailDataUrl,
          projectJson: serializeProjectToJson({ ...project, name: r.name }),
        }
      : r,
  );
  safeWriteRooms(next);
  return next.sort((a, b) => b.savedAt - a.savedAt);
}

export function renameRoomSlot(id: string, newName: string): SavedRoomSlot[] {
  const clean = newName.trim().slice(0, 64);
  if (!clean) return listSavedRooms();
  const rooms = safeReadRooms();
  const next = rooms.map((r) => (r.id === id ? { ...r, name: clean } : r));
  safeWriteRooms(next);
  return next.sort((a, b) => b.savedAt - a.savedAt);
}

export function deleteRoomSlot(id: string): SavedRoomSlot[] {
  const next = safeReadRooms().filter((r) => r.id !== id);
  safeWriteRooms(next);
  return next.sort((a, b) => b.savedAt - a.savedAt);
}

export function parseSavedRoomProject(slot: SavedRoomSlot): Project | null {
  return parseProjectJson(slot.projectJson);
}

/** Capture a lightweight 160x90 JPEG thumbnail from the live WebGL stage canvas if available */
export function captureStageThumbnail(): string | undefined {
  try {
    const srcCanvas = document.querySelector<HTMLCanvasElement>('canvas.stage-webgl');
    if (!srcCanvas || srcCanvas.width === 0 || srcCanvas.height === 0) return undefined;
    const thumb = document.createElement('canvas');
    thumb.width = 160;
    thumb.height = 90;
    const ctx = thumb.getContext('2d');
    if (!ctx) return undefined;
    ctx.fillStyle = '#000';
    ctx.fillRect(0, 0, 160, 90);
    ctx.drawImage(srcCanvas, 0, 0, 160, 90);
    return thumb.toDataURL('image/jpeg', 0.65);
  } catch {
    return undefined;
  }
}
