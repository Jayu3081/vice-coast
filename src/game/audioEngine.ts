import { assetUrl } from './assetUrl';
import { CAR_MAP } from './carCatalog';
import type { CarId } from '../types';

interface LoopEntry {
  file: string;
  rpm: number;
  layer: 'on' | 'off';
  gain: number;
}

interface PackManifest {
  version: number;
  name: string;
  loops: LoopEntry[];
}

interface LoadedLoop {
  rpm: number;
  layer: 'on' | 'off';
  gain: number;
  buffer: AudioBuffer;
  source: AudioBufferSourceNode | null;
  gainNode: GainNode | null;
}

interface CarAudioTuning {
  packId: '765lt' | 'gt3rs' | 'sto' | 'svj' | 'temerario' | 'turbos';
  pitchScale: number; // Fine character tuning without losing natural timbre
  masterGain: number;
  idleRpm: number;
  redlineRpm: number;
  lpBase: number;
  lpOpen: number;
  turboAmount: number; // 0 = NA, >0 = turbo spool & BOV hiss
  electricWhine: number; // Hybrid e-motor whine (McLaren P1)
  crackleChance: number; // Lift-off exhaust crackle intensity
  shiftPopGain: number;
  bassShelfDb: number;
  presenceDb: number;
}

const CAR_AUDIO_TUNING: Record<CarId, CarAudioTuning> = {
  ferrari458: {
    packId: 'temerario',
    pitchScale: 1.04,
    masterGain: 0.72,
    idleRpm: 1050,
    redlineRpm: 9000,
    lpBase: 900,
    lpOpen: 7200,
    turboAmount: 0,
    electricWhine: 0,
    crackleChance: 0.45,
    shiftPopGain: 0.22,
    bassShelfDb: 2.0,
    presenceDb: 4.5,
  },
  silviaS15: {
    packId: 'sto',
    pitchScale: 0.84,
    masterGain: 0.65,
    idleRpm: 900,
    redlineRpm: 7600,
    lpBase: 760,
    lpOpen: 5200,
    turboAmount: 0.85,
    electricWhine: 0,
    crackleChance: 0.72,
    shiftPopGain: 0.28,
    bassShelfDb: 3.5,
    presenceDb: 2.5,
  },
  r34Gtr: {
    packId: 'turbos',
    pitchScale: 1.12,
    masterGain: 0.68,
    idleRpm: 950,
    redlineRpm: 8000,
    lpBase: 820,
    lpOpen: 6100,
    turboAmount: 0.92,
    electricWhine: 0,
    crackleChance: 0.65,
    shiftPopGain: 0.26,
    bassShelfDb: 3.0,
    presenceDb: 3.5,
  },
  porsche930: {
    packId: 'turbos',
    pitchScale: 0.92,
    masterGain: 0.72,
    idleRpm: 880,
    redlineRpm: 6800,
    lpBase: 680,
    lpOpen: 4900,
    turboAmount: 0.80,
    electricWhine: 0,
    crackleChance: 0.55,
    shiftPopGain: 0.24,
    bassShelfDb: 4.5,
    presenceDb: 1.5,
  },
  carrera4s: {
    packId: 'gt3rs',
    pitchScale: 0.98,
    masterGain: 0.72,
    idleRpm: 980,
    redlineRpm: 9000,
    lpBase: 900,
    lpOpen: 7400,
    turboAmount: 0,
    electricWhine: 0,
    crackleChance: 0.42,
    shiftPopGain: 0.20,
    bassShelfDb: 2.5,
    presenceDb: 4.0,
  },
  centenario: {
    packId: 'svj',
    pitchScale: 1.0,
    masterGain: 0.78,
    idleRpm: 950,
    redlineRpm: 8500,
    lpBase: 1000,
    lpOpen: 8200,
    turboAmount: 0,
    electricWhine: 0,
    crackleChance: 0.82,
    shiftPopGain: 0.34,
    bassShelfDb: 3.5,
    presenceDb: 5.0,
  },
  mclarenP1: {
    packId: '765lt',
    pitchScale: 1.0,
    masterGain: 0.74,
    idleRpm: 950,
    redlineRpm: 8500,
    lpBase: 920,
    lpOpen: 7000,
    turboAmount: 0.78,
    electricWhine: 0.55,
    crackleChance: 0.76,
    shiftPopGain: 0.30,
    bassShelfDb: 4.0,
    presenceDb: 4.0,
  },
};

export interface AudioUpdateState {
  rpm: number;
  throttle: number;
  speedKmh: number;
  rainIntensity: number; // 0..1
  driftSlip: number; // 0..1
  braking: boolean;
  interior: boolean; // Cockpit low-pass perspective
  garageRevActive?: boolean;
  rivalDoppler?: number; // 0..1 closest rival proximity
  rivalApproachSpeed?: number; // + approaching, - receding
}

export class AudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private engineBus: GainNode | null = null;
  private engBass: BiquadFilterNode | null = null;
  private engPresence: BiquadFilterNode | null = null;
  private engPerspectiveLP: BiquadFilterNode | null = null;
  private noiseBuf: AudioBuffer | null = null;

  // Environmental & aux layers
  private rainGain: GainNode | null = null;
  private screechGain: GainNode | null = null;
  private screechFilter: BiquadFilterNode | null = null;
  private turboOsc: OscillatorNode | null = null;
  private turboGain: GainNode | null = null;
  private evOsc: OscillatorNode | null = null;
  private evGain: GainNode | null = null;
  private rivalOsc: OscillatorNode | null = null;
  private rivalGain: GainNode | null = null;

  // Per-pack cache + active car loops
  private bufferCache = new Map<string, Array<{ rpm: number; layer: 'on' | 'off'; gain: number; buffer: AudioBuffer }>>();
  private activeLoops: LoadedLoop[] = [];
  private activeCarId: CarId = 'ferrari458';
  private activeTuning: CarAudioTuning = CAR_AUDIO_TUNING.ferrari458;
  private loadingCarToken = 0;

  // Fallback harmonic synth (plays smoothly ONLY while real WAV pack is still fetching)
  private fbOsc1: OscillatorNode | null = null;
  private fbOsc2: OscillatorNode | null = null;
  private fbGain: GainNode | null = null;
  private fbFilter: BiquadFilterNode | null = null;
  private usingRealSamples = false;

  // Dynamic state
  private muted = false;
  private volume = 0.8;
  private started = false;
  private prevThrottle = 0;
  private lastCrackleMs = 0;
  private lastTurboBoost = 0;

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

      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.muted ? 0 : this.volume;

      // Soft limiter compressor to avoid clipping on stacked loops & exhaust pops
      const comp = this.ctx.createDynamicsCompressor();
      comp.threshold.value = -10;
      comp.knee.value = 18;
      comp.ratio.value = 5;
      comp.attack.value = 0.004;
      comp.release.value = 0.14;
      this.masterGain.connect(comp);
      comp.connect(this.ctx.destination);

      // Engine bus with bass shelf, presence EQ & interior/exterior low-pass perspective
      this.engineBus = this.ctx.createGain();
      this.engineBus.gain.value = 1.0;

      this.engBass = this.ctx.createBiquadFilter();
      this.engBass.type = 'lowshelf';
      this.engBass.frequency.value = 160;
      this.engBass.gain.value = this.activeTuning.bassShelfDb;

      this.engPresence = this.ctx.createBiquadFilter();
      this.engPresence.type = 'peaking';
      this.engPresence.frequency.value = 2400;
      this.engPresence.Q.value = 1.1;
      this.engPresence.gain.value = this.activeTuning.presenceDb;

      this.engPerspectiveLP = this.ctx.createBiquadFilter();
      this.engPerspectiveLP.type = 'lowpass';
      this.engPerspectiveLP.frequency.value = 7200;
      this.engPerspectiveLP.Q.value = 0.8;

      this.engineBus.connect(this.engBass);
      this.engBass.connect(this.engPresence);
      this.engPresence.connect(this.engPerspectiveLP);
      this.engPerspectiveLP.connect(this.masterGain);

      // Subtle fallback synth while WAV pack downloads (muted automatically once real recordings attach)
      this.fbOsc1 = this.ctx.createOscillator();
      this.fbOsc2 = this.ctx.createOscillator();
      this.fbOsc1.type = 'sawtooth';
      this.fbOsc2.type = 'triangle';
      this.fbFilter = this.ctx.createBiquadFilter();
      this.fbFilter.type = 'lowpass';
      this.fbFilter.frequency.value = 520;
      this.fbGain = this.ctx.createGain();
      this.fbGain.gain.value = 0;
      this.fbOsc1.connect(this.fbFilter);
      this.fbOsc2.connect(this.fbFilter);
      this.fbFilter.connect(this.fbGain);
      this.fbGain.connect(this.engineBus);
      this.fbOsc1.start();
      this.fbOsc2.start();

      // Shared white-noise buffer for rain, tire screech, BOV hiss & exhaust crackles
      const bufSize = this.ctx.sampleRate * 2;
      this.noiseBuf = this.ctx.createBuffer(1, bufSize, this.ctx.sampleRate);
      const data = this.noiseBuf.getChannelData(0);
      for (let i = 0; i < bufSize; i++) data[i] = Math.random() * 2 - 1;

      const rainNoise = this.ctx.createBufferSource();
      rainNoise.buffer = this.noiseBuf;
      rainNoise.loop = true;
      const rainFilter = this.ctx.createBiquadFilter();
      rainFilter.type = 'bandpass';
      rainFilter.frequency.value = 1850;
      rainFilter.Q.value = 0.5;
      this.rainGain = this.ctx.createGain();
      this.rainGain.gain.value = 0;
      rainNoise.connect(rainFilter);
      rainFilter.connect(this.rainGain);
      this.rainGain.connect(this.masterGain);
      rainNoise.start();

      const screechNoise = this.ctx.createBufferSource();
      screechNoise.buffer = this.noiseBuf;
      screechNoise.loop = true;
      this.screechFilter = this.ctx.createBiquadFilter();
      this.screechFilter.type = 'bandpass';
      this.screechFilter.frequency.value = 1380;
      this.screechFilter.Q.value = 6.2;
      this.screechGain = this.ctx.createGain();
      this.screechGain.gain.value = 0;
      screechNoise.connect(this.screechFilter);
      this.screechFilter.connect(this.screechGain);
      this.screechGain.connect(this.masterGain);
      screechNoise.start();

      // Turbocharger spool whistle (active only on turbocharged cars)
      this.turboOsc = this.ctx.createOscillator();
      this.turboOsc.type = 'sine';
      this.turboOsc.frequency.value = 1800;
      this.turboGain = this.ctx.createGain();
      this.turboGain.gain.value = 0;
      this.turboOsc.connect(this.turboGain);
      this.turboGain.connect(this.engineBus);
      this.turboOsc.start();

      // Hybrid e-motor torque-fill whine (McLaren P1 GTR)
      this.evOsc = this.ctx.createOscillator();
      this.evOsc.type = 'sine';
      this.evOsc.frequency.value = 650;
      this.evGain = this.ctx.createGain();
      this.evGain.gain.value = 0;
      this.evOsc.connect(this.evGain);
      this.evGain.connect(this.engineBus);
      this.evOsc.start();

      // Passing race rival Doppler layer
      this.rivalOsc = this.ctx.createOscillator();
      this.rivalOsc.type = 'sawtooth';
      this.rivalOsc.frequency.value = 110;
      const rivalLP = this.ctx.createBiquadFilter();
      rivalLP.type = 'lowpass';
      rivalLP.frequency.value = 650;
      this.rivalGain = this.ctx.createGain();
      this.rivalGain.gain.value = 0;
      this.rivalOsc.connect(rivalLP);
      rivalLP.connect(this.rivalGain);
      this.rivalGain.connect(this.masterGain);
      this.rivalOsc.start();

      this.started = true;
      void this.selectCar(this.activeCarId, false);
    } catch {
      // Web Audio blocked / unavailable in headless context
    }
  }

  /** Stops all currently active engine loop buffer nodes cleanly so cars NEVER overlap */
  private stopActiveLoops(): void {
    const now = this.ctx?.currentTime ?? 0;
    for (const lp of this.activeLoops) {
      try {
        if (lp.gainNode) {
          lp.gainNode.gain.cancelScheduledValues(now);
          lp.gainNode.gain.setTargetAtTime(0, now, 0.015);
        }
        lp.source?.stop(now + 0.06);
      } catch {
        // already stopped
      }
    }
    this.activeLoops = [];
    this.usingRealSamples = false;
  }

  /** Switches complete engine audio profile to match the selected car model */
  public async selectCar(carId: CarId, playStarter = false): Promise<void> {
    this.activeCarId = carId;
    this.activeTuning = CAR_AUDIO_TUNING[carId];
    const token = ++this.loadingCarToken;

    if (!this.started || !this.ctx || !this.engineBus) return;
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }

    // Immediately silence previous car loops before starting new car!
    this.stopActiveLoops();
    if (this.engBass) this.engBass.gain.value = this.activeTuning.bassShelfDb;
    if (this.engPresence) this.engPresence.gain.value = this.activeTuning.presenceDb;
    if (playStarter && !this.muted) {
      this.playEngineStart();
    }

    const packId = this.activeTuning.packId;
    let cached = this.bufferCache.get(packId);
    if (!cached) {
      try {
        const mRes = await fetch(assetUrl(`/assets/audio/packs/${packId}/manifest.json`));
        if (!mRes.ok) throw new Error(`manifest HTTP ${mRes.status}`);
        const manifest = (await mRes.json()) as PackManifest;
        const decoded: Array<{ rpm: number; layer: 'on' | 'off'; gain: number; buffer: AudioBuffer }> = [];
        await Promise.all(
          manifest.loops.map(async (entry) => {
            const wRes = await fetch(assetUrl(`/assets/audio/packs/${packId}/${entry.file}`));
            if (!wRes.ok) return;
            const arr = await wRes.arrayBuffer();
            if (!this.ctx) return;
            const buf = await this.ctx.decodeAudioData(arr.slice(0));
            decoded.push({ rpm: entry.rpm, layer: entry.layer, gain: entry.gain || 1.0, buffer: buf });
          })
        );
        decoded.sort((a, b) => a.rpm - b.rpm);
        cached = decoded;
        this.bufferCache.set(packId, cached);
      } catch {
        return; // Keep gentle fallback synth
      }
    }

    // Abort if user switched to another car while this pack was downloading
    if (token !== this.loadingCarToken || !this.ctx || !this.engineBus || !cached.length) return;

    this.stopActiveLoops();
    for (const item of cached) {
      const src = this.ctx.createBufferSource();
      src.buffer = item.buffer;
      src.loop = true;
      const g = this.ctx.createGain();
      g.gain.value = 0;
      src.connect(g);
      g.connect(this.engineBus);
      src.start(0, Math.random() * Math.min(0.25, item.buffer.duration * 0.5));
      this.activeLoops.push({
        rpm: item.rpm,
        layer: item.layer,
        gain: item.gain,
        buffer: item.buffer,
        source: src,
        gainNode: g,
      });
    }
    this.usingRealSamples = this.activeLoops.length > 0;
    if (this.fbGain && this.usingRealSamples) {
      this.fbGain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.04);
    }
  }

  public getActiveAudioLabel(): string {
    const spec = CAR_MAP[this.activeCarId];
    return this.usingRealSamples
      ? `${spec.engineConfigLabel} • Real CC BY 3.0 (${spec.soundPackId.toUpperCase()})`
      : `${spec.engineConfigLabel}`;
  }

  public playEngineStart(): void {
    if (!this.started || !this.ctx || !this.engineBus || this.muted) return;
    const now = this.ctx.currentTime;
    // Brief starter crank pulse -> aggressive ignition bark
    const crank = this.ctx.createOscillator();
    const cg = this.ctx.createGain();
    crank.type = 'sawtooth';
    crank.frequency.setValueAtTime(92, now);
    crank.frequency.linearRampToValueAtTime(145, now + 0.22);
    crank.frequency.exponentialRampToValueAtTime(68, now + 0.34);
    cg.gain.setValueAtTime(0.001, now);
    cg.gain.linearRampToValueAtTime(0.11, now + 0.04);
    cg.gain.exponentialRampToValueAtTime(0.001, now + 0.36);
    const lp = this.ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 620;
    crank.connect(lp);
    lp.connect(cg);
    cg.connect(this.engineBus);
    crank.start(now);
    crank.stop(now + 0.38);

    // Ignition exhaust bark
    this.playExhaustPop(0.32, 0.16);
  }

  public playExhaustPop(gainScale = 0.24, duration = 0.11): void {
    if (!this.started || !this.ctx || !this.noiseBuf || !this.engineBus || this.muted) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(280 + Math.random() * 520, now);
    bp.Q.value = 1.4;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(Math.max(0.001, gainScale * this.volume * 0.48), now);
    g.gain.exponentialRampToValueAtTime(0.001, now + duration);
    src.connect(bp);
    bp.connect(g);
    g.connect(this.engineBus);
    src.start(now, Math.random() * 0.8, duration + 0.02);
  }

  public playBlowOffValve(intensity = 0.7): void {
    if (!this.started || !this.ctx || !this.noiseBuf || !this.engineBus || this.muted) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(4200, now);
    bp.frequency.exponentialRampToValueAtTime(1600, now + 0.26);
    bp.Q.value = 3.2;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.11 * intensity * this.volume, now + 0.015);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.28);
    src.connect(bp);
    bp.connect(g);
    g.connect(this.engineBus);
    src.start(now, Math.random() * 0.5, 0.3);
  }

  public playThunder(): void {
    if (!this.started || !this.ctx || !this.noiseBuf || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    const lp = this.ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(240, now);
    lp.frequency.exponentialRampToValueAtTime(55, now + 2.8);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.28 * this.volume, now + 0.14);
    g.gain.exponentialRampToValueAtTime(0.001, now + 3.1);
    src.connect(lp);
    lp.connect(g);
    g.connect(this.masterGain);
    src.start(now, Math.random() * 0.4, 3.2);
  }

  public playGearShift(): void {
    this.playExhaustPop(this.activeTuning.shiftPopGain, 0.09);
    if (this.activeTuning.turboAmount > 0.3 && this.lastTurboBoost > 0.35) {
      this.playBlowOffValve(this.activeTuning.turboAmount * 0.65);
    }
  }

  public update(state: AudioUpdateState): void {
    if (!this.started || !this.ctx || !this.masterGain || !this.engineBus || !this.engPerspectiveLP) return;
    const now = this.ctx.currentTime;
    this.masterGain.gain.setTargetAtTime(this.muted ? 0 : this.volume, now, 0.05);
    if (this.muted) return;

    const tun = this.activeTuning;
    const rpmClamped = Math.max(tun.idleRpm * 0.85, Math.min(tun.redlineRpm * 1.05, state.rpm));
    const rpmNorm = (rpmClamped - tun.idleRpm) / Math.max(1000, tun.redlineRpm - tun.idleRpm);
    const thr = Math.max(0, Math.min(1, state.throttle));

    // Cabin interior muffle vs exterior roar
    const lpTarget = state.interior
      ? Math.min(1650, tun.lpBase * 0.85 + rpmNorm * 850)
      : tun.lpBase + rpmNorm * (tun.lpOpen - tun.lpBase) + thr * 1100;
    this.engPerspectiveLP.frequency.setTargetAtTime(lpTarget, now, 0.05);

    // Exhaust overrun crackles when lifting off throttle from high RPM
    if (this.prevThrottle > 0.45 && thr < 0.15 && rpmNorm > 0.38) {
      if (this.activeTuning.turboAmount > 0.4) {
        this.playBlowOffValve(this.activeTuning.turboAmount * rpmNorm);
      }
      if (performance.now() - this.lastCrackleMs > 240 && Math.random() < tun.crackleChance) {
        this.lastCrackleMs = performance.now();
        this.playExhaustPop(0.18 + rpmNorm * 0.22, 0.08 + Math.random() * 0.07);
        setTimeout(() => this.playExhaustPop(0.12 + rpmNorm * 0.16, 0.06), 75 + Math.random() * 90);
      }
    }
    this.prevThrottle = thr;
    this.lastTurboBoost = thr * Math.min(1, rpmNorm * 1.25);

    // Crossfade real CC BY 3.0 ON/OFF RPM loops using equal-power weighting
    if (this.usingRealSamples && this.activeLoops.length > 0) {
      const renderLayer = (layer: 'on' | 'off', layerWeight: number) => {
        const list = this.activeLoops.filter((l) => l.layer === layer);
        if (list.length === 0) return;

        // Find bracketing RPM loops
        let lo = list[0];
        let hi = list[list.length - 1];
        for (let i = 0; i < list.length - 1; i++) {
          if (rpmClamped >= list[i].rpm && rpmClamped <= list[i + 1].rpm) {
            lo = list[i];
            hi = list[i + 1];
            break;
          }
        }
        if (rpmClamped <= list[0].rpm) {
          lo = list[0];
          hi = list[0];
        } else if (rpmClamped >= list[list.length - 1].rpm) {
          lo = list[list.length - 1];
          hi = list[list.length - 1];
        }
        const span = Math.max(1, hi.rpm - lo.rpm);
        const t = lo === hi ? 0 : Math.max(0, Math.min(1, (rpmClamped - lo.rpm) / span));
        const wLo = Math.cos(t * Math.PI * 0.5);
        const wHi = Math.sin(t * Math.PI * 0.5);

        for (const item of list) {
          if (!item.source || !item.gainNode) continue;
          let w = 0;
          if (item === lo && item === hi) w = 1;
          else if (item === lo) w = wLo;
          else if (item === hi) w = wHi;

          const rate = Math.max(0.52, Math.min(2.05, (rpmClamped / item.rpm) * tun.pitchScale));
          item.source.playbackRate.setTargetAtTime(rate, now, 0.03);
          const vol = w * layerWeight * tun.masterGain * item.gain * (0.58 + rpmNorm * 0.42);
          item.gainNode.gain.setTargetAtTime(vol, now, 0.045);
        }
      };

      const hasOff = this.activeLoops.some((l) => l.layer === 'off');
      const onWeight = hasOff ? 0.25 + thr * 0.75 : 0.42 + thr * 0.58;
      const offWeight = hasOff ? (1 - thr) * 0.65 : 0;
      renderLayer('on', onWeight);
      if (hasOff) renderLayer('off', offWeight);
    } else if (this.fbOsc1 && this.fbOsc2 && this.fbGain && this.fbFilter) {
      // Smooth fallback only while real pack downloads
      const f = 45 + rpmNorm * 190;
      this.fbOsc1.frequency.setTargetAtTime(f * tun.pitchScale, now, 0.04);
      this.fbOsc2.frequency.setTargetAtTime(f * 2.0 * tun.pitchScale, now, 0.04);
      this.fbFilter.frequency.setTargetAtTime(260 + rpmNorm * 1100, now, 0.05);
      this.fbGain.gain.setTargetAtTime(0.035 + thr * 0.045, now, 0.06);
    }

    // Turbo spool whistle
    if (this.turboOsc && this.turboGain) {
      const tb = tun.turboAmount * Math.max(0, thr * rpmNorm - 0.18);
      this.turboOsc.frequency.setTargetAtTime(1600 + rpmNorm * 2800, now, 0.05);
      this.turboGain.gain.setTargetAtTime(tb * 0.022, now, 0.06);
    }

    // Hybrid e-motor torque fill whine (McLaren P1 GTR)
    if (this.evOsc && this.evGain) {
      const ev = tun.electricWhine * Math.min(1, state.speedKmh / 180) * (0.3 + thr * 0.7);
      this.evOsc.frequency.setTargetAtTime(420 + state.speedKmh * 12, now, 0.05);
      this.evGain.gain.setTargetAtTime(ev * 0.018, now, 0.06);
    }

    // Passing race rival Doppler audio
    if (this.rivalOsc && this.rivalGain) {
      const prox = Math.max(0, Math.min(1, state.rivalDoppler || 0));
      const doppler = 1 + Math.max(-0.22, Math.min(0.22, (state.rivalApproachSpeed || 0) * 0.008));
      this.rivalOsc.frequency.setTargetAtTime(125 * doppler, now, 0.04);
      this.rivalGain.gain.setTargetAtTime(prox * prox * 0.045, now, 0.06);
    }

    // Rain ambience bed scaled by rain quality
    if (this.rainGain) {
      this.rainGain.gain.setTargetAtTime(state.rainIntensity * 0.085, now, 0.25);
    }

    // Tire screech scaled by drift slip angle & hard ABS braking
    if (this.screechGain && this.screechFilter) {
      const screech = Math.max(state.driftSlip, state.braking && state.speedKmh > 65 ? 0.35 : 0);
      this.screechFilter.frequency.setTargetAtTime(1180 + screech * 540, now, 0.04);
      this.screechGain.gain.setTargetAtTime(screech * 0.075, now, 0.05);
    }
  }

  public playTone(freq: number, durationSec = 0.14, type: OscillatorType = 'sine', gainVal = 0.08): void {
    if (!this.started || !this.ctx || !this.masterGain || this.muted) return;
    try {
      const now = this.ctx.currentTime;
      const o = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      o.type = type;
      o.frequency.setValueAtTime(freq, now);
      g.gain.setValueAtTime(Math.max(0.001, gainVal), now);
      g.gain.exponentialRampToValueAtTime(0.001, now + durationSec);
      o.connect(g);
      g.connect(this.masterGain);
      o.start(now);
      o.stop(now + durationSec + 0.02);
    } catch {
      // ignore
    }
  }

  public setVolume(v: number): void {
    this.volume = Math.max(0, Math.min(1, v));
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(this.muted ? 0 : this.volume, this.ctx.currentTime, 0.04);
    }
  }

  public setMuted(m: boolean): void {
    this.muted = m;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(this.muted ? 0 : this.volume, this.ctx.currentTime, 0.04);
    }
  }

  public dispose(): void {
    this.stopActiveLoops();
    try {
      this.ctx?.close();
    } catch {
      // ignore
    }
  }
}
