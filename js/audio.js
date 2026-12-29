/**
 * Zero-dependency Web Audio API procedural SFX for Starship Jam.
 * Synced automatically with YouTube Playables system audio.
 */

class SoundEngine {
  constructor() {
    this.ctx = null;
    this.enabled = true;
    this.systemEnabled = true;
  }

  _ensureContext() {
    if (!this.enabled || !this.systemEnabled) return null;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  unlock() {
    this._ensureContext();
  }

  setUserEnabled(val) {
    this.enabled = Boolean(val);
  }

  setSystemEnabled(val) {
    this.systemEnabled = Boolean(val);
    if (!this.systemEnabled && this.ctx && this.ctx.state === 'running') {
      this.ctx.suspend().catch(() => {});
    } else if (this.systemEnabled && this.enabled && this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
  }

  isAudible() {
    return this.enabled && this.systemEnabled;
  }

  _tone({ type = 'sine', freq = 440, endFreq = null, duration = 0.1, gain = 0.11, delay = 0 }) {
    const ctx = this._ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const vol = ctx.createGain();

    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (endFreq !== null) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), now + duration);
    }

    vol.gain.setValueAtTime(0.0001, now);
    vol.gain.linearRampToValueAtTime(gain, now + 0.01);
    vol.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    osc.connect(vol);
    vol.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  playClick() {
    this._tone({ type: 'triangle', freq: 540, endFreq: 720, duration: 0.055, gain: 0.08 });
  }

  playShipExit() {
    this._tone({ type: 'triangle', freq: 300, endFreq: 680, duration: 0.13, gain: 0.11 });
  }

  playBump() {
    this._tone({ type: 'sawtooth', freq: 155, endFreq: 85, duration: 0.1, gain: 0.09 });
  }

  playBoardPop(step = 0) {
    const base = 440 * Math.pow(1.06, Math.min(10, step));
    this._tone({ type: 'sine', freq: base, endFreq: base * 1.25, duration: 0.065, gain: 0.095 });
  }

  playBlastOff() {
    this._tone({ type: 'triangle', freq: 360, endFreq: 980, duration: 0.22, gain: 0.12 });
    this._tone({ type: 'sine', freq: 520, endFreq: 1240, duration: 0.2, gain: 0.08, delay: 0.05 });
  }

  playThaw() {
    this._tone({ type: 'sine', freq: 780, endFreq: 1180, duration: 0.11, gain: 0.09 });
  }

  playUnlock() {
    this._tone({ type: 'triangle', freq: 523, endFreq: 784, duration: 0.12, gain: 0.1 });
    this._tone({ type: 'triangle', freq: 784, endFreq: 1046, duration: 0.14, gain: 0.1, delay: 0.07 });
  }

  playBooster() {
    this._tone({ type: 'sine', freq: 380, endFreq: 880, duration: 0.22, gain: 0.12 });
    this._tone({ type: 'triangle', freq: 620, endFreq: 1220, duration: 0.18, gain: 0.09, delay: 0.06 });
  }

  playWin() {
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((n, i) => {
      this._tone({ type: 'triangle', freq: n, endFreq: n * 1.02, duration: 0.2, gain: 0.12, delay: i * 0.08 });
    });
  }

  playFail() {
    this._tone({ type: 'sawtooth', freq: 240, endFreq: 110, duration: 0.24, gain: 0.1 });
    this._tone({ type: 'sine', freq: 180, endFreq: 75, duration: 0.26, gain: 0.08, delay: 0.08 });
  }
}

export const sound = new SoundEngine();
