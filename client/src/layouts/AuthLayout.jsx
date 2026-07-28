import React from 'react';
import { Outlet, Navigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

export default function AuthLayout() {
  const { user } = useAuth();

  if (user) {
    return <Navigate to="/dashboard" replace />;
  }

  return (
    <div className="min-h-screen bg-[#f4f5f8] flex flex-col justify-center py-12 px-4 sm:px-6 lg:px-8 relative overflow-hidden selection:bg-[#a3e635] selection:text-slate-950">
      {/* Background Glow */}
      <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[500px] h-[500px] bg-[#a3e635]/10 rounded-full blur-[120px] pointer-events-none" />
      
      <div className="sm:mx-auto sm:w-full sm:max-w-md text-center z-10 space-y-3 mb-6">
        <div className="w-14 h-14 rounded-3xl flex items-center justify-center font-black text-2xl text-slate-950 bg-[#a3e635] shadow-[0_4px_24px_rgba(163,230,53,0.4)] mx-auto">
          W
        </div>
        <div>
          <h1 className="text-3xl font-extrabold text-slate-900 tracking-tight">WorkSphere</h1>
          <p className="text-sm text-slate-500 font-semibold mt-1">Enterprise Multi-Tenant Operations Platform</p>
        </div>
      </div>

      <div className="sm:mx-auto sm:w-full sm:max-w-md z-10">
        <div className="ws-card p-8 shadow-2xl">
          <Outlet />
        </div>
      </div>
    </div>
  );
}