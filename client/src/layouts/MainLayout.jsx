import React, { useState, useEffect, useCallback, useRef, Suspense } from 'react';
import { Outlet, Navigate, useLocation } from 'react-router-dom';
import ErrorBoundary from '../components/ErrorBoundary';
import Navbar from '../components/Navbar';
import Sidebar from '../components/Sidebar';
import MobileBottomNav from '../components/MobileBottomNav';
import SectionTabs from '../components/SectionTabs';
import CompanyGate from '../components/CompanyGate';
import { sectionFor } from '../utils/sections';
import { useAuth } from '../context/AuthContext';
import { TourProvider } from '../context/TourContext';
import TourGuide from '../components/TourGuide';
import { useLenisSmoothScroll } from '../hooks/useLenisSmoothScroll';
import { Loader } from '../components/Brand';

export default function MainLayout() {
  const { user, loading } = useAuth();
  const location = useLocation();
  const isChat = location.pathname.includes('/chat');
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const openMobileMenu = useCallback(() => setIsMobileMenuOpen(true), []);
  const closeMobileMenu = useCallback(() => setIsMobileMenuOpen(false), []);
  const tabs = sectionFor(location.pathname);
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
      <div className="fixed inset-0 flex h-dvh w-screen overflow-hidden bg-slate-50 text-slate-900 antialiased">
        <Sidebar isMobileMenuOpen={isMobileMenuOpen} onCloseMobileMenu={closeMobileMenu} />

        <div className="flex min-w-0 flex-1 flex-col">
          <Navbar onMobileMenuToggle={() => setIsMobileMenuOpen((v) => !v)} />

          <main
            ref={mainContentRef}
            className={`min-h-0 flex-1 ${isChat ? 'overflow-hidden' : 'overflow-y-auto overscroll-contain'}`}
            id="main-content"
            style={{ WebkitOverflowScrolling: 'touch' }}
          >
            {/* The outer element stays put (the smooth-scroll library measures it); only the inner one re-animates per page. */}
            <div className={`w-full ${isChat ? 'h-full' : 'mx-auto min-h-full max-w-[1240px]'}`}>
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

        {/* Onboarding Tour */}
        <TourGuide />
      </div>
    </TourProvider>
  );
}
