"use strict";
(() => {
  // src/audio.ts
  var SAMPLE_RATE = 44100;
  var PENTATONIC = [293.66, 329.63, 349.23, 440, 493.88];
  var PENTATONIC_LOW = PENTATONIC.map((f) => f / 2);
  var PENTATONIC_HIGH = PENTATONIC.map((f) => f * 2);
  var AudioEngine = class {
    constructor() {
      this.ctx = null;
      this.masterGain = null;
      this.bgmGain = null;
      this.sfxGain = null;
      this.bgmNodes = [];
      this.currentBGM = null;
      this.pendingBGM = null;
      this.bgmVolume = 0.35;
      this.sfxVolume = 0.65;
      this.bgmMuted = false;
      this.initialized = false;
      this.initPromise = null;
      // BGM loop buffers (pre-generated)
      this.bgmBuffers = /* @__PURE__ */ new Map();
      this.sfxBuffers = /* @__PURE__ */ new Map();
    }
    // ---------------------------------------------------------------------------
    // Initialization
    // ---------------------------------------------------------------------------
    async init() {
      if (this.initialized) return;
      if (this.initPromise) return this.initPromise;
      this.initPromise = (async () => {
        try {
          const AC = window.AudioContext || window.webkitAudioContext;
          if (!AC) return;
          this.ctx = new AC();
          SAMPLE_RATE = this.ctx.sampleRate || 44100;
          this.masterGain = this.ctx.createGain();
          this.masterGain.gain.value = 1;
          this.masterGain.connect(this.ctx.destination);
          this.bgmGain = this.ctx.createGain();
          this.bgmGain.gain.value = this.bgmMuted ? 0 : this.bgmVolume;
          this.bgmGain.connect(this.masterGain);
          this.sfxGain = this.ctx.createGain();
          this.sfxGain.gain.value = this.sfxVolume;
          this.sfxGain.connect(this.masterGain);
          if (this.ctx.state === "suspended") {
            this.ctx.resume().catch(() => {
            });
          }
          await this.generateAllBGM();
          await this.generateAllSFX();
          this.initialized = true;
          if (this.pendingBGM) {
            const track = this.pendingBGM;
            this.pendingBGM = null;
            this.playBGM(track);
          }
        } catch (e) {
          console.warn("AudioEngine: Web Audio API not available", e);
        } finally {
          this.initPromise = null;
        }
      })();
      return this.initPromise;
    }
    isRunning() {
      return this.initialized && Boolean(this.ctx) && this.ctx?.state === "running";
    }
    ensureResumed() {
      if (this.ctx && this.ctx.state === "suspended") {
        this.ctx.resume().then(() => {
          if (this.pendingBGM && !this.bgmNodes.length) {
            const track = this.pendingBGM;
            this.pendingBGM = null;
            this.playBGM(track);
          }
        }).catch(() => {
        });
      }
    }
    // ---------------------------------------------------------------------------
    // Volume Control
    // ---------------------------------------------------------------------------
    updateSettings(settings) {
      this.bgmVolume = settings.bgmVolume;
      this.sfxVolume = settings.sfxVolume;
      this.bgmMuted = Boolean(settings.bgmMuted);
      if (this.bgmGain) this.bgmGain.gain.value = this.bgmMuted ? 0 : this.bgmVolume;
      if (this.sfxGain) this.sfxGain.gain.value = this.sfxVolume;
    }
    setBGMVolume(v) {
      this.bgmVolume = Math.max(0, Math.min(1, v));
      if (this.bgmGain) this.bgmGain.gain.value = this.bgmMuted ? 0 : this.bgmVolume;
    }
    setBGMMuted(muted) {
      this.bgmMuted = muted;
      if (this.bgmGain) this.bgmGain.gain.value = this.bgmMuted ? 0 : this.bgmVolume;
    }
    isBGMMuted() {
      return this.bgmMuted;
    }
    setSFXVolume(v) {
      this.sfxVolume = Math.max(0, Math.min(1, v));
      if (this.sfxGain) this.sfxGain.gain.value = this.sfxVolume;
    }
    playMatchStartAnnouncer() {
      if (!this.ctx || !this.sfxGain || this.sfxVolume <= 0) return;
      this.ensureResumed();
      const now = this.ctx.currentTime;
      const countPitches = [293.66, 329.63, 392];
      [0, 0.55, 1.1].forEach((offset, idx) => {
        const t0 = now + offset;
        const drum = this.ctx.createOscillator();
        const drumGain = this.ctx.createGain();
        drum.type = "sine";
        drum.frequency.setValueAtTime(145 + idx * 12, t0);
        drum.frequency.exponentialRampToValueAtTime(52, t0 + 0.16);
        drumGain.gain.setValueAtTime(1e-3, t0);
        drumGain.gain.linearRampToValueAtTime(0.28, t0 + 0.01);
        drumGain.gain.exponentialRampToValueAtTime(1e-3, t0 + 0.24);
        drum.connect(drumGain);
        drumGain.connect(this.sfxGain);
        drum.start(t0);
        drum.stop(t0 + 0.26);
        const osc = this.ctx.createOscillator();
        const filt = this.ctx.createBiquadFilter();
        const g = this.ctx.createGain();
        osc.type = "sawtooth";
        osc.frequency.setValueAtTime(countPitches[idx], t0);
        filt.type = "lowpass";
        filt.frequency.setValueAtTime(2100, t0);
        filt.frequency.exponentialRampToValueAtTime(650, t0 + 0.22);
        g.gain.setValueAtTime(1e-3, t0);
        g.gain.linearRampToValueAtTime(0.14, t0 + 0.015);
        g.gain.exponentialRampToValueAtTime(1e-3, t0 + 0.26);
        osc.connect(filt);
        filt.connect(g);
        g.connect(this.sfxGain);
        osc.start(t0);
        osc.stop(t0 + 0.28);
      });
      const goTime = now + 1.65;
      const drop = this.ctx.createOscillator();
      const dropGain = this.ctx.createGain();
      drop.type = "triangle";
      drop.frequency.setValueAtTime(175, goTime);
      drop.frequency.exponentialRampToValueAtTime(44, goTime + 0.45);
      dropGain.gain.setValueAtTime(0.42, goTime);
      dropGain.gain.exponentialRampToValueAtTime(1e-3, goTime + 0.55);
      drop.connect(dropGain);
      dropGain.connect(this.sfxGain);
      drop.start(goTime);
      drop.stop(goTime + 0.58);
      [293.66, 440, 587.33].forEach((freq, i) => {
        const horn = this.ctx.createOscillator();
        const filt = this.ctx.createBiquadFilter();
        const hg = this.ctx.createGain();
        horn.type = "sawtooth";
        horn.frequency.setValueAtTime(freq, goTime);
        horn.detune.setValueAtTime(i === 1 ? -6 : i === 2 ? 6 : 0, goTime);
        filt.type = "lowpass";
        filt.frequency.setValueAtTime(3200, goTime);
        filt.frequency.exponentialRampToValueAtTime(1100, goTime + 0.65);
        hg.gain.setValueAtTime(1e-3, goTime);
        hg.gain.linearRampToValueAtTime(0.11, goTime + 0.025);
        hg.gain.exponentialRampToValueAtTime(1e-3, goTime + 0.72);
        horn.connect(filt);
        filt.connect(hg);
        hg.connect(this.sfxGain);
        horn.start(goTime);
        horn.stop(goTime + 0.75);
      });
    }
    // ---------------------------------------------------------------------------
    // Buffer creation helpers
    // ---------------------------------------------------------------------------
    createBuffer(duration, channels = 1) {
      if (!this.ctx) throw new Error("AudioContext not initialized");
      return this.ctx.createBuffer(channels, Math.ceil(duration * SAMPLE_RATE), SAMPLE_RATE);
    }
    sine(t2, freq) {
      return Math.sin(2 * Math.PI * freq * t2);
    }
    square(t2, freq) {
      return this.sine(t2, freq) > 0 ? 1 : -1;
    }
    triangle(t2, freq) {
      const phase = t2 * freq % 1;
      return 1 - 4 * Math.abs(phase - 0.5);
    }
    noise() {
      return Math.random() * 2 - 1;
    }
    envelope(t2, attack, decay, sustain, release, duration) {
      if (t2 < attack) return t2 / attack;
      if (t2 < attack + decay) return 1 - (1 - sustain) * ((t2 - attack) / decay);
      if (t2 < duration - release) return sustain;
      if (t2 < duration) return sustain * (1 - (t2 - (duration - release)) / release);
      return 0;
    }
    lowPass(samples, cutoff) {
      const rc = 1 / (cutoff * 2 * Math.PI);
      const dt = 1 / SAMPLE_RATE;
      const alpha = dt / (rc + dt);
      for (let i = 1; i < samples.length; i++) {
        samples[i] = samples[i - 1] + alpha * (samples[i] - samples[i - 1]);
      }
    }
    // ---------------------------------------------------------------------------
    // BGM Generation
    // ---------------------------------------------------------------------------
    async generateAllBGM() {
      this.bgmBuffers.set("title", this.generateTitleBGM());
      this.bgmBuffers.set("menu", this.generateMenuBGM());
      this.bgmBuffers.set("battle", this.generateBattleBGM());
      this.bgmBuffers.set("victory", this.generateVictoryBGM());
      this.bgmBuffers.set("dojo", this.generateDojoBGM());
    }
    generateTitleBGM() {
      const duration = 16;
      const buffer = this.createBuffer(duration, 2);
      const left = buffer.getChannelData(0);
      const right = buffer.getChannelData(1);
      const len = left.length;
      const chords = [
        [PENTATONIC_LOW[0], PENTATONIC_LOW[2], PENTATONIC[0]],
        [PENTATONIC_LOW[1], PENTATONIC_LOW[3], PENTATONIC[1]],
        [PENTATONIC_LOW[2], PENTATONIC_LOW[4], PENTATONIC[2]],
        [PENTATONIC_LOW[0], PENTATONIC_LOW[3], PENTATONIC[4]]
      ];
      const pluckNotes = [4, -1, 2, 3, -1, 1, 0, -1, 2, -1, 4, 3, -1, 2, 0, -1];
      for (let i = 0; i < len; i++) {
        const t2 = i / SAMPLE_RATE;
        const bar = Math.floor(t2 / 4) % chords.length;
        const barPhase = t2 % 4 / 4;
        const chordEnv = Math.sin(barPhase * Math.PI);
        let pad = 0;
        for (const f of chords[bar]) {
          pad += this.sine(t2, f) * 0.045 * (0.65 + 0.35 * chordEnv);
        }
        const step = Math.floor(t2 * 2) % pluckNotes.length;
        const pIdx = pluckNotes[step];
        const pPhase = t2 * 2 % 1;
        let koto = 0;
        if (pIdx >= 0) {
          const freq = PENTATONIC[pIdx];
          const env = Math.exp(-pPhase * 5.2);
          koto = (this.sine(t2, freq) * 0.08 + this.sine(t2, freq * 2) * 0.02) * env;
        }
        const sample = pad + koto;
        left[i] = sample + koto * 0.08;
        right[i] = sample - koto * 0.08;
      }
      this.lowPass(left, 1650);
      this.lowPass(right, 1650);
      return buffer;
    }
    generateMenuBGM() {
      const duration = 12;
      const buffer = this.createBuffer(duration, 2);
      const left = buffer.getChannelData(0);
      const right = buffer.getChannelData(1);
      const len = left.length;
      const pattern = [0, 2, 4, -1, 3, 1, 2, -1, 0, 3, 4, -1];
      for (let i = 0; i < len; i++) {
        const t2 = i / SAMPLE_RATE;
        const step = Math.floor(t2 * 2) % pattern.length;
        const p = pattern[step];
        const phase = t2 * 2 % 1;
        let pluck = 0;
        if (p >= 0) {
          const freq = PENTATONIC[p];
          const env = Math.exp(-phase * 5.5);
          pluck = (this.sine(t2, freq) * 0.075 + this.triangle(t2, freq * 2) * 0.015) * env;
        }
        const pad = this.sine(t2, PENTATONIC_LOW[0]) * 0.035 + this.sine(t2, PENTATONIC_LOW[2]) * 0.025;
        left[i] = pluck + pad;
        right[i] = pluck + pad;
      }
      this.lowPass(left, 1750);
      this.lowPass(right, 1750);
      return buffer;
    }
    generateBattleBGM() {
      const bpm = 138;
      const beatDur = 60 / bpm;
      const totalBeats = 32;
      const duration = totalBeats * beatDur;
      const buffer = this.createBuffer(duration, 2);
      const left = buffer.getChannelData(0);
      const right = buffer.getChannelData(1);
      const len = left.length;
      const bassRoots = [
        82.41,
        82.41,
        82.41,
        98,
        // Bar 1: E2 -> G2
        73.42,
        73.42,
        65.41,
        73.42,
        // Bar 2: D2 -> C2 -> D2
        82.41,
        82.41,
        110,
        98,
        // Bar 3: E2 -> A2 -> G2
        65.41,
        65.41,
        73.42,
        92.5
        // Bar 4: C2 -> D2 -> F#2 turnaround
      ];
      const leadNotes = [
        329.63,
        0,
        392,
        440,
        493.88,
        0,
        440,
        392,
        329.63,
        493.88,
        523.25,
        0,
        493.88,
        440,
        392,
        349.23,
        329.63,
        0,
        440,
        493.88,
        659.25,
        0,
        587.33,
        523.25,
        493.88,
        440,
        392,
        440,
        493.88,
        587.33,
        659.25,
        0
      ];
      const chordRoots = [164.81, 146.83, 130.81, 146.83];
      for (let i = 0; i < len; i++) {
        const t2 = i / SAMPLE_RATE;
        const beat = t2 / beatDur;
        const bar = Math.floor(beat / 4) % 8;
        const barHalf = bar % 4;
        const sixteenthIdx = Math.floor(beat * 4);
        const sixteenthPhase = beat * 4 % 1;
        const eighthIdx = Math.floor(beat * 2);
        const eighthPhase = beat * 2 % 1;
        let drums = 0;
        const isDoubleKickBar = bar === 3 || bar === 7;
        const kickTrigger = sixteenthIdx % 4 === 0 || sixteenthIdx % 16 === 6 || isDoubleKickBar && sixteenthIdx % 16 === 14;
        if (kickTrigger) {
          const kp = sixteenthPhase * 0.25;
          const kEnv = Math.exp(-kp * 28);
          const kFreq = 46 + 110 * Math.exp(-kp * 46);
          drums += this.sine(t2, kFreq) * kEnv * 0.34;
        }
        const snareHit = sixteenthIdx % 16 === 4 || sixteenthIdx % 16 === 12 || bar === 7 && sixteenthIdx % 16 >= 13;
        if (snareHit) {
          const sp = sixteenthPhase;
          const body = this.sine(t2, 185 - 60 * sp) * Math.exp(-sp * 11) * 0.14;
          const snap = this.noise() * Math.exp(-sp * 18) * 0.12;
          drums += body + snap;
        }
        const hatAccent = sixteenthIdx % 4 === 2 ? 0.055 : sixteenthIdx % 2 === 1 ? 0.032 : 0.014;
        const hatOsc = this.sine(t2, 6400 + 900 * (sixteenthIdx % 3 - 1));
        const hatNoise = (this.noise() * 0.75 + hatOsc * 0.25) * Math.exp(-sixteenthPhase * 20) * hatAccent;
        drums += hatNoise;
        const bassSlot = Math.floor(beat) % 4 + barHalf * 4;
        const baseBassF = bassRoots[bassSlot % bassRoots.length];
        const gallopMult = sixteenthIdx % 4 === 2 ? 2 : sixteenthIdx % 4 === 0 ? 0.5 : 1;
        const bassF = baseBassF * gallopMult;
        const bassEnv = Math.exp(-sixteenthPhase * 4.2);
        const bassRaw = this.triangle(t2, bassF) * 0.16 + this.sine(t2, bassF * 0.5) * 0.14 + Math.tanh(this.sine(t2, bassF) * 2.2) * 0.05;
        const bass = bassRaw * bassEnv;
        const noteFreq = leadNotes[eighthIdx % leadNotes.length];
        let lead = 0;
        if (noteFreq > 0) {
          const pEnv = Math.exp(-eighthPhase * 5.2);
          const harmonic = bar >= 4 ? 0.045 : 0.025;
          const pluckCore = Math.tanh(this.triangle(t2, noteFreq) * 1.9) * 0.085 + this.sine(t2, noteFreq * 2) * harmonic + this.sine(t2, noteFreq * 3) * 0.015;
          lead = pluckCore * pEnv;
        }
        const cFreq = chordRoots[bar % chordRoots.length];
        const barPos = beat % 4 / 4;
        const padEnv = Math.exp(-barPos * 2.6);
        const padL = (this.triangle(t2, cFreq) + this.sine(t2, cFreq * 1.5)) * 0.032 * padEnv;
        const padR = (this.triangle(t2, cFreq * 1.003) + this.sine(t2, cFreq * 1.498)) * 0.032 * padEnv;
        left[i] = Math.tanh((drums + bass + lead * 0.92 + padL + hatNoise * 0.3) * 1.1) * 0.72;
        right[i] = Math.tanh((drums + bass + lead * 1.08 + padR - hatNoise * 0.3) * 1.1) * 0.72;
      }
      this.lowPass(left, 4400);
      this.lowPass(right, 4400);
      return buffer;
    }
    generateVictoryBGM() {
      const duration = 8;
      const buffer = this.createBuffer(duration, 2);
      const left = buffer.getChannelData(0);
      const right = buffer.getChannelData(1);
      const len = left.length;
      const fanfare = [
        PENTATONIC[0],
        PENTATONIC[2],
        PENTATONIC[3],
        PENTATONIC[4],
        PENTATONIC_HIGH[0],
        PENTATONIC[4],
        PENTATONIC[2],
        PENTATONIC[0]
      ];
      for (let i = 0; i < len; i++) {
        const t2 = i / SAMPLE_RATE;
        const noteIdx = Math.min(Math.floor(t2 * 1.5), fanfare.length - 1);
        const freq = fanfare[noteIdx];
        const phase = t2 * 1.5 % 1;
        const env = Math.exp(-phase * 2.8);
        const sample = (this.sine(t2, freq) * 0.1 + this.sine(t2, freq * 1.5) * 0.04) * env + this.sine(t2, PENTATONIC_LOW[0]) * 0.04;
        left[i] = sample;
        right[i] = sample;
      }
      this.lowPass(left, 2200);
      this.lowPass(right, 2200);
      return buffer;
    }
    generateDojoBGM() {
      const duration = 20;
      const buffer = this.createBuffer(duration, 2);
      const left = buffer.getChannelData(0);
      const right = buffer.getChannelData(1);
      const len = left.length;
      for (let i = 0; i < len; i++) {
        const t2 = i / SAMPLE_RATE;
        const noteIdx = Math.floor(t2 * 0.8) % 10;
        const pattern = [0, 4, 2, 3, 1, 4, 0, 2, 3, 1];
        const freq = PENTATONIC[pattern[noteIdx]];
        const phase = t2 * 0.8 % 1;
        const env = Math.exp(-phase * 2);
        let koto = this.sine(t2, freq) * env * 0.1;
        koto += this.sine(t2, freq * 2) * env * 0.03 * Math.exp(-phase * 4);
        koto += this.sine(t2, freq * 3) * env * 0.01 * Math.exp(-phase * 6);
        const pad = this.sine(t2, PENTATONIC_LOW[0]) * 0.03 + this.sine(t2, PENTATONIC_LOW[4] * 0.5) * 0.02;
        let chime = 0;
        const chimePhase = t2 * 0.3 % 1;
        if (chimePhase < 0.1) {
          chime = this.sine(t2, 2e3 + 500 * noteIdx) * Math.exp(-chimePhase * 30) * 0.04;
        }
        let drop = 0;
        const dropPhase = t2 * 0.15 % 1;
        if (dropPhase < 0.05) {
          drop = this.sine(t2, 1200 * Math.exp(-dropPhase * 40)) * Math.exp(-dropPhase * 20) * 0.05;
        }
        const sample = koto + pad + chime + drop;
        left[i] = sample + chime * 0.03;
        right[i] = sample - chime * 0.03;
      }
      this.lowPass(left, 3e3);
      this.lowPass(right, 3e3);
      return buffer;
    }
    // ---------------------------------------------------------------------------
    // SFX Generation
    // ---------------------------------------------------------------------------
    async generateAllSFX() {
      this.sfxBuffers.set("hit_light", this.genHitLight());
      this.sfxBuffers.set("hit_heavy", this.genHitHeavy());
      this.sfxBuffers.set("hit_critical", this.genHitCritical());
      this.sfxBuffers.set("miss", this.genMiss());
      this.sfxBuffers.set("block", this.genBlock());
      this.sfxBuffers.set("quiz_correct", this.genQuizCorrect());
      this.sfxBuffers.set("quiz_wrong", this.genQuizWrong());
      this.sfxBuffers.set("select", this.genSelect());
      this.sfxBuffers.set("confirm", this.genConfirm());
      this.sfxBuffers.set("cancel", this.genCancel());
      this.sfxBuffers.set("victory_fanfare", this.genVictoryFanfare());
      this.sfxBuffers.set("ko", this.genKO());
      this.sfxBuffers.set("charge", this.genCharge());
      this.sfxBuffers.set("ultimate", this.genUltimate());
      this.sfxBuffers.set("countdown", this.genCountdown());
      this.sfxBuffers.set("level_up", this.genLevelUp());
      this.sfxBuffers.set("keycap_thock", this.genKeycapThock());
      this.sfxBuffers.set("element_fire", this.genElementFire());
      this.sfxBuffers.set("element_water", this.genElementWater());
      this.sfxBuffers.set("element_lightning", this.genElementLightning());
      this.sfxBuffers.set("element_wind", this.genElementWind());
      this.sfxBuffers.set("element_ice", this.genElementIce());
      this.sfxBuffers.set("element_earth", this.genElementEarth());
      this.sfxBuffers.set("element_dark", this.genElementDark());
      this.sfxBuffers.set("element_light", this.genElementLight());
    }
    genHitLight() {
      const dur = 0.15;
      const buf = this.createBuffer(dur);
      const d = buf.getChannelData(0);
      for (let i = 0; i < d.length; i++) {
        const t2 = i / SAMPLE_RATE;
        const env = Math.exp(-t2 * 30);
        d[i] = (this.noise() * 0.6 + this.sine(t2, 300 + 200 * Math.exp(-t2 * 50)) * 0.4) * env * 0.6;
      }
      return buf;
    }
    genHitHeavy() {
      const dur = 0.3;
      const buf = this.createBuffer(dur);
      const d = buf.getChannelData(0);
      for (let i = 0; i < d.length; i++) {
        const t2 = i / SAMPLE_RATE;
        const env = Math.exp(-t2 * 15);
        d[i] = (this.noise() * 0.5 + this.sine(t2, 100 + 300 * Math.exp(-t2 * 20)) * 0.5) * env * 0.8;
      }
      this.lowPass(d, 2e3);
      return buf;
    }
    genHitCritical() {
      const dur = 0.5;
      const buf = this.createBuffer(dur);
      const d = buf.getChannelData(0);
      for (let i = 0; i < d.length; i++) {
        const t2 = i / SAMPLE_RATE;
        const crack = this.noise() * Math.exp(-t2 * 40) * 0.8;
        const boom = this.sine(t2, 60 + 100 * Math.exp(-t2 * 15)) * Math.exp(-t2 * 8) * 0.6;
        const ring = this.sine(t2, 1200) * Math.exp(-t2 * 10) * 0.2;
        d[i] = crack + boom + ring;
      }
      return buf;
    }
    genMiss() {
      const dur = 0.3;
      const buf = this.createBuffer(dur);
      const d = buf.getChannelData(0);
      for (let i = 0; i < d.length; i++) {
        const t2 = i / SAMPLE_RATE;
        const env = Math.sin(Math.PI * t2 / dur);
        d[i] = this.noise() * env * 0.3;
      }
      this.lowPass(d, 1500);
      return buf;
    }
    genBlock() {
      const dur = 0.15;
      const buf = this.createBuffer(dur);
      const d = buf.getChannelData(0);
      for (let i = 0; i < d.length; i++) {
        const t2 = i / SAMPLE_RATE;
        const env = Math.exp(-t2 * 25);
        d[i] = (this.sine(t2, 500) * 0.5 + this.noise() * 0.3) * env * 0.5;
      }
      return buf;
    }
    genQuizCorrect() {
      const dur = 0.4;
      const buf = this.createBuffer(dur);
      const d = buf.getChannelData(0);
      for (let i = 0; i < d.length; i++) {
        const t2 = i / SAMPLE_RATE;
        const f = t2 < 0.15 ? 523.25 : 659.25;
        const env = this.envelope(t2 < 0.15 ? t2 : t2 - 0.15, 0.01, 0.05, 0.6, 0.15, 0.2);
        d[i] = (this.sine(t2, f) * 0.6 + this.sine(t2, f * 2) * 0.2) * env * 0.5;
      }
      return buf;
    }
    genQuizWrong() {
      const dur = 0.28;
      const buf = this.createBuffer(dur);
      const d = buf.getChannelData(0);
      for (let i = 0; i < d.length; i++) {
        const t2 = i / SAMPLE_RATE;
        const f = t2 < 0.14 ? 220 : 165;
        const env = Math.exp(-t2 * 10);
        d[i] = this.triangle(t2, f) * env * 0.28;
      }
      this.lowPass(d, 700);
      return buf;
    }
    genSelect() {
      const dur = 0.08;
      const buf = this.createBuffer(dur);
      const d = buf.getChannelData(0);
      for (let i = 0; i < d.length; i++) {
        const t2 = i / SAMPLE_RATE;
        d[i] = this.sine(t2, 800) * Math.exp(-t2 * 30) * 0.3;
      }
      return buf;
    }
    genKeycapThock() {
      const dur = 0.065;
      const buf = this.createBuffer(dur);
      const d = buf.getChannelData(0);
      for (let i = 0; i < d.length; i++) {
        const t2 = i / SAMPLE_RATE;
        const thock = this.sine(t2, 72 + 125 * Math.exp(-t2 * 95)) * Math.exp(-t2 * 48) * 0.45;
        const snap = this.noise() * Math.exp(-t2 * 140) * 0.18;
        d[i] = thock + snap;
      }
      this.lowPass(d, 1900);
      return buf;
    }
    genConfirm() {
      const dur = 0.2;
      const buf = this.createBuffer(dur);
      const d = buf.getChannelData(0);
      for (let i = 0; i < d.length; i++) {
        const t2 = i / SAMPLE_RATE;
        const f = 600 + 400 * (t2 / dur);
        d[i] = this.sine(t2, f) * Math.exp(-t2 * 10) * 0.4;
      }
      return buf;
    }
    genCancel() {
      const dur = 0.15;
      const buf = this.createBuffer(dur);
      const d = buf.getChannelData(0);
      for (let i = 0; i < d.length; i++) {
        const t2 = i / SAMPLE_RATE;
        const f = 600 - 300 * (t2 / dur);
        d[i] = this.sine(t2, f) * Math.exp(-t2 * 15) * 0.3;
      }
      return buf;
    }
    genVictoryFanfare() {
      const dur = 2;
      const buf = this.createBuffer(dur);
      const d = buf.getChannelData(0);
      const notes = [523.25, 659.25, 783.99, 1046.5];
      for (let i = 0; i < d.length; i++) {
        const t2 = i / SAMPLE_RATE;
        const noteIdx = Math.min(Math.floor(t2 * 3), notes.length - 1);
        const f = notes[noteIdx];
        const phase = t2 - noteIdx / 3;
        const env = this.envelope(phase, 0.02, 0.1, 0.5, 0.2, 0.33);
        d[i] = (this.sine(t2, f) * 0.5 + this.triangle(t2, f * 0.5) * 0.2 + this.sine(t2, f * 1.5) * 0.1) * env * 0.5;
      }
      return buf;
    }
    genKO() {
      const dur = 1;
      const buf = this.createBuffer(dur);
      const d = buf.getChannelData(0);
      for (let i = 0; i < d.length; i++) {
        const t2 = i / SAMPLE_RATE;
        const impact = this.sine(t2, 40 + 80 * Math.exp(-t2 * 10)) * Math.exp(-t2 * 5) * 0.7;
        const crack = this.noise() * Math.exp(-t2 * 30) * 0.5;
        const ring = this.sine(t2, 300) * Math.exp(-t2 * 3) * 0.15 * Math.sin(Math.PI * t2);
        d[i] = impact + crack + ring;
      }
      return buf;
    }
    genCharge() {
      const dur = 0.75;
      const buf = this.createBuffer(dur);
      const d = buf.getChannelData(0);
      for (let i = 0; i < d.length; i++) {
        const t2 = i / SAMPLE_RATE;
        const p = t2 / dur;
        const freq = 140 + 420 * p * p;
        const env = Math.sin(p * Math.PI);
        d[i] = (this.triangle(t2, freq) * 0.25 + this.sine(t2, freq * 1.5) * 0.16 + this.noise() * 0.04) * env;
      }
      this.lowPass(d, 2200);
      return buf;
    }
    genUltimate() {
      const dur = 1.25;
      const buf = this.createBuffer(dur);
      const d = buf.getChannelData(0);
      for (let i = 0; i < d.length; i++) {
        const t2 = i / SAMPLE_RATE;
        let sample = 0;
        if (t2 < 0.45) {
          const p = t2 / 0.45;
          const freq = 180 + 540 * p;
          sample = (this.triangle(t2, freq) * 0.22 + this.sine(t2, freq * 1.5) * 0.12) * p;
        } else {
          const pt = t2 - 0.45;
          const punch = this.sine(t2, 48 + 90 * Math.exp(-pt * 14)) * Math.exp(-pt * 4.5) * 0.55;
          const blast = this.noise() * Math.exp(-pt * 7.5) * 0.48;
          const brass = (this.triangle(t2, 293.66) + this.sine(t2, 440)) * Math.exp(-pt * 4) * 0.14;
          sample = Math.tanh(punch + blast + brass) * 0.85;
        }
        d[i] = sample;
      }
      this.lowPass(d, 3600);
      return buf;
    }
    genCountdown() {
      const dur = 0.15;
      const buf = this.createBuffer(dur);
      const d = buf.getChannelData(0);
      for (let i = 0; i < d.length; i++) {
        const t2 = i / SAMPLE_RATE;
        d[i] = this.sine(t2, 880) * Math.exp(-t2 * 20) * 0.3;
      }
      return buf;
    }
    genLevelUp() {
      const dur = 1.5;
      const buf = this.createBuffer(dur);
      const d = buf.getChannelData(0);
      const scale = [523.25, 587.33, 659.25, 783.99, 880, 1046.5];
      for (let i = 0; i < d.length; i++) {
        const t2 = i / SAMPLE_RATE;
        const noteIdx = Math.min(Math.floor(t2 * 5), scale.length - 1);
        const f = scale[noteIdx];
        const phase = t2 * 5 % 1;
        const env = this.envelope(phase, 0.01, 0.1, 0.5, 0.2, 0.2);
        d[i] = (this.sine(t2, f) + this.sine(t2, f * 1.5) * 0.3) * env * 0.35;
      }
      return buf;
    }
    // Element SFX
    genElementFire() {
      const dur = 0.5;
      const buf = this.createBuffer(dur);
      const d = buf.getChannelData(0);
      for (let i = 0; i < d.length; i++) {
        const t2 = i / SAMPLE_RATE;
        const crackle = this.noise() * (0.3 + 0.7 * Math.random()) * Math.exp(-t2 * 5);
        const whoosh = this.noise() * Math.sin(Math.PI * t2 / dur) * 0.3;
        d[i] = crackle * 0.3 + whoosh;
      }
      this.lowPass(d, 3e3);
      return buf;
    }
    genElementWater() {
      const dur = 0.5;
      const buf = this.createBuffer(dur);
      const d = buf.getChannelData(0);
      for (let i = 0; i < d.length; i++) {
        const t2 = i / SAMPLE_RATE;
        const splash = this.noise() * Math.exp(-t2 * 8) * 0.4;
        const bubble = this.sine(t2, 400 + 200 * this.sine(t2, 8)) * Math.exp(-t2 * 5) * 0.2;
        d[i] = splash + bubble;
      }
      this.lowPass(d, 2e3);
      return buf;
    }
    genElementLightning() {
      const dur = 0.4;
      const buf = this.createBuffer(dur);
      const d = buf.getChannelData(0);
      for (let i = 0; i < d.length; i++) {
        const t2 = i / SAMPLE_RATE;
        const zap = this.noise() * Math.exp(-t2 * 20) * 0.7;
        const buzz = this.square(t2, 100 + 50 * this.sine(t2, 20)) * Math.exp(-t2 * 10) * 0.2;
        const crack = (Math.random() > 0.95 ? 1 : 0) * Math.exp(-t2 * 15) * 0.3;
        d[i] = zap + buzz + crack;
      }
      return buf;
    }
    genElementWind() {
      const dur = 0.6;
      const buf = this.createBuffer(dur);
      const d = buf.getChannelData(0);
      for (let i = 0; i < d.length; i++) {
        const t2 = i / SAMPLE_RATE;
        const wind = this.noise() * Math.sin(Math.PI * t2 / dur) * 0.4;
        const whistle = this.sine(t2, 1e3 + 500 * this.sine(t2, 3)) * Math.sin(Math.PI * t2 / dur) * 0.1;
        d[i] = wind + whistle;
      }
      this.lowPass(d, 2500);
      return buf;
    }
    genElementIce() {
      const dur = 0.4;
      const buf = this.createBuffer(dur);
      const d = buf.getChannelData(0);
      for (let i = 0; i < d.length; i++) {
        const t2 = i / SAMPLE_RATE;
        const shatter = this.noise() * Math.exp(-t2 * 15) * 0.3;
        const crystal = this.sine(t2, 2e3 + 1e3 * Math.exp(-t2 * 10)) * Math.exp(-t2 * 8) * 0.3;
        const ring = this.sine(t2, 3e3) * Math.exp(-t2 * 5) * 0.1;
        d[i] = shatter + crystal + ring;
      }
      return buf;
    }
    genElementEarth() {
      const dur = 0.5;
      const buf = this.createBuffer(dur);
      const d = buf.getChannelData(0);
      for (let i = 0; i < d.length; i++) {
        const t2 = i / SAMPLE_RATE;
        const rumble = this.sine(t2, 50 + 30 * this.noise()) * Math.exp(-t2 * 4) * 0.5;
        const crack = this.noise() * Math.exp(-t2 * 20) * 0.4;
        d[i] = rumble + crack;
      }
      this.lowPass(d, 1500);
      return buf;
    }
    genElementDark() {
      const dur = 0.6;
      const buf = this.createBuffer(dur);
      const d = buf.getChannelData(0);
      for (let i = 0; i < d.length; i++) {
        const t2 = i / SAMPLE_RATE;
        const drone = this.sine(t2, 80) * 0.3 * Math.sin(Math.PI * t2 / dur);
        const eerie = this.sine(t2, 300 + 100 * this.sine(t2, 2)) * Math.exp(-t2 * 3) * 0.15;
        const whisper = this.noise() * 0.05 * Math.sin(Math.PI * t2 / dur);
        d[i] = drone + eerie + whisper;
      }
      this.lowPass(d, 1200);
      return buf;
    }
    genElementLight() {
      const dur = 0.5;
      const buf = this.createBuffer(dur);
      const d = buf.getChannelData(0);
      for (let i = 0; i < d.length; i++) {
        const t2 = i / SAMPLE_RATE;
        const shimmer = this.sine(t2, 1500) * Math.exp(-t2 * 6) * 0.2;
        const sparkle = this.sine(t2, 3e3 + 500 * this.sine(t2, 10)) * Math.exp(-t2 * 8) * 0.15;
        const chime = this.sine(t2, 800) * Math.exp(-t2 * 4) * 0.2;
        d[i] = shimmer + sparkle + chime;
      }
      return buf;
    }
    // ---------------------------------------------------------------------------
    // Playback — BGM
    // ---------------------------------------------------------------------------
    playBGM(track) {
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
    stopBGM() {
      for (const node of this.bgmNodes) {
        try {
          node.stop();
        } catch {
        }
      }
      this.bgmNodes = [];
      this.currentBGM = null;
    }
    // ---------------------------------------------------------------------------
    // Playback — SFX
    // ---------------------------------------------------------------------------
    playSFX(type) {
      if (!this.ctx || !this.sfxGain) return;
      this.ensureResumed();
      const buffer = this.sfxBuffers.get(type);
      if (!buffer) return;
      const source = this.ctx.createBufferSource();
      source.buffer = buffer;
      source.connect(this.sfxGain);
      source.start();
    }
    playElementSFX(element) {
      const sfxMap = {
        fire: "element_fire",
        water: "element_water",
        lightning: "element_lightning",
        wind: "element_wind",
        ice: "element_ice",
        earth: "element_earth",
        dark: "element_dark",
        light: "element_light"
      };
      this.playSFX(sfxMap[element]);
    }
    // ---------------------------------------------------------------------------
    // Cleanup
    // ---------------------------------------------------------------------------
    dispose() {
      this.stopBGM();
      if (this.ctx) {
        this.ctx.close().catch(() => {
        });
      }
      this.bgmBuffers.clear();
      this.sfxBuffers.clear();
      this.initialized = false;
    }
  };

  // src/types.ts
  var ELEMENT_COLORS = {
    fire: "#FF4500",
    water: "#1E90FF",
    earth: "#8B4513",
    wind: "#00FF7F",
    lightning: "#FFD700",
    ice: "#00CED1",
    dark: "#4B0082",
    light: "#FFF8DC"
  };
  var ELEMENT_GLOW_COLORS = {
    fire: "#FF6347",
    water: "#4FC3F7",
    earth: "#DEB887",
    wind: "#98FB98",
    lightning: "#FFFF00",
    ice: "#E0FFFF",
    dark: "#9370DB",
    light: "#FFFACD"
  };

  // src/effects.ts
  function rand(min, max) {
    return min + Math.random() * (max - min);
  }
  function hexToRGBA(hex, alpha) {
    const r = parseInt(hex.slice(1, 3), 16);
    const g = parseInt(hex.slice(3, 5), 16);
    const b = parseInt(hex.slice(5, 7), 16);
    return `rgba(${r},${g},${b},${alpha})`;
  }
  var EffectsEngine = class {
    constructor() {
      this.particles = [];
      this.shakes = [];
      this.flashes = [];
      this.floatingTexts = [];
      // Pools for reuse
      this.MAX_PARTICLES = 2e3;
      this.MAX_FLOATING_TEXTS = 50;
      // HP bar animation state
      this.hpBars = /* @__PURE__ */ new Map();
      // Aura state per fighter
      this.auras = /* @__PURE__ */ new Map();
      // Manga action speed lines
      this.speedLines = { timer: 0, maxTimer: 0.45, color: "#FFD700" };
    }
    // ---------------------------------------------------------------------------
    // Update (call every frame)
    // ---------------------------------------------------------------------------
    update(dt) {
      this.updateParticles(dt);
      this.updateShakes(dt);
      this.updateFlashes(dt);
      this.updateFloatingTexts(dt);
      this.updateHpBars(dt);
      this.updateAuras(dt);
      if (this.speedLines.timer > 0) {
        this.speedLines.timer = Math.max(0, this.speedLines.timer - dt);
      }
    }
    triggerSpeedLines(color = "#FFD700", duration = 0.45) {
      this.speedLines.color = color;
      this.speedLines.maxTimer = duration;
      this.speedLines.timer = duration;
    }
    // ---------------------------------------------------------------------------
    // Particles
    // ---------------------------------------------------------------------------
    updateParticles(dt) {
      for (let i = this.particles.length - 1; i >= 0; i--) {
        const p = this.particles[i];
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.vy += p.gravity * dt;
        p.life -= dt;
        p.alpha = Math.max(0, p.life / p.maxLife);
        p.rotation += p.rotationSpeed * dt;
        p.size *= 1 - 0.5 * dt;
        if (p.life <= 0) {
          this.particles.splice(i, 1);
        }
      }
    }
    addParticle(p) {
      if (this.particles.length >= this.MAX_PARTICLES) return;
      this.particles.push({
        vx: p.vx ?? 0,
        vy: p.vy ?? 0,
        life: p.life ?? 1,
        maxLife: p.maxLife ?? p.life ?? 1,
        size: p.size ?? 4,
        color: p.color ?? "#FFFFFF",
        alpha: p.alpha ?? 1,
        rotation: p.rotation ?? 0,
        rotationSpeed: p.rotationSpeed ?? 0,
        gravity: p.gravity ?? 0,
        shape: p.shape ?? "circle",
        x: p.x,
        y: p.y
      });
    }
    // --- Particle Emitters ---
    emitHitSparks(x, y, count, color = "#FFD700") {
      for (let i = 0; i < count; i++) {
        const angle = rand(0, Math.PI * 2);
        const speed = rand(100, 500);
        this.addParticle({
          x: x + rand(-10, 10),
          y: y + rand(-10, 10),
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed,
          life: rand(0.2, 0.6),
          size: rand(2, 6),
          color,
          gravity: 300,
          shape: "spark",
          rotationSpeed: rand(-10, 10)
        });
      }
    }
    emitElementParticles(x, y, element, count = 30) {
      const color = ELEMENT_COLORS[element];
      const glow = ELEMENT_GLOW_COLORS[element];
      for (let i = 0; i < count; i++) {
        const angle = rand(0, Math.PI * 2);
        let speed, gravity, shape, life;
        switch (element) {
          case "fire":
            speed = rand(50, 200);
            gravity = -150;
            shape = "circle";
            life = rand(0.3, 0.8);
            break;
          case "water":
            speed = rand(80, 250);
            gravity = 400;
            shape = "circle";
            life = rand(0.4, 0.8);
            break;
          case "lightning":
            speed = rand(200, 600);
            gravity = 0;
            shape = "spark";
            life = rand(0.1, 0.3);
            break;
          case "ice":
            speed = rand(60, 180);
            gravity = 50;
            shape = "star";
            life = rand(0.5, 1);
            break;
          case "wind":
            speed = rand(100, 400);
            gravity = -50;
            shape = "ring";
            life = rand(0.3, 0.7);
            break;
          case "earth":
            speed = rand(80, 300);
            gravity = 600;
            shape = "square";
            life = rand(0.3, 0.6);
            break;
          case "dark":
            speed = rand(30, 120);
            gravity = -30;
            shape = "circle";
            life = rand(0.6, 1.2);
            break;
          case "light":
            speed = rand(100, 350);
            gravity = -100;
            shape = "star";
            life = rand(0.3, 0.8);
            break;
        }
        this.addParticle({
          x: x + rand(-20, 20),
          y: y + rand(-20, 20),
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed,
          life,
          size: rand(3, 10),
          color: Math.random() > 0.5 ? color : glow,
          gravity,
          shape,
          rotationSpeed: rand(-5, 5)
        });
      }
    }
    emitDust(x, y, count = 10) {
      for (let i = 0; i < count; i++) {
        this.addParticle({
          x: x + rand(-30, 30),
          y: y + rand(-5, 5),
          vx: rand(-50, 50),
          vy: rand(-100, -20),
          life: rand(0.5, 1.2),
          size: rand(5, 15),
          color: "#C8B88A",
          gravity: 50,
          shape: "circle",
          alpha: 0.5
        });
      }
    }
    emitChargeParticles(x, y, element, count = 5) {
      const color = ELEMENT_GLOW_COLORS[element];
      for (let i = 0; i < count; i++) {
        const angle = rand(0, Math.PI * 2);
        const dist = rand(80, 150);
        this.addParticle({
          x: x + Math.cos(angle) * dist,
          y: y + Math.sin(angle) * dist,
          vx: -Math.cos(angle) * dist * 2,
          vy: -Math.sin(angle) * dist * 2,
          life: 0.5,
          size: rand(3, 7),
          color,
          gravity: 0,
          shape: "circle"
        });
      }
    }
    // ---------------------------------------------------------------------------
    // Screen Shake
    // ---------------------------------------------------------------------------
    updateShakes(dt) {
      for (let i = this.shakes.length - 1; i >= 0; i--) {
        const s = this.shakes[i];
        s.elapsed += dt;
        if (s.elapsed >= s.duration) {
          this.shakes.splice(i, 1);
          continue;
        }
        const progress = s.elapsed / s.duration;
        const currentIntensity = s.intensity * Math.pow(1 - progress, s.decay);
        s.offsetX = (Math.random() * 2 - 1) * currentIntensity;
        s.offsetY = (Math.random() * 2 - 1) * currentIntensity;
      }
    }
    addScreenShake(intensity, duration, decay = 2) {
      this.shakes.push({
        intensity,
        duration,
        elapsed: 0,
        offsetX: 0,
        offsetY: 0,
        decay
      });
    }
    getShakeOffset() {
      let x = 0, y = 0;
      for (const s of this.shakes) {
        x += s.offsetX;
        y += s.offsetY;
      }
      return { x, y };
    }
    // --- Convenience shake presets ---
    shakeLightHit() {
      this.addScreenShake(5, 0.15, 3);
    }
    shakeHeavyHit() {
      this.addScreenShake(12, 0.3, 2);
    }
    shakeCritical() {
      this.addScreenShake(25, 0.5, 1.5);
    }
    shakeUltimate() {
      this.addScreenShake(35, 0.8, 1.2);
    }
    // ---------------------------------------------------------------------------
    // Flash Effects
    // ---------------------------------------------------------------------------
    updateFlashes(dt) {
      for (let i = this.flashes.length - 1; i >= 0; i--) {
        const f = this.flashes[i];
        f.elapsed += dt;
        if (f.elapsed >= f.duration) {
          this.flashes.splice(i, 1);
          continue;
        }
        const half = f.duration / 2;
        if (f.elapsed < half) {
          f.alpha = f.elapsed / half * 0.4;
        } else {
          f.alpha = (1 - (f.elapsed - half) / half) * 0.4;
        }
      }
    }
    addFlash(color, duration) {
      this.flashes.push({
        color,
        alpha: 0,
        duration,
        elapsed: 0
      });
    }
    flashElement(element, duration = 0.2) {
      this.addFlash(ELEMENT_COLORS[element], duration);
    }
    // ---------------------------------------------------------------------------
    // Floating Text
    // ---------------------------------------------------------------------------
    updateFloatingTexts(dt) {
      for (let i = this.floatingTexts.length - 1; i >= 0; i--) {
        const ft = this.floatingTexts[i];
        ft.y += ft.vy * dt;
        ft.life -= dt;
        ft.alpha = Math.max(0, ft.life / ft.maxLife);
        if (ft.life <= 0) {
          this.floatingTexts.splice(i, 1);
        }
      }
    }
    addFloatingText(text, x, y, color = "#FFFFFF", fontSize = 32, duration = 1.5) {
      if (this.floatingTexts.length >= this.MAX_FLOATING_TEXTS) return;
      this.floatingTexts.push({
        text,
        x: x + rand(-20, 20),
        y,
        vy: -80,
        alpha: 1,
        color,
        fontSize,
        life: duration,
        maxLife: duration
      });
    }
    showDamageNumber(x, y, damage, critical = false) {
      const color = critical ? "#FF4444" : "#FFFFFF";
      const size = critical ? 48 : 36;
      const text = critical ? `${damage}!` : `${damage}`;
      this.addFloatingText(text, x, y, color, size);
    }
    showMissText(x, y) {
      this.addFloatingText("MISS", x, y, "#888888", 30, 1);
    }
    showHealText(x, y, amount) {
      this.addFloatingText(`+${amount}`, x, y, "#00FF00", 32);
    }
    showComboText(x, y, combo) {
      this.addFloatingText(`${combo} COMBO!`, x, y, "#FFD700", 40 + combo * 2, 2);
    }
    // ---------------------------------------------------------------------------
    // HP Bar Animation
    // ---------------------------------------------------------------------------
    updateHpBars(dt) {
      for (const [, bar] of this.hpBars) {
        if (Math.abs(bar.current - bar.target) < 0.5) {
          bar.current = bar.target;
        } else {
          const diff = bar.target - bar.current;
          bar.current += diff * bar.speed * dt;
        }
      }
    }
    setHpBarTarget(id, target, speed = 5) {
      const bar = this.hpBars.get(id);
      if (bar) {
        bar.target = target;
        bar.speed = speed;
      } else {
        this.hpBars.set(id, { current: target, target, speed });
      }
    }
    getHpBarValue(id) {
      return this.hpBars.get(id)?.current ?? 0;
    }
    initHpBar(id, value) {
      this.hpBars.set(id, { current: value, target: value, speed: 5 });
    }
    // ---------------------------------------------------------------------------
    // Aura Effects
    // ---------------------------------------------------------------------------
    updateAuras(dt) {
      for (const [, aura] of this.auras) {
        aura.phase += dt * 2;
      }
    }
    setAura(id, element, intensity) {
      const existing = this.auras.get(id);
      if (existing) {
        existing.element = element;
        existing.intensity = intensity;
      } else {
        this.auras.set(id, { element, intensity, phase: 0 });
      }
    }
    removeAura(id) {
      this.auras.delete(id);
    }
    // ---------------------------------------------------------------------------
    // Rendering
    // ---------------------------------------------------------------------------
    render(ctx, canvasWidth, canvasHeight) {
      const shake = this.getShakeOffset();
      if (shake.x !== 0 || shake.y !== 0) {
        ctx.save();
        ctx.translate(shake.x, shake.y);
      }
      this.renderParticles(ctx);
      this.renderFloatingTexts(ctx);
      if (shake.x !== 0 || shake.y !== 0) {
        ctx.restore();
      }
      this.renderFlashes(ctx, canvasWidth, canvasHeight);
      this.renderSpeedLines(ctx, canvasWidth, canvasHeight);
    }
    renderSpeedLines(ctx, w, h) {
      if (this.speedLines.timer <= 0) return;
      const progress = this.speedLines.timer / Math.max(0.01, this.speedLines.maxTimer);
      const cx = w * 0.5;
      const cy = h * 0.48;
      const outerR = Math.hypot(w, h) * 0.65;
      const innerR = Math.min(w, h) * 0.24;
      ctx.save();
      ctx.globalAlpha = progress * 0.65;
      ctx.strokeStyle = this.speedLines.color;
      const count = 42;
      const spin = (1 - progress) * 0.4;
      for (let i = 0; i < count; i++) {
        const a = i / count * Math.PI * 2 + spin;
        const r0 = innerR + i * 19 % 45;
        ctx.lineWidth = i % 3 === 0 ? 3.5 : 1.5;
        ctx.beginPath();
        ctx.moveTo(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0);
        ctx.lineTo(cx + Math.cos(a) * outerR, cy + Math.sin(a) * outerR);
        ctx.stroke();
      }
      ctx.restore();
    }
    renderParticles(ctx) {
      for (const p of this.particles) {
        if (p.alpha <= 0) continue;
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rotation);
        ctx.globalAlpha = p.alpha;
        switch (p.shape) {
          case "circle":
            ctx.beginPath();
            ctx.fillStyle = p.color;
            ctx.arc(0, 0, p.size, 0, Math.PI * 2);
            ctx.fill();
            break;
          case "square":
            ctx.fillStyle = p.color;
            ctx.fillRect(-p.size / 2, -p.size / 2, p.size, p.size);
            break;
          case "star":
            this.drawStar(ctx, 0, 0, p.size, p.color);
            break;
          case "spark":
            ctx.strokeStyle = p.color;
            ctx.lineWidth = Math.max(1, p.size / 3);
            ctx.beginPath();
            ctx.moveTo(-p.size, 0);
            ctx.lineTo(p.size, 0);
            ctx.stroke();
            ctx.beginPath();
            ctx.moveTo(0, -p.size * 0.5);
            ctx.lineTo(0, p.size * 0.5);
            ctx.stroke();
            break;
          case "ring":
            ctx.strokeStyle = p.color;
            ctx.lineWidth = Math.max(1, p.size / 4);
            ctx.beginPath();
            ctx.arc(0, 0, p.size, 0, Math.PI * 2);
            ctx.stroke();
            break;
        }
        ctx.restore();
      }
    }
    drawStar(ctx, x, y, size, color) {
      ctx.fillStyle = color;
      ctx.beginPath();
      for (let i = 0; i < 5; i++) {
        const angle = i * 4 * Math.PI / 5 - Math.PI / 2;
        const px = x + Math.cos(angle) * size;
        const py = y + Math.sin(angle) * size;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fill();
    }
    renderFloatingTexts(ctx) {
      for (const ft of this.floatingTexts) {
        if (ft.alpha <= 0) continue;
        const age = 1 - ft.life / Math.max(0.01, ft.maxLife);
        const pop = age < 0.14 ? 0.8 + age / 0.14 * 0.45 : age < 0.28 ? 1.25 - (age - 0.14) / 0.14 * 0.25 : 1;
        ctx.save();
        ctx.globalAlpha = ft.alpha;
        ctx.translate(ft.x, ft.y);
        ctx.scale(pop, pop);
        ctx.font = `900 ${ft.fontSize}px 'Orbitron', 'Noto Sans JP', sans-serif`;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.shadowColor = ft.color;
        ctx.shadowBlur = 12;
        ctx.strokeStyle = "#070a14";
        ctx.lineWidth = 6;
        ctx.lineJoin = "round";
        ctx.strokeText(ft.text, 0, 0);
        ctx.fillStyle = ft.color;
        ctx.fillText(ft.text, 0, 0);
        ctx.restore();
      }
    }
    renderFlashes(ctx, w, h) {
      for (const f of this.flashes) {
        if (f.alpha <= 0) continue;
        ctx.save();
        ctx.globalAlpha = f.alpha;
        ctx.fillStyle = f.color;
        ctx.fillRect(0, 0, w, h);
        ctx.restore();
      }
    }
    // ---------------------------------------------------------------------------
    // Aura Rendering
    // ---------------------------------------------------------------------------
    renderAura(ctx, id, x, y, width, height) {
      const aura = this.auras.get(id);
      if (!aura || aura.intensity <= 0) return;
      const color = ELEMENT_GLOW_COLORS[aura.element];
      const phase = aura.phase;
      const intensity = aura.intensity;
      ctx.save();
      const gradient = ctx.createRadialGradient(
        x,
        y - height * 0.3,
        width * 0.2,
        x,
        y - height * 0.3,
        width * 0.8 + Math.sin(phase) * 20
      );
      gradient.addColorStop(0, hexToRGBA(color, 0.3 * intensity));
      gradient.addColorStop(0.5, hexToRGBA(color, 0.15 * intensity));
      gradient.addColorStop(1, hexToRGBA(color, 0));
      ctx.fillStyle = gradient;
      ctx.beginPath();
      ctx.ellipse(
        x,
        y - height * 0.3,
        width * 0.8 + Math.sin(phase) * 20,
        height * 0.6 + Math.cos(phase * 1.3) * 10,
        0,
        0,
        Math.PI * 2
      );
      ctx.fill();
      for (let i = 0; i < 5; i++) {
        const wispPhase = phase + i * 1.2;
        const wispX = x + Math.sin(wispPhase * 2) * width * 0.3;
        const wispY = y - wispPhase * 50 % (height * 0.8);
        const wispAlpha = (1 - wispPhase * 50 % (height * 0.8) / (height * 0.8)) * intensity * 0.5;
        ctx.beginPath();
        ctx.arc(wispX, wispY, 3 + Math.sin(wispPhase * 3) * 2, 0, Math.PI * 2);
        ctx.fillStyle = hexToRGBA(color, wispAlpha);
        ctx.fill();
      }
      ctx.restore();
    }
    // ---------------------------------------------------------------------------
    // Cleanup
    // ---------------------------------------------------------------------------
    clear() {
      this.particles = [];
      this.shakes = [];
      this.flashes = [];
      this.floatingTexts = [];
    }
    clearAll() {
      this.clear();
      this.hpBars.clear();
      this.auras.clear();
    }
  };

  // src/engines/physics_sim.ts
  var PhysicsSimEngine = class {
    constructor() {
      this.wasm = null;
      this.hitstopRemaining = 0;
      this.bodies = {
        p1: { pos: 0, vel: 0, target: 0 },
        cpu: { pos: 0, vel: 0, target: 0 }
      };
      this.rings = [];
      this.projectiles = [];
    }
    async init() {
      try {
        const resp = await fetch("dist/physics_engine.wasm");
        if (!resp.ok) return;
        const buf = await resp.arrayBuffer();
        const res = await WebAssembly.instantiate(buf);
        const exp = res.instance.exports;
        if (exp && typeof exp.calc_knockback === "function") {
          this.wasm = exp;
        }
      } catch {
      }
    }
    isWasmActive() {
      return this.wasm !== null;
    }
    /**
     * Computes knockback displacement using physics_engine.wasm and applies spring impulse.
     */
    applyImpactKnockback(target, dmg, combo, skillType) {
      const code = skillType === "ultimate" ? 3 : skillType === "special" ? 2 : 1;
      const kb = this.wasm ? this.wasm.calc_knockback(Math.round(dmg), combo, code) : Math.round(dmg / 5) + combo * 3 + (code === 3 ? 36 : code === 2 ? 20 : 8);
      const dir = target === "cpu" ? 1 : -1;
      this.bodies[target].vel += dir * kb * 12;
      this.hitstopRemaining = Math.max(
        this.hitstopRemaining,
        skillType === "ultimate" ? 0.11 : skillType === "special" ? 0.06 : 0.03
      );
      return kb;
    }
    /**
     * Computes Perfect Parry counter damage using physics_engine.wasm.
     */
    computeParryReflect(bossAtk, combo, timingScore) {
      if (this.wasm) {
        return this.wasm.calc_parry_reflect(Math.round(bossAtk), combo, timingScore);
      }
      return Math.round(bossAtk * (110 + timingScore + combo * 5) / 100);
    }
    spawnShockwave(x, y, element, maxRadius = 115) {
      this.rings.push({
        x,
        y,
        radius: 14,
        maxRadius,
        color: ELEMENT_COLORS[element] || "#FFD700",
        alpha: 0.9,
        lineWidth: 6
      });
    }
    launchProjectile(fromX, toX, y, element, isUltimate) {
      const dir = toX >= fromX ? 1 : -1;
      this.projectiles.push({
        x: fromX,
        y,
        vx: dir * (isUltimate ? 1150 : 860),
        vy: 0,
        radius: isUltimate ? 20 : 12,
        color: ELEMENT_COLORS[element] || "#FF5C77",
        life: 0.45,
        maxLife: 0.45,
        trail: []
      });
    }
    consumeHitstop(dt) {
      if (this.hitstopRemaining <= 0) return false;
      this.hitstopRemaining = Math.max(0, this.hitstopRemaining - dt);
      return true;
    }
    update(dt) {
      const stepDt = Math.min(0.033, dt);
      ["p1", "cpu"].forEach((key) => {
        const b = this.bodies[key];
        if (this.wasm) {
          b.vel = this.wasm.step_spring_vel(
            Math.round(b.pos),
            Math.round(b.vel),
            Math.round(b.target),
            28,
            18
          );
        } else {
          const accel = (b.target - b.pos) * 0.28;
          b.vel = b.vel * 0.82 + accel;
        }
        b.pos += b.vel * stepDt;
        if (Math.abs(b.pos) < 0.4 && Math.abs(b.vel) < 0.4) {
          b.pos = 0;
          b.vel = 0;
        }
      });
      for (let i = this.rings.length - 1; i >= 0; i--) {
        const r = this.rings[i];
        r.radius += (r.maxRadius - r.radius) * Math.min(1, stepDt * 9.5);
        r.alpha -= stepDt * 2.1;
        r.lineWidth = Math.max(1, r.lineWidth * (1 - stepDt * 3));
        if (r.alpha <= 0) {
          this.rings.splice(i, 1);
        }
      }
      for (let i = this.projectiles.length - 1; i >= 0; i--) {
        const p = this.projectiles[i];
        p.trail.push({ x: p.x, y: p.y });
        if (p.trail.length > 8) p.trail.shift();
        p.x += p.vx * stepDt;
        p.y += p.vy * stepDt;
        p.life -= stepDt;
        if (p.life <= 0) {
          this.projectiles.splice(i, 1);
        }
      }
    }
    getOffsetX(fighter) {
      return this.bodies[fighter].pos;
    }
    render(ctx) {
      for (const r of this.rings) {
        ctx.save();
        ctx.globalAlpha = Math.max(0, r.alpha);
        ctx.strokeStyle = r.color;
        ctx.lineWidth = r.lineWidth;
        ctx.beginPath();
        ctx.arc(r.x, r.y, r.radius, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }
      for (const p of this.projectiles) {
        ctx.save();
        const alpha = Math.max(0, p.life / p.maxLife);
        for (let i = 0; i < p.trail.length; i++) {
          const pt = p.trail[i];
          const ratio = (i + 1) / p.trail.length;
          ctx.globalAlpha = alpha * ratio * 0.45;
          ctx.fillStyle = p.color;
          ctx.beginPath();
          ctx.arc(pt.x, pt.y, p.radius * ratio, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.globalAlpha = alpha;
        ctx.fillStyle = "#FFFFFF";
        ctx.shadowColor = p.color;
        ctx.shadowBlur = 18;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.radius * 0.72, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    }
    reset() {
      this.hitstopRemaining = 0;
      this.bodies.p1 = { pos: 0, vel: 0, target: 0 };
      this.bodies.cpu = { pos: 0, vel: 0, target: 0 };
      this.rings = [];
      this.projectiles = [];
    }
  };

  // src/engines/pronunciation_engine.ts
  var SPEAKER_PREFIX_RE = /(?:^|[\s\n|])(A:|B:|男の人:|女の人:|先生:|山田:|客:|店員:|役員:|広報部長:|社長:|企画部長:|上司:|佐藤:|部下:|採用責任者:)/g;
  var SPEAKER_B_RE = /^(B:|女の人:|客:|部下:|採用責任者:)/;
  function sanitizeSpeechText(raw) {
    if (!raw) return "";
    let text = raw.replace(/[🔊🐢🎙️💡⚠️⭐🔥💬⚡⚔️]/g, " ").replace(/【[^】]*】/g, " ").replace(/[＿_]{2,}/g, ", ").replace(/\r?\n+/g, "\u3002 ").replace(/\s{2,}/g, " ").trim();
    if (!text || /^[,.\s。、]+$/.test(text)) return "";
    return text;
  }
  function splitSpeechChunks(text, maxLen = 165) {
    if (text.length <= maxLen) return [text];
    const rawParts = text.split(/(?<=[。！？.!?])\s*/).filter(Boolean);
    const chunks = [];
    let buf = "";
    for (const part of rawParts) {
      if (part.length > maxLen) {
        if (buf) {
          chunks.push(buf.trim());
          buf = "";
        }
        for (let i = 0; i < part.length; i += maxLen) {
          chunks.push(part.slice(i, i + maxLen).trim());
        }
        continue;
      }
      if ((buf + " " + part).trim().length > maxLen) {
        if (buf) chunks.push(buf.trim());
        buf = part;
      } else {
        buf = buf ? `${buf} ${part}` : part;
      }
    }
    if (buf.trim()) chunks.push(buf.trim());
    return chunks.length > 0 ? chunks : [text.slice(0, maxLen)];
  }
  var PronunciationEngine = class {
    constructor() {
      this.lastRate = 0.92;
      this.warnedLocales = /* @__PURE__ */ new Set();
      this.missingVoiceHandler = null;
      this.activeAudio = null;
      this.activeWebAudioSource = null;
      this.speechCtx = null;
      this.playGeneration = 0;
      this.speechTimer = null;
      this.blobUrlCache = /* @__PURE__ */ new Map();
      this.arrayBufCache = /* @__PURE__ */ new Map();
    }
    setRate(rate) {
      this.lastRate = Math.max(0.55, Math.min(1.35, rate));
    }
    getRate() {
      return this.lastRate;
    }
    onMissingVoice(handler) {
      this.missingVoiceHandler = handler;
    }
    /**
     * Call during user gestures so HTMLAudio/AudioContext can play TTS reliably in WebView2 & Chrome.
     */
    unlock() {
      try {
        if (this.speechCtx && this.speechCtx.state === "suspended") {
          this.speechCtx.resume().catch(() => {
          });
        }
        if (typeof window !== "undefined" && "speechSynthesis" in window) {
          window.speechSynthesis.getVoices();
        }
      } catch {
      }
    }
    getVoiceAvailability(locale = "ja-JP") {
      if (typeof window === "undefined") return "unsupported";
      if (!("speechSynthesis" in window)) return "unsupported";
      try {
        const voices = window.speechSynthesis.getVoices();
        if (!voices || voices.length === 0) return "loading";
        const prefix = locale.split("-")[0].toLowerCase();
        return voices.some((v) => v.lang.toLowerCase().startsWith(prefix)) ? "available" : "missing";
      } catch {
        return "unsupported";
      }
    }
    stopAll() {
      this.playGeneration += 1;
      if (this.speechTimer != null) {
        window.clearTimeout(this.speechTimer);
        this.speechTimer = null;
      }
      if (this.activeAudio) {
        try {
          this.activeAudio.pause();
          this.activeAudio.currentTime = 0;
          this.activeAudio.src = "";
        } catch {
        }
        this.activeAudio = null;
      }
      if (this.activeWebAudioSource) {
        try {
          this.activeWebAudioSource.stop();
        } catch {
        }
        this.activeWebAudioSource = null;
      }
      try {
        if (typeof window !== "undefined" && "speechSynthesis" in window) {
          window.speechSynthesis.cancel();
        }
      } catch {
      }
    }
    /**
     * Speaks text clearly at the chosen speed in any BCP-47 speech locale.
     * Automatically handles multi-speaker dialogs, server neural /api/tts audio,
     * Web Audio fallback, and Chrome-safe offline SpeechSynthesis fallback.
     */
    speak(text, locale = "ja-JP", rateOverride, fallbackPhonetic) {
      if (typeof window === "undefined") return false;
      const cleanRaw = (text || "").trim();
      if (!cleanRaw) return false;
      const prefix = locale.split("-")[0].toLowerCase();
      if (prefix === "ja" && SPEAKER_PREFIX_RE.test(cleanRaw)) {
        SPEAKER_PREFIX_RE.lastIndex = 0;
        const segments = cleanRaw.split(/(?=(?:A:|B:|男の人:|女の人:|先生:|山田:|客:|店員:|役員:|広報部長:|社長:|企画部長:|上司:|佐藤:|部下:|採用責任者:))/g).map((s) => s.trim()).filter(Boolean);
        if (segments.length > 1) {
          const parsed = segments.map((seg, idx) => {
            const isB = SPEAKER_B_RE.test(seg) || idx % 2 === 1;
            const cleaned = sanitizeSpeechText(
              seg.replace(
                /^(A:|B:|男の人:|女の人:|先生:|山田:|客:|店員:|役員:|広報部長:|社長:|企画部長:|上司:|佐藤:|部下:|採用責任者:)\s*/g,
                ""
              )
            );
            return { speaker: isB ? "B" : "A", text: cleaned };
          }).filter((l) => l.text.length > 0);
          if (parsed.length > 0) {
            this.speakDialog(parsed, rateOverride, locale);
            return true;
          }
        }
      }
      SPEAKER_PREFIX_RE.lastIndex = 0;
      const clean = sanitizeSpeechText(
        cleanRaw.replace(
          /^(A:|B:|男の人:|女の人:|先生:|山田:|客:|店員:|役員:|広報部長:|社長:|企画部長:|上司:|佐藤:|部下:|採用責任者:)\s*/g,
          ""
        )
      );
      if (!clean) return false;
      const rate = Math.max(0.55, Math.min(1.35, rateOverride ?? this.lastRate));
      this.stopAll();
      const gen = this.playGeneration;
      const chunks = splitSpeechChunks(clean, 165);
      void this.playSequenceWithFallback(
        chunks.map((c) => ({ text: c, rate, pitch: 1 })),
        locale,
        gen,
        fallbackPhonetic
      );
      return true;
    }
    /**
     * Speaks multi-speaker alternating dialog sequentially so speakers never cut off each other.
     */
    speakDialog(lines, rateOverride, locale = "ja-JP") {
      if (typeof window === "undefined") return;
      const rate = Math.max(0.55, Math.min(1.35, rateOverride ?? this.lastRate));
      const items = [];
      for (const line of lines) {
        const cleaned = sanitizeSpeechText(line.text);
        if (!cleaned) continue;
        for (const chunk of splitSpeechChunks(cleaned, 165)) {
          items.push({
            text: chunk,
            rate: line.speaker === "B" ? Math.min(1.35, rate * 1.03) : rate,
            pitch: line.speaker === "B" ? 0.88 : 1.06
          });
        }
      }
      if (items.length === 0) return;
      this.stopAll();
      const gen = this.playGeneration;
      void this.playSequenceWithFallback(items, locale, gen);
    }
    /**
     * Articulates a phrase slowly (0.65x) so learners can hear each syllable distinctly.
     */
    speakSlowClear(text, locale = "ja-JP", fallbackPhonetic) {
      this.speak(text, locale, 0.65, fallbackPhonetic);
    }
    async playSequenceWithFallback(items, locale, gen, fallbackPhonetic) {
      for (let i = 0; i < items.length; i++) {
        if (this.playGeneration !== gen) return;
        const item = items[i];
        const okServer = await this.playServerTTSChunk(item.text, locale, item.rate, gen);
        if (this.playGeneration !== gen) return;
        if (!okServer) {
          const remaining = items.slice(i);
          this.playBrowserSpeechFallback(remaining, locale, gen, fallbackPhonetic);
          return;
        }
        if (i < items.length - 1) {
          await new Promise((r) => window.setTimeout(r, 110));
        }
      }
    }
    async fetchTTSAudioBytes(text, locale) {
      const key = `${locale}|${text}`;
      const existingBuf = this.arrayBufCache.get(key);
      if (existingBuf) return existingBuf;
      try {
        const controller = typeof AbortController !== "undefined" ? new AbortController() : null;
        const timeoutId = controller ? window.setTimeout(() => controller.abort(), 6e3) : 0;
        const url = `/api/tts?lang=${encodeURIComponent(locale)}&text=${encodeURIComponent(text)}`;
        const res = await fetch(url, controller ? { signal: controller.signal } : void 0);
        if (timeoutId) window.clearTimeout(timeoutId);
        if (!res.ok) return null;
        const buf = await res.arrayBuffer();
        if (!buf || buf.byteLength < 128) return null;
        if (this.arrayBufCache.size >= 150) {
          const oldestKey = this.arrayBufCache.keys().next().value;
          if (oldestKey) {
            this.arrayBufCache.delete(oldestKey);
            const oldUrl = this.blobUrlCache.get(oldestKey);
            if (oldUrl) {
              URL.revokeObjectURL(oldUrl);
              this.blobUrlCache.delete(oldestKey);
            }
          }
        }
        this.arrayBufCache.set(key, buf);
        return buf;
      } catch {
        return null;
      }
    }
    async playServerTTSChunk(text, locale, rate, gen) {
      const buf = await this.fetchTTSAudioBytes(text, locale);
      if (!buf || this.playGeneration !== gen) return false;
      const key = `${locale}|${text}`;
      let blobUrl = this.blobUrlCache.get(key);
      if (!blobUrl) {
        blobUrl = URL.createObjectURL(new Blob([buf], { type: "audio/mpeg" }));
        this.blobUrlCache.set(key, blobUrl);
      }
      const htmlPlayed = await new Promise((resolve) => {
        if (this.playGeneration !== gen) {
          resolve(false);
          return;
        }
        const audio = new Audio();
        audio.preload = "auto";
        audio.src = blobUrl;
        audio.playbackRate = rate;
        try {
          audio.preservesPitch = true;
        } catch {
        }
        this.activeAudio = audio;
        let done = false;
        const finish = (ok) => {
          if (done) return;
          done = true;
          if (this.activeAudio === audio) this.activeAudio = null;
          resolve(ok);
        };
        audio.onended = () => finish(true);
        audio.onerror = () => finish(false);
        const p = audio.play();
        if (p && typeof p.catch === "function") {
          p.catch(() => finish(false));
        }
      });
      if (htmlPlayed) return true;
      if (this.playGeneration !== gen) return false;
      return this.playBufferViaWebAudio(buf.slice(0), rate, gen);
    }
    async playBufferViaWebAudio(buf, rate, gen) {
      try {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return false;
        if (!this.speechCtx) {
          this.speechCtx = new AC();
        }
        if (this.speechCtx.state === "suspended") {
          await this.speechCtx.resume();
        }
        const decoded = await this.speechCtx.decodeAudioData(buf);
        if (this.playGeneration !== gen) return false;
        return await new Promise((resolve) => {
          if (!this.speechCtx || this.playGeneration !== gen) {
            resolve(false);
            return;
          }
          const src = this.speechCtx.createBufferSource();
          src.buffer = decoded;
          src.playbackRate.value = rate;
          src.connect(this.speechCtx.destination);
          this.activeWebAudioSource = src;
          src.onended = () => {
            if (this.activeWebAudioSource === src) this.activeWebAudioSource = null;
            resolve(true);
          };
          src.start();
        });
      } catch {
        return false;
      }
    }
    playBrowserSpeechFallback(items, locale, gen, fallbackPhonetic) {
      if (typeof window === "undefined" || !("speechSynthesis" in window)) {
        if (!this.warnedLocales.has(locale)) {
          this.warnedLocales.add(locale);
          this.missingVoiceHandler?.(locale);
        }
        return;
      }
      const synth = window.speechSynthesis;
      try {
        synth.cancel();
      } catch {
      }
      this.speechTimer = window.setTimeout(() => {
        if (this.playGeneration !== gen) return;
        try {
          if (synth.paused) synth.resume();
          const voices = synth.getVoices();
          const prefix = locale.split("-")[0].toLowerCase();
          const matched = voices.find((v) => v.lang.toLowerCase().startsWith(prefix));
          const englishVoice = voices.find((v) => v.lang.toLowerCase().startsWith("en"));
          for (const item of items) {
            let speakStr = item.text;
            let targetLang = locale;
            let chosenVoice = matched;
            if (!matched && voices.length > 0 && prefix !== "en") {
              if (!this.warnedLocales.has(locale)) {
                this.warnedLocales.add(locale);
                this.missingVoiceHandler?.(locale);
              }
              if (fallbackPhonetic && /[a-zA-Z]/.test(fallbackPhonetic)) {
                speakStr = fallbackPhonetic.replace(/\s*\([^)]*\)/g, "").trim();
                if (englishVoice) {
                  chosenVoice = englishVoice;
                  targetLang = englishVoice.lang;
                }
              } else if (/^[\u0000-\u024f\s.,!?-]+$/.test(speakStr) && englishVoice) {
                chosenVoice = englishVoice;
                targetLang = englishVoice.lang;
              }
            }
            const utter = new SpeechSynthesisUtterance(speakStr);
            utter.lang = targetLang;
            utter.rate = item.rate;
            utter.pitch = item.pitch;
            if (chosenVoice) utter.voice = chosenVoice;
            synth.speak(utter);
          }
        } catch {
        }
      }, 45);
    }
    /**
     * Runs a quick 4.2-second shadowing recognition attempt via browser SpeechRecognition
     * when available, falling back cleanly when unavailable.
     */
    async runShadowingCheck(expectedText, locale = "ja-JP") {
      if (typeof window === "undefined") {
        return { supported: false, transcript: "", score: 0, feedback: "Browser audio tidak tersedia." };
      }
      const win = window;
      const Rec = win.SpeechRecognition || win.webkitSpeechRecognition;
      if (!Rec) {
        return {
          supported: false,
          transcript: "",
          score: 80,
          feedback: "Mode Shadowing Mandiri aktif (SpeechRecognition tidak tersedia di browser ini \u2014 ucapkan lantang mengikuti audio 0.65x!)."
        };
      }
      return new Promise((resolve) => {
        let settled = false;
        const rec = new Rec();
        rec.lang = locale;
        rec.interimResults = false;
        rec.maxAlternatives = 1;
        const timer = window.setTimeout(() => {
          if (settled) return;
          settled = true;
          try {
            rec.stop();
          } catch {
          }
          resolve({
            supported: true,
            transcript: "",
            score: 0,
            feedback: "Tidak ada suara terdeteksi. Pastikan mikrofon aktif dan ucapkan lebih dekat."
          });
        }, 4200);
        rec.onresult = (ev) => {
          if (settled) return;
          settled = true;
          window.clearTimeout(timer);
          const spoken = String(ev.results?.[0]?.[0]?.transcript || "").trim();
          const score = this.computeSimilarityScore(expectedText, spoken);
          const feedback = score >= 80 ? `Sangat Jelas! Terdengar: "${spoken}"` : score >= 45 ? `Bagus, cukup mirip! Terdengar: "${spoken}"` : `Coba ulangi pelan (0.65x). Terdengar: "${spoken}"`;
          resolve({ supported: true, transcript: spoken, score, feedback });
        };
        rec.onerror = () => {
          if (settled) return;
          settled = true;
          window.clearTimeout(timer);
          resolve({
            supported: false,
            transcript: "",
            score: 75,
            feedback: "Izin mikrofon dilewati. Gunakan tombol 0.65x dan ucapkan berulang dengan lantang!"
          });
        };
        try {
          rec.start();
        } catch {
          settled = true;
          window.clearTimeout(timer);
          resolve({
            supported: false,
            transcript: "",
            score: 75,
            feedback: "Latih pelafalan mandiri dengan mengikuti tempo 0.65x."
          });
        }
      });
    }
    computeSimilarityScore(expected, actual) {
      const a = expected.toLowerCase().replace(/[\s。、,.!?！？]/g, "");
      const b = actual.toLowerCase().replace(/[\s。、,.!?！？]/g, "");
      if (!a || !b) return 0;
      if (a === b) return 100;
      let matches = 0;
      for (const ch of b) {
        if (a.includes(ch)) matches++;
      }
      return Math.min(98, Math.max(25, Math.round(matches / Math.max(a.length, b.length) * 100)));
    }
  };

  // src/engines/rhythm_engine.ts
  var RhythmTimingEngine = class {
    constructor() {
      this.bpm = 120;
      this.phase = 0;
    }
    // 0..1 within current beat
    setBpm(bpm) {
      this.bpm = Math.max(60, Math.min(200, bpm));
    }
    update(dt) {
      const beatsPerSec = this.bpm / 60;
      this.phase = (this.phase + dt * beatsPerSec) % 1;
    }
    /**
     * Normalized 0..1 beat intensity pulse peaking right on the beat downbeat.
     */
    getBeatPulse() {
      const dist = Math.min(this.phase, 1 - this.phase);
      return Math.max(0, 1 - dist * 4.5);
    }
    /**
     * Evaluates a combat strike or parry input against the current beat phase.
     */
    judgeTiming(responseMs) {
      const dist = Math.min(this.phase, 1 - this.phase);
      if (dist <= 0.14 || responseMs < 1800) {
        return { grade: "PERFECT", bonusPct: 12, label: "\u{1F3B5} ON BEAT PERFECT (+12%)" };
      }
      if (dist <= 0.28 || responseMs < 3500) {
        return { grade: "GREAT", bonusPct: 6, label: "\u2728 GREAT RHYTHM (+6%)" };
      }
      return { grade: "GOOD", bonusPct: 0, label: "GOOD" };
    }
  };

  // src/shaders.ts
  var SHADERS = {
    sakuraWaveVertex: (
      /* glsl */
      `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `
    ),
    sakuraWaveFragment: (
      /* glsl */
      `
    uniform float uTime;
    uniform float uPulse;
    varying vec2 vUv;

    void main() {
      vec2 p = vUv * 2.0 - 1.0;
      float r = length(p);

      // Japanese Seigaiha concentric wave resonance
      float wave = sin(r * 14.0 - uTime * 1.4) * 0.5 + 0.5;
      float horiz = sin(p.x * 8.0 + uTime * 0.7) * cos(p.y * 6.0 - uTime * 0.5);

      vec3 navy = vec3(0.039, 0.055, 0.102);
      vec3 gold = vec3(1.0, 0.84, 0.0);
      vec3 sakura = vec3(0.95, 0.38, 0.62);

      float goldMask = smoothstep(0.75, 1.0, wave) * (1.0 - smoothstep(0.15, 1.1, r));
      float sakuraMask = smoothstep(0.4, 0.95, horiz) * 0.18;

      vec3 col = navy + gold * goldMask * (0.14 + uPulse * 0.08) + sakura * sakuraMask;
      gl_FragColor = vec4(col, 0.55);
    }
  `
    )
  };

  // src/engines/webgl_fx.ts
  var WebGLAuraEngine = class {
    constructor() {
      this.gl = null;
      this.program = null;
      this.uTimeLoc = null;
      this.uPulseLoc = null;
      this.active = false;
    }
    mount(canvas) {
      if (!canvas) return false;
      try {
        const gl = canvas.getContext("webgl2", { alpha: true }) || canvas.getContext("webgl", { alpha: true });
        if (!gl) return false;
        const vs = this.compileShader(gl, gl.VERTEX_SHADER, SHADERS.sakuraWaveVertex);
        const fs = this.compileShader(gl, gl.FRAGMENT_SHADER, SHADERS.sakuraWaveFragment);
        if (!vs || !fs) return false;
        const prog = gl.createProgram();
        if (!prog) return false;
        gl.attachShader(prog, vs);
        gl.attachShader(prog, fs);
        gl.linkProgram(prog);
        if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return false;
        const verts = new Float32Array([
          -1,
          -1,
          0,
          0,
          1,
          -1,
          1,
          0,
          -1,
          1,
          0,
          1,
          1,
          1,
          1,
          1
        ]);
        const buf = gl.createBuffer();
        gl.bindBuffer(gl.ARRAY_BUFFER, buf);
        gl.bufferData(gl.ARRAY_BUFFER, verts, gl.STATIC_DRAW);
        gl.useProgram(prog);
        this.uTimeLoc = gl.getUniformLocation(prog, "uTime");
        this.uPulseLoc = gl.getUniformLocation(prog, "uPulse");
        const posAttr = gl.getAttribLocation(prog, "position");
        const uvAttr = gl.getAttribLocation(prog, "uv");
        if (posAttr >= 0) {
          gl.enableVertexAttribArray(posAttr);
          gl.vertexAttribPointer(posAttr, 2, gl.FLOAT, false, 16, 0);
        }
        if (uvAttr >= 0) {
          gl.enableVertexAttribArray(uvAttr);
          gl.vertexAttribPointer(uvAttr, 2, gl.FLOAT, false, 16, 8);
        }
        this.gl = gl;
        this.program = prog;
        this.active = true;
        return true;
      } catch {
        this.active = false;
        return false;
      }
    }
    compileShader(gl, type, src) {
      const fullSrc = type === gl.VERTEX_SHADER ? `attribute vec3 position;
attribute vec2 uv;
uniform mat4 projectionMatrix;
uniform mat4 modelViewMatrix;
` + src.replace(
        "gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);",
        "gl_Position = vec4(position.xy, 0.0, 1.0);"
      ) : `precision mediump float;
` + src;
      const sh = gl.createShader(type);
      if (!sh) return null;
      gl.shaderSource(sh, fullSrc);
      gl.compileShader(sh);
      if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
        gl.deleteShader(sh);
        return null;
      }
      return sh;
    }
    render(timeSec, pulse, width, height) {
      if (!this.active || !this.gl || !this.program) return;
      const gl = this.gl;
      if (gl.canvas.width !== width || gl.canvas.height !== height) {
        gl.canvas.width = width;
        gl.canvas.height = height;
      }
      gl.viewport(0, 0, width, height);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.useProgram(this.program);
      if (this.uTimeLoc) gl.uniform1f(this.uTimeLoc, timeSec);
      if (this.uPulseLoc) gl.uniform1f(this.uPulseLoc, pulse);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    }
    isActive() {
      return this.active;
    }
  };

  // src/fighters.ts
  var STAGES = [
    {
      id: "shrine",
      name: "Sakura Dojo Courtyard",
      nameJp: "\u685C\u9053\u5834",
      skyTop: "#BCE6FF",
      skyMid: "#DFF4FF",
      skyBot: "#FFF3E6",
      floorTop: "#F4DFC8",
      floorBot: "#FFEEDB",
      accent: "#FF5C77"
    },
    {
      id: "tokyo",
      name: "Neo Tokyo Rooftop",
      nameJp: "\u30CD\u30AA\u6771\u4EAC",
      skyTop: "#C9E7FF",
      skyMid: "#E8F3FF",
      skyBot: "#F3E9FF",
      floorTop: "#DCE7F7",
      floorBot: "#EFF5FF",
      accent: "#5CA4FF"
    },
    {
      id: "volcano",
      name: "Sunset Kazan Courtyard",
      nameJp: "\u5915\u713C\u3051\u706B\u5C71",
      skyTop: "#FFD2B8",
      skyMid: "#FFE6CE",
      skyBot: "#FFF5E0",
      floorTop: "#F3D2BE",
      floorBot: "#FFEBD9",
      accent: "#FF5C77"
    },
    {
      id: "bamboo",
      name: "Emerald Bamboo Garden",
      nameJp: "\u7FE1\u7FE0\u7AF9\u6797",
      skyTop: "#CBEFDD",
      skyMid: "#E3F8ED",
      skyBot: "#FFF9F0",
      floorTop: "#E2E9D5",
      floorBot: "#F2F6EA",
      accent: "#38D9A9"
    }
  ];
  var Spring = class {
    constructor(value, stiffness = 240, damping = 16) {
      this.velocity = 0;
      this.value = value;
      this.target = value;
      this.stiffness = stiffness;
      this.damping = damping;
    }
    set(target) {
      this.target = target;
    }
    impulse(v) {
      this.velocity += v;
    }
    snap(val) {
      this.value = val;
      this.target = val;
      this.velocity = 0;
    }
    update(dt) {
      const force = (this.target - this.value) * this.stiffness;
      const damp = this.velocity * this.damping;
      this.velocity += (force - damp) * dt;
      this.value += this.velocity * dt;
      return this.value;
    }
  };
  var INK = "#2A2438";
  function shadeHex(hex, amount) {
    const clean = hex.replace("#", "");
    const full = clean.length === 3 ? clean.split("").map((c) => c + c).join("") : clean;
    const num = parseInt(full, 16);
    const r = Math.max(0, Math.min(255, (num >> 16 & 255) + amount));
    const g = Math.max(0, Math.min(255, (num >> 8 & 255) + amount));
    const b = Math.max(0, Math.min(255, (num & 255) + amount));
    return `#${(r << 16 | g << 8 | b).toString(16).padStart(6, "0")}`;
  }
  var FighterRenderer = class {
    constructor() {
      this.petals = [];
      this.clouds = [
        { x: 110, y: 58, s: 1, speed: 7 },
        { x: 460, y: 42, s: 0.85, speed: 5 },
        { x: 820, y: 66, s: 1.15, speed: 8 }
      ];
      this.rigs = {
        p1: this.createRig(),
        cpu: this.createRig()
      };
      this.particles = [];
      this.floatTexts = [];
      this.afterimages = [];
      this.slashArc = { active: false, t: 0, x: 0, y: 0, color: "#FF5C77" };
      this.parryRing = { active: false, t: 0, x: 0, y: 0 };
      this.hitStopTimer = 0;
      this.screenShake = 0;
      this.lastW = 900;
      this.lastH = 400;
      this.lastP1X = 0;
      this.lastCpuX = 0;
      for (let i = 0; i < 18; i++) {
        this.petals.push({
          x: Math.random() * 1200,
          y: Math.random() * 440,
          size: 5 + Math.random() * 5,
          vx: -18 - Math.random() * 20,
          vy: 14 + Math.random() * 16,
          rot: Math.random() * Math.PI * 2,
          vrot: (Math.random() - 0.5) * 3,
          sway: Math.random() * Math.PI * 2
        });
      }
    }
    getHomeX(side) {
      if (side === "p1") return this.lastP1X > 0 ? this.lastP1X : this.lastW * 0.27;
      return this.lastCpuX > 0 ? this.lastCpuX : this.lastW * 0.73;
    }
    createRig() {
      return {
        x: new Spring(0, 190, 16),
        y: new Spring(0, 220, 15),
        scaleX: new Spring(1, 280, 14),
        scaleY: new Spring(1, 280, 14),
        rot: new Spring(0, 220, 15),
        weaponAngle: new Spring(-0.45, 260, 14),
        shieldScale: new Spring(0, 320, 15),
        blinkTimer: 2.1,
        isBlinking: false,
        face: "normal",
        lastAnim: "idle",
        attackPhase: 0,
        attackTimer: 0,
        telegraphActive: false,
        stunTimer: 0,
        scarfNodes: Array.from({ length: 5 }, () => ({ x: 0, y: 0 }))
      };
    }
    resetArena() {
      this.rigs.p1 = this.createRig();
      this.rigs.cpu = this.createRig();
      this.particles = [];
      this.floatTexts = [];
      this.afterimages = [];
      this.slashArc.active = false;
      this.parryRing.active = false;
      this.hitStopTimer = 0;
      this.screenShake = 0;
      this.lastP1X = 0;
      this.lastCpuX = 0;
    }
    isCpuTelegraphing() {
      return this.rigs.cpu.telegraphActive;
    }
    triggerTelegraph(side) {
      const rig = this.rigs[side];
      rig.telegraphActive = true;
      rig.face = "angry";
      rig.scaleX.set(1.24);
      rig.scaleY.set(0.78);
      rig.weaponAngle.set(1.4);
    }
    clearTelegraph(side) {
      this.rigs[side].telegraphActive = false;
    }
    triggerEmote(side, label = "\u3084\u3063\u305F! \u266A") {
      const rig = this.rigs[side];
      const homeX = this.getHomeX(side);
      const groundY = this.lastH * 0.78;
      rig.face = "happy";
      rig.y.impulse(-410);
      rig.scaleX.set(0.8);
      rig.scaleY.set(1.25);
      this.spawnParticles(homeX + rig.x.value, groundY - 65, 9, "heart", "#FF5C77");
      this.spawnFloatText(homeX, groundY - 118, label, "#FF5C77", 20);
    }
    triggerParrySuccess(damageReflected) {
      const pHomeX = this.getHomeX("p1");
      const eHomeX = this.getHomeX("cpu");
      const groundY = this.lastH * 0.78;
      this.hitStopTimer = 0.065;
      this.screenShake = 9;
      this.parryRing = { active: true, t: 0, x: pHomeX + 36, y: groundY - 54 };
      this.rigs.p1.face = "star";
      this.rigs.p1.scaleX.set(0.82);
      this.rigs.p1.scaleY.set(1.22);
      this.rigs.p1.shieldScale.set(1);
      this.rigs.p1.shieldScale.impulse(8);
      this.spawnParticles(pHomeX + 36, groundY - 54, 16, "star", "#FFD166");
      this.spawnFloatText(pHomeX + 20, groundY - 128, `PERFECT PARRY! \u5B8C\u74A7!`, "#FFD166", 22);
      this.rigs.cpu.telegraphActive = false;
      this.rigs.cpu.stunTimer = 2.4;
      this.rigs.cpu.face = "dizzy";
      this.rigs.cpu.x.impulse(310);
      this.rigs.cpu.scaleX.set(0.75);
      this.rigs.cpu.scaleY.set(1.28);
      this.rigs.cpu.rot.set(0.3);
      this.spawnFloatText(eHomeX - 10, groundY - 118, `STUN! -${damageReflected}`, "#FFD166", 20);
    }
    triggerAttackImpact(attackerSide, elementColor, skillType, damage, isCrit) {
      const pHomeX = this.getHomeX("p1");
      const eHomeX = this.getHomeX("cpu");
      const groundY = this.lastH * 0.78;
      const dashDist = Math.max(40, eHomeX - pHomeX - 96);
      const atk = this.rigs[attackerSide];
      const def = this.rigs[attackerSide === "p1" ? "cpu" : "p1"];
      const dir = attackerSide === "p1" ? 1 : -1;
      atk.telegraphActive = false;
      atk.face = isCrit || skillType === "ultimate" ? "star" : "attack";
      atk.x.set(dir * dashDist);
      atk.y.impulse(-380);
      atk.scaleX.set(1.26);
      atk.scaleY.set(0.78);
      atk.rot.set(dir * 0.22);
      atk.weaponAngle.set(1.55);
      const defX = attackerSide === "p1" ? eHomeX : pHomeX;
      const atkX = attackerSide === "p1" ? pHomeX : eHomeX;
      this.afterimages.push({ x: atkX, y: groundY, life: 0.24, maxLife: 0.24, color: elementColor });
      this.afterimages.push({ x: atkX + dir * dashDist * 0.5, y: groundY - 26, life: 0.22, maxLife: 0.22, color: elementColor });
      this.hitStopTimer = skillType === "ultimate" ? 0.065 : 0.045;
      this.screenShake = skillType === "ultimate" ? 10 : isCrit ? 8 : 5;
      this.slashArc = {
        active: true,
        t: 0,
        x: defX - dir * 24,
        y: groundY - 54,
        color: elementColor
      };
      def.face = "hurt";
      def.x.impulse(dir * 260);
      def.y.impulse(-160);
      def.scaleX.set(0.74);
      def.scaleY.set(1.28);
      def.rot.set(dir * 0.25);
      this.spawnParticles(defX, groundY - 52, skillType === "ultimate" ? 20 : 12, "star", elementColor);
      if (damage > 0) {
        const prefix = isCrit ? "CRIT! \u65AC! " : "\u65AC! ";
        this.spawnFloatText(defX, groundY - 122, `${prefix}-${damage}`, isCrit ? "#FFD166" : "#FF5C77", isCrit ? 24 : 20);
      }
    }
    triggerHealOrBuff(side, label, color = "#38D9A9") {
      const homeX = this.getHomeX(side);
      const groundY = this.lastH * 0.78;
      const rig = this.rigs[side];
      rig.face = "guard";
      rig.shieldScale.set(1);
      rig.shieldScale.impulse(5.5);
      rig.scaleX.set(1.12);
      rig.scaleY.set(0.88);
      this.spawnParticles(homeX, groundY - 54, 10, "heart", color);
      this.spawnFloatText(homeX, groundY - 118, label, color, 19);
    }
    spawnParticles(x, y, count, type, tint) {
      const palette = tint ? [tint, "#FFD166", "#38D9A9", "#5CA4FF", "#FFFFFF"] : ["#FF5C77", "#FFD166", "#38D9A9", "#5CA4FF", "#FFFFFF"];
      for (let i = 0; i < count; i++) {
        const ang = Math.PI * 2 * i / count + (Math.random() - 0.5) * 0.6;
        const spd = 70 + Math.random() * 170;
        const maxLife = 0.45 + Math.random() * 0.35;
        this.particles.push({
          x,
          y,
          vx: Math.cos(ang) * spd,
          vy: Math.sin(ang) * spd - 45,
          size: type === "dust" ? 8 + Math.random() * 10 : 6 + Math.random() * 8,
          color: type === "dust" ? "#FFF9F2" : palette[i % palette.length],
          type,
          life: maxLife,
          maxLife,
          rot: Math.random() * Math.PI * 2
        });
      }
    }
    spawnFloatText(x, y, text, color = "#FF5C77", size = 21) {
      this.floatTexts.push({ x, y, vy: -64, text, color, size, life: 0.95 });
    }
    renderStage(ctx, w, h, stage, time, dt) {
      this.lastW = w;
      this.lastH = h;
      const isNight = typeof document !== "undefined" && document.documentElement.classList.contains("cozy-night");
      const groundY = h * 0.78;
      if (this.hitStopTimer > 0) {
        this.hitStopTimer = Math.max(0, this.hitStopTimer - dt);
      } else {
        if (this.screenShake > 0) this.screenShake = Math.max(0, this.screenShake - dt * 28);
        this.clouds.forEach((c) => {
          c.x += c.speed * dt;
          if (c.x > w + 120) c.x = -120;
        });
        this.petals.forEach((p) => {
          p.sway += dt * 2.5;
          p.x += (p.vx + Math.sin(p.sway) * 14) * dt;
          p.y += p.vy * dt;
          p.rot += p.vrot * dt;
          if (p.y > h + 20 || p.x < -30) {
            p.x = Math.random() * (w + 180);
            p.y = -15;
          }
        });
        for (let i = this.particles.length - 1; i >= 0; i--) {
          const p = this.particles[i];
          p.life -= dt;
          p.x += p.vx * dt;
          p.y += p.vy * dt;
          p.vy += 260 * dt;
          p.rot += 5 * dt;
          if (p.life <= 0) this.particles.splice(i, 1);
        }
        for (let i = this.floatTexts.length - 1; i >= 0; i--) {
          const ft = this.floatTexts[i];
          ft.life -= dt;
          ft.y += ft.vy * dt;
          ft.vy *= 0.94;
          if (ft.life <= 0) this.floatTexts.splice(i, 1);
        }
        for (let i = this.afterimages.length - 1; i >= 0; i--) {
          this.afterimages[i].life -= dt;
          if (this.afterimages[i].life <= 0) this.afterimages.splice(i, 1);
        }
        if (this.slashArc.active) {
          this.slashArc.t += dt * 4.5;
          if (this.slashArc.t >= 1) this.slashArc.active = false;
        }
        if (this.parryRing.active) {
          this.parryRing.t += dt * 3.2;
          if (this.parryRing.t >= 1) this.parryRing.active = false;
        }
      }
      if (this.screenShake > 0) {
        ctx.translate((Math.random() - 0.5) * this.screenShake, (Math.random() - 0.5) * this.screenShake);
      }
      const skyGrad = ctx.createLinearGradient(0, 0, 0, groundY);
      if (isNight) {
        skyGrad.addColorStop(0, "#241F42");
        skyGrad.addColorStop(1, "#46386B");
      } else {
        skyGrad.addColorStop(0, stage.skyTop);
        skyGrad.addColorStop(0.6, stage.skyMid);
        skyGrad.addColorStop(1, stage.skyBot);
      }
      ctx.fillStyle = skyGrad;
      ctx.fillRect(0, 0, w, h);
      if (isNight) {
        ctx.fillStyle = "#FFF6D6";
        ctx.beginPath();
        ctx.arc(w * 0.82, h * 0.2, 26, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = isNight ? "rgba(255,240,250,0.14)" : "rgba(255,255,255,0.88)";
      this.clouds.forEach((c) => {
        ctx.beginPath();
        ctx.arc(c.x, c.y, 24 * c.s, 0, Math.PI * 2);
        ctx.arc(c.x + 22 * c.s, c.y - 8 * c.s, 28 * c.s, 0, Math.PI * 2);
        ctx.arc(c.x + 48 * c.s, c.y, 22 * c.s, 0, Math.PI * 2);
        ctx.fill();
      });
      ctx.beginPath();
      ctx.moveTo(w * 0.2, groundY);
      ctx.quadraticCurveTo(w * 0.43, groundY - 125, w * 0.5, groundY - 140);
      ctx.quadraticCurveTo(w * 0.57, groundY - 125, w * 0.8, groundY);
      ctx.closePath();
      ctx.fillStyle = isNight ? "#5C548A" : stage.id === "volcano" ? "#C48B9F" : stage.id === "bamboo" ? "#7BBF9E" : "#9CC4F5";
      ctx.fill();
      ctx.lineWidth = 2.5;
      ctx.strokeStyle = INK;
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(w * 0.428, groundY - 98);
      ctx.quadraticCurveTo(w * 0.5, groundY - 142, w * 0.572, groundY - 98);
      ctx.lineTo(w * 0.535, groundY - 86);
      ctx.lineTo(w * 0.5, groundY - 96);
      ctx.lineTo(w * 0.465, groundY - 86);
      ctx.closePath();
      ctx.fillStyle = isNight ? "#E6E1FF" : "#FFFFFF";
      ctx.fill();
      const tx = w * 0.5;
      const ty = groundY;
      ctx.fillStyle = stage.accent;
      ctx.strokeStyle = INK;
      ctx.lineWidth = 2.5;
      ctx.fillRect(tx - 46, ty - 96, 12, 96);
      ctx.strokeRect(tx - 46, ty - 96, 12, 96);
      ctx.fillRect(tx + 34, ty - 96, 12, 96);
      ctx.strokeRect(tx + 34, ty - 96, 12, 96);
      ctx.fillRect(tx - 56, ty - 76, 112, 10);
      ctx.strokeRect(tx - 56, ty - 76, 112, 10);
      ctx.beginPath();
      ctx.roundRect(tx - 66, ty - 102, 132, 13, 6);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = isNight ? "#3A3256" : stage.floorTop;
      ctx.fillRect(0, groundY, w, h - groundY);
      ctx.beginPath();
      ctx.moveTo(0, groundY);
      ctx.lineTo(w, groundY);
      ctx.lineWidth = 3;
      ctx.strokeStyle = INK;
      ctx.stroke();
      ctx.fillStyle = isNight ? "#4A416B" : stage.floorBot;
      ctx.beginPath();
      ctx.roundRect(w * 0.1, groundY + 10, w * 0.8, 36, 14);
      ctx.fill();
      ctx.lineWidth = 2.5;
      ctx.strokeStyle = INK;
      ctx.stroke();
      this.afterimages.forEach((a) => {
        const alpha = Math.max(0, a.life / a.maxLife * 0.32);
        ctx.fillStyle = `rgba(255, 92, 119, ${alpha})`;
        ctx.beginPath();
        ctx.arc(a.x, a.y - 52, 30, 0, Math.PI * 2);
        ctx.fill();
      });
    }
    renderFighter(ctx, fighter, floorY, time, dt = 0.016) {
      const side = fighter.facing === "right" ? "p1" : "cpu";
      const rig = this.rigs[side];
      const baseX = fighter.x > 0 ? fighter.x : side === "p1" ? this.lastW * 0.27 : this.lastW * 0.73;
      if (side === "p1") this.lastP1X = baseX;
      else this.lastCpuX = baseX;
      const baseY = floorY || this.lastH * 0.78;
      const dir = side === "p1" ? 1 : -1;
      rig.blinkTimer -= dt;
      if (rig.blinkTimer <= 0) {
        rig.isBlinking = !rig.isBlinking;
        rig.blinkTimer = rig.isBlinking ? 0.13 : 2 + Math.random() * 2.2;
      }
      if (rig.stunTimer > 0) {
        rig.stunTimer = Math.max(0, rig.stunTimer - dt);
        rig.face = "dizzy";
      }
      if (rig.lastAnim !== fighter.animState) {
        rig.lastAnim = fighter.animState;
        rig.attackPhase = 0;
        rig.attackTimer = 0;
        if (fighter.animState === "walk_forward") {
          rig.y.impulse(-290);
          rig.scaleX.set(1.16);
          rig.scaleY.set(0.86);
        } else if (fighter.animState === "walk_back") {
          rig.y.impulse(-260);
          rig.scaleX.set(0.88);
          rig.scaleY.set(1.14);
        } else if (fighter.animState === "hurt") {
          rig.face = "hurt";
          rig.scaleX.set(1.24);
          rig.scaleY.set(0.76);
        } else if (fighter.animState === "ko") {
          rig.rot.set(-dir * 1.3);
          rig.y.set(18);
        } else if (fighter.animState === "victory") {
          rig.face = "happy";
          rig.y.impulse(-340);
        }
      }
      if (fighter.isBlocking || fighter.animState === "block") {
        const pulse = Math.sin(time * 7);
        rig.x.set(-dir * 8);
        rig.y.set(3);
        rig.scaleX.set(1.1 + pulse * 0.025);
        rig.scaleY.set(0.9 - pulse * 0.025);
        rig.rot.set(-dir * 0.08);
        rig.weaponAngle.set(0.55);
        rig.shieldScale.set(1 + pulse * 0.03);
        if (rig.stunTimer <= 0) rig.face = "guard";
      } else if (rig.stunTimer > 0) {
        rig.x.set(0);
        rig.y.set(0);
        rig.rot.set(Math.sin(time * 12) * 0.14);
        rig.scaleX.set(1.06);
        rig.scaleY.set(0.94);
      } else if (fighter.animState === "ko") {
        rig.rot.set(-dir * 1.25);
        rig.y.set(16);
        rig.face = "hurt";
        rig.shieldScale.set(0);
      } else if (fighter.animState === "idle") {
        const breathe = Math.sin(time * 4.2 + (side === "cpu" ? 1.2 : 0));
        rig.x.set(0);
        rig.y.set(Math.abs(Math.sin(time * 2.1 + (side === "cpu" ? 1.2 : 0))) * -6);
        rig.scaleX.set(1 + breathe * 0.045);
        rig.scaleY.set(1 - breathe * 0.045);
        rig.rot.set(Math.sin(time * 2.1) * 0.04 * dir);
        rig.weaponAngle.set(-0.45 + breathe * 0.08);
        rig.shieldScale.set(0);
        if (!rig.telegraphActive) rig.face = "normal";
      } else {
        rig.x.set(0);
        rig.y.set(0);
        rig.scaleX.set(1);
        rig.scaleY.set(1);
        rig.rot.set(0);
        rig.weaponAngle.set(-0.45);
        rig.shieldScale.set(0);
      }
      if (this.hitStopTimer <= 0) {
        rig.x.update(dt);
        rig.y.update(dt);
        rig.scaleX.update(dt);
        rig.scaleY.update(dt);
        rig.rot.update(dt);
        rig.weaponAngle.update(dt);
        rig.shieldScale.update(dt);
      }
      const drawX = baseX + rig.x.value;
      const drawY = baseY + rig.y.value;
      const neckX = drawX - dir * 12;
      const neckY = drawY - 48 * rig.scaleY.value;
      rig.scarfNodes[0].x = neckX;
      rig.scarfNodes[0].y = neckY;
      for (let i = 1; i < rig.scarfNodes.length; i++) {
        const prev = rig.scarfNodes[i - 1];
        const curr = rig.scarfNodes[i];
        const windX = dir * (-13 - Math.sin(time * 6 + i * 0.9) * 4.5);
        const windY = Math.cos(time * 5 + i * 0.7) * 4 + 2;
        curr.x += (prev.x + windX - curr.x) * Math.min(1, dt * 16);
        curr.y += (prev.y + windY - curr.y) * Math.min(1, dt * 16);
      }
      const jumpHeight = Math.max(0, -rig.y.value);
      const shadowScale = Math.max(0.45, 1 - jumpHeight / 180);
      ctx.fillStyle = "rgba(42, 36, 56, 0.22)";
      ctx.beginPath();
      ctx.ellipse(drawX, baseY + 6, 36 * shadowScale, 10 * shadowScale, 0, 0, Math.PI * 2);
      ctx.fill();
      const char = fighter.character;
      const elemHex = ELEMENT_COLORS[char.element] || "#FF5C77";
      const isOniModel = side === "cpu" && (char.appearance.style === "onmyoji" || char.appearance.style === "yamabushi" || char.element === "dark" || char.id % 3 === 2);
      if (!isOniModel) {
        ctx.save();
        ctx.lineCap = "round";
        ctx.lineJoin = "round";
        ctx.beginPath();
        ctx.moveTo(rig.scarfNodes[0].x, rig.scarfNodes[0].y);
        for (let i = 1; i < rig.scarfNodes.length; i++) {
          ctx.lineTo(rig.scarfNodes[i].x, rig.scarfNodes[i].y);
        }
        ctx.lineWidth = 14;
        ctx.strokeStyle = INK;
        ctx.stroke();
        ctx.lineWidth = 9.5;
        ctx.strokeStyle = side === "p1" ? "#FF5C77" : elemHex;
        ctx.stroke();
        ctx.restore();
      }
      ctx.save();
      ctx.translate(drawX, drawY);
      ctx.rotate(rig.rot.value);
      ctx.scale(dir * rig.scaleX.value, rig.scaleY.value);
      if (isOniModel) {
        this.drawOniBotBody(ctx, char, rig, elemHex, time);
      } else {
        this.drawHeroMechaBody(ctx, char, rig, elemHex, side === "p1", time);
      }
      if (rig.shieldScale.value > 0.03) {
        const s = rig.shieldScale.value;
        ctx.save();
        ctx.translate(34, -52);
        ctx.scale(s, s);
        ctx.fillStyle = "rgba(56, 217, 169, 0.34)";
        ctx.strokeStyle = "#38D9A9";
        ctx.lineWidth = 3.5;
        ctx.beginPath();
        ctx.arc(0, 0, 42, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.strokeStyle = "rgba(255,255,255,0.78)";
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(0, 0, 33, -2.3, -1.2);
        ctx.stroke();
        ctx.scale(dir, 1);
        ctx.fillStyle = "#FFFFFF";
        ctx.font = '900 22px "M PLUS Rounded 1c", sans-serif';
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText("\u5B88", 0, 2);
        ctx.restore();
      }
      if (rig.telegraphActive) {
        const bounce = Math.abs(Math.sin(time * 16)) * -10;
        ctx.fillStyle = "#FF5C77";
        ctx.strokeStyle = INK;
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.arc(0, -126 + bounce, 16, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = "#FFFFFF";
        ctx.font = '900 20px "Fredoka", sans-serif';
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText("!", 0, -125 + bounce);
      }
      if (rig.stunTimer > 0) {
        for (let i = 0; i < 3; i++) {
          const ang = time * 5 + i * Math.PI * 2 / 3;
          const sx = Math.cos(ang) * 28;
          const sy = -114 + Math.sin(ang) * 8;
          ctx.fillStyle = "#FFD166";
          ctx.font = "bold 16px sans-serif";
          ctx.textAlign = "center";
          ctx.fillText("\u2605", sx, sy);
        }
      }
      ctx.restore();
    }
    drawHeroMechaBody(ctx, char, rig, elemHex, isHeroWhite, time) {
      const shell = isHeroWhite ? "#FFFFFF" : shadeHex(elemHex, 95);
      const accent = isHeroWhite ? "#FF5C77" : elemHex;
      const footBob = Math.sin(time * 5) * 2;
      ctx.lineWidth = 2.8;
      ctx.strokeStyle = INK;
      ctx.fillStyle = accent;
      ctx.beginPath();
      ctx.roundRect(-22, -16 + footBob, 18, 16, 8);
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.roundRect(4, -16 - footBob, 18, 16, 8);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = shell;
      ctx.beginPath();
      ctx.roundRect(-24, -52, 48, 38, 16);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = accent;
      ctx.beginPath();
      ctx.roundRect(-16, -46, 32, 18, 9);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = "#FFD166";
      ctx.beginPath();
      ctx.arc(0, -37, 5.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = shell;
      ctx.beginPath();
      ctx.roundRect(-34, -104, 68, 56, 26);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = "#FFD166";
      if (char.appearance.style === "ninja" || char.appearance.style === "monk") {
        [-1, 1].forEach((d) => {
          ctx.beginPath();
          ctx.ellipse(d * 18, -110, 7, 14, d * 0.25, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
        });
      } else {
        ctx.beginPath();
        ctx.moveTo(-16, -100);
        ctx.lineTo(-28, -120);
        ctx.lineTo(-4, -104);
        ctx.lineTo(0, -112);
        ctx.lineTo(4, -104);
        ctx.lineTo(28, -120);
        ctx.lineTo(16, -100);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      }
      ctx.fillStyle = INK;
      ctx.beginPath();
      ctx.roundRect(-25, -88, 50, 28, 12);
      ctx.fill();
      ctx.fillStyle = "rgba(255, 130, 160, 0.72)";
      ctx.beginPath();
      ctx.ellipse(-18, -67, 5, 3, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.ellipse(18, -67, 5, 3, 0, 0, Math.PI * 2);
      ctx.fill();
      this.drawLedEyes(ctx, rig, -75, isHeroWhite ? "#5CF2C4" : ELEMENT_GLOW_COLORS[char.element] || "#5CF2C4");
      ctx.save();
      ctx.translate(22, -38);
      ctx.rotate(rig.weaponAngle.value);
      ctx.fillStyle = "#FFD166";
      ctx.strokeStyle = INK;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.roundRect(-4, -8, 14, 8, 3);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = "#E8F7FF";
      ctx.beginPath();
      ctx.moveTo(10, -9);
      ctx.lineTo(54, -12);
      ctx.lineTo(62, -4);
      ctx.lineTo(54, 1);
      ctx.lineTo(10, 0);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = accent;
      ctx.beginPath();
      ctx.arc(0, -4, 8, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }
    drawOniBotBody(ctx, char, rig, elemHex, time) {
      const bodyColor = char.element === "fire" ? "#FF5C77" : char.element === "dark" ? "#8E6CEF" : shadeHex(elemHex, 15);
      const footBob = Math.sin(time * 5) * 1.5;
      ctx.lineWidth = 2.8;
      ctx.strokeStyle = INK;
      ctx.fillStyle = "#FFD166";
      ctx.beginPath();
      ctx.roundRect(-22, -16 + footBob, 18, 16, 8);
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.roundRect(4, -16 - footBob, 18, 16, 8);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = bodyColor;
      ctx.beginPath();
      ctx.roundRect(-34, -84, 68, 70, 30);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = "#FFD166";
      ctx.beginPath();
      ctx.roundRect(-22, -34, 44, 14, 7);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = rig.telegraphActive ? "#FF5C77" : "#FFD166";
      ctx.beginPath();
      ctx.moveTo(-22, -80);
      ctx.quadraticCurveTo(-32, -104, -14, -106);
      ctx.lineTo(-10, -82);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(22, -80);
      ctx.quadraticCurveTo(32, -104, 14, -106);
      ctx.lineTo(10, -82);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = INK;
      ctx.beginPath();
      ctx.roundRect(-24, -68, 48, 24, 11);
      ctx.fill();
      ctx.fillStyle = "rgba(255, 130, 160, 0.58)";
      ctx.beginPath();
      ctx.ellipse(-18, -50, 4.5, 2.5, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.ellipse(18, -50, 4.5, 2.5, 0, 0, Math.PI * 2);
      ctx.fill();
      this.drawLedEyes(ctx, rig, -56, "#FFD166");
      ctx.save();
      ctx.translate(26, -38);
      ctx.rotate(rig.weaponAngle.value);
      ctx.fillStyle = "#4A3F5C";
      ctx.strokeStyle = INK;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.roundRect(6, -11, 46, 16, 8);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = "#FFD166";
      [18, 30, 42].forEach((sx) => {
        ctx.beginPath();
        ctx.arc(sx, -11, 3.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      });
      ctx.fillStyle = "#FFD166";
      ctx.beginPath();
      ctx.arc(0, -3, 8, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }
    drawLedEyes(ctx, rig, eyeY, defaultColor) {
      ctx.strokeStyle = defaultColor;
      ctx.fillStyle = defaultColor;
      ctx.lineWidth = 3;
      ctx.lineCap = "round";
      if (rig.face === "happy") {
        ctx.beginPath();
        ctx.moveTo(-15, eyeY + 3);
        ctx.lineTo(-10, eyeY - 3);
        ctx.lineTo(-5, eyeY + 3);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(5, eyeY + 3);
        ctx.lineTo(10, eyeY - 3);
        ctx.lineTo(15, eyeY + 3);
        ctx.stroke();
      } else if (rig.face === "attack") {
        ctx.strokeStyle = "#FFD166";
        ctx.beginPath();
        ctx.moveTo(-15, eyeY - 3);
        ctx.lineTo(-7, eyeY + 1);
        ctx.lineTo(-15, eyeY + 5);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(15, eyeY - 3);
        ctx.lineTo(7, eyeY + 1);
        ctx.lineTo(15, eyeY + 5);
        ctx.stroke();
      } else if (rig.face === "star") {
        ctx.fillStyle = "#FFD166";
        ctx.font = "bold 14px sans-serif";
        ctx.textAlign = "center";
        ctx.fillText("\u2605", -10, eyeY + 6);
        ctx.fillText("\u2605", 10, eyeY + 6);
      } else if (rig.face === "dizzy") {
        ctx.fillStyle = "#FFD166";
        ctx.font = "bold 13px sans-serif";
        ctx.textAlign = "center";
        ctx.fillText("@", -10, eyeY + 5);
        ctx.fillText("@", 10, eyeY + 5);
      } else if (rig.face === "hurt") {
        ctx.strokeStyle = "#FF758F";
        ctx.beginPath();
        ctx.moveTo(-15, eyeY - 2);
        ctx.lineTo(-5, eyeY - 2);
        ctx.moveTo(-10, eyeY - 2);
        ctx.lineTo(-10, eyeY + 7);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(5, eyeY - 2);
        ctx.lineTo(15, eyeY - 2);
        ctx.moveTo(10, eyeY - 2);
        ctx.lineTo(10, eyeY + 7);
        ctx.stroke();
      } else if (rig.face === "angry") {
        ctx.fillStyle = "#FF5C77";
        ctx.beginPath();
        ctx.arc(-10, eyeY, 5, 0, Math.PI * 2);
        ctx.fill();
        ctx.beginPath();
        ctx.arc(10, eyeY, 5, 0, Math.PI * 2);
        ctx.fill();
      } else if (rig.isBlinking) {
        ctx.beginPath();
        ctx.moveTo(-14, eyeY + 1);
        ctx.lineTo(-6, eyeY + 1);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(6, eyeY + 1);
        ctx.lineTo(14, eyeY + 1);
        ctx.stroke();
      } else {
        ctx.beginPath();
        ctx.ellipse(-10, eyeY, 4.5, 6, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.beginPath();
        ctx.ellipse(10, eyeY, 4.5, 6, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = "#FFFFFF";
        ctx.beginPath();
        ctx.arc(-11.5, eyeY - 2.5, 1.8, 0, Math.PI * 2);
        ctx.fill();
        ctx.beginPath();
        ctx.arc(8.5, eyeY - 2.5, 1.8, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    renderPartner(ctx, partnerId, time) {
      const px = this.lastW * 0.145;
      const groundY = this.lastH * 0.78;
      const hop = Math.abs(Math.sin(time * 4.2)) * 10;
      const py = groundY - hop;
      ctx.fillStyle = "rgba(42, 36, 56, 0.18)";
      ctx.beginPath();
      ctx.ellipse(px, groundY + 4, 18, 5, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.save();
      ctx.translate(px, py);
      ctx.strokeStyle = INK;
      ctx.lineWidth = 2.4;
      const palette = {
        shiba: { body: "#F4A261", ear: "#E76F51", belly: "#FFF6E6", icon: "\u67F4" },
        tanuki: { body: "#A67C52", ear: "#6D4C3D", belly: "#F3DFC1", icon: "\u72F8" },
        maneki: { body: "#FFFFFF", ear: "#FF5C77", belly: "#FFD166", icon: "\u62DB" },
        kitsune: { body: "#FF7B54", ear: "#2A2438", belly: "#FFF3E6", icon: "\u72D0" }
      };
      const pal = palette[partnerId];
      ctx.fillStyle = pal.ear;
      [-1, 1].forEach((d) => {
        ctx.beginPath();
        if (partnerId === "tanuki") {
          ctx.arc(d * 13, -38, 6.5, 0, Math.PI * 2);
        } else {
          ctx.moveTo(d * 7, -34);
          ctx.lineTo(d * 18, -48);
          ctx.lineTo(d * 18, -30);
          ctx.closePath();
        }
        ctx.fill();
        ctx.stroke();
      });
      ctx.fillStyle = pal.body;
      ctx.beginPath();
      ctx.roundRect(-20, -38, 40, 36, 17);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = pal.belly;
      ctx.beginPath();
      ctx.arc(0, -14, 10, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = INK;
      ctx.font = '800 9px "M PLUS Rounded 1c", sans-serif';
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(pal.icon, 0, -13.5);
      ctx.fillStyle = INK;
      ctx.beginPath();
      ctx.arc(-7, -27, 2.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(7, -27, 2.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "rgba(255, 130, 160, 0.72)";
      ctx.beginPath();
      ctx.ellipse(-11, -23, 3.2, 1.8, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.ellipse(11, -23, 3.2, 1.8, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
    renderForegroundEffects(ctx) {
      if (this.slashArc.active) {
        ctx.save();
        ctx.translate(this.slashArc.x, this.slashArc.y);
        ctx.globalAlpha = Math.max(0, 1 - this.slashArc.t);
        ctx.strokeStyle = "#FFFFFF";
        ctx.lineWidth = 18 * (1 - this.slashArc.t * 0.6);
        ctx.lineCap = "round";
        ctx.beginPath();
        ctx.arc(0, 0, 56 + this.slashArc.t * 22, -1.3, 1.1);
        ctx.stroke();
        ctx.strokeStyle = this.slashArc.color || "#FF5C77";
        ctx.lineWidth = 8 * (1 - this.slashArc.t * 0.5);
        ctx.stroke();
        ctx.restore();
      }
      if (this.parryRing.active) {
        ctx.save();
        ctx.translate(this.parryRing.x, this.parryRing.y);
        ctx.globalAlpha = Math.max(0, 1 - this.parryRing.t);
        ctx.strokeStyle = "#FFD166";
        ctx.lineWidth = 8 * (1 - this.parryRing.t);
        ctx.beginPath();
        ctx.arc(0, 0, 30 + this.parryRing.t * 90, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }
      this.particles.forEach((p) => {
        ctx.save();
        ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot);
        if (p.type === "dust") {
          ctx.fillStyle = p.color;
          ctx.beginPath();
          ctx.arc(0, 0, p.size * 0.5, 0, Math.PI * 2);
          ctx.fill();
        } else if (p.type === "heart") {
          ctx.fillStyle = "#FF5C77";
          ctx.font = `bold ${Math.round(p.size * 1.6)}px sans-serif`;
          ctx.textAlign = "center";
          ctx.fillText("\u2665", 0, 0);
        } else {
          ctx.fillStyle = p.color;
          ctx.font = `bold ${Math.round(p.size * 1.8)}px sans-serif`;
          ctx.textAlign = "center";
          ctx.fillText("\u2726", 0, 0);
        }
        ctx.restore();
      });
      this.petals.forEach((p) => {
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot);
        ctx.fillStyle = "#FFB3C6";
        ctx.beginPath();
        ctx.ellipse(0, 0, p.size, p.size * 0.55, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      });
      this.floatTexts.forEach((ft) => {
        ctx.save();
        ctx.globalAlpha = Math.min(1, ft.life * 2);
        ctx.font = `900 ${ft.size}px "Fredoka", "M PLUS Rounded 1c", sans-serif`;
        ctx.textAlign = "center";
        ctx.lineWidth = 5;
        ctx.strokeStyle = INK;
        ctx.strokeText(ft.text, ft.x, ft.y);
        ctx.fillStyle = ft.color;
        ctx.fillText(ft.text, ft.x, ft.y);
        ctx.restore();
      });
    }
  };

  // src/portraits.ts
  var portraitCache = /* @__PURE__ */ new Map();
  var INK2 = "#2A2438";
  function shadeHex2(hex, amount) {
    const clean = hex.replace("#", "");
    const full = clean.length === 3 ? clean.split("").map((c) => c + c).join("") : clean;
    const num = parseInt(full, 16);
    const r = Math.max(0, Math.min(255, (num >> 16 & 255) + amount));
    const g = Math.max(0, Math.min(255, (num >> 8 & 255) + amount));
    const b = Math.max(0, Math.min(255, (num & 255) + amount));
    return `#${(r << 16 | g << 8 | b).toString(16).padStart(6, "0")}`;
  }
  function roundRectPath(ctx, x, y, w, h, r) {
    const rad = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + rad, y);
    ctx.lineTo(x + w - rad, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + rad);
    ctx.lineTo(x + w, y + h - rad);
    ctx.quadraticCurveTo(x + w, y + h, x + w - rad, y + h);
    ctx.lineTo(x + rad, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - rad);
    ctx.lineTo(x, y + rad);
    ctx.quadraticCurveTo(x, y, x + rad, y);
    ctx.closePath();
  }
  function drawCrest(ctx, char, accent) {
    const style = char.appearance.style;
    ctx.save();
    ctx.strokeStyle = INK2;
    ctx.lineWidth = 5;
    ctx.lineJoin = "round";
    if (style === "onmyoji" || style === "yamabushi" || char.element === "dark" || char.id % 5 === 4) {
      ctx.fillStyle = "#FFD166";
      ctx.beginPath();
      ctx.moveTo(78, 66);
      ctx.quadraticCurveTo(60, 28, 92, 24);
      ctx.lineTo(98, 62);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(162, 66);
      ctx.quadraticCurveTo(180, 28, 148, 24);
      ctx.lineTo(142, 62);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    } else if (style === "ninja" || style === "monk" || char.id % 5 === 2) {
      ctx.fillStyle = accent;
      [-1, 1].forEach((dir) => {
        ctx.beginPath();
        ctx.ellipse(120 + dir * 32, 38, 12, 24, dir * 0.28, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      });
    } else if (style === "scholar" || style === "miko" || char.id % 5 === 3) {
      [-1, 1].forEach((dir) => {
        ctx.beginPath();
        ctx.moveTo(120 + dir * 24, 58);
        ctx.lineTo(120 + dir * 34, 28);
        ctx.stroke();
        ctx.fillStyle = "#FFD166";
        ctx.beginPath();
        ctx.arc(120 + dir * 34, 25, 8, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      });
    } else {
      ctx.fillStyle = "#FFD166";
      ctx.beginPath();
      ctx.moveTo(86, 62);
      ctx.lineTo(66, 28);
      ctx.lineTo(106, 52);
      ctx.lineTo(120, 38);
      ctx.lineTo(134, 52);
      ctx.lineTo(174, 28);
      ctx.lineTo(154, 62);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
    ctx.restore();
  }
  function drawVisorExpression(ctx, id, ledColor) {
    const mode = id % 6;
    ctx.save();
    ctx.strokeStyle = ledColor;
    ctx.fillStyle = ledColor;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    if (mode === 0) {
      [-20, 20].forEach((ox) => {
        ctx.beginPath();
        ctx.ellipse(120 + ox, 114, 9, 12, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = "#FFFFFF";
        ctx.beginPath();
        ctx.arc(120 + ox - 3, 109, 3.6, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = ledColor;
      });
    } else if (mode === 1) {
      ctx.lineWidth = 5.5;
      [-20, 20].forEach((ox) => {
        ctx.beginPath();
        ctx.moveTo(120 + ox - 11, 119);
        ctx.lineTo(120 + ox, 106);
        ctx.lineTo(120 + ox + 11, 119);
        ctx.stroke();
      });
    } else if (mode === 2) {
      ctx.strokeStyle = "#FFD166";
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(91, 105);
      ctx.lineTo(106, 114);
      ctx.lineTo(91, 123);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(149, 105);
      ctx.lineTo(134, 114);
      ctx.lineTo(149, 123);
      ctx.stroke();
    } else if (mode === 3) {
      ctx.fillStyle = "#FFD166";
      ctx.font = "bold 26px sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText("\u2605", 98, 115);
      ctx.fillText("\u2605", 142, 115);
    } else if (mode === 4) {
      ctx.font = '800 22px "JetBrains Mono", monospace';
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      const codes = ["1001", "0110", "8901", "1010"];
      ctx.fillText(codes[id % codes.length], 120, 115);
    } else {
      [-20, 20].forEach((ox) => {
        roundRectPath(ctx, 120 + ox - 7, 103, 14, 21, 7);
        ctx.fill();
        ctx.fillStyle = "#FFFFFF";
        ctx.beginPath();
        ctx.arc(120 + ox - 2, 108, 3, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = ledColor;
      });
    }
    ctx.restore();
  }
  function getCharacterPortraitUrl(char) {
    const cached = portraitCache.get(char.id);
    if (cached) return cached;
    const canvas = document.createElement("canvas");
    canvas.width = 240;
    canvas.height = 240;
    const ctx = canvas.getContext("2d");
    if (!ctx) return "";
    const elemHex = ELEMENT_COLORS[char.element] || "#FF5C77";
    const glowHex = ELEMENT_GLOW_COLORS[char.element] || "#5CF2C4";
    const isDarkBody = char.element === "dark" || char.appearance.style === "onmyoji";
    const shellMain = isDarkBody ? "#8E6CEF" : char.id % 4 === 0 ? "#FFFFFF" : shadeHex2(elemHex, 78);
    const chestColor = isDarkBody ? "#FFD166" : elemHex;
    const ledColor = isDarkBody ? "#FFD166" : char.id % 3 === 1 ? "#5CF2C4" : glowHex;
    const bg = ctx.createLinearGradient(0, 0, 0, 240);
    bg.addColorStop(0, shadeHex2(elemHex, 130));
    bg.addColorStop(1, shadeHex2(elemHex, 92));
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, 240, 240);
    ctx.fillStyle = "rgba(42, 36, 56, 0.08)";
    for (let gx = 20; gx < 240; gx += 32) {
      for (let gy = 20; gy < 240; gy += 32) {
        ctx.beginPath();
        ctx.arc(gx, gy, 3.2, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.fillStyle = "rgba(255, 255, 255, 0.55)";
    ctx.beginPath();
    ctx.arc(120, 128, 86, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = char.id % 2 === 0 ? "#FF5C77" : elemHex;
    ctx.strokeStyle = INK2;
    ctx.lineWidth = 5;
    roundRectPath(ctx, 64, 152, 112, 24, 12);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = shellMain;
    roundRectPath(ctx, 68, 166, 104, 72, 28);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = chestColor;
    roundRectPath(ctx, 84, 178, 72, 38, 14);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = "#FFD166";
    ctx.beginPath();
    ctx.arc(120, 197, 11, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    drawCrest(ctx, char, chestColor);
    ctx.fillStyle = shellMain;
    ctx.strokeStyle = INK2;
    ctx.lineWidth = 5.5;
    roundRectPath(ctx, 48, 56, 144, 112, 50);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = chestColor;
    roundRectPath(ctx, 36, 94, 18, 40, 9);
    ctx.fill();
    ctx.stroke();
    roundRectPath(ctx, 186, 94, 18, 40, 9);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = INK2;
    roundRectPath(ctx, 66, 84, 108, 58, 22);
    ctx.fill();
    ctx.fillStyle = "rgba(255, 255, 255, 0.12)";
    roundRectPath(ctx, 74, 90, 92, 12, 6);
    ctx.fill();
    ctx.fillStyle = "rgba(255, 130, 160, 0.78)";
    ctx.beginPath();
    ctx.ellipse(82, 130, 10, 5.5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(158, 130, 10, 5.5, 0, 0, Math.PI * 2);
    ctx.fill();
    drawVisorExpression(ctx, char.id, ledColor);
    const url = canvas.toDataURL("image/png");
    portraitCache.set(char.id, url);
    return url;
  }

  // src/i18n.ts
  function normalizeLanguage(raw) {
    if (raw === "en" || raw === "nl" || raw === "zh" || raw === "de" || raw === "id") {
      return raw;
    }
    return "id";
  }
  var ID_DICT = {
    "doc.title": "Schatetsu \u2014 Arena Mecha Poliglot",
    "hud.mistakes": "Catatan Salah",
    "hud.bgmOn": "BGM: ON",
    "hud.bgmOff": "BGM: OFF",
    "hud.themeNight": "NIGHT",
    "hud.themeDay": "DAY",
    "hud.closeMenu": "\u2715 Menu",
    "hud.backMenu": "MENU",
    "hud.backLobby": "Lobby",
    "hud.switchLang": "Ganti",
    "hud.rank.pemula": "Pemula",
    "hud.rank.pelajar": "Pelajar",
    "hud.rank.penjelajah": "Penjelajah",
    "hud.rank.ahli": "Ahli",
    "hud.rank.master": "Master",
    "hud.srsDue": "\u{1F514} SRS Due:",
    "gate.badge": "SCHATETSU \u2022 ARENA MECHA POLIGLOT",
    "gate.sub": "Siap berlatih Kana, Kosakata, Kanji & JLPT bersama Chibi Mecha!",
    "gate.start": "\u25B6 START",
    "gate.continue": "\u25B6 CONTINUE",
    "gate.startMetaNew": "Mulai Petualangan Baru",
    "gate.startMetaResume": "Lanjut \u2022 LV.{lvl} \u2022 {xp} XP \u2022 {clr}/60 Stage",
    "gate.options": "\u2699\uFE0F OPTIONS",
    "gate.quit": "\u{1F6AA} QUIT",
    "gate.nameLabel": "Nama Pemain (Wajib)",
    "gate.namePh": "Tulis nama Anda (3\u201324 karakter)...",
    "gate.passLabel": "PIN / Password (Min. 4 karakter)",
    "gate.passPh": "PIN / Sandi akun Anda...",
    "gate.authNote": "Akun baru otomatis terdaftar saat klik START. Tidak ada mode tamu (guest).",
    "gate.rememberMe": "Ingat saya di perangkat ini",
    "gate.switchUser": "Ganti Pemain",
    "gate.signedAs": "\u{1F512} Masuk sebagai {name}",
    "lang.title": "Pilih Bahasa yang Ingin Dipelajari",
    "lang.sub": "Semua soal mengikuti standar ujian resmi internasional (JLPT, TOPIK, HSK, Goethe, DELF, NT2, BIPA, TOEIC, APT)",
    "lang.studyBtn": "\u{1F393} Belajar:",
    "lobby.backLang": "Ganti Bahasa",
    "aid.label": "Bantuan Belajar:",
    "aid.furigana": "Furigana",
    "aid.romaji": "Romaji",
    "aid.sfx": "Efek Suara",
    "aid.reset": "Reset Progres",
    "aid.daily": "\u{1F3AF} Harian: {dc}/5 \u2022 \u{1F525} {ds} Hari",
    "sky.morning": "\u{1F305} Pagi Cerah \u2022 \u671D",
    "sky.sunset": "\u{1F307} Senja Yuuyake \u2022 \u5915\u713C\u3051",
    "sky.night": "\u{1F3EE} Malam Chochin \u2022 \u63D0\u706F",
    "lobby.heroSub": "Kuasai Bahasa Jepang dari <strong>Kana</strong> hingga <strong>JLPT N1</strong> sambil bertarung bersama Mecha Chibi!",
    "lobby.diffLabel": "Pilih Tingkat Kesulitan:",
    "lobby.diff.1": "Beginner \u2022 Lv.1 Dasar (A1 / N5 / HSK1 / TOPIK1)",
    "lobby.diff.2": "Intermediate \u2022 Lv.2 Menengah (A2 / N4 / HSK2-3 / TOPIK2)",
    "lobby.diff.3": "Hard \u2022 Lv.3 Mahir (B1-B2 / N3-N2 / HSK4 / TOPIK3-4)",
    "lobby.diff.4": "Ultra \u2022 Lv.4 Lanjut (C1 / N1 / HSK5 / TOPIK5)",
    "lobby.diff.5": "Native Level \u2022 Lv.5 Penutur Asli (C2 / Idiom & Nuansa)",
    "lobby.camp.title": "60-Level Campaign",
    "lobby.camp.desc": '<strong class="font-jp">60\u6BB5\u968E\u30AD\u30E3\u30F3\u30DA\u30FC\u30F3</strong> \u2014 Petualangan 60 Stage dari huruf Kana dasar hingga Grandmaster N1.',
    "lobby.camp.prog": "Progres Peta",
    "lobby.camp.pill": "{clr}/{tot} Selesai \u2022 {rem} Tersisa",
    "lobby.camp.ctaStart": "Mulai Stage {num}",
    "lobby.camp.ctaCont": "Lanjut Stage {num}",
    "lobby.camp.ctaReplay": "Ulangi Stage 60",
    "lobby.jlpt.title": "JLPT Level Games (N5 \u2192 N1)",
    "lobby.jlpt.desc": '<strong class="font-jp">\u80FD\u529B\u8A66\u9A13\u30E2\u30FC\u30C9</strong> \u2014 Mode Gauntlet, Speed Blitz 60s &amp; Survival',
    "lobby.jlpt.target": "Target: {tier}",
    "lobby.story.title": "Story Mode",
    "lobby.story.badge": "5 Master",
    "lobby.story.desc": '<strong class="font-jp">\u30B9\u30C8\u30FC\u30EA\u30FC\u30E2\u30FC\u30C9</strong> \u2014 Tantang 5 Master Bahasa dalam duel seru!',
    "lobby.lib.badge": "9 Buku",
    "lobby.lib.title": "Textbook Library",
    "lobby.lib.desc": '<strong class="font-jp">\u6559\u79D1\u66F8</strong> \u2014 Minna, Genki, Marugoto, Tobira',
    "lobby.free.badge": "89 Mecha",
    "lobby.free.title": "Free Battle",
    "lobby.free.desc": '<strong class="font-jp">\u30D5\u30EA\u30FC\u30D0\u30C8\u30EB</strong> \u2014 Pilih 1 dari 89 Chibi Mecha',
    "lobby.dojo.badge": "Latihan",
    "lobby.dojo.title": "Dojo Practice",
    "lobby.dojo.desc": '<strong class="font-jp">\u9053\u5834</strong> \u2014 Kartu Hafalan &amp; Latihan Bebas',
    "lobby.util.ssw": "SSW Roleplay",
    "lobby.util.builder": "Susun Kalimat",
    "lobby.util.match": "Cocok Cepat",
    "lobby.util.glossary": "Kamus",
    "lobby.util.progress": "Statistik",
    "lobby.util.settings": "Pengaturan",
    "lobby.footerDesc": "<strong>Schatetsu</strong> \u2014 Kuasai 9 bahasa dunia standar ujian resmi dari Beginner hingga Native Level.",
    "cs.title": "PILIH PETARUNG",
    "cs.subtitle": "\u6226\u58EB\u3092\u9078\u3079 (89 Unit)",
    "cs.p1": "PEMAIN 1",
    "cs.cpu": "LAWAN CPU",
    "cs.stage": "ARENA:",
    "cs.zukanBtn": "\u{1F4D6} Zukan (89)",
    "cs.fightBtn": "\u2694\uFE0F MULAI DUEL / \u6226\u95D8\u958B\u59CB",
    "cs.allUnits": "Semua ({n})",
    "lib.title": "PERPUSTAKAAN BUKU JEPANG",
    "lib.subtitle": "\u6559\u79D1\u66F8\u30E9\u30A4\u30D6\u30E9\u30EA \u2014 Pilih Buku &amp; Level lalu Lawan Boss Bab!",
    "lib.fightBoss": "\u2694\uFE0F LAWAN BOSS BUKU",
    "lib.empty": "Tidak ada buku pada level ini.",
    "lib.chapters": "Bab",
    "lib.missions": "Misi Kuis",
    "glo.title": "GLOSARIUM &amp; KAMUS JEPANG",
    "glo.subtitle": "\u7528\u8A9E\u96C6 \u2014 Referensi Lengkap Hiragana, Katakana, Kosakata, Kanji &amp; Tata Bahasa",
    "glo.searchPh": "Cari Jepang (\u6F22\u5B57 / \u304B\u306A), romaji, atau arti...",
    "glo.all": "SEMUA",
    "glo.vocab": "KOSAKATA",
    "glo.grammar": "TATA BAHASA",
    "glo.allJlpt": "SEMUA JLPT",
    "glo.entries": "{n} ENTRI",
    "jlpt.title": "ARENA UJIAN JLPT",
    "jlpt.subtitle": "\u65E5\u672C\u8A9E\u80FD\u529B\u8A66\u9A13\u30D0\u30C8\u30EB \u2014 Pilih Level N5 s/d N1 &amp; Mode Game!",
    "jlpt.mockToggle": "\u{1F393} Mode Mock Test Resmi (Sembunyikan Furigana/Romaji \u2022 Skala 0\u2013250, Lulus \u2265 200)",
    "jlpt.gauntletTitle": "\u2694\uFE0F JLPT BOSS GAUNTLET",
    "jlpt.gauntletDesc": "Lawan Boss Level ini: 1 Soal Benar = 1 Serangan / Gerakan (Q/E/R). Kalahkan untuk raih Lencana JLPT!",
    "jlpt.blitzTitle": "\u26A1 JLPT SPEED BLITZ (60d)",
    "jlpt.blitzDesc": "Time Attack 60 detik! Jawab soal JLPT beruntun tanpa jeda untuk pengganda kombo &amp; rekor skor tertinggi!",
    "jlpt.survivalTitle": "\u{1F480} JLPT SURVIVAL (3 NYAWA)",
    "jlpt.survivalDesc": "Ujian ketahanan nyawa terbatas (\u2764\uFE0F\u2764\uFE0F\u2764\uFE0F). Salah 3 kali berarti gugur! Bertahan sampai Boss tumbang!",
    "jlpt.certified": "\u{1F3C5} BERSERTIFIKAT",
    "jlpt.challenge": "TANTANGAN",
    "jlpt.bossTitle": "BOSS PENJAGA LEVEL",
    "jlpt.recordTitle": "REKOR JLPT {tier} ANDA",
    "jlpt.passed": "\u{1F3C5} LULUS",
    "jlpt.notPassed": "BELUM LULUS",
    "camp.title": "CAMPAIGN JEPANG 60-LEVEL",
    "camp.subtitle": "60\u6BB5\u968E\u30AD\u30E3\u30F3\u30DA\u30FC\u30F3 \u2014 Taklukkan 60 Stage (N5 \u2192 Grandmaster)!",
    "camp.playNext": "\u25B6 MAIN STAGE BERIKUTNYA",
    "camp.arcAll": "SEMUA (60)",
    "camp.arc1": "ARC 1: KANA (1\u20139)",
    "camp.arc2": "ARC 2: KOSAKATA (10\u201319)",
    "camp.arc3": "ARC 3: KANJI N4 (20\u201329)",
    "camp.arc4": "ARC 4: TATA BAHASA N3\u2013N2 (30\u201338)",
    "camp.arc5": "ARC 5: MASTER N1 (39\u201345)",
    "camp.arc6": "ARC 6: GRANDMASTER (46\u201360)",
    "camp.summary": "SELESAI: {clr} / {tot} STAGE \u2022 SISA {rem} STAGE!",
    "camp.allCleared": "\u{1F451} SEMUA 60 SELESAI \u2014 ULANGI LV.60",
    "camp.nextBtn": "\u25B6 MAIN: STAGE {next} (SISA {rem})",
    "battle.logTitle": "CATATAN PERTARUNGAN \u6226\u95D8\u8A18\u9332",
    "battle.studyTitle": "KARTU BELAJAR \u5B66\u7FD2\u30E1\u30E2",
    "battle.lastMission": "MISI TERAKHIR",
    "battle.quickGuide": "Pilih Serangan [1-4] atau Gerakan [Q/E/R]. Jawab cepat (<2.5d) untuk Bonus Kecepatan &amp; kumpulkan KI hingga 75+ untuk jurus Ultimate [4]!",
    "battle.parry": "\u{1F6E1}\uFE0F Guard / Parry",
    "battle.emote": "\u{1F91D} Partner Assist",
    "battle.comboLabel": "KOMBO KUIS",
    "quiz.voice": "\u{1F50A} Suara",
    "quiz.combo": "Kombo x{n}",
    "quiz.explainCorrect": "\u2705 Tepat!",
    "quiz.explainWrong": "\u274C Kurang Tepat",
    "quiz.continue": "Lanjut Pertarungan \u2192",
    "quiz.continueDojo": "Lanjut \u2192",
    "quiz.shieldSaved": "\u{1F415} Shiba-Bot menahan 1 kesalahan pertama! (0 DMG)",
    "vic.titleWin": "MENANG!",
    "vic.titleLose": "KALAH",
    "vic.yonkomaTitle": "RINGKASAN KOMIK 4-PANEL (\u56DB\u30B3\u30DE YONKOMA) &amp; KOSAKATA",
    "vic.rematch": "MAIN LAGI",
    "vic.nextLevel": "STAGE BERIKUTNYA \u2192",
    "vic.chars": "KARAKTER",
    "vic.menu": "MENU UTAMA",
    "vic.acc": "AKURASI",
    "vic.mockPass": "LULUS MOCK",
    "vic.mockScale": "SKALA 250",
    "vic.bestCombo": "KOMBO TERBAIK",
    "vic.correctCount": "SOAL BENAR",
    "vic.rank": "PANGKAT",
    "vic.panel1": "01 PEMBUKA",
    "vic.panel2": "02 KLIMAKS",
    "vic.panel3": "03 KATA KUNCI",
    "vic.panel4": "04 PENUTUP",
    "dojo.title": "DOJO LATIHAN",
    "dojo.subtitle": "\u9053\u5834 \u2014 Kartu Hafalan, Kakitori &amp; Radikal",
    "dojo.modeCard": "\u{1F0CF} Flashcard",
    "dojo.modeKakitori": "\u{1F58C}\uFE0F Kakitori Tulis",
    "dojo.modeRadical": "\u{1F9E9} Rakit Radikal",
    "dojo.flipHint": "KLIK KARTU UNTUK LIHAT ARTI",
    "dojo.prev": "\u2190 SEBELUM",
    "dojo.voice": "\u{1F50A} SUARA",
    "dojo.next": "LANJUT \u2192",
    "dojo.writeTitle": "\u{1F58C}\uFE0F Latihan Menulis",
    "dojo.clear": "Hapus",
    "dojo.writeHint": "Tulis mengikuti garis silang kotak",
    "dojo.mastery": "PROGRES PENGUASAAN",
    "dojo.weakQueue": "ANTREAN ITEM LEMAH (SRS)",
    "dojo.practiceBtn": "\u26A1 MULAI KUIS LATIHAN",
    "dojo.noWeak": "Belum ada item lemah! Coba Kuis Latihan di bawah.",
    "prog.title": "PROGRES PELAJAR",
    "prog.subtitle": "\u9032\u6357\u3068\u7D71\u8A08",
    "prog.goshuin": "BUKU STEMPEL GOSHUIN (\u5FA1\u6731\u5370\u5E33)",
    "prog.goshuinSub": "Koleksi Cap Jepang",
    "prog.achievements": "PENCAPAIAN",
    "prog.recent": "PERTARUNGAN TERBARU",
    "prog.srsTitle": "REVIEW SRS JATUH TEMPO (SM-2)",
    "prog.srsBtn": "\u26A1 Latih Sekarang",
    "prog.srsEmpty": "Belum ada kartu SM-2 jatuh tempo saat ini!",
    "prog.leaderboard": "PAPAN PERINGKAT SERVER (LEADERBOARD)",
    "prog.record": "REKOR PERTARUNGAN &amp; KUIS",
    "prog.wins": "MENANG",
    "prog.losses": "KALAH",
    "prog.acc": "AKURASI KUIS",
    "set.title": "PENGATURAN",
    "set.subtitle": "\u8A2D\u5B9A",
    "set.audioSection": "AUDIO",
    "set.bgmToggle": "Backsound (BGM)",
    "set.bgmVol": "Volume BGM",
    "set.sfxVol": "Volume SFX",
    "set.gameplaySection": "GAMEPLAY &amp; BAHASA",
    "set.difficulty": "Tingkat Kesulitan",
    "set.lang": "Bahasa Terjemahan",
    "set.romaji": "Tampilkan Petunjuk Romaji",
    "set.shake": "Getaran Layar",
    "set.particles": "Efek Partikel",
    "set.bloom": "Efek Cahaya &amp; Glow Arena",
    "set.profileSection": "PROFIL PEMAIN &amp; BACKUP SAVE (PWA)",
    "set.profileName": "Nama Profil (Sync &amp; Leaderboard)",
    "set.saveBtn": "Simpan",
    "set.backupLabel": "Backup Progres (.JSON)",
    "set.exportBtn": "\u2B07\uFE0F Export Save",
    "set.importBtn": "\u2B06\uFE0F Import Save",
    "set.controlsSection": "KONTROL KEYBOARD",
    "set.ctrl1": "Skill Serangan / Jawab Kuis",
    "set.ctrl2": "Misi Gerakan (Maju / Mundur / Fokus)",
    "set.ctrl3": "Navigasi Daftar Karakter",
    "set.ctrl4": "Kembali ke Menu Utama",
    "modal.resetTitle": "Reset Semua Progres?",
    "modal.resetDesc": "Tindakan ini akan menghapus seluruh XP, pangkat, bintang Campaign, dan catatan kesalahan Anda secara permanen.",
    "modal.cancel": "Batal",
    "modal.resetConfirm": "Ya, Reset Sekarang",
    "modal.finBadge": "\u{1F58C}\uFE0F FINISH! GORESAN PENUTUP",
    "modal.finTitle": "Tarik Goresan Kanji",
    "modal.finTitleEnd": "untuk Eksekusi Final!",
    "modal.finHint": "Gores dengan mouse/sentuhan (0/100%)",
    "modal.finSkip": "Eksekusi Cepat \u25B6",
    "modal.quitTitle": "Keluar dari Permainan?",
    "modal.quitDesc": "Progres Anda otomatis tersimpan! Terima kasih sudah berlatih bersama Schatetsu (\u304A\u75B2\u308C\u69D8\u3067\u3057\u305F!).",
    "modal.quitStay": "Kembali",
    "modal.quitConfirm": "Keluar",
    "modal.zukanTitle": "\u{1F4D6} MECHA-ZUKAN (Katalog Plamo 89 Chibi Mecha)",
    "modal.zukanSub": "Seri model, kepribadian mecha, &amp; jurus andalan",
    "modal.zukanSearch": "Cari nama / elemen / spesialisasi...",
    "modal.close": "\u2715 Tutup"
  };
  var EN_DICT = {
    "doc.title": "Schatetsu \u2014 Polyglot Mecha Arena",
    "hud.mistakes": "Mistake Notes",
    "hud.bgmOn": "BGM: ON",
    "hud.bgmOff": "BGM: OFF",
    "hud.themeNight": "NIGHT",
    "hud.themeDay": "DAY",
    "hud.closeMenu": "\u2715 Menu",
    "hud.backMenu": "MENU",
    "hud.backLobby": "Lobby",
    "hud.switchLang": "Switch",
    "hud.rank.pemula": "Beginner",
    "hud.rank.pelajar": "Learner",
    "hud.rank.penjelajah": "Explorer",
    "hud.rank.ahli": "Expert",
    "hud.rank.master": "Master",
    "hud.srsDue": "\u{1F514} SRS Due:",
    "gate.badge": "SCHATETSU \u2022 POLYGLOT MECHA ARENA",
    "gate.sub": "Ready to master Kana, Vocabulary, Kanji &amp; JLPT alongside Chibi Mechas!",
    "gate.start": "\u25B6 START",
    "gate.continue": "\u25B6 CONTINUE",
    "gate.startMetaNew": "Start New Adventure",
    "gate.startMetaResume": "Continue \u2022 LV.{lvl} \u2022 {xp} XP \u2022 {clr}/60 Stages",
    "gate.options": "\u2699\uFE0F OPTIONS",
    "gate.quit": "\u{1F6AA} QUIT",
    "gate.nameLabel": "Player Name (Required)",
    "gate.namePh": "Enter your name (3\u201324 chars)...",
    "gate.passLabel": "PIN / Password (Min. 4 chars)",
    "gate.passPh": "Your account PIN / password...",
    "gate.authNote": "New names register automatically on START. Guest mode is disabled.",
    "gate.rememberMe": "Remember me on this device",
    "gate.switchUser": "Switch Player",
    "gate.signedAs": "\u{1F512} Signed in as {name}",
    "lang.title": "Choose Language to Learn",
    "lang.sub": "Questions follow official exam standards (JLPT, TOPIK, HSK, Goethe, DELF, NT2, BIPA, TOEIC, APT)",
    "lang.studyBtn": "\u{1F393} Study:",
    "lobby.backLang": "Change Language",
    "aid.label": "Study Aids:",
    "aid.furigana": "Furigana",
    "aid.romaji": "Romaji",
    "aid.sfx": "SFX Audio",
    "aid.reset": "Reset Progress",
    "aid.daily": "\u{1F3AF} Daily: {dc}/5 \u2022 \u{1F525} {ds} Days",
    "sky.morning": "\u{1F305} Bright Morning \u2022 \u671D",
    "sky.sunset": "\u{1F307} Sunset Yuuyake \u2022 \u5915\u713C\u3051",
    "sky.night": "\u{1F3EE} Chochin Night \u2022 \u63D0\u706F",
    "lobby.heroSub": "Master Japanese from <strong>Kana</strong> to <strong>JLPT N1</strong> while dueling with Chibi Mechas!",
    "lobby.diffLabel": "Choose Difficulty Level:",
    "lobby.diff.1": "Beginner \u2022 Lv.1 Foundation (A1 / N5 / HSK1 / TOPIK1)",
    "lobby.diff.2": "Intermediate \u2022 Lv.2 Standard (A2 / N4 / HSK2-3 / TOPIK2)",
    "lobby.diff.3": "Hard \u2022 Lv.3 Upper (B1-B2 / N3-N2 / HSK4 / TOPIK3-4)",
    "lobby.diff.4": "Ultra \u2022 Lv.4 Advanced (C1 / N1 / HSK5 / TOPIK5)",
    "lobby.diff.5": "Native Level \u2022 Lv.5 Mastery (C2 / Idioms & Nuance)",
    "lobby.camp.title": "60-Level Campaign",
    "lobby.camp.desc": '<strong class="font-jp">60\u6BB5\u968E\u30AD\u30E3\u30F3\u30DA\u30FC\u30F3</strong> \u2014 60-Stage journey from basic Kana to JLPT N1 Grandmaster.',
    "lobby.camp.prog": "Map Progress",
    "lobby.camp.pill": "{clr}/{tot} Cleared \u2022 {rem} Remaining",
    "lobby.camp.ctaStart": "Start Stage {num}",
    "lobby.camp.ctaCont": "Continue Stage {num}",
    "lobby.camp.ctaReplay": "Replay Stage 60",
    "lobby.jlpt.title": "JLPT Level Games (N5 \u2192 N1)",
    "lobby.jlpt.desc": '<strong class="font-jp">\u80FD\u529B\u8A66\u9A13\u30E2\u30FC\u30C9</strong> \u2014 Gauntlet, 60s Speed Blitz &amp; Survival Modes',
    "lobby.jlpt.target": "Target: {tier}",
    "lobby.story.title": "Story Mode",
    "lobby.story.badge": "5 Masters",
    "lobby.story.desc": '<strong class="font-jp">\u30B9\u30C8\u30FC\u30EA\u30FC\u30E2\u30FC\u30C9</strong> \u2014 Challenge 5 Language Masters in exciting duels!',
    "lobby.lib.badge": "9 Books",
    "lobby.lib.title": "Textbook Library",
    "lobby.lib.desc": '<strong class="font-jp">\u6559\u79D1\u66F8</strong> \u2014 Minna, Genki, Marugoto, Tobira',
    "lobby.free.badge": "89 Mechas",
    "lobby.free.title": "Free Battle",
    "lobby.free.desc": '<strong class="font-jp">\u30D5\u30EA\u30FC\u30D0\u30C8\u30EB</strong> \u2014 Pick 1 of 89 Chibi Mechas',
    "lobby.dojo.badge": "Practice",
    "lobby.dojo.title": "Dojo Practice",
    "lobby.dojo.desc": '<strong class="font-jp">\u9053\u5834</strong> \u2014 Flashcards &amp; Free Practice',
    "lobby.util.ssw": "SSW Roleplay",
    "lobby.util.builder": "Sentence Builder",
    "lobby.util.match": "Speed Match",
    "lobby.util.glossary": "Dictionary",
    "lobby.util.progress": "Statistics",
    "lobby.util.settings": "Settings",
    "lobby.footerDesc": "<strong>Schatetsu</strong> \u2014 Master 9 world languages under official exam standards from Beginner to Native Level.",
    "cs.title": "SELECT YOUR FIGHTER",
    "cs.subtitle": "\u6226\u58EB\u3092\u9078\u3079 (89 Units)",
    "cs.p1": "PLAYER 1",
    "cs.cpu": "CPU OPPONENT",
    "cs.stage": "STAGE:",
    "cs.zukanBtn": "\u{1F4D6} Zukan (89)",
    "cs.fightBtn": "\u2694\uFE0F BATTLE START / \u6226\u95D8\u958B\u59CB",
    "cs.allUnits": "All ({n})",
    "lib.title": "JAPANESE TEXTBOOK LIBRARY",
    "lib.subtitle": "\u6559\u79D1\u66F8\u30E9\u30A4\u30D6\u30E9\u30EA \u2014 Pick a Book &amp; Level then challenge the Chapter Boss!",
    "lib.fightBoss": "\u2694\uFE0F FIGHT BOOK BOSS",
    "lib.empty": "No textbooks available for this level.",
    "lib.chapters": "Chapters",
    "lib.missions": "Quiz Missions",
    "glo.title": "JAPANESE GLOSSARY &amp; DICTIONARY",
    "glo.subtitle": "\u7528\u8A9E\u96C6 \u2014 Complete Reference for Hiragana, Katakana, Vocabulary, Kanji &amp; Grammar",
    "glo.searchPh": "Search Japanese (\u6F22\u5B57 / \u304B\u306A), romaji, or meaning...",
    "glo.all": "ALL",
    "glo.vocab": "VOCABULARY",
    "glo.grammar": "GRAMMAR",
    "glo.allJlpt": "ALL JLPT",
    "glo.entries": "{n} ENTRIES",
    "jlpt.title": "JLPT LEVEL GAMES ARENA",
    "jlpt.subtitle": "\u65E5\u672C\u8A9E\u80FD\u529B\u8A66\u9A13\u30D0\u30C8\u30EB \u2014 Pick Level N5 to N1 &amp; Game Mode!",
    "jlpt.mockToggle": "\u{1F393} Official Mock Test Mode (Hide Furigana/Romaji \u2022 Scale 0\u2013250, Pass \u2265 200)",
    "jlpt.gauntletTitle": "\u2694\uFE0F JLPT BOSS GAUNTLET",
    "jlpt.gauntletDesc": "Fight this Tier Boss: 1 Correct Answer = 1 Attack / Move (Q/E/R). Defeat to earn the JLPT Badge!",
    "jlpt.blitzTitle": "\u26A1 JLPT SPEED BLITZ (60s)",
    "jlpt.blitzDesc": "60-second Time Attack! Answer JLPT items back-to-back for combo multipliers &amp; high scores!",
    "jlpt.survivalTitle": "\u{1F480} JLPT SURVIVAL (3 LIVES)",
    "jlpt.survivalDesc": "Limited-life endurance exam (\u2764\uFE0F\u2764\uFE0F\u2764\uFE0F). 3 mistakes and it is over! Survive until the Boss falls!",
    "jlpt.certified": "\u{1F3C5} CERTIFIED",
    "jlpt.challenge": "CHALLENGE",
    "jlpt.bossTitle": "TIER GUARDIAN BOSS",
    "jlpt.recordTitle": "YOUR JLPT {tier} RECORD",
    "jlpt.passed": "\u{1F3C5} PASSED",
    "jlpt.notPassed": "NOT PASSED YET",
    "camp.title": "60-LEVEL JAPANESE CAMPAIGN",
    "camp.subtitle": "60\u6BB5\u968E\u30AD\u30E3\u30F3\u30DA\u30FC\u30F3 \u2014 Conquer 60 Stages (N5 \u2192 Grandmaster)!",
    "camp.playNext": "\u25B6 PLAY NEXT STAGE",
    "camp.arcAll": "ALL (60)",
    "camp.arc1": "ARC 1: KANA (1\u20139)",
    "camp.arc2": "ARC 2: VOCAB (10\u201319)",
    "camp.arc3": "ARC 3: KANJI N4 (20\u201329)",
    "camp.arc4": "ARC 4: GRAMMAR N3\u2013N2 (30\u201338)",
    "camp.arc5": "ARC 5: KAMI N1 (39\u201345)",
    "camp.arc6": "ARC 6: GRANDMASTER (46\u201360)",
    "camp.summary": "CLEARED: {clr} / {tot} STAGES \u2022 {rem} STAGES TO GO!",
    "camp.allCleared": "\u{1F451} ALL 60 CLEARED \u2014 REPLAY LV.60",
    "camp.nextBtn": "\u25B6 PLAY NEXT: STAGE {next} ({rem} TO GO)",
    "battle.logTitle": "COMBAT LOG \u6226\u95D8\u8A18\u9332",
    "battle.studyTitle": "STUDY CARD \u5B66\u7FD2\u30E1\u30E2",
    "battle.lastMission": "LAST MISSION",
    "battle.quickGuide": "Pick Attack [1-4] or Movement [Q/E/R]. Answer fast (<2.5s) for Speed Bonus &amp; build KI to 75+ to unlock Ultimate [4]!",
    "battle.parry": "\u{1F6E1}\uFE0F Guard / Parry",
    "battle.emote": "\u{1F91D} Partner Assist",
    "battle.comboLabel": "QUIZ COMBO",
    "quiz.voice": "\u{1F50A} Voice",
    "quiz.combo": "Combo x{n}",
    "quiz.explainCorrect": "\u2705 Correct!",
    "quiz.explainWrong": "\u274C Not Quite",
    "quiz.continue": "Continue Battle \u2192",
    "quiz.continueDojo": "Continue \u2192",
    "quiz.shieldSaved": "\u{1F415} Shiba-Bot blocked your 1st mistake! (0 DMG)",
    "vic.titleWin": "VICTORY!",
    "vic.titleLose": "DEFEAT",
    "vic.yonkomaTitle": "4-PANEL COMIC SUMMARY (\u56DB\u30B3\u30DE YONKOMA) &amp; VOCABULARY",
    "vic.rematch": "REMATCH",
    "vic.nextLevel": "NEXT STAGE \u2192",
    "vic.chars": "CHARACTERS",
    "vic.menu": "MAIN MENU",
    "vic.acc": "ACCURACY",
    "vic.mockPass": "MOCK PASSED",
    "vic.mockScale": "250 SCALE",
    "vic.bestCombo": "BEST COMBO",
    "vic.correctCount": "CORRECT",
    "vic.rank": "RANK",
    "vic.panel1": "01 OPENING",
    "vic.panel2": "02 CLIMAX",
    "vic.panel3": "03 KEY WORD",
    "vic.panel4": "04 FINALE",
    "dojo.title": "TRAINING DOJO",
    "dojo.subtitle": "\u9053\u5834 \u2014 Flashcards, Kakitori Writing &amp; Radicals",
    "dojo.modeCard": "\u{1F0CF} Flashcard",
    "dojo.modeKakitori": "\u{1F58C}\uFE0F Kakitori Write",
    "dojo.modeRadical": "\u{1F9E9} Radical Builder",
    "dojo.flipHint": "CLICK CARD TO REVEAL MEANING",
    "dojo.prev": "\u2190 PREV",
    "dojo.voice": "\u{1F50A} VOICE",
    "dojo.next": "NEXT \u2192",
    "dojo.writeTitle": "\u{1F58C}\uFE0F Writing Practice",
    "dojo.clear": "Clear",
    "dojo.writeHint": "Trace inside the crosshair guide box",
    "dojo.mastery": "MASTERY PROGRESS",
    "dojo.weakQueue": "WEAK ITEMS STUDY QUEUE (SRS)",
    "dojo.practiceBtn": "\u26A1 START PRACTICE QUIZ",
    "dojo.noWeak": "No weak items yet! Try Practice Quiz below.",
    "prog.title": "LEARNER PROGRESS",
    "prog.subtitle": "\u9032\u6357\u3068\u7D71\u8A08",
    "prog.goshuin": "GOSHUIN STAMP BOOK (\u5FA1\u6731\u5370\u5E33)",
    "prog.goshuinSub": "Japanese Seal Collection",
    "prog.achievements": "ACHIEVEMENTS",
    "prog.recent": "RECENT BATTLES",
    "prog.srsTitle": "DUE SRS REVIEW QUEUE (SM-2)",
    "prog.srsBtn": "\u26A1 Practice Now",
    "prog.srsEmpty": "No SM-2 review cards are due right now!",
    "prog.leaderboard": "SERVER LEADERBOARD",
    "prog.record": "COMBAT &amp; QUIZ RECORD",
    "prog.wins": "WINS",
    "prog.losses": "LOSSES",
    "prog.acc": "QUIZ ACCURACY",
    "set.title": "SETTINGS",
    "set.subtitle": "\u8A2D\u5B9A",
    "set.audioSection": "AUDIO",
    "set.bgmToggle": "Backsound (BGM)",
    "set.bgmVol": "BGM Volume",
    "set.sfxVol": "SFX Volume",
    "set.gameplaySection": "GAMEPLAY &amp; LANGUAGE",
    "set.difficulty": "Difficulty",
    "set.lang": "Interface &amp; Translation Language",
    "set.romaji": "Show Romaji Hints",
    "set.shake": "Screen Shake",
    "set.particles": "Particle Effects",
    "set.bloom": "Arena Glow &amp; Post-FX",
    "set.profileSection": "PLAYER PROFILE &amp; BACKUP SAVE (PWA)",
    "set.profileName": "Profile Name (Sync &amp; Leaderboard)",
    "set.saveBtn": "Save",
    "set.backupLabel": "Progress Backup (.JSON)",
    "set.exportBtn": "\u2B07\uFE0F Export Save",
    "set.importBtn": "\u2B06\uFE0F Import Save",
    "set.controlsSection": "KEYBOARD CONTROLS",
    "set.ctrl1": "Attack Skills / Quiz Answer",
    "set.ctrl2": "Movement Missions (Dash / Evade / Focus)",
    "set.ctrl3": "Navigate Character Grid",
    "set.ctrl4": "Return to Main Menu",
    "modal.resetTitle": "Reset All Progress?",
    "modal.resetDesc": "This permanently erases your XP, rank, Campaign stars, and mistake notes.",
    "modal.cancel": "Cancel",
    "modal.resetConfirm": "Yes, Reset Now",
    "modal.finBadge": "\u{1F58C}\uFE0F FINISH! FINAL STROKE",
    "modal.finTitle": "Trace Kanji",
    "modal.finTitleEnd": "for Final Execution!",
    "modal.finHint": "Trace with mouse or touch (0/100%)",
    "modal.finSkip": "Quick Execute \u25B6",
    "modal.quitTitle": "Quit the Game?",
    "modal.quitDesc": "Your progress is saved automatically! Thank you for training with Schatetsu (\u304A\u75B2\u308C\u69D8\u3067\u3057\u305F!).",
    "modal.quitStay": "Stay",
    "modal.quitConfirm": "Quit",
    "modal.zukanTitle": "\u{1F4D6} MECHA-ZUKAN (89 Chibi Mecha Plamo Catalog)",
    "modal.zukanSub": "Model serials, mecha personalities &amp; signature moves",
    "modal.zukanSearch": "Search name / element / specialty...",
    "modal.close": "\u2715 Close"
  };
  var NL_DICT = {
    "doc.title": "Schatetsu \u2014 Polyglot Mecha Arena",
    "hud.mistakes": "Foutnotities",
    "hud.bgmOn": "BGM: AAN",
    "hud.bgmOff": "BGM: UIT",
    "hud.themeNight": "NACHT",
    "hud.themeDay": "DAG",
    "hud.closeMenu": "\u2715 Menu",
    "hud.backMenu": "MENU",
    "hud.backLobby": "Lobby",
    "hud.switchLang": "Wissel",
    "hud.rank.pemula": "Beginner",
    "hud.rank.pelajar": "Leerling",
    "hud.rank.penjelajah": "Ontdekker",
    "hud.rank.ahli": "Expert",
    "hud.rank.master": "Meester",
    "hud.srsDue": "\u{1F514} SRS Open:",
    "gate.badge": "SCHATETSU \u2022 POLYGLOT MECHA ARENA",
    "gate.sub": "Klaar om Kana, Woordenschat, Kanji &amp; JLPT te oefenen met Chibi Mechas!",
    "gate.start": "\u25B6 STARTEN",
    "gate.continue": "\u25B6 DOORGAAN",
    "gate.startMetaNew": "Nieuw Avontuur Starten",
    "gate.startMetaResume": "Verder \u2022 LV.{lvl} \u2022 {xp} XP \u2022 {clr}/60 Levels",
    "gate.options": "\u2699\uFE0F OPTIES",
    "gate.quit": "\u{1F6AA} AFSLUITEN",
    "gate.nameLabel": "Spelernaam (Verplicht)",
    "gate.namePh": "Vul je naam in (3\u201324 tekens)...",
    "gate.passLabel": "PIN / Wachtwoord (Min. 4 tekens)",
    "gate.passPh": "Je account-PIN of wachtwoord...",
    "gate.authNote": "Nieuwe namen worden bij START geregistreerd. Gastmodus is uitgeschakeld.",
    "gate.rememberMe": "Onthoud mij op dit apparaat",
    "gate.switchUser": "Speler Wisselen",
    "gate.signedAs": "\u{1F512} Ingelogd als {name}",
    "lang.title": "Kies de Taal om te Leren",
    "lang.sub": "Vragen volgens offici\xEBle examennormen (JLPT, TOPIK, HSK, Goethe, DELF, NT2, BIPA, TOEIC, APT)",
    "lang.studyBtn": "\u{1F393} Leren:",
    "lobby.backLang": "Taal Wijzigen",
    "aid.label": "Studiehulp:",
    "aid.furigana": "Furigana",
    "aid.romaji": "Romaji",
    "aid.sfx": "Geluidseffecten",
    "aid.reset": "Voortgang Wissen",
    "aid.daily": "\u{1F3AF} Dagelijks: {dc}/5 \u2022 \u{1F525} {ds} Dagen",
    "sky.morning": "\u{1F305} Heldere Ochtend \u2022 \u671D",
    "sky.sunset": "\u{1F307} Avondrood Yuuyake \u2022 \u5915\u713C\u3051",
    "sky.night": "\u{1F3EE} Lantaarnnacht \u2022 \u63D0\u706F",
    "lobby.heroSub": "Beheers Japans van <strong>Kana</strong> tot <strong>JLPT N1</strong> terwijl je duelleert met Chibi Mechas!",
    "lobby.diffLabel": "Kies Moeilijkheidsgraad:",
    "lobby.diff.1": "Beginner \u2022 Lv.1 Basis (A1 / N5 / HSK1 / TOPIK1)",
    "lobby.diff.2": "Intermediate \u2022 Lv.2 Gemiddeld (A2 / N4 / HSK2-3 / TOPIK2)",
    "lobby.diff.3": "Hard \u2022 Lv.3 Gevorderd (B1-B2 / N3-N2 / HSK4 / TOPIK3-4)",
    "lobby.diff.4": "Ultra \u2022 Lv.4 Vergevorderd (C1 / N1 / HSK5 / TOPIK5)",
    "lobby.diff.5": "Native Level \u2022 Lv.5 Moedertaal (C2 / Idiomen & Nuance)",
    "lobby.camp.title": "60-Level Campagne",
    "lobby.camp.desc": '<strong class="font-jp">60\u6BB5\u968E\u30AD\u30E3\u30F3\u30DA\u30FC\u30F3</strong> \u2014 Reis door 60 fases van basis-Kana tot Grandmaster N1.',
    "lobby.camp.prog": "Kaartvoortgang",
    "lobby.camp.pill": "{clr}/{tot} Voltooid \u2022 {rem} Over",
    "lobby.camp.ctaStart": "Start Fase {num}",
    "lobby.camp.ctaCont": "Vervolg Fase {num}",
    "lobby.camp.ctaReplay": "Speel Fase 60 Opnieuw",
    "lobby.jlpt.title": "JLPT Niveau-Spellen (N5 \u2192 N1)",
    "lobby.jlpt.desc": '<strong class="font-jp">\u80FD\u529B\u8A66\u9A13\u30E2\u30FC\u30C9</strong> \u2014 Gauntlet, Speed Blitz 60s &amp; Overleving',
    "lobby.jlpt.target": "Doel: {tier}",
    "lobby.story.title": "Verhaalmodus",
    "lobby.story.badge": "5 Meesters",
    "lobby.story.desc": '<strong class="font-jp">\u30B9\u30C8\u30FC\u30EA\u30FC\u30E2\u30FC\u30C9</strong> \u2014 Daag 5 Taalmeesters uit in spannende duels!',
    "lobby.lib.badge": "9 Boeken",
    "lobby.lib.title": "Leerboekenbibliotheek",
    "lobby.lib.desc": '<strong class="font-jp">\u6559\u79D1\u66F8</strong> \u2014 Minna, Genki, Marugoto, Tobira',
    "lobby.free.badge": "89 Mechas",
    "lobby.free.title": "Vrij Gevecht",
    "lobby.free.desc": '<strong class="font-jp">\u30D5\u30EA\u30FC\u30D0\u30C8\u30EB</strong> \u2014 Kies 1 van 89 Chibi Mechas',
    "lobby.dojo.badge": "Training",
    "lobby.dojo.title": "Dojo Oefening",
    "lobby.dojo.desc": '<strong class="font-jp">\u9053\u5834</strong> \u2014 Flitskaarten &amp; Vrije Oefening',
    "lobby.util.ssw": "SSW Rollenspel",
    "lobby.util.builder": "Zinnen Bouwen",
    "lobby.util.match": "Snel Koppelen",
    "lobby.util.glossary": "Woordenboek",
    "lobby.util.progress": "Statistieken",
    "lobby.util.settings": "Instellingen",
    "lobby.footerDesc": "<strong>Schatetsu</strong> \u2014 Beheers 9 wereldtalen onder offici\xEBle examennormen van Beginner tot Moedertaalniveau.",
    "cs.title": "KIES JE VECHTER",
    "cs.subtitle": "\u6226\u58EB\u3092\u9078\u3079 (89 Eenheden)",
    "cs.p1": "SPELER 1",
    "cs.cpu": "CPU TEGENSTANDER",
    "cs.stage": "ARENA:",
    "cs.zukanBtn": "\u{1F4D6} Zukan (89)",
    "cs.fightBtn": "\u2694\uFE0F START GEVECHT / \u6226\u95D8\u958B\u59CB",
    "cs.allUnits": "Alle ({n})",
    "lib.title": "JAPANSE LEERBOEKENBIBLIOTHEEK",
    "lib.subtitle": "\u6559\u79D1\u66F8\u30E9\u30A4\u30D6\u30E9\u30EA \u2014 Kies Boek &amp; Niveau en daag de Hoofdstukbaas uit!",
    "lib.fightBoss": "\u2694\uFE0F BEVECHT BOEKBAAS",
    "lib.empty": "Geen leerboeken op dit niveau.",
    "lib.chapters": "Hoofdstukken",
    "lib.missions": "Quizmissies",
    "glo.title": "JAPANS WOORDENBOEK &amp; GLOSSARIUM",
    "glo.subtitle": "\u7528\u8A9E\u96C6 \u2014 Volledig naslagwerk voor Hiragana, Katakana, Woordenschat, Kanji &amp; Grammatica",
    "glo.searchPh": "Zoek Japans (\u6F22\u5B57 / \u304B\u306A), romaji of betekenis...",
    "glo.all": "ALLES",
    "glo.vocab": "WOORDENSCHAT",
    "glo.grammar": "GRAMMATICA",
    "glo.allJlpt": "ALLE JLPT",
    "glo.entries": "{n} ITEMS",
    "jlpt.title": "JLPT EXAMENARENA",
    "jlpt.subtitle": "\u65E5\u672C\u8A9E\u80FD\u529B\u8A66\u9A13\u30D0\u30C8\u30EB \u2014 Kies niveau N5 t/m N1 &amp; spelmodus!",
    "jlpt.mockToggle": "\u{1F393} Offici\xEBle Proefexamenmodus (Verberg Furigana/Romaji \u2022 Schaal 0\u2013250, Geslaagd \u2265 200)",
    "jlpt.gauntletTitle": "\u2694\uFE0F JLPT BAAS-GAUNTLET",
    "jlpt.gauntletDesc": "Versla de niveaubaas: 1 Juist Antwoord = 1 Aanval / Zet (Q/E/R). Win de JLPT-badge!",
    "jlpt.blitzTitle": "\u26A1 JLPT SNELBLITZ (60s)",
    "jlpt.blitzDesc": "Tijdrace van 60 seconden! Beantwoord vragen achter elkaar voor hoge combo-multipliers!",
    "jlpt.survivalTitle": "\u{1F480} JLPT OVERLEVING (3 LEVENS)",
    "jlpt.survivalDesc": "Uithoudingstest met beperkte levens (\u2764\uFE0F\u2764\uFE0F\u2764\uFE0F). 3 fouten betekent verlies! Blijf overeind!",
    "jlpt.certified": "\u{1F3C5} GECERTIFICEERD",
    "jlpt.challenge": "UITDAGING",
    "jlpt.bossTitle": "NIVEAU-BESCHERMBAAS",
    "jlpt.recordTitle": "JOUW JLPT {tier} RECORD",
    "jlpt.passed": "\u{1F3C5} GESLAAGD",
    "jlpt.notPassed": "NOG NIET GESLAAGD",
    "camp.title": "60-LEVEL JAPANSE CAMPAGNE",
    "camp.subtitle": "60\u6BB5\u968E\u30AD\u30E3\u30F3\u30DA\u30FC\u30F3 \u2014 Verover alle 60 Fases (N5 \u2192 Grandmaster)!",
    "camp.playNext": "\u25B6 SPEEL VOLGENDE FASE",
    "camp.arcAll": "ALLES (60)",
    "camp.arc1": "DEEL 1: KANA (1\u20139)",
    "camp.arc2": "DEEL 2: WOORDEN (10\u201319)",
    "camp.arc3": "DEEL 3: KANJI N4 (20\u201329)",
    "camp.arc4": "DEEL 4: GRAMMATICA N3\u2013N2 (30\u201338)",
    "camp.arc5": "DEEL 5: MEESTER N1 (39\u201345)",
    "camp.arc6": "DEEL 6: GRANDMASTER (46\u201360)",
    "camp.summary": "VOLTOOID: {clr} / {tot} FASES \u2022 NOG {rem} TE GAAN!",
    "camp.allCleared": "\u{1F451} ALLE 60 VOLTOOID \u2014 SPEEL LV.60 OPNIEUW",
    "camp.nextBtn": "\u25B6 SPEEL: FASE {next} (NOG {rem})",
    "battle.logTitle": "GEVECHTSLOGBOEK \u6226\u95D8\u8A18\u9332",
    "battle.studyTitle": "STUDIEKAART \u5B66\u7FD2\u30E1\u30E2",
    "battle.lastMission": "LAATSTE MISSIE",
    "battle.quickGuide": "Kies Aanval [1-4] of Beweging [Q/E/R]. Antwoord snel (<2.5s) voor snelheidsbonus &amp; spaar KI tot 75+ voor Ultimate [4]!",
    "battle.parry": "\u{1F6E1}\uFE0F Weren / Parry",
    "battle.emote": "\u{1F91D} Partnerhulp",
    "battle.comboLabel": "QUIZ-COMBO",
    "quiz.voice": "\u{1F50A} Stem",
    "quiz.combo": "Combo x{n}",
    "quiz.explainCorrect": "\u2705 Juist!",
    "quiz.explainWrong": "\u274C Helaas Fout",
    "quiz.continue": "Verder Vechten \u2192",
    "quiz.continueDojo": "Volgende \u2192",
    "quiz.shieldSaved": "\u{1F415} Shiba-Bot ving je 1e fout op! (0 SCHADE)",
    "vic.titleWin": "GEWONNEN!",
    "vic.titleLose": "VERLOREN",
    "vic.yonkomaTitle": "4-PANEL STRIPSAMENVATTING (\u56DB\u30B3\u30DE YONKOMA) &amp; WOORDEN",
    "vic.rematch": "OPNIEUW",
    "vic.nextLevel": "VOLGENDE FASE \u2192",
    "vic.chars": "PERSONAGES",
    "vic.menu": "HOOFDMENU",
    "vic.acc": "NAUWKEURIGHEID",
    "vic.mockPass": "PROEF GESLAAGD",
    "vic.mockScale": "250 SCHAAL",
    "vic.bestCombo": "BESTE COMBO",
    "vic.correctCount": "JUIST",
    "vic.rank": "RANG",
    "vic.panel1": "01 OPENING",
    "vic.panel2": "02 CLIMAX",
    "vic.panel3": "03 KERNWOORD",
    "vic.panel4": "04 SLOT",
    "dojo.title": "TRAINING DOJO",
    "dojo.subtitle": "\u9053\u5834 \u2014 Flitskaarten, Kakitori Schrijven &amp; Radicalen",
    "dojo.modeCard": "\u{1F0CF} Flitskaart",
    "dojo.modeKakitori": "\u{1F58C}\uFE0F Kakitori Schrijven",
    "dojo.modeRadical": "\u{1F9E9} Radicalen Bouwen",
    "dojo.flipHint": "KLIK KAART VOOR BETEKENIS",
    "dojo.prev": "\u2190 VORIGE",
    "dojo.voice": "\u{1F50A} STEM",
    "dojo.next": "VOLGENDE \u2192",
    "dojo.writeTitle": "\u{1F58C}\uFE0F Schrijfoefening",
    "dojo.clear": "Wissen",
    "dojo.writeHint": "Schrijf langs het hulpraster",
    "dojo.mastery": "BEHEERSINGSVOORTGANG",
    "dojo.weakQueue": "ZWAKKE ITEMS WACHTRIJ (SRS)",
    "dojo.practiceBtn": "\u26A1 START OEFENQUIZ",
    "dojo.noWeak": "Nog geen zwakke items! Probeer de Oefenquiz.",
    "prog.title": "LEERVOORTGANG",
    "prog.subtitle": "\u9032\u6357\u3068\u7D71\u8A08",
    "prog.goshuin": "GOSHUIN STEMPELBOEK (\u5FA1\u6731\u5370\u5E33)",
    "prog.goshuinSub": "Japanse Zegelcollectie",
    "prog.achievements": "PRESTATIES",
    "prog.recent": "RECENTE GEVECHTEN",
    "prog.srsTitle": "OPENSTAANDE SRS HERHALING (SM-2)",
    "prog.srsBtn": "\u26A1 Nu Oefenen",
    "prog.srsEmpty": "Er staan momenteel geen SM-2 kaarten open!",
    "prog.leaderboard": "SERVER RANGLIJST (LEADERBOARD)",
    "prog.record": "GEVECHTS- &amp; QUIZRECORD",
    "prog.wins": "WINST",
    "prog.losses": "VERLIES",
    "prog.acc": "QUIZ-ACCURATESSE",
    "set.title": "INSTELLINGEN",
    "set.subtitle": "\u8A2D\u5B9A",
    "set.audioSection": "AUDIO",
    "set.bgmToggle": "Achtergrondmuziek (BGM)",
    "set.bgmVol": "BGM Volume",
    "set.sfxVol": "SFX Volume",
    "set.gameplaySection": "GAMEPLAY &amp; TAAL",
    "set.difficulty": "Moeilijkheidsgraad",
    "set.lang": "Taal van Interface &amp; Vertaling",
    "set.romaji": "Romaji-hints tonen",
    "set.shake": "Schermschudden",
    "set.particles": "Deeltjeseffecten",
    "set.bloom": "Arena-gloed &amp; Effecten",
    "set.profileSection": "SPELERSPROFIEL &amp; BACK-UP (PWA)",
    "set.profileName": "Profielnaam (Sync &amp; Ranglijst)",
    "set.saveBtn": "Opslaan",
    "set.backupLabel": "Voortgang Back-up (.JSON)",
    "set.exportBtn": "\u2B07\uFE0F Exporteer Save",
    "set.importBtn": "\u2B06\uFE0F Importeer Save",
    "set.controlsSection": "TOETSENBORD-BESTURING",
    "set.ctrl1": "Aanvalsvaardigheden / Quizantwoord",
    "set.ctrl2": "Bewegingsmissies (Dash / Ontwijk / Focus)",
    "set.ctrl3": "Navigeer Karakterraster",
    "set.ctrl4": "Terug naar Hoofdmenu",
    "modal.resetTitle": "Alle Voortgang Wissen?",
    "modal.resetDesc": "Hiermee worden al je XP, rang, Campagne-sterren en foutnotities blijvend gewist.",
    "modal.cancel": "Annuleren",
    "modal.resetConfirm": "Ja, Nu Wissen",
    "modal.finBadge": "\u{1F58C}\uFE0F FINISH! SLOTSTREEK",
    "modal.finTitle": "Trek Kanji",
    "modal.finTitleEnd": "voor de Finale!",
    "modal.finHint": "Teken met muis of vinger (0/100%)",
    "modal.finSkip": "Snelle Executie \u25B6",
    "modal.quitTitle": "Spel Afsluiten?",
    "modal.quitDesc": "Je voortgang is automatisch opgeslagen! Bedankt voor het oefenen met Schatetsu (\u304A\u75B2\u308C\u69D8\u3067\u3057\u305F!).",
    "modal.quitStay": "Blijven",
    "modal.quitConfirm": "Afsluiten",
    "modal.zukanTitle": "\u{1F4D6} MECHA-ZUKAN (89 Chibi Mecha Plamo-Catalogus)",
    "modal.zukanSub": "Modelnummers, mecha-persoonlijkheden &amp; kenmerkende aanvallen",
    "modal.zukanSearch": "Zoek naam / element / specialiteit...",
    "modal.close": "\u2715 Sluiten"
  };
  var ZH_DICT = {
    "doc.title": "Schatetsu \u2014 \u54F2\u5B66\u4E0E\u8BED\u8A00\u673A\u7532\u7ADE\u6280\u573A",
    "hud.mistakes": "\u9519\u9898\u672C",
    "hud.bgmOn": "\u80CC\u666F\u97F3: \u5F00",
    "hud.bgmOff": "\u80CC\u666F\u97F3: \u5173",
    "hud.themeNight": "\u591C\u95F4",
    "hud.themeDay": "\u767D\u5929",
    "hud.closeMenu": "\u2715 \u83DC\u5355",
    "hud.backMenu": "\u83DC\u5355",
    "hud.backLobby": "\u5927\u5385",
    "hud.switchLang": "\u5207\u6362",
    "hud.rank.pemula": "\u521D\u5B66\u8005",
    "hud.rank.pelajar": "\u5B66\u4E60\u8005",
    "hud.rank.penjelajah": "\u63A2\u7D22\u8005",
    "hud.rank.ahli": "\u4E13\u5BB6",
    "hud.rank.master": "\u5927\u5E08",
    "hud.srsDue": "\u{1F514} \u5F85\u590D\u4E60:",
    "gate.badge": "SCHATETSU \u2022 \u591A\u8BED\u8A00\u673A\u7532\u7ADE\u6280\u573A",
    "gate.sub": "\u51C6\u5907\u597D\u4E0EQ\u7248\u673A\u7532\u4E00\u8D77\u7EC3\u4E60\u5047\u540D\u3001\u8BCD\u6C47\u3001\u6C49\u5B57\u4E0EJLPT\u4E86\u5417\uFF01",
    "gate.start": "\u25B6 \u5F00\u59CB\u6E38\u620F",
    "gate.continue": "\u25B6 \u7EE7\u7EED\u5192\u9669",
    "gate.startMetaNew": "\u5F00\u542F\u5168\u65B0\u65E5\u8BED\u5192\u9669",
    "gate.startMetaResume": "\u7EE7\u7EED \u2022 LV.{lvl} \u2022 {xp} XP \u2022 {clr}/60 \u5173",
    "gate.options": "\u2699\uFE0F \u8BBE\u7F6E\u9009\u9879",
    "gate.quit": "\u{1F6AA} \u9000\u51FA\u6E38\u620F",
    "gate.nameLabel": "\u73A9\u5BB6\u540D\u79F0\uFF08\u5FC5\u586B\uFF09",
    "gate.namePh": "\u8BF7\u8F93\u5165\u60A8\u7684\u540D\u5B57\uFF083\u201324\u4E2A\u5B57\u7B26\uFF09...",
    "gate.passLabel": "\u5BC6\u7801 / PIN\uFF08\u81F3\u5C114\u4F4D\uFF09",
    "gate.passPh": "\u8BF7\u8F93\u5165\u5BC6\u7801\u6216PIN...",
    "gate.authNote": "\u70B9\u51FB\u5F00\u59CB\u5373\u81EA\u52A8\u6CE8\u518C\u65B0\u8D26\u53F7\u6216\u767B\u5F55\u3002\u672C\u6E38\u620F\u4E0D\u63D0\u4F9B\u6E38\u5BA2\u6A21\u5F0F\u3002",
    "gate.rememberMe": "\u5728\u6B64\u8BBE\u5907\u4E0A\u8BB0\u4F4F\u6211",
    "gate.switchUser": "\u5207\u6362\u73A9\u5BB6",
    "gate.signedAs": "\u{1F512} \u5F53\u524D\u767B\u5F55\uFF1A{name}",
    "lang.title": "\u9009\u62E9\u4F60\u8981\u5B66\u4E60\u7684\u8BED\u8A00",
    "lang.sub": "\u6240\u6709\u9898\u5E93\u5747\u5BF9\u6807\u56FD\u9645\u5B98\u65B9\u8003\u8BD5\u6807\u51C6\uFF08JLPT\u3001TOPIK\u3001HSK\u3001\u6B4C\u5FB7\u3001DELF\u3001NT2\u3001BIPA\u3001\u6258\u4E1A\u3001APT\uFF09",
    "lang.studyBtn": "\u{1F393} \u5B66\u4E60:",
    "lobby.backLang": "\u5207\u6362\u8BED\u8A00",
    "aid.label": "\u5B66\u4E60\u8F85\u52A9\uFF1A",
    "aid.furigana": "\u632F\u5047\u540D",
    "aid.romaji": "\u7F57\u9A6C\u97F3",
    "aid.sfx": "\u6E38\u620F\u97F3\u6548",
    "aid.reset": "\u91CD\u7F6E\u8FDB\u5EA6",
    "aid.daily": "\u{1F3AF} \u6BCF\u65E5: {dc}/5 \u2022 \u{1F525} \u8FDE\u7EED{ds}\u5929",
    "sky.morning": "\u{1F305} \u6E05\u6668\u6674\u7A7A \u2022 \u671D",
    "sky.sunset": "\u{1F307} \u9EC4\u660F\u665A\u971E \u2022 \u5915\u713C\u3051",
    "sky.night": "\u{1F3EE} \u591C\u95F4\u706F\u7B3C \u2022 \u63D0\u706F",
    "lobby.heroSub": "\u4E0EQ\u7248\u673A\u7532\u5E76\u80A9\u4F5C\u6218\uFF0C\u4ECE<strong>\u5047\u540D</strong>\u4E00\u8DEF\u901A\u5173\u5230<strong>JLPT N1</strong>\uFF01",
    "lobby.diffLabel": "\u9009\u62E9\u5B66\u4E60\u96BE\u5EA6\uFF1A",
    "lobby.diff.1": "Beginner \u2022 \u521D\u7EA7 Lv.1\uFF08A1 / N5 / HSK1 / TOPIK1\uFF09",
    "lobby.diff.2": "Intermediate \u2022 \u4E2D\u7EA7 Lv.2\uFF08A2 / N4 / HSK2-3 / TOPIK2\uFF09",
    "lobby.diff.3": "Hard \u2022 \u9AD8\u7EA7 Lv.3\uFF08B1-B2 / N3-N2 / HSK4 / TOPIK3-4\uFF09",
    "lobby.diff.4": "Ultra \u2022 \u8FDB\u9636 Lv.4\uFF08C1 / N1 / HSK5 / TOPIK5\uFF09",
    "lobby.diff.5": "Native Level \u2022 \u6BCD\u8BED\u7EA7 Lv.5\uFF08C2 / \u60EF\u7528\u8BED\u4E0E\u8BED\u611F\uFF09",
    "lobby.camp.title": "60\u5173\u6218\u5F79\u6A21\u5F0F",
    "lobby.camp.desc": '<strong class="font-jp">60\u6BB5\u968E\u30AD\u30E3\u30F3\u30DA\u30FC\u30F3</strong> \u2014 \u4ECE\u57FA\u7840\u5047\u540D\u5230N1\u5DC5\u5CF0\u5927\u5E08\u768460\u5173\u95EF\u5173\u4E4B\u65C5\u3002',
    "lobby.camp.prog": "\u5730\u56FE\u8FDB\u5EA6",
    "lobby.camp.pill": "\u5DF2\u901A\u5173 {clr}/{tot} \u2022 \u5269\u4F59 {rem} \u5173",
    "lobby.camp.ctaStart": "\u5F00\u59CB\u7B2C {num} \u5173",
    "lobby.camp.ctaCont": "\u7EE7\u7EED\u7B2C {num} \u5173",
    "lobby.camp.ctaReplay": "\u91CD\u73A9\u7B2C 60 \u5173",
    "lobby.jlpt.title": "JLPT \u8003\u7EA7\u6311\u6218 (N5 \u2192 N1)",
    "lobby.jlpt.desc": '<strong class="font-jp">\u80FD\u529B\u8A66\u9A13\u30E2\u30FC\u30C9</strong> \u2014 \u9996\u9886\u8F66\u8F6E\u6218\u300160\u79D2\u6781\u901F\u8D5B\u4E0E\u751F\u5B58\u6A21\u5F0F',
    "lobby.jlpt.target": "\u76EE\u6807: {tier}",
    "lobby.story.title": "\u6545\u4E8B\u6A21\u5F0F",
    "lobby.story.badge": "5\u4F4D\u5927\u5E08",
    "lobby.story.desc": '<strong class="font-jp">\u30B9\u30C8\u30FC\u30EA\u30FC\u30E2\u30FC\u30C9</strong> \u2014 \u6311\u62185\u4F4D\u65E5\u8BED\u5927\u5E08\u5F00\u542F\u70ED\u8840\u5BF9\u51B3\uFF01',
    "lobby.lib.badge": "9\u672C\u6559\u6750",
    "lobby.lib.title": "\u6559\u6750\u56FE\u4E66\u9986",
    "lobby.lib.desc": '<strong class="font-jp">\u6559\u79D1\u66F8</strong> \u2014 \u5927\u5BB6\u7684\u65E5\u8BED\u3001Genki\u3001Marugoto\u3001Tobira',
    "lobby.free.badge": "89\u53F0\u673A\u7532",
    "lobby.free.title": "\u81EA\u7531\u5BF9\u6218",
    "lobby.free.desc": '<strong class="font-jp">\u30D5\u30EA\u30FC\u30D0\u30C8\u30EB</strong> \u2014 \u4ECE89\u53F0Q\u7248\u673A\u7532\u4E2D\u4EFB\u9009\u51FA\u6218',
    "lobby.dojo.badge": "\u7EC3\u4E60",
    "lobby.dojo.title": "\u9053\u573A\u4FEE\u884C",
    "lobby.dojo.desc": '<strong class="font-jp">\u9053\u5834</strong> \u2014 \u8BB0\u5FC6\u95EA\u5361\u3001\u4E66\u5199\u4E0E\u81EA\u7531\u7EC3\u4E60',
    "lobby.util.ssw": "\u7279\u5B9A\u6280\u80FD\u60C5\u666F\u5BF9\u8BDD",
    "lobby.util.builder": "\u8FDE\u8BCD\u6210\u53E5",
    "lobby.util.match": "\u6781\u901F\u914D\u5BF9",
    "lobby.util.glossary": "\u65E5\u8BED\u8BCD\u5178",
    "lobby.util.progress": "\u5B66\u4E60\u7EDF\u8BA1",
    "lobby.util.settings": "\u7CFB\u7EDF\u8BBE\u7F6E",
    "lobby.footerDesc": "<strong>Schatetsu</strong> \u2014 \u5BF9\u6218\u5B66\u4E60\u5168\u74039\u95E8\u5B98\u65B9\u6807\u51C6\u8BED\u8A00\uFF0C\u4ECE Beginner \u76F4\u8FBE Native Level\u3002",
    "cs.title": "\u9009\u62E9\u4F60\u7684\u673A\u7532\u6218\u58EB",
    "cs.subtitle": "\u6226\u58EB\u3092\u9078\u3079 (89\u53F0\u673A\u4F53)",
    "cs.p1": "\u73A9\u5BB6 1",
    "cs.cpu": "\u7535\u8111\u5BF9\u624B",
    "cs.stage": "\u6218\u6597\u821E\u53F0:",
    "cs.zukanBtn": "\u{1F4D6} \u673A\u7532\u56FE\u9274 (89)",
    "cs.fightBtn": "\u2694\uFE0F \u5F00\u59CB\u6218\u6597 / \u6226\u95D8\u958B\u59CB",
    "cs.allUnits": "\u5168\u90E8 ({n})",
    "lib.title": "\u65E5\u8BED\u6559\u6750\u56FE\u4E66\u9986",
    "lib.subtitle": "\u6559\u79D1\u66F8\u30E9\u30A4\u30D6\u30E9\u30EA \u2014 \u9009\u62E9\u6559\u6750\u4E0E\u7B49\u7EA7\uFF0C\u6311\u6218\u7AE0\u8282\u9996\u9886\uFF01",
    "lib.fightBoss": "\u2694\uFE0F \u6311\u6218\u6559\u6750\u9996\u9886",
    "lib.empty": "\u8BE5\u7B49\u7EA7\u6682\u65E0\u6559\u6750\u3002",
    "lib.chapters": "\u7AE0",
    "lib.missions": "\u6D4B\u9A8C\u9898",
    "glo.title": "\u65E5\u8BED\u8BCD\u6C47\u4E0E\u8BED\u6CD5\u8BCD\u5178",
    "glo.subtitle": "\u7528\u8A9E\u96C6 \u2014 \u5047\u540D\u3001\u8BCD\u6C47\u3001\u6C49\u5B57\u4E0E\u8BED\u6CD5\u5168\u5E93\u68C0\u7D22",
    "glo.searchPh": "\u641C\u7D22\u65E5\u8BED (\u6F22\u5B57 / \u304B\u306A)\u3001\u7F57\u9A6C\u97F3\u6216\u91CA\u4E49...",
    "glo.all": "\u5168\u90E8",
    "glo.vocab": "\u8BCD\u6C47",
    "glo.grammar": "\u8BED\u6CD5",
    "glo.allJlpt": "\u5168\u90E8JLPT",
    "glo.entries": "{n} \u6761\u8BCD\u6761",
    "jlpt.title": "JLPT \u8003\u7EA7\u7ADE\u6280\u573A",
    "jlpt.subtitle": "\u65E5\u672C\u8A9E\u80FD\u529B\u8A66\u9A13\u30D0\u30C8\u30EB \u2014 \u9009\u62E9 N5 \u81F3 N1 \u7B49\u7EA7\u4E0E\u6218\u6597\u6A21\u5F0F\uFF01",
    "jlpt.mockToggle": "\u{1F393} \u6B63\u5F0F\u6A21\u62DF\u8003\u6A21\u5F0F\uFF08\u9690\u85CF\u632F\u5047\u540D/\u7F57\u9A6C\u97F3 \u2022 0\u2013250\u5206\u5236\uFF0C200\u5206\u53CA\u683C\uFF09",
    "jlpt.gauntletTitle": "\u2694\uFE0F JLPT \u9996\u9886\u6311\u6218\u8D5B",
    "jlpt.gauntletDesc": "\u51FB\u8D25\u672C\u7EA7\u5B88\u5173\u9996\u9886\uFF1A\u7B54\u5BF91\u9898 = 1\u6B21\u653B\u51FB\u6216\u79FB\u52A8 (Q/E/R)\uFF0C\u8D62\u53D6JLPT\u5FBD\u7AE0\uFF01",
    "jlpt.blitzTitle": "\u26A1 JLPT 60\u79D2\u6781\u901F\u8D5B",
    "jlpt.blitzDesc": "60\u79D2\u9650\u65F6\u7B54\u9898\uFF01\u8FDE\u7EED\u7B54\u5BF9\u53E0\u52A0\u9AD8\u500D\u8FDE\u51FB\u4E0E\u6700\u9AD8\u5206\u8BB0\u5F55\uFF01",
    "jlpt.survivalTitle": "\u{1F480} JLPT \u751F\u5B58\u8BD5\u70BC (3\u6761\u751F\u547D)",
    "jlpt.survivalDesc": "\u9650\u547D\u8010\u529B\u8003\u9A8C (\u2764\uFE0F\u2764\uFE0F\u2764\uFE0F)\u3002\u7B54\u95193\u6B21\u5373\u5931\u8D25\uFF0C\u575A\u6301\u5230\u51FB\u8D25\u9996\u9886\uFF01",
    "jlpt.certified": "\u{1F3C5} \u5DF2\u8BA4\u8BC1",
    "jlpt.challenge": "\u7B49\u7EA7\u6311\u6218",
    "jlpt.bossTitle": "\u5B88\u5173\u9996\u9886",
    "jlpt.recordTitle": "\u4F60\u7684 JLPT {tier} \u8BB0\u5F55",
    "jlpt.passed": "\u{1F3C5} \u5DF2\u901A\u8FC7",
    "jlpt.notPassed": "\u5C1A\u672A\u901A\u8FC7",
    "camp.title": "60\u5173\u65E5\u8BED\u95EF\u5173\u6218\u5F79",
    "camp.subtitle": "60\u6BB5\u968E\u30AD\u30E3\u30F3\u30DA\u30FC\u30F3 \u2014 \u5F81\u670D\u516860\u5173 (N5 \u2192 \u5DC5\u5CF0\u5927\u5E08)\uFF01",
    "camp.playNext": "\u25B6 \u8FDB\u5165\u4E0B\u4E00\u5173",
    "camp.arcAll": "\u5168\u90E8 (60)",
    "camp.arc1": "\u7B2C1\u7AE0\uFF1A\u5047\u540D (1\u20139)",
    "camp.arc2": "\u7B2C2\u7AE0\uFF1A\u8BCD\u6C47 (10\u201319)",
    "camp.arc3": "\u7B2C3\u7AE0\uFF1AN4\u6C49\u5B57 (20\u201329)",
    "camp.arc4": "\u7B2C4\u7AE0\uFF1AN3\u2013N2\u8BED\u6CD5 (30\u201338)",
    "camp.arc5": "\u7B2C5\u7AE0\uFF1AN1\u5DC5\u5CF0 (39\u201345)",
    "camp.arc6": "\u7B2C6\u7AE0\uFF1A\u5927\u5E08\u8BD5\u70BC (46\u201360)",
    "camp.summary": "\u5DF2\u901A\u5173: {clr} / {tot} \u5173 \u2022 \u8FD8\u5269 {rem} \u5173\uFF01",
    "camp.allCleared": "\u{1F451} \u516860\u5173\u5236\u9738 \u2014 \u91CD\u73A9\u7B2C60\u5173",
    "camp.nextBtn": "\u25B6 \u4E0B\u4E00\u5173: \u7B2C {next} \u5173 (\u5269 {rem} \u5173)",
    "battle.logTitle": "\u6218\u6597\u8BB0\u5F55",
    "battle.studyTitle": "\u5B66\u4E60\u7B14\u8BB0\u5361\u7247",
    "battle.lastMission": "\u4E0A\u4E00\u9053\u9898\u76EE",
    "battle.quickGuide": "\u9009\u62E9\u653B\u51FB [1-4] \u6216\u673A\u52A8 [Q/E/R]\u30022.5\u79D2\u5185\u4F5C\u7B54\u83B7\u901F\u5EA6\u52A0\u6210\uFF0C\u84C4\u6EE175+\u6C14\u529B\u53EF\u91CA\u653E\u5965\u4E49 [4]\uFF01",
    "battle.parry": "\u{1F6E1}\uFE0F \u9632\u5FA1 / \u5F39\u53CD",
    "battle.emote": "\u{1F91D} \u4F19\u4F34\u652F\u63F4",
    "battle.comboLabel": "\u7B54\u9898\u8FDE\u51FB",
    "quiz.voice": "\u{1F50A} \u6717\u8BFB",
    "quiz.combo": "\u8FDE\u51FB x{n}",
    "quiz.explainCorrect": "\u2705 \u56DE\u7B54\u6B63\u786E\uFF01",
    "quiz.explainWrong": "\u274C \u5DEE\u4E00\u70B9",
    "quiz.continue": "\u7EE7\u7EED\u6218\u6597 \u2192",
    "quiz.continueDojo": "\u4E0B\u4E00\u9898 \u2192",
    "quiz.shieldSaved": "\u{1F415} \u67F4\u72AC\u673A\u5668\u4EBA\u5E2E\u4F60\u6321\u4E0B\u4E86\u9996\u6B21\u5931\u8BEF\uFF01(0 \u4F24\u5BB3)",
    "vic.titleWin": "\u80DC\u5229\uFF01",
    "vic.titleLose": "\u6218\u8D25",
    "vic.yonkomaTitle": "\u56DB\u683C\u6F2B\u753B\u6218\u62A5 (\u56DB\u30B3\u30DE) \u4E0E\u5B66\u4E60\u8BCD\u6C47",
    "vic.rematch": "\u518D\u6765\u4E00\u5C40",
    "vic.nextLevel": "\u4E0B\u4E00\u5173 \u2192",
    "vic.chars": "\u66F4\u6362\u89D2\u8272",
    "vic.menu": "\u8FD4\u56DE\u5927\u5385",
    "vic.acc": "\u51C6\u786E\u7387",
    "vic.mockPass": "\u6A21\u8003\u53CA\u683C",
    "vic.mockScale": "250\u5206\u5236",
    "vic.bestCombo": "\u6700\u9AD8\u8FDE\u51FB",
    "vic.correctCount": "\u7B54\u5BF9\u9898\u6570",
    "vic.rank": "\u6218\u58EB\u7B49\u7EA7",
    "vic.panel1": "01 \u8D77",
    "vic.panel2": "02 \u8F6C",
    "vic.panel3": "03 \u8BCD",
    "vic.panel4": "04 \u7ED3",
    "dojo.title": "\u4FEE\u884C\u9053\u573A",
    "dojo.subtitle": "\u9053\u5834 \u2014 \u95EA\u5361\u8BB0\u5FC6\u3001\u4E66\u5199\u7EC3\u4E60\u4E0E\u90E8\u9996\u62FC\u5B57",
    "dojo.modeCard": "\u{1F0CF} \u95EA\u5361\u5B66\u4E60",
    "dojo.modeKakitori": "\u{1F58C}\uFE0F \u624B\u5199\u4E34\u6479",
    "dojo.modeRadical": "\u{1F9E9} \u90E8\u9996\u62FC\u6C49\u5B57",
    "dojo.flipHint": "\u70B9\u51FB\u5361\u7247\u67E5\u770B\u91CA\u4E49",
    "dojo.prev": "\u2190 \u4E0A\u4E00\u5F20",
    "dojo.voice": "\u{1F50A} \u53D1\u97F3",
    "dojo.next": "\u4E0B\u4E00\u5F20 \u2192",
    "dojo.writeTitle": "\u{1F58C}\uFE0F \u4E66\u5199\u7EC3\u4E60",
    "dojo.clear": "\u6E05\u7A7A",
    "dojo.writeHint": "\u6CBF\u7740\u7C73\u5B57\u53C2\u8003\u7EBF\u63CF\u7EA2\u7EC3\u4E60",
    "dojo.mastery": "\u638C\u63E1\u5EA6\u7EDF\u8BA1",
    "dojo.weakQueue": "\u8584\u5F31\u9879\u590D\u4E60\u961F\u5217 (SRS)",
    "dojo.practiceBtn": "\u26A1 \u5F00\u59CB\u9053\u573A\u6D4B\u9A8C",
    "dojo.noWeak": "\u6682\u65E0\u8584\u5F31\u9879\uFF01\u70B9\u51FB\u4E0B\u65B9\u6D4B\u9A8C\u8BD5\u8BD5\u5427\u3002",
    "prog.title": "\u5B66\u4E60\u8FDB\u5EA6\u4E0E\u7EDF\u8BA1",
    "prog.subtitle": "\u9032\u6357\u3068\u7D71\u8A08",
    "prog.goshuin": "\u5FA1\u6731\u5370\u6536\u96C6\u518C (\u5FA1\u6731\u5370\u5E33)",
    "prog.goshuinSub": "\u548C\u98CE\u5370\u7AE0\u6536\u85CF",
    "prog.achievements": "\u6210\u5C31\u5FBD\u7AE0",
    "prog.recent": "\u8FD1\u671F\u5BF9\u6218",
    "prog.srsTitle": "\u5230\u671F SRS \u590D\u4E60\u961F\u5217 (SM-2)",
    "prog.srsBtn": "\u26A1 \u7ACB\u5373\u590D\u4E60",
    "prog.srsEmpty": "\u76EE\u524D\u6CA1\u6709\u5230\u671F\u7684 SM-2 \u8BB0\u5FC6\u5361\u7247\uFF01",
    "prog.leaderboard": "\u670D\u52A1\u5668\u6392\u884C\u699C (LEADERBOARD)",
    "prog.record": "\u6218\u6597\u4E0E\u6D4B\u9A8C\u603B\u6218\u7EE9",
    "prog.wins": "\u80DC\u573A",
    "prog.losses": "\u8D25\u573A",
    "prog.acc": "\u6D4B\u9A8C\u51C6\u786E\u7387",
    "set.title": "\u7CFB\u7EDF\u8BBE\u7F6E",
    "set.subtitle": "\u8A2D\u5B9A",
    "set.audioSection": "\u97F3\u9891\u8BBE\u7F6E",
    "set.bgmToggle": "\u80CC\u666F\u97F3\u4E50 (BGM)",
    "set.bgmVol": "BGM \u97F3\u91CF",
    "set.sfxVol": "\u97F3\u6548\u97F3\u91CF",
    "set.gameplaySection": "\u6E38\u620F\u6027\u4E0E\u754C\u9762\u8BED\u8A00",
    "set.difficulty": "\u9898\u76EE\u96BE\u5EA6",
    "set.lang": "\u754C\u9762\u4E0E\u7FFB\u8BD1\u8BED\u8A00",
    "set.romaji": "\u663E\u793A\u7F57\u9A6C\u97F3\u63D0\u793A",
    "set.shake": "\u5C4F\u5E55\u9707\u52A8\u53CD\u9988",
    "set.particles": "\u7C92\u5B50\u7279\u6548",
    "set.bloom": "\u7ADE\u6280\u573A\u5149\u5F71\u7279\u6548",
    "set.profileSection": "\u73A9\u5BB6\u6863\u6848\u4E0E\u5B58\u6863\u5907\u4EFD (PWA)",
    "set.profileName": "\u73A9\u5BB6\u6635\u79F0 (\u540C\u6B65\u4E0E\u6392\u884C\u699C)",
    "set.saveBtn": "\u4FDD\u5B58",
    "set.backupLabel": "\u8FDB\u5EA6\u5907\u4EFD (.JSON)",
    "set.exportBtn": "\u2B07\uFE0F \u5BFC\u51FA\u5B58\u6863",
    "set.importBtn": "\u2B06\uFE0F \u5BFC\u5165\u5B58\u6863",
    "set.controlsSection": "\u952E\u76D8\u5FEB\u6377\u952E",
    "set.ctrl1": "\u91CA\u653E\u653B\u51FB\u6280\u80FD / \u9009\u62E9\u7B54\u6848",
    "set.ctrl2": "\u6218\u672F\u79FB\u52A8\u4EFB\u52A1 (\u51B2\u523A / \u540E\u64A4 / \u805A\u6C14)",
    "set.ctrl3": "\u6D4F\u89C8\u89D2\u8272\u7F51\u683C",
    "set.ctrl4": "\u8FD4\u56DE\u4E3B\u83DC\u5355",
    "modal.resetTitle": "\u91CD\u7F6E\u5168\u90E8\u8FDB\u5EA6\uFF1F",
    "modal.resetDesc": "\u6B64\u64CD\u4F5C\u5C06\u6C38\u4E45\u6E05\u9664\u60A8\u7684\u7ECF\u9A8C\u503C\u3001\u6BB5\u4F4D\u3001\u6218\u5F79\u661F\u661F\u548C\u9519\u9898\u8BB0\u5F55\u3002",
    "modal.cancel": "\u53D6\u6D88",
    "modal.resetConfirm": "\u786E\u8BA4\u91CD\u7F6E",
    "modal.finBadge": "\u{1F58C}\uFE0F FINISH! \u7EC8\u7ED3\u4E00\u7B14",
    "modal.finTitle": "\u63CF\u753B\u6C49\u5B57",
    "modal.finTitleEnd": "\u89E6\u53D1\u7EC8\u7ED3\u6280\uFF01",
    "modal.finHint": "\u4F7F\u7528\u9F20\u6807\u6216\u624B\u6307\u63CF\u7ED8\u7B14\u753B (0/100%)",
    "modal.finSkip": "\u5FEB\u901F\u91CA\u653E \u25B6",
    "modal.quitTitle": "\u9000\u51FA\u6E38\u620F\uFF1F",
    "modal.quitDesc": "\u60A8\u7684\u5B66\u4E60\u8FDB\u5EA6\u5DF2\u81EA\u52A8\u4FDD\u5B58\uFF01\u611F\u8C22\u4E0E Schatetsu \u4E00\u8D77\u4FEE\u884C (\u304A\u75B2\u308C\u69D8\u3067\u3057\u305F!).",
    "modal.quitStay": "\u7559\u4E0B",
    "modal.quitConfirm": "\u9000\u51FA",
    "modal.zukanTitle": "\u{1F4D6} \u673A\u7532\u56FE\u9274 (89\u53F0Q\u7248\u673A\u7532\u6A21\u578B\u76EE\u5F55)",
    "modal.zukanSub": "\u673A\u578B\u7F16\u53F7\u3001\u6027\u683C\u8BBE\u5B9A\u4E0E\u62DB\u724C\u62DB\u5F0F\u8BCD\u6C47",
    "modal.zukanSearch": "\u641C\u7D22\u540D\u79F0 / \u5C5E\u6027 / \u4E13\u957F...",
    "modal.close": "\u2715 \u5173\u95ED"
  };
  var DE_DICT = {
    "doc.title": "Schatetsu \u2014 Polyglot Mecha-Arena",
    "hud.mistakes": "Fehlerheft",
    "hud.bgmOn": "BGM: EIN",
    "hud.bgmOff": "BGM: AUS",
    "hud.themeNight": "NACHT",
    "hud.themeDay": "TAG",
    "hud.closeMenu": "\u2715 Men\xFC",
    "hud.backMenu": "MEN\xDC",
    "hud.backLobby": "Lobby",
    "hud.switchLang": "\xC4ndern",
    "hud.rank.pemula": "Anf\xE4nger",
    "hud.rank.pelajar": "Lernender",
    "hud.rank.penjelajah": "Entdecker",
    "hud.rank.ahli": "Experte",
    "hud.rank.master": "Meister",
    "hud.srsDue": "\u{1F514} SRS F\xE4llig:",
    "gate.badge": "SCHATETSU \u2022 POLYGLOT MECHA-ARENA",
    "gate.sub": "Bereit, Kana, Vokabeln, Kanji &amp; JLPT mit Chibi-Mechas zu meistern!",
    "gate.start": "\u25B6 START",
    "gate.continue": "\u25B6 FORTSETZEN",
    "gate.startMetaNew": "Neues Abenteuer starten",
    "gate.startMetaResume": "Weiter \u2022 LV.{lvl} \u2022 {xp} XP \u2022 {clr}/60 Level",
    "gate.options": "\u2699\uFE0F OPTIONEN",
    "gate.quit": "\u{1F6AA} BEENDEN",
    "gate.nameLabel": "Spielername (Pflichtfeld)",
    "gate.namePh": "Name eingeben (3\u201324 Zeichen)...",
    "gate.passLabel": "PIN / Passwort (Mind. 4 Zeichen)",
    "gate.passPh": "Konto-PIN oder Passwort...",
    "gate.authNote": "Neue Namen werden beim START automatisch registriert. Kein Gastmodus.",
    "gate.rememberMe": "Auf diesem Ger\xE4t merken",
    "gate.switchUser": "Spieler wechseln",
    "gate.signedAs": "\u{1F512} Angemeldet als {name}",
    "lang.title": "W\xE4hle deine Lernsprache",
    "lang.sub": "Aufgaben nach offiziellen Pr\xFCfungsstandards (JLPT, TOPIK, HSK, Goethe, DELF, NT2, BIPA, TOEIC, APT)",
    "lang.studyBtn": "\u{1F393} Lernen:",
    "lobby.backLang": "Sprache \xE4ndern",
    "aid.label": "Lernhilfen:",
    "aid.furigana": "Furigana",
    "aid.romaji": "Romaji",
    "aid.sfx": "Soundeffekte",
    "aid.reset": "Fortschritt zur\xFCcksetzen",
    "aid.daily": "\u{1F3AF} T\xE4glich: {dc}/5 \u2022 \u{1F525} {ds} Tage",
    "sky.morning": "\u{1F305} Klarer Morgen \u2022 \u671D",
    "sky.sunset": "\u{1F307} Abendrot Yuuyake \u2022 \u5915\u713C\u3051",
    "sky.night": "\u{1F3EE} Laternennacht \u2022 \u63D0\u706F",
    "lobby.heroSub": "Meistere Japanisch von <strong>Kana</strong> bis <strong>JLPT N1</strong> im Duell mit Chibi-Mechas!",
    "lobby.diffLabel": "Schwierigkeitsgrad w\xE4hlen:",
    "lobby.diff.1": "Beginner \u2022 Lv.1 Grundstufe (A1 / N5 / HSK1 / TOPIK1)",
    "lobby.diff.2": "Intermediate \u2022 Lv.2 Mittelstufe (A2 / N4 / HSK2-3 / TOPIK2)",
    "lobby.diff.3": "Hard \u2022 Lv.3 Aufbaustufe (B1-B2 / N3-N2 / HSK4 / TOPIK3-4)",
    "lobby.diff.4": "Ultra \u2022 Lv.4 Oberstufe (C1 / N1 / HSK5 / TOPIK5)",
    "lobby.diff.5": "Native Level \u2022 Lv.5 Muttersprache (C2 / Idiome & Nuancen)",
    "lobby.camp.title": "60-Level-Kampagne",
    "lobby.camp.desc": '<strong class="font-jp">60\u6BB5\u968E\u30AD\u30E3\u30F3\u30DA\u30FC\u30F3</strong> \u2014 60 Etappen von Basis-Kana bis Gro\xDFmeister N1.',
    "lobby.camp.prog": "Kartenfortschritt",
    "lobby.camp.pill": "{clr}/{tot} Geschafft \u2022 {rem} Offen",
    "lobby.camp.ctaStart": "Etappe {num} starten",
    "lobby.camp.ctaCont": "Etappe {num} fortsetzen",
    "lobby.camp.ctaReplay": "Etappe 60 wiederholen",
    "lobby.jlpt.title": "JLPT-Pr\xFCfungsspiele (N5 \u2192 N1)",
    "lobby.jlpt.desc": '<strong class="font-jp">\u80FD\u529B\u8A66\u9A13\u30E2\u30FC\u30C9</strong> \u2014 Gauntlet, 60s-Blitz &amp; \xDCberlebensmodus',
    "lobby.jlpt.target": "Ziel: {tier}",
    "lobby.story.title": "Story-Modus",
    "lobby.story.badge": "5 Meister",
    "lobby.story.desc": '<strong class="font-jp">\u30B9\u30C8\u30FC\u30EA\u30FC\u30E2\u30FC\u30C9</strong> \u2014 Fordere 5 Sprachmeister im Duell heraus!',
    "lobby.lib.badge": "9 B\xFCcher",
    "lobby.lib.title": "Lehrbuch-Bibliothek",
    "lobby.lib.desc": '<strong class="font-jp">\u6559\u79D1\u66F8</strong> \u2014 Minna, Genki, Marugoto, Tobira',
    "lobby.free.badge": "89 Mechas",
    "lobby.free.title": "Freier Kampf",
    "lobby.free.desc": '<strong class="font-jp">\u30D5\u30EA\u30FC\u30D0\u30C8\u30EB</strong> \u2014 W\xE4hle 1 von 89 Chibi-Mechas',
    "lobby.dojo.badge": "Training",
    "lobby.dojo.title": "Dojo-Training",
    "lobby.dojo.desc": '<strong class="font-jp">\u9053\u5834</strong> \u2014 Lernkarten &amp; freies \xDCben',
    "lobby.util.ssw": "SSW Rollenspiel",
    "lobby.util.builder": "Satzbau",
    "lobby.util.match": "Schnellzuordnung",
    "lobby.util.glossary": "W\xF6rterbuch",
    "lobby.util.progress": "Statistiken",
    "lobby.util.settings": "Einstellungen",
    "lobby.footerDesc": "<strong>Schatetsu</strong> \u2014 Meistere 9 Weltsprachen nach Pr\xFCfungsstandard von Beginner bis Native Level.",
    "cs.title": "K\xC4MPFER W\xC4HLEN",
    "cs.subtitle": "\u6226\u58EB\u3092\u9078\u3079 (89 Einheiten)",
    "cs.p1": "SPIELER 1",
    "cs.cpu": "CPU-GEGNER",
    "cs.stage": "ARENA:",
    "cs.zukanBtn": "\u{1F4D6} Zukan (89)",
    "cs.fightBtn": "\u2694\uFE0F KAMPF STARTEN / \u6226\u95D8\u958B\u59CB",
    "cs.allUnits": "Alle ({n})",
    "lib.title": "JAPANISCHE LEHRBUCH-BIBLIOTHEK",
    "lib.subtitle": "\u6559\u79D1\u66F8\u30E9\u30A4\u30D6\u30E9\u30EA \u2014 Buch &amp; Stufe w\xE4hlen und Kapitelboss herausfordern!",
    "lib.fightBoss": "\u2694\uFE0F BUCHBOSS BEK\xC4MPFEN",
    "lib.empty": "Keine Lehrb\xFCcher f\xFCr diese Stufe.",
    "lib.chapters": "Kapitel",
    "lib.missions": "Quiz-Missionen",
    "glo.title": "JAPANISCHES W\xD6RTERBUCH &amp; GLOSSAR",
    "glo.subtitle": "\u7528\u8A9E\u96C6 \u2014 Vollst\xE4ndige Referenz f\xFCr Hiragana, Katakana, Vokabeln, Kanji &amp; Grammatik",
    "glo.searchPh": "Suche Japanisch (\u6F22\u5B57 / \u304B\u306A), Romaji oder Bedeutung...",
    "glo.all": "ALLE",
    "glo.vocab": "VOKABELN",
    "glo.grammar": "GRAMMATIK",
    "glo.allJlpt": "ALLE JLPT",
    "glo.entries": "{n} EINTR\xC4GE",
    "jlpt.title": "JLPT-PR\xDCFUNGSARENA",
    "jlpt.subtitle": "\u65E5\u672C\u8A9E\u80FD\u529B\u8A66\u9A13\u30D0\u30C8\u30EB \u2014 W\xE4hle Stufe N5 bis N1 &amp; Spielmodus!",
    "jlpt.mockToggle": "\u{1F393} Offizieller Probetest-Modus (Furigana/Romaji ausblenden \u2022 Skala 0\u2013250, Bestehen \u2265 200)",
    "jlpt.gauntletTitle": "\u2694\uFE0F JLPT BOSS-GAUNTLET",
    "jlpt.gauntletDesc": "Besiege den Stufenboss: 1 Richtige Antwort = 1 Angriff / Zug (Q/E/R). Hol dir das JLPT-Abzeichen!",
    "jlpt.blitzTitle": "\u26A1 JLPT ZEITBLITZ (60s)",
    "jlpt.blitzDesc": "60-Sekunden-Zeitjagd! Beantworte JLPT-Fragen am St\xFCck f\xFCr hohe Kombo-Multiplikatoren!",
    "jlpt.survivalTitle": "\u{1F480} JLPT \xDCBERLEBEN (3 LEBEN)",
    "jlpt.survivalDesc": "Ausdauerpr\xFCfung mit begrenzten Leben (\u2764\uFE0F\u2764\uFE0F\u2764\uFE0F). 3 Fehler bedeuten das Aus!",
    "jlpt.certified": "\u{1F3C5} ZERTIFIZIERT",
    "jlpt.challenge": "HERAUSFORDERUNG",
    "jlpt.bossTitle": "STUFEN-W\xC4CHTERBOSS",
    "jlpt.recordTitle": "DEIN JLPT {tier} REKORD",
    "jlpt.passed": "\u{1F3C5} BESTANDEN",
    "jlpt.notPassed": "NOCH NICHT BESTANDEN",
    "camp.title": "60-LEVEL JAPANISCH-KAMPAGNE",
    "camp.subtitle": "60\u6BB5\u968E\u30AD\u30E3\u30F3\u30DA\u30FC\u30F3 \u2014 Erobere alle 60 Etappen (N5 \u2192 Gro\xDFmeister)!",
    "camp.playNext": "\u25B6 N\xC4CHSTE ETAPPE SPIELEN",
    "camp.arcAll": "ALLE (60)",
    "camp.arc1": "AKT 1: KANA (1\u20139)",
    "camp.arc2": "AKT 2: VOKABELN (10\u201319)",
    "camp.arc3": "AKT 3: KANJI N4 (20\u201329)",
    "camp.arc4": "AKT 4: GRAMMATIK N3\u2013N2 (30\u201338)",
    "camp.arc5": "AKT 5: MEISTER N1 (39\u201345)",
    "camp.arc6": "AKT 6: GROSSMEISTER (46\u201360)",
    "camp.summary": "GESCHAFFT: {clr} / {tot} ETAPPEN \u2022 NOCH {rem} ETAPPEN!",
    "camp.allCleared": "\u{1F451} ALLE 60 GESCHAFFT \u2014 LV.60 WIEDERHOLEN",
    "camp.nextBtn": "\u25B6 WEITER: ETAPPE {next} (NOCH {rem})",
    "battle.logTitle": "KAMPFPROTOKOLL \u6226\u95D8\u8A18\u9332",
    "battle.studyTitle": "LERNKARTE \u5B66\u7FD2\u30E1\u30E2",
    "battle.lastMission": "LETZTE MISSION",
    "battle.quickGuide": "W\xE4hle Angriff [1-4] oder Bewegung [Q/E/R]. Antworte schnell (<2.5s) f\xFCr Tempobonus &amp; lade KI auf 75+ f\xFCr Ultimate [4]!",
    "battle.parry": "\u{1F6E1}\uFE0F Schutz / Parieren",
    "battle.emote": "\u{1F91D} Partner-Hilfe",
    "battle.comboLabel": "QUIZ-KOMBO",
    "quiz.voice": "\u{1F50A} Vorlesen",
    "quiz.combo": "Kombo x{n}",
    "quiz.explainCorrect": "\u2705 Richtig!",
    "quiz.explainWrong": "\u274C Knapp daneben",
    "quiz.continue": "Kampf fortsetzen \u2192",
    "quiz.continueDojo": "Weiter \u2192",
    "quiz.shieldSaved": "\u{1F415} Shiba-Bot hat deinen 1. Fehler abgewehrt! (0 SCHADEN)",
    "vic.titleWin": "SIEG!",
    "vic.titleLose": "NIEDERLAGE",
    "vic.yonkomaTitle": "4-PANEL COMIC-ZUSAMMENFASSUNG (\u56DB\u30B3\u30DE YONKOMA) &amp; VOKABELN",
    "vic.rematch": "REVANCHE",
    "vic.nextLevel": "N\xC4CHSTE ETAPPE \u2192",
    "vic.chars": "CHARAKTERE",
    "vic.menu": "HAUPTMEN\xDC",
    "vic.acc": "GENAUIGKEIT",
    "vic.mockPass": "TEST BESTANDEN",
    "vic.mockScale": "250 SKALA",
    "vic.bestCombo": "BESTE KOMBO",
    "vic.correctCount": "RICHTIG",
    "vic.rank": "RANG",
    "vic.panel1": "01 AUFTAKT",
    "vic.panel2": "02 H\xD6HEPUNKT",
    "vic.panel3": "03 SCHL\xDCSSELWORT",
    "vic.panel4": "04 FINALE",
    "dojo.title": "TRAININGS-DOJO",
    "dojo.subtitle": "\u9053\u5834 \u2014 Lernkarten, Kakitori-Schreiben &amp; Radikale",
    "dojo.modeCard": "\u{1F0CF} Lernkarte",
    "dojo.modeKakitori": "\u{1F58C}\uFE0F Kakitori Schreiben",
    "dojo.modeRadical": "\u{1F9E9} Radikale Bauen",
    "dojo.flipHint": "KARTE ANKLICKEN F\xDCR BEDEUTUNG",
    "dojo.prev": "\u2190 ZUR\xDCCK",
    "dojo.voice": "\u{1F50A} STIMME",
    "dojo.next": "WEITER \u2192",
    "dojo.writeTitle": "\u{1F58C}\uFE0F Schreib\xFCbung",
    "dojo.clear": "L\xF6schen",
    "dojo.writeHint": "Entlang der Hilfslinien nachzeichnen",
    "dojo.mastery": "BEHERRSCHUNGSFORTSCHRITT",
    "dojo.weakQueue": "SCHWACHE ELEMENTE (SRS)",
    "dojo.practiceBtn": "\u26A1 \xDCBUNGSQUIZ STARTEN",
    "dojo.noWeak": "Noch keine schwachen Elemente! Starte unten ein Quiz.",
    "prog.title": "LERNFORTSCHRITT",
    "prog.subtitle": "\u9032\u6357\u3068\u7D71\u8A08",
    "prog.goshuin": "GOSHUIN STEMPELBUCH (\u5FA1\u6731\u5370\u5E33)",
    "prog.goshuinSub": "Japanische Siegelsammlung",
    "prog.achievements": "ERFOLGE",
    "prog.recent": "LETZTE K\xC4MPFE",
    "prog.srsTitle": "F\xC4LLIGE SRS-WIEDERHOLUNG (SM-2)",
    "prog.srsBtn": "\u26A1 Jetzt \xFCben",
    "prog.srsEmpty": "Derzeit sind keine SM-2-Karten f\xE4llig!",
    "prog.leaderboard": "SERVER-RANGLISTE (LEADERBOARD)",
    "prog.record": "KAMPF- &amp; QUIZ-STATISTIK",
    "prog.wins": "SIEGE",
    "prog.losses": "NIEDERLAGEN",
    "prog.acc": "QUIZ-GENAUIGKEIT",
    "set.title": "EINSTELLUNGEN",
    "set.subtitle": "\u8A2D\u5B9A",
    "set.audioSection": "AUDIO",
    "set.bgmToggle": "Hintergrundmusik (BGM)",
    "set.bgmVol": "BGM-Lautst\xE4rke",
    "set.sfxVol": "SFX-Lautst\xE4rke",
    "set.gameplaySection": "GAMEPLAY &amp; SPRACHE",
    "set.difficulty": "Schwierigkeit",
    "set.lang": "Oberfl\xE4chen- &amp; \xDCbersetzungssprache",
    "set.romaji": "Romaji-Hinweise anzeigen",
    "set.shake": "Bildschirmwackeln",
    "set.particles": "Partikeleffekte",
    "set.bloom": "Arena-Leuchteffekte",
    "set.profileSection": "SPIELERPROFIL &amp; BACKUP-SPEICHERUNG (PWA)",
    "set.profileName": "Profilname (Sync &amp; Rangliste)",
    "set.saveBtn": "Speichern",
    "set.backupLabel": "Fortschritts-Backup (.JSON)",
    "set.exportBtn": "\u2B07\uFE0F Exportieren",
    "set.importBtn": "\u2B06\uFE0F Importieren",
    "set.controlsSection": "TASTATURSTEUERUNG",
    "set.ctrl1": "Angriffsf\xE4higkeiten / Quizantwort",
    "set.ctrl2": "Bewegungsmissionen (Sprint / Ausweichen / Fokus)",
    "set.ctrl3": "Charakterraster navigieren",
    "set.ctrl4": "Zur\xFCck zum Hauptmen\xFC",
    "modal.resetTitle": "Gesamten Fortschritt zur\xFCcksetzen?",
    "modal.resetDesc": "Dadurch werden alle XP, R\xE4nge, Kampagnen-Sterne und Fehlerhinweise dauerhaft gel\xF6scht.",
    "modal.cancel": "Abbrechen",
    "modal.resetConfirm": "Ja, Jetzt L\xF6schen",
    "modal.finBadge": "\u{1F58C}\uFE0F FINISH! ABSCHLUSSSTRICH",
    "modal.finTitle": "Zeichne Kanji",
    "modal.finTitleEnd": "f\xFCr den Finalschlag!",
    "modal.finHint": "Mit Maus oder Finger nachfahren (0/100%)",
    "modal.finSkip": "Schnellausf\xFChrung \u25B6",
    "modal.quitTitle": "Spiel beenden?",
    "modal.quitDesc": "Dein Fortschritt wird automatisch gespeichert! Danke f\xFCrs Trainieren mit Schatetsu (\u304A\u75B2\u308C\u69D8\u3067\u3057\u305F!).",
    "modal.quitStay": "Bleiben",
    "modal.quitConfirm": "Beenden",
    "modal.zukanTitle": "\u{1F4D6} MECHA-ZUKAN (89 Chibi-Mecha Plamo-Katalog)",
    "modal.zukanSub": "Seriennummern, Mecha-Pers\xF6nlichkeiten &amp; Spezialtechniken",
    "modal.zukanSearch": "Suche Name / Element / Spezialit\xE4t...",
    "modal.close": "\u2715 Schlie\xDFen"
  };
  var TRANSLATIONS = {
    id: ID_DICT,
    en: EN_DICT,
    nl: NL_DICT,
    zh: ZH_DICT,
    de: DE_DICT
  };
  function t(lang, key, vars) {
    const safe = normalizeLanguage(lang);
    let out = TRANSLATIONS[safe][key] ?? TRANSLATIONS.id[key] ?? key;
    if (vars) {
      for (const [k, v] of Object.entries(vars)) {
        out = out.replace(new RegExp(`\\{${k}\\}`, "g"), String(v));
      }
    }
    return out;
  }
  function applyDomTranslations(lang) {
    const safe = normalizeLanguage(lang);
    document.documentElement.lang = safe;
    document.title = t(safe, "doc.title");
    document.querySelectorAll("[data-i18n]").forEach((el) => {
      const key = el.dataset.i18n;
      if (!key) return;
      const translated = t(safe, key);
      if (el.dataset.i18nHtml === "true") {
        el.innerHTML = translated;
      } else {
        el.textContent = translated;
      }
    });
    document.querySelectorAll("[data-i18n-ph]").forEach((el) => {
      const key = el.dataset.i18nPh;
      if (key) el.placeholder = t(safe, key);
    });
  }
  function pickMeaning(lang, idMeaning, enMeaning) {
    const safe = normalizeLanguage(lang);
    if (safe === "id") return idMeaning || enMeaning;
    if (safe === "en") return enMeaning || idMeaning;
    return enMeaning && idMeaning && enMeaning.toLowerCase() !== idMeaning.toLowerCase() ? `${enMeaning} (${idMeaning})` : enMeaning || idMeaning;
  }

  // src/features.ts
  var SSW_SCENARIOS = [
    {
      id: "konbini",
      title: "Kasir Konbini (Tokutei Ginou Ritel)",
      titleJp: "\u30B3\u30F3\u30D3\u30CB\u63A5\u5BA2",
      badge: "\u{1F6D2} KONBINI",
      setting: "Toko serba ada Tokyo \u2022 Pelanggan membawa bento & minuman",
      steps: [
        {
          speaker: "B",
          speakerName: "Pelanggan (\u304A\u5BA2\u3055\u307E)",
          jp: "\u3059\u307F\u307E\u305B\u3093\u3001\u3053\u306E\u304A\u5F01\u5F53\u3092\u6E29\u3081\u3066\u3082\u3089\u3048\u307E\u3059\u304B\uFF1F",
          romaji: "Sumimasen, kono obentou o atatamete moraemasu ka?",
          id: "Permisi, bisakah bento ini dihangatkan?",
          options: [
            {
              label: "Sopan Standar (Keigo Kasir)",
              jp: "\u306F\u3044\u3001\u304B\u3057\u3053\u307E\u308A\u307E\u3057\u305F\u3002\u5C11\u3005\u304A\u5F85\u3061\u304F\u3060\u3055\u3044\u307E\u305B\u3002",
              romaji: "Hai, kashikomarimashita. Shoushou omachi kudasaimase.",
              keigoDelta: 15,
              feedback: "Sangat sopan! \u304B\u3057\u3053\u307E\u308A\u307E\u3057\u305F (Baik, mengerti) adalah keigo standar ritel Jepang.",
              replySpeakerB: { jp: "\u3042\u308A\u304C\u3068\u3046\u3054\u3056\u3044\u307E\u3059\u3002\u304A\u9858\u3044\u3057\u307E\u3059\u3002", romaji: "Arigatou gozaimasu. Onegaishimasu.", id: "Terima kasih, tolong ya." }
            },
            {
              label: "Netral Sopan",
              jp: "\u306F\u3044\u3001\u5206\u304B\u308A\u307E\u3057\u305F\u3002\u3061\u3087\u3063\u3068\u5F85\u3063\u3066\u304F\u3060\u3055\u3044\u3002",
              romaji: "Hai, wakarimashita. Chotto matte kudasai.",
              keigoDelta: 5,
              feedback: "Cukup sopan, tapi di konbini sebaiknya ganti \u300C\u3061\u3087\u3063\u3068\u5F85\u3063\u3066\u300D menjadi \u300C\u5C11\u3005\u304A\u5F85\u3061\u304F\u3060\u3055\u3044\u300D.",
              replySpeakerB: { jp: "\u3042\u3001\u306F\u3044\u3002", romaji: "A, hai.", id: "Oh, iya." }
            },
            {
              label: "Terlalu Kasual",
              jp: "\u3044\u3044\u3088\u3001\u3061\u3087\u3063\u3068\u5F85\u3063\u3066\u306D\uFF01",
              romaji: "Ii yo, chotto matte ne!",
              keigoDelta: -20,
              feedback: "Hati-hati! Ungkapan kasual \u300C\u3044\u3044\u3088 / \u5F85\u3063\u3066\u306D\u300D hanya untuk teman, bukan pelanggan.",
              replySpeakerB: { jp: "\u3048\u3063\u2026\u306F\u3044\u3002", romaji: "E... hai.", id: "Eh... baiklah." }
            }
          ]
        },
        {
          speaker: "B",
          speakerName: "Pelanggan (\u304A\u5BA2\u3055\u307E)",
          jp: "\u3042\u3068\u3001\u30EC\u30B8\u888B\u306F\u4E00\u679A\u304A\u9858\u3044\u3057\u307E\u3059\u3002",
          romaji: "Ato, rejibukuro wa ichimai onegaishimasu.",
          id: "Lalu, saya minta satu kantong plastik.",
          options: [
            {
              label: "Keigo Konfirmasi",
              jp: "\u304B\u3057\u3053\u307E\u308A\u307E\u3057\u305F\u3002\u30EC\u30B8\u888B\u4E00\u679A\u3067\u3059\u306D\u3002\u304A\u7BB8\u306F\u304A\u4ED8\u3051\u3057\u307E\u3059\u304B\uFF1F",
              romaji: "Kashikomarimashita. Rejibukuro ichimai desu ne. Ohashi wa otsuke shimasu ka?",
              keigoDelta: 15,
              feedback: "Luar biasa! Mengonfirmasi ulang jumlah kantong + menanyakan sumpit (\u304A\u7BB8) adalah SOP emas SSW.",
              replySpeakerB: { jp: "\u306F\u3044\u3001\u4E00\u81B3\u304A\u9858\u3044\u3057\u307E\u3059\u3002\u52A9\u304B\u308A\u307E\u3059\uFF01", romaji: "Hai, ichizen onegaishimasu. Tasukarimasu!", id: "Ya, satu pasang ya. Sangat membantu!" }
            },
            {
              label: "Singkat Sopan",
              jp: "\u306F\u3044\u3001\u3069\u3046\u305E\u30025\u5186\u306B\u306A\u308A\u307E\u3059\u3002",
              romaji: "Hai, douzo. Go-en ni narimasu.",
              keigoDelta: 5,
              feedback: "Sudah baik, tapi lebih mantap jika menanyakan apakah perlu sumpit (\u304A\u7BB8).",
              replySpeakerB: { jp: "\u3069\u3046\u3082\u3002", romaji: "Doumo.", id: "Terima kasih." }
            },
            {
              label: "Kasual",
              jp: "\u306F\u3044\u3001\u888B\u306D\u3002\u306F\u3044\u3069\u3046\u305E\u3002",
              romaji: "Hai, fukuro ne. Hai douzo.",
              keigoDelta: -18,
              feedback: "Akhiran \u300C\u301C\u306D\u300D terdengar terlalu akrab kepada tamu di kasir.",
              replySpeakerB: { jp: "\u3046\u30FC\u3093\u3001\u3069\u3046\u3082\u3002", romaji: "Uun, doumo.", id: "Hmm, makasih." }
            }
          ]
        },
        {
          speaker: "A",
          speakerName: "Atasan Shift (\u5E97\u9577)",
          jp: "\u304A\u75B2\u308C\u69D8\uFF01\u30EC\u30B8\u7DE0\u3081\u3092\u7D42\u308F\u3063\u305F\u3089\u3001\u54C1\u51FA\u3057\u3092\u624B\u4F1D\u3063\u3066\u304F\u308C\u308B\uFF1F",
          romaji: "Otsukaresama! Reji-jime o owattara, shinadashi o tetsudatte kureru?",
          id: "Kerja bagus! Setelah tutup kasir selesai, bisa bantu isi stok rak?",
          options: [
            {
              label: "Keigo Kerja Tim",
              jp: "\u306F\u3044\u3001\u627F\u77E5\u3044\u305F\u3057\u307E\u3057\u305F\uFF01\u3059\u3050\u306B\u53D6\u308A\u639B\u304B\u308A\u307E\u3059\u3002",
              romaji: "Hai, shouchi itashimashita! Sugu ni torikakarimasu.",
              keigoDelta: 15,
              feedback: "Tepat sekali! \u300C\u627F\u77E5\u3044\u305F\u3057\u307E\u3057\u305F\u300D adalah bentuk sopan terbaik saat merespons instruksi atasan.",
              replySpeakerB: { jp: "\u983C\u3082\u3057\u3044\u306D\uFF01\u3088\u308D\u3057\u304F\u304A\u9858\u3044\u3057\u307E\u3059\u3002", romaji: "Tanomoshii ne! Yoroshiku onegaishimasu.", id: "Bisa diandalkan! Mohon bantuannya." }
            },
            {
              label: "Sopan Sederhana",
              jp: "\u306F\u3044\u3001\u5206\u304B\u308A\u307E\u3057\u305F\u3002\u3042\u3068\u3067\u3084\u308A\u307E\u3059\u3002",
              romaji: "Hai, wakarimashita. Ato de yarimasu.",
              keigoDelta: 5,
              feedback: "Cukup baik, meski \u300C\u627F\u77E5\u3057\u307E\u3057\u305F\u300D lebih profesional di tempat kerja Jepang.",
              replySpeakerB: { jp: "\u3046\u3093\u3001\u3088\u308D\u3057\u304F\u3002", romaji: "Un, yoroshiku.", id: "Ya, tolong ya." }
            },
            {
              label: "Kurang Tepat",
              jp: "\u4E86\u89E3\uFF01\u3061\u3087\u3063\u3068\u4F11\u3093\u3067\u304B\u3089\u3067\u3082\u3044\u3044\uFF1F",
              romaji: "Ryoukai! Chotto yasunde kara demo ii?",
              keigoDelta: -15,
              feedback: "\u300C\u4E86\u89E3 (Ryoukai)\u300D terlalu kasual untuk atasan; gunakan \u300C\u627F\u77E5\u3057\u307E\u3057\u305F\u300D.",
              replySpeakerB: { jp: "\u5148\u306B\u7D42\u308F\u3089\u305B\u3088\u3046\u304B\u3002", romaji: "Saki ni owaraseyou ka.", id: "Selesaikan dulu ya." }
            }
          ]
        }
      ]
    },
    {
      id: "eki",
      title: "Stasiun Kereta (Bertanya Arah)",
      titleJp: "\u99C5\u3067\u306E\u4F1A\u8A71",
      badge: "\u{1F686} STASIUN",
      setting: "Stasiun Shinjuku \u2022 Mencari peron kereta cepat menuju tempat magang",
      steps: [
        {
          speaker: "A",
          speakerName: "Petugas Stasiun (\u99C5\u54E1)",
          jp: "\u3044\u3089\u3063\u3057\u3083\u3044\u307E\u305B\u3002\u3069\u3061\u3089\u3078\u884C\u304B\u308C\u307E\u3059\u304B\uFF1F",
          romaji: "Irasshaimase. Dochira e ikaremasu ka?",
          id: "Selamat datang. Anda hendak pergi ke mana?",
          options: [
            {
              label: "Sopan & Jelas (\u301C\u305F\u3044\u306E\u3067\u3059\u304C)",
              jp: "\u3059\u307F\u307E\u305B\u3093\u3001\u6A2A\u6D5C\u99C5\u3078\u884C\u304D\u305F\u3044\u306E\u3067\u3059\u304C\u3001\u4F55\u756A\u7DDA\u3067\u3059\u304B\uFF1F",
              romaji: "Sumimasen, Yokohama-eki e ikitai no desu ga, nanbansen desu ka?",
              keigoDelta: 15,
              feedback: "Natural & sopan! Akhiran \u300C\u301C\u306E\u3067\u3059\u304C\u300D adalah kunci bertanya dengan halus di Jepang.",
              replySpeakerB: { jp: "\u6A2A\u6D5C\u3067\u3059\u306D\u30023\u756A\u7DDA\u30DB\u30FC\u30E0\u304B\u30895\u5206\u5F8C\u306B\u51FA\u767A\u3057\u307E\u3059\u3088\u3002", romaji: "Yokohama desu ne. Sanbansen hoomu kara gofun-go ni shuppatsu shimasu yo.", id: "Yokohama ya. Berangkat dari peron 3 dalam 5 menit." }
            },
            {
              label: "Standar",
              jp: "\u6A2A\u6D5C\u99C5\u306F\u4F55\u756A\u7DDA\u3067\u3059\u304B\uFF1F",
              romaji: "Yokohama-eki wa nanbansen desu ka?",
              keigoDelta: 6,
              feedback: "Jelas dan dapat dimengerti, tambah \u300C\u3059\u307F\u307E\u305B\u3093\u3001\u301C\u306E\u3067\u3059\u304C\u300D agar lebih halus.",
              replySpeakerB: { jp: "3\u756A\u7DDA\u3067\u3059\u3088\u3002", romaji: "Sanbansen desu yo.", id: "Peron nomor 3 ya." }
            },
            {
              label: "Terlalu Singkat",
              jp: "\u6A2A\u6D5C\u3001\u3069\u3053\uFF1F",
              romaji: "Yokohama, doko?",
              keigoDelta: -18,
              feedback: "Terlalu kasar terhadap petugas stasiun.",
              replySpeakerB: { jp: "\u3042\u3061\u3089\u306E3\u756A\u7DDA\u3067\u3059\u3002", romaji: "Achira no sanbansen desu.", id: "Di peron 3 sebelah sana." }
            }
          ]
        },
        {
          speaker: "B",
          speakerName: "Petugas Stasiun (\u99C5\u54E1)",
          jp: "IC\u30AB\u30FC\u30C9\u306F\u304A\u6301\u3061\u3067\u3059\u304B\uFF1F\u6B8B\u9AD8\u304C\u8DB3\u308A\u306A\u3044\u3068\u6539\u672D\u3092\u901A\u308C\u307E\u305B\u3093\u3088\u3002",
          romaji: "IC kaado wa omochi desu ka? Zandaka ga tarinai to kaisatsu o tooremasen yo.",
          id: "Apakah membawa kartu IC? Jika saldonya kurang tidak bisa lewat gerbang tiket.",
          options: [
            {
              label: "Sopan & Teliti",
              jp: "\u306F\u3044\u3001\u6301\u3063\u3066\u3044\u307E\u3059\u3002\u5FF5\u306E\u305F\u3081\u3053\u3053\u3067\u30C1\u30E3\u30FC\u30B8\u3057\u3066\u3082\u3044\u3044\u3067\u3059\u304B\uFF1F",
              romaji: "Hai, motte imasu. Nen no tame koko de chaaji shitemo ii desu ka?",
              keigoDelta: 15,
              feedback: "Mantap! \u300C\u5FF5\u306E\u305F\u3081\u300D (untuk berjaga-jaga) menunjukkan kesigapan budaya kerja Jepang.",
              replySpeakerB: { jp: "\u3082\u3061\u308D\u3093\u3067\u3059\u3002\u53F3\u5074\u306E\u5238\u58F2\u6A5F\u3092\u3054\u5229\u7528\u304F\u3060\u3055\u3044\u3002", romaji: "Mochiron desu. Migigawa no kenbaiki o goriyou kudasai.", id: "Tentu. Silakan gunakan mesin tiket di sebelah kanan." }
            },
            {
              label: "Biasa Saja",
              jp: "\u306F\u3044\u3001\u5927\u4E08\u592B\u3067\u3059\u3002",
              romaji: "Hai, daijoubu desu.",
              keigoDelta: 5,
              feedback: "Aman, namun mengucap terima kasih (\u3042\u308A\u304C\u3068\u3046\u3054\u3056\u3044\u307E\u3059) akan terasa lebih ramah.",
              replySpeakerB: { jp: "\u304A\u6C17\u3092\u3064\u3051\u3066\uFF01", romaji: "Oki o tsukete!", id: "Hati-hati di jalan!" }
            },
            {
              label: "Kasual",
              jp: "\u3042\u3001\u3042\u308B\u3088\u3002\u5927\u4E08\u592B\u3063\u3057\u3087\u3002",
              romaji: "A, aru yo. Daijoubu ssho.",
              keigoDelta: -15,
              feedback: "Hindari slang \u300C\u301C\u3063\u3057\u3087\u300D ketika berbicara dengan staf publik.",
              replySpeakerB: { jp: "\u306F\u3044\u3001\u304A\u6C17\u3092\u3064\u3051\u3066\u3002", romaji: "Hai, oki o tsukete.", id: "Ya, hati-hati." }
            }
          ]
        }
      ]
    },
    {
      id: "mensetsu",
      title: "Wawancara Kerja SSW (\u9762\u63A5)",
      titleJp: "\u7279\u5B9A\u6280\u80FD \u9762\u63A5",
      badge: "\u{1F4BC} WAWANCARA",
      setting: "Ruang Wawancara Perusahaan Manufaktur Tokyo",
      steps: [
        {
          speaker: "B",
          speakerName: "Pewawancara (\u9762\u63A5\u5B98)",
          jp: "\u672C\u65E5\u306F\u304A\u8D8A\u3057\u3044\u305F\u3060\u304D\u3042\u308A\u304C\u3068\u3046\u3054\u3056\u3044\u307E\u3059\u3002\u307E\u305A\u81EA\u5DF1\u7D39\u4ECB\u3092\u304A\u9858\u3044\u3057\u307E\u3059\u3002",
          romaji: "Honjitsu wa okoshi itadaki arigatou gozaimasu. Mazu jikoshoukai o onegaishimasu.",
          id: "Terima kasih sudah hadir hari ini. Pertama, silakan perkenalkan diri Anda.",
          options: [
            {
              label: "Keigo Profesional Lengkap",
              jp: "\u5931\u793C\u3044\u305F\u3057\u307E\u3059\u3002\u30A4\u30F3\u30C9\u30CD\u30B7\u30A2\u304B\u3089\u53C2\u308A\u307E\u3057\u305F\u3002\u65E5\u672C\u8A9E\u3068\u5B89\u5168\u4F5C\u696D\u3092\u4E00\u751F\u61F8\u547D\u9811\u5F35\u308A\u307E\u3059\uFF01",
              romaji: "Shitsurei itashimasu. Indoneshia kara mairimashita. Nihongo to anzen sagyou o isshoukenmei ganbarimasu!",
              keigoDelta: 18,
              feedback: "Sempurna! Memakai kata merendah \u300C\u53C2\u308A\u307E\u3057\u305F\u300D dan menekankan \u7B11\u9854\u30FB\u5B89\u5168\u4F5C\u696D disukai pewawancara SSW!",
              replySpeakerB: { jp: "\u7D20\u6674\u3089\u3057\u3044\u65E5\u672C\u8A9E\u3067\u3059\u306D\u3002\u305C\u3072\u4E00\u7DD2\u306B\u50CD\u304D\u305F\u3044\u3067\u3059\uFF01", romaji: "Subarashii nihongo desu ne. Zehi issho ni hatarakitai desu!", id: "Bahasa Jepang Anda bagus sekali. Kami ingin bekerja bersama Anda!" }
            },
            {
              label: "Masuk Akal (Desu/Masu)",
              jp: "\u306F\u3058\u3081\u307E\u3057\u3066\u3002\u30A4\u30F3\u30C9\u30CD\u30B7\u30A2\u304B\u3089\u6765\u307E\u3057\u305F\u3002\u3088\u308D\u3057\u304F\u304A\u9858\u3044\u3057\u307E\u3059\u3002",
              romaji: "Hajimemashite. Indoneshia kara kimashita. Yoroshiku onegaishimasu.",
              keigoDelta: 6,
              feedback: "Sudah baik dan sopan. Untuk wawancara resmi, \u300C\u53C2\u308A\u307E\u3057\u305F\u300D menambah nilai poin.",
              replySpeakerB: { jp: "\u306F\u3044\u3001\u3088\u308D\u3057\u304F\u304A\u9858\u3044\u3057\u307E\u3059\u3002", romaji: "Hai, yoroshiku onegaishimasu.", id: "Baik, senang bekerja sama." }
            },
            {
              label: "Terlalu Santai",
              jp: "\u3053\u3093\u306B\u3061\u306F\uFF01\u307C\u304F\u306F\u30A4\u30F3\u30C9\u30CD\u30B7\u30A2\u4EBA\u3060\u3088\uFF01",
              romaji: "Konnichiwa! Boku wa Indoneshia-jin da yo!",
              keigoDelta: -22,
              feedback: "Wawancara kerja wajib memakai bentuk sopan (Desu/Masu atau Keigo), bukan \u300C\u307C\u304F / \u3060\u3088\u300D!",
              replySpeakerB: { jp: "\u306A\u308B\u307B\u3069\u2026\u656C\u8A9E\u3092\u3082\u3046\u5C11\u3057\u7DF4\u7FD2\u3057\u307E\u3057\u3087\u3046\u3002", romaji: "Naruhodo... keigo o mou sukoshi renshuu shimashou.", id: "Begitu ya... mari berlatih keigo lagi." }
            }
          ]
        },
        {
          speaker: "B",
          speakerName: "Pewawancara (\u9762\u63A5\u5B98)",
          jp: "\u3082\u3057\u5DE5\u5834\u3067\u5206\u304B\u3089\u306A\u3044\u3053\u3068\u304C\u3042\u3063\u305F\u3089\u3001\u3069\u3046\u3057\u307E\u3059\u304B\uFF1F",
          romaji: "Moshi koujou de wakaranai koto ga attara, dou shimasu ka?",
          id: "Jika ada hal yang tidak dimengerti di pabrik, apa yang akan Anda lakukan?",
          options: [
            {
              label: "Prinsip Hou-Ren-Sou (\u5831\u9023\u76F8)",
              jp: "\u52DD\u624B\u306B\u884C\u52D5\u305B\u305A\u3001\u3059\u3050\u306B\u5148\u8F29\u3084\u8CAC\u4EFB\u8005\u306B\u78BA\u8A8D\u3057\u3066\u30E1\u30E2\u3092\u53D6\u308A\u307E\u3059\u3002",
              romaji: "Katte ni koudou sezu, sugu ni senpai ya sekininsha ni kakunin shite memo o torimasu.",
              keigoDelta: 18,
              feedback: "Nilai A+! Konsep melapor & bertanya sebelum bertindak adalah kunci keselamatan kerja pabrik Jepang.",
              replySpeakerB: { jp: "\u5B8C\u74A7\u306A\u56DE\u7B54\u3067\u3059\uFF01\u5408\u683C\u306E\u4E88\u611F\u304C\u3057\u307E\u3059\u3088\uFF01", romaji: "Kanpeki na kaitou desu! Goukaku no yokan ga shimasu yo!", id: "Jawaban sempurna! Sepertinya Anda akan lulus!" }
            },
            {
              label: "Cukup Baik",
              jp: "\u5148\u8F29\u306B\u805E\u3044\u3066\u307F\u307E\u3059\u3002",
              romaji: "Senpai ni kiite mimasu.",
              keigoDelta: 7,
              feedback: "Betul bertanya ke senior, tambah detail mencatat memo (\u30E1\u30E2\u3092\u53D6\u308B) agar makin meyakinkan.",
              replySpeakerB: { jp: "\u305D\u3046\u3067\u3059\u306D\u3001\u305D\u308C\u304C\u5927\u5207\u3067\u3059\u3002", romaji: "Sou desu ne, sore ga taisetsu desu.", id: "Benar, itu penting." }
            },
            {
              label: "Berbahaya di Tempat Kerja",
              jp: "\u81EA\u5206\u3067\u9069\u5F53\u306B\u3084\u3063\u3066\u307F\u307E\u3059\uFF01",
              romaji: "Jibun de tekitou ni yatte mimasu!",
              keigoDelta: -20,
              feedback: "Jangan mengira-ngira (\u9069\u5F53) saat mengoperasikan mesin! Selalu konfirmasi (\u78BA\u8A8D).",
              replySpeakerB: { jp: "\u5B89\u5168\u306E\u305F\u3081\u306B\u5FC5\u305A\u78BA\u8A8D\u3057\u3066\u304F\u3060\u3055\u3044\u306D\u3002", romaji: "Anzen no tame ni kanarazu kakunin shite kudasai ne.", id: "Demi keselamatan, wajib konfirmasi ya." }
            }
          ]
        }
      ]
    }
  ];
  function makeMultiStepRoleplay(id, title, badge, setting, steps) {
    return {
      id,
      title,
      titleJp: badge,
      badge,
      setting,
      steps: steps.map((st) => ({
        speaker: "B",
        speakerName: st.speakerName,
        jp: st.jp,
        romaji: st.romaji,
        id: st.id,
        options: st.opts.map((o) => ({
          label: o[0],
          jp: o[1],
          romaji: o[2],
          keigoDelta: o[3],
          feedback: o[4],
          replySpeakerB: { jp: o[5], romaji: "", id: o[6] }
        }))
      }))
    };
  }
  var NON_JA_ROLEPLAY = {
    ko: [
      makeMultiStepRoleplay(
        "ko_office",
        "Kantor & Rapat Seoul (TOPIK)",
        "\u{1F4AC} SEOUL OFFICE",
        "Kantor Teknologi di Gangnam, Seoul",
        [
          {
            speakerName: "Rekan / Manajer Korea",
            jp: "\uC548\uB155\uD558\uC138\uC694! \uC624\uB298 \uD68C\uC758 \uC790\uB8CC\uB294 \uB2E4 \uC900\uBE44\uB418\uC168\uB098\uC694?",
            romaji: "Annyeonghaseyo! Oneul hoeui jaryoneun da junbidoesyeotnayo?",
            id: "Halo! Apakah materi rapat hari ini sudah siap semua?",
            opts: [
              ["Sopan Formal (-\u3142\uB2C8\uB2E4)", "\uB124, \uBAA8\uB450 \uC900\uBE44\uB418\uC5C8\uC2B5\uB2C8\uB2E4. \uBC14\uB85C \uD655\uC778\uD574 \uB4DC\uB9AC\uACA0\uC2B5\uB2C8\uB2E4!", "Ne, modu junbidoeeotseumnida.", 15, "Tepat! Akhiran -\u3142\uB2C8\uB2E4/-\uC2B5\uB2C8\uB2E4 sangat profesional untuk rapat resmi Korea.", "\uAC10\uC0AC\uD569\uB2C8\uB2E4! \uC815\uB9D0 \uAF3C\uAF3C\uD558\uC2DC\uB124\uC694.", "Terima kasih! Anda teliti sekali."],
              ["Sopan Halus (-\uC544/\uC5B4\uC694)", "\uB124, \uC900\uBE44\uD588\uC5B4\uC694. \uC7A0\uAE50\uB9CC\uC694.", "Ne, junbihaesseoyo.", 5, "Cukup sopan, tambahkan -\uACA0\uC2B5\uB2C8\uB2E4 agar terdengar lebih proaktif.", "\uB124, \uC54C\uACA0\uC2B5\uB2C8\uB2E4.", "Baik, dimengerti."],
              ["Terlalu Kasual (Banmal)", "\uC751, \uB2E4 \uD588\uC5B4. \uC5EC\uAE30 \uBD10!", "Eung, da haesseo.", -20, "Jangan memakai Banmal (\uBC18\uB9D0) kepada atasan atau di rapat resmi!", "\uC5B4\u2026 \uC870\uAE08 \uB354 \uACF5\uC190\uD558\uAC8C \uB9D0\uD574 \uC8FC\uC138\uC694.", "Eh... tolong bicara lebih sopan ya."]
            ]
          },
          {
            speakerName: "Rekan / Manajer Korea",
            jp: "\uD639\uC2DC \uC77C\uC815\uC774 \uC870\uAE08 \uCD09\uBC15\uD558\uBA74 \uC5B4\uB5BB\uAC8C \uC870\uC815\uD560\uAE4C\uC694?",
            romaji: "Hoksi iljeongi jogeum chokbakhamyeon eotteoke jojeonghalkkayo?",
            id: "Kalau jadwalnya agak mepet, bagaimana sebaiknya kita sesuaikan?",
            opts: [
              ["Solutif & Sopan", "\uC6B0\uC120 \uD575\uC2EC \uAE30\uB2A5\uBD80\uD130 \uBA3C\uC800 \uC644\uB8CC\uD55C \uB4A4\uC5D0 \uC138\uBD80 \uD14C\uC2A4\uD2B8\uB97C \uC9C4\uD589\uD558\uBA74 \uC88B\uACA0\uC2B5\uB2C8\uB2E4.", "Useon haeksim gineungbuteo meonjeo wallyohandwie...", 15, 'Sangat baik! Struktur "\uC6B0\uC120... \uD55C \uB4A4\uC5D0... \uD558\uBA74 \uC88B\uACA0\uC2B5\uB2C8\uB2E4" rapi dan konstruktif.', "\uC88B\uC740 \uC0DD\uAC01\uC785\uB2C8\uB2E4. \uADF8 \uC77C\uC815\uC73C\uB85C \uD569\uC2DC\uB2E4.", "Ide bagus. Mari ikuti jadwal itu."],
              ["Netral Singkat", "\uADF8\uB0E5 \uB0B4\uC77C\uAE4C\uC9C0 \uB2E4 \uD560\uAC8C\uC694.", "Geunyang naeilkkaji da halgeyo.", 5, 'Hindari kata "\uADF8\uB0E5" (asal/begitu saja) saat membahas solusi jadwal.', "\uBB34\uB9AC\uD558\uC9C0 \uB9C8\uC2DC\uACE0 \uACF5\uC720\uD574 \uC8FC\uC138\uC694.", "Jangan memaksakan diri dan beri kabar ya."],
              ["Menghindar", "\uBAB0\uB77C\uC694, \uC2DC\uAC04\uC774 \uC5C6\uC73C\uBA74 \uBABB \uD574\uC694.", "Mollayo, sigani eopseumyeon mot haeyo.", -20, 'Terlalu defensif dan memakai "\uBAB0\uB77C\uC694" kurang profesional.', "\uD574\uACB0 \uBC29\uBC95\uC744 \uD568\uAED8 \uCC3E\uC544\uBD05\uC2DC\uB2E4.", "Mari cari jalan keluarnya bersama."]
            ]
          },
          {
            speakerName: "Rekan / Manajer Korea",
            jp: "\uC88B\uC544\uC694! \uADF8\uB7FC \uD68C\uC758 \uD6C4\uC5D0 \uC218\uC815\uBCF8 \uACF5\uC720 \uBD80\uD0C1\uB4DC\uB9BD\uB2C8\uB2E4.",
            romaji: "Joayo! Geureom hoeui hue sujeongbon gongyu butakdeurimnida.",
            id: "Baik! Kalau begitu mohon bagikan versi revisinya setelah rapat.",
            opts: [
              ["Komitmen Profesional", "\uB124, \uC54C\uACA0\uC2B5\uB2C8\uB2E4. \uC624\uD6C4 \uC138 \uC2DC \uC804\uAE4C\uC9C0 \uBA54\uC77C\uB85C \uBCF4\uB0B4 \uB4DC\uB9AC\uACA0\uC2B5\uB2C8\uB2E4!", "Ne, algesseumnida. Ohu se si jeonkkaji...", 15, 'Luar biasa! Menyebutkan tenggat waktu spesifik ("\uC624\uD6C4 \uC138 \uC2DC \uC804\uAE4C\uC9C0") sangat dihargai.', "\uC218\uACE0\uD558\uC168\uC2B5\uB2C8\uB2E4! \uC774\uB530 \uBD05\uC2DC\uB2E4.", "Terima kasih atas kerja kerasnya! Sampai nanti."],
              ["Sopan Standar", "\uB124, \uC774\uB530\uAC00 \uBCF4\uB0BC\uAC8C\uC694.", "Ne, ittaga bonaelgeyo.", 5, "Sopan, lebih bagus sebutkan jam & media pengirimannya.", "\uB124, \uAE30\uB2E4\uB9B4\uAC8C\uC694.", "Baik, saya tunggu."],
              ["Kasual", "\uC5B4, \uC0DD\uAC01\uB098\uBA74 \uC904\uAC8C.", "Eo, saenggangnamyeon julge.", -20, "Tidak profesional dan menunjukkan kurangnya tanggung jawab.", "\uC5C5\uBB34 \uC57D\uC18D\uC740 \uAF2D \uC9C0\uCF1C \uC8FC\uC138\uC694.", "Mohon tepati janji pekerjaan ya."]
            ]
          }
        ]
      ),
      makeMultiStepRoleplay(
        "ko_clinic",
        "Pelayanan Restoran & Tamu (TOPIK II)",
        "\u{1F37D}\uFE0F HONGDAE",
        "Restoran Populer di Hongdae, Seoul",
        [
          {
            speakerName: "Pelanggan",
            jp: "\uC800\uAE30\uC694, \uC608\uC57D \uC5C6\uC774 \uC654\uB294\uB370 \uB450 \uBA85 \uC790\uB9AC \uC788\uB098\uC694?",
            romaji: "Jeogiyo, yeyak eopsi watneunde du myeong jari innayo?",
            id: "Permisi, kami datang tanpa reservasi, apakah ada meja untuk berdua?",
            opts: [
              ["Ramah Honorifik (-\uC2DC-)", "\uC5B4\uC11C \uC624\uC138\uC694! \uCC3D\uAC00 \uCABD \uC790\uB9AC\uAC00 \uD558\uB098 \uB0A8\uC544 \uC788\uB294\uB370 \uC548\uB0B4\uD574 \uB4DC\uB9B4\uAE4C\uC694?", "Eoseo oseyo! Changga jjok jariga...", 15, 'Sempurna! "\uC5B4\uC11C \uC624\uC138\uC694" dan "\uC548\uB0B4\uD574 \uB4DC\uB9B4\uAE4C\uC694?" memakai bentuk hormat pelanggan.', "\uB124, \uAC70\uAE30\uB85C \uC8FC\uC138\uC694. \uAC10\uC0AC\uD569\uB2C8\uB2E4!", "Ya, boleh di sana. Terima kasih!"],
              ["Singkat Sopan", "\uB124, \uC800\uCABD \uC790\uB9AC\uC5D0 \uC549\uC73C\uC138\uC694.", "Ne, jeojjok jarie anjeuseyo.", 6, "Benar, tambah sapaan selamat datang agar lebih hangat.", "\uB124, \uC54C\uACA0\uC5B4\uC694.", "Baik, terima kasih."],
              ["Ketus", "\uC790\uB9AC \uC5C6\uC5B4\uC694. \uADF8\uB0E5 \uAC00\uC138\uC694.", "Jari eopseoyo. Geunyang gaseyo.", -20, "Kalimat penolakan terlalu kasar untuk standar layanan Korea.", "\uC815\uB9D0 \uBD88\uCE5C\uC808\uD558\uC2DC\uB124\uC694.", "Pelayanannya tidak ramah sekali."]
            ]
          },
          {
            speakerName: "Pelanggan",
            jp: "\uD639\uC2DC \uC774 \uBA54\uB274\uB294 \uB9CE\uC774 \uB9E4\uC6B4 \uD3B8\uC778\uAC00\uC694?",
            romaji: "Hoksi i menyuneun mani maeun pyeoningayo?",
            id: "Apakah menu ini termasuk sangat pedas?",
            opts: [
              ["Penjelasan Detail", "\uC870\uAE08 \uB9E4\uC6B4 \uD3B8\uC774\uC9C0\uB9CC \uC6D0\uD558\uC2DC\uBA74 \uB35C \uB9F5\uAC8C \uC870\uC808\uD574 \uB4DC\uB9B4 \uC218 \uC788\uC2B5\uB2C8\uB2E4.", "Jogeum maeun pyeonijiman...", 15, 'Hebat! Memberikan opsi penyesuaian ("\uB35C \uB9F5\uAC8C \uC870\uC808\uD574 \uB4DC\uB9B4 \uC218 \uC788\uC2B5\uB2C8\uB2E4") sangat membantu.', "\uC640, \uADF8\uB7FC \uB35C \uB9F5\uAC8C \uD574 \uC8FC\uC138\uC694!", "Wah, kalau begitu tolong buat tidak terlalu pedas!"],
              ["Singkat", "\uB124, \uB9E4\uC6CC\uC694.", "Ne, maewoyo.", 5, "Akurat tetapi kurang memberi alternatif bagi pelanggan.", "\uC74C, \uB2E4\uB978 \uAC78 \uACE0\uB97C\uAC8C\uC694.", "Hmm, saya pilih menu lain saja."],
              ["Acuh", "\uC548 \uBA39\uC5B4 \uBD10\uC11C \uBAA8\uB974\uACA0\uB294\uB370\uC694.", "An meogeo bwaseo moreugetneundeyo.", -20, "Staf restoran harus memahami tingkat kepedasan menu yang disajikan.", "\uB2E4\uB978 \uC9C1\uC6D0\uBD84 \uACC4\uC2E0\uAC00\uC694?", "Apakah ada staf lain?"]
            ]
          },
          {
            speakerName: "Pelanggan",
            jp: "\uB9DB\uC788\uAC8C \uC798 \uBA39\uC5C8\uC2B5\uB2C8\uB2E4! \uACC4\uC0B0 \uBD80\uD0C1\uB4DC\uB824\uC694.",
            romaji: "Masitge jal meogeotseumnida! Gyesan butakdeuryeoyo.",
            id: "Makanannya enak sekali! Tolong hitung pembayarannya.",
            opts: [
              ["Penutup Santun", "\uAC10\uC0AC\uD569\uB2C8\uB2E4! \uCE74\uB4DC\uB098 \uD604\uAE08 \uC911 \uD3B8\uD558\uC2E0 \uCABD\uC73C\uB85C \uACB0\uC81C \uB3C4\uC640\uB4DC\uB9AC\uACA0\uC2B5\uB2C8\uB2E4.", "Gamsahamnida! Kadeuna hyeongeum...", 15, 'Sangat profesional! "\uD3B8\uD558\uC2E0 \uCABD\uC73C\uB85C" dan "\uB3C4\uC640\uB4DC\uB9AC\uACA0\uC2B5\uB2C8\uB2E4" sangat sopan.', "\uCE74\uB4DC\uB85C \uD560\uAC8C\uC694. \uB610 \uC62C\uAC8C\uC694!", "Pakai kartu ya. Saya akan datang lagi!"],
              ["Cukup Baik", "\uB124, \uC5EC\uAE30 \uC601\uC218\uC99D \uC788\uC5B4\uC694.", "Ne, yeogi yeongsujeung isseoyo.", 6, "Tambahkan ucapan terima kasih dan penutup ramah.", "\uACE0\uB9C8\uC6CC\uC694.", "Terima kasih."],
              ["Kasar", "\uCE74\uB4DC \uBE68\uB9AC \uC8FC\uC138\uC694.", "Kadeu ppalli juseyo.", -20, 'Menyuruh pelanggan "cepat berikan kartu" sangat tidak sopan.', "\uAE30\uBD84\uC774 \uC880 \uC0C1\uD558\uB124\uC694.", "Jadi kurang nyaman rasanya."]
            ]
          }
        ]
      )
    ],
    zh: [
      makeMultiStepRoleplay(
        "zh_office",
        "Diskusi Proyek Shanghai (HSK)",
        "\u{1F4AC} SHANGHAI",
        "Kantor Teknologi di Shanghai",
        [
          {
            speakerName: "Manajer Proyek (\u7ECF\u7406)",
            jp: "\u4F60\u597D\uFF01\u8BF7\u95EE\u660E\u5929\u7684\u65B9\u6848\u6211\u4EEC\u53EF\u4EE5\u6309\u65F6\u5B8C\u6210\u5417\uFF1F",
            romaji: "N\u01D0 h\u01CEo! Q\u01D0ngw\xE8n m\xEDngti\u0101n de f\u0101ng\u2019\xE0n w\u01D2men k\u011By\u01D0 \xE0nsh\xED w\xE1nch\xE9ng ma?",
            id: "Halo! Apakah proposal besok bisa kita selesaikan tepat waktu?",
            opts: [
              ["Profesional & Meyakinkan", "\u6CA1\u95EE\u9898\uFF0C\u6211\u4EEC\u5DF2\u7ECF\u628A\u6838\u5FC3\u90E8\u5206\u51C6\u5907\u597D\u4E86\uFF0C\u4FDD\u8BC1\u51C6\u65F6\u4EA4\u4ED8\uFF01", "M\xE9i w\xE8nt\xED, w\u01D2men y\u01D0j\u012Bng b\u01CE h\xE9x\u012Bn b\xF9fen zh\u01D4nb\xE8i h\u01CEo le.", 15, "Mantap! Menggunakan konstruksi \u628A dan kosakata \u51C6\u65F6\u4EA4\u4ED8 (serah tepat waktu).", "\u592A\u597D\u4E86\uFF0C\u8F9B\u82E6\u4F60\u4EEC\u4E86\uFF01", "Bagus sekali, terima kasih atas kerja kerasnya!"],
              ["Standar Netral", "\u5E94\u8BE5\u53EF\u4EE5\u5427\uFF0C\u6211\u518D\u770B\u770B\u3002", "Y\u012Bngg\u0101i k\u011By\u01D0 ba.", 5, 'Terlalu ragu ("\u5E94\u8BE5"); beri kepastian progres lebih jelas.', "\u597D\u7684\uFF0C\u6709\u95EE\u9898\u53CA\u65F6\u544A\u8BC9\u6211\u3002", "Baik, kabari segera kalau ada kendala."],
              ["Menolak Kasar", "\u4E0D\u77E5\u9053\uFF0C\u4F60\u81EA\u5DF1\u505A\u5427\u3002", "B\xF9 zh\u012Bd\xE0o, n\u01D0 z\xECj\u01D0 zu\xF2 ba.", -20, "Tidak sopan di tim kerja Mandarin.", "\u8BF7\u6CE8\u610F\u56E2\u961F\u6C9F\u901A\u65B9\u5F0F\u3002", "Harap jaga etika komunikasi tim."]
            ]
          },
          {
            speakerName: "Manajer Proyek (\u7ECF\u7406)",
            jp: "\u5BA2\u6237\u521A\u624D\u63D0\u51FA\u8981\u52A0\u4E00\u4E2A\u65B0\u529F\u80FD\uFF0C\u4F60\u770B\u6765\u5F97\u53CA\u5417\uFF1F",
            romaji: "K\xE8h\xF9 g\u0101ngc\xE1i t\xEDch\u016B y\xE0o ji\u0101 y\u012Bg\xE8 x\u012Bn g\u014Dngn\xE9ng, n\u01D0 k\xE0n l\xE1idej\xED ma?",
            id: "Klien barusan minta tambah satu fitur baru, menurutmu sempat tidak?",
            opts: [
              ["Analisis Realistis", "\u6211\u4EEC\u53EF\u4EE5\u5148\u8BC4\u4F30\u5DE5\u4F5C\u91CF\uFF0C\u5982\u679C\u5F71\u54CD\u4E0D\u5927\uFF0C\u4ECA\u5929\u4E0B\u73ED\u524D\u7ED9\u60A8\u56DE\u590D\u3002", "W\u01D2men k\u011By\u01D0 xi\u0101n p\xEDngg\u016B g\u014Dngzu\xF2li\xE0ng...", 15, 'Tepat! "\u8BC4\u4F30\u5DE5\u4F5C\u91CF" (menilai beban kerja) dan janji waktu jelas sangat profesional.', "\u975E\u5E38\u4E13\u4E1A\uFF0C\u90A3\u5C31\u9EBB\u70E6\u4F60\u4E86\uFF01", "Sangat profesional, saya serahkan ke kamu ya!"],
              ["Langsung Iya Tanpa Cek", "\u884C\uFF0C\u6CA1\u5173\u7CFB\u3002", "X\xEDng, m\xE9i gu\u0101nxi.", 5, "Sebaiknya konfirmasi estimasi risiko sebelum langsung menyanggupi.", "\u90A3\u4F60\u6CE8\u610F\u65F6\u95F4\u3002", "Kalau begitu perhatikan waktunya ya."],
              ["Keluhan Kasar", "\u5BA2\u6237\u600E\u4E48\u8FD9\u4E48\u70E6\u554A\uFF01", "K\xE8h\xF9 z\u011Bnme zh\xE8me f\xE1n a!", -20, "Mengeluh secara emosional tentang klien merusak citra tim.", "\u6211\u4EEC\u4E0D\u80FD\u8FD9\u6837\u8BC4\u4EF7\u5BA2\u6237\u3002", "Kita tidak boleh bicara begitu soal klien."]
            ]
          },
          {
            speakerName: "Manajer Proyek (\u7ECF\u7406)",
            jp: "\u8F9B\u82E6\u4E86\uFF01\u660E\u65E9\u4E5D\u70B9\u4F1A\u8BAE\u5BA4\u89C1\uFF0C\u522B\u5FD8\u4E86\u5E26\u6D4B\u8BD5\u62A5\u544A\u3002",
            romaji: "X\u012Bnk\u01D4 le! M\xEDngz\u01CEo ji\u01D4 di\u01CEn hu\xECy\xECsh\xEC ji\xE0n, bi\xE9 w\xE0ng le d\xE0i c\xE8sh\xEC b\xE0og\xE0o.",
            id: "Terima kasih kerja kerasnya! Besok jam 9 di ruang rapat, jangan lupa bawa laporan tes.",
            opts: [
              ["Konfirmasi Lengkap", "\u597D\u7684\u7ECF\u7406\uFF0C\u6D4B\u8BD5\u62A5\u544A\u5DF2\u7ECF\u6574\u7406\u597D\u4E86\uFF0C\u660E\u65E9\u6211\u63D0\u524D\u5341\u5206\u949F\u5230\u3002", "H\u01CEo de j\u012Bngl\u01D0, c\xE8sh\xEC b\xE0og\xE0o y\u01D0j\u012Bng zh\u011Bngl\u01D0 h\u01CEo le.", 15, 'Hebat! Menunjukkan kesiapan dokumen dan kedisiplinan waktu ("\u63D0\u524D\u5341\u5206\u949F").', "\u592A\u68D2\u4E86\uFF0C\u660E\u5929\u89C1\uFF01", "Mantap, sampai jumpa besok!"],
              ["Singkat", "\u597D\u7684\uFF0C\u77E5\u9053\u4E86\u3002", "H\u01CEo de, zh\u012Bd\xE0o le.", 6, "Sopan, lebih baik konfirmasi ulang kesiapan laporannya.", "\u660E\u5929\u89C1\u3002", "Sampai besok."],
              ["Lupa / Asal", "\u5FD8\u5E26\u4E86\u518D\u8BF4\u5427\u3002", "W\xE0ng d\xE0i le z\xE0ishu\u014D ba.", -20, "Tidak bertanggung jawab menjelang rapat penting.", "\u8BF7\u52A1\u5FC5\u91CD\u89C6\u660E\u5929\u7684\u6C47\u62A5\u3002", "Harap anggap serius presentasi besok."]
            ]
          }
        ]
      ),
      makeMultiStepRoleplay(
        "zh_hotel",
        "Check-in Hotel & Wisata Beijing (HSK 4)",
        "\u{1F3EE} BEIJING",
        "Resepsionis Hotel Bintang 4 di Beijing",
        [
          {
            speakerName: "Resepsionis (\u524D\u53F0)",
            jp: "\u60A8\u597D\uFF0C\u6B22\u8FCE\u5149\u4E34\uFF01\u8BF7\u95EE\u60A8\u6709\u9884\u8BA2\u623F\u95F4\u5417\uFF1F",
            romaji: "N\xEDn h\u01CEo, hu\u0101ny\xEDng gu\u0101ngl\xEDn! Q\u01D0ngw\xE8n n\xEDn y\u01D2u y\xF9d\xECng f\xE1ngji\u0101n ma?",
            id: "Halo, selamat datang! Apakah Anda sudah memesan kamar?",
            opts: [
              ["Sopan & Jelas", "\u60A8\u597D\uFF01\u6211\u9884\u8BA2\u4E86\u4E00\u95F4\u53CC\u4EBA\u623F\uFF0C\u8FD9\u662F\u6211\u7684\u62A4\u7167\u548C\u8BA2\u5355\u53F7\u3002", "N\xEDn h\u01CEo! W\u01D2 y\xF9d\xECng le y\u012B ji\u0101n shu\u0101ngr\xE9nf\xE1ng.", 15, 'Bagus! Memakai satuan kata kamar "\u4E00\u95F4" dan sapaan hormat "\u60A8\u597D".', "\u597D\u7684\uFF0C\u9A6C\u4E0A\u4E3A\u60A8\u529E\u7406\u5165\u4F4F\u624B\u7EED\u3002", "Baik, segera saya proses check-in Anda."],
              ["Cukup Jelas", "\u6709\uFF0C\u6211\u8BA2\u4E86\u623F\u95F4\u3002", "Y\u01D2u, w\u01D2 d\xECng le f\xE1ngji\u0101n.", 5, "Benar, siapkan langsung nama atau nomor pesanan agar lebih cepat.", "\u8BF7\u51FA\u793A\u60A8\u7684\u8BC1\u4EF6\u3002", "Mohon tunjukkan identitas Anda."],
              ["Tidak Sabar", "\u5FEB\u70B9\u513F\u5E2E\u6211\u627E\u4E00\u4E0B\uFF0C\u6211\u7D2F\u6B7B\u4E86\u3002", "Ku\xE0i di\u01CEnr b\u0101ng w\u01D2 zh\u01CEo y\u012Bxi\xE0.", -20, "Nada menuntut kurang pantas di layanan resepsionis.", "\u8BF7\u60A8\u7A0D\u7B49\uFF0C\u6211\u4EEC\u6309\u987A\u5E8F\u529E\u7406\u3002", "Mohon tunggu sebentar, kami proses sesuai antrean."]
            ]
          },
          {
            speakerName: "Resepsionis (\u524D\u53F0)",
            jp: "\u60A8\u7684\u623F\u95F4\u5728\u516B\u697C\uFF0C\u9700\u8981\u9760\u8FD1\u7535\u68AF\u8FD8\u662F\u5B89\u9759\u4E00\u70B9\u7684\uFF1F",
            romaji: "N\xEDn de f\xE1ngji\u0101n z\xE0i b\u0101 l\xF3u, x\u016By\xE0o k\xE0oj\xECn di\xE0nt\u012B h\xE1ish\xEC \u0101nj\xECng y\u012Bdi\u01CEn de?",
            id: "Kamar Anda di lantai 8, mau dekat lift atau yang lebih tenang?",
            opts: [
              ["Permintaan Santun", "\u5982\u679C\u65B9\u4FBF\u7684\u8BDD\uFF0C\u9EBB\u70E6\u7ED9\u6211\u5B89\u6392\u4E00\u95F4\u5B89\u9759\u4E00\u70B9\u7684\u623F\u95F4\uFF0C\u8C22\u8C22\u60A8\uFF01", "R\xFAgu\u01D2 f\u0101ngbi\xE0n de hu\xE0, m\xE1fan g\u011Bi w\u01D2 \u0101np\xE1i...", 15, 'Elegan! Frasa "\u5982\u679C\u65B9\u4FBF\u7684\u8BDD" dan "\u9EBB\u70E6" sangat beradab dalam bahasa Mandarin.', "\u6CA1\u95EE\u9898\uFF0C808\u53F7\u623F\u5F88\u5B89\u9759\uFF0C\u8BF7\u62FF\u597D\u623F\u5361\u3002", "Siap, kamar 808 sangat tenang, ini kartu kamarnya."],
              ["Singkat", "\u5B89\u9759\u7684\u5427\u3002", "\u0100nj\xECng de ba.", 5, 'Dimengerti, tambahkan "\u8C22\u8C22" agar lebih ramah.', "\u597D\u7684\uFF0C\u7ED9\u60A8\u623F\u5361\u3002", "Baik, ini kartu kamarnya."],
              ["Kasar", "\u968F\u4FBF\u5566\uFF0C\u522B\u5435\u5230\u6211\u5C31\u884C\u3002", "Su\xEDbi\xE0n la, bi\xE9 ch\u01CEo d\xE0o w\u01D2 ji\xF9 x\xEDng.", -20, "Terlalu ketus dan kurang menghargai petugas.", "\u6211\u4EEC\u4F1A\u5C3D\u529B\u5B89\u6392\u3002", "Kami usahakan atur sebaik mungkin."]
            ]
          },
          {
            speakerName: "Resepsionis (\u524D\u53F0)",
            jp: "\u65E9\u9910\u65F6\u95F4\u662F\u65E9\u4E0A\u4E03\u70B9\u5230\u5341\u70B9\uFF0C\u5728\u4E8C\u697C\u9910\u5385\u3002\u8FD8\u6709\u5176\u4ED6\u9700\u8981\u5417\uFF1F",
            romaji: "Z\u01CEoc\u0101n sh\xEDji\u0101n sh\xEC z\u01CEoshang q\u012B di\u01CEn d\xE0o sh\xED di\u01CEn...",
            id: "Waktu sarapan jam 7\u201310 pagi di restoran lantai 2. Ada lagi yang dibutuhkan?",
            opts: [
              ["Tanya Wi-Fi & Ucapan", "\u8BF7\u95EE\u9152\u5E97\u7684\u65E0\u7EBF\u7F51\u7EDC\u5BC6\u7801\u662F\u4EC0\u4E48\uFF1F\u975E\u5E38\u611F\u8C22\u60A8\u7684\u5E2E\u52A9\uFF01", "Q\u01D0ngw\xE8n ji\u01D4di\xE0n de w\xFAxi\xE0n w\u01CEnglu\xF2 m\xECm\u01CE sh\xEC sh\xE9nme?", 15, 'Tepat! "\u65E0\u7EBF\u7F51\u7EDC" / Wi-Fi + ungkapan terima kasih yang tulus.', "\u5BC6\u7801\u5199\u5728\u623F\u5361\u5957\u4E0A\uFF0C\u795D\u60A8\u5165\u4F4F\u6109\u5FEB\uFF01", "Password tertulis di sampul kartu, selamat beristirahat!"],
              ["Cukup", "\u6CA1\u6709\u4E86\uFF0C\u8C22\u8C22\u3002", "M\xE9iy\u01D2u le, xi\xE8xie.", 6, "Sopan dan ringkas.", "\u795D\u60A8\u65C5\u9014\u6109\u5FEB\uFF01", "Selamat menikmati perjalanan!"],
              ["Acuh", "\u884C\u4E86\u884C\u4E86\uFF0C\u522B\u8BF4\u4E86\u3002", "X\xEDng le x\xEDng le, bi\xE9 shu\u014D le.", -20, "Memotong ucapan staf sangat tidak sopan.", "\u597D\u7684\uFF0C\u795D\u60A8\u6109\u5FEB\u3002", "Baik, semoga menyenangkan."]
            ]
          }
        ]
      )
    ],
    en: [
      makeMultiStepRoleplay(
        "en_meeting",
        "Client Briefing & TOEIC Workplace",
        "\u{1F4AC} BUSINESS",
        "Global Tech Briefing Call",
        [
          {
            speakerName: "Project Director",
            jp: "Welcome! Could you give us a quick update on this week\u2019s deployment timeline?",
            romaji: "Business English \u2022 CEFR C1",
            id: "Selamat datang! Bisakah Anda beri pembaruan singkat soal jadwal rilis minggu ini?",
            opts: [
              ["Executive Clear & Concise", "Certainly! Testing is complete, and we are on track to deploy on schedule this Friday.", "Executive C1", 15, 'Excellent! "Certainly" + "on track to deploy on schedule" is clear executive English.', "Wonderful news\u2014thank you for keeping everything on track.", "Kabar bagus\u2014terima kasih sudah menjaga semuanya sesuai jadwal."],
              ["Casual Acceptable", "Sure, yeah, it looks mostly okay for Friday maybe.", "Informal", 5, 'Avoid vague hedges ("looks mostly okay maybe") in client updates.', "Alright, please confirm once final QA signs off.", "Baik, konfirmasi lagi setelah QA selesai ya."],
              ["Unprofessional", "No idea, I didn\u2019t check my emails today.", "Blunt", -20, "Avoid unprepared and dismissive replies in professional calls.", "Please review the tracker and follow up shortly.", "Mohon cek tracker dan segera beri kabar kembali."]
            ]
          },
          {
            speakerName: "Project Director",
            jp: "We also noticed latency spikes during peak traffic yesterday. Any insight on that?",
            romaji: "Root-cause communication",
            id: "Kami juga melihat lonjakan latensi saat jam sibuk kemarin. Ada temuan soal itu?",
            opts: [
              ["Structured Action Plan", "Yes, we traced it to an unindexed query and already have a patch staged for tonight\u2019s window.", "Clear Ownership", 15, "Great! States root cause + action taken concisely without jargon overload.", "Perfect, please share the post-patch metrics tomorrow morning.", "Sempurna, mohon bagikan metrik pasca-patch besok pagi."],
              ["Vague Answer", "The server got slow for a bit, we\u2019ll fix it soon.", "Too Brief", 5, "Give concrete details on root cause and target fix time.", "Keep us posted once it stabilizes.", "Kabari kami begitu sudah stabil."],
              ["Blame Shifting", "Not my fault, the cloud provider is probably broken.", "Unconstructive", -20, "Never deflect blame without verified telemetry in client briefings.", "We expect clearer diagnostics moving forward.", "Kami berharap diagnosa yang lebih jelas ke depannya."]
            ]
          },
          {
            speakerName: "Project Director",
            jp: "Thanks! Will you send over the release checklist before we wrap up?",
            romaji: "Meeting wrap-up",
            id: "Terima kasih! Bisakah Anda kirimkan checklist rilis sebelum kita tutup?",
            opts: [
              ["Proactive Follow-Up", "Absolutely\u2014I\u2019ll upload the signed checklist and share the link in this channel within ten minutes.", "Reliable Closing", 15, "Spot-on! Confirms deliverable, location, and exact turnaround.", "Much appreciated! Have a great rest of your day.", "Sangat dihargai! Semoga sisa harinya menyenangkan."],
              ["Short Reply", "Okay, I will send it later today.", "Neutral", 6, "Specify an exact time window to reassure stakeholders.", "Thanks, talk soon.", "Terima kasih, sampai jumpa lagi."],
              ["Dismissive", "Maybe if I have time after lunch.", "Unreliable", -20, "Treating a release checklist casually creates client distrust.", "Please prioritize that today.", "Mohon prioritaskan itu hari ini."]
            ]
          }
        ]
      ),
      makeMultiStepRoleplay(
        "en_airport",
        "International Airport & Immigration (CEFR B2)",
        "\u2708\uFE0F HEATHROW",
        "Boarding & Customs Desk, London",
        [
          {
            speakerName: "Airline Agent",
            jp: "Good morning! May I see your passport and boarding pass, please?",
            romaji: "Travel English \u2022 Polite Request",
            id: "Selamat pagi! Boleh saya lihat paspor dan boarding pass Anda?",
            opts: [
              ["Courteous & Clear", "Good morning! Here are my passport and boarding pass. Could I confirm whether the flight is on time?", "Polite B2", 15, 'Polite greeting + indirect question ("Could I confirm whether...") sounds natural and refined.', "Yes, we are boarding on schedule at Gate 14.", "Ya, boarding tepat waktu di Gate 14."],
              ["Short Okay", "Here you go.", "Minimal", 6, "Polite enough; adding a greeting makes interaction smoother.", "Thank you, proceed ahead.", "Terima kasih, silakan lanjut."],
              ["Rude", "Why do you keep checking my ticket?", "Hostile", -20, "Standard security verification should always be answered cooperatively.", "Sir/Ma\u2019am, please cooperate with boarding checks.", "Mohon kerja samanya dengan pemeriksaan boarding."]
            ]
          },
          {
            speakerName: "Airline Agent",
            jp: "Your carry-on bag looks slightly oversized. Would you mind checking it at the gate?",
            romaji: "Negotiating politely",
            id: "Tas kabin Anda tampak agak besar. Apakah bersedia dimasukkan ke bagasi di gate?",
            opts: [
              ["Cooperative & Polite", "Of course, that\u2019s no problem at all\u2014let me take out my laptop and batteries first.", "Safety Aware", 15, "Smart & courteous! Taking out lithium batteries shows great international travel awareness.", "Thank you for remembering the battery rule! Here is your tag.", "Terima kasih sudah ingat aturan baterai! Ini tag bagasinya."],
              ["Reluctant", "Okay, if I really have to.", "Slightly Grumpy", 5, "Acceptable, though a friendlier tone keeps things smooth.", "Thank you, here is your baggage receipt.", "Terima kasih, ini resi bagasi Anda."],
              ["Refusing Loudly", "No way! I\u2019m taking it on board no matter what!", "Argumentative", -20, "Refusing crew instructions can lead to denied boarding.", "I must ask you to comply with cabin safety rules.", "Anda wajib mematuhi aturan keselamatan kabin."]
            ]
          },
          {
            speakerName: "Airline Agent",
            jp: "You\u2019re all set! Enjoy your flight to Tokyo.",
            romaji: "Friendly closing",
            id: "Semua sudah siap! Selamat menikmati penerbangan Anda ke Tokyo.",
            opts: [
              ["Warm Appreciation", "Thank you very much for your help today\u2014have a wonderful shift!", "Warm C1", 15, "Warm, natural, and courteous farewell.", "You\u2019re very welcome! Safe travels!", "Sama-sama! Selamat jalan!"],
              ["Brief Thanks", "Thanks, bye.", "Casual", 6, "Fine and polite.", "Have a good flight.", "Selamat terbang."],
              ["Silent Walk-off", "About time you finished.", "Sarcastic", -20, "Sarcastic remarks are impolite to helpful staff.", "Safe travels.", "Semoga selamat di jalan."]
            ]
          }
        ]
      )
    ],
    id: [
      makeMultiStepRoleplay(
        "id_office",
        "Rapat & Korespondensi Baku (BIPA/UKBI)",
        "\u{1F4AC} KANTOR ID",
        "Ruang Rapat Kementerian / Kantor Jakarta",
        [
          {
            speakerName: "Ketua Panitia",
            jp: "Selamat pagi! Bagaimana persiapan naskah kerja sama untuk tamu siang nanti?",
            romaji: "Bahasa Indonesia Baku \u2022 EYD V",
            id: "Pertanyaan pembuka persiapan acara resmi",
            opts: [
              ["Ragam Resmi & Santun", "Selamat pagi, Pak. Seluruh draf telah kami tinjau dan siap ditandatangani pukul satu.", "EYD V / UKBI", 15, 'Sangat baik! Struktur kalimat efektif, baku ("telah kami tinjau", "ditandatangani").', "Terima kasih atas kesigapan tim Anda!", "Apresiasi atas kesiapan tim"],
              ["Semi-Formal Lisan", "Pagi Pak, sudah beres kok tinggal nanti dicek lagi.", "Semi-formal", 5, 'Hindari partikel lisan "kok" dan kata "beres" pada forum dinas resmi.', "Baik, pastikan diperiksa kembali sebelum acara.", "Konfirmasi tindak lanjut"],
              ["Tidak Baku / Slang", "Santai aja, gampang itu entar juga kelar.", "Slang", -20, "Ragam gaul tidak sesuai untuk konteks rapat dinas Indonesia.", "Mohon gunakan bahasa kerja yang tertib dan jelas.", "Teguran profesional"]
            ]
          },
          {
            speakerName: "Ketua Panitia",
            jp: "Apakah ada bagian lampiran anggaran yang perlu direvisi sebelum dicetak?",
            romaji: "Diskusi detail naskah",
            id: "Pertanyaan tentang revisi dokumen resmi",
            opts: [
              ["Jelas & Terstruktur", "Ada satu poin di halaman tiga mengenai rincian biaya transportasi yang sudah kami perbarui.", "Baku & Tepat", 15, 'Bagus sekali! Menggunakan kata baku "rincian", "mengenai", dan kalimat aktif-pasif tertib.', "Bagus, silakan kirim salinan finalnya ke sekretariat.", "Instruksi arsip final"],
              ["Agak Kabur", "Kayaknya sih aman semua, Pak.", "Kurang pasti", 5, 'Hindari "kayaknya sih" dalam penyampaian laporan kerja resmi.', "Tolong pastikan lagi sebelum digandakan.", "Peringatan verifikasi"],
              ["Meremehkan", "Nggak usah dicek, orangnya juga nggak bakal baca.", "Tidak etis", -20, "Mengabaikan akurasi dokumen dinas sangat tidak profesional.", "Ketelitian naskah wajib dijaga!", "Teguran keras"]
            ]
          },
          {
            speakerName: "Ketua Panitia",
            jp: "Baik, kalau begitu silakan sambut delegasi tamu di lobi utama pukul 12.45 ya.",
            romaji: "Penugasan & Penutup Rapat",
            id: "Arahan penutup sebelum acara dimulai",
            opts: [
              ["Siap & Hormat", "Baik, Pak. Saya akan bersiap di lobi lima belas menit sebelum tamu tiba. Terima kasih.", "Santun Baku", 15, "Sempurna! Mengonfirmasi lokasi, waktu, dan ucapan terima kasih yang santun.", "Terima kasih, semoga acara berjalan lancar!", "Harapan kelancaran acara"],
              ["Singkat", "Siap, Pak.", "Ringkas", 6, "Cukup baik, meski mengulang detail komitmen lebih meyakinkan.", "Oke, silakan bertugas.", "Persetujuan singkat"],
              ["Mengeluh", "Waduh, panas di luar, orang lain aja dong Pak.", "Tidak kooperatif", -20, "Menolak tugas tim dengan alasan sepele tidak profesional.", "Mohon jalankan tanggung jawab sesuai pembagian tugas.", "Teguran disiplin"]
            ]
          }
        ]
      ),
      makeMultiStepRoleplay(
        "id_campus",
        "Konsultasi Skripsi & Akademik (BIPA 5\u20136)",
        "\u{1F393} KAMPUS UI",
        "Ruang Bimbingan Dosen Universitas Indonesia",
        [
          {
            speakerName: "Dosen Pembimbing",
            jp: "Selamat siang! Bagian metodologi penelitian Anda kemarin sudah saya baca.",
            romaji: "Ragam Ilmiah / Akademik",
            id: "Pembukaan sesi bimbingan skripsi",
            opts: [
              ["Akademik Santun", "Selamat siang, Ibu. Terima kasih banyak sudah meluangkan waktu meninjau draf saya.", "Santun Akademik", 15, "Tepat! Sapaan hormat dan apresiasi jelas membuka bimbingan dengan baik.", "Sama-sama. Ada beberapa catatan penting di bab tiga ya.", "Dosen memberi tanggapan"],
              ["Terlalu Santai", "Siang Bu, gimana bagus kan bab tiganya?", "Kurang formal", 5, "Gunakan kalimat lebih rendah hati dan baku kepada dosen pembimbing.", "Mari kita bahas kekurangannya dulu.", "Dosen mengajak diskusi"],
              ["Tidak Sopan", "Akhirnya dibaca juga ya Bu, lama banget.", "Menyindir", -20, "Menyindir dosen pembimbing melanggar etika akademik Indonesia.", "Harap jaga sopan santun dalam komunikasi akademik.", "Teguran etika"]
            ]
          },
          {
            speakerName: "Dosen Pembimbing",
            jp: "Populasi sampel Anda masih terlalu kecil untuk analisis kuantitatif. Bagaimana rencananya?",
            romaji: "Tanggapan kritik ilmiah",
            id: "Masukan perbaikan jumlah responden",
            opts: [
              ["Terbuka & Solutif", "Terima kasih atas masukannya, Ibu. Saya berencana memperluas penyebaran kuesioner ke dua fakultas tambahan.", "Konstruktif", 15, 'Mantap! Menerima masukan ilmiah dengan solusi terukur ("memperluas penyebaran kuesioner").', "Langkah bagus! Dengan begitu datanya akan jauh lebih valid.", "Dosen menyetujui rencana"],
              ["Pasrah", "Oh ya Bu? Ya sudah nanti saya coba cari lagi.", "Kurang rencana", 5, "Baik, lebih baik sampaikan metode penambahannya secara spesifik.", "Susun jadwal pengumpulannya ya.", "Arahan lanjut"],
              ["Membantah Kasar", "Nggak penting banyak-banyak Bu, segini juga cukup.", "Defensif", -20, "Menolak kaidah metodologi secara kasar tidak layak di forum akademik.", "Standar ilmiah tetap harus dipenuhi.", "Penegasan dosen"]
            ]
          },
          {
            speakerName: "Dosen Pembimbing",
            jp: "Silakan perbaiki dalam dua minggu, lalu kirimkan kembali sebelum seminar proposal.",
            romaji: "Kesepakatan tenggat waktu",
            id: "Penutupan sesi bimbingan",
            opts: [
              ["Komitmen Rapi", "Baik, Ibu. Seluruh catatan sudah saya rangkum dan revisinya akan saya kirim sebelum Jumat depan.", "Disiplin", 15, "Sangat bagus! Mengulang komitmen tenggat waktu yang realistis dan santun.", "Baik, saya tunggu hasil revisinya. Semangat!", "Penutup hangat dosen"],
              ["Oke Saja", "Siap Bu, nanti saya kirim.", "Umum", 6, "Sopan, tambahkan ucapan terima kasih sebagai penutup.", "Silakan dikerjakan.", "Penutup singkat"],
              ["Menawar Sembarangan", "Dua minggu kelamaan Bu, besok aja langsung ACC ya.", "Memaksa", -20, "Meminta persetujuan tanpa revisi menyalahi prosedur akademik.", "Revisi wajib diselesaikan lebih dulu.", "Penolakan tegas"]
            ]
          }
        ]
      )
    ],
    de: [
      makeMultiStepRoleplay(
        "de_office",
        "Termin & Kundengespr\xE4ch (Goethe)",
        "\u{1F4AC} BERLIN",
        "B\xFCro in Berlin \u2022 Besprechung mit Kundin",
        [
          {
            speakerName: "Projektleiterin (Frau Weber)",
            jp: "Guten Tag! K\xF6nnten wir das Treffen wegen neuer Daten auf Donnerstag verschieben?",
            romaji: "Goethe B1/B2 \u2022 Sie-Form",
            id: "Selamat siang! Bisakah kita menggeser rapat ke hari Kamis karena ada data baru?",
            opts: [
              ["H\xF6flich mit Konjunktiv II", "Selbstverst\xE4ndlich! Donnerstag um 10 Uhr w\xFCrde mir sehr gut passen.", "Sie-Form + w\xFCrde", 15, 'Ausgezeichnet! "Selbstverst\xE4ndlich" + Konjunktiv II ("w\xFCrde passen") = sangat sopan.', "Wunderbar, dann trage ich Donnerstag um 10 Uhr ein!", "Luar biasa, saya catat Kamis jam 10!"],
              ["Sachlich Neutral", "Ja, Donnerstag geht.", "Kurz", 6, "Benar namun terlalu singkat; tambahkan sapaan atau jam yang cocok.", "Gut, bis Donnerstag.", "Baik, sampai Kamis."],
              ["Unh\xF6flich (du/Imperativ)", "Nein, mach das heute fertig!", "Imperativ", -20, 'Memakai "du" dan perintah kasar ke klien/atasan di Jerman dianggap tidak sopan.', "Bitte bleiben Sie beim h\xF6flichen Sie.", "Harap tetap gunakan bentuk sopan Sie."]
            ]
          },
          {
            speakerName: "Projektleiterin (Frau Weber)",
            jp: "Sollen wir au\xDFerdem Herrn Klein aus der IT-Abteilung dazu einladen?",
            romaji: "Koordination im Team",
            id: "Perlukah kita juga mengundang Pak Klein dari divisi IT?",
            opts: [
              ["Konstruktiv & H\xF6flich", "Das halte ich f\xFCr eine sehr gute Idee, da wir auch technische Fragen kl\xE4ren m\xFCssen.", "Nebensatz mit da", 15, 'Sehr gut! Pemakaian anak kalimat "da ..." (karena) dan frasa formal sangat rapi.', "Einverstanden, ich schreibe ihm gleich eine E-Mail.", "Setuju, saya langsung kirim email ke beliau."],
              ["Kurz", "Ja, kann man machen.", "Umgangssprachlich", 5, 'Agak terlalu santai; gunakan "Ja, das w\xE4re sinnvoll".', "Gut, ich lade ihn ein.", "Baik, saya undang dia."],
              ["Abweisend", "Auf keinen Fall, der redet zu viel.", "Respektlos", -20, "Mengomentari rekan secara meremehkan sangat tidak profesional.", "So sollten wir nicht \xFCber Kollegen sprechen.", "Kita tidak semestinya bicara begitu soal kolega."]
            ]
          },
          {
            speakerName: "Projektleiterin (Frau Weber)",
            jp: "Vielen Dank! K\xF6nnten Sie mir vorher noch die aktuelle Pr\xE4sentation schicken?",
            romaji: "Abschluss",
            id: "Terima kasih banyak! Bisakah Anda kirim presentasi terbarunya sebelum rapat?",
            opts: [
              ["Zuverl\xE4ssige Zusage", "Sehr gern, Frau Weber! Sie erhalten die Unterlagen noch heute Nachmittag.", "Formelle Zusage", 15, 'Perfekt! Memanggil nama dengan sopan + janji waktu jelas ("noch heute Nachmittag").', "Bestens, vielen Dank und bis Donnerstag!", "Mantap, terima kasih banyak dan sampai hari Kamis!"],
              ["Einfach", "Ja, mache ich.", "Kurz", 6, "Sopan, tambahkan waktu perkiraan pengiriman.", "Danke, bis dann.", "Terima kasih, sampai nanti."],
              ["Unzuverl\xE4ssig", "Schauen wir mal, vielleicht vergesse ich es.", "Sorglos", -20, "Memberi kesan tidak bisa diandalkan dalam kerja profesional Jerman.", "Ich brauche die Pr\xE4sentation unbedingt rechtzeitig.", "Saya sangat membutuhkan presentasinya tepat waktu."]
            ]
          }
        ]
      ),
      makeMultiStepRoleplay(
        "de_station",
        "Am Bahnhof & Service-Schalter (Goethe B1)",
        "\u{1F686} M\xDCNCHEN",
        "Hauptbahnhof M\xFCnchen \u2022 DB Reisezentrum",
        [
          {
            speakerName: "DB-Mitarbeiter",
            jp: "Guten Tag! Wie kann ich Ihnen heute behilflich sein?",
            romaji: "Reisezentrum Dialog",
            id: "Selamat siang! Ada yang bisa saya bantu hari ini?",
            opts: [
              ["H\xF6fliche Bitte", "Guten Tag! Mein Anschlusszug hatte Versp\xE4tung \u2014 k\xF6nnte ich bitte eine neue Verbindung bekommen?", "Konjunktiv II", 15, 'Prima! "Versp\xE4tung haben" + "k\xF6nnte ich bitte..." tepat dan sangat santun.', "Nat\xFCrlich, zeigen Sie mir bitte kurz Ihre Fahrkarte.", "Tentu, tolong tunjukkan tiket Anda sebentar."],
              ["Direkt", "Ich brauche einen anderen Zug nach Berlin.", "Neutral", 6, 'Jelas, tambahkan sapaan dan kata "bitte".', "Moment, ich schaue nach.", "Sebentar, saya cek dulu."],
              ["Aggressiv", "Ihre Z\xFCge sind immer zu sp\xE4t! Geben Sie mir sofort ein Ticket!", "Unfreundlich", -20, "Nada marah ke petugas loket tidak membantu penyelesaian.", "Ich helfe Ihnen gern, wenn wir ruhig sprechen.", "Saya siap membantu jika kita bicara dengan tenang."]
            ]
          },
          {
            speakerName: "DB-Mitarbeiter",
            jp: "Der n\xE4chste ICE f\xE4hrt um 14:20 Uhr auf Gleis 7. M\xF6chten Sie auch einen Sitzplatz reservieren?",
            romaji: "Zugauskunft",
            id: "ICE berikutnya berangkat jam 14:20 di peron 7. Apakah Anda juga ingin reservasi kursi?",
            opts: [
              ["Dankbar & Klar", "Ja, sehr gern, wenn noch ein Fensterplatz frei ist. Vielen Dank!", "H\xF6flich", 15, 'Tepat dan sopan! Permintaan jelas ("Fensterplatz").', "Hier ist Ihre neue Verbindung inklusive Sitzplatz!", "Ini jadwal baru Anda termasuk nomor kursi!"],
              ["Kurz", "Nein, egal.", "Etwas schroff", 5, 'Tambahkan "Nein danke" agar lebih sopan.', "Okay, gute Fahrt.", "Baik, selamat jalan."],
              ["Unh\xF6flich", "Wozu? Ich setze mich einfach irgendwohin!", "Abweisend", -20, "Nada kasar kurang pantas terhadap staf yang menawarkan bantuan.", "Wie Sie w\xFCnschen.", "Terserah Anda."]
            ]
          },
          {
            speakerName: "DB-Mitarbeiter",
            jp: "Ich w\xFCnsche Ihnen eine angenehme Weiterreise!",
            romaji: "Verabschiedung",
            id: "Semoga perjalanan lanjut Anda menyenangkan!",
            opts: [
              ["Freundlicher Abschied", "Herzlichen Dank f\xFCr Ihre schnelle Hilfe! Auf Wiedersehen!", "H\xF6flich", 15, 'Sempurna! Apresiasi penuh dengan salam resmi "Auf Wiedersehen!".', "Gern geschehen, auf Wiedersehen!", "Sama-sama, sampai jumpa!"],
              ["Standard", "Danke, tsch\xFCss!", "Informell", 6, 'Ramah, namun "Auf Wiedersehen" lebih sesuai di konter resmi.', "Tsch\xFCss!", "Dadah!"],
              ["Stumm weggehen", "Na endlich.", "Unh\xF6flich", -20, "Ucapan ketus merusak etika komunikasi.", "...", "Petugas hanya menggeleng."]
            ]
          }
        ]
      )
    ],
    nl: [
      makeMultiStepRoleplay(
        "nl_office",
        "Overleg op Kantoor (NT2 / CNaVT)",
        "\u{1F4AC} UTRECHT",
        "Kantoor in Utrecht \u2022 Teamoverleg",
        [
          {
            speakerName: "Teamleider",
            jp: "Goedemorgen! Is het gelukt om het verslag v\xF3\xF3r de vergadering af te ronden?",
            romaji: "NT2 B1/B2 \u2022 Zakelijk",
            id: "Selamat pagi! Apakah laporan berhasil diselesaikan sebelum rapat?",
            opts: [
              ["Beleefd & Duidelijk", "Ja hoor, ik heb het verslag zojuist opgestuurd. Zal ik het ook even toelichten?", "NT2 Zakelijk", 15, 'Heel goed! "zojuist" dan "toelichten" (menjelaskan ringkas) sangat alami di kantor Belanda.', "Graag! Heel fijn dat het zo snel is gelukt.", "Dengan senang hati! Bagus sekali sudah beres cepat."],
              ["Kort maar OK", "Ja, ik ben klaar.", "Basis", 6, "Sopan dan jelas, tambahkan kalimat proaktif agar lebih akrab.", "Mooi, laten we beginnen.", "Bagus, mari kita mulai."],
              ["Onbeleefd", "Nee, geen zin in gehad.", "Ongepast", -20, 'Mengatakan "geen zin" (tidak mood) di rapat kerja tidak profesional.', "We verwachten wel dat afspraken worden nagekomen.", "Kami harap kesepakatan kerja tetap dipenuhi."]
            ]
          },
          {
            speakerName: "Teamleider",
            jp: "We moeten deze week ook de planning met de klant afstemmen. Heb je daar tijd voor?",
            romaji: "Werkverdeling",
            id: "Minggu ini kita juga perlu menyelaraskan jadwal dengan klien. Apakah kamu punya waktu?",
            opts: [
              ["Samenwerkend", "Zeker, ik kan morgenmiddag wel even met hen bellen en een samenvatting mailen.", "Constructief", 15, 'Mantap! Penggunaan "afstemmen", "bellen", dan kalimat terstruktur khas kantor Belanda.', "Top, dat neemt veel werk uit handen!", "Mantap, itu sangat membantu tim!"],
              ["Twijfelend", "Misschien vrijdag wel.", "Vaag", 5, "Sebutkan kepastian waktu agar tim mudah menjadwalkan.", "Laat het even weten in de chat.", "Kabari di chat ya."],
              ["Afwijsend", "Dat is niet mijn probleem toch?", "Oncollegiaal", -20, 'Sikap defensif merusak budaya kerja kolaboratif ("overlegcultuur").', "We zijn samen verantwoordelijk voor het project.", "Kita bertanggung jawab bersama atas proyek ini."]
            ]
          },
          {
            speakerName: "Teamleider",
            jp: "Fijn! Zullen we vrijdag om drie uur nog kort evalueren?",
            romaji: "Afsluiting overleg",
            id: "Bagus! Bagaimana kalau hari Jumat jam 3 kita evaluasi singkat lagi?",
            opts: [
              ["Akkoord & Positief", "Prima plan! Ik zet het meteen in de agenda en stuur iedereen een uitnodiging.", "Proactief", 15, "Heel netjes! Langsung memasukkan ke agenda & mengirim undangan.", "Super, bedankt voor je inzet!", "Luar biasa, terima kasih atas kontribusimu!"],
              ["Kort", "Is goed.", "Informal", 6, "Bisa diterima di tim akrab, tambahkan detail agenda lebih rapi.", "Tot vrijdag!", "Sampai Jumat!"],
              ["Onverschillig", "Alweer een vergadering? Saai zeg.", "Onprofessioneel", -20, "Mengeluh secara terbuka tidak sesuai etika kerja.", "Deze afstemming blijft echt nodig.", "Koordinasi ini tetap diperlukan."]
            ]
          }
        ]
      ),
      makeMultiStepRoleplay(
        "nl_shop",
        "Bij de Huisarts & Gemeente (NT2 Inburgering)",
        "\u{1F3E5} AMSTERDAM",
        "Balie Gezondheidscentrum Amsterdam",
        [
          {
            speakerName: "Assistente",
            jp: "Goedemiddag, waarmee kan ik u vandaag helpen?",
            romaji: "Baliegesprek",
            id: "Selamat siang, ada yang bisa saya bantu hari ini?",
            opts: [
              ["Duidelijk & Beleefd", "Goedemiddag! Ik wil graag een afspraak maken bij de huisarts voor volgende week.", "Beleefd", 15, 'Tepat! "een afspraak maken" + "graag" sangat alami dan santun.', "Natuurlijk, wat zijn uw klachten precies?", "Tentu, apa keluhan Anda tepatnya?"],
              ["Simpel", "Ik moet naar de dokter.", "Direct", 6, 'Tambahkan "graag" dan sapaan untuk kesopanan.', "Heeft u al een pati\xEBntnummer?", "Apakah sudah punya nomor pasien?"],
              ["Ongeduldig", "Ik wil nu meteen gezien worden!", "Eisend", -20, "Di Belanda kunjungan dokter umum wajib membuat janji (afspraak) terlebih dahulu.", "Zonder spoed werken wij echt op afspraak.", "Untuk non-darurat kami wajib pakai janji temu."]
            ]
          },
          {
            speakerName: "Assistente",
            jp: "Komt dinsdagochtend om half tien u goed uit?",
            romaji: "Tijd afspreken",
            id: "Apakah Selasa pagi jam 09.30 cocok untuk Anda?",
            opts: [
              ["Bevestiging", "Ja, dinsdag om half tien komt uitstekend uit. Dank u wel!", "Formeel", 15, 'Ingat! "half tien" di bahasa Belanda berarti 09:30, dan "uitstekend uitkomen" sangat pas.', "Helemaal goed, dan noteer ik u voor dinsdag 09:30 uur.", "Baik sekali, saya catat Selasa jam 09:30."],
              ["Kort", "Ja is prima.", "Kort", 6, "Jelas dan sopan.", "Tot dinsdag!", "Sampai Selasa!"],
              ["Bot", "Nee, kies maar iets anders.", "Onvriendelijk", -20, "Berikan alternatif waktu dengan sopan.", "Welke dag kunt u dan wel?", "Hari apa Anda bisa kalau begitu?"]
            ]
          },
          {
            speakerName: "Assistente",
            jp: "Vergeet niet uw zorgpas en legitimatie mee te nemen!",
            romaji: "Herinnering",
            id: "Jangan lupa bawa kartu asuransi kesehatan dan kartu identitas Anda!",
            opts: [
              ["Vriendelijk Dank", "Ik zal beide meenemen. Heel erg bedankt en een fijne dag verder!", "Warm", 15, 'Sempurna! Mengingat instruksi & menutup dengan "fijne dag verder".', "Graag gedaan, beterschap en tot ziens!", "Sama-sama, semoga lekas sehat dan sampai jumpa!"],
              ["Kort", "Ok\xE9, dank je.", "Kort", 6, "Baik dan ringkas.", "Tot ziens!", "Sampai jumpa!"],
              ["Nors", "Ja ja, dat weet ik zelf wel.", "Ge\xEFrriteerd", -20, "Pengingat petugas balai dimaksudkan untuk membantu kelancaran Anda.", "Fijn om te horen, tot ziens.", "Bagus kalau sudah tahu, sampai jumpa."]
            ]
          }
        ]
      )
    ],
    ar: [
      makeMultiStepRoleplay(
        "ar_greet",
        "Dialog Akademik & Tamu (APT Fusha)",
        "\u{1F4AC} CONVERSATION",
        "Lobi Konferensi Internasional",
        [
          {
            speakerName: "Prof. Karim (\u0627\u0644\u062F\u0643\u062A\u0648\u0631 \u0643\u0631\u064A\u0645)",
            jp: "\u0623\u064E\u0647\u0652\u0644\u064B\u0627 \u0648\u064E\u0633\u064E\u0647\u0652\u0644\u064B\u0627 \u0628\u0650\u0643\u064F\u0645\u0652! \u0647\u064E\u0644\u0652 \u0647\u064E\u0630\u0650\u0647\u0650 \u0632\u0650\u064A\u064E\u0627\u0631\u064E\u062A\u064F\u0643\u064F\u0645\u064F \u0627\u0644\u0623\u064F\u0648\u0644\u064E\u0649 \u0644\u0650\u0644\u0652\u062C\u064E\u0627\u0645\u0650\u0639\u064E\u0629\u0650\u061F",
            romaji: "Ahlan wa sahlan! Hal h\u0101dzihi ziy\u0101ratukum al-\u016Bl\u0101?",
            id: "Selamat datang! Apakah ini kunjungan pertama Anda ke universitas ini?",
            opts: [
              ["Fusha Hormat & Hangat", "\u0623\u064E\u0647\u0652\u0644\u064B\u0627 \u0628\u0650\u0643\u064F\u0645\u0652 \u064A\u064E\u0627 \u062F\u064F\u0643\u0652\u062A\u064F\u0648\u0631! \u0646\u064E\u0639\u064E\u0645\u0652\u060C \u0647\u064E\u0630\u0650\u0647\u0650 \u0632\u0650\u064A\u064E\u0627\u0631\u064E\u062A\u0650\u064A \u0627\u0644\u0623\u064F\u0648\u0644\u064E\u0649 \u0648\u064E\u0623\u064E\u0646\u064E\u0627 \u0633\u064E\u0639\u0650\u064A\u062F\u064C \u062C\u0650\u062F\u064B\u0651\u0627 \u0628\u0650\u0648\u064F\u062C\u064F\u0648\u062F\u0650\u064A \u0647\u064F\u0646\u064E\u0627.", "Fusha Baku", 15, '\u0645\u064F\u0645\u0652\u062A\u064E\u0627\u0632! Sapaan hormat "\u064A\u064E\u0627 \u062F\u064F\u0643\u0652\u062A\u064F\u0648\u0631" dan ungkapan bahagia ("\u0633\u064E\u0639\u0650\u064A\u062F\u064C \u062C\u0650\u062F\u064B\u0651\u0627") sangat beradab.', "\u0634\u064E\u0631\u064E\u0651\u0641\u0652\u062A\u064E\u0646\u064E\u0627 \u0628\u0650\u062D\u064F\u0636\u064F\u0648\u0631\u0650\u0643\u064E\u060C \u062A\u064E\u0641\u064E\u0636\u064E\u0651\u0644\u0652 \u0628\u0650\u0627\u0644\u0652\u062C\u064F\u0644\u064F\u0648\u0633\u0650.", "Kehadiran Anda memuliakan kami, silakan duduk."],
              ["Singkat Jelas", "\u0646\u064E\u0639\u064E\u0645\u0652\u060C \u0623\u064E\u0648\u064E\u0651\u0644\u064F \u0645\u064E\u0631\u064E\u0651\u0629\u064D\u060C \u0634\u064F\u0643\u0652\u0631\u064B\u0627.", "Singkat", 6, "Benar, namun menambahkan salam balik terasa jauh lebih hangat.", "\u0623\u064E\u0647\u0652\u0644\u064B\u0627 \u0628\u0650\u0643\u064E.", "Selamat datang."],
              ["Kurang Sopan", "\u0644\u064E\u0627 \u0623\u064E\u0639\u0652\u0631\u0650\u0641\u064F\u060C \u0623\u064E\u064A\u0652\u0646\u064E \u0627\u0644\u0637\u064E\u0651\u0639\u064E\u0627\u0645\u064F\u061F", "Kasual kasar", -20, "Hindari memotong pembicaraan penyambutan secara ketus.", "\u0645\u064E\u0639\u0652\u0630\u0650\u0631\u064E\u0629\u064B\u060C \u0644\u0650\u0646\u064E\u0628\u0652\u062F\u064E\u0623\u0652 \u0628\u0650\u0627\u0644\u062A\u064E\u0651\u062D\u0650\u064A\u064E\u0651\u0629\u0650 \u0623\u064E\u0648\u064E\u0651\u0644\u064B\u0627.", "Maaf, mari awali dengan salam dulu."]
            ]
          },
          {
            speakerName: "Prof. Karim (\u0627\u0644\u062F\u0643\u062A\u0648\u0631 \u0643\u0631\u064A\u0645)",
            jp: "\u0645\u064E\u0627 \u0645\u064E\u0648\u0652\u0636\u064F\u0648\u0639\u064F \u0627\u0644\u0652\u0628\u064E\u062D\u0652\u062B\u0650 \u0627\u0644\u064E\u0651\u0630\u0650\u064A \u0633\u064E\u062A\u064F\u0642\u064E\u062F\u0650\u0651\u0645\u064F\u0647\u064F \u0641\u0650\u064A \u0627\u0644\u0646\u064E\u0651\u062F\u0652\u0648\u064E\u0629\u0650\u061F",
            romaji: "M\u0101 maw\u1E0D\u016B\u02BFu l-ba\u1E25thi lladz\u012B satuqaddimuhu f\u012B n-nadwah?",
            id: "Apa topik penelitian yang akan Anda sampaikan dalam seminar?",
            opts: [
              ["Penjelasan Fusha Rapi", "\u0633\u064E\u0623\u064F\u0642\u064E\u062F\u0650\u0651\u0645\u064F \u0628\u064E\u062D\u0652\u062B\u064B\u0627 \u062D\u064E\u0648\u0652\u0644\u064E \u062A\u064E\u0639\u0652\u0644\u0650\u064A\u0645\u0650 \u0627\u0644\u0644\u064F\u0651\u063A\u064E\u0627\u062A\u0650 \u0628\u0650\u0627\u0644\u062A\u0650\u0651\u0642\u0652\u0646\u0650\u064A\u064E\u0651\u0627\u062A\u0650 \u0627\u0644\u0652\u062D\u064E\u062F\u0650\u064A\u062B\u064E\u0629\u0650.", "Fusha Ilmiah", 15, 'Bagus sekali! Penggunaan "\u062D\u064E\u0648\u0652\u0644\u064E" (mengenai) dan "\u0627\u0644\u062A\u0650\u0651\u0642\u0652\u0646\u0650\u064A\u064E\u0651\u0627\u062A\u0650 \u0627\u0644\u0652\u062D\u064E\u062F\u0650\u064A\u062B\u064E\u0629\u0650" tepat secara akademik.', "\u0645\u064E\u0648\u0652\u0636\u064F\u0648\u0639\u064C \u0645\u064F\u0647\u0650\u0645\u064C\u0651 \u062C\u0650\u062F\u064B\u0651\u0627\u060C \u0646\u064E\u062A\u064E\u0637\u064E\u0644\u064E\u0651\u0639\u064F \u0644\u0650\u0633\u064E\u0645\u064E\u0627\u0639\u0650\u0647\u0650!", "Topik yang sangat penting, kami menantikan penyampaiannya!"],
              ["Ringkas", "\u0639\u064E\u0646\u0650 \u0627\u0644\u062A\u064E\u0651\u0639\u0652\u0644\u0650\u064A\u0645\u0650 \u0641\u064E\u0642\u064E\u0637\u0652.", "Ringkas", 5, "Tambahkan detail topik dalam kalimat penuh Fusha.", "\u062D\u064E\u0633\u064E\u0646\u064B\u0627\u060C \u0628\u0650\u0627\u0644\u062A\u064E\u0651\u0648\u0652\u0641\u0650\u064A\u0642\u0650.", "Baik, semoga berhasil."],
              ["Asal Menjawab", "\u0623\u064E\u064A\u064F\u0651 \u0634\u064E\u064A\u0652\u0621\u064D\u060C \u0644\u064E\u0627 \u064A\u064E\u0647\u064F\u0645\u064F\u0651.", "Apatis", -20, "Tidak menunjukkan keseriusan ilmiah di konferensi.", "\u0644\u064E\u0627 \u0628\u064F\u062F\u064E\u0651 \u0645\u0650\u0646\u064E \u0627\u0644\u0650\u0627\u0633\u0652\u062A\u0650\u0639\u0652\u062F\u064E\u0627\u062F\u0650 \u0627\u0644\u0652\u062C\u064E\u064A\u0650\u0651\u062F\u0650.", "Diperlukan persiapan yang baik."]
            ]
          },
          {
            speakerName: "Prof. Karim (\u0627\u0644\u062F\u0643\u062A\u0648\u0631 \u0643\u0631\u064A\u0645)",
            jp: "\u062A\u064E\u0641\u064E\u0636\u064E\u0651\u0644\u0652 \u0628\u0650\u0627\u0644\u062F\u064F\u0651\u062E\u064F\u0648\u0644\u0650 \u0625\u0650\u0644\u064E\u0649 \u0627\u0644\u0642\u064E\u0627\u0639\u064E\u0629\u0650\u060C \u0633\u064E\u062A\u064E\u0628\u0652\u062F\u064E\u0623\u064F \u0627\u0644\u062C\u064E\u0644\u0652\u0633\u064E\u0629\u064F \u0628\u064E\u0639\u0652\u062F\u064E \u062E\u064E\u0645\u0652\u0633\u0650 \u062F\u064E\u0642\u064E\u0627\u0626\u0650\u0642\u064E.",
            romaji: "Tafa\u1E0D\u1E0Dal bi-d-dukh\u016Bli il\u0101 l-q\u0101\u02BFah...",
            id: "Silakan masuk ke aula, sesi akan dimulai lima menit lagi.",
            opts: [
              ["Doa & Terima Kasih", "\u062C\u064E\u0632\u064E\u0627\u0643\u064F\u0645\u064F \u0627\u0644\u0644\u064E\u0651\u0647\u064F \u062E\u064E\u064A\u0652\u0631\u064B\u0627 \u064A\u064E\u0627 \u062F\u064F\u0643\u0652\u062A\u064F\u0648\u0631\u060C \u0633\u064E\u0623\u064E\u062F\u0652\u062E\u064F\u0644\u064F \u0627\u0644\u0652\u0622\u0646\u064E. \u0634\u064F\u0643\u0652\u0631\u064B\u0627 \u0639\u064E\u0644\u064E\u0649 \u062D\u064F\u0633\u0652\u0646\u0650 \u0627\u0633\u0652\u062A\u0650\u0642\u0652\u0628\u064E\u0627\u0644\u0650\u0643\u064F\u0645\u0652!", "Adab Fusha", 15, 'Luar biasa! "\u062D\u064F\u0633\u0652\u0646\u0650 \u0627\u0633\u0652\u062A\u0650\u0642\u0652\u0628\u064E\u0627\u0644\u0650\u0643\u064F\u0645\u0652" (sambutan baik Anda) adalah ungkapan adab tinggi.', "\u0639\u064E\u0641\u0652\u0648\u064B\u0627\u060C \u0648\u064E\u0645\u064E\u0639\u064E \u0627\u0644\u0633\u064E\u0651\u0644\u064E\u0627\u0645\u064E\u0629\u0650!", "Sama-sama, semoga berjalan lancar!"],
              ["Singkat", "\u0634\u064F\u0643\u0652\u0631\u064B\u0627\u060C \u062D\u064E\u0633\u064E\u0646\u064B\u0627.", "Singkat", 6, "Baik, ucapkan apresiasi atas sambutannya.", "\u062A\u064E\u0641\u064E\u0636\u064E\u0651\u0644\u0652.", "Silakan."],
              ["Kasar", "\u0637\u064E\u064A\u0650\u0651\u0628\u0652\u060C \u0644\u064E\u0627 \u062A\u064E\u0633\u0652\u062A\u064E\u0639\u0652\u062C\u0650\u0644\u0652\u0646\u0650\u064A.", "Ketus", -20, "Menjawab pembimbing senior secara ketus tidak santun.", "\u0646\u064E\u0631\u0652\u062C\u064F\u0648 \u0627\u0644\u0627\u062D\u0652\u062A\u0650\u0631\u064E\u0627\u0645\u064E \u0627\u0644\u0652\u0645\u064F\u062A\u064E\u0628\u064E\u0627\u062F\u064E\u0644\u064E.", "Kami harap saling menghormati."]
            ]
          }
        ]
      ),
      makeMultiStepRoleplay(
        "ar_market",
        "Pasar Buku & Belanja Kairo (APT B1)",
        "\u{1F4DA} CAIRO SOUK",
        "Toko Buku Klasik & Alat Tulis, Kairo",
        [
          {
            speakerName: "Penjual (\u0627\u0644\u0628\u0627\u0626\u0639)",
            jp: "\u0627\u0644\u0633\u064E\u0651\u0644\u064E\u0627\u0645\u064F \u0639\u064E\u0644\u064E\u064A\u0652\u0643\u064F\u0645\u0652! \u062A\u064E\u0641\u064E\u0636\u064E\u0651\u0644\u0652\u060C \u0645\u064E\u0627\u0630\u064E\u0627 \u062A\u064E\u0637\u0652\u0644\u064F\u0628\u064F\u061F",
            romaji: "As-sal\u0101mu \u02BFalaykum! Tafa\u1E0D\u1E0Dal, m\u0101dz\u0101 ta\u1E6Dlub?",
            id: "Assalamu\u2019alaikum! Silakan, buku apa yang sedang Anda cari?",
            opts: [
              ["Salam & Permintaan Santun", "\u0648\u064E\u0639\u064E\u0644\u064E\u064A\u0652\u0643\u064F\u0645\u064F \u0627\u0644\u0633\u064E\u0651\u0644\u064E\u0627\u0645\u064F! \u0623\u064E\u0628\u0652\u062D\u064E\u062B\u064F \u0639\u064E\u0646\u0652 \u0645\u064F\u0639\u0652\u062C\u064E\u0645\u064D \u0639\u064E\u0631\u064E\u0628\u0650\u064A\u064D\u0651 \u0645\u064F\u064A\u064E\u0633\u064E\u0651\u0631\u064D \u0644\u0650\u0644\u0652\u0645\u064F\u062A\u064E\u0639\u064E\u0644\u0650\u0651\u0645\u0650\u064A\u0646\u064E\u060C \u0647\u064E\u0644\u0652 \u0647\u064F\u0648\u064E \u0645\u064E\u062A\u064E\u0648\u064E\u0641\u0650\u0651\u0631\u064C\u061F", "Fusha B1", 15, 'Sempurna! Membalas salam penuh + "\u0623\u064E\u0628\u0652\u062D\u064E\u062B\u064F \u0639\u064E\u0646\u0652" (saya sedang mencari) sangat fasih.', "\u0646\u064E\u0639\u064E\u0645\u0652\u060C \u0639\u0650\u0646\u0652\u062F\u064E\u0646\u064E\u0627 \u0637\u064E\u0628\u0652\u0639\u064E\u0629\u064C \u062C\u064E\u062F\u0650\u064A\u062F\u064E\u0629\u064C \u0645\u064F\u0645\u0652\u062A\u064E\u0627\u0632\u064E\u0629\u064C \u0647\u064F\u0646\u064E\u0627.", "Ya, kami punya edisi baru yang sangat bagus di sini."],
              ["Singkat", "\u0623\u064F\u0631\u0650\u064A\u062F\u064F \u0642\u064E\u0627\u0645\u064F\u0648\u0633\u064B\u0627.", "Singkat", 6, 'Jangan lupa membalas salam "\u0648\u064E\u0639\u064E\u0644\u064E\u064A\u0652\u0643\u064F\u0645\u064F \u0627\u0644\u0633\u064E\u0651\u0644\u064E\u0627\u0645\u064F" sebelum meminta.', "\u062D\u064E\u0633\u064E\u0646\u064B\u0627\u060C \u0623\u064E\u064A\u064F\u0651 \u0646\u064E\u0648\u0652\u0639\u064D\u061F", "Baik, jenis yang mana?"],
              ["Kasar", "\u0623\u064E\u0639\u0652\u0637\u0650\u0646\u0650\u064A \u0623\u064E\u064A\u064E\u0651 \u0643\u0650\u062A\u064E\u0627\u0628\u064D \u0628\u0650\u0633\u064F\u0631\u0652\u0639\u064E\u0629\u064D!", "Menuntut", -20, "Mengabaikan salam dan bersikap kasar kurang beradab.", "\u0645\u064E\u0647\u0652\u0644\u064B\u0627 \u064A\u064E\u0627 \u0623\u064E\u062E\u0650\u064A\u060C \u062A\u064E\u0643\u064E\u0644\u064E\u0651\u0645\u0652 \u0628\u0650\u0644\u064F\u0637\u0652\u0641\u064D.", "Pelan-pelan saudaraku, bicaralah dengan lembut."]
            ]
          },
          {
            speakerName: "Penjual (\u0627\u0644\u0628\u0627\u0626\u0639)",
            jp: "\u0633\u0650\u0639\u0652\u0631\u064F \u0647\u064E\u0630\u064E\u0627 \u0627\u0644\u0652\u0645\u064F\u0639\u0652\u062C\u064E\u0645\u0650 \u062E\u064E\u0645\u0652\u0633\u064F\u0648\u0646\u064E \u062C\u064F\u0646\u064E\u064A\u0652\u0647\u064B\u0627\u060C \u0647\u064E\u0644\u0652 \u064A\u064F\u0646\u064E\u0627\u0633\u0650\u0628\u064F\u0643\u064E\u061F",
            romaji: "Si\u02BFru h\u0101dz\u0101 l-mu\u02BFjami khams\u016Bna junayhan...",
            id: "Harga kamus ini lima puluh pound, apakah cocok untuk Anda?",
            opts: [
              ["Tawar-Menawar Santun", "\u0627\u0644\u0633\u0650\u0651\u0639\u0652\u0631\u064F \u0645\u064E\u0639\u0652\u0642\u064F\u0648\u0644\u064C \u062C\u0650\u062F\u064B\u0651\u0627\u060C \u0648\u064E\u0647\u064E\u0644\u0652 \u064A\u064F\u0645\u0652\u0643\u0650\u0646\u064F \u062E\u064E\u0635\u0652\u0645\u064C \u0628\u064E\u0633\u0650\u064A\u0637\u064C \u0644\u0650\u0644\u0637\u064F\u0651\u0644\u064E\u0651\u0627\u0628\u0650\u061F", "Santun", 15, 'Tepat! "\u0627\u0644\u0633\u0650\u0651\u0639\u0652\u0631\u064F \u0645\u064E\u0639\u0652\u0642\u064F\u0648\u0644\u064C" + bertanya diskon pelajar secara halus sangat alami.', "\u0628\u0650\u0627\u0644\u0637\u064E\u0651\u0628\u0652\u0639\u0650\u060C \u0644\u0650\u0623\u064E\u062C\u0652\u0644\u0650 \u0627\u0644\u0637\u064F\u0651\u0644\u064E\u0651\u0627\u0628\u0650 \u0623\u064E\u0631\u0652\u0628\u064E\u0639\u064F\u0648\u0646\u064E \u0641\u064E\u0642\u064E\u0637\u0652!", "Tentu saja, khusus pelajar cukup empat puluh saja!"],
              ["Langsung Beli", "\u0646\u064E\u0639\u064E\u0645\u0652\u060C \u0633\u064E\u0622\u062E\u064F\u0630\u064F\u0647\u064F.", "Biasa", 6, "Jelas dan sopan.", "\u062A\u064E\u0641\u064E\u0636\u064E\u0651\u0644\u0650 \u0627\u0644\u0652\u0643\u0650\u062A\u064E\u0627\u0628\u064E.", "Silakan ambil bukunya."],
              ["Menghina Harga", "\u0647\u064E\u0630\u064E\u0627 \u063A\u064E\u0627\u0644\u064D \u062C\u0650\u062F\u064B\u0651\u0627\u060C \u0623\u064E\u0646\u0652\u062A\u064E \u062A\u064E\u0633\u0652\u0631\u0650\u0642\u064F \u0627\u0644\u0646\u064E\u0651\u0627\u0633\u064E!", "Menuduh", -20, "Menuduh pedagang secara kasar merusak hubungan jual beli.", "\u0647\u064E\u0630\u064E\u0627 \u0647\u064F\u0648\u064E \u0627\u0644\u0633\u0650\u0651\u0639\u0652\u0631\u064F \u0627\u0644\u0639\u064E\u0627\u062F\u0650\u0644\u064F\u060C \u0627\u0644\u0633\u064E\u0651\u0644\u064E\u0627\u0645\u064F \u0639\u064E\u0644\u064E\u064A\u0652\u0643\u064F\u0645\u0652.", "Ini harga wajar, silakan cari di tempat lain."]
            ]
          },
          {
            speakerName: "Penjual (\u0627\u0644\u0628\u0627\u0626\u0639)",
            jp: "\u062A\u064E\u0641\u064E\u0636\u064E\u0651\u0644\u0652\u060C \u0648\u064E\u0647\u064E\u0630\u0650\u0647\u0650 \u0647\u064E\u062F\u0650\u064A\u064E\u0651\u0629\u064C \u0635\u064E\u063A\u0650\u064A\u0631\u064E\u0629\u064C \u0645\u064E\u0639\u064E \u0627\u0644\u0652\u0643\u0650\u062A\u064E\u0627\u0628\u0650!",
            romaji: "Tafa\u1E0D\u1E0Dal, wa h\u0101dzihi hadiyyatun \u1E63agh\u012Brah...",
            id: "Silakan, dan ini hadiah kecil (pembatas buku) bersama bukunya!",
            opts: [
              ["Apresiasi Hangat", "\u0628\u064E\u0627\u0631\u064E\u0643\u064E \u0627\u0644\u0644\u064E\u0651\u0647\u064F \u0641\u0650\u064A\u0643\u064E \u0648\u064E\u0623\u064E\u0643\u0652\u0631\u064E\u0645\u064E\u0643\u064E! \u0634\u064F\u0643\u0652\u0631\u064B\u0627 \u062C\u064E\u0632\u0650\u064A\u0644\u064B\u0627\u060C \u0625\u0650\u0644\u064E\u0649 \u0627\u0644\u0644\u0650\u0651\u0642\u064E\u0627\u0621\u0650.", "Fusha Hangat", 15, 'Indah sekali! Doa terima kasih yang ramah dan salam perpisahan "\u0625\u0650\u0644\u064E\u0649 \u0627\u0644\u0644\u0650\u0651\u0642\u064E\u0627\u0621\u0650".', "\u0641\u0650\u064A \u0623\u064E\u0645\u064E\u0627\u0646\u0650 \u0627\u0644\u0644\u064E\u0651\u0647\u0650\u060C \u0646\u064E\u0633\u0652\u0639\u064E\u062F\u064F \u0628\u0650\u0632\u0650\u064A\u064E\u0627\u0631\u064E\u062A\u0650\u0643\u064E \u062F\u064E\u0627\u0626\u0650\u0645\u064B\u0627!", "Semoga dalam lindungan Allah, kami senang dikunjungi lagi!"],
              ["Terima Kasih", "\u0634\u064F\u0643\u0652\u0631\u064B\u0627\u060C \u0645\u064E\u0639\u064E \u0627\u0644\u0633\u064E\u0651\u0644\u064E\u0627\u0645\u064E\u0629\u0650.", "Biasa", 6, "Sopan dan benar.", "\u0645\u064E\u0639\u064E \u0627\u0644\u0633\u064E\u0651\u0644\u064E\u0627\u0645\u064E\u0629\u0650.", "Sampai jumpa."],
              ["Meremehkan", "\u0645\u064E\u0627 \u0641\u064E\u0627\u0626\u0650\u062F\u064E\u0629\u064F \u0647\u064E\u0630\u0650\u0647\u0650 \u0627\u0644\u0652\u0648\u064E\u0631\u064E\u0642\u064E\u0629\u0650\u061F", "Tidak berterima kasih", -20, "Menolak niat baik penjual dengan sinis sangat tidak pantas.", "\u0645\u064E\u0639\u0652\u0630\u0650\u0631\u064E\u0629\u064B \u064A\u064E\u0627 \u0633\u064E\u064A\u0650\u0651\u062F\u0650\u064A.", "Maaf ya Pak."]
            ]
          }
        ]
      )
    ],
    fr: [
      makeMultiStepRoleplay(
        "fr_cafe",
        "Accueil & Bureau \xE0 Paris (DELF)",
        "\u{1F4AC} PARIS",
        "R\xE9ception d\u2019entreprise \xE0 Paris",
        [
          {
            speakerName: "Responsable (Mme Laurent)",
            jp: "Bonjour ! Vous avez rendez-vous avec la direction cet apr\xE8s-midi ?",
            romaji: "DELF B1 \u2022 Vouvoiement",
            id: "Selamat siang! Apakah Anda punya janji temu dengan direksi siang ini?",
            opts: [
              ["Poli (Vous + Conditionnel)", "Bonjour Madame ! Oui tout \xE0 fait, j\u2019ai rendez-vous \xE0 quatorze heures. Pourriez-vous m\u2019indiquer la salle ?", "DELF Politesse", 15, 'Parfait ! "Pourriez-vous..." (Conditionnel de politesse) est la norme en France.', "Bien s\xFBr ! C\u2019est au deuxi\xE8me \xE9tage, juste \xE0 droite.", "Tentu! Di lantai dua, tepat di sebelah kanan."],
              ["Correct mais Sec", "Oui, \xE0 14h.", "Court", 5, 'En fran\xE7ais, commencez toujours par "Bonjour Madame/Monsieur".', "Tr\xE8s bien, montez au deuxi\xE8me \xE9tage.", "Baik, silakan naik ke lantai dua."],
              ["Trop familier (Tu)", "Salut ! Ouais c\u2019est o\xF9 la salle ?", "Familier", -20, 'Jangan gunakan "tu / ouais / salut" kepada staf/atasan resmi di Prancis.', "Merci d\u2019utiliser le vouvoiement dans ce b\xE2timent.", "Harap gunakan kata sapaan sopan vous di gedung ini."]
            ]
          },
          {
            speakerName: "Responsable (Mme Laurent)",
            jp: "Souhaitez-vous un caf\xE9 ou un verre d\u2019eau pendant que j\u2019annonce votre arriv\xE9e ?",
            romaji: "Hospitalit\xE9 au bureau",
            id: "Apakah Anda ingin kopi atau segelas air sementara saya kabarkan kedatangan Anda?",
            opts: [
              ["Formule \xC9l\xE9gante", "C\u2019est tr\xE8s aimable \xE0 vous, Madame. Je prendrai volontiers un verre d\u2019eau, merci beaucoup !", "DELF B2", 15, 'Tr\xE8s \xE9l\xE9gant ! "C\u2019est tr\xE8s aimable \xE0 vous" + "volontiers" menunjukkan sopan santun tinggi.', "Voici votre verre d\u2019eau. Le directeur va vous recevoir tout de suite.", "Ini segelas air Anda. Direktur akan segera menemui Anda."],
              ["Simple", "Non merci.", "Neutre", 6, 'Sopan dan jelas; menambahkan "c\u2019est gentil" membuatnya lebih hangat.', "Tr\xE8s bien, veuillez patienter ici.", "Baik, silakan tunggu di sini."],
              ["Grossier", "D\xE9p\xEAche-toi plut\xF4t d\u2019appeler le patron.", "Impoli", -20, 'Menyuruh resepsionis dengan kata kasar "d\xE9p\xEAche-toi" tidak dapat diterima.', "Un peu de patience, s\u2019il vous pla\xEEt.", "Harap bersabar sedikit, ya."]
            ]
          },
          {
            speakerName: "Responsable (Mme Laurent)",
            jp: "Voici votre badge visiteur. N\u2019h\xE9sitez pas si vous avez besoin d\u2019aide !",
            romaji: "Cl\xF4ture courtoise",
            id: "Ini kartu tanda tamu Anda. Jangan ragu jika butuh bantuan!",
            opts: [
              ["Remerciement Complet", "Je vous remercie infiniment pour votre accueil, Madame. Bonne fin de journ\xE9e !", "Politesse C1", 15, "Parfait ! Apresiasi jelas beserta ucapan salam penutup yang hangat.", "Merci \xE0 vous, bon entretien !", "Terima kasih kembali, semoga pertemuan Anda sukses!"],
              ["Bref", "Merci, au revoir.", "Court", 6, "Baik dan sopan.", "Au revoir !", "Sampai jumpa!"],
              ["Indiff\xE9rent", "Ouais, c\u2019est bon.", "Familier", -20, "Terlalu kasual untuk suasana kantor resmi di Prancis.", "Bonne journ\xE9e.", "Selamat siang."]
            ]
          }
        ]
      ),
      makeMultiStepRoleplay(
        "fr_boulangerie",
        "\xC0 la Boulangerie & Caf\xE9 (DELF A2/B1)",
        "\u{1F950} LYON",
        "Boulangerie Artisanale \xE0 Lyon",
        [
          {
            speakerName: "Boulang\xE8re",
            jp: "Bonjour Monsieur/Madame ! Qu\u2019est-ce qui vous ferait plaisir ce matin ?",
            romaji: "Service en boulangerie",
            id: "Selamat pagi! Apa yang ingin Anda pesan pagi ini?",
            opts: [
              ["Conditionnel Poli", "Bonjour Madame ! Je voudrais deux croissants au beurre et une baguette tradition, s\u2019il vous pla\xEEt.", "Je voudrais", 15, 'Excellent ! Selalu pakai "Bonjour" + "Je voudrais..." + "s\u2019il vous pla\xEEt" di toko roti Prancis.', "Tout de suite ! Ils sortent juste du four.", "Segera! Itu baru saja keluar dari oven."],
              ["Direct sans Conditionnel", "Donnez-moi un croissant.", "Direct", 5, 'Di Prancis "Donnez-moi" terdengar terlalu memerintah; ganti dengan "Je voudrais".', "Voil\xE0, autre chose ?", "Ini dia, ada lagi?"],
              ['Oublier "Bonjour"', "Un pain vite !", "Tr\xE8s impoli", -20, 'Masuk toko di Prancis tanpa mengucap "Bonjour" dianggap sangat tidak sopan.', "On dit d\u2019abord bonjour ici !", "Di sini kita selalu menyapa Bonjour lebih dulu!"]
            ]
          },
          {
            speakerName: "Boulang\xE8re",
            jp: "Et avec ceci ? Vous d\xE9sirez prendre un caf\xE9 sur place ou \xE0 emporter ?",
            romaji: "Choix de commande",
            id: "Ada tambahan lagi? Ingin kopi minum di tempat atau dibawa pulang?",
            opts: [
              ["Pr\xE9cis & Poli", "Un caf\xE9 allong\xE9 \xE0 emporter, s\u2019il vous pla\xEEt. Puis-je payer par carte bancaire ?", "Naturel B1", 15, 'Mantap! "\xE0 emporter" dan "puis-je payer par carte" sangat praktis dan sopan.', "Bien s\xFBr ! \xC7a fera six euros cinquante.", "Tentu! Totalnya enam euro lima puluh sen."],
              ["Court", "\xC0 emporter, merci.", "Simple", 6, "Jelas dan sopan.", "D\u2019accord, six euros cinquante.", "Baik, enam euro lima puluh."],
              ["Impatient", "Juste mon caf\xE9, pas de questions.", "Brusque", -20, "Menjawab ketus merusak interaksi hangat di kafe lokal.", "Voici votre commande.", "Ini pesanan Anda."]
            ]
          },
          {
            speakerName: "Boulang\xE8re",
            jp: "Voil\xE0 votre sac et votre monnaie. Bonne journ\xE9e !",
            romaji: "Au revoir chaleureux",
            id: "Ini tas dan kembalian Anda. Semoga harinya menyenangkan!",
            opts: [
              ["Chaleureux", "Merci beaucoup, bonne journ\xE9e \xE0 vous aussi ! Au revoir Madame !", "Courtois", 15, 'Sempurna! Membalas ucapan "bonne journ\xE9e \xE0 vous aussi" khas Prancis.', "\xC0 bient\xF4t !", "Sampai jumpa lagi!"],
              ["Bref", "Merci, salut.", "Informel", 6, 'Lebih cocok memakai "Au revoir" kepada pemilik toko yang belum akrab.', "Au revoir.", "Sampai jumpa."],
              ["Silencieux", "C\u2019est cher.", "D\xE9sagr\xE9able", -20, "Menggerutu tanpa terima kasih tidak pantas.", "Bonne journ\xE9e quand m\xEAme.", "Semoga harinya tetap baik."]
            ]
          }
        ]
      )
    ]
  };
  function getRoleplayScenarios(studyLang) {
    if (studyLang === "ja") return SSW_SCENARIOS;
    return NON_JA_ROLEPLAY[studyLang] || SSW_SCENARIOS;
  }
  var RADICAL_BUILD_PUZZLES = [
    { kanji: "\u661F", radicals: ["\u65E5", "\u751F"], meaningId: "bintang (hoshi)", reading: "\u30BB\u30A4 / \u307B\u3057", distractors: ["\u6708", "\u6728", "\u53E3", "\u706B"] },
    { kanji: "\u7537", radicals: ["\u7530", "\u529B"], meaningId: "pria (otoko)", reading: "\u30C0\u30F3 / \u304A\u3068\u3053", distractors: ["\u5973", "\u5C71", "\u5FC3", "\u624B"] },
    { kanji: "\u708E", radicals: ["\u706B", "\u706B"], meaningId: "kobaran api (honoo)", reading: "\u30A8\u30F3 / \u307B\u306E\u304A", distractors: ["\u6C34", "\u6728", "\u571F", "\u91D1"] },
    { kanji: "\u68EE", radicals: ["\u6728", "\u6797"], meaningId: "hutan lebat (mori)", reading: "\u30B7\u30F3 / \u3082\u308A", distractors: ["\u706B", "\u5C71", "\u7530", "\u77F3"] },
    { kanji: "\u4F11", radicals: ["\u4EBB", "\u6728"], meaningId: "istirahat (yasumu)", reading: "\u30AD\u30E5\u30A6 / \u3084\u3059\u3080", distractors: ["\u65E5", "\u6708", "\u706B", "\u7530"] },
    { kanji: "\u8A71", radicals: ["\u8A00", "\u820C"], meaningId: "berbicara (hanasu)", reading: "\u30EF / \u306F\u306A\u3059", distractors: ["\u76EE", "\u8033", "\u624B", "\u8DB3"] },
    { kanji: "\u9593", radicals: ["\u9580", "\u65E5"], meaningId: "antara / waktu (aida)", reading: "\u30AB\u30F3 / \u3042\u3044\u3060", distractors: ["\u6728", "\u6708", "\u6C34", "\u706B"] },
    { kanji: "\u805E", radicals: ["\u9580", "\u8033"], meaningId: "mendengar (kiku)", reading: "\u30D6\u30F3 / \u304D\u304F", distractors: ["\u76EE", "\u53E3", "\u624B", "\u65E5"] },
    { kanji: "\u554F", radicals: ["\u9580", "\u53E3"], meaningId: "pertanyaan (tou)", reading: "\u30E2\u30F3 / \u3068\u3046", distractors: ["\u8033", "\u76EE", "\u7530", "\u6728"] },
    { kanji: "\u540D", radicals: ["\u5915", "\u53E3"], meaningId: "nama (na)", reading: "\u30E1\u30A4 / \u306A", distractors: ["\u65E5", "\u6708", "\u8033", "\u624B"] },
    { kanji: "\u601D", radicals: ["\u7530", "\u5FC3"], meaningId: "berpikir (omou)", reading: "\u30B7 / \u304A\u3082\u3046", distractors: ["\u53E3", "\u529B", "\u8033", "\u706B"] },
    { kanji: "\u5B89", radicals: ["\u5B80", "\u5973"], meaningId: "murah / tenang (yasui)", reading: "\u30A2\u30F3 / \u3084\u3059\u3044", distractors: ["\u7537", "\u5B50", "\u6728", "\u7530"] },
    { kanji: "\u6642", radicals: ["\u65E5", "\u5BFA"], meaningId: "waktu / jam (toki)", reading: "\u30B8 / \u3068\u304D", distractors: ["\u6708", "\u9580", "\u6728", "\u706B"] },
    { kanji: "\u8A9E", radicals: ["\u8A00", "\u543E"], meaningId: "bahasa / kata (kataru)", reading: "\u30B4 / \u304B\u305F\u308B", distractors: ["\u820C", "\u5FC3", "\u5C71", "\u5DDD"] },
    { kanji: "\u8AAD", radicals: ["\u8A00", "\u58F2"], meaningId: "membaca (yomu)", reading: "\u30C9\u30AF / \u3088\u3080", distractors: ["\u8033", "\u76EE", "\u7530", "\u706B"] },
    { kanji: "\u7B54", radicals: ["\u2EAE", "\u5408"], meaningId: "jawaban (kotae)", reading: "\u30C8\u30A6 / \u3053\u305F\u3048", distractors: ["\u8A00", "\u9580", "\u5FC3", "\u6C34"] }
  ];
  function renderMechaZukanCatalog(gridEl, characters, filterEl, query, defeatedIds, onSpeakWord, onSelectFighter, lang = "id") {
    const safe = normalizeLanguage(lang);
    const safeQuery = query.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
    const pickTxt = { id: "Pakai", en: "Select", nl: "Kies", zh: "\u51FA\u6218", de: "W\xE4hlen" };
    const emptyTxt = {
      id: `Tidak ada Chibi Mecha yang cocok dengan "${safeQuery}".`,
      en: `No Chibi Mecha matches "${safeQuery}".`,
      nl: `Geen Chibi Mecha gevonden voor "${safeQuery}".`,
      zh: `\u6CA1\u6709\u627E\u5230\u5339\u914D "${safeQuery}" \u7684Q\u7248\u673A\u7532\u3002`,
      de: `Kein Chibi-Mecha passend zu "${safeQuery}".`
    };
    const q = query.trim().toLowerCase();
    const filtered = characters.map((ch, index) => ({ ch, index })).filter(({ ch }) => filterEl === "all" || ch.element === filterEl).filter(({ ch }) => {
      if (!q) return true;
      return ch.name.toLowerCase().includes(q) || ch.name_jp.toLowerCase().includes(q) || ch.title.toLowerCase().includes(q) || ch.specialty.toLowerCase().includes(q);
    });
    if (filtered.length === 0) {
      gridEl.innerHTML = `<div class="zukan-empty">${emptyTxt[safe]}</div>`;
      return;
    }
    gridEl.innerHTML = filtered.map(({ ch, index }) => {
      const serial = `MS-${String(index + 1).padStart(3, "0")}`;
      const col = ELEMENT_COLORS[ch.element];
      const portrait = getCharacterPortraitUrl(ch);
      const isCleared = defeatedIds.includes(ch.id);
      const trait = safe === "id" ? ch.description_id || `${ch.title} (${ch.hp} HP \u2022 ATK ${ch.atk})` : ch.description || `${ch.title} \u2022 ${ch.hp} HP \u2022 ATK ${ch.atk}`;
      const sigSkill = ch.skills?.[ch.skills.length - 1] || ch.skills?.[0];
      const sigLabel = sigSkill?.name || ch.name_jp;
      const sigSpeak = ch.name_jp;
      return `
        <article class="zukan-card" style="--el-accent:${col};">
          <div class="zukan-card__head">
            <span class="zukan-card__serial">${serial}</span>
            <span class="zukan-card__tag" style="background:${col}22;border-color:${col};">${ch.element.toUpperCase()}</span>
          </div>
          <div class="zukan-card__portrait">
            <img src="${portrait}" alt="${ch.name}" loading="lazy">
          </div>
          <div class="zukan-card__name">${ch.name_jp} (${ch.name})</div>
          <div class="zukan-card__sub">${ch.title} \u2022 ${ch.specialty.toUpperCase()}</div>
          <div class="zukan-card__trait">${trait}</div>
          <div class="zukan-card__foot">
            <button type="button" class="zukan-btn-speak" data-zspeak="${sigSpeak}">\u{1F50A} ${sigLabel}</button>
            <button type="button" class="zukan-btn-pick" data-zpick="${index}">${isCleared ? `\u2605 ${pickTxt[safe]}` : pickTxt[safe]}</button>
          </div>
        </article>`;
    }).join("");
    gridEl.querySelectorAll("[data-zspeak]").forEach((btn) => {
      btn.addEventListener("click", (e) => {
        e.stopPropagation();
        const txt = btn.dataset.zspeak || "";
        if (txt) onSpeakWord(txt);
      });
    });
    gridEl.querySelectorAll("[data-zpick]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const idx = Number(btn.dataset.zpick);
        if (Number.isFinite(idx)) onSelectFighter(idx);
      });
    });
  }

  // src/multilang_bank.ts
  var LOCALIZED_SKILL_LABELS = {
    ja: {
      physical: "Latih Kana",
      defense: "Tangkis Kata",
      special: "Uji Kanji",
      ultimate: "Tes JLPT",
      move_advance: { label: "Maju (\u524D)", desc: "+25% Melee" },
      move_retreat: { label: "Mundur (\u5F8C)", desc: "Guard +60 HP" },
      move_focus: { label: "Fokus (\u96C6)", desc: "+35% Next" }
    },
    ko: {
      physical: "Hangul Dasar",
      defense: "Tangkis Kata",
      special: "Pola TOPIK",
      ultimate: "Tes TOPIK",
      move_advance: { label: "Maju (\uC55E)", desc: "+25% Melee" },
      move_retreat: { label: "Mundur (\uB4A4)", desc: "Guard +60 HP" },
      move_focus: { label: "Fokus (\uC9D1)", desc: "+35% Next" }
    },
    zh: {
      physical: "Pinyin Dasar",
      defense: "Tangkis Nada",
      special: "Uji Hanzi",
      ultimate: "Tes HSK",
      move_advance: { label: "Maju (\u8FDB)", desc: "+25% Melee" },
      move_retreat: { label: "Mundur (\u9000)", desc: "Guard +60 HP" },
      move_focus: { label: "Fokus (\u4E13)", desc: "+35% Next" }
    },
    en: {
      physical: "Vocab Hit",
      defense: "Parry Guard",
      special: "Grammar Uji",
      ultimate: "TOEIC Test",
      move_advance: { label: "Advance", desc: "+25% Melee" },
      move_retreat: { label: "Retreat", desc: "Guard +60 HP" },
      move_focus: { label: "Focus", desc: "+35% Next" }
    },
    id: {
      physical: "Kosakata",
      defense: "Tangkis Baku",
      special: "Tata Bahasa",
      ultimate: "Uji BIPA",
      move_advance: { label: "Maju", desc: "+25% Melee" },
      move_retreat: { label: "Mundur", desc: "Guard +60 HP" },
      move_focus: { label: "Fokus", desc: "+35% Next" }
    },
    de: {
      physical: "Wort-Schlag",
      defense: "Abwehr",
      special: "Kasus-Test",
      ultimate: "Goethe Test",
      move_advance: { label: "Vorw\xE4rts", desc: "+25% Melee" },
      move_retreat: { label: "Zur\xFCck", desc: "Guard +60 HP" },
      move_focus: { label: "Fokus", desc: "+35% Next" }
    },
    nl: {
      physical: "Woord-Slag",
      defense: "Verweer",
      special: "Grammatica",
      ultimate: "NT2 Toets",
      move_advance: { label: "Vooruit", desc: "+25% Melee" },
      move_retreat: { label: "Terug", desc: "Guard +60 HP" },
      move_focus: { label: "Focus", desc: "+35% Next" }
    },
    ar: {
      physical: "Mufradat",
      defense: "Difa\u2019 Dasar",
      special: "Uji Nahwu",
      ultimate: "Tes APT",
      move_advance: { label: "Taqaddum", desc: "+25% Melee" },
      move_retreat: { label: "Taraju\u2019", desc: "Guard +60 HP" },
      move_focus: { label: "Tarkiz", desc: "+35% Next" }
    },
    fr: {
      physical: "Lexique Hit",
      defense: "D\xE9fense",
      special: "Grammaire",
      ultimate: "Test DELF",
      move_advance: { label: "Avancer", desc: "+25% Melee" },
      move_retreat: { label: "Reculer", desc: "Guard +60 HP" },
      move_focus: { label: "Focus", desc: "+35% Next" }
    }
  };
  function getLocalizedSkillCopy(studyLang) {
    return LOCALIZED_SKILL_LABELS[studyLang] || LOCALIZED_SKILL_LABELS.ja;
  }
  var STUDY_LANGUAGES = [
    { code: "ja", native: "\u65E5\u672C\u8A9E", nameId: "Bahasa Jepang", nameEn: "Japanese", examStandard: "JLPT N5\u2013N1 \u2022 JFT-Basic", speechLang: "ja-JP", sampleChar: "\u3042", accent: "#FF5C77" },
    { code: "ko", native: "\uD55C\uAD6D\uC5B4", nameId: "Bahasa Korea", nameEn: "Korean", examStandard: "TOPIK I & II (Lv.1\u20136)", speechLang: "ko-KR", sampleChar: "\uD55C", accent: "#5CA4FF" },
    { code: "zh", native: "\u4E2D\u6587", nameId: "Bahasa Mandarin", nameEn: "Chinese", examStandard: "HSK 1\u20136", speechLang: "zh-CN", sampleChar: "\u6C49", accent: "#FF8A4C" },
    { code: "en", native: "English", nameId: "Bahasa Inggris", nameEn: "English", examStandard: "CEFR A1\u2013C2 \u2022 TOEIC", speechLang: "en-US", sampleChar: "Aa", accent: "#38D9A9" },
    { code: "id", native: "Bahasa Indonesia", nameId: "Bahasa Indonesia", nameEn: "Indonesian", examStandard: "BIPA 1\u20136 \u2022 UKBI", speechLang: "id-ID", sampleChar: "BI", accent: "#E11D48" },
    { code: "de", native: "Deutsch", nameId: "Bahasa Jerman", nameEn: "German", examStandard: "Goethe-Zertifikat A1\u2013C2", speechLang: "de-DE", sampleChar: "\xC4\xE4", accent: "#F59E0B" },
    { code: "nl", native: "Nederlands", nameId: "Bahasa Belanda", nameEn: "Dutch", examStandard: "CNaVT \u2022 NT2 A1\u2013C2", speechLang: "nl-NL", sampleChar: "IJ", accent: "#FB923C" },
    { code: "ar", native: "\u0627\u0644\u0639\u0631\u0628\u064A\u0629", nameId: "Bahasa Arab", nameEn: "Arabic", examStandard: "APT \u2022 CEFR A1\u2013C2", speechLang: "ar-SA", sampleChar: "\u0639", accent: "#10B981" },
    { code: "fr", native: "Fran\xE7ais", nameId: "Bahasa Prancis", nameEn: "French", examStandard: "DELF / DALF A1\u2013C2", speechLang: "fr-FR", sampleChar: "\xC9\xE9", accent: "#8E6CEF" }
  ];
  function normalizeStudyLanguage(raw) {
    const valid = ["ja", "en", "id", "ko", "de", "nl", "ar", "fr", "zh"];
    return valid.includes(raw) ? raw : "ja";
  }
  function getStudyLanguageMeta(code) {
    return STUDY_LANGUAGES.find((l) => l.code === code) || STUDY_LANGUAGES[0];
  }
  function hydrate(prefix, rows) {
    return rows.map((r, i) => ({
      id: `${prefix}_${i + 1}`,
      prompt: r[0],
      reading: r[1],
      question: r[2],
      answer: r[3],
      distractors: [r[4], r[5], r[6]],
      meaning_id: r[7],
      meaning_en: r[8],
      example: r[9],
      explanation: r[10],
      level: r[11],
      section: r[12],
      examTag: r[13],
      speakText: r[0].replace(/\[.*?\]|\(\s*＿＿\s*\)|＿+/g, r[3]).trim()
    }));
  }
  var KO_ROWS = [
    ["\uC548\uB155\uD558\uC138\uC694", "annyeonghaseyo", "Pilih arti salam formal standar Korea:", "Halo / Apa kabar (sopan)", "Selamat tidur", "Terima kasih", "Sampai jumpa", "halo (sopan)", "hello (polite)", "\uC548\uB155\uD558\uC138\uC694, \uC800\uB294 \uBBFC\uC218\uC785\uB2C8\uB2E4.", "\uC694 (yo) dipakai untuk salam sopan sehari-hari.", 1, "vocab", "TOPIK I Lv.1"],
    ["\uAC10\uC0AC\uD569\uB2C8\uB2E4", "gamsahamnida", "Arti ungkapan formal berakhiran -\u3142\uB2C8\uB2E4 ini?", "Terima kasih banyak", "Mohon maaf", "Permisi", "Tidak masalah", "terima kasih (formal)", "thank you (formal)", "\uB3C4\uC640\uC8FC\uC154\uC11C \uAC10\uC0AC\uD569\uB2C8\uB2E4.", "-\u3142\uB2C8\uB2E4/-\uC2B5\uB2C8\uB2E4 adalah akhiran sangat formal (\uACA9\uC2DD\uCCB4).", 1, "vocab", "TOPIK I Lv.1"],
    ["\uD559\uAD50\uC5D0 ( \uFF3F\uFF3F )", "hakgyo-e ...", "Pilih kata kerja pergi yang tepat dalam bentuk -\uC544/\uC5B4\uC694:", "\uAC00\uC694", "\uC640\uC694", "\uC790\uC694", "\uBA39\uC5B4\uC694", "pergi ke sekolah", "go to school", "\uB9E4\uC77C \uC544\uCE68 \uD559\uAD50\uC5D0 \uAC00\uC694.", "\uAC00\uB2E4 + \uC544\uC694 berubah menjadi \uAC00\uC694.", 1, "grammar", "TOPIK I Lv.1"],
    ["\uC774\uAC83\uC740 \uCC45( \uFF3F\uFF3F )", "igeoseun chaek...", 'Pilih kopula formal "adalah buku" (akhiran konsonan):', "\uC785\uB2C8\uB2E4", "\uC785\uB2C8\uAE4C", "\uC608\uC694", "\uC774\uC5D0\uC694\uAC00", "ini adalah buku", "this is a book", "\uC774\uAC83\uC740 \uD55C\uAD6D\uC5B4 \uCC45\uC785\uB2C8\uB2E4.", "Kata benda + \uC785\uB2C8\uB2E4 menyatakan kalimat berita formal.", 1, "grammar", "TOPIK I Lv.1"],
    ["\uC800\uB294 \uD559\uC0DD( \uFF3F\uFF3F ) \uD55C\uAD6D\uC5B4\uB97C \uBC30\uC6CC\uC694", "jeoneun haksaeng...", "Partikel subjek / penanda topik setelah vokal vs konsonan (\uD559\uC0DD = akhiran \u3131):", "\uC774\uACE0 / \uC774\uB77C\uC11C", "\uC740", "\uAC00", "\uB97C", "saya mahasiswa", "I am a student", "\uC800\uB294 \uD559\uC0DD\uC774\uC5D0\uC694.", '\uC774/\uAC00 atau \uC740/\uB294? Gunakan \uC740/\uB294 pada topik, pada frasa "adalah... dan" memakai -\uC774\uACE0.', 1, "grammar", "TOPIK I Lv.1"],
    ["\uC0AC\uACFC\uB97C ( \uFF3F\uFF3F )", "sagwa-reul ...", "Pilih kata kerja makan bentuk sopan:", "\uBA39\uC5B4\uC694", "\uB9C8\uC154\uC694", "\uC77D\uC5B4\uC694", "\uC785\uC5B4\uC694", "makan apel", "eat an apple", "\uC544\uCE68\uB9C8\uB2E4 \uC0AC\uACFC\uB97C \uBA39\uC5B4\uC694.", "\uBA39\uB2E4 bervokal \uC5B4, maka + \uC5B4\uC694 = \uBA39\uC5B4\uC694.", 1, "vocab", "TOPIK I Lv.1"],
    ["\uB3C4\uC11C\uAD00( \uFF3F\uFF3F ) \uACF5\uBD80\uD574\uC694", "doseogwan... gongbuhaeyo", "Partikel tempat dilakukannya suatu aksi aktif:", "\uC5D0\uC11C", "\uC5D0", "\uC73C\uB85C", "\uBD80\uD130", "belajar di perpustakaan", "study at the library", "\uC8FC\uB9D0\uC5D0\uB294 \uB3C4\uC11C\uAD00\uC5D0\uC11C \uACF5\uBD80\uD574\uC694.", "\uC5D0\uC11C menandai lokasi berlangsungnya aktivitas.", 1, "grammar", "TOPIK I Lv.1"],
    ["\u3131 + \u314F", "g + a", "Hasil gabungan huruf konsonan \u3131 dan vokal \u314F dalam Hangul:", "\uAC00", "\uB098", "\uB2E4", "\uCE74", "suku kata ga", "syllable ga", "\uAC00\uBC29 (tas)", "\u3131 = g/k, \u314F = a -> \uAC00 (ga).", 1, "script", "TOPIK Hangul"],
    ["\u314E + \u314F + \u3134", "h + a + n", "Hasil gabungan huruf konsonan \u314E, vokal \u314F, dan batchim \u3134:", "\uD55C", "\uAC04", "\uB09C", "\uC0B0", "suku kata han", "syllable han", "\uD55C\uAD6D\uC5B4 (Bahasa Korea)", "\u314E (h) + \u314F (a) + \u3134 (n) = \uD55C (han).", 1, "script", "TOPIK Hangul"],
    ["\uC9C0\uD558\uCCA0", "jihacheol", "Apa arti kata transportasi perkotaan ini?", "Kereta bawah tanah", "Bus kota", "Pesawat terbang", "Kapal feri", "kereta bawah tanah", "subway", "\uC9C0\uD558\uCCA0\uC744 \uD0C0\uACE0 \uD68C\uC0AC\uC5D0 \uAC00\uC694.", "\uC9C0\uD558 (bawah tanah) + \uCCA0 (besi/rel).", 1, "vocab", "TOPIK I Lv.2"],
    ["\uC2DC\uAC04\uC774 \uC5C6\uC5B4\uC11C \uD0DD\uC2DC\uB97C ( \uFF3F\uFF3F )", "sigani eopseoseo taeksireul...", 'Lengkapi kalimat masa lampau "-\uC544/\uC5C8\uC5B4\uC6A9":', "\uD0D4\uC5B4\uC694", "\uD0C0\uC694", "\uD0C8 \uAC70\uC608\uC694", "\uD0C0\uACE0 \uC788\uC5B4\uC694", "naik taksi karena tidak ada waktu", "took a taxi due to no time", "\uB2A6\uC5B4\uC11C \uD0DD\uC2DC\uB97C \uD0D4\uC5B4\uC694.", "-\uC544/\uC5B4\uC11C (sebab) berpasangan dengan bentuk lampau \uD0D4\uC5B4\uC694.", 2, "grammar", "TOPIK I Lv.2"],
    ["\uC8FC\uB9D0\uC5D0 \uC601\uD654\uB97C ( \uFF3F\uFF3F ) \uCE5C\uAD6C\uB97C \uB9CC\uB0AC\uC5B4\uC694", "jumare yeonghwareul...", 'Pilih penghubung "menonton film lalu bertemu teman" (urutan aksi):', "\uBCF4\uACE0", "\uBCF4\uB7EC", "\uBCF4\uC9C0\uB9CC", "\uBCF4\uAC70\uB098", "menonton lalu bertemu", "watched and then met", "\uC601\uD654\uB97C \uBCF4\uACE0 \uC800\uB141\uC744 \uBA39\uC5C8\uC5B4\uC694.", "-\uACE0 menghubungkan dua tindakan berurutan.", 2, "grammar", "TOPIK I Lv.2"],
    ["\uB0B4\uC77C \uBE44\uAC00 \uC62C \uAC83 ( \uFF3F\uFF3F )", "naeil biga ol geot...", 'Ekspresi dugaan masa depan ("Sepertinya besok turun hujan"):', "\uAC19\uC544\uC694", "\uC788\uC5B4\uC694", "\uD574\uC694", "\uB3FC\uC694", "sepertinya akan hujan", "looks like it will rain", "\uAD6C\uB984\uC774 \uB9CE\uC544\uC11C \uBE44\uAC00 \uC62C \uAC83 \uAC19\uC544\uC694.", "-(\uC73C)\u3139 \uAC83 \uAC19\uB2E4 menyatakan perkiraan/dugaan.", 2, "grammar", "TOPIK II Lv.3"],
    ["\uD68C\uC758\uC5D0 ( \uFF3F\uFF3F ) \uC11C\uB958\uB97C \uBBF8\uB9AC \uC900\uBE44\uD588\uC2B5\uB2C8\uB2E4", "hoeuie ... seoryureul...", 'Pilih penghubung maksud/tujuan "untuk menghadiri rapat":', "\uCC38\uC11D\uD558\uB824\uACE0", "\uCC38\uC11D\uD574\uC11C", "\uCC38\uC11D\uD574\uB3C4", "\uCC38\uC11D\uD558\uB4E0\uC9C0", "berniat menghadiri rapat", "in order to attend the meeting", "\uCD9C\uAD6D\uD558\uB824\uACE0 \uBE44\uC790\uB97C \uC2E0\uCCAD\uD588\uC5B4\uC694.", "-(\uC73C)\uB824\uACE0 menyatakan maksud/tujuan pelaku.", 2, "grammar", "TOPIK II Lv.3"],
    ["\uC57D\uC18D \uC2DC\uAC04\uC744 ( \uFF3F\uFF3F ) \uBABB\uD574\uC11C \uC8C4\uC1A1\uD569\uB2C8\uB2E4", "yaksok siganeul...", 'Kolokasi TOPIK untuk "menepati janji / waktu":', "\uC9C0\uD0A4\uC9C0", "\uBC84\uB9AC\uC9C0", "\uC783\uC9C0", "\uD480\uC9C0", "menepati waktu janji", "keep an appointment", "\uC2DC\uAC04 \uC57D\uC18D\uC744 \uAF2D \uC9C0\uCF1C \uC8FC\uC138\uC694.", "\uC2DC\uAC04\uC744 \uC9C0\uD0A4\uB2E4 = menepati waktu.", 2, "vocab", "TOPIK II Lv.3"],
    ["\uD55C\uAD6D \uC0DD\uD65C\uC5D0 ( \uFF3F\uFF3F ) \uC5B4\uB824\uC6E0\uC9C0\uB9CC \uC9C0\uAE08\uC740 \uAD1C\uCC2E\uC544\uC694", "hanguk saenghware...", 'Pilih kosakata "beradaptasi":', "\uC801\uC751\uD558\uAE30\uAC00", "\uD3EC\uAE30\uD558\uAE30\uAC00", "\uAC70\uC808\uD558\uAE30\uAC00", "\uC5F0\uAE30\uD558\uAE30\uAC00", "beradaptasi dengan kehidupan Korea", "adapting to life in Korea", "\uC0C8\uB85C\uC6B4 \uD658\uACBD\uC5D0 \uBE68\uB9AC \uC801\uC751\uD588\uC5B4\uC694.", "\uC801\uC751\uD558\uB2E4 = beradaptasi.", 2, "vocab", "TOPIK II Lv.4"],
    ["\uBE44\uAC00 \uC624\uB294\uB370( \uFF3F\uFF3F ) \uB4F1\uC0B0\uC744 \uAC14\uC5B4\uC694", "biga oneunde...", 'Akhiran kontras "Meskipun hujan tetap pergi mendaki":', "\uB3C4", "\uC11C", "\uBA74", "\uAE4C", "meskipun hujan tetap...", "even though it rained...", "\uBC14\uC05C\uB370\uB3C4 \uB3C4\uC640\uC8FC\uC154\uC11C \uAC10\uC0AC\uD574\uC694.", "-\uB294\uB370\uB3C4 menyatakan pertentangan kuat (meskipun).", 3, "grammar", "TOPIK II Lv.4"],
    ["\uACBD\uC81C\uAC00 ( \uFF3F\uFF3F ) \uC77C\uC790\uB9AC\uAC00 \uB298\uC5B4\uB098\uACE0 \uC788\uC2B5\uB2C8\uB2E4", "gyeongjega...", 'Hubungan proporsional "Seiring ekonomi membaik, lapangan kerja bertambah":', "\uBC1C\uC804\uD568\uC5D0 \uB530\uB77C", "\uBC1C\uC804\uD560 \uBFD0 \uC544\uB2C8\uB77C", "\uBC1C\uC804\uD558\uB294 \uBC14\uB78C\uC5D0", "\uBC1C\uC804\uD560 \uBED4\uD574\uC11C", "seiring berkembangnya ekonomi", "as the economy develops", "\uAE30\uC220\uC774 \uBC1C\uB2EC\uD568\uC5D0 \uB530\uB77C \uC0DD\uD65C\uC774 \uD3B8\uD574\uC84C\uC5B4\uC694.", "-(\uC73C)\u3141\uC5D0 \uB530\uB77C = seiring dengan / sesuai perubahan.", 3, "grammar", "TOPIK II Lv.5"],
    ["\uC120\uC0DD\uB2D8\uAED8\uC11C \uD559\uC0DD\uB4E4\uC5D0\uAC8C \uB9D0\uC500\uC744 ( \uFF3F\uFF3F )", "seonsaengnimkkeseo...", 'Bentuk honorifik (\uB192\uC784\uB9D0) dari kata kerja "berkata / berbicara":', "\uD558\uC168\uC2B5\uB2C8\uB2E4", "\uBB3C\uC5C8\uC2B5\uB2C8\uB2E4", "\uB4E4\uC5C8\uC2B5\uB2C8\uB2E4", "\uC8FC\uC168\uC2B5\uB2C8\uB2E4", "guru menyampaikan perkataan", "the teacher spoke (honorific)", "\uD560\uC544\uBC84\uC9C0\uAED8\uC11C \uC9C4\uC9C0\uB97C \uB4DC\uC168\uC5B4\uC694.", "-\uC2DC- + \uC5C8 = -\uC168\uC2B5\uB2C8\uB2E4 untuk menghormati subjek (-\uAED8\uC11C).", 2, "grammar", "TOPIK I Lv.2"],
    ["\uBAA8\uB974\uB294 \uB2E8\uC5B4\uAC00 \uB098\uC624\uBA74 \uC0AC\uC804\uC744 ( \uFF3F\uFF3F )", "moreuneun daneoga naomyeon...", 'Kolokasi TOPIK: "mencari arti kata di kamus":', "\uCC3E\uC544\uBCF4\uC138\uC694", "\uC77D\uC5B4 \uBCF4\uC138\uC694", "\uB9CC\uB4E4\uC5B4 \uBCF4\uC138\uC694", "\uACE0\uCCD0 \uBCF4\uC138\uC694", "carilah di kamus", "look it up in a dictionary", "\uC774\uD574\uAC00 \uC548 \uB418\uBA74 \uC0AC\uC804\uC744 \uCC3E\uC544\uBCF4\uC138\uC694.", "\uC0AC\uC804\uC744 \uCC3E\uB2E4 = mencari kata di kamus.", 2, "reading", "TOPIK I Lv.2"],
    ["\uC624\uB298 \uB0A0\uC528\uAC00 \uC5B4\uC81C\uBCF4\uB2E4 \uD6E8\uC52C ( \uFF3F\uFF3F )", "oneul nalssiga eojeboda...", "Perbandingan TOPIK: kata sifat tidak beraturan \uCD94\uC6CC\uC694 berasal dari dasar:", "\uCDA5\uB2E4", "\uB365\uB2E4", "\uB9D1\uB2E4", "\uB530\uB73B\uD558\uB2E4", "cuaca hari ini jauh lebih dingin", "today is much colder than yesterday", "\uACA8\uC6B8\uC774\uB77C\uC11C \uB0A0\uC528\uAC00 \uC544\uC8FC \uCD94\uC6CC\uC694.", "\u3142-\uBD88\uADDC\uCE59: \uCDA5\uB2E4 + \uC5B4\uC694 = \uCD94\uC6CC\uC694.", 1, "grammar", "TOPIK I Lv.1"],
    ["\uB300\uC911\uAD50\uD1B5\uC744 \uC774\uC6A9\uD558\uBA74 \uD658\uACBD \uBCF4\uD638\uC5D0 ( \uFF3F\uFF3F ) \uB429\uB2C8\uB2E4", "daejung-gyotongeul...", 'Kosakata bacaan TOPIK II "membantu / berkontribusi pada perlindungan lingkungan":', "\uB3C4\uC6C0\uC774", "\uBB38\uC81C\uAC00", "\uC704\uD5D8\uC774", "\uC2E4\uC218\uAC00", "bermanfaat bagi lingkungan", "helpful for environmental protection", "\uC791\uC740 \uC2E4\uCC9C\uC774 \uD070 \uB3C4\uC6C0\uC774 \uB429\uB2C8\uB2E4.", "\uB3C4\uC6C0\uC774 \uB418\uB2E4 = menjadi bantuan / bermanfaat.", 3, "reading", "TOPIK II Lv.4"],
    ["\uC124\uBB38 \uC870\uC0AC \uACB0\uACFC\uB97C \uBC14\uD0D5\uC73C\uB85C \uBCF4\uACE0\uC11C\uB97C \uC791\uC131\uD588\uC2B5\uB2C8\uB2E4", "seolmun josa gyeolgwareul...", "Makna frasa formal \u300C~\uC744/\uB97C \uBC14\uD0D5\uC73C\uB85C\u300D dalam laporan TOPIK II:", "Berdasarkan hasil survei", "Terlepas dari hasil survei", "Akibat kegagalan survei", "Sebelum hasil survei keluar", "berdasarkan hasil survei", "based on the survey results", "\uACBD\uD5D8\uC744 \uBC14\uD0D5\uC73C\uB85C \uC0C8 \uACC4\uD68D\uC744 \uC138\uC6E0\uC5B4\uC694.", "~\uC744/\uB97C \uBC14\uD0D5\uC73C\uB85C = berlandaskan / berdasarkan.", 4, "reading", "TOPIK II Lv.5"],
    ["\uBC31\uBB38\uC774 \uBD88\uC5EC\uC77C\uACAC", "baengmuni buryeoilgyeon", "Makna peribahasa Sino-Korea (\uC0AC\uC790\uC131\uC5B4) yang sering muncul di TOPIK II:", "Melihat sekali lebih baik daripada mendengar seratus kali", "Seribu langkah dimulai dari satu niat", "Usaha keras tidak akan mengkhianati hasil", "Batu pun berlubang oleh tetesan air", "melihat langsung lebih jelas daripada sekadar mendengar", "seeing once is better than hearing 100 times", "\uBC31\uBB38\uC774 \uBD88\uC5EC\uC77C\uACAC\uC774\uB77C\uACE0 \uC9C1\uC811 \uAC00 \uBD05\uC2DC\uB2E4.", "\u767E\u805E\u4E0D\u5982\u4E00\u898B (TOPIK II Lv.5\u20136).", 5, "vocab", "TOPIK II Lv.6"],
    ["\uC544\uBB34\uB9AC \uBC14\uC058\uB354\uB77C\uB3C4 \uC2DD\uC0AC\uB294 \uAC70\uB974\uC9C0 \uB9C8\uC138\uC694", "amuri bappeudeorado...", 'Pola konsesif tingkat lanjut "-(\uC73C)\uB354\uB77C\uB3C4" berarti:', "Sekalipun sangat sibuk, jangan melewatkan makan", "Karena sibuk, langsung makan saja", "Setiap kali sibuk, selalu lupa jalan pulang", "Sebelum sibuk, selesaikan semua tugas", "sekalipun sibuk tetap jaga makan", "no matter how busy, do not skip meals", "\uC544\uBB34\uB9AC \uC5B4\uB835\uB354\uB77C\uB3C4 \uB05D\uAE4C\uC9C0 \uD574 \uBCF4\uACA0\uC2B5\uB2C8\uB2E4.", '-(\uC73C)\uB354\uB77C\uB3C4 menandai pengandaian ekstrem ("sekalipun...").', 4, "grammar", "TOPIK II Lv.5"],
    ["\uC77C\uC11D\uC774\uC870", "ilseogijo", 'Arti idiom asli 4 aksara "satu batu dua burung" (\u4E00\u77F3\u4E8C\u9CE5):', "Sekali mendayung dua tiga pulau terlampaui", "Menunda pekerjaan sampai terlambat", "Berubah pikiran di menit akhir", "Bekerja tanpa hasil yang pasti", "sekali kerja dua manfaat", "kill two birds with one stone", "\uC0B0\uCC45\uB3C4 \uD558\uACE0 \uC7A5\uB3C4 \uBCF4\uB2C8 \uC77C\uC11D\uC774\uC870\uB124\uC694.", "Sangat umum dipakai penutur asli Korea dalam berita & percakapan.", 5, "vocab", "TOPIK Native"],
    ["\uADF8 \uC0AC\uB78C\uC758 \uB9D0\uC5D0\uB294 \uC55E\uB4A4\uAC00 \uB9DE\uC9C0 \uC54A\uC544\uC11C \uB0A9\uB4DD\uD558\uAE30 \uC5B4\uB835\uB2E4", "apdwiga matji anta", "Apa makna ungkapan idiomatis penutur asli \u300C\uC55E\uB4A4\uAC00 \uB9DE\uC9C0 \uC54A\uB2E4\u300D?", "Tidak logis / saling bertentangan antara awal dan akhir", "Terlalu sopan saat berbicara di depan umum", "Bicara terlalu cepat sampai sulit dicatat", "Sangat ramah kepada orang baru", "ucapannya tidak konsisten / tidak masuk akal", "inconsistent / contradicts itself", "\uC99D\uC5B8\uC758 \uC55E\uB4A4\uAC00 \uB9DE\uC9C0 \uC54A\uC544 \uC7AC\uC870\uC0AC\uAC00 \uD544\uC694\uD569\uB2C8\uB2E4.", "\uC55E\uB4A4 (depan-belakang) = alur logika argumen.", 5, "reading", "TOPIK Native"]
  ];
  var ZH_ROWS = [
    ["\u4F60\u597D", "n\u01D0 h\u01CEo", "Arti sapaan dasar Bahasa Mandarin ini?", "Halo / Hai", "Selamat tinggal", "Maaf", "Terima kasih", "halo", "hello", "\u4F60\u597D\uFF0C\u5F88\u9AD8\u5174\u8BA4\u8BC6\u4F60\uFF01", "Sapaan standar paling dasar di HSK 1.", 1, "vocab", "HSK 1"],
    ["\u8C22\u8C22", "xi\xE8 xie", "Arti kata sopan ini dalam Mandarin:", "Terima kasih", "Permisi", "Tidak apa-apa", "Silakan duduk", "terima kasih", "thank you", "\u8C22\u8C22\u4F60\u7684\u5E2E\u52A9\uFF01", "Suku kata kedua dibaca nada netral.", 1, "vocab", "HSK 1"],
    ["\u6211\u662F( \uFF3F\uFF3F )", "w\u01D2 sh\xEC ...", 'Pilih kata untuk "mahasiswa / pelajar":', "\u5B66\u751F", "\u8001\u5E08", "\u533B\u751F", "\u670B\u53CB", "saya adalah pelajar", "I am a student", "\u6211\u662F\u5370\u5C3C\u5B66\u751F\u3002", "\u662F (sh\xEC) menghubungkan subjek dan kata benda.", 1, "vocab", "HSK 1"],
    ["\u4E00( \uFF3F\uFF3F )\u4E66", "y\u012B ... sh\u016B", "Pilih kata satuan (\u91CF\u8BCD / measure word) HSK 1 untuk buku:", "\u672C", "\u4E2A", "\u676F", "\u53EA", "sebuah buku", "a book", "\u684C\u5B50\u4E0A\u6709\u4E00\u672C\u4E66\u3002", "\u672C (b\u011Bn) dipakai untuk benda berjilid seperti buku/majalah.", 1, "grammar", "HSK 1"],
    ["\u6211\u559C\u6B22( \uFF3F\uFF3F )\u8336", "w\u01D2 x\u01D0huan ... ch\xE1", "Pilih kata kerja yang tepat untuk teh:", "\u559D", "\u5403", "\u770B", "\u4E70", "suka minum teh", "like drinking tea", "\u7238\u7238\u6BCF\u5929\u65E9\u4E0A\u559D\u8336\u3002", "\u559D (h\u0113) = minum; \u5403 (ch\u012B) = makan.", 1, "vocab", "HSK 1"],
    ["\u6C35 (\u4E09\u70B9\u6C34)", "s\u0101n di\u01CEn shu\u01D0", "Radikal tiga titik air di sebelah kiri Hanzi (contoh \u6CB3, \u6D17, \u6D77) menandakan makna terkait:", "Air / cairan", "Api / panas", "Kayu / pohon", "Ucapan / kata", "unsur air", "water element", "\u6C5F\u3001\u6CB3\u3001\u6E56\u3001\u6D77\u90FD\u6709\u4E09\u70B9\u6C34\u3002", "Radikal \u6C35 berasal dari \u6C34 (air).", 1, "script", "HSK 1"],
    ["\u8A01 / \u8BA0 (\u8A00\u5B57\u65C1)", "y\xE1n z\xEC p\xE1ng", "Radikal bicara pada Hanzi \u8BF4, \u8BDD, \u8BED, \u8BCD berhubungan dengan:", "Bahasa & bicara", "Logam & uang", "Berjalan & kaki", "Hati & emosi", "unsur kata/bicara", "speech & language", "\u8BF4\u8BDD\u3001\u8BED\u8A00\u3001\u8BA4\u8BC6\u90FD\u7528\u8A00\u5B57\u65C1\u3002", "\u8BA0 berasal dari \u8A00 (ucapan/bahasa).", 1, "script", "HSK 2"],
    ["\u6628\u5929\u6211( \uFF3F\uFF3F )\u7535\u5F71\u4E86", "zu\xF3ti\u0101n w\u01D2 ... di\xE0ny\u01D0ng le", 'Pilih kata kerja "menonton" + partikel aspek \u4E86:', "\u770B", "\u542C", "\u5199", "\u4F4F", "kemarin saya menonton film", "I watched a movie yesterday", "\u6628\u665A\u6211\u770B\u4E86\u4E00\u90E8\u4E2D\u56FD\u7535\u5F71\u3002", "\u770B\u7535\u5F71 = menonton film; \u4E86 menandai aksi selesai.", 1, "grammar", "HSK 1"],
    ["\u4F60\u7684\u6C49\u8BED\u8BF4( \uFF3F\uFF3F )\u5F88\u597D\uFF01", "n\u01D0 de H\xE0ny\u01D4 shu\u014D ... h\u011Bn h\u01CEo", "Partikel komplemen derajat setelah kata kerja \u8BF4 (berbicara dengan sangat baik):", "\u5F97", "\u7684", "\u5730", "\u7740", "berbahasa Mandarin dengan sangat baik", "speak Chinese very well", "\u4ED6\u8DD1\u5F97\u975E\u5E38\u5FEB\u3002", "Kata kerja + \u5F97 + kata sifat menjelaskan tingkat/cara aksi.", 2, "grammar", "HSK 2"],
    ["\u867D\u7136\u4E0B\u96E8\uFF0C( \uFF3F\uFF3F )\u6211\u4EEC\u8FD8\u662F\u53BB\u4E0A\u73ED", "su\u012Br\xE1n xi\xE0y\u01D4, ... w\u01D2men...", "Pasangan konjungsi HSK 2 dari \u867D\u7136 (walaupun):", "\u4F46\u662F", "\u56E0\u4E3A", "\u6240\u4EE5", "\u800C\u4E14", "meskipun hujan, namun tetap kerja", "although it rains, we still go to work", "\u867D\u7136\u5DE5\u4F5C\u5F88\u5FD9\uFF0C\u4F46\u662F\u6211\u5F88\u5F00\u5FC3\u3002", "\u867D\u7136... \u4F46\u662F... = meskipun... tetapi...", 2, "grammar", "HSK 2"],
    ["\u6211\u53BB( \uFF3F\uFF3F )\u5317\u4EAC\uFF0C\u89C9\u5F97\u90A3\u91CC\u5F88\u7F8E", "w\u01D2 q\xF9 ... B\u011Bij\u012Bng", 'Partikel pengalaman HSK 2 ("pernah pergi ke Beijing"):', "\u8FC7", "\u7740", "\u5728", "\u4E86", "pernah pergi ke Beijing", "have been to Beijing", "\u6211\u5403\u8FC7\u5317\u4EAC\u70E4\u9E2D\u3002", "Kata kerja + \u8FC7 menyatakan pengalaman masa lalu.", 2, "grammar", "HSK 2"],
    ["\u8BF7( \uFF3F\uFF3F )\u4E66\u653E\u5728\u684C\u5B50\u4E0A", "q\u01D0ng ... sh\u016B f\xE0ng z\xE0i zhu\u014Dzi sh\xE0ng", 'Konstruksi HSK 3 untuk memindahkan objek ("tolong taruh buku di atas meja"):', "\u628A", "\u88AB", "\u6BD4", "\u7ED9", "menaruh buku di meja", "put the book on the table", "\u6211\u628A\u4F5C\u4E1A\u5199\u5B8C\u4E86\u3002", "S + \u628A + Objek + Kata Kerja + hasil.", 2, "grammar", "HSK 3"],
    ["\u6211\u7684\u624B\u673A( \uFF3F\uFF3F )\u5F1F\u5F1F\u62FF\u8D70\u4E86", "w\u01D2 de sh\u01D2uj\u012B ... d\xECdi n\xE1z\u01D2u le", 'Kalimat pasif HSK 3 ("HP saya dibawa pergi oleh adik"):', "\u88AB", "\u628A", "\u8BA9", "\u4F7F", "diambil oleh adik", "was taken by younger brother", "\u676F\u5B50\u88AB\u5C0F\u732B\u6253\u7834\u4E86\u3002", "Subjek (korban) + \u88AB + Pelaku + Kata Kerja.", 2, "grammar", "HSK 3"],
    ["\u4E0D\u4EC5... ( \uFF3F\uFF3F )...", "b\xF9j\u01D0n ...", 'Pasangan konjungsi HSK 4 "bukan hanya..., melainkan juga...":', "\u800C\u4E14", "\u4F46\u662F", "\u5426\u5219", "\u5373\u4F7F", "tidak hanya... tetapi juga...", "not only... but also...", "\u4ED6\u4E0D\u4EC5\u4F1A\u8BF4\u6C49\u8BED\uFF0C\u800C\u4E14\u5199\u5F97\u5F88\u597D\u3002", "\u4E0D\u4EC5... \u800C\u4E14... = tidak hanya..., bahkan juga...", 2, "grammar", "HSK 4"],
    ["\u51C6\u65F6", "zh\u01D4n sh\xED", "Arti kosakata bisnis/kerja HSK 3 ini:", "Tepat waktu", "Lembur", "Cuti sakit", "Terlambat", "tepat waktu", "punctual / on time", "\u9762\u8BD5\u4E00\u5B9A\u8981\u51C6\u65F6\u5230\u3002", "\u51C6 (tepat) + \u65F6 (waktu).", 2, "vocab", "HSK 3"],
    ["\u4FDD\u62A4\u73AF\u5883", "b\u01CEo h\xF9 hu\xE1n j\xECng", "Arti frasa standar bacaan HSK 4:", "Melindungi lingkungan", "Meningkatkan gaji", "Menghindari kemacetan", "Menghemat waktu", "melindungi lingkungan", "protect the environment", "\u6211\u4EEC\u6BCF\u4E2A\u4EBA\u90FD\u5E94\u8BE5\u4FDD\u62A4\u73AF\u5883\u3002", "Sering muncul dalam teks esai HSK 4.", 2, "reading", "HSK 4"],
    ["\u4E0D\u7BA1\u6709\u591A\u96BE\uFF0C\u6211( \uFF3F\uFF3F )\u8981\u575A\u6301\u4E0B\u53BB", "b\xF9gu\u01CEn y\u01D2u du\u014D n\xE1n, w\u01D2 ... y\xE0o...", 'Kata bantu HSK 4 pasangan \u4E0D\u7BA1 ("tidak peduli sesulit apa pun, tetap..."):', "\u90FD", "\u624D", "\u5C31", "\u518D", "bagaimanapun sulitnya tetap berusaha", "no matter how hard, still persist", "\u4E0D\u7BA1\u5929\u6C14\u600E\u4E48\u6837\uFF0C\u4ED6\u90FD\u53BB\u8DD1\u6B65\u3002", "\u4E0D\u7BA1... \u90FD... = tidak peduli..., semuanya/tetap...", 3, "grammar", "HSK 4"],
    ["\u968F\u7740\u79D1\u6280\u7684\u53D1\u5C55", "su\xEDzhe k\u0113j\xEC de f\u0101zh\u01CEn", "Makna frasa pembuka bacaan HSK 5:", "Seiring berkembangnya teknologi", "Sebelum teknologi ditemukan", "Walaupun teknologi mahal", "Sebagai ganti teknologi", "seiring perkembangan teknologi", "along with the development of tech", "\u968F\u7740\u7ECF\u6D4E\u7684\u53D1\u5C55\uFF0C\u751F\u6D3B\u6C34\u5E73\u63D0\u9AD8\u4E86\u3002", "\u968F\u7740 + X + \u7684\u53D1\u5C55 = seiring perkembangan X.", 3, "reading", "HSK 5"],
    ["\u534A\u9014\u800C\u5E9F", "b\xE0n t\xFA \xE9r f\xE8i", "Makna idiom Chengyu (\u6210\u8BED) HSK 5 ini:", "Berhenti di tengah jalan (menyerah)", "Bekerja dari pagi sampai malam", "Mencapai sukses besar", "Saling membantu sesama", "menyerah setengah jalan", "give up halfway", "\u5B66\u8BED\u8A00\u4E0D\u80FD\u534A\u9014\u800C\u5E9F\uFF0C\u8981\u6BCF\u5929\u575A\u6301\u3002", "\u534A\u9014 (setengah jalan) + \u5E9F (batal/berhenti).", 3, "vocab", "HSK 5"],
    ["\u54EA\u6015\u5931\u8D25\u4E86\uFF0C\u4E5F\u4E0D\u5E94\u8BE5\u7070\u5FC3", "n\u01CEp\xE0 sh\u012Bb\xE0i le, y\u011B b\xF9 y\u012Bngg\u0101i hu\u012Bx\u012Bn", "Makna utama kalimat HSK 5\u20136 ini:", "Meskipun gagal, tidak boleh berkecil hati", "Jika gagal, hentikan semua proyek", "Kegagalan pasti membuktikan kelemahan", "Jangan mencoba hal yang berisiko", "meski gagal jangan putus asa", "even if you fail, do not lose heart", "\u54EA\u6015\u53EA\u6709\u4E00\u7EBF\u5E0C\u671B\uFF0C\u6211\u4EEC\u4E5F\u8981\u52AA\u529B\u3002", "\u54EA\u6015... \u4E5F... = sekalipun/meskipun..., tetap...", 4, "reading", "HSK 5"],
    ["\u56FE\u4E66\u9986", "t\xFA sh\u016B gu\u01CEn", "Tempat apakah yang dimaksud kata HSK 2 ini?", "Perpustakaan", "Rumah sakit", "Stasiun kereta", "Kantor pos", "perpustakaan", "library", "\u5468\u672B\u6211\u5728\u56FE\u4E66\u9986\u770B\u4E66\u3002", "\u9986 (gu\u01CEn) sering untuk gedung fasilitas publik.", 1, "vocab", "HSK 2"],
    ["\u65E2\u7136\u4F60\u51B3\u5B9A\u4E86\uFF0C\u90A3( \uFF3F\uFF3F )\u8FD9\u6837\u505A\u5427", "j\xECr\xE1n n\u01D0 ju\xE9d\xECng le, n\xE0 ...", 'Pasangan konjungsi HSK 4 dari \u65E2\u7136 ("karena sudah..., maka..."):', "\u5C31", "\u624D", "\u5374", "\u5012", "karena sudah memutuskan, lakukan saja", "since you decided, go ahead", "\u65E2\u7136\u4E0B\u96E8\u4E86\uFF0C\u54B1\u4EEC\u5C31\u5750\u5730\u94C1\u53BB\u5427\u3002", "\u65E2\u7136... \u5C31... = karena kenyataannya..., maka...", 3, "grammar", "HSK 4"],
    ["\u6548\u7387", "xi\xE0o l\u01DC", "Kosakata HSK 5 dunia kerja (\u63D0\u9AD8\u5DE5\u4F5C\u6548\u7387):", "Efisiensi", "Pengeluaran", "Kerusakan", "Keuntungan", "efisiensi", "efficiency", "\u7528\u65B0\u65B9\u6CD5\u53EF\u4EE5\u5927\u5927\u63D0\u9AD8\u5DE5\u4F5C\u6548\u7387\u3002", "\u63D0\u9AD8\u6548\u7387 = meningkatkan efisiensi.", 4, "vocab", "HSK 5"],
    ["\u753B\u86C7\u6DFB\u8DB3", "hu\xE0 sh\xE9 ti\u0101n z\xFA", 'Arti Chengyu HSK 6 "melukis ular lalu menambah kaki":', "Menambah hal yang justru merusak/sia-sia", "Berjalan secepat kilat", "Melukis dengan sangat teliti", "Menyelesaikan tugas sebelum waktu", "melakukan tambahan tak perlu", "ruin something by overdoing it", "\u6587\u7AE0\u5DF2\u7ECF\u5F88\u597D\u4E86\uFF0C\u518D\u6539\u4E0B\u53BB\u5C31\u662F\u753B\u86C7\u6DFB\u8DB3\u3002", "Tambahan berlebihan malah mengacaukan hasil.", 5, "vocab", "HSK 6"],
    ["\u672A\u96E8\u7EF8\u7F2A", "w\xE8i y\u01D4 ch\xF3u m\xF3u", "Makna Chengyu tingkat penutur asli HSK 6 ini:", "Bersiap siaga sebelum masalah terjadi", "Menunggu hujan reda baru bekerja", "Menyesali keputusan yang lalu", "Memilih jalan pintas berbahaya", "sedia payung sebelum hujan", "prepare ahead before trouble comes", "\u9762\u5BF9\u5E02\u573A\u53D8\u5316\uFF0C\u4F01\u4E1A\u5FC5\u987B\u672A\u96E8\u7EF8\u7F2A\u3002", "Sedia payung sebelum hujan (persiapan matang dini).", 5, "vocab", "HSK Native"],
    ["\u4E0E\u5176\u5750\u7B49\u673A\u4F1A\uFF0C( \uFF3F\uFF3F )\u4E3B\u52A8\u521B\u9020\u6761\u4EF6", "y\u01D4q\xED zu\xF2d\u011Bng j\u012Bhu\xEC...", 'Konstruksi retorika tingkat tinggi HSK 6 "Daripada ..., lebih baik ...":', "\u4E0D\u5982", "\u4E0D\u5982\u8BF4", "\u5426\u5219", "\u65E2\u7136", "daripada menunggu peluang, lebih baik menciptakannya", "rather than waiting, create opportunities", "\u4E0E\u5176\u62B1\u6028\u73AF\u5883\uFF0C\u4E0D\u5982\u5148\u6539\u53D8\u81EA\u5DF1\u3002", "\u4E0E\u5176 A\uFF0C\u4E0D\u5982 B = daripada A, lebih bijak B.", 4, "grammar", "HSK 6"]
  ];
  var EN_ROWS = [
    ["Good morning, how are you?", "greet", "Natural polite response in CEFR A1 conversation:", "I am doing well, thank you!", "Yes, yesterday morning.", "No, I am a teacher.", "At eight o clock please.", "Saya baik, terima kasih", "I am doing well, thank you!", "A: Good morning! B: I am doing well, thank you!", "Respon sopan standar untuk pertanyaan kabar.", 1, "vocab", "CEFR A1"],
    ["She ( \uFF3F\uFF3F ) to the office every weekday.", "present simple", "Choose the correct 3rd-person singular verb:", "goes", "go", "going", "gone", "pergi (kebiasaan)", "goes (habitual)", "My colleague goes by train.", "Subjek tunggal (She/He/It) + Verb-s/es pada Present Simple.", 1, "grammar", "CEFR A1"],
    ["There ( \uFF3F\uFF3F ) two laptops on the desk.", "existential", "Select the plural verb agreement:", "are", "is", "was", "has", "ada dua laptop di meja", "there are two laptops", "There are three files left.", "Subjek jamak (two laptops) memakai There are.", 1, "grammar", "CEFR A1"],
    ["Deadline", "\u02C8dedla\u026An", "Meaning in workplace English (CEFR A2 / TOEIC):", "Batas waktu penyelesaian tugas", "Istirahat makan siang", "Ruang rapat utama", "Bonus tahunan", "batas waktu akhir", "final time limit for a task", "Please submit the report before the Friday deadline.", "Istilah wajib TOEIC & dunia kerja.", 1, "vocab", "TOEIC A2"],
    ["We ( \uFF3F\uFF3F ) the contract yesterday afternoon.", "past simple", "Completed action at a definite past time:", "signed", "sign", "signing", "have sign", "menandatangani kontrak kemarin", "signed the contract yesterday", "The manager signed all documents yesterday.", 'Penanda waktu lampau pasti ("yesterday") memakai Past Simple.', 1, "grammar", "CEFR A2"],
    ["Look at those dark clouds! It ( \uFF3F\uFF3F ) rain soon.", "prediction", "Prediction based on clear present evidence:", "is going to", "was", "had", "were to", "akan segera hujan", "is going to rain soon", "Watch out, the box is going to fall!", "Bukti visual di depan mata memakai be going to.", 2, "grammar", "CEFR B1"],
    ["If I ( \uFF3F\uFF3F ) more fluent, I would apply for that Tokyo role.", "2nd conditional", "Hypothetical present condition (CEFR B1):", "were", "am", "will be", "have been", "andaikan saya lebih fasih", "if I were more fluent", "If I were you, I would practice daily.", "Second Conditional: If + Past/were, S + would + V1.", 2, "grammar", "CEFR B1"],
    ["Postpone", "p\u0259\u028Ast\u02C8p\u0259\u028An", "Exact synonym phrasal verb in TOEIC:", "Put off", "Give up", "Look up", "Carry out", "menunda", "delay to a later time", "They decided to put off the meeting until Monday.", "postpone = put off (menunda jadwal).", 2, "vocab", "TOEIC B1"],
    ["Neither the director nor the engineers ( \uFF3F\uFF3F ) ready yet.", "agreement", 'Verb agrees with the closer subject ("the engineers"):', "are", "is", "was", "has", "belum siap", "are not ready yet", "Neither Maya nor her teammates are late.", "Aturan neither... nor...: verba mengikuti subjek terdekat.", 2, "grammar", "TOEIC B2"],
    ["By next June, she ( \uFF3F\uFF3F ) at this firm for five years.", "future perfect", "Action completed before a future point:", "will have worked", "worked", "is working", "works", "akan sudah bekerja 5 tahun", "will have worked for 5 years", "By 2030, I will have mastered three languages.", "By + waktu depan memicu Future Perfect (will have + V3).", 2, "grammar", "CEFR B2"],
    ["Mandatory", "\u02C8m\xE6nd\u0259t\u0254\u02D0ri", "Best synonym in official exam notices:", "Compulsory / Required", "Optional / Free", "Temporary / Brief", "Hidden / Secret", "wajib / harus", "required by rule", "Safety helmets are mandatory inside the factory.", "mandatory = compulsory (wajib).", 2, "vocab", "TOEIC B1"],
    ["Hardly ( \uFF3F\uFF3F ) opened the email when the client called.", "inversion", "Negative adverb inversion at sentence start (CEFR C1):", "had I", "I had", "did I", "have I", "baru saja membuka email", "hardly had I opened", "Never have I seen such precision!", "Hardly/Scarcely + had + S + V3 + when...", 3, "grammar", "CEFR C1"],
    ["The proposal was rejected ( \uFF3F\uFF3F ) insufficient budget data.", "preposition", "Choose the preposition that takes a noun phrase:", "due to", "because", "although", "despite of", "karena data anggaran kurang", "due to insufficient data", "The flight was delayed due to heavy fog.", "due to + Noun Phrase; because + Clause.", 2, "grammar", "TOEIC B1"],
    ["Mitigate", "\u02C8m\u026At\u026A\u0261e\u026At", "Meaning in TOEFL/IELTS academic passages:", "Mengurangi dampak buruk / meringankan", "Mempercepat pertumbuhan", "Menghapus secara total", "Menggandakan risiko", "meringankan / meminimalkan", "make less severe or painful", "Backup batteries mitigate the risk of data loss.", "Kata akademis C1: mitigate risk = menekan dampak risiko.", 3, "vocab", "CEFR C1"],
    ["Not only ( \uFF3F\uFF3F ) the exam, but she also topped the rank.", "inversion", 'Inversion after "Not only" (C1):', "did she pass", "she passed", "passed she", "she did pass", "bukan hanya lulus ujian", "did she pass the exam", "Not only did he apologize, he fixed the bug.", "Not only + aux + S + V.", 3, "grammar", "CEFR C1"],
    ["Itinerary", "a\u026A\u02C8t\u026An\u0259r\u0259ri", "Meaning in TOEIC business travel section:", "Rencana jadwal perjalanan terperinci", "Tanda terima pajak", "Surat pengunduran diri", "Laporan laba rugi", "rencana perjalanan", "planned travel route/schedule", "Check your updated flight itinerary before departure.", "itinerary = jadwal rute perjalanan.", 2, "vocab", "TOEIC B1"],
    ["Had you informed us earlier, we ( \uFF3F\uFF3F ) arranged transport.", "3rd conditional", "Inverted 3rd Conditional (unreal past, C1):", "could have", "can", "will have", "would", "tentu sudah bisa menyiapkan", "could have arranged", "Had they trained harder, they would have won.", "Had + S + V3, S + would/could + have + V3.", 3, "grammar", "CEFR C1"],
    ["Which sentence is grammatically accurate?", "clarity", "Choose the error-free TOEIC statement:", "The equipment needs to be calibrated weekly.", "The equipments needs calibrated weekly.", "The equipment need to calibrating weekly.", "Equipments needs be calibrated weekly.", "peralatan perlu dikalibrasi", "equipment is uncountable", "Much new equipment was installed today.", '"equipment" adalah uncountable noun (tanpa -s).', 2, "reading", "TOEIC B2"],
    ["Reimburse", "\u02CCri\u02D0\u026Am\u02C8b\u025C\u02D0rs", "Meaning in corporate expense policies:", "Mengganti biaya yang telah dikeluarkan", "Menolak permintaan cuti", "Memotong gaji pokok", "Menyewa kantor baru", "mengganti uang (reimburse)", "repay money spent", "The company will reimburse travel receipts within 7 days.", "reimburse = mengganti biaya dinas.", 2, "vocab", "TOEIC B2"],
    ["Consistently high scores depend ( \uFF3F\uFF3F ) steady daily review.", "preposition", "Standard verb-preposition collocation:", "on", "at", "for", "by", "bergantung pada latihan rutin", "depend on", "Results depend on consistent effort.", "depend on / rely on.", 1, "grammar", "CEFR A2"],
    ["Look out vs Look forward to: I look forward to ( \uFF3F\uFF3F ) you.", "gerund", 'Phrase ending in preposition "to" takes a gerund:', "meeting", "meet", "met", "be meet", "menantikan bertemu Anda", "look forward to meeting you", "We look forward to receiving your feedback.", "look forward to + V-ing (bukan V1).", 2, "grammar", "CEFR B1"],
    ["Ubiquitous", "ju\u02D0\u02C8b\u026Akw\u026At\u0259s", "Meaning in IELTS / TOEFL reading texts:", "Ada di mana-mana (sangat umum)", "Sangat langka ditemukan", "Tidak masuk akal", "Sudah ketinggalan zaman", "ada di mana-mana", "present everywhere", "Smartphones have become ubiquitous in modern cities.", "ubiquitous = omnipresent (sangat lumrah ditemui).", 3, "vocab", "CEFR C1"],
    ['"Unlike fossil fuels, solar output fluctuates with weather."', "reading inference", "What limitation of solar energy is stated?", "Its power level varies depending on weather", "It produces more pollution than coal", "It never works during summer", "It costs nothing to maintain", "produksinya berubah sesuai cuaca", "output depends on weather", "Solar output drops on heavily overcast days.", 'Notice "fluctuates with weather" = varies.', 3, "reading", "IELTS B2"],
    ['"Candidates must hold valid ID at check-in."', "notice comprehension", "What is required during check-in?", "Bring an active official identification card", "Arrive exactly three hours early", "Pay in cash only", "Submit a handwritten essay", "membawa tanda pengenal sah", "present valid ID", "Candidates must bring a passport or national ID card.", "Notice signs test precision reading in TOEIC/CEFR.", 1, "reading", "CEFR A2"],
    ["Were they to renegotiate the clause, both parties ( \uFF3F\uFF3F ) benefit.", "C2 inversion", "Formal inverted 2nd Conditional (CEFR C1/C2):", "would", "will", "had", "are", "keduanya akan mendapat manfaat", "both parties would benefit", "Were the policy to change, users would adapt.", 'Were + S + to V = struktur kondisional resmi tanpa "If".', 4, "grammar", "CEFR C1"],
    ["Read between the lines", "idiom C2", "Native idiomatic meaning when analyzing subtle writing:", "Understand an implied or unstated meaning", "Count exact margins on a contract page", "Erase handwritten drafts quickly", "Quote every paragraph word for word", "memahami makna tersirat", "grasp implicit meaning", "When reading diplomatic statements, you must read between the lines.", "Idiom penutur asli untuk menangkap pesan tersirat.", 5, "reading", "CEFR C2"],
    ["The CEO addressed the elephant in the room during the town hall.", "idiom C2", 'What does "the elephant in the room" mean in native English?', "An obvious major issue everyone avoids discussing", "A luxury mascot displayed in the lobby", "An unexpected profit from overseas sales", "A minor typographical error in slides", "masalah besar nyata yang sengaja dihindari", "obvious awkward problem everyone avoids mentioning", "Let us stop ignoring budget cuts and face the elephant in the room.", "Ungkapan idiomatik penutur asli C2 dalam diskusi strategis.", 5, "vocab", "CEFR Native"],
    ["Circumvent", "\u02CCs\u025C\u02D0rk\u0259m\u02C8vent", "Exact formal meaning in C2 legal/policy prose:", "Find a clever way around a rule or obstacle", "Summarize a long report in three bullets", "Measure the radius of an oval track", "Approve an overdue budget immediately", "mengakali / menghindari aturan", "bypass or find a way around", "Robust validation prevents users from circumventing limits.", "Kosakata C1\u2013C2 tingkat lanjut untuk teks kebijakan.", 4, "vocab", "CEFR C2"]
  ];
  var ID_ROWS = [
    ["Selamat pagi, apa kabar?", "bipa 1", "Respons baku & ramah saat disapa pagi hari (BIPA 1):", "Selamat pagi, kabar saya baik!", "Saya pergi besok jam lima.", "Tidak, ini buku merah.", "Harganya sepuluh ribu.", "balasan kabar baik", "good morning, I am fine", "Selamat pagi, Pak! Kabar saya baik, terima kasih.", "Sapaan formal standar BIPA tingkat pemula.", 1, "vocab", "BIPA 1"],
    ["Saya ( \uFF3F\uFF3F ) kopi setiap pagi.", "prefiks me-", 'Bentuk kata kerja aktif baku dari dasar "minum":', "minum", "meminumkan", "diminum", "terminum", "minum kopi", "drink coffee", "Ayah minum teh hangat sebelum bekerja.", '"minum" berobjek langsung dalam ragam wajar.', 1, "grammar", "BIPA 1"],
    ["Buku itu ( \uFF3F\uFF3F ) oleh adik kemarin.", "pasif di-", "Lengkapi kalimat pasif baku bahasa Indonesia:", "dibaca", "membaca", "terbaca", "pembaca", "dibaca oleh adik", "was read by younger sibling", "Surat ini ditulis oleh manajer.", "Kalimat pasif dengan pelaku orang ketiga memakai di- + kata dasar.", 1, "grammar", "BIPA 1"],
    ["Permisi, di mana letak ( \uFF3F\uFF3F ) kereta api?", "kosakata umum", "Istilah tempat pemberhentian kereta api:", "stasiun", "bandara", "pelabuhan", "apotek", "stasiun kereta", "train station", "Kita bertemu di Stasiun Gambir pukul delapan.", "stasiun = kereta; bandara = pesawat; pelabuhan = kapal.", 1, "vocab", "BIPA 1"],
    ["Ibu sedang ( \uFF3F\uFF3F ) nasi goreng di dapur.", "imbuhan me-", 'Kata kerja aktif dari kata dasar "masak":', "memasak", "termasak", "masakan", "dimasak", "sedang memasak", "cooking fried rice", "Koki itu memasak hidangan spesial.", "Prefiks me- + masak = memasak.", 1, "grammar", "BIPA 1"],
    ["Kata Baku KBBI", "ejaan resmi", "Manakah penulisan kata baku sesuai KBBI / EYD V?", "Apotek", "Apotik", "Analisa", "Resiko", "Apotek (bukan Apotik)", "Pharmacy (standard spelling)", "Beli obat hanya di apotek resmi.", "Baku: apotek, analisis, risiko, sistem, praktik.", 2, "vocab", "UKBI Madya"],
    ["Kata Baku KBBI II", "ejaan resmi", "Manakah bentuk penulisan kata baku yang benar?", "Aktivitas & Kualitas", "Aktifitas & Kwalitas", "Aktivitas & Kwalitas", "Aktifitas & Kualitas", "Aktivitas & Kualitas", "Activity & Quality (standard)", "Aktivitas olahraga meningkatkan kualitas tidur.", "Bukan aktifitas/kwalitas, melainkan aktivitas/kualitas.", 2, "vocab", "UKBI Madya"],
    ["Walaupun hujan deras, acara tetap berjalan lancar.", "konjungsi", 'Konjungsi "walaupun" menyatakan hubungan:', "Pertentangan / konsesif", "Sebab akibat langsung", "Pilihan alternatif", "Urutan kronologis", "hubungan pertentangan", "concessive contrast", "Meskipun lelah, ia tetap menyelesaikan laporan.", "Walaupun / meskipun menandai pertentangan.", 2, "grammar", "BIPA 3"],
    ["Para hadirin sekalian dimohon duduk.", "efektivitas kalimat", "Perbaikan agar kalimat di atas efektif dan hemat kata (UKBI):", "Hadirin dimohon duduk.", "Semua para hadirin dimohon duduk.", "Para-para hadirin silakan duduk.", "Hadirin sekalian semua duduklah.", "menghilangkan pleonasme", "remove redundant plural words", "Hadirin dimohon tenang sebelum rapat dimulai.", 'Kata "hadirin" sudah bermakna jamak; tidak perlu "para" atau "sekalian".', 2, "grammar", "UKBI Madya"],
    ["Tolong ( \uFF3F\uFF3F ) formulir ini sebelum jam tiga.", "sufiks -kan", 'Bentuk imperatif halus dari kata "serah" + imbuhan:', "serahkan", "menyerah", "tersrah", "perserah", "serahkan formulir", "submit this form", "Silakan serahkan berkas ke meja pendaftaran.", "Sufiks -kan membentuk kata kerja transitif perintah.", 2, "grammar", "BIPA 2"],
    ["Rumah sakit itu terletak ( \uFF3F\uFF3F ) sebelah kantor pos.", "preposisi", "Kata depan penunjuk lokasi yang tepat:", "di", "ke", "dari", "pada", "terletak di samping", "located next to", "Sekolah saya berada di Jalan Sudirman.", '"di" untuk posisi statis; "ke" untuk arah tujuan.', 1, "grammar", "BIPA 1"],
    ["Tanggung jawab", "frasa baku", "Penulisan gabungan kata berimbuhan yang tepat sesuai EYD:", "mempertanggungjawabkan", "mempertanggung jawabkan", "memper tanggungjawabkan", "mempertanggung-jawabkan", "digabung jika berimbuhan awal+akhir", "joined when taking both prefix & suffix", "Ia harus mempertanggungjawabkan pilihannya.", "Jika mendapat prefiks dan sufiks sekaligus, ditulis serangkai.", 3, "script", "UKBI Unggul"],
    ['"Dengan demikian, efisiensi kerja meningkat."', "kohesi", 'Fungsi frasa "Dengan demikian" dalam paragraf resmi:', "Penanda simpulan akibat uraian sebelumnya", "Penanda contoh tambahan", "Penanda sanggahan keras", "Penanda waktu lampau", "kata transisi kesimpulan", "concluding transition phrase", "Dengan demikian, target tahunan dapat tercapai tepat waktu.", "Oleh karena itu / Dengan demikian menyimpulkan gagasan.", 3, "reading", "UKBI Unggul"],
    ["Tamu negara disambut dengan upacara ( \uFF3F\uFF3F ).", "kosakata resmi", "Kosakata baku untuk penyambutan tamu kehormatan:", "kenegaraan", "perkawinan", "perlombaan", "keuangan", "upacara kenegaraan", "state ceremony", "Protokol kenegaraan berjalan khidmat.", "ke-an + negara = kenegaraan.", 2, "vocab", "BIPA 4"],
    ["Jangan lupa membawa payung ( \uFF3F\uFF3F ) cuaca mendung.", "konjungsi sebab", "Konjungsi sebab yang tepat untuk melengkapi:", "karena", "sehingga", "tetapi", "agar", "karena cuaca mendung", "because it is cloudy", "Dia pulang cepat karena sakit kepala.", "karena menandai alasan; sehingga menandai akibat.", 1, "grammar", "BIPA 2"],
    ["Apakah Anda ( \uFF3F\uFF3F ) mencoba rendang Padang?", "aspek pengalaman", "Kata penanda pengalaman dalam BIPA 2:", "pernah", "sedang", "masih", "belum ada", "pernah mencoba", "have ever tried", "Saya sudah pernah berkunjung ke Yogyakarta.", "pernah menyatakan pengalaman yang sudah dialami.", 1, "grammar", "BIPA 2"],
    ["Pengumuman: Seluruh peserta wajib hadir 15 menit sebelumnya.", "pemahaman teks", "Isi utama pengumuman UKBI ini:", "Peserta harus datang lebih awal 15 menit", "Peserta boleh terlambat 15 menit", "Acara dibatalkan mendadak", "Hanya panitia yang hadir", "kewajiban datang tepat/awal", "mandatory early arrival", "Peserta harap tiba sebelum pukul 07.45 WIB.", "Teks pengumuman menguji ketepatan informasi.", 1, "reading", "BIPA 3"],
    ["Besar pasak daripada tiang.", "peribahasa", "Makna peribahasa Nusantara ini:", "Pengeluaran lebih besar daripada pendapatan", "Rumah yang terlalu sempit", "Orang tua lebih bijak dari anak", "Pekerjaan berat terasa ringan", "boros melebihi pemasukan", "spending exceeds income", "Hidup hemat agar tidak besar pasak daripada tiang.", "Sering keluar pada ujian BIPA 5\u20136 & UKBI.", 3, "vocab", "BIPA 5"],
    ["Komprehensif", "serapan baku", "Arti kata serapan baku dalam teks ilmiah Indonesia:", "Bersifat menyeluruh dan luas", "Bersifat rahasia pribadi", "Hanya berlaku sementara", "Sangat sulit dipahami", "menyeluruh / lengkap", "comprehensive / thorough", "Tim menyusun kajian komprehensif sebelum rilis.", "Sering muncul dalam teks UKBI tingkat Unggul.", 3, "vocab", "UKBI Unggul"],
    ["Manakah kalimat berpola Subjek\u2013Predikat\u2013Objek yang utuh?", "sintaksis", "Pilih kalimat berita yang lengkap tanpa kehilangan subjek:", "Mahasiswa mendiskusikan makalah itu.", "Di kampus mendiskusikan makalah itu.", "Untuk semua mahasiswa agar hadir.", "Yang memakai baju biru itu.", "kalimat lengkap S-P-O", "complete S-V-O sentence", "Mahasiswa menyusun laporan akhir dengan teliti.", 'Pemakaian preposisi "di/untuk" di awal menghilangkan fungsi Subjek.', 2, "grammar", "UKBI Madya"],
    ["Ketidakstabilan", "morfologi", "Kata dasar pembentuk dari kata berimbuhan ini adalah:", "stabil", "tabil", "ketidak", "kestabilan", "kata dasar: stabil", "root word: stabil", "Ketidakstabilan cuaca memengaruhi jadwal pelayaran.", "Ke- + tidak + stabil + -an = ketidakstabilan.", 2, "script", "BIPA 4"],
    ["Kami mohon maaf atas ( \uFF3F\uFF3F ) yang terjadi.", "kosakata kerja", "Kata benda resmi yang tepat untuk kalimat layanan pelanggan:", "ketidaknyamanan", "senyaman", "menyamankan", "nyaman-nyaman", "ketidaknyamanan", "inconvenience", "Terima kasih atas pengertian Anda atas ketidaknyamanan ini.", "Frasa baku layanan formal berbahasa Indonesia.", 2, "vocab", "BIPA 4"],
    ["Jika anggaran disetujui, proyek ( \uFF3F\uFF3F ) bulan depan.", "pengandaian", "Kata aspek masa depan yang wajar dalam proposal:", "akan dimulai", "sudah berakhir", "sedang gagal", "pernah berhenti", "akan dimulai bulan depan", "will begin next month", "Pembangunan jalur baru akan dimulai pada awal kuartal.", 'Kalimat syarat "Jika..., ... akan..."', 2, "grammar", "BIPA 3"],
    ["Mempererat tali silaturahmi", "ungkapan budaya", "Arti ungkapan sosial ini dalam masyarakat Indonesia:", "Memperkuat hubungan persaudaraan/kekeluargaan", "Memutus kerja sama bisnis", "Menjual perlengkapan tali", "Menghindari pertemuan tatap muka", "mempererat persaudaraan", "strengthen social bonds", "Acara halalbihalal bertujuan mempererat tali silaturahmi.", "Kosakata budaya utama tingkat BIPA 5\u20136.", 4, "reading", "BIPA 6"],
    ["Besar pasak daripada tiang \u2014 versi laras UKBI Istimewa:", "peribahasa lanjutan", 'Manakah pasangan peribahasa "Mengharapkan sesuatu yang belum pasti lalu membuang yang sudah pasti"?', "Burung terbang dipipiskan lada", "Air beriak tanda tak dalam", "Bagai pinang dibelah dua", "Sudah jatuh tertimpa tangga", "mengharap hasil belum pasti", "counting chickens before they hatch", "Jangan seperti burung terbang dipipiskan lada sebelum kontrak resmi turun.", "Ungkapan klasik Melayu-Indonesia dalam ujian UKBI Istimewa.", 5, "reading", "UKBI Native"],
    ["Diskrepansi", "laras ilmiah", "Makna istilah serapan baku laras akademik Indonesia ini:", "Ketidaksesuaian atau perbedaan mencolok antara dua data", "Kesepakatan penuh antarlembaga", "Jadwal pengarsipan dokumen negara", "Penyeragaman standar mutu produk", "perbedaan / ketidaksesuaian data", "discrepancy / sharp mismatch", "Audit menemukan diskrepansi angka pada laporan kuartal keempat.", "Kosakata laras cendekia UKBI Unggul-Istimewa.", 4, "vocab", "UKBI Unggul"],
    ["Buah bibir", "idiom natif", 'Arti ungkapan idiomatik penutur asli "menjadi buah bibir":', "Menjadi topik pembicaraan banyak orang", "Makanan penutup setelah makan malam", "Ucapan terima kasih resmi di panggung", "Orang yang sangat pendiam", "menjadi perbincangan hangat", "talk of the town", "Kemenangan tim muda itu menjadi buah bibir di seluruh kota.", "Idiom alami dalam wacana media Indonesia.", 5, "vocab", "BIPA Native"]
  ];
  var DE_ROWS = [
    ["Guten Morgen! Wie geht es Ihnen?", "formal", "H\xF6fliche Antwort auf Goethe A1-Niveau:", "Mir geht es gut, danke!", "Ich bin zwanzig Jahre.", "Das Buch liegt dort.", "Nein, am Montag.", "Saya baik, terima kasih", "I am doing well, thank you!", "Guten Tag! Mir geht es sehr gut, danke der Nachfrage.", "Ihnen = Sie (sopan formal).", 1, "vocab", "Goethe A1"],
    ["Ich m\xF6chte bitte ( \uFF3F\uFF3F ) Kaffee bestellen.", "Akkusativ", 'Maskuliner Artikel im Akkusativ ("einen/eine/ein" f\xFCr der Kaffee):', "einen", "ein", "eine", "einem", "memesan secangkir kopi", "order a coffee", "Ich trinke jeden Morgen einen Kaffee.", "bestellen memicu Akkusativ: der -> einen.", 1, "grammar", "Goethe A1"],
    ["Wo wohnst du? \u2014 Ich ( \uFF3F\uFF3F ) in Berlin.", "Pr\xE4sens", 'Korrekte Konjugation f\xFCr "ich":', "wohne", "wohnst", "wohnt", "wohnen", "tinggal di Berlin", "live in Berlin", "Meine Schwester wohnt in M\xFCnchen.", 'Akhiran konjugasi Pr\xE4sens untuk "ich" adalah -e.', 1, "grammar", "Goethe A1"],
    ["Der Zug f\xE4hrt um 8 Uhr ( \uFF3F\uFF3F ).", "Trennbares Verb", 'Vorsilbe des trennbaren Verbs "abfahren" (berangkat):', "ab", "an", "auf", "mit", "kereta berangkat pukul 8", "the train departs at 8", "Wann f\xE4hrt der n\xE4chste ICE ab?", "abfahren -> f\xE4hrt ... ab (berangkat).", 1, "grammar", "Goethe A2"],
    ["Das M\xE4dchen liest ( \uFF3F\uFF3F ) Buch.", "Artikel", 'Unbestimmter Artikel im Akkusativ f\xFCr "das Buch" (neutrum):', "ein", "einen", "eine", "einer", "membaca sebuah buku", "reading a book", "Er kauft ein neues Buch.", "Neutrum das/ein sama bentuknya di Nominativ dan Akkusativ.", 1, "grammar", "Goethe A1"],
    ["Umlaut: \xE4, \xF6, \xFC", "Aussprache", 'Welches Wort enth\xE4lt einen Umlaut f\xFCr "B\xE4cker" (tukang roti)?', "B\xE4cker", "Backer", "Becker", "Bocker", "huruf ber-Umlaut \xE4/\xF6/\xFC", "umlaut vowels \xE4, \xF6, \xFC", "Der B\xE4cker \xF6ffnet fr\xFCh am Morgen.", "Umlaut mengubah pelafalan a/o/u -> \xE4/\xF6/\xFC dan sering menjadi penanda jamak (Buch -> B\xFCcher).", 1, "script", "Goethe A1"],
    ["Ich helfe ( \uFF3F\uFF3F ) Kollegin bei dem Projekt.", "Dativ", 'Das Verb "helfen" verlangt immer den Dativ (die Kollegin -> ?):', "der", "die", "das", "den", "membantu rekan kerja wanita", "help the female colleague", "Kannst du mir bitte helfen?", "helfen + Dativ: die (feminin) -> der.", 2, "grammar", "Goethe A2"],
    ["Gestern ( \uFF3F\uFF3F ) wir das Museum besucht.", "Perfekt", 'Hilfsverb f\xFCr "besuchen" im Perfekt:', "haben", "sind", "werden", "hatten", "kemarin kami mengunjungi museum", "yesterday we visited the museum", "Ich habe meine Gro\xDFeltern besucht.", "besuchen (kata kerja transitif) memakai haben + Partizip II.", 1, "grammar", "Goethe A2"],
    ["Ich bin sp\xE4t aufgestanden, ( \uFF3F\uFF3F ) der Wecker nicht geklingelt hat.", "Nebensatz", "Konjunktion f\xFCr Begr\xFCndung mit Verb am Ende:", "weil", "denn", "aber", "oder", "karena alarm tidak berbunyi", "because the alarm did not ring", "Er bleibt zu Hause, weil er Fieber hat.", 'Setelah "weil", kata kerja terkonjugasi pindah ke akhir klausa.', 2, "grammar", "Goethe B1"],
    ["Die Sehensw\xFCrdigkeit", "Wortschatz", "Was bedeutet dieses Nomen im Tourismus (Goethe B1)?", "Tempat wisata terkenal", "Perpustakaan kota", "Pekerjaan rumah tangga", "Asuransi kesehatan", "objek wisata menarik", "tourist attraction", "Das Brandenburger Tor ist eine ber\xFChmte Sehensw\xFCrdigkeit.", "sehen + w\xFCrdig = layak dilihat (objek wisata).", 2, "vocab", "Goethe B1"],
    ["Wenn ich mehr Zeit ( \uFF3F\uFF3F ), w\xFCrde ich nach Japan fliegen.", "Konjunktiv II", "Irrealer Wunsch in der Gegenwart (haben):", "h\xE4tte", "habe", "hatte", "werde", "andaikan punya lebih banyak waktu", "if I had more time", "Wenn es nicht regnen w\xFCrde, gingen wir spazieren.", "Konjunktiv II dari haben adalah h\xE4tte.", 2, "grammar", "Goethe B1"],
    ["( \uFF3F\uFF3F ) des schlechten Wetters fand das Konzert statt.", "Genitiv", 'Pr\xE4position "Trotz" verlangt den Genitiv ("Walaupun cuaca buruk"):', "Trotz", "Wegen", "W\xE4hrend", "Ohne", "meskipun cuaca buruk", "despite the bad weather", "Trotz der K\xE4lte gingen alle nach drau\xDFen.", "Trotz + Genitiv = meskipun.", 3, "grammar", "Goethe B2"],
    ["Die Besprechung wurde auf morgen ( \uFF3F\uFF3F ).", "Beruf B2", 'Passendes Verb f\xFCr "ditunda ke besok":', "verschoben", "vergessen", "verboten", "verloren", "rapat diundur ke besok", "meeting was postponed", "Leider m\xFCssen wir den Termin verschieben.", "verschieben = menjadwalkan ulang / menunda.", 2, "vocab", "Goethe B2"],
    ["Je \xF6fter man \xFCbt, ( \uFF3F\uFF3F ) sicherer spricht man.", "Doppelkonjunktion", 'Zweiter Teil von "je ...":', "desto", "als", "wie", "sondern", "semakin sering berlatih, semakin lancar", "the more you practice, the better you speak", "Je fr\xFCher wir losfahren, desto schneller sind wir da.", "je + Komparativ..., desto + Komparativ...", 3, "grammar", "Goethe B2"],
    ["Die Bewerbung", "Arbeitswelt", "Was schickt man an eine Firma, um eine Stelle zu bekommen?", "Lamaran kerja", "Faktur pajak", "Resep dokter", "Tiket terusan", "surat lamaran kerja", "job application", "Bitte senden Sie Ihre Bewerbung bis Freitag per E-Mail.", "sich bewerben -> die Bewerbung.", 2, "vocab", "Goethe B1"],
    ["Der Bericht ( \uFF3F\uFF3F ) bis morgen abgegeben werden.", "Passiv Modal", 'Pr\xE4sens Passiv mit Modalverb "m\xFCssen":', "muss", "m\xFCssen", "musst", "m\xFCsst", "laporan harus diserahkan besok", "report must be submitted", "Die Aufgaben m\xFCssen p\xFCnktlich erledigt werden.", "Modalverb (muss) + ... + Partizip II + werden.", 2, "grammar", "Goethe B1"],
    ["Umweltfreundlich", "Leseverstehen", "Was bedeutet dieses Adjektiv in Sachtexten?", "Ramah lingkungan", "Berbiaya sangat tinggi", "Berbahaya bagi kesehatan", "Sulit diperbaiki", "ramah lingkungan", "environmentally friendly", "Fahrradfahren ist sehr umweltfreundlich.", "Umwelt (lingkungan) + freundlich (ramah).", 2, "reading", "Goethe B1"],
    ["Der Mann, ( \uFF3F\uFF3F ) dort steht, ist unser neuer Chef.", "Relativsatz", 'Relativpronomen im Nominativ maskulin ("yang"): ', "der", "die", "das", "dem", "pria yang berdiri di sana", "the man who is standing there", "Das Haus, das wir kaufen, ist alt.", "Maskulin Nominativ relasi = der.", 2, "grammar", "Goethe B1"],
    ["Achten Sie bitte darauf, die T\xFCr ( \uFF3F\uFF3F ).", "Infinitivsatz", 'Korrekter Infinitiv mit "zu" bei trennbarem Verb "abschlie\xDFen":', "abzuschlie\xDFen", "zu abschlie\xDFen", "abgeschlossen", "abschlie\xDFen zu", "mengunci pintu", "to lock the door", "Vergiss nicht, den Computer auszuschalten!", 'Kata "zu" diselipkan di antara awalan & kata dasar: ab + zu + schlie\xDFen.', 3, "grammar", "Goethe B2"],
    ["Der Fachkr\xE4ftemangel", "C1 Lexik", "Bedeutung dieses h\xE4ufigen Pr\xFCfungsbegriffs (Goethe C1):", "Kekurangan tenaga kerja terampil", "Kelebihan stok bahan baku", "Penurunan suku bunga bank", "Kenaikan harga bahan bakar", "kelangkaan tenaga ahli", "shortage of skilled workers", "Viele Branchen leiden unter dem Fachkr\xE4ftemangel.", "Fachkr\xE4fte (tenaga ahli) + Mangel (kekurangan).", 3, "reading", "Goethe C1"],
    ["Ich freue mich ( \uFF3F\uFF3F ) deinen Besuch!", "Verb + Pr\xE4position", 'Welche Pr\xE4position nutzt man f\xFCr Zuk\xFCnftiges ("menantikan")?', "auf", "\xFCber", "mit", "von", "menantikan kunjunganmu", "looking forward to your visit", "Wir freuen uns sehr auf den Urlaub.", "sich freuen auf (masa depan) vs \xFCber (sekarang/sudah terjadi).", 2, "grammar", "Goethe A2"],
    ['"Es ist ratsam, fr\xFChzeitig einen Termin zu vereinbaren."', "Lesen", "Was empfiehlt dieser Satz?", "Sebaiknya buat janji jauh-jauh hari", "Janji temu dibatalkan otomatis", "Kantor tutup tanpa pemberitahuan", "Datanglah tanpa membuat janji", "disarankan buat janji lebih awal", "advisable to book early", "F\xFCr das Konsulat ist ein fr\xFCher Termin ratsam.", "ratsam = empfehlenswert (dianjurkan).", 3, "reading", "Goethe C1"],
    ["Nachhaltigkeit", "C1 Thema", "Schl\xFCsselwort f\xFCr langfristige \xD6kologie & Wirtschaft:", "Keberlanjutan (Sustainability)", "Kecepatan internet", "Ketidakhadiran karyawan", "Perbedaan pendapat", "keberlanjutan", "sustainability", "Nachhaltigkeit spielt heute in jedem Unternehmen eine gro\xDFe Rolle.", "Konsep sentral pada teks Goethe B2/C1.", 4, "vocab", "Goethe C1"],
    ["Entschuldigen Sie die Versp\xE4tung!", "Alltag A1", "Was sagt man, wenn man zu sp\xE4t kommt?", "Maaf atas keterlambatan saya!", "Sampai jumpa besok pagi!", "Saya ingin membayar sekarang.", "Di mana stasiun terdekat?", "minta maaf terlambat", "apologize for being late", "Entschuldigen Sie bitte, der Bus hatte Versp\xE4tung.", "Ungkapan sopan wajib tingkat pemula.", 1, "vocab", "Goethe A1"],
    ["Der Minister behauptet, er ( \uFF3F\uFF3F ) von den Pl\xE4nen nichts gewusst.", "Konjunktiv I", 'Indirekte Rede im Journalismus (Goethe C1/C2, Konjunktiv I von "haben"):', "habe", "hatte", "h\xE4tte", "wird", "katanya ia tidak tahu menahu", "claims he knew nothing (reported)", "Die Sprecherin betonte, das Team habe alles rechtzeitig gepr\xFCft.", "Berita resmi Jerman memakai Konjunktiv I (habe/sei) untuk kutipan tak langsung.", 4, "grammar", "Goethe C1"],
    ["Den Nagel auf den Kopf treffen", "Redewendung C2", "Was bedeutet diese deutsche Redewendung?", "Tepat sekali mengenai sasaran/inti masalah", "Menghabiskan waktu dengan hal sia-sia", "Menolak mengakui kesalahan diri sendiri", "Menunda keputusan penting hingga besok", "tepat sekali mengenai sasaran", "hit the nail on the head", "Mit deiner Analyse hast du den Nagel auf den Kopf getroffen.", "Ungkapan penutur asli (Muttersprache) Jerman.", 5, "vocab", "Goethe Native"],
    ["Es versteht sich von selbst, dass P\xFCnktlichkeit z\xE4hlt.", "Gehoben C2", 'Bedeutung von "sich von selbst verstehen":', "Sudah semestinya / tak perlu dipertanyakan lagi", "Hanya dipahami oleh ahli bahasa tertentu", "Sangat sulit dijelaskan kepada pemula", "Terjadi secara kebetulan belaka", "sudah semestinya / sudah jelas", "goes without saying", "Es versteht sich von selbst, dass Vertr\xE4ge eingehalten werden.", "Frasa formal baku level C2.", 5, "reading", "Goethe C2"]
  ];
  var NL_ROWS = [
    ["Goedemorgen! Hoe gaat het met u?", "basis", "Beleefd antwoord in het Nederlands (NT2 A1):", "Het gaat goed, dank u wel!", "Ik woon in Utrecht.", "Dat kost vijf euro.", "Ja, om acht uur.", "Baik, terima kasih!", "I am fine, thank you!", "Goedemiddag, met mij gaat het prima!", "u = sapaan formal (Anda).", 1, "vocab", "NT2 A1"],
    ["( \uFF3F\uFF3F ) huis is heel groot en licht.", "Lidwoord", 'Kies het juiste bepaalde lidwoord bij "huis" (onzijdig):', "Het", "De", "Een", "Die", "rumah itu besar", "the house is very big", "Het nieuwe huis staat in Amsterdam.", '"huis" adalah het-woord (netral).', 1, "grammar", "NT2 A1"],
    ["Morgen ( \uFF3F\uFF3F ) ik met de trein naar Delft.", "Inversie V2", "Zet de persoonsvorm op plaats 2 (inversie na tijdsbepaling):", "ga", "ik ga", "gaat", "gaan", "besok saya naik kereta ke Delft", "tomorrow I go by train", "Vandaag werk ik thuis.", "Dalam bahasa Belanda, verba finit selalu di posisi ke-2 (V2).", 1, "grammar", "NT2 A2"],
    ["De trein vertrekt van ( \uFF3F\uFF3F ) 4.", "vervoer", "Nederlands woord voor peron / platform:", "spoor", "kantoor", "winkel", "ziekenhuis", "berangkat dari jalur/peron 4", "departs from track 4", "De intercity naar Rotterdam vertrekt van spoor 6.", "spoor / perron sering muncul di NT2.", 1, "vocab", "NT2 A1"],
    ["IJsselmeer / rijden", "Spelling", 'Hoe spreek je de typische Nederlandse tweeklank "ij" uit?', 'als "ei" (ai/ei)', 'als "oe" (u)', 'als "eu"', 'als "aa"', "bunyi diftong ij/ei", "diphthong pronounced like ei", "Ik rijd op mijn fiets door de stad.", "ij dan ei memiliki bunyi identik dalam bahasa Belanda baku.", 1, "script", "NT2 A1"],
    ["Gisteren ( \uFF3F\uFF3F ) wij het museum bezocht.", "Voltooid deelwoord", 'Kies het juiste hulpwerkwoord bij "bezoeken":', "hebben", "zijn", "worden", "zullen", "kemarin kami mengunjungi museum", "yesterday we visited", "Ik heb mijn vrienden gezien.", "bezoeken menggunakan hulpwerkwoord hebben.", 2, "grammar", "NT2 A2"],
    ["Ik bel je vanavond even ( \uFF3F\uFF3F ).", "Scheidbaar werkwoord", 'Maak het werkwoord "opbellen" compleet:', "op", "aan", "in", "uit", "meneleponmu nanti malam", "call you up tonight", "Wanneer ruim je je kamer op?", "opbellen -> ik bel ... op.", 2, "grammar", "NT2 A2"],
    ["Zij leert Nederlands ( \uFF3F\uFF3F ) ze in Leiden wil studeren.", "Voegwoord", 'Voegwoord voor reden ("omdat" -> werkwoord achteraan):', "omdat", "want", "maar", "dus", "karena dia ingin kuliah di Leiden", "because she wants to study", "Hij blijft binnen omdat het regent.", "omdat menempatkan verba di akhir anak kalimat; want koordinatif.", 2, "grammar", "NT2 B1"],
    ["De vergadering is ( \uFF3F\uFF3F ) naar volgende week.", "Zakelijk", "Passend werkwoord voor uitstellen / verplaatsen:", "verplaatst", "vergeten", "verloren", "verkocht", "rapat dipindahkan ke minggu depan", "meeting moved to next week", "We moeten de afspraak helaas verplaatsen.", "verplaatsen = menggeser jadwal.", 2, "vocab", "CNaVT B1"],
    ["Ik ben het helemaal met jou ( \uFF3F\uFF3F ).", "Uitdrukking", 'Vaste uitdrukking voor "setuju sepenuhnya":', "eens", "klaar", "kwijt", "boos", "sependapat denganmu", "agree completely with you", "Bent u het eens met dit voorstel?", "het eens zijn met iemand = setuju dengan seseorang.", 2, "vocab", "NT2 B1"],
    ["( \uFF3F\uFF3F ) staan twee fietsen voor de deur.", "Gebruik van er", "Plaatsbepalend woord bij een onbepaald onderwerp:", "Er", "Het", "Daarheen", "Zij", "ada dua sepeda di depan pintu", "there are two bikes", "Er is nog genoeg koffie in de pot.", '"Er" dipakai untuk menyatakan keberadaan subjek tak tentu.', 2, "grammar", "NT2 A2"],
    ["Als ik meer tijd had, ( \uFF3F\uFF3F ) ik elke dag sporten.", "Irrealis", "Hulpwerkwoord voor onwerkelijke voorwaarde (verleden vorm):", "zou", "zal", "ben", "heb", "seandainya ada waktu, saya akan olahraga", "I would exercise", "Zou u mij even kunnen helpen?", "zou/zouden = would dalam klausa pengandaian sopan.", 2, "grammar", "NT2 B1"],
    ["Ondanks de regen gingen we toch wandelen.", "Betekenis", 'Wat drukt het woord "ondanks" uit?', 'Tegenstelling ("meskipun hujan")', 'Oorzaak ("akibat hujan")', 'Tijdsvolgorde ("setelah hujan")', 'Voorwaarde ("jika hujan")', "meskipun hujan tetap jalan kaki", "despite the rain we still walked", "Ondanks het drukke werk blijft hij rustig.", "ondanks = despite (berlawanan dengan wegens = karena).", 2, "reading", "CNaVT B1"],
    ["De overheid wil het openbaar vervoer ( \uFF3F\uFF3F ).", "B2 Lexica", 'Welk werkwoord betekent "meningkatkan / verbeteren"?', "verbeteren", "verwijderen", "verbieden", "vertragen", "memperbaiki transportasi umum", "improve public transit", "We willen onze service verder verbeteren.", "verbeteren = memperbaiki/meningkatkan kualitas.", 3, "vocab", "NT2 B2"],
    ["Het rapport is gisteren door het team ( \uFF3F\uFF3F ).", "Lijdende vorm", 'Passief voltooid ("telah diselesaikan"): ', "afgerond", "afronden", "afrondt", "afrondde", "laporan diselesaikan kemarin", "report was finalized", "De opdracht wordt vandaag uitgevoerd.", "Passief lampau: is + voltooid deelwoord.", 3, "grammar", "NT2 B2"],
    ["De duurzame energie", "Thema B2", 'Wat betekent "duurzaam" in CNaVT B2-teksten?', "Berkelanjutan / ramah lingkungan", "Sangat mahal & langka", "Sementara saja", "Sulit dipercaya", "energi berkelanjutan", "sustainable energy", "Nederland investeert veel in duurzame windenergie.", "duurzaam = sustainable.", 3, "vocab", "CNaVT B2"],
    ['Wat betekent "Het maakt niet uit"?', "Alltag", "Dagelijkse uitdrukking:", "Tidak masalah / tidak apa-apa", "Saya tidak mengerti sama sekali", "Tolong ulangi lebih pelan", "Di mana pintu keluar?", "tidak masalah", "it does not matter", "Geen probleem hoor, het maakt niet uit!", "Ungkapan umum kehidupan sehari-hari.", 1, "vocab", "NT2 A1"],
    ["Hij loopt al tien jaar in Nederland ( \uFF3F\uFF3F ) hij spreekt vloeiend.", "Voegwoord", "Voegwoord met juiste verwoording:", "en", "hoewel", "tenzij", "indien", "dan berbicara fasih", "and speaks fluently", "Ze werkt hard en boekt goede resultaten.", "en = dan (penghubung setara).", 1, "grammar", "NT2 A1"],
    ["De sollicitatiebrief", "Werk", "Document dat je stuurt wanneer je op een baan reageert:", "Surat lamaran kerja", "Resi pengiriman barang", "Kuitansi pembayaran sewa", "Kartu pelajar", "surat lamaran kerja", "cover/application letter", "Vergeet niet je cv en sollicitatiebrief op te sturen.", "solliciteren = melamar pekerjaan.", 2, "vocab", "NT2 B1"],
    ["Je hoeft je niet te ( \uFF3F\uFF3F ); we hebben tijd genoeg.", "Reflectief", 'Kies het juiste reflexieve werkwoord ("terburu-buru"):', "haasten", "verhuizen", "herinneren", "vervelen", "tidak perlu terburu-buru", "no need to hurry", "Ik moet me nu haasten om de bus te halen.", "zich haasten = terburu-buru.", 2, "grammar", "NT2 B1"],
    ['"Hoewel het project vertraging opliep, bleef de kwaliteit hoog."', "Lezen B2", "Wat is de kernboodschap van deze zin?", "Proyek terlambat namun kualitas tetap tinggi", "Proyek selesai cepat tanpa mutu", "Tim membatalkan seluruh proyek", "Kualitas turun akibat biaya rendah", "meski tertunda mutu tetap terjaga", "delayed yet high quality", "Ondanks de vertraging werd het werk goed ontvangen.", "vertraging oplopen = mengalami keterlambatan.", 3, "reading", "CNaVT B2"],
    ["Tenzij er nog vragen zijn, sluiten we de sessie.", "C1/B2 Bindwoord", 'Betekenis van "tenzij":', "Kecuali jika / apabila tidak", "Selama waktu tersebut", "Sebaliknya daripada itu", "Karena alasan tersebut", "kecuali jika ada pertanyaan", "unless there are questions", "We vertrekken om 9 uur, tenzij het hard stormt.", "tenzij = unless.", 4, "grammar", "NT2 C1"],
    ["Gezelligheid", "Cultuur", "Typisch Nederlands begrip voor een warme, prettige sfeer:", "Suasana hangat & akrab bersama", "Kepadatan lalu lintas pagi", "Peraturan resmi kantor", "Tagihan listrik bulanan", "kehangatan kebersamaan", "cozy convivial togetherness", "Bedankt voor de gezelligheid gisterenavond!", "Konsep budaya kunci Belanda.", 2, "vocab", "NT2 B1"],
    ["Mag ik iets ( \uFF3F\uFF3F ) over de planning?", "Beleefd", 'Correcte werkwoordsvorm na modaal werkwoord "mag":', "vragen", "vraag", "vraagt", "gevraagd", "bolehkah saya bertanya sesuatu", "may I ask something", "Mag ik alstublieft het raam openen?", "Setelah modalverb (mag/kan/wil) + hele werkwoord (infinitief).", 1, "grammar", "NT2 A1"],
    ["Met de deur in huis vallen", "Spreekwoord C2", "Betekenis van dit Nederlandse spreekwoord:", "Langsung ke pokok pembicaraan tanpa basa-basi", "Merusak pintu rumah tanpa sengaja", "Datang terlambat ke acara resmi", "Menutup rahasia rapat perusahaan", "langsung ke inti pembicaraan", "get straight to the point", "Laat ik maar meteen met de deur in huis vallen: het plan is goedgekeurd.", "Spreekwoord penutur asli Belanda (CNaVT/NT2 Native).", 5, "vocab", "NT2 Native"],
    ["Niettemin blijft voorzichtigheid geboden bij deze beslissing.", "Formeel C1-C2", 'Betekenis en register van "niettemin":', "Meskipun demikian / namun tetap (laras resmi)", "Sebagai akibat langsung tanpa syarat", "Hanya berlaku pada minggu pertama", "Sebelum diskusi dimulai", "meskipun demikian", "nevertheless / nonetheless", "De cijfers zijn gunstig; niettemin blijven we alert.", "Kata hubung resmi laras akademik/C2.", 4, "reading", "CNaVT C1"],
    ["Door de bomen het bos niet meer zien", "Idioom C2", "Wanneer gebruik je deze uitdrukking?", "Saat terlalu banyak detail hingga lupa gambaran besarnya", "Saat tersesat di taman kota malam hari", "Saat pohon di jalan menghalangi lampu lalu lintas", "Saat menyelesaikan proyek tepat waktu", "bingung karena terlalu banyak detail", "cannot see the forest for the trees", "Door alle regels zag de ondernemer door de bomen het bos niet meer.", "Ungkapan klasik penutur asli Belanda.", 5, "reading", "NL Native"]
  ];
  var AR_ROWS = [
    ["\u0627\u0644\u0633\u064E\u0651\u0644\u064E\u0627\u0645\u064F \u0639\u064E\u0644\u064E\u064A\u0652\u0643\u064F\u0645\u0652", "as-sal\u0101mu \u02BFalaykum", "Balasan salam standar paling sopan dalam Bahasa Arab:", "\u0648\u064E\u0639\u064E\u0644\u064E\u064A\u0652\u0643\u064F\u0645\u064F \u0627\u0644\u0633\u064E\u0651\u0644\u064E\u0627\u0645\u064F", "\u0625\u0650\u0644\u064E\u0649 \u0627\u0644\u0644\u0650\u0651\u0642\u064E\u0627\u0621\u0650", "\u0634\u064F\u0643\u0652\u0631\u064B\u0627 \u062C\u064E\u0632\u0650\u064A\u0644\u064B\u0627", "\u0645\u064E\u0639\u064E \u0627\u0644\u0633\u064E\u0651\u0644\u064E\u0627\u0645\u064E\u0629\u0650", "semoga keselamatan atas kalian juga", "and peace be upon you too", "\u0627\u0644\u0633\u064E\u0651\u0644\u064E\u0627\u0645\u064F \u0639\u064E\u0644\u064E\u064A\u0652\u0643\u064F\u0645\u0652 \u0648\u064E\u0631\u064E\u062D\u0652\u0645\u064E\u0629\u064F \u0627\u0644\u0644\u0647\u0650.", "Balasan wajib salam dalam pergaulan Arab.", 1, "vocab", "APT A1"],
    ["\u0634\u064F\u0643\u0652\u0631\u064B\u0627 \u062C\u064E\u0632\u0650\u064A\u0644\u064B\u0627", "syukran jaz\u012Blan", "Arti ungkapan terima kasih ini & respons wajarnya:", "Terima kasih banyak (\u0639\u064E\u0641\u0652\u0648\u064B\u0627)", "Sampai jumpa besok", "Saya tidak paham", "Silakan masuk kamar", "terima kasih banyak", "thank you very much", "\u0634\u064F\u0643\u0652\u0631\u064B\u0627 \u062C\u064E\u0632\u0650\u064A\u0644\u064B\u0627 \u0639\u064E\u0644\u064E\u0649 \u0645\u064F\u0633\u064E\u0627\u0639\u064E\u062F\u064E\u062A\u0650\u0643\u064E.", "\u0639\u064E\u0641\u0652\u0648\u064B\u0627 (afwan) = sama-sama.", 1, "vocab", "APT A1"],
    ["\u0623\u064E\u0646\u064E\u0627 \u0637\u064E\u0627\u0644\u0650\u0628\u064C \u0641\u0650\u064A ( \uFF3F\uFF3F )", "an\u0101 \u1E6D\u0101libun f\u012B...", 'Pilih kata untuk "universitas":', "\u0627\u0644\u0652\u062C\u064E\u0627\u0645\u0650\u0639\u064E\u0629\u0650", "\u0627\u0644\u0652\u0645\u064E\u0637\u0652\u0628\u064E\u062E\u0650", "\u0627\u0644\u0633\u064F\u0651\u0648\u0642\u0650", "\u0627\u0644\u0652\u0645\u064F\u0633\u0652\u062A\u064E\u0634\u0652\u0641\u064E\u0649", "mahasiswa di universitas", "student at the university", "\u0623\u064E\u062F\u0652\u0631\u064F\u0633\u064F \u0627\u0644\u0644\u064F\u0651\u063A\u064E\u0629\u064E \u0627\u0644\u0652\u0639\u064E\u0631\u064E\u0628\u0650\u064A\u064E\u0651\u0629\u064E \u0641\u0650\u064A \u0627\u0644\u0652\u062C\u064E\u0627\u0645\u0650\u0639\u064E\u0629\u0650.", "Huruf jar \u0641\u0650\u064A membuat isim sesudahnya majrur (kasrah).", 1, "vocab", "APT A1"],
    ["( \uFF3F\uFF3F ) \u0643\u0650\u062A\u064E\u0627\u0628\u064C \u062C\u064E\u062F\u0650\u064A\u062F\u064C", "... kit\u0101bun jad\u012Bdun", 'Isim Isyarah (kata tunjuk) untuk benda maskulin tunggal "Ini":', "\u0647\u064E\u0630\u064E\u0627", "\u0647\u064E\u0630\u0650\u0647\u0650", "\u062A\u0650\u0644\u0652\u0643\u064E", "\u0647\u064E\u0624\u064F\u0644\u064E\u0627\u0621\u0650", "ini adalah buku baru", "this is a new book", "\u0647\u064E\u0630\u064E\u0627 \u0642\u064E\u0644\u064E\u0645\u064C \u0648\u064E\u0647\u064E\u0630\u0650\u0647\u0650 \u0645\u0650\u0633\u0652\u0637\u064E\u0631\u064E\u0629\u064C.", "\u0643\u0650\u062A\u064E\u0627\u0628\u064C adalah mudzakkar -> pakai \u0647\u064E\u0630\u064E\u0627 (h\u0101dz\u0101).", 1, "grammar", "APT A1"],
    ["( \uFF3F\uFF3F ) \u0645\u064E\u062F\u0652\u0631\u064E\u0633\u064E\u0629\u064C \u0643\u064E\u0628\u0650\u064A\u0631\u064E\u0629\u064C", "... madrasatun kab\u012Bratun", "Isim Isyarah untuk benda feminin (\u062A\u0627\u0621 \u0645\u0631\u0628\u0648\u0637\u0629 \u0629) tunggal:", "\u0647\u064E\u0630\u0650\u0647\u0650", "\u0647\u064E\u0630\u064E\u0627", "\u0630\u064E\u0644\u0650\u0643\u064E", "\u0623\u064E\u0646\u0652\u062A\u064E", "ini adalah sekolah besar", "this is a big school", "\u0647\u064E\u0630\u0650\u0647\u0650 \u0633\u064E\u064A\u064E\u0651\u0627\u0631\u064E\u0629\u064C \u0633\u064E\u0631\u0650\u064A\u0639\u064E\u0629\u064C.", "\u0645\u064E\u062F\u0652\u0631\u064E\u0633\u064E\u0629 berakhir \u0629 (muannats) -> memakai \u0647\u064E\u0630\u0650\u0647\u0650 (h\u0101dzihi).", 1, "grammar", "APT A1"],
    ["\u0628\u064E\u064A\u0652\u062A\u064C / \u0627\u0644\u0652\u0628\u064E\u064A\u0652\u062A\u064F", "tanw\u012Bn vs alif-l\u0101m", 'Apa perbedaan tanda "\u0627\u0644" dengan tanw\u012Bn (\u0640\u064C) pada kata benda Arab?', '"\u0627\u0644" menandai makna spesifik (tertentu) tanpa tanw\u012Bn', '"\u0627\u0644" hanya untuk kata kerja lampau', "Tanw\u012Bn membuat kata menjadi jamak", "Keduanya hanya untuk kota besar", "makrifah (tertentu) vs nakirah", 'definite "the" vs indefinite "a"', "\u0627\u0644\u0652\u0643\u0650\u062A\u064E\u0627\u0628\u064F \u0639\u064E\u0644\u064E\u0649 \u0627\u0644\u0652\u0645\u064E\u0643\u0652\u062A\u064E\u0628\u0650.", "Dalam tata bahasa Arab, \u0627\u0644 dan tanw\u012Bn tidak pernah bergabung.", 1, "script", "APT A1"],
    ["\u0630\u064E\u0647\u064E\u0628\u064E \u0623\u064E\u062D\u0652\u0645\u064E\u062F\u064F \u0625\u0650\u0644\u064E\u0649 \u0627\u0644\u0652\u0645\u064E\u0643\u0652\u062A\u064E\u0628\u064E\u0629\u0650 \u0623\u064E\u0645\u0652\u0633\u0650", "fi\u02BFil m\u0101\u1E0D\u012B", "Kata kerja \u0630\u064E\u0647\u064E\u0628\u064E menunjukkan bentuk waktu:", "Lampau (Fi\u2019il Madhi \u2014 telah pergi)", "Sedang terjadi (Mudhori\u2019)", "Perintah (Amr)", "Masa depan jauh", "telah pergi kemarin", "went to the library yesterday", "\u0643\u064E\u062A\u064E\u0628\u064E \u0627\u0644\u0637\u064E\u0651\u0627\u0644\u0650\u0628\u064F \u0627\u0644\u062F\u064E\u0651\u0631\u0652\u0633\u064E \u0623\u064E\u0645\u0652\u0633\u0650.", "Kata keterangan \u0623\u064E\u0645\u0652\u0633\u0650 (kemarin) berpasangan dengan Fi\u2019il Madhi.", 1, "grammar", "APT A2"],
    ["\u064A\u064E\u0643\u0652\u062A\u064F\u0628\u064F \u0627\u0644\u0637\u064E\u0651\u0627\u0644\u0650\u0628\u064F \u0627\u0644\u0631\u0650\u0651\u0633\u064E\u0627\u0644\u064E\u0629\u064E \u0627\u0644\u0622\u0646\u064E", "fi\u02BFil mu\u1E0D\u0101ri\u02BF", "Bentuk waktu dari kata kerja \u064A\u064E\u0643\u0652\u062A\u064F\u0628\u064F:", "Sedang / akan menulis (Mudhori\u2019)", "Telah menulis minggu lalu", "Jangan menulis!", "Tulisan yang dicetak", "sedang menulis sekarang", "is writing the letter now", "\u064A\u064E\u0642\u0652\u0631\u064E\u0623\u064F \u0623\u064E\u062E\u0650\u064A \u0627\u0644\u0652\u062C\u064E\u0631\u0650\u064A\u062F\u064E\u0629\u064E \u0643\u064F\u0644\u064E\u0651 \u0635\u064E\u0628\u064E\u0627\u062D\u064D.", "Awalan \u064A\u064E\u0640 pada fi\u2019il menunjukkan mudhori\u2019 (sekarang/rutin).", 2, "grammar", "APT A2"],
    ["\u0643\u064E\u064A\u0652\u0641\u064E \u062D\u064E\u0627\u0644\u064F\u0643\u064E\u061F \u2014 \u0628\u0650\u062E\u064E\u064A\u0652\u0631\u064D \u0648\u064E( \uFF3F\uFF3F )", "kayfa \u1E25\u0101luka", "Kelanjutan frasa baku saat menjawab kabar:", "\u0627\u0644\u0652\u062D\u064E\u0645\u0652\u062F\u064F \u0644\u0650\u0644\u064E\u0651\u0647\u0650", "\u0645\u0650\u0646\u0652 \u0641\u064E\u0636\u0652\u0644\u0650\u0643\u064E", "\u0645\u064E\u0627 \u0627\u0633\u0652\u0645\u064F\u0643\u064E", "\u0643\u064E\u0645\u0650 \u0627\u0644\u0633\u064E\u0651\u0627\u0639\u064E\u0629\u064F", "baik, alhamdulillah", "fine, praise be to God", "\u0623\u064E\u0646\u064E\u0627 \u0628\u0650\u062E\u064E\u064A\u0652\u0631\u064D \u0648\u064E\u0627\u0644\u0652\u062D\u064E\u0645\u0652\u062F\u064F \u0644\u0650\u0644\u064E\u0651\u0647\u0650\u060C \u0648\u064E\u0623\u064E\u0646\u0652\u062A\u064E\u061F", "Respons natural sehari-hari di negara Arab.", 1, "vocab", "APT A1"],
    ["\u0628\u064E\u0627\u0628\u064F ( \uFF3F\uFF3F ) \u0645\u064E\u0641\u0652\u062A\u064F\u0648\u062D\u064C", "i\u1E0D\u0101fah", 'Dalam susunan Idhofah (mudhof ilaih majrur), pilih bentuk yang benar untuk "pintu kelas":', "\u0627\u0644\u0652\u0641\u064E\u0635\u0652\u0644\u0650", "\u0627\u0644\u0652\u0641\u064E\u0635\u0652\u0644\u064F", "\u0627\u0644\u0652\u0641\u064E\u0635\u0652\u0644\u064E", "\u0641\u064E\u0635\u0652\u0644\u064B\u0627", "pintu kelas terbuka", "the classroom door is open", "\u0645\u0650\u0641\u0652\u062A\u064E\u0627\u062D\u064F \u0627\u0644\u0633\u064E\u0651\u064A\u064E\u0651\u0627\u0631\u064E\u0629\u0650 \u0639\u064E\u0644\u064E\u0649 \u0627\u0644\u0637\u064E\u0651\u0627\u0648\u0650\u0644\u064E\u0629\u0650.", "Mudhof ilaih selalu berstatus majrur (kasrah).", 2, "grammar", "APT B1"],
    ["\u0644\u064E\u0645\u0652 ( \uFF3F\uFF3F ) \u0627\u0644\u0637\u064E\u0651\u0627\u0644\u0650\u0628\u064F \u0639\u064E\u0646\u0650 \u0627\u0644\u062F\u064E\u0651\u0631\u0652\u0633\u0650", "jazm", 'Setelah huruf \u0646\u0641\u064A "\u0644\u064E\u0645\u0652", fi\u2019il mudhori\u2019 menjadi majzum (sukun):', "\u064A\u064E\u063A\u0650\u0628\u0652", "\u064A\u064E\u063A\u0650\u064A\u0628\u064F", "\u064A\u064E\u063A\u0650\u064A\u0628\u064E", "\u063A\u064E\u0627\u0628\u064E", "tidak absen dari pelajaran", "did not miss the lesson", "\u0644\u064E\u0645\u0652 \u064A\u064E\u062D\u0652\u0636\u064F\u0631\u0652 \u0627\u0644\u0652\u0645\u064F\u0648\u064E\u0638\u064E\u0651\u0641\u064F \u0627\u0645\u0652\u0633\u0650.", "\u0644\u064E\u0645\u0652 membalik makna mudhori\u2019 ke lampau dengan akhiran sukun.", 2, "grammar", "APT B1"],
    ["\u0627\u0644\u0652\u0645\u064F\u0637\u064E\u0627\u0644\u064E\u0639\u064E\u0629\u064F \u062A\u064F\u0648\u064E\u0633\u0650\u0651\u0639\u064F \u0645\u064E\u062F\u064E\u0627\u0631\u0650\u0643\u064E \u0627\u0644\u0625\u0650\u0646\u0652\u0633\u064E\u0627\u0646\u0650", "reading B1", "Apa makna kosakata utama \u0627\u0644\u0652\u0645\u064F\u0637\u064E\u0627\u0644\u064E\u0639\u064E\u0629\u064F?", "Kegiatan membaca / menelaah bacaan", "Berlari di stadion", "Berbelanja di pasar malam", "Tidur larut malam", "membaca / literasi", "reading / extensive study", "\u062A\u064F\u0634\u064E\u062C\u0650\u0651\u0639\u064F \u0627\u0644\u0652\u0645\u064E\u062F\u0652\u0631\u064E\u0633\u064E\u0629\u064F \u0639\u064E\u0644\u064E\u0649 \u0627\u0644\u0652\u0645\u064F\u0637\u064E\u0627\u0644\u064E\u0639\u064E\u0629\u0650 \u0627\u0644\u0652\u064A\u064E\u0648\u0652\u0645\u0650\u064A\u064E\u0651\u0629\u0650.", "Sering keluar pada soal pemahaman teks APT B1.", 2, "reading", "APT B1"],
    ["\u0625\u0650\u0646\u064E\u0651 \u0627\u0644\u0652\u0639\u0650\u0644\u0652\u0645\u064E ( \uFF3F\uFF3F )", "inna wa akhw\u0101tuha", 'Huruf \u062A\u064E\u0648\u0652\u0643\u0650\u064A\u062F "\u0625\u0650\u0646\u064E\u0651" menashabkan isim (\u0627\u0644\u0652\u0639\u0650\u0644\u0652\u0645\u064E) dan merafa\u2019kan khabar:', "\u0646\u064F\u0648\u0631\u064C", "\u0646\u064F\u0648\u0631\u064D", "\u0646\u064F\u0648\u0631\u064B\u0627", "\u0646\u064F\u0648\u0631\u0650", "sesungguhnya ilmu adalah cahaya", "indeed knowledge is light", "\u0625\u0650\u0646\u064E\u0651 \u0627\u0644\u0644\u064E\u0651\u0647\u064E \u063A\u064E\u0641\u064F\u0648\u0631\u064C \u0631\u064E\u062D\u0650\u064A\u0645\u064C.", "\u0625\u0650\u0646\u064E\u0651: isim fathah, khabar dhommah.", 2, "grammar", "APT B1"],
    ["\u0627\u0644\u0652\u0623\u064E\u0628\u0652\u062D\u064E\u0627\u062B\u064F \u0627\u0644\u0652\u0639\u0650\u0644\u0652\u0645\u0650\u064A\u064E\u0651\u0629\u064F", "jamak taksir", "Apa arti frasa jamak standar APT B2 ini?", "Penelitian-penelitian ilmiah", "Peta jalan tol kota", "Peraturan lalu lintas baru", "Jadwal keberangkatan kapal", "riset ilmiah", "scientific research studies", "\u062A\u064F\u0633\u064E\u0627\u0647\u0650\u0645\u064F \u0627\u0644\u0652\u0623\u064E\u0628\u0652\u062D\u064E\u0627\u062B\u064F \u0627\u0644\u0652\u0639\u0650\u0644\u0652\u0645\u0650\u064A\u064E\u0651\u0629\u064F \u0641\u0650\u064A \u062A\u064E\u0642\u064E\u062F\u064F\u0651\u0645\u0650 \u0627\u0644\u0637\u0650\u0651\u0628\u0650\u0651.", "\u0628\u064E\u062D\u0652\u062B -> jamak \u0623\u064E\u0628\u0652\u062D\u064E\u0627\u062B.", 3, "vocab", "APT B2"],
    ["\u0643\u064E\u0627\u0646\u064E \u0627\u0644\u0652\u062C\u064E\u0648\u064F\u0651 ( \uFF3F\uFF3F ) \u0641\u0650\u064A \u0627\u0644\u0635\u064E\u0651\u0628\u064E\u0627\u062D\u0650", "k\u0101na wa akhw\u0101tuha", '"\u0643\u064E\u0627\u0646\u064E" merafa\u2019kan isim dan menashabkan khabar (fathah tanw\u012Bn):', "\u0628\u064E\u0627\u0631\u0650\u062F\u064B\u0627", "\u0628\u064E\u0627\u0631\u0650\u062F\u064C", "\u0628\u064E\u0627\u0631\u0650\u062F\u064D", "\u0628\u064E\u0631\u0652\u062F\u064F", "cuaca dingin pada pagi hari", "weather was cold in the morning", "\u0643\u064E\u0627\u0646\u064E \u0627\u0644\u0650\u0627\u0645\u0652\u062A\u0650\u062D\u064E\u0627\u0646\u064F \u0633\u064E\u0647\u0652\u0644\u064B\u0627.", "Khabar \u0643\u064E\u0627\u0646\u064E berharakat manshub (\u0628\u064E\u0627\u0631\u0650\u062F\u064B\u0627).", 2, "grammar", "APT B1"],
    ["\u0627\u0644\u062A\u064E\u0651\u0639\u064E\u0627\u0648\u064F\u0646\u064F \u0628\u064E\u064A\u0652\u0646\u064E \u0623\u064E\u0641\u0652\u0631\u064E\u0627\u062F\u0650 \u0627\u0644\u0652\u0641\u064E\u0631\u0650\u064A\u0642\u0650 \u064A\u064F\u0624\u064E\u062F\u0650\u0651\u064A \u0625\u0650\u0644\u064E\u0649 \u0627\u0644\u0646\u064E\u0651\u062C\u064E\u0627\u062D\u0650", "reading B2", "Kesimpulan kalimat ini adalah:", "Kerja sama tim membawa kepada kesuksesan", "Setiap orang harus bekerja sendirian", "Kesuksesan tidak memerlukan kerja tim", "Anggota tim sering berselisih paham", "kolaborasi tim menuju sukses", "teamwork leads to success", "\u0628\u0650\u0627\u0644\u062A\u064E\u0651\u0639\u064E\u0627\u0648\u064F\u0646\u0650 \u064A\u064E\u062A\u064E\u062D\u064E\u0642\u064E\u0651\u0642\u064F \u0627\u0644\u0625\u0650\u0646\u0652\u062C\u064E\u0627\u0632\u064F \u0627\u0644\u0652\u0643\u064E\u0628\u0650\u064A\u0631\u064F.", "\u0627\u0644\u062A\u064E\u0651\u0639\u064E\u0627\u0648\u064F\u0646\u064F = gotong royong / kolaborasi.", 2, "reading", "APT B2"],
    ["\u0645\u064E\u062A\u064E\u0649 \u064A\u064E\u0628\u0652\u062F\u064E\u0623\u064F \u0627\u0644\u0650\u0627\u062C\u0652\u062A\u0650\u0645\u064E\u0627\u0639\u064F\u061F", "question word", "Arti kata tanya \u0645\u064E\u062A\u064E\u0649 dalam percakapan kerja:", "Kapan rapat dimulai?", "Di mana rapat dimulai?", "Siapa pemimpin rapat?", "Mengapa rapat ditunda?", "kapan", "when does the meeting start?", "\u0645\u064E\u062A\u064E\u0649 \u0645\u064E\u0648\u0652\u0639\u0650\u062F\u064F \u0627\u0644\u0633\u064E\u0651\u0641\u064E\u0631\u0650\u061F", "\u0645\u064E\u062A\u064E\u0649 = kapan; \u0623\u064E\u064A\u0652\u0646\u064E = di mana; \u0645\u064E\u0646\u0652 = siapa.", 1, "vocab", "APT A1"],
    ["\u0644\u064E\u0646\u0652 ( \uFF3F\uFF3F ) \u0627\u0644\u0652\u0645\u064F\u062C\u0652\u062A\u064E\u0647\u0650\u062F\u064F \u0639\u064E\u0646\u0652 \u0647\u064E\u062F\u064E\u0641\u0650\u0647\u0650", "na\u1E63b", 'Setelah "\u0644\u064E\u0646\u0652" (tidak akan pernah), fi\u2019il mudhori\u2019 berakhir fathah (manshub):', "\u064A\u064E\u062A\u064E\u0631\u064E\u0627\u062C\u064E\u0639\u064E", "\u064A\u064E\u062A\u064E\u0631\u064E\u0627\u062C\u064E\u0639\u064F", "\u064A\u064E\u062A\u064E\u0631\u064E\u0627\u062C\u064E\u0639\u0652", "\u062A\u064E\u0631\u064E\u0627\u062C\u064E\u0639\u064E", "orang tekun tidak akan mundur", "hardworker will never step back", "\u0644\u064E\u0646\u0652 \u0623\u064E\u0633\u0652\u062A\u064E\u0633\u0652\u0644\u0650\u0645\u064E \u0644\u0650\u0644\u0635\u064F\u0651\u0639\u064F\u0648\u0628\u064E\u0627\u062A\u0650.", "\u0644\u064E\u0646\u0652 + \u0645\u0636\u0627\u0631\u0639 \u0645\u0646\u0635\u0648\u0628.", 3, "grammar", "APT B2"],
    ["\u0627\u0644\u0650\u0627\u0633\u0652\u062A\u0650\u062F\u064E\u0627\u0645\u064E\u0629\u064F \u0627\u0644\u0652\u0628\u0650\u064A\u0626\u0650\u064A\u064E\u0651\u0629\u064F", "vocab C1", "Padanan istilah modern yang muncul dalam teks akademik APT C1:", "Keberlanjutan lingkungan hidup", "Kebisingan mesin pabrik", "Kekurangan air hujan", "Perluasan jalan raya", "keberlanjutan lingkungan", "environmental sustainability", "\u062A\u064E\u0647\u0652\u062A\u064E\u0645\u064F\u0651 \u0627\u0644\u062F\u064F\u0651\u0648\u064E\u0644\u064F \u0628\u0650\u0627\u0644\u062A\u064E\u0651\u0646\u0652\u0645\u0650\u064A\u064E\u0629\u0650 \u0648\u064E\u0627\u0644\u0650\u0627\u0633\u0652\u062A\u0650\u062F\u064E\u0627\u0645\u064E\u0629\u0650.", "\u0627\u0633\u062A\u062F\u0627\u0645\u0629 = sustainability.", 4, "vocab", "APT C1"],
    ["\u0628\u0650\u0627\u0644\u0652\u0625\u0650\u0636\u064E\u0627\u0641\u064E\u0629\u0650 \u0625\u0650\u0644\u064E\u0649 \u0630\u064E\u0644\u0650\u0643\u064E", "connective", "Fungsi ungkapan transisi teks berita/esai Arab ini:", "Di samping itu / Selain itu", "Bertentangan dengan hal itu", "Sebagai akibat akhir saja", "Sebelum kejadian itu berlangsung", "selain itu", "in addition to that", "\u0628\u0650\u0627\u0644\u0652\u0625\u0650\u0636\u064E\u0627\u0641\u064E\u0629\u0650 \u0625\u0650\u0644\u064E\u0649 \u0630\u064E\u0644\u0650\u0643\u064E\u060C \u064A\u064E\u062C\u0650\u0628\u064F \u062A\u064E\u0637\u0652\u0648\u0650\u064A\u0631\u064F \u0627\u0644\u0652\u0645\u064E\u0647\u064E\u0627\u0631\u064E\u0627\u062A\u0650.", "Penghubung argumen penting untuk APT B2\u2013C1.", 4, "reading", "APT C1"],
    ["\u0637\u064E\u0627\u0644\u0650\u0628\u064E\u0627\u0646\u0650 \u0645\u064F\u062C\u0652\u062A\u064E\u0647\u0650\u062F\u064E\u0627\u0646\u0650", "mutsanna", "Akhiran \u0640\u064E\u0627\u0646\u0650 pada dua kata tersebut menunjukkan jumlah:", "Dua orang (bentuk mutsanna / dual)", "Satu orang tunggal", "Lebih dari sepuluh orang", "Benda tak hidup jamak", "dua pelajar tekun", "two diligent students", "\u0642\u064E\u0631\u064E\u0623\u0652\u062A\u064F \u0643\u0650\u062A\u064E\u0627\u0628\u064E\u064A\u0652\u0646\u0650 \u0647\u064E\u0630\u064E\u0627 \u0627\u0644\u0634\u064E\u0651\u0647\u0652\u0631\u064E.", "Bahasa Arab memiliki bentuk khusus untuk jumlah 2 (\u0627\u0644\u0645\u062B\u0646\u0649).", 2, "grammar", "APT A2"],
    ["\u0627\u0644\u0652\u0645\u064F\u062D\u064E\u0627\u0641\u064E\u0638\u064E\u0629\u064F \u0639\u064E\u0644\u064E\u0649 \u0627\u0644\u0635\u0650\u0651\u062D\u064E\u0651\u0629\u0650", "reading A2", "Arti frasa sehari-hari ini:", "Menjaga kesehatan", "Membeli pakaian baru", "Menulis surat izin", "Membersihkan halaman", "menjaga kesehatan", "maintaining health", "\u0627\u0644\u0631\u0650\u0651\u064A\u064E\u0627\u0636\u064E\u0629\u064F \u0636\u064E\u0631\u064F\u0648\u0631\u0650\u064A\u064E\u0651\u0629\u064C \u0644\u0650\u0644\u0652\u0645\u064F\u062D\u064E\u0627\u0641\u064E\u0638\u064E\u0629\u0650 \u0639\u064E\u0644\u064E\u0649 \u0627\u0644\u0635\u0650\u0651\u062D\u064E\u0651\u0629\u0650.", "\u062D\u064E\u0627\u0641\u064E\u0638\u064E \u0639\u064E\u0644\u064E\u0649 = memelihara/menjaga.", 2, "vocab", "APT A2"],
    ["\u0646\u064E\u0639\u064E\u0645\u0652\u060C \u0623\u064E\u062A\u064E\u0643\u064E\u0644\u064E\u0651\u0645\u064F \u0642\u064E\u0644\u0650\u064A\u0644\u064B\u0627", "dialog A1", "Kapan jawaban ini digunakan?", "Saat ditanya apakah bisa berbicara suatu bahasa sedikit-sedikit", "Saat memesan kamar hotel", "Saat menanyakan harga tiket", "Saat menolak tawaran makan", "ya, saya bicara sedikit", "yes, I speak a little", "\u0647\u064E\u0644\u0652 \u062A\u064E\u062A\u064E\u0643\u064E\u0644\u064E\u0651\u0645\u064F \u0627\u0644\u0652\u0639\u064E\u0631\u064E\u0628\u0650\u064A\u064E\u0651\u0629\u064E\u061F \u2014 \u0646\u064E\u0639\u064E\u0645\u0652\u060C \u0642\u064E\u0644\u0650\u064A\u0644\u064B\u0627.", "Frasa pemula yang sangat praktis.", 1, "vocab", "APT A1"],
    ['"\u0631\u064E\u063A\u0652\u0645\u064E \u0627\u0644\u062A\u064E\u0651\u062D\u064E\u062F\u0650\u0651\u064A\u064E\u0627\u062A\u0650\u060C \u062D\u064E\u0642\u064E\u0651\u0642\u064E \u0627\u0644\u0652\u0641\u064E\u0631\u0650\u064A\u0642\u064F \u0625\u0650\u0646\u0652\u062C\u064E\u0627\u0632\u064B\u0627 \u0639\u064E\u0638\u0650\u064A\u0645\u064B\u0627"', "reading C1", "Inti kalimat C1 ini adalah:", "Meskipun ada tantangan, tim meraih pencapaian besar", "Karena tantangan berat, tim menyerah", "Tim tidak menghadapi rintangan apa pun", "Pencapaian itu terjadi tanpa usaha tim", "walau ada tantangan, tim meraih prestasi", "despite challenges, achieved greatness", "\u0646\u064E\u062C\u064E\u062D\u064E \u0627\u0644\u0652\u0645\u064E\u0634\u0652\u0631\u064F\u0648\u0639\u064F \u0631\u064E\u063A\u0652\u0645\u064E \u0627\u0644\u062A\u064E\u0651\u062D\u064E\u062F\u0650\u0651\u064A\u064E\u0627\u062A\u0650 \u0627\u0644\u0652\u0645\u064E\u0627\u0644\u0650\u064A\u064E\u0651\u0629\u0650.", "\u0631\u064E\u063A\u0652\u0645\u064E = meskipun/terlepas dari.", 4, "reading", "APT C1"],
    ["\u0627\u0644\u0635\u064E\u0651\u0628\u0652\u0631\u064F \u0645\u0650\u0641\u0652\u062A\u064E\u0627\u062D\u064F \u0627\u0644\u0652\u0641\u064E\u0631\u064E\u062C\u0650", "hikmah C2", "Makna pepatah klasik Arab yang sangat dikenal penutur asli:", "Kesabaran adalah kunci jalan keluar / kelapangan", "Pintu perpustakaan terbuka pagi hari", "Perjalanan jauh memerlukan peta baru", "Bekerja keras tanpa beristirahat", "kesabaran kunci keberhasilan", "patience is the key to relief", "\u062A\u064E\u0630\u064E\u0643\u064E\u0651\u0631\u0652 \u062F\u064E\u0627\u0626\u0650\u0645\u064B\u0627 \u0623\u064E\u0646\u064E\u0651 \u0627\u0644\u0635\u064E\u0651\u0628\u0652\u0631\u064E \u0645\u0650\u0641\u0652\u062A\u064E\u0627\u062D\u064F \u0627\u0644\u0652\u0641\u064E\u0631\u064E\u062C\u0650.", "Pepatah Arab fusha tingkat tinggi (Native Level).", 5, "vocab", "APT Native"],
    ["\u0648\u064E\u0636\u064E\u0639\u064E \u0627\u0644\u0646\u064F\u0651\u0642\u064E\u0627\u0637\u064E \u0639\u064E\u0644\u064E\u0649 \u0627\u0644\u0652\u062D\u064F\u0631\u064F\u0648\u0641\u0650", "idiom C2", 'Arti ungkapan idiomatis penutur asli "meletakkan titik di atas huruf":', "Menjelaskan sesuatu secara tegas, tuntas, dan terang benderang", "Menulis huruf Arab tanpa tanda baca sama sekali", "Menutup berkas rapat sebelum waktunya", "Membaca naskah puisi klasik dengan cepat", "menjelaskan sejelas-jelasnya", "clarify things down to the last detail", "\u062C\u064E\u0627\u0621\u064E \u0627\u0644\u062A\u064E\u0651\u0642\u0652\u0631\u0650\u064A\u0631\u064F \u0644\u0650\u064A\u064E\u0636\u064E\u0639\u064E \u0627\u0644\u0646\u064F\u0651\u0642\u064E\u0627\u0637\u064E \u0639\u064E\u0644\u064E\u0649 \u0627\u0644\u0652\u062D\u064F\u0631\u064F\u0648\u0641\u0650.", "Idiom sastra & jurnalistik Arab modern.", 5, "reading", "APT Native"]
  ];
  var FR_ROWS = [
    ["Bonjour ! Comment allez-vous ?", "DELF A1", "R\xE9ponse polie standard \xE0 cette question:", "Je vais tr\xE8s bien, merci !", "J\u2019ai vingt-deux ans.", "Le train arrive \xE0 midi.", "Il fait beau aujourd\u2019hui.", "Saya sangat baik, terima kasih!", "I am very well, thank you!", "Bonjour Madame, je vais bien, merci et vous ?", "Formule de politesse essentielle (DELF A1).", 1, "vocab", "DELF A1"],
    ["J\u2019habite ( \uFF3F\uFF3F ) Paris, ( \uFF3F\uFF3F ) France.", "Pr\xE9positions", "Pr\xE9position pour une ville vs un pays f\xE9minin:", "\xE0 ... en ...", "en ... au ...", "au ... \xE0 ...", "de ... dans ...", "tinggal di Paris, di Prancis", "live in Paris, in France", "Elle travaille \xE0 Lyon, en France.", 'Kota memakai "\xE0"; negara feminin (la France) memakai "en".', 1, "grammar", "DELF A1"],
    ["Vous ( \uFF3F\uFF3F ) fran\xE7ais et anglais ?", "Verbe parler", 'Conjugaison correcte du verbe "parler" avec "vous":', "parlez", "parlons", "parles", "parlent", "Anda berbicara bahasa Prancis", "do you speak French", "Nous parlons japonais en classe.", 'Akhiran konjugasi "-ez" berpasangan dengan subjek "vous".', 1, "grammar", "DELF A1"],
    ["Il boit ( \uFF3F\uFF3F ) caf\xE9 le matin.", "Article partitif", 'Article partitif devant le nom masculin "caf\xE9":', "du", "de la", "des", "de l\u2019", "minum kopi di pagi hari", "drinks coffee", "Elle prend de la confiture et du pain.", "de + le = du (jumlah tak tentu maskulin).", 1, "grammar", "DELF A1"],
    ["\xC9 / \xC8 / \xC7 : Gar\xE7on", "Orthographe", 'Quel r\xF4le joue la c\xE9dille (\xE7) dans "fran\xE7ais / gar\xE7on"?', 'Elle adoucit le "c" en son [s] devant a/o/u', "Elle rend la voyelle silencieuse", "Elle double toujours la consonne", "Elle indique toujours le pluriel", "membuat huruf c berbunyi [s]", 'softens "c" to [s] sound', "\xC7a va tr\xE8s bien, merci !", "Tanpa \xE7, c di depan a/o/u berbunyi [k].", 1, "script", "DELF A1"],
    ["Hier, nous ( \uFF3F\uFF3F ) au cin\xE9ma.", "Pass\xE9 compos\xE9", 'Pass\xE9 compos\xE9 du verbe "aller" (auxiliaire \xEAtre + accord):', "sommes all\xE9s", "avons all\xE9", "sommes all\xE9", "allions", "kemarin kami pergi ke bioskop", "yesterday we went", "Marie est all\xE9e \xE0 la gare.", 'Kata kerja gerak seperti aller memakai "\xEAtre" dan sesuai gender/jamak.', 2, "grammar", "DELF A2"],
    ["Quand j\u2019\xE9tais petit, je ( \uFF3F\uFF3F ) souvent du v\xE9lo.", "Imparfait", 'Habitude dans le pass\xE9 (Imparfait de "faire"):', "faisais", "ai fait", "ferai", "fais", "waktu kecil saya sering bersepeda", "used to ride a bike", "Autrefois, nous habitions \xE0 la campagne.", "Kebiasaan masa lalu memakai Imparfait (-ais).", 2, "grammar", "DELF A2"],
    ["La r\xE9union a lieu ( \uFF3F\uFF3F ) 9 heures ( \uFF3F\uFF3F ) salle B.", "DELF A2", "Indiquer l\u2019heure et le lieu:", "\xE0 ... en", "dans ... sur", "chez ... par", "depuis ... pour", "rapat berlangsung pukul 9 di ruang B", "meeting at 9 in room B", "Le cours commence \xE0 8h30.", '"\xE0" menunjukkan jam tepat.', 1, "vocab", "DELF A2"],
    ["Il faut que tu ( \uFF3F\uFF3F ) plus souvent.", "Subjonctif B1", 'Apr\xE8s "Il faut que", on utilise le subjonctif pr\xE9sent (venir/\xE9tudier):', "\xE9tudies", "\xE9tudieras", "\xE9tudiais", "\xE9tudier", "kamu harus belajar lebih sering", "you must study more often", "Il faut que nous soyons ponctuels.", "Il faut que + subjonctif menyatakan keharusan.", 2, "grammar", "DELF B1"],
    ["Tu vas \xE0 la biblioth\xE8que ? \u2014 Oui, ( \uFF3F\uFF3F ) vais.", "Pronom Y", 'Remplacer un lieu introduit par "\xE0" (\xE0 la biblioth\xE8que):', "j\u2019y", "j\u2019en", "je le", "je lui", "ya, saya pergi ke sana", "yes, I am going there", "J\u2019y travaille depuis trois ans.", '"y" menggantikan keterangan tempat ("di/ke sana").', 2, "grammar", "DELF B1"],
    ["Voulez-vous du th\xE9 ? \u2014 Oui, ( \uFF3F\uFF3F ) veux bien un peu.", "Pronom EN", 'Remplacer un nom introduit par "du / de la / un peu de":', "j\u2019en", "j\u2019y", "je le", "je me", "ya, saya mau sedikit", "yes, I would like some", "Des pommes ? J\u2019en ai achet\xE9 trois.", '"en" menggantikan objek berartikel partitif atau jumlah.', 2, "grammar", "DELF B1"],
    ["Le d\xE9veloppement durable", "DELF B2", "Que signifie cette expression fr\xE9quente au DELF B2?", "Pembangunan berkelanjutan", "Pengurangan gaji karyawan", "Perjalanan dinas mendadak", "Peningkatan biaya sewa", "pembangunan berkelanjutan", "sustainable development", "Le recyclage favorise le d\xE9veloppement durable.", "Topik wajib teks argumentatif DELF B2.", 2, "vocab", "DELF B2"],
    ["( \uFF3F\uFF3F ) il pleuve, nous sortirons faire une promenade.", "Concession B2", 'Connecteur suivi du subjonctif signifiant "Walaupun hujan":', "Bien qu\u2019", "Parce qu\u2019", "Pendant qu\u2019", "Afin qu\u2019", "meskipun hujan turun", "although it rains", "Bien qu\u2019il soit fatigu\xE9, il continue son projet.", "Bien que + subjonctif = meskipun.", 3, "grammar", "DELF B2"],
    ["L\u2019entretien d\u2019embauche", "Travail", "\xC9tape cl\xE9 pour obtenir un nouveau poste:", "Wawancara kerja", "Liburan musim panas", "Jadwal kereta cepat", "Nota belanja toko", "wawancara kerja", "job interview", "Pr\xE9parez bien vos r\xE9ponses avant l\u2019entretien d\u2019embauche.", "Istilah dunia kerja utama di ujian DELF Pro.", 2, "vocab", "DELF B1"],
    ["Si j\u2019avais su, je ( \uFF3F\uFF3F ) venu plus t\xF4t.", "Conditionnel pass\xE9", "Hypoth\xE8se non r\xE9alis\xE9e dans le pass\xE9 (DALF C1 / B2):", "serais", "suis", "serai", "fus", "andai saya tahu, saya pasti datang lebih awal", "I would have come earlier", "Si nous avions r\xE9serv\xE9, nous aurions eu de meilleures places.", "Si + plus-que-parfait -> conditionnel pass\xE9.", 3, "grammar", "DELF B2"],
    ["N\xE9anmoins / Cependant", "Connecteur C1", "Fonction logique dans une synth\xE8se DALF C1:", 'Memperkenalkan kontras / sanggahan halus ("namun")', 'Menyatakan urutan pertama ("pertama-tama")', 'Memberikan contoh konkret ("misalnya")', "Menutup surat pribadi", "namun demikian", "nevertheless / however", "Ce plan est co\xFBteux ; n\xE9anmoins, il reste indispensable.", "Penghubung argumen esensial DALF C1.", 3, "reading", "DALF C1"],
    ["Reporter une r\xE9union", "Lexique B1", 'Synonyme de "d\xE9caler \xE0 une date ult\xE9rieure":', "Ajourner / Diff\xE9rer", "Annuler d\xE9finitivement", "Acc\xE9l\xE9rer", "Raccourcir", "menunda rapat", "postpone a meeting", "La direction a d\xE9cid\xE9 de reporter la conf\xE9rence.", "reporter (menunda) \u2260 rapporter (melaporkan/membawa kembali).", 2, "vocab", "DELF B2"],
    ["Le film ( \uFF3F\uFF3F ) j\u2019ai vu hier \xE9tait magnifique.", "Relatif", 'Pronom relatif rempla\xE7ant un compl\xE9ment d\u2019objet direct ("yang"): ', "que", "qui", "dont", "o\xF9", "film yang saya tonton kemarin", "the movie that I watched", "Le livre que tu lis est passionnant.", '"que" untuk COD (objek langsung); "qui" untuk subjek.', 2, "grammar", "DELF A2"],
    ["La personne ( \uFF3F\uFF3F ) je te parle est tr\xE8s comp\xE9tente.", "Relatif DONT", 'Remplace "de" + nom (parler de quelqu\u2019un):', "dont", "o\xF9", "que", "qui", "orang yang sedang saya bicarakan", "the person of whom I speak", "Voici le projet dont je suis fier.", '"dont" menggantikan de + objek.', 3, "grammar", "DELF B2"],
    ["En revanche", "Argumentation", "Utilit\xE9 dans un essai DELF B2:", 'Membandingkan dua sisi berlawanan ("sebaliknya")', "Menambahkan syarat hukum", "Menunjukkan waktu lampau", "Menyatakan lokasi geografis", "sebaliknya / di sisi lain", "on the other hand", "L\u2019hiver est froid ici ; en revanche, l\u2019\xE9t\xE9 est doux.", 'Alternatif elegan pengganti "mais".', 3, "reading", "DELF B2"],
    ["S\u2019adapter \xE0 un nouvel environnement", "R\xE9flexif", "Meaning:", "Beradaptasi dengan lingkungan baru", "Membeli peralatan baru", "Menutup kantor lama", "Menolak tawaran kerja", "beradaptasi", "adapt to a new environment", "Elle s\u2019est vite adapt\xE9e \xE0 sa nouvelle \xE9quipe.", "s\u2019adapter \xE0 + nom.", 2, "vocab", "DELF B1"],
    ['"Il convient de souligner l\u2019importance de la pr\xE9vention."', "DALF C1", "Reformulation juste de cette phrase soutenue:", "Penting untuk menekankan nilai pencegahan", "Pencegahan tidak perlu dipedulikan lagi", "Biaya pengobatan lebih murah dari pencegahan", "Rapat pencegahan dibatalkan oleh direksi", "penting menegaskan pencegahan", "must emphasize prevention", "Il convient de v\xE9rifier chaque dossier attentivement.", "Il convient de = adalah penting/patut untuk.", 4, "reading", "DALF C1"],
    ["Je suis d\xE9sol\xE9(e), je suis en retard.", "A1 Politesse", "Quand utilise-t-on cette phrase?", "Saat datang terlambat", "Saat memesan kopi panas", "Saat memperkenalkan teman", "Saat berpamitan sebelum tidur", "maaf saya terlambat", "sorry I am late", "Excusez-moi, je suis en retard \xE0 cause du trafic.", "Ungkapan sopan wajib tingkat dasar.", 1, "vocab", "DELF A1"],
    ["L\u2019essor du num\xE9rique", "C1 Lexique", 'Que signifie "l\u2019essor"?', "Kemajuan pesat / kebangkitan", "Penurunan drastis", "Kerusakan permanen", "Penghentian produksi", "pertumbuhan pesat digital", "the rapid rise of digital tech", "L\u2019essor du t\xE9l\xE9travail transforme les villes.", "Kosakata umum pada teks DALF C1.", 4, "vocab", "DALF C1"],
    ["Mettre les pieds dans le plat", "Idiom C2", "Sens figur\xE9 de cette expression idiomatique fran\xE7aise:", "Mengungkit hal canggung/sensitif secara blak-blakan", "Memasak makan malam di dapur restoran", "Membeli sepatu baru sebelum perjalanan", "Menunda rapat hingga akhir pekan", "membahas topik sensitif tanpa sengaja", "put one\u2019s foot in it / bring up awkward topic", "En parlant du budget devant le client, il a mis les pieds dans le plat.", "Idiom alami penutur asli Prancis level C2.", 5, "vocab", "DALF Native"],
    ["Faute de ( \uFF3F\uFF3F ), le projet sera suspendu.", "DALF C2", 'Locution pr\xE9positive soutenue "Faute de..." (kurangnya dana/sarana):', "financement suffisant", "financi\xE8rement", "financer", "financi\xE8res", "karena kurangnya pendanaan yang cukup", "for lack of sufficient funding", "Faute de temps, nous remettons cette \xE9tude \xE0 demain.", "Faute de + substantif tanpa artikel.", 5, "grammar", "DALF C2"]
  ];
  var MULTILANG_BANKS = {
    ko: hydrate("ko", KO_ROWS),
    zh: hydrate("zh", ZH_ROWS),
    en: hydrate("en", EN_ROWS),
    id: hydrate("id", ID_ROWS),
    de: hydrate("de", DE_ROWS),
    nl: hydrate("nl", NL_ROWS),
    ar: hydrate("ar", AR_ROWS),
    fr: hydrate("fr", FR_ROWS)
  };
  var loadedExternalPacks = /* @__PURE__ */ new Set();
  async function loadStudyLanguagePack(code) {
    if (code === "ja" || loadedExternalPacks.has(code) || typeof fetch !== "function") return;
    loadedExternalPacks.add(code);
    try {
      const res = await fetch(`data/lang_${code}.json`);
      if (!res.ok) return;
      const extra = await res.json();
      if (!Array.isArray(extra)) return;
      const bank = MULTILANG_BANKS[code];
      const seenIds = new Set(bank.map((x) => x.id));
      for (const item of extra) {
        if (item && item.id && item.prompt && item.answer && Array.isArray(item.distractors) && item.distractors.length >= 3 && !seenIds.has(item.id)) {
          seenIds.add(item.id);
          bank.push(item);
        }
      }
    } catch {
      loadedExternalPacks.delete(code);
    }
  }

  // src/quiz.ts
  var QuizEngine = class {
    constructor(data, progress) {
      this.recentKeys = [];
      this.maxRecent = 24;
      this.formatCursor = 0;
      this.studyLang = "ja";
      this.wasmSrsIntervalFn = null;
      this.data = data;
      this.progress = progress;
    }
    setPronunciationEngine(engine) {
      this.pronunciation = engine;
    }
    ensurePronunciation() {
      if (!this.pronunciation) {
        this.pronunciation = new PronunciationEngine();
      }
      return this.pronunciation;
    }
    setWasmSrsIntervalFn(fn) {
      this.wasmSrsIntervalFn = fn;
    }
    setStudyLanguage(lang) {
      this.studyLang = lang;
    }
    getStudyLanguage() {
      return this.studyLang;
    }
    setProgress(progress) {
      this.progress = progress;
    }
    /**
     * Speak text in active target language (or explicit locale override) using unified PronunciationEngine
     */
    speakJapanese(text, rate = 0.92, localeOverride, fallbackPhonetic) {
      const targetLocale = localeOverride || getStudyLanguageMeta(this.studyLang).speechLang;
      this.ensurePronunciation().speak(text, targetLocale, rate, fallbackPhonetic);
    }
    /**
     * Speak alternating 2-speaker Japanese dialogue (Choukai & SSW Kaiwa)
     */
    speakDialog(lines, rate = 0.92, locale = "ja-JP") {
      this.ensurePronunciation().speakDialog(lines, rate, locale);
    }
    /**
     * Generate a battle question that automatically varies prompt style across turns
     * while staying aligned with the chosen skill domain.
     */
    generateVariedBattleQuestion(baseType, difficultyNum = 1, jlptTier) {
      if (this.studyLang !== "ja") {
        return this.generateMultiLangQuestion(this.studyLang, baseType, difficultyNum, jlptTier);
      }
      this.formatCursor = (this.formatCursor + 1) % 12;
      if (!jlptTier && difficultyNum >= 4 && this.formatCursor % 3 === 0) {
        const targetTier = difficultyNum >= 5 ? "N1" : "N2";
        const examQ = this.generateJLPTQuestion(targetTier);
        if (examQ) return examQ;
      }
      if (baseType.startsWith("hiragana")) {
        const variants = ["hiragana_read", "hiragana_write", "hiragana_speed", "hiragana_combo"];
        return this.generateQuestion(variants[this.formatCursor % variants.length], difficultyNum);
      }
      if (baseType.startsWith("katakana")) {
        const variants = ["katakana_read", "katakana_write", "katakana_speed", "katakana_combo"];
        return this.generateQuestion(variants[this.formatCursor % variants.length], difficultyNum);
      }
      if (baseType.startsWith("kanji")) {
        const variants = ["kanji_meaning", "kanji_read", "kanji_write", "kanji_compound"];
        return this.generateQuestion(variants[this.formatCursor % variants.length], difficultyNum, jlptTier);
      }
      if (baseType.startsWith("grammar")) {
        const variants = ["grammar_translate", "grammar_fill", "grammar_order"];
        return this.generateQuestion(variants[this.formatCursor % variants.length], difficultyNum, jlptTier);
      }
      const vocabVariants = ["vocab_translate", "vocab_reverse", "vocab_reading", "vocab_fill"];
      return this.generateQuestion(vocabVariants[this.formatCursor % vocabVariants.length], difficultyNum, jlptTier);
    }
    /**
     * Generate a Japanese question with 4 plausible options and anti-repeat protection
     */
    generateQuestion(type, difficultyNum = 1, jlptTier) {
      if (this.studyLang !== "ja") {
        return this.generateMultiLangQuestion(this.studyLang, type, difficultyNum, jlptTier);
      }
      const lang = this.progress.settings.language;
      if (type.startsWith("hiragana")) {
        const pool = this.filterByDifficulty(this.data.hiragana, difficultyNum);
        const item = this.pickWeightedItem("hiragana", pool, (x) => x.char);
        if (type === "hiragana_write") {
          const answers3 = this.buildOptions(item.char, pool.map((p) => p.char));
          return {
            id: `hira_w_${item.char}`,
            type,
            prompt: item.romaji.toUpperCase(),
            promptSub: "TEGAKI QUIZ \u2014 Pilih huruf Hiragana yang tepat",
            answers: answers3,
            correctIndex: answers3.indexOf(item.char),
            difficulty: item.level,
            category: "hiragana",
            sourceId: item.char,
            speakText: item.char
          };
        }
        if (type === "hiragana_speed") {
          const answers3 = this.buildOptions(item.romaji, pool.map((p) => p.romaji));
          return {
            id: `hira_spd_${item.char}`,
            type,
            prompt: "\u{1F50A}",
            promptSub: `AUDIO LISTENING \u2014 Dengarkan suara Hiragana lalu pilih romaji${item.mnemonic ? ` (${item.mnemonic})` : ""}`,
            answers: answers3,
            correctIndex: answers3.indexOf(item.romaji),
            difficulty: item.level,
            category: "hiragana",
            sourceId: item.char,
            audioHint: true,
            speakText: item.char
          };
        }
        if (type === "hiragana_combo") {
          const pair = this.pickWeightedItem("hiragana_pair", pool, (x) => x.char);
          const targetText = pair.char === item.char ? item.char : `${item.char}${pair.char}`;
          const targetRomaji = pair.char === item.char ? item.romaji : `${item.romaji}-${pair.romaji}`;
          const distractorPairs = pool.filter((p) => p.romaji !== pair.romaji).slice(0, 8).map((p) => pair.char === item.char ? p.romaji : `${p.romaji}-${item.romaji}`);
          const answers3 = this.buildOptions(targetRomaji, distractorPairs);
          return {
            id: `hira_cmb_${targetText}`,
            type,
            prompt: targetText,
            promptSub: "RENKETSU \u2014 Baca gabungan dua suku kata Hiragana!",
            answers: answers3,
            correctIndex: answers3.indexOf(targetRomaji),
            difficulty: Math.max(item.level, pair.level),
            category: "hiragana",
            sourceId: item.char,
            speakText: targetText
          };
        }
        const answers2 = this.buildOptions(item.romaji, pool.map((p) => p.romaji));
        return {
          id: `hira_r_${item.char}`,
          type,
          prompt: item.char,
          promptSub: item.mnemonic ? `Hint: ${item.mnemonic}` : "YOMIKATA \u2014 Bacaan Romaji Hiragana?",
          answers: answers2,
          correctIndex: answers2.indexOf(item.romaji),
          difficulty: item.level,
          category: "hiragana",
          sourceId: item.char,
          speakText: item.char
        };
      }
      if (type.startsWith("katakana")) {
        const pool = this.filterByDifficulty(this.data.katakana, difficultyNum);
        const item = this.pickWeightedItem("katakana", pool, (x) => x.char);
        if (type === "katakana_write") {
          const answers3 = this.buildOptions(item.char, pool.map((p) => p.char));
          return {
            id: `kata_w_${item.char}`,
            type,
            prompt: item.romaji.toUpperCase(),
            promptSub: "KATAKANA WRITE \u2014 Pilih karakter Katakana yang sesuai",
            answers: answers3,
            correctIndex: answers3.indexOf(item.char),
            difficulty: item.level,
            category: "katakana",
            sourceId: item.char,
            speakText: item.char
          };
        }
        if (type === "katakana_speed") {
          const answers3 = this.buildOptions(item.char, pool.map((p) => p.char));
          return {
            id: `kata_spd_${item.char}`,
            type,
            prompt: "\u{1F50A}",
            promptSub: `AUDIO LISTENING \u2014 Dengarkan pelafalan lalu pilih Katakana (${item.row.toUpperCase()})`,
            answers: answers3,
            correctIndex: answers3.indexOf(item.char),
            difficulty: item.level,
            category: "katakana",
            sourceId: item.char,
            audioHint: true,
            speakText: item.char
          };
        }
        const answers2 = this.buildOptions(item.romaji, pool.map((p) => p.romaji));
        return {
          id: `kata_r_${item.char}`,
          type,
          prompt: item.char,
          promptSub: `KATAKANA \u2014 Bacaan Romaji (${item.row.toUpperCase()})?`,
          answers: answers2,
          correctIndex: answers2.indexOf(item.romaji),
          difficulty: item.level,
          category: "katakana",
          sourceId: item.char,
          speakText: item.char
        };
      }
      if (type.startsWith("vocab")) {
        const basePool = jlptTier ? this.data.vocabulary.filter((v) => v.jlpt === jlptTier) : this.filterByDifficulty(this.data.vocabulary, difficultyNum);
        const pool = basePool.length >= 4 ? basePool : this.filterByDifficulty(this.data.vocabulary, difficultyNum);
        const item = this.pickWeightedItem("vocabulary", pool, (x) => x.word);
        const meaning = this.formatVocabMeaning(item, lang);
        if (type === "vocab_reverse") {
          const answers3 = this.buildOptions(item.word, pool.map((p) => p.word));
          return {
            id: `voc_rev_${item.word}`,
            type,
            prompt: meaning,
            promptSub: `GYAKU QUIZ \u2014 Pilih kata Jepang untuk arti ini (${item.jlpt})`,
            answers: answers3,
            correctIndex: answers3.indexOf(item.word),
            difficulty: item.level,
            category: "vocabulary",
            sourceId: item.word,
            speakText: item.word
          };
        }
        if (type === "vocab_reading") {
          const answers3 = this.buildOptions(item.reading, pool.map((p) => p.reading));
          return {
            id: `voc_read_${item.word}`,
            type,
            prompt: item.word,
            promptSub: `YOMIKATA \u2014 Cara baca Hiragana dari "${meaning}"`,
            answers: answers3,
            correctIndex: answers3.indexOf(item.reading),
            difficulty: item.level,
            category: "vocabulary",
            sourceId: item.word,
            speakText: item.word
          };
        }
        if (type === "vocab_fill") {
          const cloze = this.buildVocabCloze(item, pool, lang);
          if (cloze) return cloze;
          const poolMeanings2 = pool.map((p) => this.formatVocabMeaning(p, lang));
          const answers3 = this.buildOptions(meaning, poolMeanings2);
          return {
            id: `voc_aud_${item.word}`,
            type,
            prompt: "\u{1F50A}",
            promptSub: `LISTENING DUEL \u2014 Dengarkan kata (${item.jlpt} \u2022 ${item.type}) & pilih artinya`,
            answers: answers3,
            correctIndex: answers3.indexOf(meaning),
            difficulty: item.level,
            category: "vocabulary",
            sourceId: item.word,
            audioHint: true,
            speakText: item.word
          };
        }
        const poolMeanings = pool.map((p) => this.formatVocabMeaning(p, lang));
        const answers2 = this.buildOptions(meaning, poolMeanings);
        return {
          id: `voc_tr_${item.word}`,
          type,
          prompt: item.word,
          promptSub: this.progress.settings.showRomaji ? `${item.reading} (${item.romaji}) \u2022 ${item.jlpt}` : `${item.reading} \u2022 ${item.jlpt}`,
          answers: answers2,
          correctIndex: answers2.indexOf(meaning),
          difficulty: item.level,
          category: "vocabulary",
          sourceId: item.word,
          speakText: item.word
        };
      }
      if (type.startsWith("kanji")) {
        const basePool = jlptTier ? this.data.kanji.filter((k) => k.jlpt === jlptTier) : this.filterByDifficulty(this.data.kanji, difficultyNum);
        const pool = basePool.length >= 4 ? basePool : this.filterByDifficulty(this.data.kanji, difficultyNum);
        const item = this.pickWeightedItem("kanji", pool, (x) => x.kanji);
        if (type === "kanji_write") {
          const meaning = this.formatKanjiMeaning(item, lang);
          const answers3 = this.buildOptions(item.kanji, pool.map((p) => p.kanji));
          return {
            id: `kan_w_${item.kanji}`,
            type,
            prompt: meaning,
            promptSub: `KANJI SELECT \u2014 \u97F3:${item.onyomi || "-"} / \u8A13:${item.kunyomi || "-"} (${item.jlpt})`,
            answers: answers3,
            correctIndex: answers3.indexOf(item.kanji),
            difficulty: item.level,
            category: "kanji",
            sourceId: item.kanji,
            speakText: item.kunyomi || item.onyomi || item.kanji
          };
        }
        if (type === "kanji_compound") {
          const comboText = item.words && item.words.length > 0 ? item.words[0] : item.kanji;
          const meaning = this.formatKanjiMeaning(item, lang);
          const reading = item.onyomi || item.kunyomi || "-";
          const readingPool2 = pool.map((p) => p.onyomi || p.kunyomi).filter(Boolean);
          const answers3 = this.buildOptions(reading, readingPool2);
          return {
            id: `kan_cmp_${item.kanji}`,
            type,
            prompt: comboText,
            promptSub: `ONYOMI / JUKUGO \u2014 Kanji ${item.kanji} ("${meaning}") \u2022 ${item.jlpt}`,
            answers: answers3,
            correctIndex: answers3.indexOf(reading),
            difficulty: item.level,
            category: "kanji",
            sourceId: item.kanji,
            speakText: item.kunyomi || item.onyomi || item.kanji
          };
        }
        if (type === "kanji_meaning") {
          const meaning = this.formatKanjiMeaning(item, lang);
          const poolMeanings = pool.map((p) => this.formatKanjiMeaning(p, lang));
          const answers3 = this.buildOptions(meaning, poolMeanings);
          return {
            id: `kan_m_${item.kanji}`,
            type,
            prompt: item.kanji,
            promptSub: `${item.strokes} strokes \u2022 ${item.jlpt} \u2022 ${item.element.toUpperCase()}`,
            answers: answers3,
            correctIndex: answers3.indexOf(meaning),
            difficulty: item.level,
            category: "kanji",
            sourceId: item.kanji,
            speakText: item.kunyomi || item.onyomi || item.kanji
          };
        }
        const correctReading = item.kunyomi || item.onyomi;
        const readingPool = pool.map((p) => p.kunyomi || p.onyomi).filter(Boolean);
        const answers2 = this.buildOptions(correctReading, readingPool);
        return {
          id: `kan_r_${item.kanji}`,
          type,
          prompt: item.kanji,
          promptSub: `KUN / ON \u2014 ${pickMeaning(normalizeLanguage(lang), item.meaning_id, item.meaning)}`,
          answers: answers2,
          correctIndex: answers2.indexOf(correctReading),
          difficulty: item.level,
          category: "kanji",
          sourceId: item.kanji,
          speakText: correctReading
        };
      }
      const baseGPool = jlptTier ? this.data.grammar.filter((g) => g.jlpt === jlptTier) : this.filterByDifficulty(this.data.grammar, difficultyNum);
      const gPool = baseGPool.length >= 4 ? baseGPool : this.filterByDifficulty(this.data.grammar, difficultyNum);
      const gItem = this.pickWeightedItem("grammar", gPool, (x) => x.pattern);
      if (type === "grammar_fill") {
        const cloze = this.buildGrammarCloze(gItem, gPool, lang);
        if (cloze) return cloze;
      }
      if (type === "grammar_order") {
        const gMeaning2 = this.formatGrammarMeaning(gItem, lang);
        const answers2 = this.buildOptions(gItem.pattern, gPool.map((p) => p.pattern));
        return {
          id: `gram_ord_${gItem.pattern}`,
          type,
          prompt: gMeaning2,
          promptSub: `BUNP\u014C PATTERN \u2014 Pilih pola tata bahasa untuk contoh: "${gItem.example_en}"`,
          answers: answers2,
          correctIndex: answers2.indexOf(gItem.pattern),
          difficulty: gItem.level,
          category: "grammar",
          sourceId: gItem.pattern,
          speakText: gItem.example
        };
      }
      const gMeaning = this.formatGrammarMeaning(gItem, lang);
      const gMeanings = gPool.map((p) => this.formatGrammarMeaning(p, lang));
      const answers = this.buildOptions(gMeaning, gMeanings);
      return {
        id: `gram_${gItem.pattern}`,
        type,
        prompt: gItem.pattern,
        promptSub: `${gItem.example} \u2014 ${gItem.example_en}`,
        answers,
        correctIndex: answers.indexOf(gMeaning),
        difficulty: gItem.level,
        category: "grammar",
        sourceId: gItem.pattern,
        speakText: gItem.example
      };
    }
    /**
     * Generate a curated quiz directly from Textbooks filtered by bookId or courseLevel,
     * using recent-question tracking so consecutive questions stay fresh.
     */
    generateTextbookQuestion(bookId, courseLevel) {
      const books = (this.data.textbooks || []).filter((b) => {
        if (bookId && b.id !== bookId) return false;
        if (!bookId && courseLevel && b.level !== courseLevel) return false;
        return true;
      });
      if (books.length === 0) return null;
      const flatItems = [];
      for (const b of books) {
        for (const ch of b.chapters) {
          for (const it2 of ch.items) {
            flatItems.push({
              bookTitle: b.title,
              bookLevel: b.level,
              bookLevelLabel: b.level_label,
              bookId: b.id,
              item: it2
            });
          }
        }
      }
      if (flatItems.length === 0) return null;
      const pick = this.pickNonRecent(flatItems, (x) => `tb:${x.bookId}:${x.item.prompt}`);
      const it = pick.item;
      const answers = this.shuffle([it.answer, ...it.distractors.slice(0, 3)]);
      const catMap = {
        vocab: "vocabulary",
        grammar: "grammar",
        kanji: "kanji"
      };
      return {
        id: `tb_${pick.bookId}_${it.prompt.slice(0, 12)}`,
        type: it.type === "kanji" ? "kanji_meaning" : it.type === "grammar" ? "grammar_fill" : "vocab_translate",
        prompt: it.prompt,
        promptSub: `${pick.bookTitle} (${pick.bookLevelLabel}) \u2014 ${it.question}${it.note ? ` \u2022 ${it.note}` : ""}`,
        answers,
        correctIndex: answers.indexOf(it.answer),
        difficulty: pick.bookLevel,
        category: catMap[it.type],
        sourceId: it.prompt,
        speakText: it.prompt.replace(/＿+|\[.*?\]/g, "")
      };
    }
    /**
     * Generate a graded JLPT Level Game question (N5..N1) mixing tier bank & dynamic format rotation
     */
    generateJLPTQuestion(tier) {
      if (this.studyLang !== "ja") {
        const diffFromTier = tier === "N5" ? 1 : tier === "N4" ? 2 : tier === "N3" ? 3 : tier === "N2" ? 4 : 5;
        return this.generateMultiLangQuestion(this.studyLang, "vocab_translate", diffFromTier, tier);
      }
      const levelObj = (this.data.jlptLevels || []).find((l) => l.tier === tier);
      if (!levelObj || levelObj.questions.length === 0) return null;
      const roll = Math.random();
      if (roll < 0.8) {
        const qItem = this.pickNonRecent(levelObj.questions, (q) => `jlpt:${tier}:${q.prompt}`);
        const answers = this.shuffle([qItem.answer, ...qItem.distractors.slice(0, 3)]);
        const cat = qItem.section === "kanji" || qItem.section === "moji_goi" ? "kanji" : qItem.section === "grammar" || qItem.section === "bunpo" ? "grammar" : "vocabulary";
        const sectionTag = qItem.section === "moji_goi" ? "\u6587\u5B57\u30FB\u8A9E\u5F59 MOJI-GOI" : qItem.section === "bunpo" ? "\u6587\u6CD5 BUNPOU" : qItem.section === "dokkai" ? "\u8AAD\u89E3 DOKKAI" : qItem.section === "choukai" ? "\u8074\u89E3 CHOUKAI" : qItem.section.toUpperCase();
        const isStar = qItem.prompt.includes("\u2605");
        const questionLabel = isStar ? "\u6587\u306E\u7D44\u307F\u7ACB\u3066 (Susun Kalimat \u2605)" : qItem.question;
        const noteHint = qItem.note ? ` \u2022 ${qItem.note}` : "";
        return {
          id: `jlpt_${tier}_${qItem.prompt.slice(0, 12)}`,
          type: qItem.section === "kanji" || qItem.section === "moji_goi" ? "kanji_meaning" : qItem.section === "grammar" || qItem.section === "bunpo" ? "grammar_fill" : "vocab_translate",
          prompt: qItem.prompt,
          promptSub: `JLPT ${tier} [${sectionTag}] \u2014 ${questionLabel}${noteHint}`,
          answers,
          correctIndex: answers.indexOf(qItem.answer),
          difficulty: levelObj.order,
          category: cat,
          sourceId: qItem.prompt,
          speakText: qItem.section === "choukai" ? qItem.prompt.replace(/【.*?】|＿+|\[.*?\]/g, "").trim() : qItem.prompt.replace(/【.*?】|A:|B:|男の人:|女の人:|先生:|山田:|客:|店員:|役員:|広報部長:|社長:|企画部長:|上司:|佐藤:|部下:|採用責任者:|＿+|\[.*?\]/g, "").trim()
        };
      }
      const rotatedTypes = ["vocab_translate", "vocab_reverse", "vocab_reading", "kanji_meaning", "kanji_read", "grammar_fill"];
      this.formatCursor = (this.formatCursor + 1) % rotatedTypes.length;
      return this.generateQuestion(rotatedTypes[this.formatCursor], levelObj.order, tier);
    }
    /**
     * Record an answer using SM-2 Spaced Repetition and update progress counters
     */
    recordAnswer(question, correct, timeMs) {
      const key = `${question.category}:${question.sourceId}`;
      const existing = this.progress.quizStats[key] ?? {
        questionId: key,
        timesSeen: 0,
        timesCorrect: 0,
        avgResponseMs: 0,
        lastSeen: 0,
        streak: 0,
        easeFactor: 2.5,
        nextReview: 0
      };
      const prevCount = existing.timesSeen;
      existing.timesSeen += 1;
      existing.avgResponseMs = Math.round(
        (existing.avgResponseMs * prevCount + timeMs) / existing.timesSeen
      );
      existing.lastSeen = Date.now();
      const quality = !correct ? 1 : timeMs < 3e3 ? 5 : timeMs < 6e3 ? 4 : 3;
      if (correct) {
        const prevRep = existing.streak;
        const prevDays = Math.max(1, Math.round(existing.streak * existing.easeFactor));
        existing.timesCorrect += 1;
        existing.streak += 1;
        const intervalDays = this.wasmSrsIntervalFn ? Math.max(1, this.wasmSrsIntervalFn(prevDays, prevRep, Math.round(existing.easeFactor * 100), 1)) : existing.streak === 1 ? 1 : existing.streak === 2 ? 3 : Math.round(existing.streak * existing.easeFactor);
        existing.nextReview = Date.now() + intervalDays * 86400 * 1e3;
      } else {
        existing.streak = 0;
        existing.nextReview = Date.now() + 60 * 1e3;
      }
      existing.easeFactor = Math.max(
        1.3,
        existing.easeFactor + (0.1 - (5 - quality) * (0.08 + (5 - quality) * 0.02))
      );
      this.progress.quizStats[key] = existing;
      this.progress.totalQuizAnswered += 1;
      if (correct) {
        this.progress.totalQuizCorrect += 1;
        this.progress.currentStreak += 1;
        this.progress.longestStreak = Math.max(this.progress.longestStreak, this.progress.currentStreak);
      } else {
        this.progress.currentStreak = 0;
      }
      this.recomputeCategoryMastery();
    }
    recomputeCategoryMastery() {
      const stats = Object.values(this.progress.quizStats);
      const updateCat = (cat, total) => {
        const entries = stats.filter((s) => s.questionId.startsWith(`${cat}:`));
        const mastered = entries.filter((s) => s.streak >= 2 && s.timesCorrect >= 2).length;
        const learning = entries.filter((s) => s.timesSeen > 0 && !(s.streak >= 2 && s.timesCorrect >= 2)).length;
        const totalSeen = entries.reduce((acc, s) => acc + s.timesSeen, 0);
        const totalCorrect = entries.reduce((acc, s) => acc + s.timesCorrect, 0);
        return {
          total,
          mastered,
          learning,
          unseen: Math.max(0, total - mastered - learning),
          accuracy: totalSeen > 0 ? Math.round(totalCorrect / totalSeen * 100) : 0
        };
      };
      this.progress.hiraganaProgress = updateCat("hiragana", this.data.hiragana.length);
      this.progress.katakanaProgress = updateCat("katakana", this.data.katakana.length);
      this.progress.vocabProgress = updateCat("vocabulary", this.data.vocabulary.length);
      this.progress.kanjiProgress = updateCat("kanji", this.data.kanji.length);
      this.progress.grammarProgress = updateCat("grammar", this.data.grammar.length);
    }
    getWeakItems(category, limit = 6) {
      const prefix = `${category}:`;
      return Object.values(this.progress.quizStats).filter((s) => s.questionId.startsWith(prefix) && s.timesSeen > 0).map((s) => ({
        char: s.questionId.slice(prefix.length),
        info: `${s.timesCorrect}/${s.timesSeen} correct`,
        accuracy: Math.round(s.timesCorrect / s.timesSeen * 100)
      })).sort((a, b) => a.accuracy - b.accuracy).slice(0, limit);
    }
    formatVocabMeaning(v, lang) {
      return pickMeaning(normalizeLanguage(lang), v.meaning_id, v.meaning_en);
    }
    formatKanjiMeaning(k, lang) {
      return pickMeaning(normalizeLanguage(lang), k.meaning_id, k.meaning);
    }
    formatGrammarMeaning(g, lang) {
      return pickMeaning(normalizeLanguage(lang), g.meaning_id, g.meaning);
    }
    buildVocabCloze(item, pool, lang) {
      if (!item.example || !item.example.includes(item.word)) return null;
      const masked = item.example.replace(item.word, "\uFF3B \uFF3F\uFF3F \uFF3D");
      const answers = this.buildOptions(item.word, pool.map((p) => p.word));
      return {
        id: `voc_cloze_${item.word}`,
        type: "vocab_fill",
        prompt: masked,
        promptSub: `BUNSH\u014C CLOZE \u2014 "${item.example_en || this.formatVocabMeaning(item, lang)}"`,
        answers,
        correctIndex: answers.indexOf(item.word),
        difficulty: item.level,
        category: "vocabulary",
        sourceId: item.word,
        speakText: item.example
      };
    }
    buildGrammarCloze(gItem, gPool, lang) {
      const cleanToken = gItem.pattern.replace(/[〜～]/g, "").trim();
      if (!cleanToken || !gItem.example.includes(cleanToken)) return null;
      const masked = gItem.example.replace(cleanToken, "\uFF3B \uFF3F\uFF3F \uFF3D");
      const distractors = gPool.map((p) => p.pattern.replace(/[〜～]/g, "").trim()).filter(Boolean);
      const answers = this.buildOptions(cleanToken, distractors);
      return {
        id: `gram_cloze_${gItem.pattern}`,
        type: "grammar_fill",
        prompt: masked,
        promptSub: `BUNP\u014C CLOZE \u2014 "${gItem.example_en}" (${pickMeaning(normalizeLanguage(lang), gItem.meaning_id, gItem.meaning)})`,
        answers,
        correctIndex: answers.indexOf(cleanToken),
        difficulty: gItem.level,
        category: "grammar",
        sourceId: gItem.pattern,
        speakText: gItem.example
      };
    }
    generateMultiLangQuestion(studyLang, baseType, difficultyNum = 1, _jlptTier) {
      const meta = getStudyLanguageMeta(studyLang);
      const fullBank = MULTILANG_BANKS[studyLang];
      const targetMaxLv = Math.max(1, Math.min(5, difficultyNum));
      const targetMinLv = targetMaxLv >= 5 ? 4 : targetMaxLv >= 4 ? 3 : targetMaxLv >= 3 ? 2 : 1;
      const exactPool = fullBank.filter((x) => x.level >= targetMinLv && x.level <= targetMaxLv);
      const relaxedPool = fullBank.filter((x) => x.level <= targetMaxLv);
      const levelPool = exactPool.length >= 3 ? exactPool : relaxedPool.length >= 3 ? relaxedPool : fullBank;
      let wantedSection = null;
      if (baseType.startsWith("hiragana") || baseType.startsWith("katakana")) wantedSection = "script";
      else if (baseType.startsWith("grammar")) wantedSection = "grammar";
      else if (baseType.startsWith("kanji")) wantedSection = "reading";
      const secPool = wantedSection ? levelPool.filter((x) => x.section === wantedSection) : levelPool;
      const pool = secPool.length >= 2 ? secPool : levelPool;
      const picked = this.pickWeightedItem(`ml_${studyLang}`, pool, (x) => x.id);
      this.formatCursor = (this.formatCursor + 1) % 4;
      const uiLang = normalizeLanguage(this.progress.settings.language);
      const gloss = pickMeaning(uiLang, picked.meaning_id, picked.meaning_en);
      const companionLang = this.resolveCompanionLang(uiLang);
      const companionGloss = companionLang === "none" ? void 0 : pickMeaning(companionLang, picked.meaning_id, picked.meaning_en);
      const levelTag = targetMaxLv === 5 ? "Native" : targetMaxLv === 4 ? "Ultra" : targetMaxLv === 3 ? "Hard" : targetMaxLv === 2 ? "Inter" : "Begin";
      const uiTag = `[${uiLang.toUpperCase()}]`;
      const compTag = companionLang !== "none" ? `[${companionLang.toUpperCase()}]` : "";
      const baseSubs = {
        native: picked.example || picked.prompt,
        phonetic: picked.reading || void 0,
        primary: `${uiTag} ${gloss}`,
        secondary: companionGloss && companionGloss !== gloss && compTag ? `${compTag} ${companionGloss}` : void 0
      };
      const nearTargets = fullBank.filter(
        (x) => x.id !== picked.id && Math.abs(x.level - picked.level) <= 1 && x.speakText && x.speakText !== picked.speakText && !x.speakText.includes("\uFF3F\uFF3F") && x.speakText.length <= 42
      ).map((x) => x.speakText);
      const allTargets = fullBank.filter((x) => x.id !== picked.id && x.speakText && x.speakText !== picked.speakText && !x.speakText.includes("\uFF3F\uFF3F") && x.speakText.length <= 42).map((x) => x.speakText);
      const otherTargets = new Set(nearTargets).size >= 3 ? nearTargets : allTargets;
      if (this.formatCursor === 1 && !picked.prompt.includes("\uFF3F\uFF3F") && picked.speakText.length >= 2 && picked.example && picked.example !== picked.speakText && picked.example.includes(picked.speakText) && new Set(otherTargets).size >= 3) {
        const masked = picked.example.replace(picked.speakText, "\uFF3B \uFF3F\uFF3F \uFF3D");
        const answers2 = this.buildOptions(picked.speakText, otherTargets);
        return {
          id: `${picked.id}_cloze`,
          type: "vocab_fill",
          prompt: masked,
          promptSub: `[${picked.examTag} \u2022 ${levelTag}] \u2014 Lengkapi kalimat (${gloss})`,
          subtitles: { ...baseSubs, native: masked },
          answers: answers2,
          correctIndex: answers2.indexOf(picked.speakText),
          difficulty: picked.level,
          category: `ml_${studyLang}`,
          sourceId: picked.id,
          speakText: picked.example,
          explanation: `${picked.reading ? `[${picked.reading}] \u2022 ` : ""}${picked.explanation} (${gloss})`,
          exampleSentence: picked.example
        };
      }
      if (this.formatCursor === 2 && !picked.prompt.includes("\uFF3F\uFF3F") && !picked.prompt.startsWith('"') && picked.speakText.length >= 2 && picked.speakText.length <= 36 && new Set(otherTargets).size >= 3) {
        const answers2 = this.buildOptions(picked.speakText, otherTargets);
        return {
          id: `${picked.id}_rev`,
          type: "vocab_reverse",
          prompt: gloss,
          promptSub: `[${picked.examTag} \u2022 ${levelTag}] \u2014 Pilih ungkapan ${meta.native} yang tepat`,
          subtitles: { primary: baseSubs.primary, secondary: baseSubs.secondary },
          answers: answers2,
          correctIndex: answers2.indexOf(picked.speakText),
          difficulty: picked.level,
          category: `ml_${studyLang}`,
          sourceId: picked.id,
          speakText: picked.speakText,
          explanation: `${picked.speakText} [${picked.reading}] \u2014 ${picked.explanation}`,
          exampleSentence: picked.example
        };
      }
      const readingPool = fullBank.filter((x) => x.id !== picked.id && x.reading && x.reading !== picked.reading && x.reading.length <= 28 && !/^(BIPA|UKBI|ALLTAG|Cultuur|Lezen)/i.test(x.reading)).map((x) => x.reading);
      if (this.formatCursor === 3 && !picked.prompt.includes("\uFF3F\uFF3F") && picked.reading && picked.reading.length <= 28 && !/^(BIPA|UKBI|ALLTAG|Cultuur|Lezen)/i.test(picked.reading) && new Set(readingPool).size >= 3) {
        const answers2 = this.buildOptions(picked.reading, readingPool);
        return {
          id: `${picked.id}_read`,
          type: "vocab_reading",
          prompt: picked.speakText,
          promptSub: `[${picked.examTag} \u2022 ${levelTag}] \u2014 Pilih pelafalan / fokus materi yang sesuai`,
          subtitles: baseSubs,
          answers: answers2,
          correctIndex: answers2.indexOf(picked.reading),
          difficulty: picked.level,
          category: `ml_${studyLang}`,
          sourceId: picked.id,
          speakText: picked.speakText,
          explanation: `${picked.speakText} [${picked.reading}] = ${gloss}`,
          exampleSentence: picked.example
        };
      }
      const answers = this.shuffle([picked.answer, ...picked.distractors]);
      const promptInstruction = uiLang === "id" ? picked.question : `${picked.section.toUpperCase()} (${picked.examTag}) \u2014 Select the best match (${gloss})`;
      return {
        id: picked.id,
        type: baseType,
        prompt: picked.prompt,
        promptSub: `[${picked.examTag} \u2022 ${levelTag}] \u2014 ${promptInstruction}`,
        subtitles: baseSubs,
        answers,
        correctIndex: answers.indexOf(picked.answer),
        difficulty: picked.level,
        category: `ml_${studyLang}`,
        sourceId: picked.id,
        speakText: picked.speakText,
        explanation: `${picked.reading ? `[${picked.reading}] \u2022 ` : ""}${picked.explanation} (${gloss})`,
        exampleSentence: picked.example
      };
    }
    resolveCompanionLang(uiLang) {
      const pref = this.progress.settings.secondarySubLang;
      if (pref === "none") return "none";
      if (pref === "id" || pref === "en") return pref === uiLang ? "none" : pref;
      return uiLang === "id" ? "en" : "id";
    }
    /**
     * Computes parallel Multi-Subtitles (Native, Phonetic, Primary UI, Secondary Companion)
     * for any active quiz question without exposing quiz answer directly when inappropriate.
     */
    getQuestionSubtitles(q, hideTranslations = false) {
      if (q.subtitles) {
        if (hideTranslations) {
          return { native: q.subtitles.native, phonetic: q.subtitles.phonetic };
        }
        return q.subtitles;
      }
      const uiLang = normalizeLanguage(this.progress.settings.language);
      const companionLang = this.resolveCompanionLang(uiLang);
      const result = {};
      if (q.category === "hiragana" || q.category === "katakana") {
        const k = this.data[q.category].find((x) => x.char === q.sourceId);
        if (k) {
          result.native = k.char;
          if (!hideTranslations) {
            result.phonetic = `Row ${k.row.toUpperCase()} (${k.type})`;
            if (k.mnemonic) result.primary = `\u{1F4A1} ${k.mnemonic}`;
          }
        }
        return result;
      }
      if (q.category === "vocabulary") {
        const v = this.data.vocabulary.find((x) => x.word === q.sourceId);
        if (v) {
          result.native = v.example || v.word;
          if (this.progress.settings.showRomaji) {
            result.phonetic = `${v.reading} \u2022 ${v.romaji}`;
          } else {
            result.phonetic = v.reading;
          }
          if (!hideTranslations) {
            const pri = pickMeaning(uiLang, v.meaning_id, v.meaning_en);
            const sec = companionLang === "none" ? void 0 : pickMeaning(companionLang, v.meaning_id, v.meaning_en);
            if (q.type !== "vocab_translate") {
              result.primary = `[${uiLang.toUpperCase()}] ${pri}`;
            }
            if (sec && sec !== pri && q.type !== "vocab_translate") {
              result.secondary = `[${companionLang.toUpperCase()}] ${sec}`;
            } else if (v.example_id || v.example_en) {
              result.secondary = `\u{1F4AC} ${pickMeaning(uiLang, v.example_id || v.example_en || "", v.example_en || v.example_id || "")}`;
            }
          }
        }
        return result;
      }
      if (q.category === "kanji") {
        const k = this.data.kanji.find((x) => x.kanji === q.sourceId);
        if (k) {
          result.native = k.words && k.words.length > 0 ? k.words.slice(0, 2).join(" \u2022 ") : k.kanji;
          if (!hideTranslations) {
            result.phonetic = `\u97F3 ${k.onyomi || "-"} | \u8A13 ${k.kunyomi || "-"}`;
            if (q.type !== "kanji_meaning") {
              result.primary = `[${uiLang.toUpperCase()}] ${pickMeaning(uiLang, k.meaning_id, k.meaning)}`;
            }
            const comp = companionLang === "none" ? void 0 : pickMeaning(companionLang, k.meaning_id, k.meaning);
            if (comp && comp !== result.primary && q.type !== "kanji_meaning") {
              result.secondary = `[${companionLang.toUpperCase()}] ${comp}`;
            }
          }
        }
        return result;
      }
      if (q.category === "grammar") {
        const g = this.data.grammar.find((x) => x.pattern === q.sourceId);
        if (g) {
          result.native = g.example;
          result.phonetic = g.example_reading;
          if (!hideTranslations) {
            result.primary = `[${uiLang.toUpperCase()}] ${pickMeaning(uiLang, g.meaning_id, g.meaning)}`;
            if (g.example_en) result.secondary = `[EN] "${g.example_en}"`;
          }
        }
        return result;
      }
      return result;
    }
    filterByDifficulty(pool, maxLevel) {
      if (maxLevel >= 5) {
        const upper = pool.filter((item) => (item.level ?? 1) >= 3);
        if (upper.length >= 4) return upper;
      }
      const filtered = pool.filter((item) => (item.level ?? 1) <= Math.max(2, maxLevel));
      return filtered.length >= 4 ? filtered : pool;
    }
    rememberKey(key) {
      this.recentKeys.push(key);
      if (this.recentKeys.length > this.maxRecent) {
        this.recentKeys.shift();
      }
    }
    pickNonRecent(pool, getKey) {
      const candidates = pool.filter((item) => !this.recentKeys.includes(getKey(item)));
      const source = candidates.length > 0 ? candidates : pool;
      const picked = source[Math.floor(Math.random() * source.length)];
      this.rememberKey(getKey(picked));
      return picked;
    }
    pickWeightedItem(category, pool, getKey) {
      const now = Date.now();
      const freshPool = pool.filter((item) => !this.recentKeys.includes(`${category}:${getKey(item)}`));
      const activePool = freshPool.length >= 2 ? freshPool : pool;
      if (Math.random() < 0.5) {
        const due = activePool.filter((item) => {
          const st = this.progress.quizStats[`${category}:${getKey(item)}`];
          return st && (st.nextReview <= now || st.streak === 0);
        });
        if (due.length > 0) {
          const picked2 = due[Math.floor(Math.random() * due.length)];
          this.rememberKey(`${category}:${getKey(picked2)}`);
          return picked2;
        }
      }
      const picked = activePool[Math.floor(Math.random() * activePool.length)];
      this.rememberKey(`${category}:${getKey(picked)}`);
      return picked;
    }
    shuffle(arr) {
      const copy = [...arr];
      for (let i = copy.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [copy[i], copy[j]] = [copy[j], copy[i]];
      }
      return copy;
    }
    getQuestionExplanation(q) {
      if (q.explanation) {
        return { explanation: q.explanation, exampleSentence: q.exampleSentence };
      }
      const lang = normalizeLanguage(this.progress.settings.language);
      if (q.category === "hiragana" || q.category === "katakana") {
        const k = this.data[q.category].find((x) => x.char === q.sourceId);
        if (k) {
          return {
            explanation: `${k.char} (${k.romaji}) \u2014 [${k.row.toUpperCase()}]${k.mnemonic ? ` \u2022 ${k.mnemonic}` : ""}`
          };
        }
      }
      if (q.category === "vocabulary") {
        const v = this.data.vocabulary.find((x) => x.word === q.sourceId);
        if (v) {
          return {
            explanation: `${v.word} (${v.reading} / ${v.romaji}) = "${pickMeaning(lang, v.meaning_id, v.meaning_en)}" (${v.jlpt}).`,
            exampleSentence: v.example ? `${v.example}${v.example_en ? ` \u2014 ${v.example_en}` : ""}` : void 0
          };
        }
      }
      if (q.category === "kanji") {
        const k = this.data.kanji.find((x) => x.kanji === q.sourceId);
        if (k) {
          return {
            explanation: `Kanji ${k.kanji} = "${pickMeaning(lang, k.meaning_id, k.meaning)}" | \u97F3: ${k.onyomi || "-"} | \u8A13: ${k.kunyomi || "-"} (${k.strokes}st, ${k.jlpt}).`,
            exampleSentence: k.words && k.words.length > 0 ? `Jukugo: ${k.words.slice(0, 3).join(" \u2022 ")}` : void 0
          };
        }
      }
      if (q.category === "grammar") {
        const g = this.data.grammar.find((x) => x.pattern === q.sourceId);
        if (g) {
          return {
            explanation: `${g.pattern} (${g.jlpt}): ${pickMeaning(lang, g.meaning_id, g.meaning)}.`,
            exampleSentence: `${g.example} (${g.example_reading}) \u2014 "${g.example_en}"`
          };
        }
      }
      return {
        explanation: q.promptSub || `${q.answers[q.correctIndex]}`
      };
    }
    buildOptions(correct, pool) {
      const uniqueOthers = Array.from(new Set(pool.filter((p) => p && p !== correct)));
      const picks = [];
      while (picks.length < 3 && uniqueOthers.length > 0) {
        const idx = Math.floor(Math.random() * uniqueOthers.length);
        picks.push(uniqueOthers.splice(idx, 1)[0]);
      }
      while (picks.length < 3) {
        picks.push(`${correct}?`);
      }
      return this.shuffle([correct, ...picks]);
    }
  };

  // src/main.ts
  function escapeHtml(raw) {
    return String(raw || "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
  }
  var STORAGE_KEY_BASE = "schatetsu_progress_v4";
  var CAMPAIGN_KEY_BASE = "schatetsu_campaign_cleared_v4";
  var JLPT_KEY_BASE = "schatetsu_exam_records_v4";
  var AUTH_SESSION_KEY = "schatetsu_auth_session_v2";
  var REMEMBERED_NAME_KEY = "schatetsu_remember_name_v2";
  var REMEMBER_PREF_KEY = "schatetsu_remember_pref_v2";
  var STUDY_LANG_KEY = "schatetsu_study_lang_v2";
  var DB_RESET_MARKER = "schatetsu_db_reset_v4";
  var ELEMENT_EMOJI = {
    fire: "\u{1F525}",
    water: "\u{1F4A7}",
    earth: "\u{1F33F}",
    wind: "\u{1F32A}\uFE0F",
    lightning: "\u26A1",
    ice: "\u2744\uFE0F",
    dark: "\u{1F311}",
    light: "\u2728"
  };
  var DEFAULT_ACHIEVEMENTS = [
    { id: "first_win", name: "First Victory", nameJp: "\u521D\u52DD\u5229", description: "Win your first battle", unlockedAt: null, icon: "\u{1F3C6}" },
    { id: "combo_5", name: "Combo Master", nameJp: "\u9023\u6483\u9054\u4EBA", description: "Reach a 5x quiz combo", unlockedAt: null, icon: "\u{1F525}" },
    { id: "combo_10", name: "Unstoppable", nameJp: "\u7121\u53CC", description: "Reach a 10x quiz combo", unlockedAt: null, icon: "\u26A1" },
    { id: "kana_learner", name: "Kana Initiate", nameJp: "\u4EEE\u540D\u5165\u9580", description: "Answer 20 questions", unlockedAt: null, icon: "\u3042" },
    { id: "kanji_warrior", name: "Kanji Blade", nameJp: "\u6F22\u5B57\u5263\u58EB", description: "Master 5 kanji items", unlockedAt: null, icon: "\u5263" },
    { id: "story_clear", name: "Dojo Champion", nameJp: "\u9053\u5834\u5236\u8987", description: "Clear Story Mode", unlockedAt: null, icon: "\u{1F451}" }
  ];
  var COURSE_LEVEL_META = {
    1: { diff: "beginner", code: "Beginner", tier: "Lv.1 \u2022 A1/N5", ranks: ["N5"], timer: 15, quizScale: 2, cpuMult: 0.8, bossHpMult: 1, telegraphMs: 760, xpMult: 1, bossIdx: 1 },
    2: { diff: "intermediate", code: "Intermediate", tier: "Lv.2 \u2022 A2/N4", ranks: ["N4"], timer: 12, quizScale: 3, cpuMult: 1.02, bossHpMult: 1.15, telegraphMs: 640, xpMult: 1.2, bossIdx: 17 },
    3: { diff: "hard", code: "Hard", tier: "Lv.3 \u2022 B1/N3", ranks: ["N3"], timer: 9, quizScale: 4, cpuMult: 1.25, bossHpMult: 1.32, telegraphMs: 520, xpMult: 1.45, bossIdx: 36 },
    4: { diff: "ultra", code: "Ultra", tier: "Lv.4 \u2022 B2/N2", ranks: ["N2"], timer: 7, quizScale: 5, cpuMult: 1.45, bossHpMult: 1.52, telegraphMs: 430, xpMult: 1.75, bossIdx: 55 },
    5: { diff: "native", code: "Native Level", tier: "Lv.5 \u2022 C1-C2/N1", ranks: ["N1"], timer: 5, quizScale: 5, cpuMult: 1.65, bossHpMult: 1.75, telegraphMs: 360, xpMult: 2.1, bossIdx: 72 }
  };
  var DIFF_TO_COURSE_LEVEL = {
    beginner: 1,
    intermediate: 2,
    hard: 3,
    ultra: 4,
    native: 5
  };
  function normalizeDifficulty(raw) {
    if (raw === "easy" || raw === "beginner") return "beginner";
    if (raw === "normal" || raw === "intermediate") return "intermediate";
    if (raw === "hard" || raw === "ultra" || raw === "native") return raw;
    return "beginner";
  }
  var PLAYER_NAME_RE = /^[a-zA-Z0-9][a-zA-Z0-9 _-]{1,22}[a-zA-Z0-9]$/;
  function isValidPlayerName(raw) {
    const trimmed = (raw || "").trim().replace(/\s+/g, " ");
    if (!PLAYER_NAME_RE.test(trimmed)) return false;
    const low = trimmed.toLowerCase();
    return !(low === "guest" || low.startsWith("guest_") || low.startsWith("guest-") || low === "offline_private" || low === "local_anon" || low === "anon" || low === "anonymous");
  }
  function defaultSettings() {
    return {
      bgmVolume: 0.35,
      sfxVolume: 0.65,
      bgmMuted: false,
      language: "id",
      studyLanguage: "ja",
      difficulty: "beginner",
      showRomaji: true,
      showFurigana: true,
      showHints: true,
      showMultiSubs: true,
      secondarySubLang: "auto",
      autoPronounce: false,
      ttsRate: 0.92,
      autoAdvanceMs: 0,
      showKeyHints: true,
      vfxLevel: "normal",
      screenShake: true,
      particleEffects: true,
      bloomEnabled: true,
      quizTimeLimit: 0,
      fullscreen: false
    };
  }
  function defaultProgress() {
    return {
      level: 1,
      xp: 0,
      xpToNext: 100,
      totalXp: 0,
      unlockedCharacters: Array.from({ length: 89 }, (_, i) => i + 1),
      selectedCharacter: 1,
      hiraganaProgress: { total: 104, mastered: 0, learning: 0, unseen: 104, accuracy: 0 },
      katakanaProgress: { total: 104, mastered: 0, learning: 0, unseen: 104, accuracy: 0 },
      vocabProgress: { total: 264, mastered: 0, learning: 0, unseen: 264, accuracy: 0 },
      kanjiProgress: { total: 159, mastered: 0, learning: 0, unseen: 159, accuracy: 0 },
      grammarProgress: { total: 50, mastered: 0, learning: 0, unseen: 50, accuracy: 0 },
      battlesWon: 0,
      battlesLost: 0,
      totalQuizAnswered: 0,
      totalQuizCorrect: 0,
      longestStreak: 0,
      currentStreak: 0,
      quizStats: {},
      mistakes: [],
      bookmarks: [],
      lastPlayedDate: "",
      dailyCount: 0,
      dailyStreak: 1,
      partnerId: "shiba",
      unlockedStamps: [],
      achievements: DEFAULT_ACHIEVEMENTS.map((a) => ({ ...a })),
      settings: defaultSettings()
    };
  }
  function $(id) {
    return document.getElementById(id);
  }
  var MOVEMENT_MISSIONS = [
    { id: "move_advance", key: "Q", quizType: "hiragana_read" },
    { id: "move_retreat", key: "E", quizType: "katakana_read" },
    { id: "move_focus", key: "R", quizType: "vocab_translate" }
  ];
  var SchatetsuGame = class {
    constructor() {
      this.audio = new AudioEngine();
      this.effects = new EffectsEngine();
      this.renderer = new FighterRenderer();
      this.physicsSim = new PhysicsSimEngine();
      this.pronunciation = new PronunciationEngine();
      this.rhythmEngine = new RhythmTimingEngine();
      this.webglAura = new WebGLAuraEngine();
      this.authSession = this.loadStoredAuthSession();
      this.progress = this.loadProgress();
      this.screen = "GATE";
      this.battle = null;
      this.dojo = {
        category: "hiragana",
        currentQuestion: null,
        questionsAnswered: 0,
        questionsCorrect: 0,
        streak: 0,
        bestStreak: 0,
        sessionStartTime: Date.now()
      };
      this.selectedP1Index = 0;
      this.selectedCpuIndex = 4;
      this.selectedStageIndex = 0;
      this.charFilterElement = "all";
      this.selectedCourseLevel = 1;
      this.selectedBookId = "minna_1";
      this.battleBookId = null;
      this.selectedJlptTier = "N5";
      this.activeJlptTier = null;
      this.activeJlptMode = "gauntlet";
      this.jlptSurvivalLives = 3;
      this.jlptScore = 0;
      this.jlptBlitzTimer = 60;
      this.jlptRecords = this.loadJlptRecords();
      this.campaignCleared = this.loadCampaignCleared();
      this.activeCampaignLevel = null;
      this.selectedCampaignArc = 0;
      // 0 = All 45
      this.isStoryMode = false;
      this.storyStage = 0;
      this.storyBossIds = [1, 9, 17, 25, 37];
      this.dojoCardIndex = 0;
      this.dojoFlipped = false;
      this.dojoPracticeMode = false;
      this.dojoSubMode = "card";
      this.radicalPuzzleIdx = 0;
      this.radicalPicked = [];
      this.radicalChecked = false;
      this.kakitoriBound = false;
      this.zukanFilter = "all";
      this.zukanQuery = "";
      this.studyLang = normalizeStudyLanguage(localStorage.getItem(STUDY_LANG_KEY));
      this.nonJaDojoCat = "all";
      this.langSelectReturnTo = "GATE";
      this.glossaryCategory = "all";
      this.glossaryJlpt = "ALL";
      this.glossaryQuery = "";
      this.isCozyNight = localStorage.getItem("schatetsu_theme_v2") === "cozy-night";
      this.questModeState = null;
      this.cpuTelegraphTimeout = null;
      this.battleTimers = [];
      this.matchEnded = false;
      this.openedSettingsFromGate = false;
      this.jlptMockTestMode = false;
      this.quizVoiceRate = 0.92;
      this.autoAdvanceTimeout = null;
      this.partnerShieldUsed = false;
      this.finisherTriggered = false;
      this.cpuEnraged = false;
      this.playerFever = 0;
      this.overdriveTurns = 0;
      this.partnerAssistCd = 0;
      this.activeBattleEvent = null;
      this.pendingQuizAction = null;
      this.activeQuiz = null;
      this.activeQuizSkill = null;
      this.quizStartTime = 0;
      this.quizRemaining = 10;
      this.quizTotal = 10;
      this.quizAnswered = false;
      this.learnedWordsInBattle = [];
      this.playerPosBuffAtk = 1;
      this.cpuPosBuffAtk = 1;
      this.battleTimerAcc = 0;
      this.lastFrameTime = performance.now();
      this.totalTime = 0;
      // WebAssembly native combat, physics & SRS/AI engines
      this.wasmCombat = null;
      this.wasmSrsAi = null;
      this.activityLog = [];
    }
    resetLegacyLocalDbOnce() {
      try {
        if (localStorage.getItem(DB_RESET_MARKER) === "1") return;
        const toRemove = [];
        for (let i = 0; i < localStorage.length; i++) {
          const k = localStorage.key(i);
          if (k && (k.startsWith("nihongo_") || k.includes("_v1") || k.includes("_v2") || k.includes("_v3"))) {
            toRemove.push(k);
          }
        }
        toRemove.forEach((k) => localStorage.removeItem(k));
        sessionStorage.clear();
        this.authSession = null;
        localStorage.setItem(DB_RESET_MARKER, "1");
      } catch {
      }
    }
    async init() {
      try {
        this.updateLoading(20, "Loading Schatetsu Database...");
        this.resetLegacyLocalDbOnce();
        const guessedLang = normalizeStudyLanguage(localStorage.getItem(STUDY_LANG_KEY));
        const [, loadedData] = await Promise.all([
          this.ensureAuthSession(),
          this.loadAllData(),
          loadStudyLanguagePack(guessedLang)
        ]);
        this.progress = this.loadProgress();
        this.selectedCourseLevel = DIFF_TO_COURSE_LEVEL[normalizeDifficulty(this.progress.settings.difficulty)];
        this.studyLang = normalizeStudyLanguage(
          this.progress.settings.studyLanguage || localStorage.getItem(this.getUserStorageKey(STUDY_LANG_KEY)) || localStorage.getItem(STUDY_LANG_KEY)
        );
        this.progress.settings.studyLanguage = this.studyLang;
        this.campaignCleared = this.loadCampaignCleared();
        this.jlptRecords = this.loadJlptRecords();
        this.quizVoiceRate = this.progress.settings.ttsRate ?? 0.92;
        this.pronunciation.setRate(this.quizVoiceRate);
        this.pronunciation.onMissingVoice((locale) => {
          this.audio.playSFX("select");
          this.showToast(`Voice OS (${locale}) belum tersedia \u2014 gunakan mode baca & audio bantu.`, "\u{1F50A}");
        });
        document.documentElement.classList.toggle("hide-key-hints", this.progress.settings.showKeyHints === false);
        document.documentElement.dataset.vfx = this.progress.settings.vfxLevel || "normal";
        this.data = loadedData;
        if (this.studyLang !== guessedLang) {
          await loadStudyLanguagePack(this.studyLang);
        }
        this.quiz = new QuizEngine(this.data, this.progress);
        this.quiz.setPronunciationEngine(this.pronunciation);
        this.quiz.setStudyLanguage(this.studyLang);
        this.quiz.recomputeCategoryMastery();
        this.updateLoading(75, "Memuat Game Engines...");
        this.initWasmEngine();
        this.physicsSim.init();
        this.webglAura.mount($("battle-webgl-canvas"));
        this.initResizeHandler();
        this.updateDailyStreakOnLoad();
        this.applyTheme();
        this.updateStudyLanguageUI();
        this.changeLanguage(this.progress.settings.language, true);
        this.bindUIEvents();
        this.bindKeyboard();
        this.updateAuthStatusUI();
        this.audio.updateSettings(this.progress.settings);
        this.syncBgmUI();
        this.updateQuestHeaderUI();
        this.updateGateUI();
        const unlockAudio = () => {
          this.pronunciation.unlock();
          this.audio.init().then(() => {
            this.audio.ensureResumed();
            this.audio.updateSettings(this.progress.settings);
            if (this.audio.isRunning()) {
              window.removeEventListener("pointerdown", unlockAudio, true);
              window.removeEventListener("keydown", unlockAudio, true);
            }
          }).catch(() => {
          });
        };
        window.addEventListener("pointerdown", unlockAudio, { capture: true });
        window.addEventListener("keydown", unlockAudio, { capture: true });
        this.updateLoading(100, "Ready \u2014 \u6E96\u5099\u5B8C\u4E86!");
        const loadEl = $("screen-loading");
        if (loadEl) {
          loadEl.classList.remove("active");
          loadEl.style.display = "none";
        }
        this.switchScreen("GATE");
        this.syncFromServer();
        requestAnimationFrame((t2) => this.loop(t2));
        window.setTimeout(() => {
          if ("serviceWorker" in navigator) {
            navigator.serviceWorker.getRegistrations().then((regs) => {
              regs.forEach((r) => r.unregister().catch(() => {
              }));
            }).catch(() => {
            });
          }
          if ("caches" in window) {
            caches.keys().then((keys) => keys.forEach((k) => caches.delete(k))).catch(() => {
            });
          }
        }, 100);
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        this.updateLoading(100, `Load error: ${msg}`);
        console.error("Schatetsu init failed:", err);
      }
    }
    initWasmEngine() {
      fetch("dist/combat_engine.wasm").then((r) => r.ok ? r.arrayBuffer() : Promise.reject(new Error("wasm fetch failed"))).then((buf) => WebAssembly.instantiate(buf)).then((res) => {
        const exp = res.instance.exports;
        if (exp && typeof exp.calc_damage === "function") {
          this.wasmCombat = exp;
        }
      }).catch(() => {
      });
      fetch("dist/srs_ai_engine.wasm").then((r) => r.ok ? r.arrayBuffer() : Promise.reject(new Error("srs_ai wasm fetch failed"))).then((buf) => WebAssembly.instantiate(buf)).then((res) => {
        const exp = res.instance.exports;
        if (exp && typeof exp.ai_decide_action === "function") {
          this.wasmSrsAi = exp;
          this.quiz?.setWasmSrsIntervalFn(exp.sm2_next_interval);
        }
      }).catch(() => {
      });
    }
    updateLoading(pct, status) {
      const fill = $("loading-bar-fill");
      const st = $("loading-status");
      const pc = $("loading-percent");
      if (fill) fill.style.width = `${pct}%`;
      if (st) st.textContent = status;
      if (pc) pc.textContent = `${pct}%`;
    }
    async loadAllData() {
      const fetchJson = async (url) => {
        const res = await fetch(url);
        if (!res.ok) throw new Error(`Failed loading ${url}`);
        return await res.json();
      };
      const [hiragana, katakana, vocabulary, kanji, grammar, characters, textbooks, jlptLevels, campaignLevels] = await Promise.all([
        fetchJson("data/hiragana.json"),
        fetchJson("data/katakana.json"),
        fetchJson("data/vocabulary.json"),
        fetchJson("data/kanji.json"),
        fetchJson("data/grammar.json"),
        fetchJson("data/characters.json"),
        fetchJson("data/textbooks.json"),
        fetchJson("data/jlpt_levels.json"),
        fetchJson("data/campaign_levels.json")
      ]);
      this.progress.hiraganaProgress.total = hiragana.length;
      this.progress.katakanaProgress.total = katakana.length;
      this.progress.vocabProgress.total = vocabulary.length;
      this.progress.kanjiProgress.total = kanji.length;
      this.progress.grammarProgress.total = grammar.length;
      return { hiragana, katakana, vocabulary, kanji, grammar, characters, textbooks, jlptLevels, campaignLevels };
    }
    // ---------------------------------------------------------------------------
    // Resize Hook (No old spinning 3D Title background)
    // ---------------------------------------------------------------------------
    addBattleTimer(fn, ms) {
      const id = window.setTimeout(() => {
        this.battleTimers = this.battleTimers.filter((t2) => t2 !== id);
        fn();
      }, ms);
      this.battleTimers.push(id);
      return id;
    }
    clearBattleTimers() {
      this.battleTimers.forEach((id) => window.clearTimeout(id));
      this.battleTimers = [];
      if (this.cpuTelegraphTimeout !== null) {
        window.clearTimeout(this.cpuTelegraphTimeout);
        this.cpuTelegraphTimeout = null;
      }
      if (this.autoAdvanceTimeout !== null) {
        window.clearTimeout(this.autoAdvanceTimeout);
        this.autoAdvanceTimeout = null;
      }
      $("vs-splash")?.classList.remove("active");
      $("round-announce")?.classList.remove("active");
      const fin = $("finisher-modal");
      if (fin) fin.style.display = "none";
      const explainCard = $("quiz-explain-card");
      if (explainCard) explainCard.style.display = "none";
      try {
        this.pronunciation.stopAll();
      } catch {
      }
    }
    initResizeHandler() {
      window.addEventListener("resize", () => {
        if (this.screen === "BATTLE" || this.screen === "QUIZ") {
          this.resizeBattleCanvas(false);
        }
      });
    }
    // ---------------------------------------------------------------------------
    // Screen Transitions
    // ---------------------------------------------------------------------------
    hasValidPlayerSession() {
      return Boolean(this.authSession && isValidPlayerName(this.authSession.username) && this.authSession.userId);
    }
    switchScreen(target) {
      this.audio.ensureResumed();
      if (target !== "GATE" && !(target === "SETTINGS" && this.openedSettingsFromGate) && !this.hasValidPlayerSession()) {
        target = "GATE";
      }
      if ((this.screen === "BATTLE" || this.screen === "QUIZ") && target !== "BATTLE" && target !== "QUIZ") {
        this.clearBattleTimers();
        this.pendingQuizAction = null;
      }
      if (this.screen === "QUEST_GAME" && target !== "QUEST_GAME" && this.questModeState?.timerId != null) {
        window.clearInterval(this.questModeState.timerId);
        this.questModeState.timerId = null;
      }
      this.screen = target;
      const map = {
        GATE: "screen-gate",
        LANG_SELECT: "screen-langselect",
        TITLE: "screen-title",
        CHARACTER_SELECT: "screen-charselect",
        LIBRARY: "screen-library",
        GLOSSARY: "screen-glossary",
        JLPT: "screen-jlpt",
        CAMPAIGN: "screen-campaign",
        BATTLE: "screen-battle",
        QUIZ: "screen-quiz",
        QUEST_GAME: "screen-quest-game",
        VICTORY: "screen-victory",
        DOJO: "screen-dojo",
        PROGRESS: "screen-progress",
        SETTINGS: "screen-settings",
        PAUSE: "screen-settings"
      };
      document.querySelectorAll(".screen").forEach((el) => {
        if (el.id !== "screen-loading") {
          el.classList.remove("active");
        }
      });
      if (target === "QUIZ") {
        $("screen-battle")?.classList.add("active");
        $("screen-quiz")?.classList.add("active");
      } else {
        $(map[target])?.classList.add("active");
      }
      if (target === "GATE") {
        this.updateGateUI();
      }
      if (target === "LANG_SELECT") {
        this.renderLangSelect();
      }
      if (target === "TITLE") {
        this.audio.playBGM("title");
        this.updateLevelPillsUI();
        this.updateLobbySkyCycle();
      }
      if (target === "CHARACTER_SELECT") {
        this.audio.playBGM("menu");
        this.renderCharSelect();
      }
      if (target === "LIBRARY") {
        this.audio.playBGM("dojo");
        this.renderLibrary();
      }
      if (target === "GLOSSARY") {
        this.audio.playBGM("dojo");
        this.renderGlossary();
      }
      if (target === "JLPT") {
        this.audio.playBGM("menu");
        this.renderJlptArena();
      }
      if (target === "CAMPAIGN") {
        this.audio.playBGM("menu");
        this.renderCampaignMap();
      }
      if (target === "BATTLE") {
        this.audio.playBGM("battle");
        this.resizeBattleCanvas(false);
        requestAnimationFrame(() => this.resizeBattleCanvas(false));
      }
      if (target === "DOJO") {
        this.audio.playBGM("dojo");
        this.renderDojo();
      }
      if (target === "PROGRESS") {
        this.audio.playBGM("menu");
        this.renderProgressScreen();
      }
      if (target === "SETTINGS") {
        this.renderSettingsScreen();
      }
      const quickBar = $("global-quick-bar");
      const closeBtn = $("btn-global-close");
      if (quickBar) {
        quickBar.style.display = target === "GATE" || target === "LANG_SELECT" || target === "BATTLE" || target === "QUIZ" ? "none" : "flex";
      }
      if (closeBtn) {
        closeBtn.style.display = target === "TITLE" ? "none" : "inline-flex";
      }
      this.syncBgmUI();
      this.updateQuestHeaderUI();
    }
    get lang() {
      return normalizeLanguage(this.progress?.settings?.language);
    }
    tr(key, vars) {
      return t(this.lang, key, vars);
    }
    changeLanguage(nextRaw, quiet = false) {
      const next = normalizeLanguage(nextRaw);
      this.progress.settings.language = next;
      this.saveProgress();
      const hudSel = $("hud-lang-select");
      if (hudSel) hudSel.value = next;
      document.querySelectorAll("[data-set-lang]").forEach((btn) => {
        btn.classList.toggle("active", btn.dataset.setLang === next);
      });
      applyDomTranslations(next);
      this.applyTheme();
      this.syncBgmUI();
      this.updateStudyLanguageUI();
      this.updateGateUI();
      this.updateLevelPillsUI();
      this.updateLobbySkyCycle();
      this.updateQuestHeaderUI();
      if (this.screen === "LANG_SELECT") this.renderLangSelect();
      else if (this.screen === "CHARACTER_SELECT") this.renderCharSelect();
      else if (this.screen === "LIBRARY") this.renderLibrary();
      else if (this.screen === "GLOSSARY") this.renderGlossary();
      else if (this.screen === "JLPT") this.renderJlptArena();
      else if (this.screen === "CAMPAIGN") this.renderCampaignMap();
      else if (this.screen === "DOJO") this.renderDojo();
      else if (this.screen === "PROGRESS") this.renderProgressScreen();
      else if (this.screen === "SETTINGS") this.renderSettingsScreen();
      else if (this.screen === "QUEST_GAME") this.renderQuestGame();
      if (!quiet) {
        const names = {
          id: "Bahasa Indonesia",
          en: "English",
          nl: "Nederlands",
          zh: "\u4E2D\u6587 (Mandarin)",
          de: "Deutsch"
        };
        this.showToast(names[next], "\u{1F310}");
      }
    }
    setStudyLanguage(code) {
      this.studyLang = normalizeStudyLanguage(code);
      this.progress.settings.studyLanguage = this.studyLang;
      try {
        localStorage.setItem(this.getUserStorageKey(STUDY_LANG_KEY), this.studyLang);
        localStorage.setItem(STUDY_LANG_KEY, this.studyLang);
      } catch {
      }
      this.saveProgress();
      this.campaignCleared = this.loadCampaignCleared();
      this.jlptRecords = this.loadJlptRecords();
      this.quiz.setStudyLanguage(this.studyLang);
      void Promise.all([loadStudyLanguagePack(this.studyLang), this.syncFromServer()]).then(() => {
        this.updateLevelPillsUI();
        if (this.screen === "LIBRARY") this.renderLibrary();
        else if (this.screen === "GLOSSARY") this.renderGlossary();
        else if (this.screen === "JLPT") this.renderJlptArena();
        else if (this.screen === "CAMPAIGN") this.renderCampaignMap();
        else if (this.screen === "DOJO") this.renderDojo();
        else if (this.screen === "PROGRESS") this.renderProgressScreen();
      });
      this.nonJaDojoCat = "all";
      this.dojoCardIndex = 0;
      this.dojoFlipped = false;
      this.glossaryCategory = "all";
      this.glossaryJlpt = "ALL";
      this.updateStudyLanguageUI();
      this.updateLevelPillsUI();
      const meta = getStudyLanguageMeta(this.studyLang);
      this.showToast(`${meta.native} (${meta.examStandard})`, meta.sampleChar);
    }
    getExamShortName() {
      return getStudyLanguageMeta(this.studyLang).examStandard.split("\u2022")[0].trim();
    }
    getExamTierLabel(tier) {
      if (this.studyLang === "ja") return tier;
      const lvMap = { N5: 1, N4: 2, N3: 3, N2: 4, N1: 5 };
      return `Lv.${lvMap[tier] || 1}`;
    }
    getActiveMultiBank() {
      return this.studyLang === "ja" ? [] : MULTILANG_BANKS[this.studyLang];
    }
    getNonJaDojoPool() {
      const all = this.getActiveMultiBank();
      if (this.nonJaDojoCat === "all") return all;
      const filtered = all.filter((x) => x.section === this.nonJaDojoCat);
      return filtered.length > 0 ? filtered : all;
    }
    updateStudyLanguageUI() {
      const meta = getStudyLanguageMeta(this.studyLang);
      const examShort = this.getExamShortName();
      const isJa = this.studyLang === "ja";
      const isId = this.lang === "id";
      const lbl = $("hud-study-lang-label");
      if (lbl) lbl.textContent = meta.native;
      const btn = $("btn-hud-study-lang");
      if (btn) btn.title = `${meta.native} (${meta.examStandard})`;
      const heroSub = document.querySelector('[data-i18n="lobby.heroSub"]');
      const campDesc = document.querySelector('[data-i18n="lobby.camp.desc"]');
      const jlptTitle = document.querySelector('[data-i18n="lobby.jlpt.title"]');
      const jlptDesc = document.querySelector('[data-i18n="lobby.jlpt.desc"]');
      const storyDesc = document.querySelector('[data-i18n="lobby.story.desc"]');
      const libTitle = document.querySelector('[data-i18n="lobby.lib.title"]');
      const libBadge = document.querySelector('[data-i18n="lobby.lib.badge"]');
      const libDesc = document.querySelector('[data-i18n="lobby.lib.desc"]');
      const freeDesc = document.querySelector('[data-i18n="lobby.free.desc"]');
      const dojoDesc = document.querySelector('[data-i18n="lobby.dojo.desc"]');
      const sswTitle = document.querySelector('[data-i18n="lobby.util.ssw"]');
      if (isJa) {
        if (heroSub) heroSub.innerHTML = this.tr("lobby.heroSub");
        if (campDesc) campDesc.innerHTML = this.tr("lobby.camp.desc");
        if (jlptTitle) jlptTitle.textContent = this.tr("lobby.jlpt.title");
        if (jlptDesc) jlptDesc.innerHTML = this.tr("lobby.jlpt.desc");
        if (storyDesc) storyDesc.innerHTML = this.tr("lobby.story.desc");
        if (libTitle) libTitle.textContent = this.tr("lobby.lib.title");
        if (libBadge) libBadge.textContent = this.tr("lobby.lib.badge");
        if (libDesc) libDesc.innerHTML = this.tr("lobby.lib.desc");
        if (freeDesc) freeDesc.innerHTML = this.tr("lobby.free.desc");
        if (dojoDesc) dojoDesc.innerHTML = this.tr("lobby.dojo.desc");
        if (sswTitle) sswTitle.textContent = this.tr("lobby.util.ssw");
      } else {
        if (heroSub) {
          heroSub.innerHTML = isId ? `Kuasai <strong>${meta.native}</strong> (${meta.examStandard}) dari <strong>Beginner</strong> hingga <strong>Native Level</strong> bersama Mecha Chibi!` : `Master <strong>${meta.native}</strong> (${meta.examStandard}) from <strong>Beginner</strong> to <strong>Native Level</strong> with Chibi Mechas!`;
        }
        if (campDesc) {
          const totalStages = this.data?.campaignLevels?.length || 60;
          campDesc.textContent = isId ? `${totalStages} Stage ${meta.native} (${examShort}) dari Level 1 (Beginner) hingga Grandmaster.` : `${totalStages}-Stage ${meta.native} (${examShort}) journey from Level 1 to Grandmaster mastery.`;
        }
        if (jlptTitle) jlptTitle.textContent = `${examShort} Exam Games (Lv.1 \u2192 Lv.5)`;
        if (jlptDesc) jlptDesc.textContent = `${meta.native} \u2014 Gauntlet, Speed Blitz 60s & Survival (${examShort})`;
        if (storyDesc) {
          storyDesc.textContent = isId ? `Tantang 5 Master ${meta.native} dalam duel seru!` : `Challenge 5 ${meta.native} Masters in tactical duels!`;
        }
        if (libTitle) libTitle.textContent = isId ? `Modul ${meta.native}` : `${meta.native} Modules`;
        if (libBadge) libBadge.textContent = "4 Modul";
        if (libDesc) libDesc.textContent = `${meta.examStandard} \u2014 Ringkasan materi, tata bahasa & latihan`;
        if (freeDesc) freeDesc.textContent = isId ? `Pilih 1 dari 89 Chibi Mecha \u2022 Duel ${meta.native}` : `Pick 1 of 89 Chibi Mechas \u2022 ${meta.native} Duel`;
        if (dojoDesc) dojoDesc.textContent = isId ? `Flashcard & latihan menulis ${meta.native}` : `${meta.native} flashcards & writing practice`;
        if (sswTitle) sswTitle.textContent = isId ? "Dialog Roleplay" : "Dialogue Roleplay";
      }
      const tierNames = ["N5", "N4", "N3", "N2", "N1"];
      document.querySelectorAll("[data-jlpt-pip]").forEach((pip, idx) => {
        const pipTier = tierNames[idx] || pip.dataset.jlptPip || "N5";
        pip.textContent = isJa ? pipTier : `Lv.${idx + 1}`;
      });
      const diffSubBadge = $("jlpt-sync-badge");
      if (diffSubBadge && !isJa) {
        diffSubBadge.textContent = `${examShort} \u2022 Lv.${this.selectedCourseLevel}`;
      }
    }
    renderLangSelect() {
      const grid = $("langselect-grid");
      if (!grid) return;
      grid.innerHTML = "";
      STUDY_LANGUAGES.forEach((item) => {
        const card = document.createElement("button");
        card.type = "button";
        card.className = "lang-pick-card" + (item.code === this.studyLang ? " active" : "");
        card.style.setProperty("--lang-accent", item.accent);
        const localName = this.lang === "id" ? item.nameId : item.nameEn;
        card.innerHTML = `
        <div class="lang-pick-card__top">
          <div class="lang-pick-card__native">${item.native}</div>
          <span class="lang-pick-card__sample">${item.sampleChar}</span>
        </div>
        <div class="lang-pick-card__name">${localName}</div>
        <span class="lang-pick-card__exam">${item.examStandard}</span>
      `;
        card.addEventListener("click", () => {
          this.audio.playSFX("confirm");
          this.setStudyLanguage(item.code);
          this.switchScreen("TITLE");
        });
        grid.appendChild(card);
      });
    }
    applyTheme() {
      document.documentElement.classList.toggle("cozy-night", this.isCozyNight);
      const icon = $("theme-icon");
      const label = $("theme-label");
      if (icon) icon.textContent = this.isCozyNight ? "\u2600\uFE0F" : "\u{1F319}";
      if (label) label.textContent = this.isCozyNight ? this.tr("hud.themeDay") : this.tr("hud.themeNight");
    }
    toggleBgmMuted() {
      const nextMuted = !(this.progress.settings.bgmMuted ?? false);
      this.progress.settings.bgmMuted = nextMuted;
      this.audio.setBGMMuted(nextMuted);
      this.saveProgress();
      this.syncBgmUI();
    }
    syncBgmUI() {
      const muted = Boolean(this.progress.settings.bgmMuted);
      const globalBtn = $("btn-global-bgm");
      if (globalBtn) {
        globalBtn.classList.toggle("muted", muted);
        globalBtn.setAttribute("aria-pressed", String(!muted));
      }
      const bgmEq = $("bgm-eq");
      if (bgmEq) {
        bgmEq.classList.toggle("eq-muted", muted);
      }
      const bgmLabel = $("bgm-label");
      if (bgmLabel) {
        bgmLabel.textContent = muted ? this.tr("hud.bgmOff") : this.tr("hud.bgmOn");
      }
      const battleBtn = $("btn-battle-bgm");
      if (battleBtn) {
        battleBtn.textContent = muted ? "\u{1F507} Muted" : "\u{1F50A} BGM";
        battleBtn.classList.toggle("muted", muted);
      }
      const settingsToggle = $("set-bgm-mute-toggle");
      if (settingsToggle) {
        settingsToggle.checked = !muted;
      }
    }
    // ---------------------------------------------------------------------------
    // UI Event Bindings
    // ---------------------------------------------------------------------------
    bindUIEvents() {
      $("btn-story")?.addEventListener("click", () => {
        this.audio.playSFX("confirm");
        this.isStoryMode = true;
        this.battleBookId = null;
        this.activeJlptTier = null;
        this.activeCampaignLevel = null;
        this.storyStage = 0;
        this.selectedP1Index = 0;
        const bossIdx = this.data.characters.findIndex((c) => c.id === this.storyBossIds[0]);
        this.selectedCpuIndex = bossIdx >= 0 ? bossIdx : 1;
        this.startBattle();
      });
      $("btn-library")?.addEventListener("click", () => {
        this.audio.playSFX("confirm");
        this.switchScreen("LIBRARY");
      });
      $("btn-glossary")?.addEventListener("click", () => {
        this.audio.playSFX("confirm");
        this.switchScreen("GLOSSARY");
      });
      const glossarySearch = $("glossary-search");
      glossarySearch?.addEventListener("input", () => {
        this.glossaryQuery = glossarySearch.value.trim().toLowerCase();
        this.renderGlossary();
      });
      document.querySelectorAll("[data-glossary-cat]").forEach((btn) => {
        btn.addEventListener("click", () => {
          this.audio.playSFX("select");
          const cat = btn.dataset.glossaryCat || "all";
          this.glossaryCategory = cat;
          this.renderGlossary();
        });
      });
      document.querySelectorAll("[data-glossary-jlpt]").forEach((btn) => {
        btn.addEventListener("click", () => {
          this.audio.playSFX("select");
          const tier = btn.dataset.glossaryJlpt || "ALL";
          this.glossaryJlpt = tier;
          this.renderGlossary();
        });
      });
      $("btn-jlpt")?.addEventListener("click", () => {
        this.audio.playSFX("confirm");
        this.switchScreen("JLPT");
      });
      $("btn-campaign")?.addEventListener("click", () => {
        this.audio.playSFX("confirm");
        this.switchScreen("CAMPAIGN");
      });
      $("btn-campaign-next")?.addEventListener("click", () => {
        this.audio.playSFX("confirm");
        const nextNum = Math.min(this.data.campaignLevels.length || 60, this.getHighestUnlockedCampaignLevel());
        const lv = this.data.campaignLevels.find((c) => c.level === nextNum) || this.data.campaignLevels[0];
        if (lv) this.startCampaignLevel(lv);
      });
      document.querySelectorAll("[data-campaign-arc]").forEach((btn) => {
        btn.addEventListener("click", () => {
          this.audio.playSFX("select");
          this.selectedCampaignArc = Number(btn.dataset.campaignArc) || 0;
          this.renderCampaignMap();
        });
      });
      $("btn-free-battle")?.addEventListener("click", () => {
        this.audio.playSFX("confirm");
        this.isStoryMode = false;
        this.battleBookId = null;
        this.activeJlptTier = null;
        this.activeCampaignLevel = null;
        this.switchScreen("CHARACTER_SELECT");
      });
      document.querySelectorAll("[data-course-level]").forEach((btn) => {
        btn.addEventListener("click", () => {
          const lvl = Number(btn.dataset.courseLevel);
          if (lvl >= 1 && lvl <= 5) {
            this.audio.playSFX("select");
            this.setCourseLevel(lvl);
          }
        });
      });
      $("btn-library-fight")?.addEventListener("click", () => {
        this.audio.playSFX("confirm");
        this.isStoryMode = false;
        this.activeJlptTier = null;
        this.activeCampaignLevel = null;
        this.battleBookId = this.selectedBookId;
        const levelBossIdx = COURSE_LEVEL_META[this.selectedCourseLevel].bossIdx;
        this.selectedCpuIndex = Math.min(this.data.characters.length - 1, levelBossIdx);
        this.startBattle();
      });
      document.querySelectorAll("[data-jlpt-start]").forEach((btn) => {
        btn.addEventListener("click", () => {
          const mode = btn.dataset.jlptStart || "gauntlet";
          this.audio.playSFX("confirm");
          this.startJlptGame(this.selectedJlptTier, mode);
        });
      });
      $("btn-dojo")?.addEventListener("click", () => {
        this.audio.playSFX("confirm");
        this.dojoPracticeMode = false;
        this.switchScreen("DOJO");
      });
      $("btn-progress")?.addEventListener("click", () => {
        this.audio.playSFX("confirm");
        this.switchScreen("PROGRESS");
      });
      $("btn-settings")?.addEventListener("click", () => {
        this.audio.playSFX("confirm");
        this.switchScreen("SETTINGS");
      });
      $("btn-hud-account")?.addEventListener("click", () => {
        this.audio.playSFX("select");
        this.openedSettingsFromGate = false;
        this.switchScreen("SETTINGS");
      });
      document.querySelectorAll("[data-nav-back]").forEach((btn) => {
        btn.addEventListener("click", () => {
          this.audio.playSFX("cancel");
          if (this.screen === "SETTINGS" && this.openedSettingsFromGate) {
            this.openedSettingsFromGate = false;
            this.switchScreen("GATE");
            return;
          }
          this.switchScreen("TITLE");
        });
      });
      $("btn-gate-start")?.addEventListener("click", () => {
        void this.handleGateStart();
      });
      $("btn-gate-switch-user")?.addEventListener("click", () => {
        this.audio.playSFX("cancel");
        void this.handleAuthLogout();
      });
      $("btn-gate-toggle-pass")?.addEventListener("click", () => {
        const p = $("gate-player-pass");
        const btn = $("btn-gate-toggle-pass");
        if (p) {
          p.type = p.type === "password" ? "text" : "password";
          if (btn) btn.textContent = p.type === "password" ? "\u{1F441}\uFE0F" : "\u{1F648}";
        }
      });
      [$("gate-player-name"), $("gate-player-pass")].forEach((el) => {
        el?.addEventListener("keydown", (ev) => {
          if (ev.key === "Enter") {
            ev.preventDefault();
            void this.handleGateStart();
          }
        });
      });
      const rememberEl = $("gate-remember-me");
      if (rememberEl) {
        rememberEl.checked = localStorage.getItem(REMEMBER_PREF_KEY) !== "0";
        rememberEl.addEventListener("change", () => {
          try {
            localStorage.setItem(REMEMBER_PREF_KEY, rememberEl.checked ? "1" : "0");
            if (!rememberEl.checked) {
              localStorage.removeItem(REMEMBERED_NAME_KEY);
            }
          } catch {
          }
        });
      }
      const openLangSelect = () => {
        this.audio.playSFX("select");
        this.langSelectReturnTo = this.screen === "LANG_SELECT" ? "TITLE" : this.screen;
        this.switchScreen("LANG_SELECT");
      };
      $("btn-hud-study-lang")?.addEventListener("click", openLangSelect);
      $("btn-lobby-lang-back")?.addEventListener("click", openLangSelect);
      $("btn-langselect-back")?.addEventListener("click", () => {
        this.audio.playSFX("cancel");
        this.switchScreen(this.langSelectReturnTo);
      });
      $("btn-gate-options")?.addEventListener("click", () => {
        this.audio.playSFX("select");
        this.openedSettingsFromGate = true;
        this.switchScreen("SETTINGS");
      });
      $("btn-gate-quit")?.addEventListener("click", () => {
        this.audio.playSFX("cancel");
        const qm = $("quit-modal");
        if (qm) qm.style.display = "flex";
      });
      $("btn-quit-stay")?.addEventListener("click", () => {
        const qm = $("quit-modal");
        if (qm) qm.style.display = "none";
      });
      $("btn-quit-confirm")?.addEventListener("click", () => {
        const qm = $("quit-modal");
        if (qm) qm.style.display = "none";
        this.audio.stopBGM();
        this.showToast("Terima kasih sudah bermain! Sampai jumpa \u{1F44B}", "\u26E9\uFE0F");
        try {
          window.close();
        } catch {
        }
      });
      $("jlpt-exam-toggle")?.addEventListener("change", (e) => {
        this.jlptMockTestMode = e.target.checked;
        this.audio.playSFX("select");
        this.showToast(
          this.jlptMockTestMode ? "Mode Mock Test Resmi ON (Tanpa Furigana/Romaji)" : "Mode Mock Test Resmi OFF",
          "\u{1F393}"
        );
      });
      $("btn-global-bgm")?.addEventListener("click", () => {
        this.audio.ensureResumed();
        this.toggleBgmMuted();
      });
      $("btn-theme-toggle")?.addEventListener("click", () => {
        this.audio.playSFX("select");
        this.isCozyNight = !this.isCozyNight;
        try {
          localStorage.setItem("schatetsu_theme_v2", this.isCozyNight ? "cozy-night" : "sakura-day");
        } catch {
        }
        this.applyTheme();
      });
      $("btn-hud-home")?.addEventListener("click", () => {
        this.audio.playSFX("select");
        this.switchScreen("TITLE");
      });
      $("hud-lang-select")?.addEventListener("change", (e) => {
        const val = e.target.value;
        this.audio.playSFX("select");
        this.changeLanguage(val);
      });
      $("btn-review-mistakes")?.addEventListener("click", () => {
        this.audio.playSFX("confirm");
        this.openMistakeReview();
      });
      $("btn-srs-due")?.addEventListener("click", () => {
        this.audio.playSFX("confirm");
        this.openSrsDueReview();
      });
      $("btn-progress-srs-practice")?.addEventListener("click", () => {
        this.audio.playSFX("confirm");
        this.openSrsDueReview();
      });
      $("btn-open-ssw")?.addEventListener("click", () => {
        this.audio.playSFX("confirm");
        this.openSSWRoleplay(0);
      });
      $("btn-open-builder")?.addEventListener("click", () => {
        this.audio.playSFX("confirm");
        this.openSentenceBuilder();
      });
      $("btn-open-match")?.addEventListener("click", () => {
        this.audio.playSFX("confirm");
        this.openSpeedMatch();
      });
      $("btn-open-pronounce")?.addEventListener("click", () => {
        this.audio.playSFX("confirm");
        this.openPronunciationStudio();
      });
      $("btn-open-dictation")?.addEventListener("click", () => {
        this.audio.playSFX("confirm");
        this.openListeningDictation();
      });
      $("btn-drill-weakness")?.addEventListener("click", () => {
        this.audio.playSFX("confirm");
        this.openWeaknessDrill();
      });
      $("toggle-furigana")?.addEventListener("change", (e) => {
        const checked = e.target.checked;
        this.progress.settings.showFurigana = checked;
        this.saveProgress();
        this.showToast(checked ? "Furigana (\u3075\u308A\u304C\u306A) diaktifkan" : "Furigana disembunyikan", "\u{1F441}\uFE0F");
      });
      $("toggle-romaji")?.addEventListener("change", (e) => {
        const checked = e.target.checked;
        this.progress.settings.showRomaji = checked;
        this.saveProgress();
        this.showToast(checked ? "Romaji diaktifkan" : "Romaji disembunyikan", "\u{1F524}");
      });
      $("btn-toggle-sfx")?.addEventListener("click", () => {
        const nextVol = this.progress.settings.sfxVolume > 0 ? 0 : 0.75;
        this.progress.settings.sfxVolume = nextVol;
        this.audio.setSFXVolume(nextVol);
        this.saveProgress();
        this.updateQuestHeaderUI();
        if (nextVol > 0) this.audio.playSFX("select");
        this.showToast(nextVol > 0 ? "Efek suara diaktifkan" : "Efek suara dimatikan", nextVol > 0 ? "\u{1F50A}" : "\u{1F507}");
      });
      $("btn-reset-progress")?.addEventListener("click", () => {
        const modal = $("reset-modal");
        if (modal) modal.style.display = "flex";
      });
      $("btn-reset-cancel")?.addEventListener("click", () => {
        const modal = $("reset-modal");
        if (modal) modal.style.display = "none";
      });
      $("btn-reset-confirm")?.addEventListener("click", () => {
        this.progress = defaultProgress();
        this.campaignCleared = [];
        this.saveCampaignCleared();
        this.saveProgress();
        this.quiz.setProgress(this.progress);
        this.updateLevelPillsUI();
        this.updateQuestHeaderUI();
        const modal = $("reset-modal");
        if (modal) modal.style.display = "none";
        this.switchScreen("TITLE");
        this.showToast("Seluruh progres telah direset.", "\u{1F504}");
      });
      $("btn-mecha-parry")?.addEventListener("click", () => this.triggerMechaParry());
      $("btn-mecha-emote")?.addEventListener("click", () => this.triggerMechaEmote());
      $("btn-battle-bgm")?.addEventListener("click", () => {
        this.audio.ensureResumed();
        this.toggleBgmMuted();
      });
      $("btn-global-close")?.addEventListener("click", () => {
        this.audio.playSFX("cancel");
        this.switchScreen("TITLE");
      });
      $("btn-stage-prev")?.addEventListener("click", () => {
        this.audio.playSFX("select");
        this.selectedStageIndex = (this.selectedStageIndex - 1 + STAGES.length) % STAGES.length;
        this.updateStageLabel();
      });
      $("btn-stage-next")?.addEventListener("click", () => {
        this.audio.playSFX("select");
        this.selectedStageIndex = (this.selectedStageIndex + 1) % STAGES.length;
        this.updateStageLabel();
      });
      $("btn-ready-fight")?.addEventListener("click", () => {
        this.audio.playSFX("confirm");
        this.startBattle();
      });
      $("btn-quiz-speak")?.addEventListener("click", () => {
        if (this.activeQuiz) {
          const locale = getStudyLanguageMeta(this.studyLang).speechLang;
          const phonetic = this.quiz.getQuestionSubtitles(this.activeQuiz, false)?.phonetic;
          this.pronunciation.speak(this.activeQuiz.speakText || this.activeQuiz.prompt, locale, this.quizVoiceRate, phonetic);
        }
      });
      $("btn-quiz-speak-slow")?.addEventListener("click", () => {
        if (this.activeQuiz) {
          const locale = getStudyLanguageMeta(this.studyLang).speechLang;
          const phonetic = this.quiz.getQuestionSubtitles(this.activeQuiz, false)?.phonetic;
          this.pronunciation.speakSlowClear(this.activeQuiz.speakText || this.activeQuiz.prompt, locale, phonetic);
        }
      });
      $("btn-quiz-subs-toggle")?.addEventListener("click", () => {
        this.progress.settings.showMultiSubs = !(this.progress.settings.showMultiSubs !== false);
        this.saveProgress();
        if (this.activeQuiz) {
          const isMockExam = Boolean(this.activeJlptTier && this.jlptMockTestMode);
          this.renderMultiSubsBar($("quiz-multi-subs"), this.quiz.getQuestionSubtitles(this.activeQuiz, isMockExam), isMockExam);
        }
        this.audio.playSFX("select");
      });
      $("btn-quiz-rate")?.addEventListener("click", () => {
        this.quizVoiceRate = this.quizVoiceRate === 1 ? 0.7 : 1;
        const rBtn = $("btn-quiz-rate");
        if (rBtn) rBtn.textContent = this.quizVoiceRate < 1 ? "\u{1F422} 0.7x" : "\u{1F407} 1.0x";
        this.audio.playSFX("select");
      });
      $("btn-quiz-continue")?.addEventListener("click", () => this.continueAfterQuizExplain());
      $("btn-rematch")?.addEventListener("click", () => {
        this.audio.playSFX("confirm");
        if (this.activeCampaignLevel && this.battle && this.battle.cpu.currentHp <= 0) {
          const nextNum = this.activeCampaignLevel.level + 1;
          const nextLv = this.data.campaignLevels.find((c) => c.level === nextNum);
          if (nextLv) {
            this.startCampaignLevel(nextLv);
            return;
          }
        }
        if (this.isStoryMode && this.battle && this.battle.cpu.currentHp <= 0 && this.storyStage < this.storyBossIds.length - 1) {
          this.storyStage++;
          const nextIdx = this.data.characters.findIndex((c) => c.id === this.storyBossIds[this.storyStage]);
          this.selectedCpuIndex = nextIdx >= 0 ? nextIdx : (this.selectedCpuIndex + 1) % this.data.characters.length;
        }
        this.startBattle();
      });
      $("btn-victory-select")?.addEventListener("click", () => {
        this.audio.playSFX("select");
        this.switchScreen("CHARACTER_SELECT");
      });
      $("btn-victory-menu")?.addEventListener("click", () => {
        this.audio.playSFX("cancel");
        this.switchScreen("TITLE");
      });
      $("dojo-flashcard")?.addEventListener("click", () => {
        this.dojoFlipped = !this.dojoFlipped;
        $("dojo-flashcard")?.classList.toggle("flipped", this.dojoFlipped);
        this.audio.playSFX("select");
      });
      $("btn-dojo-prev")?.addEventListener("click", () => {
        this.dojoCardIndex = Math.max(0, this.dojoCardIndex - 1);
        this.dojoFlipped = false;
        this.renderDojoCard();
      });
      $("btn-dojo-next")?.addEventListener("click", () => {
        this.dojoCardIndex += 1;
        this.dojoFlipped = false;
        this.renderDojoCard();
      });
      $("btn-dojo-speak")?.addEventListener("click", () => {
        const front = $("dojo-card-char")?.textContent;
        if (front) {
          const locale = getStudyLanguageMeta(this.studyLang).speechLang;
          const phonetic = $("dojo-card-romaji")?.textContent || void 0;
          this.pronunciation.speak(front, locale, 0.95, phonetic);
        }
      });
      $("btn-dojo-speak-slow")?.addEventListener("click", () => {
        const front = $("dojo-card-char")?.textContent;
        if (front) {
          const locale = getStudyLanguageMeta(this.studyLang).speechLang;
          const phonetic = $("dojo-card-romaji")?.textContent || void 0;
          this.pronunciation.speakSlowClear(front, locale, phonetic);
        }
      });
      $("btn-dojo-practice")?.addEventListener("click", () => {
        this.audio.playSFX("confirm");
        this.dojoPracticeMode = true;
        this.openQuizForDojo();
      });
      document.querySelectorAll("[data-dmode]").forEach((btn) => {
        btn.addEventListener("click", () => {
          const mode = btn.dataset.dmode;
          if (!mode) return;
          this.audio.playSFX("select");
          this.dojoSubMode = mode;
          this.radicalPicked = [];
          this.radicalChecked = false;
          this.renderDojo();
        });
      });
      $("btn-kakitori-prev")?.addEventListener("click", () => {
        this.dojoCardIndex = Math.max(0, this.dojoCardIndex - 1);
        this.renderKakitoriPanel();
      });
      $("btn-kakitori-next")?.addEventListener("click", () => {
        this.dojoCardIndex += 1;
        this.renderKakitoriPanel();
      });
      $("btn-kakitori-clear")?.addEventListener("click", () => {
        const c = $("kakitori-canvas");
        const ctx = c?.getContext("2d");
        if (c && ctx) ctx.clearRect(0, 0, c.width, c.height);
        this.audio.playSFX("select");
      });
      $("btn-kakitori-speak")?.addEventListener("click", () => {
        const txt = $("kakitori-guide")?.textContent;
        if (txt) this.quiz.speakJapanese(txt, 0.82);
      });
      $("btn-open-zukan")?.addEventListener("click", () => {
        this.audio.playSFX("confirm");
        this.openMechaZukan();
      });
      $("btn-zukan-close")?.addEventListener("click", () => {
        const m = $("zukan-modal");
        if (m) m.style.display = "none";
        this.audio.playSFX("select");
      });
      $("zukan-search")?.addEventListener("input", (e) => {
        this.zukanQuery = e.target.value;
        this.renderMechaZukanBody();
      });
    }
    bindKeyboard() {
      document.addEventListener("keydown", (e) => {
        const targetEl = e.target;
        if (targetEl && (targetEl.tagName === "INPUT" || targetEl.tagName === "TEXTAREA" || targetEl.tagName === "SELECT" || targetEl.isContentEditable)) {
          return;
        }
        const finModal = $("finisher-modal");
        if (finModal && finModal.style.display === "flex") return;
        const zukanModal = $("zukan-modal");
        if (zukanModal && zukanModal.style.display === "flex") {
          if (e.key === "Escape") zukanModal.style.display = "none";
          return;
        }
        const questModal = $("quest-modal");
        if (questModal && questModal.style.display === "flex") {
          if (e.key === "Escape") questModal.style.display = "none";
          return;
        }
        if (this.screen === "QUIZ") {
          if (this.quizAnswered && (e.key === "Enter" || e.key === " ")) {
            e.preventDefault();
            this.continueAfterQuizExplain();
            return;
          }
          if (["1", "2", "3", "4"].includes(e.key)) {
            this.handleQuizAnswer(parseInt(e.key, 10) - 1);
          }
          return;
        }
        if (this.screen === "BATTLE") {
          if (["1", "2", "3", "4"].includes(e.key)) {
            this.triggerBattleSkill(parseInt(e.key, 10) - 1);
          } else if (e.key.toLowerCase() === "q") {
            this.triggerMovementMission(0);
          } else if (e.key.toLowerCase() === "e") {
            this.triggerMovementMission(1);
          } else if (e.key.toLowerCase() === "r") {
            this.triggerMovementMission(2);
          } else if (e.key.toLowerCase() === "d") {
            this.triggerMechaParry();
          } else if (e.key.toLowerCase() === "p") {
            this.triggerMechaEmote();
          } else if (e.key === "Escape") {
            this.switchScreen("TITLE");
          }
          return;
        }
        if (this.screen === "CHARACTER_SELECT") {
          if (e.key === "ArrowRight") this.selectGridIndex((this.selectedP1Index + 1) % this.data.characters.length);
          else if (e.key === "ArrowLeft") this.selectGridIndex((this.selectedP1Index - 1 + this.data.characters.length) % this.data.characters.length);
          else if (e.key === "ArrowDown") this.selectGridIndex((this.selectedP1Index + 8) % this.data.characters.length);
          else if (e.key === "ArrowUp") this.selectGridIndex((this.selectedP1Index - 8 + this.data.characters.length) % this.data.characters.length);
          else if (e.key === "Enter") this.startBattle();
          else if (e.key === "Escape") this.switchScreen("TITLE");
        } else if (this.screen !== "GATE" && this.screen !== "TITLE" && e.key === "Escape") {
          this.switchScreen("TITLE");
        }
      });
    }
    // ---------------------------------------------------------------------------
    // Character Select (Naruto Storm Style 8x5 Grid)
    // ---------------------------------------------------------------------------
    renderCharSelect() {
      const filtersEl = $("charselect-filters");
      if (filtersEl) {
        const elements = [
          { id: "all", label: this.tr("cs.allUnits", { n: this.data.characters.length }) },
          { id: "light", label: "\u2728 Light" },
          { id: "fire", label: "\u{1F525} Fire" },
          { id: "water", label: "\u{1F4A7} Water" },
          { id: "wind", label: "\u{1F32A}\uFE0F Wind" },
          { id: "lightning", label: "\u26A1 Lightning" },
          { id: "ice", label: "\u2744\uFE0F Ice" },
          { id: "earth", label: "\u{1F33F} Earth" },
          { id: "dark", label: "\u{1F311} Dark" }
        ];
        filtersEl.innerHTML = "";
        elements.forEach((el) => {
          const pill = document.createElement("button");
          pill.className = "char-filter-pill" + (this.charFilterElement === el.id ? " active" : "");
          pill.textContent = el.label;
          pill.addEventListener("click", () => {
            this.audio.playSFX("select");
            this.charFilterElement = el.id;
            this.renderCharSelect();
          });
          filtersEl.appendChild(pill);
        });
      }
      const grid = $("charselect-grid");
      if (!grid) return;
      grid.innerHTML = "";
      this.data.characters.forEach((ch, idx) => {
        if (this.charFilterElement !== "all" && ch.element !== this.charFilterElement) return;
        const cell = document.createElement("div");
        cell.className = "char-cell" + (idx === this.selectedP1Index ? " selected" : "");
        cell.dataset.element = ch.element;
        const col = ELEMENT_COLORS[ch.element];
        const portraitUrl = getCharacterPortraitUrl(ch);
        cell.innerHTML = `
        <div class="char-cell__portrait" style="background: radial-gradient(circle, ${col}55, ${ch.appearance.outfit}cc);">
          <img src="${portraitUrl}" alt="${ch.name}" loading="lazy">
        </div>
        <div class="char-cell__name">${ch.name}</div>
      `;
        cell.addEventListener("click", () => this.selectGridIndex(idx));
        grid.appendChild(cell);
      });
      this.updateStageLabel();
      this.renderPartnerSelector();
      this.renderCharPreview("p1", this.data.characters[this.selectedP1Index]);
      this.renderCharPreview("cpu", this.data.characters[this.selectedCpuIndex]);
    }
    renderPartnerSelector() {
      const el = $("charselect-partners");
      if (!el) return;
      const partners = [
        { id: "shiba", label: "\u{1F415} Shiba-Bot", tip: "Pasif: Tahan 1 salah pertama" },
        { id: "tanuki", label: "\u{1F99D} Tanuki-Mech", tip: "Pasif: +2 detik per soal" },
        { id: "maneki", label: "\u{1F431} Maneki-Drone", tip: "Pasif: +15 KI awal & +25% XP" },
        { id: "kitsune", label: "\u{1F98A} Kitsune-Bit", tip: "Pasif: +15% DMG saat kombo" }
      ];
      const current = this.progress.partnerId || "shiba";
      el.innerHTML = "";
      partners.forEach((p) => {
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "partner-pill" + (p.id === current ? " active" : "");
        btn.title = p.tip;
        btn.textContent = p.label;
        btn.addEventListener("click", () => {
          this.audio.playSFX("select");
          this.progress.partnerId = p.id;
          this.saveProgress();
          this.renderPartnerSelector();
          this.showToast(`${p.label} dipilih (${p.tip})`, "\u{1F91D}");
        });
        el.appendChild(btn);
      });
    }
    selectGridIndex(idx) {
      this.audio.playSFX("select");
      this.selectedP1Index = idx;
      let cpu = (idx + 7) % this.data.characters.length;
      if (cpu === idx) cpu = (idx + 1) % this.data.characters.length;
      this.selectedCpuIndex = cpu;
      this.renderCharSelect();
    }
    renderCharPreview(side, ch) {
      const col = ELEMENT_COLORS[ch.element];
      const portrait = $(`${side}-preview-portrait`);
      const initials = $(`${side}-preview-initials`);
      const badge = $(`${side}-preview-element`);
      const name = $(`${side}-preview-name`);
      const nameEn = $(`${side}-preview-name-en`);
      const spec = $(`${side}-preview-specialty`);
      const stats = $(`${side}-preview-stats`);
      if (portrait) portrait.style.borderColor = col;
      if (initials) {
        initials.style.background = `linear-gradient(135deg, ${col}, ${ch.appearance.accent})`;
        initials.innerHTML = `<img src="${getCharacterPortraitUrl(ch)}" alt="${ch.name}">`;
      }
      if (badge) {
        badge.textContent = `${ELEMENT_EMOJI[ch.element] || ""} ${ch.element}`;
        badge.className = `char-preview__element-badge element-bg-${ch.element}`;
      }
      if (name) name.textContent = `${ch.name_jp} (${ch.name})`;
      if (nameEn) nameEn.textContent = `${ch.title} \u2014 ${ch.description_id}`;
      if (spec) spec.textContent = `SPECIALTY: ${ch.specialty.toUpperCase()} (${ch.difficulty.toUpperCase()})`;
      const zukanEl = $(`${side}-preview-zukan`);
      if (zukanEl) {
        const vocabPool = this.data.vocabulary || [];
        const sigWord = vocabPool.length > 0 ? vocabPool[ch.id * 7 % vocabPool.length] : null;
        const serial = `MS-${String(ch.id).padStart(3, "0")}`;
        zukanEl.textContent = sigWord ? `${serial} \u2022 \u5FC5\u6BBA: ${sigWord.word} (${sigWord.meaning_id})` : `${serial} \u2022 Plamo Edition`;
      }
      if (stats) {
        stats.innerHTML = [
          { k: "hp", label: "HP", val: ch.hp, max: 1200 },
          { k: "atk", label: "ATK", val: ch.atk, max: 100 },
          { k: "def", label: "DEF", val: ch.def, max: 100 },
          { k: "spd", label: "SPD", val: ch.spd, max: 100 }
        ].map(
          (s) => `
          <div class="stat-row stat-row--${s.k}">
            <span class="stat-row__label">${s.label}</span>
            <div class="stat-row__bar"><div class="stat-row__fill" style="width:${Math.min(100, s.val / s.max * 100)}%"></div></div>
            <span class="stat-row__value">${s.val}</span>
          </div>`
        ).join("");
      }
    }
    updateStageLabel() {
      const st = STAGES[this.selectedStageIndex];
      const el = $("charselect-stage-name");
      if (el) el.textContent = `${st.nameJp} \u2014 ${st.name}`;
    }
    // ---------------------------------------------------------------------------
    // Battle Setup & Turn-Based Quiz Combat + Tactical Movements
    // ---------------------------------------------------------------------------
    startBattle() {
      this.physicsSim.reset();
      const p1Char = this.data.characters[this.selectedP1Index] ?? this.data.characters[0];
      const cpuChar = this.data.characters[this.selectedCpuIndex] ?? this.data.characters[1];
      const p1Hp = p1Char.hp;
      const p1KiInit = this.progress.partnerId === "maneki" ? 40 : 25;
      const player = {
        character: p1Char,
        currentHp: p1Hp,
        maxHp: p1Hp,
        displayHp: p1Hp,
        ki: p1KiInit,
        maxKi: 100,
        skillCooldowns: [0, 0, 0, 0],
        x: 260,
        y: 0,
        facing: "right",
        animState: "idle",
        animFrame: 0,
        animTimer: 0,
        auraIntensity: 0.7,
        comboCount: 0,
        isBlocking: false,
        statusEffects: []
      };
      const rawBossHp = this.activeJlptTier ? this.data.jlptLevels.find((l) => l.tier === this.activeJlptTier)?.boss_hp ?? cpuChar.hp : this.activeCampaignLevel ? this.activeCampaignLevel.boss_hp : cpuChar.hp;
      const tierMeta = COURSE_LEVEL_META[this.selectedCourseLevel];
      const bossHpOverride = Math.max(720, Math.round(rawBossHp * tierMeta.bossHpMult));
      const cpuStartKi = this.selectedCourseLevel >= 4 ? 50 : this.selectedCourseLevel === 3 ? 35 : 25;
      const cpu = {
        character: cpuChar,
        currentHp: bossHpOverride,
        maxHp: bossHpOverride,
        displayHp: bossHpOverride,
        ki: cpuStartKi,
        maxKi: 100,
        skillCooldowns: [0, 0, 0, 0],
        x: 840,
        y: 0,
        facing: "left",
        animState: "idle",
        animFrame: 0,
        animTimer: 0,
        auraIntensity: 0.7,
        comboCount: 0,
        isBlocking: false,
        statusEffects: []
      };
      this.battle = {
        phase: "PLAYER_TURN",
        turnNumber: 1,
        player,
        cpu,
        timer: this.activeJlptTier && this.activeJlptMode === "blitz" ? 60 : 99,
        maxTime: this.activeJlptTier && this.activeJlptMode === "blitz" ? 60 : 99,
        selectedSkill: null,
        quizResult: null,
        battleLog: [],
        comboCounter: 0,
        roundNumber: this.isStoryMode ? this.storyStage + 1 : 1,
        maxRounds: this.isStoryMode ? this.storyBossIds.length : 1
      };
      this.clearBattleTimers();
      this.matchEnded = false;
      this.playerPosBuffAtk = 1;
      this.cpuPosBuffAtk = 1;
      this.partnerShieldUsed = false;
      this.finisherTriggered = false;
      this.cpuEnraged = false;
      this.playerFever = 0;
      this.overdriveTurns = 0;
      this.partnerAssistCd = 0;
      this.activeBattleEvent = null;
      this.pendingQuizAction = null;
      this.learnedWordsInBattle = [];
      this.effects.clearAll();
      this.renderer.resetArena();
      this.effects.initHpBar("p1", player.maxHp);
      this.effects.initHpBar("cpu", cpu.maxHp);
      this.effects.setAura("p1", p1Char.element, 0.75);
      this.effects.setAura("cpu", cpuChar.element, 0.75);
      this.switchScreen("BATTLE");
      this.updateLevelPillsUI();
      this.resizeBattleCanvas(true);
      requestAnimationFrame(() => {
        if (this.battle && this.battle.turnNumber === 1) this.resizeBattleCanvas(true);
      });
      this.renderBattleHUD();
      this.renderSkillAndMoveButtons();
      this.showVsSplash(p1Char, cpuChar);
      if (this.activeJlptTier && (this.activeJlptMode === "blitz" || this.activeJlptMode === "survival")) {
        this.addBattleTimer(() => {
          if (this.battle && !this.matchEnded && this.screen === "BATTLE" && this.battle.phase === "PLAYER_TURN") {
            this.triggerBattleSkill(2);
          }
        }, 3600);
      }
    }
    showVsSplash(p1, cpu) {
      const splash = $("vs-splash");
      const sp1 = $("vs-splash-p1");
      const scpu = $("vs-splash-cpu");
      const sp1Img = $("vs-splash-p1-img");
      const scpuImg = $("vs-splash-cpu-img");
      if (sp1) sp1.textContent = `${p1.name_jp} ${p1.name}`;
      if (scpu) scpu.textContent = `${cpu.name_jp} ${cpu.name}`;
      if (sp1Img) sp1Img.src = getCharacterPortraitUrl(p1);
      if (scpuImg) scpuImg.src = getCharacterPortraitUrl(cpu);
      splash?.classList.add("active");
      this.addBattleTimer(() => {
        splash?.classList.remove("active");
        if (!this.battle || this.matchEnded || this.screen !== "BATTLE") return;
        const ra = $("round-announce");
        const rt = $("round-announce-text");
        const steps = [
          { delay: 0, text: "3" },
          { delay: 550, text: "2" },
          { delay: 1100, text: "1" },
          { delay: 1650, text: "LET THE FIGHT BEGIN!" }
        ];
        ra?.classList.add("active");
        this.audio.playMatchStartAnnouncer();
        steps.forEach((st) => {
          this.addBattleTimer(() => {
            if (rt && (this.screen === "BATTLE" || this.screen === "QUIZ")) rt.textContent = st.text;
          }, st.delay);
        });
        this.addBattleTimer(() => ra?.classList.remove("active"), 2700);
      }, 1150);
    }
    resizeBattleCanvas(resetPositions = false) {
      const canvas = $("battle-canvas");
      const fxCanvas = $("battle-fx-canvas");
      if (!canvas || !canvas.parentElement) return;
      const prevW = canvas.width || 960;
      const cw = canvas.parentElement.clientWidth;
      const ch = canvas.parentElement.clientHeight;
      if (cw <= 0 || ch <= 0) return;
      const w = Math.max(360, Math.round(cw));
      const h = Math.max(260, Math.round(ch));
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
      }
      if (fxCanvas && (fxCanvas.width !== w || fxCanvas.height !== h)) {
        fxCanvas.width = w;
        fxCanvas.height = h;
      }
      if (this.battle) {
        if (resetPositions || this.battle.player.x <= 0 || prevW <= 0) {
          this.battle.player.x = w * 0.27;
          this.battle.cpu.x = w * 0.73;
        } else if (prevW !== w) {
          const pRatio = Math.max(0.12, Math.min(0.65, this.battle.player.x / prevW));
          const cRatio = Math.max(pRatio + 0.14, Math.min(0.88, this.battle.cpu.x / prevW));
          this.battle.player.x = w * pRatio;
          this.battle.cpu.x = w * cRatio;
        }
      }
    }
    renderBattleHUD() {
      if (!this.battle) return;
      const { player, cpu } = this.battle;
      const p1Name = $("battle-p1-name");
      const cpuName = $("battle-cpu-name");
      const p1Avatar = $("battle-p1-avatar");
      const cpuAvatar = $("battle-cpu-avatar");
      const p1Elem = $("battle-p1-elem");
      const cpuElem = $("battle-cpu-elem");
      if (p1Name) p1Name.textContent = `${player.character.name_jp} ${player.character.name}`;
      if (cpuName) cpuName.textContent = `${cpu.character.name_jp} ${cpu.character.name}`;
      if (p1Avatar) {
        p1Avatar.innerHTML = `<img src="${getCharacterPortraitUrl(player.character)}" alt="${player.character.name}">`;
        p1Avatar.style.borderColor = ELEMENT_COLORS[player.character.element];
        p1Avatar.style.background = `${ELEMENT_COLORS[player.character.element]}44`;
      }
      if (cpuAvatar) {
        cpuAvatar.innerHTML = `<img src="${getCharacterPortraitUrl(cpu.character)}" alt="${cpu.character.name}">`;
        cpuAvatar.style.borderColor = ELEMENT_COLORS[cpu.character.element];
        cpuAvatar.style.background = `${ELEMENT_COLORS[cpu.character.element]}44`;
      }
      if (p1Elem) p1Elem.textContent = ELEMENT_EMOJI[player.character.element] || "";
      if (cpuElem) cpuElem.textContent = ELEMENT_EMOJI[cpu.character.element] || "";
      this.updateHpDom("p1", player.currentHp, player.maxHp);
      this.updateHpDom("cpu", cpu.currentHp, cpu.maxHp);
      this.updateKiDom("p1", player.ki, player.maxKi);
      this.updateKiDom("cpu", cpu.ki, cpu.maxKi);
      const timerEl = $("battle-timer");
      if (timerEl) {
        timerEl.textContent = `${Math.max(0, Math.ceil(this.battle.timer))}`;
        timerEl.classList.toggle("battle__timer--warning", this.battle.timer <= 15);
      }
      const roundEl = $("battle-round");
      if (roundEl) {
        roundEl.textContent = `TURN ${this.battle.turnNumber} \u2022 ROUND ${this.battle.roundNumber}`;
      }
      const comboFill = $("combo-meter-fill");
      const comboStreak = $("combo-meter-streak");
      const comboBonusPct = Math.min(24, this.battle.comboCounter * 4);
      if (comboFill) {
        comboFill.style.width = `${Math.min(100, comboBonusPct / 24 * 100)}%`;
        comboFill.classList.toggle("is-hot", this.battle.comboCounter >= 3);
      }
      if (comboStreak) {
        comboStreak.textContent = this.battle.comboCounter > 0 ? `x${this.battle.comboCounter} (+${comboBonusPct}% DMG)` : "x0";
        comboStreak.classList.toggle("active", this.battle.comboCounter > 0);
      }
      const logEl = $("damage-log");
      if (logEl) {
        logEl.innerHTML = this.battle.battleLog.slice(-6).reverse().map((entry) => {
          const derivedTag = entry.tag ?? (entry.quizCorrect === false ? "MISS" : entry.isCrit || entry.damage >= 240 ? "CRIT" : entry.damage < 0 ? "HEAL" : entry.damage > 0 ? "HIT" : "MOVE");
          const cls = derivedTag === "MISS" ? "damage-log__entry--miss" : derivedTag === "ULT" ? "damage-log__entry--ult" : derivedTag === "CRIT" ? "damage-log__entry--critical" : derivedTag === "HEAL" || derivedTag === "GUARD" ? "damage-log__entry--heal" : derivedTag === "BUFF" || derivedTag === "MOVE" ? "damage-log__entry--tactic" : "damage-log__entry--damage";
          const dmgStr = entry.damage > 0 ? `-${entry.damage} HP` : entry.damage < 0 ? `+${-entry.damage} HP` : derivedTag === "MISS" ? "0 HP" : derivedTag === "BUFF" ? "+ATK" : "POS";
          const impactPct = entry.damage > 0 ? Math.min(100, Math.max(14, Math.round(entry.damage / 340 * 100))) : entry.damage < 0 ? Math.min(100, Math.max(20, Math.round(-entry.damage / 150 * 100))) : derivedTag === "BUFF" || derivedTag === "MOVE" ? 48 : 0;
          const cleanAction = entry.action.replace(/\s*\(MISS!\)$/, "");
          return `<div class="damage-log__entry ${cls}">
            <div class="damage-log__top">
              <span class="damage-log__actor ${entry.actor === "player" ? "is-p1" : "is-cpu"}">${entry.actor === "player" ? "P1" : "CPU"}</span>
              <span class="damage-log__turn">T${entry.turn}</span>
              <span class="damage-log__tag tag--${derivedTag.toLowerCase()}">${derivedTag}</span>
              <span class="damage-log__delta">${dmgStr}</span>
            </div>
            <div class="damage-log__action" title="${escapeHtml(cleanAction)}">${escapeHtml(cleanAction)}</div>
            <div class="damage-log__bar"><span style="width:${impactPct}%"></span></div>
          </div>`;
        }).join("");
      }
      this.renderTacticalCombatHUD();
    }
    getElementMultiplier(atk, def) {
      const strong = {
        fire: ["wind", "ice"],
        water: ["fire"],
        earth: ["lightning", "fire"],
        wind: ["earth", "lightning"],
        lightning: ["water", "ice"],
        ice: ["wind", "earth"],
        light: ["dark"],
        dark: ["light"]
      };
      if (strong[atk]?.includes(def)) return 1.25;
      if (strong[def]?.includes(atk)) return 0.85;
      return 1;
    }
    gainFever(amount) {
      if (!this.battle || amount <= 0) return;
      if (this.overdriveTurns > 0) return;
      this.playerFever = Math.min(100, this.playerFever + amount);
      if (this.playerFever >= 100) {
        this.playerFever = 0;
        this.overdriveTurns = 2;
        this.audio.playSFX("charge");
        this.effects.flashElement(this.battle.player.character.element, 0.25);
        this.renderer.triggerHealOrBuff("p1", "\u26A1 OVERDRIVE SURGE!", "#fbbf24");
        this.logBattle("player", "OVERDRIVE SURGE (+35% DMG, 50% KI)", 0, null, "BUFF", true);
      }
    }
    applyStatusEffect(fighter, type, turnsLeft, value) {
      const existing = fighter.statusEffects.find((s) => s.type === type);
      if (existing) {
        existing.turnsLeft = Math.max(existing.turnsLeft, turnsLeft);
        existing.value = Math.max(existing.value, value);
      } else {
        fighter.statusEffects.push({ type, turnsLeft, value });
      }
    }
    tickFighterStatuses() {
      if (!this.battle) return;
      const { player, cpu } = this.battle;
      const process = (f, side) => {
        const next = [];
        for (const st of f.statusEffects) {
          if (st.type === "burn" || st.type === "poison") {
            const dmg = Math.max(12, Math.round(st.value));
            f.currentHp = Math.max(1, f.currentHp - dmg);
            this.effects.setHpBarTarget(side, f.currentHp);
            this.renderer.triggerHealOrBuff(side, `\u{1F525} -${dmg}`, "#fb7185");
          } else if (st.type === "shock") {
            const dmg = Math.max(10, Math.round(st.value));
            f.currentHp = Math.max(1, f.currentHp - dmg);
            f.ki = Math.max(0, f.ki - 8);
            this.effects.setHpBarTarget(side, f.currentHp);
            this.renderer.triggerHealOrBuff(side, `\u26A1 -${dmg} / -8 KI`, "#facc15");
          } else if (st.type === "regen") {
            const heal = Math.max(20, Math.round(st.value));
            f.currentHp = Math.min(f.maxHp, f.currentHp + heal);
            this.effects.setHpBarTarget(side, f.currentHp);
            this.renderer.triggerHealOrBuff(side, `\u{1F33F} +${heal}`, "#34d399");
          }
          const rem = st.turnsLeft - 1;
          if (rem > 0) next.push({ ...st, turnsLeft: rem });
        }
        f.statusEffects = next;
      };
      process(player, "p1");
      process(cpu, "cpu");
      if (this.partnerAssistCd > 0) this.partnerAssistCd -= 1;
      if (this.overdriveTurns > 0) this.overdriveTurns -= 1;
      if (this.activeBattleEvent) {
        if (this.activeBattleEvent.id === "surge") {
          player.ki = Math.min(player.maxKi, player.ki + 15);
        } else if (this.activeBattleEvent.id === "shield") {
          player.currentHp = Math.min(player.maxHp, player.currentHp + 35);
          this.effects.setHpBarTarget("p1", player.currentHp);
        }
        this.activeBattleEvent.turnsLeft -= 1;
        if (this.activeBattleEvent.turnsLeft <= 0) this.activeBattleEvent = null;
      }
    }
    rollBattleEvent() {
      if (!this.battle || this.activeBattleEvent) return;
      if (this.battle.turnNumber <= 1 || this.battle.turnNumber % 3 !== 0) return;
      const pool = [
        { id: "surge", label: "\u26A1 KI SURGE (+15 KI/T)", turnsLeft: 2 },
        { id: "wind", label: "\u{1F32A}\uFE0F WIND CRIT (+20% DMG)", turnsLeft: 2 },
        { id: "shield", label: "\u{1F6E1}\uFE0F AEGIS (+35 HP/T)", turnsLeft: 2 }
      ];
      this.activeBattleEvent = pool[Math.floor(Math.random() * pool.length)];
      this.showToast(`Event Arena: ${this.activeBattleEvent.label}`, "\u2694\uFE0F");
    }
    renderTacticalCombatHUD() {
      if (!this.battle) return;
      const statusIcons = {
        burn: "\u{1F525}",
        freeze: "\u2744\uFE0F",
        shock: "\u26A1",
        poison: "\u2620\uFE0F",
        regen: "\u{1F33F}",
        atk_up: "\u2B06\uFE0F",
        def_up: "\u{1F6E1}\uFE0F"
      };
      const renderStrip = (id, list) => {
        const el = $(id);
        if (!el) return;
        el.innerHTML = list.map(
          (st) => `<span class="status-badge status-badge--${st.type}">${statusIcons[st.type] || "\u2728"} ${st.type.toUpperCase()} ${st.turnsLeft}T</span>`
        ).join("");
      };
      renderStrip("battle-p1-statuses", this.battle.player.statusEffects);
      renderStrip("battle-cpu-statuses", this.battle.cpu.statusEffects);
      const feverPill = $("fever-meter-pill");
      if (feverPill) {
        if (this.overdriveTurns > 0) {
          feverPill.textContent = `\u{1F525} OVERDRIVE (${this.overdriveTurns}T)`;
          feverPill.classList.add("is-overdrive");
        } else {
          feverPill.textContent = `\u26A1 FEVER ${Math.round(this.playerFever)}%`;
          feverPill.classList.remove("is-overdrive");
        }
      }
      const evPill = $("battle-event-pill");
      if (evPill) {
        if (this.activeBattleEvent) {
          evPill.textContent = `${this.activeBattleEvent.label} (${this.activeBattleEvent.turnsLeft}T)`;
          evPill.classList.remove("is-hidden");
        } else {
          evPill.classList.add("is-hidden");
        }
      }
      const assistBtn = $("btn-mecha-emote");
      if (assistBtn) {
        const span = assistBtn.querySelector("span");
        if (span) {
          span.textContent = this.partnerAssistCd > 0 ? `\u{1F91D} CD ${this.partnerAssistCd}T` : this.tr("battle.emote");
        }
        assistBtn.disabled = this.partnerAssistCd > 0 || this.battle.phase !== "PLAYER_TURN";
      }
    }
    updateHpDom(side, cur, max) {
      const pct = Math.max(0, Math.min(100, cur / max * 100));
      const fill = $(`battle-${side}-hp-fill`);
      const trail = $(`battle-${side}-hp-trail`);
      const text = $(`battle-${side}-hp-text`);
      if (fill) {
        fill.style.width = `${pct}%`;
        fill.classList.toggle("hp-bar__fill--mid", pct <= 60 && pct > 30);
        fill.classList.toggle("hp-bar__fill--low", pct <= 30);
      }
      if (trail) {
        trail.style.width = `${pct}%`;
      }
      if (text) text.textContent = `${Math.max(0, Math.round(cur))} / ${max}`;
    }
    updateKiDom(side, cur, max) {
      const pct = Math.max(0, Math.min(100, cur / max * 100));
      const fill = $(`battle-${side}-ki-fill`);
      const text = $(`battle-${side}-ki-text`);
      if (fill) {
        fill.style.width = `${pct}%`;
        fill.classList.toggle("ki-ready", cur >= 75);
      }
      if (text) text.textContent = `KI ${cur}/${max}`;
    }
    getSkillRule(skill) {
      const od = this.overdriveTurns > 0 ? 0.5 : 1;
      if (skill.type === "ultimate") return { kiCost: Math.round((skill.kiCost ?? 75) * od), kiGain: 0, cooldown: skill.cooldown ?? 3 };
      if (skill.type === "special") return { kiCost: Math.round((skill.kiCost ?? 35) * od), kiGain: 0, cooldown: skill.cooldown ?? 1 };
      if (skill.type === "defense") return { kiCost: 0, kiGain: 20, cooldown: skill.cooldown ?? 2 };
      if (skill.type.startsWith("move_")) return { kiCost: 0, kiGain: 30, cooldown: 0 };
      return { kiCost: 0, kiGain: 25, cooldown: 0 };
    }
    tickCooldowns(fighter) {
      fighter.skillCooldowns = fighter.skillCooldowns.map((cd) => Math.max(0, cd - 1));
    }
    getDisplaySkillName(sk) {
      const labels = getLocalizedSkillCopy(this.studyLang);
      if (sk.type === "physical" || sk.type === "defense" || sk.type === "special" || sk.type === "ultimate") {
        return labels[sk.type];
      }
      return sk.name;
    }
    renderSkillAndMoveButtons() {
      if (!this.battle) return;
      const container = $("skill-buttons");
      if (!container) return;
      container.innerHTML = "";
      const turnLocked = this.battle.phase !== "PLAYER_TURN";
      const { player } = this.battle;
      const moveCopy = getLocalizedSkillCopy(this.studyLang);
      player.character.skills.forEach((sk, i) => {
        const rule = this.getSkillRule(sk);
        const cd = player.skillCooldowns[i] ?? 0;
        const notEnoughKi = player.ki < rule.kiCost;
        const btn = document.createElement("button");
        btn.className = "skill-btn";
        btn.disabled = turnLocked || cd > 0 || notEnoughKi;
        const icon = sk.type === "ultimate" ? "\u{1F4A5}" : sk.type === "special" ? "\u2728" : sk.type === "defense" ? "\u{1F6E1}\uFE0F" : "\u2694\uFE0F";
        const costBadge = cd > 0 ? `<span class="skill-btn__cost is-locked">CD ${cd}T</span>` : rule.kiCost > 0 ? `<span class="skill-btn__cost ${notEnoughKi ? "is-locked" : "is-spend"}">${rule.kiCost} KI</span>` : `<span class="skill-btn__cost is-gain">+${rule.kiGain} KI</span>`;
        const estDmg = sk.damage > 0 ? `${Math.round(sk.damage * 0.85)} DMG` : "GUARD+HEAL";
        const displayName = this.getDisplaySkillName(sk);
        btn.innerHTML = `
        <span class="skill-btn__key">${i + 1}</span>
        <span class="skill-btn__name" title="${displayName}">${icon} ${displayName}</span>
        <div class="skill-btn__meta">
          <span class="skill-btn__damage">${estDmg}</span>
          ${costBadge}
        </div>
      `;
        btn.addEventListener("click", () => this.triggerBattleSkill(i));
        container.appendChild(btn);
      });
      MOVEMENT_MISSIONS.forEach((mv, idx) => {
        const mInfo = moveCopy[mv.id];
        const btn = document.createElement("button");
        btn.className = "skill-btn skill-btn--move";
        btn.disabled = turnLocked;
        btn.innerHTML = `
        <span class="skill-btn__key">${mv.key}</span>
        <span class="skill-btn__name" title="${mInfo.label}">\u{1F3C3} ${mInfo.label}</span>
        <div class="skill-btn__meta">
          <span class="skill-btn__move-desc">${mInfo.desc}</span>
          <span class="skill-btn__cost is-gain">+30 KI</span>
        </div>
      `;
        btn.addEventListener("click", () => this.triggerMovementMission(idx));
        container.appendChild(btn);
      });
    }
    triggerBattleSkill(skillIdx) {
      if (!this.battle || this.battle.phase !== "PLAYER_TURN") return;
      const rawSkill = this.battle.player.character.skills[skillIdx];
      if (!rawSkill) return;
      const skill = { ...rawSkill, name: this.getDisplaySkillName(rawSkill) };
      const rule = this.getSkillRule(skill);
      const cd = this.battle.player.skillCooldowns[skillIdx] ?? 0;
      if (cd > 0 || this.battle.player.ki < rule.kiCost) {
        this.audio.playSFX("miss");
        return;
      }
      this.audio.playSFX("select");
      this.battle.phase = "QUIZ_ACTIVE";
      this.battle.selectedSkill = skill;
      this.renderSkillAndMoveButtons();
      this.openQuiz(skill);
    }
    triggerMovementMission(moveIdx) {
      if (!this.battle || this.battle.phase !== "PLAYER_TURN") return;
      const mv = MOVEMENT_MISSIONS[moveIdx];
      if (!mv) return;
      const mInfo = getLocalizedSkillCopy(this.studyLang)[mv.id];
      this.audio.playSFX("select");
      const moveSkill = {
        name: mInfo.label,
        damage: 0,
        type: mv.id,
        quiz_type: mv.quizType
      };
      this.battle.phase = "QUIZ_ACTIVE";
      this.battle.selectedSkill = moveSkill;
      this.renderSkillAndMoveButtons();
      this.openQuiz(moveSkill);
    }
    // ---------------------------------------------------------------------------
    // 5-Tier Difficulty Course System & Textbook Library
    // ---------------------------------------------------------------------------
    setCourseLevel(level) {
      this.selectedCourseLevel = level;
      const cfg = COURSE_LEVEL_META[level];
      this.progress.settings.difficulty = cfg.diff;
      this.progress.settings.quizTimeLimit = cfg.timer;
      const bookLevel = Math.min(3, level);
      const firstInLevel = this.data.textbooks?.find((b) => b.level === bookLevel);
      if (firstInLevel) this.selectedBookId = firstInLevel.id;
      this.saveProgress();
      this.updateLevelPillsUI();
      if (this.screen === "LIBRARY") this.renderLibrary();
    }
    updateLevelPillsUI() {
      const cfg = COURSE_LEVEL_META[this.selectedCourseLevel];
      document.querySelectorAll("[data-course-level]").forEach((btn) => {
        const active = Number(btn.dataset.courseLevel) === this.selectedCourseLevel;
        btn.classList.toggle("active", active);
        btn.setAttribute("aria-selected", String(active));
      });
      const jlptSync = $("jlpt-sync-badge");
      if (jlptSync) {
        jlptSync.textContent = this.studyLang === "ja" ? this.tr("lobby.jlpt.target", { tier: cfg.tier }) : `${this.getExamShortName()} \u2022 Lv.${this.selectedCourseLevel}`;
      }
      const footerDiff = $("lobby-footer-diff");
      if (footerDiff) {
        const tierTxt = this.studyLang === "ja" ? cfg.tier : `Lv.${this.selectedCourseLevel} (${this.getExamShortName()})`;
        footerDiff.textContent = `${cfg.code} (${tierTxt} \u2022 ${cfg.timer}s)`;
      }
      document.querySelectorAll("[data-jlpt-pip]").forEach((pip) => {
        pip.classList.toggle("is-active", cfg.ranks.includes(pip.dataset.jlptPip || ""));
      });
      const total = this.data?.campaignLevels?.length || 60;
      const cleared = this.campaignCleared.length;
      const toGo = Math.max(0, total - cleared);
      const pct = total > 0 ? Math.round(cleared / total * 1e3) / 10 : 0;
      const hudClear = $("hud-clear-count");
      if (hudClear) hudClear.textContent = `${cleared}/${total}`;
      const titleBadge = $("title-campaign-count");
      if (titleBadge) titleBadge.textContent = this.tr("lobby.camp.pill", { clr: cleared, tot: total, rem: toGo });
      const titlePct = $("title-campaign-pct");
      if (titlePct) titlePct.textContent = `${pct}%`;
      const titleCta = $("title-campaign-cta-text");
      if (titleCta) {
        const nextNum = String(Math.min(total, this.getHighestUnlockedCampaignLevel())).padStart(2, "0");
        titleCta.textContent = toGo === 0 ? this.tr("lobby.camp.ctaReplay") : this.tr(cleared === 0 ? "lobby.camp.ctaStart" : "lobby.camp.ctaCont", { num: nextNum });
      }
      const titleSegs = $("title-campaign-segments");
      if (titleSegs) {
        const filled15 = Math.max(cleared > 0 ? 1 : 0, Math.round(cleared / total * 15));
        titleSegs.innerHTML = Array.from(
          { length: 15 },
          (_, idx) => `<span class="hero-seg ${idx < filled15 ? "is-filled" : ""}"></span>`
        ).join("");
      }
      const badge = $("battle-level-badge");
      if (badge) {
        if (this.activeCampaignLevel) {
          const tierLabel = this.getExamTierLabel(this.activeCampaignLevel.jlpt);
          badge.textContent = `\u{1F5FA}\uFE0F LV.${this.activeCampaignLevel.level}/${total} (${tierLabel})`;
        } else if (this.activeJlptTier) {
          const modeTag = this.activeJlptMode === "blitz" ? `\u26A1 BLITZ ${Math.ceil(this.jlptBlitzTimer)}s \u2022 PTS ${this.jlptScore}` : this.activeJlptMode === "survival" ? `\u{1F480} SURVIVAL ${"\u2764\uFE0F".repeat(Math.max(0, this.jlptSurvivalLives))}` : "\u2694\uFE0F GAUNTLET";
          const arenaPrefix = this.studyLang === "ja" ? `JLPT ${this.activeJlptTier}` : `${this.getExamShortName()} ${this.getExamTierLabel(this.activeJlptTier)}`;
          badge.textContent = `\u{1F3C6} ${arenaPrefix} \u2022 ${modeTag}`;
        } else {
          const book = this.battleBookId ? this.data.textbooks.find((b) => b.id === this.battleBookId) : null;
          const tierTxt = this.studyLang === "ja" ? cfg.tier : `Lv.${this.selectedCourseLevel} \u2022 ${this.getExamShortName()}`;
          badge.textContent = book ? `${tierTxt} \u2022 \u{1F4D6} ${book.title}` : `${cfg.code} (${tierTxt})`;
        }
      }
      this.updateQuestHeaderUI();
    }
    // ---------------------------------------------------------------------------
    // 45-Level Campaign Progression ("45 Levels To Go") — Per-User Isolated
    // ---------------------------------------------------------------------------
    getUserScopeId() {
      return this.authSession?.userId || "unauthenticated";
    }
    getUserStorageKey(base) {
      return `${base}_${this.getUserScopeId()}`;
    }
    isRememberPreferred() {
      try {
        return localStorage.getItem(REMEMBER_PREF_KEY) !== "0";
      } catch {
        return true;
      }
    }
    loadStoredAuthSession() {
      try {
        const raw = localStorage.getItem(AUTH_SESSION_KEY) || sessionStorage.getItem(AUTH_SESSION_KEY);
        if (raw) {
          const parsed = JSON.parse(raw);
          if (parsed && parsed.userId && isValidPlayerName(parsed.username)) {
            return {
              token: parsed.token || "",
              userId: parsed.userId,
              username: parsed.username.trim().replace(/\s+/g, " ")
            };
          }
        }
        localStorage.removeItem(AUTH_SESSION_KEY);
        sessionStorage.removeItem(AUTH_SESSION_KEY);
      } catch {
      }
      return null;
    }
    saveAuthSession(sess, remember) {
      this.authSession = sess;
      const shouldRemember = remember !== void 0 ? remember : this.isRememberPreferred();
      try {
        if (sess) {
          const serialized = JSON.stringify(sess);
          localStorage.setItem(REMEMBER_PREF_KEY, shouldRemember ? "1" : "0");
          if (shouldRemember) {
            localStorage.setItem(AUTH_SESSION_KEY, serialized);
            localStorage.setItem(REMEMBERED_NAME_KEY, sess.username);
            sessionStorage.removeItem(AUTH_SESSION_KEY);
          } else {
            sessionStorage.setItem(AUTH_SESSION_KEY, serialized);
            localStorage.removeItem(AUTH_SESSION_KEY);
            localStorage.removeItem(REMEMBERED_NAME_KEY);
          }
        } else {
          localStorage.removeItem(AUTH_SESSION_KEY);
          sessionStorage.removeItem(AUTH_SESSION_KEY);
        }
      } catch {
      }
      this.updateAuthStatusUI();
    }
    async apiFetch(url, init = {}) {
      const headers = new Headers(init.headers || {});
      if (this.authSession?.token && !this.authSession.token.startsWith("local_")) {
        headers.set("Authorization", `Bearer ${this.authSession.token}`);
      }
      return fetch(url, { ...init, headers, credentials: "include" });
    }
    async ensureAuthSession() {
      if (!this.authSession || !isValidPlayerName(this.authSession.username)) {
        this.saveAuthSession(null);
        return;
      }
      if (this.authSession.token.startsWith("local_")) {
        return;
      }
      try {
        if (this.authSession.token) {
          const me = await this.apiFetch("/api/auth/me");
          if (me.ok) {
            const info = await me.json();
            if (isValidPlayerName(info.username)) {
              this.saveAuthSession({
                token: this.authSession.token,
                userId: info.user_id,
                username: info.username
              });
              return;
            }
          }
        }
        this.saveAuthSession(null);
      } catch {
      }
    }
    updateAuthStatusUI() {
      const hudLbl = $("hud-account-label");
      const badge = $("auth-status-badge");
      const signedBanner = $("gate-signed-banner");
      const signedText = $("gate-signed-text");
      const gateForm = $("gate-auth-form");
      const gateErr = $("gate-auth-error");
      const sess = this.hasValidPlayerSession() ? this.authSession : null;
      if (sess) {
        if (hudLbl) hudLbl.textContent = sess.username;
        if (badge) badge.textContent = `\u{1F512} ${sess.username} (Akun Terverifikasi)`;
        if (signedBanner) signedBanner.style.display = "flex";
        if (signedText) signedText.textContent = this.tr("gate.signedAs", { name: sess.username });
        if (gateForm) gateForm.style.display = "none";
        if (gateErr) gateErr.style.display = "none";
      } else {
        if (hudLbl) hudLbl.textContent = "Wajib Masuk";
        if (badge) badge.textContent = "\u{1F512} Belum Masuk (Nama Wajib Diisi)";
        if (signedBanner) signedBanner.style.display = "none";
        if (gateForm) gateForm.style.display = "flex";
      }
    }
    getUserLangStorageKey(base) {
      return `${base}_${this.studyLang}_${this.getUserScopeId()}`;
    }
    loadCampaignCleared() {
      try {
        const raw = localStorage.getItem(this.getUserLangStorageKey(CAMPAIGN_KEY_BASE));
        if (raw) {
          const arr = JSON.parse(raw);
          if (Array.isArray(arr)) return arr;
        }
      } catch {
      }
      return [];
    }
    saveCampaignCleared() {
      try {
        localStorage.setItem(this.getUserLangStorageKey(CAMPAIGN_KEY_BASE), JSON.stringify(this.campaignCleared));
      } catch {
      }
    }
    getHighestUnlockedCampaignLevel() {
      const maxCleared = this.campaignCleared.length > 0 ? Math.max(...this.campaignCleared) : 0;
      return Math.min(this.data?.campaignLevels?.length || 60, maxCleared + 1);
    }
    renderCampaignMap() {
      const isJa = this.studyLang === "ja";
      const meta = getStudyLanguageMeta(this.studyLang);
      const examShort = this.getExamShortName();
      const allLevels = this.data.campaignLevels || [];
      const total = allLevels.length || 60;
      const campTitle = document.querySelector("#screen-campaign .screen-header__title");
      const campSub = document.querySelector("#screen-campaign .screen-header__subtitle");
      if (campTitle) campTitle.textContent = isJa ? this.tr("camp.title") : `CAMPAIGN ${meta.native.toUpperCase()} ${total}-LEVEL`;
      if (campSub) campSub.textContent = isJa ? this.tr("camp.subtitle") : `${meta.examStandard} \u2014 ${total} Stage (Beginner \u2192 Grandmaster)`;
      const arcNamesNonJa = [
        `SEMUA (${total})`,
        "ARC 1: DASAR (1\u20139)",
        "ARC 2: MENENGAH (10\u201319)",
        "ARC 3: LANJUTAN (20\u201329)",
        "ARC 4: UJIAN RESMI (30\u201338)",
        "ARC 5: NATIVE MASTER (39\u201345)",
        "ARC 6: GRANDMASTER (46\u201360)"
      ];
      document.querySelectorAll("[data-campaign-arc]").forEach((btn) => {
        const idx = Number(btn.dataset.campaignArc) || 0;
        if (isJa) {
          const key = idx === 0 ? "camp.arcAll" : `camp.arc${idx}`;
          btn.textContent = this.tr(key);
        } else {
          btn.textContent = arcNamesNonJa[idx] || btn.textContent;
        }
      });
      const clearedSet = new Set(this.campaignCleared);
      const clearedCount = clearedSet.size;
      const toGo = Math.max(0, total - clearedCount);
      const highestUnlocked = this.getHighestUnlockedCampaignLevel();
      const summaryEl = $("campaign-summary");
      const fillEl = $("campaign-progress-fill");
      const nextBtn = $("btn-campaign-next");
      const gridEl = $("campaign-levels-grid");
      if (summaryEl) {
        summaryEl.textContent = this.tr("camp.summary", { clr: clearedCount, tot: total, rem: toGo });
      }
      if (fillEl) {
        fillEl.style.width = `${Math.round(clearedCount / total * 100)}%`;
      }
      if (nextBtn) {
        nextBtn.textContent = toGo === 0 ? this.tr("camp.allCleared") : this.tr("camp.nextBtn", { next: highestUnlocked, rem: toGo });
      }
      document.querySelectorAll("[data-campaign-arc]").forEach((tab) => {
        tab.classList.toggle("active", Number(tab.dataset.campaignArc) === this.selectedCampaignArc);
      });
      if (!gridEl) return;
      gridEl.innerHTML = "";
      const visible = this.selectedCampaignArc === 0 ? allLevels : allLevels.filter((l) => l.arc === this.selectedCampaignArc);
      const arcStageFocus = ["Script & Dasar", "Kosakata Inti", "Pola Tata Bahasa", "Membaca & Ujian", "Native & Fasih", "Grandmaster Trial"];
      visible.forEach((lv) => {
        const isCleared = clearedSet.has(lv.level);
        const isUnlocked = lv.level <= highestUnlocked || isCleared;
        const elemCol = ELEMENT_COLORS[lv.boss_element] || "#FFD700";
        const elemIcon = ELEMENT_EMOJI[lv.boss_element] || "\u2728";
        const stageBadge = isJa ? lv.jlpt : `${examShort} Lv.${Math.min(5, Math.max(1, lv.arc))}`;
        const stageTitle = isJa ? lv.title.replace(/^Level \d+:\s*/, "") : `${meta.native} \u2022 ${arcStageFocus[Math.max(0, Math.min(5, lv.arc - 1))]}`;
        const card = document.createElement("button");
        card.className = `campaign-card ${isCleared ? "cleared" : isUnlocked ? "unlocked" : "locked"}`;
        card.disabled = !isUnlocked;
        card.style.borderTopColor = isCleared ? "#22c55e" : isUnlocked ? elemCol : "rgba(255,255,255,0.08)";
        card.innerHTML = `
        <div class="campaign-card__head">
          <span class="campaign-card__num">LV.${String(lv.level).padStart(2, "0")}</span>
          <span class="campaign-card__jlpt">${stageBadge}</span>
          <span class="campaign-card__status">${isCleared ? "\u2705" : isUnlocked ? "\u2694\uFE0F" : "\u{1F512}"}</span>
        </div>
        <div class="campaign-card__title">${escapeHtml(stageTitle)}</div>
        <div class="campaign-card__boss">${elemIcon} ${escapeHtml(isJa ? `${lv.boss_name_jp} ${lv.boss_name}` : lv.boss_name)} \u2022 HP ${lv.boss_hp}</div>
        <div class="campaign-card__meta">\u23F1 ${lv.time_limit}s \u2022 +${lv.xp_reward} XP</div>
      `;
        if (isUnlocked) {
          card.addEventListener("click", () => {
            this.audio.playSFX("confirm");
            this.startCampaignLevel(lv);
          });
        }
        gridEl.appendChild(card);
      });
    }
    startCampaignLevel(lv) {
      this.isStoryMode = false;
      this.battleBookId = null;
      this.activeJlptTier = null;
      this.activeCampaignLevel = lv;
      this.selectedStageIndex = lv.stage_idx % STAGES.length;
      const bossIdx = this.data.characters.findIndex((c) => c.id === lv.boss_id);
      this.selectedCpuIndex = bossIdx >= 0 ? bossIdx : (lv.level - 1) % this.data.characters.length;
      this.startBattle();
    }
    // ---------------------------------------------------------------------------
    // JLPT Level Games Arena (N5 -> N4 -> N3 -> N2 -> N1)
    // ---------------------------------------------------------------------------
    loadJlptRecords() {
      const base = {
        N5: { passed: false, bestScore: 0, bestAccuracy: 0, bestStreak: 0 },
        N4: { passed: false, bestScore: 0, bestAccuracy: 0, bestStreak: 0 },
        N3: { passed: false, bestScore: 0, bestAccuracy: 0, bestStreak: 0 },
        N2: { passed: false, bestScore: 0, bestAccuracy: 0, bestStreak: 0 },
        N1: { passed: false, bestScore: 0, bestAccuracy: 0, bestStreak: 0 }
      };
      try {
        const raw = localStorage.getItem(this.getUserLangStorageKey(JLPT_KEY_BASE));
        if (raw) return { ...base, ...JSON.parse(raw) };
      } catch {
      }
      return base;
    }
    saveJlptRecords() {
      try {
        localStorage.setItem(this.getUserLangStorageKey(JLPT_KEY_BASE), JSON.stringify(this.jlptRecords));
      } catch {
      }
    }
    renderJlptArena() {
      const tiersEl = $("jlpt-tiers-grid");
      const detailEl = $("jlpt-tier-detail");
      if (!tiersEl || !detailEl) return;
      const isJa = this.studyLang === "ja";
      const meta = getStudyLanguageMeta(this.studyLang);
      const examShort = this.getExamShortName();
      const jTitle = document.querySelector("#screen-jlpt .screen-header__title");
      const jSub = document.querySelector("#screen-jlpt .screen-header__subtitle");
      const mockLbl = document.querySelector('[data-i18n="jlpt.mockToggle"]');
      const gTitle = document.querySelector('[data-i18n="jlpt.gauntletTitle"]');
      const bTitle = document.querySelector('[data-i18n="jlpt.blitzTitle"]');
      const sTitle = document.querySelector('[data-i18n="jlpt.survivalTitle"]');
      if (jTitle) jTitle.textContent = isJa ? this.tr("jlpt.title") : `ARENA UJIAN ${examShort.toUpperCase()}`;
      if (jSub) jSub.textContent = isJa ? this.tr("jlpt.subtitle") : `${meta.native} (${meta.examStandard}) \u2014 Pilih Level 1 s/d 5 & Mode Game!`;
      if (mockLbl) {
        mockLbl.textContent = isJa ? this.tr("jlpt.mockToggle") : "\u{1F393} Mode Mock Test Resmi (Sembunyikan Terjemahan & Petunjuk \u2022 Skala 0\u2013250, Lulus \u2265 200)";
      }
      if (gTitle) gTitle.textContent = isJa ? this.tr("jlpt.gauntletTitle") : `\u2694\uFE0F ${examShort.toUpperCase()} BOSS GAUNTLET`;
      if (bTitle) bTitle.textContent = isJa ? this.tr("jlpt.blitzTitle") : `\u26A1 ${examShort.toUpperCase()} SPEED BLITZ (60s)`;
      if (sTitle) sTitle.textContent = isJa ? this.tr("jlpt.survivalTitle") : `\u{1F480} ${examShort.toUpperCase()} SURVIVAL (3 NYAWA)`;
      const levels = this.data.jlptLevels || [];
      const multiBank = this.getActiveMultiBank();
      const nonJaNames = ["Beginner", "Intermediate", "Hard", "Ultra", "Native Level"];
      tiersEl.innerHTML = "";
      levels.forEach((lvl, idx) => {
        const rec2 = this.jlptRecords[lvl.tier];
        const tierBadge = isJa ? lvl.tier : `Lv.${idx + 1}`;
        const rankTitle = isJa ? lvl.rank_title : `${examShort} \u2022 ${nonJaNames[idx] || lvl.rank_title}`;
        const itemCount = isJa ? lvl.questions.length : multiBank.filter((x) => x.level <= idx + 1).length;
        const card = document.createElement("button");
        card.className = "jlpt-tier-card" + (lvl.tier === this.selectedJlptTier ? " active" : "");
        card.style.borderTopColor = lvl.color;
        card.innerHTML = `
        <div class="jlpt-tier-card__top">
          <span class="jlpt-tier-badge" style="background:${lvl.color}22;color:${lvl.color};border-color:${lvl.color}">${tierBadge}</span>
          <span class="jlpt-cert-pill ${rec2.passed ? "passed" : ""}">${rec2.passed ? this.tr("jlpt.certified") : this.tr("jlpt.challenge")}</span>
        </div>
        <div class="jlpt-tier-card__rank">${rankTitle}</div>
        <div class="jlpt-tier-card__meta">\u23F1 ${lvl.time_limit}s \u2022 ${itemCount} Items \u2022 Best: ${rec2.bestScore} pts</div>
      `;
        card.addEventListener("click", () => {
          this.audio.playSFX("select");
          this.selectedJlptTier = lvl.tier;
          this.renderJlptArena();
        });
        tiersEl.appendChild(card);
      });
      const activeIdx = Math.max(0, levels.findIndex((l) => l.tier === this.selectedJlptTier));
      const activeLvl = levels[activeIdx] || levels[0];
      if (!activeLvl) return;
      const boss = this.data.characters.find((c) => c.id === activeLvl.boss_id) || this.data.characters[0];
      const rec = this.jlptRecords[activeLvl.tier];
      const displayTier = isJa ? `JLPT ${activeLvl.tier}` : `${examShort} Level ${activeIdx + 1}`;
      const displayTitle = isJa ? `${activeLvl.title} <span style="color:var(--gold);font-family:var(--jp-font);font-size:1.2rem;">(${activeLvl.title_jp})</span>` : `${meta.native} \u2014 ${nonJaNames[activeIdx] || activeLvl.rank_title}`;
      const displayDesc = isJa ? pickMeaning(this.lang, activeLvl.description_id, activeLvl.description || activeLvl.description_id) : `Simulasi ujian ${meta.examStandard} tingkat ${nonJaNames[activeIdx]}: uji kosakata, tata bahasa, bacaan & respons cepat.`;
      detailEl.innerHTML = `
      <div style="border-left:4px solid ${activeLvl.color};padding-left:16px;">
        <div style="font-size:0.78rem;color:${activeLvl.color};font-weight:700;letter-spacing:0.12em;">${displayTier} \u2022 ${meta.native}</div>
        <h2 style="font-size:1.75rem;margin:4px 0;">${displayTitle}</h2>
        <p style="color:var(--text-secondary);font-size:0.9rem;line-height:1.5;">${displayDesc}</p>
      </div>
      <div class="jlpt-boss-preview">
        <div>
          <div style="font-size:0.72rem;color:var(--text-muted);letter-spacing:0.1em;">${this.tr("jlpt.bossTitle")}</div>
          <div style="font-size:1.25rem;font-weight:700;color:var(--gold);">${isJa ? `${boss.name_jp} ${boss.name}` : boss.name} (${boss.title})</div>
          <div style="font-size:0.85rem;color:var(--text-secondary);">HP: ${activeLvl.boss_hp} \u2022 Timer: ${activeLvl.time_limit}s \u2022 ATK: ${activeLvl.cpu_mult}x</div>
        </div>
        <div style="text-align:right;">
          <div style="font-size:0.75rem;color:var(--text-muted);">${this.tr("jlpt.recordTitle", { tier: isJa ? activeLvl.tier : `Lv.${activeIdx + 1}` })}</div>
          <div style="font-size:1.1rem;font-weight:700;color:${rec.passed ? "var(--success)" : "var(--text-primary)"};">${rec.passed ? this.tr("jlpt.passed") : this.tr("jlpt.notPassed")} \u2022 ${rec.bestScore} \u2022 ${rec.bestAccuracy}%</div>
        </div>
      </div>
    `;
    }
    startJlptGame(tier, mode) {
      const lvl = (this.data.jlptLevels || []).find((l) => l.tier === tier);
      if (!lvl) return;
      this.isStoryMode = false;
      this.battleBookId = null;
      this.activeCampaignLevel = null;
      this.activeJlptTier = tier;
      this.activeJlptMode = mode;
      this.jlptSurvivalLives = 3;
      this.jlptScore = 0;
      this.jlptBlitzTimer = 60;
      const bossIdx = this.data.characters.findIndex((c) => c.id === lvl.boss_id);
      this.selectedCpuIndex = bossIdx >= 0 ? bossIdx : 0;
      this.startBattle();
    }
    renderLibrary() {
      this.updateLevelPillsUI();
      const listEl = $("library-books-list");
      const detailEl = $("library-book-detail");
      const fightBtn = $("btn-library-fight");
      if (!listEl || !detailEl) return;
      const isJa = this.studyLang === "ja";
      const meta = getStudyLanguageMeta(this.studyLang);
      const examShort = this.getExamShortName();
      const libTitle = document.querySelector("#screen-library .screen-header__title");
      const libSub = document.querySelector("#screen-library .screen-header__subtitle");
      if (libTitle) libTitle.textContent = isJa ? this.tr("lib.title") : `MODUL BELAJAR ${meta.native.toUpperCase()}`;
      if (libSub) libSub.textContent = isJa ? this.tr("lib.subtitle") : `${meta.examStandard} \u2014 Pilih Modul & Level lalu Lawan Boss!`;
      const levelStrip = document.querySelector(".library__level-strip");
      if (levelStrip) {
        const stripBtns = levelStrip.querySelectorAll("[data-course-level]");
        const nonJaLvTitles = ["LEVEL 1: BEGINNER (Lv.1\u20132)", "LEVEL 2: INTERMEDIATE / HARD (Lv.3)", "LEVEL 3: ULTRA / NATIVE (Lv.4\u20135)"];
        stripBtns.forEach((b, idx) => {
          if (!isJa) {
            b.textContent = nonJaLvTitles[idx] || `LEVEL ${idx + 1}`;
          }
        });
      }
      if (!isJa) {
        const bank = this.getActiveMultiBank();
        const maxLv = this.selectedCourseLevel >= 4 ? 5 : this.selectedCourseLevel >= 2 ? 3 : 2;
        const minLv = this.selectedCourseLevel >= 4 ? 3 : this.selectedCourseLevel === 3 ? 2 : 1;
        const mods = [
          { id: "mod_script", sec: "script", title: `1. Aksara & Dasar ${meta.native}`, color: "#FF5C77", desc: `Pengenalan bunyi, aksara & ungkapan inti ${meta.native}.` },
          { id: "mod_vocab", sec: "vocab", title: `2. Kosakata ${examShort}`, color: "#38D9A9", desc: `Kosakata resmi standar ${meta.examStandard}.` },
          { id: "mod_grammar", sec: "grammar", title: `3. Tata Bahasa & Struktur`, color: "#5CA4FF", desc: `Pola kalimat aktif & struktur ujian ${meta.native}.` },
          { id: "mod_reading", sec: "reading", title: `4. Pemahaman & Konteks`, color: "#8E6CEF", desc: `Latihan membaca, konteks situasi & ujian tingkat lanjut.` }
        ];
        if (!mods.some((m) => m.id === this.selectedBookId)) {
          this.selectedBookId = mods[0].id;
        }
        listEl.innerHTML = "";
        mods.forEach((mod) => {
          const items = bank.filter((x) => x.section === mod.sec && x.level >= minLv && x.level <= maxLv);
          const fallback = items.length > 0 ? items : bank.filter((x) => x.section === mod.sec);
          const card = document.createElement("button");
          card.className = "library-book-card" + (mod.id === this.selectedBookId ? " active" : "");
          card.style.borderLeftColor = mod.color;
          card.innerHTML = `
          <div class="library-book-card__title">${mod.title}</div>
          <div class="library-book-card__jp">${meta.native} \u2022 ${examShort}</div>
          <div class="library-book-card__meta">Lv.${minLv}\u2013${maxLv} \u2022 ${fallback.length} ${this.tr("lib.missions")}</div>
        `;
          card.addEventListener("click", () => {
            this.audio.playSFX("select");
            this.selectedBookId = mod.id;
            this.renderLibrary();
          });
          listEl.appendChild(card);
        });
        const activeMod = mods.find((m) => m.id === this.selectedBookId) || mods[0];
        const modItems = bank.filter((x) => x.section === activeMod.sec && x.level >= minLv && x.level <= maxLv);
        const showItems = modItems.length > 0 ? modItems : bank.filter((x) => x.section === activeMod.sec);
        if (fightBtn) {
          fightBtn.textContent = `${this.tr("lib.fightBoss")} (${meta.native} \u2022 Lv.${this.selectedCourseLevel})`;
        }
        detailEl.innerHTML = `
        <div class="library-detail__header" style="border-left:4px solid ${activeMod.color};padding-left:14px;">
          <div class="library-detail__badge">${examShort} \u2022 Lv.${minLv}\u2013${maxLv}</div>
          <h2 class="library-detail__title">${activeMod.title}</h2>
          <p class="library-detail__desc">${activeMod.desc}</p>
        </div>
        <div class="library-chapters">
          <div class="library-chapter">
            <div class="library-chapter__head">
              <div><strong>${meta.native} \u2014 ${activeMod.title}</strong></div>
              <div style="font-size:0.8rem;color:var(--text-secondary);margin-top:4px;">${showItems.length} item latihan standar ${meta.examStandard}</div>
            </div>
            <div class="library-items">
              ${showItems.map(
          (it, idx) => `
                <div class="library-item">
                  <div class="library-item__top">
                    <span class="library-item__prompt">${it.prompt}</span>
                    <button class="btn-generic library-speak-btn" data-speak="${encodeURIComponent(it.speakText)}" style="padding:2px 8px;font-size:0.75rem;">\u{1F50A}</button>
                  </div>
                  <div class="library-item__reading">${it.reading} \u2022 ${it.examTag}</div>
                  <div class="library-item__qa"><strong>Q${idx + 1}:</strong> ${it.question} \u2192 <span style="color:var(--success);font-weight:700;">${it.answer}</span></div>
                  <div class="library-item__note">\u{1F4A1} ${pickMeaning(this.lang, it.meaning_id, it.meaning_en)} \u2014 ${it.explanation}</div>
                </div>`
        ).join("")}
            </div>
          </div>
        </div>
      `;
        detailEl.querySelectorAll(".library-speak-btn").forEach((btn) => {
          btn.addEventListener("click", () => {
            const text = decodeURIComponent(btn.dataset.speak || "");
            if (text) this.pronunciation.speak(text, meta.speechLang, 0.95);
          });
        });
        return;
      }
      const bookLevel = Math.min(3, this.selectedCourseLevel);
      const books = (this.data.textbooks || []).filter((b) => b.level === bookLevel);
      if (!books.some((b) => b.id === this.selectedBookId) && books.length > 0) {
        this.selectedBookId = books[0].id;
      }
      listEl.innerHTML = "";
      books.forEach((book) => {
        const totalItems = book.chapters.reduce((acc, c) => acc + c.items.length, 0);
        const card = document.createElement("button");
        card.className = "library-book-card" + (book.id === this.selectedBookId ? " active" : "");
        card.style.borderLeftColor = book.color;
        card.innerHTML = `
        <div class="library-book-card__title">${book.title}</div>
        <div class="library-book-card__jp">${book.title_jp}</div>
        <div class="library-book-card__meta">${book.jlpt} \u2022 ${book.chapters.length} ${this.tr("lib.chapters")} \u2022 ${totalItems} ${this.tr("lib.missions")}</div>
      `;
        card.addEventListener("click", () => {
          this.audio.playSFX("select");
          this.selectedBookId = book.id;
          this.renderLibrary();
        });
        listEl.appendChild(card);
      });
      const activeBook = books.find((b) => b.id === this.selectedBookId) || books[0];
      if (!activeBook) {
        detailEl.innerHTML = `<div style="color:var(--text-muted)">${this.tr("lib.empty")}</div>`;
        return;
      }
      if (fightBtn) {
        fightBtn.textContent = `${this.tr("lib.fightBoss")} (${activeBook.title} \u2022 LV.${activeBook.level})`;
      }
      detailEl.innerHTML = `
      <div class="library-detail__header" style="border-left:4px solid ${activeBook.color};padding-left:14px;">
        <div class="library-detail__badge">${activeBook.level_label} \u2022 ${activeBook.jlpt}</div>
        <h2 class="library-detail__title">${activeBook.title} <span style="color:var(--gold);font-family:var(--jp-font);">${activeBook.title_jp}</span></h2>
        <p class="library-detail__desc">${activeBook.description_id}</p>
      </div>
      <div class="library-chapters">
        ${activeBook.chapters.map(
        (ch) => `
          <div class="library-chapter">
            <div class="library-chapter__head">
              <div><strong>${ch.title}</strong> <span style="color:var(--text-muted);font-family:var(--jp-font);">(${ch.title_jp})</span></div>
              <div style="font-size:0.8rem;color:var(--text-secondary);margin-top:4px;">${ch.summary_id}</div>
            </div>
            <div class="library-items">
              ${ch.items.map(
          (it, idx) => `
                <div class="library-item">
                  <div class="library-item__top">
                    <span class="library-item__prompt">${it.prompt}</span>
                    <button class="btn-generic library-speak-btn" data-speak="${encodeURIComponent(it.prompt)}" style="padding:2px 8px;font-size:0.75rem;">\u{1F50A}</button>
                  </div>
                  <div class="library-item__reading">${it.reading}</div>
                  <div class="library-item__qa"><strong>Q${idx + 1}:</strong> ${it.question} \u2192 <span style="color:var(--success);font-weight:700;">${it.answer}</span></div>
                  <div class="library-item__note">\u{1F4A1} ${it.note}</div>
                </div>`
        ).join("")}
            </div>
          </div>`
      ).join("")}
      </div>
    `;
      detailEl.querySelectorAll(".library-speak-btn").forEach((btn) => {
        btn.addEventListener("click", () => {
          const text = decodeURIComponent(btn.dataset.speak || "");
          if (text) this.quiz.speakJapanese(text);
        });
      });
    }
    // ---------------------------------------------------------------------------
    // Glossary / Japanese Reference Dictionary (Glosarium Kamus Jepang)
    // ---------------------------------------------------------------------------
    renderGlossary() {
      const gridEl = $("glossary-grid");
      const countEl = $("glossary-count");
      if (!gridEl) return;
      const isJa = this.studyLang === "ja";
      const meta = getStudyLanguageMeta(this.studyLang);
      const examShort = this.getExamShortName();
      const gTitle = document.querySelector("#screen-glossary .screen-header__title");
      const gSub = document.querySelector("#screen-glossary .screen-header__subtitle");
      if (gTitle) gTitle.textContent = isJa ? this.tr("glo.title") : `KAMUS & REFERENSI ${meta.native.toUpperCase()}`;
      if (gSub) gSub.textContent = isJa ? this.tr("glo.subtitle") : `${meta.examStandard} \u2014 Referensi Kosakata, Tata Bahasa & Contoh Ujian`;
      document.querySelectorAll("[data-glossary-cat]").forEach((btn) => {
        const c = btn.dataset.glossaryCat || "";
        const jaOnly = c === "hiragana" || c === "katakana" || c === "it_tech" || c === "mensetsu";
        if (jaOnly) btn.style.display = isJa ? "" : "none";
        if (c === "kanji") btn.textContent = isJa ? "KANJI" : "SCRIPT & READING";
        btn.classList.toggle("active", c === this.glossaryCategory);
      });
      const tierOrder = ["N5", "N4", "N3", "N2", "N1"];
      document.querySelectorAll("[data-glossary-jlpt]").forEach((btn) => {
        const tVal = btn.dataset.glossaryJlpt || "ALL";
        const idx = tierOrder.indexOf(tVal);
        if (idx >= 0) {
          btn.textContent = isJa ? tVal : `Lv.${idx + 1}`;
        } else {
          btn.textContent = isJa ? this.tr("glo.allJlpt") : "SEMUA LEVEL";
        }
        btn.classList.toggle("active", tVal === this.glossaryJlpt);
      });
      const items = [];
      const bookmarkSet = new Set(this.progress.bookmarks || []);
      const onlyBookmarks = this.glossaryCategory === "bookmarks";
      const wantCat = (c) => onlyBookmarks || this.glossaryCategory === "all" || this.glossaryCategory === c;
      const matchJlpt = (tier) => this.glossaryJlpt === "ALL" || (tier ?? "N5") === this.glossaryJlpt;
      const matchLevel = (lv) => {
        if (this.glossaryJlpt === "ALL") return true;
        const idx = tierOrder.indexOf(this.glossaryJlpt);
        return idx < 0 || lv === idx + 1;
      };
      if (!isJa) {
        const bank = this.getActiveMultiBank();
        for (const entry of bank) {
          if (!matchLevel(entry.level)) continue;
          const mappedCat = entry.section === "script" || entry.section === "reading" ? "kanji" : entry.section === "grammar" ? "grammar" : "vocabulary";
          if (!wantCat(mappedCat) && this.glossaryCategory !== "all" && !onlyBookmarks) continue;
          const itemId = `ml_${this.studyLang}:${entry.id}`;
          if (onlyBookmarks && !bookmarkSet.has(itemId)) continue;
          items.push({
            id: itemId,
            cat: mappedCat,
            jp: entry.prompt,
            reading: `${entry.reading} \u2022 ${examShort} Lv.${entry.level}`,
            meaning: pickMeaning(this.lang, entry.meaning_id, entry.meaning_en),
            badge: `${entry.examTag} \u2022 ${entry.section.toUpperCase()}`,
            extra: `${entry.example} \u2014 ${entry.explanation}`,
            speak: entry.speakText
          });
        }
      } else {
        if (wantCat("hiragana") && matchJlpt("N5")) {
          for (const h of this.data.hiragana) {
            const itemId = `hiragana:${h.char}`;
            if (onlyBookmarks && !bookmarkSet.has(itemId)) continue;
            items.push({
              id: itemId,
              cat: "hiragana",
              jp: h.char,
              reading: h.romaji,
              meaning: h.mnemonic || `Hiragana ${h.row.toUpperCase()} (${h.type})`,
              badge: "HIRAGANA \u2022 N5",
              extra: `Row: ${h.row.toUpperCase()}`,
              speak: h.char
            });
          }
        }
        if (wantCat("katakana") && matchJlpt("N5")) {
          for (const k of this.data.katakana) {
            const itemId = `katakana:${k.char}`;
            if (onlyBookmarks && !bookmarkSet.has(itemId)) continue;
            items.push({
              id: itemId,
              cat: "katakana",
              jp: k.char,
              reading: k.romaji,
              meaning: k.mnemonic || `Katakana ${k.row.toUpperCase()} (${k.type})`,
              badge: "KATAKANA \u2022 N5",
              extra: `Row: ${k.row.toUpperCase()}`,
              speak: k.char
            });
          }
        }
        if (wantCat("vocabulary") || this.glossaryCategory === "it_tech" || this.glossaryCategory === "mensetsu") {
          for (const v of this.data.vocabulary) {
            if (!matchJlpt(v.jlpt)) continue;
            if (this.glossaryCategory === "it_tech" && v.category !== "it_tech") continue;
            if (this.glossaryCategory === "mensetsu" && v.category !== "mensetsu" && v.category !== "business") continue;
            const itemId = `vocab:${v.word}`;
            if (onlyBookmarks && !bookmarkSet.has(itemId)) continue;
            items.push({
              id: itemId,
              cat: "vocabulary",
              jp: v.word,
              reading: `${v.reading} (${v.romaji})`,
              meaning: pickMeaning(this.lang, v.meaning_id, v.meaning_en),
              badge: `${v.category === "it_tech" ? "IT TECH" : v.category === "mensetsu" || v.category === "business" ? "MENSETSU" : "VOCAB"} \u2022 ${v.jlpt}`,
              extra: v.example ? `${v.example} (${pickMeaning(this.lang, v.example_id || "", v.example_en || "")})` : `${v.type.toUpperCase()} \u2022 ${v.category}`,
              speak: v.word
            });
          }
        }
        if (wantCat("kanji")) {
          for (const k of this.data.kanji) {
            if (!matchJlpt(k.jlpt)) continue;
            const itemId = `kanji:${k.kanji}`;
            if (onlyBookmarks && !bookmarkSet.has(itemId)) continue;
            items.push({
              id: itemId,
              cat: "kanji",
              jp: k.kanji,
              reading: `\u97F3 ${k.onyomi || "-"} | \u8A13 ${k.kunyomi || "-"}`,
              meaning: pickMeaning(this.lang, k.meaning_id, k.meaning),
              badge: `KANJI \u2022 ${k.jlpt}`,
              extra: `${k.strokes} st \u2022 ${k.words?.slice(0, 2).join(", ") || k.element.toUpperCase()}`,
              speak: k.kunyomi || k.onyomi || k.kanji
            });
          }
        }
        if (wantCat("grammar")) {
          for (const g of this.data.grammar) {
            if (!matchJlpt(g.jlpt)) continue;
            const itemId = `grammar:${g.pattern}`;
            if (onlyBookmarks && !bookmarkSet.has(itemId)) continue;
            items.push({
              id: itemId,
              cat: "grammar",
              jp: g.pattern,
              reading: g.example_reading,
              meaning: pickMeaning(this.lang, g.meaning_id, g.meaning),
              badge: `GRAMMAR \u2022 ${g.jlpt}`,
              extra: `${g.example} \u2014 "${g.example_en}"`,
              speak: g.example
            });
          }
        }
      }
      const q = this.glossaryQuery;
      const filtered = q ? items.filter(
        (it) => it.jp.toLowerCase().includes(q) || it.reading.toLowerCase().includes(q) || it.meaning.toLowerCase().includes(q) || it.extra.toLowerCase().includes(q)
      ) : items;
      if (countEl) {
        countEl.textContent = this.tr("glo.entries", { n: `${filtered.length}/${items.length}` });
      }
      if (filtered.length === 0) {
        gridEl.innerHTML = '<div class="glossary-empty">Tidak ada entri yang cocok dengan pencarian / filter ini.</div>';
        return;
      }
      const speechLocale = getStudyLanguageMeta(this.studyLang).speechLang;
      const visible = filtered.slice(0, 120);
      gridEl.innerHTML = visible.map(
        (it) => {
          const isFav = bookmarkSet.has(it.id);
          return `
      <div class="glossary-card glossary-card--${it.cat}">
        <div class="glossary-card__top">
          <span class="glossary-card__badge">${it.badge}</span>
          <div style="display:flex;gap:4px;align-items:center;">
            <button class="glossary-fav-btn ${isFav ? "active" : ""}" data-glossary-fav="${encodeURIComponent(it.id)}" title="Favorit">${isFav ? "\u2605" : "\u2606"}</button>
            <button class="glossary-speak-btn" data-glossary-slow="${encodeURIComponent(it.speak)}" title="Putar Pelan 0.65x">\u{1F422}</button>
            <button class="glossary-speak-btn" data-glossary-speak="${encodeURIComponent(it.speak)}" title="Dengar Pelafalan">\u{1F50A}</button>
          </div>
        </div>
        <div class="glossary-card__jp">${it.jp}</div>
        <div class="glossary-card__reading">${it.reading}</div>
        <div class="glossary-card__meaning">${it.meaning}</div>
        <div class="glossary-card__extra">${it.extra}</div>
      </div>`;
        }
      ).join("");
      if (filtered.length > visible.length) {
        const more = document.createElement("div");
        more.className = "glossary-more";
        more.textContent = `Menampilkan ${visible.length} dari ${filtered.length} hasil \u2014 ketik kata kunci di kotak pencarian untuk menyaring lebih spesifik.`;
        gridEl.appendChild(more);
      }
      gridEl.querySelectorAll("[data-glossary-speak]").forEach((btn) => {
        btn.addEventListener("click", () => {
          const txt = decodeURIComponent(btn.dataset.glossarySpeak || "");
          if (txt) this.pronunciation.speak(txt, speechLocale, 0.95);
        });
      });
      gridEl.querySelectorAll("[data-glossary-slow]").forEach((btn) => {
        btn.addEventListener("click", () => {
          const txt = decodeURIComponent(btn.dataset.glossarySlow || "");
          if (txt) this.pronunciation.speakSlowClear(txt, speechLocale);
        });
      });
      gridEl.querySelectorAll("[data-glossary-fav]").forEach((btn) => {
        btn.addEventListener("click", () => {
          const id = decodeURIComponent(btn.dataset.glossaryFav || "");
          if (!id) return;
          const curr = new Set(this.progress.bookmarks || []);
          if (curr.has(id)) curr.delete(id);
          else curr.add(id);
          this.progress.bookmarks = Array.from(curr);
          this.saveProgress();
          this.audio.playSFX("select");
          this.renderGlossary();
        });
      });
    }
    // ---------------------------------------------------------------------------
    // Quiz Overlay (Battle & Dojo)
    // ---------------------------------------------------------------------------
    openQuiz(skill) {
      const diffScale = this.studyLang === "ja" ? COURSE_LEVEL_META[this.selectedCourseLevel].quizScale : this.selectedCourseLevel;
      let q = null;
      if (this.activeJlptTier) {
        q = this.quiz.generateJLPTQuestion(this.activeJlptTier);
      } else if (this.activeCampaignLevel) {
        const focus = this.activeCampaignLevel.quiz_focus;
        if (focus.startsWith("jlpt_")) {
          q = this.quiz.generateJLPTQuestion(focus.replace("jlpt_", ""));
        } else if (this.studyLang === "ja" && focus.startsWith("textbook_L") && Math.random() < 0.65) {
          const lvl = Number(focus.replace("textbook_L", ""));
          q = this.quiz.generateTextbookQuestion(null, lvl);
        } else {
          const diff = this.activeCampaignLevel.level <= 15 ? 2 : this.activeCampaignLevel.level <= 29 ? 4 : 5;
          const campaignBase = focus.startsWith("textbook_") ? skill.quiz_type : focus;
          q = this.quiz.generateVariedBattleQuestion(campaignBase, diff, this.activeCampaignLevel.jlpt);
        }
      } else if (this.studyLang === "ja" && (this.battleBookId || Math.random() < 0.35)) {
        const bookLvl = Math.min(3, this.selectedCourseLevel);
        q = this.quiz.generateTextbookQuestion(this.battleBookId, bookLvl);
      }
      if (!q) {
        q = this.quiz.generateVariedBattleQuestion(skill.quiz_type, diffScale);
      }
      this.activeQuiz = q;
      this.activeQuizSkill = skill;
      this.quizAnswered = false;
      this.quizStartTime = performance.now();
      const jlptLimit = this.activeJlptTier ? this.data.jlptLevels.find((l) => l.tier === this.activeJlptTier)?.time_limit : this.activeCampaignLevel?.time_limit;
      const customLimit = this.progress.settings.quizTimeLimit;
      const tanukiBonus = this.progress.partnerId === "tanuki" ? 2 : 0;
      const comboPressurePenalty = this.selectedCourseLevel >= 3 && (this.battle?.comboCounter || 0) >= 4 ? 1 : 0;
      const tierDefault = COURSE_LEVEL_META[this.selectedCourseLevel]?.timer || 15;
      const baseTimer = (customLimit > 0 ? customLimit : jlptLimit ?? tierDefault) + tanukiBonus - comboPressurePenalty;
      this.quizTotal = Math.max(4, baseTimer);
      this.quizRemaining = this.quizTotal;
      this.populateQuizUI(q);
      this.switchScreen("QUIZ");
    }
    openQuizForDojo() {
      const qt = this.studyLang !== "ja" ? this.nonJaDojoCat === "script" ? "hiragana_read" : this.nonJaDojoCat === "grammar" ? "grammar_fill" : this.nonJaDojoCat === "reading" ? "kanji_meaning" : "vocab_translate" : {
        hiragana: "hiragana_read",
        katakana: "katakana_read",
        vocabulary: "vocab_translate",
        kanji: "kanji_read",
        grammar: "grammar_fill",
        radicals: "kanji_meaning"
      }[this.dojo.category];
      const q = this.quiz.generateVariedBattleQuestion(qt, this.studyLang === "ja" ? 5 : this.selectedCourseLevel);
      this.activeQuiz = q;
      this.activeQuizSkill = null;
      this.quizAnswered = false;
      this.quizStartTime = performance.now();
      this.quizTotal = 15;
      this.quizRemaining = 15;
      this.populateQuizUI(q);
      $("screen-quiz")?.classList.add("active");
      this.screen = "QUIZ";
    }
    renderMultiSubsBar(el, sub, forceHide = false) {
      if (!el) return;
      if (forceHide || this.progress.settings.showMultiSubs === false || !sub) {
        el.style.display = "none";
        el.innerHTML = "";
        return;
      }
      const secMode = this.progress.settings.secondarySubLang || "auto";
      const showPhonetic = this.progress.settings.showRomaji !== false && Boolean(sub.phonetic);
      const chips = [];
      if (sub.native) {
        chips.push(`<span class="multi-sub-chip multi-sub-chip--native">${sub.native}</span>`);
      }
      if (showPhonetic && sub.phonetic) {
        chips.push(`<span class="multi-sub-chip multi-sub-chip--phonetic">${sub.phonetic}</span>`);
      }
      if (sub.primary) {
        chips.push(`<span class="multi-sub-chip multi-sub-chip--primary">${sub.primary}</span>`);
      }
      if (secMode !== "none" && sub.secondary && sub.secondary !== sub.primary) {
        chips.push(`<span class="multi-sub-chip multi-sub-chip--secondary">${sub.secondary}</span>`);
      }
      if (chips.length === 0) {
        el.style.display = "none";
        el.innerHTML = "";
        return;
      }
      el.innerHTML = chips.join("");
      el.style.display = "flex";
    }
    populateQuizUI(q) {
      const typeEl = $("quiz-type-label");
      const streakEl = $("quiz-streak");
      const promptEl = $("quiz-question-text");
      const subEl = $("quiz-question-sub");
      const answersEl = $("quiz-answers");
      const quickRef = $("quick-ref-content");
      const explainCard = $("quiz-explain-card");
      if (explainCard) explainCard.style.display = "none";
      this.pendingQuizAction = null;
      const isMockExam = Boolean(this.activeJlptTier && this.jlptMockTestMode);
      const mockLabel = this.lang === "id" ? "MOCK TEST RESMI" : "OFFICIAL MOCK TEST";
      const dojoLabel = this.lang === "id" ? "LATIHAN DOJO" : "DOJO PRACTICE";
      const comboWord = this.lang === "id" ? "Kombo" : this.lang === "nl" ? "Combo" : this.lang === "de" ? "Kombo" : "Combo";
      if (typeEl) {
        typeEl.innerHTML = `${q.category.toUpperCase()} <span class="quiz-panel__type-jp">(${isMockExam ? mockLabel : this.activeQuizSkill ? this.activeQuizSkill.name : dojoLabel})</span>`;
      }
      if (streakEl) {
        const s = this.battle ? this.battle.comboCounter : this.dojo.streak;
        streakEl.textContent = `${comboWord} x${s}`;
      }
      if (promptEl) {
        const showFuri = !isMockExam && this.progress.settings.showFurigana !== false;
        const readingMatch = q.promptSub?.match(/^([\u3040-\u309f\u30a0-\u30ffー]+)/);
        if (showFuri && readingMatch && readingMatch[1] !== q.prompt && /[\u4e00-\u9faf]/.test(q.prompt)) {
          promptEl.innerHTML = `<ruby>${q.prompt}<rt>${readingMatch[1]}</rt></ruby>`;
        } else {
          promptEl.textContent = q.prompt;
        }
        promptEl.style.whiteSpace = "pre-line";
        promptEl.style.textAlign = q.prompt.length > 35 ? "left" : "center";
        promptEl.style.fontSize = q.prompt.length <= 2 ? "3.2rem" : q.prompt.length <= 8 ? "2.2rem" : q.prompt.length <= 24 ? "1.45rem" : "1.14rem";
        promptEl.style.lineHeight = q.prompt.length > 24 ? "1.42" : "1.28";
      }
      if (subEl) {
        subEl.textContent = isMockExam ? `${this.activeJlptTier} Exam \u2022 ${this.lang === "id" ? "Bantuan Dimatikan" : "Hints Disabled"}` : q.promptSub ?? "";
      }
      if (quickRef) {
        quickRef.innerHTML = `<strong>${q.prompt}</strong><br>${isMockExam ? mockLabel : q.promptSub || ""}`;
      }
      const hidePreSubs = isMockExam || this.selectedCourseLevel >= 4;
      const rawSubs = this.quiz.getQuestionSubtitles(q, hidePreSubs);
      const correctAns = (q.answers[q.correctIndex] || "").trim().toLowerCase();
      const safePreSubs = rawSubs ? {
        native: rawSubs.native && (!correctAns || !rawSubs.native.toLowerCase().includes(correctAns)) ? rawSubs.native : void 0,
        phonetic: rawSubs.phonetic && (!correctAns || !rawSubs.phonetic.toLowerCase().includes(correctAns)) ? rawSubs.phonetic : void 0,
        primary: rawSubs.primary && (!correctAns || !rawSubs.primary.toLowerCase().includes(correctAns)) ? rawSubs.primary : void 0,
        secondary: rawSubs.secondary && (!correctAns || !rawSubs.secondary.toLowerCase().includes(correctAns)) ? rawSubs.secondary : void 0
      } : null;
      this.renderMultiSubsBar($("quiz-multi-subs"), safePreSubs, hidePreSubs);
      const locale = getStudyLanguageMeta(this.studyLang).speechLang;
      const isListening = Boolean(
        q.audioHint || q.promptSub?.includes("CHOUKAI") || q.promptSub?.includes("\u8074\u89E3") || q.prompt.includes("\u3010\u30EA\u30B9\u30CB\u30F3\u30B0")
      );
      if (isListening || this.progress.settings.autoPronounce && !isMockExam) {
        this.pronunciation.speak(q.speakText || q.prompt, locale, this.quizVoiceRate, rawSubs?.phonetic);
      }
      if (answersEl) {
        answersEl.innerHTML = "";
        q.answers.forEach((ans, idx) => {
          const btn = document.createElement("button");
          btn.className = "quiz-answer-btn";
          btn.innerHTML = `
          <span class="quiz-answer-btn__key">${idx + 1}</span>
          <span class="quiz-answer-btn__text">${ans}</span>
          <span class="quiz-answer-btn__icon"></span>
        `;
          btn.addEventListener("click", () => this.handleQuizAnswer(idx));
          answersEl.appendChild(btn);
        });
      }
      this.updateQuizTimerUI();
    }
    updateQuizTimerUI() {
      const ring = $("quiz-timer-ring");
      const sec = $("quiz-timer-seconds");
      const pct = Math.max(0, Math.min(100, this.quizRemaining / this.quizTotal * 100));
      if (ring) {
        ring.style.setProperty("--timer-pct", `${pct}`);
        ring.classList.toggle("quiz-timer__ring--warning", pct <= 30);
      }
      if (sec) sec.textContent = `${Math.max(0, Math.ceil(this.quizRemaining))}s`;
    }
    handleQuizAnswer(selectedIndex) {
      if (this.quizAnswered || !this.activeQuiz) return;
      this.quizAnswered = true;
      const q = this.activeQuiz;
      const rawCorrect = selectedIndex === q.correctIndex;
      let effectiveCorrect = rawCorrect;
      let shibaTriggered = false;
      const timeMs = Math.max(100, Math.round(performance.now() - this.quizStartTime));
      this.audio.playSFX("keycap_thock");
      const buttons = document.querySelectorAll("#quiz-answers .quiz-answer-btn");
      buttons.forEach((b, idx) => {
        b.disabled = true;
        if (idx === selectedIndex) b.classList.add("is-pressed");
        const icon = b.querySelector(".quiz-answer-btn__icon");
        if (idx === q.correctIndex) {
          b.classList.add("correct");
          if (icon) icon.textContent = "\u2713";
        } else if (idx === selectedIndex && !rawCorrect) {
          b.classList.add("wrong");
          if (icon) icon.textContent = "\u2715";
        }
      });
      if (!rawCorrect && !this.dojoPracticeMode && !this.partnerShieldUsed && (this.progress.partnerId || "shiba") === "shiba") {
        this.partnerShieldUsed = true;
        effectiveCorrect = true;
        shibaTriggered = true;
      }
      this.quiz.recordAnswer(q, rawCorrect, timeMs);
      this.sendQuizResultToServer(q, rawCorrect, timeMs);
      this.progress.dailyCount = (this.progress.dailyCount || 0) + 1;
      if (effectiveCorrect) {
        this.audio.playSFX("quiz_correct");
        this.learnedWordsInBattle.push(`${q.sourceId} (${q.answers[q.correctIndex]})`);
        let xpGain = this.wasmCombat ? this.wasmCombat.calc_xp(15, timeMs, this.battle ? this.battle.comboCounter : this.dojo.streak) : timeMs < 3e3 ? 25 : 15;
        if (this.progress.partnerId === "maneki") {
          xpGain = Math.round(xpGain * 1.25);
        }
        this.addXp(xpGain);
      } else {
        this.audio.playSFX("quiz_wrong");
        const list = this.progress.mistakes ?? [];
        if (!list.some((m) => m.id === q.id)) {
          this.progress.mistakes = [q, ...list].slice(0, 40);
          this.saveProgress();
        }
      }
      this.updateQuestHeaderUI();
      if (this.dojoPracticeMode) {
        this.dojo.questionsAnswered += 1;
        if (rawCorrect) {
          this.dojo.questionsCorrect += 1;
          this.dojo.streak += 1;
          this.dojo.bestStreak = Math.max(this.dojo.bestStreak, this.dojo.streak);
        } else {
          this.dojo.streak = 0;
        }
        setTimeout(() => {
          if (this.screen !== "QUIZ") return;
          $("screen-quiz")?.classList.remove("active");
          this.screen = "DOJO";
          this.renderDojo();
        }, 900);
        return;
      }
      if (this.activeJlptTier && this.activeJlptMode === "blitz") {
        this.addBattleTimer(() => {
          if (this.screen !== "QUIZ" || !this.battle || this.matchEnded) return;
          this.switchScreen("BATTLE");
          this.executeBattleAction(effectiveCorrect, timeMs);
        }, 650);
        return;
      }
      const info = this.quiz.getQuestionExplanation(q);
      const explainCard = $("quiz-explain-card");
      const stEl = $("quiz-explain-status");
      const calloutEl = $("quiz-partner-callout");
      const bodyEl = $("quiz-explain-body");
      const exEl = $("quiz-explain-example");
      if (stEl) {
        stEl.textContent = shibaTriggered ? this.tr("quiz.shieldSaved") : rawCorrect ? this.tr("quiz.explainCorrect") : `${this.tr("quiz.explainWrong")}: ${q.answers[q.correctIndex]}`;
      }
      if (calloutEl) {
        calloutEl.style.display = shibaTriggered ? "inline" : "none";
        calloutEl.textContent = "\u{1F6E1}\uFE0F Shiba-Bot";
      }
      if (bodyEl) bodyEl.textContent = info.explanation;
      if (exEl) exEl.textContent = info.exampleSentence || "";
      if (explainCard) explainCard.style.display = "block";
      this.pendingQuizAction = { correct: effectiveCorrect, timeMs };
      if (this.autoAdvanceTimeout !== null) {
        window.clearTimeout(this.autoAdvanceTimeout);
        this.autoAdvanceTimeout = null;
      }
      const autoMs = this.progress.settings.autoAdvanceMs || 0;
      if (autoMs > 0) {
        this.autoAdvanceTimeout = window.setTimeout(() => {
          this.continueAfterQuizExplain();
        }, autoMs);
      }
    }
    continueAfterQuizExplain() {
      if (this.autoAdvanceTimeout !== null) {
        window.clearTimeout(this.autoAdvanceTimeout);
        this.autoAdvanceTimeout = null;
      }
      if (!this.pendingQuizAction || this.screen !== "QUIZ") return;
      const { correct, timeMs } = this.pendingQuizAction;
      this.pendingQuizAction = null;
      const explainCard = $("quiz-explain-card");
      if (explainCard) explainCard.style.display = "none";
      this.switchScreen("BATTLE");
      this.executeBattleAction(correct, timeMs);
    }
    executeBattleAction(correct, timeMs) {
      if (!this.battle || this.matchEnded || !this.activeQuizSkill) return;
      const skill = this.activeQuizSkill;
      const { player, cpu } = this.battle;
      const canvas = $("battle-canvas");
      const floorY = (canvas?.height || 480) * 0.78;
      if (correct) {
        this.battle.comboCounter += 1;
        player.comboCount = this.battle.comboCounter;
        this.checkAchievements();
        const skillIdx = player.character.skills.indexOf(skill);
        const rule = this.getSkillRule(skill);
        player.ki = Math.max(0, Math.min(player.maxKi, player.ki - rule.kiCost + rule.kiGain));
        this.tickCooldowns(player);
        if (skillIdx >= 0 && rule.cooldown > 0) {
          player.skillCooldowns[skillIdx] = rule.cooldown;
        }
        const speedPct = this.wasmCombat ? this.wasmCombat.calc_speed_bonus(timeMs) : timeMs < 2500 ? 122 : timeMs < 5e3 ? 110 : 100;
        const speedMult = speedPct / 100;
        const cappedCombo = Math.min(6, this.battle.comboCounter);
        const comboMult = 1 + cappedCombo * 0.04;
        const isCrit = speedPct >= 122 || this.battle.comboCounter >= 4;
        if (skill.type === "move_advance") {
          player.animState = "walk_forward";
          player.animTimer = 0;
          const maxX = Math.max(200, cpu.x - 130);
          player.x = Math.min(maxX, player.x + 170);
          this.playerPosBuffAtk = Math.min(1.35, this.playerPosBuffAtk + 0.2);
          this.audio.playSFX("charge");
          this.renderer.triggerEmote("p1", "\u26A1 DASH +20%!");
          if (this.progress.settings.particleEffects) {
            this.effects.emitDust(player.x, floorY, 16);
            this.effects.emitChargeParticles(player.x, floorY - 80, player.character.element, 14);
          }
          this.logBattle("player", `${getLocalizedSkillCopy(this.studyLang).move_advance.label} (+30 KI)`, 0, true, "MOVE");
        } else if (skill.type === "move_retreat") {
          player.animState = "walk_back";
          player.animTimer = 0;
          player.x = Math.max(140, player.x - 140);
          player.isBlocking = true;
          const heal = 55;
          player.currentHp = Math.min(player.maxHp, player.currentHp + heal);
          this.audio.playSFX("block");
          this.renderer.triggerHealOrBuff("p1", `GUARD +${heal}`, "#38D9A9");
          this.effects.emitDust(player.x, floorY, 12);
          this.logBattle("player", `${getLocalizedSkillCopy(this.studyLang).move_retreat.label} + Guard (+30 KI)`, -heal, true, "GUARD");
        } else if (skill.type === "move_focus") {
          player.animState = "block";
          player.animTimer = 0;
          this.playerPosBuffAtk = Math.min(1.4, this.playerPosBuffAtk + 0.28);
          player.statusEffects.push({ type: "atk_up", turnsLeft: 2, value: 0.28 });
          this.audio.playSFX("charge");
          this.renderer.triggerHealOrBuff("p1", "FOCUS +28%!", "#FFD166");
          this.effects.emitChargeParticles(player.x, floorY - 90, player.character.element, 24);
          this.logBattle("player", `${getLocalizedSkillCopy(this.studyLang).move_focus.label} (+30 KI)`, 0, true, "BUFF");
        } else if (skill.type === "defense") {
          player.animState = "block";
          player.animTimer = 0;
          player.isBlocking = true;
          const heal = Math.round(85 * speedMult);
          player.currentHp = Math.min(player.maxHp, player.currentHp + heal);
          this.audio.playSFX("block");
          this.renderer.triggerHealOrBuff("p1", `\u5B88 +${heal} HP`, "#38D9A9");
          this.effects.emitElementParticles(player.x, floorY - 90, player.character.element, 22);
          this.logBattle("player", `${skill.name} (Guard +20 KI)`, -heal, true, "HEAL");
        } else {
          player.animState = skill.type === "ultimate" ? "attack_ultimate" : skill.type === "special" ? "attack_special" : "attack_light";
          player.animTimer = 0;
          const cpuGuarded = cpu.isBlocking;
          cpu.animState = cpuGuarded ? "block" : "hurt";
          cpu.animTimer = 0;
          const baseAttack = Math.max(42, Math.round(skill.damage * 0.62));
          const defVal = Math.max(48, cpu.character.def);
          const atkRatio = player.character.atk / defVal;
          let dmg = this.wasmCombat ? Math.max(
            28,
            Math.round(
              this.wasmCombat.calc_damage(
                baseAttack,
                player.character.atk,
                defVal,
                cappedCombo,
                timeMs,
                Math.round(this.playerPosBuffAtk * 100)
              ) * 0.72
            )
          ) : Math.max(
            28,
            Math.round(baseAttack * speedMult * comboMult * this.playerPosBuffAtk * (0.62 + atkRatio * 0.14))
          );
          if (cpuGuarded) {
            dmg = Math.max(16, Math.round(dmg * 0.45));
            cpu.isBlocking = false;
          } else if (this.progress.partnerId === "kitsune" && this.battle.comboCounter >= 2) {
            dmg = Math.round(dmg * 1.15);
          }
          const rhythm = this.rhythmEngine.judgeTiming(timeMs);
          if (rhythm.bonusPct > 0 && !cpuGuarded) {
            dmg = Math.round(dmg * (1 + rhythm.bonusPct / 100));
          }
          const elemMult = this.getElementMultiplier(player.character.element, cpu.character.element);
          if (elemMult !== 1) dmg = Math.round(dmg * elemMult);
          if (this.overdriveTurns > 0) dmg = Math.round(dmg * 1.35);
          if (this.activeBattleEvent?.id === "wind") dmg = Math.round(dmg * 1.2);
          const physType = skill.type === "ultimate" ? "ultimate" : skill.type === "special" ? "special" : "physical";
          this.physicsSim.applyImpactKnockback("cpu", dmg, this.battle.comboCounter, physType);
          this.physicsSim.launchProjectile(player.x + 28, cpu.x - 20, floorY - 82, player.character.element, physType === "ultimate");
          this.physicsSim.spawnShockwave(cpu.x, floorY - 75, player.character.element, physType === "ultimate" ? 145 : 95);
          cpu.currentHp = Math.max(0, cpu.currentHp - dmg);
          this.playerPosBuffAtk = 1;
          if (!cpuGuarded && (skill.type === "special" || skill.type === "ultimate")) {
            const el = player.character.element;
            if (el === "fire" || el === "dark") this.applyStatusEffect(cpu, "burn", 2, skill.type === "ultimate" ? 38 : 26);
            else if (el === "water" || el === "ice") this.applyStatusEffect(cpu, "freeze", 2, 18);
            else if (el === "lightning") this.applyStatusEffect(cpu, "shock", 2, skill.type === "ultimate" ? 32 : 22);
            else this.applyStatusEffect(player, "regen", 2, 36);
          }
          this.gainFever(isCrit ? 32 : skill.type === "ultimate" ? 28 : 22);
          if (cpuGuarded) {
            this.audio.playSFX("block");
          } else {
            this.audio.playSFX(skill.type === "ultimate" ? "ultimate" : isCrit ? "hit_critical" : "hit_heavy");
            this.audio.playElementSFX(player.character.element);
          }
          if (this.progress.settings.screenShake && !cpuGuarded) {
            if (skill.type === "ultimate") this.effects.shakeUltimate();
            else if (isCrit) this.effects.shakeCritical();
            else this.effects.shakeHeavyHit();
          }
          this.renderer.triggerAttackImpact("p1", ELEMENT_COLORS[player.character.element], skill.type, dmg, isCrit && !cpuGuarded);
          if (this.progress.settings.particleEffects) {
            this.effects.emitElementParticles(cpu.x, floorY - 95, player.character.element, skill.type === "ultimate" ? 55 : 28);
            this.effects.emitHitSparks(cpu.x, floorY - 100, 18, cpuGuarded ? "#60a5fa" : "#FFD700");
            if (skill.type === "ultimate") {
              this.effects.flashElement(player.character.element, 0.25);
              this.effects.triggerSpeedLines(ELEMENT_COLORS[player.character.element], 0.55);
            } else if (isCrit && !cpuGuarded) {
              this.effects.triggerSpeedLines("#FFD700", 0.35);
            }
          }
          if (cpuGuarded) {
            this.effects.addFloatingText("\u{1F6E1}\uFE0F GUARDED!", cpu.x, floorY - 245, "#5CA4FF", 20, 1.1);
          } else if (elemMult >= 1.2) {
            this.effects.addFloatingText("\u26A1 EFFECTIVE x1.25!", cpu.x, floorY - 275, "#fbbf24", 18, 1);
          } else if (this.battle.comboCounter >= 2) {
            this.effects.showComboText(player.x, floorY - 245, this.battle.comboCounter);
          }
          const playerTag = skill.type === "ultimate" ? "ULT" : isCrit ? "CRIT" : "HIT";
          this.logBattle("player", cpuGuarded ? `${skill.name} (Guarded)` : skill.name, dmg, true, playerTag, isCrit);
        }
        if (skill.type === "defense" || skill.type.startsWith("move_")) {
          this.gainFever(15);
        }
      } else {
        this.battle.comboCounter = 0;
        player.comboCount = 0;
        player.isBlocking = false;
        this.playerFever = Math.max(0, this.playerFever - 10);
        this.tickCooldowns(player);
        this.audio.playSFX("miss");
        this.effects.showMissText(cpu.x, floorY - 190);
        if (this.selectedCourseLevel === 1) {
          player.ki = Math.min(player.maxKi, player.ki + 5);
          this.logBattle("player", `${skill.name} (Miss +5 KI)`, 0, false, "MISS");
        } else {
          const kiPenalty = this.selectedCourseLevel >= 4 ? 15 : 10;
          player.ki = Math.max(0, player.ki - kiPenalty);
          cpu.ki = Math.min(cpu.maxKi, cpu.ki + 12);
          if (this.selectedCourseLevel >= 3) {
            this.cpuPosBuffAtk = Math.min(1.45, this.cpuPosBuffAtk + 0.15);
            this.renderer.triggerEmote("cpu", "\u{1F525} COUNTER +15%!");
          }
          this.logBattle("player", `${skill.name} (-${kiPenalty} KI / CPU Surge)`, 0, false, "MISS");
        }
      }
      if (this.activeJlptTier) {
        if (correct) {
          this.jlptScore += Math.round(120 * (1 + this.battle.comboCounter * 0.25));
        } else {
          if (this.activeJlptMode === "survival") {
            this.jlptSurvivalLives -= 1;
            this.effects.addFloatingText(
              `\u{1F494} ${this.jlptSurvivalLives} LIVES LEFT!`,
              player.x,
              floorY - 220,
              "#ef4444",
              24,
              1.3
            );
          } else if (this.activeJlptMode === "blitz") {
            this.jlptScore = Math.max(0, this.jlptScore - 50);
          }
        }
        this.updateLevelPillsUI();
      }
      this.effects.setHpBarTarget("p1", player.currentHp);
      this.effects.setHpBarTarget("cpu", cpu.currentHp);
      this.renderBattleHUD();
      if (this.activeJlptTier && this.activeJlptMode === "survival" && this.jlptSurvivalLives <= 0) {
        player.animState = "ko";
        cpu.animState = "victory";
        this.audio.playSFX("ko");
        this.addBattleTimer(() => this.finishBattle(false), 950);
        return;
      }
      const finisherThreshold = this.selectedCourseLevel >= 3 ? 0.12 : 0.16;
      if (cpu.currentHp <= 0 || !this.finisherTriggered && cpu.currentHp <= cpu.maxHp * finisherThreshold && skill.type !== "defense" && !skill.type.startsWith("move_")) {
        if (!this.finisherTriggered) {
          this.finisherTriggered = true;
          this.openFinisherKanjiTracing(() => {
            if (!this.battle || this.matchEnded) return;
            cpu.currentHp = 0;
            cpu.animState = "ko";
            player.animState = "victory";
            this.effects.setHpBarTarget("cpu", 0);
            this.audio.playSFX("ultimate");
            this.renderer.triggerAttackImpact("p1", ELEMENT_COLORS[player.character.element], "ultimate", 999, true);
            this.logBattle("player", "\u{1F58C}\uFE0F \u5B8C\u7D50 Finisher Kanji Tracing!", 999, true, "ULT", true);
            this.renderBattleHUD();
            this.addBattleTimer(() => this.finishBattle(true), 1e3);
          });
          return;
        }
        cpu.animState = "ko";
        player.animState = "victory";
        this.audio.playSFX("ko");
        this.addBattleTimer(() => this.finishBattle(true), 1100);
        return;
      }
      if (this.activeJlptTier && (this.activeJlptMode === "blitz" || this.activeJlptMode === "survival")) {
        this.battle.turnNumber += 1;
        this.battle.phase = "PLAYER_TURN";
        this.renderSkillAndMoveButtons();
        this.addBattleTimer(() => {
          if (this.battle && !this.matchEnded && this.screen === "BATTLE" && this.battle.phase === "PLAYER_TURN") {
            this.triggerBattleSkill(2);
          }
        }, 650);
        return;
      }
      this.battle.phase = "CPU_TURN";
      this.renderSkillAndMoveButtons();
      this.addBattleTimer(() => this.executeCpuTurn(), 900);
    }
    executeCpuTurn() {
      if (!this.battle || this.matchEnded || this.screen !== "BATTLE") return;
      const { player, cpu } = this.battle;
      const canvas = $("battle-canvas");
      const floorY = (canvas?.height || 480) * 0.78;
      const levelMult = this.activeCampaignLevel ? this.activeCampaignLevel.cpu_mult : COURSE_LEVEL_META[this.selectedCourseLevel].cpuMult;
      const diffScaleMap = {
        beginner: 0.85,
        intermediate: 0.96,
        hard: 1.1,
        ultra: 1.24,
        native: 1.38
      };
      const diffMult = (diffScaleMap[normalizeDifficulty(this.progress.settings.difficulty)] || 1) * levelMult;
      const tierMeta = COURSE_LEVEL_META[this.selectedCourseLevel];
      const turn = this.battle.turnNumber;
      const hpPct = cpu.currentHp / cpu.maxHp;
      const pHpPct = player.currentHp / player.maxHp;
      if (!this.cpuEnraged && this.selectedCourseLevel >= 3 && hpPct > 0 && hpPct <= 0.35) {
        this.cpuEnraged = true;
        cpu.ki = Math.min(cpu.maxKi, cpu.ki + 40);
        this.cpuPosBuffAtk = Math.max(this.cpuPosBuffAtk, 1.3);
        cpu.statusEffects.push({ type: "atk_up", turnsLeft: 3, value: 0.3 });
        this.audio.playSFX("charge");
        this.renderer.triggerHealOrBuff("cpu", "\u{1F4A2} RAGE MODE!", "#ef4444");
        this.effects.emitChargeParticles(cpu.x, floorY - 90, cpu.character.element, 26);
        this.logBattle("cpu", "\u{1F4A2} Rage Phase (+40 KI & +30% ATK)", 0, null, "BUFF");
      }
      const distance = cpu.x - player.x;
      const skills = cpu.character.skills;
      const physSkill = skills.find((s) => s.type === "physical") ?? skills[0];
      const defSkill = skills.find((s) => s.type === "defense") ?? skills[1];
      const specSkill = skills.find((s) => s.type === "special") ?? skills[2];
      const ultSkill = skills.find((s) => s.type === "ultimate") ?? skills[3];
      const aiAction = this.wasmSrsAi ? this.wasmSrsAi.ai_decide_action(
        Math.round(hpPct * 100),
        Math.round(pHpPct * 100),
        cpu.ki,
        Math.round(distance),
        turn,
        cpu.isBlocking ? 1 : 0
      ) : hpPct < 0.48 && !cpu.isBlocking && turn % 3 === 1 ? 1 : distance > 420 && turn % 4 === 2 ? 2 : cpu.ki < 60 && turn % 5 === 3 ? 3 : cpu.ki >= 75 ? 5 : cpu.ki >= 35 && turn % 2 === 1 ? 4 : 0;
      if (defSkill && aiAction === 1) {
        cpu.animState = "block";
        cpu.animTimer = 0;
        cpu.isBlocking = true;
        cpu.ki = Math.min(cpu.maxKi, cpu.ki + 20);
        const heal = Math.round(95 * diffMult);
        cpu.currentHp = Math.min(cpu.maxHp, cpu.currentHp + heal);
        this.effects.setHpBarTarget("cpu", cpu.currentHp);
        this.audio.playSFX("block");
        this.renderer.triggerHealOrBuff("cpu", `\u5B88 +${heal} HP`, "#38D9A9");
        this.effects.emitElementParticles(cpu.x, floorY - 90, cpu.character.element, 20);
        this.logBattle("cpu", `${defSkill.name} (Guard +20 KI)`, -heal, null, "GUARD");
      } else if (aiAction === 2) {
        cpu.animState = "walk_forward";
        cpu.animTimer = 0;
        cpu.x = Math.max(player.x + 175, cpu.x - 155);
        cpu.ki = Math.min(cpu.maxKi, cpu.ki + 25);
        this.cpuPosBuffAtk = Math.min(1.4, this.cpuPosBuffAtk + 0.2);
        cpu.statusEffects.push({ type: "atk_up", turnsLeft: 2, value: 0.2 });
        this.audio.playSFX("select");
        this.renderer.triggerEmote("cpu", "\u26A1 DASH IN!");
        this.effects.emitDust(cpu.x, floorY, 14);
        this.logBattle("cpu", "\u524D\u9032 Dash In (+25 KI)", 0, null, "MOVE");
      } else if (this.cpuPosBuffAtk <= 1 && aiAction === 3) {
        cpu.animState = "block";
        cpu.animTimer = 0;
        cpu.ki = Math.min(cpu.maxKi, cpu.ki + 35);
        this.cpuPosBuffAtk = 1.28;
        cpu.statusEffects.push({ type: "atk_up", turnsLeft: 2, value: 0.28 });
        this.audio.playSFX("charge");
        this.renderer.triggerHealOrBuff("cpu", "OVERDRIVE +28%!", "#FFD166");
        this.effects.emitChargeParticles(cpu.x, floorY - 90, cpu.character.element, 22);
        this.logBattle("cpu", "\u96C6\u4E2D Overdrive Charge (+35 KI)", 0, null, "BUFF");
      } else {
        let chosen = physSkill;
        if (ultSkill && aiAction === 5 && cpu.ki >= 75) {
          chosen = ultSkill;
          cpu.ki = Math.max(0, cpu.ki - 75);
        } else if (specSkill && aiAction === 4 && cpu.ki >= 35) {
          chosen = specSkill;
          cpu.ki = Math.max(0, cpu.ki - 35);
        } else {
          cpu.ki = Math.min(cpu.maxKi, cpu.ki + 25);
        }
        const skillType = chosen?.type ?? "physical";
        const isCrit = skillType === "ultimate" || Math.random() < 0.18;
        const baseDmg = Math.max(72, (chosen?.damage ?? 110) * 0.82);
        cpu.animState = "telegraph";
        this.renderer.triggerTelegraph("cpu");
        this.audio.playSFX("countdown");
        this.cpuTelegraphTimeout = window.setTimeout(() => {
          this.cpuTelegraphTimeout = null;
          if (!this.battle || this.screen !== "BATTLE") return;
          if (!this.renderer.isCpuTelegraphing()) return;
          this.renderer.clearTelegraph("cpu");
          cpu.animState = skillType === "ultimate" ? "attack_ultimate" : skillType === "special" ? "attack_special" : "attack_light";
          cpu.animTimer = 0;
          const p1Guarded = player.isBlocking;
          player.animState = p1Guarded ? "block" : "hurt";
          player.animTimer = 0;
          const capHit = Math.round(player.maxHp * (this.selectedCourseLevel >= 4 ? 0.52 : 0.44));
          const cpuElemMult = this.getElementMultiplier(cpu.character.element, player.character.element);
          const cpuFrozenMult = cpu.statusEffects.some((s) => s.type === "freeze") ? 0.82 : 1;
          let rawDmg = Math.min(
            capHit,
            Math.round(
              baseDmg * (0.78 + cpu.character.atk / 90 * 0.35) * (0.92 + Math.random() * 0.22) * diffMult * cpuElemMult * cpuFrozenMult * this.cpuPosBuffAtk * (isCrit && skillType !== "ultimate" ? 1.25 : 1)
            )
          );
          this.cpuPosBuffAtk = 1;
          if (p1Guarded) {
            rawDmg = Math.max(12, Math.round(rawDmg * 0.35));
            player.isBlocking = false;
            this.audio.playSFX("block");
          } else {
            if (this.selectedCourseLevel >= 3 && (skillType === "special" || skillType === "ultimate")) {
              player.ki = Math.max(0, player.ki - 12);
            }
            this.audio.playSFX(skillType === "ultimate" ? "ultimate" : isCrit ? "hit_critical" : "hit_heavy");
            this.audio.playElementSFX(cpu.character.element);
            if (this.progress.settings.screenShake) {
              if (skillType === "ultimate") this.effects.shakeUltimate();
              else if (isCrit) this.effects.shakeHeavyHit();
              else this.effects.shakeLightHit();
            }
          }
          player.currentHp = Math.max(0, player.currentHp - rawDmg);
          const cpuPhysType = skillType === "ultimate" ? "ultimate" : skillType === "special" ? "special" : "physical";
          this.physicsSim.applyImpactKnockback("p1", rawDmg, 1, cpuPhysType);
          this.physicsSim.spawnShockwave(player.x, floorY - 75, cpu.character.element, cpuPhysType === "ultimate" ? 130 : 88);
          this.effects.setHpBarTarget("p1", player.currentHp);
          this.renderer.triggerAttackImpact("cpu", ELEMENT_COLORS[cpu.character.element], skillType, rawDmg, isCrit && !p1Guarded);
          if (this.progress.settings.particleEffects) {
            this.effects.emitElementParticles(player.x, floorY - 95, cpu.character.element, skillType === "ultimate" ? 42 : 20);
            this.effects.emitHitSparks(player.x, floorY - 95, 16, p1Guarded ? "#60a5fa" : ELEMENT_COLORS[cpu.character.element]);
            if (skillType === "ultimate" && !p1Guarded) {
              this.effects.triggerSpeedLines(ELEMENT_COLORS[cpu.character.element], 0.45);
            }
          }
          const cpuTag = p1Guarded ? "GUARD" : skillType === "ultimate" ? "ULT" : isCrit ? "CRIT" : "HIT";
          this.logBattle("cpu", chosen?.name ?? "Combo Strike", rawDmg, null, cpuTag, isCrit && !p1Guarded);
          this.renderBattleHUD();
          if (player.currentHp <= 0) {
            player.animState = "ko";
            cpu.animState = "victory";
            this.audio.playSFX("ko");
            this.addBattleTimer(() => this.finishBattle(false), 1100);
            return;
          }
          this.battle.turnNumber += 1;
          this.tickFighterStatuses();
          this.rollBattleEvent();
          this.battle.phase = "PLAYER_TURN";
          this.renderSkillAndMoveButtons();
          this.renderBattleHUD();
        }, tierMeta.telegraphMs);
        return;
      }
      this.renderBattleHUD();
      if (player.currentHp <= 0) {
        player.animState = "ko";
        cpu.animState = "victory";
        this.audio.playSFX("ko");
        this.addBattleTimer(() => this.finishBattle(false), 1100);
        return;
      }
      this.battle.turnNumber += 1;
      this.tickFighterStatuses();
      this.rollBattleEvent();
      this.battle.phase = "PLAYER_TURN";
      this.renderSkillAndMoveButtons();
      this.renderBattleHUD();
    }
    logBattle(actor, action, damage, quizCorrect, tag, isCrit = false) {
      if (!this.battle) return;
      const entry = {
        turn: this.battle.turnNumber,
        actor,
        action,
        damage,
        quizCorrect,
        timestamp: Date.now(),
        tag,
        isCrit
      };
      this.battle.battleLog.push(entry);
    }
    finishBattle(won) {
      if (!this.battle || this.matchEnded) return;
      this.matchEnded = true;
      this.clearBattleTimers();
      this.battle.phase = "ROUND_END";
      const { player } = this.battle;
      const totalQ = this.battle.battleLog.filter((l) => l.quizCorrect !== null).length;
      const correctQ = this.battle.battleLog.filter((l) => l.quizCorrect === true).length;
      const acc = totalQ > 0 ? Math.round(correctQ / totalQ * 100) : 0;
      const xpMult = COURSE_LEVEL_META[this.selectedCourseLevel].xpMult;
      const cleanSweepBonus = won && totalQ >= 3 && acc === 100 ? 40 : 0;
      if (won) {
        this.progress.battlesWon += 1;
        this.audio.playSFX("victory_fanfare");
        this.addXp(Math.round(120 * xpMult) + cleanSweepBonus);
        if (this.isStoryMode && this.storyStage >= this.storyBossIds.length - 1) {
          this.unlockAchievement("story_clear");
        }
        this.unlockAchievement("first_win");
      } else {
        this.progress.battlesLost += 1;
        this.addXp(35);
      }
      this.activityLog.unshift({
        icon: won ? "\u{1F3C6}" : "\u{1F4A5}",
        text: `${won ? "Victory" : "Defeat"} vs ${this.battle.cpu.character.name}`,
        time: (/* @__PURE__ */ new Date()).toLocaleTimeString()
      });
      this.activityLog = this.activityLog.slice(0, 12);
      this.saveProgress();
      this.syncToServer();
      const titleEn = $("victory-title-en");
      const titleJp = $("victory-title-jp");
      const winnerName = $("victory-winner-name");
      const art = $("victory-char-art");
      const stats = $("victory-stats");
      const learned = $("victory-learned-list");
      const rematchBtn = $("btn-rematch");
      if (titleEn) {
        titleEn.textContent = won ? "VICTORY!" : "DEFEAT";
        titleEn.style.color = won ? "var(--gold)" : "var(--danger)";
      }
      if (titleJp) titleJp.textContent = won ? "\u52DD\u5229 \u2014 \u7D20\u6674\u3089\u3057\u3044!" : "\u6557\u5317 \u2014 \u3082\u3046\u4E00\u56DE!";
      if (winnerName) winnerName.textContent = won ? `${player.character.name_jp} ${player.character.name}` : `${this.battle.cpu.character.name_jp} ${this.battle.cpu.character.name}`;
      if (art) {
        const winner = won ? player.character : this.battle.cpu.character;
        art.innerHTML = `<img src="${getCharacterPortraitUrl(winner)}" alt="${winner.name}">`;
        art.style.background = `linear-gradient(135deg, ${ELEMENT_COLORS[winner.element]}, ${winner.appearance.accent})`;
      }
      let newStampName = "";
      if (won) {
        if (this.unlockStamp("daruma")) newStampName = "\u9054\u78E8 Daruma";
        if (this.progress.longestStreak >= 3 && this.unlockStamp("torii")) newStampName = newStampName || "\u9CE5\u5C45 Torii";
        if (this.progress.battlesWon >= 3 && this.unlockStamp("katana")) newStampName = newStampName || "\u5200 Katana";
        if (this.progress.totalXp >= 500 && this.unlockStamp("maneki")) newStampName = newStampName || "\u62DB\u304D\u732B Maneki";
        if (this.progress.partnerId && this.unlockStamp("kitsune")) newStampName = newStampName || "\u72D0 Kitsune";
        if (this.activeCampaignLevel && this.unlockStamp("fuji")) newStampName = newStampName || "\u5BCC\u58EB Fuji";
        if (this.activeJlptTier && this.unlockStamp("sakura")) newStampName = newStampName || "\u685C Sakura";
        if (this.progress.level >= 5 && this.unlockStamp("shogun")) newStampName = newStampName || "\u5C06\u8ECD Shogun";
      }
      const yonkomaEl = $("victory-yonkoma");
      if (yonkomaEl) {
        const parryUsed = this.battle.battleLog.some((l) => l.action.includes("Perfect Parry"));
        const bestWord = this.learnedWordsInBattle[this.learnedWordsInBattle.length - 1] || "\u65E5\u672C\u8A9E";
        const finisherTag = this.finisherTriggered ? "Finish! \u{1F4A5}" : won ? "Victory! \u{1F3C6}" : "Retry! \u{1F525}";
        yonkomaEl.innerHTML = `
        <div class="yonkoma-panel"><span class="yonkoma-panel__num">${this.tr("vic.panel1")}</span><span class="yonkoma-panel__icon">\u{1F916}</span><span class="yonkoma-panel__text">${player.character.name} vs ${this.battle.cpu.character.name}</span></div>
        <div class="yonkoma-panel"><span class="yonkoma-panel__num">${this.tr("vic.panel2")}</span><span class="yonkoma-panel__icon">${parryUsed ? "\u{1F6E1}\uFE0F" : "\u26A1"}</span><span class="yonkoma-panel__text">${parryUsed ? "Perfect Parry \u5B8C\u74A7!" : `Combo x${this.progress.longestStreak}`}</span></div>
        <div class="yonkoma-panel"><span class="yonkoma-panel__num">${this.tr("vic.panel3")}</span><span class="yonkoma-panel__icon">\u{1F4D6}</span><span class="yonkoma-panel__text">${bestWord}</span></div>
        <div class="yonkoma-panel"><span class="yonkoma-panel__num">${this.tr("vic.panel4")}</span><span class="yonkoma-panel__icon">${won ? "\u{1F4AE}" : "\u{1F4AA}"}</span><span class="yonkoma-panel__text">${newStampName || finisherTag}</span></div>
      `;
      }
      if (this.activeJlptTier) {
        const rec = this.jlptRecords[this.activeJlptTier];
        if (won) rec.passed = true;
        rec.bestScore = Math.max(rec.bestScore, this.jlptScore || correctQ * 100);
        rec.bestAccuracy = Math.max(rec.bestAccuracy, acc);
        rec.bestStreak = Math.max(rec.bestStreak, this.progress.longestStreak);
        this.saveJlptRecords();
        this.apiFetch("/api/jlpt-records", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ lang: this.studyLang, records: this.jlptRecords })
        }).catch(() => {
        });
      }
      const jftScaled = Math.round(acc / 100 * 250);
      if (stats) {
        stats.innerHTML = `
        <div class="victory__stat"><div class="victory__stat-value">${this.activeJlptTier && this.jlptMockTestMode ? `${jftScaled}/250` : `${acc}%`}</div><div class="victory__stat-label">${this.activeJlptTier && this.jlptMockTestMode ? jftScaled >= 200 ? this.tr("vic.mockPass") : this.tr("vic.mockScale") : this.tr("vic.acc")}</div><div class="victory__stat-label-jp">\u6B63\u78BA\u7387</div></div>
        <div class="victory__stat"><div class="victory__stat-value">x${this.progress.longestStreak}</div><div class="victory__stat-label">${this.tr("vic.bestCombo")}</div><div class="victory__stat-label-jp">\u6700\u5927\u9023\u6483</div></div>
        <div class="victory__stat"><div class="victory__stat-value">${correctQ}/${totalQ}</div><div class="victory__stat-label">${this.tr("vic.correctCount")}</div><div class="victory__stat-label-jp">\u4EFB\u52D9\u9054\u6210</div></div>
        <div class="victory__stat"><div class="victory__stat-value">LV.${this.progress.level}</div><div class="victory__stat-label">${this.tr("vic.rank")}</div><div class="victory__stat-label-jp">\u6226\u58EB\u30E9\u30F3\u30AF</div></div>
      `;
      }
      if (learned) {
        const unique = Array.from(new Set(this.learnedWordsInBattle)).slice(0, 10);
        learned.innerHTML = unique.length > 0 ? unique.map((w) => `<span class="victory__learned-item">${escapeHtml(w)}</span>`).join("") : '<span class="victory__learned-item">Keep practicing! \u9811\u5F35\u3063\u3066!</span>';
      }
      if (this.activeCampaignLevel && won) {
        const lvNum = this.activeCampaignLevel.level;
        if (!this.campaignCleared.includes(lvNum)) {
          this.campaignCleared.push(lvNum);
          this.campaignCleared.sort((a, b) => a - b);
          this.saveCampaignCleared();
        }
        this.addXp(this.activeCampaignLevel.xp_reward);
        this.apiFetch("/api/campaign/clear", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            lang: this.studyLang,
            level: lvNum,
            xp_reward: this.activeCampaignLevel.xp_reward
          })
        }).catch(() => {
        });
      }
      if (rematchBtn) {
        const hasNextCampaign = this.activeCampaignLevel && won && this.activeCampaignLevel.level < (this.data.campaignLevels?.length || 60);
        rematchBtn.textContent = hasNextCampaign ? `${this.tr("vic.nextLevel")} (LV.${this.activeCampaignLevel.level + 1})` : this.isStoryMode && won && this.storyStage < this.storyBossIds.length - 1 ? this.tr("vic.nextLevel") : this.tr("vic.rematch");
      }
      this.switchScreen("VICTORY");
    }
    // ---------------------------------------------------------------------------
    // Dojo (Study Flashcards & Weak Queue)
    // ---------------------------------------------------------------------------
    renderDojo() {
      const isJa = this.studyLang === "ja";
      const meta = getStudyLanguageMeta(this.studyLang);
      const examShort = this.getExamShortName();
      const dojoTitle = document.querySelector("#screen-dojo .screen-header__title");
      const dojoSub = document.querySelector("#screen-dojo .screen-header__subtitle");
      if (dojoTitle) dojoTitle.textContent = isJa ? this.tr("dojo.title") : `DOJO ${meta.native.toUpperCase()}`;
      if (dojoSub) dojoSub.textContent = isJa ? this.tr("dojo.subtitle") : `${meta.examStandard} \u2014 Flashcard & Latihan Menulis`;
      if (!isJa && this.dojoSubMode === "radical") {
        this.dojoSubMode = "card";
      }
      const radModeBtn = document.querySelector('[data-dmode="radical"]');
      if (radModeBtn) radModeBtn.style.display = isJa ? "" : "none";
      const tabsEl = $("dojo-tabs");
      if (tabsEl) {
        if (!isJa) {
          const cats = [
            { id: "all", label: `Semua (${meta.sampleChar})`, sub: examShort },
            { id: "script", label: "Aksara / Dasar", sub: "Script" },
            { id: "vocab", label: "Kosakata", sub: "Vocabulary" },
            { id: "grammar", label: "Tata Bahasa", sub: "Grammar" },
            { id: "reading", label: "Bacaan & Ujian", sub: "Reading" }
          ];
          tabsEl.innerHTML = "";
          cats.forEach((c) => {
            const btn = document.createElement("button");
            btn.className = "dojo__tab" + (this.nonJaDojoCat === c.id ? " active" : "");
            btn.innerHTML = `${c.label}<span class="dojo__tab-jp">${c.sub}</span>`;
            btn.addEventListener("click", () => {
              this.nonJaDojoCat = c.id;
              this.dojoCardIndex = 0;
              this.dojoFlipped = false;
              this.renderDojo();
            });
            tabsEl.appendChild(btn);
          });
        } else {
          const cats = [
            { id: "hiragana", en: "Hiragana", jp: "\u3072\u3089\u304C\u306A" },
            { id: "katakana", en: "Katakana", jp: "\u30AB\u30BF\u30AB\u30CA" },
            { id: "vocabulary", en: "Vocabulary", jp: "\u8A9E\u5F59" },
            { id: "kanji", en: "Kanji", jp: "\u6F22\u5B57" },
            { id: "grammar", en: "Grammar", jp: "\u6587\u6CD5" },
            { id: "radicals", en: "Radikal & On/Kun", jp: "\u90E8\u9996\u30FB\u97F3\u8A13" }
          ];
          tabsEl.innerHTML = "";
          cats.forEach((c) => {
            const btn = document.createElement("button");
            btn.className = "dojo__tab" + (this.dojo.category === c.id ? " active" : "");
            btn.innerHTML = `${c.en}<span class="dojo__tab-jp">${c.jp}</span>`;
            btn.addEventListener("click", () => {
              this.dojo.category = c.id;
              this.dojoCardIndex = 0;
              this.dojoFlipped = false;
              this.renderDojo();
            });
            tabsEl.appendChild(btn);
          });
        }
      }
      this.renderDojoSubMode();
      this.renderDojoSidebar();
    }
    renderDojoSubMode() {
      document.querySelectorAll("[data-dmode]").forEach((btn) => {
        btn.classList.toggle("active", btn.dataset.dmode === this.dojoSubMode);
      });
      const cardPanel = $("dojo-card-panel");
      const kakitoriPanel = $("dojo-kakitori-panel");
      const radicalPanel = $("dojo-radical-panel");
      if (cardPanel) cardPanel.style.display = this.dojoSubMode === "card" ? "flex" : "none";
      if (kakitoriPanel) kakitoriPanel.style.display = this.dojoSubMode === "kakitori" ? "flex" : "none";
      if (radicalPanel) radicalPanel.style.display = this.dojoSubMode === "radical" ? "flex" : "none";
      if (this.dojoSubMode === "kakitori") {
        this.renderKakitoriPanel();
      } else if (this.dojoSubMode === "radical") {
        this.renderRadicalPanel();
      } else {
        this.renderDojoCard();
      }
    }
    renderKakitoriPanel() {
      const cat = this.dojo.category;
      const labelEl = $("kakitori-label");
      const guideEl = $("kakitori-guide");
      const hintEl = $("kakitori-hint");
      const canvas = $("kakitori-canvas");
      if (!canvas) return;
      const ctx = canvas.getContext("2d");
      if (ctx) ctx.clearRect(0, 0, canvas.width, canvas.height);
      let char = "\u3042";
      let sub = "Hiragana a";
      let hint = "Tulis mengikuti garis bantu kotak";
      if (this.studyLang !== "ja") {
        const pool = MULTILANG_BANKS[this.studyLang];
        const item = pool[this.dojoCardIndex % pool.length];
        char = Array.from(item.speakText)[0] || item.prompt.slice(0, 2);
        sub = `${item.prompt.slice(0, 18)} (${item.examTag})`;
        hint = `${item.reading} \u2022 ${pickMeaning(this.lang, item.meaning_id, item.meaning_en)}`;
      } else if (cat === "hiragana" || cat === "katakana") {
        const pool = this.data[cat];
        const item = pool[this.dojoCardIndex % pool.length];
        char = item.char;
        sub = `${item.char} (${item.romaji})`;
        hint = item.mnemonic || `${cat.toUpperCase()} \u2014 ${item.row.toUpperCase()}`;
      } else {
        const pool = this.data.kanji;
        const item = pool[this.dojoCardIndex % pool.length];
        char = item.kanji;
        sub = `${item.kanji} (${item.meaning_id})`;
        hint = `${item.strokes} goresan \u2022 \u97F3: ${item.onyomi || "-"} | \u8A13: ${item.kunyomi || "-"}`;
      }
      if (labelEl) labelEl.textContent = sub;
      if (guideEl) guideEl.textContent = char;
      if (hintEl) hintEl.textContent = hint;
      if (!this.kakitoriBound) {
        this.kakitoriBound = true;
        let drawing = false;
        const drawAt = (e) => {
          const rect = canvas.getBoundingClientRect();
          const x = (e.clientX - rect.left) / rect.width * canvas.width;
          const y = (e.clientY - rect.top) / rect.height * canvas.height;
          const c2 = canvas.getContext("2d");
          if (!c2) return;
          c2.lineCap = "round";
          c2.lineJoin = "round";
          c2.lineWidth = 10;
          c2.strokeStyle = "#2A2438";
          c2.lineTo(x, y);
          c2.stroke();
        };
        canvas.addEventListener("pointerdown", (e) => {
          drawing = true;
          canvas.setPointerCapture(e.pointerId);
          const rect = canvas.getBoundingClientRect();
          const c2 = canvas.getContext("2d");
          if (c2) {
            c2.beginPath();
            c2.moveTo((e.clientX - rect.left) / rect.width * canvas.width, (e.clientY - rect.top) / rect.height * canvas.height);
          }
        });
        canvas.addEventListener("pointermove", (e) => {
          if (drawing) drawAt(e);
        });
        canvas.addEventListener("pointerup", () => {
          drawing = false;
        });
        canvas.addEventListener("pointercancel", () => {
          drawing = false;
        });
      }
    }
    renderRadicalPanel() {
      const panel = $("dojo-radical-panel");
      if (!panel) return;
      const p = RADICAL_BUILD_PUZZLES[this.radicalPuzzleIdx % RADICAL_BUILD_PUZZLES.length];
      const pool = [...p.radicals, ...p.distractors.slice(0, 4)].sort((a, b) => a.localeCompare(b));
      const solved = this.radicalChecked && this.radicalPicked.length === p.radicals.length && this.radicalPicked.slice().sort().join("|") === p.radicals.slice().sort().join("|");
      panel.innerHTML = `
      <div style="font-weight:800;font-size:0.86rem;">\u{1F9E9} Rakit Radikal \u2192 Kanji Target</div>
      <div style="font-size:0.82rem;color:var(--ink-soft);">Arti: <strong>${p.meaningId}</strong> (${p.reading})</div>
      <div class="radical-slots">
        <div class="radical-slot">${this.radicalPicked[0] || "?"}</div>
        <span>+</span>
        <div class="radical-slot">${this.radicalPicked[1] || "?"}</div>
        <span>=</span>
        <div class="radical-slot" style="background:var(--gold-soft);border-style:solid;">${solved ? p.kanji : "\uFF1F"}</div>
      </div>
      <div class="radical-pool">
        ${pool.map((r) => `<button type="button" class="radical-chip" data-rpick="${r}" ${this.radicalChecked ? "disabled" : ""}>${r}</button>`).join("")}
      </div>
      <div style="display:flex;gap:8px;justify-content:center;">
        <button type="button" class="flashcard__nav-btn" id="btn-rad-clear">Reset</button>
        <button type="button" class="flashcard__nav-btn" id="btn-rad-speak">\u{1F50A}</button>
        <button type="button" class="flashcard__nav-btn" id="btn-rad-next">Berikutnya \u2192</button>
      </div>
      ${this.radicalChecked ? `<div style="font-size:0.8rem;font-weight:700;padding:6px 10px;border-radius:10px;background:${solved ? "var(--mint-soft)" : "var(--coral-soft)"};">
              ${solved ? `\u2705 Benar! ${p.radicals.join(" + ")} = ${p.kanji} (+15 XP)` : `\u274C Kurang tepat! Gabungan benar: ${p.radicals.join(" + ")} = ${p.kanji}`}
            </div>` : `<div style="font-size:0.74rem;color:var(--ink-soft);">Pilih 2 komponen radikal di atas (${this.radicalPuzzleIdx + 1}/${RADICAL_BUILD_PUZZLES.length})</div>`}`;
      panel.querySelectorAll("[data-rpick]").forEach((btn) => {
        btn.addEventListener("click", () => {
          const val = btn.dataset.rpick;
          if (!val || this.radicalChecked) return;
          this.audio.playSFX("keycap_thock");
          this.radicalPicked.push(val);
          if (this.radicalPicked.length >= 2) {
            this.radicalChecked = true;
            const ok = this.radicalPicked.slice().sort().join("|") === p.radicals.slice().sort().join("|");
            if (ok) {
              this.addXp(15);
              this.audio.playSFX("quiz_correct");
              this.quiz.speakJapanese(p.kanji);
            } else {
              this.audio.playSFX("quiz_wrong");
            }
          }
          this.renderRadicalPanel();
        });
      });
      $("btn-rad-clear")?.addEventListener("click", () => {
        this.radicalPicked = [];
        this.radicalChecked = false;
        this.renderRadicalPanel();
      });
      $("btn-rad-speak")?.addEventListener("click", () => this.quiz.speakJapanese(p.kanji));
      $("btn-rad-next")?.addEventListener("click", () => {
        this.radicalPuzzleIdx = (this.radicalPuzzleIdx + 1) % RADICAL_BUILD_PUZZLES.length;
        this.radicalPicked = [];
        this.radicalChecked = false;
        this.renderRadicalPanel();
      });
    }
    openMechaZukan() {
      const modal = $("zukan-modal");
      if (!modal) return;
      modal.style.display = "flex";
      const filtersEl = $("zukan-filters");
      if (filtersEl) {
        const els = [
          { id: "all", label: `All (${this.data.characters.length})` },
          { id: "light", label: "\u2728" },
          { id: "fire", label: "\u{1F525}" },
          { id: "water", label: "\u{1F4A7}" },
          { id: "wind", label: "\u{1F32A}\uFE0F" },
          { id: "lightning", label: "\u26A1" },
          { id: "ice", label: "\u2744\uFE0F" },
          { id: "earth", label: "\u{1F33F}" },
          { id: "dark", label: "\u{1F311}" }
        ];
        filtersEl.innerHTML = "";
        els.forEach((e) => {
          const b = document.createElement("button");
          b.type = "button";
          b.className = "char-filter-pill" + (this.zukanFilter === e.id ? " active" : "");
          b.textContent = e.label;
          b.addEventListener("click", () => {
            this.zukanFilter = e.id;
            this.openMechaZukan();
          });
          filtersEl.appendChild(b);
        });
      }
      this.renderMechaZukanBody();
    }
    renderMechaZukanBody() {
      const grid = $("zukan-grid");
      if (!grid) return;
      renderMechaZukanCatalog(
        grid,
        this.data.characters,
        this.zukanFilter,
        this.zukanQuery,
        [],
        (text) => this.quiz.speakJapanese(text, 0.9),
        (idx) => {
          this.selectGridIndex(idx);
          const modal = $("zukan-modal");
          if (modal) modal.style.display = "none";
          this.showToast(`${this.data.characters[idx].name} (${this.data.characters[idx].name_jp})`, "\u{1F916}");
        },
        this.lang
      );
    }
    renderDojoCard() {
      $("dojo-flashcard")?.classList.toggle("flipped", this.dojoFlipped);
      const front = $("dojo-card-char");
      const reading = $("dojo-card-reading");
      const romaji = $("dojo-card-romaji");
      const meaning = $("dojo-card-meaning");
      const counter = $("dojo-card-counter");
      const dojoSubsEl = $("dojo-multi-subs");
      const cat = this.dojo.category;
      if (this.studyLang !== "ja") {
        const pool2 = this.getNonJaDojoPool();
        const idx2 = this.dojoCardIndex % pool2.length;
        const item = pool2[idx2];
        if (front) {
          front.textContent = item.prompt;
          front.style.fontSize = item.prompt.length > 16 ? "1.35rem" : item.prompt.length > 8 ? "1.9rem" : "3.2rem";
        }
        if (reading) reading.textContent = `${item.examTag} \u2022 ${item.section.toUpperCase()}`;
        if (romaji) romaji.textContent = item.reading;
        if (meaning) meaning.textContent = `${pickMeaning(this.lang, item.meaning_id, item.meaning_en)} \u2014 ${item.explanation}`;
        if (counter) counter.textContent = `${idx2 + 1} / ${pool2.length}`;
        this.renderMultiSubsBar(dojoSubsEl, {
          native: item.example || item.prompt,
          phonetic: item.reading,
          primary: `ID: ${item.meaning_id}`,
          secondary: `EN: ${item.meaning_en}`
        });
        return;
      }
      const pool = cat === "radicals" ? this.data.kanji : this.data[cat];
      if (!pool.length) return;
      const idx = this.dojoCardIndex % pool.length;
      if (cat === "hiragana" || cat === "katakana") {
        const item = this.data[cat][idx];
        if (front) {
          front.textContent = item.char;
          front.style.fontSize = "7rem";
        }
        if (reading) reading.textContent = item.row.toUpperCase();
        if (romaji) romaji.textContent = item.romaji;
        if (meaning) meaning.textContent = item.mnemonic || `${cat.toUpperCase()} (${item.type})`;
        this.renderMultiSubsBar(dojoSubsEl, {
          native: item.char,
          phonetic: item.romaji,
          primary: item.mnemonic || `${cat.toUpperCase()} ${item.row.toUpperCase()}`
        });
      } else if (cat === "vocabulary") {
        const item = this.data.vocabulary[idx];
        if (front) {
          front.textContent = item.word;
          front.style.fontSize = item.word.length > 4 ? "2.8rem" : "4.5rem";
        }
        if (reading) reading.textContent = item.reading;
        if (romaji) romaji.textContent = item.romaji;
        if (meaning) meaning.textContent = `${item.meaning_id} / ${item.meaning_en}`;
        this.renderMultiSubsBar(dojoSubsEl, {
          native: item.example || item.word,
          phonetic: `${item.reading} (${item.romaji})`,
          primary: `ID: ${item.meaning_id}`,
          secondary: `EN: ${item.meaning_en}`
        });
      } else if (cat === "radicals") {
        const item = this.data.kanji[idx];
        if (front) {
          front.textContent = item.kanji;
          front.style.fontSize = "6.5rem";
        }
        const radStr = item.radicals?.length ? item.radicals.join(" + ") : `${item.strokes} strokes`;
        if (reading) reading.textContent = `\u90E8\u9996 Radikal: ${radStr}`;
        if (romaji) romaji.textContent = `\u97F3 ${item.onyomi || "-"} | \u8A13 ${item.kunyomi || "-"}`;
        if (meaning) meaning.textContent = `Jukugo: ${item.words?.slice(0, 3).join(", ") || item.meaning_id}`;
        this.renderMultiSubsBar(dojoSubsEl, {
          native: radStr,
          phonetic: `${item.onyomi || "-"} / ${item.kunyomi || "-"}`,
          primary: `ID: ${item.meaning_id}`,
          secondary: `EN: ${item.meaning}`
        });
      } else if (cat === "kanji") {
        const item = this.data.kanji[idx];
        if (front) {
          front.textContent = item.kanji;
          front.style.fontSize = "7rem";
        }
        if (reading) reading.textContent = `\u97F3: ${item.onyomi || "-"} | \u8A13: ${item.kunyomi || "-"}`;
        if (romaji) romaji.textContent = `${item.strokes} strokes \u2022 ${item.jlpt}`;
        if (meaning) meaning.textContent = `${item.meaning_id} / ${item.meaning}`;
        this.renderMultiSubsBar(dojoSubsEl, {
          native: item.kanji,
          phonetic: `\u97F3 ${item.onyomi || "-"} | \u8A13 ${item.kunyomi || "-"}`,
          primary: `ID: ${item.meaning_id}`,
          secondary: `EN: ${item.meaning}`
        });
      } else {
        const item = this.data.grammar[idx];
        if (front) {
          front.textContent = item.pattern;
          front.style.fontSize = "2.4rem";
        }
        if (reading) reading.textContent = item.example;
        if (romaji) romaji.textContent = item.example_reading;
        if (meaning) meaning.textContent = `${item.meaning_id} \u2014 "${item.example_en}"`;
        this.renderMultiSubsBar(dojoSubsEl, {
          native: item.example,
          phonetic: item.example_reading,
          primary: `ID: ${item.meaning_id}`,
          secondary: `EN: ${item.meaning}`
        });
      }
      if (counter) counter.textContent = `${idx + 1} / ${pool.length}`;
    }
    renderDojoSidebar() {
      const bars = $("dojo-progress-bars");
      const isJa = this.studyLang === "ja";
      if (bars) {
        if (!isJa) {
          const bank = this.getActiveMultiBank();
          const stats = this.progress.quizStats || {};
          const secDefs = [
            { sec: "script", label: "Aksara / Dasar" },
            { sec: "vocab", label: "Vocabulary" },
            { sec: "grammar", label: "Grammar" },
            { sec: "reading", label: "Reading & Exam" }
          ];
          bars.innerHTML = secDefs.map((d) => {
            const entries = bank.filter((e) => e.section === d.sec);
            const total = entries.length;
            const mastered = entries.filter((e) => {
              const st = stats[`ml_${this.studyLang}:${e.id}`] || stats[`vocab:${e.id}`] || stats[e.id];
              return Boolean(st && st.timesCorrect >= 1);
            }).length;
            const pct = total ? Math.round(mastered / total * 100) : 0;
            return `
              <div class="dojo__progress-row">
                <div class="dojo__progress-label"><span>${d.label}</span><span>${mastered}/${total} (${pct}%)</span></div>
                <div class="dojo__progress-bar"><div class="dojo__progress-fill" style="width:${pct}%"></div></div>
              </div>`;
          }).join("");
        } else {
          const list = [
            { name: "Hiragana", p: this.progress.hiraganaProgress },
            { name: "Katakana", p: this.progress.katakanaProgress },
            { name: "Vocabulary", p: this.progress.vocabProgress },
            { name: "Kanji", p: this.progress.kanjiProgress },
            { name: "Grammar", p: this.progress.grammarProgress }
          ];
          bars.innerHTML = list.map((item) => {
            const pct = item.p.total ? Math.round(item.p.mastered / item.p.total * 100) : 0;
            return `
              <div class="dojo__progress-row">
                <div class="dojo__progress-label"><span>${item.name}</span><span>${item.p.mastered}/${item.p.total} (${pct}%)</span></div>
                <div class="dojo__progress-bar"><div class="dojo__progress-fill" style="width:${pct}%"></div></div>
              </div>`;
          }).join("");
        }
      }
      const queue = $("dojo-queue-list");
      if (queue) {
        const weakCat = !isJa ? `ml_${this.studyLang}` : this.dojo.category === "radicals" ? "kanji" : this.dojo.category;
        const weak = this.quiz.getWeakItems(weakCat, 6);
        queue.innerHTML = weak.length > 0 ? weak.map(
          (w) => `
            <div class="dojo__queue-item">
              <span class="dojo__queue-item__char">${w.char}</span>
              <span class="dojo__queue-item__info">${w.info}</span>
              <span class="dojo__queue-item__weakness">${w.accuracy}%</span>
            </div>`
        ).join("") : '<div style="font-size:0.8rem;color:var(--text-muted);">No weak items yet! Try Practice Quiz below.</div>';
      }
    }
    // ---------------------------------------------------------------------------
    // Progress Screen
    // ---------------------------------------------------------------------------
    renderProgressScreen() {
      const lvlBadge = $("progress-level-badge");
      const lvlTitle = $("progress-level-title");
      const xpFill = $("progress-xp-fill");
      const xpText = $("progress-xp-text");
      if (lvlBadge) lvlBadge.textContent = `${this.progress.level}`;
      if (lvlTitle) {
        const rank = this.progress.level >= 10 ? "Master Shogun \u5C06\u8ECD" : this.progress.level >= 5 ? "Skilled Samurai \u4F8D" : "Apprentice Ninja \u5FCD\u8005";
        lvlTitle.innerHTML = `${rank} <span class="progress__level-title-jp">Total XP: ${this.progress.totalXp}</span>`;
      }
      if (xpFill) xpFill.style.width = `${Math.min(100, this.progress.xp / this.progress.xpToNext * 100)}%`;
      if (xpText) xpText.textContent = `${this.progress.xp} / ${this.progress.xpToNext} XP to Level ${this.progress.level + 1}`;
      const catsEl = $("progress-categories");
      const isJa = this.studyLang === "ja";
      const meta = getStudyLanguageMeta(this.studyLang);
      const examShort = this.getExamShortName();
      if (catsEl) {
        if (!isJa) {
          const bank = this.getActiveMultiBank();
          const stats = this.progress.quizStats || {};
          const defs = [
            { sec: "script", label: "Aksara / Dasar", color: "#EF4444" },
            { sec: "vocab", label: "Vocabulary", color: "#84CC16" },
            { sec: "grammar", label: "Grammar", color: "#7C3AED" },
            { sec: "reading", label: "Reading & Exam", color: "#3B82F6" }
          ];
          catsEl.innerHTML = defs.map((d) => {
            const entries = bank.filter((e) => e.section === d.sec);
            const total = entries.length;
            let mastered = 0;
            let seen = 0;
            let correct = 0;
            for (const e of entries) {
              const st = stats[`ml_${this.studyLang}:${e.id}`] || stats[e.id];
              if (st) {
                seen += st.timesSeen;
                correct += st.timesCorrect;
                if (st.timesCorrect >= 1) mastered += 1;
              }
            }
            const pct = total ? Math.round(mastered / total * 100) : 0;
            const acc = seen ? Math.round(correct / seen * 100) : 0;
            return `
              <div class="progress__category-card">
                <div class="circular-progress">
                  <div class="circular-progress__ring" style="--ring-color:${d.color};--ring-pct:${pct}"></div>
                  <span class="circular-progress__value">${pct}%</span>
                </div>
                <div class="progress__category-name">${d.label}</div>
                <div class="progress__category-name-jp">${meta.native} \u2022 ${examShort}</div>
                <div class="progress__category-detail">Mastered: ${mastered}/${total} \u2022 Acc: ${acc}%</div>
              </div>`;
          }).join("");
        } else {
          const items = [
            { en: "Hiragana", jp: "\u3072\u3089\u304C\u306A", color: "#EF4444", p: this.progress.hiraganaProgress },
            { en: "Katakana", jp: "\u30AB\u30BF\u30AB\u30CA", color: "#3B82F6", p: this.progress.katakanaProgress },
            { en: "Vocabulary", jp: "\u8A9E\u5F59", color: "#84CC16", p: this.progress.vocabProgress },
            { en: "Kanji", jp: "\u6F22\u5B57", color: "#EAB308", p: this.progress.kanjiProgress },
            { en: "Grammar", jp: "\u6587\u6CD5", color: "#7C3AED", p: this.progress.grammarProgress }
          ];
          catsEl.innerHTML = items.map((it) => {
            const pct = it.p.total ? Math.round(it.p.mastered / it.p.total * 100) : 0;
            return `
              <div class="progress__category-card">
                <div class="circular-progress">
                  <div class="circular-progress__ring" style="--ring-color:${it.color};--ring-pct:${pct}"></div>
                  <span class="circular-progress__value">${pct}%</span>
                </div>
                <div class="progress__category-name">${it.en}</div>
                <div class="progress__category-name-jp">${it.jp}</div>
                <div class="progress__category-detail">Mastered: ${it.p.mastered}/${it.p.total} \u2022 Acc: ${it.p.accuracy}%</div>
              </div>`;
          }).join("");
        }
      }
      const actEl = $("progress-activity-log");
      if (actEl) {
        actEl.innerHTML = this.activityLog.length > 0 ? this.activityLog.map((a) => `<div class="activity-log__entry"><span class="activity-log__icon">${a.icon}</span><span>${a.text}</span><span class="activity-log__time">${a.time}</span></div>`).join("") : '<div class="activity-log__entry"><span>No recent battles yet. Enter Free Battle or Story Mode!</span></div>';
      }
      const radarEl = $("progress-weakness-radar");
      if (radarEl) {
        const weakStats = Object.values(this.progress.quizStats || {}).filter((st) => st.timesSeen > 0 && st.timesCorrect < st.timesSeen).sort((a, b) => a.easeFactor - b.easeFactor || b.timesSeen - b.timesCorrect - (a.timesSeen - a.timesCorrect)).slice(0, 5);
        const favCount = (this.progress.bookmarks || []).length;
        const mistakeCount = (this.progress.mistakes || []).length;
        const rows = [];
        rows.push(
          `<div class="activity-log__entry"><span class="activity-log__icon">\u2B50</span><span>Bookmark Glosarium Tersimpan: <strong>${favCount}</strong> \u2022 Catatan Salah: <strong>${mistakeCount}</strong></span><span class="activity-log__time">PRIVATE</span></div>`
        );
        if (weakStats.length === 0) {
          rows.push(
            '<div class="activity-log__entry"><span class="activity-log__icon">\u2705</span><span>Belum ada titik lemah kritis! Terus selesaikan quiz atau tandai favorit di Glosarium.</span></div>'
          );
        } else {
          for (const ws of weakStats) {
            const wrong = ws.timesSeen - ws.timesCorrect;
            const acc = Math.round(ws.timesCorrect / ws.timesSeen * 100);
            rows.push(
              `<div class="activity-log__entry"><span class="activity-log__icon">\u26A0\uFE0F</span><span><strong>${ws.questionId}</strong> \u2014 Benar ${ws.timesCorrect} / Salah ${wrong} (Akurasi ${acc}%)</span><span class="activity-log__time">EF ${ws.easeFactor.toFixed(1)}</span></div>`
            );
          }
        }
        radarEl.innerHTML = rows.join("");
      }
      const goshuinEl = $("goshuin-grid");
      if (goshuinEl) {
        const stamps = [
          { id: "daruma", seal: "\u9054\u78E8", title: "Menang Pertama" },
          { id: "torii", seal: "\u9CE5\u5C45", title: "Kombo x3" },
          { id: "maneki", seal: "\u62DB\u732B", title: "500+ XP" },
          { id: "fuji", seal: "\u5BCC\u58EB", title: "Clear Stage" },
          { id: "kitsune", seal: "\u72D0\u795E", title: "Menang Tag-Team" },
          { id: "katana", seal: "\u771F\u5263", title: "3 Kemenangan" },
          { id: "sakura", seal: "\u685C\u5370", title: "Lulus JLPT" },
          { id: "shogun", seal: "\u5C06\u8ECD", title: "Rank LV.5+" }
        ];
        const unlocked = new Set(this.progress.unlockedStamps || []);
        goshuinEl.innerHTML = stamps.map(
          (st) => `
          <div class="goshuin-stamp ${unlocked.has(st.id) ? "" : "locked"}">
            <div class="goshuin-stamp__seal">${st.seal}</div>
            <div class="goshuin-stamp__title">${st.title}</div>
          </div>`
        ).join("");
      }
      const achEl = $("achievement-grid");
      if (achEl) {
        const jlptBadges = ["N5", "N4", "N3", "N2", "N1"].map((tier, idx) => {
          const rec = this.jlptRecords[tier];
          const label = this.studyLang === "ja" ? `JLPT ${tier}` : `${this.getExamShortName()} Lv.${idx + 1}`;
          const icon = this.studyLang === "ja" ? tier : `Lv.${idx + 1}`;
          return `
            <div class="achievement-badge ${rec.passed ? "" : "locked"}" title="Pass ${label} Boss">
              <div class="achievement-badge__icon">${icon}</div>
              <div class="achievement-badge__name">${label} ${rec.passed ? "\u2713" : ""}</div>
            </div>`;
        }).join("");
        achEl.innerHTML = jlptBadges + this.progress.achievements.map(
          (a) => `
        <div class="achievement-badge ${a.unlockedAt ? "" : "locked"}" title="${a.description}">
          <div class="achievement-badge__icon">${a.icon}</div>
          <div class="achievement-badge__name">${a.name}</div>
        </div>`
        ).join("");
      }
      const winsEl = $("record-wins");
      const lossesEl = $("record-losses");
      const accEl = $("record-acc");
      if (winsEl) winsEl.textContent = `${this.progress.battlesWon}`;
      if (lossesEl) lossesEl.textContent = `${this.progress.battlesLost}`;
      const totAcc = this.progress.totalQuizAnswered > 0 ? Math.round(this.progress.totalQuizCorrect / this.progress.totalQuizAnswered * 100) : 0;
      if (accEl) accEl.textContent = `${totAcc}%`;
      this.renderProgressSrsAndLeaderboard();
    }
    renderProgressSrsAndLeaderboard() {
      const srsEl = $("progress-srs-queue");
      if (srsEl) {
        const localDue = this.getDueSrsStats();
        srsEl.innerHTML = localDue.length > 0 ? localDue.slice(0, 8).map((st) => {
          const [, key] = st.questionId.split(":", 2);
          const acc = st.timesSeen > 0 ? Math.round(st.timesCorrect / st.timesSeen * 100) : 0;
          return `<div class="activity-log__entry"><span class="activity-log__icon">\u{1F514}</span><span><strong class="font-jp">${escapeHtml(key || st.questionId)}</strong> (${escapeHtml(st.questionId.split(":")[0])})</span><span class="activity-log__time">EF ${st.easeFactor.toFixed(1)} \u2022 ${acc}%</span></div>`;
        }).join("") : '<div class="activity-log__entry"><span>Belum ada kartu SM-2 jatuh tempo saat ini!</span></div>';
      }
      const lbEl = $("progress-leaderboard");
      if (lbEl) {
        if (!this.hasValidPlayerSession() || this.authSession?.token.startsWith("local_")) {
          lbEl.innerHTML = `<div class="activity-log__entry"><span>\u{1F512} Vault lokal terisolasi (${escapeHtml(this.getPlayerName() || "-")})</span></div>`;
          return;
        }
        lbEl.innerHTML = '<div class="activity-log__entry"><span>Memeriksa isolasi vault pribadi...</span></div>';
        const player = escapeHtml(this.getPlayerName());
        this.apiFetch("/api/leaderboard").then((r) => r.ok ? r.json() : null).then((data) => {
          const rows = data?.leaderboard || [];
          const me = rows[0];
          if (!me) {
            lbEl.innerHTML = `<div class="activity-log__entry"><span class="activity-log__icon">\u{1F512}</span><span><strong>${player}</strong> (Vault Lokal Privat) \u2014 LV.${this.progress.level}</span><span class="activity-log__time">${this.progress.totalXp.toLocaleString("id-ID")} XP</span></div>`;
            return;
          }
          lbEl.innerHTML = `<div class="activity-log__entry"><span class="activity-log__icon">\u{1F512}</span><span><strong>${escapeHtml(me.name)}</strong> \u2022 Vault Terisolasi Privat (LV.${me.level}, ${me.wins}W)</span><span class="activity-log__time">${me.total_xp.toLocaleString("id-ID")} XP</span></div>`;
        }).catch(() => {
          lbEl.innerHTML = `<div class="activity-log__entry"><span class="activity-log__icon">\u{1F512}</span><span>Vault Offline Privat \u2014 <strong>${player}</strong> (LV.${this.progress.level})</span><span class="activity-log__time">${this.progress.totalXp.toLocaleString("id-ID")} XP</span></div>`;
        });
      }
    }
    // ---------------------------------------------------------------------------
    // Settings Screen
    // ---------------------------------------------------------------------------
    renderSettingsScreen() {
      const s = this.progress.settings;
      const bgmMuteToggle = $("set-bgm-mute-toggle");
      const bgmSlider = $("set-bgm-slider");
      const sfxSlider = $("set-sfx-slider");
      const bgmVal = $("set-bgm-val");
      const sfxVal = $("set-sfx-val");
      const romajiToggle = $("set-romaji-toggle");
      const shakeToggle = $("set-shake-toggle");
      const particleToggle = $("set-particle-toggle");
      const bloomToggle = $("set-bloom-toggle");
      if (bgmMuteToggle) {
        bgmMuteToggle.checked = !s.bgmMuted;
        bgmMuteToggle.onchange = () => {
          s.bgmMuted = !bgmMuteToggle.checked;
          this.audio.setBGMMuted(s.bgmMuted);
          this.syncBgmUI();
          this.saveProgress();
        };
      }
      if (bgmSlider) {
        bgmSlider.value = `${Math.round(s.bgmVolume * 100)}`;
        if (bgmVal) bgmVal.textContent = `${bgmSlider.value}%`;
        bgmSlider.oninput = () => {
          s.bgmVolume = parseInt(bgmSlider.value, 10) / 100;
          if (bgmVal) bgmVal.textContent = `${bgmSlider.value}%`;
          this.audio.setBGMVolume(s.bgmVolume);
          this.saveProgress();
        };
      }
      if (sfxSlider) {
        sfxSlider.value = `${Math.round(s.sfxVolume * 100)}`;
        if (sfxVal) sfxVal.textContent = `${sfxSlider.value}%`;
        sfxSlider.oninput = () => {
          s.sfxVolume = parseInt(sfxSlider.value, 10) / 100;
          if (sfxVal) sfxVal.textContent = `${sfxSlider.value}%`;
          this.audio.setSFXVolume(s.sfxVolume);
          this.saveProgress();
        };
      }
      if (romajiToggle) {
        romajiToggle.checked = s.showRomaji;
        romajiToggle.onchange = () => {
          s.showRomaji = romajiToggle.checked;
          this.saveProgress();
        };
      }
      if (shakeToggle) {
        shakeToggle.checked = s.screenShake;
        shakeToggle.onchange = () => {
          s.screenShake = shakeToggle.checked;
          this.saveProgress();
        };
      }
      if (particleToggle) {
        particleToggle.checked = s.particleEffects;
        particleToggle.onchange = () => {
          s.particleEffects = particleToggle.checked;
          this.saveProgress();
        };
      }
      if (bloomToggle) {
        bloomToggle.checked = s.bloomEnabled !== false;
        bloomToggle.onchange = () => {
          s.bloomEnabled = bloomToggle.checked;
          this.saveProgress();
        };
      }
      const activeDiff = normalizeDifficulty(s.difficulty);
      document.querySelectorAll("[data-set-diff]").forEach((btn) => {
        btn.classList.toggle("active", btn.dataset.setDiff === activeDiff);
        btn.onclick = () => {
          const chosen = normalizeDifficulty(btn.dataset.setDiff);
          this.setCourseLevel(DIFF_TO_COURSE_LEVEL[chosen]);
          this.renderSettingsScreen();
        };
      });
      const uiLangSel = $("set-ui-lang-select");
      if (uiLangSel) {
        uiLangSel.value = this.lang;
        uiLangSel.onchange = () => {
          this.audio.playSFX("select");
          this.changeLanguage(uiLangSel.value);
          this.renderSettingsScreen();
        };
      }
      const studyLangSel = $("set-study-lang-select");
      if (studyLangSel) {
        studyLangSel.value = this.studyLang;
        studyLangSel.onchange = () => {
          this.audio.playSFX("select");
          this.setStudyLanguage(studyLangSel.value);
          this.renderSettingsScreen();
        };
      }
      const secSubSel = $("set-secondary-sub-lang");
      if (secSubSel) {
        secSubSel.value = s.secondarySubLang || "auto";
        secSubSel.onchange = () => {
          s.secondarySubLang = secSubSel.value || "auto";
          this.saveProgress();
          this.showToast(`Subtitle ke-2: ${secSubSel.value.toUpperCase()}`, "\u{1F4AC}");
        };
      }
      const multiSubsToggle = $("set-multisubs-toggle");
      if (multiSubsToggle) {
        multiSubsToggle.checked = s.showMultiSubs !== false;
        multiSubsToggle.onchange = () => {
          s.showMultiSubs = multiSubsToggle.checked;
          this.saveProgress();
          this.showToast(s.showMultiSubs ? "Multi-Subtitles ON" : "Multi-Subtitles OFF", "\u{1F4AC}");
        };
      }
      const autoPronounceToggle = $("set-autopronounce-toggle");
      if (autoPronounceToggle) {
        autoPronounceToggle.checked = Boolean(s.autoPronounce);
        autoPronounceToggle.onchange = () => {
          s.autoPronounce = autoPronounceToggle.checked;
          this.saveProgress();
          this.showToast(s.autoPronounce ? "Auto-Pronounce Kuis ON" : "Auto-Pronounce Kuis OFF", "\u{1F50A}");
        };
      }
      const ttsRateSel = $("set-tts-rate");
      const voiceStatusEl = $("set-voice-status");
      const updateVoiceStatus = () => {
        if (!voiceStatusEl) return;
        const loc = getStudyLanguageMeta(this.studyLang).speechLang;
        const avail = this.pronunciation.getVoiceAvailability(loc);
        voiceStatusEl.textContent = avail === "available" ? `\u2705 Voice ${loc} siap` : avail === "missing" ? `\u26A0\uFE0F Voice ${loc} belum ada di OS` : avail === "loading" ? `\u23F3 Memeriksa ${loc}...` : `\u{1F507} Speech API tidak tersedia`;
      };
      updateVoiceStatus();
      if (ttsRateSel) {
        ttsRateSel.value = String(s.ttsRate ?? 0.92);
        ttsRateSel.onchange = () => {
          s.ttsRate = parseFloat(ttsRateSel.value) || 0.92;
          this.quizVoiceRate = s.ttsRate;
          this.pronunciation.setRate(this.quizVoiceRate);
          this.saveProgress();
          this.showToast(`Kecepatan TTS: ${this.quizVoiceRate}x`, "\u{1F50A}");
        };
      }
      const testVoiceBtn = $("btn-test-voice");
      if (testVoiceBtn) {
        testVoiceBtn.onclick = () => {
          const meta = getStudyLanguageMeta(this.studyLang);
          const ok = this.pronunciation.speak(meta.sampleChar || meta.native, meta.speechLang, this.quizVoiceRate);
          updateVoiceStatus();
          if (!ok) {
            this.audio.playSFX("select");
            this.showToast(`Speech API tidak tersedia (${meta.speechLang})`, "\u{1F507}");
          }
        };
      }
      const quizTimerSel = $("set-quiz-timer");
      if (quizTimerSel) {
        quizTimerSel.value = String(s.quizTimeLimit ?? 0);
        quizTimerSel.onchange = () => {
          s.quizTimeLimit = Math.max(0, parseInt(quizTimerSel.value, 10) || 0);
          this.saveProgress();
          this.showToast(s.quizTimeLimit > 0 ? `Timer Kuis: ${s.quizTimeLimit}d` : "Timer Kuis: Auto per Level", "\u23F1\uFE0F");
        };
      }
      const autoAdvSel = $("set-auto-advance");
      if (autoAdvSel) {
        autoAdvSel.value = String(s.autoAdvanceMs ?? 0);
        autoAdvSel.onchange = () => {
          s.autoAdvanceMs = Math.max(0, parseInt(autoAdvSel.value, 10) || 0);
          this.saveProgress();
          this.showToast(s.autoAdvanceMs > 0 ? `Auto-Lanjut: ${s.autoAdvanceMs / 1e3}s` : "Penjelasan Manual", "\u26A1");
        };
      }
      const vfxSel = $("set-vfx-level");
      if (vfxSel) {
        vfxSel.value = s.vfxLevel || "normal";
        vfxSel.onchange = () => {
          const lv = vfxSel.value || "normal";
          s.vfxLevel = lv;
          s.particleEffects = lv !== "low";
          s.screenShake = lv !== "low";
          s.bloomEnabled = lv === "high" || lv === "normal";
          document.documentElement.dataset.vfx = lv;
          this.saveProgress();
          this.renderSettingsScreen();
        };
      }
      const keyHintsToggle = $("set-keyhints-toggle");
      if (keyHintsToggle) {
        keyHintsToggle.checked = s.showKeyHints !== false;
        keyHintsToggle.onchange = () => {
          s.showKeyHints = keyHintsToggle.checked;
          document.documentElement.classList.toggle("hide-key-hints", !keyHintsToggle.checked);
          this.saveProgress();
        };
      }
      this.updateAuthStatusUI();
      const userInput = $("auth-username");
      const passInput = $("auth-password");
      const loginBtn = $("btn-auth-login");
      const regBtn = $("btn-auth-register");
      const logoutBtn = $("btn-auth-logout");
      const curPinEl = $("set-cur-pin");
      const newPinEl = $("set-new-pin");
      const changePinBtn = $("btn-change-pin");
      const clearCacheBtn = $("btn-clear-cache");
      if (loginBtn) {
        loginBtn.onclick = () => this.handleAuthAction("login", userInput?.value || "", passInput?.value || "");
      }
      if (regBtn) {
        regBtn.onclick = () => this.handleAuthAction("register", userInput?.value || "", passInput?.value || "");
      }
      if (logoutBtn) {
        logoutBtn.onclick = () => this.handleAuthLogout();
      }
      if (changePinBtn) {
        changePinBtn.onclick = () => {
          void this.handleChangePin(curPinEl?.value || "", newPinEl?.value || "").then((ok) => {
            if (ok && curPinEl && newPinEl) {
              curPinEl.value = "";
              newPinEl.value = "";
            }
          });
        };
      }
      if (clearCacheBtn) {
        clearCacheBtn.onclick = () => {
          this.clearBrowserCachesAndReload();
        };
      }
      const exportBtn = $("btn-export-save");
      if (exportBtn) exportBtn.onclick = () => this.exportSaveBackup();
      const importBtn = $("btn-import-save");
      const importInput = $("input-import-save");
      if (importBtn && importInput) {
        importBtn.onclick = () => importInput.click();
        importInput.onchange = () => {
          const file = importInput.files?.[0];
          if (file) {
            this.importSaveBackup(file);
            importInput.value = "";
          }
        };
      }
    }
    async handleChangePin(currentPassword, newPassword) {
      if (!this.authSession?.token || this.authSession.token.startsWith("local_")) {
        this.showToast("Ganti PIN memerlukan login ke server aktif.", "\u{1F512}");
        return false;
      }
      if (newPassword.length < 4 || newPassword.length > 64) {
        this.showToast("PIN / Password baru minimal 4 karakter.", "\u26A0\uFE0F");
        return false;
      }
      try {
        const res = await this.apiFetch("/api/auth/change-pin", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ current_password: currentPassword, new_password: newPassword })
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          this.showToast(data.error || "Gagal mengganti PIN.", "\u274C");
          return false;
        }
        this.audio.playSFX("quiz_correct");
        this.showToast("PIN / Password akun berhasil diperbarui!", "\u{1F510}");
        return true;
      } catch {
        this.showToast("Server tidak terjangkau untuk ganti PIN.", "\u26A0\uFE0F");
        return false;
      }
    }
    clearBrowserCachesAndReload() {
      try {
        if ("caches" in window) {
          void caches.keys().then((keys) => Promise.all(keys.map((k) => caches.delete(k))));
        }
        if ("serviceWorker" in navigator) {
          void navigator.serviceWorker.getRegistrations().then((regs) => regs.forEach((r) => void r.unregister()));
        }
        this.audio.playSFX("select");
        this.showToast("Cache browser dibersihkan! Memuat ulang...", "\u{1F9F9}");
        setTimeout(() => window.location.reload(), 650);
      } catch {
        window.location.reload();
      }
    }
    async switchActiveUserSession(sess, remember) {
      this.saveAuthSession(sess, remember);
      this.progress = this.loadProgress();
      this.selectedCourseLevel = DIFF_TO_COURSE_LEVEL[normalizeDifficulty(this.progress.settings.difficulty)];
      this.studyLang = normalizeStudyLanguage(
        this.progress.settings.studyLanguage || localStorage.getItem(this.getUserStorageKey(STUDY_LANG_KEY))
      );
      this.campaignCleared = this.loadCampaignCleared();
      this.jlptRecords = this.loadJlptRecords();
      this.battle = null;
      this.quizVoiceRate = this.progress.settings.ttsRate ?? 0.92;
      this.pronunciation.setRate(this.quizVoiceRate);
      document.documentElement.classList.toggle("hide-key-hints", this.progress.settings.showKeyHints === false);
      document.documentElement.dataset.vfx = this.progress.settings.vfxLevel || "normal";
      this.quiz.setProgress(this.progress);
      this.quiz.setStudyLanguage(this.studyLang);
      this.quiz.recomputeCategoryMastery();
      await this.syncFromServer();
      this.quiz.setProgress(this.progress);
      this.quiz.recomputeCategoryMastery();
      this.audio.updateSettings(this.progress.settings);
      this.syncBgmUI();
      this.updateStudyLanguageUI();
      this.updateLevelPillsUI();
      this.updateQuestHeaderUI();
      this.renderSettingsScreen();
    }
    showGateError(message, focusEl) {
      const errEl = $("gate-auth-error");
      const card = document.querySelector(".gate-card");
      if (errEl) {
        errEl.textContent = message;
        errEl.style.display = "block";
      }
      if (card) {
        card.classList.remove("is-shake");
        void card.offsetWidth;
        card.classList.add("is-shake");
      }
      this.audio.playSFX("miss");
      focusEl?.focus();
    }
    async handleGateStart() {
      if (this.hasValidPlayerSession()) {
        const errEl = $("gate-auth-error");
        if (errEl) errEl.style.display = "none";
        this.audio.playSFX("confirm");
        this.openedSettingsFromGate = false;
        this.langSelectReturnTo = "GATE";
        this.switchScreen("LANG_SELECT");
        return;
      }
      const nameEl = $("gate-player-name");
      const passEl = $("gate-player-pass");
      const rememberEl = $("gate-remember-me");
      const rawName = (nameEl?.value || "").trim().replace(/\s+/g, " ");
      const pass = passEl?.value || "";
      const rememberMe = rememberEl ? rememberEl.checked : this.isRememberPreferred();
      if (!isValidPlayerName(rawName)) {
        this.showGateError("Nama wajib diisi 3\u201324 karakter valid (huruf/angka, bukan guest)!", nameEl);
        return;
      }
      if (pass.length < 4) {
        this.showGateError("Masukkan PIN / Password minimal 4 karakter!", passEl);
        return;
      }
      const startBtn = $("btn-gate-start");
      if (startBtn) startBtn.disabled = true;
      try {
        let res = await fetch("/api/auth/register", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          credentials: "include",
          body: JSON.stringify({ username: rawName, password: pass, remember_me: rememberMe })
        });
        if (res.status === 409) {
          res = await fetch("/api/auth/login", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            credentials: "include",
            body: JSON.stringify({ username: rawName, password: pass, remember_me: rememberMe })
          });
        }
        const data = await res.json();
        if (!res.ok || !data.token || !data.user_id || !data.username) {
          const msg = res.status === 401 ? `Akun "${rawName}" sudah terdaftar \u2014 masukkan PIN/Password yang benar atau gunakan nama lain.` : data.error || "Gagal masuk. Periksa nama & PIN Anda.";
          this.showGateError(msg, passEl);
          return;
        }
        await this.switchActiveUserSession(
          {
            token: data.token,
            userId: data.user_id,
            username: data.username
          },
          rememberMe
        );
        if (passEl) passEl.value = "";
        this.audio.playSFX("confirm");
        this.openedSettingsFromGate = false;
        this.langSelectReturnTo = "GATE";
        this.switchScreen("LANG_SELECT");
      } catch {
        const slug = rawName.toLowerCase().replace(/[^a-z0-9_-]/g, "_");
        await this.switchActiveUserSession(
          {
            token: `local_${slug}`,
            userId: `usr_local_${slug}`,
            username: rawName
          },
          rememberMe
        );
        if (passEl) passEl.value = "";
        this.audio.playSFX("confirm");
        this.openedSettingsFromGate = false;
        this.langSelectReturnTo = "GATE";
        this.switchScreen("LANG_SELECT");
      } finally {
        if (startBtn) startBtn.disabled = false;
      }
    }
    async handleAuthAction(mode, rawUser, pass) {
      const username = rawUser.trim().replace(/\s+/g, " ");
      const rememberEl = $("gate-remember-me");
      const rememberMe = rememberEl ? rememberEl.checked : this.isRememberPreferred();
      if (!isValidPlayerName(username)) {
        this.showToast("Nama wajib 3-24 karakter valid (bukan guest/anon).", "\u26A0\uFE0F");
        return;
      }
      if (pass.length < 4) {
        this.showToast("Password minimal 4 karakter.", "\u26A0\uFE0F");
        return;
      }
      try {
        const res = await fetch(`/api/auth/${mode}`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          credentials: "include",
          body: JSON.stringify({ username, password: pass, remember_me: rememberMe })
        });
        const data = await res.json();
        if (!res.ok || !data.token || !data.user_id) {
          this.showToast(data.error || "Autentikasi gagal.", "\u274C");
          return;
        }
        await this.switchActiveUserSession(
          {
            token: data.token,
            userId: data.user_id,
            username: data.username || username
          },
          rememberMe
        );
        const passEl = $("auth-password");
        if (passEl) passEl.value = "";
        this.audio.playSFX("confirm");
        this.showToast(
          mode === "register" ? `Akun privat "${username}" dibuat & diisolasi!` : `Masuk ke vault "${username}"!`,
          "\u{1F512}"
        );
      } catch {
        this.showToast("Tidak dapat menghubungi server autentikasi.", "\u274C");
      }
    }
    async handleAuthLogout() {
      try {
        await this.apiFetch("/api/auth/logout", { method: "POST" });
      } catch {
      }
      this.saveAuthSession(null);
      this.progress = defaultProgress();
      this.campaignCleared = [];
      this.jlptRecords = {
        N5: { passed: false, bestScore: 0, bestAccuracy: 0, bestStreak: 0 },
        N4: { passed: false, bestScore: 0, bestAccuracy: 0, bestStreak: 0 },
        N3: { passed: false, bestScore: 0, bestAccuracy: 0, bestStreak: 0 },
        N2: { passed: false, bestScore: 0, bestAccuracy: 0, bestStreak: 0 },
        N1: { passed: false, bestScore: 0, bestAccuracy: 0, bestStreak: 0 }
      };
      this.battle = null;
      this.quiz.setProgress(this.progress);
      this.quiz.recomputeCategoryMastery();
      const nameEl = $("gate-player-name");
      const passEl = $("gate-player-pass");
      if (nameEl) nameEl.value = "";
      if (passEl) passEl.value = "";
      this.openedSettingsFromGate = false;
      this.switchScreen("GATE");
      this.updateAuthStatusUI();
      nameEl?.focus();
      this.showToast("Logout berhasil. Silakan masukkan nama pemain untuk bermain.", "\u{1F6AA}");
    }
    getPlayerName() {
      return this.authSession?.username || "";
    }
    getDueSrsStats() {
      const now = Date.now();
      return Object.values(this.progress.quizStats || {}).filter((st) => st.timesSeen > 0 && st.nextReview <= now).sort((a, b) => a.nextReview - b.nextReview);
    }
    exportSaveBackup() {
      try {
        const payload = {
          app: "Schatetsu",
          version: 21,
          exportedAt: (/* @__PURE__ */ new Date()).toISOString(),
          playerName: this.getPlayerName(),
          progress: this.progress,
          campaignCleared: this.campaignCleared,
          jlptRecords: this.jlptRecords
        };
        const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = `schatetsu-save-${this.getPlayerName()}.json`;
        a.click();
        URL.revokeObjectURL(url);
        this.audio.playSFX("confirm");
        this.showToast("File backup .json berhasil diunduh!", "\u{1F4BE}");
      } catch {
        this.showToast("Gagal mengekspor save.", "\u26A0\uFE0F");
      }
    }
    async importSaveBackup(file) {
      try {
        const text = await file.text();
        const parsed = JSON.parse(text);
        if (!parsed || typeof parsed !== "object" || !parsed.progress) {
          this.showToast("Format file save tidak valid.", "\u274C");
          return;
        }
        this.progress = {
          ...defaultProgress(),
          ...parsed.progress,
          settings: { ...defaultSettings(), ...parsed.progress.settings || {} }
        };
        this.saveProgress();
        this.quiz.setProgress(this.progress);
        if (Array.isArray(parsed.campaignCleared)) {
          this.campaignCleared = parsed.campaignCleared;
          this.saveCampaignCleared();
        }
        if (parsed.jlptRecords) {
          this.jlptRecords = parsed.jlptRecords;
          this.saveJlptRecords();
        }
        this.audio.updateSettings(this.progress.settings);
        this.syncBgmUI();
        this.updateLevelPillsUI();
        this.updateQuestHeaderUI();
        this.renderSettingsScreen();
        this.audio.playSFX("victory_fanfare");
        this.showToast("Save backup berhasil dipulihkan!", "\u2705");
      } catch {
        this.showToast("Gagal membaca file save .json.", "\u274C");
      }
    }
    openSrsDueReview() {
      const due = this.getDueSrsStats().slice(0, 8);
      if (due.length === 0) {
        this.showToast("Semua kartu SM-2 masih segar! Belum ada yang jatuh tempo.", "\u2728");
        return;
      }
      const questions = [];
      due.forEach((st) => {
        const [cat] = st.questionId.split(":");
        if (cat.startsWith("ml_") && cat !== "ml_ja") {
          const ml = normalizeStudyLanguage(cat.slice(3));
          if (ml !== "ja") {
            questions.push(this.quiz.generateMultiLangQuestion(ml, "vocab_translate", this.selectedCourseLevel));
            return;
          }
        }
        const qt = cat === "hiragana" ? "hiragana_read" : cat === "katakana" ? "katakana_read" : cat === "kanji" ? "kanji_meaning" : cat === "grammar" ? "grammar_fill" : "vocab_translate";
        questions.push(this.quiz.generateQuestion(qt, this.selectedCourseLevel));
      });
      this.questModeState = {
        kind: "review",
        index: 0,
        score: 0,
        correct: 0,
        combo: 0,
        seconds: 0,
        timerId: null,
        sentences: [],
        matchCards: [],
        selectedMatchIdx: null,
        wrongMatchPair: [],
        totalPairs: 0,
        matchedPairs: 0,
        reviewItems: questions,
        reviewAnswered: false,
        reviewLastCorrect: false,
        reviewSelected: -1
      };
      this.audio.playBGM("dojo");
      this.switchScreen("QUEST_GAME");
      this.renderQuestGame();
    }
    // ---------------------------------------------------------------------------
    // Progression & Backend API Sync
    // ---------------------------------------------------------------------------
    addXp(amount) {
      this.progress.xp += amount;
      this.progress.totalXp += amount;
      while (this.progress.xp >= this.progress.xpToNext) {
        this.progress.xp -= this.progress.xpToNext;
        this.progress.level += 1;
        this.progress.xpToNext = Math.round(this.progress.xpToNext * 1.25);
        this.audio.playSFX("level_up");
      }
      this.saveProgress();
    }
    checkAchievements() {
      if (this.battle && this.battle.comboCounter >= 5) this.unlockAchievement("combo_5");
      if (this.battle && this.battle.comboCounter >= 10) this.unlockAchievement("combo_10");
      if (this.progress.totalQuizAnswered >= 20) this.unlockAchievement("kana_learner");
      if (this.progress.kanjiProgress.mastered >= 5) this.unlockAchievement("kanji_warrior");
    }
    unlockAchievement(id) {
      const a = this.progress.achievements.find((x) => x.id === id);
      if (a && !a.unlockedAt) {
        a.unlockedAt = Date.now();
      }
    }
    loadProgress() {
      try {
        const raw = localStorage.getItem(this.getUserStorageKey(STORAGE_KEY_BASE));
        if (raw) {
          const parsed = JSON.parse(raw);
          const mergedSettings = { ...defaultSettings(), ...parsed.settings || {} };
          mergedSettings.difficulty = normalizeDifficulty(mergedSettings.difficulty);
          return { ...defaultProgress(), ...parsed, settings: mergedSettings };
        }
      } catch {
      }
      return defaultProgress();
    }
    saveProgress() {
      try {
        localStorage.setItem(this.getUserStorageKey(STORAGE_KEY_BASE), JSON.stringify(this.progress));
      } catch {
      }
    }
    async syncFromServer() {
      if (!this.authSession?.token || this.authSession.token.startsWith("local_")) return;
      try {
        const res = await this.apiFetch("/api/progress");
        if (res.ok) {
          const remote = await res.json();
          if (typeof remote.total_xp === "number" && remote.total_xp > this.progress.totalXp) {
            this.progress.totalXp = remote.total_xp;
            let rem = remote.total_xp;
            let lvl = 1;
            let req = 100;
            while (rem >= req) {
              rem -= req;
              lvl += 1;
              req = Math.round(req * 1.25);
            }
            this.progress.level = lvl;
            this.progress.xp = rem;
            this.progress.xpToNext = req;
            this.progress.battlesWon = Math.max(this.progress.battlesWon, remote.wins ?? 0);
            this.progress.battlesLost = Math.max(this.progress.battlesLost, remote.losses ?? 0);
            this.saveProgress();
          }
        }
        const langQuery = encodeURIComponent(this.studyLang || "ja");
        const campRes = await this.apiFetch(`/api/campaign?lang=${langQuery}`);
        if (campRes.ok) {
          const campData = await campRes.json();
          if (Array.isArray(campData.cleared)) {
            const merged = Array.from(/* @__PURE__ */ new Set([...this.campaignCleared, ...campData.cleared])).sort((a, b) => a - b);
            this.campaignCleared = merged;
            this.saveCampaignCleared();
            this.updateLevelPillsUI();
          }
        }
        const jlptRes = await this.apiFetch(`/api/jlpt-records?lang=${langQuery}`);
        if (jlptRes.ok) {
          const jlptData = await jlptRes.json();
          if (jlptData.records) {
            ["N5", "N4", "N3", "N2", "N1"].forEach((tier) => {
              const r = jlptData.records?.[tier];
              if (r) {
                const cur = this.jlptRecords[tier];
                cur.passed = cur.passed || r.passed;
                cur.bestScore = Math.max(cur.bestScore, r.bestScore);
                cur.bestAccuracy = Math.max(cur.bestAccuracy, r.bestAccuracy);
                cur.bestStreak = Math.max(cur.bestStreak, r.bestStreak);
              }
            });
            this.saveJlptRecords();
          }
        }
      } catch {
      }
    }
    syncToServer() {
      if (!this.authSession?.token || this.authSession.token.startsWith("local_")) return;
      const player = this.getPlayerName();
      this.apiFetch("/api/progress", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: player,
          total_xp: this.progress.totalXp,
          level: this.progress.level,
          wins: this.progress.battlesWon,
          losses: this.progress.battlesLost,
          current_streak: this.progress.currentStreak,
          max_streak: this.progress.longestStreak,
          preferred_lang: this.progress.settings.language
        })
      }).catch(() => {
      });
    }
    sendQuizResultToServer(q, correct, timeMs) {
      if (!this.authSession?.token || this.authSession.token.startsWith("local_")) return;
      this.apiFetch("/api/quiz-result", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          item_type: q.category,
          item_key: q.sourceId,
          correct,
          response_ms: timeMs
        })
      }).catch(() => {
      });
    }
    // ---------------------------------------------------------------------------
    // Main Render & Update Loop
    // ---------------------------------------------------------------------------
    loop(now) {
      const dt = Math.min(0.05, (now - this.lastFrameTime) / 1e3);
      this.lastFrameTime = now;
      this.totalTime += dt;
      if (this.screen === "QUIZ" && !this.quizAnswered) {
        this.quizRemaining -= dt;
        this.updateQuizTimerUI();
        if (this.quizRemaining <= 0) {
          this.handleQuizAnswer(-1);
        }
      }
      let blitzEnded = false;
      if ((this.screen === "BATTLE" || this.screen === "QUIZ") && this.battle && this.activeJlptTier && this.activeJlptMode === "blitz") {
        this.jlptBlitzTimer -= dt;
        this.battle.timer = Math.max(0, this.jlptBlitzTimer);
        if (this.jlptBlitzTimer <= 0) {
          this.quizAnswered = true;
          blitzEnded = true;
          this.finishBattle(this.battle.cpu.currentHp <= this.battle.cpu.maxHp * 0.5 || this.jlptScore >= 400);
        }
      }
      if (!blitzEnded && (this.screen === "BATTLE" || this.screen === "QUIZ") && this.battle) {
        this.updateBattle(dt);
        this.renderBattleCanvas(dt);
      }
      requestAnimationFrame((t2) => this.loop(t2));
    }
    updateBattle(dt) {
      if (!this.battle) return;
      this.rhythmEngine.update(dt);
      this.effects.update(dt);
      const inHitstop = this.physicsSim.consumeHitstop(dt);
      this.physicsSim.update(dt);
      if (!inHitstop) {
        [this.battle.player, this.battle.cpu].forEach((f) => {
          if (f.animState !== "idle" && f.animState !== "ko" && f.animState !== "victory") {
            f.animTimer += dt * 2.1;
            if (f.animTimer >= 1) {
              f.animState = "idle";
              f.animTimer = 0;
            }
          }
        });
      }
      if (this.battle.phase === "PLAYER_TURN") {
        this.battle.timer = Math.max(0, this.battle.timer - dt);
        this.battleTimerAcc += dt;
        if (this.battleTimerAcc >= 0.5) {
          this.battleTimerAcc = 0;
          const tEl = $("battle-timer");
          if (tEl) {
            tEl.textContent = `${Math.ceil(this.battle.timer)}`;
            tEl.classList.toggle("battle__timer--warning", this.battle.timer <= 15);
          }
        }
        if (this.battle.timer <= 0 && !(this.activeJlptTier && this.activeJlptMode === "blitz")) {
          this.battle.phase = "ROUND_END";
          const p1Pct = this.battle.player.currentHp / Math.max(1, this.battle.player.maxHp);
          const cpuPct = this.battle.cpu.currentHp / Math.max(1, this.battle.cpu.maxHp);
          this.finishBattle(p1Pct >= cpuPct);
        }
      }
    }
    renderBattleCanvas(dt) {
      const canvas = $("battle-canvas");
      if (!canvas || !this.battle) return;
      const stage = STAGES[this.selectedStageIndex];
      const shake = this.effects.getShakeOffset();
      const ctx = canvas.getContext("2d");
      if (!ctx) return;
      const w = canvas.width;
      const h = canvas.height;
      const floorY = h * 0.78;
      if (this.progress.settings.bloomEnabled !== false) {
        const pulse = this.rhythmEngine.getBeatPulse() + Math.min(0.6, this.battle.comboCounter * 0.08);
        this.webglAura.render(this.totalTime, pulse, w, h);
      }
      ctx.save();
      ctx.translate(shake.x, shake.y);
      this.renderer.renderStage(ctx, w, h, stage, this.totalTime, dt);
      this.renderer.renderPartner(ctx, this.progress.partnerId || "shiba", this.totalTime);
      const p1SavedX = this.battle.player.x;
      const cpuSavedX = this.battle.cpu.x;
      this.battle.player.x += this.physicsSim.getOffsetX("p1");
      this.battle.cpu.x += this.physicsSim.getOffsetX("cpu");
      this.renderer.renderFighter(ctx, this.battle.player, floorY, this.totalTime, dt);
      this.renderer.renderFighter(ctx, this.battle.cpu, floorY, this.totalTime, dt);
      this.battle.player.x = p1SavedX;
      this.battle.cpu.x = cpuSavedX;
      this.physicsSim.render(ctx);
      this.renderer.renderForegroundEffects(ctx);
      this.effects.render(ctx, w, h);
      ctx.restore();
    }
    // ---------------------------------------------------------------------------
    // Direct Chibi Mecha Actions (Parry [D] & Cute Hop [P])
    // ---------------------------------------------------------------------------
    triggerMechaParry() {
      if (!this.battle || this.matchEnded || this.screen !== "BATTLE") return;
      const { player, cpu } = this.battle;
      if (this.renderer.isCpuTelegraphing()) {
        if (this.cpuTelegraphTimeout !== null) {
          window.clearTimeout(this.cpuTelegraphTimeout);
          this.cpuTelegraphTimeout = null;
        }
        const timing = this.rhythmEngine.judgeTiming(0);
        const reflected = this.physicsSim.computeParryReflect(
          Math.round(cpu.character.atk * 0.4),
          this.battle.comboCounter,
          timing.bonusPct
        );
        const canvas = $("battle-canvas");
        const floorY = (canvas?.height || 480) * 0.78;
        cpu.currentHp = Math.max(0, cpu.currentHp - reflected);
        this.physicsSim.applyImpactKnockback("cpu", reflected, this.battle.comboCounter, "special");
        this.physicsSim.spawnShockwave(cpu.x, floorY - 75, player.character.element, 125);
        cpu.animState = "stunned";
        cpu.animTimer = 0;
        player.animState = "block";
        player.animTimer = 0;
        player.ki = Math.min(player.maxKi, player.ki + 25);
        this.gainFever(30);
        this.audio.playSFX("quiz_correct");
        this.renderer.triggerParrySuccess(reflected);
        this.effects.setHpBarTarget("cpu", cpu.currentHp);
        this.logBattle("player", "\u5B8C\u74A7 Perfect Parry (+25 KI, +30 Fever)", reflected, null, "CRIT", true);
        this.renderBattleHUD();
        if (cpu.currentHp <= 0) {
          cpu.animState = "ko";
          player.animState = "victory";
          this.audio.playSFX("ko");
          this.addBattleTimer(() => this.finishBattle(true), 1e3);
          return;
        }
        this.battle.turnNumber += 1;
        this.tickFighterStatuses();
        this.rollBattleEvent();
        this.battle.phase = "PLAYER_TURN";
        this.renderSkillAndMoveButtons();
        this.renderBattleHUD();
        return;
      }
      if (this.battle.phase !== "PLAYER_TURN") return;
      if (player.isBlocking) return;
      if (player.ki < 15) {
        this.audio.playSFX("miss");
        this.showToast('Butuh 15 KI untuk Guard! Tekan [D] tepat saat "!" untuk Perfect Parry gratis.', "\u{1F6E1}\uFE0F");
        return;
      }
      player.ki = Math.max(0, player.ki - 15);
      player.animState = "block";
      player.animTimer = 0;
      player.isBlocking = true;
      this.audio.playSFX("block");
      this.renderBattleHUD();
      this.renderSkillAndMoveButtons();
      this.renderer.triggerHealOrBuff("p1", "\u{1F6E1}\uFE0F GUARD (-15 KI)", "#38D9A9");
    }
    triggerMechaEmote() {
      if (!this.battle || this.matchEnded || this.screen !== "BATTLE" || this.battle.phase !== "PLAYER_TURN") return;
      if (this.partnerAssistCd > 0) {
        this.audio.playSFX("miss");
        this.showToast(`Partner Assist siap dalam ${this.partnerAssistCd} giliran lagi.`, "\u{1F91D}");
        return;
      }
      const { player, cpu } = this.battle;
      const pid = this.progress.partnerId || "shiba";
      player.animState = "emote";
      player.animTimer = 0;
      this.partnerAssistCd = 3;
      if (pid === "kitsune") {
        const dmg = Math.round(95 * this.getElementMultiplier(player.character.element, cpu.character.element));
        cpu.currentHp = Math.max(0, cpu.currentHp - dmg);
        this.applyStatusEffect(cpu, "burn", 2, 30);
        this.effects.setHpBarTarget("cpu", cpu.currentHp);
        this.audio.playSFX("hit_heavy");
        this.renderer.triggerEmote("p1", `\u{1F98A} KITSUNE FIRE -${dmg}!`);
        this.logBattle("player", "Partner: Kitsune Fire (+BURN)", dmg, null, "HIT", true);
        if (cpu.currentHp <= 0) {
          cpu.animState = "ko";
          player.animState = "victory";
          this.audio.playSFX("ko");
          this.renderBattleHUD();
          this.addBattleTimer(() => this.finishBattle(true), 1e3);
          return;
        }
      } else if (pid === "tanuki") {
        player.ki = Math.min(player.maxKi, player.ki + 35);
        this.gainFever(35);
        this.audio.playSFX("charge");
        this.renderer.triggerHealOrBuff("p1", "\u{1F99D} +35 KI & +35 FEVER!", "#38bdf8");
        this.logBattle("player", "Partner: Tanuki Charge (+35 KI)", 0, null, "BUFF");
      } else if (pid === "maneki") {
        this.playerPosBuffAtk = Math.min(1.5, this.playerPosBuffAtk + 0.3);
        this.applyStatusEffect(player, "atk_up", 2, 0.3);
        this.gainFever(25);
        this.audio.playSFX("charge");
        this.renderer.triggerHealOrBuff("p1", "\u{1F431} MANEKI ATK +30%!", "#fbbf24");
        this.logBattle("player", "Partner: Maneki Fortune (+30% ATK)", 0, null, "BUFF");
      } else {
        const heal = 120;
        player.currentHp = Math.min(player.maxHp, player.currentHp + heal);
        player.statusEffects = player.statusEffects.filter((s) => s.type !== "burn" && s.type !== "poison" && s.type !== "shock");
        player.isBlocking = true;
        this.effects.setHpBarTarget("p1", player.currentHp);
        this.audio.playSFX("block");
        this.renderer.triggerHealOrBuff("p1", `\u{1F415} SHIBA GUARD +${heal}!`, "#34d399");
        this.logBattle("player", `Partner: Shiba Cleanse Guard`, -heal, null, "GUARD");
      }
      this.renderBattleHUD();
    }
    // ---------------------------------------------------------------------------
    // Schatetsu Header & Toast Helpers
    // ---------------------------------------------------------------------------
    getRankInfo(totalXp) {
      if (totalXp >= 2500) return { title: "Sensei", icon: "\u{1F3EF}" };
      if (totalXp >= 1200) return { title: "Ahli", icon: "\u26E9\uFE0F" };
      if (totalXp >= 500) return { title: "Penjelajah", icon: "\u{1F9ED}" };
      if (totalXp >= 150) return { title: "Pelajar", icon: "\u{1F4D8}" };
      return { title: "Pemula", icon: "\u{1F331}" };
    }
    updateQuestHeaderUI() {
      const rank = this.getRankInfo(this.progress.totalXp);
      const rankIcon = $("hud-rank-icon");
      const rankTitle = $("hud-rank-title");
      const xpText = $("hud-xp-text");
      const streakEl = $("hud-streak-val");
      const revBadge = $("review-badge");
      const furiCb = $("toggle-furigana");
      const romaCb = $("toggle-romaji");
      const sfxIcon = $("sfx-icon");
      if (rankIcon) rankIcon.textContent = rank.icon;
      if (rankTitle) rankTitle.textContent = rank.title;
      if (xpText) xpText.textContent = this.progress.totalXp.toLocaleString("id-ID");
      if (streakEl) streakEl.textContent = String(this.progress.currentStreak || 0);
      const mistakesCount = this.progress.mistakes?.length || 0;
      if (revBadge) {
        revBadge.textContent = String(mistakesCount);
        revBadge.style.display = mistakesCount > 0 ? "flex" : "none";
      }
      if (furiCb) furiCb.checked = this.progress.settings.showFurigana !== false;
      if (romaCb) romaCb.checked = this.progress.settings.showRomaji;
      if (sfxIcon) sfxIcon.textContent = this.progress.settings.sfxVolume > 0 ? "\u{1F50A}" : "\u{1F507}";
      const dailyPill = $("daily-mission-pill");
      if (dailyPill) {
        const dc = Math.min(5, this.progress.dailyCount || 0);
        const ds = Math.max(1, this.progress.dailyStreak || 1);
        dailyPill.textContent = this.tr("aid.daily", { dc, ds });
      }
      const srsCountEl = $("lobby-srs-count");
      if (srsCountEl) {
        srsCountEl.textContent = String(this.getDueSrsStats().length);
      }
    }
    updateDailyStreakOnLoad() {
      const today = (/* @__PURE__ */ new Date()).toISOString().slice(0, 10);
      if (!this.progress.lastPlayedDate) {
        this.progress.lastPlayedDate = today;
        this.progress.dailyCount = 0;
        this.progress.dailyStreak = 1;
        this.saveProgress();
        return;
      }
      if (this.progress.lastPlayedDate !== today) {
        const prev = new Date(this.progress.lastPlayedDate);
        const curr = new Date(today);
        const diffDays = Math.round((curr.getTime() - prev.getTime()) / 864e5);
        this.progress.dailyStreak = diffDays === 1 ? (this.progress.dailyStreak || 1) + 1 : 1;
        this.progress.dailyCount = 0;
        this.progress.lastPlayedDate = today;
        this.saveProgress();
      }
    }
    updateLobbySkyCycle() {
      const h = (/* @__PURE__ */ new Date()).getHours();
      const pill = $("lobby-sky-pill");
      const hero = $("lobby-hero-card");
      if (hero) {
        hero.classList.remove("lobby-hero--sunset", "lobby-hero--night");
      }
      if (h >= 16 && h <= 18) {
        if (pill) pill.textContent = this.tr("sky.sunset");
        hero?.classList.add("lobby-hero--sunset");
      } else if (h >= 19 || h < 5) {
        if (pill) pill.textContent = this.tr("sky.night");
        hero?.classList.add("lobby-hero--night");
      } else {
        if (pill) pill.textContent = this.tr("sky.morning");
      }
    }
    updateGateUI() {
      const rememberEl = $("gate-remember-me");
      if (rememberEl) rememberEl.checked = this.isRememberPreferred();
      const nameEl = $("gate-player-name");
      if (nameEl && !this.hasValidPlayerSession() && !nameEl.value && this.isRememberPreferred()) {
        const savedName = localStorage.getItem(REMEMBERED_NAME_KEY);
        if (savedName && isValidPlayerName(savedName)) {
          nameEl.value = savedName;
        }
      }
      const mascotImg = $("gate-mascot-img");
      if (mascotImg && this.data?.characters?.length) {
        const ch = this.data.characters[this.selectedP1Index] || this.data.characters[0];
        mascotImg.src = getCharacterPortraitUrl(ch);
      }
      const hasPlayed = this.progress.totalXp > 0 || this.progress.totalQuizAnswered > 0 || this.progress.battlesWon > 0 || this.campaignCleared.length > 0;
      const lbl = $("gate-start-label");
      const meta = $("gate-start-meta");
      if (lbl) lbl.textContent = hasPlayed ? this.tr("gate.continue") : this.tr("gate.start");
      if (meta) {
        meta.textContent = hasPlayed ? this.tr("gate.startMetaResume", {
          lvl: this.progress.level,
          xp: this.progress.totalXp.toLocaleString("id-ID"),
          clr: this.campaignCleared.length
        }) : this.tr("gate.startMetaNew");
      }
    }
    unlockStamp(id) {
      if (!this.progress.unlockedStamps) this.progress.unlockedStamps = [];
      if (this.progress.unlockedStamps.includes(id)) return false;
      this.progress.unlockedStamps.push(id);
      this.saveProgress();
      return true;
    }
    openFinisherKanjiTracing(onDone) {
      const modal = $("finisher-modal");
      const guide = $("finisher-kanji-guide");
      const label = $("finisher-kanji-label");
      const prog = $("finisher-progress-label");
      const canvas = $("finisher-canvas");
      const skipBtn = $("btn-finisher-skip");
      if (!modal || !canvas) {
        onDone();
        return;
      }
      const kanjiSet = ["\u52DD", "\u706B", "\u5263", "\u5149", "\u529B"];
      const target = this.studyLang === "ja" ? kanjiSet[Math.floor(Math.random() * kanjiSet.length)] : Array.from(MULTILANG_BANKS[this.studyLang][0]?.speakText || getStudyLanguageMeta(this.studyLang).sampleChar)[0] || getStudyLanguageMeta(this.studyLang).sampleChar;
      if (guide) guide.textContent = target;
      if (label) label.textContent = target;
      const ctx = canvas.getContext("2d");
      if (!ctx) {
        onDone();
        return;
      }
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      modal.style.display = "flex";
      let strokeLen = 0;
      let drawing = false;
      let finished = false;
      let safetyTimer = 0;
      const complete = () => {
        if (finished) return;
        finished = true;
        window.clearTimeout(safetyTimer);
        canvas.onpointerdown = null;
        canvas.onpointermove = null;
        canvas.onpointerup = null;
        modal.style.display = "none";
        if (this.battle && !this.matchEnded && this.screen === "BATTLE") {
          onDone();
        }
      };
      const getPos = (e) => {
        const r = canvas.getBoundingClientRect();
        const sx = canvas.width / Math.max(1, r.width);
        const sy = canvas.height / Math.max(1, r.height);
        return { x: (e.clientX - r.left) * sx, y: (e.clientY - r.top) * sy };
      };
      let lastPos = { x: 0, y: 0 };
      canvas.onpointerdown = (e) => {
        drawing = true;
        lastPos = getPos(e);
        ctx.strokeStyle = "#FF5C77";
        ctx.lineWidth = 14;
        ctx.lineCap = "round";
        ctx.lineJoin = "round";
        ctx.beginPath();
        ctx.moveTo(lastPos.x, lastPos.y);
      };
      canvas.onpointermove = (e) => {
        if (!drawing || finished) return;
        const pos = getPos(e);
        ctx.lineTo(pos.x, pos.y);
        ctx.stroke();
        strokeLen += Math.hypot(pos.x - lastPos.x, pos.y - lastPos.y);
        lastPos = pos;
        const pct = Math.min(100, Math.round(strokeLen / 110 * 100));
        if (prog) prog.textContent = `Goresan Kanji (${pct}%)`;
        if (strokeLen >= 110) {
          this.audio.playSFX("quiz_correct");
          this.addBattleTimer(complete, 180);
        }
      };
      canvas.onpointerup = () => {
        drawing = false;
      };
      if (skipBtn) skipBtn.onclick = complete;
      safetyTimer = this.addBattleTimer(complete, 6500);
    }
    showToast(msg, icon = "\u2728") {
      const el = $("toast");
      const msgEl = $("toast-msg");
      const icEl = $("toast-icon");
      if (!el || !msgEl || !icEl) return;
      msgEl.textContent = msg;
      icEl.textContent = icon;
      el.style.display = "flex";
      window.setTimeout(() => {
        el.style.display = "none";
      }, 2300);
    }
    // ---------------------------------------------------------------------------
    // Schatetsu Extra Modes: Susun Kalimat, Cocok Cepat & Catatan Salah
    // ---------------------------------------------------------------------------
    openSSWRoleplay(scenarioIdx = 0) {
      const scenarios = getRoleplayScenarios(this.studyLang);
      this.questModeState = {
        kind: "ssw",
        index: 0,
        score: 0,
        correct: 0,
        combo: 0,
        seconds: 0,
        timerId: null,
        sentences: [],
        matchCards: [],
        selectedMatchIdx: null,
        wrongMatchPair: [],
        totalPairs: 0,
        matchedPairs: 0,
        reviewItems: [],
        reviewAnswered: false,
        reviewLastCorrect: false,
        reviewSelected: -1,
        ssw: {
          scenarioIdx: scenarioIdx % scenarios.length,
          stepIdx: 0,
          keigo: 65,
          selectedOpt: null
        }
      };
      this.audio.playBGM("dojo");
      this.switchScreen("QUEST_GAME");
      this.renderQuestGame();
    }
    openSentenceBuilder() {
      const jaBank = [
        { indo: "Saya minum kopi.", answer: ["\u308F\u305F\u3057", "\u306F", "\u30B3\u30FC\u30D2\u30FC", "\u3092", "\u306E\u307F\u307E\u3059"], tiles: ["\u308F\u305F\u3057", "\u306F", "\u30B3\u30FC\u30D2\u30FC", "\u3092", "\u306E\u307F\u307E\u3059", "\u304C"], romaji: "Watashi wa koohii o nomimasu.", exp: "Partikel \u3092 (o) menandai objek dari kata kerja \u306E\u307F\u307E\u3059 (minum).", tts: "\u308F\u305F\u3057\u306F\u30B3\u30FC\u30D2\u30FC\u3092\u306E\u307F\u307E\u3059" },
        { indo: "Saya pergi ke sekolah dengan kereta.", answer: ["\u3067\u3093\u3057\u3083\u3067", "\u304C\u3063\u3053\u3046\u3078", "\u3044\u304D\u307E\u3059"], tiles: ["\u3067\u3093\u3057\u3083\u3067", "\u304C\u3063\u3053\u3046\u3078", "\u3044\u304D\u307E\u3059", "\u3067\u3093\u3057\u3083\u306B"], romaji: "Densha de gakkou e ikimasu.", exp: "\u3067 untuk alat transportasi, \u3078 untuk arah tujuan.", tts: "\u3067\u3093\u3057\u3083\u3067\u304C\u3063\u3053\u3046\u3078\u3044\u304D\u307E\u3059" },
        { indo: "Bolehkah saya istirahat sebentar?", answer: ["\u3059\u3053\u3057", "\u3084\u3059\u3093\u3067\u3082", "\u3044\u3044\u3067\u3059\u304B"], tiles: ["\u3059\u3053\u3057", "\u3084\u3059\u3093\u3067\u3082", "\u3044\u3044\u3067\u3059\u304B", "\u3084\u3059\u3080"], romaji: "Sukoshi yasundemo ii desu ka.", exp: "Bentuk-Te (\u3084\u3059\u3093\u3067) + \u3082\u3044\u3044\u3067\u3059\u304B menyatakan izin dengan sopan.", tts: "\u3059\u3053\u3057\u3084\u3059\u3093\u3067\u3082\u3044\u3044\u3067\u3059\u304B" },
        { indo: "Saya pernah mendaki Gunung Fuji.", answer: ["\u3075\u3058\u3055\u3093\u306B", "\u306E\u307C\u3063\u305F", "\u3053\u3068\u304C", "\u3042\u308A\u307E\u3059"], tiles: ["\u3075\u3058\u3055\u3093\u306B", "\u306E\u307C\u3063\u305F", "\u3053\u3068\u304C", "\u3042\u308A\u307E\u3059", "\u306E\u307C\u308B"], romaji: "Fujisan ni nobotta koto ga arimasu.", exp: "Kata kerja lampau + \u3053\u3068\u304C\u3042\u308A\u307E\u3059 menyatakan pengalaman.", tts: "\u3075\u3058\u3055\u3093\u306B\u306E\u307C\u3063\u305F\u3053\u3068\u304C\u3042\u308A\u307E\u3059" },
        { indo: "Karena demam, saya ingin beristirahat.", answer: ["\u306D\u3064\u304C", "\u3042\u308B\u306E\u3067", "\u304D\u3087\u3046\u306F", "\u3084\u3059\u307F\u305F\u3044\u3067\u3059"], tiles: ["\u306D\u3064\u304C", "\u3042\u308B\u306E\u3067", "\u304D\u3087\u3046\u306F", "\u3084\u3059\u307F\u305F\u3044\u3067\u3059", "\u304B\u3089"], romaji: "Netsu ga aru node kyou wa yasumitai desu.", exp: "\u306E\u3067 menyatakan alasan sopan dan \uFF5E\u305F\u3044 untuk keinginan.", tts: "\u306D\u3064\u304C\u3042\u308B\u306E\u3067\u304D\u3087\u3046\u306F\u3084\u3059\u307F\u305F\u3044\u3067\u3059" }
      ];
      let bank = jaBank;
      if (this.studyLang !== "ja") {
        const ml = MULTILANG_BANKS[this.studyLang].filter((e) => e.example && !e.example.includes("__") && e.example.split(/\s+/).length >= 3 && e.example.split(/\s+/).length <= 8).slice(0, 6);
        if (ml.length >= 2) {
          bank = ml.map((e, i) => {
            const words = e.example.trim().split(/\s+/);
            const decoy = ml[(i + 1) % ml.length].speakText.trim().split(/\s+/)[0] || e.answer;
            const tiles = words.includes(decoy) ? [...words] : [...words, decoy];
            return {
              indo: pickMeaning(this.lang, e.meaning_id, e.meaning_en),
              answer: words,
              tiles,
              romaji: e.reading,
              exp: e.explanation,
              tts: e.example
            };
          });
        }
      }
      const shuffle = (arr) => [...arr].sort(() => Math.random() - 0.5);
      this.questModeState = {
        kind: "builder",
        index: 0,
        score: 0,
        correct: 0,
        combo: 0,
        seconds: 0,
        timerId: null,
        sentences: shuffle(bank).map((item) => ({
          ...item,
          shuffled: shuffle(item.tiles),
          picked: [],
          checked: false,
          isCorrect: false
        })),
        matchCards: [],
        selectedMatchIdx: null,
        wrongMatchPair: [],
        totalPairs: 0,
        matchedPairs: 0,
        reviewItems: [],
        reviewAnswered: false,
        reviewLastCorrect: false,
        reviewSelected: -1
      };
      this.audio.playBGM("dojo");
      this.switchScreen("QUEST_GAME");
      this.renderQuestGame();
    }
    openSpeedMatch() {
      const cards = [];
      let pairCount = 6;
      if (this.studyLang !== "ja") {
        const chosen = [...MULTILANG_BANKS[this.studyLang]].sort(() => Math.random() - 0.5).slice(0, 6);
        pairCount = chosen.length;
        chosen.forEach((v, idx) => {
          const meaning = pickMeaning(this.lang, v.meaning_id, v.meaning_en);
          cards.push({ pairId: idx, side: "jp", text: v.prompt, sub: `${v.reading} \u2022 ${v.examTag}`, tts: v.speakText, matched: false });
          cards.push({ pairId: idx, side: "id", text: meaning, sub: "", tts: v.speakText, matched: false });
        });
      } else {
        const levelMap = {
          1: ["N5"],
          2: ["N4"],
          3: ["N3"],
          4: ["N2"],
          5: ["N1"]
        };
        const tiers = levelMap[this.selectedCourseLevel];
        const pool = this.data.vocabulary.filter((v) => tiers.includes(v.jlpt));
        const chosen = [...pool.length >= 6 ? pool : this.data.vocabulary].sort(() => Math.random() - 0.5).slice(0, 6);
        pairCount = chosen.length;
        chosen.forEach((v, idx) => {
          const meaning = pickMeaning(this.lang, v.meaning_id, v.meaning_en);
          cards.push({ pairId: idx, side: "jp", text: v.word, sub: `${v.reading} (${v.romaji})`, tts: v.word, matched: false });
          cards.push({ pairId: idx, side: "id", text: meaning, sub: "", tts: v.word, matched: false });
        });
      }
      this.questModeState = {
        kind: "match",
        index: 0,
        score: 0,
        correct: 0,
        combo: 0,
        seconds: 0,
        timerId: null,
        sentences: [],
        matchCards: cards.sort(() => Math.random() - 0.5),
        selectedMatchIdx: null,
        wrongMatchPair: [],
        totalPairs: pairCount,
        matchedPairs: 0,
        reviewItems: [],
        reviewAnswered: false,
        reviewLastCorrect: false,
        reviewSelected: -1
      };
      this.questModeState.timerId = window.setInterval(() => {
        if (!this.questModeState || this.screen !== "QUEST_GAME") return;
        this.questModeState.seconds += 1;
        const el = $("quest-match-timer");
        if (el) {
          const m = String(Math.floor(this.questModeState.seconds / 60)).padStart(2, "0");
          const s = String(this.questModeState.seconds % 60).padStart(2, "0");
          el.textContent = `${m}:${s}`;
        }
      }, 1e3);
      this.audio.playBGM("dojo");
      this.switchScreen("QUEST_GAME");
      this.renderQuestGame();
    }
    openWeaknessDrill() {
      const mistakes = [...this.progress.mistakes ?? []];
      const pool = [...mistakes];
      const targetQuizTypes = ["vocab_translate", "kanji_read", "grammar_fill", "hiragana_read"];
      let guard = 0;
      while (pool.length < 6 && guard < 18) {
        guard++;
        const qt = targetQuizTypes[pool.length % targetQuizTypes.length];
        const gen = this.quiz.generateQuestion(qt, this.selectedCourseLevel);
        if (!pool.some((existing) => existing.sourceId === gen.sourceId)) {
          pool.push(gen);
        } else if (guard >= 12) {
          pool.push(gen);
        }
      }
      this.questModeState = {
        kind: "review",
        index: 0,
        score: 0,
        correct: 0,
        combo: 0,
        seconds: 0,
        timerId: null,
        sentences: [],
        matchCards: [],
        selectedMatchIdx: null,
        wrongMatchPair: [],
        totalPairs: 0,
        matchedPairs: 0,
        reviewItems: pool.slice(0, 8),
        reviewAnswered: false,
        reviewLastCorrect: false,
        reviewSelected: -1
      };
      this.audio.playBGM("dojo");
      this.switchScreen("QUEST_GAME");
      this.renderQuestGame();
    }
    openPronunciationStudio() {
      const meta = getStudyLanguageMeta(this.studyLang);
      const items = [];
      if (this.studyLang !== "ja") {
        const bank = MULTILANG_BANKS[this.studyLang];
        for (const entry of bank.slice(0, 14)) {
          items.push({
            text: entry.speakText || entry.prompt,
            reading: entry.reading,
            primary: entry.meaning_id,
            secondary: entry.meaning_en,
            locale: meta.speechLang
          });
        }
      } else {
        for (const v of this.data.vocabulary.slice(0, 14)) {
          items.push({
            text: v.word,
            reading: `${v.reading} (${v.romaji})`,
            primary: v.meaning_id,
            secondary: v.meaning_en,
            locale: meta.speechLang
          });
        }
      }
      if (items.length === 0) return;
      this.questModeState = {
        kind: "pronounce",
        index: 0,
        score: 0,
        correct: 0,
        combo: 0,
        seconds: 0,
        timerId: null,
        sentences: [],
        matchCards: [],
        selectedMatchIdx: null,
        wrongMatchPair: [],
        totalPairs: 0,
        matchedPairs: 0,
        reviewItems: [],
        reviewAnswered: false,
        reviewLastCorrect: false,
        reviewSelected: -1,
        pronounce: {
          items,
          idx: 0,
          rate: 1,
          micBusy: false,
          shadowFeedback: "",
          shadowScore: null
        }
      };
      this.audio.playBGM("dojo");
      this.switchScreen("QUEST_GAME");
      this.renderQuestGame();
    }
    openListeningDictation() {
      const qt = "vocab_translate";
      const deck = [];
      for (let i = 0; i < 6; i++) {
        deck.push(this.quiz.generateQuestion(qt, this.selectedCourseLevel));
      }
      this.questModeState = {
        kind: "dictation",
        index: 0,
        score: 0,
        correct: 0,
        combo: 0,
        seconds: 0,
        timerId: null,
        sentences: [],
        matchCards: [],
        selectedMatchIdx: null,
        wrongMatchPair: [],
        totalPairs: 0,
        matchedPairs: 0,
        reviewItems: [],
        reviewAnswered: false,
        reviewLastCorrect: false,
        reviewSelected: -1,
        dictation: {
          items: deck,
          answered: false,
          selected: -1,
          showSubsAfter: false
        }
      };
      this.audio.playBGM("dojo");
      this.switchScreen("QUEST_GAME");
      this.renderQuestGame();
      const first = deck[0];
      if (first) {
        const locale = getStudyLanguageMeta(this.studyLang).speechLang;
        this.pronunciation.speak(first.speakText || first.prompt, locale, 0.95);
      }
    }
    openMistakeReview() {
      const list = this.progress.mistakes ?? [];
      if (list.length === 0) {
        this.showToast("Bagus! Tidak ada catatan kesalahan saat ini.", "\u{1F389}");
        return;
      }
      this.questModeState = {
        kind: "review",
        index: 0,
        score: 0,
        correct: 0,
        combo: 0,
        seconds: 0,
        timerId: null,
        sentences: [],
        matchCards: [],
        selectedMatchIdx: null,
        wrongMatchPair: [],
        totalPairs: 0,
        matchedPairs: 0,
        reviewItems: [...list],
        reviewAnswered: false,
        reviewLastCorrect: false,
        reviewSelected: -1
      };
      this.audio.playBGM("dojo");
      this.switchScreen("QUEST_GAME");
      this.renderQuestGame();
    }
    renderQuestGame() {
      const root = $("quest-game-root");
      const st = this.questModeState;
      if (!root || !st) return;
      if (st.kind === "pronounce" && st.pronounce) {
        const pr = st.pronounce;
        const item = pr.items[pr.idx % pr.items.length];
        const meta = getStudyLanguageMeta(this.studyLang);
        const secMode = this.progress.settings.secondarySubLang || "auto";
        root.innerHTML = `
        <div class="quest-topbar">
          <button type="button" class="btn-back" id="q-back-btn">${this.tr("hud.backLobby")}</button>
          <span class="lobby-badge-plum">\u{1F399}\uFE0F Audio Pronunciation Studio \u2022 ${meta.native} ${pr.idx + 1}/${pr.items.length}</span>
          <span class="lobby-badge-gold">Skor: ${st.score}</span>
        </div>
        <div class="pop-card quest-card" style="text-align:center;">
          <div style="font-size:0.78rem;color:var(--ink-soft);margin-bottom:8px;">Materi Aktif: <strong>${meta.native} (${meta.examStandard})</strong></div>
          <div style="padding:20px;background:var(--bg-subtle);border:2px solid var(--border);border-radius:16px;margin-bottom:14px;">
            <div class="font-jp" style="font-size:2.35rem;font-weight:900;">${item.text}</div>
            <div class="multi-subs-bar" style="margin-top:12px;">
              <span class="multi-sub-chip multi-sub-chip--phonetic">${item.reading}</span>
              <span class="multi-sub-chip multi-sub-chip--primary">ID: ${item.primary}</span>
              ${secMode !== "none" && item.secondary && item.secondary !== item.primary ? `<span class="multi-sub-chip multi-sub-chip--secondary">EN: ${item.secondary}</span>` : ""}
            </div>
          </div>
          <div style="display:flex;gap:8px;justify-content:center;flex-wrap:wrap;margin-bottom:14px;">
            <button type="button" class="pop-btn" style="padding:10px 16px;background:var(--coral);color:#fff;font-weight:700;" id="q-pr-speak">\u{1F50A} Putar 1.0x</button>
            <button type="button" class="pop-btn" style="padding:10px 16px;background:var(--gold-soft);font-weight:700;" id="q-pr-slow">\u{1F422} Pelan 0.65x</button>
            <button type="button" class="pop-btn" style="padding:10px 16px;background:var(--mint-soft);font-weight:700;" id="q-pr-mic" ${pr.micBusy ? "disabled" : ""}>${pr.micBusy ? "\u{1F399}\uFE0F Mendengarkan..." : "\u{1F399}\uFE0F Latih Bicara (Shadowing)"}</button>
          </div>
          ${pr.shadowFeedback ? `<div style="padding:12px;border-radius:12px;border:2px solid var(--border);background:${(pr.shadowScore ?? 0) >= 65 ? "var(--mint-soft)" : "var(--bg-subtle)"};margin-bottom:14px;font-weight:700;font-size:0.86rem;">
                  ${pr.shadowScore !== null ? `<span class="pronounce-wave" style="margin-right:8px;"><span></span><span></span><span></span><span></span></span> (${pr.shadowScore}%) ` : ""}${pr.shadowFeedback}
                </div>` : ""}
          <div style="display:flex;justify-content:space-between;gap:10px;">
            <button type="button" class="pop-btn" style="padding:9px 16px;background:var(--bg-subtle);font-weight:700;" id="q-pr-prev">\u2190 Sebelumnya</button>
            <button type="button" class="pop-btn" style="padding:9px 18px;background:var(--ink-primary);color:var(--bg-canvas);font-weight:700;" id="q-pr-next">Kata Berikutnya \u2192</button>
          </div>
        </div>`;
        $("q-back-btn")?.addEventListener("click", () => this.switchScreen("TITLE"));
        $("q-pr-speak")?.addEventListener("click", () => {
          this.pronunciation.speak(item.text, item.locale, 1, item.reading);
          this.addXp(4);
        });
        $("q-pr-slow")?.addEventListener("click", () => {
          this.pronunciation.speakSlowClear(item.text, item.locale, item.reading);
          this.addXp(4);
        });
        $("q-pr-mic")?.addEventListener("click", async () => {
          pr.micBusy = true;
          pr.shadowFeedback = "Ucapkan sekarang dengan jelas ke mikrofon...";
          this.renderQuestGame();
          const res = await this.pronunciation.runShadowingCheck(item.text, item.locale);
          pr.micBusy = false;
          pr.shadowScore = res.score;
          pr.shadowFeedback = res.supported ? `${res.feedback} "${res.transcript || "-"}"` : res.feedback;
          if (res.score >= 65) {
            st.score += 120;
            st.correct += 1;
            this.addXp(20);
            this.audio.playSFX("quiz_correct");
          } else {
            this.audio.playSFX("select");
          }
          this.renderQuestGame();
        });
        $("q-pr-prev")?.addEventListener("click", () => {
          pr.idx = (pr.idx - 1 + pr.items.length) % pr.items.length;
          pr.shadowFeedback = "";
          pr.shadowScore = null;
          this.renderQuestGame();
        });
        $("q-pr-next")?.addEventListener("click", () => {
          pr.idx = (pr.idx + 1) % pr.items.length;
          pr.shadowFeedback = "";
          pr.shadowScore = null;
          this.renderQuestGame();
        });
        return;
      }
      if (st.kind === "dictation" && st.dictation) {
        const dc = st.dictation;
        if (st.index >= dc.items.length) {
          this.renderQuestSummary(
            "\u{1F3A7} Listening Dictation Selesai!",
            `Kamu mengenali ${st.correct} dari ${dc.items.length} rekaman audio dengan tepat!`,
            st.score
          );
          return;
        }
        const dq = dc.items[st.index];
        const locale = getStudyLanguageMeta(this.studyLang).speechLang;
        const subs = this.quiz.getQuestionSubtitles(dq, false);
        root.innerHTML = `
        <div class="quest-topbar">
          <button type="button" class="btn-back" id="q-back-btn">${this.tr("hud.backLobby")}</button>
          <span class="lobby-badge-plum">\u{1F3A7} Dictation ${st.index + 1} / ${dc.items.length}</span>
          <span class="lobby-badge-gold">Skor: ${st.score}</span>
        </div>
        <div class="pop-card quest-card">
          <div style="text-align:center;padding:18px;background:var(--bg-subtle);border:2px solid var(--border);border-radius:16px;margin-bottom:14px;">
            <div style="font-size:0.82rem;color:var(--ink-soft);font-weight:700;margin-bottom:10px;">Dengarkan audio lalu pilih arti / pasangan yang paling tepat!</div>
            <div style="display:flex;gap:8px;justify-content:center;flex-wrap:wrap;">
              <button type="button" class="pop-btn" style="padding:10px 18px;background:var(--coral);color:#fff;font-weight:700;" id="q-dc-play">\u{1F50A} Putar Audio (1.0x)</button>
              <button type="button" class="pop-btn" style="padding:10px 14px;background:var(--gold-soft);font-weight:700;" id="q-dc-slow">\u{1F422} Pelan 0.65x</button>
              <button type="button" class="pop-btn" style="padding:10px 14px;background:var(--bg-surface);font-weight:700;" id="q-dc-subs">\u{1F4AC} ${dc.answered || dc.showSubsAfter ? "Multi-Subs ON" : "Intip Multi-Subs"}</button>
            </div>
            ${dc.answered || dc.showSubsAfter ? `<div class="multi-subs-bar" id="q-dc-subs-bar" style="margin-top:12px;"></div>` : `<div style="font-size:0.78rem;color:var(--ink-muted);margin-top:10px;">(Teks disamarkan agar telinga terlatih \u2014 tekan "Intip Multi-Subs" jika butuh subtitle paralel)</div>`}
          </div>
          <div style="display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px;">
            ${dq.answers.map((ans, idx) => {
          const bg = dc.answered ? idx === dq.correctIndex ? "var(--mint-soft)" : idx === dc.selected ? "var(--coral-soft)" : "var(--bg-subtle)" : "var(--bg-surface)";
          return `<button type="button" class="pop-btn" style="padding:12px;text-align:left;background:${bg};font-weight:700;" data-dc-opt="${idx}" ${dc.answered ? "disabled" : ""}>${ans}</button>`;
        }).join("")}
          </div>
          ${dc.answered ? `<div style="margin-top:14px;display:flex;justify-content:space-between;align-items:center;gap:10px;">
                  <div style="font-size:0.82rem;color:var(--ink-soft);">${dq.explanation}</div>
                  <button type="button" class="pop-btn" style="padding:9px 18px;background:var(--coral);color:#fff;font-weight:700;" id="q-dc-next">${st.index + 1 >= dc.items.length ? "Lihat Hasil \u2192" : "Soal Berikutnya \u2192"}</button>
                </div>` : ""}
        </div>`;
        if (dc.answered || dc.showSubsAfter) {
          this.renderMultiSubsBar($("q-dc-subs-bar"), subs, false);
        }
        $("q-back-btn")?.addEventListener("click", () => this.switchScreen("TITLE"));
        $("q-dc-play")?.addEventListener("click", () => this.pronunciation.speak(dq.speakText || dq.prompt, locale, 1));
        $("q-dc-slow")?.addEventListener("click", () => this.pronunciation.speakSlowClear(dq.speakText || dq.prompt, locale));
        $("q-dc-subs")?.addEventListener("click", () => {
          dc.showSubsAfter = !dc.showSubsAfter;
          this.renderQuestGame();
        });
        root.querySelectorAll("[data-dc-opt]").forEach((btn) => {
          btn.addEventListener("click", () => {
            if (dc.answered) return;
            const pick = Number(btn.dataset.dcOpt);
            dc.answered = true;
            dc.selected = pick;
            const ok = pick === dq.correctIndex;
            if (ok) {
              st.correct += 1;
              st.combo += 1;
              st.score += 140 + st.combo * 20;
              this.addXp(25);
              this.audio.playSFX("quiz_correct");
            } else {
              st.combo = 0;
              this.audio.playSFX("quiz_wrong");
            }
            this.renderQuestGame();
          });
        });
        $("q-dc-next")?.addEventListener("click", () => {
          st.index += 1;
          dc.answered = false;
          dc.selected = -1;
          dc.showSubsAfter = false;
          this.renderQuestGame();
          const nxt = dc.items[st.index];
          if (nxt) {
            this.pronunciation.speak(nxt.speakText || nxt.prompt, locale, 0.95);
          }
        });
        return;
      }
      if (st.kind === "ssw" && st.ssw) {
        const ssw = st.ssw;
        const scenarios = getRoleplayScenarios(this.studyLang);
        const sc = scenarios[ssw.scenarioIdx % scenarios.length];
        const speechLocale = getStudyLanguageMeta(this.studyLang).speechLang;
        const meterLabel = this.studyLang === "ja" ? "\u{1F647} Politeness Meter (Keigo)" : "\u{1F4AC} Politeness & Fluency Meter";
        if (ssw.stepIdx >= sc.steps.length) {
          this.renderQuestSummary(
            `\u{1F5E3}\uFE0F Roleplay: ${sc.title}`,
            `${meterLabel}: ${ssw.keigo}% \u2014 ${ssw.keigo >= 80 ? "Sangat Profesional & Natural!" : "Terus latih ungkapan sopan!"}`,
            st.score + ssw.keigo * 3
          );
          return;
        }
        const step = sc.steps[ssw.stepIdx];
        const chosen = ssw.selectedOpt !== null ? step.options[ssw.selectedOpt] : null;
        root.innerHTML = `
        <div class="quest-topbar">
          <button type="button" class="btn-back" id="q-back-btn">${this.tr("hud.backLobby")}</button>
          <span class="lobby-badge-plum">${sc.badge} \u2022 Tahap ${ssw.stepIdx + 1}/${sc.steps.length}</span>
          <span class="lobby-badge-gold">Skor: ${st.score}</span>
        </div>
        <div class="ssw-scenario-tabs">
          ${scenarios.map((s, i) => `<button type="button" class="dojo-mode-pill ${i === ssw.scenarioIdx ? "active" : ""}" data-ssw-sc="${i}">${s.badge}</button>`).join("")}
        </div>
        <div class="pop-card quest-card">
          <div style="font-size:0.78rem;color:var(--ink-soft);margin-bottom:8px;">\u{1F4CD} ${sc.setting}</div>
          <div class="ssw-meter-wrap">
            <span style="font-size:0.75rem;font-weight:800;">${meterLabel}</span>
            <div class="ssw-meter-bar"><div class="ssw-meter-fill" style="width:${Math.max(0, Math.min(100, ssw.keigo))}%"></div></div>
            <strong style="font-size:0.82rem;">${ssw.keigo}%</strong>
          </div>
          <div class="ssw-dialogue-box">
            <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px;">
              <strong style="font-size:0.82rem;">${step.speakerName}</strong>
              <button type="button" class="quick-pill-btn" id="q-ssw-speak">\u{1F50A} Dengar Dialog</button>
            </div>
            <div class="font-jp" style="font-size:1.18rem;font-weight:800;">${step.jp}</div>
            ${this.progress.settings.showRomaji ? `<div style="font-size:0.78rem;color:var(--ink-soft);margin-top:3px;">${step.romaji}</div>` : ""}
            <div style="font-size:0.84rem;margin-top:4px;">"${step.id}"</div>
          </div>
          <div style="display:flex;flex-direction:column;gap:8px;">
            ${step.options.map((opt, idx) => `
              <button type="button" class="ssw-option-btn" data-ssw-opt="${idx}" ${chosen ? "disabled" : ""} style="${chosen && ssw.selectedOpt === idx ? "background:var(--gold-soft);" : ""}">
                <span style="font-size:0.68rem;font-weight:800;color:var(--coral);">${opt.label}</span>
                <span class="font-jp" style="font-weight:800;font-size:0.98rem;">${opt.jp}</span>
                ${this.progress.settings.showRomaji ? `<span style="font-size:0.74rem;color:var(--ink-soft);">${opt.romaji}</span>` : ""}
              </button>`).join("")}
          </div>
          ${chosen ? `<div style="margin-top:12px;padding:12px;border-radius:14px;border:2px solid var(--border);background:${chosen.keigoDelta > 0 ? "var(--mint-soft)" : "var(--coral-soft)"};">
                  <div style="font-weight:800;font-size:0.84rem;">${chosen.keigoDelta >= 0 ? `+${chosen.keigoDelta}% Score` : `${chosen.keigoDelta}% Score`} \u2014 ${chosen.feedback}</div>
                  <div class="font-jp" style="margin-top:6px;font-weight:700;">\u{1F4AC} ${step.speakerName}: ${chosen.replySpeakerB.jp}</div>
                  <div style="font-size:0.78rem;color:var(--ink-soft);">"${chosen.replySpeakerB.id}"</div>
                  <div style="text-align:right;margin-top:8px;">
                    <button type="button" class="pop-btn" style="padding:8px 16px;background:var(--coral);color:#fff;font-weight:700;" id="q-ssw-next">${ssw.stepIdx + 1 >= sc.steps.length ? "Selesai & Nilai \u2192" : "Lanjut Dialog \u2192"}</button>
                  </div>
                </div>` : ""}
        </div>`;
        $("q-back-btn")?.addEventListener("click", () => this.switchScreen("TITLE"));
        $("q-ssw-speak")?.addEventListener("click", () => {
          if (this.studyLang === "ja") {
            this.quiz.speakDialog([{ speaker: step.speaker, text: step.jp }], 0.92);
          } else {
            this.pronunciation.speak(step.jp, speechLocale, 0.95);
          }
        });
        root.querySelectorAll("[data-ssw-sc]").forEach((btn) => {
          btn.addEventListener("click", () => {
            this.openSSWRoleplay(Number(btn.dataset.sswSc || 0));
          });
        });
        root.querySelectorAll("[data-ssw-opt]").forEach((btn) => {
          btn.addEventListener("click", () => {
            if (ssw.selectedOpt !== null) return;
            const pick = Number(btn.dataset.sswOpt);
            const opt = step.options[pick];
            if (!opt) return;
            ssw.selectedOpt = pick;
            ssw.keigo = Math.max(10, Math.min(100, ssw.keigo + opt.keigoDelta));
            if (opt.keigoDelta >= 10) {
              st.correct += 1;
              st.score += 160;
              this.addXp(30);
              this.audio.playSFX("quiz_correct");
            } else if (opt.keigoDelta > 0) {
              st.score += 80;
              this.addXp(15);
              this.audio.playSFX("keycap_thock");
            } else {
              this.audio.playSFX("quiz_wrong");
            }
            if (this.studyLang === "ja") {
              this.quiz.speakDialog([
                { speaker: step.speaker === "A" ? "B" : "A", text: opt.jp },
                { speaker: step.speaker, text: opt.replySpeakerB.jp }
              ], 0.92);
            } else {
              this.pronunciation.speak(opt.replySpeakerB.jp, speechLocale, 0.95);
            }
            this.renderQuestGame();
          });
        });
        $("q-ssw-next")?.addEventListener("click", () => {
          ssw.stepIdx += 1;
          ssw.selectedOpt = null;
          this.renderQuestGame();
        });
        return;
      }
      if (st.kind === "builder") {
        if (st.index >= st.sentences.length) {
          this.renderQuestSummary("\u{1F9E9} Susun Kalimat Selesai!", `Berhasil menyusun ${st.correct} dari ${st.sentences.length} kalimat.`, st.score);
          return;
        }
        const q = st.sentences[st.index];
        const showRomaji = this.progress.settings.showRomaji;
        root.innerHTML = `
        <div class="quest-topbar">
          <button type="button" class="btn-back" id="q-back-btn">${this.tr("hud.backLobby")}</button>
          <span class="lobby-badge-plum">Kalimat ${st.index + 1} / ${st.sentences.length}</span>
          <span class="lobby-badge-gold">Skor: ${st.score}</span>
        </div>
        <div class="pop-card quest-card">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:8px;">
            <span style="font-size:0.78rem;color:var(--ink-soft);font-weight:700;">Susun kalimat Bahasa Jepang untuk arti:</span>
            <button type="button" class="quick-pill-btn" id="q-speak-btn">\u{1F50A} Dengar</button>
          </div>
          <h2 style="margin:0 0 8px;font-size:1.35rem;font-weight:700;">"${q.indo}"</h2>
          <div class="quest-tile-zone" id="q-picked-zone">
            ${q.picked.length === 0 ? '<span style="color:var(--ink-muted);font-size:0.85rem;">Klik blok kata di bawah untuk menyusun kalimat...</span>' : ""}
            ${q.picked.map((tileIdx, pos) => `<button type="button" class="quest-tile quest-tile--picked" data-unpick="${pos}" ${q.checked ? "disabled" : ""}>${q.shuffled[tileIdx]}</button>`).join("")}
          </div>
          <div style="display:flex;flex-wrap:wrap;gap:8px;margin-bottom:16px;">
            ${q.shuffled.map((w, idx) => `<button type="button" class="quest-tile" data-pick="${idx}" ${q.checked || q.picked.includes(idx) ? "disabled" : ""}>${w}</button>`).join("")}
          </div>
          ${!q.checked ? `<div style="display:flex;justify-content:space-between;gap:10px;">
                  <button type="button" class="pop-btn" style="padding:9px 14px;background:var(--bg-subtle);font-weight:700;" id="q-clear-btn">Ulangi</button>
                  <button type="button" class="pop-btn" style="padding:9px 18px;background:var(--coral);color:#fff;font-weight:700;" id="q-check-btn" ${q.picked.length === 0 ? "disabled" : ""}>Periksa Kalimat</button>
                </div>` : `<div style="padding:14px;border-radius:14px;border:2px solid var(--border);background:${q.isCorrect ? "var(--mint-soft)" : "var(--coral-soft)"};">
                  <div style="font-weight:700;margin-bottom:4px;">${q.isCorrect ? "\u2705 Susunan Sempurna!" : "\u274C Belum Tepat"}</div>
                  <div class="font-jp" style="font-size:1.05rem;font-weight:800;">${q.answer.join(" ")}</div>
                  ${showRomaji ? `<div style="font-size:0.78rem;color:var(--ink-soft);margin-top:2px;">${q.romaji}</div>` : ""}
                  <div style="font-size:0.82rem;margin-top:6px;">${q.exp}</div>
                  <div style="text-align:right;margin-top:10px;">
                    <button type="button" class="pop-btn" style="padding:8px 16px;background:var(--coral);color:#fff;font-weight:700;" id="q-next-btn">${st.index + 1 >= st.sentences.length ? "Lihat Hasil \u2192" : "Kalimat Berikutnya \u2192"}</button>
                  </div>
                </div>`}
        </div>`;
        $("q-back-btn")?.addEventListener("click", () => this.switchScreen("TITLE"));
        $("q-speak-btn")?.addEventListener("click", () => this.quiz.speakJapanese(q.tts));
        $("q-clear-btn")?.addEventListener("click", () => {
          q.picked = [];
          this.renderQuestGame();
        });
        $("q-check-btn")?.addEventListener("click", () => {
          q.checked = true;
          q.isCorrect = q.picked.map((i) => q.shuffled[i]).join("") === q.answer.join("");
          if (q.isCorrect) {
            st.correct += 1;
            st.score += 150;
            this.addXp(25);
            this.audio.playSFX("quiz_correct");
            this.quiz.speakJapanese(q.tts);
          } else {
            this.audio.playSFX("quiz_wrong");
          }
          this.renderQuestGame();
        });
        $("q-next-btn")?.addEventListener("click", () => {
          st.index += 1;
          this.renderQuestGame();
        });
        root.querySelectorAll("[data-pick]").forEach((el) => {
          el.addEventListener("click", () => {
            const i = Number(el.dataset.pick);
            if (!q.picked.includes(i)) q.picked.push(i);
            this.renderQuestGame();
          });
        });
        root.querySelectorAll("[data-unpick]").forEach((el) => {
          el.addEventListener("click", () => {
            const pos = Number(el.dataset.unpick);
            q.picked.splice(pos, 1);
            this.renderQuestGame();
          });
        });
        return;
      }
      if (st.kind === "match") {
        if (st.matchedPairs >= st.totalPairs) {
          if (st.timerId != null) {
            window.clearInterval(st.timerId);
            st.timerId = null;
          }
          const bonus = Math.max(0, 300 - st.seconds * 5);
          this.renderQuestSummary("\u26A1 Cocok Cepat Selesai!", `Semua ${st.totalPairs} pasangan cocok dalam ${st.seconds} detik!`, st.score + bonus);
          return;
        }
        const m = String(Math.floor(st.seconds / 60)).padStart(2, "0");
        const s = String(st.seconds % 60).padStart(2, "0");
        root.innerHTML = `
        <div class="quest-topbar">
          <button type="button" class="btn-back" id="q-back-btn">${this.tr("hud.backLobby")}</button>
          <span class="lobby-badge-gold">\u23F1\uFE0F <span id="quest-match-timer">${m}:${s}</span> \u2022 ${st.matchedPairs}/${st.totalPairs}</span>
          <span class="lobby-badge-mint">Skor: ${st.score}</span>
        </div>
        <div class="pop-card quest-card">
          <div class="quest-match-grid">
            ${st.matchCards.map((c, idx) => {
          const cls = c.matched ? "is-matched" : st.wrongMatchPair.includes(idx) ? "is-wrong" : st.selectedMatchIdx === idx ? "is-selected" : "";
          return `<button type="button" class="quest-match-card ${cls}" data-mcard="${idx}">
                <span class="${c.side === "jp" ? "font-jp" : ""}" style="font-weight:700;font-size:${c.side === "jp" ? "1.15rem" : "0.82rem"};">${c.text}</span>
                ${c.side === "jp" && this.progress.settings.showRomaji && c.sub ? `<span style="font-size:0.7rem;opacity:0.8;margin-top:3px;">${c.sub}</span>` : ""}
              </button>`;
        }).join("")}
          </div>
        </div>`;
        $("q-back-btn")?.addEventListener("click", () => this.switchScreen("TITLE"));
        root.querySelectorAll("[data-mcard]").forEach((btn) => {
          btn.addEventListener("click", () => {
            const idx = Number(btn.dataset.mcard);
            const card = st.matchCards[idx];
            if (!card || card.matched || st.wrongMatchPair.length > 0) return;
            if (card.side === "jp") this.quiz.speakJapanese(card.tts);
            if (st.selectedMatchIdx === null) {
              st.selectedMatchIdx = idx;
              this.renderQuestGame();
              return;
            }
            if (st.selectedMatchIdx === idx) {
              st.selectedMatchIdx = null;
              this.renderQuestGame();
              return;
            }
            const prev = st.matchCards[st.selectedMatchIdx];
            if (prev.pairId === card.pairId && prev.side !== card.side) {
              prev.matched = true;
              card.matched = true;
              st.matchedPairs += 1;
              st.combo += 1;
              st.score += 100 + st.combo * 15;
              st.selectedMatchIdx = null;
              this.addXp(12);
              this.audio.playSFX("quiz_correct");
              this.renderQuestGame();
            } else {
              st.combo = 0;
              st.wrongMatchPair = [st.selectedMatchIdx, idx];
              st.selectedMatchIdx = null;
              this.audio.playSFX("quiz_wrong");
              this.renderQuestGame();
              window.setTimeout(() => {
                if (!this.questModeState) return;
                this.questModeState.wrongMatchPair = [];
                this.renderQuestGame();
              }, 520);
            }
          });
        });
        return;
      }
      if (st.index >= st.reviewItems.length) {
        this.renderQuestSummary("\u{1F4D6} Latihan Catatan Salah Selesai!", `Berhasil memperbaiki ${st.correct} dari ${st.reviewItems.length} soal.`, st.score);
        return;
      }
      const rq = st.reviewItems[st.index];
      root.innerHTML = `
      <div class="quest-topbar">
        <button type="button" class="btn-back" id="q-back-btn">${this.tr("hud.backLobby")}</button>
        <span class="lobby-badge-plum">Catatan Salah ${st.index + 1} / ${st.reviewItems.length}</span>
        <span class="lobby-badge-gold">Skor: ${st.score}</span>
      </div>
      <div class="pop-card quest-card">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px;">
          <span class="lobby-badge-subtle">${rq.category.toUpperCase()}</span>
          <button type="button" class="quick-pill-btn" id="q-rev-speak">\u{1F50A} Dengar</button>
        </div>
        <div style="text-align:center;padding:18px;background:var(--bg-subtle);border:2px solid var(--border);border-radius:16px;margin-bottom:16px;">
          <div class="font-jp" style="font-size:2.1rem;font-weight:800;">${rq.prompt}</div>
          <div style="font-size:0.85rem;color:var(--ink-soft);margin-top:4px;">${rq.promptSub || ""}</div>
        </div>
        <div style="display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px;">
          ${rq.answers.map((ans, idx) => {
        const bg = st.reviewAnswered ? idx === rq.correctIndex ? "var(--mint-soft)" : idx === st.reviewSelected ? "var(--coral-soft)" : "var(--bg-subtle)" : "var(--bg-surface)";
        return `<button type="button" class="pop-btn" style="padding:12px;text-align:left;background:${bg};font-weight:700;" data-rev="${idx}" ${st.reviewAnswered ? "disabled" : ""}>${ans}</button>`;
      }).join("")}
        </div>
        ${st.reviewAnswered ? `<div style="margin-top:14px;text-align:right;">
                <button type="button" class="pop-btn" style="padding:9px 18px;background:var(--coral);color:#fff;font-weight:700;" id="q-rev-next">${st.index + 1 >= st.reviewItems.length ? "Lihat Hasil \u2192" : "Soal Berikutnya \u2192"}</button>
              </div>` : ""}
      </div>`;
      $("q-back-btn")?.addEventListener("click", () => this.switchScreen("TITLE"));
      $("q-rev-speak")?.addEventListener("click", () => this.quiz.speakJapanese(rq.speakText || rq.prompt));
      root.querySelectorAll("[data-rev]").forEach((btn) => {
        btn.addEventListener("click", () => {
          if (st.reviewAnswered) return;
          const pick = Number(btn.dataset.rev);
          st.reviewAnswered = true;
          st.reviewSelected = pick;
          st.reviewLastCorrect = pick === rq.correctIndex;
          if (st.reviewLastCorrect) {
            st.correct += 1;
            st.score += 120;
            this.addXp(20);
            this.audio.playSFX("quiz_correct");
            this.progress.mistakes = (this.progress.mistakes || []).filter((m) => m.id !== rq.id);
            this.saveProgress();
            this.updateQuestHeaderUI();
          } else {
            this.audio.playSFX("quiz_wrong");
          }
          this.renderQuestGame();
        });
      });
      $("q-rev-next")?.addEventListener("click", () => {
        st.index += 1;
        st.reviewAnswered = false;
        st.reviewSelected = -1;
        this.renderQuestGame();
      });
    }
    renderQuestSummary(title, sub, score) {
      const root = $("quest-game-root");
      if (!root) return;
      this.audio.playSFX("victory_fanfare");
      root.innerHTML = `
      <div class="pop-card quest-card" style="text-align:center;">
        <div style="font-size:2.6rem;margin-bottom:8px;">\u{1F3C6}</div>
        <h2 style="margin:0;font-size:1.75rem;font-weight:700;">${title}</h2>
        <p style="color:var(--ink-soft);margin:8px 0 18px;">${sub}</p>
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:12px;margin-bottom:20px;">
          <div style="padding:14px;border-radius:16px;border:2px solid var(--border);background:var(--bg-subtle);">
            <div style="font-size:0.75rem;color:var(--ink-soft);">Skor Akhir</div>
            <div style="font-size:1.6rem;font-weight:800;color:var(--coral);">${score}</div>
          </div>
          <div style="padding:14px;border-radius:16px;border:2px solid var(--border);background:var(--gold-soft);">
            <div style="font-size:0.75rem;color:var(--ink-soft);">Total XP</div>
            <div style="font-size:1.6rem;font-weight:800;">${this.progress.totalXp.toLocaleString("id-ID")}</div>
          </div>
        </div>
        <button type="button" class="pop-btn" style="padding:11px 22px;background:var(--coral);color:#fff;font-weight:700;" id="q-sum-back">Kembali ke Lobby</button>
      </div>`;
      $("q-sum-back")?.addEventListener("click", () => this.switchScreen("TITLE"));
    }
  };
  window.addEventListener("DOMContentLoaded", () => {
    const game = new SchatetsuGame();
    game.init().catch((err) => console.error("Schatetsu init error:", err));
  });
})();
