# Security Policy

Thank you for helping keep **MoGoMap Studio** safe for creators and contributors.

## Supported Versions

| Version | Supported |
| --- | --- |
| `main` / `1.x` | ✅ Active security fixes |

## Reporting a Vulnerability

Please **do not** open a public GitHub issue for security vulnerabilities.
Instead, use GitHub's **Private Vulnerability Reporting** (Security → Advisories → Report a vulnerability) on this repository, or contact the repository owner privately.

We aim to acknowledge reports within 48 hours and ship fixes promptly.

## Security Model & Known Boundaries

- **Web / PWA Studio**: Runs 100% client-side in your browser. Media files you upload stay local in memory / IndexedDB and are never uploaded to external servers.
- **LAN Wi-Fi Sync Server (`npm run server` / Windows Desktop App)**: Designed strictly for **trusted local networks** (home Wi-Fi or personal mobile hotspot). It binds HTTP + WebSocket over plaintext LAN (`http://` / `ws://`) so mobile Safari and Google TV browsers can connect directly without self-signed TLS certificate warnings. **Do not expose port `5179` directly to the public internet.**
- **Project File Import (`.mogomap.json`) & URL Hash (`#scene=...`)**: All imported files and shared links are strictly validated (schema bounds, mesh subdivision caps, safe URL scheme allowlist, prototype-pollution key filtering).
- **Electron Desktop App**: Runs with `contextIsolation: true`, `nodeIntegration: false`, `sandbox: true`, restricted navigation/window-open handlers, and validated IPC inputs.
- **Custom GLSL Shader Editor**: User shaders execute in the browser's sandboxed WebGL2 context with source length limits.
