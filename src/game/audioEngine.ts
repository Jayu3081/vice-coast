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
  normGain: number;
  buffer: AudioBuffer;
  source: AudioBufferSourceNode | null;
  gainNode: GainNode | null;
  panner: StereoPannerNode | null;
}

export type SoundPackId = '765lt' | 'gt3rs' | 'sto' | 'svj' | 'temerario' | 'turbos' | 'chiron' | 'huayra' | 'user_lambo';

export interface CarAudioTuning {
  packId: SoundPackId;
  packBasePath?: string; // Optional override outside /assets/audio/packs/ (e.g. user-supplied recordings)
  revClip?: string; // Recording played on start & garage rev preview
  pitchScale: number;
  masterGain: number;
  idleRpm: number;
  redlineRpm: number;
  cylinders: number;
  lpBase: number;
  lpOpen: number;
  exhaustDrive: number; // Subtle warm saturation ONLY (never harsh clipping!)
  subSineGain: number; // Clean sine-only sub-bass chest weight (zero sawtooth buzz!)
  turboAmount: number;
  electricWhine: number;
  crackleChance: number;
  shiftPopGain: number;
  bassShelfDb: number;
  presenceDb: number;
  presenceFreq: number;
  airShelfDb: number;
  stereoSpread: number;
  description: string;
}

const CAR_AUDIO_TUNING: Record<string, CarAudioTuning> = {
  // FLAGSHIP LAMBORGHINI CENTENARIO — wired to USER-SUPPLIED lambo.zip (mizanstock Lamborghini Urus 7.16s MP3)
  // Zero synthesized engine oscillators, zero artificial crackles/sub-sine so original recording character is preserved.
  centenario: {
    packId: 'user_lambo',
    packBasePath: '/assets/audio/user_lambo',
    revClip: '/assets/audio/user_lambo/urus_full.mp3',
    pitchScale: 1.0,
    masterGain: 0.95,
    idleRpm: 950,
    redlineRpm: 8500,
    cylinders: 8,
    lpBase: 6500,
    lpOpen: 16500,
    exhaustDrive: 0.04,
    subSineGain: 0,
    turboAmount: 0,
    electricWhine: 0,
    crackleChance: 0,
    shiftPopGain: 0,
    bassShelfDb: 1.5,
    presenceDb: 1.0,
    presenceFreq: 2800,
    airShelfDb: 0.5,
    stereoSpread: 0.08,
    description: 'Supplied lambo.zip (Urus 7.16s MP3 — single pass-by clip; not a full RPM bank)',
  },
  // PROGEN P1 GTR (McLaren-inspired 3.8L Twin-Turbo V8 + E-Motor)
  mclarenP1: {
    packId: '765lt',
    pitchScale: 1.0,
    masterGain: 0.92,
    idleRpm: 950,
    redlineRpm: 8500,
    cylinders: 8,
    lpBase: 2250,
    lpOpen: 12400,
    exhaustDrive: 0.2,
    subSineGain: 0.022,
    turboAmount: 0.85,
    electricWhine: 0.42,
    crackleChance: 0.86,
    shiftPopGain: 0.38,
    bassShelfDb: 4.5,
    presenceDb: 4.8,
    presenceFreq: 2650,
    airShelfDb: 2.8,
    stereoSpread: 0.22,
    description: '3.8L TT-V8 Hybrid • Real CC BY 3.0 McLaren 765LT/600LT/720S',
  },
  // PRE-WIRED BUGATTI CHIRON 8.0L QUAD-TURBO W16 PROFILE (ready for licensed GLB drop-in + garage preview!)
  bugattiChiron: {
    packId: 'chiron',
    revClip: '/assets/audio/real_clips/chiron_rev.wav',
    pitchScale: 1.0,
    masterGain: 0.96,
    idleRpm: 900,
    redlineRpm: 7100,
    cylinders: 16,
    lpBase: 1900,
    lpOpen: 11200,
    exhaustDrive: 0.24,
    subSineGain: 0.032,
    turboAmount: 0.96,
    electricWhine: 0,
    crackleChance: 0.72,
    shiftPopGain: 0.46,
    bassShelfDb: 6.0,
    presenceDb: 4.2,
    presenceFreq: 2250,
    airShelfDb: 2.5,
    stereoSpread: 0.28,
    description: '8.0L Quad-Turbo W16 • Real CC BY 3.0 Bugatti Chiron',
  },
  // PRE-WIRED PAGANI HUAYRA 6.0L TWIN-TURBO V12 PROFILE (ready for licensed GLB drop-in + garage preview!)
  paganiHuayra: {
    packId: 'huayra',
    revClip: '/assets/audio/real_clips/huayra_rev.wav',
    pitchScale: 1.0,
    masterGain: 0.94,
    idleRpm: 950,
    redlineRpm: 7600,
    cylinders: 12,
    lpBase: 2350,
    lpOpen: 13200,
    exhaustDrive: 0.2,
    subSineGain: 0.024,
    turboAmount: 0.9,
    electricWhine: 0,
    crackleChance: 0.82,
    shiftPopGain: 0.42,
    bassShelfDb: 4.2,
    presenceDb: 5.8,
    presenceFreq: 3050,
    airShelfDb: 3.4,
    stereoSpread: 0.28,
    description: '6.0L Twin-Turbo V12 • Real CC BY 3.0 Pagani Huayra',
  },
  // Preserved Legacy Fleet — each with its own real CC BY 3.0 supercar recording!
  ferrari458: {
    packId: 'temerario',
    pitchScale: 1.02,
    masterGain: 0.92,
    idleRpm: 1050,
    redlineRpm: 9000,
    cylinders: 8,
    lpBase: 2350,
    lpOpen: 13400,
    exhaustDrive: 0.18,
    subSineGain: 0.018,
    turboAmount: 0,
    electricWhine: 0,
    crackleChance: 0.65,
    shiftPopGain: 0.32,
    bassShelfDb: 3.2,
    presenceDb: 5.6,
    presenceFreq: 3150,
    airShelfDb: 3.2,
    stereoSpread: 0.2,
    description: '4.5L Flat-Plane V8 • Real CC BY 3.0 Temerario Novitec (closest legal match)',
  },
  carrera4s: {
    packId: 'gt3rs',
    pitchScale: 1.0,
    masterGain: 0.9,
    idleRpm: 980,
    redlineRpm: 9000,
    cylinders: 6,
    lpBase: 2200,
    lpOpen: 12800,
    exhaustDrive: 0.16,
    subSineGain: 0.016,
    turboAmount: 0,
    electricWhine: 0,
    crackleChance: 0.58,
    shiftPopGain: 0.28,
    bassShelfDb: 3.0,
    presenceDb: 5.2,
    presenceFreq: 2950,
    airShelfDb: 3.0,
    stereoSpread: 0.2,
    description: 'High-Rev Flat-6 • Real CC BY 3.0 Porsche 911 GT3 RS',
  },
  porsche930: {
    packId: 'turbos',
    pitchScale: 0.95,
    masterGain: 0.88,
    idleRpm: 880,
    redlineRpm: 6800,
    cylinders: 6,
    lpBase: 1750,
    lpOpen: 9600,
    exhaustDrive: 0.2,
    subSineGain: 0.022,
    turboAmount: 0.84,
    electricWhine: 0,
    crackleChance: 0.64,
    shiftPopGain: 0.3,
    bassShelfDb: 5.0,
    presenceDb: 3.5,
    presenceFreq: 2150,
    airShelfDb: 2.0,
    stereoSpread: 0.16,
    description: 'Turbo Flat-6 • Real CC BY 3.0 Porsche 911 Turbo',
  },
  r34Gtr: {
    packId: 'turbos',
    pitchScale: 1.08,
    masterGain: 0.88,
    idleRpm: 950,
    redlineRpm: 8000,
    cylinders: 6,
    lpBase: 1900,
    lpOpen: 10600,
    exhaustDrive: 0.22,
    subSineGain: 0.02,
    turboAmount: 0.92,
    electricWhine: 0,
    crackleChance: 0.72,
    shiftPopGain: 0.34,
    bassShelfDb: 4.5,
    presenceDb: 4.2,
    presenceFreq: 2450,
    airShelfDb: 2.5,
    stereoSpread: 0.18,
    description: 'Twin-Turbo 6-cyl • Real CC BY 3.0 Turbo pack (closest legal match)',
  },
  silviaS15: {
    packId: 'sto',
    pitchScale: 0.96,
    masterGain: 0.86,
    idleRpm: 900,
    redlineRpm: 7600,
    cylinders: 10,
    lpBase: 1950,
    lpOpen: 11200,
    exhaustDrive: 0.2,
    subSineGain: 0.018,
    turboAmount: 0.82,
    electricWhine: 0,
    crackleChance: 0.78,
    shiftPopGain: 0.34,
    bassShelfDb: 3.8,
    presenceDb: 4.5,
    presenceFreq: 2550,
    airShelfDb: 2.2,
    stereoSpread: 0.18,
    description: 'Real CC BY 3.0 Huracán Performante V10 (pitch-tuned for tuner)',
  },
};

function makeWarmCurve(amount: number): Float32Array<ArrayBuffer> {
  const k = Math.max(0.2, amount * 4.5);
  const n = 1024;
  const curve = new Float32Array(new ArrayBuffer(n * 4));
  for (let i = 0; i < n; i++) {
    const x = (i * 2) / n - 1;
    curve[i] = Math.tanh(x * (1 + k)) / Math.tanh(1 + k);
  }
  return curve;
}

/** Computes clean per-buffer RMS gain normalization so quiet -20dBFS recordings match roaring studio loudness */
function computeBufferNormGain(buf: AudioBuffer, targetRms = 0.22): number {
  const ch = buf.getChannelData(0);
  const step = Math.max(1, Math.floor(ch.length / 16000));
  let sumSq = 0;
  let peak = 0;
  let count = 0;
  for (let i = 0; i < ch.length; i += step) {
    const v = ch[i];
    sumSq += v * v;
    const av = Math.abs(v);
    if (av > peak) peak = av;
    count++;
  }
  const rms = Math.sqrt(sumSq / Math.max(1, count));
  if (rms < 0.005) return 1.0;
  let g = targetRms / rms;
  if (peak * g > 0.92) g = 0.92 / Math.max(0.01, peak);
  return Math.max(0.8, Math.min(4.2, g));
}

export interface AudioUpdateState {
  rpm: number;
  throttle: number;
  speedKmh: number;
  rainIntensity: number;
  driftSlip: number;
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

  // Clean pure-SINE sub-bass chest rumble ONLY (zero harsh sawtooth buzz!)
  private subSine: OscillatorNode | null = null;
  private subGain: GainNode | null = null;

  // Environmental & aux layers
  private rainGain: GainNode | null = null;
  private screechGain: GainNode | null = null;
  private screechFilter: BiquadFilterNode | null = null;
  private turboOsc: OscillatorNode | null = null;
  private turboGain: GainNode | null = null;
  private evOsc: OscillatorNode | null = null;
  private evGain: GainNode | null = null;
  private rivalNoiseGain: GainNode | null = null;
  private rivalNoiseFilter: BiquadFilterNode | null = null;

  // Per-pack cache + real rev clip cache + active car loops
  private bufferCache = new Map<string, Array<{ rpm: number; layer: 'on' | 'off'; gain: number; normGain: number; buffer: AudioBuffer }>>();
  private revClipCache = new Map<string, AudioBuffer>();
  private activeLoops: LoadedLoop[] = [];
  private activeRevSource: AudioBufferSourceNode | null = null;
  private activeCarId: string = 'centenario';
  private activeTuning: CarAudioTuning = CAR_AUDIO_TUNING.centenario;
  private loadingCarToken = 0;
  private usingRealSamples = false;

  // Dynamic state
  private muted = false;
  private volume = 0.88;
  private started = false;
  private prevThrottle = 0;
  private lastCrackleMs = 0;
  private lastTurboBoost = 0;
  private lastImpactMs = 0;

  /** Scalable registration hook: add future supercar/hypercar profiles without rewriting AudioEngine */
  public registerAudioProfile(id: string, profile: CarAudioTuning): void {
    CAR_AUDIO_TUNING[id] = profile;
  }

  public getDiagnostics() {
    return {
      started: this.started,
      activeProfileId: this.activeCarId,
      packId: this.activeTuning.packId,
      usingRealSamples: this.usingRealSamples,
      activeLoopCount: this.activeLoops.length,
      cachedPacks: Array.from(this.bufferCache.keys()),
      avgNormGain: this.activeLoops.length
        ? Number((this.activeLoops.reduce((a, b) => a + b.normGain, 0) / this.activeLoops.length).toFixed(2))
        : 0,
    };
  }

  public start(): void {
    if (this.started) {
      if (this.ctx?.state === 'suspended') void this.ctx.resume();
      return;
    }
    try {
      const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      this.ctx = new AC();

      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.muted ? 0 : this.volume;

      const comp = this.ctx.createDynamicsCompressor();
      comp.threshold.value = -6;
      comp.knee.value = 16;
      comp.ratio.value = 4.0;
      comp.attack.value = 0.004;
      comp.release.value = 0.14;
      this.masterGain.connect(comp);
      comp.connect(this.ctx.destination);

      this.engineBus = this.ctx.createGain();
      this.engineBus.gain.value = 1.0;

      // Gentle tanh warmth ONLY — never clips or buzzes real supercar recordings!
      this.exhaustShaper = this.ctx.createWaveShaper();
      this.exhaustShaper.curve = makeWarmCurve(this.activeTuning.exhaustDrive);
      this.exhaustShaper.oversample = '2x';

      this.engBass = this.ctx.createBiquadFilter();
      this.engBass.type = 'lowshelf';
      this.engBass.frequency.value = 135;
      this.engBass.gain.value = this.activeTuning.bassShelfDb;

      this.engPresence = this.ctx.createBiquadFilter();
      this.engPresence.type = 'peaking';
      this.engPresence.frequency.value = this.activeTuning.presenceFreq;
      this.engPresence.Q.value = 0.95;
      this.engPresence.gain.value = this.activeTuning.presenceDb;

      this.engAir = this.ctx.createBiquadFilter();
      this.engAir.type = 'highshelf';
      this.engAir.frequency.value = 5400;
      this.engAir.gain.value = this.activeTuning.airShelfDb;

      this.engPerspectiveLP = this.ctx.createBiquadFilter();
      this.engPerspectiveLP.type = 'lowpass';
      this.engPerspectiveLP.frequency.value = 12800;
      this.engPerspectiveLP.Q.value = 0.6;

      this.engineBus.connect(this.exhaustShaper);
      this.exhaustShaper.connect(this.engBass);
      this.engBass.connect(this.engPresence);
      this.engPresence.connect(this.engAir);
      this.engAir.connect(this.engPerspectiveLP);
      this.engPerspectiveLP.connect(this.masterGain);

      // Pure sine sub-bass chest thump (NO sawtooth, NO buzz!)
      this.subSine = this.ctx.createOscillator();
      this.subSine.type = 'sine';
      this.subSine.frequency.value = 52;
      this.subGain = this.ctx.createGain();
      this.subGain.gain.value = 0;
      this.subSine.connect(this.subGain);
      this.subGain.connect(this.engBass);
      this.subSine.start();

      // Shared white-noise buffer for rain, tire screech, BOV hiss, exhaust crackles, pass-by whoosh & crashes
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

      // Bandpass wind/exhaust pass-by whoosh for passing race rivals (ZERO sawtooth buzz!)
      const rNoise = this.ctx.createBufferSource();
      rNoise.buffer = this.noiseBuf;
      rNoise.loop = true;
      this.rivalNoiseFilter = this.ctx.createBiquadFilter();
      this.rivalNoiseFilter.type = 'bandpass';
      this.rivalNoiseFilter.frequency.value = 420;
      this.rivalNoiseFilter.Q.value = 1.8;
      this.rivalNoiseGain = this.ctx.createGain();
      this.rivalNoiseGain.gain.value = 0;
      rNoise.connect(this.rivalNoiseFilter);
      this.rivalNoiseFilter.connect(this.rivalNoiseGain);
      this.rivalNoiseGain.connect(this.masterGain);
      rNoise.start();

      // Subtle turbo spool whistle (active only on turbocharged cars)
      this.turboOsc = this.ctx.createOscillator();
      this.turboOsc.type = 'sine';
      this.turboOsc.frequency.value = 1800;
      this.turboGain = this.ctx.createGain();
      this.turboGain.gain.value = 0;
      this.turboOsc.connect(this.turboGain);
      this.turboGain.connect(this.engineBus);
      this.turboOsc.start();

      // Subtle hybrid e-motor torque-fill whine (Progen P1 GTR)
      this.evOsc = this.ctx.createOscillator();
      this.evOsc.type = 'sine';
      this.evOsc.frequency.value = 650;
      this.evGain = this.ctx.createGain();
      this.evGain.gain.value = 0;
      this.evOsc.connect(this.evGain);
      this.evGain.connect(this.engineBus);
      this.evOsc.start();

      this.started = true;
      void this.selectCar(this.activeCarId, false);
    } catch {
      // Web Audio blocked / unavailable in headless context
    }
  }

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
    try {
      this.activeRevSource?.stop();
    } catch {
      // ignore
    }
    this.activeRevSource = null;
  }

  /** Plays genuine CC BY 3.0 recorded rev/startup snippet for Lamborghini, Bugatti, Pagani previews */
  public async playProfileRevSample(profileId?: string): Promise<void> {
    if (!this.started || !this.ctx || !this.masterGain || this.muted) return;
    const tun = profileId ? (CAR_AUDIO_TUNING[profileId] || this.activeTuning) : this.activeTuning;
    if (!tun.revClip) {
      this.playExhaustPop(0.45, 0.2);
      return;
    }
    try {
      let buf = this.revClipCache.get(tun.revClip);
      if (!buf) {
        const res = await fetch(assetUrl(tun.revClip));
        if (!res.ok) return;
        const arr = await res.arrayBuffer();
        if (!this.ctx) return;
        buf = await this.ctx.decodeAudioData(arr.slice(0));
        this.revClipCache.set(tun.revClip, buf);
      }
      try { this.activeRevSource?.stop(); } catch { /* ignore */ }
      const src = this.ctx.createBufferSource();
      src.buffer = buf;
      const g = this.ctx.createGain();
      g.gain.value = 0.85 * this.volume;
      src.connect(g);
      g.connect(this.masterGain);
      src.start();
      this.activeRevSource = src;
    } catch {
      // Ignore network/decode issues cleanly
    }
  }

  /** Switches complete engine audio profile to match any CarId OR pre-wired brand profile ID ('bugattiChiron', 'paganiHuayra') */
  public async selectCar(carId: CarId | string, playStarter = false): Promise<void> {
    const hadPrevious = this.started && this.activeLoops.length > 0 && this.activeCarId !== carId;
    this.activeCarId = carId;
    this.activeTuning = CAR_AUDIO_TUNING[carId] || CAR_AUDIO_TUNING.centenario;
    const token = ++this.loadingCarToken;

    if (!this.started || !this.ctx || !this.engineBus) return;
    if (this.ctx.state === 'suspended') void this.ctx.resume();

    if (hadPrevious && !this.muted) this.playEngineShutdown();
    this.stopActiveLoops();

    if (this.exhaustShaper) this.exhaustShaper.curve = makeWarmCurve(this.activeTuning.exhaustDrive);
    if (this.engBass) this.engBass.gain.value = this.activeTuning.bassShelfDb;
    if (this.engPresence) {
      this.engPresence.frequency.value = this.activeTuning.presenceFreq;
      this.engPresence.gain.value = this.activeTuning.presenceDb;
    }
    if (this.engAir) this.engAir.gain.value = this.activeTuning.airShelfDb;

    if (playStarter && !this.muted) {
      if (this.activeTuning.revClip) {
        void this.playProfileRevSample(carId);
      } else {
        this.playEngineStart();
      }
    }

    const packId = this.activeTuning.packId;
    const basePath = this.activeTuning.packBasePath || `/assets/audio/packs/${packId}`;
    let cached = this.bufferCache.get(packId);
    if (!cached) {
      try {
        const mRes = await fetch(assetUrl(`${basePath}/manifest.json`));
        if (!mRes.ok) throw new Error(`manifest HTTP ${mRes.status}`);
        const manifest = (await mRes.json()) as PackManifest;
        const rawDecoded: Array<{ rpm: number; layer: 'on' | 'off'; gain: number; normGain: number; buffer: AudioBuffer }> = [];
        await Promise.all(
          manifest.loops.map(async (entry) => {
            const wRes = await fetch(assetUrl(`${basePath}/${entry.file}`));
            if (!wRes.ok) return;
            const arr = await wRes.arrayBuffer();
            if (!this.ctx) return;
            const buf = await this.ctx.decodeAudioData(arr.slice(0));
            const normGain = computeBufferNormGain(buf, 0.22);
            rawDecoded.push({ rpm: entry.rpm, layer: entry.layer, gain: entry.gain || 1.0, normGain, buffer: buf });
          })
        );
        // Drop ultra-short <0.30s loops that create robotic buzzing drones!
        const filterLayer = (layer: 'on' | 'off') => {
          const all = rawDecoded.filter((d) => d.layer === layer);
          const clean = all.filter((d) => d.buffer.duration >= 0.30);
          return clean.length > 0 ? clean : all;
        };
        const merged = [...filterLayer('on'), ...filterLayer('off')].sort((a, b) => a.rpm - b.rpm);
        cached = merged;
        this.bufferCache.set(packId, cached);
      } catch {
        return;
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
        panner.pan.value = (idx % 2 === 0 ? -1 : 1) * spread * 0.5;
        src.connect(g);
        g.connect(panner);
        panner.connect(this.engineBus);
      } else {
        src.connect(g);
        g.connect(this.engineBus);
      }

      src.start(0, Math.random() * Math.min(0.32, item.buffer.duration * 0.4));
      this.activeLoops.push({
        rpm: item.rpm,
        layer: item.layer,
        gain: item.gain,
        normGain: item.normGain,
        buffer: item.buffer,
        source: src,
        gainNode: g,
        panner,
      });
    });

    this.usingRealSamples = this.activeLoops.length > 0;
  }

  public getActiveAudioLabel(): string {
    const tun = CAR_AUDIO_TUNING[this.activeCarId];
    if (tun) return this.usingRealSamples ? tun.description : `${tun.description} (loading...)`;
    const spec = CAR_MAP[this.activeCarId as CarId];
    return spec ? spec.engineConfigLabel : 'Supercar Audio';
  }

  public playEngineStart(): void {
    if (!this.started || !this.ctx || !this.engineBus || this.muted) return;
    if (this.activeTuning.revClip) {
      void this.playProfileRevSample(this.activeCarId);
      return;
    }
    this.playExhaustPop(0.45, 0.2);
    setTimeout(() => this.playExhaustPop(0.28, 0.14), 110);
  }

  public playEngineShutdown(): void {
    if (!this.started || !this.ctx || !this.masterGain || this.muted) return;
    try {
      const now = this.ctx.currentTime;
      const o = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      o.type = 'sine';
      o.frequency.setValueAtTime(78, now);
      o.frequency.exponentialRampToValueAtTime(28, now + 0.24);
      g.gain.setValueAtTime(0.055, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.26);
      o.connect(g);
      g.connect(this.masterGain);
      o.start(now);
      o.stop(now + 0.28);
    } catch {
      // ignore
    }
  }

  public playExhaustPop(gainScale = 0.32, duration = 0.11): void {
    if (!this.started || !this.ctx || !this.noiseBuf || !this.engineBus || this.muted) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(340 + Math.random() * 640, now);
    bp.Q.value = 1.2;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(Math.max(0.001, gainScale * this.volume * 0.5), now);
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
    g.gain.linearRampToValueAtTime(0.11 * intensity * this.volume, now + 0.015);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.3);
    src.connect(bp);
    bp.connect(g);
    g.connect(this.engineBus);
    src.start(now, Math.random() * 0.5, 0.32);
  }

  public playCollisionImpact(severity: number, glassShattered = false): void {
    if (!this.started || !this.ctx || !this.noiseBuf || !this.masterGain || this.muted) return;
    const nowMs = performance.now();
    if (nowMs - this.lastImpactMs < 110) return;
    this.lastImpactMs = nowMs;

    const s = Math.max(0.12, Math.min(1.0, severity));
    const now = this.ctx.currentTime;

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

    // Wide open exotic scream outdoors vs warm muffled cockpit interior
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

    // Subtle pure-SINE chest sub-bass weight beneath RMS-normalized real recordings
    if (this.subSine && this.subGain) {
      const subHz = Math.max(32, Math.min(130, 32 + rpmNorm * 68));
      this.subSine.frequency.setTargetAtTime(subHz, now, 0.035);
      const subVol = this.usingRealSamples ? tun.subSineGain * (0.4 + thr * 0.7) : 0;
      this.subGain.gain.setTargetAtTime(subVol, now, 0.05);
    }

    // Crossfade RMS-normalized REAL CC BY 3.0 ON/OFF RPM loops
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

          const isSingleClip = tun.packId === 'user_lambo';
          const rawRate = isSingleClip ? 0.68 + rpmNorm * 0.72 : (rpmClamped / item.rpm) * tun.pitchScale;
          const rate = isSingleClip
            ? Math.max(0.62, Math.min(1.42, rawRate))
            : Math.max(0.58, Math.min(1.95, rawRate));
          item.source.playbackRate.setTargetAtTime(rate, now, 0.03);
          // Multiply by item.normGain so quiet packs play cleanly at studio loudness!
          const vol = w * layerWeight * tun.masterGain * item.gain * item.normGain * (0.48 + rpmNorm * 0.52);
          item.gainNode.gain.setTargetAtTime(vol, now, 0.04);
        }
      };

      const hasOff = this.activeLoops.some((l) => l.layer === 'off');
      const onWeight = hasOff ? 0.36 + thr * 0.64 : 0.52 + thr * 0.48;
      const offWeight = hasOff ? (1 - thr) * 0.52 : 0;
      renderLayer('on', onWeight);
      if (hasOff) renderLayer('off', offWeight);
    }

    // Subtle turbo spool whistle
    if (this.turboOsc && this.turboGain) {
      const tb = tun.turboAmount * Math.max(0, thr * rpmNorm - 0.16);
      this.turboOsc.frequency.setTargetAtTime(1650 + rpmNorm * 3100, now, 0.05);
      this.turboGain.gain.setTargetAtTime(tb * 0.022, now, 0.06);
    }

    // Hybrid e-motor torque fill whine (Progen P1 GTR)
    if (this.evOsc && this.evGain) {
      const ev = tun.electricWhine * Math.min(1, state.speedKmh / 180) * (0.3 + thr * 0.7);
      this.evOsc.frequency.setTargetAtTime(440 + state.speedKmh * 12, now, 0.05);
      this.evGain.gain.setTargetAtTime(ev * 0.018, now, 0.06);
    }

    // Passing race rival filtered wind/exhaust Doppler whoosh (NO sawtooth buzz!)
    if (this.rivalNoiseGain && this.rivalNoiseFilter) {
      const prox = Math.max(0, Math.min(1, state.rivalDoppler || 0));
      const doppler = 1 + Math.max(-0.24, Math.min(0.24, (state.rivalApproachSpeed || 0) * 0.009));
      this.rivalNoiseFilter.frequency.setTargetAtTime(460 * doppler, now, 0.05);
      this.rivalNoiseGain.gain.setTargetAtTime(prox * prox * 0.085, now, 0.06);
    }

    if (this.rainGain) {
      this.rainGain.gain.setTargetAtTime(state.rainIntensity * 0.085, now, 0.25);
    }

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
