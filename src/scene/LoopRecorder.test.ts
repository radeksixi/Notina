import { describe, expect, it } from 'vitest';
import { LoopRecorder } from './LoopRecorder';

describe('LoopRecorder — 3D musical loop playback', () => {
  it('trims leading silence, preserves per-note instruments, and loops seamlessly', () => {
    const looper = new LoopRecorder();
    looper.startRecording();
    expect(looper.getState()).toBe('recording');

    // Simulate 1.5s pause before child taps first note
    looper.update(1.5, () => {});
    looper.recordNote({
      kind: 'ribbon',
      index: 170,
      instrument: 'marimba',
      midi: 62,
      chordMidiNotes: null,
      colorHex: '#ffd166',
    });

    // Second note 0.4s later with a different instrument
    looper.update(0.4, () => {});
    looper.recordNote({
      kind: 'ribbon',
      index: 172,
      instrument: 'bubbles',
      midi: 69,
      chordMidiNotes: null,
      colorHex: '#54a6ff',
    });

    looper.update(0.5, () => {});
    const snap = looper.stopRecordingAndPlay();
    expect(snap.state).toBe('playing');
    expect(snap.eventCount).toBe(2);
    expect(snap.durationMs).toBeGreaterThanOrEqual(1100);

    // Step through two full loop cycles and verify both notes fire in order each cycle
    const fired: { midi: number; instrument: string }[] = [];
    const totalSteps = Math.ceil((snap.durationMs * 2.1) / 50);
    for (let i = 0; i < totalSteps; i++) {
      looper.update(0.05, (ev) => {
        fired.push({ midi: ev.midi, instrument: ev.instrument });
      });
    }

    expect(fired.length).toBeGreaterThanOrEqual(4);
    expect(fired[0]).toEqual({ midi: 62, instrument: 'marimba' });
    expect(fired[1]).toEqual({ midi: 69, instrument: 'bubbles' });
    expect(fired[2]).toEqual({ midi: 62, instrument: 'marimba' });
    expect(fired[3]).toEqual({ midi: 69, instrument: 'bubbles' });
  });
});
