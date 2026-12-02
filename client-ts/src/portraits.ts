// ============================================================================
// SCHATETSU — Kawaii Chibi Mecha Portrait Generator (89 Mecha Fighters)
// Crisp vector pop-art SD Chibi Mecha portraits for Hero-Mecha & Rival-Bot
// ============================================================================

import { CharacterData, ELEMENT_COLORS, ELEMENT_GLOW_COLORS } from './types';

const portraitCache = new Map<number, string>();

const INK = '#2A2438';

function shadeHex(hex: string, amount: number): string {
  const clean = hex.replace('#', '');
  const full = clean.length === 3 ? clean.split('').map(c => c + c).join('') : clean;
  const num = parseInt(full, 16);
  const r = Math.max(0, Math.min(255, ((num >> 16) & 0xff) + amount));
  const g = Math.max(0, Math.min(255, ((num >> 8) & 0xff) + amount));
  const b = Math.max(0, Math.min(255, (num & 0xff) + amount));
  return `#${((r << 16) | (g << 8) | b).toString(16).padStart(6, '0')}`;
}

function roundRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
): void {
  const rad = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.lineTo(x + w - rad, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + rad);
  ctx.lineTo(x + w, y + h - rad);
  ctx.quadraticCurveTo(x + w, y + h, x + w - rad, y + h);
  ctx.lineTo(x + rad, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - rad);
  ctx.lineTo(x, y + rad);
  ctx.quadraticCurveTo(x, y, x + rad, y);
  ctx.closePath();
}

function drawCrest(
  ctx: CanvasRenderingContext2D,
  char: CharacterData,
  accent: string,
): void {
  const style = char.appearance.style;
  ctx.save();
  ctx.strokeStyle = INK;
  ctx.lineWidth = 5;
  ctx.lineJoin = 'round';

  if (style === 'onmyoji' || style === 'yamabushi' || char.element === 'dark' || char.id % 5 === 4) {
    // Cute curved Oni-Bot horns
    ctx.fillStyle = '#FFD166';
    ctx.beginPath();
    ctx.moveTo(78, 66);
    ctx.quadraticCurveTo(60, 28, 92, 24);
    ctx.lineTo(98, 62);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(162, 66);
    ctx.quadraticCurveTo(180, 28, 148, 24);
    ctx.lineTo(142, 62);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else if (style === 'ninja' || style === 'monk' || char.id % 5 === 2) {
    // Bunny / Kitsune cyber ears
    ctx.fillStyle = accent;
    [-1, 1].forEach(dir => {
      ctx.beginPath();
      ctx.ellipse(120 + dir * 32, 38, 12, 24, dir * 0.28, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    });
  } else if (style === 'scholar' || style === 'miko' || char.id % 5 === 3) {
    // Dual cute ball antennae + forehead gem
    [-1, 1].forEach(dir => {
      ctx.beginPath();
      ctx.moveTo(120 + dir * 24, 58);
      ctx.lineTo(120 + dir * 34, 28);
      ctx.stroke();
      ctx.fillStyle = '#FFD166';
      ctx.beginPath();
      ctx.arc(120 + dir * 34, 25, 8, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    });
  } else {
    // Signature Cat-Ear V-Fin Crest
    ctx.fillStyle = '#FFD166';
    ctx.beginPath();
    ctx.moveTo(86, 62);
    ctx.lineTo(66, 28);
    ctx.lineTo(106, 52);
    ctx.lineTo(120, 38);
    ctx.lineTo(134, 52);
    ctx.lineTo(174, 28);
    ctx.lineTo(154, 62);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }
  ctx.restore();
}

function drawVisorExpression(
  ctx: CanvasRenderingContext2D,
  id: number,
  ledColor: string,
): void {
  const mode = id % 6;
  ctx.save();
  ctx.strokeStyle = ledColor;
  ctx.fillStyle = ledColor;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  if (mode === 0) {
    // Classic cute glowing oval eyes w/ white sparkle
    [-20, 20].forEach(ox => {
      ctx.beginPath();
      ctx.ellipse(120 + ox, 114, 9, 12, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.arc(120 + ox - 3, 109, 3.6, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = ledColor;
    });
  } else if (mode === 1) {
    // ^ ^ happy arcs
    ctx.lineWidth = 5.5;
    [-20, 20].forEach(ox => {
      ctx.beginPath();
      ctx.moveTo(120 + ox - 11, 119);
      ctx.lineTo(120 + ox, 106);
      ctx.lineTo(120 + ox + 11, 119);
      ctx.stroke();
    });
  } else if (mode === 2) {
    // > < playful battle eyes
    ctx.strokeStyle = '#FFD166';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(91, 105);
    ctx.lineTo(106, 114);
    ctx.lineTo(91, 123);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(149, 105);
    ctx.lineTo(134, 114);
    ctx.lineTo(149, 123);
    ctx.stroke();
  } else if (mode === 3) {
    // ★ ★ star parry eyes
    ctx.fillStyle = '#FFD166';
    ctx.font = 'bold 26px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('★', 98, 115);
    ctx.fillText('★', 142, 115);
  } else if (mode === 4) {
    // Numeric visor "1001" / "0110"
    ctx.font = '800 22px "JetBrains Mono", monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const codes = ['1001', '0110', '8901', '1010'];
    ctx.fillText(codes[id % codes.length], 120, 115);
  } else {
    // Cute wide pill eyes + tiny grin
    [-20, 20].forEach(ox => {
      roundRectPath(ctx, 120 + ox - 7, 103, 14, 21, 7);
      ctx.fill();
      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.arc(120 + ox - 2, 108, 3, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = ledColor;
    });
  }
  ctx.restore();
}

/**
 * Generate a cached Data URL Kawaii Chibi Mecha portrait (240x240)
 */
export function getCharacterPortraitUrl(char: CharacterData): string {
  const cached = portraitCache.get(char.id);
  if (cached) return cached;

  const canvas = document.createElement('canvas');
  canvas.width = 240;
  canvas.height = 240;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';

  const elemHex = ELEMENT_COLORS[char.element] || '#FF5C77';
  const glowHex = ELEMENT_GLOW_COLORS[char.element] || '#5CF2C4';

  const isDarkBody = char.element === 'dark' || char.appearance.style === 'onmyoji';
  const shellMain = isDarkBody
    ? '#8E6CEF'
    : char.id % 4 === 0
      ? '#FFFFFF'
      : shadeHex(elemHex, 78);
  const chestColor = isDarkBody ? '#FFD166' : elemHex;
  const ledColor = isDarkBody ? '#FFD166' : char.id % 3 === 1 ? '#5CF2C4' : glowHex;

  // 1. Pastel Background
  const bg = ctx.createLinearGradient(0, 0, 0, 240);
  bg.addColorStop(0, shadeHex(elemHex, 130));
  bg.addColorStop(1, shadeHex(elemHex, 92));
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 240, 240);

  // Subtle polka dots in background
  ctx.fillStyle = 'rgba(42, 36, 56, 0.08)';
  for (let gx = 20; gx < 240; gx += 32) {
    for (let gy = 20; gy < 240; gy += 32) {
      ctx.beginPath();
      ctx.arc(gx, gy, 3.2, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Soft white spotlight circle behind mecha
  ctx.fillStyle = 'rgba(255, 255, 255, 0.55)';
  ctx.beginPath();
  ctx.arc(120, 128, 86, 0, Math.PI * 2);
  ctx.fill();

  // 2. Hero Scarf Wrap behind shoulders
  ctx.fillStyle = char.id % 2 === 0 ? '#FF5C77' : elemHex;
  ctx.strokeStyle = INK;
  ctx.lineWidth = 5;
  roundRectPath(ctx, 64, 152, 112, 24, 12);
  ctx.fill();
  ctx.stroke();

  // 3. Chibi Torso + Chest Core
  ctx.fillStyle = shellMain;
  roundRectPath(ctx, 68, 166, 104, 72, 28);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = chestColor;
  roundRectPath(ctx, 84, 178, 72, 38, 14);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#FFD166';
  ctx.beginPath();
  ctx.arc(120, 197, 11, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // 4. Crest / Ears / Horns
  drawCrest(ctx, char, chestColor);

  // 5. Big SD Chibi Helmet
  ctx.fillStyle = shellMain;
  ctx.strokeStyle = INK;
  ctx.lineWidth = 5.5;
  roundRectPath(ctx, 48, 56, 144, 112, 50);
  ctx.fill();
  ctx.stroke();

  // Side headphone pods
  ctx.fillStyle = chestColor;
  roundRectPath(ctx, 36, 94, 18, 40, 9);
  ctx.fill();
  ctx.stroke();
  roundRectPath(ctx, 186, 94, 18, 40, 9);
  ctx.fill();
  ctx.stroke();

  // Glossy visor
  ctx.fillStyle = INK;
  roundRectPath(ctx, 66, 84, 108, 58, 22);
  ctx.fill();

  // Visor highlight
  ctx.fillStyle = 'rgba(255, 255, 255, 0.12)';
  roundRectPath(ctx, 74, 90, 92, 12, 6);
  ctx.fill();

  // Rosy pink cheeks!
  ctx.fillStyle = 'rgba(255, 130, 160, 0.78)';
  ctx.beginPath();
  ctx.ellipse(82, 130, 10, 5.5, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(158, 130, 10, 5.5, 0, 0, Math.PI * 2);
  ctx.fill();

  // Expressive LED Eyes
  drawVisorExpression(ctx, char.id, ledColor);

  const url = canvas.toDataURL('image/png');
  portraitCache.set(char.id, url);
  return url;
}
