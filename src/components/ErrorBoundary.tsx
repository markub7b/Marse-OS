import { Component, ErrorInfo, ReactNode } from 'react';
import { getNativeBridge } from '../logic/androidBridge';
import { STORAGE_KEY } from '../logic/launcherState';

interface ErrorBoundaryProps {
  children: ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
  errorMessage: string;
}

export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  state: ErrorBoundaryState = {
    hasError: false,
    errorMessage: '',
  };

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      errorMessage: error?.message || 'Neočakávaná chyba rozhrania.',
    };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('Marse OS UI ErrorBoundary caught:', error, info.componentStack);
  }

  private handleReload = () => {
    window.location.reload();
  };

  private handleOpenSettings = () => {
    const bridge = getNativeBridge();
    bridge?.openSystemSettings?.();
  };

  private handleResetLayout = () => {
    try {
      window.localStorage.removeItem(STORAGE_KEY);
    } catch {
      // Ignore storage errors
    }
    window.location.reload();
  };

  render() {
    if (!this.state.hasError) {
      return this.props.children;
    }

    return (
      <div
        role="alertdialog"
        aria-modal="true"
        aria-label="Bezpečná obnova Marse OS"
        className="min-h-screen w-full bg-[#070D1A] text-white flex items-center justify-center p-6"
      >
        <div className="w-full max-w-lg rounded-3xl bg-[#111D34] border-2 border-[#4D6E9E] p-7 space-y-5 shadow-2xl">
          <div className="space-y-2">
            <p className="text-xs font-bold tracking-widest uppercase text-cyan-300">
              MARSE OS · BEZPEČNÁ OBNOVA
            </p>
            <h1 className="text-2xl font-semibold text-white">
              Rozhranie sa bezpečne zastavilo
            </h1>
            <p className="text-sm text-zinc-300 leading-relaxed">
              Zariadenie zostáva plne funkčné. Môžete znova načítať Marse OS, otvoriť
              systémové nastavenia alebo obnoviť predvolené rozloženie.
            </p>
            {this.state.errorMessage && (
              <p className="text-xs font-mono text-zinc-400 bg-black/30 rounded-xl px-3 py-2 break-words">
                {this.state.errorMessage}
              </p>
            )}
          </div>

          <div className="flex flex-col gap-2.5">
            <button
              type="button"
              autoFocus
              onClick={this.handleReload}
              className="w-full py-3.5 px-5 rounded-xl bg-white text-zinc-950 font-semibold text-sm focus:outline focus:outline-3 focus:outline-cyan-300"
            >
              Znova načítať Marse OS
            </button>
            <button
              type="button"
              onClick={this.handleOpenSettings}
              className="w-full py-3.5 px-5 rounded-xl bg-[#1A2D4C] text-white border border-[#54729B] font-medium text-sm focus:outline focus:outline-3 focus:outline-cyan-300"
            >
              Otvoriť systémové Nastavenia
            </button>
            <button
              type="button"
              onClick={this.handleResetLayout}
              className="w-full py-3 px-5 rounded-xl bg-white/[0.06] text-zinc-200 border border-white/15 font-medium text-xs focus:outline focus:outline-3 focus:outline-cyan-300"
            >
              Obnoviť predvolené rozloženie a reštartovať
            </button>
          </div>
        </div>
      </div>
    );
  }
}
