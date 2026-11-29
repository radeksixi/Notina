import * as THREE from 'three';
import {
  NOTE_LETTERS_FLAT,
  NOTE_LETTERS_SHARP,
  NOTE_SOLFEGE_FLAT,
  NOTE_SOLFEGE_SHARP,
  NoteLabelMode,
} from '../music/notes';

export const ATLAS_COLS = 6;
export const ATLAS_ROWS = 4;

/**
 * Generates a single crisp 1024x1024 texture atlas (6x4 = 24 slots) for hexagon faces:
 *   Slots 0..11  : Sharp side note faces (D, D#, E, ..., C#)
 *   Slots 12..23 : Flat side note faces  (D, Eb, E, ..., Db)
 *
 * Each slot draws a lush, softly beveled crystalline jewel surface with subtle
 * specular highlight and (optionally) high-contrast note typography.
 * Switching label modes redraws this ONE canvas in ~2ms with zero draw-call overhead!
 */
export class HexLabelAtlas {
  public readonly canvas: HTMLCanvasElement;
  public readonly texture: THREE.CanvasTexture;
  private ctx: CanvasRenderingContext2D;

  constructor(initialMode: NoteLabelMode = 'none') {
    this.canvas = document.createElement('canvas');
    this.canvas.width = 1024;
    this.canvas.height = 1024;
    const ctx = this.canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Could not initialize 2D canvas context for HexLabelAtlas');
    }
    this.ctx = ctx;

    this.texture = new THREE.CanvasTexture(this.canvas);
    this.texture.colorSpace = THREE.SRGBColorSpace;
    this.texture.anisotropy = 4;
    this.texture.minFilter = THREE.LinearMipmapLinearFilter;
    this.texture.magFilter = THREE.LinearFilter;

    this.render(initialMode);
  }

  public render(mode: NoteLabelMode): void {
    const ctx = this.ctx;
    const w = this.canvas.width;
    const h = this.canvas.height;
    const cellW = w / ATLAS_COLS;
    const cellH = h / ATLAS_ROWS;

    ctx.clearRect(0, 0, w, h);

    for (let slot = 0; slot < 24; slot++) {
      const col = slot % ATLAS_COLS;
      const row = Math.floor(slot / ATLAS_COLS);
      const cx = (col + 0.5) * cellW;
      const cy = (row + 0.5) * cellH;
      const radius = Math.min(cellW, cellH) * 0.49;

      // Soft luminous crystal radial gradient (multiplied by instance color in shader!)
      const grad = ctx.createRadialGradient(
        cx - radius * 0.18,
        cy - radius * 0.22,
        radius * 0.08,
        cx,
        cy,
        radius * 1.15
      );
      grad.addColorStop(0.0, '#ffffff');
      grad.addColorStop(0.55, '#efefef');
      grad.addColorStop(0.85, '#c6c6d2');
      grad.addColorStop(1.0, '#8d8da0');

      ctx.fillStyle = grad;
      ctx.fillRect(col * cellW, row * cellH, cellW, cellH);

      // Subtle crystalline inner hex rim for tactile jewel-block depth
      ctx.save();
      ctx.beginPath();
      for (let i = 0; i < 6; i++) {
        const a = (i * Math.PI) / 3;
        const px = cx + Math.cos(a) * radius * 0.82;
        const py = cy + Math.sin(a) * radius * 0.82;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.55)';
      ctx.lineWidth = 4;
      ctx.stroke();

      // Tiny crystal highlight gem when in pure-color mode for toddler delight
      if (mode === 'none') {
        const gemGrad = ctx.createRadialGradient(
          cx - radius * 0.14,
          cy - radius * 0.16,
          1,
          cx,
          cy,
          radius * 0.36
        );
        gemGrad.addColorStop(0, 'rgba(255, 255, 255, 0.38)');
        gemGrad.addColorStop(1, 'rgba(255, 255, 255, 0)');
        ctx.fillStyle = gemGrad;
        ctx.beginPath();
        ctx.arc(cx, cy, radius * 0.36, 0, Math.PI * 2);
        ctx.fill();
      } else {
        const pitch = slot % 12;
        const isFlat = slot >= 12;
        const text =
          mode === 'solfege'
            ? isFlat
              ? NOTE_SOLFEGE_FLAT[pitch]
              : NOTE_SOLFEGE_SHARP[pitch]
            : isFlat
              ? NOTE_LETTERS_FLAT[pitch]
              : NOTE_LETTERS_SHARP[pitch];

        const fontSize =
          mode === 'solfege'
            ? text.length >= 4
              ? 36
              : text.length === 3
                ? 42
                : 50
            : text.length >= 2
              ? 58
              : 66;

        ctx.font = `800 ${fontSize}px system-ui, -apple-system, "Segoe UI", Roboto, sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';

        // Crisp dark outline + glowing light fill for legibility on both bright gold & deep blue
        ctx.lineWidth = 10;
        ctx.lineJoin = 'round';
        ctx.strokeStyle = 'rgba(14, 14, 34, 0.88)';
        ctx.strokeText(text, cx, cy + 2);

        ctx.fillStyle = '#ffffff';
        ctx.fillText(text, cx, cy + 2);
      }
      ctx.restore();
    }

    this.texture.needsUpdate = true;
  }

  public dispose(): void {
    this.texture.dispose();
  }
}

/**
 * Maps (pitch 0..11, useFlatSide) to atlas slot 0..23.
 */
export function getAtlasSlot(pitch: number, useFlat: boolean): number {
  const p = ((pitch % 12) + 12) % 12;
  return useFlat ? 12 + p : p;
}
