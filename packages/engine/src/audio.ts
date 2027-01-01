import type { AudioMetrics, AudioMood } from './types.js';

/**
 * Real-time Web Audio API FFT analyzer with Spectral-Flux Kick/Snare/Drop & Mood detection.
 * Supports:
 * 1. Live Microphone input (iPhone 16 Pro Max / laptop mic)
 * 2. Direct System / Tab Audio Loopback on Windows 11 (Spotify, YouTube, DJ software — zero room bleed!)
 */
export class AudioReactiveEngine {
  private ctx: AudioContext | null = null;
  private analyser: AnalyserNode | null = null;
  private stream: MediaStream | null = null;
  private sourceNode: MediaStreamAudioSourceNode | null = null;
  private freqData: Uint8Array<ArrayBuffer> | null = null;
  private prevBins: Float32Array | null = null;

  private beatEnergy = 0;
  private kickEnergy = 0;
  private snareEnergy = 0;
  private dropEnergy = 0;
  private smoothBass = 0;
  private smoothMid = 0;
  private smoothHigh = 0;
  private longAvgEnergy = 0.15;
  private beatTimes: number[] = [];
  private lastBeatMs = 0;
  private lastDropMs = 0;
  private estimatedBpm = 124;
  private inputMode: 'none' | 'mic' | 'system' = 'none';
  private running = false;

  get isRunning(): boolean {
    return this.running;
  }

  get mode(): 'none' | 'mic' | 'system' {
    return this.inputMode;
  }

  private attachStream(stream: MediaStream, mode: 'mic' | 'system'): { ok: boolean; error?: string } {
    const audioTracks = stream.getAudioTracks();
    if (audioTracks.length === 0) {
      stream.getTracks().forEach((t) => t.stop());
      return { ok: false, error: 'No audio track detected. Make sure "Share audio" is checked!' };
    }
    // Drop video track if captured from screen/tab loopback to save CPU/GPU on EliteBook
    stream.getVideoTracks().forEach((t) => {
      t.stop();
      stream.removeTrack(t);
    });

    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    const ctx = new AudioCtx();
    const analyser = ctx.createAnalyser();
    analyser.fftSize = 512;
    analyser.smoothingTimeConstant = 0.68;
    const src = ctx.createMediaStreamSource(stream);
    src.connect(analyser);

    this.ctx = ctx;
    this.analyser = analyser;
    this.stream = stream;
    this.sourceNode = src;
    this.freqData = new Uint8Array(new ArrayBuffer(analyser.frequencyBinCount));
    this.prevBins = new Float32Array(analyser.frequencyBinCount);
    this.inputMode = mode;
    this.running = true;

    audioTracks[0].addEventListener('ended', () => {
      this.stop();
    });

    return { ok: true };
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
      return this.attachStream(stream, 'mic');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Microphone permission denied.';
      return { ok: false, error: msg };
    }
  }

  /** Capture direct Windows 11 system / Spotify / YouTube / DJ audio without mic room noise */
  async startSystemAudio(): Promise<{ ok: boolean; error?: string }> {
    try {
      this.stop();
      if (!navigator.mediaDevices?.getDisplayMedia) {
        return { ok: false, error: 'System audio capture is supported on Windows 11 Desktop / Chrome / Edge.' };
      }
      const stream = await navigator.mediaDevices.getDisplayMedia({
        video: true,
        audio: {
          echoCancellation: false,
          noiseSuppression: false,
          autoGainControl: false,
        } as MediaTrackConstraints,
      });
      return this.attachStream(stream, 'system');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'System audio capture cancelled.';
      return { ok: false, error: msg };
    }
  }

  stop(): void {
    this.running = false;
    this.inputMode = 'none';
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
    this.prevBins = null;
    this.smoothBass = 0;
    this.smoothMid = 0;
    this.smoothHigh = 0;
    this.beatEnergy = 0;
    this.kickEnergy = 0;
    this.snareEnergy = 0;
    this.dropEnergy = 0;
    this.beatTimes = [];
  }

  sample(gain = 1.2): AudioMetrics {
    if (!this.running || !this.analyser || !this.freqData || !this.prevBins) {
      return { bass: 0, mid: 0, high: 0, energy: 0, beat: 0, kick: 0, snare: 0, drop: 0, bpmEstimate: 0, mood: 'chill' };
    }
    this.analyser.getByteFrequencyData(this.freqData);
    const len = this.freqData.length;
    const bassEnd = Math.max(4, Math.floor(len * 0.08));
    const midEnd = Math.max(bassEnd + 8, Math.floor(len * 0.36));

    let bassSum = 0;
    let kickFlux = 0;
    for (let i = 0; i < bassEnd; i++) {
      const v = this.freqData[i] / 255;
      bassSum += v;
      const diff = v - this.prevBins[i];
      if (diff > 0) kickFlux += diff;
      this.prevBins[i] = v;
    }

    let midSum = 0;
    let snareFlux = 0;
    for (let i = bassEnd; i < midEnd; i++) {
      const v = this.freqData[i] / 255;
      midSum += v;
      const diff = v - this.prevBins[i];
      if (diff > 0) snareFlux += diff;
      this.prevBins[i] = v;
    }

    let highSum = 0;
    for (let i = midEnd; i < len; i++) {
      const v = this.freqData[i] / 255;
      highSum += v;
      this.prevBins[i] = v;
    }

    const rawBass = Math.min(1, (bassSum / bassEnd) * gain);
    const rawMid = Math.min(1, (midSum / (midEnd - bassEnd)) * gain);
    const rawHigh = Math.min(1, (highSum / (len - midEnd)) * gain);

    this.smoothBass = this.smoothBass * 0.62 + rawBass * 0.38;
    this.smoothMid = this.smoothMid * 0.70 + rawMid * 0.30;
    this.smoothHigh = this.smoothHigh * 0.74 + rawHigh * 0.26;

    const normKickFlux = Math.min(1, (kickFlux / bassEnd) * 3.8 * gain);
    const normSnareFlux = Math.min(1, (snareFlux / (midEnd - bassEnd)) * 4.2 * gain);

    const now = performance.now();
    if (normKickFlux > 0.28 && rawBass > 0.30 && now - this.lastBeatMs > 230) {
      this.kickEnergy = 1.0;
      this.beatEnergy = 1.0;
      this.lastBeatMs = now;
      this.beatTimes.push(now);
      if (this.beatTimes.length > 10) this.beatTimes.shift();
      if (this.beatTimes.length >= 4) {
        let sumInt = 0;
        let count = 0;
        for (let i = 1; i < this.beatTimes.length; i++) {
          const dt = this.beatTimes[i] - this.beatTimes[i - 1];
          if (dt >= 260 && dt <= 1150) {
            sumInt += dt;
            count++;
          }
        }
        if (count >= 2) {
          const bpm = Math.round(60000 / (sumInt / count));
          this.estimatedBpm = Math.max(60, Math.min(190, Math.round(this.estimatedBpm * 0.7 + bpm * 0.3)));
        }
      }
    } else {
      this.kickEnergy *= 0.84;
      this.beatEnergy *= 0.87;
    }

    if (normSnareFlux > 0.26 && rawMid > 0.24) {
      this.snareEnergy = Math.min(1, Math.max(this.snareEnergy, normSnareFlux * 1.4));
    } else {
      this.snareEnergy *= 0.84;
    }

    const energy = Math.min(1, this.smoothBass * 0.48 + this.smoothMid * 0.34 + this.smoothHigh * 0.18);
    // Musical Drop Detection: sudden surge far above rolling 3-second average energy
    if (energy > this.longAvgEnergy * 1.55 && energy > 0.56 && this.kickEnergy > 0.7 && now - this.lastDropMs > 4500) {
      this.dropEnergy = 1.0;
      this.lastDropMs = now;
    } else {
      this.dropEnergy *= 0.94;
    }
    this.longAvgEnergy = this.longAvgEnergy * 0.985 + energy * 0.015;

    let mood: AudioMood = 'chill';
    if (this.dropEnergy > 0.35 || (energy > 0.72 && this.kickEnergy > 0.5)) mood = 'drop';
    else if (energy > 0.52) mood = 'energy';
    else if (energy > 0.26) mood = 'groove';

    return {
      bass: this.smoothBass,
      mid: this.smoothMid,
      high: this.smoothHigh,
      energy,
      beat: this.beatEnergy,
      kick: this.kickEnergy,
      snare: this.snareEnergy,
      drop: this.dropEnergy,
      bpmEstimate: this.estimatedBpm,
      mood,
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
    const phraseBeat = Math.floor(elapsed / beatMs) % 16;

    const beat = Math.pow(1 - phase, 3.2);
    const kick = Math.pow(1 - phase, 3.8) * (barBeat === 0 || barBeat === 2 ? 1.0 : 0.78);
    const snare = barBeat === 1 || barBeat === 3 ? Math.pow(1 - phase, 4.2) : 0;
    const drop = phraseBeat === 0 && phase < 0.35 ? 1 - phase / 0.35 : 0;
    const bass = Math.min(1, Math.pow(1 - phase, 2.0) * (barBeat === 0 ? 1.0 : 0.85));
    const mid = Math.min(1, Math.pow(1 - halfPhase, 2.4) * 0.72);
    const high = Math.min(1, (0.35 + 0.65 * Math.sin(phase * Math.PI * 4) * 0.5 + 0.3) * 0.65);
    const energy = Math.min(1, bass * 0.55 + mid * 0.3 + high * 0.15);
    const mood: AudioMood = drop > 0.3 ? 'drop' : safeBpm >= 122 ? 'energy' : safeBpm >= 95 ? 'groove' : 'chill';

    return { bass, mid, high, energy, beat, kick, snare, drop, bpmEstimate: safeBpm, mood };
  }
}
