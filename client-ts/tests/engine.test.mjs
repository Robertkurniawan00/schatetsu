import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import esbuild from 'esbuild';

const __dirname = dirname(fileURLToPath(import.meta.url));
const clientDir = join(__dirname, '..');
const dataDir = join(clientDir, '..', 'data');

async function compileEsm(relPath) {
  const res = await esbuild.build({
    entryPoints: [join(clientDir, 'src', relPath)],
    bundle: true,
    write: false,
    format: 'esm',
    platform: 'neutral',
  });
  return import(`data:text/javascript;base64,${Buffer.from(res.outputFiles[0].text).toString('base64')}`);
}

const { QuizEngine } = await compileEsm('quiz.ts');
const { sanitizeSpeechText } = await compileEsm('engines/pronunciation_engine.ts');
const { SSW_SCENARIOS, RADICAL_BUILD_PUZZLES } = await compileEsm('features.ts');
const { STUDY_LANGUAGES, MULTILANG_BANKS, getLocalizedSkillCopy } = await compileEsm('multilang_bank.ts');
const { TRANSLATIONS, SUPPORTED_LANGUAGES } = await compileEsm('i18n.ts');

function loadJson(name) {
  return JSON.parse(readFileSync(join(dataDir, name), 'utf8'));
}

const data = {
  hiragana: loadJson('hiragana.json'),
  katakana: loadJson('katakana.json'),
  vocabulary: loadJson('vocabulary.json'),
  kanji: loadJson('kanji.json'),
  grammar: loadJson('grammar.json'),
  characters: loadJson('characters.json'),
  textbooks: loadJson('textbooks.json'),
  jlptLevels: loadJson('jlpt_levels.json'),
  campaignLevels: loadJson('campaign_levels.json'),
};

function makeProgress() {
  return {
    level: 1,
    xp: 0,
    xpToNext: 100,
    totalXp: 0,
    unlockedCharacters: [1],
    selectedCharacter: 1,
    hiraganaProgress: { total: data.hiragana.length, mastered: 0, learning: 0, unseen: data.hiragana.length, accuracy: 0 },
    katakanaProgress: { total: data.katakana.length, mastered: 0, learning: 0, unseen: data.katakana.length, accuracy: 0 },
    vocabProgress: { total: data.vocabulary.length, mastered: 0, learning: 0, unseen: data.vocabulary.length, accuracy: 0 },
    kanjiProgress: { total: data.kanji.length, mastered: 0, learning: 0, unseen: data.kanji.length, accuracy: 0 },
    grammarProgress: { total: data.grammar.length, mastered: 0, learning: 0, unseen: data.grammar.length, accuracy: 0 },
    battlesWon: 0,
    battlesLost: 0,
    totalQuizAnswered: 0,
    totalQuizCorrect: 0,
    longestStreak: 0,
    currentStreak: 0,
    quizStats: {},
    mistakes: [],
    achievements: [],
    settings: {
      bgmVolume: 0.35,
      sfxVolume: 0.65,
      bgmMuted: false,
      language: 'id',
      difficulty: 'beginner',
      showRomaji: true,
      showFurigana: true,
      showHints: true,
      screenShake: true,
      particleEffects: true,
      bloomEnabled: true,
      quizTimeLimit: 15,
      fullscreen: false,
    },
  };
}

test('All RADICAL_BUILD_PUZZLES targets exist in kanji.json', () => {
  const kanjiSet = new Set(data.kanji.map(k => k.kanji));
  assert.ok(RADICAL_BUILD_PUZZLES.length >= 16);
  for (const p of RADICAL_BUILD_PUZZLES) {
    assert.ok(kanjiSet.has(p.kanji), `Target Kanji ${p.kanji} missing in kanji.json`);
    assert.equal(p.radicals.length, 2);
    assert.ok(p.distractors.length >= 4);
  }
});

test('SSW_SCENARIOS steps & Keigo choices are well-formed', () => {
  assert.ok(SSW_SCENARIOS.length >= 3);
  for (const sc of SSW_SCENARIOS) {
    assert.ok(sc.steps.length >= 2, `${sc.id} needs >= 2 steps`);
    for (const st of sc.steps) {
      assert.ok(st.jp.length > 0 && st.romaji.length > 0 && st.id.length > 0);
      assert.equal(st.options.length, 3);
      assert.ok(st.options.some(o => o.keigoDelta > 0));
      assert.ok(st.options.some(o => o.keigoDelta < 0));
    }
  }
});

test('5 UI translation dictionaries (id/en/nl/zh/de) have complete aligned keys', () => {
  assert.equal(SUPPORTED_LANGUAGES.length, 5);
  const baseKeys = Object.keys(TRANSLATIONS.id).sort();
  assert.ok(baseKeys.length >= 120);
  for (const lang of ['en', 'nl', 'zh', 'de']) {
    const keys = Object.keys(TRANSLATIONS[lang]).sort();
    assert.deepEqual(keys, baseKeys, `Key mismatch in ${lang}`);
    for (const k of baseKeys) {
      assert.ok(String(TRANSLATIONS[lang][k]).trim().length > 0, `Empty translation ${lang}.${k}`);
    }
  }
  const html = readFileSync(join(clientDir, '..', 'web', 'index.html'), 'utf8');
  for (const m of html.matchAll(/data-i18n(?:-ph)?="([^"]+)"/g)) {
    assert.ok(m[1] in TRANSLATIONS.id, `Missing i18n key referenced in index.html: ${m[1]}`);
  }
});

test('All 9 Study Languages exist and exam banks cover Levels 1..5', () => {
  assert.equal(STUDY_LANGUAGES.length, 9);
  for (const meta of STUDY_LANGUAGES) {
    const sk = getLocalizedSkillCopy(meta.code);
    for (const label of [sk.physical, sk.defense, sk.special, sk.ultimate, sk.move_advance.label, sk.move_retreat.label, sk.move_focus.label]) {
      assert.ok(label.length > 0 && label.length <= 16, `${meta.code} skill label too long: ${label}`);
      assert.ok(!/chakra|storm/i.test(label), `${meta.code} label contains banned word: ${label}`);
    }
    if (meta.code === 'ja') continue;
    const bank = MULTILANG_BANKS[meta.code];
    assert.ok(Array.isArray(bank) && bank.length >= 26, `${meta.code} must have >= 26 curated exam items`);
    for (const lv of [1, 2, 3, 4, 5]) {
      assert.ok(bank.some(x => x.level === lv), `${meta.code} needs Level ${lv} items`);
    }
    for (const item of bank) {
      assert.ok(item.prompt && item.answer && item.explanation && item.examTag);
      assert.equal(item.distractors.length, 3);
    }
  }
});

test('QuizEngine generates valid, varied 4-option exam questions across all 9 study languages and 5 levels', () => {
  const progress = makeProgress();
  const engine = new QuizEngine(data, progress);
  for (const meta of STUDY_LANGUAGES) {
    engine.setStudyLanguage(meta.code);
    const seenTypes = new Set();
    for (const lv of [1, 2, 3, 4, 5]) {
      for (const qt of ['hiragana_read', 'vocab_translate', 'grammar_fill', 'kanji_meaning']) {
        const q = engine.generateVariedBattleQuestion(qt, lv);
        assert.equal(q.answers.length, 4);
        assert.equal(new Set(q.answers).size, 4, `${meta.code} duplicate options on ${q.id}`);
        assert.ok(q.correctIndex >= 0 && q.correctIndex < 4);
        const exp = engine.getQuestionExplanation(q);
        assert.ok(exp.explanation.length > 0);
        seenTypes.add(q.type);
      }
    }
    assert.ok(seenTypes.size >= 2, `${meta.code} should generate at least 2 varied quiz types`);
    const tierQ = engine.generateJLPTQuestion('N1');
    assert.ok(tierQ && tierQ.answers.length === 4);
  }
});

test('QuizEngine SM-2 recordAnswer updates streak, nextReview, and mastery counters', () => {
  const progress = makeProgress();
  const engine = new QuizEngine(data, progress);
  const q = engine.generateQuestion('hiragana_read', 1);
  const key = `${q.category}:${q.sourceId}`;

  engine.recordAnswer(q, true, 1800);
  engine.recordAnswer(q, true, 2100);
  assert.equal(progress.quizStats[key].timesSeen, 2);
  assert.equal(progress.quizStats[key].timesCorrect, 2);
  assert.equal(progress.quizStats[key].streak, 2);
  assert.ok(progress.quizStats[key].nextReview > Date.now());

  engine.recordAnswer(q, false, 8000);
  assert.equal(progress.quizStats[key].streak, 0);
});

test('QuizEngine JLPT Choukai preserves speaker markers for 2-speaker TTS', () => {
  const progress = makeProgress();
  const engine = new QuizEngine(data, progress);
  let foundChoukai = null;
  for (let i = 0; i < 120; i++) {
    const q = engine.generateJLPTQuestion('N5');
    if (q && q.promptSub.includes('CHOUKAI')) {
      foundChoukai = q;
      break;
    }
  }
  assert.ok(foundChoukai, 'Expected at least 1 N5 CHOUKAI question within 120 draws');
  assert.ok(foundChoukai.speakText && foundChoukai.speakText.length > 0);
  assert.match(foundChoukai.speakText, /(?:A:|B:|男の人:|女の人:|店員:|客:|先生:)/);
});

test('QuizEngine.getQuestionSubtitles emits parallel Multi-Subs for ID-JP and EN-ID pairs', () => {
  // ID-JP: Indonesian UI learning Japanese
  const progressIdJp = makeProgress();
  progressIdJp.settings.language = 'id';
  const engineJa = new QuizEngine(data, progressIdJp);
  engineJa.setStudyLanguage('ja');
  const vocabReadQ = engineJa.generateQuestion('vocab_read', 1);
  const subsJa = engineJa.getQuestionSubtitles(vocabReadQ, false);
  assert.ok(subsJa.native && subsJa.native.length > 0, 'ID-JP should have native script subtitle');
  assert.ok(subsJa.primary && subsJa.primary.includes('[ID]'), 'ID-JP vocab_read primary subtitle should prioritize ID');
  const mockHidden = engineJa.getQuestionSubtitles(vocabReadQ, true);
  assert.equal(mockHidden.primary, undefined, 'Mock exam hides translation subtitles');

  // EN UI learning Indonesian
  const progressEnId = makeProgress();
  progressEnId.settings.language = 'en';
  const engineId = new QuizEngine(data, progressEnId);
  engineId.setStudyLanguage('id');
  const idQ = engineId.generateQuestion('vocab_translate', 1);
  const subsId = engineId.getQuestionSubtitles(idQ, false);
  assert.ok(subsId.native && subsId.native.length > 0, 'EN-ID should have native Indonesian subtitle');
  assert.ok(subsId.primary && subsId.primary.includes('[EN]'), 'EN-ID primary subtitle should prioritize EN');
});

test('sanitizeSpeechText strips bracketed tags, emojis, and replaces fill-in blanks cleanly', () => {
  assert.equal(
    sanitizeSpeechText('【リスニング — JLPT N5】 🔊 わたしは＿＿＿へ行きます。'),
    'わたしは, へ行きます。',
  );
  assert.equal(sanitizeSpeechText('＿＿＿'), '');
  assert.equal(sanitizeSpeechText('Selamat pagi, apa kabar?'), 'Selamat pagi, apa kabar?');
});
