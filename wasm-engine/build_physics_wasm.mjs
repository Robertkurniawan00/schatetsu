// ============================================================================
// WebAssembly Physics Engine Compiler (Zero Dependencies)
// Emits a valid WASM v1 binary at web/dist/physics_engine.wasm with 3 exports:
//   - calc_knockback(dmg: i32, combo: i32, skill_type: i32) -> i32
//   - step_spring_vel(pos: i32, vel: i32, target: i32, stiff: i32, damp: i32) -> i32
//   - calc_parry_reflect(boss_atk: i32, combo: i32, timing_score: i32) -> i32
// ============================================================================

import { mkdirSync, writeFileSync } from 'fs';
import { dirname, join } from 'path';
import { fileURLToPath } from 'url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const outPath = join(__dirname, '..', 'web', 'dist', 'physics_engine.wasm');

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
const I32_EQ = 0x46;
const I32_ADD = 0x6a;
const I32_SUB = 0x6b;
const I32_MUL = 0x6c;
const I32_DIV_S = 0x6d;
const IF = 0x04;
const ELSE = 0x05;
const END = 0x0b;

// Types:
// 0: (i32, i32, i32) -> i32
// 1: (i32, i32, i32, i32, i32) -> i32
const typeSection = section(1, [
  ...encodeU32(2),
  0x60, 3, I32, I32, I32, 1, I32,
  0x60, 5, I32, I32, I32, I32, I32, 1, I32,
]);

// Functions: 0->type 0, 1->type 1, 2->type 0
const funcSection = section(3, [...encodeU32(3), 0, 1, 0]);

// Exports
const exportSection = section(7, [
  ...encodeU32(3),
  ...encodeStr('calc_knockback'), 0x00, 0,
  ...encodeStr('step_spring_vel'), 0x00, 1,
  ...encodeStr('calc_parry_reflect'), 0x00, 2,
]);

// fn 0: calc_knockback(dmg, combo, skill_type)
// = (dmg / 5) + (combo * 3) + (skill_type == 3 ? 36 : skill_type == 2 ? 20 : 8)
const fnKnockback = [
  0x00,
  LOCAL_GET, 0, I32_CONST, ...encodeI32(5), I32_DIV_S,
  LOCAL_GET, 1, I32_CONST, ...encodeI32(3), I32_MUL,
  I32_ADD,
  LOCAL_GET, 2, I32_CONST, ...encodeI32(3), I32_EQ,
  IF, BLOCK_I32,
    I32_CONST, ...encodeI32(36),
  ELSE,
    LOCAL_GET, 2, I32_CONST, ...encodeI32(2), I32_EQ,
    IF, BLOCK_I32,
      I32_CONST, ...encodeI32(20),
    ELSE,
      I32_CONST, ...encodeI32(8),
    END,
  END,
  I32_ADD,
  END,
];

// fn 1: step_spring_vel(pos, vel, target, stiff, damp)
// = vel + ((target - pos) * stiff / 100) - (vel * damp / 100)
const fnSpringVel = [
  0x00,
  LOCAL_GET, 1,
  LOCAL_GET, 2, LOCAL_GET, 0, I32_SUB, LOCAL_GET, 3, I32_MUL, I32_CONST, ...encodeI32(100), I32_DIV_S,
  I32_ADD,
  LOCAL_GET, 1, LOCAL_GET, 4, I32_MUL, I32_CONST, ...encodeI32(100), I32_DIV_S,
  I32_SUB,
  END,
];

// fn 2: calc_parry_reflect(boss_atk, combo, timing_score)
// = (boss_atk * (110 + timing_score + combo * 5)) / 100
const fnParryReflect = [
  0x00,
  LOCAL_GET, 0,
  I32_CONST, ...encodeI32(110),
  LOCAL_GET, 2,
  I32_ADD,
  LOCAL_GET, 1, I32_CONST, ...encodeI32(5), I32_MUL,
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
  ...wrapBody(fnKnockback),
  ...wrapBody(fnSpringVel),
  ...wrapBody(fnParryReflect),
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
const { calc_knockback, step_spring_vel, calc_parry_reflect } = mod.instance.exports;
const kb = calc_knockback(120, 4, 3);
const sv = step_spring_vel(100, 20, 200, 25, 10);
const pr = calc_parry_reflect(150, 3, 25);
console.log(`Built & verified physics_engine.wasm (${wasmBytes.length} bytes): kb=${kb}, springVel=${sv}, parry=${pr}`);
