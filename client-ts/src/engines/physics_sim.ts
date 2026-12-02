// ============================================================================
// SCHATETSU — 2D Physics, Spring Kinematics & Projectile Simulation Engine
// Powered by WebAssembly physics_engine.wasm with pure-TS deterministic fallback
// ============================================================================

import { ElementType, ELEMENT_COLORS } from '../types';

interface WasmPhysicsExports {
  calc_knockback: (dmg: number, combo: number, skillType: number) => number;
  step_spring_vel: (pos: number, vel: number, target: number, stiff: number, damp: number) => number;
  calc_parry_reflect: (bossAtk: number, combo: number, timingScore: number) => number;
}

interface SpringBody {
  pos: number;
  vel: number;
  target: number;
}

interface ShockwaveRing {
  x: number;
  y: number;
  radius: number;
  maxRadius: number;
  color: string;
  alpha: number;
  lineWidth: number;
}

interface ElementalProjectile {
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  color: string;
  life: number;
  maxLife: number;
  trail: Array<{ x: number; y: number }>;
}

/**
 * Simulates arcade hitstop frames, damped spring fighter displacement,
 * knockback impulses, elemental projectiles, and shockwave rings.
 */
export class PhysicsSimEngine {
  private wasm: WasmPhysicsExports | null = null;
  private hitstopRemaining = 0;
  private bodies: Record<'p1' | 'cpu', SpringBody> = {
    p1: { pos: 0, vel: 0, target: 0 },
    cpu: { pos: 0, vel: 0, target: 0 },
  };
  private rings: ShockwaveRing[] = [];
  private projectiles: ElementalProjectile[] = [];

  async init(): Promise<void> {
    try {
      const resp = await fetch('dist/physics_engine.wasm');
      if (!resp.ok) return;
      const buf = await resp.arrayBuffer();
      const res = await WebAssembly.instantiate(buf);
      const exp = res.instance.exports as unknown as WasmPhysicsExports;
      if (exp && typeof exp.calc_knockback === 'function') {
        this.wasm = exp;
      }
    } catch {
      // Fallback physics used transparently
    }
  }

  isWasmActive(): boolean {
    return this.wasm !== null;
  }

  /**
   * Computes knockback displacement using physics_engine.wasm and applies spring impulse.
   */
  applyImpactKnockback(
    target: 'p1' | 'cpu',
    dmg: number,
    combo: number,
    skillType: 'physical' | 'special' | 'ultimate',
  ): number {
    const code = skillType === 'ultimate' ? 3 : skillType === 'special' ? 2 : 1;
    const kb = this.wasm
      ? this.wasm.calc_knockback(Math.round(dmg), combo, code)
      : Math.round(dmg / 5) + combo * 3 + (code === 3 ? 36 : code === 2 ? 20 : 8);

    const dir = target === 'cpu' ? 1 : -1;
    this.bodies[target].vel += dir * kb * 12;
    this.hitstopRemaining = Math.max(
      this.hitstopRemaining,
      skillType === 'ultimate' ? 0.11 : skillType === 'special' ? 0.06 : 0.03,
    );
    return kb;
  }

  /**
   * Computes Perfect Parry counter damage using physics_engine.wasm.
   */
  computeParryReflect(bossAtk: number, combo: number, timingScore: number): number {
    if (this.wasm) {
      return this.wasm.calc_parry_reflect(Math.round(bossAtk), combo, timingScore);
    }
    return Math.round((bossAtk * (110 + timingScore + combo * 5)) / 100);
  }

  spawnShockwave(x: number, y: number, element: ElementType, maxRadius = 115): void {
    this.rings.push({
      x,
      y,
      radius: 14,
      maxRadius,
      color: ELEMENT_COLORS[element] || '#FFD700',
      alpha: 0.9,
      lineWidth: 6,
    });
  }

  launchProjectile(
    fromX: number,
    toX: number,
    y: number,
    element: ElementType,
    isUltimate: boolean,
  ): void {
    const dir = toX >= fromX ? 1 : -1;
    this.projectiles.push({
      x: fromX,
      y,
      vx: dir * (isUltimate ? 1150 : 860),
      vy: 0,
      radius: isUltimate ? 20 : 12,
      color: ELEMENT_COLORS[element] || '#FF5C77',
      life: 0.45,
      maxLife: 0.45,
      trail: [],
    });
  }

  consumeHitstop(dt: number): boolean {
    if (this.hitstopRemaining <= 0) return false;
    this.hitstopRemaining = Math.max(0, this.hitstopRemaining - dt);
    return true;
  }

  update(dt: number): void {
    const stepDt = Math.min(0.033, dt);
    (['p1', 'cpu'] as const).forEach(key => {
      const b = this.bodies[key];
      if (this.wasm) {
        b.vel = this.wasm.step_spring_vel(
          Math.round(b.pos),
          Math.round(b.vel),
          Math.round(b.target),
          28,
          18,
        );
      } else {
        const accel = (b.target - b.pos) * 0.28;
        b.vel = b.vel * 0.82 + accel;
      }
      b.pos += b.vel * stepDt;
      if (Math.abs(b.pos) < 0.4 && Math.abs(b.vel) < 0.4) {
        b.pos = 0;
        b.vel = 0;
      }
    });

    for (let i = this.rings.length - 1; i >= 0; i--) {
      const r = this.rings[i];
      r.radius += (r.maxRadius - r.radius) * Math.min(1, stepDt * 9.5);
      r.alpha -= stepDt * 2.1;
      r.lineWidth = Math.max(1, r.lineWidth * (1 - stepDt * 3));
      if (r.alpha <= 0) {
        this.rings.splice(i, 1);
      }
    }

    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const p = this.projectiles[i];
      p.trail.push({ x: p.x, y: p.y });
      if (p.trail.length > 8) p.trail.shift();
      p.x += p.vx * stepDt;
      p.y += p.vy * stepDt;
      p.life -= stepDt;
      if (p.life <= 0) {
        this.projectiles.splice(i, 1);
      }
    }
  }

  getOffsetX(fighter: 'p1' | 'cpu'): number {
    return this.bodies[fighter].pos;
  }

  render(ctx: CanvasRenderingContext2D): void {
    for (const r of this.rings) {
      ctx.save();
      ctx.globalAlpha = Math.max(0, r.alpha);
      ctx.strokeStyle = r.color;
      ctx.lineWidth = r.lineWidth;
      ctx.beginPath();
      ctx.arc(r.x, r.y, r.radius, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    for (const p of this.projectiles) {
      ctx.save();
      const alpha = Math.max(0, p.life / p.maxLife);
      for (let i = 0; i < p.trail.length; i++) {
        const pt = p.trail[i];
        const ratio = (i + 1) / p.trail.length;
        ctx.globalAlpha = alpha * ratio * 0.45;
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, p.radius * ratio, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = alpha;
      ctx.fillStyle = '#FFFFFF';
      ctx.shadowColor = p.color;
      ctx.shadowBlur = 18;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.radius * 0.72, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  reset(): void {
    this.hitstopRemaining = 0;
    this.bodies.p1 = { pos: 0, vel: 0, target: 0 };
    this.bodies.cpu = { pos: 0, vel: 0, target: 0 };
    this.rings = [];
    this.projectiles = [];
  }
}
