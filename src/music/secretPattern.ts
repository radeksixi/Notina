import {
  MOTHER_RAYS,
  PolaritySide,
  formatNoteName,
  mod12,
  buildTriadMidi,
  computeMusicalMidi,
} from './notes';

export interface HexChordInfo {
  rootPitch: number;
  quality: 'major' | 'minor';
  label: string;
  memberIds: number[];
  midiNotes: number[];
}

export interface StarHexCell {
  id: number;
  q: number;
  r: number;
  /** Flat-top 2D Euclidean coordinates (unit hex radius = 1) */
  x: number;
  y: number;
  ring: number; // 1..maxRings
  stepInRing: number; // 0..(12*ring - 1)
  pitch: number; // 0..11 relative to D=0
  side: PolaritySide;
  /** Non-null if this hex lies directly on one of the 12 mother-scale rays */
  rayIndex: number | null;
  /** Nearest sector ray (0..11) for harmonious tinting */
  sectorIndex: number;
  /** Polar angle in radians (0 = 12 o'clock / +Y, clockwise) */
  angleCW: number;
  /** Normalized radial distance 0..1 relative to maxRings */
  normalizedRadius: number;
  /** ID of the mirrored cell across the vertical D-Ab axis */
  mirrorId: number;
  /** MIDI pitch for single-note tap */
  midi: number;
  /** Present on Fifths (Major) and Fourths (Minor) ray nodes */
  chord: HexChordInfo | null;
}

export interface StarLattice {
  maxRings: number;
  cells: StarHexCell[];
  byAxialKey: Map<string, StarHexCell>;
  rayCellIds: number[][]; // 12 arrays, each length maxRings
}

export interface TorusRibbonTile {
  id: number;
  rayIndex: number; // 0..11 (azimuthal ribbon around the torus)
  meridianStep: number; // 0..23 (0=inner throat D, 12=outer equator D, 13..23=bottom pole return)
  pole: 'top' | 'bottom' | 'throat' | 'equator';
  pitch: number; // 0..11 relative to D=0, mathematically continuous: (rayIndex * meridianStep) % 12
  side: PolaritySide;
  /** Visual color ray (flips to opposite pole color on bottom half, exactly like the video!) */
  displayRayIndex: number;
  mirrorTileId: number;
  midi: number;
  /** Toroidal angle theta around main donut ring [0, 2pi) */
  theta: number;
  /** Poloidal angle phi around tube cross-section [0, 2pi) */
  phi: number;
  /** Chord info when tapping Gold Fifths (Major) or Blue Fourths (Minor) tiles */
  chord: {
    rootPitch: number;
    quality: 'major' | 'minor';
    label: string;
    midiNotes: number[];
  } | null;
}

const SQRT3 = Math.sqrt(3);

/**
 * 12 flat-top axial step directions for winding a 6-pointed star clockwise
 * starting from the 12 o'clock valley (0, k) = D.
 */
const STAR_SEGMENT_DIRS: readonly [number, number][] = [
  [1, 0], // 0: 12 o'clock valley -> 1 o'clock tip (+1)
  [0, -1], // 1: 1 o'clock tip -> 2 o'clock valley (+2)
  [1, -1], // 2: 2 o'clock valley -> 3 o'clock tip (+3)
  [-1, 0], // 3: 3 o'clock tip -> 4 o'clock valley (+4)
  [0, -1], // 4: 4 o'clock valley -> 5 o'clock tip (+5 Fourths)
  [-1, 1], // 5: 5 o'clock tip -> 6 o'clock valley (+6 Tritone)
  [-1, 0], // 6: 6 o'clock valley -> 7 o'clock tip (+7 Fifths)
  [0, 1], // 7: 7 o'clock tip -> 8 o'clock valley (+8)
  [-1, 1], // 8: 8 o'clock valley -> 9 o'clock tip (+9)
  [1, 0], // 9: 9 o'clock tip -> 10 o'clock valley (+10)
  [0, 1], // 10: 10 o'clock valley -> 11 o'clock tip (+11)
  [1, -1], // 11: 11 o'clock tip -> 12 o'clock valley (+12 = 0)
];

export function axialKey(q: number, r: number): string {
  return `${q},${r}`;
}

export function axialToFlatTopXY(q: number, r: number): { x: number; y: number } {
  return {
    x: 1.5 * q,
    y: SQRT3 * (r + q * 0.5),
  };
}

/**
 * Horizontal mirror across the vertical axis x = 0 (D - Ab axis).
 */
export function mirrorAxial(q: number, r: number): [number, number] {
  return [-q, r + q];
}

/**
 * Generates the exact 6-pointed hexagonal star lattice from Aureo Puerta Carreno's
 * "The Secret Pattern of Music", with 12k cells per ring and empty center (0, 0).
 */
export function generateStarLattice(maxRings = 12): StarLattice {
  const cells: StarHexCell[] = [];
  const byAxialKey = new Map<string, StarHexCell>();
  const rayCellIds: number[][] = Array.from({ length: 12 }, () => []);

  let nextId = 0;

  for (let k = 1; k <= maxRings; k++) {
    let q = 0;
    let r = k;
    let stepInRing = 0;

    for (let seg = 0; seg < 12; seg++) {
      const [dq, dr] = STAR_SEGMENT_DIRS[seg];
      for (let i = 0; i < k; i++) {
        const { x, y } = axialToFlatTopXY(q, r);
        const pitch = mod12(stepInRing);
        const side: PolaritySide = q === 0 ? 'mirror' : q < 0 ? 'left' : 'right';
        // Every corner/vertex of the 12-segment star loop (i === 0) lies on ray `seg`!
        const rayIndex = i === 0 ? seg : null;
        const sectorIndex = seg;

        // Clockwise angle from +Y (12 o'clock)
        let angleCW = Math.atan2(x, y);
        if (angleCW < 0) angleCW += Math.PI * 2;

        const cell: StarHexCell = {
          id: nextId++,
          q,
          r,
          x,
          y,
          ring: k,
          stepInRing,
          pitch,
          side,
          rayIndex,
          sectorIndex,
          angleCW,
          normalizedRadius: k / maxRings,
          mirrorId: -1,
          midi: computeMusicalMidi(pitch, rayIndex, k),
          chord: null,
        };

        cells.push(cell);
        byAxialKey.set(axialKey(q, r), cell);
        if (rayIndex !== null) {
          rayCellIds[rayIndex].push(cell.id);
        }

        q += dq;
        r += dr;
        stepInRing++;
      }
    }
  }

  // Link exact mirror twins across x = 0 (D - Ab axis)
  for (const cell of cells) {
    const [mq, mr] = mirrorAxial(cell.q, cell.r);
    const mirrorCell = byAxialKey.get(axialKey(mq, mr));
    cell.mirrorId = mirrorCell ? mirrorCell.id : cell.id;
  }

  // Attach Major Triads along the Fifths ray (ray 7: q=-k, r=-k)
  // and their exact Minor Twin Triads along the Fourths ray (ray 5: q=+k, r=-2k).
  // For each step k = 1..maxRings-1:
  //   Fifths center (-k, -k) has SE root (-k+1, -k-1) and NW major 3rd (-k-1, -k+1),
  //   forming a 3-hex diagonal bar = exact Major Triad!
  //   Mirroring gives the exact 3-hex Minor Triad on the Fourths ray!
  for (let k = 1; k < maxRings; k++) {
    const fifthCell = byAxialKey.get(axialKey(-k, -k));
    const rootCell = byAxialKey.get(axialKey(-k + 1, -k - 1));
    const thirdCell = byAxialKey.get(axialKey(-k - 1, -k + 1));

    if (fifthCell && rootCell && thirdCell) {
      const rootPitch = rootCell.pitch;
      const rootLabel = formatNoteName(rootPitch, 'left', 'letters');
      fifthCell.chord = {
        rootPitch,
        quality: 'major',
        label: rootLabel,
        memberIds: [rootCell.id, fifthCell.id, thirdCell.id],
        midiNotes: buildTriadMidi(rootPitch, 'major'),
      };
    }

    // Exact mirror on Fourths ray (+k, -2k):
    // Mirrors of (-k+1, -k-1), (-k, -k), (-k-1, -k+1) are:
    // (k-1, -2k), (k, -2k), (k+1, -2k) -> wait: mirrorAxial(-k+1, -k-1) = (k-1, -2k)
    // and mirrorAxial(-k-1, -k+1) = (k+1, -2k)!
    const fourthCell = byAxialKey.get(axialKey(k, -2 * k));
    const m1 = byAxialKey.get(axialKey(k - 1, -2 * k)); // fifth of minor triad
    const m3 = byAxialKey.get(axialKey(k + 1, -2 * k)); // minor 3rd of minor triad

    if (fourthCell && m1 && m3) {
      // On the minor triad, fourthCell IS the root of the minor chord!
      // Verify: k=1 -> fourthCell=(1,-2)=G(5), m3=(2,-2)=Bb(8), m1=(0,-2)=D(0) => Gm!
      const rootPitch = fourthCell.pitch;
      const rootLabel = `${formatNoteName(rootPitch, 'right', 'letters')}m`;
      fourthCell.chord = {
        rootPitch,
        quality: 'minor',
        label: rootLabel,
        memberIds: [fourthCell.id, m3.id, m1.id],
        midiNotes: buildTriadMidi(rootPitch, 'minor'),
      };
    }
  }

  return { maxRings, cells, byAxialKey, rayCellIds };
}

/**
 * Generates the 12 closed 24-step toroidal scale ribbons (288 chunky playable hex tiles).
 *
 * Topology:
 *  - meridianStep 0: inner throat (D, phi = pi)
 *  - meridianStep 1..11: top/positive pole outward along ray m (phi: pi -> 0)
 *  - meridianStep 12: outer equator (D, phi = 0)
 *  - meridianStep 13..23: bottom/negative pole inward (phi: 2pi -> pi),
 *    continuing the EXACT same musical step +m mod 12 without interruption!
 */
export function generateTorusRibbons(): TorusRibbonTile[] {
  const tiles: TorusRibbonTile[] = [];
  const totalMeridianSteps = 24;

  for (let m = 0; m < 12; m++) {
    // Azimuthal angle around the torus ring, matching the 12 clock positions of the star
    const theta = (m / 12) * Math.PI * 2;
    const mirrorRay = MOTHER_RAYS[m].oppositeRayIndex;

    for (let s = 0; s < totalMeridianSteps; s++) {
      const id = m * totalMeridianSteps + s;
      const pitch = mod12(m * s);

      let pole: TorusRibbonTile['pole'];
      if (s === 0) pole = 'throat';
      else if (s === 12) pole = 'equator';
      else if (s < 12) pole = 'top';
      else pole = 'bottom';

      // Poloidal angle phi:
      // s=0 (throat) -> phi = PI (inner side of donut hole)
      // s=6 (top crest) -> phi = PI/2
      // s=12 (outer equator) -> phi = 0
      // s=18 (bottom trough) -> phi = -PI/2 (3PI/2)
      const phi = Math.PI - (s / totalMeridianSteps) * Math.PI * 2;

      // On the bottom/negative pole, fifths become fourths and fourths become fifths!
      const displayRayIndex = pole === 'bottom' ? mirrorRay : m;

      const side: PolaritySide =
        displayRayIndex === 0 || displayRayIndex === 6
          ? 'mirror'
          : displayRayIndex >= 7
            ? 'left'
            : 'right';

      const mirrorTileId = mirrorRay * totalMeridianSteps + s;

      let chord: TorusRibbonTile['chord'] = null;
      if (displayRayIndex === 7) {
        // Gold Fifths ribbon -> Major triad (root is one fifth below the tile, or tile itself at D)
        const rootPitch = s === 0 || s === 12 ? 0 : mod12(pitch - 7);
        chord = {
          rootPitch,
          quality: 'major',
          label: formatNoteName(rootPitch, 'left', 'letters'),
          midiNotes: buildTriadMidi(rootPitch, 'major'),
        };
      } else if (displayRayIndex === 5) {
        // Blue Fourths ribbon -> Minor twin triad
        const rootPitch = s === 0 || s === 12 ? 0 : pitch;
        chord = {
          rootPitch,
          quality: 'minor',
          label: `${formatNoteName(rootPitch, 'right', 'letters')}m`,
          midiNotes: buildTriadMidi(rootPitch, 'minor'),
        };
      } else {
        // Any other ribbon can still provide a warm consonant dyad/triad in Chord Assist mode!
        const quality: 'major' | 'minor' = side === 'right' ? 'minor' : 'major';
        chord = {
          rootPitch: pitch,
          quality,
          label:
            quality === 'major'
              ? formatNoteName(pitch, side, 'letters')
              : `${formatNoteName(pitch, side, 'letters')}m`,
          midiNotes: buildTriadMidi(pitch, quality),
        };
      }

      tiles.push({
        id,
        rayIndex: m,
        meridianStep: s,
        pole,
        pitch,
        side,
        displayRayIndex,
        mirrorTileId,
        midi: computeMusicalMidi(pitch, m, s <= 12 ? s : 24 - s),
        theta,
        phi,
        chord,
      });
    }
  }

  return tiles;
}
