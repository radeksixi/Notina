import { describe, expect, it } from 'vitest';
import { CatchGame } from './CatchGame';

describe('CatchGame ("Złap Światełko") — zero-fail echo mechanics', () => {
  it('progresses cleanly from demo -> waiting -> celebrating -> next level', () => {
    const game = new CatchGame();
    const snap0 = game.start(false);
    expect(snap0.active).toBe(true);
    expect(snap0.phase).toBe('demo');
    expect(snap0.totalSteps).toBe(1);

    const demoTiles: number[] = [];
    // Advance through demo phase
    for (let i = 0; i < 6; i++) {
      game.update(0.4, {
        onDemoTile: (idx) => demoTiles.push(idx),
        onHintPulse: () => {},
        onStateChange: () => {},
      });
    }

    expect(demoTiles.length).toBe(1);
    expect(game.getPhase()).toBe('waiting');
    const target = game.getCurrentTargetTileIndex()!;
    expect(target).toBe(demoTiles[0]);

    // Tapping a far-away tile gently nudges without losing or resetting score
    const farTile = ((Math.floor(target / 24) + 5) % 12) * 24 + 2;
    const nudge = game.handleRibbonTap(farTile);
    expect(nudge.result).toBe('nudge');
    expect(nudge.snapshot.score).toBe(0);

    // Tapping exact target OR adjacent neighbor (+/-1 step on same ribbon) wins round 1!
    const ray = Math.floor(target / 24);
    const step = target % 24;
    const neighbor = ray * 24 + ((step + 1) % 24);
    const win = game.handleRibbonTap(neighbor);
    expect(win.result).toBe('roundComplete');
    expect(win.snapshot.score).toBe(1);
    expect(game.getPhase()).toBe('celebrating');

    // After celebration delay, level 2 begins with 2 notes!
    for (let i = 0; i < 6; i++) {
      game.update(0.4, {
        onDemoTile: () => {},
        onHintPulse: () => {},
        onStateChange: () => {},
      });
    }
    expect(game.getSnapshot().level).toBe(2);
    expect(game.getSnapshot().totalSteps).toBe(2);
  });
});
