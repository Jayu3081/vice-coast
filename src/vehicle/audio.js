// Offline Web Audio API synthesizer with distinct supercar engine profiles, tire screech & optional police siren
export class CarAudio {
  constructor() {
    this.ctx = null;
    this.enabled = false;
    this.initialized = false;
    this.master = null;
    this.osc1 = null;
    this.osc2 = null;
    this.engineGain = null;
    this.engineFilter = null;
    this.screechGain = null;
    this.sirenOsc = null;
    this.sirenGain = null;
    this.sirenActive = false;
    this.sirenPhase = 0;
    this.profile = { baseFreq: 52, maxFreq: 215, type: 'sawtooth', secondRatio: 1.5 };
  }

  unlock() {
    if (this.initialized) {
      if (this.ctx && this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
      return;
    }
    try {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return;
      this.ctx = new AudioCtx();
      this.master = this.ctx.createGain();
      this.master.gain.value = 0.26;
      this.master.connect(this.ctx.destination);

      this.engineFilter = this.ctx.createBiquadFilter();
      this.engineFilter.type = 'lowpass';
      this.engineFilter.frequency.value = 420;
      this.engineFilter.Q.value = 2.4;

      this.engineGain = this.ctx.createGain();
      this.engineGain.gain.value = 0.0;
      this.engineFilter.connect(this.engineGain);
      this.engineGain.connect(this.master);

      this.osc1 = this.ctx.createOscillator();
      this.osc1.type = this.profile.type;
      this.osc1.frequency.value = this.profile.baseFreq;
      this.osc1.connect(this.engineFilter);
      this.osc1.start();

      this.osc2 = this.ctx.createOscillator();
      this.osc2.type = 'triangle';
      this.osc2.frequency.value = this.profile.baseFreq * this.profile.secondRatio;
      this.osc2.connect(this.engineFilter);
      this.osc2.start();

      // Tire screech white noise
      const bufSize = this.ctx.sampleRate * 1.5;
      const noiseBuf = this.ctx.createBuffer(1, bufSize, this.ctx.sampleRate);
      const data = noiseBuf.getChannelData(0);
      for (let i = 0; i < bufSize; i++) data[i] = Math.random() * 2 - 1;
      const screechSrc = this.ctx.createBufferSource();
      screechSrc.buffer = noiseBuf;
      screechSrc.loop = true;
      const bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 1150;
      bp.Q.value = 5.5;
      this.screechGain = this.ctx.createGain();
      this.screechGain.gain.value = 0;
      screechSrc.connect(bp);
      bp.connect(this.screechGain);
      this.screechGain.connect(this.master);
      screechSrc.start();

      // Subtle distant police pursuit siren
      this.sirenOsc = this.ctx.createOscillator();
      this.sirenOsc.type = 'triangle';
      this.sirenOsc.frequency.value = 640;
      this.sirenGain = this.ctx.createGain();
      this.sirenGain.gain.value = 0;
      this.sirenOsc.connect(this.sirenGain);
      this.sirenGain.connect(this.master);
      this.sirenOsc.start();

      this.initialized = true;
      this.enabled = true;
    } catch {
      this.initialized = false;
    }
  }

  setEngineProfile(profile) {
    if (!profile) return;
    this.profile = { ...this.profile, ...profile };
    if (this.osc1) this.osc1.type = this.profile.type || 'sawtooth';
  }

  setSirenActive(active) {
    this.sirenActive = Boolean(active);
  }

  setEnabled(on) {
    this.enabled = on;
    if (on && !this.initialized) this.unlock();
    if (this.master && this.ctx) {
      this.master.gain.setTargetAtTime(on ? 0.26 : 0.0, this.ctx.currentTime, 0.05);
    }
  }

  update(state, dt = 0.016) {
    if (!this.initialized || !this.enabled || !this.ctx) return;
    const t = this.ctx.currentTime;
    const rpmNorm = Math.max(0, Math.min(1, (state.rpm - 900) / 7600));
    const base = this.profile.baseFreq + rpmNorm * (this.profile.maxFreq - this.profile.baseFreq);
    this.osc1.frequency.setTargetAtTime(base, t, 0.04);
    this.osc2.frequency.setTargetAtTime(base * this.profile.secondRatio, t, 0.04);
    this.engineFilter.frequency.setTargetAtTime(240 + rpmNorm * 1250 + state.throttle * 460, t, 0.05);
    this.engineGain.gain.setTargetAtTime(0.08 + state.throttle * 0.12 + rpmNorm * 0.07, t, 0.05);

    const screech = Math.max(0, state.slipAmount - 0.35) * Math.min(1, Math.abs(state.speed) / 14);
    this.screechGain.gain.setTargetAtTime(screech * 0.18, t, 0.05);

    if (this.sirenGain && this.sirenOsc) {
      if (this.sirenActive) {
        this.sirenPhase += dt * 4.2;
        this.sirenOsc.frequency.setTargetAtTime(720 + Math.sin(this.sirenPhase) * 210, t, 0.04);
        this.sirenGain.gain.setTargetAtTime(0.06, t, 0.08);
      } else {
        this.sirenGain.gain.setTargetAtTime(0.0, t, 0.12);
      }
    }
  }
}
