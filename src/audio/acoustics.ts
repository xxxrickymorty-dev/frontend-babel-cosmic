// Zero-asset Web Audio API tactile acoustic synthesizer
import type { ArtStyleId } from '../world/contracts';

class AcousticSynthesizer {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private enabled = true;
  private noiseBuf: AudioBuffer | null = null;
  private userUnlocked = false;
  private listenersBound = false;
  private unlockHandler: (() => void) | null = null;

  private bindUnlockListeners(): void {
    if (this.listenersBound || typeof window === 'undefined') return;
    this.listenersBound = true;
    const markUnlocked = () => {
      this.userUnlocked = true;
      if (this.ctx && this.ctx.state === 'suspended') {
        try {
          const p = this.ctx.resume();
          if (p && typeof p.catch === 'function') {
            p.catch(() => {});
          }
        } catch {
          // Ignore autoplay resume rejections
        }
      }
      window.removeEventListener('pointerdown', markUnlocked, true);
      window.removeEventListener('keydown', markUnlocked, true);
      window.removeEventListener('touchend', markUnlocked, true);
      this.unlockHandler = null;
    };
    this.unlockHandler = markUnlocked;
    window.addEventListener('pointerdown', markUnlocked, { capture: true, passive: true });
    window.addEventListener('keydown', markUnlocked, { capture: true, passive: true });
    window.addEventListener('touchend', markUnlocked, { capture: true, passive: true });
  }

  private hasUserActivation(): boolean {
    if (this.userUnlocked) return true;
    if (typeof navigator !== 'undefined') {
      const ua = (
        navigator as unknown as {
          userActivation?: { hasBeenActive?: boolean; isActive?: boolean };
        }
      ).userActivation;
      if (ua && (ua.isActive || ua.hasBeenActive)) {
        this.userUnlocked = true;
        return true;
      }
    }
    return false;
  }

  private ensure(): AudioContext | null {
    if (!this.enabled || typeof window === 'undefined') return null;
    this.bindUnlockListeners();
    if (!this.hasUserActivation()) return null;
    try {
      if (!this.ctx) {
        const AC =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext?: typeof AudioContext })
            .webkitAudioContext;
        if (!AC) return null;
        this.ctx = new AC();
        this.masterGain = this.ctx.createGain();
        this.masterGain.gain.setValueAtTime(this.enabled ? 1.0 : 0.0, this.ctx.currentTime);
        this.masterGain.connect(this.ctx.destination);
        const len = Math.floor(this.ctx.sampleRate * 0.5);
        this.noiseBuf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
        const ch = this.noiseBuf.getChannelData(0);
        for (let i = 0; i < len; i++) {
          ch[i] = Math.random() * 2 - 1;
        }
      }
      if (this.ctx.state === 'suspended') {
        const p = this.ctx.resume();
        if (p && typeof p.catch === 'function') {
          p.catch(() => {});
        }
      }
      return this.ctx.state === 'running' ? this.ctx : null;
    } catch {
      return null;
    }
  }

  private out(): AudioNode | null {
    return this.masterGain ?? this.ctx?.destination ?? null;
  }

  setEnabled(value: boolean): void {
    this.enabled = Boolean(value);
    if (this.ctx && this.masterGain) {
      const now = this.ctx.currentTime;
      this.masterGain.gain.cancelScheduledValues(now);
      this.masterGain.gain.setValueAtTime(Math.max(0.0001, this.masterGain.gain.value), now);
      this.masterGain.gain.linearRampToValueAtTime(this.enabled ? 1.0 : 0.0, now + (this.enabled ? 0.08 : 0.06));
    }
  }

  /** Silence-safe teardown for listeners and AudioContext. */
  dispose(): void {
    if (typeof window !== 'undefined' && this.unlockHandler) {
      window.removeEventListener('pointerdown', this.unlockHandler, true);
      window.removeEventListener('keydown', this.unlockHandler, true);
      window.removeEventListener('touchend', this.unlockHandler, true);
      this.unlockHandler = null;
    }
    this.listenersBound = false;
    if (this.ctx) {
      const ctx = this.ctx;
      this.ctx = null;
      this.masterGain = null;
      this.noiseBuf = null;
      try {
        const p = ctx.close();
        if (p && typeof p.catch === 'function') p.catch(() => {});
      } catch {
        // Ignore teardown errors
      }
    }
  }

  isEnabled(): boolean {
    return this.enabled;
  }

  /** Soft paper-on-oak slide cue when hovering/pulling a dictionary book. */
  playBookSlide(): void {
    const c = this.ensure();
    if (!c || !this.noiseBuf) return;
    const now = c.currentTime;
    const src = c.createBufferSource();
    src.buffer = this.noiseBuf;
    const bp = c.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(1100, now);
    bp.frequency.exponentialRampToValueAtTime(1850, now + 0.08);
    bp.Q.setValueAtTime(1.8, now);
    const g = c.createGain();
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.055, now + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0008, now + 0.11);
    const dest = this.out();
    if (!dest) return;
    src.connect(bp);
    bp.connect(g);
    g.connect(dest);
    src.start(now);
    src.stop(now + 0.12);
  }

  /** Crisp Braun tactile toggle switch click. */
  playSwitch(isOn: boolean): void {
    const c = this.ensure();
    if (!c || !this.noiseBuf) return;
    const now = c.currentTime;
    const src = c.createBufferSource();
    src.buffer = this.noiseBuf;
    const hp = c.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.setValueAtTime(isOn ? 2450 : 1350, now);
    const ng = c.createGain();
    ng.gain.setValueAtTime(isOn ? 0.13 : 0.09, now);
    ng.gain.exponentialRampToValueAtTime(0.0008, now + 0.024);
    const dest = this.out();
    if (!dest) return;
    src.connect(hp);
    hp.connect(ng);
    ng.connect(dest);
    src.start(now);
    src.stop(now + 0.03);

    const osc = c.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(isOn ? 630 : 320, now);
    osc.frequency.exponentialRampToValueAtTime(isOn ? 225 : 120, now + 0.032);
    const og = c.createGain();
    og.gain.setValueAtTime(isOn ? 0.095 : 0.075, now);
    og.gain.exponentialRampToValueAtTime(0.0008, now + 0.036);
    osc.connect(og);
    og.connect(dest);
    osc.start(now);
    osc.stop(now + 0.04);
  }

  /** Camera optical shutter for X-Ray / modal open. */
  playShutter(): void {
    const c = this.ensure();
    if (!c || !this.noiseBuf) return;
    const now = c.currentTime;
    const src = c.createBufferSource();
    src.buffer = this.noiseBuf;
    const bp = c.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(3250, now);
    bp.Q.setValueAtTime(3.0, now);
    const g = c.createGain();
    g.gain.setValueAtTime(0.11, now);
    g.gain.exponentialRampToValueAtTime(0.0008, now + 0.022);
    const dest = this.out();
    if (!dest) return;
    src.connect(bp);
    bp.connect(g);
    g.connect(dest);
    src.start(now);
    src.stop(now + 0.028);
  }

  /** Warm ascending Major-9th chord on bay calibration & 10F codex ascension. */
  playAscensionChord(): void {
    const c = this.ensure();
    if (!c) return;
    const now = c.currentTime;
    const freqs = [261.63, 329.63, 392.0, 493.88, 587.33]; // Cmaj9
    freqs.forEach((f, idx) => {
      const t = now + idx * 0.085;
      const osc = c.createOscillator();
      osc.type = idx % 2 === 0 ? 'sine' : 'triangle';
      osc.frequency.setValueAtTime(f, t);
      const lp = c.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(1800, t);
      const g = c.createGain();
      g.gain.setValueAtTime(0.001, t);
      g.gain.linearRampToValueAtTime(0.072, t + 0.015);
      g.gain.exponentialRampToValueAtTime(0.0008, t + 0.6);
      const dest = this.out();
      if (!dest) return;
      osc.connect(lp);
      lp.connect(g);
      g.connect(dest);
      osc.start(t);
      osc.stop(t + 0.64);
    });
  }

  /** Gentle spiral rail airflow glide. */
  playGlide(): void {
    const c = this.ensure();
    if (!c || !this.noiseBuf) return;
    const now = c.currentTime;
    const src = c.createBufferSource();
    src.buffer = this.noiseBuf;
    const bp = c.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(320, now);
    bp.frequency.exponentialRampToValueAtTime(800, now + 0.14);
    bp.frequency.exponentialRampToValueAtTime(260, now + 0.36);
    bp.Q.setValueAtTime(1.4, now);
    const g = c.createGain();
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.042, now + 0.07);
    g.gain.exponentialRampToValueAtTime(0.0008, now + 0.38);
    const dest = this.out();
    if (!dest) return;
    src.connect(bp);
    bp.connect(g);
    g.connect(dest);
    src.start(now);
    src.stop(now + 0.4);
  }

  /** Subtle realm-tuned footstep cue triggered when the Pilgrim plants a boot on a tread. */
  playFootstep(style: ArtStyleId): void {
    const c = this.ensure();
    if (!c || !this.noiseBuf) return;
    const now = c.currentTime;
    const jitter = 0.92 + Math.random() * 0.16;

    let freq = 620;
    let q = 2.0;
    let gainPeak = 0.032;
    let dur = 0.065;
    let thudFreq = 115;

    switch (style) {
      case 'ink_blueprint':
      case 'ukiyoe':
        // Warm hollow timber/stone tap
        freq = 780;
        q = 2.8;
        gainPeak = 0.034;
        dur = 0.055;
        thudFreq = 155;
        break;
      case 'impressionist':
      case 'pure_sanctuary':
        // Soft resonant honed travertine step
        freq = 540;
        q = 1.6;
        gainPeak = 0.026;
        dur = 0.085;
        thudFreq = 105;
        break;
      case 'bauhaus_halftone':
      case 'cubist_prism':
        // Crisp architectural slate/brass click
        freq = 1180;
        q = 3.2;
        gainPeak = 0.028;
        dur = 0.048;
        thudFreq = 180;
        break;
      case 'cinematic_pbr':
        // Deep grounded leather-on-stone step
        freq = 440;
        q = 1.4;
        gainPeak = 0.038;
        dur = 0.08;
        thudFreq = 88;
        break;
    }

    const src = c.createBufferSource();
    src.buffer = this.noiseBuf;
    const bp = c.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(freq * jitter, now);
    bp.Q.setValueAtTime(q, now);
    const ng = c.createGain();
    ng.gain.setValueAtTime(0.001, now);
    ng.gain.linearRampToValueAtTime(gainPeak, now + 0.008);
    ng.gain.exponentialRampToValueAtTime(0.0006, now + dur);
    const dest = this.out();
    if (!dest) return;
    src.connect(bp);
    bp.connect(ng);
    ng.connect(dest);
    src.start(now);
    src.stop(now + dur + 0.01);

    const osc = c.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(thudFreq * jitter, now);
    osc.frequency.exponentialRampToValueAtTime(thudFreq * 0.55, now + 0.055);
    const og = c.createGain();
    og.gain.setValueAtTime(gainPeak * 0.72, now);
    og.gain.exponentialRampToValueAtTime(0.0006, now + 0.06);
    osc.connect(og);
    og.connect(dest);
    osc.start(now);
    osc.stop(now + 0.068);
  }

  /** Airy brushed-brass harmonic chime tuned softly across the 5 Acts. */
  playArchChime(actIndex = 0): void {
    const c = this.ensure();
    const dest = this.out();
    if (!c || !dest) return;
    const now = c.currentTime;
    const actRoots = [392.0, 440.0, 349.23, 329.63, 523.25];
    const root = actRoots[Math.max(0, Math.min(actRoots.length - 1, actIndex))];
    const partials = [
      { freq: root, gain: 0.048, dur: 1.05, type: 'sine' as OscillatorType },
      { freq: root * 1.498, gain: 0.036, dur: 0.92, type: 'sine' as OscillatorType },
      { freq: root * 2.0, gain: 0.022, dur: 0.78, type: 'triangle' as OscillatorType },
      { freq: root * 2.996, gain: 0.012, dur: 0.52, type: 'sine' as OscillatorType },
    ];
    partials.forEach((p, idx) => {
      const t = now + idx * 0.038;
      const osc = c.createOscillator();
      osc.type = p.type;
      osc.frequency.setValueAtTime(p.freq, t);
      const lp = c.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(2200, t);
      const g = c.createGain();
      g.gain.setValueAtTime(0.0008, t);
      g.gain.linearRampToValueAtTime(p.gain, t + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0005, t + p.dur);
      osc.connect(lp);
      lp.connect(g);
      g.connect(dest);
      osc.start(t);
      osc.stop(t + p.dur + 0.04);
    });
  }
}

export const acoustics = new AcousticSynthesizer();
