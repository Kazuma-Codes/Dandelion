import React, { useState } from 'react';
import { AudioManager, AudioStateSnapshot } from '../audio/AudioManager';

interface AudioControlsProps {
  manager: AudioManager;
  snapshot: AudioStateSnapshot;
  motionPaused: boolean;
  onToggleMotion: () => void;
}

export const AudioControls: React.FC<AudioControlsProps> = ({
  manager,
  snapshot,
  motionPaused,
  onToggleMotion,
}) => {
  const [expanded, setExpanded] = useState(false);

  const isMusicPlaying = snapshot.musicStatus === 'playing' && !snapshot.musicMuted;
  const isMusicUnavailable = snapshot.musicStatus === 'unavailable';

  return (
    <div className="audio-dock" data-ui="true" aria-label="Experience controls">
      {expanded && (
        <div className="audio-popover" role="group" aria-label="Audio mixer">
          <div className="mixer-row">
            <span className="mixer-label">
              {isMusicUnavailable ? 'Music · Unavailable' : isMusicPlaying ? 'Music · Playing' : 'Music · Paused'}
            </span>
            <div className="mixer-controls">
              <button
                type="button"
                className="chip-btn"
                onClick={() => manager.toggleMusic()}
                disabled={isMusicUnavailable}
                aria-label={isMusicPlaying ? 'Pause music' : 'Play music'}
              >
                {isMusicPlaying ? 'Pause' : 'Play'}
              </button>
              <button
                type="button"
                className="chip-btn"
                onClick={() => manager.toggleMute()}
                disabled={isMusicUnavailable}
                aria-label={snapshot.musicMuted ? 'Unmute music' : 'Mute music'}
              >
                {snapshot.musicMuted ? 'Muted' : 'Mute'}
              </button>
              <input
                type="range"
                min={0}
                max={1}
                step={0.02}
                value={snapshot.musicMuted ? 0 : snapshot.musicVolume}
                disabled={isMusicUnavailable}
                onChange={(e) => manager.setMusicVolume(parseFloat(e.target.value))}
                aria-label="Music volume"
                className="mixer-slider"
              />
            </div>
          </div>

          <div className="mixer-row">
            <span className="mixer-label">Meadow Wind</span>
            <div className="mixer-controls">
              <button
                type="button"
                className="chip-btn"
                onClick={() => manager.toggleAmbient()}
                aria-label={snapshot.ambientEnabled ? 'Disable ambient sound' : 'Enable ambient sound'}
              >
                {snapshot.ambientEnabled ? 'On' : 'Off'}
              </button>
              <input
                type="range"
                min={0}
                max={1}
                step={0.02}
                value={snapshot.ambientEnabled ? snapshot.ambientVolume : 0}
                onChange={(e) => manager.setAmbientVolume(parseFloat(e.target.value))}
                aria-label="Ambient sound volume"
                className="mixer-slider"
              />
            </div>
          </div>

          <div className="mixer-row">
            <span className="mixer-label">Motion</span>
            <button
              type="button"
              className="chip-btn"
              onClick={onToggleMotion}
              aria-pressed={motionPaused}
            >
              {motionPaused ? 'Paused' : 'Calm'}
            </button>
          </div>
        </div>
      )}

      <div className="audio-buttons">
        <button
          type="button"
          className={`dock-btn ${isMusicPlaying ? 'is-active' : ''}`}
          onClick={() => {
            if (isMusicUnavailable) manager.toggleAmbient();
            else manager.toggleMusic();
          }}
          aria-label={
            isMusicUnavailable
              ? snapshot.ambientEnabled
                ? 'Mute ambient wind'
                : 'Enable ambient wind'
              : isMusicPlaying
                ? 'Pause music'
                : 'Play music'
          }
          title={isMusicUnavailable ? 'Toggle meadow wind (add /public/audio/dandelions.mp3 for music)' : 'Play / Pause music'}
        >
          <span className={`sound-bars ${isMusicPlaying || (isMusicUnavailable && snapshot.ambientEnabled) ? 'is-playing' : ''}`} aria-hidden="true">
            <i />
            <i />
            <i />
          </span>
        </button>

        <button
          type="button"
          className="dock-btn"
          onClick={() => setExpanded((v) => !v)}
          aria-expanded={expanded}
          aria-label="Audio and motion settings"
          title="Audio & motion"
        >
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
            <line x1="4" y1="6" x2="20" y2="6" />
            <circle cx="9" cy="6" r="2" fill="currentColor" />
            <line x1="4" y1="12" x2="20" y2="12" />
            <circle cx="15" cy="12" r="2" fill="currentColor" />
            <line x1="4" y1="18" x2="20" y2="18" />
            <circle cx="11" cy="18" r="2" fill="currentColor" />
          </svg>
        </button>
      </div>
    </div>
  );
};
