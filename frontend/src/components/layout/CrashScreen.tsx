import React from 'react';
import { AlertCircle, RefreshCw } from 'lucide-react';

interface CrashScreenProps {
  children: React.ReactNode;
  /** Fills the whole window. Leave out when the menu around the page still works. */
  fullPage?: boolean;
}

/**
 * Shows a message in place of anything inside it that crashes while being drawn.
 * React logs the error itself. This has to be a class: React has no hook for it.
 */
export class CrashScreen extends React.Component<CrashScreenProps, { hasCrashed: boolean }> {
  state = { hasCrashed: false };

  static getDerivedStateFromError() {
    return { hasCrashed: true };
  }

  render() {
    if (!this.state.hasCrashed) return this.props.children;

    return (
      <div
        className={`flex items-center justify-center px-4 py-12 bg-[#F6F8F7] ${this.props.fullPage ? 'min-h-screen' : 'min-h-full'}`}
      >
        <div
          role="alert"
          className="w-full max-w-[440px] bg-white border border-[#E2E8E4] rounded-2xl shadow-xs p-7 sm:p-9 space-y-5"
        >
          <div className="space-y-2">
            <AlertCircle className="w-6 h-6 text-[#C24141]" aria-hidden="true" />
            <h1 className="text-xl font-bold text-[#141C17]">This page stopped working</h1>
            <p className="text-sm text-[#556159] leading-relaxed">
              Everything you already saved is still there. If you were filling in a form, you may need to enter it again.
            </p>
          </div>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="w-full h-11 px-4 bg-[#1B6E4A] hover:bg-[#145639] text-white text-sm font-semibold rounded-xl transition-colors flex items-center justify-center gap-2 shadow-xs cursor-pointer"
          >
            <RefreshCw className="w-4 h-4" aria-hidden="true" />
            Reload BucksBunny
          </button>
        </div>
      </div>
    );
  }
}
