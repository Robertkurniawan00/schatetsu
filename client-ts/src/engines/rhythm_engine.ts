// ============================================================================
// SCHATETSU — Procedural Rhythm & Combat Timing Engine
// Synchronizes 120 BPM combat cadence with Parry timing & Aura Beat Sync
// ============================================================================

interface BeatJudgement {
  grade: 'PERFECT' | 'GREAT' | 'GOOD';
  bonusPct: number;
  label: string;
}

/**
 * Tracks a continuous BPM beat clock and scores combat / parry inputs
 * relative to musical beat alignment.
 */
export class RhythmTimingEngine {
  private bpm = 120;
  private phase = 0; // 0..1 within current beat

  setBpm(bpm: number): void {
    this.bpm = Math.max(60, Math.min(200, bpm));
  }

  update(dt: number): void {
    const beatsPerSec = this.bpm / 60;
    this.phase = (this.phase + dt * beatsPerSec) % 1;
  }

  /**
   * Normalized 0..1 beat intensity pulse peaking right on the beat downbeat.
   */
  getBeatPulse(): number {
    const dist = Math.min(this.phase, 1 - this.phase);
    return Math.max(0, 1 - dist * 4.5);
  }

  /**
   * Evaluates a combat strike or parry input against the current beat phase.
   */
  judgeTiming(responseMs: number): BeatJudgement {
    const dist = Math.min(this.phase, 1 - this.phase);
    if (dist <= 0.14 || responseMs < 1800) {
      return { grade: 'PERFECT', bonusPct: 12, label: '🎵 ON BEAT PERFECT (+12%)' };
    }
    if (dist <= 0.28 || responseMs < 3500) {
      return { grade: 'GREAT', bonusPct: 6, label: '✨ GREAT RHYTHM (+6%)' };
    }
    return { grade: 'GOOD', bonusPct: 0, label: 'GOOD' };
  }
}
