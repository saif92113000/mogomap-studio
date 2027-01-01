# MoGoMap Studio

> **Professional, zero-lag WebGL2 projection mapping studio inspired by MadMapper & MapMap** — custom-engineered for the **XGIMI MoGo 4 Laser** (1080p60 Triple Laser, BT.2020, Google TV) across **iPhone 16 Pro Max (PWA)**, **MoGo 4 Laser Google TV**, and **Windows 11 Desktop (Electron)**.

![MoGoMap Studio Desktop — New Year's Eve 2027 Show](docs/screenshots/desktop-studio-nye.png)

---

## Gallery — All Versions in Action

<table>
  <tr>
    <td width="50%" valign="top">
      <p align="center"><strong>Desktop &amp; Windows 11 Studio — 3D Cube, Neon Bricks &amp; Laser Trim FX</strong></p>
      <img src="docs/screenshots/desktop-cube-textures.png" alt="3D Isometric Cube with Neon Bricks texture and Laser Edge Trim FX" />
    </td>
    <td width="50%" valign="top">
      <p align="center"><strong>Clean Projector Output Stage (<code>?mode=output</code> / Present Mode)</strong></p>
      <img src="docs/screenshots/projector-output-stage.png" alt="Clean fullscreen 1080p projector output stage with zero UI chrome" />
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <p align="center"><strong>Wireless Wi-Fi QR Pairing &amp; Multi-Screen HDMI Hub</strong></p>
      <img src="docs/screenshots/connect-qr-modal.png" alt="Connect modal with iPhone 16 Pro Max Remote and MoGo 4 Laser Google TV QR codes" />
    </td>
    <td width="50%" valign="top" align="center">
      <p align="center"><strong>iPhone 16 Pro Max PWA (Touch Studio + Sources Sheet)</strong></p>
      <img src="docs/screenshots/iphone-16-pro-max-pwa.png" alt="iPhone 16 Pro Max portrait PWA with live stage preview above Sources sheet" width="260" />
    </td>
  </tr>
</table>

---

## Two Polished Versions, One Shared Engine

| Version | Location | Best For |
| --- | --- | --- |
| **Web &amp; iPhone 16 Pro Max PWA** | `apps/web` | **Zero-laptop setup!** Install on your iPhone 16 Pro Max Home Screen (*Safari → Share → Add to Home Screen*), plug **USB-C → HDMI** straight into the MoGo 4 Laser (`Align Live` → `Present`), **or** pair wirelessly over Wi-Fi to the MoGo 4 Laser Google TV browser (`?mode=output`). |
| **Windows 11 Desktop App (Electron)** | `apps/desktop` | Native desktop app (`.exe` installer + portable build via GitHub Actions) with **automatic HDMI multi-display detection**, **true frameless borderless projector output**, plus a **built-in LAN HTTP + WebSocket sync server** &amp; offline QR codes so your iPhone 16 Pro Max acts as a wireless touch remote! |

---

## Install on iPhone 16 Pro Max (Direct Web App + QR)

<table>
  <tr>
    <td width="190" align="center">
      <img src="docs/screenshots/iphone-install-qr.png" alt="Scan to open MoGoMap Studio on iPhone 16 Pro Max" width="160" />
      <br /><sub><strong>Scan with iPhone Camera</strong></sub>
    </td>
    <td valign="top">
      <strong>Live Web / iPhone PWA URL (GitHub Pages):</strong><br />
      <a href="https://saif92113000.github.io/mogomap-studio/"><code>https://saif92113000.github.io/mogomap-studio/</code></a>
      <ol>
        <li>Open the link (or scan the QR code) in <strong>Safari</strong> on your <strong>iPhone 16 Pro Max</strong>.</li>
        <li>Tap <strong>Share</strong> (square with arrow) → <strong>Add to Home Screen</strong> → <strong>Add</strong>.</li>
        <li>Launch <strong>MoGoMap</strong> from your Home Screen — runs edge-to-edge offline with Mic, Camera &amp; WebGL2!</li>
      </ol>
      <em>Note: On GitHub Free personal accounts, GitHub Pages deploys once the repository is public (Settings → Pages → Source: <strong>GitHub Actions</strong>). While private, run <code>npm run server</code> on Windows 11 and scan the local QR inside <strong>Connect</strong>.</em>
    </td>
  </tr>
</table>

---

## Complete Feature Set (100% Free, Zero MacBook, Integrated-GPU Friendly)

### Apple 2027 "Liquid Glass" Dual Themes, Easy Mode &amp; Admin Control Center
- **Dual Modern UI Themes (`Obsidian Dark` ↔ `Soft Aura Pastel`)** — 1-tap Sun/Moon toggle in the TopBar (or inside Settings) switches instantaneously between dark-room **Obsidian Liquid Glass** and a luminous soft-pastel **Soft Aura** modern theme — while keeping **Present Mode**, **Dark Align**, and the **WebGL2 stage** pure `#000000` black so zero light leaks through your projector!
- **43 Live GPU Visual Styles &amp; Fine Artwork** — dedicated categories for **Tron** (*Tron Legacy Grid*, *Tron Identity Disc*), **Matrix** (*Matrix Digital Core*, *Matrix Construct*, *Cyber Matrix Rain*), **Cyberpunk** (*Cyberpunk Night City*, *Cyber Neural Circuit*, *Synthwave Horizon*), **Psychedelic** (*Psychedelic Liquid Mandala*, *Psychedelic Wormhole*, *Geometric Kaleido*), and **Artwork** (*Starry Night Impasto*, *Kintsugi Gold &amp; Ink*, *Bauhaus Kinetic Art*, *Stained Glass*, *Gold Marble*).
- **Live GPU Post-FX Deck, Geometry/Optics &amp; AI Scene Director** — apply real-time **Kaleidoscope Mirror (3×–8×)**, **Chromatic RGB Glitch**, **CRT/Tron Scanlines**, **Laser Glow/Bloom**, **Beat Strobe**, and **X-Ray Invert** onto *any* visual, align with **Symmetry &amp; Projector Optics Charts**, or let the **AI Scene Director** restyle your entire room in 1 tap!
- **Easy Mode ↔ Studio Mode** — 1-tap toggle in the top bar between a guided 4-step **Easy Show Wizard** (*Pick Show → Fit Wall → Music &amp; Palettes → Present Live*) and full **Pro Studio Mode**.
- **Admin &amp; Settings Control Center** (`⚙`) — Apple-Settings-style switches to choose Studio Theme, enable/disable **AI Creative Studio**, **Spatial Camera Calibration**, **Auto-VJ Music Director**, **WebMIDI**, and **Camera Hand-Wave Gestures**, choose a GPU **Performance Profile** (`Eco` / `Balanced` / `Ultra`), configure optional localhost-only **Ollama**, tune **Multi-Projector Edge Blending**, clear IndexedDB media cache, or factory-reset.

### Zero-Laptop Live AR Camera Auto-Mapper, Living Physics &amp; Saved Room Mappings (`$0`, 100% Local)
- **Live Camera AR Auto-Mapper (`Live Scan`)** — opens your iPhone 16 Pro Max rear camera in a locked **16:9 projector viewfinder** (plus built-in **Demo Live Cam**), detects wall objects continuously in real time (~5fps) with glowing interactive AR hitboxes right over the live camera feed, lets you tap any box live to toggle **Live Visual / Neon Outline / Cutout Mask / Off**, switch Remix themes with **Live Sync**, and hit **Lock &amp; Fit** or **Map &amp; Project!** in 1 tap — zero laptop, zero App Store, 100% free over HTTPS!
- **Photo &amp; Demo Multi-Object Wall Scanner (`AI → From Photo / Try Demo`)** — snap or upload a wall photo (or click **Try Demo**) to detect **TV / Screens**, **Picture Frames / Windows**, **Round Clocks / Mirrors**, and **Foreground Objects** and auto-map them in 1 tap.
- **Live Play &amp; Remix Deck** — restyle *every* auto-mapped object in 1 tap with 6 smart themes (*Cyberpunk X-Ray*, *TV Ambient Halo*, *Diwali Gold &amp; Sparks*, *Living Snow Collisions*, *Neon Rain Splashes*, *Bouncing Laser Orbs*) or hit **🎲 Shuffle** while keeping your wall shapes locked!
- **Living Physics Collisions (`Snow`, `Rain`, `Sparks`, `Orbs`)** — glowing snow piles on top of your detected TV/shelves, neon rain splashes off bezels, Diwali sparks swirl around frames, and laser orbs bounce dynamically across your room!
- **Saved Room Mappings Library (`Stages → Rooms`) + Whole-Room Fit** — save up to 16 named room setups (*Living Room TV*, *Bedroom Ceiling*, *Party Wall*) with live thumbnails right on your iPhone, plus a **Whole-Room Shift/Scale/Tilt** pad (also inside **Dark Align**) for fast single-iPhone wireless alignment or tripod bumps.
- **Wireless-First Stealth Present Bar** — when mirroring wirelessly from iPhone to XGIMI MoGo 4 Laser via **AirScreen (AirPlay)**, Present Mode stays 100% clean; tap once to reveal auto-hiding **Shuffle**, **Cue**, **Flash**, and **Blackout** controls.
- **Offline Prompt → Live 60fps GLSL Visual &amp; Optional Local Ollama** — type any mood or festival (*"Diwali golden rangoli mandala"*, *"Cyberpunk laser rain"*) to synthesize guaranteed-valid WebGL2 shaders in 0ms, or enable optional localhost-only **Ollama** (`127.0.0.1:11434`) with WebGL2 validation.
- **Camera Hand-Wave Gesture Control** (`<1% CPU`) &amp; **AI Layout Recommender** — wave left/right to switch Cues or trigger a burst Flash hands-free.

### Freestyle Canvas, 3D Surface Mapping, Bezier &amp; Layer Groups
- **3D Surface Mapping &amp; iPhone LiDAR `.OBJ` Import** — built-in 3D wireframe/faceted sculptures (*Crystal*, *Cube*, *Pyramid*, *Torus*) plus a strictly bounded Wavefront `.obj` importer (`<= 2MB`) so you can load free iPhone LiDAR scans from Scaniverse or Polycam straight onto any mapped surface!
- **Layer Groups / Folders** — organize surfaces into named color-coded groups (*Left Wall*, *Ceiling*, *Stage*) with shared group visibility &amp; master group opacity multipliers.
- **True Cubic Bezier Curves + Tension Slider** — toggle smooth Cubic Bezier curves on any Polygon or Mask and sculpt organic arches &amp; silhouettes with the **Bezier Curve Tension** slider.
- **Start From Scratch (`Blank Canvas`) &amp; Laser Paint (`Paint`)** — 1-tap pure black canvas + glowing neon finger-painting right onto your wall.
- **8 Freestyle Shapes &amp; Masks** — Quad, Catmull-Rom Bicubic Curved Mesh (`3×3`/`4×4`/`6×6`), Circle/Dome, Triangle, Polygon, Freehand Trace Brush, Subtractive/Inverted Feathered Masks, plus MadMapper-style **Input Slice / UV Crop**.
- **Live Dark Wall Alignment (`Align` / `A`)** &amp; **iPhone 16 Pro Max Touch Ergonomics** — 2.5× Touch Magnifying Loupe, `28px` touch handles, Nudge D-Pad, Snapping, Solo (`S`), and 50-step Undo/Redo.

### Visual Sources, YouTube 4K, Colors &amp; 32 Live GPU Visuals/Textures
- **32 Built-In Real-Time GPU Shaders &amp; Architectural Textures** across 7 categories (*Party*, *Texture*, *Laser Filter*, *Ambient*, *Geometric*, *Nature*, *Audio*).
- **Perspective-Warped YouTube 4K Video Surfaces** — paste any YouTube URL (standard, `youtu.be`, Shorts, Live, Music, or iPhone share text) or tap 6 built-in 4K VJ presets with 1-tap **YT Play** &amp; **Control YT**.
- **Local &amp; Remote Media** — Videos (IndexedDB-persisted), Photos, Direct URLs, Live Camera, Screen/Tab Capture, Solid/Gradient fills, NYE 2027 Live Countdown, Custom Typography, Calibration Patterns, and Live GLSL Editor.

### Pro Music, Auto-VJ, Playlists, MIDI, OSC, Multi-Projector &amp; Community Hub
- **Pro Music &amp; Auto-VJ Director** — Microphone FFT, **Windows 11 System Audio Loopback** (sync straight to Spotify/YouTube without a mic!), offline **Tap-BPM Clock**, real-time **Kick/Snare/Drop + Mood Detection** (`CHILL`/`GROOVE`/`ENERGY`/`DROP`), Auto-VJ drop cue switching, and **Per-Layer Audio Target** routing (`Full`, `Brightness`, `Laser Trim`, `Scale`, `Hue`).
- **21 Built-In Stages + Open-Source Community Preset Hub** — 1-tap install curated community packs offline, plus `.mogomap.json` export/import.
- **Cues &amp; Unattended Show Playlists** — queue Cues with custom dwell durations for hands-free parties.
- **WebMIDI (`MIDI Learn`) &amp; Local OSC HTTP Trigger** — map any USB/Bluetooth MIDI pad/knob, or trigger `blackout`/`flash`/`brightness`/`cue` over LAN via `/api/osc?cmd=...`.
- **Multi-Projector Edge Blending** — span 2 projectors across a giant wall using `?mode=output&slice=left&blend=0.14` and `?mode=output&slice=right&blend=0.14`.
- **XGIMI MoGo 4 Laser Optics Profile** — Native `1920×1080`, **BT.2020 Triple-Laser Vivid Boost**, and **DLP Black Floor Clamp**.

---

## Connecting iPhone 16 Pro Max → XGIMI MoGo 4 Laser (Wi-Fi vs. Wired)

> **Important Hardware Note on XGIMI MoGo 4 Laser Ports:**
> The MoGo 4 Laser's **USB Type-C port is charging-only (PD 3.0 power input)** and does **not** accept video. Its wired video input is **HDMI**.
> That means you have **3 clean ways** to connect your iPhone 16 Pro Max:

| Method | Cable Needed? | Laptop Needed? | Latency | Best For |
| --- | --- | --- | --- | --- |
| **A · Pure Wi-Fi via AirScreen (AirPlay)** | **None** | **None!** | Low (~80ms) | **Fastest wireless iPhone-only setup tonight!** |
| **B · Wi-Fi Remote → Google TV Browser** | **None** | Background relay only | Low | Editing on iPhone while wall stays 100% clean (no mirrored UI!) |
| **C · Wired USB-C → HDMI Adapter** | **USB-C to HDMI adapter + HDMI** | **None!** | **≤ 20ms (Zero Lag!)** | **Smoothest 1080p60 quality &amp; beat sync** |

### Step 0 — Prepare Your XGIMI MoGo 4 Laser *(Do This First!)*
1. Mount the MoGo 4 Laser on a **steady tripod or flat table** aimed at your wall or objects.
2. Open the MoGo 4 Laser settings menu and **turn OFF**:
   - `Uninterrupted Auto Keystone`
   - `Intelligent Obstacle Avoidance`
   - `Intelligent Screen Alignment`
   *(If left ON, the projector will fight your manually warped corners!)*
3. In MoGoMap Studio, click the **Tuning icon** (sliders, top-right) → tap **Focus Target** to sharpen the lens, then **lock Auto Focus** on the projector.
4. When connecting via HDMI, switch the MoGo 4 Laser to **Game Mode** (`≤ 20ms` latency when Auto Keystone is OFF).

---

### Method A — 100% Wireless Wi-Fi (iPhone 16 Pro Max Only · No Laptop · No Cable!)
1. On your **XGIMI MoGo 4 Laser (Google TV)**, open the **Google Play Store** and install **AirScreen** (free AirPlay receiver for Google TV) and open it.
2. Connect both your **iPhone 16 Pro Max** and **MoGo 4 Laser** to the **same Wi-Fi** (or your iPhone Personal Hotspot).
3. On your **iPhone 16 Pro Max**, swipe down **Control Center → Screen Mirroring → select your MoGo 4 Laser (AirScreen)**.
4. Open **MoGoMap Studio** from your iPhone Home Screen, rotate your iPhone sideways (**landscape**), tap **Dark Align** to map your wall in pitch black, then tap **Lock &amp; Present**!

### Method B — Wired USB-C → HDMI (iPhone 16 Pro Max Only · Zero Lag `1080p60`)
1. Plug a **USB-C to HDMI adapter** (e.g., Apple USB-C Digital AV Multiport Adapter or any 4K60 USB-C → HDMI adapter/cable) into your **iPhone 16 Pro Max** and connect HDMI into the **MoGo 4 Laser**.
2. Switch the MoGo 4 Laser input to **HDMI** and turn **Game Mode ON**.
3. Open **MoGoMap Studio** from your iPhone Home Screen, rotate sideways, tap **Dark Align** to line up corners directly on your wall, then tap **Lock &amp; Present**!

---

### Version 1B — iPhone 16 Pro Max + MoGo 4 Laser Google TV (Wireless Wi-Fi Sync)
*Use your iPhone 16 Pro Max as a handheld wireless touch remote while the MoGo 4 Laser projects directly from its built-in Google TV browser!*

1. Connect your **Windows 11 PC** (or any Node.js host), **iPhone 16 Pro Max**, and **XGIMI MoGo 4 Laser** to the **same Wi-Fi network** (or your iPhone's personal hotspot).
2. Start the built-in LAN sync server (either by launching the **Windows 11 Desktop App**, or via terminal):
   ```bash
   npm install
   npm run server
   ```
   The server prints two live LAN URLs (and generates scannable QR codes inside **Connect**):
   - **iPhone 16 Pro Max Remote:** `http://<YOUR-LAN-IP>:5179`
   - **MoGo 4 Laser Google TV Output:** `http://<YOUR-LAN-IP>:5179/?mode=output`
3. Open the **Output URL** (`/?mode=output`) in a browser on the **MoGo 4 Laser Google TV** (e.g., *TV Bro* or *BrowseHere* from Google Play on Google TV) and enter fullscreen.
4. Open the **Remote URL** on your **iPhone 16 Pro Max** — every corner drag, texture swap, laser trim toggle, cue crossfade, and blackout syncs live to the wall over WebSockets!
   - *Tip:* In **Tuning** (top-right sliders), switch Resolution to **HD Compact (720p)** if the Google TV browser prefers lighter GPU load.

---

### Version 2 — Windows 11 Desktop App (Electron · Extended Dual-Screen HDMI)
*Best for multi-layer shows, local 4K videos, live Browser Tab / Spotify visual capture, and simultaneous studio + projector screens.*

#### Option 1 — Download Prebuilt `.exe` (No Coding Required)
1. Go to this repository's **Actions** tab → click the latest **`Build Windows 11 App & Verify Web`** run → download **`mogomap-studio-windows-x64`**.
2. Run either the **NSIS Installer** or the **Portable `.exe`** directly on Windows 11.

#### Option 2 — Run / Build from Source on Windows 11
```bash
git clone https://github.com/saif92113000/mogomap-studio.git
cd mogomap-studio
npm install
npm run start:desktop
```
To package your own Windows 11 `.exe` installer &amp; portable executable:
```bash
npm run build
npm run dist:win --workspace=@mogomap/desktop
```

#### Projecting on Windows 11 HDMI
1. Connect your **Windows 11 laptop** to the **XGIMI MoGo 4 Laser** via HDMI.
2. Press **`Win + P`** → select **Extend** *(do NOT duplicate!)*.
3. Open **MoGoMap Studio** → click **Connect** (top bar) → click **Project Here** next to your external MoGo 4 Laser HDMI display. A true frameless borderless `1080p` output window opens automatically on the projector!
4. *(Bonus)* Scan the **iPhone 16 Pro Max Remote** QR code right inside the **Connect** modal to walk around the room and fine-tune corners from your phone while Windows 11 drives HDMI!

---

## Quick How-To Recipes

- **Map a YouTube Video onto a Wall Frame or Cube**:
  1. Select a Quad/Circle/Polygon surface.
  2. Open **Sources** → tap **YouTube** → paste any `youtube.com/watch?v=...` or `youtu.be/...` link → tap **Add**.
  3. Drag the 4 corners onto your wall frame — the YouTube video warps in live 3D perspective!
- **Spread One Shader or Video Across Multiple Panels (MadMapper Input Slice)**:
  1. Assign the same source to 3 separate quads (e.g., 3 frames or shelf cubbies).
  2. Select each quad → open **Warp** → scroll to **Input Slice / Crop** → tap **Match Slice to Wall Position**!
- **Trace an Irregular Object (Lamp, Plant, Doorway, Arch)**:
  1. Open **Map** → tap **Snap / Load Photo** (take a quick photo of your wall).
  2. Tap **Trace** (for a glowing surface) or **Cutout** (for a blackout mask) and drag your finger around the object.
  3. Fine-tune any corner — or tap any **cyan midpoint dot** to split an edge!
- **Rehearse the New Year's Eve Midnight Drop**:
  1. Load **Presets → New Year's Eve 2027 Show**.
  2. Select **Center Countdown Stage** → open **Warp** → scroll to **NYE 2027 Countdown** → tap **Test 10s Drop**!
  3. Tap **Live Clock** to return to the real midnight countdown.

---

## Keyboard Shortcuts (Desktop &amp; Windows 11)

| Key | Action |
| --- | --- |
| `Ctrl/Cmd + Z` / `Ctrl/Cmd + Y` | Undo / Redo (50 levels) |
| `Arrow Keys` (`+ Shift` fast / `+ Ctrl` whole layer) | Precision nudge corner or surface |
| `A` | Toggle **Live Dark Wall Alignment** |
| `F` | Toggle **Clean Present Fullscreen** |
| `B` | Toggle **Master Blackout** |
| `Space` (hold) | **Master Blinder Flash** (white/gold drop hit) |
| `G` | Toggle alignment grid overlay |
| `Delete` / `Backspace` | Delete selected surface |
| `Esc` | Exit Present / Live Align / Draw mode / Modal |

---

## Development, QA &amp; Security

```bash
npm install
npm run dev          # Vite dev server (http://localhost:5173)
npm run build        # Build @mogomap/engine + @mogomap/web + @mogomap/desktop
npm run typecheck    # Strict TypeScript verification across all 3 workspaces
npm test             # Run 15 automated unit, security & LAN HTTP/WS tests
npm audit --omit=dev # Production dependency vulnerability audit (0 vulnerabilities)
```

- See [SECURITY.md](SECURITY.md) for our threat model, strict JSON/URL/YouTube/WebSocket/Electron sandboxing controls, and responsible disclosure policy.
- See [CONTRIBUTING.md](CONTRIBUTING.md) to contribute new GLSL shaders, room templates, or platform enhancements.
- Licensed under the [MIT License](LICENSE).

---

## Repository Architecture

```text
mogomap-studio/
├── packages/engine/       # Framework-free TypeScript + WebGL2 core (homography, bicubic mesh,
│   └── tests/             #   20 GLSL shaders/textures, BPM clock, sanitizer + 13 unit/security tests)
├── apps/web/              # Web Studio + iPhone 16 Pro Max PWA + ?mode=output Google TV receiver
├── apps/desktop/          # Windows 11 Electron app + embedded LAN HTTP/WS sync server
│   └── tests/             #   HTTP security header, traversal & WebSocket relay tests
├── docs/screenshots/      # Verified screenshots of Desktop, 3D Cube, QR Connect, iPhone PWA & Output
└── .github/workflows/     # CI test verification + automated Windows 11 .exe builder
```
