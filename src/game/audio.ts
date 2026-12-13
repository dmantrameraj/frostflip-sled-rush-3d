class SoundSynth {
  private ctx: AudioContext | null = null;
  public muted = false;

  private ensureContext(): AudioContext | null {
    if (this.muted) return null;
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    return this.ctx;
  }

  private tone(
    freq: number,
    endFreq: number,
    duration: number,
    type: OscillatorType = 'sine',
    gainPeak = 0.14,
  ): void {
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (endFreq !== freq) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), now + duration);
    }

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(gainPeak, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  public playLaunch(powerPct: number): void {
    const base = 180 + powerPct * 2.4;
    this.tone(base, base * 2.1, 0.28, 'triangle', 0.18);
  }

  public playCoin(combo = 1): void {
    const pitch = Math.min(1450, 680 + combo * 75);
    this.tone(pitch, pitch * 1.32, 0.12, 'sine', 0.12);
  }

  public playRamp(): void {
    this.tone(240, 620, 0.22, 'sawtooth', 0.09);
  }

  public playJump(): void {
    this.tone(310, 720, 0.14, 'sine', 0.14);
  }

  public playFlip(): void {
    this.tone(420, 880, 0.16, 'triangle', 0.13);
  }

  public playPerfectLanding(): void {
    this.tone(523.25, 1046.5, 0.24, 'triangle', 0.16);
  }

  public playNearMiss(): void {
    this.tone(740, 1180, 0.14, 'sine', 0.14);
  }

  public playSmash(): void {
    this.tone(320, 120, 0.14, 'square', 0.11);
  }

  public playBoost(): void {
    this.tone(160, 480, 0.35, 'sawtooth', 0.13);
  }

  public playCrash(): void {
    this.tone(190, 48, 0.34, 'sawtooth', 0.2);
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
    if (this.ctx) {
      if (muted && this.ctx.state === 'running') {
        void this.ctx.suspend();
      } else if (!muted && this.ctx.state === 'suspended') {
        void this.ctx.resume();
      }
    }
  }

  public suspendIfRunning(): void {
    if (this.ctx && this.ctx.state === 'running') {
      void this.ctx.suspend();
    }
  }

  public playThunder(): void {
    this.tone(140, 38, 0.55, 'sawtooth', 0.14);
    setTimeout(() => {
      if (!this.muted) this.tone(95, 32, 0.45, 'triangle', 0.11);
    }, 90);
  }

  public playWin(): void {
    this.tone(523.25, 523.25, 0.14, 'triangle', 0.15);
    setTimeout(() => {
      if (!this.muted) this.tone(659.25, 659.25, 0.14, 'triangle', 0.15);
    }, 110);
    setTimeout(() => {
      if (!this.muted) this.tone(783.99, 1046.5, 0.32, 'triangle', 0.18);
    }, 220);
  }
}

export const sound = new SoundSynth();
