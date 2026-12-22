// Tiny WebAudio synth: engine hum, drift squeal, item chimes and the
// countdown beeps. No audio files, nothing loaded over the network.

export class SoundBank {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.engineOsc = null;
    this.engineGain = null;
  }

  unlock() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    this.master = this.ctx.createGain();
    this.master.gain.value = 0.5;
    this.master.connect(this.ctx.destination);
  }

  toggleMute() {
    this.muted = !this.muted;
    if (this.master) this.master.gain.value = this.muted ? 0 : 0.5;
    return this.muted;
  }

  tone(freq, dur, type = 'sine', vol = 0.2, slideTo = null, delay = 0) {
    if (!this.ctx || this.muted) return;
    const t0 = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(30, slideTo), t0 + dur);
    gain.gain.setValueAtTime(vol, t0);
    gain.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
    osc.connect(gain).connect(this.master);
    osc.start(t0);
    osc.stop(t0 + dur + 0.02);
  }

  noise(dur, vol = 0.15, freq = 900) {
    if (!this.ctx || this.muted) return;
    const t0 = this.ctx.currentTime;
    const len = Math.floor(this.ctx.sampleRate * dur);
    const buffer = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = this.ctx.createBufferSource();
    src.buffer = buffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = freq;
    const gain = this.ctx.createGain();
    gain.gain.value = vol;
    src.connect(filter).connect(gain).connect(this.master);
    src.start(t0);
  }

  countdown(final) { this.tone(final ? 880 : 440, final ? 0.5 : 0.18, 'square', 0.12); }
  pickup() { this.tone(660, 0.12, 'triangle', 0.22); this.tone(990, 0.16, 'triangle', 0.22, null, 0.08); }
  boost() { this.noise(0.5, 0.2, 1400); this.tone(220, 0.5, 'sawtooth', 0.08, 660); }
  bubble() { this.tone(520, 0.25, 'sine', 0.2, 880); }
  pop() { this.noise(0.12, 0.25, 1800); }
  ink() { this.tone(300, 0.35, 'sine', 0.18, 90); this.noise(0.3, 0.12, 500); }
  anchor() { this.tone(140, 0.6, 'triangle', 0.25, 60); this.noise(0.4, 0.15, 300); }
  feather() { this.tone(740, 0.3, 'sine', 0.16, 1180); }
  driftBoost(level) { this.tone(500 + level * 220, 0.3, 'triangle', 0.2, 900 + level * 300); }
  bump() { this.noise(0.08, 0.18, 700); }
  lap() { this.tone(587, 0.15, 'triangle', 0.2); this.tone(880, 0.25, 'triangle', 0.2, null, 0.13); }
  finish() {
    [523, 659, 784, 1047].forEach((f, i) => this.tone(f, 0.35, 'triangle', 0.22, null, i * 0.16));
  }
  click() { this.tone(700, 0.06, 'triangle', 0.15); }

  // A soft two-stroke putter whose pitch follows the player's speed.
  setEngine(speedRatio, racing) {
    if (!this.ctx) return;
    if (!racing) {
      if (this.engineGain) this.engineGain.gain.value = 0;
      return;
    }
    if (!this.engineOsc) {
      this.engineOsc = this.ctx.createOscillator();
      this.engineOsc.type = 'sawtooth';
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 700;
      this.engineGain = this.ctx.createGain();
      this.engineGain.gain.value = 0;
      this.engineOsc.connect(filter).connect(this.engineGain).connect(this.master);
      this.engineOsc.start();
    }
    const t = this.ctx.currentTime;
    this.engineOsc.frequency.setTargetAtTime(70 + speedRatio * 190, t, 0.08);
    this.engineGain.gain.setTargetAtTime(this.muted ? 0 : 0.045, t, 0.1);
  }
}
