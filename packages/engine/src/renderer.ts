import type { AudioMetrics, Point, Project, Source, Surface } from './types.js';
import {
  COMPOSITE_FRAGMENT_SHADER,
  COMPOSITE_VERTEX_SHADER,
  MATERIAL_FRAGMENT_HEADER,
  MATERIAL_VERTEX_SHADER,
  MASK_FRAGMENT_SHADER,
  SHADER_LIBRARY,
} from './shaders.js';
import {
  computeInverseHomography,
  getBounds,
  hexToRgb,
  mat3ToGlColumnMajor,
  tessellateBezierPolygon,
  tessellateSmoothMesh,
  triangulatePolygon,
} from './math.js';
import { getNextNewYearTimestamp } from './defaults.js';
import { drawCountdownSource, drawDoodleSource, drawTestPattern, drawTextSource } from './canvasSources.js';
import { drawModel3DSource } from './mesh3d.js';
import { extractObstaclesFromSurfaces, LivingPhysicsEngine } from './physics.js';

export type MediaElementLookup = (sourceId: string) => HTMLImageElement | HTMLVideoElement | HTMLCanvasElement | null;

interface FboTarget {
  fbo: WebGLFramebuffer;
  tex: WebGLTexture;
  width: number;
  height: number;
}

interface CanvasCache {
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
  tex: WebGLTexture;
  lastKey?: string;
  lastDrawMs?: number;
}

export interface CompileResult {
  ok: boolean;
  error?: string;
}

interface CachedGeometry {
  key: string;
  positions: Float32Array;
  uvs: Float32Array;
  indices: Uint16Array;
  useHomography: boolean;
  invH: Float32Array | null;
}

export class WebGL2Renderer {
  private canvas: HTMLCanvasElement;
  private gl: WebGL2RenderingContext | null = null;
  private compositeProg: WebGLProgram | null = null;
  private maskProg: WebGLProgram | null = null;
  private shaderPrograms = new Map<string, WebGLProgram>();
  private uniformCache = new Map<WebGLProgram, Map<string, WebGLUniformLocation | null>>();
  private geoCache = new Map<string, CachedGeometry>();
  private customShaderCache = new Map<string, { code: string; prog: WebGLProgram | null; error?: string }>();
  private quadVao: WebGLVertexArrayObject | null = null;
  private dynVao: WebGLVertexArrayObject | null = null;
  private dynPosBuf: WebGLBuffer | null = null;
  private dynUvBuf: WebGLBuffer | null = null;
  private dynIdxBuf: WebGLBuffer | null = null;
  private fsPosBufData = new Float32Array([0, 0, 1, 0, 1, 1, 0, 1]);
  private fsIdxBufData = new Uint16Array([0, 1, 2, 0, 2, 3]);
  private fboTargets = new Map<string, FboTarget>();
  private mediaTextures = new Map<string, WebGLTexture>();
  private solidTextures = new Map<string, { key: string; tex: WebGLTexture }>();
  private canvasCaches = new Map<string, CanvasCache>();
  private maskCaches = new Map<string, { canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D; tex: WebGLTexture; key: string }>();
  private physicsEngine = new LivingPhysicsEngine();
  private startTime = performance.now();
  private frozenTime = 0;
  private wasFrozen = false;
  private shaderRes = { w: 480, h: 270 };
  private disposed = false;

  constructor(canvas: HTMLCanvasElement, options?: { highQualityShaders?: boolean }) {
    this.canvas = canvas;
    if (options?.highQualityShaders) {
      this.shaderRes = { w: 960, h: 540 };
    }
    this.init();
  }

  get isAvailable(): boolean {
    return this.gl !== null;
  }

  private getUni(prog: WebGLProgram, name: string): WebGLUniformLocation | null {
    let map = this.uniformCache.get(prog);
    if (!map) {
      map = new Map();
      this.uniformCache.set(prog, map);
    }
    if (map.has(name)) return map.get(name)!;
    const loc = this.gl!.getUniformLocation(prog, name);
    map.set(name, loc);
    return loc;
  }

  private init(): void {
    const gl = this.canvas.getContext('webgl2', {
      alpha: false,
      antialias: true,
      premultipliedAlpha: true,
      powerPreference: 'high-performance',
      preserveDrawingBuffer: false,
    });
    if (!gl) {
      console.warn('MoGoMap: WebGL2 not available');
      return;
    }
    this.gl = gl;

    // Fullscreen quad VAO for generative shader passes
    const quadVao = gl.createVertexArray();
    gl.bindVertexArray(quadVao);
    const quadBuf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, quadBuf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    this.quadVao = quadVao;

    // Dynamic geometry VAO for warped surfaces
    const dynVao = gl.createVertexArray();
    gl.bindVertexArray(dynVao);
    const posBuf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, posBuf);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);

    const uvBuf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, uvBuf);
    gl.enableVertexAttribArray(1);
    gl.vertexAttribPointer(1, 2, gl.FLOAT, false, 0, 0);

    const idxBuf = gl.createBuffer();
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, idxBuf);

    this.dynVao = dynVao;
    this.dynPosBuf = posBuf;
    this.dynUvBuf = uvBuf;
    this.dynIdxBuf = idxBuf;

    this.compositeProg = this.createProgram(COMPOSITE_VERTEX_SHADER, COMPOSITE_FRAGMENT_SHADER, [
      { idx: 0, name: 'aPos' },
      { idx: 1, name: 'aUv' },
    ]).program;

    this.maskProg = this.createProgram(COMPOSITE_VERTEX_SHADER, MASK_FRAGMENT_SHADER, [
      { idx: 0, name: 'aPos' },
      { idx: 1, name: 'aUv' },
    ]).program;

    // Pre-compile built-in shaders lazily on demand to keep startup instant
    gl.bindVertexArray(null);
  }

  private compileShader(type: number, source: string): { shader: WebGLShader | null; error?: string } {
    const gl = this.gl!;
    const s = gl.createShader(type);
    if (!s) return { shader: null, error: 'Failed to create shader handle' };
    gl.shaderSource(s, source);
    gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) {
      const log = gl.getShaderInfoLog(s) ?? 'Shader compile error';
      gl.deleteShader(s);
      return { shader: null, error: log };
    }
    return { shader: s };
  }

  private createProgram(
    vsSrc: string,
    fsSrc: string,
    attribs: { idx: number; name: string }[],
  ): { program: WebGLProgram | null; error?: string } {
    const gl = this.gl!;
    const vs = this.compileShader(gl.VERTEX_SHADER, vsSrc);
    if (!vs.shader) return { program: null, error: vs.error };
    const fs = this.compileShader(gl.FRAGMENT_SHADER, fsSrc);
    if (!fs.shader) {
      gl.deleteShader(vs.shader);
      return { program: null, error: fs.error };
    }
    const prog = gl.createProgram();
    if (!prog) return { program: null, error: 'Failed to create GL program' };
    gl.attachShader(prog, vs.shader);
    gl.attachShader(prog, fs.shader);
    for (const a of attribs) gl.bindAttribLocation(prog, a.idx, a.name);
    gl.linkProgram(prog);
    gl.deleteShader(vs.shader);
    gl.deleteShader(fs.shader);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
      const log = gl.getProgramInfoLog(prog) ?? 'Program link error';
      gl.deleteProgram(prog);
      return { program: null, error: log };
    }
    return { program: prog };
  }

  /** Validate & compile a custom GLSL fragment snippet for the live editor */
  testCompileCustomGlsl(body: string): CompileResult {
    if (!this.gl) return { ok: false, error: 'WebGL2 unavailable' };
    const full = `${MATERIAL_FRAGMENT_HEADER}\n${body}`;
    const res = this.createProgram(MATERIAL_VERTEX_SHADER, full, [{ idx: 0, name: 'aPos' }]);
    if (!res.program) {
      return { ok: false, error: res.error };
    }
    this.gl.deleteProgram(res.program);
    return { ok: true };
  }

  private getBuiltInProgram(shaderId: string): WebGLProgram | null {
    if (this.shaderPrograms.has(shaderId)) return this.shaderPrograms.get(shaderId)!;
    const def = SHADER_LIBRARY.find((s) => s.id === shaderId) ?? SHADER_LIBRARY[0];
    const full = `${MATERIAL_FRAGMENT_HEADER}\n${def.fragment}`;
    const { program, error } = this.createProgram(MATERIAL_VERTEX_SHADER, full, [{ idx: 0, name: 'aPos' }]);
    if (!program) {
      console.error(`MoGoMap shader "${shaderId}" failed:`, error);
      return null;
    }
    this.shaderPrograms.set(shaderId, program);
    return program;
  }

  private getCustomProgram(sourceId: string, body: string): { prog: WebGLProgram | null; error?: string } {
    const cached = this.customShaderCache.get(sourceId);
    if (cached && cached.code === body) {
      return { prog: cached.prog, error: cached.error };
    }
    if (cached?.prog && this.gl) {
      this.gl.deleteProgram(cached.prog);
    }
    const full = `${MATERIAL_FRAGMENT_HEADER}\n${body}`;
    const { program, error } = this.createProgram(MATERIAL_VERTEX_SHADER, full, [{ idx: 0, name: 'aPos' }]);
    this.customShaderCache.set(sourceId, { code: body, prog: program, error });
    return { prog: program, error };
  }

  private getOrCreateFbo(key: string, w: number, h: number): FboTarget {
    const gl = this.gl!;
    const existing = this.fboTargets.get(key);
    if (existing && existing.width === w && existing.height === h) return existing;
    if (existing) {
      gl.deleteFramebuffer(existing.fbo);
      gl.deleteTexture(existing.tex);
    }
    const tex = gl.createTexture()!;
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);

    const fbo = gl.createFramebuffer()!;
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);

    const target = { fbo, tex, width: w, height: h };
    this.fboTargets.set(key, target);
    return target;
  }

  private getOrCreateCanvasCache(key: string, w: number, h: number): CanvasCache {
    const gl = this.gl!;
    const existing = this.canvasCaches.get(key);
    if (existing && existing.canvas.width === w && existing.canvas.height === h) return existing;
    if (existing) {
      gl.deleteTexture(existing.tex);
    }
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d')!;
    const tex = gl.createTexture()!;
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    const cache: CanvasCache = { canvas, ctx, tex };
    this.canvasCaches.set(key, cache);
    return cache;
  }

  private uploadTexture(tex: WebGLTexture, el: TexImageSource): void {
    const gl = this.gl!;
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, el);
  }

  private resolveSourceTexture(
    source: Source,
    surface: Surface,
    timeSec: number,
    audio: AudioMetrics,
    getMediaEl?: MediaElementLookup,
    frameShaderCache?: Map<string, { tex: WebGLTexture; invertV: boolean }>,
    allSurfaces: Surface[] = [],
  ): { tex: WebGLTexture; invertV: boolean } | null {
    const gl = this.gl!;

    if (source.type === 'shader') {
      const colA = surface.fx.colorA || source.color || '#ff6b2b';
      const colB = surface.fx.colorB || source.colorB || '#22d3ee';
      const react = surface.fx.audioReactive ? surface.fx.audioAmount : 0;
      const dedupKey = `${source.id}|${source.shaderId ?? ''}|${colA}|${colB}|${surface.fx.speed.toFixed(2)}|${surface.fx.scale.toFixed(2)}|${react.toFixed(2)}`;
      const reused = frameShaderCache?.get(dedupKey);
      if (reused) return reused;

      const fboKey = `shader_${surface.id}`;
      const target = this.getOrCreateFbo(fboKey, this.shaderRes.w, this.shaderRes.h);
      const prog = source.customGlsl
        ? (this.getCustomProgram(source.id, source.customGlsl).prog ?? this.getBuiltInProgram(source.shaderId ?? 'aurora'))
        : this.getBuiltInProgram(source.shaderId ?? 'aurora');
      if (!prog) return null;

      gl.bindFramebuffer(gl.FRAMEBUFFER, target.fbo);
      gl.viewport(0, 0, target.width, target.height);
      gl.disable(gl.BLEND);
      gl.useProgram(prog);
      gl.bindVertexArray(this.quadVao);

      const cA = hexToRgb(colA);
      const cB = hexToRgb(colB);

      gl.uniform1f(this.getUni(prog, 'uTime'), timeSec);
      gl.uniform2f(this.getUni(prog, 'uResolution'), target.width, target.height);
      gl.uniform3f(this.getUni(prog, 'uColorA'), cA[0], cA[1], cA[2]);
      gl.uniform3f(this.getUni(prog, 'uColorB'), cB[0], cB[1], cB[2]);
      gl.uniform1f(this.getUni(prog, 'uSpeed'), surface.fx.speed);
      gl.uniform1f(this.getUni(prog, 'uScale'), surface.fx.scale);
      gl.uniform1f(this.getUni(prog, 'uBass'), audio.bass * react);
      gl.uniform1f(this.getUni(prog, 'uMid'), audio.mid * react);
      gl.uniform1f(this.getUni(prog, 'uHigh'), audio.high * react);
      gl.uniform1f(this.getUni(prog, 'uBeat'), audio.beat * react);

      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      const result = { tex: target.tex, invertV: false };
      frameShaderCache?.set(dedupKey, result);
      return result;
    }

    if (source.type === 'color') {
      const cA = source.color ?? '#ff6b2b';
      const cB = source.colorB ?? cA;
      const angle = source.gradientAngle ?? 135;
      const key = `${cA}_${cB}_${angle}`;
      let entry = this.solidTextures.get(source.id);
      if (!entry || entry.key !== key) {
        const cache = this.getOrCreateCanvasCache(`solid_${source.id}`, 128, 128);
        const rad = (angle * Math.PI) / 180;
        const g = cache.ctx.createLinearGradient(
          64 - Math.cos(rad) * 64,
          64 - Math.sin(rad) * 64,
          64 + Math.cos(rad) * 64,
          64 + Math.sin(rad) * 64,
        );
        g.addColorStop(0, cA);
        g.addColorStop(1, cB);
        cache.ctx.fillStyle = g;
        cache.ctx.fillRect(0, 0, 128, 128);
        this.uploadTexture(cache.tex, cache.canvas);
        entry = { key, tex: cache.tex };
        this.solidTextures.set(source.id, entry);
      }
      return { tex: entry.tex, invertV: true };
    }

    if (source.type === 'test-pattern') {
      const pat = source.testPattern ?? 'mogo4-focus';
      const cache = this.getOrCreateCanvasCache(`pat_${source.id}`, 1280, 720);
      if (cache.lastKey !== pat) {
        drawTestPattern(cache.ctx, 1280, 720, pat);
        this.uploadTexture(cache.tex, cache.canvas);
        cache.lastKey = pat;
      }
      return { tex: cache.tex, invertV: true };
    }

    if (source.type === 'countdown') {
      const cache = this.getOrCreateCanvasCache(`cd_${source.id}`, 1280, 720);
      const nowMs = Date.now();
      const targetMs =
        source.countdownTestEndAt && source.countdownTestEndAt > 0
          ? source.countdownTestEndAt
          : source.countdownTarget && source.countdownTarget !== 'nye-next'
            ? Date.parse(source.countdownTarget) || getNextNewYearTimestamp()
            : getNextNewYearTimestamp();
      const isUrgent = targetMs - nowMs <= 11_000;
      const cfgKey = `${source.subtitle}_${source.countdownCelebrationText}_${source.countdownTarget}_${source.countdownTestEndAt}_${source.color}_${source.colorB}`;
      if (isUrgent || cache.lastKey !== cfgKey || !cache.lastDrawMs || nowMs - cache.lastDrawMs >= 100) {
        drawCountdownSource(cache.ctx, 1280, 720, source, nowMs, timeSec);
        this.uploadTexture(cache.tex, cache.canvas);
        cache.lastKey = cfgKey;
        cache.lastDrawMs = nowMs;
      }
      return { tex: cache.tex, invertV: true };
    }

    if (source.type === 'text') {
      const cache = this.getOrCreateCanvasCache(`txt_${source.id}`, 1280, 720);
      const nowMs = Date.now();
      const cfgKey = `${source.text}_${source.subtitle}_${source.fontStyle}_${source.color}_${source.colorB}_${source.textGlow}_${source.textBgTransparent}`;
      if (cache.lastKey !== cfgKey || !cache.lastDrawMs || nowMs - cache.lastDrawMs >= 50) {
        drawTextSource(cache.ctx, 1280, 720, source, timeSec);
        this.uploadTexture(cache.tex, cache.canvas);
        cache.lastKey = cfgKey;
        cache.lastDrawMs = nowMs;
      }
      return { tex: cache.tex, invertV: true };
    }

    if (source.type === 'doodle') {
      const cache = this.getOrCreateCanvasCache(`doodle_${source.id}`, 1280, 720);
      const strokes = source.doodleStrokes ?? [];
      const key = `${strokes.length}_${strokes.reduce((acc, st) => acc + st.points.length, 0)}_${strokes[strokes.length - 1]?.color ?? ''}`;
      if (cache.lastKey !== key) {
        drawDoodleSource(cache.ctx, 1280, 720, source);
        this.uploadTexture(cache.tex, cache.canvas);
        cache.lastKey = key;
      }
      return { tex: cache.tex, invertV: true };
    }

    if (source.type === 'model3d') {
      const cache = this.getOrCreateCanvasCache(`m3d_${source.id}`, 720, 720);
      const nowMs = Date.now();
      const reactBass = surface.fx.audioReactive ? audio.bass * surface.fx.audioAmount : 0;
      const cfgKey = `${source.model3dPreset}_${source.model3dWireframe}_${source.model3dAutoRotate}_${source.model3dYaw}_${source.model3dPitch}_${source.model3dZoom}_${source.color}_${source.colorB}_${source.model3dData?.vertices.length ?? 0}`;
      if (
        source.model3dAutoRotate !== false ||
        reactBass > 0.04 ||
        cache.lastKey !== cfgKey ||
        !cache.lastDrawMs ||
        nowMs - cache.lastDrawMs >= 33
      ) {
        drawModel3DSource(cache.ctx, 720, 720, source, timeSec * surface.fx.speed, reactBass);
        this.uploadTexture(cache.tex, cache.canvas);
        cache.lastKey = cfgKey;
        cache.lastDrawMs = nowMs;
      }
      return { tex: cache.tex, invertV: true };
    }

    if (source.type === 'physics') {
      const cache = this.getOrCreateCanvasCache(`phys_${source.id}`, 640, 360);
      const obstacles = extractObstaclesFromSurfaces(allSurfaces, surface.id);
      const reactBass = surface.fx.audioReactive ? audio.bass * surface.fx.audioAmount : 0;
      const reactBeat = surface.fx.audioReactive ? audio.beat * surface.fx.audioAmount : 0;
      this.physicsEngine.stepAndDraw(
        source.id,
        cache.ctx,
        640,
        360,
        source,
        obstacles,
        surface.fx.colorA || source.color || '#e8f5ff',
        surface.fx.colorB || source.colorB || '#22d3ee',
        surface.fx.speed,
        reactBass,
        reactBeat,
      );
      this.uploadTexture(cache.tex, cache.canvas);
      return { tex: cache.tex, invertV: true };
    }

    if (source.type === 'image' || source.type === 'video' || source.type === 'camera' || source.type === 'screen') {
      const el = getMediaEl?.(source.id);
      if (!el) return null;
      if (el instanceof HTMLVideoElement && el.readyState < 2) return null;
      if (el instanceof HTMLImageElement && (!el.complete || el.naturalWidth === 0)) return null;

      let tex = this.mediaTextures.get(source.id);
      if (!tex) {
        tex = gl.createTexture()!;
        gl.bindTexture(gl.TEXTURE_2D, tex);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
        this.mediaTextures.set(source.id, tex);
      }
      try {
        this.uploadTexture(tex, el);
        return { tex, invertV: true };
      } catch {
        return null;
      }
    }

    return null;
  }

  private buildMaskTexture(surface: Surface): WebGLTexture {
    const gl = this.gl!;
    const pts = surface.smoothPolygon
      ? tessellateBezierPolygon(surface.points, surface.bezierTension ?? 0.55, 6)
      : surface.points;
    const key = `${JSON.stringify(pts)}_${surface.maskInverted}_${surface.maskFeather}_${surface.bezierTension ?? 0.55}`;
    const existing = this.maskCaches.get(surface.id);
    if (existing && existing.key === key) return existing.tex;

    const w = 640;
    const h = 360;
    const canvas = existing?.canvas ?? document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = existing?.ctx ?? canvas.getContext('2d')!;
    const tex = existing?.tex ?? gl.createTexture()!;

    ctx.clearRect(0, 0, w, h);
    const blurPx = Math.max(0, surface.maskFeather * Math.min(w, h));
    const drawPolyPath = () => {
      ctx.beginPath();
      pts.forEach((p, idx) => {
        if (idx === 0) ctx.moveTo(p.x * w, p.y * h);
        else ctx.lineTo(p.x * w, p.y * h);
      });
      ctx.closePath();
    };

    ctx.save();
    // Apply soft feather using shadow/blur compatible with older Chromium & Safari
    if (blurPx > 0.5 && typeof ctx.filter === 'string') {
      ctx.filter = `blur(${blurPx.toFixed(1)}px)`;
    }

    if (surface.maskInverted) {
      // Mask everything OUTSIDE the polygon
      ctx.fillStyle = '#000000';
      ctx.beginPath();
      ctx.rect(-blurPx * 2, -blurPx * 2, w + blurPx * 4, h + blurPx * 4);
      pts.forEach((p, idx) => {
        if (idx === 0) ctx.moveTo(p.x * w, p.y * h);
        else ctx.lineTo(p.x * w, p.y * h);
      });
      ctx.closePath();
      ctx.fill('evenodd');
    } else {
      // Standard subtractive hole blackout INSIDE polygon
      ctx.fillStyle = '#000000';
      drawPolyPath();
      ctx.fill();
    }
    ctx.restore();

    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, canvas);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);

    this.maskCaches.set(surface.id, { canvas, ctx, tex, key });
    return tex;
  }

  private uploadSurfaceGeometry(surface: Surface): { indexCount: number; useHomography: boolean; invH: Float32Array | null } {
    const gl = this.gl!;
    let ptsKey = `${surface.type}|${surface.meshCols}x${surface.meshRows}|${surface.smoothMesh !== false ? 1 : 0}|${surface.smoothPolygon ? 1 : 0}|${(surface.bezierTension ?? 0.55).toFixed(2)}|`;
    for (let i = 0; i < surface.points.length; i++) {
      ptsKey += `${surface.points[i].x.toFixed(4)},${surface.points[i].y.toFixed(4)};`;
    }

    let cached = this.geoCache.get(surface.id);
    if (!cached || cached.key !== ptsKey) {
      let positions: number[] = [];
      let uvs: number[] = [];
      let indices: number[] = [];
      let useHomography = false;
      let invH: Float32Array | null = null;

      if ((surface.type === 'quad' || surface.type === 'circle') && surface.points.length >= 4) {
        const pts = surface.points.slice(0, 4);
        const invMat = computeInverseHomography(pts);
        if (invMat) {
          useHomography = true;
          invH = mat3ToGlColumnMajor(invMat);
        }
        positions = [
          pts[0].x, pts[0].y,
          pts[1].x, pts[1].y,
          pts[2].x, pts[2].y,
          pts[3].x, pts[3].y,
        ];
        uvs = [0, 0, 1, 0, 1, 1, 0, 1];
        indices = [0, 1, 2, 0, 2, 3];
      } else if (surface.type === 'triangle' && surface.points.length >= 3) {
        const pts = surface.points.slice(0, 3);
        positions = [pts[0].x, pts[0].y, pts[1].x, pts[1].y, pts[2].x, pts[2].y];
        uvs = [0.5, 0, 1, 1, 0, 1];
        indices = [0, 1, 2];
      } else if (surface.type === 'mesh') {
        const cols = Math.max(1, surface.meshCols);
        const rows = Math.max(1, surface.meshRows);
        const expected = (cols + 1) * (rows + 1);
        if (surface.points.length >= expected) {
          if (surface.smoothMesh !== false) {
            const tess = tessellateSmoothMesh(surface.points, cols, rows, 4);
            positions = tess.positions;
            uvs = tess.uvs;
            indices = tess.indices;
          } else {
            for (let r = 0; r <= rows; r++) {
              for (let c = 0; c <= cols; c++) {
                const p = surface.points[r * (cols + 1) + c];
                positions.push(p.x, p.y);
                uvs.push(c / cols, r / rows);
              }
            }
            for (let r = 0; r < rows; r++) {
              for (let c = 0; c < cols; c++) {
                const i00 = r * (cols + 1) + c;
                const i10 = i00 + 1;
                const i01 = i00 + cols + 1;
                const i11 = i01 + 1;
                indices.push(i00, i10, i11, i00, i11, i01);
              }
            }
          }
        }
      } else if (surface.type === 'polygon' && surface.points.length >= 3) {
        const polyPts = surface.smoothPolygon
          ? tessellateBezierPolygon(surface.points, surface.bezierTension ?? 0.55, 6)
          : surface.points;
        const b = getBounds(polyPts);
        for (const p of polyPts) {
          positions.push(p.x, p.y);
          uvs.push((p.x - b.minX) / b.width, (p.y - b.minY) / b.height);
        }
        indices = triangulatePolygon(polyPts);
      }

      cached = {
        key: ptsKey,
        positions: new Float32Array(positions),
        uvs: new Float32Array(uvs),
        indices: new Uint16Array(indices),
        useHomography,
        invH,
      };
      this.geoCache.set(surface.id, cached);
    }

    gl.bindVertexArray(this.dynVao);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.dynPosBuf);
    gl.bufferData(gl.ARRAY_BUFFER, cached.positions, gl.DYNAMIC_DRAW);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.dynUvBuf);
    gl.bufferData(gl.ARRAY_BUFFER, cached.uvs, gl.DYNAMIC_DRAW);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, this.dynIdxBuf);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, cached.indices, gl.DYNAMIC_DRAW);

    return { indexCount: cached.indices.length, useHomography: cached.useHomography, invH: cached.invH };
  }

  private drawFullscreenQuad(tex: WebGLTexture, prog: WebGLProgram, opacity = 1): void {
    const gl = this.gl!;
    gl.bindVertexArray(this.dynVao);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.dynPosBuf);
    gl.bufferData(gl.ARRAY_BUFFER, this.fsPosBufData, gl.DYNAMIC_DRAW);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.dynUvBuf);
    gl.bufferData(gl.ARRAY_BUFFER, this.fsPosBufData, gl.DYNAMIC_DRAW);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, this.dynIdxBuf);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, this.fsIdxBufData, gl.DYNAMIC_DRAW);

    gl.useProgram(prog);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.uniform1i(this.getUni(prog, 'uMaskTex'), 0);
    gl.uniform1f(this.getUni(prog, 'uOpacity'), opacity);
    gl.drawElements(gl.TRIANGLES, 6, gl.UNSIGNED_SHORT, 0);
  }

  render(
    project: Project,
    audio: AudioMetrics,
    getMediaEl?: MediaElementLookup,
    onPostRender?: (canvas: HTMLCanvasElement) => void,
  ): void {
    const gl = this.gl;
    if (!gl || !this.compositeProg || !this.maskProg || this.disposed) return;

    // Respect Admin Performance Profile dynamically (great for HP EliteBook iGPU & iPhone battery!)
    const prof = project.settings.performanceProfile ?? 'balanced';
    if (prof === 'eco') {
      this.shaderRes = { w: 384, h: 216 };
    } else if (prof === 'ultra') {
      this.shaderRes = { w: 960, h: 540 };
    } else {
      this.shaderRes = typeof window !== 'undefined' && window.innerWidth > 960 ? { w: 720, h: 405 } : { w: 480, h: 270 };
    }

    const nowSec = (performance.now() - this.startTime) / 1000;
    if (project.settings.freezeFrame) {
      if (!this.wasFrozen) {
        this.frozenTime = nowSec;
        this.wasFrozen = true;
      }
    } else {
      this.wasFrozen = false;
    }
    const t = project.settings.freezeFrame ? this.frozenTime : nowSec;

    const cw = this.canvas.width;
    const ch = this.canvas.height;
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, cw, ch);

    if (project.settings.blackout) {
      gl.clearColor(0, 0, 0, 1);
      gl.clear(gl.COLOR_BUFFER_BIT);
      onPostRender?.(this.canvas);
      return;
    }

    if (project.settings.masterFlash) {
      gl.clearColor(1.0, 0.96, 0.86, 1);
      gl.clear(gl.COLOR_BUFFER_BIT);
      onPostRender?.(this.canvas);
      return;
    }

    const bg = hexToRgb(project.settings.backgroundColor || '#000000');
    gl.clearColor(bg[0], bg[1], bg[2], 1);
    gl.clear(gl.COLOR_BUFFER_BIT);

    // Full-output test pattern override (for quick MoGo 4 Laser focusing & camera calibration)
    if (project.settings.outputTestPattern) {
      const cache = this.getOrCreateCanvasCache('global_test_pattern', 1280, 720);
      if (cache.lastKey !== project.settings.outputTestPattern) {
        drawTestPattern(cache.ctx, 1280, 720, project.settings.outputTestPattern);
        this.uploadTexture(cache.tex, cache.canvas);
        cache.lastKey = project.settings.outputTestPattern;
      }
      this.drawSimpleQuad(cache.tex, true);
      onPostRender?.(this.canvas);
      return;
    }

    const groupMap = new Map((project.groups ?? []).map((g) => [g.id, g]));
    const isSurfaceVisible = (s: Surface): boolean => {
      if (!s.visible) return false;
      if (s.groupId) {
        const grp = groupMap.get(s.groupId);
        if (grp && !grp.visible) return false;
      }
      return true;
    };

    const soloId = project.settings.soloSurfaceId;
    const hasSolo = Boolean(soloId && project.surfaces.some((s) => s.id === soloId));
    const sorted = [...project.surfaces].sort((a, b) => a.zIndex - b.zIndex);
    const sourceMap = new Map<string, Source>(project.sources.map((s) => [s.id, s]));

    // Prepare source textures before main compositing (with frame-level shader FBO dedup!)
    const prepared = new Map<string, { tex: WebGLTexture; invertV: boolean }>();
    const frameShaderCache = new Map<string, { tex: WebGLTexture; invertV: boolean }>();
    for (const surface of sorted) {
      if (!isSurfaceVisible(surface) || surface.type === 'mask' || !surface.sourceId) continue;
      if (hasSolo && surface.id !== soloId) continue;
      const src = sourceMap.get(surface.sourceId);
      if (!src) continue;
      const res = this.resolveSourceTexture(src, surface, t, audio, getMediaEl, frameShaderCache, sorted);
      if (res) prepared.set(surface.id, res);
    }

    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, cw, ch);
    gl.enable(gl.BLEND);

    for (const surface of sorted) {
      if (!isSurfaceVisible(surface)) continue;
      if (hasSolo && surface.id !== soloId && surface.type !== 'mask') continue;

      const grp = surface.groupId ? groupMap.get(surface.groupId) : undefined;
      const groupOpacity = grp ? grp.opacity : 1;

      if (surface.type === 'mask') {
        if (hasSolo && surface.id !== soloId) continue;
        if (surface.points.length < 3) continue;
        const maskTex = this.buildMaskTexture(surface);
        gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
        this.drawFullscreenQuad(maskTex, this.maskProg, surface.fx.opacity * groupOpacity);
        continue;
      }

      const texInfo = prepared.get(surface.id);
      if (!texInfo) continue;

      const geo = this.uploadSurfaceGeometry(surface);
      if (geo.indexCount === 0) continue;

      // Apply blend mode (premultiplied alpha pipeline)
      switch (surface.blendMode) {
        case 'additive':
          gl.blendFunc(gl.ONE, gl.ONE);
          break;
        case 'screen':
          gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_COLOR);
          break;
        case 'multiply':
          gl.blendFunc(gl.DST_COLOR, gl.ONE_MINUS_SRC_ALPHA);
          break;
        default:
          gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
          break;
      }

      const prog = this.compositeProg;
      gl.useProgram(prog);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, texInfo.tex);

      const fx = surface.fx;
      const border = fx.border;
      const bCol = hexToRgb(border?.color || '#ffd25a');
      const target = fx.audioTarget ?? 'all';
      const reactAmt = fx.audioReactive ? fx.audioAmount : 0;
      const kickOrBeat = Math.max(audio.beat, audio.kick ?? 0);
      const dynBrightness =
        fx.brightness * (reactAmt > 0 && (target === 'brightness' || target === 'all') ? 1 + kickOrBeat * 0.35 * reactAmt : 1);
      const dynHue =
        fx.hue + (reactAmt > 0 && target === 'hue' ? (audio.mid * 90 + (audio.snare ?? 0) * 60) * reactAmt : 0);
      const borderBeatBoost =
        reactAmt > 0 && (target === 'border' || target === 'all') ? 1 + kickOrBeat * 0.55 * reactAmt : 1;

      gl.uniform1i(this.getUni(prog, 'uTex'), 0);
      gl.uniform1i(this.getUni(prog, 'uUseHomography'), geo.useHomography ? 1 : 0);
      if (geo.invH) {
        gl.uniformMatrix3fv(this.getUni(prog, 'uInvHomography'), false, geo.invH);
      }
      gl.uniform1i(this.getUni(prog, 'uIsCircle'), surface.type === 'circle' ? 1 : 0);
      gl.uniform1i(this.getUni(prog, 'uFlipX'), fx.flipX ? 1 : 0);
      gl.uniform1i(this.getUni(prog, 'uFlipY'), fx.flipY ? 1 : 0);
      gl.uniform1f(this.getUni(prog, 'uRotation'), (fx.rotation * Math.PI) / 180);
      gl.uniform4f(this.getUni(prog, 'uCrop'), fx.crop.x, fx.crop.y, fx.crop.w, fx.crop.h);
      gl.uniform1f(this.getUni(prog, 'uOpacity'), fx.opacity * groupOpacity);
      gl.uniform1f(this.getUni(prog, 'uBrightness'), dynBrightness);
      gl.uniform1f(this.getUni(prog, 'uContrast'), fx.contrast);
      gl.uniform1f(this.getUni(prog, 'uSaturation'), fx.saturation);
      gl.uniform1f(this.getUni(prog, 'uHue'), (dynHue * Math.PI) / 180);
      gl.uniform1f(this.getUni(prog, 'uGamma'), fx.gamma);
      gl.uniform4f(this.getUni(prog, 'uFeather'), fx.feather.top, fx.feather.right, fx.feather.bottom, fx.feather.left);
      gl.uniform1f(this.getUni(prog, 'uFeatherGamma'), fx.feather.gamma);
      gl.uniform1i(this.getUni(prog, 'uBt2020Boost'), project.settings.bt2020Boost ? 1 : 0);
      gl.uniform1f(this.getUni(prog, 'uBlackFloor'), project.settings.blackFloorClamp);
      gl.uniform1f(this.getUni(prog, 'uMasterBrightness'), project.settings.masterBrightness);
      gl.uniform1i(this.getUni(prog, 'uInvertV'), texInfo.invertV ? 1 : 0);
      gl.uniform1i(this.getUni(prog, 'uBorderEnabled'), border?.enabled ? 1 : 0);
      gl.uniform1f(this.getUni(prog, 'uBorderWidth'), border?.width ?? 0.016);
      gl.uniform3f(this.getUni(prog, 'uBorderColor'), bCol[0], bCol[1], bCol[2]);
      gl.uniform1i(this.getUni(prog, 'uBorderAnimated'), border?.animated ? 1 : 0);
      gl.uniform1f(this.getUni(prog, 'uBorderIntensity'), (border?.intensity ?? 1.15) * borderBeatBoost);
      gl.uniform1f(this.getUni(prog, 'uTime'), t);
      gl.uniform1f(this.getUni(prog, 'uKaleido'), fx.kaleido ?? 0);
      gl.uniform1f(this.getUni(prog, 'uGlitch'), fx.glitch ?? 0);
      gl.uniform1f(this.getUni(prog, 'uScanlines'), fx.scanlines ?? 0);
      gl.uniform1f(this.getUni(prog, 'uGlow'), fx.glow ?? 0);
      gl.uniform1f(this.getUni(prog, 'uStrobe'), fx.strobe ?? 0);
      gl.uniform1i(this.getUni(prog, 'uInvert'), fx.invert ? 1 : 0);

      gl.drawElements(gl.TRIANGLES, geo.indexCount, gl.UNSIGNED_SHORT, 0);
    }

    gl.bindVertexArray(null);
    onPostRender?.(this.canvas);
  }

  private drawSimpleQuad(tex: WebGLTexture, invertV: boolean): void {
    const gl = this.gl!;
    const prog = this.compositeProg!;
    gl.disable(gl.BLEND);
    gl.useProgram(prog);
    gl.bindVertexArray(this.dynVao);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.dynPosBuf);
    gl.bufferData(gl.ARRAY_BUFFER, this.fsPosBufData, gl.DYNAMIC_DRAW);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.dynUvBuf);
    gl.bufferData(gl.ARRAY_BUFFER, this.fsPosBufData, gl.DYNAMIC_DRAW);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, this.dynIdxBuf);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, this.fsIdxBufData, gl.DYNAMIC_DRAW);

    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.uniform1i(this.getUni(prog, 'uTex'), 0);
    gl.uniform1i(this.getUni(prog, 'uUseHomography'), 0);
    gl.uniform1i(this.getUni(prog, 'uIsCircle'), 0);
    gl.uniform1i(this.getUni(prog, 'uFlipX'), 0);
    gl.uniform1i(this.getUni(prog, 'uFlipY'), 0);
    gl.uniform1f(this.getUni(prog, 'uRotation'), 0);
    gl.uniform4f(this.getUni(prog, 'uCrop'), 0, 0, 1, 1);
    gl.uniform1f(this.getUni(prog, 'uOpacity'), 1);
    gl.uniform1f(this.getUni(prog, 'uBrightness'), 1);
    gl.uniform1f(this.getUni(prog, 'uContrast'), 1);
    gl.uniform1f(this.getUni(prog, 'uSaturation'), 1);
    gl.uniform1f(this.getUni(prog, 'uHue'), 0);
    gl.uniform1f(this.getUni(prog, 'uGamma'), 1);
    gl.uniform4f(this.getUni(prog, 'uFeather'), 0, 0, 0, 0);
    gl.uniform1f(this.getUni(prog, 'uFeatherGamma'), 1);
    gl.uniform1i(this.getUni(prog, 'uBt2020Boost'), 0);
    gl.uniform1f(this.getUni(prog, 'uBlackFloor'), 0);
    gl.uniform1f(this.getUni(prog, 'uMasterBrightness'), 1);
    gl.uniform1i(this.getUni(prog, 'uInvertV'), invertV ? 1 : 0);
    gl.uniform1i(this.getUni(prog, 'uBorderEnabled'), 0);
    gl.uniform1f(this.getUni(prog, 'uKaleido'), 0);
    gl.uniform1f(this.getUni(prog, 'uGlitch'), 0);
    gl.uniform1f(this.getUni(prog, 'uScanlines'), 0);
    gl.uniform1f(this.getUni(prog, 'uGlow'), 0);
    gl.uniform1f(this.getUni(prog, 'uStrobe'), 0);
    gl.uniform1i(this.getUni(prog, 'uInvert'), 0);
    gl.drawElements(gl.TRIANGLES, 6, gl.UNSIGNED_SHORT, 0);
  }

  dispose(): void {
    this.disposed = true;
    const gl = this.gl;
    if (!gl) return;
    this.shaderPrograms.forEach((p) => gl.deleteProgram(p));
    this.customShaderCache.forEach((v) => v.prog && gl.deleteProgram(v.prog));
    this.fboTargets.forEach((t) => {
      gl.deleteFramebuffer(t.fbo);
      gl.deleteTexture(t.tex);
    });
    this.mediaTextures.forEach((t) => gl.deleteTexture(t));
    this.canvasCaches.forEach((c) => gl.deleteTexture(c.tex));
    this.maskCaches.forEach((m) => gl.deleteTexture(m.tex));
    this.uniformCache.clear();
    this.geoCache.clear();
    if (this.compositeProg) gl.deleteProgram(this.compositeProg);
    if (this.maskProg) gl.deleteProgram(this.maskProg);
    this.gl = null;
  }
}
