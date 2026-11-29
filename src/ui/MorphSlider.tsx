import React from 'react';

interface MorphSliderProps {
  morph: number;
  storyPlaying: boolean;
  gameActive: boolean;
  mirrorMode: boolean;
  chordMode: boolean;
  compactStar: boolean;
  onMorphChange: (value: number) => void;
  onToggleStory: () => void;
  onToggleGame: () => void;
  onToggleMirror: () => void;
  onToggleChord: () => void;
  onToggleCompact: () => void;
}

export const MorphSlider: React.FC<MorphSliderProps> = ({
  morph,
  storyPlaying,
  gameActive,
  mirrorMode,
  chordMode,
  compactStar,
  onMorphChange,
  onToggleStory,
  onToggleGame,
  onToggleMirror,
  onToggleChord,
  onToggleCompact,
}) => {
  return (
    <>
      <div className="context-bar compact-row">
        <button
          type="button"
          className={`pill-btn ${storyPlaying ? 'active' : ''}`}
          onClick={onToggleStory}
        >
          <span>{storyPlaying ? '⏹' : '▶'}</span>
          <span>{storyPlaying ? 'Stop' : 'Magia'}</span>
        </button>

        <button
          type="button"
          className={`pill-btn ${gameActive ? 'active' : ''}`}
          onClick={onToggleGame}
        >
          <span>🎯</span>
          <span>{gameActive ? 'Stop' : 'Gra'}</span>
        </button>

        <button
          type="button"
          className={`pill-btn ${mirrorMode ? 'active' : ''}`}
          onClick={onToggleMirror}
        >
          <span>🪞</span>
          <span>Lustro</span>
        </button>

        <button
          type="button"
          className={`pill-btn ${chordMode ? 'active' : ''}`}
          onClick={onToggleChord}
        >
          <span>☀️</span>
        </button>

        <button
          type="button"
          className={`pill-btn ${!compactStar ? 'active' : ''}`}
          onClick={onToggleCompact}
          title="Rozmiar gwiazdy (6 dużych klocków lub 12 pełna)"
        >
          <span>{compactStar ? '🌟6' : '✨12'}</span>
        </button>
      </div>

      <div className="slider-card" aria-label="Zmień gwiazdę w torus 3D">
        <span className="slider-emoji" aria-hidden="true">
          ⭐
        </span>
        <input
          type="range"
          className="toy-range"
          min={0}
          max={100}
          value={Math.round(morph * 100)}
          onChange={(e) => onMorphChange(Number(e.target.value) / 100)}
          aria-label="Morfing gwiazdy w torus"
        />
        <span className="slider-emoji" aria-hidden="true">
          🍩
        </span>
      </div>
    </>
  );
};
