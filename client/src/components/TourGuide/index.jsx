import React, { useEffect, useState, useRef } from 'react';
import { useTour } from '../../context/TourContext';
import TourOverlay from './TourOverlay';
import TOUR_STEPS from './steps';

const TOTAL = TOUR_STEPS.length;

export default function TourGuide() {
  const { isActive, currentStep, next, skip, openMobileMenu } = useTour();
  const [targetRect, setTargetRect] = useState(null);
  const rafRef = useRef(null);

  const step = TOUR_STEPS[currentStep];

  useEffect(() => {
    if (!isActive || !step) return;

    // On mobile, ensure sidebar drawer is open before the first step
    const isMobile = window.innerWidth < 1024;
    if (isMobile && openMobileMenu) {
      openMobileMenu();
    }

    // Wait for mobile drawer animation (400ms) before querying
    const drawerDelay = isMobile ? 450 : 0;

    const timer = setTimeout(() => {
      let attempts = 0;
      const find = () => {
        const all = Array.from(document.querySelectorAll(step.target));
        // Pick the first element that is actually rendered (non-zero dimensions)
        // This skips display:none desktop sidebar elements when on mobile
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
    }, drawerDelay);

    return () => {
      clearTimeout(timer);
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
    };
  }, [isActive, currentStep, step, openMobileMenu]);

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
      totalSteps={TOTAL}
      onNext={() => next(TOTAL)}
      onSkip={skip}
      targetRect={targetRect}
    />
  );
}
