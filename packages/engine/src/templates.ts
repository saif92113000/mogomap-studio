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
  {
    id: 'youtube-cinema',
    name: 'YouTube Cinema & Laser Halo',
    category: 'Creative',
    description:
      'Perspective-warped 4K YouTube screen preloaded with Fireworks + glowing ambient wall aura & laser edge border — swap in any YouTube link in 1 tap!',
    tags: ['YouTube', '4K', 'Cinema', 'Halo'],
    createProject: () => {
      const ytSrc: Source = {
        id: uid('src'),
        name: 'YouTube · 4K Cozy Fireplace',
        type: 'youtube',
        youtubeVideoId: 'L_LUpnjgPso',
        muted: true,
        loop: true,
      };
      const auraSrc = createShaderSource('nebula', 'Cinema Wall Aura', '#22d3ee', '#ff6b2b');
      const aura = createSurface(
        'quad',
        'Ambient Wall Aura',
        auraSrc.id,
        0,
        [
          { x: 0.0, y: 0.0 },
          { x: 1.0, y: 0.0 },
          { x: 1.0, y: 1.0 },
          { x: 0.0, y: 1.0 },
        ],
        {
          opacity: 0.55,
          feather: { top: 0.08, right: 0.08, bottom: 0.08, left: 0.08, gamma: 1.8 },
        },
      );
      const screen = createSurface(
        'quad',
        'YouTube Screen (Warpable)',
        ytSrc.id,
        1,
        [
          { x: 0.14, y: 0.12 },
          { x: 0.86, y: 0.12 },
          { x: 0.86, y: 0.88 },
          { x: 0.14, y: 0.88 },
        ],
        {
          border: { enabled: true, width: 0.012, color: '#ffd25a', animated: true, intensity: 1.15 },
        },
      );
      return { sources: [ytSrc, auraSrc], surfaces: [aura, screen], cues: [] };
    },
  },
  {
    id: 'dj-booth-stage',
    name: 'Cyberpunk DJ Booth & Stage',
    category: 'Event',
    description:
      'Multi-panel angled DJ console facade with volumetric Club Laser Beams, flanking Audio Pulse wings, Tesla Lightning & 3 instant party cues.',
    tags: ['DJ Stage', 'Audio Reactive', 'Laser', '3 Cues'],
    createProject: () => {
      const beamsSrc = createShaderSource('discobeams', 'Club Laser Beams', '#ff6b2b', '#22d3ee');
      const pulseSrc = createShaderSource('spectrum', 'Audio Pulse', '#ff2e93', '#00e5ff');
      const boltSrc = createShaderSource('lightning', 'Tesla Lightning', '#38bdf8', '#ff6b2b');
      const wavesSrc = createShaderSource('hypnowaves', 'Soundwave Ribbons', '#ffd25a', '#ff2e93');
      const scanSrc = createShaderSource('scanlines', 'Laser Scanlines', '#22d3ee', '#ff6b2b');

      const backdrop = createSurface(
        'quad',
        'Stage Laser Backdrop',
        beamsSrc.id,
        0,
        [
          { x: 0.0, y: 0.0 },
          { x: 1.0, y: 0.0 },
          { x: 1.0, y: 1.0 },
          { x: 0.0, y: 1.0 },
        ],
        { audioReactive: true, audioAmount: 1.2 },
      );
      const wingL = createSurface(
        'quad',
        'Left Wing Facade',
        pulseSrc.id,
        1,
        [
          { x: 0.05, y: 0.22 },
          { x: 0.28, y: 0.3 },
          { x: 0.28, y: 0.86 },
          { x: 0.05, y: 0.92 },
        ],
        {
          audioReactive: true,
          border: { enabled: true, width: 0.014, color: '#22d3ee', animated: true, intensity: 1.2 },
        },
      );
      const wingR = createSurface(
        'quad',
        'Right Wing Facade',
        pulseSrc.id,
        2,
        [
          { x: 0.72, y: 0.3 },
          { x: 0.95, y: 0.22 },
          { x: 0.95, y: 0.92 },
          { x: 0.72, y: 0.86 },
        ],
        {
          flipX: true,
          audioReactive: true,
          border: { enabled: true, width: 0.014, color: '#22d3ee', animated: true, intensity: 1.2 },
        },
      );
      const booth = createSurface(
        'quad',
        'Center DJ Booth Front',
        wavesSrc.id,
        3,
        [
          { x: 0.31, y: 0.42 },
          { x: 0.69, y: 0.42 },
          { x: 0.72, y: 0.92 },
          { x: 0.28, y: 0.92 },
        ],
        {
          audioReactive: true,
          border: { enabled: true, width: 0.015, color: '#ff6b2b', animated: true, intensity: 1.3 },
        },
      );
      const cues: Cue[] = [
        {
          id: uid('cue'),
          name: '1 · Laser Warmup',
          transitionMs: 800,
          accentColor: '#22d3ee',
          notes: 'Smooth club beams + soundwave booth',
          surfaceOverrides: {
            [backdrop.id]: { sourceId: beamsSrc.id, speed: 0.85 },
            [wingL.id]: { sourceId: scanSrc.id },
            [wingR.id]: { sourceId: scanSrc.id },
            [booth.id]: { sourceId: wavesSrc.id },
          },
        },
        {
          id: uid('cue'),
          name: '2 · High Voltage Drop',
          transitionMs: 350,
          accentColor: '#ff2e93',
          notes: 'Tesla lightning + full audio pulse wings',
          surfaceOverrides: {
            [backdrop.id]: { sourceId: boltSrc.id, speed: 1.35 },
            [wingL.id]: { sourceId: pulseSrc.id },
            [wingR.id]: { sourceId: pulseSrc.id },
            [booth.id]: { sourceId: beamsSrc.id, speed: 1.4 },
          },
        },
        {
          id: uid('cue'),
          name: '3 · Peak Club Mode',
          transitionMs: 500,
          accentColor: '#ffd25a',
          notes: 'Golden beams & high-contrast pulse',
          surfaceOverrides: {
            [backdrop.id]: { sourceId: beamsSrc.id, colorA: '#ffd25a', colorB: '#ff6b2b', speed: 1.25 },
            [wingL.id]: { sourceId: pulseSrc.id, colorA: '#ffd25a', colorB: '#22d3ee' },
            [wingR.id]: { sourceId: pulseSrc.id, colorA: '#ffd25a', colorB: '#22d3ee' },
            [booth.id]: { sourceId: wavesSrc.id, colorA: '#ffd25a', colorB: '#ff6b2b' },
          },
        },
      ];
      return { sources: [beamsSrc, pulseSrc, boltSrc, wavesSrc, scanSrc], surfaces: [backdrop, wingL, wingR, booth], cues };
    },
  },
  {
    id: 'hearth-fireplace',
    name: 'Cozy Fireplace & Mantel Wall',
    category: 'Home',
    description:
      'Virtual masonry fireplace with glowing Ember Hearth firebox, Neon Bricks surround, and a luxury Gold Marble artwork frame above the mantel.',
    tags: ['Fireplace', 'Cozy', 'Home', 'Bricks'],
    createProject: () => {
      const brickSrc = createShaderSource('bricks', 'Warm Masonry Bricks', '#ff6b2b', '#ffd25a');
      const fireSrc = createShaderSource('fireplace', 'Ember Hearth Fire', '#ff3b00', '#ffd04d');
      const marbleSrc = createShaderSource('marble', 'Gold Marble Frame', '#ffd25a', '#ff6b2b');

      const surround = createSurface(
        'quad',
        'Brick Chimney Surround',
        brickSrc.id,
        0,
        [
          { x: 0.22, y: 0.44 },
          { x: 0.78, y: 0.44 },
          { x: 0.78, y: 0.96 },
          { x: 0.22, y: 0.96 },
        ],
        { brightness: 0.62, speed: 0.35, colorA: '#ff6b2b', colorB: '#f59e0b' },
      );
      const firebox = createSurface(
        'quad',
        'Glowing Firebox',
        fireSrc.id,
        1,
        [
          { x: 0.34, y: 0.56 },
          { x: 0.66, y: 0.56 },
          { x: 0.66, y: 0.94 },
          { x: 0.34, y: 0.94 },
        ],
        {
          brightness: 1.15,
          feather: { top: 0.08, right: 0.05, bottom: 0.02, left: 0.05, gamma: 1.5 },
        },
      );
      const artAbove = createSurface(
        'quad',
        'Mantel Artwork Frame',
        marbleSrc.id,
        2,
        [
          { x: 0.32, y: 0.06 },
          { x: 0.68, y: 0.06 },
          { x: 0.68, y: 0.38 },
          { x: 0.32, y: 0.38 },
        ],
        {
          border: { enabled: true, width: 0.012, color: '#ffd25a', animated: false, intensity: 0.95 },
        },
      );
      return { sources: [fireSrc, brickSrc, marbleSrc], surfaces: [surround, firebox, artAbove], cues: [] };
    },
  },
  {
    id: 'hologram-prism',
    name: '3D Floating Hologram Prism',
    category: 'Architectural',
    description:
      'Four razor-sharp faceted triangles forming a floating 3D crystal sculpture with iridescent Crystal Facets, Holo Voronoi & chasing laser borders.',
    tags: ['3D Sculpture', 'Crystal', 'Triangles'],
    createProject: () => {
      const prismSrc = createShaderSource('crystalprism', 'Crystal Facets', '#22d3ee', '#ff6b2b');
      const voroSrc = createShaderSource('voronoi', 'Holo Voronoi', '#00f0b5', '#ffd25a');
      const topPt = { x: 0.5, y: 0.08 };
      const leftPt = { x: 0.24, y: 0.48 };
      const centerPt = { x: 0.5, y: 0.52 };
      const rightPt = { x: 0.76, y: 0.48 };
      const botPt = { x: 0.5, y: 0.92 };

      const f1 = createSurface('triangle', 'Upper Left Facet', prismSrc.id, 0, [topPt, centerPt, leftPt], {
        brightness: 1.15,
        border: { enabled: true, width: 0.014, color: '#22d3ee', animated: true, intensity: 1.2 },
      });
      const f2 = createSurface('triangle', 'Upper Right Facet', voroSrc.id, 1, [topPt, rightPt, centerPt], {
        brightness: 0.95,
        border: { enabled: true, width: 0.014, color: '#00f0b5', animated: true, intensity: 1.2 },
      });
      const f3 = createSurface('triangle', 'Lower Left Facet', voroSrc.id, 2, [leftPt, centerPt, botPt], {
        brightness: 0.85,
        border: { enabled: true, width: 0.014, color: '#ffd25a', animated: true, intensity: 1.1 },
      });
      const f4 = createSurface('triangle', 'Lower Right Facet', prismSrc.id, 3, [centerPt, rightPt, botPt], {
        brightness: 1.05,
        border: { enabled: true, width: 0.014, color: '#ff6b2b', animated: true, intensity: 1.2 },
      });
      return { sources: [prismSrc, voroSrc], surfaces: [f1, f2, f3, f4], cues: [] };
    },
  },
  {
    id: 'cathedral-glass',
    name: 'Cathedral Stained Glass Wall',
    category: 'Architectural',
    description:
      'Grand arched stained glass centerpiece with twin flanking lancet arches and a glowing rose window circle above — turns any blank wall into a cathedral.',
    tags: ['Stained Glass', 'Arches', 'Rose Window'],
    createProject: () => {
      const glassSrc = createShaderSource('stainedglass', 'Cathedral Glass', '#ff6b2b', '#06b6d4');
      const kaleidoSrc = createShaderSource('kaleido', 'Rose Window Kaleido', '#ffd25a', '#0ea5e9');
      const centerArch = createSurface(
        'polygon',
        'Center Nave Arch',
        glassSrc.id,
        1,
        createArchPolygon(0.5, 0.5, 0.16, 0.24, 0.94, 16),
      );
      const leftLancet = createSurface(
        'polygon',
        'Left Lancet Window',
        glassSrc.id,
        0,
        createArchPolygon(0.22, 0.5, 0.09, 0.3, 0.94, 12),
        { hue: 28 },
      );
      const rightLancet = createSurface(
        'polygon',
        'Right Lancet Window',
        glassSrc.id,
        0,
        createArchPolygon(0.78, 0.5, 0.09, 0.3, 0.94, 12),
        { hue: -28, flipX: true },
      );
      const rose = createSurface(
        'circle',
        'Rose Window Medallion',
        kaleidoSrc.id,
        2,
        [
          { x: 0.41, y: 0.03 },
          { x: 0.59, y: 0.03 },
          { x: 0.59, y: 0.25 },
          { x: 0.41, y: 0.25 },
        ],
        {
          border: { enabled: true, width: 0.022, color: '#ffd25a', animated: true, intensity: 1.1 },
        },
      );
      return { sources: [glassSrc, kaleidoSrc], surfaces: [leftLancet, rightLancet, centerArch, rose], cues: [] };
    },
  },
  {
    id: 'bedroom-aurora-dome',
    name: 'Ceiling Nebula & Sakura Chill',
    category: 'Home',
    description:
      'Tilt your XGIMI MoGo 4 Laser straight up at the ceiling — feathered Cosmic Nebula dome layered with drifting Sakura Night Mist & Aurora cues.',
    tags: ['Ceiling', 'Chill', 'Sleep', '3 Cues'],
    createProject: () => {
      const nebulaSrc = createShaderSource('nebula', 'Cosmic Nebula', '#22d3ee', '#ff4d6d');
      const sakuraSrc = createShaderSource('sakura', 'Sakura Night Mist', '#ff7eb6', '#ffd25a');
      const oceanSrc = createShaderSource('deepocean', 'Bioluminescent Reef', '#00f0b5', '#0284c7');
      const dome = createSurface(
        'circle',
        'Ceiling Sky Dome',
        nebulaSrc.id,
        0,
        [
          { x: 0.1, y: 0.02 },
          { x: 0.9, y: 0.02 },
          { x: 0.9, y: 0.98 },
          { x: 0.1, y: 0.98 },
        ],
        { feather: { top: 0.24, right: 0.24, bottom: 0.24, left: 0.24, gamma: 1.9 }, speed: 0.55 },
      );
      const cues: Cue[] = [
        {
          id: uid('cue'),
          name: '1 · Cosmic Nebula',
          transitionMs: 1400,
          accentColor: '#22d3ee',
          notes: 'Deep space nebula & starfield',
          surfaceOverrides: { [dome.id]: { sourceId: nebulaSrc.id, speed: 0.5 } },
        },
        {
          id: uid('cue'),
          name: '2 · Sakura Night',
          transitionMs: 1400,
          accentColor: '#ff7eb6',
          notes: 'Drifting glowing cherry blossoms',
          surfaceOverrides: { [dome.id]: { sourceId: sakuraSrc.id, speed: 0.65 } },
        },
        {
          id: uid('cue'),
          name: '3 · Bioluminescent Sea',
          transitionMs: 1400,
          accentColor: '#00f0b5',
          notes: 'Tranquil underwater jelly-lights',
          surfaceOverrides: { [dome.id]: { sourceId: oceanSrc.id, speed: 0.55 } },
        },
      ];
      return { sources: [nebulaSrc, sakuraSrc, oceanSrc], surfaces: [dome], cues };
    },
  },
  {
    id: 'synthwave-arcade',
    name: 'Synthwave 80s Arcade Wall',
    category: 'Event',
    description:
      'Retro neon Synthwave Horizon centerpiece framed by Neon Tunnel side columns & Matrix Rain strips with chasing magenta/cyan laser edges.',
    tags: ['Synthwave', '80s', 'Party', 'Retro'],
    createProject: () => {
      const synthSrc = createShaderSource('synthwave', 'Synthwave Horizon', '#ff2e93', '#00e5ff');
      const tunnelSrc = createShaderSource('tunnel', 'Retro Tunnel', '#ff2e93', '#00e5ff');
      const matrixSrc = createShaderSource('matrixrain', 'Neon Matrix', '#00f0b5', '#22d3ee');
      const main = createSurface(
        'quad',
        'Center Synthwave Screen',
        synthSrc.id,
        2,
        [
          { x: 0.22, y: 0.12 },
          { x: 0.78, y: 0.12 },
          { x: 0.78, y: 0.88 },
          { x: 0.22, y: 0.88 },
        ],
        {
          border: { enabled: true, width: 0.014, color: '#ff2e93', animated: true, intensity: 1.25 },
        },
      );
      const colL = createSurface(
        'quad',
        'Left Arcade Pillar',
        tunnelSrc.id,
        0,
        [
          { x: 0.03, y: 0.16 },
          { x: 0.19, y: 0.16 },
          { x: 0.19, y: 0.84 },
          { x: 0.03, y: 0.84 },
        ],
        { border: { enabled: true, width: 0.016, color: '#00e5ff', animated: true, intensity: 1.1 } },
      );
      const colR = createSurface(
        'quad',
        'Right Arcade Pillar',
        matrixSrc.id,
        1,
        [
          { x: 0.81, y: 0.16 },
          { x: 0.97, y: 0.16 },
          { x: 0.97, y: 0.84 },
          { x: 0.81, y: 0.84 },
        ],
        { border: { enabled: true, width: 0.016, color: '#00f0b5', animated: true, intensity: 1.1 } },
      );
      return { sources: [synthSrc, tunnelSrc, matrixSrc], surfaces: [colL, colR, main], cues: [] };
    },
  },
  {
    id: 'split-mirror-triptych',
    name: 'Festival Mirror Triptych',
    category: 'Creative',
    description:
      'Symmetrical 3-panel festival stage using 3D Optical Cubes & Soundwave Ribbons with mirrored left/right wings for instant pro concert polish.',
    tags: ['Mirror', 'Optical 3D', 'Festival'],
    createProject: () => {
      const cubesSrc = createShaderSource('eschergrid', '3D Optical Cubes', '#ff6b2b', '#22d3ee');
      const wavesSrc = createShaderSource('hypnowaves', 'Soundwave Ribbons', '#ffd25a', '#22d3ee');
      const left = createSurface(
        'quad',
        'Left Mirror Wing',
        cubesSrc.id,
        0,
        [
          { x: 0.04, y: 0.14 },
          { x: 0.32, y: 0.2 },
          { x: 0.32, y: 0.8 },
          { x: 0.04, y: 0.86 },
        ],
        { border: { enabled: true, width: 0.012, color: '#22d3ee', animated: true, intensity: 1.1 } },
      );
      const center = createSurface(
        'quad',
        'Center Wave Core',
        wavesSrc.id,
        1,
        [
          { x: 0.35, y: 0.1 },
          { x: 0.65, y: 0.1 },
          { x: 0.65, y: 0.9 },
          { x: 0.35, y: 0.9 },
        ],
        {
          audioReactive: true,
          border: { enabled: true, width: 0.014, color: '#ffd25a', animated: true, intensity: 1.2 },
        },
      );
      const right = createSurface(
        'quad',
        'Right Mirror Wing',
        cubesSrc.id,
        2,
        [
          { x: 0.68, y: 0.2 },
          { x: 0.96, y: 0.14 },
          { x: 0.96, y: 0.86 },
          { x: 0.68, y: 0.8 },
        ],
        {
          flipX: true,
          border: { enabled: true, width: 0.012, color: '#22d3ee', animated: true, intensity: 1.1 },
        },
      );
      return { sources: [cubesSrc, wavesSrc], surfaces: [left, center, right], cues: [] };
    },
  },
  {
    id: 'photo-memory-collage',
    name: 'Memory Wall Collage (5 Frames)',
    category: 'Home',
    description:
      'Five staggered gallery frames over a shimmering Golden Confetti backdrop — tap any frame and drop in photos or videos from your iPhone camera roll!',
    tags: ['Photos', 'Collage', '5 Frames', 'Family'],
    createProject: () => {
      const confettiSrc = createShaderSource('confetti', 'Golden Confetti', '#ffd25a', '#ff2e93');
      const sA = createShaderSource('champagne', 'Gold Champagne', '#ffd25a', '#ff6b2b');
      const sB = createShaderSource('aurora', 'Aurora Glow', '#00f0b5', '#38bdf8');
      const sC = createShaderSource('sunset', 'Warm Sunset', '#ff511a', '#ffcf5c');

      const bg = createSurface(
        'quad',
        'Confetti Backdrop',
        confettiSrc.id,
        0,
        [
          { x: 0, y: 0 },
          { x: 1, y: 0 },
          { x: 1, y: 1 },
          { x: 0, y: 1 },
        ],
        { opacity: 0.55 },
      );
      const frames: [string, string, [number, number, number, number]][] = [
        ['Frame 1 · Top Left', sA.id, [0.06, 0.08, 0.31, 0.48]],
        ['Frame 2 · Bottom Left', sB.id, [0.08, 0.53, 0.33, 0.91]],
        ['Frame 3 · Center Hero', sC.id, [0.36, 0.16, 0.64, 0.84]],
        ['Frame 4 · Top Right', sB.id, [0.69, 0.08, 0.94, 0.48]],
        ['Frame 5 · Bottom Right', sA.id, [0.67, 0.53, 0.92, 0.91]],
      ];
      const surfaces: Surface[] = [bg];
      frames.forEach(([name, srcId, [x0, y0, x1, y1]], i) => {
        surfaces.push(
          createSurface(
            'quad',
            name,
            srcId,
            i + 1,
            [
              { x: x0, y: y0 },
              { x: x1, y: y0 },
              { x: x1, y: y1 },
              { x: x0, y: y1 },
            ],
            {
              border: { enabled: true, width: 0.014, color: '#ffd25a', animated: false, intensity: 1.0 },
            },
          ),
        );
      });
      return { sources: [confettiSrc, sA, sB, sC], surfaces, cues: [] };
    },
  },
  {
    id: 'neon-bar-lounge',
    name: 'VIP Lounge & Neon Bar Sign',
    category: 'Event',
    description:
      'Glowing custom typography marquee ("OPEN BAR · 2027") flanked by Molten Obsidian & Bioluminescent Reef columns — edit the text in 1 tap!',
    tags: ['Neon Sign', 'Text', 'Party', 'Lounge'],
    createProject: () => {
      const signSrc: Source = {
        id: uid('src'),
        name: 'VIP Neon Marquee',
        type: 'text',
        text: 'VIP LOUNGE 2027',
        subtitle: 'DRINKS • MUSIC • GOOD VIBES',
        fontStyle: 'display',
        color: '#ffd25a',
        colorB: '#ff2e93',
        textGlow: true,
        textBgTransparent: false,
      };
      const lavaSrc = createShaderSource('moltenlava', 'Molten Obsidian', '#ff3b00', '#ffd25a');
      const confettiSrc = createShaderSource('confetti', 'Party Confetti', '#ffd25a', '#ff2e93');

      const sign = createSurface(
        'quad',
        'Center Neon Sign',
        signSrc.id,
        2,
        [
          { x: 0.22, y: 0.24 },
          { x: 0.78, y: 0.24 },
          { x: 0.78, y: 0.76 },
          { x: 0.22, y: 0.76 },
        ],
        {
          border: { enabled: true, width: 0.016, color: '#ffd25a', animated: true, intensity: 1.25 },
        },
      );
      const colL = createSurface(
        'quad',
        'Left Accent Column',
        lavaSrc.id,
        0,
        [
          { x: 0.05, y: 0.1 },
          { x: 0.18, y: 0.1 },
          { x: 0.18, y: 0.9 },
          { x: 0.05, y: 0.9 },
        ],
      );
      const colR = createSurface(
        'quad',
        'Right Accent Column',
        lavaSrc.id,
        1,
        [
          { x: 0.82, y: 0.1 },
          { x: 0.95, y: 0.1 },
          { x: 0.95, y: 0.9 },
          { x: 0.82, y: 0.9 },
        ],
        { flipX: true },
      );
      const cues: Cue[] = [
        {
          id: uid('cue'),
          name: '1 · Warm Obsidian Lounge',
          transitionMs: 900,
          accentColor: '#ff6b2b',
          notes: 'Molten gold stone + VIP neon marquee',
          surfaceOverrides: {
            [colL.id]: { sourceId: lavaSrc.id },
            [colR.id]: { sourceId: lavaSrc.id },
            [sign.id]: { sourceId: signSrc.id },
          },
        },
        {
          id: uid('cue'),
          name: '2 · Celebration Confetti',
          transitionMs: 500,
          accentColor: '#ffd25a',
          notes: 'Tumbling golden confetti columns!',
          surfaceOverrides: {
            [colL.id]: { sourceId: confettiSrc.id },
            [colR.id]: { sourceId: confettiSrc.id },
            [sign.id]: { sourceId: signSrc.id, brightness: 1.15 },
          },
        },
      ];
      return { sources: [signSrc, lavaSrc, confettiSrc], surfaces: [colL, colR, sign], cues };
    },
  },
];

export function createInitialProject(): Project {
  const tpl = MAPPING_TEMPLATES[0]; // New Year's Eve 2027 Show!
  const { sources, surfaces, cues, groups } = tpl.createProject();
  return {
    version: 1,
    id: uid('proj'),
    name: 'NYE 2027 · MoGo 4 Laser',
    updatedAt: Date.now(),
    settings: createDefaultSettings({
      activeCueId: cues[2]?.id ?? cues[0]?.id ?? null,
    }),
    groups: groups ?? [],
    sources,
    surfaces,
    cues,
    playlist: [],
  };
}
