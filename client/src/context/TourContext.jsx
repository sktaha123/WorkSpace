import { useAuth } from './AuthContext';
import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';

const TOUR_KEY = 'ws_tour_complete';
const TourContext = createContext(null);

export function TourProvider({ children }) {
  const { activeCompany, userRole } = useAuth();
  const [wanted, setIsActive] = useState(false);
  const [asked, setAsked] = useState(false);
  // It shows a company, so there has to be one. Someone who starts a company has its first steps on Home and only gets
  // the tour when they ask for it there.
  const isActive = Boolean(activeCompany) && (asked || (wanted && userRole !== 'OWNER'));
  const start = useCallback(() => { setCurrentStep(0); setAsked(true); }, []);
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
        setAsked(false);
        return 0;
      }
      return s + 1;
    });
  }, []);

  const skip = useCallback(() => {
    try { localStorage.setItem(TOUR_KEY, 'true'); } catch { /* noop */ }
    setIsActive(false);
    setAsked(false);
    setCurrentStep(0);
  }, []);

  return (
    <TourContext.Provider value={{ isActive, currentStep, next, skip, start }}>
      {children}
    </TourContext.Provider>
  );
}

export const useTour = () => useContext(TourContext);
