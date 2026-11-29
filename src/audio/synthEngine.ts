import { midiToFrequency } from '../music/notes';

export type InstrumentId =
  | 'marimba'
  | 'harp'
  | 'cosmos'
  | 'kalimba'
  | 'musicbox'
  | 'chimes'
  | 'bubbles';

export interface InstrumentMeta {
  id: InstrumentId;
  namePl: string;
  icon: string;
}

export const INSTRUMENTS: readonly InstrumentMeta[] = [
  { id: 'marimba', namePl: 'Marimba', icon: '🎹' },
  { id: 'harp', namePl: 'Harfa', icon: '✨' },
  { id: 'musicbox', namePl: 'Pozytywka', icon: '🎁' },
  { id: 'chimes', namePl: 'Dzwonki', icon: '🔔' },
  { id: 'bubbles', namePl: 'Bąbelki', icon: '💧' },
  { id: 'kalimba', namePl: 'Kalimba', icon: '🫧' },
  { id: 'cosmos', namePl: 'Kosmos', icon: '🌙' },
] as const;

export interface PlayNoteOptions {
  pan?: number; // -1 (left) to +1 (right)
  velocity?: number; // 0.1..1.0
  instrument?: InstrumentId;
  durationScale?: number;
}

interface AumNodes {
  oscillators: OscillatorNode[];
  masterGain: GainNode;
  filter: BiquadFilterNode;
}

/**
 * Self-contained procedural Web Audio synthesizer tuned for phone speakers & headphones:
 * 7 fairy-tale instruments, shimmer hall reverb, stereo panning, gentle limiting,
 * AUM harmonic swell, spin wind-chimes, and a cozy rhythmic torus heartbeat pulse.
 */
export class SynthEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private dryBus: GainNode | null = null;
  private reverbBus: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;

  private instrument: InstrumentId = 'marimba';
  private volume = 0.85;
  private muted = false;
  private hapticsEnabled = true;

  private activeVoices = 0;
  private readonly maxVoices = 26;
  private aumNodes: AumNodes | null = null;

  public unlock(): void {
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext })
          .webkitAudioContext;
      if (!AudioCtx) return;

      this.ctx = new AudioCtx();
      this.setupAudioGraph(this.ctx);
    }

    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
  }

  private setupAudioGraph(ctx: AudioContext): void {
    const compressor = ctx.createDynamicsCompressor();
    compressor.threshold.value = -14;
    compressor.knee.value = 18;
    compressor.ratio.value = 6;
    compressor.attack.value = 0.004;
    compressor.release.value = 0.18;

    const warmthFilter = ctx.createBiquadFilter();
    warmthFilter.type = 'highshelf';
    warmthFilter.frequency.value = 4400;
    warmthFilter.gain.value = -3.0;

    this.masterGain = ctx.createGain();
    this.masterGain.gain.value = this.muted ? 0 : this.volume;

    this.dryBus = ctx.createGain();
    this.dryBus.gain.value = 0.78;

    this.reverbBus = ctx.createGain();
    this.reverbBus.gain.value = 0.4;

    const convolver = ctx.createConvolver();
    convolver.buffer = this.createShimmerImpulse(ctx, 2.2, 2.7);

    const reverbHighcut = ctx.createBiquadFilter();
    reverbHighcut.type = 'lowpass';
    reverbHighcut.frequency.value = 3600;

    this.dryBus.connect(warmthFilter);
    this.reverbBus.connect(convolver);
    convolver.connect(reverbHighcut);
    reverbHighcut.connect(warmthFilter);

    warmthFilter.connect(compressor);
    compressor.connect(this.masterGain);
    this.masterGain.connect(ctx.destination);

    this.noiseBuffer = this.createShortNoiseBuffer(ctx);
  }

  private createShimmerImpulse(
    ctx: AudioContext,
    durationSec: number,
    decay: number
  ): AudioBuffer {
    const rate = ctx.sampleRate;
    const length = Math.floor(rate * durationSec);
    const impulse = ctx.createBuffer(2, length, rate);

    for (let ch = 0; ch < 2; ch++) {
      const data = impulse.getChannelData(ch);
      let prev = 0;
      for (let i = 0; i < length; i++) {
        const t = i / length;
        const env = Math.pow(1 - t, decay) * (1 - Math.exp(-t * 45));
        const white = Math.random() * 2 - 1;
        prev = prev * 0.45 + white * 0.55;
        data[i] = prev * env * 0.55;
      }
    }
    return impulse;
  }

  private createShortNoiseBuffer(ctx: AudioContext): AudioBuffer {
    const length = Math.floor(ctx.sampleRate * 0.05);
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) {
      const env = 1 - i / length;
      data[i] = (Math.random() * 2 - 1) * env * env;
    }
    return buffer;
  }

  public setInstrument(id: InstrumentId): void {
    this.instrument = id;
  }

  public getInstrument(): InstrumentId {
    return this.instrument;
  }

  public setVolume(v: number): void {
    this.volume = Math.max(0, Math.min(1, v));
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(
        this.muted ? 0 : this.volume,
        this.ctx.currentTime,
        0.02
      );
    }
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(
        this.muted ? 0 : this.volume,
        this.ctx.currentTime,
        0.02
      );
    }
    if (muted) {
      this.stopAumSwell();
    }
  }

  public setHapticsEnabled(enabled: boolean): void {
    this.hapticsEnabled = enabled;
  }

  public pulseHaptic(ms = 10): void {
    if (!this.hapticsEnabled) return;
    try {
      if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
        navigator.vibrate(ms);
      }
    } catch {
      // Ignore on unsupported browsers
    }
  }

  public playNote(midi: number, opts: PlayNoteOptions = {}): void {
    this.unlock();
    if (!this.ctx || !this.dryBus || !this.reverbBus || this.muted) return;
    if (this.activeVoices >= this.maxVoices) return;

    const ctx = this.ctx;
    const now = ctx.currentTime;
    const freq = midiToFrequency(midi);
    const vel = Math.max(0.08, Math.min(1, opts.velocity ?? 0.72));
    const inst = opts.instrument ?? this.instrument;
    const durScale = opts.durationScale ?? 1;

    const outNode = this.createPannedDestination(ctx, opts.pan ?? 0);

    this.activeVoices++;
    let releaseEnd = now + 0.9;

    switch (inst) {
      case 'marimba':
        releaseEnd = this.triggerMarimba(ctx, now, freq, vel, durScale, outNode);
        break;
      case 'harp':
        releaseEnd = this.triggerHarp(ctx, now, freq, vel, durScale, outNode);
        break;
      case 'cosmos':
        releaseEnd = this.triggerCosmos(ctx, now, freq, vel, durScale, outNode);
        break;
      case 'kalimba':
        releaseEnd = this.triggerKalimba(ctx, now, freq, vel, durScale, outNode);
        break;
      case 'musicbox':
        releaseEnd = this.triggerMusicBox(ctx, now, freq, vel, durScale, outNode);
        break;
      case 'chimes':
        releaseEnd = this.triggerChimes(ctx, now, freq, vel, durScale, outNode);
        break;
      case 'bubbles':
        releaseEnd = this.triggerBubbles(ctx, now, freq, vel, durScale, outNode);
        break;
    }

    const cleanupMs = Math.max(120, Math.ceil((releaseEnd - now) * 1000) + 60);
    window.setTimeout(() => {
      this.activeVoices = Math.max(0, this.activeVoices - 1);
      try {
        outNode.disconnect();
      } catch {
        // already disconnected
      }
    }, cleanupMs);
  }

  public playChord(
    midiNotes: number[],
    opts: PlayNoteOptions & { strumMs?: number } = {}
  ): void {
    const strumMs = opts.strumMs ?? 24;
    const baseVel = (opts.velocity ?? 0.72) * 0.68;
    midiNotes.forEach((midi, index) => {
      if (index === 0 || strumMs <= 0) {
        this.playNote(midi, { ...opts, velocity: baseVel });
      } else {
        window.setTimeout(() => {
          this.playNote(midi, {
            ...opts,
            velocity: baseVel * (1 - index * 0.06),
          });
        }, index * strumMs);
      }
    });
  }

  /**
   * Soft, cozy rhythmic torus heartbeat pulse (warm D drum on beat 0/2, silky shaker on beat 1/3).
   */
  public playHeartbeatTick(stepIndex: number): void {
    this.unlock();
    if (!this.ctx || !this.dryBus || !this.reverbBus || this.muted) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;
    const beat = stepIndex % 4;

    if (beat === 0 || beat === 2) {
      // Soft wooden D-tuned heart thump (146.8 Hz -> 73.4 Hz)
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      const startFreq = beat === 0 ? 156 : 138;
      const endFreq = beat === 0 ? 73.42 : 82.4;
      osc.frequency.setValueAtTime(startFreq, now);
      osc.frequency.exponentialRampToValueAtTime(endFreq, now + 0.09);

      const g = ctx.createGain();
      const peak = beat === 0 ? 0.24 : 0.14;
      g.gain.setValueAtTime(0.0001, now);
      g.gain.linearRampToValueAtTime(peak, now + 0.008);
      g.gain.exponentialRampToValueAtTime(0.0008, now + 0.26);

      osc.connect(g);
      g.connect(this.dryBus);
      osc.start(now);
      osc.stop(now + 0.28);
    }

    if ((beat === 1 || beat === 3) && this.noiseBuffer) {
      // Gentle magical stardust shaker brush
      const noise = ctx.createBufferSource();
      noise.buffer = this.noiseBuffer;

      const hp = ctx.createBiquadFilter();
      hp.type = 'bandpass';
      hp.frequency.value = beat === 1 ? 5200 : 4100;
      hp.Q.value = 1.8;

      const g = ctx.createGain();
      g.gain.setValueAtTime(0.07, now);
      g.gain.exponentialRampToValueAtTime(0.0006, now + 0.045);

      noise.connect(hp);
      hp.connect(g);
      g.connect(this.dryBus);
      g.connect(this.reverbBus);
      noise.start(now);
    }
  }

  /**
   * Joyful celebratory cascade when the child completes a round in Catch-the-Light
   * or taps the glowing Torus Heart!
   */
  public playCelebrationFanfare(): void {
    const notes = [62, 66, 69, 74, 78, 81]; // D major radiant sparkle!
    notes.forEach((midi, i) => {
      window.setTimeout(() => {
        this.playNote(midi, {
          instrument: 'chimes',
          velocity: 0.65 - i * 0.03,
          pan: (i - 2.5) * 0.24,
          durationScale: 1.15,
        });
      }, i * 55);
    });
    this.pulseHaptic(20);
  }

  public startAumSwell(): void {
    this.unlock();
    if (!this.ctx || !this.dryBus || !this.reverbBus || this.muted) return;
    if (this.aumNodes) return;

    const ctx = this.ctx;
    const now = ctx.currentTime;

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(340, now);
    filter.frequency.exponentialRampToValueAtTime(1750, now + 1.8);
    filter.Q.value = 1.6;

    const masterGain = ctx.createGain();
    masterGain.gain.setValueAtTime(0.0001, now);
    masterGain.gain.exponentialRampToValueAtTime(0.24, now + 0.9);

    filter.connect(masterGain);
    masterGain.connect(this.dryBus);
    masterGain.connect(this.reverbBus);

    const chordMidis = [50, 57, 62, 66, 69, 74];
    const oscillators: OscillatorNode[] = [];

    chordMidis.forEach((midi, idx) => {
      const osc = ctx.createOscillator();
      osc.type = idx < 2 ? 'sine' : 'triangle';
      const baseFreq = midiToFrequency(midi);
      osc.frequency.setValueAtTime(baseFreq, now);
      osc.detune.setValueAtTime((idx % 2 === 0 ? 1 : -1) * (idx * 2.2), now);

      const voiceGain = ctx.createGain();
      voiceGain.gain.value = idx < 2 ? 0.28 : 0.14;
      osc.connect(voiceGain);
      voiceGain.connect(filter);
      osc.start(now);
      oscillators.push(osc);
    });

    this.aumNodes = { oscillators, masterGain, filter };
    this.pulseHaptic(18);
  }

  public stopAumSwell(): void {
    if (!this.aumNodes || !this.ctx) return;
    const { oscillators, masterGain } = this.aumNodes;
    this.aumNodes = null;

    const now = this.ctx.currentTime;
    try {
      masterGain.gain.cancelScheduledValues(now);
      masterGain.gain.setValueAtTime(Math.max(0.0001, masterGain.gain.value), now);
      masterGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.65);
      oscillators.forEach((osc) => osc.stop(now + 0.72));
    } catch {
      // ignore
    }
  }

  private createPannedDestination(ctx: AudioContext, pan: number): AudioNode {
    const clampedPan = Math.max(-0.85, Math.min(0.85, pan));
    if (typeof ctx.createStereoPanner === 'function') {
      const panner = ctx.createStereoPanner();
      panner.pan.value = clampedPan;
      panner.connect(this.dryBus!);
      panner.connect(this.reverbBus!);
      return panner;
    }
    const passthrough = ctx.createGain();
    passthrough.connect(this.dryBus!);
    passthrough.connect(this.reverbBus!);
    return passthrough;
  }

  private triggerMarimba(
    ctx: AudioContext,
    now: number,
    freq: number,
    vel: number,
    durScale: number,
    dest: AudioNode
  ): number {
    const decay = 0.72 * durScale;

    const osc1 = ctx.createOscillator();
    osc1.type = 'sine';
    osc1.frequency.setValueAtTime(freq, now);

    const g1 = ctx.createGain();
    g1.gain.setValueAtTime(0.0001, now);
    g1.gain.linearRampToValueAtTime(vel * 0.42, now + 0.005);
    g1.gain.exponentialRampToValueAtTime(0.0008, now + decay);

    osc1.connect(g1);
    g1.connect(dest);
    osc1.start(now);
    osc1.stop(now + decay + 0.04);

    const osc2 = ctx.createOscillator();
    osc2.type = 'sine';
    osc2.frequency.setValueAtTime(freq * 3.98, now);

    const g2 = ctx.createGain();
    g2.gain.setValueAtTime(0.0001, now);
    g2.gain.linearRampToValueAtTime(vel * 0.14, now + 0.002);
    g2.gain.exponentialRampToValueAtTime(0.0005, now + 0.065);

    osc2.connect(g2);
    g2.connect(dest);
    osc2.start(now);
    osc2.stop(now + 0.08);

    if (this.noiseBuffer) {
      const noise = ctx.createBufferSource();
      noise.buffer = this.noiseBuffer;

      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(Math.min(4200, freq * 3.2), now);
      bp.Q.value = 3.0;

      const ng = ctx.createGain();
      ng.gain.setValueAtTime(vel * 0.12, now);
      ng.gain.exponentialRampToValueAtTime(0.0005, now + 0.025);

      noise.connect(bp);
      bp.connect(ng);
      ng.connect(dest);
      noise.start(now);
    }

    return now + decay + 0.05;
  }

  private triggerHarp(
    ctx: AudioContext,
    now: number,
    freq: number,
    vel: number,
    durScale: number,
    dest: AudioNode
  ): number {
    const decay = 1.45 * durScale;

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(Math.min(6800, freq * 6), now);
    filter.frequency.exponentialRampToValueAtTime(
      Math.max(520, freq * 1.4),
      now + decay * 0.85
    );
    filter.connect(dest);

    const osc1 = ctx.createOscillator();
    osc1.type = 'triangle';
    osc1.frequency.setValueAtTime(freq, now);

    const osc2 = ctx.createOscillator();
    osc2.type = 'sine';
    osc2.frequency.setValueAtTime(freq * 2, now);
    osc2.detune.setValueAtTime(3.5, now);

    const g1 = ctx.createGain();
    g1.gain.setValueAtTime(0.0001, now);
    g1.gain.linearRampToValueAtTime(vel * 0.34, now + 0.007);
    g1.gain.exponentialRampToValueAtTime(0.0007, now + decay);

    const g2 = ctx.createGain();
    g2.gain.setValueAtTime(0.0001, now);
    g2.gain.linearRampToValueAtTime(vel * 0.13, now + 0.004);
    g2.gain.exponentialRampToValueAtTime(0.0005, now + decay * 0.55);

    osc1.connect(g1);
    g1.connect(filter);
    osc2.connect(g2);
    g2.connect(filter);

    osc1.start(now);
    osc2.start(now);
    osc1.stop(now + decay + 0.05);
    osc2.stop(now + decay * 0.6);

    return now + decay + 0.06;
  }

  private triggerCosmos(
    ctx: AudioContext,
    now: number,
    freq: number,
    vel: number,
    durScale: number,
    dest: AudioNode
  ): number {
    const attack = 0.09;
    const decay = 1.65 * durScale;

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(600, now);
    filter.frequency.exponentialRampToValueAtTime(Math.min(3600, freq * 4.5), now + 0.22);
    filter.frequency.exponentialRampToValueAtTime(550, now + decay);
    filter.Q.value = 1.2;
    filter.connect(dest);

    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(vel * 0.25, now + attack);
    g.gain.exponentialRampToValueAtTime(0.0007, now + decay);
    g.connect(filter);

    const osc1 = ctx.createOscillator();
    osc1.type = 'triangle';
    osc1.frequency.setValueAtTime(freq, now);
    osc1.detune.setValueAtTime(-5, now);

    const osc2 = ctx.createOscillator();
    osc2.type = 'sine';
    osc2.frequency.setValueAtTime(freq * 2, now);
    osc2.detune.setValueAtTime(6, now);

    const g2 = ctx.createGain();
    g2.gain.value = 0.35;

    osc1.connect(g);
    osc2.connect(g2);
    g2.connect(g);

    osc1.start(now);
    osc2.start(now);
    osc1.stop(now + decay + 0.06);
    osc2.stop(now + decay + 0.06);

    return now + decay + 0.08;
  }

  private triggerKalimba(
    ctx: AudioContext,
    now: number,
    freq: number,
    vel: number,
    durScale: number,
    dest: AudioNode
  ): number {
    const decay = 0.85 * durScale;

    const osc1 = ctx.createOscillator();
    osc1.type = 'sine';
    osc1.frequency.setValueAtTime(freq * 1.008, now);
    osc1.frequency.exponentialRampToValueAtTime(freq, now + 0.018);

    const g1 = ctx.createGain();
    g1.gain.setValueAtTime(0.0001, now);
    g1.gain.linearRampToValueAtTime(vel * 0.38, now + 0.004);
    g1.gain.exponentialRampToValueAtTime(0.0007, now + decay);

    osc1.connect(g1);
    g1.connect(dest);

    const osc2 = ctx.createOscillator();
    osc2.type = 'sine';
    osc2.frequency.setValueAtTime(freq * 2.76, now);

    const g2 = ctx.createGain();
    g2.gain.setValueAtTime(0.0001, now);
    g2.gain.linearRampToValueAtTime(vel * 0.11, now + 0.002);
    g2.gain.exponentialRampToValueAtTime(0.0005, now + 0.14);

    osc2.connect(g2);
    g2.connect(dest);

    osc1.start(now);
    osc2.start(now);
    osc1.stop(now + decay + 0.04);
    osc2.stop(now + 0.16);

    return now + decay + 0.05;
  }

  /**
   * 🎁 Pozytywka (Music Box): delicate crystalline octave-lifted bell comb tine!
   */
  private triggerMusicBox(
    ctx: AudioContext,
    now: number,
    freq: number,
    vel: number,
    durScale: number,
    dest: AudioNode
  ): number {
    const decay = 1.55 * durScale;
    // Music boxes shine warmly one octave up (kept under 2.4kHz for gentle ears)
    const f = freq < 700 ? freq * 2 : freq;

    const osc1 = ctx.createOscillator();
    osc1.type = 'sine';
    osc1.frequency.setValueAtTime(f, now);

    const g1 = ctx.createGain();
    g1.gain.setValueAtTime(0.0001, now);
    g1.gain.linearRampToValueAtTime(vel * 0.28, now + 0.002);
    g1.gain.exponentialRampToValueAtTime(0.0006, now + decay);

    osc1.connect(g1);
    g1.connect(dest);
    osc1.start(now);
    osc1.stop(now + decay + 0.04);

    // Delicate metallic comb ping (5.43x overtone, ultra short)
    const osc2 = ctx.createOscillator();
    osc2.type = 'sine';
    osc2.frequency.setValueAtTime(Math.min(7200, f * 4.95), now);

    const g2 = ctx.createGain();
    g2.gain.setValueAtTime(0.0001, now);
    g2.gain.linearRampToValueAtTime(vel * 0.075, now + 0.0015);
    g2.gain.exponentialRampToValueAtTime(0.0004, now + 0.09);

    osc2.connect(g2);
    g2.connect(dest);
    osc2.start(now);
    osc2.stop(now + 0.11);

    return now + decay + 0.05;
  }

  /**
   * 🔔 Dzwonki (Tubular Wind Chimes): dreamy singing bell with shimmering partials!
   */
  private triggerChimes(
    ctx: AudioContext,
    now: number,
    freq: number,
    vel: number,
    durScale: number,
    dest: AudioNode
  ): number {
    const decay = 2.05 * durScale;
    const f = freq < 500 ? freq * 2 : freq;

    const partials: [number, number, number][] = [
      [1.0, 0.24, decay],
      [2.0, 0.11, decay * 0.72],
      [2.76, 0.065, decay * 0.42],
      [3.99, 0.035, decay * 0.22],
    ];

    partials.forEach(([mult, amp, partDecay], idx) => {
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(Math.min(7600, f * mult), now);
      osc.detune.setValueAtTime((idx % 2 === 0 ? 1 : -1) * idx * 2.5, now);

      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, now);
      g.gain.linearRampToValueAtTime(vel * amp, now + 0.004);
      g.gain.exponentialRampToValueAtTime(0.0005, now + partDecay);

      osc.connect(g);
      g.connect(dest);
      osc.start(now);
      osc.stop(now + partDecay + 0.04);
    });

    return now + decay + 0.06;
  }

  /**
   * 💧 Bąbelki (Playful Water Bubbles): bubbly pitch-swept resonant bloop kids adore!
   */
  private triggerBubbles(
    ctx: AudioContext,
    now: number,
    freq: number,
    vel: number,
    durScale: number,
    dest: AudioNode
  ): number {
    const dur = 0.26 * durScale;

    // Classic Minnaert underwater bubble chirp: upward exponential pitch sweep!
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq * 0.68, now);
    osc.frequency.exponentialRampToValueAtTime(freq * 1.18, now + dur * 0.55);
    osc.frequency.exponentialRampToValueAtTime(freq * 1.0, now + dur);

    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(vel * 0.42, now + 0.018);
    g.gain.exponentialRampToValueAtTime(0.0008, now + dur);

    osc.connect(g);
    g.connect(dest);
    osc.start(now);
    osc.stop(now + dur + 0.03);

    // Tiny second trailing mini-bubble pop!
    const osc2 = ctx.createOscillator();
    osc2.type = 'sine';
    osc2.frequency.setValueAtTime(freq * 1.45, now + 0.055);
    osc2.frequency.exponentialRampToValueAtTime(freq * 2.0, now + 0.14);

    const g2 = ctx.createGain();
    g2.gain.setValueAtTime(0.0001, now + 0.05);
    g2.gain.linearRampToValueAtTime(vel * 0.14, now + 0.065);
    g2.gain.exponentialRampToValueAtTime(0.0005, now + 0.16);

    osc2.connect(g2);
    g2.connect(dest);
    osc2.start(now + 0.05);
    osc2.stop(now + 0.18);

    return now + dur + 0.05;
  }
}

export const synthEngine = new SynthEngine();
