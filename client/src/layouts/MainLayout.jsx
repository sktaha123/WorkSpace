import React, { useState, useEffect, useCallback, useRef } from 'react';
import worksphereIcon from '../assets/worksphere.png';

import { Outlet, Navigate, useLocation } from 'react-router-dom';
import Navbar from '../components/Navbar';
import Sidebar from '../components/Sidebar';
import { useAuth } from '../context/AuthContext';
import { TourProvider } from '../context/TourContext';
import TourGuide from '../components/TourGuide';
import { useLenisSmoothScroll } from '../hooks/useLenisSmoothScroll';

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
    return (
      <div className="fixed inset-0 bg-[#f4f5f8] flex items-center justify-center">
        <div className="flex flex-col items-center gap-5">
          {/* Plain Logo */}
          <img
            src={worksphereIcon}
            alt="WorkSphere"
            className="w-20 h-20 rounded-3xl object-contain"
          />

          {/* 3 Rhythmic Pulsing Dots */}
          <div className="flex items-center gap-2">
            {[0, 1, 2].map(i => (
              <span
                key={i}
                className="w-2 h-2 rounded-full bg-[#a3e635] animate-pulse"
                style={{ animationDelay: `${i * 0.2}s` }}
              />
            ))}
          </div>
        </div>
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/login" replace />;
  }

  return (
    <TourProvider openMobileMenu={openMobileMenu}>
    <div className="fixed inset-0 w-screen h-dvh bg-[#f4f5f8] text-slate-900 flex flex-col antialiased selection:bg-[#a3e635] selection:text-slate-950 overflow-hidden">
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
          className={`flex-1 overflow-hidden bg-[#f4f5f8] ${isChat ? '' : 'overflow-y-auto overscroll-contain pb-20 md:pb-6'}`}
          id="main-content"
          style={{ WebkitOverflowScrolling: 'touch' }}
        >
          <div className={`animate-fade-in w-full h-full ${isChat ? '' : 'p-2 sm:p-6 lg:p-8 max-w-[1600px] mx-auto min-h-full'}`}>
            <Outlet />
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