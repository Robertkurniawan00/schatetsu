// ============================================================================
// SCHATETSU — Web Audio API Sound Synthesizer
// All sounds procedurally generated – no external audio files
// ============================================================================

import {
  BGMTrack,
  SFXType,
  GameSettings,
  ElementType,
} from './types';

// ---------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------
let SAMPLE_RATE = 44100;

// Japanese pentatonic scale frequencies (D minor pentatonic base)
const PENTATONIC = [293.66, 329.63, 349.23, 440.0, 493.88]; // D4 E4 F4 A4 B4
const PENTATONIC_LOW = PENTATONIC.map(f => f / 2);
const PENTATONIC_HIGH = PENTATONIC.map(f => f * 2);

// ---------------------------------------------------------------------------
// AudioEngine Class
// ---------------------------------------------------------------------------
export class AudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private bgmGain: GainNode | null = null;
  private sfxGain: GainNode | null = null;

  private bgmNodes: AudioBufferSourceNode[] = [];
  private currentBGM: BGMTrack | null = null;
  private pendingBGM: BGMTrack | null = null;

  private bgmVolume = 0.35;
  private sfxVolume = 0.65;
  private bgmMuted = false;
  private initialized = false;
  private initPromise: Promise<void> | null = null;

  // BGM loop buffers (pre-generated)
  private bgmBuffers: Map<BGMTrack, AudioBuffer> = new Map();
  private sfxBuffers: Map<SFXType, AudioBuffer> = new Map();

  // ---------------------------------------------------------------------------
  // Initialization
  // ---------------------------------------------------------------------------
  async init(): Promise<void> {
    if (this.initialized) return;
    if (this.initPromise) return this.initPromise;

    this.initPromise = (async () => {
      try {
        const AC = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
        if (!AC) return;
        this.ctx = new AC();
        SAMPLE_RATE = this.ctx.sampleRate || 44100;

        this.masterGain = this.ctx.createGain();
        this.masterGain.gain.value = 1.0;
        this.masterGain.connect(this.ctx.destination);

        this.bgmGain = this.ctx.createGain();
        this.bgmGain.gain.value = this.bgmMuted ? 0 : this.bgmVolume;
        this.bgmGain.connect(this.masterGain);

        this.sfxGain = this.ctx.createGain();
        this.sfxGain.gain.value = this.sfxVolume;
        this.sfxGain.connect(this.masterGain);

        if (this.ctx.state === 'suspended') {
          this.ctx.resume().catch(() => {});
        }

        // Pre-generate all audio
        await this.generateAllBGM();
        await this.generateAllSFX();

        this.initialized = true;
        if (this.pendingBGM) {
          const track = this.pendingBGM;
          this.pendingBGM = null;
          this.playBGM(track);
        }
      } catch (e) {
        console.warn('AudioEngine: Web Audio API not available', e);
      } finally {
        this.initPromise = null;
      }
    })();
    return this.initPromise;
  }

  isRunning(): boolean {
    return this.initialized && Boolean(this.ctx) && this.ctx?.state === 'running';
  }

  ensureResumed(): void {
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().then(() => {
        if (this.pendingBGM && !this.bgmNodes.length) {
          const track = this.pendingBGM;
          this.pendingBGM = null;
          this.playBGM(track);
        }
      }).catch(() => {});
    }
  }

  // ---------------------------------------------------------------------------
  // Volume Control
  // ---------------------------------------------------------------------------
  updateSettings(settings: GameSettings): void {
    this.bgmVolume = settings.bgmVolume;
    this.sfxVolume = settings.sfxVolume;
    this.bgmMuted = Boolean(settings.bgmMuted);
    if (this.bgmGain) this.bgmGain.gain.value = this.bgmMuted ? 0 : this.bgmVolume;
    if (this.sfxGain) this.sfxGain.gain.value = this.sfxVolume;
  }

  setBGMVolume(v: number): void {
    this.bgmVolume = Math.max(0, Math.min(1, v));
    if (this.bgmGain) this.bgmGain.gain.value = this.bgmMuted ? 0 : this.bgmVolume;
  }

  setBGMMuted(muted: boolean): void {
    this.bgmMuted = muted;
    if (this.bgmGain) this.bgmGain.gain.value = this.bgmMuted ? 0 : this.bgmVolume;
  }

  isBGMMuted(): boolean {
    return this.bgmMuted;
  }

  setSFXVolume(v: number): void {
    this.sfxVolume = Math.max(0, Math.min(1, v));
    if (this.sfxGain) this.sfxGain.gain.value = this.sfxVolume;
  }

  playMatchStartAnnouncer(): void {
    // Punchy, non-robotic esports arena countdown (3 -> 2 -> 1 -> LET THE FIGHT BEGIN!)
    if (!this.ctx || !this.sfxGain || this.sfxVolume <= 0) return;
    this.ensureResumed();
    const now = this.ctx.currentTime;

    // 3 ascending filtered brass + taiko countdown hits (0s, 0.55s, 1.10s)
    const countPitches = [293.66, 329.63, 392.0]; // D4 -> E4 -> G4
    [0, 0.55, 1.1].forEach((offset, idx) => {
      const t0 = now + offset;
      // Taiko thump
      const drum = this.ctx!.createOscillator();
      const drumGain = this.ctx!.createGain();
      drum.type = 'sine';
      drum.frequency.setValueAtTime(145 + idx * 12, t0);
      drum.frequency.exponentialRampToValueAtTime(52, t0 + 0.16);
      drumGain.gain.setValueAtTime(0.001, t0);
      drumGain.gain.linearRampToValueAtTime(0.28, t0 + 0.01);
      drumGain.gain.exponentialRampToValueAtTime(0.001, t0 + 0.24);
      drum.connect(drumGain);
      drumGain.connect(this.sfxGain!);
      drum.start(t0);
      drum.stop(t0 + 0.26);

      // Filtered synth-brass stab
      const osc = this.ctx!.createOscillator();
      const filt = this.ctx!.createBiquadFilter();
      const g = this.ctx!.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(countPitches[idx], t0);
      filt.type = 'lowpass';
      filt.frequency.setValueAtTime(2100, t0);
      filt.frequency.exponentialRampToValueAtTime(650, t0 + 0.22);
      g.gain.setValueAtTime(0.001, t0);
      g.gain.linearRampToValueAtTime(0.14, t0 + 0.015);
      g.gain.exponentialRampToValueAtTime(0.001, t0 + 0.26);
      osc.connect(filt);
      filt.connect(g);
      g.connect(this.sfxGain!);
      osc.start(t0);
      osc.stop(t0 + 0.28);
    });

    // Explosive stadium drop + heroic fifth fanfare at 1.65s ("LET THE FIGHT BEGIN!")
    const goTime = now + 1.65;
    const drop = this.ctx.createOscillator();
    const dropGain = this.ctx.createGain();
    drop.type = 'triangle';
    drop.frequency.setValueAtTime(175, goTime);
    drop.frequency.exponentialRampToValueAtTime(44, goTime + 0.45);
    dropGain.gain.setValueAtTime(0.42, goTime);
    dropGain.gain.exponentialRampToValueAtTime(0.001, goTime + 0.55);
    drop.connect(dropGain);
    dropGain.connect(this.sfxGain);
    drop.start(goTime);
    drop.stop(goTime + 0.58);

    [293.66, 440.0, 587.33].forEach((freq, i) => {
      const horn = this.ctx!.createOscillator();
      const filt = this.ctx!.createBiquadFilter();
      const hg = this.ctx!.createGain();
      horn.type = 'sawtooth';
      horn.frequency.setValueAtTime(freq, goTime);
      horn.detune.setValueAtTime(i === 1 ? -6 : i === 2 ? 6 : 0, goTime);
      filt.type = 'lowpass';
      filt.frequency.setValueAtTime(3200, goTime);
      filt.frequency.exponentialRampToValueAtTime(1100, goTime + 0.65);
      hg.gain.setValueAtTime(0.001, goTime);
      hg.gain.linearRampToValueAtTime(0.11, goTime + 0.025);
      hg.gain.exponentialRampToValueAtTime(0.001, goTime + 0.72);
      horn.connect(filt);
      filt.connect(hg);
      hg.connect(this.sfxGain!);
      horn.start(goTime);
      horn.stop(goTime + 0.75);
    });
  }

  // ---------------------------------------------------------------------------
  // Buffer creation helpers
  // ---------------------------------------------------------------------------
  private createBuffer(duration: number, channels = 1): AudioBuffer {
    if (!this.ctx) throw new Error('AudioContext not initialized');
    return this.ctx.createBuffer(channels, Math.ceil(duration * SAMPLE_RATE), SAMPLE_RATE);
  }

  private sine(t: number, freq: number): number {
    return Math.sin(2 * Math.PI * freq * t);
  }

  private square(t: number, freq: number): number {
    return this.sine(t, freq) > 0 ? 1 : -1;
  }

  private triangle(t: number, freq: number): number {
    const phase = (t * freq) % 1;
    return 1 - 4 * Math.abs(phase - 0.5);
  }

  private noise(): number {
    return Math.random() * 2 - 1;
  }

  private envelope(t: number, attack: number, decay: number, sustain: number, release: number, duration: number): number {
    if (t < attack) return t / attack;
    if (t < attack + decay) return 1 - (1 - sustain) * ((t - attack) / decay);
    if (t < duration - release) return sustain;
    if (t < duration) return sustain * (1 - (t - (duration - release)) / release);
    return 0;
  }

  private lowPass(samples: Float32Array, cutoff: number): void {
    const rc = 1.0 / (cutoff * 2 * Math.PI);
    const dt = 1.0 / SAMPLE_RATE;
    const alpha = dt / (rc + dt);
    for (let i = 1; i < samples.length; i++) {
      samples[i] = samples[i - 1] + alpha * (samples[i] - samples[i - 1]);
    }
  }

  // ---------------------------------------------------------------------------
  // BGM Generation
  // ---------------------------------------------------------------------------
  private async generateAllBGM(): Promise<void> {
    this.bgmBuffers.set('title', this.generateTitleBGM());
    this.bgmBuffers.set('menu', this.generateMenuBGM());
    this.bgmBuffers.set('battle', this.generateBattleBGM());
    this.bgmBuffers.set('victory', this.generateVictoryBGM());
    this.bgmBuffers.set('dojo', this.generateDojoBGM());
  }

  private generateTitleBGM(): AudioBuffer {
    const duration = 16;
    const buffer = this.createBuffer(duration, 2);
    const left = buffer.getChannelData(0);
    const right = buffer.getChannelData(1);
    const len = left.length;

    // Serene warm lo-fi Japanese ambient chords & soft koto plucks
    const chords = [
      [PENTATONIC_LOW[0], PENTATONIC_LOW[2], PENTATONIC[0]],
      [PENTATONIC_LOW[1], PENTATONIC_LOW[3], PENTATONIC[1]],
      [PENTATONIC_LOW[2], PENTATONIC_LOW[4], PENTATONIC[2]],
      [PENTATONIC_LOW[0], PENTATONIC_LOW[3], PENTATONIC[4]],
    ];
    const pluckNotes = [4, -1, 2, 3, -1, 1, 0, -1, 2, -1, 4, 3, -1, 2, 0, -1];

    for (let i = 0; i < len; i++) {
      const t = i / SAMPLE_RATE;
      const bar = Math.floor(t / 4) % chords.length;
      const barPhase = (t % 4) / 4;
      const chordEnv = Math.sin(barPhase * Math.PI);

      let pad = 0;
      for (const f of chords[bar]) {
        pad += this.sine(t, f) * 0.045 * (0.65 + 0.35 * chordEnv);
      }

      const step = Math.floor(t * 2) % pluckNotes.length;
      const pIdx = pluckNotes[step];
      const pPhase = (t * 2) % 1;
      let koto = 0;
      if (pIdx >= 0) {
        const freq = PENTATONIC[pIdx];
        const env = Math.exp(-pPhase * 5.2);
        koto = (this.sine(t, freq) * 0.08 + this.sine(t, freq * 2) * 0.02) * env;
      }

      const sample = pad + koto;
      left[i] = sample + koto * 0.08;
      right[i] = sample - koto * 0.08;
    }

    this.lowPass(left, 1650);
    this.lowPass(right, 1650);
    return buffer;
  }

  private generateMenuBGM(): AudioBuffer {
    const duration = 12;
    const buffer = this.createBuffer(duration, 2);
    const left = buffer.getChannelData(0);
    const right = buffer.getChannelData(1);
    const len = left.length;

    const pattern = [0, 2, 4, -1, 3, 1, 2, -1, 0, 3, 4, -1];
    for (let i = 0; i < len; i++) {
      const t = i / SAMPLE_RATE;
      const step = Math.floor(t * 2) % pattern.length;
      const p = pattern[step];
      const phase = (t * 2) % 1;
      let pluck = 0;
      if (p >= 0) {
        const freq = PENTATONIC[p];
        const env = Math.exp(-phase * 5.5);
        pluck = (this.sine(t, freq) * 0.075 + this.triangle(t, freq * 2) * 0.015) * env;
      }

      const pad = this.sine(t, PENTATONIC_LOW[0]) * 0.035 + this.sine(t, PENTATONIC_LOW[2]) * 0.025;
      left[i] = pluck + pad;
      right[i] = pluck + pad;
    }

    this.lowPass(left, 1750);
    this.lowPass(right, 1750);
    return buffer;
  }

  private generateBattleBGM(): AudioBuffer {
    const bpm = 138; // Challenging high-adrenaline Cyber-Taiko combat pulse
    const beatDur = 60 / bpm;
    const totalBeats = 32; // Exact 8-bar seamless loop
    const duration = totalBeats * beatDur;
    const buffer = this.createBuffer(duration, 2);
    const left = buffer.getChannelData(0);
    const right = buffer.getChannelData(1);
    const len = left.length;

    // E Hirajoshi / Minor Pentatonic frequencies for intense samurai-synth tension
    const bassRoots = [
      82.41, 82.41, 82.41, 98.0, // Bar 1: E2 -> G2
      73.42, 73.42, 65.41, 73.42, // Bar 2: D2 -> C2 -> D2
      82.41, 82.41, 110.0, 98.0, // Bar 3: E2 -> A2 -> G2
      65.41, 65.41, 73.42, 92.5, // Bar 4: C2 -> D2 -> F#2 turnaround
    ];
    const leadNotes = [
      329.63, 0, 392.0, 440.0, 493.88, 0, 440.0, 392.0,
      329.63, 493.88, 523.25, 0, 493.88, 440.0, 392.0, 349.23,
      329.63, 0, 440.0, 493.88, 659.25, 0, 587.33, 523.25,
      493.88, 440.0, 392.0, 440.0, 493.88, 587.33, 659.25, 0,
    ];
    const chordRoots = [164.81, 146.83, 130.81, 146.83];

    for (let i = 0; i < len; i++) {
      const t = i / SAMPLE_RATE;
      const beat = t / beatDur;
      const bar = Math.floor(beat / 4) % 8;
      const barHalf = bar % 4;
      const sixteenthIdx = Math.floor(beat * 4);
      const sixteenthPhase = (beat * 4) % 1;
      const eighthIdx = Math.floor(beat * 2);
      const eighthPhase = (beat * 2) % 1;

      // 1. Punchy Taiko + Esports Kick (four-on-the-floor drive + bar-end syncopated double kick)
      let drums = 0;
      const isDoubleKickBar = bar === 3 || bar === 7;
      const kickTrigger =
        sixteenthIdx % 4 === 0 ||
        sixteenthIdx % 16 === 6 ||
        (isDoubleKickBar && sixteenthIdx % 16 === 14);
      if (kickTrigger) {
        const kp = sixteenthPhase * 0.25;
        const kEnv = Math.exp(-kp * 28);
        const kFreq = 46 + 110 * Math.exp(-kp * 46);
        drums += this.sine(t, kFreq) * kEnv * 0.34;
      }

      // Crisp Arena Snare on beats 2 & 4 + snare fill on bar 7 beat 4
      const snareHit =
        sixteenthIdx % 16 === 4 ||
        sixteenthIdx % 16 === 12 ||
        (bar === 7 && sixteenthIdx % 16 >= 13);
      if (snareHit) {
        const sp = sixteenthPhase;
        const body = this.sine(t, 185 - 60 * sp) * Math.exp(-sp * 11) * 0.14;
        const snap = this.noise() * Math.exp(-sp * 18) * 0.12;
        drums += body + snap;
      }

      // Driving 16th-note metallic hi-hat groove (offbeat open accent)
      const hatAccent = sixteenthIdx % 4 === 2 ? 0.055 : sixteenthIdx % 2 === 1 ? 0.032 : 0.014;
      const hatOsc = this.sine(t, 6400 + 900 * ((sixteenthIdx % 3) - 1));
      const hatNoise = (this.noise() * 0.75 + hatOsc * 0.25) * Math.exp(-sixteenthPhase * 20) * hatAccent;
      drums += hatNoise;

      // 2. Relentless 16th-note driving synth-bassline (octave gallop)
      const bassSlot = Math.floor(beat) % 4 + barHalf * 4;
      const baseBassF = bassRoots[bassSlot % bassRoots.length];
      const gallopMult = sixteenthIdx % 4 === 2 ? 2.0 : sixteenthIdx % 4 === 0 ? 0.5 : 1.0;
      const bassF = baseBassF * gallopMult;
      const bassEnv = Math.exp(-sixteenthPhase * 4.2);
      const bassRaw =
        this.triangle(t, bassF) * 0.16 +
        this.sine(t, bassF * 0.5) * 0.14 +
        Math.tanh(this.sine(t, bassF) * 2.2) * 0.05;
      const bass = bassRaw * bassEnv;

      // 3. Intense Japanese Hirajoshi Synth-Shamisen Lead Riff
      const noteFreq = leadNotes[eighthIdx % leadNotes.length];
      let lead = 0;
      if (noteFreq > 0) {
        const pEnv = Math.exp(-eighthPhase * 5.2);
        const harmonic = bar >= 4 ? 0.045 : 0.025;
        // Crisp plucked string + brass overtone
        const pluckCore =
          Math.tanh(this.triangle(t, noteFreq) * 1.9) * 0.085 +
          this.sine(t, noteFreq * 2.0) * harmonic +
          this.sine(t, noteFreq * 3.0) * 0.015;
        lead = pluckCore * pEnv;
      }

      // 4. Wide Battle Power-Chord Pad on bar downbeats for tension & depth
      const cFreq = chordRoots[bar % chordRoots.length];
      const barPos = (beat % 4) / 4;
      const padEnv = Math.exp(-barPos * 2.6);
      const padL = (this.triangle(t, cFreq) + this.sine(t, cFreq * 1.5)) * 0.032 * padEnv;
      const padR = (this.triangle(t, cFreq * 1.003) + this.sine(t, cFreq * 1.498)) * 0.032 * padEnv;

      left[i] = Math.tanh((drums + bass + lead * 0.92 + padL + hatNoise * 0.3) * 1.1) * 0.72;
      right[i] = Math.tanh((drums + bass + lead * 1.08 + padR - hatNoise * 0.3) * 1.1) * 0.72;
    }

    this.lowPass(left, 4400);
    this.lowPass(right, 4400);
    return buffer;
  }

  private generateVictoryBGM(): AudioBuffer {
    const duration = 8;
    const buffer = this.createBuffer(duration, 2);
    const left = buffer.getChannelData(0);
    const right = buffer.getChannelData(1);
    const len = left.length;

    const fanfare = [
      PENTATONIC[0], PENTATONIC[2], PENTATONIC[3], PENTATONIC[4],
      PENTATONIC_HIGH[0], PENTATONIC[4], PENTATONIC[2], PENTATONIC[0],
    ];

    for (let i = 0; i < len; i++) {
      const t = i / SAMPLE_RATE;
      const noteIdx = Math.min(Math.floor(t * 1.5), fanfare.length - 1);
      const freq = fanfare[noteIdx];
      const phase = (t * 1.5) % 1;
      const env = Math.exp(-phase * 2.8);

      const sample =
        (this.sine(t, freq) * 0.1 + this.sine(t, freq * 1.5) * 0.04) * env +
        this.sine(t, PENTATONIC_LOW[0]) * 0.04;

      left[i] = sample;
      right[i] = sample;
    }

    this.lowPass(left, 2200);
    this.lowPass(right, 2200);
    return buffer;
  }

  private generateDojoBGM(): AudioBuffer {
    const duration = 20;
    const buffer = this.createBuffer(duration, 2);
    const left = buffer.getChannelData(0);
    const right = buffer.getChannelData(1);
    const len = left.length;

    for (let i = 0; i < len; i++) {
      const t = i / SAMPLE_RATE;

      // Very calm ambient: slow melody with reverb-like tail
      const noteIdx = Math.floor(t * 0.8) % 10;
      const pattern = [0, 4, 2, 3, 1, 4, 0, 2, 3, 1];
      const freq = PENTATONIC[pattern[noteIdx]];
      const phase = (t * 0.8) % 1;
      const env = Math.exp(-phase * 2);

      // Koto-like sound
      let koto = this.sine(t, freq) * env * 0.1;
      koto += this.sine(t, freq * 2) * env * 0.03 * Math.exp(-phase * 4);
      koto += this.sine(t, freq * 3) * env * 0.01 * Math.exp(-phase * 6);

      // Ambient pad
      const pad = this.sine(t, PENTATONIC_LOW[0]) * 0.03 +
        this.sine(t, PENTATONIC_LOW[4] * 0.5) * 0.02;

      // Wind chime (occasional)
      let chime = 0;
      const chimePhase = (t * 0.3) % 1;
      if (chimePhase < 0.1) {
        chime = this.sine(t, 2000 + 500 * noteIdx) *
          Math.exp(-chimePhase * 30) * 0.04;
      }

      // Water drop (rare)
      let drop = 0;
      const dropPhase = (t * 0.15) % 1;
      if (dropPhase < 0.05) {
        drop = this.sine(t, 1200 * Math.exp(-dropPhase * 40)) *
          Math.exp(-dropPhase * 20) * 0.05;
      }

      const sample = koto + pad + chime + drop;
      left[i] = sample + chime * 0.03;
      right[i] = sample - chime * 0.03;
    }

    this.lowPass(left, 3000);
    this.lowPass(right, 3000);
    return buffer;
  }

  // ---------------------------------------------------------------------------
  // SFX Generation
  // ---------------------------------------------------------------------------
  private async generateAllSFX(): Promise<void> {
    this.sfxBuffers.set('hit_light', this.genHitLight());
    this.sfxBuffers.set('hit_heavy', this.genHitHeavy());
    this.sfxBuffers.set('hit_critical', this.genHitCritical());
    this.sfxBuffers.set('miss', this.genMiss());
    this.sfxBuffers.set('block', this.genBlock());
    this.sfxBuffers.set('quiz_correct', this.genQuizCorrect());
    this.sfxBuffers.set('quiz_wrong', this.genQuizWrong());
    this.sfxBuffers.set('select', this.genSelect());
    this.sfxBuffers.set('confirm', this.genConfirm());
    this.sfxBuffers.set('cancel', this.genCancel());
    this.sfxBuffers.set('victory_fanfare', this.genVictoryFanfare());
    this.sfxBuffers.set('ko', this.genKO());
    this.sfxBuffers.set('charge', this.genCharge());
    this.sfxBuffers.set('ultimate', this.genUltimate());
    this.sfxBuffers.set('countdown', this.genCountdown());
    this.sfxBuffers.set('level_up', this.genLevelUp());
    this.sfxBuffers.set('keycap_thock', this.genKeycapThock());

    // Element SFX
    this.sfxBuffers.set('element_fire', this.genElementFire());
    this.sfxBuffers.set('element_water', this.genElementWater());
    this.sfxBuffers.set('element_lightning', this.genElementLightning());
    this.sfxBuffers.set('element_wind', this.genElementWind());
    this.sfxBuffers.set('element_ice', this.genElementIce());
    this.sfxBuffers.set('element_earth', this.genElementEarth());
    this.sfxBuffers.set('element_dark', this.genElementDark());
    this.sfxBuffers.set('element_light', this.genElementLight());
  }

  private genHitLight(): AudioBuffer {
    const dur = 0.15;
    const buf = this.createBuffer(dur);
    const d = buf.getChannelData(0);
    for (let i = 0; i < d.length; i++) {
      const t = i / SAMPLE_RATE;
      const env = Math.exp(-t * 30);
      d[i] = (this.noise() * 0.6 + this.sine(t, 300 + 200 * Math.exp(-t * 50)) * 0.4) * env * 0.6;
    }
    return buf;
  }

  private genHitHeavy(): AudioBuffer {
    const dur = 0.3;
    const buf = this.createBuffer(dur);
    const d = buf.getChannelData(0);
    for (let i = 0; i < d.length; i++) {
      const t = i / SAMPLE_RATE;
      const env = Math.exp(-t * 15);
      d[i] = (this.noise() * 0.5 + this.sine(t, 100 + 300 * Math.exp(-t * 20)) * 0.5) * env * 0.8;
    }
    this.lowPass(d, 2000);
    return buf;
  }

  private genHitCritical(): AudioBuffer {
    const dur = 0.5;
    const buf = this.createBuffer(dur);
    const d = buf.getChannelData(0);
    for (let i = 0; i < d.length; i++) {
      const t = i / SAMPLE_RATE;
      // Initial crack
      const crack = this.noise() * Math.exp(-t * 40) * 0.8;
      // Bass boom
      const boom = this.sine(t, 60 + 100 * Math.exp(-t * 15)) * Math.exp(-t * 8) * 0.6;
      // High ring
      const ring = this.sine(t, 1200) * Math.exp(-t * 10) * 0.2;
      d[i] = crack + boom + ring;
    }
    return buf;
  }

  private genMiss(): AudioBuffer {
    const dur = 0.3;
    const buf = this.createBuffer(dur);
    const d = buf.getChannelData(0);
    for (let i = 0; i < d.length; i++) {
      const t = i / SAMPLE_RATE;
      // Whoosh sound — filtered noise with pitch sweep
      const env = Math.sin(Math.PI * t / dur);
      d[i] = this.noise() * env * 0.3;
    }
    this.lowPass(d, 1500);
    return buf;
  }

  private genBlock(): AudioBuffer {
    const dur = 0.15;
    const buf = this.createBuffer(dur);
    const d = buf.getChannelData(0);
    for (let i = 0; i < d.length; i++) {
      const t = i / SAMPLE_RATE;
      const env = Math.exp(-t * 25);
      d[i] = (this.sine(t, 500) * 0.5 + this.noise() * 0.3) * env * 0.5;
    }
    return buf;
  }

  private genQuizCorrect(): AudioBuffer {
    const dur = 0.4;
    const buf = this.createBuffer(dur);
    const d = buf.getChannelData(0);
    for (let i = 0; i < d.length; i++) {
      const t = i / SAMPLE_RATE;
      // Two-tone ding: C5 → E5
      const f = t < 0.15 ? 523.25 : 659.25;
      const env = this.envelope(t < 0.15 ? t : t - 0.15, 0.01, 0.05, 0.6, 0.15, 0.2);
      d[i] = (this.sine(t, f) * 0.6 + this.sine(t, f * 2) * 0.2) * env * 0.5;
    }
    return buf;
  }

  private genQuizWrong(): AudioBuffer {
    const dur = 0.28;
    const buf = this.createBuffer(dur);
    const d = buf.getChannelData(0);
    for (let i = 0; i < d.length; i++) {
      const t = i / SAMPLE_RATE;
      // Soft descending thud (non-jarring)
      const f = t < 0.14 ? 220 : 165;
      const env = Math.exp(-t * 10);
      d[i] = this.triangle(t, f) * env * 0.28;
    }
    this.lowPass(d, 700);
    return buf;
  }

  private genSelect(): AudioBuffer {
    const dur = 0.08;
    const buf = this.createBuffer(dur);
    const d = buf.getChannelData(0);
    for (let i = 0; i < d.length; i++) {
      const t = i / SAMPLE_RATE;
      d[i] = this.sine(t, 800) * Math.exp(-t * 30) * 0.3;
    }
    return buf;
  }

  private genKeycapThock(): AudioBuffer {
    const dur = 0.065;
    const buf = this.createBuffer(dur);
    const d = buf.getChannelData(0);
    for (let i = 0; i < d.length; i++) {
      const t = i / SAMPLE_RATE;
      // Soft mechanical PBT bottom-out thock + crisp click transient
      const thock = this.sine(t, 72 + 125 * Math.exp(-t * 95)) * Math.exp(-t * 48) * 0.45;
      const snap = this.noise() * Math.exp(-t * 140) * 0.18;
      d[i] = thock + snap;
    }
    this.lowPass(d, 1900);
    return buf;
  }

  private genConfirm(): AudioBuffer {
    const dur = 0.2;
    const buf = this.createBuffer(dur);
    const d = buf.getChannelData(0);
    for (let i = 0; i < d.length; i++) {
      const t = i / SAMPLE_RATE;
      const f = 600 + 400 * (t / dur);
      d[i] = this.sine(t, f) * Math.exp(-t * 10) * 0.4;
    }
    return buf;
  }

  private genCancel(): AudioBuffer {
    const dur = 0.15;
    const buf = this.createBuffer(dur);
    const d = buf.getChannelData(0);
    for (let i = 0; i < d.length; i++) {
      const t = i / SAMPLE_RATE;
      const f = 600 - 300 * (t / dur);
      d[i] = this.sine(t, f) * Math.exp(-t * 15) * 0.3;
    }
    return buf;
  }

  private genVictoryFanfare(): AudioBuffer {
    const dur = 2.0;
    const buf = this.createBuffer(dur);
    const d = buf.getChannelData(0);
    const notes = [523.25, 659.25, 783.99, 1046.5]; // C5 E5 G5 C6
    for (let i = 0; i < d.length; i++) {
      const t = i / SAMPLE_RATE;
      const noteIdx = Math.min(Math.floor(t * 3), notes.length - 1);
      const f = notes[noteIdx];
      const phase = t - noteIdx / 3;
      const env = this.envelope(phase, 0.02, 0.1, 0.5, 0.2, 0.33);
      d[i] = (this.sine(t, f) * 0.5 + this.triangle(t, f * 0.5) * 0.2 +
        this.sine(t, f * 1.5) * 0.1) * env * 0.5;
    }
    return buf;
  }

  private genKO(): AudioBuffer {
    const dur = 1.0;
    const buf = this.createBuffer(dur);
    const d = buf.getChannelData(0);
    for (let i = 0; i < d.length; i++) {
      const t = i / SAMPLE_RATE;
      // Deep impact
      const impact = this.sine(t, 40 + 80 * Math.exp(-t * 10)) * Math.exp(-t * 5) * 0.7;
      // Crack
      const crack = this.noise() * Math.exp(-t * 30) * 0.5;
      // Echo ring
      const ring = this.sine(t, 300) * Math.exp(-t * 3) * 0.15 * Math.sin(Math.PI * t);
      d[i] = impact + crack + ring;
    }
    return buf;
  }

  private genCharge(): AudioBuffer {
    const dur = 0.75;
    const buf = this.createBuffer(dur);
    const d = buf.getChannelData(0);
    for (let i = 0; i < d.length; i++) {
      const t = i / SAMPLE_RATE;
      const p = t / dur;
      const freq = 140 + 420 * p * p;
      const env = Math.sin(p * Math.PI);
      d[i] = (this.triangle(t, freq) * 0.25 + this.sine(t, freq * 1.5) * 0.16 + this.noise() * 0.04) * env;
    }
    this.lowPass(d, 2200);
    return buf;
  }

  private genUltimate(): AudioBuffer {
    const dur = 1.25;
    const buf = this.createBuffer(dur);
    const d = buf.getChannelData(0);
    for (let i = 0; i < d.length; i++) {
      const t = i / SAMPLE_RATE;
      let sample = 0;
      if (t < 0.45) {
        const p = t / 0.45;
        const freq = 180 + 540 * p;
        sample = (this.triangle(t, freq) * 0.22 + this.sine(t, freq * 1.5) * 0.12) * p;
      } else {
        const pt = t - 0.45;
        const punch = this.sine(t, 48 + 90 * Math.exp(-pt * 14)) * Math.exp(-pt * 4.5) * 0.55;
        const blast = this.noise() * Math.exp(-pt * 7.5) * 0.48;
        const brass = (this.triangle(t, 293.66) + this.sine(t, 440)) * Math.exp(-pt * 4.0) * 0.14;
        sample = Math.tanh(punch + blast + brass) * 0.85;
      }
      d[i] = sample;
    }
    this.lowPass(d, 3600);
    return buf;
  }

  private genCountdown(): AudioBuffer {
    const dur = 0.15;
    const buf = this.createBuffer(dur);
    const d = buf.getChannelData(0);
    for (let i = 0; i < d.length; i++) {
      const t = i / SAMPLE_RATE;
      d[i] = this.sine(t, 880) * Math.exp(-t * 20) * 0.3;
    }
    return buf;
  }

  private genLevelUp(): AudioBuffer {
    const dur = 1.5;
    const buf = this.createBuffer(dur);
    const d = buf.getChannelData(0);
    const scale = [523.25, 587.33, 659.25, 783.99, 880, 1046.5]; // C major scale
    for (let i = 0; i < d.length; i++) {
      const t = i / SAMPLE_RATE;
      const noteIdx = Math.min(Math.floor(t * 5), scale.length - 1);
      const f = scale[noteIdx];
      const phase = (t * 5) % 1;
      const env = this.envelope(phase, 0.01, 0.1, 0.5, 0.2, 0.2);
      d[i] = (this.sine(t, f) + this.sine(t, f * 1.5) * 0.3) * env * 0.35;
    }
    return buf;
  }

  // Element SFX
  private genElementFire(): AudioBuffer {
    const dur = 0.5;
    const buf = this.createBuffer(dur);
    const d = buf.getChannelData(0);
    for (let i = 0; i < d.length; i++) {
      const t = i / SAMPLE_RATE;
      const crackle = this.noise() * (0.3 + 0.7 * Math.random()) * Math.exp(-t * 5);
      const whoosh = this.noise() * Math.sin(Math.PI * t / dur) * 0.3;
      d[i] = crackle * 0.3 + whoosh;
    }
    this.lowPass(d, 3000);
    return buf;
  }

  private genElementWater(): AudioBuffer {
    const dur = 0.5;
    const buf = this.createBuffer(dur);
    const d = buf.getChannelData(0);
    for (let i = 0; i < d.length; i++) {
      const t = i / SAMPLE_RATE;
      const splash = this.noise() * Math.exp(-t * 8) * 0.4;
      const bubble = this.sine(t, 400 + 200 * this.sine(t, 8)) * Math.exp(-t * 5) * 0.2;
      d[i] = splash + bubble;
    }
    this.lowPass(d, 2000);
    return buf;
  }

  private genElementLightning(): AudioBuffer {
    const dur = 0.4;
    const buf = this.createBuffer(dur);
    const d = buf.getChannelData(0);
    for (let i = 0; i < d.length; i++) {
      const t = i / SAMPLE_RATE;
      const zap = this.noise() * Math.exp(-t * 20) * 0.7;
      const buzz = this.square(t, 100 + 50 * this.sine(t, 20)) * Math.exp(-t * 10) * 0.2;
      const crack = (Math.random() > 0.95 ? 1 : 0) * Math.exp(-t * 15) * 0.3;
      d[i] = zap + buzz + crack;
    }
    return buf;
  }

  private genElementWind(): AudioBuffer {
    const dur = 0.6;
    const buf = this.createBuffer(dur);
    const d = buf.getChannelData(0);
    for (let i = 0; i < d.length; i++) {
      const t = i / SAMPLE_RATE;
      const wind = this.noise() * Math.sin(Math.PI * t / dur) * 0.4;
      const whistle = this.sine(t, 1000 + 500 * this.sine(t, 3)) * Math.sin(Math.PI * t / dur) * 0.1;
      d[i] = wind + whistle;
    }
    this.lowPass(d, 2500);
    return buf;
  }

  private genElementIce(): AudioBuffer {
    const dur = 0.4;
    const buf = this.createBuffer(dur);
    const d = buf.getChannelData(0);
    for (let i = 0; i < d.length; i++) {
      const t = i / SAMPLE_RATE;
      // Crystal shatter
      const shatter = this.noise() * Math.exp(-t * 15) * 0.3;
      const crystal = this.sine(t, 2000 + 1000 * Math.exp(-t * 10)) * Math.exp(-t * 8) * 0.3;
      const ring = this.sine(t, 3000) * Math.exp(-t * 5) * 0.1;
      d[i] = shatter + crystal + ring;
    }
    return buf;
  }

  private genElementEarth(): AudioBuffer {
    const dur = 0.5;
    const buf = this.createBuffer(dur);
    const d = buf.getChannelData(0);
    for (let i = 0; i < d.length; i++) {
      const t = i / SAMPLE_RATE;
      const rumble = this.sine(t, 50 + 30 * this.noise()) * Math.exp(-t * 4) * 0.5;
      const crack = this.noise() * Math.exp(-t * 20) * 0.4;
      d[i] = rumble + crack;
    }
    this.lowPass(d, 1500);
    return buf;
  }

  private genElementDark(): AudioBuffer {
    const dur = 0.6;
    const buf = this.createBuffer(dur);
    const d = buf.getChannelData(0);
    for (let i = 0; i < d.length; i++) {
      const t = i / SAMPLE_RATE;
      const drone = this.sine(t, 80) * 0.3 * Math.sin(Math.PI * t / dur);
      const eerie = this.sine(t, 300 + 100 * this.sine(t, 2)) * Math.exp(-t * 3) * 0.15;
      const whisper = this.noise() * 0.05 * Math.sin(Math.PI * t / dur);
      d[i] = drone + eerie + whisper;
    }
    this.lowPass(d, 1200);
    return buf;
  }

  private genElementLight(): AudioBuffer {
    const dur = 0.5;
    const buf = this.createBuffer(dur);
    const d = buf.getChannelData(0);
    for (let i = 0; i < d.length; i++) {
      const t = i / SAMPLE_RATE;
      // Bright shimmer
      const shimmer = this.sine(t, 1500) * Math.exp(-t * 6) * 0.2;
      const sparkle = this.sine(t, 3000 + 500 * this.sine(t, 10)) * Math.exp(-t * 8) * 0.15;
      const chime = this.sine(t, 800) * Math.exp(-t * 4) * 0.2;
      d[i] = shimmer + sparkle + chime;
    }
    return buf;
  }

  // ---------------------------------------------------------------------------
  // Playback — BGM
  // ---------------------------------------------------------------------------
  playBGM(track: BGMTrack): void {
    this.pendingBGM = track;
    if (!this.ctx || !this.bgmGain || !this.initialized) return;
    this.ensureResumed();
    if (this.currentBGM === track && this.bgmNodes.length > 0) return;
    this.stopBGM();

    const buffer = this.bgmBuffers.get(track);
    if (!buffer) return;

    this.currentBGM = track;
    this.pendingBGM = null;

    const source = this.ctx.createBufferSource();
    source.buffer = buffer;
    source.loop = true;
    source.connect(this.bgmGain);
    source.start();
    this.bgmNodes.push(source);
  }

  stopBGM(): void {
    for (const node of this.bgmNodes) {
      try { node.stop(); } catch { /* already stopped */ }
    }
    this.bgmNodes = [];
    this.currentBGM = null;
  }

  // ---------------------------------------------------------------------------
  // Playback — SFX
  // ---------------------------------------------------------------------------
  playSFX(type: SFXType): void {
    if (!this.ctx || !this.sfxGain) return;
    this.ensureResumed();

    const buffer = this.sfxBuffers.get(type);
    if (!buffer) return;

    const source = this.ctx.createBufferSource();
    source.buffer = buffer;
    source.connect(this.sfxGain);
    source.start();
  }

  playElementSFX(element: ElementType): void {
    const sfxMap: Record<ElementType, SFXType> = {
      fire: 'element_fire',
      water: 'element_water',
      lightning: 'element_lightning',
      wind: 'element_wind',
      ice: 'element_ice',
      earth: 'element_earth',
      dark: 'element_dark',
      light: 'element_light',
    };
    this.playSFX(sfxMap[element]);
  }

  // ---------------------------------------------------------------------------
  // Cleanup
  // ---------------------------------------------------------------------------
  dispose(): void {
    this.stopBGM();
    if (this.ctx) {
      this.ctx.close().catch(() => {});
    }
    this.bgmBuffers.clear();
    this.sfxBuffers.clear();
    this.initialized = false;
  }
}
