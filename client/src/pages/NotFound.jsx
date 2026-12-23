import React from 'react';
import { Link } from 'react-router-dom';
import { Compass } from 'lucide-react';

export default function NotFound() {
  return (
    <div className="max-w-md mx-auto py-20 px-6 text-center space-y-3">
      <div className="w-12 h-12 rounded-full bg-surface-2 flex items-center justify-center mx-auto">
        <Compass className="w-6 h-6 text-fg-3" aria-hidden="true" />
      </div>
      <h1 className="font-display font-medium text-2xl tracking-tight text-fg">Page not found</h1>
      <p className="text-sm text-fg-3">
        The address may be mistyped, or the page may have moved. Check the link, or go back to the dashboard.
      </p>
      <Link to="/dashboard" className="ws-btn-primary mt-2">Go to dashboard</Link>
    </div>
  );
}
