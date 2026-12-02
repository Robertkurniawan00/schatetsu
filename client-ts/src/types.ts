// ============================================================================
// SCHATETSU — Type Definitions
// ============================================================================

// ---------------------------------------------------------------------------
// Game State Machine
// ---------------------------------------------------------------------------
export type GameScreen =
  | 'GATE'
  | 'LANG_SELECT'
  | 'TITLE'
  | 'CHARACTER_SELECT'
  | 'LIBRARY'
  | 'GLOSSARY'
  | 'JLPT'
  | 'CAMPAIGN'
  | 'BATTLE'
  | 'QUIZ'
  | 'QUEST_GAME'
  | 'VICTORY'
  | 'DOJO'
  | 'PROGRESS'
  | 'SETTINGS'
  | 'PAUSE';

export type CourseLevel = 1 | 2 | 3 | 4 | 5;
export type JLPTTier = 'N5' | 'N4' | 'N3' | 'N2' | 'N1';
export type JLPTGameMode = 'gauntlet' | 'blitz' | 'survival';

type BattlePhase =
  | 'INTRO'
  | 'PLAYER_TURN'
  | 'SKILL_SELECT'
  | 'QUIZ_ACTIVE'
  | 'PLAYER_ATTACK'
  | 'PLAYER_MISS'
  | 'CPU_TURN'
  | 'CPU_ATTACK'
  | 'CHECK_KO'
  | 'ROUND_END';

// ---------------------------------------------------------------------------
// Data — Hiragana / Katakana
// ---------------------------------------------------------------------------
interface KanaEntry {
  char: string;
  romaji: string;
  row: string;
  type: 'basic' | 'dakuten' | 'handakuten' | 'yoon';
  level: number;
  mnemonic?: string;
}

// ---------------------------------------------------------------------------
// Data — Vocabulary
// ---------------------------------------------------------------------------
export interface VocabEntry {
  word: string;
  reading: string;
  romaji: string;
  meaning_en: string;
  meaning_id: string;
  type: 'noun' | 'verb' | 'adjective' | 'adverb' | 'particle' | 'expression';
  jlpt: 'N5' | 'N4' | 'N3' | 'N2' | 'N1';
  level: number;
  example?: string;
  example_en?: string;
  example_id?: string;
  category: string;
}

// ---------------------------------------------------------------------------
// Data — Kanji
// ---------------------------------------------------------------------------
export interface KanjiEntry {
  kanji: string;
  onyomi: string;
  kunyomi: string;
  meaning: string;
  meaning_id: string;
  strokes: number;
  level: number;
  jlpt: 'N5' | 'N4' | 'N3' | 'N2' | 'N1';
  radicals?: string[];
  words?: string[];
  element: ElementType;
}

// ---------------------------------------------------------------------------
// Data — Grammar
// ---------------------------------------------------------------------------
export interface GrammarEntry {
  pattern: string;
  meaning: string;
  meaning_id: string;
  level: number;
  jlpt: 'N5' | 'N4' | 'N3' | 'N2' | 'N1';
  example: string;
  example_reading: string;
  example_en: string;
}

// ---------------------------------------------------------------------------
// Data — Textbooks (Minna no Nihongo, Genki, Marugoto, Tobira, etc.)
// ---------------------------------------------------------------------------
export interface TextbookItem {
  prompt: string;
  reading: string;
  question: string;
  answer: string;
  distractors: string[];
  type: 'vocab' | 'grammar' | 'kanji';
  note: string;
}

interface TextbookChapter {
  chapter: number;
  title: string;
  title_jp: string;
  summary_id: string;
  items: TextbookItem[];
}

export interface TextbookData {
  id: string;
  title: string;
  title_jp: string;
  level: CourseLevel;
  level_label: string;
  jlpt: string;
  color: string;
  description_id: string;
  chapters: TextbookChapter[];
}

// ---------------------------------------------------------------------------
// Data — JLPT Level Games (N5 -> N1)
// ---------------------------------------------------------------------------
type JLPTSectionType =
  | 'kanji'
  | 'vocab'
  | 'grammar'
  | 'reading'
  | 'listening'
  | 'moji_goi'
  | 'bunpo'
  | 'dokkai'
  | 'choukai';

interface JLPTQuestionItem {
  section: JLPTSectionType;
  prompt: string;
  reading?: string;
  question: string;
  answer: string;
  distractors: string[];
  note: string;
  subType?: string;
  passage?: string;
  audioText?: string;
  pembahasan?: string;
}

export interface JLPTLevelData {
  tier: JLPTTier;
  order: number;
  title: string;
  title_jp: string;
  rank_title: string;
  color: string;
  time_limit: number;
  boss_id: number;
  boss_hp: number;
  cpu_mult: number;
  description?: string;
  description_id: string;
  questions: JLPTQuestionItem[];
}

export interface AuthSession {
  token: string;
  userId: string;
  username: string;
}

export interface JLPTRecord {
  passed: boolean;
  bestScore: number;
  bestAccuracy: number;
  bestStreak: number;
}

// ---------------------------------------------------------------------------
// Data — 45-Level Campaign ("45 Levels To Go")
// ---------------------------------------------------------------------------
export interface CampaignLevelData {
  level: number;
  arc: number;
  arc_name: string;
  arc_name_jp: string;
  title: string;
  title_jp: string;
  jlpt: JLPTTier;
  stage_idx: number;
  boss_id: number;
  boss_name: string;
  boss_name_jp: string;
  boss_element: ElementType;
  boss_hp: number;
  cpu_mult: number;
  time_limit: number;
  quiz_focus: string;
  xp_reward: number;
}

// ---------------------------------------------------------------------------
// Elements
// ---------------------------------------------------------------------------
export type ElementType =
  | 'fire'
  | 'water'
  | 'earth'
  | 'wind'
  | 'lightning'
  | 'ice'
  | 'dark'
  | 'light';

export const ELEMENT_COLORS: Record<ElementType, string> = {
  fire: '#FF4500',
  water: '#1E90FF',
  earth: '#8B4513',
  wind: '#00FF7F',
  lightning: '#FFD700',
  ice: '#00CED1',
  dark: '#4B0082',
  light: '#FFF8DC',
};

export const ELEMENT_GLOW_COLORS: Record<ElementType, string> = {
  fire: '#FF6347',
  water: '#4FC3F7',
  earth: '#DEB887',
  wind: '#98FB98',
  lightning: '#FFFF00',
  ice: '#E0FFFF',
  dark: '#9370DB',
  light: '#FFFACD',
};

// ---------------------------------------------------------------------------
// Character / Fighter
// ---------------------------------------------------------------------------
type FighterStyle =
  | 'ninja'
  | 'samurai'
  | 'miko'
  | 'ronin'
  | 'monk'
  | 'scholar'
  | 'warrior'
  | 'onmyoji'
  | 'kunoichi'
  | 'bushi'
  | 'yamabushi';

type BodyType = 'athletic' | 'slim' | 'muscular' | 'petite' | 'average' | 'heavy';
type Gender = 'male' | 'female' | 'nonbinary';
export type SkillType = 'physical' | 'special' | 'defense' | 'ultimate' | 'move_advance' | 'move_retreat' | 'move_focus';
export type QuizType =
  | 'hiragana_read'
  | 'hiragana_write'
  | 'hiragana_combo'
  | 'hiragana_speed'
  | 'katakana_read'
  | 'katakana_write'
  | 'katakana_combo'
  | 'katakana_speed'
  | 'vocab_translate'
  | 'vocab_reading'
  | 'vocab_reverse'
  | 'vocab_fill'
  | 'kanji_read'
  | 'kanji_meaning'
  | 'kanji_write'
  | 'kanji_compound'
  | 'grammar_fill'
  | 'grammar_translate'
  | 'grammar_correct'
  | 'grammar_order';

export interface Skill {
  name: string;
  damage: number;
  type: SkillType;
  quiz_type: QuizType;
  kiCost?: number;
  cooldown?: number;
}

interface CharacterAppearance {
  hair: string;
  eyes: string;
  outfit: string;
  accent: string;
  style: FighterStyle;
  gender?: Gender;
  bodyType?: BodyType;
}

export interface CharacterData {
  id: number;
  name: string;
  name_jp: string;
  title: string;
  element: ElementType;
  hp: number;
  atk: number;
  def: number;
  spd: number;
  specialty: string;
  difficulty: 'beginner' | 'intermediate' | 'advanced' | 'expert' | 'master';
  description?: string;
  description_id: string;
  skills: Skill[];
  appearance: CharacterAppearance;
}

// ---------------------------------------------------------------------------
// Battle State
// ---------------------------------------------------------------------------
export interface FighterState {
  character: CharacterData;
  currentHp: number;
  maxHp: number;
  displayHp: number;       // for smooth HP bar animation
  ki: number;              // 0-100 spirit gauge for special & ultimate
  maxKi: number;
  skillCooldowns: number[]; // per-skill turn cooldowns [s0, s1, s2, s3]
  x: number;
  y: number;
  facing: 'left' | 'right';
  animState: AnimationState;
  animFrame: number;
  animTimer: number;
  auraIntensity: number;
  comboCount: number;
  isBlocking: boolean;
  statusEffects: StatusEffect[];
}

type AnimationState =
  | 'idle'
  | 'walk_forward'
  | 'walk_back'
  | 'attack_light'
  | 'attack_heavy'
  | 'attack_special'
  | 'attack_ultimate'
  | 'hurt'
  | 'block'
  | 'ko'
  | 'victory'
  | 'intro'
  | 'emote'
  | 'stunned'
  | 'telegraph';

export interface StatusEffect {
  type: 'burn' | 'freeze' | 'shock' | 'poison' | 'regen' | 'atk_up' | 'def_up';
  turnsLeft: number;
  value: number;
}

interface QuizResult {
  question: QuizQuestion;
  selectedIndex: number;
  correct: boolean;
  timeMs: number;
  damageMultiplier: number;
}

export interface BattleState {
  phase: BattlePhase;
  turnNumber: number;
  player: FighterState;
  cpu: FighterState;
  timer: number;
  maxTime: number;
  selectedSkill: Skill | null;
  quizResult: QuizResult | null;
  battleLog: BattleLogEntry[];
  comboCounter: number;
  roundNumber: number;
  maxRounds: number;
}

export interface BattleLogEntry {
  turn: number;
  actor: 'player' | 'cpu';
  action: string;
  damage: number;
  quizCorrect: boolean | null;
  timestamp: number;
  tag?: 'HIT' | 'CRIT' | 'ULT' | 'GUARD' | 'HEAL' | 'BUFF' | 'MOVE' | 'MISS';
  isCrit?: boolean;
}

// ---------------------------------------------------------------------------
// Quiz
// ---------------------------------------------------------------------------
export interface QuizSubtitles {
  native?: string;     // Native script / target phrase
  phonetic?: string;   // Kana / Romaji / Pinyin / IPA
  primary?: string;    // Active UI language translation
  secondary?: string;  // Companion multi-sub translation (e.g. EN + ID)
}

export interface QuizQuestion {
  id: string;
  type: QuizType;
  prompt: string;
  promptSub?: string;        // secondary text (e.g. reading hint)
  subtitles?: QuizSubtitles; // multi-subtitles tracks
  answers: string[];
  correctIndex: number;
  difficulty: number;
  category: string;
  sourceId: string;          // reference to data item
  audioHint?: boolean;       // audio listening mode prompt
  speakText?: string;        // Target phrase to pronounce
  explanation?: string;      // Bunpou / mnemonic note shown in explanation card
  exampleSentence?: string;  // Authentic example sentence
}

export interface QuizStats {
  questionId: string;
  timesSeen: number;
  timesCorrect: number;
  avgResponseMs: number;
  lastSeen: number;
  streak: number;            // consecutive correct
  easeFactor: number;        // spaced repetition weight
  nextReview: number;        // timestamp for next review
}

// ---------------------------------------------------------------------------
// Player Progress
// ---------------------------------------------------------------------------
export interface PlayerProgress {
  level: number;
  xp: number;
  xpToNext: number;
  totalXp: number;
  unlockedCharacters: number[];
  selectedCharacter: number;
  hiraganaProgress: CategoryProgress;
  katakanaProgress: CategoryProgress;
  vocabProgress: CategoryProgress;
  kanjiProgress: CategoryProgress;
  grammarProgress: CategoryProgress;
  battlesWon: number;
  battlesLost: number;
  totalQuizAnswered: number;
  totalQuizCorrect: number;
  longestStreak: number;
  currentStreak: number;
  quizStats: Record<string, QuizStats>;
  mistakes?: QuizQuestion[];
  lastPlayedDate?: string;
  dailyCount?: number;
  dailyStreak?: number;
  partnerId?: 'shiba' | 'tanuki' | 'maneki' | 'kitsune';
  unlockedStamps?: string[];
  bookmarks?: string[];
  achievements: Achievement[];
  settings: GameSettings;
}

interface CategoryProgress {
  total: number;
  mastered: number;
  learning: number;
  unseen: number;
  accuracy: number;
}

export interface Achievement {
  id: string;
  name: string;
  nameJp: string;
  description: string;
  unlockedAt: number | null;
  icon: string;
}

// ---------------------------------------------------------------------------
// Game Settings
// ---------------------------------------------------------------------------
export type AppLanguage = 'id' | 'en' | 'nl' | 'zh' | 'de';

export interface GameSettings {
  bgmVolume: number;
  sfxVolume: number;
  bgmMuted?: boolean;
  language: AppLanguage;
  studyLanguage?: string;
  showMultiSubs?: boolean;
  secondarySubLang?: AppLanguage | 'auto' | 'none';
  autoPronounce?: boolean;
  ttsRate?: number;
  autoAdvanceMs?: number;
  showKeyHints?: boolean;
  vfxLevel?: 'low' | 'normal' | 'high';
  difficulty: 'beginner' | 'intermediate' | 'hard' | 'ultra' | 'native';
  showRomaji: boolean;
  showFurigana?: boolean;
  showHints: boolean;
  screenShake: boolean;
  particleEffects: boolean;
  bloomEnabled?: boolean;
  quizTimeLimit: number;      // seconds (0 = adaptive per tier)
  fullscreen: boolean;
}

// ---------------------------------------------------------------------------
// Visual Effects
// ---------------------------------------------------------------------------
export interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  size: number;
  color: string;
  alpha: number;
  rotation: number;
  rotationSpeed: number;
  gravity: number;
  shape: 'circle' | 'square' | 'star' | 'spark' | 'ring';
}

export interface ScreenShake {
  intensity: number;
  duration: number;
  elapsed: number;
  offsetX: number;
  offsetY: number;
  decay: number;
}

export interface FlashEffect {
  color: string;
  alpha: number;
  duration: number;
  elapsed: number;
}

export interface FloatingText {
  text: string;
  x: number;
  y: number;
  vy: number;
  alpha: number;
  color: string;
  fontSize: number;
  life: number;
  maxLife: number;
}

// ---------------------------------------------------------------------------
// Audio
// ---------------------------------------------------------------------------
export type BGMTrack = 'title' | 'menu' | 'battle' | 'victory' | 'dojo';
export type SFXType =
  | 'hit_light'
  | 'hit_heavy'
  | 'hit_critical'
  | 'miss'
  | 'block'
  | 'quiz_correct'
  | 'quiz_wrong'
  | 'select'
  | 'confirm'
  | 'cancel'
  | 'victory_fanfare'
  | 'ko'
  | 'charge'
  | 'ultimate'
  | 'element_fire'
  | 'element_water'
  | 'element_lightning'
  | 'element_wind'
  | 'element_ice'
  | 'element_earth'
  | 'element_dark'
  | 'element_light'
  | 'countdown'
  | 'level_up'
  | 'keycap_thock';

// ---------------------------------------------------------------------------
// Dojo (Practice Mode)
// ---------------------------------------------------------------------------
export interface DojoState {
  category: 'hiragana' | 'katakana' | 'vocabulary' | 'kanji' | 'grammar' | 'radicals';
  currentQuestion: QuizQuestion | null;
  questionsAnswered: number;
  questionsCorrect: number;
  streak: number;
  bestStreak: number;
  sessionStartTime: number;
}

// ---------------------------------------------------------------------------
// Game Data (loaded from JSON)
// ---------------------------------------------------------------------------
export interface GameData {
  hiragana: KanaEntry[];
  katakana: KanaEntry[];
  vocabulary: VocabEntry[];
  kanji: KanjiEntry[];
  grammar: GrammarEntry[];
  characters: CharacterData[];
  textbooks: TextbookData[];
  jlptLevels: JLPTLevelData[];
  campaignLevels: CampaignLevelData[];
}
