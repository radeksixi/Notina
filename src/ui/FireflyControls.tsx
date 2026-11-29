import React from 'react';
import { FIREFLY_PRESETS, FireflyPresetId } from '../scene/FireflySystem';

interface FireflyControlsProps {
  count: number;
  tempo: number;
  paused: boolean;
  chordMode: boolean;
  activePreset: FireflyPresetId | null;
  onSelectPreset: (id: FireflyPresetId) => void;
  onTempoChange: (val: number) => void;
  onTogglePause: () => void;
  onMirrorAll: () => void;
  onClear: () => void;
  onToggleChord: () => void;
}

export const FireflyControls: React.FC<FireflyControlsProps> = ({
  count,
  tempo,
  paused,
  chordMode,
  activePreset,
  onSelectPreset,
  onTempoChange,
  onTogglePause,
  onMirrorAll,
  onClear,
  onToggleChord,
}) => {
  return (
    <>
      {count === 0 && (
        <div className="hint-chip">Dotknij kolorową wstęgę lub wybierz pozytywkę!</div>
      )}

      {/* 4 One-Tap Music-Box Presets */}
      <div className="preset-bar" aria-label="Gotowe pozytywki">
        {FIREFLY_PRESETS.map((preset) => (
          <button
            key={preset.id}
            type="button"
            className={`preset-pill ${activePreset === preset.id ? 'active' : ''}`}
            onClick={() => onSelectPreset(preset.id)}
          >
            <span aria-hidden="true">{preset.icon}</span>
            <span>{preset.namePl}</span>
          </button>
        ))}
      </div>

      <div className="context-bar">
        <button type="button" className="pill-btn" onClick={onTogglePause}>
          <span>{paused ? '▶' : '⏸'}</span>
        </button>

        <button
          type="button"
          className="pill-btn"
          onClick={onMirrorAll}
          disabled={count === 0}
        >
          <span>🪞</span>
          <span>Bliźniak</span>
        </button>

        <button
          type="button"
          className={`pill-btn ${chordMode ? 'active' : ''}`}
          onClick={onToggleChord}
        >
          <span>☀️</span>
          <span>Akordy</span>
        </button>

        <button type="button" className="pill-btn" onClick={onClear}>
          <span>✨</span>
          <span>Czyść ({count})</span>
        </button>
      </div>

      <div className="slider-card" aria-label="Szybkość świetlików">
        <span className="slider-emoji" aria-hidden="true">
          🐢
        </span>
        <input
          type="range"
          className="toy-range"
          min={10}
          max={85}
          value={Math.round(tempo * 10)}
          onChange={(e) => onTempoChange(Number(e.target.value) / 10)}
          aria-label="Tempo świetlików"
        />
        <span className="slider-emoji" aria-hidden="true">
          🐇
        </span>
      </div>
    </>
  );
};
