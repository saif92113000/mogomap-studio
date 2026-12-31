import type { AudioMetrics } from './types.js';

/**
 * Real-time Web Audio API FFT analyzer for music-reactive projection mapping.
 * Supports live Microphone input (e.g., iPhone 16 Pro mic near Harman Kardon speakers!)
 * or any HTMLMediaElement (uploaded video/audio).
 */
export class AudioReactiveEngine {
  private ctx: AudioContext | null = null;
  private analyser: AnalyserNode | null = null;
  private stream: MediaStream | null = null;
  private sourceNode: MediaStreamAudioSourceNode | null = null;
  private freqData: Uint8Array<ArrayBuffer> | null = null;
  private beatEnergy = 0;
  private prevBass = 0;
  private smoothBass = 0;
  private smoothMid = 0;
  private smoothHigh = 0;
  private running = false;

  get isRunning(): boolean {
    return this.running;
  }

  async startMicrophone(): Promise<{ ok: boolean; error?: string }> {
    try {
      this.stop();
      if (!navigator.mediaDevices?.getUserMedia) {
        return { ok: false, error: 'Microphone API unavailable in this browser context (HTTPS or localhost required).' };
      }
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: false,
          noiseSuppression: false,
          autoGainControl: false,
        },
        video: false,
      });
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      const ctx = new AudioCtx();
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 512;
      analyser.smoothingTimeConstant = 0.72;
      const src = ctx.createMediaStreamSource(stream);
      src.connect(analyser);

      this.ctx = ctx;
      this.analyser = analyser;
      this.stream = stream;
      this.sourceNode = src;
      this.freqData = new Uint8Array(new ArrayBuffer(analyser.frequencyBinCount));
      this.running = true;
      return { ok: true };
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Microphone permission denied.';
      return { ok: false, error: msg };
    }
  }

  stop(): void {
    this.running = false;
    try {
      this.sourceNode?.disconnect();
    } catch {
      /* noop */
    }
    this.stream?.getTracks().forEach((t) => t.stop());
    if (this.ctx && this.ctx.state !== 'closed') {
      void this.ctx.close().catch(() => {});
    }
    this.sourceNode = null;
    this.stream = null;
    this.analyser = null;
    this.ctx = null;
    this.freqData = null;
    this.smoothBass = 0;
    this.smoothMid = 0;
    this.smoothHigh = 0;
    this.beatEnergy = 0;
  }

  sample(gain = 1.2): AudioMetrics {
    if (!this.running || !this.analyser || !this.freqData) {
      return { bass: 0, mid: 0, high: 0, energy: 0, beat: 0 };
    }
    this.analyser.getByteFrequencyData(this.freqData);
    const len = this.freqData.length;
    const bassEnd = Math.max(4, Math.floor(len * 0.08));
    const midEnd = Math.max(bassEnd + 8, Math.floor(len * 0.35));

    let bassSum = 0;
    for (let i = 0; i < bassEnd; i++) bassSum += this.freqData[i];
    let midSum = 0;
    for (let i = bassEnd; i < midEnd; i++) midSum += this.freqData[i];
    let highSum = 0;
    for (let i = midEnd; i < len; i++) highSum += this.freqData[i];

    const rawBass = Math.min(1, (bassSum / (bassEnd * 255)) * gain);
    const rawMid = Math.min(1, (midSum / ((midEnd - bassEnd) * 255)) * gain);
    const rawHigh = Math.min(1, (highSum / ((len - midEnd) * 255)) * gain);

    this.smoothBass = this.smoothBass * 0.65 + rawBass * 0.35;
    this.smoothMid = this.smoothMid * 0.72 + rawMid * 0.28;
    this.smoothHigh = this.smoothHigh * 0.75 + rawHigh * 0.25;

    // Simple onset / beat detector on bass delta
    const delta = rawBass - this.prevBass;
    this.prevBass = rawBass;
    if (delta > 0.14 && rawBass > 0.32) {
      this.beatEnergy = 1.0;
    } else {
      this.beatEnergy *= 0.88;
    }

    const energy = Math.min(1, this.smoothBass * 0.5 + this.smoothMid * 0.32 + this.smoothHigh * 0.18);
    return {
      bass: this.smoothBass,
      mid: this.smoothMid,
      high: this.smoothHigh,
      energy,
      beat: this.beatEnergy,
    };
  }
}

/**
 * Precision Tap-BPM Tempo Clock & Beat-Sync Envelope Generator.
 * Works 100% offline & over LAN HTTP (even where browser Mic API requires HTTPS),
 * letting you tap along to any party track on your iPhone 16 Pro Max.
 */
export class BpmClock {
  private taps: number[] = [];
  private originMs = performance.now();

  /** Register a user tap and return smoothed BPM if >= 2 recent taps exist */
  tap(nowMs = performance.now()): number | null {
    // Reset tap window if gap > 2.2 seconds
    if (this.taps.length > 0 && nowMs - this.taps[this.taps.length - 1] > 2200) {
      this.taps = [];
    }
    this.taps.push(nowMs);
    if (this.taps.length > 6) this.taps.shift();
    this.originMs = nowMs;
    if (this.taps.length < 2) return null;

    let sum = 0;
    for (let i = 1; i < this.taps.length; i++) {
      sum += this.taps[i] - this.taps[i - 1];
    }
    const avgInterval = sum / (this.taps.length - 1);
    if (avgInterval <= 0) return null;
    const bpm = Math.round(60000 / avgInterval);
    return Math.max(50, Math.min(220, bpm));
  }

  /** Resync downbeat phase immediately to "now" (for dropping on beat 1!) */
  resync(nowMs = performance.now()): void {
    this.originMs = nowMs;
  }

  /** Sample tight kick/snare/hihat envelopes locked to BPM */
  sample(bpm: number, nowMs = performance.now()): AudioMetrics {
    const safeBpm = Math.max(50, Math.min(220, bpm || 124));
    const beatMs = 60000 / safeBpm;
    const elapsed = Math.max(0, nowMs - this.originMs);
    const phase = (elapsed % beatMs) / beatMs; // 0..1 per beat
    const halfPhase = (elapsed % (beatMs * 0.5)) / (beatMs * 0.5);
    const barBeat = Math.floor(elapsed / beatMs) % 4;

    const beat = Math.pow(1 - phase, 3.2);
    const bass = Math.min(1, Math.pow(1 - phase, 2.0) * (barBeat === 0 ? 1.0 : 0.85));
    const mid = Math.min(1, Math.pow(1 - halfPhase, 2.4) * 0.72);
    const high = Math.min(1, (0.35 + 0.65 * Math.sin(phase * Math.PI * 4) * 0.5 + 0.3) * 0.65);
    const energy = Math.min(1, bass * 0.55 + mid * 0.3 + high * 0.15);

    return { bass, mid, high, energy, beat };
  }
}

