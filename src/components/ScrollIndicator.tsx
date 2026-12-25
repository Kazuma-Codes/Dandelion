import React from 'react';
import { MeadowPhase } from '../animation/Timeline';

interface ScrollIndicatorProps {
  progress: number;
  phase: MeadowPhase;
  entered: boolean;
}

const PHASE_LABELS: Record<MeadowPhase, string> = {
  morning: 'Morning',
  afternoon: 'Afternoon',
  golden: 'Golden Hour',
  night: 'Night',
};

export const ScrollIndicator: React.FC<ScrollIndicatorProps> = ({ progress, phase, entered }) => {
  if (!entered) return null;
  const showHint = progress < 0.055;
  const showInteract = progress >= 0.055 && progress < 0.85;

  return (
    <>
      {/* Subtle vertical hairline scroll gauge */}
      <div className="scroll-rail" aria-hidden="true">
        <div className="scroll-rail-fill" style={{ transform: `scaleY(${progress})` }} />
      </div>

      {/* Whisper-quiet phase word */}
      <div className={`phase-caption ${progress > 0.9 ? 'is-night' : ''}`} aria-live="polite">
        {PHASE_LABELS[phase]}
      </div>

      {/* Gentle bottom scroll cue at start */}
      <div className={`scroll-cue ${showHint ? 'is-visible' : ''}`} aria-hidden="true">
        <span>Scroll to pass time</span>
        <i className="scroll-cue-line" />
      </div>

      {/* Discreet interaction hint */}
      <div className={`interact-hint ${showInteract ? 'is-visible' : ''}`} aria-hidden="true">
        {phase === 'morning' || phase === 'afternoon'
          ? 'Touch a flower to awaken it'
          : 'Touch a seed head to release it'}
      </div>
    </>
  );
};
