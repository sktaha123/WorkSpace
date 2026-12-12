import React, { useState, useEffect, useCallback, useRef } from 'react';
import { Outlet, Navigate, useLocation } from 'react-router-dom';
import ErrorBoundary from '../components/ErrorBoundary';
import Navbar from '../components/Navbar';
import Sidebar from '../components/Sidebar';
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
    <div className="fixed inset-0 w-screen h-dvh bg-slate-50 text-slate-900 flex flex-col antialiased overflow-hidden">
      {/* Sticky Top Navbar */}
      <Navbar onMobileMenuToggle={() => setIsMobileMenuOpen(v => !v)} />

      {/* Main body: Sidebar + Content */}
      <div className="flex flex-1 min-h-0 overflow-hidden relative">
        {/* Sidebar */}
        <Sidebar
          isMobileMenuOpen={isMobileMenuOpen}
          onCloseMobileMenu={() => setIsMobileMenuOpen(false)}
        />

        {/* Scrollable Content Area */}
        <main
          ref={mainContentRef}
          className={`flex-1 bg-slate-50 ${isChat ? 'overflow-hidden' : 'overflow-y-auto overscroll-contain'}`}
          id="main-content"
          style={{ WebkitOverflowScrolling: 'touch' }}
        >
          {/* The outer element stays put (the smooth-scroll library measures it); only the inner one re-animates per page. */}
          <div className={`w-full ${isChat ? 'h-full' : 'min-h-full'}`}>
            <div key={location.pathname} className={`animate-fade-in w-full ${isChat ? 'h-full' : 'min-h-full'}`}>
              <ErrorBoundary resetKey={location.pathname}>
                <Outlet />
              </ErrorBoundary>
            </div>
          </div>
        </main>
      </div>

      {/* Mobile Bottom Navigation */}
      
      {/* Onboarding Tour */}
      <TourGuide />
    </div>
    </TourProvider>
  );
}