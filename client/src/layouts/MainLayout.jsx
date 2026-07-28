import React, { useState } from 'react';
import { Outlet, Navigate } from 'react-router-dom';
import Navbar from '../components/Navbar';
import Sidebar from '../components/Sidebar';
import { useAuth } from '../context/AuthContext';

export default function MainLayout() {
  const { user, loading } = useAuth();
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);

  if (loading) {
    return (
      <div className="min-h-screen bg-[#f4f5f8] flex items-center justify-center text-slate-900">
        <div className="flex flex-col items-center space-y-4">
          <div className="w-14 h-14 rounded-3xl flex items-center justify-center font-black text-2xl text-[#09090b] bg-[#a3e635] shadow-[0_0_30px_rgba(163,230,53,0.4)] animate-pulse">
            W
          </div>
          <div className="text-center space-y-1">
            <p className="text-sm font-extrabold text-slate-900 uppercase tracking-widest">WorkSphere Hub</p>
            <p className="text-xs text-slate-500 font-semibold">Loading your workspace environment...</p>
          </div>
        </div>
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/login" replace />;
  }

  return (
    <div className="min-h-screen bg-[#f4f5f8] text-slate-900 flex flex-col antialiased selection:bg-[#a3e635] selection:text-slate-950">
      {/* Top Navbar */}
      <Navbar onMobileMenuToggle={() => setIsMobileMenuOpen((v) => !v)} />

      {/* Main App Container */}
      <div className="flex flex-1 overflow-hidden relative">
        {/* Mobile & iPad Backdrop Overlay */}
        {isMobileMenuOpen && (
          <div
            onClick={() => setIsMobileMenuOpen(false)}
            className="lg:hidden fixed inset-0 z-40 bg-slate-900/60 backdrop-blur-sm transition-opacity"
          />
        )}

        {/* Sidebar Navigation */}
        <Sidebar
          isMobileMenuOpen={isMobileMenuOpen}
          onCloseMobileMenu={() => setIsMobileMenuOpen(false)}
        />

        {/* Dynamic Page Content */}
        <main className="flex-1 overflow-y-auto p-4 sm:p-6 md:p-8 bg-[#f4f5f8]">
          <div className="animate-fade-in w-full space-y-6 max-w-[1600px] mx-auto">
            <Outlet />
          </div>
        </main>
      </div>
    </div>
  );
}