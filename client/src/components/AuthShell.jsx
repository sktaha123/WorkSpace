import React from 'react';
import worksphereLogo from '../assets/worksphere2.png';

// Page frame for the standalone auth pages (forgot and reset password). It matches the look of the
// sign-in card in AuthLayout but has no redirect: a recovery link signs the user in briefly, and
// AuthLayout would send them to the dashboard before they could choose a new password.
export default function AuthShell({ title, subtitle, children }) {
  return (
    <div className="min-h-screen bg-[#f4f5f8] flex flex-col justify-center py-12 px-4 sm:px-6 lg:px-8 relative overflow-hidden selection:bg-[#a3e635] selection:text-slate-950">
      <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[500px] h-[500px] bg-[#a3e635]/10 rounded-full blur-[120px] pointer-events-none" />
      <div className="sm:mx-auto sm:w-full sm:max-w-md text-center z-10 mb-6">
        <div className="flex justify-center items-center">
          <img src={worksphereLogo} alt="WorkSphere Logo" className="h-20 w-auto object-contain" />
        </div>
      </div>
      <div className="sm:mx-auto sm:w-full sm:max-w-md z-10">
        <div className="ws-card p-8 shadow-2xl bg-white rounded-2xl space-y-6">
          <div>
            <h3 className="text-xl font-extrabold text-slate-900 tracking-tight">{title}</h3>
            {subtitle && <p className="text-xs text-slate-500 font-medium mt-1">{subtitle}</p>}
          </div>
          {children}
        </div>
      </div>
    </div>
  );
}
