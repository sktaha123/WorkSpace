import React, { useEffect, useState, useRef } from 'react';
import { useTour } from '../../context/TourContext';
import TourOverlay from './TourOverlay';
import TOUR_STEPS from './steps';
import useFeatures from '../../hooks/useFeatures';
import { usePermissions } from '../../hooks/usePermissions';

export default function TourGuide() {
  const { isActive, currentStep, next, skip } = useTour();
  const [targetRect, setTargetRect] = useState(null);
  const rafRef = useRef(null);

  const has = useFeatures();
  const { isOwner } = usePermissions();
  const steps = TOUR_STEPS.filter((s) => has(s.feature) && (!s.owner || isOwner)); // a step without its menu item would never show
  const step = steps[currentStep];

  useEffect(() => {
    if (!isActive || !step) return;

    const timer = setTimeout(() => {
      let attempts = 0;
      const find = () => {
        const all = Array.from(document.querySelectorAll(step.target));
        // Pick the first element that is actually rendered (non-zero dimensions)
        const el = all.find(e => {
          const r = e.getBoundingClientRect();
          return r.width > 0 && r.height > 0;
        });

        if (el) {
          el.scrollIntoView({ block: 'nearest', behavior: 'instant' });
          setTimeout(() => {
            const r = el.getBoundingClientRect();
            setTargetRect({ top: r.top, left: r.left, right: r.right, bottom: r.bottom, width: r.width, height: r.height });
          }, 60);
        } else if (attempts < 20) {
          attempts++;
          rafRef.current = requestAnimationFrame(find);
        }
      };
      rafRef.current = requestAnimationFrame(find);
    }, 0);

    return () => {
      clearTimeout(timer);
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
    };
  }, [isActive, currentStep, step]);

  // Keep rect updated on resize/scroll
  useEffect(() => {
    if (!isActive || !step) return;
    const update = () => {
      const el = document.querySelector(step.target);
      if (el) {
        const r = el.getBoundingClientRect();
        setTargetRect({ top: r.top, left: r.left, right: r.right, bottom: r.bottom, width: r.width, height: r.height });
      }
    };
    window.addEventListener('resize', update);
    return () => window.removeEventListener('resize', update);
  }, [isActive, step]);

  if (!isActive || !step || !targetRect) return null;

  return (
    <TourOverlay
      step={step}
      stepIndex={currentStep}
      totalSteps={steps.length}
      onNext={() => next(steps.length)}
      onSkip={skip}
      targetRect={targetRect}
    />
  );
}
