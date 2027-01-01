// Lightweight offline Web Audio API synthesizer for V8/V10 exhaust note, tire screech & coastal breeze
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
      this.master.gain.value = 0.28;
      this.master.connect(this.ctx.destination);

      // Engine harmonic pair (warm sports car V8 rumble)
      this.engineFilter = this.ctx.createBiquadFilter();
      this.engineFilter.type = 'lowpass';
      this.engineFilter.frequency.value = 380;
      this.engineFilter.Q.value = 2.2;

      this.engineGain = this.ctx.createGain();
      this.engineGain.gain.value = 0.0;
      this.engineFilter.connect(this.engineGain);
      this.engineGain.connect(this.master);

      this.osc1 = this.ctx.createOscillator();
      this.osc1.type = 'sawtooth';
      this.osc1.frequency.value = 55;
      this.osc1.connect(this.engineFilter);
      this.osc1.start();

      this.osc2 = this.ctx.createOscillator();
      this.osc2.type = 'triangle';
      this.osc2.frequency.value = 110;
      this.osc2.connect(this.engineFilter);
      this.osc2.start();

      // Filtered white noise for tire screech / road wind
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

      this.initialized = true;
      this.enabled = true;
    } catch {
      this.initialized = false;
    }
  }

  setEnabled(on) {
    this.enabled = on;
    if (on && !this.initialized) this.unlock();
    if (this.master && this.ctx) {
      this.master.gain.setTargetAtTime(on ? 0.28 : 0.0, this.ctx.currentTime, 0.05);
    }
  }

  update(state) {
    if (!this.initialized || !this.enabled || !this.ctx) return;
    const t = this.ctx.currentTime;
    const rpmNorm = Math.max(0, Math.min(1, (state.rpm - 900) / 7600));
    const baseFreq = 46 + rpmNorm * 145;
    this.osc1.frequency.setTargetAtTime(baseFreq, t, 0.04);
    this.osc2.frequency.setTargetAtTime(baseFreq * 1.99, t, 0.04);
    this.engineFilter.frequency.setTargetAtTime(220 + rpmNorm * 1150 + state.throttle * 420, t, 0.05);
    this.engineGain.gain.setTargetAtTime(0.08 + state.throttle * 0.12 + rpmNorm * 0.07, t, 0.05);

    const screech = Math.max(0, state.slipAmount - 0.35) * Math.min(1, Math.abs(state.speed) / 14);
    this.screechGain.gain.setTargetAtTime(screech * 0.18, t, 0.05);
  }
}
