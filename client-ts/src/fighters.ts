// ============================================================================
// SCHATETSU — Kawaii Chibi Mecha Spring-Physics Arena & Fighter Renderer
// 60FPS vector pop-art engine (Hero-Mecha & Rival-Bot silhouettes + 89 flavors)
// ============================================================================

import {
  CharacterData,
  ELEMENT_COLORS,
  ELEMENT_GLOW_COLORS,
  FighterState,
  SkillType,
} from './types';

export interface StageTheme {
  id: string;
  name: string;
  nameJp: string;
  skyTop: string;
  skyMid: string;
  skyBot: string;
  floorTop: string;
  floorBot: string;
  accent: string;
}

export const STAGES: StageTheme[] = [
  {
    id: 'shrine',
    name: 'Sakura Dojo Courtyard',
    nameJp: '桜道場',
    skyTop: '#BCE6FF',
    skyMid: '#DFF4FF',
    skyBot: '#FFF3E6',
    floorTop: '#F4DFC8',
    floorBot: '#FFEEDB',
    accent: '#FF5C77',
  },
  {
    id: 'tokyo',
    name: 'Neo Tokyo Rooftop',
    nameJp: 'ネオ東京',
    skyTop: '#C9E7FF',
    skyMid: '#E8F3FF',
    skyBot: '#F3E9FF',
    floorTop: '#DCE7F7',
    floorBot: '#EFF5FF',
    accent: '#5CA4FF',
  },
  {
    id: 'volcano',
    name: 'Sunset Kazan Courtyard',
    nameJp: '夕焼け火山',
    skyTop: '#FFD2B8',
    skyMid: '#FFE6CE',
    skyBot: '#FFF5E0',
    floorTop: '#F3D2BE',
    floorBot: '#FFEBD9',
    accent: '#FF5C77',
  },
  {
    id: 'bamboo',
    name: 'Emerald Bamboo Garden',
    nameJp: '翡翠竹林',
    skyTop: '#CBEFDD',
    skyMid: '#E3F8ED',
    skyBot: '#FFF9F0',
    floorTop: '#E2E9D5',
    floorBot: '#F2F6EA',
    accent: '#38D9A9',
  },
];

// ---------------------------------------------------------------------------
// 2nd-Order Underdamped Spring Physics Helper
// ---------------------------------------------------------------------------
class Spring {
  value: number;
  target: number;
  velocity = 0;
  stiffness: number;
  damping: number;

  constructor(value: number, stiffness = 240, damping = 16) {
    this.value = value;
    this.target = value;
    this.stiffness = stiffness;
    this.damping = damping;
  }

  set(target: number): void {
    this.target = target;
  }

  impulse(v: number): void {
    this.velocity += v;
  }

  snap(val: number): void {
    this.value = val;
    this.target = val;
    this.velocity = 0;
  }

  update(dt: number): number {
    const force = (this.target - this.value) * this.stiffness;
    const damp = this.velocity * this.damping;
    this.velocity += (force - damp) * dt;
    this.value += this.velocity * dt;
    return this.value;
  }
}

type FaceExpr = 'normal' | 'happy' | 'attack' | 'guard' | 'star' | 'hurt' | 'dizzy' | 'angry';

interface FighterRig {
  x: Spring;
  y: Spring;
  scaleX: Spring;
  scaleY: Spring;
  rot: Spring;
  weaponAngle: Spring;
  shieldScale: Spring;
  blinkTimer: number;
  isBlinking: boolean;
  face: FaceExpr;
  lastAnim: string;
  attackPhase: number;
  attackTimer: number;
  telegraphActive: boolean;
  stunTimer: number;
  scarfNodes: Array<{ x: number; y: number }>;
}

interface KawaiiParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  color: string;
  type: 'star' | 'dust' | 'heart';
  life: number;
  maxLife: number;
  rot: number;
}

interface FloatText {
  x: number;
  y: number;
  vy: number;
  text: string;
  color: string;
  size: number;
  life: number;
}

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

export class FighterRenderer {
  private petals: Array<{ x: number; y: number; vx: number; vy: number; size: number; rot: number; vrot: number; sway: number }> = [];
  private clouds = [
    { x: 110, y: 58, s: 1.0, speed: 7 },
    { x: 460, y: 42, s: 0.85, speed: 5 },
    { x: 820, y: 66, s: 1.15, speed: 8 },
  ];

  private rigs: Record<'p1' | 'cpu', FighterRig> = {
    p1: this.createRig(),
    cpu: this.createRig(),
  };

  private particles: KawaiiParticle[] = [];
  private floatTexts: FloatText[] = [];
  private afterimages: Array<{ x: number; y: number; life: number; maxLife: number; color: string }> = [];
  private slashArc = { active: false, t: 0, x: 0, y: 0, color: '#FF5C77' };
  private parryRing = { active: false, t: 0, x: 0, y: 0 };
  private hitStopTimer = 0;
  private screenShake = 0;
  private lastW = 900;
  private lastH = 400;
  private lastP1X = 0;
  private lastCpuX = 0;

  private getHomeX(side: 'p1' | 'cpu'): number {
    if (side === 'p1') return this.lastP1X > 0 ? this.lastP1X : this.lastW * 0.27;
    return this.lastCpuX > 0 ? this.lastCpuX : this.lastW * 0.73;
  }

  constructor() {
    for (let i = 0; i < 18; i++) {
      this.petals.push({
        x: Math.random() * 1200,
        y: Math.random() * 440,
        size: 5 + Math.random() * 5,
        vx: -18 - Math.random() * 20,
        vy: 14 + Math.random() * 16,
        rot: Math.random() * Math.PI * 2,
        vrot: (Math.random() - 0.5) * 3,
        sway: Math.random() * Math.PI * 2,
      });
    }
  }

  private createRig(): FighterRig {
    return {
      x: new Spring(0, 190, 16),
      y: new Spring(0, 220, 15),
      scaleX: new Spring(1, 280, 14),
      scaleY: new Spring(1, 280, 14),
      rot: new Spring(0, 220, 15),
      weaponAngle: new Spring(-0.45, 260, 14),
      shieldScale: new Spring(0, 320, 15),
      blinkTimer: 2.1,
      isBlinking: false,
      face: 'normal',
      lastAnim: 'idle',
      attackPhase: 0,
      attackTimer: 0,
      telegraphActive: false,
      stunTimer: 0,
      scarfNodes: Array.from({ length: 5 }, () => ({ x: 0, y: 0 })),
    };
  }

  resetArena(): void {
    this.rigs.p1 = this.createRig();
    this.rigs.cpu = this.createRig();
    this.particles = [];
    this.floatTexts = [];
    this.afterimages = [];
    this.slashArc.active = false;
    this.parryRing.active = false;
    this.hitStopTimer = 0;
    this.screenShake = 0;
    this.lastP1X = 0;
    this.lastCpuX = 0;
  }

  isCpuTelegraphing(): boolean {
    return this.rigs.cpu.telegraphActive;
  }

  triggerTelegraph(side: 'p1' | 'cpu'): void {
    const rig = this.rigs[side];
    rig.telegraphActive = true;
    rig.face = 'angry';
    rig.scaleX.set(1.24);
    rig.scaleY.set(0.78);
    rig.weaponAngle.set(1.4);
  }

  clearTelegraph(side: 'p1' | 'cpu'): void {
    this.rigs[side].telegraphActive = false;
  }

  triggerEmote(side: 'p1' | 'cpu', label = 'やった! ♪'): void {
    const rig = this.rigs[side];
    const homeX = this.getHomeX(side);
    const groundY = this.lastH * 0.78;
    rig.face = 'happy';
    rig.y.impulse(-410);
    rig.scaleX.set(0.8);
    rig.scaleY.set(1.25);
    this.spawnParticles(homeX + rig.x.value, groundY - 65, 9, 'heart', '#FF5C77');
    this.spawnFloatText(homeX, groundY - 118, label, '#FF5C77', 20);
  }

  triggerParrySuccess(damageReflected: number): void {
    const pHomeX = this.getHomeX('p1');
    const eHomeX = this.getHomeX('cpu');
    const groundY = this.lastH * 0.78;

    this.hitStopTimer = 0.065;
    this.screenShake = 9;
    this.parryRing = { active: true, t: 0, x: pHomeX + 36, y: groundY - 54 };

    this.rigs.p1.face = 'star';
    this.rigs.p1.scaleX.set(0.82);
    this.rigs.p1.scaleY.set(1.22);
    this.rigs.p1.shieldScale.set(1.0);
    this.rigs.p1.shieldScale.impulse(8);
    this.spawnParticles(pHomeX + 36, groundY - 54, 16, 'star', '#FFD166');
    this.spawnFloatText(pHomeX + 20, groundY - 128, `PERFECT PARRY! 完璧!`, '#FFD166', 22);

    this.rigs.cpu.telegraphActive = false;
    this.rigs.cpu.stunTimer = 2.4;
    this.rigs.cpu.face = 'dizzy';
    this.rigs.cpu.x.impulse(310);
    this.rigs.cpu.scaleX.set(0.75);
    this.rigs.cpu.scaleY.set(1.28);
    this.rigs.cpu.rot.set(0.3);
    this.spawnFloatText(eHomeX - 10, groundY - 118, `STUN! -${damageReflected}`, '#FFD166', 20);
  }

  triggerAttackImpact(
    attackerSide: 'p1' | 'cpu',
    elementColor: string,
    skillType: SkillType,
    damage: number,
    isCrit: boolean,
  ): void {
    const pHomeX = this.getHomeX('p1');
    const eHomeX = this.getHomeX('cpu');
    const groundY = this.lastH * 0.78;
    const dashDist = Math.max(40, eHomeX - pHomeX - 96);

    const atk = this.rigs[attackerSide];
    const def = this.rigs[attackerSide === 'p1' ? 'cpu' : 'p1'];
    const dir = attackerSide === 'p1' ? 1 : -1;

    atk.telegraphActive = false;
    atk.face = isCrit || skillType === 'ultimate' ? 'star' : 'attack';
    atk.x.set(dir * dashDist);
    atk.y.impulse(-380);
    atk.scaleX.set(1.26);
    atk.scaleY.set(0.78);
    atk.rot.set(dir * 0.22);
    atk.weaponAngle.set(1.55);

    const defX = attackerSide === 'p1' ? eHomeX : pHomeX;
    const atkX = attackerSide === 'p1' ? pHomeX : eHomeX;
    this.afterimages.push({ x: atkX, y: groundY, life: 0.24, maxLife: 0.24, color: elementColor });
    this.afterimages.push({ x: atkX + dir * dashDist * 0.5, y: groundY - 26, life: 0.22, maxLife: 0.22, color: elementColor });

    this.hitStopTimer = skillType === 'ultimate' ? 0.065 : 0.045;
    this.screenShake = skillType === 'ultimate' ? 10 : isCrit ? 8 : 5;
    this.slashArc = {
      active: true,
      t: 0,
      x: defX - dir * 24,
      y: groundY - 54,
      color: elementColor,
    };

    def.face = 'hurt';
    def.x.impulse(dir * 260);
    def.y.impulse(-160);
    def.scaleX.set(0.74);
    def.scaleY.set(1.28);
    def.rot.set(dir * 0.25);

    this.spawnParticles(defX, groundY - 52, skillType === 'ultimate' ? 20 : 12, 'star', elementColor);
    if (damage > 0) {
      const prefix = isCrit ? 'CRIT! 斬! ' : '斬! ';
      this.spawnFloatText(defX, groundY - 122, `${prefix}-${damage}`, isCrit ? '#FFD166' : '#FF5C77', isCrit ? 24 : 20);
    }
  }

  triggerHealOrBuff(side: 'p1' | 'cpu', label: string, color = '#38D9A9'): void {
    const homeX = this.getHomeX(side);
    const groundY = this.lastH * 0.78;
    const rig = this.rigs[side];
    rig.face = 'guard';
    rig.shieldScale.set(1.0);
    rig.shieldScale.impulse(5.5);
    rig.scaleX.set(1.12);
    rig.scaleY.set(0.88);
    this.spawnParticles(homeX, groundY - 54, 10, 'heart', color);
    this.spawnFloatText(homeX, groundY - 118, label, color, 19);
  }

  private spawnParticles(
    x: number,
    y: number,
    count: number,
    type: KawaiiParticle['type'],
    tint?: string,
  ): void {
    const palette = tint ? [tint, '#FFD166', '#38D9A9', '#5CA4FF', '#FFFFFF'] : ['#FF5C77', '#FFD166', '#38D9A9', '#5CA4FF', '#FFFFFF'];
    for (let i = 0; i < count; i++) {
      const ang = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.6;
      const spd = 70 + Math.random() * 170;
      const maxLife = 0.45 + Math.random() * 0.35;
      this.particles.push({
        x,
        y,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - 45,
        size: type === 'dust' ? 8 + Math.random() * 10 : 6 + Math.random() * 8,
        color: type === 'dust' ? '#FFF9F2' : palette[i % palette.length],
        type,
        life: maxLife,
        maxLife,
        rot: Math.random() * Math.PI * 2,
      });
    }
  }

  private spawnFloatText(x: number, y: number, text: string, color = '#FF5C77', size = 21): void {
    this.floatTexts.push({ x, y, vy: -64, text, color, size, life: 0.95 });
  }

  renderStage(
    ctx: CanvasRenderingContext2D,
    w: number,
    h: number,
    stage: StageTheme,
    time: number,
    dt: number,
  ): void {
    this.lastW = w;
    this.lastH = h;
    const isNight = typeof document !== 'undefined' && document.documentElement.classList.contains('cozy-night');
    const groundY = h * 0.78;

    // 1. Update physics timers
    if (this.hitStopTimer > 0) {
      this.hitStopTimer = Math.max(0, this.hitStopTimer - dt);
    } else {
      if (this.screenShake > 0) this.screenShake = Math.max(0, this.screenShake - dt * 28);
      this.clouds.forEach(c => {
        c.x += c.speed * dt;
        if (c.x > w + 120) c.x = -120;
      });
      this.petals.forEach(p => {
        p.sway += dt * 2.5;
        p.x += (p.vx + Math.sin(p.sway) * 14) * dt;
        p.y += p.vy * dt;
        p.rot += p.vrot * dt;
        if (p.y > h + 20 || p.x < -30) {
          p.x = Math.random() * (w + 180);
          p.y = -15;
        }
      });
      for (let i = this.particles.length - 1; i >= 0; i--) {
        const p = this.particles[i];
        p.life -= dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.vy += 260 * dt;
        p.rot += 5 * dt;
        if (p.life <= 0) this.particles.splice(i, 1);
      }
      for (let i = this.floatTexts.length - 1; i >= 0; i--) {
        const ft = this.floatTexts[i];
        ft.life -= dt;
        ft.y += ft.vy * dt;
        ft.vy *= 0.94;
        if (ft.life <= 0) this.floatTexts.splice(i, 1);
      }
      for (let i = this.afterimages.length - 1; i >= 0; i--) {
        this.afterimages[i].life -= dt;
        if (this.afterimages[i].life <= 0) this.afterimages.splice(i, 1);
      }
      if (this.slashArc.active) {
        this.slashArc.t += dt * 4.5;
        if (this.slashArc.t >= 1) this.slashArc.active = false;
      }
      if (this.parryRing.active) {
        this.parryRing.t += dt * 3.2;
        if (this.parryRing.t >= 1) this.parryRing.active = false;
      }
    }

    if (this.screenShake > 0) {
      ctx.translate((Math.random() - 0.5) * this.screenShake, (Math.random() - 0.5) * this.screenShake);
    }

    // 2. Sky Gradient (Sakura Day vs Cozy Night adapted per stage)
    const skyGrad = ctx.createLinearGradient(0, 0, 0, groundY);
    if (isNight) {
      skyGrad.addColorStop(0, '#241F42');
      skyGrad.addColorStop(1, '#46386B');
    } else {
      skyGrad.addColorStop(0, stage.skyTop);
      skyGrad.addColorStop(0.6, stage.skyMid);
      skyGrad.addColorStop(1, stage.skyBot);
    }
    ctx.fillStyle = skyGrad;
    ctx.fillRect(0, 0, w, h);

    // 3. Soft Parallax Clouds (and moon/stars in Cozy Night)
    if (isNight) {
      ctx.fillStyle = '#FFF6D6';
      ctx.beginPath();
      ctx.arc(w * 0.82, h * 0.2, 26, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = isNight ? 'rgba(255,240,250,0.14)' : 'rgba(255,255,255,0.88)';
    this.clouds.forEach(c => {
      ctx.beginPath();
      ctx.arc(c.x, c.y, 24 * c.s, 0, Math.PI * 2);
      ctx.arc(c.x + 22 * c.s, c.y - 8 * c.s, 28 * c.s, 0, Math.PI * 2);
      ctx.arc(c.x + 48 * c.s, c.y, 22 * c.s, 0, Math.PI * 2);
      ctx.fill();
    });

    // 4. Distant Mt. Fuji / Stylized Horizon Peak
    ctx.beginPath();
    ctx.moveTo(w * 0.2, groundY);
    ctx.quadraticCurveTo(w * 0.43, groundY - 125, w * 0.5, groundY - 140);
    ctx.quadraticCurveTo(w * 0.57, groundY - 125, w * 0.8, groundY);
    ctx.closePath();
    ctx.fillStyle = isNight ? '#5C548A' : stage.id === 'volcano' ? '#C48B9F' : stage.id === 'bamboo' ? '#7BBF9E' : '#9CC4F5';
    ctx.fill();
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = INK;
    ctx.stroke();

    // Mt. Fuji Snow Cap
    ctx.beginPath();
    ctx.moveTo(w * 0.428, groundY - 98);
    ctx.quadraticCurveTo(w * 0.5, groundY - 142, w * 0.572, groundY - 98);
    ctx.lineTo(w * 0.535, groundY - 86);
    ctx.lineTo(w * 0.5, groundY - 96);
    ctx.lineTo(w * 0.465, groundY - 86);
    ctx.closePath();
    ctx.fillStyle = isNight ? '#E6E1FF' : '#FFFFFF';
    ctx.fill();

    // 5. Cute Center Torii Gate (or Neon/Bamboo variant)
    const tx = w * 0.5;
    const ty = groundY;
    ctx.fillStyle = stage.accent;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.5;
    ctx.fillRect(tx - 46, ty - 96, 12, 96);
    ctx.strokeRect(tx - 46, ty - 96, 12, 96);
    ctx.fillRect(tx + 34, ty - 96, 12, 96);
    ctx.strokeRect(tx + 34, ty - 96, 12, 96);
    ctx.fillRect(tx - 56, ty - 76, 112, 10);
    ctx.strokeRect(tx - 56, ty - 76, 112, 10);
    ctx.beginPath();
    ctx.roundRect(tx - 66, ty - 102, 132, 13, 6);
    ctx.fill();
    ctx.stroke();

    // 6. Warm Tatami Dojo Courtyard Ground
    ctx.fillStyle = isNight ? '#3A3256' : stage.floorTop;
    ctx.fillRect(0, groundY, w, h - groundY);

    ctx.beginPath();
    ctx.moveTo(0, groundY);
    ctx.lineTo(w, groundY);
    ctx.lineWidth = 3;
    ctx.strokeStyle = INK;
    ctx.stroke();

    ctx.fillStyle = isNight ? '#4A416B' : stage.floorBot;
    ctx.beginPath();
    ctx.roundRect(w * 0.1, groundY + 10, w * 0.8, 36, 14);
    ctx.fill();
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = INK;
    ctx.stroke();

    // Afterimages behind fighters
    this.afterimages.forEach(a => {
      const alpha = Math.max(0, (a.life / a.maxLife) * 0.32);
      ctx.fillStyle = `rgba(255, 92, 119, ${alpha})`;
      ctx.beginPath();
      ctx.arc(a.x, a.y - 52, 30, 0, Math.PI * 2);
      ctx.fill();
    });

    void time;
  }

  renderFighter(
    ctx: CanvasRenderingContext2D,
    fighter: FighterState,
    floorY: number,
    time: number,
    dt = 0.016,
  ): void {
    const side: 'p1' | 'cpu' = fighter.facing === 'right' ? 'p1' : 'cpu';
    const rig = this.rigs[side];
    const baseX = fighter.x > 0 ? fighter.x : (side === 'p1' ? this.lastW * 0.27 : this.lastW * 0.73);
    if (side === 'p1') this.lastP1X = baseX;
    else this.lastCpuX = baseX;
    const baseY = floorY || this.lastH * 0.78;
    const dir = side === 'p1' ? 1 : -1;

    // Blink
    rig.blinkTimer -= dt;
    if (rig.blinkTimer <= 0) {
      rig.isBlinking = !rig.isBlinking;
      rig.blinkTimer = rig.isBlinking ? 0.13 : 2.0 + Math.random() * 2.2;
    }

    // Stun countdown
    if (rig.stunTimer > 0) {
      rig.stunTimer = Math.max(0, rig.stunTimer - dt);
      rig.face = 'dizzy';
    }

    // Drive spring targets from fighter.animState
    if (rig.lastAnim !== fighter.animState) {
      rig.lastAnim = fighter.animState;
      rig.attackPhase = 0;
      rig.attackTimer = 0;
      if (fighter.animState === 'walk_forward') {
        rig.y.impulse(-290);
        rig.scaleX.set(1.16);
        rig.scaleY.set(0.86);
      } else if (fighter.animState === 'walk_back') {
        rig.y.impulse(-260);
        rig.scaleX.set(0.88);
        rig.scaleY.set(1.14);
      } else if (fighter.animState === 'hurt') {
        rig.face = 'hurt';
        rig.scaleX.set(1.24);
        rig.scaleY.set(0.76);
      } else if (fighter.animState === 'ko') {
        rig.rot.set(-dir * 1.3);
        rig.y.set(18);
      } else if (fighter.animState === 'victory') {
        rig.face = 'happy';
        rig.y.impulse(-340);
      }
    }

    if (fighter.isBlocking || fighter.animState === 'block') {
      const pulse = Math.sin(time * 7);
      rig.x.set(-dir * 8);
      rig.y.set(3);
      rig.scaleX.set(1.1 + pulse * 0.025);
      rig.scaleY.set(0.9 - pulse * 0.025);
      rig.rot.set(-dir * 0.08);
      rig.weaponAngle.set(0.55);
      rig.shieldScale.set(1.0 + pulse * 0.03);
      if (rig.stunTimer <= 0) rig.face = 'guard';
    } else if (rig.stunTimer > 0) {
      rig.x.set(0);
      rig.y.set(0);
      rig.rot.set(Math.sin(time * 12) * 0.14);
      rig.scaleX.set(1.06);
      rig.scaleY.set(0.94);
    } else if (fighter.animState === 'ko') {
      rig.rot.set(-dir * 1.25);
      rig.y.set(16);
      rig.face = 'hurt';
      rig.shieldScale.set(0);
    } else if (fighter.animState === 'idle') {
      const breathe = Math.sin(time * 4.2 + (side === 'cpu' ? 1.2 : 0));
      rig.x.set(0);
      rig.y.set(Math.abs(Math.sin(time * 2.1 + (side === 'cpu' ? 1.2 : 0))) * -6);
      rig.scaleX.set(1 + breathe * 0.045);
      rig.scaleY.set(1 - breathe * 0.045);
      rig.rot.set(Math.sin(time * 2.1) * 0.04 * dir);
      rig.weaponAngle.set(-0.45 + breathe * 0.08);
      rig.shieldScale.set(0);
      if (!rig.telegraphActive) rig.face = 'normal';
    } else {
      // Transient recovery back toward idle after dash / attack / hurt / emote
      rig.x.set(0);
      rig.y.set(0);
      rig.scaleX.set(1);
      rig.scaleY.set(1);
      rig.rot.set(0);
      rig.weaponAngle.set(-0.45);
      rig.shieldScale.set(0);
    }

    if (this.hitStopTimer <= 0) {
      rig.x.update(dt);
      rig.y.update(dt);
      rig.scaleX.update(dt);
      rig.scaleY.update(dt);
      rig.rot.update(dt);
      rig.weaponAngle.update(dt);
      rig.shieldScale.update(dt);
    }

    const drawX = baseX + rig.x.value;
    const drawY = baseY + rig.y.value;

    // Scarf chain update
    const neckX = drawX - dir * 12;
    const neckY = drawY - 48 * rig.scaleY.value;
    rig.scarfNodes[0].x = neckX;
    rig.scarfNodes[0].y = neckY;
    for (let i = 1; i < rig.scarfNodes.length; i++) {
      const prev = rig.scarfNodes[i - 1];
      const curr = rig.scarfNodes[i];
      const windX = dir * (-13 - Math.sin(time * 6 + i * 0.9) * 4.5);
      const windY = Math.cos(time * 5 + i * 0.7) * 4 + 2;
      curr.x += (prev.x + windX - curr.x) * Math.min(1, dt * 16);
      curr.y += (prev.y + windY - curr.y) * Math.min(1, dt * 16);
    }

    // Ground shadow
    const jumpHeight = Math.max(0, -rig.y.value);
    const shadowScale = Math.max(0.45, 1 - jumpHeight / 180);
    ctx.fillStyle = 'rgba(42, 36, 56, 0.22)';
    ctx.beginPath();
    ctx.ellipse(drawX, baseY + 6, 36 * shadowScale, 10 * shadowScale, 0, 0, Math.PI * 2);
    ctx.fill();

    const char = fighter.character;
    const elemHex = ELEMENT_COLORS[char.element] || '#FF5C77';
    const isOniModel = side === 'cpu' && (char.appearance.style === 'onmyoji' || char.appearance.style === 'yamabushi' || char.element === 'dark' || char.id % 3 === 2);

    // 5-segment Flowing Scarf behind body
    if (!isOniModel) {
      ctx.save();
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(rig.scarfNodes[0].x, rig.scarfNodes[0].y);
      for (let i = 1; i < rig.scarfNodes.length; i++) {
        ctx.lineTo(rig.scarfNodes[i].x, rig.scarfNodes[i].y);
      }
      ctx.lineWidth = 14;
      ctx.strokeStyle = INK;
      ctx.stroke();
      ctx.lineWidth = 9.5;
      ctx.strokeStyle = side === 'p1' ? '#FF5C77' : elemHex;
      ctx.stroke();
      ctx.restore();
    }

    // Draw mirrored for CPU facing left!
    ctx.save();
    ctx.translate(drawX, drawY);
    ctx.rotate(rig.rot.value);
    ctx.scale(dir * rig.scaleX.value, rig.scaleY.value);

    if (isOniModel) {
      this.drawOniBotBody(ctx, char, rig, elemHex, time);
    } else {
      this.drawHeroMechaBody(ctx, char, rig, elemHex, side === 'p1', time);
    }

    // Glossy Bubble-Hex Energy Shield ("守")
    if (rig.shieldScale.value > 0.03) {
      const s = rig.shieldScale.value;
      ctx.save();
      ctx.translate(34, -52);
      ctx.scale(s, s);
      ctx.fillStyle = 'rgba(56, 217, 169, 0.34)';
      ctx.strokeStyle = '#38D9A9';
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.arc(0, 0, 42, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.strokeStyle = 'rgba(255,255,255,0.78)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(0, 0, 33, -2.3, -1.2);
      ctx.stroke();

      ctx.scale(dir, 1); // keep kanji 守 unflipped
      ctx.fillStyle = '#FFFFFF';
      ctx.font = '900 22px "M PLUS Rounded 1c", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('守', 0, 2);
      ctx.restore();
    }

    // Telegraph "!" Alert Bubble
    if (rig.telegraphActive) {
      const bounce = Math.abs(Math.sin(time * 16)) * -10;
      ctx.fillStyle = '#FF5C77';
      ctx.strokeStyle = INK;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(0, -126 + bounce, 16, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#FFFFFF';
      ctx.font = '900 20px "Fredoka", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('!', 0, -125 + bounce);
    }

    // Orbiting Dizzy Stars when Stunned
    if (rig.stunTimer > 0) {
      for (let i = 0; i < 3; i++) {
        const ang = time * 5 + (i * Math.PI * 2) / 3;
        const sx = Math.cos(ang) * 28;
        const sy = -114 + Math.sin(ang) * 8;
        ctx.fillStyle = '#FFD166';
        ctx.font = 'bold 16px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('★', sx, sy);
      }
    }

    ctx.restore();
  }

  private drawHeroMechaBody(
    ctx: CanvasRenderingContext2D,
    char: CharacterData,
    rig: FighterRig,
    elemHex: string,
    isHeroWhite: boolean,
    time: number,
  ): void {
    const shell = isHeroWhite ? '#FFFFFF' : shadeHex(elemHex, 95);
    const accent = isHeroWhite ? '#FF5C77' : elemHex;
    const footBob = Math.sin(time * 5) * 2;

    ctx.lineWidth = 2.8;
    ctx.strokeStyle = INK;

    // Cute Stubby Feet
    ctx.fillStyle = accent;
    ctx.beginPath(); ctx.roundRect(-22, -16 + footBob, 18, 16, 8); ctx.fill(); ctx.stroke();
    ctx.beginPath(); ctx.roundRect(4, -16 - footBob, 18, 16, 8); ctx.fill(); ctx.stroke();

    // Chibi Rounded Torso
    ctx.fillStyle = shell;
    ctx.beginPath(); ctx.roundRect(-24, -52, 48, 38, 16); ctx.fill(); ctx.stroke();
    ctx.fillStyle = accent;
    ctx.beginPath(); ctx.roundRect(-16, -46, 32, 18, 9); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#FFD166';
    ctx.beginPath(); ctx.arc(0, -37, 5.5, 0, Math.PI * 2); ctx.fill(); ctx.stroke();

    // Big Cute Rounded Helmet
    ctx.fillStyle = shell;
    ctx.beginPath();
    ctx.roundRect(-34, -104, 68, 56, 26);
    ctx.fill();
    ctx.stroke();

    // Crest / Ears
    ctx.fillStyle = '#FFD166';
    if (char.appearance.style === 'ninja' || char.appearance.style === 'monk') {
      [-1, 1].forEach(d => {
        ctx.beginPath();
        ctx.ellipse(d * 18, -110, 7, 14, d * 0.25, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      });
    } else {
      ctx.beginPath();
      ctx.moveTo(-16, -100);
      ctx.lineTo(-28, -120);
      ctx.lineTo(-4, -104);
      ctx.lineTo(0, -112);
      ctx.lineTo(4, -104);
      ctx.lineTo(28, -120);
      ctx.lineTo(16, -100);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }

    // Glossy Dark Visor
    ctx.fillStyle = INK;
    ctx.beginPath();
    ctx.roundRect(-25, -88, 50, 28, 12);
    ctx.fill();

    // Rosy Pink Cheeks!
    ctx.fillStyle = 'rgba(255, 130, 160, 0.72)';
    ctx.beginPath(); ctx.ellipse(-18, -67, 5, 3, 0, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.ellipse(18, -67, 5, 3, 0, 0, Math.PI * 2); ctx.fill();

    this.drawLedEyes(ctx, rig, -75, isHeroWhite ? '#5CF2C4' : ELEMENT_GLOW_COLORS[char.element] || '#5CF2C4');

    // Right Arm + Cute Chunky Katana
    ctx.save();
    ctx.translate(22, -38);
    ctx.rotate(rig.weaponAngle.value);
    ctx.fillStyle = '#FFD166';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.roundRect(-4, -8, 14, 8, 3); ctx.fill(); ctx.stroke();

    ctx.fillStyle = '#E8F7FF';
    ctx.beginPath();
    ctx.moveTo(10, -9);
    ctx.lineTo(54, -12);
    ctx.lineTo(62, -4);
    ctx.lineTo(54, 1);
    ctx.lineTo(10, 0);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = accent;
    ctx.beginPath(); ctx.arc(0, -4, 8, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.restore();
  }

  private drawOniBotBody(
    ctx: CanvasRenderingContext2D,
    char: CharacterData,
    rig: FighterRig,
    elemHex: string,
    time: number,
  ): void {
    const bodyColor = char.element === 'fire' ? '#FF5C77' : char.element === 'dark' ? '#8E6CEF' : shadeHex(elemHex, 15);
    const footBob = Math.sin(time * 5) * 1.5;

    ctx.lineWidth = 2.8;
    ctx.strokeStyle = INK;

    // Stubby Feet
    ctx.fillStyle = '#FFD166';
    ctx.beginPath(); ctx.roundRect(-22, -16 + footBob, 18, 16, 8); ctx.fill(); ctx.stroke();
    ctx.beginPath(); ctx.roundRect(4, -16 - footBob, 18, 16, 8); ctx.fill(); ctx.stroke();

    // Round Chibi Oni-Bot Body
    ctx.fillStyle = bodyColor;
    ctx.beginPath();
    ctx.roundRect(-34, -84, 68, 70, 30);
    ctx.fill();
    ctx.stroke();

    // Belly Stripe
    ctx.fillStyle = '#FFD166';
    ctx.beginPath(); ctx.roundRect(-22, -34, 44, 14, 7); ctx.fill(); ctx.stroke();

    // Two Curved Little Oni Horns
    ctx.fillStyle = rig.telegraphActive ? '#FF5C77' : '#FFD166';
    ctx.beginPath();
    ctx.moveTo(-22, -80); ctx.quadraticCurveTo(-32, -104, -14, -106); ctx.lineTo(-10, -82); ctx.closePath();
    ctx.fill(); ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(22, -80); ctx.quadraticCurveTo(32, -104, 14, -106); ctx.lineTo(10, -82); ctx.closePath();
    ctx.fill(); ctx.stroke();

    // Face Visor
    ctx.fillStyle = INK;
    ctx.beginPath(); ctx.roundRect(-24, -68, 48, 24, 11); ctx.fill();

    // Rosy Cheeks
    ctx.fillStyle = 'rgba(255, 130, 160, 0.58)';
    ctx.beginPath(); ctx.ellipse(-18, -50, 4.5, 2.5, 0, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.ellipse(18, -50, 4.5, 2.5, 0, 0, Math.PI * 2); ctx.fill();

    this.drawLedEyes(ctx, rig, -56, '#FFD166');

    // Chunky Spiked Kanabo Club
    ctx.save();
    ctx.translate(26, -38);
    ctx.rotate(rig.weaponAngle.value);
    ctx.fillStyle = '#4A3F5C';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.roundRect(6, -11, 46, 16, 8); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#FFD166';
    [18, 30, 42].forEach(sx => {
      ctx.beginPath(); ctx.arc(sx, -11, 3.5, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    });
    ctx.fillStyle = '#FFD166';
    ctx.beginPath(); ctx.arc(0, -3, 8, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.restore();
  }

  private drawLedEyes(
    ctx: CanvasRenderingContext2D,
    rig: FighterRig,
    eyeY: number,
    defaultColor: string,
  ): void {
    ctx.strokeStyle = defaultColor;
    ctx.fillStyle = defaultColor;
    ctx.lineWidth = 3;
    ctx.lineCap = 'round';

    if (rig.face === 'happy') {
      ctx.beginPath(); ctx.moveTo(-15, eyeY + 3); ctx.lineTo(-10, eyeY - 3); ctx.lineTo(-5, eyeY + 3); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(5, eyeY + 3); ctx.lineTo(10, eyeY - 3); ctx.lineTo(15, eyeY + 3); ctx.stroke();
    } else if (rig.face === 'attack') {
      ctx.strokeStyle = '#FFD166';
      ctx.beginPath(); ctx.moveTo(-15, eyeY - 3); ctx.lineTo(-7, eyeY + 1); ctx.lineTo(-15, eyeY + 5); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(15, eyeY - 3); ctx.lineTo(7, eyeY + 1); ctx.lineTo(15, eyeY + 5); ctx.stroke();
    } else if (rig.face === 'star') {
      ctx.fillStyle = '#FFD166';
      ctx.font = 'bold 14px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('★', -10, eyeY + 6);
      ctx.fillText('★', 10, eyeY + 6);
    } else if (rig.face === 'dizzy') {
      ctx.fillStyle = '#FFD166';
      ctx.font = 'bold 13px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('@', -10, eyeY + 5);
      ctx.fillText('@', 10, eyeY + 5);
    } else if (rig.face === 'hurt') {
      ctx.strokeStyle = '#FF758F';
      ctx.beginPath(); ctx.moveTo(-15, eyeY - 2); ctx.lineTo(-5, eyeY - 2); ctx.moveTo(-10, eyeY - 2); ctx.lineTo(-10, eyeY + 7); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(5, eyeY - 2); ctx.lineTo(15, eyeY - 2); ctx.moveTo(10, eyeY - 2); ctx.lineTo(10, eyeY + 7); ctx.stroke();
    } else if (rig.face === 'angry') {
      ctx.fillStyle = '#FF5C77';
      ctx.beginPath(); ctx.arc(-10, eyeY, 5, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(10, eyeY, 5, 0, Math.PI * 2); ctx.fill();
    } else if (rig.isBlinking) {
      ctx.beginPath(); ctx.moveTo(-14, eyeY + 1); ctx.lineTo(-6, eyeY + 1); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(6, eyeY + 1); ctx.lineTo(14, eyeY + 1); ctx.stroke();
    } else {
      ctx.beginPath(); ctx.ellipse(-10, eyeY, 4.5, 6, 0, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.ellipse(10, eyeY, 4.5, 6, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath(); ctx.arc(-11.5, eyeY - 2.5, 1.8, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(8.5, eyeY - 2.5, 1.8, 0, Math.PI * 2); ctx.fill();
    }
  }

  renderPartner(
    ctx: CanvasRenderingContext2D,
    partnerId: 'shiba' | 'tanuki' | 'maneki' | 'kitsune',
    time: number,
  ): void {
    const px = this.lastW * 0.145;
    const groundY = this.lastH * 0.78;
    const hop = Math.abs(Math.sin(time * 4.2)) * 10;
    const py = groundY - hop;

    ctx.fillStyle = 'rgba(42, 36, 56, 0.18)';
    ctx.beginPath();
    ctx.ellipse(px, groundY + 4, 18, 5, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.save();
    ctx.translate(px, py);
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.4;

    const palette: Record<typeof partnerId, { body: string; ear: string; belly: string; icon: string }> = {
      shiba: { body: '#F4A261', ear: '#E76F51', belly: '#FFF6E6', icon: '柴' },
      tanuki: { body: '#A67C52', ear: '#6D4C3D', belly: '#F3DFC1', icon: '狸' },
      maneki: { body: '#FFFFFF', ear: '#FF5C77', belly: '#FFD166', icon: '招' },
      kitsune: { body: '#FF7B54', ear: '#2A2438', belly: '#FFF3E6', icon: '狐' },
    };
    const pal = palette[partnerId];

    // Cute ears
    ctx.fillStyle = pal.ear;
    [-1, 1].forEach(d => {
      ctx.beginPath();
      if (partnerId === 'tanuki') {
        ctx.arc(d * 13, -38, 6.5, 0, Math.PI * 2);
      } else {
        ctx.moveTo(d * 7, -34);
        ctx.lineTo(d * 18, -48);
        ctx.lineTo(d * 18, -30);
        ctx.closePath();
      }
      ctx.fill();
      ctx.stroke();
    });

    // Chibi capsule pet body
    ctx.fillStyle = pal.body;
    ctx.beginPath();
    ctx.roundRect(-20, -38, 40, 36, 17);
    ctx.fill();
    ctx.stroke();

    // Belly medallion
    ctx.fillStyle = pal.belly;
    ctx.beginPath();
    ctx.arc(0, -14, 10, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = INK;
    ctx.font = '800 9px "M PLUS Rounded 1c", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(pal.icon, 0, -13.5);

    // Visor / cute eyes
    ctx.fillStyle = INK;
    ctx.beginPath(); ctx.arc(-7, -27, 2.5, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(7, -27, 2.5, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = 'rgba(255, 130, 160, 0.72)';
    ctx.beginPath(); ctx.ellipse(-11, -23, 3.2, 1.8, 0, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.ellipse(11, -23, 3.2, 1.8, 0, 0, Math.PI * 2); ctx.fill();

    ctx.restore();
  }

  renderForegroundEffects(ctx: CanvasRenderingContext2D): void {
    // Wide Crescent Anime Smear-Slash Arc
    if (this.slashArc.active) {
      ctx.save();
      ctx.translate(this.slashArc.x, this.slashArc.y);
      ctx.globalAlpha = Math.max(0, 1 - this.slashArc.t);
      ctx.strokeStyle = '#FFFFFF';
      ctx.lineWidth = 18 * (1 - this.slashArc.t * 0.6);
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(0, 0, 56 + this.slashArc.t * 22, -1.3, 1.1);
      ctx.stroke();
      ctx.strokeStyle = this.slashArc.color || '#FF5C77';
      ctx.lineWidth = 8 * (1 - this.slashArc.t * 0.5);
      ctx.stroke();
      ctx.restore();
    }

    // Perfect Parry Golden Star-Ring Shockwave
    if (this.parryRing.active) {
      ctx.save();
      ctx.translate(this.parryRing.x, this.parryRing.y);
      ctx.globalAlpha = Math.max(0, 1 - this.parryRing.t);
      ctx.strokeStyle = '#FFD166';
      ctx.lineWidth = 8 * (1 - this.parryRing.t);
      ctx.beginPath();
      ctx.arc(0, 0, 30 + this.parryRing.t * 90, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // Particles
    this.particles.forEach(p => {
      ctx.save();
      ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rot);
      if (p.type === 'dust') {
        ctx.fillStyle = p.color;
        ctx.beginPath(); ctx.arc(0, 0, p.size * 0.5, 0, Math.PI * 2); ctx.fill();
      } else if (p.type === 'heart') {
        ctx.fillStyle = '#FF5C77';
        ctx.font = `bold ${Math.round(p.size * 1.6)}px sans-serif`;
        ctx.textAlign = 'center';
        ctx.fillText('♥', 0, 0);
      } else {
        ctx.fillStyle = p.color;
        ctx.font = `bold ${Math.round(p.size * 1.8)}px sans-serif`;
        ctx.textAlign = 'center';
        ctx.fillText('✦', 0, 0);
      }
      ctx.restore();
    });

    // Drifting Sakura Petals
    this.petals.forEach(p => {
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rot);
      ctx.fillStyle = '#FFB3C6';
      ctx.beginPath();
      ctx.ellipse(0, 0, p.size, p.size * 0.55, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    });

    // Outlined Floating Combat Texts
    this.floatTexts.forEach(ft => {
      ctx.save();
      ctx.globalAlpha = Math.min(1, ft.life * 2);
      ctx.font = `900 ${ft.size}px "Fredoka", "M PLUS Rounded 1c", sans-serif`;
      ctx.textAlign = 'center';
      ctx.lineWidth = 5;
      ctx.strokeStyle = INK;
      ctx.strokeText(ft.text, ft.x, ft.y);
      ctx.fillStyle = ft.color;
      ctx.fillText(ft.text, ft.x, ft.y);
      ctx.restore();
    });
  }
}
