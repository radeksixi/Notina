import React from 'react';
import { INSTRUMENTS, InstrumentId } from '../audio/synthEngine';
import { NoteLabelMode } from '../music/notes';
import { WorldThemeId } from '../scene/NotinaEngine';

interface SettingsDrawerProps {
  open: boolean;
  instrument: InstrumentId;
  labelMode: NoteLabelMode;
  worldTheme: WorldThemeId;
  compactStar: boolean;
  volume: number;
  haptics: boolean;
  gyroEnabled: boolean;
  gyroStatusMsg: string | null;
  canInstallPwa: boolean;
  isInstalledPwa: boolean;
  isIos: boolean;
  isFullscreen: boolean;
  fullscreenSupported: boolean;
  onClose: () => void;
  onSelectInstrument: (id: InstrumentId) => void;
  onSelectLabelMode: (mode: NoteLabelMode) => void;
  onSelectWorldTheme: (theme: WorldThemeId) => void;
  onSelectCompactStar: (compact: boolean) => void;
  onVolumeChange: (v: number) => void;
  onToggleHaptics: () => void;
  onToggleGyro: () => void;
  onRecenterGyro: () => void;
  onToggleFullscreen: () => void;
  onInstallPwa: () => void;
}

export const SettingsDrawer: React.FC<SettingsDrawerProps> = ({
  open,
  instrument,
  labelMode,
  worldTheme,
  compactStar,
  volume,
  haptics,
  gyroEnabled,
  gyroStatusMsg,
  canInstallPwa,
  isInstalledPwa,
  isIos,
  isFullscreen,
  fullscreenSupported,
  onClose,
  onSelectInstrument,
  onSelectLabelMode,
  onSelectWorldTheme,
  onSelectCompactStar,
  onVolumeChange,
  onToggleHaptics,
  onToggleGyro,
  onRecenterGyro,
  onToggleFullscreen,
  onInstallPwa,
}) => {
  if (!open) return null;

  return (
    <div className="drawer-backdrop" onClick={onClose} role="dialog" aria-modal="true">
      <div className="drawer-sheet" onClick={(e) => e.stopPropagation()}>
        <div className="drawer-header">
          <h2 className="drawer-title">⚙️ Ustawienia Notiny</h2>
          <button
            type="button"
            className="icon-btn"
            onClick={onClose}
            aria-label="Zamknij ustawienia"
          >
            ✕
          </button>
        </div>

        <div className="setting-section">
          <div className="setting-label">Instrument (7 magicznych brzmień)</div>
          <div className="choice-grid-instruments">
            {INSTRUMENTS.map((inst) => (
              <button
                key={inst.id}
                type="button"
                className={`choice-card ${instrument === inst.id ? 'active' : ''}`}
                onClick={() => onSelectInstrument(inst.id)}
              >
                <span className="choice-emoji">{inst.icon}</span>
                <span>{inst.namePl}</span>
              </button>
            ))}
          </div>
        </div>

        <div className="setting-section">
          <div className="setting-label">Motyw świata</div>
          <div className="choice-grid-3">
            <button
              type="button"
              className={`choice-card ${worldTheme === 'cosmos' ? 'active' : ''}`}
              onClick={() => onSelectWorldTheme('cosmos')}
            >
              <span className="choice-emoji">🌌</span>
              <span>Kosmos</span>
            </button>
            <button
              type="button"
              className={`choice-card ${worldTheme === 'ocean' ? 'active' : ''}`}
              onClick={() => onSelectWorldTheme('ocean')}
            >
              <span className="choice-emoji">🌊</span>
              <span>Ocean</span>
            </button>
            <button
              type="button"
              className={`choice-card ${worldTheme === 'candy' ? 'active' : ''}`}
              onClick={() => onSelectWorldTheme('candy')}
            >
              <span className="choice-emoji">🍬</span>
              <span>Tęcza</span>
            </button>
          </div>
        </div>

        <div className="setting-section">
          <div className="setting-label">Podpisy nut na heksagonach</div>
          <div className="choice-grid-3">
            <button
              type="button"
              className={`choice-card ${labelMode === 'none' ? 'active' : ''}`}
              onClick={() => onSelectLabelMode('none')}
            >
              <span className="choice-emoji">🌈</span>
              <span>Kolory</span>
            </button>
            <button
              type="button"
              className={`choice-card ${labelMode === 'solfege' ? 'active' : ''}`}
              onClick={() => onSelectLabelMode('solfege')}
            >
              <span className="choice-emoji">🎵</span>
              <span>Do–Re–Mi</span>
            </button>
            <button
              type="button"
              className={`choice-card ${labelMode === 'letters' ? 'active' : ''}`}
              onClick={() => onSelectLabelMode('letters')}
            >
              <span className="choice-emoji">🔤</span>
              <span>C–D–E</span>
            </button>
          </div>
        </div>

        <div className="setting-section">
          <div className="setting-label">Wielkość gwiazdy (dla palców dziecka)</div>
          <div className="choice-grid-2">
            <button
              type="button"
              className={`choice-card ${compactStar ? 'active' : ''}`}
              onClick={() => onSelectCompactStar(true)}
            >
              <span>🌟 Duże klocki (6)</span>
            </button>
            <button
              type="button"
              className={`choice-card ${!compactStar ? 'active' : ''}`}
              onClick={() => onSelectCompactStar(false)}
            >
              <span>✨ Pełna z filmu (12)</span>
            </button>
          </div>
        </div>

        <div className="setting-section">
          <div className="setting-label">Głośność</div>
          <div className="slider-card" style={{ width: '100%' }}>
            <span className="slider-emoji">🔉</span>
            <input
              type="range"
              className="toy-range"
              min={10}
              max={100}
              value={Math.round(volume * 100)}
              onChange={(e) => onVolumeChange(Number(e.target.value) / 100)}
              aria-label="Głośność"
            />
            <span className="slider-emoji">🔊</span>
          </div>
        </div>

        <div className="setting-section">
          <div className="setting-label">Telefon, Pełny ekran i Żyroskop</div>

          <div className="toggle-row">
            <span>📱 Żyroskop 3D i Tunel VR</span>
            <div style={{ display: 'flex', gap: 6 }}>
              {gyroEnabled && (
                <button
                  type="button"
                  className="switch-btn"
                  onClick={onRecenterGyro}
                  title="Wyzeruj pozycję trzymania telefonu"
                >
                  Wyśrodkuj
                </button>
              )}
              <button
                type="button"
                className={`switch-btn ${gyroEnabled ? 'on' : ''}`}
                onClick={onToggleGyro}
              >
                {gyroEnabled ? 'WŁ' : 'WYŁ'}
              </button>
            </div>
          </div>
          {gyroStatusMsg && <div className="setting-note">{gyroStatusMsg}</div>}

          {fullscreenSupported && !isInstalledPwa && (
            <div className="toggle-row">
              <span>⛶ Pełny ekran</span>
              <button
                type="button"
                className={`switch-btn ${isFullscreen ? 'on' : ''}`}
                onClick={onToggleFullscreen}
              >
                {isFullscreen ? 'WŁ' : 'Włącz'}
              </button>
            </div>
          )}

          {!isInstalledPwa && canInstallPwa && (
            <button type="button" className="install-pwa-btn" onClick={onInstallPwa}>
              📲 Zainstaluj Notinę na ekranie głównym (Pełny ekran + Offline)
            </button>
          )}

          {!isInstalledPwa && !canInstallPwa && isIos && (
            <div className="setting-note">
              🍏 iPhone: stuknij <strong>Udostępnij ⎋</strong> →{' '}
              <strong>Do ekranu początkowego</strong>, by uruchamiać Notinę na pełnym ekranie!
            </div>
          )}

          <div className="toggle-row">
            <span>📳 Delikatne wibracje</span>
            <button
              type="button"
              className={`switch-btn ${haptics ? 'on' : ''}`}
              onClick={onToggleHaptics}
            >
              {haptics ? 'WŁ' : 'WYŁ'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
