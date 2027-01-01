import React, { useState } from 'react';
import type { Project, SavedRoomSlot } from '@mogomap/engine';
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Bookmark,
  FolderOpen,
  RefreshCw,
  RotateCcw,
  RotateCw,
  Save,
  Trash2,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import {
  captureStageThumbnail,
  deleteRoomSlot,
  listSavedRooms,
  parseSavedRoomProject,
  saveRoomSlot,
  updateRoomSlot,
} from '../utils/rooms';

interface SavedRoomsCardProps {
  project: Project;
  onLoadProject: (proj: Project) => void;
  onTransformAll: (dx: number, dy: number, scale?: number, rotDeg?: number) => void;
  onToast: (msg: string) => void;
}

export const SavedRoomsCard: React.FC<SavedRoomsCardProps> = ({
  project,
  onLoadProject,
  onTransformAll,
  onToast,
}) => {
  const [rooms, setRooms] = useState<SavedRoomSlot[]>(() => listSavedRooms());
  const [roomName, setRoomName] = useState('');

  const handleSaveNew = () => {
    const label = roomName.trim() || project.name || `Room ${rooms.length + 1}`;
    const thumb = captureStageThumbnail();
    const updated = saveRoomSlot(label, project, thumb);
    setRooms(updated);
    setRoomName('');
    onToast(`Saved mapping "${label}" right on this device!`);
  };

  const handleLoad = (slot: SavedRoomSlot) => {
    const parsed = parseSavedRoomProject(slot);
    if (!parsed) {
      onToast('Could not load saved room slot');
      return;
    }
    onLoadProject(parsed);
    onToast(`Loaded saved room: ${slot.name}`);
  };

  const handleUpdateSlot = (slot: SavedRoomSlot) => {
    const thumb = captureStageThumbnail();
    const updated = updateRoomSlot(slot.id, project, thumb);
    setRooms(updated);
    onToast(`Updated "${slot.name}" with current wall mapping!`);
  };

  const handleDeleteSlot = (slot: SavedRoomSlot) => {
    const updated = deleteRoomSlot(slot.id);
    setRooms(updated);
    onToast(`Removed saved room "${slot.name}"`);
  };

  return (
    <>
      <div className="section-card" style={{ borderColor: 'rgba(56, 189, 248, 0.28)' }}>
        <div className="section-header">
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5, color: 'var(--accent-cyan)' }}>
            <Bookmark size={12} /> Saved Room Mappings
          </span>
          <span style={{ fontFamily: 'var(--font-mono)' }}>{rooms.length}/16</span>
        </div>
        <div style={{ fontSize: 11, color: 'var(--text-secondary)', lineHeight: 1.4 }}>
          Save unlimited room layouts right on your iPhone or PC (*Living Room TV*, *Bedroom Ceiling*, *Party Wall*) — 100% offline.
        </div>
        <div style={{ display: 'flex', gap: 5 }}>
          <input
            type="text"
            className="input"
            placeholder="e.g. Living Room TV Wall..."
            value={roomName}
            onChange={(e) => setRoomName(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && handleSaveNew()}
          />
          <button type="button" className="btn btn-sm btn-primary" onClick={handleSaveNew}>
            <Save size={12} /> Save
          </button>
        </div>

        {rooms.length === 0 ? (
          <div style={{ fontSize: 11, color: 'var(--text-muted)', textAlign: 'center', padding: '10px 0' }}>
            No saved rooms yet. Map your wall and tap <strong>Save</strong> to recall it anytime in 1 tap!
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            {rooms.map((slot) => (
              <div key={slot.id} className="list-item" style={{ padding: '7px 8px', gap: 8 }} onClick={() => handleLoad(slot)}>
                {slot.thumbnailDataUrl ? (
                  <img
                    src={slot.thumbnailDataUrl}
                    alt={slot.name}
                    style={{
                      width: 48,
                      height: 27,
                      borderRadius: 5,
                      objectFit: 'cover',
                      border: '1px solid var(--border-subtle)',
                      flexShrink: 0,
                      background: '#000',
                    }}
                  />
                ) : (
                  <div className="list-item-icon">
                    <FolderOpen size={13} style={{ color: 'var(--accent-cyan)' }} />
                  </div>
                )}
                <div className="list-item-info">
                  <div className="list-item-title">{slot.name}</div>
                  <div className="list-item-meta">
                    {slot.surfaceCount} layers · {new Date(slot.savedAt).toLocaleDateString()}
                  </div>
                </div>
                <button
                  type="button"
                  className="btn btn-xs btn-ghost"
                  style={{ width: 24, padding: 0 }}
                  title="Update this slot with current wall mapping"
                  onClick={(e) => {
                    e.stopPropagation();
                    handleUpdateSlot(slot);
                  }}
                >
                  <RefreshCw size={11} style={{ color: 'var(--accent-cyan)' }} />
                </button>
                <button
                  type="button"
                  className="btn btn-xs btn-ghost btn-danger-ghost"
                  style={{ width: 24, padding: 0 }}
                  title="Delete saved room"
                  onClick={(e) => {
                    e.stopPropagation();
                    handleDeleteSlot(slot);
                  }}
                >
                  <Trash2 size={11} />
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Whole-Room Re-Align Nudge Pad (Tripod Bump / Wireless Single-iPhone Alignment!) */}
      <div className="section-card">
        <div className="section-header">
          <span>Whole-Room Fit / Re-Align</span>
          <span className="tag">All Layers</span>
        </div>
        <div style={{ fontSize: 10.5, color: 'var(--text-secondary)', lineHeight: 1.38 }}>
          Projector moved slightly? Shift, scale, or tilt <strong>every mapped object together</strong> in 1 tap.
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 4 }}>
          <button type="button" className="btn btn-xs" onClick={() => onTransformAll(-0.012, 0)} title="Shift all left">
            <ArrowLeft size={12} />
          </button>
          <button type="button" className="btn btn-xs" onClick={() => onTransformAll(0, -0.012)} title="Shift all up">
            <ArrowUp size={12} />
          </button>
          <button type="button" className="btn btn-xs" onClick={() => onTransformAll(0, 0.012)} title="Shift all down">
            <ArrowDown size={12} />
          </button>
          <button type="button" className="btn btn-xs" onClick={() => onTransformAll(0.012, 0)} title="Shift all right">
            <ArrowRight size={12} />
          </button>
          <button type="button" className="btn btn-xs" onClick={() => onTransformAll(0, 0, 0.96)} title="Shrink all 4%">
            <ZoomOut size={12} />
          </button>
          <button type="button" className="btn btn-xs" onClick={() => onTransformAll(0, 0, 1.04)} title="Grow all 4%">
            <ZoomIn size={12} />
          </button>
          <button type="button" className="btn btn-xs" onClick={() => onTransformAll(0, 0, 1, -1.5)} title="Tilt all -1.5°">
            <RotateCcw size={12} />
          </button>
          <button type="button" className="btn btn-xs" onClick={() => onTransformAll(0, 0, 1, 1.5)} title="Tilt all +1.5°">
            <RotateCw size={12} />
          </button>
        </div>
      </div>
    </>
  );
};
