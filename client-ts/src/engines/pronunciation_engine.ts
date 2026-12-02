// ============================================================================
// SCHATETSU — Audio Pronunciation & Shadowing Studio Engine
// Multi-tier text-to-speech reader:
//   Tier 1: Same-origin /api/tts neural voice synthesis (caches audio blobs, works even when OS has no Japanese/Asian voice packs)
//   Tier 2: Web Audio API decodeAudioData fallback (bypasses strict <audio> policies inside desktop WebView2)
//   Tier 3: Browser SpeechSynthesis with Chrome/Edge cancel-race protection & offline phonetic fallback
// ============================================================================

interface ShadowingResult {
  supported: boolean;
  transcript: string;
  score: number; // 0..100
  feedback: string;
}

export type VoiceAvailability = 'available' | 'missing' | 'loading' | 'unsupported';

const SPEAKER_PREFIX_RE =
  /(?:^|[\s\n|])(A:|B:|男の人:|女の人:|先生:|山田:|客:|店員:|役員:|広報部長:|社長:|企画部長:|上司:|佐藤:|部下:|採用責任者:)/g;

const SPEAKER_B_RE = /^(B:|女の人:|客:|部下:|採用責任者:)/;

export function sanitizeSpeechText(raw: string): string {
  if (!raw) return '';
  let text = raw
    // Strip UI emojis & bracketed section headers like 【リスニング — JLPT N5】
    .replace(/[🔊🐢🎙️💡⚠️⭐🔥💬⚡⚔️]/g, ' ')
    .replace(/【[^】]*】/g, ' ')
    // Replace quiz fill-in blanks with a brief natural spoken pause
    .replace(/[＿_]{2,}/g, ', ')
    .replace(/\r?\n+/g, '。 ')
    .replace(/\s{2,}/g, ' ')
    .trim();

  // If still empty (e.g., pure blank), return empty
  if (!text || /^[,.\s。、]+$/.test(text)) return '';
  return text;
}

function splitSpeechChunks(text: string, maxLen = 165): string[] {
  if (text.length <= maxLen) return [text];
  const rawParts = text.split(/(?<=[。！？.!?])\s*/).filter(Boolean);
  const chunks: string[] = [];
  let buf = '';
  for (const part of rawParts) {
    if (part.length > maxLen) {
      if (buf) {
        chunks.push(buf.trim());
        buf = '';
      }
      for (let i = 0; i < part.length; i += maxLen) {
        chunks.push(part.slice(i, i + maxLen).trim());
      }
      continue;
    }
    if ((buf + ' ' + part).trim().length > maxLen) {
      if (buf) chunks.push(buf.trim());
      buf = part;
    } else {
      buf = buf ? `${buf} ${part}` : part;
    }
  }
  if (buf.trim()) chunks.push(buf.trim());
  return chunks.length > 0 ? chunks : [text.slice(0, maxLen)];
}

/**
 * Provides unified multi-language pronunciation playback, 2-speaker dialog reading,
 * speed control (0.65x slow, 0.92x normal), and Web Speech mic shadowing checks.
 */
export class PronunciationEngine {
  private lastRate = 0.92;
  private warnedLocales = new Set<string>();
  private missingVoiceHandler: ((locale: string) => void) | null = null;

  private activeAudio: HTMLAudioElement | null = null;
  private activeWebAudioSource: AudioBufferSourceNode | null = null;
  private speechCtx: AudioContext | null = null;
  private playGeneration = 0;
  private speechTimer: number | null = null;
  private blobUrlCache = new Map<string, string>();
  private arrayBufCache = new Map<string, ArrayBuffer>();

  setRate(rate: number): void {
    this.lastRate = Math.max(0.55, Math.min(1.35, rate));
  }

  getRate(): number {
    return this.lastRate;
  }

  onMissingVoice(handler: (locale: string) => void): void {
    this.missingVoiceHandler = handler;
  }

  /**
   * Call during user gestures so HTMLAudio/AudioContext can play TTS reliably in WebView2 & Chrome.
   */
  unlock(): void {
    try {
      if (this.speechCtx && this.speechCtx.state === 'suspended') {
        this.speechCtx.resume().catch(() => {});
      }
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.getVoices();
      }
    } catch {
      // ignore
    }
  }

  getVoiceAvailability(locale = 'ja-JP'): VoiceAvailability {
    if (typeof window === 'undefined') return 'unsupported';
    // Server /api/tts is primary; OS check reflects local offline availability
    if (!('speechSynthesis' in window)) return 'unsupported';
    try {
      const voices = window.speechSynthesis.getVoices();
      if (!voices || voices.length === 0) return 'loading';
      const prefix = locale.split('-')[0].toLowerCase();
      return voices.some(v => v.lang.toLowerCase().startsWith(prefix)) ? 'available' : 'missing';
    } catch {
      return 'unsupported';
    }
  }

  stopAll(): void {
    this.playGeneration += 1;
    if (this.speechTimer != null) {
      window.clearTimeout(this.speechTimer);
      this.speechTimer = null;
    }
    if (this.activeAudio) {
      try {
        this.activeAudio.pause();
        this.activeAudio.currentTime = 0;
        this.activeAudio.src = '';
      } catch {
        // ignore
      }
      this.activeAudio = null;
    }
    if (this.activeWebAudioSource) {
      try {
        this.activeWebAudioSource.stop();
      } catch {
        // ignore
      }
      this.activeWebAudioSource = null;
    }
    try {
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
    } catch {
      // ignore
    }
  }

  /**
   * Speaks text clearly at the chosen speed in any BCP-47 speech locale.
   * Automatically handles multi-speaker dialogs, server neural /api/tts audio,
   * Web Audio fallback, and Chrome-safe offline SpeechSynthesis fallback.
   */
  speak(text: string, locale = 'ja-JP', rateOverride?: number, fallbackPhonetic?: string): boolean {
    if (typeof window === 'undefined') return false;

    const cleanRaw = (text || '').trim();
    if (!cleanRaw) return false;

    // Auto-detect multi-speaker dialogs (e.g. JLPT Choukai or SSW Kaiwa)
    const prefix = locale.split('-')[0].toLowerCase();
    if (prefix === 'ja' && SPEAKER_PREFIX_RE.test(cleanRaw)) {
      SPEAKER_PREFIX_RE.lastIndex = 0;
      const segments = cleanRaw
        .split(/(?=(?:A:|B:|男の人:|女の人:|先生:|山田:|客:|店員:|役員:|広報部長:|社長:|企画部長:|上司:|佐藤:|部下:|採用責任者:))/g)
        .map(s => s.trim())
        .filter(Boolean);
      if (segments.length > 1) {
        const parsed = segments
          .map((seg, idx) => {
            const isB = SPEAKER_B_RE.test(seg) || idx % 2 === 1;
            const cleaned = sanitizeSpeechText(
              seg.replace(
                /^(A:|B:|男の人:|女の人:|先生:|山田:|客:|店員:|役員:|広報部長:|社長:|企画部長:|上司:|佐藤:|部下:|採用責任者:)\s*/g,
                '',
              ),
            );
            return { speaker: (isB ? 'B' : 'A') as 'A' | 'B', text: cleaned };
          })
          .filter(l => l.text.length > 0);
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
        '',
      ),
    );
    if (!clean) return false;

    const rate = Math.max(0.55, Math.min(1.35, rateOverride ?? this.lastRate));
    this.stopAll();
    const gen = this.playGeneration;

    const chunks = splitSpeechChunks(clean, 165);
    void this.playSequenceWithFallback(
      chunks.map(c => ({ text: c, rate, pitch: 1.0 })),
      locale,
      gen,
      fallbackPhonetic,
    );
    return true;
  }

  /**
   * Speaks multi-speaker alternating dialog sequentially so speakers never cut off each other.
   */
  speakDialog(
    lines: Array<{ speaker: 'A' | 'B'; text: string }>,
    rateOverride?: number,
    locale = 'ja-JP',
  ): void {
    if (typeof window === 'undefined') return;
    const rate = Math.max(0.55, Math.min(1.35, rateOverride ?? this.lastRate));
    const items: Array<{ text: string; rate: number; pitch: number }> = [];
    for (const line of lines) {
      const cleaned = sanitizeSpeechText(line.text);
      if (!cleaned) continue;
      for (const chunk of splitSpeechChunks(cleaned, 165)) {
        items.push({
          text: chunk,
          rate: line.speaker === 'B' ? Math.min(1.35, rate * 1.03) : rate,
          pitch: line.speaker === 'B' ? 0.88 : 1.06,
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
  speakSlowClear(text: string, locale = 'ja-JP', fallbackPhonetic?: string): void {
    this.speak(text, locale, 0.65, fallbackPhonetic);
  }

  private async playSequenceWithFallback(
    items: Array<{ text: string; rate: number; pitch: number }>,
    locale: string,
    gen: number,
    fallbackPhonetic?: string,
  ): Promise<void> {
    for (let i = 0; i < items.length; i++) {
      if (this.playGeneration !== gen) return;
      const item = items[i];
      const okServer = await this.playServerTTSChunk(item.text, locale, item.rate, gen);
      if (this.playGeneration !== gen) return;
      if (!okServer) {
        // Play remaining segments via browser SpeechSynthesis fallback cleanly
        const remaining = items.slice(i);
        this.playBrowserSpeechFallback(remaining, locale, gen, fallbackPhonetic);
        return;
      }
      if (i < items.length - 1) {
        await new Promise(r => window.setTimeout(r, 110));
      }
    }
  }

  private async fetchTTSAudioBytes(text: string, locale: string): Promise<ArrayBuffer | null> {
    const key = `${locale}|${text}`;
    const existingBuf = this.arrayBufCache.get(key);
    if (existingBuf) return existingBuf;

    try {
      const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
      const timeoutId = controller ? window.setTimeout(() => controller.abort(), 6000) : 0;
      const url = `/api/tts?lang=${encodeURIComponent(locale)}&text=${encodeURIComponent(text)}`;
      const res = await fetch(url, controller ? { signal: controller.signal } : undefined);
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

  private async playServerTTSChunk(text: string, locale: string, rate: number, gen: number): Promise<boolean> {
    const buf = await this.fetchTTSAudioBytes(text, locale);
    if (!buf || this.playGeneration !== gen) return false;

    const key = `${locale}|${text}`;
    let blobUrl = this.blobUrlCache.get(key);
    if (!blobUrl) {
      blobUrl = URL.createObjectURL(new Blob([buf], { type: 'audio/mpeg' }));
      this.blobUrlCache.set(key, blobUrl);
    }

    // Primary playback via HTMLAudioElement (preservesPitch + native MP3 decoding)
    const htmlPlayed = await new Promise<boolean>(resolve => {
      if (this.playGeneration !== gen) {
        resolve(false);
        return;
      }
      const audio = new Audio();
      audio.preload = 'auto';
      audio.src = blobUrl!;
      audio.playbackRate = rate;
      try {
        (audio as HTMLAudioElement & { preservesPitch?: boolean }).preservesPitch = true;
      } catch {
        // ignore
      }
      this.activeAudio = audio;
      let done = false;
      const finish = (ok: boolean) => {
        if (done) return;
        done = true;
        if (this.activeAudio === audio) this.activeAudio = null;
        resolve(ok);
      };
      audio.onended = () => finish(true);
      audio.onerror = () => finish(false);
      const p = audio.play();
      if (p && typeof p.catch === 'function') {
        p.catch(() => finish(false));
      }
    });

    if (htmlPlayed) return true;
    if (this.playGeneration !== gen) return false;

    // Fallback via Web Audio API decodeAudioData (works if <audio>.play was blocked)
    return this.playBufferViaWebAudio(buf.slice(0), rate, gen);
  }

  private async playBufferViaWebAudio(buf: ArrayBuffer, rate: number, gen: number): Promise<boolean> {
    try {
      const AC = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AC) return false;
      if (!this.speechCtx) {
        this.speechCtx = new AC();
      }
      if (this.speechCtx.state === 'suspended') {
        await this.speechCtx.resume();
      }
      const decoded = await this.speechCtx.decodeAudioData(buf);
      if (this.playGeneration !== gen) return false;

      return await new Promise<boolean>(resolve => {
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

  private playBrowserSpeechFallback(
    items: Array<{ text: string; rate: number; pitch: number }>,
    locale: string,
    gen: number,
    fallbackPhonetic?: string,
  ): void {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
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
      // ignore
    }

    // Small 45ms gap avoids Chromium cancel()+speak() race where new utterances are dropped
    this.speechTimer = window.setTimeout(() => {
      if (this.playGeneration !== gen) return;
      try {
        if (synth.paused) synth.resume();
        const voices = synth.getVoices();
        const prefix = locale.split('-')[0].toLowerCase();
        const matched = voices.find(v => v.lang.toLowerCase().startsWith(prefix));
        const englishVoice = voices.find(v => v.lang.toLowerCase().startsWith('en'));

        for (const item of items) {
          let speakStr = item.text;
          let targetLang = locale;
          let chosenVoice = matched;

          // If OS has no native voice for non-Latin script (e.g. Windows without ja-JP pack),
          // read the ASCII phonetic/romaji text through an available English OS voice instead of failing silently!
          if (!matched && voices.length > 0 && prefix !== 'en') {
            if (!this.warnedLocales.has(locale)) {
              this.warnedLocales.add(locale);
              this.missingVoiceHandler?.(locale);
            }
            if (fallbackPhonetic && /[a-zA-Z]/.test(fallbackPhonetic)) {
              speakStr = fallbackPhonetic.replace(/\s*\([^)]*\)/g, '').trim();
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
        // ignore speech synthesis errors
      }
    }, 45);
  }

  /**
   * Runs a quick 4.2-second shadowing recognition attempt via browser SpeechRecognition
   * when available, falling back cleanly when unavailable.
   */
  async runShadowingCheck(expectedText: string, locale = 'ja-JP'): Promise<ShadowingResult> {
    if (typeof window === 'undefined') {
      return { supported: false, transcript: '', score: 0, feedback: 'Browser audio tidak tersedia.' };
    }
    const win = window as unknown as {
      SpeechRecognition?: new () => {
        lang: string;
        interimResults: boolean;
        maxAlternatives: number;
        onresult: ((ev: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
        onerror: (() => void) | null;
        onend: (() => void) | null;
        start: () => void;
        stop: () => void;
      };
      webkitSpeechRecognition?: new () => {
        lang: string;
        interimResults: boolean;
        maxAlternatives: number;
        onresult: ((ev: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
        onerror: (() => void) | null;
        onend: (() => void) | null;
        start: () => void;
        stop: () => void;
      };
    };

    const Rec = win.SpeechRecognition || win.webkitSpeechRecognition;
    if (!Rec) {
      return {
        supported: false,
        transcript: '',
        score: 80,
        feedback: 'Mode Shadowing Mandiri aktif (SpeechRecognition tidak tersedia di browser ini — ucapkan lantang mengikuti audio 0.65x!).',
      };
    }

    return new Promise<ShadowingResult>(resolve => {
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
          // ignore
        }
        resolve({
          supported: true,
          transcript: '',
          score: 0,
          feedback: 'Tidak ada suara terdeteksi. Pastikan mikrofon aktif dan ucapkan lebih dekat.',
        });
      }, 4200);

      rec.onresult = ev => {
        if (settled) return;
        settled = true;
        window.clearTimeout(timer);
        const spoken = String(ev.results?.[0]?.[0]?.transcript || '').trim();
        const score = this.computeSimilarityScore(expectedText, spoken);
        const feedback =
          score >= 80
            ? `Sangat Jelas! Terdengar: "${spoken}"`
            : score >= 45
              ? `Bagus, cukup mirip! Terdengar: "${spoken}"`
              : `Coba ulangi pelan (0.65x). Terdengar: "${spoken}"`;
        resolve({ supported: true, transcript: spoken, score, feedback });
      };

      rec.onerror = () => {
        if (settled) return;
        settled = true;
        window.clearTimeout(timer);
        resolve({
          supported: false,
          transcript: '',
          score: 75,
          feedback: 'Izin mikrofon dilewati. Gunakan tombol 0.65x dan ucapkan berulang dengan lantang!',
        });
      };

      try {
        rec.start();
      } catch {
        settled = true;
        window.clearTimeout(timer);
        resolve({
          supported: false,
          transcript: '',
          score: 75,
          feedback: 'Latih pelafalan mandiri dengan mengikuti tempo 0.65x.',
        });
      }
    });
  }

  private computeSimilarityScore(expected: string, actual: string): number {
    const a = expected.toLowerCase().replace(/[\s。、,.!?！？]/g, '');
    const b = actual.toLowerCase().replace(/[\s。、,.!?！？]/g, '');
    if (!a || !b) return 0;
    if (a === b) return 100;
    let matches = 0;
    for (const ch of b) {
      if (a.includes(ch)) matches++;
    }
    return Math.min(98, Math.max(25, Math.round((matches / Math.max(a.length, b.length)) * 100)));
  }
}
