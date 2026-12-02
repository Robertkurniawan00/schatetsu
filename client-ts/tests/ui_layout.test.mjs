import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import esbuild from 'esbuild';

const __dirname = dirname(fileURLToPath(import.meta.url));
const clientDir = join(__dirname, '..');
const rootDir = join(clientDir, '..');
const webDir = join(rootDir, 'web');
const dataDir = join(rootDir, 'data');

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

const { STUDY_LANGUAGES } = await compileEsm('multilang_bank.ts');
const { getRoleplayScenarios } = await compileEsm('features.ts');
const { TRANSLATIONS, SUPPORTED_LANGUAGES } = await compileEsm('i18n.ts');

const html = readFileSync(join(webDir, 'index.html'), 'utf8');
const css = readFileSync(join(webDir, 'schatetsu.css'), 'utf8');
const manifest = JSON.parse(readFileSync(join(webDir, 'manifest.json'), 'utf8'));
const swJs = readFileSync(join(webDir, 'sw.js'), 'utf8');

test('Cache busting versions and brand filenames align cleanly across Schatetsu assets', () => {
  assert.match(html, /href="schatetsu\.css\?v=34"/);
  assert.match(html, /src="dist\/schatetsu\.bundle\.js\?v=34"/);
  assert.equal(manifest.start_url, '/?v=34');
  assert.match(swJs, /schatetsu-v34/);
  assert.ok(css.includes('::-ms-reveal'), 'Missing ::-ms-reveal override to prevent duplicate password eye icons');
  assert.equal(html.includes('fonts.googleapis.com'), false, 'Blocking external Google Fonts must not stall WebView2 startup');
  for (const legacyFile of [
    'nihongo-senshi.exe',
    'nihongo_senshi.py',
    'web/nihongo.css',
    'web/dist/nihongo.bundle.js',
    'db/nihongo_schema.sql',
    'db/nihongo_senshi.db',
  ]) {
    assert.equal(existsSync(join(rootDir, legacyFile)), false, `Legacy brand file still exists: ${legacyFile}`);
  }
});

test('Tactical battle HUD & expanded Options controls exist cleanly in index.html', () => {
  const requiredIds = [
    'battle-p1-statuses',
    'battle-cpu-statuses',
    'battle-event-pill',
    'fever-meter-pill',
    'btn-mecha-parry',
    'btn-mecha-emote',
    'set-tts-rate',
    'btn-test-voice',
    'set-voice-status',
    'set-quiz-timer',
    'set-auto-advance',
    'set-vfx-level',
    'set-keyhints-toggle',
    'set-cur-pin',
    'set-new-pin',
    'btn-change-pin',
    'btn-clear-cache',
  ];
  for (const id of requiredIds) {
    assert.ok(html.includes(`id="${id}"`), `Missing element #${id} in web/index.html`);
  }
});

test('60-level Campaign and 6 Arc pills are configured consistently', () => {
  const camp = JSON.parse(readFileSync(join(dataDir, 'campaign_levels.json'), 'utf8'));
  assert.equal(camp.length, 60);
  for (let i = 1; i <= 60; i++) {
    assert.equal(camp[i - 1].level, i, `Campaign stage ${i} out of order`);
  }
  assert.ok(html.includes('data-campaign-arc="6"'), 'Missing Arc 6 filter button in web/index.html');
  assert.equal(existsSync(join(webDir, 'assets', 'stages')), false, 'Unused stage JPG folder should remain removed');
});

test('Back buttons do not render arrow glyphs inside bounded boxes', () => {
  const backButtons = [...html.matchAll(/<button[^>]*class="[^"]*btn-back[^"]*"[^>]*>([\s\S]*?)<\/button>/g)];
  assert.ok(backButtons.length >= 6, 'Expected at least 6 .btn-back controls');
  for (const match of backButtons) {
    const label = match[1].trim();
    assert.ok(!/[←→⬅➜]/.test(label), `Unexpected arrow symbol in .btn-back label: ${label}`);
  }
});

test('Critical CSS rules for HUD non-overlap, status strips, and Fever meter exist', () => {
  for (const selector of [
    '.status-strip',
    '.status-badge--burn',
    '.battle-event-pill',
    '.fever-pill.is-overdrive',
    'html.hide-key-hints',
    '.gate-remember-row',
  ]) {
    assert.ok(css.includes(selector), `Missing CSS selector ${selector} in web/schatetsu.css`);
  }
});

test('All 9 study languages have multi-step roleplay scenarios and enriched packs', () => {
  assert.equal(STUDY_LANGUAGES.length, 9);
  for (const lang of STUDY_LANGUAGES) {
    const scenarios = getRoleplayScenarios(lang.code);
    assert.ok(scenarios.length >= (lang.code === 'ja' ? 3 : 2), `${lang.code} should have >= 2 roleplay scenarios`);
    for (const sc of scenarios) {
      assert.ok(sc.steps.length >= (lang.code === 'ja' ? 2 : 3), `${lang.code}:${sc.id} needs >= 3 steps`);
      for (const st of sc.steps) {
        assert.equal(st.options.length, 3, `${lang.code}:${sc.id} needs 3 dialogue options`);
      }
    }
    if (lang.code !== 'ja') {
      const pack = JSON.parse(readFileSync(join(dataDir, `lang_${lang.code}.json`), 'utf8'));
      assert.ok(Array.isArray(pack) && pack.length >= 54, `data/lang_${lang.code}.json should have >= 54 entries (found ${pack.length})`);
      const seen = new Set();
      for (const item of pack) {
        assert.ok(
          item.id && item.prompt && item.answer && Array.isArray(item.distractors) && item.distractors.length >= 3 && item.meaning_id && item.meaning_en,
          `Invalid entry in lang_${lang.code}.json`,
        );
        assert.ok(!seen.has(item.prompt), `Duplicate prompt ${item.prompt} in lang_${lang.code}.json`);
        seen.add(item.prompt);
      }
    }
  }
});

test('i18n dictionaries maintain identical keys and non-legacy partner assist labels', () => {
  const baseKeys = Object.keys(TRANSLATIONS.id).sort();
  for (const lang of SUPPORTED_LANGUAGES) {
    const code = typeof lang === 'string' ? lang : lang.code;
    assert.deepEqual(Object.keys(TRANSLATIONS[code]).sort(), baseKeys, `Key mismatch for i18n language ${code}`);
    assert.ok(!/Lompat Lucu|Cute Hop|Vrolijke Sprong|Süßer Sprung/.test(TRANSLATIONS[code]['battle.emote']), `Old emote label in ${code}`);
  }
});
