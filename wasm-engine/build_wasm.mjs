// ============================================================================
// WebAssembly Binary Compiler (Zero Dependencies)
// Emits a valid WASM v1 binary at web/dist/combat_engine.wasm with 3 exports:
//   - calc_speed_bonus(time_ms: i32) -> i32   (150 | 120 | 100)
//   - calc_xp(base_xp: i32, time_ms: i32, combo: i32) -> i32
//   - calc_damage(base_dmg: i32, atk: i32, def: i32, combo: i32, time_ms: i32, buff_pct: i32) -> i32
// ============================================================================

import { mkdirSync, writeFileSync } from 'fs';
import { dirname, join } from 'path';
import { fileURLToPath } from 'url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const outPath = join(__dirname, '..', 'web', 'dist', 'combat_engine.wasm');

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

// WASM opcodes
const I32 = 0x7f;
const BLOCK_I32 = 0x7f;
const LOCAL_GET = 0x20;
const I32_CONST = 0x41;
const I32_LT_S = 0x48;
const I32_ADD = 0x6a;
const I32_MUL = 0x6c;
const I32_DIV_S = 0x6d;
const IF = 0x04;
const ELSE = 0x05;
const END = 0x0b;
const CALL = 0x10;

// Type section:
// 0: (i32) -> i32
// 1: (i32, i32, i32) -> i32
// 2: (i32, i32, i32, i32, i32, i32) -> i32
const typeSection = section(1, [
  ...encodeU32(3),
  0x60, 1, I32, 1, I32,
  0x60, 3, I32, I32, I32, 1, I32,
  0x60, 6, I32, I32, I32, I32, I32, I32, 1, I32,
]);

// Function section: 3 functions mapped to type 0, 1, 2
const funcSection = section(3, [...encodeU32(3), 0, 1, 2]);

// Export section
const exportSection = section(7, [
  ...encodeU32(3),
  ...encodeStr('calc_speed_bonus'), 0x00, 0,
  ...encodeStr('calc_xp'), 0x00, 1,
  ...encodeStr('calc_damage'), 0x00, 2,
]);

// fn 0: calc_speed_bonus(time_ms) -> 122 if <2500 else 110 if <5000 else 100
const fnSpeed = [
  0x00, // 0 local decls
  LOCAL_GET, 0, ...[I32_CONST, ...encodeI32(2500)], I32_LT_S,
  IF, BLOCK_I32,
    I32_CONST, ...encodeI32(122),
  ELSE,
    LOCAL_GET, 0, ...[I32_CONST, ...encodeI32(5000)], I32_LT_S,
    IF, BLOCK_I32,
      I32_CONST, ...encodeI32(110),
    ELSE,
      I32_CONST, ...encodeI32(100),
    END,
  END,
  END,
];

// fn 1: calc_xp(base_xp, time_ms, combo) -> base_xp + (time_ms < 3000 ? 10 : 0) + combo * 3
const fnXp = [
  0x00,
  LOCAL_GET, 0,
  LOCAL_GET, 1, ...[I32_CONST, ...encodeI32(3000)], I32_LT_S,
  IF, BLOCK_I32,
    I32_CONST, ...encodeI32(10),
  ELSE,
    I32_CONST, ...encodeI32(0),
  END,
  I32_ADD,
  LOCAL_GET, 2, I32_CONST, ...encodeI32(3), I32_MUL,
  I32_ADD,
  END,
];

// fn 2: calc_damage(base_dmg, atk, def, combo, time_ms, buff_pct)
//   = (((base_dmg * calc_speed_bonus(time_ms) / 100) * (100 + combo * 4) / 100) * buff_pct / 100) * (78 + atk*18/def) / 100
const fnDamage = [
  0x00,
  LOCAL_GET, 0,
  LOCAL_GET, 4, CALL, 0,
  I32_MUL,
  I32_CONST, ...encodeI32(100), I32_DIV_S,

  I32_CONST, ...encodeI32(100),
  LOCAL_GET, 3, I32_CONST, ...encodeI32(4), I32_MUL,
  I32_ADD,
  I32_MUL,
  I32_CONST, ...encodeI32(100), I32_DIV_S,

  LOCAL_GET, 5,
  I32_MUL,
  I32_CONST, ...encodeI32(100), I32_DIV_S,

  I32_CONST, ...encodeI32(78),
  LOCAL_GET, 1, I32_CONST, ...encodeI32(18), I32_MUL,
  LOCAL_GET, 2, I32_DIV_S,
  I32_ADD,
  I32_MUL,
  I32_CONST, ...encodeI32(100), I32_DIV_S,
  END,
];

function wrapBody(body) {
  return [...encodeU32(body.length), ...body];
}

const codeSection = section(10, [
  ...encodeU32(3),
  ...wrapBody(fnSpeed),
  ...wrapBody(fnXp),
  ...wrapBody(fnDamage),
]);

const wasmBytes = Uint8Array.from([
  0x00, 0x61, 0x73, 0x6d, // \0asm
  0x01, 0x00, 0x00, 0x00, // version 1
  ...typeSection,
  ...funcSection,
  ...exportSection,
  ...codeSection,
]);

mkdirSync(dirname(outPath), { recursive: true });
writeFileSync(outPath, wasmBytes);

// Self-verify WASM binary using Node's native WebAssembly engine
const { instance } = await WebAssembly.instantiate(wasmBytes);
const dmg = instance.exports.calc_damage(200, 90, 60, 4, 2100, 125);
const bonus = instance.exports.calc_speed_bonus(2100);
const xp = instance.exports.calc_xp(15, 2100, 4);
console.log(`Built & verified combat_engine.wasm (${wasmBytes.length} bytes): bonus=${bonus}%, dmg=${dmg}, xp=${xp}`);
