export type MidiAction =
  | 'blackout'
  | 'flash'
  | 'nextCue'
  | 'prevCue'
  | 'brightness'
  | 'cue0'
  | 'cue1'
  | 'cue2'
  | 'cue3';

export interface MidiBinding {
  action: MidiAction;
  status: number; // e.g. 0x90 (Note On) or 0xB0 (CC)
  data1: number;  // note or CC number
}

const MIDI_STORAGE_KEY = 'mogomap_midi_bindings_v1';

export class MidiController {
  private access: MIDIAccess | null = null;
  private bindings: MidiBinding[] = [];
  private learnAction: MidiAction | null = null;
  private onTrigger: ((action: MidiAction, value: number) => void) | null = null;
  private onStatusChange: ((info: { supported: boolean; devices: string[]; learning: MidiAction | null }) => void) | null = null;

  constructor() {
    this.loadBindings();
  }

  get isSupported(): boolean {
    return typeof navigator !== 'undefined' && typeof (navigator as Navigator & { requestMIDIAccess?: unknown }).requestMIDIAccess === 'function';
  }

  getBindings(): MidiBinding[] {
    return [...this.bindings];
  }

  private loadBindings(): void {
    try {
      const raw = window.localStorage.getItem(MIDI_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          this.bindings = parsed.slice(0, 32);
        }
      }
    } catch {
      /* noop */
    }
  }

  private saveBindings(): void {
    try {
      window.localStorage.setItem(MIDI_STORAGE_KEY, JSON.stringify(this.bindings));
    } catch {
      /* noop */
    }
  }

  clearBindings(): void {
    this.bindings = [];
    this.saveBindings();
  }

  startLearn(action: MidiAction | null): void {
    this.learnAction = action;
    this.emitStatus();
  }

  async connect(
    onTrigger: (action: MidiAction, value: number) => void,
    onStatusChange?: (info: { supported: boolean; devices: string[]; learning: MidiAction | null }) => void,
  ): Promise<{ ok: boolean; devices: string[]; error?: string }> {
    this.onTrigger = onTrigger;
    this.onStatusChange = onStatusChange ?? null;
    if (!this.isSupported) {
      this.emitStatus();
      return { ok: false, devices: [], error: 'WebMIDI is available on Windows 11 Desktop, Chrome & Edge.' };
    }
    try {
      const nav = navigator as Navigator & { requestMIDIAccess: () => Promise<MIDIAccess> };
      const access = await nav.requestMIDIAccess();
      this.access = access;
      this.attachInputs();
      access.onstatechange = () => {
        this.attachInputs();
        this.emitStatus();
      };
      this.emitStatus();
      return { ok: true, devices: this.listDeviceNames() };
    } catch (err) {
      return { ok: false, devices: [], error: err instanceof Error ? err.message : 'MIDI permission denied' };
    }
  }

  private listDeviceNames(): string[] {
    if (!this.access) return [];
    const names: string[] = [];
    this.access.inputs.forEach((inp) => {
      if (inp.name) names.push(inp.name);
    });
    return names;
  }

  private emitStatus(): void {
    this.onStatusChange?.({
      supported: this.isSupported,
      devices: this.listDeviceNames(),
      learning: this.learnAction,
    });
  }

  private attachInputs(): void {
    if (!this.access) return;
    this.access.inputs.forEach((input) => {
      input.onmidimessage = (evt: MIDIMessageEvent) => {
        const data = evt.data;
        if (!data || data.length < 2) return;
        const statusType = data[0] & 0xf0;
        const data1 = data[1];
        const data2 = data[2] ?? 0;

        if (this.learnAction && (statusType === 0x90 || statusType === 0xb0)) {
          if (statusType === 0x90 && data2 === 0) return;
          this.bindings = [
            ...this.bindings.filter((b) => b.action !== this.learnAction),
            { action: this.learnAction, status: statusType, data1 },
          ];
          this.saveBindings();
          this.learnAction = null;
          this.emitStatus();
          return;
        }

        for (const b of this.bindings) {
          if (b.status === statusType && b.data1 === data1) {
            if (statusType === 0x90 && data2 === 0 && b.action !== 'flash') continue;
            this.onTrigger?.(b.action, data2 / 127);
          }
        }
      };
    });
  }

  dispose(): void {
    if (this.access) {
      this.access.inputs.forEach((inp) => {
        inp.onmidimessage = null;
      });
    }
    this.access = null;
    this.onTrigger = null;
    this.onStatusChange = null;
  }
}
