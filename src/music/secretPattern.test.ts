import { describe, expect, it } from 'vitest';
import {
  generateStarLattice,
  generateTorusRibbons,
  axialKey,
} from './secretPattern';
import { formatNoteName, mirrorPitch, mod12 } from './notes';

describe('The Secret Pattern of Music — exact geometry & harmony', () => {
  it('generates 12k unique hexagons per ring with no overlaps and empty center', () => {
    const lattice = generateStarLattice(12);
    // Sum_{k=1..12} 12k = 12 * 78 = 936
    expect(lattice.cells.length).toBe(936);
    expect(lattice.byAxialKey.size).toBe(936);
    // Empty center (0,0) must not exist in lattice
    expect(lattice.byAxialKey.has(axialKey(0, 0))).toBe(false);
  });

  it('produces the exact Line of Fifths (ray 7) and Line of Fourths (ray 5) from the video', () => {
    const lattice = generateStarLattice(12);

    const fifthsNames = lattice.rayCellIds[7].map((id) =>
      formatNoteName(lattice.cells[id].pitch, 'left', 'letters')
    );
    expect(fifthsNames).toEqual([
      'A',
      'E',
      'B',
      'F♯',
      'C♯',
      'G♯',
      'D♯',
      'A♯',
      'F',
      'C',
      'G',
      'D',
    ]);

    const fourthsNames = lattice.rayCellIds[5].map((id) =>
      formatNoteName(lattice.cells[id].pitch, 'right', 'letters')
    );
    expect(fourthsNames).toEqual([
      'G',
      'C',
      'F',
      'B♭',
      'E♭',
      'A♭',
      'D♭',
      'G♭',
      'B',
      'E',
      'A',
      'D',
    ]);
  });

  it('produces exact mirror symmetry across D - Ab for every single cell', () => {
    const lattice = generateStarLattice(12);
    for (const cell of lattice.cells) {
      const mirror = lattice.cells[cell.mirrorId];
      expect(mirror).toBeDefined();
      expect(mirror.mirrorId).toBe(cell.id);
      expect(mirror.x).toBeCloseTo(-cell.x, 6);
      expect(mirror.y).toBeCloseTo(cell.y, 6);
      expect(mirror.pitch).toBe(mirrorPitch(cell.pitch));
    }
  });

  it('places all 11 Major triads on the Fifths ray and mirrors them to exact Minor twins on the Fourths ray', () => {
    const lattice = generateStarLattice(12);

    const majorLabels = lattice.rayCellIds[7]
      .slice(0, 11)
      .map((id) => lattice.cells[id].chord?.label);
    const minorLabels = lattice.rayCellIds[5]
      .slice(0, 11)
      .map((id) => lattice.cells[id].chord?.label);

    expect(majorLabels).toEqual([
      'D',
      'A',
      'E',
      'B',
      'F♯',
      'C♯',
      'G♯',
      'D♯',
      'A♯',
      'F',
      'C',
    ]);
    expect(minorLabels).toEqual([
      'Gm',
      'Cm',
      'Fm',
      'B♭m',
      'E♭m',
      'A♭m',
      'D♭m',
      'G♭m',
      'Bm',
      'Em',
      'Am',
    ]);

    // Verify every Major triad's 3 hex cells actually contain {root, root+4, root+7}
    for (let i = 0; i < 11; i++) {
      const fifthCell = lattice.cells[lattice.rayCellIds[7][i]];
      const chord = fifthCell.chord!;
      const pitches = chord.memberIds.map((id) => lattice.cells[id].pitch).sort((a, b) => a - b);
      const expected = [
        chord.rootPitch,
        mod12(chord.rootPitch + 4),
        mod12(chord.rootPitch + 7),
      ].sort((a, b) => a - b);
      expect(pitches).toEqual(expected);

      // And its mirror on the Fourths ray contains {mRoot, mRoot+3, mRoot+7}
      const fourthCell = lattice.cells[lattice.rayCellIds[5][i]];
      const mChord = fourthCell.chord!;
      const mPitches = mChord.memberIds.map((id) => lattice.cells[id].pitch).sort((a, b) => a - b);
      const mExpected = [
        mChord.rootPitch,
        mod12(mChord.rootPitch + 3),
        mod12(mChord.rootPitch + 7),
      ].sort((a, b) => a - b);
      expect(mPitches).toEqual(mExpected);
    }
  });

  it('closes all 12 torus ribbons into unbroken 24-step periodic musical circles', () => {
    const tiles = generateTorusRibbons();
    expect(tiles.length).toBe(12 * 24);

    for (let m = 0; m < 12; m++) {
      const ribbon = tiles.filter((t) => t.rayIndex === m);
      expect(ribbon.length).toBe(24);
      // Inner throat (0) and outer equator (12) are both D (0)
      expect(ribbon[0].pitch).toBe(0);
      expect(ribbon[12].pitch).toBe(0);

      // Every single step around the 24-step closed circle advances by +m mod 12
      for (let s = 0; s < 24; s++) {
        const next = ribbon[(s + 1) % 24];
        expect(mod12(next.pitch - ribbon[s].pitch)).toBe(m);
      }

      // Bottom pole flips display polarity (Fifths 7 <-> Fourths 5)
      if (m === 7) {
        expect(ribbon[3].displayRayIndex).toBe(7);
        expect(ribbon[18].displayRayIndex).toBe(5);
      }
      if (m === 5) {
        expect(ribbon[3].displayRayIndex).toBe(5);
        expect(ribbon[18].displayRayIndex).toBe(7);
      }
    }
  });
});
