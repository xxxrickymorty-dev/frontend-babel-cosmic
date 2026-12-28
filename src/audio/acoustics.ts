// Zero-asset Web Audio API tactile acoustic synthesizer

class AcousticSynthesizer {
  private ctx: AudioContext | null = null;
  private enabled = true;
  private noiseBuf: AudioBuffer | null = null;
  private userUnlocked = false;
  private listenersBound = false;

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
    };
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

  setEnabled(value: boolean): void {
    this.enabled = Boolean(value);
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
    src.connect(bp);
    bp.connect(g);
    g.connect(c.destination);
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
    src.connect(hp);
    hp.connect(ng);
    ng.connect(c.destination);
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
    og.connect(c.destination);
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
    src.connect(bp);
    bp.connect(g);
    g.connect(c.destination);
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
      osc.connect(lp);
      lp.connect(g);
      g.connect(c.destination);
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
    src.connect(bp);
    bp.connect(g);
    g.connect(c.destination);
    src.start(now);
    src.stop(now + 0.4);
  }
}

export const acoustics = new AcousticSynthesizer();
