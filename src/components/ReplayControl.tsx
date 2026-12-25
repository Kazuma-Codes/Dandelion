import React from 'react';

interface ReplayControlProps {
  visible: boolean;
  onReplay: () => void;
}

export const ReplayControl: React.FC<ReplayControlProps> = ({ visible, onReplay }) => {
  return (
    <div
      className={`ending-overlay ${visible ? 'is-visible' : ''}`}
      aria-hidden={!visible}
      data-ui="true"
    >
      <button type="button" className="replay-button" onClick={onReplay}>
        Return to Morning
      </button>
    </div>
  );
};
