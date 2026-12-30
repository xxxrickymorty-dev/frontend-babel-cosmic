// Zero-asset procedural Web Audio API ambient soundscape engine for all 20 Babel floors.
// Layers continuous atmospheric beds (ocean, wind, waterfall, city night, hall drone, train)
// with periodic spatial events (birdsong, seagulls, clock tower bells, train whistle, thunder, chimes).

type NoiseColor = 'pink' | 'brown' | 'white';

interface BedLayerConfig {
  noise?: NoiseColor;
  filterType?: BiquadFilterType;
  freq: number;
  q?: number;
  gain: number;
  lfoFreq?: number;
  lfoDepth?: number;
  oscType?: OscillatorType;
  detune?: number;
}

type EventKind =
  | 'bird'
  | 'seagull'
  | 'bell'
  | 'whistle'
  | 'thunder'
  | 'chime'
  | 'train_chug'
  | 'droplet'
  | 'radio_ping'
  | 'jazz_chord'
  | 'bamboo_knock';

interface EventConfig {
  kind: EventKind;
  minDelay: number;
  maxDelay: number;
  gain: number;
}

interface FloorSoundProfile {
  masterGain: number;
  beds: BedLayerConfig[];
  events: EventConfig[];
}

const FLOOR_PROFILES: Record<string, FloorSoundProfile> = {
  // 1F · 荷马 · 爱琴深海
  homer_sea: {
    masterGain: 0.52,
    beds: [
      { noise: 'brown', filterType: 'lowpass', freq: 340, q: 0.8, gain: 0.28, lfoFreq: 0.11, lfoDepth: 200 },
      { noise: 'pink', filterType: 'bandpass', freq: 620, q: 0.7, gain: 0.08, lfoFreq: 0.14, lfoDepth: 260 },
      { oscType: 'sine', freq: 65.41, gain: 0.04 },
    ],
    events: [{ kind: 'seagull', minDelay: 6, maxDelay: 14, gain: 0.04 }],
  },
  // 2F · 索福克勒斯 · 剧场
  sophocles_theater: {
    masterGain: 0.42,
    beds: [
      { noise: 'pink', filterType: 'bandpass', freq: 520, q: 0.9, gain: 0.085, lfoFreq: 0.09, lfoDepth: 180 },
      { noise: 'brown', filterType: 'lowpass', freq: 200, q: 0.6, gain: 0.06 },
    ],
    events: [{ kind: 'bird', minDelay: 3.5, maxDelay: 8.5, gain: 0.05 }],
  },
  // 3F · 李白 · 蜀道云山
  libai_mountains: {
    masterGain: 0.48,
    beds: [
      { noise: 'pink', filterType: 'bandpass', freq: 1100, q: 0.55, gain: 0.16, lfoFreq: 0.12, lfoDepth: 220 },
      { noise: 'brown', filterType: 'lowpass', freq: 420, q: 0.7, gain: 0.14, lfoFreq: 0.07, lfoDepth: 110 },
    ],
    events: [
      { kind: 'bird', minDelay: 4.5, maxDelay: 10, gain: 0.045 },
      { kind: 'chime', minDelay: 8, maxDelay: 16, gain: 0.03 },
    ],
  },
  // 4F · 但丁 · 九重神曲
  dante_paradiso: {
    masterGain: 0.45,
    beds: [
      { oscType: 'sine', freq: 110.0, gain: 0.055, lfoFreq: 0.08, lfoDepth: 2 },
      { oscType: 'triangle', freq: 164.81, gain: 0.028 },
      { oscType: 'sine', freq: 220.0, gain: 0.022, detune: 4 },
      { noise: 'brown', filterType: 'lowpass', freq: 180, q: 0.5, gain: 0.06 },
    ],
    events: [{ kind: 'bell', minDelay: 10, maxDelay: 20, gain: 0.055 }],
  },
  // 5F · 松尾芭蕉 · 浮世道
  basho_ukiyoe: {
    masterGain: 0.46,
    beds: [
      { noise: 'brown', filterType: 'lowpass', freq: 380, q: 0.8, gain: 0.18, lfoFreq: 0.15, lfoDepth: 180 },
      { noise: 'pink', filterType: 'bandpass', freq: 880, q: 1.1, gain: 0.06, lfoFreq: 0.11, lfoDepth: 280 },
    ],
    events: [
      { kind: 'bamboo_knock', minDelay: 5, maxDelay: 11, gain: 0.06 },
      { kind: 'bird', minDelay: 6, maxDelay: 13, gain: 0.04 },
    ],
  },
  // 6F · 莎士比亚 · 环球幕
  shakespeare_globe: {
    masterGain: 0.42,
    beds: [
      { noise: 'brown', filterType: 'lowpass', freq: 260, q: 0.7, gain: 0.12, lfoFreq: 0.08, lfoDepth: 70 },
      { noise: 'pink', filterType: 'bandpass', freq: 420, q: 1.2, gain: 0.055, lfoFreq: 0.12, lfoDepth: 120 },
      { oscType: 'sine', freq: 146.83, gain: 0.025 },
    ],
    events: [{ kind: 'chime', minDelay: 7, maxDelay: 14, gain: 0.032 }],
  },
  // 7F · 普鲁斯特 · 花园
  proust_garden: {
    masterGain: 0.46,
    beds: [
      { noise: 'pink', filterType: 'bandpass', freq: 740, q: 0.8, gain: 0.08, lfoFreq: 0.12, lfoDepth: 240 },
      { noise: 'brown', filterType: 'lowpass', freq: 310, q: 0.7, gain: 0.09, lfoFreq: 0.18, lfoDepth: 90 },
    ],
    events: [
      { kind: 'bird', minDelay: 2.0, maxDelay: 5.5, gain: 0.065 },
      { kind: 'droplet', minDelay: 4.0, maxDelay: 9.0, gain: 0.04 },
    ],
  },
  // 8F · 雨果 · 暴风海岬
  hugo_storm: {
    masterGain: 0.56,
    beds: [
      { noise: 'brown', filterType: 'lowpass', freq: 460, q: 0.9, gain: 0.3, lfoFreq: 0.16, lfoDepth: 260 },
      { noise: 'pink', filterType: 'bandpass', freq: 680, q: 1.4, gain: 0.13, lfoFreq: 0.22, lfoDepth: 340 },
    ],
    events: [
      { kind: 'thunder', minDelay: 8, maxDelay: 17, gain: 0.22 },
      { kind: 'seagull', minDelay: 9, maxDelay: 18, gain: 0.038 },
    ],
  },
  // 9F · 狄更斯 · 雾都钟楼
  dickens_london: {
    masterGain: 0.5,
    beds: [
      { noise: 'brown', filterType: 'lowpass', freq: 240, q: 0.7, gain: 0.18, lfoFreq: 0.07, lfoDepth: 60 },
      { noise: 'pink', filterType: 'bandpass', freq: 380, q: 1.1, gain: 0.065, lfoFreq: 0.11, lfoDepth: 110 },
      { oscType: 'sine', freq: 98.0, gain: 0.03 },
    ],
    events: [{ kind: 'bell', minDelay: 6.5, maxDelay: 12.5, gain: 0.11 }],
  },
  // 10F · 托尔斯泰 · 冬铁道
  tolstoy_winter: {
    masterGain: 0.54,
    beds: [
      { noise: 'pink', filterType: 'bandpass', freq: 620, q: 1.8, gain: 0.11, lfoFreq: 0.13, lfoDepth: 280 },
      { noise: 'brown', filterType: 'lowpass', freq: 290, q: 0.8, gain: 0.13 },
    ],
    events: [
      { kind: 'train_chug', minDelay: 0.85, maxDelay: 1.05, gain: 0.11 },
      { kind: 'whistle', minDelay: 9, maxDelay: 17, gain: 0.085 },
    ],
  },
  // 11F · 马尔克斯 · 马孔多
  marquez_macondo: {
    masterGain: 0.46,
    beds: [
      { noise: 'pink', filterType: 'bandpass', freq: 3400, q: 2.2, gain: 0.025, lfoFreq: 0.28, lfoDepth: 420 },
      { noise: 'brown', filterType: 'lowpass', freq: 360, q: 0.7, gain: 0.1, lfoFreq: 0.11, lfoDepth: 90 },
    ],
    events: [
      { kind: 'bird', minDelay: 2.8, maxDelay: 6.8, gain: 0.055 },
      { kind: 'chime', minDelay: 6, maxDelay: 13, gain: 0.03 },
    ],
  },
  // 12F · 菲茨杰拉德 · 绿光（城市夜晚 + 海湾）
  fitzgerald_deco: {
    masterGain: 0.5,
    beds: [
      { noise: 'brown', filterType: 'lowpass', freq: 220, q: 0.7, gain: 0.21, lfoFreq: 0.08, lfoDepth: 75 },
      { noise: 'pink', filterType: 'bandpass', freq: 340, q: 1.0, gain: 0.075, lfoFreq: 0.14, lfoDepth: 90 },
      { oscType: 'sine', freq: 73.42, gain: 0.035 },
    ],
    events: [
      { kind: 'jazz_chord', minDelay: 6.5, maxDelay: 12.5, gain: 0.055 },
      { kind: 'droplet', minDelay: 3.5, maxDelay: 8, gain: 0.03 },
    ],
  },
  // 13F · 圣埃克苏佩里 · 玫瑰
  little_prince_b612: {
    masterGain: 0.42,
    beds: [
      { noise: 'pink', filterType: 'bandpass', freq: 880, q: 1.6, gain: 0.055, lfoFreq: 0.09, lfoDepth: 220 },
      { oscType: 'sine', freq: 196.0, gain: 0.025, lfoFreq: 0.12, lfoDepth: 3 },
    ],
    events: [{ kind: 'chime', minDelay: 4.5, maxDelay: 9.5, gain: 0.042 }],
  },
  // 14F · 凡尔纳 · 飞向月球
  verne_lunar: {
    masterGain: 0.44,
    beds: [
      { oscType: 'sine', freq: 55.0, gain: 0.065, lfoFreq: 0.06, lfoDepth: 2 },
      { noise: 'brown', filterType: 'lowpass', freq: 150, q: 0.5, gain: 0.09 },
    ],
    events: [{ kind: 'radio_ping', minDelay: 5.5, maxDelay: 11.5, gain: 0.048 }],
  },
  // 15F · 阿西莫夫 · 银河基地
  asimov_foundation: {
    masterGain: 0.44,
    beds: [
      { oscType: 'sine', freq: 82.41, gain: 0.055 },
      { oscType: 'triangle', freq: 123.47, gain: 0.022, detune: 3 },
      { noise: 'pink', filterType: 'lowpass', freq: 300, q: 0.6, gain: 0.055 },
    ],
    events: [{ kind: 'radio_ping', minDelay: 6, maxDelay: 13, gain: 0.036 }],
  },
  // 16F · 刘慈欣 · 三体水滴
  liucixin_threebody: {
    masterGain: 0.48,
    beds: [
      { oscType: 'sine', freq: 48.99, gain: 0.085, lfoFreq: 0.05, lfoDepth: 2.5 },
      { oscType: 'sine', freq: 98.0, gain: 0.04, detune: -5 },
      { noise: 'brown', filterType: 'lowpass', freq: 140, q: 0.8, gain: 0.1 },
    ],
    events: [{ kind: 'chime', minDelay: 9, maxDelay: 18, gain: 0.038 }],
  },
  // 17F · 卡夫卡 · 城堡迷宫
  kafka_castle: {
    masterGain: 0.46,
    beds: [
      { noise: 'pink', filterType: 'bandpass', freq: 440, q: 2.0, gain: 0.085, lfoFreq: 0.11, lfoDepth: 160 },
      { oscType: 'sine', freq: 77.78, gain: 0.045 },
    ],
    events: [{ kind: 'bell', minDelay: 9, maxDelay: 17, gain: 0.06 }],
  },
  // 18F · 加缪 · 荒诞灯塔
  camus_lighthouse: {
    masterGain: 0.5,
    beds: [
      { noise: 'brown', filterType: 'lowpass', freq: 420, q: 0.8, gain: 0.24, lfoFreq: 0.13, lfoDepth: 210 },
      { noise: 'pink', filterType: 'bandpass', freq: 720, q: 0.9, gain: 0.1, lfoFreq: 0.1, lfoDepth: 240 },
    ],
    events: [{ kind: 'seagull', minDelay: 4.5, maxDelay: 10, gain: 0.055 }],
  },
  // 19F · 卡尔维诺 · 宇宙奇趣
  calvino_cosmicomics: {
    masterGain: 0.44,
    beds: [
      { oscType: 'sine', freq: 130.81, gain: 0.035, lfoFreq: 0.1, lfoDepth: 4 },
      { noise: 'pink', filterType: 'bandpass', freq: 950, q: 1.4, gain: 0.05, lfoFreq: 0.15, lfoDepth: 260 },
    ],
    events: [
      { kind: 'droplet', minDelay: 3.0, maxDelay: 7.0, gain: 0.045 },
      { kind: 'chime', minDelay: 6, maxDelay: 12, gain: 0.035 },
    ],
  },
  // 20F · 博尔赫斯 · 巴别穹顶
  borges_sanctuary: {
    masterGain: 0.46,
    beds: [
      { oscType: 'sine', freq: 110.0, gain: 0.048 },
      { oscType: 'sine', freq: 164.81, gain: 0.03, detune: 3 },
      { oscType: 'triangle', freq: 220.0, gain: 0.018 },
      { noise: 'brown', filterType: 'lowpass', freq: 190, q: 0.5, gain: 0.055 },
    ],
    events: [{ kind: 'bell', minDelay: 11, maxDelay: 22, gain: 0.05 }],
  },
};

class AmbientSoundscapeEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private noiseBuffers: Record<NoiseColor, AudioBuffer> | null = null;
  private enabled = true;
  private currentBiomeId: string | null = null;
  private activeBedGain: GainNode | null = null;
  private activeStoppers: Array<() => void> = [];
  private activeTimers: number[] = [];
  private unlockBound = false;
  private unlocked = false;

  private bindUnlock(): void {
    if (this.unlockBound || typeof window === 'undefined') return;
    this.unlockBound = true;
    const onGesture = () => {
      this.unlocked = true;
      window.removeEventListener('pointerdown', onGesture, true);
      window.removeEventListener('keydown', onGesture, true);
      window.removeEventListener('touchend', onGesture, true);
      this.unlockBound = false;
      if (this.enabled && this.currentBiomeId) {
        this.startBiome(this.currentBiomeId);
      }
    };
    window.addEventListener('pointerdown', onGesture, { capture: true, passive: true });
    window.addEventListener('keydown', onGesture, { capture: true, passive: true });
    window.addEventListener('touchend', onGesture, { capture: true, passive: true });
  }

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    this.bindUnlock();
    if (!this.unlocked) {
      const ua = (navigator as unknown as { userActivation?: { hasBeenActive?: boolean } }).userActivation;
      if (ua?.hasBeenActive) this.unlocked = true;
      else return null;
    }
    try {
      if (!this.ctx) {
        const AC =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
        if (!AC) return null;
        this.ctx = new AC();
        this.masterGain = this.ctx.createGain();
        this.masterGain.gain.setValueAtTime(this.enabled ? 1.0 : 0.0, this.ctx.currentTime);
        this.masterGain.connect(this.ctx.destination);
        this.buildNoiseBuffers(this.ctx);
      }
      if (this.ctx.state === 'suspended') {
        const p = this.ctx.resume();
        if (p && typeof p.catch === 'function') p.catch(() => {});
      }
      return this.ctx;
    } catch {
      return null;
    }
  }

  private buildNoiseBuffers(ctx: AudioContext): void {
    const len = Math.floor(ctx.sampleRate * 3.0);
    const white = ctx.createBuffer(1, len, ctx.sampleRate);
    const pink = ctx.createBuffer(1, len, ctx.sampleRate);
    const brown = ctx.createBuffer(1, len, ctx.sampleRate);

    const w = white.getChannelData(0);
    const p = pink.getChannelData(0);
    const b = brown.getChannelData(0);

    let b0 = 0, b1 = 0, b2 = 0, lastBrown = 0;
    for (let i = 0; i < len; i++) {
      const r = Math.random() * 2 - 1;
      w[i] = r;
      b0 = 0.997 * b0 + r * 0.029;
      b1 = 0.985 * b1 + r * 0.032;
      b2 = 0.950 * b2 + r * 0.048;
      p[i] = (b0 + b1 + b2 + r * 0.02) * 0.7;
      lastBrown = (lastBrown + 0.02 * r) / 1.02;
      b[i] = Math.max(-1, Math.min(1, lastBrown * 3.2));
    }
    this.noiseBuffers = { white, pink, brown };
  }

  setEnabled(enabled: boolean): void {
    this.enabled = Boolean(enabled);
    if (this.ctx && this.masterGain) {
      const now = this.ctx.currentTime;
      this.masterGain.gain.cancelScheduledValues(now);
      this.masterGain.gain.setValueAtTime(Math.max(0.0001, this.masterGain.gain.value), now);
      this.masterGain.gain.linearRampToValueAtTime(this.enabled ? 1.0 : 0.0, now + 0.25);
    }
    if (this.enabled && this.currentBiomeId && this.activeStoppers.length === 0) {
      this.startBiome(this.currentBiomeId);
    } else if (!this.enabled) {
      this.clearTimers();
    } else if (this.enabled && this.currentBiomeId && this.activeTimers.length === 0) {
      const profile = FLOOR_PROFILES[this.currentBiomeId];
      const ctx = this.ensureContext();
      if (profile && ctx && this.activeBedGain) {
        this.scheduleEvents(ctx, this.activeBedGain, profile.events);
      }
    }
  }

  setBiome(biomeId: string): void {
    if (this.currentBiomeId === biomeId && this.activeStoppers.length > 0) return;
    this.currentBiomeId = biomeId;
    if (!this.enabled) return;
    this.startBiome(biomeId);
  }

  private clearTimers(): void {
    for (const id of this.activeTimers) {
      window.clearTimeout(id);
    }
    this.activeTimers = [];
  }

  private stopCurrentBeds(): void {
    this.clearTimers();
    const prevGain = this.activeBedGain;
    const prevStoppers = this.activeStoppers;
    this.activeBedGain = null;
    this.activeStoppers = [];

    if (prevGain && this.ctx) {
      const now = this.ctx.currentTime;
      try {
        prevGain.gain.cancelScheduledValues(now);
        prevGain.gain.setValueAtTime(Math.max(0.0001, prevGain.gain.value), now);
        prevGain.gain.linearRampToValueAtTime(0.0001, now + 0.9);
      } catch {
        // Ignore fade errors
      }
      window.setTimeout(() => {
        for (const fn of prevStoppers) fn();
        try {
          prevGain.disconnect();
        } catch {
          // Ignore
        }
      }, 1000);
    } else {
      for (const fn of prevStoppers) fn();
    }
  }

  private startBiome(biomeId: string): void {
    const profile = FLOOR_PROFILES[biomeId];
    if (!profile) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain || !this.noiseBuffers) return;

    this.stopCurrentBeds();

    const now = ctx.currentTime;
    const bedGain = ctx.createGain();
    bedGain.gain.setValueAtTime(0.0001, now);
    bedGain.gain.linearRampToValueAtTime(profile.masterGain, now + 1.1);
    bedGain.connect(this.masterGain);
    this.activeBedGain = bedGain;

    for (const bed of profile.beds) {
      const g = ctx.createGain();
      g.gain.setValueAtTime(bed.gain, now);
      g.connect(bedGain);

      if (bed.noise) {
        const src = ctx.createBufferSource();
        src.buffer = this.noiseBuffers[bed.noise];
        src.loop = true;

        const filter = ctx.createBiquadFilter();
        filter.type = bed.filterType ?? 'lowpass';
        filter.frequency.setValueAtTime(bed.freq, now);
        filter.Q.setValueAtTime(bed.q ?? 0.8, now);

        src.connect(filter);
        filter.connect(g);
        src.start(now);

        const stopFns: Array<() => void> = [() => {
          try { src.stop(); src.disconnect(); } catch {}
          try { filter.disconnect(); } catch {}
          try { g.disconnect(); } catch {}
        }];

        if (bed.lfoFreq && bed.lfoDepth) {
          const lfo = ctx.createOscillator();
          lfo.type = 'sine';
          lfo.frequency.setValueAtTime(bed.lfoFreq, now);
          const lfoGain = ctx.createGain();
          lfoGain.gain.setValueAtTime(bed.lfoDepth, now);
          lfo.connect(lfoGain);
          lfoGain.connect(filter.frequency);
          lfo.start(now);
          stopFns.push(() => {
            try { lfo.stop(); lfo.disconnect(); lfoGain.disconnect(); } catch {}
          });
        }
        this.activeStoppers.push(...stopFns);
      } else if (bed.oscType) {
        const osc = ctx.createOscillator();
        osc.type = bed.oscType;
        osc.frequency.setValueAtTime(bed.freq, now);
        if (bed.detune) osc.detune.setValueAtTime(bed.detune, now);
        osc.connect(g);
        osc.start(now);

        const stopFns: Array<() => void> = [() => {
          try { osc.stop(); osc.disconnect(); } catch {}
          try { g.disconnect(); } catch {}
        }];

        if (bed.lfoFreq && bed.lfoDepth) {
          const lfo = ctx.createOscillator();
          lfo.type = 'sine';
          lfo.frequency.setValueAtTime(bed.lfoFreq, now);
          const lfoGain = ctx.createGain();
          lfoGain.gain.setValueAtTime(bed.lfoDepth, now);
          lfo.connect(lfoGain);
          lfoGain.connect(osc.frequency);
          lfo.start(now);
          stopFns.push(() => {
            try { lfo.stop(); lfo.disconnect(); lfoGain.disconnect(); } catch {}
          });
        }
        this.activeStoppers.push(...stopFns);
      }
    }

    this.scheduleEvents(ctx, bedGain, profile.events);
  }

  private scheduleEvents(ctx: AudioContext, dest: AudioNode, events: EventConfig[]): void {
    for (const ev of events) {
      const fire = () => {
        if (!this.enabled || this.activeBedGain !== dest || ctx.state !== 'running') return;
        this.playEvent(ctx, dest, ev.kind, ev.gain);
        const delayMs = (ev.minDelay + Math.random() * (ev.maxDelay - ev.minDelay)) * 1000;
        const tid = window.setTimeout(fire, delayMs);
        this.activeTimers.push(tid);
      };
      const initialMs =
        ev.kind === 'train_chug'
          ? 250
          : (0.8 + Math.random() * (ev.minDelay * 0.65)) * 1000;
      const tid = window.setTimeout(fire, initialMs);
      this.activeTimers.push(tid);
    }
  }

  private playEvent(ctx: AudioContext, dest: AudioNode, kind: EventKind, gainVal: number): void {
    const now = ctx.currentTime;

    switch (kind) {
      case 'bird': {
        const notes = 2 + Math.floor(Math.random() * 2);
        const base = 1850 + Math.random() * 1400;
        for (let i = 0; i < notes; i++) {
          const t = now + i * 0.12 + Math.random() * 0.04;
          const osc = ctx.createOscillator();
          osc.type = 'sine';
          const f0 = base * (0.9 + Math.random() * 0.25);
          osc.frequency.setValueAtTime(f0, t);
          osc.frequency.exponentialRampToValueAtTime(f0 * (1.28 + Math.random() * 0.22), t + 0.055);
          osc.frequency.exponentialRampToValueAtTime(f0 * 0.85, t + 0.11);
          const g = ctx.createGain();
          g.gain.setValueAtTime(0.0001, t);
          g.gain.linearRampToValueAtTime(gainVal, t + 0.015);
          g.gain.exponentialRampToValueAtTime(0.0001, t + 0.12);
          osc.connect(g);
          g.connect(dest);
          osc.start(t);
          osc.stop(t + 0.13);
        }
        break;
      }
      case 'seagull': {
        const osc = ctx.createOscillator();
        osc.type = 'triangle';
        const f0 = 1500 + Math.random() * 350;
        osc.frequency.setValueAtTime(f0 * 0.8, now);
        osc.frequency.exponentialRampToValueAtTime(f0 * 1.25, now + 0.22);
        osc.frequency.exponentialRampToValueAtTime(f0 * 0.72, now + 0.65);
        const bp = ctx.createBiquadFilter();
        bp.type = 'bandpass';
        bp.frequency.setValueAtTime(1600, now);
        bp.Q.setValueAtTime(2.5, now);
        const g = ctx.createGain();
        g.gain.setValueAtTime(0.0001, now);
        g.gain.linearRampToValueAtTime(gainVal, now + 0.08);
        g.gain.exponentialRampToValueAtTime(0.0001, now + 0.7);
        osc.connect(bp);
        bp.connect(g);
        g.connect(dest);
        osc.start(now);
        osc.stop(now + 0.74);
        break;
      }
      case 'bell': {
        const root = 196 + Math.random() * 12;
        [
          { mult: 1.0, g: 1.0, d: 3.4 },
          { mult: 2.0, g: 0.55, d: 2.6 },
          { mult: 2.4, g: 0.35, d: 2.1 },
          { mult: 3.0, g: 0.25, d: 1.7 },
        ].forEach((p) => {
          const osc = ctx.createOscillator();
          osc.type = 'sine';
          osc.frequency.setValueAtTime(root * p.mult, now);
          const g = ctx.createGain();
          g.gain.setValueAtTime(0.0001, now);
          g.gain.linearRampToValueAtTime(gainVal * p.g, now + 0.015);
          g.gain.exponentialRampToValueAtTime(0.0001, now + p.d);
          osc.connect(g);
          g.connect(dest);
          osc.start(now);
          osc.stop(now + p.d + 0.05);
        });
        break;
      }
      case 'train_chug': {
        if (!this.noiseBuffers) return;
        [0, 0.22].forEach((offset, idx) => {
          const t = now + offset;
          const src = ctx.createBufferSource();
          src.buffer = this.noiseBuffers!.brown;
          const bp = ctx.createBiquadFilter();
          bp.type = 'bandpass';
          bp.frequency.setValueAtTime(idx === 0 ? 190 : 145, t);
          bp.Q.setValueAtTime(1.6, t);
          const g = ctx.createGain();
          g.gain.setValueAtTime(0.0001, t);
          g.gain.linearRampToValueAtTime(gainVal * (idx === 0 ? 1 : 0.72), t + 0.02);
          g.gain.exponentialRampToValueAtTime(0.0001, t + 0.17);
          src.connect(bp);
          bp.connect(g);
          g.connect(dest);
          src.start(t);
          src.stop(t + 0.18);
        });
        break;
      }
      case 'whistle': {
        [311.13, 392.0, 466.16].forEach((f) => {
          const osc = ctx.createOscillator();
          osc.type = 'sawtooth';
          osc.frequency.setValueAtTime(f * 0.99, now);
          osc.frequency.linearRampToValueAtTime(f, now + 0.12);
          osc.frequency.linearRampToValueAtTime(f * 0.97, now + 1.8);
          const lp = ctx.createBiquadFilter();
          lp.type = 'lowpass';
          lp.frequency.setValueAtTime(920, now);
          const g = ctx.createGain();
          g.gain.setValueAtTime(0.0001, now);
          g.gain.linearRampToValueAtTime(gainVal * 0.42, now + 0.22);
          g.gain.setValueAtTime(gainVal * 0.36, now + 1.2);
          g.gain.exponentialRampToValueAtTime(0.0001, now + 1.9);
          osc.connect(lp);
          lp.connect(g);
          g.connect(dest);
          osc.start(now);
          osc.stop(now + 1.95);
        });
        break;
      }
      case 'thunder': {
        if (!this.noiseBuffers) return;
        const src = ctx.createBufferSource();
        src.buffer = this.noiseBuffers.brown;
        const lp = ctx.createBiquadFilter();
        lp.type = 'lowpass';
        lp.frequency.setValueAtTime(160, now);
        lp.frequency.exponentialRampToValueAtTime(65, now + 2.6);
        const g = ctx.createGain();
        g.gain.setValueAtTime(0.0001, now);
        g.gain.linearRampToValueAtTime(gainVal, now + 0.14);
        g.gain.exponentialRampToValueAtTime(0.0001, now + 2.8);
        src.connect(lp);
        lp.connect(g);
        g.connect(dest);
        src.start(now);
        src.stop(now + 2.9);
        break;
      }
      case 'bamboo_knock': {
        const osc = ctx.createOscillator();
        osc.type = 'sine';
        const f = 520 + Math.random() * 140;
        osc.frequency.setValueAtTime(f, now);
        osc.frequency.exponentialRampToValueAtTime(f * 0.72, now + 0.08);
        const g = ctx.createGain();
        g.gain.setValueAtTime(0.0001, now);
        g.gain.linearRampToValueAtTime(gainVal, now + 0.006);
        g.gain.exponentialRampToValueAtTime(0.0001, now + 0.14);
        osc.connect(g);
        g.connect(dest);
        osc.start(now);
        osc.stop(now + 0.16);
        break;
      }
      case 'chime': {
        const scale = [523.25, 587.33, 659.25, 783.99, 880.0];
        const f = scale[Math.floor(Math.random() * scale.length)];
        const osc = ctx.createOscillator();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(f, now);
        const g = ctx.createGain();
        g.gain.setValueAtTime(0.0001, now);
        g.gain.linearRampToValueAtTime(gainVal, now + 0.02);
        g.gain.exponentialRampToValueAtTime(0.0001, now + 1.8);
        osc.connect(g);
        g.connect(dest);
        osc.start(now);
        osc.stop(now + 1.85);
        break;
      }
      case 'droplet': {
        const osc = ctx.createOscillator();
        osc.type = 'sine';
        const f = 920 + Math.random() * 520;
        osc.frequency.setValueAtTime(f * 0.85, now);
        osc.frequency.exponentialRampToValueAtTime(f * 1.4, now + 0.075);
        const g = ctx.createGain();
        g.gain.setValueAtTime(0.0001, now);
        g.gain.linearRampToValueAtTime(gainVal, now + 0.01);
        g.gain.exponentialRampToValueAtTime(0.0001, now + 0.14);
        osc.connect(g);
        g.connect(dest);
        osc.start(now);
        osc.stop(now + 0.16);
        break;
      }
      case 'radio_ping': {
        const osc = ctx.createOscillator();
        osc.type = 'sine';
        const f = 880 + Math.random() * 440;
        osc.frequency.setValueAtTime(f, now);
        const g = ctx.createGain();
        g.gain.setValueAtTime(0.0001, now);
        g.gain.linearRampToValueAtTime(gainVal, now + 0.012);
        g.gain.exponentialRampToValueAtTime(0.0001, now + 0.45);
        osc.connect(g);
        g.connect(dest);
        osc.start(now);
        osc.stop(now + 0.48);
        break;
      }
      case 'jazz_chord': {
        [220.0, 261.63, 329.63, 392.0, 493.88].forEach((f, idx) => {
          const osc = ctx.createOscillator();
          osc.type = 'triangle';
          osc.frequency.setValueAtTime(f, now + idx * 0.04);
          const lp = ctx.createBiquadFilter();
          lp.type = 'lowpass';
          lp.frequency.setValueAtTime(680, now);
          const g = ctx.createGain();
          g.gain.setValueAtTime(0.0001, now + idx * 0.04);
          g.gain.linearRampToValueAtTime(gainVal * 0.25, now + idx * 0.04 + 0.08);
          g.gain.exponentialRampToValueAtTime(0.0001, now + 2.4);
          osc.connect(lp);
          lp.connect(g);
          g.connect(dest);
          osc.start(now + idx * 0.04);
          osc.stop(now + 2.5);
        });
        break;
      }
    }
  }

  dispose(): void {
    this.stopCurrentBeds();
    if (this.ctx) {
      const ctx = this.ctx;
      this.ctx = null;
      this.masterGain = null;
      this.noiseBuffers = null;
      try {
        const p = ctx.close();
        if (p && typeof p.catch === 'function') p.catch(() => {});
      } catch {}
    }
  }
}

export const ambientSoundscape = new AmbientSoundscapeEngine();
