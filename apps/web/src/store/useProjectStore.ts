import { useCallback, useEffect, useRef, useState } from 'react';
import {
  AI_SCENE_DIRECTORS,
  cloneProject,
  computeCanvasMatchedCrop,
  createInitialProject,
  createShaderSource,
  createSurface,
  decodeProjectFromHash,
  insertPolygonVertexAtEdge,
  lerp,
  lerpHex,
  MAPPING_TEMPLATES,
  parseProjectJson,
  REMIX_THEMES,
  removePolygonVertex,
  resampleMesh,
  rotatePoints,
  scalePoints,
  SCENE_PALETTES,
  SHADER_LIBRARY,
  subdivideQuadToMesh,
  uid,
  type Cue,
  type DetectedRoomObject,
  type DoodleStroke,
  type Point,
  type Project,
  type ProjectSettings,
  type Source,
  type Surface,
  type SurfaceFX,
  type SurfaceType,
} from '@mogomap/engine';

const STORAGE_KEY = 'mogomap_studio_project_v1';
const MAX_HISTORY = 50;

function loadInitialProject(): Project {
  if (typeof window !== 'undefined') {
    const hash = window.location.hash;
    if (hash.startsWith('#scene=')) {
      const decoded = decodeProjectFromHash(hash.slice(7));
      if (decoded) return decoded;
    }
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = parseProjectJson(raw);
        if (parsed) return parsed;
      }
    } catch {
      /* noop */
    }
  }
  return createInitialProject();
}

export function useProjectStore() {
  const initialRef = useRef<Project | null>(null);
  if (!initialRef.current) {
    initialRef.current = loadInitialProject();
  }
  const [project, setProject] = useState<Project>(initialRef.current);
  const [selectedSurfaceId, setSelectedSurfaceId] = useState<string | null>(
    () => initialRef.current?.surfaces[initialRef.current.surfaces.length - 1]?.id ?? null,
  );
  const [selectedVertexIndex, setSelectedVertexIndex] = useState<number>(0);
  const [past, setPast] = useState<Project[]>([]);
  const [future, setFuture] = useState<Project[]>([]);

  const projectRef = useRef(project);
  projectRef.current = project;
  const fadeRafRef = useRef<number | null>(null);
  const dragSnapshotRef = useRef<Project | null>(null);

  // Persist to localStorage (debounced slightly)
  useEffect(() => {
    const timer = window.setTimeout(() => {
      try {
        const clean = cloneProject(project);
        clean.sources = clean.sources.map((s) => ({
          ...s,
          mediaUrl: s.mediaUrl?.startsWith('blob:') ? undefined : s.mediaUrl,
        }));
        if (clean.settings.traceImageUrl?.startsWith('blob:')) {
          clean.settings.traceImageUrl = null;
        }
        window.localStorage.setItem(STORAGE_KEY, JSON.stringify(clean));
      } catch {
        /* quota exceeded, ignore */
      }
    }, 350);
    return () => window.clearTimeout(timer);
  }, [project]);

  const commit = useCallback((updater: (prev: Project) => Project, recordHistory = true) => {
    setProject((prev) => {
      const next = updater(prev);
      if (recordHistory) {
        setPast((h) => [...h.slice(-(MAX_HISTORY - 1)), prev]);
        setFuture([]);
      }
      return { ...next, updatedAt: Date.now() };
    });
  }, []);

  /** Begin pointer drag coalescing so moving a corner creates a single undo entry */
  const beginDragHistory = useCallback(() => {
    if (!dragSnapshotRef.current) {
      dragSnapshotRef.current = projectRef.current;
    }
  }, []);

  const endDragHistory = useCallback(() => {
    if (dragSnapshotRef.current) {
      const snap = dragSnapshotRef.current;
      dragSnapshotRef.current = null;
      setPast((h) => [...h.slice(-(MAX_HISTORY - 1)), snap]);
      setFuture([]);
    }
  }, []);

  const undo = useCallback(() => {
    setPast((prevPast) => {
      if (prevPast.length === 0) return prevPast;
      const previous = prevPast[prevPast.length - 1];
      setFuture((f) => [projectRef.current, ...f.slice(0, MAX_HISTORY - 1)]);
      setProject(previous);
      return prevPast.slice(0, -1);
    });
  }, []);

  const redo = useCallback(() => {
    setFuture((prevFuture) => {
      if (prevFuture.length === 0) return prevFuture;
      const next = prevFuture[0];
      setPast((h) => [...h.slice(-(MAX_HISTORY - 1)), projectRef.current]);
      setProject(next);
      return prevFuture.slice(1);
    });
  }, []);

  const replaceProject = useCallback((next: Project, recordHistory = true) => {
    commit(() => next, recordHistory);
    setSelectedSurfaceId(next.surfaces[next.surfaces.length - 1]?.id ?? null);
    setSelectedVertexIndex(0);
  }, [commit]);

  const updateSettings = useCallback((partial: Partial<ProjectSettings>, recordHistory = false) => {
    commit((p) => ({ ...p, settings: { ...p.settings, ...partial } }), recordHistory);
  }, [commit]);

  const setProjectName = useCallback((name: string) => {
    commit((p) => ({ ...p, name }), false);
  }, [commit]);

  const addSurface = useCallback((type: SurfaceType, customPoints?: Point[]) => {
    let createdId = '';
    commit((p) => {
      const defaultSourceId = p.sources[0]?.id ?? null;
      const count = p.surfaces.filter((s) => s.type === type).length + 1;
      const label = `${type.charAt(0).toUpperCase() + type.slice(1)} ${count}`;
      const maxZ = p.surfaces.reduce((m, s) => Math.max(m, s.zIndex), -1);
      const surf = createSurface(type, label, defaultSourceId, maxZ + 1, customPoints);
      createdId = surf.id;
      return { ...p, surfaces: [...p.surfaces, surf] };
    });
    if (createdId) {
      setSelectedSurfaceId(createdId);
      setSelectedVertexIndex(0);
    }
  }, [commit]);

  const updateSurface = useCallback((id: string, patch: Partial<Surface>, recordHistory = false) => {
    commit(
      (p) => ({
        ...p,
        surfaces: p.surfaces.map((s) => (s.id === id ? { ...s, ...patch } : s)),
      }),
      recordHistory,
    );
  }, [commit]);

  const updateSurfaceFx = useCallback((id: string, patch: Partial<SurfaceFX>, recordHistory = false) => {
    commit(
      (p) => ({
        ...p,
        surfaces: p.surfaces.map((s) => (s.id === id ? { ...s, fx: { ...s.fx, ...patch } } : s)),
      }),
      recordHistory,
    );
  }, [commit]);

  const updateSurfacePoints = useCallback((id: string, points: Point[], recordHistory = false) => {
    commit(
      (p) => ({
        ...p,
        surfaces: p.surfaces.map((s) => (s.id === id ? { ...s, points } : s)),
      }),
      recordHistory,
    );
  }, [commit]);

  const duplicateSurface = useCallback((id: string) => {
    let newId = '';
    commit((p) => {
      const orig = p.surfaces.find((s) => s.id === id);
      if (!orig) return p;
      const maxZ = p.surfaces.reduce((m, s) => Math.max(m, s.zIndex), -1);
      const copy: Surface = {
        ...JSON.parse(JSON.stringify(orig)),
        id: uid('surf'),
        name: `${orig.name} Copy`,
        zIndex: maxZ + 1,
        points: orig.points.map((pt) => ({ x: Math.min(0.98, pt.x + 0.03), y: Math.min(0.98, pt.y + 0.03) })),
      };
      newId = copy.id;
      return { ...p, surfaces: [...p.surfaces, copy] };
    });
    if (newId) setSelectedSurfaceId(newId);
  }, [commit]);

  const deleteSurface = useCallback((id: string) => {
    commit((p) => {
      const remaining = p.surfaces.filter((s) => s.id !== id);
      if (selectedSurfaceId === id) {
        setSelectedSurfaceId(remaining[remaining.length - 1]?.id ?? null);
      }
      return { ...p, surfaces: remaining };
    });
  }, [commit, selectedSurfaceId]);

  const moveSurfaceOrder = useCallback((id: string, dir: 'up' | 'down') => {
    commit((p) => {
      const sorted = [...p.surfaces].sort((a, b) => a.zIndex - b.zIndex);
      const idx = sorted.findIndex((s) => s.id === id);
      if (idx === -1) return p;
      const target = dir === 'up' ? idx + 1 : idx - 1;
      if (target < 0 || target >= sorted.length) return p;
      const tmp = sorted[idx];
      sorted[idx] = sorted[target];
      sorted[target] = tmp;
      return { ...p, surfaces: sorted.map((s, i) => ({ ...s, zIndex: i })) };
    });
  }, [commit]);

  const convertQuadToMesh = useCallback((id: string, cols = 4, rows = 4) => {
    commit((p) => ({
      ...p,
      surfaces: p.surfaces.map((s) => {
        if (s.id !== id) return s;
        if (s.type === 'quad' || s.type === 'circle') {
          return {
            ...s,
            type: 'mesh',
            meshCols: cols,
            meshRows: rows,
            points: subdivideQuadToMesh(s.points.slice(0, 4), cols, rows),
          };
        }
        if (s.type === 'mesh') {
          return {
            ...s,
            meshCols: cols,
            meshRows: rows,
            points: resampleMesh(s.points, s.meshCols, s.meshRows, cols, rows),
          };
        }
        return s;
      }),
    }));
  }, [commit]);

  const transformSelectedSurface = useCallback((id: string, op: 'rotateL' | 'rotateR' | 'scaleUp' | 'scaleDown' | 'reset') => {
    commit((p) => ({
      ...p,
      surfaces: p.surfaces.map((s) => {
        if (s.id !== id) return s;
        if (op === 'rotateL') return { ...s, points: rotatePoints(s.points, -5) };
        if (op === 'rotateR') return { ...s, points: rotatePoints(s.points, 5) };
        if (op === 'scaleUp') return { ...s, points: scalePoints(s.points, 1.06) };
        if (op === 'scaleDown') return { ...s, points: scalePoints(s.points, 0.94) };
        // reset to full frame
        if (s.type === 'mesh') {
          return {
            ...s,
            points: subdivideQuadToMesh(
              [
                { x: 0.15, y: 0.15 },
                { x: 0.85, y: 0.15 },
                { x: 0.85, y: 0.85 },
                { x: 0.15, y: 0.85 },
              ],
              s.meshCols,
              s.meshRows,
            ),
          };
        }
        if (s.type === 'quad' || s.type === 'circle') {
          return {
            ...s,
            points: [
              { x: 0.1, y: 0.1 },
              { x: 0.9, y: 0.1 },
              { x: 0.9, y: 0.9 },
              { x: 0.1, y: 0.9 },
            ],
          };
        }
        return s;
      }),
    }));
  }, [commit]);

  const addSource = useCallback((source: Source, assignToSelected = true) => {
    let autoSelectedId: string | null = null;
    commit((p) => {
      let surfaces = p.surfaces;
      if (assignToSelected) {
        const curSel = selectedSurfaceId
          ? p.surfaces.find((s) => s.id === selectedSurfaceId && s.type !== 'mask')
          : null;
        if (curSel) {
          surfaces = p.surfaces.map((s) => (s.id === curSel.id ? { ...s, sourceId: source.id, visible: true } : s));
        } else {
          // Pick top-most non-mask surface or auto-create a fresh quad so adding YouTube/media ALWAYS shows immediately!
          const topNonMask = [...p.surfaces]
            .sort((a, b) => b.zIndex - a.zIndex)
            .find((s) => s.type !== 'mask');
          if (topNonMask) {
            autoSelectedId = topNonMask.id;
            surfaces = p.surfaces.map((s) =>
              s.id === topNonMask.id ? { ...s, sourceId: source.id, visible: true } : s,
            );
          } else {
            const maxZ = p.surfaces.reduce((m, s) => Math.max(m, s.zIndex), -1);
            const surf = createSurface('quad', source.name, source.id, maxZ + 1, [
              { x: 0.12, y: 0.12 },
              { x: 0.88, y: 0.12 },
              { x: 0.88, y: 0.88 },
              { x: 0.12, y: 0.88 },
            ]);
            autoSelectedId = surf.id;
            surfaces = [...p.surfaces, surf];
          }
        }
      }
      return { ...p, sources: [...p.sources, source], surfaces };
    });
    if (autoSelectedId) {
      setSelectedSurfaceId(autoSelectedId);
      setSelectedVertexIndex(0);
    }
  }, [commit, selectedSurfaceId]);

  const addShaderSourceAndAssign = useCallback((shaderId: string, name: string, colorA?: string, colorB?: string) => {
    let autoSelectedId: string | null = null;
    commit((p) => {
      const existing = p.sources.find((s) => s.type === 'shader' && s.shaderId === shaderId && !s.customGlsl);
      const src = existing ?? createShaderSource(shaderId, name, colorA, colorB);
      const sources = existing ? p.sources : [...p.sources, src];
      const curSel = selectedSurfaceId
        ? p.surfaces.find((s) => s.id === selectedSurfaceId && s.type !== 'mask')
        : null;
      const targetSurf =
        curSel ??
        [...p.surfaces].sort((a, b) => b.zIndex - a.zIndex).find((s) => s.type !== 'mask') ??
        null;

      let surfaces = p.surfaces;
      if (targetSurf) {
        if (!curSel) autoSelectedId = targetSurf.id;
        surfaces = p.surfaces.map((s) => {
          if (s.id !== targetSurf.id) return s;
          return {
            ...s,
            visible: true,
            sourceId: src.id,
            fx: {
              ...s.fx,
              colorA: colorA ?? s.fx.colorA,
              colorB: colorB ?? s.fx.colorB,
            },
          };
        });
      } else {
        const maxZ = p.surfaces.reduce((m, s) => Math.max(m, s.zIndex), -1);
        const surf = createSurface(
          'quad',
          name,
          src.id,
          maxZ + 1,
          [
            { x: 0.12, y: 0.12 },
            { x: 0.88, y: 0.12 },
            { x: 0.88, y: 0.88 },
            { x: 0.12, y: 0.88 },
          ],
          { colorA: colorA ?? '#ff6b2b', colorB: colorB ?? '#22d3ee' },
        );
        autoSelectedId = surf.id;
        surfaces = [...p.surfaces, surf];
      }
      return { ...p, sources, surfaces };
    });
    if (autoSelectedId) {
      setSelectedSurfaceId(autoSelectedId);
      setSelectedVertexIndex(0);
    }
  }, [commit, selectedSurfaceId]);

  const updateSource = useCallback((id: string, patch: Partial<Source>, recordHistory = false) => {
    commit(
      (p) => ({
        ...p,
        sources: p.sources.map((s) => (s.id === id ? { ...s, ...patch } : s)),
      }),
      recordHistory,
    );
  }, [commit]);

  const deleteSource = useCallback((id: string) => {
    commit((p) => ({
      ...p,
      sources: p.sources.filter((s) => s.id !== id),
      surfaces: p.surfaces.map((s) => (s.sourceId === id ? { ...s, sourceId: null } : s)),
    }));
  }, [commit]);

  const loadTemplate = useCallback((templateId: string, keepGeometry = false) => {
    const tpl = MAPPING_TEMPLATES.find((t) => t.id === templateId);
    if (!tpl) return;
    const built = tpl.createProject();
    commit((p) => {
      const surfaces = keepGeometry ? p.surfaces : built.surfaces;
      return {
        ...p,
        name: tpl.name,
        sources: built.sources,
        surfaces,
        cues: built.cues,
        settings: {
          ...p.settings,
          outputTestPattern: null,
          activeCueId: built.cues[0]?.id ?? null,
        },
      };
    });
    if (!keepGeometry) {
      setSelectedSurfaceId(built.surfaces[built.surfaces.length - 1]?.id ?? null);
      setSelectedVertexIndex(0);
    }
  }, [commit]);

  const saveCue = useCallback((name?: string) => {
    let createdId = '';
    commit((p) => {
      const overrides: Cue['surfaceOverrides'] = {};
      for (const s of p.surfaces) {
        overrides[s.id] = {
          visible: s.visible,
          sourceId: s.sourceId,
          opacity: s.fx.opacity,
          brightness: s.fx.brightness,
          colorA: s.fx.colorA,
          colorB: s.fx.colorB,
          speed: s.fx.speed,
          hue: s.fx.hue,
        };
      }
      const palette = ['#ff6b2b', '#ffd25a', '#22d3ee', '#10b981', '#f43f5e'];
      const cue: Cue = {
        id: uid('cue'),
        name: name?.trim() || `Cue ${p.cues.length + 1}`,
        transitionMs: 700,
        accentColor: palette[p.cues.length % palette.length],
        surfaceOverrides: overrides,
      };
      createdId = cue.id;
      return {
        ...p,
        cues: [...p.cues, cue],
        settings: { ...p.settings, activeCueId: cue.id },
      };
    });
    return createdId;
  }, [commit]);

  const deleteCue = useCallback((cueId: string) => {
    commit((p) => ({
      ...p,
      cues: p.cues.filter((c) => c.id !== cueId),
      settings: {
        ...p.settings,
        activeCueId: p.settings.activeCueId === cueId ? null : p.settings.activeCueId,
      },
    }));
  }, [commit]);

  /** Smoothly crossfade surface opacity/brightness/color/speed to target Cue */
  const triggerCue = useCallback((cueId: string) => {
    const p = projectRef.current;
    const cue = p.cues.find((c) => c.id === cueId);
    if (!cue) return;
    if (fadeRafRef.current) cancelAnimationFrame(fadeRafRef.current);

    const startState = p.surfaces.map((s) => ({
      id: s.id,
      opacity: s.fx.opacity,
      brightness: s.fx.brightness,
      speed: s.fx.speed,
      hue: s.fx.hue,
      colorA: s.fx.colorA,
      colorB: s.fx.colorB,
    }));

    // Immediately swap discrete properties (sourceId, visibility, activeCueId)
    setProject((prev) => ({
      ...prev,
      updatedAt: Date.now(),
      settings: { ...prev.settings, activeCueId: cue.id },
      surfaces: prev.surfaces.map((s) => {
        const ov = cue.surfaceOverrides[s.id];
        if (!ov) return s;
        return {
          ...s,
          visible: ov.visible ?? s.visible,
          sourceId: ov.sourceId !== undefined ? ov.sourceId : s.sourceId,
        };
      }),
    }));

    const duration = Math.max(0, cue.transitionMs || 0);
    if (duration <= 16) {
      setProject((prev) => ({
        ...prev,
        surfaces: prev.surfaces.map((s) => {
          const ov = cue.surfaceOverrides[s.id];
          if (!ov) return s;
          return {
            ...s,
            fx: {
              ...s.fx,
              opacity: ov.opacity ?? s.fx.opacity,
              brightness: ov.brightness ?? s.fx.brightness,
              speed: ov.speed ?? s.fx.speed,
              hue: ov.hue ?? s.fx.hue,
              colorA: ov.colorA ?? s.fx.colorA,
              colorB: ov.colorB ?? s.fx.colorB,
            },
          };
        }),
      }));
      return;
    }

    const startTs = performance.now();
    const step = (now: number) => {
      const raw = Math.min(1, (now - startTs) / duration);
      const t = 1 - Math.pow(1 - raw, 3); // easeOutCubic
      setProject((prev) => ({
        ...prev,
        surfaces: prev.surfaces.map((s) => {
          const ov = cue.surfaceOverrides[s.id];
          const init = startState.find((x) => x.id === s.id);
          if (!ov || !init) return s;
          return {
            ...s,
            fx: {
              ...s.fx,
              opacity: ov.opacity !== undefined ? lerp(init.opacity, ov.opacity, t) : s.fx.opacity,
              brightness: ov.brightness !== undefined ? lerp(init.brightness, ov.brightness, t) : s.fx.brightness,
              speed: ov.speed !== undefined ? lerp(init.speed, ov.speed, t) : s.fx.speed,
              hue: ov.hue !== undefined ? lerp(init.hue, ov.hue, t) : s.fx.hue,
              colorA: ov.colorA ? lerpHex(init.colorA, ov.colorA, t) : s.fx.colorA,
              colorB: ov.colorB ? lerpHex(init.colorB, ov.colorB, t) : s.fx.colorB,
            },
          };
        }),
      }));
      if (raw < 1) {
        fadeRafRef.current = requestAnimationFrame(step);
      } else {
        fadeRafRef.current = null;
      }
    };
    fadeRafRef.current = requestAnimationFrame(step);
  }, []);

  const nudgeSelection = useCallback((dx: number, dy: number, wholeSurface = false) => {
    if (!selectedSurfaceId) return;
    commit((p) => ({
      ...p,
      surfaces: p.surfaces.map((s) => {
        if (s.id !== selectedSurfaceId || s.locked) return s;
        if (wholeSurface) {
          return { ...s, points: s.points.map((pt) => ({ x: pt.x + dx, y: pt.y + dy })) };
        }
        return {
          ...s,
          points: s.points.map((pt, idx) =>
            idx === selectedVertexIndex ? { x: pt.x + dx, y: pt.y + dy } : pt,
          ),
        };
      }),
    }));
  }, [commit, selectedSurfaceId, selectedVertexIndex]);

  const insertPolygonVertex = useCallback((id: string, edgeStartIndex: number, customPoint?: Point) => {
    commit((p) => ({
      ...p,
      surfaces: p.surfaces.map((s) => {
        if (s.id !== id || (s.type !== 'polygon' && s.type !== 'mask')) return s;
        return { ...s, points: insertPolygonVertexAtEdge(s.points, edgeStartIndex, customPoint) };
      }),
    }));
    setSelectedVertexIndex(edgeStartIndex + 1);
  }, [commit]);

  const removeSelectedVertex = useCallback((id: string, index: number) => {
    commit((p) => ({
      ...p,
      surfaces: p.surfaces.map((s) => {
        if (s.id !== id || (s.type !== 'polygon' && s.type !== 'mask')) return s;
        return { ...s, points: removePolygonVertex(s.points, index) };
      }),
    }));
    setSelectedVertexIndex((prev) => Math.max(0, prev - 1));
  }, [commit]);

  const matchCropToWall = useCallback((id: string) => {
    commit((p) => ({
      ...p,
      surfaces: p.surfaces.map((s) => {
        if (s.id !== id) return s;
        return { ...s, fx: { ...s.fx, crop: computeCanvasMatchedCrop(s.points) } };
      }),
    }));
  }, [commit]);

  const applyScenePalette = useCallback((paletteId: string, applyAll: boolean) => {
    const pal = SCENE_PALETTES.find((x) => x.id === paletteId);
    if (!pal) return;
    commit((p) => ({
      ...p,
      surfaces: p.surfaces.map((s) => {
        if (!applyAll && s.id !== selectedSurfaceId) return s;
        return {
          ...s,
          fx: {
            ...s.fx,
            colorA: pal.colorA,
            colorB: pal.colorB,
            border: { ...s.fx.border, color: pal.borderColor },
          },
        };
      }),
      sources: applyAll
        ? p.sources.map((src) =>
            src.type === 'countdown' || src.type === 'text' || src.type === 'color'
              ? { ...src, color: pal.colorA, colorB: pal.colorB }
              : src,
          )
        : p.sources,
    }));
  }, [commit, selectedSurfaceId]);

  const toggleSoloSurface = useCallback((id: string) => {
    commit(
      (p) => ({
        ...p,
        settings: {
          ...p.settings,
          soloSurfaceId: p.settings.soloSurfaceId === id ? null : id,
        },
      }),
      false,
    );
  }, [commit]);

  const startBlankFreestyle = useCallback(() => {
    loadTemplate('blank-freestyle', false);
  }, [loadTemplate]);

  const ensureDoodleSource = useCallback((): string => {
    const p = projectRef.current;
    const sel = p.surfaces.find((s) => s.id === selectedSurfaceId);
    if (sel?.sourceId) {
      const src = p.sources.find((x) => x.id === sel.sourceId);
      if (src?.type === 'doodle') return src.id;
    }
    const existing = p.sources.find((x) => x.type === 'doodle');
    if (existing) {
      const existingSurf = p.surfaces.find((s) => s.sourceId === existing.id);
      if (existingSurf) setSelectedSurfaceId(existingSurf.id);
      return existing.id;
    }
    const newSrcId = uid('src');
    const newSurfId = uid('surf');
    commit((prev) => {
      const maxZ = prev.surfaces.reduce((m, s) => Math.max(m, s.zIndex), -1);
      const src: Source = { id: newSrcId, name: 'Laser Paint Canvas', type: 'doodle', doodleStrokes: [] };
      const surf = createSurface('quad', 'Freestyle Laser Paint', newSrcId, maxZ + 1, [
        { x: 0, y: 0 },
        { x: 1, y: 0 },
        { x: 1, y: 1 },
        { x: 0, y: 1 },
      ]);
      surf.id = newSurfId;
      return { ...prev, sources: [...prev.sources, src], surfaces: [...prev.surfaces, surf] };
    });
    setSelectedSurfaceId(newSurfId);
    return newSrcId;
  }, [commit, selectedSurfaceId]);

  const appendDoodleStroke = useCallback((sourceId: string, stroke: DoodleStroke) => {
    commit((p) => ({
      ...p,
      sources: p.sources.map((s) =>
        s.id === sourceId ? { ...s, doodleStrokes: [...(s.doodleStrokes ?? []), stroke] } : s,
      ),
    }));
  }, [commit]);

  const undoDoodleStroke = useCallback((sourceId: string) => {
    commit((p) => ({
      ...p,
      sources: p.sources.map((s) =>
        s.id === sourceId ? { ...s, doodleStrokes: (s.doodleStrokes ?? []).slice(0, -1) } : s,
      ),
    }));
  }, [commit]);

  const clearDoodle = useCallback((sourceId: string) => {
    commit((p) => ({
      ...p,
      sources: p.sources.map((s) => (s.id === sourceId ? { ...s, doodleStrokes: [] } : s)),
    }));
  }, [commit]);

  /** Layer Groups (organize & fade/toggle multiple surfaces at once!) */
  const addGroup = useCallback((name?: string) => {
    const palette = ['#22d3ee', '#ff6b2b', '#ffd25a', '#10b981', '#ff2e93'];
    commit((p) => {
      const idx = (p.groups?.length ?? 0);
      const grp = {
        id: uid('grp'),
        name: name?.trim() || `Group ${idx + 1}`,
        visible: true,
        locked: false,
        opacity: 1,
        color: palette[idx % palette.length],
        collapsed: false,
      };
      return { ...p, groups: [...(p.groups ?? []), grp] };
    });
  }, [commit]);

  const updateGroup = useCallback((groupId: string, patch: Partial<Project['groups'][number]>) => {
    commit((p) => ({
      ...p,
      groups: (p.groups ?? []).map((g) => (g.id === groupId ? { ...g, ...patch } : g)),
    }), false);
  }, [commit]);

  const deleteGroup = useCallback((groupId: string) => {
    commit((p) => ({
      ...p,
      groups: (p.groups ?? []).filter((g) => g.id !== groupId),
      surfaces: p.surfaces.map((s) => (s.groupId === groupId ? { ...s, groupId: null } : s)),
    }));
  }, [commit]);

  /** Show Playlists (queue cues, templates, or shaders on an automatic timer!) */
  const addPlaylistItem = useCallback((item: Omit<Project['playlist'][number], 'id'>) => {
    commit((p) => ({
      ...p,
      playlist: [...(p.playlist ?? []), { ...item, id: uid('pl') }],
    }));
  }, [commit]);

  const removePlaylistItem = useCallback((itemId: string) => {
    commit((p) => ({
      ...p,
      playlist: (p.playlist ?? []).filter((x) => x.id !== itemId),
    }));
  }, [commit]);

  const clearPlaylist = useCallback(() => {
    commit((p) => ({
      ...p,
      playlist: [],
      settings: { ...p.settings, playlistActive: false },
    }));
  }, [commit]);

  const resetToFactory = useCallback(() => {
    const fresh = createInitialProject();
    replaceProject(fresh, true);
  }, [replaceProject]);

  /**
   * Auto-Map every detected room object onto the MoGo 4 Laser stage with a cohesive Remix Theme,
   * optional full-wall ambient backdrop, and optional Living Physics collisions!
   */
  const applyAutoMappedScene = useCallback(
    (
      objects: DetectedRoomObject[],
      themeId: string,
      includeWallBg = true,
      includePhysics = false,
    ) => {
      const theme = REMIX_THEMES.find((t) => t.id === themeId) ?? REMIX_THEMES[0];
      const pal = SCENE_PALETTES.find((p) => p.id === theme.paletteId) ?? SCENE_PALETTES[0];

      commit((p) => {
        const sources: Source[] = [];
        const surfaces: Surface[] = [];
        let z = 0;

        if (includeWallBg) {
          const wallSrc = createShaderSource(theme.wallShader, `Wall · ${theme.name}`, pal.colorA, pal.colorB);
          sources.push(wallSrc);
          surfaces.push(
            createSurface(
              'quad',
              'Detected Wall Backdrop',
              wallSrc.id,
              z++,
              [
                { x: 0, y: 0 },
                { x: 1, y: 0 },
                { x: 1, y: 1 },
                { x: 0, y: 1 },
              ],
              {
                opacity: 0.72,
                colorA: pal.colorA,
                colorB: pal.colorB,
                audioReactive: true,
                feather: { top: 0.04, right: 0.04, bottom: 0.04, left: 0.04, gamma: 1.6 },
              },
            ),
          );
        }

        const activeObjects = objects.filter((o) => o.role !== 'ignore');
        activeObjects.forEach((obj, idx) => {
          if (obj.role === 'mask') {
            const maskSurf = createSurface('mask', `${obj.label} Cutout`, null, 100 + idx, obj.points);
            maskSurf.maskFeather = 0.014;
            maskSurf.maskInverted = false;
            surfaces.push(maskSurf);
            return;
          }

          const shaderId = theme.objectShaders[idx % theme.objectShaders.length] ?? 'aurora';
          const isOutline = obj.role === 'outline' || (theme.outlineOnlyObjects && obj.kind === 'object');
          const src: Source = isOutline
            ? {
                id: uid('src'),
                name: `${obj.label} · Black Fill`,
                type: 'color',
                color: '#000000',
                colorB: '#000000',
                gradientAngle: 0,
              }
            : createShaderSource(shaderId, `${obj.label} Visual`, pal.colorA, pal.colorB);

          sources.push(src);
          const surf = createSurface(obj.shape, obj.label, src.id, z++, obj.points, {
            colorA: idx % 2 === 0 ? pal.colorA : pal.colorB,
            colorB: idx % 2 === 0 ? pal.colorB : pal.colorA,
            audioReactive: true,
            audioTarget: idx % 2 === 0 ? 'border' : 'all',
            border: {
              enabled: true,
              width: isOutline ? 0.024 : 0.014,
              color: theme.borderColor,
              animated: true,
              intensity: isOutline ? 1.65 : 1.2,
            },
          });
          if (obj.shape === 'polygon') {
            surf.smoothPolygon = true;
            surf.bezierTension = 0.35;
          }
          surfaces.push(surf);
        });

        const physMode = includePhysics ? (theme.physicsMode ?? 'snow') : theme.physicsMode;
        if (physMode) {
          const physSrc: Source = {
            id: uid('src'),
            name: `Living Physics (${physMode.toUpperCase()})`,
            type: 'physics',
            physicsMode: physMode,
            physicsDensity: 1.05,
            physicsGravity: 1.0,
            color: pal.colorA,
            colorB: pal.colorB,
          };
          sources.push(physSrc);
          const physSurf = createSurface(
            'quad',
            `Living ${physMode[0].toUpperCase()}${physMode.slice(1)} Layer`,
            physSrc.id,
            80,
            [
              { x: 0, y: 0 },
              { x: 1, y: 0 },
              { x: 1, y: 1 },
              { x: 0, y: 1 },
            ],
            {
              opacity: 0.92,
              colorA: pal.colorA,
              colorB: pal.colorB,
              audioReactive: true,
            },
          );
          physSurf.blendMode = 'additive';
          surfaces.push(physSurf);
        }

        // Keep masks strictly above visual layers so TV cutouts stay pure black
        surfaces.sort((a, b) => a.zIndex - b.zIndex);

        if (surfaces.length > 0) {
          setSelectedSurfaceId(surfaces[surfaces.length - 1].id);
        }

        return {
          ...p,
          name: `Auto-Mapped · ${theme.name}`,
          sources,
          surfaces,
          cues: [],
          settings: {
            ...p.settings,
            activeCueId: null,
            soloSurfaceId: null,
          },
        };
      });
    },
    [commit],
  );

  /** Remix visuals, colors & laser trim across ALL existing surfaces while keeping wall shapes 100% locked! */
  const remixCurrentScene = useCallback(
    (themeId: string) => {
      const theme = REMIX_THEMES.find((t) => t.id === themeId) ?? REMIX_THEMES[0];
      const pal = SCENE_PALETTES.find((p) => p.id === theme.paletteId) ?? SCENE_PALETTES[0];

      commit((p) => {
        const nextSources = [...p.sources];
        const findOrMakeShader = (shaderId: string, label: string): string => {
          const existing = nextSources.find((s) => s.type === 'shader' && s.shaderId === shaderId && !s.customGlsl);
          if (existing) return existing.id;
          const created = createShaderSource(shaderId, label, pal.colorA, pal.colorB);
          nextSources.push(created);
          return created.id;
        };

        let objIdx = 0;
        let hasPhysics = false;
        const nextSurfaces = p.surfaces.map((s) => {
          if (s.type === 'mask') return s;
          const currentSrc = nextSources.find((x) => x.id === s.sourceId);
          if (currentSrc?.type === 'physics') {
            hasPhysics = true;
            if (theme.physicsMode) {
              const sIdx = nextSources.findIndex((x) => x.id === currentSrc.id);
              if (sIdx >= 0) {
                nextSources[sIdx] = {
                  ...currentSrc,
                  physicsMode: theme.physicsMode,
                  name: `Living Physics (${theme.physicsMode.toUpperCase()})`,
                  color: pal.colorA,
                  colorB: pal.colorB,
                };
              }
            }
            return { ...s, fx: { ...s.fx, colorA: pal.colorA, colorB: pal.colorB } };
          }
          // Preserve YouTube / uploaded media / countdown / 3D models — only restyle their colors & borders!
          if (currentSrc && currentSrc.type !== 'shader' && currentSrc.type !== 'color') {
            return {
              ...s,
              fx: {
                ...s.fx,
                colorA: pal.colorA,
                colorB: pal.colorB,
                border: { ...s.fx.border, color: theme.borderColor },
              },
            };
          }

          const isWall = s.zIndex === 0 && p.surfaces.length > 1;
          const shId = isWall
            ? theme.wallShader
            : theme.objectShaders[objIdx++ % theme.objectShaders.length];
          const shDef = SHADER_LIBRARY.find((sh) => sh.id === shId);
          const newSrcId = findOrMakeShader(shId, shDef?.name ?? shId);

          return {
            ...s,
            sourceId: newSrcId,
            fx: {
              ...s.fx,
              colorA: isWall ? pal.colorA : objIdx % 2 === 0 ? pal.colorA : pal.colorB,
              colorB: isWall ? pal.colorB : objIdx % 2 === 0 ? pal.colorB : pal.colorA,
              border: {
                ...s.fx.border,
                enabled: !isWall || s.fx.border.enabled,
                color: theme.borderColor,
              },
            },
          };
        });

        // If theme includes Living Physics and scene doesn't have one yet, add a crisp additive physics overlay!
        if (theme.physicsMode && !hasPhysics) {
          const physSrc: Source = {
            id: uid('src'),
            name: `Living Physics (${theme.physicsMode.toUpperCase()})`,
            type: 'physics',
            physicsMode: theme.physicsMode,
            physicsDensity: 1.0,
            physicsGravity: 1.0,
            color: pal.colorA,
            colorB: pal.colorB,
          };
          nextSources.push(physSrc);
          const physSurf = createSurface(
            'quad',
            `Living ${theme.physicsMode[0].toUpperCase()}${theme.physicsMode.slice(1)} Layer`,
            physSrc.id,
            80,
            [
              { x: 0, y: 0 },
              { x: 1, y: 0 },
              { x: 1, y: 1 },
              { x: 0, y: 1 },
            ],
            { opacity: 0.9, colorA: pal.colorA, colorB: pal.colorB, audioReactive: true },
          );
          physSurf.blendMode = 'additive';
          nextSurfaces.push(physSurf);
        }

        return { ...p, sources: nextSources, surfaces: nextSurfaces };
      });
    },
    [commit],
  );

  /** 1-Tap Random Shuffle across all mapped shader surfaces + fresh palette (geometry stays locked!) */
  const shuffleSceneVisuals = useCallback(() => {
    const pal = SCENE_PALETTES[Math.floor(Math.random() * SCENE_PALETTES.length)];
    commit((p) => {
      const nextSources = [...p.sources];
      const nextSurfaces = p.surfaces.map((s) => {
        if (s.type === 'mask') return s;
        const cur = nextSources.find((x) => x.id === s.sourceId);
        if (cur && cur.type !== 'shader' && cur.type !== 'color') {
          return {
            ...s,
            fx: { ...s.fx, colorA: pal.colorA, colorB: pal.colorB, border: { ...s.fx.border, color: pal.borderColor } },
          };
        }
        const sh = SHADER_LIBRARY[Math.floor(Math.random() * SHADER_LIBRARY.length)];
        let targetSrc = nextSources.find((x) => x.type === 'shader' && x.shaderId === sh.id && !x.customGlsl);
        if (!targetSrc) {
          targetSrc = createShaderSource(sh.id, sh.name, pal.colorA, pal.colorB);
          nextSources.push(targetSrc);
        }
        return {
          ...s,
          sourceId: targetSrc.id,
          fx: {
            ...s.fx,
            colorA: pal.colorA,
            colorB: pal.colorB,
            border: { ...s.fx.border, color: pal.borderColor },
          },
        };
      });
      return { ...p, sources: nextSources, surfaces: nextSurfaces };
    });
  }, [commit]);

  /** Whole-Room Global Re-Align: shift/scale/tilt ALL unlocked surfaces together (for single-iPhone wireless fit or tripod bumps!) */
  const transformAllSurfaces = useCallback(
    (dx: number, dy: number, scaleFactor = 1, rotDeg = 0) => {
      commit((p) => {
        const rad = (rotDeg * Math.PI) / 180;
        const cos = Math.cos(rad);
        const sin = Math.sin(rad);
        return {
          ...p,
          surfaces: p.surfaces.map((s) => {
            if (s.locked) return s;
            return {
              ...s,
              points: s.points.map((pt) => {
                // Transform around stage center (0.5, 0.5)
                let rx = (pt.x - 0.5) * scaleFactor;
                let ry = (pt.y - 0.5) * scaleFactor;
                if (rotDeg !== 0) {
                  const nx = rx * cos - ry * sin;
                  const ny = rx * sin + ry * cos;
                  rx = nx;
                  ry = ny;
                }
                return { x: rx + 0.5 + dx, y: ry + 0.5 + dy };
              }),
            };
          }),
        };
      });
    },
    [commit],
  );

  /** AI Scene Director: restyle EVERY visual surface with coordinated shaders, palette, laser trim & GPU Post-FX */
  const applyAiDirectorPreset = useCallback(
    (presetId: string) => {
      const preset = AI_SCENE_DIRECTORS.find((d) => d.id === presetId) ?? AI_SCENE_DIRECTORS[0];
      const pal = SCENE_PALETTES.find((p) => p.id === preset.paletteId) ?? SCENE_PALETTES[0];
      commit((p) => {
        const nextSources = [...p.sources];
        const findOrMakeShader = (shaderId: string, label: string): string => {
          const existing = nextSources.find((s) => s.type === 'shader' && s.shaderId === shaderId && !s.customGlsl);
          if (existing) return existing.id;
          const created = createShaderSource(shaderId, label, pal.colorA, pal.colorB);
          nextSources.push(created);
          return created.id;
        };

        let idx = 0;
        const nextSurfaces = p.surfaces.map((s) => {
          if (s.type === 'mask') return s;
          const cur = nextSources.find((x) => x.id === s.sourceId);
          const isBg = s.zIndex <= 1 && s.name.toLowerCase().includes('wall');
          const fxPatch: Partial<SurfaceFX> = {
            colorA: pal.colorA,
            colorB: pal.colorB,
            glow: preset.fxPreset.glow ?? 0,
            scanlines: preset.fxPreset.scanlines ?? 0,
            glitch: preset.fxPreset.glitch ?? 0,
            kaleido: preset.fxPreset.kaleido ?? 0,
            strobe: preset.fxPreset.strobe ?? 0,
            invert: preset.fxPreset.invert ?? false,
            border: {
              ...s.fx.border,
              enabled: isBg ? false : preset.borderEnabled,
              color: preset.borderColor,
            },
          };
          if (cur && cur.type !== 'shader' && cur.type !== 'color') {
            return { ...s, fx: { ...s.fx, ...fxPatch } };
          }
          const shId = isBg
            ? preset.wallShader
            : preset.accentShaders[idx++ % preset.accentShaders.length] ?? preset.wallShader;
          const shDef = SHADER_LIBRARY.find((sh) => sh.id === shId);
          const srcId = findOrMakeShader(shId, shDef?.name ?? preset.name);
          return { ...s, sourceId: srcId, fx: { ...s.fx, ...fxPatch } };
        });

        return { ...p, sources: nextSources, surfaces: nextSurfaces };
      });
    },
    [commit],
  );

  /** Add a source (e.g. AI generated shader) and apply it to EVERY visible non-mask surface in the room */
  const addSourceToAllSurfaces = useCallback(
    (src: Source, colorA?: string, colorB?: string) => {
      commit((p) => ({
        ...p,
        sources: [...p.sources, src],
        surfaces: p.surfaces.map((s) =>
          s.type === 'mask'
            ? s
            : {
                ...s,
                sourceId: src.id,
                fx: {
                  ...s.fx,
                  ...(colorA ? { colorA } : {}),
                  ...(colorB ? { colorB } : {}),
                },
              },
        ),
      }));
    },
    [commit],
  );

  const selectedSurface = project.surfaces.find((s) => s.id === selectedSurfaceId) ?? null;

  return {
    project,
    selectedSurfaceId,
    selectedSurface,
    selectedVertexIndex,
    setSelectedSurfaceId,
    setSelectedVertexIndex,
    canUndo: past.length > 0,
    canRedo: future.length > 0,
    undo,
    redo,
    beginDragHistory,
    endDragHistory,
    replaceProject,
    updateSettings,
    setProjectName,
    addSurface,
    updateSurface,
    updateSurfaceFx,
    updateSurfacePoints,
    duplicateSurface,
    deleteSurface,
    moveSurfaceOrder,
    convertQuadToMesh,
    transformSelectedSurface,
    insertPolygonVertex,
    removeSelectedVertex,
    matchCropToWall,
    applyScenePalette,
    toggleSoloSurface,
    startBlankFreestyle,
    ensureDoodleSource,
    appendDoodleStroke,
    undoDoodleStroke,
    clearDoodle,
    addGroup,
    updateGroup,
    deleteGroup,
    addPlaylistItem,
    removePlaylistItem,
    clearPlaylist,
    resetToFactory,
    applyAutoMappedScene,
    remixCurrentScene,
    shuffleSceneVisuals,
    applyAiDirectorPreset,
    addSourceToAllSurfaces,
    transformAllSurfaces,
    addSource,
    addShaderSourceAndAssign,
    updateSource,
    deleteSource,
    loadTemplate,
    saveCue,
    deleteCue,
    triggerCue,
    nudgeSelection,
  };
}
