import React from 'react';
import { Link } from 'react-router-dom';
import { Compass } from 'lucide-react';

export default function NotFound() {
  return (
    <div className="max-w-md mx-auto py-20 px-6 text-center space-y-3">
      <div className="w-12 h-12 rounded-full bg-slate-100 flex items-center justify-center mx-auto">
        <Compass className="w-6 h-6 text-slate-400" aria-hidden="true" />
      </div>
      <h1 className="text-lg font-extrabold text-slate-900">Page not found</h1>
      <p className="text-sm text-slate-500">
        The address may be mistyped, or the page may have moved. Check the link, or go back to the dashboard.
      </p>
      <Link to="/dashboard" className="ws-btn-primary mt-2">Go to dashboard</Link>
    </div>
  );
}
