import { InstrumentId } from '../audio/synthEngine';

export type LoopState = 'empty' | 'recording' | 'playing';

export interface RecordedLoopEvent {
  offsetMs: number;
  kind: 'ribbon' | 'starFiller' | 'heart';
  index: number;
  instrument: InstrumentId;
  midi: number;
  chordMidiNotes: number[] | null;
  colorHex: string;
}

export interface LoopSnapshot {
  state: LoopState;
  eventCount: number;
  durationMs: number;
  progress: number; // 0..1 while playing or recording
}

const MAX_LOOP_MS = 12000;
const MAX_EVENTS = 64;

/**
 * Kid-friendly 3D Musical Loop Recorder:
 * - Auto-trims leading silence before the child's very first note
 * - Remembers the instrument per note so kids can layer a 2nd instrument live on top!
 * - Loops seamlessly right on the 3D Torus or Star hexagons!
 */
export class LoopRecorder {
  private state: LoopState = 'empty';
  private events: RecordedLoopEvent[] = [];
  private firstNoteRawMs: number | null = null;
  private recordElapsedMs = 0;
  private loopDurationMs = 2000;
  private playheadMs = 0;

  public getState(): LoopState {
    return this.state;
  }

  public getSnapshot(): LoopSnapshot {
    const progress =
      this.state === 'playing'
        ? this.playheadMs / Math.max(1, this.loopDurationMs)
        : this.state === 'recording'
          ? Math.min(1, this.recordElapsedMs / MAX_LOOP_MS)
          : 0;

    return {
      state: this.state,
      eventCount: this.events.length,
      durationMs: this.loopDurationMs,
      progress,
    };
  }

  public startRecording(): LoopSnapshot {
    this.events = [];
    this.firstNoteRawMs = null;
    this.recordElapsedMs = 0;
    this.playheadMs = 0;
    this.state = 'recording';
    return this.getSnapshot();
  }

  public stopRecordingAndPlay(): LoopSnapshot {
    if (this.state !== 'recording') return this.getSnapshot();
    if (this.events.length === 0) {
      this.state = 'empty';
      return this.getSnapshot();
    }

    const lastOffset = this.events[this.events.length - 1].offsetMs;
    // Give a natural musical breath at the tail of the loop
    const rawSpan =
      this.firstNoteRawMs !== null
        ? Math.max(lastOffset + 460, this.recordElapsedMs - this.firstNoteRawMs)
        : lastOffset + 460;
    this.loopDurationMs = Math.max(1100, Math.min(MAX_LOOP_MS, rawSpan));
    this.playheadMs = 0;
    this.state = 'playing';
    return this.getSnapshot();
  }

  public clear(): LoopSnapshot {
    this.events = [];
    this.firstNoteRawMs = null;
    this.recordElapsedMs = 0;
    this.playheadMs = 0;
    this.state = 'empty';
    return this.getSnapshot();
  }

  public recordNote(
    event: Omit<RecordedLoopEvent, 'offsetMs'>
  ): LoopSnapshot {
    if (this.state !== 'recording') return this.getSnapshot();
    if (this.events.length >= MAX_EVENTS) return this.getSnapshot();

    if (this.firstNoteRawMs === null) {
      this.firstNoteRawMs = this.recordElapsedMs;
    }

    const offsetMs = Math.max(0, this.recordElapsedMs - this.firstNoteRawMs);
    this.events.push({ ...event, offsetMs });
    return this.getSnapshot();
  }

  /**
   * Advances recording or playback by dt seconds and fires any due loop events.
   */
  public update(
    dt: number,
    onPlaybackEvent: (ev: RecordedLoopEvent) => void,
    onAutoFinishRecord?: (snap: LoopSnapshot) => void
  ): void {
    const dtMs = dt * 1000;

    if (this.state === 'recording') {
      this.recordElapsedMs += dtMs;
      const recordedSpan =
        this.firstNoteRawMs !== null ? this.recordElapsedMs - this.firstNoteRawMs : 0;
      if (recordedSpan >= MAX_LOOP_MS || this.recordElapsedMs >= MAX_LOOP_MS + 4000) {
        const snap = this.stopRecordingAndPlay();
        onAutoFinishRecord?.(snap);
      }
      return;
    }

    if (this.state !== 'playing' || this.events.length === 0) return;

    const prevMs = this.playheadMs;
    const nextMs = prevMs + dtMs;

    if (nextMs < this.loopDurationMs) {
      for (const ev of this.events) {
        if (ev.offsetMs >= prevMs && ev.offsetMs < nextMs) {
          onPlaybackEvent(ev);
        }
      }
      this.playheadMs = nextMs;
    } else {
      // Wrapped cleanly around the loop boundary!
      const wrappedMs = nextMs % this.loopDurationMs;
      for (const ev of this.events) {
        if (ev.offsetMs >= prevMs || ev.offsetMs < wrappedMs) {
          onPlaybackEvent(ev);
        }
      }
      this.playheadMs = wrappedMs;
    }
  }
}
