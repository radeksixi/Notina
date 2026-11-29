import * as THREE from 'three';
import { MOTHER_RAYS, NoteLabelMode, formatNoteName } from '../music/notes';
import { synthEngine } from '../audio/synthEngine';
import { ActiveTileHit, HexTorusMesh } from './HexTorusMesh';
import { SparkleParticles } from './SparkleParticles';
import { MirrorArcs } from './MirrorArcs';
import { FireflyPresetId, FireflySystem } from './FireflySystem';
import { ShockwaveRings } from './ShockwaveRings';
import { TorusHeart } from './TorusHeart';
import { CatchGame, CatchGameSnapshot } from './CatchGame';
import { LoopRecorder, LoopSnapshot, RecordedLoopEvent } from './LoopRecorder';
import { TunnelDust } from './TunnelDust';
import { TORUS_MAJOR_R, TORUS_MINOR_R } from './geometryMorph';

export type PlayMode = 'torus' | 'tunnel' | 'star' | 'fireflies';
export type TouchTool = 'play' | 'spin';
export type TunnelSpeedMode = 'pause' | 'slow' | 'fast';
export type WorldThemeId = 'cosmos' | 'ocean' | 'candy';
export type GyroResult = {
  enabled: boolean;
  reason: 'ok' | 'insecure' | 'denied' | 'unsupported';
};

export interface EngineCallbacks {
  onNotePlayed?: (label: string, colorHex: string, chordLabel?: string | null) => void;
  onMorphChanged?: (morph: number) => void;
  onFireflyCountChanged?: (count: number) => void;
  onStoryStateChanged?: (playing: boolean, stageLabel?: string) => void;
  onModeChanged?: (mode: PlayMode) => void;
  onCatchGameChanged?: (snapshot: CatchGameSnapshot) => void;
  onHeartbeatChanged?: (active: boolean) => void;
  onLoopChanged?: (snapshot: LoopSnapshot) => void;
}

interface PointerState {
  pointerId: number;
  kind: 'strum' | 'orbit';
  lastX: number;
  lastY: number;
  lastHitKey: string | null;
  lastHitTime: number;
}

const SPIN_PENTATONIC_MIDIS = [62, 64, 66, 69, 71, 74, 76, 78, 81];

/**
 * Self-contained Three.js engine managing the 3D Musical Torus, Inside-Torus Tunnel,
 * Morphing Hexagonal Star, Neon Tracks, 3D Shockwave Rings, Glowing Torus Heart,
 * Mirror Arcs, Firefly Music-Box Presets, Wind-Chime Spin, Catch-the-Light Game,
 * and the complete 6-stage Magic Journey ending inside the Torus!
 */
export class NotinaEngine {
  private readonly container: HTMLElement;
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene: THREE.Scene;
  private readonly camera: THREE.PerspectiveCamera;

  private readonly torusMesh: HexTorusMesh;
  private readonly torusHeart: TorusHeart;
  private readonly sparkles: SparkleParticles;
  private readonly tunnelDust: TunnelDust;
  private readonly shockwaves: ShockwaveRings;
  private readonly mirrorArcs: MirrorArcs;
  private readonly fireflies: FireflySystem;
  private readonly catchGame = new CatchGame();
  private readonly loopRecorder = new LoopRecorder();

  private readonly raycaster = new THREE.Raycaster();
  private readonly ndc = new THREE.Vector2();
  private readonly callbacks: EngineCallbacks;

  private mode: PlayMode = 'torus';
  private touchTool: TouchTool = 'play';
  private mirrorMode = false;
  private chordMode = false;
  private labelMode: NoteLabelMode = 'none';

  // Rotation & spin inertia
  private rotX = 0.48;
  private rotY = -0.32;
  private velX = 0;
  private velY = 0;
  private zoomFactor = 1.0;

  // Wind-chime spin accumulator
  private spinChimeAccum = 0;
  private spinChimeIdx = 0;

  // Morph & smooth targets
  private currentMorph = 1.0;
  private targetMorph = 1.0;

  // Inside-tunnel camera state
  private tunnelTheta = 0.0;
  private tunnelSpeed = 0.22;
  private tunnelYawOffset = 0;
  private tunnelPitchOffset = 0;

  // Camera smooth interpolation
  private readonly camPosCurrent = new THREE.Vector3(0, 2.2, 12);
  private readonly camLookCurrent = new THREE.Vector3(0, 0, 0);
  private readonly camPosTarget = new THREE.Vector3(0, 2.2, 12);
  private readonly camLookTarget = new THREE.Vector3(0, 0, 0);

  // AUM harmonic hold state
  private aumActive = false;
  private aumGlow = 0;

  // Heartbeat pulse state
  private heartbeatActive = false;
  private heartbeatAccum = 0;
  private heartbeatStep = 0;

  // Full 6-stage Magic Story ("Pokaż Magię": Star -> Mirror Chords -> Rays -> Poles -> Torus -> Inside AUM!)
  private storyPlaying = false;
  private storyTime = 0;
  private lastStoryStep = -1;
  private storyStageLabel = '';

  // Auto-calibrating full-range gyroscope state (works in Torus, Star & VR-like Inside Tunnel!)
  private gyroEnabled = false;
  private gyroCalibrated = false;
  private gyroBaseBeta = 45;
  private gyroBaseGamma = 0;
  private gyroTargetX = 0;
  private gyroTargetY = 0;
  private gyroX = 0;
  private gyroY = 0;

  // Multi-touch pointer tracking
  private readonly pointers = new Map<number, PointerState>();
  private pinchStartDist = 0;
  private pinchStartZoom = 1.0;

  private rafId = 0;
  private lastFrameMs = 0;
  private elapsed = 0;
  private disposed = false;
  private hasUserInteracted = false;

  constructor(container: HTMLElement, callbacks: EngineCallbacks = {}) {
    this.container = container;
    this.callbacks = callbacks;

    this.scene = new THREE.Scene();
    this.scene.background = null;

    const w = Math.max(1, container.clientWidth);
    const h = Math.max(1, container.clientHeight);
    this.camera = new THREE.PerspectiveCamera(50, w / h, 0.08, 120);

    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      alpha: true,
      powerPreference: 'high-performance',
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(w, h);
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.14;
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    this.renderer.domElement.style.touchAction = 'none';
    container.appendChild(this.renderer.domElement);

    // Warm studio cosmic lighting
    const ambient = new THREE.AmbientLight('#b8c4ff', 0.85);
    this.scene.add(ambient);

    const keyLight = new THREE.DirectionalLight('#fff2d6', 1.45);
    keyLight.position.set(6, 10, 8);
    this.scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight('#6ba8ff', 0.92);
    rimLight.position.set(-7, -5, -6);
    this.scene.add(rimLight);

    // Core 3D elements
    this.torusMesh = new HexTorusMesh(this.labelMode);
    this.scene.add(this.torusMesh.group);

    this.torusHeart = new TorusHeart();
    this.torusMesh.group.add(this.torusHeart.group);

    this.sparkles = new SparkleParticles();
    this.scene.add(this.sparkles.group);

    this.tunnelDust = new TunnelDust();
    this.scene.add(this.tunnelDust.points);

    this.shockwaves = new ShockwaveRings();
    this.scene.add(this.shockwaves.group);

    this.mirrorArcs = new MirrorArcs();
    this.scene.add(this.mirrorArcs.group);

    this.fireflies = new FireflySystem();
    this.scene.add(this.fireflies.group);

    this.updateCameraTargets();
    this.camPosCurrent.copy(this.camPosTarget);
    this.camLookCurrent.copy(this.camLookTarget);
    this.camera.position.copy(this.camPosCurrent);
    this.camera.lookAt(this.camLookCurrent);

    this.bindEvents();
    this.lastFrameMs = performance.now();
    this.rafId = requestAnimationFrame(this.animate);
  }

  // ---- Public API for React UI ----

  public setMode(mode: PlayMode): void {
    this.stopMagicStory();
    if (this.catchGame.isActive() && mode !== 'torus' && mode !== 'star') {
      this.stopCatchGame();
    }
    this.mode = mode;

    if (mode === 'star') {
      this.targetMorph = 0.0;
      this.rotX = 0;
      this.rotY = 0;
      this.velX = 0;
      this.velY = 0;
      this.zoomFactor = 1.0;
      this.mirrorMode = true;
      this.torusMesh.setMirrorVisible(true);
    } else if (mode === 'torus') {
      this.targetMorph = 1.0;
      this.zoomFactor = 1.0;
      this.rotX = 0.52;
      this.torusMesh.setMirrorVisible(this.mirrorMode);
    } else if (mode === 'tunnel') {
      this.targetMorph = 1.0;
      this.rotX = 0;
      this.rotY = 0;
      this.velX = 0;
      this.velY = 0;
      this.tunnelYawOffset = 0;
      this.tunnelPitchOffset = 0;
    } else if (mode === 'fireflies') {
      this.targetMorph = 1.0;
      this.zoomFactor = 1.0;
      this.rotX = 0.58;
      this.torusMesh.setMorph(1.0);
      this.currentMorph = 1.0;
      this.torusMesh.group.updateMatrixWorld(true);
      this.fireflies.spawnStarterEnsemble(this.torusMesh);
      this.callbacks.onFireflyCountChanged?.(this.fireflies.getCount());
    }

    this.callbacks.onMorphChanged?.(this.targetMorph);
  }

  public setTouchTool(tool: TouchTool): void {
    this.touchTool = tool;
  }

  public setMirrorMode(enabled: boolean): void {
    this.mirrorMode = enabled;
    this.torusMesh.setMirrorVisible(enabled);
  }

  public setChordMode(enabled: boolean): void {
    this.chordMode = enabled;
  }

  public setLabelMode(mode: NoteLabelMode): void {
    this.labelMode = mode;
    this.torusMesh.setLabelMode(mode);
  }

  public setCompactStar(compact: boolean): void {
    this.torusMesh.setCompactStar(compact);
  }

  public setTunnelSpeedMode(speedMode: TunnelSpeedMode): void {
    if (speedMode === 'pause') this.tunnelSpeed = 0;
    else if (speedMode === 'slow') this.tunnelSpeed = 0.22;
    else this.tunnelSpeed = 0.62;
  }

  public setWorldTheme(theme: WorldThemeId): void {
    if (theme === 'ocean') {
      this.torusMesh.setThemeColors('#0e344e', '#082538', '#42d4e8');
    } else if (theme === 'candy') {
      this.torusMesh.setThemeColors('#3a205c', '#2b1448', '#ff9ae2');
    } else {
      this.torusMesh.setThemeColors('#191a3a', '#121030', '#6b76c8');
    }
  }

  // ---- 3D Musical Loop Recorder ("Nagraj swoją melodię!") ----

  public toggleLoopRecord(): LoopSnapshot {
    synthEngine.unlock();
    const cur = this.loopRecorder.getState();
    let snap: LoopSnapshot;
    if (cur === 'recording') {
      snap = this.loopRecorder.stopRecordingAndPlay();
    } else {
      snap = this.loopRecorder.startRecording();
    }
    this.callbacks.onLoopChanged?.(snap);
    synthEngine.pulseHaptic(12);
    return snap;
  }

  public clearLoop(): LoopSnapshot {
    const snap = this.loopRecorder.clear();
    this.callbacks.onLoopChanged?.(snap);
    synthEngine.pulseHaptic(8);
    return snap;
  }

  public setMorph(morph: number): void {
    this.stopMagicStory();
    this.targetMorph = Math.max(0, Math.min(1, morph));
    if (this.targetMorph > 0.35 && this.mode === 'star') {
      this.rotX = THREE.MathUtils.lerp(0, 0.52, (this.targetMorph - 0.35) / 0.65);
    } else if (this.mode === 'star') {
      this.rotX = THREE.MathUtils.lerp(0, 0.12, this.targetMorph / 0.35);
    }
  }

  public applyFireflyPreset(presetId: FireflyPresetId): number {
    synthEngine.unlock();
    this.torusMesh.setMorph(1.0);
    this.currentMorph = 1.0;
    this.targetMorph = 1.0;
    this.torusMesh.group.updateMatrixWorld(true);
    const tempo = this.fireflies.applyPreset(presetId, this.torusMesh);
    this.callbacks.onFireflyCountChanged?.(this.fireflies.getCount());
    this.triggerHeartFireworks(false);
    return tempo;
  }

  public setFireflyTempo(stepsPerSec: number): void {
    this.fireflies.setTempo(stepsPerSec);
  }

  public toggleFirefliesPaused(): boolean {
    const next = !this.fireflies.isPaused();
    this.fireflies.setPaused(next);
    return next;
  }

  public mirrorFireflies(): void {
    synthEngine.unlock();
    this.torusMesh.group.updateMatrixWorld(true);
    const added = this.fireflies.mirrorAll(this.torusMesh);
    this.callbacks.onFireflyCountChanged?.(this.fireflies.getCount());
    if (added > 0) {
      synthEngine.playChord([62, 69, 74], { velocity: 0.65, strumMs: 35 });
      synthEngine.pulseHaptic(14);
    }
  }

  public clearFireflies(): void {
    this.fireflies.clear();
    this.callbacks.onFireflyCountChanged?.(0);
    synthEngine.playNote(74, { velocity: 0.45 });
  }

  public toggleHeartbeat(): boolean {
    synthEngine.unlock();
    this.heartbeatActive = !this.heartbeatActive;
    this.heartbeatAccum = 0;
    this.heartbeatStep = 0;
    if (this.heartbeatActive) {
      this.torusHeart.triggerBeat(1.3);
      synthEngine.playHeartbeatTick(0);
    }
    this.callbacks.onHeartbeatChanged?.(this.heartbeatActive);
    return this.heartbeatActive;
  }

  public setAumHold(active: boolean): void {
    this.aumActive = active;
    if (active) {
      synthEngine.startAumSwell();
    } else {
      synthEngine.stopAumSwell();
    }
  }

  // ---- Catch-the-Light Mini-Game ("Złap Światełko") ----

  public toggleCatchGame(): CatchGameSnapshot {
    synthEngine.unlock();
    this.stopMagicStory();
    if (this.catchGame.isActive()) {
      return this.stopCatchGame();
    }

    // Face the front colorful fifths/fourths hemisphere cleanly toward the child!
    const isStar = this.mode === 'star' && this.currentMorph < 0.35;
    if (!isStar) {
      if (this.mode !== 'torus') {
        this.mode = 'torus';
        this.callbacks.onModeChanged?.('torus');
      }
      this.targetMorph = 1.0;
      this.rotX = 0.54;
      this.rotY = 0;
      this.velX = 0;
      this.velY = 0;
      this.touchTool = 'play';
    } else {
      this.rotX = 0;
      this.rotY = 0;
      this.velX = 0;
      this.velY = 0;
    }

    const snap = this.catchGame.start(isStar);
    this.callbacks.onCatchGameChanged?.(snap);
    return snap;
  }

  public stopCatchGame(): CatchGameSnapshot {
    const snap = this.catchGame.stop();
    this.shockwaves.setTargetBeacon(false);
    this.callbacks.onCatchGameChanged?.(snap);
    return snap;
  }

  // ---- Complete 6-Stage Magic Journey ("Pokaż Magię" — from Star to Inside-Torus AUM!) ----

  public startMagicStory(): void {
    synthEngine.unlock();
    this.stopCatchGame();
    this.mode = 'star';
    this.storyPlaying = true;
    this.storyTime = 0;
    this.lastStoryStep = -1;
    this.storyStageLabel = '⭐ Rozkwit Gwiazdy';
    this.currentMorph = 0;
    this.targetMorph = 0;
    this.rotX = 0;
    this.rotY = 0;
    this.velX = 0;
    this.velY = 0;
    this.mirrorMode = true;
    this.torusMesh.setMirrorVisible(true);
    this.callbacks.onModeChanged?.('star');
    this.callbacks.onMorphChanged?.(0);
    this.callbacks.onStoryStateChanged?.(true, this.storyStageLabel);
  }

  public stopMagicStory(): void {
    if (!this.storyPlaying) return;
    this.storyPlaying = false;
    this.aumActive = false;
    synthEngine.stopAumSwell();
    this.callbacks.onStoryStateChanged?.(false, '');
  }

  public async setGyroEnabled(enabled: boolean): Promise<GyroResult> {
    if (!enabled) {
      this.gyroEnabled = false;
      this.gyroCalibrated = false;
      this.gyroTargetX = 0;
      this.gyroTargetY = 0;
      this.gyroX = 0;
      this.gyroY = 0;
      return { enabled: false, reason: 'ok' };
    }

    if (typeof window === 'undefined' || !('DeviceOrientationEvent' in window)) {
      return { enabled: false, reason: 'unsupported' };
    }

    if (!window.isSecureContext) {
      return { enabled: false, reason: 'insecure' };
    }

    const DevOrient = DeviceOrientationEvent as unknown as {
      requestPermission?: () => Promise<'granted' | 'denied'>;
    };
    if (typeof DevOrient.requestPermission === 'function') {
      try {
        const res = await DevOrient.requestPermission();
        if (res !== 'granted') {
          return { enabled: false, reason: 'denied' };
        }
      } catch {
        return { enabled: false, reason: 'denied' };
      }
    }

    this.gyroCalibrated = false;
    this.gyroEnabled = true;
    return { enabled: true, reason: 'ok' };
  }

  public recenterGyro(): void {
    this.gyroCalibrated = false;
  }

  // ---- Rainbow Fireworks from the Torus Heart ----

  public triggerHeartFireworks(playFanfare = true): void {
    this.torusHeart.triggerBeat(1.65);
    const heartWorld = new THREE.Vector3();
    this.torusHeart.group.getWorldPosition(heartWorld);
    const camDir = this.camera.position.clone().sub(heartWorld).normalize();
    this.shockwaves.spawn(heartWorld, camDir, '#ffd166', 6.2, 0.95);
    this.sparkles.emitBurst(heartWorld, camDir, '#ffd166', 28);

    if (playFanfare) {
      synthEngine.playCelebrationFanfare();
    }

    // Cascade a joyful rainbow wave across all 12 ribbons!
    for (let m = 0; m < 12; m++) {
      window.setTimeout(() => {
        if (this.disposed) return;
        const step = 6 + (m % 6);
        const idx = m * 24 + step;
        this.torusMesh.triggerRibbonTile(idx, 1.5, true);
        const pos = this.torusMesh.getRibbonWorldPosition(idx);
        const norm = this.torusMesh.getRibbonWorldNormal(idx);
        const col = MOTHER_RAYS[m].colorHex;
        this.sparkles.emitBurst(pos, norm, col, 6);
        this.shockwaves.spawn(pos, norm, col, 2.5, 0.55);
      }, m * 42);
    }
  }

  // ---- Events & Multi-Touch Handling ----

  private bindEvents(): void {
    const el = this.renderer.domElement;
    el.addEventListener('pointerdown', this.onPointerDown, { passive: false });
    el.addEventListener('pointermove', this.onPointerMove, { passive: false });
    el.addEventListener('pointerup', this.onPointerUp);
    el.addEventListener('pointercancel', this.onPointerUp);
    el.addEventListener('wheel', this.onWheel, { passive: false });
    window.addEventListener('resize', this.onResize);
    window.addEventListener('deviceorientation', this.onDeviceOrientation);
  }

  private onResize = (): void => {
    const w = Math.max(1, this.container.clientWidth);
    const h = Math.max(1, this.container.clientHeight);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  };

  private onDeviceOrientation = (ev: DeviceOrientationEvent): void => {
    if (!this.gyroEnabled) return;
    if (ev.beta === null && ev.gamma === null) return;
    const beta = ev.beta ?? 45;
    const gamma = ev.gamma ?? 0;

    // Auto-calibrate to whatever cozy angle the child is holding the phone!
    if (!this.gyroCalibrated) {
      this.gyroBaseBeta = THREE.MathUtils.clamp(beta, -20, 85);
      this.gyroBaseGamma = THREE.MathUtils.clamp(gamma, -45, 45);
      this.gyroCalibrated = true;
    }

    const dBeta = THREE.MathUtils.clamp((beta - this.gyroBaseBeta) / 48, -1.2, 1.2);
    const dGamma = THREE.MathUtils.clamp((gamma - this.gyroBaseGamma) / 42, -1.35, 1.35);

    this.gyroTargetX = dBeta * 0.72;
    this.gyroTargetY = dGamma * 1.1;
  };

  private onWheel = (ev: WheelEvent): void => {
    ev.preventDefault();
    if (this.mode === 'tunnel') {
      this.tunnelTheta += ev.deltaY * 0.0012;
      return;
    }
    this.zoomFactor = THREE.MathUtils.clamp(
      this.zoomFactor + ev.deltaY * 0.0008,
      0.68,
      1.45
    );
  };

  private raycastAtClientPoint(
    clientX: number,
    clientY: number
  ): { kind: 'heart' } | ActiveTileHit | null {
    const rect = this.renderer.domElement.getBoundingClientRect();
    this.ndc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    this.ndc.y = -((clientY - rect.top) / rect.height) * 2 + 1;

    this.raycaster.setFromCamera(this.ndc, this.camera);

    const targets: THREE.Object3D[] = [this.torusMesh.ribbonMesh];
    if (this.torusMesh.starFillerMesh.visible) {
      targets.push(this.torusMesh.starFillerMesh);
    }
    if (!this.catchGame.isActive()) {
      targets.push(this.torusHeart.hitMesh);
    }

    const hits = this.raycaster.intersectObjects(targets, false);
    for (const hit of hits) {
      if (hit.object === this.torusHeart.hitMesh) {
        return { kind: 'heart' };
      }
      if (hit.instanceId === undefined) continue;
      const kind = hit.object === this.torusMesh.ribbonMesh ? 'ribbon' : 'starFiller';
      if (kind === 'ribbon') {
        const tile = this.torusMesh.ribbonTiles[hit.instanceId];
        if (this.currentMorph < 0.22 && (tile.meridianStep > 12 || tile.meridianStep === 0)) {
          continue;
        }
      }
      return this.torusMesh.getTileHitInfo(kind, hit.instanceId);
    }

    return null;
  }

  private onPointerDown = (ev: PointerEvent): void => {
    ev.preventDefault();
    this.hasUserInteracted = true;
    synthEngine.unlock();
    this.stopMagicStory();

    const el = this.renderer.domElement;
    try {
      el.setPointerCapture(ev.pointerId);
    } catch {
      // ignore synthetic events
    }

    const hit =
      this.touchTool === 'play' ? this.raycastAtClientPoint(ev.clientX, ev.clientY) : null;

    if (hit && hit.kind === 'heart') {
      this.triggerHeartFireworks(true);
      if (this.loopRecorder.getState() === 'recording') {
        const snap = this.loopRecorder.recordNote({
          kind: 'heart',
          index: 0,
          instrument: synthEngine.getInstrument(),
          midi: 62,
          chordMidiNotes: [62, 66, 69, 74],
          colorHex: '#ffd166',
        });
        this.callbacks.onLoopChanged?.(snap);
      }
      this.callbacks.onNotePlayed?.('💎 D ✨', '#ffd166', null);
      return;
    }

    // Handle Catch-the-Light mini-game tap
    if (hit && this.catchGame.isActive() && hit.kind === 'ribbon') {
      const evalRes = this.catchGame.handleRibbonTap(hit.index);
      if (evalRes.result === 'hit' || evalRes.result === 'roundComplete') {
        this.activateTileVisualAndSound(hit, 1.0);
        this.callbacks.onCatchGameChanged?.(evalRes.snapshot);
        if (evalRes.result === 'roundComplete') {
          this.shockwaves.setTargetBeacon(false);
          this.triggerHeartFireworks(true);
        }
        return;
      } else if (evalRes.result === 'nudge') {
        // Soft pleasant note + gentle beacon re-pulse (never harsh!)
        this.activateTileVisualAndSound(hit, 0.45);
        if (evalRes.targetIndex !== null) {
          this.pulseGameHintTile(evalRes.targetIndex);
        }
        return;
      }
    }

    if (hit && this.mode === 'fireflies' && hit.kind === 'ribbon' && hit.rayIndex !== null) {
      const tile = this.torusMesh.ribbonTiles[hit.index];
      const action = this.fireflies.toggleFireflyOnRay(
        tile.rayIndex,
        tile.meridianStep,
        this.torusMesh
      );
      this.callbacks.onFireflyCountChanged?.(this.fireflies.getCount());
      this.activateTileVisualAndSound(hit, action === 'added' ? 0.95 : 0.45);
      this.pointers.set(ev.pointerId, {
        pointerId: ev.pointerId,
        kind: 'orbit',
        lastX: ev.clientX,
        lastY: ev.clientY,
        lastHitKey: null,
        lastHitTime: performance.now(),
      });
      return;
    }

    if (hit) {
      this.activateTileVisualAndSound(hit, 0.92);
      this.pointers.set(ev.pointerId, {
        pointerId: ev.pointerId,
        kind: 'strum',
        lastX: ev.clientX,
        lastY: ev.clientY,
        lastHitKey: `${hit.kind}:${hit.index}`,
        lastHitTime: performance.now(),
      });
    } else {
      this.pointers.set(ev.pointerId, {
        pointerId: ev.pointerId,
        kind: 'orbit',
        lastX: ev.clientX,
        lastY: ev.clientY,
        lastHitKey: null,
        lastHitTime: 0,
      });
    }

    if (this.pointers.size === 2) {
      const pts = Array.from(this.pointers.values());
      this.pinchStartDist = Math.hypot(
        pts[0].lastX - pts[1].lastX,
        pts[0].lastY - pts[1].lastY
      );
      this.pinchStartZoom = this.zoomFactor;
    }
  };

  private onPointerMove = (ev: PointerEvent): void => {
    const state = this.pointers.get(ev.pointerId);
    if (!state) return;

    const dx = ev.clientX - state.lastX;
    const dy = ev.clientY - state.lastY;
    state.lastX = ev.clientX;
    state.lastY = ev.clientY;

    if (this.pointers.size === 2 && this.mode !== 'tunnel') {
      const pts = Array.from(this.pointers.values());
      if (pts[0].kind === 'orbit' && pts[1].kind === 'orbit' && this.pinchStartDist > 12) {
        const dist = Math.hypot(pts[0].lastX - pts[1].lastX, pts[0].lastY - pts[1].lastY);
        const ratio = this.pinchStartDist / Math.max(12, dist);
        this.zoomFactor = THREE.MathUtils.clamp(this.pinchStartZoom * ratio, 0.68, 1.45);
        return;
      }
    }

    if (state.kind === 'strum' && !this.catchGame.isActive()) {
      const hit = this.raycastAtClientPoint(ev.clientX, ev.clientY);
      if (hit && hit.kind !== 'heart') {
        const key = `${hit.kind}:${hit.index}`;
        const now = performance.now();
        if (key !== state.lastHitKey && now - state.lastHitTime > 42) {
          state.lastHitKey = key;
          state.lastHitTime = now;
          this.activateTileVisualAndSound(hit, 0.78);
        }
      }
    } else if (state.kind === 'orbit') {
      if (this.mode === 'tunnel') {
        this.tunnelYawOffset = THREE.MathUtils.clamp(
          this.tunnelYawOffset - dx * 0.0045,
          -0.85,
          0.85
        );
        this.tunnelPitchOffset = THREE.MathUtils.clamp(
          this.tunnelPitchOffset - dy * 0.004,
          -0.65,
          0.65
        );
        this.tunnelTheta += dy * 0.0025;
      } else {
        this.velY = dx * 0.0085;
        this.velX = dy * 0.0072;
        this.rotY += this.velY;
        this.rotX = THREE.MathUtils.clamp(this.rotX + this.velX, -1.25, 1.38);
      }
    }
  };

  private onPointerUp = (ev: PointerEvent): void => {
    this.pointers.delete(ev.pointerId);
    if (this.pointers.size < 2) {
      this.pinchStartDist = 0;
    }
  };

  // ---- Sound + Visual Feedback ----

  private pulseGameHintTile(tileIndex: number): void {
    const hit = this.torusMesh.getTileHitInfo('ribbon', tileIndex);
    if (!hit) return;
    this.torusMesh.triggerRibbonTile(tileIndex, 1.45, false);
    this.shockwaves.spawn(hit.worldPosition, hit.worldNormal, hit.colorHex, 3.4, 0.68);
    this.sparkles.emitBurst(hit.worldPosition, hit.worldNormal, hit.colorHex, 10);
    synthEngine.playNote(hit.midi, { velocity: 0.78 });
  }

  private activateTileVisualAndSound(hit: ActiveTileHit, velocity: number): void {
    const pan = THREE.MathUtils.clamp(hit.worldPosition.x / 3.5, -0.8, 0.8);

    if (hit.kind === 'ribbon') {
      this.torusMesh.triggerRibbonTile(hit.index, 1.32, true);
    } else {
      this.torusMesh.triggerFillerCell(hit.index, 1.32);
    }

    this.sparkles.emitBurst(hit.worldPosition, hit.worldNormal, hit.colorHex, 14);
    this.shockwaves.spawn(hit.worldPosition, hit.worldNormal, hit.colorHex, 3.0, 0.58);
    this.torusHeart.triggerBeat(0.35);
    synthEngine.pulseHaptic(10);

    const playAsChord = this.chordMode && hit.chordMidiNotes !== null;
    if (playAsChord && hit.chordMemberStarIds && this.currentMorph < 0.45) {
      const chordPts: THREE.Vector3[] = [];
      for (const starId of hit.chordMemberStarIds) {
        this.torusMesh.triggerStarCellById(starId, 1.38);
        const p = this.torusMesh.getStarCellWorldPosition(starId);
        if (p) chordPts.push(p);
      }
      if (chordPts.length >= 2) {
        this.mirrorArcs.spawnChordRibbon(chordPts, hit.colorHex);
      }
    }

    if (playAsChord && hit.chordMidiNotes) {
      synthEngine.playChord(hit.chordMidiNotes, { pan, velocity, strumMs: 24 });
    } else {
      synthEngine.playNote(hit.midi, { pan, velocity });
    }

    // Record into 3D Looper if currently recording!
    if (this.loopRecorder.getState() === 'recording') {
      const snap = this.loopRecorder.recordNote({
        kind: hit.kind,
        index: hit.index,
        instrument: synthEngine.getInstrument(),
        midi: hit.midi,
        chordMidiNotes: playAsChord ? hit.chordMidiNotes : null,
        colorHex: hit.colorHex,
      });
      this.callbacks.onLoopChanged?.(snap);
    }

    const noteLabel = formatNoteName(
      hit.pitch,
      pan < -0.05 ? 'left' : 'right',
      this.labelMode === 'none' ? 'letters' : this.labelMode
    );
    this.callbacks.onNotePlayed?.(
      noteLabel,
      hit.colorHex,
      playAsChord ? hit.chordLabel : null
    );

    // Mirror Mode magic!
    if (this.mirrorMode && !this.catchGame.isActive() && hit.mirrorIndex !== hit.index) {
      const twin = this.torusMesh.getTileHitInfo(hit.kind, hit.mirrorIndex);
      if (twin) {
        this.mirrorArcs.spawnArc(hit.worldPosition, twin.worldPosition, hit.colorHex);
        window.setTimeout(() => {
          if (this.disposed) return;
          if (twin.kind === 'ribbon') {
            this.torusMesh.triggerRibbonTile(twin.index, 1.18, true);
          } else {
            this.torusMesh.triggerFillerCell(twin.index, 1.18);
          }
          this.sparkles.emitBurst(twin.worldPosition, twin.worldNormal, twin.colorHex, 10);
          this.shockwaves.spawn(twin.worldPosition, twin.worldNormal, twin.colorHex, 2.6, 0.54);

          if (playAsChord && twin.chordMemberStarIds && this.currentMorph < 0.45) {
            const twinPts: THREE.Vector3[] = [];
            for (const starId of twin.chordMemberStarIds) {
              this.torusMesh.triggerStarCellById(starId, 1.3);
              const p = this.torusMesh.getStarCellWorldPosition(starId);
              if (p) twinPts.push(p);
            }
            if (twinPts.length >= 2) {
              this.mirrorArcs.spawnChordRibbon(twinPts, twin.colorHex);
            }
          }

          const twinPan = THREE.MathUtils.clamp(twin.worldPosition.x / 3.5, -0.8, 0.8);
          if (playAsChord && twin.chordMidiNotes) {
            synthEngine.playChord(twin.chordMidiNotes, {
              pan: twinPan,
              velocity: velocity * 0.78,
              strumMs: 26,
            });
          } else {
            synthEngine.playNote(twin.midi, { pan: twinPan, velocity: velocity * 0.78 });
          }
        }, 125);
      }
    }
  }

  // ---- Complete 6-Stage Interactive Magic Story (~24s, ending INSIDE the Torus!) ----

  private updateMagicStory(dt: number): void {
    if (!this.storyPlaying) return;
    this.storyTime += dt;
    const t = this.storyTime;

    const setStage = (label: string) => {
      if (this.storyStageLabel !== label) {
        this.storyStageLabel = label;
        this.callbacks.onStoryStateChanged?.(true, label);
      }
    };

    if (t < 3.6) {
      // Stage 1: Star blooms outward ring by ring
      setStage('⭐ Rozkwit Gwiazdy');
      this.targetMorph = 0.0;
      const ringStep = Math.min(5, Math.floor(t / 0.56));
      if (ringStep !== this.lastStoryStep) {
        this.lastStoryStep = ringStep;
        for (let m = 0; m < 12; m++) {
          this.torusMesh.triggerRibbonTile(m * 24 + (ringStep + 1), 1.15, false);
        }
        synthEngine.playNote(SPIN_PENTATONIC_MIDIS[ringStep % SPIN_PENTATONIC_MIDIS.length], {
          instrument: 'harp',
          velocity: 0.65,
        });
      }
    } else if (t < 8.0) {
      // Stage 2: Golden Major Chords fold across the Mirror into Blue Minor Twins!
      setStage('🪞 Lustro: Dur ☀️ ↔ Moll 🌙');
      this.targetMorph = 0.0;
      const chordIdx = 10 + Math.min(4, Math.floor((t - 3.6) / 0.86));
      if (chordIdx !== this.lastStoryStep) {
        this.lastStoryStep = chordIdx;
        const step = (chordIdx - 10) + 1;
        const fifthsTileIdx = 7 * 24 + step;
        const hit = this.torusMesh.getTileHitInfo('ribbon', fifthsTileIdx);
        if (hit) {
          const prevChord = this.chordMode;
          this.chordMode = true;
          this.activateTileVisualAndSound(hit, 0.78);
          this.chordMode = prevChord;
        }
      }
    } else if (t < 11.4) {
      // Stage 3: All 6 rainbow mother-scale rays light up in mirrored pairs!
      setStage('🌈 Tęczowe Skale');
      this.targetMorph = 0.0;
      const pairIdx = 20 + Math.min(5, Math.floor((t - 8.0) / 0.55));
      if (pairIdx !== this.lastStoryStep) {
        this.lastStoryStep = pairIdx;
        const rayA = (pairIdx - 20) + 1; // 1..6
        const rayB = MOTHER_RAYS[rayA].oppositeRayIndex;
        for (let k = 1; k <= 6; k++) {
          this.torusMesh.triggerRibbonTile(rayA * 24 + k, 1.35, false);
          this.torusMesh.triggerRibbonTile(rayB * 24 + k, 1.35, false);
        }
        const hitA = this.torusMesh.getTileHitInfo('ribbon', rayA * 24 + 4);
        const hitB = this.torusMesh.getTileHitInfo('ribbon', rayB * 24 + 4);
        if (hitA && hitB) {
          this.mirrorArcs.spawnArc(hitA.worldPosition, hitB.worldPosition, hitA.colorHex);
          synthEngine.playChord([hitA.midi, hitB.midi], {
            instrument: 'chimes',
            velocity: 0.62,
            strumMs: 45,
          });
        }
      }
    } else if (t < 15.8) {
      // Stage 4: Tilt into 3D & open opposite bottom pole with Pole-to-Pole strings
      setStage('✨ Dwa Bieguny i Struny');
      const p = (t - 11.4) / 4.4;
      this.targetMorph = p * 0.54;
      this.rotX = p * 0.48;
      this.rotY = p * 0.85;
      const chimeIdx = 30 + Math.floor(p * 4);
      if (chimeIdx !== this.lastStoryStep) {
        this.lastStoryStep = chimeIdx;
        const ray = [2, 4, 5, 7][chimeIdx % 4];
        const hit = this.torusMesh.getTileHitInfo('ribbon', ray * 24 + 5);
        if (hit) {
          this.torusMesh.triggerRibbonTile(hit.index, 1.2, true);
          this.shockwaves.spawn(hit.worldPosition, hit.worldNormal, hit.colorHex, 2.8, 0.6);
          synthEngine.playNote(hit.midi, { instrument: 'harp', velocity: 0.56 });
        }
      }
    } else if (t < 20.0) {
      // Stage 5: Close both poles seamlessly into the 3D Musical Torus!
      setStage('🍩 Narodziny Torusa 3D');
      const p = (t - 15.8) / 4.2;
      this.targetMorph = 0.54 + p * 0.46;
      this.rotX = 0.48 + p * 0.08;
      this.rotY = 0.85 + p * 1.4;
      const chimeIdx = 40 + Math.floor(p * 5);
      if (chimeIdx !== this.lastStoryStep) {
        this.lastStoryStep = chimeIdx;
        const ray = (chimeIdx * 2) % 12;
        const hit = this.torusMesh.getTileHitInfo('ribbon', ray * 24 + 9);
        if (hit) {
          this.torusMesh.triggerRibbonTile(hit.index, 1.25, true);
          synthEngine.playNote(hit.midi, { instrument: 'chimes', velocity: 0.58 });
        }
      }
    } else if (t < 24.4) {
      // Stage 6: GRAND FINALE — FLY INSIDE THE TORUS FOR AUM!
      setStage('🚀 W środku Torusa · AUM');
      this.targetMorph = 1.0;
      if (this.lastStoryStep < 50) {
        this.lastStoryStep = 50;
        this.mode = 'tunnel';
        this.callbacks.onModeChanged?.('tunnel');
        this.aumActive = true;
        synthEngine.startAumSwell();
        this.torusHeart.triggerBeat(1.6);
      }
    } else {
      this.aumActive = false;
      synthEngine.stopAumSwell();
      this.triggerHeartFireworks(true);
      this.stopMagicStory();
    }

    this.callbacks.onMorphChanged?.(this.targetMorph);
  }

  // ---- Responsive Camera Framing ----

  private updateCameraTargets(): void {
    const aspect = this.camera.aspect || 0.5;

    if (this.mode === 'tunnel') {
      const targetFov = aspect < 0.75 ? 92 : 78;
      if (Math.abs(this.camera.fov - targetFov) > 0.2) {
        this.camera.fov = THREE.MathUtils.lerp(this.camera.fov, targetFov, 0.12);
        this.camera.updateProjectionMatrix();
      }
      const camRad = TORUS_MAJOR_R + TORUS_MINOR_R * 0.78;
      const th = this.tunnelTheta;
      const sinT = Math.sin(th);
      const cosT = Math.cos(th);
      const tangX = cosT;
      const tangZ = sinT;

      const totalYaw = THREE.MathUtils.clamp(this.tunnelYawOffset + this.gyroY * 1.05, -1.35, 1.35);
      const totalPitch = THREE.MathUtils.clamp(this.tunnelPitchOffset - this.gyroX * 1.15, -1.1, 1.1);

      this.camPosTarget.set(
        camRad * sinT,
        0.05 * Math.sin(this.elapsed * 1.3),
        -camRad * cosT
      );
      this.camLookTarget.set(
        tangX * totalYaw * 1.55,
        totalPitch * 1.35,
        tangZ * totalYaw * 1.55
      );
      return;
    }

    if (Math.abs(this.camera.fov - 50) > 0.2) {
      this.camera.fov = THREE.MathUtils.lerp(this.camera.fov, 50, 0.12);
      this.camera.updateProjectionMatrix();
    }

    const widthScale = Math.max(0.45, Math.min(1.0, aspect));
    const midMorphBell = Math.sin(this.currentMorph * Math.PI);
    const isStarFlat = this.mode === 'star' && this.currentMorph < 0.35;
    const baseDist = isStarFlat ? 10.6 : 9.4 + midMorphBell * 2.1;
    const dist = (baseDist / widthScale) * this.zoomFactor;
    const yOffset = isStarFlat ? -0.95 : this.mode === 'fireflies' ? -0.78 : -0.42;

    this.camPosTarget.set(0, yOffset, dist);
    this.camLookTarget.set(0, yOffset, 0);
  }

  // ---- Main 60 FPS Animation Loop ----

  private animate = (nowMs: number): void => {
    if (this.disposed) return;
    this.rafId = requestAnimationFrame(this.animate);

    const dt = Math.min(0.05, Math.max(0.001, (nowMs - this.lastFrameMs) / 1000));
    this.lastFrameMs = nowMs;
    this.elapsed += dt;

    // 1. Magic Journey & Catch-the-Light updates
    this.updateMagicStory(dt);

    if (this.catchGame.isActive()) {
      this.catchGame.update(dt, {
        onDemoTile: (tileIdx) => {
          this.pulseGameHintTile(tileIdx);
        },
        onHintPulse: (tileIdx) => {
          this.pulseGameHintTile(tileIdx);
        },
        onStateChange: (snap) => {
          this.callbacks.onCatchGameChanged?.(snap);
        },
      });
    }

    // 2. Smooth morph interpolation
    this.currentMorph = THREE.MathUtils.lerp(
      this.currentMorph,
      this.targetMorph,
      Math.min(1, dt * 8.5)
    );
    if (Math.abs(this.currentMorph - this.targetMorph) < 0.0005) {
      this.currentMorph = this.targetMorph;
    }

    // 3. Heartbeat rhythmic pulse (96 BPM eighth-note heartbeat = 0.3125s per tick)
    if (this.heartbeatActive) {
      this.heartbeatAccum += dt;
      const beatInterval = 0.32;
      if (this.heartbeatAccum >= beatInterval) {
        this.heartbeatAccum -= beatInterval;
        synthEngine.playHeartbeatTick(this.heartbeatStep);
        if (this.heartbeatStep % 2 === 0) {
          this.torusHeart.triggerBeat(this.heartbeatStep % 4 === 0 ? 1.15 : 0.65);
          // Subtle inner throat ring pulse synced to the heart!
          for (let m = 0; m < 12; m += 2) {
            this.torusMesh.triggerRibbonTile(m * 24, 0.5, false);
          }
        }
        this.heartbeatStep++;
      }
    }

    // Smooth low-pass gyroscope filter (silky tilt with zero jitter!)
    const gyroSmooth = Math.min(1, dt * 9.5);
    this.gyroX = THREE.MathUtils.lerp(this.gyroX, this.gyroTargetX, gyroSmooth);
    this.gyroY = THREE.MathUtils.lerp(this.gyroY, this.gyroTargetY, gyroSmooth);

    // 4. Spin inertia + Wind-Chime Spin magic!
    const hasOrbitPointer = Array.from(this.pointers.values()).some((p) => p.kind === 'orbit');

    if (this.mode === 'tunnel') {
      // Tilting left/right gently accelerates or reverses flight around the kaleidoscope tunnel!
      const gyroFlightBoost = this.gyroEnabled ? this.gyroY * 0.45 : 0;
      this.tunnelTheta += dt * (this.tunnelSpeed + gyroFlightBoost);
      this.torusMesh.group.rotation.x = THREE.MathUtils.lerp(
        this.torusMesh.group.rotation.x,
        0,
        dt * 5
      );
      this.torusMesh.group.rotation.y = THREE.MathUtils.lerp(
        this.torusMesh.group.rotation.y,
        0,
        dt * 5
      );
      this.torusMesh.group.position.y = THREE.MathUtils.lerp(
        this.torusMesh.group.position.y,
        0,
        dt * 5
      );
    } else {
      if (!hasOrbitPointer) {
        this.rotY += this.velY;
        this.rotX = THREE.MathUtils.clamp(this.rotX + this.velX, -1.25, 1.38);
        this.velX *= Math.pow(0.08, dt);
        this.velY *= Math.pow(0.08, dt);

        // Gentle living rotation in 3D Torus / Firefly modes (paused during Catch-the-Light!)
        if (this.currentMorph > 0.6 && !this.storyPlaying && !this.catchGame.isActive()) {
          this.rotY += dt * 0.14;
        }
      }

      // Wind-Chime Spin: spinning the torus briskly chimes pentatonic stardust bells!
      const spinSpeed = Math.hypot(this.velX, this.velY);
      if (this.currentMorph > 0.6 && spinSpeed > 0.022 && !this.catchGame.isActive()) {
        this.spinChimeAccum += spinSpeed * 6.5;
        if (this.spinChimeAccum >= 1.0) {
          this.spinChimeAccum = 0;
          const midi = SPIN_PENTATONIC_MIDIS[this.spinChimeIdx % SPIN_PENTATONIC_MIDIS.length];
          const ray = (this.spinChimeIdx * 5) % 12;
          const tileIdx = ray * 24 + (6 + (this.spinChimeIdx % 6));
          this.spinChimeIdx++;

          this.torusMesh.triggerRibbonTile(tileIdx, 0.95, false);
          const pos = this.torusMesh.getRibbonWorldPosition(tileIdx);
          const norm = this.torusMesh.getRibbonWorldNormal(tileIdx);
          this.sparkles.emitBurst(pos, norm, MOTHER_RAYS[ray].colorHex, 6);
          synthEngine.playNote(midi, {
            instrument: 'chimes',
            velocity: Math.min(0.65, 0.25 + spinSpeed * 4.0),
            pan: THREE.MathUtils.clamp(pos.x / 3.5, -0.75, 0.75),
            durationScale: 0.72,
          });
        }
      }

      const targetGroupRotX = this.rotX + this.gyroX;
      const targetGroupRotY = this.rotY + this.gyroY;
      this.torusMesh.group.rotation.x = THREE.MathUtils.lerp(
        this.torusMesh.group.rotation.x,
        targetGroupRotX,
        Math.min(1, dt * 12)
      );
      this.torusMesh.group.rotation.y = THREE.MathUtils.lerp(
        this.torusMesh.group.rotation.y,
        targetGroupRotY,
        Math.min(1, dt * 12)
      );
      this.torusMesh.group.position.y =
        this.currentMorph > 0.4 ? Math.sin(this.elapsed * 1.3) * 0.11 : 0;
    }

    // 5. Inviting golden pulse before first touch
    if (
      !this.hasUserInteracted &&
      Math.floor(this.elapsed * 2.2) !== Math.floor((this.elapsed - dt) * 2.2)
    ) {
      const pulseStep = Math.floor(this.elapsed * 2.2) % 24;
      this.torusMesh.triggerRibbonTile(7 * 24 + pulseStep, 0.55, false);
    }

    // 6. AUM cathedral shimmer wave
    const aumTarget = this.aumActive ? 1.0 : 0.0;
    this.aumGlow = THREE.MathUtils.lerp(this.aumGlow, aumTarget, Math.min(1, dt * 4.5));
    this.torusMesh.setAumPulse(this.aumGlow * (0.75 + 0.25 * Math.sin(this.elapsed * 5.2)));
    if (this.aumActive) {
      const waveStep = Math.floor(this.elapsed * 14) % 24;
      for (let m = 0; m < 12; m++) {
        this.torusMesh.triggerRibbonTile(m * 24 + waveStep, 0.75, false);
      }
    }

    // 7. Update 3D geometry, Heart, Fireflies, Beacon, Shockwaves, Arcs, Sparkles
    this.torusMesh.update(dt, this.elapsed, this.currentMorph);
    this.torusHeart.update(dt, this.elapsed, this.currentMorph, this.mode === 'tunnel');
    this.torusMesh.group.updateMatrixWorld(true);

    // Position Catch-the-Light guiding beacon ring tightly on the current target tile
    const gameTarget = this.catchGame.getCurrentTargetTileIndex();
    if (gameTarget !== null) {
      const pos = this.torusMesh.getRibbonWorldPosition(gameTarget);
      const norm = this.torusMesh.getRibbonWorldNormal(gameTarget);
      const tile = this.torusMesh.ribbonTiles[gameTarget];
      this.shockwaves.setTargetBeacon(true, pos, norm, MOTHER_RAYS[tile.displayRayIndex].colorHex);
      this.torusMesh.triggerRibbonTile(gameTarget, 0.65, false);
    } else {
      this.shockwaves.setTargetBeacon(false);
    }

    this.fireflies.update(dt, this.elapsed, this.torusMesh, (ev) => {
      this.torusMesh.triggerRibbonTile(ev.tileIndex, 1.18, true);
      this.sparkles.emitBurst(ev.worldPos, ev.worldNormal, ev.colorHex, 7);
      this.shockwaves.spawn(ev.worldPos, ev.worldNormal, ev.colorHex, 2.2, 0.48);

      const tile = this.torusMesh.ribbonTiles[ev.tileIndex];
      const pan = THREE.MathUtils.clamp(ev.worldPos.x / 3.5, -0.8, 0.8);
      if (this.chordMode && tile.chord) {
        synthEngine.playChord(tile.chord.midiNotes, {
          pan,
          velocity: 0.48,
          strumMs: 18,
          durationScale: 0.85,
        });
      } else {
        synthEngine.playNote(tile.midi, { pan, velocity: 0.58, durationScale: 0.9 });
      }
    });

    this.shockwaves.update(dt, this.elapsed);
    this.mirrorArcs.update(dt);
    this.sparkles.update(dt, this.elapsed);
    this.tunnelDust.update(dt, this.mode === 'tunnel', this.tunnelSpeed);

    // 7b. Advance 3D Musical Loop Recorder (plays back recorded melody with original instrument!)
    this.loopRecorder.update(
      dt,
      (ev: RecordedLoopEvent) => {
        if (ev.kind === 'heart') {
          this.triggerHeartFireworks(false);
          synthEngine.playChord(ev.chordMidiNotes ?? [62, 66, 69, 74], {
            instrument: ev.instrument,
            velocity: 0.65,
            strumMs: 32,
          });
          return;
        }
        const loopHit = this.torusMesh.getTileHitInfo(ev.kind, ev.index);
        if (!loopHit) return;
        if (ev.kind === 'ribbon') {
          this.torusMesh.triggerRibbonTile(ev.index, 1.25, true);
        } else {
          this.torusMesh.triggerFillerCell(ev.index, 1.25);
        }
        this.sparkles.emitBurst(loopHit.worldPosition, loopHit.worldNormal, ev.colorHex, 9);
        this.shockwaves.spawn(loopHit.worldPosition, loopHit.worldNormal, ev.colorHex, 2.5, 0.5);
        const pan = THREE.MathUtils.clamp(loopHit.worldPosition.x / 3.5, -0.8, 0.8);
        if (ev.chordMidiNotes) {
          synthEngine.playChord(ev.chordMidiNotes, {
            instrument: ev.instrument,
            pan,
            velocity: 0.66,
            strumMs: 22,
          });
        } else {
          synthEngine.playNote(ev.midi, {
            instrument: ev.instrument,
            pan,
            velocity: 0.72,
          });
        }
      },
      (autoSnap) => {
        this.callbacks.onLoopChanged?.(autoSnap);
      }
    );

    // 8. Smooth camera interpolation
    this.updateCameraTargets();
    const camLerp = this.mode === 'tunnel' ? Math.min(1, dt * 6.5) : Math.min(1, dt * 5.5);
    this.camPosCurrent.lerp(this.camPosTarget, camLerp);
    this.camLookCurrent.lerp(this.camLookTarget, camLerp);
    this.camera.position.copy(this.camPosCurrent);
    this.camera.lookAt(this.camLookCurrent);

    this.renderer.render(this.scene, this.camera);
  };

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.rafId);
    synthEngine.stopAumSwell();

    const el = this.renderer.domElement;
    el.removeEventListener('pointerdown', this.onPointerDown);
    el.removeEventListener('pointermove', this.onPointerMove);
    el.removeEventListener('pointerup', this.onPointerUp);
    el.removeEventListener('pointercancel', this.onPointerUp);
    el.removeEventListener('wheel', this.onWheel);
    window.removeEventListener('resize', this.onResize);
    window.removeEventListener('deviceorientation', this.onDeviceOrientation);

    this.torusMesh.dispose();
    this.torusHeart.dispose();
    this.sparkles.dispose();
    this.tunnelDust.dispose();
    this.shockwaves.dispose();
    this.mirrorArcs.dispose();
    this.fireflies.dispose();
    this.renderer.dispose();
    if (el.parentElement === this.container) {
      this.container.removeChild(el);
    }
  }
}

export { MOTHER_RAYS };
