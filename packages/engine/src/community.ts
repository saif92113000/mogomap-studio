export interface CommunityPreset {
  id: string;
  title: string;
  author: string;
  category: 'Festival' | 'Home' | '3D Sculpture' | 'Club' | 'Ambient';
  description: string;
  templateId?: string;
  shaderPrompt?: string;
  paletteId: string;
  likes: number;
}

/**
 * Curated Community Preset Hub (100% Free, GitHub-hosted — contributors can submit PRs!).
 * Works completely offline with zero backend server required.
 */
export const COMMUNITY_PRESETS: CommunityPreset[] = [
  {
    id: 'comm-diwali-palace',
    title: 'Diwali Golden Rangoli Wall',
    author: '@saif92113000',
    category: 'Festival',
    description: 'Shimmering golden mandala centerpiece with warm floating diya embers and chasing gold laser trim.',
    templateId: 'cathedral-glass',
    shaderPrompt: 'golden diwali rangoli mandala sparkles warm gold',
    paletteId: 'nye-gold',
    likes: 128,
  },
  {
    id: 'comm-tokyo-rain',
    title: 'Tokyo Neon Rain Window',
    author: '@mogomap-community',
    category: 'Home',
    description: 'Cyberpunk pink & cyan bokeh raindrops mapped inside a 4-pane blackout mullion window.',
    templateId: 'window-rain',
    paletteId: 'neon-rose',
    likes: 94,
  },
  {
    id: 'comm-holo-3d-cube',
    title: 'Floating 3D Crystal Sculpture',
    author: '@spatial-labs',
    category: '3D Sculpture',
    description: 'Four razor-sharp faceted crystal triangles synced to music with chasing emerald laser edges.',
    templateId: 'hologram-prism',
    paletteId: 'aurora-mint',
    likes: 87,
  },
  {
    id: 'comm-bollywood-dj',
    title: 'House Party Club Beams',
    author: '@vj-india',
    category: 'Club',
    description: 'High-voltage DJ booth stage with volumetric beams, Tesla lightning drops & Auto-VJ cues.',
    templateId: 'dj-booth-stage',
    paletteId: 'laser-cyber',
    likes: 112,
  },
  {
    id: 'comm-zen-ceiling',
    title: 'Deep Sleep Ocean Dome',
    author: '@chill-rooms',
    category: 'Ambient',
    description: 'Soft-feathered bioluminescent ceiling portal for tilting the XGIMI MoGo 4 Laser straight up.',
    templateId: 'bedroom-aurora-dome',
    paletteId: 'deep-ocean',
    likes: 76,
  },
  {
    id: 'comm-retro-arcade',
    title: '80s Retrowave Sunset Lounge',
    author: '@synth-mapper',
    category: 'Club',
    description: 'Glowing striped neon sun flanked by receding arcade tunnels and cyan laser borders.',
    templateId: 'synthwave-arcade',
    paletteId: 'neon-rose',
    likes: 103,
  },
];
