// Procedural WebAudio sound effects (no external audio files required).
export class AudioSystem {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.volume = 0.7;
    this.enabled = true;
  }

  _ensure() {
    if (this.ctx) return true;
    try {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (!Ctx) return false;
      this.ctx = new Ctx();
      this.master = this.ctx.createGain();
      this.master.gain.value = this.volume;
      this.master.connect(this.ctx.destination);
      return true;
    } catch {
      return false;
    }
  }

  /** Must be called from a user gesture (browser autoplay policy). */
  resume() {
    if (!this._ensure()) return;
    if (this.ctx.state === 'suspended') this.ctx.resume();
  }

  setVolume(v) {
    this.volume = Math.max(0, Math.min(1, v));
    if (this.master) this.master.gain.value = this.volume;
  }

  _noiseBuffer(seconds = 0.3) {
    const len = Math.floor(this.ctx.sampleRate * seconds);
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    return buf;
  }

  _playNoise({ duration = 0.2, freq = 1200, q = 1, gain = 0.4, type = 'bandpass', sweep = 0 }) {
    const t = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this._noiseBuffer(duration + 0.05);
    const filter = this.ctx.createBiquadFilter();
    filter.type = type;
    filter.frequency.value = freq;
    filter.Q.value = q;
    if (sweep) filter.frequency.exponentialRampToValueAtTime(Math.max(60, freq + sweep), t + duration);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(gain, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + duration);
    src.connect(filter).connect(g).connect(this.master);
    src.start(t);
    src.stop(t + duration + 0.05);
  }

  _playTone({ freq = 440, freq2 = null, duration = 0.15, gain = 0.25, type = 'sine', delay = 0 }) {
    const t = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    if (freq2) osc.frequency.exponentialRampToValueAtTime(freq2, t + duration);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(gain, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.001, t + duration);
    osc.connect(g).connect(this.master);
    osc.start(t);
    osc.stop(t + duration + 0.05);
  }

  play(name) {
    if (!this.enabled) return;
    if (!this._ensure()) return;
    if (this.ctx.state === 'suspended') return; // wait for user gesture

    switch (name) {
      case 'click':
        this._playTone({ freq: 660, freq2: 520, duration: 0.06, gain: 0.15, type: 'triangle' });
        break;
      case 'switch':
        this._playTone({ freq: 420, freq2: 640, duration: 0.07, gain: 0.14, type: 'square' });
        break;
      case 'paint':
        this._playNoise({ duration: 0.32, freq: 900, q: 0.8, gain: 0.3, sweep: -500 });
        break;
      case 'clean':
        this._playNoise({ duration: 0.28, freq: 2400, q: 1.4, gain: 0.26, sweep: -1400 });
        break;
      case 'hammer':
        this._playTone({ freq: 160, freq2: 60, duration: 0.16, gain: 0.5, type: 'square' });
        this._playNoise({ duration: 0.12, freq: 2600, q: 0.6, gain: 0.3 });
        break;
      case 'thud':
        this._playTone({ freq: 120, freq2: 70, duration: 0.1, gain: 0.3, type: 'triangle' });
        break;
      case 'place':
        this._playTone({ freq: 220, freq2: 140, duration: 0.12, gain: 0.35, type: 'triangle' });
        this._playNoise({ duration: 0.08, freq: 700, q: 1, gain: 0.2 });
        break;
      case 'pickup':
        this._playTone({ freq: 380, freq2: 520, duration: 0.1, gain: 0.22, type: 'triangle' });
        break;
      case 'cash':
        this._playTone({ freq: 880, duration: 0.1, gain: 0.25, type: 'sine' });
        this._playTone({ freq: 1320, duration: 0.16, gain: 0.25, type: 'sine', delay: 0.1 });
        this._playTone({ freq: 1760, duration: 0.22, gain: 0.2, type: 'sine', delay: 0.22 });
        break;
      case 'error':
        this._playTone({ freq: 200, freq2: 140, duration: 0.18, gain: 0.25, type: 'sawtooth' });
        break;
      case 'task':
        this._playTone({ freq: 620, duration: 0.09, gain: 0.22, type: 'triangle' });
        this._playTone({ freq: 930, duration: 0.14, gain: 0.2, type: 'triangle', delay: 0.09 });
        break;
      case 'demolish':
        this._playNoise({ duration: 0.55, freq: 500, q: 0.5, gain: 0.5, sweep: -420 });
        this._playTone({ freq: 90, freq2: 45, duration: 0.4, gain: 0.4, type: 'square' });
        break;
      case 'ui_open':
        this._playTone({ freq: 330, freq2: 495, duration: 0.12, gain: 0.18, type: 'triangle' });
        break;
      case 'ui_close':
        this._playTone({ freq: 495, freq2: 330, duration: 0.12, gain: 0.18, type: 'triangle' });
        break;
      default:
        break;
    }
  }
}
