export type NoteLabelMode = 'none' | 'solfege' | 'letters';
export type PolaritySide = 'mirror' | 'left' | 'right';

/**
 * Pitch classes indexed relative to D = 0, matching the symmetry axis D - Ab
 * from "The Secret Pattern of Music" (Aureo Puerta Carreno).
 */
export const NOTE_LETTERS_SHARP = [
  'D',
  'D♯',
  'E',
  'F',
  'F♯',
  'G',
  'G♯',
  'A',
  'A♯',
  'B',
  'C',
  'C♯',
] as const;

export const NOTE_LETTERS_FLAT = [
  'D',
  'E♭',
  'E',
  'F',
  'G♭',
  'G',
  'A♭',
  'A',
  'B♭',
  'B',
  'C',
  'D♭',
] as const;

export const NOTE_SOLFEGE_SHARP = [
  'Re',
  'Re♯',
  'Mi',
  'Fa',
  'Fa♯',
  'Sol',
  'Sol♯',
  'La',
  'La♯',
  'Si',
  'Do',
  'Do♯',
] as const;

export const NOTE_SOLFEGE_FLAT = [
  'Re',
  'Mi♭',
  'Mi',
  'Fa',
  'Sol♭',
  'Sol',
  'La♭',
  'La',
  'Si♭',
  'Si',
  'Do',
  'Re♭',
] as const;

export interface MotherRayMeta {
  rayIndex: number; // 0..11 (interval in semitones mod 12)
  interval: number; // 0..11
  namePl: string;
  shortIcon: string;
  colorHex: string;
  emissiveHex: string;
  oppositeRayIndex: number; // mirrored across D-Ab axis
  period: number; // distinct steps before returning to D
}

/**
 * The 12 mother-scale rays ordered clockwise around the 6-pointed star
 * starting at 12 o'clock (ray 0 = D octave), matching the video's exact colors.
 */
export const MOTHER_RAYS: readonly MotherRayMeta[] = [
  {
    rayIndex: 0,
    interval: 0,
    namePl: 'Oktawa (D)',
    shortIcon: '⚪',
    colorHex: '#fff5d6',
    emissiveHex: '#ffe9a8',
    oppositeRayIndex: 0,
    period: 1,
  },
  {
    rayIndex: 1,
    interval: 1,
    namePl: 'Chromatyczna +1',
    shortIcon: '🟣',
    colorHex: '#b975ff',
    emissiveHex: '#9c4dff',
    oppositeRayIndex: 11,
    period: 12,
  },
  {
    rayIndex: 2,
    interval: 2,
    namePl: 'Całotonowa +2',
    shortIcon: '🟢',
    colorHex: '#3be382',
    emissiveHex: '#1ed16b',
    oppositeRayIndex: 10,
    period: 6,
  },
  {
    rayIndex: 3,
    interval: 3,
    namePl: 'Tercje małe +3',
    shortIcon: '🩵',
    colorHex: '#2ee6e6',
    emissiveHex: '#10cfd4',
    oppositeRayIndex: 9,
    period: 4,
  },
  {
    rayIndex: 4,
    interval: 4,
    namePl: 'Tercje wielkie +4',
    shortIcon: '🩷',
    colorHex: '#ff6b8b',
    emissiveHex: '#ff3f6c',
    oppositeRayIndex: 8,
    period: 3,
  },
  {
    rayIndex: 5,
    interval: 5,
    namePl: 'Kwarty (Moll 🌙)',
    shortIcon: '🔵',
    colorHex: '#54a6ff',
    emissiveHex: '#2b86ff',
    oppositeRayIndex: 7,
    period: 12,
  },
  {
    rayIndex: 6,
    interval: 6,
    namePl: 'Tryton (D–A♭)',
    shortIcon: '🤍',
    colorHex: '#eae6ff',
    emissiveHex: '#cfc6ff',
    oppositeRayIndex: 6,
    period: 2,
  },
  {
    rayIndex: 7,
    interval: 7,
    namePl: 'Kwinty (Dur ☀️)',
    shortIcon: '🟡',
    colorHex: '#ffd166',
    emissiveHex: '#ffb82e',
    oppositeRayIndex: 5,
    period: 12,
  },
  {
    rayIndex: 8,
    interval: 8,
    namePl: 'Tercje wielkie −4',
    shortIcon: '🩷',
    colorHex: '#ff6b8b',
    emissiveHex: '#ff3f6c',
    oppositeRayIndex: 4,
    period: 3,
  },
  {
    rayIndex: 9,
    interval: 9,
    namePl: 'Tercje małe −3',
    shortIcon: '🩵',
    colorHex: '#2ee6e6',
    emissiveHex: '#10cfd4',
    oppositeRayIndex: 3,
    period: 4,
  },
  {
    rayIndex: 10,
    interval: 10,
    namePl: 'Całotonowa −2',
    shortIcon: '🟢',
    colorHex: '#3be382',
    emissiveHex: '#1ed16b',
    oppositeRayIndex: 2,
    period: 6,
  },
  {
    rayIndex: 11,
    interval: 11,
    namePl: 'Chromatyczna −1',
    shortIcon: '🟣',
    colorHex: '#b975ff',
    emissiveHex: '#9c4dff',
    oppositeRayIndex: 1,
    period: 12,
  },
] as const;

export function mod12(n: number): number {
  return ((n % 12) + 12) % 12;
}

export function mirrorPitch(pitchFromD: number): number {
  return mod12(-pitchFromD);
}

export function formatNoteName(
  pitchFromD: number,
  side: PolaritySide,
  mode: NoteLabelMode
): string {
  if (mode === 'none') return '';
  const p = mod12(pitchFromD);
  const useSharps = side === 'left';
  if (mode === 'solfege') {
    return useSharps ? NOTE_SOLFEGE_SHARP[p] : NOTE_SOLFEGE_FLAT[p];
  }
  return useSharps ? NOTE_LETTERS_SHARP[p] : NOTE_LETTERS_FLAT[p];
}

export function midiToFrequency(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

/**
 * Computes a warm, phone-speaker-friendly MIDI note (MIDI 50..84) for a pitch class
 * and radial step, keeping chromatic/whole-tone/third runs smoothly melodic.
 */
export function computeMusicalMidi(
  pitchFromD: number,
  rayIndex: number | null,
  step: number
): number {
  const p = mod12(pitchFromD);

  if (rayIndex === 1) {
    // Chromatic ascending: D4 -> D5 -> D6 wrapped cleanly inside 62..84
    const s = ((step % 12) + 12) % 12;
    return 62 + s + (step === 12 ? 12 : 0);
  }
  if (rayIndex === 11) {
    // Chromatic descending: D5 -> D4
    const s = ((step % 12) + 12) % 12;
    return 74 - s - (step === 12 ? 0 : 0);
  }
  if (rayIndex === 2) {
    // Whole tones ascending
    return 62 + ((step % 6) * 2) + (step >= 6 && step < 12 ? 12 : 0);
  }
  if (rayIndex === 10) {
    // Whole tones descending
    return 74 - ((step % 6) * 2);
  }
  if (rayIndex === 3) {
    // Minor thirds ascending
    return 62 + (step % 4) * 3;
  }
  if (rayIndex === 9) {
    // Minor thirds descending
    return 74 - (step % 4) * 3;
  }
  if (rayIndex === 4) {
    // Major thirds ascending
    return 62 + (step % 3) * 4;
  }
  if (rayIndex === 8) {
    // Major thirds descending
    return 74 - (step % 3) * 4;
  }
  if (rayIndex === 0) {
    // Octave D pulse: gentle D4/D5 sparkle
    return step % 2 === 0 ? 62 : 74;
  }
  if (rayIndex === 6) {
    // Tritone mirror axis: D4 / Ab4
    return p === 0 ? 62 : 68;
  }

  // Fifths, Fourths, and filler cells: warm central marimba range C4 (60) .. B4 (71)
  // with slight brightness lift near the inner pole
  const baseC4ToB4 = 60 + mod12(p + 2);
  const innerBoost = step <= 3 ? 0 : step >= 10 ? 0 : 0;
  return baseC4ToB4 + innerBoost;
}

/**
 * Returns a close-voiced, lush 3-note triad (plus optional octave color)
 * centered in the sweet spot for phone speakers (MIDI 57..76).
 */
export function buildTriadMidi(
  rootPitchFromD: number,
  quality: 'major' | 'minor'
): number[] {
  // Place root between G3 (55) and F#4 (66) so the triad sits warmly in 55..74
  const semitoneFromC = mod12(rootPitchFromD + 2);
  let rootMidi = 60 + semitoneFromC;
  if (rootMidi > 66) rootMidi -= 12;

  const third = quality === 'major' ? 4 : 3;
  return [rootMidi, rootMidi + third, rootMidi + 7];
}
