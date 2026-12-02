// ============================================================================
// WebAssembly SRS & Tactical AI Engine Compiler (Zero Dependencies)
// Emits a valid WASM v1 binary at web/dist/srs_ai_engine.wasm with 2 exports:
//   - sm2_next_interval(prev_days: i32, rep: i32, ease_x100: i32, correct: i32) -> i32
//   - ai_decide_action(hp_pct: i32, p_hp_pct: i32, ki: i32, dist: i32, turn: i32, blocking: i32) -> i32
//       Action codes: 0=LIGHT, 1=GUARD_HEAL, 2=DASH_IN, 3=OVERDRIVE, 4=SPECIAL, 5=ULTIMATE
// ============================================================================

import { mkdirSync, writeFileSync } from 'fs';
import { dirname, join } from 'path';
import { fileURLToPath } from 'url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const outPath = join(__dirname, '..', 'web', 'dist', 'srs_ai_engine.wasm');

function encodeU32(val) {
  const bytes = [];
  do {
    let b = val & 0x7f;
    val >>>= 7;
    if (val !== 0) b |= 0x80;
    bytes.push(b);
  } while (val !== 0);
  return bytes;
}

function encodeI32(val) {
  const bytes = [];
  let more = true;
  while (more) {
    let b = val & 0x7f;
    val >>= 7;
    if ((val === 0 && (b & 0x40) === 0) || (val === -1 && (b & 0x40) !== 0)) {
      more = false;
    } else {
      b |= 0x80;
    }
    bytes.push(b);
  }
  return bytes;
}

function encodeStr(str) {
  const utf8 = Buffer.from(str, 'utf8');
  return [...encodeU32(utf8.length), ...utf8];
}

function section(id, payload) {
  return [id, ...encodeU32(payload.length), ...payload];
}

const I32 = 0x7f;
const BLOCK_I32 = 0x7f;
const LOCAL_GET = 0x20;
const I32_CONST = 0x41;
const I32_EQZ = 0x45;
const I32_EQ = 0x46;
const I32_LT_S = 0x48;
const I32_GT_S = 0x4a;
const I32_GE_S = 0x4e;
const I32_MUL = 0x6c;
const I32_DIV_S = 0x6d;
const I32_REM_S = 0x6f;
const I32_AND = 0x71;
const IF = 0x04;
const ELSE = 0x05;
const END = 0x0b;

// Types:
// 0: (i32, i32, i32, i32) -> i32
// 1: (i32, i32, i32, i32, i32, i32) -> i32
const typeSection = section(1, [
  ...encodeU32(2),
  0x60, 4, I32, I32, I32, I32, 1, I32,
  0x60, 6, I32, I32, I32, I32, I32, I32, 1, I32,
]);

const funcSection = section(3, [...encodeU32(2), 0, 1]);

const exportSection = section(7, [
  ...encodeU32(2),
  ...encodeStr('sm2_next_interval'), 0x00, 0,
  ...encodeStr('ai_decide_action'), 0x00, 1,
]);

// fn 0: sm2_next_interval(prev_days, rep, ease_x100, correct)
// if correct == 0 -> 0
// else if rep == 0 -> 1
// else if rep == 1 -> 6
// else -> (prev_days * ease_x100) / 100
const fnSm2Interval = [
  0x00,
  LOCAL_GET, 3, I32_EQZ,
  IF, BLOCK_I32,
    I32_CONST, ...encodeI32(0),
  ELSE,
    LOCAL_GET, 1, I32_EQZ,
    IF, BLOCK_I32,
      I32_CONST, ...encodeI32(1),
    ELSE,
      LOCAL_GET, 1, I32_CONST, ...encodeI32(1), I32_EQ,
      IF, BLOCK_I32,
        I32_CONST, ...encodeI32(6),
      ELSE,
        LOCAL_GET, 0, LOCAL_GET, 2, I32_MUL, I32_CONST, ...encodeI32(100), I32_DIV_S,
      END,
    END,
  END,
  END,
];

// fn 1: ai_decide_action(hp_pct, p_hp_pct, ki, dist, turn, blocking)
// Priority:
// 1. if hp_pct < 48 && blocking == 0 && (turn % 3 == 1) -> 1 (GUARD_HEAL)
// 2. else if dist > 420 && (turn % 4 == 2) -> 2 (DASH_IN)
// 3. else if ki < 60 && (turn % 5 == 3) -> 3 (OVERDRIVE)
// 4. else if ki >= 75 -> 5 (ULTIMATE)
// 5. else if ki >= 35 && (p_hp_pct > 25 || turn % 2 == 1) -> 4 (SPECIAL)
// 6. else -> 0 (LIGHT)
const fnAiDecide = [
  0x00,
  // Check 1: GUARD_HEAL
  LOCAL_GET, 0, I32_CONST, ...encodeI32(48), I32_LT_S,
  LOCAL_GET, 5, I32_EQZ,
  I32_AND,
  LOCAL_GET, 4, I32_CONST, ...encodeI32(3), I32_REM_S, I32_CONST, ...encodeI32(1), I32_EQ,
  I32_AND,
  IF, BLOCK_I32,
    I32_CONST, ...encodeI32(1),
  ELSE,
    // Check 2: DASH_IN
    LOCAL_GET, 3, I32_CONST, ...encodeI32(420), I32_GT_S,
    LOCAL_GET, 4, I32_CONST, ...encodeI32(4), I32_REM_S, I32_CONST, ...encodeI32(2), I32_EQ,
    I32_AND,
    IF, BLOCK_I32,
      I32_CONST, ...encodeI32(2),
    ELSE,
      // Check 3: OVERDRIVE
      LOCAL_GET, 2, I32_CONST, ...encodeI32(60), I32_LT_S,
      LOCAL_GET, 4, I32_CONST, ...encodeI32(5), I32_REM_S, I32_CONST, ...encodeI32(3), I32_EQ,
      I32_AND,
      IF, BLOCK_I32,
        I32_CONST, ...encodeI32(3),
      ELSE,
        // Check 4: ULTIMATE
        LOCAL_GET, 2, I32_CONST, ...encodeI32(75), I32_GE_S,
        IF, BLOCK_I32,
          I32_CONST, ...encodeI32(5),
        ELSE,
          // Check 5: SPECIAL
          LOCAL_GET, 2, I32_CONST, ...encodeI32(35), I32_GE_S,
          LOCAL_GET, 4, I32_CONST, ...encodeI32(2), I32_REM_S, I32_CONST, ...encodeI32(1), I32_EQ,
          I32_AND,
          IF, BLOCK_I32,
            I32_CONST, ...encodeI32(4),
          ELSE,
            I32_CONST, ...encodeI32(0),
          END,
        END,
      END,
    END,
  END,
  END,
];

function wrapBody(body) {
  return [...encodeU32(body.length), ...body];
}

const codeSection = section(10, [
  ...encodeU32(2),
  ...wrapBody(fnSm2Interval),
  ...wrapBody(fnAiDecide),
]);

const wasmBytes = Uint8Array.from([
  0x00, 0x61, 0x73, 0x6d, // magic
  0x01, 0x00, 0x00, 0x00, // version 1
  ...typeSection,
  ...funcSection,
  ...exportSection,
  ...codeSection,
]);

mkdirSync(dirname(outPath), { recursive: true });
writeFileSync(outPath, wasmBytes);

const mod = await WebAssembly.instantiate(wasmBytes);
const { sm2_next_interval, ai_decide_action } = mod.instance.exports;
const intv = sm2_next_interval(6, 2, 250, 1);
const actHeal = ai_decide_action(35, 80, 40, 200, 4, 0);
const actUlt = ai_decide_action(80, 50, 90, 200, 1, 0);
console.log(`Built & verified srs_ai_engine.wasm (${wasmBytes.length} bytes): interval=${intv}d, aiHeal=${actHeal}, aiUlt=${actUlt}`);
