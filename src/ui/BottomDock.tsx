import React from 'react';
import { PlayMode } from '../scene/NotinaEngine';

interface BottomDockProps {
  mode: PlayMode;
  onSelectMode: (mode: PlayMode) => void;
}

const MODES: readonly { id: PlayMode; icon: string; label: string }[] = [
  { id: 'torus', icon: '🍩', label: 'Torus 3D' },
  { id: 'tunnel', icon: '🚀', label: 'W środku' },
  { id: 'star', icon: '⭐', label: 'Gwiazda' },
  { id: 'fireflies', icon: '🦋', label: 'Świetliki' },
] as const;

export const BottomDock: React.FC<BottomDockProps> = ({ mode, onSelectMode }) => {
  return (
    <nav className="mode-dock" aria-label="Tryby zabawy">
      {MODES.map((m) => (
        <button
          key={m.id}
          type="button"
          className={`dock-btn ${mode === m.id ? 'active' : ''}`}
          onClick={() => onSelectMode(m.id)}
          aria-pressed={mode === m.id}
        >
          <span className="dock-icon" aria-hidden="true">
            {m.icon}
          </span>
          <span className="dock-label">{m.label}</span>
        </button>
      ))}
    </nav>
  );
};
