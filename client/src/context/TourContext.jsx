import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';

const TOUR_KEY = 'ws_tour_complete';
const TourContext = createContext(null);

export function TourProvider({ children, openMobileMenu }) {
  const [isActive, setIsActive] = useState(false);
  const [currentStep, setCurrentStep] = useState(0);

  useEffect(() => {
    try {
      if (localStorage.getItem(TOUR_KEY) !== 'true') {
        setIsActive(true);
      }
    } catch { /* noop */ }
  }, []);

  const next = useCallback((totalSteps) => {
    setCurrentStep(s => {
      if (s + 1 >= totalSteps) {
        try { localStorage.setItem(TOUR_KEY, 'true'); } catch { /* noop */ }
        setIsActive(false);
        return 0;
      }
      return s + 1;
    });
  }, []);

  const skip = useCallback(() => {
    try { localStorage.setItem(TOUR_KEY, 'true'); } catch { /* noop */ }
    setIsActive(false);
    setCurrentStep(0);
  }, []);

  return (
    <TourContext.Provider value={{ isActive, currentStep, next, skip, openMobileMenu }}>
      {children}
    </TourContext.Provider>
  );
}

export const useTour = () => useContext(TourContext);
