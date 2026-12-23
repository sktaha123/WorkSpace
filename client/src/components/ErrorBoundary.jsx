import React from 'react';
import { AlertTriangle } from 'lucide-react';

/**
 * Catches errors thrown while rendering its children so one broken screen cannot blank the whole app.
 * Pass `resetKey` (for example the current path): when it changes the boundary clears, so navigating
 * away from a broken page recovers without a reload.
 * Pass `fullScreen` for the outermost boundary, which has no layout around it.
 */
export default class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { error: null, resetKey: props.resetKey };
  }

  static getDerivedStateFromError(error) {
    return { error };
  }

  // A new resetKey (the user navigated) clears a previous error.
  static getDerivedStateFromProps(props, state) {
    if (props.resetKey === state.resetKey) return null;
    return { error: null, resetKey: props.resetKey };
  }

  componentDidCatch(error, info) {
    // Surfaces in the browser console and any error monitoring added later.
    console.error('UI error caught by ErrorBoundary:', error, info?.componentStack);
  }

  render() {
    if (!this.state.error) return this.props.children;

    return (
      <div
        role="alert"
        className={`flex items-center justify-center px-6 ${this.props.fullScreen ? 'min-h-screen bg-[var(--ws-bg)]' : 'min-h-[60vh]'}`}
      >
        <div className="max-w-md w-full text-center space-y-4">
          <div className="w-12 h-12 rounded-full bg-warn-soft border border-warn/30 flex items-center justify-center mx-auto">
            <AlertTriangle className="w-6 h-6 text-warn" aria-hidden="true" />
          </div>
          <h1 className="font-display font-medium text-2xl tracking-tight text-fg">Something went wrong</h1>
          <p className="text-sm text-fg-3">
            This page hit an unexpected problem. Your data is safe. Try again, or go back to the dashboard.
          </p>
          <div className="flex items-center justify-center gap-3 pt-1">
            <button type="button" className="ws-btn-primary" onClick={() => this.setState({ error: null })}>
              Try again
            </button>
            <a href="/dashboard" className="ws-btn-secondary">Go to dashboard</a>
          </div>
        </div>
      </div>
    );
  }
}
