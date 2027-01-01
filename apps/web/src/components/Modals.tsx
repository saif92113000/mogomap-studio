import React, { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import {
  encodeProjectToHash,
  RESOLUTION_PRESETS,
  type Project,
  type TestPatternType,
} from '@mogomap/engine';
import {
  Check,
  Copy,
  ExternalLink,
  Monitor,
  Smartphone,
  Tv,
  Wifi,
  X,
  Zap,
} from 'lucide-react';
import type { DesktopDisplayInfo, DesktopServerInfo, SyncStatus } from '../store/sync';

/* ================= XGIMI MoGo 4 Laser Hardware Profile & Setup Guide ================= */
interface ProjectorSetupModalProps {
  project: Project;
  onUpdateSettings: (partial: Partial<Project['settings']>) => void;
  onClose: () => void;
  onToast: (msg: string) => void;
}

export const ProjectorSetupModal: React.FC<ProjectorSetupModalProps> = ({
  project,
  onUpdateSettings,
  onClose,
  onToast,
}) => {
  const s = project.settings;

  const setTest = (pat: TestPatternType | null) => {
    onUpdateSettings({ outputTestPattern: s.outputTestPattern === pat ? null : pat });
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-card" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <div className="modal-title">
            <Zap size={16} style={{ color: 'var(--accent)' }} />
            XGIMI MoGo 4 Laser · Tuning & Setup
          </div>
          <button type="button" className="btn btn-icon btn-xs btn-ghost" onClick={onClose}>
            <X size={15} />
          </button>
        </div>
        <div className="modal-body">
          <div className="section-card">
            <div className="section-header">Output Resolution Preset</div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
              {RESOLUTION_PRESETS.map((preset) => {
                const active = s.resolution.width === preset.width && s.resolution.height === preset.height;
                return (
                  <button
                    key={preset.label}
                    type="button"
                    className={`list-item ${active ? 'selected' : ''}`}
                    onClick={() => {
                      onUpdateSettings({
                        resolution: { width: preset.width, height: preset.height },
                        presetName: preset.label,
                      });
                      onToast(`Stage set to ${preset.width}×${preset.height}`);
                    }}
                  >
                    <div className="list-item-info">
                      <div className="list-item-title">{preset.label}</div>
                      <div className="list-item-meta">{preset.note}</div>
                    </div>
                    {active && <Check size={14} style={{ color: 'var(--accent)' }} />}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="section-card">
            <div className="section-header">Laser Optics & Color Compensation</div>
            <div className="toggle-row">
              <span>BT.2020 Triple-Laser Vivid Boost</span>
              <button
                type="button"
                className={`toggle-switch ${s.bt2020Boost ? 'on' : ''}`}
                onClick={() => onUpdateSettings({ bt2020Boost: !s.bt2020Boost })}
              />
            </div>
            <div className="field">
              <div className="field-row">
                <span className="field-label">DLP Black Floor Clamp (cuts grey spill)</span>
                <span className="field-value">{Math.round(s.blackFloorClamp * 100)}%</span>
              </div>
              <input
                type="range"
                className="slider"
                min={0}
                max={0.1}
                step={0.005}
                value={s.blackFloorClamp}
                onChange={(e) => onUpdateSettings({ blackFloorClamp: parseFloat(e.target.value) })}
              />
            </div>
            <div className="field">
              <div className="field-row">
                <span className="field-label">Master Dimmer / Brightness</span>
                <span className="field-value">{Math.round(s.masterBrightness * 100)}%</span>
              </div>
              <input
                type="range"
                className="slider"
                min={0.1}
                max={1.4}
                step={0.02}
                value={s.masterBrightness}
                onChange={(e) => onUpdateSettings({ masterBrightness: parseFloat(e.target.value) })}
              />
            </div>
            <div className="toggle-row">
              <span>Show FPS Counter in Studio</span>
              <button
                type="button"
                className={`toggle-switch ${s.showFps ? 'on' : ''}`}
                onClick={() => onUpdateSettings({ showFps: !s.showFps })}
              />
            </div>
          </div>

          <div className="section-card">
            <div className="section-header">Quick Projector Test Pattern Override</div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 5 }}>
              {(
                [
                  ['mogo4-focus', 'Focus Target'],
                  ['alignment-grid', 'Align Grid'],
                  ['checkerboard', 'Checker'],
                  ['crosshair', 'Crosshair'],
                  ['color-bars', 'Color Bars'],
                  ['white-field', 'Full White'],
                ] as [TestPatternType, string][]
              ).map(([pat, label]) => (
                <button
                  key={pat}
                  type="button"
                  className={`btn btn-xs ${s.outputTestPattern === pat ? 'btn-active' : ''}`}
                  onClick={() => setTest(pat)}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          <div className="section-card">
            <div className="section-header">Required MoGo 4 Laser Menu Checklist</div>
            <div className="checklist-item">
              <span className="checklist-badge">STEP 1</span>
              <div style={{ fontSize: 11.5, color: 'var(--text-secondary)' }}>
                <strong style={{ color: 'var(--text-primary)' }}>Turn OFF Uninterrupted Auto Keystone</strong> &{' '}
                <strong style={{ color: 'var(--text-primary)' }}>Obstacle Avoidance</strong> so the projector stops shifting your manually warped corners.
              </div>
            </div>
            <div className="checklist-item">
              <span className="checklist-badge">STEP 2</span>
              <div style={{ fontSize: 11.5, color: 'var(--text-secondary)' }}>
                Focus once on the wall using the Focus Target above, then <strong style={{ color: 'var(--text-primary)' }}>lock Auto Focus</strong>.
              </div>
            </div>
            <div className="checklist-item">
              <span className="checklist-badge">STEP 3</span>
              <div style={{ fontSize: 11.5, color: 'var(--text-secondary)' }}>
                When using HDMI from <strong style={{ color: 'var(--text-primary)' }}>iPhone 16 Pro Max</strong> (USB-C → HDMI) or Windows 11, enable{' '}
                <strong style={{ color: 'var(--text-primary)' }}>Game Mode (≤20ms lag)</strong>.
              </div>
            </div>
            <div className="checklist-item">
              <span className="checklist-badge">STEP 4</span>
              <div style={{ fontSize: 11.5, color: 'var(--text-secondary)' }}>
                Put the MoGo 4 Laser on a rigid tripod/surface — even a 1 cm bump shifts your wall map.
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

/* ================= MULTI-SCREEN & WI-FI QR PAIRING MODAL ================= */
interface ConnectModalProps {
  project: Project;
  syncStatus: SyncStatus;
  onConnectWs: (url: string) => void;
  onDisconnectWs: () => void;
  onOpenPopout: () => void;
  onClose: () => void;
  onToast: (msg: string) => void;
}

export const ConnectModal: React.FC<ConnectModalProps> = ({
  project,
  syncStatus,
  onConnectWs,
  onDisconnectWs,
  onOpenPopout,
  onClose,
  onToast,
}) => {
  const [displays, setDisplays] = useState<DesktopDisplayInfo[]>([]);
  const [serverInfo, setServerInfo] = useState<DesktopServerInfo | null>(null);
  const [qrPhone, setQrPhone] = useState<string>('');
  const [qrTv, setQrTv] = useState<string>('');
  const [wsInput, setWsInput] = useState(syncStatus.wsUrl ?? '');

  useEffect(() => {
    if (window.mogomapDesktop) {
      void window.mogomapDesktop.getDisplays().then(setDisplays);
      void window.mogomapDesktop.getServerInfo().then(setServerInfo);
    }
  }, []);

  // Build QR codes offline using bundled `qrcode` package
  useEffect(() => {
    const baseUrl = serverInfo?.lanUrls[0] || window.location.origin + window.location.pathname;
    const phoneUrl = baseUrl;
    const tvUrl = `${baseUrl}${baseUrl.includes('?') ? '&' : '?'}mode=output`;
    void QRCode.toDataURL(phoneUrl, { width: 220, margin: 1 }).then(setQrPhone).catch(() => {});
    void QRCode.toDataURL(tvUrl, { width: 220, margin: 1 }).then(setQrTv).catch(() => {});
  }, [serverInfo]);

  const copyShareHashLink = async () => {
    const hash = encodeProjectToHash(project);
    const url = `${window.location.origin}${window.location.pathname}?mode=output#scene=${hash}`;
    try {
      await navigator.clipboard.writeText(url);
      onToast('Direct output snapshot URL copied!');
    } catch {
      onToast('Could not access clipboard');
    }
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-card" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <div className="modal-title">
            <Wifi size={16} style={{ color: 'var(--accent-cyan)' }} />
            Connect Projector & iPhone 16 Pro Max
          </div>
          <button type="button" className="btn btn-icon btn-xs btn-ghost" onClick={onClose}>
            <X size={15} />
          </button>
        </div>
        <div className="modal-body">
          {/* Desktop Electron Multi-Display HDMI Picker */}
          {window.mogomapDesktop && displays.length > 0 && (
            <div className="section-card" style={{ borderColor: 'rgba(255,107,43,0.35)' }}>
              <div className="section-header">
                <span>Windows 11 HDMI Displays</span>
                <span style={{ color: 'var(--accent)' }}>{displays.length} Detected</span>
              </div>
              {displays.map((d) => (
                <div key={d.id} className="list-item">
                  <div className="list-item-icon">
                    <Monitor size={14} />
                  </div>
                  <div className="list-item-info">
                    <div className="list-item-title">
                      {d.label} {d.isPrimary ? '(Primary)' : '(External HDMI)'}
                    </div>
                    <div className="list-item-meta">
                      {d.bounds.width}×{d.bounds.height} @ ({d.bounds.x}, {d.bounds.y})
                    </div>
                  </div>
                  <button
                    type="button"
                    className="btn btn-xs btn-primary"
                    onClick={() => {
                      void window.mogomapDesktop?.openOutputOnDisplay(d.id);
                      onToast(`Sending clean 1080p output to ${d.label}`);
                    }}
                  >
                    Project Here
                  </button>
                </div>
              ))}
            </div>
          )}

          {/* Wireless-First iPhone 16 Pro Max -> XGIMI MoGo 4 Laser Guide (Zero Laptop!) */}
          <div className="section-card" style={{ borderColor: 'rgba(56, 189, 248, 0.35)' }}>
            <div className="section-header">
              <span style={{ color: 'var(--accent-cyan)' }}>Wireless iPhone → MoGo 4 Laser (Recommended, No Laptop!)</span>
            </div>
            <div className="checklist-item">
              <span className="checklist-badge">WIRELESS</span>
              <div style={{ fontSize: 11.5, color: 'var(--text-secondary)', lineHeight: 1.4 }}>
                Open the free <strong style={{ color: 'var(--text-primary)' }}>AirScreen</strong> app on your XGIMI MoGo 4 Laser (Google TV) → swipe down Control Center on iPhone 16 Pro Max → tap{' '}
                <strong style={{ color: 'var(--text-primary)' }}>Screen Mirroring</strong> → tap AirScreen → rotate sideways &amp; tap{' '}
                <strong style={{ color: 'var(--text-primary)' }}>Present</strong>! Tap once during Present Mode to reveal stealth Shuffle / Flash / Cue controls.
              </div>
            </div>
            <div style={{ fontSize: 10.5, color: 'var(--text-muted)', lineHeight: 1.4 }}>
              <strong>Note:</strong> MoGo 4 Laser&apos;s USB-C port is charging-only (no USB video). If Wi-Fi is congested, use a <strong>USB-C → HDMI</strong> adapter into the projector&apos;s HDMI port instead.
            </div>
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
              <button type="button" className="btn btn-sm btn-primary" style={{ flex: 1 }} onClick={onOpenPopout}>
                <ExternalLink size={13} /> Open Output Window (Extended HDMI)
              </button>
              <button type="button" className="btn btn-sm" onClick={() => void copyShareHashLink()}>
                <Copy size={13} /> Copy Scene Link
              </button>
            </div>
          </div>

          {/* QR Codes for Wireless LAN Sync */}
          <div className="section-card">
            <div className="section-header">
              <span>Wireless Wi-Fi Sync (QR Codes)</span>
              <span style={{ color: syncStatus.wsConnected ? 'var(--accent-emerald)' : 'var(--text-muted)' }}>
                {syncStatus.wsConnected ? `LIVE · ${syncStatus.peers} peer(s)` : 'Local / Offline'}
              </span>
            </div>
            <div className="qr-grid">
              <div className="qr-box">
                <div style={{ display: 'flex', alignItems: 'center', gap: 5, fontWeight: 700, fontSize: 12 }}>
                  <Smartphone size={14} style={{ color: 'var(--accent)' }} /> iPhone 16 Pro Max Remote
                </div>
                {qrPhone && <img src={qrPhone} alt="iPhone remote QR code" />}
                <span style={{ fontFamily: 'var(--font-mono)', fontSize: 9.5, color: 'var(--text-muted)', wordBreak: 'break-all' }}>
                  {serverInfo?.lanUrls[0] || window.location.origin + window.location.pathname}
                </span>
              </div>
              <div className="qr-box">
                <div style={{ display: 'flex', alignItems: 'center', gap: 5, fontWeight: 700, fontSize: 12 }}>
                  <Tv size={14} style={{ color: 'var(--accent-cyan)' }} /> MoGo 4 Laser (Google TV)
                </div>
                {qrTv && <img src={qrTv} alt="MoGo 4 Laser receiver QR code" />}
                <span style={{ fontFamily: 'var(--font-mono)', fontSize: 9.5, color: 'var(--text-muted)', wordBreak: 'break-all' }}>
                  {(serverInfo?.lanUrls[0] || window.location.origin + window.location.pathname)}?mode=output
                </span>
              </div>
            </div>
            <div style={{ display: 'flex', gap: 6, marginTop: 4 }}>
              <input
                type="text"
                className="input"
                placeholder="ws://192.168.1.20:5179/ws"
                value={wsInput}
                onChange={(e) => setWsInput(e.target.value)}
              />
              {syncStatus.wsConnected ? (
                <button type="button" className="btn btn-sm" onClick={onDisconnectWs}>
                  Disconnect
                </button>
              ) : (
                <button
                  type="button"
                  className="btn btn-sm btn-primary"
                  onClick={() => {
                    if (wsInput.trim()) onConnectWs(wsInput.trim());
                  }}
                >
                  Connect WS
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
