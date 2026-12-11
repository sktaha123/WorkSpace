import React from 'react';
import { Link } from 'react-router-dom';
import { ShieldCheck } from 'lucide-react';

/**
 * Shown instead of a screen the signed-in role cannot use. The server enforces the same rules;
 * this only explains the situation instead of showing controls that would fail.
 */
export default function AccessRestricted({ message = 'Your role does not have permission to view this page.' }) {
  return (
    <div className="max-w-md mx-auto py-16 px-6 text-center space-y-3">
      <div className="w-12 h-12 rounded-full bg-slate-100 flex items-center justify-center mx-auto">
        <ShieldCheck className="w-6 h-6 text-slate-400" aria-hidden="true" />
      </div>
      <h1 className="text-lg font-extrabold text-slate-900">Access restricted</h1>
      <p className="text-sm text-slate-500">{message}</p>
      <Link to="/dashboard" className="ws-btn-secondary mt-2">Back to dashboard</Link>
    </div>
  );
}
