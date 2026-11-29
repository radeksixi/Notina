export type CatchGamePhase = 'idle' | 'demo' | 'waiting' | 'celebrating';

export interface CatchGameSnapshot {
  active: boolean;
  phase: CatchGamePhase;
  score: number;
  level: number;
  stepIndex: number;
  totalSteps: number;
}

/**
 * Zero-fail, kid-friendly "Złap Światełko" (Catch the Musical Light) echo game!
 * Teaches musical intervals (Fifths, Major 3rds, Mirror Twins) on the 3D Torus or Star
 * with zero stress, zero error buzzers, generous finger tolerance, and rainbow fireworks!
 */
export class CatchGame {
  private active = false;
  private phase: CatchGamePhase = 'idle';
  private score = 0;
  private level = 1;

  private sequence: number[] = []; // ribbon tile indices (ray * 24 + step)
  private progress = 0;
  private demoIdx = 0;
  private timer = 0;
  private hintTimer = 0;
  private isStarSurface = false;

  public start(isStarSurface: boolean): CatchGameSnapshot {
    this.active = true;
    this.score = 0;
    this.level = 1;
    this.isStarSurface = isStarSurface;
    this.beginRound();
    return this.getSnapshot();
  }

  public stop(): CatchGameSnapshot {
    this.active = false;
    this.phase = 'idle';
    this.sequence = [];
    this.progress = 0;
    return this.getSnapshot();
  }

  public isActive(): boolean {
    return this.active;
  }

  public getPhase(): CatchGamePhase {
    return this.phase;
  }

  public getCurrentTargetTileIndex(): number | null {
    if (!this.active || this.phase !== 'waiting') return null;
    return this.sequence[this.progress] ?? null;
  }

  public getSnapshot(): CatchGameSnapshot {
    return {
      active: this.active,
      phase: this.phase,
      score: this.score,
      level: this.level,
      stepIndex: this.progress,
      totalSteps: this.sequence.length,
    };
  }

  private beginRound(): void {
    const seqLen = Math.min(5, 1 + Math.floor(this.level / 2));
    this.sequence = this.generateMusicalSequence(seqLen);
    this.progress = 0;
    this.demoIdx = 0;
    this.phase = 'demo';
    this.timer = 0.35; // brief joyful pause before first demo chime
    this.hintTimer = 0;
  }

  /**
   * Generates front-facing, easily reachable, musically meaningful tile sequences
   * (Fifths climbs, Mirror Twins, Rainbow hops) so children never have to hunt behind the donut!
   */
  private generateMusicalSequence(length: number): number[] {
    // Steps 2..5 in Star mode (inside the 6-ring compact star) or steps 5..10 on front-top of Torus
    const minStep = this.isStarSurface ? 2 : 5;
    const maxStep = this.isStarSurface ? 5 : 10;
    const pickStep = () =>
      minStep + Math.floor(Math.random() * (maxStep - minStep + 1));

    // Front-facing rays around 5-6-7-8 o'clock (Blue Fourths, White Tritone, Gold Fifths, Pink 3rds)
    const frontRays = this.isStarSurface ? [2, 4, 5, 7, 8, 10] : [4, 5, 6, 7, 8];
    const motifType = (this.level - 1) % 3;
    const seq: number[] = [];

    if (motifType === 0) {
      // Climbing Golden Fifths or Blue Fourths melody
      const ray = Math.random() < 0.5 ? 7 : 5;
      let s = minStep + Math.floor(Math.random() * 2);
      for (let i = 0; i < length; i++) {
        seq.push(ray * 24 + Math.min(maxStep, s));
        s = s + 1 <= maxStep ? s + 1 : minStep;
      }
    } else if (motifType === 1) {
      // Mirror Twin Echo: alternating Gold Fifths (7) <-> Blue Fourths (5)!
      for (let i = 0; i < length; i++) {
        const ray = i % 2 === 0 ? 7 : 5;
        const s = minStep + ((i + Math.floor(this.level / 2)) % (maxStep - minStep + 1));
        seq.push(ray * 24 + s);
      }
    } else {
      // Rainbow Hop across adjacent glowing ribbons
      for (let i = 0; i < length; i++) {
        const ray = frontRays[(i + this.level + Math.floor(Math.random() * 2)) % frontRays.length];
        seq.push(ray * 24 + pickStep());
      }
    }

    return seq;
  }

  public update(
    dt: number,
    callbacks: {
      onDemoTile: (tileIndex: number) => void;
      onHintPulse: (tileIndex: number) => void;
      onStateChange: (snap: CatchGameSnapshot) => void;
    }
  ): void {
    if (!this.active) return;

    if (this.phase === 'demo') {
      this.timer -= dt;
      if (this.timer <= 0) {
        if (this.demoIdx < this.sequence.length) {
          callbacks.onDemoTile(this.sequence[this.demoIdx]);
          this.demoIdx++;
          this.timer = 0.72;
        } else {
          this.phase = 'waiting';
          this.hintTimer = 2.4;
          callbacks.onStateChange(this.getSnapshot());
        }
      }
    } else if (this.phase === 'waiting') {
      this.hintTimer -= dt;
      if (this.hintTimer <= 0) {
        const target = this.getCurrentTargetTileIndex();
        if (target !== null) {
          callbacks.onHintPulse(target);
        }
        this.hintTimer = 2.6;
      }
    } else if (this.phase === 'celebrating') {
      this.timer -= dt;
      if (this.timer <= 0) {
        this.level++;
        this.beginRound();
        callbacks.onStateChange(this.getSnapshot());
      }
    }
  }

  /**
   * Evaluates a child's tap with generous neighbor tolerance (±1 step on the same ribbon)
   * so small fingers on a phone screen feel victorious and never frustrated!
   */
  public handleRibbonTap(
    tappedTileIndex: number
  ): { result: 'ignored' | 'nudge' | 'hit' | 'roundComplete'; targetIndex: number | null; snapshot: CatchGameSnapshot } {
    if (!this.active || this.phase !== 'waiting') {
      return { result: 'ignored', targetIndex: null, snapshot: this.getSnapshot() };
    }

    const target = this.sequence[this.progress];
    const targetRay = Math.floor(target / 24);
    const targetStep = target % 24;
    const tapRay = Math.floor(tappedTileIndex / 24);
    const tapStep = tappedTileIndex % 24;

    const stepDiff = Math.min(Math.abs(targetStep - tapStep), 24 - Math.abs(targetStep - tapStep));
    const isMatch = tapRay === targetRay && stepDiff <= 1;

    if (!isMatch) {
      this.hintTimer = 1.4;
      return { result: 'nudge', targetIndex: target, snapshot: this.getSnapshot() };
    }

    this.score++;
    this.progress++;
    this.hintTimer = 2.4;

    if (this.progress >= this.sequence.length) {
      this.phase = 'celebrating';
      this.timer = 1.65;
      return { result: 'roundComplete', targetIndex: target, snapshot: this.getSnapshot() };
    }

    return { result: 'hit', targetIndex: target, snapshot: this.getSnapshot() };
  }
}
