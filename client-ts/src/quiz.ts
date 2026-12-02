// ============================================================================
// SCHATETSU — Polyglot Quiz & Spaced Repetition (SM-2) Engine
// Generates varied contextual quizzes across 5 tiers & tracks mastery
// ============================================================================

import { normalizeLanguage, pickMeaning } from './i18n';
import { getStudyLanguageMeta, MULTILANG_BANKS, StudyLanguage } from './multilang_bank';
import { PronunciationEngine } from './engines/pronunciation_engine';
import {
  CourseLevel,
  GameData,
  GrammarEntry,
  JLPTTier,
  KanjiEntry,
  PlayerProgress,
  QuizQuestion,
  QuizStats,
  QuizSubtitles,
  QuizType,
  TextbookItem,
  VocabEntry,
} from './types';

export class QuizEngine {
  private data: GameData;
  private progress: PlayerProgress;
  private recentKeys: string[] = [];
  private readonly maxRecent = 24;
  private formatCursor = 0;
  private studyLang: StudyLanguage = 'ja';
  private wasmSrsIntervalFn: ((prevDays: number, rep: number, easeX100: number, correct: number) => number) | null = null;
  private pronunciation?: PronunciationEngine;

  constructor(data: GameData, progress: PlayerProgress) {
    this.data = data;
    this.progress = progress;
  }

  setPronunciationEngine(engine: PronunciationEngine): void {
    this.pronunciation = engine;
  }

  private ensurePronunciation(): PronunciationEngine {
    if (!this.pronunciation) {
      this.pronunciation = new PronunciationEngine();
    }
    return this.pronunciation;
  }

  setWasmSrsIntervalFn(fn: (prevDays: number, rep: number, easeX100: number, correct: number) => number): void {
    this.wasmSrsIntervalFn = fn;
  }

  setStudyLanguage(lang: StudyLanguage): void {
    this.studyLang = lang;
  }

  getStudyLanguage(): StudyLanguage {
    return this.studyLang;
  }

  setProgress(progress: PlayerProgress): void {
    this.progress = progress;
  }

  /**
   * Speak text in active target language (or explicit locale override) using unified PronunciationEngine
   */
  speakJapanese(text: string, rate = 0.92, localeOverride?: string, fallbackPhonetic?: string): void {
    const targetLocale = localeOverride || getStudyLanguageMeta(this.studyLang).speechLang;
    this.ensurePronunciation().speak(text, targetLocale, rate, fallbackPhonetic);
  }

  /**
   * Speak alternating 2-speaker Japanese dialogue (Choukai & SSW Kaiwa)
   */
  speakDialog(lines: Array<{ speaker: 'A' | 'B'; text: string }>, rate = 0.92, locale = 'ja-JP'): void {
    this.ensurePronunciation().speakDialog(lines, rate, locale);
  }

  /**
   * Generate a battle question that automatically varies prompt style across turns
   * while staying aligned with the chosen skill domain.
   */
  generateVariedBattleQuestion(
    baseType: QuizType,
    difficultyNum = 1,
    jlptTier?: JLPTTier,
  ): QuizQuestion {
    if (this.studyLang !== 'ja') {
      return this.generateMultiLangQuestion(this.studyLang, baseType, difficultyNum, jlptTier);
    }
    this.formatCursor = (this.formatCursor + 1) % 12;

    // Ultra (4) & Native Level (5) blend authentic N2/N1 exam questions into combat rotations
    if (!jlptTier && difficultyNum >= 4 && this.formatCursor % 3 === 0) {
      const targetTier: JLPTTier = difficultyNum >= 5 ? 'N1' : 'N2';
      const examQ = this.generateJLPTQuestion(targetTier);
      if (examQ) return examQ;
    }

    if (baseType.startsWith('hiragana')) {
      const variants: QuizType[] = ['hiragana_read', 'hiragana_write', 'hiragana_speed', 'hiragana_combo'];
      return this.generateQuestion(variants[this.formatCursor % variants.length], difficultyNum);
    }
    if (baseType.startsWith('katakana')) {
      const variants: QuizType[] = ['katakana_read', 'katakana_write', 'katakana_speed', 'katakana_combo'];
      return this.generateQuestion(variants[this.formatCursor % variants.length], difficultyNum);
    }
    if (baseType.startsWith('kanji')) {
      const variants: QuizType[] = ['kanji_meaning', 'kanji_read', 'kanji_write', 'kanji_compound'];
      return this.generateQuestion(variants[this.formatCursor % variants.length], difficultyNum, jlptTier);
    }
    if (baseType.startsWith('grammar')) {
      const variants: QuizType[] = ['grammar_translate', 'grammar_fill', 'grammar_order'];
      return this.generateQuestion(variants[this.formatCursor % variants.length], difficultyNum, jlptTier);
    }
    const vocabVariants: QuizType[] = ['vocab_translate', 'vocab_reverse', 'vocab_reading', 'vocab_fill'];
    return this.generateQuestion(vocabVariants[this.formatCursor % vocabVariants.length], difficultyNum, jlptTier);
  }

  /**
   * Generate a Japanese question with 4 plausible options and anti-repeat protection
   */
  generateQuestion(type: QuizType, difficultyNum = 1, jlptTier?: JLPTTier): QuizQuestion {
    if (this.studyLang !== 'ja') {
      return this.generateMultiLangQuestion(this.studyLang, type, difficultyNum, jlptTier);
    }
    const lang = this.progress.settings.language;

    if (type.startsWith('hiragana')) {
      const pool = this.filterByDifficulty(this.data.hiragana, difficultyNum);
      const item = this.pickWeightedItem('hiragana', pool, x => x.char);

      if (type === 'hiragana_write') {
        const answers = this.buildOptions(item.char, pool.map(p => p.char));
        return {
          id: `hira_w_${item.char}`,
          type,
          prompt: item.romaji.toUpperCase(),
          promptSub: 'TEGAKI QUIZ — Pilih huruf Hiragana yang tepat',
          answers,
          correctIndex: answers.indexOf(item.char),
          difficulty: item.level,
          category: 'hiragana',
          sourceId: item.char,
          speakText: item.char,
        };
      }

      if (type === 'hiragana_speed') {
        const answers = this.buildOptions(item.romaji, pool.map(p => p.romaji));
        return {
          id: `hira_spd_${item.char}`,
          type,
          prompt: '🔊',
          promptSub: `AUDIO LISTENING — Dengarkan suara Hiragana lalu pilih romaji${item.mnemonic ? ` (${item.mnemonic})` : ''}`,
          answers,
          correctIndex: answers.indexOf(item.romaji),
          difficulty: item.level,
          category: 'hiragana',
          sourceId: item.char,
          audioHint: true,
          speakText: item.char,
        };
      }

      if (type === 'hiragana_combo') {
        const pair = this.pickWeightedItem('hiragana_pair', pool, x => x.char);
        const targetText = pair.char === item.char ? item.char : `${item.char}${pair.char}`;
        const targetRomaji = pair.char === item.char ? item.romaji : `${item.romaji}-${pair.romaji}`;
        const distractorPairs = pool
          .filter(p => p.romaji !== pair.romaji)
          .slice(0, 8)
          .map(p => (pair.char === item.char ? p.romaji : `${p.romaji}-${item.romaji}`));
        const answers = this.buildOptions(targetRomaji, distractorPairs);
        return {
          id: `hira_cmb_${targetText}`,
          type,
          prompt: targetText,
          promptSub: 'RENKETSU — Baca gabungan dua suku kata Hiragana!',
          answers,
          correctIndex: answers.indexOf(targetRomaji),
          difficulty: Math.max(item.level, pair.level),
          category: 'hiragana',
          sourceId: item.char,
          speakText: targetText,
        };
      }

      const answers = this.buildOptions(item.romaji, pool.map(p => p.romaji));
      return {
        id: `hira_r_${item.char}`,
        type,
        prompt: item.char,
        promptSub: item.mnemonic ? `Hint: ${item.mnemonic}` : 'YOMIKATA — Bacaan Romaji Hiragana?',
        answers,
        correctIndex: answers.indexOf(item.romaji),
        difficulty: item.level,
        category: 'hiragana',
        sourceId: item.char,
        speakText: item.char,
      };
    }

    if (type.startsWith('katakana')) {
      const pool = this.filterByDifficulty(this.data.katakana, difficultyNum);
      const item = this.pickWeightedItem('katakana', pool, x => x.char);

      if (type === 'katakana_write') {
        const answers = this.buildOptions(item.char, pool.map(p => p.char));
        return {
          id: `kata_w_${item.char}`,
          type,
          prompt: item.romaji.toUpperCase(),
          promptSub: 'KATAKANA WRITE — Pilih karakter Katakana yang sesuai',
          answers,
          correctIndex: answers.indexOf(item.char),
          difficulty: item.level,
          category: 'katakana',
          sourceId: item.char,
          speakText: item.char,
        };
      }

      if (type === 'katakana_speed') {
        const answers = this.buildOptions(item.char, pool.map(p => p.char));
        return {
          id: `kata_spd_${item.char}`,
          type,
          prompt: '🔊',
          promptSub: `AUDIO LISTENING — Dengarkan pelafalan lalu pilih Katakana (${item.row.toUpperCase()})`,
          answers,
          correctIndex: answers.indexOf(item.char),
          difficulty: item.level,
          category: 'katakana',
          sourceId: item.char,
          audioHint: true,
          speakText: item.char,
        };
      }

      const answers = this.buildOptions(item.romaji, pool.map(p => p.romaji));
      return {
        id: `kata_r_${item.char}`,
        type,
        prompt: item.char,
        promptSub: `KATAKANA — Bacaan Romaji (${item.row.toUpperCase()})?`,
        answers,
        correctIndex: answers.indexOf(item.romaji),
        difficulty: item.level,
        category: 'katakana',
        sourceId: item.char,
        speakText: item.char,
      };
    }

    if (type.startsWith('vocab')) {
      const basePool = jlptTier
        ? this.data.vocabulary.filter(v => v.jlpt === jlptTier)
        : this.filterByDifficulty(this.data.vocabulary, difficultyNum);
      const pool = basePool.length >= 4 ? basePool : this.filterByDifficulty(this.data.vocabulary, difficultyNum);
      const item = this.pickWeightedItem('vocabulary', pool, x => x.word);
      const meaning = this.formatVocabMeaning(item, lang);

      if (type === 'vocab_reverse') {
        const answers = this.buildOptions(item.word, pool.map(p => p.word));
        return {
          id: `voc_rev_${item.word}`,
          type,
          prompt: meaning,
          promptSub: `GYAKU QUIZ — Pilih kata Jepang untuk arti ini (${item.jlpt})`,
          answers,
          correctIndex: answers.indexOf(item.word),
          difficulty: item.level,
          category: 'vocabulary',
          sourceId: item.word,
          speakText: item.word,
        };
      }

      if (type === 'vocab_reading') {
        const answers = this.buildOptions(item.reading, pool.map(p => p.reading));
        return {
          id: `voc_read_${item.word}`,
          type,
          prompt: item.word,
          promptSub: `YOMIKATA — Cara baca Hiragana dari "${meaning}"`,
          answers,
          correctIndex: answers.indexOf(item.reading),
          difficulty: item.level,
          category: 'vocabulary',
          sourceId: item.word,
          speakText: item.word,
        };
      }

      if (type === 'vocab_fill') {
        const cloze = this.buildVocabCloze(item, pool, lang);
        if (cloze) return cloze;
        const poolMeanings = pool.map(p => this.formatVocabMeaning(p, lang));
        const answers = this.buildOptions(meaning, poolMeanings);
        return {
          id: `voc_aud_${item.word}`,
          type,
          prompt: '🔊',
          promptSub: `LISTENING DUEL — Dengarkan kata (${item.jlpt} • ${item.type}) & pilih artinya`,
          answers,
          correctIndex: answers.indexOf(meaning),
          difficulty: item.level,
          category: 'vocabulary',
          sourceId: item.word,
          audioHint: true,
          speakText: item.word,
        };
      }

      const poolMeanings = pool.map(p => this.formatVocabMeaning(p, lang));
      const answers = this.buildOptions(meaning, poolMeanings);
      return {
        id: `voc_tr_${item.word}`,
        type,
        prompt: item.word,
        promptSub: this.progress.settings.showRomaji
          ? `${item.reading} (${item.romaji}) • ${item.jlpt}`
          : `${item.reading} • ${item.jlpt}`,
        answers,
        correctIndex: answers.indexOf(meaning),
        difficulty: item.level,
        category: 'vocabulary',
        sourceId: item.word,
        speakText: item.word,
      };
    }

    if (type.startsWith('kanji')) {
      const basePool = jlptTier
        ? this.data.kanji.filter(k => k.jlpt === jlptTier)
        : this.filterByDifficulty(this.data.kanji, difficultyNum);
      const pool = basePool.length >= 4 ? basePool : this.filterByDifficulty(this.data.kanji, difficultyNum);
      const item = this.pickWeightedItem('kanji', pool, x => x.kanji);

      if (type === 'kanji_write') {
        const meaning = this.formatKanjiMeaning(item, lang);
        const answers = this.buildOptions(item.kanji, pool.map(p => p.kanji));
        return {
          id: `kan_w_${item.kanji}`,
          type,
          prompt: meaning,
          promptSub: `KANJI SELECT — 音:${item.onyomi || '-'} / 訓:${item.kunyomi || '-'} (${item.jlpt})`,
          answers,
          correctIndex: answers.indexOf(item.kanji),
          difficulty: item.level,
          category: 'kanji',
          sourceId: item.kanji,
          speakText: item.kunyomi || item.onyomi || item.kanji,
        };
      }

      if (type === 'kanji_compound') {
        const comboText = item.words && item.words.length > 0 ? item.words[0] : item.kanji;
        const meaning = this.formatKanjiMeaning(item, lang);
        const reading = item.onyomi || item.kunyomi || '-';
        const readingPool = pool.map(p => p.onyomi || p.kunyomi).filter(Boolean);
        const answers = this.buildOptions(reading, readingPool);
        return {
          id: `kan_cmp_${item.kanji}`,
          type,
          prompt: comboText,
          promptSub: `ONYOMI / JUKUGO — Kanji ${item.kanji} ("${meaning}") • ${item.jlpt}`,
          answers,
          correctIndex: answers.indexOf(reading),
          difficulty: item.level,
          category: 'kanji',
          sourceId: item.kanji,
          speakText: item.kunyomi || item.onyomi || item.kanji,
        };
      }

      if (type === 'kanji_meaning') {
        const meaning = this.formatKanjiMeaning(item, lang);
        const poolMeanings = pool.map(p => this.formatKanjiMeaning(p, lang));
        const answers = this.buildOptions(meaning, poolMeanings);
        return {
          id: `kan_m_${item.kanji}`,
          type,
          prompt: item.kanji,
          promptSub: `${item.strokes} strokes • ${item.jlpt} • ${item.element.toUpperCase()}`,
          answers,
          correctIndex: answers.indexOf(meaning),
          difficulty: item.level,
          category: 'kanji',
          sourceId: item.kanji,
          speakText: item.kunyomi || item.onyomi || item.kanji,
        };
      }

      const correctReading = item.kunyomi || item.onyomi;
      const readingPool = pool.map(p => p.kunyomi || p.onyomi).filter(Boolean);
      const answers = this.buildOptions(correctReading, readingPool);
      return {
        id: `kan_r_${item.kanji}`,
        type,
        prompt: item.kanji,
        promptSub: `KUN / ON — ${pickMeaning(normalizeLanguage(lang), item.meaning_id, item.meaning)}`,
        answers,
        correctIndex: answers.indexOf(correctReading),
        difficulty: item.level,
        category: 'kanji',
        sourceId: item.kanji,
        speakText: correctReading,
      };
    }

    // Grammar — rotate between meaning, example-sentence cloze, and reverse pattern selection
    const baseGPool = jlptTier
      ? this.data.grammar.filter(g => g.jlpt === jlptTier)
      : this.filterByDifficulty(this.data.grammar, difficultyNum);
    const gPool = baseGPool.length >= 4 ? baseGPool : this.filterByDifficulty(this.data.grammar, difficultyNum);
    const gItem = this.pickWeightedItem('grammar', gPool, x => x.pattern);

    if (type === 'grammar_fill') {
      const cloze = this.buildGrammarCloze(gItem, gPool, lang);
      if (cloze) return cloze;
    }

    if (type === 'grammar_order') {
      const gMeaning = this.formatGrammarMeaning(gItem, lang);
      const answers = this.buildOptions(gItem.pattern, gPool.map(p => p.pattern));
      return {
        id: `gram_ord_${gItem.pattern}`,
        type,
        prompt: gMeaning,
        promptSub: `BUNPŌ PATTERN — Pilih pola tata bahasa untuk contoh: "${gItem.example_en}"`,
        answers,
        correctIndex: answers.indexOf(gItem.pattern),
        difficulty: gItem.level,
        category: 'grammar',
        sourceId: gItem.pattern,
        speakText: gItem.example,
      };
    }

    const gMeaning = this.formatGrammarMeaning(gItem, lang);
    const gMeanings = gPool.map(p => this.formatGrammarMeaning(p, lang));
    const answers = this.buildOptions(gMeaning, gMeanings);
    return {
      id: `gram_${gItem.pattern}`,
      type,
      prompt: gItem.pattern,
      promptSub: `${gItem.example} — ${gItem.example_en}`,
      answers,
      correctIndex: answers.indexOf(gMeaning),
      difficulty: gItem.level,
      category: 'grammar',
      sourceId: gItem.pattern,
      speakText: gItem.example,
    };
  }

  /**
   * Generate a curated quiz directly from Textbooks filtered by bookId or courseLevel,
   * using recent-question tracking so consecutive questions stay fresh.
   */
  generateTextbookQuestion(bookId?: string | null, courseLevel?: CourseLevel): QuizQuestion | null {
    const books = (this.data.textbooks || []).filter(b => {
      if (bookId && b.id !== bookId) return false;
      if (!bookId && courseLevel && b.level !== courseLevel) return false;
      return true;
    });
    if (books.length === 0) return null;

    const flatItems: Array<{ bookTitle: string; bookLevel: CourseLevel; bookLevelLabel: string; bookId: string; item: TextbookItem }> = [];
    for (const b of books) {
      for (const ch of b.chapters) {
        for (const it of ch.items) {
          flatItems.push({
            bookTitle: b.title,
            bookLevel: b.level,
            bookLevelLabel: b.level_label,
            bookId: b.id,
            item: it,
          });
        }
      }
    }
    if (flatItems.length === 0) return null;

    const pick = this.pickNonRecent(flatItems, x => `tb:${x.bookId}:${x.item.prompt}`);
    const it = pick.item;
    const answers = this.shuffle([it.answer, ...it.distractors.slice(0, 3)]);

    const catMap: Record<TextbookItem['type'], string> = {
      vocab: 'vocabulary',
      grammar: 'grammar',
      kanji: 'kanji',
    };

    return {
      id: `tb_${pick.bookId}_${it.prompt.slice(0, 12)}`,
      type: it.type === 'kanji' ? 'kanji_meaning' : it.type === 'grammar' ? 'grammar_fill' : 'vocab_translate',
      prompt: it.prompt,
      promptSub: `${pick.bookTitle} (${pick.bookLevelLabel}) — ${it.question}${it.note ? ` • ${it.note}` : ''}`,
      answers,
      correctIndex: answers.indexOf(it.answer),
      difficulty: pick.bookLevel,
      category: catMap[it.type],
      sourceId: it.prompt,
      speakText: it.prompt.replace(/＿+|\[.*?\]/g, ''),
    };
  }

  /**
   * Generate a graded JLPT Level Game question (N5..N1) mixing tier bank & dynamic format rotation
   */
  generateJLPTQuestion(tier: JLPTTier): QuizQuestion | null {
    if (this.studyLang !== 'ja') {
      const diffFromTier = tier === 'N5' ? 1 : tier === 'N4' ? 2 : tier === 'N3' ? 3 : tier === 'N2' ? 4 : 5;
      return this.generateMultiLangQuestion(this.studyLang, 'vocab_translate', diffFromTier, tier);
    }
    const levelObj = (this.data.jlptLevels || []).find(l => l.tier === tier);
    if (!levelObj || levelObj.questions.length === 0) return null;

    const roll = Math.random();
    // Prioritize authentic Migii & IndJapan exam questions (80% bank pick)
    if (roll < 0.80) {
      const qItem = this.pickNonRecent(levelObj.questions, q => `jlpt:${tier}:${q.prompt}`);
      const answers = this.shuffle([qItem.answer, ...qItem.distractors.slice(0, 3)]);
      const cat: 'kanji' | 'vocabulary' | 'grammar' =
        qItem.section === 'kanji' || qItem.section === 'moji_goi'
          ? 'kanji'
          : qItem.section === 'grammar' || qItem.section === 'bunpo'
            ? 'grammar'
            : 'vocabulary';

      const sectionTag =
        qItem.section === 'moji_goi'
          ? '文字・語彙 MOJI-GOI'
          : qItem.section === 'bunpo'
            ? '文法 BUNPOU'
            : qItem.section === 'dokkai'
              ? '読解 DOKKAI'
              : qItem.section === 'choukai'
                ? '聴解 CHOUKAI'
                : qItem.section.toUpperCase();

      const isStar = qItem.prompt.includes('★');
      const questionLabel = isStar ? '文の組み立て (Susun Kalimat ★)' : qItem.question;
      const noteHint = qItem.note ? ` • ${qItem.note}` : '';

      return {
        id: `jlpt_${tier}_${qItem.prompt.slice(0, 12)}`,
        type:
          qItem.section === 'kanji' || qItem.section === 'moji_goi'
            ? 'kanji_meaning'
            : qItem.section === 'grammar' || qItem.section === 'bunpo'
              ? 'grammar_fill'
              : 'vocab_translate',
        prompt: qItem.prompt,
        promptSub: `JLPT ${tier} [${sectionTag}] — ${questionLabel}${noteHint}`,
        answers,
        correctIndex: answers.indexOf(qItem.answer),
        difficulty: levelObj.order,
        category: cat,
        sourceId: qItem.prompt,
        speakText: qItem.section === 'choukai'
          ? qItem.prompt.replace(/【.*?】|＿+|\[.*?\]/g, '').trim()
          : qItem.prompt.replace(/【.*?】|A:|B:|男の人:|女の人:|先生:|山田:|客:|店員:|役員:|広報部長:|社長:|企画部長:|上司:|佐藤:|部下:|採用責任者:|＿+|\[.*?\]/g, '').trim(),
      };
    }

    const rotatedTypes: QuizType[] = ['vocab_translate', 'vocab_reverse', 'vocab_reading', 'kanji_meaning', 'kanji_read', 'grammar_fill'];
    this.formatCursor = (this.formatCursor + 1) % rotatedTypes.length;
    return this.generateQuestion(rotatedTypes[this.formatCursor], levelObj.order, tier);
  }

  /**
   * Record an answer using SM-2 Spaced Repetition and update progress counters
   */
  recordAnswer(question: QuizQuestion, correct: boolean, timeMs: number): void {
    const key = `${question.category}:${question.sourceId}`;
    const existing: QuizStats = this.progress.quizStats[key] ?? {
      questionId: key,
      timesSeen: 0,
      timesCorrect: 0,
      avgResponseMs: 0,
      lastSeen: 0,
      streak: 0,
      easeFactor: 2.5,
      nextReview: 0,
    };

    const prevCount = existing.timesSeen;
    existing.timesSeen += 1;
    existing.avgResponseMs = Math.round(
      (existing.avgResponseMs * prevCount + timeMs) / existing.timesSeen,
    );
    existing.lastSeen = Date.now();

    const quality = !correct ? 1 : timeMs < 3000 ? 5 : timeMs < 6000 ? 4 : 3;

    if (correct) {
      const prevRep = existing.streak;
      const prevDays = Math.max(1, Math.round(existing.streak * existing.easeFactor));
      existing.timesCorrect += 1;
      existing.streak += 1;
      const intervalDays = this.wasmSrsIntervalFn
        ? Math.max(1, this.wasmSrsIntervalFn(prevDays, prevRep, Math.round(existing.easeFactor * 100), 1))
        : existing.streak === 1
          ? 1
          : existing.streak === 2
            ? 3
            : Math.round(existing.streak * existing.easeFactor);
      existing.nextReview = Date.now() + intervalDays * 86400 * 1000;
    } else {
      existing.streak = 0;
      existing.nextReview = Date.now() + 60 * 1000;
    }

    existing.easeFactor = Math.max(
      1.3,
      existing.easeFactor + (0.1 - (5 - quality) * (0.08 + (5 - quality) * 0.02)),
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

  recomputeCategoryMastery(): void {
    const stats = Object.values(this.progress.quizStats);
    const updateCat = (cat: string, total: number) => {
      const entries = stats.filter(s => s.questionId.startsWith(`${cat}:`));
      const mastered = entries.filter(s => s.streak >= 2 && s.timesCorrect >= 2).length;
      const learning = entries.filter(s => s.timesSeen > 0 && !(s.streak >= 2 && s.timesCorrect >= 2)).length;
      const totalSeen = entries.reduce((acc, s) => acc + s.timesSeen, 0);
      const totalCorrect = entries.reduce((acc, s) => acc + s.timesCorrect, 0);
      return {
        total,
        mastered,
        learning,
        unseen: Math.max(0, total - mastered - learning),
        accuracy: totalSeen > 0 ? Math.round((totalCorrect / totalSeen) * 100) : 0,
      };
    };

    this.progress.hiraganaProgress = updateCat('hiragana', this.data.hiragana.length);
    this.progress.katakanaProgress = updateCat('katakana', this.data.katakana.length);
    this.progress.vocabProgress = updateCat('vocabulary', this.data.vocabulary.length);
    this.progress.kanjiProgress = updateCat('kanji', this.data.kanji.length);
    this.progress.grammarProgress = updateCat('grammar', this.data.grammar.length);
  }

  getWeakItems(category: string, limit = 6): Array<{ char: string; info: string; accuracy: number }> {
    const prefix = `${category}:`;
    return Object.values(this.progress.quizStats)
      .filter(s => s.questionId.startsWith(prefix) && s.timesSeen > 0)
      .map(s => ({
        char: s.questionId.slice(prefix.length),
        info: `${s.timesCorrect}/${s.timesSeen} correct`,
        accuracy: Math.round((s.timesCorrect / s.timesSeen) * 100),
      }))
      .sort((a, b) => a.accuracy - b.accuracy)
      .slice(0, limit);
  }

  private formatVocabMeaning(v: VocabEntry, lang: string): string {
    return pickMeaning(normalizeLanguage(lang), v.meaning_id, v.meaning_en);
  }

  private formatKanjiMeaning(k: KanjiEntry, lang: string): string {
    return pickMeaning(normalizeLanguage(lang), k.meaning_id, k.meaning);
  }

  private formatGrammarMeaning(g: GrammarEntry, lang: string): string {
    return pickMeaning(normalizeLanguage(lang), g.meaning_id, g.meaning);
  }

  private buildVocabCloze(item: VocabEntry, pool: VocabEntry[], lang: string): QuizQuestion | null {
    if (!item.example || !item.example.includes(item.word)) return null;
    const masked = item.example.replace(item.word, '［ ＿＿ ］');
    const answers = this.buildOptions(item.word, pool.map(p => p.word));
    return {
      id: `voc_cloze_${item.word}`,
      type: 'vocab_fill',
      prompt: masked,
      promptSub: `BUNSHŌ CLOZE — "${item.example_en || this.formatVocabMeaning(item, lang)}"`,
      answers,
      correctIndex: answers.indexOf(item.word),
      difficulty: item.level,
      category: 'vocabulary',
      sourceId: item.word,
      speakText: item.example,
    };
  }

  private buildGrammarCloze(gItem: GrammarEntry, gPool: GrammarEntry[], lang: string): QuizQuestion | null {
    const cleanToken = gItem.pattern.replace(/[〜～]/g, '').trim();
    if (!cleanToken || !gItem.example.includes(cleanToken)) return null;
    const masked = gItem.example.replace(cleanToken, '［ ＿＿ ］');
    const distractors = gPool
      .map(p => p.pattern.replace(/[〜～]/g, '').trim())
      .filter(Boolean);
    const answers = this.buildOptions(cleanToken, distractors);
    return {
      id: `gram_cloze_${gItem.pattern}`,
      type: 'grammar_fill',
      prompt: masked,
      promptSub: `BUNPŌ CLOZE — "${gItem.example_en}" (${pickMeaning(normalizeLanguage(lang), gItem.meaning_id, gItem.meaning)})`,
      answers,
      correctIndex: answers.indexOf(cleanToken),
      difficulty: gItem.level,
      category: 'grammar',
      sourceId: gItem.pattern,
      speakText: gItem.example,
    };
  }

  generateMultiLangQuestion(
    studyLang: Exclude<StudyLanguage, 'ja'>,
    baseType: QuizType,
    difficultyNum = 1,
    _jlptTier?: JLPTTier,
  ): QuizQuestion {
    const meta = getStudyLanguageMeta(studyLang);
    const fullBank = MULTILANG_BANKS[studyLang];
    const targetMaxLv = Math.max(1, Math.min(5, difficultyNum));
    const targetMinLv = targetMaxLv >= 5 ? 4 : targetMaxLv >= 4 ? 3 : targetMaxLv >= 3 ? 2 : 1;

    const exactPool = fullBank.filter(x => x.level >= targetMinLv && x.level <= targetMaxLv);
    const relaxedPool = fullBank.filter(x => x.level <= targetMaxLv);
    const levelPool = exactPool.length >= 3 ? exactPool : relaxedPool.length >= 3 ? relaxedPool : fullBank;

    let wantedSection: 'script' | 'vocab' | 'grammar' | 'reading' | null = null;
    if (baseType.startsWith('hiragana') || baseType.startsWith('katakana')) wantedSection = 'script';
    else if (baseType.startsWith('grammar')) wantedSection = 'grammar';
    else if (baseType.startsWith('kanji')) wantedSection = 'reading';

    const secPool = wantedSection ? levelPool.filter(x => x.section === wantedSection) : levelPool;
    const pool = secPool.length >= 2 ? secPool : levelPool;
    const picked = this.pickWeightedItem(`ml_${studyLang}`, pool, x => x.id);

    this.formatCursor = (this.formatCursor + 1) % 4;
    const uiLang = normalizeLanguage(this.progress.settings.language);
    const gloss = pickMeaning(uiLang, picked.meaning_id, picked.meaning_en);
    const companionLang = this.resolveCompanionLang(uiLang);
    const companionGloss =
      companionLang === 'none'
        ? undefined
        : pickMeaning(companionLang, picked.meaning_id, picked.meaning_en);

    const levelTag =
      targetMaxLv === 5 ? 'Native' : targetMaxLv === 4 ? 'Ultra' : targetMaxLv === 3 ? 'Hard' : targetMaxLv === 2 ? 'Inter' : 'Begin';
    const uiTag = `[${uiLang.toUpperCase()}]`;
    const compTag = companionLang !== 'none' ? `[${companionLang.toUpperCase()}]` : '';

    const baseSubs: QuizSubtitles = {
      native: picked.example || picked.prompt,
      phonetic: picked.reading || undefined,
      primary: `${uiTag} ${gloss}`,
      secondary:
        companionGloss && companionGloss !== gloss && compTag
          ? `${compTag} ${companionGloss}`
          : undefined,
    };

    const nearTargets = fullBank
      .filter(
        x =>
          x.id !== picked.id &&
          Math.abs(x.level - picked.level) <= 1 &&
          x.speakText &&
          x.speakText !== picked.speakText &&
          !x.speakText.includes('＿＿') &&
          x.speakText.length <= 42,
      )
      .map(x => x.speakText);
    const allTargets = fullBank
      .filter(x => x.id !== picked.id && x.speakText && x.speakText !== picked.speakText && !x.speakText.includes('＿＿') && x.speakText.length <= 42)
      .map(x => x.speakText);
    const otherTargets = new Set(nearTargets).size >= 3 ? nearTargets : allTargets;

    // Format 1: Context Example Cloze (mask target phrase inside example sentence)
    if (
      this.formatCursor === 1 &&
      !picked.prompt.includes('＿＿') &&
      picked.speakText.length >= 2 &&
      picked.example &&
      picked.example !== picked.speakText &&
      picked.example.includes(picked.speakText) &&
      new Set(otherTargets).size >= 3
    ) {
      const masked = picked.example.replace(picked.speakText, '［ ＿＿ ］');
      const answers = this.buildOptions(picked.speakText, otherTargets);
      return {
        id: `${picked.id}_cloze`,
        type: 'vocab_fill',
        prompt: masked,
        promptSub: `[${picked.examTag} • ${levelTag}] — Lengkapi kalimat (${gloss})`,
        subtitles: { ...baseSubs, native: masked },
        answers,
        correctIndex: answers.indexOf(picked.speakText),
        difficulty: picked.level,
        category: `ml_${studyLang}`,
        sourceId: picked.id,
        speakText: picked.example,
        explanation: `${picked.reading ? `[${picked.reading}] • ` : ''}${picked.explanation} (${gloss})`,
        exampleSentence: picked.example,
      };
    }

    // Format 2: Reverse Meaning -> Target Expression
    if (
      this.formatCursor === 2 &&
      !picked.prompt.includes('＿＿') &&
      !picked.prompt.startsWith('"') &&
      picked.speakText.length >= 2 &&
      picked.speakText.length <= 36 &&
      new Set(otherTargets).size >= 3
    ) {
      const answers = this.buildOptions(picked.speakText, otherTargets);
      return {
        id: `${picked.id}_rev`,
        type: 'vocab_reverse',
        prompt: gloss,
        promptSub: `[${picked.examTag} • ${levelTag}] — Pilih ungkapan ${meta.native} yang tepat`,
        subtitles: { primary: baseSubs.primary, secondary: baseSubs.secondary },
        answers,
        correctIndex: answers.indexOf(picked.speakText),
        difficulty: picked.level,
        category: `ml_${studyLang}`,
        sourceId: picked.id,
        speakText: picked.speakText,
        explanation: `${picked.speakText} [${picked.reading}] — ${picked.explanation}`,
        exampleSentence: picked.example,
      };
    }

    // Format 3: Reading / Gloss Discrimination when distinct pool exists
    const readingPool = fullBank
      .filter(x => x.id !== picked.id && x.reading && x.reading !== picked.reading && x.reading.length <= 28 && !/^(BIPA|UKBI|ALLTAG|Cultuur|Lezen)/i.test(x.reading))
      .map(x => x.reading);
    if (
      this.formatCursor === 3 &&
      !picked.prompt.includes('＿＿') &&
      picked.reading &&
      picked.reading.length <= 28 &&
      !/^(BIPA|UKBI|ALLTAG|Cultuur|Lezen)/i.test(picked.reading) &&
      new Set(readingPool).size >= 3
    ) {
      const answers = this.buildOptions(picked.reading, readingPool);
      return {
        id: `${picked.id}_read`,
        type: 'vocab_reading',
        prompt: picked.speakText,
        promptSub: `[${picked.examTag} • ${levelTag}] — Pilih pelafalan / fokus materi yang sesuai`,
        subtitles: baseSubs,
        answers,
        correctIndex: answers.indexOf(picked.reading),
        difficulty: picked.level,
        category: `ml_${studyLang}`,
        sourceId: picked.id,
        speakText: picked.speakText,
        explanation: `${picked.speakText} [${picked.reading}] = ${gloss}`,
        exampleSentence: picked.example,
      };
    }

    // Default Format 0: Authentic Official Exam Multiple Choice
    const answers = this.shuffle([picked.answer, ...picked.distractors]);
    const promptInstruction =
      uiLang === 'id'
        ? picked.question
        : `${picked.section.toUpperCase()} (${picked.examTag}) — Select the best match (${gloss})`;

    return {
      id: picked.id,
      type: baseType,
      prompt: picked.prompt,
      promptSub: `[${picked.examTag} • ${levelTag}] — ${promptInstruction}`,
      subtitles: baseSubs,
      answers,
      correctIndex: answers.indexOf(picked.answer),
      difficulty: picked.level,
      category: `ml_${studyLang}`,
      sourceId: picked.id,
      speakText: picked.speakText,
      explanation: `${picked.reading ? `[${picked.reading}] • ` : ''}${picked.explanation} (${gloss})`,
      exampleSentence: picked.example,
    };
  }

  private resolveCompanionLang(uiLang: 'id' | 'en' | 'nl' | 'zh' | 'de'): 'id' | 'en' | 'none' {
    const pref = this.progress.settings.secondarySubLang;
    if (pref === 'none') return 'none';
    if (pref === 'id' || pref === 'en') return pref === uiLang ? 'none' : pref;
    return uiLang === 'id' ? 'en' : 'id';
  }

  /**
   * Computes parallel Multi-Subtitles (Native, Phonetic, Primary UI, Secondary Companion)
   * for any active quiz question without exposing quiz answer directly when inappropriate.
   */
  getQuestionSubtitles(q: QuizQuestion, hideTranslations = false): QuizSubtitles {
    if (q.subtitles) {
      if (hideTranslations) {
        return { native: q.subtitles.native, phonetic: q.subtitles.phonetic };
      }
      return q.subtitles;
    }

    const uiLang = normalizeLanguage(this.progress.settings.language);
    const companionLang = this.resolveCompanionLang(uiLang);
    const result: QuizSubtitles = {};

    if (q.category === 'hiragana' || q.category === 'katakana') {
      const k = this.data[q.category].find(x => x.char === q.sourceId);
      if (k) {
        result.native = k.char;
        if (!hideTranslations) {
          result.phonetic = `Row ${k.row.toUpperCase()} (${k.type})`;
          if (k.mnemonic) result.primary = `💡 ${k.mnemonic}`;
        }
      }
      return result;
    }

    if (q.category === 'vocabulary') {
      const v = this.data.vocabulary.find(x => x.word === q.sourceId);
      if (v) {
        result.native = v.example || v.word;
        if (this.progress.settings.showRomaji) {
          result.phonetic = `${v.reading} • ${v.romaji}`;
        } else {
          result.phonetic = v.reading;
        }
        if (!hideTranslations) {
          const pri = pickMeaning(uiLang, v.meaning_id, v.meaning_en);
          const sec = companionLang === 'none' ? undefined : pickMeaning(companionLang, v.meaning_id, v.meaning_en);
          if (q.type !== 'vocab_translate') {
            result.primary = `[${uiLang.toUpperCase()}] ${pri}`;
          }
          if (sec && sec !== pri && q.type !== 'vocab_translate') {
            result.secondary = `[${companionLang.toUpperCase()}] ${sec}`;
          } else if (v.example_id || v.example_en) {
            result.secondary = `💬 ${pickMeaning(uiLang, v.example_id || v.example_en || '', v.example_en || v.example_id || '')}`;
          }
        }
      }
      return result;
    }

    if (q.category === 'kanji') {
      const k = this.data.kanji.find(x => x.kanji === q.sourceId);
      if (k) {
        result.native = k.words && k.words.length > 0 ? k.words.slice(0, 2).join(' • ') : k.kanji;
        if (!hideTranslations) {
          result.phonetic = `音 ${k.onyomi || '-'} | 訓 ${k.kunyomi || '-'}`;
          if (q.type !== 'kanji_meaning') {
            result.primary = `[${uiLang.toUpperCase()}] ${pickMeaning(uiLang, k.meaning_id, k.meaning)}`;
          }
          const comp = companionLang === 'none' ? undefined : pickMeaning(companionLang, k.meaning_id, k.meaning);
          if (comp && comp !== result.primary && q.type !== 'kanji_meaning') {
            result.secondary = `[${companionLang.toUpperCase()}] ${comp}`;
          }
        }
      }
      return result;
    }

    if (q.category === 'grammar') {
      const g = this.data.grammar.find(x => x.pattern === q.sourceId);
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

  private filterByDifficulty<T extends { level?: number }>(pool: T[], maxLevel: number): T[] {
    if (maxLevel >= 5) {
      const upper = pool.filter(item => (item.level ?? 1) >= 3);
      if (upper.length >= 4) return upper;
    }
    const filtered = pool.filter(item => (item.level ?? 1) <= Math.max(2, maxLevel));
    return filtered.length >= 4 ? filtered : pool;
  }

  private rememberKey(key: string): void {
    this.recentKeys.push(key);
    if (this.recentKeys.length > this.maxRecent) {
      this.recentKeys.shift();
    }
  }

  private pickNonRecent<T>(pool: T[], getKey: (t: T) => string): T {
    const candidates = pool.filter(item => !this.recentKeys.includes(getKey(item)));
    const source = candidates.length > 0 ? candidates : pool;
    const picked = source[Math.floor(Math.random() * source.length)];
    this.rememberKey(getKey(picked));
    return picked;
  }

  private pickWeightedItem<T>(category: string, pool: T[], getKey: (t: T) => string): T {
    const now = Date.now();
    const freshPool = pool.filter(item => !this.recentKeys.includes(`${category}:${getKey(item)}`));
    const activePool = freshPool.length >= 2 ? freshPool : pool;

    // 50% chance to prioritize overdue or weak SRS items
    if (Math.random() < 0.5) {
      const due = activePool.filter(item => {
        const st = this.progress.quizStats[`${category}:${getKey(item)}`];
        return st && (st.nextReview <= now || st.streak === 0);
      });
      if (due.length > 0) {
        const picked = due[Math.floor(Math.random() * due.length)];
        this.rememberKey(`${category}:${getKey(picked)}`);
        return picked;
      }
    }

    const picked = activePool[Math.floor(Math.random() * activePool.length)];
    this.rememberKey(`${category}:${getKey(picked)}`);
    return picked;
  }

  private shuffle<T>(arr: T[]): T[] {
    const copy = [...arr];
    for (let i = copy.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [copy[i], copy[j]] = [copy[j], copy[i]];
    }
    return copy;
  }

  getQuestionExplanation(q: QuizQuestion): { explanation: string; exampleSentence?: string } {
    if (q.explanation) {
      return { explanation: q.explanation, exampleSentence: q.exampleSentence };
    }
    const lang = normalizeLanguage(this.progress.settings.language);
    if (q.category === 'hiragana' || q.category === 'katakana') {
      const k = this.data[q.category].find(x => x.char === q.sourceId);
      if (k) {
        return {
          explanation: `${k.char} (${k.romaji}) — [${k.row.toUpperCase()}]${k.mnemonic ? ` • ${k.mnemonic}` : ''}`,
        };
      }
    }
    if (q.category === 'vocabulary') {
      const v = this.data.vocabulary.find(x => x.word === q.sourceId);
      if (v) {
        return {
          explanation: `${v.word} (${v.reading} / ${v.romaji}) = "${pickMeaning(lang, v.meaning_id, v.meaning_en)}" (${v.jlpt}).`,
          exampleSentence: v.example ? `${v.example}${v.example_en ? ` — ${v.example_en}` : ''}` : undefined,
        };
      }
    }
    if (q.category === 'kanji') {
      const k = this.data.kanji.find(x => x.kanji === q.sourceId);
      if (k) {
        return {
          explanation: `Kanji ${k.kanji} = "${pickMeaning(lang, k.meaning_id, k.meaning)}" | 音: ${k.onyomi || '-'} | 訓: ${k.kunyomi || '-'} (${k.strokes}st, ${k.jlpt}).`,
          exampleSentence: k.words && k.words.length > 0 ? `Jukugo: ${k.words.slice(0, 3).join(' • ')}` : undefined,
        };
      }
    }
    if (q.category === 'grammar') {
      const g = this.data.grammar.find(x => x.pattern === q.sourceId);
      if (g) {
        return {
          explanation: `${g.pattern} (${g.jlpt}): ${pickMeaning(lang, g.meaning_id, g.meaning)}.`,
          exampleSentence: `${g.example} (${g.example_reading}) — "${g.example_en}"`,
        };
      }
    }
    return {
      explanation: q.promptSub || `${q.answers[q.correctIndex]}`,
    };
  }

  private buildOptions(correct: string, pool: string[]): string[] {
    const uniqueOthers = Array.from(new Set(pool.filter(p => p && p !== correct)));
    const picks: string[] = [];
    while (picks.length < 3 && uniqueOthers.length > 0) {
      const idx = Math.floor(Math.random() * uniqueOthers.length);
      picks.push(uniqueOthers.splice(idx, 1)[0]);
    }
    while (picks.length < 3) {
      picks.push(`${correct}?`);
    }
    return this.shuffle([correct, ...picks]);
  }
}
