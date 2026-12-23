import React from 'react';
import { Mark } from './Brand';
import Aurora from './Aurora';

// Page frame for the standalone auth pages (forgot and reset password). It matches the sign-in screen
// but has no redirect: a recovery link signs the user in briefly, and AuthLayout would send them to
// the dashboard before they could choose a new password.
export default function AuthShell({ title, subtitle, children }) {
  return (
    <div className="fixed inset-0 overflow-y-auto ws-ambient">
      <Aurora />
      <div className="flex min-h-full items-center justify-center px-4 py-12">
        <div className="w-full max-w-sm">
          <Mark className="mx-auto mb-6 w-11 text-fg" />
          <div className="ws-panel space-y-6 p-7">
            <div>
              <h1 className="text-xl font-semibold tracking-tight text-fg">{title}</h1>
              {subtitle && <p className="mt-1 text-xs text-fg-3">{subtitle}</p>}
            </div>
            {children}
          </div>
        </div>
      </div>
    </div>
  );
}
