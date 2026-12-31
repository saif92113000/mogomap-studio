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

## Complete Feature Set

### Freestyle Canvas, Laser Paint &amp; Warping
- **Start From Scratch (`Blank Canvas`)** — 1-tap pure black empty canvas (no forced pre-made squares!) with a ready **Laser Paint** layer, plus **iPhone Quick Freestyle Bar** (`Blank`, `Trace`, `Paint`, `Dark Align`, `Undo`) right at the top of the phone screen.
- **Live Freestyle Laser Paint (`Paint`)** — drag your finger on iPhone 16 Pro Max to paint glowing neon/laser art, write `"HAPPY 2027!"`, or outline room objects live onto your wall (6 neon colors, S/M/L brush, Undo stroke, Clear).
- **True Projective Homography (WebGL2 GLSL ES 3.00)** — DLT 3×3 matrix solved &amp; inverted per pixel so straight lines stay razor-sharp in real 3D perspective (no affine diagonal seam distortion).
- **8 Freestyle Shapes &amp; Masks**:
  - **Quad** — 4-corner perspective warp
  - **Curved Smooth Mesh** (`3×3`, `4×4`, `6×6`) — **Catmull-Rom bicubic subdivision** for silky curves around pillars, curtains, sofas, and lamps
  - **Circle / Ellipse / Dome** — perspective-tilted smooth anti-aliased SDF portal
  - **Triangle** — architectural facets &amp; wedges
  - **Click-to-Draw Polygon** — place arbitrary vertices, tap cyan **midpoint dots** to split any edge, and toggle **Smooth Organic Curves** (Chaikin corner-cutting!) for fluid silhouettes
  - **Freehand Trace Brush** (`Trace`) — drag your finger/mouse around any object; automatically simplified via **Ramer-Douglas-Peucker** into clean editable vertices
  - **Subtractive &amp; Inverted Cutout Masks** (`Mask` / `Cutout`) — cleanly blackout TVs, picture frames, mullions, and wall switches with smooth feathered blur &amp; optional Smooth Organic Curves
- **MadMapper-Style Input Slice / UV Crop** — visual 16:9 crop preview box + 1-tap **Match Slice to Wall Position** to spread one video/shader seamlessly across multiple separate panels or shelves!
- **Wall Trace Photo (Editor-Only)** — snap a photo of your room wall from your iPhone 16 Pro Max and trace shapes/masks directly over it (never shown on projector output).
- **Live Dark Wall Alignment (`Align` / `A`)** — hides all studio panels on a 100% pure black screen with glowing circular handles + Nudge D-Pad so you can map directly onto your wall in a dark room, then tap **Lock &amp; Present**!
- **iPhone 16 Pro Max Touch Ergonomics** — **2.5× Touch Magnifying Loupe** above your fingertip, extra-large `28px` touch handles, floating **Nudge D-Pad**, smart **Snapping**, **Solo (`S`)**, and **50-step Undo/Redo**.

### Visual Sources, YouTube 4K, Colors &amp; 32 Live GPU Visuals/Textures
- **32 Built-In Real-Time GPU Shaders &amp; Architectural Textures** (filterable across 7 categories, 0 external downloads):
  - **Party &amp; NYE (4)**: *Synthwave Horizon*, *Club Laser Beams*, *Golden Confetti*, *NYE Fireworks*
  - **Architectural &amp; VJ Textures (9)**: *Neon Bricks*, *Gold Marble*, *Laser Scanlines*, *Stained Glass*, *Holo Voronoi*, *Optical Spiral*, *Molten Obsidian*, *Crystal Facets*, *3D Optical Cubes*
  - **MoGo 4 Laser Specials (4)**: *Gold Champagne*, *Solar Sunset*, *Lunar Eclipse*, *Water Ripple*
  - **Audio Reactive (3)**: *Audio Pulse*, *Tesla Lightning*, *Soundwave Ribbons*
  - **Ambient, Geometric &amp; Nature (12)**: *Aurora Laser*, *Cosmic Nebula*, *Neon Tunnel*, *Liquid Plasma*, *Cyber Grid*, *Cyber Matrix Rain*, *Starfield Drift*, *Ember Hearth*, *Geometric Kaleido*, *Rain on Glass*, *Sakura Night Mist*, *Bioluminescent Reef*
- **Perspective-Warped YouTube 4K Video Surfaces** — paste any YouTube URL (standard, `youtu.be`, Shorts, Live, Music, or copied iPhone share text) **or tap 6 built-in 4K VJ presets** (*4K Fireworks*, *Cozy Fireplace 60fps*, *Neon Sci-Fi Tunnel*, *Abstract Neon Loop*, *Northern Lights*, *2027 Global Fireworks*) and warp it in exact 3D perspective onto any Quad, Circle, Triangle, or Polygon using `matrix3d` homography! Includes 1-tap **YT Play** &amp; **Control YT** interactive mode for iPhone Safari play/unmute/quality controls.
- **Local &amp; Remote Media**: Upload **Videos** (loop, mute, pause, speed; persisted in IndexedDB), **Photos**, **Direct `.mp4`/`.png` URLs**, **Live Camera** (`getUserMedia`), **Desktop Screen / Browser Tab Capture** (`getDisplayMedia`), **Solid &amp; 2-Color Gradients** (with angle control), and **Calibration Test Patterns**.
- **NYE 2027 Live Countdown &amp; Custom Text Banners** — counts down in your device's local timezone and bursts into animated confetti + `"HAPPY NEW YEAR 2027"` at midnight, complete with a **Test 10s Drop** rehearsal button!
- **Live GLSL Shader Editor** — write and hot-compile custom GLSL ES 3.00 fragment shaders with live error reporting.

### Effects, 21 Ready-Made Templates &amp; Live Show Control
- **GPU Laser Edge Trim FX** — crisp animated chasing neon/laser outline along any mapped surface perimeter (looks stunning on the MoGo 4 Laser's triple-laser optics!).
- **10 One-Tap Scene Color Palettes** (*NYE Gold*, *Laser Cyber*, *Aurora*, *Solar Ember*, *Neon Rose*, *Emerald Zen*, *Deep Ocean*, *Royal Dusk*, *Lunar Ice*, *Pure Laser*) for single surface or whole-scene re-theming.
- **21 Curated One-Tap Templates** (filterable by *Event*, *Home*, *Architectural*, *Creative*, *Calibration*): *New Year's Eve 2027 Show (4 cues)*, *Blank Freestyle Canvas*, *YouTube Cinema &amp; Laser Halo*, *Cyberpunk DJ Booth &amp; Stage (3 cues)*, *Cozy Fireplace &amp; Mantel Wall*, *3D Floating Hologram Prism*, *Cathedral Stained Glass Wall*, *Ceiling Nebula &amp; Sakura Chill (3 cues)*, *Synthwave 80s Arcade Wall*, *Festival Mirror Triptych*, *Memory Wall Collage (5 Frames)*, *VIP Lounge &amp; Neon Bar Sign (2 cues)*, *3D Isometric Cube / Box*, *Living Room Art Gallery*, *Doorway &amp; Arch Portal*, *Fake Rainy Window*, *Ceiling Planetarium*, *Cabinet &amp; Shelf Cubes (3×2)*, *TV / Monitor Halo Cutout*, *Curved Wall / Pillar Mesh (4×4)*, and *MoGo 4 Laser Calibration Rig*.
- **Cue Deck &amp; 1-Tap Auto-Show** — smooth eased crossfades between scenes while keeping your wall warp locked, plus a 1-tap **Auto** button in the mobile quick bar.
- **Dual Beat-Sync Engine**: Live **Microphone FFT** (`Mic`) + offline **Tap-BPM Tempo Clock** (works 100% over LAN HTTP without needing mic permissions!).
- **Hold-to-Flash Blinder (`Flash` / `Spacebar`)**, **Master Blackout (`B`)**, **Freeze Frame**, and **Easy Quick Controls** (Projector Brightness, Mirror H, Flip V).
- **XGIMI MoGo 4 Laser Optics Profile**: Native `1920×1080` preset, **BT.2020 Triple-Laser Vivid Boost**, and **DLP Black Floor Clamp** (kills faint grey projector spill outside mapped shapes).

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
