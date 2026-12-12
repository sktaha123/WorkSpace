import React, { useState, useEffect, useCallback, useRef, Suspense } from 'react';
import { Outlet, Navigate, useLocation } from 'react-router-dom';
import ErrorBoundary from '../components/ErrorBoundary';
import Navbar from '../components/Navbar';
import Sidebar from '../components/Sidebar';
import MobileBottomNav from '../components/MobileBottomNav';
import SectionTabs from '../components/SectionTabs';
import CommandPalette from '../components/CommandPalette';
import CompanyGate from '../components/CompanyGate';
import { sectionFor } from '../utils/sections';
import { useAuth } from '../context/AuthContext';
import { TourProvider } from '../context/TourContext';
import TourGuide from '../components/TourGuide';
import { useLenisSmoothScroll } from '../hooks/useLenisSmoothScroll';
import { Loader } from '../components/Brand';

// Openable cards light up where the pointer is (see .ws-card-interactive).
const followPointer = (event) => {
  const card = event.target.closest?.('.ws-card-interactive');
  if (!card) return;
  const rect = card.getBoundingClientRect();
  card.style.setProperty('--mx', `${event.clientX - rect.left}px`);
  card.style.setProperty('--my', `${event.clientY - rect.top}px`);
};

export default function MainLayout() {
  const { user, loading } = useAuth();
  const location = useLocation();
  const isChat = location.pathname.includes('/chat');
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const openMobileMenu = useCallback(() => setIsMobileMenuOpen(true), []);
  const closeMobileMenu = useCallback(() => setIsMobileMenuOpen(false), []);
  const tabs = sectionFor(location.pathname);
  const [isCommandOpen, setIsCommandOpen] = useState(false);
  const openCommand = useCallback(() => setIsCommandOpen(true), []);
  const closeCommand = useCallback(() => setIsCommandOpen(false), []);

  useEffect(() => {
    const onKey = (e) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setIsCommandOpen((open) => !open);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);
  const mainContentRef = useRef(null);

  useLenisSmoothScroll(mainContentRef);

  // Prevent body scrolling while mobile menu is open
  useEffect(() => {
    document.body.style.overflow = isMobileMenuOpen ? 'hidden' : '';
    return () => { document.body.style.overflow = ''; };
  }, [isMobileMenuOpen]);

  if (loading) {
    return <Loader fullScreen label="Loading WorkSphere" />;
  }

  if (!user) {
    return <Navigate to="/login" replace />;
  }

  return (
    <TourProvider openMobileMenu={openMobileMenu}>
      <div className="fixed inset-0 flex h-dvh w-screen overflow-hidden bg-canvas text-fg antialiased">
        <Sidebar isMobileMenuOpen={isMobileMenuOpen} onCloseMobileMenu={closeMobileMenu} onSearch={openCommand} />

        <div className="flex min-w-0 flex-1 flex-col">
          <Navbar onMobileMenuToggle={() => setIsMobileMenuOpen((v) => !v)} onSearch={openCommand} />

          <main
            ref={mainContentRef}
            className={`min-h-0 flex-1 ${isChat ? 'overflow-hidden' : 'overflow-y-auto overscroll-contain'}`}
            id="main-content"
            onPointerMove={followPointer}
            style={{ WebkitOverflowScrolling: 'touch' }}
          >
            {/* The outer element stays put (the smooth-scroll library measures it); only the inner one re-animates per page. */}
            <div className={`w-full ${isChat ? 'h-full' : 'mx-auto min-h-full max-w-[1280px]'}`}>
              {tabs && <SectionTabs tabs={tabs} />}
              <div key={location.pathname} className={`animate-fade-in w-full ${isChat ? 'h-full' : ''}`}>
                <ErrorBoundary resetKey={location.pathname}>
                  <Suspense fallback={<Loader />}>
                    <CompanyGate>
                      <Outlet />
                    </CompanyGate>
                  </Suspense>
                </ErrorBoundary>
              </div>
            </div>
          </main>

          <MobileBottomNav />
        </div>

        <CommandPalette isOpen={isCommandOpen} onClose={closeCommand} />

        {/* Onboarding Tour */}
        <TourGuide />
      </div>
    </TourProvider>
  );
}
