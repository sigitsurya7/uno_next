'use client';

import { settingsStore } from '@/store/appStores';

/**
 * Web Audio SFX + procedural lounge music (ported from the original AudioEngine).
 * Fix D14: the music loop only runs while it is audible and is torn down by `dispose()`.
 */
export type SfxKind =
  | 'click' | 'deal' | 'play' | 'draw' | 'action' | 'penalty' | 'uno' | 'victory' | 'defeat' | 'error' | 'emote';

const CHORDS = [
  [261.63, 329.63, 392.0],
  [220.0, 261.63, 329.63],
  [174.61, 220.0, 261.63],
  [196.0, 246.94, 293.66]
];

class AudioService {
  private ctx: AudioContext | null = null;
  private musicTimer: ReturnType<typeof setInterval> | null = null;
  private musicStep = 0;
  private unsubscribe: (() => void) | null = null;

  init(): void {
    if (this.unsubscribe || typeof window === 'undefined') return;
    this.unsubscribe = settingsStore.subscribe(() => this.syncMusic());
    this.syncMusic();
  }

  /** Must be called from a user gesture at least once (autoplay policy). */
  unlock(): void {
    this.ensureCtx();
    this.syncMusic();
  }

  private ensureCtx(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (this.ctx) {
      if (this.ctx.state === 'suspended') void this.ctx.resume().catch(() => undefined);
      return this.ctx;
    }
    try {
      const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!Ctx) return null;
      this.ctx = new Ctx();
      return this.ctx;
    } catch {
      return null;
    }
  }

  private volume(channel: 'sfx' | 'music'): number {
    const s = settingsStore.getState();
    if (s.muted) return 0;
    return Math.max(0, Math.min(1, s.masterVolume * (channel === 'music' ? s.musicVolume : s.sfxVolume)));
  }

  private tone(freq: number, dur = 0.12, type: OscillatorType = 'sine', gainScale = 0.25, delay = 0, channel: 'sfx' | 'music' = 'sfx'): void {
    const vol = this.volume(channel) * gainScale;
    if (vol <= 0.001) return;
    const ctx = channel === 'music' ? this.ctx : this.ensureCtx();
    if (!ctx || ctx.state !== 'running') return;
    try {
      const now = ctx.currentTime + delay;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, now);
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.exponentialRampToValueAtTime(vol, now + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + dur);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + dur + 0.02);
    } catch { /* ignore */ }
  }

  play(kind: SfxKind): void {
    switch (kind) {
      case 'click': this.tone(520, 0.05, 'triangle', 0.16); break;
      case 'deal': this.tone(330 + Math.random() * 60, 0.055, 'triangle', 0.14); break;
      case 'play': this.tone(440, 0.07, 'sine', 0.22); this.tone(660, 0.09, 'triangle', 0.16, 0.04); break;
      case 'draw': this.tone(290, 0.08, 'sine', 0.18); break;
      case 'action': this.tone(523.25, 0.09, 'triangle', 0.22); this.tone(783.99, 0.14, 'triangle', 0.2, 0.06); break;
      case 'penalty': this.tone(220, 0.12, 'sawtooth', 0.16); this.tone(175, 0.16, 'sawtooth', 0.15, 0.09); break;
      case 'uno':
        this.tone(587.33, 0.1, 'triangle', 0.28);
        this.tone(880, 0.12, 'triangle', 0.28, 0.08);
        this.tone(1174.66, 0.22, 'sine', 0.3, 0.16);
        break;
      case 'victory': [523.25, 659.25, 783.99, 1046.5].forEach((n, i) => this.tone(n, 0.22, 'triangle', 0.24, i * 0.1)); break;
      case 'defeat': [392, 349.23, 311.13, 261.63].forEach((n, i) => this.tone(n, 0.24, 'sine', 0.2, i * 0.12)); break;
      case 'error': this.tone(160, 0.11, 'square', 0.16); break;
      case 'emote': this.tone(587.33, 0.07, 'sine', 0.18); this.tone(880, 0.09, 'triangle', 0.14, 0.05); break;
    }
  }

  private syncMusic(): void {
    const audible = this.volume('music') > 0.005 && this.ctx !== null;
    if (!audible) {
      if (this.musicTimer) { clearInterval(this.musicTimer); this.musicTimer = null; }
      return;
    }
    if (this.musicTimer) return;
    this.musicTimer = setInterval(() => {
      if (!this.ctx || this.ctx.state !== 'running') return;
      const chord = CHORDS[this.musicStep % CHORDS.length];
      const note = chord[(this.musicStep >> 1) % chord.length];
      this.tone(note, 0.75, 'sine', 0.12, 0, 'music');
      this.musicStep++;
    }, 1150);
  }

  dispose(): void {
    if (this.musicTimer) clearInterval(this.musicTimer);
    this.musicTimer = null;
    this.unsubscribe?.();
    this.unsubscribe = null;
    void this.ctx?.close().catch(() => undefined);
    this.ctx = null;
  }
}

export const audio = new AudioService();
