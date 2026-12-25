import React from 'react';

interface IntroScreenProps {
  visible: boolean;
  onEnter: (withAudio: boolean) => void;
}

export const IntroScreen: React.FC<IntroScreenProps> = ({ visible, onEnter }) => {
  return (
    <div
      className={`intro-screen ${visible ? 'is-visible' : 'is-hidden'}`}
      role="dialog"
      aria-label="Enter Dandelions Experience"
      aria-hidden={!visible}
      data-ui="true"
    >
      <div className="intro-inner">
        <h1 className="intro-title">DANDELIONS</h1>
        <p className="intro-subtitle">A journey through time.</p>
        <div className="intro-actions">
          <button
            type="button"
            className="enter-button"
            onClick={() => onEnter(true)}
            aria-label="Enter Experience with audio"
          >
            ENTER EXPERIENCE
          </button>
          <button
            type="button"
            className="enter-quiet"
            onClick={() => onEnter(false)}
            aria-label="Enter silently without audio"
          >
            Enter silently
          </button>
        </div>
      </div>
    </div>
  );
};
