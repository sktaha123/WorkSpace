import React from 'react';
import ReactDOM from 'react-dom';
import TourCard from './TourCard';

// Pulse beacon placed directly on the target element
function Beacon({ rect }) {
  if (!rect) return null;
  const RADIUS = 24;
  const cx = rect.left + rect.width / 2;
  const cy = rect.top + rect.height / 2;

  return ReactDOM.createPortal(
    <div
      style={{
        position: 'fixed',
        top: cy - RADIUS,
        left: cx - RADIUS,
        width: RADIUS * 2,
        height: RADIUS * 2,
        borderRadius: '50%',
        border: '2px solid #a3e635',
        boxShadow: '0 0 0 0 rgba(163,230,53,0.5)',
        animation: 'ws-tour-pulse 1.5s ease-out infinite',
        zIndex: 9998,
        pointerEvents: 'none',
        transition: 'top 0.4s cubic-bezier(0.16,1,0.3,1), left 0.4s cubic-bezier(0.16,1,0.3,1)',
      }}
    />,
    document.body
  );
}

export default function TourOverlay({ step, stepIndex, totalSteps, onNext, onSkip, targetRect }) {
  return ReactDOM.createPortal(
    <>
      {/* Backdrop */}
      <div
        style={{
          position: 'fixed',
          inset: 0,
          background: 'rgba(15,23,42,0.25)',
          zIndex: 9990,
        }}
        onClick={onSkip}
      />
      {/* Beacon ring on the target */}
      <Beacon rect={targetRect} />
      {/* Floating tooltip card */}
      <TourCard
        step={step}
        stepIndex={stepIndex}
        totalSteps={totalSteps}
        onNext={onNext}
        onSkip={onSkip}
        targetRect={targetRect}
      />
    </>,
    document.body
  );
}
