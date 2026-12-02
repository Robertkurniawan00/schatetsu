import { existsSync, readFileSync, statSync } from 'fs';
import { dirname, join } from 'path';
import { fileURLToPath } from 'url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const rootDir = join(__dirname, '..');

const artifacts = [
  { name: 'Web Entry HTML', path: 'web/index.html', type: 'html' },
  { name: 'Game Stylesheet CSS', path: 'web/schatetsu.css', type: 'css' },
  { name: 'Bundled TypeScript Engine', path: 'web/dist/schatetsu.bundle.js', type: 'js' },
  { name: 'WebAssembly Combat Engine', path: 'web/dist/combat_engine.wasm', type: 'wasm' },
  { name: 'WebAssembly Physics Engine', path: 'web/dist/physics_engine.wasm', type: 'wasm' },
  { name: 'WebAssembly SRS/AI Engine', path: 'web/dist/srs_ai_engine.wasm', type: 'wasm' },
  { name: '2D Physics Sim Engine', path: 'client-ts/src/engines/physics_sim.ts', type: 'ts' },
  { name: 'Pronunciation & Shadowing', path: 'client-ts/src/engines/pronunciation_engine.ts', type: 'ts' },
  { name: 'Rhythm Timing Engine', path: 'client-ts/src/engines/rhythm_engine.ts', type: 'ts' },
  { name: 'GPU WebGL Aura Engine', path: 'client-ts/src/engines/webgl_fx.ts', type: 'ts' },
  { name: 'GLSL WebGL2 Shaders', path: 'client-ts/src/shaders.ts', type: 'ts' },
  { name: 'Hiragana Database', path: 'data/hiragana.json', type: 'json' },
  { name: 'Katakana Database', path: 'data/katakana.json', type: 'json' },
  { name: 'Vocabulary Database', path: 'data/vocabulary.json', type: 'json' },
  { name: 'Kanji Database', path: 'data/kanji.json', type: 'json' },
  { name: 'Grammar Database', path: 'data/grammar.json', type: 'json' },
  { name: 'Textbooks (3-Level) DB', path: 'data/textbooks.json', type: 'json' },
  { name: 'JLPT N5-N1 Games DB', path: 'data/jlpt_levels.json', type: 'json' },
  { name: '60-Level Campaign DB', path: 'data/campaign_levels.json', type: 'json' },
  { name: 'Fighters Database', path: 'data/characters.json', type: 'json' },
  { name: 'Go HTTP/SRS Server', path: 'server/main.go', type: 'go' },
  { name: 'Go WebSocket Hub', path: 'server/ws_hub.go', type: 'go' },
  { name: 'Go Server Binary', path: 'schatetsu.exe', type: 'bin' },
  { name: 'C# .NET 8 Validator', path: 'dotnet-validator/Program.cs', type: 'cs' },
  { name: 'SQLite Schema', path: 'db/schatetsu_schema.sql', type: 'sql' },
  { name: 'Python Desktop Host', path: 'schatetsu.py', type: 'py' },
  { name: 'Python Analytics Engine', path: 'python/curriculum_analytics.py', type: 'py' },
];

console.log('\n=== SCHATETSU POLYGLOT ARTIFACT AUDIT ===\n');
let failed = 0;

for (const art of artifacts) {
  const fullPath = join(rootDir, art.path);
  if (!existsSync(fullPath)) {
    console.log(`[MISSING] ${art.name.padEnd(28)} (${art.path})`);
    failed++;
    continue;
  }

  const size = statSync(fullPath).size;
  let extra = `${size.toLocaleString()} bytes`;

  if (art.type === 'json') {
    try {
      const parsed = JSON.parse(readFileSync(fullPath, 'utf8'));
      const count = Array.isArray(parsed) ? parsed.length : Object.keys(parsed).length;
      extra += ` | ${count} entries`;
    } catch (err) {
      console.log(`[ERROR]   ${art.name.padEnd(28)} Invalid JSON: ${err.message}`);
      failed++;
      continue;
    }
  }

  console.log(`[READY]   ${art.name.padEnd(28)} ${extra}`);
}

console.log(`\nSummary: ${artifacts.length - failed}/${artifacts.length} artifacts READY.\n`);
process.exit(failed > 0 ? 1 : 0);
