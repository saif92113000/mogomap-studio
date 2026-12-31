import type { Cue, MappingTemplate, Project, Source, Surface } from './types.js';
import {
  createDefaultFX,
  createDefaultSettings,
  createShaderSource,
  createSurface,
  uid,
} from './defaults.js';
import { createArchPolygon, subdivideQuadToMesh } from './math.js';

export const MAPPING_TEMPLATES: MappingTemplate[] = [
  {
    id: 'nye-2027',
    name: 'New Year’s Eve 2027 Show',
    category: 'Event',
    description:
      'Hero midnight countdown mapped to the center wall with twin firework portals, golden champagne wash & 4 instant live cues.',
    tags: ['NYE', 'Countdown', 'Fireworks', '4 Cues'],
    createProject: () => {
      const countdownSrc: Source = {
        id: uid('src'),
        name: 'NYE 2027 Countdown',
        type: 'countdown',
        color: '#ffd25a',
        colorB: '#ff6b2b',
        countdownTarget: 'nye-next',
        countdownTestEndAt: null,
        countdownCelebrationText: 'HAPPY NEW YEAR 2027',
        subtitle: 'COUNTING DOWN TO MIDNIGHT',
      };
      const fireworksSrc = createShaderSource('fireworks', 'NYE Fireworks', '#ffbf3f', '#ff4d2e');
      const champagneSrc = createShaderSource('champagne', 'Gold Champagne', '#ffd25a', '#ff6b2b');
      const auroraSrc = createShaderSource('aurora', 'Aurora Laser', '#00f0b5', '#ff6b2b');
      const pulseSrc = createShaderSource('spectrum', 'Party Beat Pulse', '#ff6b2b', '#38bdf8');
      const tunnelSrc = createShaderSource('tunnel', 'Neon Portal', '#ff6b2b', '#ffd25a');
      const bannerSrc: Source = {
        id: uid('src'),
        name: 'Party Marquee',
        type: 'text',
        text: 'WELCOME 2027',
        subtitle: 'XGIMI MOGO 4 LASER STAGE',
        fontStyle: 'display',
        color: '#ffd25a',
        colorB: '#ff6b2b',
        textGlow: true,
        textBgTransparent: false,
      };

      const bgWall = createSurface(
        'quad',
        'Room Wash (Full Wall)',
        champagneSrc.id,
        0,
        [
          { x: 0.0, y: 0.0 },
          { x: 1.0, y: 0.0 },
          { x: 1.0, y: 1.0 },
          { x: 0.0, y: 1.0 },
        ],
        { opacity: 0.65, colorA: '#ffd25a', colorB: '#ff6b2b', speed: 0.65 },
      );

      const leftPortal = createSurface(
        'quad',
        'Left Wing Portal',
        fireworksSrc.id,
        1,
        [
          { x: 0.04, y: 0.14 },
          { x: 0.25, y: 0.2 },
          { x: 0.25, y: 0.8 },
          { x: 0.04, y: 0.86 },
        ],
        {
          colorA: '#ffbf3f',
          colorB: '#ff4d2e',
          feather: { top: 0.06, right: 0.04, bottom: 0.06, left: 0.04, gamma: 1.6 },
        },
      );

      const rightPortal = createSurface(
        'quad',
        'Right Wing Portal',
        fireworksSrc.id,
        2,
        [
          { x: 0.75, y: 0.2 },
          { x: 0.96, y: 0.14 },
          { x: 0.96, y: 0.86 },
          { x: 0.75, y: 0.8 },
        ],
        {
          colorA: '#ffd25a',
          colorB: '#22d3ee',
          flipX: true,
          feather: { top: 0.06, right: 0.04, bottom: 0.06, left: 0.04, gamma: 1.6 },
        },
      );

      const heroStage = createSurface(
        'quad',
        'Center Countdown Stage',
        countdownSrc.id,
        3,
        [
          { x: 0.27, y: 0.18 },
          { x: 0.73, y: 0.18 },
          { x: 0.73, y: 0.82 },
          { x: 0.27, y: 0.82 },
        ],
        {
          colorA: '#ffd25a',
          colorB: '#ff6b2b',
          feather: { top: 0.02, right: 0.02, bottom: 0.02, left: 0.02, gamma: 1.5 },
          border: {
            enabled: true,
            width: 0.012,
            color: '#ffd25a',
            animated: true,
            intensity: 1.1,
          },
        },
      );

      const cues: Cue[] = [
        {
          id: uid('cue'),
          name: '1 · Warm-Up Lounge',
          transitionMs: 1200,
          accentColor: '#00f0b5',
          notes: 'Chill welcome ambience before guests gather',
          surfaceOverrides: {
            [bgWall.id]: { sourceId: auroraSrc.id, opacity: 0.85, brightness: 0.9 },
            [leftPortal.id]: { sourceId: champagneSrc.id, opacity: 0.9 },
            [rightPortal.id]: { sourceId: champagneSrc.id, opacity: 0.9 },
            [heroStage.id]: { sourceId: bannerSrc.id, opacity: 1.0 },
          },
        },
        {
          id: uid('cue'),
          name: '2 · Party Pulse',
          transitionMs: 600,
          accentColor: '#ff6b2b',
          notes: 'High-energy music reactive visuals (turn Mic ON!)',
          surfaceOverrides: {
            [bgWall.id]: { sourceId: tunnelSrc.id, opacity: 0.65, speed: 1.15 },
            [leftPortal.id]: { sourceId: pulseSrc.id, opacity: 1.0 },
            [rightPortal.id]: { sourceId: pulseSrc.id, opacity: 1.0 },
            [heroStage.id]: { sourceId: countdownSrc.id, opacity: 1.0 },
          },
        },
        {
          id: uid('cue'),
          name: '3 · Countdown Live',
          transitionMs: 500,
          accentColor: '#ffd25a',
          notes: 'Switch here 2 minutes before midnight!',
          surfaceOverrides: {
            [bgWall.id]: { sourceId: champagneSrc.id, opacity: 0.55 },
            [leftPortal.id]: { sourceId: fireworksSrc.id, opacity: 0.9 },
            [rightPortal.id]: { sourceId: fireworksSrc.id, opacity: 0.9 },
            [heroStage.id]: { sourceId: countdownSrc.id, opacity: 1.0, brightness: 1.15 },
          },
        },
        {
          id: uid('cue'),
          name: '4 · Midnight Drop!',
          transitionMs: 250,
          accentColor: '#ff3b30',
          notes: 'Full wall triple-laser fireworks explosion!',
          surfaceOverrides: {
            [bgWall.id]: { sourceId: fireworksSrc.id, opacity: 1.0, brightness: 1.25 },
            [leftPortal.id]: { sourceId: fireworksSrc.id, opacity: 1.0 },
            [rightPortal.id]: { sourceId: fireworksSrc.id, opacity: 1.0 },
            [heroStage.id]: { sourceId: countdownSrc.id, opacity: 1.0, brightness: 1.2 },
          },
        },
      ];

      return {
        sources: [countdownSrc, fireworksSrc, champagneSrc, auroraSrc, pulseSrc, tunnelSrc, bannerSrc],
        surfaces: [bgWall, leftPortal, rightPortal, heroStage],
        cues,
      };
    },
  },
  {
    id: 'blank-freestyle',
    name: 'Blank Freestyle Canvas (Start from Scratch)',
    category: 'Home',
    description:
      'Pure black empty canvas with a live Laser Paint layer ready — trace any real wall object, paint glowing neon strokes, or map custom polygons & YouTube freely.',
    tags: ['Freestyle', 'Blank Canvas', 'Laser Paint', 'Trace'],
    createProject: () => {
      const paintSrc: Source = {
        id: uid('src'),
        name: 'Laser Paint Canvas',
        type: 'doodle',
        doodleStrokes: [],
      };
      const auroraSrc = createShaderSource('aurora', 'Aurora Laser', '#00f0b5', '#ff6b2b');
      const bricksSrc = createShaderSource('bricks', 'Neon Bricks', '#ff6b2b', '#22d3ee');
      const paintCanvas = createSurface(
        'quad',
        'Freestyle Laser Paint',
        paintSrc.id,
        0,
        [
          { x: 0, y: 0 },
          { x: 1, y: 0 },
          { x: 1, y: 1 },
          { x: 0, y: 1 },
        ],
      );
      return {
        sources: [paintSrc, auroraSrc, bricksSrc],
        surfaces: [paintCanvas],
        cues: [],
      };
    },
  },
  {
    id: 'cube-3d',
    name: '3D Isometric Cube / Box',
    category: 'Architectural',
    description: 'Three perspective-aligned faces sharing exact snapped edges — great for gift boxes, speakers, or stacked cartons.',
    tags: ['3D Box', 'Snapped Edges', 'Shared Vertices'],
    createProject: () => {
      const topSrc = createShaderSource('plasma', 'Top Face Plasma', '#ffd25a', '#ff6b2b');
      const leftSrc = createShaderSource('tunnel', 'Left Face Tunnel', '#ff6b2b', '#22d3ee');
      const rightSrc = createShaderSource('cybergrid', 'Right Face Grid', '#00e5ff', '#ff6b2b');

      const topVert = { x: 0.5, y: 0.14 };
      const rightTop = { x: 0.72, y: 0.30 };
      const center = { x: 0.5, y: 0.46 };
      const leftTop = { x: 0.28, y: 0.30 };
      const leftBot = { x: 0.28, y: 0.70 };
      const centerBot = { x: 0.5, y: 0.86 };
      const rightBot = { x: 0.72, y: 0.70 };

      const top = createSurface('quad', 'Cube Top', topSrc.id, 0, [topVert, rightTop, center, leftTop], {
        brightness: 1.15,
      });
      const left = createSurface('quad', 'Cube Left', leftSrc.id, 1, [leftTop, center, centerBot, leftBot], {
        brightness: 0.95,
      });
      const right = createSurface('quad', 'Cube Right', rightSrc.id, 2, [center, rightTop, rightBot, centerBot], {
        brightness: 0.82,
      });

      return {
        sources: [topSrc, leftSrc, rightSrc],
        surfaces: [top, left, right],
        cues: [],
      };
    },
  },
  {
    id: 'wall-gallery',
    name: 'Living Room Art Gallery',
    category: 'Home',
    description: 'Three framed wall artworks over a subtle ambient sunset backdrop — drop in your own photos or videos.',
    tags: ['Frames', 'Home', 'Ambient'],
    createProject: () => {
      const wash = createShaderSource('sunset', 'Warm Wall Wash', '#ff511a', '#ffcf5c');
      const art1 = createShaderSource('aurora', 'Frame A · Aurora', '#00f0b5', '#ff6b2b');
      const art2 = createShaderSource('lunar', 'Frame B · Lunar', '#e8eef5', '#ff8a3d');
      const art3 = createShaderSource('ripple', 'Frame C · Ripple', '#0891b2', '#7dd3fc');

      const bg = createSurface(
        'quad',
        'Ambient Backdrop',
        wash.id,
        0,
        [
          { x: 0, y: 0 },
          { x: 1, y: 0 },
          { x: 1, y: 1 },
          { x: 0, y: 1 },
        ],
        { opacity: 0.35, feather: { top: 0.12, right: 0.12, bottom: 0.12, left: 0.12, gamma: 2.0 } },
      );
      const f1 = createSurface('quad', 'Left Frame', art1.id, 1, [
        { x: 0.1, y: 0.25 },
        { x: 0.33, y: 0.25 },
        { x: 0.33, y: 0.72 },
        { x: 0.1, y: 0.72 },
      ]);
      const f2 = createSurface('quad', 'Center Frame', art2.id, 2, [
        { x: 0.37, y: 0.18 },
        { x: 0.63, y: 0.18 },
        { x: 0.63, y: 0.78 },
        { x: 0.37, y: 0.78 },
      ]);
      const f3 = createSurface('quad', 'Right Frame', art3.id, 3, [
        { x: 0.67, y: 0.25 },
        { x: 0.9, y: 0.25 },
        { x: 0.9, y: 0.72 },
        { x: 0.67, y: 0.72 },
      ]);

      return { sources: [wash, art1, art2, art3], surfaces: [bg, f1, f2, f3], cues: [] };
    },
  },
  {
    id: 'doorway-arch',
    name: 'Doorway & Arch Portal',
    category: 'Architectural',
    description: 'Smooth arch polygon portal flanked by two narrow accent pillars — ideal for doors, hallways, or alcoves.',
    tags: ['Arch', 'Polygon', 'Portal'],
    createProject: () => {
      const portalSrc = createShaderSource('tunnel', 'Portal Depth', '#ff6b2b', '#22d3ee');
      const pillarSrc = createShaderSource('fireplace', 'Ember Glow', '#ff3b00', '#ffd04d');

      const arch = createSurface(
        'polygon',
        'Center Arch Portal',
        portalSrc.id,
        1,
        createArchPolygon(0.5, 0.5, 0.19, 0.12, 0.92, 16),
      );
      const pillarL = createSurface('quad', 'Left Pillar', pillarSrc.id, 0, [
        { x: 0.16, y: 0.12 },
        { x: 0.26, y: 0.12 },
        { x: 0.26, y: 0.92 },
        { x: 0.16, y: 0.92 },
      ]);
      const pillarR = createSurface('quad', 'Right Pillar', pillarSrc.id, 0, [
        { x: 0.74, y: 0.12 },
        { x: 0.84, y: 0.12 },
        { x: 0.84, y: 0.92 },
        { x: 0.74, y: 0.92 },
      ]);

      return { sources: [portalSrc, pillarSrc], surfaces: [pillarL, pillarR, arch], cues: [] };
    },
  },
  {
    id: 'window-rain',
    name: 'Fake Rainy Window',
    category: 'Home',
    description: 'Cozy virtual night window with 4 panes cut by crisp blackout mullion masks.',
    tags: ['Window', 'Masking', 'Cozy'],
    createProject: () => {
      const rainSrc = createShaderSource('rain', 'Rain on Glass', '#38bdf8', '#ff8844');
      const pane = createSurface('quad', 'Window Glass', rainSrc.id, 0, [
        { x: 0.22, y: 0.12 },
        { x: 0.78, y: 0.12 },
        { x: 0.78, y: 0.88 },
        { x: 0.22, y: 0.88 },
      ]);
      const mullionV = createSurface('mask', 'Vertical Mullion Mask', null, 1, [
        { x: 0.488, y: 0.10 },
        { x: 0.512, y: 0.10 },
        { x: 0.512, y: 0.90 },
        { x: 0.488, y: 0.90 },
      ]);
      mullionV.maskFeather = 0.004;
      const mullionH = createSurface('mask', 'Horizontal Mullion Mask', null, 2, [
        { x: 0.20, y: 0.482 },
        { x: 0.80, y: 0.482 },
        { x: 0.80, y: 0.518 },
        { x: 0.20, y: 0.518 },
      ]);
      mullionH.maskFeather = 0.004;

      return { sources: [rainSrc], surfaces: [pane, mullionV, mullionH], cues: [] };
    },
  },
  {
    id: 'ceiling-dome',
    name: 'Ceiling Planetarium',
    category: 'Home',
    description: 'Perspective-warped soft-feathered circular sky portal for projecting straight up onto a ceiling.',
    tags: ['Circle', 'Ceiling', 'Ambient'],
    createProject: () => {
      const starSrc = createShaderSource('starfield', 'Deep Cosmos', '#e0f2fe', '#f59e0b');
      const lunarSrc = createShaderSource('lunar', 'Lunar Eclipse', '#e8eef5', '#ff8a3d');
      const dome = createSurface(
        'circle',
        'Starfield Dome',
        starSrc.id,
        0,
        [
          { x: 0.18, y: 0.04 },
          { x: 0.82, y: 0.04 },
          { x: 0.82, y: 0.96 },
          { x: 0.18, y: 0.96 },
        ],
        { feather: { top: 0.22, right: 0.22, bottom: 0.22, left: 0.22, gamma: 1.8 } },
      );
      const moon = createSurface(
        'circle',
        'Eclipse Center',
        lunarSrc.id,
        1,
        [
          { x: 0.36, y: 0.28 },
          { x: 0.64, y: 0.28 },
          { x: 0.64, y: 0.72 },
          { x: 0.36, y: 0.72 },
        ],
        { opacity: 0.9, feather: { top: 0.1, right: 0.1, bottom: 0.1, left: 0.1, gamma: 1.5 } },
      );
      moon.blendMode = 'screen';

      return { sources: [starSrc, lunarSrc], surfaces: [dome, moon], cues: [] };
    },
  },
  {
    id: 'shelf-grid',
    name: 'Cabinet & Shelf Cubes (3×2)',
    category: 'Home',
    description: 'Six individual cubbies mapped to a shelf or bookcase with vibrant contrasting textures.',
    tags: ['Shelf', 'Multi-Quad', 'Bookcase'],
    createProject: () => {
      const s1 = createShaderSource('aurora', 'Aurora', '#00f0b5', '#22d3ee');
      const s2 = createShaderSource('sunset', 'Sunset', '#ff511a', '#ffcf5c');
      const s3 = createShaderSource('kaleido', 'Kaleido', '#f59e0b', '#0ea5e9');
      const srcs = [s1, s2, s3];
      const surfaces: Surface[] = [];
      let z = 0;
      for (let row = 0; row < 2; row++) {
        for (let col = 0; col < 3; col++) {
          const x0 = 0.12 + col * 0.26;
          const y0 = 0.18 + row * 0.34;
          const x1 = x0 + 0.22;
          const y1 = y0 + 0.28;
          surfaces.push(
            createSurface('quad', `Cubby ${row + 1}-${col + 1}`, srcs[(row * 3 + col) % srcs.length].id, z++, [
              { x: x0, y: y0 },
              { x: x1, y: y0 },
              { x: x1, y: y1 },
              { x: x0, y: y1 },
            ]),
          );
        }
      }
      return { sources: srcs, surfaces, cues: [] };
    },
  },
  {
    id: 'tv-halo',
    name: 'TV / Monitor Halo Cutout',
    category: 'Home',
    description: 'Projects a vivid animated halo around your TV or desk monitor while masking out the screen cleanly.',
    tags: ['Masking', 'TV Halo', 'Backlight'],
    createProject: () => {
      const plasma = createShaderSource('plasma', 'Ambient Aura', '#ff6b2b', '#06b6d4');
      const halo = createSurface(
        'quad',
        'Wall Aura',
        plasma.id,
        0,
        [
          { x: 0.08, y: 0.06 },
          { x: 0.92, y: 0.06 },
          { x: 0.92, y: 0.94 },
          { x: 0.08, y: 0.94 },
        ],
        { feather: { top: 0.14, right: 0.14, bottom: 0.14, left: 0.14, gamma: 2.0 } },
      );
      const cutout = createSurface('mask', 'TV Screen Cutout', null, 1, [
        { x: 0.26, y: 0.25 },
        { x: 0.74, y: 0.25 },
        { x: 0.74, y: 0.75 },
        { x: 0.26, y: 0.75 },
      ]);
      cutout.maskFeather = 0.012;
      return { sources: [plasma], surfaces: [halo, cutout], cues: [] };
    },
  },
  {
    id: 'curved-mesh',
    name: 'Curved Wall / Pillar Mesh',
    category: 'Architectural',
    description: 'Subdivided 4×4 warp mesh for mapping onto rounded pillars, curtains, sofas, or wavy drapes.',
    tags: ['Warp Mesh', 'Curved', '4×4 Grid'],
    createProject: () => {
      const ripple = createShaderSource('ripple', 'Water Caustics', '#0891b2', '#7dd3fc');
      const surf = createSurface('mesh', 'Curved Surface 4×4', ripple.id, 0);
      surf.meshCols = 4;
      surf.meshRows = 4;
      surf.points = subdivideQuadToMesh(
        [
          { x: 0.18, y: 0.16 },
          { x: 0.82, y: 0.16 },
          { x: 0.82, y: 0.84 },
          { x: 0.18, y: 0.84 },
        ],
        4,
        4,
      );
      // Slight subtle arch curve preview so the mesh nature is immediately clear
      surf.points.forEach((p, idx) => {
        const col = idx % 5;
        const row = Math.floor(idx / 5);
        const u = col / 4 - 0.5;
        const v = Math.sin((row / 4) * Math.PI);
        p.y -= (0.25 - u * u) * 0.12;
        p.x += u * v * 0.04;
      });
      return { sources: [ripple], surfaces: [surf], cues: [] };
    },
  },
  {
    id: 'calibration-rig',
    name: 'MoGo 4 Laser Calibration Rig',
    category: 'Calibration',
    description: 'Full 1920×1080 focus, overscan, crosshair, and geometry alignment rig before locking your setup.',
    tags: ['Calibration', 'Focus', '1080p'],
    createProject: () => {
      const calSrc: Source = {
        id: uid('src'),
        name: 'MoGo 4 Focus & Alignment',
        type: 'test-pattern',
        testPattern: 'mogo4-focus',
      };
      const surf = createSurface(
        'quad',
        'Full 16:9 Projection Area',
        calSrc.id,
        0,
        [
          { x: 0, y: 0 },
          { x: 1, y: 0 },
          { x: 1, y: 1 },
          { x: 0, y: 1 },
        ],
        createDefaultFX(),
      );
      return { sources: [calSrc], surfaces: [surf], cues: [] };
    },
  },
];

export function createInitialProject(): Project {
  const tpl = MAPPING_TEMPLATES[0]; // New Year's Eve 2027 Show!
  const { sources, surfaces, cues } = tpl.createProject();
  return {
    version: 1,
    id: uid('proj'),
    name: 'NYE 2027 · MoGo 4 Laser',
    updatedAt: Date.now(),
    settings: createDefaultSettings({
      activeCueId: cues[2]?.id ?? cues[0]?.id ?? null,
    }),
    sources,
    surfaces,
    cues,
  };
}
