import type { EngineSoundType } from '../types';

const ENGINE_PROFILE: Record<EngineSoundType, { base: number; mult: number; type1: OscillatorType; type2: OscillatorType; fCut: number }> = {
  v8: { base: 44, mult: 1.99, type1: 'sawtooth', type2: 'triangle', fCut: 1180 },
  v10: { base: 52, mult: 2.5, type1: 'sawtooth', type2: 'sawtooth', fCut: 1450 },
  v12: { base: 60, mult: 3.0, type1: 'sawtooth', type2: 'triangle', fCut: 1680 },
  flat6: { base: 48, mult: 1.5, type1: 'sawtooth', type2: 'square', fCut: 1080 },
  inline6: { base: 50, mult: 2.0, type1: 'sawtooth', type2: 'sawtooth', fCut: 1320 },
  hybrid: { base: 56, mult: 2.98, type1: 'sawtooth', type2: 'sine', fCut: 1800 },
};

export class AudioEngine {
  private ctx: AudioContext | null = null;
  private osc1: OscillatorNode | null = null;
  private osc2: OscillatorNode | null = null;
  private engGain: GainNode | null = null;
  private engFilter: BiquadFilterNode | null = null;
  private rainGain: GainNode | null = null;
  private screechGain: GainNode | null = null;
  private screechFilter: BiquadFilterNode | null = null;
  private sirenOsc: OscillatorNode | null = null;
  private sirenGain: GainNode | null = null;
  private muted = false;
  private volume = 0.8;
  private started = false;
  private soundType: EngineSoundType = 'v8';

  public start(): void {
    if (this.started) {
      if (this.ctx?.state === 'suspended') {
        void this.ctx.resume();
      }
      return;
    }
    try {
      const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      this.ctx = new AC();

      // Multi-harmonic supercar engine synth
      this.osc1 = this.ctx.createOscillator();
      this.osc2 = this.ctx.createOscillator();
      const prof = ENGINE_PROFILE[this.soundType];
      this.osc1.type = prof.type1;
      this.osc2.type = prof.type2;
      this.osc1.frequency.value = prof.base;
      this.osc2.frequency.value = prof.base * prof.mult;

      this.engFilter = this.ctx.createBiquadFilter();
      this.engFilter.type = 'lowpass';
      this.engFilter.frequency.value = 260;

      this.engGain = this.ctx.createGain();
      this.engGain.gain.value = 0.0;

      this.osc1.connect(this.engFilter);
      this.osc2.connect(this.engFilter);
      this.engFilter.connect(this.engGain);
      this.engGain.connect(this.ctx.destination);
      this.osc1.start();
      this.osc2.start();

      // Filtered white-noise source shared for rain bed & tire screech
      const bufSize = this.ctx.sampleRate * 2;
      const noiseBuf = this.ctx.createBuffer(1, bufSize, this.ctx.sampleRate);
      const data = noiseBuf.getChannelData(0);
      for (let i = 0; i < bufSize; i++) data[i] = Math.random() * 2 - 1;
      const noise = this.ctx.createBufferSource();
      noise.buffer = noiseBuf;
      noise.loop = true;

      const rainFilter = this.ctx.createBiquadFilter();
      rainFilter.type = 'bandpass';
      rainFilter.frequency.value = 1900;
      rainFilter.Q.value = 0.6;
      this.rainGain = this.ctx.createGain();
      this.rainGain.gain.value = 0.0;
      noise.connect(rainFilter);
      rainFilter.connect(this.rainGain);
      this.rainGain.connect(this.ctx.destination);

      this.screechFilter = this.ctx.createBiquadFilter();
      this.screechFilter.type = 'bandpass';
      this.screechFilter.frequency.value = 1350;
      this.screechFilter.Q.value = 6.5;
      this.screechGain = this.ctx.createGain();
      this.screechGain.gain.value = 0.0;
      noise.connect(this.screechFilter);
      this.screechFilter.connect(this.screechGain);
      this.screechGain.connect(this.ctx.destination);
      noise.start();

      // Police wail siren oscillator
      this.sirenOsc = this.ctx.createOscillator();
      this.sirenOsc.type = 'triangle';
      this.sirenOsc.frequency.value = 720;
      this.sirenGain = this.ctx.createGain();
      this.sirenGain.gain.value = 0.0;
      this.sirenOsc.connect(this.sirenGain);
      this.sirenGain.connect(this.ctx.destination);
      this.sirenOsc.start();

      this.started = true;
    } catch {
      // Audio unavailable (headless / blocked)
    }
  }

  public setEngineProfile(type: EngineSoundType): void {
    this.soundType = type;
    if (!this.osc1 || !this.osc2) return;
    const p = ENGINE_PROFILE[type];
    this.osc1.type = p.type1;
    this.osc2.type = p.type2;
  }

  public update(
    rpm: number,
    throttle: number,
    isRaining: boolean,
    driftSlip = 0,
    sirenProximity = 0,
    t = 0
  ): void {
    if (!this.started || !this.ctx || !this.osc1 || !this.osc2 || !this.engGain || !this.engFilter || !this.rainGain) return;
    const now = this.ctx.currentTime;
    if (this.muted) {
      this.engGain.gain.setTargetAtTime(0, now, 0.08);
      this.rainGain.gain.setTargetAtTime(0, now, 0.12);
      this.screechGain?.gain.setTargetAtTime(0, now, 0.08);
      this.sirenGain?.gain.setTargetAtTime(0, now, 0.08);
      return;
    }
    const p = ENGINE_PROFILE[this.soundType];
    const baseFreq = p.base + (rpm / 9000) * 195;
    this.osc1.frequency.setTargetAtTime(baseFreq, now, 0.04);
    this.osc2.frequency.setTargetAtTime(baseFreq * p.mult, now, 0.04);
    this.engFilter.frequency.setTargetAtTime(220 + (rpm / 9000) * p.fCut + throttle * 480, now, 0.05);
    this.engGain.gain.setTargetAtTime((0.025 + throttle * 0.055) * this.volume, now, 0.06);
    this.rainGain.gain.setTargetAtTime((isRaining ? 0.04 : 0.0) * this.volume, now, 0.25);

    if (this.screechGain && this.screechFilter) {
      const screech = Math.max(0, Math.min(1, driftSlip));
      this.screechFilter.frequency.setTargetAtTime(1180 + screech * 520, now, 0.04);
      this.screechGain.gain.setTargetAtTime(screech * 0.065 * this.volume, now, 0.05);
    }

    if (this.sirenGain && this.sirenOsc) {
      const prox = Math.max(0, Math.min(1, sirenProximity));
      const wail = 680 + Math.sin(t * 4.4) * 290;
      this.sirenOsc.frequency.setTargetAtTime(wail, now, 0.04);
      this.sirenGain.gain.setTargetAtTime(prox * 0.035 * this.volume, now, 0.08);
    }
  }

  public playTone(freq: number, durationSec = 0.14, type: OscillatorType = 'sine', gainVal = 0.08): void {
    if (!this.started || !this.ctx || this.muted) return;
    try {
      const now = this.ctx.currentTime;
      const o = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      o.type = type;
      o.frequency.setValueAtTime(freq, now);
      g.gain.setValueAtTime(Math.max(0.001, gainVal * this.volume), now);
      g.gain.exponentialRampToValueAtTime(0.001, now + durationSec);
      o.connect(g);
      g.connect(this.ctx.destination);
      o.start(now);
      o.stop(now + durationSec + 0.02);
    } catch {
      // ignore
    }
  }

  public setVolume(v: number): void {
    this.volume = Math.max(0, Math.min(1, v));
  }

  public setMuted(m: boolean): void {
    this.muted = m;
  }

  public dispose(): void {
    try {
      this.ctx?.close();
    } catch {
      // ignore
    }
  }
}
