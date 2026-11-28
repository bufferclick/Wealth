/**
 * Pure Web Audio API Harmonic Synthesizer
 * Musical intervals mapped to Harmonics H1..H8, Overdrive swells, and Prestige chords.
 */

class HarmonicSynth {
  constructor() {
    this.ctx = null;
    this.enabled = true;
    this.lastNoteAt = 0;
  }

  _ensureContext() {
    if (!this.enabled) return null;
    if (typeof window === 'undefined') return null;
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return null;
    if (!this.ctx) {
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  setEnabled(flag) {
    this.enabled = Boolean(flag);
  }

  playTone(freq, duration = 0.14, type = 'sine', volume = 0.045, detune = 0) {
    const ctx = this._ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (detune) osc.detune.setValueAtTime(detune, now);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(volume, now + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    osc.connect(gain);
    gain.connect(ctx.destination);

    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  playHarmonicBuy(pitch, isRankLock = false, waveform = 'sine') {
    if (!this.enabled) return;
    const nowMs = performance.now();
    if (nowMs - this.lastNoteAt < 45) return; // gentle rate limit
    this.lastNoteAt = nowMs;

    const oscType = waveform === 'saw' ? 'sawtooth' : waveform === 'pulse' ? 'triangle' : 'sine';
    const vol = oscType === 'sawtooth' ? 0.022 : 0.04;
    this.playTone(pitch, isRankLock ? 0.26 : 0.12, oscType, vol);
    if (isRankLock) {
      // Shimmering fifth above on Resonance Lock (10/10)!
      this.playTone(pitch * 1.5, 0.3, 'sine', 0.035);
    }
  }

  playShift() {
    if (!this.enabled) return;
    [330, 440, 660].forEach((f, i) => {
      setTimeout(() => this.playTone(f, 0.22, 'triangle', 0.04), i * 45);
    });
  }

  playCore() {
    if (!this.enabled) return;
    [261.63, 392.0, 523.25, 783.99].forEach((f, i) => {
      setTimeout(() => this.playTone(f, 0.35, 'sine', 0.045), i * 50);
    });
  }

  playOverdrive() {
    if (!this.enabled) return;
    [261.63, 329.63, 392.0, 523.25, 659.25].forEach((f, i) => {
      setTimeout(() => this.playTone(f, 0.4, 'triangle', 0.035, i * 4), i * 32);
    });
  }

  playNodeUnlock(isKeystone = false) {
    if (!this.enabled) return;
    if (isKeystone) {
      [293.66, 440, 587.33, 880, 1174.66].forEach((f, i) => {
        setTimeout(() => this.playTone(f, 0.45, 'sine', 0.045), i * 45);
      });
    } else {
      this.playTone(587.33, 0.16, 'sine', 0.04);
      setTimeout(() => this.playTone(880, 0.22, 'sine', 0.038), 55);
    }
  }

  playCollapse() {
    if (!this.enabled) return;
    const chord = [196.0, 293.66, 392.0, 493.88, 587.33, 783.99];
    chord.forEach((f, i) => {
      setTimeout(() => this.playTone(f, 0.65, 'sine', 0.04), i * 40);
    });
  }

  playAscend() {
    if (!this.enabled) return;
    const chord = [261.63, 329.63, 392.0, 493.88, 587.33, 783.99, 1046.5];
    chord.forEach((f, i) => {
      setTimeout(() => this.playTone(f, 0.85, 'triangle', 0.042), i * 55);
    });
  }
}

export const synth = new HarmonicSynth();
