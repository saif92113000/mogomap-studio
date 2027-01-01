import type { PhysicsMode, Point, Source, Surface } from './types.js';

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  alpha: number;
  hueMix: number;
  life: number;
  resting: number; // frames resting on an obstacle ledge (for snow piling)
}

export interface ObstacleBox {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
}

const MAX_PARTICLES = 140;

/**
 * Extract bounding boxes of physical wall obstacles (TV masks, frames, foreground objects)
 * so Living Physics particles actually land, pile up, splash, and bounce off them!
 */
export function extractObstaclesFromSurfaces(surfaces: Surface[], ignoreSurfaceId: string): ObstacleBox[] {
  const boxes: ObstacleBox[] = [];
  for (const s of surfaces) {
    if (!s.visible || s.id === ignoreSurfaceId || s.points.length < 3) continue;
    let minX = 1;
    let maxX = 0;
    let minY = 1;
    let maxY = 0;
    for (const p of s.points) {
      if (p.x < minX) minX = p.x;
      if (p.x > maxX) maxX = p.x;
      if (p.y < minY) minY = p.y;
      if (p.y > maxY) maxY = p.y;
    }
    const w = maxX - minX;
    const h = maxY - minY;
    // Ignore full-canvas background walls (>88% area) so particles don't collide with the background itself
    if (w * h > 0.78 || w < 0.03 || h < 0.03) continue;
    boxes.push({ minX, maxX, minY, maxY });
  }
  return boxes;
}

function parseHexToRgb(hex: string | undefined, fallback: [number, number, number]): [number, number, number] {
  if (!hex || !/^#[0-9a-fA-F]{6}$/.test(hex)) return fallback;
  return [
    parseInt(hex.slice(1, 3), 16),
    parseInt(hex.slice(3, 5), 16),
    parseInt(hex.slice(5, 7), 16),
  ];
}

function mixColor(a: [number, number, number], b: [number, number, number], t: number, alpha: number): string {
  const r = Math.round(a[0] + (b[0] - a[0]) * t);
  const g = Math.round(a[1] + (b[1] - a[1]) * t);
  const bl = Math.round(a[2] + (b[2] - a[2]) * t);
  return `rgba(${r},${g},${bl},${alpha.toFixed(2)})`;
}

/**
 * Ultra-fast (<2% CPU) 60fps Living Physics Sandbox for projection mapping.
 * Snow piles on TV bezels & frames, Neon Rain splashes off shelves, Diwali Sparks rise around objects,
 * and Laser Orbs bounce dynamically across your room!
 */
export class LivingPhysicsEngine {
  private particles = new Map<string, Particle[]>();
  private lastMode = new Map<string, PhysicsMode>();

  private spawn(mode: PhysicsMode, randomY: boolean): Particle {
    if (mode === 'sparks') {
      return {
        x: Math.random(),
        y: randomY ? Math.random() : 1.02,
        vx: (Math.random() - 0.5) * 0.004,
        vy: -(0.003 + Math.random() * 0.007),
        size: 1.8 + Math.random() * 3.4,
        alpha: 0.65 + Math.random() * 0.35,
        hueMix: Math.random(),
        life: 90 + Math.random() * 140,
        resting: 0,
      };
    }
    if (mode === 'rain') {
      return {
        x: Math.random(),
        y: randomY ? Math.random() : -0.04,
        vx: -0.0012 + (Math.random() - 0.5) * 0.0008,
        vy: 0.018 + Math.random() * 0.018,
        size: 1.2 + Math.random() * 1.4,
        alpha: 0.55 + Math.random() * 0.4,
        hueMix: Math.random(),
        life: 100,
        resting: 0,
      };
    }
    if (mode === 'orbs') {
      const ang = Math.random() * Math.PI * 2;
      const spd = 0.004 + Math.random() * 0.0055;
      return {
        x: 0.1 + Math.random() * 0.8,
        y: 0.1 + Math.random() * 0.8,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd,
        size: 4 + Math.random() * 7.5,
        alpha: 0.85,
        hueMix: Math.random(),
        life: 999,
        resting: 0,
      };
    }
    // Default: 'snow'
    return {
      x: Math.random(),
      y: randomY ? Math.random() : -0.03,
      vx: (Math.random() - 0.5) * 0.0018,
      vy: 0.0022 + Math.random() * 0.0038,
      size: 2.0 + Math.random() * 3.6,
      alpha: 0.6 + Math.random() * 0.38,
      hueMix: Math.random(),
      life: 180 + Math.random() * 140,
      resting: 0,
    };
  }

  stepAndDraw(
    sourceId: string,
    ctx: CanvasRenderingContext2D,
    w: number,
    h: number,
    source: Source,
    obstacles: ObstacleBox[],
    colorA: string,
    colorB: string,
    speed: number,
    bass: number,
    beat: number,
  ): void {
    const mode: PhysicsMode = source.physicsMode ?? 'snow';
    const density = Math.max(0.2, Math.min(2, source.physicsDensity ?? 1));
    const gravity = Math.max(0.2, Math.min(2, source.physicsGravity ?? 1));
    const targetCount = Math.max(18, Math.min(MAX_PARTICLES, Math.round((mode === 'orbs' ? 36 : 110) * density)));

    let list = this.particles.get(sourceId);
    if (!list || this.lastMode.get(sourceId) !== mode) {
      list = Array.from({ length: targetCount }, () => this.spawn(mode, true));
      this.particles.set(sourceId, list);
      this.lastMode.set(sourceId, mode);
    }
    while (list.length < targetCount) list.push(this.spawn(mode, false));
    if (list.length > targetCount) list.length = targetCount;

    const rgbA = parseHexToRgb(colorA, mode === 'snow' ? [232, 245, 255] : [255, 210, 90]);
    const rgbB = parseHexToRgb(colorB, mode === 'rain' ? [34, 211, 238] : [255, 107, 43]);

    // Subtle motion trail for rain/orbs/sparks, crisp clear for snow
    ctx.globalCompositeOperation = 'source-over';
    ctx.fillStyle = mode === 'snow' ? 'rgba(0,0,0,0.42)' : mode === 'orbs' ? 'rgba(0,0,0,0.22)' : 'rgba(0,0,0,0.34)';
    ctx.fillRect(0, 0, w, h);

    // Faint glowing rim hint on obstacle ledges so collisions look magical on dark walls
    if (obstacles.length > 0) {
      ctx.strokeStyle = mixColor(rgbB, rgbA, 0.5, 0.22 + beat * 0.22);
      ctx.lineWidth = 2;
      for (const box of obstacles) {
        ctx.beginPath();
        ctx.moveTo(box.minX * w, box.minY * h);
        ctx.lineTo(box.maxX * w, box.minY * h);
        ctx.stroke();
      }
    }

    ctx.globalCompositeOperation = 'lighter';
    const dt = Math.max(0.25, Math.min(2.4, speed)) * gravity;
    const boost = 1 + bass * 0.65;

    for (let i = 0; i < list.length; i++) {
      const p = list[i];

      if (mode === 'snow') {
        if (p.resting > 0) {
          p.resting--;
          p.x += (Math.random() - 0.5) * 0.0005; // subtle slide on ledge
          if (p.resting <= 0) {
            list[i] = this.spawn(mode, false);
            continue;
          }
        } else {
          const prevY = p.y;
          p.x += (p.vx + Math.sin(p.y * 18 + i) * 0.0008) * dt;
          p.y += p.vy * dt * boost;
          // Land & pile on top edges of TV/frames/objects!
          for (const box of obstacles) {
            if (p.x >= box.minX && p.x <= box.maxX && prevY <= box.minY && p.y >= box.minY) {
              p.y = box.minY - 0.002;
              p.resting = 45 + Math.floor(Math.random() * 65);
              break;
            }
          }
          if (p.y > 1.03 || p.x < -0.05 || p.x > 1.05) {
            list[i] = this.spawn(mode, false);
            continue;
          }
        }
        const px = p.x * w;
        const py = p.y * h;
        ctx.fillStyle = mixColor(rgbA, rgbB, p.hueMix * 0.35, p.alpha);
        ctx.beginPath();
        ctx.arc(px, py, p.size * (1 + beat * 0.25), 0, Math.PI * 2);
        ctx.fill();
      } else if (mode === 'rain') {
        const prevY = p.y;
        p.x += p.vx * dt;
        p.y += p.vy * dt * boost;
        let splashed = false;
        for (const box of obstacles) {
          if (p.x >= box.minX && p.x <= box.maxX && prevY <= box.minY && p.y >= box.minY) {
            // Splash spark burst right off the TV / shelf edge!
            const sx = p.x * w;
            const sy = box.minY * h;
            ctx.strokeStyle = mixColor(rgbA, rgbB, p.hueMix, 0.9);
            ctx.lineWidth = 1.6;
            ctx.beginPath();
            ctx.moveTo(sx - 6, sy - 5);
            ctx.lineTo(sx, sy);
            ctx.lineTo(sx + 6, sy - 5);
            ctx.stroke();
            list[i] = this.spawn(mode, false);
            splashed = true;
            break;
          }
        }
        if (splashed) continue;
        if (p.y > 1.05) {
          list[i] = this.spawn(mode, false);
          continue;
        }
        const px = p.x * w;
        const py = p.y * h;
        ctx.strokeStyle = mixColor(rgbB, rgbA, p.hueMix, p.alpha);
        ctx.lineWidth = p.size;
        ctx.beginPath();
        ctx.moveTo(px, py);
        ctx.lineTo(px - p.vx * w * 1.4, py - p.vy * h * 1.4);
        ctx.stroke();
      } else if (mode === 'sparks') {
        p.x += (p.vx + Math.sin(p.life * 0.12 + i) * 0.0012) * dt;
        p.y += p.vy * dt * boost;
        p.life -= 1;
        // Deflect gracefully around mapped frames/objects!
        for (const box of obstacles) {
          if (p.x >= box.minX && p.x <= box.maxX && p.y >= box.minY && p.y <= box.maxY) {
            const cx = (box.minX + box.maxX) * 0.5;
            p.vx += p.x < cx ? -0.0025 : 0.0025;
            p.vy *= 0.9;
          }
        }
        if (p.y < -0.05 || p.life <= 0) {
          list[i] = this.spawn(mode, false);
          continue;
        }
        const px = p.x * w;
        const py = p.y * h;
        const r = p.size * (1 + beat * 0.45);
        ctx.fillStyle = mixColor(rgbA, rgbB, p.hueMix, Math.min(1, p.alpha));
        ctx.beginPath();
        ctx.arc(px, py, r, 0, Math.PI * 2);
        ctx.fill();
      } else {
        // 'orbs' — bouncing neon laser orbs ricocheting off walls AND every mapped object!
        const prevX = p.x;
        const prevY = p.y;
        p.x += p.vx * dt * boost;
        p.y += p.vy * dt * boost;
        if (p.x < 0.02 || p.x > 0.98) {
          p.vx = -p.vx;
          p.x = Math.max(0.02, Math.min(0.98, p.x));
        }
        if (p.y < 0.02 || p.y > 0.98) {
          p.vy = -p.vy;
          p.y = Math.max(0.02, Math.min(0.98, p.y));
        }
        for (const box of obstacles) {
          if (p.x >= box.minX && p.x <= box.maxX && p.y >= box.minY && p.y <= box.maxY) {
            if (prevY <= box.minY || prevY >= box.maxY) {
              p.vy = -p.vy;
              p.y = prevY <= box.minY ? box.minY - 0.004 : box.maxY + 0.004;
            } else {
              p.vx = -p.vx;
              p.x = prevX <= box.minX ? box.minX - 0.004 : box.maxX + 0.004;
            }
          }
        }
        const px = p.x * w;
        const py = p.y * h;
        const r = p.size * (1 + bass * 0.4);
        const grad = ctx.createRadialGradient(px, py, 0, px, py, r * 2.2);
        grad.addColorStop(0, mixColor(rgbA, rgbB, p.hueMix, 0.95));
        grad.addColorStop(0.5, mixColor(rgbB, rgbA, p.hueMix, 0.42));
        grad.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(px, py, r * 2.2, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.globalCompositeOperation = 'source-over';
  }
}

export function clearUnusedPhysics(engine: LivingPhysicsEngine): void {
  void engine;
}
