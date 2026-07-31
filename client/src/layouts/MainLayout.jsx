import React, { useState, useEffect } from 'react';
import { Outlet, Navigate } from 'react-router-dom';
import Navbar from '../components/Navbar';
import Sidebar from '../components/Sidebar';
import MobileBottomNav from '../components/MobileBottomNav';
import { useAuth } from '../context/AuthContext';

export default function MainLayout() {
  const { user, loading } = useAuth();
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);

  // Prevent body scrolling while mobile menu is open
  useEffect(() => {
    if (isMobileMenuOpen) {
      document.body.style.overflow = 'hidden';
    } else {
      document.body.style.overflow = 'hidden'; // Keep body fixed
    }
    return () => { document.body.style.overflow = ''; };
  }, [isMobileMenuOpen]);

  if (loading) {
    return (
      <div className="fixed inset-0 bg-[#f4f5f8] flex items-center justify-center">
        <div className="flex flex-col items-center gap-4">
          <div className="w-14 h-14 rounded-3xl flex items-center justify-center font-black text-2xl text-[#09090b] bg-[#a3e635] shadow-[0_0_30px_rgba(163,230,53,0.4)] animate-pulse">
            W
          </div>
          <div className="text-center space-y-1">
            <p className="text-sm font-extrabold text-slate-900 uppercase tracking-widest">WorkSphere</p>
            <p className="text-xs text-slate-500 font-semibold">Loading your workspace...</p>
          </div>
        </div>
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/login" replace />;
  }

  return (
    /* fixed inset-0 pins the app frame directly to the viewport boundaries */
    <div className="fixed inset-0 w-screen h-dvh bg-[#f4f5f8] text-slate-900 flex flex-col antialiased selection:bg-[#a3e635] selection:text-slate-950 overflow-hidden">
      {/* Sticky Top Navbar - Pinned to the top of the fixed frame */}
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
          className="flex-1 overflow-y-auto overscroll-contain bg-[#f4f5f8] pb-20 md:pb-6"
          id="main-content"
          style={{ WebkitOverflowScrolling: 'touch' }}
        >
          <div className="p-3 sm:p-6 lg:p-8 animate-fade-in w-full max-w-[1600px] mx-auto min-h-full">
            <Outlet />
          </div>
        </main>
      </div>

      {/* Mobile Bottom Navigation */}
      <MobileBottomNav />
    </div>
  );
}