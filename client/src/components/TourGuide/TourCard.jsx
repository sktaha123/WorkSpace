import React, { useEffect, useState, useRef } from 'react';

// Arrow pointing LEFT (desktop: card is right of target)
function ArrowLeft({ top }) {
  return (
    <div
      style={{
        position: 'absolute',
        left: '-7px',
        top: Math.max(12, top),
        width: 0,
        height: 0,
        borderTop: '7px solid transparent',
        borderBottom: '7px solid transparent',
        borderRight: '7px solid var(--ws-surface-2)',
        filter: 'drop-shadow(-2px 0 2px rgba(0,0,0,0.06))',
      }}
    />
  );
}

// Arrow pointing UP (mobile: card is below target)
function ArrowUp({ left }) {
  return (
    <div
      style={{
        position: 'absolute',
        top: '-7px',
        left: Math.max(16, left),
        width: 0,
        height: 0,
        borderLeft: '7px solid transparent',
        borderRight: '7px solid transparent',
        borderBottom: '7px solid var(--ws-surface-2)',
        filter: 'drop-shadow(0 -2px 2px rgba(0,0,0,0.06))',
      }}
    />
  );
}

// Arrow pointing DOWN (mobile: card is above target)
function ArrowDown({ left }) {
  return (
    <div
      style={{
        position: 'absolute',
        bottom: '-7px',
        left: Math.max(16, left),
        width: 0,
        height: 0,
        borderLeft: '7px solid transparent',
        borderRight: '7px solid transparent',
        borderTop: '7px solid var(--ws-surface-2)',
        filter: 'drop-shadow(0 2px 2px rgba(0,0,0,0.06))',
      }}
    />
  );
}

const CARD_HEIGHT_EST = 210; // estimated card height for pre-calc

function computePos(targetRect) {
  const GAP = 14;
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const isMobile = vw < 1024;

  // Center of the target element
  const targetCenterX = targetRect.left + targetRect.width / 2;
  const targetCenterY = targetRect.top + targetRect.height / 2;

  if (isMobile) {
    const cardWidth = Math.min(vw - 32, 280);
    // Horizontally center card on screen
    const left = (vw - cardWidth) / 2;
    // Arrow horizontal offset: align with target's center
    const arrowLeft = Math.max(16, Math.min(cardWidth - 30, targetCenterX - left - 7));

    // Prefer card BELOW target
    let top = targetRect.bottom + GAP;
    if (top + CARD_HEIGHT_EST > vh - 8) {
      // Not enough room below → put card ABOVE target, arrow points DOWN
      top = targetRect.top - CARD_HEIGHT_EST - GAP;
      if (top < 8) top = 8;
      return { top, left, cardWidth, arrowEl: <ArrowDown left={arrowLeft} /> };
    }
    // Room below → arrow points UP
    return { top, left, cardWidth, arrowEl: <ArrowUp left={arrowLeft} /> };
  }

  // ---- DESKTOP: card to the RIGHT of the sidebar item ----
  const cardWidth = 280;

  // Vertically: align card so the arrow points to target center
  // Start with target center at card top + arrowOffset (default 60px in)
  let top = targetCenterY - 60;

  // Clamp vertically
  if (top < 8) top = 8;
  if (top + CARD_HEIGHT_EST > vh - 8) top = vh - CARD_HEIGHT_EST - 8;

  // Arrow vertical position inside card = target center relative to card top
  const arrowTopInCard = Math.max(12, Math.min(CARD_HEIGHT_EST - 20, targetCenterY - top));

  let left = targetRect.right + GAP;
  // If card overflows right edge, flip to left side of target
  if (left + cardWidth > vw - 8) left = targetRect.left - cardWidth - GAP;

  return { top, left, cardWidth, arrowEl: <ArrowLeft top={arrowTopInCard} /> };
}

export default function TourCard({ step, stepIndex, totalSteps, onNext, onSkip, targetRect }) {
  const latestStep = useRef({ step, stepIndex });
  useEffect(() => { latestStep.current = { step, stepIndex }; }, [step, stepIndex]);

  const [committed, setCommitted] = useState(null);

  useEffect(() => {
    if (!targetRect) return;
    const pos = computePos(targetRect);
    const { step: s, stepIndex: si } = latestStep.current;
    setCommitted({ step: s, stepIndex: si, pos });
  }, [targetRect]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!committed) return null;

  const isLast = committed.stepIndex === totalSteps - 1;

  return (
    <div
      style={{
        position: 'fixed',
        top: committed.pos.top,
        left: committed.pos.left,
        width: committed.pos.cardWidth,
        zIndex: 9999,
        transition: 'top 0.45s cubic-bezier(0.16,1,0.3,1), left 0.45s cubic-bezier(0.16,1,0.3,1)',
      }}
    >
      {committed.pos.arrowEl}
      <div role="dialog" aria-label={committed.step.title} className="rounded-xl border border-line-strong bg-surface-2 p-5" style={{ boxShadow: 'var(--ws-shadow-pop)' }}>
        <p className="text-xs text-fg-3">{committed.stepIndex + 1} of {totalSteps}</p>
        <h3 className="mt-1 text-base font-semibold text-fg">{committed.step.title}</h3>
        <p className="mt-1 text-sm text-fg-2">{committed.step.body}</p>
        <div className="mt-4 flex justify-end gap-2">
          {!isLast && <button type="button" onClick={onSkip} className="ws-btn-secondary">Skip</button>}
          <button type="button" onClick={onNext} className="ws-btn-primary">{isLast ? 'Done' : 'Next'}</button>
        </div>
      </div>
    </div>
  );
}
