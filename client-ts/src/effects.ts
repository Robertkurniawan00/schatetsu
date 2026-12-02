// ============================================================================
// SCHATETSU — Visual Effects System
// Particles, screen shake, flashes, floating text, aura effects
// ============================================================================

import {
  Particle,
  ScreenShake,
  FlashEffect,
  FloatingText,
  ElementType,
  ELEMENT_COLORS,
  ELEMENT_GLOW_COLORS,
} from './types';

// ---------------------------------------------------------------------------
// Helper: Random in range
// ---------------------------------------------------------------------------
function rand(min: number, max: number): number {
  return min + Math.random() * (max - min);
}

function hexToRGBA(hex: string, alpha: number): string {
  const r = parseInt(hex.slice(1, 3), 16);
  const g = parseInt(hex.slice(3, 5), 16);
  const b = parseInt(hex.slice(5, 7), 16);
  return `rgba(${r},${g},${b},${alpha})`;
}

// ---------------------------------------------------------------------------
// EffectsEngine
// ---------------------------------------------------------------------------
export class EffectsEngine {
  private particles: Particle[] = [];
  private shakes: ScreenShake[] = [];
  private flashes: FlashEffect[] = [];
  private floatingTexts: FloatingText[] = [];

  // Pools for reuse
  private readonly MAX_PARTICLES = 2000;
  private readonly MAX_FLOATING_TEXTS = 50;

  // HP bar animation state
  private hpBars: Map<string, { current: number; target: number; speed: number }> = new Map();

  // Aura state per fighter
  private auras: Map<string, { element: ElementType; intensity: number; phase: number }> = new Map();

  // Manga action speed lines
  private speedLines = { timer: 0, maxTimer: 0.45, color: '#FFD700' };

  // ---------------------------------------------------------------------------
  // Update (call every frame)
  // ---------------------------------------------------------------------------
  update(dt: number): void {
    this.updateParticles(dt);
    this.updateShakes(dt);
    this.updateFlashes(dt);
    this.updateFloatingTexts(dt);
    this.updateHpBars(dt);
    this.updateAuras(dt);
    if (this.speedLines.timer > 0) {
      this.speedLines.timer = Math.max(0, this.speedLines.timer - dt);
    }
  }

  triggerSpeedLines(color: string = '#FFD700', duration: number = 0.45): void {
    this.speedLines.color = color;
    this.speedLines.maxTimer = duration;
    this.speedLines.timer = duration;
  }

  // ---------------------------------------------------------------------------
  // Particles
  // ---------------------------------------------------------------------------
  private updateParticles(dt: number): void {
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += p.gravity * dt;
      p.life -= dt;
      p.alpha = Math.max(0, p.life / p.maxLife);
      p.rotation += p.rotationSpeed * dt;
      p.size *= (1 - 0.5 * dt); // shrink over time

      if (p.life <= 0) {
        this.particles.splice(i, 1);
      }
    }
  }

  private addParticle(p: Partial<Particle> & { x: number; y: number }): void {
    if (this.particles.length >= this.MAX_PARTICLES) return;
    this.particles.push({
      vx: p.vx ?? 0,
      vy: p.vy ?? 0,
      life: p.life ?? 1,
      maxLife: p.maxLife ?? p.life ?? 1,
      size: p.size ?? 4,
      color: p.color ?? '#FFFFFF',
      alpha: p.alpha ?? 1,
      rotation: p.rotation ?? 0,
      rotationSpeed: p.rotationSpeed ?? 0,
      gravity: p.gravity ?? 0,
      shape: p.shape ?? 'circle',
      x: p.x,
      y: p.y,
    });
  }

  // --- Particle Emitters ---

  emitHitSparks(x: number, y: number, count: number, color: string = '#FFD700'): void {
    for (let i = 0; i < count; i++) {
      const angle = rand(0, Math.PI * 2);
      const speed = rand(100, 500);
      this.addParticle({
        x: x + rand(-10, 10),
        y: y + rand(-10, 10),
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        life: rand(0.2, 0.6),
        size: rand(2, 6),
        color,
        gravity: 300,
        shape: 'spark',
        rotationSpeed: rand(-10, 10),
      });
    }
  }

  emitElementParticles(x: number, y: number, element: ElementType, count: number = 30): void {
    const color = ELEMENT_COLORS[element];
    const glow = ELEMENT_GLOW_COLORS[element];

    for (let i = 0; i < count; i++) {
      const angle = rand(0, Math.PI * 2);
      let speed: number, gravity: number, shape: Particle['shape'], life: number;

      switch (element) {
        case 'fire':
          speed = rand(50, 200);
          gravity = -150; // fire rises
          shape = 'circle';
          life = rand(0.3, 0.8);
          break;
        case 'water':
          speed = rand(80, 250);
          gravity = 400;
          shape = 'circle';
          life = rand(0.4, 0.8);
          break;
        case 'lightning':
          speed = rand(200, 600);
          gravity = 0;
          shape = 'spark';
          life = rand(0.1, 0.3);
          break;
        case 'ice':
          speed = rand(60, 180);
          gravity = 50;
          shape = 'star';
          life = rand(0.5, 1.0);
          break;
        case 'wind':
          speed = rand(100, 400);
          gravity = -50;
          shape = 'ring';
          life = rand(0.3, 0.7);
          break;
        case 'earth':
          speed = rand(80, 300);
          gravity = 600;
          shape = 'square';
          life = rand(0.3, 0.6);
          break;
        case 'dark':
          speed = rand(30, 120);
          gravity = -30;
          shape = 'circle';
          life = rand(0.6, 1.2);
          break;
        case 'light':
          speed = rand(100, 350);
          gravity = -100;
          shape = 'star';
          life = rand(0.3, 0.8);
          break;
      }

      this.addParticle({
        x: x + rand(-20, 20),
        y: y + rand(-20, 20),
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        life,
        size: rand(3, 10),
        color: Math.random() > 0.5 ? color : glow,
        gravity,
        shape,
        rotationSpeed: rand(-5, 5),
      });
    }
  }

  emitDust(x: number, y: number, count: number = 10): void {
    for (let i = 0; i < count; i++) {
      this.addParticle({
        x: x + rand(-30, 30),
        y: y + rand(-5, 5),
        vx: rand(-50, 50),
        vy: rand(-100, -20),
        life: rand(0.5, 1.2),
        size: rand(5, 15),
        color: '#C8B88A',
        gravity: 50,
        shape: 'circle',
        alpha: 0.5,
      });
    }
  }

  emitChargeParticles(x: number, y: number, element: ElementType, count: number = 5): void {
    const color = ELEMENT_GLOW_COLORS[element];
    for (let i = 0; i < count; i++) {
      const angle = rand(0, Math.PI * 2);
      const dist = rand(80, 150);
      this.addParticle({
        x: x + Math.cos(angle) * dist,
        y: y + Math.sin(angle) * dist,
        vx: -Math.cos(angle) * dist * 2,
        vy: -Math.sin(angle) * dist * 2,
        life: 0.5,
        size: rand(3, 7),
        color,
        gravity: 0,
        shape: 'circle',
      });
    }
  }

  // ---------------------------------------------------------------------------
  // Screen Shake
  // ---------------------------------------------------------------------------
  private updateShakes(dt: number): void {
    for (let i = this.shakes.length - 1; i >= 0; i--) {
      const s = this.shakes[i];
      s.elapsed += dt;
      if (s.elapsed >= s.duration) {
        this.shakes.splice(i, 1);
        continue;
      }
      const progress = s.elapsed / s.duration;
      const currentIntensity = s.intensity * Math.pow(1 - progress, s.decay);
      s.offsetX = (Math.random() * 2 - 1) * currentIntensity;
      s.offsetY = (Math.random() * 2 - 1) * currentIntensity;
    }
  }

  addScreenShake(intensity: number, duration: number, decay: number = 2): void {
    this.shakes.push({
      intensity,
      duration,
      elapsed: 0,
      offsetX: 0,
      offsetY: 0,
      decay,
    });
  }

  getShakeOffset(): { x: number; y: number } {
    let x = 0, y = 0;
    for (const s of this.shakes) {
      x += s.offsetX;
      y += s.offsetY;
    }
    return { x, y };
  }

  // --- Convenience shake presets ---
  shakeLightHit(): void {
    this.addScreenShake(5, 0.15, 3);
  }

  shakeHeavyHit(): void {
    this.addScreenShake(12, 0.3, 2);
  }

  shakeCritical(): void {
    this.addScreenShake(25, 0.5, 1.5);
  }

  shakeUltimate(): void {
    this.addScreenShake(35, 0.8, 1.2);
  }

  // ---------------------------------------------------------------------------
  // Flash Effects
  // ---------------------------------------------------------------------------
  private updateFlashes(dt: number): void {
    for (let i = this.flashes.length - 1; i >= 0; i--) {
      const f = this.flashes[i];
      f.elapsed += dt;
      if (f.elapsed >= f.duration) {
        this.flashes.splice(i, 1);
        continue;
      }
      // Flash in then out (softened to avoid harsh glare)
      const half = f.duration / 2;
      if (f.elapsed < half) {
        f.alpha = (f.elapsed / half) * 0.4;
      } else {
        f.alpha = (1 - (f.elapsed - half) / half) * 0.4;
      }
    }
  }

  addFlash(color: string, duration: number): void {
    this.flashes.push({
      color,
      alpha: 0,
      duration,
      elapsed: 0,
    });
  }

  flashElement(element: ElementType, duration: number = 0.2): void {
    this.addFlash(ELEMENT_COLORS[element], duration);
  }

  // ---------------------------------------------------------------------------
  // Floating Text
  // ---------------------------------------------------------------------------
  private updateFloatingTexts(dt: number): void {
    for (let i = this.floatingTexts.length - 1; i >= 0; i--) {
      const ft = this.floatingTexts[i];
      ft.y += ft.vy * dt;
      ft.life -= dt;
      ft.alpha = Math.max(0, ft.life / ft.maxLife);

      if (ft.life <= 0) {
        this.floatingTexts.splice(i, 1);
      }
    }
  }

  addFloatingText(
    text: string,
    x: number,
    y: number,
    color: string = '#FFFFFF',
    fontSize: number = 32,
    duration: number = 1.5,
  ): void {
    if (this.floatingTexts.length >= this.MAX_FLOATING_TEXTS) return;
    this.floatingTexts.push({
      text,
      x: x + rand(-20, 20),
      y,
      vy: -80,
      alpha: 1,
      color,
      fontSize,
      life: duration,
      maxLife: duration,
    });
  }

  showDamageNumber(x: number, y: number, damage: number, critical: boolean = false): void {
    const color = critical ? '#FF4444' : '#FFFFFF';
    const size = critical ? 48 : 36;
    const text = critical ? `${damage}!` : `${damage}`;
    this.addFloatingText(text, x, y, color, size);
  }

  showMissText(x: number, y: number): void {
    this.addFloatingText('MISS', x, y, '#888888', 30, 1.0);
  }

  showHealText(x: number, y: number, amount: number): void {
    this.addFloatingText(`+${amount}`, x, y, '#00FF00', 32);
  }

  showComboText(x: number, y: number, combo: number): void {
    this.addFloatingText(`${combo} COMBO!`, x, y, '#FFD700', 40 + combo * 2, 2.0);
  }

  // ---------------------------------------------------------------------------
  // HP Bar Animation
  // ---------------------------------------------------------------------------
  private updateHpBars(dt: number): void {
    for (const [, bar] of this.hpBars) {
      if (Math.abs(bar.current - bar.target) < 0.5) {
        bar.current = bar.target;
      } else {
        const diff = bar.target - bar.current;
        bar.current += diff * bar.speed * dt;
      }
    }
  }

  setHpBarTarget(id: string, target: number, speed: number = 5): void {
    const bar = this.hpBars.get(id);
    if (bar) {
      bar.target = target;
      bar.speed = speed;
    } else {
      this.hpBars.set(id, { current: target, target, speed });
    }
  }

  getHpBarValue(id: string): number {
    return this.hpBars.get(id)?.current ?? 0;
  }

  initHpBar(id: string, value: number): void {
    this.hpBars.set(id, { current: value, target: value, speed: 5 });
  }

  // ---------------------------------------------------------------------------
  // Aura Effects
  // ---------------------------------------------------------------------------
  private updateAuras(dt: number): void {
    for (const [, aura] of this.auras) {
      aura.phase += dt * 2;
    }
  }

  setAura(id: string, element: ElementType, intensity: number): void {
    const existing = this.auras.get(id);
    if (existing) {
      existing.element = element;
      existing.intensity = intensity;
    } else {
      this.auras.set(id, { element, intensity, phase: 0 });
    }
  }

  removeAura(id: string): void {
    this.auras.delete(id);
  }

  // ---------------------------------------------------------------------------
  // Rendering
  // ---------------------------------------------------------------------------
  render(ctx: CanvasRenderingContext2D, canvasWidth: number, canvasHeight: number): void {
    // Apply screen shake
    const shake = this.getShakeOffset();
    if (shake.x !== 0 || shake.y !== 0) {
      ctx.save();
      ctx.translate(shake.x, shake.y);
    }

    // Render particles
    this.renderParticles(ctx);

    // Render floating texts
    this.renderFloatingTexts(ctx);

    if (shake.x !== 0 || shake.y !== 0) {
      ctx.restore();
    }

    // Render flashes (full-screen overlay, not affected by shake)
    this.renderFlashes(ctx, canvasWidth, canvasHeight);

    // Render radial manga speed-lines on critical/ultimate impacts
    this.renderSpeedLines(ctx, canvasWidth, canvasHeight);
  }

  private renderSpeedLines(ctx: CanvasRenderingContext2D, w: number, h: number): void {
    if (this.speedLines.timer <= 0) return;
    const progress = this.speedLines.timer / Math.max(0.01, this.speedLines.maxTimer);
    const cx = w * 0.5;
    const cy = h * 0.48;
    const outerR = Math.hypot(w, h) * 0.65;
    const innerR = Math.min(w, h) * 0.24;

    ctx.save();
    ctx.globalAlpha = progress * 0.65;
    ctx.strokeStyle = this.speedLines.color;
    const count = 42;
    const spin = (1 - progress) * 0.4;
    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2 + spin;
      const r0 = innerR + ((i * 19) % 45);
      ctx.lineWidth = i % 3 === 0 ? 3.5 : 1.5;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0);
      ctx.lineTo(cx + Math.cos(a) * outerR, cy + Math.sin(a) * outerR);
      ctx.stroke();
    }
    ctx.restore();
  }

  private renderParticles(ctx: CanvasRenderingContext2D): void {
    for (const p of this.particles) {
      if (p.alpha <= 0) continue;
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rotation);
      ctx.globalAlpha = p.alpha;

      switch (p.shape) {
        case 'circle':
          ctx.beginPath();
          ctx.fillStyle = p.color;
          ctx.arc(0, 0, p.size, 0, Math.PI * 2);
          ctx.fill();
          break;

        case 'square':
          ctx.fillStyle = p.color;
          ctx.fillRect(-p.size / 2, -p.size / 2, p.size, p.size);
          break;

        case 'star':
          this.drawStar(ctx, 0, 0, p.size, p.color);
          break;

        case 'spark':
          ctx.strokeStyle = p.color;
          ctx.lineWidth = Math.max(1, p.size / 3);
          ctx.beginPath();
          ctx.moveTo(-p.size, 0);
          ctx.lineTo(p.size, 0);
          ctx.stroke();
          ctx.beginPath();
          ctx.moveTo(0, -p.size * 0.5);
          ctx.lineTo(0, p.size * 0.5);
          ctx.stroke();
          break;

        case 'ring':
          ctx.strokeStyle = p.color;
          ctx.lineWidth = Math.max(1, p.size / 4);
          ctx.beginPath();
          ctx.arc(0, 0, p.size, 0, Math.PI * 2);
          ctx.stroke();
          break;
      }

      ctx.restore();
    }
  }

  private drawStar(ctx: CanvasRenderingContext2D, x: number, y: number, size: number, color: string): void {
    ctx.fillStyle = color;
    ctx.beginPath();
    for (let i = 0; i < 5; i++) {
      const angle = (i * 4 * Math.PI) / 5 - Math.PI / 2;
      const px = x + Math.cos(angle) * size;
      const py = y + Math.sin(angle) * size;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill();
  }

  private renderFloatingTexts(ctx: CanvasRenderingContext2D): void {
    for (const ft of this.floatingTexts) {
      if (ft.alpha <= 0) continue;
      const age = 1 - ft.life / Math.max(0.01, ft.maxLife);
      const pop = age < 0.14 ? 0.8 + (age / 0.14) * 0.45 : age < 0.28 ? 1.25 - ((age - 0.14) / 0.14) * 0.25 : 1.0;

      ctx.save();
      ctx.globalAlpha = ft.alpha;
      ctx.translate(ft.x, ft.y);
      ctx.scale(pop, pop);
      ctx.font = `900 ${ft.fontSize}px 'Orbitron', 'Noto Sans JP', sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';

      // Glow + bold anime outline
      ctx.shadowColor = ft.color;
      ctx.shadowBlur = 12;
      ctx.strokeStyle = '#070a14';
      ctx.lineWidth = 6;
      ctx.lineJoin = 'round';
      ctx.strokeText(ft.text, 0, 0);

      // Fill
      ctx.fillStyle = ft.color;
      ctx.fillText(ft.text, 0, 0);

      ctx.restore();
    }
  }

  private renderFlashes(ctx: CanvasRenderingContext2D, w: number, h: number): void {
    for (const f of this.flashes) {
      if (f.alpha <= 0) continue;
      ctx.save();
      ctx.globalAlpha = f.alpha;
      ctx.fillStyle = f.color;
      ctx.fillRect(0, 0, w, h);
      ctx.restore();
    }
  }

  // ---------------------------------------------------------------------------
  // Aura Rendering
  // ---------------------------------------------------------------------------
  renderAura(
    ctx: CanvasRenderingContext2D,
    id: string,
    x: number,
    y: number,
    width: number,
    height: number,
  ): void {
    const aura = this.auras.get(id);
    if (!aura || aura.intensity <= 0) return;

    const color = ELEMENT_GLOW_COLORS[aura.element];
    const phase = aura.phase;
    const intensity = aura.intensity;

    ctx.save();

    // Outer glow
    const gradient = ctx.createRadialGradient(
      x, y - height * 0.3,
      width * 0.2,
      x, y - height * 0.3,
      width * 0.8 + Math.sin(phase) * 20,
    );
    gradient.addColorStop(0, hexToRGBA(color, 0.3 * intensity));
    gradient.addColorStop(0.5, hexToRGBA(color, 0.15 * intensity));
    gradient.addColorStop(1, hexToRGBA(color, 0));

    ctx.fillStyle = gradient;
    ctx.beginPath();
    ctx.ellipse(
      x,
      y - height * 0.3,
      width * 0.8 + Math.sin(phase) * 20,
      height * 0.6 + Math.cos(phase * 1.3) * 10,
      0, 0, Math.PI * 2,
    );
    ctx.fill();

    // Rising energy wisps
    for (let i = 0; i < 5; i++) {
      const wispPhase = phase + i * 1.2;
      const wispX = x + Math.sin(wispPhase * 2) * width * 0.3;
      const wispY = y - (wispPhase * 50 % (height * 0.8));
      const wispAlpha = (1 - (wispPhase * 50 % (height * 0.8)) / (height * 0.8)) * intensity * 0.5;

      ctx.beginPath();
      ctx.arc(wispX, wispY, 3 + Math.sin(wispPhase * 3) * 2, 0, Math.PI * 2);
      ctx.fillStyle = hexToRGBA(color, wispAlpha);
      ctx.fill();
    }

    ctx.restore();
  }

  // ---------------------------------------------------------------------------
  // Cleanup
  // ---------------------------------------------------------------------------
  clear(): void {
    this.particles = [];
    this.shakes = [];
    this.flashes = [];
    this.floatingTexts = [];
  }

  clearAll(): void {
    this.clear();
    this.hpBars.clear();
    this.auras.clear();
  }
}
