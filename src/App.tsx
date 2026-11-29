import React, { useCallback, useEffect, useRef, useState } from 'react';
import { INSTRUMENTS, InstrumentId, synthEngine } from './audio/synthEngine';
import { NoteLabelMode } from './music/notes';
import {
  NotinaEngine,
  PlayMode,
  TouchTool,
  TunnelSpeedMode,
  WorldThemeId,
} from './scene/NotinaEngine';
import { FireflyPresetId } from './scene/FireflySystem';
import { CatchGameSnapshot } from './scene/CatchGame';
import { LoopSnapshot } from './scene/LoopRecorder';
import {
  BeforeInstallPromptEvent,
  ScreenWakeLockController,
  isFullscreenSupported,
  isInFullscreen,
  isIosSafari,
  isRunningAsInstalledPwa,
  toggleBrowserFullscreen,
} from './utils/mobilePwa';
import { BottomDock } from './ui/BottomDock';
import { MorphSlider } from './ui/MorphSlider';
import { FireflyControls } from './ui/FireflyControls';
import { SettingsDrawer } from './ui/SettingsDrawer';

interface NoteToastState {
  id: number;
  text: string;
  color: string;
}

const INITIAL_GAME: CatchGameSnapshot = {
  active: false,
  phase: 'idle',
  score: 0,
  level: 1,
  stepIndex: 0,
  totalSteps: 0,
};

const INITIAL_LOOP: LoopSnapshot = {
  state: 'empty',
  eventCount: 0,
  durationMs: 0,
  progress: 0,
};

export const App: React.FC = () => {
  const canvasHostRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<NotinaEngine | null>(null);
  const wakeLockRef = useRef<ScreenWakeLockController | null>(null);
  const installPromptRef = useRef<BeforeInstallPromptEvent | null>(null);

  const [mode, setMode] = useState<PlayMode>('torus');
  const [touchTool, setTouchTool] = useState<TouchTool>('play');
  const [tunnelSpeed, setTunnelSpeed] = useState<TunnelSpeedMode>('slow');
  const [mirrorMode, setMirrorMode] = useState(false);
  const [chordMode, setChordMode] = useState(false);
  const [morph, setMorph] = useState(1.0);
  const [storyPlaying, setStoryPlaying] = useState(false);
  const [storyStage, setStoryStage] = useState('');
  const [aumHeld, setAumHeld] = useState(false);
  const [heartbeat, setHeartbeat] = useState(false);
  const [catchGame, setCatchGame] = useState<CatchGameSnapshot>(INITIAL_GAME);
  const [loopSnap, setLoopSnap] = useState<LoopSnapshot>(INITIAL_LOOP);

  const [instrument, setInstrument] = useState<InstrumentId>('marimba');
  const [labelMode, setLabelMode] = useState<NoteLabelMode>('none');
  const [worldTheme, setWorldTheme] = useState<WorldThemeId>('cosmos');
  const [compactStar, setCompactStar] = useState(true);
  const [volume, setVolume] = useState(0.85);
  const [muted, setMuted] = useState(false);
  const [haptics, setHaptics] = useState(true);

  const [gyroEnabled, setGyroEnabled] = useState(false);
  const [gyroStatusMsg, setGyroStatusMsg] = useState<string | null>(null);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [canInstallPwa, setCanInstallPwa] = useState(false);
  const [isInstalledPwa, setIsInstalledPwa] = useState(() => isRunningAsInstalledPwa());
  const fullscreenSupported = isFullscreenSupported();
  const isIos = isIosSafari();

  const [fireflyCount, setFireflyCount] = useState(0);
  const [fireflyTempo, setFireflyTempo] = useState(2.0);
  const [fireflyPaused, setFireflyPaused] = useState(false);
  const [activePreset, setActivePreset] = useState<FireflyPresetId | null>('lullaby');

  const [settingsOpen, setSettingsOpen] = useState(false);
  const [toast, setToast] = useState<NoteToastState | null>(null);
  const toastIdRef = useRef(0);

  const pushToast = useCallback((text: string, color = '#ffd166') => {
    toastIdRef.current += 1;
    setToast({ id: toastIdRef.current, text, color });
  }, []);

  useEffect(() => {
    const host = canvasHostRef.current;
    if (!host) return;

    const engine = new NotinaEngine(host, {
      onNotePlayed: (noteLabel, colorHex, chordLabel) => {
        const display = chordLabel ? `${chordLabel} ✨` : noteLabel;
        if (!display) return;
        pushToast(display, colorHex);
      },
      onMorphChanged: (m) => setMorph(m),
      onFireflyCountChanged: (c) => {
        setFireflyCount(c);
        if (c === 0) setActivePreset(null);
      },
      onStoryStateChanged: (playing, stageLabel) => {
        setStoryPlaying(playing);
        setStoryStage(stageLabel ?? '');
      },
      onModeChanged: (nextMode) => setMode(nextMode),
      onCatchGameChanged: (snap) => setCatchGame(snap),
      onHeartbeatChanged: (active) => setHeartbeat(active),
      onLoopChanged: (snap) => setLoopSnap(snap),
    });

    engineRef.current = engine;

    const wakeLock = new ScreenWakeLockController();
    wakeLockRef.current = wakeLock;
    const onFirstTouch = () => {
      void wakeLock.enable();
      window.removeEventListener('pointerdown', onFirstTouch);
    };
    window.addEventListener('pointerdown', onFirstTouch, { passive: true });

    const onBeforeInstall = (ev: Event) => {
      ev.preventDefault();
      installPromptRef.current = ev as BeforeInstallPromptEvent;
      setCanInstallPwa(true);
    };
    const onAppInstalled = () => {
      installPromptRef.current = null;
      setCanInstallPwa(false);
      setIsInstalledPwa(true);
    };
    const onFsChange = () => setIsFullscreen(isInFullscreen());

    window.addEventListener('beforeinstallprompt', onBeforeInstall);
    window.addEventListener('appinstalled', onAppInstalled);
    document.addEventListener('fullscreenchange', onFsChange);
    document.addEventListener('webkitfullscreenchange', onFsChange);

    return () => {
      window.removeEventListener('pointerdown', onFirstTouch);
      window.removeEventListener('beforeinstallprompt', onBeforeInstall);
      window.removeEventListener('appinstalled', onAppInstalled);
      document.removeEventListener('fullscreenchange', onFsChange);
      document.removeEventListener('webkitfullscreenchange', onFsChange);
      wakeLock.dispose();
      engine.dispose();
      engineRef.current = null;
    };
  }, [pushToast]);

  const handleSelectMode = useCallback((nextMode: PlayMode) => {
    synthEngine.unlock();
    setMode(nextMode);
    if (nextMode === 'star') {
      setMirrorMode(true);
      setTouchTool('play');
    } else if (nextMode === 'tunnel' || nextMode === 'fireflies') {
      setTouchTool('play');
    }
    engineRef.current?.setMode(nextMode);
    engineRef.current?.setTouchTool('play');
  }, []);

  const handleCycleInstrument = useCallback(() => {
    synthEngine.unlock();
    const idx = INSTRUMENTS.findIndex((i) => i.id === instrument);
    const next = INSTRUMENTS[(idx + 1) % INSTRUMENTS.length];
    setInstrument(next.id);
    synthEngine.setInstrument(next.id);
    synthEngine.playChord([62, 66, 69], { velocity: 0.65, strumMs: 28 });
    synthEngine.pulseHaptic(10);
    pushToast(`${next.icon} ${next.namePl}`, '#ffd166');
  }, [instrument, pushToast]);

  const handleSelectInstrument = useCallback((id: InstrumentId) => {
    synthEngine.unlock();
    setInstrument(id);
    synthEngine.setInstrument(id);
    synthEngine.playChord([62, 66, 69], { velocity: 0.65, strumMs: 28 });
  }, []);

  const handleToggleTouchTool = useCallback(() => {
    const next: TouchTool = touchTool === 'play' ? 'spin' : 'play';
    setTouchTool(next);
    engineRef.current?.setTouchTool(next);
  }, [touchTool]);

  const handleCycleTunnelSpeed = useCallback(() => {
    const order: TunnelSpeedMode[] = ['slow', 'fast', 'pause'];
    const next = order[(order.indexOf(tunnelSpeed) + 1) % order.length];
    setTunnelSpeed(next);
    engineRef.current?.setTunnelSpeedMode(next);
    synthEngine.pulseHaptic(8);
  }, [tunnelSpeed]);

  const handleToggleMirror = useCallback(() => {
    const next = !mirrorMode;
    setMirrorMode(next);
    engineRef.current?.setMirrorMode(next);
    synthEngine.pulseHaptic(8);
  }, [mirrorMode]);

  const handleToggleChord = useCallback(() => {
    const next = !chordMode;
    setChordMode(next);
    engineRef.current?.setChordMode(next);
    synthEngine.pulseHaptic(8);
  }, [chordMode]);

  const handleToggleCatchGame = useCallback(() => {
    const snap = engineRef.current?.toggleCatchGame();
    if (snap) {
      setCatchGame(snap);
      if (snap.active) setTouchTool('play');
    }
  }, []);

  const handleToggleLoop = useCallback(() => {
    const snap = engineRef.current?.toggleLoopRecord();
    if (!snap) return;
    setLoopSnap(snap);
    if (snap.state === 'recording') {
      pushToast('🔴 Nagrywam! Zagraj nutki', '#ff5c7c');
    } else if (snap.state === 'playing') {
      pushToast(`🔁 Pętla gra! (${snap.eventCount})`, '#3be382');
    }
  }, [pushToast]);

  const handleClearLoop = useCallback(() => {
    const snap = engineRef.current?.clearLoop();
    if (snap) setLoopSnap(snap);
  }, []);

  const handleToggleHeartbeat = useCallback(() => {
    const active = engineRef.current?.toggleHeartbeat() ?? false;
    setHeartbeat(active);
  }, []);

  const handleMorphChange = useCallback((val: number) => {
    synthEngine.unlock();
    setMorph(val);
    engineRef.current?.setMorph(val);
  }, []);

  const handleToggleStory = useCallback(() => {
    if (storyPlaying) {
      engineRef.current?.stopMagicStory();
    } else {
      engineRef.current?.startMagicStory();
    }
  }, [storyPlaying]);

  const handleSelectFireflyPreset = useCallback((presetId: FireflyPresetId) => {
    const tempo = engineRef.current?.applyFireflyPreset(presetId);
    setActivePreset(presetId);
    setFireflyPaused(false);
    if (tempo !== undefined) setFireflyTempo(tempo);
  }, []);

  const handleLabelMode = useCallback((m: NoteLabelMode) => {
    setLabelMode(m);
    engineRef.current?.setLabelMode(m);
  }, []);

  const handleWorldTheme = useCallback((theme: WorldThemeId) => {
    setWorldTheme(theme);
    engineRef.current?.setWorldTheme(theme);
  }, []);

  const handleCompactStar = useCallback((compact: boolean) => {
    setCompactStar(compact);
    engineRef.current?.setCompactStar(compact);
  }, []);

  const handleVolumeChange = useCallback(
    (v: number) => {
      setVolume(v);
      synthEngine.setVolume(v);
      if (muted && v > 0) {
        setMuted(false);
        synthEngine.setMuted(false);
      }
    },
    [muted]
  );

  const handleToggleMute = useCallback(() => {
    const next = !muted;
    setMuted(next);
    synthEngine.setMuted(next);
  }, [muted]);

  const handleToggleHaptics = useCallback(() => {
    const next = !haptics;
    setHaptics(next);
    synthEngine.setHapticsEnabled(next);
  }, [haptics]);

  const handleToggleGyro = useCallback(async () => {
    const desired = !gyroEnabled;
    const res = (await engineRef.current?.setGyroEnabled(desired)) ?? {
      enabled: false,
      reason: 'unsupported' as const,
    };
    setGyroEnabled(res.enabled);

    if (res.enabled) {
      setGyroStatusMsg(null);
      synthEngine.pulseHaptic(12);
      pushToast('📱 Żyroskop WŁ!', '#3be382');
    } else if (!desired) {
      setGyroStatusMsg(null);
      pushToast('📱 Żyroskop WYŁ', '#a9b4df');
    } else if (res.reason === 'insecure') {
      const msg = 'Żyroskop wymaga połączenia HTTPS (otwórz przez https://).';
      setGyroStatusMsg(msg);
      pushToast('🔒 Wymagane HTTPS', '#ff6b8b');
    } else if (res.reason === 'denied') {
      setGyroStatusMsg('Brak zgody na czujnik ruchu w przeglądarce.');
      pushToast('📱 Brak zgody na czujnik', '#ff6b8b');
    } else {
      setGyroStatusMsg('To urządzenie nie udostępnia czujnika żyroskopu.');
      pushToast('📱 Brak żyroskopu', '#ff6b8b');
    }
  }, [gyroEnabled, pushToast]);

  const handleRecenterGyro = useCallback(() => {
    engineRef.current?.recenterGyro();
    pushToast('📱 Wyśrodkowano!', '#3be382');
  }, [pushToast]);

  const handleToggleFullscreen = useCallback(async () => {
    const nowFs = await toggleBrowserFullscreen();
    setIsFullscreen(nowFs);
  }, []);

  const handleInstallPwa = useCallback(async () => {
    const ev = installPromptRef.current;
    if (!ev) return;
    await ev.prompt();
    const choice = await ev.userChoice;
    if (choice.outcome === 'accepted') {
      setCanInstallPwa(false);
    }
  }, []);

  const handleAumStart = useCallback((e: React.PointerEvent) => {
    e.preventDefault();
    setAumHeld(true);
    engineRef.current?.setAumHold(true);
  }, []);

  const handleAumEnd = useCallback(() => {
    setAumHeld(false);
    engineRef.current?.setAumHold(false);
  }, []);

  const currentInstMeta = INSTRUMENTS.find((i) => i.id === instrument) ?? INSTRUMENTS[0];
  const showStatusBanner = storyPlaying || catchGame.active;

  return (
    <div className={`notina-app theme-${worldTheme}`}>
      <div className="canvas-host" ref={canvasHostRef} />

      {/* Minimal Top Bar */}
      <header className="top-bar">
        <div className="top-group">
          <div className="brand-pill">
            <span className="brand-dot" />
            <span>Notina</span>
          </div>
          <button
            type="button"
            className="icon-btn"
            onClick={handleCycleInstrument}
            title={`Instrument: ${currentInstMeta.namePl}`}
            aria-label={`Zmień instrument (${currentInstMeta.namePl})`}
          >
            {currentInstMeta.icon}
          </button>
          <button
            type="button"
            className={`icon-btn ${heartbeat ? 'heartbeat-on' : ''}`}
            onClick={handleToggleHeartbeat}
            title="Puls serca torusa"
            aria-label="Puls rytmiczny serca torusa"
            aria-pressed={heartbeat}
          >
            💓
          </button>
        </div>

        <div className="top-group">
          <button
            type="button"
            className={`icon-btn ${gyroEnabled ? 'active' : ''}`}
            onClick={handleToggleGyro}
            title="Żyroskop 3D"
            aria-label="Żyroskop 3D"
            aria-pressed={gyroEnabled}
          >
            📱
          </button>
          {fullscreenSupported && !isInstalledPwa && (
            <button
              type="button"
              className={`icon-btn ${isFullscreen ? 'active' : ''}`}
              onClick={handleToggleFullscreen}
              title="Pełny ekran"
              aria-label={isFullscreen ? 'Wyjdź z pełnego ekranu' : 'Pełny ekran'}
              aria-pressed={isFullscreen}
            >
              ⛶
            </button>
          )}
          <button
            type="button"
            className={`icon-btn ${muted ? '' : 'active'}`}
            onClick={handleToggleMute}
            aria-label={muted ? 'Włącz dźwięk' : 'Wycisz dźwięk'}
          >
            {muted ? '🔇' : '🔊'}
          </button>
          <button
            type="button"
            className="icon-btn"
            onClick={() => setSettingsOpen(true)}
            aria-label="Ustawienia"
          >
            ⚙️
          </button>
        </div>
      </header>

      {/* Active Story Stage OR Catch-the-Light Mini-Game Banner */}
      {storyPlaying && storyStage && (
        <div className="status-banner" role="status">
          <span>{storyStage}</span>
        </div>
      )}

      {!storyPlaying && catchGame.active && (
        <div className="status-banner" role="status">
          <span>⭐ {catchGame.score}</span>
          <span>
            {catchGame.phase === 'demo'
              ? '👀 Słuchaj...'
              : catchGame.phase === 'celebrating'
                ? '🎉 Brawo!!'
                : '👆 Złap światełko!'}
          </span>
          <span className="game-dots" aria-hidden="true">
            {Array.from({ length: catchGame.totalSteps }).map((_, i) => (
              <span
                key={i}
                className={`game-dot ${
                  i < catchGame.stepIndex
                    ? 'done'
                    : i === catchGame.stepIndex && catchGame.phase === 'waiting'
                      ? 'current'
                      : ''
                }`}
              />
            ))}
          </span>
        </div>
      )}

      {/* Joyful Pop Note/Chord Feedback */}
      {!showStatusBanner && toast && (
        <div
          key={toast.id}
          className="note-toast"
          style={{ '--note-color': toast.color } as React.CSSProperties}
        >
          {toast.text}
        </div>
      )}

      {/* Bottom Interactive Controls + 4-Mode Dock */}
      <div className="bottom-hud">
        {/* Compact Looper Bar whenever recording or playing a recorded melody */}
        {loopSnap.state !== 'empty' && (
          <div className="context-bar">
            <button
              type="button"
              className={`pill-btn ${
                loopSnap.state === 'recording' ? 'recording-btn' : 'looping-btn'
              }`}
              onClick={handleToggleLoop}
            >
              <span>{loopSnap.state === 'recording' ? '⏹' : '🔁'}</span>
              <span>
                {loopSnap.state === 'recording'
                  ? `Nagrywam (${loopSnap.eventCount}) · Stop`
                  : `Twoja pętla (${loopSnap.eventCount}) · Nagraj nową`}
              </span>
            </button>
            <button
              type="button"
              className="pill-btn"
              onClick={handleClearLoop}
              aria-label="Usuń pętlę"
              title="Usuń pętlę"
            >
              <span>✕</span>
            </button>
          </div>
        )}

        {mode === 'torus' && (
          <div className="context-bar compact-row">
            <button
              type="button"
              className={`pill-btn ${touchTool === 'spin' ? 'active' : ''}`}
              onClick={handleToggleTouchTool}
            >
              <span>{touchTool === 'play' ? '🎹' : '🌀'}</span>
              <span>{touchTool === 'play' ? 'Graj' : 'Obróć'}</span>
            </button>
            <button
              type="button"
              className={`pill-btn ${
                loopSnap.state === 'recording'
                  ? 'recording-btn'
                  : loopSnap.state === 'playing'
                    ? 'looping-btn'
                    : ''
              }`}
              onClick={handleToggleLoop}
              title="Nagraj pętlę melodyczną"
              aria-label="Nagraj pętlę melodyczną"
            >
              <span>{loopSnap.state === 'recording' ? '⏹' : '🔴'}</span>
            </button>
            <button
              type="button"
              className={`pill-btn ${catchGame.active ? 'active' : ''}`}
              onClick={handleToggleCatchGame}
            >
              <span>🎯</span>
              <span>{catchGame.active ? 'Stop' : 'Gra'}</span>
            </button>
            <button
              type="button"
              className={`pill-btn ${mirrorMode ? 'active' : ''}`}
              onClick={handleToggleMirror}
            >
              <span>🪞</span>
              <span>Lustro</span>
            </button>
            <button
              type="button"
              className={`pill-btn ${chordMode ? 'active' : ''}`}
              onClick={handleToggleChord}
              title="Akordy dur/moll"
            >
              <span>☀️</span>
              <span>Akordy</span>
            </button>
          </div>
        )}

        {mode === 'tunnel' && (
          <div className="context-bar compact-row">
            <button
              type="button"
              className={`pill-btn ${tunnelSpeed === 'fast' ? 'active' : ''}`}
              onClick={handleCycleTunnelSpeed}
              title="Prędkość lotu w tunelu"
            >
              <span>
                {tunnelSpeed === 'pause' ? '⏸' : tunnelSpeed === 'slow' ? '🐢' : '🚀'}
              </span>
              <span>
                {tunnelSpeed === 'pause'
                  ? 'Stop'
                  : tunnelSpeed === 'slow'
                    ? 'Wolno'
                    : 'Turbo'}
              </span>
            </button>
            <button
              type="button"
              className={`pill-btn aum-btn ${aumHeld ? 'active' : ''}`}
              onPointerDown={handleAumStart}
              onPointerUp={handleAumEnd}
              onPointerLeave={handleAumEnd}
              onPointerCancel={handleAumEnd}
            >
              <span>✨</span>
              <span>AUM</span>
              <span>✨</span>
            </button>
            <button
              type="button"
              className={`pill-btn ${chordMode ? 'active' : ''}`}
              onClick={handleToggleChord}
            >
              <span>☀️</span>
              <span>Akordy</span>
            </button>
          </div>
        )}

        {mode === 'star' && (
          <MorphSlider
            morph={morph}
            storyPlaying={storyPlaying}
            gameActive={catchGame.active}
            mirrorMode={mirrorMode}
            chordMode={chordMode}
            compactStar={compactStar}
            onMorphChange={handleMorphChange}
            onToggleStory={handleToggleStory}
            onToggleGame={handleToggleCatchGame}
            onToggleMirror={handleToggleMirror}
            onToggleChord={handleToggleChord}
            onToggleCompact={() => handleCompactStar(!compactStar)}
          />
        )}

        {mode === 'fireflies' && (
          <FireflyControls
            count={fireflyCount}
            tempo={fireflyTempo}
            paused={fireflyPaused}
            chordMode={chordMode}
            activePreset={activePreset}
            onSelectPreset={handleSelectFireflyPreset}
            onTempoChange={(val) => {
              setFireflyTempo(val);
              engineRef.current?.setFireflyTempo(val);
            }}
            onTogglePause={() => {
              const p = engineRef.current?.toggleFirefliesPaused() ?? false;
              setFireflyPaused(p);
            }}
            onMirrorAll={() => engineRef.current?.mirrorFireflies()}
            onClear={() => {
              setActivePreset(null);
              engineRef.current?.clearFireflies();
            }}
            onToggleChord={handleToggleChord}
          />
        )}

        <BottomDock mode={mode} onSelectMode={handleSelectMode} />
      </div>

      {/* Parent Settings Bottom Sheet */}
      <SettingsDrawer
        open={settingsOpen}
        instrument={instrument}
        labelMode={labelMode}
        worldTheme={worldTheme}
        compactStar={compactStar}
        volume={volume}
        haptics={haptics}
        gyroEnabled={gyroEnabled}
        gyroStatusMsg={gyroStatusMsg}
        canInstallPwa={canInstallPwa}
        isInstalledPwa={isInstalledPwa}
        isIos={isIos}
        isFullscreen={isFullscreen}
        fullscreenSupported={fullscreenSupported}
        onClose={() => setSettingsOpen(false)}
        onSelectInstrument={handleSelectInstrument}
        onSelectLabelMode={handleLabelMode}
        onSelectWorldTheme={handleWorldTheme}
        onSelectCompactStar={handleCompactStar}
        onVolumeChange={handleVolumeChange}
        onToggleHaptics={handleToggleHaptics}
        onToggleGyro={handleToggleGyro}
        onRecenterGyro={handleRecenterGyro}
        onToggleFullscreen={handleToggleFullscreen}
        onInstallPwa={handleInstallPwa}
      />
    </div>
  );
};

export default App;
