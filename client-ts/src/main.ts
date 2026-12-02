// ============================================================================
// SCHATETSU — Main Game Controller
// Polyglot International Exam Fighting Game Engine (9 Languages, 5 Tiers)
// ============================================================================

import { AudioEngine } from './audio';
import { EffectsEngine } from './effects';
import { PhysicsSimEngine } from './engines/physics_sim';
import { PronunciationEngine } from './engines/pronunciation_engine';
import { RhythmTimingEngine } from './engines/rhythm_engine';
import { WebGLAuraEngine } from './engines/webgl_fx';
import { FighterRenderer, STAGES, StageTheme } from './fighters';
import { getRoleplayScenarios, RADICAL_BUILD_PUZZLES, renderMechaZukanCatalog } from './features';
import { applyDomTranslations, I18nKey, normalizeLanguage, pickMeaning, t } from './i18n';
import { getLocalizedSkillCopy, getStudyLanguageMeta, loadStudyLanguagePack, MULTILANG_BANKS, normalizeStudyLanguage, STUDY_LANGUAGES, StudyLanguage } from './multilang_bank';
import { getCharacterPortraitUrl } from './portraits';
import { QuizEngine } from './quiz';
import {
  Achievement,
  AppLanguage,
  AuthSession,
  BattleLogEntry,
  BattleState,
  CampaignLevelData,
  CharacterData,
  CourseLevel,
  DojoState,
  ELEMENT_COLORS,
  ElementType,
  FighterState,
  GameData,
  GameScreen,
  GameSettings,
  JLPTGameMode,
  JLPTLevelData,
  JLPTRecord,
  JLPTTier,
  PlayerProgress,
  QuizQuestion,
  QuizStats,
  QuizType,
  Skill,
  SkillType,
  StatusEffect,
  TextbookData,
} from './types';

// ---------------------------------------------------------------------------
// Constants & Helpers
// ---------------------------------------------------------------------------
function escapeHtml(raw: string): string {
  return String(raw || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

const STORAGE_KEY_BASE = 'schatetsu_progress_v4';
const CAMPAIGN_KEY_BASE = 'schatetsu_campaign_cleared_v4';
const JLPT_KEY_BASE = 'schatetsu_exam_records_v4';
const AUTH_SESSION_KEY = 'schatetsu_auth_session_v2';
const REMEMBERED_NAME_KEY = 'schatetsu_remember_name_v2';
const REMEMBER_PREF_KEY = 'schatetsu_remember_pref_v2';
const STUDY_LANG_KEY = 'schatetsu_study_lang_v2';
const DB_RESET_MARKER = 'schatetsu_db_reset_v4';

const ELEMENT_EMOJI: Record<string, string> = {
  fire: '🔥',
  water: '💧',
  earth: '🌿',
  wind: '🌪️',
  lightning: '⚡',
  ice: '❄️',
  dark: '🌑',
  light: '✨',
};

const DEFAULT_ACHIEVEMENTS: Achievement[] = [
  { id: 'first_win', name: 'First Victory', nameJp: '初勝利', description: 'Win your first battle', unlockedAt: null, icon: '🏆' },
  { id: 'combo_5', name: 'Combo Master', nameJp: '連撃達人', description: 'Reach a 5x quiz combo', unlockedAt: null, icon: '🔥' },
  { id: 'combo_10', name: 'Unstoppable', nameJp: '無双', description: 'Reach a 10x quiz combo', unlockedAt: null, icon: '⚡' },
  { id: 'kana_learner', name: 'Kana Initiate', nameJp: '仮名入門', description: 'Answer 20 questions', unlockedAt: null, icon: 'あ' },
  { id: 'kanji_warrior', name: 'Kanji Blade', nameJp: '漢字剣士', description: 'Master 5 kanji items', unlockedAt: null, icon: '剣' },
  { id: 'story_clear', name: 'Dojo Champion', nameJp: '道場制覇', description: 'Clear Story Mode', unlockedAt: null, icon: '👑' },
];

const COURSE_LEVEL_META: Record<CourseLevel, {
  diff: GameSettings['difficulty'];
  code: string;
  tier: string;
  ranks: string[];
  timer: number;
  quizScale: number;
  cpuMult: number;
  bossHpMult: number;
  telegraphMs: number;
  xpMult: number;
  bossIdx: number;
}> = {
  1: { diff: 'beginner',     code: 'Beginner',     tier: 'Lv.1 • A1/N5',    ranks: ['N5'], timer: 15, quizScale: 2, cpuMult: 0.80, bossHpMult: 1.00, telegraphMs: 760, xpMult: 1.00, bossIdx: 1 },
  2: { diff: 'intermediate', code: 'Intermediate', tier: 'Lv.2 • A2/N4',    ranks: ['N4'], timer: 12, quizScale: 3, cpuMult: 1.02, bossHpMult: 1.15, telegraphMs: 640, xpMult: 1.20, bossIdx: 17 },
  3: { diff: 'hard',         code: 'Hard',         tier: 'Lv.3 • B1/N3',    ranks: ['N3'], timer: 9,  quizScale: 4, cpuMult: 1.25, bossHpMult: 1.32, telegraphMs: 520, xpMult: 1.45, bossIdx: 36 },
  4: { diff: 'ultra',        code: 'Ultra',        tier: 'Lv.4 • B2/N2',    ranks: ['N2'], timer: 7,  quizScale: 5, cpuMult: 1.45, bossHpMult: 1.52, telegraphMs: 430, xpMult: 1.75, bossIdx: 55 },
  5: { diff: 'native',       code: 'Native Level', tier: 'Lv.5 • C1-C2/N1', ranks: ['N1'], timer: 5,  quizScale: 5, cpuMult: 1.65, bossHpMult: 1.75, telegraphMs: 360, xpMult: 2.10, bossIdx: 72 },
};

const DIFF_TO_COURSE_LEVEL: Record<GameSettings['difficulty'], CourseLevel> = {
  beginner: 1,
  intermediate: 2,
  hard: 3,
  ultra: 4,
  native: 5,
};

function normalizeDifficulty(raw?: string | null): GameSettings['difficulty'] {
  if (raw === 'easy' || raw === 'beginner') return 'beginner';
  if (raw === 'normal' || raw === 'intermediate') return 'intermediate';
  if (raw === 'hard' || raw === 'ultra' || raw === 'native') return raw;
  return 'beginner';
}

const PLAYER_NAME_RE = /^[a-zA-Z0-9][a-zA-Z0-9 _-]{1,22}[a-zA-Z0-9]$/;

function isValidPlayerName(raw?: string | null): boolean {
  const trimmed = (raw || '').trim().replace(/\s+/g, ' ');
  if (!PLAYER_NAME_RE.test(trimmed)) return false;
  const low = trimmed.toLowerCase();
  return !(
    low === 'guest' ||
    low.startsWith('guest_') ||
    low.startsWith('guest-') ||
    low === 'offline_private' ||
    low === 'local_anon' ||
    low === 'anon' ||
    low === 'anonymous'
  );
}

function defaultSettings(): GameSettings {
  return {
    bgmVolume: 0.35,
    sfxVolume: 0.65,
    bgmMuted: false,
    language: 'id',
    studyLanguage: 'ja',
    difficulty: 'beginner',
    showRomaji: true,
    showFurigana: true,
    showHints: true,
    showMultiSubs: true,
    secondarySubLang: 'auto',
    autoPronounce: false,
    ttsRate: 0.92,
    autoAdvanceMs: 0,
    showKeyHints: true,
    vfxLevel: 'normal',
    screenShake: true,
    particleEffects: true,
    bloomEnabled: true,
    quizTimeLimit: 0,
    fullscreen: false,
  };
}

function defaultProgress(): PlayerProgress {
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
    lastPlayedDate: '',
    dailyCount: 0,
    dailyStreak: 1,
    partnerId: 'shiba',
    unlockedStamps: [],
    achievements: DEFAULT_ACHIEVEMENTS.map(a => ({ ...a })),
    settings: defaultSettings(),
  };
}

function $(id: string): HTMLElement | null {
  return document.getElementById(id);
}

// ---------------------------------------------------------------------------
// Tactical Movement Missions ("1 Misi = 1 Serangan atau 1 Gerakan")
// ---------------------------------------------------------------------------
const MOVEMENT_MISSIONS: Array<{ id: 'move_advance' | 'move_retreat' | 'move_focus'; key: string; quizType: Skill['quiz_type'] }> = [
  { id: 'move_advance', key: 'Q', quizType: 'hiragana_read' },
  { id: 'move_retreat', key: 'E', quizType: 'katakana_read' },
  { id: 'move_focus',   key: 'R', quizType: 'vocab_translate' },
];

// ---------------------------------------------------------------------------
// Main Application Class
// ---------------------------------------------------------------------------
class SchatetsuGame {
  private audio = new AudioEngine();
  private effects = new EffectsEngine();
  private renderer = new FighterRenderer();
  private physicsSim = new PhysicsSimEngine();
  private pronunciation = new PronunciationEngine();
  private rhythmEngine = new RhythmTimingEngine();
  private webglAura = new WebGLAuraEngine();
  private authSession: AuthSession | null = this.loadStoredAuthSession();
  private data!: GameData;
  private progress: PlayerProgress = this.loadProgress();
  private quiz!: QuizEngine;

  private screen: GameScreen = 'GATE';
  private battle: BattleState | null = null;
  private dojo: DojoState = {
    category: 'hiragana',
    currentQuestion: null,
    questionsAnswered: 0,
    questionsCorrect: 0,
    streak: 0,
    bestStreak: 0,
    sessionStartTime: Date.now(),
  };

  private selectedP1Index = 0;
  private selectedCpuIndex = 4;
  private selectedStageIndex = 0;
  private charFilterElement: ElementType | 'all' = 'all';
  private selectedCourseLevel: CourseLevel = 1;
  private selectedBookId: string | null = 'minna_1';
  private battleBookId: string | null = null;
  private selectedJlptTier: JLPTTier = 'N5';
  private activeJlptTier: JLPTTier | null = null;
  private activeJlptMode: JLPTGameMode = 'gauntlet';
  private jlptSurvivalLives = 3;
  private jlptScore = 0;
  private jlptBlitzTimer = 60;
  private jlptRecords: Record<JLPTTier, JLPTRecord> = this.loadJlptRecords();
  private campaignCleared: number[] = this.loadCampaignCleared();
  private activeCampaignLevel: CampaignLevelData | null = null;
  private selectedCampaignArc = 0; // 0 = All 45
  private isStoryMode = false;
  private storyStage = 0;
  private readonly storyBossIds = [1, 9, 17, 25, 37];

  private dojoCardIndex = 0;
  private dojoFlipped = false;
  private dojoPracticeMode = false;
  private dojoSubMode: 'card' | 'kakitori' | 'radical' = 'card';
  private radicalPuzzleIdx = 0;
  private radicalPicked: string[] = [];
  private radicalChecked = false;
  private kakitoriBound = false;
  private zukanFilter: ElementType | 'all' = 'all';
  private zukanQuery = '';
  private studyLang: StudyLanguage = normalizeStudyLanguage(localStorage.getItem(STUDY_LANG_KEY));
  private nonJaDojoCat: 'all' | 'script' | 'vocab' | 'grammar' | 'reading' = 'all';
  private langSelectReturnTo: GameScreen = 'GATE';

  private glossaryCategory:
    | 'all'
    | 'bookmarks'
    | 'hiragana'
    | 'katakana'
    | 'vocabulary'
    | 'kanji'
    | 'grammar'
    | 'it_tech'
    | 'mensetsu' = 'all';
  private glossaryJlpt: 'ALL' | JLPTTier = 'ALL';
  private glossaryQuery = '';
  private isCozyNight = localStorage.getItem('schatetsu_theme_v2') === 'cozy-night';
  private questModeState: {
    kind: 'builder' | 'match' | 'review' | 'ssw' | 'pronounce' | 'dictation';
    index: number;
    score: number;
    correct: number;
    combo: number;
    seconds: number;
    timerId: number | null;
    sentences: Array<{ indo: string; answer: string[]; tiles: string[]; shuffled: string[]; picked: number[]; checked: boolean; isCorrect: boolean; romaji: string; exp: string; tts: string }>;
    matchCards: Array<{ pairId: number; side: 'jp' | 'id'; text: string; sub: string; tts: string; matched: boolean }>;
    selectedMatchIdx: number | null;
    wrongMatchPair: number[];
    totalPairs: number;
    matchedPairs: number;
    reviewItems: QuizQuestion[];
    reviewAnswered: boolean;
    reviewLastCorrect: boolean;
    reviewSelected: number;
    ssw?: { scenarioIdx: number; stepIdx: number; keigo: number; selectedOpt: number | null };
    pronounce?: {
      items: Array<{ text: string; reading: string; primary: string; secondary: string; locale: string }>;
      idx: number;
      rate: number;
      micBusy: boolean;
      shadowFeedback: string;
      shadowScore: number | null;
    };
    dictation?: {
      items: QuizQuestion[];
      answered: boolean;
      selected: number;
      showSubsAfter: boolean;
    };
  } | null = null;
  private cpuTelegraphTimeout: number | null = null;
  private battleTimers: number[] = [];
  private matchEnded = false;
  private openedSettingsFromGate = false;
  private jlptMockTestMode = false;
  private quizVoiceRate = 0.92;
  private autoAdvanceTimeout: number | null = null;
  private partnerShieldUsed = false;
  private finisherTriggered = false;
  private cpuEnraged = false;
  private playerFever = 0;
  private overdriveTurns = 0;
  private partnerAssistCd = 0;
  private activeBattleEvent: { id: 'surge' | 'wind' | 'shield'; label: string; turnsLeft: number } | null = null;
  private pendingQuizAction: { correct: boolean; timeMs: number } | null = null;

  private activeQuiz: QuizQuestion | null = null;
  private activeQuizSkill: Skill | null = null;
  private quizStartTime = 0;
  private quizRemaining = 10;
  private quizTotal = 10;
  private quizAnswered = false;
  private learnedWordsInBattle: string[] = [];

  private playerPosBuffAtk = 1.0;
  private cpuPosBuffAtk = 1.0;
  private battleTimerAcc = 0;
  private lastFrameTime = performance.now();
  private totalTime = 0;

  // WebAssembly native combat, physics & SRS/AI engines
  private wasmCombat: {
    calc_speed_bonus: (timeMs: number) => number;
    calc_xp: (baseXp: number, timeMs: number, combo: number) => number;
    calc_damage: (baseDmg: number, atk: number, def: number, combo: number, timeMs: number, buffPct: number) => number;
  } | null = null;

  private wasmSrsAi: {
    sm2_next_interval: (prevDays: number, rep: number, easeX100: number, correct: number) => number;
    ai_decide_action: (hpPct: number, pHpPct: number, ki: number, dist: number, turn: number, blocking: number) => number;
  } | null = null;

  private activityLog: Array<{ icon: string; text: string; time: string }> = [];

  private resetLegacyLocalDbOnce(): void {
    try {
      if (localStorage.getItem(DB_RESET_MARKER) === '1') return;
      const toRemove: string[] = [];
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i);
        if (k && (k.startsWith('nihongo_') || k.includes('_v1') || k.includes('_v2') || k.includes('_v3'))) {
          toRemove.push(k);
        }
      }
      toRemove.forEach(k => localStorage.removeItem(k));
      sessionStorage.clear();
      this.authSession = null;
      localStorage.setItem(DB_RESET_MARKER, '1');
    } catch {
      // ignore storage errors
    }
  }

  async init(): Promise<void> {
    try {
      this.updateLoading(20, 'Loading Schatetsu Database...');
      this.resetLegacyLocalDbOnce();
      const guessedLang = normalizeStudyLanguage(localStorage.getItem(STUDY_LANG_KEY));

      // Fetch auth session, core datasets, and active language pack in parallel for instant startup
      const [, loadedData] = await Promise.all([
        this.ensureAuthSession(),
        this.loadAllData(),
        loadStudyLanguagePack(guessedLang),
      ]);

      // Reload user-isolated state after auth session initialization
      this.progress = this.loadProgress();
      this.selectedCourseLevel = DIFF_TO_COURSE_LEVEL[normalizeDifficulty(this.progress.settings.difficulty)];
      this.studyLang = normalizeStudyLanguage(
        this.progress.settings.studyLanguage ||
          localStorage.getItem(this.getUserStorageKey(STUDY_LANG_KEY)) ||
          localStorage.getItem(STUDY_LANG_KEY),
      );
      this.progress.settings.studyLanguage = this.studyLang;
      this.campaignCleared = this.loadCampaignCleared();
      this.jlptRecords = this.loadJlptRecords();
      this.quizVoiceRate = this.progress.settings.ttsRate ?? 0.92;
      this.pronunciation.setRate(this.quizVoiceRate);
      this.pronunciation.onMissingVoice(locale => {
        this.audio.playSFX('select');
        this.showToast(`Voice OS (${locale}) belum tersedia — gunakan mode baca & audio bantu.`, '🔊');
      });
      document.documentElement.classList.toggle('hide-key-hints', this.progress.settings.showKeyHints === false);
      document.documentElement.dataset.vfx = this.progress.settings.vfxLevel || 'normal';

      this.data = loadedData;
      if (this.studyLang !== guessedLang) {
        await loadStudyLanguagePack(this.studyLang);
      }
      this.quiz = new QuizEngine(this.data, this.progress);
      this.quiz.setPronunciationEngine(this.pronunciation);
      this.quiz.setStudyLanguage(this.studyLang);
      this.quiz.recomputeCategoryMastery();

      this.updateLoading(75, 'Memuat Game Engines...');
      this.initWasmEngine();
      this.physicsSim.init();
      this.webglAura.mount($('battle-webgl-canvas') as HTMLCanvasElement | null);
      this.initResizeHandler();
      this.updateDailyStreakOnLoad();
      this.applyTheme();
      this.updateStudyLanguageUI();
      this.changeLanguage(this.progress.settings.language, true);
      this.bindUIEvents();
      this.bindKeyboard();
      this.updateAuthStatusUI();

      // Defer AudioContext unlock to genuine user gestures and keep listeners active until running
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
            window.removeEventListener('pointerdown', unlockAudio, true);
            window.removeEventListener('keydown', unlockAudio, true);
          }
        }).catch(() => {});
      };
      window.addEventListener('pointerdown', unlockAudio, { capture: true });
      window.addEventListener('keydown', unlockAudio, { capture: true });

      this.updateLoading(100, 'Ready — 準備完了!');
      const loadEl = $('screen-loading');
      if (loadEl) {
        loadEl.classList.remove('active');
        loadEl.style.display = 'none';
      }
      this.switchScreen('GATE');
      this.syncFromServer();
      requestAnimationFrame(t => this.loop(t));

      window.setTimeout(() => {
        if ('serviceWorker' in navigator) {
          navigator.serviceWorker.getRegistrations().then(regs => {
            regs.forEach(r => r.unregister().catch(() => {}));
          }).catch(() => {});
        }
        if ('caches' in window) {
          caches.keys().then(keys => keys.forEach(k => caches.delete(k))).catch(() => {});
        }
      }, 100);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      this.updateLoading(100, `Load error: ${msg}`);
      console.error('Schatetsu init failed:', err);
    }
  }

  private initWasmEngine(): void {
    fetch('dist/combat_engine.wasm')
      .then(r => (r.ok ? r.arrayBuffer() : Promise.reject(new Error('wasm fetch failed'))))
      .then(buf => WebAssembly.instantiate(buf))
      .then(res => {
        const exp = res.instance.exports as unknown as typeof this.wasmCombat;
        if (exp && typeof exp.calc_damage === 'function') {
          this.wasmCombat = exp;
        }
      })
      .catch(() => {
        // Fallback math used transparently if running without WASM fetch support
      });

    fetch('dist/srs_ai_engine.wasm')
      .then(r => (r.ok ? r.arrayBuffer() : Promise.reject(new Error('srs_ai wasm fetch failed'))))
      .then(buf => WebAssembly.instantiate(buf))
      .then(res => {
        const exp = res.instance.exports as unknown as typeof this.wasmSrsAi;
        if (exp && typeof exp.ai_decide_action === 'function') {
          this.wasmSrsAi = exp;
          this.quiz?.setWasmSrsIntervalFn(exp.sm2_next_interval);
        }
      })
      .catch(() => {});
  }

  private updateLoading(pct: number, status: string): void {
    const fill = $('loading-bar-fill');
    const st = $('loading-status');
    const pc = $('loading-percent');
    if (fill) fill.style.width = `${pct}%`;
    if (st) st.textContent = status;
    if (pc) pc.textContent = `${pct}%`;
  }

  private async loadAllData(): Promise<GameData> {
    const fetchJson = async <T>(url: string): Promise<T[]> => {
      const res = await fetch(url);
      if (!res.ok) throw new Error(`Failed loading ${url}`);
      return (await res.json()) as T[];
    };

    const [hiragana, katakana, vocabulary, kanji, grammar, characters, textbooks, jlptLevels, campaignLevels] = await Promise.all([
      fetchJson<GameData['hiragana'][number]>('data/hiragana.json'),
      fetchJson<GameData['katakana'][number]>('data/katakana.json'),
      fetchJson<GameData['vocabulary'][number]>('data/vocabulary.json'),
      fetchJson<GameData['kanji'][number]>('data/kanji.json'),
      fetchJson<GameData['grammar'][number]>('data/grammar.json'),
      fetchJson<CharacterData>('data/characters.json'),
      fetchJson<TextbookData>('data/textbooks.json'),
      fetchJson<JLPTLevelData>('data/jlpt_levels.json'),
      fetchJson<CampaignLevelData>('data/campaign_levels.json'),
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
  private addBattleTimer(fn: () => void, ms: number): number {
    const id = window.setTimeout(() => {
      this.battleTimers = this.battleTimers.filter(t => t !== id);
      fn();
    }, ms);
    this.battleTimers.push(id);
    return id;
  }

  private clearBattleTimers(): void {
    this.battleTimers.forEach(id => window.clearTimeout(id));
    this.battleTimers = [];
    if (this.cpuTelegraphTimeout !== null) {
      window.clearTimeout(this.cpuTelegraphTimeout);
      this.cpuTelegraphTimeout = null;
    }
    if (this.autoAdvanceTimeout !== null) {
      window.clearTimeout(this.autoAdvanceTimeout);
      this.autoAdvanceTimeout = null;
    }
    $('vs-splash')?.classList.remove('active');
    $('round-announce')?.classList.remove('active');
    const fin = $('finisher-modal');
    if (fin) fin.style.display = 'none';
    const explainCard = $('quiz-explain-card');
    if (explainCard) explainCard.style.display = 'none';
    try {
      this.pronunciation.stopAll();
    } catch {
      // ignore
    }
  }

  private initResizeHandler(): void {
    window.addEventListener('resize', () => {
      if (this.screen === 'BATTLE' || this.screen === 'QUIZ') {
        this.resizeBattleCanvas(false);
      }
    });
  }

  // ---------------------------------------------------------------------------
  // Screen Transitions
  // ---------------------------------------------------------------------------
  private hasValidPlayerSession(): boolean {
    return Boolean(this.authSession && isValidPlayerName(this.authSession.username) && this.authSession.userId);
  }

  private switchScreen(target: GameScreen): void {
    this.audio.ensureResumed();
    if (
      target !== 'GATE' &&
      !(target === 'SETTINGS' && this.openedSettingsFromGate) &&
      !this.hasValidPlayerSession()
    ) {
      target = 'GATE';
    }
    if ((this.screen === 'BATTLE' || this.screen === 'QUIZ') && target !== 'BATTLE' && target !== 'QUIZ') {
      this.clearBattleTimers();
      this.pendingQuizAction = null;
    }
    if (this.screen === 'QUEST_GAME' && target !== 'QUEST_GAME' && this.questModeState?.timerId != null) {
      window.clearInterval(this.questModeState.timerId);
      this.questModeState.timerId = null;
    }
    this.screen = target;

    const map: Record<GameScreen, string> = {
      GATE: 'screen-gate',
      LANG_SELECT: 'screen-langselect',
      TITLE: 'screen-title',
      CHARACTER_SELECT: 'screen-charselect',
      LIBRARY: 'screen-library',
      GLOSSARY: 'screen-glossary',
      JLPT: 'screen-jlpt',
      CAMPAIGN: 'screen-campaign',
      BATTLE: 'screen-battle',
      QUIZ: 'screen-quiz',
      QUEST_GAME: 'screen-quest-game',
      VICTORY: 'screen-victory',
      DOJO: 'screen-dojo',
      PROGRESS: 'screen-progress',
      SETTINGS: 'screen-settings',
      PAUSE: 'screen-settings',
    };

    document.querySelectorAll('.screen').forEach(el => {
      if (el.id !== 'screen-loading') {
        el.classList.remove('active');
      }
    });

    if (target === 'QUIZ') {
      $('screen-battle')?.classList.add('active');
      $('screen-quiz')?.classList.add('active');
    } else {
      $(map[target])?.classList.add('active');
    }

    if (target === 'GATE') {
      this.updateGateUI();
    }
    if (target === 'LANG_SELECT') {
      this.renderLangSelect();
    }
    if (target === 'TITLE') {
      this.audio.playBGM('title');
      this.updateLevelPillsUI();
      this.updateLobbySkyCycle();
    }
    if (target === 'CHARACTER_SELECT') {
      this.audio.playBGM('menu');
      this.renderCharSelect();
    }
    if (target === 'LIBRARY') {
      this.audio.playBGM('dojo');
      this.renderLibrary();
    }
    if (target === 'GLOSSARY') {
      this.audio.playBGM('dojo');
      this.renderGlossary();
    }
    if (target === 'JLPT') {
      this.audio.playBGM('menu');
      this.renderJlptArena();
    }
    if (target === 'CAMPAIGN') {
      this.audio.playBGM('menu');
      this.renderCampaignMap();
    }
    if (target === 'BATTLE') {
      this.audio.playBGM('battle');
      this.resizeBattleCanvas(false);
      requestAnimationFrame(() => this.resizeBattleCanvas(false));
    }
    if (target === 'DOJO') {
      this.audio.playBGM('dojo');
      this.renderDojo();
    }
    if (target === 'PROGRESS') {
      this.audio.playBGM('menu');
      this.renderProgressScreen();
    }
    if (target === 'SETTINGS') {
      this.renderSettingsScreen();
    }

    // Show/hide global quick bar & close button cleanly (battle has its own inline controls)
    const quickBar = $('global-quick-bar');
    const closeBtn = $('btn-global-close');
    if (quickBar) {
      quickBar.style.display = target === 'GATE' || target === 'LANG_SELECT' || target === 'BATTLE' || target === 'QUIZ' ? 'none' : 'flex';
    }
    if (closeBtn) {
      closeBtn.style.display = target === 'TITLE' ? 'none' : 'inline-flex';
    }
    this.syncBgmUI();
    this.updateQuestHeaderUI();
  }

  private get lang(): AppLanguage {
    return normalizeLanguage(this.progress?.settings?.language);
  }

  private tr(key: I18nKey, vars?: Record<string, string | number>): string {
    return t(this.lang, key, vars);
  }

  private changeLanguage(nextRaw: string, quiet = false): void {
    const next = normalizeLanguage(nextRaw);
    this.progress.settings.language = next;
    this.saveProgress();

    const hudSel = $('hud-lang-select') as HTMLSelectElement | null;
    if (hudSel) hudSel.value = next;
    document.querySelectorAll<HTMLElement>('[data-set-lang]').forEach(btn => {
      btn.classList.toggle('active', btn.dataset.setLang === next);
    });

    applyDomTranslations(next);
    this.applyTheme();
    this.syncBgmUI();
    this.updateStudyLanguageUI();
    this.updateGateUI();
    this.updateLevelPillsUI();
    this.updateLobbySkyCycle();
    this.updateQuestHeaderUI();

    if (this.screen === 'LANG_SELECT') this.renderLangSelect();
    else if (this.screen === 'CHARACTER_SELECT') this.renderCharSelect();
    else if (this.screen === 'LIBRARY') this.renderLibrary();
    else if (this.screen === 'GLOSSARY') this.renderGlossary();
    else if (this.screen === 'JLPT') this.renderJlptArena();
    else if (this.screen === 'CAMPAIGN') this.renderCampaignMap();
    else if (this.screen === 'DOJO') this.renderDojo();
    else if (this.screen === 'PROGRESS') this.renderProgressScreen();
    else if (this.screen === 'SETTINGS') this.renderSettingsScreen();
    else if (this.screen === 'QUEST_GAME') this.renderQuestGame();

    if (!quiet) {
      const names: Record<AppLanguage, string> = {
        id: 'Bahasa Indonesia',
        en: 'English',
        nl: 'Nederlands',
        zh: '中文 (Mandarin)',
        de: 'Deutsch',
      };
      this.showToast(names[next], '🌐');
    }
  }

  private setStudyLanguage(code: StudyLanguage): void {
    this.studyLang = normalizeStudyLanguage(code);
    this.progress.settings.studyLanguage = this.studyLang;
    try {
      localStorage.setItem(this.getUserStorageKey(STUDY_LANG_KEY), this.studyLang);
      localStorage.setItem(STUDY_LANG_KEY, this.studyLang);
    } catch {
      // ignore storage errors
    }
    this.saveProgress();
    this.campaignCleared = this.loadCampaignCleared();
    this.jlptRecords = this.loadJlptRecords();
    this.quiz.setStudyLanguage(this.studyLang);
    void Promise.all([loadStudyLanguagePack(this.studyLang), this.syncFromServer()]).then(() => {
      this.updateLevelPillsUI();
      if (this.screen === 'LIBRARY') this.renderLibrary();
      else if (this.screen === 'GLOSSARY') this.renderGlossary();
      else if (this.screen === 'JLPT') this.renderJlptArena();
      else if (this.screen === 'CAMPAIGN') this.renderCampaignMap();
      else if (this.screen === 'DOJO') this.renderDojo();
      else if (this.screen === 'PROGRESS') this.renderProgressScreen();
    });
    this.nonJaDojoCat = 'all';
    this.dojoCardIndex = 0;
    this.dojoFlipped = false;
    this.glossaryCategory = 'all';
    this.glossaryJlpt = 'ALL';
    this.updateStudyLanguageUI();
    this.updateLevelPillsUI();
    const meta = getStudyLanguageMeta(this.studyLang);
    this.showToast(`${meta.native} (${meta.examStandard})`, meta.sampleChar);
  }

  private getExamShortName(): string {
    return getStudyLanguageMeta(this.studyLang).examStandard.split('•')[0].trim();
  }

  private getExamTierLabel(tier: JLPTTier): string {
    if (this.studyLang === 'ja') return tier;
    const lvMap: Record<JLPTTier, number> = { N5: 1, N4: 2, N3: 3, N2: 4, N1: 5 };
    return `Lv.${lvMap[tier] || 1}`;
  }

  private getActiveMultiBank() {
    return this.studyLang === 'ja' ? [] : MULTILANG_BANKS[this.studyLang];
  }

  private getNonJaDojoPool() {
    const all = this.getActiveMultiBank();
    if (this.nonJaDojoCat === 'all') return all;
    const filtered = all.filter(x => x.section === this.nonJaDojoCat);
    return filtered.length > 0 ? filtered : all;
  }

  private updateStudyLanguageUI(): void {
    const meta = getStudyLanguageMeta(this.studyLang);
    const examShort = this.getExamShortName();
    const isJa = this.studyLang === 'ja';
    const isId = this.lang === 'id';

    const lbl = $('hud-study-lang-label');
    if (lbl) lbl.textContent = meta.native;
    const btn = $('btn-hud-study-lang');
    if (btn) btn.title = `${meta.native} (${meta.examStandard})`;

    const heroSub = document.querySelector<HTMLElement>('[data-i18n="lobby.heroSub"]');
    const campDesc = document.querySelector<HTMLElement>('[data-i18n="lobby.camp.desc"]');
    const jlptTitle = document.querySelector<HTMLElement>('[data-i18n="lobby.jlpt.title"]');
    const jlptDesc = document.querySelector<HTMLElement>('[data-i18n="lobby.jlpt.desc"]');
    const storyDesc = document.querySelector<HTMLElement>('[data-i18n="lobby.story.desc"]');
    const libTitle = document.querySelector<HTMLElement>('[data-i18n="lobby.lib.title"]');
    const libBadge = document.querySelector<HTMLElement>('[data-i18n="lobby.lib.badge"]');
    const libDesc = document.querySelector<HTMLElement>('[data-i18n="lobby.lib.desc"]');
    const freeDesc = document.querySelector<HTMLElement>('[data-i18n="lobby.free.desc"]');
    const dojoDesc = document.querySelector<HTMLElement>('[data-i18n="lobby.dojo.desc"]');
    const sswTitle = document.querySelector<HTMLElement>('[data-i18n="lobby.util.ssw"]');

    if (isJa) {
      if (heroSub) heroSub.innerHTML = this.tr('lobby.heroSub');
      if (campDesc) campDesc.innerHTML = this.tr('lobby.camp.desc');
      if (jlptTitle) jlptTitle.textContent = this.tr('lobby.jlpt.title');
      if (jlptDesc) jlptDesc.innerHTML = this.tr('lobby.jlpt.desc');
      if (storyDesc) storyDesc.innerHTML = this.tr('lobby.story.desc');
      if (libTitle) libTitle.textContent = this.tr('lobby.lib.title');
      if (libBadge) libBadge.textContent = this.tr('lobby.lib.badge');
      if (libDesc) libDesc.innerHTML = this.tr('lobby.lib.desc');
      if (freeDesc) freeDesc.innerHTML = this.tr('lobby.free.desc');
      if (dojoDesc) dojoDesc.innerHTML = this.tr('lobby.dojo.desc');
      if (sswTitle) sswTitle.textContent = this.tr('lobby.util.ssw');
    } else {
      if (heroSub) {
        heroSub.innerHTML = isId
          ? `Kuasai <strong>${meta.native}</strong> (${meta.examStandard}) dari <strong>Beginner</strong> hingga <strong>Native Level</strong> bersama Mecha Chibi!`
          : `Master <strong>${meta.native}</strong> (${meta.examStandard}) from <strong>Beginner</strong> to <strong>Native Level</strong> with Chibi Mechas!`;
      }
      if (campDesc) {
        const totalStages = this.data?.campaignLevels?.length || 60;
        campDesc.textContent = isId
          ? `${totalStages} Stage ${meta.native} (${examShort}) dari Level 1 (Beginner) hingga Grandmaster.`
          : `${totalStages}-Stage ${meta.native} (${examShort}) journey from Level 1 to Grandmaster mastery.`;
      }
      if (jlptTitle) jlptTitle.textContent = `${examShort} Exam Games (Lv.1 → Lv.5)`;
      if (jlptDesc) jlptDesc.textContent = `${meta.native} — Gauntlet, Speed Blitz 60s & Survival (${examShort})`;
      if (storyDesc) {
        storyDesc.textContent = isId
          ? `Tantang 5 Master ${meta.native} dalam duel seru!`
          : `Challenge 5 ${meta.native} Masters in tactical duels!`;
      }
      if (libTitle) libTitle.textContent = isId ? `Modul ${meta.native}` : `${meta.native} Modules`;
      if (libBadge) libBadge.textContent = '4 Modul';
      if (libDesc) libDesc.textContent = `${meta.examStandard} — Ringkasan materi, tata bahasa & latihan`;
      if (freeDesc) freeDesc.textContent = isId ? `Pilih 1 dari 89 Chibi Mecha • Duel ${meta.native}` : `Pick 1 of 89 Chibi Mechas • ${meta.native} Duel`;
      if (dojoDesc) dojoDesc.textContent = isId ? `Flashcard & latihan menulis ${meta.native}` : `${meta.native} flashcards & writing practice`;
      if (sswTitle) sswTitle.textContent = isId ? 'Dialog Roleplay' : 'Dialogue Roleplay';
    }

    const tierNames: JLPTTier[] = ['N5', 'N4', 'N3', 'N2', 'N1'];
    document.querySelectorAll<HTMLElement>('[data-jlpt-pip]').forEach((pip, idx) => {
      const pipTier = tierNames[idx] || (pip.dataset.jlptPip as JLPTTier) || 'N5';
      pip.textContent = isJa ? pipTier : `Lv.${idx + 1}`;
    });

    const diffSubBadge = $('jlpt-sync-badge');
    if (diffSubBadge && !isJa) {
      diffSubBadge.textContent = `${examShort} • Lv.${this.selectedCourseLevel}`;
    }
  }

  private renderLangSelect(): void {
    const grid = $('langselect-grid');
    if (!grid) return;
    grid.innerHTML = '';
    STUDY_LANGUAGES.forEach(item => {
      const card = document.createElement('button');
      card.type = 'button';
      card.className = 'lang-pick-card' + (item.code === this.studyLang ? ' active' : '');
      card.style.setProperty('--lang-accent', item.accent);
      const localName = this.lang === 'id' ? item.nameId : item.nameEn;
      card.innerHTML = `
        <div class="lang-pick-card__top">
          <div class="lang-pick-card__native">${item.native}</div>
          <span class="lang-pick-card__sample">${item.sampleChar}</span>
        </div>
        <div class="lang-pick-card__name">${localName}</div>
        <span class="lang-pick-card__exam">${item.examStandard}</span>
      `;
      card.addEventListener('click', () => {
        this.audio.playSFX('confirm');
        this.setStudyLanguage(item.code);
        this.switchScreen('TITLE');
      });
      grid.appendChild(card);
    });
  }

  private applyTheme(): void {
    document.documentElement.classList.toggle('cozy-night', this.isCozyNight);
    const icon = $('theme-icon');
    const label = $('theme-label');
    if (icon) icon.textContent = this.isCozyNight ? '☀️' : '🌙';
    if (label) label.textContent = this.isCozyNight ? this.tr('hud.themeDay') : this.tr('hud.themeNight');
  }

  private toggleBgmMuted(): void {
    const nextMuted = !(this.progress.settings.bgmMuted ?? false);
    this.progress.settings.bgmMuted = nextMuted;
    this.audio.setBGMMuted(nextMuted);
    this.saveProgress();
    this.syncBgmUI();
  }

  private syncBgmUI(): void {
    const muted = Boolean(this.progress.settings.bgmMuted);
    const globalBtn = $('btn-global-bgm');
    if (globalBtn) {
      globalBtn.classList.toggle('muted', muted);
      globalBtn.setAttribute('aria-pressed', String(!muted));
    }
    const bgmEq = $('bgm-eq');
    if (bgmEq) {
      bgmEq.classList.toggle('eq-muted', muted);
    }
    const bgmLabel = $('bgm-label');
    if (bgmLabel) {
      bgmLabel.textContent = muted ? this.tr('hud.bgmOff') : this.tr('hud.bgmOn');
    }
    const battleBtn = $('btn-battle-bgm');
    if (battleBtn) {
      battleBtn.textContent = muted ? '🔇 Muted' : '🔊 BGM';
      battleBtn.classList.toggle('muted', muted);
    }
    const settingsToggle = $('set-bgm-mute-toggle') as HTMLInputElement | null;
    if (settingsToggle) {
      settingsToggle.checked = !muted;
    }
  }

  // ---------------------------------------------------------------------------
  // UI Event Bindings
  // ---------------------------------------------------------------------------
  private bindUIEvents(): void {
    $('btn-story')?.addEventListener('click', () => {
      this.audio.playSFX('confirm');
      this.isStoryMode = true;
      this.battleBookId = null;
      this.activeJlptTier = null;
      this.activeCampaignLevel = null;
      this.storyStage = 0;
      this.selectedP1Index = 0;
      const bossIdx = this.data.characters.findIndex(c => c.id === this.storyBossIds[0]);
      this.selectedCpuIndex = bossIdx >= 0 ? bossIdx : 1;
      this.startBattle();
    });

    $('btn-library')?.addEventListener('click', () => {
      this.audio.playSFX('confirm');
      this.switchScreen('LIBRARY');
    });

    $('btn-glossary')?.addEventListener('click', () => {
      this.audio.playSFX('confirm');
      this.switchScreen('GLOSSARY');
    });

    const glossarySearch = $('glossary-search') as HTMLInputElement | null;
    glossarySearch?.addEventListener('input', () => {
      this.glossaryQuery = glossarySearch.value.trim().toLowerCase();
      this.renderGlossary();
    });

    document.querySelectorAll<HTMLElement>('[data-glossary-cat]').forEach(btn => {
      btn.addEventListener('click', () => {
        this.audio.playSFX('select');
        const cat = (btn.dataset.glossaryCat || 'all') as typeof this.glossaryCategory;
        this.glossaryCategory = cat;
        this.renderGlossary();
      });
    });

    document.querySelectorAll<HTMLElement>('[data-glossary-jlpt]').forEach(btn => {
      btn.addEventListener('click', () => {
        this.audio.playSFX('select');
        const tier = (btn.dataset.glossaryJlpt || 'ALL') as typeof this.glossaryJlpt;
        this.glossaryJlpt = tier;
        this.renderGlossary();
      });
    });

    $('btn-jlpt')?.addEventListener('click', () => {
      this.audio.playSFX('confirm');
      this.switchScreen('JLPT');
    });

    $('btn-campaign')?.addEventListener('click', () => {
      this.audio.playSFX('confirm');
      this.switchScreen('CAMPAIGN');
    });

    $('btn-campaign-next')?.addEventListener('click', () => {
      this.audio.playSFX('confirm');
      const nextNum = Math.min(this.data.campaignLevels.length || 60, this.getHighestUnlockedCampaignLevel());
      const lv = this.data.campaignLevels.find(c => c.level === nextNum) || this.data.campaignLevels[0];
      if (lv) this.startCampaignLevel(lv);
    });

    document.querySelectorAll<HTMLElement>('[data-campaign-arc]').forEach(btn => {
      btn.addEventListener('click', () => {
        this.audio.playSFX('select');
        this.selectedCampaignArc = Number(btn.dataset.campaignArc) || 0;
        this.renderCampaignMap();
      });
    });

    $('btn-free-battle')?.addEventListener('click', () => {
      this.audio.playSFX('confirm');
      this.isStoryMode = false;
      this.battleBookId = null;
      this.activeJlptTier = null;
      this.activeCampaignLevel = null;
      this.switchScreen('CHARACTER_SELECT');
    });

    document.querySelectorAll<HTMLElement>('[data-course-level]').forEach(btn => {
      btn.addEventListener('click', () => {
        const lvl = Number(btn.dataset.courseLevel) as CourseLevel;
        if (lvl >= 1 && lvl <= 5) {
          this.audio.playSFX('select');
          this.setCourseLevel(lvl);
        }
      });
    });

    $('btn-library-fight')?.addEventListener('click', () => {
      this.audio.playSFX('confirm');
      this.isStoryMode = false;
      this.activeJlptTier = null;
      this.activeCampaignLevel = null;
      this.battleBookId = this.selectedBookId;
      const levelBossIdx = COURSE_LEVEL_META[this.selectedCourseLevel].bossIdx;
      this.selectedCpuIndex = Math.min(this.data.characters.length - 1, levelBossIdx);
      this.startBattle();
    });

    document.querySelectorAll<HTMLElement>('[data-jlpt-start]').forEach(btn => {
      btn.addEventListener('click', () => {
        const mode = (btn.dataset.jlptStart as JLPTGameMode) || 'gauntlet';
        this.audio.playSFX('confirm');
        this.startJlptGame(this.selectedJlptTier, mode);
      });
    });

    $('btn-dojo')?.addEventListener('click', () => {
      this.audio.playSFX('confirm');
      this.dojoPracticeMode = false;
      this.switchScreen('DOJO');
    });

    $('btn-progress')?.addEventListener('click', () => {
      this.audio.playSFX('confirm');
      this.switchScreen('PROGRESS');
    });

    $('btn-settings')?.addEventListener('click', () => {
      this.audio.playSFX('confirm');
      this.switchScreen('SETTINGS');
    });

    $('btn-hud-account')?.addEventListener('click', () => {
      this.audio.playSFX('select');
      this.openedSettingsFromGate = false;
      this.switchScreen('SETTINGS');
    });

    document.querySelectorAll('[data-nav-back]').forEach(btn => {
      btn.addEventListener('click', () => {
        this.audio.playSFX('cancel');
        if (this.screen === 'SETTINGS' && this.openedSettingsFromGate) {
          this.openedSettingsFromGate = false;
          this.switchScreen('GATE');
          return;
        }
        this.switchScreen('TITLE');
      });
    });

    $('btn-gate-start')?.addEventListener('click', () => {
      void this.handleGateStart();
    });
    $('btn-gate-switch-user')?.addEventListener('click', () => {
      this.audio.playSFX('cancel');
      void this.handleAuthLogout();
    });
    $('btn-gate-toggle-pass')?.addEventListener('click', () => {
      const p = $('gate-player-pass') as HTMLInputElement | null;
      const btn = $('btn-gate-toggle-pass');
      if (p) {
        p.type = p.type === 'password' ? 'text' : 'password';
        if (btn) btn.textContent = p.type === 'password' ? '👁️' : '🙈';
      }
    });
    [$('gate-player-name'), $('gate-player-pass')].forEach(el => {
      el?.addEventListener('keydown', (ev: Event) => {
        if ((ev as KeyboardEvent).key === 'Enter') {
          ev.preventDefault();
          void this.handleGateStart();
        }
      });
    });
    const rememberEl = $('gate-remember-me') as HTMLInputElement | null;
    if (rememberEl) {
      rememberEl.checked = localStorage.getItem(REMEMBER_PREF_KEY) !== '0';
      rememberEl.addEventListener('change', () => {
        try {
          localStorage.setItem(REMEMBER_PREF_KEY, rememberEl.checked ? '1' : '0');
          if (!rememberEl.checked) {
            localStorage.removeItem(REMEMBERED_NAME_KEY);
          }
        } catch {
          // ignore storage quota errors
        }
      });
    }
    const openLangSelect = () => {
      this.audio.playSFX('select');
      this.langSelectReturnTo = this.screen === 'LANG_SELECT' ? 'TITLE' : this.screen;
      this.switchScreen('LANG_SELECT');
    };
    $('btn-hud-study-lang')?.addEventListener('click', openLangSelect);
    $('btn-lobby-lang-back')?.addEventListener('click', openLangSelect);
    $('btn-langselect-back')?.addEventListener('click', () => {
      this.audio.playSFX('cancel');
      this.switchScreen(this.langSelectReturnTo);
    });
    $('btn-gate-options')?.addEventListener('click', () => {
      this.audio.playSFX('select');
      this.openedSettingsFromGate = true;
      this.switchScreen('SETTINGS');
    });
    $('btn-gate-quit')?.addEventListener('click', () => {
      this.audio.playSFX('cancel');
      const qm = $('quit-modal');
      if (qm) qm.style.display = 'flex';
    });
    $('btn-quit-stay')?.addEventListener('click', () => {
      const qm = $('quit-modal');
      if (qm) qm.style.display = 'none';
    });
    $('btn-quit-confirm')?.addEventListener('click', () => {
      const qm = $('quit-modal');
      if (qm) qm.style.display = 'none';
      this.audio.stopBGM();
      this.showToast('Terima kasih sudah bermain! Sampai jumpa 👋', '⛩️');
      try { window.close(); } catch { /* ignored in normal browser tabs */ }
    });

    $('jlpt-exam-toggle')?.addEventListener('change', e => {
      this.jlptMockTestMode = (e.target as HTMLInputElement).checked;
      this.audio.playSFX('select');
      this.showToast(
        this.jlptMockTestMode ? 'Mode Mock Test Resmi ON (Tanpa Furigana/Romaji)' : 'Mode Mock Test Resmi OFF',
        '🎓',
      );
    });

    $('btn-global-bgm')?.addEventListener('click', () => {
      this.audio.ensureResumed();
      this.toggleBgmMuted();
    });

    $('btn-theme-toggle')?.addEventListener('click', () => {
      this.audio.playSFX('select');
      this.isCozyNight = !this.isCozyNight;
      try {
        localStorage.setItem('schatetsu_theme_v2', this.isCozyNight ? 'cozy-night' : 'sakura-day');
      } catch {
        // ignore storage restrictions
      }
      this.applyTheme();
    });

    $('btn-hud-home')?.addEventListener('click', () => {
      this.audio.playSFX('select');
      this.switchScreen('TITLE');
    });

    $('hud-lang-select')?.addEventListener('change', e => {
      const val = (e.target as HTMLSelectElement).value;
      this.audio.playSFX('select');
      this.changeLanguage(val);
    });

    $('btn-review-mistakes')?.addEventListener('click', () => {
      this.audio.playSFX('confirm');
      this.openMistakeReview();
    });

    $('btn-srs-due')?.addEventListener('click', () => {
      this.audio.playSFX('confirm');
      this.openSrsDueReview();
    });

    $('btn-progress-srs-practice')?.addEventListener('click', () => {
      this.audio.playSFX('confirm');
      this.openSrsDueReview();
    });

    $('btn-open-ssw')?.addEventListener('click', () => {
      this.audio.playSFX('confirm');
      this.openSSWRoleplay(0);
    });

    $('btn-open-builder')?.addEventListener('click', () => {
      this.audio.playSFX('confirm');
      this.openSentenceBuilder();
    });

    $('btn-open-match')?.addEventListener('click', () => {
      this.audio.playSFX('confirm');
      this.openSpeedMatch();
    });

    $('btn-open-pronounce')?.addEventListener('click', () => {
      this.audio.playSFX('confirm');
      this.openPronunciationStudio();
    });

    $('btn-open-dictation')?.addEventListener('click', () => {
      this.audio.playSFX('confirm');
      this.openListeningDictation();
    });

    $('btn-drill-weakness')?.addEventListener('click', () => {
      this.audio.playSFX('confirm');
      this.openWeaknessDrill();
    });

    $('toggle-furigana')?.addEventListener('change', e => {
      const checked = (e.target as HTMLInputElement).checked;
      this.progress.settings.showFurigana = checked;
      this.saveProgress();
      this.showToast(checked ? 'Furigana (ふりがな) diaktifkan' : 'Furigana disembunyikan', '👁️');
    });

    $('toggle-romaji')?.addEventListener('change', e => {
      const checked = (e.target as HTMLInputElement).checked;
      this.progress.settings.showRomaji = checked;
      this.saveProgress();
      this.showToast(checked ? 'Romaji diaktifkan' : 'Romaji disembunyikan', '🔤');
    });

    $('btn-toggle-sfx')?.addEventListener('click', () => {
      const nextVol = this.progress.settings.sfxVolume > 0 ? 0 : 0.75;
      this.progress.settings.sfxVolume = nextVol;
      this.audio.setSFXVolume(nextVol);
      this.saveProgress();
      this.updateQuestHeaderUI();
      if (nextVol > 0) this.audio.playSFX('select');
      this.showToast(nextVol > 0 ? 'Efek suara diaktifkan' : 'Efek suara dimatikan', nextVol > 0 ? '🔊' : '🔇');
    });

    $('btn-reset-progress')?.addEventListener('click', () => {
      const modal = $('reset-modal');
      if (modal) modal.style.display = 'flex';
    });
    $('btn-reset-cancel')?.addEventListener('click', () => {
      const modal = $('reset-modal');
      if (modal) modal.style.display = 'none';
    });
    $('btn-reset-confirm')?.addEventListener('click', () => {
      this.progress = defaultProgress();
      this.campaignCleared = [];
      this.saveCampaignCleared();
      this.saveProgress();
      this.quiz.setProgress(this.progress);
      this.updateLevelPillsUI();
      this.updateQuestHeaderUI();
      const modal = $('reset-modal');
      if (modal) modal.style.display = 'none';
      this.switchScreen('TITLE');
      this.showToast('Seluruh progres telah direset.', '🔄');
    });

    $('btn-mecha-parry')?.addEventListener('click', () => this.triggerMechaParry());
    $('btn-mecha-emote')?.addEventListener('click', () => this.triggerMechaEmote());

    $('btn-battle-bgm')?.addEventListener('click', () => {
      this.audio.ensureResumed();
      this.toggleBgmMuted();
    });

    $('btn-global-close')?.addEventListener('click', () => {
      this.audio.playSFX('cancel');
      this.switchScreen('TITLE');
    });

    $('btn-stage-prev')?.addEventListener('click', () => {
      this.audio.playSFX('select');
      this.selectedStageIndex = (this.selectedStageIndex - 1 + STAGES.length) % STAGES.length;
      this.updateStageLabel();
    });

    $('btn-stage-next')?.addEventListener('click', () => {
      this.audio.playSFX('select');
      this.selectedStageIndex = (this.selectedStageIndex + 1) % STAGES.length;
      this.updateStageLabel();
    });

    $('btn-ready-fight')?.addEventListener('click', () => {
      this.audio.playSFX('confirm');
      this.startBattle();
    });

    $('btn-quiz-speak')?.addEventListener('click', () => {
      if (this.activeQuiz) {
        const locale = getStudyLanguageMeta(this.studyLang).speechLang;
        const phonetic = this.quiz.getQuestionSubtitles(this.activeQuiz, false)?.phonetic;
        this.pronunciation.speak(this.activeQuiz.speakText || this.activeQuiz.prompt, locale, this.quizVoiceRate, phonetic);
      }
    });
    $('btn-quiz-speak-slow')?.addEventListener('click', () => {
      if (this.activeQuiz) {
        const locale = getStudyLanguageMeta(this.studyLang).speechLang;
        const phonetic = this.quiz.getQuestionSubtitles(this.activeQuiz, false)?.phonetic;
        this.pronunciation.speakSlowClear(this.activeQuiz.speakText || this.activeQuiz.prompt, locale, phonetic);
      }
    });
    $('btn-quiz-subs-toggle')?.addEventListener('click', () => {
      this.progress.settings.showMultiSubs = !(this.progress.settings.showMultiSubs !== false);
      this.saveProgress();
      if (this.activeQuiz) {
        const isMockExam = Boolean(this.activeJlptTier && this.jlptMockTestMode);
        this.renderMultiSubsBar($('quiz-multi-subs'), this.quiz.getQuestionSubtitles(this.activeQuiz, isMockExam), isMockExam);
      }
      this.audio.playSFX('select');
    });
    $('btn-quiz-rate')?.addEventListener('click', () => {
      this.quizVoiceRate = this.quizVoiceRate === 1.0 ? 0.7 : 1.0;
      const rBtn = $('btn-quiz-rate');
      if (rBtn) rBtn.textContent = this.quizVoiceRate < 1 ? '🐢 0.7x' : '🐇 1.0x';
      this.audio.playSFX('select');
    });
    $('btn-quiz-continue')?.addEventListener('click', () => this.continueAfterQuizExplain());

    // Victory buttons
    $('btn-rematch')?.addEventListener('click', () => {
      this.audio.playSFX('confirm');
      if (this.activeCampaignLevel && this.battle && this.battle.cpu.currentHp <= 0) {
        const nextNum = this.activeCampaignLevel.level + 1;
        const nextLv = this.data.campaignLevels.find(c => c.level === nextNum);
        if (nextLv) {
          this.startCampaignLevel(nextLv);
          return;
        }
      }
      if (this.isStoryMode && this.battle && this.battle.cpu.currentHp <= 0 && this.storyStage < this.storyBossIds.length - 1) {
        this.storyStage++;
        const nextIdx = this.data.characters.findIndex(c => c.id === this.storyBossIds[this.storyStage]);
        this.selectedCpuIndex = nextIdx >= 0 ? nextIdx : (this.selectedCpuIndex + 1) % this.data.characters.length;
      }
      this.startBattle();
    });
    $('btn-victory-select')?.addEventListener('click', () => {
      this.audio.playSFX('select');
      this.switchScreen('CHARACTER_SELECT');
    });
    $('btn-victory-menu')?.addEventListener('click', () => {
      this.audio.playSFX('cancel');
      this.switchScreen('TITLE');
    });

    // Dojo controls
    $('dojo-flashcard')?.addEventListener('click', () => {
      this.dojoFlipped = !this.dojoFlipped;
      $('dojo-flashcard')?.classList.toggle('flipped', this.dojoFlipped);
      this.audio.playSFX('select');
    });
    $('btn-dojo-prev')?.addEventListener('click', () => {
      this.dojoCardIndex = Math.max(0, this.dojoCardIndex - 1);
      this.dojoFlipped = false;
      this.renderDojoCard();
    });
    $('btn-dojo-next')?.addEventListener('click', () => {
      this.dojoCardIndex += 1;
      this.dojoFlipped = false;
      this.renderDojoCard();
    });
    $('btn-dojo-speak')?.addEventListener('click', () => {
      const front = $('dojo-card-char')?.textContent;
      if (front) {
        const locale = getStudyLanguageMeta(this.studyLang).speechLang;
        const phonetic = $('dojo-card-romaji')?.textContent || undefined;
        this.pronunciation.speak(front, locale, 0.95, phonetic);
      }
    });
    $('btn-dojo-speak-slow')?.addEventListener('click', () => {
      const front = $('dojo-card-char')?.textContent;
      if (front) {
        const locale = getStudyLanguageMeta(this.studyLang).speechLang;
        const phonetic = $('dojo-card-romaji')?.textContent || undefined;
        this.pronunciation.speakSlowClear(front, locale, phonetic);
      }
    });
    $('btn-dojo-practice')?.addEventListener('click', () => {
      this.audio.playSFX('confirm');
      this.dojoPracticeMode = true;
      this.openQuizForDojo();
    });

    // Dojo Sub-Modes (Flashcard / Kakitori Tulis / Rakit Radikal)
    document.querySelectorAll<HTMLElement>('[data-dmode]').forEach(btn => {
      btn.addEventListener('click', () => {
        const mode = btn.dataset.dmode as 'card' | 'kakitori' | 'radical';
        if (!mode) return;
        this.audio.playSFX('select');
        this.dojoSubMode = mode;
        this.radicalPicked = [];
        this.radicalChecked = false;
        this.renderDojo();
      });
    });

    $('btn-kakitori-prev')?.addEventListener('click', () => {
      this.dojoCardIndex = Math.max(0, this.dojoCardIndex - 1);
      this.renderKakitoriPanel();
    });
    $('btn-kakitori-next')?.addEventListener('click', () => {
      this.dojoCardIndex += 1;
      this.renderKakitoriPanel();
    });
    $('btn-kakitori-clear')?.addEventListener('click', () => {
      const c = $('kakitori-canvas') as HTMLCanvasElement | null;
      const ctx = c?.getContext('2d');
      if (c && ctx) ctx.clearRect(0, 0, c.width, c.height);
      this.audio.playSFX('select');
    });
    $('btn-kakitori-speak')?.addEventListener('click', () => {
      const txt = $('kakitori-guide')?.textContent;
      if (txt) this.quiz.speakJapanese(txt, 0.82);
    });

    // Mecha-Zukan 89-Fighter Modal
    $('btn-open-zukan')?.addEventListener('click', () => {
      this.audio.playSFX('confirm');
      this.openMechaZukan();
    });
    $('btn-zukan-close')?.addEventListener('click', () => {
      const m = $('zukan-modal');
      if (m) m.style.display = 'none';
      this.audio.playSFX('select');
    });
    $('zukan-search')?.addEventListener('input', e => {
      this.zukanQuery = (e.target as HTMLInputElement).value;
      this.renderMechaZukanBody();
    });
  }

  private bindKeyboard(): void {
    document.addEventListener('keydown', e => {
      const targetEl = e.target as HTMLElement | null;
      if (
        targetEl &&
        (targetEl.tagName === 'INPUT' || targetEl.tagName === 'TEXTAREA' || targetEl.tagName === 'SELECT' || targetEl.isContentEditable)
      ) {
        return;
      }
      const finModal = $('finisher-modal');
      if (finModal && finModal.style.display === 'flex') return;
      const zukanModal = $('zukan-modal');
      if (zukanModal && zukanModal.style.display === 'flex') {
        if (e.key === 'Escape') zukanModal.style.display = 'none';
        return;
      }
      const questModal = $('quest-modal');
      if (questModal && questModal.style.display === 'flex') {
        if (e.key === 'Escape') questModal.style.display = 'none';
        return;
      }
      if (this.screen === 'QUIZ') {
        if (this.quizAnswered && (e.key === 'Enter' || e.key === ' ')) {
          e.preventDefault();
          this.continueAfterQuizExplain();
          return;
        }
        if (['1', '2', '3', '4'].includes(e.key)) {
          this.handleQuizAnswer(parseInt(e.key, 10) - 1);
        }
        return;
      }
      if (this.screen === 'BATTLE') {
        if (['1', '2', '3', '4'].includes(e.key)) {
          this.triggerBattleSkill(parseInt(e.key, 10) - 1);
        } else if (e.key.toLowerCase() === 'q') {
          this.triggerMovementMission(0);
        } else if (e.key.toLowerCase() === 'e') {
          this.triggerMovementMission(1);
        } else if (e.key.toLowerCase() === 'r') {
          this.triggerMovementMission(2);
        } else if (e.key.toLowerCase() === 'd') {
          this.triggerMechaParry();
        } else if (e.key.toLowerCase() === 'p') {
          this.triggerMechaEmote();
        } else if (e.key === 'Escape') {
          this.switchScreen('TITLE');
        }
        return;
      }
      if (this.screen === 'CHARACTER_SELECT') {
        if (e.key === 'ArrowRight') this.selectGridIndex((this.selectedP1Index + 1) % this.data.characters.length);
        else if (e.key === 'ArrowLeft') this.selectGridIndex((this.selectedP1Index - 1 + this.data.characters.length) % this.data.characters.length);
        else if (e.key === 'ArrowDown') this.selectGridIndex((this.selectedP1Index + 8) % this.data.characters.length);
        else if (e.key === 'ArrowUp') this.selectGridIndex((this.selectedP1Index - 8 + this.data.characters.length) % this.data.characters.length);
        else if (e.key === 'Enter') this.startBattle();
        else if (e.key === 'Escape') this.switchScreen('TITLE');
      } else if (this.screen !== 'GATE' && this.screen !== 'TITLE' && e.key === 'Escape') {
        this.switchScreen('TITLE');
      }
    });
  }

  // ---------------------------------------------------------------------------
  // Character Select (Naruto Storm Style 8x5 Grid)
  // ---------------------------------------------------------------------------
  private renderCharSelect(): void {
    const filtersEl = $('charselect-filters');
    if (filtersEl) {
      const elements: Array<{ id: ElementType | 'all'; label: string }> = [
        { id: 'all', label: this.tr('cs.allUnits', { n: this.data.characters.length }) },
        { id: 'light', label: '✨ Light' },
        { id: 'fire', label: '🔥 Fire' },
        { id: 'water', label: '💧 Water' },
        { id: 'wind', label: '🌪️ Wind' },
        { id: 'lightning', label: '⚡ Lightning' },
        { id: 'ice', label: '❄️ Ice' },
        { id: 'earth', label: '🌿 Earth' },
        { id: 'dark', label: '🌑 Dark' },
      ];
      filtersEl.innerHTML = '';
      elements.forEach(el => {
        const pill = document.createElement('button');
        pill.className = 'char-filter-pill' + (this.charFilterElement === el.id ? ' active' : '');
        pill.textContent = el.label;
        pill.addEventListener('click', () => {
          this.audio.playSFX('select');
          this.charFilterElement = el.id;
          this.renderCharSelect();
        });
        filtersEl.appendChild(pill);
      });
    }

    const grid = $('charselect-grid');
    if (!grid) return;
    grid.innerHTML = '';

    this.data.characters.forEach((ch, idx) => {
      if (this.charFilterElement !== 'all' && ch.element !== this.charFilterElement) return;
      const cell = document.createElement('div');
      cell.className = 'char-cell' + (idx === this.selectedP1Index ? ' selected' : '');
      cell.dataset.element = ch.element;
      const col = ELEMENT_COLORS[ch.element];
      const portraitUrl = getCharacterPortraitUrl(ch);
      cell.innerHTML = `
        <div class="char-cell__portrait" style="background: radial-gradient(circle, ${col}55, ${ch.appearance.outfit}cc);">
          <img src="${portraitUrl}" alt="${ch.name}" loading="lazy">
        </div>
        <div class="char-cell__name">${ch.name}</div>
      `;
      cell.addEventListener('click', () => this.selectGridIndex(idx));
      grid.appendChild(cell);
    });

    this.updateStageLabel();
    this.renderPartnerSelector();
    this.renderCharPreview('p1', this.data.characters[this.selectedP1Index]);
    this.renderCharPreview('cpu', this.data.characters[this.selectedCpuIndex]);
  }

  private renderPartnerSelector(): void {
    const el = $('charselect-partners');
    if (!el) return;
    const partners: Array<{ id: NonNullable<PlayerProgress['partnerId']>; label: string; tip: string }> = [
      { id: 'shiba', label: '🐕 Shiba-Bot', tip: 'Pasif: Tahan 1 salah pertama' },
      { id: 'tanuki', label: '🦝 Tanuki-Mech', tip: 'Pasif: +2 detik per soal' },
      { id: 'maneki', label: '🐱 Maneki-Drone', tip: 'Pasif: +15 KI awal & +25% XP' },
      { id: 'kitsune', label: '🦊 Kitsune-Bit', tip: 'Pasif: +15% DMG saat kombo' },
    ];
    const current = this.progress.partnerId || 'shiba';
    el.innerHTML = '';
    partners.forEach(p => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'partner-pill' + (p.id === current ? ' active' : '');
      btn.title = p.tip;
      btn.textContent = p.label;
      btn.addEventListener('click', () => {
        this.audio.playSFX('select');
        this.progress.partnerId = p.id;
        this.saveProgress();
        this.renderPartnerSelector();
        this.showToast(`${p.label} dipilih (${p.tip})`, '🤝');
      });
      el.appendChild(btn);
    });
  }

  private selectGridIndex(idx: number): void {
    this.audio.playSFX('select');
    this.selectedP1Index = idx;
    let cpu = (idx + 7) % this.data.characters.length;
    if (cpu === idx) cpu = (idx + 1) % this.data.characters.length;
    this.selectedCpuIndex = cpu;
    this.renderCharSelect();
  }

  private renderCharPreview(side: 'p1' | 'cpu', ch: CharacterData): void {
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
      badge.textContent = `${ELEMENT_EMOJI[ch.element] || ''} ${ch.element}`;
      badge.className = `char-preview__element-badge element-bg-${ch.element}`;
    }
    if (name) name.textContent = `${ch.name_jp} (${ch.name})`;
    if (nameEn) nameEn.textContent = `${ch.title} — ${ch.description_id}`;
    if (spec) spec.textContent = `SPECIALTY: ${ch.specialty.toUpperCase()} (${ch.difficulty.toUpperCase()})`;
    const zukanEl = $(`${side}-preview-zukan`);
    if (zukanEl) {
      const vocabPool = this.data.vocabulary || [];
      const sigWord = vocabPool.length > 0 ? vocabPool[(ch.id * 7) % vocabPool.length] : null;
      const serial = `MS-${String(ch.id).padStart(3, '0')}`;
      zukanEl.textContent = sigWord ? `${serial} • 必殺: ${sigWord.word} (${sigWord.meaning_id})` : `${serial} • Plamo Edition`;
    }
    if (stats) {
      stats.innerHTML = [
        { k: 'hp', label: 'HP', val: ch.hp, max: 1200 },
        { k: 'atk', label: 'ATK', val: ch.atk, max: 100 },
        { k: 'def', label: 'DEF', val: ch.def, max: 100 },
        { k: 'spd', label: 'SPD', val: ch.spd, max: 100 },
      ]
        .map(
          s => `
          <div class="stat-row stat-row--${s.k}">
            <span class="stat-row__label">${s.label}</span>
            <div class="stat-row__bar"><div class="stat-row__fill" style="width:${Math.min(100, (s.val / s.max) * 100)}%"></div></div>
            <span class="stat-row__value">${s.val}</span>
          </div>`,
        )
        .join('');
    }
  }

  private updateStageLabel(): void {
    const st: StageTheme = STAGES[this.selectedStageIndex];
    const el = $('charselect-stage-name');
    if (el) el.textContent = `${st.nameJp} — ${st.name}`;
  }

  // ---------------------------------------------------------------------------
  // Battle Setup & Turn-Based Quiz Combat + Tactical Movements
  // ---------------------------------------------------------------------------
  private startBattle(): void {
    this.physicsSim.reset();
    const p1Char = this.data.characters[this.selectedP1Index] ?? this.data.characters[0];
    const cpuChar = this.data.characters[this.selectedCpuIndex] ?? this.data.characters[1];
    const p1Hp = p1Char.hp;

    const p1KiInit = this.progress.partnerId === 'maneki' ? 40 : 25;
    const player: FighterState = {
      character: p1Char,
      currentHp: p1Hp,
      maxHp: p1Hp,
      displayHp: p1Hp,
      ki: p1KiInit,
      maxKi: 100,
      skillCooldowns: [0, 0, 0, 0],
      x: 260,
      y: 0,
      facing: 'right',
      animState: 'idle',
      animFrame: 0,
      animTimer: 0,
      auraIntensity: 0.7,
      comboCount: 0,
      isBlocking: false,
      statusEffects: [],
    };

    const rawBossHp = this.activeJlptTier
      ? (this.data.jlptLevels.find(l => l.tier === this.activeJlptTier)?.boss_hp ?? cpuChar.hp)
      : this.activeCampaignLevel
        ? this.activeCampaignLevel.boss_hp
        : cpuChar.hp;
    const tierMeta = COURSE_LEVEL_META[this.selectedCourseLevel];
    const bossHpOverride = Math.max(720, Math.round(rawBossHp * tierMeta.bossHpMult));
    const cpuStartKi = this.selectedCourseLevel >= 4 ? 50 : this.selectedCourseLevel === 3 ? 35 : 25;
    const cpu: FighterState = {
      character: cpuChar,
      currentHp: bossHpOverride,
      maxHp: bossHpOverride,
      displayHp: bossHpOverride,
      ki: cpuStartKi,
      maxKi: 100,
      skillCooldowns: [0, 0, 0, 0],
      x: 840,
      y: 0,
      facing: 'left',
      animState: 'idle',
      animFrame: 0,
      animTimer: 0,
      auraIntensity: 0.7,
      comboCount: 0,
      isBlocking: false,
      statusEffects: [],
    };

    this.battle = {
      phase: 'PLAYER_TURN',
      turnNumber: 1,
      player,
      cpu,
      timer: this.activeJlptTier && this.activeJlptMode === 'blitz' ? 60 : 99,
      maxTime: this.activeJlptTier && this.activeJlptMode === 'blitz' ? 60 : 99,
      selectedSkill: null,
      quizResult: null,
      battleLog: [],
      comboCounter: 0,
      roundNumber: this.isStoryMode ? this.storyStage + 1 : 1,
      maxRounds: this.isStoryMode ? this.storyBossIds.length : 1,
    };

    this.clearBattleTimers();
    this.matchEnded = false;
    this.playerPosBuffAtk = 1.0;
    this.cpuPosBuffAtk = 1.0;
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
    this.effects.initHpBar('p1', player.maxHp);
    this.effects.initHpBar('cpu', cpu.maxHp);
    this.effects.setAura('p1', p1Char.element, 0.75);
    this.effects.setAura('cpu', cpuChar.element, 0.75);

    this.switchScreen('BATTLE');
    this.updateLevelPillsUI();
    this.resizeBattleCanvas(true);
    requestAnimationFrame(() => {
      if (this.battle && this.battle.turnNumber === 1) this.resizeBattleCanvas(true);
    });
    this.renderBattleHUD();
    this.renderSkillAndMoveButtons();
    this.showVsSplash(p1Char, cpuChar);

    if (this.activeJlptTier && (this.activeJlptMode === 'blitz' || this.activeJlptMode === 'survival')) {
      this.addBattleTimer(() => {
        if (this.battle && !this.matchEnded && this.screen === 'BATTLE' && this.battle.phase === 'PLAYER_TURN') {
          this.triggerBattleSkill(2); // auto-open first JLPT challenge after 3-2-1 announcer
        }
      }, 3600);
    }
  }

  private showVsSplash(p1: CharacterData, cpu: CharacterData): void {
    const splash = $('vs-splash');
    const sp1 = $('vs-splash-p1');
    const scpu = $('vs-splash-cpu');
    const sp1Img = $('vs-splash-p1-img') as HTMLImageElement | null;
    const scpuImg = $('vs-splash-cpu-img') as HTMLImageElement | null;
    if (sp1) sp1.textContent = `${p1.name_jp} ${p1.name}`;
    if (scpu) scpu.textContent = `${cpu.name_jp} ${cpu.name}`;
    if (sp1Img) sp1Img.src = getCharacterPortraitUrl(p1);
    if (scpuImg) scpuImg.src = getCharacterPortraitUrl(cpu);
    splash?.classList.add('active');
    this.addBattleTimer(() => {
      splash?.classList.remove('active');
      if (!this.battle || this.matchEnded || this.screen !== 'BATTLE') return;
      const ra = $('round-announce');
      const rt = $('round-announce-text');
      const steps = [
        { delay: 0, text: '3' },
        { delay: 550, text: '2' },
        { delay: 1100, text: '1' },
        { delay: 1650, text: 'LET THE FIGHT BEGIN!' },
      ];
      ra?.classList.add('active');
      this.audio.playMatchStartAnnouncer();
      steps.forEach(st => {
        this.addBattleTimer(() => {
          if (rt && (this.screen === 'BATTLE' || this.screen === 'QUIZ')) rt.textContent = st.text;
        }, st.delay);
      });
      this.addBattleTimer(() => ra?.classList.remove('active'), 2700);
    }, 1150);
  }

  private resizeBattleCanvas(resetPositions = false): void {
    const canvas = $('battle-canvas') as HTMLCanvasElement | null;
    const fxCanvas = $('battle-fx-canvas') as HTMLCanvasElement | null;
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

  private renderBattleHUD(): void {
    if (!this.battle) return;
    const { player, cpu } = this.battle;

    const p1Name = $('battle-p1-name');
    const cpuName = $('battle-cpu-name');
    const p1Avatar = $('battle-p1-avatar');
    const cpuAvatar = $('battle-cpu-avatar');
    const p1Elem = $('battle-p1-elem');
    const cpuElem = $('battle-cpu-elem');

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
    if (p1Elem) p1Elem.textContent = ELEMENT_EMOJI[player.character.element] || '';
    if (cpuElem) cpuElem.textContent = ELEMENT_EMOJI[cpu.character.element] || '';

    this.updateHpDom('p1', player.currentHp, player.maxHp);
    this.updateHpDom('cpu', cpu.currentHp, cpu.maxHp);
    this.updateKiDom('p1', player.ki, player.maxKi);
    this.updateKiDom('cpu', cpu.ki, cpu.maxKi);

    const timerEl = $('battle-timer');
    if (timerEl) {
      timerEl.textContent = `${Math.max(0, Math.ceil(this.battle.timer))}`;
      timerEl.classList.toggle('battle__timer--warning', this.battle.timer <= 15);
    }

    const roundEl = $('battle-round');
    if (roundEl) {
      roundEl.textContent = `TURN ${this.battle.turnNumber} • ROUND ${this.battle.roundNumber}`;
    }

    const comboFill = $('combo-meter-fill');
    const comboStreak = $('combo-meter-streak');
    const comboBonusPct = Math.min(24, this.battle.comboCounter * 4);
    if (comboFill) {
      comboFill.style.width = `${Math.min(100, (comboBonusPct / 24) * 100)}%`;
      comboFill.classList.toggle('is-hot', this.battle.comboCounter >= 3);
    }
    if (comboStreak) {
      comboStreak.textContent =
        this.battle.comboCounter > 0
          ? `x${this.battle.comboCounter} (+${comboBonusPct}% DMG)`
          : 'x0';
      comboStreak.classList.toggle('active', this.battle.comboCounter > 0);
    }

    // Combat Log
    const logEl = $('damage-log');
    if (logEl) {
      logEl.innerHTML = this.battle.battleLog
        .slice(-6)
        .reverse()
        .map(entry => {
          const derivedTag =
            entry.tag ??
            (entry.quizCorrect === false
              ? 'MISS'
              : entry.isCrit || entry.damage >= 240
                ? 'CRIT'
                : entry.damage < 0
                  ? 'HEAL'
                  : entry.damage > 0
                    ? 'HIT'
                    : 'MOVE');

          const cls =
            derivedTag === 'MISS'
              ? 'damage-log__entry--miss'
              : derivedTag === 'ULT'
                ? 'damage-log__entry--ult'
                : derivedTag === 'CRIT'
                  ? 'damage-log__entry--critical'
                  : derivedTag === 'HEAL' || derivedTag === 'GUARD'
                    ? 'damage-log__entry--heal'
                    : derivedTag === 'BUFF' || derivedTag === 'MOVE'
                      ? 'damage-log__entry--tactic'
                      : 'damage-log__entry--damage';

          const dmgStr =
            entry.damage > 0
              ? `-${entry.damage} HP`
              : entry.damage < 0
                ? `+${-entry.damage} HP`
                : derivedTag === 'MISS'
                  ? '0 HP'
                  : derivedTag === 'BUFF'
                    ? '+ATK'
                    : 'POS';

          const impactPct =
            entry.damage > 0
              ? Math.min(100, Math.max(14, Math.round((entry.damage / 340) * 100)))
              : entry.damage < 0
                ? Math.min(100, Math.max(20, Math.round((-entry.damage / 150) * 100)))
                : derivedTag === 'BUFF' || derivedTag === 'MOVE'
                  ? 48
                  : 0;

          const cleanAction = entry.action.replace(/\s*\(MISS!\)$/, '');

          return `<div class="damage-log__entry ${cls}">
            <div class="damage-log__top">
              <span class="damage-log__actor ${entry.actor === 'player' ? 'is-p1' : 'is-cpu'}">${entry.actor === 'player' ? 'P1' : 'CPU'}</span>
              <span class="damage-log__turn">T${entry.turn}</span>
              <span class="damage-log__tag tag--${derivedTag.toLowerCase()}">${derivedTag}</span>
              <span class="damage-log__delta">${dmgStr}</span>
            </div>
            <div class="damage-log__action" title="${escapeHtml(cleanAction)}">${escapeHtml(cleanAction)}</div>
            <div class="damage-log__bar"><span style="width:${impactPct}%"></span></div>
          </div>`;
        })
        .join('');
    }
    this.renderTacticalCombatHUD();
  }

  private getElementMultiplier(atk: ElementType, def: ElementType): number {
    const strong: Record<ElementType, ElementType[]> = {
      fire: ['wind', 'ice'],
      water: ['fire'],
      earth: ['lightning', 'fire'],
      wind: ['earth', 'lightning'],
      lightning: ['water', 'ice'],
      ice: ['wind', 'earth'],
      light: ['dark'],
      dark: ['light'],
    };
    if (strong[atk]?.includes(def)) return 1.25;
    if (strong[def]?.includes(atk)) return 0.85;
    return 1.0;
  }

  private gainFever(amount: number): void {
    if (!this.battle || amount <= 0) return;
    if (this.overdriveTurns > 0) return;
    this.playerFever = Math.min(100, this.playerFever + amount);
    if (this.playerFever >= 100) {
      this.playerFever = 0;
      this.overdriveTurns = 2;
      this.audio.playSFX('charge');
      this.effects.flashElement(this.battle.player.character.element, 0.25);
      this.renderer.triggerHealOrBuff('p1', '⚡ OVERDRIVE SURGE!', '#fbbf24');
      this.logBattle('player', 'OVERDRIVE SURGE (+35% DMG, 50% KI)', 0, null, 'BUFF', true);
    }
  }

  private applyStatusEffect(fighter: FighterState, type: StatusEffect['type'], turnsLeft: number, value: number): void {
    const existing = fighter.statusEffects.find(s => s.type === type);
    if (existing) {
      existing.turnsLeft = Math.max(existing.turnsLeft, turnsLeft);
      existing.value = Math.max(existing.value, value);
    } else {
      fighter.statusEffects.push({ type, turnsLeft, value });
    }
  }

  private tickFighterStatuses(): void {
    if (!this.battle) return;
    const { player, cpu } = this.battle;
    const process = (f: FighterState, side: 'p1' | 'cpu'): void => {
      const next: StatusEffect[] = [];
      for (const st of f.statusEffects) {
        if (st.type === 'burn' || st.type === 'poison') {
          const dmg = Math.max(12, Math.round(st.value));
          f.currentHp = Math.max(1, f.currentHp - dmg);
          this.effects.setHpBarTarget(side, f.currentHp);
          this.renderer.triggerHealOrBuff(side, `🔥 -${dmg}`, '#fb7185');
        } else if (st.type === 'shock') {
          const dmg = Math.max(10, Math.round(st.value));
          f.currentHp = Math.max(1, f.currentHp - dmg);
          f.ki = Math.max(0, f.ki - 8);
          this.effects.setHpBarTarget(side, f.currentHp);
          this.renderer.triggerHealOrBuff(side, `⚡ -${dmg} / -8 KI`, '#facc15');
        } else if (st.type === 'regen') {
          const heal = Math.max(20, Math.round(st.value));
          f.currentHp = Math.min(f.maxHp, f.currentHp + heal);
          this.effects.setHpBarTarget(side, f.currentHp);
          this.renderer.triggerHealOrBuff(side, `🌿 +${heal}`, '#34d399');
        }
        const rem = st.turnsLeft - 1;
        if (rem > 0) next.push({ ...st, turnsLeft: rem });
      }
      f.statusEffects = next;
    };
    process(player, 'p1');
    process(cpu, 'cpu');
    if (this.partnerAssistCd > 0) this.partnerAssistCd -= 1;
    if (this.overdriveTurns > 0) this.overdriveTurns -= 1;
    if (this.activeBattleEvent) {
      if (this.activeBattleEvent.id === 'surge') {
        player.ki = Math.min(player.maxKi, player.ki + 15);
      } else if (this.activeBattleEvent.id === 'shield') {
        player.currentHp = Math.min(player.maxHp, player.currentHp + 35);
        this.effects.setHpBarTarget('p1', player.currentHp);
      }
      this.activeBattleEvent.turnsLeft -= 1;
      if (this.activeBattleEvent.turnsLeft <= 0) this.activeBattleEvent = null;
    }
  }

  private rollBattleEvent(): void {
    if (!this.battle || this.activeBattleEvent) return;
    if (this.battle.turnNumber <= 1 || this.battle.turnNumber % 3 !== 0) return;
    const pool: Array<{ id: 'surge' | 'wind' | 'shield'; label: string; turnsLeft: number }> = [
      { id: 'surge', label: '⚡ KI SURGE (+15 KI/T)', turnsLeft: 2 },
      { id: 'wind', label: '🌪️ WIND CRIT (+20% DMG)', turnsLeft: 2 },
      { id: 'shield', label: '🛡️ AEGIS (+35 HP/T)', turnsLeft: 2 },
    ];
    this.activeBattleEvent = pool[Math.floor(Math.random() * pool.length)];
    this.showToast(`Event Arena: ${this.activeBattleEvent.label}`, '⚔️');
  }

  private renderTacticalCombatHUD(): void {
    if (!this.battle) return;
    const statusIcons: Record<string, string> = {
      burn: '🔥',
      freeze: '❄️',
      shock: '⚡',
      poison: '☠️',
      regen: '🌿',
      atk_up: '⬆️',
      def_up: '🛡️',
    };
    const renderStrip = (id: string, list: StatusEffect[]) => {
      const el = $(id);
      if (!el) return;
      el.innerHTML = list
        .map(
          st =>
            `<span class="status-badge status-badge--${st.type}">${statusIcons[st.type] || '✨'} ${st.type.toUpperCase()} ${st.turnsLeft}T</span>`,
        )
        .join('');
    };
    renderStrip('battle-p1-statuses', this.battle.player.statusEffects);
    renderStrip('battle-cpu-statuses', this.battle.cpu.statusEffects);

    const feverPill = $('fever-meter-pill');
    if (feverPill) {
      if (this.overdriveTurns > 0) {
        feverPill.textContent = `🔥 OVERDRIVE (${this.overdriveTurns}T)`;
        feverPill.classList.add('is-overdrive');
      } else {
        feverPill.textContent = `⚡ FEVER ${Math.round(this.playerFever)}%`;
        feverPill.classList.remove('is-overdrive');
      }
    }

    const evPill = $('battle-event-pill');
    if (evPill) {
      if (this.activeBattleEvent) {
        evPill.textContent = `${this.activeBattleEvent.label} (${this.activeBattleEvent.turnsLeft}T)`;
        evPill.classList.remove('is-hidden');
      } else {
        evPill.classList.add('is-hidden');
      }
    }

    const assistBtn = $('btn-mecha-emote') as HTMLButtonElement | null;
    if (assistBtn) {
      const span = assistBtn.querySelector('span');
      if (span) {
        span.textContent = this.partnerAssistCd > 0 ? `🤝 CD ${this.partnerAssistCd}T` : this.tr('battle.emote');
      }
      assistBtn.disabled = this.partnerAssistCd > 0 || this.battle.phase !== 'PLAYER_TURN';
    }
  }

  private updateHpDom(side: 'p1' | 'cpu', cur: number, max: number): void {
    const pct = Math.max(0, Math.min(100, (cur / max) * 100));
    const fill = $(`battle-${side}-hp-fill`);
    const trail = $(`battle-${side}-hp-trail`);
    const text = $(`battle-${side}-hp-text`);
    if (fill) {
      fill.style.width = `${pct}%`;
      fill.classList.toggle('hp-bar__fill--mid', pct <= 60 && pct > 30);
      fill.classList.toggle('hp-bar__fill--low', pct <= 30);
    }
    if (trail) {
      trail.style.width = `${pct}%`;
    }
    if (text) text.textContent = `${Math.max(0, Math.round(cur))} / ${max}`;
  }

  private updateKiDom(side: 'p1' | 'cpu', cur: number, max: number): void {
    const pct = Math.max(0, Math.min(100, (cur / max) * 100));
    const fill = $(`battle-${side}-ki-fill`);
    const text = $(`battle-${side}-ki-text`);
    if (fill) {
      fill.style.width = `${pct}%`;
      fill.classList.toggle('ki-ready', cur >= 75);
    }
    if (text) text.textContent = `KI ${cur}/${max}`;
  }

  private getSkillRule(skill: Skill): { kiCost: number; kiGain: number; cooldown: number } {
    const od = this.overdriveTurns > 0 ? 0.5 : 1;
    if (skill.type === 'ultimate') return { kiCost: Math.round((skill.kiCost ?? 75) * od), kiGain: 0, cooldown: skill.cooldown ?? 3 };
    if (skill.type === 'special') return { kiCost: Math.round((skill.kiCost ?? 35) * od), kiGain: 0, cooldown: skill.cooldown ?? 1 };
    if (skill.type === 'defense') return { kiCost: 0, kiGain: 20, cooldown: skill.cooldown ?? 2 };
    if (skill.type.startsWith('move_')) return { kiCost: 0, kiGain: 30, cooldown: 0 };
    return { kiCost: 0, kiGain: 25, cooldown: 0 };
  }

  private tickCooldowns(fighter: FighterState): void {
    fighter.skillCooldowns = fighter.skillCooldowns.map(cd => Math.max(0, cd - 1));
  }

  private getDisplaySkillName(sk: Skill): string {
    const labels = getLocalizedSkillCopy(this.studyLang);
    if (sk.type === 'physical' || sk.type === 'defense' || sk.type === 'special' || sk.type === 'ultimate') {
      return labels[sk.type];
    }
    return sk.name;
  }

  private renderSkillAndMoveButtons(): void {
    if (!this.battle) return;
    const container = $('skill-buttons');
    if (!container) return;
    container.innerHTML = '';

    const turnLocked = this.battle.phase !== 'PLAYER_TURN';
    const { player } = this.battle;
    const moveCopy = getLocalizedSkillCopy(this.studyLang);

    // 4 Character Attack Skills (1-4) localized cleanly for the studied language
    player.character.skills.forEach((sk, i) => {
      const rule = this.getSkillRule(sk);
      const cd = player.skillCooldowns[i] ?? 0;
      const notEnoughKi = player.ki < rule.kiCost;
      const btn = document.createElement('button');
      btn.className = 'skill-btn';
      btn.disabled = turnLocked || cd > 0 || notEnoughKi;
      const icon = sk.type === 'ultimate' ? '💥' : sk.type === 'special' ? '✨' : sk.type === 'defense' ? '🛡️' : '⚔️';
      const costBadge =
        cd > 0
          ? `<span class="skill-btn__cost is-locked">CD ${cd}T</span>`
          : rule.kiCost > 0
            ? `<span class="skill-btn__cost ${notEnoughKi ? 'is-locked' : 'is-spend'}">${rule.kiCost} KI</span>`
            : `<span class="skill-btn__cost is-gain">+${rule.kiGain} KI</span>`;
      const estDmg = sk.damage > 0 ? `${Math.round(sk.damage * 0.85)} DMG` : 'GUARD+HEAL';
      const displayName = this.getDisplaySkillName(sk);
      btn.innerHTML = `
        <span class="skill-btn__key">${i + 1}</span>
        <span class="skill-btn__name" title="${displayName}">${icon} ${displayName}</span>
        <div class="skill-btn__meta">
          <span class="skill-btn__damage">${estDmg}</span>
          ${costBadge}
        </div>
      `;
      btn.addEventListener('click', () => this.triggerBattleSkill(i));
      container.appendChild(btn);
    });

    // 3 Movement Missions (Q, E, R) localized cleanly for the studied language
    MOVEMENT_MISSIONS.forEach((mv, idx) => {
      const mInfo = moveCopy[mv.id];
      const btn = document.createElement('button');
      btn.className = 'skill-btn skill-btn--move';
      btn.disabled = turnLocked;
      btn.innerHTML = `
        <span class="skill-btn__key">${mv.key}</span>
        <span class="skill-btn__name" title="${mInfo.label}">🏃 ${mInfo.label}</span>
        <div class="skill-btn__meta">
          <span class="skill-btn__move-desc">${mInfo.desc}</span>
          <span class="skill-btn__cost is-gain">+30 KI</span>
        </div>
      `;
      btn.addEventListener('click', () => this.triggerMovementMission(idx));
      container.appendChild(btn);
    });
  }

  private triggerBattleSkill(skillIdx: number): void {
    if (!this.battle || this.battle.phase !== 'PLAYER_TURN') return;
    const rawSkill = this.battle.player.character.skills[skillIdx];
    if (!rawSkill) return;
    const skill: Skill = { ...rawSkill, name: this.getDisplaySkillName(rawSkill) };
    const rule = this.getSkillRule(skill);
    const cd = this.battle.player.skillCooldowns[skillIdx] ?? 0;
    if (cd > 0 || this.battle.player.ki < rule.kiCost) {
      this.audio.playSFX('miss');
      return;
    }
    this.audio.playSFX('select');
    this.battle.phase = 'QUIZ_ACTIVE';
    this.battle.selectedSkill = skill;
    this.renderSkillAndMoveButtons();
    this.openQuiz(skill);
  }

  private triggerMovementMission(moveIdx: number): void {
    if (!this.battle || this.battle.phase !== 'PLAYER_TURN') return;
    const mv = MOVEMENT_MISSIONS[moveIdx];
    if (!mv) return;
    const mInfo = getLocalizedSkillCopy(this.studyLang)[mv.id];
    this.audio.playSFX('select');
    const moveSkill: Skill = {
      name: mInfo.label,
      damage: 0,
      type: mv.id,
      quiz_type: mv.quizType,
    };
    this.battle.phase = 'QUIZ_ACTIVE';
    this.battle.selectedSkill = moveSkill;
    this.renderSkillAndMoveButtons();
    this.openQuiz(moveSkill);
  }

  // ---------------------------------------------------------------------------
  // 5-Tier Difficulty Course System & Textbook Library
  // ---------------------------------------------------------------------------
  private setCourseLevel(level: CourseLevel): void {
    this.selectedCourseLevel = level;
    const cfg = COURSE_LEVEL_META[level];
    this.progress.settings.difficulty = cfg.diff;
    this.progress.settings.quizTimeLimit = cfg.timer;

    const bookLevel = Math.min(3, level) as 1 | 2 | 3;
    const firstInLevel = this.data.textbooks?.find(b => b.level === bookLevel);
    if (firstInLevel) this.selectedBookId = firstInLevel.id;
    this.saveProgress();
    this.updateLevelPillsUI();
    if (this.screen === 'LIBRARY') this.renderLibrary();
  }

  private updateLevelPillsUI(): void {
    const cfg = COURSE_LEVEL_META[this.selectedCourseLevel];

    document.querySelectorAll<HTMLElement>('[data-course-level]').forEach(btn => {
      const active = Number(btn.dataset.courseLevel) === this.selectedCourseLevel;
      btn.classList.toggle('active', active);
      btn.setAttribute('aria-selected', String(active));
    });

    const jlptSync = $('jlpt-sync-badge');
    if (jlptSync) {
      jlptSync.textContent =
        this.studyLang === 'ja'
          ? this.tr('lobby.jlpt.target', { tier: cfg.tier })
          : `${this.getExamShortName()} • Lv.${this.selectedCourseLevel}`;
    }
    const footerDiff = $('lobby-footer-diff');
    if (footerDiff) {
      const tierTxt = this.studyLang === 'ja' ? cfg.tier : `Lv.${this.selectedCourseLevel} (${this.getExamShortName()})`;
      footerDiff.textContent = `${cfg.code} (${tierTxt} • ${cfg.timer}s)`;
    }

    document.querySelectorAll<HTMLElement>('[data-jlpt-pip]').forEach(pip => {
      pip.classList.toggle('is-active', cfg.ranks.includes(pip.dataset.jlptPip || ''));
    });

    const total = this.data?.campaignLevels?.length || 60;
    const cleared = this.campaignCleared.length;
    const toGo = Math.max(0, total - cleared);
    const pct = total > 0 ? Math.round((cleared / total) * 1000) / 10 : 0;

    const hudClear = $('hud-clear-count');
    if (hudClear) hudClear.textContent = `${cleared}/${total}`;

    const titleBadge = $('title-campaign-count');
    if (titleBadge) titleBadge.textContent = this.tr('lobby.camp.pill', { clr: cleared, tot: total, rem: toGo });
    const titlePct = $('title-campaign-pct');
    if (titlePct) titlePct.textContent = `${pct}%`;
    const titleCta = $('title-campaign-cta-text');
    if (titleCta) {
      const nextNum = String(Math.min(total, this.getHighestUnlockedCampaignLevel())).padStart(2, '0');
      titleCta.textContent = toGo === 0
        ? this.tr('lobby.camp.ctaReplay')
        : this.tr(cleared === 0 ? 'lobby.camp.ctaStart' : 'lobby.camp.ctaCont', { num: nextNum });
    }
    const titleSegs = $('title-campaign-segments');
    if (titleSegs) {
      const filled15 = Math.max(cleared > 0 ? 1 : 0, Math.round((cleared / total) * 15));
      titleSegs.innerHTML = Array.from({ length: 15 }, (_, idx) =>
        `<span class="hero-seg ${idx < filled15 ? 'is-filled' : ''}"></span>`,
      ).join('');
    }

    const badge = $('battle-level-badge');
    if (badge) {
      if (this.activeCampaignLevel) {
        const tierLabel = this.getExamTierLabel(this.activeCampaignLevel.jlpt);
        badge.textContent = `🗺️ LV.${this.activeCampaignLevel.level}/${total} (${tierLabel})`;
      } else if (this.activeJlptTier) {
        const modeTag =
          this.activeJlptMode === 'blitz'
            ? `⚡ BLITZ ${Math.ceil(this.jlptBlitzTimer)}s • PTS ${this.jlptScore}`
            : this.activeJlptMode === 'survival'
              ? `💀 SURVIVAL ${'❤️'.repeat(Math.max(0, this.jlptSurvivalLives))}`
              : '⚔️ GAUNTLET';
        const arenaPrefix = this.studyLang === 'ja' ? `JLPT ${this.activeJlptTier}` : `${this.getExamShortName()} ${this.getExamTierLabel(this.activeJlptTier)}`;
        badge.textContent = `🏆 ${arenaPrefix} • ${modeTag}`;
      } else {
        const book = this.battleBookId ? this.data.textbooks.find(b => b.id === this.battleBookId) : null;
        const tierTxt = this.studyLang === 'ja' ? cfg.tier : `Lv.${this.selectedCourseLevel} • ${this.getExamShortName()}`;
        badge.textContent = book ? `${tierTxt} • 📖 ${book.title}` : `${cfg.code} (${tierTxt})`;
      }
    }
    this.updateQuestHeaderUI();
  }

  // ---------------------------------------------------------------------------
  // 45-Level Campaign Progression ("45 Levels To Go") — Per-User Isolated
  // ---------------------------------------------------------------------------
  private getUserScopeId(): string {
    return this.authSession?.userId || 'unauthenticated';
  }

  private getUserStorageKey(base: string): string {
    return `${base}_${this.getUserScopeId()}`;
  }

  private isRememberPreferred(): boolean {
    try {
      return localStorage.getItem(REMEMBER_PREF_KEY) !== '0';
    } catch {
      return true;
    }
  }

  private loadStoredAuthSession(): AuthSession | null {
    try {
      const raw = localStorage.getItem(AUTH_SESSION_KEY) || sessionStorage.getItem(AUTH_SESSION_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<AuthSession>;
        if (parsed && parsed.userId && isValidPlayerName(parsed.username)) {
          return {
            token: parsed.token || '',
            userId: parsed.userId,
            username: parsed.username!.trim().replace(/\s+/g, ' '),
          };
        }
      }
      localStorage.removeItem(AUTH_SESSION_KEY);
      sessionStorage.removeItem(AUTH_SESSION_KEY);
    } catch {
      // ignore invalid storage payload
    }
    return null;
  }

  private saveAuthSession(sess: AuthSession | null, remember?: boolean): void {
    this.authSession = sess;
    const shouldRemember = remember !== undefined ? remember : this.isRememberPreferred();
    try {
      if (sess) {
        const serialized = JSON.stringify(sess);
        localStorage.setItem(REMEMBER_PREF_KEY, shouldRemember ? '1' : '0');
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
      // ignore storage quota errors
    }
    this.updateAuthStatusUI();
  }

  private async apiFetch(url: string, init: RequestInit = {}): Promise<Response> {
    const headers = new Headers(init.headers || {});
    if (this.authSession?.token && !this.authSession.token.startsWith('local_')) {
      headers.set('Authorization', `Bearer ${this.authSession.token}`);
    }
    return fetch(url, { ...init, headers, credentials: 'include' });
  }

  private async ensureAuthSession(): Promise<void> {
    if (!this.authSession || !isValidPlayerName(this.authSession.username)) {
      this.saveAuthSession(null);
      return;
    }
    if (this.authSession.token.startsWith('local_')) {
      return;
    }
    try {
      if (this.authSession.token) {
        const me = await this.apiFetch('/api/auth/me');
        if (me.ok) {
          const info = (await me.json()) as { user_id: string; username: string };
          if (isValidPlayerName(info.username)) {
            this.saveAuthSession({
              token: this.authSession.token,
              userId: info.user_id,
              username: info.username,
            });
            return;
          }
        }
      }
      // Expired or invalid server session: force re-entry of named identity (no guest mode!)
      this.saveAuthSession(null);
    } catch {
      // Keep already-verified named session intact in offline mode
    }
  }

  private updateAuthStatusUI(): void {
    const hudLbl = $('hud-account-label');
    const badge = $('auth-status-badge');
    const signedBanner = $('gate-signed-banner');
    const signedText = $('gate-signed-text');
    const gateForm = $('gate-auth-form');
    const gateErr = $('gate-auth-error');
    const sess = this.hasValidPlayerSession() ? this.authSession : null;
    if (sess) {
      if (hudLbl) hudLbl.textContent = sess.username;
      if (badge) badge.textContent = `🔒 ${sess.username} (Akun Terverifikasi)`;
      if (signedBanner) signedBanner.style.display = 'flex';
      if (signedText) signedText.textContent = this.tr('gate.signedAs', { name: sess.username });
      if (gateForm) gateForm.style.display = 'none';
      if (gateErr) gateErr.style.display = 'none';
    } else {
      if (hudLbl) hudLbl.textContent = 'Wajib Masuk';
      if (badge) badge.textContent = '🔒 Belum Masuk (Nama Wajib Diisi)';
      if (signedBanner) signedBanner.style.display = 'none';
      if (gateForm) gateForm.style.display = 'flex';
    }
  }

  private getUserLangStorageKey(base: string): string {
    return `${base}_${this.studyLang}_${this.getUserScopeId()}`;
  }

  private loadCampaignCleared(): number[] {
    try {
      const raw = localStorage.getItem(this.getUserLangStorageKey(CAMPAIGN_KEY_BASE));
      if (raw) {
        const arr = JSON.parse(raw) as number[];
        if (Array.isArray(arr)) return arr;
      }
    } catch {
      // ignore
    }
    return [];
  }

  private saveCampaignCleared(): void {
    try {
      localStorage.setItem(this.getUserLangStorageKey(CAMPAIGN_KEY_BASE), JSON.stringify(this.campaignCleared));
    } catch {
      // ignore
    }
  }

  private getHighestUnlockedCampaignLevel(): number {
    const maxCleared = this.campaignCleared.length > 0 ? Math.max(...this.campaignCleared) : 0;
    return Math.min(this.data?.campaignLevels?.length || 60, maxCleared + 1);
  }

  private renderCampaignMap(): void {
    const isJa = this.studyLang === 'ja';
    const meta = getStudyLanguageMeta(this.studyLang);
    const examShort = this.getExamShortName();
    const allLevels = this.data.campaignLevels || [];
    const total = allLevels.length || 60;

    const campTitle = document.querySelector<HTMLElement>('#screen-campaign .screen-header__title');
    const campSub = document.querySelector<HTMLElement>('#screen-campaign .screen-header__subtitle');
    if (campTitle) campTitle.textContent = isJa ? this.tr('camp.title') : `CAMPAIGN ${meta.native.toUpperCase()} ${total}-LEVEL`;
    if (campSub) campSub.textContent = isJa ? this.tr('camp.subtitle') : `${meta.examStandard} — ${total} Stage (Beginner → Grandmaster)`;

    const arcNamesNonJa = [
      `SEMUA (${total})`,
      'ARC 1: DASAR (1–9)',
      'ARC 2: MENENGAH (10–19)',
      'ARC 3: LANJUTAN (20–29)',
      'ARC 4: UJIAN RESMI (30–38)',
      'ARC 5: NATIVE MASTER (39–45)',
      'ARC 6: GRANDMASTER (46–60)',
    ];
    document.querySelectorAll<HTMLElement>('[data-campaign-arc]').forEach(btn => {
      const idx = Number(btn.dataset.campaignArc) || 0;
      if (isJa) {
        const key = idx === 0 ? 'camp.arcAll' : (`camp.arc${idx}` as I18nKey);
        btn.textContent = this.tr(key);
      } else {
        btn.textContent = arcNamesNonJa[idx] || btn.textContent;
      }
    });

    const clearedSet = new Set(this.campaignCleared);
    const clearedCount = clearedSet.size;
    const toGo = Math.max(0, total - clearedCount);
    const highestUnlocked = this.getHighestUnlockedCampaignLevel();

    const summaryEl = $('campaign-summary');
    const fillEl = $('campaign-progress-fill');
    const nextBtn = $('btn-campaign-next');
    const gridEl = $('campaign-levels-grid');

    if (summaryEl) {
      summaryEl.textContent = this.tr('camp.summary', { clr: clearedCount, tot: total, rem: toGo });
    }
    if (fillEl) {
      fillEl.style.width = `${Math.round((clearedCount / total) * 100)}%`;
    }
    if (nextBtn) {
      nextBtn.textContent = toGo === 0
        ? this.tr('camp.allCleared')
        : this.tr('camp.nextBtn', { next: highestUnlocked, rem: toGo });
    }

    document.querySelectorAll<HTMLElement>('[data-campaign-arc]').forEach(tab => {
      tab.classList.toggle('active', Number(tab.dataset.campaignArc) === this.selectedCampaignArc);
    });

    if (!gridEl) return;
    gridEl.innerHTML = '';

    const visible =
      this.selectedCampaignArc === 0
        ? allLevels
        : allLevels.filter(l => l.arc === this.selectedCampaignArc);

    const arcStageFocus = ['Script & Dasar', 'Kosakata Inti', 'Pola Tata Bahasa', 'Membaca & Ujian', 'Native & Fasih', 'Grandmaster Trial'];
    visible.forEach(lv => {
      const isCleared = clearedSet.has(lv.level);
      const isUnlocked = lv.level <= highestUnlocked || isCleared;
      const elemCol = ELEMENT_COLORS[lv.boss_element] || '#FFD700';
      const elemIcon = ELEMENT_EMOJI[lv.boss_element] || '✨';
      const stageBadge = isJa ? lv.jlpt : `${examShort} Lv.${Math.min(5, Math.max(1, lv.arc))}`;
      const stageTitle = isJa ? lv.title.replace(/^Level \d+:\s*/, '') : `${meta.native} • ${arcStageFocus[Math.max(0, Math.min(5, lv.arc - 1))]}`;

      const card = document.createElement('button');
      card.className = `campaign-card ${isCleared ? 'cleared' : isUnlocked ? 'unlocked' : 'locked'}`;
      card.disabled = !isUnlocked;
      card.style.borderTopColor = isCleared ? '#22c55e' : isUnlocked ? elemCol : 'rgba(255,255,255,0.08)';
      card.innerHTML = `
        <div class="campaign-card__head">
          <span class="campaign-card__num">LV.${String(lv.level).padStart(2, '0')}</span>
          <span class="campaign-card__jlpt">${stageBadge}</span>
          <span class="campaign-card__status">${isCleared ? '✅' : isUnlocked ? '⚔️' : '🔒'}</span>
        </div>
        <div class="campaign-card__title">${escapeHtml(stageTitle)}</div>
        <div class="campaign-card__boss">${elemIcon} ${escapeHtml(isJa ? `${lv.boss_name_jp} ${lv.boss_name}` : lv.boss_name)} • HP ${lv.boss_hp}</div>
        <div class="campaign-card__meta">⏱ ${lv.time_limit}s • +${lv.xp_reward} XP</div>
      `;
      if (isUnlocked) {
        card.addEventListener('click', () => {
          this.audio.playSFX('confirm');
          this.startCampaignLevel(lv);
        });
      }
      gridEl.appendChild(card);
    });
  }

  private startCampaignLevel(lv: CampaignLevelData): void {
    this.isStoryMode = false;
    this.battleBookId = null;
    this.activeJlptTier = null;
    this.activeCampaignLevel = lv;
    this.selectedStageIndex = lv.stage_idx % STAGES.length;

    const bossIdx = this.data.characters.findIndex(c => c.id === lv.boss_id);
    this.selectedCpuIndex = bossIdx >= 0 ? bossIdx : (lv.level - 1) % this.data.characters.length;
    this.startBattle();
  }

  // ---------------------------------------------------------------------------
  // JLPT Level Games Arena (N5 -> N4 -> N3 -> N2 -> N1)
  // ---------------------------------------------------------------------------
  private loadJlptRecords(): Record<JLPTTier, JLPTRecord> {
    const base: Record<JLPTTier, JLPTRecord> = {
      N5: { passed: false, bestScore: 0, bestAccuracy: 0, bestStreak: 0 },
      N4: { passed: false, bestScore: 0, bestAccuracy: 0, bestStreak: 0 },
      N3: { passed: false, bestScore: 0, bestAccuracy: 0, bestStreak: 0 },
      N2: { passed: false, bestScore: 0, bestAccuracy: 0, bestStreak: 0 },
      N1: { passed: false, bestScore: 0, bestAccuracy: 0, bestStreak: 0 },
    };
    try {
      const raw = localStorage.getItem(this.getUserLangStorageKey(JLPT_KEY_BASE));
      if (raw) return { ...base, ...(JSON.parse(raw) as Partial<Record<JLPTTier, JLPTRecord>>) };
    } catch {
      // ignore
    }
    return base;
  }

  private saveJlptRecords(): void {
    try {
      localStorage.setItem(this.getUserLangStorageKey(JLPT_KEY_BASE), JSON.stringify(this.jlptRecords));
    } catch {
      // ignore
    }
  }

  private renderJlptArena(): void {
    const tiersEl = $('jlpt-tiers-grid');
    const detailEl = $('jlpt-tier-detail');
    if (!tiersEl || !detailEl) return;

    const isJa = this.studyLang === 'ja';
    const meta = getStudyLanguageMeta(this.studyLang);
    const examShort = this.getExamShortName();

    const jTitle = document.querySelector<HTMLElement>('#screen-jlpt .screen-header__title');
    const jSub = document.querySelector<HTMLElement>('#screen-jlpt .screen-header__subtitle');
    const mockLbl = document.querySelector<HTMLElement>('[data-i18n="jlpt.mockToggle"]');
    const gTitle = document.querySelector<HTMLElement>('[data-i18n="jlpt.gauntletTitle"]');
    const bTitle = document.querySelector<HTMLElement>('[data-i18n="jlpt.blitzTitle"]');
    const sTitle = document.querySelector<HTMLElement>('[data-i18n="jlpt.survivalTitle"]');
    if (jTitle) jTitle.textContent = isJa ? this.tr('jlpt.title') : `ARENA UJIAN ${examShort.toUpperCase()}`;
    if (jSub) jSub.textContent = isJa ? this.tr('jlpt.subtitle') : `${meta.native} (${meta.examStandard}) — Pilih Level 1 s/d 5 & Mode Game!`;
    if (mockLbl) {
      mockLbl.textContent = isJa
        ? this.tr('jlpt.mockToggle')
        : '🎓 Mode Mock Test Resmi (Sembunyikan Terjemahan & Petunjuk • Skala 0–250, Lulus ≥ 200)';
    }
    if (gTitle) gTitle.textContent = isJa ? this.tr('jlpt.gauntletTitle') : `⚔️ ${examShort.toUpperCase()} BOSS GAUNTLET`;
    if (bTitle) bTitle.textContent = isJa ? this.tr('jlpt.blitzTitle') : `⚡ ${examShort.toUpperCase()} SPEED BLITZ (60s)`;
    if (sTitle) sTitle.textContent = isJa ? this.tr('jlpt.survivalTitle') : `💀 ${examShort.toUpperCase()} SURVIVAL (3 NYAWA)`;

    const levels = this.data.jlptLevels || [];
    const multiBank = this.getActiveMultiBank();
    const nonJaNames = ['Beginner', 'Intermediate', 'Hard', 'Ultra', 'Native Level'];
    tiersEl.innerHTML = '';

    levels.forEach((lvl, idx) => {
      const rec = this.jlptRecords[lvl.tier];
      const tierBadge = isJa ? lvl.tier : `Lv.${idx + 1}`;
      const rankTitle = isJa ? lvl.rank_title : `${examShort} • ${nonJaNames[idx] || lvl.rank_title}`;
      const itemCount = isJa
        ? lvl.questions.length
        : multiBank.filter(x => x.level <= idx + 1).length;
      const card = document.createElement('button');
      card.className = 'jlpt-tier-card' + (lvl.tier === this.selectedJlptTier ? ' active' : '');
      card.style.borderTopColor = lvl.color;
      card.innerHTML = `
        <div class="jlpt-tier-card__top">
          <span class="jlpt-tier-badge" style="background:${lvl.color}22;color:${lvl.color};border-color:${lvl.color}">${tierBadge}</span>
          <span class="jlpt-cert-pill ${rec.passed ? 'passed' : ''}">${rec.passed ? this.tr('jlpt.certified') : this.tr('jlpt.challenge')}</span>
        </div>
        <div class="jlpt-tier-card__rank">${rankTitle}</div>
        <div class="jlpt-tier-card__meta">⏱ ${lvl.time_limit}s • ${itemCount} Items • Best: ${rec.bestScore} pts</div>
      `;
      card.addEventListener('click', () => {
        this.audio.playSFX('select');
        this.selectedJlptTier = lvl.tier;
        this.renderJlptArena();
      });
      tiersEl.appendChild(card);
    });

    const activeIdx = Math.max(0, levels.findIndex(l => l.tier === this.selectedJlptTier));
    const activeLvl = levels[activeIdx] || levels[0];
    if (!activeLvl) return;

    const boss = this.data.characters.find(c => c.id === activeLvl.boss_id) || this.data.characters[0];
    const rec = this.jlptRecords[activeLvl.tier];
    const displayTier = isJa ? `JLPT ${activeLvl.tier}` : `${examShort} Level ${activeIdx + 1}`;
    const displayTitle = isJa
      ? `${activeLvl.title} <span style="color:var(--gold);font-family:var(--jp-font);font-size:1.2rem;">(${activeLvl.title_jp})</span>`
      : `${meta.native} — ${nonJaNames[activeIdx] || activeLvl.rank_title}`;
    const displayDesc = isJa
      ? pickMeaning(this.lang, activeLvl.description_id, activeLvl.description || activeLvl.description_id)
      : `Simulasi ujian ${meta.examStandard} tingkat ${nonJaNames[activeIdx]}: uji kosakata, tata bahasa, bacaan & respons cepat.`;

    detailEl.innerHTML = `
      <div style="border-left:4px solid ${activeLvl.color};padding-left:16px;">
        <div style="font-size:0.78rem;color:${activeLvl.color};font-weight:700;letter-spacing:0.12em;">${displayTier} • ${meta.native}</div>
        <h2 style="font-size:1.75rem;margin:4px 0;">${displayTitle}</h2>
        <p style="color:var(--text-secondary);font-size:0.9rem;line-height:1.5;">${displayDesc}</p>
      </div>
      <div class="jlpt-boss-preview">
        <div>
          <div style="font-size:0.72rem;color:var(--text-muted);letter-spacing:0.1em;">${this.tr('jlpt.bossTitle')}</div>
          <div style="font-size:1.25rem;font-weight:700;color:var(--gold);">${isJa ? `${boss.name_jp} ${boss.name}` : boss.name} (${boss.title})</div>
          <div style="font-size:0.85rem;color:var(--text-secondary);">HP: ${activeLvl.boss_hp} • Timer: ${activeLvl.time_limit}s • ATK: ${activeLvl.cpu_mult}x</div>
        </div>
        <div style="text-align:right;">
          <div style="font-size:0.75rem;color:var(--text-muted);">${this.tr('jlpt.recordTitle', { tier: isJa ? activeLvl.tier : `Lv.${activeIdx + 1}` })}</div>
          <div style="font-size:1.1rem;font-weight:700;color:${rec.passed ? 'var(--success)' : 'var(--text-primary)'};">${rec.passed ? this.tr('jlpt.passed') : this.tr('jlpt.notPassed')} • ${rec.bestScore} • ${rec.bestAccuracy}%</div>
        </div>
      </div>
    `;
  }

  private startJlptGame(tier: JLPTTier, mode: JLPTGameMode): void {
    const lvl = (this.data.jlptLevels || []).find(l => l.tier === tier);
    if (!lvl) return;

    this.isStoryMode = false;
    this.battleBookId = null;
    this.activeCampaignLevel = null;
    this.activeJlptTier = tier;
    this.activeJlptMode = mode;
    this.jlptSurvivalLives = 3;
    this.jlptScore = 0;
    this.jlptBlitzTimer = 60;

    const bossIdx = this.data.characters.findIndex(c => c.id === lvl.boss_id);
    this.selectedCpuIndex = bossIdx >= 0 ? bossIdx : 0;

    this.startBattle();
  }

  private renderLibrary(): void {
    this.updateLevelPillsUI();
    const listEl = $('library-books-list');
    const detailEl = $('library-book-detail');
    const fightBtn = $('btn-library-fight');
    if (!listEl || !detailEl) return;

    const isJa = this.studyLang === 'ja';
    const meta = getStudyLanguageMeta(this.studyLang);
    const examShort = this.getExamShortName();

    const libTitle = document.querySelector<HTMLElement>('#screen-library .screen-header__title');
    const libSub = document.querySelector<HTMLElement>('#screen-library .screen-header__subtitle');
    if (libTitle) libTitle.textContent = isJa ? this.tr('lib.title') : `MODUL BELAJAR ${meta.native.toUpperCase()}`;
    if (libSub) libSub.textContent = isJa ? this.tr('lib.subtitle') : `${meta.examStandard} — Pilih Modul & Level lalu Lawan Boss!`;

    const levelStrip = document.querySelector<HTMLElement>('.library__level-strip');
    if (levelStrip) {
      const stripBtns = levelStrip.querySelectorAll<HTMLElement>('[data-course-level]');
      const nonJaLvTitles = ['LEVEL 1: BEGINNER (Lv.1–2)', 'LEVEL 2: INTERMEDIATE / HARD (Lv.3)', 'LEVEL 3: ULTRA / NATIVE (Lv.4–5)'];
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
      const mods: Array<{ id: string; sec: 'script' | 'vocab' | 'grammar' | 'reading'; title: string; color: string; desc: string }> = [
        { id: 'mod_script', sec: 'script', title: `1. Aksara & Dasar ${meta.native}`, color: '#FF5C77', desc: `Pengenalan bunyi, aksara & ungkapan inti ${meta.native}.` },
        { id: 'mod_vocab', sec: 'vocab', title: `2. Kosakata ${examShort}`, color: '#38D9A9', desc: `Kosakata resmi standar ${meta.examStandard}.` },
        { id: 'mod_grammar', sec: 'grammar', title: `3. Tata Bahasa & Struktur`, color: '#5CA4FF', desc: `Pola kalimat aktif & struktur ujian ${meta.native}.` },
        { id: 'mod_reading', sec: 'reading', title: `4. Pemahaman & Konteks`, color: '#8E6CEF', desc: `Latihan membaca, konteks situasi & ujian tingkat lanjut.` },
      ];
      if (!mods.some(m => m.id === this.selectedBookId)) {
        this.selectedBookId = mods[0].id;
      }

      listEl.innerHTML = '';
      mods.forEach(mod => {
        const items = bank.filter(x => x.section === mod.sec && x.level >= minLv && x.level <= maxLv);
        const fallback = items.length > 0 ? items : bank.filter(x => x.section === mod.sec);
        const card = document.createElement('button');
        card.className = 'library-book-card' + (mod.id === this.selectedBookId ? ' active' : '');
        card.style.borderLeftColor = mod.color;
        card.innerHTML = `
          <div class="library-book-card__title">${mod.title}</div>
          <div class="library-book-card__jp">${meta.native} • ${examShort}</div>
          <div class="library-book-card__meta">Lv.${minLv}–${maxLv} • ${fallback.length} ${this.tr('lib.missions')}</div>
        `;
        card.addEventListener('click', () => {
          this.audio.playSFX('select');
          this.selectedBookId = mod.id;
          this.renderLibrary();
        });
        listEl.appendChild(card);
      });

      const activeMod = mods.find(m => m.id === this.selectedBookId) || mods[0];
      const modItems = bank.filter(x => x.section === activeMod.sec && x.level >= minLv && x.level <= maxLv);
      const showItems = modItems.length > 0 ? modItems : bank.filter(x => x.section === activeMod.sec);

      if (fightBtn) {
        fightBtn.textContent = `${this.tr('lib.fightBoss')} (${meta.native} • Lv.${this.selectedCourseLevel})`;
      }

      detailEl.innerHTML = `
        <div class="library-detail__header" style="border-left:4px solid ${activeMod.color};padding-left:14px;">
          <div class="library-detail__badge">${examShort} • Lv.${minLv}–${maxLv}</div>
          <h2 class="library-detail__title">${activeMod.title}</h2>
          <p class="library-detail__desc">${activeMod.desc}</p>
        </div>
        <div class="library-chapters">
          <div class="library-chapter">
            <div class="library-chapter__head">
              <div><strong>${meta.native} — ${activeMod.title}</strong></div>
              <div style="font-size:0.8rem;color:var(--text-secondary);margin-top:4px;">${showItems.length} item latihan standar ${meta.examStandard}</div>
            </div>
            <div class="library-items">
              ${showItems
                .map(
                  (it, idx) => `
                <div class="library-item">
                  <div class="library-item__top">
                    <span class="library-item__prompt">${it.prompt}</span>
                    <button class="btn-generic library-speak-btn" data-speak="${encodeURIComponent(it.speakText)}" style="padding:2px 8px;font-size:0.75rem;">🔊</button>
                  </div>
                  <div class="library-item__reading">${it.reading} • ${it.examTag}</div>
                  <div class="library-item__qa"><strong>Q${idx + 1}:</strong> ${it.question} → <span style="color:var(--success);font-weight:700;">${it.answer}</span></div>
                  <div class="library-item__note">💡 ${pickMeaning(this.lang, it.meaning_id, it.meaning_en)} — ${it.explanation}</div>
                </div>`,
                )
                .join('')}
            </div>
          </div>
        </div>
      `;

      detailEl.querySelectorAll<HTMLElement>('.library-speak-btn').forEach(btn => {
        btn.addEventListener('click', () => {
          const text = decodeURIComponent(btn.dataset.speak || '');
          if (text) this.pronunciation.speak(text, meta.speechLang, 0.95);
        });
      });
      return;
    }

    const bookLevel = Math.min(3, this.selectedCourseLevel) as 1 | 2 | 3;
    const books = (this.data.textbooks || []).filter(b => b.level === bookLevel);
    if (!books.some(b => b.id === this.selectedBookId) && books.length > 0) {
      this.selectedBookId = books[0].id;
    }

    listEl.innerHTML = '';
    books.forEach(book => {
      const totalItems = book.chapters.reduce((acc, c) => acc + c.items.length, 0);
      const card = document.createElement('button');
      card.className = 'library-book-card' + (book.id === this.selectedBookId ? ' active' : '');
      card.style.borderLeftColor = book.color;
      card.innerHTML = `
        <div class="library-book-card__title">${book.title}</div>
        <div class="library-book-card__jp">${book.title_jp}</div>
        <div class="library-book-card__meta">${book.jlpt} • ${book.chapters.length} ${this.tr('lib.chapters')} • ${totalItems} ${this.tr('lib.missions')}</div>
      `;
      card.addEventListener('click', () => {
        this.audio.playSFX('select');
        this.selectedBookId = book.id;
        this.renderLibrary();
      });
      listEl.appendChild(card);
    });

    const activeBook = books.find(b => b.id === this.selectedBookId) || books[0];
    if (!activeBook) {
      detailEl.innerHTML = `<div style="color:var(--text-muted)">${this.tr('lib.empty')}</div>`;
      return;
    }

    if (fightBtn) {
      fightBtn.textContent = `${this.tr('lib.fightBoss')} (${activeBook.title} • LV.${activeBook.level})`;
    }

    detailEl.innerHTML = `
      <div class="library-detail__header" style="border-left:4px solid ${activeBook.color};padding-left:14px;">
        <div class="library-detail__badge">${activeBook.level_label} • ${activeBook.jlpt}</div>
        <h2 class="library-detail__title">${activeBook.title} <span style="color:var(--gold);font-family:var(--jp-font);">${activeBook.title_jp}</span></h2>
        <p class="library-detail__desc">${activeBook.description_id}</p>
      </div>
      <div class="library-chapters">
        ${activeBook.chapters
          .map(
            ch => `
          <div class="library-chapter">
            <div class="library-chapter__head">
              <div><strong>${ch.title}</strong> <span style="color:var(--text-muted);font-family:var(--jp-font);">(${ch.title_jp})</span></div>
              <div style="font-size:0.8rem;color:var(--text-secondary);margin-top:4px;">${ch.summary_id}</div>
            </div>
            <div class="library-items">
              ${ch.items
                .map(
                  (it, idx) => `
                <div class="library-item">
                  <div class="library-item__top">
                    <span class="library-item__prompt">${it.prompt}</span>
                    <button class="btn-generic library-speak-btn" data-speak="${encodeURIComponent(it.prompt)}" style="padding:2px 8px;font-size:0.75rem;">🔊</button>
                  </div>
                  <div class="library-item__reading">${it.reading}</div>
                  <div class="library-item__qa"><strong>Q${idx + 1}:</strong> ${it.question} → <span style="color:var(--success);font-weight:700;">${it.answer}</span></div>
                  <div class="library-item__note">💡 ${it.note}</div>
                </div>`,
                )
                .join('')}
            </div>
          </div>`,
          )
          .join('')}
      </div>
    `;

    detailEl.querySelectorAll<HTMLElement>('.library-speak-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        const text = decodeURIComponent(btn.dataset.speak || '');
        if (text) this.quiz.speakJapanese(text);
      });
    });
  }

  // ---------------------------------------------------------------------------
  // Glossary / Japanese Reference Dictionary (Glosarium Kamus Jepang)
  // ---------------------------------------------------------------------------
  private renderGlossary(): void {
    const gridEl = $('glossary-grid');
    const countEl = $('glossary-count');
    if (!gridEl) return;

    const isJa = this.studyLang === 'ja';
    const meta = getStudyLanguageMeta(this.studyLang);
    const examShort = this.getExamShortName();
    const gTitle = document.querySelector<HTMLElement>('#screen-glossary .screen-header__title');
    const gSub = document.querySelector<HTMLElement>('#screen-glossary .screen-header__subtitle');
    if (gTitle) gTitle.textContent = isJa ? this.tr('glo.title') : `KAMUS & REFERENSI ${meta.native.toUpperCase()}`;
    if (gSub) gSub.textContent = isJa ? this.tr('glo.subtitle') : `${meta.examStandard} — Referensi Kosakata, Tata Bahasa & Contoh Ujian`;

    document.querySelectorAll<HTMLElement>('[data-glossary-cat]').forEach(btn => {
      const c = btn.dataset.glossaryCat || '';
      const jaOnly = c === 'hiragana' || c === 'katakana' || c === 'it_tech' || c === 'mensetsu';
      if (jaOnly) btn.style.display = isJa ? '' : 'none';
      if (c === 'kanji') btn.textContent = isJa ? 'KANJI' : 'SCRIPT & READING';
      btn.classList.toggle('active', c === this.glossaryCategory);
    });
    const tierOrder: JLPTTier[] = ['N5', 'N4', 'N3', 'N2', 'N1'];
    document.querySelectorAll<HTMLElement>('[data-glossary-jlpt]').forEach(btn => {
      const tVal = btn.dataset.glossaryJlpt || 'ALL';
      const idx = tierOrder.indexOf(tVal as JLPTTier);
      if (idx >= 0) {
        btn.textContent = isJa ? tVal : `Lv.${idx + 1}`;
      } else {
        btn.textContent = isJa ? this.tr('glo.allJlpt') : 'SEMUA LEVEL';
      }
      btn.classList.toggle('active', tVal === this.glossaryJlpt);
    });

    interface GlossaryCardItem {
      id: string;
      cat: 'hiragana' | 'katakana' | 'vocabulary' | 'kanji' | 'grammar';
      jp: string;
      reading: string;
      meaning: string;
      badge: string;
      extra: string;
      speak: string;
    }

    const items: GlossaryCardItem[] = [];
    const bookmarkSet = new Set(this.progress.bookmarks || []);
    const onlyBookmarks = this.glossaryCategory === 'bookmarks';
    const wantCat = (c: GlossaryCardItem['cat']) =>
      onlyBookmarks || this.glossaryCategory === 'all' || this.glossaryCategory === c;
    const matchJlpt = (tier?: string) => this.glossaryJlpt === 'ALL' || (tier ?? 'N5') === this.glossaryJlpt;
    const matchLevel = (lv: number) => {
      if (this.glossaryJlpt === 'ALL') return true;
      const idx = tierOrder.indexOf(this.glossaryJlpt as JLPTTier);
      return idx < 0 || lv === idx + 1;
    };

    if (!isJa) {
      const bank = this.getActiveMultiBank();
      for (const entry of bank) {
        if (!matchLevel(entry.level)) continue;
        const mappedCat: GlossaryCardItem['cat'] =
          entry.section === 'script' || entry.section === 'reading'
            ? 'kanji'
            : entry.section === 'grammar'
              ? 'grammar'
              : 'vocabulary';
        if (!wantCat(mappedCat) && this.glossaryCategory !== 'all' && !onlyBookmarks) continue;
        const itemId = `ml_${this.studyLang}:${entry.id}`;
        if (onlyBookmarks && !bookmarkSet.has(itemId)) continue;
        items.push({
          id: itemId,
          cat: mappedCat,
          jp: entry.prompt,
          reading: `${entry.reading} • ${examShort} Lv.${entry.level}`,
          meaning: pickMeaning(this.lang, entry.meaning_id, entry.meaning_en),
          badge: `${entry.examTag} • ${entry.section.toUpperCase()}`,
          extra: `${entry.example} — ${entry.explanation}`,
          speak: entry.speakText,
        });
      }
    } else {
      if (wantCat('hiragana') && matchJlpt('N5')) {
      for (const h of this.data.hiragana) {
        const itemId = `hiragana:${h.char}`;
        if (onlyBookmarks && !bookmarkSet.has(itemId)) continue;
        items.push({
          id: itemId,
          cat: 'hiragana',
          jp: h.char,
          reading: h.romaji,
          meaning: h.mnemonic || `Hiragana ${h.row.toUpperCase()} (${h.type})`,
          badge: 'HIRAGANA • N5',
          extra: `Row: ${h.row.toUpperCase()}`,
          speak: h.char,
        });
      }
    }

    if (wantCat('katakana') && matchJlpt('N5')) {
      for (const k of this.data.katakana) {
        const itemId = `katakana:${k.char}`;
        if (onlyBookmarks && !bookmarkSet.has(itemId)) continue;
        items.push({
          id: itemId,
          cat: 'katakana',
          jp: k.char,
          reading: k.romaji,
          meaning: k.mnemonic || `Katakana ${k.row.toUpperCase()} (${k.type})`,
          badge: 'KATAKANA • N5',
          extra: `Row: ${k.row.toUpperCase()}`,
          speak: k.char,
        });
      }
    }

    if (wantCat('vocabulary') || this.glossaryCategory === 'it_tech' || this.glossaryCategory === 'mensetsu') {
      for (const v of this.data.vocabulary) {
        if (!matchJlpt(v.jlpt)) continue;
        if (this.glossaryCategory === 'it_tech' && v.category !== 'it_tech') continue;
        if (this.glossaryCategory === 'mensetsu' && v.category !== 'mensetsu' && v.category !== 'business') continue;
        const itemId = `vocab:${v.word}`;
        if (onlyBookmarks && !bookmarkSet.has(itemId)) continue;
        items.push({
          id: itemId,
          cat: 'vocabulary',
          jp: v.word,
          reading: `${v.reading} (${v.romaji})`,
          meaning: pickMeaning(this.lang, v.meaning_id, v.meaning_en),
          badge: `${v.category === 'it_tech' ? 'IT TECH' : v.category === 'mensetsu' || v.category === 'business' ? 'MENSETSU' : 'VOCAB'} • ${v.jlpt}`,
          extra: v.example ? `${v.example} (${pickMeaning(this.lang, v.example_id || '', v.example_en || '')})` : `${v.type.toUpperCase()} • ${v.category}`,
          speak: v.word,
        });
      }
    }

    if (wantCat('kanji')) {
      for (const k of this.data.kanji) {
        if (!matchJlpt(k.jlpt)) continue;
        const itemId = `kanji:${k.kanji}`;
        if (onlyBookmarks && !bookmarkSet.has(itemId)) continue;
        items.push({
          id: itemId,
          cat: 'kanji',
          jp: k.kanji,
          reading: `音 ${k.onyomi || '-'} | 訓 ${k.kunyomi || '-'}`,
          meaning: pickMeaning(this.lang, k.meaning_id, k.meaning),
          badge: `KANJI • ${k.jlpt}`,
          extra: `${k.strokes} st • ${k.words?.slice(0, 2).join(', ') || k.element.toUpperCase()}`,
          speak: k.kunyomi || k.onyomi || k.kanji,
        });
      }
    }

    if (wantCat('grammar')) {
      for (const g of this.data.grammar) {
        if (!matchJlpt(g.jlpt)) continue;
        const itemId = `grammar:${g.pattern}`;
        if (onlyBookmarks && !bookmarkSet.has(itemId)) continue;
        items.push({
          id: itemId,
          cat: 'grammar',
          jp: g.pattern,
          reading: g.example_reading,
          meaning: pickMeaning(this.lang, g.meaning_id, g.meaning),
          badge: `GRAMMAR • ${g.jlpt}`,
          extra: `${g.example} — "${g.example_en}"`,
          speak: g.example,
        });
      }
    }
    }

    const q = this.glossaryQuery;
    const filtered = q
      ? items.filter(
          it =>
            it.jp.toLowerCase().includes(q) ||
            it.reading.toLowerCase().includes(q) ||
            it.meaning.toLowerCase().includes(q) ||
            it.extra.toLowerCase().includes(q),
        )
      : items;

    if (countEl) {
      countEl.textContent = this.tr('glo.entries', { n: `${filtered.length}/${items.length}` });
    }

    if (filtered.length === 0) {
      gridEl.innerHTML =
        '<div class="glossary-empty">Tidak ada entri yang cocok dengan pencarian / filter ini.</div>';
      return;
    }

    const speechLocale = getStudyLanguageMeta(this.studyLang).speechLang;
    const visible = filtered.slice(0, 120);
    gridEl.innerHTML = visible
      .map(
        it => {
          const isFav = bookmarkSet.has(it.id);
          return `
      <div class="glossary-card glossary-card--${it.cat}">
        <div class="glossary-card__top">
          <span class="glossary-card__badge">${it.badge}</span>
          <div style="display:flex;gap:4px;align-items:center;">
            <button class="glossary-fav-btn ${isFav ? 'active' : ''}" data-glossary-fav="${encodeURIComponent(it.id)}" title="Favorit">${isFav ? '★' : '☆'}</button>
            <button class="glossary-speak-btn" data-glossary-slow="${encodeURIComponent(it.speak)}" title="Putar Pelan 0.65x">🐢</button>
            <button class="glossary-speak-btn" data-glossary-speak="${encodeURIComponent(it.speak)}" title="Dengar Pelafalan">🔊</button>
          </div>
        </div>
        <div class="glossary-card__jp">${it.jp}</div>
        <div class="glossary-card__reading">${it.reading}</div>
        <div class="glossary-card__meaning">${it.meaning}</div>
        <div class="glossary-card__extra">${it.extra}</div>
      </div>`;
        },
      )
      .join('');

    if (filtered.length > visible.length) {
      const more = document.createElement('div');
      more.className = 'glossary-more';
      more.textContent = `Menampilkan ${visible.length} dari ${filtered.length} hasil — ketik kata kunci di kotak pencarian untuk menyaring lebih spesifik.`;
      gridEl.appendChild(more);
    }

    gridEl.querySelectorAll<HTMLElement>('[data-glossary-speak]').forEach(btn => {
      btn.addEventListener('click', () => {
        const txt = decodeURIComponent(btn.dataset.glossarySpeak || '');
        if (txt) this.pronunciation.speak(txt, speechLocale, 0.95);
      });
    });
    gridEl.querySelectorAll<HTMLElement>('[data-glossary-slow]').forEach(btn => {
      btn.addEventListener('click', () => {
        const txt = decodeURIComponent(btn.dataset.glossarySlow || '');
        if (txt) this.pronunciation.speakSlowClear(txt, speechLocale);
      });
    });
    gridEl.querySelectorAll<HTMLElement>('[data-glossary-fav]').forEach(btn => {
      btn.addEventListener('click', () => {
        const id = decodeURIComponent(btn.dataset.glossaryFav || '');
        if (!id) return;
        const curr = new Set(this.progress.bookmarks || []);
        if (curr.has(id)) curr.delete(id);
        else curr.add(id);
        this.progress.bookmarks = Array.from(curr);
        this.saveProgress();
        this.audio.playSFX('select');
        this.renderGlossary();
      });
    });
  }

  // ---------------------------------------------------------------------------
  // Quiz Overlay (Battle & Dojo)
  // ---------------------------------------------------------------------------
  private openQuiz(skill: Skill): void {
    const diffScale =
      this.studyLang === 'ja'
        ? COURSE_LEVEL_META[this.selectedCourseLevel].quizScale
        : this.selectedCourseLevel;

    let q: QuizQuestion | null = null;
    if (this.activeJlptTier) {
      q = this.quiz.generateJLPTQuestion(this.activeJlptTier);
    } else if (this.activeCampaignLevel) {
      const focus = this.activeCampaignLevel.quiz_focus;
      if (focus.startsWith('jlpt_')) {
        q = this.quiz.generateJLPTQuestion(focus.replace('jlpt_', '') as JLPTTier);
      } else if (this.studyLang === 'ja' && focus.startsWith('textbook_L') && Math.random() < 0.65) {
        const lvl = Number(focus.replace('textbook_L', '')) as CourseLevel;
        q = this.quiz.generateTextbookQuestion(null, lvl);
      } else {
        const diff = this.activeCampaignLevel.level <= 15 ? 2 : this.activeCampaignLevel.level <= 29 ? 4 : 5;
        const campaignBase = focus.startsWith('textbook_') ? skill.quiz_type : (focus as Skill['quiz_type']);
        q = this.quiz.generateVariedBattleQuestion(campaignBase, diff, this.activeCampaignLevel.jlpt);
      }
    } else if (this.studyLang === 'ja' && (this.battleBookId || Math.random() < 0.35)) {
      const bookLvl = Math.min(3, this.selectedCourseLevel) as 1 | 2 | 3;
      q = this.quiz.generateTextbookQuestion(this.battleBookId, bookLvl);
    }
    if (!q) {
      q = this.quiz.generateVariedBattleQuestion(skill.quiz_type, diffScale);
    }

    this.activeQuiz = q;
    this.activeQuizSkill = skill;
    this.quizAnswered = false;
    this.quizStartTime = performance.now();
    const jlptLimit = this.activeJlptTier
      ? this.data.jlptLevels.find(l => l.tier === this.activeJlptTier)?.time_limit
      : this.activeCampaignLevel?.time_limit;
    const customLimit = this.progress.settings.quizTimeLimit;
    const tanukiBonus = this.progress.partnerId === 'tanuki' ? 2 : 0;
    const comboPressurePenalty =
      this.selectedCourseLevel >= 3 && (this.battle?.comboCounter || 0) >= 4 ? 1 : 0;
    const tierDefault = COURSE_LEVEL_META[this.selectedCourseLevel]?.timer || 15;
    const baseTimer = (customLimit > 0 ? customLimit : (jlptLimit ?? tierDefault)) + tanukiBonus - comboPressurePenalty;
    this.quizTotal = Math.max(4, baseTimer);
    this.quizRemaining = this.quizTotal;

    this.populateQuizUI(q);
    this.switchScreen('QUIZ');
  }

  private openQuizForDojo(): void {
    const qt: Skill['quiz_type'] =
      this.studyLang !== 'ja'
        ? this.nonJaDojoCat === 'script'
          ? 'hiragana_read'
          : this.nonJaDojoCat === 'grammar'
            ? 'grammar_fill'
            : this.nonJaDojoCat === 'reading'
              ? 'kanji_meaning'
              : 'vocab_translate'
        : ({
            hiragana: 'hiragana_read',
            katakana: 'katakana_read',
            vocabulary: 'vocab_translate',
            kanji: 'kanji_read',
            grammar: 'grammar_fill',
            radicals: 'kanji_meaning',
          } as Record<DojoState['category'], Skill['quiz_type']>)[this.dojo.category];
    const q = this.quiz.generateVariedBattleQuestion(qt, this.studyLang === 'ja' ? 5 : this.selectedCourseLevel);
    this.activeQuiz = q;
    this.activeQuizSkill = null;
    this.quizAnswered = false;
    this.quizStartTime = performance.now();
    this.quizTotal = 15;
    this.quizRemaining = 15;
    this.populateQuizUI(q);
    $('screen-quiz')?.classList.add('active');
    this.screen = 'QUIZ';
  }

  private renderMultiSubsBar(
    el: HTMLElement | null,
    sub: { native?: string; phonetic?: string; primary?: string; secondary?: string } | null,
    forceHide = false,
  ): void {
    if (!el) return;
    if (forceHide || this.progress.settings.showMultiSubs === false || !sub) {
      el.style.display = 'none';
      el.innerHTML = '';
      return;
    }
    const secMode = this.progress.settings.secondarySubLang || 'auto';
    const showPhonetic = this.progress.settings.showRomaji !== false && Boolean(sub.phonetic);
    const chips: string[] = [];
    if (sub.native) {
      chips.push(`<span class="multi-sub-chip multi-sub-chip--native">${sub.native}</span>`);
    }
    if (showPhonetic && sub.phonetic) {
      chips.push(`<span class="multi-sub-chip multi-sub-chip--phonetic">${sub.phonetic}</span>`);
    }
    if (sub.primary) {
      chips.push(`<span class="multi-sub-chip multi-sub-chip--primary">${sub.primary}</span>`);
    }
    if (secMode !== 'none' && sub.secondary && sub.secondary !== sub.primary) {
      chips.push(`<span class="multi-sub-chip multi-sub-chip--secondary">${sub.secondary}</span>`);
    }
    if (chips.length === 0) {
      el.style.display = 'none';
      el.innerHTML = '';
      return;
    }
    el.innerHTML = chips.join('');
    el.style.display = 'flex';
  }

  private populateQuizUI(q: QuizQuestion): void {
    const typeEl = $('quiz-type-label');
    const streakEl = $('quiz-streak');
    const promptEl = $('quiz-question-text');
    const subEl = $('quiz-question-sub');
    const answersEl = $('quiz-answers');
    const quickRef = $('quick-ref-content');
    const explainCard = $('quiz-explain-card');
    if (explainCard) explainCard.style.display = 'none';
    this.pendingQuizAction = null;

    const isMockExam = Boolean(this.activeJlptTier && this.jlptMockTestMode);
    const mockLabel = this.lang === 'id' ? 'MOCK TEST RESMI' : 'OFFICIAL MOCK TEST';
    const dojoLabel = this.lang === 'id' ? 'LATIHAN DOJO' : 'DOJO PRACTICE';
    const comboWord = this.lang === 'id' ? 'Kombo' : this.lang === 'nl' ? 'Combo' : this.lang === 'de' ? 'Kombo' : 'Combo';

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
      promptEl.style.whiteSpace = 'pre-line';
      promptEl.style.textAlign = q.prompt.length > 35 ? 'left' : 'center';
      promptEl.style.fontSize =
        q.prompt.length <= 2
          ? '3.2rem'
          : q.prompt.length <= 8
            ? '2.2rem'
            : q.prompt.length <= 24
              ? '1.45rem'
              : '1.14rem';
      promptEl.style.lineHeight = q.prompt.length > 24 ? '1.42' : '1.28';
    }
    if (subEl) {
      subEl.textContent = isMockExam
        ? `${this.activeJlptTier} Exam • ${this.lang === 'id' ? 'Bantuan Dimatikan' : 'Hints Disabled'}`
        : (q.promptSub ?? '');
    }
    if (quickRef) {
      quickRef.innerHTML = `<strong>${q.prompt}</strong><br>${isMockExam ? mockLabel : q.promptSub || ''}`;
    }

    const hidePreSubs = isMockExam || this.selectedCourseLevel >= 4;
    const rawSubs = this.quiz.getQuestionSubtitles(q, hidePreSubs);
    const correctAns = (q.answers[q.correctIndex] || '').trim().toLowerCase();
    const safePreSubs = rawSubs
      ? {
          native:
            rawSubs.native && (!correctAns || !rawSubs.native.toLowerCase().includes(correctAns))
              ? rawSubs.native
              : undefined,
          phonetic:
            rawSubs.phonetic && (!correctAns || !rawSubs.phonetic.toLowerCase().includes(correctAns))
              ? rawSubs.phonetic
              : undefined,
          primary:
            rawSubs.primary && (!correctAns || !rawSubs.primary.toLowerCase().includes(correctAns))
              ? rawSubs.primary
              : undefined,
          secondary:
            rawSubs.secondary && (!correctAns || !rawSubs.secondary.toLowerCase().includes(correctAns))
              ? rawSubs.secondary
              : undefined,
        }
      : null;
    this.renderMultiSubsBar($('quiz-multi-subs'), safePreSubs, hidePreSubs);

    const locale = getStudyLanguageMeta(this.studyLang).speechLang;
    const isListening = Boolean(
      q.audioHint || q.promptSub?.includes('CHOUKAI') || q.promptSub?.includes('聴解') || q.prompt.includes('【リスニング'),
    );
    if (isListening || (this.progress.settings.autoPronounce && !isMockExam)) {
      this.pronunciation.speak(q.speakText || q.prompt, locale, this.quizVoiceRate, rawSubs?.phonetic);
    }

    if (answersEl) {
      answersEl.innerHTML = '';
      q.answers.forEach((ans, idx) => {
        const btn = document.createElement('button');
        btn.className = 'quiz-answer-btn';
        btn.innerHTML = `
          <span class="quiz-answer-btn__key">${idx + 1}</span>
          <span class="quiz-answer-btn__text">${ans}</span>
          <span class="quiz-answer-btn__icon"></span>
        `;
        btn.addEventListener('click', () => this.handleQuizAnswer(idx));
        answersEl.appendChild(btn);
      });
    }

    this.updateQuizTimerUI();
  }

  private updateQuizTimerUI(): void {
    const ring = $('quiz-timer-ring');
    const sec = $('quiz-timer-seconds');
    const pct = Math.max(0, Math.min(100, (this.quizRemaining / this.quizTotal) * 100));
    if (ring) {
      ring.style.setProperty('--timer-pct', `${pct}`);
      ring.classList.toggle('quiz-timer__ring--warning', pct <= 30);
    }
    if (sec) sec.textContent = `${Math.max(0, Math.ceil(this.quizRemaining))}s`;
  }

  private handleQuizAnswer(selectedIndex: number): void {
    if (this.quizAnswered || !this.activeQuiz) return;
    this.quizAnswered = true;

    const q = this.activeQuiz;
    const rawCorrect = selectedIndex === q.correctIndex;
    let effectiveCorrect = rawCorrect;
    let shibaTriggered = false;
    const timeMs = Math.max(100, Math.round(performance.now() - this.quizStartTime));

    this.audio.playSFX('keycap_thock');

    // Visual mechanical keycap depression & feedback
    const buttons = document.querySelectorAll('#quiz-answers .quiz-answer-btn');
    buttons.forEach((b, idx) => {
      (b as HTMLButtonElement).disabled = true;
      if (idx === selectedIndex) b.classList.add('is-pressed');
      const icon = b.querySelector('.quiz-answer-btn__icon');
      if (idx === q.correctIndex) {
        b.classList.add('correct');
        if (icon) icon.textContent = '✓';
      } else if (idx === selectedIndex && !rawCorrect) {
        b.classList.add('wrong');
        if (icon) icon.textContent = '✕';
      }
    });

    // Shiba-Bot Tag-Team Passive: blocks first wrong quiz answer in battle!
    if (!rawCorrect && !this.dojoPracticeMode && !this.partnerShieldUsed && (this.progress.partnerId || 'shiba') === 'shiba') {
      this.partnerShieldUsed = true;
      effectiveCorrect = true;
      shibaTriggered = true;
    }

    this.quiz.recordAnswer(q, rawCorrect, timeMs);
    this.sendQuizResultToServer(q, rawCorrect, timeMs);

    // Daily Mission increment
    this.progress.dailyCount = (this.progress.dailyCount || 0) + 1;

    if (effectiveCorrect) {
      this.audio.playSFX('quiz_correct');
      this.learnedWordsInBattle.push(`${q.sourceId} (${q.answers[q.correctIndex]})`);
      let xpGain = this.wasmCombat
        ? this.wasmCombat.calc_xp(15, timeMs, this.battle ? this.battle.comboCounter : this.dojo.streak)
        : timeMs < 3000
          ? 25
          : 15;
      if (this.progress.partnerId === 'maneki') {
        xpGain = Math.round(xpGain * 1.25);
      }
      this.addXp(xpGain);
    } else {
      this.audio.playSFX('quiz_wrong');
      const list = this.progress.mistakes ?? [];
      if (!list.some(m => m.id === q.id)) {
        this.progress.mistakes = [q, ...list].slice(0, 40);
        this.saveProgress();
      }
    }
    this.updateQuestHeaderUI();

    // Dojo Practice Flow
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
        if (this.screen !== 'QUIZ') return;
        $('screen-quiz')?.classList.remove('active');
        this.screen = 'DOJO';
        this.renderDojo();
      }, 900);
      return;
    }

    // In JLPT Speed Blitz 60s, advance quickly to keep time attack thrilling
    if (this.activeJlptTier && this.activeJlptMode === 'blitz') {
      this.addBattleTimer(() => {
        if (this.screen !== 'QUIZ' || !this.battle || this.matchEnded) return;
        this.switchScreen('BATTLE');
        this.executeBattleAction(effectiveCorrect, timeMs);
      }, 650);
      return;
    }

    // Show slide-up Kartu Penjelasan Bunpou / Arti!
    const info = this.quiz.getQuestionExplanation(q);
    const explainCard = $('quiz-explain-card');
    const stEl = $('quiz-explain-status');
    const calloutEl = $('quiz-partner-callout');
    const bodyEl = $('quiz-explain-body');
    const exEl = $('quiz-explain-example');

    if (stEl) {
      stEl.textContent = shibaTriggered
        ? this.tr('quiz.shieldSaved')
        : rawCorrect
          ? this.tr('quiz.explainCorrect')
          : `${this.tr('quiz.explainWrong')}: ${q.answers[q.correctIndex]}`;
    }
    if (calloutEl) {
      calloutEl.style.display = shibaTriggered ? 'inline' : 'none';
      calloutEl.textContent = '🛡️ Shiba-Bot';
    }
    if (bodyEl) bodyEl.textContent = info.explanation;
    if (exEl) exEl.textContent = info.exampleSentence || '';
    if (explainCard) explainCard.style.display = 'block';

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

  private continueAfterQuizExplain(): void {
    if (this.autoAdvanceTimeout !== null) {
      window.clearTimeout(this.autoAdvanceTimeout);
      this.autoAdvanceTimeout = null;
    }
    if (!this.pendingQuizAction || this.screen !== 'QUIZ') return;
    const { correct, timeMs } = this.pendingQuizAction;
    this.pendingQuizAction = null;
    const explainCard = $('quiz-explain-card');
    if (explainCard) explainCard.style.display = 'none';
    this.switchScreen('BATTLE');
    this.executeBattleAction(correct, timeMs);
  }

  private executeBattleAction(correct: boolean, timeMs: number): void {
    if (!this.battle || this.matchEnded || !this.activeQuizSkill) return;
    const skill = this.activeQuizSkill;
    const { player, cpu } = this.battle;
    const canvas = $('battle-canvas') as HTMLCanvasElement | null;
    const floorY = (canvas?.height || 480) * 0.78;

    if (correct) {
      this.battle.comboCounter += 1;
      player.comboCount = this.battle.comboCounter;
      this.checkAchievements();

      // Rebalanced speed & combo scaling + KI Gauge resource economy
      const skillIdx = player.character.skills.indexOf(skill);
      const rule = this.getSkillRule(skill);
      player.ki = Math.max(0, Math.min(player.maxKi, player.ki - rule.kiCost + rule.kiGain));
      this.tickCooldowns(player);
      if (skillIdx >= 0 && rule.cooldown > 0) {
        player.skillCooldowns[skillIdx] = rule.cooldown;
      }

      const speedPct = this.wasmCombat
        ? this.wasmCombat.calc_speed_bonus(timeMs)
        : timeMs < 2500
          ? 122
          : timeMs < 5000
            ? 110
            : 100;
      const speedMult = speedPct / 100;
      const cappedCombo = Math.min(6, this.battle.comboCounter);
      const comboMult = 1 + cappedCombo * 0.04;
      const isCrit = speedPct >= 122 || this.battle.comboCounter >= 4;

      if (skill.type === 'move_advance') {
        player.animState = 'walk_forward';
        player.animTimer = 0;
        const maxX = Math.max(200, cpu.x - 130);
        player.x = Math.min(maxX, player.x + 170);
        this.playerPosBuffAtk = Math.min(1.35, this.playerPosBuffAtk + 0.2);
        this.audio.playSFX('charge');
        this.renderer.triggerEmote('p1', '⚡ DASH +20%!');
        if (this.progress.settings.particleEffects) {
          this.effects.emitDust(player.x, floorY, 16);
          this.effects.emitChargeParticles(player.x, floorY - 80, player.character.element, 14);
        }
        this.logBattle('player', `${getLocalizedSkillCopy(this.studyLang).move_advance.label} (+30 KI)`, 0, true, 'MOVE');
      } else if (skill.type === 'move_retreat') {
        player.animState = 'walk_back';
        player.animTimer = 0;
        player.x = Math.max(140, player.x - 140);
        player.isBlocking = true;
        const heal = 55;
        player.currentHp = Math.min(player.maxHp, player.currentHp + heal);
        this.audio.playSFX('block');
        this.renderer.triggerHealOrBuff('p1', `GUARD +${heal}`, '#38D9A9');
        this.effects.emitDust(player.x, floorY, 12);
        this.logBattle('player', `${getLocalizedSkillCopy(this.studyLang).move_retreat.label} + Guard (+30 KI)`, -heal, true, 'GUARD');
      } else if (skill.type === 'move_focus') {
        player.animState = 'block';
        player.animTimer = 0;
        this.playerPosBuffAtk = Math.min(1.4, this.playerPosBuffAtk + 0.28);
        player.statusEffects.push({ type: 'atk_up', turnsLeft: 2, value: 0.28 });
        this.audio.playSFX('charge');
        this.renderer.triggerHealOrBuff('p1', 'FOCUS +28%!', '#FFD166');
        this.effects.emitChargeParticles(player.x, floorY - 90, player.character.element, 24);
        this.logBattle('player', `${getLocalizedSkillCopy(this.studyLang).move_focus.label} (+30 KI)`, 0, true, 'BUFF');
      } else if (skill.type === 'defense') {
        player.animState = 'block';
        player.animTimer = 0;
        player.isBlocking = true;
        const heal = Math.round(85 * speedMult);
        player.currentHp = Math.min(player.maxHp, player.currentHp + heal);
        this.audio.playSFX('block');
        this.renderer.triggerHealOrBuff('p1', `守 +${heal} HP`, '#38D9A9');
        this.effects.emitElementParticles(player.x, floorY - 90, player.character.element, 22);
        this.logBattle('player', `${skill.name} (Guard +20 KI)`, -heal, true, 'HEAL');
      } else {
        // Balanced Attack Skill using normalized base power & tactical scaling (no overpower 2-hit kills)
        player.animState =
          skill.type === 'ultimate' ? 'attack_ultimate' : skill.type === 'special' ? 'attack_special' : 'attack_light';
        player.animTimer = 0;
        const cpuGuarded = cpu.isBlocking;
        cpu.animState = cpuGuarded ? 'block' : 'hurt';
        cpu.animTimer = 0;

        const baseAttack = Math.max(42, Math.round(skill.damage * 0.62));
        const defVal = Math.max(48, cpu.character.def);
        const atkRatio = player.character.atk / defVal;
        let dmg = this.wasmCombat
          ? Math.max(
              28,
              Math.round(
                this.wasmCombat.calc_damage(
                  baseAttack,
                  player.character.atk,
                  defVal,
                  cappedCombo,
                  timeMs,
                  Math.round(this.playerPosBuffAtk * 100),
                ) * 0.72,
              ),
            )
          : Math.max(
              28,
              Math.round(baseAttack * speedMult * comboMult * this.playerPosBuffAtk * (0.62 + atkRatio * 0.14)),
            );
        if (cpuGuarded) {
          dmg = Math.max(16, Math.round(dmg * 0.45));
          cpu.isBlocking = false;
        } else if (this.progress.partnerId === 'kitsune' && this.battle.comboCounter >= 2) {
          dmg = Math.round(dmg * 1.15);
        }

        // Rhythm Engine beat bonus & Elemental / Overdrive tactical multipliers
        const rhythm = this.rhythmEngine.judgeTiming(timeMs);
        if (rhythm.bonusPct > 0 && !cpuGuarded) {
          dmg = Math.round(dmg * (1 + rhythm.bonusPct / 100));
        }
        const elemMult = this.getElementMultiplier(player.character.element, cpu.character.element);
        if (elemMult !== 1.0) dmg = Math.round(dmg * elemMult);
        if (this.overdriveTurns > 0) dmg = Math.round(dmg * 1.35);
        if (this.activeBattleEvent?.id === 'wind') dmg = Math.round(dmg * 1.2);

        const physType: 'physical' | 'special' | 'ultimate' =
          skill.type === 'ultimate' ? 'ultimate' : skill.type === 'special' ? 'special' : 'physical';
        this.physicsSim.applyImpactKnockback('cpu', dmg, this.battle.comboCounter, physType);
        this.physicsSim.launchProjectile(player.x + 28, cpu.x - 20, floorY - 82, player.character.element, physType === 'ultimate');
        this.physicsSim.spawnShockwave(cpu.x, floorY - 75, player.character.element, physType === 'ultimate' ? 145 : 95);

        cpu.currentHp = Math.max(0, cpu.currentHp - dmg);
        this.playerPosBuffAtk = 1.0;

        // Inflict tactical elemental status on Special/Ultimate hits
        if (!cpuGuarded && (skill.type === 'special' || skill.type === 'ultimate')) {
          const el = player.character.element;
          if (el === 'fire' || el === 'dark') this.applyStatusEffect(cpu, 'burn', 2, skill.type === 'ultimate' ? 38 : 26);
          else if (el === 'water' || el === 'ice') this.applyStatusEffect(cpu, 'freeze', 2, 18);
          else if (el === 'lightning') this.applyStatusEffect(cpu, 'shock', 2, skill.type === 'ultimate' ? 32 : 22);
          else this.applyStatusEffect(player, 'regen', 2, 36);
        }
        this.gainFever(isCrit ? 32 : skill.type === 'ultimate' ? 28 : 22);

        if (cpuGuarded) {
          this.audio.playSFX('block');
        } else {
          this.audio.playSFX(skill.type === 'ultimate' ? 'ultimate' : isCrit ? 'hit_critical' : 'hit_heavy');
          this.audio.playElementSFX(player.character.element);
        }

        if (this.progress.settings.screenShake && !cpuGuarded) {
          if (skill.type === 'ultimate') this.effects.shakeUltimate();
          else if (isCrit) this.effects.shakeCritical();
          else this.effects.shakeHeavyHit();
        }
        this.renderer.triggerAttackImpact('p1', ELEMENT_COLORS[player.character.element], skill.type, dmg, isCrit && !cpuGuarded);
        if (this.progress.settings.particleEffects) {
          this.effects.emitElementParticles(cpu.x, floorY - 95, player.character.element, skill.type === 'ultimate' ? 55 : 28);
          this.effects.emitHitSparks(cpu.x, floorY - 100, 18, cpuGuarded ? '#60a5fa' : '#FFD700');
          if (skill.type === 'ultimate') {
            this.effects.flashElement(player.character.element, 0.25);
            this.effects.triggerSpeedLines(ELEMENT_COLORS[player.character.element], 0.55);
          } else if (isCrit && !cpuGuarded) {
            this.effects.triggerSpeedLines('#FFD700', 0.35);
          }
        }
        if (cpuGuarded) {
          this.effects.addFloatingText('🛡️ GUARDED!', cpu.x, floorY - 245, '#5CA4FF', 20, 1.1);
        } else if (elemMult >= 1.2) {
          this.effects.addFloatingText('⚡ EFFECTIVE x1.25!', cpu.x, floorY - 275, '#fbbf24', 18, 1.0);
        } else if (this.battle.comboCounter >= 2) {
          this.effects.showComboText(player.x, floorY - 245, this.battle.comboCounter);
        }
        const playerTag: BattleLogEntry['tag'] =
          skill.type === 'ultimate' ? 'ULT' : isCrit ? 'CRIT' : 'HIT';
        this.logBattle('player', cpuGuarded ? `${skill.name} (Guarded)` : skill.name, dmg, true, playerTag, isCrit);
      }
      if (skill.type === 'defense' || skill.type.startsWith('move_')) {
        this.gainFever(15);
      }
    } else {
      // Quiz failed -> Real tactical consequence! Lose combo, Fever & KI stamina while CPU builds momentum
      this.battle.comboCounter = 0;
      player.comboCount = 0;
      player.isBlocking = false;
      this.playerFever = Math.max(0, this.playerFever - 10);
      this.tickCooldowns(player);
      this.audio.playSFX('miss');
      this.effects.showMissText(cpu.x, floorY - 190);
      if (this.selectedCourseLevel === 1) {
        player.ki = Math.min(player.maxKi, player.ki + 5);
        this.logBattle('player', `${skill.name} (Miss +5 KI)`, 0, false, 'MISS');
      } else {
        const kiPenalty = this.selectedCourseLevel >= 4 ? 15 : 10;
        player.ki = Math.max(0, player.ki - kiPenalty);
        cpu.ki = Math.min(cpu.maxKi, cpu.ki + 12);
        if (this.selectedCourseLevel >= 3) {
          this.cpuPosBuffAtk = Math.min(1.45, this.cpuPosBuffAtk + 0.15);
          this.renderer.triggerEmote('cpu', '🔥 COUNTER +15%!');
        }
        this.logBattle('player', `${skill.name} (-${kiPenalty} KI / CPU Surge)`, 0, false, 'MISS');
      }
    }

    if (this.activeJlptTier) {
      if (correct) {
        this.jlptScore += Math.round(120 * (1 + this.battle.comboCounter * 0.25));
      } else {
        if (this.activeJlptMode === 'survival') {
          this.jlptSurvivalLives -= 1;
          this.effects.addFloatingText(
            `💔 ${this.jlptSurvivalLives} LIVES LEFT!`,
            player.x,
            floorY - 220,
            '#ef4444',
            24,
            1.3,
          );
        } else if (this.activeJlptMode === 'blitz') {
          this.jlptScore = Math.max(0, this.jlptScore - 50);
        }
      }
      this.updateLevelPillsUI();
    }

    this.effects.setHpBarTarget('p1', player.currentHp);
    this.effects.setHpBarTarget('cpu', cpu.currentHp);
    this.renderBattleHUD();

    if (this.activeJlptTier && this.activeJlptMode === 'survival' && this.jlptSurvivalLives <= 0) {
      player.animState = 'ko';
      cpu.animState = 'victory';
      this.audio.playSFX('ko');
      this.addBattleTimer(() => this.finishBattle(false), 950);
      return;
    }

    const finisherThreshold = this.selectedCourseLevel >= 3 ? 0.12 : 0.16;
    if (cpu.currentHp <= 0 || (!this.finisherTriggered && cpu.currentHp <= cpu.maxHp * finisherThreshold && skill.type !== 'defense' && !skill.type.startsWith('move_'))) {
      if (!this.finisherTriggered) {
        this.finisherTriggered = true;
        this.openFinisherKanjiTracing(() => {
          if (!this.battle || this.matchEnded) return;
          cpu.currentHp = 0;
          cpu.animState = 'ko';
          player.animState = 'victory';
          this.effects.setHpBarTarget('cpu', 0);
          this.audio.playSFX('ultimate');
          this.renderer.triggerAttackImpact('p1', ELEMENT_COLORS[player.character.element], 'ultimate', 999, true);
          this.logBattle('player', '🖌️ 完結 Finisher Kanji Tracing!', 999, true, 'ULT', true);
          this.renderBattleHUD();
          this.addBattleTimer(() => this.finishBattle(true), 1000);
        });
        return;
      }
      cpu.animState = 'ko';
      player.animState = 'victory';
      this.audio.playSFX('ko');
      this.addBattleTimer(() => this.finishBattle(true), 1100);
      return;
    }

    // Blitz & Survival auto-chain rapid JLPT questions without waiting for CPU turn!
    if (this.activeJlptTier && (this.activeJlptMode === 'blitz' || this.activeJlptMode === 'survival')) {
      this.battle.turnNumber += 1;
      this.battle.phase = 'PLAYER_TURN';
      this.renderSkillAndMoveButtons();
      this.addBattleTimer(() => {
        if (this.battle && !this.matchEnded && this.screen === 'BATTLE' && this.battle.phase === 'PLAYER_TURN') {
          this.triggerBattleSkill(2);
        }
      }, 650);
      return;
    }

    // CPU Turn after short delay
    this.battle.phase = 'CPU_TURN';
    this.renderSkillAndMoveButtons();
    this.addBattleTimer(() => this.executeCpuTurn(), 900);
  }

  private executeCpuTurn(): void {
    if (!this.battle || this.matchEnded || this.screen !== 'BATTLE') return;
    const { player, cpu } = this.battle;
    const canvas = $('battle-canvas') as HTMLCanvasElement | null;
    const floorY = (canvas?.height || 480) * 0.78;

    const levelMult = this.activeCampaignLevel
      ? this.activeCampaignLevel.cpu_mult
      : COURSE_LEVEL_META[this.selectedCourseLevel].cpuMult;
    const diffScaleMap: Record<GameSettings['difficulty'], number> = {
      beginner: 0.85,
      intermediate: 0.96,
      hard: 1.1,
      ultra: 1.24,
      native: 1.38,
    };
    const diffMult = (diffScaleMap[normalizeDifficulty(this.progress.settings.difficulty)] || 1.0) * levelMult;
    const tierMeta = COURSE_LEVEL_META[this.selectedCourseLevel];

    const turn = this.battle.turnNumber;
    const hpPct = cpu.currentHp / cpu.maxHp;
    const pHpPct = player.currentHp / player.maxHp;

    // One-time Enrage Surge when Hard/Ultra/Native Boss drops below 35% HP!
    if (!this.cpuEnraged && this.selectedCourseLevel >= 3 && hpPct > 0 && hpPct <= 0.35) {
      this.cpuEnraged = true;
      cpu.ki = Math.min(cpu.maxKi, cpu.ki + 40);
      this.cpuPosBuffAtk = Math.max(this.cpuPosBuffAtk, 1.3);
      cpu.statusEffects.push({ type: 'atk_up', turnsLeft: 3, value: 0.3 });
      this.audio.playSFX('charge');
      this.renderer.triggerHealOrBuff('cpu', '💢 RAGE MODE!', '#ef4444');
      this.effects.emitChargeParticles(cpu.x, floorY - 90, cpu.character.element, 26);
      this.logBattle('cpu', '💢 Rage Phase (+40 KI & +30% ATK)', 0, null, 'BUFF');
    }
    const distance = cpu.x - player.x;
    const skills = cpu.character.skills;
    const physSkill = skills.find(s => s.type === 'physical') ?? skills[0];
    const defSkill = skills.find(s => s.type === 'defense') ?? skills[1];
    const specSkill = skills.find(s => s.type === 'special') ?? skills[2];
    const ultSkill = skills.find(s => s.type === 'ultimate') ?? skills[3];

    // Decision driven by WebAssembly Tactical AI Engine (srs_ai_engine.wasm) with deterministic TS fallback
    const aiAction = this.wasmSrsAi
      ? this.wasmSrsAi.ai_decide_action(
          Math.round(hpPct * 100),
          Math.round(pHpPct * 100),
          cpu.ki,
          Math.round(distance),
          turn,
          cpu.isBlocking ? 1 : 0,
        )
      : hpPct < 0.48 && !cpu.isBlocking && turn % 3 === 1
        ? 1
        : distance > 420 && turn % 4 === 2
          ? 2
          : cpu.ki < 60 && turn % 5 === 3
            ? 3
            : cpu.ki >= 75
              ? 5
              : cpu.ki >= 35 && turn % 2 === 1
                ? 4
                : 0;

    if (defSkill && aiAction === 1) {
      // Tactical Guard + Self-Repair
      cpu.animState = 'block';
      cpu.animTimer = 0;
      cpu.isBlocking = true;
      cpu.ki = Math.min(cpu.maxKi, cpu.ki + 20);
      const heal = Math.round(95 * diffMult);
      cpu.currentHp = Math.min(cpu.maxHp, cpu.currentHp + heal);
      this.effects.setHpBarTarget('cpu', cpu.currentHp);
      this.audio.playSFX('block');
      this.renderer.triggerHealOrBuff('cpu', `守 +${heal} HP`, '#38D9A9');
      this.effects.emitElementParticles(cpu.x, floorY - 90, cpu.character.element, 20);
      this.logBattle('cpu', `${defSkill.name} (Guard +20 KI)`, -heal, null, 'GUARD');
    } else if (aiAction === 2) {
      // Tactical Dash In to close distance & boost next hit
      cpu.animState = 'walk_forward';
      cpu.animTimer = 0;
      cpu.x = Math.max(player.x + 175, cpu.x - 155);
      cpu.ki = Math.min(cpu.maxKi, cpu.ki + 25);
      this.cpuPosBuffAtk = Math.min(1.4, this.cpuPosBuffAtk + 0.2);
      cpu.statusEffects.push({ type: 'atk_up', turnsLeft: 2, value: 0.2 });
      this.audio.playSFX('select');
      this.renderer.triggerEmote('cpu', '⚡ DASH IN!');
      this.effects.emitDust(cpu.x, floorY, 14);
      this.logBattle('cpu', '前進 Dash In (+25 KI)', 0, null, 'MOVE');
    } else if (this.cpuPosBuffAtk <= 1.0 && aiAction === 3) {
      // Core Overdrive Charge & KI Surge Telegraph
      cpu.animState = 'block';
      cpu.animTimer = 0;
      cpu.ki = Math.min(cpu.maxKi, cpu.ki + 35);
      this.cpuPosBuffAtk = 1.28;
      cpu.statusEffects.push({ type: 'atk_up', turnsLeft: 2, value: 0.28 });
      this.audio.playSFX('charge');
      this.renderer.triggerHealOrBuff('cpu', 'OVERDRIVE +28%!', '#FFD166');
      this.effects.emitChargeParticles(cpu.x, floorY - 90, cpu.character.element, 22);
      this.logBattle('cpu', '集中 Overdrive Charge (+35 KI)', 0, null, 'BUFF');
    } else {
      // CPU Overdrive & Skill selection honoring WASM AI action decision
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

      const skillType: SkillType = chosen?.type ?? 'physical';
      const isCrit = skillType === 'ultimate' || Math.random() < 0.18;
      const baseDmg = Math.max(72, (chosen?.damage ?? 110) * 0.82);

      // Show "!" telegraph — parry window scales with tier difficulty!
      cpu.animState = 'telegraph';
      this.renderer.triggerTelegraph('cpu');
      this.audio.playSFX('countdown');

      this.cpuTelegraphTimeout = window.setTimeout(() => {
        this.cpuTelegraphTimeout = null;
        if (!this.battle || this.screen !== 'BATTLE') return;
        if (!this.renderer.isCpuTelegraphing()) return; // cancelled by Perfect Parry!

        this.renderer.clearTelegraph('cpu');
        cpu.animState =
          skillType === 'ultimate' ? 'attack_ultimate' : skillType === 'special' ? 'attack_special' : 'attack_light';
        cpu.animTimer = 0;
        const p1Guarded = player.isBlocking;
        player.animState = p1Guarded ? 'block' : 'hurt';
        player.animTimer = 0;

        const capHit = Math.round(player.maxHp * (this.selectedCourseLevel >= 4 ? 0.52 : 0.44));
        const cpuElemMult = this.getElementMultiplier(cpu.character.element, player.character.element);
        const cpuFrozenMult = cpu.statusEffects.some(s => s.type === 'freeze') ? 0.82 : 1.0;
        let rawDmg = Math.min(
          capHit,
          Math.round(
            baseDmg *
              (0.78 + (cpu.character.atk / 90) * 0.35) *
              (0.92 + Math.random() * 0.22) *
              diffMult *
              cpuElemMult *
              cpuFrozenMult *
              this.cpuPosBuffAtk *
              (isCrit && skillType !== 'ultimate' ? 1.25 : 1.0),
          ),
        );
        this.cpuPosBuffAtk = 1.0;

        if (p1Guarded) {
          rawDmg = Math.max(12, Math.round(rawDmg * 0.35));
          player.isBlocking = false;
          this.audio.playSFX('block');
        } else {
          if (this.selectedCourseLevel >= 3 && (skillType === 'special' || skillType === 'ultimate')) {
            player.ki = Math.max(0, player.ki - 12);
          }
          this.audio.playSFX(skillType === 'ultimate' ? 'ultimate' : isCrit ? 'hit_critical' : 'hit_heavy');
          this.audio.playElementSFX(cpu.character.element);
          if (this.progress.settings.screenShake) {
            if (skillType === 'ultimate') this.effects.shakeUltimate();
            else if (isCrit) this.effects.shakeHeavyHit();
            else this.effects.shakeLightHit();
          }
        }

        player.currentHp = Math.max(0, player.currentHp - rawDmg);
        const cpuPhysType: 'physical' | 'special' | 'ultimate' =
          skillType === 'ultimate' ? 'ultimate' : skillType === 'special' ? 'special' : 'physical';
        this.physicsSim.applyImpactKnockback('p1', rawDmg, 1, cpuPhysType);
        this.physicsSim.spawnShockwave(player.x, floorY - 75, cpu.character.element, cpuPhysType === 'ultimate' ? 130 : 88);
        this.effects.setHpBarTarget('p1', player.currentHp);
        this.renderer.triggerAttackImpact('cpu', ELEMENT_COLORS[cpu.character.element], skillType, rawDmg, isCrit && !p1Guarded);
        if (this.progress.settings.particleEffects) {
          this.effects.emitElementParticles(player.x, floorY - 95, cpu.character.element, skillType === 'ultimate' ? 42 : 20);
          this.effects.emitHitSparks(player.x, floorY - 95, 16, p1Guarded ? '#60a5fa' : ELEMENT_COLORS[cpu.character.element]);
          if (skillType === 'ultimate' && !p1Guarded) {
            this.effects.triggerSpeedLines(ELEMENT_COLORS[cpu.character.element], 0.45);
          }
        }

        const cpuTag: BattleLogEntry['tag'] = p1Guarded
          ? 'GUARD'
          : skillType === 'ultimate'
            ? 'ULT'
            : isCrit
              ? 'CRIT'
              : 'HIT';
        this.logBattle('cpu', chosen?.name ?? 'Combo Strike', rawDmg, null, cpuTag, isCrit && !p1Guarded);

        this.renderBattleHUD();

        if (player.currentHp <= 0) {
          player.animState = 'ko';
          cpu.animState = 'victory';
          this.audio.playSFX('ko');
          this.addBattleTimer(() => this.finishBattle(false), 1100);
          return;
        }

        this.battle.turnNumber += 1;
        this.tickFighterStatuses();
        this.rollBattleEvent();
        this.battle.phase = 'PLAYER_TURN';
        this.renderSkillAndMoveButtons();
        this.renderBattleHUD();
      }, tierMeta.telegraphMs);
      return;
    }

    this.renderBattleHUD();

    if (player.currentHp <= 0) {
      player.animState = 'ko';
      cpu.animState = 'victory';
      this.audio.playSFX('ko');
      this.addBattleTimer(() => this.finishBattle(false), 1100);
      return;
    }

    this.battle.turnNumber += 1;
    this.tickFighterStatuses();
    this.rollBattleEvent();
    this.battle.phase = 'PLAYER_TURN';
    this.renderSkillAndMoveButtons();
    this.renderBattleHUD();
  }

  private logBattle(
    actor: 'player' | 'cpu',
    action: string,
    damage: number,
    quizCorrect: boolean | null,
    tag?: BattleLogEntry['tag'],
    isCrit = false,
  ): void {
    if (!this.battle) return;
    const entry: BattleLogEntry = {
      turn: this.battle.turnNumber,
      actor,
      action,
      damage,
      quizCorrect,
      timestamp: Date.now(),
      tag,
      isCrit,
    };
    this.battle.battleLog.push(entry);
  }

  private finishBattle(won: boolean): void {
    if (!this.battle || this.matchEnded) return;
    this.matchEnded = true;
    this.clearBattleTimers();
    this.battle.phase = 'ROUND_END';
    const { player } = this.battle;
    const totalQ = this.battle.battleLog.filter(l => l.quizCorrect !== null).length;
    const correctQ = this.battle.battleLog.filter(l => l.quizCorrect === true).length;
    const acc = totalQ > 0 ? Math.round((correctQ / totalQ) * 100) : 0;
    const xpMult = COURSE_LEVEL_META[this.selectedCourseLevel].xpMult;
    const cleanSweepBonus = won && totalQ >= 3 && acc === 100 ? 40 : 0;

    if (won) {
      this.progress.battlesWon += 1;
      this.audio.playSFX('victory_fanfare');
      this.addXp(Math.round(120 * xpMult) + cleanSweepBonus);
      if (this.isStoryMode && this.storyStage >= this.storyBossIds.length - 1) {
        this.unlockAchievement('story_clear');
      }
      this.unlockAchievement('first_win');
    } else {
      this.progress.battlesLost += 1;
      this.addXp(35);
    }

    this.activityLog.unshift({
      icon: won ? '🏆' : '💥',
      text: `${won ? 'Victory' : 'Defeat'} vs ${this.battle.cpu.character.name}`,
      time: new Date().toLocaleTimeString(),
    });
    this.activityLog = this.activityLog.slice(0, 12);

    this.saveProgress();
    this.syncToServer();

    const titleEn = $('victory-title-en');
    const titleJp = $('victory-title-jp');
    const winnerName = $('victory-winner-name');
    const art = $('victory-char-art');
    const stats = $('victory-stats');
    const learned = $('victory-learned-list');
    const rematchBtn = $('btn-rematch');

    if (titleEn) {
      titleEn.textContent = won ? 'VICTORY!' : 'DEFEAT';
      titleEn.style.color = won ? 'var(--gold)' : 'var(--danger)';
    }
    if (titleJp) titleJp.textContent = won ? '勝利 — 素晴らしい!' : '敗北 — もう一回!';
    if (winnerName) winnerName.textContent = won ? `${player.character.name_jp} ${player.character.name}` : `${this.battle.cpu.character.name_jp} ${this.battle.cpu.character.name}`;
    if (art) {
      const winner = won ? player.character : this.battle.cpu.character;
      art.innerHTML = `<img src="${getCharacterPortraitUrl(winner)}" alt="${winner.name}">`;
      art.style.background = `linear-gradient(135deg, ${ELEMENT_COLORS[winner.element]}, ${winner.appearance.accent})`;
    }

    let newStampName = '';
    if (won) {
      if (this.unlockStamp('daruma')) newStampName = '達磨 Daruma';
      if (this.progress.longestStreak >= 3 && this.unlockStamp('torii')) newStampName = newStampName || '鳥居 Torii';
      if (this.progress.battlesWon >= 3 && this.unlockStamp('katana')) newStampName = newStampName || '刀 Katana';
      if (this.progress.totalXp >= 500 && this.unlockStamp('maneki')) newStampName = newStampName || '招き猫 Maneki';
      if (this.progress.partnerId && this.unlockStamp('kitsune')) newStampName = newStampName || '狐 Kitsune';
      if (this.activeCampaignLevel && this.unlockStamp('fuji')) newStampName = newStampName || '富士 Fuji';
      if (this.activeJlptTier && this.unlockStamp('sakura')) newStampName = newStampName || '桜 Sakura';
      if (this.progress.level >= 5 && this.unlockStamp('shogun')) newStampName = newStampName || '将軍 Shogun';
    }

    const yonkomaEl = $('victory-yonkoma');
    if (yonkomaEl) {
      const parryUsed = this.battle.battleLog.some(l => l.action.includes('Perfect Parry'));
      const bestWord = this.learnedWordsInBattle[this.learnedWordsInBattle.length - 1] || '日本語';
      const finisherTag = this.finisherTriggered ? 'Finish! 💥' : won ? 'Victory! 🏆' : 'Retry! 🔥';
      yonkomaEl.innerHTML = `
        <div class="yonkoma-panel"><span class="yonkoma-panel__num">${this.tr('vic.panel1')}</span><span class="yonkoma-panel__icon">🤖</span><span class="yonkoma-panel__text">${player.character.name} vs ${this.battle.cpu.character.name}</span></div>
        <div class="yonkoma-panel"><span class="yonkoma-panel__num">${this.tr('vic.panel2')}</span><span class="yonkoma-panel__icon">${parryUsed ? '🛡️' : '⚡'}</span><span class="yonkoma-panel__text">${parryUsed ? 'Perfect Parry 完璧!' : `Combo x${this.progress.longestStreak}`}</span></div>
        <div class="yonkoma-panel"><span class="yonkoma-panel__num">${this.tr('vic.panel3')}</span><span class="yonkoma-panel__icon">📖</span><span class="yonkoma-panel__text">${bestWord}</span></div>
        <div class="yonkoma-panel"><span class="yonkoma-panel__num">${this.tr('vic.panel4')}</span><span class="yonkoma-panel__icon">${won ? '💮' : '💪'}</span><span class="yonkoma-panel__text">${newStampName || finisherTag}</span></div>
      `;
    }

    if (this.activeJlptTier) {
      const rec = this.jlptRecords[this.activeJlptTier];
      if (won) rec.passed = true;
      rec.bestScore = Math.max(rec.bestScore, this.jlptScore || correctQ * 100);
      rec.bestAccuracy = Math.max(rec.bestAccuracy, acc);
      rec.bestStreak = Math.max(rec.bestStreak, this.progress.longestStreak);
      this.saveJlptRecords();
      this.apiFetch('/api/jlpt-records', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ lang: this.studyLang, records: this.jlptRecords }),
      }).catch(() => {});
    }

    const jftScaled = Math.round((acc / 100) * 250);
    if (stats) {
      stats.innerHTML = `
        <div class="victory__stat"><div class="victory__stat-value">${this.activeJlptTier && this.jlptMockTestMode ? `${jftScaled}/250` : `${acc}%`}</div><div class="victory__stat-label">${this.activeJlptTier && this.jlptMockTestMode ? (jftScaled >= 200 ? this.tr('vic.mockPass') : this.tr('vic.mockScale')) : this.tr('vic.acc')}</div><div class="victory__stat-label-jp">正確率</div></div>
        <div class="victory__stat"><div class="victory__stat-value">x${this.progress.longestStreak}</div><div class="victory__stat-label">${this.tr('vic.bestCombo')}</div><div class="victory__stat-label-jp">最大連撃</div></div>
        <div class="victory__stat"><div class="victory__stat-value">${correctQ}/${totalQ}</div><div class="victory__stat-label">${this.tr('vic.correctCount')}</div><div class="victory__stat-label-jp">任務達成</div></div>
        <div class="victory__stat"><div class="victory__stat-value">LV.${this.progress.level}</div><div class="victory__stat-label">${this.tr('vic.rank')}</div><div class="victory__stat-label-jp">戦士ランク</div></div>
      `;
    }

    if (learned) {
      const unique = Array.from(new Set(this.learnedWordsInBattle)).slice(0, 10);
      learned.innerHTML =
        unique.length > 0
          ? unique.map(w => `<span class="victory__learned-item">${escapeHtml(w)}</span>`).join('')
          : '<span class="victory__learned-item">Keep practicing! 頑張って!</span>';
    }

    if (this.activeCampaignLevel && won) {
      const lvNum = this.activeCampaignLevel.level;
      if (!this.campaignCleared.includes(lvNum)) {
        this.campaignCleared.push(lvNum);
        this.campaignCleared.sort((a, b) => a - b);
        this.saveCampaignCleared();
      }
      this.addXp(this.activeCampaignLevel.xp_reward);
      this.apiFetch('/api/campaign/clear', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          lang: this.studyLang,
          level: lvNum,
          xp_reward: this.activeCampaignLevel.xp_reward,
        }),
      }).catch(() => {});
    }

    if (rematchBtn) {
      const hasNextCampaign = this.activeCampaignLevel && won && this.activeCampaignLevel.level < (this.data.campaignLevels?.length || 60);
      rematchBtn.textContent =
        hasNextCampaign
          ? `${this.tr('vic.nextLevel')} (LV.${this.activeCampaignLevel!.level + 1})`
          : this.isStoryMode && won && this.storyStage < this.storyBossIds.length - 1
            ? this.tr('vic.nextLevel')
            : this.tr('vic.rematch');
    }

    this.switchScreen('VICTORY');
  }

  // ---------------------------------------------------------------------------
  // Dojo (Study Flashcards & Weak Queue)
  // ---------------------------------------------------------------------------
  private renderDojo(): void {
    const isJa = this.studyLang === 'ja';
    const meta = getStudyLanguageMeta(this.studyLang);
    const examShort = this.getExamShortName();
    const dojoTitle = document.querySelector<HTMLElement>('#screen-dojo .screen-header__title');
    const dojoSub = document.querySelector<HTMLElement>('#screen-dojo .screen-header__subtitle');
    if (dojoTitle) dojoTitle.textContent = isJa ? this.tr('dojo.title') : `DOJO ${meta.native.toUpperCase()}`;
    if (dojoSub) dojoSub.textContent = isJa ? this.tr('dojo.subtitle') : `${meta.examStandard} — Flashcard & Latihan Menulis`;

    if (!isJa && this.dojoSubMode === 'radical') {
      this.dojoSubMode = 'card';
    }
    const radModeBtn = document.querySelector<HTMLElement>('[data-dmode="radical"]');
    if (radModeBtn) radModeBtn.style.display = isJa ? '' : 'none';

    const tabsEl = $('dojo-tabs');
    if (tabsEl) {
      if (!isJa) {
        const cats: Array<{ id: 'all' | 'script' | 'vocab' | 'grammar' | 'reading'; label: string; sub: string }> = [
          { id: 'all', label: `Semua (${meta.sampleChar})`, sub: examShort },
          { id: 'script', label: 'Aksara / Dasar', sub: 'Script' },
          { id: 'vocab', label: 'Kosakata', sub: 'Vocabulary' },
          { id: 'grammar', label: 'Tata Bahasa', sub: 'Grammar' },
          { id: 'reading', label: 'Bacaan & Ujian', sub: 'Reading' },
        ];
        tabsEl.innerHTML = '';
        cats.forEach(c => {
          const btn = document.createElement('button');
          btn.className = 'dojo__tab' + (this.nonJaDojoCat === c.id ? ' active' : '');
          btn.innerHTML = `${c.label}<span class="dojo__tab-jp">${c.sub}</span>`;
          btn.addEventListener('click', () => {
            this.nonJaDojoCat = c.id;
            this.dojoCardIndex = 0;
            this.dojoFlipped = false;
            this.renderDojo();
          });
          tabsEl.appendChild(btn);
        });
      } else {
        const cats: Array<{ id: DojoState['category']; en: string; jp: string }> = [
          { id: 'hiragana', en: 'Hiragana', jp: 'ひらがな' },
          { id: 'katakana', en: 'Katakana', jp: 'カタカナ' },
          { id: 'vocabulary', en: 'Vocabulary', jp: '語彙' },
          { id: 'kanji', en: 'Kanji', jp: '漢字' },
          { id: 'grammar', en: 'Grammar', jp: '文法' },
          { id: 'radicals', en: 'Radikal & On/Kun', jp: '部首・音訓' },
        ];
        tabsEl.innerHTML = '';
        cats.forEach(c => {
          const btn = document.createElement('button');
          btn.className = 'dojo__tab' + (this.dojo.category === c.id ? ' active' : '');
          btn.innerHTML = `${c.en}<span class="dojo__tab-jp">${c.jp}</span>`;
          btn.addEventListener('click', () => {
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

  private renderDojoSubMode(): void {
    document.querySelectorAll<HTMLElement>('[data-dmode]').forEach(btn => {
      btn.classList.toggle('active', btn.dataset.dmode === this.dojoSubMode);
    });
    const cardPanel = $('dojo-card-panel');
    const kakitoriPanel = $('dojo-kakitori-panel');
    const radicalPanel = $('dojo-radical-panel');
    if (cardPanel) cardPanel.style.display = this.dojoSubMode === 'card' ? 'flex' : 'none';
    if (kakitoriPanel) kakitoriPanel.style.display = this.dojoSubMode === 'kakitori' ? 'flex' : 'none';
    if (radicalPanel) radicalPanel.style.display = this.dojoSubMode === 'radical' ? 'flex' : 'none';

    if (this.dojoSubMode === 'kakitori') {
      this.renderKakitoriPanel();
    } else if (this.dojoSubMode === 'radical') {
      this.renderRadicalPanel();
    } else {
      this.renderDojoCard();
    }
  }

  private renderKakitoriPanel(): void {
    const cat = this.dojo.category;
    const labelEl = $('kakitori-label');
    const guideEl = $('kakitori-guide');
    const hintEl = $('kakitori-hint');
    const canvas = $('kakitori-canvas') as HTMLCanvasElement | null;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (ctx) ctx.clearRect(0, 0, canvas.width, canvas.height);

    let char = 'あ';
    let sub = 'Hiragana a';
    let hint = 'Tulis mengikuti garis bantu kotak';
    if (this.studyLang !== 'ja') {
      const pool = MULTILANG_BANKS[this.studyLang];
      const item = pool[this.dojoCardIndex % pool.length];
      char = Array.from(item.speakText)[0] || item.prompt.slice(0, 2);
      sub = `${item.prompt.slice(0, 18)} (${item.examTag})`;
      hint = `${item.reading} • ${pickMeaning(this.lang, item.meaning_id, item.meaning_en)}`;
    } else if (cat === 'hiragana' || cat === 'katakana') {
      const pool = this.data[cat];
      const item = pool[this.dojoCardIndex % pool.length];
      char = item.char;
      sub = `${item.char} (${item.romaji})`;
      hint = item.mnemonic || `${cat.toUpperCase()} — ${item.row.toUpperCase()}`;
    } else {
      const pool = this.data.kanji;
      const item = pool[this.dojoCardIndex % pool.length];
      char = item.kanji;
      sub = `${item.kanji} (${item.meaning_id})`;
      hint = `${item.strokes} goresan • 音: ${item.onyomi || '-'} | 訓: ${item.kunyomi || '-'}`;
    }
    if (labelEl) labelEl.textContent = sub;
    if (guideEl) guideEl.textContent = char;
    if (hintEl) hintEl.textContent = hint;

    if (!this.kakitoriBound) {
      this.kakitoriBound = true;
      let drawing = false;
      const drawAt = (e: PointerEvent) => {
        const rect = canvas.getBoundingClientRect();
        const x = ((e.clientX - rect.left) / rect.width) * canvas.width;
        const y = ((e.clientY - rect.top) / rect.height) * canvas.height;
        const c2 = canvas.getContext('2d');
        if (!c2) return;
        c2.lineCap = 'round';
        c2.lineJoin = 'round';
        c2.lineWidth = 10;
        c2.strokeStyle = '#2A2438';
        c2.lineTo(x, y);
        c2.stroke();
      };
      canvas.addEventListener('pointerdown', e => {
        drawing = true;
        canvas.setPointerCapture(e.pointerId);
        const rect = canvas.getBoundingClientRect();
        const c2 = canvas.getContext('2d');
        if (c2) {
          c2.beginPath();
          c2.moveTo(((e.clientX - rect.left) / rect.width) * canvas.width, ((e.clientY - rect.top) / rect.height) * canvas.height);
        }
      });
      canvas.addEventListener('pointermove', e => {
        if (drawing) drawAt(e);
      });
      canvas.addEventListener('pointerup', () => { drawing = false; });
      canvas.addEventListener('pointercancel', () => { drawing = false; });
    }
  }

  private renderRadicalPanel(): void {
    const panel = $('dojo-radical-panel');
    if (!panel) return;
    const p = RADICAL_BUILD_PUZZLES[this.radicalPuzzleIdx % RADICAL_BUILD_PUZZLES.length];
    const pool = [...p.radicals, ...p.distractors.slice(0, 4)].sort((a, b) => a.localeCompare(b));
    const solved =
      this.radicalChecked &&
      this.radicalPicked.length === p.radicals.length &&
      this.radicalPicked.slice().sort().join('|') === p.radicals.slice().sort().join('|');

    panel.innerHTML = `
      <div style="font-weight:800;font-size:0.86rem;">🧩 Rakit Radikal → Kanji Target</div>
      <div style="font-size:0.82rem;color:var(--ink-soft);">Arti: <strong>${p.meaningId}</strong> (${p.reading})</div>
      <div class="radical-slots">
        <div class="radical-slot">${this.radicalPicked[0] || '?'}</div>
        <span>+</span>
        <div class="radical-slot">${this.radicalPicked[1] || '?'}</div>
        <span>=</span>
        <div class="radical-slot" style="background:var(--gold-soft);border-style:solid;">${solved ? p.kanji : '？'}</div>
      </div>
      <div class="radical-pool">
        ${pool.map(r => `<button type="button" class="radical-chip" data-rpick="${r}" ${this.radicalChecked ? 'disabled' : ''}>${r}</button>`).join('')}
      </div>
      <div style="display:flex;gap:8px;justify-content:center;">
        <button type="button" class="flashcard__nav-btn" id="btn-rad-clear">Reset</button>
        <button type="button" class="flashcard__nav-btn" id="btn-rad-speak">🔊</button>
        <button type="button" class="flashcard__nav-btn" id="btn-rad-next">Berikutnya →</button>
      </div>
      ${
        this.radicalChecked
          ? `<div style="font-size:0.8rem;font-weight:700;padding:6px 10px;border-radius:10px;background:${solved ? 'var(--mint-soft)' : 'var(--coral-soft)'};">
              ${solved ? `✅ Benar! ${p.radicals.join(' + ')} = ${p.kanji} (+15 XP)` : `❌ Kurang tepat! Gabungan benar: ${p.radicals.join(' + ')} = ${p.kanji}`}
            </div>`
          : `<div style="font-size:0.74rem;color:var(--ink-soft);">Pilih 2 komponen radikal di atas (${this.radicalPuzzleIdx + 1}/${RADICAL_BUILD_PUZZLES.length})</div>`
      }`;

    panel.querySelectorAll<HTMLElement>('[data-rpick]').forEach(btn => {
      btn.addEventListener('click', () => {
        const val = btn.dataset.rpick;
        if (!val || this.radicalChecked) return;
        this.audio.playSFX('keycap_thock');
        this.radicalPicked.push(val);
        if (this.radicalPicked.length >= 2) {
          this.radicalChecked = true;
          const ok = this.radicalPicked.slice().sort().join('|') === p.radicals.slice().sort().join('|');
          if (ok) {
            this.addXp(15);
            this.audio.playSFX('quiz_correct');
            this.quiz.speakJapanese(p.kanji);
          } else {
            this.audio.playSFX('quiz_wrong');
          }
        }
        this.renderRadicalPanel();
      });
    });
    $('btn-rad-clear')?.addEventListener('click', () => {
      this.radicalPicked = [];
      this.radicalChecked = false;
      this.renderRadicalPanel();
    });
    $('btn-rad-speak')?.addEventListener('click', () => this.quiz.speakJapanese(p.kanji));
    $('btn-rad-next')?.addEventListener('click', () => {
      this.radicalPuzzleIdx = (this.radicalPuzzleIdx + 1) % RADICAL_BUILD_PUZZLES.length;
      this.radicalPicked = [];
      this.radicalChecked = false;
      this.renderRadicalPanel();
    });
  }

  private openMechaZukan(): void {
    const modal = $('zukan-modal');
    if (!modal) return;
    modal.style.display = 'flex';
    const filtersEl = $('zukan-filters');
    if (filtersEl) {
      const els: Array<{ id: ElementType | 'all'; label: string }> = [
        { id: 'all', label: `All (${this.data.characters.length})` },
        { id: 'light', label: '✨' },
        { id: 'fire', label: '🔥' },
        { id: 'water', label: '💧' },
        { id: 'wind', label: '🌪️' },
        { id: 'lightning', label: '⚡' },
        { id: 'ice', label: '❄️' },
        { id: 'earth', label: '🌿' },
        { id: 'dark', label: '🌑' },
      ];
      filtersEl.innerHTML = '';
      els.forEach(e => {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'char-filter-pill' + (this.zukanFilter === e.id ? ' active' : '');
        b.textContent = e.label;
        b.addEventListener('click', () => {
          this.zukanFilter = e.id;
          this.openMechaZukan();
        });
        filtersEl.appendChild(b);
      });
    }
    this.renderMechaZukanBody();
  }

  private renderMechaZukanBody(): void {
    const grid = $('zukan-grid');
    if (!grid) return;
    renderMechaZukanCatalog(
      grid,
      this.data.characters,
      this.zukanFilter,
      this.zukanQuery,
      [],
      text => this.quiz.speakJapanese(text, 0.9),
      idx => {
        this.selectGridIndex(idx);
        const modal = $('zukan-modal');
        if (modal) modal.style.display = 'none';
        this.showToast(`${this.data.characters[idx].name} (${this.data.characters[idx].name_jp})`, '🤖');
      },
      this.lang,
    );
  }

  private renderDojoCard(): void {
    $('dojo-flashcard')?.classList.toggle('flipped', this.dojoFlipped);
    const front = $('dojo-card-char');
    const reading = $('dojo-card-reading');
    const romaji = $('dojo-card-romaji');
    const meaning = $('dojo-card-meaning');
    const counter = $('dojo-card-counter');

    const dojoSubsEl = $('dojo-multi-subs');
    const cat = this.dojo.category;
    if (this.studyLang !== 'ja') {
      const pool = this.getNonJaDojoPool();
      const idx = this.dojoCardIndex % pool.length;
      const item = pool[idx];
      if (front) {
        front.textContent = item.prompt;
        front.style.fontSize = item.prompt.length > 16 ? '1.35rem' : item.prompt.length > 8 ? '1.9rem' : '3.2rem';
      }
      if (reading) reading.textContent = `${item.examTag} • ${item.section.toUpperCase()}`;
      if (romaji) romaji.textContent = item.reading;
      if (meaning) meaning.textContent = `${pickMeaning(this.lang, item.meaning_id, item.meaning_en)} — ${item.explanation}`;
      if (counter) counter.textContent = `${idx + 1} / ${pool.length}`;
      this.renderMultiSubsBar(dojoSubsEl, {
        native: item.example || item.prompt,
        phonetic: item.reading,
        primary: `ID: ${item.meaning_id}`,
        secondary: `EN: ${item.meaning_en}`,
      });
      return;
    }
    const pool = cat === 'radicals' ? this.data.kanji : this.data[cat];
    if (!pool.length) return;
    const idx = this.dojoCardIndex % pool.length;

    if (cat === 'hiragana' || cat === 'katakana') {
      const item = this.data[cat][idx];
      if (front) {
        front.textContent = item.char;
        front.style.fontSize = '7rem';
      }
      if (reading) reading.textContent = item.row.toUpperCase();
      if (romaji) romaji.textContent = item.romaji;
      if (meaning) meaning.textContent = item.mnemonic || `${cat.toUpperCase()} (${item.type})`;
      this.renderMultiSubsBar(dojoSubsEl, {
        native: item.char,
        phonetic: item.romaji,
        primary: item.mnemonic || `${cat.toUpperCase()} ${item.row.toUpperCase()}`,
      });
    } else if (cat === 'vocabulary') {
      const item = this.data.vocabulary[idx];
      if (front) {
        front.textContent = item.word;
        front.style.fontSize = item.word.length > 4 ? '2.8rem' : '4.5rem';
      }
      if (reading) reading.textContent = item.reading;
      if (romaji) romaji.textContent = item.romaji;
      if (meaning) meaning.textContent = `${item.meaning_id} / ${item.meaning_en}`;
      this.renderMultiSubsBar(dojoSubsEl, {
        native: item.example || item.word,
        phonetic: `${item.reading} (${item.romaji})`,
        primary: `ID: ${item.meaning_id}`,
        secondary: `EN: ${item.meaning_en}`,
      });
    } else if (cat === 'radicals') {
      const item = this.data.kanji[idx];
      if (front) {
        front.textContent = item.kanji;
        front.style.fontSize = '6.5rem';
      }
      const radStr = item.radicals?.length ? item.radicals.join(' + ') : `${item.strokes} strokes`;
      if (reading) reading.textContent = `部首 Radikal: ${radStr}`;
      if (romaji) romaji.textContent = `音 ${item.onyomi || '-'} | 訓 ${item.kunyomi || '-'}`;
      if (meaning) meaning.textContent = `Jukugo: ${item.words?.slice(0, 3).join(', ') || item.meaning_id}`;
      this.renderMultiSubsBar(dojoSubsEl, {
        native: radStr,
        phonetic: `${item.onyomi || '-'} / ${item.kunyomi || '-'}`,
        primary: `ID: ${item.meaning_id}`,
        secondary: `EN: ${item.meaning}`,
      });
    } else if (cat === 'kanji') {
      const item = this.data.kanji[idx];
      if (front) {
        front.textContent = item.kanji;
        front.style.fontSize = '7rem';
      }
      if (reading) reading.textContent = `音: ${item.onyomi || '-'} | 訓: ${item.kunyomi || '-'}`;
      if (romaji) romaji.textContent = `${item.strokes} strokes • ${item.jlpt}`;
      if (meaning) meaning.textContent = `${item.meaning_id} / ${item.meaning}`;
      this.renderMultiSubsBar(dojoSubsEl, {
        native: item.kanji,
        phonetic: `音 ${item.onyomi || '-'} | 訓 ${item.kunyomi || '-'}`,
        primary: `ID: ${item.meaning_id}`,
        secondary: `EN: ${item.meaning}`,
      });
    } else {
      const item = this.data.grammar[idx];
      if (front) {
        front.textContent = item.pattern;
        front.style.fontSize = '2.4rem';
      }
      if (reading) reading.textContent = item.example;
      if (romaji) romaji.textContent = item.example_reading;
      if (meaning) meaning.textContent = `${item.meaning_id} — "${item.example_en}"`;
      this.renderMultiSubsBar(dojoSubsEl, {
        native: item.example,
        phonetic: item.example_reading,
        primary: `ID: ${item.meaning_id}`,
        secondary: `EN: ${item.meaning}`,
      });
    }

    if (counter) counter.textContent = `${idx + 1} / ${pool.length}`;
  }

  private renderDojoSidebar(): void {
    const bars = $('dojo-progress-bars');
    const isJa = this.studyLang === 'ja';
    if (bars) {
      if (!isJa) {
        const bank = this.getActiveMultiBank();
        const stats = this.progress.quizStats || {};
        const secDefs: Array<{ sec: 'script' | 'vocab' | 'grammar' | 'reading'; label: string }> = [
          { sec: 'script', label: 'Aksara / Dasar' },
          { sec: 'vocab', label: 'Vocabulary' },
          { sec: 'grammar', label: 'Grammar' },
          { sec: 'reading', label: 'Reading & Exam' },
        ];
        bars.innerHTML = secDefs
          .map(d => {
            const entries = bank.filter(e => e.section === d.sec);
            const total = entries.length;
            const mastered = entries.filter(e => {
              const st = stats[`ml_${this.studyLang}:${e.id}`] || stats[`vocab:${e.id}`] || stats[e.id];
              return Boolean(st && st.timesCorrect >= 1);
            }).length;
            const pct = total ? Math.round((mastered / total) * 100) : 0;
            return `
              <div class="dojo__progress-row">
                <div class="dojo__progress-label"><span>${d.label}</span><span>${mastered}/${total} (${pct}%)</span></div>
                <div class="dojo__progress-bar"><div class="dojo__progress-fill" style="width:${pct}%"></div></div>
              </div>`;
          })
          .join('');
      } else {
        const list = [
          { name: 'Hiragana', p: this.progress.hiraganaProgress },
          { name: 'Katakana', p: this.progress.katakanaProgress },
          { name: 'Vocabulary', p: this.progress.vocabProgress },
          { name: 'Kanji', p: this.progress.kanjiProgress },
          { name: 'Grammar', p: this.progress.grammarProgress },
        ];
        bars.innerHTML = list
          .map(item => {
            const pct = item.p.total ? Math.round((item.p.mastered / item.p.total) * 100) : 0;
            return `
              <div class="dojo__progress-row">
                <div class="dojo__progress-label"><span>${item.name}</span><span>${item.p.mastered}/${item.p.total} (${pct}%)</span></div>
                <div class="dojo__progress-bar"><div class="dojo__progress-fill" style="width:${pct}%"></div></div>
              </div>`;
          })
          .join('');
      }
    }

    const queue = $('dojo-queue-list');
    if (queue) {
      const weakCat = !isJa ? `ml_${this.studyLang}` : this.dojo.category === 'radicals' ? 'kanji' : this.dojo.category;
      const weak = this.quiz.getWeakItems(weakCat, 6);
      queue.innerHTML =
        weak.length > 0
          ? weak
              .map(
                w => `
            <div class="dojo__queue-item">
              <span class="dojo__queue-item__char">${w.char}</span>
              <span class="dojo__queue-item__info">${w.info}</span>
              <span class="dojo__queue-item__weakness">${w.accuracy}%</span>
            </div>`,
              )
              .join('')
          : '<div style="font-size:0.8rem;color:var(--text-muted);">No weak items yet! Try Practice Quiz below.</div>';
    }
  }

  // ---------------------------------------------------------------------------
  // Progress Screen
  // ---------------------------------------------------------------------------
  private renderProgressScreen(): void {
    const lvlBadge = $('progress-level-badge');
    const lvlTitle = $('progress-level-title');
    const xpFill = $('progress-xp-fill');
    const xpText = $('progress-xp-text');

    if (lvlBadge) lvlBadge.textContent = `${this.progress.level}`;
    if (lvlTitle) {
      const rank = this.progress.level >= 10 ? 'Master Shogun 将軍' : this.progress.level >= 5 ? 'Skilled Samurai 侍' : 'Apprentice Ninja 忍者';
      lvlTitle.innerHTML = `${rank} <span class="progress__level-title-jp">Total XP: ${this.progress.totalXp}</span>`;
    }
    if (xpFill) xpFill.style.width = `${Math.min(100, (this.progress.xp / this.progress.xpToNext) * 100)}%`;
    if (xpText) xpText.textContent = `${this.progress.xp} / ${this.progress.xpToNext} XP to Level ${this.progress.level + 1}`;

    const catsEl = $('progress-categories');
    const isJa = this.studyLang === 'ja';
    const meta = getStudyLanguageMeta(this.studyLang);
    const examShort = this.getExamShortName();

    if (catsEl) {
      if (!isJa) {
        const bank = this.getActiveMultiBank();
        const stats = this.progress.quizStats || {};
        const defs: Array<{ sec: 'script' | 'vocab' | 'grammar' | 'reading'; label: string; color: string }> = [
          { sec: 'script', label: 'Aksara / Dasar', color: '#EF4444' },
          { sec: 'vocab', label: 'Vocabulary', color: '#84CC16' },
          { sec: 'grammar', label: 'Grammar', color: '#7C3AED' },
          { sec: 'reading', label: 'Reading & Exam', color: '#3B82F6' },
        ];
        catsEl.innerHTML = defs
          .map(d => {
            const entries = bank.filter(e => e.section === d.sec);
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
            const pct = total ? Math.round((mastered / total) * 100) : 0;
            const acc = seen ? Math.round((correct / seen) * 100) : 0;
            return `
              <div class="progress__category-card">
                <div class="circular-progress">
                  <div class="circular-progress__ring" style="--ring-color:${d.color};--ring-pct:${pct}"></div>
                  <span class="circular-progress__value">${pct}%</span>
                </div>
                <div class="progress__category-name">${d.label}</div>
                <div class="progress__category-name-jp">${meta.native} • ${examShort}</div>
                <div class="progress__category-detail">Mastered: ${mastered}/${total} • Acc: ${acc}%</div>
              </div>`;
          })
          .join('');
      } else {
        const items = [
          { en: 'Hiragana', jp: 'ひらがな', color: '#EF4444', p: this.progress.hiraganaProgress },
          { en: 'Katakana', jp: 'カタカナ', color: '#3B82F6', p: this.progress.katakanaProgress },
          { en: 'Vocabulary', jp: '語彙', color: '#84CC16', p: this.progress.vocabProgress },
          { en: 'Kanji', jp: '漢字', color: '#EAB308', p: this.progress.kanjiProgress },
          { en: 'Grammar', jp: '文法', color: '#7C3AED', p: this.progress.grammarProgress },
        ];
        catsEl.innerHTML = items
          .map(it => {
            const pct = it.p.total ? Math.round((it.p.mastered / it.p.total) * 100) : 0;
            return `
              <div class="progress__category-card">
                <div class="circular-progress">
                  <div class="circular-progress__ring" style="--ring-color:${it.color};--ring-pct:${pct}"></div>
                  <span class="circular-progress__value">${pct}%</span>
                </div>
                <div class="progress__category-name">${it.en}</div>
                <div class="progress__category-name-jp">${it.jp}</div>
                <div class="progress__category-detail">Mastered: ${it.p.mastered}/${it.p.total} • Acc: ${it.p.accuracy}%</div>
              </div>`;
          })
          .join('');
      }
    }

    const actEl = $('progress-activity-log');
    if (actEl) {
      actEl.innerHTML =
        this.activityLog.length > 0
          ? this.activityLog
              .map(a => `<div class="activity-log__entry"><span class="activity-log__icon">${a.icon}</span><span>${a.text}</span><span class="activity-log__time">${a.time}</span></div>`)
              .join('')
          : '<div class="activity-log__entry"><span>No recent battles yet. Enter Free Battle or Story Mode!</span></div>';
    }

    const radarEl = $('progress-weakness-radar');
    if (radarEl) {
      const weakStats = Object.values(this.progress.quizStats || {})
        .filter(st => st.timesSeen > 0 && st.timesCorrect < st.timesSeen)
        .sort((a, b) => a.easeFactor - b.easeFactor || (b.timesSeen - b.timesCorrect) - (a.timesSeen - a.timesCorrect))
        .slice(0, 5);
      const favCount = (this.progress.bookmarks || []).length;
      const mistakeCount = (this.progress.mistakes || []).length;
      const rows: string[] = [];
      rows.push(
        `<div class="activity-log__entry"><span class="activity-log__icon">⭐</span><span>Bookmark Glosarium Tersimpan: <strong>${favCount}</strong> • Catatan Salah: <strong>${mistakeCount}</strong></span><span class="activity-log__time">PRIVATE</span></div>`,
      );
      if (weakStats.length === 0) {
        rows.push(
          '<div class="activity-log__entry"><span class="activity-log__icon">✅</span><span>Belum ada titik lemah kritis! Terus selesaikan quiz atau tandai favorit di Glosarium.</span></div>',
        );
      } else {
        for (const ws of weakStats) {
          const wrong = ws.timesSeen - ws.timesCorrect;
          const acc = Math.round((ws.timesCorrect / ws.timesSeen) * 100);
          rows.push(
            `<div class="activity-log__entry"><span class="activity-log__icon">⚠️</span><span><strong>${ws.questionId}</strong> — Benar ${ws.timesCorrect} / Salah ${wrong} (Akurasi ${acc}%)</span><span class="activity-log__time">EF ${ws.easeFactor.toFixed(1)}</span></div>`,
          );
        }
      }
      radarEl.innerHTML = rows.join('');
    }

    const goshuinEl = $('goshuin-grid');
    if (goshuinEl) {
      const stamps = [
        { id: 'daruma', seal: '達磨', title: 'Menang Pertama' },
        { id: 'torii', seal: '鳥居', title: 'Kombo x3' },
        { id: 'maneki', seal: '招猫', title: '500+ XP' },
        { id: 'fuji', seal: '富士', title: 'Clear Stage' },
        { id: 'kitsune', seal: '狐神', title: 'Menang Tag-Team' },
        { id: 'katana', seal: '真剣', title: '3 Kemenangan' },
        { id: 'sakura', seal: '桜印', title: 'Lulus JLPT' },
        { id: 'shogun', seal: '将軍', title: 'Rank LV.5+' },
      ];
      const unlocked = new Set(this.progress.unlockedStamps || []);
      goshuinEl.innerHTML = stamps
        .map(
          st => `
          <div class="goshuin-stamp ${unlocked.has(st.id) ? '' : 'locked'}">
            <div class="goshuin-stamp__seal">${st.seal}</div>
            <div class="goshuin-stamp__title">${st.title}</div>
          </div>`,
        )
        .join('');
    }

    const achEl = $('achievement-grid');
    if (achEl) {
      const jlptBadges = (['N5', 'N4', 'N3', 'N2', 'N1'] as JLPTTier[])
        .map((tier, idx) => {
          const rec = this.jlptRecords[tier];
          const label = this.studyLang === 'ja' ? `JLPT ${tier}` : `${this.getExamShortName()} Lv.${idx + 1}`;
          const icon = this.studyLang === 'ja' ? tier : `Lv.${idx + 1}`;
          return `
            <div class="achievement-badge ${rec.passed ? '' : 'locked'}" title="Pass ${label} Boss">
              <div class="achievement-badge__icon">${icon}</div>
              <div class="achievement-badge__name">${label} ${rec.passed ? '✓' : ''}</div>
            </div>`;
        })
        .join('');
      achEl.innerHTML =
        jlptBadges +
        this.progress.achievements
          .map(
            a => `
        <div class="achievement-badge ${a.unlockedAt ? '' : 'locked'}" title="${a.description}">
          <div class="achievement-badge__icon">${a.icon}</div>
          <div class="achievement-badge__name">${a.name}</div>
        </div>`,
          )
          .join('');
    }

    const winsEl = $('record-wins');
    const lossesEl = $('record-losses');
    const accEl = $('record-acc');
    if (winsEl) winsEl.textContent = `${this.progress.battlesWon}`;
    if (lossesEl) lossesEl.textContent = `${this.progress.battlesLost}`;
    const totAcc =
      this.progress.totalQuizAnswered > 0
        ? Math.round((this.progress.totalQuizCorrect / this.progress.totalQuizAnswered) * 100)
        : 0;
    if (accEl) accEl.textContent = `${totAcc}%`;

    this.renderProgressSrsAndLeaderboard();
  }

  private renderProgressSrsAndLeaderboard(): void {
    const srsEl = $('progress-srs-queue');
    if (srsEl) {
      const localDue = this.getDueSrsStats();
      srsEl.innerHTML =
        localDue.length > 0
          ? localDue
              .slice(0, 8)
              .map(st => {
                const [, key] = st.questionId.split(':', 2);
                const acc = st.timesSeen > 0 ? Math.round((st.timesCorrect / st.timesSeen) * 100) : 0;
                return `<div class="activity-log__entry"><span class="activity-log__icon">🔔</span><span><strong class="font-jp">${escapeHtml(key || st.questionId)}</strong> (${escapeHtml(st.questionId.split(':')[0])})</span><span class="activity-log__time">EF ${st.easeFactor.toFixed(1)} • ${acc}%</span></div>`;
              })
              .join('')
          : '<div class="activity-log__entry"><span>Belum ada kartu SM-2 jatuh tempo saat ini!</span></div>';
    }

    const lbEl = $('progress-leaderboard');
    if (lbEl) {
      if (!this.hasValidPlayerSession() || this.authSession?.token.startsWith('local_')) {
        lbEl.innerHTML = `<div class="activity-log__entry"><span>🔒 Vault lokal terisolasi (${escapeHtml(this.getPlayerName() || '-')})</span></div>`;
        return;
      }
      lbEl.innerHTML = '<div class="activity-log__entry"><span>Memeriksa isolasi vault pribadi...</span></div>';
      const player = escapeHtml(this.getPlayerName());
      this.apiFetch('/api/leaderboard')
        .then(r => (r.ok ? r.json() : null))
        .then((data: { privacy_mode?: string; leaderboard?: Array<{ name: string; level: number; total_xp: number; wins: number }> } | null) => {
          const rows = data?.leaderboard || [];
          const me = rows[0];
          if (!me) {
            lbEl.innerHTML = `<div class="activity-log__entry"><span class="activity-log__icon">🔒</span><span><strong>${player}</strong> (Vault Lokal Privat) — LV.${this.progress.level}</span><span class="activity-log__time">${this.progress.totalXp.toLocaleString('id-ID')} XP</span></div>`;
            return;
          }
          lbEl.innerHTML = `<div class="activity-log__entry"><span class="activity-log__icon">🔒</span><span><strong>${escapeHtml(me.name)}</strong> • Vault Terisolasi Privat (LV.${me.level}, ${me.wins}W)</span><span class="activity-log__time">${me.total_xp.toLocaleString('id-ID')} XP</span></div>`;
        })
        .catch(() => {
          lbEl.innerHTML = `<div class="activity-log__entry"><span class="activity-log__icon">🔒</span><span>Vault Offline Privat — <strong>${player}</strong> (LV.${this.progress.level})</span><span class="activity-log__time">${this.progress.totalXp.toLocaleString('id-ID')} XP</span></div>`;
        });
    }
  }

  // ---------------------------------------------------------------------------
  // Settings Screen
  // ---------------------------------------------------------------------------
  private renderSettingsScreen(): void {
    const s = this.progress.settings;
    const bgmMuteToggle = $('set-bgm-mute-toggle') as HTMLInputElement | null;
    const bgmSlider = $('set-bgm-slider') as HTMLInputElement | null;
    const sfxSlider = $('set-sfx-slider') as HTMLInputElement | null;
    const bgmVal = $('set-bgm-val');
    const sfxVal = $('set-sfx-val');
    const romajiToggle = $('set-romaji-toggle') as HTMLInputElement | null;
    const shakeToggle = $('set-shake-toggle') as HTMLInputElement | null;
    const particleToggle = $('set-particle-toggle') as HTMLInputElement | null;
    const bloomToggle = $('set-bloom-toggle') as HTMLInputElement | null;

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
    document.querySelectorAll<HTMLElement>('[data-set-diff]').forEach(btn => {
      btn.classList.toggle('active', btn.dataset.setDiff === activeDiff);
      btn.onclick = () => {
        const chosen = normalizeDifficulty(btn.dataset.setDiff);
        this.setCourseLevel(DIFF_TO_COURSE_LEVEL[chosen]);
        this.renderSettingsScreen();
      };
    });

    const uiLangSel = $('set-ui-lang-select') as HTMLSelectElement | null;
    if (uiLangSel) {
      uiLangSel.value = this.lang;
      uiLangSel.onchange = () => {
        this.audio.playSFX('select');
        this.changeLanguage(uiLangSel.value as AppLanguage);
        this.renderSettingsScreen();
      };
    }

    const studyLangSel = $('set-study-lang-select') as HTMLSelectElement | null;
    if (studyLangSel) {
      studyLangSel.value = this.studyLang;
      studyLangSel.onchange = () => {
        this.audio.playSFX('select');
        this.setStudyLanguage(studyLangSel.value as StudyLanguage);
        this.renderSettingsScreen();
      };
    }

    const secSubSel = $('set-secondary-sub-lang') as HTMLSelectElement | null;
    if (secSubSel) {
      secSubSel.value = s.secondarySubLang || 'auto';
      secSubSel.onchange = () => {
        s.secondarySubLang = (secSubSel.value as GameSettings['secondarySubLang']) || 'auto';
        this.saveProgress();
        this.showToast(`Subtitle ke-2: ${secSubSel.value.toUpperCase()}`, '💬');
      };
    }

    const multiSubsToggle = $('set-multisubs-toggle') as HTMLInputElement | null;
    if (multiSubsToggle) {
      multiSubsToggle.checked = s.showMultiSubs !== false;
      multiSubsToggle.onchange = () => {
        s.showMultiSubs = multiSubsToggle.checked;
        this.saveProgress();
        this.showToast(s.showMultiSubs ? 'Multi-Subtitles ON' : 'Multi-Subtitles OFF', '💬');
      };
    }

    const autoPronounceToggle = $('set-autopronounce-toggle') as HTMLInputElement | null;
    if (autoPronounceToggle) {
      autoPronounceToggle.checked = Boolean(s.autoPronounce);
      autoPronounceToggle.onchange = () => {
        s.autoPronounce = autoPronounceToggle.checked;
        this.saveProgress();
        this.showToast(s.autoPronounce ? 'Auto-Pronounce Kuis ON' : 'Auto-Pronounce Kuis OFF', '🔊');
      };
    }

    const ttsRateSel = $('set-tts-rate') as HTMLSelectElement | null;
    const voiceStatusEl = $('set-voice-status');
    const updateVoiceStatus = () => {
      if (!voiceStatusEl) return;
      const loc = getStudyLanguageMeta(this.studyLang).speechLang;
      const avail = this.pronunciation.getVoiceAvailability(loc);
      voiceStatusEl.textContent =
        avail === 'available'
          ? `✅ Voice ${loc} siap`
          : avail === 'missing'
            ? `⚠️ Voice ${loc} belum ada di OS`
            : avail === 'loading'
              ? `⏳ Memeriksa ${loc}...`
              : `🔇 Speech API tidak tersedia`;
    };
    updateVoiceStatus();
    if (ttsRateSel) {
      ttsRateSel.value = String(s.ttsRate ?? 0.92);
      ttsRateSel.onchange = () => {
        s.ttsRate = parseFloat(ttsRateSel.value) || 0.92;
        this.quizVoiceRate = s.ttsRate;
        this.pronunciation.setRate(this.quizVoiceRate);
        this.saveProgress();
        this.showToast(`Kecepatan TTS: ${this.quizVoiceRate}x`, '🔊');
      };
    }
    const testVoiceBtn = $('btn-test-voice');
    if (testVoiceBtn) {
      testVoiceBtn.onclick = () => {
        const meta = getStudyLanguageMeta(this.studyLang);
        const ok = this.pronunciation.speak(meta.sampleChar || meta.native, meta.speechLang, this.quizVoiceRate);
        updateVoiceStatus();
        if (!ok) {
          this.audio.playSFX('select');
          this.showToast(`Speech API tidak tersedia (${meta.speechLang})`, '🔇');
        }
      };
    }

    const quizTimerSel = $('set-quiz-timer') as HTMLSelectElement | null;
    if (quizTimerSel) {
      quizTimerSel.value = String(s.quizTimeLimit ?? 0);
      quizTimerSel.onchange = () => {
        s.quizTimeLimit = Math.max(0, parseInt(quizTimerSel.value, 10) || 0);
        this.saveProgress();
        this.showToast(s.quizTimeLimit > 0 ? `Timer Kuis: ${s.quizTimeLimit}d` : 'Timer Kuis: Auto per Level', '⏱️');
      };
    }

    const autoAdvSel = $('set-auto-advance') as HTMLSelectElement | null;
    if (autoAdvSel) {
      autoAdvSel.value = String(s.autoAdvanceMs ?? 0);
      autoAdvSel.onchange = () => {
        s.autoAdvanceMs = Math.max(0, parseInt(autoAdvSel.value, 10) || 0);
        this.saveProgress();
        this.showToast(s.autoAdvanceMs > 0 ? `Auto-Lanjut: ${s.autoAdvanceMs / 1000}s` : 'Penjelasan Manual', '⚡');
      };
    }

    const vfxSel = $('set-vfx-level') as HTMLSelectElement | null;
    if (vfxSel) {
      vfxSel.value = s.vfxLevel || 'normal';
      vfxSel.onchange = () => {
        const lv = (vfxSel.value as GameSettings['vfxLevel']) || 'normal';
        s.vfxLevel = lv;
        s.particleEffects = lv !== 'low';
        s.screenShake = lv !== 'low';
        s.bloomEnabled = lv === 'high' || lv === 'normal';
        document.documentElement.dataset.vfx = lv;
        this.saveProgress();
        this.renderSettingsScreen();
      };
    }

    const keyHintsToggle = $('set-keyhints-toggle') as HTMLInputElement | null;
    if (keyHintsToggle) {
      keyHintsToggle.checked = s.showKeyHints !== false;
      keyHintsToggle.onchange = () => {
        s.showKeyHints = keyHintsToggle.checked;
        document.documentElement.classList.toggle('hide-key-hints', !keyHintsToggle.checked);
        this.saveProgress();
      };
    }

    this.updateAuthStatusUI();
    const userInput = $('auth-username') as HTMLInputElement | null;
    const passInput = $('auth-password') as HTMLInputElement | null;
    const loginBtn = $('btn-auth-login');
    const regBtn = $('btn-auth-register');
    const logoutBtn = $('btn-auth-logout');
    const curPinEl = $('set-cur-pin') as HTMLInputElement | null;
    const newPinEl = $('set-new-pin') as HTMLInputElement | null;
    const changePinBtn = $('btn-change-pin');
    const clearCacheBtn = $('btn-clear-cache');

    if (loginBtn) {
      loginBtn.onclick = () => this.handleAuthAction('login', userInput?.value || '', passInput?.value || '');
    }
    if (regBtn) {
      regBtn.onclick = () => this.handleAuthAction('register', userInput?.value || '', passInput?.value || '');
    }
    if (logoutBtn) {
      logoutBtn.onclick = () => this.handleAuthLogout();
    }
    if (changePinBtn) {
      changePinBtn.onclick = () => {
        void this.handleChangePin(curPinEl?.value || '', newPinEl?.value || '').then(ok => {
          if (ok && curPinEl && newPinEl) {
            curPinEl.value = '';
            newPinEl.value = '';
          }
        });
      };
    }
    if (clearCacheBtn) {
      clearCacheBtn.onclick = () => {
        this.clearBrowserCachesAndReload();
      };
    }

    const exportBtn = $('btn-export-save');
    if (exportBtn) exportBtn.onclick = () => this.exportSaveBackup();
    const importBtn = $('btn-import-save');
    const importInput = $('input-import-save') as HTMLInputElement | null;
    if (importBtn && importInput) {
      importBtn.onclick = () => importInput.click();
      importInput.onchange = () => {
        const file = importInput.files?.[0];
        if (file) {
          this.importSaveBackup(file);
          importInput.value = '';
        }
      };
    }
  }

  private async handleChangePin(currentPassword: string, newPassword: string): Promise<boolean> {
    if (!this.authSession?.token || this.authSession.token.startsWith('local_')) {
      this.showToast('Ganti PIN memerlukan login ke server aktif.', '🔒');
      return false;
    }
    if (newPassword.length < 4 || newPassword.length > 64) {
      this.showToast('PIN / Password baru minimal 4 karakter.', '⚠️');
      return false;
    }
    try {
      const res = await this.apiFetch('/api/auth/change-pin', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ current_password: currentPassword, new_password: newPassword }),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        this.showToast(data.error || 'Gagal mengganti PIN.', '❌');
        return false;
      }
      this.audio.playSFX('quiz_correct');
      this.showToast('PIN / Password akun berhasil diperbarui!', '🔐');
      return true;
    } catch {
      this.showToast('Server tidak terjangkau untuk ganti PIN.', '⚠️');
      return false;
    }
  }

  private clearBrowserCachesAndReload(): void {
    try {
      if ('caches' in window) {
        void caches.keys().then(keys => Promise.all(keys.map(k => caches.delete(k))));
      }
      if ('serviceWorker' in navigator) {
        void navigator.serviceWorker.getRegistrations().then(regs => regs.forEach(r => void r.unregister()));
      }
      this.audio.playSFX('select');
      this.showToast('Cache browser dibersihkan! Memuat ulang...', '🧹');
      setTimeout(() => window.location.reload(), 650);
    } catch {
      window.location.reload();
    }
  }

  private async switchActiveUserSession(sess: AuthSession, remember?: boolean): Promise<void> {
    this.saveAuthSession(sess, remember);
    // Reset in-memory state cleanly before hydrating the newly isolated user vault
    this.progress = this.loadProgress();
    this.selectedCourseLevel = DIFF_TO_COURSE_LEVEL[normalizeDifficulty(this.progress.settings.difficulty)];
    this.studyLang = normalizeStudyLanguage(
      this.progress.settings.studyLanguage || localStorage.getItem(this.getUserStorageKey(STUDY_LANG_KEY)),
    );
    this.campaignCleared = this.loadCampaignCleared();
    this.jlptRecords = this.loadJlptRecords();
    this.battle = null;
    this.quizVoiceRate = this.progress.settings.ttsRate ?? 0.92;
    this.pronunciation.setRate(this.quizVoiceRate);
    document.documentElement.classList.toggle('hide-key-hints', this.progress.settings.showKeyHints === false);
    document.documentElement.dataset.vfx = this.progress.settings.vfxLevel || 'normal';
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

  private showGateError(message: string, focusEl?: HTMLElement | null): void {
    const errEl = $('gate-auth-error');
    const card = document.querySelector<HTMLElement>('.gate-card');
    if (errEl) {
      errEl.textContent = message;
      errEl.style.display = 'block';
    }
    if (card) {
      card.classList.remove('is-shake');
      void card.offsetWidth;
      card.classList.add('is-shake');
    }
    this.audio.playSFX('miss');
    focusEl?.focus();
  }

  private async handleGateStart(): Promise<void> {
    if (this.hasValidPlayerSession()) {
      const errEl = $('gate-auth-error');
      if (errEl) errEl.style.display = 'none';
      this.audio.playSFX('confirm');
      this.openedSettingsFromGate = false;
      this.langSelectReturnTo = 'GATE';
      this.switchScreen('LANG_SELECT');
      return;
    }

    const nameEl = $('gate-player-name') as HTMLInputElement | null;
    const passEl = $('gate-player-pass') as HTMLInputElement | null;
    const rememberEl = $('gate-remember-me') as HTMLInputElement | null;
    const rawName = (nameEl?.value || '').trim().replace(/\s+/g, ' ');
    const pass = passEl?.value || '';
    const rememberMe = rememberEl ? rememberEl.checked : this.isRememberPreferred();

    if (!isValidPlayerName(rawName)) {
      this.showGateError('Nama wajib diisi 3–24 karakter valid (huruf/angka, bukan guest)!', nameEl);
      return;
    }
    if (pass.length < 4) {
      this.showGateError('Masukkan PIN / Password minimal 4 karakter!', passEl);
      return;
    }

    const startBtn = $('btn-gate-start') as HTMLButtonElement | null;
    if (startBtn) startBtn.disabled = true;
    try {
      let res = await fetch('/api/auth/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ username: rawName, password: pass, remember_me: rememberMe }),
      });

      if (res.status === 409) {
        res = await fetch('/api/auth/login', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          credentials: 'include',
          body: JSON.stringify({ username: rawName, password: pass, remember_me: rememberMe }),
        });
      }

      const data = (await res.json()) as { token?: string; user_id?: string; username?: string; error?: string };
      if (!res.ok || !data.token || !data.user_id || !data.username) {
        const msg =
          res.status === 401
            ? `Akun "${rawName}" sudah terdaftar — masukkan PIN/Password yang benar atau gunakan nama lain.`
            : data.error || 'Gagal masuk. Periksa nama & PIN Anda.';
        this.showGateError(msg, passEl);
        return;
      }

      await this.switchActiveUserSession(
        {
          token: data.token,
          userId: data.user_id,
          username: data.username,
        },
        rememberMe,
      );
      if (passEl) passEl.value = '';
      this.audio.playSFX('confirm');
      this.openedSettingsFromGate = false;
      this.langSelectReturnTo = 'GATE';
      this.switchScreen('LANG_SELECT');
    } catch {
      // Static/offline mode: still strictly require non-guest Name + Password
      const slug = rawName.toLowerCase().replace(/[^a-z0-9_-]/g, '_');
      await this.switchActiveUserSession(
        {
          token: `local_${slug}`,
          userId: `usr_local_${slug}`,
          username: rawName,
        },
        rememberMe,
      );
      if (passEl) passEl.value = '';
      this.audio.playSFX('confirm');
      this.openedSettingsFromGate = false;
      this.langSelectReturnTo = 'GATE';
      this.switchScreen('LANG_SELECT');
    } finally {
      if (startBtn) startBtn.disabled = false;
    }
  }

  private async handleAuthAction(mode: 'login' | 'register', rawUser: string, pass: string): Promise<void> {
    const username = rawUser.trim().replace(/\s+/g, ' ');
    const rememberEl = $('gate-remember-me') as HTMLInputElement | null;
    const rememberMe = rememberEl ? rememberEl.checked : this.isRememberPreferred();
    if (!isValidPlayerName(username)) {
      this.showToast('Nama wajib 3-24 karakter valid (bukan guest/anon).', '⚠️');
      return;
    }
    if (pass.length < 4) {
      this.showToast('Password minimal 4 karakter.', '⚠️');
      return;
    }
    try {
      const res = await fetch(`/api/auth/${mode}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ username, password: pass, remember_me: rememberMe }),
      });
      const data = (await res.json()) as { token?: string; user_id?: string; username?: string; error?: string };
      if (!res.ok || !data.token || !data.user_id) {
        this.showToast(data.error || 'Autentikasi gagal.', '❌');
        return;
      }
      await this.switchActiveUserSession(
        {
          token: data.token,
          userId: data.user_id,
          username: data.username || username,
        },
        rememberMe,
      );
      const passEl = $('auth-password') as HTMLInputElement | null;
      if (passEl) passEl.value = '';
      this.audio.playSFX('confirm');
      this.showToast(
        mode === 'register' ? `Akun privat "${username}" dibuat & diisolasi!` : `Masuk ke vault "${username}"!`,
        '🔒',
      );
    } catch {
      this.showToast('Tidak dapat menghubungi server autentikasi.', '❌');
    }
  }

  private async handleAuthLogout(): Promise<void> {
    try {
      await this.apiFetch('/api/auth/logout', { method: 'POST' });
    } catch {
      // ignore network failure
    }
    this.saveAuthSession(null);
    this.progress = defaultProgress();
    this.campaignCleared = [];
    this.jlptRecords = {
      N5: { passed: false, bestScore: 0, bestAccuracy: 0, bestStreak: 0 },
      N4: { passed: false, bestScore: 0, bestAccuracy: 0, bestStreak: 0 },
      N3: { passed: false, bestScore: 0, bestAccuracy: 0, bestStreak: 0 },
      N2: { passed: false, bestScore: 0, bestAccuracy: 0, bestStreak: 0 },
      N1: { passed: false, bestScore: 0, bestAccuracy: 0, bestStreak: 0 },
    };
    this.battle = null;
    this.quiz.setProgress(this.progress);
    this.quiz.recomputeCategoryMastery();
    const nameEl = $('gate-player-name') as HTMLInputElement | null;
    const passEl = $('gate-player-pass') as HTMLInputElement | null;
    if (nameEl) nameEl.value = '';
    if (passEl) passEl.value = '';
    this.openedSettingsFromGate = false;
    this.switchScreen('GATE');
    this.updateAuthStatusUI();
    nameEl?.focus();
    this.showToast('Logout berhasil. Silakan masukkan nama pemain untuk bermain.', '🚪');
  }

  private getPlayerName(): string {
    return this.authSession?.username || '';
  }

  private getDueSrsStats(): QuizStats[] {
    const now = Date.now();
    return Object.values(this.progress.quizStats || {})
      .filter(st => st.timesSeen > 0 && st.nextReview <= now)
      .sort((a, b) => a.nextReview - b.nextReview);
  }

  private exportSaveBackup(): void {
    try {
      const payload = {
        app: 'Schatetsu',
        version: 21,
        exportedAt: new Date().toISOString(),
        playerName: this.getPlayerName(),
        progress: this.progress,
        campaignCleared: this.campaignCleared,
        jlptRecords: this.jlptRecords,
      };
      const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `schatetsu-save-${this.getPlayerName()}.json`;
      a.click();
      URL.revokeObjectURL(url);
      this.audio.playSFX('confirm');
      this.showToast('File backup .json berhasil diunduh!', '💾');
    } catch {
      this.showToast('Gagal mengekspor save.', '⚠️');
    }
  }

  private async importSaveBackup(file: File): Promise<void> {
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as {
        playerName?: string;
        progress?: Partial<PlayerProgress>;
        campaignCleared?: number[];
        jlptRecords?: Record<JLPTTier, JLPTRecord>;
      };
      if (!parsed || typeof parsed !== 'object' || !parsed.progress) {
        this.showToast('Format file save tidak valid.', '❌');
        return;
      }
      this.progress = {
        ...defaultProgress(),
        ...parsed.progress,
        settings: { ...defaultSettings(), ...(parsed.progress.settings || {}) },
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
      this.audio.playSFX('victory_fanfare');
      this.showToast('Save backup berhasil dipulihkan!', '✅');
    } catch {
      this.showToast('Gagal membaca file save .json.', '❌');
    }
  }

  private openSrsDueReview(): void {
    const due = this.getDueSrsStats().slice(0, 8);
    if (due.length === 0) {
      this.showToast('Semua kartu SM-2 masih segar! Belum ada yang jatuh tempo.', '✨');
      return;
    }
    const questions: QuizQuestion[] = [];
    due.forEach(st => {
      const [cat] = st.questionId.split(':');
      if (cat.startsWith('ml_') && cat !== 'ml_ja') {
        const ml = normalizeStudyLanguage(cat.slice(3));
        if (ml !== 'ja') {
          questions.push(this.quiz.generateMultiLangQuestion(ml, 'vocab_translate', this.selectedCourseLevel));
          return;
        }
      }
      const qt =
        cat === 'hiragana'
          ? 'hiragana_read'
          : cat === 'katakana'
            ? 'katakana_read'
            : cat === 'kanji'
              ? 'kanji_meaning'
              : cat === 'grammar'
                ? 'grammar_fill'
                : 'vocab_translate';
      questions.push(this.quiz.generateQuestion(qt, this.selectedCourseLevel));
    });
    this.questModeState = {
      kind: 'review',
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
      reviewSelected: -1,
    };
    this.audio.playBGM('dojo');
    this.switchScreen('QUEST_GAME');
    this.renderQuestGame();
  }

  // ---------------------------------------------------------------------------
  // Progression & Backend API Sync
  // ---------------------------------------------------------------------------
  private addXp(amount: number): void {
    this.progress.xp += amount;
    this.progress.totalXp += amount;
    while (this.progress.xp >= this.progress.xpToNext) {
      this.progress.xp -= this.progress.xpToNext;
      this.progress.level += 1;
      this.progress.xpToNext = Math.round(this.progress.xpToNext * 1.25);
      this.audio.playSFX('level_up');
    }
    this.saveProgress();
  }

  private checkAchievements(): void {
    if (this.battle && this.battle.comboCounter >= 5) this.unlockAchievement('combo_5');
    if (this.battle && this.battle.comboCounter >= 10) this.unlockAchievement('combo_10');
    if (this.progress.totalQuizAnswered >= 20) this.unlockAchievement('kana_learner');
    if (this.progress.kanjiProgress.mastered >= 5) this.unlockAchievement('kanji_warrior');
  }

  private unlockAchievement(id: string): void {
    const a = this.progress.achievements.find(x => x.id === id);
    if (a && !a.unlockedAt) {
      a.unlockedAt = Date.now();
    }
  }

  private loadProgress(): PlayerProgress {
    try {
      const raw = localStorage.getItem(this.getUserStorageKey(STORAGE_KEY_BASE));
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<PlayerProgress>;
        const mergedSettings = { ...defaultSettings(), ...(parsed.settings || {}) };
        mergedSettings.difficulty = normalizeDifficulty(mergedSettings.difficulty);
        return { ...defaultProgress(), ...parsed, settings: mergedSettings };
      }
    } catch {
      // Ignore invalid localStorage
    }
    return defaultProgress();
  }

  private saveProgress(): void {
    try {
      localStorage.setItem(this.getUserStorageKey(STORAGE_KEY_BASE), JSON.stringify(this.progress));
    } catch {
      // Ignore quota errors
    }
  }

  private async syncFromServer(): Promise<void> {
    if (!this.authSession?.token || this.authSession.token.startsWith('local_')) return;
    try {
      const res = await this.apiFetch('/api/progress');
      if (res.ok) {
        const remote = (await res.json()) as { total_xp?: number; wins?: number; losses?: number };
        if (typeof remote.total_xp === 'number' && remote.total_xp > this.progress.totalXp) {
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
      const langQuery = encodeURIComponent(this.studyLang || 'ja');
      const campRes = await this.apiFetch(`/api/campaign?lang=${langQuery}`);
      if (campRes.ok) {
        const campData = (await campRes.json()) as { cleared?: number[] };
        if (Array.isArray(campData.cleared)) {
          const merged = Array.from(new Set([...this.campaignCleared, ...campData.cleared])).sort((a, b) => a - b);
          this.campaignCleared = merged;
          this.saveCampaignCleared();
          this.updateLevelPillsUI();
        }
      }
      const jlptRes = await this.apiFetch(`/api/jlpt-records?lang=${langQuery}`);
      if (jlptRes.ok) {
        const jlptData = (await jlptRes.json()) as { records?: Partial<Record<JLPTTier, JLPTRecord>> };
        if (jlptData.records) {
          (['N5', 'N4', 'N3', 'N2', 'N1'] as JLPTTier[]).forEach(tier => {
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
      // Offline / static hosting
    }
  }

  private syncToServer(): void {
    if (!this.authSession?.token || this.authSession.token.startsWith('local_')) return;
    const player = this.getPlayerName();
    this.apiFetch('/api/progress', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: player,
        total_xp: this.progress.totalXp,
        level: this.progress.level,
        wins: this.progress.battlesWon,
        losses: this.progress.battlesLost,
        current_streak: this.progress.currentStreak,
        max_streak: this.progress.longestStreak,
        preferred_lang: this.progress.settings.language,
      }),
    }).catch(() => {});
  }

  private sendQuizResultToServer(q: QuizQuestion, correct: boolean, timeMs: number): void {
    if (!this.authSession?.token || this.authSession.token.startsWith('local_')) return;
    this.apiFetch('/api/quiz-result', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        item_type: q.category,
        item_key: q.sourceId,
        correct,
        response_ms: timeMs,
      }),
    }).catch(() => {});
  }

  // ---------------------------------------------------------------------------
  // Main Render & Update Loop
  // ---------------------------------------------------------------------------
  private loop(now: number): void {
    const dt = Math.min(0.05, (now - this.lastFrameTime) / 1000);
    this.lastFrameTime = now;
    this.totalTime += dt;

    // Quiz countdown timer
    if (this.screen === 'QUIZ' && !this.quizAnswered) {
      this.quizRemaining -= dt;
      this.updateQuizTimerUI();
      if (this.quizRemaining <= 0) {
        this.handleQuizAnswer(-1);
      }
    }

    // JLPT Speed Blitz 60s global match clock
    let blitzEnded = false;
    if ((this.screen === 'BATTLE' || this.screen === 'QUIZ') && this.battle && this.activeJlptTier && this.activeJlptMode === 'blitz') {
      this.jlptBlitzTimer -= dt;
      this.battle.timer = Math.max(0, this.jlptBlitzTimer);
      if (this.jlptBlitzTimer <= 0) {
        this.quizAnswered = true;
        blitzEnded = true;
        this.finishBattle(this.battle.cpu.currentHp <= this.battle.cpu.maxHp * 0.5 || this.jlptScore >= 400);
      }
    }

    // Battle arena update & render
    if (!blitzEnded && (this.screen === 'BATTLE' || this.screen === 'QUIZ') && this.battle) {
      this.updateBattle(dt);
      this.renderBattleCanvas(dt);
    }

    requestAnimationFrame(t => this.loop(t));
  }

  private updateBattle(dt: number): void {
    if (!this.battle) return;
    this.rhythmEngine.update(dt);
    this.effects.update(dt);
    const inHitstop = this.physicsSim.consumeHitstop(dt);
    this.physicsSim.update(dt);

    // Advance fighter animation timers back to idle unless paused in impact hitstop
    if (!inHitstop) {
      [this.battle.player, this.battle.cpu].forEach(f => {
        if (f.animState !== 'idle' && f.animState !== 'ko' && f.animState !== 'victory') {
          f.animTimer += dt * 2.1;
          if (f.animTimer >= 1) {
            f.animState = 'idle';
            f.animTimer = 0;
          }
        }
      });
    }

    // Match clock
    if (this.battle.phase === 'PLAYER_TURN') {
      this.battle.timer = Math.max(0, this.battle.timer - dt);
      this.battleTimerAcc += dt;
      if (this.battleTimerAcc >= 0.5) {
        this.battleTimerAcc = 0;
        const tEl = $('battle-timer');
        if (tEl) {
          tEl.textContent = `${Math.ceil(this.battle.timer)}`;
          tEl.classList.toggle('battle__timer--warning', this.battle.timer <= 15);
        }
      }
      if (this.battle.timer <= 0 && !(this.activeJlptTier && this.activeJlptMode === 'blitz')) {
        this.battle.phase = 'ROUND_END';
        const p1Pct = this.battle.player.currentHp / Math.max(1, this.battle.player.maxHp);
        const cpuPct = this.battle.cpu.currentHp / Math.max(1, this.battle.cpu.maxHp);
        this.finishBattle(p1Pct >= cpuPct);
      }
    }
  }

  private renderBattleCanvas(dt: number): void {
    const canvas = $('battle-canvas') as HTMLCanvasElement | null;
    if (!canvas || !this.battle) return;

    const stage = STAGES[this.selectedStageIndex];
    const shake = this.effects.getShakeOffset();

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const w = canvas.width;
    const h = canvas.height;
    const floorY = h * 0.78;

    // Render GPU WebGL Seigaiha Aura layer synchronized to combat beat & combo
    if (this.progress.settings.bloomEnabled !== false) {
      const pulse = this.rhythmEngine.getBeatPulse() + Math.min(0.6, this.battle.comboCounter * 0.08);
      this.webglAura.render(this.totalTime, pulse, w, h);
    }

    ctx.save();
    ctx.translate(shake.x, shake.y);

    // 60FPS Kawaii Chibi Mecha Spring-Physics Arena + Tag-Team Companion
    this.renderer.renderStage(ctx, w, h, stage, this.totalTime, dt);
    this.renderer.renderPartner(ctx, this.progress.partnerId || 'shiba', this.totalTime);

    const p1SavedX = this.battle.player.x;
    const cpuSavedX = this.battle.cpu.x;
    this.battle.player.x += this.physicsSim.getOffsetX('p1');
    this.battle.cpu.x += this.physicsSim.getOffsetX('cpu');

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
  private triggerMechaParry(): void {
    if (!this.battle || this.matchEnded || this.screen !== 'BATTLE') return;
    const { player, cpu } = this.battle;
    if (this.renderer.isCpuTelegraphing()) {
      // PERFECT PARRY! Cancel CPU strike & counter-stun!
      if (this.cpuTelegraphTimeout !== null) {
        window.clearTimeout(this.cpuTelegraphTimeout);
        this.cpuTelegraphTimeout = null;
      }
      const timing = this.rhythmEngine.judgeTiming(0);
      const reflected = this.physicsSim.computeParryReflect(
        Math.round(cpu.character.atk * 0.4),
        this.battle.comboCounter,
        timing.bonusPct,
      );
      const canvas = $('battle-canvas') as HTMLCanvasElement | null;
      const floorY = (canvas?.height || 480) * 0.78;
      cpu.currentHp = Math.max(0, cpu.currentHp - reflected);
      this.physicsSim.applyImpactKnockback('cpu', reflected, this.battle.comboCounter, 'special');
      this.physicsSim.spawnShockwave(cpu.x, floorY - 75, player.character.element, 125);
      cpu.animState = 'stunned';
      cpu.animTimer = 0;
      player.animState = 'block';
      player.animTimer = 0;
      player.ki = Math.min(player.maxKi, player.ki + 25);
      this.gainFever(30);
      this.audio.playSFX('quiz_correct');
      this.renderer.triggerParrySuccess(reflected);
      this.effects.setHpBarTarget('cpu', cpu.currentHp);
      this.logBattle('player', '完璧 Perfect Parry (+25 KI, +30 Fever)', reflected, null, 'CRIT', true);
      this.renderBattleHUD();
      if (cpu.currentHp <= 0) {
        cpu.animState = 'ko';
        player.animState = 'victory';
        this.audio.playSFX('ko');
        this.addBattleTimer(() => this.finishBattle(true), 1000);
        return;
      }
      this.battle.turnNumber += 1;
      this.tickFighterStatuses();
      this.rollBattleEvent();
      this.battle.phase = 'PLAYER_TURN';
      this.renderSkillAndMoveButtons();
      this.renderBattleHUD();
      return;
    }

    if (this.battle.phase !== 'PLAYER_TURN') return;
    // Tactical shield outside telegraph costs 15 KI (prevents free infinite shield spam)
    if (player.isBlocking) return;
    if (player.ki < 15) {
      this.audio.playSFX('miss');
      this.showToast('Butuh 15 KI untuk Guard! Tekan [D] tepat saat "!" untuk Perfect Parry gratis.', '🛡️');
      return;
    }
    player.ki = Math.max(0, player.ki - 15);
    player.animState = 'block';
    player.animTimer = 0;
    player.isBlocking = true;
    this.audio.playSFX('block');
    this.renderBattleHUD();
    this.renderSkillAndMoveButtons();
    this.renderer.triggerHealOrBuff('p1', '🛡️ GUARD (-15 KI)', '#38D9A9');
  }

  private triggerMechaEmote(): void {
    if (!this.battle || this.matchEnded || this.screen !== 'BATTLE' || this.battle.phase !== 'PLAYER_TURN') return;
    if (this.partnerAssistCd > 0) {
      this.audio.playSFX('miss');
      this.showToast(`Partner Assist siap dalam ${this.partnerAssistCd} giliran lagi.`, '🤝');
      return;
    }
    const { player, cpu } = this.battle;
    const pid = this.progress.partnerId || 'shiba';
    player.animState = 'emote';
    player.animTimer = 0;
    this.partnerAssistCd = 3;

    if (pid === 'kitsune') {
      const dmg = Math.round(95 * this.getElementMultiplier(player.character.element, cpu.character.element));
      cpu.currentHp = Math.max(0, cpu.currentHp - dmg);
      this.applyStatusEffect(cpu, 'burn', 2, 30);
      this.effects.setHpBarTarget('cpu', cpu.currentHp);
      this.audio.playSFX('hit_heavy');
      this.renderer.triggerEmote('p1', `🦊 KITSUNE FIRE -${dmg}!`);
      this.logBattle('player', 'Partner: Kitsune Fire (+BURN)', dmg, null, 'HIT', true);
      if (cpu.currentHp <= 0) {
        cpu.animState = 'ko';
        player.animState = 'victory';
        this.audio.playSFX('ko');
        this.renderBattleHUD();
        this.addBattleTimer(() => this.finishBattle(true), 1000);
        return;
      }
    } else if (pid === 'tanuki') {
      player.ki = Math.min(player.maxKi, player.ki + 35);
      this.gainFever(35);
      this.audio.playSFX('charge');
      this.renderer.triggerHealOrBuff('p1', '🦝 +35 KI & +35 FEVER!', '#38bdf8');
      this.logBattle('player', 'Partner: Tanuki Charge (+35 KI)', 0, null, 'BUFF');
    } else if (pid === 'maneki') {
      this.playerPosBuffAtk = Math.min(1.5, this.playerPosBuffAtk + 0.3);
      this.applyStatusEffect(player, 'atk_up', 2, 0.3);
      this.gainFever(25);
      this.audio.playSFX('charge');
      this.renderer.triggerHealOrBuff('p1', '🐱 MANEKI ATK +30%!', '#fbbf24');
      this.logBattle('player', 'Partner: Maneki Fortune (+30% ATK)', 0, null, 'BUFF');
    } else {
      const heal = 120;
      player.currentHp = Math.min(player.maxHp, player.currentHp + heal);
      player.statusEffects = player.statusEffects.filter(s => s.type !== 'burn' && s.type !== 'poison' && s.type !== 'shock');
      player.isBlocking = true;
      this.effects.setHpBarTarget('p1', player.currentHp);
      this.audio.playSFX('block');
      this.renderer.triggerHealOrBuff('p1', `🐕 SHIBA GUARD +${heal}!`, '#34d399');
      this.logBattle('player', `Partner: Shiba Cleanse Guard`, -heal, null, 'GUARD');
    }
    this.renderBattleHUD();
  }

  // ---------------------------------------------------------------------------
  // Schatetsu Header & Toast Helpers
  // ---------------------------------------------------------------------------
  private getRankInfo(totalXp: number): { title: string; icon: string } {
    if (totalXp >= 2500) return { title: 'Sensei', icon: '🏯' };
    if (totalXp >= 1200) return { title: 'Ahli', icon: '⛩️' };
    if (totalXp >= 500) return { title: 'Penjelajah', icon: '🧭' };
    if (totalXp >= 150) return { title: 'Pelajar', icon: '📘' };
    return { title: 'Pemula', icon: '🌱' };
  }

  private updateQuestHeaderUI(): void {
    const rank = this.getRankInfo(this.progress.totalXp);
    const rankIcon = $('hud-rank-icon');
    const rankTitle = $('hud-rank-title');
    const xpText = $('hud-xp-text');
    const streakEl = $('hud-streak-val');
    const revBadge = $('review-badge');
    const furiCb = $('toggle-furigana') as HTMLInputElement | null;
    const romaCb = $('toggle-romaji') as HTMLInputElement | null;
    const sfxIcon = $('sfx-icon');

    if (rankIcon) rankIcon.textContent = rank.icon;
    if (rankTitle) rankTitle.textContent = rank.title;
    if (xpText) xpText.textContent = this.progress.totalXp.toLocaleString('id-ID');
    if (streakEl) streakEl.textContent = String(this.progress.currentStreak || 0);

    const mistakesCount = this.progress.mistakes?.length || 0;
    if (revBadge) {
      revBadge.textContent = String(mistakesCount);
      revBadge.style.display = mistakesCount > 0 ? 'flex' : 'none';
    }
    if (furiCb) furiCb.checked = this.progress.settings.showFurigana !== false;
    if (romaCb) romaCb.checked = this.progress.settings.showRomaji;
    if (sfxIcon) sfxIcon.textContent = this.progress.settings.sfxVolume > 0 ? '🔊' : '🔇';

    const dailyPill = $('daily-mission-pill');
    if (dailyPill) {
      const dc = Math.min(5, this.progress.dailyCount || 0);
      const ds = Math.max(1, this.progress.dailyStreak || 1);
      dailyPill.textContent = this.tr('aid.daily', { dc, ds });
    }

    const srsCountEl = $('lobby-srs-count');
    if (srsCountEl) {
      srsCountEl.textContent = String(this.getDueSrsStats().length);
    }
  }

  private updateDailyStreakOnLoad(): void {
    const today = new Date().toISOString().slice(0, 10);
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
      const diffDays = Math.round((curr.getTime() - prev.getTime()) / 86400000);
      this.progress.dailyStreak = diffDays === 1 ? (this.progress.dailyStreak || 1) + 1 : 1;
      this.progress.dailyCount = 0;
      this.progress.lastPlayedDate = today;
      this.saveProgress();
    }
  }

  private updateLobbySkyCycle(): void {
    const h = new Date().getHours();
    const pill = $('lobby-sky-pill');
    const hero = $('lobby-hero-card');
    if (hero) {
      hero.classList.remove('lobby-hero--sunset', 'lobby-hero--night');
    }
    if (h >= 16 && h <= 18) {
      if (pill) pill.textContent = this.tr('sky.sunset');
      hero?.classList.add('lobby-hero--sunset');
    } else if (h >= 19 || h < 5) {
      if (pill) pill.textContent = this.tr('sky.night');
      hero?.classList.add('lobby-hero--night');
    } else {
      if (pill) pill.textContent = this.tr('sky.morning');
    }
  }

  private updateGateUI(): void {
    const rememberEl = $('gate-remember-me') as HTMLInputElement | null;
    if (rememberEl) rememberEl.checked = this.isRememberPreferred();
    const nameEl = $('gate-player-name') as HTMLInputElement | null;
    if (nameEl && !this.hasValidPlayerSession() && !nameEl.value && this.isRememberPreferred()) {
      const savedName = localStorage.getItem(REMEMBERED_NAME_KEY);
      if (savedName && isValidPlayerName(savedName)) {
        nameEl.value = savedName;
      }
    }
    const mascotImg = $('gate-mascot-img') as HTMLImageElement | null;
    if (mascotImg && this.data?.characters?.length) {
      const ch = this.data.characters[this.selectedP1Index] || this.data.characters[0];
      mascotImg.src = getCharacterPortraitUrl(ch);
    }
    const hasPlayed =
      this.progress.totalXp > 0 ||
      this.progress.totalQuizAnswered > 0 ||
      this.progress.battlesWon > 0 ||
      this.campaignCleared.length > 0;
    const lbl = $('gate-start-label');
    const meta = $('gate-start-meta');
    if (lbl) lbl.textContent = hasPlayed ? this.tr('gate.continue') : this.tr('gate.start');
    if (meta) {
      meta.textContent = hasPlayed
        ? this.tr('gate.startMetaResume', {
            lvl: this.progress.level,
            xp: this.progress.totalXp.toLocaleString('id-ID'),
            clr: this.campaignCleared.length,
          })
        : this.tr('gate.startMetaNew');
    }
  }

  private unlockStamp(id: string): boolean {
    if (!this.progress.unlockedStamps) this.progress.unlockedStamps = [];
    if (this.progress.unlockedStamps.includes(id)) return false;
    this.progress.unlockedStamps.push(id);
    this.saveProgress();
    return true;
  }

  private openFinisherKanjiTracing(onDone: () => void): void {
    const modal = $('finisher-modal');
    const guide = $('finisher-kanji-guide');
    const label = $('finisher-kanji-label');
    const prog = $('finisher-progress-label');
    const canvas = $('finisher-canvas') as HTMLCanvasElement | null;
    const skipBtn = $('btn-finisher-skip');
    if (!modal || !canvas) {
      onDone();
      return;
    }

    const kanjiSet = ['勝', '火', '剣', '光', '力'];
    const target =
      this.studyLang === 'ja'
        ? kanjiSet[Math.floor(Math.random() * kanjiSet.length)]
        : Array.from(MULTILANG_BANKS[this.studyLang][0]?.speakText || getStudyLanguageMeta(this.studyLang).sampleChar)[0] ||
          getStudyLanguageMeta(this.studyLang).sampleChar;
    if (guide) guide.textContent = target;
    if (label) label.textContent = target;

    const ctx = canvas.getContext('2d');
    if (!ctx) {
      onDone();
      return;
    }
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    modal.style.display = 'flex';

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
      modal.style.display = 'none';
      if (this.battle && !this.matchEnded && this.screen === 'BATTLE') {
        onDone();
      }
    };

    const getPos = (e: PointerEvent) => {
      const r = canvas.getBoundingClientRect();
      const sx = canvas.width / Math.max(1, r.width);
      const sy = canvas.height / Math.max(1, r.height);
      return { x: (e.clientX - r.left) * sx, y: (e.clientY - r.top) * sy };
    };

    let lastPos = { x: 0, y: 0 };
    canvas.onpointerdown = e => {
      drawing = true;
      lastPos = getPos(e);
      ctx.strokeStyle = '#FF5C77';
      ctx.lineWidth = 14;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(lastPos.x, lastPos.y);
    };
    canvas.onpointermove = e => {
      if (!drawing || finished) return;
      const pos = getPos(e);
      ctx.lineTo(pos.x, pos.y);
      ctx.stroke();
      strokeLen += Math.hypot(pos.x - lastPos.x, pos.y - lastPos.y);
      lastPos = pos;
      const pct = Math.min(100, Math.round((strokeLen / 110) * 100));
      if (prog) prog.textContent = `Goresan Kanji (${pct}%)`;
      if (strokeLen >= 110) {
        this.audio.playSFX('quiz_correct');
        this.addBattleTimer(complete, 180);
      }
    };
    canvas.onpointerup = () => { drawing = false; };
    if (skipBtn) skipBtn.onclick = complete;
    safetyTimer = this.addBattleTimer(complete, 6500);
  }

  private showToast(msg: string, icon = '✨'): void {
    const el = $('toast');
    const msgEl = $('toast-msg');
    const icEl = $('toast-icon');
    if (!el || !msgEl || !icEl) return;
    msgEl.textContent = msg;
    icEl.textContent = icon;
    el.style.display = 'flex';
    window.setTimeout(() => {
      el.style.display = 'none';
    }, 2300);
  }

  // ---------------------------------------------------------------------------
  // Schatetsu Extra Modes: Susun Kalimat, Cocok Cepat & Catatan Salah
  // ---------------------------------------------------------------------------
  private openSSWRoleplay(scenarioIdx = 0): void {
    const scenarios = getRoleplayScenarios(this.studyLang);
    this.questModeState = {
      kind: 'ssw',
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
        selectedOpt: null,
      },
    };
    this.audio.playBGM('dojo');
    this.switchScreen('QUEST_GAME');
    this.renderQuestGame();
  }

  private openSentenceBuilder(): void {
    const jaBank = [
      { indo: 'Saya minum kopi.', answer: ['わたし', 'は', 'コーヒー', 'を', 'のみます'], tiles: ['わたし', 'は', 'コーヒー', 'を', 'のみます', 'が'], romaji: 'Watashi wa koohii o nomimasu.', exp: 'Partikel を (o) menandai objek dari kata kerja のみます (minum).', tts: 'わたしはコーヒーをのみます' },
      { indo: 'Saya pergi ke sekolah dengan kereta.', answer: ['でんしゃで', 'がっこうへ', 'いきます'], tiles: ['でんしゃで', 'がっこうへ', 'いきます', 'でんしゃに'], romaji: 'Densha de gakkou e ikimasu.', exp: 'で untuk alat transportasi, へ untuk arah tujuan.', tts: 'でんしゃでがっこうへいきます' },
      { indo: 'Bolehkah saya istirahat sebentar?', answer: ['すこし', 'やすんでも', 'いいですか'], tiles: ['すこし', 'やすんでも', 'いいですか', 'やすむ'], romaji: 'Sukoshi yasundemo ii desu ka.', exp: 'Bentuk-Te (やすんで) + もいいですか menyatakan izin dengan sopan.', tts: 'すこしやすんでもいいですか' },
      { indo: 'Saya pernah mendaki Gunung Fuji.', answer: ['ふじさんに', 'のぼった', 'ことが', 'あります'], tiles: ['ふじさんに', 'のぼった', 'ことが', 'あります', 'のぼる'], romaji: 'Fujisan ni nobotta koto ga arimasu.', exp: 'Kata kerja lampau + ことがあります menyatakan pengalaman.', tts: 'ふじさんにのぼったことがあります' },
      { indo: 'Karena demam, saya ingin beristirahat.', answer: ['ねつが', 'あるので', 'きょうは', 'やすみたいです'], tiles: ['ねつが', 'あるので', 'きょうは', 'やすみたいです', 'から'], romaji: 'Netsu ga aru node kyou wa yasumitai desu.', exp: 'ので menyatakan alasan sopan dan ～たい untuk keinginan.', tts: 'ねつがあるのできょうはやすみたいです' },
    ];
    let bank = jaBank;
    if (this.studyLang !== 'ja') {
      const ml = MULTILANG_BANKS[this.studyLang]
        .filter(e => e.example && !e.example.includes('__') && e.example.split(/\s+/).length >= 3 && e.example.split(/\s+/).length <= 8)
        .slice(0, 6);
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
            tts: e.example,
          };
        });
      }
    }
    const shuffle = <T,>(arr: T[]): T[] => [...arr].sort(() => Math.random() - 0.5);
    this.questModeState = {
      kind: 'builder',
      index: 0,
      score: 0,
      correct: 0,
      combo: 0,
      seconds: 0,
      timerId: null,
      sentences: shuffle(bank).map(item => ({
        ...item,
        shuffled: shuffle(item.tiles),
        picked: [],
        checked: false,
        isCorrect: false,
      })),
      matchCards: [],
      selectedMatchIdx: null,
      wrongMatchPair: [],
      totalPairs: 0,
      matchedPairs: 0,
      reviewItems: [],
      reviewAnswered: false,
      reviewLastCorrect: false,
      reviewSelected: -1,
    };
    this.audio.playBGM('dojo');
    this.switchScreen('QUEST_GAME');
    this.renderQuestGame();
  }

  private openSpeedMatch(): void {
    const cards: NonNullable<typeof this.questModeState>['matchCards'] = [];
    let pairCount = 6;
    if (this.studyLang !== 'ja') {
      const chosen = [...MULTILANG_BANKS[this.studyLang]].sort(() => Math.random() - 0.5).slice(0, 6);
      pairCount = chosen.length;
      chosen.forEach((v, idx) => {
        const meaning = pickMeaning(this.lang, v.meaning_id, v.meaning_en);
        cards.push({ pairId: idx, side: 'jp', text: v.prompt, sub: `${v.reading} • ${v.examTag}`, tts: v.speakText, matched: false });
        cards.push({ pairId: idx, side: 'id', text: meaning, sub: '', tts: v.speakText, matched: false });
      });
    } else {
      const levelMap: Record<CourseLevel, string[]> = {
        1: ['N5'],
        2: ['N4'],
        3: ['N3'],
        4: ['N2'],
        5: ['N1'],
      };
      const tiers = levelMap[this.selectedCourseLevel];
      const pool = this.data.vocabulary.filter(v => tiers.includes(v.jlpt));
      const chosen = [...(pool.length >= 6 ? pool : this.data.vocabulary)].sort(() => Math.random() - 0.5).slice(0, 6);
      pairCount = chosen.length;
      chosen.forEach((v, idx) => {
        const meaning = pickMeaning(this.lang, v.meaning_id, v.meaning_en);
        cards.push({ pairId: idx, side: 'jp', text: v.word, sub: `${v.reading} (${v.romaji})`, tts: v.word, matched: false });
        cards.push({ pairId: idx, side: 'id', text: meaning, sub: '', tts: v.word, matched: false });
      });
    }

    this.questModeState = {
      kind: 'match',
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
      reviewSelected: -1,
    };
    this.questModeState.timerId = window.setInterval(() => {
      if (!this.questModeState || this.screen !== 'QUEST_GAME') return;
      this.questModeState.seconds += 1;
      const el = $('quest-match-timer');
      if (el) {
        const m = String(Math.floor(this.questModeState.seconds / 60)).padStart(2, '0');
        const s = String(this.questModeState.seconds % 60).padStart(2, '0');
        el.textContent = `${m}:${s}`;
      }
    }, 1000);
    this.audio.playBGM('dojo');
    this.switchScreen('QUEST_GAME');
    this.renderQuestGame();
  }

  private openWeaknessDrill(): void {
    const mistakes = [...(this.progress.mistakes ?? [])];
    const pool: QuizQuestion[] = [...mistakes];
    const targetQuizTypes: QuizType[] = ['vocab_translate', 'kanji_read', 'grammar_fill', 'hiragana_read'];

    // Generate focused drill items to reach 6 rounds (combines mistakes + SM-2 weighted picks)
    let guard = 0;
    while (pool.length < 6 && guard < 18) {
      guard++;
      const qt = targetQuizTypes[pool.length % targetQuizTypes.length];
      const gen = this.quiz.generateQuestion(qt, this.selectedCourseLevel);
      if (!pool.some(existing => existing.sourceId === gen.sourceId)) {
        pool.push(gen);
      } else if (guard >= 12) {
        pool.push(gen);
      }
    }

    this.questModeState = {
      kind: 'review',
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
      reviewSelected: -1,
    };
    this.audio.playBGM('dojo');
    this.switchScreen('QUEST_GAME');
    this.renderQuestGame();
  }

  private openPronunciationStudio(): void {
    const meta = getStudyLanguageMeta(this.studyLang);
    const items: Array<{ text: string; reading: string; primary: string; secondary: string; locale: string }> = [];

    if (this.studyLang !== 'ja') {
      const bank = MULTILANG_BANKS[this.studyLang];
      for (const entry of bank.slice(0, 14)) {
        items.push({
          text: entry.speakText || entry.prompt,
          reading: entry.reading,
          primary: entry.meaning_id,
          secondary: entry.meaning_en,
          locale: meta.speechLang,
        });
      }
    } else {
      for (const v of this.data.vocabulary.slice(0, 14)) {
        items.push({
          text: v.word,
          reading: `${v.reading} (${v.romaji})`,
          primary: v.meaning_id,
          secondary: v.meaning_en,
          locale: meta.speechLang,
        });
      }
    }

    if (items.length === 0) return;

    this.questModeState = {
      kind: 'pronounce',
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
        rate: 1.0,
        micBusy: false,
        shadowFeedback: '',
        shadowScore: null,
      },
    };
    this.audio.playBGM('dojo');
    this.switchScreen('QUEST_GAME');
    this.renderQuestGame();
  }

  private openListeningDictation(): void {
    const qt: QuizType = 'vocab_translate';
    const deck: QuizQuestion[] = [];
    for (let i = 0; i < 6; i++) {
      deck.push(this.quiz.generateQuestion(qt, this.selectedCourseLevel));
    }

    this.questModeState = {
      kind: 'dictation',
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
        showSubsAfter: false,
      },
    };
    this.audio.playBGM('dojo');
    this.switchScreen('QUEST_GAME');
    this.renderQuestGame();

    const first = deck[0];
    if (first) {
      const locale = getStudyLanguageMeta(this.studyLang).speechLang;
      this.pronunciation.speak(first.speakText || first.prompt, locale, 0.95);
    }
  }

  private openMistakeReview(): void {
    const list = this.progress.mistakes ?? [];
    if (list.length === 0) {
      this.showToast('Bagus! Tidak ada catatan kesalahan saat ini.', '🎉');
      return;
    }
    this.questModeState = {
      kind: 'review',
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
      reviewSelected: -1,
    };
    this.audio.playBGM('dojo');
    this.switchScreen('QUEST_GAME');
    this.renderQuestGame();
  }

  private renderQuestGame(): void {
    const root = $('quest-game-root');
    const st = this.questModeState;
    if (!root || !st) return;

    if (st.kind === 'pronounce' && st.pronounce) {
      const pr = st.pronounce;
      const item = pr.items[pr.idx % pr.items.length];
      const meta = getStudyLanguageMeta(this.studyLang);
      const secMode = this.progress.settings.secondarySubLang || 'auto';
      root.innerHTML = `
        <div class="quest-topbar">
          <button type="button" class="btn-back" id="q-back-btn">${this.tr('hud.backLobby')}</button>
          <span class="lobby-badge-plum">🎙️ Audio Pronunciation Studio • ${meta.native} ${pr.idx + 1}/${pr.items.length}</span>
          <span class="lobby-badge-gold">Skor: ${st.score}</span>
        </div>
        <div class="pop-card quest-card" style="text-align:center;">
          <div style="font-size:0.78rem;color:var(--ink-soft);margin-bottom:8px;">Materi Aktif: <strong>${meta.native} (${meta.examStandard})</strong></div>
          <div style="padding:20px;background:var(--bg-subtle);border:2px solid var(--border);border-radius:16px;margin-bottom:14px;">
            <div class="font-jp" style="font-size:2.35rem;font-weight:900;">${item.text}</div>
            <div class="multi-subs-bar" style="margin-top:12px;">
              <span class="multi-sub-chip multi-sub-chip--phonetic">${item.reading}</span>
              <span class="multi-sub-chip multi-sub-chip--primary">ID: ${item.primary}</span>
              ${secMode !== 'none' && item.secondary && item.secondary !== item.primary ? `<span class="multi-sub-chip multi-sub-chip--secondary">EN: ${item.secondary}</span>` : ''}
            </div>
          </div>
          <div style="display:flex;gap:8px;justify-content:center;flex-wrap:wrap;margin-bottom:14px;">
            <button type="button" class="pop-btn" style="padding:10px 16px;background:var(--coral);color:#fff;font-weight:700;" id="q-pr-speak">🔊 Putar 1.0x</button>
            <button type="button" class="pop-btn" style="padding:10px 16px;background:var(--gold-soft);font-weight:700;" id="q-pr-slow">🐢 Pelan 0.65x</button>
            <button type="button" class="pop-btn" style="padding:10px 16px;background:var(--mint-soft);font-weight:700;" id="q-pr-mic" ${pr.micBusy ? 'disabled' : ''}>${pr.micBusy ? '🎙️ Mendengarkan...' : '🎙️ Latih Bicara (Shadowing)'}</button>
          </div>
          ${
            pr.shadowFeedback
              ? `<div style="padding:12px;border-radius:12px;border:2px solid var(--border);background:${(pr.shadowScore ?? 0) >= 65 ? 'var(--mint-soft)' : 'var(--bg-subtle)'};margin-bottom:14px;font-weight:700;font-size:0.86rem;">
                  ${pr.shadowScore !== null ? `<span class="pronounce-wave" style="margin-right:8px;"><span></span><span></span><span></span><span></span></span> (${pr.shadowScore}%) ` : ''}${pr.shadowFeedback}
                </div>`
              : ''
          }
          <div style="display:flex;justify-content:space-between;gap:10px;">
            <button type="button" class="pop-btn" style="padding:9px 16px;background:var(--bg-subtle);font-weight:700;" id="q-pr-prev">← Sebelumnya</button>
            <button type="button" class="pop-btn" style="padding:9px 18px;background:var(--ink-primary);color:var(--bg-canvas);font-weight:700;" id="q-pr-next">Kata Berikutnya →</button>
          </div>
        </div>`;
      $('q-back-btn')?.addEventListener('click', () => this.switchScreen('TITLE'));
      $('q-pr-speak')?.addEventListener('click', () => {
        this.pronunciation.speak(item.text, item.locale, 1.0, item.reading);
        this.addXp(4);
      });
      $('q-pr-slow')?.addEventListener('click', () => {
        this.pronunciation.speakSlowClear(item.text, item.locale, item.reading);
        this.addXp(4);
      });
      $('q-pr-mic')?.addEventListener('click', async () => {
        pr.micBusy = true;
        pr.shadowFeedback = 'Ucapkan sekarang dengan jelas ke mikrofon...';
        this.renderQuestGame();
        const res = await this.pronunciation.runShadowingCheck(item.text, item.locale);
        pr.micBusy = false;
        pr.shadowScore = res.score;
        pr.shadowFeedback = res.supported
          ? `${res.feedback} "${res.transcript || '-'}"`
          : res.feedback;
        if (res.score >= 65) {
          st.score += 120;
          st.correct += 1;
          this.addXp(20);
          this.audio.playSFX('quiz_correct');
        } else {
          this.audio.playSFX('select');
        }
        this.renderQuestGame();
      });
      $('q-pr-prev')?.addEventListener('click', () => {
        pr.idx = (pr.idx - 1 + pr.items.length) % pr.items.length;
        pr.shadowFeedback = '';
        pr.shadowScore = null;
        this.renderQuestGame();
      });
      $('q-pr-next')?.addEventListener('click', () => {
        pr.idx = (pr.idx + 1) % pr.items.length;
        pr.shadowFeedback = '';
        pr.shadowScore = null;
        this.renderQuestGame();
      });
      return;
    }

    if (st.kind === 'dictation' && st.dictation) {
      const dc = st.dictation;
      if (st.index >= dc.items.length) {
        this.renderQuestSummary(
          '🎧 Listening Dictation Selesai!',
          `Kamu mengenali ${st.correct} dari ${dc.items.length} rekaman audio dengan tepat!`,
          st.score,
        );
        return;
      }
      const dq = dc.items[st.index];
      const locale = getStudyLanguageMeta(this.studyLang).speechLang;
      const subs = this.quiz.getQuestionSubtitles(dq, false);
      root.innerHTML = `
        <div class="quest-topbar">
          <button type="button" class="btn-back" id="q-back-btn">${this.tr('hud.backLobby')}</button>
          <span class="lobby-badge-plum">🎧 Dictation ${st.index + 1} / ${dc.items.length}</span>
          <span class="lobby-badge-gold">Skor: ${st.score}</span>
        </div>
        <div class="pop-card quest-card">
          <div style="text-align:center;padding:18px;background:var(--bg-subtle);border:2px solid var(--border);border-radius:16px;margin-bottom:14px;">
            <div style="font-size:0.82rem;color:var(--ink-soft);font-weight:700;margin-bottom:10px;">Dengarkan audio lalu pilih arti / pasangan yang paling tepat!</div>
            <div style="display:flex;gap:8px;justify-content:center;flex-wrap:wrap;">
              <button type="button" class="pop-btn" style="padding:10px 18px;background:var(--coral);color:#fff;font-weight:700;" id="q-dc-play">🔊 Putar Audio (1.0x)</button>
              <button type="button" class="pop-btn" style="padding:10px 14px;background:var(--gold-soft);font-weight:700;" id="q-dc-slow">🐢 Pelan 0.65x</button>
              <button type="button" class="pop-btn" style="padding:10px 14px;background:var(--bg-surface);font-weight:700;" id="q-dc-subs">💬 ${dc.answered || dc.showSubsAfter ? 'Multi-Subs ON' : 'Intip Multi-Subs'}</button>
            </div>
            ${
              dc.answered || dc.showSubsAfter
                ? `<div class="multi-subs-bar" id="q-dc-subs-bar" style="margin-top:12px;"></div>`
                : `<div style="font-size:0.78rem;color:var(--ink-muted);margin-top:10px;">(Teks disamarkan agar telinga terlatih — tekan "Intip Multi-Subs" jika butuh subtitle paralel)</div>`
            }
          </div>
          <div style="display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px;">
            ${dq.answers.map((ans, idx) => {
              const bg = dc.answered
                ? idx === dq.correctIndex
                  ? 'var(--mint-soft)'
                  : idx === dc.selected
                    ? 'var(--coral-soft)'
                    : 'var(--bg-subtle)'
                : 'var(--bg-surface)';
              return `<button type="button" class="pop-btn" style="padding:12px;text-align:left;background:${bg};font-weight:700;" data-dc-opt="${idx}" ${dc.answered ? 'disabled' : ''}>${ans}</button>`;
            }).join('')}
          </div>
          ${
            dc.answered
              ? `<div style="margin-top:14px;display:flex;justify-content:space-between;align-items:center;gap:10px;">
                  <div style="font-size:0.82rem;color:var(--ink-soft);">${dq.explanation}</div>
                  <button type="button" class="pop-btn" style="padding:9px 18px;background:var(--coral);color:#fff;font-weight:700;" id="q-dc-next">${st.index + 1 >= dc.items.length ? 'Lihat Hasil →' : 'Soal Berikutnya →'}</button>
                </div>`
              : ''
          }
        </div>`;

      if (dc.answered || dc.showSubsAfter) {
        this.renderMultiSubsBar($('q-dc-subs-bar'), subs, false);
      }

      $('q-back-btn')?.addEventListener('click', () => this.switchScreen('TITLE'));
      $('q-dc-play')?.addEventListener('click', () => this.pronunciation.speak(dq.speakText || dq.prompt, locale, 1.0));
      $('q-dc-slow')?.addEventListener('click', () => this.pronunciation.speakSlowClear(dq.speakText || dq.prompt, locale));
      $('q-dc-subs')?.addEventListener('click', () => {
        dc.showSubsAfter = !dc.showSubsAfter;
        this.renderQuestGame();
      });
      root.querySelectorAll<HTMLElement>('[data-dc-opt]').forEach(btn => {
        btn.addEventListener('click', () => {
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
            this.audio.playSFX('quiz_correct');
          } else {
            st.combo = 0;
            this.audio.playSFX('quiz_wrong');
          }
          this.renderQuestGame();
        });
      });
      $('q-dc-next')?.addEventListener('click', () => {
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

    if (st.kind === 'ssw' && st.ssw) {
      const ssw = st.ssw;
      const scenarios = getRoleplayScenarios(this.studyLang);
      const sc = scenarios[ssw.scenarioIdx % scenarios.length];
      const speechLocale = getStudyLanguageMeta(this.studyLang).speechLang;
      const meterLabel = this.studyLang === 'ja' ? '🙇 Politeness Meter (Keigo)' : '💬 Politeness & Fluency Meter';
      if (ssw.stepIdx >= sc.steps.length) {
        this.renderQuestSummary(
          `🗣️ Roleplay: ${sc.title}`,
          `${meterLabel}: ${ssw.keigo}% — ${ssw.keigo >= 80 ? 'Sangat Profesional & Natural!' : 'Terus latih ungkapan sopan!'}`,
          st.score + ssw.keigo * 3,
        );
        return;
      }
      const step = sc.steps[ssw.stepIdx];
      const chosen = ssw.selectedOpt !== null ? step.options[ssw.selectedOpt] : null;
      root.innerHTML = `
        <div class="quest-topbar">
          <button type="button" class="btn-back" id="q-back-btn">${this.tr('hud.backLobby')}</button>
          <span class="lobby-badge-plum">${sc.badge} • Tahap ${ssw.stepIdx + 1}/${sc.steps.length}</span>
          <span class="lobby-badge-gold">Skor: ${st.score}</span>
        </div>
        <div class="ssw-scenario-tabs">
          ${scenarios.map((s, i) => `<button type="button" class="dojo-mode-pill ${i === ssw.scenarioIdx ? 'active' : ''}" data-ssw-sc="${i}">${s.badge}</button>`).join('')}
        </div>
        <div class="pop-card quest-card">
          <div style="font-size:0.78rem;color:var(--ink-soft);margin-bottom:8px;">📍 ${sc.setting}</div>
          <div class="ssw-meter-wrap">
            <span style="font-size:0.75rem;font-weight:800;">${meterLabel}</span>
            <div class="ssw-meter-bar"><div class="ssw-meter-fill" style="width:${Math.max(0, Math.min(100, ssw.keigo))}%"></div></div>
            <strong style="font-size:0.82rem;">${ssw.keigo}%</strong>
          </div>
          <div class="ssw-dialogue-box">
            <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px;">
              <strong style="font-size:0.82rem;">${step.speakerName}</strong>
              <button type="button" class="quick-pill-btn" id="q-ssw-speak">🔊 Dengar Dialog</button>
            </div>
            <div class="font-jp" style="font-size:1.18rem;font-weight:800;">${step.jp}</div>
            ${this.progress.settings.showRomaji ? `<div style="font-size:0.78rem;color:var(--ink-soft);margin-top:3px;">${step.romaji}</div>` : ''}
            <div style="font-size:0.84rem;margin-top:4px;">"${step.id}"</div>
          </div>
          <div style="display:flex;flex-direction:column;gap:8px;">
            ${step.options.map((opt, idx) => `
              <button type="button" class="ssw-option-btn" data-ssw-opt="${idx}" ${chosen ? 'disabled' : ''} style="${chosen && ssw.selectedOpt === idx ? 'background:var(--gold-soft);' : ''}">
                <span style="font-size:0.68rem;font-weight:800;color:var(--coral);">${opt.label}</span>
                <span class="font-jp" style="font-weight:800;font-size:0.98rem;">${opt.jp}</span>
                ${this.progress.settings.showRomaji ? `<span style="font-size:0.74rem;color:var(--ink-soft);">${opt.romaji}</span>` : ''}
              </button>`).join('')}
          </div>
          ${
            chosen
              ? `<div style="margin-top:12px;padding:12px;border-radius:14px;border:2px solid var(--border);background:${chosen.keigoDelta > 0 ? 'var(--mint-soft)' : 'var(--coral-soft)'};">
                  <div style="font-weight:800;font-size:0.84rem;">${chosen.keigoDelta >= 0 ? `+${chosen.keigoDelta}% Score` : `${chosen.keigoDelta}% Score`} — ${chosen.feedback}</div>
                  <div class="font-jp" style="margin-top:6px;font-weight:700;">💬 ${step.speakerName}: ${chosen.replySpeakerB.jp}</div>
                  <div style="font-size:0.78rem;color:var(--ink-soft);">"${chosen.replySpeakerB.id}"</div>
                  <div style="text-align:right;margin-top:8px;">
                    <button type="button" class="pop-btn" style="padding:8px 16px;background:var(--coral);color:#fff;font-weight:700;" id="q-ssw-next">${ssw.stepIdx + 1 >= sc.steps.length ? 'Selesai & Nilai →' : 'Lanjut Dialog →'}</button>
                  </div>
                </div>`
              : ''
          }
        </div>`;

      $('q-back-btn')?.addEventListener('click', () => this.switchScreen('TITLE'));
      $('q-ssw-speak')?.addEventListener('click', () => {
        if (this.studyLang === 'ja') {
          this.quiz.speakDialog([{ speaker: step.speaker, text: step.jp }], 0.92);
        } else {
          this.pronunciation.speak(step.jp, speechLocale, 0.95);
        }
      });
      root.querySelectorAll<HTMLElement>('[data-ssw-sc]').forEach(btn => {
        btn.addEventListener('click', () => {
          this.openSSWRoleplay(Number(btn.dataset.sswSc || 0));
        });
      });
      root.querySelectorAll<HTMLElement>('[data-ssw-opt]').forEach(btn => {
        btn.addEventListener('click', () => {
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
            this.audio.playSFX('quiz_correct');
          } else if (opt.keigoDelta > 0) {
            st.score += 80;
            this.addXp(15);
            this.audio.playSFX('keycap_thock');
          } else {
            this.audio.playSFX('quiz_wrong');
          }
          if (this.studyLang === 'ja') {
            this.quiz.speakDialog([
              { speaker: step.speaker === 'A' ? 'B' : 'A', text: opt.jp },
              { speaker: step.speaker, text: opt.replySpeakerB.jp },
            ], 0.92);
          } else {
            this.pronunciation.speak(opt.replySpeakerB.jp, speechLocale, 0.95);
          }
          this.renderQuestGame();
        });
      });
      $('q-ssw-next')?.addEventListener('click', () => {
        ssw.stepIdx += 1;
        ssw.selectedOpt = null;
        this.renderQuestGame();
      });
      return;
    }

    if (st.kind === 'builder') {
      if (st.index >= st.sentences.length) {
        this.renderQuestSummary('🧩 Susun Kalimat Selesai!', `Berhasil menyusun ${st.correct} dari ${st.sentences.length} kalimat.`, st.score);
        return;
      }
      const q = st.sentences[st.index];
      const showRomaji = this.progress.settings.showRomaji;
      root.innerHTML = `
        <div class="quest-topbar">
          <button type="button" class="btn-back" id="q-back-btn">${this.tr('hud.backLobby')}</button>
          <span class="lobby-badge-plum">Kalimat ${st.index + 1} / ${st.sentences.length}</span>
          <span class="lobby-badge-gold">Skor: ${st.score}</span>
        </div>
        <div class="pop-card quest-card">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:8px;">
            <span style="font-size:0.78rem;color:var(--ink-soft);font-weight:700;">Susun kalimat Bahasa Jepang untuk arti:</span>
            <button type="button" class="quick-pill-btn" id="q-speak-btn">🔊 Dengar</button>
          </div>
          <h2 style="margin:0 0 8px;font-size:1.35rem;font-weight:700;">"${q.indo}"</h2>
          <div class="quest-tile-zone" id="q-picked-zone">
            ${q.picked.length === 0 ? '<span style="color:var(--ink-muted);font-size:0.85rem;">Klik blok kata di bawah untuk menyusun kalimat...</span>' : ''}
            ${q.picked.map((tileIdx, pos) => `<button type="button" class="quest-tile quest-tile--picked" data-unpick="${pos}" ${q.checked ? 'disabled' : ''}>${q.shuffled[tileIdx]}</button>`).join('')}
          </div>
          <div style="display:flex;flex-wrap:wrap;gap:8px;margin-bottom:16px;">
            ${q.shuffled.map((w, idx) => `<button type="button" class="quest-tile" data-pick="${idx}" ${q.checked || q.picked.includes(idx) ? 'disabled' : ''}>${w}</button>`).join('')}
          </div>
          ${
            !q.checked
              ? `<div style="display:flex;justify-content:space-between;gap:10px;">
                  <button type="button" class="pop-btn" style="padding:9px 14px;background:var(--bg-subtle);font-weight:700;" id="q-clear-btn">Ulangi</button>
                  <button type="button" class="pop-btn" style="padding:9px 18px;background:var(--coral);color:#fff;font-weight:700;" id="q-check-btn" ${q.picked.length === 0 ? 'disabled' : ''}>Periksa Kalimat</button>
                </div>`
              : `<div style="padding:14px;border-radius:14px;border:2px solid var(--border);background:${q.isCorrect ? 'var(--mint-soft)' : 'var(--coral-soft)'};">
                  <div style="font-weight:700;margin-bottom:4px;">${q.isCorrect ? '✅ Susunan Sempurna!' : '❌ Belum Tepat'}</div>
                  <div class="font-jp" style="font-size:1.05rem;font-weight:800;">${q.answer.join(' ')}</div>
                  ${showRomaji ? `<div style="font-size:0.78rem;color:var(--ink-soft);margin-top:2px;">${q.romaji}</div>` : ''}
                  <div style="font-size:0.82rem;margin-top:6px;">${q.exp}</div>
                  <div style="text-align:right;margin-top:10px;">
                    <button type="button" class="pop-btn" style="padding:8px 16px;background:var(--coral);color:#fff;font-weight:700;" id="q-next-btn">${st.index + 1 >= st.sentences.length ? 'Lihat Hasil →' : 'Kalimat Berikutnya →'}</button>
                  </div>
                </div>`
          }
        </div>`;
      $('q-back-btn')?.addEventListener('click', () => this.switchScreen('TITLE'));
      $('q-speak-btn')?.addEventListener('click', () => this.quiz.speakJapanese(q.tts));
      $('q-clear-btn')?.addEventListener('click', () => { q.picked = []; this.renderQuestGame(); });
      $('q-check-btn')?.addEventListener('click', () => {
        q.checked = true;
        q.isCorrect = q.picked.map(i => q.shuffled[i]).join('') === q.answer.join('');
        if (q.isCorrect) {
          st.correct += 1;
          st.score += 150;
          this.addXp(25);
          this.audio.playSFX('quiz_correct');
          this.quiz.speakJapanese(q.tts);
        } else {
          this.audio.playSFX('quiz_wrong');
        }
        this.renderQuestGame();
      });
      $('q-next-btn')?.addEventListener('click', () => { st.index += 1; this.renderQuestGame(); });
      root.querySelectorAll<HTMLElement>('[data-pick]').forEach(el => {
        el.addEventListener('click', () => {
          const i = Number(el.dataset.pick);
          if (!q.picked.includes(i)) q.picked.push(i);
          this.renderQuestGame();
        });
      });
      root.querySelectorAll<HTMLElement>('[data-unpick]').forEach(el => {
        el.addEventListener('click', () => {
          const pos = Number(el.dataset.unpick);
          q.picked.splice(pos, 1);
          this.renderQuestGame();
        });
      });
      return;
    }

    if (st.kind === 'match') {
      if (st.matchedPairs >= st.totalPairs) {
        if (st.timerId != null) { window.clearInterval(st.timerId); st.timerId = null; }
        const bonus = Math.max(0, 300 - st.seconds * 5);
        this.renderQuestSummary('⚡ Cocok Cepat Selesai!', `Semua ${st.totalPairs} pasangan cocok dalam ${st.seconds} detik!`, st.score + bonus);
        return;
      }
      const m = String(Math.floor(st.seconds / 60)).padStart(2, '0');
      const s = String(st.seconds % 60).padStart(2, '0');
      root.innerHTML = `
        <div class="quest-topbar">
          <button type="button" class="btn-back" id="q-back-btn">${this.tr('hud.backLobby')}</button>
          <span class="lobby-badge-gold">⏱️ <span id="quest-match-timer">${m}:${s}</span> • ${st.matchedPairs}/${st.totalPairs}</span>
          <span class="lobby-badge-mint">Skor: ${st.score}</span>
        </div>
        <div class="pop-card quest-card">
          <div class="quest-match-grid">
            ${st.matchCards.map((c, idx) => {
              const cls = c.matched
                ? 'is-matched'
                : st.wrongMatchPair.includes(idx)
                  ? 'is-wrong'
                  : st.selectedMatchIdx === idx
                    ? 'is-selected'
                    : '';
              return `<button type="button" class="quest-match-card ${cls}" data-mcard="${idx}">
                <span class="${c.side === 'jp' ? 'font-jp' : ''}" style="font-weight:700;font-size:${c.side === 'jp' ? '1.15rem' : '0.82rem'};">${c.text}</span>
                ${c.side === 'jp' && this.progress.settings.showRomaji && c.sub ? `<span style="font-size:0.7rem;opacity:0.8;margin-top:3px;">${c.sub}</span>` : ''}
              </button>`;
            }).join('')}
          </div>
        </div>`;
      $('q-back-btn')?.addEventListener('click', () => this.switchScreen('TITLE'));
      root.querySelectorAll<HTMLElement>('[data-mcard]').forEach(btn => {
        btn.addEventListener('click', () => {
          const idx = Number(btn.dataset.mcard);
          const card = st.matchCards[idx];
          if (!card || card.matched || st.wrongMatchPair.length > 0) return;
          if (card.side === 'jp') this.quiz.speakJapanese(card.tts);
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
            this.audio.playSFX('quiz_correct');
            this.renderQuestGame();
          } else {
            st.combo = 0;
            st.wrongMatchPair = [st.selectedMatchIdx, idx];
            st.selectedMatchIdx = null;
            this.audio.playSFX('quiz_wrong');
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

    // Mistake Review Mode
    if (st.index >= st.reviewItems.length) {
      this.renderQuestSummary('📖 Latihan Catatan Salah Selesai!', `Berhasil memperbaiki ${st.correct} dari ${st.reviewItems.length} soal.`, st.score);
      return;
    }
    const rq = st.reviewItems[st.index];
    root.innerHTML = `
      <div class="quest-topbar">
        <button type="button" class="btn-back" id="q-back-btn">${this.tr('hud.backLobby')}</button>
        <span class="lobby-badge-plum">Catatan Salah ${st.index + 1} / ${st.reviewItems.length}</span>
        <span class="lobby-badge-gold">Skor: ${st.score}</span>
      </div>
      <div class="pop-card quest-card">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px;">
          <span class="lobby-badge-subtle">${rq.category.toUpperCase()}</span>
          <button type="button" class="quick-pill-btn" id="q-rev-speak">🔊 Dengar</button>
        </div>
        <div style="text-align:center;padding:18px;background:var(--bg-subtle);border:2px solid var(--border);border-radius:16px;margin-bottom:16px;">
          <div class="font-jp" style="font-size:2.1rem;font-weight:800;">${rq.prompt}</div>
          <div style="font-size:0.85rem;color:var(--ink-soft);margin-top:4px;">${rq.promptSub || ''}</div>
        </div>
        <div style="display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px;">
          ${rq.answers.map((ans, idx) => {
            const bg = st.reviewAnswered
              ? idx === rq.correctIndex
                ? 'var(--mint-soft)'
                : idx === st.reviewSelected
                  ? 'var(--coral-soft)'
                  : 'var(--bg-subtle)'
              : 'var(--bg-surface)';
            return `<button type="button" class="pop-btn" style="padding:12px;text-align:left;background:${bg};font-weight:700;" data-rev="${idx}" ${st.reviewAnswered ? 'disabled' : ''}>${ans}</button>`;
          }).join('')}
        </div>
        ${
          st.reviewAnswered
            ? `<div style="margin-top:14px;text-align:right;">
                <button type="button" class="pop-btn" style="padding:9px 18px;background:var(--coral);color:#fff;font-weight:700;" id="q-rev-next">${st.index + 1 >= st.reviewItems.length ? 'Lihat Hasil →' : 'Soal Berikutnya →'}</button>
              </div>`
            : ''
        }
      </div>`;
    $('q-back-btn')?.addEventListener('click', () => this.switchScreen('TITLE'));
    $('q-rev-speak')?.addEventListener('click', () => this.quiz.speakJapanese(rq.speakText || rq.prompt));
    root.querySelectorAll<HTMLElement>('[data-rev]').forEach(btn => {
      btn.addEventListener('click', () => {
        if (st.reviewAnswered) return;
        const pick = Number(btn.dataset.rev);
        st.reviewAnswered = true;
        st.reviewSelected = pick;
        st.reviewLastCorrect = pick === rq.correctIndex;
        if (st.reviewLastCorrect) {
          st.correct += 1;
          st.score += 120;
          this.addXp(20);
          this.audio.playSFX('quiz_correct');
          this.progress.mistakes = (this.progress.mistakes || []).filter(m => m.id !== rq.id);
          this.saveProgress();
          this.updateQuestHeaderUI();
        } else {
          this.audio.playSFX('quiz_wrong');
        }
        this.renderQuestGame();
      });
    });
    $('q-rev-next')?.addEventListener('click', () => {
      st.index += 1;
      st.reviewAnswered = false;
      st.reviewSelected = -1;
      this.renderQuestGame();
    });
  }

  private renderQuestSummary(title: string, sub: string, score: number): void {
    const root = $('quest-game-root');
    if (!root) return;
    this.audio.playSFX('victory_fanfare');
    root.innerHTML = `
      <div class="pop-card quest-card" style="text-align:center;">
        <div style="font-size:2.6rem;margin-bottom:8px;">🏆</div>
        <h2 style="margin:0;font-size:1.75rem;font-weight:700;">${title}</h2>
        <p style="color:var(--ink-soft);margin:8px 0 18px;">${sub}</p>
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:12px;margin-bottom:20px;">
          <div style="padding:14px;border-radius:16px;border:2px solid var(--border);background:var(--bg-subtle);">
            <div style="font-size:0.75rem;color:var(--ink-soft);">Skor Akhir</div>
            <div style="font-size:1.6rem;font-weight:800;color:var(--coral);">${score}</div>
          </div>
          <div style="padding:14px;border-radius:16px;border:2px solid var(--border);background:var(--gold-soft);">
            <div style="font-size:0.75rem;color:var(--ink-soft);">Total XP</div>
            <div style="font-size:1.6rem;font-weight:800;">${this.progress.totalXp.toLocaleString('id-ID')}</div>
          </div>
        </div>
        <button type="button" class="pop-btn" style="padding:11px 22px;background:var(--coral);color:#fff;font-weight:700;" id="q-sum-back">Kembali ke Lobby</button>
      </div>`;
    $('q-sum-back')?.addEventListener('click', () => this.switchScreen('TITLE'));
  }
}

window.addEventListener('DOMContentLoaded', () => {
  const game = new SchatetsuGame();
  game.init().catch(err => console.error('Schatetsu init error:', err));
});
