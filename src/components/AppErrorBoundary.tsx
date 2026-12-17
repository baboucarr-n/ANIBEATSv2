import React from 'react';
import { RefreshCw } from 'lucide-react';

interface AppErrorBoundaryProps {
  children: React.ReactNode;
}

interface AppErrorBoundaryState {
  hasError: boolean;
}

export class AppErrorBoundary extends React.Component<
  AppErrorBoundaryProps,
  AppErrorBoundaryState
> {
  constructor(props: AppErrorBoundaryProps) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError(): AppErrorBoundaryState {
    return { hasError: true };
  }

  componentDidCatch(_error: Error, _errorInfo: React.ErrorInfo): void {
    // Keep recovery quiet without exposing sensitive runtime internals.
  }

  private handleReload = (): void => {
    window.location.reload();
  };

  render(): React.ReactNode {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen w-full bg-[#09090B] text-white flex items-center justify-center p-6">
          <div className="w-full max-w-md rounded-2xl border border-white/10 bg-[#121216] p-7 text-center shadow-2xl">
            <p className="text-[11px] font-semibold uppercase tracking-[0.22em] text-[#EA843D] mb-2">
              ANIBEATS
            </p>
            <h1 className="text-xl font-semibold text-white mb-2">
              Something went wrong
            </h1>
            <p className="text-sm text-zinc-400 mb-6 leading-relaxed">
              An unexpected error interrupted playback. Reload to continue listening in guest mode or restore your session.
            </p>
            <button
              type="button"
              onClick={this.handleReload}
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#EA843D] px-5 py-2.5 text-sm font-semibold text-black hover:bg-[#f19454] transition-colors cursor-pointer"
            >
              <RefreshCw className="w-4 h-4" />
              Reload ANIBEATS
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}

export default AppErrorBoundary;
