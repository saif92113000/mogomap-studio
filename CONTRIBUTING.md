# Contributing to MoGoMap Studio

Contributions are warmly welcome — whether it's a new GLSL shader, room mapping template, bug fix, projector profile, or platform integration!

## Getting Started

```bash
npm install
npm run build:engine
npm run dev          # Starts Vite web studio on http://localhost:5173
```

## Verification Before Opening a PR

```bash
npm run typecheck    # TypeScript checks across engine, web, and desktop
npm run build        # Builds all 3 workspaces
npm run test:engine  # Runs unit & security validation tests
```

## Architecture

- `packages/engine` — Pure TypeScript + WebGL2 mapping core (DLT homography, mesh warping, ear-clipping triangulation, GLSL shaders, templates, audio FFT, schema sanitizer). Zero UI dependencies.
- `apps/web` — React + Vite + Vanilla CSS studio, iPhone 16 Pro Max PWA, and `?mode=output` wireless projector receiver.
- `apps/desktop` — Windows 11 Electron shell with multi-display HDMI borderless output and embedded HTTP/WebSocket LAN sync server.

## Adding a New Shader or Template

1. **GLSL Material**: Add an entry to `SHADER_LIBRARY` in `packages/engine/src/shaders.ts`. Keep it WebGL2 GLSL ES 3.00 compatible and test on both desktop and mobile aspect ratios.
2. **Template**: Add an entry to `MAPPING_TEMPLATES` in `packages/engine/src/templates.ts` with normalized `0..1` coordinates.
3. **Tests**: Add unit tests in `packages/engine/tests/` for any math, geometry, or parser changes.
