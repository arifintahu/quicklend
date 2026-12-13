'use client';

import React from 'react';

interface Props {
  children: React.ReactNode;
}

interface State {
  hasError: boolean;
}

export class ErrorBoundary extends React.Component<Props, State> {
  constructor(props: Props) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError(): State {
    return { hasError: true };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo) {
    console.error('ErrorBoundary caught:', error, info);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div role="alert" className="flex min-h-screen w-full items-center justify-center bg-paper p-8 text-ink">
          <div className="ledger-card flex max-w-md flex-col items-start gap-3 p-7">
            <h2 className="font-display text-2xl font-semibold">Something went wrong</h2>
            <p className="font-semibold">Your funds are safe.</p>
            <p className="text-sm text-ink-muted">
              An unexpected error occurred in the interface. Your on-chain positions are unaffected.
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="btn-ledger btn-ledger-primary"
            >
              Reload Page
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
