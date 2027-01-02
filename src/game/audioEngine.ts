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
  panner: StereoPannerNode | null;
}

export interface CarAudioTuning {
  packId: '765lt' | 'gt3rs' | 'sto' | 'svj' | 'temerario' | 'turbos';
  pitchScale: number;
  masterGain: number;
  idleRpm: number;
  redlineRpm: number;
  cylinders: number; // Used ONLY for subtle sub-bass crank-order chest rumble underneath real recordings
  lpBase: number;
  lpOpen: number;
  exhaustDrive: number; // Soft-clip waveshaper warmth (0..1)
  subRumbleGain: number; // Visceral low-end punch beneath real WAV pack
  turboAmount: number;
  electricWhine: number;
  crackleChance: number;
  shiftPopGain: number;
  bassShelfDb: number;
  presenceDb: number;
  presenceFreq: number;
  airShelfDb: number;
  stereoSpread: number;
}

const CAR_AUDIO_TUNING: Record<string, CarAudioTuning> = {
  ferrari458: {
    packId: 'temerario',
    pitchScale: 1.03,
    masterGain: 0.86,
    idleRpm: 1050,
    redlineRpm: 9000,
    cylinders: 8,
    lpBase: 2050,
    lpOpen: 12200,
    exhaustDrive: 0.38,
    subRumbleGain: 0.048,
    turboAmount: 0,
    electricWhine: 0,
    crackleChance: 0.62,
    shiftPopGain: 0.32,
    bassShelfDb: 3.5,
    presenceDb: 6.2,
    presenceFreq: 3100,
    airShelfDb: 3.5,
    stereoSpread: 0.22,
  },
  silviaS15: {
    packId: 'sto',
    pitchScale: 0.94,
    masterGain: 0.78,
    idleRpm: 900,
    redlineRpm: 7600,
    cylinders: 4,
    lpBase: 1650,
    lpOpen: 9200,
    exhaustDrive: 0.34,
    subRumbleGain: 0.042,
    turboAmount: 0.92,
    electricWhine: 0,
    crackleChance: 0.78,
    shiftPopGain: 0.34,
    bassShelfDb: 4.5,
    presenceDb: 4.0,
    presenceFreq: 2200,
    airShelfDb: 2.0,
    stereoSpread: 0.16,
  },
  r34Gtr: {
    packId: 'turbos',
    pitchScale: 1.08,
    masterGain: 0.82,
    idleRpm: 950,
    redlineRpm: 8000,
    cylinders: 6,
    lpBase: 1750,
    lpOpen: 9800,
    exhaustDrive: 0.4,
    subRumbleGain: 0.052,
    turboAmount: 0.96,
    electricWhine: 0,
    crackleChance: 0.72,
    shiftPopGain: 0.34,
    bassShelfDb: 4.5,
    presenceDb: 4.5,
    presenceFreq: 2450,
    airShelfDb: 2.5,
    stereoSpread: 0.18,
  },
  porsche930: {
    packId: 'turbos',
    pitchScale: 0.95,
    masterGain: 0.82,
    idleRpm: 880,
    redlineRpm: 6800,
    cylinders: 6,
    lpBase: 1550,
    lpOpen: 8800,
    exhaustDrive: 0.36,
    subRumbleGain: 0.058,
    turboAmount: 0.86,
    electricWhine: 0,
    crackleChance: 0.64,
    shiftPopGain: 0.3,
    bassShelfDb: 5.5,
    presenceDb: 3.5,
    presenceFreq: 2100,
    airShelfDb: 1.8,
    stereoSpread: 0.18,
  },
  carrera4s: {
    packId: 'gt3rs',
    pitchScale: 1.0,
    masterGain: 0.85,
    idleRpm: 980,
    redlineRpm: 9000,
    cylinders: 6,
    lpBase: 1950,
    lpOpen: 11800,
    exhaustDrive: 0.36,
    subRumbleGain: 0.044,
    turboAmount: 0,
    electricWhine: 0,
    crackleChance: 0.56,
    shiftPopGain: 0.28,
    bassShelfDb: 3.5,
    presenceDb: 5.5,
    presenceFreq: 2950,
    airShelfDb: 3.0,
    stereoSpread: 0.22,
  },
  // FLAGSHIP LAMBORGHINI 6.5L NA V12: ferocious open titanium exhaust shriek + sub-bass chest thump!
  centenario: {
    packId: 'svj',
    pitchScale: 1.02,
    masterGain: 0.96,
    idleRpm: 950,
    redlineRpm: 8500,
    cylinders: 12,
    lpBase: 2350,
    lpOpen: 13500,
    exhaustDrive: 0.56,
    subRumbleGain: 0.068,
    turboAmount: 0,
    electricWhine: 0,
    crackleChance: 0.9,
    shiftPopGain: 0.46,
    bassShelfDb: 5.0,
    presenceDb: 7.2,
    presenceFreq: 3350,
    airShelfDb: 4.5,
    stereoSpread: 0.3,
  },
  // PROGEN P1 GTR (McLaren-inspired TT-V8 + Hybrid E-Motor)
  mclarenP1: {
    packId: '765lt',
    pitchScale: 1.02,
    masterGain: 0.9,
    idleRpm: 950,
    redlineRpm: 8500,
    cylinders: 8,
    lpBase: 2100,
    lpOpen: 11600,
    exhaustDrive: 0.48,
    subRumbleGain: 0.06,
    turboAmount: 0.88,
    electricWhine: 0.65,
    crackleChance: 0.84,
    shiftPopGain: 0.4,
    bassShelfDb: 5.2,
    presenceDb: 5.4,
    presenceFreq: 2700,
    airShelfDb: 3.2,
    stereoSpread: 0.26,
  },
};

function makeSaturationCurve(amount: number): Float32Array<ArrayBuffer> {
  const k = 1 + amount * 14;
  const n = 1024;
  const curve = new Float32Array(new ArrayBuffer(n * 4));
  for (let i = 0; i < n; i++) {
    const x = (i * 2) / n - 1;
    // Slight asymmetric even-harmonic tube/exhaust warmth
    const asym = x >= 0 ? x : x * 0.92;
    curve[i] = ((1 + k) * asym) / (1 + k * Math.abs(asym));
  }
  return curve;
}

export interface AudioUpdateState {
  rpm: number;
  throttle: number;
  speedKmh: number;
  rainIntensity: number; // 0..1
  driftSlip: number; // 0..1
  braking: boolean;
  interior: boolean;
  garageRevActive?: boolean;
  rivalDoppler?: number;
  rivalApproachSpeed?: number;
}

export class AudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private engineBus: GainNode | null = null;
  private exhaustShaper: WaveShaperNode | null = null;
  private engBass: BiquadFilterNode | null = null;
  private engPresence: BiquadFilterNode | null = null;
  private engAir: BiquadFilterNode | null = null;
  private engPerspectiveLP: BiquadFilterNode | null = null;
  private noiseBuf: AudioBuffer | null = null;

  // Crank-order visceral sub-bass chest rumble (layered under real WAV packs)
  private subOsc1: OscillatorNode | null = null;
  private subOsc2: OscillatorNode | null = null;
  private subLP: BiquadFilterNode | null = null;
  private subGain: GainNode | null = null;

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
  private activeCarId: CarId = 'centenario';
  private activeTuning: CarAudioTuning = CAR_AUDIO_TUNING.centenario;
  private loadingCarToken = 0;

  // Fallback harmonic synth (ONLY active during brief pack fetch before real WAV loops attach)
  private fbOsc1: OscillatorNode | null = null;
  private fbOsc2: OscillatorNode | null = null;
  private fbGain: GainNode | null = null;
  private fbFilter: BiquadFilterNode | null = null;
  private usingRealSamples = false;

  // Dynamic state
  private muted = false;
  private volume = 0.85;
  private started = false;
  private prevThrottle = 0;
  private lastCrackleMs = 0;
  private lastTurboBoost = 0;
  private lastImpactMs = 0;

  /** Scalable registration hook: add future Bugatti/Pagani/custom car profiles without changing AudioEngine */
  public registerAudioProfile(id: string, profile: CarAudioTuning): void {
    CAR_AUDIO_TUNING[id] = profile;
  }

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

      // Studio bus compressor / soft peak limiter
      const comp = this.ctx.createDynamicsCompressor();
      comp.threshold.value = -8;
      comp.knee.value = 14;
      comp.ratio.value = 4.2;
      comp.attack.value = 0.003;
      comp.release.value = 0.12;
      this.masterGain.connect(comp);
      comp.connect(this.ctx.destination);

      // Engine bus -> Titanium Exhaust Saturation -> Low-Shelf -> Presence Peak -> Air Shelf -> Perspective LP
      this.engineBus = this.ctx.createGain();
      this.engineBus.gain.value = 1.05;

      this.exhaustShaper = this.ctx.createWaveShaper();
      this.exhaustShaper.curve = makeSaturationCurve(this.activeTuning.exhaustDrive);
      this.exhaustShaper.oversample = '2x';

      this.engBass = this.ctx.createBiquadFilter();
      this.engBass.type = 'lowshelf';
      this.engBass.frequency.value = 140;
      this.engBass.gain.value = this.activeTuning.bassShelfDb;

      this.engPresence = this.ctx.createBiquadFilter();
      this.engPresence.type = 'peaking';
      this.engPresence.frequency.value = this.activeTuning.presenceFreq;
      this.engPresence.Q.value = 1.05;
      this.engPresence.gain.value = this.activeTuning.presenceDb;

      this.engAir = this.ctx.createBiquadFilter();
      this.engAir.type = 'highshelf';
      this.engAir.frequency.value = 5200;
      this.engAir.gain.value = this.activeTuning.airShelfDb;

      this.engPerspectiveLP = this.ctx.createBiquadFilter();
      this.engPerspectiveLP.type = 'lowpass';
      this.engPerspectiveLP.frequency.value = 11500;
      this.engPerspectiveLP.Q.value = 0.65;

      this.engineBus.connect(this.exhaustShaper);
      this.exhaustShaper.connect(this.engBass);
      this.engBass.connect(this.engPresence);
      this.engPresence.connect(this.engAir);
      this.engAir.connect(this.engPerspectiveLP);
      this.engPerspectiveLP.connect(this.masterGain);

      // Sub-bass crank-order chest rumble (gives exotic V12/TT-V8 body & authority!)
      this.subOsc1 = this.ctx.createOscillator();
      this.subOsc2 = this.ctx.createOscillator();
      this.subOsc1.type = 'sawtooth';
      this.subOsc2.type = 'triangle';
      this.subLP = this.ctx.createBiquadFilter();
      this.subLP.type = 'lowpass';
      this.subLP.frequency.value = 210;
      this.subLP.Q.value = 1.4;
      this.subGain = this.ctx.createGain();
      this.subGain.gain.value = 0;
      this.subOsc1.connect(this.subLP);
      this.subOsc2.connect(this.subLP);
      this.subLP.connect(this.subGain);
      this.subGain.connect(this.engBass);
      this.subOsc1.start();
      this.subOsc2.start();

      // Subtle fallback synth ONLY while pack downloads
      this.fbOsc1 = this.ctx.createOscillator();
      this.fbOsc2 = this.ctx.createOscillator();
      this.fbOsc1.type = 'sawtooth';
      this.fbOsc2.type = 'sawtooth';
      this.fbFilter = this.ctx.createBiquadFilter();
      this.fbFilter.type = 'lowpass';
      this.fbFilter.frequency.value = 780;
      this.fbGain = this.ctx.createGain();
      this.fbGain.gain.value = 0;
      this.fbOsc1.connect(this.fbFilter);
      this.fbOsc2.connect(this.fbFilter);
      this.fbFilter.connect(this.fbGain);
      this.fbGain.connect(this.engineBus);
      this.fbOsc1.start();
      this.fbOsc2.start();

      // Shared white-noise buffer for rain, tire screech, BOV hiss, exhaust crackles, crashes & glass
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

      // Turbo spool whistle (active only on turbocharged cars)
      this.turboOsc = this.ctx.createOscillator();
      this.turboOsc.type = 'sine';
      this.turboOsc.frequency.value = 1800;
      this.turboGain = this.ctx.createGain();
      this.turboGain.gain.value = 0;
      this.turboOsc.connect(this.turboGain);
      this.turboGain.connect(this.engineBus);
      this.turboOsc.start();

      // Hybrid e-motor torque-fill whine (Progen P1 GTR)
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
      this.rivalOsc.frequency.value = 135;
      const rivalLP = this.ctx.createBiquadFilter();
      rivalLP.type = 'lowpass';
      rivalLP.frequency.value = 950;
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

  /** Stops all active engine loop buffer nodes cleanly so cars NEVER overlap */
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
    const hadPrevious = this.started && this.activeLoops.length > 0 && this.activeCarId !== carId;
    this.activeCarId = carId;
    this.activeTuning = CAR_AUDIO_TUNING[carId] || CAR_AUDIO_TUNING.centenario;
    const token = ++this.loadingCarToken;

    if (!this.started || !this.ctx || !this.engineBus) return;
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }

    if (hadPrevious && !this.muted) {
      this.playEngineShutdown();
    }
    this.stopActiveLoops();

    // Re-tune entire studio EQ & waveshaper chain for the selected vehicle
    if (this.exhaustShaper) this.exhaustShaper.curve = makeSaturationCurve(this.activeTuning.exhaustDrive);
    if (this.engBass) this.engBass.gain.value = this.activeTuning.bassShelfDb;
    if (this.engPresence) {
      this.engPresence.frequency.value = this.activeTuning.presenceFreq;
      this.engPresence.gain.value = this.activeTuning.presenceDb;
    }
    if (this.engAir) this.engAir.gain.value = this.activeTuning.airShelfDb;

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
        const rawDecoded: Array<{ rpm: number; layer: 'on' | 'off'; gain: number; buffer: AudioBuffer }> = [];
        await Promise.all(
          manifest.loops.map(async (entry) => {
            const wRes = await fetch(assetUrl(`/assets/audio/packs/${packId}/${entry.file}`));
            if (!wRes.ok) return;
            const arr = await wRes.arrayBuffer();
            if (!this.ctx) return;
            const buf = await this.ctx.decodeAudioData(arr.slice(0));
            rawDecoded.push({ rpm: entry.rpm, layer: entry.layer, gain: entry.gain || 1.0, buffer: buf });
          })
        );
        // Critical anti-buzz filter: drop ultra-short <0.30s loops that create robotic drone artifacts!
        const filterLayer = (layer: 'on' | 'off') => {
          const all = rawDecoded.filter((d) => d.layer === layer);
          const clean = all.filter((d) => d.buffer.duration >= 0.30);
          return clean.length > 0 ? clean : all;
        };
        const merged = [...filterLayer('on'), ...filterLayer('off')].sort((a, b) => a.rpm - b.rpm);
        cached = merged;
        this.bufferCache.set(packId, cached);
      } catch {
        return; // Keep gentle fallback synth
      }
    }

    if (token !== this.loadingCarToken || !this.ctx || !this.engineBus || !cached.length) return;

    this.stopActiveLoops();
    const spread = this.activeTuning.stereoSpread;
    cached.forEach((item, idx) => {
      if (!this.ctx || !this.engineBus) return;
      const src = this.ctx.createBufferSource();
      src.buffer = item.buffer;
      src.loop = true;
      const g = this.ctx.createGain();
      g.gain.value = 0;

      let panner: StereoPannerNode | null = null;
      if (typeof this.ctx.createStereoPanner === 'function') {
        panner = this.ctx.createStereoPanner();
        panner.pan.value = (idx % 2 === 0 ? -1 : 1) * spread * 0.55;
        src.connect(g);
        g.connect(panner);
        panner.connect(this.engineBus);
      } else {
        src.connect(g);
        g.connect(this.engineBus);
      }

      src.start(0, Math.random() * Math.min(0.28, item.buffer.duration * 0.45));
      this.activeLoops.push({
        rpm: item.rpm,
        layer: item.layer,
        gain: item.gain,
        buffer: item.buffer,
        source: src,
        gainNode: g,
        panner,
      });
    });

    this.usingRealSamples = this.activeLoops.length > 0;
    if (this.fbGain && this.usingRealSamples) {
      this.fbGain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.04);
    }
  }

  public getActiveAudioLabel(): string {
    const spec = CAR_MAP[this.activeCarId];
    return this.usingRealSamples
      ? `${spec.engineConfigLabel} • Studio DSP + Real CC BY 3.0 (${spec.soundPackId.toUpperCase()})`
      : `${spec.engineConfigLabel}`;
  }

  /** Fierce supercar ignition bark & starter crank */
  public playEngineStart(): void {
    if (!this.started || !this.ctx || !this.engineBus || this.muted) return;
    const now = this.ctx.currentTime;
    const crank = this.ctx.createOscillator();
    const cg = this.ctx.createGain();
    crank.type = 'sawtooth';
    crank.frequency.setValueAtTime(108, now);
    crank.frequency.linearRampToValueAtTime(215, now + 0.16);
    crank.frequency.exponentialRampToValueAtTime(84, now + 0.42);
    cg.gain.setValueAtTime(0.001, now);
    cg.gain.linearRampToValueAtTime(0.16, now + 0.05);
    cg.gain.exponentialRampToValueAtTime(0.001, now + 0.44);
    const lp = this.ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(1400, now);
    lp.frequency.exponentialRampToValueAtTime(480, now + 0.42);
    crank.connect(lp);
    lp.connect(cg);
    cg.connect(this.engineBus);
    crank.start(now);
    crank.stop(now + 0.46);
    this.playExhaustPop(0.45, 0.22);
    setTimeout(() => this.playExhaustPop(0.28, 0.14), 110);
  }

  /** Brief engine spool-down on car switch / shutdown */
  public playEngineShutdown(): void {
    if (!this.started || !this.ctx || !this.masterGain || this.muted) return;
    try {
      const now = this.ctx.currentTime;
      const o = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      o.type = 'triangle';
      o.frequency.setValueAtTime(95, now);
      o.frequency.exponentialRampToValueAtTime(28, now + 0.26);
      g.gain.setValueAtTime(0.06, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.28);
      o.connect(g);
      g.connect(this.masterGain);
      o.start(now);
      o.stop(now + 0.3);
    } catch {
      // ignore
    }
  }

  public playExhaustPop(gainScale = 0.32, duration = 0.12): void {
    if (!this.started || !this.ctx || !this.noiseBuf || !this.engineBus || this.muted) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(320 + Math.random() * 680, now);
    bp.Q.value = 1.25;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(Math.max(0.001, gainScale * this.volume * 0.56), now);
    g.gain.exponentialRampToValueAtTime(0.001, now + duration);
    src.connect(bp);
    bp.connect(g);
    g.connect(this.engineBus);
    src.start(now, Math.random() * 0.8, duration + 0.02);
  }

  public playBlowOffValve(intensity = 0.75): void {
    if (!this.started || !this.ctx || !this.noiseBuf || !this.engineBus || this.muted) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(4600, now);
    bp.frequency.exponentialRampToValueAtTime(1650, now + 0.28);
    bp.Q.value = 3.0;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.12 * intensity * this.volume, now + 0.015);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.3);
    src.connect(bp);
    bp.connect(g);
    g.connect(this.engineBus);
    src.start(now, Math.random() * 0.5, 0.32);
  }

  /** Metallic crash crunch + glass shatter audio scaled by real impact severity (0..1) */
  public playCollisionImpact(severity: number, glassShattered = false): void {
    if (!this.started || !this.ctx || !this.noiseBuf || !this.masterGain || this.muted) return;
    const nowMs = performance.now();
    if (nowMs - this.lastImpactMs < 110) return;
    this.lastImpactMs = nowMs;

    const s = Math.max(0.12, Math.min(1.0, severity));
    const now = this.ctx.currentTime;

    // Deep body thud
    const thud = this.ctx.createOscillator();
    const tg = this.ctx.createGain();
    thud.type = 'sine';
    thud.frequency.setValueAtTime(115 + s * 45, now);
    thud.frequency.exponentialRampToValueAtTime(32, now + 0.22);
    tg.gain.setValueAtTime(0.32 * s * this.volume, now);
    tg.gain.exponentialRampToValueAtTime(0.001, now + 0.26);
    thud.connect(tg);
    tg.connect(this.masterGain);
    thud.start(now);
    thud.stop(now + 0.28);

    // Metallic crunch burst
    const crunch = this.ctx.createBufferSource();
    crunch.buffer = this.noiseBuf;
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(750 + s * 900, now);
    bp.Q.value = 0.85;
    const cg = this.ctx.createGain();
    cg.gain.setValueAtTime(0.28 * s * this.volume, now);
    cg.gain.exponentialRampToValueAtTime(0.001, now + 0.22 + s * 0.16);
    crunch.connect(bp);
    bp.connect(cg);
    cg.connect(this.masterGain);
    crunch.start(now, Math.random() * 0.6, 0.42);

    // Crisp windshield / headlight glass shatter
    if (glassShattered) {
      const gl = this.ctx.createBufferSource();
      gl.buffer = this.noiseBuf;
      const hp = this.ctx.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.setValueAtTime(3600, now);
      const gg = this.ctx.createGain();
      gg.gain.setValueAtTime(0.16 * this.volume, now);
      gg.gain.exponentialRampToValueAtTime(0.001, now + 0.34);
      gl.connect(hp);
      hp.connect(gg);
      gg.connect(this.masterGain);
      gl.start(now, Math.random() * 0.6, 0.36);
    }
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

  public playGearShift(downshift = false): void {
    if (downshift) {
      // Aggressive throttle-blip & double exhaust crack on downshifts!
      this.playExhaustPop(this.activeTuning.shiftPopGain * 1.15, 0.12);
      setTimeout(() => this.playExhaustPop(this.activeTuning.shiftPopGain * 0.72, 0.08), 65);
    } else {
      this.playExhaustPop(this.activeTuning.shiftPopGain, 0.1);
    }
    if (this.activeTuning.turboAmount > 0.3 && this.lastTurboBoost > 0.35) {
      this.playBlowOffValve(this.activeTuning.turboAmount * 0.7);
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

    // Wide open exotic titanium scream outdoors vs warm muffled cockpit interior
    const lpTarget = state.interior
      ? Math.min(2200, 820 + rpmNorm * 1350)
      : tun.lpBase + rpmNorm * (tun.lpOpen - tun.lpBase) + thr * 1400;
    this.engPerspectiveLP.frequency.setTargetAtTime(lpTarget, now, 0.04);

    // Exhaust overrun crackles on lift-off from medium/high RPM
    if (this.prevThrottle > 0.4 && thr < 0.16 && rpmNorm > 0.32) {
      if (tun.turboAmount > 0.4) {
        this.playBlowOffValve(tun.turboAmount * rpmNorm);
      }
      if (performance.now() - this.lastCrackleMs > 210 && Math.random() < tun.crackleChance) {
        this.lastCrackleMs = performance.now();
        this.playExhaustPop(0.24 + rpmNorm * 0.28, 0.09 + Math.random() * 0.07);
        setTimeout(() => this.playExhaustPop(0.16 + rpmNorm * 0.2, 0.07), 70 + Math.random() * 85);
        if (tun.cylinders >= 10 && Math.random() < 0.65) {
          setTimeout(() => this.playExhaustPop(0.14 + rpmNorm * 0.16, 0.06), 165 + Math.random() * 90);
        }
      }
    }
    this.prevThrottle = thr;
    this.lastTurboBoost = thr * Math.min(1, rpmNorm * 1.25);

    // Crank-order visceral sub-bass chest rumble (tracks exact firing frequency!)
    if (this.subOsc1 && this.subOsc2 && this.subGain && this.subLP) {
      const firingHz = Math.max(26, Math.min(340, (rpmClamped / 60) * (tun.cylinders / 2) * 0.25));
      this.subOsc1.frequency.setTargetAtTime(firingHz, now, 0.03);
      this.subOsc2.frequency.setTargetAtTime(firingHz * 1.5, now, 0.03);
      this.subLP.frequency.setTargetAtTime(145 + rpmNorm * 110, now, 0.05);
      const subVol = this.usingRealSamples ? tun.subRumbleGain * (0.55 + thr * 0.72 + rpmNorm * 0.28) : 0;
      this.subGain.gain.setTargetAtTime(subVol, now, 0.045);
    }

    // Crossfade clean real CC BY 3.0 ON/OFF RPM loops (short buzzing loops already removed!)
    if (this.usingRealSamples && this.activeLoops.length > 0) {
      const renderLayer = (layer: 'on' | 'off', layerWeight: number) => {
        const list = this.activeLoops.filter((l) => l.layer === layer);
        if (list.length === 0) return;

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

          const rate = Math.max(0.55, Math.min(2.15, (rpmClamped / item.rpm) * tun.pitchScale));
          item.source.playbackRate.setTargetAtTime(rate, now, 0.025);
          const vol = w * layerWeight * tun.masterGain * item.gain * (0.64 + rpmNorm * 0.42);
          item.gainNode.gain.setTargetAtTime(vol, now, 0.04);
        }
      };

      const hasOff = this.activeLoops.some((l) => l.layer === 'off');
      const onWeight = hasOff ? 0.34 + thr * 0.66 : 0.48 + thr * 0.52;
      const offWeight = hasOff ? (1 - thr) * 0.55 : 0;
      renderLayer('on', onWeight);
      if (hasOff) renderLayer('off', offWeight);
    } else if (this.fbOsc1 && this.fbOsc2 && this.fbGain && this.fbFilter) {
      const f = 55 + rpmNorm * 240;
      this.fbOsc1.frequency.setTargetAtTime(f * tun.pitchScale, now, 0.04);
      this.fbOsc2.frequency.setTargetAtTime(f * 1.995 * tun.pitchScale, now, 0.04);
      this.fbFilter.frequency.setTargetAtTime(420 + rpmNorm * 1800, now, 0.05);
      this.fbGain.gain.setTargetAtTime(0.05 + thr * 0.06, now, 0.06);
    }

    // Turbo spool whistle
    if (this.turboOsc && this.turboGain) {
      const tb = tun.turboAmount * Math.max(0, thr * rpmNorm - 0.16);
      this.turboOsc.frequency.setTargetAtTime(1650 + rpmNorm * 3100, now, 0.05);
      this.turboGain.gain.setTargetAtTime(tb * 0.028, now, 0.06);
    }

    // Hybrid e-motor torque fill whine (Progen P1 GTR)
    if (this.evOsc && this.evGain) {
      const ev = tun.electricWhine * Math.min(1, state.speedKmh / 180) * (0.3 + thr * 0.7);
      this.evOsc.frequency.setTargetAtTime(440 + state.speedKmh * 12, now, 0.05);
      this.evGain.gain.setTargetAtTime(ev * 0.022, now, 0.06);
    }

    // Passing race rival Doppler audio
    if (this.rivalOsc && this.rivalGain) {
      const prox = Math.max(0, Math.min(1, state.rivalDoppler || 0));
      const doppler = 1 + Math.max(-0.24, Math.min(0.24, (state.rivalApproachSpeed || 0) * 0.009));
      this.rivalOsc.frequency.setTargetAtTime(145 * doppler, now, 0.04);
      this.rivalGain.gain.setTargetAtTime(prox * prox * 0.06, now, 0.06);
    }

    // Rain ambience bed
    if (this.rainGain) {
      this.rainGain.gain.setTargetAtTime(state.rainIntensity * 0.085, now, 0.25);
    }

    // Tire screech scaled by drift slip angle & hard ABS braking
    if (this.screechGain && this.screechFilter) {
      const screech = Math.max(state.driftSlip, state.braking && state.speedKmh > 65 ? 0.35 : 0);
      this.screechFilter.frequency.setTargetAtTime(1180 + screech * 540, now, 0.04);
      this.screechGain.gain.setTargetAtTime(screech * 0.08, now, 0.05);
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
