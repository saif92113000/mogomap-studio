import React, { useState } from 'react';
import {
  isSafeLocalOllamaUrl,
  type OutputSliceMode,
  type PerformanceProfile,
  type Project,
} from '@mogomap/engine';
import {
  Cpu,
  Monitor,
  RotateCcw,
  Settings,
  ShieldCheck,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { clearAllMediaBlobs } from '../utils/media';

interface AdminSettingsModalProps {
  project: Project;
  onUpdateSettings: (partial: Partial<Project['settings']>) => void;
  onResetFactory: () => void;
  onClose: () => void;
  onToast: (msg: string) => void;
}

export const AdminSettingsModal: React.FC<AdminSettingsModalProps> = ({
  project,
  onUpdateSettings,
  onResetFactory,
  onClose,
  onToast,
}) => {
  const s = project.settings;
  const [ollamaInput, setOllamaInput] = useState(s.ollamaUrl);
  const [ollamaStatus, setOllamaStatus] = useState<string | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);

  const handleSaveOllamaUrl = () => {
    const trimmed = ollamaInput.trim();
    if (!isSafeLocalOllamaUrl(trimmed)) {
      setOllamaStatus('Blocked: Only http://127.0.0.1 or http://localhost URLs are permitted (anti-SSRF).');
      return;
    }
    onUpdateSettings({ ollamaUrl: trimmed });
    setOllamaStatus('Localhost URL saved.');
    onToast('Ollama localhost endpoint updated');
  };

  const handleTestOllama = async () => {
    const target = ollamaInput.trim();
    if (!isSafeLocalOllamaUrl(target)) {
      setOllamaStatus('Blocked: Only localhost/127.0.0.1 allowed.');
      return;
    }
    setOllamaStatus('Checking localhost Ollama...');
    try {
      const res = await fetch(`${target.replace(/\/+$/, '')}/api/tags`);
      if (!res.ok) {
        setOllamaStatus(`Ollama responded with HTTP ${res.status}`);
        return;
      }
      const data = (await res.json()) as { models?: Array<{ name: string }> };
      const count = data.models?.length ?? 0;
      const first = data.models?.[0]?.name;
      setOllamaStatus(
        count > 0
          ? `Connected! ${count} local model(s) ready${first ? ` (e.g. ${first})` : ''}.`
          : 'Connected to Ollama, but no models pulled yet. Run: ollama pull qwen2.5-coder:3b',
      );
    } catch {
      setOllamaStatus('Ollama not running on this device — offline Local Instant AI remains active (0ms, $0).');
    }
  };

  const handleClearCache = async () => {
    await clearAllMediaBlobs();
    onToast('Cleared local IndexedDB media cache');
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-card" style={{ maxWidth: 620 }} onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <div className="modal-title">
            <Settings size={16} style={{ color: 'var(--accent)' }} />
            Admin &amp; Studio Settings
          </div>
          <button type="button" className="btn btn-icon btn-xs btn-ghost" onClick={onClose} aria-label="Close settings">
            <X size={16} />
          </button>
        </div>

        <div className="modal-body">
          {/* 1. Interface Mode & Feature Administration */}
          <div className="section-header">
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
              <Sparkles size={11} style={{ color: 'var(--accent)' }} /> Feature Administration
            </span>
            <span className="tag" style={{ color: '#34d399' }}>100% Free &amp; Local</span>
          </div>
          <div className="admin-group">
            <div className="admin-row">
              <div>
                <div className="admin-row-title">Interface Workspace Mode</div>
                <div className="admin-row-sub">Switch between guided 4-step Easy Mode and full Pro Studio Mode.</div>
              </div>
              <div className="segmented-pill">
                <button
                  type="button"
                  className={s.uiMode === 'easy' ? 'active' : ''}
                  onClick={() => onUpdateSettings({ uiMode: 'easy' })}
                >
                  Easy
                </button>
                <button
                  type="button"
                  className={s.uiMode === 'studio' ? 'active' : ''}
                  onClick={() => onUpdateSettings({ uiMode: 'studio' })}
                >
                  Studio
                </button>
              </div>
            </div>

            <div className="admin-row">
              <div>
                <div className="admin-row-title">Studio Appearance Theme</div>
                <div className="admin-row-sub">Choose Obsidian Dark or modern colorful Soft Aura Pastel (Present Mode always stays pure black).</div>
              </div>
              <div className="segmented-pill">
                <button
                  type="button"
                  className={(s.uiTheme ?? 'dark') === 'dark' ? 'active' : ''}
                  onClick={() => onUpdateSettings({ uiTheme: 'dark' })}
                >
                  Dark
                </button>
                <button
                  type="button"
                  className={s.uiTheme === 'soft-aura' ? 'active' : ''}
                  onClick={() => onUpdateSettings({ uiTheme: 'soft-aura' })}
                >
                  Soft Aura
                </button>
              </div>
            </div>

            <div className="admin-row">
              <div>
                <div className="admin-row-title">AI Creative Studio</div>
                <div className="admin-row-sub">Enable/disable Prompt-to-GLSL visual generator &amp; AI Layout Recommender.</div>
              </div>
              <button
                type="button"
                aria-label="Toggle AI Creative Studio"
                className={`toggle-switch ${s.aiEnabled ? 'on' : ''}`}
                onClick={() => onUpdateSettings({ aiEnabled: !s.aiEnabled })}
              />
            </div>

            <div className="admin-row">
              <div>
                <div className="admin-row-title">Spatial Camera Calibration &amp; Tap-Map</div>
                <div className="admin-row-sub">Enable 4-marker projector homography, 1-tap segmentation &amp; TV auto-detect.</div>
              </div>
              <button
                type="button"
                aria-label="Toggle Spatial Calibration"
                className={`toggle-switch ${s.spatialCalibrationEnabled ? 'on' : ''}`}
                onClick={() => onUpdateSettings({ spatialCalibrationEnabled: !s.spatialCalibrationEnabled })}
              />
            </div>

            <div className="admin-row">
              <div>
                <div className="admin-row-title">Auto-VJ Music Director</div>
                <div className="admin-row-sub">Automatically switch cues on bass drops and display live mood detection.</div>
              </div>
              <button
                type="button"
                aria-label="Toggle Auto-VJ Director"
                className={`toggle-switch ${s.autoVjEnabled ? 'on' : ''}`}
                onClick={() => onUpdateSettings({ autoVjEnabled: !s.autoVjEnabled })}
              />
            </div>

            <div className="admin-row">
              <div>
                <div className="admin-row-title">WebMIDI Hardware Control</div>
                <div className="admin-row-sub">Allow USB/Bluetooth MIDI controllers with 1-tap MIDI Learn (Windows 11 / Chrome).</div>
              </div>
              <button
                type="button"
                aria-label="Toggle MIDI Control"
                className={`toggle-switch ${s.midiEnabled ? 'on' : ''}`}
                onClick={() => onUpdateSettings({ midiEnabled: !s.midiEnabled })}
              />
            </div>

            <div className="admin-row">
              <div>
                <div className="admin-row-title">Camera Hand-Wave Gestures</div>
                <div className="admin-row-sub">Lightweight local motion tracker (&lt;1% CPU) for hands-free cue switching.</div>
              </div>
              <button
                type="button"
                aria-label="Toggle Camera Gestures"
                className={`toggle-switch ${s.gesturesEnabled ? 'on' : ''}`}
                onClick={() => onUpdateSettings({ gesturesEnabled: !s.gesturesEnabled })}
              />
            </div>
          </div>

          {/* 2. GPU Performance Profile (HP EliteBook iGPU & iPhone) */}
          <div className="section-header">
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
              <Cpu size={11} style={{ color: 'var(--accent-cyan)' }} /> Performance &amp; GPU Profile
            </span>
          </div>
          <div className="admin-group">
            <div className="admin-row">
              <div>
                <div className="admin-row-title">Shader Render Quality</div>
                <div className="admin-row-sub">
                  <strong>Eco</strong> saves battery on HP EliteBook iGPU &amp; iPhone; <strong>Balanced</strong> is crisp 60fps; <strong>Ultra</strong> is max detail.
                </div>
              </div>
              <div className="segmented-pill">
                {(['eco', 'balanced', 'ultra'] as PerformanceProfile[]).map((prof) => (
                  <button
                    key={prof}
                    type="button"
                    className={s.performanceProfile === prof ? 'active' : ''}
                    style={{ textTransform: 'capitalize' }}
                    onClick={() => onUpdateSettings({ performanceProfile: prof })}
                  >
                    {prof}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* 3. Optional Local Ollama AI Bridge (HP EliteBook CPU/iGPU) */}
          {s.aiEnabled && (
            <>
              <div className="section-header">
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                  <ShieldCheck size={11} style={{ color: '#a78bfa' }} /> Optional Local Ollama LLM (Windows 11)
                </span>
                <span className="tag">Localhost Only</span>
              </div>
              <div className="admin-group">
                <div className="admin-row">
                  <div>
                    <div className="admin-row-title">Use Local Ollama for Custom GLSL</div>
                    <div className="admin-row-sub">
                      Optional free local model on your HP EliteBook (e.g. <code>qwen2.5-coder:3b</code>). Falls back seamlessly to instant offline AI when unavailable.
                    </div>
                  </div>
                  <button
                    type="button"
                    aria-label="Toggle Local Ollama"
                    className={`toggle-switch ${s.ollamaEnabled ? 'on' : ''}`}
                    onClick={() => onUpdateSettings({ ollamaEnabled: !s.ollamaEnabled })}
                  />
                </div>
                {s.ollamaEnabled && (
                  <div style={{ padding: 12, display: 'flex', flexDirection: 'column', gap: 8 }}>
                    <div style={{ display: 'flex', gap: 6 }}>
                      <input
                        type="text"
                        className="input"
                        value={ollamaInput}
                        onChange={(e) => setOllamaInput(e.target.value)}
                        placeholder="http://127.0.0.1:11434"
                      />
                      <button type="button" className="btn btn-xs" onClick={handleSaveOllamaUrl}>
                        Save
                      </button>
                      <button type="button" className="btn btn-xs btn-active-cyan" onClick={() => void handleTestOllama()}>
                        Test
                      </button>
                    </div>
                    <div className="field-row">
                      <span className="field-label">Model Tag</span>
                      <input
                        type="text"
                        className="input"
                        style={{ width: 200 }}
                        value={s.ollamaModel}
                        onChange={(e) => onUpdateSettings({ ollamaModel: e.target.value })}
                        placeholder="qwen2.5-coder:3b"
                      />
                    </div>
                    {ollamaStatus && (
                      <div style={{ fontSize: 10.5, color: 'var(--accent-cyan)', lineHeight: 1.4 }}>{ollamaStatus}</div>
                    )}
                  </div>
                )}
              </div>
            </>
          )}

          {/* 4. Multi-Projector Output Slice & Edge Blending */}
          <div className="section-header">
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
              <Monitor size={11} style={{ color: 'var(--accent-gold)' }} /> Multi-Projector Edge Blending
            </span>
          </div>
          <div className="admin-group">
            <div className="admin-row">
              <div>
                <div className="admin-row-title">Output Slice Mode</div>
                <div className="admin-row-sub">
                  Combine 2 projectors across a giant wall using <code>?mode=output&amp;slice=left</code> and <code>slice=right</code>.
                </div>
              </div>
              <div className="segmented-pill">
                {(['full', 'left', 'right'] as OutputSliceMode[]).map((sl) => (
                  <button
                    key={sl}
                    type="button"
                    className={s.outputSlice === sl ? 'active' : ''}
                    style={{ textTransform: 'capitalize' }}
                    onClick={() => onUpdateSettings({ outputSlice: sl })}
                  >
                    {sl}
                  </button>
                ))}
              </div>
            </div>
            {s.outputSlice !== 'full' && (
              <div style={{ padding: '8px 12px 12px' }}>
                <div className="field">
                  <div className="field-row">
                    <span className="field-label">Overlap Soft Edge Blend</span>
                    <span className="field-value">{Math.round(s.outputEdgeBlend * 100)}%</span>
                  </div>
                  <input
                    type="range"
                    className="slider"
                    min={0.02}
                    max={0.35}
                    step={0.01}
                    value={s.outputEdgeBlend}
                    onChange={(e) => onUpdateSettings({ outputEdgeBlend: parseFloat(e.target.value) })}
                  />
                </div>
              </div>
            )}
          </div>

          {/* 5. Maintenance & Reset */}
          <div style={{ display: 'flex', gap: 8, paddingTop: 4 }}>
            <button type="button" className="btn btn-sm" style={{ flex: 1 }} onClick={() => void handleClearCache()}>
              <Trash2 size={13} /> Clear Media Cache
            </button>
            {!confirmReset ? (
              <button
                type="button"
                className="btn btn-sm btn-danger-ghost"
                style={{ flex: 1 }}
                onClick={() => setConfirmReset(true)}
              >
                <RotateCcw size={13} /> Factory Reset
              </button>
            ) : (
              <button
                type="button"
                className="btn btn-sm btn-danger-active"
                style={{ flex: 1 }}
                onClick={() => {
                  onResetFactory();
                  setConfirmReset(false);
                  onToast('Reset to clean default NYE 2027 project');
                  onClose();
                }}
              >
                Confirm Reset Now
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
