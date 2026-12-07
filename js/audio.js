/* =====================================================
   STRIKER CUP — tiny synthesized sound engine
   No audio files: everything is generated with WebAudio.
   ===================================================== */
'use strict';

class SoundEngine {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.crowdGain = null;
    this.noiseBuf = null;
    this.muted = false;
    try { this.muted = localStorage.getItem('strikercup_muted') === '1'; } catch (e) { /* ignore */ }
  }

  init() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume();
      return;
    }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    try {
      this.ctx = new AC();
    } catch (e) {
      return;
    }
    this.master = this.ctx.createGain();
    this.master.gain.value = this.muted ? 0 : 0.62;
    this.master.connect(this.ctx.destination);

    // 1 second of reusable white noise
    const len = Math.floor(this.ctx.sampleRate);
    this.noiseBuf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = this.noiseBuf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;

    this.buildCrowd();
  }

  buildCrowd() {
    const ctx = this.ctx;
    const len = ctx.sampleRate * 3;
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    let last = 0;
    for (let i = 0; i < len; i++) {
      // smoothed brown-ish noise = distant crowd rumble
      const w = Math.random() * 2 - 1;
      last = last * 0.985 + w * 0.015;
      data[i] = last * 6;
    }
    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.loop = true;

    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 620;
    lp.Q.value = 0.5;

    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 90;

    const g = ctx.createGain();
    g.gain.value = 0.045;

    src.connect(lp).connect(hp).connect(g).connect(this.master);
    src.start();
    this.crowdGain = g;
  }

  setMuted(muted) {
    this.muted = muted;
    if (this.ctx && this.master) {
      this.master.gain.cancelScheduledValues(this.ctx.currentTime);
      this.master.gain.setTargetAtTime(muted ? 0 : 0.62, this.ctx.currentTime, 0.04);
    }
    try { localStorage.setItem('strikercup_muted', muted ? '1' : '0'); } catch (e) { /* ignore */ }
  }

  toggleMuted() {
    this.setMuted(!this.muted);
    return this.muted;
  }

  noise(duration, filterType, freq, volume, q = 1) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    const f = this.ctx.createBiquadFilter();
    f.type = filterType;
    f.frequency.value = freq;
    f.Q.value = q;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(volume, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + duration);
    src.connect(f).connect(g).connect(this.master);
    src.start(t);
    src.stop(t + duration + 0.02);
  }

  tone(freq, duration, type, volume, slideTo, delay = 0) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime + delay;
    const o = this.ctx.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    if (slideTo) o.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t + duration);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(volume, t + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t + duration);
    o.connect(g).connect(this.master);
    o.start(t);
    o.stop(t + duration + 0.03);
  }

  kick(power = 0.8) {
    if (!this.ctx) return;
    this.tone(145, 0.14, 'sine', 0.22 + power * 0.22, 52);
    this.noise(0.07, 'bandpass', 1500 + power * 900, 0.12 + power * 0.14, 0.7);
  }

  pass() {
    if (!this.ctx) return;
    this.tone(190, 0.09, 'sine', 0.14, 90);
    this.noise(0.04, 'bandpass', 2200, 0.06, 0.9);
  }

  tackle() {
    if (!this.ctx) return;
    this.noise(0.16, 'lowpass', 700, 0.16, 0.8);
    this.tone(90, 0.16, 'sine', 0.12, 45);
  }

  bounce() {
    if (!this.ctx) return;
    this.noise(0.05, 'bandpass', 800, 0.05, 1.4);
  }

  whistle() {
    if (!this.ctx) return;
    const ctx = this.ctx;
    const t = ctx.currentTime;
    [2280, 3040].forEach((freq, i) => {
      const o = ctx.createOscillator();
      o.type = 'triangle';
      o.frequency.setValueAtTime(freq, t);

      const lfo = ctx.createOscillator();
      lfo.frequency.value = 28 + i * 4;
      const lfoGain = ctx.createGain();
      lfoGain.gain.value = 55;
      lfo.connect(lfoGain).connect(o.frequency);

      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(i ? 0.016 : 0.03, t + 0.03);
      g.gain.setValueAtTime(i ? 0.016 : 0.03, t + 0.24);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.55);

      o.connect(g).connect(this.master);
      o.start(t);
      lfo.start(t);
      o.stop(t + 0.58);
      lfo.stop(t + 0.58);
    });
  }

  goal() {
    if (!this.ctx) return;
    this.whistle();
    const t = this.ctx.currentTime;
    [523.25, 659.25, 783.99, 1046.5].forEach((freq, i) => {
      this.tone(freq, 1.1, 'triangle', 0.05, null, 0.05 + i * 0.07);
    });
    if (this.crowdGain) {
      const g = this.crowdGain.gain;
      g.cancelScheduledValues(t);
      g.setValueAtTime(g.value, t);
      g.linearRampToValueAtTime(0.17, t + 0.3);
      g.exponentialRampToValueAtTime(0.045, t + 2.8);
    }
  }

  ui() {
    if (!this.ctx) return;
    this.tone(640, 0.07, 'triangle', 0.05, 880);
  }

  whistleShort() {
    if (!this.ctx) return;
    this.tone(2600, 0.16, 'triangle', 0.03, 2350);
  }
}
